import { area, bbox, clean, dist2, inside, lerp, segDist, signedDist, type P2, type Ring } from '../geom.ts';
import type { RoadDef, WorldData } from '../world.ts';
import { WORLD } from '../../shared/format.ts';
import { Track } from './path.ts';

/** Asphalt as signed distances, metres, positive inside: the shapes bake/ground.ts paints, so kerbs land on its edge. */
export interface RoadShape {
  box: [number, number, number, number];
  dist(x: number, z: number): number;
  /** Null for car parks. */
  road: RoadDef | null;
  /** The roads a corner fill joins: its kerb is theirs. */
  joins?: readonly RoadDef[];
}
type Fill = RoadShape & { ring: P2[] };
export const DRIVE = new Set(['expressway', 'primary', 'secondary', 'campus', 'service']);
export const PATHS = new Set(['footway', 'covered', 'cycleway', 'steps']);
export const atGrade = (r: RoadDef) => !r.bridge && !r.tunnel && !r.underground && !r.indoor;

/** Concave circular fillet filling the corner between two kerb lines tangent at O + a*R and O + b*R. */
function filletShape(ox: number, oz: number, R: number, ax: number, az: number, bx: number, bz: number, kind: RoadDef['kind'], id: string): Fill | null {
  const det = ax * bz - az * bx;
  if (Math.abs(det) < 0.05) return null;
  // The square corner sits where both kerb lines, R from the centre, meet.
  const c = 1 + ax * bx + az * bz;
  if (c < 0.01) return null;
  const P: [number, number] = [ox + ((ax + bx) * R) / c, oz + ((az + bz) * R) / c],
    pts: [number, number][] = [[ox, oz], P, [ox + ax * R, oz + az * R], [ox + bx * R, oz + bz * R]];
  const [x0, z0, x1, z1] = bbox(pts),
    a0 = Math.atan2(az, ax),
    turn = Math.atan2(det, ax * bx + az * bz),
    n = Math.max(3, Math.ceil(Math.abs(turn) / 0.15)),
    // Half a metre into both roads, so no seam reads as an edge.
    E = R + 0.5,
    ring: P2[] = Array.from({ length: n + 1 }, (_, j) => [ox + Math.cos(a0 + (turn * j) / n) * R, oz + Math.sin(a0 + (turn * j) / n) * R]);
  ring.push([ox + bx * E, oz + bz * E], [ox + ((ax + bx) * E) / c, oz + ((az + bz) * E) / c], [ox + ax * E, oz + az * E]);
  return {
    ring,
    box: [x0 - 0.5, z0 - 0.5, x1 + 0.5, z1 + 0.5],
    road: { id, kind, pts, width: 0 },
    dist: (x, z) => {
      const dx = x - ox,
        dz = z - oz;
      if ((dx * bz - dz * bx) / det < 0 || (ax * dz - az * dx) / det < 0) return -Infinity;
      return Math.min(Math.hypot(dx, dz) - R, R + 0.5 - (dx * ax + dz * az), R + 0.5 - (dx * bx + dz * bz));
    },
  };
}

/**
 * The asphalt between two square road ends and the round kerb joining them: world.kerbReturns, island noses,
 * dual-carriageway cross-junction boxes, and every corner the survey leaves sharp.
 */
const fillsCache = new WeakMap<WorldData, Fill[]>(),
  /** Tracing the whole campus takes seconds. approaches.ts raises a few roads of a copy, whose corners are the same. */
  cornersCache = new WeakMap<object, Fill[]>();
