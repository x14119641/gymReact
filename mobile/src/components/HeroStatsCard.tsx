import { View, Text, StyleSheet } from "react-native";
import { useTheme } from "@/src/theme/ThemeProvider";
import { SurfaceCard } from "@/src/components/SurfaceCard";
import type { ComponentProps } from "react";
import Ionicons from "@expo/vector-icons/Ionicons";

type Props = {
  username?: string;
  weeklyGoal: number | null;
  goalLoading: boolean;
  trainingDaysThisWeek: number;
  loggedSetsThisWeek: number;
  totalCompletedWorkouts: number;
};

export default function HeroStatsCard({
  username,
  weeklyGoal,
  goalLoading,
  trainingDaysThisWeek,
  loggedSetsThisWeek,
  totalCompletedWorkouts,
}: Props) {
  const t = useTheme();

  const remainingDays =
    weeklyGoal === null ? null : weeklyGoal - trainingDaysThisWeek;

  const progress =
    weeklyGoal === null ? null : Math.min(trainingDaysThisWeek / weeklyGoal, 1);

  let progressMessage: string;
  let progressColor = t.colors.textMuted;
  let progressIcon: ComponentProps<typeof Ionicons>["name"] =
    "information-circle-outline";

  if (remainingDays === null) {
    progressMessage = goalLoading
      ? "Loading your weekly goal…"
      : "Weekly goal unavailable.";
  } else if (trainingDaysThisWeek === 0) {
    progressColor = t.colors.danger;
    progressIcon = "alert-circle-outline";
    progressMessage = "No training days yet";
  } else if (remainingDays > 0) {
    progressColor = t.colors.warning;
    progressIcon = "time-outline";
    progressMessage =
      `${remainingDays} more training ` +
      `${remainingDays === 1 ? "day" : "days"} to reach your goal`;
  } else if (remainingDays === 0) {
    progressColor = t.colors.success;
    progressIcon = "checkmark-circle-outline";
    progressMessage = "Weekly goal achieved!";
  } else {
    progressColor = t.colors.success;
    progressIcon = "trophy-outline";
    progressMessage = "Weekly goal exceeded!";
  }

  const trainingDaysLabel =
    weeklyGoal === null
      ? `${trainingDaysThisWeek} days`
      : `${trainingDaysThisWeek} / ${weeklyGoal} days`;

  return (
    <SurfaceCard style={styles.card}>
      <View>
        <Text style={[styles.greeting, { color: t.colors.text }]}>
          {username ? `Hello, ${username}!` : "Hello!"}
        </Text>
      </View>

      <View style={styles.goalHeader}>
        <Text style={[styles.label, { color: t.colors.text }]}>
          Weekly goal
        </Text>
        <Text style={[styles.goalCount, { color: progressColor }]}>
          {trainingDaysLabel}
        </Text>
      </View>

      {progress !== null && (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Weekly training goal"
          accessibilityValue={{
            min: 0,
            max: 100,
            now: Math.round(progress * 100),
            text: `${trainingDaysThisWeek} of ${weeklyGoal} training days`,
          }}
          style={[
            styles.progressTrack,
            { backgroundColor: t.colors.surfaceSecondary },
          ]}
        >
          <View
            style={[
              styles.progressFill,
              {
                backgroundColor: progressColor,
                width: `${progress * 100}%`,
              },
            ]}
          />
        </View>
      )}

      <View style={styles.statusRow}>
        <Ionicons
          name={progressIcon}
          size={16}
          color={progressColor}
          accessible={false}
        />
        <Text style={[styles.statusMessage, { color: progressColor }]}>
          {progressMessage}
        </Text>
      </View>

      <View style={styles.totalsRow}>
        <View
          style={[styles.stat, { backgroundColor: t.colors.surfaceSecondary }]}
        >
          <Text style={[styles.statValue, { color: t.colors.text }]}>
            {loggedSetsThisWeek}
          </Text>
          <Text style={[styles.statLabel, { color: t.colors.textMuted }]}>
            Sets this week
          </Text>
        </View>

        <View
          style={[styles.stat, { backgroundColor: t.colors.surfaceSecondary }]}
        >
          <Text style={[styles.statValue, { color: t.colors.text }]}>
            {totalCompletedWorkouts}
          </Text>
          <Text style={[styles.statLabel, { color: t.colors.textMuted }]}>
            Total workouts
          </Text>
        </View>
      </View>
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    gap: 8,
  },
  greeting: {
    fontSize: 18,
    fontWeight: "600",
  },
  goalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    flexShrink: 1,
  },
  goalCount: {
    fontSize: 16,
    fontWeight: "700",
    flexShrink: 1,
    textAlign: "right",
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 4,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  statusMessage: {
    flex: 1,
    fontSize: 12,
  },
  totalsRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 10,
  },
  stat: {
    flex: 1,
    minHeight: 64,
    padding: 10,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  statValue: {
    fontSize: 24,
    fontWeight: "700",
    textAlign: "center",
  },
  statLabel: {
    fontSize: 12,
    textAlign: "center",
  },
});
