/** Walking in through a door and back out, for tools/check-interiors.ts. */
import { readFileSync } from 'node:fs';
import type { Campus } from '../bake/main.ts';
import type { LoadedLeaf } from '../app/tiles.ts';
import type { Walk } from '../app/walk.ts';
import { GROUND_CELL, LEAF, RAISE_CELL, tileOrigin, tilesAcross } from '../shared/format.ts';

export interface Visit {
  id: string;
  building: string;
  /** Open ground first, the far end of the room last. */
  walk: [number, number][];
  floor: number;
  /** Open to the sky or under a very high roof at the far end. */
  open?: boolean;
  /** Height to start from, where the first point is on a deck and not on the ground. */
  from?: number;
}
export const visits = JSON.parse(readFileSync(new URL('interiors.json', import.meta.url), 'utf8')) as Visit[];

const EYE = 1.55,
  ARM = 3.4;

/** A way on foot from one point to another round whatever stands between, on a 0.4 m grid. */
function find(walk: Walk, [ax, az]: readonly [number, number], [bx, bz]: readonly [number, number], y0: number) {
  const D = 0.4,
    key = (i: number, j: number) => i * 4096 + j,
    I = Math.round((bx - ax) / D),
    J = Math.round((bz - az) / D),
    room = 30,
    seen = new Map<number, { i: number; j: number; y: number; from: number }>([[key(2000, 2000), { i: 0, j: 0, y: y0, from: -1 }]]),
    queue = [key(2000, 2000)];
  let best = queue[0]!,
    left = Infinity;
  for (let q = 0; q < queue.length; q++) {
    const k = queue[q]!,
      c = seen.get(k)!,
      d = Math.hypot(I - c.i, J - c.j);
    if (d < left) [left, best] = [d, k];
    if (d < 1) break;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const [i, j] = [c.i + di, c.j + dj],
        n = key(i + 2000, j + 2000);
      if (seen.has(n) || i < Math.min(0, I) - room || i > Math.max(0, I) + room || j < Math.min(0, J) - room || j > Math.max(0, J) + room) continue;
      const [x, z] = [ax + c.i * D, az + c.j * D],
        [tx, tz] = [ax + i * D, az + j * D];
      let p = { x, z, y: c.y },
        fell = false;
      for (let s = 1; s <= 4; s++) {
        const m = walk.move(p.x, p.z, x + ((tx - x) * s) / 4, z + ((tz - z) * s) / 4, p.y),
          y = walk.floor(m.x, m.z, m.y) ?? m.y;
        fell ||= p.y - y > 0.45;
        p = { x: m.x, z: m.z, y };
      }
      if (fell || Math.hypot(p.x - tx, p.z - tz) > 0.04) continue;
      seen.set(n, { i, j, y: p.y, from: k });
      queue.push(n);
    }
  }
  const path: [number, number][] = [];
  for (let k = best; k >= 0; k = seen.get(k)!.from) path.unshift([ax + seen.get(k)!.i * D, az + seen.get(k)!.j * D]);
  return { path, left: left * D };
}

/** Walks from point to point, finding its way in 0.4 m strides. Says where it stuck, or the height at the end and the steepest drop. */
function follow(walk: Walk, pts: readonly (readonly [number, number])[], y0: number) {
  let [x, z] = pts[0]!,
    y = y0,
    drop = 0,
    edge = [0, 0];
  for (const target of pts.slice(1)) {
    const way = find(walk, [x, z], target, y);
    for (const [tx, tz] of way.path.slice(1))
      for (let i = 0; i < 16; i++) {
        const d = Math.hypot(tx - x, tz - z);
        if (d < 0.03) break;
        const r = walk.move(x, z, x + ((tx - x) / d) * Math.min(d, 0.05), z + ((tz - z) / d) * Math.min(d, 0.05), y);
        [x, z] = [r.x, r.z];
        const to = walk.floor(x, z, r.y) ?? r.y;
        if (y - to > drop) [drop, edge] = [y - to, [x, z]];
        y = to;
      }
    if (Math.hypot(target[0] - x, target[1] - z) > 0.7) return { stuck: [x, z, y].map((v) => +v.toFixed(1)), y, drop, edge };
  }
  return { y, drop, edge, at: [x, z] as [number, number] };
}

