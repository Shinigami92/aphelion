/** The parts of a body-browser row that keyboard and assistive tech reach. */

import { el } from './dom.ts';

/**
 * The focusable part of a row: everything but the expand chevron, as one
 * button, so Tab reaches every body and Enter selects it. Its click bubbles to
 * the row's own handler, which also catches clicks on the row's padding.
 */
export function rowButton(parts: HTMLElement[]): HTMLButtonElement {
  const button = el('button', 'row__main');
  button.type = 'button';
  button.append(...parts);
  return button;
}

/** Highlight a row as the selection, and say so to assistive tech. */
export function markSelected(row: HTMLElement | undefined, on: boolean): void {
  row?.classList.toggle('row--selected', on);
  const button = row?.querySelector('.row__main');
  if (on) {
    button?.setAttribute('aria-current', 'true');
  } else {
    button?.removeAttribute('aria-current');
  }
}
