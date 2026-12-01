import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import {
  Card,
  CardTitle,
  ErrorState,
  Header,
  LoadingState,
  Screen,
  StatTile,
  styles,
} from "@/components/ui";
import { PREVIEW_READ_ONLY } from "@/config/preview";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { useLogout } from "@/hooks/useLogout";
import {
  autoMarkAbsent,
  countByStatus,
  getAttendanceData,
} from "@/services/attendanceService";
import {
  DEFAULT_SCHEDULE,
  getAssemblySchedule,
} from "@/services/settingsService";
import { getTeachers, getTeachersWithStats } from "@/services/userService";
import { palette, radius, spacing, statusLabels } from "@/theme";
import {
  ABSENCE_KIND_LABELS,
  absenceKind,
  shouldAutoMarkAbsent,
} from "@/utils/attendanceLogic";
import { formatArabicDate, todayISO } from "@/utils/date";
import { exportAttendanceReport } from "@/utils/exportReport";

const QUICK_ACTIONS = [
  { icon: "👩‍🏫", label: "إدارة المعلمات", route: "/(admin)/teachers" },
  { icon: "📊", label: "عرض التقارير", route: "/(admin)/reports" },
  { icon: "🔔", label: "الإشعارات", route: "/(admin)/notifications" },
  { icon: "🗓️", label: "جدولة الطابور", route: "/(admin)/assembly-schedule" },
] as const;

