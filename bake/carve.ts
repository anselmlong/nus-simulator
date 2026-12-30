import type { Builder } from './builder.ts';
import { surf } from './builder.ts';
import { bbox, dist2, lerp, type P2, type P3 } from './geom.ts';
import { packSurface, type Mesh } from './mesh.ts';
import type { Occluders } from './occluders.ts';
import { DRIVE, footprints, Grid } from './streets/outline.ts';
import type { Terrain } from './terrain.ts';
import type { RoadDef, WorldData } from './world.ts';

/** Kerb and drain strip opened on each side of the carriageway. */
const MARGIN = 0.8,
  /** Past the ends of the way, so sills, fins and ledges on the facade go too. */
  OUT = 1.5,
  /** Longest run carried on to leave a footprint the way stops short of. A drive that ends in a building goes this deep. */
  FAR = 8,
  WALL = packSurface(surf('render', '#cfccc4')),
  DARK = packSurface(surf('concrete', '#4c4b49')),
  SOFFIT = packSurface(surf('concrete', '#b4b3ad'));

/** One straight stretch: a quad in plan, and a ceiling that follows the road. */
interface Bay {
  a: P2;
  b: P2;
  /** Left of a, left of b, right of b, right of a. */
  quad: readonly [P2, P2, P2, P2];
  /** Ground and ceiling at each end. */
  ground: readonly [number, number];
  top: readonly [number, number];
}
type Plane = readonly [number, number, number, number];
type Vert = readonly [number, number, number, number, number, number];

const side = (p: P2, q: P2, x: number, z: number) => (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]);
const within = (o: Bay, x: number, z: number, slack = 0) => o.quad.every((p, i) => side(p, o.quad[(i + 1) % 4], x, z) * turn(o) >= -slack * dist2(p, o.quad[(i + 1) % 4]));
/** Which way round the quad runs. */
const turn = (o: Bay) => Math.sign(side(o.quad[0], o.quad[1], ...o.quad[2])) || 1;
const along = (o: Bay, x: number, z: number) => {
  const dx = o.b[0] - o.a[0],
    dz = o.b[1] - o.a[1];
  return Math.max(0, Math.min(1, ((x - o.a[0]) * dx + (z - o.a[1]) * dz) / (dx * dx + dz * dz || 1)));
};
const ceiling = (o: Bay, x: number, z: number) => lerp(o.top[0], o.top[1], along(o, x, z));

function bays(r: RoadDef, t: Terrain, solid: (x: number, z: number) => boolean, joined: (p: P2) => boolean): Bay[] {
  const pts: P2[] = [];
  r.pts.forEach((q, i) => {
    const p = r.pts[i - 1],
      n = p ? Math.max(1, Math.ceil(dist2(p, q) / 6)) : 1;
    for (let k = 1; k <= n; k++) pts.push(p ? [lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)] : q);
  });
  const beyond = (end: P2, before: P2): P2 => {
    const L = dist2(end, before) || 1,
      u: P2 = [(end[0] - before[0]) / L, (end[1] - before[1]) / L],
      on = (d: number): P2 => [end[0] + u[0] * d, end[1] + u[1] * d];
    // An end that meets another passage is a junction, not where the drive stops: the other way's bays carry on.
    if (joined(end)) return on(MARGIN);
    let d = 0;
    while (d < FAR && solid(...(on(d) as [number, number]))) d += 0.5;
    return on(d < FAR ? d + OUT : FAR);
  };
  const n = pts.length;
  pts.unshift(beyond(pts[0], pts[1]));
  pts.push(beyond(pts[n], pts[n - 1]));
  const half = r.width / 2 + MARGIN,
    normal = (i: number): P2 => {
      const L = dist2(pts[i], pts[i + 1]) || 1;
      return [(pts[i + 1][1] - pts[i][1]) / L, -(pts[i + 1][0] - pts[i][0]) / L];
    },
    edge = (i: number, s: number): P2 => {
      const u = normal(Math.max(0, i - 1)),
        v = normal(Math.min(pts.length - 2, i)),
        x = u[0] + v[0],
        z = u[1] + v[1],
        k = Math.min(1.5, 2 / Math.max(0.2, x * x + z * z));
      return [pts[i][0] + x * k * half * s, pts[i][1] + z * k * half * s];
    },
    ground = pts.map((p) => t.at(p[0], p[1]));
  const all = pts.slice(1).map((b, i): Bay => ({
    a: pts[i],
    b,
    quad: [edge(i, 1), edge(i + 1, 1), edge(i + 1, -1), edge(i, -1)],
    ground: [ground[i], ground[i + 1]],
    top: [ground[i] + r.passage!, ground[i + 1] + r.passage!],
  }));
  // Only where a building stands, with a bay to spare either way: open canopies keep their roofs.
  const built = all.map(({ quad: [p, q, u, v] }) =>
    [0, 0.25, 0.5, 0.75, 1].some((s) => [0, 0.5, 1].some((w) => solid(...(mixP2(mixP2(p, q, s), mixP2(v, u, s), w) as [number, number])))),
  );
  return all.filter((_, i) => built[i - 1] || built[i] || built[i + 1]);
}

