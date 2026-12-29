import { GROUND_CELL, LEAF, RAISE_CELL, tileOrigin, WORLD } from '../shared/format.ts';
import type { LoadedLeaf } from './tiles.ts';

interface Leaves {
  leaves: Map<string, LoadedLeaf>;
}

export interface CoarseGround {
  size: number;
  /** Heights in decimetres (0.1 m), row-major over WORLD. */
  heights: Int16Array;
}

interface FloorEntry {
  y: number;
  o: number;
  n: number;
  box: [number, number, number, number];
}

interface LeafIndex {
  walls: Map<number, number[]>;
  floors: FloorEntry[];
}

export interface MoveResult {
  x: number;
  z: number;
  y: number;
  blocked: boolean;
  unloaded: boolean;
}

const CELL = 8;
const MAX_SUBSTEP = 0.14;
const cellKey = (a: number, b: number) => (a + 2048) * 4096 + (b + 2048);

/** Even-odd point-in-polygon that normalises every edge by z so double-walked hole seams cancel bit-for-bit. */
function inFloor(F: Float32Array, o: number, n: number, x: number, z: number): boolean {
  let c = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    let xi = F[o + i * 2],
      zi = F[o + i * 2 + 1],
      xj = F[o + j * 2],
      zj = F[o + j * 2 + 1];
    if (zi === zj) continue;
    if (zi > zj) {
      const tx = xi;
      xi = xj;
      xj = tx;
      const tz = zi;
      zi = zj;
      zj = tz;
    }
    if (z >= zi && z < zj && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/** True when open segment a->b crosses segment c->d. */
function segCross(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number,
): boolean {
  const rx = bx - ax,
    rz = bz - az,
    sx = dx - cx,
    sz = dz - cz,
    denom = rx * sz - rz * sx;
  if (Math.abs(denom) < 1e-9) return false;
  const qx = cx - ax,
    qz = cz - az,
    t = (qx * sz - qz * sx) / denom,
    u = (qx * rz - qz * rx) / denom;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

/** Ray-segment hit distance along unit dir (dx, dz), or Infinity if no hit. */
function raySeg(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const sx = bx - ax,
    sz = bz - az,
    denom = dx * sz - dz * sx;
  if (Math.abs(denom) < 1e-9) return Infinity;
  const qx = ax - ox,
    qz = az - oz,
    t = (qx * sz - qz * sx) / denom,
    u = (qx * dz - qz * dx) / denom;
  return t >= 0 && u >= 0 && u <= 1 ? t : Infinity;
}

const DIRS_8: readonly [number, number][] = Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI) / 4;
  return [Math.cos(a), Math.sin(a)];
});

