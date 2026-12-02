import { useQuery } from "@tanstack/react-query";
import React, { useMemo, useState } from "react";
import { Alert, Modal, Pressable, Text, View } from "react-native";
import {
  AbsenceOrigin,
  Card,
  EmptyState,
  ErrorState,
  Header,
  LoadingState,
  Screen,
  SearchField,
  Segmented,
  StatusPill,
} from "@/components/ui";
import { useLogout } from "@/hooks/useLogout";
import { useTheme } from "@/context/ThemeContext";
import {
  clearManualAbsence,
  getAttendanceData,
  recordManualAbsence,
} from "@/services/attendanceService";
import { getTeachers, getTeachersWithStats } from "@/services/userService";
import { generateLoginCode, LoginCodeResult } from "@/services/authService";
import { radius, spacing } from "@/theme";
import { TeacherSummary } from "@/types";
import {
  absenceKind,
  recordForDate,
} from "@/utils/attendanceLogic";
import { formatArabicDate, periodStart, todayISO } from "@/utils/date";

type Period = "day" | "week" | "month";

export default function TeachersScreen() {
  const handleLogout = useLogout();
  const { colors, toggleTheme } = useTheme();
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState<Period>("day");
  const [absenceTarget, setAbsenceTarget] = useState<TeacherSummary | null>(null);
  const [absenceDate, setAbsenceDate] = useState(todayISO());
  const [savingAbsence, setSavingAbsence] = useState(false);
  const [issuingFor, setIssuingFor] = useState<string | null>(null);
  const [issuedCode, setIssuedCode] = useState<LoginCodeResult | null>(null);

  const absenceDates = useMemo(
    () =>
      Array.from({ length: 7 }, (_, offset) => {
        const day = new Date();
        day.setDate(day.getDate() - offset);
        return todayISO(day);
      }),
    []
  );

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

  const teachers = teachersQuery.data ?? [];
  const attendance = attendanceQuery.data ?? [];

  const summaries = useMemo(() => {
    const start = periodStart(period);
    const scoped = attendance.filter((record) => record.attendance_date >= start);
    return getTeachersWithStats(teachers, scoped);
  }, [teachers, attendance, period]);

  const filtered = summaries.filter((summary) => {
    const term = search.trim();
    if (!term) return true;
    return (
      summary.full_name.includes(term) || summary.employee_id.includes(term)
    );
  });

  async function issueLoginCode(teacher: TeacherSummary) {
    setIssuingFor(teacher.employee_id);
    try {
      const result = await generateLoginCode(teacher.employee_id);
      setIssuedCode(result);
      await teachersQuery.refetch();
    } catch (error) {
      Alert.alert(
        "تعذر إصدار رمز الدخول",
        error instanceof Error ? error.message : "حدث خطأ غير متوقع"
      );
    } finally {
      setIssuingFor(null);
    }
  }

  async function confirmManualAbsence() {
    if (!absenceTarget) return;
    setSavingAbsence(true);
    try {
      await recordManualAbsence(absenceTarget, absenceDate);
      setAbsenceTarget(null);
      await attendanceQuery.refetch();
      Alert.alert("تم الحفظ", "تم تسجيل الغياب يدوياً");
    } catch (error) {
      Alert.alert(
        "تعذر تسجيل الغياب",
        error instanceof Error ? error.message : "حدث خطأ غير متوقع"
      );
    } finally {
      setSavingAbsence(false);
    }
  }

  const selectedRecord = absenceTarget
    ? recordForDate(attendance, absenceTarget, absenceDate)
    : undefined;
  const selectedKind = absenceKind(selectedRecord);

  function hasManualAbsence(date: string, teacher: TeacherSummary): boolean {
    return attendance.some(
      (record) =>
        (record.user_id === teacher.id ||
          record.employee_id === teacher.employee_id) &&
        record.attendance_date === date &&
        absenceKind(record) === "manual"
    );
  }

  async function clearAbsence() {
    if (!absenceTarget) return;
    setSavingAbsence(true);
    try {
      await clearManualAbsence(absenceTarget, absenceDate);
      setAbsenceTarget(null);
      await attendanceQuery.refetch();
      Alert.alert(
        "تم الإلغاء",
        "تم حذف الغياب اليدوي، وأصبح هذا اليوم بدون سجل"
      );
    } catch (error) {
      Alert.alert(
        "تعذر إلغاء الغياب",
        error instanceof Error ? error.message : "حدث خطأ غير متوقع"
      );
    } finally {
      setSavingAbsence(false);
    }
  }

  function confirmClearAbsence() {
    if (!absenceTarget) return;
    Alert.alert(
      "إلغاء الغياب اليدوي",
      `سيُحذف سجل غياب ${absenceTarget.full_name} لهذا اليوم نهائياً. هل تريدين المتابعة؟`,
      [
        { text: "إلغاء", style: "cancel" },
        { text: "حذف الغياب", style: "destructive", onPress: clearAbsence },
      ]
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
        title="إدارة المعلمات"
        subtitle={`${filtered.length} من ${teachers.length} معلمة`}
        onToggleTheme={toggleTheme}
        onLogout={handleLogout}
      />

      <SearchField
        value={search}
        onChangeText={setSearch}
        placeholder="ابحثي بالاسم أو الرقم الوظيفي"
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

      {teachersQuery.isLoading ? <LoadingState label="جاري تحميل بيانات المعلمات..." /> : null}

      {teachersQuery.isError ? (
        <ErrorState
          message="خطأ في جلب بيانات المستخدمين"
          onRetry={() => teachersQuery.refetch()}
        />
      ) : null}

      {!teachersQuery.isLoading && filtered.length === 0 ? (
        <EmptyState
          title={teachers.length === 0 ? "لا توجد معلمات مسجلة" : "لم يتم العثور على معلمات"}
          message={
            teachers.length === 0
              ? "سيتم إضافة المعلمات قريباً"
              : "جربي البحث بكلمات مختلفة"
          }
        />
      ) : null}

      {filtered.map((summary) => (
        <Card key={summary.id}>
          <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: spacing.sm }}>
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: 14,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.primarySoft,
              }}
            >
              <Text style={{ color: colors.primary, fontWeight: "800", fontSize: 14 }}>
                {initials(summary.full_name)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{ color: colors.text, fontWeight: "700", fontSize: 14.5, textAlign: "right" }}
                numberOfLines={1}
              >
                {summary.full_name}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 11.5, textAlign: "right", marginTop: 2 }}>
                {summary.employee_id}
              </Text>
            </View>
            <View style={{ alignItems: "flex-end", gap: 5 }}>
              {summary.today ? (
                <StatusPill status={summary.today.status} />
              ) : (
                <Text style={{ color: colors.textMuted, fontSize: 11.5 }}>لم تسجل بعد</Text>
              )}
              <AbsenceOrigin record={summary.today} />
            </View>
          </View>

          <View
            style={{
              flexDirection: "row-reverse",
              gap: spacing.sm,
              marginTop: spacing.sm,
              flexWrap: "wrap",
            }}
          >
            <CountChip label="حاضر" value={summary.present_count} color={colors.present} />
            <CountChip label="متأخر" value={summary.late_count} color={colors.late} />
            <CountChip label="غائب" value={summary.absent_count} color={colors.absent} />
            <CountChip label="نسبة الحضور" value={`${summary.attendance_rate}%`} color={colors.primary} />
          </View>

          <Pressable
            onPress={() => {
              setAbsenceDate(todayISO());
              setAbsenceTarget(summary);
            }}
            style={({ pressed }) => ({
              marginTop: spacing.sm,
              flexDirection: "row-reverse",
              justifyContent: "center",
              alignItems: "center",
              gap: 6,
              paddingVertical: 9,
              borderRadius: radius.sm,
              borderWidth: 1,
              borderColor: `${colors.danger}33`,
              backgroundColor: `${colors.danger}08`,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text style={{ fontSize: 13 }}>🗓️</Text>
            <Text style={{ color: colors.danger, fontWeight: "700", fontSize: 12 }}>
              {absenceKind(summary.today) === "manual"
                ? "مراجعة الغياب اليدوي"
                : "تسجيل غياب يدوي"}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => issueLoginCode(summary)}
            disabled={issuingFor === summary.employee_id}
            style={({ pressed }) => ({
              marginTop: spacing.xs,
              flexDirection: "row-reverse",
              justifyContent: "center",
              alignItems: "center",
              gap: 6,
              paddingVertical: 9,
              borderRadius: radius.sm,
              borderWidth: 1,
              borderColor: `${colors.primary}33`,
              backgroundColor: `${colors.primary}08`,
              opacity: pressed || issuingFor === summary.employee_id ? 0.6 : 1,
            })}
          >
            <Text style={{ fontSize: 13 }}>🔑</Text>
            <Text style={{ color: colors.primary, fontWeight: "700", fontSize: 12 }}>
              {issuingFor === summary.employee_id
                ? "جاري إصدار الرمز..."
                : "رمز دخول أو إعادة تعيين كلمة المرور"}
            </Text>
          </Pressable>

          {summary.must_change_password ? (
            <Text
              style={{
                color: colors.late,
                fontSize: 11,
                textAlign: "right",
                marginTop: 6,
                lineHeight: 17,
              }}
            >
              رمز دخول صادر ولم يُستخدم بعد
              {summary.login_code_expires_at
                ? ` — صالح حتى ${formatArabicDate(
                    summary.login_code_expires_at.slice(0, 10),
                    { day: "numeric", month: "long" }
                  )}`
                : ""}
            </Text>
          ) : null}
        </Card>
      ))}

      <Modal
        visible={absenceTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setAbsenceTarget(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.45)",
            justifyContent: "center",
            padding: spacing.lg,
          }}
        >
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: radius.lg,
              padding: spacing.lg,
            }}
          >
            <Text style={{ color: colors.text, fontSize: 18, fontWeight: "700", textAlign: "right" }}>
              تسجيل غياب يدوي
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: 13, marginTop: 2, textAlign: "right" }}>
              {absenceTarget?.full_name} · {absenceTarget?.employee_id}
            </Text>

            <Text style={{ color: colors.text, fontWeight: "600", marginTop: spacing.md, marginBottom: spacing.sm, textAlign: "right" }}>
              اليوم
            </Text>
            <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: spacing.sm }}>
              {absenceDates.map((date) => {
                const active = date === absenceDate;
                return (
                  <Pressable
                    key={date}
                    onPress={() => setAbsenceDate(date)}
                    style={{
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.sm,
                      borderRadius: radius.sm,
                      borderWidth: 1,
                      borderColor: active ? colors.primary : colors.border,
                      backgroundColor: active ? colors.primary : colors.surfaceMuted,
                    }}
                  >
                    <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 4 }}>
                      <Text
                        style={{
                          color: active ? colors.textInverse : colors.text,
                          fontSize: 12,
                          fontWeight: "600",
                        }}
                      >
                        {formatArabicDate(date, {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                        })}
                      </Text>
                      {absenceTarget && hasManualAbsence(date, absenceTarget) ? (
                        <View
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: 3,
                            backgroundColor: active
                              ? colors.textInverse
                              : colors.danger,
                          }}
                        />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>

            <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: spacing.sm, textAlign: "right" }}>
              {selectedKind === "manual"
                ? "يوجد غياب يدوي مسجل لهذا اليوم. حذفه يعيد اليوم إلى «بدون سجل»، وتستطيع المعلمة تسجيل الحضور إن كانت فترة التسجيل مفتوحة."
                : selectedKind === "checked_in" ||
                  selectedKind === "auto_replaced"
                ? "يوجد حضور مسجل لهذا اليوم، ولا يمكن تسجيل غياب عليه."
                : "يُسجَّل الغياب باسم الإدارة، ولا يمكن للمعلمة استبداله بتسجيل حضور."}
            </Text>

            <View style={{ flexDirection: "row-reverse", gap: spacing.sm, marginTop: spacing.md }}>
              <Pressable
                onPress={() => setAbsenceTarget(null)}
                disabled={savingAbsence}
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderRadius: radius.sm,
                  borderWidth: 1,
                  borderColor: colors.border,
                  alignItems: "center",
                }}
              >
                <Text style={{ color: colors.textMuted, fontWeight: "600" }}>إلغاء</Text>
              </Pressable>
              <Pressable
                onPress={
                  selectedKind === "manual"
                    ? confirmClearAbsence
                    : confirmManualAbsence
                }
                disabled={
                  savingAbsence ||
                  selectedKind === "checked_in" ||
                  selectedKind === "auto_replaced"
                }
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderRadius: radius.sm,
                  backgroundColor: colors.danger,
                  alignItems: "center",
                  opacity:
                    savingAbsence ||
                    selectedKind === "checked_in" ||
                    selectedKind === "auto_replaced"
                      ? 0.5
                      : 1,
                }}
              >
                <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>
                  {savingAbsence
                    ? "جاري الحفظ..."
                    : selectedKind === "manual"
                    ? "إلغاء الغياب"
                    : "تأكيد الغياب"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={issuedCode !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setIssuedCode(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.45)",
            justifyContent: "center",
            padding: spacing.lg,
          }}
        >
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: radius.lg,
              padding: spacing.lg,
            }}
          >
            <Text style={{ color: colors.text, fontSize: 18, fontWeight: "700", textAlign: "right" }}>
              رمز دخول لمرة واحدة
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: 13, marginTop: 2, textAlign: "right" }}>
              الرقم الوظيفي: {issuedCode?.employeeId}
            </Text>
            {issuedCode?.reset ? (
              <Text
                style={{
                  color: colors.late,
                  fontSize: 11.5,
                  marginTop: 4,
                  textAlign: "right",
                  lineHeight: 18,
                }}
              >
                كان للحساب كلمة مرور سابقة، ولم تعد تفتحه. صار الرمز أدناه هو مفتاح
                الدخول الجديد.
              </Text>
            ) : null}

            <View
              style={{
                marginTop: spacing.md,
                paddingVertical: spacing.md,
                borderRadius: radius.md,
                backgroundColor: colors.primarySoft,
                alignItems: "center",
              }}
            >
              <Text
                style={{
                  color: colors.primary,
                  fontSize: 26,
                  fontWeight: "800",
                  letterSpacing: 6,
                }}
              >
                {issuedCode?.code}
              </Text>
            </View>

            <Text
              style={{
                color: colors.text,
                fontSize: 12.5,
                marginTop: spacing.sm,
                textAlign: "right",
                lineHeight: 19,
              }}
            >
              سلّمي هذا الرمز للمعلمة بنفسك. تكتبه في خانة كلمة المرور مرة واحدة، ثم
              تُطلب منها كلمة مرور خاصة بها.
            </Text>
            <Text
              style={{
                color: colors.textMuted,
                fontSize: 11.5,
                marginTop: 4,
                textAlign: "right",
                lineHeight: 18,
              }}
            >
              {issuedCode
                ? `صالح حتى ${formatArabicDate(issuedCode.expiresAt.slice(0, 10), {
                    day: "numeric",
                    month: "long",
                  })} — اكتبيه الآن، فلن يظهر مرة أخرى.`
                : ""}
            </Text>

            <Pressable
              onPress={() => setIssuedCode(null)}
              style={{
                marginTop: spacing.md,
                paddingVertical: 12,
                borderRadius: radius.sm,
                backgroundColor: colors.primary,
                alignItems: "center",
              }}
            >
              <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>تم</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}` || "م";
}

function CountChip({
  label,
  value,
  color,
}: {
  label: string;
  value: number | string;
  color: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row-reverse",
        alignItems: "center",
        gap: 4,
        paddingHorizontal: spacing.sm,
        paddingVertical: 4,
        borderRadius: radius.sm,
        backgroundColor: `${color}14`,
      }}
    >
      <Text style={{ color, fontSize: 12, fontWeight: "700" }}>{value}</Text>
      <Text style={{ color: colors.textMuted, fontSize: 11 }}>{label}</Text>
    </View>
  );
}
