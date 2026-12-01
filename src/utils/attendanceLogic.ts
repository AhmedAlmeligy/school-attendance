import {
  AppUser,
  AssemblySchedule,
  AttendanceRecord,
  AttendanceStatus,
  LocationSample,
  TeacherSummary,
} from "@/types";
import { isAfterTime, isWeekend, todayISO, weekdayKey } from "@/utils/date";

/**
 * School assembly area: the centroid of the `settings/assembly_area` polygon in
 * Al Maabilah. Every corner of that polygon is within 40 m of this point, so the
 * 100 m radius below covers the yard. If the stored polygon changes, update
 * this constant with it.
 */
export const SCHOOL_LOCATION: LocationSample = {
  latitude: 23.6866,
  longitude: 58.1085,
};

export const ALLOWED_RADIUS_METERS = 100;

/**
 * The database keys an attendance day by employee number and date:
 * `16102732_2025-10-12`. Writes must use exactly this id so a day has one
 * record and an auto-absent placeholder can be replaced in place.
 */
export function attendanceDocId(employeeId: string, date: string): string {
  return `${employeeId}_${date}`;
}

/** Great-circle distance in metres. */
export function calculateDistance(
  from: LocationSample,
  to: LocationSample = SCHOOL_LOCATION
): number {
  const earthRadius = 6_371_000;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRadians(to.latitude - from.latitude);
  const dLon = toRadians(to.longitude - from.longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(from.latitude)) *
      Math.cos(toRadians(to.latitude)) *
      Math.sin(dLon / 2) ** 2;
  return Math.round(earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function isWithinAssemblyArea(location: LocationSample): boolean {
  return calculateDistance(location) <= ALLOWED_RADIUS_METERS;
}

/** Present when the teacher arrives before the assembly time, late after it. */
export function statusForCheckIn(
  assemblyTime: string,
  now: Date = new Date()
): AttendanceStatus {
  return isAfterTime(assemblyTime, now) ? "late" : "present";
}

/** A real check-in exists for the day. */
export function hasCheckedIn(record: AttendanceRecord | undefined): boolean {
  return record?.status === "present" || record?.status === "late";
}

export type AbsenceKind =
  | "checked_in"
  | "auto_pending"
  | "auto_replaced"
  | "manual"
  | "not_recorded";

/**
 * True only while a day's absence is still the placeholder the auto-absent job
 * wrote. `auto_marked` records the origin permanently, so it also survives a
 * later check-in; an absent record from before that field existed is
 * recognised by its empty check-in time.
 */
export function isAutoAbsentRecord(
  record: AttendanceRecord | null | undefined
): boolean {
  if (!record || record.status !== "absent") return false;
  if (record.auto_marked !== undefined) return record.auto_marked;
  return String(record.check_in_time ?? "").trim() === "";
}

/**
 * How the day's record came about. The single classifier behind the check-in
 * gate, the admin screens and the CSV exports.
 */
export function absenceKind(
  record: AttendanceRecord | null | undefined
): AbsenceKind {
  if (!record) return "not_recorded";
  if (record.status === "absent") {
    return isAutoAbsentRecord(record) ? "auto_pending" : "manual";
  }
  return record.auto_marked ? "auto_replaced" : "checked_in";
}

/** Arabic labels shared by the UI chips and the CSV exports. */
export const ABSENCE_KIND_LABELS: Record<AbsenceKind, string> = {
  checked_in: "حضور",
  auto_pending: "غياب تلقائي",
  auto_replaced: "تلقائي ← حضور",
  manual: "غياب يدوي",
  not_recorded: "لم تسجل بعد",
};

/** A scheduled assembly day: an enabled weekday that is not the weekend. */
export function isSchoolDay(
  schedule: AssemblySchedule,
  now: Date = new Date()
): boolean {
  if (isWeekend(now)) return false;
  return schedule.assemblyDays?.[weekdayKey(now)] !== false;
}

/** Check-in closes one hour after the assembly time. */
export function attendanceWindowEnd(assemblyTime: string): string {
  return minutesAfter(assemblyTime || "08:00", 60);
}

export function isCheckInWindowOpen(
  schedule: AssemblySchedule,
  now: Date = new Date()
): boolean {
  return !isAfterTime(attendanceWindowEnd(schedule.assemblyTime), now);
}

export interface AttendanceGate {
  allowed: boolean;
  reason?: string;
}

/**
 * Check-in is open on a school day until the window closes. An auto-absent
 * placeholder never blocks the teacher: it is exactly the record they must
 * replace, even though the job only writes it after the window has closed.
 */
export function canMarkAttendance(
  schedule: AssemblySchedule,
  todayRecord: AttendanceRecord | undefined,
  now: Date = new Date()
): AttendanceGate {
  if (!isSchoolDay(schedule, now)) {
    return { allowed: false, reason: "يوم غير مدرسي — لا يوجد طابور اليوم" };
  }
  const kind = absenceKind(todayRecord);
  if (kind === "checked_in" || kind === "auto_replaced") {
    return {
      allowed: false,
      reason: "لقد قمت بتسجيل الحضور مسبقاً اليوم. لا يمكن تسجيل الحضور مرة أخرى.",
    };
  }
  if (kind === "manual") {
    return {
      allowed: false,
      reason:
        "تم تسجيل غيابك لهذا اليوم من قبل الإدارة. يرجى مراجعة إدارة المدرسة.",
    };
  }
  // An auto-absent placeholder is exactly what the teacher must replace, even
  // though the job only writes it after the window has closed.
  if (kind !== "auto_pending" && !isCheckInWindowOpen(schedule, now)) {
    return {
      allowed: false,
      reason: "لقد انتهت فترة تسجيل الحضور. لا يمكن تسجيل الحضور بعد الآن.",
    };
  }
  return { allowed: true };
}

/** The auto-absent job runs on a school day at the moment check-in closes. */
export function shouldAutoMarkAbsent(
  schedule: AssemblySchedule,
  now: Date = new Date()
): boolean {
  return isSchoolDay(schedule, now) && !isCheckInWindowOpen(schedule, now);
}

function minutesAfter(time: string, minutes: number): string {
  const [hours, mins] = time.split(":").map(Number);
  const total = (hours || 0) * 60 + (mins || 0) + minutes;
  return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(
    total % 60
  ).padStart(2, "0")}`;
}

export function calculateAttendanceRate(records: AttendanceRecord[]): number {
  if (records.length === 0) return 0;
  const attended = records.filter(
    (record) => record.status === "present" || record.status === "late"
  ).length;
  return Math.round((attended / records.length) * 100);
}

/**
 * Today's record for a teacher. If duplicates exist, a real check-in always
 * wins over an auto-absent placeholder, so a leftover placeholder can never
 * hide the check-in or re-enable the button.
 */
export function recordForDate(
  records: AttendanceRecord[],
  user: Pick<AppUser, "id" | "employee_id">,
  date: string = todayISO()
): AttendanceRecord | undefined {
  const matches = records.filter(
    (record) =>
      (record.user_id === user.id ||
        record.employee_id === user.employee_id) &&
      record.attendance_date === date
  );
  return (
    matches.find(hasCheckedIn) ??
    matches.find((record) => !isAutoAbsentRecord(record)) ??
    matches[0]
  );
}

export function summarizeTeacher(
  teacher: AppUser,
  records: AttendanceRecord[]
): TeacherSummary {
  const own = records.filter(
    (record) =>
      record.user_id === teacher.id || record.employee_id === teacher.employee_id
  );
  const today = recordForDate(own, teacher);
  return {
    ...teacher,
    attendance_rate: calculateAttendanceRate(own),
    today: today ?? null,
    present_count: own.filter((record) => record.status === "present").length,
    late_count: own.filter((record) => record.status === "late").length,
    absent_count: own.filter((record) => record.status === "absent").length,
    total_count: own.length,
  };
}
