import { START, END, TODAY } from "../domain/calendar.ts";
import type { Days, Metric } from "../domain/model.ts";
import {
  addDays,
  bounds,
  dateOf,
  direction,
  energyReading,
  energyReadings,
  formatNumber,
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
  weekday,
} from "../domain/analytics-data.ts";
import type { JournalRow, Reading } from "../domain/analytics-data.ts";
export { stats } from "./statistics.ts";

function dateButton(key: string): string {
  return key < START || key > END ? "disabled" : `data-date="${key}"`;
}

const chartSeries = {
  balance: { label: "Balance", title: "7-day balance", unit: "kcal" },
  intake: { label: "Intake", title: "7-day intake", unit: "kcal" },
  burn: { label: "Burn", title: "7-day burn", unit: "kcal" },
  steps: { label: "Steps", title: "7-day steps", unit: "steps" },
} satisfies Record<Metric, { label: string; title: string; unit: string }>;

function averageTile(
  label: string,
  value: number | null,
  unit: string,
  coverage: string,
  tone = "",
): string {
  const number = value === null ? "—" : formatNumber(value);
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
  return `<section class="wa-overview" aria-label="${period} averages">
    <div class="ws-heading"><h3>Daily averages</h3></div><dl class="wa-tiles">${tiles.join("")}</dl></section>`;
}

interface PlotReading {
  row: JournalRow;
  value: number | null;
  partial: boolean;
}

function plotReading(row: JournalRow, metric: Metric): PlotReading {
  if (metric === "balance") return { row, value: energyReading(row)?.gap ?? null, partial: false };
  const raw = row.day[metric];
  const value = isFiniteNumber(raw) && row.key <= TODAY ? raw : null;
  const partial = value !== null && (metric === "intake" ? !row.day.closed : !isFinishedDay(row));
  return { row, value, partial };
}

function chartColumn({ row, value, partial }: PlotReading, metric: Metric, max: number): string {
  const signed = metric === "balance";
  const dayLabel = shortDate.format(row.date);
  const unit = chartSeries[metric].unit;
  let description = status(row);
  let label = "—";
  let tone = "missing";
  let height = 0;
  if (value !== null) {
    const absolute = formatNumber(Math.abs(value));
    const sign = signed && value !== 0 ? (value > 0 ? "+" : "−") : "";
    label = sign + absolute;
    tone = signed ? (value === 0 ? "even" : direction(value)) : "unsigned " + metric;
    description = `${absolute} ${unit}${signed ? " " + direction(value) : ""}${partial ? ", partial" : ""}`;
    height = (Math.abs(value) / max) * (signed ? 47 : 94);
  } else if (!signed && row.recorded && row.key <= TODAY) {
    description = "No " + chartSeries[metric].label.toLowerCase() + " reading";
  }
  return `<button type="button" ${dateButton(row.key)} class="wa-column ${tone}${partial ? " wa-partial" : ""}"
    aria-label="${dayLabel}, ${description}" title="${dayLabel} · ${description}">
    <span class="wa-column-value">${label}</span><span class="wa-column-track" aria-hidden="true"><i style="--height:${height}%"></i></span>
    <span class="wa-column-date">${weekday.format(row.date).slice(0, 2)} ${row.date.getUTCDate()}</span></button>`;
}

export function dayTrend(date: string, days: Days, metric: Metric = "balance"): string {
  const end = dateOf(date);
  const start = addDays(end, -6);
  const series = journalRows(start, end, days).map((row) => plotReading(row, metric));
  const observed = series.flatMap((item) => (item.value === null ? [] : [item.value]));
  const max = observed.length ? Math.max(...observed.map(Math.abs)) : 0;
  const partial = series.filter((item) => item.partial).length;
  const signed = metric === "balance";
  const coverage = `${observed.length} of 7 days ${signed ? "complete" : "recorded"}${partial ? " · " + partial + " partial" : ""}`;
  const selectors = Object.entries(chartSeries)
    .map(
      ([key, series]) =>
        `<button type="button" data-series="${key}" aria-pressed="${key === metric}">${series.label}</button>`,
    )
    .join("");
  const { unit, title } = chartSeries[metric];
  const legend = signed
    ? '<span class="wa-burn">+ Deficit</span><span class="wa-intake">− Surplus</span><span>kcal</span>'
    : `<span>${observed.length ? "Scale 0–" + formatNumber(max) + " " : ""}${unit}</span>${partial ? '<span class="wa-partial-key">Partial reading</span>' : ""}`;
  return `<section class="wa-trend"><div class="wa-title"><h3>${title}</h3></div>
    <div class="wa-series" role="group" aria-label="Chart metric">${selectors}</div>
    <p class="wa-meta">${rangeText(start, end)} · ${coverage}</p><div class="wa-columns${signed ? "" : " wa-unsigned-chart"}">
    ${series.map((item) => chartColumn(item, metric, Math.max(1, max))).join("")}</div><div class="wa-chart-legend">${legend}</div></section>`;
}

