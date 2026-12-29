/**
 * What is drawn over a spot of open floor, read from the baked tiles: a slab, a bench or a planter the collision does
 * not know, and the low planting. The app's own Walk class cannot see these, so people would stand waist deep in them.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { MeshoptDecoder } from 'meshoptimizer';
import { LEAF, posStep, tileOrigin, VERTEX_STRIDE, type TileHeader } from '../shared/format.ts';
import { PLANT_FLOATS } from '../shared/flora.ts';

const dir = new URL('../public/campus/', import.meta.url),
  BIN = 2,
  LOW = 0.2,
  HIGH = 1.8;

await MeshoptDecoder.ready;
const tiles = new Map<string, (x: number, z: number, y: number) => number>();

/** Heights of the drawn up-facing faces of one leaf, filed by 2 m cell. */
function load(name: string) {
  const b = Uint8Array.from(inflateRawSync(readFileSync(new URL(`${name}.bin`, dir)))),
    base = 4 + new DataView(b.buffer).getUint32(0, true),
    head = JSON.parse(new TextDecoder().decode(b.subarray(4, base))) as TileHeader,
    [, ix, iz] = name.split('-').map(Number),
    [ox, oz] = tileOrigin(0, ix, iz),
    bins = new Map<string, number[][]>(),
    c = head.collision!,
    plants = new Float32Array(b.slice(base + c.shrubOff, base + c.shrubOff + c.shrubCount * PLANT_FLOATS * 4).buffer);
  const h = head.solid;
  if (h) {
    const v = new Uint8Array(h.vertexCount * VERTEX_STRIDE),
      wide = h.vertexCount >= 65536,
      raw = new Uint8Array(h.indexCount * (wide ? 4 : 2));
    MeshoptDecoder.decodeVertexBuffer(v, h.vertexCount, VERTEX_STRIDE, b.subarray(base + h.vOff, base + h.vOff + h.vLen));
    MeshoptDecoder.decodeIndexBuffer(raw, h.indexCount, wide ? 4 : 2, b.subarray(base + h.iOff, base + h.iOff + h.iLen));
    const s = new Int16Array(v.buffer),
      idx = wide ? new Uint32Array(raw.buffer) : new Uint16Array(raw.buffer),
      k = posStep(0),
      at = (i: number) => [s[i * 8] * k + ox + LEAF / 2, s[i * 8 + 1] * k, s[i * 8 + 2] * k + oz + LEAF / 2];
    for (let i = 0; i < idx.length; i += 3) {
      const p = at(idx[i]),
        q = at(idx[i + 1]),
        r = at(idx[i + 2]),
        up = (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]);
      if (up < 1e-5) continue;
      const t = [...p, ...q, ...r];
      for (let a = Math.floor(Math.min(p[0], q[0], r[0]) / BIN); a <= Math.floor(Math.max(p[0], q[0], r[0]) / BIN); a++)
        for (let d = Math.floor(Math.min(p[2], q[2], r[2]) / BIN); d <= Math.floor(Math.max(p[2], q[2], r[2]) / BIN); d++) {
          const key = `${a},${d}`;
          (bins.get(key) ?? bins.set(key, []).get(key)!).push(t);
        }
    }
  }
  return (x: number, z: number, y: number) => {
    let top = 0;
    for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of bins.get(`${Math.floor(x / BIN)},${Math.floor(z / BIN)}`) ?? []) {
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz),
        u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d,
        w = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      if (u < 0 || w < 0 || u + w > 1) continue;
      const over = u * ay + w * by + (1 - u - w) * cy - y;
      if (over > LOW && over < HIGH && over > top) top = over;
    }
    for (let i = 0; i < plants.length; i += PLANT_FLOATS)
      if (Math.hypot(plants[i] - x, plants[i + 2] - z) < 0.7 && Math.abs(plants[i + 1] - y) < 1.5) top = Math.max(top, 0.5);
    return top;
  };
}
for (const f of readdirSync(dir)) if (/^0-\d+-\d+\.bin$/.test(f)) tiles.set(f.slice(2, -4), load(f.slice(0, -4)));

/** How far something drawn stands over feet at y: 0 on open floor. */
export function drawnOver(x: number, z: number, y: number): number {
  const [ox, oz] = tileOrigin(0, 0, 0);
  return tiles.get(`${Math.floor((x - ox) / LEAF)}-${Math.floor((z - oz) / LEAF)}`)?.(x, z, y) ?? 0;
}
