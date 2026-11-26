import type { ExerciseTrackingType } from "@/src/types/exercise";
import type { WorkoutExercise, WorkoutSet } from "@/src/types/workout";

export type ExerciseProgressStatus =
  | "not_started"
  | "in_progress"
  | "completed";

export type ExerciseProgress = {
  status: ExerciseProgressStatus;
  loggedSetCount: number;
  targetSetCount: number | null;
};

export function isSetLogged(
  set: WorkoutSet,
  trackingType: ExerciseTrackingType,
): boolean {
  const weightIsValid =
    set.weightKg === null ||
    (Number.isFinite(set.weightKg) && set.weightKg >= 0);

  if (!weightIsValid) return false;

  if (trackingType === "reps") {
    return set.reps !== null && Number.isInteger(set.reps) && set.reps > 0;
  }

  if (trackingType === "duration") {
    return (
      set.durationSeconds !== null &&
      Number.isFinite(set.durationSeconds) &&
      set.durationSeconds > 0
    );
  }
  return false;
}

export function getExerciseProgress(
  workoutExercise: WorkoutExercise,
  trackingType: ExerciseTrackingType,
): ExerciseProgress {
  const target = workoutExercise.config.targetSets;

  const targetSetCount =
    target !== null && Number.isInteger(target) && target > 0 ? target : null;

  const loggedSetCount = workoutExercise.sets.filter((set) =>
    isSetLogged(set, trackingType),
  ).length;

  const hasInput = workoutExercise.sets.some(
    (set) =>
      set.reps !== null ||
      set.durationSeconds !== null ||
      set.weightKg !== null,
  );

  let status: ExerciseProgressStatus = "not_started";

  if (targetSetCount !== null && loggedSetCount >= targetSetCount) {
    status = "completed";
  } else if (hasInput) {
    status = "in_progress";
  }

  return {
    status,
    loggedSetCount,
    targetSetCount,
  };
}
