import { surf, type Builder } from '../builder.ts';
import { bbox, dist2, edgeNormal, inside, segDist, type P2, type P3 } from '../geom.ts';
import { packSurface } from '../mesh.ts';
import type { Terrain } from '../terrain.ts';
import type { RoadDef } from '../world.ts';
import { simplify3, strip } from './drape.ts';
import { laneLines } from './markings.ts';
import type { Deck, DeckPlan } from './decks.ts';
import { deckAt } from './decks.ts';
import { DRIVE, Grid, PATHS, type Outline } from './outline.ts';
import { RAIL } from './parts.ts';
import { closed, type Passages } from './passages.ts';
import { Track } from './path.ts';
import type { Flight } from './stairs.ts';
import { cuboid, extrude, frame, guard, railing, rect } from './solids.ts';

const asphalt = surf('membrane', '#5d5f61'),
  /** ucc-sports.md section 5: deck #ABA9A6, parapet pale concrete. */
  slab = surf('concrete', '#aba9a6'),
  girder = surf('concrete', '#bdbab2'),
  white = surf('paint', '#dedcd2'),
  yellow = surf('paint', '#dcaa35');

/** Guess: pier spacing is typical for each kind; collegelink photos show haunched piers but not where they stand. */
const SPAN = { vehicle: 24, foot: 14 };

/** Mitred offsets of an open path with per-vertex distances, positive to the left of travel (dz, -dx). */
function varSides(p: readonly P2[], off: readonly number[]): P2[] {
  const n = p.length;
  return p.map((q, i) => {
    const a = edgeNormal(p[Math.max(0, i - 1)], p[Math.max(1, i)]),
      b = edgeNormal(p[Math.min(n - 2, i)], p[Math.min(n - 1, i + 1)]),
      x = a[0] + b[0],
      z = a[1] + b[1],
      k = Math.min(2, 2 / Math.max(0.1, x * x + z * z));
    return [q[0] + x * k * off[i], q[1] + z * k * off[i]];
  });
}

