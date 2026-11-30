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
import { logout as logoutApi } from "@/src/services/auth";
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
