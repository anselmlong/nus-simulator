import type { DtmGrid } from './world.ts';
import { GROUND_CELL, WORLD } from '../shared/format.ts';
import { bbox, clamp, inside, lerp, resample, ringDist, smooth, type Ring } from './geom.ts';

/** Reshapes the ground inside a ring, blending back to the survey over `falloff` metres outside it. */
export interface Grade {
  ring: Ring;
  y: number | ((x: number, z: number) => number);
  falloff: number;
}

const N = WORLD.size / GROUND_CELL + 1;

/** One heightfield for everything: drawing, draping, collision. DTM cells are ~23 m, so it is bicubic, not bilinear. */
export class Terrain {
  readonly h = new Float32Array(N * N);
  constructor(dtm: DtmGrid, grades: Grade[]) {
    const { cols, rows, elevs, minX, minZ, maxX, maxZ } = dtm;
    const at = (i: number, j: number) => elevs[clamp(j, 0, rows - 1) * cols + clamp(i, 0, cols - 1)];
    const cr = (a: number, b: number, c: number, d: number, t: number) =>
      0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const u = clamp(((WORLD.minX + i * GROUND_CELL - minX) / (maxX - minX)) * (cols - 1), 0, cols - 1);
        const v = clamp(((WORLD.minZ + j * GROUND_CELL - minZ) / (maxZ - minZ)) * (rows - 1), 0, rows - 1);
        const a = Math.floor(u),
          b = Math.floor(v),
          s = u - a,
          t = v - b;
        const row = (k: number) => cr(at(a - 1, k), at(a, k), at(a + 1, k), at(a + 2, k), s);
        this.h[j * N + i] = cr(row(b - 1), row(b), row(b + 1), row(b + 2), t);
      }
    for (const g of grades) this.apply(g);
  }
  private apply(g: Grade) {
    const [x0, z0, x1, z1] = bbox(g.ring),
      f = g.falloff;
    const lo = (v: number, m: number) => clamp(Math.floor((v - m) / GROUND_CELL), 0, N - 1);
    for (let j = lo(z0 - f, WORLD.minZ); j <= lo(z1 + f, WORLD.minZ) + 1 && j < N; j++)
      for (let i = lo(x0 - f, WORLD.minX); i <= lo(x1 + f, WORLD.minX) + 1 && i < N; i++) {
        const x = WORLD.minX + i * GROUND_CELL,
          z = WORLD.minZ + j * GROUND_CELL;
        const d = inside(g.ring, x, z) ? 0 : ringDist(g.ring, x, z);
        if (d >= f && d > 0) continue;
        const y = typeof g.y === 'number' ? g.y : g.y(x, z),
          k = j * N + i;
        this.h[k] = d === 0 ? y : lerp(y, this.h[k], smooth(d / f));
      }
  }
  /** Same triangle split as the drawn mesh, so feet and decals meet the surface exactly. */
  at(x: number, z: number): number {
    const u = clamp((x - WORLD.minX) / GROUND_CELL, 0, N - 1.001),
      v = clamp((z - WORLD.minZ) / GROUND_CELL, 0, N - 1.001);
    const i = Math.floor(u),
      j = Math.floor(v),
      s = u - i,
      t = v - j,
      k = j * N + i,
      h = this.h;
    return s + t <= 1
      ? h[k] + (h[k + 1] - h[k]) * s + (h[k + N] - h[k]) * t
      : h[k + N + 1] + (h[k + N] - h[k + N + 1]) * (1 - s) + (h[k + 1] - h[k + N + 1]) * (1 - t);
  }
  index(i: number, j: number) {
    return this.h[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)];
  }
  range(ring: Ring): { min: number; max: number; mid: number } {
    const s: number[] = [...ring, ...resample(ring, 5, true)].map((p) => this.at(p[0], p[1])).sort((a, b) => a - b);
    return { min: s[0], max: s[s.length - 1], mid: s[s.length >> 1] };
  }
}
