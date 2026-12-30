import { createHash } from 'node:crypto';
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { deflateRawSync } from 'node:zlib';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { GROUND_CELL, LEAF, posStep, RAISE_CELL, tileOrigin, tileSize, type NodeEntry, type TileHeader } from '../shared/format.ts';
import { PLANT_FLOATS } from '../shared/flora.ts';
import { GroundShapes, type SharedGroundShapes } from './ground.ts';
import { Occluders } from './occluders.ts';
import { graft, type Verge } from './streets/verge.ts';
import { Terrain } from './terrain.ts';
import { Blob, encodeMesh, groundMesh, originOf, solidAO } from './tiles.ts';

export interface SharedLod {
  pos: { a: Float32Array };
  nrm: { a: Float32Array };
  col: { a: Uint32Array };
}
export interface TileJob {
  kind: 'tile';
  id: number;
  level: number;
  ix: number;
  iz: number;
  tris: Uint32Array;
  pick?: { walls: Float32Array; floors: Float32Array; shrubs: Float32Array };
  /** Ground raised to the kerbs, leaf tiles only. */
  verge?: Verge;
}
export type WorkerMsg = TileJob | { kind: 'release'; level: number } | null;
export interface TileResult {
  id: number;
  file: Uint8Array;
  y0: number;
  y1: number;
  b: NodeEntry['b'];
  tris: number;
  v: string;
}
export interface WorkerInit {
  terrainBuf: SharedArrayBuffer;
  spansBuf: SharedArrayBuffer;
  shadeBuf: SharedArrayBuffer;
  lidsBuf: SharedArrayBuffer;
  lods: { pos: SharedArrayBuffer; nrm: SharedArrayBuffer; col: SharedArrayBuffer }[];
  shapes: SharedGroundShapes;
}

/** Kerb tops and verges above the walked heights, sampled at cell centres. */
function raise(terrain: Terrain, verge: Verge | undefined, ix: number, iz: number) {
  const n = LEAF / RAISE_CELL,
    out = new Uint8Array(n * n);
  if (!verge) return out;
  const [ox, oz] = tileOrigin(0, ix, iz),
    { pos, idx } = verge;
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3],
      xs = [a, b, c].map((v) => (pos[v] - ox) / RAISE_CELL - 0.5),
      zs = [a, b, c].map((v) => (pos[v + 2] - oz) / RAISE_CELL - 0.5),
      area = (xs[1] - xs[0]) * (zs[2] - zs[0]) - (xs[2] - xs[0]) * (zs[1] - zs[0]);
    if (Math.abs(area) < 1e-9) continue;
    for (let j = Math.max(0, Math.ceil(Math.min(...zs))); j <= Math.min(n - 1, Math.floor(Math.max(...zs))); j++)
      for (let i = Math.max(0, Math.ceil(Math.min(...xs))); i <= Math.min(n - 1, Math.floor(Math.max(...xs))); i++) {
        const v = ((i - xs[0]) * (zs[2] - zs[0]) - (xs[2] - xs[0]) * (j - zs[0])) / area,
          w = ((xs[1] - xs[0]) * (j - zs[0]) - (i - xs[0]) * (zs[1] - zs[0])) / area;
        if (v < 0 || w < 0 || v + w > 1) continue;
        const y = pos[a + 1] * (1 - v - w) + pos[b + 1] * v + pos[c + 1] * w,
          up = Math.round((y - terrain.at(ox + (i + 0.5) * RAISE_CELL, oz + (j + 0.5) * RAISE_CELL)) * 100);
        out[j * n + i] = Math.max(out[j * n + i], Math.min(255, up));
      }
  }
  return out;
}

