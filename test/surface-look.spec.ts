/**
 * The colour and brightness of bodies without imagery: published albedos
 * win, families and moon systems pick plausible types, and the result is the
 * same on every load.
 */

import type { LookSubject } from '../src/render/procedural/surface-look.ts';
import { describe, expect, it } from 'vitest';
import { brightnessFor, surfaceLook } from '../src/render/procedural/surface-look.ts';

const channels = (c: number): [number, number, number] => [
  (c >> 16) & 255,
  (c >> 8) & 255,
  c & 255,
];
const luma = (c: number): number => {
  const [r, g, b] = channels(c);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** Red over blue: above 1 is reddish. */
const redness = (c: number): number => {
  const [r, , b] = channels(c);
  return r / b;
};

const moon = (name: string, planet: string, semiMajorKm: number): LookSubject => ({
  name,
  seed: 7,
  planet,
  semiMajorKm,
});
const minor = (name: string, group: string): LookSubject => ({ name, seed: 7, group });

const amalthea = surfaceLook(moon('Amalthea', 'jupiter', 181_400));
const himalia = surfaceLook(moon('Himalia', 'jupiter', 11_439_000));
const pan = surfaceLook(moon('Pan', 'saturn', 133_584));

describe('surfaceLook', () => {
  it('uses the published albedo and type of a named body', () => {
    expect([amalthea.type, amalthea.albedo]).toEqual(['D', 0.09]);
    expect([himalia.type, himalia.albedo]).toEqual(['C', 0.05]);
    expect([pan.type, pan.surface]).toEqual(['icy', 'icy']);
  });

  it('paints Amalthea red, Himalia grey and the ring moons bright', () => {
    expect(redness(amalthea.color)).toBeGreaterThan(1.3);
    expect(redness(himalia.color)).toBeLessThan(1.1);
    // sRGB values: three times the light is about 1.7 times the value.
    expect(luma(pan.color)).toBeGreaterThan(luma(himalia.color) * 1.5);
  });

  it('types unnamed moons by whether they are inner regulars or captured irregulars', () => {
    expect(surfaceLook(moon('S/2004 S 1', 'saturn', 200_000)).type).toBe('icy');
    expect(['C', 'D']).toContain(surfaceLook(moon('S/2004 S 99', 'saturn', 2e7)).type);
  });

  it('gives Jupiter Trojans dark primitive types and the inner belt bright stony ones', () => {
    expect(['D', 'P']).toContain(surfaceLook(minor('Hektor', 'jupiter-trojan')).type);
    const inner = surfaceLook({ ...minor('Flora', 'inner-belt'), seed: 1 });
    expect(['S', 'V', 'C']).toContain(inner.type);
  });

  it('falls back to a carbonaceous look for an unknown family', () => {
    expect(surfaceLook(minor('Nobody', 'no-such-group')).type).toBe('C');
  });

  it('is deterministic', () => {
    const a = minor('Libya', 'outer-belt');
    expect(surfaceLook(a)).toEqual(surfaceLook(a));
  });
});

describe('brightnessFor', () => {
  it('keeps the darkest and brightest within the range the real maps span', () => {
    expect(brightnessFor(0.04)).toBeGreaterThan(0.12);
    expect(brightnessFor(1)).toBeLessThan(0.75);
    expect(brightnessFor(0.6)).toBeGreaterThan(brightnessFor(0.05) * 3);
  });
});
