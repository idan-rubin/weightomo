import { START, END, TODAY } from "../domain/calendar.ts";
import type { Days } from "../domain/model.ts";
import {
  addDays,
  bounds,
  dateOf,
  direction,
  energyReading,
  energyReadings,
  formatNumber,
  intakeRange,
  isFiniteNumber,
  isFinishedDay,
  journalRows,
  mean,
  mondayOfWeek,
  monthName,
  rangeText,
  readings,
  shortDate,
  status,
  timeOff,
  total,
  weekday,
} from "../domain/analytics-data.ts";
import type { JournalRow } from "../domain/analytics-data.ts";
import { tenths, weightTrend, type TrendPoint } from "../domain/weight-trend.ts";
import { emptyPeriod } from "./statistics.ts";
export { stats } from "./statistics.ts";

function dateButton(key: string): string {
  return key < START || key > END ? "disabled" : `data-date="${key}"`;
}

function averageTile(
  label: string,
  value: number | null,
  unit: string,
  coverage: string,
  tone = "",
): string {
  if (value === null) return "";
  const number = formatNumber(value);
  return `<div class="wa-tile"><dt>${label}</dt><dd class="${tone}">${number} <small>${unit}</small></dd><span>${coverage}</span></div>`;
}

function overview(rows: JournalRow[], period: "Week" | "Month"): string {
  const elapsed = rows.filter((row) => row.key <= TODAY);
  const balances = energyReadings(elapsed);
  const finished = elapsed.filter(isFinishedDay);
  const intake = readings(
    elapsed.filter((row) => row.day.closed),
    "intake",
  );
  const burn = readings(finished, "burn");
  const steps = readings(finished, "steps");
  const coverage = `${balances.length} of ${elapsed.length} days`;
  const gap = mean(balances, (item) => item.gap);
  const gapTone = gap === null || gap === 0 ? "" : gap > 0 ? "wa-burn" : "wa-intake";
  const tiles = [
    averageTile(
      "Logged intake",
      mean(intake, (item) => item.value),
      "kcal",
      `${intake.length} of ${elapsed.length} days · food log closed`,
      "wa-intake",
    ),
    averageTile(
      "Total burn",
      mean(burn, (item) => item.value),
      "kcal",
      `${burn.length} of ${elapsed.length} days · full-day readings`,
      "wa-burn",
    ),
    averageTile(
      gap === null ? "Calorie balance" : "Net " + direction(gap),
      gap === null ? null : Math.abs(gap),
      "kcal",
      coverage,
      gapTone,
    ),
    averageTile(
      "Steps",
      mean(steps, (item) => item.value),
      "",
      `${steps.length} full ${steps.length === 1 ? "day" : "days"}`,
    ),
  ];
  if (!tiles.some(Boolean)) return "";
  return `<section class="wa-overview" aria-label="${period} averages">
    <div class="ws-heading"><h3>Daily averages</h3></div><dl class="wa-tiles">${tiles.join("")}</dl></section>`;
}

type Series = "intake" | "burn" | "steps";

interface PlotReading {
  value: number | null;
  partial: boolean;
  range: { low: number; high: number } | null;
}

function plotReading(row: JournalRow, series: Series): PlotReading {
  const raw = row.day[series];
  const value = isFiniteNumber(raw) && row.key <= TODAY ? raw : null;
  const partial = value !== null && (series === "intake" ? !row.day.closed : !isFinishedDay(row));
  const estimate = series === "intake" && value ? intakeRange(row.day) : null;
  return { value, partial, range: estimate && estimate.high > estimate.low ? estimate : null };
}

function bar({ value, partial, range }: PlotReading, series: Series, max: number): string {
  if (value === null) return `<i class="wa-bar ${series} wa-none"></i>`;
  const whisker = range
    ? `<b class="wa-range" style="--from:${(range.low / value) * 100}%;--span:${((range.high - range.low) / value) * 100}%"></b>`
    : "";
  return `<i class="wa-bar ${series}${partial ? " wa-partial" : ""}" style="--height:${(value / max) * 100}%">${whisker}</i>`;
}

