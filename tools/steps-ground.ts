/**
 * Writes the game's ground height (the baked Terrain: bicubic DTM + ground patches + road / path levelling + module
 * grades) at both ends of every OSM steps way, for scripts/audit_osm_steps.py:
 *   node tools/steps-ground.ts [out.json]   (default: steps-ground.json in the OS temp folder)
 * Assembles the campus around a point outside the world, so only always-built modules make geometry: ~10 s.
 */
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assemble } from '../map/bake/main.ts';
import { loadWorld } from '../map/bake/world.ts';

const out = process.argv[2] ?? join(tmpdir(), 'steps-ground.json');
const { terrain } = await assemble([1e6, 1e6, 1]);
const ends: Record<string, [number, number]> = {};
for (const r of loadWorld().roads) {
  if (r.kind !== 'steps' || r.pts.length < 2) continue;
  const a = r.pts[0],
    b = r.pts[r.pts.length - 1];
  ends[r.id] = [+terrain.at(a[0], a[1]).toFixed(2), +terrain.at(b[0], b[1]).toFixed(2)];
}
writeFileSync(out, JSON.stringify(ends));
console.log(`[steps-ground] ${Object.keys(ends).length} steps ways -> ${out}`);
