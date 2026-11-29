import { describe, expect, test } from "@jest/globals";

import { getWorkoutActivityByDate } from "@/src/features/workout/utils/workoutActivity";
import type { WorkoutSession } from "@/src/types/workout";

function createSession(
  id: string,
  patch: Partial<WorkoutSession> = {},
): WorkoutSession {
  return {
    id,
    name: "Test workout",
    instructions: null,
    workoutDate: "2026-11-24",
    startedAt: "2026-11-24T12:00:00Z",
    exercises: [],
    notes: null,
    effort: null,
    completedAt: null,
    ...patch,
  };
}

describe("getWorkoutActivityByDate", () => {
  test("returns no activity when there are no workouts", () => {
    expect(getWorkoutActivityByDate(null, [])).toEqual({});
  });

  test("groups completed and unfinished workouts on the same date", () => {
    const completed = createSession("completed-session", {
      completedAt: "2026-11-24T13:00:00Z",
    });
    const unfinished = createSession("unfinished-session");

    expect(getWorkoutActivityByDate(null, [completed, unfinished])).toEqual({
      "2026-11-24": {
        sessions: [completed, unfinished],
        completedCount: 1,
        unfinishedCount: 1,
      },
    });
  });

  test("includes an active completed workout alongside stored workouts", () => {
    const activeSession = createSession("active-session", {
      workoutDate: "2026-11-25",
      completedAt: "2026-11-25T13:00:00Z",
    });
    const storedSession = createSession("stored-session");

    expect(getWorkoutActivityByDate(activeSession, [storedSession])).toEqual({
      "2026-11-24": {
        sessions: [storedSession],
        completedCount: 0,
        unfinishedCount: 1,
      },
      "2026-11-25": {
        sessions: [activeSession],
        completedCount: 1,
        unfinishedCount: 0,
      },
    });
  });

  test("keeps different months and years in separate date groups", () => {
    const november = createSession("november-session", {
      workoutDate: "2026-11-30",
    });
    const december = createSession("december-session", {
      workoutDate: "2026-12-01",
    });
    const january = createSession("january-session", {
      workoutDate: "2027-01-01",
    });

    expect(
      getWorkoutActivityByDate(null, [november, december, january]),
    ).toEqual({
      "2026-11-30": {
        sessions: [november],
        completedCount: 0,
        unfinishedCount: 1,
      },
      "2026-12-01": {
        sessions: [december],
        completedCount: 0,
        unfinishedCount: 1,
      },
      "2027-01-01": {
        sessions: [january],
        completedCount: 0,
        unfinishedCount: 1,
      },
    });
  });

  test.each(["invalid", "2026-02-29"])(
    "skips assigned date %p while preserving valid activity",
    (workoutDate) => {
      const invalidSession = createSession("invalid-session", {
        workoutDate,
        completedAt: "2026-11-24T13:00:00Z",
      });
      const validSession = createSession("valid-session");

      expect(
        getWorkoutActivityByDate(null, [invalidSession, validSession]),
      ).toEqual({
        "2026-11-24": {
          sessions: [validSession],
          completedCount: 0,
          unfinishedCount: 1,
        },
      });
    },
  );
});