function column(row: JournalRow, label: string, description: string, bars: string): string {
  const dayLabel = shortDate.format(row.date);
  return `<button type="button" ${dateButton(row.key)} class="wa-column"
    aria-label="${dayLabel}, ${description}" title="${dayLabel} · ${description}">
    <span class="wa-column-value">${label || "&nbsp;"}</span><span class="wa-column-track" aria-hidden="true">${bars}</span>
    <span class="wa-column-date">${weekday.format(row.date).slice(0, 2)} ${row.date.getUTCDate()}</span></button>`;
}

function unrecorded(row: JournalRow, reading: string): string {
  return row.recorded && row.key <= TODAY && !timeOff(row.day)
    ? `No ${reading} reading`
    : status(row);
}

function offCount(rows: JournalRow[]): string {
  const off = rows.filter(
    (row) => row.key <= TODAY && timeOff(row.day) && !energyReading(row),
  ).length;
  return off ? ` · ${off} time off` : "";
}

function plot(
  title: string,
  unit: string,
  meta: string,
  columns: string[],
  legend: string,
): string {
  return `<div class="wa-plot"><div class="ws-heading"><h4>${title}</h4>${unit ? "<small>" + unit + "</small>" : ""}</div>
    <p class="wa-meta">${meta}</p><div class="wa-columns">${columns.join("")}</div>
    <div class="wa-chart-legend">${legend}</div></div>`;
}

const partialKey = '<span class="wa-key wa-partial">Partial reading</span>';
const rangeKey = '<span class="wa-key wa-rangekey">Estimate range</span>';

function energyPlot(rows: JournalRow[]): string {
  const days = rows.map((row) => ({
    row,
    intake: plotReading(row, "intake"),
    burn: plotReading(row, "burn"),
    gap: energyReading(row)?.gap,
  }));
  const shown = (["intake", "burn"] as const).filter((series) =>
    days.some((day) => day[series].value !== null),
  );
  const only = shown.length === 1 ? shown[0] : undefined;
  if (!shown.length) return "";
  const peak = Math.max(
    ...days.flatMap((day) =>
      shown.map((series) => day[series].range?.high ?? day[series].value ?? 0),
    ),
  );
  const max = Math.max(1, peak);
  const partial = days.filter((day) => shown.some((series) => day[series].partial)).length;
  const ranged = days.some((day) => shown.some((series) => day[series].range));
  const columns = days.map((day) => {
    const parts = shown.flatMap((series) => {
      const reading = day[series];
      if (reading.value === null) return [];
      const amount =
        formatNumber(reading.value) +
        " kcal" +
        (reading.range
          ? `, range ${formatNumber(reading.range.low)}–${formatNumber(reading.range.high)}`
          : "");
      return [
        only
          ? amount + (reading.partial ? ", partial" : "")
          : `${series} ${amount}${reading.partial ? " (partial)" : ""}`,
      ];
    });
    if (day.gap !== undefined)
      parts.push(`${formatNumber(Math.abs(day.gap))} kcal ${direction(day.gap)}`);
    const description = parts.join(", ") || unrecorded(day.row, only ?? "intake or burn");
    const blank = timeOff(day.row.day) && day.row.key <= TODAY ? "off" : "";
    let label = blank;
    if (only) label = day[only].value === null ? blank || "—" : formatNumber(day[only].value);
    else if (day.gap !== undefined)
      label = (day.gap > 0 ? "+" : day.gap < 0 ? "−" : "") + formatNumber(Math.abs(day.gap));
    return column(
      day.row,
      label,
      description,
      shown.map((series) => bar(day[series], series, max)).join(""),
    );
  });
  const scale = peak > 0 ? `<span>Scale 0–${formatNumber(peak)} kcal</span>` : "";
  const partialNote = partial ? " · " + partial + " partial" : "";
  if (only) {
    const recorded = days.filter((day) => day[only].value !== null).length;
    return plot(
      only === "intake" ? "Intake" : "Burn",
      "kcal",
      `${recorded} of 7 days recorded${partialNote}`,
      columns,
      scale + (partial ? partialKey : "") + (ranged ? rangeKey : ""),
    );
  }
  const complete = days.filter((day) => day.gap !== undefined).length;
  return plot(
    "Intake and burn",
    "kcal",
    `${complete} of 7 days complete${partialNote}${complete ? " · +&nbsp;deficit, −&nbsp;surplus" : ""}`,
    columns,
    `<span class="wa-key intake">Intake</span><span class="wa-key burn">Burn</span>${partial ? partialKey : ""}${ranged ? rangeKey : ""}${scale}`,
  );
}

