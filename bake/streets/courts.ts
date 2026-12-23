import { GROUND_CELL, WORLD } from '../../shared/format.ts';
import { surf, type Builder, type Surface } from '../builder.ts';
import { area, bbox, centroid, clean, inside, obb, offset, triangulate, type P2, type P3, type Ring } from '../geom.ts';
import { packSurface } from '../mesh.ts';
import type { Terrain } from '../terrain.ts';
import type { LanduseDef, WorldData } from '../world.ts';
import { groundAt, line } from './drape.ts';
import { cuboid, frame, pole, railing } from './solids.ts';

/** Colours carried over from the old build, where they were read off imagery. Off campus they are a guess. */
const white = surf('paint', '#dfe0da'),
  TENNIS = surf('paint', '#2d5d95'),
  APRON = surf('paint', '#a9543a'),
  BASKET = surf('paint', '#3a666e'),
  TRACK = surf('paint', '#a84a37'),
  /** Guess: plain acrylic for hard courts whose colour nothing shows. */
  HARD = surf('paint', '#6f8078'),
  steel = surf('metal', '#8d9193'),
  net = surf('render', '#2c302f'),
  tile = surf('paver', '#c9c6bc'),
  black = surf('paint', '#25405c');

type Point = (x: number, y: number) => P2;
interface Sheet {
  t: Terrain;
  b: Builder;
}

/** A sheet of colour lying exactly on the drawn ground: cut along its creases where it slopes, whole where it is level. */
function carpet({ b, t }: Sheet, ring: Ring, holes: Ring[], s: Surface, lift: number, levels = 4) {
  const { pts, tris } = triangulate(ring as P2[], holes as P2[][]),
    c = packSurface(s);
  for (let l = 0; l < levels; l++) {
    const m = b.lods[l],
      cell = GROUND_CELL * (1 << l),
      y = (p: P2): P3 => [p[0], groundAt(t, l, p[0], p[1]) + lift * (1 + l), p[1]];
    for (const tri of tris) {
      const T = tri.map((i) => pts[i]),
        [x0, z0, x1, z1] = bbox(T);
      const fan = (q: P2[]) => {
        const id = q.map((p) => m.vert(y(p), [0, 1, 0], c));
        for (let i = 1; i < id.length - 1; i++) m.tri(id[0], id[i], id[i + 1]);
      };
      if (l > 1 || level(t, T)) {
        fan(T);
        continue;
      }
      for (let j = Math.floor((z0 - WORLD.minZ) / cell); j * cell + WORLD.minZ < z1; j++) {
        const row = cut(cut(T, 0, 1, j * cell + WORLD.minZ), 0, -1, -((j + 1) * cell + WORLD.minZ));
        if (row.length < 3) continue;
        for (let i = Math.floor((x0 - WORLD.minX) / cell); i * cell + WORLD.minX < x1; i++) {
          const X = i * cell + WORLD.minX,
            Z = j * cell + WORLD.minZ,
            q = cut(cut(row, 1, 0, X), -1, 0, -(X + cell));
          if (q.length < 3) continue;
          for (const h of [cut(q, 1, 1, X + Z + cell), cut(q, -1, -1, -(X + Z + cell))]) if (h.length > 2 && Math.abs(area(h)) > 1e-4) fan(h);
        }
      }
    }
  }
}
/** Keep the part of a convex polygon where nx * x + nz * z >= d. */
function cut(p: P2[], nx: number, nz: number, d: number): P2[] {
  const out: P2[] = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length],
      u = nx * a[0] + nz * a[1] - d,
      v = nx * b[0] + nz * b[1] - d;
    if (u >= 0) out.push(a);
    if (u >= 0 !== v >= 0) out.push([a[0] + ((b[0] - a[0]) * u) / (u - v), a[1] + ((b[1] - a[1]) * u) / (u - v)]);
  });
  return out;
}
function level(t: Terrain, r: Ring) {
  const [x0, z0, x1, z1] = bbox(r),
    y = t.at(x0, z0);
  for (let z = z0; z < z1 + GROUND_CELL; z += GROUND_CELL) for (let x = x0; x < x1 + GROUND_CELL; x += GROUND_CELL) if (Math.abs(t.at(Math.min(x, x1), Math.min(z, z1)) - y) > 0.004) return false;
  return true;
}

