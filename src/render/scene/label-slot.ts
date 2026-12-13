/** A pooled body label that writes to the DOM only what changed. */

import type { SimBody } from '../../core/system.ts';

/**
 * One pooled label element, which remembers what it shows. Up to 120 labels
 * are placed every frame; most keep their body from one frame to the next,
 * and only their position moves, so the text, class and opacity are written
 * when the body or its selection changes rather than on every frame.
 */
export class LabelSlot {
  private body: SimBody | null = null;
  private selected = false;
  private transform = '';
  private shown = false;

  constructor(readonly el: HTMLElement) {}

  show(body: SimBody, selected: boolean, transform: string): void {
    if (!this.shown) {
      this.el.style.display = 'block';
      this.shown = true;
    }
    if (transform !== this.transform) {
      this.el.style.transform = transform;
      this.transform = transform;
    }
    if (body === this.body && selected === this.selected) {
      return;
    }
    this.body = body;
    this.selected = selected;
    this.el.textContent = body.name;
    this.el.className = `label label--${body.type}${selected ? ' label--selected' : ''}`;
    this.el.style.opacity = String(
      selected ? 1 : body.type === 'moon' || body.type === 'asteroid' ? 0.62 : 0.9,
    );
  }

  hide(): void {
    if (this.shown) {
      this.el.style.display = 'none';
      this.shown = false;
    }
  }
}
