import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

/**
 * Biometric login is a shortcut over the normal password login: the credential
 * that last signed in is kept in the OS keystore, and reading it is only
 * allowed after the device's own fingerprint/face check succeeds. Firebase has
 * no biometric provider, so the stored password is replayed to Firebase.
 *
 * Both native modules are looked up at runtime because the web build has
 * neither; on the web the feature simply reports itself unavailable.
 */
const CREDENTIAL_KEY = "biometric_credentials_v1";
const MARKER_KEY = "biometric_enabled_v1";

type LocalAuthenticationModule = typeof import("expo-local-authentication");
type SecureStoreModule = typeof import("expo-secure-store");

function localAuthentication(): LocalAuthenticationModule | null {
  if (Platform.OS === "web") return null;
  try {
    return require("expo-local-authentication") as LocalAuthenticationModule;
  } catch {
    return null;
  }
}

function secureStore(): SecureStoreModule | null {
  if (Platform.OS === "web") return null;
  try {
    return require("expo-secure-store") as SecureStoreModule;
  } catch {
    return null;
  }
}

export interface BiometricAvailability {
  available: boolean;
  /** Which prompt wording to show: the device's face or fingerprint reader. */
  kind: "fingerprint" | "face";
  label: string;
}

export async function checkBiometricSupport(): Promise<BiometricAvailability> {
  const unavailable: BiometricAvailability = {
    available: false,
    kind: "fingerprint",
    label: "بصمة الإصبع",
  };
  const localAuth = localAuthentication();
  if (!localAuth || !secureStore()) return unavailable;
  try {
    const [hasHardware, enrolled, types] = await Promise.all([
      localAuth.hasHardwareAsync(),
      localAuth.isEnrolledAsync(),
      localAuth.supportedAuthenticationTypesAsync(),
    ]);
    const face = types.includes(
      localAuth.AuthenticationType.FACIAL_RECOGNITION
    );
    return {
      available: hasHardware && enrolled,
      kind: face ? "face" : "fingerprint",
      label: face ? "بصمة الوجه" : "بصمة الإصبع",
    };
  } catch {
    return unavailable;
  }
}

/** Whether a previous session left a saved credential on this device. */
export async function hasSavedBiometricLogin(): Promise<boolean> {
  try {
    return Boolean(await AsyncStorage.getItem(MARKER_KEY));
  } catch {
    return false;
  }
}

export async function savedBiometricEmployeeId(): Promise<string> {
  try {
    const raw = await AsyncStorage.getItem(MARKER_KEY);
    if (!raw) return "";
    const parsed = JSON.parse(raw) as { employeeId?: string };
    return String(parsed.employeeId ?? "");
  } catch {
    return "";
  }
}

export async function enableBiometricLogin(
  employeeId: string,
  password: string
): Promise<void> {
  const store = secureStore();
  if (!store) throw new Error("الدخول بالبصمة غير متاح في نسخة الويب");
  await store.setItemAsync(
    CREDENTIAL_KEY,
    JSON.stringify({ employeeId, password }),
    { keychainAccessible: store.AFTER_FIRST_UNLOCK }
  );
  await AsyncStorage.setItem(MARKER_KEY, JSON.stringify({ employeeId }));
}

export async function disableBiometricLogin(): Promise<void> {
  const store = secureStore();
  try {
    await store?.deleteItemAsync(CREDENTIAL_KEY);
  } catch {
    // A missing key is the same outcome as a deleted one.
  }
  await AsyncStorage.removeItem(MARKER_KEY).catch(() => undefined);
}

export interface BiometricCredentials {
  employeeId: string;
  password: string;
}

/**
 * Asks for the device check, then returns the saved credential. Returns null
 * when the teacher cancels the prompt, so callers can stay silent.
 */
export async function authenticateWithBiometrics(): Promise<BiometricCredentials | null> {
  const localAuth = localAuthentication();
  const store = secureStore();
  if (!localAuth || !store) throw new Error("الدخول بالبصمة غير متاح في نسخة الويب");

  const result = await localAuth.authenticateAsync({
    promptMessage: "تسجيل الدخول إلى نظام الحضور",
    cancelLabel: "إلغاء",
    fallbackLabel: "استخدام كلمة المرور",
  });
  if (!result.success) return null;

  const raw = await store.getItemAsync(CREDENTIAL_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as BiometricCredentials;
    if (!parsed.employeeId || !parsed.password) return null;
    return parsed;
  } catch {
    return null;
  }
}
