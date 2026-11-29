import type { Exercise } from "@/src/types/exercise";
import type { WorkoutSession } from "@/src/types/workout";
import { getExerciseProgress } from "./exerciseProgress";

type WorkoutSummary = {
  exerciseCount: number;
  loggedSetCount: number;
  missingExerciseCount: number;
  completedExerciseCount: number;
  musclesTrained: string[];
};

export function getWorkoutSummary(
  session: WorkoutSession,
  exerciseCatalog: Exercise[],
): WorkoutSummary {
  let loggedSetCount = 0;
  let missingExerciseCount = 0;
  let completedExerciseCount = 0;
  const musclesTrained = new Set<string>();

  for (const workoutExercise of session.exercises) {
    const exercise = exerciseCatalog.find(
      (item) => item.id === workoutExercise.exerciseId,
    );

    if (!exercise) {
      missingExerciseCount += 1;
      continue;
    }

    const progress = getExerciseProgress(
      workoutExercise,
      exercise.trackingType,
    );

    loggedSetCount += progress.loggedSetCount;
    if (progress.status === "completed") {
      completedExerciseCount += 1;
    }

    if (progress.loggedSetCount > 0 && exercise.muscle.trim() !== "") {
      musclesTrained.add(exercise.muscle.trim());
    }
  }

  return {
    exerciseCount: session.exercises.length,
    loggedSetCount,
    missingExerciseCount,
    completedExerciseCount,
    musclesTrained: [...musclesTrained].sort(),
  };
}
