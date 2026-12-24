import { ShapeUtils, Vector2 } from 'three';

export type P2 = readonly [number, number];
export type P3 = readonly [number, number, number];
export type Ring = readonly P2[];

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const smooth = (t: number) => {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
};
export const dist2 = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Deterministic hash in 0..1. Bakes must be reproducible, so nothing uses Math.random. */
export function hash(...n: number[]): number {
  let h = 2166136261;
  for (const v of n) {
    h ^= Math.round(v * 100) | 0;
    h = Math.imul(h, 16777619);
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
  }
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

export function area(r: Ring): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i],
      q = r[(i + 1) % r.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

/** Drop repeated and collinear points, and orient so that the outward normal of edge a->b is (dz, -dx). */
export function clean(r: Ring, eps = 0.05): P2[] {
  let o = r.filter((p, i) => dist2(p, r[(i + 1) % r.length]) > eps) as P2[];
  o = o.filter((p, i) => {
    const a = o[(i + o.length - 1) % o.length],
      b = o[(i + 1) % o.length],
      L = dist2(a, b) || 1;
    return Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / L > 0.02;
  });
  return area(o) < 0 ? o.slice().reverse() : o;
}

export function inside(r: Ring, x: number, z: number): boolean {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, zi] = r[i],
      [xj, zj] = r[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

export function segDist(x: number, z: number, a: P2, b: P2): number {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    L = dx * dx + dz * dz;
  const t = L ? clamp(((x - a[0]) * dx + (z - a[1]) * dz) / L, 0, 1) : 0;
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
}
export function ringDist(r: Ring, x: number, z: number): number {
  let d = Infinity;
  for (let i = 0; i < r.length; i++) d = Math.min(d, segDist(x, z, r[i], r[(i + 1) % r.length]));
  return d;
}
/** Positive inside. */
export const signedDist = (r: Ring, x: number, z: number) => (inside(r, x, z) ? 1 : -1) * ringDist(r, x, z);

export function bbox(r: Ring): [number, number, number, number] {
  let a = Infinity,
    b = Infinity,
    c = -Infinity,
    d = -Infinity;
  for (const [x, z] of r) {
    a = Math.min(a, x);
    b = Math.min(b, z);
    c = Math.max(c, x);
    d = Math.max(d, z);
  }
  return [a, b, c, d];
}
export function centroid(r: Ring): P2 {
  let x = 0,
    z = 0,
    a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i],
      q = r[(i + 1) % r.length],
      k = p[0] * q[1] - q[0] * p[1];
    x += (p[0] + q[0]) * k;
    z += (p[1] + q[1]) * k;
    a += k;
  }
  return Math.abs(a) < 1e-6 ? r[0] : [x / (3 * a), z / (3 * a)];
}

/** Mitred offset of a cleaned ring: positive grows it. Clamps inward offsets so narrow wings never turn inside out. */
export function offset(r: Ring, d: number, miter = 2.5): P2[] {
  if (!d || r.length < 3) return r.slice();
  const raw = (dist: number): P2[] => {
    const n = r.length,
      out: P2[] = [];
    for (let i = 0; i < n; i++) {
      const n0 = edgeNormal(r[(i + n - 1) % n], r[i]),
        n1 = edgeNormal(r[i], r[(i + 1) % n]);
      const mx = n0[0] + n1[0],
        mz = n0[1] + n1[1],
        k = Math.min(miter, 2 / Math.max(1e-3, mx * mx + mz * mz));
      out.push([r[i][0] + mx * k * dist, r[i][1] + mz * k * dist]);
    }
    return out;
  };
  const out = raw(d);
  if (d > 0) return out;
  const origArea = area(r);
  const valid = (q: P2[]): boolean => {
    if (origArea > 0 && area(q) <= origArea * 0.02) return false;
    const n = r.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ox = r[j][0] - r[i][0],
        oz = r[j][1] - r[i][1];
      const nx = q[j][0] - q[i][0],
        nz = q[j][1] - q[i][1];
      if (ox * nx + oz * nz <= 0) return false;
      if (origArea > 0 && !inside(r, q[i][0], q[i][1])) return false;
    }
    return true;
  };
  if (valid(out)) return out;
  let lo = 0,
    hi = 1;
  for (let iter = 0; iter < 8; iter++) {
    const mid = (lo + hi) * 0.5;
    if (valid(raw(d * mid))) lo = mid;
    else hi = mid;
  }
  return lo > 1e-3 ? raw(d * lo) : r.slice();
}
export function edgeNormal(a: P2, b: P2): P2 {
  const L = dist2(a, b);
  if (L < 1e-9) return [0, 1];
  return [(b[1] - a[1]) / L, -(b[0] - a[0]) / L];
}

