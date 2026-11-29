
import type { WorkoutSession } from "@/src/types/workout";
import { getLocalDateISO, parseLocalDate } from "@/src/utils/dateUtils";

export function getWorkoutDate(
  session: WorkoutSession,
): string | null {
  // Older in-memory sessions may not have this property yet.
  if (session.workoutDate != null) {
    return parseLocalDate(session.workoutDate) !== null
      ? session.workoutDate
      : null;
  }

  const startedAt = new Date(session.startedAt);

  if (!Number.isFinite(startedAt.getTime())) {
    return null;
  }

  return getLocalDateISO(startedAt);
}