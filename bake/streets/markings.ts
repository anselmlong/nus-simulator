import { surf, type Builder } from '../builder.ts';
import { area, bbox, clean, dist2, inside, obb, segDist, type P2, type Ring } from '../geom.ts';
import type { Terrain } from '../terrain.ts';
import type { RoadDef, WorldData } from '../world.ts';
import { line, patch } from './drape.ts';
import { atGrade, DRIVE, Grid, narrowings, PATHS } from './outline.ts';
import { Track, without } from './path.ts';

const white = surf('paint', '#dedcd2'),
  yellow = surf('paint', '#dcaa35');

/** LTA SDRE14/8/RMS1-3 and SDRE14/11/BUS1, metres. */
const LANE = 0.1,
  CENTRE = 0.15,
  /** Centres of the two 0.1 m lines, 0.4 m off the kerb and 0.15 m apart. */
  KERB_LINES = [0.45, 0.7],
  BUS_BOX = 3.0,
  BUS_BAR = 0.6;

type Span = [number, number];

/** Stretches of `r` that lie on another road: paint stops at a junction mouth. */
function junctions(r: RoadDef, tr: Track, grid: Grid<{ r: RoadDef; a: P2; b: P2 }>, ends: Map<string, number>): Span[] {
  const cuts: Span[] = [],
    rank = (k: RoadDef) => (k.kind === 'service' ? 0 : 1),
    key = (p: P2) => `${p}`,
    mine = [key(r.pts[0]), key(r.pts[r.pts.length - 1])];
  let from = -1;
  const step = 0.5;
  for (let s = 0; s <= tr.length + step; s += step) {
    const q = Math.min(s, tr.length),
      [x, z] = tr.at(q),
      d = tr.dir(q);
    const hit =
      s <= tr.length &&
      grid.at(x, z).some((o) => {
        if (o.r === r || rank(o.r) < rank(r)) return false;
        const L = dist2(o.a, o.b) || 1,
          cos = Math.abs((d[0] * (o.b[0] - o.a[0]) + d[1] * (o.b[1] - o.a[1])) / L);
        if (cos > 0.85 || segDist(x, z, o.a, o.b) > o.r.width / 2) return false;
        // The next way of the same bend is not a junction.
        return ![key(o.r.pts[0]), key(o.r.pts[o.r.pts.length - 1])].some((e) => mine.includes(e) && ends.get(e) === 2);
      });
    if (hit && from < 0) from = q;
    if (!hit && from >= 0) {
      cuts.push([from - 0.5, q + 0.5]);
      from = -1;
    }
  }
  return cuts;
}

/** Lane, edge and centre lines of one way over the given spans, handed to `put` as paths with a width. */
export function laneLines(r: RoadDef, tr: Track, spans: readonly Span[], put: (path: P2[], width: number) => void) {
  const fast = r.kind === 'expressway',
    n = r.lanes ?? 0,
    // LTA 2018: 3.2 m inner lanes, 3.5 m kerb lanes on expressways; urban kerb lanes share what is left.
    span = fast && n ? 3.5 + 3.2 * (n - 1) : r.width,
    margin = Math.max(0, r.width - span),
    mL = r.hardShoulder ? margin : margin / 2,
    kerb = fast ? 3.5 : n > 1 ? (span - 3.2 * (n - 2)) / 2 : span,
    /** Metres from the left kerb to metres left of the centre line. */
    left = (s: number) => r.width / 2 - s,
    dashes = (s: number, at: readonly Span[], mark: number, gap: number, width: number) => {
      for (const [a, e] of at) for (let q = Math.ceil(a / (mark + gap)) * (mark + gap); q + mark <= e; q += mark + gap) put(tr.run(q, q + mark, left(s)), width);
    };
  if (fast) for (const s of [mL, mL + span]) for (const [x, y] of spans) put(tr.run(x, y, left(s)), CENTRE);
  const two = r.twoWay || (!n && !fast),
    nL = two ? (r.lanesLeft ?? Math.max(1, Math.floor(n / 2))) : n,
    nR = two ? Math.max(1, n - nL) : 0,
    [mark, gap] = fast ? [2, 10] : [2, 4];
  for (let k = 0; k < nL - 1; k++) dashes(mL + kerb + 3.2 * k, spans, mark, gap, LANE);
  for (let k = 0; k < nR - 1; k++) dashes(mL + span - kerb - 3.2 * k, spans, mark, gap, LANE);
  if (!two || r.width <= 5 || n === 1) return;
  const c = n > 1 ? mL + kerb + 3.2 * (nL - 1) : r.width / 2,
    solid = (r.centreLineRuns ?? []) as Span[];
  for (const [x, y] of spans) for (const [p, q] of solid) put(tr.run(Math.max(x, p), Math.min(y, q), left(c)), CENTRE);
  dashes(c, spans.flatMap(([x, y]) => without(x, y, solid)), 2.75, 2.75, CENTRE);
}

