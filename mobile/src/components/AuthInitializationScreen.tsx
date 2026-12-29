import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/src/theme/ThemeProvider";

type AuthInitializationScreenProps = {
  loading: boolean;
  onRetry: () => void;
  onSignOut: () => void;
};

export default function AuthInitializationScreen({
  loading,
  onRetry,
  onSignOut,
}: AuthInitializationScreenProps) {
  const t = useTheme();
  const isDark = t.scheme === "dark";

  const accent = isDark ? "#E1EEE5" : "#294638";
  const iconBackground = isDark ? "#203B2E" : "#DCE8DF";
  const borderColor = isDark ? "#466151" : "#B9C9BE";

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: t.colors.background },
      ]}
    >
      <View style={styles.content}>
        <View
          style={[
            styles.iconContainer,
            { backgroundColor: iconBackground },
          ]}
        >
          {loading ? (
            <ActivityIndicator size="large" color={accent} />
          ) : (
            <Ionicons
              name="shield-outline"
              size={36}
              color={accent}
            />
          )}
        </View>

        <Text style={[styles.title, { color: t.colors.text }]}>
          {loading
            ? "Loading your account"
            : "Unable to verify your account"}
        </Text>

        <Text
          style={[styles.description, { color: t.colors.text }]}
        >
          {loading
            ? "Please wait while we prepare your session."
            : "We couldn't load your account right now. Please try again or sign out."}
        </Text>

        <View style={styles.actions}>
          {!loading && (
            <Pressable
              accessibilityRole="button"
              onPress={onRetry}
              style={({ pressed }) => [
                styles.button,
                styles.primaryButton,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="refresh-outline"
                size={20}
                color="#FFFFFF"
              />
              <Text style={styles.primaryButtonText}>
                Try again
              </Text>
            </Pressable>
          )}

          <Pressable
            accessibilityRole="button"
            onPress={onSignOut}
            style={({ pressed }) => [
              styles.button,
              { borderWidth: 1, borderColor },
              pressed && styles.pressed,
            ]}
          >
            <Text
              style={[styles.buttonText, { color: accent }]}
            >
              Sign out
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  content: {
    width: "100%",
    maxWidth: 360,
    alignItems: "center",
    gap: 16,
  },
  iconContainer: {
    width: 76,
    height: 76,
    borderRadius: 38,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: "600",
    textAlign: "center",
  },
  description: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    opacity: 0.7,
  },
  actions: {
    width: "100%",
    gap: 12,
    marginTop: 12,
  },
  button: {
    minHeight: 48,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
  },
  primaryButton: {
    backgroundColor: "#294638",
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
  },
  buttonText: {
    fontSize: 15,
    fontWeight: "600",
  },
  pressed: {
    opacity: 0.7,
  },
});