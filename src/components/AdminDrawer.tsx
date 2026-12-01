import { usePathname, useRouter } from "expo-router";
import React, { createContext, useCallback, useContext, useRef, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { useLogout } from "@/hooks/useLogout";
import { useSwipeGesture } from "@/hooks/useSwipeGesture";
import { radius, shadows, spacing } from "@/theme";

const LINKS = [
  { href: "/(admin)", path: "/", label: "الرئيسية", detail: "لوحة التحكم", icon: "🏠" },
  { href: "/(admin)/teachers", path: "/teachers", label: "المعلمات", detail: "الحضور والغياب", icon: "👩‍🏫" },
  { href: "/(admin)/reports", path: "/reports", label: "التقارير", detail: "الإحصائيات والنسب", icon: "📊" },
  { href: "/(admin)/notifications", path: "/notifications", label: "الإشعارات", detail: "الرسائل التحفيزية", icon: "🔔" },
  { href: "/(admin)/assembly-schedule", path: "/assembly-schedule", label: "الطابور", detail: "الأيام والمواعيد", icon: "🗓️" },
] as const;

const AdminMenuContext = createContext<(() => void) | undefined>(undefined);

/** Returns a function that opens the admin drawer, or undefined outside it. */
export function useAdminMenu() {
  return useContext(AdminMenuContext);
}

const SWIPE_OPEN_DISTANCE = 56;
const SWIPE_CLOSE_DISTANCE = 56;

export function AdminDrawerProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const openedAt = useRef(0);

  const openDrawer = useCallback(() => {
    openedAt.current = Date.now();
    setOpen(true);
  }, []);
  const closeDrawer = useCallback(() => setOpen(false), []);

  // Swipe left from the right edge (RTL) to open the drawer.
  const swipeToOpen = useSwipeGesture({
    enabled: !open,
    edgeOnly: true,
    onSwipe: (dx) => {
      if (dx < -SWIPE_OPEN_DISTANCE) openDrawer();
    },
  });

  return (
    <AdminMenuContext.Provider value={openDrawer}>
      <View ref={swipeToOpen.ref} style={styles.flex} {...swipeToOpen.panHandlers}>
        {children}
      </View>
      <DrawerPanel open={open} openedAt={openedAt} onClose={closeDrawer} />
    </AdminMenuContext.Provider>
  );
}

