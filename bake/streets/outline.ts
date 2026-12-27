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
}
export const DRIVE = new Set(['expressway', 'primary', 'secondary', 'campus', 'service']);
export const PATHS = new Set(['footway', 'covered', 'cycleway', 'steps']);
export const atGrade = (r: RoadDef) => !r.bridge && !r.tunnel && !r.underground && !r.indoor;

/** Concave circular fillet filling the corner between two kerb lines tangent at O + a*R and O + b*R. */
function filletShape(ox: number, oz: number, R: number, ax: number, az: number, bx: number, bz: number, kind: RoadDef['kind'], id: string): (RoadShape & { ring: P2[] }) | null {
  const det = ax * bz - az * bx;
  if (Math.abs(det) < 0.05) return null;
  // The square corner sits where both kerb lines, R from the centre, meet.
  const c = 1 + ax * bx + az * bz;
  if (c < 0.05) return null;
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
 * dual-carriageway cross-junction boxes, and median-opening bullnoses.
 */
const fillsCache = new WeakMap<WorldData, (RoadShape & { ring: P2[] })[]>();
export function kerbFills(world: WorldData): (RoadShape & { ring: P2[] })[] {
  const hit = fillsCache.get(world);
  if (hit) return hit;
  const k = world.kerbReturns ?? [],
    tapers = world.kerbReturnTapers ?? [],
    owner: Record<number, RoadDef['kind']> = { 0: 'service', 1: 'campus', 2: 'primary', 3: 'expressway' },
    out: (RoadShape & { ring: P2[] })[] = [],
    returnCentres: [number, number, number][] = [];
  for (let i = 0; i + 8 < k.length; i += 9) {
    const [ox, oz, R, ax, az, bx, bz, ca, cb] = k.slice(i, i + 9),
      kind = owner[Math.max(ca, cb)];
    returnCentres.push([ox, oz, R]);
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
    pos = new Map<string, P2>(),
    jboxPolys: P2[][] = [];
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
          const d = e3.to;
          if (d === a || d === b || !(adj.get(d) ?? []).some((e) => e.to === a)) continue;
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
          jboxPolys.push(ring);
          out.push({
            ring,
            box: bbox(ring),
            road: { id: `jbox-${boxId++}`, kind: 'primary', pts: ring.map(([x, z]): [number, number] => [x, z]), width: 0 },
            dist: (x, z) => signedDist(ring, x, z),
          });
        }
      }
    }

  // Median-opening bullnoses (LTA SDRE14/9/TMM2): round the square median corners where a short crossing link
  // cuts between two parallel one-way carriageways of a dual carriageway.
  const atNode = new Map<string, { r: RoadDef; start: boolean }[]>();
  for (const r of drive)
    for (const start of [true, false]) {
      const k0 = nkey(start ? r.pts[0] : r.pts[r.pts.length - 1]);
      atNode.set(k0, [...(atNode.get(k0) ?? []), { r, start }]);
    }
  const heading = (r: RoadDef, start: boolean): P2 => {
    const pts = start ? r.pts : [...r.pts].reverse(),
      o = pts[0];
    let q = pts[1];
    for (const p of pts.slice(1)) {
      q = p;
      if (dist2(p, o) > 4) break;
    }
    const L = dist2(q, o) || 1;
    return [(q[0] - o[0]) / L, (q[1] - o[1]) / L];
  };
  const segLen = (r: RoadDef) => {
    let L = 0;
    for (let i = 1; i < r.pts.length; i++) L += dist2(r.pts[i - 1], r.pts[i]);
    return L;
  };
  let medId = 0;
  for (const link of drive) {
    const Llink = segLen(link);
    if (Llink < 6 || Llink > 32) continue;
    const p0 = link.pts[0],
      p1 = link.pts[link.pts.length - 1],
      k0 = nkey(p0),
      k1 = nkey(p1),
      v0 = heading(link, true),
      v1 = heading(link, false),
      perp0 = (atNode.get(k0) ?? []).filter((e) => e.r !== link && !e.r.twoWay && e.r.kind !== 'service' && e.r.kind !== 'expressway' && Math.abs(heading(e.r, e.start)[0] * v0[0] + heading(e.r, e.start)[1] * v0[1]) < 0.6),
      perp1 = (atNode.get(k1) ?? []).filter((e) => e.r !== link && !e.r.twoWay && e.r.kind !== 'service' && e.r.kind !== 'expressway' && Math.abs(heading(e.r, e.start)[0] * v1[0] + heading(e.r, e.start)[1] * v1[1]) < 0.6);
    if (!perp0.length || !perp1.length) continue;
    // Reference axis u along the first carriageway; side points across the median from p0 toward p1.
    const u0 = heading(perp0[0].r, perp0[0].start),
      d1Ref = heading(perp1[0].r, perp1[0].start);
    if (Math.abs(u0[0] * d1Ref[0] + u0[1] * d1Ref[1]) < 0.85) continue;
    const sx = p1[0] - p0[0],
      sz = p1[1] - p0[1],
      proj = sx * u0[0] + sz * u0[1],
      mx = sx - proj * u0[0],
      mz = sz - proj * u0[1],
      sep = Math.hypot(mx, mz);
    if (sep < 3) continue;
    const side0: P2 = [mx / sep, mz / sep];
    for (const sgn of [1, -1] as const) {
      const u: P2 = [u0[0] * sgn, u0[1] * sgn],
        arm0 = perp0.find((e) => {
          const d = heading(e.r, e.start);
          return d[0] * u[0] + d[1] * u[1] > 0.85;
        }),
        arm1 = perp1.find((e) => {
          const d = heading(e.r, e.start);
          return d[0] * u[0] + d[1] * u[1] > 0.85;
        });
      if (!arm0 || !arm1) continue;
      const clearM = sep - (arm0.r.width + arm1.r.width) / 2;
      if (clearM < 1.2 || clearM > 14) continue;
      // Probe into the median on this side of the crossing link; skip if inside a cross-junction box.
      const probe: P2 = [(p0[0] + p1[0]) / 2 + u[0] * (link.width / 2 + 2), (p0[1] + p1[1]) / 2 + u[1] * (link.width / 2 + 2)];
      if (jboxPolys.some((j) => inside(j, probe[0], probe[1]))) continue;
      const Rbase = Math.min(clearM * 0.45, 2.4);
      const corners: { p: P2; arm: { r: RoadDef; start: boolean }; vLink: P2; nMed: P2 }[] = [
        { p: p0, arm: arm0, vLink: v0, nMed: side0 },
        { p: p1, arm: arm1, vLink: v1, nMed: [-side0[0], -side0[1]] },
      ];
      for (const { p, arm, vLink, nMed } of corners) {
        const t1 = heading(arm.r, arm.start),
          // Outward-from-asphalt normal of the main carriageway into the median.
          n1dot = -t1[1] * nMed[0] + t1[0] * nMed[1],
          n1: P2 = n1dot >= 0 ? [-t1[1], t1[0]] : [t1[1], -t1[0]],
          // Outward-from-asphalt normal of the crossing link toward this median side (along u).
          n2dot = -vLink[1] * u[0] + vLink[0] * u[1],
          n2: P2 = n2dot >= 0 ? [-vLink[1], vLink[0]] : [vLink[1], -vLink[0]],
          det = n1[0] * n2[1] - n1[1] * n2[0],
          dot = n1[0] * n2[0] + n1[1] * n2[1];
        if (Math.abs(det) < 0.35 || 1 + dot < 0.2) continue;
        // Intersection P of the two kerb lines: (x - p)·n1 = hw1 and (x - p)·n2 = hw2.
        const hw1 = arm.r.width / 2,
          hw2 = link.width / 2,
          px = p[0] + (hw1 * n2[1] - hw2 * n1[1]) / det,
          pz = p[1] + (n1[0] * hw2 - n2[0] * hw1) / det,
          tanFactor = Math.sqrt((1 - dot) / (1 + dot)),
          maxR = Math.min(Rbase, (0.45 * Math.min(Llink, segLen(arm.r))) / Math.max(tanFactor, 0.25));
        if (maxR < 0.5) continue;
        const ox = px + ((n1[0] + n2[0]) * maxR) / (1 + dot),
          oz = pz + ((n1[1] + n2[1]) * maxR) / (1 + dot);
        if (returnCentres.some(([rx, rz, rR]) => Math.hypot(rx - ox, rz - oz) < rR + maxR + 0.5)) continue;
        const shape = filletShape(ox, oz, maxR, -n1[0], -n1[1], -n2[0], -n2[1], arm.r.kind, `med-${medId++}`);
        if (shape) {
          returnCentres.push([ox, oz, maxR]);
          out.push(shape);
        }
      }
    }
  }
  fillsCache.set(world, out);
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
    if (r.length > 5) {
      const t = tidy(r);
      // Drop degenerate marching-squares slivers (< 3 vertices or tiny < 1.2 m2 micro-specks inside junctions).
      if (t.length >= 3 && Math.abs(area(t)) >= 1.2) rings.push(t);
    }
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
