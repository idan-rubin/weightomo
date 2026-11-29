import { formatDate, TODAY } from "./calendar.ts";
import { applyPortionCorrection } from "./journal-edit.ts";
import { actionButton, entryList, fridayEvidence, notesJournal } from "./journal-view.ts";
import { openMealEditor } from "./meal-editor.ts";
import { escapeText, normalizeControl, type Day, type Days, type Note } from "./model.ts";
import { requiredElement, type JournalSheet } from "./sheet.ts";

const savedReply: Note = {
  id: "reply",
  theme: "Evening check-in",
  time: "Sample reply",
  text: "Thank you for telling me. Would you like to talk about the evening, or just call the log done for today?",
};

function selectInput(name: string, label: string, options: readonly string[], value: unknown) {
  const choices = options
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
    <p class="quiet">Edits last for this preview session.</p><button class="pill primary" type="submit">${submit}</button></form>`,
  );
  const form = requiredElement("journal-form", HTMLFormElement);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    save(new FormData(form));
    sheet.close();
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
  const control = normalizeControl(day.control);
  const fields = [
    selectInput("control", "Sense of control over eating", controls, control),
    selectInput("mood", "Mood", ["Low", "Okay", "Good"], day.mood),
    selectInput("energy", "Energy", ["Low", "Steady", "High"], day.energy),
    selectInput("outing", "Evening plan", ["Solo outing", "Evening at home"], outing),
  ].join("");
  editForm(sheet, "Sample check-in · " + date, fields, "Save", (values) => {
    const evening = fieldValue(values, "outing");
    save({
      ...day,
      control: fieldValue(values, "control"),
      mood: fieldValue(values, "mood"),
      energy: fieldValue(values, "energy"),
      outing: evening === null ? null : evening === "Solo outing",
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

function watchReading(day: Day, date: string): string {
  const parts = [
    day.steps != null ? day.steps.toLocaleString("en-US") + " steps" : "Steps unavailable",
  ];
  if (day.minutes != null) parts.push(day.minutes + " exercise min");
  const energy =
    day.burn != null
      ? `<div class="journalItem"><b>${day.burn.toLocaleString("en-US")} kcal</b>
    <p>Active and resting energy combined ${date === TODAY ? "through 3:40 PM." : "over the full day."}</p></div>`
      : '<p class="empty">No total burn reading for this date.</p>';
  return energy + `<div class="journalItem">${parts.join(" · ")}</div>`;
}

export interface JournalContext {
  days: Days;
  goals: Map<string, number>;
  sheet: JournalSheet;
  selectedDate(): string;
  refresh(): void;
  openDay(date: string): void;
}

export function handleJournalAction(action: string, context: JournalContext): void {
  const { days, goals, sheet } = context;
  const date = context.selectedDate();
  const day = days[date] ?? {};
  const month = date.slice(0, 7);
  const dateLabel = formatDate(date, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  function save(updated: Day) {
    days[date] = updated;
    context.refresh();
  }
  switch (action) {
    case "foodEditor":
      openMealEditor({ day, date, onSave: save, open: sheet.open, close: sheet.close });
      return;
    case "entries":
      sheet.open("Day log", entryList(date, day));
      return;
    case "weight":
      editWeight(
        sheet,
        "Sample weigh-in · " + dateLabel,
        "Weight (lb)",
        day.weight,
        "Save",
        (value) => save({ ...day, weight: value }),
      );
      return;
    case "goal":
      editWeight(
        sheet,
        "Weight goal · " + formatDate(date, { month: "long", year: "numeric" }),
        "Target weight (lb)",
        goals.get(month),
        "Save goal",
        (value) => {
          goals.set(month, value);
          context.refresh();
        },
      );
      return;
    case "checkin":
      editCheckIn(day, dateLabel, sheet, save);
      return;
    case "burn":
      sheet.open("Watch reading", watchReading(day, date));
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
    case "notes":
      sheet.open(
        "Saved ChatGPT notes",
        notesJournal(Object.keys(days), days) +
          `<div class="modalButton">${actionButton("Try saving a reply", "reply")}</div>`,
      );
      return;
    case "reply":
      sheet.open(
        "Sample ChatGPT reply",
        `<div class="journalItem"><b>Evening check-in</b><p>“I ate more than I wanted tonight.”</p></div>
        <div class="innerNote">${escapeText(savedReply.text)}</div><p class="sectionText">Try saving these words with the selected day in this preview.</p>
        ${actionButton("Save to this day", "saveReply", true)}`,
      );
      return;
    case "saveReply":
      if (!day.notes?.some((note) => note.id === savedReply.id))
        save({ ...day, notes: [{ ...savedReply }, ...(day.notes ?? [])] });
      sheet.open(
        "Saved to " + formatDate(date, { month: "short", day: "numeric" }),
        notesJournal([date], days),
      );
      return;
    case "log":
    case "correct": {
      const sample = days[TODAY];
      const yogurt = sample?.entries?.find((entry) => entry.id === "sample-yogurt");
      if (!sample || sample.intake == null || !yogurt) {
        sheet.open(
          "Sample chat correction",
          '<p class="sectionText">This example uses the original yogurt entry from November 15.</p>',
        );
        return;
      }
      if (action === "log") {
        const label =
          yogurt.beforeCorrection == null ? "Apply sample correction" : "Undo correction";
        sheet.open(
          "Try a chat correction",
          `<p class="sectionText">This example updates the November 15 yogurt entry.</p>
          <div class="innerNote">“I only ate half the yogurt I logged.”</div><div class="modalButton">${actionButton(label, "correct", true)}</div>`,
        );
        return;
      }
      days[TODAY] = applyPortionCorrection(sample);
      context.openDay(TODAY);
      return;
    }
  }
}
