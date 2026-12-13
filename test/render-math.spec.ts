/**
 * The scene's CPU-side numbers: geometry, wrapping, ring scale, cloud flow and
 * the simulation step. Each is a place where a plausible slip renders as
 * something subtly wrong rather than as an error.
 */

import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ZONAL_SAMPLES } from '../src/render/materials/cloud.ts';
import { zonalFlow } from '../src/render/scene/clouds.ts';
import { createSphere, poleMatrix, smoothstep, wrapInto } from '../src/render/scene/geometry.ts';
import { ringKmPerUnit } from '../src/render/scene/ring-math.ts';
import { limitStep, SimClockFollower } from '../src/render/scene/sim-step.ts';
import { settledAt } from './system-fixture.ts';

describe('createSphere', () => {
  const geo = createSphere(32, 16);
  const pos = geo.getAttribute('position');
  const normal = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  // The column at u = 0.5, less its two pole vertices.
  const meridian = Array.from({ length: pos.count }, (_, i) => i).filter(
    (i) => Math.abs(uv.getX(i) - 0.5) < 1e-6 && Math.abs(pos.getZ(i)) < 0.99,
  );

  it('puts every vertex on the unit sphere, with its normal pointing out', () => {
    for (let i = 0; i < pos.count; i++) {
      expect(Math.hypot(pos.getX(i), pos.getY(i), pos.getZ(i))).toBeCloseTo(1, 6);
      expect(normal.getX(i)).toBe(pos.getX(i));
      expect(normal.getZ(i)).toBe(pos.getZ(i));
    }
  });

  it('maps the middle of the texture, u = 0.5, to the prime meridian at +x', () => {
    // Equirectangular maps start at 180 degrees west; without the half-turn
    // noon lands over the wrong hemisphere.
    expect(meridian.length).toBe(15);
    for (const i of meridian) {
      expect(pos.getX(i)).toBeGreaterThan(0);
      expect(pos.getY(i)).toBeCloseTo(0, 6);
    }
  });

  it('runs v from the north pole to the south', () => {
    expect(pos.getZ(0)).toBeCloseTo(1, 6);
    expect(uv.getY(0)).toBe(0);
    expect(pos.getZ(pos.count - 1)).toBeCloseTo(-1, 6);
  });

  it('closes the surface: two triangles per quad, none degenerate off the poles', () => {
    expect(geo.getIndex()?.count).toBeGreaterThan(32 * 14 * 6);
    expect(geo.getIndex()?.count).toBeLessThanOrEqual(32 * 16 * 6);
  });

  it('never drops below the minimum segment count', () => {
    expect(createSphere(1, 1).getAttribute('position').count).toBe(7 * 5);
  });
});

describe('wrapInto', () => {
  it('lands every component in [0, cell) a whole number of cells away', () => {
    const cell = 1000;
    const out = new Vector3();
    for (const p of [new Vector3(1.5e9, -2.25e9, 3), new Vector3(-0.5, 999.9, -1000)]) {
      wrapInto(out, p, cell);
      for (const axis of ['x', 'y', 'z'] as const) {
        expect(out[axis]).toBeGreaterThanOrEqual(0);
        expect(out[axis]).toBeLessThan(cell);
        const cells = (p[axis] - out[axis]) / cell;
        expect(cells).toBeCloseTo(Math.round(cells), 6);
      }
    }
  });
});

describe('poleMatrix', () => {
  it('turns +z onto the pole and stays a rotation, even at the poles', () => {
    for (const pole of [
      { x: 0.1, y: 0.4, z: 0.9 },
      { x: 0, y: 0, z: 1 },
      { x: 1, y: 0, z: 0 },
    ]) {
      const m = poleMatrix(pole, new Matrix4());
      const z = new Vector3(0, 0, 1).applyMatrix4(m);
      const n = new Vector3(pole.x, pole.y, pole.z).normalize();
      expect(z.distanceTo(n)).toBeLessThan(1e-12);
      expect(m.determinant()).toBeCloseTo(1, 12);
    }
  });
});