function stepsPlot(rows: JournalRow[]): string {
  const days = rows.map((row) => ({ row, steps: plotReading(row, "steps") }));
  const recorded = days.filter((day) => day.steps.value !== null).length;
  if (!recorded) return "";
  const peak = Math.max(...days.map((day) => day.steps.value ?? 0));
  const max = Math.max(1, peak);
  const partial = days.filter((day) => day.steps.partial).length;
  const columns = days.map(({ row, steps }) =>
    steps.value === null
      ? column(
          row,
          timeOff(row.day) && row.key <= TODAY ? "off" : "—",
          unrecorded(row, "steps"),
          bar(steps, "steps", max),
        )
      : column(
          row,
          formatNumber(steps.value),
          `${formatNumber(steps.value)} steps${steps.partial ? ", partial" : ""}`,
          bar(steps, "steps", max),
        ),
  );
  return plot(
    "Steps",
    "",
    `${recorded} of 7 days recorded${partial ? " · " + partial + " partial" : ""}`,
    columns,
    `${peak > 0 ? `<span>Scale 0–${formatNumber(peak)} steps</span>` : ""}${partial ? partialKey : ""}`,
  );
}

export function weekSoFar(date: string, days: Days): string {
  const end = dateOf(date);
  const rows = journalRows(mondayOfWeek(end), end, days);
  const complete = energyReadings(rows);
  if (!complete.length) return "";
  const gap = total(complete, (reading) => reading.gap);
  const balance = gap ? `≈${formatNumber(Math.abs(gap))} kcal ${direction(gap)}` : "Even";
  return `<button type="button" class="weekline" data-tab="week"><span>Week so far<small>${complete.length} of ${rows.length} ${rows.length === 1 ? "day" : "days"} complete${offCount(rows)}</small></span><b>${balance}</b></button>`;
}

export function dayTrend(date: string, days: Days): string {
  const end = dateOf(date);
  const start = addDays(end, -6);
  const rows = journalRows(start, end, days);
  const plots = energyPlot(rows) + stepsPlot(rows);
  if (!plots) return "";
  return `<section class="wa-trend"><div class="wa-title"><h3>Last 7 days</h3><small>${rangeText(start, end)}</small></div>
    ${plots}</section>`;
}

function weightPlot(points: TrendPoint[], first: TrendPoint, last: TrendPoint): string {
  const values = points.flatMap((point) => [point.weight, point.trend]);
  const low = Math.floor(Math.min(...values) * 2) / 2;
  const high = Math.max(low + 0.5, Math.ceil(Math.max(...values) * 2) / 2);
  const duration = last.date.getTime() - first.date.getTime();
  const x = (point: TrendPoint) =>
    (48 + ((point.date.getTime() - first.date.getTime()) / duration) * 276).toFixed(2);
  const y = (value: number) => (16 + ((high - value) / (high - low)) * 77).toFixed(2);
  const from = shortDate.format(first.date);
  const to = shortDate.format(last.date);
  const marks = points.map((point) => {
    const trend = point.smoothed ? ` · trend ${point.trend.toFixed(1)} lb` : "";
    return `<circle cx="${x(point)}" cy="${y(point.weight)}" r="4"><title>${shortDate.format(point.date)} · ${point.weight.toFixed(1)} lb${trend}</title></circle>`;
  });
  return `<svg class="wa-weight-plot" viewBox="0 0 340 119" role="img"
    aria-label="Weight trend from ${from}, ${first.trend.toFixed(1)} pounds, to ${to}, ${last.trend.toFixed(1)} pounds, across ${points.length} weigh-ins.">
    <g class="wa-grid"><path d="M48 16H324 M48 93H324"/></g><g class="wa-axis">
    <text x="1" y="20">${high.toFixed(1)}</text><text x="1" y="97">${low.toFixed(1)}</text>
    <text x="48" y="116">${from}</text><text x="324" y="116" text-anchor="end">${to}</text></g>
    <polyline points="${points.map((point) => x(point) + "," + y(point.trend)).join(" ")}"/><g class="wa-points">
    ${marks.join("")}</g></svg>`;
}

