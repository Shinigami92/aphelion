/** How satellites are named and numbered in the body tree. */

import { describe, expect, it } from 'vitest';
import { romanFor, satelliteName, toRoman } from '../src/core/system/catalogue.ts';
import { body, system } from './system-fixture.ts';

describe('toRoman', () => {
  it('writes the subtractive forms', () => {
    expect([1, 4, 9, 14, 40, 49, 72, 90, 99].map(toRoman)).toEqual([
      'I',
      'IV',
      'IX',
      'XIV',
      'XL',
      'XLIX',
      'LXXII',
      'XC',
      'XCIX',
    ]);
  });
});

describe('romanFor', () => {
  it('numbers a moon from its NAIF code', () => {
    expect(romanFor(301)).toBe('I');
    expect(romanFor(501)).toBe('I');
    expect(romanFor(572)).toBe('LXXII');
  });

  it('gives a provisional moon no number', () => {
    // 55501 is S/2003 J 2, which used to be called "Jupiter I".
    expect(romanFor(55501)).toBeNull();
    expect(romanFor(65067)).toBeNull();
  });
});

describe('satelliteName', () => {
  it("writes JPL's provisional designations the IAU way", () => {
    expect(satelliteName('S2003_J_2')).toBe('S/2003 J 2');
    expect(satelliteName('S2023_U1')).toBe('S/2023 U 1');
  });

  it('leaves real names alone', () => {
    expect(satelliteName('Ganymede')).toBe('Ganymede');
    expect(satelliteName('S_Not_A_Designation')).toBe('S_Not_A_Designation');
  });
});

describe('the built tree', () => {
  const moons = system.ofType('moon');

  it('shows no raw JPL designation', () => {
    for (const moon of moons) {
      expect(moon.name, moon.key).not.toContain('_');
    }
  });

  it('keeps the raw name in the key, so old links still resolve', () => {
    expect(body('moon:S2003_J_2').name).toBe('S/2003 J 2');
  });

  it('gives no two moons of one planet the same number', () => {
    const numbered = moons
      .map((m) => m.subtitle)
      .filter((subtitle) => !subtitle.includes('unnumbered'));
    const repeated = numbered.filter((subtitle, i) => numbered.indexOf(subtitle) !== i);
    expect(repeated).toEqual([]);
  });

  it('says so when a moon has no number', () => {
    expect(body('moon:S2003_J_2').subtitle).toBe('Jupiter — unnumbered moon');
    expect(body('moon:Ganymede').subtitle).toBe('Jupiter III — moon');
  });
});