export function visit(walk: Walk, v: Visit): string[] {
  const faults: string[] = [],
    start = walk.ground(...v.walk[0]!)!,
    into = follow(walk, v.walk, walk.surfaceBelow(...v.walk[0]!, (v.from ?? start) + 0.8)!),
    [x, z] = into.at ?? v.walk.at(-1)!;
  if (into.stuck) faults.push(`stuck going in at ${into.stuck}`);
  else {
    if (Math.abs(into.y - v.floor) > 0.12) faults.push(`floor is ${into.y.toFixed(2)}, not ${v.floor}`);
    if (!v.open && walk.ceiling(x, z, into.y + 1.9, into.y + 25) === null) faults.push('no ceiling');
    const back = follow(walk, [...v.walk].reverse(), into.y);
    if (back.stuck) faults.push(`stuck coming out at ${back.stuck}`);
    for (const { drop, edge } of [into, back]) if (drop > 0.45) faults.push(`falls ${drop.toFixed(2)} m at ${edge.map((v) => v.toFixed(1))}`);
    let near = 0;
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6,
        c = walk.clipCamera(x, into.y + EYE, z, x + Math.cos(a) * ARM, into.y + EYE + 0.9, z + Math.sin(a) * ARM);
      if (c.dist < 0.8) near++;
      const top = walk.ceiling(x, z, into.y + 1.9, into.y + 25);
      if (top !== null && c.y > top - 0.05) faults.push(`camera above the ceiling at ${(a * 57.3).toFixed(0)} degrees`);
    }
    if (near > 6) faults.push(`camera is pressed against the walker in ${near} of 12 directions`);
  }
  return faults;
}

/** The collision of a campus just assembled in memory, without its kerbs. */
export function leavesOf(c: Campus): Map<string, LoadedLeaf> {
  const n = LEAF / GROUND_CELL + 1,
    m = tilesAcross(0),
    [wx, wz] = tileOrigin(0, 0, 0),
    parts = Array.from({ length: m * m }, () => ({ walls: [] as number[], floors: [] as number[] }));
  const over = (xs: number[], zs: number[], f: (l: (typeof parts)[0]) => void) => {
    const at = (v: number, w: number) => Math.max(0, Math.min(m - 1, Math.floor((v - w) / LEAF)));
    for (let j = at(Math.min(...zs) - 1, wz); j <= at(Math.max(...zs) + 1, wz); j++)
      for (let i = at(Math.min(...xs) - 1, wx); i <= at(Math.max(...xs) + 1, wx); i++) f(parts[j * m + i]!);
  };
  const { walls, floors } = c.builder;
  for (let i = 0; i < walls.length; i += 6) over([walls[i]!, walls[i + 2]!], [walls[i + 1]!, walls[i + 3]!], (l) => l.walls.push(...walls.slice(i, i + 6)));
  for (let i = 0; i < floors.length; ) {
    const end = i + 2 + floors[i]! * 2,
      f = floors.slice(i, end),
      xy = f.slice(2);
    over(xy.filter((_, k) => k % 2 === 0), xy.filter((_, k) => k % 2 === 1), (l) => l.floors.push(...f));
    i = end;
  }
  const out = new Map<string, LoadedLeaf>();
  parts.forEach((p, k) => {
    const [ix, iz] = [k % m, Math.floor(k / m)],
      heights = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) heights[j * n + i] = c.terrain.index(ix * (n - 1) + i, iz * (n - 1) + j);
    out.set(`0-${ix}-${iz}`, {
      ix,
      iz,
      shrubs: new Float32Array(),
      collision: { heights, raise: new Uint8Array((LEAF / RAISE_CELL) ** 2), walls: new Float32Array(p.walls), floors: new Float32Array(p.floors) },
    });
  });
  return out;
}
