/** The browser receives only its own profile from the Sites identity endpoint. */
export type AccountSession =
  | { state: "signed-in"; id: string; displayName: string }
  | { state: "signed-out" }
  | { state: "unavailable" };

function isAccountSession(value: unknown): value is AccountSession {
  if (!value || typeof value !== "object" || !("state" in value)) return false;
  if (value.state === "signed-out" || value.state === "unavailable") return true;
  return (
    value.state === "signed-in" &&
    "id" in value &&
    typeof value.id === "string" &&
    value.id.length > 0 &&
    "displayName" in value &&
    typeof value.displayName === "string" &&
    value.displayName.length > 0
  );
}

export async function readAccount(fetcher: typeof fetch = fetch): Promise<AccountSession> {
  const response = await fetcher("/api/account", {
    credentials: "same-origin",
    mode: "same-origin",
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  // A static distribution has no identity endpoint. Some static servers return the index document.
  if (
    response.status === 404 ||
    (response.ok && response.headers.get("content-type")?.startsWith("text/html"))
  ) {
    return { state: "unavailable" };
  }
  if (!response.ok) throw new Error("Account service unavailable");
  const session: unknown = await response.json();
  if (!isAccountSession(session)) throw new Error("Invalid account response");
  return session;
}

/** The journal uses hash navigation. The provider return path always stays on the app origin. */
export function accountActionPath(signedIn: boolean, hash: string): string {
  const view = ["#week", "#month", "#stats", "#monthly-stats"].includes(hash) ? hash : "";
  const action = signedIn ? "/signout-with-chatgpt" : "/signin-with-chatgpt";
  return action + "?return_to=" + encodeURIComponent(signedIn ? "/" : "/journal" + view);
}

export function initializeAccountMenu(status: HTMLElement, action: HTMLAnchorElement): void {
  let current: AccountSession | undefined;
  let revision = 0;

  function refreshLink(): void {
    if (!current || current.state === "unavailable") return;
    action.setAttribute("href", accountActionPath(current.state === "signed-in", location.hash));
  }

  async function refresh(): Promise<void> {
    const request = ++revision;
    try {
      const next = await readAccount();
      if (request !== revision) return;
      if (current && current.state !== "unavailable" && next.state !== "unavailable") {
        const previousId = current.state === "signed-in" ? current.id : null;
        const nextId = next.state === "signed-in" ? next.id : null;
        if (previousId !== nextId) {
          // Each visit loads the active account’s journal when the provider account changes.
          location.reload();
          return;
        }
      }
      current = next;
      action.hidden = next.state === "unavailable";
      if (next.state === "unavailable") {
        action.removeAttribute("href");
        status.textContent = "Account sign-in is available on the hosted app.";
        return;
      }
      status.textContent = next.state === "signed-in" ? next.displayName : "Signed out";
      action.textContent = next.state === "signed-in" ? "Sign out" : "Sign in with ChatGPT";
      refreshLink();
    } catch {
      if (request !== revision) return;
      status.textContent = "Account status unavailable.";
      action.removeAttribute("href");
      action.hidden = true;
    }
  }

  action.target = "_top";
  action.hidden = true;
  status.textContent = "Checking account…";
  action.addEventListener("click", refreshLink);
  window.addEventListener("hashchange", refreshLink);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) void refresh();
  });
  window.addEventListener("focus", () => {
    void refresh();
  });
  void refresh();
}
