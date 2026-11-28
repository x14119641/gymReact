import {
  Text,
  View,
  StyleSheet,
  Pressable,
  TextInput,
  Alert,
} from "react-native";
import { BaseLayout } from "@/src/components/BaseLayout";
import { useTheme } from "@/src/theme/ThemeProvider";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter, useLocalSearchParams, useFocusEffect } from "expo-router";
import { useState, useCallback } from "react";
import {
  useWorkoutSessionStore,
  selectActiveSession,
} from "@/src/store/workoutSessionStore";
import { exercises } from "@/src/mocks/exercises.mock";
import { ExerciseOptionsModal } from "@/src/features/workout/components/ExerciseOptionsModal";
import { ExerciseConfigModal } from "@/src/features/workout/components/ExerciseConfigModal";
import { WorkoutExerciseTable } from "@/src/features/workout/components/WorkoutExerciseTable";
import { WorkoutCompletionModal } from "@/src/features/workout/components/WorkoutCompletionModal";
import { useDateStore } from "@/src/store/dateStore";
import { getWorkoutDate } from "@/src/features/workout/utils/workoutDate";
import { parseLocalDate } from "@/src/utils/dateUtils";

function FreestyleWorkoutEditor() {
  const t = useTheme();
  const router = useRouter();

  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(
    null,
  );

  const activeSession = useWorkoutSessionStore(selectActiveSession);
  const isCompleted = activeSession?.completedAt != null;
  const updateNotes = useWorkoutSessionStore((state) => state.updateNotes);

  const completeWorkout = useWorkoutSessionStore(
    (state) => state.completeWorkout,
  );

  const notes = activeSession?.notes ?? "";

  const workoutExercises = activeSession?.exercises ?? [];
  const exerciseListEmpty = workoutExercises.length === 0;
  const removeExercise = useWorkoutSessionStore(
    (state) => state.removeExercise,
  );
  const updateExerciseConfig = useWorkoutSessionStore(
    (state) => state.updateExerciseConfig,
  );
  const ensureExerciseSets = useWorkoutSessionStore(
    (state) => state.ensureExerciseSets,
  );
  const [completionVisible, setCompletionVisible] = useState(false);

  // Session date
  const setHomeDateISO = useDateStore((state) => state.setHomeDateISO);

  const workoutDate = activeSession ? getWorkoutDate(activeSession) : null;

  const assignedDate = workoutDate ? parseLocalDate(workoutDate) : null;

  const formattedDate = assignedDate
    ? assignedDate.toLocaleDateString(undefined, {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "Date unavailable";

  useFocusEffect(
    useCallback(() => {
      if (workoutDate !== null) {
        setHomeDateISO(workoutDate);
      }
    }, [workoutDate, setHomeDateISO]),
  );

  const [activeTab, setActiveTab] = useState<"exercises" | "notes">(
    "exercises",
  );

  const [editingExerciseId, setEditingExerciseId] = useState<string | null>(
    null,
  );

  const [targetSets, setTargetSets] = useState("");
  const [minReps, setMinReps] = useState("");
  const [maxReps, setMaxReps] = useState("");
  const [restSeconds, setRestSeconds] = useState("");

  const handleEditConfiguration = () => {
    const workoutExercise = workoutExercises.find(
      (item) => item.id === selectedExerciseId,
    );

    if (!workoutExercise) return;

    const config = workoutExercise.config;

    setTargetSets(config.targetSets?.toString() ?? "");
    setMinReps(config.targetRepsMin?.toString() ?? "");
    setMaxReps(config.targetRepsMax?.toString() ?? "");
    setRestSeconds(config.restSeconds?.toString() ?? "");

    setEditingExerciseId(workoutExercise.id);
    setSelectedExerciseId(null);
  };

  const handleRemoveExercise = () => {
    const workoutExerciseId = selectedExerciseId;
    if (!workoutExerciseId) return;

    const workoutExercise = workoutExercises.find(
      (item) => item.id === workoutExerciseId,
    );

    const exerciseTitle = exercises.find(
      (item) => item.id === workoutExercise?.exerciseId,
    )?.title;

    setSelectedExerciseId(null);

    Alert.alert(
      exerciseTitle ?? "Remove exercise",
      "Remove this exercise from your workout?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => {
            const currentSession =
              useWorkoutSessionStore.getState().activeSession;
            if (!activeSession || currentSession?.id !== activeSession.id) {
              return;
            }
            removeExercise(workoutExerciseId);
          },
        },
      ],
    );
  };

  const parseOptionalNumber = (value: string): number | null => {
    if (value.trim() === "") return null;

    const number = Number(value);
    return Number.isInteger(number) ? number : null;
  };
  const handleSaveConfiguration = () => {
    const sets = parseOptionalNumber(targetSets);
    const min = parseOptionalNumber(minReps);
    const max = parseOptionalNumber(maxReps);
    const rest = parseOptionalNumber(restSeconds);
    if (!editingExerciseId) return;

    // Validate required values
    if (sets === null || min === null || max === null || rest === null) {
      Alert.alert(
        "Invalid configuration",
        "Please enter all configuration values.",
      );
      return;
    }
    // Validate ranges
    if (sets < 1 || min < 1 || max < min || rest < 0) {
      Alert.alert(
        "Invalid configuration",
        "Sets and reps must be positive, maximum reps must be at least minimum reps, and rest cannot be negative.",
      );
      return;
    }
    // Save to Zustand
    updateExerciseConfig(editingExerciseId, {
      targetSets: sets,
      targetRepsMin: min,
      targetRepsMax: max,
      restSeconds: rest,
    });

    // Generate missing sets
    ensureExerciseSets(editingExerciseId);

    // Close the modal
    setEditingExerciseId(null);
  };

  const handleBackToHome = () => {
    const currentSession = useWorkoutSessionStore.getState().activeSession;

    if (!activeSession || currentSession?.id !== activeSession.id) {
      return;
    }

    router.replace("/(tabs)");
  };
  return (
    <BaseLayout>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Return to Home"
        hitSlop={8}
        style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
        onPress={handleBackToHome}
      >
        <Ionicons name="arrow-back" size={20} color={t.colors.primary} />
      </Pressable>

      <View style={styles.header}>
        <Text style={[styles.title, { color: t.colors.text }]}>
          Freestyle Workout
        </Text>
        <Text style={[styles.date, { color: t.colors.textMuted }]}>
          {formattedDate}
        </Text>
      </View>

      <View style={styles.tabBar}>
        {(["exercises", "notes"] as const).map((tab) => (
          <Pressable
            key={tab}
            onPress={() => setActiveTab(tab)}
            style={[
              styles.tab,
              {
                borderBottomColor:
                  activeTab === tab ? t.colors.primary : t.colors.border,
                borderBottomWidth: activeTab === tab ? 3 : 1,
              },
            ]}
          >
            <Text
              style={{
                color:
                  activeTab === tab ? t.colors.primary : t.colors.textMuted,
                fontWeight: activeTab === tab ? "700" : "500",
              }}
            >
              {tab === "exercises" ? "Exercises" : "Notes"}
            </Text>
          </Pressable>
        ))}
      </View>
      {activeTab === "exercises" && (
        <View style={styles.workoutContent}>
          {exerciseListEmpty && (
            <Text style={[styles.emptyText, { color: t.colors.textMuted }]}>
              No exercises added yet.
            </Text>
          )}

          <WorkoutExerciseTable
            workoutExercises={workoutExercises}
            onOpenOptions={setSelectedExerciseId}
            onNavigate={(exerciseId, workoutExerciseId) => {
              if (!activeSession) return;
              router.push({
                pathname: "/workout/exercise",
                params: {
                  sessionId: activeSession.id,
                  exerciseId,
                  workoutExerciseId,
                },
              });
            }}
            onAdd={() => {
              if (!activeSession) return;
              router.push({
                pathname: "/workout/exercise-picker",
                params: { sessionId: activeSession.id },
              });
            }}
          />
        </View>
      )}

      {(isCompleted || (activeTab === "exercises" && !exerciseListEmpty)) && (
        <View style={styles.completeArea}>
          <Pressable
            style={[
              styles.completeBtn,
              {
                backgroundColor: isCompleted
                  ? t.colors.success
                  : t.colors.primary,
              },
            ]}
            onPress={() => {
              const currentSession =
                useWorkoutSessionStore.getState().activeSession;

              if (!activeSession || currentSession?.id !== activeSession.id) {
                return;
              }

              if (currentSession.completedAt != null) {
                router.replace("/(tabs)");
                return;
              }

              setCompletionVisible(true);
            }}
          >
            <Ionicons
              name="checkmark-circle-outline"
              size={22}
              color={t.colors.onPrimary}
            />
            <Text style={[styles.completeText, { color: t.colors.onPrimary }]}>
              {isCompleted ? "Done" : "Complete Workout"}
            </Text>
          </Pressable>
        </View>
      )}
      {activeTab === "notes" && (
        <View style={styles.notesContent}>
          <TextInput
            multiline
            value={notes}
            onChangeText={updateNotes}
            placeholder="How did your workout go? Technique, discomfort, progress..."
            placeholderTextColor={t.colors.textMuted}
            textAlignVertical="top"
            style={[
              styles.notesInput,
              {
                color: t.colors.text,
                backgroundColor: t.colors.surface,
                borderColor: t.colors.border,
              },
            ]}
          />
        </View>
      )}

      <WorkoutCompletionModal
        key={activeSession?.id ?? "no-session"}
        visible={completionVisible && !isCompleted}
        notes={notes}
        onNotesChange={updateNotes}
        onClose={() => setCompletionVisible(false)}
        onSkip={() => setCompletionVisible(false)}
        onSave={(effort) => {
          const currentSession =
            useWorkoutSessionStore.getState().activeSession;

          if (
            !activeSession ||
            currentSession?.id !== activeSession.id ||
            currentSession.completedAt != null ||
            currentSession.exercises.length === 0
          ) {
            return;
          }

          completeWorkout(effort);
          setCompletionVisible(false);
          router.replace("/(tabs)");
        }}
      />

      <ExerciseConfigModal
        visible={editingExerciseId !== null}
        onClose={() => setEditingExerciseId(null)}
        onSave={handleSaveConfiguration}
        targetSets={targetSets}
        onTargetSetsChange={setTargetSets}
        minReps={minReps}
        onMinRepsChange={setMinReps}
        maxReps={maxReps}
        onMaxRepsChange={setMaxReps}
        restSeconds={restSeconds}
        onRestSecondsChange={setRestSeconds}
      />
      <ExerciseOptionsModal
        visible={selectedExerciseId !== null}
        onClose={() => setSelectedExerciseId(null)}
        onEditConfiguration={handleEditConfiguration}
        onRemove={handleRemoveExercise}
      />
    </BaseLayout>
  );
}

