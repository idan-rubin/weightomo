import { TODAY } from "../domain/calendar.ts";
import { escapeText, normalizeControl, workoutCount, type Days } from "../domain/model.ts";
import {
  bounds,
  dateOf,
  direction,
  energyReadings,
  formatNumber,
  intakeRange,
  isFinishedDay,
  journalRows,
  rangeText,
  readings,
  shortDate,
  total,
} from "../domain/analytics-data.ts";
import type { EnergyReading, JournalRow, Period } from "../domain/analytics-data.ts";
import { logCheck, weightTrend, type LogCheck } from "../domain/weight-trend.ts";

export function emptyPeriod(scope: Period): string {
  return `<section class="journal-empty" aria-label="Empty ${scope}"><h3>No entries for this ${scope}</h3>
    <p>Log food here or bring in entries from your weight-tracking conversation.</p>
    <div class="entryActions"><button type="button" class="pill primary" data-action="foodEditor">Log food</button>
    <button type="button" class="pill" data-action="sync">Bring entries from chat</button></div></section>`;
}

function line(label: string, value: string, note = ""): string {
  return `<div class="ws-statline"><div>${escapeText(label)}${note ? "<small>" + escapeText(note) + "</small>" : ""}</div><strong>${escapeText(value)}</strong></div>`;
}

function section(title: string, description: string, content: string): string {
  return `<section class="ws-section"><h3>${title}</h3>${description ? "<p>" + description + "</p>" : ""}${content}</section>`;
}

function balanceInterval(balances: EnergyReading[]): string {
  const ranges: Array<{ low: number; high: number }> = [];
  for (const { row, burn } of balances) {
    const range = intakeRange(row.day);
    if (range) ranges.push({ low: burn - range.high, high: burn - range.low });
  }
  if (ranges.length < 2) return "";
  const low = total(ranges, (r) => r.low);
  const high = total(ranges, (r) => r.high);
  const label =
    Math.sign(low) === Math.sign(high)
      ? `${formatNumber(Math.min(Math.abs(low), Math.abs(high)))}–${formatNumber(Math.max(Math.abs(low), Math.abs(high)))} kcal ${direction(high)}`
      : `${formatNumber(Math.abs(low))} kcal ${direction(low)} to ${formatNumber(Math.abs(high))} kcal ${direction(high)}`;
  return line(
    "Logged balance range",
    label,
    `${ranges.length} of ${balances.length} complete days have portion ranges`,
  );
}

function energySection(rows: JournalRow[]): string {
  const balances = energyReadings(rows);
  const count = balances.length;
  if (!count) {
    const intake = readings(rows, "intake").at(-1);
    if (!intake) return "";
    return section(
      "Food log",
      "",
      line(
        "Latest logged intake",
        `≈${formatNumber(intake.value)} kcal`,
        `${shortDate.format(intake.row.date)} · ${intake.row.day.closed ? "Food log closed" : "Food log in progress"}`,
      ),
    );
  }
  const gap = total(balances, (b) => b.gap);
  const description = `${count} complete ${count === 1 ? "day" : "days"} of ${rows.length} elapsed. Food values are estimates.`;
  const items = [
    line("Average daily intake", `≈${formatNumber(total(balances, (r) => r.intake) / count)} kcal`),
    line(
      "Average total burn",
      `${formatNumber(total(balances, (r) => r.burn) / count)} kcal`,
      "Active + resting each day",
    ),
    line("Average daily " + direction(gap), `≈${formatNumber(Math.abs(gap / count))} kcal`),
    line("Cumulative " + direction(gap), `≈${formatNumber(Math.abs(gap))} kcal`),
    line("Days in deficit", balances.filter((r) => r.gap > 0).length + " / " + count),
  ];
  if (count >= 3) {
    const sorted = [...balances].sort((a, b) => b.gap - a.gap);
    const highest = sorted.at(0);
    const lowest = sorted.at(-1);
    if (highest && highest.gap > 0)
      items.push(
        line(
          "Largest recorded deficit",
          `≈${formatNumber(highest.gap)} kcal`,
          shortDate.format(highest.row.date),
        ),
      );
    if (lowest && lowest.gap < 0)
      items.push(
        line(
          "Largest recorded surplus",
          `≈${formatNumber(-lowest.gap)} kcal`,
          shortDate.format(lowest.row.date),
        ),
      );
  }
  items.push(balanceInterval(balances));
  return section("Energy balance", description, items.join(""));
}

