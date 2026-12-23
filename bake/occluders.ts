import { WORLD } from '../shared/format.ts';
import { bbox, clamp, inside, type P3, type Ring } from './geom.ts';
import type { Terrain } from './terrain.ts';

/**
 * Coarse solids (1 m cells, one vertical span each) used only to bake sky visibility. Interiors that are open but
 * roofed read as solid, which is what makes undercrofts dark.
 */
const N = WORLD.size;
export class Occluders {
  private top = new Float32Array(N * N).fill(-1e3);
  private bot = new Float32Array(N * N).fill(1e3);
  private shade = new Uint8Array(N * N);
  private dirs: { x: number; y: number; z: number }[] = [];
  private terrain: Terrain;
  constructor(terrain: Terrain) {
    this.terrain = terrain;
    for (const [el, n] of [
      [12, 8],
      [38, 8],
      [68, 4],
    ] as const)
      for (let i = 0; i < n; i++) {
        const a = ((i + (el === 38 ? 0.5 : 0)) / n) * 2 * Math.PI,
          e = (el * Math.PI) / 180;
        this.dirs.push({ x: Math.cos(a) * Math.cos(e), y: Math.sin(e), z: Math.sin(a) * Math.cos(e) });
      }
  }
  add(ring: Ring, y0: number, y1: number, holes: readonly Ring[] = []) {
    const [a, b, c, d] = bbox(ring);
    for (let z = Math.floor(b); z <= d; z++)
      for (let x = Math.floor(a); x <= c; x++) {
        if (!inside(ring, x + 0.5, z + 0.5) || holes.some((h) => inside(h, x + 0.5, z + 0.5))) continue;
        const k = this.key(x, z);
        if (k < 0) continue;
        this.top[k] = Math.max(this.top[k], y1);
        this.bot[k] = Math.min(this.bot[k], y0);
      }
  }
  /** Tree crowns only darken the ground under them. */
  crown(x: number, z: number, r: number) {
    for (let j = Math.floor(z - r); j <= z + r; j++)
      for (let i = Math.floor(x - r); i <= x + r; i++) {
        const d = Math.hypot(i + 0.5 - x, j + 0.5 - z) / r,
          k = this.key(i, j);
        if (d < 1 && k >= 0) this.shade[k] = Math.max(this.shade[k], 90 * (1 - d * d));
      }
  }
  private key(x: number, z: number) {
    const i = Math.floor(x) - WORLD.minX,
      j = Math.floor(z) - WORLD.minZ;
    return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i;
  }
  /** 0..1 cosine-weighted sky visibility. */
  visibility(p: P3, n: P3, ground = false): number {
    const down = n[1] < -0.5;
    let sum = 0,
      tot = 0;
    const ox = p[0] + n[0] * 1.3,
      oy = p[1] + (down ? -0.2 : 0.3),
      oz = p[2] + n[2] * 1.3;
    for (const d of this.dirs) {
      const w = down ? (d.y < 0.3 ? 1 : 0) : d.x * n[0] + d.y * n[1] + d.z * n[2];
      if (w <= 0.05) continue;
      tot += w;
      let free = 1;
      for (const s of [1.2, 3, 6, 11, 20, 36]) {
        const x = ox + d.x * s,
          y = oy + (down ? 0 : d.y * s),
          z = oz + d.z * s,
          k = this.key(x, z);
        if (k < 0) break;
        if ((this.top[k] > y && this.bot[k] < y) || this.terrain.at(x, z) > y + 0.3) {
          free = s < 20 ? 0 : 0.4;
          break;
        }
      }
      sum += w * free;
    }
    let v = tot ? sum / tot : 1;
    if (ground) {
      const k = this.key(p[0], p[2]);
      if (k >= 0) v *= 1 - this.shade[k] / 255;
    }
    return clamp(down ? 0.25 + 0.5 * v : 0.12 + 0.88 * v, 0, 1);
  }
}
