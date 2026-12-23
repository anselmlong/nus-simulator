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
  m: Mesh,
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
    remap = new Map<number, number>();
  for (let t = 0; t < tris.length; t++) {
    const v = tris[t];
    let r = remap.get(v);
    if (r === undefined) {
      const q = [0, 1, 2].map((k) => Math.max(-32768, Math.min(32767, Math.round((P[v * 3 + k] - origin[k]) / step))));
      const n = [0, 1, 2].map((k) => Math.round(N[v * 3 + k] * 127)),
        key = `${q},${n},${C[v]}`;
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
  verts.forEach((v, i) => {
    const o = i * VERTEX_STRIDE,
      p: P3 = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]],
      n: P3 = [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]];
    for (let k = 0; k < 3; k++) {
      dv.setInt16(o + k * 2, Math.max(-32768, Math.min(32767, Math.round((p[k] - origin[k]) / step))), true);
      dv.setInt8(o + 8 + k, Math.round(n[k] * 127));
    }
    dv.setUint8(o + 11, Math.round(255 * (ao ? ao(p, n) : 1)));
    dv.setUint32(o + 12, C[v], true);
  });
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

/**
 * Sort triangles into tiles by centroid. One that would stick out more than a tile and a half from the centre is cut
 * in two first, which keeps every vertex inside the int16 range.
 */
export function bucket(m: Mesh, level: number): Map<number, number[]> {
  const out = new Map<number, number[]>(),
    S = tileSize(level),
    n = tilesAcross(level);
  const put = (a: number, b: number, c: number) => {
    const P = m.pos.a,
      ix = Math.floor(((P[a * 3] + P[b * 3] + P[c * 3]) / 3 - WORLD.minX) / S),
      iz = Math.floor(((P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]) / 3 - WORLD.minZ) / S),
      cx = WORLD.minX + (ix + 0.5) * S,
      cz = WORLD.minZ + (iz + 0.5) * S;
    if ([a, b, c].some((v) => Math.max(Math.abs(P[v * 3] - cx), Math.abs(P[v * 3 + 2] - cz)) > S * 1.5)) {
      const far = (u: number, v: number) => Math.hypot(...[0, 1, 2].map((k) => P[u * 3 + k] - P[v * 3 + k])),
        [e, f, g] = [
          [a, b, c],
          [b, c, a],
          [c, a, b],
        ].reduce((x, y) => (far(y[0], y[1]) > far(x[0], x[1]) ? y : x)),
        mid = (l: { a: Float32Array }, k: number) => (l.a[e * 3 + k] + l.a[f * 3 + k]) / 2,
        h = m.vert([mid(m.pos, 0), mid(m.pos, 1), mid(m.pos, 2)], [mid(m.nrm, 0), mid(m.nrm, 1), mid(m.nrm, 2)], m.col.a[e]);
      put(e, h, g);
      put(h, f, g);
      return;
    }
    if (ix < 0 || iz < 0 || ix >= n || iz >= n) return;
    const l = out.get(iz * n + ix);
    if (l) l.push(a, b, c);
    else out.set(iz * n + ix, [a, b, c]);
  };
  for (let t = 0; t < m.idx.n; t += 3) put(m.idx.a[t], m.idx.a[t + 1], m.idx.a[t + 2]);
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
  const [s] = MeshoptSimplifier.simplify(
    new Uint32Array(idx),
    xyz,
    3,
    0,
    (0.02 * stride) / MeshoptSimplifier.getScale(xyz, 3),
    ['LockBorder'],
  );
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
export const solidAO = (occ: Occluders) => (p: P3, n: P3) => occ.visibility(p, n);
