import { surf, type Builder } from '../builder.ts';
import { area, bbox, clean, dist2, inside, obb, segDist, type P2, type Ring } from '../geom.ts';
import { packSurface } from '../mesh.ts';
import type { Terrain } from '../terrain.ts';
import type { RoadDef, WorldData } from '../world.ts';
import { drape, line, patch, strip } from './drape.ts';
import type { Stone } from './kerbs.ts';
import { atGrade, DRIVE, Grid, kerbFills, narrowings, PATHS, type Outline, type RoadShape } from './outline.ts';
import { Track, without } from './path.ts';

const white = surf('paint', '#dedcd2'),
  yellow = surf('paint', '#dcaa35'),
  redZone = surf('paint', '#7c342f');

/** LTA SDRE14/8/RMS1-3 and SDRE14/11/BUS1, metres. */
const LANE = 0.1,
  CENTRE = 0.15,
  /** Centres of the two 0.1 m lines, 0.4 m off the kerb and 0.15 m apart. */
  KERB_LINES = [0.45, 0.7],
  BUS_BOX = 3.0,
  BUS_BAR = 0.6;

type Span = [number, number];

/** Stretches of `r` that lie on another road: paint stops at a junction mouth. */
function junctions(r: RoadDef, tr: Track, grid: Grid<{ r: RoadDef; a: P2; b: P2 }>, ends: Map<string, number>, boxes: readonly RoadShape[]): Span[] {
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
      (boxes.some((f) => f.dist(x, z) > 0) ||
      grid.at(x, z).some((o) => {
        if (o.r === r || rank(o.r) < rank(r)) return false;
        const L = dist2(o.a, o.b) || 1,
          cos = Math.abs((d[0] * (o.b[0] - o.a[0]) + d[1] * (o.b[1] - o.a[1])) / L);
        if (cos > 0.85 || segDist(x, z, o.a, o.b) > o.r.width / 2) return false;
        // The next way of the same bend is not a junction.
        return ![key(o.r.pts[0]), key(o.r.pts[o.r.pts.length - 1])].some((e) => mine.includes(e) && ends.get(e) === 2);
      }));
    if (hit && from < 0) from = q;
    if (!hit && from >= 0) {
      cuts.push([from - 0.5, q + 0.5]);
      from = -1;
    }
  }
  return cuts;
}

/** Dashes keep their beat where OSM only splits a road: metres of the same road that lead up to each way. */
function phases(roads: readonly RoadDef[]): Map<RoadDef, number> {
  const into = new Map<string, RoadDef[]>(),
    out = new Map<RoadDef, number>(),
    key = (p: P2) => `${p}`;
  for (const r of roads) into.set(key(r.pts[r.pts.length - 1]), [...(into.get(key(r.pts[r.pts.length - 1])) ?? []), r]);
  for (const r of roads) {
    const chain = [r];
    for (let q: RoadDef | undefined = r; q && !out.has(q); ) {
      const prev: RoadDef | undefined = into.get(key(q.pts[0]))?.find((p) => p.name === r.name && p.kind === r.kind && !chain.includes(p));
      if (prev) chain.push(prev);
      q = prev;
    }
    for (let i = chain.length - 1; i >= 0; i--)
      if (!out.has(chain[i])) {
        const prev = chain[i + 1];
        out.set(chain[i], prev ? out.get(prev)! + new Track(prev.pts).length : 0);
      }
  }
  return out;
}

/** Expressway lanes' total width and where they start from the u = 0 (left) edge: past the left shoulder when the way
 *  has one, else centred. Other roads' lanes fill the width. */
function laneSpan(r: RoadDef): { span: number; mL: number } {
  const n = r.lanes ?? 0;
  if (r.kind !== 'expressway' || !n) return { span: r.width, mL: 0 };
  const span = r.laneWidth ? r.laneWidth * n : 3.5 + 3.2 * (n - 1),
    margin = Math.max(0, r.width - span);
  return { span: Math.min(span, r.width), mL: r.shoulderLeft !== undefined ? Math.min(r.shoulderLeft, margin) : margin / 2 };
}

