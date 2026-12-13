/** The rotation every Keplerian position and velocity goes through. */

/** The perifocal frame in the reference plane: P toward periapsis, Q a quarter turn on. */
export interface PerifocalAxes {
  px: number;
  py: number;
  pz: number;
  qx: number;
  qy: number;
  qz: number;
}

const axes: PerifocalAxes = { px: 0, py: 0, pz: 0, qx: 0, qy: 0, qz: 0 };

/**
 * The rotation from the orbit's own plane into the reference plane, by
 * argument of periapsis, inclination and node. Shared, and overwritten by the
 * next call: every caller is on a per-frame path for hundreds of bodies.
 */
export function perifocalAxes(argPeri: number, node: number, i: number): PerifocalAxes {
  const cosW = Math.cos(argPeri);
  const sinW = Math.sin(argPeri);
  const cosO = Math.cos(node);
  const sinO = Math.sin(node);
  const cosI = Math.cos(i);
  const sinI = Math.sin(i);
  axes.px = cosW * cosO - sinW * sinO * cosI;
  axes.py = cosW * sinO + sinW * cosO * cosI;
  axes.pz = sinW * sinI;
  axes.qx = -sinW * cosO - cosW * sinO * cosI;
  axes.qy = -sinW * sinO + cosW * cosO * cosI;
  axes.qz = cosW * sinI;
  return axes;
}