/** Split a polygon by a plane into what lies on its inner side and what lies on the outer. */
function split<T extends readonly number[]>(poly: readonly T[], d: (v: T) => number, mix: (a: T, b: T, t: number) => T): [T[], T[]] {
  const into: T[] = [],
    out: T[] = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length],
      u = d(a),
      v = d(b);
    (u >= 0 ? into : out).push(a);
    if (u >= 0 !== v >= 0) {
      const m = mix(a, b, u / (u - v));
      into.push(m);
      out.push(m);
    }
  });
  return [into, out];
}
const mixVert = (a: Vert, b: Vert, t: number) => a.map((v, i) => v + (b[i] - v) * t) as unknown as Vert;
const mixP2 = (a: P2, b: P2, t: number): P2 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

/** Inner side positive: the four walls of a bay, in plan. */
const walls = (o: Bay): Plane[] => {
  const s = turn(o);
  return o.quad.map((p, i): Plane => {
    const q = o.quad[(i + 1) % 4];
    return [-(q[1] - p[1]) * s, 0, (q[0] - p[0]) * s, ((q[1] - p[1]) * p[0] - (q[0] - p[0]) * p[1]) * s];
  });
};
/** Positive under the ceiling. */
const under = (o: Bay): Plane => {
  const dx = o.b[0] - o.a[0],
    dz = o.b[1] - o.a[1],
    L2 = dx * dx + dz * dz || 1,
    k = (o.top[1] - o.top[0]) / L2;
  return [k * dx, -1, k * dz, o.top[0] - k * (dx * o.a[0] + dz * o.a[1])];
};

function cutMesh(m: Mesh, grid: Grid<Bay>, size: number, solid: (x: number, z: number) => boolean) {
  const idx = m.idx.a,
    n = m.idx.n,
    P = m.pos.a,
    N = m.nrm.a,
    planes = new Map<Bay, Plane[]>();
  const add: { v: Vert[]; col: number }[] = [];
  let w = 0;
  for (let i = 0; i < n; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3],
      x0 = Math.min(P[a], P[b], P[c]),
      x1 = Math.max(P[a], P[b], P[c]),
      z0 = Math.min(P[a + 2], P[b + 2], P[c + 2]),
      z1 = Math.max(P[a + 2], P[b + 2], P[c + 2]),
      y0 = Math.min(P[a + 1], P[b + 1], P[c + 1]),
      y1 = Math.max(P[a + 1], P[b + 1], P[c + 1]);
    let hit: Set<Bay> | null = null;
    for (let z = Math.floor(z0 / size); z <= Math.floor(z1 / size); z++)
      for (let x = Math.floor(x0 / size); x <= Math.floor(x1 / size); x++)
        for (const o of grid.at((x + 0.5) * size, (z + 0.5) * size)) if (y0 < Math.max(...o.top) && y1 > Math.min(...o.ground) - 3) (hit ??= new Set()).add(o);
    let keep: Vert[][] | null = null;
    if (hit) {
      const flat = Math.abs(N[a + 1]) > 0.9;
      let parts: Vert[][] = [[a, b, c].map((k): Vert => [P[k], P[k + 1], P[k + 2], N[k], N[k + 1], N[k + 2]])],
        cut = false;
      for (const o of hit) {
        // Paving laid on the ground stays.
        if (flat && y0 < Math.min(...o.ground) + 0.25) continue;
        // So does a canopy over the mouth.
        if (y0 > Math.max(...o.ground) + 2.5 && !solid((P[a] + P[b] + P[c]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3) && !solid((x0 + x1) / 2 - N[a] * 0.6, (z0 + z1) / 2 - N[a + 2] * 0.6)) continue;
        const ps = planes.get(o) ?? [...walls(o), under(o)],
          next: Vert[][] = [];
        planes.set(o, ps);
        for (const part of parts) {
          let rest = part;
          const outs: Vert[][] = [];
          for (const q of ps) {
            const [into, out] = split(rest, (v) => q[0] * v[0] + q[1] * v[1] + q[2] * v[2] + q[3], mixVert);
            if (out.length > 2) outs.push(out);
            rest = into;
            if (rest.length < 3) break;
          }
          if (rest.length < 3) next.push(part);
          else {
            cut = true;
            next.push(...outs);
          }
        }
        parts = next;
      }
      if (cut) keep = parts;
    }
    if (keep) for (const v of keep) add.push({ v, col: m.col.a[idx[i]] });
    else {
      idx[w++] = idx[i];
      idx[w++] = idx[i + 1];
      idx[w++] = idx[i + 2];
    }
  }
  m.idx.n = w;
  for (const { v, col } of add) {
    const ids = v.map((q) => m.vert([q[0], q[1], q[2]], [q[3], q[4], q[5]], col));
    for (let k = 2; k < ids.length; k++) m.tri(ids[0], ids[k - 1], ids[k]);
  }
}

