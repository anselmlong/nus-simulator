/** Fetch, inflate and decode tiles off the main thread. Buffers come back ready for the GPU. */
import { MeshoptDecoder } from 'meshoptimizer';
import { PLANT_FLOATS } from '../shared/flora.ts';
import { GROUND_CELL, GROUND_TEX, LEAF, RAISE_CELL, VERTEX_STRIDE, type MeshHeader, type TileHeader } from '../shared/format.ts';

export interface MeshData {
  pos: Int16Array<ArrayBuffer>;
  nrm: Int8Array<ArrayBuffer>;
  col: Uint8Array<ArrayBuffer>;
  idx: Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>;
}
export interface CollisionData {
  heights: Float32Array;
  /** Kerbs and verges above the heights, centimetres. */
  raise?: Uint8Array;
  walls: Float32Array;
  floors: Float32Array;
}
export interface TileData {
  solid: MeshData | null;
  ground: MeshData;
  tex: Uint8Array<ArrayBuffer>;
  kinds: Uint8Array<ArrayBuffer>;
  collision?: CollisionData;
  shrubs?: Float32Array;
}
export type Job =
  | { id: number; url: string; kind: 'tile' }
  | { id: number; url: string; kind: 'meshes'; headers: MeshHeader[] }
  | { id: number; url: string; kind: 'floats' };
export type Reply = {
  id: number;
  error?: string;
  ms?: number;
  tile?: TileData;
  meshes?: MeshData[];
  floats?: Float32Array;
};

async function inflate(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`${url}: ${r.status}`);
  return new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
}
function section(buf: ArrayBuffer): { json: unknown; base: number } {
  const n = new DataView(buf).getUint32(0, true);
  return { json: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base: 4 + n };
}
function mesh(buf: ArrayBuffer, base: number, h: MeshHeader): MeshData {
  const n = h.vertexCount,
    v = new Uint8Array(n * VERTEX_STRIDE),
    wide = n >= 65536,
    ib = new Uint8Array(h.indexCount * (wide ? 4 : 2));
  if (n) {
    MeshoptDecoder.decodeVertexBuffer(v, n, VERTEX_STRIDE, new Uint8Array(buf, base + h.vOff, h.vLen));
    MeshoptDecoder.decodeIndexBuffer(ib, h.indexCount, wide ? 4 : 2, new Uint8Array(buf, base + h.iOff, h.iLen));
  }
  const s = new Int16Array(v.buffer),
    pos = new Int16Array(n * 4),
    nrm = new Int8Array(n * 4),
    col = new Uint8Array(n * 4),
    a = new Int8Array(v.buffer);
  for (let i = 0; i < n; i++) {
    const o = i * VERTEX_STRIDE;
    pos[i * 4] = s[i * 8];
    pos[i * 4 + 1] = s[i * 8 + 1];
    pos[i * 4 + 2] = s[i * 8 + 2];
    // The GPU reads the ground height and 6 bits of sky visibility from one number, and the drop from the spare normal byte.
    const w = s[i * 8 + 3] & 0xffff;
    pos[i * 4 + 3] = (((w & 1023) << 6) | (v[o + 11] >> 2)) - 32768;
    nrm[i * 4 + 3] = (w >> 10) * 2;
    for (let k = 0; k < 3; k++) nrm[i * 4 + k] = a[o + 8 + k];
    for (let k = 0; k < 4; k++) col[i * 4 + k] = v[o + 12 + k];
  }
  return { pos, nrm, col, idx: wide ? new Uint32Array(ib.buffer) : new Uint16Array(ib.buffer) };
}
function texture(buf: ArrayBuffer, off: number): Uint8Array<ArrayBuffer> {
  const n = GROUND_TEX,
    src = new Uint8Array(buf, off, n * n * 4),
    out = new Uint8Array(n * n * 4);
  for (let c = 0; c < 4; c++)
    for (let j = 0; j < n; j++) {
      let p = 0;
      const r = c * n * n + j * n;
      for (let i = 0; i < n; i++) {
        p = (p + src[r + i]) & 255;
        out[(j * n + i) * 4 + c] = p;
      }
    }
  return out;
}
const buffers = (m: MeshData | null | undefined) => (m ? [m.pos.buffer, m.nrm.buffer, m.col.buffer, m.idx.buffer] : []);

self.onmessage = async (e: MessageEvent<Job>) => {
  const j = e.data,
    send = (r: Reply, t: ArrayBuffer[] = []) => (self as unknown as Worker).postMessage(r, t);
  try {
    await MeshoptDecoder.ready;
    const buf = await inflate(j.url),
      t0 = performance.now();
    if (j.kind === 'floats') {
      const floats = new Float32Array(buf);
      return send({ id: j.id, floats }, [buf]);
    }
    const { json, base } = section(buf);
    if (j.kind === 'meshes') {
      const meshes = j.headers.map((h) => mesh(buf, base, h));
      return send({ id: j.id, meshes }, meshes.flatMap(buffers));
    }
    const h = json as TileHeader,
      solid = h.solid ? mesh(buf, base, h.solid) : null,
      ground = mesh(buf, base, h.ground),
      tex = texture(buf, base + h.tex.off),
      kinds = new Uint8Array(buf.slice(base + h.kinds.off, base + h.kinds.off + h.kinds.len)),
      tile: TileData = { solid, ground, tex, kinds },
      extra: ArrayBuffer[] = [];
    if (h.collision) {
      const c = h.collision,
        f = (o: number, n: number) => {
          const a = new Float32Array(buf.slice(base + o, base + o + n * 4));
          extra.push(a.buffer);
          return a;
        };
      const raise = new Uint8Array(buf.slice(base + c.raiseOff, base + c.raiseOff + (LEAF / RAISE_CELL) ** 2));
      extra.push(raise.buffer);
      tile.collision = {
        heights: f(c.heightOff, (LEAF / GROUND_CELL + 1) ** 2),
        raise,
        walls: f(c.wallOff, c.wallCount * 6),
        floors: f(c.floorOff, c.floorLen),
      };
      tile.shrubs = f(c.shrubOff, c.shrubCount * PLANT_FLOATS);
    }
    send({ id: j.id, tile, ms: performance.now() - t0 }, [...buffers(solid), ...buffers(ground), tex.buffer, kinds.buffer, ...extra]);
  } catch (err) {
    send({ id: j.id, error: String(err) });
  }
};
