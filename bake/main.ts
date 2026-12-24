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
import { Worker } from 'node:worker_threads';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import {
  LEAF,
  LEVELS,
  TREE_FLOATS,
  tileOrigin,
  tilesAcross,
  tileSize,
  WORLD,
  type AreaEntry,
  type Manifest,
  type NodeEntry,
} from '../shared/format.ts';
import { Builder, SPECIES, type BuildingModule, type Site, type TreeSpec } from './builder.ts';
import { buildGeneric, type GenericSpec } from './generic.ts';
import { bbox, clean, hash, inside, type P2, type Ring } from './geom.ts';
import { GroundShapes } from './ground.ts';
import { bridge, linkway, markings, steps, surfaces } from './linear.ts';
import { Occluders } from './occluders.ts';
import { png } from './raster.ts';
import { Terrain } from './terrain.ts';
import { encodeTile, type SharedLod, type TileJob, type TileResult, type WorkerInit } from './tile-worker.ts';
import { Blob, bucketPacked } from './tiles.ts';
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
    // Two lean workers keep peak RSS well under 1.5 GB while cutting full-bake wall time sharply.
    const maxW = Number(process.env.BAKE_WORKERS) || Math.min(2, Math.max(1, availableParallelism() - 1));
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
    for (let i = 0; i < nWorkers; i++)
      this.workers.push(new Worker(new URL('./tile-worker.ts', import.meta.url), { workerData: init, execArgv }));
  }
  async run(jobs: TileJob[], onResult: (res: TileResult) => void): Promise<void> {
    if (!jobs.length) return;
    if (!this.workers.length) {
      for (const j of jobs) onResult(encodeTile(j, this.terrain, this.occ, this.shapes, this.lods[j.level]));
      return;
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
        if (next >= jobs.length) return;
        const job = jobs[next++];
        const transfer: ArrayBuffer[] = [job.tris.buffer as ArrayBuffer];
        if (job.pick) {
          transfer.push(
            job.pick.walls.buffer as ArrayBuffer,
            job.pick.floors.buffer as ArrayBuffer,
            job.pick.shrubs.buffer as ArrayBuffer,
          );
        }
        w.postMessage(job, transfer);
      };
      for (const w of this.workers) {
        const msg = (res: TileResult) => {
          onResult(res);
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
  }
  release(level: number) {
    for (const w of this.workers) w.postMessage({ kind: 'release', level });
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
      const { offs, tris: packed } = bucketPacked(b.lods[level], level);
      b.lods[level].releaseIdx();
      const n = tilesAcross(level),
        S = tileSize(level);
      const jobs: TileJob[] = [];
      const jobCoords: [number, number][] = [];
      const slots: ({ kind: 'old'; node: NodeEntry } | { kind: 'job'; id: number })[] = [];
      for (let iz = 0; iz < n; iz++)
        for (let ix = 0; ix < n; ix++) {
          const [ox, oz] = tileOrigin(level, ix, iz);
          if (level >= levels || !touched(ox + S / 2, oz + S / 2, S / 2)) {
            slots.push({ kind: 'old', node: old!.nodes.find((q) => q.l === level && q.x === ix && q.z === iz)! });
            continue;
          }
          const id = jobs.length,
            k = iz * n + ix;
          const tris = packed.slice(offs[k], offs[k + 1]);
          const pick =
            level === 0
              ? {
                  walls: new Float32Array(leaf[k].walls),
                  floors: new Float32Array(leaf[k].floors),
                  shrubs: new Float32Array(leaf[k].shrubs),
                }
              : undefined;
          jobs.push({ kind: 'tile', id, level, ix, iz, tris, pick });
          jobCoords.push([ix, iz]);
          slots.push({ kind: 'job', id });
        }
      const meta = new Array<NodeEntry>(jobs.length);
      let lt = 0,
        lb = 0;
      await pool.run(jobs, (r) => {
        const [ix, iz] = jobCoords[r.id];
        write(`${level}-${ix}-${iz}.bin`, r.file);
        meta[r.id] = { l: level, x: ix, z: iz, y0: r.y0, y1: r.y1, bytes: r.file.length, tris: r.tris, v: r.v };
        bytes += r.file.length;
        lt += r.tris;
        lb += r.file.length;
      });
      for (const s of slots) nodes.push(s.kind === 'old' ? s.node : meta[s.id]);
      pool.release(level);
      b.lods[level].release();
      log(`level ${level}: ${jobs.length} tiles, ${(lt / 1e3).toFixed(0)}k triangles, ${(lb / 1e6).toFixed(2)} MB`);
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
  const areaNames = new Map(loadWorld().areas.map((a) => [a.id, a.name])),
    arrivals = JSON.parse(readFileSync(new URL('data/areas.json', ROOT), 'utf8')) as (Omit<AreaEntry, 'name'> & {
      name?: string;
    })[];
  const areas: AreaEntry[] = arrivals.map((a) => ({ ...a, name: a.name ?? areaNames.get(a.id) ?? a.id }));
  const gSize = 65,
    gBuf = new Int16Array(gSize * gSize);
  for (let j = 0; j < gSize; j++)
    for (let i = 0; i < gSize; i++)
      gBuf[j * gSize + i] = Math.round(
        terrain.at(WORLD.minX + (i / (gSize - 1)) * WORLD.size, WORLD.minZ + (j / (gSize - 1)) * WORLD.size) * 10,
      );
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
    areas,
    ground: { size: gSize, data: Buffer.from(gBuf.buffer).toString('base64') },
  };
  writeFileSync(new URL('manifest.json', OUT), JSON.stringify(manifest));
  log(
    `done: ${(bytes / 1e6).toFixed(2)} MB of tiles and trees, peak rss ${(process.memoryUsage().rss / 1e6).toFixed(0)} MB`,
  );
}
if (import.meta.filename === process.argv[1]) await bake();
