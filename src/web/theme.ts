export type Theme = "dark" | "light";

const preferenceKey = "weight.display-theme";

export function storedTheme(value: string | null): Theme {
  return value === "light" ? "light" : "dark";
}

export function initializeTheme(toggle?: HTMLInputElement): void {
  const chrome = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  function apply(theme: Theme): void {
    document.documentElement.dataset.theme = theme;
    if (toggle) toggle.checked = theme === "dark";
    if (chrome)
      chrome.content = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
  }
  function restore(): void {
    try {
      apply(storedTheme(localStorage.getItem(preferenceKey)));
    } catch {
      apply("dark");
    }
  }
  restore();
  toggle?.addEventListener("change", () => {
    const theme: Theme = toggle.checked ? "dark" : "light";
    apply(theme);
    try {
      localStorage.setItem(preferenceKey, theme);
    } catch {
      // The switch still works when the browser disables persistent storage.
    }
  });
  window.addEventListener("storage", (event) => {
    if (event.key === null || event.key === preferenceKey) restore();
  });
}
