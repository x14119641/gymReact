import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SurfaceCard } from "@/src/components/SurfaceCard";
import { useTheme } from "@/src/theme/ThemeProvider";
import type { WorkoutSession } from "@/src/types/workout";
import { getWorkoutDate } from "../utils/workoutDate";
import { exercises } from "@/src/mocks/exercises.mock";
import { getWorkoutSummary } from "../utils/workoutSummary";

type Props = {
  session: WorkoutSession;
  onPress: () => void;
  onDeletePress: () => void;
};

export function WorkoutCard({ session, onPress, onDeletePress }: Props) {
  const t = useTheme();
  const isCompleted = session.completedAt !== null;
  const statusLabel = isCompleted ? "Completed" : "In progress";
  const statusColor = isCompleted ? t.colors.success : t.colors.warning;
  const dateLabel = getWorkoutDate(session) ?? "Date unavailable";
  const summary = getWorkoutSummary(session, exercises);
  const exerciseCountLabel =
    `${summary.exerciseCount} ` +
    `${summary.exerciseCount === 1 ? "exercise" : "exercises"}`;

  const setCountLabel =
    `${summary.loggedSetCount} ` +
    `${summary.loggedSetCount === 1 ? "set" : "sets"}`;

  const showProgress = !isCompleted && summary.exerciseCount > 0;

  const progress = showProgress
    ? Math.min(summary.completedExerciseCount / summary.exerciseCount, 1)
    : 0;

  const progressPercent = Math.round(progress * 100);

  const progressLabel =
    `${summary.completedExerciseCount} of ${summary.exerciseCount} ` +
    `${summary.exerciseCount === 1 ? "exercise" : "exercises"} completed`;

  const progressColor =
    summary.exerciseCount > 0 &&
    summary.completedExerciseCount === summary.exerciseCount
      ? t.colors.success
      : t.colors.warning;

  const musclesLabel =
    summary.musclesTrained.length > 0
      ? `Muscles: ${summary.musclesTrained.join(", ")}`
      : null;

  const missingDataLabel =
    summary.missingExerciseCount > 0
      ? "Set counts, progress and muscle details exclude unavailable exercises."
      : null;

  const accessibilityLabel = [
    session.name,
    statusLabel,
    dateLabel,
    exerciseCountLabel,
    isCompleted ? setCountLabel : null,
    showProgress ? `${progressLabel}, ${progressPercent} percent` : null,
    musclesLabel,
    missingDataLabel,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <SurfaceCard style={styles.card}>
      <View style={styles.row}>
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityHint="Open workout"
          style={({ pressed }) => [
            styles.openArea,
            { opacity: pressed ? 0.75 : 1 },
          ]}
        >
          <Ionicons name="barbell-outline" size={26} color={t.colors.primary} />

          <View style={styles.details}>
            <Text
              style={[styles.name, { color: t.colors.text }]}
              numberOfLines={2}
            >
              {session.name}
            </Text>

            <Text style={styles.status}>
              <Text style={{ color: statusColor }}>{statusLabel}</Text>

              {isCompleted && (
                <Text style={{ color: t.colors.textMuted, fontWeight: "400" }}>
                  {" · "}
                  {exerciseCountLabel}
                  {" · "}
                  {setCountLabel}
                </Text>
              )}

              {!isCompleted && summary.exerciseCount === 0 && (
                <Text style={{ color: t.colors.textMuted, fontWeight: "400" }}>
                  {" · "}
                  {exerciseCountLabel}
                </Text>
              )}
            </Text>
            {showProgress && (
              <View style={styles.progressSection}>
                <View style={styles.progressLabels}>
                  <Text
                    style={[
                      styles.progressDescription,
                      { color: t.colors.textMuted },
                    ]}
                  >
                    {progressLabel}
                  </Text>
                  <Text
                    style={[styles.progressPercent, { color: progressColor }]}
                  >
                    {progressPercent}%
                  </Text>
                </View>

                <View
                  style={[
                    styles.progressTrack,
                    { backgroundColor: t.colors.surfaceSecondary },
                  ]}
                >
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${progress * 100}%`,
                        backgroundColor: progressColor,
                      },
                    ]}
                  />
                </View>
              </View>
            )}

            {missingDataLabel !== null && (
              <Text style={[styles.summary, { color: t.colors.textMuted }]}>
                {missingDataLabel}
              </Text>
            )}

            {musclesLabel !== null && (
              <Text style={[styles.summary, { color: t.colors.textMuted }]}>
                {musclesLabel}
              </Text>
            )}
          </View>
        </Pressable>

        <Pressable
          onPress={onDeletePress}
          accessibilityRole="button"
          accessibilityLabel={`Delete workout ${session.name}`}
          accessibilityHint="Opens a confirmation dialog"
          style={({ pressed }) => [
            styles.trashButton,
            { opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <Ionicons name="trash-outline" size={20} color={t.colors.danger} />
        </Pressable>
      </View>
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  details: {
    flex: 1,
    gap: 4,
  },
  name: {
    fontSize: 16,
    fontWeight: "600",
  },
  status: {
    fontSize: 13,
    fontWeight: "600",
  },
  summary: {
    fontSize: 13,
  },
  card: {
    padding: 12,
    marginVertical: 6,
  },
  progressSection: {
    gap: 6,
    marginTop: 4,
  },
  progressLabels: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  progressDescription: {
    flex: 1,
    fontSize: 12,
  },
  progressPercent: {
    fontSize: 12,
    fontWeight: "600",
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 3,
  },
  openArea: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  trashButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
});
