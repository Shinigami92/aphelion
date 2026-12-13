/**
 * How each kind of surface is cratered and frosted. Colour and brightness are
 * not here: they come from the body's albedo and type (see surface-look.ts).
 */

export type SurfaceClass = 'rocky' | 'icy' | 'dark' | 'sulfurous' | 'metallic';

export interface SurfaceProfile {
  /** Crater areal density multiplier. */
  cratering: number;
  /** Albedo contrast of the mottling. */
  contrast: number;
  /** Brightness of crater ejecta rays relative to the surface. */
  ejecta: number;
  /**
   * Crater depth multiplier. Ice relaxes under its own weight and softens old
   * craters; Io resurfaces faster than craters can form.
   */
  relief: number;
  /** Polar frost brightening, 0-1. */
  polarFrost: number;
}

export const PROFILES: Record<SurfaceClass, SurfaceProfile> = {
  rocky: {
    cratering: 1.0,
    contrast: 0.3,
    ejecta: 0.35,
    relief: 1,
    polarFrost: 0.0,
  },
  icy: {
    cratering: 0.75,
    contrast: 0.22,
    ejecta: 0.55,
    relief: 0.75,
    polarFrost: 0.35,
  },
  dark: {
    cratering: 1.15,
    contrast: 0.42,
    ejecta: 0.15,
    relief: 1,
    polarFrost: 0.0,
  },
  sulfurous: {
    cratering: 0.1,
    contrast: 0.5,
    ejecta: 0.1,
    relief: 0.3,
    polarFrost: 0.0,
  },
  metallic: {
    cratering: 0.9,
    contrast: 0.35,
    ejecta: 0.3,
    relief: 1,
    polarFrost: 0.0,
  },
};
