import type { RoadDef, WorldData } from './world.ts';
import {
  DRIVE_KIND,
  GREEN_KIND,
  GROUND_KIND_TEX,
  GROUND_TEX,
  LEAF,
  PAVE_KIND,
  sdfRange,
  tileOrigin,
  tileSize,
  WORLD,
} from '../shared/format.ts';
import { bbox, clamp, clean, dist2, edgeNormal, inside, lerp, segDist, type P2, type Ring } from './geom.ts';
import type { Occluders } from './occluders.ts';
import { Grid, kerbFills, narrowings } from './streets/outline.ts';
import type { Terrain } from './terrain.ts';

/**
 * Roads, paths and beds are not geometry. Each tile carries signed distances to their edges, and the ground shader
 * draws crisp kerbs, joints and lawn edges from them. Junctions merge by taking the max, nothing z-fights, and a
 * whole tile of ground is one draw call. A second, coarser map says what each surface is made of and which way its
 * joints run.
 */
type Channel = 0 | 1 | 2;
export interface SharedGroundShapes {
  count: number;
  /**
   * Per shape (META int32): type (0 line, 1 poly), channel, floatOffset, floatCount, kind (index into DRIVE_KIND,
   * PAVE_KIND or GREEN_KIND by channel), way the surface runs (0 to 255 for 0 to 180 degrees).
   */
  meta: SharedArrayBuffer;
  /** Packed floats: line=[x0,z0,x1,z1,ax,az,dx,dz,invL2,half], poly=[x0,z0,x1,z1,grow, then ax,az,bx,bz per edge, holes included]. */
  data: SharedArrayBuffer;
  /** CSR spatial grid over 16x16 LEAF cells. */
  bucketOff: SharedArrayBuffer;
  bucketIdx: SharedArrayBuffer;
}

const DRIVE = new Set(['expressway', 'primary', 'secondary', 'campus', 'service']);
const META = 6;

const wayOf = (a: P2, b: P2) => {
  const t = Math.atan2(b[1] - a[1], b[0] - a[0]) / Math.PI;
  return Math.round((t - Math.floor(t)) * 255);
};

/** Photos show red-brown brick on the footpaths beside these roads (docs/sources: grounds 5, central, fass, science). */
const BRICK_BESIDE = new Set([
  'Lower Kent Ridge Road',
  'Kent Ridge Crescent',
  'Kent Ridge Drive',
  'Arts Link',
  'Computing Drive',
  'Science Drive 2',
  'Science Drive 3',
  'Engineering Drive 1',
]);
/** Brick path between the kerb and the field, unmapped in OSM (planting-04): road ids and side (-1 is north). */
const KERBSIDE = { roads: ['w652569818', 'w652569819'], north: true, half: 1.1, from: 0.35 };
/** Dull red carriageway: road-03 and s17-03 at LT27, ventus-01 on Kent Ridge Drive. Its full extent is unknown. */
const RED: [name: string, x: number, z: number, r: number][] = [
  ['Lower Kent Ridge Road', 485, -93, 55],
  ['Kent Ridge Drive', -639, 131, 45],
];

/** Grey granite setts laid in fans: the University Hall drop-off loop (uhall-06). */
const SETTS = new Set(['w744601570', 'w744601571', 'w546382554', 'w526617897', 'w526617898', 'w644711336']);

const GRID_CELL = LEAF;
const GRID_N = WORLD.size / GRID_CELL;

