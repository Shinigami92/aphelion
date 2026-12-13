/** Impact craters for procedural surfaces: where they fall, and how they mark the albedo. */

export interface Crater {
  /** Unit vector of the crater centre. */
  x: number;
  y: number;
  z: number;
  /** Angular radius, radians. */
  radius: number;
  depth: number;
  bright: number;
}

export function generateCraters(rng: () => number, count: number, maxAngular: number): Crater[] {
  const craters: Crater[] = [];
  for (let i = 0; i < count; i++) {
    // Uniform on the sphere.
    const u = rng() * 2 - 1;
    const phi = rng() * Math.PI * 2;
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    // Power-law size distribution: many small, few large.
    const t = Math.pow(rng(), 2.4);
    craters.push({
      x: s * Math.cos(phi),
      y: s * Math.sin(phi),
      z: u,
      radius: maxAngular * (0.06 + 0.94 * t),
      depth: 0.35 + rng() * 0.5,
      bright: 0.6 + rng() * 0.8,
    });
  }
  // Largest first so small craters overprint big ones, as in reality.
  craters.sort((a, b) => b.radius - a.radius);
  return craters;
}

/**
 * Longitude half-width of the cap at this latitude. Close to the poles a
 * small cap spans every longitude, so fall back to the whole row.
 */
function lonHalfSpan(cosLat: number, reach: number): number {
  if (cosLat < 1e-4 || reach >= Math.PI / 2) {
    return Math.PI;
  }
  const ratio = Math.sin(reach) / cosLat;
  return ratio >= 1 ? Math.PI : Math.asin(ratio) * 1.15;
}

/** One pixel's shade, `t` crater radii from the centre. */
function craterShade(
  value: number,
  t: number,
  cr: Crater,
  maxAngular: number,
  ejecta: number,
): number {
  if (t < 0.82) {
    // Floor: darkened, with a slight central peak for larger craters.
    const floor = 1 - cr.depth * 0.42 * (1 - t * 0.5);
    const peak = cr.radius > maxAngular * 0.45 && t < 0.16 ? 1.16 : 1;
    return value * floor * peak;
  }
  if (t < 1.06) {
    return value * (1 + 0.3 * cr.bright);
  }
  const f = 1 - (t - 1.06) / 1.04;
  return value * (1 + ejecta * cr.bright * f * f * 0.6);
}

/** The surface grid a crater is stamped into, with its column trig precomputed. */
interface Grid {
  shade: Float32Array;
  width: number;
  height: number;
  cosLon: Float64Array;
  sinLon: Float64Array;
}

function stampCrater(grid: Grid, cr: Crater, maxAngular: number, ejecta: number): void {
  const { shade, width, height, cosLon, sinLon } = grid;
  const reach = cr.radius * 2.1;
  // Compared against the dot product, so the arccosine is only taken for the
  // pixels the crater actually marks; most of its bounding box lies outside.
  const cosReach = Math.cos(reach);
  const latC = Math.asin(Math.max(-1, Math.min(1, cr.z)));
  let lonC = Math.atan2(cr.y, cr.x);
  if (lonC < 0) {
    lonC += Math.PI * 2;
  }

  const jOf = (lat: number): number => (0.5 - lat / Math.PI) * height - 0.5;
  const jStart = Math.max(0, Math.floor(jOf(Math.min(Math.PI / 2, latC + reach))));
  const jEnd = Math.min(height - 1, Math.ceil(jOf(Math.max(-Math.PI / 2, latC - reach))));

  for (let j = jStart; j <= jEnd; j++) {
    const lat = (0.5 - (j + 0.5) / height) * Math.PI;
    const cosLat = Math.cos(lat);
    const sinLat = Math.sin(lat);

    const halfSpan = lonHalfSpan(cosLat, reach);
    const iSpan = Math.min(width / 2, (halfSpan / (Math.PI * 2)) * width + 1);
    const iCentre = (lonC / (Math.PI * 2)) * width - 0.5;

    // Near the poles the span reaches all the way round, and the range below
    // would then cover a column or two twice and stamp them twice over.
    const first = Math.floor(iCentre - iSpan);
    const last = Math.min(Math.ceil(iCentre + iSpan), first + width - 1);
    for (let ii = first; ii <= last; ii++) {
      const i = ((ii % width) + width) % width;
      const dotp = cosLat * cosLon[i] * cr.x + cosLat * sinLon[i] * cr.y + sinLat * cr.z;
      // Far hemisphere, or beyond the crater's reach.
      if (dotp <= 0 || dotp < cosReach) {
        continue;
      }
      const ang = Math.acos(Math.min(1, dotp));

      const t = ang / cr.radius;
      const idx = j * width + i;
      shade[idx] = craterShade(shade[idx], t, cr, maxAngular, ejecta);
    }
  }
}

/**
 * Stamp the craters into `shade` — a darkened floor, a bright rim and a fading
 * ejecta blanket.
 *
 * Each crater touches only the pixels inside its own latitude/longitude
 * extent. Testing every crater against every pixel is O(pixels x craters) and
 * was by far the most expensive thing in the app; bounding them makes it
 * O(total crater area), which is a 5-10x saving at these sizes.
 */
export function stampCraters(
  shade: Float32Array,
  width: number,
  height: number,
  craters: ReadonlyArray<Crater>,
  maxAngular: number,
  ejecta: number,
): void {
  // Every crater reads the same columns: a sine and a cosine per pixel per
  // crater was most of the time a surface took to make.
  const cosLon = new Float64Array(width);
  const sinLon = new Float64Array(width);
  for (let i = 0; i < width; i++) {
    const lon = ((i + 0.5) / width) * Math.PI * 2;
    cosLon[i] = Math.cos(lon);
    sinLon[i] = Math.sin(lon);
  }
  const grid: Grid = { shade, width, height, cosLon, sinLon };
  for (const cr of craters) {
    stampCrater(grid, cr, maxAngular, ejecta);
  }
}
