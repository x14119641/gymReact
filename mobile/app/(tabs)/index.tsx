import { useEffect, useState, useMemo, useRef, useCallback } from "react";
import { format } from "date-fns";
import { useRouter, useFocusEffect } from "expo-router";
import { useDateStore } from "@/src/store/dateStore";
import { getWorkoutDate } from "@/src/features/workout/utils/workoutDate";
import { parseLocalDate, getLocalDateISO } from "@/src/utils/dateUtils";
import { useTheme } from "@/src/theme/ThemeProvider";
import {
  AppState,
  FlatList,
  Pressable,
  Text,
  StyleSheet,
  View,
  Alert,
} from "react-native";
import { BaseLayout } from "@/src/components/BaseLayout";
import { useAuth } from "@/src/store/auth";
import { userProfileRecord } from "@/src/store/profile";
import WeekDays from "@/src/components/WeekDays";
import HeroStatsCard from "@/src/components/HeroStatsCard";
import { AddActivityModal } from "@/src/components/AddActivityModal";
import { useWorkoutSessionStore } from "@/src/store/workoutSessionStore";
import { WorkoutCard } from "@/src/features/workout/components/WorkoutCard";
import {
  getWeeklyTrainingGoal,
  getWorkoutStatistics,
} from "@/src/features/workout/utils/workoutStatistics";
import { exercises } from "@/src/mocks/exercises.mock";

