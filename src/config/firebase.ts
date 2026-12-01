import AsyncStorage from "@react-native-async-storage/async-storage";
import { deleteApp, getApp, getApps, initializeApp } from "firebase/app";
import {
  Auth,
  Persistence,
  getAuth,
  inMemoryPersistence,
  initializeAuth,
  signOut,
} from "firebase/auth";
import {
  Firestore,
  collection,
  getFirestore,
  initializeFirestore,
} from "firebase/firestore";

// Firebase project recovered from the released APK bundle.
const firebaseConfig = {
  apiKey: "AIzaSyBNyqYha38F6k7YmEY0FXaTuxw-uMLhv4Q",
  authDomain: "school-attendance-app-84bae.firebaseapp.com",
  projectId: "school-attendance-app-84bae",
  storageBucket: "school-attendance-app-84bae.firebasestorage.app",
  messagingSenderId: "565324128978",
  appId: "1:565324128978:web:1045b6e7679628464e830b",
  measurementId: "G-BG9SY0NN5N",
  databaseURL:
    "https://school-attendance-app-84bae-default-rtdb.asia-southeast1.firebasedatabase.app",
};

export const firebaseApp = getApps().length
  ? getApp()
  : initializeApp(firebaseConfig);

let firestore: Firestore;
try {
  // Long polling keeps Firestore usable on React Native networks that block
  // streaming responses.
  firestore = initializeFirestore(firebaseApp, {
    experimentalForceLongPolling: true,
    ignoreUndefinedProperties: true,
  });
} catch {
  firestore = getFirestore(firebaseApp);
}

export const db = firestore;

/**
 * Native builds keep the session in AsyncStorage so a teacher is not asked for
 * her password on every launch; the web build uses the browser's default
 * persistence. `getReactNativePersistence` only exists in the React Native
 * build of `firebase/auth`, so it is looked up at runtime instead of imported.
 */
function createAuth(): Auth {
  try {
    const authModule = require("firebase/auth") as {
      getReactNativePersistence?: (storage: unknown) => Persistence;
    };
    if (!authModule.getReactNativePersistence) throw new Error("web build");
    return initializeAuth(firebaseApp, {
      persistence: authModule.getReactNativePersistence(AsyncStorage),
    });
  } catch {
    return getAuth(firebaseApp);
  }
}

export const auth: Auth = createAuth();

/**
 * A short-lived second Firebase app, used by the admin to create a teacher's
 * account without touching the signed-in admin session. Its credential lives in
 * memory only, so no teacher's session is ever left on the admin's device.
 */
export function createProvisioningAuth(): {
  auth: Auth;
  dispose: () => Promise<void>;
} {
  const name = `provision-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const app = initializeApp(firebaseConfig, name);
  let provisionAuth: Auth;
  try {
    provisionAuth = initializeAuth(app, { persistence: inMemoryPersistence });
  } catch {
    provisionAuth = getAuth(app);
  }
  return {
    auth: provisionAuth,
    dispose: async () => {
      await signOut(provisionAuth).catch(() => undefined);
      await deleteApp(app).catch(() => undefined);
    },
  };
}

export const collections = {
  users: () => collection(db, "users"),
  attendance: () => collection(db, "attendance"),
  notifications: () => collection(db, "notifications"),
  settings: () => collection(db, "settings"),
  reports: () => collection(db, "reports"),
};
