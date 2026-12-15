import { useQuery } from "@tanstack/react-query";
import React, { useMemo, useState } from "react";
import { Alert, Modal, Pressable, Text, View } from "react-native";
import {
  AbsenceOrigin,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Header,
  LoadingState,
  PrimaryButton,
  Screen,
  SearchField,
  Segmented,
  StatusPill,
} from "@/components/ui";
import { useLogout } from "@/hooks/useLogout";
import { useConfirm, useNotice } from "@/components/ConfirmDialog";
import { useTheme } from "@/context/ThemeContext";
import {
  clearManualAbsence,
  getAttendanceData,
  recordManualAbsence,
  recordManualAttendance,
} from "@/services/attendanceService";
import { deleteTeacher, getTeachers, getTeachersWithStats, addTeacher } from "@/services/userService";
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
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmployeeId, setNewEmployeeId] = useState("");
  const [savingAdd, setSavingAdd] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [markingAttendanceId, setMarkingAttendanceId] = useState<string | null>(null);
  const confirm = useConfirm();
  const notice = useNotice();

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

  async function handleAddTeacher() {
    setSavingAdd(true);
    try {
      await addTeacher(newName, newEmployeeId);
      setNewName("");
      setNewEmployeeId("");
      setAddOpen(false);
      await teachersQuery.refetch();
      void notice({ title: "تم الحفظ", message: "تمت إضافة المعلمة" });
    } catch (error) {
      void notice({
        title: "تعذر الإضافة",
        message: error instanceof Error ? error.message : "حدث خطأ غير متوقع",
      });
    } finally {
      setSavingAdd(false);
    }
  }

  async function handleDeleteTeacher(summary: TeacherSummary) {
    const accepted = await confirm({
      title: "حذف المعلمة",
      message: `سيُحذف ملف ${summary.full_name} نهائياً. هل تريدين المتابعة؟`,
      confirmLabel: "حذف",
      cancelLabel: "إلغاء",
      destructive: true,
    });
    if (!accepted) return;
    setDeletingId(summary.id);
    try {
      await deleteTeacher(summary.id);
      await teachersQuery.refetch();
      void notice({ title: "تم الحذف", message: "تم حذف المعلمة" });
    } catch (error) {
      void notice({
        title: "تعذر الحذف",
        message: error instanceof Error ? error.message : "حدث خطأ غير متوقع",
      });
    } finally {
      setDeletingId(null);
    }
  }

  async function handleManualAttendance(summary: TeacherSummary) {
    setMarkingAttendanceId(summary.id);
    try {
      await recordManualAttendance(summary, todayISO());
      await attendanceQuery.refetch();
      Alert.alert("تم الحفظ", `تم تسجيل حضور ${summary.full_name} يدوياً`);
    } catch (error) {
      Alert.alert(
        "تعذر تسجيل الحضور",
        error instanceof Error ? error.message : "حدث خطأ غير متوقع"
      );
    } finally {
      setMarkingAttendanceId(null);
    }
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

      <Pressable
        onPress={() => setAddOpen(true)}
        style={({ pressed }) => ({
          marginBottom: spacing.md,
          flexDirection: "row-reverse",
          justifyContent: "center",
          alignItems: "center",
          gap: 6,
          paddingVertical: 11,
          borderRadius: radius.sm,
          backgroundColor: colors.primary,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        <Text style={{ color: colors.textInverse, fontWeight: "700", fontSize: 13 }}>
          + إضافة معلمة
        </Text>
      </Pressable>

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
            onPress={() => handleManualAttendance(summary)}
            disabled={
              markingAttendanceId === summary.id ||
              absenceKind(summary.today) === "checked_in" ||
              absenceKind(summary.today) === "auto_replaced"
            }
            style={({ pressed }) => ({
              marginTop: spacing.sm,
              flexDirection: "row-reverse",
              justifyContent: "center",
              alignItems: "center",
              gap: 6,
              paddingVertical: 9,
              borderRadius: radius.sm,
              borderWidth: 1,
              borderColor: `${colors.present}33`,
              backgroundColor: `${colors.present}08`,
              opacity:
                markingAttendanceId === summary.id ||
                absenceKind(summary.today) === "checked_in" ||
                absenceKind(summary.today) === "auto_replaced"
                  ? 0.5
                  : pressed
                    ? 0.7
                    : 1,
            })}
          >
            <Text style={{ fontSize: 13 }}>✅</Text>
            <Text style={{ color: colors.present, fontWeight: "700", fontSize: 12 }}>
              {markingAttendanceId === summary.id
                ? "جاري التسجيل..."
                : absenceKind(summary.today) === "checked_in" ||
                  absenceKind(summary.today) === "auto_replaced"
                ? "تم تسجيل الحضور"
                : "تسجيل حضور يدوي"}
            </Text>
          </Pressable>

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
            onPress={() => handleDeleteTeacher(summary)}
            disabled={deletingId === summary.id}
            style={({ pressed }) => ({
              marginTop: spacing.xs,
              flexDirection: "row-reverse",
              justifyContent: "center",
              alignItems: "center",
              gap: 6,
              paddingVertical: 8,
              borderRadius: radius.sm,
              borderWidth: 1,
              borderColor: `${colors.danger}33`,
              backgroundColor: `${colors.danger}08`,
              opacity: pressed || deletingId === summary.id ? 0.5 : 1,
            })}
          >
            <Text style={{ fontSize: 13 }}>🗑️</Text>
            <Text style={{ color: colors.danger, fontWeight: "700", fontSize: 12 }}>
              {deletingId === summary.id ? "جاري الحذف..." : "حذف المعلمة"}
            </Text>
          </Pressable>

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
        visible={addOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAddOpen(false)}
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
              إضافة معلمة
            </Text>

            <Field
              label="الاسم الكامل"
              placeholder="مثال: فاطمة علي"
              value={newName}
              onChangeText={setNewName}
              autoCapitalize="words"
            />
            <Field
              label="الرقم الوظيفي"
              placeholder="مثال: 16179361"
              value={newEmployeeId}
              onChangeText={setNewEmployeeId}
              autoCapitalize="none"
              autoCorrect={false}
            />

            <View style={{ flexDirection: "row-reverse", gap: spacing.sm, marginTop: spacing.md }}>
              <Pressable
                onPress={() => setAddOpen(false)}
                disabled={savingAdd}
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
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  label={savingAdd ? "جاري الحفظ..." : "إضافة"}
                  onPress={handleAddTeacher}
                  loading={savingAdd}
                  disabled={savingAdd}
                />
              </View>
            </View>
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