const LINE = 0.05,
  /** Lines sit on the court's own sheet. */
  ON = 0.016;
class Chalk {
  readonly s: Sheet;
  readonly P: Point;
  readonly raised: Terrain;
  constructor(s: Sheet, P: Point) {
    this.s = s;
    this.P = P;
    // The same ground seen a sheet higher, so lines never sink into it.
    this.raised = Object.create(s.t, {
      at: { value: (x: number, z: number) => s.t.at(x, z) + ON },
      index: { value: (i: number, j: number) => s.t.index(i, j) + ON },
    }) as Terrain;
  }
  path(p: [number, number][], w = LINE) {
    line(this.s.b, this.raised, p.map(([x, y]) => this.P(x, y)), w, white, 2);
  }
  box(x0: number, y0: number, x1: number, y1: number, w = LINE) {
    const h = w / 2;
    this.path([[x0 - h, y0], [x1 + h, y0]], w);
    this.path([[x0 - h, y1], [x1 + h, y1]], w);
    this.path([[x0, y0], [x0, y1]], w);
    this.path([[x1, y0], [x1, y1]], w);
  }
  arc(x: number, y: number, r: number, a0 = 0, a1 = 2 * Math.PI, w = LINE) {
    const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) / 0.2));
    this.path(Array.from({ length: n + 1 }, (_, i) => [x + Math.cos(a0 + ((a1 - a0) * i) / n) * r, y + Math.sin(a0 + ((a1 - a0) * i) / n) * r]), w);
  }
}

interface Plot {
  l: LanduseDef;
  ring: P2[];
  /** Half extents along and across the long side. */
  L: number;
  W: number;
  P: Point;
  /** World heading of the long side. */
  u: P2;
}
function plot(l: LanduseDef): Plot | null {
  const ring = clean(l.poly);
  if (ring.length < 3) return null;
  const o = obb(ring),
    long = o.hu >= o.hv,
    u: P2 = long ? [o.u[0], o.u[1]] : [-o.u[1], o.u[0]],
    v: P2 = [-u[1], u[0]];
  return { l, ring, u, L: long ? o.hu : o.hv, W: long ? o.hv : o.hu, P: (x, y) => [o.c[0] + u[0] * x + v[0] * y, o.c[1] + u[1] * x + v[1] * y] };
}
/** How many courts of a given size fit along a side. */
const count = (side: number, one: number) => Math.max(1, Math.floor((side * 2) / one + 0.35));
function cells(p: Plot, a: number, c: number): { P: Point; l: number; w: number }[] {
  // Rows of courts may stand side by side along either axis of the plot.
  const along = count(p.L, a) * count(p.W, c),
    across = count(p.L, c) * count(p.W, a),
    fits = (n: number, side: number, one: number) => (2 * side) / n >= one * 0.72,
    turn = across > along && fits(count(p.W, a), p.W, a),
    [nl, nw] = turn ? [count(p.L, c), count(p.W, a)] : [count(p.L, a), count(p.W, c)],
    out: { P: Point; l: number; w: number }[] = [];
  for (let i = 0; i < nl; i++)
    for (let j = 0; j < nw; j++) {
      const x = ((i + 0.5) / nl) * 2 * p.L - p.L,
        y = ((j + 0.5) / nw) * 2 * p.W - p.W,
        q = p.P(x, y);
      if (!inside(p.ring, q[0], q[1])) continue;
      out.push(turn ? { P: (s, t) => p.P(x + t, y + s), l: p.W / nw, w: p.L / nl } : { P: (s, t) => p.P(x + s, y + t), l: p.L / nl, w: p.W / nw });
    }
  return out;
}

