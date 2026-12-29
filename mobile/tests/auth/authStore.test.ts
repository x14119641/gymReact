import {
  afterEach,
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
import axios, {
  AxiosError,
  AxiosHeaders,
  isCancel,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";
import {
  AUTH_INITIALIZATION_TIMEOUT_MS,
  bootstrapAuth,
  initializeAuth,
  retryAuthInitialization,
} from "@/src/services/authBootstrap";
import { authBridge } from "@/src/services/authBridge";
import { loadMyProfile, submitOnboarding } from "@/src/services/profile";
import { setAuthRuntime } from "@/src/services/authRuntime";
import type { OnboardingAnswers } from "@/src/features/onboarding/model/types";
import { api } from "@/src/services/api";
import {
  readStoredCredentials,
  waitForCredentialMutations,
} from "@/src/services/credentialStorage";
import {
  getAuthDestination,
  selectAccountId,
} from "@/src/services/authReadiness";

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
  submitOnboarding: jest.fn(),
}));

function beginBootstrap(onComplete = jest.fn()) {
  const completion = bootstrapAuth({
    generation: useAuth.getState().sessionGeneration,
    isCancelled: () => false,
    onComplete,
  });

  return { completion, onComplete };
}

function waitForAuthState(
  predicate: (state: ReturnType<typeof useAuth.getState>) => boolean,
): Promise<void> {
  if (predicate(useAuth.getState())) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve) => {
    const unsubscribe = useAuth.subscribe((state) => {
      if (predicate(state)) {
        unsubscribe();
        resolve();
      }
    });
  });
}