export function markings(b: Builder, world: WorldData, t: Terrain, near: (x: number, z: number, pad?: number) => boolean, keep: ReadonlyMap<string, Span[]>) {
  const roads = world.roads.filter((r) => DRIVE.has(r.kind) && atGrade(r)),
    grid = new Grid<{ r: RoadDef; a: P2; b: P2 }>(16),
    ends = new Map<string, number>(),
    narrow = narrowings(world);
  for (const r of roads) {
    for (let i = 0; i < r.pts.length - 1; i++) grid.add(bbox([r.pts[i], r.pts[i + 1]]), { r, a: r.pts[i], b: r.pts[i + 1] }, r.width / 2);
    for (const p of [r.pts[0], r.pts[r.pts.length - 1]]) ends.set(`${p}`, (ends.get(`${p}`) ?? 0) + 1);
  }
  for (const r of roads) {
    if (r.kind === 'service' || !r.pts.some((p) => near(p[0], p[1]))) continue;
    const tr = new Track(r.pts);
    if (tr.length < 1) continue;
    const left = (s: number) => r.width / 2 - s,
      tapers = narrow.get(r)?.taper ?? [],
      junction = [...junctions(r, tr, grid, ends), ...(keep.get(r.id) ?? [])];
    laneLines(r, tr, without(0, tr.length, [...junction, ...tapers.map(([p, q]): Span => [p, q])]), (path, width) => line(b, t, path, width, white));
    if (r.kind === 'expressway') for (const tp of tapers) taperEdges(r, tr, tp, without(tp[0], tp[1], junction), (path, width) => line(b, t, path, width, white));
    const boxes = r.busBoxes ?? [];
    if (r.kind === 'campus')
      for (const side of [0, 1]) {
        const cuts = [...(keep.get(r.id) ?? []).map(([p, q]) => [side, p, q]), ...tapers.map(([p, q]) => [side, p, q]), ...(r.yellowGaps ?? []), ...boxes].filter((g) => g[0] === side).map((g): Span => [g[1], g[2]]);
        for (const [x, y] of without(0, tr.length, cuts))
          for (const off of KERB_LINES) line(b, t, tr.run(x, y, left(side ? r.width - off : off)), 0.1, yellow, 1);
      }
    for (const [side, from, to] of boxes) busBox(b, t, r, tr, side, from, to);
  }
  returns(b, world, t, near);
  bays(b, world, t, near);
}

/** Expressway edge lines along a narrowing (outline.ts narrowings): each keeps its inset from the tapering kerb. */
function taperEdges(r: RoadDef, tr: Track, [a, e, ha, he]: [number, number, number, number], spans: readonly Span[], put: (path: P2[], width: number) => void) {
  const n = r.lanes ?? 0,
    span = n ? 3.5 + 3.2 * (n - 1) : r.width,
    margin = Math.max(0, r.width - span),
    mL = r.hardShoulder ? margin : margin / 2,
    insets = [mL, r.width - mL - span],
    half = (s: number) => ha + ((he - ha) * (s - a)) / (e - a || 1);
  for (const [x, y] of spans)
    for (const [k, inset] of insets.entries()) {
      const m = Math.max(2, Math.ceil(y - x)),
        side = k ? -1 : 1,
        path = Array.from({ length: m + 1 }, (_, i) => {
          const s = x + ((y - x) * i) / m;
          return tr.at(s, side * Math.max(0.2, half(s) - inset));
        });
      put(path, CENTRE);
    }
}

/** SDRE14/11/BUS1: 3 m out from the kerb. Campus boxes add the diagonal hatching of busstop-01, its pitch read by eye. */
function busBox(b: Builder, t: Terrain, r: RoadDef, tr: Track, side: number, from: number, to: number) {
  const w = Math.min(BUS_BOX, r.width - 0.5),
    out = (d: number) => (side ? d - r.width / 2 : r.width / 2 - d),
    a = Math.max(0, from),
    e = Math.min(tr.length, to);
  if (e - a < 0.3) return;
  line(b, t, tr.run(a, e, out(w - 0.05)), 0.1, yellow);
  const bar = (s: number) => {
    const m = [tr.at(s, out(0.1)), tr.at(s, out(w))];
    patch(b, t, m[0], m[1], BUS_BAR, yellow, 2);
  };
  if (from >= 0) bar(a + BUS_BAR / 2);
  if (to <= tr.length) bar(e - BUS_BAR / 2);
  if (r.kind !== 'campus') return;
  for (let s = from - w; s < to; s += 1.414) {
    // Clip each 45 degree stripe to the box and to this way.
    const d0 = Math.max(0.15, a - s),
      d1 = Math.min(w - 0.1, e - s);
    if (d1 - d0 > 0.2) line(b, t, [tr.at(s + d0, out(d0)), tr.at(s + d1, out(d1))], 0.2, yellow, 1);
  }
}

