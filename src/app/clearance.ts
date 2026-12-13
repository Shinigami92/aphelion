/** How close the camera is to the nearest surface, and how far the system reaches. */

import type { CameraController } from '../controls/camera.ts';
import type { ScaleModel } from '../core/scale.ts';
import type { SimBody, SolarSystem } from '../core/system.ts';

/** Farthest aphelion of anything orbiting the Sun, km. Fixed per catalogue. */
const farthestAphelion = new WeakMap<SolarSystem, number>();

function farthestAphelionKm(system: SolarSystem): number {
  let km = farthestAphelion.get(system);
  if (km === undefined) {
    km = 0;
    for (const body of system.sun.children) {
      if (body.elements) {
        km = Math.max(km, body.elements.a * (1 + body.elements.e));
      }
    }
    farthestAphelion.set(system, km);
  }
  return km;
}

/**
 * Distance from the camera to the far edge of everything the scene can draw,
 * scene units: out to the Sun, then on to the farthest aphelion in the
 * catalogue. The far plane has to clear this, or the outer orbits are clipped
 * while the camera is close to a body — Eris's came apart into dashes from
 * Charon, and the sednoids' a thousand AU out vanished from anywhere.
 */
export function sceneReach(
  camera: CameraController,
  system: SolarSystem,
  focus: SimBody,
  scale: ScaleModel,
): number {
  const camPos = camera.camera.position;
  const toSun = Math.hypot(
    system.sun.scene.x - focus.scene.x - camPos.x,
    system.sun.scene.y - focus.scene.y - camPos.y,
    system.sun.scene.z - focus.scene.z - camPos.z,
  );
  return toSun + scale.heliocentricDistance(farthestAphelionKm(system));
}

/**
 * Clearance from the camera to the nearest body's surface, in scene units.
 *
 * Free flight scales its speed by this, which is what stops it from crossing a
 * planet in a single frame. Computed here rather than in the controller because
 * this is what holds the system; 687 distance checks a frame is nothing beside
 * the solve that just ran.
 *
 * Everything is measured in the render frame, where the focused body sits at
 * the origin — the same frame the camera's position is expressed in.
 */
export function nearestSurfaceDistance(
  camera: CameraController,
  system: SolarSystem,
  focus: SimBody,
): number {
  const camPos = camera.camera.position;
  // `body.scene` is absolute; the renderer applies the floating origin by
  // shifting the whole world group, so the camera's position is relative to the
  // focus. Subtracting the focus is what puts both in the same frame — without
  // it the Sun, which sits near the absolute origin, reads as a few hundred
  // units away from a camera parked at Earth, and free flight refuses to move.
  const origin = focus.scene;
  let nearest = Infinity;
  for (const body of system.bodies) {
    const dx = body.scene.x - origin.x - camPos.x;
    const dy = body.scene.y - origin.y - camPos.y;
    const dz = body.scene.z - origin.z - camPos.z;
    const clearance = Math.hypot(dx, dy, dz) - body.sceneRadius;
    if (clearance < nearest) {
      nearest = clearance;
    }
  }
  // Reported unclamped: a negative value means the camera is inside a body, and
  // the controller needs to know that to let it fly back out rather than
  // damping it to a standstill.
  return nearest;
}

/** Hand the camera both distances its clip planes are chosen from. */
export function measureClearance(
  camera: CameraController,
  system: SolarSystem,
  focus: SimBody,
  scale: ScaleModel,
): void {
  camera.setNearestSurface(nearestSurfaceDistance(camera, system, focus));
  camera.setSceneReach(sceneReach(camera, system, focus, scale));
}
