import React, { useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAdminMenu } from "@/components/AdminDrawer";
import { useTheme } from "@/context/ThemeContext";
import { radius, shadows, spacing, type } from "@/theme";
import { AttendanceRecord } from "@/types";
import {
  ABSENCE_KIND_LABELS,
  absenceKind,
} from "@/utils/attendanceLogic";

const CONTENT_MAX_WIDTH = 760;

export function Screen({
  children,
  scroll = true,
  refreshing,
  onRefresh,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const content = {
    paddingHorizontal: spacing.md,
    paddingBottom: insets.bottom + spacing.xl,
    width: "100%" as const,
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: "center" as const,
  };

  // Pull-to-refresh is not available on web, so expose a manual refresh
  // button there whenever the screen supports refreshing.
  const refreshButton =
    Platform.OS === "web" && onRefresh ? (
      <Pressable
        accessibilityLabel="تحديث"
        onPress={onRefresh}
        style={({ pressed }) => [
          {
            position: "absolute",
            bottom: insets.bottom + 16,
            left: 16,
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.primary,
            opacity: pressed ? 0.7 : 1,
            elevation: 4,
          },
        ]}
      >
        <Text style={{ color: colors.textInverse, fontSize: 18 }}>🔄</Text>
      </Pressable>
    ) : null;

  if (!scroll) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        <View style={[styles.flex, content]}>{children}</View>
        {refreshButton}
      </View>
    );
  }

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[content, { paddingTop: insets.top + spacing.sm }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={Boolean(refreshing)}
              onRefresh={onRefresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          ) : undefined
        }
      >
        {children}
      </ScrollView>
      {refreshButton}
    </View>
  );
}