function weightPlot(observations: Reading[], first: Reading, last: Reading): string {
  const weights = observations.map((item) => item.value);
  const low = Math.floor(Math.min(...weights) * 2) / 2;
  const high = Math.max(low + 0.5, Math.ceil(Math.max(...weights) * 2) / 2);
  const duration = last.row.date.getTime() - first.row.date.getTime();
  const points = observations.map(({ row, value }) => ({
    x: (48 + ((row.date.getTime() - first.row.date.getTime()) / duration) * 276).toFixed(2),
    y: (16 + ((high - value) / (high - low)) * 77).toFixed(2),
    title: `${shortDate.format(row.date)} · ${value.toFixed(1)} lb`,
  }));
  const from = shortDate.format(first.row.date);
  const to = shortDate.format(last.row.date);
  return `<svg class="wa-weight-plot" viewBox="0 0 340 119" role="img"
    aria-label="Measured weight from ${from}, ${first.value.toFixed(1)} pounds, to ${to}, ${last.value.toFixed(1)} pounds.">
    <g class="wa-grid"><path d="M48 16H324 M48 93H324"/></g><g class="wa-axis">
    <text x="1" y="20">${high.toFixed(1)}</text><text x="1" y="97">${low.toFixed(1)}</text>
    <text x="48" y="116">${from}</text><text x="324" y="116" text-anchor="end">${to}</text></g>
    <polyline points="${points.map((p) => p.x + "," + p.y).join(" ")}"/><g class="wa-points">
    ${points.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="4"><title>${p.title}</title></circle>`).join("")}</g></svg>`;
}

function weightChart(rows: JournalRow[]): string {
  const observations = readings(rows, "weight");
  const first = observations.at(0);
  const last = observations.at(-1);
  const heading = '<div class="ws-heading"><h3>Measured weight</h3><small>lb</small></div>';
  if (!first || !last)
    return `<section class="wa-weight">${heading}<p class="wa-meta">No weigh-ins recorded for this month.</p></section>`;
  const change = Number((last.value - first.value).toFixed(1));
  let changeLabel = "First reading";
  if (observations.length > 1)
    changeLabel =
      change === 0
        ? "No change"
        : `${Math.abs(change).toFixed(1)} lb ${change < 0 ? "down" : "up"}`;
  const graph =
    observations.length > 1
      ? weightPlot(observations, first, last)
      : `<p class="wa-meta">${shortDate.format(last.row.date)} · A second weigh-in will show the change.</p>`;
  const links = observations
    .map(
      ({ row, value }) =>
        `<button class="wa-reading" data-date="${row.key}" type="button"><span>${shortDate.format(row.date)}</span><b>${value.toFixed(1)} lb</b></button>`,
    )
    .join("");
  return `<section class="wa-weight">${heading}<div class="wa-weight-head"><strong>${last.value.toFixed(1)} <small>lb</small></strong><span>${changeLabel}</span></div>
    ${graph}<details class="wa-readings"><summary>${observations.length} dated weigh-in${observations.length === 1 ? "" : "s"}</summary>${links}</details></section>`;
}

function balanceRow(row: JournalRow, max: number): string {
  const gap = energyReading(row)?.gap;
  let bar = "<span></span>";
  let value = status(row);
  let tone = "";
  if (gap !== undefined) {
    tone = gap < 0 ? "ws-neg" : gap > 0 ? "ws-pos" : "";
    bar = `<span class="ws-bar" aria-hidden="true"><i class="${tone}" style="--bar:${(Math.abs(gap) / max) * 49}%"></i></span>`;
    value = formatNumber(Math.abs(gap)) + " " + direction(gap);
  }
  return `<button type="button" class="ws-dayrow" ${dateButton(row.key)}><span>${weekday.format(row.date)} ${row.date.getUTCDate()}</span>
    ${bar}<span class="ws-rowvalue ${tone}">${value}</span></button>`;
}

export function week(date: string, days: Days): string {
  const [start, end] = bounds(dateOf(date), "week");
  const rows = journalRows(start, end, days);
  const max = Math.max(1, ...energyReadings(rows).map((item) => Math.abs(item.gap)));
  return `<section class="ws-view"><h2>${rangeText(start, end)}</h2>${overview(rows, "Week")}
    <div class="ws-heading"><h3>Daily balance</h3><small>kcal</small></div><div class="ws-rows">
    ${rows.map((row) => balanceRow(row, max)).join("")}</div>
    </section>`;
}

function calendarCell(row: JournalRow, selected: string, month: number): string {
  if (row.date.getUTCMonth() !== month) return "<span></span>";
  const future = row.key > TODAY;
  const gap = energyReading(row)?.gap;
  const state = gap !== undefined ? direction(gap) : row.recorded && !future ? "partial" : "";
  const label =
    gap !== undefined ? `${formatNumber(Math.abs(gap))} kcal ${direction(gap)}` : status(row);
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
  return `<section class="ws-view"><h2>${monthName.format(selected)}</h2>${weightChart(elapsed)}${overview(elapsed, "Month")}${insightHtml}
    <div class="ws-heading"><h3>Daily balances</h3></div><div class="ws-calendar">${weekdays}
    ${cells.map((row) => calendarCell(row, date, selected.getUTCMonth())).join("")}</div>
    <div class="ws-legend"><span><i class="ws-dot ws-deficit"></i>Deficit</span><span><i class="ws-dot ws-surplus"></i>Surplus</span>
    <span><i class="ws-dot ws-partial"></i>Partial</span></div>
    </section>`;
}
