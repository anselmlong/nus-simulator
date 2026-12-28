import type { Builder, Surface } from '../builder.ts';
import { dist2, edgeNormal, lerp, type P2, type P3, type Ring } from '../geom.ts';
import { packSurface, type Mesh } from '../mesh.ts';

/** Parts that follow a path at changing heights, written straight to one or more levels of detail. */
export const flat = (p: P3): P2 => [p[0], p[2]];

/** Mitred offsets of an open path, positive to the left of travel (dz, -dx). */
export function sides(p: Ring, off: number): P2[] {
  const n = p.length;
  return p.map((q, i) => {
    const a = edgeNormal(p[Math.max(0, i - 1)], p[Math.max(1, i)]),
      b = edgeNormal(p[Math.min(n - 2, i)], p[Math.min(n - 1, i + 1)]),
      x = a[0] + b[0],
      z = a[1] + b[1],
      k = Math.min(2, 2 / Math.max(0.1, x * x + z * z));
    return [q[0] + x * k * off, q[1] + z * k * off];
  });
}

/** Both faces of a thin upright or sloping sheet. */
export function sheet(m: Mesh, a: P3, b: P3, c: P3, d: P3, n: P3, s: Surface) {
  const col = packSurface(s);
  m.quad(a, b, c, d, n, col);
  m.quad(a, b, c, d, [-n[0], -n[1], -n[2]], col);
}

/**
 * A constant cross section swept along a path. `profile` is a closed loop of [left, up] points; ends are capped.
 * Faces are flat-shaded, which is what kerbs, decks, beams and rails want.
 */
export function extrude(meshes: readonly Mesh[], path: readonly P3[], profile: readonly P2[], s: Surface | readonly Surface[], caps = true) {
  if (path.length < 2) return;
  const plan = path.map(flat),
    rows = profile.map(([o, y]) => sides(plan, o).map((q, i): P3 => [q[0], path[i][1] + y, q[1]])),
    n = profile.length;
  let cx = 0,
    cy = 0;
  for (const [o, y] of profile) {
    cx += o / n;
    cy += y / n;
  }
  for (const m of meshes) {
    for (let k = 0; k < n; k++) {
      const [o0, y0] = profile[k],
        [o1, y1] = profile[(k + 1) % n],
        c = packSurface(Array.isArray(s) ? s[k % s.length] : (s as Surface));
      let u = y1 - y0,
        v = -(o1 - o0);
      const l = Math.hypot(u, v) || 1;
      if (u * ((o0 + o1) / 2 - cx) + v * ((y0 + y1) / 2 - cy) < 0) {
        u = -u;
        v = -v;
      }
      const A = rows[k],
        B = rows[(k + 1) % n];
      for (let i = 0; i < path.length - 1; i++) {
        const e = edgeNormal(plan[i], plan[i + 1]);
        m.quad(A[i], A[i + 1], B[i + 1], B[i], [(e[0] * u) / l, v / l, (e[1] * u) / l], c);
      }
    }
    if (!caps) continue;
    for (const i of [0, path.length - 1]) {
      const e = edgeNormal(plan[i ? i - 1 : 0], plan[i ? i : 1]),
        d: P3 = i ? [-e[1], 0, e[0]] : [e[1], 0, -e[0]],
        c = packSurface(Array.isArray(s) ? s[0] : (s as Surface)),
        base = rows.map((r) => m.vert(r[i], d, c));
      for (let k = 1; k < n - 1; k++) m.tri(base[0], base[k], base[k + 1]);
    }
  }
}
export const rect = (o: number, y: number, w: number, h: number): P2[] => [
  [o - w / 2, y],
  [o + w / 2, y],
  [o + w / 2, y + h],
  [o - w / 2, y + h],
];

/** An upright prism with `n` sides, cheap enough for thousands of poles. */
export function pole(meshes: readonly Mesh[], x: number, z: number, r0: number, r1: number, y0: number, y1: number, s: Surface, n = 6, cap = false) {
  const c = packSurface(s);
  for (const m of meshes) {
    const top: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI,
        b = ((i + 1) / n) * 2 * Math.PI,
        A: P3 = [Math.cos(a), 0, Math.sin(a)],
        B: P3 = [Math.cos(b), 0, Math.sin(b)];
      m.quad(
        [x + A[0] * r0, y0, z + A[2] * r0],
        [x + B[0] * r0, y0, z + B[2] * r0],
        [x + B[0] * r1, y1, z + B[2] * r1],
        [x + A[0] * r1, y1, z + A[2] * r1],
        [A, B, B, A],
        c,
      );
      if (cap) top.push(m.vert([x + A[0] * r1, y1, z + A[2] * r1], [0, 1, 0], c));
    }
    for (let i = 1; i < top.length - 1; i++) m.tri(top[0], top[i], top[i + 1]);
  }
}
export function globe(meshes: readonly Mesh[], x: number, y: number, z: number, r: number, s: Surface, n = 8) {
  const c = packSurface(s),
    at = (i: number, j: number): P3 => {
      const a = (i / n) * 2 * Math.PI,
        e = ((j / (n / 2)) - 0.5) * Math.PI;
      return [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)];
    },
    put = (d: P3): P3 => [x + d[0] * r, y + d[1] * r, z + d[2] * r];
  for (const m of meshes)
    for (let j = 0; j < n / 2; j++)
      for (let i = 0; i < n; i++) {
        const q: [P3, P3, P3, P3] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        m.quad(put(q[0]), put(q[1]), put(q[2]), put(q[3]), q, c);
      }
}

