/**
 * Works out where people may stand and walk, from the baked collision and the road map, and writes
 * app/people-ground.json: node --max-old-space-size=2500 tools/people-ground.ts. Run it again after a bake that moves walls or roads.
 *
 * Every person gets a grid of cells they can reach from where they stand without meeting a wall, a road, a car park,
 * a tree, a hedge, anything only the drawing has, or a drop. Walkers get stretches of real footpaths that pass the same tests. Every path is then walked both
 * ways the way app/npcs.ts does it, a little to the left, and only the clean ones are kept.
 */
import { writeFileSync } from 'node:fs';
import { CAT_SPECS } from '../app/cats.ts';
import { CAST, GRID, GRID_CELL } from '../app/npc-cast.ts';
import { Walk } from '../map/engine/walk.ts';
import { loadWorld } from '../map/bake/world.ts';
import { bakedLeaves } from '../map/tools/baked.ts';
import { carriageway, drawnOver } from '../map/tools/drawn.ts';

type P2 = [number, number];
const walk = new Walk({ leaves: bakedLeaves() }),
  world = loadWorld(),
  DRIVE = new Set(['expressway', 'primary', 'secondary', 'campus', 'service']);

const segDist = (x: number, z: number, a: P2, b: P2) => {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
};
const inside = (poly: P2[], x: number, z: number) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i],
      [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
};

/** Things to keep off, filed by 16 m cell. */
const BIN = 16,
  bins = new Map<string, ((x: number, z: number) => boolean)[]>();
const file = (x0: number, z0: number, x1: number, z1: number, hit: (x: number, z: number) => boolean) => {
  for (let i = Math.floor(x0 / BIN); i <= Math.floor(x1 / BIN); i++)
    for (let j = Math.floor(z0 / BIN); j <= Math.floor(z1 / BIN); j++) {
      const k = `${i},${j}`;
      if (!bins.has(k)) bins.set(k, []);
      bins.get(k)!.push(hit);
    }
};
for (const r of world.roads) {
  if (!DRIVE.has(r.kind) || r.tunnel) continue;
  const reach = r.width / 2 + 0.5;
  for (let i = 1; i < r.pts.length; i++) {
    const a = r.pts[i - 1],
      b = r.pts[i];
    file(
      Math.min(a[0], b[0]) - reach,
      Math.min(a[1], b[1]) - reach,
      Math.max(a[0], b[0]) + reach,
      Math.max(a[1], b[1]) + reach,
      (x, z) => segDist(x, z, a, b) < reach,
    );
  }
}
for (const l of world.landuse) {
  if (!['parking', 'water', 'pool'].includes(l.kind)) continue;
  const xs = l.poly.map((p) => p[0]),
    zs = l.poly.map((p) => p[1]);
  file(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), (x, z) => inside(l.poly, x, z));
}
for (const [x, z] of world.trees as unknown as number[][])
  file(x - 1, z - 1, x + 1, z + 1, (px, pz) => Math.hypot(px - x, pz - z) < 0.8);
const keepOff = (x: number, z: number) =>
  (bins.get(`${Math.floor(x / BIN)},${Math.floor(z / BIN)}`) ?? []).some((hit) => hit(x, z));

/** Feet height at the end of a clear walk between two points, or null when something is in the way. */
function step(a: P2, b: P2, y: number): number | null {
  if (keepOff(b[0], b[1])) return null;
  const r = walk.move(a[0], a[1], b[0], b[1], y);
  if (r.unloaded || Math.hypot(r.x - b[0], r.z - b[1]) > 0.02) return null;
  const f = walk.floor(b[0], b[1], r.y);
  return f === null || Math.abs(f - y) > 0.45 || drawnOver(b[0], b[1], f) ? null : f;
}
const clear = (x: number, z: number, y: number) => {
  const [rx, rz] = walk.resolve(x, z, y);
  return Math.hypot(rx - x, rz - z) < 1e-3 && !keepOff(x, z) && !walk.isInsideBuilding(x, z, y) && !drawnOver(x, z, y);
};

/** Nearest open ground to a wished-for place. */
function open(x: number, z: number): { x: number; z: number; y: number; off: number } {
  for (let r = 0; r <= 30; r += 0.5)
    for (let k = 0; k < Math.max(1, r * 8); k++) {
      const a = (k / Math.max(1, r * 8)) * Math.PI * 2,
        px = Math.round((x + Math.cos(a) * r) * 10) / 10,
        pz = Math.round((z + Math.sin(a) * r) * 10) / 10,
        g = walk.ground(px, pz);
      if (g === null) continue;
      const y = walk.surfaceBelow(px, pz, g + 0.6)!;
      // Clear of the animals too, so the same key never has two answers.
      if (!clear(px, pz, y) || CAT_SPECS.some((c) => Math.hypot(c.x - px, c.z - pz) < 6)) continue;
      // Room for a body, and for you to stand in front of it.
      let room = 0;
      for (let i = 0; i < 8; i++) {
        const b = (i * Math.PI) / 4;
        if (step([px, pz], [px + Math.cos(b) * 1.5, pz + Math.sin(b) * 1.5], y) !== null) room++;
      }
      if (room >= 6) return { x: px, z: pz, y, off: r };
    }
  throw new Error(`no open ground near ${x},${z}`);
}

