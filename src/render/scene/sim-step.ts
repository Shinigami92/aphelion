/**
 * Following the simulation clock with effects that must not jump with it.
 *
 * The clouds and the ring particles both move with simulated time, but a
 * date jump or a fast-forward would spin them into a blur. So each follows the
 * clock frame to frame and caps how far it may move per real second.
 */

/** Tracks the simulation date between frames. */
export class SimClockFollower {
  private last: number | null = null;

  /** Simulated days since the previous call; nothing on the first. */
  advance(jdTT: number): number {
    const previous = this.last;
    this.last = jdTT;
    return previous === null ? 0 : jdTT - previous;
  }
}

/** Clamp a frame's step to `maxPerSecond` times the frame's real duration. */
export function limitStep(step: number, maxPerSecond: number, dt: number): number {
  const limit = maxPerSecond * Math.max(dt, 1e-4);
  return Math.max(-limit, Math.min(limit, step));
}