function DrawerPanel({
  open,
  openedAt,
  onClose,
}: {
  open: boolean;
  openedAt: React.MutableRefObject<number>;
  onClose: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();
  const handleLogout = useLogout();
  const { colors, darkMode, toggleTheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const panelWidth = Math.min(width * 0.86, 320);

  // Swipe right on the panel to dismiss it.
  const swipeToClose = useSwipeGesture({
    enabled: open,
    onSwipe: (dx) => {
      if (dx > SWIPE_CLOSE_DISTANCE) onClose();
    },
  });

  function handleBackdropPress() {
    // On web the same click that opens the drawer can land on the brand-new
    // backdrop, which would close it immediately.
    if (Date.now() - openedAt.current < 350) return;
    onClose();
  }

  function goTo(href: string) {
    onClose();
    router.replace(href as never);
  }

  return (
    <Modal
      visible={open}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <Pressable
          accessibilityLabel="إغلاق القائمة"
          onPress={handleBackdropPress}
          style={styles.backdrop}
        />
        <View
          ref={swipeToClose.ref}
          {...swipeToClose.panHandlers}
          style={[
            styles.panel,
            shadows.raised,
            {
              width: panelWidth,
              backgroundColor: colors.surface,
              borderColor: colors.border,
              paddingTop: insets.top + spacing.md,
              paddingBottom: insets.bottom + spacing.md,
            },
          ]}
        >
          <View style={[styles.brand, { borderBottomColor: colors.border }]}>
            <View style={[styles.logo, { backgroundColor: colors.primarySoft }]}>
              <Text style={{ fontSize: 22 }}>🏫</Text>
            </View>
            <View style={styles.flex}>
              <Text style={[styles.brandTitle, { color: colors.text }]} numberOfLines={1}>
                مدرسة المعبيلة الشمالية
              </Text>
              <Text style={[styles.brandSubtitle, { color: colors.textMuted }]} numberOfLines={1}>
                {user?.full_name ?? "لوحة المديرة"}
              </Text>
              <Text style={[styles.brandMeta, { color: colors.textMuted }]}>
                {user?.employee_id ? `الرقم الوظيفي: ${user.employee_id}` : "نظام حضور الطابور"}
              </Text>
            </View>
          </View>

          <ScrollView
            style={styles.flex}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingVertical: spacing.sm }}
          >
            <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
              أقسام النظام
            </Text>
            {LINKS.map((link) => {
              const active =
                link.path === "/" ? pathname === "/" : pathname.startsWith(link.path);
              return (
                <Pressable
                  key={link.href}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => goTo(link.href)}
                  style={({ pressed }) => [
                    styles.link,
                    {
                      backgroundColor: active ? colors.primarySoft : colors.surface,
                      borderColor: active ? colors.primary : "transparent",
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <View style={[styles.linkIcon, { backgroundColor: colors.surfaceMuted }]}>
                    <Text style={{ fontSize: 17 }}>{link.icon}</Text>
                  </View>
                  <View style={styles.flex}>
                    <Text
                      style={[
                        styles.linkLabel,
                        { color: active ? colors.primary : colors.text },
                      ]}
                    >
                      {link.label}
                    </Text>
                    <Text style={[styles.linkDetail, { color: colors.textMuted }]}>
                      {link.detail}
                    </Text>
                  </View>
                  <Text style={{ color: active ? colors.primary : colors.textMuted, fontSize: 16 }}>
                    ‹
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={[styles.footer, { borderTopColor: colors.border }]}>
            <Pressable
              accessibilityRole="button"
              onPress={toggleTheme}
              style={({ pressed }) => [
                styles.footerRow,
                { backgroundColor: colors.surfaceMuted, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Text style={{ fontSize: 15 }}>{darkMode ? "☀️" : "🌙"}</Text>
              <Text style={[styles.footerLabel, { color: colors.text }]}>
                {darkMode ? "الوضع الفاتح" : "الوضع الداكن"}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onClose();
                handleLogout();
              }}
              style={({ pressed }) => [
                styles.footerRow,
                {
                  backgroundColor: `${colors.absent}14`,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Text style={{ fontSize: 15 }}>🚪</Text>
              <Text style={[styles.footerLabel, { color: colors.absent }]}>تسجيل الخروج</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  overlay: { flex: 1 },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(9, 12, 20, 0.45)",
  },
  panel: {
    position: "absolute",
    top: 0,
    bottom: 0,
    right: 0,
    borderLeftWidth: 1,
    borderTopLeftRadius: radius.lg,
    borderBottomLeftRadius: radius.lg,
    paddingHorizontal: spacing.md,
  },
  brand: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: spacing.sm,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
  },
  logo: {
    width: 46,
    height: 46,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  brandTitle: { fontSize: 14.5, fontWeight: "800", textAlign: "right" },
  brandSubtitle: { fontSize: 12, marginTop: 2, textAlign: "right" },
  brandMeta: { fontSize: 10.5, marginTop: 2, textAlign: "right" },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    textAlign: "right",
    marginBottom: spacing.xs,
    marginTop: spacing.xs,
  },
  link: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 10,
    borderRadius: radius.sm,
    borderWidth: 1,
    marginBottom: 6,
  },
  linkIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  linkLabel: { fontSize: 13.5, fontWeight: "700", textAlign: "right" },
  linkDetail: { fontSize: 10.5, marginTop: 1, textAlign: "right" },
  footer: {
    borderTopWidth: 1,
    paddingTop: spacing.sm,
    gap: spacing.xs,
  },
  footerRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
    borderRadius: radius.sm,
  },
  footerLabel: { fontSize: 12.5, fontWeight: "700", textAlign: "right" },
});
