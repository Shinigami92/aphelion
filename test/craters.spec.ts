/**
 * Crater stamping on an equirectangular map. A crater straddling the seam at
 * longitude 0 has to wrap onto the far columns, not be cut in half.
 */

import type { Crater } from '../src/render/procedural/craters.ts';
import { describe, expect, it } from 'vitest';
import { stampCraters } from '../src/render/procedural/craters.ts';

const WIDTH = 128;
const HEIGHT = 64;

function stamp(lon: number, lat = 0.3): Float32Array {
  // The stamp multiplies the albedo, so a blank map is all ones.
  const shade = new Float32Array(WIDTH * HEIGHT).fill(1);
  const crater: Crater = {
    x: Math.cos(lat) * Math.cos(lon),
    y: Math.cos(lat) * Math.sin(lon),
    z: Math.sin(lat),
    radius: 0.15,
    depth: 0.5,
    bright: 0.2,
  };
  stampCraters(shade, WIDTH, HEIGHT, [crater], 0.2, 1);
  return shade;
}

/** The map turned by half a revolution, which moves longitude 0 to the middle. */
function halfTurn(shade: Float32Array): Float32Array {
  const out = new Float32Array(shade.length);
  for (let j = 0; j < HEIGHT; j++) {
    for (let i = 0; i < WIDTH; i++) {
      out[j * WIDTH + ((i + WIDTH / 2) % WIDTH)] = shade[j * WIDTH + i] ?? 0;
    }
  }
  return out;
}

/** The largest difference between two maps, pixel for pixel. */
function maxDifference(a: Float32Array, b: Float32Array): number {
  return a.reduce((worst, v, k) => Math.max(worst, Math.abs(v - (b[k] ?? Number.NaN))), 0);
}

describe('stampCraters', () => {
  it('stamps a crater on the seam the same as one in the middle of the map', () => {
    const inMiddle = stamp(Math.PI);
    expect(maxDifference(halfTurn(stamp(0)), inMiddle)).toBeLessThan(1e-4);
    expect(inMiddle.filter((v) => v !== 1).length).toBeGreaterThan(50);
  });

  it('marks both sides of the seam for a crater centred on it', () => {
    const shade = stamp(0);
    const row = Math.round(HEIGHT * (0.5 - 0.3 / Math.PI));
    expect(shade[row * WIDTH]).not.toBe(1);
    expect(shade[row * WIDTH + WIDTH - 1]).not.toBe(1);
  });

  it('stamps a crater over the pole once, not twice on overlapping columns', () => {
    // Centred on the pole, every pixel of a row is the same distance from it,
    // so the row must come out even. A column range that wrapped past itself
    // would mark some columns twice and leave them darker.
    const shade = stamp(1, Math.PI / 2);
    const top = Array.from(shade.subarray(0, WIDTH));
    const spread = Math.max(...top) - Math.min(...top);
    expect(Math.min(...top)).toBeLessThan(1);
    expect(spread).toBeLessThan(1e-6);
  });
});
