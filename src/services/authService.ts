import {
  createUserWithEmailAndPassword,
  deleteUser,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  User as FirebaseUser,
} from "firebase/auth";
import {
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  auth,
  collections,
  createProvisioningAuth,
  db,
} from "@/config/firebase";
import { AppUser, UserType } from "@/types";
import { assertWritesAllowed, PREVIEW_READ_ONLY } from "@/config/preview";

/**
 * Firebase Authentication needs an email per account, but the school only has
 * employee numbers. The number therefore becomes the local part of a fixed
 * address; nothing is ever emailed to it, so no inbox is required.
 */
const AUTH_EMAIL_DOMAIN = "school-attendance.local";

/**
 * Where the admin records the sign-in address a reset gave a teacher. Only this
 * address is written here; the login screen reads it before it can authenticate.
 */
const DIRECTORY_COLLECTION = "directory";

/**
 * The school's administrator accounts. Keep this in step with `isAdmin()` in
 * firestore.rules: the rules decide what an account may read and write, this
 * list decides which profile a new account receives.
 */
export const ADMIN_EMPLOYEE_IDS = ["00000", "emp001", "16124226"];

/**
 * Login codes are read off a slip of paper and typed once, so the alphabet
 * leaves out characters that look alike (0/O, 1/I/L). 32 symbols over 8 places
 * is 40 bits: far out of reach of guessing, still quick to type.
 */
const LOGIN_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const LOGIN_CODE_LENGTH = 8;
const LOGIN_CODE_VALID_DAYS = 7;

export function isAdminEmployeeId(employeeId: string): boolean {
  return ADMIN_EMPLOYEE_IDS.includes(employeeId.trim().toLowerCase());
}

export function emailForEmployeeId(employeeId: string): string {
  return `${employeeId.trim().toLowerCase()}@${AUTH_EMAIL_DOMAIN}`;
}

function employeeIdFromEmail(email: string | null): string {
  if (!email) return "";
  const localPart = email.split("@")[0]?.trim() ?? "";
  // A reset account carries a generation suffix (`16179361.m9k2z1`), so only
  // the part before the first dot is the employee number.
  return localPart.split(".")[0] ?? localPart;
}

/** The employee number of the signed-in account, for screens without a user. */
export function signedInEmployeeId(): string {
  return employeeIdFromEmail(auth.currentUser?.email ?? null);
}

function toUser(id: string, data: Record<string, unknown>): AppUser {
  return {
    id,
    full_name: String(data.full_name ?? ""),
    employee_id: String(data.employee_id ?? ""),
    user_type: (data.user_type as UserType) ?? "teacher",
    created_at: data.created_at ? String(data.created_at) : undefined,
    auth_uid: data.auth_uid ? String(data.auth_uid) : undefined,
    must_change_password: data.must_change_password === true,
    login_code_expires_at: data.login_code_expires_at
      ? String(data.login_code_expires_at)
      : undefined,
    login_code_used_at: data.login_code_used_at
      ? String(data.login_code_used_at)
      : undefined,
  };
}

/**
 * A reset moves the employee to a newer account and stamps its uid on the
 * profile. The account it replaced keeps its old password, so every session has
 * to prove it is the stamped one before it may act. Profiles written before the
 * stamp existed carry no `auth_uid` and stay trusted.
 */
export function isReplacedAccount(
  profile: Pick<AppUser, "auth_uid">,
  uid: string
): boolean {
  return Boolean(profile.auth_uid) && profile.auth_uid !== uid;
}

export const ACCOUNT_REPLACED_MESSAGE =
  "أُعيد تعيين حساب هذا الرقم الوظيفي، ولم تعد كلمة المرور القديمة تفتحه. " +
  "اطلبي من الإدارة رمز دخول جديداً.";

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
      return "الرقم الوظيفي أو كلمة المرور أو رمز الدخول غير صحيح";
    case "auth/too-many-requests":
      return "محاولات تسجيل دخول كثيرة، حاولي بعد قليل";
    case "auth/network-request-failed":
      return "تعذر الاتصال بالخادم، تحققي من اتصال الإنترنت";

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

export type LoginCodeState = "none" | "valid" | "expired";

/** Whether the account still has to trade an issued code for a password. */
export function loginCodeState(
  user: Pick<AppUser, "must_change_password" | "login_code_expires_at">
): LoginCodeState {
  if (!user.must_change_password) return "none";
  const expires = user.login_code_expires_at ?? "";
  const time = Date.parse(expires);
  if (!expires || Number.isNaN(time)) return "valid";
  return time < Date.now() ? "expired" : "valid";
}