function weightChart(rows: JournalRow[], days: Days): string {
  const from = rows.at(0)?.key ?? "";
  const to = rows.at(-1)?.key ?? "";
  const points = weightTrend(days).filter((point) => point.key >= from && point.key <= to);
  const first = points.at(0);
  const last = points.at(-1);
  if (!first || !last) return "";
  const smoothed = points.some((point) => point.smoothed);
  const heading = `<div class="ws-heading"><h3>${smoothed ? "Weight trend" : "Measured weight"}</h3><small>lb</small></div>`;
  const change = tenths(last.trend - first.trend);
  let changeLabel = "First reading";
  if (points.length > 1)
    changeLabel =
      change === 0
        ? "No change"
        : `${Math.abs(change).toFixed(1)} lb ${change < 0 ? "down" : "up"}`;
  const latest = last.smoothed
    ? `<p class="wa-meta">Latest weigh-in ${last.weight.toFixed(1)} lb · ${shortDate.format(last.date)}</p>`
    : "";
  const graph =
    points.length > 1
      ? weightPlot(points, first, last)
      : `<p class="wa-meta">${shortDate.format(last.date)} · A second weigh-in will show the change.</p>`;
  const legend =
    smoothed && points.length > 1
      ? `<div class="wa-chart-legend"><span class="wa-key wa-weighin">Weigh-in</span><span class="wa-key wa-trendline">Trend</span></div>
    <p class="wa-meta">The trend is a four-week fit, so one unusual reading barely moves it.</p>`
      : "";
  const links = points
    .map(
      ({ key, date, weight }) =>
        `<button class="wa-reading" data-date="${key}" type="button"><span>${shortDate.format(date)}</span><b>${weight.toFixed(1)} lb</b></button>`,
    )
    .join("");
  return `<section class="wa-weight">${heading}<div class="wa-weight-head"><strong>${last.trend.toFixed(1)} <small>lb</small></strong><span>${changeLabel}</span></div>
    ${latest}${graph}${legend}<details class="wa-readings"><summary>${points.length} dated weigh-in${points.length === 1 ? "" : "s"}</summary>${links}</details></section>`;
}

function dayEntryLabel(row: JournalRow): string {
  const { burn, intake, weight, steps } = row.day;
  if (!row.recorded || row.key > TODAY || timeOff(row.day)) return status(row);
  if (isFiniteNumber(burn) && !isFiniteNumber(intake)) return `${formatNumber(burn)} kcal burned`;
  if (isFiniteNumber(burn) || isFiniteNumber(intake)) return status(row);
  if (isFiniteNumber(weight)) return `${weight.toFixed(1)} lb`;
  if (isFiniteNumber(steps)) return `${formatNumber(steps)} steps`;
  return "Journal entry";
}

function balanceRow(row: JournalRow, max: number): string {
  const gap = energyReading(row)?.gap;
  let bar = "<span></span>";
  let value = dayEntryLabel(row);
  let tone = "";
  if (gap !== undefined) {
    tone = gap < 0 ? "ws-neg" : gap > 0 ? "ws-pos" : "";
    bar = `<span class="ws-bar" aria-hidden="true"><i class="${tone}" style="--bar:${(Math.abs(gap) / max) * 49}%"></i></span>`;
    value = formatNumber(Math.abs(gap)) + " " + direction(gap);
  }
  return `<button type="button" class="ws-dayrow" ${dateButton(row.key)}><span>${weekday.format(row.date)} ${row.date.getUTCDate()}</span>
    ${bar}<span class="ws-rowvalue ${tone}">${value}</span></button>`;
}

