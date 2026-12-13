/** Orbit polylines in scene units, for the renderer's orbit lines. */

import type { Vec3 } from '../../astro/kepler.ts';
import type { ScaleModel } from '../scale.ts';
import type { SimBody } from '../system.ts';
import { applyBasis } from '../../astro/frames.ts';
import { sampleOrbit } from '../../astro/kepler.ts';
import { length } from './body.ts';

/** Raw orbit samples, reused from call to call. */
let scratch = new Float64Array(0);

/**
 * Orbit polyline for a body, in scene units, already scale-remapped.
 *
 * Sampled in eccentric anomaly and then pushed through the scale transform
 * point by point, because the transform is radial and non-linear: in explore
 * mode a true ellipse is no longer an ellipse on screen.
 *
 * **Points are relative to the parent's scene position**, so callers must
 * place the resulting geometry at `body.parent.scene`. For heliocentric bodies
 * that is the origin and the two are identical; for satellites it is what
 * keeps the vertices small enough to survive float32 (see the note inside).
 */
export function orbitPolyline(
  body: SimBody,
  ctx: { sun: SimBody; jdTT: number },
  scale: ScaleModel,
  segments: number,
  into?: Float32Array,
): Float32Array | null {
  if (!body.elements || !body.parent) {
    return null;
  }

  // Both buffers are reused: while the scale blends, every orbit drawn is
  // resampled every frame, and fresh arrays came to megabytes a frame.
  if (scratch.length < segments * 3) {
    scratch = new Float64Array(segments * 3);
  }
  const raw = sampleOrbit(body.elements, segments, ctx.jdTT, scratch);
  const size = (segments + 1) * 3;
  const out = into?.length === size ? into : new Float32Array(size);
  const parent = body.parent;
  const isHelio = parent === ctx.sun;

  const p: Vec3 = { x: 0, y: 0, z: 0 };
  for (let s = 0; s < segments; s++) {
    applyBasis(body.basis, raw[s * 3], raw[s * 3 + 1], raw[s * 3 + 2], p);
    const r = length(p);
    let f: number;
    if (isHelio) {
      f = r > 0 ? scale.heliocentricDistance(r) / r : 0;
    } else {
      // Deliberately parent-RELATIVE. Adding the parent's absolute scene
      // position here and storing the sum in a Float32Array destroys the
      // orbit: at Pluto's 1.28 million scene units the float32 spacing is
      // 0.085 units, while Charon's orbit is only 40 units across, so the
      // curve gets quantised into a visible sawtooth — 159x worse than the
      // error from tessellating it with 512 segments. The renderer positions
      // the line at the parent instead, keeping the shift in float64 until
      // after the floating-origin transform.
      f = r > 0 ? scale.satelliteDistance(r, parent.radiusKm) / r : 0;
    }
    out[s * 3] = p.x * f;
    out[s * 3 + 1] = p.y * f;
    out[s * 3 + 2] = p.z * f;
  }
  // Close the loop.
  out[segments * 3] = out[0]!;
  out[segments * 3 + 1] = out[1]!;
  out[segments * 3 + 2] = out[2]!;
  return out;
}
