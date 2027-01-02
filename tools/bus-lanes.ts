/**
 * Works out the line a bus drives on each ISB route and writes app/bus-lanes.ts: node tools/bus-lanes.ts
 *
 * The loops in app/bus-routes.ts run down the middle of the road, cut corners and turn round on the spot. This follows
 * the mapped roads (data/world.json) from stop to stop in the direction of travel, staying near those loops, then moves
 * the line to the left lane and clear of every pillar and wall in the baked collision. Run it again after either changes.
 */
import { writeFileSync } from 'node:fs';
import { BUS_ROUTES } from '../app/bus-routes.ts';
import { segDist, type P2 } from '../map/bake/geom.ts';
import { loadWorld } from '../map/bake/world.ts';
import { campusWalk } from '../map/tools/campus-walk.ts';

const walk = campusWalk(),
  world = loadWorld();
const roads = world.roads.filter(
  (r) => ['primary', 'secondary', 'campus', 'service'].includes(r.kind) && !r.tunnel && !r.underground,
);
// At COM 3 the street passes under the one above it. The baked ground puts both on one level, so a bus can turn there.
for (const r of roads) if (r.id === 'w638966143') r.pts[0] = [-153.08, 202.75];

interface Edge {
  a: string;
  b: string;
  p: P2;
  q: P2;
  len: number;
  width: number;
  twoWay: boolean;
  wrongWay: boolean;
  service: boolean;
  bridge: boolean;
}
const key = (p: readonly number[]) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`,
  out = new Map<string, Edge[]>(),
  edges: Edge[] = [];
for (const r of roads) {
  const oneWay = r.kind !== 'service' && !r.twoWay;
  for (let i = 1; i < r.pts.length; i++)
    for (const back of [false, true]) {
      const [p, q] = back ? [r.pts[i], r.pts[i - 1]] : [r.pts[i - 1], r.pts[i]],
        len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len < 0.01) continue;
      const e: Edge = {
        a: key(p),
        b: key(q),
        p,
        q,
        len,
        width: r.width,
        twoWay: !oneWay,
        wrongWay: back && oneWay,
        service: r.kind === 'service',
        bridge: !!r.bridge,
      };
      edges.push(e);
      if (!out.has(e.a)) out.set(e.a, []);
      out.get(e.a)!.push(e);
    }
}
const dirOf = (e: Edge): P2 => [(e.q[0] - e.p[0]) / e.len, (e.q[1] - e.p[1]) / e.len];

/** A stop on a directed edge, on its left as buses need it. */
interface Berth {
  e: Edge;
  t: number;
  cost: number;
}
function berths(x: number, z: number): Berth[] {
  const found: Berth[] = [];
  for (const e of edges) {
    const [dx, dz] = dirOf(e),
      t = (x - e.p[0]) * dx + (z - e.p[1]) * dz,
      left = (x - e.p[0]) * dz - (z - e.p[1]) * dx,
      past = Math.max(0, -t, t - e.len);
    if (past > 3 || Math.abs(left) > 17) continue;
    found.push({
      e,
      t: Math.max(0, Math.min(e.len, t)),
      cost: Math.abs(left) * 4 + past * 4 + (left < 0 ? 60 : 0) + (e.wrongWay ? 400 : 0),
    });
  }
  return found.sort((a, b) => a.cost - b.cost).slice(0, 6);
}

/** Road under a point: metres inside the nearest carriageway edge. */
const cells = new Map<string, [P2, P2, number][]>(),
  cell = (x: number, z: number) => `${Math.floor(x / 20)},${Math.floor(z / 20)}`;
for (const r of roads)
  for (let i = 1; i < r.pts.length; i++) {
    const [a, b] = [r.pts[i - 1], r.pts[i]],
      n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10) + 1,
      hit = new Set<string>();
    for (let k = 0; k <= n; k++)
      for (const dx of [-12, 0, 12])
        for (const dz of [-12, 0, 12])
          hit.add(cell(a[0] + ((b[0] - a[0]) * k) / n + dx, a[1] + ((b[1] - a[1]) * k) / n + dz));
    for (const c of hit) cells.set(c, [...(cells.get(c) ?? []), [a, b, r.width / 2]]);
  }
const inside = (x: number, z: number) =>
  (cells.get(cell(x, z)) ?? []).reduce((m, [a, b, w]) => Math.max(m, w - segDist(x, z, a, b)), -10);

const L = 5.75;
/** How far a bus on this line, with some margin, overlaps a wall. */
function overlap(x: number, z: number, y: number, dx: number, dz: number, half: number): number {
  let worst = 0;
  walk.eachWallNear(x, z, 7, (W, i) => {
    if (W[i + 5] <= y + 0.45 || W[i + 4] >= y + 3.1) return;
    const a = (W[i] - x) * dx + (W[i + 1] - z) * dz,
      ar = (W[i] - x) * -dz + (W[i + 1] - z) * dx,
      b = (W[i + 2] - x) * dx + (W[i + 3] - z) * dz,
      br = (W[i + 2] - x) * -dz + (W[i + 3] - z) * dx;
    for (let k = 0; k <= 8; k++) {
      const u = a + ((b - a) * k) / 8,
        v = ar + ((br - ar) * k) / 8;
      if (Math.abs(u) < L && Math.abs(v) < half) worst = Math.max(worst, half - Math.abs(v));
    }
  });
  return worst;
}

/** No line across this stretch gets a bus through: steps or a building stand on the road. */
const shut = new Map<Edge, boolean>();
function isShut(e: Edge): boolean {
  let v = shut.get(e);
  if (v !== undefined) return v;
  v = false;
  const [dx, dz] = dirOf(e),
    n = Math.max(1, Math.round(e.len / 2));
  let y = walk.surfaceBelow(e.p[0], e.p[1], (walk.ground(e.p[0], e.p[1]) ?? 0) + (e.bridge ? 9 : 0.5)) ?? 0;
  for (let k = 0; k <= n && !v; k++) {
    const cx = e.p[0] + (dx * e.len * k) / n,
      cz = e.p[1] + (dz * e.len * k) / n;
    if (!walk.loaded(cx, cz)) break;
    const open = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2].some((o) => {
      const x = cx + dz * o,
        z = cz - dx * o,
        a = walk.surfaceBelow(x, z, y + 1.4)!,
        b = walk.surfaceBelow(x + dx * 2.8, z + dz * 2.8, a + 1.4)!;
      return (
        overlap(x, z, a, dx, dz, 1.3) === 0 && (b - a < 1.05 || b < walk.ground(x + dx * 2.8, z + dz * 2.8)! + 0.1)
      );
    });
    if (!open && k > 0 && k < n) v = true;
    y = walk.surfaceBelow(cx, cz, y + 1.4)!;
  }
  shut.set(e, v);
  return v;
}

/** Cheapest way from one berth to each of the next stop's, along directed edges, turning back only as a last resort. */
function legs(from: Berth, to: Berth[], cost: (e: Edge) => number): ({ cost: number; path: Edge[] } | null)[] {
  const best = new Map<Edge, number>([[from.e, 0]]),
    prev = new Map<Edge, Edge>(),
    queue: [number, Edge][] = [[0, from.e]],
    done = new Set<Edge>();
  const direct = to.map((b) => (b.e === from.e && b.t > from.t ? b.t - from.t : Infinity));
  const loops = to.map(() => ({ cost: Infinity, last: null as Edge | null }));
  while (queue.length) {
    let m = 0;
    for (let i = 1; i < queue.length; i++) if (queue[i][0] < queue[m][0]) m = i;
    const [d, e] = queue[m];
    queue[m] = queue[queue.length - 1];
    queue.pop();
    if (done.has(e)) continue;
    done.add(e);
    if (d > 9000) break;
    for (const n of out.get(e.b) ?? []) {
      const [ax, az] = dirOf(e),
        [bx, bz] = dirOf(n),
        c = ax * bx + az * bz,
        turn = c < -0.75 ? 1500 : c < 0.2 ? 12 : 0,
        nd = d + (e === from.e ? 0 : cost(e)) + turn;
      to.forEach((b, i) => {
        if (b.e === n && b.e === from.e && nd < loops[i].cost) loops[i] = { cost: nd, last: e };
      });
      if (nd < (best.get(n) ?? Infinity)) {
        best.set(n, nd);
        prev.set(n, e);
        queue.push([nd, n]);
      }
    }
  }
  return to.map((b, i) => {
    if (direct[i] < Infinity) return { cost: direct[i], path: [from.e] };
    let c = best.get(b.e),
      at: Edge | undefined = b.e;
    const path: Edge[] = [];
    if (b.e === from.e) {
      if (!loops[i].last) return null;
      c = loops[i].cost;
      path.push(b.e);
      at = loops[i].last!;
    }
    if (c === undefined) return null;
    while (at && at !== from.e) {
      path.push(at);
      at = prev.get(at);
    }
    path.push(from.e);
    return { cost: c, path: path.reverse() };
  });
}

const STEP = 2;
/** Tight bends with a lamp post on the outside, where the front of the bus swings into it: x, z, and how far to pull the line in. */
const PULL = [
  [-278.3, 510.2, 1, -1.2],
  [-62.3, 317.2, 0, 1.5],
  [796.8, 551.1, 0, 1],
] as const,
  PULL_R = 12;
const lines: string[] = [];
for (const route of BUS_ROUTES) {
  const near = new Map<Edge, number>();
  const cost = (e: Edge) => {
    let c = near.get(e);
    if (c === undefined) {
      const x = (e.p[0] + e.q[0]) / 2,
        z = (e.p[1] + e.q[1]) / 2;
      let d = Infinity;
      for (let i = 1; i < route.pts.length; i++)
        d = Math.min(d, segDist(x, z, route.pts[i - 1] as P2, route.pts[i] as P2));
      c = e.len * (1 + Math.min(d, 60) / 12) * (e.wrongWay ? 8 : 1) * (e.service ? 1.5 : 1) + (isShut(e) ? 3000 : 0);
      near.set(e, c);
    }
    return c;
  };
  // Best berth at every stop, over the whole loop.
  const all = route.stops.map((s) => berths(s.x, s.z));
  let win: { cost: number; berths: Berth[]; paths: Edge[][] } | null = null;
  for (const first of all[0]) {
    let states = [{ cost: first.cost, berths: [first], paths: [] as Edge[][] }];
    for (let k = 1; k <= all.length; k++) {
      const goals = k === all.length ? [first] : all[k],
        next: ((typeof states)[0] | null)[] = goals.map(() => null);
      for (const s of states)
        legs(s.berths[s.berths.length - 1], goals, cost).forEach((l, i) => {
          if (!l) return;
          const c = s.cost + l.cost + goals[i].cost;
          if (!next[i] || c < next[i]!.cost)
            next[i] = { cost: c, berths: [...s.berths, goals[i]], paths: [...s.paths, l.path] };
        });
      states = next.filter((s) => s !== null);
    }
    if (states[0] && (!win || states[0].cost < win.cost)) win = states[0];
  }
  if (!win) throw new Error(`no way round ${route.id}`);

  // Middle of the road every metre or so, with the lane to keep.
  const mid: { x: number; z: number; lane: number; bridge: boolean }[] = [];
  const stopAt: number[] = [];
  win.paths.forEach((path, k) => {
    const from = win.berths[k],
      to = win.berths[k + 1];
    stopAt.push(mid.length);
    path.forEach((e, i) => {
      const [dx, dz] = dirOf(e),
        t0 = i === 0 ? from.t : 0,
        t1 = i === path.length - 1 ? to.t : e.len,
        n = Math.max(1, Math.round((t1 - t0) / 1)),
        lane = e.twoWay ? Math.min(e.width / 4, e.width / 2 - 1.65) : Math.min(0.9, e.width / 2 - 1.65);
      for (let j = 0; j < n; j++)
        mid.push({
          x: e.p[0] + dx * (t0 + ((t1 - t0) * j) / n),
          z: e.p[1] + dz * (t0 + ((t1 - t0) * j) / n),
          lane,
          bridge: e.bridge,
        });
      const nx = path[i + 1];
      if (nx) {
        const [bx, bz] = dirOf(nx);
        if (dx * bx + dz * bz < -0.75) console.log(route.id, 'turns back at', nx.p, 'after', route.stops[k].id);
      }
    });
  });
  const N = mid.length,
    at = (i: number) => mid[((i % N) + N) % N];
  // Round the corners the way a long bus takes them, then resample.
  const soft = mid.map((_, i) => {
    let x = 0,
      z = 0,
      lane = 0,
      w = 0;
    for (let k = -8; k <= 8; k++) {
      const g = Math.exp(-(k * k) / 18),
        m = at(i + k);
      x += m.x * g;
      z += m.z * g;
      lane += m.lane * g;
      w += g;
    }
    return { x: x / w, z: z / w, lane: lane / w, bridge: at(i).bridge };
  });
  const pts: { bridge: boolean; x: number; z: number; lane: number; dx: number; dz: number; y: number }[] = [];
  const stopIdx = stopAt.map(() => -1);
  let since = STEP,
    y = walk.ground(soft[0].x, soft[0].z)!;
  soft.forEach((p, i) => {
    const q = soft[(i + 1) % N],
      isStop = stopAt.indexOf(i);
    if (since >= STEP || isStop >= 0) {
      if (isStop >= 0) stopIdx[isStop] = pts.length;
      const a = soft[(i + N - 2) % N],
        b = soft[(i + 2) % N],
        l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      y = walk.surfaceBelow(p.x, p.z, y + 1.4)!;
      pts.push({ bridge: p.bridge, x: p.x, z: p.z, lane: p.lane, dx: (b.x - a.x) / l, dz: (b.z - a.z) / l, y });
      since = 0;
    }
    since += Math.hypot(q.x - p.x, q.z - p.z);
  });
  // Sideways offsets (left is positive): keep the lane, keep off the walls, never swerve.
  const offs = Array.from({ length: 129 }, (_, i) => -8 + i * 0.125);
  let acc = offs.map(() => 0);
  const from: Int16Array[] = [];
  let tight = 0;
  // Twice round, keeping the middle, so that the ends of the loop meet.
  [...pts, ...pts].forEach((p, n) => {
    const i = n % pts.length;
    const stop = stopIdx.indexOf(i) >= 0;
    const here = offs.map((o) => {
      const x = p.x + p.dz * o,
        z = p.z - p.dx * o,
        hard = overlap(x, z, p.y, p.dx, p.dz, 1.5),
        softly = overlap(x, z, p.y, p.dx, p.dz, 2.1),
        off = Math.max(0, 1.5 - inside(x, z)),
        // Steps in front of a building can spread over the road. Go round them.
        on =
          !p.bridge &&
          Math.max(
            ...[-1.8, 0, 1.8].map(
              (e) =>
                walk.surfaceBelow(
                  p.x + p.dz * (o + e),
                  p.z - p.dx * (o + e),
                  walk.ground(p.x + p.dz * (o + e), p.z - p.dx * (o + e))! + 3,
                )! - walk.ground(p.x + p.dz * (o + e), p.z - p.dx * (o + e))!,
            ),
          ) > 0.15;
      return (
        (hard > 0 ? 400 + hard * 400 : 0) +
        softly * 12 +
        off * off * 14 +
        (o - (stop ? p.lane + 0.15 : p.lane)) ** 2 * 1.2 +
        (on ? 300 : 0)
      );
    });
    const back = new Int16Array(offs.length),
      nextAcc = offs.map((_, j) => {
        let b = Infinity;
        for (let k = Math.max(0, j - 4); k <= Math.min(offs.length - 1, j + 4); k++) {
          const c = acc[k] + (j - k) ** 2 * 0.8;
          if (c < b) {
            b = c;
            back[j] = k;
          }
        }
        return b + here[j];
      });
    from.push(back);
    acc = nextAcc;
    if (Math.min(...here) > 300) tight++;
  });
  let j = acc.indexOf(Math.min(...acc));
  const pick = new Array<number>(pts.length);
  for (let i = pts.length * 2 - 1; i >= pts.length / 2; i--) {
    if (i < pts.length * 1.5) pick[i % pts.length] = offs[j];
    j = from[i][j];
  }
  const lane = pts.map((p, i) => {
    let o = 0,
      w = 0;
    for (let k = -3; k <= 3; k++) {
      const g = Math.exp(-(k * k) / 4);
      o += pick[(i + k + pts.length) % pts.length] * g;
      w += g;
    }
    o /= w;
    let x = p.x + p.dz * o,
      z = p.z - p.dx * o;
    for (const [px, pz, dx, dz] of PULL) {
      const d = Math.hypot(p.x + p.dz * o - px, p.z - p.dx * o - pz),
        share = d < PULL_R ? 0.5 + 0.5 * Math.cos((Math.PI * d) / PULL_R) : 0;
      x += dx * share;
      z += dz * share;
    }
    return [x, z] as P2;
  });
  const high = lane.map(([x, z], i) => walk.surfaceBelow(x, z, pts[i].y + 1)!);
  // A long bus cannot stand straight in a corner, so slide such a stop along to where the road is straight.
  const way = (a: number, b: number) => {
    const [p, q] = [lane[(a + lane.length) % lane.length], lane[(b + lane.length) % lane.length]];
    return Math.atan2(q[0] - p[0], p[1] - q[1]);
  };
  stopIdx.forEach((s, k) => {
    let best = Infinity;
    for (let d = -8; d <= 8; d++) {
      const i = (s + d + lane.length) % lane.length,
        turn = way(i - 4, i) - way(i, i + 4),
        c = Math.max(0, Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) - 0.12) * 40 + Math.abs(d);
      if (c < best) [best, stopIdx[k]] = [c, i];
    }
    if (stopIdx[k] !== s)
      console.log(route.id, route.stops[k].id, 'moved', (stopIdx[k] - s) * STEP, 'm to straight road');
  });
  // Drop points that a straight line already covers to within 12 cm, or 40 cm in height, but keep every stop.
  const keep = new Set<number>([0, lane.length - 1, ...stopIdx]);
  const thin = (a: number, b: number) => {
    let far = 0,
      m = -1;
    for (let i = a + 1; i < b; i++) {
      const sag = high[a] + ((high[b] - high[a]) * (i - a)) / (b - a) - high[i],
        d = Math.max(segDist(lane[i][0], lane[i][1], lane[a], lane[b]), Math.abs(sag) * 0.3);
      if (d > far) [far, m] = [d, i];
    }
    if (far > 0.12) {
      keep.add(m);
      thin(a, m);
      thin(m, b);
    }
  };
  const marks = [...keep].sort((a, b) => a - b);
  for (let i = 1; i < marks.length; i++) thin(marks[i - 1], marks[i]);
  const kept = [...keep].sort((a, b) => a - b);
  lines.push(
    `  ${route.id}: {\n    stops: [${stopIdx.map((s) => kept.indexOf(s)).join(', ')}],\n    line: [${kept.map((i) => `${lane[i][0].toFixed(1)},${lane[i][1].toFixed(1)}`).join(',')}],\n    high: [${kept.map((i) => high[i].toFixed(1)).join(',')}],\n  },`,
  );
  let len = 0;
  for (let i = 1; i < lane.length; i++) len += Math.hypot(lane[i][0] - lane[i - 1][0], lane[i][1] - lane[i - 1][1]);
  console.log(route.id, 'points', kept.length, 'metres', len.toFixed(0), 'loop', route.totalLen, 'tight', tight);
}
writeFileSync(
  new URL('../app/bus-lanes.ts', import.meta.url),
  `/** The line a bus drives on each route. Written by tools/bus-lanes.ts from the mapped roads and the baked walls. */
import type { BusRouteId } from './bus-routes.ts';

export interface BusLane {
  /** Index into the line's points where the middle of the bus stands at each stop, in the order of BusRouteDef.stops. */
  stops: readonly number[];
  /** x, z pairs in metres, a closed loop in the direction of travel. */
  line: readonly number[];
  /** Height of the road at each point, which on a bridge is that of its deck. */
  high: readonly number[];
}

export const BUS_LANES: Record<BusRouteId, BusLane> = {
${lines.join('\n')}
};
`,
);
