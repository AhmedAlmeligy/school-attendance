import { useMutation, useQuery } from "@tanstack/react-query";
import React, { useEffect, useState } from "react";
import { Pressable, Switch, Text, TextInput, View } from "react-native";
import {
  Card,
  CardTitle,
  Header,
  LoadingState,
  PrimaryButton,
  Screen,
  styles,
} from "@/components/ui";
import { useLogout } from "@/hooks/useLogout";
import { useNotice } from "@/components/ConfirmDialog";
import { useTheme } from "@/context/ThemeContext";
import { sendNotificationToTeachers } from "@/services/notificationService";
import {
  getNotificationSettings,
  saveNotificationSettings,
} from "@/services/settingsService";
import { getTeachers } from "@/services/userService";
import { radius, spacing } from "@/theme";

const TIME_OPTIONS = ["07:00", "07:15", "07:30", "08:00", "08:15", "08:30"];

const MESSAGE_EXAMPLES = [
  "اليوم يوم جديد مليء بالفرص والإنجازات! 🌟",
  "أنتن مصدر إلهام للطلاب، استمتعن بيوم رائع! 💪",
  "كل يوم هو فرصة لصنع الفرق في حياة الطلاب 📚",
  "العمل مع الأطفال هو أعظم هدية، استمتعن بها! 👩‍🏫",
];

