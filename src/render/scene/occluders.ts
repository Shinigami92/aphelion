/**
 * Which bodies can eclipse a body right now: the occluder slots of its shaders.
 *
 * Pure geometry on the solved body tree, in heliocentric kilometres, so it is
 * testable without a WebGL context.
 */

import type { SimBody } from '../../core/system.ts';
import { SUN_RADIUS_KM } from '../../core/constants.ts';

/**
 * How far from a body's centre anything it shades can lie, in radii. Titan's
 * haze shell reaches furthest, 1.23 radii (five 120 km scale heights over
 * 2,575 km); the rest is margin.
 */
const SHADED_REACH = 1.5;

/** Moons too small to dim the Sun by a visible amount from anywhere. */
const MIN_OCCLUDER_RADIUS_KM = 40;

export interface EclipseCandidate {
  readonly body: SimBody;
  /** Offset from the shaded body's centre to the occluder's, km. */
  readonly dx: number;
  readonly dy: number;
  readonly dz: number;
}

/**
 * Whether `occluder` can put any point within SHADED_REACH of `body` in its
 * shadow right now.
 *
 * Seen from the body's centre, the occluder and the Sun are `sep` apart. From
 * anywhere else within `reach`, either direction shifts by at most its
 * parallax, the Sun looks no bigger than from `dSun - reach` and the occluder
 * no bigger than from `dOcc - reach`. So if `sep` exceeds both discs plus both
 * parallaxes, no point of the body or its air sees the discs touch.
 *
 * The bound is loose by design (about 2 degrees for the Moon over Earth), since
 * dropping a real eclipse is visible and keeping a near miss is not.
 */
export function canEclipse(body: SimBody, occluder: SimBody): boolean {
  const reach = body.radiusKm * SHADED_REACH;
  const ox = occluder.helioKm.x - body.helioKm.x;
  const oy = occluder.helioKm.y - body.helioKm.y;
  const oz = occluder.helioKm.z - body.helioKm.z;
  const dOcc = Math.hypot(ox, oy, oz);
  if (dOcc <= reach + occluder.radiusKm) {
    // Close enough to sit inside the reach, where no angle bounds it.
    return true;
  }
  const sx = -body.helioKm.x;
  const sy = -body.helioKm.y;
  const sz = -body.helioKm.z;
  const dSun = Math.hypot(sx, sy, sz);
  if (dOcc >= dSun) {
    return false;
  }
  // atan2 of |O x S| and O . S rather than acos: near conjunction, which is
  // the only place the answer matters, acos has no precision left.
  const cross = Math.hypot(oy * sz - oz * sy, oz * sx - ox * sz, ox * sy - oy * sx);
  const sep = Math.atan2(cross, ox * sx + oy * sy + oz * sz);
  const sunDisc = Math.asin(Math.min(1, SUN_RADIUS_KM / (dSun - reach)));
  const occluderDisc = Math.asin(occluder.radiusKm / (dOcc - reach));
  const parallax = Math.asin(reach / dOcc) + Math.asin(Math.min(1, reach / dSun));
  return sep < sunDisc + occluderDisc + parallax;
}

/**
 * The bodies that could ever eclipse `body`, which the tree fixes once built.
 * Kept per body, because rebuilding it every frame walked all 291 of a Saturn
 * moon's siblings to find the dozen big enough to matter.
 */
const pools = new WeakMap<SimBody, ReadonlyArray<SimBody>>();

function occluderPool(body: SimBody): ReadonlyArray<SimBody> {
  let pool = pools.get(body);
  if (pool === undefined) {
    const list: SimBody[] = [];
    if (body.parent && body.parent.type !== 'star') {
      list.push(body.parent);
    }
    for (const sibling of body.parent?.children ?? []) {
      if (sibling !== body && sibling.radiusKm > MIN_OCCLUDER_RADIUS_KM) {
        list.push(sibling);
      }
    }
    for (const child of body.children) {
      if (child.radiusKm > MIN_OCCLUDER_RADIUS_KM) {
        list.push(child);
      }
    }
    pool = list;
    pools.set(body, pool);
  }
  return pool;
}

/**
 * The occluders to hand `body`'s shaders, largest-looking first, at most
 * `limit` of them.
 *
 * Candidates are the parent (unless it is the Sun), siblings and children
 * above MIN_OCCLUDER_RADIUS_KM, and only those that can eclipse it now. Most of
 * the time that leaves none, and an empty slot is one the shader skips at
 * once, which is what makes it affordable to test eclipses at every step of an
 * atmosphere's march. It also keeps a planet's slots for its own moons: the
 * other planets are its siblings under the Sun, and used to take three of
 * Earth's four slots without ever being able to cover it.
 */
export function eclipseCandidates(body: SimBody, limit: number): EclipseCandidate[] {
  const found: Array<EclipseCandidate & { angular: number }> = [];
  for (const c of occluderPool(body)) {
    if (!canEclipse(body, c)) {
      continue;
    }
    const dx = c.helioKm.x - body.helioKm.x;
    const dy = c.helioKm.y - body.helioKm.y;
    const dz = c.helioKm.z - body.helioKm.z;
    found.push({ body: c, dx, dy, dz, angular: c.radiusKm / Math.max(Math.hypot(dx, dy, dz), 1) });
  }
  if (found.length === 0) {
    return [];
  }
  // Rank by angular radius as seen from this body: the biggest are the only
  // ones that can meaningfully cover the solar disc.
  return found
    .toSorted((a, b) => b.angular - a.angular)
    .slice(0, limit)
    .map(({ body: c, dx, dy, dz }) => ({ body: c, dx, dy, dz }));
}
