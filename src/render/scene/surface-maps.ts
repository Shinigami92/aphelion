/**
 * A body's surface maps: real imagery and published relief, for the bodies
 * built at start-up and for the recycled slots of promoted minor bodies alike.
 *
 * Each load checks, when it lands, that the visual still shows the body it was
 * asked for. Only a promotion slot ever changes body, but a slot that has just
 * finished being Phobos would otherwise hand its terrain to the next rock that
 * lands in it, which would look entirely convincing.
 */

import type { SimBody } from '../../core/system.ts';
import type { ProceduralOptions, ProceduralSurface } from '../procedural/surface.ts';
import type { TextureLibrary } from '../textures.ts';
import type { BodyVisual } from './visual.ts';
import { MOON_ATMOSPHERES } from '../../data/bodies/moons.ts';
import { RELIEF_EXAGGERATION } from '../../data/bodies/relief.ts';
import { reliefFor } from '../../data/generated/relief.ts';
import { seedFromName } from '../procedural/noise.ts';
import { surfaceLook } from '../procedural/surface-look.ts';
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
  visual.material.uniforms.uReliefShading.value = 1;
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
 * How far a body's lighting follows regolith photometry. None under an
 * atmosphere. Bright ice scatters light many times before it escapes, which
 * evens it out toward Lambert's law, so the weight falls with the albedo.
 */
export function regolithFor(body: SimBody): number {
  const air = body.spec ? body.spec.atmosphere : MOON_ATMOSPHERES[body.name];
  if (air !== undefined) {
    return 0;
  }
  const albedo =
    body.spec?.facts.albedo ??
    surfaceLook({
      name: body.name,
      seed: seedFromName(body.key),
      group: body.small?.group,
      planet: body.sat?.planet,
      semiMajorKm: body.sat?.a,
    }).albedo;
  return Math.min(1, Math.max(0.35, 1.15 - 0.85 * albedo));
}

/**
 * Real imagery, if there is any for the body; otherwise mark the visual for a
 * procedural surface, which is made once the body is big enough to show it.
 */
export function attachSurfaceMap(visual: BodyVisual, library: TextureLibrary): void {
  const body = visual.body;
  visual.material.uniforms.uRegolith.value = regolithFor(body);
  const file = body.textureFile;
  if (!library.available(file)) {
    visual.pendingProcedural = true;
    // A recycled slot may still carry the last body's synthesised normals.
    visual.material.uniforms.uHasNormal.value = 0;
    return;
  }
  visual.pendingProcedural = false;
  void whenLoaded(library.load(file), (tex) => {
    if (visual.body === body) {
      visual.material.uniforms.uMap.value = tex;
    }
  });
}

/**
 * Hand a synthesised surface to the visual: albedo, the relief that shapes
 * it, and the normals that light it. The mesh keeps the sphere's normals,
 * since the normal map already holds every slope (see `normalMap`).
 */
export function attachProceduralSurface(visual: BodyVisual, surface: ProceduralSurface): void {
  const u = visual.material.uniforms;
  u.uMap.value = surface.map;
  u.uNormalMap.value = surface.normals;
  u.uHasNormal.value = 1;
  u.uRelief.value = surface.relief;
  u.uReliefMinKm.value = surface.minKm;
  u.uReliefSpanKm.value = surface.maxKm - surface.minKm;
  u.uReliefShading.value = 0;
  u.uHasRelief.value = 1;
  visual.relief = {
    file: '',
    width: surface.width,
    height: surface.height,
    minKm: surface.minKm,
    maxKm: surface.maxKm,
    credit: 'synthesised',
  };
}

/**
 * What a body's synthesised surface is made from. Moons and minor planets get
 * the colour and brightness of their albedo and type; anything else lands
 * here only when its own imagery is missing, and keeps its catalogue colour.
 */
export function proceduralOptions(body: SimBody): ProceduralOptions {
  const seed = seedFromName(body.key);
  const radiusKm = body.radiusKm;
  if (body.sat || body.small) {
    const look = surfaceLook({
      name: body.name,
      seed,
      group: body.small?.group,
      planet: body.sat?.planet,
      semiMajorKm: body.sat?.a,
    });
    return { color: look.color, radiusKm, surface: look.surface, seed };
  }
  const surface = body.key === 'io' ? 'sulfurous' : radiusKm > 300 ? 'rocky' : 'dark';
  return { color: body.color, radiusKm, surface, seed };
}
