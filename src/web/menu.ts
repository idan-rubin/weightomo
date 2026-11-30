import { initializeAccountMenu } from "./account.ts";
import { initializeTheme } from "./theme.ts";

const toggle = document.querySelector<HTMLButtonElement>("#menuToggle");
const panel = document.querySelector<HTMLElement>("#settingsMenu");
const theme = document.querySelector<HTMLInputElement>("#darkMode");
const accountStatus = document.querySelector<HTMLElement>("#accountStatus");
const accountAction = document.querySelector<HTMLAnchorElement>("#accountAction");

if (!toggle || !panel || !theme || !accountStatus || !accountAction) {
  throw new Error("The main menu is missing required controls.");
}
initializeTheme(theme);
void initializeAccountMenu(accountStatus, accountAction);
installDisclosure(toggle, panel);

function installDisclosure(button: HTMLButtonElement, region: HTMLElement): void {
  const docked = window.matchMedia("(min-width: 1000px)");
  function setOpen(open: boolean): void {
    region.hidden = !open && !docked.matches;
    button.setAttribute("aria-expanded", String(!region.hidden));
    if (open && !docked.matches) {
      const firstControl = region.querySelector<HTMLElement>(
        ".menuGroup:not([hidden]) :is(a[href]:not([hidden]), button, input)",
      );
      firstControl?.focus();
    }
  }
  function contains(target: EventTarget | null): boolean {
    return target instanceof Node && (button.contains(target) || region.contains(target));
  }
  button.addEventListener("click", () => setOpen(region.hidden === true));
  region.addEventListener("click", (event) => {
    if (docked.matches) return;
    if (event.target instanceof Element && event.target.closest("button, a")) {
      setOpen(false);
      button.focus({ preventScroll: true });
    }
  });
  document.addEventListener("keydown", (event) => {
    if (!docked.matches && !region.hidden && event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      button.focus({ preventScroll: true });
    }
  });
  document.addEventListener("pointerdown", (event) => {
    if (!region.hidden && !contains(event.target)) setOpen(false);
  });
  document.addEventListener("focusin", (event) => {
    if (!region.hidden && !contains(event.target)) setOpen(false);
  });
  docked.addEventListener("change", () => setOpen(false));
  setOpen(false);
}
