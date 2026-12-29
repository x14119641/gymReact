import { Button, Text, View } from "react-native";
import { useAuth } from "@/src/store/auth";
import { userProfileRecord } from "@/src/store/profile";
import { useTheme } from "@/src/theme/ThemeProvider";
import { getAuthDestination } from "@/src/services/authReadiness";
import { retryAuthInitialization } from "@/src/services/authBootstrap";

export default function Index() {
  const t = useTheme();
  const availability = userProfileRecord((s) => s.availability);
  const destination = useAuth((s) => getAuthDestination(s, availability));

  const loading = destination === "loading";

  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        padding: 24,
        gap: 12,
        backgroundColor: t.colors.background,
      }}
    >
      <Text style={{ color: t.colors.text }}>
        {loading
          ? "Loading your account…"
          : "We couldn't verify or load your account. Retry, or sign out."}
      </Text>
      {!loading && (
        <Button
          title="Retry"
          onPress={() => {
            retryAuthInitialization();
          }}
        />
      )}
      <Button
        title="Sign out"
        onPress={() => {
          void useAuth.getState().logout();
        }}
      />
    </View>
  );
}
