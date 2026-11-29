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
import { emptyPeriod } from "./statistics.ts";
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
  const rows = journalRows(start, end, days);
  const available = (Object.keys(chartSeries) as Metric[]).filter((key) =>
    rows.some((row) => plotReading(row, key).value !== null),
  );
  const first = available[0];
  if (!first) return "";
  if (!available.includes(metric)) metric = first;
  const series = rows.map((row) => plotReading(row, metric));
  const observed = series.flatMap((item) => (item.value === null ? [] : [item.value]));
  const max = observed.length ? Math.max(...observed.map(Math.abs)) : 0;
  const partial = series.filter((item) => item.partial).length;
  const signed = metric === "balance";
  const coverage = `${observed.length} of 7 days ${signed ? "complete" : "recorded"}${partial ? " · " + partial + " partial" : ""}`;
  const selectors = available
    .map(
      (key) =>
        `<button type="button" data-series="${key}" aria-pressed="${key === metric}">${chartSeries[key].label}</button>`,
    )
    .join("");
  const { unit, title } = chartSeries[metric];
  const legend = signed
    ? '<span class="wa-burn">+ Deficit</span><span class="wa-intake">− Surplus</span><span>kcal</span>'
    : `<span>${max > 0 ? "Scale 0–" + formatNumber(max) + " " : ""}${unit}</span>${partial ? '<span class="wa-partial-key">Partial reading</span>' : ""}`;
  return `<section class="wa-trend"><div class="wa-title"><h3>${title}</h3></div>
    ${available.length > 1 ? `<div class="wa-series" role="group" aria-label="Chart metric">${selectors}</div>` : ""}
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
  if (!first || !last) return "";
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

function dayEntryLabel(row: JournalRow): string {
  const { burn, intake, weight, steps } = row.day;
  if (!row.recorded || row.key > TODAY) return status(row);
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

export function week(date: string, days: Days): string {
  const [start, end] = bounds(dateOf(date), "week");
  const rows = journalRows(start, end, days);
  const elapsed = rows.filter((row) => row.key <= TODAY);
  const recorded = elapsed.filter((row) => row.recorded);
  const heading = `<h2>${rangeText(start, end)}</h2>`;
  if (!recorded.length)
    return `<section class="ws-view">${heading}${emptyPeriod("week")}</section>`;
  const balances = energyReadings(recorded);
  const max = Math.max(1, ...balances.map((item) => Math.abs(item.gap)));
  return `<section class="ws-view">${heading}${overview(rows, "Week")}
    <div class="ws-heading"><h3>Recorded days</h3>${balances.length ? "<small>kcal</small>" : ""}</div>
    <p class="wa-meta">${balances.length} of ${elapsed.length} days with a complete balance</p>
    <div class="ws-rows">${recorded.map((row) => balanceRow(row, max)).join("")}</div></section>`;
}

function calendarCell(row: JournalRow, selected: string, month: number): string {
  if (row.date.getUTCMonth() !== month) return "<span></span>";
  const future = row.key > TODAY;
  const gap = energyReading(row)?.gap;
  const state = gap !== undefined ? direction(gap) : row.recorded && !future ? "partial" : "";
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
    ? weightChart(elapsed) + overview(elapsed, "Month")
    : emptyPeriod("month");
  const states = new Set(
    elapsed
      .filter((row) => row.recorded)
      .map((row) => {
        const reading = energyReading(row);
        return reading ? direction(reading.gap) : "partial";
      }),
  );
  const labels = {
    deficit: "Deficit",
    surplus: "Surplus",
    balance: "Even",
    partial: "Entry without a full balance",
  } as const;
  const legend = hasEntries
    ? `<div class="ws-legend">${Array.from(states, (state) => `<span><i class="ws-dot ws-${state}"></i>${labels[state]}</span>`).join("")}</div>`
    : "";
  return `<section class="ws-view"><h2>${monthName.format(selected)}</h2>${summary}${insightHtml}
    <div class="ws-heading"><h3>Journal calendar</h3></div><div class="ws-calendar">${weekdays}
    ${cells.map((row) => calendarCell(row, date, selected.getUTCMonth())).join("")}</div>${legend}</section>`;
}
