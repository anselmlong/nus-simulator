/**
 * What is drawn where a body would stand, read from the baked tiles: a slab, a wall, a bench or a planter the collision
 * does not know, and the low planting. The app's own Walk class cannot see these, so people would stand inside them.
 */
import { existsSync, readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { MeshoptDecoder } from 'meshoptimizer';
import { GROUND_KIND_TEX, GROUND_TEX, LEAF, posStep, sdfRange, tileOrigin, VERTEX_STRIDE, WORLD, type TileHeader } from '../shared/format.ts';
import { PLANT_FLOATS } from '../shared/flora.ts';

const dir = new URL('../public/campus/', import.meta.url),
  BIN = 2,
  /** A body: from above the next stair to the top of the head, and half as wide as the shoulders. */
  LOW = 0.45,
  HIGH = 1.7,
  BODY = 0.3;

/** Whether a triangle (x y z, three times) comes within BODY of the upright line from y + LOW to y + HIGH. */
function touches(t: number[], x: number, z: number, y: number): boolean {
  let poly = [t.slice(0, 3), t.slice(3, 6), t.slice(6, 9)];
  for (const [level, side] of [
    [y + LOW, 1],
    [y + HIGH, -1],
  ]) {
    const out: number[][] = [];
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length],
        a = (p[1] - level) * side,
        b = (q[1] - level) * side;
      if (a >= 0) out.push(p);
      if (a >= 0 !== b >= 0) out.push(p.map((v, k) => v + ((q[k] - v) * a) / (a - b)));
    });
    poly = out;
  }
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, , az] = poly[i],
      [bx, , bz] = poly[j],
      dx = bx - ax,
      dz = bz - az,
      k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(x - ax - dx * k, z - az - dz * k) < BODY) return true;
    if (az > z !== bz > z && x < (dx * (z - az)) / dz + ax) inside = !inside;
  }
  return inside;
}

await MeshoptDecoder.ready;
interface Leaf {
  over(x: number, z: number, y: number): boolean;
  road(x: number, z: number): { metres: number; kind: number };
}
const leaves = new Map<string, Leaf>();
/** Outside the baked campus nothing is drawn. */
const NOTHING: Leaf = { over: () => false, road: () => ({ metres: -Infinity, kind: 0 }) };

/** The drawn faces of one leaf, filed by 2 m cell. */
function load(ix: number, iz: number): Leaf {
  const b = Uint8Array.from(inflateRawSync(readFileSync(new URL(`0-${ix}-${iz}.bin`, dir)))),
    base = 4 + new DataView(b.buffer).getUint32(0, true),
    head = JSON.parse(new TextDecoder().decode(b.subarray(4, base))) as TileHeader,
    [ox, oz] = tileOrigin(0, ix, iz),
    bins = new Map<string, number[][]>(),
    c = head.collision!,
    plants = new Float32Array(b.slice(base + c.shrubOff, base + c.shrubOff + c.shrubCount * PLANT_FLOATS * 4).buffer);
  // The asphalt plane of the ground texture: signed metres to the edge of the drawn carriageway, positive on it.
  const n = GROUND_TEX,
    edge = new Uint8Array(n * n),
    kinds = b.slice(base + head.kinds.off, base + head.kinds.off + head.kinds.len);
  for (let j = 0; j < n; j++) for (let i = 0, p = 0; i < n; i++) edge[j * n + i] = p = (p + b[base + head.tex.off + j * n + i]) & 255;
  const road: Leaf['road'] = (x, z) => {
    const at = (d: number, m: number) => Math.max(0, Math.min(m - 1, Math.round((d / LEAF) * (m - 1)))),
      k = at(z - oz, GROUND_KIND_TEX) * GROUND_KIND_TEX + at(x - ox, GROUND_KIND_TEX);
    return { metres: ((edge[at(z - oz, n) * n + at(x - ox, n)] - 127.5) / 127.5) * sdfRange(0), kind: kinds[k * 2] };
  };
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
        t = [...p, ...q, ...r];
      for (let a = Math.floor((Math.min(p[0], q[0], r[0]) - BODY) / BIN); a <= Math.floor((Math.max(p[0], q[0], r[0]) + BODY) / BIN); a++)
        for (let d = Math.floor((Math.min(p[2], q[2], r[2]) - BODY) / BIN); d <= Math.floor((Math.max(p[2], q[2], r[2]) + BODY) / BIN); d++) {
          const key = `${a},${d}`;
          (bins.get(key) ?? bins.set(key, []).get(key)!).push(t);
        }
    }
  }
  const over: Leaf['over'] = (x, z, y) => {
    for (let i = 0; i < plants.length; i += PLANT_FLOATS)
      if (Math.hypot(plants[i] - x, plants[i + 2] - z) < 0.7 && Math.abs(plants[i + 1] - y) < 1.5) return true;
    return (bins.get(`${Math.floor(x / BIN)},${Math.floor(z / BIN)}`) ?? []).some((t) => touches(t, x, z, y));
  };
  return { over, road };
}
/** Leaves are read the first time they are asked about. The whole campus takes about 2 GB. */
function leaf(x: number, z: number): Leaf {
  const ix = Math.floor((x - WORLD.minX) / LEAF),
    iz = Math.floor((z - WORLD.minZ) / LEAF),
    key = `${ix}-${iz}`;
  if (!leaves.has(key)) leaves.set(key, existsSync(new URL(`0-${key}.bin`, dir)) ? load(ix, iz) : NOTHING);
  return leaves.get(key)!;
}
/** Whether a body with its feet at y would stand in something drawn. */
export const drawnOver = (x: number, z: number, y: number) => leaf(x, z).over(x, z, y);
/** Metres inside the drawn carriageway (negative: metres off it, down to -1.6) and its DRIVE_KIND. */
export const carriageway = (x: number, z: number) => leaf(x, z).road(x, z);
