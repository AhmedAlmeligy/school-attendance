import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import {
  Card,
  CardTitle,
  Header,
  LoadingState,
  PrimaryButton,
  Screen,
} from "@/components/ui";
import { useLogout } from "@/hooks/useLogout";
import { useConfirm, useNotice } from "@/components/ConfirmDialog";
import { useTheme } from "@/context/ThemeContext";
import { sendNotificationToTeachers } from "@/services/notificationService";
import {
  DEFAULT_SCHEDULE,
  getAssemblySchedule,
  saveAssemblySchedule,
} from "@/services/settingsService";
import { getTeachers } from "@/services/userService";
import { ARABIC_DAYS, ARABIC_WEEKDAYS } from "@/utils/date";
import { radius, spacing } from "@/theme";

const TIME_OPTIONS = ["07:00", "07:15", "07:30", "08:00", "08:30"];
const DAY_KEYS = ["sunday", "monday", "tuesday", "wednesday", "thursday"];

export default function AssemblyScheduleScreen() {
  const handleLogout = useLogout();
  const notice = useNotice();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const { colors, toggleTheme } = useTheme();
  const [assemblyTime, setAssemblyTime] = useState(DEFAULT_SCHEDULE.assemblyTime);
  const [assemblyDays, setAssemblyDays] = useState(DEFAULT_SCHEDULE.assemblyDays);

  const scheduleQuery = useQuery({
    queryKey: ["assembly-schedule"],
    queryFn: getAssemblySchedule,
  });
  const teachersQuery = useQuery({
    queryKey: ["admin-teachers"],
    queryFn: getTeachers,
  });

  useEffect(() => {
    if (!scheduleQuery.data) return;
    setAssemblyTime(scheduleQuery.data.assemblyTime);
    setAssemblyDays(scheduleQuery.data.assemblyDays);
  }, [scheduleQuery.data]);

  const teachers = teachersQuery.data ?? [];
  // A reminder must announce the schedule that is actually stored, not a time
  // the admin is still choosing.
  const savedTime = scheduleQuery.data?.assemblyTime ?? DEFAULT_SCHEDULE.assemblyTime;

  const saveSchedule = useMutation({
    mutationFn: () => saveAssemblySchedule({ assemblyTime, assemblyDays }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["assembly-schedule"] });
      void notice({ title: "تم الحفظ", message: "تم حفظ جدولة الطابور بنجاح!" });
    },
    onError: (error) =>
      void notice({
        title: "خطأ",
        message:
          error instanceof Error ? error.message : "حدث خطأ أثناء حفظ الجدولة",
      }),
  });

  const sendReminder = useMutation({
    mutationFn: (time: string) =>
      sendNotificationToTeachers(teachers, {
        title: "تذكير الطابور",
        message: `موعد الطابور الصباحي هو الساعة ${time}. يرجى الحضور في الوقت المحدد! 🌟`,
        type: "assembly_reminder",
      }),
    onSuccess: (count) =>
      void notice({
        title: "تم الإرسال",
        message: `تم إرسال التذكير إلى ${count} معلمة 🎉`,
      }),
    onError: (error) =>
      void notice({
        title: "تعذر إرسال التذكير",
        message:
          error instanceof Error ? error.message : "حدث خطأ أثناء إرسال التذكير",
      }),
  });

  async function sendReminderToAll() {
    if (teachers.length === 0) {
      void notice({
        title: "لا توجد معلمات",
        message: "تعذر تحميل قائمة المعلمات، لم يتم إرسال أي إشعار.",
      });
      return;
    }
    const confirmed = await confirm({
      title: "إرسال تذكير للمعلمات؟",
      message: `سيصل إشعار إلى ${teachers.length} معلمة بموعد الطابور ${savedTime}.`,
      confirmLabel: "إرسال",
    });
    if (confirmed) sendReminder.mutate(savedTime);
  }

  function toggleDay(day: string) {
    setAssemblyDays((current) => ({ ...current, [day]: !current[day] }));
  }

  if (scheduleQuery.isLoading) {
    return (
      <Screen>
        <LoadingState label="جاري تحميل الجدولة..." />
      </Screen>
    );
  }

  return (
    <Screen>
      <Header
        title="جدولة الطابور"
        subtitle="تحديد مواعيد الطابور المدرسي"
        onToggleTheme={toggleTheme}
        onLogout={handleLogout}
      />

      <Card>
        <CardTitle>وقت الطابور</CardTitle>
        <Text style={{ color: colors.textMuted, fontSize: 13, marginBottom: spacing.sm, textAlign: "right" }}>
          الوقت المحدد: {assemblyTime}
        </Text>
        <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: spacing.sm }}>
          {TIME_OPTIONS.map((time) => {
            const active = time === assemblyTime;
            return (
              <Pressable
                key={time}
                onPress={() => setAssemblyTime(time)}
                style={{
                  paddingHorizontal: spacing.lg,
                  paddingVertical: spacing.sm,
                  borderRadius: radius.sm,
                  borderWidth: 1,
                  borderColor: active ? colors.primary : colors.border,
                  backgroundColor: active ? colors.primary : colors.surfaceMuted,
                }}
              >
                <Text style={{ color: active ? colors.textInverse : colors.text, fontWeight: "600" }}>
                  {time}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: spacing.sm, marginBottom: spacing.xs, textAlign: "right" }}>
          أو أدخل وقتاً مخصصاً (HH:MM):
        </Text>
        <TextInput
          value={assemblyTime}
          onChangeText={setAssemblyTime}
          placeholder="08:00"
          placeholderTextColor={colors.textMuted}
          style={{
            backgroundColor: colors.surfaceMuted,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: radius.sm,
            color: colors.text,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
            textAlign: "right",
          }}
        />
      </Card>

      <Card>
        <CardTitle>أيام الطابور</CardTitle>
        <Text style={{ color: colors.textMuted, fontSize: 13, marginBottom: spacing.sm, textAlign: "right" }}>
          اختر الأيام التي سيقام فيها الطابور المدرسي
        </Text>
        <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: spacing.sm }}>
          {DAY_KEYS.map((day) => {
            const active = assemblyDays[day] !== false;
            return (
              <Pressable
                key={day}
                onPress={() => toggleDay(day)}
                style={{
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm,
                  borderRadius: radius.sm,
                  borderWidth: 1,
                  borderColor: active ? colors.primary : colors.border,
                  backgroundColor: active ? `${colors.primary}1A` : colors.surfaceMuted,
                }}
              >
                <Text style={{ color: active ? colors.primary : colors.textMuted, fontWeight: "600" }}>
                  {ARABIC_DAYS[day]}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: spacing.sm, textAlign: "right" }}>
          {ARABIC_WEEKDAYS[5]} و{ARABIC_WEEKDAYS[6]} عطلة نهاية الأسبوع
        </Text>
      </Card>

      <PrimaryButton
        label={saveSchedule.isPending ? "جاري الحفظ..." : "حفظ الجدولة"}
        onPress={() => saveSchedule.mutate()}
        disabled={saveSchedule.isPending}
      />

      <Card>
        <CardTitle>تذكير المعلمات</CardTitle>
        <Text
          style={{
            color: colors.textMuted,
            fontSize: 13,
            marginBottom: spacing.sm,
            textAlign: "right",
          }}
        >
          إرسال إشعار لجميع المعلمات بموعد الطابور المحفوظ ({savedTime}). لا يُرسل شيء إلا بعد تأكيدك.
        </Text>
        <PrimaryButton
          label={sendReminder.isPending ? "جاري الإرسال..." : "إرسال تذكير للمعلمات"}
          onPress={sendReminderToAll}
          disabled={sendReminder.isPending || teachersQuery.isLoading}
        />
      </Card>
    </Screen>
  );
}
