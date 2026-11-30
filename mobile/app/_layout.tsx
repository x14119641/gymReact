import { Stack, useRouter, useSegments } from "expo-router";
import { ThemeProvider, useTheme } from "@/src/theme/ThemeProvider";
import { useAuth } from "@/src/store/auth";
import { userProfileRecord } from "@/src/store/profile";
import { setAuthRuntime } from "@/src/services/authRuntime";
import { Text, View } from "react-native";
import { useEffect, useMemo, useState } from "react";
import { bootstrapAuth } from "@/src/services/authBootstrap";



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
  const sessionGeneration = useAuth((s) => s.sessionGeneration);
  const user = useAuth((s) => s.user);

  // best: use a reactive "hydrated" boolean stored in zustand
  const hydrated = useAuth((s) => s.hydrated);

  const profileStatus = userProfileRecord((s) => s.status);

  const [bootstrapped, setBootstrapped] = useState(false);

   // 1) Bootstrap only until initial startup completes.
  useEffect(() => {
    if (!hydrated || bootstrapped) return;

    let cancelled = false;

    void bootstrapAuth({
      generation: sessionGeneration,
      isCancelled: () => cancelled,
      onComplete: () => setBootstrapped(true),
    });

    return () => {
      cancelled = true;
    };
  }, [hydrated, sessionGeneration, bootstrapped]);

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
    if (!hydrated || !bootstrapped) return;
    if (!targetGroup) return;

    // ✅ don't hijack navigation when a modal is open
    if (currentGroup === "(modals)") return;

    if (currentGroup !== targetGroup) {
      if (targetGroup === "(auth)") router.replace("/(auth)/login");
      if (targetGroup === "(onboarding)") router.replace("/(onboarding)");
      if (targetGroup === "(tabs)") router.replace("/(tabs)");
    }
  }, [hydrated, bootstrapped, targetGroup, currentGroup, router]);

  if (!hydrated || !bootstrapped) return <LoadingScreen />;

  return (
    <ThemeProvider>
      <RootNavigator />
    </ThemeProvider>
  );
}
