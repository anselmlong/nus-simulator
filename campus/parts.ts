/** Drawing helpers shared by buildings whose walls lean, curve or carry loose panels: everything is placed on a Plane. */
import {
  dist2,
  hash,
  triangulate,
  type Builder,
  type P2,
  type P3,
  type Reach,
  type Ring,
  type Surface,
} from '../bake/builder.ts';

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** A flat quad or triangle whose normal is worked out and turned towards `out`. */
export function facet(b: Builder, p: readonly P3[], s: Surface, out: P3, reach: Reach = 'always') {
  let n = cross(sub(p[1], p[0]), sub(p[2], p[0]));
  if (Math.hypot(...n) < 1e-7 && p[3]) n = cross(sub(p[2], p[0]), sub(p[3], p[0]));
  if (Math.hypot(...n) < 1e-7) return;
  b.face(p, dot(n, out) < 0 ? [-n[0], -n[1], -n[2]] : n, s, reach);
}
/** A flat piece seen from both sides. */
export function blade(b: Builder, p: readonly P3[], s: Surface, reach: Reach = 'mid') {
  const n = cross(sub(p[1], p[0]), sub(p[2], p[0]));
  if (Math.hypot(...n) < 1e-7) return;
  b.face(p, n, s, reach);
  b.face(p, [-n[0], -n[1], -n[2]], s, reach);
}

