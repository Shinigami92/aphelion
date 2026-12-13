/**
 * Planet positions from JPL's approximate Keplerian elements. These are good
 * to a few arcminutes, so the checks are against well-known events rather
 * than ephemeris digits: Earth's perihelion and aphelion, the equinox, and the
 * close approach of Mars in August 2003.
 */

import type { Vec3 } from '../src/astro/kepler.ts';
import { describe, expect, it } from 'vitest';
import { parseUtc } from '../src/astro/calendar.ts';
import { planetPosition } from '../src/astro/planets.ts';
import { jdUtcToTt } from '../src/astro/timescales.ts';
import { AU_KM, RAD } from '../src/core/constants.ts';

const at = (utc: string): number => jdUtcToTt(parseUtc(utc) ?? Number.NaN);
const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
const au = (v: Vec3): number => Math.hypot(v.x, v.y, v.z) / AU_KM;

describe('Earth', () => {
  it('reaches perihelion, 0.98329 AU, in early January', () => {
    // 2024 January 3, 01:00 UTC.
    expect(au(planetPosition('earth', at('2024-01-03 01:00'), vec()))).toBeCloseTo(0.98329, 4);
  });

  it('reaches aphelion, 1.01671 AU, in early July', () => {
    // 2024 July 5, 05:00 UTC.
    expect(au(planetPosition('earth', at('2024-07-05 05:00'), vec()))).toBeCloseTo(1.01671, 4);
  });

  it('stands opposite the equinox of date at the March equinox', () => {
    // 2024 March 20, 03:06 UTC: the apparent Sun crosses longitude 0 of date,
    // so Earth stands at 180. In J2000 terms that point has precessed back by
    // 24.21 years at 50.29" a year (0.3383 degrees), and the geometric Sun runs
    // 20.5" of aberration ahead of the apparent one: 179.667 degrees.
    const p = planetPosition('earth', at('2024-03-20 03:06'), vec());
    expect(Math.atan2(p.y, p.x) * RAD).toBeCloseTo(180 - 0.3383 + 0.0057, 2);
  });

  it('stays within a few thousand km of the ecliptic plane', () => {
    // Only the Moon's pull takes Earth off the plane its barycentre defines.
    for (let d = 0; d < 365; d += 5) {
      const p = planetPosition('earth', at('2024-01-01 00:00') + d, vec());
      expect(Math.abs(p.z)).toBeLessThan(10_000);
    }
  });
});

describe('Mars', () => {
  it('came within 55.76 million km of Earth on 2003 August 27', () => {
    // The closest approach in some 60,000 years, at 9:51 UTC.
    const jd = at('2003-08-27 09:51');
    const mars = planetPosition('mars', jd, vec());
    const earth = planetPosition('earth', jd, vec());
    const km = Math.hypot(mars.x - earth.x, mars.y - earth.y, mars.z - earth.z);
    expect(km / 1e6).toBeCloseTo(55.76, 0);
  });
});
