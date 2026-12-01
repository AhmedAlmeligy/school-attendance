import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AssemblySchedule, AttendanceRecord } from "@/types";
import {
  currentTimeLabel,
  formatArabicDate,
  periodStart,
  todayISO,
  weekdayKey,
} from "@/utils/date";
import {
  ABSENCE_KIND_LABELS,
  absenceKind,
  attendanceDocId,
  canMarkAttendance,
  isAutoAbsentRecord,
  isCheckInWindowOpen,
  isSchoolDay,
  isWithinAssemblyArea,
  recordForDate,
  shouldAutoMarkAbsent,
  statusForCheckIn,
  SCHOOL_LOCATION,
} from "@/utils/attendanceLogic";

// The rules work in the school's time zone (Asia/Muscat, UTC+4 year-round), so
// every fixture is an instant expressed in UTC and must read the same whatever
// the machine's own time zone is.
const MUSCAT_OFFSET = 4;
const muscatTime = (month: number, day: number, hour: number, minute = 0) =>
  new Date(Date.UTC(2026, month - 1, day, hour - MUSCAT_OFFSET, minute, 0, 0));

// Monday 30 November 2026 in Muscat.
const at = (hour: number, minute = 0) => muscatTime(11, 30, hour, minute);
const FRIDAY = muscatTime(12, 4, 10);
const SATURDAY = muscatTime(12, 5, 10);

const WORKWEEK: AssemblySchedule = {
  assemblyTime: "08:00",
  assemblyDays: {
    sunday: true,
    monday: true,
    tuesday: true,
    wednesday: true,
    thursday: true,
    friday: false,
    saturday: false,
  },
};

const NO_MONDAY: AssemblySchedule = {
  ...WORKWEEK,
  assemblyDays: { ...WORKWEEK.assemblyDays, monday: false },
};

const base: AttendanceRecord = {
  id: "E-100_2026-11-30",
  user_id: "E-100",
  employee_id: "E-100",
  attendance_date: "2026-11-30",
  check_in_time: "2026-11-30T05:00:00.000Z",
  latitude: 0,
  longitude: 0,
  status: "present",
  created_at: "2026-11-30T05:00:00.000Z",
  updated_at: "2026-11-30T05:00:00.000Z",
};

const checkedIn = (overrides: Partial<AttendanceRecord> = {}) => ({
  ...base,
  ...overrides,
});
const autoPlaceholder = (overrides: Partial<AttendanceRecord> = {}) =>
  checkedIn({
    status: "absent",
    check_in_time: null,
    auto_marked: true,
    ...overrides,
  });
const manualAbsence = (overrides: Partial<AttendanceRecord> = {}) =>
  checkedIn({
    status: "absent",
    check_in_time: null,
    auto_marked: false,
    ...overrides,
  });

