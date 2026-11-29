import assert from "node:assert/strict";
import { mock, test } from "node:test";
import type { Days } from "../src/domain/model.ts";

// The fixtures describe one week as seen from its final Sunday.
mock.timers.enable({ apis: ["Date"], now: new Date(2026, 10, 15, 12) });
const { dayTrend, month, stats, week } = await import("../src/web/insights.ts");

test("burn, intake and steps use independent coverage; net balance uses paired full-day logs", () => {
  const journal: Days = {
    "2026-11-09": { closed: true, intake: 1800, burn: 2200, steps: 10000 },
    "2026-11-10": { closed: false, intake: 500, burn: 2400, steps: 8000 },
    "2026-11-11": { closed: true, intake: 2000, burn: null, steps: 0 },
    "2026-11-15": { closed: false, steps: 1000 },
  };
  const weekly = week("2026-11-15", journal);
  assert.match(weekly, /1,900 <small>kcal/);
  assert.match(weekly, /2,300 <small>kcal/);
  assert.match(weekly, /400 <small>kcal/);
  assert.match(weekly, /1 of 7 days/);
  assert.match(weekly, /6,000 <small>/);
  assert.match(weekly, /3 full days/);
  assert.match(weekly, /Burn missing/);
});

test("recorded zero, partial, missing and future readings stay distinct", () => {
  const journal: Days = {
    "2026-11-14": { intake: 0, steps: 0, closed: true, burn: 0 },
    "2026-11-15": { intake: 50, steps: 200, closed: false },
    "2026-11-16": { intake: 1800, steps: 6000, closed: true, burn: 2200 },
  };
  for (const metric of ["balance", "steps"] as const) {
    const plot = dayTrend("2026-11-16", journal, metric);
    assert.match(plot, /Nov 16, Upcoming/);
    assert.doesNotMatch(plot, /6,000|NaN|Infinity/);
  }
  const steps = dayTrend("2026-11-16", journal, "steps");
  assert.match(steps, /Nov 14, 0 steps/);
  assert.match(steps, /Nov 15, 200 steps, partial/);
  assert.match(steps, /2 of 7 days recorded · 1 partial/);
  assert.match(dayTrend("2026-11-16", journal), /Nov 14, 0 kcal balance/);
  const full = stats("2026-11-16", journal, "week");
  assert.match(full, /There are no elapsed days/);
});

test("one reading is a single measurement; two equal readings render a flat finite line", () => {
  const journal: Days = { "2026-11-02": { weight: 185 } };
  assert.doesNotMatch(month("2026-11-15", journal), /<polyline/);
  journal["2026-11-05"] = { weight: 185 };
  const graph = month("2026-11-15", journal);
  assert.match(graph, /No change/);
  assert.match(graph, /2 dated weigh-ins/);
  assert.match(graph, /<polyline/);
  assert.doesNotMatch(graph, /NaN|Infinity/);
});

test("missing days prevent full-period energy equivalents even with seven complete logs", () => {
  const journal: Days = {};
  for (let day = 1; day <= 7; day++)
    journal["2026-11-0" + day] = { intake: 1800, burn: 1900, closed: true };
  assert.match(stats("2026-11-15", journal, "month"), /complete coverage of every finished day/);
  assert.doesNotMatch(stats("2026-11-15", journal, "month"), /3,500 kcal per pound/);
});

test("controls grouped by explicitly reported outing require three observations in both groups", () => {
  const journal: Days = {};
  for (let day = 1; day <= 6; day++)
    journal["2026-11-0" + day] = { control: "High", outing: day <= 3 };
  assert.match(stats("2026-11-15", journal), /Evenings out · Stayed in/);
  delete journal["2026-11-01"];
  assert.doesNotMatch(stats("2026-11-15", journal), /Evenings out · Stayed in/);
});

test("period boundaries across months use Monday-first weeks and leap-year calendar logic", () => {
  assert.match(week("2026-11-01", {}), /Oct 26 – Nov 1/);
  assert.match(month("2024-02-01", {}), /Feb 29, No entry/);
  assert.doesNotMatch(month("2024-02-01", {}), /data-date="2024-03-01"/);
});

test("intraday captures stay partial after midnight and after closing today's food log", () => {
  const day = {
    intake: 1200,
    burn: 1500,
    steps: 2100,
    closed: true,
    activityTimeZone: "America/New_York",
  };
  const journal = {
    "2026-11-13": { ...day, activityCapturedAt: "2026-11-14T13:00:00Z" },
    "2026-11-14": { ...day, activityCapturedAt: "2026-11-15T02:00:00Z" },
    "2026-11-15": { ...day, activityCapturedAt: "2026-11-15T17:00:00Z" },
  };
  assert.match(dayTrend("2026-11-15", journal), /1 of 7 days complete/);
  assert.match(dayTrend("2026-11-15", journal, "burn"), /3 of 7 days recorded · 2 partial/);
  assert.match(week("2026-11-15", journal), /1 full day/);
});

test("HealthSyncy-only days show watch burn even before any meals are logged", () => {
  const journal = { "2026-11-10": { burn: 1450, steps: 0 } };
  const weekly = week("2026-11-15", journal);
  assert.match(weekly, /1,450 <small>kcal/);
  assert.match(weekly, /0 of 7 days/);
  const statistics = stats("2026-11-15", journal, "week");
  assert.match(statistics, /Average watch burn/);
  assert.match(statistics, /1,450 kcal/);
  assert.doesNotMatch(statistics, /Cumulative deficit|Cumulative surplus/);
});
