/**
 * Which bodies a shaded body is handed as eclipse occluders.
 *
 * The shaders test every occupied slot at every pixel (and the atmosphere at
 * every step of its march), so a slot is only filled while its occupant can
 * actually shadow the body. These pin down both halves of that bargain: a real
 * eclipse is never culled, from first to last contact, and a body that cannot
 * cast a shadow right now gets no slot.
 */

import { describe, expect, it } from 'vitest';
import { parseUtc } from '../src/astro/calendar.ts';
import { jdUtcToTt } from '../src/astro/timescales.ts';
import { eclipseCandidates } from '../src/render/scene/occluders.ts';
import { body, JD_TT, settledAt, system } from './system-fixture.ts';

const scale = settledAt('true');

const at = (utc: string): void => {
  system.update(jdUtcToTt(parseUtc(utc) ?? Number.NaN), scale);
};

const occluderKeys = (key: string): string[] =>
  eclipseCandidates(body(key), 4).map((c) => c.body.key);

describe('the total solar eclipse of 2024-04-08', () => {
  it('hands Earth the Moon at greatest eclipse, and nothing else', () => {
    system.update(JD_TT, scale);
    // Jupiter, Saturn and Mercury are Earth's siblings under the Sun and used
    // to take the other three slots, though none of them can ever cover it.
    expect(occluderKeys('earth')).toEqual(['moon:Moon']);
  });

  it('keeps the Moon from first to last penumbral contact', () => {
    // P1 15:42 and P4 20:52 UTC (NASA). Checked just inside both ends, where
    // the penumbra only grazes the limb and a tight cull would drop it.
    for (const utc of ['2024-04-08 15:45:00', '2024-04-08 20:49:00']) {
      at(utc);
      expect(occluderKeys('earth'), utc).toEqual(['moon:Moon']);
    }
  });

  it('drops the Moon once the eclipse is over', () => {
    for (const utc of ['2024-04-08 23:00:00', '2024-04-15 18:17:16']) {
      at(utc);
      expect(occluderKeys('earth'), utc).toEqual([]);
    }
  });

  it('does not let the Moon shadow itself through Earth', () => {
    // At new moon Earth is behind the Moon, as seen from the Sun.
    system.update(JD_TT, scale);
    expect(occluderKeys('moon:Moon')).toEqual([]);
  });
});

describe('the total lunar eclipse of 2025-03-14', () => {
  it('hands the Moon Earth at greatest eclipse', () => {
    at('2025-03-14 06:58:43');
    expect(occluderKeys('moon:Moon')).toContain('earth');
  });

  it('drops Earth a week later', () => {
    at('2025-03-21 06:58:43');
    expect(occluderKeys('moon:Moon')).not.toContain('earth');
  });
});

describe('ranking', () => {
  it('never hands out more slots than asked for', () => {
    system.update(JD_TT, scale);
    for (const b of system.bodies) {
      expect(eclipseCandidates(b, 4).length, b.key).toBeLessThanOrEqual(4);
    }
  });

  it('gives the body-centred offset of each occluder in kilometres', () => {
    system.update(JD_TT, scale);
    const earth = body('earth');
    const moon = body('moon:Moon');
    const [first] = eclipseCandidates(earth, 4);
    expect(first?.dx).toBeCloseTo(moon.helioKm.x - earth.helioKm.x, 3);
    expect(first?.dy).toBeCloseTo(moon.helioKm.y - earth.helioKm.y, 3);
    expect(first?.dz).toBeCloseTo(moon.helioKm.z - earth.helioKm.z, 3);
  });
});
