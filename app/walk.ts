import { GROUND_CELL, LEAF, tileOrigin, WORLD } from '../shared/format.ts';
import type { LoadedLeaf } from './tiles.ts';

interface Leaves {
  leaves: Map<string, LoadedLeaf>;
}

/** People-scale queries on the baked collision of the loaded leaf tiles. */
export class Walk {
  static readonly STEP = 0.6;
  static readonly RADIUS = 0.35;
  static readonly TALL = 1.75;
  private tiles: Leaves;
  private grids = new WeakMap<
    LoadedLeaf,
    { walls: Map<number, number[]>; floors: { y: number; o: number; n: number; box: number[] }[] }
  >();
  constructor(t: Leaves) {
    this.tiles = t;
  }
  private leaf(x: number, z: number) {
    return this.tiles.leaves.get(`0-${Math.floor((x - WORLD.minX) / LEAF)}-${Math.floor((z - WORLD.minZ) / LEAF)}`);
  }
  private index(l: LoadedLeaf) {
    let g = this.grids.get(l);
    if (g) return g;
    g = { walls: new Map(), floors: [] };
    const W = l.collision.walls,
      F = l.collision.floors;
    for (let i = 0; i < W.length; i += 6)
      for (
        let a = Math.floor((Math.min(W[i], W[i + 2]) - 0.5) / 8);
        a <= Math.floor((Math.max(W[i], W[i + 2]) + 0.5) / 8);
        a++
      )
        for (
          let b = Math.floor((Math.min(W[i + 1], W[i + 3]) - 0.5) / 8);
          b <= Math.floor((Math.max(W[i + 1], W[i + 3]) + 0.5) / 8);
          b++
        ) {
          const k = a * 4096 + b,
            q = g.walls.get(k);
          if (q) q.push(i);
          else g.walls.set(k, [i]);
        }
    for (let o = 0; o < F.length;) {
      const n = F[o],
        box = [Infinity, Infinity, -Infinity, -Infinity];
      for (let k = 0; k < n; k++) {
        const x = F[o + 2 + k * 2],
          z = F[o + 3 + k * 2];
        box[0] = Math.min(box[0], x);
        box[1] = Math.min(box[1], z);
        box[2] = Math.max(box[2], x);
        box[3] = Math.max(box[3], z);
      }
      g.floors.push({ y: F[o + 1], o: o + 2, n, box });
      o += 2 + n * 2;
    }
    this.grids.set(l, g);
    return g;
  }
  ground(x: number, z: number): number | null {
    const l = this.leaf(x, z);
    if (!l) return null;
    const [ox, oz] = tileOrigin(0, l.ix, l.iz),
      n = LEAF / GROUND_CELL + 1,
      u = (x - ox) / GROUND_CELL,
      v = (z - oz) / GROUND_CELL,
      i = Math.min(n - 2, u | 0),
      j = Math.min(n - 2, v | 0),
      s = u - i,
      t = v - j,
      h = l.collision.heights,
      k = j * n + i;
    return s + t <= 1
      ? h[k] + (h[k + 1] - h[k]) * s + (h[k + n] - h[k]) * t
      : h[k + n + 1] + (h[k + n] - h[k + n + 1]) * (1 - s) + (h[k + 1] - h[k + n + 1]) * (1 - t);
  }
  /** Highest surface a person with feet at y can stand on. */
  floor(x: number, z: number, y: number): number | null {
    let best = this.ground(x, z);
    if (best === null) return null;
    const l = this.leaf(x, z)!,
      F = l.collision.floors;
    for (const f of this.index(l).floors) {
      if (f.y > y + Walk.STEP || f.y <= best || x < f.box[0] || x > f.box[2] || z < f.box[1] || z > f.box[3]) continue;
      let c = false;
      for (let i = 0, j = f.n - 1; i < f.n; j = i++) {
        const xi = F[f.o + i * 2],
          zi = F[f.o + i * 2 + 1],
          xj = F[f.o + j * 2],
          zj = F[f.o + j * 2 + 1];
        if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
      }
      if (c) best = f.y;
    }
    return best;
  }
  /** Slide a body out of any wall it overlaps. */
  resolve(x: number, z: number, y: number): [number, number] {
    for (let pass = 0; pass < 3; pass++) {
      const l = this.leaf(x, z);
      if (!l) break;
      const W = l.collision.walls,
        near = this.index(l).walls.get(Math.floor(x / 8) * 4096 + Math.floor(z / 8));
      if (!near) break;
      let hit = false;
      for (const i of near) {
        if (W[i + 5] <= y + Walk.STEP || W[i + 4] >= y + Walk.TALL) continue;
        const dx = W[i + 2] - W[i],
          dz = W[i + 3] - W[i + 1],
          t = Math.max(0, Math.min(1, ((x - W[i]) * dx + (z - W[i + 1]) * dz) / (dx * dx + dz * dz || 1))),
          ex = x - W[i] - dx * t,
          ez = z - W[i + 1] - dz * t,
          d = Math.hypot(ex, ez);
        if (d < Walk.RADIUS && d > 1e-6) {
          x += (ex / d) * (Walk.RADIUS - d);
          z += (ez / d) * (Walk.RADIUS - d);
          hit = true;
        }
      }
      if (!hit) break;
    }
    return [x, z];
  }
}
