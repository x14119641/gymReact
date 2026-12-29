import { Stack } from "expo-router";
import { ThemeProvider, useTheme } from "@/src/theme/ThemeProvider";
import { useAuth } from "@/src/store/auth";
import { userProfileRecord } from "@/src/store/profile";
import { setAuthRuntime } from "@/src/services/authRuntime";
import { Text, View } from "react-native";
import { useEffect } from "react";
import {
  initializeAuth,
  retryAuthInitialization,
} from "@/src/services/authBootstrap";
import { getAuthDestination } from "@/src/services/authReadiness";
import { SafeAreaView } from "react-native-safe-area-context";
import OfflineToolbar from "@/src/components/OfflineToolbar";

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

function RootNavigator() {
  const t = useTheme();
  const availability = userProfileRecord((s) => s.availability);
  const destination = useAuth((s) => getAuthDestination(s, availability));
  const offline = useAuth((s) => s.initialization.status === "offline");
  const storage = useAuth((s) => s.credentialStorage);

  let storageMessage: string | null = null;

  if (
    storage.status === "failed" ||
    (storage.status === "pending" && storage.operation === "clear")
  ) {
    if (storage.operation === "clear") {
      storageMessage =
        storage.status === "failed"
          ? "Signed out here. Could not confirm removal of saved sign-in details."
          : "Signed out here. Removal of saved sign-in details is not yet confirmed.";
    } else {
      storageMessage =
        "Could not save sign-in details. Older details may remain on this device.";
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      {(storageMessage || offline) && (
        <SafeAreaView
          edges={["top"]}
          style={{ backgroundColor: t.colors.background }}
        >
          {storageMessage && (
            <Text
              accessibilityRole="alert"
              style={{ color: t.colors.text, padding: 12 }}
            >
              {storageMessage}
            </Text>
          )}

          {offline && (
            <OfflineToolbar
              onRetry={() => {
                retryAuthInitialization();
              }}
              onSignOut={() => {
                void useAuth.getState().logout();
              }}
            />
          )}
        </SafeAreaView>
      )}

      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected
          guard={destination === "loading" || destination === "recovery"}
        >
          <Stack.Screen name="index" />
        </Stack.Protected>

        <Stack.Protected guard={destination === "auth"}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>

        <Stack.Protected guard={destination === "onboarding"}>
          <Stack.Screen name="(onboarding)" />
        </Stack.Protected>

        <Stack.Protected guard={destination === "tabs"}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="(modals)/calendar"
            options={{ presentation: "modal", headerShown: false }}
          />
        </Stack.Protected>
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  useEffect(() => {
    if (useAuth.getState().initialization.status === "initializing") {
      initializeAuth();
    }
  }, []);

  return (
    <ThemeProvider>
      <RootNavigator />
    </ThemeProvider>
  );
}
