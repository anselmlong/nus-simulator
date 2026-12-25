import type { WorldData } from './world.ts';
import { GROUND_TEX, LEAF, sdfRange, tileOrigin, tileSize, WORLD } from '../shared/format.ts';
import { bbox, clamp, clean, type P2, type Ring } from './geom.ts';
import type { Occluders } from './occluders.ts';
import { kerbFills } from './streets/outline.ts';
import type { Terrain } from './terrain.ts';

/**
 * Roads, paths and beds are not geometry. Each tile carries signed distances to their edges, and the ground shader
 * draws crisp kerbs, joints and lawn edges from them. Junctions merge by taking the max, nothing z-fights, and a
 * whole tile of ground is one draw call.
 */
type Channel = 0 | 1 | 2;
export interface SharedGroundShapes {
  count: number;
  /** Per shape (4 int32): [type (0=line, 1=poly), channel, floatOffset, floatCount]. */
  meta: SharedArrayBuffer;
  /** Packed floats: line=[x0,z0,x1,z1,ax,az,dx,dz,invL2,half], poly=[x0,z0,x1,z1,grow, p0x,p0z,...]. */
  data: SharedArrayBuffer;
  /** CSR spatial grid over 16x16 LEAF cells. */
  bucketOff: SharedArrayBuffer;
  bucketIdx: SharedArrayBuffer;
}

const DRIVE = new Set(['expressway', 'primary', 'secondary', 'campus', 'service']);
const GRID_CELL = LEAF;
const GRID_N = WORLD.size / GRID_CELL;

