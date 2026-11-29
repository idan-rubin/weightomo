import {
  boundedDate,
  END,
  formatDate,
  shiftDate,
  shiftMonth,
  START,
  TODAY,
  weekRange,
} from "./calendar.ts";
import { createDateReel } from "./date-reel.ts";
import { month, stats, week } from "./insights.ts";
import { handleJournalAction, type JournalContext } from "./journal-actions.ts";
import { dayView, monthlyHighlights } from "./journal-view.ts";
import type { Metric } from "./model.ts";
import { days } from "./sample.ts";
import { createSheet, requiredElement } from "./sheet.ts";

type Period = "week" | "month";
type View = "day" | Period | "stats" | "monthly-stats";
const viewNames: Record<View, string> = {
  day: "Day",
  week: "Week",
  month: "Month",
  stats: "Weekly statistics",
  "monthly-stats": "Monthly statistics",
};
const periodFormats = { month: "short", day: "numeric" } as const;

function readRoute(): View {
  const hash = location.hash.slice(1);
  return hash === "week" || hash === "month" || hash === "stats" || hash === "monthly-stats"
    ? hash
    : "day";
}

function dateControls(date: string, period: Period): string {
  const [monday, sunday] = weekRange(date);
  const monthKey = date.slice(0, 7);
  const isMonth = period === "month";
  const title = isMonth
    ? formatDate(date, { month: "long", year: "numeric" })
    : formatDate(monday, periodFormats) + " – " + formatDate(sunday, periodFormats);
  const first = isMonth ? monthKey <= START.slice(0, 7) : monday <= START;
  const last = isMonth ? monthKey >= END.slice(0, 7) : sunday >= END;
  return `<div class="periodbar"><h2>${title}</h2><div class="periodbuttons">
    <button aria-label="Previous ${period}" data-action="prev"${first ? " disabled" : ""}>‹</button>
    <button aria-label="Next ${period}" data-action="next"${last ? " disabled" : ""}>›</button>
    </div></div>`;
}

function initJournal(): void {
  const content = requiredElement("content", HTMLElement);
  const picker = requiredElement("picker", HTMLElement);
  const currentView = requiredElement("currentView", HTMLElement);
  const sheet = createSheet();
  const goals = new Map([["2026-11", 186.1]]);
  let date = TODAY;
  let view = readRoute();
  let series: Metric = "balance";

  const reel = createDateReel(requiredElement("reel", HTMLElement), date, (value) => {
    date = value;
    render();
  });

  function period(): Period {
    return view === "month" || view === "monthly-stats" ? "month" : "week";
  }

  function render(): void {
    const scope = period();
    const detailed = view === "stats" || view === "monthly-stats";
    currentView.textContent = viewNames[view];
    document.querySelectorAll<HTMLElement>("[data-tab], [data-period]").forEach((element) => {
      const active = detailed ? element.dataset.period === scope : element.dataset.tab === view;
      if (active) element.setAttribute("aria-current", "page");
      else element.removeAttribute("aria-current");
    });
    picker.hidden = view !== "day";
    if (view === "day") {
      content.innerHTML = dayView(date, days, series);
      return;
    }

    const highlights =
      scope === "month" ? monthlyHighlights(date, days, goals.get(date.slice(0, 7))) : "";
    const viewContent = detailed
      ? stats(date, days, scope) + highlights
      : scope === "month"
        ? month(date, days, highlights)
        : week(date, days);
    content.innerHTML = dateControls(date, scope) + viewContent;
  }

  function navigate(destination: View): void {
    view = destination;
    const hash = destination === "day" ? "" : "#" + destination;
    if (location.hash !== hash)
      history.pushState(null, "", location.pathname + location.search + hash);
    render();
    if (destination === "day") reel.select(date);
    window.scrollTo({ top: 0 });
  }

  function openDay(key: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return;
    date = boundedDate(key);
    sheet.close();
    navigate("day");
  }

  const context: JournalContext = {
    days,
    goals,
    sheet,
    selectedDate: () => date,
    refresh: render,
    openDay,
  };

  function press(event: MouseEvent): void {
    const trigger = event.target instanceof Element ? event.target.closest("button") : null;
    if (!trigger) return;
    const {
      tab,
      period: chosenPeriod,
      series: metric,
      date: clickedDate,
      action,
    } = trigger.dataset;
    if (tab === "day" || tab === "week" || tab === "month") {
      navigate(tab);
      return;
    }
    if (chosenPeriod === "week" || chosenPeriod === "month") {
      navigate(chosenPeriod === "week" ? "stats" : "monthly-stats");
      return;
    }
    if (metric === "balance" || metric === "intake" || metric === "burn" || metric === "steps") {
      series = metric;
      render();
      content
        .querySelector<HTMLElement>(`[data-series="${metric}"]`)
        ?.focus({ preventScroll: true });
      return;
    }
    if (clickedDate) {
      openDay(clickedDate);
      return;
    }
    if (action === "prev" || action === "next") {
      const direction = action === "prev" ? -1 : 1;
      date = boundedDate(
        period() === "month" ? shiftMonth(date, direction) : shiftDate(date, direction * 7),
      );
      render();
      const nextButton =
        content.querySelector<HTMLButtonElement>(`[data-action="${action}"]:not(:disabled)`) ??
        content.querySelector<HTMLButtonElement>(".periodbuttons button:not(:disabled)");
      nextButton?.focus({ preventScroll: true });
      return;
    }
    if (action) handleJournalAction(action, context);
  }

  document.addEventListener("click", press);
  window.addEventListener("hashchange", () => {
    sheet.close();
    view = readRoute();
    render();
    if (view === "day") reel.select(date);
  });

  render();
  if (view === "day") requestAnimationFrame(() => reel.center());
}

initJournal();
