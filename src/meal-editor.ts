import { escapeText, type Day, type Entry } from "./model.ts";

interface MealInput {
  label: string;
  kcal: number;
}

type MealChange =
  | { kind: "add"; meal: MealInput }
  | { kind: "edit"; index: number; meal: MealInput }
  | { kind: "remove"; index: number };

interface EditorOptions {
  day: Day;
  date: string;
  onSave: (day: Day) => void;
  open: (title: string, body: string) => void;
  close: () => void;
}

function knownCalories(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function validateMeal(meal: MealInput): MealInput {
  const label = meal.label.trim();
  if (!label || !Number.isSafeInteger(meal.kcal) || meal.kcal < 0) {
    throw new RangeError("A food entry requires a name and a nonnegative whole calorie estimate.");
  }
  return { label, kcal: meal.kcal };
}

export function updateMeal(day: Day, change: MealChange): Day {
  const entries = [...(day.entries ?? [])];
  let previous: Entry | undefined;
  let meal: MealInput | undefined;

  if (change.kind === "add") {
    meal = validateMeal(change.meal);
    entries.unshift({ ...meal, time: "Manually logged" });
  } else {
    previous = entries[change.index];
    if (!Number.isInteger(change.index) || !previous)
      throw new RangeError("Food entry no longer exists.");
    if (change.kind === "remove") {
      entries.splice(change.index, 1);
    } else {
      meal = validateMeal(change.meal);
      const updated = { ...previous, ...meal };
      if (meal.kcal !== previous.kcal) delete updated.beforeCorrection;
      if (updated.id === "sample-yogurt" && meal.label !== previous.label) {
        delete updated.id;
        delete updated.beforeCorrection;
      }
      entries[change.index] = updated;
    }
  }

  const result = { ...day, entries };
  if (meal && previous && meal.kcal === previous.kcal) return result;

  // Some imported totals include meals that don't have individual entries.
  if (knownCalories(day.intake) && (!previous || knownCalories(previous.kcal))) {
    const total = day.intake + (meal?.kcal ?? 0) - (previous?.kcal ?? 0);
    result.intake = total >= 0 && (total > 0 || entries.length > 0) ? total : null;
  } else if (
    !knownCalories(day.intake) &&
    entries.length &&
    entries.every((entry) => knownCalories(entry.kcal))
  ) {
    result.intake = entries.reduce((sum, entry) => sum + entry.kcal, 0);
  } else {
    result.intake = null;
  }
  if (result.intake === null) result.closed = false;
  // The bounds in the old log covered the previous portions.
  delete result.intakeLow;
  delete result.intakeHigh;
  return result;
}

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
});

function entrySelector(entries: Entry[]): string {
  if (!entries.length) return "";
  const options = entries.map((entry, index) => {
    const calories = knownCalories(entry.kcal)
      ? entry.kcal.toLocaleString("en-US") + " kcal"
      : "Calories unknown";
    return `<option value="${index}">${escapeText(entry.label)} · ${calories}</option>`;
  });
  return `<label>Entry<select name="entry"><option value="">Add a new entry</option>${options.join("")}</select></label>`;
}

export function openMealEditor({ day, date, onSave, open, close }: EditorOptions): void {
  const entries = day.entries ?? [];
  const dateLabel = dateFormatter.format(new Date(date + "T12:00:00"));
  open(
    "Food log · " + dateLabel,
    `
    <form id="meal-editor" class="rows">
      ${entrySelector(entries)}
      <label>Food or drink<input name="food" maxlength="140" placeholder="e.g. Yogurt with berries" required></label>
      <label>Estimated calories (kcal)<input name="calories" inputmode="numeric" type="number" min="0" max="${Number.MAX_SAFE_INTEGER}" step="1" required></label>
      <button class="pill primary" type="submit">Add entry</button>
      <button class="textbtn" type="button" hidden>Remove entry</button>
      <p class="quiet">Edits last for this preview session.</p>
    </form>`,
  );

  const form = document.querySelector<HTMLFormElement>("#meal-editor");
  const food = form?.querySelector<HTMLInputElement>('input[name="food"]');
  const calories = form?.querySelector<HTMLInputElement>('input[name="calories"]');
  const save = form?.querySelector<HTMLButtonElement>('button[type="submit"]');
  const remove = form?.querySelector<HTMLButtonElement>('button[type="button"]');
  if (!form || !food || !calories || !save || !remove)
    throw new Error("The food editor could not be opened.");

  const entrySelect = form.querySelector<HTMLSelectElement>('select[name="entry"]');
  function selected(): number | undefined {
    if (!entrySelect?.value) return undefined;
    return Number(entrySelect.value);
  }

  entrySelect?.addEventListener("change", () => {
    const index = selected();
    const current = index === undefined ? undefined : entries[index];
    food.value = current?.label ?? "";
    calories.value = current && knownCalories(current.kcal) ? String(current.kcal) : "";
    food.setCustomValidity("");
    save.textContent = current ? "Save changes" : "Add entry";
    remove.hidden = !current;
  });
  food.addEventListener("input", () => food.setCustomValidity(""));

  function commit(change: MealChange): void {
    onSave(updateMeal(day, change));
    close();
  }

  remove.addEventListener("click", () => {
    const index = selected();
    if (index !== undefined) commit({ kind: "remove", index });
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const label = food.value.trim();
    food.setCustomValidity(label ? "" : "Enter a food or drink name.");
    if (!form.reportValidity()) return;
    const meal = { label, kcal: calories.valueAsNumber };
    const index = selected();
    commit(index === undefined ? { kind: "add", meal } : { kind: "edit", index, meal });
  });
}
