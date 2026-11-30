import { calendarDate, formatDate, TODAY } from "../domain/calendar.ts";
import { formatNumber } from "../domain/analytics-data.ts";
import { dayTrend } from "./insights.ts";
import {
  escapeText,
  hasDayRecords,
  normalizeControl,
  workoutCount,
  type Day,
  type Days,
  type Entry,
  type Metric,
  type Note,
} from "../domain/model.ts";

const number = new Intl.NumberFormat("en-US");
const distance = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const fullDate = { weekday: "long", month: "long", day: "numeric" } as const;
const shortDate = { month: "short", day: "numeric" } as const;

export function actionButton(label: string, action: string, primary = false): string {
  return `<button type="button" class="pill${primary ? " primary" : ""}" data-action="${escapeText(action)}">${escapeText(label)}</button>`;
}

function metricRow(
  action: string,
  value: string,
  label: string,
  detail: string,
  tone: string,
): string {
  return `<button class="metric" data-action="${action}">
    <span class="value ${tone}">${value}</span>
    <span class="label"><b>${label}</b><small>${detail}</small></span></button>`;
}

function balanceRows(day: Day): string {
  const intake = finite(day.intake) ? day.intake : null;
  const burn = finite(day.burn) ? day.burn : null;
  if (intake === null && burn === null) return "";
  const gap = intake !== null && burn !== null ? burn - intake : null;
  const rows = [
    intake === null
      ? day.entries?.length
        ? metricRow("entries", "—", "Logged intake", "Calories unknown", "dim")
        : metricRow("foodEditor", "—", "Logged intake", "No food logged yet", "dim")
      : metricRow(
          "entries",
          "≈" + formatNumber(intake),
          "Logged intake",
          "Food &amp; drinks · estimated",
          "rose",
        ),
    burn === null
      ? metricRow("burn", "—", "Watch burn", "No watch reading", "dim")
      : metricRow("burn", formatNumber(burn), "Watch burn", "Active + resting energy", "mint"),
    gap === null
      ? metricRow(
          "balance",
          "—",
          "Calorie balance",
          intake === null ? "Waiting for your food log" : "Waiting for a watch reading",
          "dim",
        )
      : metricRow(
          "balance",
          "≈" + formatNumber(Math.abs(gap)),
          gap === 0 ? "Calorie balance" : gap > 0 ? "Estimated deficit" : "Estimated surplus",
          day.closed ? "Based on your closed log" : "Based on your log so far",
          gap === 0 ? "dim" : gap > 0 ? "mint" : "rose",
        ),
  ];
  return `<section class="daily-metrics" aria-label="Energy in kilocalories">${rows.join("")}</section>`;
}

function foodEntry(entry: Entry, interactive: boolean): string {
  const calories = finite(entry.kcal)
    ? "≈" + formatNumber(entry.kcal) + " kcal"
    : "Calories unknown";
  const content = `<span><b>${escapeText(entry.label)}</b><small>${escapeText(entry.time)}</small></span><span>${calories}</span>`;
  return interactive
    ? `<button class="entry" data-action="entries">${content}</button>`
    : `<div class="entry">${content}</div>`;
}

const emptyLog = '<p class="empty">No food entries for this date.</p>';

export function entryList(date: string, day: Day): string {
  return `<div class="journalItem">${formatDate(date, { dateStyle: "full" })}</div>
    ${day.entries?.map((entry) => foodEntry(entry, false)).join("") || emptyLog}
    <div class="entryActions">${actionButton("Add or edit entry", "foodEditor", true)}
    ${finite(day.intake) ? actionButton(day.closed ? "Reopen food log" : "Finish food log", "closeLog") : ""}</div>`;
}

function editNoteButton(date: string, index: number): string {
  return `<button type="button" class="textbtn" data-action="editNote" data-note-date="${escapeText(date)}" data-note-index="${index}">Edit note</button>`;
}

function noteCard(note: Note, date: string): string {
  return `<section class="note"><div class="linkrow"><h3>From ChatGPT</h3><span class="quiet">${escapeText(note.time)}</span></div>
    <p>${escapeText(note.text)}</p>${editNoteButton(date, 0)}</section>`;
}

