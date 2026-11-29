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

describe("workout statistics date boundaries", () => {
  test.each([
    {
      name: "an ordinary week",
      referenceDate: new Date(2026, 10, 25, 12),
      start: "2026-11-23",
      end: "2026-11-29",
      before: "2026-11-22",
      after: "2026-11-30",
    },
    {
      name: "a week crossing a month boundary",
      referenceDate: new Date(2026, 4, 1, 12),
      start: "2026-04-27",
      end: "2026-05-03",
      before: "2026-04-26",
      after: "2026-05-04",
    },
    {
      name: "a week crossing a year boundary",
      referenceDate: new Date(2027, 0, 1, 12),
      start: "2026-12-28",
      end: "2027-01-03",
      before: "2026-12-27",
      after: "2027-01-04",
    },
    {
      name: "Madrid's spring daylight-saving transition",
      referenceDate: new Date(2026, 2, 29, 12),
      start: "2026-03-23",
      end: "2026-03-29",
      before: "2026-03-22",
      after: "2026-03-30",
    },
    {
      name: "Madrid's autumn daylight-saving transition",
      referenceDate: new Date(2026, 9, 25, 12),
      start: "2026-10-19",
      end: "2026-10-25",
      before: "2026-10-18",
      after: "2026-10-26",
    },
  ])(
    "includes Monday through Sunday during $name",
    ({ referenceDate, start, end, before, after }) => {
      const sessions = [
        createSession("before-week", {
          workoutDate: before,
          completedAt: "2026-11-24T13:00:00Z",
        }),
        createSession("monday", {
          workoutDate: start,
          completedAt: "2026-11-24T13:00:00Z",
        }),
        createSession("sunday", {
          workoutDate: end,
          completedAt: "2026-11-24T13:00:00Z",
        }),
        createSession("after-week", {
          workoutDate: after,
          completedAt: "2026-11-24T13:00:00Z",
        }),
      ];

      expect(
        getWorkoutStatistics(null, sessions, catalog, referenceDate),
      ).toEqual({
        weekStartISO: start,
        weekEndISO: end,
        trainingDaysThisWeek: 2,
        completedWorkoutsThisWeek: 2,
        loggedSetsThisWeek: 2,
        totalCompletedWorkouts: 4,
      });
    },
  );

  test("assigns a workout to its workout date rather than its timestamps", () => {
    const session = createSession("session-1", {
      workoutDate: "2026-11-24",
      startedAt: "2026-12-01T12:00:00Z",
      completedAt: "2026-12-01T13:00:00Z",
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
});

describe("workout statistics session identity", () => {
  test("includes a completed workout currently open as the active session", () => {
    const activeSession = createSession("session-1", {
      completedAt: "2026-11-24T13:00:00Z",
    });
    const referenceDate = new Date(2026, 10, 25, 12);

    expect(
      getWorkoutStatistics(activeSession, [], catalog, referenceDate),
    ).toEqual({
      weekStartISO: "2026-11-23",
      weekEndISO: "2026-11-29",
      trainingDaysThisWeek: 1,
      completedWorkoutsThisWeek: 1,
      loggedSetsThisWeek: 1,
      totalCompletedWorkouts: 1,
    });
  });

  test("counts repeated stored session IDs only once", () => {
    const session = createSession("session-1", {
      completedAt: "2026-11-24T13:00:00Z",
    });
    const referenceDate = new Date(2026, 10, 25, 12);

    expect(
      getWorkoutStatistics(
        null,
        [session, { ...session }],
        catalog,
        referenceDate,
      ),
    ).toEqual({
      weekStartISO: "2026-11-23",
      weekEndISO: "2026-11-29",
      trainingDaysThisWeek: 1,
      completedWorkoutsThisWeek: 1,
      loggedSetsThisWeek: 1,
      totalCompletedWorkouts: 1,
    });
  });

  test("uses logged sets from the active copy instead of the stored copy", () => {
    const storedSession = createSession("session-1", {
      completedAt: "2026-11-24T13:00:00Z",
    });
    const activeSession = createSession("session-1", {
      completedAt: "2026-11-24T13:00:00Z",
    });

    activeSession.exercises[0].sets.push({
      id: "active-extra-set",
      reps: 10,
      weightKg: null,
      durationSeconds: null,
    });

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
      trainingDaysThisWeek: 1,
      completedWorkoutsThisWeek: 1,
      loggedSetsThisWeek: 2,
      totalCompletedWorkouts: 1,
    });
  });

  test.each([
    { name: "completed", activeCompleted: true, expected: 1 },
    { name: "unfinished", activeCompleted: false, expected: 0 },
  ])(
    "uses the active copy's $name status when the stored copy disagrees",
    ({ activeCompleted, expected }) => {
      const completedAt = "2026-11-24T13:00:00Z";
      const activeSession = createSession("session-1", {
        completedAt: activeCompleted ? completedAt : null,
      });
      const storedSession = createSession("session-1", {
        completedAt: activeCompleted ? null : completedAt,
      });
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
        trainingDaysThisWeek: expected,
        completedWorkoutsThisWeek: expected,
        loggedSetsThisWeek: expected,
        totalCompletedWorkouts: expected,
      });
    },
  );

  test("uses the active copy's assigned date for weekly membership", () => {
    const storedSession = createSession("session-1", {
      workoutDate: "2026-11-24",
      completedAt: "2026-11-24T13:00:00Z",
    });
    const activeSession = createSession("session-1", {
      workoutDate: "2026-11-22",
      completedAt: "2026-11-24T13:00:00Z",
    });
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
      totalCompletedWorkouts: 1,
    });
  });
});
