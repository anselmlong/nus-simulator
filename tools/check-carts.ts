/** Each food cart must stand clear of anything drawn, on level ground, and out of talking range of the cast. Suggests a spot if not. */
import { readFileSync } from 'node:fs';
import { CANTEENS } from '../app/passport.ts';
import type { Tiles } from '../map/engine/tiles.ts';
import { Walk } from '../map/engine/walk.ts';
import { bakedLeaves } from '../map/tools/baked.ts';
import { drawnOver } from '../map/tools/drawn.ts';

const walk = new Walk({ leaves: bakedLeaves() } as unknown as Tiles),
  people = Object.entries((JSON.parse(readFileSync(new URL('../app/people-ground.json', import.meta.url), 'utf8')) as { people: Record<string, { x: number; z: number }> }).people);

function wrong(x: number, z: number, near: number): string {
  const y = walk.surfaceBelow(x, z, near + 1);
  if (y === null) return 'no floor';
  for (const [id, p] of people) if (Math.hypot(p.x - x, p.z - z) < 7.5) return `beside ${id}`;
  // The cart itself, then the strip its customers stand on.
  for (let dx = -2; dx <= 2; dx += 0.5)
    for (let dz = -1.2; dz <= 3; dz += 0.6) {
      const f = walk.surfaceBelow(x + dx, z + dz, y + 0.6);
      if (f === null || Math.abs(f - y) > 0.3) return 'uneven';
      if (drawnOver(x + dx, z + dz, y)) return 'in something drawn';
    }
  return '';
}
let bad = 0;
for (const c of CANTEENS) {
  const { x, z, near } = c.cart,
    why = wrong(x, z, near);
  let hint = '';
  if (why) {
    bad++;
    const spots: [number, number, number][] = [];
    for (let i = -24; i <= 24; i++) for (let j = -24; j <= 24; j++) spots.push([Math.hypot(i, j), x + i, z + j]);
    const free = spots.sort((a, b) => a[0] - b[0]).filter((s) => !wrong(s[1], s[2], near)).slice(0, 6);
    hint = ` try ${free.map((s) => `${s[1]},${s[2]}`).join(' or ') || 'nothing within 24 m'}`;
  }
  console.log(`${c.name}: ${why || 'clear'}${hint}`);
}
process.exitCode = bad ? 1 : 0;