function activity(day: Day): string {
  const metrics: [string, number | null | undefined, (value: number) => string][] = [
    ["Steps", day.steps, formatNumber],
    ["Distance", day.km, (km) => distance.format(km) + " km"],
    ["Exercise", day.minutes, (minutes) => formatNumber(minutes) + " min"],
  ];
  const rows = metrics.flatMap(([label, value, format]) =>
    finite(value) ? [`<div><b>${format(value)}</b><small>${label}</small></div>`] : [],
  );
  const workout = day.workout;
  const count = workoutCount(workout);
  if (count !== null) {
    const name = typeof workout === "string" ? escapeText(workout) : formatNumber(count);
    rows.push(
      `<div><b>${name}</b><small>${typeof workout === "string" ? "Workout" : "Workouts"}</small></div>`,
    );
  }
  return rows.length
    ? `<div class="subHeader"><h3>Activity</h3><button class="textbtn" data-action="burn">Watch reading</button></div><div class="activityStrip">${rows.join("")}</div>`
    : "";
}

export function activityCaptureLabel(day: Day): string {
  if (!day.activityCapturedAt || !day.activityTimeZone) return "";
  const captured = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: day.activityTimeZone,
    timeZoneName: "short",
  }).format(new Date(day.activityCapturedAt));
  return "HealthSyncy · captured " + captured;
}

export function dayView(date: string, days: Days, series: Metric, isNewJournal = false): string {
  const day = days[date] ?? {};
  const note = day.notes?.[0];
  const ratings = [
    ["Mood", day.mood],
    ["Energy", day.energy],
    ["Eating control", normalizeControl(day.control)],
  ].flatMap(([name, value]) => (value ? [`${name} · ${escapeText(value)}`] : []));
  if (typeof day.outing === "boolean") ratings.push(day.outing ? "Went out" : "Stayed in");
  const metrics = balanceRows(day);
  const activitySummary = activity(day);
  const weighIn = finite(day.weight)
    ? `<section class="daily-weight"><div class="subHeader"><h3>Weigh-in</h3><button class="textbtn" data-action="weight">Edit</button></div><p>${number.format(day.weight)} lb</p></section>`
    : "";
  const entries = day.entries ?? [];
  const foodLog = `<section class="daily-entries"><div class="subHeader"><h3>${entries.length ? "Recent entries" : "Food log"}</h3>${entries.length ? '<button data-action="entries" class="textbtn">View day log</button>' : ""}</div>
    ${
      entries
        .slice(0, 2)
        .map((entry) => foodEntry(entry, true))
        .join("") || emptyLog
    }
    <div class="entryActions">${actionButton("Log food", "foodEditor", !entries.length)}</div></section>`;
  const emptyDay = !hasDayRecords(day);
  const firstDay = isNewJournal && date === TODAY;
  const capture = finite(day.burn) || activitySummary ? activityCaptureLabel(day) : "";
  const welcome = `<section class="journal-empty" aria-labelledby="day-empty-title">
    <div class="journal-welcome-art" aria-hidden="true"></div>
    <h3 id="day-empty-title">${firstDay ? "Start your journal" : "No entries for this day"}</h3>
    <p>Log food here or bring over what you shared in your weight-tracking chat.</p>
    <div class="entryActions">${actionButton("Log food", "foodEditor", true)}${actionButton("Bring entries from chat", "sync")}</div></section>`;
  return `<div class="dateHeading"><h2>${formatDate(date, fullDate)}</h2>${metrics ? "<span>kcal</span>" : ""}</div>
    ${emptyDay ? welcome : metrics}
    ${note ? noteCard(note, date) : ""}
    ${activitySummary}
    ${capture ? `<p class="barfoot">${escapeText(capture)}</p>` : ""}
    ${weighIn}
    ${ratings.length ? `<p class="checkSummary">${ratings.join("　")}</p>` : ""}
    ${emptyDay ? "" : foodLog}
    ${dayTrend(date, days, series)}`;
}

export function notesJournal(keys: string[], days: Days): string {
  const records = keys
    .toSorted()
    .reverse()
    .flatMap((key) =>
      (days[key]?.notes ?? []).map(
        (note, index) => `<article class="journalItem">
      <div class="linkrow"><b>${escapeText(note.theme)}</b><button class="textbtn" data-date="${escapeText(key)}">${formatDate(key, shortDate)}</button></div>
      <span class="quiet">${escapeText(note.time)} · ChatGPT</span><p>${escapeText(note.text)}</p>${editNoteButton(key, index)}</article>`,
      ),
    );
  return records.join("") || '<p class="empty">No saved feedback in this period.</p>';
}

