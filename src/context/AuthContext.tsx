import AsyncStorage from "@react-native-async-storage/async-storage";
import { onAuthStateChanged, signOut } from "firebase/auth";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { auth } from "@/config/firebase";
import { findUserProfile, isReplacedAccount } from "@/services/authService";
import { AppUser } from "@/types";

const STORAGE_KEY = "auth_user";

interface AuthState {
  user: AppUser | null;
  loading: boolean;
  login: (user: AppUser) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!active) return;
      if (!firebaseUser) {
        setUser(null);
        setLoading(false);
        AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
        return;
      }
      try {
        const profile = await findUserProfile(firebaseUser);
        if (isReplacedAccount(profile, firebaseUser.uid)) {
          // A reset gave this employee a new account. The old password still
          // signs in to Firebase, so end the restored session here as well.
          await signOut(auth).catch(() => undefined);
          if (active) setUser(null);
          await AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
          return;
        }
        if (!active) return;
        setUser(profile);
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
      } catch {
        // Signed in but unreadable/unlinked: treat as signed out so the login
        // screen can explain, rather than running with an empty profile.
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const login = useCallback(async (nextUser: AppUser) => {
    setUser(nextUser);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(nextUser));
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setUser(null);
    await AsyncStorage.removeItem(STORAGE_KEY);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, logout }),
    [user, loading, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
