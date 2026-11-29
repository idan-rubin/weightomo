import { START, END, boundedDate, formatDate, shiftDate } from "./calendar.ts";

export interface DateReel {
  select(date: string, center?: boolean, animate?: boolean): void;
  center(animate?: boolean): void;
}

/** A horizontal snap picker. Only user selection notifies the journal controller. */
export function createDateReel(
  root: HTMLElement,
  initialDate: string,
  onSelect: (date: string) => void,
): DateReel {
  const buttons = new Map<string, HTMLButtonElement>();
  const dates = document.createDocumentFragment();

  for (let date = START; date <= END; date = shiftDate(date, 1)) {
    const button = document.createElement("button");
    button.type = "button";
    button.id = "d" + date;
    button.className = "dateKey";
    button.dataset.pick = date;
    button.tabIndex = -1;
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-label", formatDate(date, { dateStyle: "full" }));

    const label = document.createElement("span");
    const weekday = document.createElement("small");
    weekday.textContent = formatDate(date, { weekday: "short" }).toUpperCase();
    const day = document.createElement("strong");
    day.textContent = formatDate(date, { day: "numeric" });
    label.append(weekday, day);
    button.append(label);
    dates.append(button);
    buttons.set(date, button);
  }

  root.replaceChildren(dates);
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
    const button = buttons.get(next);
    if (!button) return;
    const previous = buttons.get(selected);
    if (previous !== button) {
      if (previous) {
        previous.tabIndex = -1;
        previous.setAttribute("aria-pressed", "false");
      }
      selected = next;
      button.tabIndex = 0;
      button.setAttribute("aria-pressed", "true");
    }
    if (shouldCenter) center(animate);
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
