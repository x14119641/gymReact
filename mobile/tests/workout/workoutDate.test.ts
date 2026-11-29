import { describe, expect, test } from "@jest/globals";

import { getWorkoutDate } from "@/src/features/workout/utils/workoutDate";
import type { WorkoutSession } from "@/src/types/workout";

function createSession(patch: Partial<WorkoutSession> = {}): WorkoutSession {
  return {
    id: "session-1",
    name: "Test workout",
    instructions: null,
    workoutDate: "2026-01-09",
    startedAt: "2026-01-10T12:00:00Z",
    exercises: [],
    notes: null,
    effort: null,
    completedAt: null,
    ...patch,
  };
}

describe("getWorkoutDate", () => {
  test("uses the assigned date instead of creation or completion dates", () => {
    const session = createSession({
      workoutDate: "2026-01-09",
      startedAt: "2026-01-10T12:00:00Z",
      completedAt: "2026-01-11T12:00:00Z",
    });

    expect(getWorkoutDate(session)).toBe("2026-01-09");
  });

  test("accepts a valid assigned date even when the start timestamp is invalid", () => {
    const session = createSession({
      workoutDate: "2026-01-09",
      startedAt: "invalid",
    });

    expect(getWorkoutDate(session)).toBe("2026-01-09");
  });

  test.each(["", "invalid", "2026-02-29", "2026-01-09T00:00:00Z"])(
    "returns null for invalid assigned date %p without using the timestamp",
    (workoutDate) => {
      const session = createSession({ workoutDate });

      expect(getWorkoutDate(session)).toBeNull();
    },
  );

  test.each([
    { name: "missing", workoutDate: undefined },
    { name: "null", workoutDate: null },
  ])(
    "uses the local start date when the assigned date is $name",
    ({ workoutDate }) => {
      const startedAt = new Date(2026, 0, 9, 0, 30).toISOString();

      // Deliberately represent legacy data outside the current type contract.
      const session = {
        ...createSession(),
        workoutDate,
        startedAt,
      } as unknown as WorkoutSession;

      expect(getWorkoutDate(session)).toBe("2026-01-09");
    },
  );

  test("preserves the local start date near the end of the day", () => {
    const session = {
      ...createSession(),
      workoutDate: undefined,
      startedAt: new Date(2026, 0, 9, 23, 30).toISOString(),
    } as unknown as WorkoutSession;

    expect(getWorkoutDate(session)).toBe("2026-01-09");
  });

  test.each(["", "invalid"])(
    "returns null when a legacy session has invalid start timestamp %p",
    (startedAt) => {
      const session = {
        ...createSession(),
        workoutDate: undefined,
        startedAt,
      } as unknown as WorkoutSession;

      expect(getWorkoutDate(session)).toBeNull();
    },
  );
});
