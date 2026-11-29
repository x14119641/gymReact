import { describe, expect, test } from "@jest/globals";

import { getWorkoutSummary } from "@/src/features/workout/utils/workoutSummary";
import type { Exercise } from "@/src/types/exercise";
import type {
  WorkoutExercise,
  WorkoutSession,
  WorkoutSet,
} from "@/src/types/workout";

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

const plank: Exercise = {
  id: "plank",
  title: "Plank",
  muscle: "Core",
  equipment: "Bodyweight",
  trackingType: "duration",
  defaultConfig: {
    targetSets: 2,
    targetRepsMin: null,
    targetRepsMax: null,
    restSeconds: 60,
  },
};

const catalog: Exercise[] = [benchPress, plank];

function createSet(id: string, patch: Partial<WorkoutSet> = {}): WorkoutSet {
  return {
    id,
    reps: null,
    weightKg: null,
    durationSeconds: null,
    ...patch,
  };
}

function createWorkoutExercise(
  exercise: Exercise,
  sets: WorkoutSet[],
): WorkoutExercise {
  return {
    id: `workout-${exercise.id}`,
    exerciseId: exercise.id,
    config: { ...exercise.defaultConfig },
    sets,
  };
}

function createSession(exercises: WorkoutExercise[] = []): WorkoutSession {
  return {
    id: "session-1",
    name: "Test workout",
    instructions: null,
    workoutDate: "2026-11-29",
    startedAt: "2026-11-29T12:00:00Z",
    exercises,
    notes: null,
    effort: null,
    completedAt: null,
  };
}

describe("getWorkoutSummary", () => {
  test("returns an empty summary for a workout without exercises", () => {
    const session = createSession();

    expect(getWorkoutSummary(session, catalog)).toEqual({
      exerciseCount: 0,
      loggedSetCount: 0,
      missingExerciseCount: 0,
      completedExerciseCount: 0,
      musclesTrained: [],
    });
  });

  test("counts valid logged sets without treating partial or invalid sets as logged", () => {
    const session = createSession([
      createWorkoutExercise(benchPress, [
        createSet("set-1", { reps: 8, weightKg: 0 }),
        createSet("set-2", { reps: 0 }),
        createSet("set-3", { weightKg: 20 }),
      ]),
    ]);

    expect(getWorkoutSummary(session, catalog)).toEqual({
      exerciseCount: 1,
      loggedSetCount: 1,
      missingExerciseCount: 0,
      completedExerciseCount: 0,
      musclesTrained: ["Chest"],
    });
  });

  test("combines repetition and duration progress using each catalog tracking type", () => {
    const session = createSession([
      createWorkoutExercise(benchPress, [
        createSet("set-1", { reps: 8 }),
        createSet("set-2", { reps: 10 }),
        createSet("set-3"),
      ]),
      createWorkoutExercise(plank, [
        createSet("set-4", { durationSeconds: 30 }),
        createSet("set-5", { reps: 8 }),
      ]),
    ]);

    expect(getWorkoutSummary(session, catalog)).toEqual({
      exerciseCount: 2,
      loggedSetCount: 3,
      missingExerciseCount: 0,
      completedExerciseCount: 1,
      musclesTrained: ["Chest", "Core"],
    });
  });
});

describe("workout summary edge cases", () => {
  test("reports missing catalog entries without counting their sets or progress", () => {
    const missingExercise: WorkoutExercise = {
      ...createWorkoutExercise(benchPress, [
        createSet("missing-set-1", { reps: 8 }),
        createSet("missing-set-2", { reps: 10 }),
      ]),
      id: "missing-occurrence",
      exerciseId: "missing-catalog-id",
    };

    const session = createSession([
      createWorkoutExercise(benchPress, [
        createSet("set-1", { reps: 8 }),
        createSet("set-2", { reps: 10 }),
      ]),
      missingExercise,
    ]);

    expect(getWorkoutSummary(session, catalog)).toEqual({
      exerciseCount: 2,
      loggedSetCount: 2,
      missingExerciseCount: 1,
      completedExerciseCount: 1,
      musclesTrained: ["Chest"],
    });
  });

  test("handles a catalog that contains none of the workout exercises", () => {
    const session = createSession([
      createWorkoutExercise(benchPress, [
        createSet("set-1", { reps: 8 }),
        createSet("set-2", { reps: 10 }),
      ]),
    ]);

    expect(getWorkoutSummary(session, [])).toEqual({
      exerciseCount: 1,
      loggedSetCount: 0,
      missingExerciseCount: 1,
      completedExerciseCount: 0,
      musclesTrained: [],
    });
  });

  test("trims muscle labels and includes each muscle only once", () => {
    const sameMuscleCatalog: Exercise[] = [
      { ...benchPress, muscle: " Chest " },
      { ...plank, muscle: "Chest" },
    ];
    const session = createSession([
      createWorkoutExercise(benchPress, [createSet("set-1", { reps: 8 })]),
      createWorkoutExercise(plank, [
        createSet("set-2", { durationSeconds: 30 }),
      ]),
    ]);

    expect(getWorkoutSummary(session, sameMuscleCatalog)).toEqual({
      exerciseCount: 2,
      loggedSetCount: 2,
      missingExerciseCount: 0,
      completedExerciseCount: 0,
      musclesTrained: ["Chest"],
    });
  });

  test("omits blank muscle labels and muscles without logged sets", () => {
    const blankMuscleCatalog: Exercise[] = [
      { ...benchPress, muscle: "   " },
      plank,
    ];
    const session = createSession([
      createWorkoutExercise(benchPress, [createSet("set-1", { reps: 8 })]),
      createWorkoutExercise(plank, [createSet("set-2")]),
    ]);

    expect(getWorkoutSummary(session, blankMuscleCatalog)).toEqual({
      exerciseCount: 2,
      loggedSetCount: 1,
      missingExerciseCount: 0,
      completedExerciseCount: 0,
      musclesTrained: [],
    });
  });

  test("sorts muscle labels independently of exercise order", () => {
    const session = createSession([
      createWorkoutExercise(plank, [
        createSet("set-1", { durationSeconds: 30 }),
      ]),
      createWorkoutExercise(benchPress, [createSet("set-2", { reps: 8 })]),
    ]);

    expect(getWorkoutSummary(session, catalog).musclesTrained).toEqual([
      "Chest",
      "Core",
    ]);
  });

  test.each([
    { name: "unfinished", completedAt: null },
    { name: "completed", completedAt: "2026-11-29T13:00:00Z" },
  ])("calculates exercise progress for an $name workout", ({ completedAt }) => {
    const session = createSession([
      createWorkoutExercise(benchPress, [
        createSet("set-1", { reps: 8 }),
        createSet("set-2", { reps: 10 }),
      ]),
    ]);
    session.completedAt = completedAt;

    expect(getWorkoutSummary(session, catalog)).toEqual({
      exerciseCount: 1,
      loggedSetCount: 2,
      missingExerciseCount: 0,
      completedExerciseCount: 1,
      musclesTrained: ["Chest"],
    });
  });
});