/** People-scale queries on the baked collision of the loaded leaf tiles. */
export class Walk {
  static readonly STEP = 0.6;
  static readonly RADIUS = 0.35;
  static readonly TALL = 1.75;
  private tiles: Leaves;
  private coarse?: CoarseGround;
  private grids = new WeakMap<LoadedLeaf, LeafIndex>();
  constructor(t: Leaves, coarse?: CoarseGround) {
    this.tiles = t;
    this.coarse = coarse;
  }
  setTiles(t: Leaves) {
    this.tiles = t;
  }
  loaded(x: number, z: number): boolean {
    return !!this.leaf(x, z);
  }
  private leaf(x: number, z: number) {
    return this.tiles.leaves.get(`0-${Math.floor((x - WORLD.minX) / LEAF)}-${Math.floor((z - WORLD.minZ) / LEAF)}`);
  }
  private index(l: LoadedLeaf): LeafIndex {
    let g = this.grids.get(l);
    if (g) return g;
    g = { walls: new Map(), floors: [] };
    const W = l.collision.walls,
      F = l.collision.floors;
    for (let i = 0; i < W.length; i += 6)
      for (
        let a = Math.floor((Math.min(W[i], W[i + 2]) - 0.5) / CELL);
        a <= Math.floor((Math.max(W[i], W[i + 2]) + 0.5) / CELL);
        a++
      )
        for (
          let b = Math.floor((Math.min(W[i + 1], W[i + 3]) - 0.5) / CELL);
          b <= Math.floor((Math.max(W[i + 1], W[i + 3]) + 0.5) / CELL);
          b++
        ) {
          const k = cellKey(a, b),
            q = g.walls.get(k);
          if (q) q.push(i);
          else g.walls.set(k, [i]);
        }
    for (let o = 0; o < F.length; ) {
      const n = F[o],
        box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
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
  /** Coarse ground fallback from manifest (for shadow cascades and fly mode over unloaded tiles). */
  coarseGround(x: number, z: number): number | null {
    if (!this.coarse) return null;
    const { size: n, heights: h } = this.coarse,
      u = Math.max(0, Math.min(n - 1.001, ((x - WORLD.minX) / WORLD.size) * (n - 1))),
      v = Math.max(0, Math.min(n - 1.001, ((z - WORLD.minZ) / WORLD.size) * (n - 1))),
      i = Math.floor(u),
      j = Math.floor(v),
      s = u - i,
      t = v - j,
      k = j * n + i;
    const y0 = h[k] * (1 - s) + h[k + 1] * s,
      y1 = h[k + n] * (1 - s) + h[k + n + 1] * s;
    return (y0 * (1 - t) + y1 * t) * 0.1;
  }
  ground(x: number, z: number): number | null {
    const l = this.leaf(x, z);
    if (!l) return null;
    const [ox, oz] = tileOrigin(0, l.ix, l.iz),
      n = LEAF / GROUND_CELL + 1,
      u = (x - ox) / GROUND_CELL,
      v = (z - oz) / GROUND_CELL,
      i = Math.max(0, Math.min(n - 2, Math.floor(u))),
      j = Math.max(0, Math.min(n - 2, Math.floor(v))),
      s = Math.max(0, Math.min(1, u - i)),
      t = Math.max(0, Math.min(1, v - j)),
      h = l.collision.heights,
      k = j * n + i;
    const y = s + t <= 1
      ? h[k] + (h[k + 1] - h[k]) * s + (h[k + n] - h[k]) * t
      : h[k + n + 1] + (h[k + n] - h[k + n + 1]) * (1 - s) + (h[k + 1] - h[k + n + 1]) * (1 - t);
    if (!l.collision.raise) return y;
    const m = LEAF / RAISE_CELL,
      at = (d: number) => Math.max(0, Math.min(m - 1, Math.floor(d / RAISE_CELL)));
    return y + l.collision.raise[at(z - oz) * m + at(x - ox)] / 100;
  }
  /** What feet at height y stand on here: a floor above the terrain, road or paving, or grass. */
  surface(x: number, z: number, y: number): 'deck' | 'road' | 'grass' {
    const l = this.leaf(x, z),
      g = this.ground(x, z);
    if (!l || g === null) return 'road';
    if (y > g + 0.25) return 'deck';
    const [ox, oz] = tileOrigin(0, l.ix, l.iz);
    return l.hard?.[Math.floor(z - oz) * LEAF + Math.floor(x - ox)] === 0 ? 'grass' : 'road';
  }
  /** Exact leaf ground when loaded, otherwise coarse manifest height. */
  approxGround(x: number, z: number): number | null {
    return this.ground(x, z) ?? this.coarseGround(x, z);
  }
  /** Highest surface a person with feet at y can stand on (within step height). */
  floor(x: number, z: number, y: number): number | null {
    return this.surfaceBelow(x, z, y + Walk.STEP);
  }
  /** Highest walkable surface (ground or deck/roof) at or below maxY. */
  surfaceBelow(x: number, z: number, maxY: number): number | null {
    let best = this.ground(x, z);
    if (best === null) return null;
    const l = this.leaf(x, z)!,
      F = l.collision.floors;
    for (const f of this.index(l).floors) {
      if (f.y > maxY || f.y <= best || x < f.box[0] || x > f.box[2] || z < f.box[1] || z > f.box[3]) continue;
      if (inFloor(F, f.o, f.n, x, z)) best = f.y;
    }
    return best;
  }
  /** Lowest overhead slab (canopy/ceiling/deck) between minY and maxY at (x, z). */
  ceiling(x: number, z: number, minY: number, maxY: number): number | null {
    const l = this.leaf(x, z);
    if (!l) return null;
    const F = l.collision.floors;
    let best: number | null = null;
    for (const f of this.index(l).floors) {
      if (f.y < minY || f.y > maxY || x < f.box[0] || x > f.box[2] || z < f.box[1] || z > f.box[3]) continue;
      if (inFloor(F, f.o, f.n, x, z) && (best === null || f.y < best)) best = f.y;
    }
    return best;
  }
  /**
   * Clip a third-person camera ray from pivot (ox, oy, oz) to desired camera (tx, ty, tz)
   * against loaded wall segments, overhead/underfoot floor slabs, and terrain height.
   */
  clipCamera(
    ox: number,
    oy: number,
    oz: number,
    tx: number,
    ty: number,
    tz: number,
    pad = 0.34,
  ): { x: number; y: number; z: number; dist: number; clipped: boolean } {
    const dx = tx - ox,
      dy = ty - oy,
      dz = tz - oz,
      dist = Math.hypot(dx, dy, dz);
    if (dist < 1e-4) return { x: tx, y: ty, z: tz, dist: 0, clipped: false };

    let bestT = 1,
      clipped = false;

    // Collect unique leaves touched by the ray bounding box.
    const minX = Math.min(ox, tx) - pad,
      maxX = Math.max(ox, tx) + pad,
      minZ = Math.min(oz, tz) - pad,
      maxZ = Math.max(oz, tz) + pad,
      minY = Math.min(oy, ty) - 0.28,
      maxY = Math.max(oy, ty) + 0.28;
    const leaves = new Set<LoadedLeaf>();
    for (const [px, pz] of [
      [minX, minZ],
      [maxX, minZ],
      [minX, maxZ],
      [maxX, maxZ],
    ]) {
      const l = this.leaf(px, pz);
      if (l) leaves.add(l);
    }

    // 1. Wall segments along the ray.
    const horiz = Math.hypot(dx, dz);
    if (horiz > 1e-4) {
      const rdx = dx / horiz,
        rdz = dz / horiz,
        a0 = Math.floor(minX / CELL),
        a1 = Math.floor(maxX / CELL),
        b0 = Math.floor(minZ / CELL),
        b1 = Math.floor(maxZ / CELL);
      for (const l of leaves) {
        const idx = this.index(l),
          W = l.collision.walls,
          seen = new Set<number>();
        for (let a = a0; a <= a1; a++) {
          for (let b = b0; b <= b1; b++) {
            const list = idx.walls.get(cellKey(a, b));
            if (!list) continue;
            for (const i of list) {
              if (seen.has(i)) continue;
              seen.add(i);
              const yBot = W[i + 4],
                yTop = W[i + 5];
              if (maxY < yBot || minY > yTop) continue;
              const dHit = raySeg(ox, oz, rdx, rdz, W[i], W[i + 1], W[i + 2], W[i + 3]);
              const t = dHit / horiz;
              if (t <= 0 || t >= bestT) continue;
              const hitY = oy + dy * t;
              if (hitY < yBot - 0.24 || hitY > yTop + 0.24) continue;
              const wx = W[i + 2] - W[i],
                wz = W[i + 3] - W[i + 1],
                wl = Math.hypot(wx, wz) || 1,
                cosA = Math.abs((dx / dist) * (-wz / wl) + (dz / dist) * (wx / wl)),
                pull = Math.min(pad * 2.1, pad / Math.max(0.35, cosA)),
                tSafe = Math.max(0.05, t - pull / dist);
              if (tSafe < bestT) {
                bestT = tSafe;
                clipped = true;
              }
            }
          }
        }
      }
    }

    // 2. Floor / canopy / roof slabs intersecting the ray vertically.
    if (Math.abs(dy) > 1e-4) {
      for (const l of leaves) {
        const idx = this.index(l),
          F = l.collision.floors;
        for (const f of idx.floors) {
          if (f.box[2] < minX || f.box[0] > maxX || f.box[3] < minZ || f.box[1] > maxZ) continue;
          let planeY: number;
          if (dy > 0) {
            if (oy >= f.y - 0.05) continue;
            planeY = f.y - 0.28;
          } else {
            if (oy <= f.y + 0.05) continue;
            planeY = f.y + 0.3;
          }
          const t = (planeY - oy) / dy;
          if (t <= 0 || t >= bestT) continue;
          const hx = ox + dx * t,
            hz = oz + dz * t;
          if (hx >= f.box[0] && hx <= f.box[2] && hz >= f.box[1] && hz <= f.box[3] && inFloor(F, f.o, f.n, hx, hz)) {
            bestT = Math.max(0.05, t);
            clipped = true;
          }
        }
      }
    }

    // 3. Terrain height along the ray (prevents dipping into slopes/hills).
    for (let k = 1; k <= 4; k++) {
      const s = (bestT * k) / 4,
        px = ox + dx * s,
        py = oy + dy * s,
        pz = oz + dz * s,
        g = this.approxGround(px, pz);
      if (g !== null && py < g + 0.3) {
        if (dy < -0.05 && oy > g + 0.3) {
          const tSafe = Math.max(0.08, s * ((oy - (g + 0.3)) / Math.max(0.05, oy - py)));
          if (tSafe < bestT) {
            bestT = tSafe;
            clipped = true;
          }
        }
      }
    }

    let cx = ox + dx * bestT,
      cy = oy + dy * bestT,
      cz = oz + dz * bestT;

    // 4. Keep camera clear of parallel nearby walls and above ground.
    const camPad = 0.34;
    const cl = this.leaf(cx, cz);
    if (cl) {
      const W = cl.collision.walls,
        near = this.index(cl).walls.get(cellKey(Math.floor(cx / CELL), Math.floor(cz / CELL)));
      if (near) {
        for (const i of near) {
          if (cy < W[i + 4] - 0.22 || cy > W[i + 5] + 0.22) continue;
          const wx = W[i + 2] - W[i],
            wz = W[i + 3] - W[i + 1],
            u = Math.max(0, Math.min(1, ((cx - W[i]) * wx + (cz - W[i + 1]) * wz) / (wx * wx + wz * wz || 1))),
            ex = cx - W[i] - wx * u,
            ez = cz - W[i + 1] - wz * u,
            d = Math.hypot(ex, ez);
          if (d < camPad && d > 1e-6) {
            cx += (ex / d) * (camPad - d);
            cz += (ez / d) * (camPad - d);
            clipped = true;
          }
        }
      }
    }

    const gEnd = this.approxGround(cx, cz);
    if (gEnd !== null && cy < gEnd + 0.3) {
      cy = gEnd + 0.3;
      clipped = true;
    }

    return { x: cx, y: cy, z: cz, dist: Math.hypot(cx - ox, cy - oy, cz - oz), clipped };
  }
  /** Collect nearby wall indices for one or two points inside leaf l. */
  private nearWalls(l: LoadedLeaf, x0: number, z0: number, x1 = x0, z1 = z0): number[] {
    const idx = this.index(l).walls,
      k0 = cellKey(Math.floor(x0 / CELL), Math.floor(z0 / CELL)),
      k1 = cellKey(Math.floor(x1 / CELL), Math.floor(z1 / CELL));
    const a = idx.get(k0);
    if (k0 === k1) return a ?? [];
    const b = idx.get(k1);
    if (!a) return b ?? [];
    if (!b) return a;
    const out = a.slice();
    for (const i of b) if (!out.includes(i)) out.push(i);
    return out;
  }
  /** First active wall crossed by a->b, returning its wall array offset or -1. */
  private crossedWall(
    l: LoadedLeaf,
    ax: number,
    az: number,
    bx: number,
    bz: number,
    y: number,
  ): number {
    const W = l.collision.walls,
      near = this.nearWalls(l, ax, az, bx, bz);
    for (const i of near) {
      if (W[i + 5] <= y + Walk.STEP || W[i + 4] >= y + Walk.TALL) continue;
      if (segCross(ax, az, bx, bz, W[i], W[i + 1], W[i + 2], W[i + 3])) return i;
    }
    return -1;
  }
  /** Slide a body out of any wall it overlaps. */
  resolve(x: number, z: number, y: number): [number, number] {
    for (let pass = 0; pass < 6; pass++) {
      const l = this.leaf(x, z);
      if (!l) break;
      const W = l.collision.walls,
        near = this.index(l).walls.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL)));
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
  /**
   * Substepped walk motion: prevents tunneling through walls at sprint speed or lag spikes,
   * slides cleanly along walls and corners, and refuses to step into unloaded tiles.
   */
  move(x0: number, z0: number, x1: number, z1: number, y: number): MoveResult {
    if (!this.leaf(x0, z0)) return { x: x0, z: z0, y, blocked: false, unloaded: true };
    const total = Math.hypot(x1 - x0, z1 - z0);
    if (total < 1e-6) {
      const [rx, rz] = this.resolve(x0, z0, y);
      return { x: rx, z: rz, y, blocked: false, unloaded: false };
    }
    const steps = Math.max(1, Math.ceil(total / MAX_SUBSTEP)),
      sx = (x1 - x0) / steps,
      sz = (z1 - z0) / steps;
    let cx = x0,
      cz = z0,
      cy = y,
      blocked = false;
    for (let k = 0; k < steps; k++) {
      let nx = cx + sx,
        nz = cz + sz;
      const nl = this.leaf(nx, nz);
      if (!nl) return { x: cx, z: cz, y: cy, blocked: true, unloaded: true };
      const hit = this.crossedWall(nl, cx, cz, nx, nz, cy);
      if (hit >= 0) {
        blocked = true;
        // Slide along the struck wall's tangent instead of sticking.
        const W = nl.collision.walls,
          tx = W[hit + 2] - W[hit],
          tz = W[hit + 3] - W[hit + 1],
          tl = Math.hypot(tx, tz) || 1,
          ux = tx / tl,
          uz = tz / tl,
          proj = sx * ux + sz * uz;
        nx = cx + ux * proj;
        nz = cz + uz * proj;
        const sl = this.leaf(nx, nz);
        if (!sl || this.crossedWall(sl, cx, cz, nx, nz, cy) >= 0) {
          nx = cx;
          nz = cz;
        }
      }
      const [rx, rz] = this.resolve(nx, nz, cy);
      const rl = this.leaf(rx, rz);
      if (!rl) return { x: cx, z: cz, y: cy, blocked: true, unloaded: true };
      // Guard against corner squeezes pushing through an adjacent wall.
      if (this.crossedWall(rl, cx, cz, rx, rz, cy) >= 0) {
        blocked = true;
        continue;
      }
      if (Math.hypot(rx - nx, rz - nz) > 1e-3) blocked = true;
      cx = rx;
      cz = rz;
      const nf = this.floor(cx, cz, cy);
      if (nf !== null && nf > cy && nf <= cy + Walk.STEP) cy = nf;
    }
    return { x: cx, z: cz, y: cy, blocked, unloaded: false };
  }
  /** How far the kerb or verge stands above the road here, metres (0 on the carriageway). */
  verge(x: number, z: number): number {
    const l = this.leaf(x, z);
    if (!l?.collision.raise) return 0;
    const [ox, oz] = tileOrigin(0, l.ix, l.iz),
      m = LEAF / RAISE_CELL,
      at = (d: number) => Math.max(0, Math.min(m - 1, Math.floor(d / RAISE_CELL)));
    return l.collision.raise[at(z - oz) * m + at(x - ox)] / 100;
  }
  /** Call back with every wall in the cells within r of a point. A wall can come up more than once. */
  eachWallNear(x: number, z: number, r: number, visit: (w: Float32Array, i: number) => void): void {
    const a1 = Math.floor((x + r) / CELL),
      b1 = Math.floor((z + r) / CELL);
    for (let a = Math.floor((x - r) / CELL); a <= a1; a++)
      for (let b = Math.floor((z - r) / CELL); b <= b1; b++) {
        // Cells are 8 m and leaves 160 m, so a cell lies in one leaf.
        const l = this.leaf((a + 0.5) * CELL, (b + 0.5) * CELL),
          near = l && this.index(l).walls.get(cellKey(a, b));
        if (near) for (const i of near) visit(l.collision.walls, i);
      }
  }
  /** True when (x, z, y) sits inside an enclosed building mass (overhead roof + surrounding full-height walls). */
  isInsideBuilding(x: number, z: number, y: number): boolean {
    const l = this.leaf(x, z);
    if (!l) return false;
    const idx = this.index(l),
      F = l.collision.floors;
    let roof: FloorEntry | null = null;
    for (const f of idx.floors) {
      if (f.y < y + Walk.TALL || x < f.box[0] || x > f.box[2] || z < f.box[1] || z > f.box[3]) continue;
      if (inFloor(F, f.o, f.n, x, z) && (!roof || f.y < roof.y)) roof = f;
    }
    if (!roof) return false;
    const maxDist = Math.min(80, Math.hypot(roof.box[2] - roof.box[0], roof.box[3] - roof.box[1]) + 2),
      needTop = Math.min(roof.y, y + Walk.TALL) - 0.15;
    // Gather unique leaves touching the roof bbox so buildings spanning a tile edge still register all walls.
    const leaves = new Set<LoadedLeaf>([l]);
    for (const [bx, bz] of [
      [roof.box[0], roof.box[1]],
      [roof.box[2], roof.box[1]],
      [roof.box[0], roof.box[3]],
      [roof.box[2], roof.box[3]],
    ]) {
      const nl = this.leaf(bx, bz);
      if (nl) leaves.add(nl);
    }
    let hits = 0;
    for (const [dx, dz] of DIRS_8) {
      let hit = false;
      for (const leaf of leaves) {
        const W = leaf.collision.walls;
        for (let i = 0; i < W.length; i += 6) {
          if (W[i + 5] < needTop || W[i + 4] >= y + Walk.TALL) continue;
          const d = raySeg(x, z, dx, dz, W[i], W[i + 1], W[i + 2], W[i + 3]);
          if (d <= maxDist) {
            hit = true;
            break;
          }
        }
        if (hit) break;
      }
      if (hit) hits++;
    }
    return hits >= 7;
  }
  /**
   * Land from fly mode onto the surface below `fromY` (roof, deck or ground).
   * If that spot is inside a solid building, slide horizontally to the nearest free spot.
   * Returns null when the leaf tile is not loaded yet.
   */
  land(x: number, z: number, fromY: number): { x: number; z: number; y: number } | null {
    const s = this.surfaceBelow(x, z, fromY);
    if (s === null) return null;
    if (!this.isInsideBuilding(x, z, s)) {
      const [rx, rz] = this.resolve(x, z, s),
        rs = this.floor(rx, rz, s) ?? s;
      if (!this.isInsideBuilding(rx, rz, rs)) return { x: rx, z: rz, y: rs };
    }
    // Search outward in expanding rings for the nearest clear spot outside the building.
    for (let r = 1; r <= 50; r += r < 12 ? 1 : 2) {
      const n = r < 6 ? 12 : 16;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2,
          cx = x + Math.cos(a) * r,
          cz = z + Math.sin(a) * r,
          cs = this.surfaceBelow(cx, cz, fromY);
        if (cs === null || this.isInsideBuilding(cx, cz, cs)) continue;
        const [rx, rz] = this.resolve(cx, cz, cs);
        if (Math.hypot(rx - cx, rz - cz) > 0.25) continue;
        const rs = this.floor(rx, rz, cs) ?? cs;
        if (!this.isInsideBuilding(rx, rz, rs)) return { x: rx, z: rz, y: rs };
      }
    }
    // Fallback: land on the highest roof right above (x, z).
    const top = this.surfaceBelow(x, z, Infinity) ?? s;
    const [rx, rz] = this.resolve(x, z, top);
    return { x: rx, z: rz, y: top };
  }
}
