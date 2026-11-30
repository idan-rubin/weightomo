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
  const plot = dayTrend("2026-11-16", journal);
  assert.equal(plot.match(/Nov 16, Upcoming/g)?.length, 2);
  assert.doesNotMatch(plot, /6,000|1,800|2,200|NaN|Infinity/);
  assert.match(plot, /Nov 14, 0 steps/);
  assert.match(plot, /Nov 15, 200 steps, partial/);
  assert.match(plot, /2 of 7 days recorded · 1 partial/);
  assert.match(plot, /Nov 14, intake 0 kcal, burn 0 kcal, 0 kcal balance/);
  assert.match(plot, /Nov 15, intake 50 kcal \(partial\)"/);
  const full = stats("2026-11-16", journal, "week");
  assert.match(full, /There are no elapsed days/);
});

test("intake and burn share one scale so each day compares directly", () => {
  const journal: Days = {
    "2026-11-13": { intake: 2500, burn: 2000, closed: true },
    "2026-11-14": { intake: 1000, burn: 2000, closed: true, steps: 8000 },
    "2026-11-15": { burn: 500 },
  };
  const plot = dayTrend("2026-11-15", journal);
  assert.match(plot, /<h4>Intake and burn<\/h4>/);
  assert.match(plot, /wa-key intake">Intake<\/span><span class="wa-key burn">Burn/);
  assert.match(plot, /Nov 13, intake 2,500 kcal, burn 2,000 kcal, 500 kcal surplus/);
  assert.match(
    plot,
    />−500<\/span><span class="wa-column-track" aria-hidden="true"><i class="wa-bar intake" style="--height:100%"><\/i><i class="wa-bar burn" style="--height:80%">/,
  );
  assert.match(plot, /Nov 14, intake 1,000 kcal, burn 2,000 kcal, 1,000 kcal deficit/);
  assert.match(plot, />\+1,000<\/span>/);
  assert.match(plot, /Nov 15, burn 500 kcal \(partial\)"/);
  assert.match(
    plot,
    /<i class="wa-bar intake wa-none"><\/i><i class="wa-bar burn wa-partial" style="--height:20%">/,
  );
  assert.match(plot, /2 of 7 days complete · 1 partial · \+&nbsp;deficit, −&nbsp;surplus/);
  assert.match(plot, /Scale 0–2,500 kcal/);
  assert.match(plot, /<h4>Steps<\/h4>/);
  assert.doesNotMatch(plot, /data-series|aria-pressed/);
});

test("an intake estimate range is drawn on its bar and sets the scale", () => {
  const journal: Days = {
    "2026-11-13": { intake: 2000, intakeLow: 1800, intakeHigh: 2500, burn: 2200, closed: true },
    "2026-11-14": { intake: 1000, intakeLow: 1000, intakeHigh: 1000, burn: 2000, closed: true },
    "2026-11-15": { intake: 900, intakeLow: 1200, intakeHigh: 1500 },
  };
  const plot = dayTrend("2026-11-15", journal);
  assert.match(
    plot,
    /Nov 13, intake 2,000 kcal, range 1,800–2,500, burn 2,200 kcal, 200 kcal deficit/,
  );
  assert.match(
    plot,
    /<i class="wa-bar intake" style="--height:80%"><b class="wa-range" style="--from:90%;--span:35%"><\/b><\/i>/,
  );
  assert.match(plot, /Scale 0–2,500 kcal/);
  assert.match(plot, /wa-rangekey">Estimate range/);
  assert.equal(plot.match(/class="wa-range"/g)?.length, 1);
  delete journal["2026-11-13"];
  assert.doesNotMatch(dayTrend("2026-11-15", journal), /wa-range/);
});

test("one reading is a single measurement; two equal readings render a flat finite line", () => {
  const journal: Days = { "2026-11-02": { weight: 185 } };
  assert.doesNotMatch(month("2026-11-15", journal), /<polyline/);
  journal["2026-11-05"] = { weight: 185 };
  const graph = month("2026-11-15", journal);
  assert.match(graph, /No change/);
  assert.match(graph, /2 dated weigh-ins/);
  assert.match(graph, /<polyline/);
  assert.match(graph, /<h3>Measured weight<\/h3>/);
  assert.doesNotMatch(graph, /NaN|Infinity|wa-trendline/);
});

test("three weigh-ins in four weeks become a trend that one high reading barely moves", () => {
  const journal: Days = {
    "2026-10-25": { weight: 185 },
    "2026-11-01": { weight: 184 },
    "2026-11-08": { weight: 183 },
    "2026-11-15": { weight: 185 },
  };
  const graph = month("2026-11-15", journal);
  assert.match(graph, /<h3>Weight trend<\/h3>/);
  assert.match(graph, /<strong>184\.1 <small>lb<\/small><\/strong><span>0\.1 lb up<\/span>/);
  assert.match(graph, /Latest weigh-in 185\.0 lb · Nov 15/);
  assert.match(graph, /<title>Nov 15 · 185\.0 lb · trend 184\.1 lb<\/title>/);
  assert.match(graph, /<title>Nov 1 · 184\.0 lb<\/title>/);
  assert.match(graph, /wa-key wa-weighin">Weigh-in<\/span><span class="wa-key wa-trendline">Trend/);
  const full = stats("2026-11-15", journal, "month");
  assert.match(
    full,
    /Weight trend change<small>Nov 1 – Nov 15 · 3 weigh-ins<\/small><\/div><strong>\+0\.1 lb/,
  );
  assert.match(
    full,
    /Weight trend<small>Nov 15 · weighed 185\.0 lb<\/small><\/div><strong>184\.1 lb/,
  );
  assert.match(full, /Pace<small>[^<]+<\/small><\/div><strong>−0\.1 lb a week/);
  delete journal["2026-10-25"];
  delete journal["2026-11-01"];
  assert.match(month("2026-11-15", journal), /<h3>Measured weight<\/h3>/);
});

test("the log is set beside the scale once two weeks between weigh-ins are mostly complete", () => {
  const journal: Days = {};
  for (let day = 1; day <= 14; day++)
    journal["2026-11-" + String(day).padStart(2, "0")] = { intake: 1700, burn: 2200, closed: true };
  journal["2026-11-01"]!.weight = 184;
  journal["2026-11-15"] = { weight: 182 };
  const matching = stats("2026-11-15", journal, "month");
  assert.match(
    matching,
    /Your log predicts<small>Nov 1 – Nov 15 · 14 of 14 days complete<\/small><\/div><strong>≈−2\.0 lb/,
  );
  assert.match(
    matching,
    /Your log predicts −2\.0 lb and your weight moved −2\.0 lb\. The two match/,
  );
  assert.doesNotMatch(matching, /Rough energy equivalent|counted at your average/);

  journal["2026-11-15"] = { weight: 183 };
  const short = stats("2026-11-15", journal, "month");
  assert.match(
    short,
    /your weight moved −1\.0 lb\. That gap is about 250 kcal a day\. Portions may run larger/,
  );

  journal["2026-11-15"] = { weight: 181 };
  delete journal["2026-11-07"]!.intake;
  delete journal["2026-11-08"]!.burn;
  const ahead = stats("2026-11-15", journal, "month");
  assert.match(ahead, /12 of 14 days complete/);
  assert.match(ahead, /about 250 kcal a day in your favor\. Portions may run smaller/);
  assert.match(ahead, /with the 2 incomplete days counted at your average/);

  delete journal["2026-11-09"]!.burn;
  const sparse = stats("2026-11-15", journal, "month");
  assert.doesNotMatch(sparse, /Your log predicts/);
  assert.match(sparse, /complete coverage of every finished day/);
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

test("the balance is compared across the same groups once each has three complete days", () => {
  const journal: Days = {};
  for (let day = 2; day <= 14; day++)
    journal["2026-11-" + String(day).padStart(2, "0")] = {
      intake: [7, 8, 14].includes(day) ? 2600 : 1900,
      burn: 2200,
      closed: true,
      outing: [6, 7, 8, 13].includes(day),
    };
  const full = stats("2026-11-15", journal);
  assert.match(
    full,
    /Average daily balance<small>Sat–Sun · Mon–Thu · 3 and 8 complete days<\/small><\/div><strong>400\u00a0surplus · 300\u00a0deficit/,
  );
  assert.match(
    full,
    /Average daily balance<small>Evenings out · Stayed in · 4 and 9 complete days<\/small><\/div><strong>50\u00a0surplus · 222\u00a0deficit/,
  );
  assert.doesNotMatch(full, /Friday · Mon–Thu/);
  assert.match(full, /something to notice, not proof of a cause/);
  journal["2026-11-14"]!.closed = false;
  assert.doesNotMatch(stats("2026-11-15", journal), /Sat–Sun · Mon–Thu/);
});

test("a day marked as time off reads as intended in every view instead of missing", () => {
  const journal: Days = {
    "2026-11-09": { intake: 1800, burn: 2200, closed: true },
    "2026-11-10": { timeOff: "Sick" },
    "2026-11-11": { timeOff: " Sick ", burn: 2000, steps: 1200 },
    "2026-11-12": { timeOff: "Holiday", intake: 2500, burn: 2200, closed: true },
    "2026-11-13": { burn: 2100 },
  };
  const weekly = week("2026-11-15", journal);
  assert.match(weekly, /<span>Tue 10<\/span>\s*<span><\/span><span class="ws-rowvalue ">Time off/);
  assert.match(weekly, /<span>Wed 11<\/span>\s*<span><\/span><span class="ws-rowvalue ">Time off/);
  assert.match(weekly, /<span>Thu 12<\/span>[\s\S]*?300 surplus/);
  assert.match(weekly, /2 of 7 days with a complete balance · 2 time off/);
  assert.match(weekly, /2,100 kcal burned/);

  const calendar = month("2026-11-15", journal);
  assert.match(calendar, /aria-label="Nov 10, Time off">10<i class="ws-dot ws-off">/);
  assert.match(calendar, /aria-label="Nov 12, 300 kcal surplus">12<i class="ws-dot ws-surplus">/);
  assert.match(calendar, /<i class="ws-dot ws-off"><\/i>Time off<\/span>/);

  const plot = dayTrend("2026-11-13", journal);
  assert.match(plot, /aria-label="Nov 10, Time off"[^>]*>\s*<span class="wa-column-value">off</);
  assert.match(
    plot,
    /aria-label="Nov 11, burn 2,000 kcal"[^>]*>\s*<span class="wa-column-value">off</,
  );
  assert.match(
    plot,
    /aria-label="Nov 10, Time off"[^>]*>\s*<span class="wa-column-value">off<\/span><span class="wa-column-track" aria-hidden="true"><i class="wa-bar steps wa-none">/,
  );

  const full = stats("2026-11-15", journal, "week");
  assert.match(full, /Time off<small>3 days<\/small><\/div><strong>Sick 2 · Holiday 1/);
});

test("the week and the month each group their content into two halves", () => {
  const journal: Days = {
    "2026-11-09": { intake: 1800, burn: 2200, closed: true, weight: 182 },
    "2026-11-10": { intake: 2000, burn: 2100, closed: true },
  };
  const weekly = week("2026-11-10", journal, '<section class="weekReview">Review</section>');
  assert.match(
    weekly,
    /^<section class="ws-view ws-week">[\s\S]*wa-overview[\s\S]*weekReview[\s\S]*<div class="ws-days"><div class="ws-heading"><h3>Recorded days/,
  );
  const [lead, rest] = month("2026-11-10", journal, '<section class="goalCard"></section>').split(
    '<div class="ws-rest">',
  );
  assert.match(lead!, /^<section class="ws-view ws-month">[\s\S]*<div class="ws-lead">/);
  assert.match(lead!, /wa-weight[\s\S]*wa-overview/);
  assert.doesNotMatch(lead!, /goalCard|ws-calendar/);
  assert.match(rest!, /^<section class="goalCard">[\s\S]*Journal calendar[\s\S]*ws-calendar/);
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
  const plot = dayTrend("2026-11-15", journal);
  assert.match(plot, /1 of 7 days complete · 2 partial/);
  assert.match(plot, /3 of 7 days recorded · 2 partial/);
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

test("empty periods offer one import action and retain calendar navigation", () => {
  const oldData = { "2026-10-02": { burn: 1850, intake: 1740, closed: true } };
  const weekly = week("2026-11-15", oldData);
  const monthly = month("2026-11-15", oldData, "<section>Target 170 lb</section>");
  const statistics = stats("2026-11-15", oldData);
  for (const view of [weekly, monthly, statistics]) {
    assert.match(view, /No entries for this (week|month)/);
    assert.equal(view.match(/data-action="sync">Bring entries from chat/g)?.length, 1);
    assert.equal(view.match(/data-action="foodEditor">Log food/g)?.length, 1);
    assert.doesNotMatch(
      view,
      /Daily averages|Measured weight|Activity|Energy balance|How the days felt|ws-dayrow|ws-legend/,
    );
  }
  assert.match(monthly, /Target 170 lb/);
  assert.match(monthly, /data-date="2026-11-03"/);
});

test("a solitary partial watch reading appears without fabricated balances or averages", () => {
  const journal = { "2026-11-15": { burn: 0 } };
  const weekly = week("2026-11-15", journal);
  const statistics = stats("2026-11-15", journal, "week");
  assert.match(weekly, /0 of 7 days with a complete balance/);
  assert.doesNotMatch(weekly, /Daily averages|No entries for this week/);
  assert.match(statistics, /Latest watch burn/);
  assert.match(statistics, /0 kcal/);
  assert.match(statistics, /Partial reading/);
  assert.doesNotMatch(statistics, /Average watch burn|Cumulative|No weigh-ins|No ratings/);
});

test("notes-only periods link to their journal entry and wait for measurable statistics", () => {
  const journal = {
    "2026-11-14": { notes: [{ time: "16:30", theme: "Reflection", text: "Went for a walk." }] },
  };
  const statistics = stats("2026-11-15", journal, "week");
  assert.match(statistics, /View entry for Nov 14/);
  assert.doesNotMatch(statistics, /No entries for this|Energy balance|How the days felt|Patterns/);
});

test("empty document shells and activity timestamps are not observations", () => {
  const journal = {
    "2026-11-10": { entries: [], notes: [], closed: true, intake: null, weight: null },
    "2026-11-11": { activityCapturedAt: "2026-11-11T12:00:00Z", activityTimeZone: "UTC" },
  };
  assert.match(week("2026-11-15", journal), /No entries for this week/);
  assert.match(stats("2026-11-15", journal, "week"), /No entries for this week/);
  assert.match(month("2026-11-15", journal), /Nov 11, No entry/);
  assert.match(
    stats("2026-11-15", { "2026-11-11": { workout: false } }, "week"),
    /Workouts recorded/,
  );
});
