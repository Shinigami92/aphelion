/** The statistical belt swarms, orbiting on the GPU. */

import type { ScaleModel } from '../../core/scale.ts';
import type { SolarSystem } from '../../core/system.ts';
import type { FrameState } from './state.ts';
import type { Group, ShaderMaterial } from 'three';
import { BufferAttribute, BufferGeometry, Points } from 'three';
import { SCENE_UNIT_KM } from '../../core/constants.ts';
import { buildSwarms } from '../../data/belts.ts';
import { createSwarmMaterial } from '../materials/swarm.ts';
import { pointSprite } from '../procedural/sprites.ts';
import { setViewport } from './geometry.ts';

/**
 * How far the clock may run from the swarm's epoch before the mean anomalies
 * are advanced to a new one. Within it, float32 keeps the elapsed days to
 * seconds and their product with the fastest mean motion to microradians.
 */
const REBASE_DAYS = 500;

export class SwarmLayer {
  private swarmPoints: Points | null = null;
  private swarmMaterial: ShaderMaterial | null = null;
  /**
   * The shader advances each particle from its `aM0` by the days since
   * `epochDays`. A single float32 count of days since J2000 lost precision
   * as the years went by: by 2100 it moved in two-minute steps, and the
   * angle it was multiplied into made the dust jump thousands of km at a time.
   */
  private epochDays = 0;
  private m0AtJ2000: Float32Array = new Float32Array(0);
  private meanMotion: Float32Array = new Float32Array(0);
  private m0Now = new Float32Array(0);
  private m0Attribute: BufferAttribute | null = null;

  constructor(private readonly state: FrameState) {}

  build(world: Group): void {
    const data = buildSwarms();
    const geo = new BufferGeometry();
    // Position is unused (the vertex shader derives it) but Three requires it.
    geo.setAttribute('position', new BufferAttribute(new Float32Array(data.total * 3), 3));
    geo.setAttribute('aA', new BufferAttribute(data.a, 1));
    geo.setAttribute('aE', new BufferAttribute(data.e, 1));
    geo.setAttribute('aInc', new BufferAttribute(data.inc, 1));
    geo.setAttribute('aNode', new BufferAttribute(data.node, 1));
    geo.setAttribute('aPeri', new BufferAttribute(data.argPeri, 1));
    this.m0AtJ2000 = data.m0;
    this.meanMotion = data.n;
    this.m0Now = Float32Array.from(data.m0);
    this.m0Attribute = new BufferAttribute(this.m0Now, 1);
    geo.setAttribute('aM0', this.m0Attribute);
    geo.setAttribute('aN', new BufferAttribute(data.n, 1));
    geo.setAttribute('aSize', new BufferAttribute(data.size, 1));
    geo.setAttribute('aColor', new BufferAttribute(data.color, 3));

    const material = createSwarmMaterial(pointSprite());
    const points = new Points(geo, material);
    points.frustumCulled = false;
    points.renderOrder = 7;
    world.add(points);
    this.swarmPoints = points;
    this.swarmMaterial = material;
  }

  update(system: SolarSystem, scale: ScaleModel): void {
    const material = this.swarmMaterial;
    if (!material || !this.swarmPoints) {
      return;
    }
    this.swarmPoints.visible = this.state.toggles.belts;
    if (!this.swarmPoints.visible) {
      return;
    }

    const days = system.jdTT - 2451545.0;
    this.rebase(days);
    material.uniforms.uDays.value = days - this.epochDays;
    material.uniforms.uBlend.value = scale.blendAmount;
    material.uniforms.uHelioExp.value = scale.params.heliocentricExponent;
    material.uniforms.uSceneUnitKm.value = SCENE_UNIT_KM;
    material.uniforms.uPixelRatio.value = this.state.pixelRatio;
    // Dust, not paint: the belts should read as a haze you can see structure
    // through, not a solid torus that hides the planets behind it.
    material.uniforms.uOpacity.value = 0.5;
  }

  /** Advance every particle's mean anomaly to a new epoch near `days`, in double precision. */
  private rebase(days: number): void {
    const attribute = this.m0Attribute;
    if (!attribute || Math.abs(days - this.epochDays) <= REBASE_DAYS) {
      return;
    }
    this.epochDays = Math.round(days);
    const m0 = this.m0Now;
    const twoPi = Math.PI * 2;
    for (let i = 0; i < m0.length; i++) {
      const m = this.m0AtJ2000[i] + this.meanMotion[i] * this.epochDays;
      m0[i] = m - twoPi * Math.floor(m / twoPi);
    }
    attribute.needsUpdate = true;
  }

  resize(width: number, height: number): void {
    setViewport(this.swarmMaterial, width, height);
  }
}