describe('smoothstep', () => {
  it('clamps outside the edges and eases between them like GLSL', () => {
    expect(smoothstep(0, 1, -2)).toBe(0);
    expect(smoothstep(0, 1, 3)).toBe(1);
    expect(smoothstep(2, 4, 3)).toBe(0.5);
    expect(smoothstep(0, 1, 0.25)).toBeCloseTo(0.15625, 12);
  });
});

describe('ringKmPerUnit', () => {
  it('inverts the satellite remap it shares with the moons', () => {
    for (const mode of ['true', 'explore'] as const) {
      const scale = settledAt(mode);
      const parent = 58_232;
      for (const km of [70_000, 136_775, 480_000]) {
        const units = scale.satelliteDistance(km, parent);
        expect(ringKmPerUnit(units, parent, scale) * units).toBeCloseTo(km, -1);
      }
    }
  });
});

/** The share of the sphere sample `i` stands for, as `zonalFlow` weighs it. */
const areaWeight = (i: number): number =>
  Math.max(Math.cos(((-90 + (180 * i) / (ZONAL_SAMPLES - 1)) * Math.PI) / 180), 0);

describe('zonalFlow', () => {
  const radius = 71_492;

  it('turns a uniform wind into a rigid rotation with no residual', () => {
    // The same 100 m/s at every latitude still shears, since the circles
    // shrink poleward, so only a wind that falls off as cos(lat) is rigid.
    const wind = Array.from({ length: ZONAL_SAMPLES }, (_, i) => {
      const lat = -90 + (180 * i) / (ZONAL_SAMPLES - 1);
      return 100 * Math.cos((lat * Math.PI) / 180);
    });
    const { meanDegPerDay, residualDegPerDay } = zonalFlow(wind, radius);
    // 100 m/s round Jupiter's equator: 8.64e6 m a day over 449,197 km.
    expect(meanDegPerDay).toBeCloseTo((100 * 86_400 * 360) / (2 * Math.PI * radius * 1000), 9);
    for (const r of residualDegPerDay.slice(1, -1)) {
      expect(r).toBeCloseTo(0, 9);
    }
  });

  it('hands the area-weighted mean to the mesh, so the residual averages out', () => {
    const wind = Array.from({ length: ZONAL_SAMPLES }, (_, i) => (i % 3) * 40 - 20);
    wind[0] = 0;
    wind[ZONAL_SAMPLES - 1] = 0;
    const { residualDegPerDay } = zonalFlow(wind, radius);
    const sum = residualDegPerDay.reduce((acc, r, i) => acc + r * areaWeight(i), 0);
    expect(sum).toBeCloseTo(0, 9);
  });

  it('gives a still atmosphere no motion at all', () => {
    const { meanDegPerDay, residualDegPerDay } = zonalFlow([], radius);
    expect(meanDegPerDay).toBe(0);
    expect(residualDegPerDay.every((r) => r === 0)).toBe(true);
  });
});

describe('SimClockFollower', () => {
  it('reports nothing on the first frame, then the days since the last', () => {
    const clock = new SimClockFollower();
    expect(clock.advance(2_460_000)).toBe(0);
    expect(clock.advance(2_460_000.25)).toBe(0.25);
    expect(clock.advance(2_459_999)).toBe(-1.25);
  });
});

describe('limitStep', () => {
  it('caps a step at the rate times the frame, in both directions', () => {
    expect(limitStep(10, 2, 0.5)).toBe(1);
    expect(limitStep(-10, 2, 0.5)).toBe(-1);
    expect(limitStep(0.3, 2, 0.5)).toBe(0.3);
  });

  it('still lets something through on a zero-length frame', () => {
    expect(limitStep(10, 2, 0)).toBeCloseTo(2e-4, 12);
  });
});
