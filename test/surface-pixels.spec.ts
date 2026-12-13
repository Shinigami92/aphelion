/**
 * The procedural surface generator, which now runs in a worker. It has to stay
 * free of the DOM to run there, and deterministic, so a body looks the same
 * whether the worker or the page fallback painted it.
 */

import { describe, expect, it } from 'vitest';
import { surfacePixels } from '../src/render/procedural/surface-pixels.ts';

const OPTS = { color: 0x9a8f80, radiusKm: 210, surface: 'rocky', seed: 1234 } as const;

describe('procedural surface pixels', () => {
  it('runs without a DOM and returns opaque RGBA at twice-as-wide', () => {
    const { data, width, height } = surfacePixels(OPTS);
    expect(width).toBe(768);
    expect(height).toBe(384);
    expect(data).toHaveLength(width * height * 4);
    expect(data.filter((_, i) => i % 4 === 3).every((a) => a === 255)).toBe(true);
  });

  it('paints the same body the same way every time', () => {
    expect(surfacePixels(OPTS).data).toEqual(surfacePixels(OPTS).data);
  });
});
