/**
 * The ring shaders remap radii with their own copy of the satellite law. The
 * GLSL is run here, translated line for line, against `ScaleModel`, so the
 * two cannot drift apart: a ring out of step with its moons puts Pan in the
 * middle of the B ring.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SCENE_UNIT_KM } from '../src/core/constants.ts';
import { ScaleModel } from '../src/core/scale.ts';
import { settledAt } from './system-fixture.ts';

type RingFn = (value: number) => number;

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

const isRingFn = (value: unknown): value is RingFn => typeof value === 'function';

/**
 * Turn one GLSL function into JavaScript: declarations to `let`, builtins to
 * `Math`. Enough for the straight-line arithmetic these chunks hold, and it
 * throws rather than guesses if a chunk ever grows something it cannot read.
 */
function compileGlsl(file: string, name: string, uniforms: Record<string, number>): RingFn {
  const source = readFileSync(
    new URL(`../src/render/shaders/chunks/${file}`, import.meta.url),
    'utf8',
  )
    .replaceAll(/\/\*[\s\S]*?\*\//gu, '')
    .replaceAll(/\/\/.*$/gmu, '');
  const match = new RegExp(`float ${name}\\(float (\\w+)\\) \\{([\\s\\S]*?)\\n\\}`, 'u').exec(
    source,
  );
  if (!match) {
    throw new Error(`no ${name} in ${file}`);
  }
  const [, arg, body] = match;
  const js = (body ?? '').replaceAll(/\bfloat\b/gu, 'let');
  const names = Object.keys(uniforms);
  // oxlint-disable-next-line no-implied-eval -- runs the shader's own source, so the test cannot hold a copy that drifts from it
  const run = new Function('pow', 'max', 'mix', ...names, `return (${arg}) => {${js}};`);
  const fn: unknown = Reflect.apply(run, undefined, [
    Math.pow,
    Math.max,
    mix,
    ...names.map((n) => uniforms[n]),
  ]);
  if (!isRingFn(fn)) {
    throw new TypeError(`${name} did not compile to a function`);
  }
  return fn;
}

function uniformsFor(scale: ScaleModel, parentRadiusKm: number): Record<string, number> {
  return {
    uParentRadiusKm: parentRadiusKm,
    uBodyScale: scale.params.bodyScale,
    uSatExponent: scale.params.satelliteExponent,
    uSatKnee: scale.params.satelliteKnee,
    uScaleBlend: scale.blendAmount,
    uSceneUnitKm: SCENE_UNIT_KM,
  };
}

const SATURN_KM = 58_232;
const RADII_KM = [60_000, 74_658, 117_580, 133_589, 140_180, 185_520, 480_000];

describe('ringRadiusToUnits', () => {
  for (const mode of ['true', 'explore'] as const) {
    it(`matches ScaleModel.satelliteDistance at ${mode} scale`, () => {
      const scale = settledAt(mode);
      const toUnits = compileGlsl(
        'ring_to_units.glsl',
        'ringRadiusToUnits',
        uniformsFor(scale, SATURN_KM),
      );
      for (const km of RADII_KM) {
        expect(toUnits(km)).toBeCloseTo(scale.satelliteDistance(km, SATURN_KM), 9);
      }
    });
  }
});

describe('ringUnitsToKm', () => {
  for (const mode of ['true', 'explore'] as const) {
    it(`undoes the remap exactly at ${mode} scale`, () => {
      const scale = settledAt(mode);
      const toKm = compileGlsl('ring_to_km.glsl', 'ringUnitsToKm', uniformsFor(scale, SATURN_KM));
      for (const km of RADII_KM) {
        expect(toKm(scale.satelliteDistance(km, SATURN_KM))).toBeCloseTo(km, 6);
      }
    });
  }
});
