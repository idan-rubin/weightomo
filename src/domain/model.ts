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
