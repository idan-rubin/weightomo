import assert from "node:assert/strict";
import { mock, test } from "node:test";
// Freeze the visitor's local clock before loading the calendar.
mock.timers.enable({ apis: ["Date"], now: new Date(2026, 10, 15, 12) });
const { localDateKey, START, TODAY, END, shiftDate, shiftMonth, weekRange } =
  await import("../src/domain/calendar.ts");
const { dayView, entryList, monthlyHighlights, fridayEvidence, notesJournal, weekReview } =
  await import("../src/web/journal-view.ts");
const { editNoteText, reviewRequest, updateFeedback } =
  await import("../src/web/journal-actions.ts");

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
  const empty = dayView(TODAY, {}, true);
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
  const today = dayView(TODAY, {}, false);
  assert.match(today, /No entries for this day/);
  assert.doesNotMatch(today, /Start your journal/);
  const historical = dayView("2026-11-01", {}, true);
  assert.match(historical, /No entries for this day/);
});

test("empty dates preserve recorded history within the selected seven days", () => {
  const days = { "2026-11-14": { steps: 0 }, "2026-11-08": { intake: 600 } };
  const empty = dayView(TODAY, days);
  assert.match(empty, /No entries for this day/);
  assert.match(empty, /<h3>Last 7 days<\/h3><small>Nov 9 – Nov 15/);
  assert.match(empty, /<h4>Steps<\/h4>/);
  assert.match(empty, /Nov 14, 0 steps/);
  assert.doesNotMatch(empty, /<h4>Intake|<h4>Burn|Scale 0–|data-series/);
  assert.doesNotMatch(dayView(TODAY, { "2026-11-08": { steps: 0 } }), /wa-trend/);
});

test("partial days keep all three energy rows and a way to log food", () => {
  const day = dayView(TODAY, { [TODAY]: { burn: 0, steps: 0 } });
  assert.match(day, /class="value mint">0</);
  assert.match(day, /<b>0<\/b><small>Steps/);
  assert.match(day, /<h4>Burn<\/h4>/);
  assert.match(day, /<h4>Steps<\/h4>/);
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
    /Recent entries|View day log|No entries for this day|<h4>Intake|data-series/,
  );
  const food = dayView(TODAY, { [TODAY]: { intake: 0 } });
  assert.match(food, /class="value rose">≈0</);
  assert.match(food, /<h4>Intake<\/h4>/);
  assert.match(food, /<b>Watch burn<\/b><small>No watch reading/);
  assert.match(food, /<b>Calorie balance<\/b><small>Waiting for a watch reading/);
});

test("a portion range shows beside the intake and carries through to the balance", () => {
  const ranged = { intake: 1450, intakeLow: 1300, intakeHigh: 1650, burn: 1760 };
  const day = dayView(TODAY, { [TODAY]: ranged });
  assert.match(day, /Food &amp; drinks · range 1,300–1,650/);
  assert.match(day, /Estimated deficit<\/b><small>Range 110–460 · log so far/);
  const crossing = dayView(TODAY, { [TODAY]: { ...ranged, burn: 1500, closed: true } });
  assert.match(crossing, /Estimated deficit<\/b><small>Range 150 surplus to 200 deficit/);
  const unsupported = dayView(TODAY, { [TODAY]: { ...ranged, intakeLow: 1500 } });
  assert.match(unsupported, /Food &amp; drinks · estimated/);
  assert.match(unsupported, /Based on your log so far/);
});

test("the day sets its balance beside the week so far, counting complete days only", () => {
  const days = {
    "2026-11-09": { intake: 1800, burn: 2200, closed: true },
    "2026-11-10": { intake: 2600, burn: 2300, closed: true },
    "2026-11-12": { intake: 2000, burn: 2100 },
    [TODAY]: { intake: 500, burn: 900 },
  };
  assert.match(
    dayView(TODAY, days),
    /data-tab="week"><span>Week so far<small>2 of 7 days complete<\/small><\/span><b>≈100 kcal deficit/,
  );
  assert.match(
    dayView("2026-11-10", days),
    /2 of 2 days complete<\/small><\/span><b>≈100 kcal deficit/,
  );
  assert.match(
    dayView("2026-11-09", days),
    /1 of 1 day complete<\/small><\/span><b>≈400 kcal deficit/,
  );
  assert.doesNotMatch(dayView(TODAY, { [TODAY]: { intake: 500, burn: 900 } }), /Week so far/);
  assert.doesNotMatch(dayView(TODAY, { ...days, [TODAY]: { weight: 180 } }), /Week so far/);
});