/** Lane, edge and centre lines of one way over the given spans, handed to `put` as paths with a width. `lead` is how far back the row of dashes started. */
export function laneLines(r: RoadDef, tr: Track, spans: readonly Span[], put: (path: P2[], width: number) => void, lead = 0) {
  const fast = r.kind === 'expressway',
    n = r.lanes ?? 0,
    // Expressways: the way's own lane width (LTA CDC 3.7 m) or LTA 2018's 3.5 m kerb / 3.2 m inner lanes (trunks);
    // urban kerb lanes share what is left.
    inner = fast && r.laneWidth ? r.laneWidth : 3.2,
    { span, mL } = laneSpan(r),
    kerb = fast ? (r.laneWidth ?? 3.5) : n > 1 ? (span - 3.2 * (n - 2)) / 2 : span,
    /** Metres from the left kerb to metres left of the centre line. */
    left = (s: number) => r.width / 2 - s,
    dashes = (s: number, at: readonly Span[], mark: number, gap: number, width: number) => {
      const beat = mark + gap;
      for (const [a, e] of at)
        for (let q = Math.floor((a + lead) / beat) * beat - lead; q < e; q += beat) {
          const [from, to] = [Math.max(a, q), Math.min(e, q + mark)];
          if (to - from > 0.4) put(tr.run(from, to, left(s)), width);
        }
    };
  if (fast) for (const s of [mL, mL + span]) for (const [x, y] of spans) put(tr.run(x, y, left(s)), CENTRE);
  const two = r.twoWay || (!n && !fast),
    nL = two ? (r.lanesLeft ?? Math.max(1, Math.floor(n / 2))) : n,
    nR = two ? Math.max(1, n - nL) : 0,
    [mark, gap] = fast ? [2, 10] : [2, 4];
  for (let k = 0; k < nL - 1; k++) dashes(mL + kerb + inner * k, spans, mark, gap, LANE);
  for (let k = 0; k < nR - 1; k++) dashes(mL + span - kerb - inner * k, spans, mark, gap, LANE);
  if (!two || r.width <= 5 || n === 1) return;
  const c = n > 1 ? mL + kerb + inner * (nL - 1) : r.width / 2,
    solid = (r.centreLineRuns ?? []) as Span[];
  for (const [x, y] of spans) for (const [p, q] of solid) put(tr.run(Math.max(x, p), Math.min(y, q), left(c)), CENTRE);
  dashes(c, spans.flatMap(([x, y]) => without(x, y, solid)), 2.75, 2.75, CENTRE);
}

/**
 * Double yellow lines run beside the kerb that was laid, so they turn into side roads with it, meet round an island's
 * nose and never cross a mouth. Only campus roads carry them, less the stretches a bus box or a zebra takes, and not
 * the roads whose street photos show none (road_overrides.json yellowLines).
 */
function yellowLines(b: Builder, t: Terrain, o: Outline, stones: readonly (readonly Stone[])[], keep: ReadonlyMap<string, Span[]>) {
  const tracks = new Map<RoadDef, Track>(),
    lined = (q: Stone, e: Stone) => {
      const x = (q.p[0] + e.p[0]) / 2 - (q.n[0] + e.n[0]) * 0.1,
        z = (q.p[1] + e.p[1]) / 2 - (q.n[1] + e.n[1]) * 0.1,
        roads = o.along(x, z).filter((r) => r.kind === 'campus' && r.yellowLines !== false && (r.name || r.width > 5.5));
      return (
        roads.length > 0 &&
        !roads.some((r) => {
          const spans = [...(keep.get(r.id) ?? []).flatMap(([p, k]) => [0, 1].map((side) => [side, p, k])), ...(r.busBoxes ?? []).map(([k, p, q]) => [k & 1, p, q])];
          if (!spans.length) return false;
          let tr = tracks.get(r);
          if (!tr) tracks.set(r, (tr = new Track(r.pts)));
          const { s, left } = tr.nearest(x, z),
            side = left > 0 ? 0 : 1;
          return spans.some(([k, from, to]) => k === side && s > from && s < to);
        })
      );
    };
  for (const run of stones) {
    let part: Stone[] = [];
    const flush = () => {
      if (part.length > 1) for (const off of KERB_LINES) line(b, t, part.map(({ p, n }): P2 => [p[0] - n[0] * off, p[1] - n[1] * off]), 0.1, yellow, 1);
      part = [];
    };
    run.forEach((q, i) => {
      const e = run[i + 1];
      if (e && lined(q, e)) {
        if (!part.length) part.push(q);
        part.push(e);
      } else flush();
    });
  }
}

/**
 * Kent Ridge Crescent red-paved calming/crossing zone by CLB / AS8 (docs/BACKLOG.md, Street View Jul 2024 from
 * (-448, 6)): dull-red anti-skid band inside the yellow kerb lines with white chevron bars lifted cleanly above it.
 */
const RED_ZONES: { id: string; from: number; to: number }[] = [{ id: 'w479363930', from: 4, to: 22 }];

function drawRedZone(b: Builder, t: Terrain, r: RoadDef, tr: Track, from: number, to: number) {
  const a = Math.max(0, from),
    e = Math.min(tr.length, to),
    innerW = r.width - 1.8;
  if (e - a < 2 || innerW < 2) return;
  const n = Math.max(4, Math.ceil(innerW / 0.4)),
    redCol = packSurface(redZone),
    whiteCol = packSurface(white);
  for (let i = 0; i < n; i++) {
    const off = ((i + 0.5) / n - 0.5) * innerW,
      run = tr.run(a, e, off);
    for (let l = 0; l < 2; l++) strip(b.lods[l], drape(t, run, l), innerW / (2 * n) + 0.015, 0.042 * (1 + l), redCol);
  }
  // White V-chevrons pointing in the direction of travel, drawn as continuous mitred V polylines above the red band.
  const chevW = Math.min(innerW * 0.4, 1.4);
  for (let s = a + 2; s + 2.2 <= e; s += 3.5) {
    const v: P2[] = [tr.at(s, chevW), tr.at(s + 1.3, 0), tr.at(s, -chevW)];
    for (let l = 0; l < 2; l++) strip(b.lods[l], drape(t, v, l), 0.16, 0.056 * (1 + l), whiteCol);
  }
}

