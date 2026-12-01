/**
 * Preview safety. Opening the app on the web is a preview of live data, so it
 * must never write to the production project. Native builds run with
 * `document` absent and keep full write access.
 *
 * `EXPO_PUBLIC_PREVIEW_READ_ONLY=1` forces read-only anywhere;
 * `EXPO_PUBLIC_PREVIEW_READ_ONLY=0` allows writes in a web build on purpose.
 */
const flag = process.env.EXPO_PUBLIC_PREVIEW_READ_ONLY;
const forcedOn = flag === "1" || flag === "true";
const forcedOff = flag === "0" || flag === "false";
const isWeb = typeof (globalThis as { document?: unknown }).document !== "undefined";

export const PREVIEW_READ_ONLY = forcedOff ? false : forcedOn || isWeb;

export const READ_ONLY_MESSAGE =
  "وضع المعاينة للقراءة فقط — لم يتم حفظ أي تغييرات في قاعدة البيانات.";

export class ReadOnlyPreviewError extends Error {
  constructor() {
    super(READ_ONLY_MESSAGE);
    this.name = "ReadOnlyPreviewError";
  }
}

/** Every mutating service call starts here, so no code path can slip through. */
export function assertWritesAllowed(): void {
  if (PREVIEW_READ_ONLY) throw new ReadOnlyPreviewError();
}
