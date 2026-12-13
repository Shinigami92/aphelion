/**
 * Procedural relief: the shape of a body without imagery, and its craters as
 * real bowls, as a height map the relief displacement draws and a normal map
 * the light reads.
 *
 * Heights are km relative to the reference sphere, laid out like the albedo
 * map (row 0 the north pole, column 0 at map longitude 0). They are shifted
 * so the highest point sits exactly on the sphere: the camera's closest
 * approach, the hit test and the eclipse code all treat that sphere as the
 * body's outer surface, and an inscribed shape keeps every one of them right.
 */

import type { Crater } from './craters.ts';
import type { SphereNoise } from './noise.ts';
import { craterGrid, craterShade, visitCrater } from './craters.ts';

const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** Polynomial smooth minimum, so a rim rises out of its bowl without a crease. */
const smin = (a: number, b: number, k: number): number => {
  const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k));
  return b + (a - b) * h - k * h * (1 - h);
};
const smax = (a: number, b: number, k: number): number => -smin(-a, -b, k);

/**
 * How irregular a body of this radius is, 0-1.
 *
 * Self-gravity pulls a body round somewhere between 200 and 300 km of radius
 * (Mimas, at 198, only just made it; Proteus, at 210, did not quite). Below a
 * few tens of km nothing holds a rock to any shape at all.
 */
export const irregularity = (radiusKm: number): number => smoothstep(250, 40, radiusKm);

/** Crater depth as a fraction of its radius, before ageing: 0.4 is d/D = 0.2. */
const SIMPLE_DEPTH = 0.4;
/** Angular radius at which craters turn complex: shallower, flat-floored, peaked. */
const COMPLEX_ANGULAR = 0.12;
/** How far a crater's relief reaches, in crater radii: the rim's outer foot. */
const RELIEF_REACH = 1.75;

/**
 * A crater's height at `t` crater radii from its centre, in units of its depth.
 *
 * A parabolic bowl, a raised rim falling away outside it, and for big craters
 * a flat floor and a central peak, joined with smooth minima so nothing has a
 * hard edge. The rim stands about a fifth of the depth, as measured.
 */
function craterProfile(t: number, complexity: number): number {
  const cavity = t * t - 1;
  const rimX = Math.min(t - 1.7, 0);
  const rim = 0.42 * rimX * rimX;
  const floored = smax(cavity, -1 + 0.45 * complexity, 0.25);
  const peak = 0.35 * complexity * Math.exp(-((t / 0.16) ** 2));
  return smin(floored, rim, 0.3) + peak;
}

/** Depth of a crater in km, from its angular radius and freshness. */
function craterDepthKm(cr: Crater, radiusKm: number, softness: number): number {
  const simple = cr.radius < COMPLEX_ANGULAR;
  const relative = simple
    ? SIMPLE_DEPTH * cr.radius
    : SIMPLE_DEPTH * COMPLEX_ANGULAR * (cr.radius / COMPLEX_ANGULAR) ** 0.3;
  return relative * radiusKm * cr.depth * softness;
}

/**
 * The lumps and hills, km, on a grid half the map's size.
 *
 * They are the smoothest part of the shape, a wavelength of five texels at
 * the finest, and two noise sums per texel were a quarter of a surface's cost.
 * A quarter as many texels, upsampled, are indistinguishable.
 */
function lumpHeights(
  noise: SphereNoise,
  width: number,
  height: number,
  lumps: number,
  hills: number,
): Float32Array {
  const g = new Float32Array(width * height);
  for (let j = 0; j < height; j++) {
    const lat = (0.5 - (j + 0.5) / height) * Math.PI;
    const cosLat = Math.cos(lat);
    const z = Math.sin(lat);
    for (let i = 0; i < width; i++) {
      const lon = ((i + 0.5) / width) * Math.PI * 2;
      const x = cosLat * Math.cos(lon);
      const y = cosLat * Math.sin(lon);
      const big = (noise.fbm(x * 1.2 + 31, y * 1.2 + 7, z * 1.2 + 13, 4) - 0.5) * 2;
      const small = (noise.fbm(x * 4 + 3, y * 4 + 17, z * 4 + 41, 4) - 0.5) * 2;
      g[j * width + i] = lumps * big + hills * small;
    }
  }
  return g;
}

/** Bilinear sample of a half-size grid at a full-size pixel; wraps east-west. */
function upsample(g: Float32Array, width: number, height: number, i: number, j: number): number {
  const fx = (i + 0.5) / 2 - 0.5;
  const fy = Math.max(0, Math.min(height - 1, (j + 0.5) / 2 - 0.5));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const xa = (x0 + width) % width;
  const xb = (x0 + 1) % width;
  const ya = y0 * width;
  const yb = Math.min(height - 1, y0 + 1) * width;
  const top = g[ya + xa] + (g[ya + xb] - g[ya + xa]) * tx;
  const bottom = g[yb + xa] + (g[yb + xb] - g[yb + xa]) * tx;
  return top + (bottom - top) * ty;
}

