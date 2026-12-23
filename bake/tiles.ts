import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import {
  GROUND_CELL,
  LEAF,
  posStep,
  tileOrigin,
  tilesAcross,
  tileSize,
  VERTEX_STRIDE,
  WORLD,
  type MeshHeader,
  type TileHeader,
} from '../shared/format.ts';
import type { P3 } from './geom.ts';
import { Mesh } from './mesh.ts';
import type { Occluders } from './occluders.ts';
import type { Terrain } from './terrain.ts';

/** Accumulates byte sections behind one JSON header. */
export class Blob {
  private parts: Uint8Array[] = [];
  private n = 0;
  add(a: ArrayBufferView | Uint8Array): { off: number; len: number } {
    const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength),
      off = this.n,
      pad = (4 - (b.length % 4)) % 4;
    this.parts.push(b);
    this.n += b.length;
    if (pad) {
      this.parts.push(new Uint8Array(pad));
      this.n += pad;
    }
    return { off, len: b.length };
  }
  finish(header: unknown): Uint8Array {
    let h = JSON.stringify(header);
    while (h.length % 4) h += ' ';
    const hb = new TextEncoder().encode(h),
      out = new Uint8Array(4 + hb.length + this.n);
    new DataView(out.buffer).setUint32(0, hb.length, true);
    out.set(hb, 4);
    let o = 4 + hb.length;
    for (const p of this.parts) {
      out.set(p, o);
      o += p.length;
    }
    return out;
  }
}

/** Quantise, weld, reorder for the vertex cache, compress. `ao` may be null for meshes shaded elsewhere. */
export function encodeMesh(
  blob: Blob,
  m: { pos: { a: Float32Array }; nrm: { a: Float32Array }; col: { a: Uint32Array } },
  tris: number[] | Uint32Array,
  origin: P3,
  step: number,
  ao: ((p: P3, n: P3) => number) | null,
): MeshHeader {
  const map = new Map<string, number>(),
    idx = new Uint32Array(tris.length),
    verts: number[] = [];
  const P = m.pos.a,
    N = m.nrm.a,
    C = m.col.a,
    remap = new Map<number, number>(),
    invStep = 1 / step,
    ox = origin[0],
    oy = origin[1],
    oz = origin[2];
  for (let t = 0; t < tris.length; t++) {
    const v = tris[t];
    let r = remap.get(v);
    if (r === undefined) {
      const v3 = v * 3;
      const qx = Math.max(-32768, Math.min(32767, Math.round((P[v3] - ox) * invStep)));
      const qy = Math.max(-32768, Math.min(32767, Math.round((P[v3 + 1] - oy) * invStep)));
      const qz = Math.max(-32768, Math.min(32767, Math.round((P[v3 + 2] - oz) * invStep)));
      const nx = Math.round(N[v3] * 127),
        ny = Math.round(N[v3 + 1] * 127),
        nz = Math.round(N[v3 + 2] * 127);
      const key = `${qx},${qy},${qz},${nx},${ny},${nz},${C[v]}`;
      r = map.get(key);
      if (r === undefined) {
        r = verts.length;
        map.set(key, r);
        verts.push(v);
      }
      remap.set(v, r);
    }
    idx[t] = r;
  }
  const buf = new ArrayBuffer(verts.length * VERTEX_STRIDE),
    dv = new DataView(buf);
  for (let i = 0; i < verts.length; i++) {
    const v = verts[i],
      v3 = v * 3,
      o = i * VERTEX_STRIDE;
    const px = P[v3],
      py = P[v3 + 1],
      pz = P[v3 + 2];
    const nx = N[v3],
      ny = N[v3 + 1],
      nz = N[v3 + 2];
    const l = Math.hypot(nx, ny, nz) || 1;
    dv.setInt16(o, Math.max(-32768, Math.min(32767, Math.round((px - ox) * invStep))), true);
    dv.setInt16(o + 2, Math.max(-32768, Math.min(32767, Math.round((py - oy) * invStep))), true);
    dv.setInt16(o + 4, Math.max(-32768, Math.min(32767, Math.round((pz - oz) * invStep))), true);
    dv.setInt8(o + 8, Math.max(-127, Math.min(127, Math.round((nx / l) * 127))));
    dv.setInt8(o + 9, Math.max(-127, Math.min(127, Math.round((ny / l) * 127))));
    dv.setInt8(o + 10, Math.max(-127, Math.min(127, Math.round((nz / l) * 127))));
    dv.setUint8(o + 11, Math.round(255 * (ao ? ao([px, py, pz], [nx / l, ny / l, nz / l]) : 1)));
    dv.setUint32(o + 12, C[v], true);
  }
  return finishMesh(blob, new Uint8Array(buf), idx);
}
export function finishMesh(blob: Blob, vb: Uint8Array, idx: Uint32Array): MeshHeader {
  if (!idx.length) return { vertexCount: 0, indexCount: 0, vOff: 0, vLen: 0, iOff: 0, iLen: 0 };
  const [remap, count] = MeshoptEncoder.reorderMesh(idx, true, true),
    sorted = new Uint8Array(count * VERTEX_STRIDE);
  for (let i = 0; i < remap.length; i++)
    if (remap[i] !== 0xffffffff)
      sorted.set(vb.subarray(i * VERTEX_STRIDE, (i + 1) * VERTEX_STRIDE), remap[i] * VERTEX_STRIDE);
  const ib = count < 65536 ? new Uint8Array(new Uint16Array(idx).buffer) : new Uint8Array(idx.buffer);
  const v = blob.add(MeshoptEncoder.encodeVertexBuffer(sorted, count, VERTEX_STRIDE)),
    i = blob.add(MeshoptEncoder.encodeIndexBuffer(ib, idx.length, count < 65536 ? 2 : 4));
  return { vertexCount: count, indexCount: idx.length, vOff: v.off, vLen: v.len, iOff: i.off, iLen: i.len };
}

