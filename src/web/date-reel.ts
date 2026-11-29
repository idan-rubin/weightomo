import { START, END, boundedDate, calendarDate, shiftDate } from "../domain/calendar.ts";

export interface DateReel {
  select(date: string, center?: boolean, animate?: boolean): void;
  center(animate?: boolean): void;
}

/** Mount only the dates near the selection, even when jumping back several years. */
export function reelWindow(date: string): [string, string] {
  const anchor = boundedDate(date);
  return [boundedDate(shiftDate(anchor, -42)), boundedDate(shiftDate(anchor, 42))];
}

/** A horizontal snap picker. Only user selection notifies the journal controller. */
export function createDateReel(
  root: HTMLElement,
  initialDate: string,
  onSelect: (date: string) => void,
): DateReel {
  const buttons = new Map<string, HTMLButtonElement>();
  const fullLabel = new Intl.DateTimeFormat("en-US", { dateStyle: "full" });
  const shortWeekday = new Intl.DateTimeFormat("en-US", { weekday: "short" });
  let first = "";
  let last = "";

  function dayLabel(date: string): HTMLSpanElement {
    const label = document.createElement("span");
    const day = calendarDate(date);
    const weekday = document.createElement("small");
    weekday.textContent = shortWeekday.format(day);
    const number = document.createElement("strong");
    number.textContent = String(day.getDate());
    label.append(weekday, number);
    return label;
  }

  function edgeDay(date: string, distance: number): HTMLElement {
    const cell = document.createElement("span");
    cell.className = "dateKey reelEdge";
    cell.dataset.distance = String(distance);
    cell.setAttribute("aria-hidden", "true");
    cell.append(dayLabel(date));
    return cell;
  }

  function mountDates(anchor: string): void {
    [first, last] = reelWindow(anchor);
    buttons.clear();
    const dates = document.createDocumentFragment();
    // Real calendar labels fill the three context slots on either side of a boundary.
    // Only dates inside the journal's range participate in selection and snapping.
    root.toggleAttribute("data-at-start", first === START);
    root.toggleAttribute("data-at-end", last === END);
    if (first === START) {
      for (let i = 3; i >= 1; i--) dates.append(edgeDay(shiftDate(first, -i), i));
    }
    for (let date = first; date <= last; date = shiftDate(date, 1)) {
      const button = document.createElement("button");
      button.type = "button";
      button.id = "d" + date;
      button.className = "dateKey";
      button.dataset.pick = date;
      button.tabIndex = -1;
      button.setAttribute("aria-pressed", "false");
      button.setAttribute("aria-label", fullLabel.format(calendarDate(date)));
      if (date === END) button.setAttribute("aria-current", "date");
      button.append(dayLabel(date));
      dates.append(button);
      buttons.set(date, button);
    }
    if (last === END) {
      for (let i = 1; i <= 3; i++) dates.append(edgeDay(shiftDate(last, i), i));
    }
    root.replaceChildren(dates);
  }

  root.setAttribute("role", "group");
  root.removeAttribute("tabindex");

  let selected = "";
  let userScrolling = false;
  let settleTimer: number | undefined;

  function center(animate = false): void {
    window.clearTimeout(settleTimer);
    userScrolling = false;
    const button = buttons.get(selected);
    if (!button || !root.clientWidth) return;

    const rect = button.getBoundingClientRect();
    const offset =
      rect.left + rect.width / 2 - (root.getBoundingClientRect().left + root.clientWidth / 2);
    const smooth = animate && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    root.scrollTo({ left: root.scrollLeft + offset, behavior: smooth ? "smooth" : "instant" });
  }

  function select(date: string, shouldCenter = true, animate = false): void {
    const next = boundedDate(date);
    const rebuild =
      !buttons.has(next) ||
      (first > START && next <= shiftDate(first, 7)) ||
      (last < END && next >= shiftDate(last, -7));
    const restoreFocus = rebuild && root.contains(document.activeElement);
    if (rebuild) mountDates(next);
    const button = buttons.get(next);
    if (!button) return;
    const previous = buttons.get(selected);
    if (rebuild || previous !== button) {
      if (previous) {
        previous.tabIndex = -1;
        previous.setAttribute("aria-pressed", "false");
      }
      selected = next;
      button.tabIndex = 0;
      button.setAttribute("aria-pressed", "true");
    }
    if (restoreFocus) button.focus({ preventScroll: true });
    if (shouldCenter || rebuild) center(animate && !rebuild);
  }

  function choose(date: string, shouldCenter: boolean, animate = false): void {
    const previous = selected;
    select(date, shouldCenter, animate);
    if (selected !== previous) onSelect(selected);
  }

  function settleScroll(): void {
    window.clearTimeout(settleTimer);
    if (!userScrolling || !root.clientWidth) return;
    const midpoint = root.getBoundingClientRect().left + root.clientWidth / 2;
    let nearest = selected;
    let smallestDistance = Infinity;
    for (const [date, button] of buttons) {
      const rect = button.getBoundingClientRect();
      const distance = Math.abs(rect.left + rect.width / 2 - midpoint);
      if (distance < smallestDistance) {
        smallestDistance = distance;
        nearest = date;
      }
    }
    choose(nearest, false);
  }

  // Ignore intermediate snap positions during programmatic smooth scrolling.
  // A new pointer or wheel gesture immediately hands selection back to the user.
  for (const event of ["pointerdown", "touchstart", "wheel"]) {
    root.addEventListener(
      event,
      () => {
        userScrolling = true;
      },
      { passive: true },
    );
  }
  root.addEventListener("scrollend", settleScroll);
  root.addEventListener(
    "scroll",
    () => {
      if (!userScrolling) return;
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(settleScroll, 150);
    },
    { passive: true },
  );
  root.addEventListener(
    "wheel",
    (event) => {
      if (event.shiftKey && !event.ctrlKey && Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
        event.preventDefault();
        root.scrollLeft += event.deltaY;
      }
    },
    { passive: false },
  );
  root.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("button") : null;
    if (button?.dataset.pick) choose(button.dataset.pick, true, true);
  });
  root.addEventListener("keydown", (event) => {
    let target: string;
    switch (event.key) {
      case "ArrowLeft":
        target = shiftDate(selected, -1);
        break;
      case "ArrowRight":
        target = shiftDate(selected, 1);
        break;
      case "Home":
        target = START;
        break;
      case "End":
        target = END;
        break;
      default:
        return;
    }
    event.preventDefault();
    choose(target, true);
    buttons.get(selected)?.focus({ preventScroll: true });
  });

  select(initialDate, false);
  new ResizeObserver(() => center()).observe(root);
  return { select, center };
}