function cutWalls(b: Builder, grid: Grid<Bay>, size: number) {
  const out: number[] = [];
  for (let i = 0; i < b.walls.length; i += 6) {
    const [ax, az, bx, bz, y0, y1] = b.walls.slice(i, i + 6),
      hit = new Set<Bay>();
    for (let z = Math.floor(Math.min(az, bz) / size); z <= Math.floor(Math.max(az, bz) / size); z++)
      for (let x = Math.floor(Math.min(ax, bx) / size); x <= Math.floor(Math.max(ax, bx) / size); x++) for (const o of grid.at((x + 0.5) * size, (z + 0.5) * size)) hit.add(o);
    let parts: [number, number, number][] = [[0, 1, y0]];
    for (const o of hit) {
      const next: typeof parts = [];
      for (const [s, e, lo] of parts) {
        let u = s,
          v = e;
        for (const q of walls(o)) {
          const f = (t: number) => q[0] * lerp(ax, bx, t) + q[2] * lerp(az, bz, t) + q[3],
            fu = f(u),
            fv = f(v);
          if (fu < 0 && fv < 0) v = u;
          else if (fu < 0 !== fv < 0) {
            const m = lerp(u, v, fu / (fu - fv));
            if (fu < 0) u = m;
            else v = m;
          }
        }
        const top = ceiling(o, lerp(ax, bx, (u + v) / 2), lerp(az, bz, (u + v) / 2));
        if (v - u < 1e-6 || lo >= top) {
          next.push([s, e, lo]);
          continue;
        }
        if (u > s) next.push([s, u, lo]);
        if (v < e) next.push([v, e, lo]);
        if (y1 > top + 0.2) next.push([u, v, top]);
      }
      parts = next;
    }
    const L = Math.hypot(bx - ax, bz - az);
    for (const [s, e, lo] of parts) if (!hit.size || (e - s) * L > 0.02) out.push(lerp(ax, bx, s), lerp(az, bz, s), lerp(ax, bx, e), lerp(az, bz, e), lo, y1);
  }
  b.walls = out;
}

function cutFloors(b: Builder, all: readonly Bay[]) {
  const boxes = all.map((o) => bbox(o.quad)),
    out: number[] = [];
  for (let i = 0; i < b.floors.length; ) {
    const n = b.floors[i],
      y = b.floors[i + 1],
      ring: P2[] = [];
    for (let k = 0; k < n; k++) ring.push([b.floors[i + 2 + k * 2], b.floors[i + 3 + k * 2]]);
    i += 2 + n * 2;
    const q = bbox(ring);
    let parts = [ring];
    all.forEach((o, k) => {
      const c = boxes[k];
      if (c[0] > q[2] || c[2] < q[0] || c[1] > q[3] || c[3] < q[1] || y >= Math.min(...o.top) || y < Math.min(...o.ground) + 0.25) return;
      parts = parts.flatMap((part) => {
        let rest = part;
        const outs: P2[][] = [];
        for (const w of walls(o)) {
          // The seams this leaves along the cut are walked twice, which an even-odd inside test ignores.
          const [into, off] = split(rest, (v) => w[0] * v[0] + w[2] * v[1] + w[3], mixP2);
          if (off.length > 2) outs.push(off);
          rest = into;
          if (rest.length < 3) return [part];
        }
        return outs;
      });
    });
    for (const p of parts) out.push(p.length, y, ...p.flatMap((v) => [v[0], v[1]]));
  }
  b.floors = out;
}

/**
 * Opens every building a road passes through (RoadDef.passage), whoever drew it: takes out what stands in the way below
 * the headroom, then closes the cut with plain side walls and a soffit wherever the building goes on beside or above it.
 * Runs after the buildings and before the streets.
 */