beforeAll(() => {
  setAuthRuntime({
    getTokens: () => {
      const state = useAuth.getState();
      return {
        access: state.accessToken,
        refresh: state.refreshToken,
        hydrated: state.hydrated,
        sessionGeneration: state.sessionGeneration,
      };
    },
    logout: () => useAuth.getState().logout(),
    setTokens: (access, refresh) => {
      const state = useAuth.getState();
      return refresh
        ? state.setTokens(access, refresh)
        : state.setAccessToken(access);
    },
  });
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(loginApi).mockReset();
  jest.mocked(registerApi).mockReset();
  jest.mocked(loadMeApi).mockReset();
  jest.mocked(loadMyProfile).mockReset().mockResolvedValue(null);
  jest.mocked(submitOnboarding).mockReset();
  jest
    .spyOn(axios, "post")
    .mockRejectedValue(new Error("Unexpected bootstrap refresh"));
  jest.mocked(SecureStore.getItemAsync).mockReset().mockResolvedValue(null);
  jest
    .mocked(SecureStore.setItemAsync)
    .mockReset()
    .mockResolvedValue(undefined);
  jest
    .mocked(SecureStore.deleteItemAsync)
    .mockReset()
    .mockResolvedValue(undefined);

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

afterEach(async () => {
  try {
    await waitForCredentialMutations();
  } finally {
    jest.restoreAllMocks();
  }
});

async function seedSession() {
  await useAuth.getState().setTokens("acces-a", "refresh-a");

  useAuth.setState({
    user: { id: 1, email: "a@example.com", username: "account-a" },
  });

  userProfileRecord.setState({
    status: "ready",
    availability: "present",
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

    await expect(completion).resolves.toEqual({
      operation: "clear",
      status: "succeeded",
    });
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
  await waitForCredentialMutations();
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
      status: "missing",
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

  describe("profile session ownership", () => {
    test.each([
      ["logout", "success"],
      ["logout", "missing"],
      ["logout", "failure"],
      ["replacement", "success"],
      ["replacement", "missing"],
      ["replacement", "failure"],
    ] as const)(
      "ignores an old profile %s / %s result",
      async (transition, outcome) => {
        await seedSession();
        const oldProfile = userProfileRecord.getState().profile;

        const pending = deferred<Awaited<ReturnType<typeof loadMyProfile>>>();
        jest.mocked(loadMyProfile).mockReturnValueOnce(pending.promise);

        const oldLoad = userProfileRecord.getState().loadProfileMe();

        if (transition === "logout") {
          await useAuth.getState().logout();
        } else {
          await loginAsB();

          // Give the replacement account a distinct profile.
          userProfileRecord.setState({
            status: "ready",
            availability: "present",
            profile: {
              ...oldProfile!,
              goal: "mobility",
            },
            error: null,
          });
        }

        const currentAuth = useAuth.getState();
        const currentProfile = userProfileRecord.getState();

        if (outcome === "failure") {
          pending.reject(new Error("Old profile request failed"));
        } else {
          pending.resolve(outcome === "missing" ? null : oldProfile);
        }

        await expect(oldLoad).resolves.toBeUndefined();

        expect(useAuth.getState()).toEqual(currentAuth);
        expect(userProfileRecord.getState()).toEqual(currentProfile);
      },
    );

    test("reports a current profile failure without clearing authentication", async () => {
      await seedSession();
      const currentAuth = useAuth.getState();
      const failure = new Error("Profile unavailable");

      jest.mocked(loadMyProfile).mockRejectedValueOnce(failure);

      await expect(userProfileRecord.getState().loadProfileMe()).rejects.toBe(
        failure,
      );

      expect(userProfileRecord.getState()).toMatchObject({
        status: "error",
        error: "Profile unavailable",
      });
      expect(useAuth.getState()).toEqual(currentAuth);
    });
  });

  const onboardingAnswers: OnboardingAnswers = {
    goal: "strength",
    daysPerWeek: "3",
    experienceLevel: "beginner",
    equipmentAccess: ["gym"],
    sessionLength: "60",
    injuries: [],
    sportsBackground: [],
  };

  describe("onboarding session ownership", () => {
    test.each(["success", "failure"] as const)(
      "ignores stale onboarding submission %s without loading another profile",
      async (outcome) => {
        await seedSession();

        const pending =
          deferred<Awaited<ReturnType<typeof submitOnboarding>>>();
        jest.mocked(submitOnboarding).mockReturnValueOnce(pending.promise);

        const completion = userProfileRecord
          .getState()
          .completeOnboarding(onboardingAnswers);

        await loginAsB();
        const currentAuth = useAuth.getState();
        const currentProfile = userProfileRecord.getState();

        if (outcome === "success") {
          pending.resolve({});
        } else {
          pending.reject(new Error("Old onboarding failed"));
        }

        await expect(completion).resolves.toBeUndefined();

        expect(loadMyProfile).toHaveBeenCalledTimes(1);
        expect(useAuth.getState()).toEqual(currentAuth);
        expect(userProfileRecord.getState()).toEqual(currentProfile);
      },
    );

    test("ignores a follow-up profile failure after logout", async () => {
      await seedSession();

      const started = deferred<void>();
      const pending = deferred<Awaited<ReturnType<typeof loadMyProfile>>>();

      jest.mocked(submitOnboarding).mockResolvedValueOnce({});
      jest.mocked(loadMyProfile).mockImplementationOnce(() => {
        started.resolve(undefined);
        return pending.promise;
      });

      const completion = userProfileRecord
        .getState()
        .completeOnboarding(onboardingAnswers);

      // Wait until submission has finished and profile loading has begun.
      await started.promise;
      await useAuth.getState().logout();

      pending.reject(new Error("Old follow-up failed"));

      await expect(completion).resolves.toBeUndefined();
      expectSessionCleared();
    });

    test("current onboarding submits answers and loads the profile", async () => {
      await seedSession();
      const profile = userProfileRecord.getState().profile;
      const generation = useAuth.getState().sessionGeneration;
      userProfileRecord.getState().clearProfile();

      jest.mocked(submitOnboarding).mockResolvedValueOnce({});
      jest.mocked(loadMyProfile).mockResolvedValueOnce(profile);

      await userProfileRecord.getState().completeOnboarding(onboardingAnswers);

      expect(submitOnboarding).toHaveBeenCalledWith(onboardingAnswers);
      expect(loadMyProfile).toHaveBeenCalledTimes(1);
      expect(userProfileRecord.getState()).toMatchObject({
        status: "ready",
        profile,
        error: null,
      });
      expect(useAuth.getState().sessionGeneration).toBe(generation);
    });

    test.each(["submission", "profile"] as const)(
      "propagates a current onboarding %s failure",
      async (stage) => {
        await seedSession();
        const currentAuth = useAuth.getState();
        const failure = new Error("Onboarding unavailable");

        if (stage === "submission") {
          jest.mocked(submitOnboarding).mockRejectedValueOnce(failure);
        } else {
          jest.mocked(submitOnboarding).mockResolvedValueOnce({});
          jest.mocked(loadMyProfile).mockRejectedValueOnce(failure);
        }

        await expect(
          userProfileRecord.getState().completeOnboarding(onboardingAnswers),
        ).rejects.toBe(failure);

        expect(useAuth.getState()).toEqual(currentAuth);

        if (stage === "submission") {
          expect(loadMyProfile).not.toHaveBeenCalled();
        }
      },
    );
  });
});

describe("bootstrap session ownership", () => {
  test("completes signed-out startup without network requests", async () => {
    const run = beginBootstrap();

    await run.completion;

    expect(run.onComplete).toHaveBeenCalledTimes(1);
    expect(axios.post).not.toHaveBeenCalled();
    expect(loadMeApi).not.toHaveBeenCalled();
    expect(loadMyProfile).not.toHaveBeenCalled();
  });

  test("restores the current session and preserves its refresh token", async () => {
    useAuth.setState({ refreshToken: "refresh-a" });
    const generation = useAuth.getState().sessionGeneration;

    jest
      .mocked(axios.post)
      .mockResolvedValueOnce(response({ access_token: "restored-a" }));
    jest.mocked(loadMeApi).mockResolvedValueOnce(response(userA));
    jest.mocked(loadMyProfile).mockResolvedValueOnce(null);

    const run = beginBootstrap();
    await run.completion;

    expect(useAuth.getState()).toMatchObject({
      accessToken: "restored-a",
      refreshToken: "refresh-a",
      user: userA,
      sessionGeneration: generation,
    });
    expect(userProfileRecord.getState().status).toBe("missing");
    expect(run.onComplete).toHaveBeenCalledTimes(1);
  });

  test.each(["success", "failure"] as const)(
    "ignores an obsolete startup refresh %s after newer startup completes",
    async (outcome) => {
      useAuth.setState({ refreshToken: "refresh-a" });

      const pending = deferred<AxiosResponse>();
      jest.mocked(axios.post).mockReturnValueOnce(pending.promise);

      const oldRun = beginBootstrap();

      await loginAsB();

      jest.mocked(loadMeApi).mockResolvedValueOnce(response(userB));
      jest.mocked(loadMyProfile).mockResolvedValueOnce(null);

      const newRun = beginBootstrap();
      await newRun.completion;
      await waitForCredentialMutations();

      const currentAuth = useAuth.getState();
      const currentProfile = userProfileRecord.getState();
      const userCalls = jest.mocked(loadMeApi).mock.calls.length;
      const profileCalls = jest.mocked(loadMyProfile).mock.calls.length;

      if (outcome === "success") {
        pending.resolve(response({ access_token: "obsolete-a" }));
      } else {
        pending.reject(new Error("Old refresh failed"));
      }

      await oldRun.completion;

      expect(useAuth.getState()).toEqual(currentAuth);
      expect(userProfileRecord.getState()).toEqual(currentProfile);
      expect(authBridge.getAccessToken()).toBe("access-b");
      expect(authBridge.getRefreshToken()).toBe("refresh-b");
      expect(loadMeApi).toHaveBeenCalledTimes(userCalls);
      expect(loadMyProfile).toHaveBeenCalledTimes(profileCalls);
      expect(oldRun.onComplete).not.toHaveBeenCalled();
      expect(newRun.onComplete).toHaveBeenCalledTimes(1);
    },
  );

  test("does not continue to profile loading after old user loading finishes", async () => {
    await seedSession();
    userProfileRecord.getState().clearProfile();

    const pending = deferred<Awaited<ReturnType<typeof loadMeApi>>>();
    jest.mocked(loadMeApi).mockReturnValueOnce(pending.promise);

    const oldRun = beginBootstrap();

    await loginAsB();
    const current = useAuth.getState();

    pending.resolve(response(userA));
    await oldRun.completion;

    expect(useAuth.getState()).toEqual(current);
    expect(loadMyProfile).toHaveBeenCalledTimes(1);
    expect(oldRun.onComplete).not.toHaveBeenCalled();
  });

  test("an obsolete profile failure cannot log out the new session or complete startup", async () => {
    await seedSession();
    userProfileRecord.getState().clearProfile();

    const started = deferred<void>();
    const pending = deferred<Awaited<ReturnType<typeof loadMyProfile>>>();

    jest.mocked(loadMeApi).mockResolvedValueOnce(response(userA));
    jest.mocked(loadMyProfile).mockImplementationOnce(() => {
      started.resolve(undefined);
      return pending.promise;
    });

    const oldRun = beginBootstrap();
    await started.promise;

    await loginAsB();
    const current = useAuth.getState();

    pending.reject(new Error("Old profile failed"));
    await oldRun.completion;

    expect(useAuth.getState()).toEqual(current);
    expect(userProfileRecord.getState()).toMatchObject({
      status: "missing",
      profile: null,
      error: null,
    });
    expect(oldRun.onComplete).not.toHaveBeenCalled();
  });

  test("effect cancellation prevents a pending refresh from applying or completing", async () => {
    useAuth.setState({ refreshToken: "refresh-a" });

    const pending = deferred<AxiosResponse>();
    jest.mocked(axios.post).mockReturnValueOnce(pending.promise);

    let cancelled = false;
    const onComplete = jest.fn();

    const completion = bootstrapAuth({
      generation: useAuth.getState().sessionGeneration,
      isCancelled: () => cancelled,
      onComplete,
    });

    cancelled = true;
    pending.resolve(response({ access_token: "obsolete-a" }));
    await completion;

    expect(useAuth.getState().accessToken).toBeNull();
    expect(loadMeApi).not.toHaveBeenCalled();
    expect(loadMyProfile).not.toHaveBeenCalled();
    expect(onComplete).not.toHaveBeenCalled();
  });

  test("after rejected credentials, only a new signed-out attempt completes", async () => {
    useAuth.setState({ refreshToken: "invalid-refresh" });
    const generation = useAuth.getState().sessionGeneration;

    jest
      .mocked(axios.post)
      .mockRejectedValueOnce(
        new AxiosError(
          "Invalid refresh token",
          "ERR_BAD_REQUEST",
          undefined,
          undefined,
          { ...response({ detail: "Invalid refresh token" }), status: 401 },
        ),
      );

    const oldRun = beginBootstrap();
    await oldRun.completion;

    expectSessionCleared();
    expect(useAuth.getState().sessionGeneration).toBeGreaterThan(generation);
    expect(oldRun.onComplete).not.toHaveBeenCalled();

    // Models the root effect restarting for the changed generation.
    const currentRun = beginBootstrap();
    await currentRun.completion;

    expect(currentRun.onComplete).toHaveBeenCalledTimes(1);
  });
});

describe("loadMe failure recovery", () => {
  function userUnauthorized() {
    const res = {
      ...response({ detail: "Invalid token or expired" }),
      status: 401,
    };

    return new AxiosError(
      "Unauthorized",
      "ERR_BAD_REQUEST",
      res.config,
      undefined,
      res,
    );
  }

  test.each([
    {
      name: "network failure",
      failure: new AxiosError("Network error", "ERR_NETWORK"),
    },
    {
      name: "timeout",
      failure: new AxiosError("Request timed out", "ECONNABORTED"),
    },
    {
      name: "server error",
      failure: new AxiosError(
        "Server error",
        "ERR_BAD_RESPONSE",
        undefined,
        undefined,
        { ...response({}), status: 500 },
      ),
    },
    {
      name: "forbidden response",
      failure: new AxiosError(
        "Forbidden",
        "ERR_BAD_REQUEST",
        undefined,
        undefined,
        { ...response({}), status: 403 },
      ),
    },
    {
      name: "malformed refresh response",
      failure: new Error("Invalid refresh response"),
    },
    {
      name: "final resource 401",
      failure: userUnauthorized(),
    },
  ])(
    "$name preserves all session data and allows a later user reload",
    async ({ failure }) => {
      await seedSession();

      const beforeAuth = useAuth.getState();
      const beforeProfile = userProfileRecord.getState();
      const beforeWorkouts = useWorkoutSessionStore.getState();

      jest.mocked(loadMeApi).mockRejectedValueOnce(failure);

      await expect(useAuth.getState().loadMe()).rejects.toBe(failure);

      expect(useAuth.getState()).toEqual(beforeAuth);
      expect(userProfileRecord.getState()).toEqual(beforeProfile);
      expect(useWorkoutSessionStore.getState()).toEqual(beforeWorkouts);
      expect(authBridge.getAccessToken()).toBe(beforeAuth.accessToken);
      expect(authBridge.getRefreshToken()).toBe(beforeAuth.refreshToken);
      expect(loadMeApi).toHaveBeenCalledTimes(1);

      const updatedUser = { ...userA, username: "updated-account-a" };
      jest.mocked(loadMeApi).mockResolvedValueOnce(response(updatedUser));

      await useAuth.getState().loadMe();
      await waitForCredentialMutations();
      expect(loadMeApi).toHaveBeenCalledTimes(2);
      expect(useAuth.getState()).toEqual({
        ...beforeAuth,
        credentialStorage: expect.objectContaining({
          operation: "write",
          status: "succeeded",
          sessionGeneration: beforeAuth.sessionGeneration,
          operationId: expect.any(Number),
        }),
        user: updatedUser,
      });
      expect(userProfileRecord.getState()).toEqual(beforeProfile);
      expect(useWorkoutSessionStore.getState()).toEqual(beforeWorkouts);
      expect(authBridge.getAccessToken()).toBe(beforeAuth.accessToken);
      expect(authBridge.getRefreshToken()).toBe(beforeAuth.refreshToken);
    },
  );

  test("missing access token does not discard cached session data", async () => {
    await seedSession();
    await useAuth.getState().setAccessToken(null);

    const beforeAuth = useAuth.getState();
    const beforeProfile = userProfileRecord.getState();
    const beforeWorkouts = useWorkoutSessionStore.getState();

    await useAuth.getState().loadMe();

    expect(loadMeApi).not.toHaveBeenCalled();
    expect(useAuth.getState()).toEqual(beforeAuth);
    expect(userProfileRecord.getState()).toEqual(beforeProfile);
    expect(useWorkoutSessionStore.getState()).toEqual(beforeWorkouts);
    expect(authBridge.getAccessToken()).toBeNull();
    expect(authBridge.getRefreshToken()).toBe(beforeAuth.refreshToken);
  });

  test("concurrent final resource 401s reject without changing session state", async () => {
    await seedSession();

    const beforeAuth = useAuth.getState();
    const beforeProfile = userProfileRecord.getState();
    const beforeWorkouts = useWorkoutSessionStore.getState();
    const failure = userUnauthorized();

    // Models errors reaching the store after API recovery is exhausted.
    jest.mocked(loadMeApi).mockRejectedValue(failure);

    const results = await Promise.allSettled([
      useAuth.getState().loadMe(),
      useAuth.getState().loadMe(),
    ]);

    expect(results).toEqual([
      { status: "rejected", reason: failure },
      { status: "rejected", reason: failure },
    ]);
    expect(loadMeApi).toHaveBeenCalledTimes(2);
    expect(useAuth.getState()).toEqual(beforeAuth);
    expect(userProfileRecord.getState()).toEqual(beforeProfile);
    expect(useWorkoutSessionStore.getState()).toEqual(beforeWorkouts);
    expect(authBridge.getAccessToken()).toBe(beforeAuth.accessToken);
    expect(authBridge.getRefreshToken()).toBe(beforeAuth.refreshToken);
  });

  test("does not clean up again if refresh already ended the session", async () => {
    await seedSession();
    const pending = deferred<Awaited<ReturnType<typeof loadMeApi>>>();
    jest.mocked(loadMeApi).mockReturnValueOnce(pending.promise);

    const operation = useAuth.getState().loadMe();

    // Models centralized logout performed by the refresh layer.
    await useAuth.getState().logout();
    const generation = useAuth.getState().sessionGeneration;

    pending.reject(
      new AxiosError(
        "Invalid refresh token",
        "ERR_BAD_REQUEST",
        undefined,
        undefined,
        { ...response({}), status: 401 },
      ),
    );

    await expect(operation).resolves.toBeUndefined();
    expectSessionCleared();
    expect(useAuth.getState().sessionGeneration).toBe(generation);
  });

  test("an obsolete resource 401 is ignored after account replacement", async () => {
    await seedSession();
    const pending = deferred<Awaited<ReturnType<typeof loadMeApi>>>();
    jest.mocked(loadMeApi).mockReturnValueOnce(pending.promise);

    const operation = useAuth.getState().loadMe();

    await loginAsB();

    const currentAuth = useAuth.getState();
    const currentProfile = userProfileRecord.getState();
    const currentWorkouts = useWorkoutSessionStore.getState();

    pending.reject(userUnauthorized());

    await expect(operation).resolves.toBeUndefined();
    expect(useAuth.getState()).toEqual(currentAuth);
    expect(userProfileRecord.getState()).toEqual(currentProfile);
    expect(useWorkoutSessionStore.getState()).toEqual(currentWorkouts);
    expect(authBridge.getAccessToken()).toBe(currentAuth.accessToken);
    expect(authBridge.getRefreshToken()).toBe(currentAuth.refreshToken);
  });

  test("login reports a user-loading failure while retaining issued credentials", async () => {
    const generation = useAuth.getState().sessionGeneration;
    const failure = new AxiosError("Network error", "ERR_NETWORK");

    jest.mocked(loginApi).mockResolvedValueOnce(
      response({
        access_token: "access-a",
        refresh_token: "refresh-a",
      }),
    );
    jest.mocked(loadMeApi).mockRejectedValueOnce(failure);

    await expect(
      useAuth.getState().doLogin("account-a", "password"),
    ).resolves.toBeUndefined();

    expect(useAuth.getState()).toMatchObject({
      accessToken: "access-a",
      refreshToken: "refresh-a",
      user: null,
      sessionGeneration: generation + 1,
    });
    expect(useAuth.getState().initialization).toMatchObject({
      status: "recovery-required",
      reason: "user",
    });
    expect(authBridge.getAccessToken()).toBe("access-a");
    expect(authBridge.getRefreshToken()).toBe("refresh-a");

    jest.mocked(loadMeApi).mockResolvedValueOnce(response(userA));

    await useAuth.getState().loadMe();

    expect(useAuth.getState().user).toEqual(userA);
    expect(loginApi).toHaveBeenCalledTimes(1);
    expect(useAuth.getState().sessionGeneration).toBe(generation + 1);
  });
});

describe("bootstrap failure recovery", () => {
  function httpFailure(status: number) {
    const res = {
      ...response({ detail: `HTTP ${status}` }),
      status,
    };

    return new AxiosError(
      `HTTP ${status}`,
      status >= 500 ? "ERR_BAD_RESPONSE" : "ERR_BAD_REQUEST",
      res.config,
      undefined,
      res,
    );
  }

  test.each([
    {
      name: "network failure",
      failure: new AxiosError("Network error", "ERR_NETWORK"),
    },
    {
      name: "timeout",
      failure: new AxiosError("Request timed out", "ECONNABORTED"),
    },
    { name: "server error", failure: httpFailure(500) },
    { name: "service unavailable", failure: httpFailure(503) },
    { name: "forbidden response", failure: httpFailure(403) },
  ])(
    "startup refresh $name preserves state and allows a later attempt",
    async ({ failure }) => {
      await seedSession();
      await useAuth.getState().setAccessToken(null);

      const beforeAuth = useAuth.getState();
      const beforeProfile = userProfileRecord.getState();
      const beforeWorkouts = useWorkoutSessionStore.getState();

      jest.mocked(axios.post).mockRejectedValueOnce(failure);

      const first = beginBootstrap();
      await first.completion;
      await waitForCredentialMutations();

      expect(first.onComplete).toHaveBeenCalledTimes(1);
      expect(useAuth.getState()).toEqual(beforeAuth);
      expect(userProfileRecord.getState()).toEqual(beforeProfile);
      expect(useWorkoutSessionStore.getState()).toEqual(beforeWorkouts);
      expect(authBridge.getAccessToken()).toBeNull();
      expect(authBridge.getRefreshToken()).toBe(beforeAuth.refreshToken);
      expect(loadMeApi).not.toHaveBeenCalled();
      expect(loadMyProfile).not.toHaveBeenCalled();
      expect(axios.post).toHaveBeenCalledTimes(1);
      expect(axios.post).toHaveBeenCalledWith(
        expect.stringContaining("/auth/refresh"),
        { refresh_token: beforeAuth.refreshToken },
        {
          headers: { "Content-Type": "application/json" },
          timeout: 15_000,
        },
      );

      // Explicitly start another attempt; bootstrap does not retry itself.
      jest
        .mocked(axios.post)
        .mockResolvedValueOnce(response({ access_token: "restored-a" }));
      jest.mocked(loadMeApi).mockResolvedValueOnce(response(userA));

      const second = beginBootstrap();
      await second.completion;
      await waitForCredentialMutations();

      expect(second.onComplete).toHaveBeenCalledTimes(1);
      expect(axios.post).toHaveBeenCalledTimes(2);
      expect(useAuth.getState()).toEqual({
        ...beforeAuth,
        credentialStorage: expect.objectContaining({
          operation: "write",
          status: "succeeded",
          sessionGeneration: beforeAuth.sessionGeneration,
          operationId: expect.any(Number),
        }),
        accessToken: "restored-a",
        user: userA,
      });
      expect(authBridge.getAccessToken()).toBe("restored-a");
      expect(authBridge.getRefreshToken()).toBe(beforeAuth.refreshToken);
      expect(userProfileRecord.getState()).toEqual(beforeProfile);
      expect(useWorkoutSessionStore.getState()).toEqual(beforeWorkouts);
    },
  );

  test("malformed startup refresh does not partially apply credentials", async () => {
    await seedSession();
    await useAuth.getState().setAccessToken(null);

    const beforeAuth = useAuth.getState();
    const beforeProfile = userProfileRecord.getState();
    const beforeWorkouts = useWorkoutSessionStore.getState();

    jest.mocked(axios.post).mockResolvedValueOnce(
      response({
        access_token: "must-not-be-applied",
        refresh_token: "",
      }),
    );

    const run = beginBootstrap();
    await run.completion;

    expect(run.onComplete).toHaveBeenCalledTimes(1);
    expect(useAuth.getState()).toEqual(beforeAuth);
    expect(userProfileRecord.getState()).toEqual(beforeProfile);
    expect(useWorkoutSessionStore.getState()).toEqual(beforeWorkouts);
    expect(authBridge.getAccessToken()).toBeNull();
    expect(authBridge.getRefreshToken()).toBe(beforeAuth.refreshToken);
    expect(loadMeApi).not.toHaveBeenCalled();
    expect(loadMyProfile).not.toHaveBeenCalled();
    expect(axios.post).toHaveBeenCalledTimes(1);
  });

  describe.each(["user", "profile"] as const)("%s loading", (stage) => {
    test.each([
      {
        name: "network failure",
        failure: new AxiosError("Network error", "ERR_NETWORK"),
      },
      { name: "server error", failure: httpFailure(500) },
      { name: "resource 401", failure: httpFailure(401) },
    ])(
      "$name after successful refresh preserves the session",
      async ({ failure }) => {
        await seedSession();
        await useAuth.getState().setAccessToken(null);

        // Make the existing profile eligible for reloading.
        userProfileRecord.setState({
          status: "error",
          availability: "present",
          error: "Previous profile failure",
        });

        const beforeAuth = useAuth.getState();
        const beforeProfile = userProfileRecord.getState();
        const beforeWorkouts = useWorkoutSessionStore.getState();

        jest
          .mocked(axios.post)
          .mockResolvedValueOnce(response({ access_token: "restored-a" }));

        if (stage === "user") {
          jest.mocked(loadMeApi).mockRejectedValueOnce(failure);
        } else {
          jest.mocked(loadMeApi).mockResolvedValueOnce(response(userA));
          jest.mocked(loadMyProfile).mockRejectedValueOnce(failure);
        }

        const first = beginBootstrap();
        await first.completion;
        await waitForCredentialMutations();

        expect(first.onComplete).toHaveBeenCalledTimes(1);
        expect(useAuth.getState()).toEqual({
          ...beforeAuth,
          credentialStorage: expect.objectContaining({
            operation: "write",
            status: "succeeded",
            sessionGeneration: beforeAuth.sessionGeneration,
            operationId: expect.any(Number),
          }),
          accessToken: "restored-a",
        });
        expect(authBridge.getAccessToken()).toBe("restored-a");
        expect(authBridge.getRefreshToken()).toBe(beforeAuth.refreshToken);
        expect(useWorkoutSessionStore.getState()).toEqual(beforeWorkouts);
        expect(axios.post).toHaveBeenCalledTimes(1);
        expect(loadMeApi).toHaveBeenCalledTimes(1);

        if (stage === "user") {
          expect(loadMyProfile).not.toHaveBeenCalled();
          expect(userProfileRecord.getState()).toEqual(beforeProfile);
        } else {
          expect(loadMyProfile).toHaveBeenCalledTimes(1);
          expect(userProfileRecord.getState()).toEqual({
            ...beforeProfile,
            status: "error",
            error: failure.message,
          });
        }

        jest.mocked(loadMeApi).mockResolvedValueOnce(response(userA));
        jest.mocked(loadMyProfile).mockResolvedValueOnce(beforeProfile.profile);

        const second = beginBootstrap();
        await second.completion;
        await waitForCredentialMutations();

        expect(second.onComplete).toHaveBeenCalledTimes(1);
        expect(axios.post).toHaveBeenCalledTimes(1);
        expect(loadMeApi).toHaveBeenCalledTimes(2);
        expect(loadMyProfile).toHaveBeenCalledTimes(stage === "user" ? 1 : 2);
        await waitForCredentialMutations();
        expect(userProfileRecord.getState()).toEqual({
          ...beforeProfile,
          status: "ready",
          error: null,
        });
        expect(useWorkoutSessionStore.getState()).toEqual(beforeWorkouts);
      },
    );
  });

  test.each(["effect cancellation", "account replacement"] as const)(
    "%s prevents a late refresh 401 from clearing the session",
    async (change) => {
      await seedSession();
      await useAuth.getState().setAccessToken(null);

      const pending = deferred<AxiosResponse>();
      jest.mocked(axios.post).mockReturnValueOnce(pending.promise);

      let cancelled = false;
      const onComplete = jest.fn();

      const completion = bootstrapAuth({
        generation: useAuth.getState().sessionGeneration,
        isCancelled: () => cancelled,
        onComplete,
      });

      if (change === "effect cancellation") {
        cancelled = true;
      } else {
        await loginAsB();
      }

      const currentAuth = useAuth.getState();
      const currentProfile = userProfileRecord.getState();
      const currentWorkouts = useWorkoutSessionStore.getState();
      const userCalls = jest.mocked(loadMeApi).mock.calls.length;

      pending.reject(httpFailure(401));
      await completion;

      expect(onComplete).not.toHaveBeenCalled();
      expect(useAuth.getState()).toEqual(currentAuth);
      expect(userProfileRecord.getState()).toEqual(currentProfile);
      expect(useWorkoutSessionStore.getState()).toEqual(currentWorkouts);
      expect(authBridge.getAccessToken()).toBe(currentAuth.accessToken);
      expect(authBridge.getRefreshToken()).toBe(currentAuth.refreshToken);
      expect(loadMeApi).toHaveBeenCalledTimes(userCalls);
      expect(loadMyProfile).toHaveBeenCalledTimes(
        change === "account replacement" ? 1 : 0,
      );
    },
  );
});

describe("credential restoration", () => {
  const storedSession = {
    accessToken: "stored-access",
    refreshToken: "stored-refresh",
    user: userA,
  };

  function stored(state: unknown = storedSession): string {
    return JSON.stringify({ state, version: 0 });
  }

  beforeEach(() => {
    useAuth.setState({ hydrated: false });
  });

  test.each([
    {
      name: "missing key",
      raw: null,
      status: "missing",
    },
    {
      name: "cleared record",
      raw: stored({
        accessToken: null,
        refreshToken: null,
        user: null,
      }),
      status: "missing",
    },
    {
      name: "malformed JSON",
      raw: "{",
      status: "malformed",
    },
    {
      name: "malformed record",
      raw: stored({ ...storedSession, accessToken: 123 }),
      status: "malformed",
    },
    {
      name: "unreadable storage",
      raw: null,
      status: "unreadable",
    },
  ] as const)(
    "$name finishes hydration without modifying storage",
    async ({ raw, status }) => {
      if (status === "unreadable") {
        jest
          .mocked(SecureStore.getItemAsync)
          .mockRejectedValueOnce(new Error("SecureStore unavailable"));
      } else {
        jest.mocked(SecureStore.getItemAsync).mockResolvedValueOnce(raw);
      }

      const before = useAuth.getState();
      const completion = before.restoreCredentials();

      expect(useAuth.getState()).toMatchObject({
        hydrated: false,
        restorationStatus: "reading",
      });

      await completion;

      expect(useAuth.getState()).toEqual({
        ...before,
        hydrated: true,
        restorationStatus: status,
      });
      expect(authBridge.getAccessToken()).toBeNull();
      expect(authBridge.getRefreshToken()).toBeNull();
      expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
      expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
      expect(loginApi).not.toHaveBeenCalled();
      expect(loadMeApi).not.toHaveBeenCalled();
      expect(logoutApi).not.toHaveBeenCalled();
      expect(axios.post).not.toHaveBeenCalled();
    },
  );

  test.each([
    {
      name: "existing credentials and cached identity",
      raw: stored(),
      expected: storedSession,
    },
    {
      name: "refresh-only credentials and cached identity",
      raw: stored({ ...storedSession, accessToken: null }),
      expected: { ...storedSession, accessToken: null },
    },
    {
      name: "credentials without a cached user",
      raw: stored({ ...storedSession, user: null }),
      expected: { ...storedSession, user: null },
    },
    {
      name: "compatible unversioned envelope",
      raw: JSON.stringify({ state: storedSession }),
      expected: storedSession,
    },
  ])("restores $name without writing", async ({ raw, expected }) => {
    jest.mocked(SecureStore.getItemAsync).mockResolvedValueOnce(raw);
    const generation = useAuth.getState().sessionGeneration;

    await useAuth.getState().restoreCredentials();

    expect(useAuth.getState()).toMatchObject({
      ...expected,
      hydrated: true,
      restorationStatus: "valid",
      sessionGeneration: generation,
    });
    expect(authBridge.getAccessToken()).toBe(expected.accessToken);
    expect(authBridge.getRefreshToken()).toBe(expected.refreshToken);
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
    expect(loadMeApi).not.toHaveBeenCalled();
  });

  test("hydration and restoration status changes do not write credentials", () => {
    useAuth.setState({ restorationStatus: "reading" });
    useAuth.setState({
      hydrated: true,
      restorationStatus: "unreadable",
    });

    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
  });

  describe.each(["logout", "replacement", "tokens", "access"] as const)(
    "%s during restoration",
    (change) => {
      test.each(["valid", "missing", "malformed", "unreadable"] as const)(
        "ignores a stale %s read",
        async (outcome) => {
          await seedSession();
          useAuth.setState({ hydrated: false });

          const pending = deferred<string | null>();
          jest
            .mocked(SecureStore.getItemAsync)
            .mockReturnValueOnce(pending.promise);

          const generation = useAuth.getState().sessionGeneration;
          const oldRestoration = useAuth.getState().restoreCredentials();

          if (change === "logout") {
            await useAuth.getState().logout();
          } else if (change === "replacement") {
            await loginAsB();
          } else if (change === "tokens") {
            await useAuth.getState().setTokens("new-access", "new-refresh");
          } else {
            await useAuth.getState().setAccessToken("new-access");
          }

          const currentAuth = useAuth.getState();
          const currentProfile = userProfileRecord.getState();
          const currentWorkouts = useWorkoutSessionStore.getState();
          const writeCount = jest.mocked(SecureStore.setItemAsync).mock.calls
            .length;
          const deleteCount = jest.mocked(SecureStore.deleteItemAsync).mock
            .calls.length;

          expect(currentAuth.hydrated).toBe(true);
          expect(currentAuth.restorationStatus).toBe("idle");

          if (change === "tokens" || change === "access") {
            expect(currentAuth.sessionGeneration).toBe(generation);
          } else {
            expect(currentAuth.sessionGeneration).toBeGreaterThan(generation);
          }

          if (outcome === "unreadable") {
            pending.reject(new Error("Old read failed"));
          } else {
            pending.resolve(
              outcome === "valid"
                ? stored()
                : outcome === "missing"
                  ? null
                  : "{",
            );
          }

          await oldRestoration;

          expect(useAuth.getState()).toEqual(currentAuth);
          expect(userProfileRecord.getState()).toEqual(currentProfile);
          expect(useWorkoutSessionStore.getState()).toEqual(currentWorkouts);
          expect(authBridge.getAccessToken()).toBe(currentAuth.accessToken);
          expect(authBridge.getRefreshToken()).toBe(currentAuth.refreshToken);
          expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(writeCount);
          expect(SecureStore.deleteItemAsync).toHaveBeenCalledTimes(
            deleteCount,
          );
        },
      );
    },
  );

  test.each(["success", "failure"] as const)(
    "an older read %s cannot replace a newer restoration",
    async (outcome) => {
      const firstRead = deferred<string | null>();
      const secondRead = deferred<string | null>();

      jest
        .mocked(SecureStore.getItemAsync)
        .mockReturnValueOnce(firstRead.promise)
        .mockReturnValueOnce(secondRead.promise);

      const first = useAuth.getState().restoreCredentials();
      const second = useAuth.getState().restoreCredentials();

      secondRead.resolve(
        stored({ ...storedSession, accessToken: "newer-read-access" }),
      );
      await second;

      const current = useAuth.getState();

      expect(current).toMatchObject({
        accessToken: "newer-read-access",
        hydrated: true,
        restorationStatus: "valid",
      });

      if (outcome === "success") {
        firstRead.resolve(stored());
      } else {
        firstRead.reject(new Error("Older read failed"));
      }

      await first;

      expect(useAuth.getState()).toEqual(current);
      expect(authBridge.getAccessToken()).toBe("newer-read-access");
      expect(authBridge.getRefreshToken()).toBe("stored-refresh");
      expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
      expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
    },
  );

  test("does not read again after hydration has finished", async () => {
    await useAuth.getState().restoreCredentials();
    const current = useAuth.getState();

    jest.mocked(SecureStore.getItemAsync).mockClear();

    await useAuth.getState().restoreCredentials();

    expect(useAuth.getState()).toEqual(current);
    expect(SecureStore.getItemAsync).not.toHaveBeenCalled();
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
  });

  test("a restored refresh-only session survives a temporary bootstrap failure", async () => {
    jest
      .mocked(SecureStore.getItemAsync)
      .mockResolvedValueOnce(stored({ ...storedSession, accessToken: null }));

    await useAuth.getState().restoreCredentials();
    const restored = useAuth.getState();

    jest
      .mocked(axios.post)
      .mockRejectedValueOnce(new AxiosError("Network error", "ERR_NETWORK"));

    const run = beginBootstrap();
    await run.completion;

    expect(run.onComplete).toHaveBeenCalledTimes(1);
    expect(useAuth.getState()).toEqual(restored);
    expect(useAuth.getState()).toMatchObject({
      accessToken: null,
      refreshToken: "stored-refresh",
      user: userA,
      hydrated: true,
      restorationStatus: "valid",
    });
    expect(authBridge.getAccessToken()).toBeNull();
    expect(authBridge.getRefreshToken()).toBe("stored-refresh");
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
    expect(loadMeApi).not.toHaveBeenCalled();
    expect(logoutApi).not.toHaveBeenCalled();
  });

  test("login still persists the compatible snapshot including cached identity", async () => {
    await loginAsB();

    const writes = jest.mocked(SecureStore.setItemAsync).mock.calls;
    expect(writes.length).toBeGreaterThan(0);

    const [key, raw] = writes[writes.length - 1];
    const persisted: unknown = JSON.parse(raw);

    expect(key).toBe("auth-secure");
    expect(persisted).toEqual({
      state: {
        accessToken: "access-b",
        refreshToken: "refresh-b",
        user: userB,
      },
      version: 0,
    });
  });
  test("preserves a newer cached user while restoration is pending", async () => {
    await seedSession();
    const before = useAuth.getState();

    const pendingUser = deferred<Awaited<ReturnType<typeof loadMeApi>>>();

    jest.mocked(loadMeApi).mockReturnValueOnce(pendingUser.promise);

    const userLoading = useAuth.getState().loadMe();

    // Deliberately construct an overlap that normal startup gating prevents.
    useAuth.setState({ hydrated: false });

    const pendingRead = deferred<string | null>();
    jest
      .mocked(SecureStore.getItemAsync)
      .mockReturnValueOnce(pendingRead.promise);

    const restoration = useAuth.getState().restoreCredentials();

    expect(useAuth.getState().restorationStatus).toBe("reading");

    const updatedUser = {
      ...userA,
      username: "updated-account-a",
    };

    pendingUser.resolve(response(updatedUser));
    await userLoading;
    await waitForCredentialMutations();
    const current = useAuth.getState();

    // Only the cached user changed: token or generation guards cannot
    // account for rejecting the pending restoration.
    expect(current).toMatchObject({
      accessToken: before.accessToken,
      refreshToken: before.refreshToken,
      sessionGeneration: before.sessionGeneration,
      user: updatedUser,
      hydrated: true,
      restorationStatus: "idle",
    });

    const writes = jest.mocked(SecureStore.setItemAsync).mock.calls;
    expect(writes.length).toBeGreaterThan(0);

    const writeCount = writes.length;
    const [key, raw] = writes[writeCount - 1];
    const persisted: unknown = JSON.parse(raw);

    expect(key).toBe("auth-secure");
    expect(persisted).toEqual({
      state: {
        accessToken: before.accessToken,
        refreshToken: before.refreshToken,
        user: updatedUser,
      },
      version: 0,
    });

    pendingRead.resolve(
      stored({
        accessToken: before.accessToken,
        refreshToken: before.refreshToken,
        user: before.user,
      }),
    );

    await restoration;

    expect(useAuth.getState()).toEqual(current);
    expect(authBridge.getAccessToken()).toBe(current.accessToken);
    expect(authBridge.getRefreshToken()).toBe(current.refreshToken);
    expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(writeCount);
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
  });
});

describe("credential storage integration", () => {
  const writeSucceeded = {
    operation: "write",
    status: "succeeded",
  } as const;

  const clearSucceeded = {
    operation: "clear",
    status: "succeeded",
  } as const;

  const writeFailed = {
    operation: "write",
    status: "failed",
    reason: "storage-failed",
  } as const;

  const clearFailed = {
    operation: "clear",
    status: "failed",
    reason: "storage-failed",
  } as const;

  const originalAdapter = api.defaults.adapter;

  let disk: string | null;
  let actions: Promise<unknown>[];
  let releases: (() => void)[];

  function track<T>(promise: Promise<T>): Promise<T> {
    actions.push(promise);
    return promise;
  }

  function currentOperationId(): number {
    const storage = useAuth.getState().credentialStorage;

    if (storage.status === "idle") {
      throw new Error("Expected a credential storage operation");
    }

    return storage.operationId;
  }

  function holdNativeMutation(kind: "write" | "delete") {
    const started = deferred<void>();
    const pending = deferred<void>();

    releases.push(() => pending.resolve(undefined));

    const run = async (commit: () => void) => {
      started.resolve(undefined);
      await pending.promise;
      commit();
    };

    if (kind === "write") {
      jest
        .mocked(SecureStore.setItemAsync)
        .mockImplementationOnce((_key, value) =>
          run(() => {
            disk = value;
          }),
        );
    } else {
      jest.mocked(SecureStore.deleteItemAsync).mockImplementationOnce(() =>
        run(() => {
          disk = null;
        }),
      );
    }

    return {
      started: started.promise,
      succeed: () => pending.resolve(undefined),
      fail: () => pending.reject(new Error("Native storage failed")),
    };
  }

  function unauthorizedRequest(config: InternalAxiosRequestConfig) {
    return new AxiosError(
      "Unauthorized",
      "ERR_BAD_REQUEST",
      config,
      undefined,
      { ...response({}), config, status: 401 },
    );
  }

  beforeEach(async () => {
    disk = null;
    actions = [];
    releases = [];

    jest.mocked(SecureStore.getItemAsync).mockImplementation(async () => disk);

    jest
      .mocked(SecureStore.setItemAsync)
      .mockImplementation(async (_key, value) => {
        disk = value;
      });

    jest.mocked(SecureStore.deleteItemAsync).mockImplementation(async () => {
      disk = null;
    });

    await seedSession();

    // Persist the cached identity supplied by seedSession as well.
    await useAuth.getState().setAccessToken("access-a");

    jest.mocked(SecureStore.getItemAsync).mockClear();
    jest.mocked(SecureStore.setItemAsync).mockClear();
    jest.mocked(SecureStore.deleteItemAsync).mockClear();
  });

  afterEach(async () => {
    for (const release of releases) {
      release();
    }

    try {
      await Promise.allSettled(actions);
      await waitForCredentialMutations();
    } finally {
      api.defaults.adapter = originalAdapter;
    }
  });

  test("exposes a pending write and returns its completed result", async () => {
    const before = useAuth.getState();
    const storedBefore = disk;
    const native = holdNativeMutation("write");

    const saving = track(useAuth.getState().setAccessToken("new-access"));
    let settled = false;

    void saving.then(() => {
      settled = true;
    });

    expect(useAuth.getState()).toMatchObject({
      accessToken: "new-access",
      sessionGeneration: before.sessionGeneration,
      restorationStatus: before.restorationStatus,
      credentialStorage: {
        operation: "write",
        status: "pending",
        sessionGeneration: before.sessionGeneration,
      },
    });

    await native.started;

    expect(settled).toBe(false);
    expect(disk).toBe(storedBefore);

    native.succeed();

    await expect(saving).resolves.toEqual(writeSucceeded);
    expect(useAuth.getState().credentialStorage).toMatchObject(writeSucceeded);

    await expect(readStoredCredentials()).resolves.toEqual({
      status: "valid",
      credentials: {
        accessToken: "new-access",
        refreshToken: "refresh-a",
        user: userA,
      },
    });

    // Publishing pending/completed status must not trigger extra writes.
    expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(1);
  });

  test("a failed write preserves memory and a later write can recover", async () => {
    const before = useAuth.getState();
    const profile = userProfileRecord.getState();
    const workouts = useWorkoutSessionStore.getState();
    const storedBefore = disk;

    jest
      .mocked(SecureStore.setItemAsync)
      .mockRejectedValueOnce(new Error("Write failed"));

    await expect(
      track(useAuth.getState().setAccessToken("new-access")),
    ).resolves.toEqual(writeFailed);

    expect(useAuth.getState()).toMatchObject({
      accessToken: "new-access",
      refreshToken: before.refreshToken,
      user: before.user,
      sessionGeneration: before.sessionGeneration,
      restorationStatus: before.restorationStatus,
      credentialStorage: writeFailed,
    });
    expect(authBridge.getAccessToken()).toBe("new-access");
    expect(userProfileRecord.getState()).toEqual(profile);
    expect(useWorkoutSessionStore.getState()).toEqual(workouts);
    expect(disk).toBe(storedBefore);

    const failedId = currentOperationId();

    await expect(
      track(useAuth.getState().setAccessToken("recovered-access")),
    ).resolves.toEqual(writeSucceeded);

    expect(currentOperationId()).toBeGreaterThan(failedId);
    expect(useAuth.getState().credentialStorage).toMatchObject(writeSucceeded);

    await expect(readStoredCredentials()).resolves.toMatchObject({
      status: "valid",
      credentials: {
        accessToken: "recovered-access",
        user: userA,
      },
    });
  });

  test("logout clears memory synchronously while durable clearing is pending", async () => {
    const storedBefore = disk;
    const native = holdNativeMutation("write");

    const clearing = track(useAuth.getState().logout());

    expectSessionCleared();
    expect(logoutApi).not.toHaveBeenCalled();
    expect(useAuth.getState().credentialStorage).toMatchObject({
      operation: "clear",
      status: "pending",
    });

    await native.started;
    expect(disk).toBe(storedBefore);

    native.succeed();

    await expect(clearing).resolves.toEqual(clearSucceeded);
    expect(useAuth.getState().credentialStorage).toMatchObject(clearSucceeded);

    await expect(readStoredCredentials()).resolves.toEqual({
      status: "missing",
    });
  });

  test("logout stays pending until fallback deletion succeeds", async () => {
    const storedBefore = disk;

    jest
      .mocked(SecureStore.setItemAsync)
      .mockRejectedValueOnce(new Error("Clearing write failed"));

    const deletion = holdNativeMutation("delete");
    const clearing = track(useAuth.getState().logout());

    expectSessionCleared();

    await deletion.started;

    expect(useAuth.getState().credentialStorage).toMatchObject({
      operation: "clear",
      status: "pending",
    });
    expect(disk).toBe(storedBefore);

    deletion.succeed();

    await expect(clearing).resolves.toEqual(clearSucceeded);
    expect(useAuth.getState().credentialStorage).toMatchObject(clearSucceeded);
    expect(disk).toBeNull();
  });

  test("failed durable logout is observable and another logout can recover", async () => {
    jest
      .mocked(SecureStore.setItemAsync)
      .mockRejectedValueOnce(new Error("Clearing write failed"));
    jest
      .mocked(SecureStore.deleteItemAsync)
      .mockRejectedValueOnce(new Error("Deletion failed"));

    const clearing = track(useAuth.getState().logout());

    expectSessionCleared();

    await expect(clearing).resolves.toEqual(clearFailed);
    expect(useAuth.getState().credentialStorage).toMatchObject(clearFailed);

    const failedId = currentOperationId();

    // A restart could still find these credentials after both attempts fail.
    await expect(readStoredCredentials()).resolves.toEqual({
      status: "valid",
      credentials: {
        accessToken: "access-a",
        refreshToken: "refresh-a",
        user: userA,
      },
    });

    await expect(track(useAuth.getState().logout())).resolves.toEqual(
      clearSucceeded,
    );

    expectSessionCleared();
    expect(currentOperationId()).toBeGreaterThan(failedId);
    expect(useAuth.getState().credentialStorage).toMatchObject(clearSucceeded);

    await expect(readStoredCredentials()).resolves.toEqual({
      status: "missing",
    });
  });

  test("an ignored logout promise records failure without rejecting", async () => {
    jest
      .mocked(SecureStore.setItemAsync)
      .mockRejectedValueOnce(new Error("Clearing write failed"));
    jest
      .mocked(SecureStore.deleteItemAsync)
      .mockRejectedValueOnce(new Error("Deletion failed"));

    // Models the Profile button ignoring the returned promise.
    void useAuth.getState().logout();

    expectSessionCleared();

    await waitForAuthState(
      (state) => state.credentialStorage.status === "failed",
    );

    expect(useAuth.getState().credentialStorage).toMatchObject(clearFailed);
  });

  describe.each(["access", "user"] as const)(
    "successive %s updates in one session",
    (latestChange) => {
      test.each(["success", "failure"] as const)(
        "an older %s cannot replace the latest operation status",
        async (oldOutcome) => {
          const generation = useAuth.getState().sessionGeneration;
          const olderNative = holdNativeMutation("write");
          const newerNative = holdNativeMutation("write");

          const older = track(
            useAuth.getState().setAccessToken("older-access"),
          );
          const olderId = currentOperationId();

          await olderNative.started;

          let newer: Promise<unknown>;

          if (latestChange === "access") {
            newer = track(useAuth.getState().setAccessToken("newest-access"));
          } else {
            jest
              .mocked(loadMeApi)
              .mockResolvedValueOnce(
                response({ ...userA, username: "newest-user" }),
              );
            newer = track(useAuth.getState().loadMe());
          }

          await waitForAuthState(
            (state) =>
              state.credentialStorage.status === "pending" &&
              state.credentialStorage.operationId > olderId,
          );

          const current = useAuth.getState();
          const newerId = currentOperationId();

          expect(current.sessionGeneration).toBe(generation);
          expect(current.accessToken).toBe(
            latestChange === "access" ? "newest-access" : "older-access",
          );
          expect(current.user).toEqual(
            latestChange === "user"
              ? { ...userA, username: "newest-user" }
              : userA,
          );

          if (oldOutcome === "success") {
            olderNative.succeed();
          } else {
            olderNative.fail();
          }

          await expect(older).resolves.toEqual(
            oldOutcome === "success" ? writeSucceeded : writeFailed,
          );
          await newerNative.started;

          expect(useAuth.getState()).toEqual(current);

          newerNative.fail();
          await waitForCredentialMutations();

          if (latestChange === "access") {
            await expect(newer).resolves.toEqual(writeFailed);
          } else {
            await expect(newer).resolves.toBeUndefined();
          }

          expect(useAuth.getState()).toMatchObject({
            accessToken: current.accessToken,
            refreshToken: current.refreshToken,
            user: current.user,
            sessionGeneration: generation,
            credentialStorage: {
              ...writeFailed,
              operationId: newerId,
              sessionGeneration: generation,
            },
          });
        },
      );
    },
  );

  test.each(["success", "failure"] as const)(
    "an old logout %s cannot change a replacement account's storage status",
    async (oldOutcome) => {
      const oldClear = holdNativeMutation("write");
      const replacementClear = holdNativeMutation("write");

      if (oldOutcome === "failure") {
        jest
          .mocked(SecureStore.deleteItemAsync)
          .mockRejectedValueOnce(new Error("Old deletion failed"));
      }

      const oldLogout = track(useAuth.getState().logout());
      const oldGeneration = useAuth.getState().sessionGeneration;

      await oldClear.started;

      const replacement = track(loginAsB());

      expectSessionCleared();

      await waitForAuthState(
        (state) =>
          state.accessToken === "access-b" &&
          state.user?.id === userB.id &&
          state.initialization.status === "ready" &&
          state.credentialStorage.status === "pending" &&
          state.credentialStorage.operation === "write",
      );

      const current = useAuth.getState();

      expect(current.sessionGeneration).toBeGreaterThan(oldGeneration);

      if (oldOutcome === "success") {
        oldClear.succeed();
      } else {
        oldClear.fail();
      }

      await expect(oldLogout).resolves.toEqual(
        oldOutcome === "success" ? clearSucceeded : clearFailed,
      );
      await replacementClear.started;

      expect(useAuth.getState()).toEqual(current);

      replacementClear.succeed();
      await replacement;

      expect(useAuth.getState()).toMatchObject({
        accessToken: "access-b",
        refreshToken: "refresh-b",
        user: userB,
        credentialStorage: {
          ...writeSucceeded,
          sessionGeneration: current.sessionGeneration,
        },
      });

      await expect(readStoredCredentials()).resolves.toEqual({
        status: "valid",
        credentials: {
          accessToken: "access-b",
          refreshToken: "refresh-b",
          user: userB,
        },
      });
    },
  );

  test("loadMe retains a newer cached user when its save fails", async () => {
    const before = useAuth.getState();
    const profile = userProfileRecord.getState();
    const workouts = useWorkoutSessionStore.getState();
    const updatedUser = { ...userA, username: "updated-user" };

    jest.mocked(loadMeApi).mockResolvedValueOnce(response(updatedUser));
    jest
      .mocked(SecureStore.setItemAsync)
      .mockRejectedValueOnce(new Error("User snapshot write failed"));

    await expect(track(useAuth.getState().loadMe())).resolves.toBeUndefined();
    await waitForCredentialMutations();

    expect(useAuth.getState()).toMatchObject({
      accessToken: before.accessToken,
      refreshToken: before.refreshToken,
      user: updatedUser,
      sessionGeneration: before.sessionGeneration,
      credentialStorage: writeFailed,
    });
    expect(userProfileRecord.getState()).toEqual(profile);
    expect(useWorkoutSessionStore.getState()).toEqual(workouts);
  });

  test.each(["login", "registration"] as const)(
    "%s succeeds in memory despite storage failures",
    async (action) => {
      jest
        .mocked(SecureStore.setItemAsync)
        .mockRejectedValue(new Error("Writes unavailable"));
      jest
        .mocked(SecureStore.deleteItemAsync)
        .mockRejectedValue(new Error("Deletion unavailable"));

      jest.mocked(registerApi).mockResolvedValueOnce(response(userB));
      jest.mocked(loginApi).mockResolvedValueOnce(
        response({
          access_token: "access-b",
          refresh_token: "refresh-b",
        }),
      );
      jest.mocked(loadMeApi).mockResolvedValueOnce(response(userB));

      const completion = track(
        action === "login"
          ? useAuth.getState().doLogin("account-b", "password")
          : useAuth
              .getState()
              .doRegister("b@example.com", "account-b", "password"),
      );

      expectSessionCleared();

      await expect(completion).resolves.toBeUndefined();
      await waitForCredentialMutations();

      expect(useAuth.getState()).toMatchObject({
        accessToken: "access-b",
        refreshToken: "refresh-b",
        user: userB,
        credentialStorage: writeFailed,
      });
      expect(authBridge.getAccessToken()).toBe("access-b");
      expect(authBridge.getRefreshToken()).toBe("refresh-b");
    },
  );

  test("bootstrap continues after valid refreshed credentials cannot be saved", async () => {
    await useAuth.getState().setAccessToken(null);
    const generation = useAuth.getState().sessionGeneration;

    jest
      .mocked(axios.post)
      .mockResolvedValueOnce(response({ access_token: "restored-access" }));
    jest.mocked(loadMeApi).mockResolvedValueOnce(response(userA));
    jest
      .mocked(SecureStore.setItemAsync)
      .mockRejectedValue(new Error("Writes unavailable"));

    const run = beginBootstrap();
    await track(run.completion);
    await waitForCredentialMutations();

    expect(run.onComplete).toHaveBeenCalledTimes(1);
    expect(useAuth.getState()).toMatchObject({
      accessToken: "restored-access",
      refreshToken: "refresh-a",
      user: userA,
      sessionGeneration: generation,
      credentialStorage: writeFailed,
    });
    expect(authBridge.getAccessToken()).toBe("restored-access");
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
  });

  test("API refresh retries with valid in-memory tokens after a failed save", async () => {
    const generation = useAuth.getState().sessionGeneration;
    const seenHeaders: string[] = [];

    api.defaults.adapter = async (config) => {
      const authorization = String(config.headers.get("Authorization"));
      seenHeaders.push(authorization);

      if (authorization === "Bearer access-a") {
        throw unauthorizedRequest(config);
      }

      return { ...response(userA), config };
    };

    jest
      .mocked(axios.post)
      .mockResolvedValueOnce(response({ access_token: "refreshed-access" }));
    jest
      .mocked(SecureStore.setItemAsync)
      .mockRejectedValueOnce(new Error("Token write failed"));

    await expect(track(api.get("/users/me"))).resolves.toMatchObject({
      status: 200,
    });
    await waitForCredentialMutations();

    expect(seenHeaders).toEqual(["Bearer access-a", "Bearer refreshed-access"]);
    expect(useAuth.getState()).toMatchObject({
      accessToken: "refreshed-access",
      refreshToken: "refresh-a",
      user: userA,
      sessionGeneration: generation,
      credentialStorage: writeFailed,
    });
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
  });

  test("refresh rejection remains the API error when durable logout fails", async () => {
    api.defaults.adapter = async (config) => {
      throw unauthorizedRequest(config);
    };

    const rejection = new AxiosError(
      "Refresh credentials rejected",
      "ERR_BAD_REQUEST",
      undefined,
      undefined,
      { ...response({}), status: 401 },
    );

    jest.mocked(axios.post).mockRejectedValueOnce(rejection);
    jest
      .mocked(SecureStore.setItemAsync)
      .mockRejectedValueOnce(new Error("Clearing write failed"));
    jest
      .mocked(SecureStore.deleteItemAsync)
      .mockRejectedValueOnce(new Error("Deletion failed"));

    await expect(track(api.get("/users/me"))).rejects.toBe(rejection);

    expectSessionCleared();

    await waitForCredentialMutations();

    expect(useAuth.getState().credentialStorage).toMatchObject(clearFailed);
  });

  test.each(["access", "logout"] as const)(
    "the bridge forwards a failed %s storage result",
    async (action) => {
      jest
        .mocked(SecureStore.setItemAsync)
        .mockRejectedValueOnce(new Error("Write failed"));

      if (action === "logout") {
        jest
          .mocked(SecureStore.deleteItemAsync)
          .mockRejectedValueOnce(new Error("Deletion failed"));
      }

      const completion = track(
        action === "access"
          ? authBridge.callSetAccessToken("bridge-access")
          : authBridge.callLogout(),
      );

      if (action === "logout") {
        expectSessionCleared();
      } else {
        expect(useAuth.getState().accessToken).toBe("bridge-access");
      }

      await expect(completion).resolves.toEqual(
        action === "access" ? writeFailed : clearFailed,
      );
    },
  );

  test.each([
    "login",
    "registration",
    "loadMe",
    "bootstrap",
    "API refresh",
  ] as const)(
    "%s can finish while a native mutation remains pending",
    async (flow) => {
      if (flow === "bootstrap") {
        await useAuth.getState().setAccessToken(null);
      }

      jest.mocked(SecureStore.setItemAsync).mockClear();

      const native = holdNativeMutation("write");
      const receipt = track(
        useAuth.getState().setAccessToken(useAuth.getState().accessToken),
      );

      await native.started;

      if (flow === "login" || flow === "registration") {
        jest.mocked(registerApi).mockResolvedValueOnce(response(userB));
        jest.mocked(loginApi).mockResolvedValueOnce(
          response({
            access_token: "access-b",
            refresh_token: "refresh-b",
          }),
        );
        jest.mocked(loadMeApi).mockResolvedValueOnce(response(userB));

        const authentication =
          flow === "login"
            ? useAuth.getState().doLogin("account-b", "password")
            : useAuth
                .getState()
                .doRegister("b@example.com", "account-b", "password");

        await expect(track(authentication)).resolves.toBeUndefined();

        expect(useAuth.getState()).toMatchObject({
          accessToken: "access-b",
          user: userB,
        });
      } else if (flow === "loadMe") {
        const updatedUser = { ...userA, username: "updated-user" };
        jest.mocked(loadMeApi).mockResolvedValueOnce(response(updatedUser));

        await expect(
          track(useAuth.getState().loadMe()),
        ).resolves.toBeUndefined();

        expect(useAuth.getState().user).toEqual(updatedUser);
      } else if (flow === "bootstrap") {
        jest
          .mocked(axios.post)
          .mockResolvedValueOnce(response({ access_token: "restored-access" }));
        jest.mocked(loadMeApi).mockResolvedValueOnce(response(userA));

        const run = beginBootstrap();
        await track(run.completion);

        expect(run.onComplete).toHaveBeenCalledTimes(1);
        expect(useAuth.getState()).toMatchObject({
          accessToken: "restored-access",
          user: userA,
        });
      } else {
        api.defaults.adapter = async (config) => {
          if (config.headers.get("Authorization") === "Bearer access-a") {
            throw unauthorizedRequest(config);
          }

          return { ...response(userA), config };
        };

        jest
          .mocked(axios.post)
          .mockResolvedValueOnce(
            response({ access_token: "refreshed-access" }),
          );

        await expect(track(api.get("/users/me"))).resolves.toMatchObject({
          status: 200,
        });

        expect(useAuth.getState().accessToken).toBe("refreshed-access");
      }

      // Authentication completed without releasing the native operation.
      expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(1);
      expect(useAuth.getState().credentialStorage.status).toBe("pending");

      native.succeed();
      await receipt;
      await waitForCredentialMutations();
    },
  );

  test("refresh rejection reaches callers while durable clearing is blocked", async () => {
    const native = holdNativeMutation("write");
    const receipt = track(useAuth.getState().setAccessToken("access-a"));

    await native.started;

    api.defaults.adapter = async (config) => {
      throw unauthorizedRequest(config);
    };

    const rejection = new AxiosError(
      "Refresh credentials rejected",
      "ERR_BAD_REQUEST",
      undefined,
      undefined,
      { ...response({}), status: 401 },
    );

    jest.mocked(axios.post).mockRejectedValueOnce(rejection);

    await expect(track(api.get("/users/me"))).rejects.toBe(rejection);

    expectSessionCleared();
    expect(useAuth.getState().credentialStorage).toMatchObject({
      operation: "clear",
      status: "pending",
    });

    native.succeed();
    await receipt;
    await waitForCredentialMutations();
  });
  test.each(["success", "rejection"] as const)(
    "shared refresh %s settles while durable storage remains blocked",
    async (outcome) => {
      await useAuth.getState().setAccessToken(null);

      const native = holdNativeMutation("write");
      const receipt = track(useAuth.getState().setAccessToken(null));

      await native.started;

      const pending = deferred<AxiosResponse>();
      jest.mocked(axios.post).mockReturnValueOnce(pending.promise);
      jest.mocked(loadMeApi).mockResolvedValueOnce(response(userA));

      api.defaults.adapter = async (config) => {
        if (config.headers.get("Authorization") !== "Bearer shared-access") {
          throw unauthorizedRequest(config);
        }

        return { ...response(userA), config };
      };

      const run = beginBootstrap();
      const results = track(
        Promise.allSettled([run.completion, api.get("/shared-refresh")]),
      );

      await new Promise<void>((resolve) => setImmediate(resolve));

      if (outcome === "success") {
        pending.resolve(response({ access_token: "shared-access" }));
      } else {
        pending.reject(unauthorizedRequest({ headers: new AxiosHeaders() }));
      }

      const settled = await results;

      expect(axios.post).toHaveBeenCalledTimes(1);
      expect(settled.map((result) => result.status)).toEqual([
        "fulfilled",
        outcome === "success" ? "fulfilled" : "rejected",
      ]);

      expect(run.onComplete).toHaveBeenCalledTimes(
        outcome === "success" ? 1 : 0,
      );
      expect(useAuth.getState().credentialStorage).toMatchObject({
        status: "pending",
        operation: outcome === "success" ? "write" : "clear",
      });

      if (outcome === "success") {
        expect(useAuth.getState().accessToken).toBe("shared-access");
      } else {
        expectSessionCleared();
      }

      // Only release native storage after both callers have settled.
      native.succeed();
      await receipt;
    },
  );

  test("central initialization reaches ready while credential storage remains pending", async () => {
    const native = holdNativeMutation("write");
    const receipt = track(useAuth.getState().setAccessToken("access-a"));

    await native.started;

    jest.mocked(loadMeApi).mockResolvedValueOnce(response(userA));

    const run = initializeAuth();
    await track(run.completion);

    const initialization = useAuth.getState().initialization;

    expect(initialization).toEqual({
      status: "ready",
      attemptId: run.attemptId,
    });
    expect(useAuth.getState().credentialStorage.status).toBe("pending");

    native.succeed();
    await receipt;
    await waitForCredentialMutations();

    expect(useAuth.getState().initialization).toEqual(initialization);
  });
});

describe("bootstrap shared refresh coordination", () => {
  type Outcome = "success" | "rejection" | "temporary";

  const originalAdapter = api.defaults.adapter;

  function startBootstrap() {
    let cancelled = false;
    const onComplete = jest.fn();

    const completion = bootstrapAuth({
      generation: useAuth.getState().sessionGeneration,
      isCancelled: () => cancelled,
      onComplete,
    });

    return {
      completion,
      onComplete,
      cancel: () => {
        cancelled = true;
      },
    };
  }

  function unauthorized(config: InternalAxiosRequestConfig) {
    return new AxiosError(
      "Unauthorized",
      "ERR_BAD_REQUEST",
      config,
      undefined,
      { ...response({}), config, status: 401 },
    );
  }

  function holdRefresh(outcome: Outcome) {
    const pending = deferred<AxiosResponse>();

    const failure =
      outcome === "rejection"
        ? unauthorized({ headers: new AxiosHeaders() })
        : new AxiosError("Network error", "ERR_NETWORK");

    jest.mocked(axios.post).mockReturnValueOnce(pending.promise);

    return {
      failure,
      finish: () => {
        if (outcome === "success") {
          pending.resolve(response({ access_token: "shared-access" }));
        } else {
          pending.reject(failure);
        }
      },
    };
  }

  async function flushRequests() {
    await new Promise<void>((resolve) => setImmediate(resolve));
  }

  beforeEach(async () => {
    await seedSession();
    await useAuth.getState().setAccessToken(null);

    jest.mocked(loadMeApi).mockResolvedValue(response(userA));
  });

  afterEach(() => {
    api.defaults.adapter = originalAdapter;
  });

  describe.each(["success", "rejection", "temporary"] as const)(
    "%s",
    (outcome) => {
      test.each([
        { cancelFirst: false, cancelSecond: false },
        { cancelFirst: true, cancelSecond: false },
        { cancelFirst: false, cancelSecond: true },
        { cancelFirst: true, cancelSecond: true },
      ])(
        "overlap: first cancelled=$cancelFirst, second cancelled=$cancelSecond",
        async ({ cancelFirst, cancelSecond }) => {
          const refresh = holdRefresh(outcome);
          const apply = jest.spyOn(useAuth.getState(), "setAccessToken");
          const logout = jest.spyOn(useAuth.getState(), "logout");

          const before = useAuth.getState();
          const beforeProfile = userProfileRecord.getState();
          const beforeWorkouts = useWorkoutSessionStore.getState();

          const first = startBootstrap();
          if (cancelFirst) first.cancel();

          // A new caller can join even after the first has cancelled.
          const second = startBootstrap();
          if (cancelSecond) second.cancel();

          const callsWhilePending = jest.mocked(axios.post).mock.calls.length;

          refresh.finish();

          await Promise.all([first.completion, second.completion]);
          await waitForCredentialMutations();

          const eligibleCount = Number(!cancelFirst) + Number(!cancelSecond);

          expect(callsWhilePending).toBe(1);
          expect(axios.post).toHaveBeenCalledTimes(1);

          expect(first.onComplete).toHaveBeenCalledTimes(
            !cancelFirst && outcome !== "rejection" ? 1 : 0,
          );
          expect(second.onComplete).toHaveBeenCalledTimes(
            !cancelSecond && outcome !== "rejection" ? 1 : 0,
          );

          expect(apply).toHaveBeenCalledTimes(
            eligibleCount > 0 && outcome === "success" ? 1 : 0,
          );
          expect(logout).toHaveBeenCalledTimes(
            eligibleCount > 0 && outcome === "rejection" ? 1 : 0,
          );
          expect(loadMeApi).toHaveBeenCalledTimes(
            outcome === "success" ? eligibleCount : 0,
          );

          if (eligibleCount === 0 || outcome === "temporary") {
            expect(useAuth.getState()).toEqual(before);
            expect(userProfileRecord.getState()).toEqual(beforeProfile);
            expect(useWorkoutSessionStore.getState()).toEqual(beforeWorkouts);
          } else if (outcome === "rejection") {
            expectSessionCleared();
            expect(useAuth.getState().sessionGeneration).toBe(
              before.sessionGeneration + 1,
            );
          } else {
            expect(useAuth.getState()).toMatchObject({
              accessToken: "shared-access",
              refreshToken: "refresh-a",
              sessionGeneration: before.sessionGeneration,
            });
          }
        },
      );

      test.each([
        { first: "bootstrap", change: "keep" },
        { first: "bootstrap", change: "cancel-bootstrap" },
        { first: "api", change: "cancel-bootstrap" },
        { first: "bootstrap", change: "cancel-all" },
        { first: "bootstrap", change: "replace" },
      ] as const)(
        "API sharing: $first starts, then $change",
        async ({ first, change }) => {
          const refresh = holdRefresh(outcome);
          const controller = new AbortController();
          const apply = jest.spyOn(useAuth.getState(), "setAccessToken");
          const logout = jest.spyOn(useAuth.getState(), "logout");

          const adapter = jest.fn(
            async (config: InternalAxiosRequestConfig) => {
              if (
                config.headers.get("Authorization") !== "Bearer shared-access"
              ) {
                throw unauthorized(config);
              }

              return { ...response(userA), config };
            },
          );

          api.defaults.adapter = adapter;

          const startRequest = () =>
            Promise.allSettled([
              api.get("/shared-refresh", {
                signal: controller.signal,
              }),
            ]);

          let run: ReturnType<typeof startBootstrap>;
          let request: ReturnType<typeof startRequest>;

          if (first === "api") {
            request = startRequest();
            await flushRequests();
            run = startBootstrap();
          } else {
            run = startBootstrap();
            request = startRequest();
          }

          await flushRequests();

          if (change !== "keep") run.cancel();
          if (change === "cancel-all") controller.abort();
          if (change === "replace") await loginAsB();

          const currentAuth = useAuth.getState();
          const currentProfile = userProfileRecord.getState();
          const currentWorkouts = useWorkoutSessionStore.getState();
          const userCalls = jest.mocked(loadMeApi).mock.calls.length;
          const callsWhilePending = jest.mocked(axios.post).mock.calls.length;

          refresh.finish();

          const [result] = await request;
          await run.completion;
          await waitForCredentialMutations();

          expect(callsWhilePending).toBe(1);
          expect(axios.post).toHaveBeenCalledTimes(1);

          const eligible = change !== "cancel-all" && change !== "replace";

          expect(apply).toHaveBeenCalledTimes(
            eligible && outcome === "success" ? 1 : 0,
          );
          expect(logout).toHaveBeenCalledTimes(
            eligible && outcome === "rejection" ? 1 : 0,
          );
          expect(run.onComplete).toHaveBeenCalledTimes(
            change === "keep" && outcome !== "rejection" ? 1 : 0,
          );
          expect(loadMeApi).toHaveBeenCalledTimes(
            userCalls + (change === "keep" && outcome === "success" ? 1 : 0),
          );

          if (!eligible) {
            expect(result.status).toBe("rejected");
            if (result.status === "rejected") {
              expect(isCancel(result.reason)).toBe(true);
            }

            expect(useAuth.getState()).toEqual(currentAuth);
            expect(userProfileRecord.getState()).toEqual(currentProfile);
            expect(useWorkoutSessionStore.getState()).toEqual(currentWorkouts);
            expect(adapter).toHaveBeenCalledTimes(1);
          } else if (outcome === "success") {
            expect(result.status).toBe("fulfilled");
            expect(adapter).toHaveBeenCalledTimes(2);
            expect(useAuth.getState()).toMatchObject({
              accessToken: "shared-access",
              refreshToken: "refresh-a",
              sessionGeneration: currentAuth.sessionGeneration,
            });
          } else {
            expect(result).toEqual({
              status: "rejected",
              reason: refresh.failure,
            });
            expect(adapter).toHaveBeenCalledTimes(1);

            if (outcome === "rejection") {
              expectSessionCleared();
              expect(useAuth.getState().sessionGeneration).toBe(
                currentAuth.sessionGeneration + 1,
              );
            } else {
              expect(useAuth.getState()).toEqual(currentAuth);
              expect(userProfileRecord.getState()).toEqual(currentProfile);
              expect(useWorkoutSessionStore.getState()).toEqual(
                currentWorkouts,
              );
            }
          }
        },
      );
    },
  );
});

describe("bootstrap result commit ownership", () => {
  beforeEach(async () => {
    await seedSession();

    jest.mocked(SecureStore.setItemAsync).mockClear();
    jest.mocked(SecureStore.deleteItemAsync).mockClear();
  });

  test("ineligible loaders do not request, change state or persist", async () => {
    const beforeAuth = useAuth.getState();
    const beforeProfile = userProfileRecord.getState();

    await useAuth.getState().loadMe(() => false);
    await userProfileRecord.getState().loadProfileMe(() => false);

    expect(loadMeApi).not.toHaveBeenCalled();
    expect(loadMyProfile).not.toHaveBeenCalled();
    expect(useAuth.getState()).toEqual(beforeAuth);
    expect(userProfileRecord.getState()).toEqual(beforeProfile);
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
  });

  test.each(["success", "failure"] as const)(
    "cancelled bootstrap user %s cannot overwrite a newer same-session result",
    async (outcome) => {
      const generation = useAuth.getState().sessionGeneration;
      const pending = deferred<Awaited<ReturnType<typeof loadMeApi>>>();

      jest.mocked(loadMeApi).mockReturnValueOnce(pending.promise);

      let cancelled = false;
      const onComplete = jest.fn();

      const oldRun = bootstrapAuth({
        generation,
        isCancelled: () => cancelled,
        onComplete,
      });

      cancelled = true;

      const updatedUser = {
        ...userA,
        username: "updated-account-a",
      };

      jest.mocked(loadMeApi).mockResolvedValueOnce(response(updatedUser));

      const newerRun = beginBootstrap();
      await newerRun.completion;
      await waitForCredentialMutations();

      const currentAuth = useAuth.getState();
      const currentProfile = userProfileRecord.getState();
      const currentWorkouts = useWorkoutSessionStore.getState();
      const writeCount = jest.mocked(SecureStore.setItemAsync).mock.calls
        .length;

      if (outcome === "success") {
        pending.resolve(
          response({
            ...userA,
            username: "obsolete-account-a",
          }),
        );
      } else {
        pending.reject(new Error("Old user request failed"));
      }

      await oldRun;
      await waitForCredentialMutations();

      expect(useAuth.getState()).toEqual(currentAuth);
      expect(useAuth.getState().user).toEqual(updatedUser);
      expect(useAuth.getState().sessionGeneration).toBe(generation);
      expect(userProfileRecord.getState()).toEqual(currentProfile);
      expect(useWorkoutSessionStore.getState()).toEqual(currentWorkouts);
      expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(writeCount);
      expect(loadMeApi).toHaveBeenCalledTimes(2);
      expect(loadMyProfile).not.toHaveBeenCalled();
      expect(onComplete).not.toHaveBeenCalled();
      expect(newerRun.onComplete).toHaveBeenCalledTimes(1);
    },
  );

  test.each(["success", "missing", "failure"] as const)(
    "cancelled bootstrap profile %s cannot overwrite a newer same-session result",
    async (outcome) => {
      const generation = useAuth.getState().sessionGeneration;
      const oldProfile = userProfileRecord.getState().profile;
      if (!oldProfile) throw new Error("Expected seeded profile");

      userProfileRecord.getState().clearProfile();

      const started = deferred<void>();
      const pending = deferred<Awaited<ReturnType<typeof loadMyProfile>>>();

      jest.mocked(loadMeApi).mockResolvedValueOnce(response(userA));
      jest.mocked(loadMyProfile).mockImplementationOnce(() => {
        started.resolve(undefined);
        return pending.promise;
      });

      let cancelled = false;
      const onComplete = jest.fn();

      const oldRun = bootstrapAuth({
        generation,
        isCancelled: () => cancelled,
        onComplete,
      });

      await started.promise;
      cancelled = true;

      const updatedProfile = {
        ...oldProfile,
        goal: "mobility",
      };

      jest.mocked(loadMyProfile).mockResolvedValueOnce(updatedProfile);

      await userProfileRecord.getState().loadProfileMe();
      await waitForCredentialMutations();

      const currentAuth = useAuth.getState();
      const currentProfile = userProfileRecord.getState();
      const currentWorkouts = useWorkoutSessionStore.getState();
      const writeCount = jest.mocked(SecureStore.setItemAsync).mock.calls
        .length;

      if (outcome === "failure") {
        pending.reject(new Error("Old profile request failed"));
      } else {
        pending.resolve(outcome === "missing" ? null : oldProfile);
      }

      await oldRun;
      await waitForCredentialMutations();

      expect(useAuth.getState()).toEqual(currentAuth);
      expect(useAuth.getState().sessionGeneration).toBe(generation);
      expect(userProfileRecord.getState()).toEqual(currentProfile);
      expect(userProfileRecord.getState()).toMatchObject({
        status: "ready",
        profile: updatedProfile,
        error: null,
      });
      expect(useWorkoutSessionStore.getState()).toEqual(currentWorkouts);
      expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(writeCount);
      expect(loadMyProfile).toHaveBeenCalledTimes(2);
      expect(onComplete).not.toHaveBeenCalled();
    },
  );

  test.each(["user", "profile"] as const)(
    "ignores a %s error after its caller becomes ineligible",
    async (stage) => {
      const pendingUser = deferred<Awaited<ReturnType<typeof loadMeApi>>>();
      const pendingProfile =
        deferred<Awaited<ReturnType<typeof loadMyProfile>>>();

      jest.mocked(loadMeApi).mockReturnValueOnce(pendingUser.promise);
      jest.mocked(loadMyProfile).mockReturnValueOnce(pendingProfile.promise);

      let eligible = true;

      const completion =
        stage === "user"
          ? useAuth.getState().loadMe(() => eligible)
          : userProfileRecord.getState().loadProfileMe(() => eligible);

      const beforeAuth = useAuth.getState();
      const beforeProfile = userProfileRecord.getState();

      eligible = false;

      const failure = new Error("Obsolete request failed");

      if (stage === "user") {
        pendingUser.reject(failure);
      } else {
        pendingProfile.reject(failure);
      }

      await expect(completion).resolves.toBeUndefined();

      expect(useAuth.getState()).toEqual(beforeAuth);
      expect(userProfileRecord.getState()).toEqual(beforeProfile);
      expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
    },
  );
});

describe("bootstrap child-request refresh eligibility", () => {
  const originalAdapter = api.defaults.adapter;

  const realAuth = jest.requireActual<typeof import("@/src/services/auth")>(
    "@/src/services/auth",
  );

  const realProfile = jest.requireActual<
    typeof import("@/src/services/profile")
  >("@/src/services/profile");

  afterEach(() => {
    api.defaults.adapter = originalAdapter;
  });

  describe.each(["user", "profile"] as const)("%s loading", (stage) => {
    test.each(["success", "rejection", "temporary"] as const)(
      "cancelled bootstrap ignores child refresh %s without another consumer",
      async (outcome) => {
        await seedSession();

        if (stage === "user") {
          jest.mocked(loadMeApi).mockImplementationOnce(realAuth.loadMe);
        } else {
          userProfileRecord.getState().clearProfile();
          jest.mocked(loadMeApi).mockResolvedValueOnce(response(userA));
          jest
            .mocked(loadMyProfile)
            .mockImplementationOnce(realProfile.loadMyProfile);
        }

        const adapter = jest.fn(async (config: InternalAxiosRequestConfig) => {
          throw new AxiosError(
            "Unauthorized",
            "ERR_BAD_REQUEST",
            config,
            undefined,
            { ...response({}), config, status: 401 },
          );
        });

        api.defaults.adapter = adapter;

        const refresh = deferred<AxiosResponse>();
        jest.mocked(axios.post).mockReturnValueOnce(refresh.promise);

        let cancelled = false;
        const onComplete = jest.fn();

        const run = bootstrapAuth({
          generation: useAuth.getState().sessionGeneration,
          isCancelled: () => cancelled,
          onComplete,
        });

        await new Promise<void>((resolve) => setImmediate(resolve));
        cancelled = true;
        await waitForCredentialMutations();

        const beforeAuth = useAuth.getState();
        const beforeProfile = userProfileRecord.getState();
        const beforeWorkouts = useWorkoutSessionStore.getState();
        const writeCount = jest.mocked(SecureStore.setItemAsync).mock.calls
          .length;

        if (outcome === "success") {
          refresh.resolve(response({ access_token: "must-not-be-applied" }));
        } else if (outcome === "rejection") {
          refresh.reject(
            new AxiosError(
              "Refresh rejected",
              "ERR_BAD_REQUEST",
              undefined,
              undefined,
              { ...response({}), status: 401 },
            ),
          );
        } else {
          refresh.reject(new AxiosError("Network error", "ERR_NETWORK"));
        }

        await run;
        await waitForCredentialMutations();

        expect(axios.post).toHaveBeenCalledTimes(1);
        expect(adapter).toHaveBeenCalledTimes(1);
        expect(useAuth.getState()).toEqual(beforeAuth);
        expect(userProfileRecord.getState()).toEqual(beforeProfile);
        expect(useWorkoutSessionStore.getState()).toEqual(beforeWorkouts);
        expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(writeCount);
        expect(onComplete).not.toHaveBeenCalled();
      },
    );
  });
});

describe("central initialization ownership", () => {
  test("coalesces callers, including synchronous subscribers", async () => {
    await seedSession();
    userProfileRecord.getState().clearProfile();

    const profileStarted = deferred<void>();
    const profileResult = deferred<Awaited<ReturnType<typeof loadMyProfile>>>();

    jest.mocked(loadMeApi).mockResolvedValueOnce(response(userA));
    jest.mocked(loadMyProfile).mockImplementationOnce(() => {
      profileStarted.resolve(undefined);
      return profileResult.promise;
    });

    let subscriberRun: ReturnType<typeof initializeAuth> | undefined;

    const unsubscribe = useAuth.subscribe((state) => {
      if (
        state.initialization.status === "initializing" &&
        state.initialization.attemptId !== null
      ) {
        subscriberRun = initializeAuth();
      }
    });

    const first = initializeAuth();
    unsubscribe();

    const second = initializeAuth();

    expect(second).toBe(first);
    expect(subscriberRun).toBe(first);
    expect(useAuth.getState().initialization).toEqual({
      status: "initializing",
      attemptId: first.attemptId,
    });

    await profileStarted.promise;

    expect(initializeAuth()).toBe(first);
    expect(loadMeApi).toHaveBeenCalledTimes(1);
    expect(loadMyProfile).toHaveBeenCalledTimes(1);

    profileResult.resolve(null);
    await first.completion;

    expect(useAuth.getState().initialization).toEqual({
      status: "ready",
      attemptId: first.attemptId,
    });

    // Initialization completion is not an onboarding/navigation decision.
    expect(userProfileRecord.getState().status).toBe("missing");
  });

  test.each([
    {
      hydrated: true,
      restorationStatus: "missing",
      expected: { status: "signed-out" },
    },
    {
      hydrated: true,
      restorationStatus: "unreadable",
      expected: {
        status: "recovery-required",
        reason: "credentials",
      },
    },
    {
      hydrated: true,
      restorationStatus: "malformed",
      expected: {
        status: "recovery-required",
        reason: "credentials",
      },
    },
  ] as const)(
    "classifies restoration=$restorationStatus without network or storage mutations",
    async ({ hydrated, restorationStatus, expected }) => {
      useAuth.setState({ hydrated, restorationStatus });

      const run = initializeAuth();
      await run.completion;

      expect(useAuth.getState().initialization).toEqual({
        ...expected,
        attemptId: run.attemptId,
      });
      expect(loadMeApi).not.toHaveBeenCalled();
      expect(loadMyProfile).not.toHaveBeenCalled();
      expect(axios.post).not.toHaveBeenCalled();
      expect(SecureStore.getItemAsync).not.toHaveBeenCalled();
      expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
      expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
    },
  );

  test("records a temporary failure without changing the session", async () => {
    await seedSession();
    const before = useAuth.getState();

    jest
      .mocked(loadMeApi)
      .mockRejectedValueOnce(new Error("Backend unavailable"));

    const run = initializeAuth();
    await run.completion;

    expect(useAuth.getState()).toEqual({
      ...before,
      initialization: {
        status: "recovery-required",
        reason: "user",
        attemptId: run.attemptId,
      },
    });
    expect(loadMyProfile).not.toHaveBeenCalled();
  });

  test("cancellation before execution prevents work and cannot cancel a later run", async () => {
    await seedSession();
    const generation = useAuth.getState().sessionGeneration;

    const first = initializeAuth();
    first.cancel();
    await first.completion;

    expect(loadMeApi).not.toHaveBeenCalled();
    expect(useAuth.getState().initialization).toEqual({
      status: "recovery-required",
      reason: "cancelled",
      attemptId: first.attemptId,
    });

    jest.mocked(loadMeApi).mockResolvedValueOnce(response(userA));

    const second = initializeAuth();
    first.cancel();

    expect(second.attemptId).toBeGreaterThan(first.attemptId);
    expect(useAuth.getState().initialization).toEqual({
      status: "initializing",
      attemptId: second.attemptId,
    });

    await second.completion;

    expect(useAuth.getState().sessionGeneration).toBe(generation);
    expect(useAuth.getState().initialization).toEqual({
      status: "ready",
      attemptId: second.attemptId,
    });
  });

  test.each(["missing", "failure"] as const)(
    "takes over abandoned profile loading and ignores the old %s",
    async (outcome) => {
      await seedSession();

      const profile = userProfileRecord.getState().profile;
      if (!profile) throw new Error("Expected seeded profile");

      const generation = useAuth.getState().sessionGeneration;
      userProfileRecord.getState().clearProfile();

      const firstStarted = deferred<void>();
      const secondStarted = deferred<void>();
      const firstResult = deferred<Awaited<ReturnType<typeof loadMyProfile>>>();
      const secondResult =
        deferred<Awaited<ReturnType<typeof loadMyProfile>>>();

      jest.mocked(loadMeApi).mockResolvedValue(response(userA));
      jest
        .mocked(loadMyProfile)
        .mockImplementationOnce(() => {
          firstStarted.resolve(undefined);
          return firstResult.promise;
        })
        .mockImplementationOnce(() => {
          secondStarted.resolve(undefined);
          return secondResult.promise;
        });

      const first = initializeAuth();
      await firstStarted.promise;
      first.cancel();

      expect(userProfileRecord.getState().status).toBe("loading");

      const second = initializeAuth();
      await secondStarted.promise;
      await waitForCredentialMutations();

      const currentAuth = useAuth.getState();
      const currentProfile = userProfileRecord.getState();

      if (outcome === "missing") {
        firstResult.resolve(null);
      } else {
        firstResult.reject(new Error("Obsolete profile failure"));
      }

      await first.completion;

      expect(useAuth.getState()).toEqual(currentAuth);
      expect(userProfileRecord.getState()).toEqual(currentProfile);

      // Old completion must not remove the still-running replacement.
      expect(initializeAuth()).toBe(second);

      first.cancel();
      expect(useAuth.getState()).toEqual(currentAuth);

      const updatedProfile = { ...profile, goal: "mobility" };
      secondResult.resolve(updatedProfile);
      await second.completion;

      expect(loadMeApi).toHaveBeenCalledTimes(2);
      expect(loadMyProfile).toHaveBeenCalledTimes(2);
      expect(useAuth.getState().sessionGeneration).toBe(generation);
      expect(useAuth.getState().initialization).toEqual({
        status: "ready",
        attemptId: second.attemptId,
      });
      expect(userProfileRecord.getState()).toMatchObject({
        status: "ready",
        profile: updatedProfile,
      });
    },
  );

  test.each(["logout", "replacement"] as const)(
    "%s invalidates an initialization without waiting for its user request",
    async (transition) => {
      await seedSession();

      const started = deferred<void>();
      const pending = deferred<Awaited<ReturnType<typeof loadMeApi>>>();

      jest.mocked(loadMeApi).mockImplementationOnce(() => {
        started.resolve(undefined);
        return pending.promise;
      });

      const oldRun = initializeAuth();
      await started.promise;

      if (transition === "logout") {
        const clearing = useAuth.getState().logout();

        expect(useAuth.getState().initialization).toEqual({
          status: "signed-out",
          attemptId: null,
        });

        await clearing;
      } else {
        await loginAsB();

        jest.mocked(loadMeApi).mockResolvedValueOnce(response(userB));
        jest.mocked(loadMyProfile).mockResolvedValueOnce(null);

        const newRun = initializeAuth();
        await newRun.completion;
      }

      await waitForCredentialMutations();

      const currentAuth = useAuth.getState();
      const currentProfile = userProfileRecord.getState();
      const currentWorkouts = useWorkoutSessionStore.getState();

      oldRun.cancel();
      pending.resolve(response(userA));
      await oldRun.completion;
      await waitForCredentialMutations();

      expect(useAuth.getState()).toEqual(currentAuth);
      expect(userProfileRecord.getState()).toEqual(currentProfile);
      expect(useWorkoutSessionStore.getState()).toEqual(currentWorkouts);
    },
  );

  test("cancelling initialization removes its refresh eligibility", async () => {
    await seedSession();
    await useAuth.getState().setAccessToken(null);

    const pending = deferred<AxiosResponse>();

    jest.mocked(axios.post).mockReturnValueOnce(pending.promise);

    const run = initializeAuth();
    // Allow initialization to reach the mocked, still-pending refresh.
    await new Promise<void>((resolve) => setImmediate(resolve));

    expect(axios.post).toHaveBeenCalledTimes(1);
    run.cancel();

    const currentAuth = useAuth.getState();

    pending.reject(
      new AxiosError(
        "Refresh rejected",
        "ERR_BAD_REQUEST",
        undefined,
        undefined,
        { ...response({}), status: 401 },
      ),
    );

    await run.completion;

    expect(useAuth.getState()).toEqual(currentAuth);
    expect(useAuth.getState().initialization).toEqual({
      status: "recovery-required",
      reason: "cancelled",
      attemptId: run.attemptId,
    });
    expect(loadMeApi).not.toHaveBeenCalled();
    expect(loadMyProfile).not.toHaveBeenCalled();
  });
});

describe("bounded initialization and manual retry", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test("times out storage, ignores its late result and coalesces retries", async () => {
    useAuth.setState({ hydrated: false });

    const pending = deferred<string | null>();
    jest
      .mocked(SecureStore.getItemAsync)
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce(null);

    const first = initializeAuth();

    await jest.advanceTimersByTimeAsync(AUTH_INITIALIZATION_TIMEOUT_MS);
    await first.completion;

    expect(useAuth.getState().initialization).toEqual({
      status: "recovery-required",
      reason: "timeout",
      attemptId: first.attemptId,
    });
    expect(useAuth.getState().hydrated).toBe(false);

    const afterTimeout = useAuth.getState();

    pending.resolve(
      JSON.stringify({
        version: 0,
        state: {
          accessToken: "obsolete-access",
          refreshToken: "obsolete-refresh",
          user: userA,
        },
      }),
    );
    await jest.advanceTimersByTimeAsync(0);

    expect(useAuth.getState()).toEqual(afterTimeout);
    expect(authBridge.getAccessToken()).toBeNull();
    expect(authBridge.getRefreshToken()).toBeNull();

    const retry = retryAuthInitialization();
    if (!retry) throw new Error("Expected an initialization retry");

    expect(retryAuthInitialization()).toBe(retry);
    await retry.completion;

    expect(useAuth.getState()).toMatchObject({
      hydrated: true,
      initialization: {
        status: "signed-out",
        attemptId: retry.attemptId,
      },
    });
    expect(SecureStore.getItemAsync).toHaveBeenCalledTimes(2);
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
    expect(retryAuthInitialization()).toBeNull();
  });

  test("manual retry rereads storage after an unreadable result", async () => {
    useAuth.setState({ hydrated: false });
    jest
      .mocked(SecureStore.getItemAsync)
      .mockRejectedValueOnce(new Error("Storage unavailable"))
      .mockResolvedValueOnce(null);

    await initializeAuth().completion;

    expect(useAuth.getState()).toMatchObject({
      hydrated: true,
      initialization: {
        status: "recovery-required",
        reason: "credentials",
      },
    });

    const retry = retryAuthInitialization();
    if (!retry) throw new Error("Expected an initialization retry");

    await retry.completion;

    expect(SecureStore.getItemAsync).toHaveBeenCalledTimes(2);
    expect(useAuth.getState().initialization.status).toBe("signed-out");
  });

  test("a timed-out user request cannot commit or persist its late result", async () => {
    await seedSession();

    const pending = deferred<Awaited<ReturnType<typeof loadMeApi>>>();
    jest.mocked(loadMeApi).mockReturnValueOnce(pending.promise);

    const run = initializeAuth();

    await jest.advanceTimersByTimeAsync(AUTH_INITIALIZATION_TIMEOUT_MS);
    await run.completion;

    expect(loadMeApi).toHaveBeenCalledTimes(1);
    expect(useAuth.getState().initialization).toMatchObject({
      status: "offline",
    });

    const afterTimeout = useAuth.getState();
    const profile = userProfileRecord.getState();
    const workouts = useWorkoutSessionStore.getState();
    const writeCount = jest.mocked(SecureStore.setItemAsync).mock.calls.length;

    pending.resolve(response({ ...userA, username: "obsolete-result" }));
    await jest.advanceTimersByTimeAsync(0);

    expect(useAuth.getState()).toEqual(afterTimeout);
    expect(userProfileRecord.getState()).toEqual(profile);
    expect(useWorkoutSessionStore.getState()).toEqual(workouts);
    expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(writeCount);
    expect(loadMyProfile).not.toHaveBeenCalled();
  });
});

describe("account and profile readiness", () => {
  test.each([userB, { ...userA, id: 0 }])(
    "rejects a mismatched or invalid identity and clears account data",
    async (receivedUser) => {
      await seedSession();
      const before = useAuth.getState();

      jest.mocked(loadMeApi).mockResolvedValueOnce(response(receivedUser));
      await initializeAuth().completion;

      expect(useAuth.getState()).toMatchObject({
        user: null,
        accessToken: before.accessToken,
        refreshToken: before.refreshToken,
        sessionGeneration: before.sessionGeneration + 1,
        initialization: {
          status: "recovery-required",
          reason: "identity",
        },
      });
      expect(selectAccountId(useAuth.getState())).toBeNull();
      expect(userProfileRecord.getState().availability).toBe("unknown");
      expect(useWorkoutSessionStore.getState()).toMatchObject({
        activeSession: null,
        sessions: [],
      });
      expect(loadMyProfile).not.toHaveBeenCalled();
    },
  );

  test.each([
    { cached: true, forbidden: false, expected: "offline" },
    { cached: false, forbidden: false, expected: "recovery-required" },
    { cached: true, forbidden: true, expected: "recovery-required" },
  ])("offline eligibility: %j", async ({ cached, forbidden, expected }) => {
    await seedSession();
    if (!cached) useAuth.setState({ user: null });

    const failure = forbidden
      ? new AxiosError("Forbidden", "ERR_BAD_REQUEST", undefined, undefined, {
          ...response({}),
          status: 403,
        })
      : new AxiosError("Network unavailable", "ERR_NETWORK");

    jest.mocked(loadMeApi).mockRejectedValueOnce(failure);
    await initializeAuth().completion;

    expect(useAuth.getState().initialization.status).toBe(expected);
    expect(getAuthDestination(useAuth.getState(), "unknown")).toBe(
      expected === "offline" ? "tabs" : "recovery",
    );
  });

  test.each([
    { result: null, availability: "missing", destination: "onboarding" },
    { result: {}, availability: "unknown", destination: "recovery" },
  ])("profile classification: %j", async (entry) => {
    await seedSession();
    userProfileRecord.getState().clearProfile();
    jest.mocked(loadMeApi).mockResolvedValueOnce(response(userA));
    jest.mocked(loadMyProfile).mockResolvedValueOnce(entry.result);

    await initializeAuth().completion;

    expect(userProfileRecord.getState().availability).toBe(entry.availability);
    expect(
      getAuthDestination(
        useAuth.getState(),
        userProfileRecord.getState().availability,
      ),
    ).toBe(entry.destination);
  });

  test.each(["login", "registration"] as const)(
    "%s resolves user and profile through initialization",
    async (flow) => {
      jest.mocked(registerApi).mockResolvedValueOnce(response(userA));
      jest
        .mocked(loginApi)
        .mockResolvedValueOnce(
          response({ access_token: "access-a", refresh_token: "refresh-a" }),
        );
      jest.mocked(loadMeApi).mockResolvedValueOnce(response(userA));

      if (flow === "login") {
        await useAuth.getState().doLogin("account-a", "password");
      } else {
        await useAuth
          .getState()
          .doRegister("a@example.com", "account-a", "password");
      }

      expect(selectAccountId(useAuth.getState())).toBe(userA.id);
      expect(loadMeApi).toHaveBeenCalledTimes(1);
      expect(loadMyProfile).toHaveBeenCalledTimes(1);
      expect(
        getAuthDestination(
          useAuth.getState(),
          userProfileRecord.getState().availability,
        ),
      ).toBe("onboarding");
    },
  );
});
