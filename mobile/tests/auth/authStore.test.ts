import {
  beforeAll,
  beforeEach,
  describe,
  expect,
  jest,
  test,
} from "@jest/globals";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { useAuth } from "@/src/store/auth";
import { userProfileRecord } from "@/src/store/profile";
import { useWorkoutSessionStore } from "@/src/store/workoutSessionStore";
import {
  login as loginApi,
  register as registerApi,
  loadMe as loadMeApi,
  logout as logoutApi,
} from "@/src/services/auth";
import { AxiosHeaders, type AxiosResponse } from "axios";
import { authBridge } from "@/src/services/authBridge";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn(),
}));

jest.mock("@/src/services/auth", () => ({
  login: jest.fn(),
  register: jest.fn(),
  loadMe: jest.fn(),
  logout: jest.fn(),
}));

jest.mock("@/src/services/profile", () => ({
  loadMyProfile: jest.fn(),
}));

beforeAll(async () => {
  // Let automatic hydratation finish before resetting state for tests
  if (useAuth.persist.hasHydrated()) return;

  await new Promise<void>((resolve) => {
    const unsubscribe = useAuth.persist.onFinishHydration(() => {
      unsubscribe();
      resolve();
    });
  });
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(loginApi).mockReset();
  jest.mocked(registerApi).mockReset();
  jest.mocked(loadMeApi).mockReset();

  useAuth.setState({ ...useAuth.getInitialState(), hydrated: true }, true);
  userProfileRecord.setState(userProfileRecord.getInitialState(), true);
  useWorkoutSessionStore.setState(
    useWorkoutSessionStore.getInitialState(),
    true,
  );

  authBridge.setAccessToken(null);
  authBridge.setRefreshToken(null);

  jest
    .mocked(Crypto.randomUUID)
    .mockReset()
    .mockReturnValueOnce("00000000-0000-4000-8000-000000000001")
    .mockReturnValueOnce("00000000-0000-4000-8000-000000000002");

  // if called, this request never responds
  jest
    .mocked(logoutApi)
    .mockReset()
    .mockImplementation(
      () => new Promise<Awaited<ReturnType<typeof logoutApi>>>(() => undefined),
    );
});

async function seedSession() {
  await useAuth.getState().setTokens("acces-a", "refresh-a");

  useAuth.setState({
    user: { id: 1, email: "a@example.com", username: "account-a" },
  });

  userProfileRecord.setState({
    status: "ready",
    profile: {
      goal: "strength",
      days_per_week: "3",
      experience_level: "beginner",
      equipment_acces: ["gym"],
      session_length: "60",
      injuries: [""],
      sports_background: [""],
      created_at: new Date("2026-11-01T12:00:00Z"),
      onboarding_completed_at: new Date("2026-11-01T12:00:00Z"),
    },
    error: null,
  });

  useWorkoutSessionStore.getState().startWorkout();
  useWorkoutSessionStore.getState().startWorkout();
}

function expectSessionCleared() {
  expect(useAuth.getState()).toMatchObject({
    accessToken: null,
    refreshToken: null,
    user: null,
    hydrated: true,
  });

  expect(authBridge.getAccessToken()).toBeNull();
  expect(authBridge.getRefreshToken()).toBeNull();

  expect(userProfileRecord.getState()).toMatchObject({
    status: "idle",
    profile: null,
    error: null,
  });

  expect(useWorkoutSessionStore.getState()).toMatchObject({
    activeSession: null,
    sessions: [],
  });
}