function collision(
  terrain: Terrain,
  blob: Blob,
  ix: number,
  iz: number,
  pick: { walls: Float32Array; floors: Float32Array; shrubs: Float32Array },
  verge: Verge | undefined,
) {
  const n = LEAF / GROUND_CELL + 1,
    h = new Float32Array(n * n),
    i0 = ix * (n - 1),
    j0 = iz * (n - 1);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = terrain.index(i0 + i, j0 + j);
  return {
    heightOff: blob.add(h).off,
    raiseOff: blob.add(raise(terrain, verge, ix, iz)).off,
    wallOff: blob.add(pick.walls).off,
    wallCount: pick.walls.length / 6,
    floorOff: blob.add(pick.floors).off,
    floorLen: pick.floors.length,
    shrubOff: blob.add(pick.shrubs).off,
    shrubCount: pick.shrubs.length / PLANT_FLOATS,
  };
}

export function encodeTile(
  job: TileJob,
  terrain: Terrain,
  occ: Occluders,
  shapes: GroundShapes,
  lod: SharedLod,
): TileResult {
  const { level, ix, iz, tris, pick } = job;
  const blob = new Blob(),
    origin = originOf(level, ix, iz),
    g = graft(groundMesh(terrain, level, ix, iz), job.verge);
  const header: TileHeader = {
    solid: tris.length ? encodeMesh(blob, lod, tris, origin, posStep(level), {
          ao: solidAO(occ),
          covered: (x, y, z) => occ.covered(x, y, z),
          ground: (x, z) => terrain.at(x, z),
        }) : null,
    ground: encodeMesh(blob, g, g.idx.a.slice(0, g.idx.n), origin, posStep(level), null),
    tex: blob.add(shapes.texture(level, ix, iz, terrain, occ)),
    kinds: blob.add(shapes.kinds(level, ix, iz)),
  };
  if (level === 0 && pick) header.collision = collision(terrain, blob, ix, iz, pick, job.verge);
  // Deflate level 6 is ~4x faster than level 9 with ~1.2% larger payload and remains byte-identical across runs.
  const file = Uint8Array.from(deflateRawSync(blob.finish(header), { level: 6 }));
  const v = createHash('sha1').update(file).digest('hex').slice(0, 10);
  let y0 = Infinity,
    y1 = -Infinity;
  const P = lod.pos.a,
    [ox, oz] = tileOrigin(level, ix, iz),
    S = tileSize(level),
    b: NodeEntry['b'] = [ox, oz, ox + S, oz + S];
  for (let i = 0; i < tris.length; i++) {
    const px = P[tris[i] * 3],
      py = P[tris[i] * 3 + 1],
      pz = P[tris[i] * 3 + 2];
    if (px < b[0]) b[0] = Math.floor(px);
    if (pz < b[1]) b[1] = Math.floor(pz);
    if (px > b[2]) b[2] = Math.ceil(px);
    if (pz > b[3]) b[3] = Math.ceil(pz);
    if (py < y0) y0 = py;
    if (py > y1) y1 = py;
  }
  for (let i = 1; i < g.pos.n; i += 3) {
    const gy = g.pos.a[i];
    if (gy < y0) y0 = gy;
    if (gy > y1) y1 = gy;
  }
  return { id: job.id, file, y0: Math.floor(y0), y1: Math.ceil(y1), b, tris: tris.length / 3 + g.idx.n / 3, v };
}

if (!isMainThread) {
  await MeshoptEncoder.ready;
  await MeshoptSimplifier.ready;
  const init = workerData as WorkerInit;
  const terrain = new Terrain(init.terrainBuf);
  const occ = new Occluders(terrain, { spans: init.spansBuf, shade: init.shadeBuf, lids: init.lidsBuf });
  const shapes = new GroundShapes(init.shapes);
  const lods: (SharedLod | null)[] = init.lods.map((l) => ({
    pos: { a: new Float32Array(l.pos) },
    nrm: { a: new Float32Array(l.nrm) },
    col: { a: new Uint32Array(l.col) },
  }));
  parentPort!.on('message', (msg: WorkerMsg) => {
    if (!msg) {
      parentPort!.close();
      return;
    }
    if (msg.kind === 'release') {
      lods[msg.level] = null;
      return;
    }
    const res = encodeTile(msg, terrain, occ, shapes, lods[msg.level]!);
    parentPort!.postMessage(res, [res.file.buffer as ArrayBuffer]);
  });
}
