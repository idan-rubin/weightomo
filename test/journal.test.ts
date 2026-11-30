import assert from "node:assert/strict";
import { mock, test } from "node:test";
// Freeze the visitor's local clock before loading the calendar.
mock.timers.enable({ apis: ["Date"], now: new Date(2026, 10, 15, 12) });
const { localDateKey, START, TODAY, END, shiftDate, shiftMonth, weekRange } =
  await import("../src/domain/calendar.ts");
const { dayView, entryList, monthlyHighlights, fridayEvidence, notesJournal } =
  await import("../src/web/journal-view.ts");
const { editNoteText, updateFeedback } = await import("../src/web/journal-actions.ts");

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

test("a fresh journal has two clear actions and no empty analytics", () => {
  const empty = dayView(TODAY, {}, "balance", true);
  assert.match(empty, /Start your journal/);
  assert.match(empty, /class="pill primary" data-action="foodEditor">Log food/);
  assert.match(empty, /data-action="sync">Bring entries from chat/);
  assert.doesNotMatch(
    empty,
    /kcal|daily-metrics|wa-trend|Chart metric|Recent entries|Watch burn|From ChatGPT|sample|captured/i,
  );
  assert.doesNotMatch(entryList(TODAY, {}), /closeLog/);
  assert.match(entryList(TODAY, { intake: 0 }), /Finish food log/);
  assert.match(entryList(TODAY, { intake: 0, closed: true }), /Reopen food log/);
});

test("an empty date window in an established journal does not restart onboarding", () => {
  const today = dayView(TODAY, {}, "balance", false);
  assert.match(today, /No entries for this day/);
  assert.doesNotMatch(today, /Start your journal/);
  const historical = dayView("2026-11-01", {}, "balance", true);
  assert.match(historical, /No entries for this day/);
});

test("empty dates preserve recorded history within the selected seven days", () => {
  const days = { "2026-11-14": { steps: 0 }, "2026-11-08": { intake: 600 } };
  const empty = dayView(TODAY, days, "balance");
  assert.match(empty, /No entries for this day/);
  assert.match(empty, /7-day steps/);
  assert.match(empty, /Nov 14, 0 steps/);
  assert.doesNotMatch(empty, /7-day intake|7-day balance|Scale 0–0|data-series/);
  assert.doesNotMatch(dayView(TODAY, { "2026-11-08": { steps: 0 } }, "steps"), /wa-trend/);
});

test("partial days keep all three energy rows and a way to log food", () => {
  const day = dayView(TODAY, { [TODAY]: { burn: 0, steps: 0 } }, "balance");
  assert.match(day, /class="value mint">0</);
  assert.match(day, /<b>0<\/b><small>Steps/);
  assert.match(day, /data-series="burn" aria-pressed="true"/);
  assert.match(day, /data-series="steps" aria-pressed="false"/);
  assert.match(
    day,
    /data-action="foodEditor">\s*<span class="value dim">—<\/span>\s*<span class="label"><b>Logged intake<\/b><small>No food logged yet/,
  );
  assert.match(day, /<b>Calorie balance<\/b><small>Waiting for your food log/);
  assert.match(day, /<h3>Food log<\/h3>/);
  assert.match(day, /No food entries for this date/);
  assert.match(day, /class="pill primary" data-action="foodEditor">Log food/);
  assert.doesNotMatch(
    day,
    /Recent entries|View day log|No entries for this day|data-series="balance"/,
  );
  const food = dayView(TODAY, { [TODAY]: { intake: 0 } }, "steps");
  assert.match(food, /class="value rose">≈0</);
  assert.match(food, /7-day intake/);
  assert.match(food, /<b>Watch burn<\/b><small>No watch reading/);
  assert.match(food, /<b>Calorie balance<\/b><small>Waiting for a watch reading/);
});

test("a day with entries keeps its day log and offers another entry", () => {
  const entries = [{ label: "Lunch", kcal: 650, time: "12:30" }];
  const day = dayView(TODAY, { [TODAY]: { intake: 650, entries } }, "intake");
  assert.match(
    day,
    /<h3>Recent entries<\/h3><button data-action="entries" class="textbtn">View day log/,
  );
  assert.match(day, /class="pill" data-action="foodEditor">Log food/);
  assert.doesNotMatch(day, /No food entries for this date|<h3>Food log/);
  const untotaled = dayView(TODAY, { [TODAY]: { burn: 1800, entries } }, "burn");
  assert.match(
    untotaled,
    /data-action="entries">\s*<span class="value dim">—<\/span>\s*<span class="label"><b>Logged intake<\/b><small>Calories unknown/,
  );
});

test("watch readings appear as whole kilocalories, steps and minutes", () => {
  const reading = { burn: 459.858, steps: 117, minutes: 31.6, km: 5.3127 };
  const watchOnly = dayView(TODAY, { [TODAY]: reading }, "burn");
  assert.match(watchOnly, /class="value mint">460</);
  assert.match(watchOnly, /<b>117<\/b><small>Steps/);
  assert.match(watchOnly, /<b>5\.3 km<\/b><small>Distance/);
  assert.match(watchOnly, /<b>32 min<\/b><small>Exercise/);
  const withFood = dayView(TODAY, { [TODAY]: { ...reading, intake: 300 } }, "burn");
  assert.match(withFood, /class="value rose">≈300</);
  assert.match(withFood, /class="value mint">≈160</);
  assert.doesNotMatch(watchOnly + withFood, /459\.858|159\.858|31\.6|5\.3127/);
});

