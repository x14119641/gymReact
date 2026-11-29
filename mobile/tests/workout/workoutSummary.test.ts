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