export function bridges(b: Builder, plan: DeckPlan, t: Terrain, o: Outline, roads: readonly RoadDef[], ways: Passages, flights: readonly Flight[], near: (x: number, z: number, pad?: number) => boolean) {
  const all = [...plan.decks.values()],
    grid = new Grid<{ d: Deck; a: P2; b: P2; half: number }>(16),
    below = new Grid<{ a: P2; b: P2; half: number }>(16),
    placedPiers = new Grid<{ p: P2; vehicle: boolean }>(24);
  for (const d of all) for (let i = 1; i < d.pts.length; i++) grid.add(bbox([d.pts[i - 1], d.pts[i]]), { d, a: d.pts[i - 1], b: d.pts[i], half: d.road.width / 2 }, d.road.width / 2 + 1);
  for (const r of roads)
    if ((DRIVE.has(r.kind) || PATHS.has(r.kind)) && (!r.bridge || r.kind === 'steps') && !r.tunnel && !r.indoor)
      for (let i = 1; i < r.pts.length; i++) below.add(bbox([r.pts[i - 1], r.pts[i]]), { a: r.pts[i - 1], b: r.pts[i], half: r.width / 2 + 1 }, r.width / 2 + 1);
  /** Piers keep out of roads and paths. */
  const onRoad = (p: P2) => below.at(p[0], p[1]).some((s) => segDist(p[0], p[1], s.a, s.b) < s.half);
  const nearPier = (p: P2, minD: number) => {
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++)
        if (placedPiers.at(p[0] + dx * 24, p[1] + dz * 24).some((q) => dist2(q.p, p) < minD)) return true;
    return false;
  };
  /** Another deck at this height carries on here, so nothing may fence it off. */
  const shared = (d: Deck, p: P2, y: number) =>
    grid.at(p[0], p[1]).some((s) => {
      if (s.d === d || Math.abs(deckAt(s.d, p[0], p[1]) - y) >= 0.8) return false;
      // Same-type deck overlap, OR a footway edge lying inside a vehicle bridge deck (e.g. Clementi Road sidewalk).
      if (s.d.vehicle === d.vehicle) return segDist(p[0], p[1], s.a, s.b) < s.half - 0.15;
      return !d.vehicle && s.d.vehicle && segDist(p[0], p[1], s.a, s.b) < s.half + 0.25;
    });
  /** True when a point lies inside another overlapping vehicle deck's ribbon at the same height (excluding round endcaps). */
  const inOtherVehicleDeck = (d: Deck, p: P2, y: number) =>
    grid.at(p[0], p[1]).some((s) => {
      if (s.d === d || !s.d.vehicle || Math.abs(deckAt(s.d, p[0], p[1]) - y) >= 0.8) return false;
      const dx = s.b[0] - s.a[0],
        dz = s.b[1] - s.a[1],
        L2 = dx * dx + dz * dz;
      if (L2 < 1e-6) return false;
      const t = ((p[0] - s.a[0]) * dx + (p[1] - s.a[1]) * dz) / L2;
      if (t <= 0.01 || t >= 0.99) return false;
      return Math.hypot(p[0] - s.a[0] - t * dx, p[1] - s.a[1] - t * dz) < s.half - 0.05;
    });
  /** True when a footway deck runs right alongside or over a vehicle deck (carried by the road's own box girder). */
  const onVehicleDeck = (d: Deck, p: P2, y: number) =>
    !d.vehicle && grid.at(p[0], p[1]).some((s) => s.d.vehicle && segDist(p[0], p[1], s.a, s.b) < s.half + d.road.width / 2 + 0.8 && Math.abs(deckAt(s.d, p[0], p[1]) - y) < 0.8);

  /**
   * Per-vertex half-width along a deck: when a wider vehicle bridge way joins a narrower chained vehicle bridge way
   * (e.g. SBV 16.6 -> 10.2 m, Clementi Road 13.4 -> 10.2 m), taper smoothly into the joint so no vertical cliff step
   * or broken parapet opens between them.
   */
  const halfWidths = (d: Deck): number[] => {
    const base = d.road.width / 2,
      hw = d.pts.map(() => base);
    if (!d.vehicle) return hw;
    const L = d.s[d.s.length - 1];
    if (L < 2) return hw;
    for (const start of [true, false]) {
      const end = start ? d.pts[0] : d.pts[d.pts.length - 1],
        joined = [...new Set(grid.at(end[0], end[1]).map((s) => s.d))].filter(
          (o) => o !== d && o.vehicle && (dist2(o.pts[0], end) < 1 || dist2(o.pts[o.pts.length - 1], end) < 1),
        );
      if (!joined.length) continue;
      const target = Math.max(...joined.map((o) => o.road.width)) / 2;
      if (target >= base - 0.3) continue;
      const dh = base - target,
        taperLen = L <= 25 ? L : Math.min(12 * dh, L * 0.5);
      if (taperLen < 1) continue;
      for (let i = 0; i < d.s.length; i++) {
        const distFromEnd = start ? d.s[i] : L - d.s[i];
        if (distFromEnd < taperLen) hw[i] = Math.min(hw[i], target + (dh * distFromEnd) / taperLen);
      }
    }
    return hw;
  };

  /** Offsets of a deck's centre line, mitred with the deck it runs on into so no wedge opens between them. */
  const beside = (d: Deck, off: readonly number[]): P2[] => {
    const beyond = (end: P2, before: P2): P2[] => {
      const next = grid
        .at(end[0], end[1])
        .filter((s) => s.d !== d && s.d.vehicle === d.vehicle)
        .flatMap(({ d: o }) => [o.pts, o.pts.slice().reverse()].filter((q) => dist2(q[0], end) < 0.3).map((q) => q[1]))
        .map((q) => ({ q, turn: ((end[0] - before[0]) * (q[0] - end[0]) + (end[1] - before[1]) * (q[1] - end[1])) / (dist2(before, end) * dist2(end, q) || 1) }))
        .sort((a, b) => b.turn - a.turn)[0];
      return next && next.turn > 0.8 ? [next.q] : [];
    };
    const n = d.pts.length,
      first = beyond(d.pts[0], d.pts[1]),
      rest = beyond(d.pts[n - 1], d.pts[n - 2]),
      extOff = [...(first.length ? [off[0]] : []), ...off, ...(rest.length ? [off[n - 1]] : [])];
    return varSides([...first, ...d.pts, ...rest], extOff).slice(first.length, first.length + n);
  };

  for (const d of all) {
    if (!d.pts.some((p) => near(p[0], p[1]))) continue;
    const hw = halfWidths(d),
      path = d.pts.map((p, i): P3 => [p[0], d.y[i], p[1]]),
      L = beside(d, hw),
      R = beside(d, hw.map((v) => -v)),
      insetFactor = d.vehicle ? 0.55 : 0.75,
      IL = beside(d, hw.map((v) => v * insetFactor)),
      IR = beside(d, hw.map((v) => -v * insetFactor)),
      top = packSurface(d.vehicle ? asphalt : slab),
      e = packSurface(girder),
      clear = d.y.map((y, i) => y - d.g[i]),
      carried = d.pts.map((p, i) => onVehicleDeck(d, p, d.y[i]));
    for (let i = 0; i < path.length - 1; i++) {
      const P = (p: P2, k: number, drop: number): P3 => [p[0], d.y[k] - drop, p[1]],
        n = edgeNormal(d.pts[i], d.pts[i + 1]),
        // A deck on the ground needs a buried edge, not a girder.
        lip = d.vehicle ? 0.35 : carried[i] && carried[i + 1] ? 0.18 : 0.3,
        // One whose high side carries it reaches down to the low one.
        skirt = [i, i + 1].map((k) => Math.max(lip, Math.min(1.5, d.y[k] - d.low[k] + 0.15))),
        hasGirder = Math.max(clear[i], clear[i + 1]) > d.thick && !(carried[i] && carried[i + 1]),
        deep = hasGirder ? d.thick : lip,
        [side0, side1] = hasGirder ? [lip, lip] : skirt;
      for (const m of b.lods) m.quad(P(L[i], i, 0), P(L[i + 1], i + 1, 0), P(R[i + 1], i + 1, 0), P(R[i], i, 0), [0, 1, 0], top);
      for (const m of b.lods.slice(0, 3)) {
        for (const [E, s] of [
          [L, 1],
          [R, -1],
        ] as const)
          m.quad(P(E[i], i, side0), P(E[i + 1], i + 1, side1), P(E[i + 1], i + 1, 0), P(E[i], i, 0), [n[0] * s, 0, n[1] * s], e);
        // Mitred box girder: its underside slopes in cleanly without wedges on curves.
        const il0 = hasGirder ? IL[i] : L[i],
          il1 = hasGirder ? IL[i + 1] : L[i + 1],
          ir0 = hasGirder ? IR[i] : R[i],
          ir1 = hasGirder ? IR[i + 1] : R[i + 1];
        if (hasGirder) {
          m.quad(P(L[i], i, lip), P(L[i + 1], i + 1, lip), P(il1, i + 1, deep), P(il0, i, deep), [n[0] * 0.5, -0.86, n[1] * 0.5], e);
          m.quad(P(R[i], i, lip), P(R[i + 1], i + 1, lip), P(ir1, i + 1, deep), P(ir0, i, deep), [-n[0] * 0.5, -0.86, -n[1] * 0.5], e);
        }
        m.quad(P(il0, i, deep), P(il1, i + 1, deep), P(ir1, i + 1, deep), P(ir0, i, deep), [0, -1, 0], e);
      }
      b.floor([L[i], L[i + 1], R[i + 1], R[i]], (d.y[i] + d.y[i + 1]) / 2);
    }
    if (d.lifted && !carried.every(Boolean)) abutments(b, d, L, R);
    edges(b, d, hw, (off) => beside(d, off), shared, o, ways);
    // Nothing carries on from an end right above the foot of a flight: rail it off.
    if (d.lifted && !d.vehicle)
      for (const k of [0, d.pts.length - 1])
        if (flights.some((f) => [f.treads[0].a, f.treads[f.treads.length - 1].b].some((p, i) => dist2(p, d.pts[k]) < 1 && d.y[k] - f.treads[i ? f.treads.length - 1 : 0].y > 2)))
          railing(b, [L[k], R[k]].map((p): P3 => [p[0], d.y[k], p[1]]), RAIL.bridge);
    // The lift's doors close a deck that ends at an elevator (the shaft itself has no footprint to draw).
    if (d.lifted && d.road.liftEnd)
      for (const k of [0, d.pts.length - 1])
        if (dist2(d.pts[k], d.road.liftEnd) < 1) b.barrier([L[k], R[k]], d.y[k] - 0.3, d.y[k] + 2.2);
    if (d.vehicle && d.road.kind !== 'service') lanes(b, d, hw, (p) => inOtherVehicleDeck(d, [p[0], p[2]], p[1]));
    let since = Infinity;
    for (let i = 0; i < path.length; i++) {
      if (i) since += dist2(d.pts[i - 1], d.pts[i]);
      if (carried[i]) continue;
      const end = i === 0 || i === path.length - 1,
        room = clear[i] - d.thick;
      if (room < 1.2 || (since < (d.vehicle ? SPAN.vehicle : SPAN.foot) && !end)) continue;
      // A chain of ways is one structure: no pier at every joint, and never bunched with a neighbour's pier.
      if (
        end &&
        grid.at(...(d.pts[i] as [number, number])).some((s) => s.d !== d && (dist2(s.d.pts[0], d.pts[i]) < 1 || dist2(s.d.pts[s.d.pts.length - 1], d.pts[i]) < 1))
      )
        continue;
      const [x, z] = d.pts[i],
        y = d.y[i] - d.thick + 0.02;
      if (nearPier([x, z], d.vehicle ? 10 : 8)) continue;
      if (d.vehicle) {
        const curHalf = hw[i],
          w = curHalf * 0.48,
          n = edgeNormal(d.pts[Math.max(0, i - 1)], d.pts[Math.max(1, i)]),
          cols: P2[] = curHalf > 4 ? [[x - n[0] * w, z - n[1] * w], [x + n[0] * w, z + n[1] * w]] : [[x, z]];
        // Every column in the bent must keep clear of roads below and ground at its own (px, pz).
        if (cols.some((c) => onRoad(c))) continue;
        since = 0;
        for (const [px, pz] of cols) b.column(px, pz, 0.65, t.at(px, pz) - 1.8, y, girder, 'far');
        // Concrete crosshead cap beam joining twin columns under the box girder.
        if (cols.length === 2) {
          const f = frame(x, y, z, Math.atan2(-n[1], n[0]));
          cuboid(b.lods.slice(0, 3), f, [-w - 0.85, w + 0.85], [-0.65, 0.05], [-0.75, 0.75], girder, true);
        }
        placedPiers.add([x, z, x, z], { p: [x, z], vehicle: true });
      } else {
        if (onRoad([x, z])) continue;
        since = 0;
        b.column(x, z, 0.3, t.at(x, z) - 0.8, y, girder, 'far');
        placedPiers.add([x, z, x, z], { p: [x, z], vehicle: false });
      }
    }
  }
}

