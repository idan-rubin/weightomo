import { maxNoteLength, type Day, type Entry, type Note } from "../domain/model.ts";

export class JournalError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function validMonth(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function validRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= limit;
}

function quantity(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= Number.MAX_SAFE_INTEGER
  );
}

function validEntry(value: unknown): value is Entry {
  return (
    isRecord(value) &&
    Object.keys(value).every((k) =>
      ["label", "kcal", "time", "id", "late", "beforeCorrection"].includes(k),
    ) &&
    text(value.label, 400) &&
    quantity(value.kcal) &&
    typeof value.time === "string" &&
    value.time.length <= 100 &&
    (value.id === undefined || text(value.id, 160)) &&
    (value.late === undefined || typeof value.late === "boolean") &&
    (value.beforeCorrection === undefined || quantity(value.beforeCorrection))
  );
}

function validNote(value: unknown): value is Note {
  return (
    isRecord(value) &&
    Object.keys(value).every((k) => ["theme", "text", "time", "id"].includes(k)) &&
    text(value.theme, 240) &&
    text(value.text, maxNoteLength) &&
    typeof value.time === "string" &&
    value.time.length <= 100 &&
    (value.id === undefined || text(value.id, 160))
  );
}

function validItems<T extends { id?: string }>(
  value: unknown,
  valid: (item: unknown) => item is T,
): boolean {
  if (!Array.isArray(value) || value.length > 256 || !value.every(valid)) return false;
  const ids = value.flatMap((item) => (item.id ? [item.id] : []));
  return new Set(ids).size === ids.length;
}

export function validActivityTimestamp(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value))
    return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value;
}

export function validTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 80 || !/^[A-Za-z][A-Za-z0-9_+/-]*$/.test(value))
    return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function validDay(value: unknown): value is Day {
  if (!isRecord(value) || "activityCapturedAt" in value !== "activityTimeZone" in value)
    return false;
  return Object.entries(value).every(([key, v]) => {
    switch (key) {
      case "activityCapturedAt":
        return validActivityTimestamp(v);
      case "activityTimeZone":
        return validTimeZone(v);
      case "burn":
      case "intake":
      case "intakeLow":
      case "intakeHigh":
      case "km":
      case "minutes":
        return v === null || quantity(v);
      case "weight":
        return v === null || (quantity(v) && v > 0);
      case "steps":
        return v === null || validRevision(v);
      case "closed":
        return typeof v === "boolean";
      case "outing":
        return v === null || typeof v === "boolean";
      case "control":
        return (
          v === null || text(v, 80) || (Number.isInteger(v) && Number(v) >= 1 && Number(v) <= 3)
        );
      case "mood":
      case "energy":
      case "timeOff":
        return v === null || text(v, 80);
      case "workout":
        return (
          v === null ||
          typeof v === "boolean" ||
          validRevision(v) ||
          text(v, 160) ||
          (Array.isArray(v) && v.length <= 128 && v.every((x) => text(x, 160)))
        );
      case "entries":
        return validItems(v, validEntry);
      case "notes":
        return validItems(v, validNote);
      default:
        return false;
    }
  });
}

export const MAX_JOURNAL_BYTES = 128 * 1024;

/** Enforce the body limit even if Content-Length is absent or inaccurate. */
export async function readJsonBody(request: Request): Promise<unknown> {
  if (
    request.headers.get("Content-Type")?.split(";")[0]?.trim().toLowerCase() !== "application/json"
  ) {
    throw new JournalError(415, "Use application/json.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new JournalError(400, "A JSON body is required.");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let contents = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_JOURNAL_BYTES) {
        await reader.cancel();
        throw new JournalError(413, "This journal update is too large.");
      }
      contents += decoder.decode(value, { stream: true });
    }
    return JSON.parse(contents + decoder.decode());
  } catch (error) {
    if (error instanceof JournalError) throw error;
    throw new JournalError(400, "Invalid JSON body.");
  } finally {
    reader.releaseLock();
  }
}
