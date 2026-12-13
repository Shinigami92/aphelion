/**
 * The minimap's pure helpers: reference-circle spacing, the short distance
 * labels, and which planet's Lagrange configuration a selection implies.
 */

import { describe, expect, it } from 'vitest';
import { AU_KM } from '../src/core/constants.ts';
import { formatShort, gridStepAu, lagrangeHost, moonGridStep } from '../src/ui/minimap/draw.ts';
import { body } from './system-fixture.ts';

describe('gridStepAu', () => {
  it('widens the circles as the plan zooms out', () => {
    expect(gridStepAu(1.5 * AU_KM)).toBe(0.5);
    expect(gridStepAu(3 * AU_KM)).toBe(1);
    expect(gridStepAu(10 * AU_KM)).toBe(5);
    expect(gridStepAu(40 * AU_KM)).toBe(10);
    expect(gridStepAu(100 * AU_KM)).toBe(20);
  });

  it('draws a handful of circles at every span, never hundreds', () => {
    for (let au = 0.5; au < 200; au *= 1.3) {
      const circles = au / gridStepAu(au * AU_KM);
      expect(circles).toBeGreaterThanOrEqual(1);
      expect(circles).toBeLessThanOrEqual(12);
    }
  });
});

describe('moonGridStep', () => {
  it('is a power of ten no larger than a third of the span', () => {
    for (const span of [5_000, 30_000, 299_999, 300_000, 2e6, 3.7e7]) {
      const step = moonGridStep(span);
      expect(Math.log10(step) % 1).toBeCloseTo(0, 12);
      expect(step).toBeLessThanOrEqual(span / 3);
      expect(step * 10).toBeGreaterThan(span / 3);
    }
  });
});

describe('formatShort', () => {
  it('writes kilometres, thousands and millions', () => {
    expect(formatShort(640)).toBe('640');
    expect(formatShort(384_400)).toBe('384 k');
    expect(formatShort(1.5e6)).toBe('1.50 M');
  });
});

describe('lagrangeHost', () => {
  it('is the planet for a planet, its moons and its own points', () => {
    expect(lagrangeHost(body('earth'))).toBe(body('earth'));
    expect(lagrangeHost(body('moon:Moon'))).toBe(body('earth'));
    expect(lagrangeHost(body('lagrange:jupiter:L4'))).toBe(body('jupiter'));
  });

  it('is nothing for the Sun, a dwarf planet or its moons, or no selection', () => {
    expect(lagrangeHost(null)).toBeNull();
    expect(lagrangeHost(body('sun'))).toBeNull();
    expect(lagrangeHost(body('moon:Charon'))).toBeNull();
  });
});
