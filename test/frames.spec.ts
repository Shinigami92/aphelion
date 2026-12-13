/**
 * Reference-frame conversions. A sign slip in the obliquity rotation or a
 * swapped axis in a pole basis produces a sky that looks right and is
 * mirrored or tilted, so the checks pin known directions.
 */

import type { Vec3 } from '../src/astro/kepler.ts';
import { describe, expect, it } from 'vitest';
import {
  basisForFrame,
  basisFromPole,
  cross,
  dot,
  equatorialToEcliptic,
  raDecToVector,
} from '../src/astro/frames.ts';
import { DEG, OBLIQUITY_J2000 } from '../src/core/constants.ts';

const expectVec = (v: Vec3, x: number, y: number, z: number, digits = 12): void => {
  expect(v.x).toBeCloseTo(x, digits);
  expect(v.y).toBeCloseTo(y, digits);
  expect(v.z).toBeCloseTo(z, digits);
};

describe('equatorialToEcliptic', () => {
  it('leaves the March equinox, the shared x-axis, where it is', () => {
    expectVec(equatorialToEcliptic({ x: 1, y: 0, z: 0 }), 1, 0, 0);
  });

  it('sends the ecliptic pole, written in equatorial terms, to +z', () => {
    // The ecliptic north pole lies at RA 18h, Dec 90 - 23.44 degrees.
    const pole = raDecToVector(270 * DEG, 90 * DEG - OBLIQUITY_J2000);
    expectVec(equatorialToEcliptic(pole), 0, 0, 1);
  });

  it('tips the celestial pole by the obliquity, toward the solstice at 6h', () => {
    const p = equatorialToEcliptic({ x: 0, y: 0, z: 1 });
    expect(Math.acos(p.z)).toBeCloseTo(OBLIQUITY_J2000, 12);
    expect(p.y).toBeGreaterThan(0);
  });

  it('puts the June solstice point on the ecliptic at longitude 90 degrees', () => {
    // RA 6h, Dec +23.44 degrees.
    const solstice = raDecToVector(90 * DEG, OBLIQUITY_J2000);
    expectVec(equatorialToEcliptic(solstice), 0, 1, 0);
  });

  it('preserves length, as a rotation must', () => {
    const v = equatorialToEcliptic({ x: 0.3, y: -1.7, z: 2.2 });
    expect(Math.hypot(v.x, v.y, v.z)).toBeCloseTo(Math.hypot(0.3, -1.7, 2.2), 12);
  });
});

describe('raDecToVector', () => {
  it('maps RA 0, Dec 0 to +x and the north celestial pole to +z', () => {
    expectVec(raDecToVector(0, 0), 1, 0, 0);
    expectVec(raDecToVector(1.234, 90 * DEG), 0, 0, 1);
  });

  it('turns eastward with right ascension', () => {
    expectVec(raDecToVector(90 * DEG, 0), 0, 1, 0);
  });
});

describe('basisFromPole', () => {
  it('builds a right-handed orthonormal basis', () => {
    // Saturn's pole (IAU): RA 40.589, Dec 83.537 degrees.
    const b = basisFromPole(40.589, 83.537);
    for (const axis of [b.x, b.y, b.z]) {
      expect(Math.hypot(axis.x, axis.y, axis.z)).toBeCloseTo(1, 12);
    }
    expect(dot(b.x, b.y)).toBeCloseTo(0, 12);
    expect(dot(b.y, b.z)).toBeCloseTo(0, 12);
    const z = cross(b.x, b.y);
    expectVec(z, b.z.x, b.z.y, b.z.z);
  });

  it('points z at the pole and x along its ascending node on the equator', () => {
    const b = basisFromPole(40.589, 83.537);
    const pole = equatorialToEcliptic(raDecToVector(40.589 * DEG, 83.537 * DEG));
    expectVec(b.z, pole.x, pole.y, pole.z);
    // The node lies on the equator, 90 degrees of right ascension past the pole.
    const node = equatorialToEcliptic(raDecToVector(130.589 * DEG, 0));
    expectVec(b.x, node.x, node.y, node.z);
  });

  it('gives Saturn its 26.7 degree tilt to its orbit, near enough', () => {
    // Saturn's orbit is tilted 2.5 degrees to the ecliptic, so the pole sits
    // between 24 and 29 degrees from the ecliptic pole.
    const tilt = Math.acos(basisFromPole(40.589, 83.537).z.z) / DEG;
    expect(tilt).toBeGreaterThan(24);
    expect(tilt).toBeLessThan(29);
  });
});

describe('basisForFrame', () => {
  it('uses the ecliptic as is, and the equator as a pole at Dec 90', () => {
    expectVec(basisForFrame('ecliptic', null, null).z, 0, 0, 1);
    const eq = basisForFrame('equatorial', null, null).z;
    expect(Math.acos(eq.z)).toBeCloseTo(OBLIQUITY_J2000, 12);
  });

  it('falls back to the ecliptic when a Laplace plane has no pole', () => {
    expectVec(basisForFrame('laplace', null, 50).z, 0, 0, 1);
  });
});
