/**
 * The procedural surface worker: synthesises albedo, relief and normal maps
 * off the main thread.
 *
 * One request in, one transferred pixel buffer out, tagged with the request's
 * id so the page can match them up.
 */

import type { ProceduralOptions, SurfacePixels } from './surface-pixels.ts';
import { surfacePixels } from './surface-pixels.ts';

export interface SurfaceRequest {
  id: number;
  opts: ProceduralOptions;
}

export interface SurfaceReply extends SurfacePixels {
  id: number;
}

self.addEventListener('message', (ev: MessageEvent<SurfaceRequest>) => {
  const { id, opts } = ev.data;
  const reply: SurfaceReply = { id, ...surfacePixels(opts) };
  self.postMessage(reply, {
    transfer: [reply.data.buffer, reply.relief.buffer, reply.normals.buffer],
  });
});
