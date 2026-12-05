import { usePathname, useRouter } from "expo-router";
import React from "react";
import { I18nManager, StyleSheet, View } from "react-native";
import { useSwipeGesture } from "@/hooks/useSwipeGesture";

export type PagerPage = { route: string; path: string };

/**
 * Lets the user swipe left/right between the tab pages. `pages` is listed in
 * the order the tabs appear on screen from left to right, so dragging toward
 * the right goes to the next page and dragging toward the left to the previous
 * one. The APK runs in an RTL layout, where the horizontal drag axis arrives
 * mirrored, so it is flipped back before choosing the neighbour.
 */
export function SwipePager({
  pages,
  edgeReserved = 0,
  children,
}: {
  pages: PagerPage[];
  edgeReserved?: number;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const current = pages.findIndex((page) =>
    page.path === "/"
      ? pathname === "/"
      : pathname === page.path || pathname.startsWith(`${page.path}/`)
  );

  const swipe = useSwipeGesture({
    edgeReserved,
    onSwipe: (dx) => {
      if (current < 0) return;
      const towardsRight = (I18nManager.isRTL ? -dx : dx) > 0;
      const target = pages[current + (towardsRight ? 1 : -1)];
      if (target) router.replace(target.route as never);
    },
  });

  return (
    <View ref={swipe.ref} style={styles.flex} {...swipe.panHandlers}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
