import { usePathname, useRouter } from "expo-router";
import React from "react";
import { StyleSheet, View } from "react-native";
import { useSwipeGesture } from "@/hooks/useSwipeGesture";

export type PagerPage = { route: string; path: string };

/**
 * Lets the user swipe left/right between the tab pages. In RTL the first tab
 * sits on the right, so swiping left goes to the next page and swiping right
 * returns to the previous one.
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
      const target = pages[dx < 0 ? current + 1 : current - 1];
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
