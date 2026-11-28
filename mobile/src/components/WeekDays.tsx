import React from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  LayoutChangeEvent,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from "react-native";
import {
  format,
  startOfWeek,
  addWeeks,
  addDays,
  isSameWeek,
} from "date-fns";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SurfaceCard } from "./SurfaceCard";
import { useTheme } from "../theme/ThemeProvider";
import { useDateStore } from "../store/dateStore";
import { Link } from "expo-router";
import { getLocalDateISO, parseLocalDate } from "../utils/dateUtils";
import { useWorkoutSessionStore } from "../store/workoutSessionStore";
import { getWorkoutActivityByDate } from "../features/workout/utils/workoutActivity";

function buildWeek(baseDate: Date) {
  const weekStart = startOfWeek(baseDate, { weekStartsOn: 1 }); // Monday
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

type Props = {
  onAddWorkout: () => void;
  canCreateWorkout: boolean;
  workoutCount: number;
};
export default function WeekCard({
  onAddWorkout,
  canCreateWorkout,
  workoutCount,
}: Props) {
  const t = useTheme();

  // Width and paging
  const [pageW, setPageW] = React.useState<number | null>(null);
  const listRef = React.useRef<FlatList<Date[]> | null>(null);
  const pageChangeHandled = React.useRef(false);

  // Cell layout
  const PAD = 0;
  const GAP = 4;
  const COLS = 7;

  // The selected date is shared with Home and the month modal.
  const homeDateISO = useDateStore((s) => s.homeDateISO);
  const setHomeDateISO = useDateStore((s) => s.setHomeDateISO);
  const selectedDate = React.useMemo(
    () => parseLocalDate(homeDateISO) ?? new Date(),
    [homeDateISO],
  );

  const activeSession = useWorkoutSessionStore((s) => s.activeSession);
  const sessions = useWorkoutSessionStore((s) => s.sessions);

  const activityByDate = React.useMemo(
    () => getWorkoutActivityByDate(activeSession, sessions),
    [activeSession, sessions],
  );

  // This is only the week currently visible in the strip.
  const [visibleWeek, setVisibleWeek] = React.useState(() =>
    startOfWeek(selectedDate, { weekStartsOn: 1 }),
  );

  React.useEffect(() => {
    if (!isSameWeek(selectedDate, visibleWeek, { weekStartsOn: 1 })) {
      setVisibleWeek(startOfWeek(selectedDate, { weekStartsOn: 1 }));
    }
  }, [selectedDate, visibleWeek]);

  const pages = React.useMemo(
    () => [
      buildWeek(addWeeks(visibleWeek, -1)),
      buildWeek(visibleWeek),
      buildWeek(addWeeks(visibleWeek, 1)),
    ],
    [visibleWeek],
  );

  const weekEnd = addDays(visibleWeek, 6);

  const monthLabel =
    visibleWeek.getFullYear() !== weekEnd.getFullYear()
      ? `${format(visibleWeek, "MMM yyyy")}–${format(weekEnd, "MMM yyyy")}`
      : visibleWeek.getMonth() !== weekEnd.getMonth()
        ? `${format(visibleWeek, "MMM")}–${format(weekEnd, "MMM yyyy")}`
        : format(visibleWeek, "MMMM yyyy");

  const selectedDateLabel = format(selectedDate, "EEEE, d MMM");

  // widths from container
  // cell width except Sunday
  const cellW = React.useMemo(() => {
    if (!pageW) return 0;
    const inner = pageW - PAD * 2 - GAP * (COLS - 1);
    return Math.floor(inner / COLS);
  }, [pageW]);
  // sunday get the leftover pixesl so total == inner exactly
  const lastCellW = React.useMemo(() => {
    if (!pageW) return 0;
    const inner = pageW - PAD * 2 - GAP * (COLS - 1);
    return inner - cellW * (COLS - 1); // Sunday gets the remainder
  }, [pageW, cellW]);

  const onLayoutBox = (e: LayoutChangeEvent) => {
    const width = e.nativeEvent.layout.width;
    setPageW((previous) => (previous === width ? previous : width));
  };

  // jump to middle page once width is known
  React.useEffect(() => {
    if (!pageW) return;

    requestAnimationFrame(() => {
      listRef.current?.scrollToIndex({
        index: 1,
        animated: false,
      });
    });
  }, [pageW, visibleWeek]);

  const handlePageChange = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!pageW || pageChangeHandled.current) return;

    const page = Math.round(e.nativeEvent.contentOffset.x / pageW);
    const direction = page - 1;
    if (direction === 0 || Math.abs(direction) > 1) return;

    pageChangeHandled.current = true;
    setHomeDateISO(getLocalDateISO(addWeeks(selectedDate, direction)));
  };

  const DayNames = () => (
    <View style={[styles.weekRowContainer, { paddingHorizontal: PAD }]}>
      <View style={styles.row}>
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => (
          <View
            key={d}
            style={[
              styles.slot,
              {
                width: i === COLS - 1 ? lastCellW : cellW,
                marginRight: i < COLS - 1 ? GAP : 0,
              },
            ]}
          >
            <Text style={[styles.dayName, { color: t.colors.textMuted }]}>
              {d}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );

  const WeekStrip = ({ dates }: { dates: Date[] }) => (
    <View
      style={[
        styles.weekRowContainer,
        { width: pageW ?? 0, paddingHorizontal: PAD },
      ]}
    >
      <View style={styles.row}>
        {dates.map((d, i) => {
          const dateISO = getLocalDateISO(d);
          const isSelected = dateISO === homeDateISO;
          const isToday = dateISO === getLocalDateISO();
          const activity = activityByDate[dateISO];
          const completedCount = activity?.completedCount ?? 0;
          const unfinishedCount = activity?.unfinishedCount ?? 0;
          const circleSize = Math.min(cellW, 36);

          return (
            <Pressable
              key={dateISO}
              onPress={() => setHomeDateISO(dateISO)}
              accessibilityRole="button"
              accessibilityLabel={`${format(d, "EEEE, d MMMM yyyy")}${
                isToday ? ", today" : ""
              }, ${completedCount} completed workouts, ${unfinishedCount} in progress`}
              accessibilityState={{ selected: isSelected }}
              style={[
                styles.slot,
                styles.dateCell,
                {
                  width: i === COLS - 1 ? lastCellW : cellW,
                  marginRight: i < COLS - 1 ? GAP : 0,
                },
              ]}
            >
              <View
                style={[
                  styles.dateCircle,
                  {
                    width: circleSize,
                    height: circleSize,
                    backgroundColor: isSelected
                      ? t.colors.primary
                      : "transparent",
                    borderColor: isToday ? t.colors.primary : "transparent",
                  },
                ]}
              >
                <Text
                  style={[
                    styles.dateText,
                    {
                      color: isSelected ? t.colors.onPrimary : t.colors.text,
                    },
                  ]}
                >
                  {format(d, "d")}
                </Text>
              </View>

              <View style={styles.activityDots}>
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
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  return (
    <SurfaceCard>
      <View style={{ width: "100%" }} onLayout={onLayoutBox}>
        {!pageW ? (
          <Text style={[styles.title, { color: t.colors.textMuted }]}>
            Loading…
          </Text>
        ) : (
          <>
            <View style={styles.headerRow}>
              <Text
                style={[styles.monthTitle, { color: t.colors.text }]}
                numberOfLines={2}
              >
                {monthLabel}
              </Text>

              <View style={styles.headerActions}>
                <Pressable
                  onPress={() => setHomeDateISO(getLocalDateISO())}
                  accessibilityRole="button"
                  accessibilityLabel="Select today"
                  style={styles.todayAction}
                >
                  <Text style={[styles.todayText, { color: t.colors.primary }]}>
                    Today
                  </Text>
                </Pressable>

                <Link href="/(modals)/calendar" asChild>
                  <Pressable
                    style={styles.headerAction}
                    accessibilityRole="button"
                    accessibilityLabel="Open month calendar"
                  >
                    <Ionicons
                      name="calendar-outline"
                      size={20}
                      color={t.colors.text}
                    />
                  </Pressable>
                </Link>
              </View>
            </View>

            <DayNames />

            <FlatList
              ref={listRef}
              horizontal
              pagingEnabled
              bounces={false}
              decelerationRate="fast"
              showsHorizontalScrollIndicator={false}
              data={pages}
              keyExtractor={(_, idx) =>
                idx === 0 ? "prev" : idx === 1 ? "curr" : "next"
              }
              renderItem={({ item }) => <WeekStrip dates={item} />}
              getItemLayout={(_, index) => ({
                length: pageW!,
                offset: pageW! * index,
                index,
              })}
              initialNumToRender={3}
              onScroll={(e) => {
                if (!pageW) return;

                // A page change is ready again once the list is back in the middle.
                if (Math.abs(e.nativeEvent.contentOffset.x - pageW) < 1) {
                  pageChangeHandled.current = false;
                }
              }}
              scrollEventThrottle={16}
              onMomentumScrollEnd={handlePageChange}
              removeClippedSubviews={false}
            />
            {/* Horizontal bar */}
            <View
              style={{
                height: 1,
                width: "100%",
                backgroundColor: t.colors.border,
                marginVertical: 12,
              }}
            />
            <View style={styles.footerRow}>
              <View style={styles.footerDetails}>
                <Text style={[styles.selectedDate, { color: t.colors.text }]}>
                  {selectedDateLabel}
                </Text>
                <Text
                  style={[styles.workoutCount, { color: t.colors.textMuted }]}
                >
                  {workoutCount} {workoutCount === 1 ? "workout" : "workouts"}
                </Text>
              </View>

              <Pressable
                onPress={onAddWorkout}
                disabled={!canCreateWorkout}
                accessibilityRole="button"
                accessibilityLabel="Add freestyle workout for the selected date"
                accessibilityState={{ disabled: !canCreateWorkout }}
                style={({ pressed }) => [
                  styles.addWorkoutButton,
                  {
                    backgroundColor: t.colors.surfaceSecondary,
                    borderColor: t.colors.border,
                    opacity: !canCreateWorkout ? 0.45 : pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Ionicons name="add" size={18} color={t.colors.primary} />
                <Text
                  style={[styles.addWorkoutText, { color: t.colors.primary }]}
                >
                  Add Workout
                </Text>
              </Pressable>
            </View>
          </>
        )}
      </View>
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  title: {
    textAlign: "center",
    fontWeight: "600",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 10,
  },
  monthTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: "600",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  headerAction: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  todayAction: {
    minHeight: 40,
    paddingHorizontal: 8,
    justifyContent: "center",
  },
  todayText: {
    fontSize: 13,
    fontWeight: "600",
  },
  weekRowContainer: {},
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  slot: {
    alignItems: "center",
    justifyContent: "center",
  },
  dayName: {
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
  },
  dateCell: {
    paddingTop: 4,
  },
  dateCircle: {
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  dateText: {
    fontSize: 16,
    fontWeight: "600",
  },
  activityDots: {
    height: 10,
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  activityDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  footerDetails: {
    flex: 1,
    gap: 4,
  },
  selectedDate: {
    fontSize: 13,
    fontWeight: "600",
  },
  workoutCount: {
    fontSize: 12,
  },
  addWorkoutButton: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  addWorkoutText: {
    fontSize: 12,
    fontWeight: "600",
  },
});
