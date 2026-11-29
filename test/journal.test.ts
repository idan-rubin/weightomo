import assert from "node:assert/strict";
import { mock, test } from "node:test";
// Freeze the visitor's local clock before loading the calendar.
mock.timers.enable({ apis: ["Date"], now: new Date(2026, 10, 15, 12) });
const { localDateKey, START, TODAY, END, shiftDate, shiftMonth, weekRange } = await import(
  "../src/domain/calendar.ts"
);
const { dayView, entryList, monthlyHighlights, fridayEvidence, notesJournal } = await import(
  "../src/web/journal-view.ts"
);

test("period navigation respects calendar months and weeks across daylight saving", () => {
  assert.deepEqual(weekRange("2026-11-01"), ["2026-10-26", "2026-11-01"]);
  assert.equal(shiftDate("2026-11-01", 1), "2026-11-02");
  assert.equal(shiftMonth("2026-10-31", 1), "2026-11-15");
  assert.equal(shiftMonth("2026-11-15", -1), "2026-10-31");
});

test("the journal opens on the visitor's local day with access to historical dates", () => {
  assert.equal(TODAY, localDateKey(new Date()));
  assert.equal(END, TODAY);
  assert.ok(START < shiftDate(TODAY, -365));
});

test("empty days have no invented values and offer to sync the journal", () => {
  const empty = dayView(TODAY, {}, "balance");
  assert.match(empty, /No records for this day/);
  assert.match(empty, /data-action="sync"/);
  assert.doesNotMatch(empty, /sample|3:40 PM|<h3>From ChatGPT|captured/i);
  assert.doesNotMatch(entryList(TODAY, {}), /closeLog/);
  assert.match(entryList(TODAY, { intake: 0 }), /Finish food log/);
  assert.match(entryList(TODAY, { intake: 0, closed: true }), /Reopen food log/);
});

test("capture labels use the watch reporting time zone and appear only with metadata", () => {
  const day = {
    burn: 0,
    activityCapturedAt: "2026-11-15T02:55:00Z",
    activityTimeZone: "America/New_York",
  };
  const face = dayView(TODAY, { [TODAY]: day }, "burn");
  assert.match(face, /HealthSyncy · captured Nov 14, 2026, 9:55 PM EST/);
  assert.doesNotMatch(dayView(TODAY, { [TODAY]: { burn: 0 } }, "burn"), /captured|HealthSyncy/);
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

test("a date jump renders a bounded reel around the requested date including either endpoint", async () => {
  const { reelWindow } = await import("../src/web/date-reel.ts");
  const history = "1998-12-01";
  assert.deepEqual(reelWindow(history), [shiftDate(history, -42), shiftDate(history, 42)]);
  assert.deepEqual(reelWindow(START), [START, shiftDate(START, 42)]);
  assert.deepEqual(reelWindow(END), [shiftDate(END, -42), END]);
  assert.deepEqual(reelWindow(shiftDate(END, 1)), reelWindow(END));
});
