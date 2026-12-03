export type UserType = "teacher" | "admin";

export type AttendanceStatus = "present" | "late" | "absent";

export interface AppUser {
  id: string;
  full_name: string;
  employee_id: string;
  user_type: UserType;
  created_at?: string;
  /** The uid of the only account allowed to use this profile. */
  auth_uid?: string;
  /** The account still holds a one-time code and owes a password change. */
  must_change_password?: boolean;
  /** When the issued login code stops working (ISO date-time). */
  login_code_expires_at?: string;
  /** When a teacher first signed in with an issued code (ISO date-time). */
  login_code_used_at?: string;
}

export interface AttendanceRecord {
  /** `${employee_id}_${attendance_date}`, matching the existing database. */
  id: string;
  /** The employee number: the existing schema stores it here, not a user doc id. */
  user_id: string;
  /** Derived from `user_id` when the document has no `employee_id` field. */
  employee_id: string;
  attendance_date: string;
  /** Null on absences, which have never checked in. */
  check_in_time: string | null;
  latitude: number | null;
  longitude: number | null;
  status: AttendanceStatus;
  /** Set by the auto-absent job; kept as provenance after a late check-in. */
  auto_marked?: boolean;
  created_at: string;
  updated_at: string;
}

export interface TeacherSummary extends AppUser {
  attendance_rate: number;
  today: AttendanceRecord | null;
  present_count: number;
  late_count: number;
  absent_count: number;
  total_count: number;
}

export interface AssemblySchedule {
  assemblyTime: string;
  assemblyDays: Record<string, boolean>;
}

export interface NotificationSettings {
  enabled: boolean;
  assemblyTime: string;
  motivationalMessage: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: "assembly_reminder" | "morning_assembly_reminder" | "motivational";
  is_read: boolean;
  created_at: string;
}

export interface LocationSample {
  latitude: number;
  longitude: number;
}