test("time off is named on the day and counted beside the week so far", () => {
  const days = {
    "2026-11-09": { intake: 1800, burn: 2200, closed: true },
    "2026-11-10": { timeOff: "<Sick>" },
    "2026-11-11": { intake: 2000, burn: 2100, closed: true, mood: "Good" },
  };
  const off = dayView("2026-11-10", days);
  assert.match(off, /class="dayStatus" data-action="checkin">Time off · &lt;Sick&gt;</);
  assert.doesNotMatch(off, /No entries for this day|<Sick>/);
  const watchOnly = dayView("2026-11-10", { "2026-11-10": { timeOff: "Sick", burn: 2000 } });
  assert.match(watchOnly, /Logged intake<\/b><small>Time off/);
  assert.match(watchOnly, /Calorie balance<\/b><small>Time off/);
  assert.doesNotMatch(watchOnly, /No food logged yet|Waiting for/);
  assert.match(dayView("2026-11-11", days), /2 of 3 days complete · 1 time off/);
});

test("the day keeps its readings in one group and its food log and last seven days in another", () => {
  const days = {
    "2026-11-10": {
      intake: 1800,
      burn: 2200,
      closed: true,
      weight: 181,
      notes: [{ theme: "Encouragement", time: "09:00", text: "Keep going." }],
      entries: [{ label: "Lunch", kcal: 600, time: "12:30" }],
    },
  };
  const [main, side] = dayView("2026-11-10", days).split('<div class="daySide">');
  assert.match(main!, /^<div class="dayMain"><div class="dateHeading">/);
  assert.match(main!, /daily-metrics[\s\S]*weekline[\s\S]*class="note"[\s\S]*daily-weight/);
  assert.doesNotMatch(main!, /daily-entries|wa-trend/);
  assert.match(side!, /^<section class="daily-entries">[\s\S]*<section class="wa-trend">/);

  const blank = dayView("2026-11-15", {}, true);
  assert.match(blank, /class="dayMain">[\s\S]*Start your journal/);
  assert.doesNotMatch(blank, /daySide/);
  assert.match(dayView("2026-11-12", days), /class="daySide"><section class="wa-trend">/);
});

test("a day with entries keeps its day log and offers another entry", () => {
  const entries = [{ label: "Lunch", kcal: 650, time: "12:30" }];
  const day = dayView(TODAY, { [TODAY]: { intake: 650, entries } });
  assert.match(
    day,
    /<h3>Recent entries<\/h3><button data-action="entries" class="textbtn">View day log/,
  );
  assert.match(day, /class="pill" data-action="foodEditor">Log food/);
  assert.doesNotMatch(day, /No food entries for this date|<h3>Food log/);
  const untotaled = dayView(TODAY, { [TODAY]: { burn: 1800, entries } });
  assert.match(
    untotaled,
    /data-action="entries">\s*<span class="value dim">—<\/span>\s*<span class="label"><b>Logged intake<\/b><small>Calories unknown/,
  );
});

test("watch readings appear as whole kilocalories, steps and minutes", () => {
  const reading = { burn: 459.858, steps: 117, minutes: 31.6, km: 5.3127 };
  const watchOnly = dayView(TODAY, { [TODAY]: reading });
  assert.match(watchOnly, /class="value mint">460</);
  assert.match(watchOnly, /<b>117<\/b><small>Steps/);
  assert.match(watchOnly, /<b>5\.3 km<\/b><small>Distance/);
  assert.match(watchOnly, /<b>32 min<\/b><small>Exercise/);
  const withFood = dayView(TODAY, { [TODAY]: { ...reading, intake: 300 } });
  assert.match(withFood, /class="value rose">≈300</);
  assert.match(withFood, /class="value mint">≈160</);
  assert.doesNotMatch(watchOnly + withFood, /459\.858|159\.858|31\.6|5\.3127/);
});

test("a weigh-in or check-in is visible without empty energy sections", () => {
  const day = dayView(TODAY, { [TODAY]: { weight: 138.4, outing: false, workout: "Yoga" } });
  assert.match(day, /Weigh-in/);
  assert.match(day, /138.4 lb/);
  assert.match(day, /Stayed in/);
  assert.match(day, /Yoga/);
  assert.match(day, /class="pill primary" data-action="foodEditor">Log food/);
  assert.doesNotMatch(day, /journal-empty|daily-metrics|wa-trend|Recent entries/);
  const empty = dayView(TODAY, { [TODAY]: { closed: false, activityTimeZone: "UTC" } });
  assert.match(empty, /No entries for this day/);
});

