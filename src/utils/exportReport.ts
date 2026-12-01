import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

export type ReportCell = string | number;

/**
 * Writes an Excel-compatible CSV (UTF-8 with BOM so Arabic renders correctly)
 * and opens the system share sheet.
 */
export async function exportAttendanceReport(
  filename: string,
  headers: string[],
  rows: ReportCell[][]
): Promise<string> {
  const escape = (cell: ReportCell) =>
    `"${String(cell).replace(/"/g, '""')}"`;
  const csv =
    "\uFEFF" +
    [headers, ...rows].map((row) => row.map(escape).join(",")).join("\r\n");

  const uri = `${FileSystem.cacheDirectory}${filename}`;
  await FileSystem.writeAsStringAsync(uri, csv, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: "text/csv",
      dialogTitle: "تصدير التقرير",
      UTI: "public.comma-separated-values-text",
    });
  }
  return uri;
}
