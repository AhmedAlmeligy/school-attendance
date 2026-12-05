import React from "react";
import { Text, View } from "react-native";
import { useTheme } from "@/context/ThemeContext";
import { radius, spacing } from "@/theme";

export interface TimeFieldProps {
  /** Current value as "HH:MM". */
  value: string;
  onChange: (time: string) => void;
  hint?: string;
}

function splitTime(value: string): [number, number] {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return [7, 30];
  return [Math.min(23, Number(match[1])), Math.min(59, Number(match[2]))];
}

/** The browser's own time picker on web; the native picker lives in TimeField.tsx. */
export function TimeField({ value, onChange, hint }: TimeFieldProps) {
  const { colors } = useTheme();
  const [hours, minutes] = splitTime(value);

  return (
    <View
      style={{
        flexDirection: "row-reverse",
        alignItems: "center",
        justifyContent: "space-between",
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surfaceMuted,
        borderRadius: radius.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
      }}
    >
      <input
        type="time"
        value={`${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) => onChange(event.target.value)}
        aria-label="اختيار الوقت"
        style={{
          border: "none",
          outline: "none",
          background: "transparent",
          color: colors.primary,
          fontWeight: 700,
          fontSize: 22,
          fontVariantNumeric: "tabular-nums",
          direction: "ltr",
        }}
      />
      <Text style={{ color: colors.textMuted, fontSize: 13 }}>
        {hint ?? "اضغطي لاختيار الوقت"}
      </Text>
    </View>
  );
}
