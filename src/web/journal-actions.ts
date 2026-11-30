import { formatNumber } from "../domain/analytics-data.ts";
import { calendarDate, formatDate, localDateKey, TODAY, weekRange } from "../domain/calendar.ts";
import {
  actionButton,
  activityCaptureLabel,
  entryList,
  fridayEvidence,
  notesJournal,
  reviewTheme,
} from "./journal-view.ts";
import { openMealEditor } from "./meal-editor.ts";
import {
  escapeText,
  maxNoteLength,
  normalizeControl,
  type Day,
  type Days,
} from "../domain/model.ts";
import { requiredElement, type JournalSheet } from "./sheet.ts";

function selectInput(name: string, label: string, options: readonly string[], value: unknown) {
  const recorded =
    typeof value === "string" && value && !options.includes(value) ? [value, ...options] : options;
  const choices = recorded
    .map((option) => `<option${option === value ? " selected" : ""}>${escapeText(option)}</option>`)
    .join("");
  return `<label>${label}<select name="${name}"><option value="">Skip</option>${choices}</select></label>`;
}

function editForm(
  sheet: JournalSheet,
  title: string,
  fields: string,
  submit: string,
  save: (values: FormData) => void,
) {
  sheet.open(
    title,
    `<form id="journal-form" class="rows">${fields}
    <button class="pill primary" type="submit">${submit}</button></form>`,
  );
  const form = requiredElement("journal-form", HTMLFormElement);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    save(new FormData(form));
  });
}

function fieldValue(data: FormData, key: string): string | null {
  const value = data.get(key);
  return typeof value === "string" && value !== "" ? value : null;
}

function editCheckIn(day: Day, date: string, sheet: JournalSheet, save: (day: Day) => void) {
  const outing =
    day.outing === true ? "Solo outing" : day.outing === false ? "Evening at home" : "";
  const controls = ["Low", "Mixed", "High"];
  const control = normalizeControl(day.control) ?? day.control;
  const fields = [
    selectInput("control", "Sense of control over eating", controls, control),
    selectInput("mood", "Mood", ["Low", "Okay", "Good"], day.mood),
    selectInput("energy", "Energy", ["Low", "Steady", "High"], day.energy),
    selectInput("outing", "Evening plan", ["Solo outing", "Evening at home"], outing),
    selectInput(
      "timeOff",
      "Time off",
      ["Sick", "Injured", "Travelling", "Holiday", "Rest day"],
      day.timeOff,
    ),
  ].join("");
  editForm(sheet, "Check-in · " + date, fields, "Save", (values) => {
    const evening = fieldValue(values, "outing");
    save({
      ...day,
      control: fieldValue(values, "control"),
      mood: fieldValue(values, "mood"),
      energy: fieldValue(values, "energy"),
      outing: evening === null ? null : evening === "Solo outing",
      timeOff: fieldValue(values, "timeOff"),
    });
  });
}

function editWeight(
  sheet: JournalSheet,
  title: string,
  label: string,
  value: number | null | undefined,
  submit: string,
  save: (weight: number) => void,
) {
  const field = `<label>${label}<input name="pounds" type="number" min="1" step=".1" required value="${escapeText(value)}"></label>`;
  editForm(sheet, title, field, submit, (data) => {
    const weight = Number(fieldValue(data, "pounds"));
    if (Number.isFinite(weight) && weight >= 1) save(weight);
  });
}

function watchReading(day: Day): string {
  const parts = [day.steps != null ? formatNumber(day.steps) + " steps" : "Steps unavailable"];
  if (day.minutes != null) parts.push(formatNumber(day.minutes) + " exercise min");
  const energy =
    day.burn != null
      ? `<div class="journalItem"><b>${formatNumber(day.burn)} kcal</b>
    <p>Recorded active and resting energy combined.</p></div>`
      : '<p class="empty">No total burn reading for this date.</p>';
  const capture = activityCaptureLabel(day);
  return (
    energy +
    `<div class="journalItem">${parts.join(" · ")}</div>` +
    (capture ? `<p class="quiet">${escapeText(capture)}</p>` : "")
  );
}

export interface JournalContext {
  days: Days;
  goals: Record<string, number>;
  sheet: JournalSheet;
  date: string;
  period: "day" | "week" | "month";
  saveDay(date: string, day: Day): void;
  saveGoal(month: string, pounds: number): void;
}

