import { getDocs, orderBy, query } from "firebase/firestore";
import { collections } from "@/config/firebase";
import { AppUser, AttendanceRecord, TeacherSummary, UserType } from "@/types";
import { summarizeTeacher } from "@/utils/attendanceLogic";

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
      auth_uid: data.auth_uid ? String(data.auth_uid) : undefined,
      must_change_password: data.must_change_password === true,
      login_code_expires_at: data.login_code_expires_at
        ? String(data.login_code_expires_at)
        : undefined,
      login_code_used_at: data.login_code_used_at
        ? String(data.login_code_used_at)
        : undefined,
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