export default function FreestyleWorkoutScreen() {
  const t = useTheme();
  const router = useRouter();

  const { sessionId: routeSessionID } = useLocalSearchParams<{
    sessionId?: string | string[];
  }>();

  const sessionId =
    typeof routeSessionID === "string" && routeSessionID.trim().length > 0
      ? routeSessionID
      : null;

  const openWorkout = useWorkoutSessionStore((state) => state.openWorkout);
  const activeSessionId = useWorkoutSessionStore(
    (state) => state.activeSession?.id,
  );

  const sessionExists = useWorkoutSessionStore(
    (state) =>
      sessionId !== null &&
      (state.activeSession?.id === sessionId ||
        state.sessions.some((session) => session.id === sessionId)),
  );

  useFocusEffect(
    useCallback(() => {
      if (sessionId !== null) {
        openWorkout(sessionId);
      }
    }, [sessionId, openWorkout]),
  );

  if (sessionId === null || !sessionExists) {
    return (
      <BaseLayout>
        <Text style={{ color: t.colors.text }}>
          {sessionId === null
            ? "No workout session was specified."
            : "This workout sesion could not be found"}
        </Text>
        <Pressable onPress={() => router.replace("/(tabs)")}>
          <Text style={{ color: t.colors.primary }}>Return to home</Text>
        </Pressable>
      </BaseLayout>
    );
  }

  if (activeSessionId !== sessionId) {
    return null;
  }
  return <FreestyleWorkoutEditor key={sessionId} />;
}

const styles = StyleSheet.create({
  header: {
    gap: 4,
  },

  title: {
    fontSize: 24,
    fontWeight: "700",
  },

  date: {
    fontSize: 14,
  },

  workoutContent: {
    flex: 1,
    minHeight: 0,
    marginTop: 10,
  },
  tabBar: {
    flexDirection: "row",
    marginTop: 8,
  },

  tab: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 14,
  },

  notesContent: {
    marginTop: 16,
  },

  notesInput: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    minHeight: 160,
    fontSize: 15,
  },
  completeArea: {
    marginTop: 24,
    marginBottom: 16,
  },

  completeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 15,
    borderRadius: 12,
  },

  completeText: {
    fontSize: 16,
    fontWeight: "700",
  },
  emptyText: {
    textAlign: "center",
    marginVertical: 24,
    fontSize: 14,
  },
  backBtn: {
    alignSelf: "flex-start",
    padding: 6,
    marginBottom: 8,
  },

  pressed: {
    opacity: 0.75,
  },
});
