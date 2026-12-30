/**
 * Walks in through every door in tools/interiors.json and back out with the app's own Walk class, on the baked campus:
 * node tools/check-interiors.ts [part of an id]. It fails when the walker sticks, falls or climbs, when there is no
 * ceiling at the far end, or when the third-person camera ends up outside the room or pressed against the walker.
 *   --fresh x,z,radius   assemble the modules there in memory and walk those, without a bake
 */
import { Walk } from '../app/walk.ts';
import { assemble } from '../bake/main.ts';
import { bakedLeaves } from './baked.ts';
import { leavesOf, visit, visits } from './visits.ts';

const args = process.argv.slice(2),
  k = args.indexOf('--fresh'),
  box = k < 0 ? null : (args.splice(k, 2)[1]!.split(',').map(Number) as [number, number, number]),
  walk = new Walk({ leaves: box ? leavesOf(await assemble(box)) : bakedLeaves() });
let bad = 0;
for (const v of visits) {
  const [x, z] = v.walk.at(-1)!;
  if ((args[0] && !v.id.includes(args[0])) || (box && Math.max(Math.abs(x - box[0]), Math.abs(z - box[1])) > box[2])) continue;
  const faults = visit(walk, v);
  console.log(faults.length ? 'FAIL' : 'ok  ', v.id, faults.join('; '));
  if (faults.length) bad++;
}
process.exitCode = bad ? 1 : 0;
