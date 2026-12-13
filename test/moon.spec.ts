/**
 * The lunar theory, against the worked example in Meeus, "Astronomical
 * Algorithms" (2nd ed.), example 47.a: the Moon on 1992 April 12 at 0h TD.
 */

import { describe, expect, it } from 'vitest';
import { moonGeocentric, moonSpherical } from '../src/astro/moon.ts';
import { DAYS_PER_CENTURY, DEG, J2000, RAD } from '../src/core/constants.ts';

const JDE = 2448724.5;
const T = (JDE - J2000) / DAYS_PER_CENTURY;
/** General precession in longitude, arcseconds per century (IAU 2006). */
const PRECESSION_DEG_PER_CENTURY = 5029.0966 / 3600;

describe('moonSpherical, Meeus example 47.a', () => {
  const moon = moonSpherical(JDE);

  it('matches the geometric longitude, once moved to the equinox of date', () => {
    // Meeus gives 133.162655 degrees on the mean equinox of the date; the
    // module returns J2000, which is the same longitude less the precession.
    // It leaves the angle unreduced, since only its sine and cosine are used.
    const ofDate = moon.longitude * RAD + PRECESSION_DEG_PER_CENTURY * T;
    expect(((ofDate % 360) + 360) % 360).toBeCloseTo(133.162655, 5);
  });

  it('matches the latitude', () => {
    expect(moon.latitude * RAD).toBeCloseTo(-3.229126, 5);
  });

  it('matches the distance between the centres of Earth and Moon', () => {
    expect(moon.distance).toBeCloseTo(368_409.7, 0);
  });
});

describe('moonGeocentric', () => {
  it('is the spherical position written out in rectangular form', () => {
    const { longitude, latitude, distance } = moonSpherical(JDE);
    const p = moonGeocentric(JDE, { x: 0, y: 0, z: 0 });
    expect(Math.hypot(p.x, p.y, p.z)).toBeCloseTo(distance, 6);
    const reduced = longitude - 2 * Math.PI * Math.round(longitude / (2 * Math.PI));
    expect(Math.atan2(p.y, p.x)).toBeCloseTo(reduced, 12);
    expect(Math.asin(p.z / distance)).toBeCloseTo(latitude, 12);
  });

  it('keeps the Moon within its known range of distance across a year', () => {
    // Perigee and apogee wander between about 356,400 and 406,700 km.
    for (let d = 0; d < 366; d += 0.5) {
      const p = moonGeocentric(J2000 + d, { x: 0, y: 0, z: 0 });
      const r = Math.hypot(p.x, p.y, p.z);
      expect(r).toBeGreaterThan(356_000);
      expect(r).toBeLessThan(407_000);
    }
  });

  it('never strays more than about 5.3 degrees from the ecliptic', () => {
    for (let d = 0; d < 6800; d += 3) {
      expect(Math.abs(moonSpherical(J2000 + d).latitude)).toBeLessThan(5.35 * DEG);
    }
  });
});
