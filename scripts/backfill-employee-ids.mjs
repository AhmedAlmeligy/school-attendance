// One-off backfill for the data written before authentication existed.
//
// Attendance and notification documents used to be keyed only by a Firestore
// user-document id, which the new security rules cannot match to an account.
// This script signs in as the admin account and adds `employee_id` to every
// legacy document that can be traced to a teacher.
//
// Run from school-attendance/ AFTER Email/Password is enabled, the admin
// account exists and firestore.rules is deployed:
//
//   ADMIN_EMAIL=emp001@school-attendance.local ADMIN_PASSWORD=... \
//     node scripts/backfill-employee-ids.mjs
//
// It only adds fields and prints counts; it never deletes anything.

import { initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword } from "firebase/auth";
import {
  collection,
  doc,
  getDocs,
  initializeFirestore,
  updateDoc,
} from "firebase/firestore";

const config = {
  apiKey: "AIzaSyBNyqYha38F6k7YmEY0FXaTuxw-uMLhv4Q",
  authDomain: "school-attendance-app-84bae.firebaseapp.com",
  projectId: "school-attendance-app-84bae",
  appId: "1:565324128978:web:1045b6e7679628464e830b",
};

const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;
if (!email || !password) {
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD (admin account).");
  process.exit(1);
}

const app = initializeApp(config);
const db = initializeFirestore(app, { experimentalForceLongPolling: true });

async function main() {
  await signInWithEmailAndPassword(getAuth(app), email, password);
  console.log("signed in as", email);

  const users = await getDocs(collection(db, "users"));
  const employeeByDocId = new Map();
  const employeeIds = new Set();
  for (const userDoc of users.docs) {
    const employeeId = String(userDoc.data().employee_id ?? "").trim();
    if (!employeeId) continue;
    employeeByDocId.set(userDoc.id, employeeId);
    employeeIds.add(employeeId);
  }
  console.log(`users: ${users.size}, with employee_id: ${employeeIds.size}`);

  const resolve = (userId) => {
    const key = String(userId ?? "").trim();
    if (!key) return "";
    if (employeeByDocId.has(key)) return employeeByDocId.get(key);
    if (employeeIds.has(key)) return key;
    return "";
  };

  const attendance = await getDocs(collection(db, "attendance"));
  let stamped = 0;
  let skipped = 0;
  for (const record of attendance.docs) {
    const data = record.data();
    if (String(data.employee_id ?? "").trim()) continue;
    const employeeId = resolve(data.user_id);
    if (!employeeId) {
      skipped += 1;
      continue;
    }
    await updateDoc(doc(db, "attendance", record.id), { employee_id: employeeId });
    stamped += 1;
    if (stamped % 100 === 0) console.log(`  attendance: ${stamped} updated`);
  }
  console.log(`attendance: ${attendance.size} total, ${stamped} stamped, ${skipped} unresolved`);

  const notifications = await getDocs(collection(db, "notifications"));
  let notificationsStamped = 0;
  for (const notification of notifications.docs) {
    const data = notification.data();
    if (String(data.employee_id ?? "").trim()) continue;
    const employeeId = resolve(data.user_id);
    if (!employeeId) continue;
    await updateDoc(doc(db, "notifications", notification.id), { employee_id: employeeId });
    notificationsStamped += 1;
  }
  console.log(`notifications: ${notifications.size} total, ${notificationsStamped} stamped`);
  console.log("done");
}

main().catch((error) => {
  console.error("FAILED", error.code ?? "", error.message);
  process.exit(1);
});
