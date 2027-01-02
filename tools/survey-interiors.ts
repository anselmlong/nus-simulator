/**
 * How much of each building a visitor can walk into: node tools/survey-interiors.ts [min m2] [id or name part]
 * Floods a half-metre grid from the open ground round every footprint with the app's own Walk class, and counts the
 * cells inside the footprint that have a slab overhead, by floor level. Areas under 12 m2 are doorsteps and are left out.
 */
import { Walk } from '../map/engine/walk.ts';
import { bbox, inside, ringDist } from '../map/bake/geom.ts';
import { loadWorld } from '../map/bake/world.ts';
import { bakedLeaves } from '../map/tools/baked.ts';

const walk = new Walk({ leaves: bakedLeaves() }),
  world = loadWorld(),
  G = 0.5,
  min = Number(process.argv[2] ?? 12),
  only = process.argv[3]?.toLowerCase();

for (const b of world.buildings) {
  if (only && !`${b.id} ${b.name}`.toLowerCase().includes(only)) continue;
  const [x0, z0, x1, z1] = bbox(b.poly).map((v, i) => Math.round((v + (i < 2 ? -3 : 3)) / G)),
    seen = new Set<string>(),
    queue: [number, number, number][] = [],
    push = (i: number, j: number, y: number) => {
      const k = `${i},${j},${Math.round(y * 2)}`;
      if (!seen.has(k)) seen.add(k), queue.push([i, j, y]);
    };
  for (let i = x0; i <= x1; i++)
    for (let j = z0; j <= z1; j++) {
      const [x, z] = [i * G, j * G];
      if (i > x0 && i < x1 && j > z0 && j < z1) continue;
      if (!walk.loaded(x, z) || world.buildings.some((o) => Math.abs(o.cx - x) < 150 && Math.abs(o.cz - z) < 150 && inside(o.poly, x, z))) continue;
      push(i, j, walk.ground(x, z)!);
    }
  const area = new Map<number, number>();
  for (let q = 0; q < queue.length; q++) {
    const [i, j, y] = queue[q],
      [x, z] = [i * G, j * G];
    if (inside(b.poly, x, z) && ringDist(b.poly, x, z) > 0.6 && walk.ceiling(x, z, y + 1.9, y + 14) !== null) {
      const k = Math.round(y * 2) / 2;
      area.set(k, (area.get(k) ?? 0) + G * G);
    }
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [a, c] = [i + di, j + dj];
      if (a < x0 || a > x1 || c < z0 || c > z1 || !walk.loaded(a * G, c * G)) continue;
      const r = walk.move(x, z, a * G, c * G, y);
      if (Math.hypot(r.x - a * G, r.z - c * G) < 0.15) push(a, c, walk.floor(a * G, c * G, r.y) ?? r.y);
    }
  }
  const total = [...area.values()].reduce((s, v) => s + v, 0);
  if (total >= min) console.log(JSON.stringify({ id: b.id, name: b.name, at: [Math.round(b.cx), Math.round(b.cz)], m2: Math.round(total), levels: Object.fromEntries([...area].filter(([, v]) => v > 4).sort((p, q) => p[0] - q[0])) }));
}