export default function AdminHomeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const handleLogout = useLogout();
  const { colors, toggleTheme } = useTheme();
  const [exporting, setExporting] = useState(false);
  const autoMarked = useRef(false);

  const teachersQuery = useQuery({
    queryKey: ["admin-teachers"],
    queryFn: getTeachers,
    refetchInterval: 30_000,
  });

  const attendanceQuery = useQuery({
    queryKey: ["admin-attendance"],
    queryFn: getAttendanceData,
    refetchInterval: 30_000,
  });

  const scheduleQuery = useQuery({
    queryKey: ["assembly-schedule"],
    queryFn: getAssemblySchedule,
  });

  const markAbsent = useMutation({
    mutationFn: () =>
      autoMarkAbsent(teachersQuery.data ?? [], scheduleQuery.data ?? DEFAULT_SCHEDULE),
    onSuccess: () => {
      teachersQuery.refetch();
      attendanceQuery.refetch();
    },
    onError: (error) =>
      console.warn(
        "❌ Failed to auto-mark absent teachers:",
        error instanceof Error ? error.message : error
      ),
  });

  // Once the check-in window closes on a scheduled assembly day, the dashboard
  // records the missing teachers once.
  useEffect(() => {
    if (PREVIEW_READ_ONLY) return;
    if (autoMarked.current) return;
    if (!teachersQuery.data || !scheduleQuery.data) return;
    if (!shouldAutoMarkAbsent(scheduleQuery.data)) return;
    autoMarked.current = true;
    markAbsent.mutate();
  }, [teachersQuery.data, scheduleQuery.data, markAbsent]);

  const teachers = teachersQuery.data ?? [];
  const attendance = attendanceQuery.data ?? [];
  const today = todayISO();
  const todayRecords = attendance.filter((record) => record.attendance_date === today);
  const counts = countByStatus(todayRecords, teachers.length);
  const summaries = getTeachersWithStats(teachers, attendance);

  async function handleExportToExcel() {
    setExporting(true);
    try {
      await exportAttendanceReport(
        `attendance-${today}.csv`,
        [
          "الاسم الكامل",
          "الرقم الوظيفي",
          "حالة اليوم",
          "مصدر التسجيل",
          "أيام الحضور",
          "أيام التأخر",
          "أيام الغياب",
          "نسبة الحضور",
        ],
        summaries.map((summary) => [
          summary.full_name,
          summary.employee_id,
          summary.today
            ? statusLabels[summary.today.status] ?? summary.today.status
            : "لم تسجل بعد",
          ABSENCE_KIND_LABELS[absenceKind(summary.today)],
          summary.present_count,
          summary.late_count,
          summary.absent_count,
          `${summary.attendance_rate}%`,
        ])
      );
      Alert.alert(
        "تم بنجاح",
        "تم إنشاء التقرير اليومي بنجاح! يمكنك مشاركته أو حفظه من نافذة المشاركة."
      );
    } catch {
      Alert.alert("فشل في تصدير البيانات", "حدث خطأ أثناء تصدير البيانات");
    } finally {
      setExporting(false);
    }
  }

  const firstName = (user?.full_name ?? "").split(" ")[0] || "مديرة";

  if (teachersQuery.isLoading && attendanceQuery.isLoading) {
    return (
      <Screen>
        <LoadingState />
      </Screen>
    );
  }

  return (
    <Screen
      refreshing={teachersQuery.isFetching || attendanceQuery.isFetching}
      onRefresh={() => {
        teachersQuery.refetch();
        attendanceQuery.refetch();
      }}
    >
      <Header
        title="لوحة تحكم المديرة"
        subtitle={formatArabicDate(new Date(), {
          weekday: "long",
          day: "numeric",
          month: "long",
        })}
        onToggleTheme={toggleTheme}
        onLogout={handleLogout}
      />

      {PREVIEW_READ_ONLY ? (
        <View
          style={{
            borderWidth: 1,
            borderColor: colors.late,
            backgroundColor: colors.surfaceMuted,
            borderRadius: radius.md,
            padding: spacing.md,
          }}
        >
          <Text style={{ color: colors.text, fontWeight: "700", textAlign: "right" }}>
            🔒 وضع المعاينة — القراءة فقط
          </Text>
          <Text
            style={{
              color: colors.textMuted,
              fontSize: 12,
              lineHeight: 19,
              marginTop: 4,
              textAlign: "right",
            }}
          >
            لن يتم إنشاء أو تعديل أو حذف أي بيانات في قاعدة البيانات أثناء
            المعاينة. التطبيق المبني للجوال يعمل بشكل طبيعي.
          </Text>
        </View>
      ) : null}

      <Card
        style={{
          backgroundColor: colors.primary,
          borderColor: colors.primary,
          overflow: "hidden",
          paddingVertical: spacing.lg,
        }}
      >
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            width: 170,
            height: 170,
            borderRadius: 85,
            backgroundColor: "rgba(255,255,255,0.07)",
            top: -80,
            left: -40,
          }}
        />
        <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: "#FFFFFF", fontSize: 22, fontWeight: "800", textAlign: "right" }}>
              مرحباً {firstName} 👋
            </Text>
            <View style={{ flexDirection: "row-reverse", marginTop: spacing.sm }}>
              <View
                style={{
                  flexDirection: "row-reverse",
                  alignItems: "center",
                  gap: 6,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderRadius: 999,
                  backgroundColor: "rgba(255,255,255,0.16)",
                }}
              >
                <Text style={{ color: "#FFFFFF", fontSize: 11.5 }}>👤</Text>
                <Text style={{ color: "rgba(255,255,255,0.92)", fontSize: 11.5, fontWeight: "600" }}>
                  {user?.employee_id ?? "-"}
                </Text>
              </View>
            </View>
          </View>
          <View
            style={{
              width: 52,
              height: 52,
              borderRadius: 18,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "rgba(255,255,255,0.14)",
            }}
          >
            <Text style={{ fontSize: 24 }}>🏫</Text>
          </View>
        </View>

        <View style={{ marginTop: spacing.md }}>
          <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", marginBottom: 6 }}>
            <Text style={{ color: "rgba(255,255,255,0.8)", fontSize: 11.5 }}>نسبة حضور اليوم</Text>
            <Text style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "700" }}>{counts.rate}%</Text>
          </View>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.2)", overflow: "hidden" }}>
            <View
              style={{ height: "100%", width: `${Math.min(counts.rate, 100)}%`, borderRadius: 3, backgroundColor: "#FFFFFF" }}
            />
          </View>
        </View>
      </Card>

      {teachersQuery.isError || attendanceQuery.isError ? (
        <ErrorState
          message="فشل في جلب بيانات المستخدمين"
          onRetry={() => {
            teachersQuery.refetch();
            attendanceQuery.refetch();
          }}
        />
      ) : null}

      <CardTitle>نظرة عامة على النظام</CardTitle>
      <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: spacing.sm }}>
        <StatTile icon="👩‍🏫" label="إجمالي المعلمات" value={teachers.length} color={colors.primary} />
        <StatTile icon="✅" label="الحاضرات اليوم" value={counts.present} color={colors.present} />
        <StatTile icon="⏰" label="المتأخرات اليوم" value={counts.late} color={colors.late} />
        <StatTile
          icon="🚫"
          label="الغائبات اليوم"
          value={counts.absent}
          color={colors.absent}
          note={counts.notRecorded ? `${counts.notRecorded} لم تسجل` : undefined}
        />
      </View>
      <View style={{ height: spacing.md }} />

      <Card>
        <CardTitle>الإجراءات السريعة</CardTitle>
        <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: spacing.sm }}>
          {QUICK_ACTIONS.map((action) => {
            const tone: Record<string, string> = {
              "/(admin)/teachers": colors.primary,
              "/(admin)/reports": colors.accent,
              "/(admin)/notifications": colors.late,
              "/(admin)/assembly-schedule": palette.violet,
            };
            const color = tone[action.route] ?? colors.primary;
            return (
              <Pressable
                key={action.route}
                onPress={() => router.push(action.route)}
                style={({ pressed }) => ({
                  width: "47%",
                  padding: spacing.md,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.surface,
                  opacity: pressed ? 0.75 : 1,
                })}
              >
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 14,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: `${color}16`,
                  }}
                >
                  <Text style={{ fontSize: 20 }}>{action.icon}</Text>
                </View>
                <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", marginTop: spacing.sm, gap: 4 }}>
                  <Text style={{ color: colors.text, fontWeight: "700", fontSize: 12.5, flex: 1, textAlign: "right" }}>
                    {action.label}
                  </Text>
                  <Text style={{ color: colors.textMuted, fontSize: 15 }}>‹</Text>
                </View>
              </Pressable>
            );
          })}
          <Pressable
            onPress={handleExportToExcel}
            disabled={exporting}
            style={({ pressed }) => ({
              width: "47%",
              padding: spacing.md,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface,
              opacity: exporting ? 0.6 : pressed ? 0.75 : 1,
            })}
          >
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 14,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: `${colors.present}16`,
              }}
            >
              <Text style={{ fontSize: 20 }}>📥</Text>
            </View>
            <Text style={{ color: colors.text, fontWeight: "700", fontSize: 12.5, marginTop: spacing.sm, textAlign: "right" }}>
              {exporting ? "جاري التصدير..." : "تنزيل ملف Excel"}
            </Text>
          </Pressable>
        </View>
      </Card>

      <Card>
        <Text style={{ color: colors.text, fontWeight: "700", marginBottom: spacing.sm, textAlign: "right" }}>
          مرحباً بك في لوحة تحكم المديرة
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: 13, lineHeight: 21, textAlign: "right" }}>
          من هنا يمكنك إدارة نظام حضور المعلمات، مراجعة التقارير، وتعديل إعدادات
          النظام. استخدمي الأزرار أعلاه للوصول السريع للميزات المختلفة.
        </Text>
      </Card>

    </Screen>
  );
}
