import { bbox, clean, inside, lerp, segDist, signedDist, type P2, type Ring } from '../geom.ts';
import type { RoadDef, WorldData } from '../world.ts';
import { WORLD } from '../../shared/format.ts';
import { Track } from './path.ts';

/** Asphalt as signed distances, metres, positive inside: the shapes bake/ground.ts paints, so kerbs land on its edge. */
export interface RoadShape {
  box: [number, number, number, number];
  dist(x: number, z: number): number;
  /** Null for car parks. */
  road: RoadDef | null;
}
export const DRIVE = new Set(['expressway', 'primary', 'secondary', 'campus', 'service']);
export const PATHS = new Set(['footway', 'covered', 'cycleway', 'steps']);
export const atGrade = (r: RoadDef) => !r.bridge && !r.tunnel && !r.underground && !r.indoor;

/** The asphalt between two square road ends and the round kerb joining them: world.kerbReturns and island noses. */
export function kerbFills(world: WorldData): (RoadShape & { ring: P2[] })[] {
  const k = world.kerbReturns ?? [],
    tapers = world.kerbReturnTapers ?? [],
    owner: Record<number, RoadDef['kind']> = { 0: 'service', 1: 'campus', 2: 'primary', 3: 'expressway' },
    out: (RoadShape & { ring: P2[] })[] = [];
  for (let i = 0; i + 8 < k.length; i += 9) {
    const [ox, oz, R, ax, az, bx, bz, ca, cb] = k.slice(i, i + 9),
      det = ax * bz - az * bx,
      kind = owner[Math.max(ca, cb)];
    if (Math.abs(det) < 0.05) continue;
    // The square corner sits where both kerb lines, R from the centre, meet.
    const c = 1 + ax * bx + az * bz,
      P: [number, number] = [ox + ((ax + bx) * R) / c, oz + ((az + bz) * R) / c],
      pts: [number, number][] = [[ox, oz], P, [ox + ax * R, oz + az * R], [ox + bx * R, oz + bz * R]];
    const [x0, z0, x1, z1] = bbox(pts),
      a0 = Math.atan2(az, ax),
      turn = Math.atan2(det, ax * bx + az * bz),
      n = Math.max(3, Math.ceil(Math.abs(turn) / 0.15)),
      // Half a metre into both roads, so no seam reads as an edge.
      E = R + 0.5,
      ring: P2[] = Array.from({ length: n + 1 }, (_, j) => [ox + Math.cos(a0 + (turn * j) / n) * R, oz + Math.sin(a0 + (turn * j) / n) * R]);
    ring.push([ox + bx * E, oz + bz * E], [ox + ((ax + bx) * E) / c, oz + ((az + bz) * E) / c], [ox + ax * E, oz + az * E]);
    out.push({
      ring,
      box: [x0 - 0.5, z0 - 0.5, x1 + 0.5, z1 + 0.5],
      road: { id: `return-${i / 9}`, kind, pts, width: 0 },
      dist: (x, z) => {
        const dx = x - ox,
          dz = z - oz;
        if ((dx * bz - dz * bx) / det < 0 || (ax * dz - az * dx) / det < 0) return -Infinity;
        return Math.min(Math.hypot(dx, dz) - R, R + 0.5 - (dx * ax + dz * az), R + 0.5 - (dx * bx + dz * bz));
      },
    });
  }
  for (let i = 0; i + 5 < tapers.length; i += 6) {
    const [n, slope, pax, paz, pbx, pbz] = tapers.slice(i, i + 6),
      [ox, oz, R, ax, az, bx, bz] = k.slice(n * 9, n * 9 + 7);
    for (const [px, pz, nx, nz] of [
      [pax, paz, ax, az],
      [pbx, pbz, bx, bz],
    ]) {
      const t: [number, number] = [ox + nx * R, oz + nz * R],
        len = Math.hypot(px - t[0], pz - t[1]),
        back = len * slope + 0.2,
        ring = clean([t, [px, pz], [t[0] + nx * back, t[1] + nz * back]]);
      if (ring.length < 3) continue;
      out.push({
        ring,
        box: bbox(ring),
        road: { id: `nose-${i / 6}`, kind: 'primary', pts: [t], width: 0 },
        dist: (x, z) => signedDist(ring, x, z),
      });
    }
  }
  return out;
}

