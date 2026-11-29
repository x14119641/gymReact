import { describe, expect, test } from "@jest/globals";

import {
  getWeeklyTrainingGoal,
  getWorkoutStatistics,
} from "@/src/features/workout/utils/workoutStatistics";
import type { Exercise } from "@/src/types/exercise";
import type { WorkoutSession } from "@/src/types/workout";

const benchPress: Exercise = {
  id: "bench-press",
  title: "Bench Press",
  muscle: "Chest",
  equipment: "Barbell",
  trackingType: "reps",
  defaultConfig: {
    targetSets: 2,
    targetRepsMin: 8,
    targetRepsMax: 12,
    restSeconds: 90,
  },
};

const catalog: Exercise[] = [benchPress];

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
    exercises: [
      {
        id: `${id}-exercise-1`,
        exerciseId: benchPress.id,
        config: { ...benchPress.defaultConfig },
        sets: [
          {
            id: `${id}-set-1`,
            reps: 8,
            weightKg: null,
            durationSeconds: null,
          },
        ],
      },
    ],
    notes: null,
    effort: null,
    completedAt: null,
    ...patch,
  };
}

describe("getWeeklyTrainingGoal", () => {
  test.each([
    { value: "2", expected: 2 },
    { value: "3", expected: 3 },
    { value: "4", expected: 4 },
    { value: "5_plus", expected: 5 },
  ])("maps $value to $expected training days", ({ value, expected }) => {
    expect(getWeeklyTrainingGoal(value)).toBe(expected);
  });

  test.each([null, undefined, "", "7"])(
    "returns no goal for unsupported value %p",
    (value) => {
      expect(getWeeklyTrainingGoal(value)).toBeNull();
    },
  );
});

describe("getWorkoutStatistics basics", () => {
  test("returns zero counts when there are no workouts", () => {
    const referenceDate = new Date(2026, 10, 25, 12);

    expect(getWorkoutStatistics(null, [], catalog, referenceDate)).toEqual({
      weekStartISO: "2026-11-23",
      weekEndISO: "2026-11-29",
      trainingDaysThisWeek: 0,
      completedWorkoutsThisWeek: 0,
      loggedSetsThisWeek: 0,
      totalCompletedWorkouts: 0,
    });
  });

  test("counts a completed workout and its logged sets", () => {
    const session = createSession("session-1", {
      completedAt: "2026-11-24T13:00:00Z",
    });
    const referenceDate = new Date(2026, 10, 25, 12);

    expect(
      getWorkoutStatistics(null, [session], catalog, referenceDate),
    ).toEqual({
      weekStartISO: "2026-11-23",
      weekEndISO: "2026-11-29",
      trainingDaysThisWeek: 1,
      completedWorkoutsThisWeek: 1,
      loggedSetsThisWeek: 1,
      totalCompletedWorkouts: 1,
    });
  });

  test("excludes unfinished active and stored workouts even with logged sets", () => {
    const activeSession = createSession("active-session");
    const storedSession = createSession("stored-session");
    const referenceDate = new Date(2026, 10, 25, 12);

    expect(
      getWorkoutStatistics(
        activeSession,
        [storedSession],
        catalog,
        referenceDate,
      ),
    ).toEqual({
      weekStartISO: "2026-11-23",
      weekEndISO: "2026-11-29",
      trainingDaysThisWeek: 0,
      completedWorkoutsThisWeek: 0,
      loggedSetsThisWeek: 0,
      totalCompletedWorkouts: 0,
    });
  });

  test("counts two completed workouts on one date as one training day", () => {
    const first = createSession("session-1", {
      completedAt: "2026-11-24T13:00:00Z",
    });
    const second = createSession("session-2", {
      completedAt: "2026-11-24T18:00:00Z",
    });
    const referenceDate = new Date(2026, 10, 25, 12);

    expect(
      getWorkoutStatistics(null, [first, second], catalog, referenceDate),
    ).toEqual({
      weekStartISO: "2026-11-23",
      weekEndISO: "2026-11-29",
      trainingDaysThisWeek: 1,
      completedWorkoutsThisWeek: 2,
      loggedSetsThisWeek: 2,
      totalCompletedWorkouts: 2,
    });
  });
});
