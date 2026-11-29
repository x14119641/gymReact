import React from "react";
import { View, Text, Pressable, StyleSheet, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  addMonths,
  isSameMonth,
} from "date-fns";
import { SurfaceCard } from "@/src/components/SurfaceCard";
import { useTheme } from "@/src/theme/ThemeProvider";
import { useDateStore } from "@/src/store/dateStore";
import { getLocalDateISO, parseLocalDate } from "@/src/utils/dateUtils";
import { useWorkoutSessionStore } from "@/src/store/workoutSessionStore";
import { getWorkoutActivityByDate } from "@/src/features/workout/utils/workoutActivity";

function buildMonthGrid(month: Date) {
  const start = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
  const end = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });

  const days: Date[] = [];
  let cur = start;
  while (cur <= end) {
    days.push(cur);
    cur = addDays(cur, 1);
  }
  return days;
}

export default function CalendarModal() {
  const t = useTheme();
  const router = useRouter();

  const homeDateISO = useDateStore((s) => s.homeDateISO);
  const setHomeDateISO = useDateStore((s) => s.setHomeDateISO);
  const activeSession = useWorkoutSessionStore((s) => s.activeSession);
  const sessions = useWorkoutSessionStore((s) => s.sessions);

  const selectedDate = React.useMemo(
    () => parseLocalDate(homeDateISO) ?? new Date(),
    [homeDateISO],
  );
  const todayISO = getLocalDateISO();

  const [month, setMonth] = React.useState(() => startOfMonth(selectedDate));

  const days = React.useMemo(() => buildMonthGrid(month), [month]);
  const activityByDate = React.useMemo(
    () => getWorkoutActivityByDate(activeSession, sessions),
    [activeSession, sessions],
  );
  const selectedSessions = activityByDate[homeDateISO]?.sessions ?? [];

  return (
    <View style={[styles.screen, { backgroundColor: t.colors.background }]}>
      <SurfaceCard style={{ marginHorizontal: 12, marginTop: 12 }}>
        {/* Header */}
        <View
          style={[
            styles.headerPill,
            {
              borderColor: t.colors.border,
              backgroundColor: t.colors.surfaceSecondary,
            },
          ]}
        >
          <Pressable
            onPress={() => setMonth((m) => addMonths(m, -1))}
            hitSlop={12}
            style={({ pressed }) => [
              styles.arrowBtn,
              pressed && { opacity: 0.6 },
            ]}
          >
            <Ionicons name="chevron-back" size={18} color={t.colors.text} />
          </Pressable>
          <View
            style={[styles.pillDivider, { backgroundColor: t.colors.border }]}
          />

          <Text
            style={[styles.headerTitle, { color: t.colors.text }]}
            numberOfLines={1}
          >
            {format(month, "MMMM yyyy")}
          </Text>
          <View
            style={[styles.pillDivider, { backgroundColor: t.colors.border }]}
          />

          <Pressable
            onPress={() => setMonth((m) => addMonths(m, 1))}
            hitSlop={12}
            style={({ pressed }) => [
              styles.arrowBtn,
              pressed && { opacity: 0.6 },
            ]}
          >
            <Ionicons name="chevron-forward" size={18} color={t.colors.text} />
          </Pressable>
        </View>

        {/* Day names */}
        <View style={styles.dowRow}>
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
            <Text key={d} style={[styles.dow, { color: t.colors.textMuted }]}>
              {d}
            </Text>
          ))}
        </View>

        {/* Grid */}
        <View style={styles.grid}>
          {days.map((d) => {
            const iso = getLocalDateISO(d);
            const isMonth = isSameMonth(d, month);
            const isSelected = iso === homeDateISO;
            const isToday = iso === todayISO;
            const activity = activityByDate[iso];
            const completedCount = activity?.completedCount ?? 0;
            const unfinishedCount = activity?.unfinishedCount ?? 0;

            return (
              <Pressable
                key={iso}
                onPress={() => {
                  setHomeDateISO(iso);

                  // An adjacent-month day is also selectable.
                  if (!isMonth) {
                    setMonth(startOfMonth(d));
                  }
                }}
                style={[
                  styles.cell,
                  {
                    borderColor: isSelected
                      ? t.colors.primary
                      : isToday
                        ? t.colors.borderStrong
                        : t.colors.border,
                    backgroundColor: isSelected
                      ? t.colors.surfaceSecondary
                      : "transparent",
                    opacity: isMonth ? 1 : 0.35,
                  },
                ]}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`${format(d, "EEEE, d MMMM yyyy")}${
                  isToday ? ", today" : ""
                }, ${completedCount} completed workouts, ${unfinishedCount} in progress`}
                accessibilityState={{ selected: isSelected }}
              >
                <Text style={[styles.dayNum, { color: t.colors.text }]}>
                  {format(d, "d")}
                </Text>
                
                {activity && (
                  <View style={styles.activityDots} pointerEvents="none">
                    {completedCount > 0 && (
                      <View
                        style={[
                          styles.activityDot,
                          { backgroundColor: t.colors.success },
                        ]}
                      />
                    )}
                    {unfinishedCount > 0 && (
                      <View
                        style={[
                          styles.activityDot,
                          { backgroundColor: t.colors.warning },
                        ]}
                      />
                    )}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>

        {/* Dvider */}
        <View style={[styles.hRule, { backgroundColor: t.colors.border }]} />

        {/* Sessions */}
        <Text style={[styles.sectionTitle, { color: t.colors.textMuted }]}>
          {format(selectedDate, "EEEE, d MMMM yyyy")} ·{" "}
          {selectedSessions.length}{" "}
          {selectedSessions.length === 1 ? "workout" : "workouts"}
        </Text>

        <ScrollView
          style={{ maxHeight: 220 }}
          showsVerticalScrollIndicator={false}
        >
          {selectedSessions.length === 0 ? (
            <Text style={{ color: t.colors.textMuted, paddingVertical: 10 }}>
              No session logged.
            </Text>
          ) : (
            selectedSessions.map((s) => (
              <View
                key={s.id}
                style={[
                  styles.sessionRow,
                  {
                    borderColor: t.colors.border,
                    backgroundColor: t.colors.surfaceSecondary,
                  },
                ]}
              >
                <Text style={{ color: t.colors.text, fontWeight: "900" }}>
                  {s.name}
                </Text>
                <Text style={{ color: t.colors.textMuted, fontWeight: "800" }}>
                  {s.completedAt !== null ? "Completed" : "In progress"}
                </Text>
              </View>
            ))
          )}
        </ScrollView>

        {/* Footer */}
        <View style={styles.footer}>
          <Pressable
            onPress={() => {
              const today = new Date();
              setHomeDateISO(getLocalDateISO(today));
              setMonth(startOfMonth(today));
            }}
            accessibilityRole="button"
            accessibilityLabel="Return to today"
            style={styles.todayAction}
          >
            <Text style={{ color: t.colors.primary, fontWeight: "700" }}>
              Today
            </Text>
          </Pressable>
          <Pressable
            onPress={() => router.back()}
            style={[
              styles.closeBtn,
              {
                backgroundColor: t.colors.surfaceSecondary,
                borderColor: t.colors.border,
              },
            ]}
          >
            <Text style={{ color: t.colors.text, fontWeight: "900" }}>
              Close
            </Text>
          </Pressable>
        </View>
      </SurfaceCard>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },

  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },

  cell: {
    width: "13.6%",
    aspectRatio: 1,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },

  dowRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  pillDivider: {
    width: 1,
    height: 18,
    opacity: 0.8,
  },
  dow: {
    width: "14.285%",
    textAlign: "center",
    fontWeight: "900",
    fontSize: 11,
    letterSpacing: 0.6,
  },

  footer: {
    marginTop: 12,
    width: "100%",
    alignItems: "center",
  },
  dayNum: {
    fontWeight: "800",
    transform: [{ translateY: -2 }],
  },
  closeBtn: {
    width: "75%",
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
  },

  hRule: { width: "100%", height: 1, opacity: 0.9, marginVertical: 12 },

  sectionTitle: {
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.8,
    marginBottom: 8,
  },

  sessionRow: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  headerPill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "center",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 8,
    height: 36,
    marginBottom: 10,
  },
  arrowBtn: {
    width: 32,
    height: 32,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    paddingHorizontal: 10,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.8,
  },
  activityDots: {
    position: "absolute",
    bottom: 2,
    flexDirection: "row",
    gap: 3,
  },
  activityDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  todayAction: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 4,
  },
});