export function week(date: string, days: Days, reviewHtml = ""): string {
  const [start, end] = bounds(dateOf(date), "week");
  const rows = journalRows(start, end, days);
  const elapsed = rows.filter((row) => row.key <= TODAY);
  const recorded = elapsed.filter((row) => row.recorded);
  const heading = `<h2>${rangeText(start, end)}</h2>`;
  if (!recorded.length)
    return `<section class="ws-view">${heading}${emptyPeriod("week")}</section>`;
  const balances = energyReadings(recorded);
  const max = Math.max(1, ...balances.map((item) => Math.abs(item.gap)));
  return `<section class="ws-view ws-week">${heading}${overview(rows, "Week")}${reviewHtml}
    <div class="ws-days"><div class="ws-heading"><h3>Recorded days</h3>${balances.length ? "<small>kcal</small>" : ""}</div>
    <p class="wa-meta">${balances.length} of ${elapsed.length} days with a complete balance${offCount(elapsed)}</p>
    <div class="ws-rows">${recorded.map((row) => balanceRow(row, max)).join("")}</div></div></section>`;
}

function calendarCell(row: JournalRow, selected: string, month: number): string {
  if (row.date.getUTCMonth() !== month) return "<span></span>";
  const future = row.key > TODAY;
  const gap = energyReading(row)?.gap;
  const state =
    gap !== undefined
      ? direction(gap)
      : future || !row.recorded
        ? ""
        : timeOff(row.day)
          ? "off"
          : "partial";
  const label =
    gap !== undefined
      ? `${formatNumber(Math.abs(gap))} kcal ${direction(gap)}`
      : dayEntryLabel(row);
  return `<button type="button" ${dateButton(row.key)} class="ws-calday ${row.key === selected ? "ws-selected" : ""} ${future ? "ws-future" : ""}"
    aria-label="${shortDate.format(row.date)}, ${label}">${row.date.getUTCDate()}<i class="ws-dot ws-${state}"></i></button>`;
}

export function month(date: string, days: Days, insightHtml = ""): string {
  const selected = dateOf(date);
  const [first, last] = bounds(selected, "month");
  const cells = journalRows(mondayOfWeek(first), addDays(mondayOfWeek(last), 6), days);
  const elapsed = cells.filter((row) => row.date >= first && row.date <= last && row.key <= TODAY);
  const weekdays = ["M", "T", "W", "T", "F", "S", "S"]
    .map((d) => `<span class="ws-weekday">${d}</span>`)
    .join("");
  const hasEntries = elapsed.some((row) => row.recorded);
  const summary = hasEntries
    ? weightChart(elapsed, days) + overview(elapsed, "Month")
    : emptyPeriod("month");
  const states = new Set(
    elapsed
      .filter((row) => row.recorded)
      .map((row) => {
        const reading = energyReading(row);
        return reading ? direction(reading.gap) : timeOff(row.day) ? "off" : "partial";
      }),
  );
  const labels = {
    deficit: "Deficit",
    surplus: "Surplus",
    balance: "Even",
    off: "Time off",
    partial: "Entry without a full balance",
  } as const;
  const legend = hasEntries
    ? `<div class="ws-legend">${Array.from(states, (state) => `<span><i class="ws-dot ws-${state}"></i>${labels[state]}</span>`).join("")}</div>`
    : "";
  return `<section class="ws-view ws-month"><h2>${monthName.format(selected)}</h2><div class="ws-lead">${summary}</div>
    <div class="ws-rest">${insightHtml}<div class="ws-heading"><h3>Journal calendar</h3></div><div class="ws-calendar">${weekdays}
    ${cells.map((row) => calendarCell(row, date, selected.getUTCMonth())).join("")}</div>${legend}</div></section>`;
}
