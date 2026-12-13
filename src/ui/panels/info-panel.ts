/** Facts about the selected body: live readouts, physical data, orbit, composition. */

import type { SimBody, SolarSystem } from '../../core/system.ts';
import type { FactRow } from './info-facts.ts';
import { el, panelShown, setText } from './dom.ts';
import { fmt } from './format.ts';
import { liveRows } from './info-facts.ts';
import { badgeFlags, compositionRows, factSections } from './info-sections.ts';

export class InfoPanel {
  private nameEl = el('h2', 'info__name');
  private subEl = el('div', 'info__sub');
  private badgeEl = el('div', 'badge');
  private blurbEl = el('p', 'info__blurb');
  private noteEl = el('div', 'info__note');
  private liveFacts = el('div', 'facts');
  private physFacts = el('div', 'facts');
  private orbitFacts = el('div', 'facts');
  private compositionEl = el('div', 'facts');
  private ringsEl = el('div', 'rings');

  private current: SimBody | null = null;
  /** The live rows on screen, by label and wrap flag, and their value cells. */
  private liveShape = '';
  private liveValues: HTMLElement[] = [];

  head = el('div', 'info__head');
  body = el('div', 'panel__body');

  constructor(private host: HTMLElement) {
    // This panel has no title row of its own; the body's name and subtitle are
    // its heading, so they are what stays visible when it collapses. Reading
    // "Mimas — Saturn I" off a shut panel is more use than the word "Body".
    this.head.append(this.nameEl, this.subEl);
    this.host.append(this.head, this.body);
    this.body.append(
      this.badgeEl,
      this.noteEl,
      this.blurbEl,
      el('div', 'section', 'Right now'),
      this.liveFacts,
      el('div', 'section', 'Physical'),
      this.physFacts,
      el('div', 'section', 'Orbit'),
      this.orbitFacts,
      el('div', 'section', 'Composition'),
      this.compositionEl,
      this.ringsEl,
    );
  }

  /** Rebuild the static parts when the selection changes. */
  setBody(body: SimBody): void {
    this.current = body;
    this.nameEl.textContent = body.name;
    this.subEl.textContent = body.subtitle;

    const flags = badgeFlags(body);
    this.badgeEl.textContent = flags.join(' · ');
    this.badgeEl.style.display = flags.length > 0 ? 'inline-block' : 'none';

    const note = body.note ?? '';
    this.noteEl.textContent = note;
    this.noteEl.style.display = note ? 'block' : 'none';

    const blurb = body.spec?.facts.blurb ?? '';
    this.blurbEl.textContent = blurb;
    this.blurbEl.style.display = blurb ? 'block' : 'none';

    const sections = factSections(body);
    this.rowsInto(this.physFacts, sections.physical);
    this.rowsInto(this.orbitFacts, sections.orbit);
    this.buildComposition(body);
  }

  /** Replace a fact grid's rows; returns the value cells, in order. */
  private rowsInto(target: HTMLElement, rows: FactRow[]): HTMLElement[] {
    target.textContent = '';
    const values: HTMLElement[] = [];
    for (const [key, value, wrap] of rows) {
      if (!value) {
        continue;
      }
      const cell = el('div', `facts__val${wrap === true ? ' facts__val--wrap' : ''}`, value);
      target.append(el('div', 'facts__key', key), cell);
      values.push(cell);
    }
    return values;
  }

  private buildComposition(body: SimBody): void {
    const rows = compositionRows(body);
    this.rowsInto(this.compositionEl, rows);

    // Ring names run long ("Main rings (C, B, Cassini division, A, F)"), so they
    // get stacked blocks rather than a key/value grid that would squeeze the
    // numbers into a one-word-per-line column.
    this.ringsEl.textContent = '';
    const rings = body.spec?.rings ?? [];
    for (const ring of rings) {
      const block = el('div', 'ring');
      block.append(el('div', 'ring__name', ring.name));
      block.append(el('div', 'ring__span', `${fmt(ring.innerKm, 0)} – ${fmt(ring.outerKm, 0)} km`));
      if (ring.note !== undefined && ring.note !== '') {
        block.append(el('div', 'ring__note', ring.note));
      }
      this.ringsEl.append(block);
    }

    const hasAny = rows.length > 0 || rings.length > 0;
    for (const section of this.host.querySelectorAll<HTMLElement>('.section')) {
      if (section.textContent === 'Composition') {
        section.style.display = hasAny ? 'block' : 'none';
      }
    }
  }

  /**
   * Live values that change every frame. See `liveRows` in info-facts.ts.
   *
   * The rows are built once and then only their changed values are written,
   * so a reader can select a number to copy it; rebuilding them every frame
   * cleared the selection at once. Nothing is computed while the panel is
   * folded or its phone sheet is closed.
   */
  update(system: SolarSystem, focus: SimBody, cameraDistanceKm: number, cameraRadii: number): void {
    const body = this.current;
    if (!body || !panelShown(this.host, this.body)) {
      return;
    }
    const rows = liveRows(system, body, focus, cameraDistanceKm, cameraRadii).filter(
      ([, value]) => value,
    );
    const shape = rows.map(([key, , wrap]) => `${key}|${wrap === true}`).join('\n');
    if (shape !== this.liveShape) {
      this.liveShape = shape;
      this.liveValues = this.rowsInto(this.liveFacts, rows);
      return;
    }
    rows.forEach(([, value], i) => {
      setText(this.liveValues[i], value);
    });
  }
}