describe("school time zone", () => {
  it("uses the Muscat calendar day, not the device's", () => {
    // 01:00 Monday in Muscat, still Sunday in UTC and Sunday evening in EST.
    assert.equal(todayISO(new Date("2026-11-29T21:00:00Z")), "2026-11-30");
    assert.equal(todayISO(new Date("2026-11-30T19:59:00Z")), "2026-11-30");
    assert.equal(todayISO(new Date("2026-11-30T20:00:00Z")), "2026-12-01");
  });

  it("reads the wall clock in Muscat", () => {
    assert.equal(currentTimeLabel(new Date("2026-11-30T04:30:00Z")), "08:30");
    assert.equal(currentTimeLabel(new Date("2026-11-30T20:15:00Z")), "00:15");
  });

  it("derives the weekday in Muscat", () => {
    assert.equal(weekdayKey(new Date("2026-11-29T21:00:00Z")), "monday");
    assert.equal(weekdayKey(new Date("2026-12-03T21:00:00Z")), "friday");
  });

  it("formats Gregorian dates, not Hijri", () => {
    const formatted = formatArabicDate("2026-11-30", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    assert.match(formatted, /نوفمبر/);
    assert.doesNotMatch(formatted, /جمادى|محرم|رمضان|شعبان/);
  });

  it("starts the week on Sunday in Muscat", () => {
    const monday = new Date("2026-11-30T04:00:00Z");
    assert.equal(periodStart("week", monday), "2026-11-29");
    assert.equal(periodStart("month", monday), "2026-11-01");
    assert.equal(periodStart("day", monday), "2026-11-30");
  });
});

describe("school day", () => {
  it("treats Friday and Saturday as weekend", () => {
    assert.equal(isSchoolDay(WORKWEEK, FRIDAY), false);
    assert.equal(isSchoolDay(WORKWEEK, SATURDAY), false);
  });

  it("respects the schedule's disabled weekdays", () => {
    assert.equal(isSchoolDay(WORKWEEK, at(8)), true);
    assert.equal(isSchoolDay(NO_MONDAY, at(8)), false);
  });
});

describe("check-in window", () => {
  it("closes one hour after the assembly time", () => {
    assert.equal(isCheckInWindowOpen(WORKWEEK, at(8, 59)), true);
    assert.equal(isCheckInWindowOpen(WORKWEEK, at(9, 0)), true);
    assert.equal(isCheckInWindowOpen(WORKWEEK, at(9, 1)), false);
  });

  it("classifies arrival against the assembly time", () => {
    assert.equal(statusForCheckIn("08:00", at(7, 59)), "present");
    assert.equal(statusForCheckIn("08:00", at(8, 0)), "present");
    assert.equal(statusForCheckIn("08:00", at(8, 1)), "late");
  });
});

describe("attendance document ids", () => {
  it("keys a day by employee number and date, like the existing data", () => {
    assert.equal(
      attendanceDocId("16102732", "2025-10-12"),
      "16102732_2025-10-12"
    );
  });
});

describe("absence classification", () => {
  it("recognises an auto-absent placeholder", () => {
    assert.equal(isAutoAbsentRecord(autoPlaceholder()), true);
    assert.equal(absenceKind(autoPlaceholder()), "auto_pending");
  });

  it("recognises a legacy placeholder that has no auto_marked flag", () => {
    const legacy = checkedIn({
      status: "absent",
      check_in_time: null,
      auto_marked: undefined,
    });
    assert.equal(isAutoAbsentRecord(legacy), true);
    assert.equal(absenceKind(legacy), "auto_pending");
  });

  it("never mistakes a manual absence for a placeholder, even with no check-in time", () => {
    assert.equal(isAutoAbsentRecord(manualAbsence()), false);
    assert.equal(absenceKind(manualAbsence()), "manual");
  });

  it("reports an auto-absence replaced by a real check-in", () => {
    const replaced = checkedIn({ status: "late", auto_marked: true });
    assert.equal(isAutoAbsentRecord(replaced), false);
    assert.equal(absenceKind(replaced), "auto_replaced");
  });

  it("reports an ordinary check-in and an empty day", () => {
    assert.equal(absenceKind(checkedIn({ auto_marked: false })), "checked_in");
    assert.equal(absenceKind(checkedIn({ auto_marked: undefined })), "checked_in");
    assert.equal(absenceKind(undefined), "not_recorded");
    assert.equal(absenceKind(null), "not_recorded");
  });

  it("has a label for every kind", () => {
    assert.deepEqual(Object.keys(ABSENCE_KIND_LABELS).sort(), [
      "auto_pending",
      "auto_replaced",
      "checked_in",
      "manual",
      "not_recorded",
    ]);
  });
});

describe("manual absence blocks check-in", () => {
  it("refuses before the window closes, pointing at the admin", () => {
    const gate = canMarkAttendance(WORKWEEK, manualAbsence(), at(8, 30));
    assert.equal(gate.allowed, false);
    assert.match(gate.reason ?? "", /الإدارة/);
  });

  it("gives the manual-absence reason rather than the window reason after closing", () => {
    const gate = canMarkAttendance(WORKWEEK, manualAbsence(), at(10));
    assert.equal(gate.allowed, false);
    assert.match(gate.reason ?? "", /الإدارة/);
    assert.doesNotMatch(gate.reason ?? "", /انتهت فترة/);
  });
});

describe("auto-absent placeholder can be replaced", () => {
  it("allows check-in inside the window", () => {
    assert.equal(canMarkAttendance(WORKWEEK, autoPlaceholder(), at(8, 30)).allowed, true);
  });

  it("allows check-in after the window, because the job writes it late", () => {
    assert.equal(canMarkAttendance(WORKWEEK, autoPlaceholder(), at(10)).allowed, true);
  });

  it("records the replacement as late once the assembly time has passed", () => {
    assert.equal(statusForCheckIn("08:00", at(10)), "late");
  });

  it("stops allowing check-in once the placeholder was replaced", () => {
    const replaced = checkedIn({ status: "present", auto_marked: true });
    const gate = canMarkAttendance(WORKWEEK, replaced, at(8, 30));
    assert.equal(gate.allowed, false);
    assert.match(gate.reason ?? "", /مسبقاً/);
  });
});

describe("fresh and already-checked-in days", () => {
  it("allows a first check-in only while the window is open", () => {
    assert.equal(canMarkAttendance(WORKWEEK, undefined, at(8, 30)).allowed, true);
    const late = canMarkAttendance(WORKWEEK, undefined, at(10));
    assert.equal(late.allowed, false);
    assert.match(late.reason ?? "", /انتهت فترة/);
  });

  it("refuses a second check-in", () => {
    const second = canMarkAttendance(WORKWEEK, checkedIn(), at(8, 30));
    assert.equal(second.allowed, false);
  });

  it("refuses check-in on a non-school day", () => {
    assert.equal(canMarkAttendance(WORKWEEK, undefined, FRIDAY).allowed, false);
    assert.equal(canMarkAttendance(NO_MONDAY, autoPlaceholder(), at(8)).allowed, false);
  });
});

describe("auto-absence job", () => {
  it("waits for the check-in window to close", () => {
    assert.equal(shouldAutoMarkAbsent(WORKWEEK, at(8, 30)), false);
    assert.equal(shouldAutoMarkAbsent(WORKWEEK, at(9, 0)), false);
    assert.equal(shouldAutoMarkAbsent(WORKWEEK, at(9, 1)), true);
  });

  it("never runs on the weekend or a disabled weekday", () => {
    assert.equal(shouldAutoMarkAbsent(WORKWEEK, FRIDAY), false);
    assert.equal(shouldAutoMarkAbsent(WORKWEEK, SATURDAY), false);
    assert.equal(shouldAutoMarkAbsent(NO_MONDAY, at(10)), false);
  });
});

describe("resolving the day's record", () => {
  it("prefers a real check-in over an auto-absent placeholder", () => {
    const resolved = recordForDate(
      [autoPlaceholder(), checkedIn({ id: "record-2" })],
      { id: "user-1", employee_id: "E-100" },
      "2026-11-30"
    );
    assert.equal(resolved?.id, "record-2");
  });

  it("prefers a manual absence over a placeholder", () => {
    const resolved = recordForDate(
      [autoPlaceholder(), manualAbsence({ id: "manual" })],
      { id: "user-1", employee_id: "E-100" },
      "2026-11-30"
    );
    assert.equal(absenceKind(resolved), "manual");
  });

  it("matches a record by employee id when the user id differs", () => {
    const legacy = checkedIn({ user_id: "legacy-id", id: "legacy" });
    const resolved = recordForDate(
      [legacy],
      { id: "user-1", employee_id: "E-100" },
      "2026-11-30"
    );
    assert.equal(resolved?.id, "legacy");
  });

  it("ignores records from another day", () => {
    assert.equal(
      recordForDate([autoPlaceholder()], { id: "user-1", employee_id: "E-100" }, "2026-11-29"),
      undefined
    );
  });
});

describe("assembly area", () => {
  it("accepts the school point and rejects a point 1 km north", () => {
    assert.equal(isWithinAssemblyArea(SCHOOL_LOCATION), true);
    assert.equal(
      isWithinAssemblyArea({
        latitude: SCHOOL_LOCATION.latitude + 0.009,
        longitude: SCHOOL_LOCATION.longitude,
      }),
      false
    );
  });
});
