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
import { initialAuthRestoration, useAuth } from "@/src/store/auth";
import { userProfileRecord } from "@/src/store/profile";
import { useWorkoutSessionStore } from "@/src/store/workoutSessionStore";
import {
  login as loginApi,
  register as registerApi,
  loadMe as loadMeApi,
  logout as logoutApi,
} from "@/src/services/auth";
import axios, { AxiosError, AxiosHeaders, type AxiosResponse } from "axios";
import { bootstrapAuth } from "@/src/services/authBootstrap";
import { authBridge } from "@/src/services/authBridge";
import { loadMyProfile, submitOnboarding } from "@/src/services/profile";
import { setAuthRuntime } from "@/src/services/authRuntime";
import type { OnboardingAnswers } from "@/src/features/onboarding/model/types";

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

beforeAll(async () => {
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

  await initialAuthRestoration;
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(loginApi).mockReset();
  jest.mocked(registerApi).mockReset();
  jest.mocked(loadMeApi).mockReset();
  jest.mocked(loadMyProfile).mockReset();
  jest.mocked(submitOnboarding).mockReset();
  jest
    .spyOn(axios, "post")
    .mockRejectedValue(new Error("Unexpected bootstrap refresh"));
  jest.mocked(SecureStore.getItemAsync).mockReset().mockResolvedValue(null);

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

afterEach(() => {
  jest.restoreAllMocks();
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

        expect(loadMyProfile).not.toHaveBeenCalled();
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
    expect(loadMyProfile).not.toHaveBeenCalled();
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
      status: "idle",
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

      expect(loadMeApi).toHaveBeenCalledTimes(2);
      expect(useAuth.getState()).toEqual({
        ...beforeAuth,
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
    ).rejects.toBe(failure);

    expect(useAuth.getState()).toMatchObject({
      accessToken: "access-a",
      refreshToken: "refresh-a",
      user: null,
      sessionGeneration: generation + 1,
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

      expect(second.onComplete).toHaveBeenCalledTimes(1);
      expect(axios.post).toHaveBeenCalledTimes(2);
      expect(useAuth.getState()).toEqual({
        ...beforeAuth,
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

        expect(first.onComplete).toHaveBeenCalledTimes(1);
        expect(useAuth.getState()).toEqual({
          ...beforeAuth,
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

        expect(second.onComplete).toHaveBeenCalledTimes(1);
        expect(axios.post).toHaveBeenCalledTimes(1);
        expect(loadMeApi).toHaveBeenCalledTimes(2);
        expect(loadMyProfile).toHaveBeenCalledTimes(stage === "user" ? 1 : 2);
        expect(useAuth.getState()).toEqual({
          ...beforeAuth,
          accessToken: "restored-a",
          user: userA,
        });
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
      expect(loadMyProfile).not.toHaveBeenCalled();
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