/** ITF: 23.77 x 10.97 m, singles 8.23 m, service line 6.40 m from a net 1.07 m high at the posts. */
function tennis(s: Sheet, p: Plot) {
  carpet(s, p.ring, [], APRON, 0.012);
  for (const c of cells(p, 34, 16.5)) {
    const k = Math.min(1, (c.l * 0.86) / 11.885, (c.w * 0.86) / 5.485),
      [L, W, S, V] = [11.885, 5.485, 4.115, 6.4].map((v) => v * k),
      ink = new Chalk(s, c.P);
    carpet({ b: s.b, t: raised(s.t, 0.006) }, [c.P(-L, -W), c.P(L, -W), c.P(L, W), c.P(-L, W)], [], TENNIS, 0.012, 3);
    ink.box(-L, -W, L, W);
    for (const y of [-S, S]) ink.path([[-L, y], [L, y]]);
    for (const x of [-V, V]) ink.path([[x, -S], [x, S]]);
    ink.path([[-V, 0], [V, 0]]);
    netAcross(s, c.P(0, -W - 0.9 * k), c.P(0, W + 0.9 * k), 1.07);
  }
}
const raised = (t: Terrain, by: number) =>
  Object.create(t, { at: { value: (x: number, z: number) => t.at(x, z) + by }, index: { value: (i: number, j: number) => t.index(i, j) + by } }) as Terrain;

function netAcross({ b, t }: Sheet, a: P2, e: P2, h: number) {
  const A: P3 = [a[0], t.at(a[0], a[1]), a[1]],
    E: P3 = [e[0], t.at(e[0], e[1]), e[1]];
  railing(b, [A, E], { height: h, surface: white, posts: 99, rails: [0.12, 0.3, 0.48, 0.66, 0.84] }, false);
  for (const p of [A, E]) pole([b.lods[0]], p[0], p[2], 0.04, 0.04, p[1], p[1] + h, net, 6, true);
  b.barrier([a, e], Math.min(A[1], E[1]), Math.max(A[1], E[1]) + h);
}

/** FIBA: 28 x 15 m, key 5.8 x 4.9 m, circles 1.8 m, three-point arc 6.75 m, ring 3.05 m up and 1.575 m in. */
function basketball(s: Sheet, p: Plot) {
  carpet(s, p.ring, [], BASKET, 0.012);
  for (const c of cells(p, 30, 16.5)) {
    const L = Math.min(14, c.l * 0.93),
      W = Math.min(7.5, c.w * 0.93),
      ink = new Chalk(s, c.P);
    ink.box(-L, -W, L, W);
    ink.path([[0, -W], [0, W]]);
    if (W < 5) continue;
    ink.arc(0, 0, 1.8);
    for (const e of [-1, 1]) {
      const x = e * L;
      ink.path([[x, -2.45], [x - e * 5.8, -2.45], [x - e * 5.8, 2.45], [x, 2.45]]);
      ink.arc(x - e * 5.8, 0, 1.8, e > 0 ? Math.PI / 2 : -Math.PI / 2, e > 0 ? 1.5 * Math.PI : Math.PI / 2);
      const side = Math.min(6.6, W - 0.9),
        reach = Math.asin(side / 6.75),
        hoop = x - e * 1.575,
        a0 = e > 0 ? Math.PI - reach : -reach;
      ink.arc(hoop, 0, 6.75, a0, a0 + 2 * reach);
      for (const y of [-side, side]) ink.path([[x, y], [hoop - e * Math.cos(reach) * 6.75, y]]);
      backboard(s, c.P(x + e * 0.6, 0), c.P(x - e * 1.2, 0));
    }
  }
}
function backboard({ b, t }: Sheet, foot: P2, face: P2) {
  const y = t.at(foot[0], foot[1]),
    f = frame(face[0], y, face[1], Math.atan2(face[0] - foot[0], face[1] - foot[1])),
    two = b.lods.slice(0, 2);
  pole(two, foot[0], foot[1], 0.08, 0.08, y - 0.2, y + 3.2, steel, 6, true);
  cuboid(two, f, [-0.05, 0.05], [3.1, 3.2], [-1.8, 0], steel, true);
  cuboid(two, f, [-0.9, 0.9], [2.9, 3.95], [0, 0.04], white, true);
  const ring = Array.from({ length: 11 }, (_, i): P3 => f.at(Math.cos((i / 10) * 2 * Math.PI) * 0.225, 3.05, 0.375 + Math.sin((i / 10) * 2 * Math.PI) * 0.225)),
    c = packSurface(surf('metal', '#d06a2c'));
  for (let i = 0; i < 10; i++) for (const n of [1, -1]) b.lods[0].quad(ring[i], ring[i + 1], [ring[i + 1][0], ring[i + 1][1] - 0.04, ring[i + 1][2]], [ring[i][0], ring[i][1] - 0.04, ring[i][2]], [n * f.front[0], 0, n * f.front[2]], c);
  b.barrier([[foot[0] - 0.08, foot[1]], [foot[0] + 0.08, foot[1]]], y, y + 3);
}

