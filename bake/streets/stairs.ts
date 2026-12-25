import { surf, type Builder } from '../builder.ts';
import { edgeNormal, lerp, smooth, type P2, type P3 } from '../geom.ts';
import { packSurface } from '../mesh.ts';
import type { Terrain } from '../terrain.ts';
import type { RoadDef, WorldData } from '../world.ts';
import { groundAt, simplify3 } from './drape.ts';
import { RAIL } from './parts.ts';
import { closed, type Passages } from './passages.ts';
import { Track } from './path.ts';
import { flat, railing, sides } from './solids.ts';

/**
 * Every outdoor OSM steps way becomes level treads along its whole line: tread k covers the stretch where the ground
 * lies between level k - 1 and level k, so treads never sink into the slope and shallow stretches become landings.
 */
export interface Tread {
  a: P2;
  b: P2;
  y: number;
  /** Lowest ground under it. */
  low: number;
}
export interface Flight {
  road: RoadDef;
  half: number;
  treads: Tread[];
  rails: boolean;
}

/** Riser when OSM has no step_count: a guess. Counted steps are used where they give a believable riser. */
const RISER = 0.16,
  COUNTED: P2 = [0.05, 0.25],
  SAMPLE = 0.05,
  /** Untagged flights get rails where a tread stands this far clear of the slope. */
  PROUD = 0.5,
  TURN_JOIN = 3,
  RAIL_INSET = 0.12;

const concrete = surf('concrete', '#b9b6ac'),
  side = surf('concrete', '#a8a59b');

/** Share of the climb done by `s` metres along a switchback. Turns over 60 degrees are flat landings. */
function climb(tr: Track, half: number): (s: number) => number {
  const flat: [number, number][] = [];
  for (let i = 1; i < tr.pts.length - 1; i++) {
    const s = tr.s[i],
      u = tr.dir(s - 0.01),
      v = tr.dir(s + 0.01),
      last = flat[flat.length - 1];
    if (u[0] * v[0] + u[1] * v[1] >= 0.5) continue;
    // The short cross piece between two turns is landing too.
    if (last && s - tr.s[i - 1] < TURN_JOIN && last[1] >= tr.s[i - 1]) last[1] = s + half;
    else flat.push([s - half, s + half]);
  }
  const rising = (s: number) => flat.reduce((k, [a, b]) => k - Math.max(0, Math.min(s, b) - a), s),
    total = rising(tr.length);
  return total > tr.length * 0.4 ? (s) => rising(s) / total : (s) => s / tr.length;
}

export function planFlights(
  world: WorldData,
  t: Terrain,
  targets: ReadonlyMap<string, readonly [number | null, number | null]>,
  inBuilding: (x: number, z: number) => boolean,
  skip: ReadonlySet<string>,
): Flight[] {
  const out: Flight[] = [];
  for (const r of world.roads) {
    if (r.kind !== 'steps' || r.tunnel || r.landmark || r.conveying || r.indoor || r.underground || skip.has(r.id)) continue;
    const tr = new Track(r.pts);
    if (tr.length < 0.6 || [0.25, 0.5, 0.75].filter((f) => inBuilding(...tr.at(f * tr.length))).length >= 2) continue;
    const n = Math.ceil(tr.length / SAMPLE),
      half = (r.switchback ? r.width : Math.max(r.width, 2.2)) / 2,
      at = (i: number) => (tr.length * i) / n,
      climbed = r.switchback ? climb(tr, half) : (s: number) => s / tr.length;
    // On a cross slope the high side leads, except at the ends, which must meet the path.
    const h: number[] = [];
    for (let i = 0; i <= n; i++) {
      const s = at(i),
        c = t.at(...tr.at(s)),
        high = Math.max(c, t.at(...tr.at(s, half - 0.1)), t.at(...tr.at(s, 0.1 - half)));
      h.push(lerp(c, high, smooth(Math.min(s, tr.length - s) / 1.5)));
    }
    const goal = targets.get(r.id);
    if (goal) {
      const a = goal[0] ?? h[0],
        b = goal[1] ?? h[n];
      for (let i = 0; i <= n; i++) h[i] = Math.max(r.switchback ? -Infinity : h[i], lerp(a, b, climbed(at(i))));
    } else if (r.switchback) {
      // Legs side by side share one stretch of survey ground, so only the two ends say how high it climbs.
      const [a, b] = [h[0], h[n]];
      for (let i = 0; i <= n; i++) h[i] = lerp(a, b, climbed(at(i)));
    }
    const low = Math.min(h[0], h[n]),
      rise = Math.abs(h[n] - h[0]),
      top = Math.max(h[0], h[n]);
    const counted = !goal && r.stepCount ? rise / r.stepCount : 0,
      steps = counted >= COUNTED[0] && counted <= COUNTED[1] ? r.stepCount! : Math.round(rise / RISER);
    if (steps < 1) continue;
    const riser = rise / steps,
      level = (i: number) => Math.max(0, Math.min(steps, Math.ceil((Math.min(h[i], top) - low) / riser - 1e-4)));
    // Monotonic from the low end: a real flight does not dip.
    const lv = h.map((_, i) => level(i)),
      up = h[n] >= h[0];
    for (let i = 1; i <= n; i++) {
      const k = up ? i : n - i,
        prev = up ? k - 1 : k + 1;
      lv[k] = Math.max(lv[k], lv[prev]);
    }
    const treads: Tread[] = [];
    for (let i = 0, from = 0; i < n; i++) {
      const cut = tr.s.some((s) => s > at(i) + 1e-6 && s <= at(i + 1) + 1e-6);
      if (i < n - 1 && lv[i + 1] === lv[from] && !cut) continue;
      if (lv[from] || goal) {
        let g = Infinity;
        for (let k = from; k <= i + 1; k++) for (const o of [-half, 0, half]) g = Math.min(g, t.at(...tr.at(at(k), o)));
        treads.push({ a: tr.at(at(from) + 1e-4), b: tr.at(at(i + 1) - 1e-4), y: low + lv[from] * riser, low: g });
      }
      from = i + 1;
    }
    if (!treads.length) continue;
    out.push({ road: r, half, treads, rails: r.handrail ?? treads.some((q) => q.y - q.low > PROUD) });
  }
  return out;
}

