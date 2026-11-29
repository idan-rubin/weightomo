import {
  boundedDate,
  END,
  formatDate,
  localDateKey,
  calendarDate,
  shiftDate,
  shiftMonth,
  START,
  TODAY,
  weekRange,
} from "../domain/calendar.ts";
import { createDateReel } from "./date-reel.ts";
import { month, stats, week } from "./insights.ts";
import { handleJournalAction, type JournalContext } from "./journal-actions.ts";
import { dayView, monthlyHighlights } from "./journal-view.ts";
import { escapeText, type Metric } from "../domain/model.ts";
import { accountActionPath } from "./account.ts";
import { loadJournal, saveJournal, JournalRequestError } from "./journal-api.ts";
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
  let journal: Awaited<ReturnType<typeof loadJournal>> | undefined;
  let requestedMonth = "";
  let request = 0;
  let readError: Error | undefined;
  let saving = false;
  let recoverDraft: ReturnType<typeof sheet.suspendDraft> | undefined;
  let date = TODAY;
  let view = readRoute();
  let series: Metric = "balance";

  const reel = createDateReel(requiredElement("reel", HTMLElement), date, (value) => {
    date = value;
    showSelected();
  });

  function period(): Period {
    return view === "month" || view === "monthly-stats" ? "month" : "week";
  }

  // Load the displayed month, its neighboring week and recent Friday comparisons together.
  async function reload(): Promise<void> {
    const id = ++request;
    requestedMonth = date.slice(0, 7);
    const first = requestedMonth + "-01";
    const last = calendarDate(first);
    last.setMonth(last.getMonth() + 1, 0);
    const weekEnd = weekRange(localDateKey(last))[1];
    journal = undefined;
    readError = undefined;
    render();
    try {
      const loaded = await loadJournal(shiftDate(first, -60), weekEnd < TODAY ? weekEnd : TODAY);
      if (id !== request) return;
      journal = loaded;
    } catch (error) {
      if (id !== request) return;
      readError = error instanceof Error ? error : new Error("Your journal could not be loaded.");
    }
    const signedOut = readError instanceof JournalRequestError && readError.status === 401;
    if (recoverDraft?.(signedOut ? null : journal?.journalId)) recoverDraft = undefined;
    render();
  }

  function showSelected(): void {
    if (requestedMonth === date.slice(0, 7)) render();
    else void reload();
  }

  function render(): void {
    const scope = period();
    const detailed = view === "stats" || view === "monthly-stats";
    currentView.textContent = viewNames[view];
    currentView.hidden = !journal;
    document.querySelectorAll<HTMLElement>("[data-tab], [data-period]").forEach((element) => {
      const active = detailed ? element.dataset.period === scope : element.dataset.tab === view;
      if (active) element.setAttribute("aria-current", "page");
      else element.removeAttribute("aria-current");
    });
    picker.hidden = view !== "day" || !journal;
    document.querySelectorAll<HTMLElement>("[data-requires-journal]").forEach((group) => {
      group.hidden = !journal;
    });
    content.setAttribute("aria-busy", String(!journal && !readError));
    if (!journal) {
      if (!readError) {
        content.innerHTML = '<p class="empty" role="status">Loading your journal…</p>';
      } else if (readError instanceof JournalRequestError && readError.status === 401) {
        content.innerHTML = `<section class="journal-empty" aria-labelledby="sign-in-title">
          <div class="journal-welcome-art" aria-hidden="true"></div>
          <h2 id="sign-in-title">Your private journal</h2>
          <p>Sign in to see your meals, activity and saved ChatGPT feedback.</p>
          <div class="entryActions"><a class="pill primary" target="_top" href="${accountActionPath(false, location.hash)}">Sign in with ChatGPT</a></div>
        </section>`;
      } else {
        content.innerHTML = `<p class="empty" role="alert">${escapeText(readError.message)}</p><button class="pill" data-action="refresh">Try again</button>`;
      }
      return;
    }
    const { days, goals } = journal;
    if (view === "day") {
      content.innerHTML = dayView(date, days, series, journal.revision === 0);
      return;
    }

    const highlights =
      scope === "month" ? monthlyHighlights(date, days, goals[date.slice(0, 7)]) : "";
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
    showSelected();
    if (destination === "day") reel.select(date);
    window.scrollTo({ top: 0 });
  }

  function openDay(key: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return;
    date = boundedDate(key);
    sheet.close();
    navigate("day");
  }

  async function persist(
    change: Parameters<typeof saveJournal>[0],
    revision: number,
    journalId: string,
  ) {
    if (saving) return;
    saving = true;
    sheet.setSaving(true);
    try {
      await saveJournal(change, revision, journalId);
      sheet.setSaving(false);
      sheet.close();
      await reload();
    } catch (error) {
      sheet.setSaving(false);
      if (error instanceof JournalRequestError && error.status === 409) {
        recoverDraft = sheet.suspendDraft(journalId);
        await reload();
      } else if (error instanceof JournalRequestError && error.status === 401) {
        sheet.clear();
        await reload();
      } else {
        sheet.showError(
          error instanceof Error ? error.message : "Could not save your changes. Try again.",
        );
      }
    } finally {
      saving = false;
    }
  }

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
      showSelected();
      const nextButton =
        content.querySelector<HTMLButtonElement>(`[data-action="${action}"]:not(:disabled)`) ??
        content.querySelector<HTMLButtonElement>(".periodbuttons button:not(:disabled)");
      nextButton?.focus({ preventScroll: true });
      return;
    }
    if (action === "goToDate" && journal) {
      sheet.open(
        "Go to date",
        `<form id="choose-date" class="rows"><label>Journal date<input type="date" name="date" min="${START}" max="${END}" value="${date}" required></label><button type="submit" class="pill primary">Open day</button></form>`,
      );
      const form = requiredElement("choose-date", HTMLFormElement);
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        if (form.reportValidity()) openDay(String(new FormData(form).get("date")));
      });
      return;
    }
    if (action === "refresh") {
      void reload();
      return;
    }
    if (action && journal && !saving) {
      const { revision, journalId, days, goals } = journal;
      const context: JournalContext = {
        date: trigger.dataset.noteDate ?? date,
        period: view === "day" ? "day" : period(),
        days,
        goals,
        sheet,
        saveDay: (date, day) => {
          void persist({ date, day }, revision, journalId);
        },
        saveGoal: (month, goal) => {
          void persist({ month, goal }, revision, journalId);
        },
      };
      handleJournalAction(action, context, trigger.dataset.noteIndex);
    }
  }

  document.addEventListener("click", press);
  window.addEventListener("hashchange", () => {
    sheet.close();
    view = readRoute();
    showSelected();
    if (view === "day") reel.select(date);
  });

  window.addEventListener("pagehide", () => {
    ++request;
    journal = undefined;
    readError = undefined;
    recoverDraft = undefined;
    sheet.clear();
    render();
  });

  function resume() {
    if (document.visibilityState !== "visible" || saving || sheet.dialog.open) return;
    if (localDateKey(new Date()) !== TODAY) {
      location.reload();
      return;
    }
    void reload();
  }
  document.addEventListener("visibilitychange", resume);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) resume();
  });
  void reload();
  if (view === "day") requestAnimationFrame(() => reel.center());
}

initJournal();
