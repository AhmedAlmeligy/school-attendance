import { Redirect, Tabs } from "expo-router";
import React from "react";
import { Text } from "react-native";
import { PagerPage, SwipePager } from "@/components/SwipePager";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";

// On-screen order, left → right: the profile tab is drawn left of the home
// tab in the mirrored RTL layout.
const TEACHER_PAGES: PagerPage[] = [
  { route: "/(teacher)/profile", path: "/profile" },
  { route: "/(teacher)", path: "/" },
];

function TabIcon({ icon, focused }: { icon: string; focused: boolean }) {
  return <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.55 }}>{icon}</Text>;
}

export default function TeacherLayout() {
  const { user, loading } = useAuth();
  const { colors } = useTheme();

  if (!loading && !user) return <Redirect href="/login" />;
  if (!loading && user && user.user_type !== "teacher") return <Redirect href="/(admin)" />;

  return (
    <SwipePager pages={TEACHER_PAGES}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarStyle: {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            borderTopWidth: 1,
            height: 68,
            paddingBottom: 10,
            paddingTop: 8,
          },
          tabBarLabelStyle: { fontSize: 11, fontWeight: "700" },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "الرئيسية",
            tabBarIcon: ({ focused }) => <TabIcon icon="🏫" focused={focused} />,
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: "الملف الشخصي",
            tabBarIcon: ({ focused }) => <TabIcon icon="👤" focused={focused} />,
          }}
        />
      </Tabs>
    </SwipePager>
  );
}
