/**
 * Craters on an equirectangular map: which pixels each one reaches, and how
 * its sizes are drawn. A crater straddling the seam at longitude 0 has to wrap
 * onto the far columns, not be cut in half.
 */

import type { Crater } from '../src/render/procedural/craters.ts';
import { describe, expect, it } from 'vitest';
import { craterGrid, generateCraters, visitCrater } from '../src/render/procedural/craters.ts';
import { mulberry32 } from '../src/render/procedural/noise.ts';

const WIDTH = 128;
const HEIGHT = 64;
const grid = craterGrid(WIDTH, HEIGHT);

const crater = (lon: number, lat: number): Crater => ({
  x: Math.cos(lat) * Math.cos(lon),
  y: Math.cos(lat) * Math.sin(lon),
  z: Math.sin(lat),
  radius: 0.25,
  depth: 0.5,
  bright: 0.2,
});

/** Distance from the crater's centre, in crater radii, of every pixel it visits; NaN elsewhere. */
function reach(lon: number, lat = 0.3): Float32Array {
  const t = new Float32Array(WIDTH * HEIGHT).fill(Number.NaN);
  visitCrater(grid, crater(lon, lat), 1.75, (idx, d) => {
    t[idx] = d;
  });
  return t;
}

/** The map turned by half a revolution, which moves longitude 0 to the middle. */
function halfTurn(map: Float32Array): Float32Array {
  const out = new Float32Array(map.length);
  for (let j = 0; j < HEIGHT; j++) {
    for (let i = 0; i < WIDTH; i++) {
      out[j * WIDTH + ((i + WIDTH / 2) % WIDTH)] = map[j * WIDTH + i] ?? 0;
    }
  }
  return out;
}

/** The largest difference between two maps, pixel for pixel, NaN matching NaN. */
function maxDifference(a: Float32Array, b: Float32Array): number {
  return a.reduce((worst, v, k) => {
    const w = b[k] ?? Number.NaN;
    return Number.isNaN(v) && Number.isNaN(w) ? worst : Math.max(worst, Math.abs(v - w));
  }, 0);
}

describe('visitCrater', () => {
  it('visits a crater on the seam the same as one in the middle of the map', () => {
    const inMiddle = reach(Math.PI);
    expect(maxDifference(halfTurn(reach(0)), inMiddle)).toBeLessThan(1e-4);
    expect(inMiddle.filter((v) => !Number.isNaN(v)).length).toBeGreaterThan(100);
  });

  it('reaches both sides of the seam for a crater centred on it', () => {
    const t = reach(0);
    const row = Math.round(HEIGHT * (0.5 - 0.3 / Math.PI));
    expect(t[row * WIDTH]).toBeLessThan(0.5);
    expect(t[row * WIDTH + WIDTH - 1]).toBeLessThan(0.5);
  });

  it('visits each pixel of a crater over the pole once, not twice on overlapping columns', () => {
    // Centred on the pole, every pixel of a row is the same distance from it,
    // so a column range that wrapped past itself would show as repeat visits.
    const visits = new Uint8Array(WIDTH * HEIGHT);
    visitCrater(grid, crater(1, Math.PI / 2), 1.75, (idx) => {
      visits[idx]++;
    });
    const top = Array.from(visits.subarray(0, WIDTH));
    expect(top.every((n) => n === 1)).toBe(true);
    expect(Math.max(...visits)).toBe(1);
  });
});

const craters = generateCraters(mulberry32(7), 4000, 0.4, 0.02);
const radii = craters.map((c) => c.radius);
const over = (r: number): number => radii.filter((x) => x > r).length;
const descending = radii.every((r, k) => r <= (radii[k - 1] ?? Infinity));

describe('generateCraters', () => {
  it('keeps every size between the smallest and the largest, largest first', () => {
    expect(Math.min(...radii)).toBeGreaterThanOrEqual(0.02);
    expect(Math.max(...radii)).toBeLessThanOrEqual(0.4);
    expect(descending).toBe(true);
  });

  it('draws sizes from N(>r) ∝ r⁻²: each doubling of size a quarter as many', () => {
    expect(over(0.04) / over(0.08)).toBeCloseTo(4, 0);
    expect(over(0.02) / over(0.04)).toBeCloseTo(4, 0);
  });
});
