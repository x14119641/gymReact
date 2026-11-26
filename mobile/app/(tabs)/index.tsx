import { useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { useTheme } from "@/src/theme/ThemeProvider";
import { FlatList, Pressable, Text, StyleSheet } from "react-native";
import { BaseLayout } from "@/src/components/BaseLayout";
import { useAuth } from "@/src/store/auth";
import { userProfileRecord } from "@/src/store/profile";
import WeekDays from "@/src/components/WeekDays";
import HeroStatsCard from "@/src/components/HeroStatsCard";
import { AddActivityModal } from "@/src/components/AddActivityModal";
import { useWorkoutSessionStore } from "@/src/store/workoutSessionStore";

export default function HomeScreen() {
  const t = useTheme();
  const router = useRouter();
  const accessToken = useAuth((s) => s.accessToken);
  const user = useAuth((s) => s.user);
  const status = userProfileRecord((s) => s.status);
  const startWorkout = useWorkoutSessionStore((s) => s.startWorkout);
  const activeSession = useWorkoutSessionStore((s) => s.activeSession);
  const sessions = useWorkoutSessionStore((s) => s.sessions);
  const avalaibleSessions = activeSession
    ? [activeSession, ...sessions]
    : sessions;
  const [addMenuVisible, setAddMenuVisible] = useState(false);

  // load profile once when logged in
  useEffect(() => {
    if (!accessToken || !user) return;
    if (status !== "idle" && status !== "error") return;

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
      <HeroStatsCard
        username={user?.username}
        strengthScore={75}
        streakDays={3}
        fatigueLevel="yellow"
        // fatigueText="Rising"
        coachNote="Volume tight. Keep 1-2 reps n reserve."
      />

      <WeekDays />

      <Text style={[styles.subtitle, { color: t.colors.text }]}>
        All workout sessions
      </Text>

      <FlatList
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 88 }}
        data={avalaibleSessions}
        keyExtractor={(session) => session.id}
        ListEmptyComponent={
          <Text style={{ color: t.colors.textMuted }}>
            No workout sessions yet.
          </Text>
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() =>
              router.push({
                pathname: "/workout/freestyle",
                params: { sessionId: item.id },
              })
            }
            style={{
              paddingVertical: 12,
              borderBottomWidth: 1,
              borderBlockColor: t.colors.border,
            }}
          >
            <Text style={{ color: t.colors.text, fontWeight: "600" }}>
              {item.name}
            </Text>
            <Text style={{ color: t.colors.textMuted }}>
              {item.completedAt ? "Completed" : "In progress"}
              {" · "}
              {new Date(item.startedAt).toLocaleDateString()}
            </Text>
          </Pressable>
        )}
      ></FlatList>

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
        onClose={() => setAddMenuVisible(false)}
        onFreestylePress={() => {
          startWorkout();

          const session = useWorkoutSessionStore.getState().activeSession;
          if (!session) return;

          setAddMenuVisible(false);
          router.push({
            pathname: "/workout/freestyle",
            params: { sessionId: session.id },
          });
        }}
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
  subtitle: {
    fontWeight: "700",
    marginTop: 16,
    marginBottom: 8,
  },
});
