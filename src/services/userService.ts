import {
  addDoc,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { collections, db } from "@/config/firebase";
import { AppUser, AttendanceRecord, TeacherSummary, UserType } from "@/types";
import { summarizeTeacher } from "@/utils/attendanceLogic";
import { assertWritesAllowed } from "@/config/preview";

export async function getAllUsers(): Promise<AppUser[]> {
  const snapshot = await getDocs(query(collections.users(), orderBy("full_name")));
  return snapshot.docs.map((doc) => {
    const data = doc.data();
    return {
      id: doc.id,
      full_name: String(data.full_name ?? ""),
      employee_id: String(data.employee_id ?? ""),
      user_type: (data.user_type as UserType) ?? "teacher",
      created_at: data.created_at ? String(data.created_at) : undefined,
    };
  });
}

export async function getTeachers(): Promise<AppUser[]> {
  const users = await getAllUsers();
  return users.filter((user) => user.user_type === "teacher");
}

export function getTeachersWithStats(
  teachers: AppUser[],
  attendance: AttendanceRecord[]
): TeacherSummary[] {
  return teachers.map((teacher) => summarizeTeacher(teacher, attendance));
}

/**
 * Adds a new teacher profile. The teacher can then sign in with her employee
 * number; her Firebase Auth account is created on that first sign-in.
 */
export async function addTeacher(
  fullName: string,
  employeeId: string
): Promise<void> {
  assertWritesAllowed();
  const name = fullName.trim();
  const id = employeeId.trim();
  if (!name) throw new Error("يرجى إدخال الاسم");
  if (!id) throw new Error("يرجى إدخال الرقم الوظيفي");

  const existing = await getDocs(
    query(collections.users(), where("employee_id", "==", id))
  );
  if (!existing.empty) {
    throw new Error("هذا الرقم الوظيفي مسجل مسبقاً");
  }

  const now = new Date().toISOString();
  await addDoc(collections.users(), {
    full_name: name,
    employee_id: id,
    user_type: "teacher",
    created_at: now,
  });
}

/**
 * Removes a teacher profile. Historical attendance records are left untouched.
 */
export async function deleteTeacher(userId: string): Promise<void> {
  assertWritesAllowed();
  if (!userId) throw new Error("معرّف المعلمة غير صالح");
  await deleteDoc(doc(db, "users", userId));
}