/** Round the corners of a ring. `radius` may be one value or one per point (0 keeps a corner sharp). */
export function fillet(r: Ring, radius: number | number[], stepDeg = 10): P2[] {
  const n = r.length,
    out: P2[] = [];
  for (let i = 0; i < n; i++) {
    const p = r[i],
      a = r[(i + n - 1) % n],
      b = r[(i + 1) % n];
    const R = typeof radius === 'number' ? radius : (radius[i] ?? 0);
    const la = dist2(a, p),
      lb = dist2(b, p);
    const ua: P2 = [(a[0] - p[0]) / la, (a[1] - p[1]) / la],
      ub: P2 = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
    const ang = Math.acos(clamp(ua[0] * ub[0] + ua[1] * ub[1], -1, 1)),
      turn = Math.PI - ang;
    if (R <= 0 || turn < 0.06) {
      out.push(p);
      continue;
    }
    const cut = Math.min(R / Math.tan(ang / 2), la * 0.49, lb * 0.49),
      rr = cut * Math.tan(ang / 2);
    const h = rr / Math.sin(ang / 2),
      m: P2 = [ua[0] + ub[0], ua[1] + ub[1]],
      ml = Math.hypot(...(m as [number, number]));
    const c: P2 = [p[0] + (m[0] / ml) * h, p[1] + (m[1] / ml) * h];
    const s: P2 = [p[0] + ua[0] * cut, p[1] + ua[1] * cut],
      e: P2 = [p[0] + ub[0] * cut, p[1] + ub[1] * cut];
    const a0 = Math.atan2(s[1] - c[1], s[0] - c[0]);
    let da = Math.atan2(e[1] - c[1], e[0] - c[0]) - a0;
    if (da > Math.PI) da -= 2 * Math.PI;
    if (da < -Math.PI) da += 2 * Math.PI;
    const k = Math.max(2, Math.ceil(Math.abs(da) / ((stepDeg * Math.PI) / 180)));
    for (let j = 0; j <= k; j++) {
      const t = a0 + (da * j) / k;
      out.push([c[0] + Math.cos(t) * rr, c[1] + Math.sin(t) * rr]);
    }
  }
  return out;
}

/** Catmull-Rom through open points. */
export function spline(pts: Ring, per = 6): P2[] {
  const o: P2[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)],
      p1 = pts[i],
      p2 = pts[i + 1],
      p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per,
        f = (a: number, b: number, c: number, d: number) =>
          0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      o.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  o.push(pts[pts.length - 1]);
  return o;
}

/** Resample a polyline to roughly equal steps, keeping its ends. */
export function resample(pts: Ring, step: number, closed = false): P2[] {
  const src = closed ? [...pts, pts[0]] : pts,
    len = pathLength(src);
  const n = Math.max(1, Math.round(len / step)),
    out: P2[] = [];
  let i = 0,
    acc = 0;
  for (let k = 0; k <= n; k++) {
    const want = (len * k) / n;
    while (i < src.length - 2 && acc + dist2(src[i], src[i + 1]) < want) {
      acc += dist2(src[i], src[i + 1]);
      i++;
    }
    const L = dist2(src[i], src[i + 1]) || 1,
      t = clamp((want - acc) / L, 0, 1);
    out.push([lerp(src[i][0], src[i + 1][0], t), lerp(src[i][1], src[i + 1][1], t)]);
  }
  if (closed) out.pop();
  return out;
}
export function pathLength(p: Ring): number {
  let l = 0;
  for (let i = 1; i < p.length; i++) l += dist2(p[i - 1], p[i]);
  return l;
}

/** Triangle index triples into [...ring, ...holes.flat()]. */
export function triangulate(ring: Ring, holes: Ring[] = []): { pts: P2[]; tris: number[][] } {
  const v = (r: Ring) => r.map((p) => new Vector2(p[0], p[1]));
  return { pts: [...ring, ...holes.flat()], tris: ShapeUtils.triangulateShape(v(ring), holes.map(v)) };
}

/** Oriented box around a ring, long axis first. */
export function obb(r: Ring) {
  let best = { area: Infinity, c: [0, 0] as P2, u: [1, 0] as P2, hu: 0, hv: 0 };
  for (let i = 0; i < r.length; i++) {
    const a = r[i],
      b = r[(i + 1) % r.length],
      L = dist2(a, b);
    if (L < 1) continue;
    const u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    let u0 = Infinity,
      u1 = -Infinity,
      v0 = Infinity,
      v1 = -Infinity;
    for (const [x, z] of r) {
      const p = x * u[0] + z * u[1],
        q = -x * u[1] + z * u[0];
      u0 = Math.min(u0, p);
      u1 = Math.max(u1, p);
      v0 = Math.min(v0, q);
      v1 = Math.max(v1, q);
    }
    const ar = (u1 - u0) * (v1 - v0);
    if (ar < best.area) {
      const cu = (u0 + u1) / 2,
        cv = (v0 + v1) / 2;
      best = { area: ar, c: [cu * u[0] - cv * u[1], cu * u[1] + cv * u[0]], u, hu: (u1 - u0) / 2, hv: (v1 - v0) / 2 };
    }
  }
  if (best.hv > best.hu) best = { ...best, u: [-best.u[1], best.u[0]], hu: best.hv, hv: best.hu };
  return best;
}
