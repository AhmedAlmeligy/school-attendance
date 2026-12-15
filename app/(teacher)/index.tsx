import { useMutation, useQuery } from "@tanstack/react-query";
import React, { useEffect, useState } from "react";
import { AppState, Platform, Pressable, Text, View } from "react-native";
import {
  Card,
  CardTitle,
  Header,
  LoadingState,
  PrimaryButton,
  Screen,
  StatusPill,
} from "@/components/ui";
import { useNotice } from "@/components/ConfirmDialog";
import { useAuth } from "@/context/AuthContext";
import { useLogout } from "@/hooks/useLogout";
import { useTheme } from "@/context/ThemeContext";
import { getUserAttendance, markAttendance } from "@/services/attendanceService";
import {
  getNotificationsForUser,
  markNotificationRead,
} from "@/services/notificationService";
import {
  DEFAULT_SCHEDULE,
  getAssemblySchedule,
} from "@/services/settingsService";
import { AttendanceStatus } from "@/types";
import { radius, spacing } from "@/theme";
import {
  ALLOWED_RADIUS_METERS,
  SCHOOL_LOCATION,
  absenceKind,
  canMarkAttendance,
  calculateDistance,
  isSchoolDay,
  isWithinAssemblyArea,
  recordForDate,
  statusForCheckIn,
} from "@/utils/attendanceLogic";
import {
  ARABIC_DAYS,
  formatArabicDate,
  formatTime,
  todayISO,
  weekdayKey,
} from "@/utils/date";
import { getCurrentLocation } from "@/utils/location";

const NOTIFICATION_ICONS: Record<string, string> = {
  assembly_reminder: "🗓️",
  morning_assembly_reminder: "🌅",
  motivational: "💫",
};

/** Raised when the device is outside the assembly area. */
class OutOfZoneError extends Error {
  constructor(distance: number) {
    super(
      `أنتِ خارج نطاق الطابور. المسافة الحالية ${distance} متر والحد المسموح ${ALLOWED_RADIUS_METERS} متر. اقتربي من منطقة الطابور ثم أعيدي المحاولة.`
    );
    this.name = "OutOfZoneError";
  }
}

