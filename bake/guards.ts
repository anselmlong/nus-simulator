/** Railings along raised floors that people could walk off, from data/guards.json (written by tools/check-falls.ts --write). */
import { readFileSync } from 'node:fs';
import { surf, type Builder } from './builder.ts';
import { segDist, type P3 } from './geom.ts';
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

/** The parts of a run that block nothing. */
function clear(b: Builder, world: WorldData, run: P3[]): P3[][] {
  const out: P3[][] = [];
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
  let n = 0;
  for (const run of runs.filter(([[x, , z]]) => near(x, z)).flatMap((r) => clear(b, world, r))) {
    const [x, y, z] = run[0];
    const drawn = y - b.terrain.at(x, z) < HIGH;
    n++;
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
  return n;
}