const people: Record<string, { x: number; z: number; y: number; cells: string }> = {};
for (const c of CAST) {
  if (c.y !== undefined) {
    const y = walk.surfaceBelow(c.x, c.z, c.y + 0.6),
      [rx, rz] = walk.resolve(c.x, c.z, c.y);
    if (y === null || Math.abs(y - c.y) > 0.08 || Math.hypot(rx - c.x, rz - c.z) > 0.01) throw new Error(`no floor for ${c.name}`);
    people[c.id] = { x: c.x, z: c.z, y: c.y, cells: '' };
    console.log(c.id.padEnd(12), c.x, c.z, c.y, 'indoors');
    continue;
  }
  const at = open(c.x, c.z),
    bits = new Uint8Array((GRID * GRID) / 8),
    half = GRID / 2,
    ys = new Map<number, number>([[half * GRID + half, at.y]]),
    queue = [half * GRID + half],
    pos = (k: number): P2 => [at.x + ((k % GRID) - half) * GRID_CELL, at.z + (Math.floor(k / GRID) - half) * GRID_CELL];
  while (queue.length) {
    const k = queue.pop()!;
    bits[k >> 3] |= 1 << (k & 7);
    const i = k % GRID,
      j = Math.floor(k / GRID);
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const n = (j + dj) * GRID + i + di;
      if (i + di < 0 || j + dj < 0 || i + di >= GRID || j + dj >= GRID || ys.has(n)) continue;
      const y = step(pos(k), pos(n), ys.get(k)!);
      if (y === null || walk.isInsideBuilding(...pos(n), y)) continue;
      ys.set(n, y);
      queue.push(n);
    }
  }
  people[c.id] = { x: at.x, z: at.z, y: +at.y.toFixed(2), cells: Buffer.from(bits).toString('base64') };
  console.log(c.id.padEnd(12), at.x, at.z, at.y.toFixed(2), `moved ${at.off} m, ${ys.size} cells`);
}

/** Where to land beside each animal: open ground 2.5 m off, on the same level. */
const beside: Record<string, [number, number, number]> = {};
for (const c of CAT_SPECS) {
  const y = walk.surfaceBelow(c.x, c.z, walk.ground(c.x, c.z)! + 6)!,
    [rx, rz] = walk.resolve(c.x, c.z, y);
  if (Math.hypot(rx - c.x, rz - c.z) > 0.1 || walk.isInsideBuilding(c.x, c.z, y)) console.log('CAT IN WALL', c.name);
  if (drawnOver(c.x, c.z, y)) console.log('ANIMAL IN SOMETHING DRAWN', c.name);
  let best: [number, number, number] | null = null;
  for (const d of [2.5, 2, 3, 1.5])
    for (let k = 0; k < 12 && !best; k++) {
      const a = c.yaw + ((k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI) / 6,
        p: P2 = [c.x + Math.sin(a) * d, c.z + Math.cos(a) * d],
        f = step([c.x, c.z], p, y);
      if (f !== null && clear(...p, f)) best = [+p[0].toFixed(1), +p[1].toFixed(1), +f.toFixed(2)];
    }
  if (!best) throw new Error(`nowhere to stand beside ${c.name}`);
  beside[c.id] = best;
  console.log(c.name.padEnd(10), 'y', y.toFixed(2), 'beside', best.join(' '));
}

/** Footpath stretches: sampled every half metre, cut wherever a walker could not go. */
let runs: [number, number, number][][] = [];
for (const r of world.roads) {
  if (!['footway', 'covered', 'cycleway'].includes(r.kind) || r.tunnel) continue;
  let run: [number, number, number][] = [];
  const cut = () => {
    if (run.length > 8) runs.push(run);
    run = [];
  };
  for (let i = 1; i < r.pts.length; i++) {
    const a = r.pts[i - 1],
      b = r.pts[i],
      n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const x = a[0] + ((b[0] - a[0]) * k) / n,
        z = a[1] + ((b[1] - a[1]) * k) / n,
        last = run[run.length - 1];
      let y = last ? step([last[0], last[1]], [x, z], last[2]) : null;
      if (last && y === null) cut();
      if (!run.length) {
        const g = walk.ground(x, z);
        y = g === null ? null : walk.floor(x, z, g);
        if (y === null || !clear(x, z, y)) continue;
      } else if (walk.isInsideBuilding(x, z, y!)) {
        cut();
        continue;
      }
      run.push([x, z, y!]);
    }
  }
  cut();
}
/** Join stretches that meet, so people walk somewhere instead of up and down one path. */
const canJoin = (p: [number, number, number], q: [number, number, number]) => {
  const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
  return d <= 1 && Math.abs(p[2] - q[2]) <= 0.4 && (d < 0.01 || step([p[0], p[1]], [q[0], q[1]], p[2]) !== null);
};
runs.sort((a, b) => b.length - a.length);
for (let i = 0; i < runs.length; i++)
  for (let j = i + 1; j < runs.length; j++) {
    const a = runs[i],
      b = runs[j];
    if (a.length + b.length > 700) continue;
    const head = a[0],
      tail = a[a.length - 1],
      joined = canJoin(tail, b[0])
        ? [...a, ...b]
        : canJoin(tail, b[b.length - 1])
          ? [...a, ...b.toReversed()]
          : canJoin(head, b[b.length - 1])
            ? [...b, ...a]
            : canJoin(head, b[0])
              ? [...b.toReversed(), ...a]
              : null;
    if (!joined) continue;
    runs[i] = joined;
    runs.splice(j, 1);
    j = i;
  }
