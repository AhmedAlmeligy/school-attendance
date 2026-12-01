import {
  addDoc,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import { collections } from "@/config/firebase";
import { AppNotification, AppUser } from "@/types";
import { assertWritesAllowed } from "@/config/preview";

type NotificationType = AppNotification["type"];

export async function getNotificationsForUser(
  user: Pick<AppUser, "employee_id">
): Promise<AppNotification[]> {
  const employeeId = user.employee_id?.trim();
  if (!employeeId) return [];
  const snapshot = await getDocs(
    query(collections.notifications(), where("employee_id", "==", employeeId))
  );
  return snapshot.docs
    .map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        user_id: String(data.user_id ?? ""),
        title: String(data.title ?? ""),
        message: String(data.message ?? ""),
        type: (data.type as NotificationType) ?? "motivational",
        is_read: Boolean(data.is_read ?? false),
        created_at: String(data.created_at ?? ""),
      };
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  assertWritesAllowed();
  await updateDoc(doc(collections.notifications(), notificationId), {
    is_read: true,
  });
}

export async function sendNotificationToTeachers(
  teachers: AppUser[],
  payload: { title: string; message: string; type: NotificationType }
): Promise<number> {
  assertWritesAllowed();
  const created_at = new Date().toISOString();
  await Promise.all(
    teachers.map((teacher) =>
      addDoc(collections.notifications(), {
        user_id: teacher.employee_id || teacher.id,
        employee_id: teacher.employee_id,
        title: payload.title,
        message: payload.message,
        type: payload.type,
        is_read: false,
        created_at,
      })
    )
  );
  return teachers.length;
}
