/**
 * The restricted three-body equilibrium points, checked against the defining
 * condition (no net force in the rotating frame) and against the Sun-Earth
 * figures every spacecraft mission quotes.
 */

import { describe, expect, it } from 'vitest';
import { hillFraction, lagrangeGeometry } from '../src/astro/lagrange.ts';
import { AU_KM, GM } from '../src/core/constants.ts';

/** dU/dx along the line of the primaries, in the rotating frame. */
function gradientX(x: number, mu: number): number {
  const d1 = x + mu;
  const d2 = x - 1 + mu;
  return x - ((1 - mu) * d1) / Math.abs(d1) ** 3 - (mu * d2) / Math.abs(d2) ** 3;
}

const SUN_EARTH = GM.earth / (GM.sun + GM.earth);
const SUN_JUPITER = GM.jupiter / (GM.sun + GM.jupiter);

describe('lagrangeGeometry', () => {
  it('puts the collinear points where the net force vanishes', () => {
    for (const mu of [SUN_EARTH, SUN_JUPITER, 0.01, 0.3]) {
      const g = lagrangeGeometry(mu);
      for (const id of ['L1', 'L2', 'L3'] as const) {
        expect(Math.abs(gradientX(g[id].x, mu))).toBeLessThan(1e-9);
      }
    }
  });

  it('orders them L3, primary, L1, secondary, L2 along the line', () => {
    const mu = SUN_JUPITER;
    const g = lagrangeGeometry(mu);
    expect(g.L3.x).toBeLessThan(-mu);
    expect(g.L1.x).toBeGreaterThan(-mu);
    expect(g.L1.x).toBeLessThan(1 - mu);
    expect(g.L2.x).toBeGreaterThan(1 - mu);
  });

  it('puts L4 and L5 on equilateral triangles with the primaries', () => {
    const mu = SUN_JUPITER;
    const g = lagrangeGeometry(mu);
    for (const id of ['L4', 'L5'] as const) {
      const { x, y } = g[id];
      expect(Math.hypot(x + mu, y)).toBeCloseTo(1, 12);
      expect(Math.hypot(x - (1 - mu), y)).toBeCloseTo(1, 12);
    }
    expect(g.L4.y).toBeGreaterThan(0);
    expect(g.L5.y).toBeLessThan(0);
  });

  it('places Sun-Earth L1 and L2 about 1.5 million km from Earth', () => {
    // At 1 AU: L1 about 1.49 and L2 about 1.50 million km out, where SOHO and
    // JWST are parked. L2 is the farther of the two.
    const g = lagrangeGeometry(SUN_EARTH);
    const earth = 1 - SUN_EARTH;
    const l1Km = (earth - g.L1.x) * AU_KM;
    const l2Km = (g.L2.x - earth) * AU_KM;
    expect(l1Km / 1e6).toBeCloseTo(1.49, 1);
    expect(l2Km / 1e6).toBeCloseTo(1.5, 1);
    expect(l2Km).toBeGreaterThan(l1Km);
  });

  it('puts L3 just inside the opposite side of the orbit, by 7 mu / 12', () => {
    const mu = SUN_JUPITER;
    // The textbook first-order expansion: x = -1 - mu + 7 mu / 12.
    expect(lagrangeGeometry(mu).L3.x).toBeCloseTo(-1 - mu + (7 * mu) / 12, 7);
  });
});

describe('hillFraction', () => {
  it('approximates the distance to L1 and L2 to first order', () => {
    const mu = SUN_EARTH;
    const g = lagrangeGeometry(mu);
    const hill = hillFraction(mu);
    const earth = 1 - mu;
    expect((earth - g.L1.x) / hill).toBeCloseTo(1, 1);
    expect((g.L2.x - earth) / hill).toBeCloseTo(1, 1);
  });
});
