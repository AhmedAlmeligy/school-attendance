import { Redirect, Tabs } from "expo-router";
import React from "react";
import { Platform, Text } from "react-native";
import { AdminDrawerProvider } from "@/components/AdminDrawer";
import { PagerPage, SwipePager } from "@/components/SwipePager";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";

/**
 * Footer tabs in the order they should appear from left to right on the APK:
 * reports and teachers next to the home tab on its left, notifications and the
 * assembly queue on its right.
 */
const ADMIN_TABS = [
  {
    name: "teachers",
    title: "المعلمات",
    icon: "👩‍🏫",
    route: "/(admin)/teachers",
    path: "/teachers",
  },
  {
    name: "reports",
    title: "التقارير",
    icon: "📊",
    route: "/(admin)/reports",
    path: "/reports",
  },
  { name: "index", title: "الرئيسية", icon: "🏠", route: "/(admin)", path: "/" },
  {
    name: "notifications",
    title: "الإشعارات",
    icon: "🔔",
    route: "/(admin)/notifications",
    path: "/notifications",
  },
  {
    name: "assembly-schedule",
    title: "الطابور",
    icon: "🗓️",
    route: "/(admin)/assembly-schedule",
    path: "/assembly-schedule",
  },
] as const;

// The pager walks its pages in on-screen order, so it is listed left → right.
// The web build keeps the order it had before this change.
const ADMIN_PAGES_LEFT_TO_RIGHT =
  Platform.OS === "web" ? [...ADMIN_TABS].reverse() : ADMIN_TABS;

const ADMIN_PAGES: PagerPage[] = ADMIN_PAGES_LEFT_TO_RIGHT.map(({ route, path }) => ({
  route,
  path,
}));

// Both the APK (I18nManager.forceRTL) and the web shell (dir="rtl") mirror
// flex rows, so the screen declared first is drawn on the right.
const ADMIN_TAB_SCREENS = [...ADMIN_PAGES_LEFT_TO_RIGHT].reverse();

function TabIcon({ icon, focused }: { icon: string; focused: boolean }) {
  return <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.55 }}>{icon}</Text>;
}

export default function AdminLayout() {
  const { user, loading } = useAuth();
  const { colors } = useTheme();

  if (!loading && !user) return <Redirect href="/login" />;
  if (!loading && user && user.user_type !== "admin") return <Redirect href="/(teacher)" />;

  return (
    <AdminDrawerProvider>
      <SwipePager pages={ADMIN_PAGES} edgeReserved={48}>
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
          {ADMIN_TAB_SCREENS.map((tab) => (
            <Tabs.Screen
              key={tab.name}
              name={tab.name}
              options={{
                title: tab.title,
                tabBarIcon: ({ focused }) => (
                  <TabIcon icon={tab.icon} focused={focused} />
                ),
              }}
            />
          ))}
        </Tabs>
      </SwipePager>
    </AdminDrawerProvider>
  );
}
