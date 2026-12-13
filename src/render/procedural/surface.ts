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
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';
import { surfacePixels } from './surface-pixels.ts';

export type { ProceduralOptions } from './surface-pixels.ts';

function albedoTexture(data: Uint8Array, width: number, height: number): Texture {
  // Left untagged, like every other colour map: body.frag decodes sRGB itself.
  // An sRGB tag would make the GPU decode it too, because this texture is
  // swapped into an existing material and never passes through `prepare()`.
  const texture = new DataTexture(data, width, height);
  texture.wrapS = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  // Row 0 of the generated image is the north pole, matching the sphere's v.
  texture.flipY = false;
  texture.needsUpdate = true;
  return texture;
}

/** Surfaces made or being made, by cache key. */
const surfaces = new Map<string, Promise<Texture>>();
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
 * Build (and memoise) a procedural albedo map for a body, in the surface
 * worker. The caller keeps showing what it has until the texture arrives.
 */
export async function proceduralSurface(
  cacheKey: string,
  opts: ProceduralOptions,
): Promise<Texture> {
  let surface = surfaces.get(cacheKey);
  if (surface === undefined) {
    surface = pixels(opts).then(({ data, width, height }) => albedoTexture(data, width, height));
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
