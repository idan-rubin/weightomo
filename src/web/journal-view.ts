import { calendarDate, formatDate, TODAY } from "../domain/calendar.ts";
import { dayTrend } from "./insights.ts";
import {
  escapeText,
  normalizeControl,
  type Day,
  type Days,
  type Entry,
  type Metric,
  type Note,
} from "../domain/model.ts";

const number = new Intl.NumberFormat("en-US");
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
  const gap = intake !== null && burn !== null ? burn - intake : null;
  const balanceLabel =
    gap === null || gap === 0
      ? "Calorie balance"
      : gap > 0
        ? "Estimated deficit"
        : "Estimated surplus";
  const burnDetail = burn === null ? "No reading" : "Active + resting energy";
  const gapDetail =
    gap === null
      ? "Waiting for intake and burn"
      : day.closed
        ? "Based on your closed log"
        : "Based on your log so far";
  return [
    metricRow(
      "entries",
      intake === null ? "—" : "≈" + number.format(intake),
      "Logged intake",
      "Food &amp; drinks · estimated",
      intake === null ? "dim" : "rose",
    ),
    metricRow(
      "burn",
      burn === null ? "—" : number.format(burn),
      "Watch burn",
      burnDetail,
      burn === null ? "dim" : "mint",
    ),
    metricRow(
      "balance",
      gap === null ? "—" : "≈" + number.format(Math.abs(gap)),
      balanceLabel,
      gapDetail,
      gap === null || gap === 0 ? "dim" : gap > 0 ? "mint" : "rose",
    ),
  ].join("");
}

function foodEntry(entry: Entry, interactive: boolean): string {
  const calories = finite(entry.kcal)
    ? "≈" + number.format(entry.kcal) + " kcal"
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

function noteCard(note: Note): string {
  return `<section class="note"><div class="linkrow"><h3>From ChatGPT</h3><span class="quiet">${escapeText(note.time)}</span></div>
    <p>${escapeText(note.text)}</p></section>`;
}

function activity(day: Day): string {
  const metrics: [string, number | null | undefined, string][] = [
    ["Steps", day.steps, ""],
    ["Distance", day.km, " km"],
    ["Exercise", day.minutes, " min"],
  ];
  const rows = metrics.flatMap(([label, value, unit]) =>
    finite(value)
      ? [`<div><b>${number.format(value)}${unit}</b><small>${label}</small></div>`]
      : [],
  );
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

export function dayView(date: string, days: Days, series: Metric): string {
  const day = days[date] ?? {};
  const note = day.notes?.[0];
  const ratings = [
    ["Mood", day.mood],
    ["Energy", day.energy],
    ["Eating control", normalizeControl(day.control)],
  ].flatMap(([name, value]) => (value ? [`${name} · ${escapeText(value)}`] : []));
  const capture = activityCaptureLabel(day);
  const emptyDay = !Object.values(day).some((value) =>
    Array.isArray(value) ? value.length > 0 : value != null,
  );
  return `<div class="dateHeading"><h2>${formatDate(date, fullDate)}</h2><span>kcal</span></div>
    ${
      emptyDay
        ? `<p class="sectionText">No records for this day. Sync entries from your weight-tracking chat or add a meal here.</p>
    <div class="entryActions">${actionButton("Sync from ChatGPT", "sync", true)}${actionButton("Log food", "foodEditor")}</div>`
        : ""
    }
    ${balanceRows(day)}
    ${dayTrend(date, days, series)}
    ${note ? noteCard(note) : ""}${activity(day)}
    ${ratings.length ? `<p class="checkSummary">${ratings.join("　")}</p>` : ""}
    <div class="subHeader"><h3>Recent entries</h3><button data-action="entries" class="textbtn">View day log</button></div>
    ${
      day.entries
        ?.slice(0, 2)
        .map((entry) => foodEntry(entry, true))
        .join("") || emptyLog
    }
    ${capture ? `<p class="barfoot">${escapeText(capture)}</p>` : ""}`;
}

export function notesJournal(keys: string[], days: Days): string {
  const records = keys
    .toSorted()
    .reverse()
    .flatMap((key) =>
      (days[key]?.notes ?? []).map(
        (note) => `<article class="journalItem">
      <div class="linkrow"><b>${escapeText(note.theme)}</b><button class="textbtn" data-date="${escapeText(key)}">${formatDate(key, shortDate)}</button></div>
      <span class="quiet">${escapeText(note.time)} · ChatGPT</span><p>${escapeText(note.text)}</p></article>`,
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
  const goal = goalCard(month, days, target);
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