function copyRequest(sheet: JournalSheet, title: string, intro: string, prompt: string) {
  sheet.open(
    title,
    `<p>${intro}</p>
    <label class="rows">Request<textarea id="chat-request" rows="7" readonly>${escapeText(prompt)}</textarea></label>
    <button class="pill" id="copy-request" type="button">Copy request</button>`,
  );
  const button = requiredElement("copy-request", HTMLButtonElement);
  const field = requiredElement("chat-request", HTMLTextAreaElement);
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      button.textContent = "Copied";
    } catch {
      field.focus();
      field.select();
      sheet.showError("Select Copy to copy the highlighted request.");
    }
  });
}

function openSync(sheet: JournalSheet, date: string, period: JournalContext["period"]) {
  let first = date;
  let last = date;
  if (period === "week") [first, last] = weekRange(date);
  if (period === "month") {
    first = date.slice(0, 7) + "-01";
    const end = calendarDate(first);
    end.setMonth(end.getMonth() + 1, 0);
    last = localDateKey(end);
  }
  if (last > TODAY) last = TODAY;
  const dates = first === last ? first : first + " through " + last;
  copyRequest(
    sheet,
    "Sync from ChatGPT",
    "Paste this request into your weight-tracking conversation with weightomo connected. After ChatGPT confirms the update, refresh your journal.",
    `Sync my weightomo journal for ${dates}. Use get_journal to read the existing entries. Use HealthSyncy for activity when available. Use update_journal_day to add or correct only records from this conversation and those activity readings. Preserve unrelated entries. Save feedback you actually gave me. Leave missing values blank. Tell me which dates you updated.`,
  );
}

export function reviewRequest(date: string): string {
  const [first, sunday] = weekRange(date);
  const last = sunday > TODAY ? TODAY : sunday;
  return `Review my week of ${first} through ${last} in my weightomo journal. Use get_journal to read that week and the three weeks before it. Tell me, the way a friend would, what went well, what was hard and one thing to try next week. Draw on my check-ins and saved notes, and name the days with missing readings instead of guessing. Then save your review in your own words with update_journal_day as a note on ${last} with the theme "${reviewTheme}".`;
}

// A textarea exposes every line ending as LF. Track each edit so inserting a line
// in a mixed-ending note keeps the endings on the surrounding lines.
export function editNoteText(original: string) {
  const lineBreak = /\r\n|\r|\n/g;
  const originalEndings = original.match(lineBreak) ?? [];
  const defaultEnding = originalEndings[0] ?? "\n";
  if (originalEndings.every((ending) => ending === defaultEnding)) {
    return (value: string) => value.replaceAll("\n", defaultEnding);
  }
  const initialValue = original.replace(lineBreak, "\n");
  let stored = original;
  return (value: string, editStart = value.length) => {
    if (value === initialValue) {
      stored = original;
      return stored;
    }
    const previous = stored.replace(lineBreak, "\n");
    if (value === previous) return stored;
    // A CRLF pair occupies one UTF-16 position in the textarea.
    const units = stored.match(/\r\n|[\s\S]/g) ?? [];
    let start = 0;
    let oldEnd = previous.length;
    let newEnd = value.length;
    while (start < oldEnd && start < editStart && previous[start] === value[start]) start++;
    while (oldEnd > start && newEnd > start && previous[oldEnd - 1] === value[newEnd - 1]) {
      oldEnd--;
      newEnd--;
    }
    const isBreak = (unit: string) => unit === "\n" || unit.startsWith("\r");
    const removed = units.slice(start, oldEnd).filter(isBreak);
    const nearby =
      removed.at(-1) ??
      units.slice(0, start).findLast(isBreak) ??
      units.slice(oldEnd).find(isBreak) ??
      defaultEnding;
    let nextEnding = 0;
    const inserted = value
      .slice(start, newEnd)
      .split("")
      .map((unit) => (unit === "\n" ? (removed[nextEnding++] ?? nearby) : unit));
    units.splice(start, oldEnd - start, ...inserted);
    // Adjacent CR and LF must still represent two breaks after a line is emptied.
    stored = units
      .map((unit, i) => (unit === "\r" && units[i + 1] === "\n" ? "\r\n" : unit))
      .join("");
    return stored;
  };
}

