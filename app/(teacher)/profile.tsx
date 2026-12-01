import { useQuery } from "@tanstack/react-query";
import React from "react";
import { Image, Text, View } from "react-native";
import {
  AbsenceOrigin,
  Card,
  CardTitle,
  EmptyState,
  Header,
  LoadingState,
  Screen,
  StatTile,
  StatusPill,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLogout } from "@/hooks/useLogout";
import { useTheme } from "@/context/ThemeContext";
import { getUserAttendance } from "@/services/attendanceService";
import { radius, spacing } from "@/theme";
import { calculateAttendanceRate } from "@/utils/attendanceLogic";
import { formatArabicDate, formatTime } from "@/utils/date";

export default function ProfileScreen() {
  const { user } = useAuth();
  const handleLogout = useLogout();
  const { colors, toggleTheme } = useTheme();

  const attendanceQuery = useQuery({
    queryKey: ["teacher-attendance", user?.id],
    queryFn: () => getUserAttendance(user!),
    enabled: Boolean(user),
    refetchInterval: 60_000,
  });

  if (!user) return null;

  const records = attendanceQuery.data ?? [];
  const present = records.filter((record) => record.status === "present").length;
  const late = records.filter((record) => record.status === "late").length;
  const absent = records.filter((record) => record.status === "absent").length;
  const rate = calculateAttendanceRate(records);

  return (
    <Screen
      refreshing={attendanceQuery.isFetching}
      onRefresh={() => attendanceQuery.refetch()}
    >
      <Header
        title="الملف الشخصي"
        subtitle="معلومات المعلمة الشخصية"
        onToggleTheme={toggleTheme}
        onLogout={handleLogout}
      />

      <Card>
        <View style={{ alignItems: "center" }}>
          <View
            style={{
              padding: 4,
              borderRadius: 54,
              backgroundColor: colors.primarySoft,
              borderWidth: 2,
              borderColor: `${colors.primary}33`,
            }}
          >
            <Image
              source={require("../../assets/images/teacher-avatar.jpg")}
              style={{
                width: 96,
                height: 96,
                borderRadius: 48,
                backgroundColor: colors.surfaceMuted,
              }}
              resizeMode="cover"
            />
          </View>
          <Text style={{ color: colors.text, fontSize: 18, fontWeight: "800", marginTop: spacing.sm, textAlign: "center" }}>
            {user.full_name}
          </Text>
          <View
            style={{
              marginTop: 6,
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderRadius: 999,
              backgroundColor: colors.primarySoft,
            }}
          >
            <Text style={{ color: colors.primary, fontSize: 11, fontWeight: "700" }}>
              معلمة
            </Text>
          </View>
        </View>

        <View
          style={{
            marginTop: spacing.md,
            padding: spacing.md,
            borderRadius: radius.sm,
            backgroundColor: colors.surfaceMuted,
          }}
        >
          <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: "right" }}>
            الرقم الوظيفي: {user.employee_id}
          </Text>
          <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: "right", marginTop: 4 }}>
            نوع المستخدم: معلمة
          </Text>
        </View>
      </Card>

      <Card>
        <CardTitle>إحصائيات الحضور</CardTitle>
        {attendanceQuery.isLoading ? (
          <LoadingState />
        ) : (
          <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: spacing.sm }}>
            <StatTile icon="✅" label="حاضر" value={present} color={colors.present} />
            <StatTile icon="⏰" label="متأخر" value={late} color={colors.late} />
            <StatTile icon="🚫" label="غائب" value={absent} color={colors.absent} />
            <StatTile icon="📈" label="معدل الحضور" value={`${rate}%`} color={colors.primary} />
          </View>
        )}
      </Card>

      <Card>
        <CardTitle>سجل الحضور والغياب</CardTitle>
        {attendanceQuery.isLoading ? (
          <LoadingState />
        ) : records.length === 0 ? (
          <EmptyState title="لا توجد سجلات حضور بعد" />
        ) : (
          records.slice(0, 20).map((record) => (
            <View
              key={record.id}
              style={{
                flexDirection: "row-reverse",
                justifyContent: "space-between",
                alignItems: "center",
                paddingVertical: spacing.sm,
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, textAlign: "right", fontSize: 13 }}>
                  {formatArabicDate(record.attendance_date, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })}
                </Text>
                <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 6, marginTop: 3 }}>
                  <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                    {record.check_in_time ? formatTime(record.check_in_time) : "لم يتم تسجيل وقت"}
                  </Text>
                  <AbsenceOrigin record={record} />
                </View>
              </View>
              <StatusPill status={record.status} />
            </View>
          ))
        )}
      </Card>
    </Screen>
  );
}