/** segDist without its Math.hypot: tracing asks this tens of millions of times. */
function capsule(a: P2, b: P2, half: number) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    L = dx * dx + dz * dz || 1;
  return (x: number, z: number) => {
    const px = x - a[0],
      pz = z - a[1],
      t = Math.max(0, Math.min(1, (px * dx + pz * dz) / L)),
      ex = px - t * dx,
      ez = pz - t * dz;
    return half - Math.sqrt(ex * ex + ez * ez);
  };
}

/**
 * Where two at-grade carriageways of different widths meet end to end (a lane drop / gain along a ramp, OSM splitting the
 * way where its lanes tag changes), the wider way's round end would bulge past the narrower one's kerbs. Instead the
 * wider way narrows linearly to the other's width over its last TAPER_PER_M x (half-width difference) metres, the
 * asphalt there drawn as `rings`. LTA SDRE14/8 RMS6 / RMS7 show tapers at expressway lane gains / drops but give no
 * ratio, so the 1:10 per side is a guess (low confidence). `taper` lists [from, to, half at from, half at to] per way,
 * metres along pts.
 */
const TAPER_PER_M = 10;
export interface Narrowing {
  /** What is left of the way at full width. */
  pts: P2[];
  rings: P2[][];
  taper: [number, number, number, number][];
}
const narrowCache = new WeakMap<WorldData, Map<RoadDef, Narrowing>>();
export function narrowings(world: WorldData): Map<RoadDef, Narrowing> {
  const hit = narrowCache.get(world);
  if (hit) return hit;
  const drive = world.roads.filter((r) => DRIVE.has(r.kind) && atGrade(r) && r.pts.length >= 2),
    key = (p: P2) => `${p[0]},${p[1]}`,
    ends = new Map<string, { r: RoadDef; start: boolean }[]>(),
    mids = new Set<string>();
  for (const r of drive) {
    r.pts.forEach((p, i) => i > 0 && i < r.pts.length - 1 && mids.add(key(p)));
    for (const start of [true, false]) {
      const k = key(start ? r.pts[0] : r.pts[r.pts.length - 1]);
      ends.set(k, [...(ends.get(k) ?? []), { r, start }]);
    }
  }
  // Heading away from the node, over the first ~5 m.
  const away = (r: RoadDef, start: boolean): P2 => {
    const pts = start ? r.pts : [...r.pts].reverse(),
      o = pts[0];
    let q = pts[1];
    for (const p of pts.slice(1)) {
      q = p;
      if (Math.hypot(p[0] - o[0], p[1] - o[1]) > 5) break;
    }
    const L = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1;
    return [(q[0] - o[0]) / L, (q[1] - o[1]) / L];
  };
  const cuts = new Map<RoadDef, { start: boolean; len: number; half: number }[]>();
  for (const [k, list] of ends) {
    if (list.length !== 2 || mids.has(k) || list[0].r === list[1].r) continue;
    const [a, b] = list,
      da = away(a.r, a.start),
      db = away(b.r, b.start);
    // Roughly one road carrying on (within 30 deg of straight).
    if (da[0] * db[0] + da[1] * db[1] > -Math.cos(Math.PI / 6) || Math.abs(a.r.width - b.r.width) < 0.3) continue;
    const [wide, narrow] = a.r.width > b.r.width ? [a, b] : [b, a],
      dh = (wide.r.width - narrow.r.width) / 2,
      len = Math.min(TAPER_PER_M * dh, 0.6 * new Track(wide.r.pts).length);
    if (len < 1) continue;
    cuts.set(wide.r, [...(cuts.get(wide.r) ?? []), { start: wide.start, len, half: narrow.r.width / 2 }]);
  }
  const out = new Map<RoadDef, Narrowing>();
  for (const [r, cs] of cuts) {
    const tr = new Track(r.pts),
      L = tr.length,
      hw = r.width / 2;
    let from = 0,
      to = L;
    const rings: P2[][] = [],
      taper: [number, number, number, number][] = [];
    for (const c of cs) {
      // s0 at full width, s1 at the node.
      const [s0, s1] = c.start ? [c.len, 0] : [L - c.len, L];
      if (c.start) from = Math.max(from, c.len);
      else to = Math.min(to, L - c.len);
      taper.push(c.start ? [0, c.len, c.half, hw] : [L - c.len, L, hw, c.half]);
      const n = Math.max(2, Math.ceil(c.len)),
        ss = Array.from({ length: n + 1 }, (_, i) => s0 + ((s1 - s0) * i) / n),
        half = (i: number) => hw + ((c.half - hw) * i) / n,
        left = ss.map((s, i) => tr.at(s, half(i))),
        right = ss.map((s, i) => tr.at(s, -half(i)));
      rings.push([...left, ...right.reverse()]);
    }
    if (to - from < 0.5) continue;
    out.set(r, { pts: tr.run(from, to), rings, taper });
  }
  narrowCache.set(world, out);
  return out;
}

