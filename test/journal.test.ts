import assert from "node:assert/strict";
import test from "node:test";
import { shiftDate, shiftMonth, weekRange } from "../src/calendar.ts";
import { applyPortionCorrection } from "../src/journal-edit.ts";
import { dayView, monthlyHighlights, fridayEvidence, notesJournal } from "../src/journal-view.ts";
import type { Day } from "../src/model.ts";

test("period navigation respects calendar months and weeks across daylight saving", () => {
  assert.deepEqual(weekRange("2026-11-01"), ["2026-10-26", "2026-11-01"]);
  assert.equal(shiftDate("2026-11-01", 1), "2026-11-02");
  assert.equal(shiftMonth("2026-10-31", 1), "2026-11-15");
  assert.equal(shiftMonth("2026-11-15", -1), "2026-10-31");
});

test("correcting and undoing a portion preserve other meals and unitemized intake", () => {
  const day: Day = {
    intake: 1100,
    intakeLow: 1030,
    intakeHigh: 1200,
    entries: [
      { label: "Snack", time: "Afternoon", kcal: 90 },
      { id: "sample-yogurt", label: "Yogurt", time: "3 PM", kcal: 121 },
    ],
  };
  const corrected = applyPortionCorrection(day);
  assert.equal(corrected.intake, 1040);
  assert.equal(corrected.entries?.[0]?.kcal, 90);
  assert.equal(corrected.entries?.[1]?.kcal, 61);
  assert.equal(corrected.intakeHigh, undefined);
  assert.equal(day.intake, 1100);
  assert.equal(applyPortionCorrection(corrected).intake, day.intake);
  const deleted = { ...day, entries: [] };
  assert.equal(applyPortionCorrection(deleted), deleted);
});

test("rendered journal data is escaped on both the daily face and saved notes", () => {
  const date = "2026-11-15";
  const days = {
    [date]: {
      intake: 1200,
      burn: 1200,
      notes: [{ text: "A < B & C", time: "<test>", theme: "<em>Sample</em>" }],
    },
  };
  const face = dayView(date, days, "balance");
  const notes = notesJournal([date], days);
  assert.match(face, /Calorie balance/);
  assert.doesNotMatch(face, /Estimated deficit/);
  for (const markup of [face, notes]) {
    assert.match(markup, /A &lt; B &amp; C/);
    assert.match(markup, /&lt;test&gt;/);
    assert.doesNotMatch(markup, /<test>/);
  }
  assert.match(notes, /&lt;em&gt;Sample&lt;\/em&gt;/);
});

test("the Friday card and its drilldown count normalized check-ins and exclude unknown ratings", () => {
  const days = {
    "2026-09-25": { control: 3, outing: true },
    "2026-10-02": { control: " high ", outing: true },
    "2026-10-09": { control: "LOW", outing: true },
    "2026-10-16": { control: "unrated", outing: true },
    "2026-10-23": { control: "3", outing: false },
    "2026-10-30": { control: "mixed", outing: false },
    "2026-11-06": { control: 1, outing: false },
  };
  assert.match(
    monthlyHighlights("2026-11-15", days),
    /2 of 3 Fridays out and 1 of 3 Fridays at home/,
  );
  const evidence = fridayEvidence(days);
  assert.match(evidence, /2 of 3 Fridays rated high/);
  assert.match(evidence, /1 of 3 Fridays rated high/);
  assert.doesNotMatch(evidence, /data-date="2026-10-16"/);
});