export interface RailStyle {
  height: number;
  surface: Surface;
  /** Upright bars at this spacing, or horizontal rails at these heights. */
  bars?: number;
  rails?: number[];
  posts: number;
}
/**
 * The wall that keeps people behind a sloping rail or parapet, from `below` under its foot to `above` over it. Each piece
 * spans little height: one box over a long slope would block the way beneath its high end.
 */
export function guard(b: Builder, path: readonly P3[], below: number, above: number) {
  for (let i = 1; i < path.length; i++) {
    const [a, e] = [path[i - 1], path[i]],
      n = Math.max(1, Math.ceil(Math.abs(e[1] - a[1]) / 0.3)),
      at = (k: number): P3 => [lerp(a[0], e[0], k / n), lerp(a[1], e[1], k / n), lerp(a[2], e[2], k / n)];
    for (let k = 0; k < n; k++) {
      const [p, q] = [at(k), at(k + 1)];
      b.barrier([flat(p), flat(q)], Math.min(p[1], q[1]) - below, Math.max(p[1], q[1]) + above);
    }
  }
}

/** A railing whose foot follows `path`: posts, a top rail, and bars or rails between. */
export function railing(b: Builder, path: readonly P3[], o: RailStyle, collide = true) {
  if (path.length < 2) return;
  if (collide) guard(b, path, 0.1, o.height);
  const near = b.lods[0],
    up = (p: P3, y: number): P3 => [p[0], p[1] + y, p[2]];
  extrude([near], path, rect(0, o.height - 0.05, 0.06, 0.05), o.surface);
  for (const y of o.rails ?? []) extrude([near], path, rect(0, y, 0.035, 0.035), o.surface, false);
  if (o.bars) extrude([near], path, rect(0, 0.1, 0.035, 0.035), o.surface, false);
  const c = packSurface(o.surface);
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i],
      e = path[i + 1],
      n = edgeNormal(flat(a), flat(e));
    b.lods[1].quad(up(a, o.height - 0.08), up(e, o.height - 0.08), up(e, o.height), up(a, o.height), [n[0], 0, n[1]], c);
    b.lods[1].quad(up(a, o.height - 0.08), up(e, o.height - 0.08), up(e, o.height), up(a, o.height), [-n[0], 0, -n[1]], c);
    const L = dist2(flat(a), flat(e)),
      at = (t: number, y: number): P3 => [lerp(a[0], e[0], t), lerp(a[1], e[1], t) + y, lerp(a[2], e[2], t)];
    if (o.bars) {
      const k = Math.round(L / o.bars);
      for (let j = 1; j < k; j++) {
        const h = 0.008 / L;
        sheet(near, at(j / k - h, 0.12), at(j / k + h, 0.12), at(j / k + h, o.height - 0.05), at(j / k - h, o.height - 0.05), [n[0], 0, n[1]], o.surface);
      }
    }
  }
  // Posts at even spacing along the whole run, ends included.
  const len: number[] = [0];
  for (let i = 1; i < path.length; i++) len.push(len[i - 1] + dist2(flat(path[i - 1]), flat(path[i])));
  const total = len[len.length - 1],
    k = Math.max(1, Math.round(total / o.posts));
  for (let j = 0, i = 0; j <= k; j++) {
    const w = (total * j) / k;
    while (i < path.length - 2 && len[i + 1] < w) i++;
    const t = (w - len[i]) / (len[i + 1] - len[i] || 1),
      a = path[i],
      e = path[i + 1],
      y = lerp(a[1], e[1], t);
    pole([near], lerp(a[0], e[0], t), lerp(a[2], e[2], t), 0.03, 0.03, y - 0.12, y + o.height - 0.03, o.surface, 4);
  }
}

/** A place to build upright things: `u` to the right of someone facing the front, `h` up, `v` out of the front. */
export interface Frame {
  at(u: number, h: number, v: number): P3;
  right: P3;
  front: P3;
}
/** `yaw` 0 faces south (+z); positive turns towards east, as in three.js. */
export function frame(x: number, y: number, z: number, yaw: number): Frame {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return { at: (u, h, v) => [x + u * c + v * s, y + h, z - u * s + v * c], right: [c, 0, -s], front: [s, 0, c] };
}
const neg = (p: P3): P3 => [-p[0], -p[1], -p[2]];
/** A box between two corners of a frame, without its underside unless it hangs in the air. */
export function cuboid(meshes: readonly Mesh[], f: Frame, u: P2, h: P2, v: P2, s: Surface, under = false) {
  const c = packSurface(s),
    P = f.at;
  for (const m of meshes) {
    m.quad(P(u[0], h[0], v[1]), P(u[1], h[0], v[1]), P(u[1], h[1], v[1]), P(u[0], h[1], v[1]), f.front, c);
    m.quad(P(u[0], h[0], v[0]), P(u[1], h[0], v[0]), P(u[1], h[1], v[0]), P(u[0], h[1], v[0]), neg(f.front), c);
    m.quad(P(u[1], h[0], v[0]), P(u[1], h[0], v[1]), P(u[1], h[1], v[1]), P(u[1], h[1], v[0]), f.right, c);
    m.quad(P(u[0], h[0], v[0]), P(u[0], h[0], v[1]), P(u[0], h[1], v[1]), P(u[0], h[1], v[0]), neg(f.right), c);
    m.quad(P(u[0], h[1], v[0]), P(u[1], h[1], v[0]), P(u[1], h[1], v[1]), P(u[0], h[1], v[1]), [0, 1, 0], c);
    if (under) m.quad(P(u[0], h[0], v[0]), P(u[1], h[0], v[0]), P(u[1], h[0], v[1]), P(u[0], h[0], v[1]), [0, -1, 0], c);
  }
}