export function updateFeedback(day: Day, text: string, index?: number): Day {
  const notes = day.notes ?? [];
  if (index !== undefined) {
    const original = notes[index];
    if (!original) throw new RangeError("The selected note no longer exists.");
    return { ...day, notes: notes.with(index, { ...original, text }) };
  }
  const note = {
    id: crypto.randomUUID(),
    theme: "ChatGPT feedback",
    time: "Saved from chat",
    text: text.trim(),
  };
  return { ...day, notes: [note, ...notes] };
}

export function handleJournalAction(
  action: string,
  context: JournalContext,
  noteIndex?: string,
): void {
  const { days, goals, sheet, date } = context;
  const day = days[date] ?? {};
  const month = date.slice(0, 7);
  const dateLabel = formatDate(date, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  function save(updated: Day) {
    context.saveDay(date, updated);
  }
  switch (action) {
    case "sync":
      openSync(sheet, date, context.period);
      return;
    case "review":
      copyRequest(
        sheet,
        "Weekly review",
        "Paste this request into your weight-tracking conversation with weightomo connected. ChatGPT saves its review to this week. Refresh your journal to see it.",
        reviewRequest(date),
      );
      return;
    case "foodEditor":
      openMealEditor({ day, date, onSave: save, open: sheet.open });
      return;
    case "entries":
      sheet.open("Day log", entryList(date, day));
      return;
    case "weight":
      editWeight(sheet, "Weigh-in · " + dateLabel, "Weight (lb)", day.weight, "Save", (value) =>
        save({ ...day, weight: value }),
      );
      return;
    case "goal":
      editWeight(
        sheet,
        "Weight goal · " + formatDate(date, { month: "long", year: "numeric" }),
        "Target weight (lb)",
        goals[month],
        "Save goal",
        (value) => context.saveGoal(month, value),
      );
      return;
    case "checkin":
      editCheckIn(day, dateLabel, sheet, save);
      return;
    case "burn":
      sheet.open("Watch reading", watchReading(day));
      return;
    case "balance":
      sheet.open(
        "Calorie balance",
        '<p class="sectionText">We subtract logged food and drink calories from the watch’s active and resting energy for this date. A positive result is an estimated deficit. In-progress days stay out of the weekly balance average.</p>',
      );
      return;
    case "insights":
      sheet.open("Friday evenings", fridayEvidence(days));
      return;
    case "closeLog":
      if (day.intake != null) save({ ...day, closed: !day.closed });
      return;
    case "notes": {
      const monthKeys = Object.keys(days).filter((key) => key.startsWith(month));
      sheet.open(
        "ChatGPT notes · " + formatDate(date, { month: "long", year: "numeric" }),
        notesJournal(monthKeys, days) +
          `<div class="modalButton">${actionButton("Save a ChatGPT note", "addNote")}</div>`,
      );
      return;
    }
    case "addNote":
    case "editNote": {
      const index = action === "editNote" ? Number(noteIndex) : undefined;
      const note = index === undefined ? undefined : day.notes?.[index];
      if (index !== undefined && !note) {
        sheet.showError("This note is no longer available. Reopen your saved notes.");
        return;
      }
      const readText = editNoteText(note?.text ?? "");
      editForm(
        sheet,
        (note ? "Edit note · " : "Save a ChatGPT note · ") + dateLabel,
        `<label>Feedback from your conversation<textarea id="feedback" name="feedback" rows="5" maxlength="${note ? maxNoteLength : 2000}" required></textarea></label>`,
        note ? "Save changes" : "Save note",
        (values) => {
          const text = fieldValue(values, "feedback");
          if (!text?.trim()) {
            sheet.showError("Enter the feedback you want to save.");
            return;
          }
          const stored = readText(text);
          if (stored.length > maxNoteLength) {
            sheet.showError(
              `Shorten the note to ${maxNoteLength} characters including line endings.`,
            );
            return;
          }
          save(updateFeedback(day, stored, index));
        },
      );
      if (note) {
        const field = requiredElement("feedback", HTMLTextAreaElement);
        field.value = note.text;
        // Identical blank lines can have different stored endings. Use the user's
        // selection to identify which one was inserted or removed.
        let editStart: number | undefined;
        field.addEventListener("beforeinput", () => {
          editStart = field.selectionStart;
        });
        field.addEventListener("input", () => {
          readText(field.value, Math.min(editStart ?? field.selectionStart, field.selectionStart));
          editStart = undefined;
        });
      }
      return;
    }
  }
}
