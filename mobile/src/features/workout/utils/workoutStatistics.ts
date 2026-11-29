import { addDays, startOfWeek } from "date-fns";
import type { WorkoutSession } from "@/src/types/workout";
import { getLocalDateISO } from "@/src/utils/dateUtils";
import { getWorkoutDate } from "./workoutDate";
import type { Exercise } from "@/src/types/exercise";
import { getWorkoutSummary } from "./workoutSummary";

type WorkoutStatistics = {
  weekStartISO: string;
  weekEndISO: string;
  trainingDaysThisWeek: number;
  completedWorkoutsThisWeek: number;
  loggedSetsThisWeek: number;
  totalCompletedWorkouts: number;
};

export function getWeeklyTrainingGoal(
  daysPerWeek: string | null | undefined,
): number | null {
  switch (daysPerWeek) {
    case "2":
      return 2;
    case "3":
      return 3;
    case "4":
      return 4;
    case "5_plus":
      return 5;
    default:
      return null;
  }
}

export function getWorkoutStatistics(
  activeSession: WorkoutSession | null,
  sessions: WorkoutSession[],
  exerciseCatalog: Exercise[],
  referenceDate: Date = new Date(),
): WorkoutStatistics {
  const weekStart = startOfWeek(referenceDate, { weekStartsOn: 1 });
  const weekStartISO = getLocalDateISO(weekStart);
  const weekEndISO = getLocalDateISO(addDays(weekStart, 6));

  const uniqueSessions = new Map<string, WorkoutSession>();

  for (const session of sessions) {
    uniqueSessions.set(session.id, session);
  }

  // The active copy takes priority over any stored copy.
  if (activeSession !== null) {
    uniqueSessions.set(activeSession.id, activeSession);
  }

  const trainingDates = new Set<string>();
  let completedWorkoutsThisWeek = 0;
  let loggedSetsThisWeek = 0;
  let totalCompletedWorkouts = 0;

  for (const session of uniqueSessions.values()) {
    if (session.completedAt == null) continue;

    totalCompletedWorkouts += 1;

    const workoutDate = getWorkoutDate(session);

    if (
      workoutDate === null ||
      workoutDate < weekStartISO ||
      workoutDate > weekEndISO
    ) {
      continue;
    }

    completedWorkoutsThisWeek += 1;
    trainingDates.add(workoutDate);
    loggedSetsThisWeek += getWorkoutSummary(
      session,
      exerciseCatalog,
    ).loggedSetCount;
  }

  return {
    weekStartISO,
    weekEndISO,
    trainingDaysThisWeek: trainingDates.size,
    completedWorkoutsThisWeek,
    loggedSetsThisWeek,
    totalCompletedWorkouts,
  };
}
