import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  test,
} from "@jest/globals";
import * as Crypto from "expo-crypto";

import { useWorkoutSessionStore } from "@/src/store/workoutSessionStore";

jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn(),
}));

beforeEach(() => {
  useWorkoutSessionStore.setState(
    useWorkoutSessionStore.getInitialState(),
    true,
  );

  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 10, 29, 12));

  let nextId = 1;

  jest.mocked(Crypto.randomUUID).mockReset();
  jest
    .mocked(Crypto.randomUUID)
    .mockImplementation(() => `test-id-${nextId++}`);
});

afterEach(() => {
  useWorkoutSessionStore.setState(
    useWorkoutSessionStore.getInitialState(),
    true,
  );

  jest.useRealTimers();
});

describe("workout creation", () => {
  test.each([
    { name: "today by default", date: undefined, expected: "2026-11-29" },
    { name: "explicit today", date: "2026-11-29", expected: "2026-11-29" },
    { name: "a past date", date: "2026-11-20", expected: "2026-11-20" },
  ])("creates a workout for $name", ({ date, expected }) => {
    const sessionId = useWorkoutSessionStore.getState().startWorkout(date);
    const state = useWorkoutSessionStore.getState();

    expect(sessionId).toEqual(expect.any(String));
    expect(state.activeSession).toEqual(
      expect.objectContaining({
        id: sessionId,
        workoutDate: expected,
        startedAt: new Date().toISOString(),
        exercises: [],
        completedAt: null,
        effort: null,
      }),
    );
    expect(state.sessions).toEqual([]);
  });

  test.each(["", "invalid", "2026-02-29", "2026-11-30"])(
    "rejects date %p without changing existing workouts",
    (date) => {
      const store = useWorkoutSessionStore.getState();

      store.startWorkout();
      store.updateNotes("Keep this workout");
      store.startWorkout();

      const before = useWorkoutSessionStore.getState();
      const result = before.startWorkout(date);

      expect(result).toBeNull();
      expect(useWorkoutSessionStore.getState()).toEqual(before);
    },
  );

  test("creates distinct sessions and preserves previous active workouts", () => {
    const store = useWorkoutSessionStore.getState();

    const firstId = store.startWorkout();
    store.updateName("First workout");
    store.updateNotes("First notes");

    const secondId = store.startWorkout();
    store.updateName("Second workout");

    const thirdId = store.startWorkout();
    const state = useWorkoutSessionStore.getState();

    expect(new Set([firstId, secondId, thirdId]).size).toBe(3);
    expect(state.activeSession?.id).toBe(thirdId);
    expect(state.sessions).toHaveLength(2);

    expect(state.sessions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: firstId,
          name: "First workout",
          notes: "First notes",
        }),
        expect.objectContaining({
          id: secondId,
          name: "Second workout",
        }),
      ]),
    );
  });
});

describe("workout switching", () => {
  test("preserves independent edits and keeps each session in one location", () => {
    const store = useWorkoutSessionStore.getState();

    const firstId = store.startWorkout()!;
    store.updateNotes("First notes");

    const secondId = store.startWorkout()!;
    store.updateNotes("Second notes");

    expect(store.openWorkout(firstId)).toBe(true);
    expect(useWorkoutSessionStore.getState().activeSession?.notes).toBe(
      "First notes",
    );

    store.updateNotes("Updated first notes");

    expect(store.openWorkout(secondId)).toBe(true);
    expect(useWorkoutSessionStore.getState().activeSession?.notes).toBe(
      "Second notes",
    );

    expect(store.openWorkout(firstId)).toBe(true);

    const state = useWorkoutSessionStore.getState();

    expect(state.activeSession?.id).toBe(firstId);
    expect(state.activeSession?.notes).toBe("Updated first notes");
    expect(state.sessions).toHaveLength(1);
    expect(state.sessions[0].id).toBe(secondId);
    expect(state.sessions[0].notes).toBe("Second notes");
  });

  test("opening the current session does not duplicate or change workouts", () => {
    const store = useWorkoutSessionStore.getState();

    store.startWorkout();
    const currentId = store.startWorkout()!;
    const before = useWorkoutSessionStore.getState();

    expect(store.openWorkout(currentId)).toBe(true);
    expect(useWorkoutSessionStore.getState()).toEqual(before);
  });

  test("opening an unknown session preserves the current and stored workouts", () => {
    const store = useWorkoutSessionStore.getState();

    store.startWorkout();
    store.startWorkout();

    const before = useWorkoutSessionStore.getState();

    expect(store.openWorkout("unknown-session")).toBe(false);
    expect(useWorkoutSessionStore.getState()).toEqual(before);
  });
});
