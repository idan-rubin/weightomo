import {
  addDays,
  dateKey,
  dateOf,
  energyReadings,
  isFiniteNumber,
  journalRows,
  mean,
} from "./analytics-data.ts";
import { TODAY } from "./calendar.ts";
import type { DateKey, Days } from "./model.ts";

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 28;
const KCAL_PER_POUND = 3500;

export interface TrendPoint {
  key: DateKey;
  date: Date;
  weight: number;
  trend: number;
  smoothed: boolean;
  pace: number | null;
}

export interface GoalStep {
  weight: number;
  reached: DateKey | null;
  expected: DateKey | null;
}

export interface LogCheck {
  days: number;
  complete: number;
  predicted: number;
  measured: number;
  kcalPerDay: number;
}

export function tenths(value: number): number {
  return Math.round(value * 10) / 10;
}

export function weightTrend(days: Days): TrendPoint[] {
  const weighIns = Object.keys(days)
    .filter((key) => key <= TODAY)
    .sort()
    .flatMap((key) => {
      const weight = days[key]?.weight;
      const date = dateOf(key);
      return isFiniteNumber(weight)
        ? [{ key, date, weight, at: Math.round(date.getTime() / DAY_MS) }]
        : [];
    });
  return weighIns.map(({ key, date, weight, at }, index) => {
    const recent = weighIns
      .slice(0, index + 1)
      .filter((earlier) => at - earlier.at <= WINDOW_DAYS)
      .map((earlier) => ({ x: earlier.at - at, y: earlier.weight }));
    const x = mean(recent, (point) => point.x) ?? 0;
    const y = mean(recent, (point) => point.y) ?? weight;
    const spread = recent.reduce((sum, point) => sum + (point.x - x) ** 2, 0);
    const slope = spread
      ? recent.reduce((sum, point) => sum + (point.x - x) * (point.y - y), 0) / spread
      : 0;
    const smoothed = recent.length >= 3;
    const span = -Math.min(...recent.map((point) => point.x));
    return {
      key,
      date,
      weight,
      trend: y - slope * x,
      smoothed,
      pace: smoothed && span >= 14 ? slope : null,
    };
  });
}

export function projectedDate(point: TrendPoint, target: number): DateKey | null {
  const remaining = tenths(target - point.trend);
  if (point.pace === null || !remaining || Math.sign(remaining) !== Math.sign(point.pace))
    return null;
  const days = Math.ceil(remaining / point.pace - 1e-9);
  return days > 365 ? null : dateKey(addDays(point.date, days));
}

export function goalSteps(points: TrendPoint[], target: number): GoalStep[] {
  const first = points.at(0);
  const last = points.at(-1);
  if (!first || !last) return [];
  const start = tenths(first.trend);
  const direction = Math.sign(target - start);
  if (!direction) return [];
  const distance = Math.abs(target - start);
  const size = distance <= 6 ? 1 : distance <= 12 ? 2 : distance <= 30 ? 5 : 10;
  const marks: number[] = [];
  let mark = (direction < 0 ? Math.floor(start / size) : Math.ceil(start / size)) * size;
  if (mark === start) mark += direction * size;
  for (; direction * (target - mark) > 0; mark += direction * size) marks.push(mark);
  marks.push(target);
  return marks.map((weight) => {
    const reached = points.find((point) => direction * (tenths(point.trend) - weight) >= 0);
    return {
      weight,
      reached: reached?.key ?? null,
      expected: reached ? null : projectedDate(last, weight),
    };
  });
}

export function logCheck(first: TrendPoint, last: TrendPoint, days: Days): LogCheck | null {
  const rows = journalRows(first.date, addDays(last.date, -1), days);
  const complete = energyReadings(rows);
  const gap = mean(complete, (reading) => reading.gap);
  if (rows.length < 14 || complete.length < 7 || complete.length < rows.length * 0.8) return null;
  if (gap === null) return null;
  const predicted = (-gap * rows.length) / KCAL_PER_POUND;
  const measured = last.trend - first.trend;
  return {
    days: rows.length,
    complete: complete.length,
    predicted,
    measured,
    kcalPerDay: ((measured - predicted) * KCAL_PER_POUND) / rows.length,
  };
}
