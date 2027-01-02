/** Draws down data/world.json to what the campus map needs and writes app/campus-map.json: node tools/campus-map.ts */
import { writeFileSync } from 'node:fs';
import { loadWorld } from '../map/bake/world.ts';

const world = loadWorld(),
  /** The campus with a little of its surroundings, in metres. */
  AREA = { x0: -960, z0: -1420, x1: 1080, z1: 860 };

type P2 = [number, number];
const off = (a: P2, b: P2, p: P2) => {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t);
};
/** Douglas-Peucker. */
function thin(p: P2[], tol: number): P2[] {
  if (p.length < 3) return p;
  let far = 0,
    at = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const d = off(p[0], p[p.length - 1], p[i]);
    if (d > far) [far, at] = [d, i];
  }
  return far <= tol ? [p[0], p[p.length - 1]] : [...thin(p.slice(0, at + 1), tol).slice(0, -1), ...thin(p.slice(at), tol)];
}
const near = (p: P2[]) => p.some(([x, z]) => x > AREA.x0 && x < AREA.x1 && z > AREA.z0 && z < AREA.z1),
  /** Half metres, so whole numbers are fine enough. */
  flat = (p: P2[]) => p.flatMap(([x, z]) => [Math.round(x * 2), Math.round(z * 2)]),
  ring = (p: P2[]) => flat(thin([...p, p[0]] as P2[], 0.5).slice(0, -1));

const roads = (kinds: string[], tol: number) =>
  world.roads
    .filter((r) => kinds.includes(r.kind) && !r.tunnel && !r.underground && near(r.pts))
    .map((r) => [Math.round(r.width * 2), ...flat(thin(r.pts, tol))]);
const land = (kinds: string[]) => world.landuse.filter((l) => kinds.includes(l.kind) && near(l.poly)).map((l) => ring(l.poly));

const out = JSON.stringify({
  green: land(['grass', 'forest', 'park']),
  sport: land(['pitch', 'tennis', 'basketball', 'track']),
  water: land(['water', 'pool']),
  buildings: world.buildings.filter((b) => near(b.poly)).map((b) => ring(b.poly)),
  main: roads(['expressway', 'primary', 'secondary'], 0.8),
  local: roads(['campus', 'service'], 0.6),
  paths: roads(['footway', 'covered', 'steps', 'cycleway'], 0.6),
});
writeFileSync(new URL('../app/campus-map.json', import.meta.url), out + '\n');
console.log(`${(out.length / 1000).toFixed(0)} kB`);