export function carvePassages(b: Builder, occ: Occluders, world: WorldData, t: Terrain, near: (x: number, z: number, pad?: number) => boolean): number {
  const size = 8,
    grid = new Grid<Bay>(size),
    solid = footprints(world),
    ways = world.roads.filter((r) => r.passage && DRIVE.has(r.kind) && r.pts.some((p) => near(p[0], p[1], 40))),
    ends = ways.flatMap((r) => r.pts.map((p) => [r, p] as const)),
    all = ways.flatMap((r) => bays(r, t, solid, (e) => ends.some(([q, p]) => q !== r && dist2(p, e) < 0.3)));
  if (!all.length) return 0;
  for (const o of all) grid.add(bbox(o.quad), o, 0.1);
  for (const m of b.lods.slice(0, 3)) cutMesh(m, grid, size, solid);
  cutWalls(b, grid, size);
  cutFloors(b, all);
  for (const o of all) occ.open(o.quad, Math.min(...o.ground) - 4, Math.max(...o.top));

  const open = (x: number, z: number, but: Bay) => grid.at(x, z).some((o) => o !== but && within(o, x, z, -0.02)),
    STEP = 0.25,
    STRIPS = 4;
  for (const o of all) {
    const L = dist2(o.a, o.b),
      n = Math.max(1, Math.round(L / STEP));
    /** Consecutive steps that pass, as [from, to] in 0..1. */
    const runs = (ok: (t: number) => boolean): [number, number][] => {
      const out: [number, number][] = [];
      for (let k = 0; k < n; k++) {
        if (!ok((k + 0.5) / n)) continue;
        const last = out[out.length - 1];
        if (last && last[1] === k / n) last[1] = (k + 1) / n;
        else out.push([k / n, (k + 1) / n]);
      }
      return out;
    };
    const ground = (s: number) => lerp(o.ground[0], o.ground[1], s) - 0.6,
      top = (s: number) => lerp(o.top[0], o.top[1], s),
      left = (s: number) => mixP2(o.quad[0], o.quad[1], s),
      right = (s: number) => mixP2(o.quad[3], o.quad[2], s),
      mid = (s: number) => mixP2(o.a, o.b, s),
      up = (p: P2, y: number): P3 => [p[0], y, p[1]];
    for (const [edge, other] of [
      [left, right],
      [right, left],
    ] as const) {
      const outward = (s: number): P2 => {
        const [p, q] = [edge(s), other(s)],
          d = dist2(p, q) || 1;
        return [(p[0] - q[0]) / d, (p[1] - q[1]) / d];
      };
      const beside = (s: number, d: number): P2 => {
        const [p, u] = [edge(s), outward(s)];
        return [p[0] + u[0] * d, p[1] + u[1] * d];
      };
      for (const [s, e] of runs((s) => {
        const [x, z] = beside(s, 0.15),
          far = beside(s, 1.1);
        return solid(x, z) && !open(x, z, o) && occ.solid(far[0], far[1], top(s) - 1.5) && occ.solid(far[0], far[1], ground(s) + 1.6);
      })) {
        if ((e - s) * L < 1) continue;
        const p = edge(s),
          q = edge(e),
          u = outward((s + e) / 2);
        for (const m of b.lods.slice(0, 3)) m.quad(up(p, ground(s)), up(q, ground(e)), up(q, top(e)), up(p, top(s)), [-u[0], 0, -u[1]], WALL);
        b.walls.push(p[0], p[1], q[0], q[1], Math.min(ground(s), ground(e)), Math.min(top(s), top(e)));
      }
    }
    // The back of a drive that ends inside: nothing shows how far it really goes.
    for (const [s, away] of [
      [0, o.a[0] - o.b[0]],
      [1, o.b[0] - o.a[0]],
    ] as const) {
      const dz = (o.b[1] - o.a[1]) * (s ? 1 : -1),
        c = mid(s),
        beyond: P2 = [c[0] + (away / (L || 1)) * 0.9, c[1] + (dz / (L || 1)) * 0.9];
      if (L < 0.5 || !solid(...(beyond as [number, number])) || grid.at(...(beyond as [number, number])).some((q) => within(q, beyond[0], beyond[1])) || !occ.solid(beyond[0], beyond[1], ground(s) + 2)) continue;
      const [p, q] = [left(s), right(s)];
      for (const m of b.lods.slice(0, 3)) m.quad(up(p, ground(s)), up(q, ground(s)), up(q, top(s)), up(p, top(s)), [-away / L, 0, -dz / L], DARK);
      b.walls.push(p[0], p[1], q[0], q[1], ground(s), top(s));
    }
    // In strips, so the soffit ends where the building overhead does.
    for (let k = 0; k < STRIPS; k++) {
      const across = (s: number, w: number) => mixP2(left(s), right(s), w / STRIPS);
      for (const [s, e] of runs((s) => {
        const [x, z] = across(s, k + 0.5);
        return solid(x, z) && occ.solid(x, z, top(s) + 0.6);
      }))
        for (const m of b.lods.slice(0, 3)) m.quad(up(across(s, k), top(s)), up(across(e, k), top(e)), up(across(e, k + 1), top(e)), up(across(s, k + 1), top(s)), [0, -1, 0], SOFFIT);
    }
  }
  return ways.length;
}
