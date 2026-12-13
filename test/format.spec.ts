/** The number formatting the info panel, the browser and the page title share. */

import { describe, expect, it } from 'vitest';
import { AU_KM } from '../src/core/constants.ts';
import { fmt, formatDistance, formatMass, formatScientific } from '../src/ui/panels/format.ts';

describe('fmt', () => {
  it('groups thousands and fixes the decimals', () => {
    expect(fmt(26_788.4)).toBe('26,788');
    expect(fmt(6378.14, 1)).toBe('6,378.1');
  });

  it('never writes a negative zero', () => {
    // Earth's J2000 inclination to the ecliptic, in degrees.
    expect(fmt(-0.0000153, 3)).toBe('0.000');
    expect(fmt(-0.4)).toBe('0');
    expect(fmt(-0, 2)).toBe('0.00');
  });

  it('keeps the sign of anything that does not round to zero', () => {
    expect(fmt(-0.0006, 3)).toBe('-0.001');
    expect(fmt(-12.5, 1)).toBe('-12.5');
  });
});

describe('formatScientific', () => {
  it('keeps the mantissa in [1, 10)', () => {
    expect(formatScientific(5.6834e26)).toBe('5.683 × 10²⁶');
    expect(formatScientific(5.972e24)).toBe('5.972 × 10²⁴');
  });

  it('carries a mantissa that rounds up to 10', () => {
    expect(formatScientific(9.9996e20)).toBe('1.000 × 10²¹');
  });

  it('writes negative exponents and values with a true minus sign', () => {
    expect(formatScientific(3.0035e-6)).toBe('3.004 × 10⁻⁶');
    expect(formatScientific(-2.5e3, 1)).toBe('−2.5 × 10³');
  });

  it('leaves zero alone', () => {
    expect(formatScientific(0)).toBe('0.000');
  });
});

describe('formatMass', () => {
  it('writes Saturn in scientific notation, not as hundreds of 10²⁴', () => {
    expect(formatMass(5.6834e26)).toBe('5.683 × 10²⁶ kg');
  });

  it('handles the small moons the old fixed steps left to toExponential', () => {
    expect(formatMass(1.5e15)).toBe('1.500 × 10¹⁵ kg');
  });
});

describe('formatDistance', () => {
  it('switches unit with magnitude', () => {
    expect(formatDistance(0.25)).toBe('250 m');
    expect(formatDistance(6378.14)).toBe('6,378.1 km');
    expect(formatDistance(384_400)).toBe('384,400 km');
    expect(formatDistance(AU_KM)).toBe('1.0000 AU');
    expect(formatDistance(30 * AU_KM)).toBe('30.000 AU');
  });

  it('gives millions of km between a million and 0.05 AU', () => {
    // Sun-Earth L1; this used to read "1,468 thousand km".
    expect(formatDistance(1_468_000)).toBe('1.468 million km');
    // The branch boundary, which used to read "1,000 thousand km".
    expect(formatDistance(1_000_000)).toBe('1.000 million km');
  });
});