export default function TeacherHomeScreen() {
  const { user } = useAuth();
  const handleLogout = useLogout();
  const notice = useNotice();
  const { colors, toggleTheme } = useTheme();
  const [distance, setDistance] = useState<number | null>(null);

  const attendanceQuery = useQuery({
    queryKey: ["teacher-attendance", user?.id],
    queryFn: () => getUserAttendance(user!),
    enabled: Boolean(user),
    refetchInterval: 30_000,
  });

  const scheduleQuery = useQuery({
    queryKey: ["assembly-schedule"],
    queryFn: getAssemblySchedule,
  });

  const notificationsQuery = useQuery({
    queryKey: ["teacher-notifications", user?.id],
    queryFn: () => getNotificationsForUser(user!),
    enabled: Boolean(user),
    refetchInterval: 15_000,
  });

  const markAttendanceMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("يجب تسجيل الدخول أولاً");
      const schedule = scheduleQuery.data ?? DEFAULT_SCHEDULE;
      const gate = canMarkAttendance(
        schedule,
        recordForDate(attendanceQuery.data ?? [], user)
      );
      if (!gate.allowed) {
        throw new Error(gate.reason ?? "لا يمكن تسجيل الحضور الآن");
      }
      const location = await getCurrentLocation();
      const meters = calculateDistance(location);
      setDistance(meters);
      if (!isWithinAssemblyArea(location)) {
        throw new OutOfZoneError(meters);
      }
      const status = statusForCheckIn(schedule.assemblyTime);
      await markAttendance({ user, status, location });
      return status;
    },
    onSuccess: (status) => {
      attendanceQuery.refetch();
      void notice({
        title: "تم تسجيل الحضور بنجاح! 🎉",
        message:
          status === "late"
            ? "تم تسجيل الحضور — متأخرة 🟡"
            : "تم تسجيل الحضور — حاضرة في الوقت المحدد 🟢",
      });
    },
    onError: (error) => {
      const message =
        error instanceof Error ? error.message : "حدث خطأ أثناء التحقق من حالة الحضور";
      void notice({
        title:
          error instanceof OutOfZoneError
            ? "أنتِ خارج نطاق الطابور 📍"
            : "تعذر تسجيل الحضور",
        message,
      });
    },
  });

  const markManualAttendanceMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("يجب تسجيل الدخول أولاً");
      const schedule = scheduleQuery.data ?? DEFAULT_SCHEDULE;
      const gate = canMarkAttendance(
        schedule,
        recordForDate(attendanceQuery.data ?? [], user)
      );
      if (!gate.allowed) {
        throw new Error(gate.reason ?? "لا يمكن تسجيل الحضور الآن");
      }
      const status = statusForCheckIn(schedule.assemblyTime);
      await markAttendance({ user, status, location: SCHOOL_LOCATION });
      return status;
    },
    onSuccess: (status) => {
      attendanceQuery.refetch();
      void notice({
        title: "تم تسجيل الحضور بنجاح! 🎉",
        message:
          status === "late"
            ? "تم تسجيل الحضور (يدوياً) — متأخرة 🟡"
            : "تم تسجيل الحضور (يدوياً) — حاضرة في الوقت المحدد 🟢",
      });
    },
    onError: (error) => {
      const message =
        error instanceof Error ? error.message : "حدث خطأ أثناء تسجيل الحضور";
      void notice({ title: "تعذر تسجيل الحضور", message });
    },
  });

  const readMutation = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => notificationsQuery.refetch(),
  });

  // Refresh data whenever the app returns to the foreground so new
  // notifications (and attendance changes) appear without a manual refresh.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        attendanceQuery.refetch();
        notificationsQuery.refetch();
        scheduleQuery.refetch();
      }
    });
    return () => subscription.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // When a push notification arrives (native), refresh the list immediately.
  useEffect(() => {
    if (Platform.OS === "web") return;
    let subscription: { remove: () => void } | null = null;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Notifications = require("expo-notifications");
      subscription = Notifications.addNotificationReceivedListener(() => {
        notificationsQuery.refetch();
      });
    } catch {
      // expo-notifications not available (web); ignore.
    }
    return () => subscription?.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    if (!notificationsQuery.data) return;
    const unread = notificationsQuery.data.find((item) => !item.is_read);
    if (unread) {
      void notice({ title: unread.title, message: unread.message }).then(() =>
        readMutation.mutate(unread.id)
      );
    }
    // Only announce a notification once per fetch cycle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notificationsQuery.dataUpdatedAt]);

  if (!user) return null;

  const records = attendanceQuery.data ?? [];
  const todayRecord = recordForDate(records, user);
  const schedule = scheduleQuery.data ?? DEFAULT_SCHEDULE;
  const assemblyTime = schedule.assemblyTime;
  const gate = canMarkAttendance(schedule, todayRecord);
  const holiday = !isSchoolDay(schedule);
  const todayStatus: AttendanceStatus | null = todayRecord?.status ?? null;
  const kind = absenceKind(todayRecord);
  const autoAbsent = kind === "auto_pending";
  const manualAbsence = kind === "manual";
  const checkedIn = kind === "checked_in" || kind === "auto_replaced";
  const statusEmoji = holiday
    ? "🌿"
    : manualAbsence
      ? "🚫"
      : autoAbsent
        ? "🕒"
        : checkedIn
          ? todayStatus === "late"
            ? "⏰"
            : "✅"
          : "📝";
  const statusColor = holiday
    ? colors.textMuted
    : manualAbsence || autoAbsent
      ? colors.absent
      : checkedIn
        ? todayStatus === "late"
          ? colors.late
          : colors.present
        : colors.late;
  const statusTitle = holiday
    ? "يوم غير مدرسي"
    : manualAbsence
      ? "غياب مسجل من الإدارة"
      : autoAbsent
        ? "غياب تلقائي — يمكنك تسجيل الحضور"
        : checkedIn
          ? todayStatus === "late"
            ? "حضور متأخر"
            : "تم تسجيل الحضور"
          : "بانتظار تسجيل الحضور";

  return (
    <Screen
      refreshing={attendanceQuery.isFetching || notificationsQuery.isFetching}
      onRefresh={() => {
        attendanceQuery.refetch();
        notificationsQuery.refetch();
        scheduleQuery.refetch();
      }}
    >
      <Header
        title="حضور الطابور"
        subtitle={formatArabicDate(new Date(), {
          weekday: "long",
          day: "numeric",
          month: "long",
        })}
        onToggleTheme={toggleTheme}
        onLogout={handleLogout}
      />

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
            width: 160,
            height: 160,
            borderRadius: 80,
            backgroundColor: "rgba(255,255,255,0.07)",
            top: -75,
            left: -40,
          }}
        />
        <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: "#FFFFFF", fontSize: 22, fontWeight: "800", textAlign: "right" }}>
              مرحباً {user.full_name.split(" ")[0]} 👋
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
                  {user.employee_id}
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
      </Card>

      <Card>
        <CardTitle>حالة اليوم</CardTitle>
        {!attendanceQuery.isLoading ? (
          <View
            style={{
              flexDirection: "row-reverse",
              alignItems: "center",
              gap: spacing.sm,
              marginBottom: spacing.sm,
            }}
          >
            <View
              style={{
                width: 46,
                height: 46,
                borderRadius: 16,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: `${statusColor}14`,
              }}
            >
              <Text style={{ fontSize: 22 }}>{statusEmoji}</Text>
            </View>
            <Text style={{ color: colors.text, fontWeight: "700", fontSize: 15.5, flex: 1, textAlign: "right" }}>
              {statusTitle}
            </Text>
          </View>
        ) : null}
        {attendanceQuery.isLoading ? (
          <LoadingState label="جاري التحقق من الحضور..." />
        ) : holiday ? (
          <View style={{ alignItems: "center", paddingVertical: spacing.md }}>
            <Text style={{ fontSize: 28 }}>🌿</Text>
            <Text style={{ color: colors.textMuted, marginTop: spacing.xs }}>
              يوم غير مدرسي
            </Text>
          </View>
        ) : manualAbsence ? (
          <View
            style={{
              paddingVertical: spacing.sm,
              paddingHorizontal: spacing.md,
              borderRadius: radius.sm,
              backgroundColor: `${colors.absent}14`,
            }}
          >
            <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: spacing.xs }}>
              <StatusPill status="absent" />
            </View>
            <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: spacing.xs, textAlign: "right" }}>
              سجلت إدارة المدرسة غيابك لهذا اليوم. إذا كان لديك عذر، يرجى مراجعة
              الإدارة.
            </Text>
          </View>
        ) : autoAbsent ? (
          <View
            style={{
              paddingVertical: spacing.sm,
              paddingHorizontal: spacing.md,
              borderRadius: radius.sm,
              backgroundColor: `${colors.absent}14`,
            }}
          >
            <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: spacing.xs }}>
              <StatusPill status="absent" />
            </View>
            <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: spacing.xs, textAlign: "right" }}>
              لم يتم تسجيل حضورك قبل انتهاء فترة التسجيل، ولذلك سجّلتك الإدارة
              غائبة تلقائياً. يمكنك تسجيل الحضور الآن ليُستبدل هذا السجل بحضورك
              الفعلي.
            </Text>
          </View>
        ) : checkedIn && todayStatus ? (
          <View
            style={{
              flexDirection: "row-reverse",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <View>
              <StatusPill status={todayStatus} />
              {todayRecord?.check_in_time ? (
                <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }}>
                  وقت التسجيل: {formatTime(todayRecord.check_in_time)}
                </Text>
              ) : null}
            </View>
            <Text style={{ fontSize: 26 }}>
              {todayStatus === "present" ? "🟢" : "🟡"}
            </Text>
          </View>
        ) : (
          <View style={{ paddingVertical: spacing.xs }}>
            <Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 19, textAlign: "right" }}>
              لم تقومي بتسجيل الحضور اليوم بعد. سجليه قبل انتهاء فترة التسجيل حتى
              يُحتسب حضورك في الوقت المحدد.
            </Text>
          </View>
        )}

        <PrimaryButton
          label={
            markAttendanceMutation.isPending ? "جاري التحقق من الموقع..." : "تسجيل الحضور الآن"
          }
          onPress={() => markAttendanceMutation.mutate()}
          disabled={
            holiday || checkedIn || manualAbsence || markAttendanceMutation.isPending
          }
          loading={markAttendanceMutation.isPending}
        />

        <Pressable
          onPress={() => markManualAttendanceMutation.mutate()}
          disabled={
            holiday ||
            checkedIn ||
            manualAbsence ||
            markManualAttendanceMutation.isPending ||
            markAttendanceMutation.isPending
          }
          style={({ pressed }) => ({
            marginTop: spacing.sm,
            paddingVertical: 12,
            borderRadius: radius.sm,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surfaceMuted,
            alignItems: "center",
            opacity:
              holiday || checkedIn || manualAbsence || markManualAttendanceMutation.isPending
                ? 0.45
                : pressed
                  ? 0.75
                  : 1,
          })}
        >
          <Text style={{ color: colors.text, fontWeight: "700", fontSize: 14 }}>
            {markManualAttendanceMutation.isPending
              ? "جاري التسجيل..."
              : "تسجيل الحضور يدوياً"}
          </Text>
        </Pressable>

        {!gate.allowed && gate.reason && !holiday && !checkedIn && !manualAbsence ? (
          <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: spacing.sm, textAlign: "right" }}>
            {gate.reason}
          </Text>
        ) : null}
        {distance !== null ? (
          <View
            style={{
              flexDirection: "row-reverse",
              alignItems: "center",
              gap: 6,
              marginTop: spacing.sm,
            }}
          >
            <Text style={{ fontSize: 12 }}>📍</Text>
            <Text style={{ color: colors.textMuted, fontSize: 11.5, textAlign: "right", flex: 1 }}>
              المسافة من الطابور: {distance} متر · الحد المسموح {ALLOWED_RADIUS_METERS} متر
            </Text>
          </View>
        ) : null}
      </Card>

      <Card>
        <CardTitle>موعد الطابور</CardTitle>
        <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: spacing.sm }}>
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 15,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: `${colors.accent}14`,
              }}
            >
              <Text style={{ fontSize: 20 }}>🕗</Text>
            </View>
            <View>
              <Text style={{ color: colors.text, fontWeight: "800", fontSize: 24 }}>
                {assemblyTime}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 11 }}>صباحاً</Text>
            </View>
          </View>
          <View
            style={{
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 999,
              backgroundColor: colors.primarySoft,
            }}
          >
            <Text style={{ color: colors.primary, fontSize: 11.5, fontWeight: "700" }}>
              {ARABIC_DAYS[weekdayKey()]}
            </Text>
          </View>
        </View>
        <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: spacing.sm, textAlign: "right", lineHeight: 18 }}>
          الحضور قبل موعد الطابور يُحتسب حاضراً، وبعده يُحتسب متأخراً.
        </Text>
      </Card>

      <Card>
        <CardTitle>الإشعارات</CardTitle>
        {(notificationsQuery.data ?? []).length === 0 ? (
          <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: "right" }}>
            لا توجد إشعارات حالياً
          </Text>
        ) : (
          (notificationsQuery.data ?? []).slice(0, 5).map((item) => (
            <Pressable
              key={item.id}
              onPress={() => !item.is_read && readMutation.mutate(item.id)}
              style={{
                padding: spacing.sm,
                borderRadius: radius.sm,
                marginBottom: spacing.xs,
                backgroundColor: item.is_read
                  ? colors.surfaceMuted
                  : `${colors.primary}12`,
              }}
            >
              <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: spacing.sm }}>
                <View
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 11,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: item.is_read ? colors.surface : `${colors.primary}16`,
                  }}
                >
                  <Text style={{ fontSize: 15 }}>{NOTIFICATION_ICONS[item.type] ?? "🔔"}</Text>
                </View>
                <Text style={{ color: colors.text, fontWeight: item.is_read ? "600" : "700", flex: 1, textAlign: "right", fontSize: 13 }}>
                  {item.title}
                </Text>
                {!item.is_read ? (
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: colors.primary,
                    }}
                  />
                ) : null}
              </View>
              <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2, textAlign: "right" }}>
                {item.message}
              </Text>
            </Pressable>
          ))
        )}
      </Card>

      <Text style={{ color: colors.textMuted, fontSize: 11, textAlign: "center", marginTop: spacing.sm }}>
        آخر تحديث: {todayISO()}
      </Text>
    </Screen>
  );
}
