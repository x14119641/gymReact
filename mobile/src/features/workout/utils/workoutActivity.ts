import type { WorkoutSession } from "@/src/types/workout";
import { getWorkoutDate } from "./workoutDate";

export type DayWorkoutActivity = {
  sessions: WorkoutSession[];
  completedCount: number;
  unfinishedCount: number;
};

export function getWorkoutActivityByDate(
  activeSession: WorkoutSession | null,
  sessions: WorkoutSession[],
): Record<string, DayWorkoutActivity> {
  const activity: Record<string, DayWorkoutActivity> = {};

  for (const session of activeSession
    ? [activeSession, ...sessions]
    : sessions) {
    const date = getWorkoutDate(session);
    if (date === null) continue;

    const day = (activity[date] ??= {
      sessions: [],
      completedCount: 0,
      unfinishedCount: 0,
    });

    day.sessions.push(session);

    if (session.completedAt !== null) {
      day.completedCount += 1;
    } else {
      day.unfinishedCount += 1;
    }
  }

  return activity;
}