import {
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { collections, db } from "@/config/firebase";
import {
  AppUser,
  AssemblySchedule,
  AttendanceRecord,
  AttendanceStatus,
  LocationSample,
} from "@/types";
import {
  SCHOOL_LOCATION,
  absenceKind,
  attendanceDocId,
  hasCheckedIn,
  isAutoAbsentRecord,
  shouldAutoMarkAbsent,
} from "@/utils/attendanceLogic";
import { todayISO } from "@/utils/date";
import {
  assertWritesAllowed,
  PREVIEW_READ_ONLY,
  READ_ONLY_MESSAGE,
} from "@/config/preview";

/**
 * The existing database stores attendance as `${employee_id}_${date}` with the
 * employee number in `user_id`. Reading it loosely keeps old records usable;
 * writing it exactly keeps new records consistent with the released app.
 */
function toRecord(id: string, data: Record<string, unknown>): AttendanceRecord {
  return {
    id,
    user_id: String(data.user_id ?? ""),
    employee_id: String(data.employee_id ?? data.user_id ?? ""),
    attendance_date: String(data.attendance_date ?? ""),
    check_in_time:
      typeof data.check_in_time === "string" && data.check_in_time.trim() !== ""
        ? data.check_in_time
        : null,
    latitude:
      typeof data.latitude === "number" && Number.isFinite(data.latitude)
        ? data.latitude
        : null,
    longitude:
      typeof data.longitude === "number" && Number.isFinite(data.longitude)
        ? data.longitude
        : null,
    status: (data.status as AttendanceStatus) ?? "absent",
    // `auto_marked` is the schema's flag; `auto_absent` is only tolerated so
    // records written before the alignment still classify correctly.
    auto_marked:
      typeof data.auto_marked === "boolean"
        ? data.auto_marked
        : typeof data.auto_absent === "boolean"
          ? data.auto_absent
          : undefined,
    created_at: String(data.created_at ?? ""),
    updated_at: String(data.updated_at ?? ""),
  };
}

function requireEmployeeId(user: Pick<AppUser, "employee_id">): string {
  const employeeId = user.employee_id?.trim();
  if (!employeeId) throw new Error("لا يوجد رقم وظيفي لهذا الحساب");
  return employeeId;
}

export async function getAttendanceData(): Promise<AttendanceRecord[]> {
  const snapshot = await getDocs(
    query(collections.attendance(), orderBy("attendance_date", "desc"))
  );
  return snapshot.docs.map((document) =>
    toRecord(document.id, document.data())
  );
}

/**
 * A teacher's history. Records are keyed by employee number, so query by that
 * (and by the document id for any leftovers from earlier builds).
 */
export async function getUserAttendance(
  user: Pick<AppUser, "id" | "employee_id">
): Promise<AttendanceRecord[]> {
  const employeeId = user.employee_id?.trim();
  if (!employeeId) return [];
  const snapshot = await getDocs(
    query(collections.attendance(), where("employee_id", "==", employeeId))
  );
  return snapshot.docs
    .map((document) => toRecord(document.id, document.data()))
    .sort((a, b) => b.attendance_date.localeCompare(a.attendance_date));
}

export async function getAttendanceByDate(
  date: string
): Promise<AttendanceRecord[]> {
  const snapshot = await getDocs(
    query(collections.attendance(), where("attendance_date", "==", date))
  );
  return snapshot.docs.map((document) =>
    toRecord(document.id, document.data())
  );
}

export interface MarkAttendanceInput {
  user: AppUser;
  status: AttendanceStatus;
  location: LocationSample;
  date?: string;
}

export async function markAttendance({
  user,
  status,
  location,
  date = todayISO(),
}: MarkAttendanceInput): Promise<void> {
  assertWritesAllowed();
  const employeeId = requireEmployeeId(user);
  const recordId = attendanceDocId(employeeId, date);
  const keyedSnapshot = await getDoc(doc(db, "attendance", recordId));
  const keyed = keyedSnapshot.exists()
    ? toRecord(keyedSnapshot.id, keyedSnapshot.data())
    : null;

  // Only the auto-absent placeholder may be replaced: a real check-in or an
  // absence the admin recorded stands, even if the button is pressed twice.
  if (keyed && !isAutoAbsentRecord(keyed)) return;

  // The auto-absent job writes its placeholders under generated ids, so the
  // keyed id does not see them. Security rules only let a teacher read her own
  // records, so read those by employee number and pick the day here.
  const ownSnapshot = await getDocs(
    query(collections.attendance(), where("employee_id", "==", employeeId))
  );
  const sameDay = ownSnapshot.docs
    .map((document) => toRecord(document.id, document.data()))
    .filter((record) => record.attendance_date === date);
  if (sameDay.some((record) => !isAutoAbsentRecord(record))) return;

  // Replace a placeholder where it already sits so its id keeps serving the
  // day, preferring the canonical id; otherwise create the keyed record.
  const placeholder =
    keyed ?? sameDay.find((record) => record.id === recordId) ?? sameDay[0] ?? null;
  const targetId = placeholder?.id ?? recordId;

  const now = new Date().toISOString();
  // One atomic write: the target becomes the day's only record and the other
  // placeholders disappear with it, so a failure cannot leave a half state.
  // `set` replaces the whole document, so a placeholder's `auto_absent` flag
  // does not linger on a present record.
  const batch = writeBatch(db);
  batch.set(doc(db, "attendance", targetId), {
    id: targetId,
    user_id: employeeId,
    employee_id: employeeId,
    attendance_date: date,
    check_in_time: now,
    latitude: location.latitude,
    longitude: location.longitude,
    status,
    // Keep the provenance of a replaced auto-absence so the admin can tell it
    // apart from a normal check-in.
    auto_marked: Boolean(placeholder),
    created_at: placeholder?.created_at || now,
    updated_at: now,
  });
  for (const record of sameDay) {
    if (record.id !== targetId) batch.delete(doc(db, "attendance", record.id));
  }
  await batch.commit();
}

/**
 * Marks every teacher without a record today as absent. Existing records are
 * left untouched, and nothing runs outside a scheduled assembly day or before
 * the check-in window has closed.
 */
export async function autoMarkAbsent(
  teachers: AppUser[],
  schedule: AssemblySchedule
): Promise<number> {
  // The dashboard calls this automatically, so in read-only preview it is a
  // silent no-op rather than an error the admin has to dismiss.
  if (PREVIEW_READ_ONLY) {
    console.info(`[preview] ${READ_ONLY_MESSAGE}`);
    return 0;
  }
  if (!shouldAutoMarkAbsent(schedule)) return 0;

  const date = todayISO();
  const existing = await getAttendanceByDate(date);
  const recorded = new Set<string>();
  for (const record of existing) {
    if (record.user_id) recorded.add(record.user_id);
    if (record.employee_id) recorded.add(record.employee_id);
  }

  const now = new Date().toISOString();
  const missing = teachers.filter(
    (teacher) => teacher.employee_id && !recorded.has(teacher.employee_id)
  );

  await Promise.all(
    missing.map((teacher) => {
      const recordId = attendanceDocId(teacher.employee_id, date);
      return setDoc(
        doc(db, "attendance", recordId),
        {
          id: recordId,
          user_id: teacher.employee_id,
          employee_id: teacher.employee_id,
          attendance_date: date,
          check_in_time: null,
          latitude: null,
          longitude: null,
          status: "absent",
          auto_marked: true,
          created_at: now,
          updated_at: now,
        },
        { merge: true }
      );
    })
  );
  return missing.length;
}

function assertValidDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
    throw new Error("تاريخ غير صالح");
  }
}