/** An upright wall plane. `u` runs from the left end to the right end as seen from outside, `y` is height, `o` stands out. */
export class Plane {
  readonly len: number;
  /** Left to right, and out of the wall. */
  readonly t: P2;
  readonly n: P2;
  readonly l: P2;
  constructor(left: P2, right: P2) {
    this.l = left;
    this.len = dist2(left, right);
    this.t = [(right[0] - left[0]) / this.len, (right[1] - left[1]) / this.len];
    this.n = [-this.t[1], this.t[0]];
  }
  /** Along an edge of a cleaned ring, whose outward side is on the other hand. */
  static edge(a: P2, b: P2) {
    return new Plane(b, a);
  }
  xz(u: number, o = 0): P2 {
    return [this.l[0] + this.t[0] * u + this.n[0] * o, this.l[1] + this.t[1] * u + this.n[1] * o];
  }
  p(u: number, y: number, o = 0): P3 {
    const [x, z] = this.xz(u, o);
    return [x, y, z];
  }
  get out(): P3 {
    return [this.n[0], 0, this.n[1]];
  }
  rect(b: Builder, u0: number, u1: number, y0: number, y1: number, o: number, s: Surface, reach: Reach = 'always') {
    if (u1 - u0 > 1e-3 && y1 - y0 > 1e-3)
      b.face([this.p(u0, y0, o), this.p(u1, y0, o), this.p(u1, y1, o), this.p(u0, y1, o)], this.out, s, reach);
  }
  /** A box on the wall, drawn without its back. */
  bar(b: Builder, u0: number, u1: number, y0: number, y1: number, o0: number, o1: number, s: Surface, reach: Reach = 'mid') {
    if (u1 - u0 < 1e-3 || y1 - y0 < 1e-3) return;
    const f = (a: P3, c: P3, d: P3, e: P3, n: P3) => b.face([a, c, d, e], n, s, reach),
      t: P3 = [this.t[0], 0, this.t[1]];
    this.rect(b, u0, u1, y0, y1, o1, s, reach);
    f(this.p(u0, y0, o0), this.p(u0, y0, o1), this.p(u0, y1, o1), this.p(u0, y1, o0), [-t[0], 0, -t[2]]);
    f(this.p(u1, y0, o0), this.p(u1, y0, o1), this.p(u1, y1, o1), this.p(u1, y1, o0), t);
    f(this.p(u0, y1, o0), this.p(u1, y1, o0), this.p(u1, y1, o1), this.p(u0, y1, o1), [0, 1, 0]);
    f(this.p(u0, y0, o0), this.p(u1, y0, o0), this.p(u1, y0, o1), this.p(u0, y0, o1), [0, -1, 0]);
  }
  /** Four corners given as [u, y, o], facing outwards. */
  quad(b: Builder, q: readonly (readonly [number, number, number])[], s: Surface, reach: Reach = 'always', out: P3 = this.out) {
    facet(b, q.map(([u, y, o]) => this.p(u, y, o)), s, out, reach);
  }
  /** Any flat outline in u and y, with openings. */
  sheet(b: Builder, ring: Ring, holes: Ring[], o: number, s: Surface, reach: Reach = 'always', back = false) {
    const { pts, tris } = triangulate(ring, holes),
      n: P3 = back ? [-this.n[0], 0, -this.n[1]] : this.out;
    for (const t of tris) b.face(t.map((i) => this.p(pts[i][0], pts[i][1], o)), n, s, reach);
  }
  /** A wall with rectangular openings cut through its face, and the sides of each opening. */
  pierced(
    b: Builder,
    u0: number,
    u1: number,
    y0: number,
    y1: number,
    o: number,
    holes: readonly { u0: number; u1: number; y0: number; y1: number }[],
    depth: number,
    s: Surface,
    side: Surface = s,
    reach: Reach = 'always',
  ) {
    const us = [...new Set([u0, u1, ...holes.flatMap((h) => [h.u0, h.u1])])].filter((u) => u >= u0 && u <= u1).sort((p, q) => p - q);
    for (let i = 0; i + 1 < us.length; i++) {
      const m = (us[i] + us[i + 1]) / 2;
      let y = y0;
      for (const h of holes.filter((h) => h.u0 < m && h.u1 > m).sort((p, q) => p.y0 - q.y0)) {
        this.rect(b, us[i], us[i + 1], y, h.y0, o, s, reach);
        y = h.y1;
      }
      this.rect(b, us[i], us[i + 1], y, y1, o, s, reach);
    }
    const t: P3 = [this.t[0], 0, this.t[1]],
      i = o - depth;
    for (const h of holes) {
      const r: Reach = reach === 'near' ? 'near' : 'mid';
      b.face([this.p(h.u0, h.y0, o), this.p(h.u0, h.y0, i), this.p(h.u0, h.y1, i), this.p(h.u0, h.y1, o)], t, side, r);
      b.face([this.p(h.u1, h.y0, o), this.p(h.u1, h.y0, i), this.p(h.u1, h.y1, i), this.p(h.u1, h.y1, o)], [-t[0], 0, -t[2]], side, r);
      b.face([this.p(h.u0, h.y0, o), this.p(h.u1, h.y0, o), this.p(h.u1, h.y0, i), this.p(h.u0, h.y0, i)], [0, 1, 0], side, r);
      b.face([this.p(h.u0, h.y1, o), this.p(h.u1, h.y1, o), this.p(h.u1, h.y1, i), this.p(h.u0, h.y1, i)], [0, -1, 0], side, r);
    }
  }
  /** Loose slabs in courses, each with its own tone. Widths run from w0 to w1 metres; `gap` shows the wall behind as a joint. */
  slabs(
    b: Builder,
    u0: number,
    u1: number,
    courses: readonly number[],
    w0: number,
    w1: number,
    o: number,
    tones: readonly Surface[],
    c: { gap?: number; relief?: number; reach?: Reach; seed?: number; skip?: (u: number, v: number, y0: number, y1: number) => boolean } = {},
  ) {
    const gap = c.gap ?? 0.012,
      seed = c.seed ?? this.l[0] + this.l[1];
    for (let k = 0; k + 1 < courses.length; k++) {
      let u = u0 - (w0 + w1) * 0.5 * hash(seed, k, 5);
      for (let i = 0; u < u1 - 0.05; i++) {
        const w = w0 + (w1 - w0) * hash(seed, k, i),
          a = Math.max(u0, u) + gap,
          z = Math.min(u1, u + w) - gap;
        u += w;
        if (z - a < 0.05 || c.skip?.(a, z, courses[k], courses[k + 1])) continue;
        const s = tones[Math.floor(hash(seed, i, k, 3) * tones.length) % tones.length],
          r = c.relief ? c.relief * Math.round(hash(seed, i, k, 9) * 3) / 3 : 0;
        if (r > 0.01) this.bar(b, a, z, courses[k] + gap, courses[k + 1] - gap, o, o + r, s, c.reach ?? 'near');
        else this.rect(b, a, z, courses[k] + gap, courses[k + 1] - gap, o, s, c.reach ?? 'near');
      }
    }
  }
}