export function carriageway(world: WorldData): RoadShape[] {
  const out: RoadShape[] = [],
    narrow = narrowings(world);
  for (const r of world.roads) {
    if (!DRIVE.has(r.kind) || !atGrade(r)) continue;
    const half = r.width / 2,
      nw = narrow.get(r),
      pts = nw?.pts ?? r.pts;
    for (const q of nw?.rings ?? []) {
      const ring = clean(q);
      if (ring.length >= 3) out.push({ box: bbox(ring), road: r, dist: (x, z) => signedDist(ring, x, z) });
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i],
        b = pts[i + 1],
        [x0, z0, x1, z1] = bbox([a, b]);
      out.push({
        box: [x0 - half, z0 - half, x1 + half, z1 + half],
        road: r,
        dist: capsule(a, b, half),
      });
    }
  }
  for (const l of world.landuse)
    if (l.kind === 'parking') {
      const ring = clean(l.poly);
      if (ring.length >= 3) out.push({ box: bbox(ring), road: null, dist: (x, z) => signedDist(ring, x, z) });
    }
  return [...out, ...kerbFills(world)];
}

/** Buckets boxes on a square grid, so point queries see only what is close. */
export class Grid<T> {
  private cells = new Map<number, T[]>();
  readonly size: number;
  constructor(size: number) {
    this.size = size;
  }
  add(box: readonly [number, number, number, number], v: T, pad = 0) {
    const s = this.size;
    for (let j = Math.floor((box[1] - pad) / s); j <= Math.floor((box[3] + pad) / s); j++)
      for (let i = Math.floor((box[0] - pad) / s); i <= Math.floor((box[2] + pad) / s); i++) {
        const k = j * 65536 + i,
          c = this.cells.get(k);
        if (c) c.push(v);
        else this.cells.set(k, [v]);
      }
  }
  at(x: number, z: number): readonly T[] {
    return this.cells.get(Math.floor(z / this.size) * 65536 + Math.floor(x / this.size)) ?? [];
  }
}

const BLOCK = 8,
  STEP = 0.5,
  /** Distances stay exact this far outside a shape. */
  REACH = 3;

export interface Outline {
  /** Closed rings with asphalt on the left of travel (the normal (dz, -dx) of an edge points away from it). */
  rings: P2[][];
  dist(x: number, z: number): number;
  /** The road whose asphalt reaches furthest over a point. */
  owner(x: number, z: number): RoadDef | null;
}

