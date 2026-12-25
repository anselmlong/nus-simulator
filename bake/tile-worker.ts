import { createHash } from 'node:crypto';
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { deflateRawSync } from 'node:zlib';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { GROUND_CELL, LEAF, posStep, tileOrigin, tileSize, type NodeEntry, type TileHeader } from '../shared/format.ts';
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
  lods: { pos: SharedArrayBuffer; nrm: SharedArrayBuffer; col: SharedArrayBuffer }[];
  shapes: SharedGroundShapes;
}

function collision(
  terrain: Terrain,
  blob: Blob,
  ix: number,
  iz: number,
  pick: { walls: Float32Array; floors: Float32Array; shrubs: Float32Array },
) {
  const n = LEAF / GROUND_CELL + 1,
    h = new Float32Array(n * n),
    i0 = ix * (n - 1),
    j0 = iz * (n - 1);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = terrain.index(i0 + i, j0 + j);
  return {
    heightOff: blob.add(h).off,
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
    solid: tris.length ? encodeMesh(blob, lod, tris, origin, posStep(level), solidAO(occ)) : null,
    ground: encodeMesh(blob, g, g.idx.a.slice(0, g.idx.n), origin, posStep(level), null),
    tex: blob.add(shapes.texture(level, ix, iz, terrain, occ)),
    kinds: blob.add(shapes.kinds(level, ix, iz)),
  };
  if (level === 0 && pick) header.collision = collision(terrain, blob, ix, iz, pick);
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
  const occ = new Occluders(terrain, { spans: init.spansBuf, shade: init.shadeBuf });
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
