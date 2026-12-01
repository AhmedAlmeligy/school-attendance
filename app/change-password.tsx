import { useRouter } from "expo-router";
import React, { useState } from "react";
import { Text, View } from "react-native";
import { Card, Field, PrimaryButton, Screen } from "@/components/ui";
import { useNotice } from "@/components/ConfirmDialog";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { changePassword, signedInEmployeeId } from "@/services/authService";
import { radius, spacing } from "@/theme";

/**
 * Shown after a teacher signs in with the one-time code an admin issued her:
 * the account stays on this screen until she has set her own password.
 */
export default function ChangePasswordScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useTheme();
  const notice = useNotice();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const employeeId = user?.employee_id ?? signedInEmployeeId();

  async function handleSave() {
    if (password.length < 6) {
      void notice({
        title: "كلمة المرور قصيرة",
        message: "كلمة المرور يجب أن تكون ٦ أحرف على الأقل",
      });
      return;
    }
    if (password.trim() === employeeId.trim() || password !== confirmPassword) {
      void notice({
        title: "كلمة المرور غير مناسبة",
        message:
          password.trim() === employeeId.trim()
            ? "اختاري كلمة مرور مختلفة عن رقمك الوظيفي"
            : "كلمتا المرور غير متطابقتين",
      });
      return;
    }
    setSubmitting(true);
    try {
      await changePassword(password);
      await notice({
        title: "تم تغيير كلمة المرور",
        message: "صارت كلمة المرور الجديدة هي المستخدمة في تسجيل الدخول من الآن.",
        confirmLabel: "متابعة",
      });
      router.replace(user?.user_type === "admin" ? "/(admin)" : "/(teacher)");
    } catch (error) {
      void notice({
        title: "تعذر تغيير كلمة المرور",
        message: error instanceof Error ? error.message : "حدث خطأ غير متوقع",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Screen>
      <View
        style={{
          padding: spacing.lg,
          borderRadius: radius.lg,
          backgroundColor: colors.primary,
          marginTop: spacing.sm,
          marginBottom: spacing.md,
          overflow: "hidden",
        }}
      >
        <Text style={{ color: "#FFFFFF", fontSize: 22, fontWeight: "800", textAlign: "right" }}>
          اختاري كلمة مرور جديدة
        </Text>
        <Text
          style={{
            color: "rgba(255,255,255,0.85)",
            fontSize: 13,
            textAlign: "right",
            marginTop: 6,
            lineHeight: 20,
          }}
        >
          دخلتِ برمز الدخول الذي أصدرته الإدارة. لتأمين حسابك، اختاري كلمة مرور خاصة بك
          الآن، ولا يمكنك فتح النظام قبل ذلك.
        </Text>
      </View>

      <Card>
        <View
          style={{
            padding: spacing.sm,
            marginBottom: spacing.md,
            borderRadius: radius.sm,
            backgroundColor: colors.surfaceMuted,
          }}
        >
          <Text style={{ color: colors.textMuted, fontSize: 12.5, textAlign: "right" }}>
            الرقم الوظيفي: {employeeId || "—"}
          </Text>
        </View>

        <Field
          label="كلمة المرور الجديدة *"
          placeholder="٦ أحرف على الأقل"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          returnKeyType="next"
        />
        <Field
          label="تأكيد كلمة المرور *"
          placeholder="أعيدي كتابة كلمة المرور"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
          autoCapitalize="none"
          returnKeyType="done"
          onSubmitEditing={handleSave}
        />

        <PrimaryButton
          label="حفظ كلمة المرور والمتابعة"
          onPress={handleSave}
          loading={submitting}
        />
      </Card>
    </Screen>
  );
}