/** Football lines (IFAB Law 1) on turf the ground shader draws. Small and odd-shaped plots only get what fits. */
function football(s: Sheet, p: Plot, inner: [number, number] | null) {
  const L = inner ? inner[0] : p.L - 2.5,
    W = inner ? inner[1] : p.W - 2.5,
    ink = new Chalk(s, p.P),
    w = 0.12;
  if (L < 12 || W < 7) return;
  ink.box(-L, -W, L, W, w);
  ink.path([[0, -W], [0, W]], w);
  ink.arc(0, 0, Math.min(9.15, W * 0.3), 0, 2 * Math.PI, w);
  for (const e of [-1, 1]) {
    const x = e * L;
    if (L > 42 && W > 22) {
      ink.path([[x, -20.16], [x - e * 16.5, -20.16], [x - e * 16.5, 20.16], [x, 20.16]], w);
      ink.path([[x, -9.16], [x - e * 5.5, -9.16], [x - e * 5.5, 9.16], [x, 9.16]], w);
      const a = Math.acos(5.5 / 9.15);
      ink.arc(x - e * 11, 0, 9.15, e > 0 ? Math.PI - a : -a, e > 0 ? Math.PI + a : a, w);
      goal(s, p.P(x, 0), p.P(0, 0), 3.66, 2.44);
    }
  }
}
function goal({ b, t }: Sheet, at: P2, middle: P2, half: number, h: number) {
  const y = t.at(at[0], at[1]),
    f = frame(at[0], y, at[1], Math.atan2(middle[0] - at[0], middle[1] - at[1])),
    two = b.lods.slice(0, 2);
  for (const u of [-half, half]) {
    cuboid(two, f, [u - 0.06, u + 0.06], [-0.1, h], [-0.06, 0.06], white);
    cuboid([b.lods[0]], f, [u - 0.03, u + 0.03], [h - 0.06, h], [-0.9, -0.06], white, true);
    const p = f.at(u, 0, 0);
    b.barrier([[p[0] - 0.06, p[2]], [p[0] + 0.06, p[2]]], y, y + h);
  }
  cuboid(two, f, [-half - 0.06, half + 0.06], [h, h + 0.12], [-0.06, 0.06], white, true);
}

/** Lanes are 1.22 m (World Athletics). The number of lanes is the one that brings the kerb closest to 400 m round. */
function track(s: Sheet, outer: P2[], hole: P2[] | null) {
  const round = (r: Ring) => r.reduce((n, p, i) => n + Math.hypot(p[0] - r[(i + 1) % r.length][0], p[1] - r[(i + 1) % r.length][1]), 0);
  const curve = smooth(area(outer) < 0 ? outer.slice().reverse() : outer),
    kerb = hole ? smooth(area(hole) < 0 ? hole.slice().reverse() : hole) : [6, 7, 8, 9].map((n) => offset(curve, -1.22 * n - 0.1)).reduce((a, r) => (Math.abs(round(r) - 400) < Math.abs(round(a) - 400) ? r : a));
  carpet(s, hole ? outer : curve, [kerb], TRACK, 0.012);
  const ink = new Chalk(s, (x, y) => [x, y]),
    lanes = hole ? 8 : Math.round((round(curve) - round(kerb)) / (2 * Math.PI * 1.22));
  for (let i = 0; i <= lanes; i++) {
    const r = offset(kerb, i * 1.22 + 0.03);
    ink.path([...r, r[0]] as [number, number][]);
  }
}
/** Chaikin corner cutting: a surveyed oval of 30 points becomes a curve. */
function smooth(r: Ring): P2[] {
  let p = r.slice();
  for (let k = 0; k < 2; k++) p = p.flatMap((a, i) => [0.25, 0.75].map((q): P2 => [a[0] + (p[(i + 1) % p.length][0] - a[0]) * q, a[1] + (p[(i + 1) % p.length][1] - a[1]) * q]));
  return p;
}

