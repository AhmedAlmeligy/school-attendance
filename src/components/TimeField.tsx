import DateTimePicker, {
  DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";
import React, { useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { useTheme } from "@/context/ThemeContext";
import { radius, spacing } from "@/theme";

export interface TimeFieldProps {
  /** Current value as "HH:MM". */
  value: string;
  onChange: (time: string) => void;
  hint?: string;
}

const FALLBACK: [number, number] = [7, 30];

function splitTime(value: string): [number, number] {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return FALLBACK;
  return [Math.min(23, Number(match[1])), Math.min(59, Number(match[2]))];
}

export function timeValueToDate(value: string): Date {
  const [hours, minutes] = splitTime(value);
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date;
}

export function dateToTimeValue(date: Date): string {
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function TimeField({ value, onChange, hint }: TimeFieldProps) {
  const { colors } = useTheme();
  const [iosOpen, setIosOpen] = useState(false);
  const [hours, minutes] = splitTime(value);

  function openPicker() {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: timeValueToDate(value),
        mode: "time",
        is24Hour: true,
        onChange: (event, selected) => {
          if (event.type === "set" && selected) onChange(dateToTimeValue(selected));
        },
      });
      return;
    }
    setIosOpen(true);
  }

  return (
    <View>
      <Pressable
        onPress={openPicker}
        accessibilityRole="button"
        accessibilityLabel={`اختيار الوقت، الوقت الحالي ${value}`}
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
        <Text
          style={{
            color: colors.primary,
            fontWeight: "700",
            fontSize: 22,
            fontVariant: ["tabular-nums"],
          }}
        >
          {String(hours).padStart(2, "0")}:{String(minutes).padStart(2, "0")}
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: 13 }}>
          {hint ?? "اضغطي لاختيار الوقت"}
        </Text>
      </Pressable>

      {iosOpen && (
        <View style={{ marginTop: spacing.sm, alignItems: "center" }}>
          <DateTimePicker
            value={timeValueToDate(value)}
            mode="time"
            is24Hour
            display="spinner"
            onChange={(event, selected) => {
              setIosOpen(false);
              if (event.type === "set" && selected) onChange(dateToTimeValue(selected));
            }}
          />
        </View>
      )}
    </View>
  );
}
