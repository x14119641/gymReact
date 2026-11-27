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
  getWeek,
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

export default function WeekCard() {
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

  const weekNumber = getWeek(visibleWeek, {
    weekStartsOn: 1,
    firstWeekContainsDate: 4,
  });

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
          return (
            <View
              key={dateISO}
              style={[
                styles.slot,
                styles.dateCell,
                {
                  width: i === COLS - 1 ? lastCellW : cellW,
                  marginRight: i < COLS - 1 ? GAP : 0,
                  borderColor: isSelected
                    ? t.colors.primary
                    : isToday
                      ? t.colors.borderStrong
                      : t.colors.border,
                  backgroundColor: isSelected
                    ? t.colors.surfaceSecondary
                    : "transparent",
                },
              ]}
            >
              <Text
                style={[
                  styles.dateText,
                  { color: t.colors.text },
                  isSelected && { fontWeight: "900" },
                ]}
              >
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

              <Pressable
                onPress={() => setHomeDateISO(dateISO)}
                style={StyleSheet.absoluteFill}
                accessibilityRole="button"
                accessibilityLabel={`${format(d, "EEEE, d MMMM yyyy")}${
                  isToday ? ", today" : ""
                }, ${completedCount} completed workouts, ${unfinishedCount} in progress`}
                accessibilityState={{ selected: isSelected }}
              />
            </View>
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
              {/* empty space in order to week be in the center */}
              <View style={styles.headerSpacer} />
              <Text
                style={[styles.headerCentered, { color: t.colors.text }]}
                numberOfLines={1}
              >
                Week: {weekNumber}
              </Text>

              <Link href="/(modals)/calendar" asChild>
                <Pressable style={styles.headerAction} hitSlop={20}>
                  <Ionicons
                    name="calendar-outline"
                    size={20}
                    color={t.colors.text}
                  />
                </Pressable>
              </Link>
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
            <Pressable onPress={() => console.log("ADD it!")}>
              {/* <Ionicons name={"add"} size={20} color={"#697657"} style={styles.icon} /> */}
              <Text
                style={{
                  color: t.colors.primary,
                  paddingHorizontal: 12,
                  textDecorationLine: "underline",
                  fontWeight: "900",
                }}
              >
                Add Workout
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setHomeDateISO(getLocalDateISO())}
              accessibilityRole="button"
              accessibilityLabel="Return to today"
              style={styles.todayAction}
            >
              <Text style={{ color: t.colors.primary, fontWeight: "700" }}>
                Today
              </Text>
            </Pressable>
          </>
        )}
      </View>
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  title: {
    fontWeight: "900",
    textAlign: "center",
    marginBottom: 8,
    letterSpacing: 0.6,
  },

  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },

  headerSpacer: {
    width: 36, // MUST match headerAction touch width
  },

  headerCentered: {
    flex: 1,
    textAlign: "center",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.8,
  },

  headerAction: {
    width: 36,
    alignItems: "center",
    justifyContent: "center",
  },

  weekRowContainer: {},
  row: { flexDirection: "row", alignItems: "center" },
  slot: { alignItems: "center", justifyContent: "center" },

  dayName: { fontWeight: "700", textAlign: "center", fontSize: 12 },

  dateCell: { paddingVertical: 10, borderRadius: 10, borderWidth: 1 },
  dateText: { fontSize: 16, fontWeight: "800" },

  todayAction: {
    alignSelf: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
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
});