/** Coping at the highest ground around, water 0.12 m down. World Aquatics lanes of 2.5 m where the pool is a lap pool. */
function pool({ b, t }: Sheet, p: Plot, lap: boolean) {
  const r = p.ring,
    y = t.range(offset(r, area(r) > 0 ? 0.5 : -0.5)).max + 0.1,
    natural = p.l.kind === 'water',
    grow = area(r) > 0 ? 1 : -1;
  if (!natural) b.prism(offset(r, 1.2 * grow), y - 1.2, y, tile, { holes: [r], occlude: false });
  b.prism(r, y - 0.2, y - (natural ? 0.02 : 0.12), surf('water', natural ? '#3b5a50' : '#4fb3c0'), { sides: false, collide: false, occlude: false });
  if (natural || !lap) return;
  const lanes = Math.floor((p.W * 2) / 2.5);
  for (let i = 0; i < lanes; i++) {
    const c = (i - (lanes - 1) / 2) * 2.5;
    // Tile lines on the floor show through as dark bands with a bar at each end.
    for (const [q, e, w] of [
      [[-p.L + 2, c], [p.L - 2, c], 0.125],
      [[-p.L + 2, c - 0.5], [-p.L + 2, c + 0.5], 0.125],
      [[p.L - 2, c - 0.5], [p.L - 2, c + 0.5], 0.125],
    ] as [[number, number], [number, number], number][]) {
      const A = p.P(...q),
        E = p.P(...e),
        l = Math.hypot(E[0] - A[0], E[1] - A[1]),
        n = [((E[1] - A[1]) / l) * w, (-(E[0] - A[0]) / l) * w],
        h = y - 0.105;
      b.face([[A[0] + n[0], h, A[1] + n[1]], [E[0] + n[0], h, E[1] + n[1]], [E[0] - n[0], h, E[1] - n[1]], [A[0] - n[0], h, A[1] - n[1]]], [0, 1, 0], black, 'mid');
    }
  }
}

export function courts(b: Builder, world: WorldData, t: Terrain, inBuilding: (x: number, z: number) => boolean, near: (x: number, z: number, pad?: number) => boolean) {
  const s: Sheet = { b, t },
    plots = world.landuse.flatMap((l) => (['pitch', 'tennis', 'basketball', 'track', 'water', 'pool'].includes(l.kind) ? (plot(l) ?? []) : [])),
    tracks = plots.filter((p) => p.l.kind === 'track'),
    middle = (p: Plot) => centroid(p.ring);
  for (const p of plots) {
    const [x, z] = middle(p),
      size = Math.abs(area(p.ring)),
      full = size / (4 * p.L * p.W);
    if (!near(x, z, Math.max(p.L, 0)) || size < 3 || inBuilding(x, z)) continue;
    const kind = p.l.kind;
    if (kind === 'water') pool(s, p, false);
    else if (kind === 'pool') pool(s, p, p.L > 11 && p.W > 4.5 && full > 0.9);
    else if (kind === 'track') track(s, p.ring, p.l.holes?.length ? clean(p.l.holes[0]) : null);
    else if (kind === 'tennis') tennis(s, p);
    else if (kind === 'basketball') {
      // The largest are mapped athletics grounds, not courts.
      if (size < 3000) basketball(s, p);
    } else if (kind === 'pitch') {
      // A ground that holds other plots is a sports park, and lines on it would cross them.
      if (plots.some((o) => o !== p && o.l.kind !== 'track' && Math.abs(area(o.ring)) < size && inside(p.ring, ...(middle(o) as [number, number])))) continue;
      const hard = /court/i.test(p.l.name ?? ''),
        oval = tracks.find((o) => inside(o.ring, x, z));
      if (hard) carpet(s, p.ring, [], HARD, 0.012);
      if (oval || full > 0.85) football(s, p, oval ? [Math.min(52.5, p.L - 2), Math.min(34, p.W - 4)] : [Math.min(55, p.L - 2), Math.min(37, p.W - 2)]);
    }
  }
}