function shapeDist(meta: Int32Array, data: Float32Array, si: number, x: number, z: number): number {
  const m = si * 4,
    type = meta[m],
    off = meta[m + 2];
  if (type === 0) {
    const ax = data[off + 4],
      az = data[off + 5],
      dx = data[off + 6],
      dz = data[off + 7],
      invL2 = data[off + 8],
      half = data[off + 9];
    const t = clamp(((x - ax) * dx + (z - az) * dz) * invL2, 0, 1);
    return half - Math.hypot(x - ax - t * dx, z - az - t * dz);
  }
  const grow = data[off + 4],
    pStart = off + 5,
    pEnd = off + meta[m + 3];
  let inside = false,
    minD2 = Infinity;
  let xj = data[pEnd - 2],
    zj = data[pEnd - 1];
  for (let i = pStart; i < pEnd; i += 2) {
    const xi = data[i],
      zi = data[i + 1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    const dx = xi - xj,
      dz = zi - zj,
      l2 = dx * dx + dz * dz;
    const t = l2 ? clamp(((x - xj) * dx + (z - zj) * dz) / l2, 0, 1) : 0;
    const ex = x - xj - t * dx,
      ez = z - zj - t * dz;
    const d2 = ex * ex + ez * ez;
    if (d2 < minD2) minD2 = d2;
    xj = xi;
    zj = zi;
  }
  return (inside ? 1 : -1) * Math.sqrt(minD2) + grow;
}

export class GroundShapes {
  readonly shared: SharedGroundShapes;
  private meta: Int32Array;
  private data: Float32Array;
  private bucketOff: Int32Array;
  private bucketIdx: Int32Array;
  private seen: Uint32Array;
  private stamp = 0;

  constructor(world?: WorldData, paving: Ring[] = [], beds: Ring[] = [], replaced?: ReadonlySet<string>, shared?: SharedGroundShapes) {
    if (shared) {
      this.shared = shared;
      this.meta = new Int32Array(shared.meta);
      this.data = new Float32Array(shared.data);
      this.bucketOff = new Int32Array(shared.bucketOff);
      this.bucketIdx = new Int32Array(shared.bucketIdx);
      this.seen = new Uint32Array(shared.count);
      return;
    }

    const metaList: number[] = [];
    const dataList: number[] = [];
    const addLine = (ch: Channel, pts: P2[], half: number) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i],
          b = pts[i + 1],
          dx = b[0] - a[0],
          dz = b[1] - a[1],
          l2 = dx * dx + dz * dz;
        const [x0, z0, x1, z1] = bbox([a, b]);
        metaList.push(0, ch, dataList.length, 10);
        dataList.push(x0 - half, z0 - half, x1 + half, z1 + half, a[0], a[1], dx, dz, l2 > 1e-9 ? 1 / l2 : 0, half);
      }
    };
    const addPoly = (ch: Channel, ring: Ring, grow = 0) => {
      const r = clean(ring);
      if (r.length < 3) return;
      const [x0, z0, x1, z1] = bbox(r);
      metaList.push(1, ch, dataList.length, 5 + r.length * 2);
      dataList.push(x0 - grow, z0 - grow, x1 + grow, z1 + grow, grow);
      for (const p of r) dataList.push(p[0], p[1]);
    };

    if (world) {
      for (const r of world.roads) {
        if (r.bridge || r.tunnel || r.underground || r.indoor) continue;
        addLine(DRIVE.has(r.kind) ? 0 : 1, r.pts, r.width / 2);
      }
      for (const s of kerbFills(world)) addPoly(0, s.ring);
      for (const l of world.landuse) {
        if (l.kind === 'parking') addPoly(0, l.poly);
        else if (l.kind === 'plaza') addPoly(1, l.poly);
        else if (l.kind === 'forest') addPoly(2, l.poly);
      }
      for (const b of world.buildings)
        if (!b.openRoof && !b.minHeight && !b.partsOnly && !replaced?.has(b.id)) addPoly(1, b.poly, 1.2);
      paving.forEach((p) => addPoly(1, p));
      beds.forEach((p) => addPoly(2, p));
    }

    const count = metaList.length / 4;
    const metaBuf = new SharedArrayBuffer(Math.max(4, metaList.length * 4));
    const dataBuf = new SharedArrayBuffer(Math.max(4, dataList.length * 4));
    this.meta = new Int32Array(metaBuf);
    this.meta.set(metaList);
    this.data = new Float32Array(dataBuf);
    this.data.set(dataList);

    const buckets: number[][] = Array.from({ length: GRID_N * GRID_N }, () => []);
    const pad = sdfRange(3) + 2;
    let totalIdx = 0;
    for (let si = 0; si < count; si++) {
      const off = this.meta[si * 4 + 2];
      const i0 = clamp(Math.floor((this.data[off] - pad - WORLD.minX) / GRID_CELL), 0, GRID_N - 1);
      const i1 = clamp(Math.floor((this.data[off + 2] + pad - WORLD.minX) / GRID_CELL), 0, GRID_N - 1);
      const j0 = clamp(Math.floor((this.data[off + 1] - pad - WORLD.minZ) / GRID_CELL), 0, GRID_N - 1);
      const j1 = clamp(Math.floor((this.data[off + 3] + pad - WORLD.minZ) / GRID_CELL), 0, GRID_N - 1);
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          buckets[j * GRID_N + i].push(si);
          totalIdx++;
        }
    }
    const bucketOffBuf = new SharedArrayBuffer((GRID_N * GRID_N + 1) * 4);
    const bucketIdxBuf = new SharedArrayBuffer(Math.max(4, totalIdx * 4));
    this.bucketOff = new Int32Array(bucketOffBuf);
    this.bucketIdx = new Int32Array(bucketIdxBuf);
    let cur = 0;
    for (let b = 0; b < buckets.length; b++) {
      this.bucketOff[b] = cur;
      const list = buckets[b];
      for (let k = 0; k < list.length; k++) this.bucketIdx[cur++] = list[k];
    }
    this.bucketOff[buckets.length] = cur;

    this.shared = { count, meta: metaBuf, data: dataBuf, bucketOff: bucketOffBuf, bucketIdx: bucketIdxBuf };
    this.seen = new Uint32Array(count);
  }
  static fromShared(shared: SharedGroundShapes): GroundShapes {
    return new GroundShapes(undefined, [], [], undefined, shared);
  }

  /** Row-delta filtered planes, ready to deflate. */
  texture(level: number, ix: number, iz: number, terrain: Terrain, occ: Occluders): Uint8Array {
    const n = GROUND_TEX,
      [ox, oz] = tileOrigin(level, ix, iz),
      size = tileSize(level),
      step = size / (n - 1),
      R = sdfRange(level),
      invR = 127.5 / R;
    const out = new Uint8Array(n * n * 4);
    const B = 8,
      reach = R + (B / 2) * step * 1.5;
    const meta = this.meta,
      data = this.data,
      bOff = this.bucketOff,
      bIdx = this.bucketIdx,
      seen = this.seen;

    const gx0 = clamp(Math.floor((ox - R - WORLD.minX) / GRID_CELL), 0, GRID_N - 1);
    const gx1 = clamp(Math.floor((ox + size + R - WORLD.minX) / GRID_CELL), 0, GRID_N - 1);
    const gz0 = clamp(Math.floor((oz - R - WORLD.minZ) / GRID_CELL), 0, GRID_N - 1);
    const gz1 = clamp(Math.floor((oz + size + R - WORLD.minZ) / GRID_CELL), 0, GRID_N - 1);
    const mark = ++this.stamp;

    for (let gz = gz0; gz <= gz1; gz++)
      for (let gx = gx0; gx <= gx1; gx++) {
        const bk = gz * GRID_N + gx;
        const start = bOff[bk],
          end = bOff[bk + 1];
        for (let li = start; li < end; li++) {
          const si = bIdx[li];
          if (seen[si] === mark) continue;
          seen[si] = mark;
          const m = si * 4,
            ch = meta[m + 1],
            off = meta[m + 2];
          const i0 = Math.ceil((data[off] - R - ox) / step),
            i1 = Math.floor((data[off + 2] + R - ox) / step),
            j0 = Math.ceil((data[off + 1] - R - oz) / step),
            j1 = Math.floor((data[off + 3] + R - oz) / step);
          if (i1 < 0 || j1 < 0 || i0 >= n || j0 >= n) continue;
          const base = ch * n * n;
          const bj0 = Math.max(0, j0) & ~7,
            bj1 = Math.min(n - 1, j1),
            bi0 = Math.max(0, i0) & ~7,
            bi1 = Math.min(n - 1, i1);
          for (let bj = bj0; bj <= bj1; bj += B)
            for (let bi = bi0; bi <= bi1; bi += B) {
              const c = shapeDist(meta, data, si, ox + (bi + B / 2) * step, oz + (bj + B / 2) * step);
              if (c < -reach) continue;
              if (c > reach) {
                for (let j = bj; j < bj + B; j++) {
                  const row = base + j * n;
                  for (let i = bi; i < bi + B; i++) out[row + i] = 255;
                }
                continue;
              }
              for (let j = bj; j < bj + B; j++) {
                const row = base + j * n,
                  wz = oz + j * step;
                for (let i = bi; i < bi + B; i++) {
                  const k = row + i;
                  if (out[k] === 255) continue;
                  const v = Math.round(clamp(127.5 + shapeDist(meta, data, si, ox + i * step, wz) * invR, 0, 255));
                  if (v > out[k]) out[k] = v;
                }
              }
            }
        }
      }

    // Sky visibility varies slowly: evaluate every 8 texels (2.5 m at L0, matching GROUND_CELL) and interpolate.
    const q = 8,
      m = Math.ceil(n / q) + 1,
      ao = new Float32Array(m * m);
    for (let j = 0; j < m; j++) {
      const z = oz + j * q * step;
      for (let i = 0; i < m; i++) {
        const x = ox + i * q * step;
        ao[j * m + i] = occ.visibility([x, terrain.at(x, z), z], [0, 1, 0], true);
      }
    }
    const aoBase = 3 * n * n;
    for (let j = 0; j < n; j++) {
      const v = j / q,
        b = v | 0,
        t = v - b,
        row = aoBase + j * n,
        bm = b * m;
      for (let i = 0; i < n; i++) {
        const u = i / q,
          a = u | 0,
          s = u - a,
          k = bm + a;
        out[row + i] = Math.round(
          255 * ((ao[k] * (1 - s) + ao[k + 1] * s) * (1 - t) + (ao[k + m] * (1 - s) + ao[k + m + 1] * s) * t),
        );
      }
    }
    for (let c = 0; c < 4; c++)
      for (let j = 0; j < n; j++) {
        let p = 0;
        const row = c * n * n + j * n;
        for (let i = 0; i < n; i++) {
          const k = row + i,
            v = out[k];
          out[k] = v - p;
          p = v;
        }
      }
    return out;
  }
}
