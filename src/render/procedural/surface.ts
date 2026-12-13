/**
 * Procedural surface textures.
 *
 * We have real imagery for the Sun, the planets, the Moon, the Galileans,
 * Enceladus and four dwarf planets. That leaves ~450 satellites and minor
 * planets with no map ever made of them — most are unresolved points of light
 * even to Hubble. Rather than paint them all flat grey, this module synthesises
 * a plausible surface from what *is* known: size, parent, albedo class and
 * whether the body is icy or rocky.
 *
 * The results are honest about being synthetic (the UI labels them as such) but
 * they carry real information: crater density scales with surface age, icy
 * bodies get brighter and bluer, tiny irregulars get lumpy albedo patchwork
 * instead of neat spheres.
 */

import type { ProceduralOptions } from './surface-pixels.ts';
import type { SurfaceReply, SurfaceRequest } from './surface.worker.ts';
import type { Texture } from 'three';
import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
} from 'three';
import { surfacePixels } from './surface-pixels.ts';

export type { ProceduralOptions } from './surface-pixels.ts';

/**
 * A generated map as a texture. Left untagged, like every other colour map:
 * body.frag decodes sRGB itself, and an sRGB tag would make the GPU decode it
 * too, because these are swapped into an existing material and never pass
 * through `prepare()`. Untagged is also what the relief and normals need.
 */
function mapTexture(data: Uint8Array, width: number, height: number, mipmaps: boolean): Texture {
  const texture = new DataTexture(data, width, height);
  texture.wrapS = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = mipmaps;
  texture.minFilter = mipmaps ? LinearMipmapLinearFilter : LinearFilter;
  texture.colorSpace = NoColorSpace;
  // Row 0 of the generated image is the north pole, matching the sphere's v.
  texture.flipY = false;
  texture.needsUpdate = true;
  return texture;
}

/** A body's synthesised surface, ready to hand to its material. */
export interface ProceduralSurface {
  map: Texture;
  /** Heights, in the relief maps' encoding; sampled at vertices, so no mipmaps. */
  relief: Texture;
  minKm: number;
  maxKm: number;
  normals: Texture;
  width: number;
  height: number;
}

function surfaceTextures(px: SurfaceReply): ProceduralSurface {
  return {
    map: mapTexture(px.data, px.width, px.height, true),
    relief: mapTexture(px.relief, px.width, px.height, false),
    minKm: px.minKm,
    maxKm: px.maxKm,
    normals: mapTexture(px.normals, px.width, px.height, true),
    width: px.width,
    height: px.height,
  };
}

/** Surfaces made or being made, by cache key. */
const surfaces = new Map<string, Promise<ProceduralSurface>>();
const waiting = new Map<number, (reply: SurfaceReply) => void>();
let nextId = 0;
let worker: Worker | null | undefined;

/** The surface worker, started on first use; null where workers are unavailable. */
function surfaceWorker(): Worker | null {
  if (worker === undefined) {
    worker =
      typeof Worker === 'undefined'
        ? null
        : new Worker(new URL('./surface.worker.ts', import.meta.url), { type: 'module' });
    worker?.addEventListener('message', (ev: MessageEvent<SurfaceReply>) => {
      const resolve = waiting.get(ev.data.id);
      waiting.delete(ev.data.id);
      resolve?.(ev.data);
    });
  }
  return worker;
}

/** Ask the worker for a surface's pixels, or make them here without one. */
async function pixels(opts: ProceduralOptions): Promise<SurfaceReply> {
  const target = surfaceWorker();
  if (!target) {
    return { id: -1, ...surfacePixels(opts) };
  }
  const id = nextId++;
  return new Promise((resolve) => {
    waiting.set(id, resolve);
    const request: SurfaceRequest = { id, opts };
    // A worker takes no target origin; the second argument is its (empty)
    // transfer list.
    target.postMessage(request, []);
  });
}

/**
 * Build (and memoise) a body's procedural albedo, relief and normal maps, in
 * the surface worker. The caller keeps showing what it has until they arrive.
 */
export async function proceduralSurface(
  cacheKey: string,
  opts: ProceduralOptions,
): Promise<ProceduralSurface> {
  let surface = surfaces.get(cacheKey);
  if (surface === undefined) {
    surface = pixels(opts).then(surfaceTextures);
    surfaces.set(cacheKey, surface);
  }
  return surface;
}

/**
 * How many surfaces the worker still owes. The screenshot tests wait for
 * none, so a view is never captured with a moon still painted flat.
 */
export function pendingSurfaces(): number {
  return waiting.size;
}