/**
 * Records an absence the admin entered by hand. A day that already has a real
 * check-in cannot be marked absent; an auto-absent placeholder is converted to
 * a manual absence so it is no longer replaceable by the teacher.
 */
export async function recordManualAbsence(
  user: AppUser,
  date: string
): Promise<void> {
  assertWritesAllowed();
  assertValidDate(date);
  if (date > todayISO()) {
    throw new Error("لا يمكن تسجيل غياب في تاريخ مستقبلي");
  }

  const employeeId = requireEmployeeId(user);
  const recordId = attendanceDocId(employeeId, date);
  const reference = doc(db, "attendance", recordId);
  const snapshot = await getDoc(reference);
  const existing = snapshot.exists()
    ? toRecord(snapshot.id, snapshot.data())
    : null;

  if (existing && hasCheckedIn(existing)) {
    throw new Error("لا يمكن تسجيل الغياب — يوجد حضور مسجل في هذا اليوم");
  }

  const now = new Date().toISOString();
  await setDoc(
    reference,
    {
      id: recordId,
      user_id: employeeId,
      employee_id: employeeId,
      attendance_date: date,
      check_in_time: null,
      latitude: null,
      longitude: null,
      status: "absent" as AttendanceStatus,
      auto_marked: false,
      created_at: existing?.created_at || now,
      updated_at: now,
    },
    { merge: true }
  );
}

