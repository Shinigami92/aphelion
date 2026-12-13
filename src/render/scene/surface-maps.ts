/**
 * A body's surface maps: real imagery and published relief, for the bodies
 * built at start-up and for the recycled slots of promoted minor bodies alike.
 *
 * Each load checks, when it lands, that the visual still shows the body it was
 * asked for. Only a promotion slot ever changes body, but a slot that has just
 * finished being Phobos would otherwise hand its terrain to the next rock that
 * lands in it, which would look entirely convincing.
 */

import type { TextureLibrary } from '../textures.ts';
import type { BodyVisual } from './visual.ts';
import { RELIEF_EXAGGERATION } from '../../data/bodies/relief.ts';
import { reliefFor } from '../../data/generated/relief.ts';
import { whenLoaded } from '../textures.ts';

/**
 * Published topography, if the body has any. The uniforms stay off until the
 * map is decoded, so the body is a correct ellipsoid in the meantime rather
 * than a briefly deformed one. Whatever the visual showed before is cleared.
 */
export function attachRelief(visual: BodyVisual, library: TextureLibrary): void {
  const body = visual.body;
  visual.relief = null;
  visual.reliefExaggeration = RELIEF_EXAGGERATION[body.key] ?? 1;
  visual.material.uniforms.uHasRelief.value = 0;
  const relief = reliefFor(body.key);
  if (!relief) {
    return;
  }
  void whenLoaded(library.loadRelief(relief.file), (tex) => {
    if (visual.body !== body) {
      return;
    }
    const u = visual.material.uniforms;
    u.uRelief.value = tex;
    u.uReliefMinKm.value = relief.minKm;
    u.uReliefSpanKm.value = relief.maxKm - relief.minKm;
    // uReliefStep follows the drawn LOD and is set per frame in updateVisual.
    u.uHasRelief.value = 1;
    visual.relief = relief;
  });
}

/**
 * Real imagery, if there is any for the body; otherwise mark the visual for a
 * procedural surface, which is made once the body is big enough to show it.
 */
export function attachSurfaceMap(visual: BodyVisual, library: TextureLibrary): void {
  const body = visual.body;
  const file = body.textureFile;
  if (!library.available(file)) {
    visual.pendingProcedural = true;
    return;
  }
  visual.pendingProcedural = false;
  void whenLoaded(library.load(file), (tex) => {
    if (visual.body === body) {
      visual.material.uniforms.uMap.value = tex;
    }
  });
}
