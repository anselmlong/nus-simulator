import { surf, type Builder } from '../builder.ts';
import { clamp, dist2, edgeNormal, lerp, segDist, smooth, type P2, type P3 } from '../geom.ts';
import { GROUND_CELL } from '../../shared/format.ts';
import { packSurface } from '../mesh.ts';
import type { Terrain } from '../terrain.ts';
import type { RoadDef, WorldData } from '../world.ts';
import { groundAt, simplify3 } from './drape.ts';
import { KERB } from './kerbs.ts';
import { atGrade, PATHS, type Outline } from './outline.ts';
import { RAIL } from './parts.ts';
import { closed, type Passages } from './passages.ts';
import { Track } from './path.ts';
import { extrude, flat, railing, rect, sides } from './solids.ts';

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
  RAIL_INSET = 0.1;

const concrete = surf('concrete', '#bdbab0'),
  side = surf('concrete', '#9d9a90'),
  curb = surf('concrete', '#b0ada3');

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

/** The survey joins steps to the middle of the road they leave. The flight itself starts behind the kerb. */
function offRoad(tr: Track, half: number, o: Outline, goal: readonly [number | null, number | null]): Track {
  const clear = (s: number) => [-half, 0, half].every((d) => o.dist(...tr.at(s, d)) < -KERB.TOP);
  let from = 0,
    to = tr.length;
  if (goal[0] === null) while (from < to && !clear(from)) from += 0.1;
  if (goal[1] === null) while (to > from && !clear(to)) to -= 0.1;
  // Steps that never leave the asphalt stand in a car park.
  return to - from < 0.6 ? tr : new Track(tr.run(from, to));
}