/** Horizontal blades in front of a dark back, tilted to shed rain. */
export function louvres(b: Builder, w: Plane, u0: number, u1: number, y0: number, y1: number, o: number, depth: number, step: number, blades: Surface, back: Surface, reach: Reach = 'mid') {
  w.rect(b, u0, u1, y0, y1, o, back);
  const n = Math.max(1, Math.round((y1 - y0) / step)),
    d = (y1 - y0) / n;
  for (let i = 0; i < n; i++) {
    const y = y0 + i * d;
    w.quad(b, [[u0, y, o + depth], [u1, y, o + depth], [u1, y + d * 0.72, o + depth * 0.45], [u0, y + d * 0.72, o + depth * 0.45]], blades, reach);
  }
}

/** A tapering round limb between two points: trunks, posts, sculpture. */
export function limb(b: Builder, a: P3, c: P3, r0: number, r1: number, s: Surface, sides = 8, reach: Reach = 'near') {
  const d = sub(c, a),
    L = Math.hypot(...d);
  if (L < 1e-3) return;
  const ax: P3 = [d[0] / L, d[1] / L, d[2] / L],
    e = cross(ax, Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]),
    el = Math.hypot(...e),
    u: P3 = [e[0] / el, e[1] / el, e[2] / el],
    v = cross(ax, u);
  const at = (q: P3, r: number, k: number): P3 => {
    const t = (k / sides) * 2 * Math.PI,
      [x, y] = [Math.cos(t) * r, Math.sin(t) * r];
    return [q[0] + u[0] * x + v[0] * y, q[1] + u[1] * x + v[1] * y, q[2] + u[2] * x + v[2] * y];
  };
  for (let k = 0; k < sides; k++) {
    const m = at([0, 0, 0], 1, k + 0.5);
    facet(b, [at(a, r0, k), at(a, r0, k + 1), at(c, r1, k + 1), at(c, r1, k)], s, m, reach);
  }
}

/** A fan palm with stiff silver-blue leaves in a ball (Bismarckia), as beside the UCC stone blocks. */
export function fanPalm(b: Builder, x: number, z: number, y: number, trunk: number, r: number, leaf: Surface, bark: Surface, girth = 0.28) {
  limb(b, [x, y - 0.3, z], [x, y + trunk, z], girth, girth * 0.86, bark, 7, 'mid');
  const fans = 19;
  for (let k = 0; k < fans; k++) {
    const yaw = k * 2.4 + hash(x, z, k),
      el = -0.5 + 1.9 * ((k + 0.5) / fans),
      st = r * 0.4,
      dir: P3 = [Math.cos(yaw) * Math.cos(el), Math.sin(el), Math.sin(yaw) * Math.cos(el)],
      side: P3 = [-Math.sin(yaw), 0, Math.cos(yaw)],
      up = cross(side, dir),
      c: P3 = [x + dir[0] * st, y + trunk + dir[1] * st, z + dir[2] * st],
      size = r * (0.66 + 0.12 * hash(k, x)),
      blades = 13;
    const tip = (a: number, f: number, lift: number): P3 => {
      const [p, q] = [Math.cos(a) * f * size, Math.sin(a) * f * size];
      return [c[0] + dir[0] * p + side[0] * q + up[0] * lift, c[1] + dir[1] * p + side[1] * q + up[1] * lift, c[2] + dir[2] * p + side[2] * q + up[2] * lift];
    };
    for (let i = 0; i < blades; i++) {
      const a = (i / (blades - 1) - 0.5) * 4.4,
        w = 0.15;
      blade(b, [c, tip(a - w, 0.72, 0.1), tip(a, 1, -0.05), tip(a + w, 0.72, -0.06)], leaf, 'mid');
    }
  }
}

/** Curtain wall you can see into: bars only, and a wall for walkers. Whatever stands behind shows as it is. */
export function openGlazing(
  b: Builder,
  path: Ring,
  y0: number,
  y1: number,
  o: { fin: Surface; width?: number; inward?: number; reach?: Reach; collide?: boolean },
) {
  const w = o.width ?? 0.06,
    d = o.inward ?? 0.22;
  for (let i = 0; i < path.length; i++) {
    const a = path[Math.max(0, i - 1)],
      c = path[Math.min(path.length - 1, i + 1)],
      pl = Plane.edge(a, c),
      p = path[i],
      q = new Plane(p, [p[0] + pl.t[0], p[1] + pl.t[1]]);
    q.bar(b, -w / 2, w / 2, y0, y1, -d, 0.02, o.fin, o.reach ?? 'mid');
  }
  if (o.collide !== false) b.barrier(path, y0, y1);
}
