import { GROUND_CELL, WORLD } from '../../shared/format.ts';
import type { Builder, Surface } from '../builder.ts';
import { clamp, dist2, lerp, type P2, type P3, type Ring } from '../geom.ts';
import type { Mesh } from '../mesh.ts';
import { packSurface } from '../mesh.ts';
import type { Terrain } from '../terrain.ts';

/**
 * Paint lies on the ground as it is drawn, so its edges break exactly where the ground's triangles do. The lift has
 * to beat both simplifications, of the ground (tiles.ts, within 3 cm nearly everywhere) and 1.2 cm of the path here, or
 * stretches of a line sink out of sight. The solid shader pulls `paint` towards the eye for the rest.
 */
const LIFT = 0.045;

/** Ground height as a level of detail draws it. Level 0 equals `terrain.at`. */
export function groundAt(t: Terrain, level: number, x: number, z: number): number {
  if (!level) return t.at(x, z);
  const st = 1 << level,
    c = GROUND_CELL * st,
    n = WORLD.size / c,
    u = clamp((x - WORLD.minX) / c, 0, n - 0.001),
    v = clamp((z - WORLD.minZ) / c, 0, n - 0.001),
    i = Math.floor(u),
    j = Math.floor(v),
    s = u - i,
    q = v - j,
    h = (a: number, b: number) => t.index(a * st, b * st);
  return s + q <= 1
    ? h(i, j) + (h(i + 1, j) - h(i, j)) * s + (h(i, j + 1) - h(i, j)) * q
    : h(i + 1, j + 1) + (h(i, j + 1) - h(i + 1, j + 1)) * (1 - s) + (h(i + 1, j) - h(i + 1, j + 1)) * (1 - q);
}

/** Parameters 0..1 where a segment crosses the edges of the ground triangles. */
function breaks(a: P2, b: P2, cell: number): number[] {
  const out = [0, 1];
  const cut = (p: number, q: number) => {
    const lo = Math.min(p, q),
      hi = Math.max(p, q);
    for (let k = Math.floor(lo) + 1; k < hi; k++) out.push((k - p) / (q - p));
  };
  const ax = (a[0] - WORLD.minX) / cell,
    az = (a[1] - WORLD.minZ) / cell,
    bx = (b[0] - WORLD.minX) / cell,
    bz = (b[1] - WORLD.minZ) / cell;
  cut(ax, bx);
  cut(az, bz);
  cut(ax + az, bx + bz);
  return out.sort((p, q) => p - q).filter((v, i, s) => !i || v - s[i - 1] > 1e-3);
}

/** Drop points that a straight line through their neighbours passes within `tol` of. */
export function simplify3(p: P3[], tol: number): P3[] {
  if (p.length < 3) return p;
  const keep = new Uint8Array(p.length),
    stack: [number, number][] = [[0, p.length - 1]];
  keep[0] = keep[p.length - 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop()!,
      A = p[a],
      d = [0, 1, 2].map((k) => p[b][k] - A[k]),
      L = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
    let m = -1,
      far = tol * tol;
    for (let i = a + 1; i < b; i++) {
      const e = [0, 1, 2].map((k) => p[i][k] - A[k]),
        t = L ? clamp((e[0] * d[0] + e[1] * d[1] + e[2] * d[2]) / L, 0, 1) : 0,
        r = (e[0] - t * d[0]) ** 2 + (e[1] - t * d[1]) ** 2 + (e[2] - t * d[2]) ** 2;
      if (r > far) {
        far = r;
        m = i;
      }
    }
    if (m > 0) {
      keep[m] = 1;
      stack.push([a, m], [m, b]);
    }
  }
  return p.filter((_, i) => keep[i]);
}

/** A path laid on the ground: points at every ground crease it crosses, minus the ones that change nothing. */
export function drape(t: Terrain, path: Ring, level = 0, tol = 0.012): P3[] {
  const out: P3[] = [];
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i],
      b = path[i + 1];
    for (const k of breaks(a, b, GROUND_CELL * (1 << level))) {
      if (i && !k) continue;
      const x = lerp(a[0], b[0], k),
        z = lerp(a[1], b[1], k);
      out.push([x, groundAt(t, level, x, z), z]);
    }
  }
  return simplify3(out, tol * (1 << level));
}

/** Paint a line of constant width, mitred, on every level up to `levels`. */
export function line(b: Builder, t: Terrain, path: Ring, width: number, s: Surface, levels = 2) {
  if (path.length < 2) return;
  for (let l = 0; l < levels; l++) {
    const p = drape(t, path, l);
    strip(b.lods[l], p, width / 2, LIFT * (1 + l), packSurface(s), (x, z) => groundAt(t, l, x, z));
  }
}
/** A flat strip along a path in space. Optional `groundY` seats each edge on its own terrain height across slopes. */
export function strip(m: Mesh, p: P3[], half: number, lift: number, c: number, groundY?: (x: number, z: number) => number) {
  const n = p.length,
    side: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = p[Math.max(0, i - 1)],
      q = p[i],
      e = p[Math.min(n - 1, i + 1)];
    const u = unit(i ? [q[0] - a[0], q[2] - a[2]] : [e[0] - q[0], e[2] - q[2]]),
      v = unit(i < n - 1 ? [e[0] - q[0], e[2] - q[2]] : [q[0] - a[0], q[2] - a[2]]);
    const x = -(u[1] + v[1]),
      z = u[0] + v[0],
      k = Math.min(1.5, 2 / Math.max(0.1, x * x + z * z));
    side.push([x * k * half, z * k * half]);
  }
  let prev = -1;
  p.forEach((q, i) => {
    const lx = q[0] + side[i][0],
      lz = q[2] + side[i][1],
      rx = q[0] - side[i][0],
      rz = q[2] - side[i][1];
    const ly = groundY ? groundY(lx, lz) : q[1],
      ry = groundY ? groundY(rx, rz) : q[1];
    const base = m.vert([lx, ly + lift, lz], [0, 1, 0], c);
    m.vert([rx, ry + lift, rz], [0, 1, 0], c);
    if (prev >= 0) {
      m.tri(prev, base, base + 1);
      m.tri(prev, base + 1, prev + 1);
    }
    prev = base;
  });
}
const unit = (v: [number, number]): P2 => {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
};

/** A painted parallelogram: `a` to `b` is its centre line, `half` reaches along `across` either side. */
export function patch(b: Builder, t: Terrain, a: P2, e: P2, width: number, s: Surface, levels = 1) {
  // Wide paint is cut into strips narrow enough to follow the cross fall.
  const n = Math.max(1, Math.ceil(width / 0.7)),
    L = dist2(a, e) || 1,
    nx = -(e[1] - a[1]) / L,
    nz = (e[0] - a[0]) / L;
  for (let i = 0; i < n; i++) {
    const o = ((i + 0.5) / n - 0.5) * width;
    line(b, t, [[a[0] + nx * o, a[1] + nz * o], [e[0] + nx * o, e[1] + nz * o]], width / n, s, levels);
  }
}