export default function NotificationsScreen() {
  const handleLogout = useLogout();
  const notice = useNotice();
  const { colors, toggleTheme } = useTheme();
  const [enabled, setEnabled] = useState(true);
  const [assemblyTime, setAssemblyTime] = useState("07:30");
  const [message, setMessage] = useState("");
  const [scheduledDate, setScheduledDate] = useState(
    new Date().toISOString().slice(0, 10)
  );

  const settingsQuery = useQuery({
    queryKey: ["notification-settings"],
    queryFn: getNotificationSettings,
  });
  const teachersQuery = useQuery({
    queryKey: ["admin-teachers"],
    queryFn: getTeachers,
  });

  useEffect(() => {
    if (!settingsQuery.data) return;
    setEnabled(settingsQuery.data.enabled);
    setAssemblyTime(settingsQuery.data.assemblyTime);
    setMessage(settingsQuery.data.motivationalMessage);
    if (settingsQuery.data.scheduledDate) setScheduledDate(settingsQuery.data.scheduledDate);
  }, [settingsQuery.data]);

  const teachers = teachersQuery.data ?? [];

  const saveSettings = useMutation({
    mutationFn: () =>
      saveNotificationSettings({
        enabled,
        assemblyTime,
        motivationalMessage: message,
        scheduledDate,
      }),
    onSuccess: () =>
      void notice({ title: "تم الحفظ", message: "تم حفظ إعدادات الإشعارات بنجاح!" }),
    onError: (error) =>
      void notice({
        title: "خطأ",
        message:
          error instanceof Error ? error.message : "حدث خطأ أثناء حفظ الإعدادات",
      }),
  });

  const sendMessage = useMutation({
    mutationFn: () => {
      if (!enabled) throw new Error("يرجى تفعيل الإشعارات أولاً لإرسال الرسائل");
      if (!message.trim()) throw new Error("يرجى كتابة رسالة تحفيزية");
      return sendNotificationToTeachers(teachers, {
        title: "رسالة تحفيزية",
        message: message.trim(),
        type: "motivational",
        scheduled_for: scheduledDate,
      });
    },
    onSuccess: (count) =>
      void notice({
        title: "ممتاز!",
        message: `تم إرسال الرسالة التحفيزية إلى ${count} معلمة 🎉`,
      }),
    onError: (error) =>
      void notice({
        title: "خطأ في الإرسال",
        message:
          error instanceof Error ? error.message : "فشل في إرسال الرسالة للمعلمات",
      }),
  });

  if (settingsQuery.isLoading) {
    return (
      <Screen>
        <LoadingState label="جاري تحميل الإعدادات..." />
      </Screen>
    );
  }

  return (
    <Screen>
      <Header
        title="إشعارات الطابور"
        subtitle="إدارة الإشعارات والرسائل التحفيزية"
        onToggleTheme={toggleTheme}
        onLogout={handleLogout}
      />

      <Card>
        <CardTitle>إعدادات الإشعارات</CardTitle>
        <View
          style={{
            flexDirection: "row-reverse",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: spacing.md,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: "600", textAlign: "right" }}>
              تفعيل الإشعارات
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: 12, textAlign: "right" }}>
              إرسال إشعارات تذكيرية للمعلمات
            </Text>
          </View>
          <Switch
            value={enabled}
            onValueChange={setEnabled}
            trackColor={{ false: "#767577", true: colors.primary }}
            thumbColor={enabled ? "#f4f3f4" : "#E5E7EB"}
          />
        </View>

        <Text style={{ color: colors.text, fontWeight: "600", marginBottom: spacing.sm, textAlign: "right" }}>
          موعد الإشعار
        </Text>
        <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: spacing.sm }}>
          {TIME_OPTIONS.map((time) => {
            const active = time === assemblyTime;
            return (
              <Pressable
                key={time}
                onPress={() => setAssemblyTime(time)}
                style={{
                  paddingHorizontal: spacing.md,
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
      </Card>

      <Card>
        <CardTitle>الرسائل التحفيزية</CardTitle>
        <Text style={{ color: colors.textMuted, fontSize: 13, marginBottom: spacing.sm, textAlign: "right" }}>
          أرسلي رسالة تحفيزية لجميع المعلمات
        </Text>
        <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>الرسالة:</Text>
        <TextInput
          value={message}
          onChangeText={setMessage}
          placeholder="اكتبي رسالة تحفيزية..."
          placeholderTextColor={colors.textMuted}
          multiline
          textAlignVertical="top"
          style={[
            styles.input,
            {
              minHeight: 90,
              backgroundColor: colors.surfaceMuted,
              borderColor: colors.border,
              color: colors.text,
              textAlign: "right",
            },
          ]}
        />

        <Text style={{ color: colors.textMuted, fontSize: 12, marginVertical: spacing.sm, textAlign: "right" }}>
          أمثلة على الرسائل:
        </Text>
        <View style={{ gap: spacing.xs }}>
          {MESSAGE_EXAMPLES.map((example) => (
            <Pressable
              key={example}
              onPress={() => setMessage(example)}
              style={{
                padding: spacing.sm,
                borderRadius: radius.sm,
                backgroundColor: `${colors.primary}12`,
              }}
            >
              <Text style={{ color: colors.text, fontSize: 12, textAlign: "right" }}>
                {example}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={{ color: colors.text, fontWeight: "600", marginTop: spacing.md, marginBottom: spacing.sm, textAlign: "right" }}>
          تاريخ إرسال الإشعار
        </Text>
        <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: spacing.sm, marginBottom: spacing.md }}>
          {Array.from({ length: 7 }).map((_, i) => {
            const d = new Date();
            d.setDate(d.getDate() + i);
            const iso = d.toISOString().slice(0, 10);
            const label = i === 0 ? "اليوم" : i === 1 ? "غداً" : iso.slice(5);
            const active = iso === scheduledDate;
            return (
              <Pressable
                key={iso}
                onPress={() => setScheduledDate(iso)}
                style={{
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm,
                  borderRadius: radius.sm,
                  borderWidth: 1,
                  borderColor: active ? colors.primary : colors.border,
                  backgroundColor: active ? colors.primary : colors.surfaceMuted,
                }}
              >
                <Text style={{ color: active ? colors.textInverse : colors.text, fontWeight: "600", fontSize: 12 }}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: spacing.sm, textAlign: "right" }}>
          سيتم إرسال الإشعار في: {scheduledDate}
        </Text>

        <PrimaryButton
          label={sendMessage.isPending ? "جاري الإرسال..." : "إرسال الرسالة"}
          onPress={() => sendMessage.mutate()}
          disabled={sendMessage.isPending}
        />
      </Card>

      <PrimaryButton
        label={saveSettings.isPending ? "جاري الحفظ..." : "حفظ الإعدادات"}
        onPress={() => saveSettings.mutate()}
        disabled={saveSettings.isPending}
      />
    </Screen>
  );
}
