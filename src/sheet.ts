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
  let opener: HTMLElement | null = null;

  function open(heading: string, html: string) {
    if (!dialog.open)
      opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    title.textContent = heading;
    content.innerHTML = html;
    if (!dialog.open) dialog.showModal();
    else closeButton.focus({ preventScroll: true });
  }

  function close() {
    if (dialog.open) dialog.close();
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
  return { open, close, dialog };
}

export type JournalSheet = ReturnType<typeof createSheet>;
