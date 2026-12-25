import { surf, type Builder } from '../builder.ts';
import { bbox, dist2, edgeNormal, segDist, type P2, type P3 } from '../geom.ts';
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
import { extrude, flat, railing, rect, sides } from './solids.ts';

const asphalt = surf('membrane', '#5d5f61'),
  /** ucc-sports.md section 5: deck #ABA9A6, parapet pale concrete. */
  slab = surf('concrete', '#aba9a6'),
  girder = surf('concrete', '#bdbab2'),
  white = surf('paint', '#dedcd2');

/** Guess: pier spacing is typical for each kind; collegelink photos show haunched piers but not where they stand. */
const SPAN = { vehicle: 24, foot: 14 };

export function bridges(b: Builder, plan: DeckPlan, t: Terrain, o: Outline, roads: readonly RoadDef[], ways: Passages, near: (x: number, z: number, pad?: number) => boolean) {
  const all = [...plan.decks.values()],
    grid = new Grid<{ d: Deck; a: P2; b: P2; half: number }>(16),
    below = new Grid<{ a: P2; b: P2; half: number }>(16);
  for (const d of all) for (let i = 1; i < d.pts.length; i++) grid.add(bbox([d.pts[i - 1], d.pts[i]]), { d, a: d.pts[i - 1], b: d.pts[i], half: d.road.width / 2 }, d.road.width / 2 + 1);
  for (const r of roads)
    if ((DRIVE.has(r.kind) || PATHS.has(r.kind)) && (!r.bridge || r.kind === 'steps') && !r.tunnel && !r.indoor)
      for (let i = 1; i < r.pts.length; i++) below.add(bbox([r.pts[i - 1], r.pts[i]]), { a: r.pts[i - 1], b: r.pts[i], half: r.width / 2 + 1 }, r.width / 2 + 1);
  /** Piers keep out of roads and paths. */
  const onRoad = (p: P2) => below.at(p[0], p[1]).some((s) => segDist(p[0], p[1], s.a, s.b) < s.half);
  /** Another deck at this height carries on here, so nothing may fence it off. */
  const shared = (d: Deck, p: P2, y: number) =>
    grid.at(p[0], p[1]).some((s) => s.d !== d && s.d.vehicle === d.vehicle && segDist(p[0], p[1], s.a, s.b) < s.half - 0.15 && Math.abs(deckAt(s.d, p[0], p[1]) - y) < 0.6);

  /** Offsets of a deck's centre line, mitred with the deck it runs on into so no wedge opens between them. */
  const beside = (d: Deck, off: number): P2[] => {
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
      rest = beyond(d.pts[n - 1], d.pts[n - 2]);
    return sides([...first, ...d.pts, ...rest], off).slice(first.length, first.length + n);
  };

  for (const d of all) {
    if (!d.pts.some((p) => near(p[0], p[1]))) continue;
    const half = d.road.width / 2,
      path = d.pts.map((p, i): P3 => [p[0], d.y[i], p[1]]),
      L = beside(d, half),
      R = beside(d, -half),
      top = packSurface(d.vehicle ? asphalt : slab),
      e = packSurface(girder),
      clear = d.y.map((y, i) => y - d.g[i]);
    for (let i = 0; i < path.length - 1; i++) {
      const P = (p: P2, k: number, drop: number): P3 => [p[0], d.y[k] - drop, p[1]],
        n = edgeNormal(d.pts[i], d.pts[i + 1]),
        // A deck on the ground needs a buried edge, not a girder.
        lip = d.vehicle ? 0.35 : 0.3,
        deep = Math.max(clear[i], clear[i + 1]) > d.thick ? d.thick : lip;
      for (const m of b.lods) m.quad(P(L[i], i, 0), P(L[i + 1], i + 1, 0), P(R[i + 1], i + 1, 0), P(R[i], i, 0), [0, 1, 0], top);
      for (const m of b.lods.slice(0, 3)) {
        for (const [E, s] of [
          [L, 1],
          [R, -1],
        ] as const)
          m.quad(P(E[i], i, lip), P(E[i + 1], i + 1, lip), P(E[i + 1], i + 1, 0), P(E[i], i, 0), [n[0] * s, 0, n[1] * s], e);
        // The box girder: its underside slopes in from the deck edge.
        const inset = deep > lip ? (d.vehicle ? 0.55 : 0.75) : 1,
          IL = sides([d.pts[i], d.pts[i + 1]], half * inset),
          IR = sides([d.pts[i], d.pts[i + 1]], -half * inset);
        m.quad(P(L[i], i, lip), P(L[i + 1], i + 1, lip), P(IL[1], i + 1, deep), P(IL[0], i, deep), [n[0] * 0.5, -0.86, n[1] * 0.5], e);
        m.quad(P(R[i], i, lip), P(R[i + 1], i + 1, lip), P(IR[1], i + 1, deep), P(IR[0], i, deep), [-n[0] * 0.5, -0.86, -n[1] * 0.5], e);
        m.quad(P(IL[0], i, deep), P(IL[1], i + 1, deep), P(IR[1], i + 1, deep), P(IR[0], i, deep), [0, -1, 0], e);
      }
      b.floor([L[i], L[i + 1], R[i + 1], R[i]], (d.y[i] + d.y[i + 1]) / 2);
    }
    if (d.lifted) abutments(b, d, L, R);
    edges(b, d, (off) => beside(d, off), shared, o, ways);
    // The lift's doors close a deck that ends at an elevator (the shaft itself has no footprint to draw).
    if (d.lifted && d.road.liftEnd)
      for (const k of [0, d.pts.length - 1])
        if (dist2(d.pts[k], d.road.liftEnd) < 1) b.barrier([L[k], R[k]], d.y[k] - 0.3, d.y[k] + 2.2);
    if (d.vehicle && d.road.kind !== 'service') lanes(b, d);
    let since = Infinity;
    for (let i = 0; i < path.length; i++) {
      if (i) since += dist2(d.pts[i - 1], d.pts[i]);
      const end = i === 0 || i === path.length - 1,
        room = clear[i] - d.thick;
      if (room < 1.2 || (since < (d.vehicle ? SPAN.vehicle : SPAN.foot) && !end)) continue;
      // A chain of ways is one structure: no pier at every joint, and never one on a road below.
      if (end && grid.at(...(d.pts[i] as [number, number])).some((s) => s.d !== d && dist2(s.d.pts[0], d.pts[i]) < 1)) continue;
      if (onRoad(d.pts[i])) continue;
      since = 0;
      const [x, z] = d.pts[i],
        y = d.y[i] - d.thick + 0.02;
      if (d.vehicle) {
        const w = half * 0.5,
          n = edgeNormal(d.pts[Math.max(0, i - 1)], d.pts[Math.max(1, i)]);
        for (const s of [-1, 1]) if (half > 4 || s > 0) b.column(x + (half > 4 ? n[0] * w * s : 0), z + (half > 4 ? n[1] * w * s : 0), 0.6, t.at(x, z) - 1.5, y, girder, 'far');
      } else b.column(x, z, 0.3, t.at(x, z) - 0.6, y, girder, 'far');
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

function edges(b: Builder, d: Deck, beside: (off: number) => P2[], shared: (d: Deck, p: P2, y: number) => boolean, o: Outline, ways: Passages) {
  const half = d.road.width / 2,
    lods = b.lods.slice(0, 3);
  for (const s of [1, -1]) {
    const inner = beside((half - 0.14) * s);
    const ground = (i: number) => d.y[i] - d.g[i],
      path = inner.map((e, i): P3 => [e[0], d.y[i], e[1]]);
    // Railings start where a fall starts; a deck lying on a road or lawn has none. A parapet stops where a footway runs over it.
    const open = (p: P3) => {
      const i = nearest(d, p),
        gap = ground(i);
      return gap < (d.vehicle ? 0.35 : 0.45) || shared(d, [p[0], p[2]], p[1]) || (gap < 1 && o.dist(p[0], p[2]) > 0.4) || ways.through(d.road.id, p, d.vehicle ? 0.7 : Infinity);
    };
    for (const part of closed(path, open)) {
      const run = simplify3(part, 0.02);
      if (d.vehicle) {
        extrude(lods, run, rect(0, -0.05, 0.25, 0.9), girder);
        railing(b, run.map((p): P3 => [p[0], p[1] + 0.85, p[2]]), RAIL.parapet, false);
      } else {
        extrude([b.lods[0]], run, rect(0, -0.02, 0.2, 0.17), slab);
        railing(b, run.map((p): P3 => [p[0], p[1] + 0.15, p[2]]), RAIL.bridge, false);
      }
      const walls = simplify3(part, 0.12);
      for (let i = 1; i < walls.length; i++) b.barrier([flat(walls[i - 1]), flat(walls[i])], Math.min(walls[i - 1][1], walls[i][1]) - 0.3, Math.max(walls[i - 1][1], walls[i][1]) + 1.1);
    }
  }
}
const nearest = (d: Deck, p: P3) => d.pts.reduce((m, q, i) => (dist2(q, [p[0], p[2]]) < dist2(d.pts[m], [p[0], p[2]]) ? i : m), 0);

function lanes(b: Builder, d: Deck) {
  const tr = new Track(d.pts);
  laneLines(d.road, tr, [[0, tr.length]], (path, width) => {
    const p = path.map((q): P3 => [q[0], deckAt(d, q[0], q[1]), q[1]]);
    if (p.length > 1) b.lods.slice(0, 2).forEach((m, l) => strip(m, p, width / 2, 0.012 * (1 + l), packSurface(white)));
  });
}