/** Sort triangles into tiles by centroid. */
export function bucket(m: Mesh, level: number): Map<number, number[]> {
  const out = new Map<number, number[]>(),
    P = m.pos.a,
    I = m.idx.a,
    S = tileSize(level),
    n = tilesAcross(level);
  for (let t = 0; t < m.idx.n; t += 3) {
    const a = I[t],
      b = I[t + 1],
      c = I[t + 2],
      x = (P[a * 3] + P[b * 3] + P[c * 3]) / 3,
      z = (P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]) / 3;
    const ix = Math.floor((x - WORLD.minX) / S),
      iz = Math.floor((z - WORLD.minZ) / S);
    if (ix < 0 || iz < 0 || ix >= n || iz >= n) continue;
    const k = iz * n + ix;
    let l = out.get(k);
    if (!l) out.set(k, (l = []));
    l.push(a, b, c);
  }
  return out;
}

/** Terrain tile: the shared lattice, simplified with locked borders, plus a skirt that hides seams between levels. */
export function groundMesh(terrain: Terrain, level: number, ix: number, iz: number): Mesh {
  const [ox, oz] = tileOrigin(level, ix, iz),
    stride = 1 << level,
    n = LEAF / GROUND_CELL,
    cell = GROUND_CELL * stride,
    m = new Mesh();
  const i0 = Math.round((ox - WORLD.minX) / GROUND_CELL),
    j0 = Math.round((oz - WORLD.minZ) / GROUND_CELL),
    h = (i: number, j: number) => terrain.index(i0 + i * stride, j0 + j * stride);
  const normal = (i: number, j: number): P3 => {
    const x = h(i - 1, j) - h(i + 1, j),
      z = h(i, j - 1) - h(i, j + 1),
      y = 2 * cell,
      l = Math.hypot(x, y, z);
    return [x / l, y / l, z / l];
  };
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) m.vert([ox + i * cell, h(i, j), oz + j * cell], normal(i, j), 0);
  const idx: number[] = [],
    w = n + 1;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const a = j * w + i;
      idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
    }
  const xyz = m.pos.a.subarray(0, m.pos.n);
  // Compute extent directly: meshoptimizer's JS getScale passes vertex_positions.length instead of vertex count.
  let x0 = Infinity,
    y0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity,
    z1 = -Infinity;
  for (let i = 0; i < xyz.length; i += 3) {
    const x = xyz[i],
      y = xyz[i + 1],
      z = xyz[i + 2];
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  const extent = Math.max(x1 - x0, y1 - y0, z1 - z0, 1e-6);
  const [s] = MeshoptSimplifier.simplify(new Uint32Array(idx), xyz, 3, 0, (0.02 * stride) / extent, ['LockBorder']);
  const drop = 0.8 * stride,
    ring: number[] = [];
  for (let i = 0; i < n; i++) ring.push(i);
  for (let j = 0; j < n; j++) ring.push(j * w + n);
  for (let i = n; i > 0; i--) ring.push(n * w + i);
  for (let j = n; j > 0; j--) ring.push(j * w);
  const P = m.pos.a,
    out = Array.from(s),
    low = ring.map((v) =>
      m.vert(
        [P[v * 3], P[v * 3 + 1] - drop, P[v * 3 + 2]],
        [m.nrm.a[v * 3], m.nrm.a[v * 3 + 1], m.nrm.a[v * 3 + 2]],
        0,
      ),
    );
  ring.forEach((v, i) => {
    const j = (i + 1) % ring.length;
    out.push(v, ring[j], low[i], ring[j], low[j], low[i]);
  });
  m.idx.n = 0;
  m.idx.push(...out);
  return m;
}
export type { TileHeader };
export const originOf = (level: number, ix: number, iz: number): P3 => {
  const [x, z] = tileOrigin(level, ix, iz),
    h = tileSize(level) / 2;
  return [x + h, 0, z + h];
};
export { posStep };
/** Per-tile sky-visibility cache (1 m voxel matching Occluders x 27 normal bins): deterministic per tile. */
export const solidAO = (occ: Occluders) => {
  const cache = new Map<number, number>();
  return (p: P3, n: P3) => {
    const qx = clampInt(Math.round(p[0]) + 2048, 0, 4095);
    const qz = clampInt(Math.round(p[2]) + 2048, 0, 4095);
    const qy = clampInt(Math.round(p[1]) + 128, 0, 511);
    const ni =
      (Math.round(n[0] * 1.4) + 1) * 9 + (Math.round(n[1] * 1.4) + 1) * 3 + (Math.round(n[2] * 1.4) + 1);
    const key = ((qx * 4096 + qz) * 512 + qy) * 27 + ni;
    let v = cache.get(key);
    if (v === undefined) {
      v = occ.visibility(p, n);
      cache.set(key, v);
    }
    return v;
  };
};
const clampInt = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
