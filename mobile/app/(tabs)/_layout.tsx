import { Tabs } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useTheme } from "@/src/theme/ThemeProvider";

export default function RootTabs() {
  const t = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,

        tabBarStyle: {
          backgroundColor: t.colors.surface,
          borderTopColor: t.colors.border,
        },

        tabBarActiveTintColor: t.colors.primary,
        tabBarInactiveTintColor: t.colors.textMuted,
      }}
    >
      {/* Home */}
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",

          tabBarIcon: ({ focused }) => (
            <Ionicons
              name={focused ? "home" : "home-outline"}
              color={focused ? t.colors.primary : t.colors.textMuted}
              size={24}
            />
          ),
        }}
      />

      {/* Workout */}
      <Tabs.Screen
        name="workout"
        options={{
          title: "Workout",

          tabBarIcon: ({ focused }) => (
            <Ionicons
              name={focused ? "barbell" : "barbell-outline"}
              color={focused ? t.colors.primary : t.colors.textMuted}
              size={24}
            />
          ),
        }}
      />

      {/* Progress */}
      <Tabs.Screen
        name="progress/index"
        options={{
          title: "Progress",

          tabBarIcon: ({ focused }) => (
            <Ionicons
              name={focused ? "stats-chart" : "stats-chart-outline"}
              color={focused ? t.colors.primary : t.colors.textMuted}
              size={24}
            />
          ),
        }}
      />

      {/* Profile */}
      <Tabs.Screen
        name="profile/index"
        options={{
          title: "Profile",

          tabBarIcon: ({ focused }) => (
            <Ionicons
              name={focused ? "person" : "person-outline"}
              color={focused ? t.colors.primary : t.colors.textMuted}
              size={24}
            />
          ),
        }}
      />
    </Tabs>
  );
}