/** Where asphalt ends: the zero line of every road, junction, return and car park together, by marching squares. */
export function traceOutline(shapes: RoadShape[], near: (x: number, z: number, pad?: number) => boolean): Outline {
  const grid = new Grid<RoadShape>(BLOCK),
    blocks = new Set<number>();
  for (const s of shapes) {
    grid.add(s.box, s, REACH);
    for (let j = Math.floor((s.box[1] - 1) / BLOCK); j <= Math.floor((s.box[3] + 1) / BLOCK); j++)
      for (let i = Math.floor((s.box[0] - 1) / BLOCK); i <= Math.floor((s.box[2] + 1) / BLOCK); i++)
        if (near(i * BLOCK, j * BLOCK, BLOCK * 2)) blocks.add(j * 65536 + i);
  }
  const best = (x: number, z: number): [number, RoadShape | null] => {
    let d = -REACH,
      w: RoadShape | null = null;
    for (const s of grid.at(x, z)) {
      const v = s.dist(x, z);
      if (v > d) {
        d = v;
        w = s;
      }
    }
    return [d, w];
  };
  const dist = (x: number, z: number) => best(x, z)[0];
  // Edge crossings are keyed by grid edge, so neighbouring squares meet on the same point.
  const point = new Map<number, P2>(),
    next = new Map<number, number>(),
    n = BLOCK / STEP,
    f = new Float64Array((n + 1) * (n + 1)),
    W = (WORLD.size * 2) / STEP;
  for (const b of blocks) {
    const bj = Math.floor((b + 32768) / 65536),
      bi = b - bj * 65536,
      gi = bi * n,
      gj = bj * n;
    if (Math.abs(dist((bi + 0.5) * BLOCK, (bj + 0.5) * BLOCK)) > BLOCK * 0.75) continue;
    const close = grid.at((bi + 0.5) * BLOCK, (bj + 0.5) * BLOCK);
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        let d = -REACH;
        const x = (gi + i) * STEP,
          z = (gj + j) * STEP;
        for (let k = 0; k < close.length; k++) {
          const v = close[k].dist(x, z);
          if (v > d) d = v;
        }
        f[j * (n + 1) + i] = d;
      }
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const o = j * (n + 1) + i,
          inA = f[o] > 0;
        if (inA === f[o + 1] > 0 && inA === f[o + n + 2] > 0 && inA === f[o + n + 1] > 0) continue;
        const c = [f[o], f[o + 1], f[o + n + 2], f[o + n + 1]];
        const C: P2[] = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1],
        ];
        const cross: { key: number; leaves: boolean }[] = [];
        for (let k = 0; k < 4; k++) {
          const p = c[k],
            q = c[(k + 1) % 4];
          if (p > 0 === q > 0) continue;
          const a = C[k],
            e = C[(k + 1) % 4],
            ei = Math.min(a[0], e[0]) + gi + W / 2,
            ej = Math.min(a[1], e[1]) + gj + W / 2,
            key = (ej * W + ei) * 2 + (k % 2);
          if (!point.has(key)) {
            const t = p / (p - q);
            point.set(key, [(lerp(a[0], e[0], t) + gi) * STEP, (lerp(a[1], e[1], t) + gj) * STEP]);
          }
          cross.push({ key, leaves: p > 0 });
        }
        cross.forEach((s, k) => {
          if (s.leaves) next.set(s.key, cross[(k + 1) % cross.length].key);
        });
      }
  }
  const rings: P2[][] = [],
    left = new Set(next.keys());
  for (const start of next.keys()) {
    if (!left.has(start)) continue;
    const r: P2[] = [];
    let k: number | undefined = start;
    while (k !== undefined && left.delete(k)) {
      r.push(point.get(k)!);
      k = next.get(k);
    }
    if (r.length > 5) rings.push(tidy(r));
  }
  return { rings, dist, owner: (x, z) => best(x, z)[1]?.road ?? null };
}

/** Straight kerbs come out of the grid as thousands of collinear points. */
function tidy(r: P2[]): P2[] {
  const tol = 0.03,
    far = r.reduce((b, p, i) => (Math.hypot(p[0] - r[0][0], p[1] - r[0][1]) > Math.hypot(r[b][0] - r[0][0], r[b][1] - r[0][1]) ? i : b), 0),
    q = [...r, r[0]],
    keep = new Uint8Array(q.length),
    stack: [number, number][] = [
      [0, far],
      [far, r.length],
    ];
  keep[0] = keep[far] = 1;
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let m = -1,
      d = tol;
    for (let i = a + 1; i < b; i++) {
      const e = segDist(q[i][0], q[i][1], q[a], q[b]);
      if (e > d) {
        d = e;
        m = i;
      }
    }
    if (m > 0) {
      keep[m] = 1;
      stack.push([a, m], [m, b]);
    }
  }
  return r.filter((_, i) => keep[i]);
}

/** Answers "is this point inside a building?" quickly. Open canopies and raised parts do not count. */
export function footprints(world: WorldData): (x: number, z: number) => boolean {
  const g = new Grid<Ring>(32);
  for (const b of world.buildings) if (!b.openRoof && !b.minHeight && b.poly.length > 2) g.add(bbox(b.poly), b.poly);
  return (x, z) => g.at(x, z).some((r) => inside(r, x, z));
}
