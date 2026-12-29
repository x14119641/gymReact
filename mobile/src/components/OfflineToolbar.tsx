
import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useTheme } from "@/src/theme/ThemeProvider";

type OfflineToolbarProps = {
  onRetry: () => void;
  onSignOut: () => void;
};

export default function OfflineToolbar({
  onRetry,
  onSignOut,
}: OfflineToolbarProps) {
  const t = useTheme();

  const background = t.scheme === "dark" ? "#203B2E" : "#294638";
  const foreground = "#E1EEE5";
  const muted = "#C0D8C8";

  return (
    <View style={[styles.container, { backgroundColor: background }]}>
      <View
        style={styles.status}
        accessible
        accessibilityLabel="Offline mode. Account and profile updates are unavailable."
      >
        <Ionicons
          name="cloud-offline-outline"
          size={18}
          color={muted}
        />

        <Text style={[styles.statusLabel, { color: foreground }]}>
          Offline
        </Text>
      </View>

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retry connection"
          onPress={onRetry}
          style={({ pressed }) => [
            styles.action,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons
            name="refresh-outline"
            size={17}
            color={foreground}
          />

          <Text style={[styles.actionLabel, { color: foreground }]}>
            Retry
          </Text>
        </Pressable>

        <View
          style={[styles.divider, { backgroundColor: muted }]}
        />

        <Pressable
          accessibilityRole="button"
          onPress={onSignOut}
          style={({ pressed }) => [
            styles.action,
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.actionLabel, { color: muted }]}>
            Sign out
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: 48,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },

  status: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  statusLabel: {
    fontSize: 13,
    fontWeight: "600",
  },

  actions: {
    flexDirection: "row",
    alignItems: "center",
  },

  action: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },

  actionLabel: {
    fontSize: 13,
    fontWeight: "500",
  },

  divider: {
    width: StyleSheet.hairlineWidth,
    height: 18,
    opacity: 0.4,
  },

  pressed: {
    opacity: 0.6,
  },
});
