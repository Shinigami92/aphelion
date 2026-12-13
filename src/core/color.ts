/** Colour helpers shared by the canvas drawings and the DOM. */

/** A 0xRRGGBB number as a CSS hex colour. */
export function cssColor(rgb: number): string {
  return `#${(rgb & 0xffffff).toString(16).padStart(6, '0')}`;
}