/**
 * Deletes a manual absence so the day goes back to having no record, which
 * lets the teacher check in again while the window is open. Only absences the
 * admin entered by hand are removed; a real check-in or an unresolved
 * auto-absence is left untouched.
 */
export async function clearManualAbsence(
  user: AppUser,
  date: string
): Promise<void> {
  assertWritesAllowed();
  assertValidDate(date);
  const recordId = attendanceDocId(requireEmployeeId(user), date);
  const reference = doc(db, "attendance", recordId);
  const snapshot = await getDoc(reference);
  if (!snapshot.exists() || absenceKind(toRecord(snapshot.id, snapshot.data())) !== "manual") {
    throw new Error("لا يوجد غياب يدوي مسجل في هذا اليوم");
  }
  await deleteDoc(reference);
}

/**
 * Records a manual attendance (present) for a teacher on a given date, as
 * entered by an admin. A day that already has a real check-in or a manual
 * absence is left untouched.
 */
export async function recordManualAttendance(
  user: AppUser,
  date: string
): Promise<void> {
  assertWritesAllowed();
  assertValidDate(date);
  if (date > todayISO()) {
    throw new Error("لا يمكن تسجيل حضور في تاريخ مستقبلي");
  }

  const employeeId = requireEmployeeId(user);
  const recordId = attendanceDocId(employeeId, date);
  const reference = doc(db, "attendance", recordId);
  const snapshot = await getDoc(reference);
  const existing = snapshot.exists()
    ? toRecord(snapshot.id, snapshot.data())
    : null;

  if (existing && hasCheckedIn(existing)) {
    throw new Error("يوجد حضور مسجل بالفعل لهذا اليوم");
  }
  if (existing && absenceKind(existing) === "manual") {
    throw new Error("يوجد غياب يدوي مسجل لهذا اليوم. احذفيه أولاً.");
  }

  const now = new Date().toISOString();
  await setDoc(reference, {
    id: recordId,
    user_id: employeeId,
    employee_id: employeeId,
    attendance_date: date,
    check_in_time: now,
    latitude: SCHOOL_LOCATION.latitude,
    longitude: SCHOOL_LOCATION.longitude,
    status: "present" as AttendanceStatus,
    auto_marked: false,
    created_at: existing?.created_at || now,
    updated_at: now,
  });
}

export interface AttendanceCounts {
  present: number;
  late: number;
  absent: number;
  notRecorded: number;
  rate: number;
}

export function countByStatus(
  records: AttendanceRecord[],
  totalTeachers: number
): AttendanceCounts {
  const present = records.filter((record) => record.status === "present").length;
  const late = records.filter((record) => record.status === "late").length;
  const absent = records.filter((record) => record.status === "absent").length;
  const rate =
    totalTeachers > 0
      ? Math.round(((present + late) / totalTeachers) * 100)
      : 0;
  return {
    present,
    late,
    absent,
    notRecorded: Math.max(totalTeachers - records.length, 0),
    rate,
  };
}
