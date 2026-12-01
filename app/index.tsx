import { Redirect } from "expo-router";
import React from "react";
import { ActivityIndicator, View } from "react-native";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";

export default function Index() {
  const { user, loading } = useAuth();
  const { colors } = useTheme();

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.background,
        }}
      >
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  if (!user) return <Redirect href="/login" />;
  // An issued code is only a step: the account stays here until she has her
  // own password.
  if (user.must_change_password) return <Redirect href="/change-password" />;
  return user.user_type === "admin" ? (
    <Redirect href="/(admin)" />
  ) : (
    <Redirect href="/(teacher)" />
  );
}