function shapeDist(meta: Int32Array, data: Float32Array, si: number, x: number, z: number): number {
  const m = si * META,
    type = meta[m],
    off = meta[m + 2];
  if (type === 0) {
    const ax = data[off + 4],
      az = data[off + 5],
      dx = data[off + 6],
      dz = data[off + 7],
      invL2 = data[off + 8],
      half = data[off + 9];
    const t = clamp(((x - ax) * dx + (z - az) * dz) * invL2, 0, 1);
    return half - Math.hypot(x - ax - t * dx, z - az - t * dz);
  }
  const grow = data[off + 4],
    pStart = off + 5,
    pEnd = off + meta[m + 3];
  let inside = false,
    minD2 = Infinity;
  for (let i = pStart; i < pEnd; i += 4) {
    const xj = data[i],
      zj = data[i + 1],
      xi = data[i + 2],
      zi = data[i + 3];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    const dx = xi - xj,
      dz = zi - zj,
      l2 = dx * dx + dz * dz;
    const t = l2 ? clamp(((x - xj) * dx + (z - zj) * dz) / l2, 0, 1) : 0;
    const ex = x - xj - t * dx,
      ez = z - zj - t * dz;
    const d2 = ex * ex + ez * ez;
    if (d2 < minD2) minD2 = d2;
  }
  return (inside ? 1 : -1) * Math.sqrt(minD2) + grow;
}

/** Whether at least two fifths of a ring lie inside any of the others, by a 1 m sample. */
function mostlyIn(ring: Ring, others: Ring[]): boolean {
  const [x0, z0, x1, z1] = bbox(ring);
  let all = 0,
    hit = 0;
  for (let x = x0; x < x1; x++)
    for (let z = z0; z < z1; z++)
      if (inside(ring, x, z)) {
        all++;
        if (others.some((r) => inside(r, x, z))) hit++;
      }
  return hit > all * 0.4;
}

/** A paved area: stone slabs unless it says otherwise. */
export type Paving = Ring | { ring: Ring; kind: keyof typeof PAVE_KIND };
export interface GroundInput {
  paving: Paving[];
  beds: Ring[];
  strips: [P2, P2, number][];
  /** Where modules take the trees away: a wood that is mostly cleared is lawn, not forest floor. */
  cleared: Ring[];
  /** Building ids a module replaces: their aprons do not grow past the footprint. */
  owned: ReadonlyMap<string, unknown>;
}

export class GroundShapes {
  readonly shared: SharedGroundShapes;
  private meta: Int32Array;
  private data: Float32Array;
  private bucketOff: Int32Array;
  private bucketIdx: Int32Array;
  private seen: Uint32Array;
  private stamp = 0;

  constructor(shared: SharedGroundShapes) {
    this.shared = shared;
    this.meta = new Int32Array(shared.meta);
    this.data = new Float32Array(shared.data);
    this.bucketOff = new Int32Array(shared.bucketOff);
    this.bucketIdx = new Int32Array(shared.bucketIdx);
    this.seen = new Uint32Array(shared.count);
  }