test("capture labels use the watch reporting time zone and appear only with metadata", () => {
  const day = {
    burn: 0,
    activityCapturedAt: "2026-11-15T02:55:00Z",
    activityTimeZone: "America/New_York",
  };
  const face = dayView(TODAY, { [TODAY]: day });
  assert.match(face, /HealthSyncy · captured Nov 14, 2026, 9:55 PM EST/);
  assert.doesNotMatch(dayView(TODAY, { [TODAY]: { burn: 0 } }), /captured|HealthSyncy/);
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
  const face = dayView(date, days);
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
  assert.deepEqual(targets(dayView("2026-11-09", days)), [["2026-11-09", "0"]]);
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

test("a weigh-in is read against the trend once three readings sit within four weeks", () => {
  const days = {
    "2026-10-25": { weight: 185 },
    "2026-11-01": { weight: 184 },
    "2026-11-08": { weight: 183 },
    "2026-11-15": { weight: 185 },
  };
  assert.match(
    dayView("2026-11-15", days),
    /<p>185 lb<\/p><small>0\.9 lb above your trend of 184\.1 lb, which is heading down about 0\.1 lb a week\.<\/small>/,
  );
  assert.match(
    dayView("2026-11-08", days),
    /<small>Right on your trend of 183\.0 lb, which is heading down about 1\.0 lb a week\./,
  );
  assert.doesNotMatch(dayView("2026-11-01", days), /your trend/);
});

test("the goal card projects a date from the trend and marks each pound on the way", () => {
  const days: Record<string, { weight: number }> = {
    "2026-10-25": { weight: 185 },
    "2026-11-01": { weight: 184 },
    "2026-11-08": { weight: 183 },
    "2026-11-15": { weight: 182 },
  };
  const card = monthlyHighlights("2026-11-15", days, 180);
  assert.match(card, /Trend 182\.0 lb · latest weigh-in 182 lb · target 180 lb\./);
  assert.match(card, /value="50"><\/progress>\s*<small>50% of the way from 184 lb to 180 lb/);
  assert.match(card, /At this pace, about 1\.0 lb a week, you reach 180 lb around Nov 29\./);
  assert.match(
    card,
    /<li class="done"><b>183 lb<\/b><span>Nov 8<\/span><\/li><li class="done"><b>182 lb<\/b><span>Nov 15<\/span><\/li><li><b>181 lb<\/b><span>around Nov 22<\/span><\/li><li><b>180 lb<\/b><span>around Nov 29<\/span><\/li>/,
  );
  assert.match(monthlyHighlights("2026-11-15", days, 182), /Your trend reached 182 lb on Nov 15\./);

  days["2026-11-15"] = { weight: 186 };
  const rising = monthlyHighlights("2026-11-15", days, 180);
  assert.match(rising, /moving about 0\.\d lb a week the other way right now, so there is no date/);
  assert.match(rising, /<b>183 lb<\/b><span>Nov 8<\/span><\/li><li><b>182 lb<\/b><span>Not yet/);
  days["2026-11-08"] = { weight: 185 };
  assert.doesNotMatch(monthlyHighlights("2026-11-15", days, 180), /goalSteps/);

  const early = monthlyHighlights(
    "2026-11-15",
    { "2026-11-08": { weight: 183 }, "2026-11-15": { weight: 182 } },
    180,
  );
  assert.match(early, /182 lb at the latest weigh-in · target 180 lb\./);
  assert.match(early, /A date for the target needs three weigh-ins across two weeks\./);
  assert.match(
    monthlyHighlights("2026-11-15", {}, 180),
    /Target 180 lb · waiting for a weigh-in\./,
  );

  const past = monthlyHighlights(
    "2026-10-31",
    { "2026-10-04": { weight: 186 }, "2026-10-25": { weight: 185 } },
    183,
  );
  assert.match(past, /The month ended 2\.0 lb from the target\./);
  assert.match(past, /<b>185 lb<\/b><span>Oct 25<\/span><\/li><li><b>184 lb<\/b><span>Not reached/);
  assert.doesNotMatch(past, /around/);
});

test("a weekly review is requested for the selected week and shown once ChatGPT saves it", () => {
  const request = reviewRequest("2026-11-11");
  assert.match(request, /Review my week of 2026-11-09 through 2026-11-15 /);
  assert.match(request, /as a note on 2026-11-15 with the theme "Weekly review"\./);
  assert.match(reviewRequest("2026-11-05"), /2026-11-02 through 2026-11-08 .* note on 2026-11-08 /);

  const invitation = weekReview("2026-11-11", { "2026-11-10": { notes: [] } });
  assert.match(invitation, /data-action="review">Ask for a weekly review/);

  const days = {
    "2026-11-08": { notes: [{ theme: "Weekly review", time: "20:00", text: "Last week." }] },
    "2026-11-13": {
      notes: [
        { theme: "Encouragement", time: "09:00", text: "Keep going." },
        {
          theme: " weekly review ",
          time: "21:00",
          text: "Three steady days <and> one hard Friday.",
        },
      ],
    },
  };
  const review = weekReview("2026-11-11", days);
  assert.match(review, /Your week, from ChatGPT/);
  assert.match(review, /<p>Three steady days &lt;and&gt; one hard Friday\.<\/p>/);
  assert.match(review, /data-note-date="2026-11-13" data-note-index="1">Edit note/);
  assert.doesNotMatch(review, /Last week|Ask for a weekly review/);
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