export function kerbFills(world: WorldData): Fill[] {
  const hit = fillsCache.get(world);
  if (hit) return hit;
  const k = world.kerbReturns ?? [],
    tapers = world.kerbReturnTapers ?? [],
    owner: Record<number, RoadDef['kind']> = { 0: 'service', 1: 'campus', 2: 'primary', 3: 'expressway' },
    out: Fill[] = [];
  for (let i = 0; i + 8 < k.length; i += 9) {
    const [ox, oz, R, ax, az, bx, bz, ca, cb] = k.slice(i, i + 9),
      kind = owner[Math.max(ca, cb)];
    const shape = filletShape(ox, oz, R, ax, az, bx, bz, kind, `return-${i / 9}`);
    if (shape) out.push(shape);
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

  // Dual-carriageway cross-junction boxes (#-shaped 4-cycles of short non-service ways): pave the interior so no
  // stray grass diamond or concrete micro-island sits in the middle of the intersection.
  const drive = world.roads.filter((r) => DRIVE.has(r.kind) && atGrade(r) && r.pts.length >= 2),
    nkey = (p: P2) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`,
    adj = new Map<string, { to: string; r: RoadDef }[]>(),
    pos = new Map<string, P2>();
  for (const r of drive) {
    if (r.kind === 'service') continue;
    let len = 0;
    for (let i = 1; i < r.pts.length; i++) len += dist2(r.pts[i - 1], r.pts[i]);
    if (len > 35) continue;
    const a = nkey(r.pts[0]),
      b = nkey(r.pts[r.pts.length - 1]);
    if (a === b) continue;
    pos.set(a, r.pts[0]);
    pos.set(b, r.pts[r.pts.length - 1]);
    adj.set(a, [...(adj.get(a) ?? []), { to: b, r }]);
    adj.set(b, [...(adj.get(b) ?? []), { to: a, r }]);
  }
  const seenCycles = new Set<string>();
  let boxId = 0;
  for (const [a, ea] of adj)
    for (const e1 of ea) {
      const b = e1.to;
      for (const e2 of adj.get(b) ?? []) {
        const c = e2.to;
        if (c === a) continue;
        for (const e3 of adj.get(c) ?? []) {
          const d = e3.to,
            e4 = (adj.get(d) ?? []).find((e) => e.to === a);
          if (d === a || d === b || !e4) continue;
          const cid = [a, b, c, d].sort().join('|');
          if (seenCycles.has(cid)) continue;
          seenCycles.add(cid);
          const ring = clean([pos.get(a)!, pos.get(b)!, pos.get(c)!, pos.get(d)!]);
          if (ring.length !== 4 || Math.abs(area(ring)) > 600) continue;
          let sgn = 0,
            convex = true;
          for (let i = 0; i < 4; i++) {
            const p0 = ring[i],
              p1 = ring[(i + 1) % 4],
              p2 = ring[(i + 2) % 4],
              cr = (p1[0] - p0[0]) * (p2[1] - p1[1]) - (p1[1] - p0[1]) * (p2[0] - p1[0]);
            if (Math.abs(cr) < 1) {
              convex = false;
              break;
            }
            if (!sgn) sgn = Math.sign(cr);
            else if (Math.sign(cr) !== sgn) {
              convex = false;
              break;
            }
          }
          if (!convex) continue;
          out.push({
            ring,
            box: bbox(ring),
            road: { id: `jbox-${boxId++}`, kind: 'primary', pts: ring.map(([x, z]): [number, number] => [x, z]), width: 0 },
            joins: [...new Set([e1.r, e2.r, e3.r, e4.r])],
            dist: (x, z) => signedDist(ring, x, z),
          });
        }
      }
    }

  let corners = cornersCache.get(world.landuse);
  if (!corners) cornersCache.set(world.landuse, (corners = roundCorners([...roadShapes(world), ...out], world)));
  out.push(...corners.map((f) => ({ ...f })));
  // Which roads each corner belongs to: the ones whose kerb line it leaves.
  const edges = new Grid<{ r: RoadDef; a: P2; b: P2 }>(16);
  for (const r of drive) for (let i = 1; i < r.pts.length; i++) edges.add(bbox([r.pts[i - 1], r.pts[i]]), { r, a: r.pts[i - 1], b: r.pts[i] }, r.width / 2 + 1);
  for (const f of out) {
    if (f.road!.id.startsWith('jbox-')) continue;
    const ends = f.road!.pts.length === 4 ? f.road!.pts.slice(2) : f.road!.id.startsWith('nose-') ? f.ring : [];
    const joins = [
      ...new Set(
        ends.flatMap(([x, z]) => {
          const [best] = edges
            .at(x, z)
            .map((e) => ({ r: e.r, d: Math.abs(segDist(x, z, e.a, e.b) - e.r.width / 2) }))
            .sort((p, q) => p.d - q.d);
          // A corner left sharp is rounded from the traced kerb, which can stand most of a metre off the mapped edge.
          return best && best.d < 1.2 ? [best.r] : [];
        }),
      ),
    ];
    if (joins.length) f.joins = joins;
  }
  fillsCache.set(world, out);
  return out;
}

/**
 * Where two kerbs still meet in a point (a slip road leaving at a fine angle, two service lanes), no kerb return is
 * mapped. Real kerbs turn there. The radius is a guess: what fits in NOSE metres of each kerb, up to CORNER.
 */
const NOSE = 2.5,
  CORNER = 2,
  BLUNT = 0.3;
function roundCorners(shapes: RoadShape[], world: WorldData): Fill[] {
  const { rings, along } = traceOutline(shapes, () => true),
    inBuilding = footprints(world),
    out: Fill[] = [];
  for (const ring of rings) {
    const tr = new Track([...ring, ring[0]]),
      L = tr.length;
    if (L < 8) continue;
    const at = (s: number) => tr.at(((s % L) + L) % L),
      turn = (s: number) => {
        const [a, p, b] = [at(s - 1), at(s), at(s + 1)];
        // An angle, not the cross product: at a sliver's tip the kerb doubles back and the cross product is near nothing.
        const [ux, uz, vx, vz] = [p[0] - a[0], p[1] - a[1], b[0] - p[0], b[1] - p[1]];
        return Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz);
      };
    for (let i = 0; i < ring.length; i++) {
      // The mitre of a corner is the sharpest point near it: skip vertices that a neighbour beats.
      const s0 = tr.s[i],
        k0 = turn(s0);
      if (Math.abs(k0) < 0.65) continue;
      let beaten = false;
      for (let q = -1; q <= 1 && !beaten; q += 0.25) beaten = q !== 0 && Math.abs(turn(s0 + q)) > Math.abs(k0) + 1e-6;
      if (beaten) continue;
      // The kerb lines either side, past the chamfer the tracing leaves, and how far each runs straight.
      const side = (dir: 1 | -1): { p: P2; q: P2; run: number } => {
          const p = at(s0 + dir * 0.7),
            e = at(s0 + dir * 1.3),
            l = dist2(p, e) || 1;
          let run = 1.3;
          while (run < 2 * NOSE && run < L / 3) {
            const c = at(s0 + dir * (run + 0.2));
            if (Math.abs((c[0] - p[0]) * (e[1] - p[1]) - (c[1] - p[1]) * (e[0] - p[0])) / l > 0.04 * run + 0.04) break;
            run += 0.2;
          }
          return { p, q: at(s0 + dir * Math.min(run, 3)), run };
        },
        before = side(-1),
        after = side(1),
        unit = (p: P2, q: P2): P2 => {
          const l = dist2(p, q) || 1;
          return [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
        },
        u = unit(before.q, before.p),
        v = unit(after.p, after.q),
        det = u[0] * v[1] - u[1] * v[0];
      if (Math.abs(det) < 0.12) continue;
      // Asphalt lies left of travel, so the verge is on the outside of a corner that turns away from it.
      const nu: P2 = [u[1], -u[0]],
        nv: P2 = [v[1], -v[0]];
      if (nu[0] * v[0] + nu[1] * v[1] < 0) continue;
      const k = ((after.p[0] - before.p[0]) * v[1] - (after.p[1] - before.p[1]) * v[0]) / det,
        P: P2 = [before.p[0] + u[0] * k, before.p[1] + u[1] * k],
        dot = nu[0] * nv[0] + nu[1] * nv[1];
      if (1 + dot < 0.05) continue;
      const run = Math.min(before.run, after.run),
        slim = Math.sqrt((1 + dot) / (1 - dot)),
        // The two corners of a square median end share its width. A sliver is blunted to BLUNT at least: no kerb fits
        // round its last metres, and bare grass would run out over the asphalt.
        R = Math.min(CORNER, Math.max((run / 2) * slim, Math.min(BLUNT, run * 0.9 * slim)));
      if (R < 0.15 || dist2(P, at(s0)) > 5) continue;
      const ox = P[0] + ((nu[0] + nv[0]) * R) / (1 + dot),
        oz = P[1] + ((nu[1] + nv[1]) * R) / (1 + dot);
      if (inBuilding(ox, oz)) continue;
      const beforeRoads = along(before.p[0] - nu[0] * 0.2, before.p[1] - nu[1] * 0.2),
        afterRoads = along(after.p[0] - nv[0] * 0.2, after.p[1] - nv[1] * 0.2),
        own = beforeRoads[0] ?? afterRoads[0];
      // Car parks run flush into lanes, and their outlines are drawn square.
      if (!own) continue;
      const f = filletShape(ox, oz, R, -nu[0], -nu[1], -nv[0], -nv[1], own.kind, `corner-${out.length}`);
      if (f) {
        const joins = [...new Set([...beforeRoads, ...afterRoads])];
        if (joins.length) f.joins = joins;
        out.push(f);
      }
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
 *
 * Also squares off (flat-ended polygon in `rings`, no taper entry) two other round-cap glitches:
 * 1. Multi-way junction width steps where a wide way meets a narrower collinear continuation (keeps kerbs aligned
 *    with world.kerbReturns right up to the junction node while removing the semicircular bulge past the node).
 * 2. Free road ends clipped at/near world.bounds so border highways end cleanly square instead of round cul-de-sacs.
 */
const TAPER_PER_M = 10;
export interface Narrowing {
  /** What is left of the way at full width (empty when rings cover the entire way). */
  pts: P2[];
  rings: P2[][];
  taper: [number, number, number, number][];
}
const narrowCache = new WeakMap<WorldData, Map<RoadDef, Narrowing>>();
const cutFaceCache = new WeakMap<readonly RoadDef[], { a: P2; b: P2 }[]>();

/** Transverse segments across world-bound cut road ends so kerbs.ts does not wrap a kerb stone across open lanes. */
export function boundCutFaces(roads: readonly RoadDef[]): { a: P2; b: P2 }[] {
  return cutFaceCache.get(roads) ?? [];
}

function flatRibbon(tr: Track, s0: number, s1: number, h0: number, h1: number): P2[] {
  const span = Math.abs(s1 - s0),
    n = Math.max(2, Math.ceil(span)),
    ss = Array.from({ length: n + 1 }, (_, i) => s0 + ((s1 - s0) * i) / n),
    half = (i: number) => h0 + ((h1 - h0) * i) / n,
    left = ss.map((s, i) => tr.at(s, half(i))),
    right = ss.map((s, i) => tr.at(s, -half(i)));
  return [...left, ...right.reverse()];
}

export function narrowings(world: WorldData): Map<RoadDef, Narrowing> {
  const hit = narrowCache.get(world);
  if (hit) return hit;
  const drive = world.roads.filter((r) => DRIVE.has(r.kind) && atGrade(r) && r.pts.length >= 2),
    allDrive = world.roads.filter((r) => DRIVE.has(r.kind) && r.pts.length >= 2),
    key = (p: P2) => `${p[0]},${p[1]}`,
    ends = new Map<string, { r: RoadDef; start: boolean }[]>(),
    nonGradeEnds = new Set<string>(),
    mids = new Set<string>();
  for (const r of allDrive) {
    if (!atGrade(r)) {
      nonGradeEnds.add(key(r.pts[0]));
      nonGradeEnds.add(key(r.pts[r.pts.length - 1]));
      continue;
    }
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
  type Cut = { start: boolean; len: number; half: number; isTaper: boolean };
  const cuts = new Map<RoadDef, Cut[]>(),
    addCut = (r: RoadDef, c: Cut) => {
      const list = cuts.get(r) ?? [];
      if (list.some((x) => x.start === c.start)) return;
      cuts.set(r, [...list, c]);
    };

  // 1. End-to-end lane drops / gains (2-way nodes up to 45 deg bend, no bridge/tunnel sharing the node).
  for (const [k, list] of ends) {
    if (list.length !== 2 || mids.has(k) || nonGradeEnds.has(k) || list[0].r === list[1].r) continue;
    const [a, b] = list,
      da = away(a.r, a.start),
      db = away(b.r, b.start);
    // Roughly one road carrying on (within 45 deg of straight).
    if (da[0] * db[0] + da[1] * db[1] > -Math.cos(Math.PI / 4) || Math.abs(a.r.width - b.r.width) < 0.3) continue;
    const [wide, narrow] = a.r.width > b.r.width ? [a, b] : [b, a],
      dh = (wide.r.width - narrow.r.width) / 2,
      len = Math.min(TAPER_PER_M * dh, 0.6 * new Track(wide.r.pts).length);
    if (len < 1) continue;
    addCut(wide.r, { start: wide.start, len, half: narrow.r.width / 2, isTaper: true });
  }

  // 2. Multi-way junction width steps: square off a wider road's endcap when its collinear continuation is narrower
  // so no giant semicircular bulge protrudes past the junction node into the narrower arm.
  for (const [k, list] of ends) {
    if (list.length <= 2 || nonGradeEnds.has(k)) continue;
    for (const a of list) {
      const da = away(a.r, a.start),
        collinear = list.filter((b) => b.r !== a.r && da[0] * away(b.r, b.start)[0] + da[1] * away(b.r, b.start)[1] < -Math.cos(Math.PI / 6));
      if (!collinear.length) continue;
      const maxCont = Math.max(...collinear.map((b) => b.r.width));
      if (a.r.width - maxCont < 0.5) continue;
      const hw = a.r.width / 2,
        L = new Track(a.r.pts).length;
      if (L < 1) continue;
      addCut(a.r, { start: a.start, len: Math.min(hw + 0.25, L), half: hw, isTaper: false });
    }
  }

  // 3. Free ends (or clipped highway splits whose arms all head inward) at/near world.bounds: square off the
  // asphalt cap and record cut faces for kerbs.ts.
  const B = world.bounds,
    faces: { a: P2; b: P2 }[] = [],
    nearBound = (p: P2) => p[0] <= B.minX + 6 || p[0] >= B.maxX - 6 || p[1] <= B.minZ + 6 || p[1] >= B.maxZ - 6;
  for (const r of drive) {
    const tr = new Track(r.pts),
      L = tr.length,
      hw = r.width / 2;
    if (L < 0.5) continue;
    for (const start of [true, false]) {
      const p = start ? r.pts[0] : r.pts[r.pts.length - 1],
        k = key(p),
        list = ends.get(k) ?? [];
      if (mids.has(k) || nonGradeEnds.has(k) || !nearBound(p)) continue;
      // Either a lone free end, or a border split where every other arm leaves in the same forward half-space (acute split).
      const da = away(r, start),
        allSameSide = list.every((o) => o.r === r || da[0] * away(o.r, o.start)[0] + da[1] * away(o.r, o.start)[1] > 0.2);
      if (list.length > 1 && !allSameSide) continue;
      addCut(r, { start, len: Math.min(hw + 0.25, L), half: hw, isTaper: false });
      const s = start ? 0 : L;
      faces.push({ a: tr.at(s, hw + 0.35), b: tr.at(s, -(hw + 0.35)) });
    }
  }
  cutFaceCache.set(world.roads, faces);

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
      if (c.start) from = Math.max(from, c.len);
      else to = Math.min(to, L - c.len);
    }
    if (to - from < 0.5) {
      // Short way consumed by end cuts: emit the whole way as flat-ended polygon(s) with no capsule.
      const cStart = cs.find((c) => c.start),
        cEnd = cs.find((c) => !c.start);
      if (cStart && cEnd) {
        const mid = L / 2;
        rings.push(flatRibbon(tr, mid, 0, hw, cStart.half), flatRibbon(tr, mid, L, hw, cEnd.half));
        if (cStart.isTaper) taper.push([0, mid, cStart.half, hw]);
        if (cEnd.isTaper) taper.push([mid, L, hw, cEnd.half]);
      } else if (cStart) {
        rings.push(flatRibbon(tr, L, 0, hw, cStart.half));
        if (cStart.isTaper) taper.push([0, L, cStart.half, hw]);
      } else if (cEnd) {
        rings.push(flatRibbon(tr, 0, L, hw, cEnd.half));
        if (cEnd.isTaper) taper.push([0, L, hw, cEnd.half]);
      }
      out.set(r, { pts: [], rings, taper });
      continue;
    }
    for (const c of cs) {
      const [s0, s1] = c.start ? [c.len, 0] : [L - c.len, L];
      if (c.isTaper) taper.push(c.start ? [0, c.len, c.half, hw] : [L - c.len, L, hw, c.half]);
      rings.push(flatRibbon(tr, s0, s1, hw, c.half));
    }
    out.set(r, { pts: tr.run(from, to), rings, taper });
  }
  narrowCache.set(world, out);
  return out;
}

export const carriageway = (world: WorldData): RoadShape[] => [...roadShapes(world), ...kerbFills(world)];

function roadShapes(world: WorldData): RoadShape[] {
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
  return out;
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

const BLOCK = 4,
  STEP = 0.5,
  /** Distances stay exact this far outside a shape. */
  REACH = 3;

export interface Outline {
  /** Closed rings with asphalt on the left of travel (the normal (dz, -dx) of an edge points away from it). */
  rings: P2[][];
  /** Rings cut by the edge of a partial bake: nothing runs from their last point back to the first. */
  cut: ReadonlySet<P2[]>;
  dist(x: number, z: number): number;
  /** The road whose asphalt reaches furthest over a point. */
  owner(x: number, z: number): RoadDef | null;
  /** The mapped roads a kerb at this point belongs to: one along a road, both at the corner between two. */
  along(x: number, z: number): readonly RoadDef[];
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
    // No edge within a block's half diagonal: nothing to trace. A corner fill has no distance outside its own wedge.
    const close = grid.at((bi + 0.5) * BLOCK, (bj + 0.5) * BLOCK),
      mid = dist((bi + 0.5) * BLOCK, (bj + 0.5) * BLOCK);
    if (mid > BLOCK * 0.75 || (mid < -BLOCK * 0.71 && !close.some((s) => s.road?.width === 0))) continue;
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
    cut = new Set<P2[]>(),
    left = new Set(next.keys()),
    ends = new Set(next.values());
  // Cut chains first, from their open end, so each comes out in one piece.
  for (const start of [...[...next.keys()].filter((k) => !ends.has(k)), ...next.keys()]) {
    if (!left.has(start)) continue;
    const r: P2[] = [];
    let k: number | undefined = start;
    while (k !== undefined && left.delete(k)) {
      r.push(point.get(k)!);
      k = next.get(k);
    }
    if (r.length > 5) {
      const t = tidy(r);
      // Drop degenerate marching-squares slivers (< 3 vertices or tiny < 1.2 m2 micro-specks inside junctions).
      if (t.length >= 3 && Math.abs(area(t)) >= 1.2) {
        rings.push(t);
        if (!ends.has(start)) cut.add(t);
      }
    }
  }
  return {
    rings,
    cut,
    dist,
    owner: (x, z) => best(x, z)[1]?.road ?? null,
    along: (x, z) => {
      const s = best(x, z)[1];
      return s?.joins?.length ? s.joins : s?.road ? [s.road] : [];
    },
  };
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
