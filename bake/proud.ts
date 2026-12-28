import { LEAF, tilesAcross, WORLD } from '../shared/format.ts';
import { MAT } from '../shared/materials.ts';
import type { Mesh } from './mesh.ts';

/**
 * Faces that lie in one plane fight for the same depth and flicker. Wherever two of them look the same way, overlap and
 * differ in surface, the later one stands proud: authors draw the base first and the detail on it.
 */

/** Closer than this counts as one plane: about one step of the baked positions. */
const GAP = 0.01;
const CELL = 4;
/** Two walls a hair off parallel can each be in front somewhere and would climb over one another for ever. */
const ROUNDS = 4;
const FACES = 24;

/** A face is a run of triangles that share vertices: the builder makes the vertices of each face together. */
function faces(m: Mesh): { of: Int32Array; from: number[] } {
  const I = m.idx.a,
    of = new Int32Array(m.idx.n / 3),
    from: number[] = [];
  let end = -1;
  for (let t = 0; t < of.length; t++) {
    const a = Math.min(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]),
      b = Math.max(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]);
    if (a > end) from.push(a);
    end = Math.max(end, b);
    of[t] = from.length - 1;
  }
  from.push(m.vertexCount);
  return { of, from };
}

export interface Clash {
  /** Triangles, the earlier first. */
  s: number;
  t: number;
  area: number;
  /** A point both cover. */
  at: [number, number, number];
}

/** Every pair of overlapping, coplanar triangles of different surfaces in the leaf tiles that `touched` accepts. */
export function clashes(m: Mesh, touched: (ix: number, iz: number) => boolean, found: (c: Clash) => void) {
  const P = m.pos.a,
    C = m.col.a,
    I = m.idx.a,
    count = m.idx.n / 3,
    across = tilesAcross(0),
    tiles = new Map<number, number[]>();
  for (let t = 0; t < count; t++) {
    if (C[I[t * 3]] >>> 24 === MAT.paint) continue; // the shader already lifts paint
    const a = I[t * 3] * 3,
      b = I[t * 3 + 1] * 3,
      c = I[t * 3 + 2] * 3;
    const cell = (v: number, o: number) => Math.floor((v - o) / LEAF);
    for (let iz = cell(Math.min(P[a + 2], P[b + 2], P[c + 2]), WORLD.minZ); iz <= cell(Math.max(P[a + 2], P[b + 2], P[c + 2]), WORLD.minZ); iz++)
      for (let ix = cell(Math.min(P[a], P[b], P[c]), WORLD.minX); ix <= cell(Math.max(P[a], P[b], P[c]), WORLD.minX); ix++) {
        if (ix < 0 || iz < 0 || ix >= across || iz >= across || !touched(ix, iz)) continue;
        const k = iz * across + ix,
          l = tiles.get(k);
        if (l) l.push(t);
        else tiles.set(k, [t]);
      }
  }
  for (const [k, list] of tiles) {
    const ox = WORLD.minX + (k % across) * LEAF,
      oz = WORLD.minZ + Math.floor(k / across) * LEAF,
      n = new Float64Array(list.length * 3),
      cells = new Map<number, number[]>(),
      cols = LEAF / CELL;
    list.forEach((t, i) => {
      const a = I[t * 3] * 3,
        b = I[t * 3 + 1] * 3,
        c = I[t * 3 + 2] * 3,
        ux = P[b] - P[a],
        uy = P[b + 1] - P[a + 1],
        uz = P[b + 2] - P[a + 2],
        vx = P[c] - P[a],
        vy = P[c + 1] - P[a + 1],
        vz = P[c + 2] - P[a + 2],
        x = uy * vz - uz * vy,
        y = uz * vx - ux * vz,
        z = ux * vy - uy * vx,
        l = Math.hypot(x, y, z);
      if (l < 1e-4) return;
      n[i * 3] = x / l;
      n[i * 3 + 1] = y / l;
      n[i * 3 + 2] = z / l;
      // The odd turn keeps walls along the axes off the edge between two bins.
      const face = Math.abs(y / l) > 0.9 ? FACES + (y > 0 ? 0 : 1) : Math.floor((Math.atan2(z, x) / (2 * Math.PI) + 1.017) * FACES) % FACES;
      const span = (p: number, o: number, cap: number) => [
        Math.max(0, Math.floor((Math.min(P[a + p], P[b + p], P[c + p]) - GAP - o) / CELL)),
        Math.min(cap, Math.floor((Math.max(P[a + p], P[b + p], P[c + p]) + GAP - o) / CELL)),
      ];
      const [x0, x1] = span(0, ox, cols - 1),
        [y0, y1] = span(1, -40, 127),
        [z0, z1] = span(2, oz, cols - 1);
      for (let cx = x0; cx <= x1; cx++)
        for (let cy = y0; cy <= y1; cy++)
          for (let cz = z0; cz <= z1; cz++) {
            const key = ((cx * cols + cz) * 128 + cy) * (FACES + 2) + face,
              q = cells.get(key);
            if (q) q.push(i);
            else cells.set(key, [i]);
          }
    });
    const seen = new Set<number>();
    for (const [key, inCell] of cells) {
      if (inCell.length < 2) continue;
      const cell = Math.floor(key / (FACES + 2)),
        cy = cell % 128,
        cxz = (cell - cy) / 128,
        mx = ox + (Math.floor(cxz / cols) + 0.5) * CELL,
        my = -40 + (cy + 0.5) * CELL,
        mz = oz + ((cxz % cols) + 0.5) * CELL;
      const far = inCell
        .map((i) => {
          const a = I[list[i] * 3] * 3;
          return { i, d: n[i * 3] * (P[a] - mx) + n[i * 3 + 1] * (P[a + 1] - my) + n[i * 3 + 2] * (P[a + 2] - mz) };
        })
        .sort((p, q) => p.d - q.d);
      for (let g = 0; g < far.length; g++)
        for (let h = g + 1; h < far.length && far[h].d - far[g].d < GAP + 0.04; h++) {
          const i = Math.min(far[g].i, far[h].i),
            j = Math.max(far[g].i, far[h].i),
            s = list[i],
            t = list[j];
          if (C[I[s * 3]] === C[I[t * 3]]) continue;
          if (n[i * 3] * n[j * 3] + n[i * 3 + 1] * n[j * 3 + 1] + n[i * 3 + 2] * n[j * 3 + 2] < 0.9999) continue;
          const id = i * list.length + j;
          if (seen.has(id)) continue;
          seen.add(id);
          const o = overlap(P, I, s, t, n[i * 3], n[i * 3 + 1], n[i * 3 + 2]);
          if (!o) continue;
          const b = I[t * 3] * 3,
            off = n[j * 3] * (o.at[0] - P[b]) + n[j * 3 + 1] * (o.at[1] - P[b + 1]) + n[j * 3 + 2] * (o.at[2] - P[b + 2]);
          if (Math.abs(off) < GAP) found({ s, t, ...o });
        }
    }
  }
}