export function flight(b: Builder, t: Terrain, f: Flight, ways: Passages) {
  const c = packSurface(concrete),
    d = packSurface(side),
    m = b.lods[0],
    T = f.treads,
    // Centre line with one mitred corner per tread joint, so turning flights stay closed.
    line: P2[] = [T[0].a, ...T.map((q) => q.b)],
    L = sides(line, f.half),
    R = sides(line, -f.half);
  T.forEach((q, i) => {
    const n = edgeNormal(line[i], line[i + 1]),
      // High flights are slabs you can walk under, low ones stand on the slope.
      bottom = q.y - q.low > 2.6 ? q.y - 0.45 : q.low - 0.35;
    const P = (p: P2, y: number): P3 => [p[0], y, p[1]];
    m.quad(P(L[i], q.y), P(L[i + 1], q.y), P(R[i + 1], q.y), P(R[i], q.y), [0, 1, 0], c);
    m.quad(P(L[i], bottom), P(L[i + 1], bottom), P(L[i + 1], q.y), P(L[i], q.y), [n[0], 0, n[1]], d);
    m.quad(P(R[i], bottom), P(R[i + 1], bottom), P(R[i + 1], q.y), P(R[i], q.y), [-n[0], 0, -n[1]], d);
    for (const [k, next, dir] of [
      [i, T[i - 1], -1],
      [i + 1, T[i + 1], 1],
    ] as const) {
      const y0 = next ? Math.max(bottom, next.y) : bottom;
      if (y0 < q.y - 0.005) m.quad(P(L[k], y0), P(R[k], y0), P(R[k], q.y), P(L[k], q.y), [-n[1] * dir, 0, n[0] * dir], d);
    }
    if (bottom > q.low) m.quad(P(L[i], bottom), P(L[i + 1], bottom), P(R[i + 1], bottom), P(R[i], bottom), [0, -1, 0], d);
    b.floor([L[i], L[i + 1], R[i + 1], R[i]], q.y);
    // Nobody walks in through the side of a solid flight.
    if (q.y - q.low > 0.6)
      for (const E of [L, R]) if (!ways.through(f.road.id, [(E[i][0] + E[i + 1][0]) / 2, q.y, (E[i][1] + E[i + 1][1]) / 2])) b.barrier([E[i], E[i + 1]], bottom, q.y - 0.05);
  });
  // From further off a flight is a ramp with sides.
  const mid = simplify3([[T[0].a[0], T[0].y, T[0].a[1]], ...T.map((q): P3 => [q.b[0], q.y, q.b[1]])], 0.3),
    ml = sides(mid.map(flat), f.half),
    mr = sides(mid.map(flat), -f.half);
  for (const l of [1, 2])
    for (let i = 0; i < mid.length - 1; i++) {
      const n = edgeNormal(flat(mid[i]), flat(mid[i + 1])),
        y0 = mid[i][1],
        y1 = mid[i + 1][1],
        lo = (p: P2, y: number) => (y - groundAt(t, l, p[0], p[1]) > 2.6 ? y - 0.45 : groundAt(t, l, p[0], p[1]) - 0.4);
      const M = b.lods[l];
      M.quad([ml[i][0], y0, ml[i][1]], [ml[i + 1][0], y1, ml[i + 1][1]], [mr[i + 1][0], y1, mr[i + 1][1]], [mr[i][0], y0, mr[i][1]], [0, 1, 0], c);
      for (const [e, s] of [
        [ml, 1],
        [mr, -1],
      ] as const)
        M.quad([e[i][0], lo(e[i], y0), e[i][1]], [e[i + 1][0], lo(e[i + 1], y1), e[i + 1][1]], [e[i + 1][0], y1, e[i + 1][1]], [e[i][0], y0, e[i][1]], [n[0] * s, 0, n[1] * s], d);
    }
  if (!f.rails) return;
  for (const o of [f.half - RAIL_INSET, RAIL_INSET - f.half]) {
    const e = sides(line, o),
      foot: P3[] = T.map((q, i): P3 => [(e[i][0] + e[i + 1][0]) / 2, q.y, (e[i][1] + e[i + 1][1]) / 2]);
    foot.unshift([e[0][0], T[0].y, e[0][1]]);
    foot.push([e[T.length][0], T[T.length - 1].y, e[T.length][1]]);
    for (const part of closed(foot, (p) => ways.through(f.road.id, p))) {
      const run = simplify3(part, 0.06);
      railing(b, run, RAIL.stair, false);
      // Finely stepped walls: a long sloping rail must not reach over the head of someone below it.
      for (let i = 1; i < part.length; i++) {
        const [p, q] = [part[i - 1], part[i]];
        b.barrier([flat(p), flat(q)], Math.min(p[1], q[1]) - 0.2, Math.max(p[1], q[1]) + 0.9);
      }
    }
  }
}
