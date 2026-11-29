export function requiredElement<T extends HTMLElement>(id: string, expected: { new (): T }): T {
  const element = document.getElementById(id);
  if (!(element instanceof expected)) throw new Error("Missing required element: " + id);
  return element;
}

export function createSheet() {
  const dialog = requiredElement("sheet", HTMLDialogElement);
  const title = requiredElement("sheetTitle", HTMLElement);
  const content = requiredElement("sheetContent", HTMLElement);
  const closeButton = requiredElement("close", HTMLButtonElement);
  const status = requiredElement("saveStatus", HTMLElement);
  function setSaving(busy: boolean) {
    closeButton.disabled = busy;
    content.inert = busy;
    status.hidden = !busy;
    status.textContent = busy ? "Saving…" : "";
  }

  function showError(message: string) {
    status.textContent = message;
    status.hidden = false;
  }

  let opener: HTMLElement | null = null;

  function open(heading: string, html: string) {
    if (!dialog.open)
      opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSaving(false);
    title.textContent = heading;
    content.innerHTML = html;
    if (!dialog.open) dialog.showModal();
    else closeButton.focus({ preventScroll: true });
  }

  function close() {
    if (dialog.open && !closeButton.disabled) dialog.close();
  }

  dialog.addEventListener("cancel", (event) => {
    if (closeButton.disabled) event.preventDefault();
  });
  function clear() {
    setSaving(false);
    close();
    content.replaceChildren();
    title.textContent = "";
    opener = null;
  }

  // Detach the original form, including its values, until a fresh read identifies the visitor.
  function suspendDraft(owner: string) {
    const heading = title.textContent;
    const fields = document.createDocumentFragment();
    fields.append(...content.childNodes);
    clear();
    return draftRecovery(owner, () => {
      open(heading, "");
      content.append(fields);
      content.querySelectorAll("button").forEach((button) => {
        button.disabled = true;
      });
      showError(
        "Your journal changed. Copy any edits you want to keep, then close and reopen this form.",
      );
    });
  }

  closeButton.addEventListener("click", close);
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      close();
  });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    if (opener?.isConnected && opener.getClientRects().length)
      opener.focus({ preventScroll: true });
    else if (document.activeElement === document.body) {
      const menu = document.querySelector<HTMLElement>("[aria-controls][aria-expanded]");
      menu?.focus({ preventScroll: true });
    }
    opener = null;
  });
  return { open, close, clear, dialog, setSaving, showError, suspendDraft };
}

export type JournalSheet = ReturnType<typeof createSheet>;

// Undefined means the read failed. Null means the visitor is confirmed signed out.
export function draftRecovery(owner: string, restore: () => void) {
  let resolved = false;
  return (visitor: string | null | undefined): boolean => {
    if (!resolved && visitor !== undefined) {
      resolved = true;
      if (visitor === owner) restore();
    }
    return resolved;
  };
}
