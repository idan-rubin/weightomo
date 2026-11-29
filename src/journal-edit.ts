import type { Day } from "./model.ts";

export function applyPortionCorrection(day: Day): Day {
  const original = day.entries?.find((entry) => entry.id === "sample-yogurt");
  if (!original || day.intake == null || !Number.isFinite(day.intake)) return day;

  const calories = original.beforeCorrection ?? Math.round(original.kcal / 2);
  const corrected = { ...original, kcal: calories };
  if (original.beforeCorrection === undefined) corrected.beforeCorrection = original.kcal;
  else delete corrected.beforeCorrection;

  const updated = {
    ...day,
    intake: day.intake + (calories - original.kcal),
    entries: day.entries?.map((entry) => (entry === original ? corrected : entry)),
  };
  delete updated.intakeLow;
  delete updated.intakeHigh;
  return updated;
}
