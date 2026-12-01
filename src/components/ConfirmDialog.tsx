import React, { createContext, useCallback, useContext, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "@/context/ThemeContext";
import { radius, shadows, spacing } from "@/theme";

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

export interface NoticeOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
}

type DialogRequest = ConfirmOptions & {
  /** Notices only acknowledge; confirms also offer a cancel button. */
  cancellable: boolean;
  resolve: (confirmed: boolean) => void;
};

type OpenDialog = (options: ConfirmOptions, cancellable: boolean) => Promise<boolean>;

const DialogContext = createContext<OpenDialog | undefined>(undefined);

function useOpenDialog(): OpenDialog {
  const open = useContext(DialogContext);
  if (!open) throw new Error("useConfirm/useNotice must be used inside ConfirmProvider");
  return open;
}

/**
 * Asks the user to confirm an action. Uses an in-app dialog because
 * react-native-web's Alert.alert is a no-op.
 */
export function useConfirm() {
  const open = useOpenDialog();
  return useCallback(
    (options: ConfirmOptions) => open(options, true),
    [open]
  );
}

/** One-button message. The replacement for `Alert.alert` on the web build. */
export function useNotice() {
  const open = useOpenDialog();
  return useCallback(
    async (options: NoticeOptions) => {
      await open(options, false);
    },
    [open]
  );
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const [request, setRequest] = useState<DialogRequest | null>(null);

  const open = useCallback<OpenDialog>(
    (options, cancellable) =>
      new Promise<boolean>((resolve) =>
        setRequest({ ...options, cancellable, resolve })
      ),
    []
  );

  const settle = (confirmed: boolean) => {
    request?.resolve(confirmed);
    setRequest(null);
  };

  return (
    <DialogContext.Provider value={open}>
      {children}
      <Modal
        visible={request !== null}
        transparent
        animationType="fade"
        onRequestClose={() => settle(false)}
        statusBarTranslucent
      >
        {request ? (
          <View style={styles.overlay}>
            <Pressable
              accessibilityLabel="إغلاق"
              onPress={() => settle(false)}
              style={styles.backdrop}
            />
            <View
              style={[
                styles.dialog,
                shadows.raised,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.title, { color: colors.text }]}>{request.title}</Text>
              {request.message ? (
                <Text style={[styles.message, { color: colors.textMuted }]}>
                  {request.message}
                </Text>
              ) : null}
              <View style={styles.actions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => settle(true)}
                  style={({ pressed }) => [
                    styles.button,
                    {
                      backgroundColor: request.destructive ? colors.absent : colors.primary,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.buttonLabel, { color: colors.textInverse }]}>
                    {request.confirmLabel ?? (request.cancellable ? "تأكيد" : "حسناً")}
                  </Text>
                </Pressable>
                {request.cancellable ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => settle(false)}
                    style={({ pressed }) => [
                      styles.button,
                      {
                        backgroundColor: colors.surfaceMuted,
                        borderColor: colors.border,
                        opacity: pressed ? 0.7 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.buttonLabel, { color: colors.text }]}>
                      {request.cancelLabel ?? "إلغاء"}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </View>
        ) : null}
      </Modal>
    </DialogContext.Provider>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(9, 12, 20, 0.45)",
  },
  dialog: {
    width: "100%",
    maxWidth: 340,
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
  },
  title: { fontSize: 15.5, fontWeight: "800", textAlign: "right" },
  message: {
    fontSize: 13,
    lineHeight: 21,
    marginTop: spacing.xs,
    textAlign: "right",
  },
  actions: {
    flexDirection: "row-reverse",
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  button: {
    flex: 1,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: "transparent",
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonLabel: { fontSize: 13, fontWeight: "700" },
});
