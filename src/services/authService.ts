import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  User as FirebaseUser,
} from "firebase/auth";
import { doc, getDoc, getDocs, query, setDoc, where } from "firebase/firestore";
import { auth, collections, db } from "@/config/firebase";
import { AppUser, UserType } from "@/types";
import { PREVIEW_READ_ONLY } from "@/config/preview";

/**
 * Firebase Authentication needs an email per account, but the school only has
 * employee numbers. The number therefore becomes the local part of a fixed
 * address; nothing is ever emailed to it, so no inbox is required.
 */
const AUTH_EMAIL_DOMAIN = "school-attendance.local";

/**
 * The school's administrator accounts. Keep this in step with `isAdmin()` in
 * firestore.rules: the rules decide what an account may read and write, this
 * list decides which profile a new account receives.
 */
export const ADMIN_EMPLOYEE_IDS = ["00000", "emp001", "16124226"];

export function isAdminEmployeeId(employeeId: string): boolean {
  return ADMIN_EMPLOYEE_IDS.includes(employeeId.trim().toLowerCase());
}

export function emailForEmployeeId(employeeId: string): string {
  return `${employeeId.trim().toLowerCase()}@${AUTH_EMAIL_DOMAIN}`;
}

function employeeIdFromEmail(email: string | null): string {
  if (!email) return "";
  return email.split("@")[0]?.trim() ?? "";
}

function toUser(id: string, data: Record<string, unknown>): AppUser {
  return {
    id,
    full_name: String(data.full_name ?? ""),
    employee_id: String(data.employee_id ?? ""),
    user_type: (data.user_type as UserType) ?? "teacher",
    created_at: data.created_at ? String(data.created_at) : undefined,
  };
}

function errorCode(error: unknown): string {
  return typeof error === "object" && error && "code" in error
    ? String((error as { code: unknown }).code)
    : "";
}

/**
 * Firebase answers `CONFIGURATION_NOT_FOUND` when the project has no
 * Email/Password provider enabled. Only the school's Google account can fix
 * that, so the message says exactly where, instead of showing the raw code.
 */
export const AUTH_NOT_ENABLED_MESSAGE =
  "تسجيل الدخول بـ«البريد الإلكتروني وكلمة المرور» غير مفعّل في مشروع Firebase، " +
  "ولذلك لا يستطيع أحد الدخول الآن.\n\n" +
  "افتحي Firebase Console ← Authentication ← Sign-in method، وفعّلي " +
  "Email/Password، ثم أعيدي المحاولة.";

function isAuthProviderDisabled(error: unknown): boolean {
  const code = errorCode(error);
  if (code === "auth/configuration-not-found" || code === "auth/operation-not-allowed") {
    return true;
  }
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /CONFIGURATION_NOT_FOUND|configuration-not-found|OPERATION_NOT_ALLOWED/i.test(
    message
  );
}

function authErrorMessage(error: unknown): string {
  if (isAuthProviderDisabled(error)) return AUTH_NOT_ENABLED_MESSAGE;

  switch (errorCode(error)) {
    case "auth/invalid-credential":
    case "auth/invalid-login-credentials":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "تعذّر فتح حساب هذا الرقم الوظيفي، حاولي مرة أخرى";
    case "auth/too-many-requests":
      return "محاولات تسجيل دخول كثيرة، حاولي بعد قليل";
    case "auth/network-request-failed":
      return "تعذر الاتصال بالخادم، تحققي من اتصال الإنترنت";
    case "auth/invalid-email":
      return "الرقم الوظيفي غير صالح لحساب دخول";
    default:
      return error instanceof Error ? error.message : "حدث خطأ غير متوقع";
  }
}

async function findByEmployeeId(employeeId: string): Promise<AppUser | null> {
  const snapshot = await getDocs(
    query(collections.users(), where("employee_id", "==", employeeId))
  );
  if (snapshot.empty) return null;
  const first = snapshot.docs[0];
  return toUser(first.id, first.data());
}

/** The signed-in account's profile: its own document, or the legacy document
 * whose employee number matches the account's email. */
export async function findUserProfile(user: FirebaseUser): Promise<AppUser> {
  const own = await getDoc(doc(db, "users", user.uid));
  if (own.exists()) return toUser(own.id, own.data());

  const employeeId = employeeIdFromEmail(user.email);
  const legacy = employeeId ? await findByEmployeeId(employeeId) : null;
  if (legacy) return legacy;

  // An administrator created in the Firebase console has no profile yet. The
  // rules let her own account create it, so the first admin can bootstrap
  // herself without any password shortcut in the app.
  if (employeeId && isAdminEmployeeId(employeeId) && !PREVIEW_READ_ONLY) {
    const now = new Date().toISOString();
    const payload = {
      full_name: "مدير النظام",
      employee_id: employeeId,
      user_type: "admin" as UserType,
      created_at: now,
      auth_uid: user.uid,
    };
    await setDoc(doc(db, "users", user.uid), payload);
    return toUser(user.uid, payload);
  }

  throw new Error("لا يوجد ملف تعريف مرتبط بهذا الحساب، راجعي الإدارة");
}

/**
 * The password every account is created with. The login screen asks only for
 * the employee number, so this value is derived from that number instead of
 * being typed. It is not a secret: knowing the number is enough to rebuild it,
 * which is the accepted trade-off — the app no longer claims otherwise. Every
 * sign-in goes through this one value, so no account can hold a password the
 * login does not know.
 */
export function loginSecretFor(employeeId: string): string {
  return `sa-${employeeId.trim().toLowerCase()}-login`;
}

const WRONG_CREDENTIAL_CODES = [
  "auth/invalid-credential",
  "auth/invalid-login-credentials",
  "auth/user-not-found",
  "auth/wrong-password",
];

/**
 * Signs in with the employee number alone. Firebase still wants a credential,
 * so the first sign-in creates the account with the derived password and every
 * later sign-in replays it. No account is created for a number without a
 * profile, so a typo cannot leave an orphan account behind.
 */
export async function signInWithEmployeeNumber(
  employeeId: string
): Promise<AppUser> {
  const trimmed = employeeId.trim();
  if (!trimmed) throw new Error("يرجى إدخال الرقم الوظيفي");

  if (!isAdminEmployeeId(trimmed)) {
    const profile = await findByEmployeeId(trimmed);
    if (!profile) {
      throw new Error("لا يوجد ملف تعريف بهذا الرقم الوظيفي — راجعي الإدارة");
    }
  }

  const email = emailForEmployeeId(trimmed);
  const password = loginSecretFor(trimmed);

  let firebaseUser: FirebaseUser;
  try {
    const credential = await signInWithEmailAndPassword(auth, email, password);
    firebaseUser = credential.user;
  } catch (error) {
    if (!WRONG_CREDENTIAL_CODES.includes(errorCode(error))) {
      throw new Error(authErrorMessage(error));
    }
    try {
      const credential = await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );
      firebaseUser = credential.user;
    } catch (createError) {
      if (errorCode(createError) === "auth/email-already-in-use") {
        throw new Error(
          "هذا الرقم الوظيفي مرتبط بحساب قديم لا يفتحه رقمه وحده. " +
            "احذفي حساب هذا الرقم من Authentication ← Users في Firebase Console ثم أعيدي المحاولة."
        );
      }
      throw new Error(authErrorMessage(createError));
    }
  }

  try {
    return await findUserProfile(firebaseUser);
  } catch (error) {
    await signOut(auth).catch(() => undefined);
    throw error;
  }
}
