/** What the scene keeps per rendered body. */

import type { SimBody } from '../../core/system.ts';
import type { RingSpec } from '../../data/body-spec.ts';
import type { ReliefMap } from '../../data/generated/relief.ts';
import type { Group, Mesh, ShaderMaterial } from 'three';

export interface RingVisual {
  mesh: Mesh;
  material: ShaderMaterial;
  spec: RingSpec;
}

/** A cloud deck: a shell just above the ground, turning on its own. */
export interface CloudShell {
  mesh: Mesh;
  material: ShaderMaterial;
}

/** An atmosphere: a shell the shader marches through analytically. */
export interface AtmosphereShell {
  mesh: Mesh;
  material: ShaderMaterial;
  /**
   * Outer radius over the body's. The only constant part of the shell: its
   * scene radius moves with the explore/true blend, so it is applied per frame.
   */
  shellRatio: number;
}

export interface BodyVisual {
  body: SimBody;
  group: Group;
  mesh: Mesh;
  material: ShaderMaterial;
  clouds: CloudShell | null;
  /** Deck rotation relative to the crust, deg/day east. See `BodySpec`. */
  cloudDrift: number;
  atmosphere: AtmosphereShell | null;
  rings: RingVisual[];
  /** Currently selected level-of-detail index. */
  lod: number;
  /**
   * True when this body has no real imagery and is still showing its flat
   * placeholder. The procedural surface is synthesised on demand, once the body
   * is actually big enough on screen to show it.
   */
  pendingProcedural: boolean;
  /**
   * Published elevation grid for this body, once it has loaded. Null for the
   * great majority, which render as their reference ellipsoid.
   */
  relief: ReliefMap | null;
  /** Exaggeration to apply at explore scale; 1 leaves relief true.  */
  reliefExaggeration: number;
}

/**
 * A recycled mesh for promoted minor bodies. Its body is null until the slot is
 * first claimed; once released it keeps the last one, which is harmless since
 * a released slot is hidden and never updated.
 */
export type PromotionSlot = Omit<BodyVisual, 'body'> & { body: SimBody | null };

/**
 * Everything in a visual besides its body and its own mesh, as a body starts
 * out: no shells or rings, the middle level of detail, real imagery assumed,
 * and no relief until one loads.
 */
export function visualDefaults(): Omit<BodyVisual, 'body' | 'group' | 'mesh' | 'material'> {
  return {
    clouds: null,
    cloudDrift: 0,
    atmosphere: null,
    rings: [],
    lod: 1,
    pendingProcedural: false,
    relief: null,
    reliefExaggeration: 1,
  };
}
