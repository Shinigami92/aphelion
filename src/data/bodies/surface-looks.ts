/**
 * What the bodies without imagery look like: albedo and colour by surface
 * type, which type each family or moon system has, and the published values
 * for the bodies that have one.
 *
 * Albedos are geometric (V band), rounded; the notable ones come from the
 * spacecraft and occultation literature as collected by JPL and the IAU, the
 * defaults from the taxonomic surveys (Tholen and Bus-DeMeo for asteroids,
 * the colour surveys of trans-Neptunian objects). Colours are hues, not
 * brightnesses: the renderer scales them by the albedo.
 */

export type SurfaceType =
  | 'C'
  | 'B'
  | 'P'
  | 'D'
  | 'S'
  | 'M'
  | 'V'
  | 'icy'
  | 'dirty-ice'
  | 'kbo-red'
  | 'kbo-neutral';

export interface SurfaceTypeLook {
  /** Typical geometric albedo. */
  albedo: number;
  /** Hue, 0xrrggbb, at full brightness. */
  hue: number;
}

export const SURFACE_TYPES: Record<SurfaceType, SurfaceTypeLook> = {
  // Carbonaceous: dark and almost colourless.
  C: { albedo: 0.06, hue: 0xbcb9b3 },
  // Carbonaceous with a blue slope; Pallas is the type example.
  B: { albedo: 0.14, hue: 0xb6babe },
  // Primitive outer-belt material, faintly red.
  P: { albedo: 0.05, hue: 0xc2b4a6 },
  // Red organics, the Trojans and the outer irregular moons.
  D: { albedo: 0.05, hue: 0xc8a68c },
  // Stony: brighter, tan, the inner belt and most near-Earth asteroids.
  S: { albedo: 0.22, hue: 0xccb698 },
  // Metal-rich: grey and featureless in colour.
  M: { albedo: 0.15, hue: 0xbcb8b0 },
  // Basaltic, Vesta's family.
  V: { albedo: 0.35, hue: 0xcabfae },
  // Clean water ice, the small inner moons of Saturn and Pluto.
  icy: { albedo: 0.6, hue: 0xecf0f4 },
  // Ice darkened with rock or organics.
  'dirty-ice': { albedo: 0.3, hue: 0xd8d0c4 },
  // The "ultra-red" trans-Neptunian population: irradiated methane ices.
  'kbo-red': { albedo: 0.12, hue: 0xc6a28c },
  // Their grey counterparts.
  'kbo-neutral': { albedo: 0.09, hue: 0xbab4ac },
};

/**
 * The type mix of each minor-planet family. Where a population is bimodal,
 * as the Centaurs and the outer belt are, red and grey, a body is given one
 * or the other by its name, so neighbours differ the way they do in the sky.
 */
export const GROUP_TYPES: Record<string, ReadonlyArray<SurfaceType>> = {
  'near-earth': ['S', 'S', 'C'],
  'inner-belt': ['S', 'S', 'V', 'C'],
  'mid-belt': ['C', 'S', 'M'],
  'outer-belt': ['C', 'C', 'P', 'B'],
  cybele: ['P', 'C'],
  hilda: ['P', 'D'],
  'jupiter-trojan': ['D', 'D', 'P'],
  centaur: ['kbo-red', 'kbo-neutral'],
  plutino: ['kbo-red', 'kbo-neutral'],
  // The cold classicals are almost all red.
  'classical-kbo': ['kbo-red', 'kbo-red', 'kbo-neutral'],
  scattered: ['kbo-neutral', 'kbo-red'],
  detached: ['kbo-red'],
};

/**
 * A moon system's types, inner and outer. `split` is the semi-major axis in
 * km dividing the regular inner moons from the captured irregulars.
 */
export interface MoonSystemLook {
  split: number;
  inner: SurfaceType;
  outer: ReadonlyArray<SurfaceType>;
}

export const MOON_SYSTEM_TYPES: Record<string, MoonSystemLook> = {
  // Metis to Thebe are dark and red with Amalthea; the irregulars grey or red.
  jupiter: { split: 1e6, inner: 'D', outer: ['C', 'D'] },
  // Ring moons and co-orbitals are ice; the irregulars dark, grey to light red.
  saturn: { split: 4e6, inner: 'icy', outer: ['C', 'D'] },
  // The inner moons are as dark as the rings they shepherd; the outer red.
  uranus: { split: 1e6, inner: 'C', outer: ['D'] },
  neptune: { split: 1e6, inner: 'C', outer: ['C', 'D'] },
  pluto: { split: 1e6, inner: 'icy', outer: ['icy'] },
};

/** A body's own published albedo, and its type where that is known too. */
export interface NamedLook {
  albedo: number;
  type?: SurfaceType;
  /** A hue of its own, for the bodies whose colour is the striking thing. */
  hue?: number;
}

export const NAMED_LOOKS: Record<string, NamedLook> = {
  // Jupiter
  Amalthea: { albedo: 0.09, type: 'D', hue: 0xc8927a },
  Thebe: { albedo: 0.047, type: 'D' },
  Metis: { albedo: 0.061, type: 'D' },
  Adrastea: { albedo: 0.1, type: 'D' },
  Himalia: { albedo: 0.05, type: 'C' },
  Elara: { albedo: 0.046, type: 'C' },
  // Saturn
  Hyperion: { albedo: 0.3, type: 'dirty-ice', hue: 0xd2bea2 },
  Janus: { albedo: 0.71, type: 'icy' },
  Epimetheus: { albedo: 0.73, type: 'icy' },
  Prometheus: { albedo: 0.6, type: 'icy' },
  Pandora: { albedo: 0.6, type: 'icy' },
  Pan: { albedo: 0.5, type: 'icy' },
  Atlas: { albedo: 0.4, type: 'icy' },
  Telesto: { albedo: 1, type: 'icy' },
  Calypso: { albedo: 1, type: 'icy' },
  Helene: { albedo: 1, type: 'icy' },
  // Uranus
  Puck: { albedo: 0.104, type: 'C' },
  Portia: { albedo: 0.069, type: 'C' },
  Sycorax: { albedo: 0.065, type: 'D', hue: 0xc89c80 },
  Caliban: { albedo: 0.04, type: 'D' },
  // Neptune
  Proteus: { albedo: 0.096, type: 'C' },
  Larissa: { albedo: 0.09, type: 'C' },
  Nereid: { albedo: 0.155, type: 'kbo-neutral' },
  // Pluto
  Nix: { albedo: 0.56, type: 'icy' },
  Hydra: { albedo: 0.83, type: 'icy' },
  Kerberos: { albedo: 0.56, type: 'icy' },
  Styx: { albedo: 0.65, type: 'icy' },
  // Minor planets
  Pallas: { albedo: 0.15, type: 'B' },
  Hygiea: { albedo: 0.07, type: 'C' },
  Psyche: { albedo: 0.15, type: 'M' },
  Quaoar: { albedo: 0.11, type: 'kbo-red' },
  Sedna: { albedo: 0.32, type: 'kbo-red', hue: 0xc8927a },
  Orcus: { albedo: 0.23, type: 'kbo-neutral' },
  Gonggong: { albedo: 0.14, type: 'kbo-red' },
  Ixion: { albedo: 0.14, type: 'kbo-red' },
  Varuna: { albedo: 0.13, type: 'kbo-red' },
  Varda: { albedo: 0.1, type: 'kbo-red' },
};
