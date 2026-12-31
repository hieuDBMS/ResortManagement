/** Forms, sheets and dialogs that somebody can see now. */
export function shownDialogs(selector = '[role="dialog"]'): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(selector)].filter(
    // Next keeps the screen that was left in the page, hidden, with whatever was open on it.
    (dialog) => dialog.checkVisibility?.() ?? dialog.style.display !== "none",
  );
}

export const dialogOpen = (selector?: string) =>
  shownDialogs(selector).length > 0;
