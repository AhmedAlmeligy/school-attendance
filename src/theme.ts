export const palette = {
  purple: "#5A2A83",
  purpleDark: "#341B52",
  purpleSoft: "#8B5CF6",
  teal: "#14B8A6",
  tealDeep: "#0F8F85",
  orange: "#E58A0C",
  amber: "#F59E0B",
  green: "#0E9F6E",
  greenDeep: "#0B7A55",
  red: "#E02424",
  redDeep: "#B91C1C",
  gray: "#6B7280",
  grayLight: "#9AA3AF",
  indigo: "#6366F1",
  violet: "#8B5CF6",
  slate: "#0F172A",
};

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textMuted: string;
  textInverse: string;
  primary: string;
  primarySoft: string;
  accent: string;
  present: string;
  late: string;
  absent: string;
  unknown: string;
  danger: string;
}

export const lightColors: ThemeColors = {
  background: "#F4F6FB",
  surface: "#FFFFFF",
  surfaceMuted: "#F6F7FB",
  border: "#E3E7EE",
  text: "#171A21",
  textMuted: "#6B7280",
  textInverse: "#FFFFFF",
  primary: palette.purple,
  primarySoft: "#F0E9F8",
  accent: palette.tealDeep,
  present: palette.greenDeep,
  late: palette.orange,
  absent: palette.red,
  unknown: palette.gray,
  danger: palette.redDeep,
};

export const darkColors: ThemeColors = {
  background: "#0C0F14",
  surface: "#151A21",
  surfaceMuted: "#1D242D",
  border: "#2A323D",
  text: "#F2F4F7",
  textMuted: "#9AA3AF",
  textInverse: "#FFFFFF",
  primary: "#7C3AED",
  primarySoft: "#241B3A",
  accent: palette.teal,
  present: "#22C58B",
  late: "#FBBF24",
  absent: "#F87171",
  unknown: palette.grayLight,
  danger: "#F87171",
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

export const radius = {
  sm: 12,
  md: 18,
  lg: 26,
};

/** Shared elevation, subtle enough for large data lists. */
export const shadows = {
  card: {
    shadowColor: "#0B1220",
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  raised: {
    shadowColor: "#0B1220",
    shadowOpacity: 0.14,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 5,
  },
};

export const type = {
  hero: 24,
  title: 20,
  heading: 17,
  body: 14,
  small: 12,
  tiny: 11,
};

export const statusLabels: Record<string, string> = {
  present: "حاضر",
  late: "متأخر",
  absent: "غائب",
};