function activitySection(rows: JournalRow[]): string {
  const steps = readings(rows, "steps");
  const finished = steps.filter((r) => isFinishedDay(r.row));
  const workouts = rows.map((row) => workoutCount(row.day.workout)).filter((n) => n !== null);
  const minutes = readings(rows, "minutes");
  const distances = readings(rows, "km");
  const dailyBurn = readings(rows.filter(isFinishedDay), "burn");
  const items: string[] = [];
  if (dailyBurn.length)
    items.push(
      line(
        "Average watch burn",
        formatNumber(total(dailyBurn, (reading) => reading.value) / dailyBurn.length) + " kcal",
        dailyBurn.length + " completed days with burn recorded",
      ),
    );
  else {
    const latest = readings(rows, "burn").at(-1);
    if (latest)
      items.push(
        line(
          "Latest watch burn",
          `${formatNumber(latest.value)} kcal`,
          `${shortDate.format(latest.row.date)} · Partial reading`,
        ),
      );
  }
  if (steps.length)
    items.push(
      line(
        "Steps recorded",
        formatNumber(total(steps, (r) => r.value)),
        steps.length +
          " days with steps" +
          (steps.length > finished.length ? ", including partial readings" : ""),
      ),
    );
  if (finished.length)
    items.push(
      line(
        "Average daily steps",
        formatNumber(total(finished, (r) => r.value) / finished.length),
        finished.length + " completed days with steps",
      ),
    );
  if (workouts.length)
    items.push(
      line(
        "Workouts recorded",
        String(total(workouts, (count) => count)),
        workouts.length + " days with workout data",
      ),
    );
  if (minutes.length)
    items.push(
      line(
        "Activity time recorded",
        formatNumber(total(minutes, (r) => r.value)) + " min",
        minutes.length + " days with time recorded",
      ),
    );
  if (distances.length)
    items.push(
      line(
        "Distance recorded",
        total(distances, (r) => r.value).toLocaleString("en-US", { maximumFractionDigits: 1 }) +
          " km",
        distances.length + " days with distance recorded",
      ),
    );
  return items.length ? section("Activity", "", items.join("")) : "";
}

function signedWeight(change: number): string {
  const rounded = Number(change.toFixed(1));
  return (rounded > 0 ? "+" : rounded < 0 ? "−" : "") + Math.abs(rounded).toFixed(1) + " lb";
}

function logCheckLines(check: LogCheck, range: string): string {
  const gap = Math.round(Math.abs(check.kcalPerDay) / 10) * 10;
  const moved = `Your log predicts ${signedWeight(check.predicted)} and your weight moved ${signedWeight(check.measured)}.`;
  let reading =
    gap < 50
      ? " The two match, so your estimates are holding up."
      : ` The two agree to within about ${formatNumber(gap)} kcal a day, so your estimates are holding up.`;
  if (gap >= 150)
    reading =
      check.kcalPerDay > 0
        ? ` That gap is about ${formatNumber(gap)} kcal a day. Portions may run larger than estimated, or the watch may read high. Water can also hide a loss for a week or two.`
        : ` That gap is about ${formatNumber(gap)} kcal a day in your favor. Portions may run smaller than estimated, or the watch may read low. Water can also exaggerate a drop.`;
  const missing = check.days - check.complete;
  return (
    line(
      "Your log predicts",
      "≈" + signedWeight(check.predicted),
      `${range} · ${check.complete} of ${check.days} days complete`,
    ) +
    `<p class="ws-reading">${moved}${reading}</p>
    <p class="ws-footnote">Logged balance converted at roughly 3,500 kcal per pound${missing ? `, with the ${missing} incomplete ${missing === 1 ? "day" : "days"} counted at your average` : ""}. Scale weight also fluctuates with hydration.</p>`
  );
}

