/**
 * Reference frames and body orientation.
 *
 * Aphelion's canonical frame is **ecliptic J2000** (x toward the J2000 vernal
 * equinox, z toward the ecliptic north pole). Source data arrives in three
 * different frames, so everything funnels through here:
 *
 *   - ecliptic   — already canonical (JPL planetary elements, outer irregulars)
 *   - equatorial — the *parent planet's* equator, not the ICRF equator. JPL
 *                  leaves the pole columns blank on these rows, so the caller
 *                  must supply the parent's pole (see system.ts).
 *   - Laplace    — a body-specific plane given by its pole RA/Dec (inner moons,
 *                  where the parent's oblateness dominates the precession)
 *
 * IAU body orientation lives here too, since it is the same pole-plus-meridian
 * construction as the Laplace basis.
 */

import type { Vec3 } from './kepler.ts';
import { DEG, OBLIQUITY_J2000 } from '../core/constants.ts';

const COS_EPS = Math.cos(OBLIQUITY_J2000);
const SIN_EPS = Math.sin(OBLIQUITY_J2000);

/** An orthonormal basis expressed in ecliptic J2000 coordinates. */
export interface Basis {
  x: Vec3;
  y: Vec3;
  z: Vec3;
}

export type FrameKind = 'ecliptic' | 'equatorial' | 'laplace';

// ---------------------------------------------------------------------------
// Equatorial <-> ecliptic
// ---------------------------------------------------------------------------

/** Rotate an ICRF/equatorial J2000 vector into ecliptic J2000, in place. */
export function equatorialToEcliptic(v: Vec3): Vec3 {
  const y = v.y * COS_EPS + v.z * SIN_EPS;
  const z = -v.y * SIN_EPS + v.z * COS_EPS;
  v.y = y;
  v.z = z;
  return v;
}

/** Rotate an ecliptic J2000 vector into ICRF/equatorial J2000, in place. */
export function eclipticToEquatorial(v: Vec3): Vec3 {
  const y = v.y * COS_EPS - v.z * SIN_EPS;
  const z = v.y * SIN_EPS + v.z * COS_EPS;
  v.y = y;
  v.z = z;
  return v;
}

/** Unit vector for an equatorial right ascension / declination pair (radians). */
export function raDecToVector(ra: number, dec: number): Vec3 {
  const cd = Math.cos(dec);
  return { x: cd * Math.cos(ra), y: cd * Math.sin(ra), z: Math.sin(dec) };
}

// ---------------------------------------------------------------------------
// Vector helpers (tiny, allocation-light)
// ---------------------------------------------------------------------------

export function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  v.x /= len;
  v.y /= len;
  v.z /= len;
  return v;
}

export function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

/** A fresh identity basis, for a body that rewrites its own every frame. */
export function newBasis(): Basis {
  return { x: { x: 1, y: 0, z: 0 }, y: { x: 0, y: 1, z: 0 }, z: { x: 0, y: 0, z: 1 } };
}

function setVec(v: Vec3, x: number, y: number, z: number): Vec3 {
  v.x = x;
  v.y = y;
  v.z = z;
  return v;
}

export const IDENTITY_BASIS: Basis = {
  x: { x: 1, y: 0, z: 0 },
  y: { x: 0, y: 1, z: 0 },
  z: { x: 0, y: 0, z: 1 },
};

/**
 * Build an orthonormal basis in ecliptic J2000 from a pole given in equatorial
 * RA/Dec (degrees).
 *
 * The in-plane x-axis points along the ascending node of the plane on the ICRF
 * equator — i.e. toward RA + 90 degrees — which is the convention JPL's
 * satellite element tables use for their Laplace-plane angles.
 */
