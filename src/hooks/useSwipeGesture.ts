import { useEffect, useRef } from "react";
import { PanResponder, Platform, useWindowDimensions, View } from "react-native";

const EDGE_WIDTH = 48;
const MIN_DRAG = 40;

type SwipeOptions = {
  enabled?: boolean;
  /** Only gestures that start within 48px of the right edge. */
  edgeOnly?: boolean;
  /** Ignore gestures that start this many px from the right edge. */
  edgeReserved?: number;
  onSwipe: (dx: number) => void;
};

/**
 * Horizontal drag detection shared by the admin drawer and the page pager.
 * PanResponder covers touch devices; react native web does not turn mouse
 * drags into pan gestures, so the web build listens to pointer events.
 */
export function useSwipeGesture({
  enabled = true,
  edgeOnly = false,
  edgeReserved = 0,
  onSwipe,
}: SwipeOptions) {
  const ref = useRef<View>(null);
  const { width } = useWindowDimensions();
  const widthRef = useRef(width);
  widthRef.current = width;
  const config = useRef({ enabled, edgeOnly, edgeReserved, onSwipe });
  config.current = { enabled, edgeOnly, edgeReserved, onSwipe };

  const responder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_event, gesture) => {
        const current = config.current;
        if (!current.enabled) return false;
        if (current.edgeOnly && gesture.x0 < widthRef.current - EDGE_WIDTH) return false;
        if (
          current.edgeReserved > 0 &&
          gesture.x0 > widthRef.current - current.edgeReserved
        ) {
          return false;
        }
        return (
          Math.abs(gesture.dx) > 16 &&
          Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5
        );
      },
      onPanResponderRelease: (_event, gesture) => {
        const current = config.current;
        if (!current.enabled) return;
        if (Math.abs(gesture.dx) > MIN_DRAG) current.onSwipe(gesture.dx);
      },
      onPanResponderTerminationRequest: () => false,
    })
  ).current;

  useEffect(() => {
    if (Platform.OS !== "web" || !enabled) return;
    if (typeof window === "undefined" || !("PointerEvent" in window)) return;
    const node = ref.current as unknown as HTMLElement | null;
    if (!node) return;

    let startX = 0;
    let startY = 0;
    let tracking = false;

    function onDown(event: PointerEvent) {
      const current = config.current;
      if (!current.enabled) return;
      if (current.edgeOnly && event.clientX < window.innerWidth - EDGE_WIDTH) return;
      if (
        current.edgeReserved > 0 &&
        event.clientX > window.innerWidth - current.edgeReserved
      ) {
        return;
      }
      startX = event.clientX;
      startY = event.clientY;
      tracking = true;
    }

    function onMove(event: PointerEvent) {
      if (!tracking) return;
      if (Math.abs(event.clientY - startY) > Math.abs(event.clientX - startX) + 12) {
        tracking = false;
      }
    }

    function onUp(event: PointerEvent) {
      if (!tracking) return;
      tracking = false;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      if (Math.abs(dx) > MIN_DRAG && Math.abs(dx) > Math.abs(dy) * 1.5) {
        config.current.onSwipe(dx);
      }
    }

    node.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      node.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [enabled, edgeOnly, edgeReserved]);

  return { ref, panHandlers: responder.panHandlers };
}