function weightSection(rows: JournalRow[], days: Days): string {
  const from = rows.at(0)?.key ?? "";
  const to = rows.at(-1)?.key ?? "";
  const points = weightTrend(days).filter((point) => point.key >= from && point.key <= to);
  const first = points.at(0);
  const last = points.at(-1);
  let detail = "";
  if (first && last) {
    const range = rangeText(first.date, last.date);
    const smoothed = points.some((point) => point.smoothed);
    detail =
      first === last
        ? line("Measured weight", `${last.weight.toFixed(1)} lb`, shortDate.format(last.date))
        : line(
            smoothed ? "Weight trend change" : "Measured weight change",
            signedWeight(last.trend - first.trend),
            `${range} · ${points.length} weigh-ins`,
          );
    if (last.smoothed)
      detail += line(
        "Weight trend",
        `${last.trend.toFixed(1)} lb`,
        `${shortDate.format(last.date)} · weighed ${last.weight.toFixed(1)} lb`,
      );
    if (last.pace !== null)
      detail += line(
        "Pace",
        `${signedWeight(last.pace * 7)} a week`,
        "Straight-line fit to the last four weeks of weigh-ins",
      );
    const check = logCheck(first, last, days);
    if (check) return section("Weight", "", detail + logCheckLines(check, range));
  }
  const complete = energyReadings(rows);
  if (complete.length >= 7 && complete.length === rows.filter((row) => row.key < TODAY).length) {
    const estimate = -total(complete, (item) => item.gap) / 3500;
    detail +=
      line(
        "Rough energy equivalent",
        "≈" + signedWeight(estimate),
        complete.length + " complete days only",
      ) +
      '<p class="ws-footnote">Logged balance converted at roughly 3,500 kcal per pound. Scale weight also fluctuates with hydration.</p>';
  } else if (complete.length >= 7) {
    detail +=
      '<p class="ws-footnote">The rough energy equivalent needs at least seven days and complete coverage of every finished day in this period.</p>';
  }
  return detail ? section("Weight", "", detail) : "";
}

function checkinsSection(rows: JournalRow[]): string {
  const fields = {
    control: "Eating control",
    mood: "Mood",
    energy: "Energy",
    timeOff: "Time off",
  } as const;
  const items: string[] = [];
  for (const field of ["control", "mood", "energy", "timeOff"] as const) {
    const counts = new Map<string, number>();
    let submitted = 0;
    for (const row of rows) {
      const value =
        field === "control"
          ? normalizeControl(row.day.control)
          : String(row.day[field] ?? "").trim();
      if (!value) continue;
      counts.set(value, (counts.get(value) ?? 0) + 1);
      submitted++;
    }
    if (submitted)
      items.push(
        line(
          fields[field],
          Array.from(counts, ([name, n]) => name + " " + n).join(" · "),
          field === "timeOff"
            ? submitted + (submitted === 1 ? " day" : " days")
            : submitted + " self-ratings",
        ),
      );
  }
  return items.length ? section("How the days felt", "", items.join("")) : "";
}

type ComparisonGroup = 0 | 1 | null;
function compareRatings(
  rows: JournalRow[],
  groupNames: string,
  groupFor: (row: JournalRow) => ComparisonGroup,
): string {
  type Counts = { count: number; high: number };
  const groups: [Counts, Counts] = [
    { count: 0, high: 0 },
    { count: 0, high: 0 },
  ];
  for (const row of rows) {
    const rating = normalizeControl(row.day.control);
    if (!rating) continue;
    const index = groupFor(row);
    if (index === null) continue;
    const group = groups[index];
    group.count++;
    if (rating === "High") group.high++;
  }
  if (groups.some((group) => group.count < 3)) return "";
  return line(
    "High control over eating",
    groups.map((group) => group.high + "/" + group.count).join(" · "),
    groupNames,
  );
}