/** The body's overall form: a triaxial ellipsoid with lumps, km off the sphere. */
function shapeHeights(
  noise: SphereNoise,
  rng: () => number,
  width: number,
  height: number,
  radiusKm: number,
): Float32Array {
  const s = irregularity(radiusKm);
  // Long axis along x, shortest along the spin axis, which is the way a rock
  // settles into spinning. A tidally locked moon then points its long axis at
  // its planet, as Amalthea and Prometheus do.
  const b = 1 - s * (0.08 + 0.22 * rng());
  const c = Math.max(0.5, b - s * (0.04 + 0.16 * rng()));
  const lumps = radiusKm * (0.004 + 0.1 * s);
  const hills = radiusKm * (0.002 + 0.03 * s);

  const coarse = lumpHeights(noise, width >> 1, height >> 1, lumps, hills);
  const h = new Float32Array(width * height);
  for (let j = 0; j < height; j++) {
    const lat = (0.5 - (j + 0.5) / height) * Math.PI;
    const cosLat = Math.cos(lat);
    const z = Math.sin(lat);
    for (let i = 0; i < width; i++) {
      const lon = ((i + 0.5) / width) * Math.PI * 2;
      const x = cosLat * Math.cos(lon);
      const y = cosLat * Math.sin(lon);
      const ellipsoid = 1 / Math.sqrt(x * x + (y / b) ** 2 + (z / c) ** 2);
      h[j * width + i] =
        radiusKm * (ellipsoid - 1) + upsample(coarse, width >> 1, height >> 1, i, j);
    }
  }
  return h;
}

/** The albedo the craters mark as they are cut, and how bright fresh ejecta is. */
export interface CraterMarks {
  shade: Float32Array;
  ejecta: number;
}

/**
 * The full height map, km: the shape, then the craters in order of size so
 * the young small ones cut into the old big ones, then shifted so the highest
 * point is on the reference sphere.
 *
 * Each crater marks the albedo in the same pass that cuts its bowl. Visiting
 * a crater's pixels is nearly all of a surface's cost, and doing it twice,
 * once for each map, made a 1024-texel surface take over a second.
 */
export function reliefHeights(
  noise: SphereNoise,
  rng: () => number,
  craters: ReadonlyArray<Crater>,
  size: { width: number; height: number; radiusKm: number; softness: number },
  marks: CraterMarks,
): Float32Array {
  const { width, height, radiusKm, softness } = size;
  const { shade, ejecta } = marks;
  const h = shapeHeights(noise, rng, width, height, radiusKm);
  const grid = craterGrid(width, height);
  for (const cr of craters) {
    const depth = craterDepthKm(cr, radiusKm, softness);
    const complexity = smoothstep(COMPLEX_ANGULAR * 0.8, COMPLEX_ANGULAR * 2, cr.radius);
    visitCrater(grid, cr, RELIEF_REACH, (idx, t) => {
      h[idx] += depth * craterProfile(t, complexity);
      shade[idx] = craterShade(shade[idx], t, cr, ejecta);
    });
  }
  let top = -Infinity;
  for (const v of h) {
    top = Math.max(top, v);
  }
  for (let k = 0; k < h.length; k++) {
    h[k] -= top;
  }
  return h;
}

/** A height map in the relief maps' encoding: a 16-bit fraction across red and green. */
export interface EncodedRelief {
  data: Uint8Array;
  minKm: number;
  maxKm: number;
}

export function encodeRelief(h: Float32Array): EncodedRelief {
  let minKm = Infinity;
  let maxKm = -Infinity;
  for (const v of h) {
    minKm = Math.min(minKm, v);
    maxKm = Math.max(maxKm, v);
  }
  const span = Math.max(maxKm - minKm, 1e-9);
  const data = new Uint8Array(h.length * 4);
  for (let k = 0; k < h.length; k++) {
    const f = Math.round(((h[k] - minKm) / span) * 65535);
    data[k * 4] = f >> 8;
    data[k * 4 + 1] = f & 255;
    data[k * 4 + 3] = 255;
  }
  return { data, minKm, maxKm };
}

/**
 * Tangent-space normals from the heights: x east, y north, z out of the
 * sphere, the frame body.vert builds.
 *
 * The whole slope goes in here, the body's shape included, and the vertex
 * stage keeps the sphere's own normal for these bodies. The mesh is 192
 * segments round at best, two degrees apiece, which is wider than nearly
 * every crater, so normals differenced from the displaced mesh would light
 * the potato and leave the craters flat. The displacement still draws the
 * silhouette.
 */
export function normalMap(
  h: Float32Array,
  width: number,
  height: number,
  radiusKm: number,
): Uint8Array {
  const data = new Uint8Array(width * height * 4);
  const dyKm = (radiusKm * Math.PI) / height;
  // body.frag strengthens the map's slopes by 1.15; take that back out so the
  // light falls on the shape the displacement draws.
  const gain = 1 / 1.15;
  for (let j = 0; j < height; j++) {
    const lat = (0.5 - (j + 0.5) / height) * Math.PI;
    // Columns converge at the poles; the floor keeps the last rows finite.
    const dxKm = radiusKm * Math.max(Math.cos(lat), 0.05) * ((Math.PI * 2) / width);
    const north = Math.max(0, j - 1) * width;
    const south = Math.min(height - 1, j + 1) * width;
    const rows = (Math.min(height - 1, j + 1) - Math.max(0, j - 1)) * dyKm;
    for (let i = 0; i < width; i++) {
      const east = (i + 1) % width;
      const west = (i + width - 1) % width;
      const row = j * width;
      const dEast = (h[row + east] - h[row + west]) / (2 * dxKm);
      const dNorth = (h[north + i] - h[south + i]) / rows;
      const nx = -dEast * gain;
      const ny = -dNorth * gain;
      const len = Math.hypot(nx, ny, 1);
      const o = (row + i) * 4;
      data[o] = Math.round((nx / len) * 127.5 + 127.5);
      data[o + 1] = Math.round((ny / len) * 127.5 + 127.5);
      data[o + 2] = Math.round((1 / len) * 127.5 + 127.5);
      data[o + 3] = 255;
    }
  }
  return data;
}
