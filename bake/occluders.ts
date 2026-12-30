import { GROUND_CELL, WORLD } from '../shared/format.ts';
import { bbox, clamp, inside, type P3, type Ring } from './geom.ts';
import type { Terrain } from './terrain.ts';

/**
 * Coarse solids (1 m cells, up to three vertical spans each) used to bake sky visibility. Storing multiple spans per
 * column keeps open air under raised slabs, pilotis and canopies distinct from floor slabs below.
 */
const N = WORLD.size;
const GN = WORLD.size / GROUND_CELL + 1;
const SLOTS = 3;
const STRIDE = SLOTS * 2;
const Q = 20; // 0.05 m vertical step in uint16-range int16 (1..32767 -> -99.95..+1538.35 m; 0 = empty)
const BIAS = 100;
const MERGE_GAP = 7; // 0.35 m: touching slabs fuse into one span

const encY = (y: number) => clamp(Math.round((y + BIAS) * Q), 1, 32766);

const DIR_COUNT = 12;
const DIR_X = new Float32Array(DIR_COUNT);
const DIR_Y = new Float32Array(DIR_COUNT);
const DIR_Z = new Float32Array(DIR_COUNT);
{
  let k = 0;
  for (const [el, n] of [
    [18, 6],
    [48, 4],
    [74, 2],
  ] as const)
    for (let i = 0; i < n; i++) {
      const a = ((i + (el === 48 ? 0.5 : 0)) / n) * 2 * Math.PI,
        e = (el * Math.PI) / 180;
      DIR_X[k] = Math.cos(a) * Math.cos(e);
      DIR_Y[k] = Math.sin(e);
      DIR_Z[k] = Math.sin(a) * Math.cos(e);
      k++;
    }
}
const GROUND_STEPS = [0.9, 2.2, 5, 10, 19, 34];
const SOLID_STEPS = [0.6, 1.4, 3, 6, 12, 22, 36];