describe("local session cleanup", () => {
  test("logout clears local state immediately without a backend request", async () => {
    await seedSession();

    expect(useWorkoutSessionStore.getState().sessions).toHaveLength(1);
    expect(useWorkoutSessionStore.getState().activeSession).not.toBeNull();

    const completion = useAuth.getState().logout();

    // Cleanup must happen before awaiting the logout promise.
    expectSessionCleared();
    expect(logoutApi).not.toHaveBeenCalled();

    await expect(completion).resolves.toBeUndefined();
  });

  test("repeated logout remains safe", async () => {
    await seedSession();

    const first = useAuth.getState().logout();
    const second = useAuth.getState().logout();

    expectSessionCleared();
    expect(logoutApi).not.toHaveBeenCalled();

    await Promise.all([first, second]);
  });

  test("cleanup and logout each advance the session generation", async () => {
    await seedSession();
    const generation = useAuth.getState().sessionGeneration;

    useAuth.getState().clearSession();

    expectSessionCleared();
    expect(useAuth.getState().sessionGeneration).toBe(generation + 1);

    await useAuth.getState().logout();

    expectSessionCleared();
    expect(useAuth.getState().sessionGeneration).toBe(generation + 2);
  });

  test("persists cleared credentials without the session generation", async () => {
    await seedSession();
    jest.mocked(SecureStore.setItemAsync).mockClear();

    await useAuth.getState().logout();

    const writes = jest.mocked(SecureStore.setItemAsync).mock.calls;
    expect(writes.length).toBeGreaterThan(0);

    const [key, value] = writes[writes.length - 1];
    const persisted: { state: Record<string, unknown> } = JSON.parse(value);

    expect(key).toBe("auth-secure");
    expect(persisted.state).toEqual({
      accessToken: null,
      refreshToken: null,
      user: null,
    });
    expect(persisted.state).not.toHaveProperty("sessionGeneration");
  });
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;

  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });

  return { promise, resolve, reject };
}

function response<T>(data: T): AxiosResponse<T> {
  return {
    data,
    status: 200,
    statusText: "OK",
    headers: {},
    config: { headers: new AxiosHeaders() },
  };
}

const userA = {
  id: 1,
  email: "a@example.com",
  username: "account-a",
};

const userB = {
  id: 2,
  email: "b@example.com",
  username: "account-b",
};

async function loginAsB() {
  jest.mocked(loginApi).mockResolvedValueOnce(
    response({
      access_token: "access-b",
      refresh_token: "refresh-b",
    }),
  );
  jest.mocked(loadMeApi).mockResolvedValueOnce(response(userB));

  await useAuth.getState().doLogin("account-b", "password");
}