test("a weigh-in or check-in is visible without empty energy sections", () => {
  const day = dayView(
    TODAY,
    { [TODAY]: { weight: 138.4, outing: false, workout: "Yoga" } },
    "balance",
  );
  assert.match(day, /Weigh-in/);
  assert.match(day, /138.4 lb/);
  assert.match(day, /Stayed in/);
  assert.match(day, /Yoga/);
  assert.match(day, /class="pill primary" data-action="foodEditor">Log food/);
  assert.doesNotMatch(day, /journal-empty|daily-metrics|wa-trend|Recent entries/);
  const empty = dayView(TODAY, { [TODAY]: { closed: false, activityTimeZone: "UTC" } }, "balance");
  assert.match(empty, /No entries for this day/);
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

test("saved notes open the selected date and note from the daily and monthly views", () => {
  const first = { theme: "Feedback", time: "10:00", text: "A note" };
  const second = { ...first, id: "note-b" };
  const days = {
    "2026-11-09": { notes: [first, second] },
    "2026-11-15": { notes: [second] },
  };
  const targets = (html: string) =>
    [
      ...html.matchAll(/data-action="editNote" data-note-date="([^"]+)" data-note-index="(\d+)"/g),
    ].map((match) => [match[1], match[2]]);
  assert.deepEqual(targets(dayView("2026-11-09", days, "balance")), [["2026-11-09", "0"]]);
  assert.deepEqual(targets(notesJournal(Object.keys(days), days)), [
    ["2026-11-15", "0"],
    ["2026-11-09", "0"],
    ["2026-11-09", "1"],
  ]);
});

test("editing feedback changes only the selected text, including for notes saved without an ID", () => {
  const first = { theme: "Feedback", time: "10:00", text: "Original" };
  const second = { ...first, id: "note-b" };
  const day = { intake: 650, closed: true, notes: [first, second] };
  const corrected = updateFeedback(day, "Corrected", 1);
  assert.deepEqual(corrected, { ...day, notes: [first, { ...second, text: "Corrected" }] });
  assert.deepEqual(updateFeedback(corrected, "Legacy correction", 0), {
    ...day,
    notes: [
      { ...first, text: "Legacy correction" },
      { ...second, text: "Corrected" },
    ],
  });
  assert.equal(second.text, "Original");
  assert.throws(() => updateFeedback(day, "Missing", 2), RangeError);
});

test("feedback edits preserve whitespace and newly added notes trim it", () => {
  const text = "\n    Breakfast 8:00\n    Walk 9:00  \n";
  const added = updateFeedback({}, text);
  assert.equal(added.notes?.[0]?.text, text.trim());
  assert.equal(updateFeedback(added, text, 0).notes?.[0]?.text, text);
});

test("the note editor restores stored line endings after the textarea normalizes them", () => {
  for (const ending of ["\n", "\r\n", "\r"]) {
    const lines = ["", "    Breakfast 8:00", "    Walk 9:00  ", ""];
    const stored = lines.join(ending);
    const visible = lines.join("\n");
    const readText = editNoteText(stored);
    assert.equal(readText(visible), stored);
    assert.equal(readText(visible.replace("9:00", "9:30")), stored.replace("9:00", "9:30"));
    assert.equal(
      readText("A replacement\nwith two lines"),
      "A replacement" + ending + "with two lines",
    );
  }
});

test("mixed line endings survive edits, inserted and deleted lines, and undoing changes", () => {
  const original = "Breakfast\r\nWalk\rLunch\nDinner";
  const readText = editNoteText(original);
  assert.equal(readText("Breakfast\nWalk\nLunch\nDinner"), original);
  assert.equal(
    readText("Breakfast\nWalk\nSnack\nLunch\nDinner"),
    "Breakfast\r\nWalk\rSnack\rLunch\nDinner",
  );
  assert.equal(
    readText("Breakfast\nWalk\nSnack\nLunch\nSupper"),
    "Breakfast\r\nWalk\rSnack\rLunch\nSupper",
  );
  assert.equal(readText("Breakfast\nWalk\nLunch\nSupper"), "Breakfast\r\nWalk\rLunch\nSupper");
  assert.equal(readText("Breakfast\nWalk\n\nSupper"), "Breakfast\r\nWalk\r\n\nSupper");
  assert.equal(readText("Rewritten"), "Rewritten");
  assert.equal(readText("Breakfast\nWalk\nLunch\nDinner"), original);
});

test("joining lines preserves the delimiter that follows the joined text", () => {
  const readText = editNoteText("One\r\nTwo\rThree");
  assert.equal(readText("OneTwo\nThree"), "OneTwo\rThree");
  assert.equal(readText("OneTwo\nThree\nFour"), "OneTwo\rThree\rFour");
});

test("deleting either of two adjacent line breaks retains the other ending", () => {
  const original = "One\r\n\nTwo";
  assert.equal(editNoteText(original)("One\nTwo", 3), "One\nTwo");
  assert.equal(editNoteText(original)("One\nTwo", 4), "One\r\nTwo");
});

test("the note length limit includes both characters in each restored CRLF", async () => {
  const { maxNoteLength } = await import("../src/domain/model.ts");
  const { validDay } = await import("../src/server/journal-schema.ts");
  const day = { notes: [{ theme: "Feedback", time: "", text: "One\r\nTwo" }] };
  const readText = editNoteText(day.notes[0]!.text);
  const within = readText("x".repeat(maxNoteLength - 2) + "\n");
  const over = readText("x".repeat(maxNoteLength - 1) + "\n");
  assert.equal(within.length, maxNoteLength);
  assert.equal(validDay(updateFeedback(day, within, 0)), true);
  assert.equal(validDay(updateFeedback(day, over, 0)), false);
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
