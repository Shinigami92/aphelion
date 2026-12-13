/**
 * Procedural relief: the height map a body without imagery is shaped by, and
 * the normal map it is lit by. A flipped slope sign turns every crater into a
 * dome and still looks plausible, so the sign is pinned on a known bowl.
 */

import type { Crater } from '../src/render/procedural/craters.ts';
import { describe, expect, it } from 'vitest';
import { mulberry32, SphereNoise } from '../src/render/procedural/noise.ts';
import {
  encodeRelief,
  irregularity,
  normalMap,
  reliefHeights,
} from '../src/render/procedural/surface-relief.ts';

const W = 256;
const H = 128;

/** A bowl centred on the equator at column W/2: lowest in the middle. */
function bowl(): Float32Array {
  const h = new Float32Array(W * H);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      h[j * W + i] = Math.hypot(i - W / 2, j - H / 2) * 0.5;
    }
  }
  return h;
}

/** The normal map's tangent-space x (east) and y (north) at a pixel, -1 to 1. */
const tilt = (n: Uint8Array, i: number, j: number): [number, number] => {
  const o = (j * W + i) * 4;
  return [((n[o] ?? 0) - 127.5) / 127.5, ((n[o + 1] ?? 0) - 127.5) / 127.5];
};

describe('normalMap', () => {
  const n = normalMap(bowl(), W, H, 100);

  it('tilts the walls of a bowl inwards, toward its centre', () => {
    // East of the centre the ground rises eastward, so it faces west.
    expect(tilt(n, W / 2 + 10, H / 2)[0]).toBeLessThan(-0.05);
    expect(tilt(n, W / 2 - 10, H / 2)[0]).toBeGreaterThan(0.05);
    // North of it (a smaller row) the ground rises northward, so it faces south.
    expect(tilt(n, W / 2, H / 2 - 10)[1]).toBeLessThan(-0.05);
    expect(tilt(n, W / 2, H / 2 + 10)[1]).toBeGreaterThan(0.05);
  });

  it('points flat ground straight out', () => {
    const flat = normalMap(new Float32Array(W * H), W, H, 100);
    const [east, north] = tilt(flat, 40, 40);
    // Within half a step of the 8-bit encoding.
    expect(Math.abs(east)).toBeLessThan(0.005);
    expect(Math.abs(north)).toBeLessThan(0.005);
  });
});

const NO_CRATERS: Crater[] = [];

function heights(radiusKm: number): Float32Array {
  const rng = mulberry32(99);
  return reliefHeights(
    new SphereNoise(rng),
    rng,
    NO_CRATERS,
    { width: W, height: H, radiusKm, softness: 1 },
    { shade: new Float32Array(W * H).fill(1), ejecta: 0 },
  );
}

const span = (h: Float32Array): number => Math.max(...h) - Math.min(...h);

describe('reliefHeights', () => {
  it('inscribes the shape in the reference sphere: the highest point is on it', () => {
    expect(Math.max(...heights(30))).toBe(0);
    expect(Math.max(...heights(600))).toBe(0);
  });

  it('leaves a body of 600 km nearly round and makes one of 30 km a potato', () => {
    expect(span(heights(600)) / 600).toBeLessThan(0.03);
    expect(span(heights(30)) / 30).toBeGreaterThan(0.2);
  });
});

describe('irregularity', () => {
  it('is full below 40 km, gone above 250, and falls in between', () => {
    expect(irregularity(20)).toBe(1);
    expect(irregularity(300)).toBe(0);
    expect(irregularity(100)).toBeGreaterThan(irregularity(200));
  });
});

const encoded = encodeRelief(Float32Array.from([-3, -1.5, 0]));
const decoded = [0, 1, 2].map((k) => {
  const [hi = 0, lo = 0] = encoded.data.subarray(k * 4, k * 4 + 2);
  return hi * 256 + lo;
});

describe('encodeRelief', () => {
  it('spans the 16 bits from the lowest point to the highest', () => {
    expect([encoded.minKm, encoded.maxKm]).toEqual([-3, 0]);
    expect(decoded).toEqual([0, 32768, 65535]);
  });
});
