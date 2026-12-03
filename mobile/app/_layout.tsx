import { Stack, useRouter, useSegments } from "expo-router";
import { ThemeProvider, useTheme } from "@/src/theme/ThemeProvider";
import { useAuth } from "@/src/store/auth";
import { userProfileRecord } from "@/src/store/profile";
import { setAuthRuntime } from "@/src/services/authRuntime";
import { Text, View } from "react-native";
import { useEffect, useMemo } from "react";
import { initializeAuth } from "@/src/services/authBootstrap";

export const unstable_settings = {
  anchor: "index",
};

// runtime bridge for axios interceptor (ok to keep here)
setAuthRuntime({
  getTokens: () => {
    const s = useAuth.getState();
    return {
      access: s.accessToken,
      refresh: s.refreshToken,
      hydrated: s.hydrated,
      sessionGeneration: s.sessionGeneration,
    };
  },
  logout: () => useAuth.getState().logout(),
  setTokens: (access, refresh) => {
    const s = useAuth.getState();
    return refresh ? s.setTokens(access, refresh) : s.setAccessToken(access);
  },
});

function LoadingScreen() {
  return (
    <ThemeProvider>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <Text>Loading</Text>
      </View>
    </ThemeProvider>
  );
}

function RootNavigator() {
  const t = useTheme();

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(onboarding)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="(modals)/calendar"
          options={{ presentation: "modal", headerShown: false }}
        />
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  const router = useRouter();
  const segments = useSegments();

  const accessToken = useAuth((s) => s.accessToken);
  const user = useAuth((s) => s.user);

  const profileStatus = userProfileRecord((s) => s.status);

  const initialization = useAuth((s) => s.initialization);
  const bootstrapped =
    initialization.status === "ready" || initialization.status === "signed-out";

  useEffect(() => {
    if (useAuth.getState().initialization.status === "initializing") {
      initializeAuth();
    }
  }, []);

  // 2) NAV GATING: choose correct group and replace only when needed
  const currentGroup = segments[0]; // "(auth)" | "(tabs)" | "(onboarding)" | "(modelas)" | undefined

  const targetGroup = useMemo(() => {
    if (!bootstrapped) return null;
    if (!accessToken) return "(auth)";
    if (!user) return null; // wait until loadMe finished
    if (profileStatus === "missing") return "(onboarding)";
    return "(tabs)";
  }, [accessToken, user, profileStatus, bootstrapped]);

  useEffect(() => {
    if (!bootstrapped) return;
    if (!targetGroup) return;

    // ✅ don't hijack navigation when a modal is open
    if (currentGroup === "(modals)") return;

    if (currentGroup !== targetGroup) {
      if (targetGroup === "(auth)") router.replace("/(auth)/login");
      if (targetGroup === "(onboarding)") router.replace("/(onboarding)");
      if (targetGroup === "(tabs)") router.replace("/(tabs)");
    }
  }, [bootstrapped, targetGroup, currentGroup, router]);

  if (!bootstrapped) return <LoadingScreen />;

  return (
    <ThemeProvider>
      <RootNavigator />
    </ThemeProvider>
  );
}
