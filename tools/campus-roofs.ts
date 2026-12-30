/** The drawn floors and roofs of the baked campus near given points, for tools that ask whether one hides something. */
import { readdirSync, readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { MeshoptDecoder } from 'meshoptimizer';
import { LEAF, posStep, tileOrigin, VERTEX_STRIDE, type TileHeader } from '../shared/format.ts';

type P3 = readonly [number, number, number];

const CELL = 8,
  /** Square metres. Leaves and lamp heads are smaller, and nobody minds those. */
  LEAST = 0.6;

const key = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`,
  sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Returns whether a level surface lies between two points, both within 24 m of one of `along`. */
export async function campusRoofs(along: Iterable<readonly [number, number]>): Promise<(from: P3, to: P3) => boolean> {
  await MeshoptDecoder.ready;
  const grid = new Map<string, [P3, P3, P3][]>(),
    dir = new URL('../public/campus/', import.meta.url);
  for (const [x, z] of along)
    for (let a = -24; a <= 24; a += CELL) for (let b = -24; b <= 24; b += CELL) grid.set(key(x + a, z + b), []);
  for (const name of readdirSync(dir)) {
    const at = /^0-(\d+)-(\d+)\.bin$/.exec(name);
    if (!at) continue;
    const buf = Uint8Array.from(inflateRawSync(readFileSync(new URL(name, dir)))),
      base = 4 + new DataView(buf.buffer).getUint32(0, true),
      h = (JSON.parse(new TextDecoder().decode(buf.subarray(4, base))) as TileHeader).solid;
    if (!h) continue;
    const size = h.vertexCount >= 65536 ? 4 : 2,
      v = new Uint8Array(h.vertexCount * VERTEX_STRIDE),
      ib = new Uint8Array(h.indexCount * size),
      part = (off: number, len: number) => buf.subarray(base + off, base + off + len);
    MeshoptDecoder.decodeVertexBuffer(v, h.vertexCount, VERTEX_STRIDE, part(h.vOff, h.vLen));
    MeshoptDecoder.decodeIndexBuffer(ib, h.indexCount, size, part(h.iOff, h.iLen));
    const q = new Int16Array(v.buffer),
      idx = size === 4 ? new Uint32Array(ib.buffer) : new Uint16Array(ib.buffer),
      [ox, oz] = tileOrigin(0, +at[1], +at[2]),
      k = posStep(0),
      point = (i: number): P3 => [ox + LEAF / 2 + q[i * 8] * k, q[i * 8 + 1] * k, oz + LEAF / 2 + q[i * 8 + 2] * k];
    for (let i = 0; i < idx.length; i += 3) {
      const tri: [P3, P3, P3] = [point(idx[i]), point(idx[i + 1]), point(idx[i + 2])],
        n = cross(sub(tri[1], tri[0]), sub(tri[2], tri[0])),
        area = Math.hypot(...n) / 2;
      if (area < LEAST || Math.abs(n[1]) < area * 1.2) continue;
      const xs = tri.map((p) => Math.floor(p[0] / CELL)),
        zs = tri.map((p) => Math.floor(p[2] / CELL));
      for (let x = Math.min(...xs); x <= Math.max(...xs); x++)
        for (let z = Math.min(...zs); z <= Math.max(...zs); z++) grid.get(`${x},${z}`)?.push(tri);
    }
  }
  return (from, to) => {
    const d = sub(to, from),
      n = Math.ceil(Math.hypot(d[0], d[2])) + 1,
      cells = new Set<string>();
    for (let i = 0; i <= n; i++) cells.add(key(from[0] + (d[0] * i) / n, from[2] + (d[2] * i) / n));
    for (const c of cells)
      for (const [a, b, e] of grid.get(c) ?? []) {
        const ab = sub(b, a),
          ae = sub(e, a),
          p = cross(d, ae),
          det = dot(ab, p);
        if (Math.abs(det) < 1e-9) continue;
        const s = sub(from, a),
          r = cross(s, ab),
          u = dot(s, p) / det,
          w = dot(d, r) / det,
          t = dot(ae, r) / det;
        if (u >= 0 && w >= 0 && u + w <= 1 && t > 0 && t < 1) return true;
      }
    return false;
  };
}