function goalCard(month: string, days: Days, target?: number): string {
  const weights = Object.keys(days)
    .filter((key) => key.startsWith(month) && key <= TODAY)
    .sort()
    .flatMap((key) => {
      const weight = days[key]?.weight;
      return finite(weight) ? [weight] : [];
    });
  const first = weights[0],
    last = weights.at(-1);
  let description = "Choose a target weight for this month.";
  let progress = "";
  if (finite(target)) {
    description =
      last === undefined
        ? `Target ${number.format(target)} lb · waiting for a weigh-in.`
        : `${number.format(last)} lb at the latest weigh-in · target ${number.format(target)} lb.`;
    if (weights.length > 1 && first !== undefined && last !== undefined && first !== target) {
      const percent = Math.max(
        0,
        Math.min(100, Math.round((100 * (last - first)) / (target - first))),
      );
      progress = `<progress aria-label="Monthly weight goal" max="100" value="${percent}"></progress>
        <small>${percent}% of the way from ${number.format(first)} lb to ${number.format(target)} lb</small>`;
    }
  }
  return `<section class="goalCard"><div class="linkrow"><h3>Weight goal</h3></div><p>${description}</p>${progress}</section>`;
}

type FridayGroup = { dates: string[]; high: number };
function fridayGroups(days: Days): [FridayGroup, FridayGroup] {
  const out: FridayGroup = { dates: [], high: 0 };
  const home: FridayGroup = { dates: [], high: 0 };
  for (const key of Object.keys(days).sort()) {
    const day = days[key];
    const control = normalizeControl(day?.control);
    if (
      !control ||
      typeof day?.outing !== "boolean" ||
      key > TODAY ||
      calendarDate(key).getDay() !== 5
    )
      continue;
    const group = day.outing ? out : home;
    group.dates.push(key);
    if (control === "High") group.high++;
  }
  return [out, home];
}

function fridayRange(groups: [FridayGroup, FridayGroup]): string {
  const dates = groups.flatMap((group) => group.dates).sort();
  return formatDate(dates[0]!, shortDate) + " – " + formatDate(dates.at(-1)!, shortDate);
}

export function monthlyHighlights(date: string, days: Days, target?: number): string {
  const month = date.slice(0, 7);
  const goal = finite(target) ? goalCard(month, days, target) : "";
  if (month !== TODAY.slice(0, 7)) return goal;
  const [out, home] = fridayGroups(days);
  if (out.dates.length < 3 || home.dates.length < 3) return goal;
  return (
    goal +
    `<section class="note insightCard"><div class="linkrow"><h3>Friday evenings</h3><button class="textbtn" data-action="insights">See the dates</button></div>
    <p>You rated your control over eating high on ${out.high} of ${out.dates.length} Fridays out and ${home.high} of ${home.dates.length} Fridays at home.</p>
    <small>${fridayRange([out, home])} · ${out.dates.length + home.dates.length} check-ins</small></section>`
  );
}

export function fridayEvidence(days: Days): string {
  const groups = fridayGroups(days);
  if (groups.some((group) => group.dates.length < 3))
    return '<p class="sectionText">More Friday check-ins are needed in each group.</p>';
  const [out, home] = groups;
  const difference = out.high / out.dates.length - home.high / home.dates.length;
  const summary =
    difference === 0
      ? "You rated your control over eating high equally often in the two groups."
      : "On Fridays you rated your control over eating high more often " +
        (difference > 0 ? "when you went out on your own." : "on evenings at home.");
  return (
    `<p class="caps">${fridayRange(groups)} · Friday check-ins</p><p class="sectionText">${summary}</p>` +
    groups
      .map(
        (
          group,
          i,
        ) => `<div class="journalItem"><b>${i === 0 ? "Solo outing" : "Evening at home"}</b><p>${group.high} of ${group.dates.length} Fridays rated high</p><div class="evidence">
      ${group.dates.map((key) => `<button class="textbtn" data-date="${escapeText(key)}">${formatDate(key, shortDate)}</button>`).join("")}</div></div>`,
      )
      .join("")
  );
}
