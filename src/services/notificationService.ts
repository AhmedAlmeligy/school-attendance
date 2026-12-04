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
import { sendExpoPushNotifications } from "@/services/pushService";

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
        scheduled_for: data.scheduled_for ? String(data.scheduled_for) : undefined,
      };
    })
    .filter((n) => {
      if (!n.scheduled_for) return true;
      const today = new Date().toISOString().slice(0, 10);
      return n.scheduled_for <= today;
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
  payload: { title: string; message: string; type: NotificationType; scheduled_for?: string }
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
        scheduled_for: payload.scheduled_for ?? null,
      })
    )
  );

  // Best-effort push delivery so teachers are alerted even when the app is
  // closed. Tokens are collected from the (already loaded) teacher profiles.
  const tokens = teachers
    .map((teacher) => teacher.push_token)
    .filter((token): token is string => Boolean(token));
  void sendExpoPushNotifications(tokens, {
    title: payload.title,
    body: payload.message,
    data: { type: payload.type },
  });

  return teachers.length;
}
