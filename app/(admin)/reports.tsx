import { useQuery } from "@tanstack/react-query";
import React, { useMemo, useState } from "react";
import { Alert, Text, View } from "react-native";
import {
  AbsenceOrigin,
  Card,
  CardTitle,
  EmptyState,
  ErrorState,
  GhostButton,
  Header,
  LoadingState,
  PrimaryButton,
  Screen,
  Segmented,
  StatTile,
  StatusPill,
  styles,
} from "@/components/ui";
import { useLogout } from "@/hooks/useLogout";
import { useTheme } from "@/context/ThemeContext";
import { getAttendanceData } from "@/services/attendanceService";
import { AttendanceRecord } from "@/types";
import { getTeachers, getTeachersWithStats } from "@/services/userService";
import { spacing, statusLabels } from "@/theme";
import {
  ABSENCE_KIND_LABELS,
  absenceKind,
} from "@/utils/attendanceLogic";
import { periodStart, todayISO } from "@/utils/date";
import { exportAttendanceReport } from "@/utils/exportReport";

type Period = "day" | "week" | "month";

export default function ReportsScreen() {
  const handleLogout = useLogout();
  const { colors, toggleTheme } = useTheme();
  const [period, setPeriod] = useState<Period>("day");
  const [exporting, setExporting] = useState(false);

  const teachersQuery = useQuery({
    queryKey: ["admin-teachers"],
    queryFn: getTeachers,
    refetchInterval: 60_000,
  });
  const attendanceQuery = useQuery({
    queryKey: ["admin-attendance"],
    queryFn: getAttendanceData,
    refetchInterval: 30_000,
  });

  const teachers = teachersQuery.data ?? [];
  const attendance = attendanceQuery.data ?? [];

  const scoped = useMemo(() => {
    const start = periodStart(period);
    return attendance.filter((record) => record.attendance_date >= start);
  }, [attendance, period]);

  const summaries = useMemo(
    () => getTeachersWithStats(teachers, scoped),
    [teachers, scoped]
  );

  const present = scoped.filter((record) => record.status === "present");
  const late = scoped.filter((record) => record.status === "late");
  const absent = scoped.filter((record) => record.status === "absent");
  const rate =
    scoped.length > 0
      ? Math.round(((present.length + late.length) / scoped.length) * 100)
      : 0;
  const autoAbsent = absent.filter(
    (record) => absenceKind(record) === "auto_pending"
  ).length;
  const manualAbsent = absent.filter(
    (record) => absenceKind(record) === "manual"
  ).length;
  const replacedAutoAbsent = scoped.filter(
    (record) => absenceKind(record) === "auto_replaced"
  ).length;

  const best = [...summaries].sort(
    (a, b) => b.present_count + b.late_count - (a.present_count + a.late_count)
  )[0];

  const periodLabel =
    period === "day" ? "ملخص اليوم" : period === "week" ? "ملخص الأسبوع" : "ملخص الشهر";

  function nameFor(userId: string, employeeId: string): string {
    const match = teachers.find(
      (teacher) => teacher.id === userId || teacher.employee_id === employeeId
    );
    return match ? match.full_name : employeeId || "معلمة";
  }

  async function handleExportReport() {
    setExporting(true);
    try {
      await exportAttendanceReport(
        `report-${period}-${todayISO()}.csv`,
        [
          "الاسم الكامل",
          "الرقم الوظيفي",
          "حالة اليوم",
          "مصدر التسجيل",
          "الحضور",
          "التأخر",
          "الغياب",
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
    } catch {
      Alert.alert("خطأ في التصدير", "حدث خطأ أثناء تصدير البيانات");
    } finally {
      setExporting(false);
    }
  }

  return (
    <Screen
      refreshing={attendanceQuery.isFetching}
      onRefresh={() => {
        teachersQuery.refetch();
        attendanceQuery.refetch();
      }}
    >
      <Header
        title="تقارير الحضور والغياب"
        subtitle="إحصائيات مفصلة عن حضور المعلمات"
        onToggleTheme={toggleTheme}
        onLogout={handleLogout}
      />

      <Segmented<Period>
        value={period}
        onChange={setPeriod}
        options={[
          { value: "day", label: "اليوم" },
          { value: "week", label: "أسبوع" },
          { value: "month", label: "شهر" },
        ]}
      />

      {attendanceQuery.isLoading ? <LoadingState /> : null}
      {attendanceQuery.isError ? (
        <ErrorState
          message="حدث خطأ غير متوقع"
          onRetry={() => attendanceQuery.refetch()}
        />
      ) : null}

      {scoped.length === 0 && !attendanceQuery.isLoading ? (
        <Card>
          <EmptyState
            title="لم يتم تسجيل أي حضور بعد"
            message="لم تقم أي معلمة بتسجيل الحضور حتى الآن. سيتم عرض الإحصائيات بمجرد تسجيل الحضور."
          />
        </Card>
      ) : null}

      <CardTitle>{periodLabel}</CardTitle>
      <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: spacing.sm }}>
        <StatTile icon="✅" label="حاضر" value={present.length} color={colors.present} />
        <StatTile icon="⏰" label="متأخر" value={late.length} color={colors.late} />
        <StatTile icon="🚫" label="غائب" value={absent.length} color={colors.absent} />
        <StatTile icon="📈" label="معدل الحضور" value={`${rate}%`} color={colors.primary} />
      </View>
      <View style={{ height: spacing.md }} />

      {best && best.present_count + best.late_count > 0 ? (
        <Card>
          <CardTitle>أفضل الأداء</CardTitle>
          <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: spacing.sm }}>
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 16,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: `${colors.late}18`,
              }}
            >
              <Text style={{ fontSize: 21 }}>🏅</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: "700", textAlign: "right" }}>
                {best.full_name}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 11.5, textAlign: "right", marginTop: 2 }}>
                {best.employee_id}
              </Text>
            </View>
            <Text style={{ color: colors.primary, fontWeight: "800", fontSize: 21 }}>
              {best.attendance_rate}%
            </Text>
          </View>
        </Card>
      ) : null}

      <StatusSection
        title={`الحاضرون (${present.length})`}
        subtitle={
          replacedAutoAbsent > 0
            ? `منها ${replacedAutoAbsent} استُبدل فيها الغياب التلقائي بحضور فعلي`
            : undefined
        }
        color={colors.present}
        rows={present.map((record) => ({
          id: record.id,
          name: nameFor(record.user_id, record.employee_id),
          employeeId: record.employee_id,
          record,
        }))}
      />
      <StatusSection
        title={`المتأخرون (${late.length})`}
        color={colors.late}
        rows={late.map((record) => ({
          id: record.id,
          name: nameFor(record.user_id, record.employee_id),
          employeeId: record.employee_id,
          record,
        }))}
      />
      <StatusSection
        title={`الغائبون (${absent.length})`}
        subtitle={`تلقائي: ${autoAbsent} · يدوي: ${manualAbsent}`}
        color={colors.absent}
        rows={absent.map((record) => ({
          id: record.id,
          name: nameFor(record.user_id, record.employee_id),
          employeeId: record.employee_id,
          record,
        }))}
      />

      <Card>
        <CardTitle>تصدير التقرير</CardTitle>
        <Text style={{ color: colors.textMuted, fontSize: 13, marginBottom: spacing.sm, textAlign: "right" }}>
          سيتم إنشاء تقرير مفصل بصيغة Excel من معلومات المعلمات
        </Text>
        <PrimaryButton
          label={exporting ? "جاري التصدير..." : "تصدير التقرير"}
          onPress={handleExportReport}
          disabled={exporting}
        />
      </Card>

      <GhostButton
        label="تحديث البيانات"
        onPress={() => {
          teachersQuery.refetch();
          attendanceQuery.refetch();
        }}
      />
    </Screen>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}` || "م";
}

function StatusSection({
  title,
  subtitle,
  color,
  rows,
}: {
  title: string;
  subtitle?: string;
  color: string;
  rows: { id: string; name: string; employeeId: string; record: AttendanceRecord }[];
}) {
  const { colors } = useTheme();
  return (
    <Card>
      <Text style={{ color, fontWeight: "700", marginBottom: 2, textAlign: "right" }}>
        {title}
      </Text>
      {subtitle ? (
        <Text style={{ color: colors.textMuted, fontSize: 11, marginBottom: spacing.sm, textAlign: "right" }}>
          {subtitle}
        </Text>
      ) : (
        <View style={{ height: spacing.sm }} />
      )}
      {rows.length === 0 ? (
        <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: "right" }}>
          لا توجد بيانات
        </Text>
      ) : (
        rows.map((row, index) => (
          <View
            key={row.id}
            style={{
              flexDirection: "row-reverse",
              alignItems: "center",
              gap: spacing.sm,
              paddingVertical: 8,
              borderTopWidth: index === 0 ? 0 : 1,
              borderTopColor: colors.border,
            }}
          >
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: 11,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.surfaceMuted,
              }}
            >
              <Text style={{ color: colors.textMuted, fontWeight: "700", fontSize: 11 }}>
                {initials(row.name)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: 13, textAlign: "right" }} numberOfLines={1}>
                {row.name}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 10.5, textAlign: "right", marginTop: 1 }}>
                {row.employeeId}
              </Text>
            </View>
            <View style={{ alignItems: "flex-end", gap: 4 }}>
              <StatusPill status={row.record.status} />
              <AbsenceOrigin record={row.record} />
            </View>
          </View>
        ))
      )}
    </Card>
  );
}