  static build(world: WorldData, o: GroundInput): GroundShapes {
    const metaList: number[] = [];
    const dataList: number[] = [];
    const line = (ch: Channel, kind: (at: P2) => number, pts: Ring, half: number) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i],
          b = pts[i + 1],
          dx = b[0] - a[0],
          dz = b[1] - a[1],
          l2 = dx * dx + dz * dz;
        const [x0, z0, x1, z1] = bbox([a, b]);
        metaList.push(0, ch, dataList.length, 10, kind(a), wayOf(a, b));
        dataList.push(x0 - half, z0 - half, x1 + half, z1 + half, a[0], a[1], dx, dz, l2 > 1e-9 ? 1 / l2 : 0, half);
      }
    };
    const poly = (ch: Channel, kind: number, ring: Ring, grow = 0, holes: readonly Ring[] = [], r: Ring = clean(ring)) => {
      if (r.length < 3) return;
      const rings = [r, ...holes.map((h) => clean(h)).filter((h) => h.length > 2)],
        [x0, z0, x1, z1] = bbox(r),
        next = (i: number) => r[(i + 1) % r.length];
      let long = 0;
      for (let i = 1; i < r.length; i++) if (dist2(r[i], next(i)) > dist2(r[long], next(long))) long = i;
      const edges = rings.reduce((n, q) => n + q.length, 0);
      metaList.push(1, ch, dataList.length, 5 + edges * 4, kind, wayOf(r[long], next(long)));
      dataList.push(x0 - grow, z0 - grow, x1 + grow, z1 + grow, grow);
      for (const q of rings)
        q.forEach((p, i) => {
          const n = q[(i + 1) % q.length];
          dataList.push(p[0], p[1], n[0], n[1]);
        });
    };

    const { asphalt, carpark, red, setts } = DRIVE_KIND,
      { concrete, brick, stone, apron } = PAVE_KIND,
      { forest, bed, turf } = GREEN_KIND;
    const lined = world.roads.filter((r) => r.name && BRICK_BESIDE.has(r.name));
    const byBrick = (r: RoadDef) => {
      const m = r.pts[r.pts.length >> 1],
        q: P2 = r.pts.length > 2 ? m : [(r.pts[0][0] + m[0]) / 2, (r.pts[0][1] + m[1]) / 2];
      return lined.some((l) => l.pts.some((p, i) => i > 0 && segDist(q[0], q[1], l.pts[i - 1], p) < l.width / 2 + 7));
    };
    const solidB = new Grid<{ poly: Ring; holes: Ring[] }>(32);
    for (const b of world.buildings) {
      if (b.openRoof || b.minHeight || b.partsOnly || b.pilotis) continue;
      const r = clean(b.poly);
      if (r.length < 3) continue;
      solidB.add(bbox(r), { poly: r, holes: (b.holes ?? []).map((h) => clean(h)).filter((h) => h.length > 2) });
    }
    const inSolid = (x: number, z: number) =>
      solidB.at(x, z).some((b) => inside(b.poly, x, z) && !b.holes.some((h) => inside(h, x, z)));
    const clipOutdoor = (pts: Ring): Ring[] => {
      let inN = 0,
        tot = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i],
          b = pts[i + 1],
          steps = Math.max(1, Math.ceil(dist2(a, b)));
        for (let k = 0; k <= steps; k++) {
          tot++;
          if (inSolid(lerp(a[0], b[0], k / steps), lerp(a[1], b[1], k / steps))) inN++;
        }
      }
      if (!inN) return [pts];
      // Indoor corridor (e.g. OSM footways mapped inside buildings without indoor=yes): skip painting outdoor ribbon.
      if (inSolid(pts[0][0], pts[0][1]) && inSolid(pts[pts.length - 1][0], pts[pts.length - 1][1]) && inN / tot >= 0.7)
        return [];
      const runs: P2[][] = [[]];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i],
          b = pts[i + 1],
          L = dist2(a, b),
          steps = Math.max(1, Math.ceil(L / 0.5));
        let segIn = 0;
        for (let k = 0; k <= steps; k++)
          if (inSolid(lerp(a[0], b[0], k / steps), lerp(a[1], b[1], k / steps))) segIn++;
        if (!segIn) {
          const cur = runs[runs.length - 1];
          if (!cur.length) cur.push(a);
          cur.push(b);
          continue;
        }
        if (segIn === steps + 1) {
          if (runs[runs.length - 1].length) runs.push([]);
          continue;
        }
        let openStart: P2 | null = null,
          lastOut: P2 | null = null;
        for (let k = 0; k <= steps; k++) {
          const p: P2 = [lerp(a[0], b[0], k / steps), lerp(a[1], b[1], k / steps)];
          if (!inSolid(p[0], p[1])) {
            if (!openStart) openStart = p;
            lastOut = p;
          } else if (openStart && lastOut) {
            const cur = runs[runs.length - 1];
            if (!cur.length || dist2(cur[cur.length - 1], openStart) > 0.05) cur.push(openStart);
            if (dist2(openStart, lastOut) > 0.05) cur.push(lastOut);
            runs.push([]);
            openStart = lastOut = null;
          }
        }
        if (openStart && lastOut) {
          const cur = runs[runs.length - 1];
          if (!cur.length || dist2(cur[cur.length - 1], openStart) > 0.05) cur.push(openStart);
          if (dist2(openStart, lastOut) > 0.05) cur.push(lastOut);
        }
      }
      return runs.filter((run) => run.length > 1 && dist2(run[0], run[run.length - 1]) > 0.25);
    };
    const isRed = (r: RoadDef, a: P2) => RED.some(([n, x, z, d]) => n === r.name && dist2(a, [x, z]) < d);
    const narrow = narrowings(world);
    for (const r of world.roads) {
      if (r.bridge || r.tunnel || r.underground || r.indoor) continue;
      if (DRIVE.has(r.kind)) {
        const nw = narrow.get(r);
        line(0, (a) => (SETTS.has(r.id) ? setts : isRed(r, a) ? red : asphalt), nw?.pts ?? r.pts, r.width / 2);
        for (const q of nw?.rings ?? []) poly(0, isRed(r, q[0]) ? red : asphalt, q);
      } else {
        const k = r.surface === 'brick' || (!r.surface && r.kind !== 'steps' && byBrick(r)) ? brick : concrete;
        const outdoor = r.kind === 'steps' ? [r.pts] : clipOutdoor(r.pts);
        for (const seg of outdoor) line(1, () => k, seg, r.width / 2);
      }
      if (KERBSIDE.roads.includes(r.id)) {
        const off = r.width / 2 + KERBSIDE.from + KERBSIDE.half;
        const pts = r.pts.map((p, i): P2 => {
          const n = edgeNormal(r.pts[Math.max(0, i - 1)], r.pts[Math.max(1, i)]),
            s = n[1] < 0 === KERBSIDE.north ? 1 : -1;
          return [p[0] + n[0] * off * s, p[1] + n[1] * off * s];
        });
        line(1, () => brick, pts, KERBSIDE.half);
      }
    }
    for (const f of kerbFills(world)) {
      // `clean` sees each point of a small arc as nearly in line with the next two and drops them all, which leaves a
      // sliver of asphalt behind the kerb. On the blunt tip of an island that is right: the traced kerb cuts across too.
      const tip = !!f.road && f.road.id.startsWith('corner-') && dist2(f.ring[0], f.road.pts[0]) < 0.6;
      const kind = f.joins?.some((r) => SETTS.has(r.id)) ? setts : f.joins?.length && f.joins.every((r) => isRed(r, f.ring[0])) ? red : asphalt;
      poly(0, kind, f.ring, 0, [], tip ? clean(f.ring) : f.ring);
    }
    for (const l of world.landuse) {
      if (l.kind === 'parking') poly(0, carpark, l.poly);
      else if (l.kind === 'plaza') poly(1, stone, l.poly);
      else if (l.kind === 'forest' && !mostlyIn(l.poly, o.cleared)) poly(2, forest, l.poly, 0, l.holes);
      else if (l.kind === 'pitch') poly(2, turf, l.poly, 0, l.holes);
    }
    for (const b of world.buildings)
      if (!b.openRoof && !b.minHeight && !b.partsOnly) poly(1, apron, b.poly, o.owned.has(b.id) ? 0 : 1.2);
    for (const p of o.paving) 'ring' in p ? poly(1, PAVE_KIND[p.kind], p.ring) : poly(1, stone, p);
    o.beds.forEach((p) => poly(2, bed, p));
    o.strips.forEach(([a, b, half]) => line(2, () => bed, [a, b], half));

    const count = metaList.length / META;
    const metaBuf = new SharedArrayBuffer(Math.max(4, metaList.length * 4));
    const dataBuf = new SharedArrayBuffer(Math.max(4, dataList.length * 4));
    const meta = new Int32Array(metaBuf);
    meta.set(metaList);
    const data = new Float32Array(dataBuf);
    data.set(dataList);

    const buckets: number[][] = Array.from({ length: GRID_N * GRID_N }, () => []);
    const pad = sdfRange(3) + 2;
    let totalIdx = 0;
    for (let si = 0; si < count; si++) {
      const off = meta[si * META + 2];
      const i0 = clamp(Math.floor((data[off] - pad - WORLD.minX) / GRID_CELL), 0, GRID_N - 1);
      const i1 = clamp(Math.floor((data[off + 2] + pad - WORLD.minX) / GRID_CELL), 0, GRID_N - 1);
      const j0 = clamp(Math.floor((data[off + 1] - pad - WORLD.minZ) / GRID_CELL), 0, GRID_N - 1);
      const j1 = clamp(Math.floor((data[off + 3] + pad - WORLD.minZ) / GRID_CELL), 0, GRID_N - 1);
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          buckets[j * GRID_N + i].push(si);
          totalIdx++;
        }
    }
    const bucketOffBuf = new SharedArrayBuffer((GRID_N * GRID_N + 1) * 4);
    const bucketIdxBuf = new SharedArrayBuffer(Math.max(4, totalIdx * 4));
    const bucketOff = new Int32Array(bucketOffBuf);
    const bucketIdx = new Int32Array(bucketIdxBuf);
    let cur = 0;
    for (let b = 0; b < buckets.length; b++) {
      bucketOff[b] = cur;
      const list = buckets[b];
      for (let k = 0; k < list.length; k++) bucketIdx[cur++] = list[k];
    }
    bucketOff[buckets.length] = cur;

    return new GroundShapes({ count, meta: metaBuf, data: dataBuf, bucketOff: bucketOffBuf, bucketIdx: bucketIdxBuf });
  }

  /** Shapes that may touch a square, in the order they were added. */
  private touching(ox: number, oz: number, size: number, pad: number): number[] {
    const cell = (v: number, o: number) => clamp(Math.floor((v - o) / GRID_CELL), 0, GRID_N - 1),
      mark = ++this.stamp,
      out: number[] = [];
    for (let gz = cell(oz - pad, WORLD.minZ); gz <= cell(oz + size + pad, WORLD.minZ); gz++)
      for (let gx = cell(ox - pad, WORLD.minX); gx <= cell(ox + size + pad, WORLD.minX); gx++) {
        const k = gz * GRID_N + gx;
        for (let i = this.bucketOff[k]; i < this.bucketOff[k + 1]; i++) {
          const s = this.bucketIdx[i];
          if (this.seen[s] === mark) continue;
          this.seen[s] = mark;
          out.push(s);
        }
      }
    return out.sort((a, b) => a - b);
  }

  /**
   * R: drive, pave and green kinds, two bits each. G: which way the paving runs. Read without filtering, so each value
   * is carried a little past its shape's edge.
   */
  kinds(level: number, ix: number, iz: number): Uint8Array {
    const n = GROUND_KIND_TEX,
      [ox, oz] = tileOrigin(level, ix, iz),
      step = tileSize(level) / n,
      pad = step * 1.5 + 0.5,
      best = new Float32Array(n * n * 3).fill(-pad),
      out = new Uint8Array(n * n * 2);
    const { meta, data } = this;
    for (const s of this.touching(ox, oz, tileSize(level), pad)) {
      const m = s * META,
        ch = meta[m + 1],
        box = meta[m + 2],
        kind = meta[m + 4];
      const i0 = Math.max(0, Math.floor((data[box] - pad - ox) / step)),
        i1 = Math.min(n - 1, Math.ceil((data[box + 2] + pad - ox) / step)),
        j0 = Math.max(0, Math.floor((data[box + 1] - pad - oz) / step)),
        j1 = Math.min(n - 1, Math.ceil((data[box + 3] + pad - oz) / step));
      // One distance per 8 x 8 block settles most texels: far outside is untouched, far inside one value will do.
      const B = 8,
        half = (B / 2) * step * 1.5;
      for (let bj = j0 & ~7; bj <= j1; bj += B)
        for (let bi = i0 & ~7; bi <= i1; bi += B) {
          const c = shapeDist(meta, data, s, ox + (bi + B / 2) * step, oz + (bj + B / 2) * step);
          if (c < -pad - half) continue;
          for (let j = bj; j < bj + B; j++)
            for (let i = bi; i < bi + B; i++) {
              const k = j * n + i,
                b = k * 3 + ch,
                d = c > half ? c : shapeDist(meta, data, s, ox + (i + 0.5) * step, oz + (j + 0.5) * step);
              if (d <= best[b]) continue;
              best[b] = d;
              out[k * 2] = (out[k * 2] & ~(3 << (ch * 2))) | (kind << (ch * 2));
              if (ch === 1) out[k * 2 + 1] = meta[m + 5];
            }
        }
    }
    return out;
  }
  /** Row-delta filtered planes, ready to deflate. */
  texture(level: number, ix: number, iz: number, terrain: Terrain, occ: Occluders): Uint8Array {
    const n = GROUND_TEX,
      [ox, oz] = tileOrigin(level, ix, iz),
      size = tileSize(level),
      step = size / (n - 1),
      R = sdfRange(level),
      invR = 127.5 / R;
    const out = new Uint8Array(n * n * 4);
    const B = 8,
      reach = R + (B / 2) * step * 1.5;
    const meta = this.meta,
      data = this.data;

    for (const si of this.touching(ox, oz, size, R)) {
      const m = si * META,
        ch = meta[m + 1],
        off = meta[m + 2];
      const i0 = Math.ceil((data[off] - R - ox) / step),
        i1 = Math.floor((data[off + 2] + R - ox) / step),
        j0 = Math.ceil((data[off + 1] - R - oz) / step),
        j1 = Math.floor((data[off + 3] + R - oz) / step);
      if (i1 < 0 || j1 < 0 || i0 >= n || j0 >= n) continue;
      const base = ch * n * n;
      const bj0 = Math.max(0, j0) & ~7,
        bj1 = Math.min(n - 1, j1),
        bi0 = Math.max(0, i0) & ~7,
        bi1 = Math.min(n - 1, i1);
      for (let bj = bj0; bj <= bj1; bj += B)
        for (let bi = bi0; bi <= bi1; bi += B) {
          const c = shapeDist(meta, data, si, ox + (bi + B / 2) * step, oz + (bj + B / 2) * step);
          if (c < -reach) continue;
          if (c > reach) {
            for (let j = bj; j < bj + B; j++) {
              const row = base + j * n;
              for (let i = bi; i < bi + B; i++) out[row + i] = 255;
            }
            continue;
          }
          for (let j = bj; j < bj + B; j++) {
            const row = base + j * n,
              wz = oz + j * step;
            for (let i = bi; i < bi + B; i++) {
              const k = row + i;
              if (out[k] === 255) continue;
              const v = Math.round(clamp(127.5 + shapeDist(meta, data, si, ox + i * step, wz) * invR, 0, 255));
              if (v > out[k]) out[k] = v;
            }
          }
        }
    }

    // Sky visibility varies slowly: evaluate every 8 texels (2.5 m at L0, matching GROUND_CELL) and interpolate.
    const q = 8,
      m = Math.ceil(n / q) + 1,
      ao = new Float32Array(m * m);
    for (let j = 0; j < m; j++) {
      const z = oz + j * q * step;
      for (let i = 0; i < m; i++) {
        const x = ox + i * q * step;
        ao[j * m + i] = occ.visibility([x, terrain.at(x, z), z], [0, 1, 0], true);
      }
    }
    const aoBase = 3 * n * n;
    for (let j = 0; j < n; j++) {
      const v = j / q,
        b = v | 0,
        t = v - b,
        row = aoBase + j * n,
        bm = b * m;
      for (let i = 0; i < n; i++) {
        const u = i / q,
          a = u | 0,
          s = u - a,
          k = bm + a;
        out[row + i] = Math.round(
          255 * ((ao[k] * (1 - s) + ao[k + 1] * s) * (1 - t) + (ao[k + m] * (1 - s) + ao[k + m + 1] * s) * t),
        );
      }
    }
    for (let c = 0; c < 4; c++)
      for (let j = 0; j < n; j++) {
        let p = 0;
        const row = c * n * n + j * n;
        for (let i = 0; i < n; i++) {
          const k = row + i,
            v = out[k];
          out[k] = v - p;
          p = v;
        }
      }
    return out;
  }
}
