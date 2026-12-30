/** Railings along raised floors that people could walk off, from data/guards.json (written by tools/check-falls.ts --write). */
import { readFileSync } from 'node:fs';
import { surf, type Builder } from './builder.ts';
import { bbox, inside, segDist, type P2, type P3 } from './geom.ts';
import type { WorldData } from './world.ts';

/** Higher than this the edge only holds people back: a railing there would change a facade nobody has a photo of. */
const HIGH = 7;
const STEEL = surf('metal', '#a9adae'),
  HEIGHT = 1.1;

const FOOT = new Set(['footway', 'covered', 'cycleway', 'steps']),
  PIECE = 0.5,
  BUS = 4.2;

/** Whether a railing at this point would stand on a road, below the height of a bus, or across a path at the same level. */
function inTheWay(b: Builder, world: WorldData, [x, y, z]: P3): boolean {
  const up = Math.abs(y - b.terrain.at(x, z));
  if (up > BUS) return false;
  for (const r of world.roads) {
    if (r.tunnel || r.underground || r.indoor || r.bridge) continue;
    const foot = FOOT.has(r.kind);
    if (foot && up > 1.5) continue;
    const reach = foot ? 0.8 : r.width / 2 + 0.8;
    for (let i = 1; i < r.pts.length; i++) if (segDist(x, z, r.pts[i - 1], r.pts[i]) < reach) return true;
  }
  return false;
}

/** The floors beside a run, for telling whether the edge it guards is still there: buildings get rebuilt after guards.json. */
function floorsBy(b: Builder, run: P3[]): { ring: P2[]; y: number }[] {
  const [x0, z0, x1, z1] = bbox(run.map(([x, , z]): P2 => [x, z])),
    out: { ring: P2[]; y: number }[] = [];
  for (let i = 0; i < b.floors.length; i += 2 + b.floors[i] * 2) {
    const [n, y] = [b.floors[i], b.floors[i + 1]],
      ring = Array.from({ length: n }, (_, k): P2 => [b.floors[i + 2 + k * 2], b.floors[i + 3 + k * 2]]),
      [a, c, d, e] = bbox(ring);
    if (a < x1 + 1 && d > x0 - 1 && c < z1 + 1 && e > z0 - 1) out.push({ ring, y });
  }
  return out;
}
const ON = 0.45,
  RIM = 5;

/** Whether this edge belongs to a planter or a tree seat, which nobody rails. */
function planted(b: Builder, [x, y, z]: P3): boolean {
  for (let i = 0; i < b.shrubs.length; i += 4) {
    const d = Math.hypot(b.shrubs[i] - x, b.shrubs[i + 2] - z),
      below = y - b.shrubs[i + 1];
    // soil sits lower than the rim of a raised planter, so a rim can be further from the shrubs
    if ((d < 2.5 && Math.abs(below) < 0.8) || (d < RIM && below > 0.3 && below < 0.8)) return true;
  }
  return b.trees.some((t) => Math.hypot(t.x - x, t.z - z) < 5.5 && Math.abs((t.y ?? b.terrain.at(t.x, t.z)) - y) < 1);
}

/** The parts of a run that block nothing and still have a floor on one side. */
function clear(b: Builder, world: WorldData, run: P3[]): P3[][] {
  const out: P3[][] = [],
    floors = floorsBy(b, run),
    floor = (x: number, y: number, z: number, tol = ON) =>
      Math.abs(b.terrain.at(x, z) - y) < tol || floors.some((f) => Math.abs(f.y - y) < tol && inside(f.ring, x, z));
  let cur: P3[] = [];
  const end = () => {
    if (cur.length > 1) out.push(cur);
    cur = [];
  };
  for (let i = 1; i < run.length; i++) {
    const p = run[i - 1],
      q = run[i],
      n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[2] - p[2]) / PIECE)),
      at = (k: number) => [0, 1, 2].map((a) => p[a] + ((q[a] - p[a]) * k) / n) as unknown as P3;
    for (let k = 0; k < n; k++) {
      const [x, y, z] = at(k + 0.5),
        L = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1,
        nx = (q[2] - p[2]) / L,
        nz = -(q[0] - p[0]) / L,
        [dx, dz] = [nx * 0.35, nz * 0.35],
        [bx, bz] = [nx * 0.85, nz * 0.85];
      if (
        (!floor(x + dx, y, z + dz) && !floor(x - dx, y, z - dz)) ||
        (floor(x + bx, y, z + bz, 0.7) && floor(x - bx, y, z - bz, 0.7)) ||
        planted(b, [x, y, z])
      ) {
        end();
        continue;
      }
      if (inTheWay(b, world, at(k)) || inTheWay(b, world, at(k + 0.5)) || inTheWay(b, world, at(k + 1))) {
        end();
        continue;
      }
      if (!cur.length) cur = [at(k)];
      // stretch the last piece while the run is straight
      if (k && cur.length > 1) cur.pop();
      cur.push(at(k + 1));
    }
  }
  end();
  return out;
}

export function guards(b: Builder, world: WorldData, near: (x: number, z: number, pad?: number) => boolean): number {
  const runs = JSON.parse(readFileSync(new URL('../data/guards.json', import.meta.url), 'utf8')) as P3[][];
  let n = 0,
    metres = 0;
  for (const run of runs.filter(([[x, , z]]) => near(x, z)).flatMap((r) => clear(b, world, r))) {
    const [x, y, z] = run[0];
    const drawn = y - b.terrain.at(x, z) < HIGH;
    n++;
    for (let i = 1; i < run.length; i++) metres += Math.hypot(run[i][0] - run[i - 1][0], run[i][2] - run[i - 1][2]);
    for (let i = 1; i < run.length; i++) {
      const p = run[i - 1],
        q = run[i],
        L = Math.hypot(q[0] - p[0], q[2] - p[2]),
        out: P3 = [(q[2] - p[2]) / L, 0, -(q[0] - p[0]) / L],
        inward: P3 = [-out[0], 0, -out[2]],
        at = (t: number, h: number): P3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + h, p[2] + (q[2] - p[2]) * t];
      b.barrier([[p[0], p[2]], [q[0], q[2]]], Math.min(p[1], q[1]), Math.max(p[1], q[1]) + HEIGHT);
      if (!drawn) continue;
      for (const [h, w] of [
        [HEIGHT, 0.06],
        [0.74, 0.03],
        [0.4, 0.03],
      ])
        for (const [n, o] of [
          [out, 0.02],
          [inward, -0.02],
        ] as const) {
          const off = (v: P3): P3 => [v[0] + out[0] * o, v[1], v[2] + out[2] * o];
          b.face([off(at(0, h - w)), off(at(1, h - w)), off(at(1, h)), off(at(0, h))], n, STEEL, h === HEIGHT ? 'mid' : 'near');
        }
      const posts = Math.max(1, Math.round(L / 1.5));
      for (let k = i === 1 ? 0 : 1; k <= posts; k++) {
        const c = at(k / posts, 0);
        b.box([c[0], c[1] + HEIGHT / 2, c[2]], [0.05, HEIGHT, 0.05], STEEL, { reach: 'near' });
      }
    }
  }
  console.log(`railings: ${n} runs, ${Math.round(metres)} m`);
  return n;
}
