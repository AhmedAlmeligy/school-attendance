import { useRouter } from "expo-router";
import React, { useState } from "react";
import { Text, View } from "react-native";
import { Card, Field, GhostButton, PrimaryButton, Screen } from "@/components/ui";
import { useNotice } from "@/components/ConfirmDialog";
import { PREVIEW_READ_ONLY, ReadOnlyPreviewError } from "@/config/preview";
import { useTheme } from "@/context/ThemeContext";
import { registerTeacher } from "@/services/authService";
import { radius, spacing } from "@/theme";

export default function RegisterScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const notice = useNotice();
  const [fullName, setFullName] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleCreateAccount() {
    if (!employeeId.trim()) {
      void notice({ title: "بيانات ناقصة", message: "يرجى إدخال الرقم الوظيفي" });
      return;
    }
    if (!fullName.trim()) {
      void notice({ title: "بيانات ناقصة", message: "يرجى إدخال الاسم الكامل" });
      return;
    }
    if (password.length < 6) {
      void notice({
        title: "كلمة المرور قصيرة",
        message: "كلمة المرور يجب أن تكون ٦ أحرف على الأقل",
      });
      return;
    }
    if (password !== confirmPassword) {
      void notice({
        title: "كلمتا المرور غير متطابقتين",
        message: "أعيدي كتابة كلمة المرور في الحقل الثاني",
      });
      return;
    }
    setSubmitting(true);
    try {
      await registerTeacher(fullName, employeeId, password);
      await notice({
        title: "تم إنشاء الحساب بنجاح",
        message: "يمكنك الآن تسجيل الدخول بالرقم الوظيفي وكلمة المرور",
        confirmLabel: "تسجيل الدخول",
      });
      router.replace("/login");
    } catch (error) {
      void notice({
        title:
          error instanceof ReadOnlyPreviewError
            ? "إنشاء الحساب غير متاح في المعاينة"
            : "خطأ في إنشاء الحساب",
        message:
          error instanceof ReadOnlyPreviewError
            ? "نسخة الويب معاينة للقراءة فقط ولا تحفظ أي بيانات. أنشئي الحساب من تطبيق الأندرويد."
            : error instanceof Error
              ? error.message
              : "حدث خطأ غير متوقع",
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
          إنشاء حساب جديد
        </Text>
        <Text
          style={{
            color: "rgba(255,255,255,0.82)",
            fontSize: 13,
            textAlign: "right",
            marginTop: 4,
            lineHeight: 19,
          }}
        >
          حساب معلمة جديدة في نظام حضور الطابور
        </Text>
      </View>

      <Card>
        <Field
          label="الاسم الكامل *"
          placeholder="أدخلي اسمك الكامل"
          value={fullName}
          onChangeText={setFullName}
          returnKeyType="next"
        />
        <Field
          label="الرقم الوظيفي *"
          placeholder="أدخلي رقمك الوظيفي"
          value={employeeId}
          onChangeText={setEmployeeId}
          autoCapitalize="none"
          keyboardType="number-pad"
          returnKeyType="next"
        />
        <Field
          label="كلمة المرور *"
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
          onSubmitEditing={handleCreateAccount}
        />

        <PrimaryButton
          label="إنشاء الحساب"
          onPress={handleCreateAccount}
          loading={submitting}
        />
      </Card>

      {PREVIEW_READ_ONLY ? (
        <View
          style={{
            padding: spacing.sm,
            marginBottom: spacing.xs,
            borderRadius: radius.sm,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surfaceMuted,
          }}
        >
          <Text style={{ color: colors.textMuted, fontSize: 11.5, textAlign: "right", lineHeight: 18 }}>
            نسخة الويب معاينة للقراءة فقط، لذلك لا يمكن إنشاء حساب من هنا. إنشاء الحساب
            يعمل من تطبيق الأندرويد.
          </Text>
        </View>
      ) : null}

      <Text
        style={{
          color: colors.textMuted,
          fontSize: 11.5,
          textAlign: "center",
          marginBottom: spacing.xs,
          lineHeight: 18,
        }}
      >
        بعد إنشاء الحساب يمكنك تسجيل الدخول برقمك الوظيفي وكلمة المرور
      </Text>
      <GhostButton label="العودة إلى تسجيل الدخول" onPress={() => router.replace("/login")} />
    </Screen>
  );
}