const thin = (run: [number, number, number][]) => {
  const keep = [run[0]];
  for (let i = 1, from = 0; i < run.length - 1; i++) {
    const a = run[from],
      c = run[i + 1];
    let bend = i + 1 - from > 24;
    for (let k = from + 1; k <= i && !bend; k++) {
      const t = (k - from) / (i + 1 - from);
      bend =
        segDist(run[k][0], run[k][1], [a[0], a[1]], [c[0], c[1]]) > 0.08 ||
        Math.abs(run[k][2] - a[2] - (c[2] - a[2]) * t) > 0.25;
    }
    if (bend) {
      keep.push(run[i]);
      from = i;
    }
  }
  keep.push(run[run.length - 1]);
  return keep;
};
runs = runs.filter((r) => r.length >= 40);
/** Middle of a carriageway, as opposed to the half metre of footpath beside it that new paths leave free. */
const roadway = (x: number, z: number) =>
  world.roads.some(
    (r) =>
      DRIVE.has(r.kind) &&
      !r.tunnel &&
      r.pts.some((p, i) => i > 0 && Math.abs(p[0] - x) < 400 && segDist(x, z, r.pts[i - 1], p) < r.width / 2),
  );
let metres = 0;
/** Null when a path walks cleanly both ways, else what went wrong. */
function trouble(p: number[]): string | null {
  for (const dir of [1, -1]) {
    const n = p.length / 3;
    let at = dir > 0 ? 0 : n - 1,
      [x, z] = [p[at * 3], p[at * 3 + 1]],
      y = walk.surfaceBelow(x, z, p[at * 3 + 2] + 0.5)!,
      still = 0,
      sinceCheck = 0;
    for (at += dir; at >= 0 && at < n; ) {
      const j = (at - dir) * 3,
        lx = p[at * 3] - p[j],
        lz = p[at * 3 + 1] - p[j + 1],
        l = Math.hypot(lx, lz) || 1,
        tx = p[at * 3] + (lz / l) * 0.35,
        tz = p[at * 3 + 1] - (lx / l) * 0.35,
        d = Math.hypot(tx - x, tz - z);
      if (d < 0.12) {
        at += dir;
        still = 0;
        continue;
      }
      const s = Math.min(d, 0.13),
        m = walk.move(x, z, x + ((tx - x) / d) * s, z + ((tz - z) / d) * s, y),
        f = walk.floor(m.x, m.z, m.y) ?? m.y;
      if (Math.abs(f - y) > 0.62) return 'drop';
      if (++still > l / 0.1 + 40) return 'stuck';
      metres += s;
      sinceCheck += s;
      [x, z, y] = [m.x, m.z, f];
      if (sinceCheck < 0.8) continue;
      sinceCheck = 0;
      if (walk.isInsideBuilding(x, z, y)) return 'indoors';
      if (roadway(x, z)) return 'road';
      if (drawnOver(x, z, y)) return 'buried';
    }
  }
  return null;
}
const all = runs.map((r) => thin(r).flatMap((p) => p.map((v) => +v.toFixed(1)))),
  failed: Record<string, number> = {},
  paths = all.filter((p) => {
    const why = trouble(p);
    if (why) failed[why] = (failed[why] ?? 0) + 1;
    return !why;
  });
for (const [name, x, z] of [
  ...CAT_SPECS.map((c): [string, number, number] => [c.name, c.x, c.z]),
  ...Object.entries(people).map(([id, p]): [string, number, number] => [id, p.x, p.z]),
  ...Object.entries(beside).map(([id, p]): [string, number, number] => [`beside ${id}`, p[0], p[1]]),
])
  if (carriageway(x, z).metres > -0.3) throw new Error(`${name} is on the road at ${x},${z}`);
console.log('nobody stands on a carriageway');
const out = JSON.stringify({ people, beside, paths });
writeFileSync(new URL('../app/people-ground.json', import.meta.url), out + '\n');
console.log(`walked ${Math.round(metres)} m; kept ${paths.length} of ${all.length} paths, ${(out.length / 1000).toFixed(0)} kB; dropped`, failed);
