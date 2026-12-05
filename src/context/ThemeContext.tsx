import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  ThemeColors,
  darkColors,
  lightColors,
} from "@/theme";

// v2: the dark theme is the app's default (matching the web build), so a
// preference saved under the old key must not keep an upgraded install light.
const STORAGE_KEY = "admin-theme-v2";

interface ThemeState {
  darkMode: boolean;
  colors: ThemeColors;
  toggleTheme: () => Promise<void>;
  setDarkMode: (value: boolean) => Promise<void>;
}

const ThemeContext = createContext<ThemeState | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [darkMode, setDarkModeState] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (stored === "dark") setDarkModeState(true);
        if (stored === "light") setDarkModeState(false);
      })
      .catch(() => undefined);
  }, []);

  const setDarkMode = useCallback(async (value: boolean) => {
    setDarkModeState(value);
    await AsyncStorage.setItem(STORAGE_KEY, value ? "dark" : "light");
  }, []);

  const toggleTheme = useCallback(async () => {
    await setDarkMode(!darkMode);
  }, [darkMode, setDarkMode]);

  const value = useMemo(
    () => ({
      darkMode,
      colors: darkMode ? darkColors : lightColors,
      toggleTheme,
      setDarkMode,
    }),
    [darkMode, toggleTheme, setDarkMode]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeState {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider");
  return context;
}