describe("authentication session ownership", () => {
  test.each(["success", "failure"] as const)(
    "ignores a stale login %s after logout and another login",
    async (outcome) => {
      const pending = deferred<Awaited<ReturnType<typeof loginApi>>>();
      jest.mocked(loginApi).mockReturnValueOnce(pending.promise);

      const oldLogin = useAuth.getState().doLogin("account-a", "password");

      await useAuth.getState().logout();
      await loginAsB();
      const current = useAuth.getState();

      if (outcome === "success") {
        pending.resolve(
          response({
            access_token: "access-a",
            refresh_token: "refresh-a",
          }),
        );
      } else {
        pending.reject(new Error("Old login failed"));
      }

      await expect(oldLogin).resolves.toBeUndefined();

      expect(useAuth.getState()).toEqual(current);
      expect(authBridge.getAccessToken()).toBe("access-b");
      expect(authBridge.getRefreshToken()).toBe("refresh-b");
      expect(loadMeApi).toHaveBeenCalledTimes(1);
    },
  );

  test.each(["success", "failure"] as const)(
    "ignores a stale user-loading %s after account replacement",
    async (outcome) => {
      await seedSession();

      const pending = deferred<Awaited<ReturnType<typeof loadMeApi>>>();
      jest.mocked(loadMeApi).mockReturnValueOnce(pending.promise);

      const oldLoad = useAuth.getState().loadMe();

      // A new login must establish a boundary without needing logout first.
      await loginAsB();
      const current = useAuth.getState();

      if (outcome === "success") {
        pending.resolve(response(userA));
      } else {
        pending.reject(new Error("Old user request failed"));
      }

      await expect(oldLoad).resolves.toBeUndefined();

      expect(useAuth.getState()).toEqual(current);
      expect(authBridge.getAccessToken()).toBe("access-b");
      expect(authBridge.getRefreshToken()).toBe("refresh-b");
    },
  );

  test.each(["success", "failure"] as const)(
    "ignores a stale registration %s without starting another login",
    async (outcome) => {
      const pending = deferred<Awaited<ReturnType<typeof registerApi>>>();
      jest.mocked(registerApi).mockReturnValueOnce(pending.promise);

      const oldRegistration = useAuth
        .getState()
        .doRegister("a@example.com", "account-a", "password");

      await useAuth.getState().logout();
      await loginAsB();
      const current = useAuth.getState();

      if (outcome === "success") {
        pending.resolve(response(userA));
      } else {
        pending.reject(new Error("Old registration failed"));
      }

      await expect(oldRegistration).resolves.toBeUndefined();

      expect(useAuth.getState()).toEqual(current);
      expect(loginApi).toHaveBeenCalledTimes(1);
    },
  );

  test("each login establishes a boundary, including the same account", async () => {
    jest.mocked(loginApi).mockResolvedValue(
      response({
        access_token: "access-a",
        refresh_token: "refresh-a",
      }),
    );
    jest.mocked(loadMeApi).mockResolvedValue(response(userA));

    const before = useAuth.getState().sessionGeneration;

    await useAuth.getState().doLogin("account-a", "password");
    const first = useAuth.getState().sessionGeneration;

    await useAuth.getState().doLogin("account-a", "password");
    const second = useAuth.getState().sessionGeneration;

    expect(first).toBeGreaterThan(before);
    expect(second).toBeGreaterThan(first);
    expect(useAuth.getState().user).toEqual(userA);
  });

  test("access-token updates preserve the generation and refresh token", async () => {
    await seedSession();
    const before = useAuth.getState();

    await useAuth.getState().setAccessToken("refreshed-access");

    expect(useAuth.getState()).toMatchObject({
      accessToken: "refreshed-access",
      refreshToken: before.refreshToken,
      sessionGeneration: before.sessionGeneration,
      user: before.user,
    });
    expect(authBridge.getRefreshToken()).toBe(before.refreshToken);
  });

  test("account replacement clears the previous profile and workouts", async () => {
    await seedSession();

    expect(userProfileRecord.getState().profile).not.toBeNull();
    expect(useWorkoutSessionStore.getState().activeSession).not.toBeNull();
    expect(useWorkoutSessionStore.getState().sessions).toHaveLength(1);

    const replacement = loginAsB();

    // Clear the previous account before the new login completes.
    expectSessionCleared();

    await replacement;

    expect(useAuth.getState().user).toEqual(userB);
    expect(userProfileRecord.getState()).toMatchObject({
      status: "idle",
      profile: null,
      error: null,
    });
    expect(useWorkoutSessionStore.getState()).toMatchObject({
      activeSession: null,
      sessions: [],
    });
  });

  test.each(["login", "registration"] as const)(
    "a failed replacement %s leaves the previous session cleared",
    async (attempt) => {
      await seedSession();

      const generation = useAuth.getState().sessionGeneration;
      const pending = deferred<never>();

      if (attempt === "login") {
        jest.mocked(loginApi).mockReturnValueOnce(pending.promise);
      } else {
        jest.mocked(registerApi).mockReturnValueOnce(pending.promise);
      }

      const operation =
        attempt === "login"
          ? useAuth.getState().doLogin("account-b", "wrong-password")
          : useAuth
              .getState()
              .doRegister("b@example.com", "account-b", "password");

      expectSessionCleared();
      expect(useAuth.getState().sessionGeneration).toBeGreaterThan(generation);

      const failure = new Error("Authentication attempt rejected");
      const rejection = expect(operation).rejects.toBe(failure);

      pending.reject(failure);
      await rejection;

      expectSessionCleared();
    },
  );
});
