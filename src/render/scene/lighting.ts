/** How the Sun lights a body: distance falloff, sunlight direction and eclipses. */

import type { SimBody } from '../../core/system.ts';
import type { EclipseCandidate } from './occluders.ts';
import type { ShaderMaterial, Vector3 } from 'three';
import { AU_KM, SUN_RADIUS_KM } from '../../core/constants.ts';
import { MAX_OCCLUDERS, occluderSlots, vec3Uniform } from '../materials/uniforms.ts';
import { eclipseCandidates } from './occluders.ts';

/**
 * Illumination falloff at a body's distance from the Sun.
 *
 * True irradiance goes as 1/r^2, which puts Saturn at 1% of Earth's brightness
 * and Neptune at 0.1% — rendered literally, the outer system is black. Real
 * eyes adapt; a fixed monitor does not. So the exponent is compressed, which
 * keeps the *ordering* and a real sense of dimming while leaving every planet
 * visible. This is the one deliberately non-physical constant in the renderer.
 *
 * Surfaces and atmospheres both read it from here. They have to agree: a haze
 * lit at full strength around a planet dimmed to 22% reads as a body glowing
 * from within, and tuning nine optical depths against that error would bake the
 * distance dimming into numbers that are supposed to be optical depths.
 */
export function sunIntensity(body: SimBody): number {
  const rKm = Math.max(Math.hypot(body.helioKm.x, body.helioKm.y, body.helioKm.z), 1);
  return Math.min(3, Math.pow(AU_KM / rKm, 0.45));
}

/**
 * Hand the shader the occluders that can eclipse this body right now, in
 * body-centred kilometres. Unused slots are zeroed, which the shader skips.
 */
export function setEclipseUniforms(
  material: ShaderMaterial,
  occluders: ReadonlyArray<EclipseCandidate>,
): void {
  const slots = occluderSlots(material);
  if (slots === undefined) {
    throw new TypeError('[aphelion] eclipse uniforms set on a material without occluder slots');
  }
  for (let i = 0; i < slots.length; i++) {
    if (i < occluders.length) {
      const o = occluders[i];
      slots[i].set(o.dx, o.dy, o.dz, o.body.radiusKm);
    } else {
      slots[i].set(0, 0, 0, 0);
    }
  }
}

/**
 * The occluders a body's shaders get this frame. A body's surface, clouds
 * and air share one lookup, which `updateBodyVisual` makes once.
 */
export function bodyOccluders(body: SimBody): EclipseCandidate[] {
  return eclipseCandidates(body, MAX_OCCLUDERS);
}

/**
 * The eclipse inputs every shadowed material shares: the scale from its
 * render units to body-centred kilometres, the Sun in that frame and the
 * occluders.
 */
export function applyEclipse(
  material: ShaderMaterial,
  body: SimBody,
  occluders: ReadonlyArray<EclipseCandidate>,
): void {
  const u = material.uniforms;
  u.uKmPerUnit.value = body.radiusKm / Math.max(body.sceneRadius, 1e-9);
  vec3Uniform(u, 'uSunPosKm').set(-body.helioKm.x, -body.helioKm.y, -body.helioKm.z);
  u.uSunRadiusKm.value = SUN_RADIUS_KM;
  setEclipseUniforms(material, occluders);
}

/** Sunlight, distance falloff and eclipses for a body surface material. */
export function applyLighting(
  material: ShaderMaterial,
  body: SimBody,
  centre: Vector3,
  sunRender: Vector3,
  sunSceneRadius: number,
  occluders: ReadonlyArray<EclipseCandidate>,
): void {
  const u = material.uniforms;
  vec3Uniform(u, 'uSunPos').copy(sunRender);
  u.uSunRadius.value = sunSceneRadius;
  vec3Uniform(u, 'uBodyCentre').copy(centre);
  u.uSunIntensity.value = sunIntensity(body);
  applyEclipse(material, body, occluders);
}
