import { useRouter } from "expo-router";
import { useCallback } from "react";
import { useConfirm } from "@/components/ConfirmDialog";
import { useAuth } from "@/context/AuthContext";

/** Confirms, then clears the session and returns to the login screen. */
export function useLogout() {
  const router = useRouter();
  const confirm = useConfirm();
  const { logout } = useAuth();

  return useCallback(async () => {
    const confirmed = await confirm({
      title: "تسجيل الخروج",
      message: "هل تريدين تسجيل الخروج من التطبيق؟",
      confirmLabel: "تسجيل الخروج",
      cancelLabel: "إلغاء",
      destructive: true,
    });
    if (!confirmed) return;
    await logout();
    router.replace("/login");
  }, [confirm, logout, router]);
}
