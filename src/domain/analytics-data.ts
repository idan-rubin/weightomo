import { hasDayRecords, type Day, type Days } from "./model.ts";

import { TODAY } from "./calendar.ts";
const DAY_MS = 86_400_000;
const numberFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
export const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
export const shortDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
export const monthName = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export type Period = "week" | "month";
export type Measurement = "intake" | "burn" | "steps" | "weight" | "km" | "minutes";
export interface JournalRow {
  key: string;
  date: Date;
  day: Day;
  recorded: boolean;
}
export interface EnergyReading {
  row: JournalRow;
  intake: number;
  burn: number;
  gap: number;
}
export interface Reading {
  row: JournalRow;
  value: number;
}

export function dateOf(key: string): Date {
  return new Date(key + "T12:00:00Z");
}

export function dateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: Date, count: number): Date {
  return new Date(date.getTime() + count * DAY_MS);
}

export function mondayOfWeek(date: Date): Date {
  return addDays(date, -((date.getUTCDay() + 6) % 7));
}

export function bounds(date: Date, scope: Period): [Date, Date] {
  if (scope === "week") {
    const first = mondayOfWeek(date);
    return [first, addDays(first, 6)];
  }
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  return [new Date(Date.UTC(year, month, 1, 12)), new Date(Date.UTC(year, month + 1, 0, 12))];
}

export function journalRows(first: Date, last: Date, days: Days): JournalRow[] {
  const result: JournalRow[] = [];
  for (let date = first; date <= last; date = addDays(date, 1)) {
    const key = dateKey(date);
    const day = days[key];
    result.push({ key, date, day: day ?? {}, recorded: hasDayRecords(day) });
  }
  return result;
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function intakeRange(day: Day): { low: number; high: number } | null {
  const { intake, intakeLow, intakeHigh } = day;
  if (!isFiniteNumber(intake) || !isFiniteNumber(intakeLow) || !isFiniteNumber(intakeHigh))
    return null;
  return intakeLow <= intake && intake <= intakeHigh ? { low: intakeLow, high: intakeHigh } : null;
}

export function energyReading(row: JournalRow): EnergyReading | null {
  const { closed, burn, intake } = row.day;
  if (!isFinishedDay(row) || !closed || !isFiniteNumber(burn) || !isFiniteNumber(intake))
    return null;
  return { row, intake, burn, gap: burn - intake };
}

export function energyReadings(rows: JournalRow[]): EnergyReading[] {
  return rows.map(energyReading).filter((reading) => reading !== null);
}

export function readings(rows: JournalRow[], field: Measurement): Reading[] {
  const observations: Reading[] = [];
  for (const row of rows) {
    const value = row.day[field];
    if (row.key <= TODAY && isFiniteNumber(value)) observations.push({ row, value });
  }
  return observations;
}

export function isFinishedDay(row: JournalRow): boolean {
  if (row.key >= TODAY) return false;
  const { activityCapturedAt, activityTimeZone } = row.day;
  if (!activityCapturedAt || !activityTimeZone) return true;
  // A past date can still have only an intraday watch snapshot.
  const captureDay = new Intl.DateTimeFormat("sv-SE", {
    timeZone: activityTimeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(activityCapturedAt));
  return captureDay > row.key;
}

export function timeOff(day: Day): string | null {
  return day.timeOff?.trim() || null;
}

export function status(row: JournalRow): string {
  if (row.key > TODAY) return "Upcoming";
  if (timeOff(row.day)) return "Time off";
  if (!row.recorded) return "No entry";
  if (row.key === TODAY) return "In progress";
  if (!isFiniteNumber(row.day.burn)) return "Burn missing";
  if (!row.day.closed || !isFiniteNumber(row.day.intake)) return "Food log open";
  return "Partial";
}

export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

export function direction(gap: number): "balance" | "deficit" | "surplus" {
  if (gap === 0) return "balance";
  return gap > 0 ? "deficit" : "surplus";
}

export function rangeText(first: Date, last: Date): string {
  return shortDate.format(first) + " – " + shortDate.format(last);
}

export function total<T>(values: T[], pick: (value: T) => number): number {
  return values.reduce((sum, entry) => sum + pick(entry), 0);
}

export function mean<T>(values: T[], pick: (value: T) => number): number | null {
  return values.length ? total(values, pick) / values.length : null;
}