/** The yellow lines follow the kerb round into the side road. */
function returns(b: Builder, world: WorldData, t: Terrain, near: (x: number, z: number) => boolean) {
  const k = world.kerbReturns ?? [];
  for (let i = 0; i + 8 < k.length; i += 9) {
    const [ox, oz, R, ax, az, bx, bz, ca, cb] = k.slice(i, i + 9);
    if ((ca !== 1 && cb !== 1) || !near(ox, oz)) continue;
    const a0 = Math.atan2(az, ax);
    let da = Math.atan2(bz, bx) - a0;
    if (da > Math.PI) da -= 2 * Math.PI;
    if (da < -Math.PI) da += 2 * Math.PI;
    for (const off of KERB_LINES) {
      const n = Math.max(2, Math.ceil(Math.abs(da) / 0.25)),
        arc: P2[] = [];
      for (let j = 0; j <= n; j++) arc.push([ox + Math.cos(a0 + (da * j) / n) * (R + off), oz + Math.sin(a0 + (da * j) / n) * (R + off)]);
      line(b, t, arc, 0.1, yellow, 1);
    }
  }
}

/** Guess: LTA's standard 2.4 x 4.8 m lots in rows either side of a 6 m aisle, wherever a mapped car park has room. */
function bays(b: Builder, world: WorldData, t: Terrain, near: (x: number, z: number) => boolean) {
  const W = 2.4,
    D = 4.8,
    AISLE = 6;
  for (const l of world.landuse) {
    if (l.kind !== 'parking') continue;
    const ring = clean(l.poly);
    if (ring.length < 3 || Math.abs(area(ring)) < 60 || !near(ring[0][0], ring[0][1])) continue;
    const box = bbox(ring),
      by = (r: Ring) => {
        const q = bbox(r);
        return q[0] < box[2] && q[2] > box[0] && q[1] < box[3] && q[3] > box[1];
      },
      lanes = world.roads.filter((r) => atGrade(r) && r.kind !== 'steps' && by(r.pts)),
      walls = world.buildings.filter((q) => !q.openRoof && by(q.poly)),
      o = obb(ring),
      v: P2 = [-o.u[1], o.u[0]],
      P = (x: number, y: number): P2 => [o.c[0] + o.u[0] * x + v[0] * y, o.c[1] + o.u[1] * x + v[1] * y];
    const free = (p: P2) =>
      inside(ring, p[0], p[1]) &&
      !walls.some((q) => inside(q.poly, p[0], p[1])) &&
      !lanes.some((r) => r.pts.some((a, i) => i && segDist(p[0], p[1], r.pts[i - 1], a) < (PATHS.has(r.kind) ? r.width / 2 : 2.75)));
    // Slide the rows to the offset that fits the most lots.
    const lots = (y0: number) => {
      const out: { x: number; y: number; back: number }[] = [];
      for (let y = -o.hv + y0; y + D <= o.hv; y += D * 2 + AISLE)
        for (const [r, back] of [
          [y, 0],
          [y + D + AISLE, 1],
        ])
          for (let x = -o.hu + 0.3; x + W <= o.hu; x += W)
            if (
              [
                [x, r],
                [x + W, r],
                [x + W, r + D],
                [x, r + D],
                [x + W / 2, r + D / 2],
              ].every(([p, q]) => free(P(p, q)))
            )
              out.push({ x, y: r, back });
      return out;
    };
    const best = [0.3, 1.5, 3, 4.5, 6, 7.5, 9, 10.5, 12, 13.5].map(lots).reduce((p, q) => (q.length > p.length ? q : p)),
      seen = new Set<string>(),
      stroke = (p: P2, q: P2) => {
        const k = [...p, ...q].map((n) => n.toFixed(2)).join();
        if (seen.has(k)) return;
        seen.add(k);
        line(b, t, [p, q], 0.1, white, 1);
      };
    for (const { x, y, back } of best) {
      stroke(P(x, y), P(x, y + D));
      stroke(P(x + W, y), P(x + W, y + D));
      const end = back ? y + D : y;
      stroke(P(x, end), P(x + W, end));
    }
  }
}