export function planFlights(
  world: WorldData,
  t: Terrain,
  targets: ReadonlyMap<string, readonly [number | null, number | null]>,
  inBuilding: (x: number, z: number) => boolean,
  skip: ReadonlySet<string>,
  o: Outline,
): Flight[] {
  const out: Flight[] = [],
    bridgeRoads = world.roads.filter((q) => q.bridge && !q.tunnel && q.pts.length >= 2),
    paths = world.roads.filter((q) => PATHS.has(q.kind) && q.kind !== 'steps' && atGrade(q));
  for (const r of world.roads) {
    if (r.kind !== 'steps' || r.tunnel || r.landmark || r.conveying || r.indoor || r.underground || skip.has(r.id)) continue;
    const goal = targets.get(r.id),
      half = (r.switchback ? r.width : Math.max(r.width, 2.2)) / 2,
      tr = offRoad(new Track(r.pts), half, o, [goal?.[0] ?? null, goal?.[1] ?? null]);
    if (tr.length < 0.6 || (!r.outdoor && [0.25, 0.5, 0.75].filter((f) => inBuilding(...tr.at(f * tr.length))).length >= 2)) continue;
    const n = Math.ceil(tr.length / SAMPLE),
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
    if (goal) {
      // Where a flight meets a bridge deck at a T-junction, finish climbing at the deck's edge so treads do not dive under the slab.
      const deckOverlap = (fromEnd: boolean): number => {
        const endPt = fromEnd ? r.pts[r.pts.length - 1] : r.pts[0];
        let best = 0;
        for (const d of bridgeRoads) {
          if (d.id === r.id) continue;
          if (!d.pts.some((q) => dist2(q, endPt) < 1.2)) continue;
          const dw = d.width / 2 + 0.08;
          let sIn = 0;
          for (let s = 0.05; s <= Math.min(tr.length * 0.45, dw + 0.35); s += 0.05) {
            const p = tr.at(fromEnd ? tr.length - s : s);
            let insideDeck = false;
            for (let k = 1; k < d.pts.length; k++) {
              const A = d.pts[k - 1],
                B = d.pts[k],
                L = dist2(A, B);
              if (L < 1e-4) continue;
              const ux = (B[0] - A[0]) / L,
                uz = (B[1] - A[1]) / L,
                dx = p[0] - A[0],
                dz = p[1] - A[1],
                proj = dx * ux + dz * uz,
                perp = Math.abs(dx * uz - dz * ux);
              if (proj >= -0.05 && proj <= L + 0.05 && perp <= dw) {
                insideDeck = true;
                break;
              }
            }
            if (insideDeck) sIn = s;
            else break;
          }
          best = Math.max(best, sIn);
        }
        return Math.min(best, tr.length * 0.4);
      };
      const padStart = !r.switchback && goal[0] !== null ? deckOverlap(false) : 0,
        padEnd = !r.switchback && goal[1] !== null ? deckOverlap(true) : 0,
        // A path on the ground that joins part way marks the foot of the climb. The rest of the way lies on the ground.
        feet = r.switchback ? [] : r.pts.slice(1, -1).filter((p) => paths.some((q) => q.pts.some((e) => dist2(e, p) < 0.3))).map((p) => tr.nearest(p[0], p[1]).s),
        foot = goal[1] === null ? Math.min(tr.length, ...feet) : goal[0] === null ? Math.max(0, ...feet) : null,
        from = goal[0] === null ? (foot ?? 0) : 0,
        to = goal[1] === null ? (foot ?? tr.length) : tr.length,
        climbSpan = Math.max(0.5, to - from - padStart - padEnd),
        a = goal[0] ?? h[Math.round((from / tr.length) * n)],
        b = goal[1] ?? h[Math.round((to / tr.length) * n)];
      for (let i = 0; i <= n; i++) {
        if (at(i) < from || at(i) > to) continue;
        const f = r.switchback ? climbed(at(i)) : clamp((at(i) - from - padStart) / climbSpan, 0, 1);
        h[i] = Math.max(r.switchback ? -Infinity : h[i], lerp(a, b, f));
      }
    } else if (r.switchback) {
      // Legs side by side share one stretch of survey ground, so only the two ends say how high it climbs.
      const [a, b] = [h[0], h[n]];
      for (let i = 0; i <= n; i++) h[i] = lerp(a, b, climbed(at(i)));
    }
    const endMax = Math.max(h[0], h[n]);
    let hMax = endMax,
      peak = h[n] >= h[0] ? n : 0;
    if (!goal && !r.switchback)
      for (let i = 1; i < n; i++)
        if (h[i] > hMax) {
          hMax = h[i];
          peak = i;
        }
    const crests = !goal && !r.switchback && hMax > endMax + RISER,
      low = Math.min(h[0], h[n]),
      top = crests ? hMax : endMax,
      rise = top - low;
    const counted = !goal && !crests && r.stepCount ? rise / r.stepCount : 0,
      steps = counted >= COUNTED[0] && counted <= COUNTED[1] ? r.stepCount! : Math.round(rise / RISER);
    if (steps < 1) continue;
    const riser = rise / steps,
      level = (i: number) => Math.max(0, Math.min(steps, Math.ceil((Math.min(h[i], top) - low) / riser - 1e-4)));
    // Monotonic from the low end (or up to a crest and down the other side): treads never bury under ground or dip.
    const lv = h.map((_, i) => level(i));
    if (crests) {
      for (let i = 1; i <= peak; i++) lv[i] = Math.max(lv[i], lv[i - 1]);
      for (let i = n - 1; i >= peak; i--) lv[i] = Math.max(lv[i], lv[i + 1]);
    } else {
      const up = h[n] >= h[0];
      for (let i = 1; i <= n; i++) {
        const k = up ? i : n - i,
          prev = up ? k - 1 : k + 1;
        lv[k] = Math.max(lv[k], lv[prev]);
      }
    }
    const treads: Tread[] = [];
    for (let i = 0, from = 0; i < n; i++) {
      const cut = tr.s.some((s) => s > at(i) + 1e-6 && s <= at(i + 1) + 1e-6);
      if (i < n - 1 && lv[i + 1] === lv[from] && !cut) continue;
      if (lv[from] || goal || crests) {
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

/**
 * A switchback takes its levels from its two ends only (its legs share one stretch of survey ground), so where a leg
 * runs along a bank the ground can stand above its treads. Cut the ground back to the treads under the flight and
 * GROUND_CELL / 2 beyond its sides, then up the bank at 1:1. Which flights are cut is printed: each is a guess.
 */
export function seatSwitchbacks(t: Terrain, flights: readonly Flight[]): string[] {
  const cut: string[] = [];
  for (const f of flights) {
    if (!f.road.switchback) continue;
    const T = f.treads,
      depth = Math.max(...T.flatMap((q) => [0, 0.5, 1].map((u) => t.at(lerp(q.a[0], q.b[0], u), lerp(q.a[1], q.b[1], u)) - q.y)));
    if (depth < 0.05) continue;
    const edge = f.half + GROUND_CELL / 2,
      reach = edge + 3,
      xs = T.flatMap((q) => [q.a[0], q.b[0]]),
      zs = T.flatMap((q) => [q.a[1], q.b[1]]);
    t.lower(Math.min(...xs) - reach, Math.min(...zs) - reach, Math.max(...xs) + reach, Math.max(...zs) + reach, (x, z) => {
      let best: number | null = null,
        near = Infinity;
      for (const q of T) {
        const d = segDist(x, z, q.a, q.b);
        if (d < near) [near, best] = [d, q.y - 0.05 + Math.max(0, d - edge)];
      }
      return near < reach ? best : null;
    });
    cut.push(`${f.road.id} (${depth.toFixed(2)} m)`);
  }
  return cut;
}

export function flight(b: Builder, t: Terrain, f: Flight, ways: Passages) {
  const c = packSurface(concrete),
    d = packSurface(side),
    m = b.lods[0],
    T = f.treads,
    // Centre line with one mitred corner per tread joint, so turning flights stay closed.
    line: P2[] = [T[0].a, ...T.map((q) => q.b)],
    L = sides(line, f.half),
    R = sides(line, -f.half),
    elev = T.map((q) => q.y - q.low > 2.6),
    botA = T.map((q, i) => (elev[i] ? (i > 0 && elev[i - 1] ? (T[i - 1].y + q.y) / 2 - 0.45 : q.y - 0.45) : q.low - 0.35)),
    botB = T.map((q, i) => (elev[i] ? (i < T.length - 1 && elev[i + 1] ? (q.y + T[i + 1].y) / 2 - 0.45 : q.y - 0.45) : q.low - 0.35));
  T.forEach((q, i) => {
    const n = edgeNormal(line[i], line[i + 1]),
      bA = botA[i],
      bB = botB[i],
      bottom = Math.min(bA, bB);
    const P = (p: P2, y: number): P3 => [p[0], y, p[1]];
    m.quad(P(L[i], q.y), P(L[i + 1], q.y), P(R[i + 1], q.y), P(R[i], q.y), [0, 1, 0], c);
    m.quad(P(L[i], bA), P(L[i + 1], bB), P(L[i + 1], q.y), P(L[i], q.y), [n[0], 0, n[1]], d);
    m.quad(P(R[i], bA), P(R[i + 1], bB), P(R[i + 1], q.y), P(R[i], q.y), [-n[0], 0, -n[1]], d);
    for (const [k, next, bSelf, bNext, dir] of [
      [i, T[i - 1], bA, i > 0 ? botB[i - 1] : bA, -1],
      [i + 1, T[i + 1], bB, i < T.length - 1 ? botA[i + 1] : bB, 1],
    ] as const) {
      const y0 = next ? Math.max(bSelf, next.y) : bSelf,
        faceN: P3 = [-n[1] * dir, 0, n[0] * dir];
      if (y0 < q.y - 0.005) m.quad(P(L[k], y0), P(R[k], y0), P(R[k], q.y), P(L[k], q.y), faceN, d);
      // Close underside steps where a solid ground-seated plinth transitions to a clear-span waist slab.
      if (next && bNext > bSelf + 0.005) {
        const yTop = Math.min(q.y, bNext);
        if (yTop > bSelf + 0.005) m.quad(P(L[k], bSelf), P(R[k], bSelf), P(R[k], yTop), P(L[k], yTop), faceN, d);
      }
    }
    if (elev[i]) {
      const dx = line[i + 1][0] - line[i][0],
        dz = line[i + 1][1] - line[i][1],
        run = Math.hypot(dx, dz) || 1,
        dy = bB - bA,
        hyp = Math.hypot(run, dy) || 1,
        un: P3 = [(dx / run) * (dy / hyp), -run / hyp, (dz / run) * (dy / hyp)];
      m.quad(P(L[i], bA), P(L[i + 1], bB), P(R[i + 1], bB), P(R[i], bA), un, d);
    }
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
      raw: P3[] = [[e[0][0], T[0].y, e[0][1]]];
    for (let i = 0; i < T.length; i++) {
      const q = T[i],
        len = dist2(q.a, q.b),
        prev = T[i - 1],
        next = T[i + 1],
        turnIn =
          !!prev &&
          ((q.a[0] - prev.a[0]) * (q.b[0] - q.a[0]) + (q.a[1] - prev.a[1]) * (q.b[1] - q.a[1])) /
            (dist2(prev.a, prev.b) * len || 1) <
            0.96,
        landing = len > 0.55 || (!!prev && Math.abs(prev.y - q.y) < 0.01) || (!!next && Math.abs(next.y - q.y) < 0.01);
      if (i > 0 && (turnIn || landing)) raw.push([e[i][0], q.y, e[i][1]]);
      if (!landing) raw.push([(e[i][0] + e[i + 1][0]) / 2, q.y, (e[i][1] + e[i + 1][1]) / 2]);
      if (i < T.length - 1 && landing) raw.push([e[i + 1][0], q.y, e[i + 1][1]]);
    }
    raw.push([e[T.length][0], T[T.length - 1].y, e[T.length][1]]);
    const foot = raw.filter((p, i) => !i || Math.hypot(p[0] - raw[i - 1][0], p[1] - raw[i - 1][1], p[2] - raw[i - 1][2]) > 0.03);
    for (const part of closed(foot, (p) => ways.through(f.road.id, p))) {
      const run = simplify3(part, 0.04),
        maxDrop = Math.max(...part.map((p) => p[1] - t.at(p[0], p[2]))),
        hasCurb = maxDrop > 0.35,
        railStyle = maxDrop > 1.5 ? RAIL.bridge : RAIL.stair,
        railLift = hasCurb ? 0.1 : 0;
      if (hasCurb) extrude([b.lods[0]], run, rect(0, -0.04, 0.14, 0.16), curb);
      railing(b, railLift ? run.map((p): P3 => [p[0], p[1] + railLift, p[2]]) : run, railStyle, false);
      // Finely stepped walls: a long sloping rail must not reach over the head of someone below it.
      for (let i = 1; i < part.length; i++) {
        const [p, q] = [part[i - 1], part[i]];
        b.barrier([flat(p), flat(q)], Math.min(p[1], q[1]) - 0.2, Math.max(p[1], q[1]) + railStyle.height + railLift);
      }
    }
  }
}