function compareBalance(
  rows: JournalRow[],
  groupNames: string,
  groupFor: (row: JournalRow) => ComparisonGroup,
): string {
  const groups: [number[], number[]] = [[], []];
  for (const { row, gap } of energyReadings(rows)) {
    const index = groupFor(row);
    if (index !== null) groups[index].push(gap);
  }
  if (groups.some((gaps) => gaps.length < 3)) return "";
  const averages = groups.map((gaps) => {
    const average = Math.round(total(gaps, (gap) => gap) / gaps.length);
    return average ? `${formatNumber(Math.abs(average))}\u00a0${direction(average)}` : "even";
  });
  return line(
    "Average daily balance",
    averages.join(" · "),
    `${groupNames} · ${groups[0].length} and ${groups[1].length} complete days`,
  );
}

function patternSection(rows: JournalRow[]): string {
  const comparisons: [string, (row: JournalRow) => ComparisonGroup][] = [
    [
      "Friday · Mon–Thu",
      ({ date }) => {
        const day = date.getUTCDay();
        return day === 5 ? 0 : day >= 1 && day <= 4 ? 1 : null;
      },
    ],
    [
      "Sat–Sun · Mon–Thu",
      ({ date }) => {
        const day = date.getUTCDay();
        return day === 0 || day === 6 ? 0 : day < 5 ? 1 : null;
      },
    ],
    [
      "Evenings out · Stayed in",
      (row) => {
        const outing = row.day.outing;
        return typeof outing === "boolean" ? (outing ? 0 : 1) : null;
      },
    ],
  ];
  const groups = comparisons
    .map(
      ([names, groupFor]) =>
        compareBalance(rows, names, groupFor) + compareRatings(rows, names, groupFor),
    )
    .join("");
  const logs = rows.flatMap(({ day }) => {
    const entries = day.entries;
    if (!day.closed || !entries?.length || !entries.every((e) => typeof e.late === "boolean"))
      return [];
    return [entries.some((e) => e.late)];
  });
  const late =
    logs.length < 5
      ? ""
      : line(
          "Days with a late entry",
          `${logs.filter(Boolean).length} / ${logs.length}`,
          "Completed food logs with entry timing",
        );
  if (!groups && !late) return "";
  const caption = groups
    ? "Each comparison uses your own days and shows how many went into each group. A difference is something to notice, not proof of a cause."
    : "";
  return section("Patterns", caption, groups + late);
}

export function stats(date: string, days: Days, scope: Period = "month"): string {
  const [start, last] = bounds(dateOf(date), scope);
  const end = new Date(Math.min(last.getTime(), dateOf(TODAY).getTime()));
  const rows = journalRows(start, end, days);
  const title = scope === "week" ? "Weekly statistics" : "Monthly statistics";
  const heading = `<h2>${title}</h2>`;
  if (!rows.length)
    return `<div class="ws-view ws-statview">${heading}<p>There are no elapsed days in this period.</p></div>`;
  const lastEntry = rows.findLast((row) => row.recorded);
  if (!lastEntry) return `<div class="ws-view ws-statview">${heading}${emptyPeriod(scope)}</div>`;
  const sections =
    energySection(rows) +
    activitySection(rows) +
    weightSection(rows, days) +
    checkinsSection(rows) +
    patternSection(rows);
  const content =
    sections ||
    `<p>Statistics appear once you record a measurement or a check-in.</p>
    <button type="button" class="pill" data-date="${lastEntry.key}">View entry for ${shortDate.format(lastEntry.date)}</button>`;
  return `<div class="ws-view ws-statview">${heading}<p class="ws-period">${rangeText(start, end)} · ${start.getUTCFullYear()}</p>${content}</div>`;
}
