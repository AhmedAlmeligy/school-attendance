import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "@/config/firebase";
import { AssemblySchedule, NotificationSettings } from "@/types";
import { assertWritesAllowed } from "@/config/preview";

const SCHEDULE_DOC = doc(db, "settings", "main_schedule");
const NOTIFICATIONS_DOC = doc(db, "settings", "main_settings");

const DEFAULT_DAYS: Record<string, boolean> = {
  sunday: true,
  monday: true,
  tuesday: true,
  wednesday: true,
  thursday: true,
  friday: false,
  saturday: false,
};

export const DEFAULT_SCHEDULE: AssemblySchedule = {
  assemblyTime: "08:00",
  assemblyDays: DEFAULT_DAYS,
};

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  enabled: true,
  assemblyTime: "07:30",
  motivationalMessage: "اليوم يوم جديد مليء بالفرص والإنجازات! 🌟",
  scheduledDate: new Date().toISOString().slice(0, 10),
};

export async function getAssemblySchedule(): Promise<AssemblySchedule> {
  try {
    const snapshot = await getDoc(SCHEDULE_DOC);
    if (!snapshot.exists()) return DEFAULT_SCHEDULE;
    const data = snapshot.data();
    return {
      assemblyTime: String(data.assemblyTime ?? DEFAULT_SCHEDULE.assemblyTime),
      assemblyDays: {
        ...DEFAULT_DAYS,
        ...((data.assemblyDays as Record<string, boolean>) ?? {}),
      },
    };
  } catch {
    return DEFAULT_SCHEDULE;
  }
}

export async function saveAssemblySchedule(
  schedule: AssemblySchedule
): Promise<void> {
  assertWritesAllowed();
  await setDoc(
    SCHEDULE_DOC,
    {
      assemblyTime: schedule.assemblyTime,
      assemblyDays: schedule.assemblyDays,
      updated_at: new Date().toISOString(),
    },
    { merge: true }
  );
}

export async function getNotificationSettings(): Promise<NotificationSettings> {
  try {
    const snapshot = await getDoc(NOTIFICATIONS_DOC);
    if (!snapshot.exists()) return DEFAULT_NOTIFICATION_SETTINGS;
    const data = snapshot.data();
    return {
      enabled: Boolean(data.enabled ?? true),
      assemblyTime: String(
        data.assemblyTime ?? DEFAULT_NOTIFICATION_SETTINGS.assemblyTime
      ),
      motivationalMessage: String(
        data.motivationalMessage ??
          DEFAULT_NOTIFICATION_SETTINGS.motivationalMessage
      ),
      scheduledDate: String(
        data.scheduledDate ?? DEFAULT_NOTIFICATION_SETTINGS.scheduledDate
      ),
    };
  } catch {
    return DEFAULT_NOTIFICATION_SETTINGS;
  }
}

export async function saveNotificationSettings(
  settings: NotificationSettings
): Promise<void> {
  assertWritesAllowed();
  await setDoc(
    NOTIFICATIONS_DOC,
    { ...settings, updated_at: new Date().toISOString() },
    { merge: true }
  );
}

