/**
 * The procedural surface worker: synthesises albedo maps off the main thread.
 *
 * One request in, one transferred pixel buffer out, tagged with the request's
 * id so the page can match them up.
 */

import type { ProceduralOptions } from './surface-pixels.ts';
import { surfacePixels } from './surface-pixels.ts';

export interface SurfaceRequest {
  id: number;
  opts: ProceduralOptions;
}

export interface SurfaceReply {
  id: number;
  data: Uint8Array;
  width: number;
  height: number;
}

self.addEventListener('message', (ev: MessageEvent<SurfaceRequest>) => {
  const { id, opts } = ev.data;
  const { data, width, height } = surfacePixels(opts);
  const reply: SurfaceReply = { id, data, width, height };
  self.postMessage(reply, { transfer: [data.buffer] });
});
