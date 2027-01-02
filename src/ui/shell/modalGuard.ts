/** True while Help or Confirm is covering the screen. */
export function shellModalOpen(): boolean {
  if (typeof document === 'undefined') return false;
  return document.querySelector('[role="dialog"][aria-modal="true"]') !== null;
}

/** Keep dialog keys from reaching arena, intro, or scene shortcuts. */
export function trapModalKey(event: KeyboardEvent, onEscape: () => void): void {
  if (event.key === 'Tab') return;
  event.stopImmediatePropagation();
  if (event.key === 'Escape') {
    event.preventDefault();
    onEscape();
  }
}