/** Solid ends where a lifted deck meets a bank lower than its underside. */
function abutments(b: Builder, d: Deck, L: P2[], R: P2[]) {
  const n = d.pts.length - 1,
    c = packSurface(girder);
  for (let i = 0; i < n; i++) {
    const c0 = d.y[i] - d.g[i],
      c1 = d.y[i + 1] - d.g[i + 1];
    // Below head height nobody passes under: close the sides down to the ground.
    if (Math.min(c0, c1) - d.thick > 1.6 || Math.max(c0, c1) < 0.3) continue;
    const N = edgeNormal(d.pts[i], d.pts[i + 1]);
    for (const [E, s] of [
      [L, 1],
      [R, -1],
    ] as const) {
      const a = E[i],
        e = E[i + 1],
        lo = Math.min(d.g[i], d.g[i + 1]) - 1.5;
      for (const m of b.lods.slice(0, 3)) m.quad([a[0], lo, a[1]], [e[0], lo, e[1]], [e[0], d.y[i + 1] - 0.3, e[1]], [a[0], d.y[i] - 0.3, a[1]], [N[0] * s, 0, N[1] * s], c);
      b.barrier([a, e], lo, Math.min(d.y[i], d.y[i + 1]) - 0.3);
    }
  }
}

function floorsNear(b: Builder, pts: readonly P2[], pad: number): { ring: P2[]; y: number }[] {
  const [x0, z0, x1, z1] = bbox(pts as P2[]),
    out: { ring: P2[]; y: number }[] = [];
  for (let i = 0; i < b.floors.length; i += 2 + b.floors[i] * 2) {
    const [n, y] = [b.floors[i], b.floors[i + 1]],
      ring = Array.from({ length: n }, (_, k): P2 => [b.floors[i + 2 + k * 2], b.floors[i + 3 + k * 2]]),
      [a, c, d, e] = bbox(ring);
    if (a < x1 + pad && d > x0 - pad && c < z1 + pad && e > z0 - pad) out.push({ ring, y });
  }
  return out;
}

