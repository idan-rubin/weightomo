/** Local calendar date represented as YYYY-MM-DD. */
export type DateKey = string;

export type Metric = "balance" | "intake" | "burn" | "steps";

export interface Entry {
  label: string;
  kcal: number;
  time: string;
  id?: string;
  late?: boolean;
  beforeCorrection?: number;
}

export interface Note {
  id?: string;
  time: string;
  theme: string;
  text: string;
}

export const maxNoteLength = 8000;

export interface Day {
  /** Capture instant and reporting zone for a HealthSyncy daily snapshot. */
  activityCapturedAt?: string;
  activityTimeZone?: string;
  intake?: number | null;
  burn?: number | null;
  intakeLow?: number | null;
  intakeHigh?: number | null;
  closed?: boolean;
  steps?: number | null;
  minutes?: number | null;
  km?: number | null;
  workout?: number | boolean | string | readonly string[] | null;
  weight?: number | null;
  control?: string | number | null;
  mood?: string | null;
  energy?: string | null;
  outing?: boolean | null;
  entries?: Entry[];
  notes?: Note[];
}

const controlScale = ["Low", "Mixed", "High"] as const;
export function normalizeControl(value: Day["control"]): (typeof controlScale)[number] | null {
  const rating = String(value ?? "")
    .trim()
    .toLowerCase();
  return (
    controlScale.find(
      (level, index) => rating === level.toLowerCase() || rating === String(index + 1),
    ) ?? null
  );
}

export function workoutCount(value: Day["workout"]): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.max(0, value);
  if (Array.isArray(value)) return value.length;
  if (typeof value === "boolean") return Number(value);
  if (typeof value === "string" && value.trim()) return 1;
  return null;
}

export function hasDayRecords(day: Day | undefined): boolean {
  if (!day) return false;
  const { intake, burn, steps, minutes, km, weight } = day;
  return (
    [intake, burn, steps, minutes, km, weight].some(Number.isFinite) ||
    workoutCount(day.workout) !== null ||
    typeof day.outing === "boolean" ||
    Boolean(
      normalizeControl(day.control) ||
      day.mood?.trim() ||
      day.energy?.trim() ||
      day.entries?.length ||
      day.notes?.length,
    )
  );
}

export type Days = Record<DateKey, Day>;

const entities: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeText(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (char) => entities[char] ?? char);
}