export function basisFromPole(poleRaDeg: number, poleDecDeg: number): Basis {
  const ra = poleRaDeg * DEG;
  const dec = poleDecDeg * DEG;

  const z = raDecToVector(ra, dec);
  // Ascending node of the plane on the equator: zhat x pole, normalised.
  const x: Vec3 = { x: -Math.sin(ra), y: Math.cos(ra), z: 0 };
  const y = cross(z, x);

  equatorialToEcliptic(z);
  equatorialToEcliptic(x);
  equatorialToEcliptic(y);

  return { x: normalize(x), y: normalize(y), z: normalize(z) };
}

/**
 * Resolve the basis for a satellite's reference plane.
 * `pole` is required for the Laplace frame and ignored otherwise.
 */
export function basisForFrame(
  kind: FrameKind,
  poleRaDeg: number | null,
  poleDecDeg: number | null,
): Basis {
  switch (kind) {
    case 'ecliptic':
      return IDENTITY_BASIS;
    case 'equatorial':
      // The ICRF equator, expressed in ecliptic coordinates.
      return basisFromPole(0, 90);
    case 'laplace':
      if (poleRaDeg === null || poleDecDeg === null) {
        return IDENTITY_BASIS;
      }
      return basisFromPole(poleRaDeg, poleDecDeg);
  }
}

/** Transform in-plane coordinates by a basis, writing ecliptic J2000 into out. */
export function applyBasis(basis: Basis, x: number, y: number, z: number, out: Vec3): Vec3 {
  out.x = basis.x.x * x + basis.y.x * y + basis.z.x * z;
  out.y = basis.x.y * x + basis.y.y * y + basis.z.y * z;
  out.z = basis.x.z * x + basis.y.z * y + basis.z.z * z;
  return out;
}

// ---------------------------------------------------------------------------
// IAU body orientation
// ---------------------------------------------------------------------------

/**
 * IAU rotation model: right ascension and declination of the north pole plus a
 * prime meridian angle W that advances linearly. Pole drift rates are per
 * Julian century; W in degrees per day.
 *
 * A negative `wDot` is a retrograde rotator (Venus, Uranus, Pluto).
 */
export interface SpinModel {
  poleRa: number;
  poleRaDot?: number;
  poleDec: number;
  poleDecDot?: number;
  w0: number;
  wDot: number;
}

/**
 * Orientation of a body's fixed frame at a given time, in ecliptic J2000.
 *
 * Returned as a basis whose z-axis is the rotation pole and whose x-axis points
 * at the prime meridian, so a mesh can be oriented by loading it straight into
 * a rotation matrix.
 */
export function spinBasis(
  spin: SpinModel,
  daysSinceJ2000: number,
  centuries: number,
  out: Basis = newBasis(),
): Basis {
  const ra = (spin.poleRa + (spin.poleRaDot ?? 0) * centuries) * DEG;
  const dec = (spin.poleDec + (spin.poleDecDot ?? 0) * centuries) * DEG;
  const w = (spin.w0 + spin.wDot * daysSinceJ2000) * DEG;

  // Pole, and the node of the body equator on the ICRF equator, as scalars:
  // this runs for every body every frame and writes into `out`.
  const cd = Math.cos(dec);
  const px = cd * Math.cos(ra);
  const py = cd * Math.sin(ra);
  const pz = Math.sin(dec);
  const nx = -Math.sin(ra);
  const ny = Math.cos(ra);
  // perp = pole x node, completing the right-handed set (node.z is 0).
  const qx = -pz * ny;
  const qy = pz * nx;
  const qz = px * ny - py * nx;

  // Prime meridian, measured eastward from the node.
  const cw = Math.cos(w);
  const sw = Math.sin(w);
  const x = setVec(out.x, nx * cw + qx * sw, ny * cw + qy * sw, qz * sw);
  const pole = setVec(out.z, px, py, pz);
  setVec(
    out.y,
    pole.y * x.z - pole.z * x.y,
    pole.z * x.x - pole.x * x.z,
    pole.x * x.y - pole.y * x.x,
  );

  normalize(equatorialToEcliptic(out.x));
  normalize(equatorialToEcliptic(out.y));
  normalize(equatorialToEcliptic(out.z));
  return out;
}