export default function HomeScreen() {
  const t = useTheme();
  const router = useRouter();
  const accessToken = useAuth((s) => s.accessToken);
  const user = useAuth((s) => s.user);
  const status = userProfileRecord((s) => s.status);
  const profile = userProfileRecord((s) => s.profile);
  const startWorkout = useWorkoutSessionStore((s) => s.startWorkout);
  const deleteWorkout = useWorkoutSessionStore((s) => s.deleteWorkout);
  const activeSession = useWorkoutSessionStore((s) => s.activeSession);
  const sessions = useWorkoutSessionStore((s) => s.sessions);
  const homeDateISO = useDateStore((s) => s.homeDateISO);
  const [statisticsDate, setStatisticsDate] = useState(() => new Date());
  const weeklyGoal =
    status === "ready" ? getWeeklyTrainingGoal(profile?.days_per_week) : null;
  const workoutStatistics = getWorkoutStatistics(
    activeSession,
    sessions,
    exercises,
    statisticsDate,
  );

  const allSessions = useMemo(
    () => (activeSession ? [activeSession, ...sessions] : sessions),
    [activeSession, sessions],
  );

  const selectedSessions = useMemo(
    () =>
      allSessions
        .filter((session) => getWorkoutDate(session) === homeDateISO)
        .sort((a, b) => {
          const aTime = Date.parse(a.startedAt);
          const bTime = Date.parse(b.startedAt);
          const validATime = Number.isFinite(aTime) ? aTime : -Infinity;
          const validBTime = Number.isFinite(bTime) ? bTime : -Infinity;

          if (validATime !== validBTime) {
            return validBTime - validATime;
          }

          return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
        }),
    [allSessions, homeDateISO],
  );

  const selectedDate = parseLocalDate(homeDateISO);
  const selectedDateLabel = selectedDate
    ? format(selectedDate, "EEEE, d MMMM yyyy")
    : homeDateISO;
  const workoutCount = selectedSessions.length;
  const [addMenuVisible, setAddMenuVisible] = useState(false);

  const creatingWorkoutRef = useRef(false);
  const canCreateWorkout =
    selectedDate !== null && homeDateISO <= getLocalDateISO();
  // Avoid double tap vreating a second session
  useFocusEffect(
    useCallback(() => {
      creatingWorkoutRef.current = false;

      let midnightTimer: ReturnType<typeof setTimeout> | null = null;

      const clearMidnightTimer = () => {
        if (midnightTimer !== null) {
          clearTimeout(midnightTimer);
          midnightTimer = null;
        }
      };

      const refreshDate = () => {
        clearMidnightTimer();

        const now = new Date();
        setStatisticsDate(now);

        const nextMidnight = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate() + 1,
        );

        midnightTimer = setTimeout(
          refreshDate,
          nextMidnight.getTime() - now.getTime() + 100,
        );
      };

      refreshDate();

      const subscription = AppState.addEventListener("change", (state) => {
        if (state === "active") {
          refreshDate();
        } else {
          clearMidnightTimer();
        }
      });

      return () => {
        clearMidnightTimer();
        subscription.remove();
      };
    }, []),
  );

  const handleStartFreestyle = () => {
    if (creatingWorkoutRef.current) return;

    // Read the current selection at the moment of the tap.
    const workoutDate = useDateStore.getState().homeDateISO;

    if (
      parseLocalDate(workoutDate) === null ||
      workoutDate > getLocalDateISO()
    ) {
      return;
    }

    creatingWorkoutRef.current = true;

    const sessionId = startWorkout(workoutDate);

    if (sessionId === null) {
      creatingWorkoutRef.current = false;
      return;
    }

    setAddMenuVisible(false);

    router.push({
      pathname: "/workout/freestyle",
      params: { sessionId },
    });
  };

  const handleDeleteWorkout = (sessionId: string, workoutName: string) => {
    Alert.alert(
      "Delete workout?",
      `Delete "${workoutName}"? This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => deleteWorkout(sessionId),
        },
      ],
    );
  };

  // load profile once when logged in
  useEffect(() => {
    if (!accessToken || !user) return;
    if (status !== "idle") return;

    userProfileRecord
      .getState()
      .loadProfileMe()
      .catch(() => {
        // ignore, status becomes "error"
      });
  }, [accessToken, user, status]);

  // redirect to onboarding if missing
  useEffect(() => {
    if (!accessToken || !user) return;
    if (status !== "missing") return;

    const id = requestAnimationFrame(() => {
      // router.replace("/(onboarding)");
    });
    return () => cancelAnimationFrame(id);
  }, [accessToken, user, status]);

  return (
    <BaseLayout>
      <FlatList
        style={{ flex: 1, marginRight: -8 }}
        contentContainerStyle={{
          paddingBottom: 88,
          paddingRight: 8,
        }}
        data={selectedSessions}
        keyExtractor={(session) => session.id}
        ListHeaderComponent={
          <>
            <HeroStatsCard
              username={user?.username}
              weeklyGoal={weeklyGoal}
              goalLoading={status === "idle" || status === "loading"}
              trainingDaysThisWeek={workoutStatistics.trainingDaysThisWeek}
              loggedSetsThisWeek={workoutStatistics.loggedSetsThisWeek}
              totalCompletedWorkouts={workoutStatistics.totalCompletedWorkouts}
            />

            <WeekDays
              onAddWorkout={handleStartFreestyle}
              canCreateWorkout={canCreateWorkout}
              workoutCount={workoutCount}
            />
          </>
        }
        ListEmptyComponent={
          allSessions.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={[styles.emptyTitle, { color: t.colors.text }]}>
                Your training starts here
              </Text>

              <Text
                style={[styles.emptyDescription, { color: t.colors.textMuted }]}
              >
                {canCreateWorkout
                  ? "Log your first workout for the selected date to start tracking your training."
                  : "Choose today or a past date to log your first workout."}
              </Text>

              <Pressable
                onPress={handleStartFreestyle}
                disabled={!canCreateWorkout}
                accessibilityRole="button"
                accessibilityState={{ disabled: !canCreateWorkout }}
                style={({ pressed }) => [
                  styles.firstWorkoutButton,
                  {
                    backgroundColor: t.colors.primary,
                    opacity: !canCreateWorkout ? 0.45 : pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.firstWorkoutButtonText,
                    { color: t.colors.onPrimary },
                  ]}
                >
                  Start your first workout
                </Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.emptyState}>
              <Text
                style={[styles.emptyDescription, { color: t.colors.textMuted }]}
              >
                No workouts recorded for this date.
              </Text>
            </View>
          )
        }
        renderItem={({ item }) => (
          <WorkoutCard
            session={item}
            onDeletePress={() => handleDeleteWorkout(item.id, item.name)}
            onPress={() =>
              router.push({
                pathname: "/workout/freestyle",
                params: { sessionId: item.id },
              })
            }
          />
        )}
      />

      <Pressable
        style={({ pressed }) => [
          styles.addButton,
          {
            backgroundColor: t.colors.primary,
            opacity: pressed ? 0.8 : 1,
          },
        ]}
        onPress={() => setAddMenuVisible(true)}
      >
        <Text style={[styles.addButtonText, { color: t.colors.onPrimary }]}>
          +
        </Text>
      </Pressable>
      <AddActivityModal
        visible={addMenuVisible}
        dateLabel={selectedDateLabel}
        freestyleDisabled={!canCreateWorkout}
        onClose={() => setAddMenuVisible(false)}
        onFreestylePress={handleStartFreestyle}
      />
    </BaseLayout>
  );
}

const styles = StyleSheet.create({
  addButton: {
    position: "absolute",
    right: 32,
    bottom: 16,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },

  addButtonText: {
    fontSize: 30,
    lineHeight: 32,
    fontWeight: "500",
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: 20,
    gap: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "600",
    textAlign: "center",
  },
  emptyDescription: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  firstWorkoutButton: {
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  firstWorkoutButtonText: {
    fontSize: 14,
    fontWeight: "600",
  },
});