export function markings(b: Builder, world: WorldData, t: Terrain, near: (x: number, z: number, pad?: number) => boolean, keep: ReadonlyMap<string, Span[]>, o: Outline, stones: readonly (readonly Stone[])[]) {
  const roads = world.roads.filter((r) => DRIVE.has(r.kind) && atGrade(r)),
    grid = new Grid<{ r: RoadDef; a: P2; b: P2 }>(16),
    ends = new Map<string, number>(),
    narrow = narrowings(world),
    lead = phases(roads),
    /** Where two dual carriageways cross, nothing is painted between them either. */
    boxes = kerbFills(world).filter((f) => f.road?.id.startsWith('jbox-'));
  for (const r of roads) {
    for (let i = 0; i < r.pts.length - 1; i++) grid.add(bbox([r.pts[i], r.pts[i + 1]]), { r, a: r.pts[i], b: r.pts[i + 1] }, r.width / 2);
    for (const p of [r.pts[0], r.pts[r.pts.length - 1]]) ends.set(`${p}`, (ends.get(`${p}`) ?? 0) + 1);
  }
  for (const r of roads) {
    // Service ways are painted only where a photo shows a centre line (road_overrides.json serviceLanes sets their lanes).
    if ((r.kind === 'service' && !r.lanes) || !r.pts.some((p) => near(p[0], p[1]))) continue;
    const tr = new Track(r.pts);
    if (tr.length < 1) continue;
    const tapers = narrow.get(r)?.taper ?? [],
      junction = [...junctions(r, tr, grid, ends, boxes), ...(keep.get(r.id) ?? [])];
    laneLines(r, tr, without(0, tr.length, [...junction, ...tapers.map(([p, q]): Span => [p, q])]), (path, width) => line(b, t, path, width, white), lead.get(r));
    if (r.kind === 'expressway') for (const tp of tapers) taperEdges(r, tr, tp, without(tp[0], tp[1], junction), (path, width) => line(b, t, path, width, white));
    for (const [side, from, to, h0, h1] of r.busBoxes ?? []) busBox(b, t, r, tr, side & 1, from, to, !(side & 2), h0 === undefined ? undefined : [h0, h1]);
    const rz = RED_ZONES.find((z) => z.id === r.id);
    if (rz) drawRedZone(b, t, r, tr, rz.from, rz.to);
  }
  yellowLines(b, t, o, stones, keep);
  bays(b, world, t, near);
}

/** Expressway edge lines along a narrowing (outline.ts narrowings): each keeps its inset from the tapering kerb. */
function taperEdges(r: RoadDef, tr: Track, [a, e, ha, he]: [number, number, number, number], spans: readonly Span[], put: (path: P2[], width: number) => void) {
  const { span, mL } = laneSpan(r),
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

/**
 * SDRE14/11/BUS1: 3 m out from the kerb, yellow end bars and outer line, no hatching. `hatch` (way metres): a stretch
 * hatched in 45 degree 200 mm stripes behind an inner bar, as KartaView shows at AS 5 (isb_network.json busBox).
 */
function busBox(b: Builder, t: Terrain, r: RoadDef, tr: Track, side: number, from: number, to: number, edge: boolean, hatch?: [number, number]) {
  const w = Math.min(BUS_BOX, r.width - 0.5),
    out = (d: number) => (side ? d - r.width / 2 : r.width / 2 - d),
    a = Math.max(0, from),
    e = Math.min(tr.length, to);
  if (e - a < 0.3) return;
  if (edge) line(b, t, tr.run(a, e, out(w - 0.05)), 0.1, yellow);
  const bar = (s: number) => {
    if (s - BUS_BAR / 2 < -0.01 || s + BUS_BAR / 2 > tr.length + 0.01) return;
    const m = [tr.at(s, out(0.1)), tr.at(s, out(w))];
    patch(b, t, m[0], m[1], BUS_BAR, yellow, 2);
  };
  bar(from + BUS_BAR / 2);
  bar(to - BUS_BAR / 2);
  if (!hatch) return;
  // Inner bar at the hatch's end inside the box; stripes fill the rest, clipped to the hatch and to this way.
  const [h0, h1] = hatch,
    inner0 = h0 > from + 0.5,
    inner1 = h1 < to - 0.5;
  if (inner0) bar(h0 + BUS_BAR / 2);
  if (inner1) bar(h1 - BUS_BAR / 2);
  const ha = Math.max(0, h0 + (inner0 ? BUS_BAR + 0.4 : 0.15)),
    he = Math.min(tr.length, h1 - (inner1 ? BUS_BAR + 0.4 : 0.15));
  for (let s = ha - w; s < he; s += 1.414) {
    const d0 = Math.max(0.15, ha - s),
      d1 = Math.min(w - 0.1, he - s);
    if (d1 - d0 > 0.2) line(b, t, [tr.at(s + d0, out(d0)), tr.at(s + d1, out(d1))], 0.2, yellow, 1);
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
