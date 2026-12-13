/** Orbit lines, resampled a few times a second and re-seated on their parents every frame. */

import type { ScaleModel } from '../../core/scale.ts';
import type { SimBody, SolarSystem } from '../../core/system.ts';
import type { FrameState } from './state.ts';
import type { ShaderMaterial } from 'three';
import { BufferAttribute, BufferGeometry, Group, Line, Vector3 } from 'three';
import { createOrbitMaterial } from '../materials/orbit.ts';
import { MAJOR_MOON_RADIUS } from './constants.ts';
import { float32Array, plainAttribute } from './geometry.ts';

/** One drawn orbit, and the point its vertices are stored about. */
interface OrbitLine {
  line: Line;
  material: ShaderMaterial;
  /**
   * Where the vertices are measured from, relative to the parent: the render
   * origin as it stood at the last resample. See `orbitPolyline` for why.
   */
  anchor: Vector3;
}

// Scratch: committed to a line only once its resample has succeeded.
const nextAnchor = new Vector3();

export class OrbitLayer {
  private orbitGroup = new Group();
  private orbitLines = new Map<string, OrbitLine>();
  private orbitRebuildTimer = 0;

  constructor(
    private readonly state: FrameState,
    world: Group,
  ) {
    world.add(this.orbitGroup);
  }

  update(system: SolarSystem, scale: ScaleModel, dt: number): void {
    this.orbitGroup.visible = this.state.toggles.orbits !== 'none';
    if (!this.orbitGroup.visible) {
      return;
    }

    // Follow the parents every frame. Vertices are stored parent-relative, so
    // each line has to be re-seated on its parent as that parent moves —
    // rebuilding on the timer alone would let a moon's orbit lag behind its
    // planet by up to a quarter second of orbital motion.
    for (const [key, entry] of this.orbitLines) {
      const parent = system.byKey.get(key)?.parent;
      if (parent) {
        this.seat(entry, parent);
      }
    }

    // Shape only changes as the scale blends or the elements precess, so
    // resampling a few times a second is plenty.
    this.orbitRebuildTimer -= dt;
    const force = scale.isTransitioning;
    if (this.orbitRebuildTimer > 0 && !force) {
      return;
    }
    this.orbitRebuildTimer = 0.25;

    const wanted = this.collectOrbits(system, scale);

    for (const [key, entry] of this.orbitLines) {
      if (!wanted.has(key)) {
        this.orbitGroup.remove(entry.line);
        entry.line.geometry.dispose();
        entry.material.dispose();
        this.orbitLines.delete(key);
      }
    }
  }

  /** Make sure every orbit worth drawing exists, and return their keys. */
  private collectOrbits(system: SolarSystem, scale: ScaleModel): Set<string> {
    const wanted = new Set<string>();
    const consider = (body: SimBody, opacity: number): void => {
      if (!body.elements && body.key !== 'moon:Moon') {
        return;
      }
      wanted.add(body.key);
      this.ensureOrbit(body, system, scale, opacity);
    };

    for (const body of system.sun.children) {
      if (body.type === 'planet' || body.type === 'dwarf') {
        consider(body, 0.3);
      }
    }
    if (this.state.toggles.orbits === 'all') {
      for (const body of system.bodies) {
        if (body.type === 'moon' && body.radiusKm >= MAJOR_MOON_RADIUS) {
          consider(body, 0.22);
        }
        if (body.type === 'asteroid') {
          consider(body, 0.14);
        }
      }
    } else {
      // Even in "planets" mode, show the moons of whatever you are looking at —
      // but only the major ones. Drawing all 291 of Saturn's (or all 214 minor
      // planets, when the Sun is focused) turns the screen into a ball of wool.
      const host = this.state.focus?.type === 'moon' ? this.state.focus.parent : this.state.focus;
      if (host && host !== system.sun) {
        const majors = host.children
          .filter((c) => c.type === 'moon' && c.radiusKm >= MAJOR_MOON_RADIUS)
          .toSorted((a, b) => b.radiusKm - a.radiusKm)
          .slice(0, 12);
        for (const moon of majors) {
          consider(moon, 0.28);
        }
      }
    }
    if (this.state.selected) {
      consider(this.state.selected, 0.55);
    }
    return wanted;
  }

  private ensureOrbit(
    body: SimBody,
    system: SolarSystem,
    scale: ScaleModel,
    opacity: number,
  ): void {
    const parent = body.parent;
    if (!parent) {
      return;
    }
    const segments = body.type === 'asteroid' ? 192 : 512;
    let entry = this.orbitLines.get(body.key);
    // An existing line is resampled straight into its own vertex buffer.
    const attr = entry ? plainAttribute(entry.line.geometry, 'position') : null;
    const current = attr ? float32Array(attr) : undefined;
    // Re-anchored on every resample, so the anchor never trails the camera by
    // more than a quarter second of motion.
    const anchor = nextAnchor.set(
      this.state.origin.x - parent.scene.x,
      this.state.origin.y - parent.scene.y,
      this.state.origin.z - parent.scene.z,
    );
    const points = system.orbitPolyline(body, scale, segments, current, anchor);
    if (!points) {
      return;
    }

    if (entry && attr) {
      entry.anchor.copy(anchor);
      if (points === current) {
        attr.needsUpdate = true;
      } else {
        entry.line.geometry.setAttribute('position', new BufferAttribute(points, 3));
      }
    } else {
      entry = this.createLine(body, points, segments, opacity, anchor);
    }
    // Seated now as well as every frame: the vertices were just rewritten
    // about the new anchor.
    this.seat(entry, parent);
    entry.material.uniforms.uOpacity.value = body === this.state.selected ? 0.7 : opacity;
  }

  /** A new line for a body, added to the layer. */
  private createLine(
    body: SimBody,
    points: Float32Array,
    segments: number,
    opacity: number,
    anchor: Vector3,
  ): OrbitLine {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(points, 3));
    const indices = new Float32Array(segments + 1);
    for (let i = 0; i <= segments; i++) {
      indices[i] = i;
    }
    geo.setAttribute('aIndex', new BufferAttribute(indices, 1));
    const material = createOrbitMaterial(body.color, opacity);
    material.uniforms.uCount.value = segments;
    const line = new Line(geo, material);
    line.frustumCulled = false;
    line.renderOrder = 1;
    this.orbitGroup.add(line);
    const entry = { line, material, anchor: anchor.clone() };
    this.orbitLines.set(body.key, entry);
    return entry;
  }

  /**
   * Place a line at its parent plus its anchor. Three composes this with the
   * floating origin on the CPU in float64, so what reaches the GPU is the
   * small difference, never the large offsets themselves.
   */
  private seat(entry: OrbitLine, parent: SimBody): void {
    entry.line.position.set(
      parent.scene.x + entry.anchor.x,
      parent.scene.y + entry.anchor.y,
      parent.scene.z + entry.anchor.z,
    );
  }
}
