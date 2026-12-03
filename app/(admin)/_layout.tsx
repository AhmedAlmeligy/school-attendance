import { Redirect, Tabs } from "expo-router";
import React from "react";
import { Text } from "react-native";
import { AdminDrawerProvider } from "@/components/AdminDrawer";
import { PagerPage, SwipePager } from "@/components/SwipePager";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";

const ADMIN_PAGES: PagerPage[] = [
  { route: "/(admin)/teachers", path: "/teachers" },
  { route: "/(admin)/reports", path: "/reports" },
  { route: "/(admin)", path: "/" },
  { route: "/(admin)/notifications", path: "/notifications" },
  { route: "/(admin)/assembly-schedule", path: "/assembly-schedule" },
];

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
          <Tabs.Screen
            name="teachers"
            options={{
              title: "المعلمات",
              tabBarIcon: ({ focused }) => <TabIcon icon="👩‍🏫" focused={focused} />,
            }}
          />
          <Tabs.Screen
            name="reports"
            options={{
              title: "التقارير",
              tabBarIcon: ({ focused }) => <TabIcon icon="📊" focused={focused} />,
            }}
          />
          <Tabs.Screen
            name="index"
            options={{
              title: "الرئيسية",
              tabBarIcon: ({ focused }) => <TabIcon icon="🏠" focused={focused} />,
            }}
          />
          <Tabs.Screen
            name="notifications"
            options={{
              title: "الإشعارات",
              tabBarIcon: ({ focused }) => <TabIcon icon="🔔" focused={focused} />,
            }}
          />
          <Tabs.Screen
            name="assembly-schedule"
            options={{
              title: "الطابور",
              tabBarIcon: ({ focused }) => <TabIcon icon="🗓️" focused={focused} />,
            }}
          />
        </Tabs>
      </SwipePager>
    </AdminDrawerProvider>
  );
}
