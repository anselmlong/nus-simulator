import { clamp, dist2, lerp, type P2, type Ring } from '../geom.ts';

/** A polyline measured by distance along it. Its left is (dz, -dx): west when heading north. */
export class Track {
  readonly pts: Ring;
  readonly s: number[] = [0];
  constructor(pts: Ring) {
    this.pts = pts.filter((p, i) => !i || dist2(p, pts[i - 1]) > 1e-3);
    for (let i = 1; i < this.pts.length; i++) this.s.push(this.s[i - 1] + dist2(this.pts[i - 1], this.pts[i]));
  }
  get length() {
    return this.s[this.s.length - 1];
  }
  private seg(s: number) {
    let lo = 0,
      hi = Math.max(0, this.pts.length - 2);
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (this.s[m + 1] < s) lo = m + 1;
      else hi = m;
    }
    return lo;
  }
  /** Unit direction of travel. */
  dir(s: number): P2 {
    const i = this.seg(s),
      a = this.pts[i],
      b = this.pts[i + 1],
      L = this.s[i + 1] - this.s[i] || 1;
    return [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  }
  /** The point `s` along and `left` metres to the left. */
  at(s: number, left = 0): P2 {
    const i = this.seg(s),
      t = clamp((s - this.s[i]) / (this.s[i + 1] - this.s[i] || 1), 0, 1),
      a = this.pts[i],
      b = this.pts[i + 1],
      d = this.dir(s);
    return [lerp(a[0], b[0], t) + d[1] * left, lerp(a[1], b[1], t) - d[0] * left];
  }
  /** How far along the closest point of the line is, and how far to its left (x, z) lies. */
  nearest(x: number, z: number): { s: number; left: number } {
    let best = Infinity,
      out = { s: 0, left: 0 };
    for (let i = 1; i < this.pts.length; i++) {
      const [a, b] = [this.pts[i - 1], this.pts[i]],
        L = this.s[i] - this.s[i - 1],
        [u, v] = [(b[0] - a[0]) / L, (b[1] - a[1]) / L],
        t = clamp((x - a[0]) * u + (z - a[1]) * v, 0, L),
        d = dist2([x, z], [a[0] + u * t, a[1] + v * t]);
      if (d < best) {
        best = d;
        out = { s: this.s[i - 1] + t, left: (x - a[0]) * v - (z - a[1]) * u };
      }
    }
    return out;
  }
  /** The mitred parallel line between two distances. */
  run(from: number, to: number, left = 0): P2[] {
    from = clamp(from, 0, this.length);
    to = clamp(to, 0, this.length);
    if (to - from < 0.02) return [];
    const out: P2[] = [this.joint(from, left)];
    for (let i = 1; i < this.pts.length - 1; i++) if (this.s[i] > from + 0.02 && this.s[i] < to - 0.02) out.push(this.joint(this.s[i], left));
    out.push(this.joint(to, left));
    return out;
  }
  private joint(s: number, left: number): P2 {
    const i = this.s.findIndex((v) => Math.abs(v - s) < 0.02);
    if (!left || i <= 0 || i >= this.pts.length - 1) return this.at(s, left);
    const u = this.dir(s - 0.05),
      v = this.dir(s + 0.05),
      x = u[1] + v[1],
      z = -u[0] - v[0],
      k = Math.min(1.5, 2 / Math.max(0.1, x * x + z * z));
    return [this.pts[i][0] + x * k * left, this.pts[i][1] + z * k * left];
  }
}

/** Remove [from, to] spans from a stretch of road. */
export function without(from: number, to: number, cuts: readonly (readonly [number, number])[]): [number, number][] {
  let out: [number, number][] = [[from, to]];
  for (const [a, b] of cuts)
    out = out.flatMap(([p, q]): [number, number][] =>
      b <= p || a >= q
        ? [[p, q]]
        : ([
            [p, a],
            [b, q],
          ] as [number, number][]).filter(([x, y]) => y - x > 0.05),
    );
  return out;
}
