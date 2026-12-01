import {
  createUserWithEmailAndPassword,
  deleteUser,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  User as FirebaseUser,
} from "firebase/auth";
import {
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { auth, collections, db } from "@/config/firebase";
import { AppUser, UserType } from "@/types";
import { assertWritesAllowed } from "@/config/preview";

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

/** The employee number of the signed-in account, for screens without a user. */
export function signedInEmployeeId(): string {
  return employeeIdFromEmail(auth.currentUser?.email ?? null);
}

/**
 * Accounts that existed before Firebase Authentication had no password at all.
 * Their employee number is the first password. Firebase requires six
 * characters, so a shorter number (the admin number `00000`) is padded with
 * zeros; the teacher still types only her own number.
 */
export function initialPasswordFor(employeeId: string): string {
  const id = employeeId.trim();
  return id.length >= 6 ? id : id.padEnd(6, "0");
}

function isInitialPassword(password: string, employeeId: string): boolean {
  const typed = password.trim();
  const id = employeeId.trim();
  if (!typed || !id) return false;
  return typed === id || typed === initialPasswordFor(id);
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

function authErrorMessage(error: unknown): string {
  switch (errorCode(error)) {
    case "auth/invalid-credential":
    case "auth/invalid-login-credentials":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "الرقم الوظيفي أو كلمة المرور غير صحيحة";
    case "auth/too-many-requests":
      return "محاولات تسجيل دخول كثيرة، حاولي بعد قليل";
    case "auth/network-request-failed":
      return "تعذر الاتصال بالخادم، تحققي من اتصال الإنترنت";
    case "auth/operation-not-allowed":
      return "تسجيل الدخول غير مفعّل في Firebase — يجب تفعيل Email/Password من وحدة التحكم";
    case "auth/email-already-in-use":
      return "هذا الرقم الوظيفي لديه حساب بالفعل";
    case "auth/weak-password":
      return "كلمة المرور قصيرة جداً (٦ أحرف على الأقل)";
    case "auth/invalid-email":
      return "الرقم الوظيفي غير صالح لحساب دخول";
    case "auth/requires-recent-login":
      return "انتهت صلاحية الجلسة، سجّلي الدخول مرة أخرى ثم أعيدي المحاولة";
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
  if (!legacy) {
    throw new Error("لا يوجد ملف تعريف مرتبط بهذا الحساب، راجعي الإدارة");
  }
  return legacy;
}

export interface SignInResult {
  user: AppUser;
  /** The teacher signed in with her employee number and must set a password. */
  mustChangePassword: boolean;
}

/**
 * A teacher whose profile predates Firebase Authentication has no password
 * yet. Creating her account on her first attempt keeps the migration in the
 * app: she types her employee number once and is then forced to change it.
 */
async function activateLegacyAccount(employeeId: string): Promise<FirebaseUser> {
  let credential;
  try {
    credential = await createUserWithEmailAndPassword(
      auth,
      emailForEmployeeId(employeeId),
      initialPasswordFor(employeeId)
    );
  } catch (error) {
    if (errorCode(error) === "auth/email-already-in-use") {
      throw new Error(
        "هذا الرقم الوظيفي مسجّل بكلمة مرور أخرى — أدخلي كلمة المرور الخاصة بك أو راجعي الإدارة"
      );
    }
    throw new Error(authErrorMessage(error));
  }

  const now = new Date().toISOString();
  const uid = credential.user.uid;

  try {
    const existing = await findByEmployeeId(employeeId);
    if (existing) {
      await updateDoc(doc(db, "users", existing.id), {
        auth_uid: uid,
        updated_at: now,
      });
      return credential.user;
    }

    if (isAdminEmployeeId(employeeId)) {
      await setDoc(doc(db, "users", uid), {
        full_name: "مدير النظام",
        employee_id: employeeId,
        user_type: "admin" as UserType,
        created_at: now,
        auth_uid: uid,
      });
      return credential.user;
    }
  } catch (error) {
    // Leave no half-linked account behind if the profile step fails.
    await signOut(auth).catch(() => undefined);
    throw error;
  }

  // No profile and not an admin: this number does not belong to the school, so
  // the account just created is removed again rather than left orphaned.
  await deleteUser(credential.user).catch(() => undefined);
  await signOut(auth).catch(() => undefined);
  throw new Error(
    "هذا الرقم الوظيفي غير موجود في النظام — استخدمي «إنشاء حساب جديد» أولاً"
  );
}

export async function signInWithPassword(
  employeeId: string,
  password: string
): Promise<SignInResult> {
  const trimmed = employeeId.trim();
  if (!trimmed) throw new Error("يرجى إدخال الرقم الوظيفي");
  if (!password) throw new Error("يرجى إدخال كلمة المرور");

  const usingInitialPassword = isInitialPassword(password, trimmed);
  let firebaseUser: FirebaseUser;

  try {
    const credential = await signInWithEmailAndPassword(
      auth,
      emailForEmployeeId(trimmed),
      password
    );
    firebaseUser = credential.user;
  } catch (error) {
    const code = errorCode(error);
    const accountMissing =
      usingInitialPassword &&
      (code === "auth/invalid-credential" ||
        code === "auth/invalid-login-credentials" ||
        code === "auth/user-not-found");
    if (!accountMissing) throw new Error(authErrorMessage(error));
    firebaseUser = await activateLegacyAccount(trimmed);
  }

  try {
    const user = await findUserProfile(firebaseUser);
    return { user, mustChangePassword: usingInitialPassword };
  } catch (error) {
    // Do not leave a half-signed-in session without a profile behind.
    await signOut(auth).catch(() => undefined);
    throw error;
  }
}

/** Replaces the password of the signed-in account (forced for new/legacy ones). */
export async function changePassword(newPassword: string): Promise<void> {
  const current = auth.currentUser;
  if (!current) throw new Error("انتهت الجلسة، يرجى تسجيل الدخول من جديد");
  if (newPassword.length < 6) {
    throw new Error("كلمة المرور يجب أن تكون ٦ أحرف على الأقل");
  }
  const employeeId = signedInEmployeeId();
  if (employeeId && newPassword.trim().toLowerCase() === employeeId) {
    throw new Error("اختاري كلمة مرور مختلفة عن رقمك الوظيفي");
  }
  if (employeeId && newPassword.trim() === initialPasswordFor(employeeId)) {
    throw new Error("اختاري كلمة مرور مختلفة عن رقمك الوظيفي");
  }
  try {
    await updatePassword(current, newPassword);
  } catch (error) {
    throw new Error(authErrorMessage(error));
  }
}

export async function registerTeacher(
  fullName: string,
  employeeId: string,
  password: string
): Promise<AppUser> {
  assertWritesAllowed();
  const name = fullName.trim();
  const trimmed = employeeId.trim();
  if (!trimmed) throw new Error("يرجى إدخال الرقم الوظيفي");
  if (!name) throw new Error("يرجى إدخال الاسم الكامل");
  if (password.length < 6) throw new Error("كلمة المرور يجب أن تكون ٦ أحرف على الأقل");

  let credential;
  try {
    credential = await createUserWithEmailAndPassword(
      auth,
      emailForEmployeeId(trimmed),
      password
    );
  } catch (error) {
    throw new Error(authErrorMessage(error));
  }

  const now = new Date().toISOString();
  const uid = credential.user.uid;

  // Teachers who already have a profile keep it; the account is simply linked.
  const existing = await findByEmployeeId(trimmed);
  if (existing) {
    await updateDoc(doc(db, "users", existing.id), {
      auth_uid: uid,
      updated_at: now,
    });
    return existing;
  }

  const payload = {
    full_name: name,
    employee_id: trimmed,
    user_type: (isAdminEmployeeId(trimmed) ? "admin" : "teacher") as UserType,
    created_at: now,
    auth_uid: uid,
  };
  await setDoc(doc(db, "users", uid), payload);
  return { id: uid, ...payload };
}
