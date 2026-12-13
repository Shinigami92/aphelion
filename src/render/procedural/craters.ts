/** Impact craters for procedural surfaces: where they fall, which pixels they cover, and how they mark the albedo. */

export interface Crater {
  /** Unit vector of the crater centre. */
  x: number;
  y: number;
  z: number;
  /** Angular radius, radians. */
  radius: number;
  /** How fresh the crater is, 0.5-1: older ones are shallower and darker-rimmed. */
  depth: number;
  bright: number;
}

/**
 * Craters scattered uniformly over the sphere, largest first.
 *
 * Sizes follow the cumulative power law N(>r) ∝ r⁻² that cratered surfaces
 * show from Phobos to Mimas: every halving of size quadruples the count, so
 * each size class covers about the same area and a few basins sit among
 * thousands of pits. The smallest is kept to a few texels, below which a
 * crater is noise rather than a shape. The old uniform-ish spread gave a
 * hundred craters of much the same size, which read as polka dots.
 */
export function generateCraters(
  rng: () => number,
  count: number,
  maxAngular: number,
  minAngular: number,
): Crater[] {
  const craters: Crater[] = [];
  // Inverse CDF of a Pareto distribution of index 2, truncated at maxAngular.
  const span = 1 - (minAngular / maxAngular) ** 2;
  for (let i = 0; i < count; i++) {
    const u = rng() * 2 - 1;
    const phi = rng() * Math.PI * 2;
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    craters.push({
      x: s * Math.cos(phi),
      y: s * Math.sin(phi),
      z: u,
      radius: minAngular / Math.sqrt(1 - rng() * span),
      depth: 0.5 + rng() * 0.5,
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

const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/**
 * One pixel's albedo, `t` crater radii from the centre.
 *
 * Deliberately faint and smooth: the bowl and the rim are drawn by the relief
 * now, under the real light. Painting them as well, as hard-edged dark discs
 * ringed with bright halos, is what made the craters look like stickers.
 * Only the freshest keep a bright blanket, as young craters really do.
 */
export function craterShade(value: number, t: number, cr: Crater, ejecta: number): number {
  const floor = 1 - 0.08 * cr.depth * smoothstep(1.05, 0.75, t);
  const fresh = smoothstep(0.8, 1, cr.depth);
  // Faded out before the edge of the pixels a crater visits, so it ends softly.
  const blanket = Math.exp(-(((t - 1.05) / 0.35) ** 2)) * smoothstep(1.75, 1.45, t);
  return value * floor * (1 + ejecta * cr.bright * fresh * blanket * 0.35);
}

/** The surface grid a crater is visited on, with its column trig precomputed. */
export interface CraterGrid {
  width: number;
  height: number;
  cosLon: Float64Array;
  sinLon: Float64Array;
}

export function craterGrid(width: number, height: number): CraterGrid {
  // Every crater reads the same columns: a sine and a cosine per pixel per
  // crater was most of the time a surface took to make.
  const cosLon = new Float64Array(width);
  const sinLon = new Float64Array(width);
  for (let i = 0; i < width; i++) {
    const lon = ((i + 0.5) / width) * Math.PI * 2;
    cosLon[i] = Math.cos(lon);
    sinLon[i] = Math.sin(lon);
  }
  return { width, height, cosLon, sinLon };
}

/**
 * Call `visit` for every pixel within `reach` crater radii of the centre, with
 * the pixel's index and its distance from the centre in crater radii.
 *
 * Each crater touches only the pixels inside its own latitude/longitude
 * extent. Testing every crater against every pixel is O(pixels x craters) and
 * was by far the most expensive thing in the app; bounding them makes it
 * O(total crater area), which is a 5-10x saving at these sizes.
 */
export function visitCrater(
  grid: CraterGrid,
  cr: Crater,
  reach: number,
  visit: (idx: number, t: number) => void,
): void {
  const { width, height, cosLon, sinLon } = grid;
  const span = cr.radius * reach;
  // Compared against the dot product, so the arccosine is only taken for the
  // pixels the crater actually marks; most of its bounding box lies outside.
  const cosReach = Math.cos(span);
  const latC = Math.asin(Math.max(-1, Math.min(1, cr.z)));
  let lonC = Math.atan2(cr.y, cr.x);
  if (lonC < 0) {
    lonC += Math.PI * 2;
  }

  const jOf = (lat: number): number => (0.5 - lat / Math.PI) * height - 0.5;
  const jStart = Math.max(0, Math.floor(jOf(Math.min(Math.PI / 2, latC + span))));
  const jEnd = Math.min(height - 1, Math.ceil(jOf(Math.max(-Math.PI / 2, latC - span))));

  for (let j = jStart; j <= jEnd; j++) {
    const lat = (0.5 - (j + 0.5) / height) * Math.PI;
    const cosLat = Math.cos(lat);
    const sinLat = Math.sin(lat);

    const halfSpan = lonHalfSpan(cosLat, span);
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
      visit(j * width + i, Math.acos(Math.min(1, dotp)) / cr.radius);
    }
  }
}
