/**
 * The colour and brightness a body without imagery is painted in, from its
 * published albedo where there is one and otherwise from the surface type
 * typical of its family or moon system.
 */

import type { SurfaceType } from '../../data/bodies/surface-looks.ts';
import type { SurfaceClass } from './surface-class.ts';
import {
  GROUP_TYPES,
  MOON_SYSTEM_TYPES,
  NAMED_LOOKS,
  SURFACE_TYPES,
} from '../../data/bodies/surface-looks.ts';
import { mulberry32 } from './noise.ts';

/** What `surfaceLook` needs to know about a body. */
export interface LookSubject {
  name: string;
  /** Deterministic seed, the same one the surface is generated from. */
  seed: number;
  /** Minor-planet family, for minor planets. */
  group?: string | null;
  /** Parent planet key and semi-major axis in km, for moons. */
  planet?: string | null;
  semiMajorKm?: number | null;
}

export interface SurfaceLook {
  type: SurfaceType;
  albedo: number;
  /** Base colour, 0xrrggbb sRGB, to be modulated by the surface's mottling. */
  color: number;
  /** The crater and frost tuning that goes with the type. */
  surface: SurfaceClass;
}

const CLASS_OF_TYPE: Record<SurfaceType, SurfaceClass> = {
  C: 'dark',
  B: 'dark',
  P: 'dark',
  D: 'dark',
  S: 'rocky',
  V: 'rocky',
  M: 'metallic',
  icy: 'icy',
  'dirty-ice': 'icy',
  'kbo-red': 'icy',
  'kbo-neutral': 'icy',
};

const pick = <T>(options: ReadonlyArray<T>, rng: () => number): T =>
  options[Math.floor(rng() * options.length) % options.length];

function typeOf(subject: LookSubject, rng: () => number): SurfaceType {
  const named = NAMED_LOOKS[subject.name]?.type;
  if (named !== undefined) {
    return named;
  }
  const planet = subject.planet ?? '';
  if (planet !== '') {
    if (!Object.hasOwn(MOON_SYSTEM_TYPES, planet)) {
      return 'C';
    }
    const system = MOON_SYSTEM_TYPES[planet];
    return (subject.semiMajorKm ?? 0) < system.split ? system.inner : pick(system.outer, rng);
  }
  const group = subject.group ?? '';
  return Object.hasOwn(GROUP_TYPES, group) ? pick(GROUP_TYPES[group], rng) : 'C';
}

const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number): number => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

/**
 * Linear brightness for an albedo.
 *
 * The real maps are display-stretched, not calibrated: Mimas, albedo 0.96,
 * averages 0.27 in linear light, Phobos, at 0.07, 0.30. So albedo can only
 * order the procedural bodies, on a compressed scale that keeps them within
 * the 0.05-0.56 the maps span: a C-type lands at 0.18, clean ice at 0.56,
 * and they still differ the way a Trojan and a Saturnian ring moon do.
 */
export const brightnessFor = (albedo: number): number => 0.25 * Math.sqrt(albedo / 0.12);

/** A hue scaled to a linear luminance, as sRGB 0xrrggbb. */
function colorAt(hue: number, luminance: number): number {
  const rgb = [(hue >> 16) & 255, (hue >> 8) & 255, hue & 255].map((c) => toLinear(c / 255));
  const [r = 0, g = 0, b = 0] = rgb;
  const scale = luminance / (0.2126 * r + 0.7152 * g + 0.0722 * b);
  const [R, G, B] = rgb.map((c) => Math.round(toSrgb(Math.min(1, c * scale)) * 255));
  return ((R ?? 0) << 16) | ((G ?? 0) << 8) | (B ?? 0);
}

/** The look of one body; the same body always gets the same one. */
export function surfaceLook(subject: LookSubject): SurfaceLook {
  // Its own stream, so the choices here leave the surface's craters alone.
  const rng = mulberry32(subject.seed ^ 0x5eed);
  const type = typeOf(subject, rng);
  const named = NAMED_LOOKS[subject.name];
  const base = SURFACE_TYPES[type];
  // Bodies of one type still differ by a third either way.
  const albedo = named?.albedo ?? base.albedo * (0.75 + 0.5 * rng());
  return {
    type,
    albedo,
    color: colorAt(named?.hue ?? base.hue, brightnessFor(albedo)),
    surface: CLASS_OF_TYPE[type],
  };
}
