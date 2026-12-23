/**
 * node bake/main.ts                      bake the whole campus
 * node bake/main.ts --around x,z,radius  rebake only the tiles touching that box, at every level
 * node bake/main.ts --textures           also redraw assets/ (needs ffmpeg): after changing tree species or leaf art
 *   --levels 2                         with --around: leave the coarser levels as they were, which is far quicker
 *
 * Reads data/world.json and every module under campus/, writes public/campus/: a manifest, one compressed file per
 * tile, trees and textures. Nothing here runs in the browser.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { deflateRawSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import {
  GROUND_CELL,
  LEAF,
  LEVELS,
  posStep,
  TREE_FLOATS,
  tileOrigin,
  tilesAcross,
  tileSize,
  type Manifest,
  type NodeEntry,
  type TileHeader,
} from '../shared/format.ts';
import { Builder, SPECIES, type BuildingModule, type Site, type TreeSpec } from './builder.ts';
import { buildGeneric, type GenericSpec } from './generic.ts';
import { bbox, clean, hash, inside, type P2, type Ring } from './geom.ts';
import { GroundShapes, type SharedGroundShapes } from './ground.ts';
import { bridge, linkway, markings, steps, surfaces } from './linear.ts';
import { Occluders } from './occluders.ts';
import { png } from './raster.ts';
import { Terrain } from './terrain.ts';
import { Blob, bucket, encodeMesh, groundMesh, originOf, solidAO } from './tiles.ts';
import {
  ATLAS,
  encodeTree,
  impostorAtlas,
  leafAtlas,
  noiseTexture,
  shrubMesh,
  speciesMesh,
  TREE_SPECIES,
} from './trees.ts';
import { loadWorld } from './world.ts';

const ROOT = new URL('../', import.meta.url),
  OUT = new URL('public/campus/', ROOT),
  ASSETS = new URL('assets/', ROOT);
const t0 = performance.now(),
  log = (s: string) => console.log(`${((performance.now() - t0) / 1000).toFixed(1).padStart(6)}s  ${s}`);

export interface Campus {
  builder: Builder;
  terrain: Terrain;
  occ: Occluders;
  shapes: GroundShapes;
  near(x: number, z: number, pad?: number): boolean;
}

export async function assemble(around?: [number, number, number]): Promise<Campus> {
  const world = loadWorld(),
    near = (x: number, z: number, pad = 0) =>
      !around || Math.max(Math.abs(x - around[0]), Math.abs(z - around[1])) < around[2] + pad;
  // Authors only add files under campus/<area>/. Discovery is by directory listing: there is no registry to edit.
  const modules: BuildingModule[] = [],
    specs = new Map<string, GenericSpec>();
  for (const f of readdirSync(new URL('campus/', ROOT), { recursive: true, encoding: 'utf8' })
    .filter((n) => n.endsWith('.ts'))
    .sort()) {
    const m = (await import(new URL(`campus/${f}`, ROOT).href)) as {
      default?: BuildingModule;
      specs?: Record<string, GenericSpec>;
    };
    if (m.default) modules.push(m.default);
    for (const [id, s] of Object.entries(m.specs ?? {})) {
      if (specs.has(id)) throw new Error(`two specs for ${id}`);
      specs.set(id, s);
    }
  }
  const owner = new Map<string, string>(),
    seenModules = new Set<string>(),
    defs = new Map(world.buildings.map((b) => [b.id, b])),
    roadIds = new Set(world.roads.map((r) => r.id));
  for (const m of modules) {
    if (seenModules.has(m.id)) throw new Error(`duplicate module id ${m.id}`);
    seenModules.add(m.id);
    for (const id of m.replaces) {
      if (owner.has(id)) throw new Error(`${m.id} and ${owner.get(id)} both replace ${id}`);
      if (!defs.has(id)) throw new Error(`${m.id} replaces unknown building ${id}`);
      owner.set(id, m.id);
    }
    for (const rid of m.replacesRoads ?? [])
      if (!roadIds.has(rid)) throw new Error(`${m.id} replaces unknown road ${rid}`);
  }
  // Warn when two modules' grades overlap, since application order depends on filename sort.
  const modGrades: { id: string; box: [number, number, number, number] }[] = [];
  for (const m of modules)
    for (const g of m.grades ?? []) {
      const [x0, z0, x1, z1] = bbox(g.ring),
        f = g.falloff;
      const box: [number, number, number, number] = [x0 - f, z0 - f, x1 + f, z1 + f];
      for (const prev of modGrades)
        if (prev.id !== m.id && box[0] < prev.box[2] && box[2] > prev.box[0] && box[1] < prev.box[3] && box[3] > prev.box[1])
          console.warn(`warning: overlapping grades between ${prev.id} and ${m.id}`);
      modGrades.push({ id: m.id, box });
    }
  const terrain = new Terrain(
      world.dtm,
      modules.flatMap((m) => m.grades ?? []),
      world,
    ),
    occ = new Occluders(terrain),
    builder = new Builder(occ, terrain);
  const site: Site = {
    ground: (x, z) => terrain.at(x, z),
    def: (id) => {
      const d = defs.get(id);
      if (!d) throw new Error(`no building ${id}`);
      return d;
    },
  };
  for (const m of modules)
    if (!m.replaces.length || m.replaces.some((id) => near(defs.get(id)!.cx, defs.get(id)!.cz, 60)))
      m.build(builder, site);
  let generic = 0;
  for (const d of world.buildings)
    if (!owner.has(d.id) && near(d.cx, d.cz)) {
      buildGeneric(builder, d, terrain, specs.get(d.id));
      generic++;
    }
  const ownRoads = new Set(modules.flatMap((m) => m.replacesRoads ?? []));
  for (const r of world.roads) {
    if (ownRoads.has(r.id)) continue;
    if (!r.pts.some((p) => near(p[0], p[1])) || r.tunnel || r.underground || r.indoor || r.landmark) continue;
    if (r.bridge) bridge(builder, r, terrain);
    else if (r.kind === 'steps') steps(builder, r, terrain);
    else markings(builder, r, terrain);
    if (r.kind === 'covered' || (r.kind === 'steps' && r.covered)) if (!r.bridge) linkway(builder, r, terrain);
  }
  surfaces(builder, world, terrain, near);
  // Trees: surveyed positions, minus those inside buildings or cleared by a module.
  const blocked: { ring: Ring; box: number[] }[] = [
    ...world.buildings.map((b) => b.poly),
    ...modules.flatMap((m) => m.clearTrees ?? []),
  ].map((r) => ({ ring: clean(r), box: bbox(r) }));
  for (const [x, z, r, s] of world.trees) {
    if (
      !near(x, z) ||
      blocked.some((b) => x > b.box[0] && x < b.box[2] && z > b.box[1] && z < b.box[3] && inside(b.ring, x, z))
    )
      continue;
    const k = [1.4, 1, 1.25, 0.9, 1][s]; // the survey's radii are generic; ref_01 and ref_03 show far broader crowns
    builder.tree({ x, z, radius: r * k, species: SPECIES[s] });
  }
  if (world.shrubs)
    for (let i = 0; i < world.shrubs.length; i += 4) {
      const [x, z, s] = world.shrubs.slice(i, i + 3);
      if (near(x, z)) builder.shrubs.push(x, terrain.at(x, z), z, s);
    }
  for (const t of builder.trees) occ.crown(t.x, t.z, t.radius);
  log(
    `${modules.length} modules, ${generic} generic buildings, ${builder.trees.length} trees, ${builder.lods.map((l) => l.triCount).join(' / ')} triangles per level`,
  );
  const paving = modules.flatMap((m) => m.paving ?? []);
  return { builder, terrain, occ, near, shapes: new GroundShapes(world, paving, builder.beds, new Set(owner.keys())) };
}

interface SharedLod {
  pos: { a: Float32Array };
  nrm: { a: Float32Array };
  col: { a: Uint32Array };
}
interface TileJob {
  id: number;
  level: number;
  ix: number;
  iz: number;
  tris: Uint32Array;
  pick?: { walls: Float32Array; floors: Float32Array; shrubs: Float32Array };
}
interface TileResult {
  id: number;
  file: Uint8Array;
  y0: number;
  y1: number;
  tris: number;
  v: string;
}
interface WorkerInit {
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
    shrubCount: pick.shrubs.length / 4,
  };
}

function encodeTile(
  job: TileJob,
  terrain: Terrain,
  occ: Occluders,
  shapes: GroundShapes,
  lods: SharedLod[],
): TileResult {
  const { level, ix, iz, tris, pick } = job;
  const blob = new Blob(),
    origin = originOf(level, ix, iz),
    g = groundMesh(terrain, level, ix, iz);
  const header: TileHeader = {
    solid: tris.length ? encodeMesh(blob, lods[level], tris, origin, posStep(level), solidAO(occ)) : null,
    ground: encodeMesh(blob, g, g.idx.a.slice(0, g.idx.n), origin, posStep(level), null),
    tex: blob.add(shapes.texture(level, ix, iz, terrain, occ)),
  };
  if (level === 0 && pick) header.collision = collision(terrain, blob, ix, iz, pick);
  const file = Uint8Array.from(deflateRawSync(blob.finish(header), { level: 9 }));
  const v = createHash('sha1').update(file).digest('hex').slice(0, 10);
  let y0 = Infinity,
    y1 = -Infinity;
  const P = lods[level].pos.a;
  for (let i = 0; i < tris.length; i++) {
    const py = P[tris[i] * 3 + 1];
    if (py < y0) y0 = py;
    if (py > y1) y1 = py;
  }
  for (let i = 1; i < g.pos.n; i += 3) {
    const gy = g.pos.a[i];
    if (gy < y0) y0 = gy;
    if (gy > y1) y1 = gy;
  }
  return { id: job.id, file, y0: Math.floor(y0), y1: Math.ceil(y1), tris: tris.length / 3 + g.idx.n / 3, v };
}

async function runWorker() {
  await MeshoptEncoder.ready;
  await MeshoptSimplifier.ready;
  const init = workerData as WorkerInit;
  const terrain = new Terrain(init.terrainBuf);
  const occ = new Occluders(terrain, { spans: init.spansBuf, shade: init.shadeBuf });
  const shapes = GroundShapes.fromShared(init.shapes);
  const lods: SharedLod[] = init.lods.map((l) => ({
    pos: { a: new Float32Array(l.pos) },
    nrm: { a: new Float32Array(l.nrm) },
    col: { a: new Uint32Array(l.col) },
  }));
  parentPort!.on('message', (job: TileJob | null) => {
    if (!job) {
      parentPort!.close();
      return;
    }
    const res = encodeTile(job, terrain, occ, shapes, lods);
    parentPort!.postMessage(res, [res.file.buffer as ArrayBuffer]);
  });
}

class TilePool {
  private workers: Worker[] = [];
  private terrain: Terrain;
  private occ: Occluders;
  private shapes: GroundShapes;
  private lods: SharedLod[];
  constructor(terrain: Terrain, occ: Occluders, shapes: GroundShapes, lods: SharedLod[], totalJobs: number) {
    this.terrain = terrain;
    this.occ = occ;
    this.shapes = shapes;
    this.lods = lods;
    const maxW = Number(process.env.BAKE_WORKERS) || Math.min(3, Math.max(1, availableParallelism() - 1));
    if (totalJobs < 4 || maxW <= 1) return;
    const nWorkers = Math.min(maxW, totalJobs);
    const init: WorkerInit = {
      terrainBuf: terrain.h.buffer as SharedArrayBuffer,
      spansBuf: occ.spans.buffer as SharedArrayBuffer,
      shadeBuf: occ.shade.buffer as SharedArrayBuffer,
      lods: lods.map((l) => ({
        pos: l.pos.a.buffer as SharedArrayBuffer,
        nrm: l.nrm.a.buffer as SharedArrayBuffer,
        col: l.col.a.buffer as SharedArrayBuffer,
      })),
      shapes: shapes.shared,
    };
    const execArgv = process.execArgv.filter((a) => !a.startsWith('--input-type'));
    for (let i = 0; i < nWorkers; i++) this.workers.push(new Worker(new URL(import.meta.url), { workerData: init, execArgv }));
  }
  async run(jobs: TileJob[]): Promise<TileResult[]> {
    const results = new Array<TileResult>(jobs.length);
    if (!jobs.length) return results;
    if (!this.workers.length) {
      for (const j of jobs) results[j.id] = encodeTile(j, this.terrain, this.occ, this.shapes, this.lods);
      return results;
    }
    let next = 0,
      done = 0;
    await new Promise<void>((resolve, reject) => {
      const listeners = new Map<Worker, { msg: (r: TileResult) => void; err: (e: Error) => void }>();
      const cleanup = () => {
        for (const [w, l] of listeners) {
          w.off('message', l.msg);
          w.off('error', l.err);
        }
      };
      const dispatch = (w: Worker) => {
        if (next < jobs.length) w.postMessage(jobs[next++]);
      };
      for (const w of this.workers) {
        const msg = (res: TileResult) => {
          results[res.id] = res;
          done++;
          if (done === jobs.length) {
            cleanup();
            resolve();
          } else {
            dispatch(w);
          }
        };
        const err = (e: Error) => {
          cleanup();
          reject(e);
        };
        listeners.set(w, { msg, err });
        w.on('message', msg);
        w.on('error', err);
        dispatch(w);
      }
    });
    return results;
  }
  close() {
    for (const w of this.workers) {
      w.postMessage(null);
      void w.terminate();
    }
    this.workers.length = 0;
  }
}

async function bake() {
  await MeshoptEncoder.ready;
  await MeshoptSimplifier.ready;
  const arg = process.argv.indexOf('--around'),
    around = arg > 0 ? (process.argv[arg + 1].split(',').map(Number) as [number, number, number]) : undefined;
  const c = await assemble(),
    { builder: b, terrain, occ, shapes } = c;
  // A partial bake still assembles everything, so coarse tiles stay whole; it only skips writing what cannot have changed.
  const touched = (x: number, z: number, half: number) =>
    !around || Math.max(Math.abs(x - around[0]), Math.abs(z - around[1])) < around[2] + half;
  const cap = process.argv.indexOf('--levels'),
    levels = around && cap > 0 ? Number(process.argv[cap + 1]) : LEVELS;
  const old = around ? (JSON.parse(readFileSync(new URL('manifest.json', OUT), 'utf8')) as Manifest) : null;
  if (!old) rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const write = (name: string, d: Uint8Array) => {
    writeFileSync(new URL(name, OUT), d);
    return d.length;
  };
  const nodes: NodeEntry[] = [],
    digest = createHash('sha1');
  let bytes = 0;

  // Collision and shrubs go to every leaf whose bounds they touch.
  const across = tilesAcross(0),
    leaf = Array.from({ length: across * across }, () => ({
      walls: [] as number[],
      floors: [] as number[],
      shrubs: [] as number[],
    })),
    [wx, wz] = tileOrigin(0, 0, 0);
  const over = (x0: number, z0: number, x1: number, z1: number, f: (l: (typeof leaf)[0]) => void) => {
    for (let j = Math.max(0, Math.floor((z0 - wz) / LEAF)); j <= Math.min(across - 1, (z1 - wz) / LEAF); j++)
      for (let i = Math.max(0, Math.floor((x0 - wx) / LEAF)); i <= Math.min(across - 1, (x1 - wx) / LEAF); i++)
        f(leaf[j * across + i]);
  };
  for (let i = 0; i < b.walls.length; i += 6) {
    const w = b.walls.slice(i, i + 6);
    over(Math.min(w[0], w[2]) - 1, Math.min(w[1], w[3]) - 1, Math.max(w[0], w[2]) + 1, Math.max(w[1], w[3]) + 1, (l) =>
      l.walls.push(...w),
    );
  }
  for (let i = 0; i < b.floors.length;) {
    const n = b.floors[i],
      f = b.floors.slice(i, i + 2 + n * 2),
      r: P2[] = [];
    for (let k = 0; k < n; k++) r.push([f[2 + k * 2], f[3 + k * 2]]);
    const q = bbox(r);
    over(q[0], q[1], q[2], q[3], (l) => l.floors.push(...f));
    i += 2 + n * 2;
  }
  for (let i = 0; i < b.shrubs.length; i += 4) {
    const s = b.shrubs.slice(i, i + 4);
    over(s[0], s[2], s[0], s[2], (l) => l.shrubs.push(...s));
  }

  // Encode one level at a time through a shared zero-copy worker pool to keep peak RSS well under 2 GB.
  let totalTouched = 0;
  for (let level = 0; level < levels; level++) {
    const n = tilesAcross(level),
      S = tileSize(level);
    for (let iz = 0; iz < n; iz++)
      for (let ix = 0; ix < n; ix++) {
        const [ox, oz] = tileOrigin(level, ix, iz);
        if (touched(ox + S / 2, oz + S / 2, S / 2)) totalTouched++;
      }
  }
  const pool = new TilePool(terrain, occ, shapes, b.lods, totalTouched);
  try {
    for (let level = 0; level < LEVELS; level++) {
      const parts = bucket(b.lods[level], level),
        n = tilesAcross(level),
        S = tileSize(level);
      const jobs: TileJob[] = [];
      const slots: ({ kind: 'old'; node: NodeEntry } | { kind: 'job'; id: number; ix: number; iz: number })[] = [];
      for (let iz = 0; iz < n; iz++)
        for (let ix = 0; ix < n; ix++) {
          const [ox, oz] = tileOrigin(level, ix, iz);
          if (level >= levels || !touched(ox + S / 2, oz + S / 2, S / 2)) {
            slots.push({ kind: 'old', node: old!.nodes.find((q) => q.l === level && q.x === ix && q.z === iz)! });
            continue;
          }
          const id = jobs.length;
          const raw = parts.get(iz * n + ix) ?? [];
          const pick =
            level === 0
              ? {
                  walls: new Float32Array(leaf[iz * n + ix].walls),
                  floors: new Float32Array(leaf[iz * n + ix].floors),
                  shrubs: new Float32Array(leaf[iz * n + ix].shrubs),
                }
              : undefined;
          jobs.push({ id, level, ix, iz, tris: new Uint32Array(raw), pick });
          slots.push({ kind: 'job', id, ix, iz });
        }
      const results = await pool.run(jobs);
      let lt = 0,
        lb = 0,
        cnt = 0;
      for (const s of slots) {
        if (s.kind === 'old') {
          nodes.push(s.node);
          continue;
        }
        const r = results[s.id];
        nodes.push({ l: level, x: s.ix, z: s.iz, y0: r.y0, y1: r.y1, bytes: r.file.length, tris: r.tris, v: r.v });
        write(`${level}-${s.ix}-${s.iz}.bin`, r.file);
        bytes += r.file.length;
        lt += r.tris;
        lb += r.file.length;
        cnt++;
      }
      log(`level ${level}: ${cnt} tiles, ${(lt / 1e3).toFixed(0)}k triangles, ${(lb / 1e6).toFixed(2)} MB`);
    }
  } finally {
    pool.close();
  }

  const inst = new Float32Array(b.trees.length * TREE_FLOATS);
  b.trees.forEach((t: TreeSpec, i) => {
    const s = SPECIES.indexOf(t.species);
    inst.set(
      [
        t.x,
        t.y ?? terrain.at(t.x, t.z),
        t.z,
        (t.radius / TREE_SPECIES[s].radius) * (0.92 + 0.16 * hash(t.x, t.z)),
        s,
        hash(t.z, t.x) * 6.283,
        hash(t.x, t.z, 3),
        0,
      ],
      i * TREE_FLOATS,
    );
  });
  const instB = deflateRawSync(new Uint8Array(inst.buffer), { level: 9 }),
    tb = new Blob(),
    lods: Manifest['treeMeshes']['lods'] = [];
  TREE_SPECIES.forEach((_, s) =>
    ([0, 1] as const).forEach((lod) => lods.push({ species: s, lod, header: encodeTree(tb, speciesMesh(s, lod)) })),
  );
  lods.push({ species: -1, lod: 0, header: encodeTree(tb, shrubMesh()) });
  const meshB = deflateRawSync(tb.finish({}), { level: 9 });
  digest.update(instB);
  digest.update(meshB);
  bytes += write('trees.bin', instB) + write('tree-meshes.bin', meshB);
  log(`tree meshes: ${lods.map((l) => l.header.indexCount / 3).join(', ')} triangles`);
  const webp = (name: string, w: number, h: number, d: Uint8Array, ch: 3 | 4, q: string) => {
    // lossy colour, lossless alpha
    writeFileSync(new URL('tmp.png', ASSETS), png(w, h, d, ch));
    const p = (f: string) => new URL(f, ASSETS).pathname;
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-i',
      p('tmp.png'),
      '-c:v',
      'libwebp',
      ...(q === 'lossless' ? ['-lossless', '1'] : ['-quality', q]),
      p(name),
    ]);
    rmSync(new URL('tmp.png', ASSETS));
  };
  if (process.argv.includes('--textures')) {
    const atlas = leafAtlas(),
      imp = impostorAtlas(atlas);
    webp('leaves.webp', ATLAS, ATLAS, atlas, 4, '82');
    webp('impostors.webp', imp.w, imp.h, imp.rgba, 4, '86');
    webp('noise.webp', 256, 256, noiseTexture(), 3, 'lossless');
  }
  for (const f of ['leaves.webp', 'impostors.webp', 'noise.webp']) {
    const d = readFileSync(new URL(f, ASSETS));
    digest.update(d);
    write(f, d);
  }
  const manifest: Manifest = {
    version: digest.digest('hex').slice(0, 10),
    nodes,
    trees: {
      file: 'trees.bin',
      count: b.trees.length,
      species: TREE_SPECIES.map(({ name, radius, height, extent }) => ({ name, radius, height, extent })),
    },
    treeMeshes: { file: 'tree-meshes.bin', lods },
    textures: { leaves: 'leaves.webp', impostors: 'impostors.webp', noise: 'noise.webp' },
  };
  writeFileSync(new URL('manifest.json', OUT), JSON.stringify(manifest));
  log(
    `done: ${(bytes / 1e6).toFixed(2)} MB of tiles and trees, peak rss ${(process.memoryUsage().rss / 1e6).toFixed(0)} MB`,
  );
}
if (!isMainThread) await runWorker();
else if (import.meta.filename === process.argv[1]) await bake();
