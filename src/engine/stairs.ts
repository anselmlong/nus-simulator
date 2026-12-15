import type { WorldData } from '../types';

/**
 * Real stair flights for OSM highway=steps ways.
 *
 * The steps used to be drawn only as a draped ribbon on the DTM. Here each outdoor steps way
 * whose DTM profile rises at least two risers is split into level treads: tread k covers the
 * stretch of the way where the ground lies between level k-1 and level k, so the tread tops
 * never sit below the ramp (ceil quantisation) and the top tread meets the upper ground.
 * Shallow stretches become long landings. The rise comes from the 96 x 96 DTM (~23 m cells),
 * so riser counts are approximate (low confidence); OSM only says that the way is steps.
 */

export interface StairTread {
  /** centre */
  cx: number;
  cz: number;
  /** unit direction along the way */
  dx: number;
  dz: number;
  /** half length along the way, half width across it */
  hl: number;
  hw: number;
  /** tread top */
  y: number;
  /** bottom of the plinth (below the lowest ground under the tread) */
  yBot: number;
  /** index along its flight (for alternating shades) */
  k: number;
}

export interface StairFlight {
  id: string;
  treads: StairTread[];
}

const TARGET_RISE = 0.16;
const SAMPLE = 0.05;

function pip(px: number, pz: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export function planStairFlights(
  world: WorldData,
  height: (x: number, z: number) => number,
  lowHeight: (x: number, z: number) => number = height
): StairFlight[] {
  // Footprints of real buildings: steps mapped inside them are indoor stairs (skip).
  const fps = world.buildings
    .filter((b) => b.height >= 2.5 && b.poly.length >= 3)
    .map((b) => {
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const [x, z] of b.poly as [number, number][]) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minZ = Math.min(minZ, z);
        maxZ = Math.max(maxZ, z);
      }
      return { poly: b.poly as [number, number][], minX, maxX, minZ, maxZ };
    });
  const indoor = (x: number, z: number): boolean =>
    fps.some((f) => x >= f.minX && x <= f.maxX && z >= f.minZ && z <= f.maxZ && pip(x, z, f.poly));

  const flights: StairFlight[] = [];
  for (const r of world.roads) {
    if (r.kind !== 'steps' || r.bridge || r.tunnel || r.landmark || r.pts.length < 2) continue;
    const pts = r.pts;
    // cumulative arc length
    const segLen: number[] = [];
    let total = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      segLen.push(l);
      total += l;
    }
    if (total < 1) continue;
    // indoor test at a few points along the way
    let inside = 0;
    for (const f of [0.25, 0.5, 0.75]) {
      let s = f * total;
      let i = 0;
      while (i < segLen.length - 1 && s > segLen[i]) s -= segLen[i++];
      const t = segLen[i] > 0 ? s / segLen[i] : 0;
      if (indoor(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t)) inside++;
    }
    if (inside >= 2) continue;

    // Sample the ground profile
    type S = { x: number; z: number; h: number; seg: number };
    const samples: S[] = [];
    for (let i = 0; i < segLen.length; i++) {
      const n = Math.max(1, Math.ceil(segLen[i] / SAMPLE));
      for (let j = i === 0 ? 0 : 1; j <= n; j++) {
        const t = j / n;
        const x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t;
        const z = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t;
        samples.push({ x, z, h: height(x, z), seg: i });
      }
    }
    const h0 = samples[0].h;
    const h1 = samples[samples.length - 1].h;
    const rise = Math.abs(h1 - h0);
    const nRisers = Math.round(rise / TARGET_RISE);
    if (nRisers < 2) continue;
    const riser = rise / nRisers;
    // Quantise from the lower end so the level at the low end is the ground itself.
    const base = Math.min(h0, h1);
    const level = (h: number): number => Math.max(0, Math.ceil((h - base) / riser - 1e-4));

    const treads: StairTread[] = [];
    const halfW = Math.max(r.width, 2.2) / 2 + 0.06;
    let runStart = 0;
    const flush = (a: number, b: number): void => {
      // samples a..b inclusive share one level and one segment
      const lv = level(samples[a].h);
      if (lv === 0) return; // the landing at the bottom is the ground itself
      const sa = samples[a];
      const sb = samples[b];
      const seg = sa.seg;
      const dx0 = pts[seg + 1][0] - pts[seg][0];
      const dz0 = pts[seg + 1][1] - pts[seg][1];
      const dl = Math.hypot(dx0, dz0) || 1;
      const dx = dx0 / dl;
      const dz = dz0 / dl;
      // extend half a sample each way so treads butt together
      const ax = sa.x - (dx * SAMPLE) / 2;
      const az = sa.z - (dz * SAMPLE) / 2;
      const bx = sb.x + (dx * SAMPLE) / 2;
      const bz = sb.z + (dz * SAMPLE) / 2;
      let minH = Infinity;
      for (let k = a; k <= b; k++) minH = Math.min(minH, lowHeight(samples[k].x, samples[k].z));
      // side edges can sit lower on a cross-slope
      const ccx = (ax + bx) / 2;
      const ccz = (az + bz) / 2;
      minH = Math.min(minH, lowHeight(ccx - dz * halfW, ccz + dx * halfW), lowHeight(ccx + dz * halfW, ccz - dx * halfW));
      treads.push({
        cx: ccx,
        cz: ccz,
        dx,
        dz,
        hl: Math.hypot(bx - ax, bz - az) / 2,
        hw: halfW,
        y: base + lv * riser,
        yBot: minH - 0.35,
        k: lv,
      });
    };
    for (let i = 1; i < samples.length; i++) {
      if (level(samples[i].h) !== level(samples[runStart].h) || samples[i].seg !== samples[runStart].seg) {
        flush(runStart, i - 1);
        runStart = i;
      }
    }
    flush(runStart, samples.length - 1);
    if (treads.length) flights.push({ id: r.id, treads });
  }
  return flights;
}
