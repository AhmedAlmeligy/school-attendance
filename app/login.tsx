import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  View,
} from "react-native";
import { Card, Field, PrimaryButton, Screen, styles } from "@/components/ui";
import { useConfirm, useNotice } from "@/components/ConfirmDialog";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import {
  authenticateWithBiometrics,
  checkBiometricSupport,
  disableBiometricLogin,
  enableBiometricLogin,
  hasSavedBiometricLogin,
  savedBiometricEmployeeId,
} from "@/services/biometricService";
import { signInWithPassword } from "@/services/authService";
import { AppUser } from "@/types";
import { radius, shadows, spacing } from "@/theme";

export default function LoginScreen() {
  const router = useRouter();
  const { login } = useAuth();
  const { colors } = useTheme();
  const notice = useNotice();
  const confirm = useConfirm();
  const [employeeId, setEmployeeId] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [biometricSubmitting, setBiometricSubmitting] = useState(false);
  const [biometric, setBiometric] = useState<{ employeeId: string; label: string } | null>(
    null
  );

  useEffect(() => {
    let active = true;
    (async () => {
      const saved = await savedBiometricEmployeeId();
      if (!saved) return;
      const support = await checkBiometricSupport();
      if (!active || !support.available) return;
      setBiometric({ employeeId: saved, label: support.label });
      setEmployeeId((current) => current || saved);
    })();
    return () => {
      active = false;
    };
  }, []);

  function homeFor(user: AppUser) {
    return user.user_type === "admin" ? "/(admin)" : "/(teacher)";
  }

  /** Saved credentials keep the shortcut after the first successful sign-in. */
  async function offerBiometricLogin(user: AppUser, currentPassword: string) {
    try {
      const support = await checkBiometricSupport();
      if (!support.available) return;
      if (await hasSavedBiometricLogin()) {
        setBiometric({ employeeId: user.employee_id, label: support.label });
        return;
      }
      const accepted = await confirm({
        title: `تفعيل الدخول بـ${support.label}؟`,
        message:
          "سيُحفظ هذا الدخول على جهازك فقط، وبعدها يمكنك الدخول بالبصمة دون كتابة كلمة المرور.",
        confirmLabel: "تفعيل",
        cancelLabel: "لاحقاً",
      });
      if (!accepted) return;
      await enableBiometricLogin(user.employee_id, currentPassword);
      setBiometric({ employeeId: user.employee_id, label: support.label });
    } catch {
      // The password sign-in already succeeded; the shortcut is optional.
    }
  }

  async function handleLogin() {
    if (!employeeId.trim()) {
      void notice({ title: "بيانات ناقصة", message: "يرجى إدخال الرقم الوظيفي" });
      return;
    }
    if (!password) {
      void notice({ title: "بيانات ناقصة", message: "يرجى إدخال كلمة المرور" });
      return;
    }
    setSubmitting(true);
    try {
      const result = await signInWithPassword(employeeId, password);
      await login(result.user);
      if (result.mustChangePassword) {
        router.replace({
          pathname: "/change-password",
          params: { employeeId: result.user.employee_id },
        });
        return;
      }
      await offerBiometricLogin(result.user, password);
      router.replace(homeFor(result.user));
    } catch (error) {
      void notice({
        title: "خطأ في تسجيل الدخول",
        message: error instanceof Error ? error.message : "حدث خطأ غير متوقع",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBiometricLogin() {
    setBiometricSubmitting(true);
    try {
      const credentials = await authenticateWithBiometrics();
      if (!credentials) return;
      const result = await signInWithPassword(credentials.employeeId, credentials.password);
      await login(result.user);
      router.replace(homeFor(result.user));
    } catch (error) {
      void notice({
        title: "تعذر الدخول بالبصمة",
        message: `${
          error instanceof Error ? error.message : "حدث خطأ غير متوقع"
        }\n\nسجّلي الدخول برقمك الوظيفي وكلمة المرور.`,
      });
    } finally {
      setBiometricSubmitting(false);
    }
  }

  async function handleDisableBiometric() {
    const accepted = await confirm({
      title: "إيقاف الدخول بالبصمة؟",
      message: "سيُحذف الدخول المحفوظ من هذا الجهاز، وتبقى كلمة المرور صالحة.",
      confirmLabel: "إيقاف",
      destructive: true,
    });
    if (!accepted) return;
    await disableBiometricLogin();
    setBiometric(null);
  }

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View
          style={[
            {
              alignItems: "center",
              paddingVertical: spacing.xl,
              paddingHorizontal: spacing.lg,
              marginTop: spacing.sm,
              marginBottom: spacing.lg,
              borderRadius: radius.lg,
              backgroundColor: colors.primary,
              overflow: "hidden",
            },
            shadows.raised,
          ]}
        >
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              width: 190,
              height: 190,
              borderRadius: 95,
              backgroundColor: "rgba(255,255,255,0.07)",
              top: -70,
              left: -50,
            }}
          />
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              width: 140,
              height: 140,
              borderRadius: 70,
              backgroundColor: "rgba(255,255,255,0.06)",
              bottom: -60,
              right: -30,
            }}
          />
          <View
            style={{
              backgroundColor: "#FFFFFF",
              padding: 8,
              borderRadius: 26,
            }}
          >
            <Image
              source={require("../assets/images/icon.png")}
              style={{ width: 84, height: 84, borderRadius: 20 }}
              resizeMode="contain"
            />
          </View>
          <Text
            style={{
              color: "#FFFFFF",
              fontSize: 21,
              fontWeight: "800",
              marginTop: spacing.md,
              textAlign: "center",
            }}
          >
            مدرسة المعبيلة الشمالية
          </Text>
          <Text
            style={{
              color: "rgba(255,255,255,0.8)",
              fontSize: 13,
              marginTop: 4,
              textAlign: "center",
            }}
          >
            للتعليم الأساسي (1-9) · نظام حضور الطابور
          </Text>
        </View>

        <Text style={{ color: colors.text, fontSize: 24, fontWeight: "800", textAlign: "right" }}>
          تسجيل الدخول
        </Text>
        <Text
          style={{
            color: colors.textMuted,
            fontSize: 13,
            marginTop: 4,
            marginBottom: spacing.md,
            textAlign: "right",
            lineHeight: 20,
          }}
        >
          أدخلي رقمك الوظيفي وكلمة المرور للمتابعة إلى حسابك.
        </Text>

        <Card>
          <Field
            label="الرقم الوظيفي"
            placeholder="مثال: 16179361"
            value={employeeId}
            onChangeText={setEmployeeId}
            keyboardType="number-pad"
            autoCapitalize="none"
            returnKeyType="next"
          />

          <Field
            label="كلمة المرور"
            placeholder="أدخلي كلمة المرور"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            returnKeyType="done"
            onSubmitEditing={handleLogin}
          />

          <Text
            style={{
              color: colors.textMuted,
              fontSize: 11.5,
              textAlign: "right",
              lineHeight: 18,
              marginBottom: spacing.xs,
            }}
          >
            إن كان لديك حساب قديم: اكتبي رقمك الوظيفي في الحقلين معاً، وسيُطلب منك
            اختيار كلمة مرور جديدة.
          </Text>

          <PrimaryButton
            label="تسجيل الدخول"
            onPress={handleLogin}
            loading={submitting}
          />
        </Card>

        {biometric ? (
          <View
            style={[
              {
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
                padding: spacing.sm,
                marginBottom: spacing.sm,
              },
              shadows.card,
            ]}
          >
            <Pressable
              accessibilityRole="button"
              onPress={handleBiometricLogin}
              disabled={biometricSubmitting}
              style={({ pressed }) => ({
                paddingVertical: 13,
                borderRadius: radius.sm,
                backgroundColor: colors.primarySoft,
                alignItems: "center",
                opacity: pressed || biometricSubmitting ? 0.7 : 1,
              })}
            >
              <Text style={{ color: colors.primary, fontWeight: "800", fontSize: 14 }}>
                {biometric.label === "بصمة الوجه" ? "🙂 الدخول ببصمة الوجه" : "👆 الدخول ببصمة الإصبع"}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>
                مسجّل للرقم الوظيفي {biometric.employeeId}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={handleDisableBiometric}
              style={({ pressed }) => ({
                alignItems: "center",
                paddingVertical: 8,
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <Text style={{ color: colors.textMuted, fontSize: 11.5, fontWeight: "600" }}>
                إيقاف الدخول بالبصمة
              </Text>
            </Pressable>
          </View>
        ) : null}

        <Pressable
          onPress={() => router.push("/register")}
          style={({ pressed }) => ({
            marginTop: spacing.xs,
            paddingVertical: 13,
            borderRadius: radius.sm,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface,
            alignItems: "center",
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Text style={{ color: colors.primary, fontWeight: "700", fontSize: 13 }}>
            ➕ إنشاء حساب جديد للمعلمة
          </Text>
        </Pressable>

        <Text
          style={{
            color: colors.textMuted,
            fontSize: 10.5,
            textAlign: "center",
            marginTop: spacing.lg,
          }}
        >
          الإصدار 1.0.4 · مدرسة المعبيلة الشمالية
        </Text>
      </KeyboardAvoidingView>
    </Screen>
  );
}
