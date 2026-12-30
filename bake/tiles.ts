import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import {
  GROUND_CELL,
  LEAF,
  posStep,
  tileOrigin,
  tilesAcross,
  tileSize,
  VERTEX_STRIDE,
  packWeather,
  WEATHER,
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

/** Metres from each corner up to the top edge of its own face. A face is the triangles that share vertices as authored. */
function drops(
  m: { pos: { a: Float32Array }; nrm: { a: Float32Array } },
  tris: number[] | Uint32Array,
  covered: Shading['covered'],
): Map<number, number> {
  const up = new Map<number, number>(),
    find = (v: number) => {
      let r = v;
      for (let p = up.get(r)!; p !== r; p = up.get(r)!) r = p;
      up.set(v, r);
      return r;
    };
  for (let t = 0; t < tris.length; t++) if (!up.has(tris[t])) up.set(tris[t], tris[t]);
  for (let t = 0; t < tris.length; t += 3) {
    const a = find(tris[t]);
    up.set(find(tris[t + 1]), a);
    up.set(find(tris[t + 2]), a);
  }
  const top = new Map<number, number>();
  for (const v of up.keys()) {
    const r = find(v);
    top.set(r, Math.max(top.get(r) ?? -Infinity, m.pos.a[v * 3 + 1]));
  }
  // Faces mostly under a roof, 1.3 m out from themselves, are in rooms or behind deep eaves and never streak.
  const roofed = new Map<number, number>();
  for (let t = 0; t < tris.length; t += 3) {
    const mid = (a: Float32Array, k: number) => (a[tris[t] * 3 + k] + a[tris[t + 1] * 3 + k] + a[tris[t + 2] * 3 + k]) / 3,
      r = find(tris[t]),
      under = covered(mid(m.pos.a, 0) + mid(m.nrm.a, 0) * 1.3, mid(m.pos.a, 1), mid(m.pos.a, 2) + mid(m.nrm.a, 2) * 1.3);
    roofed.set(r, (roofed.get(r) ?? 0) + (under ? 1 : -1));
  }
  const out = new Map<number, number>();
  for (const v of up.keys())
    out.set(v, Math.abs(m.nrm.a[v * 3 + 1]) < 0.5 && roofed.get(find(v))! <= 0 ? top.get(find(v))! - m.pos.a[v * 3 + 1] : WEATHER.none * WEATHER.drop);
  return out;
}

/** What shades a mesh in the baker: sky visibility, and the ground height for the weathering of walls. */
export interface Shading {
  ao: (p: P3, n: P3) => number;
  ground: (x: number, z: number) => number;
  covered: (x: number, y: number, z: number) => boolean;
}

/** Quantise, weld, reorder for the vertex cache, compress. `shading` may be null for meshes shaded elsewhere. */
export function encodeMesh(
  blob: Blob,
  m: { pos: { a: Float32Array }; nrm: { a: Float32Array }; col: { a: Uint32Array } },
  tris: number[] | Uint32Array,
  origin: P3,
  step: number,
  shading: Shading | null,
): MeshHeader {
  const idx = new Uint32Array(tris.length),
    drop = shading && drops(m, tris, shading.covered);
  const P = m.pos.a,
    N = m.nrm.a,
    C = m.col.a,
    remap = new Map<number, number>(),
    invStep = 1 / step,
    ox = origin[0],
    oy = origin[1],
    oz = origin[2];

  // Open-addressed integer hash table for vertex welding (avoids per-vertex string keys).
  let vCap = Math.max(256, Math.min(tris.length, 65536));
  let verts = new Uint32Array(vCap);
  let k0 = new Int32Array(vCap),
    k1 = new Int32Array(vCap),
    k2 = new Int32Array(vCap),
    k3 = new Int32Array(vCap);
  let hCap = 512;
  while (hCap < vCap * 2) hCap <<= 1;
  let hMask = hCap - 1;
  let table = new Int32Array(hCap).fill(-1);
  let vCount = 0;

  const growHash = () => {
    hCap <<= 1;
    hMask = hCap - 1;
    table = new Int32Array(hCap).fill(-1);
    for (let i = 0; i < vCount; i++) {
      let s =
        (Math.imul(k0[i], 0x9e3779b1) ^
          Math.imul(k1[i], 0x85ebca77) ^
          Math.imul(k2[i], 0xc2b2ae3d) ^
          Math.imul(k3[i], 0x27d4eb2f)) &
        hMask;
      while (table[s] !== -1) s = (s + 1) & hMask;
      table[s] = i;
    }
  };
  const growVerts = () => {
    vCap <<= 1;
    const nv = new Uint32Array(vCap);
    nv.set(verts);
    verts = nv;
    const growI = (a: Int32Array) => {
      const b = new Int32Array(vCap);
      b.set(a);
      return b;
    };
    k0 = growI(k0);
    k1 = growI(k1);
    k2 = growI(k2);
    k3 = growI(k3);
  };

  for (let t = 0; t < tris.length; t++) {
    const v = tris[t];
    let r = remap.get(v);
    if (r === undefined) {
      const v3 = v * 3;
      const qx = clampInt(Math.round((P[v3] - ox) * invStep), -32768, 32767);
      const qy = clampInt(Math.round((P[v3 + 1] - oy) * invStep), -32768, 32767);
      const qz = clampInt(Math.round((P[v3 + 2] - oz) * invStep), -32768, 32767);
      const nx = N[v3],
        ny = N[v3 + 1],
        nz = N[v3 + 2],
        invL = 1 / (Math.hypot(nx, ny, nz) || 1);
      const qnx = clampInt(Math.round(nx * invL * 127), -127, 127);
      const qny = clampInt(Math.round(ny * invL * 127), -127, 127);
      const qnz = clampInt(Math.round(nz * invL * 127), -127, 127);
      const w0 = (qx & 0xffff) | ((qy & 0xffff) << 16);
      const w1 = (qz & 0xffff) | ((qnx & 0xff) << 16) | ((qny & 0xff) << 24);
      const w2 = C[v] | 0;
      const w3 = (qnz & 0xff) | (drop ? packWeather(0, drop.get(v)!) << 8 : 0);
      let s =
        (Math.imul(w0, 0x9e3779b1) ^
          Math.imul(w1, 0x85ebca77) ^
          Math.imul(w2, 0xc2b2ae3d) ^
          Math.imul(w3, 0x27d4eb2f)) &
        hMask;
      while (true) {
        const cur = table[s];
        if (cur === -1) {
          r = vCount++;
          if (r >= vCap) growVerts();
          verts[r] = v;
          k0[r] = w0;
          k1[r] = w1;
          k2[r] = w2;
          k3[r] = w3;
          table[s] = r;
          if (vCount * 2 >= hCap) growHash();
          break;
        }
        if (k0[cur] === w0 && k1[cur] === w1 && k2[cur] === w2 && k3[cur] === w3) {
          r = cur;
          break;
        }
        s = (s + 1) & hMask;
      }
      remap.set(v, r);
    }
    idx[t] = r;
  }
  const buf = new ArrayBuffer(vCount * VERTEX_STRIDE),
    dv = new DataView(buf);
  for (let i = 0; i < vCount; i++) {
    const v = verts[i],
      v3 = v * 3,
      o = i * VERTEX_STRIDE;
    const px = P[v3],
      py = P[v3 + 1],
      pz = P[v3 + 2];
    const nx = N[v3],
      ny = N[v3 + 1],
      nz = N[v3 + 2],
      invL = 1 / (Math.hypot(nx, ny, nz) || 1);
    const w0 = k0[i],
      w1 = k1[i];
    dv.setInt16(o, (w0 << 16) >> 16, true);
    dv.setInt16(o + 2, w0 >> 16, true);
    dv.setInt16(o + 4, (w1 << 16) >> 16, true);
    if (shading) dv.setUint16(o + 6, (k3[i] >>> 8) | packWeather(shading.ground(px, pz), WEATHER.none * WEATHER.drop), true);
    dv.setInt8(o + 8, (w1 << 8) >> 24);
    dv.setInt8(o + 9, w1 >> 24);
    dv.setInt8(o + 10, (k3[i] << 24) >> 24);
    dv.setUint8(o + 11, Math.round(255 * (shading ? shading.ao([px, py, pz], [nx * invL, ny * invL, nz * invL]) : 1)));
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

/**
 * Cut every triangle that would stick out more than a tile and a half from its tile's centre, which keeps all vertices
 * inside the int16 range. Run before the mesh buffers are shared with the workers: it adds vertices.
 */
export function splitLong(m: Mesh, level: number) {
  const S = tileSize(level),
    mid = (v: number, o: number) =>
      WORLD[o ? 'minZ' : 'minX'] + (Math.floor((v - WORLD[o ? 'minZ' : 'minX']) / S) + 0.5) * S,
    out = (t: number, o: number) => {
      const P = m.pos.a,
        a = P[m.idx.a[t] * 3 + o],
        b = P[m.idx.a[t + 1] * 3 + o],
        c = P[m.idx.a[t + 2] * 3 + o],
        lo = Math.min(a, b, c),
        hi = Math.max(a, b, c);
      if (hi - lo <= S) return false;
      const at = mid((a + b + c) / 3, o);
      return Math.max(hi - at, at - lo) > S * 1.5;
    };
  // Halves go back in the list: the first in place, the second at the end, where this loop reaches it.
  for (let t = 0; t < m.idx.n; t += 3)
    while (out(t, 0) || out(t, 2)) {
      const P = m.pos.a,
        v = [m.idx.a[t], m.idx.a[t + 1], m.idx.a[t + 2]],
        len = [0, 1, 2].map((k) => Math.hypot(...[0, 1, 2].map((d) => P[v[k] * 3 + d] - P[v[(k + 1) % 3] * 3 + d]))),
        k = len.indexOf(Math.max(...len)),
        [a, b, c] = [v[k], v[(k + 1) % 3], v[(k + 2) % 3]],
        half = (l: { a: Float32Array }): P3 => {
          const at = (d: number) => (l.a[a * 3 + d] + l.a[b * 3 + d]) / 2;
          return [at(0), at(1), at(2)];
        },
        h = m.vert(half(m.pos), half(m.nrm), m.col.a[a]);
      m.idx.a.set([a, h, c], t);
      m.idx.push(h, b, c);
    }
}

/** Two-pass typed-array triangle bucketing by centroid (avoids boxed number[] per tile). */
export function bucketPacked(m: Mesh, level: number): { offs: Uint32Array; tris: Uint32Array } {
  const P = m.pos.a,
    I = m.idx.a,
    idxN = m.idx.n,
    invS = 1 / tileSize(level),
    n = tilesAcross(level),
    cells = n * n,
    minX = WORLD.minX,
    minZ = WORLD.minZ;
  const counts = new Uint32Array(cells);
  for (let t = 0; t < idxN; t += 3) {
    const a = I[t] * 3,
      b = I[t + 1] * 3,
      c = I[t + 2] * 3;
    const ix = Math.floor(((P[a] + P[b] + P[c]) / 3 - minX) * invS);
    const iz = Math.floor(((P[a + 2] + P[b + 2] + P[c + 2]) / 3 - minZ) * invS);
    if (ix >= 0 && iz >= 0 && ix < n && iz < n) counts[iz * n + ix] += 3;
  }
  const offs = new Uint32Array(cells + 1);
  for (let k = 0; k < cells; k++) offs[k + 1] = offs[k] + counts[k];
  const tris = new Uint32Array(offs[cells]);
  const cursor = new Uint32Array(offs.subarray(0, cells));
  for (let t = 0; t < idxN; t += 3) {
    const a = I[t],
      b = I[t + 1],
      c = I[t + 2];
    const ix = Math.floor(((P[a * 3] + P[b * 3] + P[c * 3]) / 3 - minX) * invS);
    const iz = Math.floor(((P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]) / 3 - minZ) * invS);
    if (ix < 0 || iz < 0 || ix >= n || iz >= n) continue;
    const k = iz * n + ix,
      o = cursor[k];
    tris[o] = a;
    tris[o + 1] = b;
    tris[o + 2] = c;
    cursor[k] = o + 3;
  }
  return { offs, tris };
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
  // meshopt's error is an average, not a limit: at 0.02 the drawn road stood up to 25 cm off `terrain.at` and one
  // paint sample in seven was under it. At 0.008 one in a hundred is. Coarser levels are never seen close enough to need it.
  const [s] = MeshoptSimplifier.simplify(new Uint32Array(idx), xyz, 3, 0, ((level ? 0.012 : 0.008) * stride) / extent, ['LockBorder']);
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
    const ni = (Math.round(n[0] * 1.4) + 1) * 9 + (Math.round(n[1] * 1.4) + 1) * 3 + (Math.round(n[2] * 1.4) + 1);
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
