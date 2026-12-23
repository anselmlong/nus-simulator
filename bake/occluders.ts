import { WORLD } from '../shared/format.ts';
import { bbox, clamp, inside, type P3, type Ring } from './geom.ts';
import type { Terrain } from './terrain.ts';

/**
 * Coarse solids (1 m cells, up to three vertical spans each) used to bake sky visibility. Storing multiple spans per
 * column keeps open air under raised slabs, pilotis and canopies distinct from floor slabs below.
 */
const N = WORLD.size;
const SLOTS = 3;
const STRIDE = SLOTS * 2;
const Q = 20; // 0.05 m vertical step in uint16-range int16 (1..32767 -> -99.95..+1538.35 m; 0 = empty)
const BIAS = 100;
const MERGE_GAP = 7; // 0.35 m: touching slabs fuse into one span

const encY = (y: number) => clamp(Math.round((y + BIAS) * Q), 1, 32766);

export class Occluders {
  private spans = new Int16Array(N * N * STRIDE);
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
    if (y1 <= y0 || ring.length < 3) return;
    const b0 = encY(y0),
      t0 = Math.max(b0 + 1, encY(y1));
    const [a, b, c, d] = bbox(ring);
    for (let z = Math.floor(b); z <= d; z++)
      for (let x = Math.floor(a); x <= c; x++) {
        if (!inside(ring, x + 0.5, z + 0.5) || holes.some((h) => inside(h, x + 0.5, z + 0.5))) continue;
        const k = this.key(x, z);
        if (k >= 0) this.insertSpan(k * STRIDE, b0, t0);
      }
  }
  private insertSpan(o: number, b: number, t: number) {
    const S = this.spans;
    let cnt = 0;
    const bs = [0, 0, 0, 0],
      ts = [0, 0, 0, 0];
    for (let m = 0; m < SLOTS; m++) {
      const sb = S[o + m * 2];
      if (!sb) break;
      const st = S[o + m * 2 + 1];
      if (t + MERGE_GAP >= sb && b - MERGE_GAP <= st) {
        if (sb < b) b = sb;
        if (st > t) t = st;
      } else {
        bs[cnt] = sb;
        ts[cnt] = st;
        cnt++;
      }
    }
    bs[cnt] = b;
    ts[cnt] = t;
    cnt++;
    // Sort by bottom ascending (at most 4 items)
    for (let i = 1; i < cnt; i++) {
      const cb = bs[i],
        ct = ts[i];
      let j = i - 1;
      while (j >= 0 && bs[j] > cb) {
        bs[j + 1] = bs[j];
        ts[j + 1] = ts[j];
        j--;
      }
      bs[j + 1] = cb;
      ts[j + 1] = ct;
    }
    // If more than SLOTS disjoint spans, merge the pair with the smallest air gap
    if (cnt > SLOTS) {
      let best = 0,
        gap = bs[1] - ts[0];
      for (let i = 1; i < cnt - 1; i++) {
        const g = bs[i + 1] - ts[i];
        if (g < gap) {
          gap = g;
          best = i;
        }
      }
      ts[best] = Math.max(ts[best], ts[best + 1]);
      for (let i = best + 1; i < cnt - 1; i++) {
        bs[i] = bs[i + 1];
        ts[i] = ts[i + 1];
      }
      cnt--;
    }
    for (let m = 0; m < SLOTS; m++) {
      S[o + m * 2] = m < cnt ? bs[m] : 0;
      S[o + m * 2 + 1] = m < cnt ? ts[m] : 0;
    }
  }
  private hit(k: number, y: number): boolean {
    const o = k * STRIDE,
      S = this.spans;
    const yq = Math.round((y + BIAS) * Q);
    for (let m = 0; m < SLOTS; m++) {
      const sb = S[o + m * 2];
      if (!sb) return false;
      if (yq > sb && yq < S[o + m * 2 + 1]) return true;
    }
    return false;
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
    const ox = p[0] + (ground || down ? 0 : n[0] * 0.5),
      oy = p[1] + (down ? -0.35 : ground ? 0.35 : n[1] * 0.3 + 0.12),
      oz = p[2] + (ground || down ? 0 : n[2] * 0.5);
    const k0 = this.key(ox, oz);
    const inSelf = !ground && !down && k0 >= 0 && this.hit(k0, oy);
    const steps = ground || down ? [0.9, 2.2, 5, 10, 19, 34] : [0.6, 1.4, 3, 6, 12, 22, 36];
    for (const d of this.dirs) {
      const w = down ? (d.y < 0.3 ? 1 : 0) : d.x * n[0] + d.y * n[1] + d.z * n[2];
      if (w <= 0.05) continue;
      tot += w;
      let free = 1,
        exited = !inSelf;
      for (const s of steps) {
        const x = ox + d.x * s,
          y = oy + (down ? d.y * s * 0.25 : d.y * s),
          z = oz + d.z * s,
          k = this.key(x, z);
        if (k < 0) break;
        const solid = this.hit(k, y) || this.terrain.at(x, z) > y + 0.3;
        if (!exited) {
          if (!solid) exited = true;
          else if (s >= 1.2) {
            free = 0.15;
            break;
          }
          continue;
        }
        if (solid) {
          free = s < 16 ? 0 : s < 26 ? 0.35 : 0.65;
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
    return clamp(down ? 0.25 + 0.55 * v : 0.14 + 0.86 * v, 0, 1);
  }
}
