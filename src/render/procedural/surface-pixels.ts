/** Procedural surface pixels: the part of `surface.ts` that runs in a worker. */

import type { SurfaceClass, SurfaceProfile } from './surface-class.ts';
import { clamp255 } from './cache.ts';
import { generateCraters } from './craters.ts';
import { mulberry32, SphereNoise } from './noise.ts';
import { PROFILES } from './surface-class.ts';
import { encodeRelief, normalMap, reliefHeights } from './surface-relief.ts';

export interface ProceduralOptions {
  /** Base colour, 0xrrggbb. */
  color: number;
  /** Body radius in km — drives resolution and crater scaling. */
  radiusKm: number;
  surface: SurfaceClass;
  /** Deterministic seed, usually derived from the body name. */
  seed: number;
}

/** Texture width chosen from body size. */
function resolutionFor(radiusKm: number): number {
  if (radiusKm >= 500) {
    return 1024;
  }
  if (radiusKm >= 120) {
    return 768;
  }
  // Small bodies are the ones the camera gets closest to, filling the screen
  // at its nearest; 256 texels across showed as blur and stair-stepped rims.
  return 512;
}

/**
 * How many craters a map gets: enough to cover the surface about
 * `coverage` times over, given the power-law sizes `generateCraters` draws.
 * The mean of r² for that distribution is min²(1 + 2 ln(max/min)).
 */
function craterCount(coverage: number, minAngular: number, maxAngular: number): number {
  const meanSquare = minAngular ** 2 * (1 + 2 * Math.log(maxAngular / minAngular));
  // Sphere area 4π over the area of a mean crater, π r².
  return Math.min(5000, Math.round((4 * coverage) / meanSquare));
}

/** Pass 1: base albedo mottling. */
function mottle(
  noise: SphereNoise,
  width: number,
  height: number,
  radiusKm: number,
  contrast: number,
): Float32Array {
  // Irregular small bodies get strong low-frequency albedo variation, which is
  // what actually makes an unresolved rock look like a rock.
  const lumpiness = radiusKm < 60 ? 1.0 : radiusKm < 200 ? 0.6 : 0.35;

  // Pre-scale noise frequency so features are a similar *physical* size
  // regardless of body radius.
  const freq = 2.2 + Math.min(6, Math.log10(Math.max(2, radiusKm)) * 1.9);

  const shade = new Float32Array(width * height);
  for (let j = 0; j < height; j++) {
    // Latitude from -pi/2 to +pi/2.
    const lat = (0.5 - (j + 0.5) / height) * Math.PI;
    const cosLat = Math.cos(lat);
    const sinLat = Math.sin(lat);

    for (let i = 0; i < width; i++) {
      const lon = ((i + 0.5) / width) * Math.PI * 2;
      const nx = cosLat * Math.cos(lon);
      const ny = cosLat * Math.sin(lon);

      const macro = noise.fbm(nx * 1.3 + 11, ny * 1.3 + 5, sinLat * 1.3 + 23, 3);
      const detail = noise.fbm(nx * freq, ny * freq, sinLat * freq, 5);
      shade[j * width + i] = 1 + (detail - 0.5) * contrast + (macro - 0.5) * lumpiness * 0.55;
    }
  }
  return shade;
}

/** Pass 3: polar frost on icy bodies, then clamp and write out. */
function writeAlbedo(
  px: Uint8Array,
  shade: Float32Array,
  width: number,
  height: number,
  color: number,
  profile: SurfaceProfile,
): void {
  const baseR = ((color >> 16) & 255) / 255;
  const baseG = ((color >> 8) & 255) / 255;
  const baseB = (color & 255) / 255;
  for (let j = 0; j < height; j++) {
    const lat = (0.5 - (j + 0.5) / height) * Math.PI;
    const frost =
      profile.polarFrost > 0 ? 1 + profile.polarFrost * Math.pow(Math.abs(Math.sin(lat)), 3.2) : 1;
    for (let i = 0; i < width; i++) {
      const idx = j * width + i;
      const s = Math.max(0.12, Math.min(2.2, shade[idx] * frost));
      const o = idx * 4;
      px[o] = clamp255(baseR * profile.tint[0] * s * 255);
      px[o + 1] = clamp255(baseG * profile.tint[1] * s * 255);
      px[o + 2] = clamp255(baseB * profile.tint[2] * s * 255);
      px[o + 3] = 255;
    }
  }
}

/** Everything a procedural surface is made of, row 0 at the north pole. */
export interface SurfacePixels {
  /** Albedo, RGBA. */
  data: Uint8Array;
  width: number;
  height: number;
  /** Heights in the relief maps' 16-bit red-green encoding, between minKm and maxKm. */
  relief: Uint8Array;
  minKm: number;
  maxKm: number;
  /** Tangent-space normals, RGBA. */
  normals: Uint8Array;
}

/**
 * Synthesise a body's albedo, relief and normal maps.
 *
 * Free of the DOM, so it runs in the surface worker as well as on the page:
 * at 1024 x 512 it took a third of a second, all of it on the main thread,
 * and that was a visible hitch on arriving at any body without imagery.
 */
export function surfacePixels(opts: ProceduralOptions): SurfacePixels {
  const profile = PROFILES[opts.surface];
  const width = resolutionFor(opts.radiusKm);
  const height = width >> 1;

  const rng = mulberry32(opts.seed);
  const noise = new SphereNoise(rng);

  // Small bodies carry basins up to half their own size (Stickney on Phobos,
  // Herschel on Mimas); big ones relatively smaller. The smallest crater is a
  // few texels across, below which it is noise rather than a shape.
  const maxAngular = opts.radiusKm > 200 ? 0.25 : 0.45;
  const minAngular = (3.5 * Math.PI * 2) / width;
  const count = craterCount(1.3 * profile.cratering, minAngular, maxAngular);
  const craters = generateCraters(rng, count, maxAngular, minAngular);

  const shade = mottle(noise, width, height, opts.radiusKm, profile.contrast);
  const heights = reliefHeights(
    noise,
    rng,
    craters,
    { width, height, radiusKm: opts.radiusKm, softness: profile.relief },
    { shade, ejecta: profile.ejecta },
  );
  const { data: relief, minKm, maxKm } = encodeRelief(heights);
  const normals = normalMap(heights, width, height, opts.radiusKm);

  const data = new Uint8Array(width * height * 4);
  writeAlbedo(data, shade, width, height, opts.color, profile);
  return { data, width, height, relief, minKm, maxKm, normals };
}