/**
 * The pole that JPL's *equatorial* satellite elements are referred to: the
 * parent's rotational angular momentum, which is **not** always its IAU north
 * pole.
 *
 * For every prograde rotator the two coincide and this is a no-op. Uranus is the
 * exception that matters, and it is not a rounding error: the IAU north pole is
 * the one north of the invariant plane (RA 257.311, Dec -15.175, which is 7.7
 * degrees *north* of the ecliptic), while Uranus spins retrograde about it. Its
 * regular satellites revolve in the same sense as the planet spins, so their
 * orbital angular momentum points at the *other* end of the axis, and JPL's
 * inclinations of 0.0-0.1 degrees are quoted in that frame rather than about the
 * IAU pole.
 *
 * Measured rather than reasoned: with the IAU pole, Aphelion put the six inner
 * Uranian moons up to 1,092,551 km from their Horizons positions and every orbit
 * normal exactly antiparallel to JPL's (r x v cosine -1.0000). With the antipode
 * the worst residual is 7,655 km, which is ordinary mean-element error. Pluto is
 * the control: it rotates prograde about its IAU pole, keeps it, and Charon lands
 * 31 km from Horizons. `pnpm validate` pins both.
 */
export function basisForPlanetEquator(spin: SpinModel): Basis {
  return spin.wDot < 0
    ? basisFromPole(spin.poleRa + 180, -spin.poleDec)
    : basisFromPole(spin.poleRa, spin.poleDec);
}

/**
 * Orientation for a tidally locked satellite.
 *
 * Rather than carrying per-moon meridian constants we derive the frame from the
 * geometry itself: the sub-parent point defines the prime meridian and the orbit
 * normal defines the pole. That is what tidal locking *means*, and it stays
 * correct for all ~450 satellites without any extra data.
 *
 * `parentPole` is the parent's IAU north pole in ecliptic coordinates, used only
 * for its *sign* — see below.
 */
export function tidallyLockedBasis(
  toParent: Vec3,
  orbitalVelocity: Vec3,
  parentPole: Vec3 | null = null,
  out: Basis = newBasis(),
): Basis {
  // x-axis: toward the parent. `toParent` is the satellite's position relative
  // to its planet, so it points parent-to-body and negating it aims the prime
  // meridian at the planet. That is the IAU convention for a locked satellite —
  // the Moon's zero meridian faces Earth, Phobos's faces Mars — and it is not a
  // free choice: every real satellite map and shape model is drawn in it, so the
  // opposite convention renders all 459 moons half a turn out. `pnpm validate`
  // pins it by checking the sub-parent point lands at 0N 0E.
  const x = normalize(setVec(out.x, -toParent.x, -toParent.y, -toParent.z));
  // Pole: orbit normal = r x v — but only up to sign. The orbit normal is the
  // *angular momentum*, and for a retrograde satellite that is the south pole,
  // not the north. Rendering a map on such a body without the flip puts its
  // north at the bottom and mirrors every longitude, which is invisible on a
  // procedural surface and glaring on a real one: it put Triton's south polar
  // cap on its north pole. The IAU fixes a satellite's north as the end lying on
  // the same side as its primary's north pole, so that is the test.
  // Flips Triton, Phoebe and the six inner Uranian moons; leaves every prograde
  // satellite — including the Moon, whose orbit normal is 21 degrees off Earth's
  // pole but on the same side — exactly as it was.
  const r = toParent;
  const v = orbitalVelocity;
  const z = normalize(
    setVec(out.z, r.y * v.z - r.z * v.y, r.z * v.x - r.x * v.z, r.x * v.y - r.y * v.x),
  );
  if (parentPole && dot(z, parentPole) < 0) {
    setVec(z, -z.x, -z.y, -z.z);
  }
  // y = z x x
  normalize(setVec(out.y, z.y * x.z - z.z * x.y, z.z * x.x - z.x * x.z, z.x * x.y - z.y * x.x));
  return out;
}