export function Header({
  title,
  subtitle,
  onToggleTheme,
  onLogout,
}: {
  title: string;
  subtitle?: string;
  onToggleTheme?: () => void;
  onLogout?: () => void;
}) {
  const { colors, darkMode } = useTheme();
  const openMenu = useAdminMenu();
  return (
    <View style={styles.headerRow}>
      <View style={styles.flex}>
        <View style={styles.titleRow}>
          <View style={[styles.titleAccent, { backgroundColor: colors.primary }]} />
          <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
            {title}
          </Text>
        </View>
        {subtitle ? (
          <Text style={[styles.headerSubtitle, { color: colors.textMuted }]}>{subtitle}</Text>
        ) : null}
      </View>
      <View style={styles.headerActions}>
        {openMenu ? (
          <Pressable
            accessibilityLabel="فتح القائمة"
            accessibilityRole="button"
            onPress={openMenu}
            style={({ pressed }) => [
              styles.iconButton,
              {
                borderColor: colors.border,
                backgroundColor: colors.surface,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Text style={{ fontSize: 18, color: colors.text, marginTop: -2 }}>☰</Text>
          </Pressable>
        ) : null}
        {onToggleTheme ? (
          <Pressable
            accessibilityLabel="تبديل المظهر"
            onPress={onToggleTheme}
            style={({ pressed }) => [
              styles.iconButton,
              {
                borderColor: colors.border,
                backgroundColor: colors.surface,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Text style={{ fontSize: 17 }}>{darkMode ? "☀️" : "🌙"}</Text>
          </Pressable>
        ) : null}
        {onLogout ? (
          <Pressable
            accessibilityLabel="تسجيل الخروج"
            onPress={onLogout}
            style={({ pressed }) => [
              styles.logoutButton,
              {
                borderColor: colors.border,
                backgroundColor: colors.surface,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Text style={{ color: colors.textMuted, fontWeight: "600", fontSize: 12 }}>
              خروج
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle | ViewStyle[];
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        shadows.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function CardTitle({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return <Text style={[styles.cardTitle, { color: colors.text }]}>{children}</Text>;
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
  loading,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        shadows.card,
        {
          backgroundColor: colors.primary,
          opacity: disabled ? 0.45 : pressed ? 0.88 : 1,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors.textInverse} />
      ) : (
        <Text style={[styles.buttonLabel, { color: colors.textInverse }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function GhostButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.ghostButton, { opacity: pressed ? 0.7 : 1 }]}
    >
      <Text style={{ color: colors.primary, fontWeight: "700", fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

export function Field({
  label,
  ...props
}: TextInputProps & { label: string }) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.textMuted}
        {...props}
        onFocus={(event) => {
          setFocused(true);
          props.onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          props.onBlur?.(event);
        }}
        style={[
          styles.input,
          {
            backgroundColor: colors.surfaceMuted,
            borderColor: focused ? colors.primary : colors.border,
            color: colors.text,
            textAlign: "right",
          },
        ]}
      />
    </View>
  );
}

export function SearchField({
  value,
  onChangeText,
  placeholder,
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
}) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={[
        styles.search,
        {
          backgroundColor: colors.surface,
          borderColor: focused ? colors.primary : colors.border,
        },
      ]}
    >
      <Text style={{ fontSize: 15, opacity: 0.6 }}>🔍</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        style={[styles.searchInput, { color: colors.text }]}
      />
      {value ? (
        <Pressable accessibilityLabel="مسح البحث" onPress={() => onChangeText("")}>
          <Text style={{ color: colors.textMuted, fontSize: 15 }}>✕</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function StatusPill({ status }: { status: string }) {
  const { colors } = useTheme();
  const map: Record<string, { label: string; color: string }> = {
    present: { label: "حاضر", color: colors.present },
    late: { label: "متأخر", color: colors.late },
    absent: { label: "غائب", color: colors.absent },
  };
  const entry = map[status] ?? { label: "غير محدد", color: colors.unknown };
  return (
    <View
      style={[
        styles.pill,
        { backgroundColor: `${entry.color}14`, borderColor: `${entry.color}44` },
      ]}
    >
      <View style={[styles.pillDot, { backgroundColor: entry.color }]} />
      <Text style={{ color: entry.color, fontWeight: "700", fontSize: 11.5 }}>
        {entry.label}
      </Text>
    </View>
  );
}

/**
 * Shows how an absence came about: created by the auto-absent job, entered
 * manually, or an auto-absence the teacher later replaced with a check-in.
 * Renders nothing for a normal check-in or a day without a record.
 */
export function AbsenceOrigin({
  record,
}: {
  record?: AttendanceRecord | null;
}) {
  const { colors } = useTheme();
  const kind = absenceKind(record ?? undefined);
  let color = colors.textMuted;
  if (kind === "auto_pending") {
    color = colors.late;
  } else if (kind === "auto_replaced") {
    color = colors.present;
  } else if (kind !== "manual") {
    return null;
  }
  return (
    <View
      style={[
        styles.pill,
        { backgroundColor: `${color}10`, borderColor: `${color}44` },
      ]}
    >
      <Text style={{ color, fontWeight: "600", fontSize: 10.5 }}>
        {ABSENCE_KIND_LABELS[kind]}
      </Text>
    </View>
  );
}

export function StatTile({
  label,
  value,
  color,
  note,
  icon,
}: {
  label: string;
  value: string | number;
  color: string;
  note?: string;
  icon?: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.statTile,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      {icon ? (
        <View style={[styles.statIcon, { backgroundColor: `${color}14` }]}>
          <Text style={{ fontSize: 17 }}>{icon}</Text>
        </View>
      ) : null}
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.textMuted }]}>{label}</Text>
      {note ? (
        <Text style={[styles.statNote, { color: colors.textMuted }]}>{note}</Text>
      ) : null}
    </View>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            style={[
              styles.segment,
              active && { backgroundColor: colors.primary },
            ]}
          >
            <Text
              style={{
                color: active ? colors.textInverse : colors.textMuted,
                fontWeight: active ? "700" : "600",
                fontSize: 12.5,
              }}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function EmptyState({
  title,
  message,
  icon = "🗂️",
}: {
  title: string;
  message?: string;
  icon?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceMuted }]}>
        <Text style={{ fontSize: 26 }}>{icon}</Text>
      </View>
      <Text style={[styles.emptyTitle, { color: colors.text }]}>{title}</Text>
      {message ? (
        <Text style={[styles.emptyMessage, { color: colors.textMuted }]}>{message}</Text>
      ) : null}
    </View>
  );
}

export function LoadingState({ label = "جاري تحميل البيانات..." }: { label?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={colors.primary} />
      <Text style={{ color: colors.textMuted, marginTop: spacing.sm, fontSize: 12.5 }}>
        {label}
      </Text>
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { colors } = useTheme();
  return (
    <Card>
      <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: spacing.sm }}>
        <Text style={{ fontSize: 18 }}>⚠️</Text>
        <Text style={{ color: colors.danger, fontWeight: "700", flex: 1, textAlign: "right" }}>
          خطأ في تحميل البيانات
        </Text>
      </View>
      <Text style={{ color: colors.textMuted, marginTop: spacing.xs, marginBottom: spacing.sm, textAlign: "right", fontSize: 12.5 }}>
        {message}
      </Text>
      {onRetry ? <GhostButton label="إعادة المحاولة" onPress={onRetry} /> : null}
    </Card>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerRow: {
    // The APK puts the title on the left and the buttons on the right; the
    // mirrored RTL layout needs row-reverse for that. The web build keeps its
    // current arrangement.
    flexDirection: Platform.OS === "web" ? "row" : "row-reverse",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  titleAccent: { width: 4, height: 22, borderRadius: 2 },
  headerTitle: { fontSize: type.hero, fontWeight: "800", textAlign: "left", letterSpacing: -0.2 },
  headerSubtitle: { fontSize: 12.5, marginTop: 4, textAlign: "left", paddingLeft: spacing.md },
  headerActions: { flexDirection: "row-reverse", alignItems: "center", gap: spacing.sm },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  logoutButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  card: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.md,
    marginBottom: 14,
  },
  cardTitle: {
    fontSize: type.heading,
    fontWeight: "700",
    textAlign: "right",
    marginBottom: spacing.sm,
  },
  button: {
    borderRadius: radius.sm,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.sm,
  },
  buttonLabel: { fontSize: 15.5, fontWeight: "700" },
  ghostButton: { paddingVertical: spacing.sm, alignSelf: "center" },
  field: { marginBottom: spacing.md },
  fieldLabel: { fontSize: 12.5, marginBottom: 6, textAlign: "right", fontWeight: "600" },
  input: {
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 13,
    fontSize: 15,
  },
  search: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    height: 48,
    marginBottom: spacing.md,
  },
  searchInput: { flex: 1, fontSize: 14, textAlign: "right", paddingVertical: 0 },
  pill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignSelf: "flex-start",
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 5,
  },
  pillDot: { width: 6, height: 6, borderRadius: 3 },
  statTile: {
    flex: 1,
    minWidth: "46%",
    borderRadius: radius.md,
    borderWidth: 1,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    alignItems: "center",
  },
  statIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  statValue: { fontSize: 27, fontWeight: "800" },
  statLabel: { fontSize: 12, marginTop: 2, textAlign: "center", fontWeight: "600" },
  statNote: { fontSize: 10.5, marginTop: 3, textAlign: "center" },
  segmented: {
    flexDirection: "row-reverse",
    borderRadius: radius.sm,
    borderWidth: 1,
    padding: 4,
    marginBottom: spacing.md,
  },
  segment: {
    flex: 1,
    paddingVertical: 9,
    alignItems: "center",
    borderRadius: radius.sm - 3,
  },
  empty: { alignItems: "center", paddingVertical: spacing.lg },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: { fontSize: 15, fontWeight: "700", marginTop: spacing.sm },
  emptyMessage: { fontSize: 12.5, marginTop: spacing.xs, textAlign: "center", lineHeight: 19 },
  loading: { alignItems: "center", paddingVertical: spacing.xl },
});