export class Occluders {
  readonly spans: Int16Array;
  readonly shade: Uint8Array;
  /** The highest floor or ceiling over each cell. They cast no shade in the bake, but they do keep the rain off. */
  readonly lids: Int16Array;
  private terrainH: Float32Array;
  constructor(terrain: Terrain, shared?: { spans: SharedArrayBuffer; shade: SharedArrayBuffer; lids: SharedArrayBuffer }) {
    this.terrainH = terrain.h;
    this.spans = new Int16Array(shared ? shared.spans : new SharedArrayBuffer(N * N * STRIDE * 2));
    this.shade = new Uint8Array(shared ? shared.shade : new SharedArrayBuffer(N * N));
    this.lids = new Int16Array(shared ? shared.lids : new SharedArrayBuffer(N * N * 2));
  }
  lid(ring: Ring, y: number, holes: readonly Ring[] = []) {
    const [a, b, c, d] = bbox(ring),
      h = encY(y);
    for (let z = Math.max(WORLD.minZ, Math.floor(b)); z <= Math.min(WORLD.minZ + N - 1, Math.floor(d)); z++)
      for (let x = Math.max(WORLD.minX, Math.floor(a)); x <= Math.min(WORLD.minX + N - 1, Math.floor(c)); x++) {
        const o = (z - WORLD.minZ) * N + (x - WORLD.minX);
        if (this.lids[o] < h && inside(ring, x + 0.5, z + 0.5) && !holes.some((q) => inside(q, x + 0.5, z + 0.5))) this.lids[o] = h;
      }
  }
  add(ring: Ring, y0: number, y1: number, holes: readonly Ring[] = []) {
    if (y1 <= y0 || ring.length < 3) return;
    const b0 = encY(y0),
      t0 = Math.max(b0 + 1, encY(y1));
    const [a, b, c, d] = bbox(ring);
    const z0 = Math.max(WORLD.minZ, Math.floor(b)),
      z1 = Math.min(WORLD.minZ + N - 1, Math.floor(d));
    const x0 = Math.max(WORLD.minX, Math.floor(a)),
      x1 = Math.min(WORLD.minX + N - 1, Math.floor(c));
    const hasHoles = holes.length > 0;
    for (let z = z0; z <= z1; z++) {
      const row = (z - WORLD.minZ) * N;
      for (let x = x0; x <= x1; x++) {
        if (!inside(ring, x + 0.5, z + 0.5)) continue;
        if (hasHoles && holes.some((h) => inside(h, x + 0.5, z + 0.5))) continue;
        this.insertSpan((row + (x - WORLD.minX)) * STRIDE, b0, t0);
      }
    }
  }
  /** Whether something solid stands at or above this point: rain never lands here. */
  covered(x: number, y: number, z: number): boolean {
    const ix = Math.floor(x) - WORLD.minX,
      iz = Math.floor(z) - WORLD.minZ;
    if (ix < 0 || iz < 0 || ix >= N || iz >= N) return false;
    if (this.lids[iz * N + ix] >= encY(y)) return true;
    const o = (iz * N + ix) * STRIDE,
      h = encY(y + 0.6);
    for (let m = 0; m < STRIDE; m += 2) if (this.spans[o + m] && this.spans[o + m + 1] > h) return true;
    return false;
  }
  /** Take away what stands between two heights inside a ring. */
  remove(ring: Ring, y0: number, y1: number) {
    const [a, b, c, d] = bbox(ring),
      lo = encY(y0),
      hi = encY(y1),
      S = this.spans;
    for (let z = Math.max(WORLD.minZ, Math.floor(b)); z <= Math.min(WORLD.minZ + N - 1, Math.floor(d)); z++)
      for (let x = Math.max(WORLD.minX, Math.floor(a)); x <= Math.min(WORLD.minX + N - 1, Math.floor(c)); x++) {
        if (!inside(ring, x + 0.5, z + 0.5)) continue;
        const o = ((z - WORLD.minZ) * N + (x - WORLD.minX)) * STRIDE,
          left: number[] = [];
        for (let m = 0; m < SLOTS && S[o + m * 2]; m++) {
          const [sb, st] = [S[o + m * 2], S[o + m * 2 + 1]];
          if (Math.min(st, lo) > sb) left.push(sb, Math.min(st, lo));
          if (st > Math.max(sb, hi)) left.push(Math.max(sb, hi), st);
        }
        for (let m = 0; m < STRIDE; m++) S[o + m] = left[m] ?? 0;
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
  /** Clears everything between two heights inside a ring: a passage through a building. */
  open(ring: Ring, y0: number, y1: number) {
    const [a, b, c, d] = bbox(ring),
      [lo, hi] = [encY(y0), encY(y1)],
      S = this.spans;
    for (let z = Math.max(WORLD.minZ, Math.floor(b)); z <= Math.min(WORLD.minZ + N - 1, Math.floor(d)); z++)
      for (let x = Math.max(WORLD.minX, Math.floor(a)); x <= Math.min(WORLD.minX + N - 1, Math.floor(c)); x++) {
        if (!inside(ring, x + 0.5, z + 0.5)) continue;
        const o = ((z - WORLD.minZ) * N + x - WORLD.minX) * STRIDE,
          left: [number, number][] = [];
        for (let m = 0; m < STRIDE; m += 2) {
          const [s, e] = [S[o + m], S[o + m + 1]];
          if (!s) break;
          if (s < lo) left.push([s, Math.min(e, lo)]);
          if (e > hi) left.push([Math.max(s, hi), e]);
        }
        S.fill(0, o, o + STRIDE);
        for (const [s, e] of left) this.insertSpan(o, s, e);
      }
  }
  solid(x: number, z: number, y: number): boolean {
    const o = ((Math.floor(z) - WORLD.minZ) * N + Math.floor(x) - WORLD.minX) * STRIDE,
      q = encY(y);
    for (let m = 0; m < STRIDE; m += 2) if (this.spans[o + m] && this.spans[o + m] <= q && this.spans[o + m + 1] > q) return true;
    return false;
  }
  /** Whether something solid starts between two heights above this point, such as a roof. */
  above(x: number, z: number, y0: number, y1: number): boolean {
    const o = ((Math.floor(z) - WORLD.minZ) * N + Math.floor(x) - WORLD.minX) * STRIDE;
    for (let m = 0; m < STRIDE; m += 2) if (this.spans[o + m] >= encY(y0) && this.spans[o + m] <= encY(y1)) return true;
    return false;
  }
  /** Tree crowns only darken the ground under them. */
  crown(x: number, z: number, r: number) {
    const j0 = Math.max(WORLD.minZ, Math.floor(z - r)),
      j1 = Math.min(WORLD.minZ + N - 1, Math.floor(z + r));
    const i0 = Math.max(WORLD.minX, Math.floor(x - r)),
      i1 = Math.min(WORLD.minX + N - 1, Math.floor(x + r));
    const invR2 = 1 / (r * r);
    const shade = this.shade;
    for (let j = j0; j <= j1; j++) {
      const dz = j + 0.5 - z,
        dz2 = dz * dz,
        row = (j - WORLD.minZ) * N;
      for (let i = i0; i <= i1; i++) {
        const dx = i + 0.5 - x;
        const d2 = (dx * dx + dz2) * invR2;
        if (d2 < 1) {
          const v = 90 * (1 - d2),
            k = row + (i - WORLD.minX);
          if (v > shade[k]) shade[k] = v;
        }
      }
    }
  }
  /** 0..1 cosine-weighted sky visibility. Hot loop: flat direction arrays and inlined grid/span lookups. */
  visibility(p: P3, n: P3, ground = false): number {
    const nx = n[0],
      ny = n[1],
      nz = n[2];
    const down = ny < -0.5;
    const ox = p[0] + (ground || down ? 0 : nx * 0.5),
      oy = p[1] + (down ? -0.35 : ground ? 0.35 : ny * 0.3 + 0.12),
      oz = p[2] + (ground || down ? 0 : nz * 0.5);
    const S = this.spans;
    const H = this.terrainH;
    const minX = WORLD.minX,
      minZ = WORLD.minZ;
    const invCell = 1 / GROUND_CELL;
    const gMax = GN - 1.001;

    let inSelf = false;
    if (!ground && !down) {
      const ix = Math.floor(ox) - minX,
        iz = Math.floor(oz) - minZ;
      if (ix >= 0 && iz >= 0 && ix < N && iz < N) {
        const o = (iz * N + ix) * STRIDE;
        const yq = Math.round((oy + BIAS) * Q);
        const b0 = S[o];
        if (b0) {
          if (yq > b0 && yq < S[o + 1]) inSelf = true;
          else {
            const b1 = S[o + 2];
            if (b1 && yq > b1 && yq < S[o + 3]) inSelf = true;
            else {
              const b2 = S[o + 4];
              if (b2 && yq > b2 && yq < S[o + 5]) inSelf = true;
            }
          }
        }
      }
    }

    const steps = ground || down ? GROUND_STEPS : SOLID_STEPS;
    const nSteps = steps.length;
    let sum = 0,
      tot = 0;

    for (let di = 0; di < DIR_COUNT; di++) {
      const dx = DIR_X[di],
        dy = DIR_Y[di],
        dz = DIR_Z[di];
      const w = down ? (dy < 0.3 ? 1 : 0) : dx * nx + dy * ny + dz * nz;
      if (w <= 0.05) continue;
      tot += w;
      let free = 1,
        exited = !inSelf;
      const dyStep = down ? dy * 0.25 : dy;
      for (let si = 0; si < nSteps; si++) {
        const s = steps[si];
        const x = ox + dx * s,
          y = oy + dyStep * s,
          z = oz + dz * s;
        const ix = Math.floor(x) - minX,
          iz = Math.floor(z) - minZ;
        if (ix < 0 || iz < 0 || ix >= N || iz >= N) break;

        let solid = false;
        const o = (iz * N + ix) * STRIDE;
        const b0 = S[o];
        if (b0) {
          const yq = (y + BIAS) * Q;
          if (yq > b0 && yq < S[o + 1]) solid = true;
          else {
            const b1 = S[o + 2];
            if (b1 && yq > b1 && yq < S[o + 3]) solid = true;
            else {
              const b2 = S[o + 4];
              if (b2 && yq > b2 && yq < S[o + 5]) solid = true;
            }
          }
        }
        if (!solid) {
          let gu = (x - minX) * invCell,
            gv = (z - minZ) * invCell;
          if (gu < 0) gu = 0;
          else if (gu > gMax) gu = gMax;
          if (gv < 0) gv = 0;
          else if (gv > gMax) gv = gMax;
          const gi = gu | 0,
            gj = gv | 0,
            gs = gu - gi,
            gt = gv - gj,
            gk = gj * GN + gi;
          const th =
            gs + gt <= 1
              ? H[gk] + (H[gk + 1] - H[gk]) * gs + (H[gk + GN] - H[gk]) * gt
              : H[gk + GN + 1] + (H[gk + GN] - H[gk + GN + 1]) * (1 - gs) + (H[gk + 1] - H[gk + GN + 1]) * (1 - gt);
          if (th > y + 0.3) solid = true;
        }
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
      const ix = Math.floor(p[0]) - minX,
        iz = Math.floor(p[2]) - minZ;
      if (ix >= 0 && iz >= 0 && ix < N && iz < N) v *= 1 - this.shade[iz * N + ix] / 255;
    }
    return clamp(down ? 0.25 + 0.55 * v : 0.14 + 0.86 * v, 0, 1);
  }
}