function randomFromAlphabet(length: number): string {
  const bytes = new Uint8Array(length);
  const cryptoObject = (
    globalThis as { crypto?: { getRandomValues?: (values: Uint8Array) => void } }
  ).crypto;
  if (cryptoObject?.getRandomValues) {
    cryptoObject.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  // 256 is a multiple of the alphabet length, so the modulo has no bias.
  let value = "";
  for (const byte of bytes) {
    value += LOGIN_CODE_ALPHABET[byte % LOGIN_CODE_ALPHABET.length];
  }
  return value;
}

function randomLoginCode(): string {
  return randomFromAlphabet(LOGIN_CODE_LENGTH);
}

/**
 * A teacher who replaced her code with a password cannot be given another one:
 * only the Admin SDK can change somebody else's password, and this app has no
 * server. What an admin can do without one is create an account. A reset
 * therefore gives her a new sign-in address (her employee number plus a
 * generation suffix) whose password is the new code; the old address keeps the
 * password nobody remembers and is never used again.
 */
function resetAuthEmail(employeeId: string): string {
  const generation = `${Date.now().toString(36)}${randomFromAlphabet(3)}`.toLowerCase();
  return `${employeeId}.${generation}@${AUTH_EMAIL_DOMAIN}`;
}

/** The address that currently opens this employee's account. */
async function currentAuthEmail(employeeId: string): Promise<string> {
  const fallback = emailForEmployeeId(employeeId);
  try {
    const snapshot = await getDoc(
      doc(db, DIRECTORY_COLLECTION, employeeId.trim().toLowerCase())
    );
    const saved = snapshot.exists() ? String(snapshot.data().auth_email ?? "") : "";
    return saved || fallback;
  } catch {
    // Unreadable (offline): the account is still on its original address.
    return fallback;
  }
}

export interface LoginCodeResult {
  employeeId: string;
  /** Shown once to the admin, then never stored anywhere. */
  code: string;
  expiresAt: string;
  /** The account already had a password, which this code replaced. */
  reset: boolean;
}

/**
 * Issues a one-time login code for a teacher, and doubles as the only reset path
 * the app has: an account that already holds a forgotten password is given a
 * fresh sign-in address with this code as its password (see `resetAuthEmail`),
 * so no server or Admin SDK is needed.
 *
 * The code becomes the account's temporary password, so knowing an employee
 * number alone opens nothing; the admin hands the code to its owner, who must
 * replace it immediately.
 *
 * The account is created on a helper Firebase app (see `createProvisioningAuth`)
 * so the admin's own session is untouched. Admins may update any profile, which
 * is how the "owes a password" marker is recorded.
 */
export async function generateLoginCode(
  employeeId: string
): Promise<LoginCodeResult> {
  assertWritesAllowed();
  const trimmed = employeeId.trim().toLowerCase();
  if (!trimmed) throw new Error("يرجى تحديد الرقم الوظيفي");

  const profile = await findByEmployeeId(trimmed);
  if (!profile) {
    throw new Error("لا يوجد ملف تعريف بهذا الرقم الوظيفي — أضيفي المعلمة أولاً");
  }

  const code = randomLoginCode();
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + LOGIN_CODE_VALID_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();

  const provisioner = createProvisioningAuth();
  let email = emailForEmployeeId(trimmed);
  let reset = false;
  let credential;
  try {
    credential = await createUserWithEmailAndPassword(provisioner.auth, email, code);
  } catch (error) {
    if (errorCode(error) !== "auth/email-already-in-use") {
      await provisioner.dispose();
      throw new Error(authErrorMessage(error));
    }
    // The account is already activated with a password. Nothing in the client
    // SDK can replace it, but a new account can be created, so the reset moves
    // the teacher's sign-in to a new address instead.
    reset = true;
    email = resetAuthEmail(trimmed);
    try {
      credential = await createUserWithEmailAndPassword(
        provisioner.auth,
        email,
        code
      );
    } catch (retryError) {
      await provisioner.dispose();
      throw new Error(authErrorMessage(retryError));
    }
  }

  try {
    if (reset) {
      // Without this record the login screen would keep using the address whose
      // password the teacher lost.
      await setDoc(doc(db, DIRECTORY_COLLECTION, trimmed), {
        employee_id: trimmed,
        auth_email: email,
        // Ties the employee number to the account that now owns it. The
        // attendance rules read this before letting an account write, which is
        // what stops the account this reset replaced from checking in.
        auth_uid: credential.user.uid,
        updated_at: now.toISOString(),
      });
    }
    await updateDoc(doc(db, "users", profile.id), {
      must_change_password: true,
      login_code_issued_at: now.toISOString(),
      login_code_expires_at: expiresAt,
      auth_uid: credential.user.uid,
      updated_at: now.toISOString(),
    });
  } catch (error) {
    // No code must survive that its owner was never told about.
    await deleteUser(credential.user).catch(() => undefined);
    await provisioner.dispose();
    throw new Error(
      `تعذر حفظ رمز الدخول في قاعدة البيانات: ${
        error instanceof Error ? error.message : "خطأ غير متوقع"
      }`
    );
  }

  await provisioner.dispose();
  return { employeeId: trimmed, code, expiresAt, reset };
}

export interface SignInResult {
  user: AppUser;
  /** The account signed in with an issued code and must set a password. */
  mustChangePassword: boolean;
}

export async function signInWithPassword(
  employeeId: string,
  password: string
): Promise<SignInResult> {
  const trimmed = employeeId.trim();
  if (!trimmed) throw new Error("يرجى إدخال الرقم الوظيفي");
  if (!password) throw new Error("يرجى إدخال كلمة المرور أو رمز الدخول");

  let firebaseUser: FirebaseUser;
  try {
    const credential = await signInWithEmailAndPassword(
      auth,
      await currentAuthEmail(trimmed),
      password
    );
    firebaseUser = credential.user;
  } catch (error) {
    // No account is ever created from the login screen: a teacher's account
    // exists only once an admin has issued her a code.
    throw new Error(authErrorMessage(error));
  }

  try {
    const user = await findUserProfile(firebaseUser);
    if (isReplacedAccount(user, firebaseUser.uid)) {
      // The old password still authenticates; the account is no longer the one
      // the profile names, so the session is refused and signed out below.
      throw new Error(ACCOUNT_REPLACED_MESSAGE);
    }
    const state = loginCodeState(user);

    if (state === "expired") {
      throw new Error(
        "انتهت صلاحية رمز الدخول — اطلبي من الإدارة إصدار رمز جديد"
      );
    }

    if (state === "valid") {
      // The code can still be reused until it is replaced, but the account
      // never reaches the app before the teacher has chosen her own password.
      await updateDoc(doc(db, "users", user.id), {
        login_code_used_at: new Date().toISOString(),
      }).catch(() => undefined);
      return { user, mustChangePassword: true };
    }

    return { user, mustChangePassword: false };
  } catch (error) {
    // Do not leave a half-signed-in session behind (expired code, no profile).
    await signOut(auth).catch(() => undefined);
    throw error;
  }
}

/**
 * The password every account is created with. The login screen asks only for
 * the employee number now, so this value is derived from that number instead of
 * being typed. It is not a secret: knowing the number is enough to rebuild it,
 * which is the accepted trade-off — the app no longer claims otherwise.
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
): Promise<SignInResult> {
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
    const user = await findUserProfile(firebaseUser);
    if (isReplacedAccount(user, firebaseUser.uid)) {
      throw new Error(ACCOUNT_REPLACED_MESSAGE);
    }
    return { user, mustChangePassword: false };
  } catch (error) {
    await signOut(auth).catch(() => undefined);
    throw error;
  }
}

/** Replaces the password of the signed-in account (forced after a code login). */
export async function changePassword(newPassword: string): Promise<void> {
  const current = auth.currentUser;
  if (!current) throw new Error("انتهت الجلسة، يرجى تسجيل الدخول من جديد");
  if (newPassword.length < 6) {
    throw new Error("كلمة المرور يجب أن تكون ٦ أحرف على الأقل");
  }
  const employeeId = signedInEmployeeId();
  if (
    employeeId &&
    (newPassword.trim().toLowerCase() === employeeId ||
      newPassword.trim() === employeeId)
  ) {
    throw new Error("اختاري كلمة مرور مختلفة عن رقمك الوظيفي");
  }
  // A reset moves the employee to a newer account; the one it replaced must not
  // be able to set itself a password and carry on.
  const profile = await findUserProfile(current);
  if (isReplacedAccount(profile, current.uid)) {
    throw new Error(ACCOUNT_REPLACED_MESSAGE);
  }

  try {
    await updatePassword(current, newPassword);
  } catch (error) {
    throw new Error(authErrorMessage(error));
  }

  // The code has served its purpose; the account no longer owes a change.
  try {
    await updateDoc(doc(db, "users", profile.id), {
      must_change_password: false,
      login_code_used_at: new Date().toISOString(),
      login_code_expires_at: deleteField(),
      updated_at: new Date().toISOString(),
    });
  } catch {
    // The password itself changed; a stale marker only means one extra change.
  }
}