function edges(
  b: Builder,
  d: Deck,
  hw: readonly number[],
  beside: (off: readonly number[]) => P2[],
  shared: (d: Deck, p: P2, y: number) => boolean,
  o: Outline,
  ways: Passages,
) {
  const lods = b.lods.slice(0, 3),
    nearFloors = d.vehicle ? floorsNear(b, d.pts, Math.max(...hw) + 2) : [];
  for (const s of [1, -1]) {
    const inner = beside(hw.map((v) => (v - 0.14) * s)),
      outer = d.vehicle ? beside(hw.map((v) => (v + 0.65) * s)) : [];
    const ground = (i: number) => Math.min(d.y[i] - d.g[i], d.y[i] - d.rest[i] + 0.05),
      path = inner.map((e, i): P3 => [e[0], d.y[i], e[1]]);
    const hasSideFloor = (p: P3, i: number) => {
      if (!nearFloors.length) return false;
      const dx = outer[i][0] - inner[i][0],
        dz = outer[i][1] - inner[i][1],
        L = Math.hypot(dx, dz) || 1,
        ox = p[0] + (dx / L) * 0.75,
        oz = p[2] + (dz / L) * 0.75;
      return nearFloors.some((f) => Math.abs(f.y - p[1]) < 0.75 && inside(f.ring, ox, oz));
    };
    // Railings start where a fall starts; a deck lying on a road, lawn, or flush plaza/bus-stop slab has none. A parapet stops where a footway runs over it.
    const open = (p: P3) => {
      const i = nearest(d, p),
        gap = ground(i);
      return (
        gap < (d.vehicle ? 0.35 : 0.45) ||
        shared(d, [p[0], p[2]], p[1]) ||
        hasSideFloor(p, i) ||
        (gap < 1 && o.dist(p[0], p[2]) > 0.4) ||
        ways.through(d.road.id, p, d.vehicle ? 0.7 : Infinity)
      );
    };
    for (const part of closed(path, open)) {
      const run = simplify3(part, 0.02);
      if (d.vehicle) {
        // LTA stepped concrete crash barrier / parapet (kerb toe facing the carriageway, vertical outer face).
        const toe = -0.26 * s,
          inTop = -0.11 * s,
          out = 0.13 * s,
          profile: P2[] = [
            [toe, -0.05],
            [out, -0.05],
            [out, 0.88],
            [inTop, 0.88],
            [inTop, 0.28],
            [toe, 0.14],
          ];
        extrude(lods, run, profile, girder);
        // Campus bridges keep the low rail of collegelink-02; LTA roads have the 1.5 m P1 parapet.
        railing(b, run.map((p): P3 => [p[0], p[1] + 0.86, p[2]]), d.road.kind === 'campus' || d.road.kind === 'service' ? RAIL.parapet : RAIL.lta, false);
      } else {
        extrude([b.lods[0]], run, rect(0, -0.02, 0.2, 0.17), slab);
        railing(b, run.map((p): P3 => [p[0], p[1] + 0.15, p[2]]), RAIL.bridge, false);
      }
      guard(b, simplify3(part, 0.12), 0.3, 1.1);
    }
  }
}
const nearest = (d: Deck, p: P3) => d.pts.reduce((m, q, i) => (dist2(q, [p[0], p[2]]) < dist2(d.pts[m], [p[0], p[2]]) ? i : m), 0);

function lanes(b: Builder, d: Deck, hw: readonly number[], overlap: (p: P3) => boolean) {
  const tr = new Track(d.pts);
  laneLines(d.road, tr, [[0, tr.length]], (path, width) => {
    const p = path.map((q): P3 => [q[0], deckAt(d, q[0], q[1]), q[1]]);
    if (p.length > 1) b.lods.slice(0, 2).forEach((m, l) => strip(m, p, width / 2, 0.022 * (1 + l), packSurface(white)));
  });
  // Double yellow kerb lines on campus vehicle bridges (clear of the barrier toe and overlapping merging decks).
  if (d.road.kind === 'campus' && d.road.yellowLines !== false && d.road.width > 5) {
    for (const s of [1, -1])
      for (const inset of [0.55, 0.8]) {
        const pts = varSides(
          d.pts,
          hw.map((v) => Math.max(0.4, v - inset) * s),
        ).map((q, i): P3 => [q[0], d.y[i], q[1]]);
        for (const part of closed(pts, overlap))
          if (part.length > 1) strip(b.lods[0], part, 0.05, 0.022, packSurface(yellow));
      }
  }
}