/** Where triangles s and t of one plane overlap. */
function overlap(P: Float32Array, I: Uint32Array, s: number, t: number, nx: number, ny: number, nz: number) {
  const v = (i: number): [number, number, number] => [P[I[i] * 3], P[I[i] * 3 + 1], P[I[i] * 3 + 2]];
  let poly = [v(s * 3), v(s * 3 + 1), v(s * 3 + 2)];
  const clip = [v(t * 3), v(t * 3 + 1), v(t * 3 + 2)];
  for (let i = 0; i < 3; i++) {
    const a = clip[i],
      b = clip[(i + 1) % 3],
      ex = b[0] - a[0],
      ey = b[1] - a[1],
      ez = b[2] - a[2],
      wx = ny * ez - nz * ey,
      wy = nz * ex - nx * ez,
      wz = nx * ey - ny * ex,
      side = (p: readonly number[]) => (p[0] - a[0]) * wx + (p[1] - a[1]) * wy + (p[2] - a[2]) * wz,
      out: typeof poly = [];
    for (let k = 0; k < poly.length; k++) {
      const p = poly[k],
        q = poly[(k + 1) % poly.length],
        dp = side(p),
        dq = side(q);
      if (dp >= 0) out.push(p);
      if (dp * dq < 0) {
        const f = dp / (dp - dq);
        out.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f]);
      }
    }
    poly = out;
    if (poly.length < 3) return null;
  }
  let area = 0;
  for (let i = 1; i < poly.length - 1; i++) {
    const [a, b, c] = [poly[0], poly[i], poly[i + 1]],
      ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2];
    area += (nx * (uy * vz - uz * vy) + ny * (uz * vx - ux * vz) + nz * (ux * vy - uy * vx)) / 2;
  }
  if (area < 1e-4) return null;
  const at: [number, number, number] = [0, 0, 0];
  for (const p of poly) for (let k = 0; k < 3; k++) at[k] += p[k] / poly.length;
  return { area, at };
}

/**
 * Move faces out, `step` metres at a time, until none clash or ROUNDS are up. Of two, the later moves, unless the earlier stood in
 * front before an earlier round closed the distance. Returns how many faces moved.
 */
export function standProud(m: Mesh, step: number, touched: (ix: number, iz: number) => boolean): number {
  const { of, from } = faces(m),
    lift = new Map<number, number>(),
    P = m.pos.a,
    N = m.nrm.a;
  let live = touched;
  for (let round = 0; round < ROUNDS; round++) {
    const up = new Set<number>(),
      tiles = new Set<number>();
    clashes(m, live, ({ s, t, at }) => {
      const a = of[s],
        b = of[t];
      if (a === b) return;
      up.add((lift.get(b) ?? 0) > (lift.get(a) ?? 0) ? a : b);
      tiles.add(Math.floor((at[2] - WORLD.minZ) / LEAF) * tilesAcross(0) + Math.floor((at[0] - WORLD.minX) / LEAF));
    });
    if (!up.size) break;
    for (const f of up) {
      lift.set(f, (lift.get(f) ?? 0) + 1);
      for (let v = from[f] * 3; v < from[f + 1] * 3; v++) P[v] += N[v] * step;
    }
    live = (ix, iz) => tiles.has(iz * tilesAcross(0) + ix);
  }
  return lift.size;
}
