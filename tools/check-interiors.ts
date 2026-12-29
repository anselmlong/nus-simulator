/**
 * Walks in through every door in tools/interiors.json and back out with the app's own Walk class, on the baked campus:
 * node tools/check-interiors.ts [part of an id]. Each entry is a line of [x, z] points from open ground to the far end of
 * the room, with the floor height expected there. It fails when the walker sticks, falls or climbs, when there is no
 * ceiling at the far end, or when the third-person camera ends up outside the room or pressed against the walker.
 */
import { readFileSync } from 'node:fs';
import { Walk } from '../app/walk.ts';
import { bakedLeaves } from './baked.ts';

interface Visit {
  id: string;
  building: string;
  walk: [number, number][];
  floor: number;
  /** Open to the sky or under a very high roof at the far end. */
  open?: boolean;
}
const visits = JSON.parse(readFileSync(new URL('interiors.json', import.meta.url), 'utf8')) as Visit[],
  walk = new Walk({ leaves: bakedLeaves() }),
  EYE = 1.55,
  ARM = 3.4;
let bad = 0;

/** Walks the line in 5 cm steps. Says where it stuck, or the height at the end and the steepest single drop. */
function follow(pts: readonly (readonly [number, number])[], y0: number) {
  let [x, z] = pts[0]!,
    y = y0,
    drop = 0;
  for (const [tx, tz] of pts.slice(1)) {
    const steps = Math.ceil((Math.hypot(tx - x, tz - z) / 0.05) * 1.6);
    for (let i = 0; i < steps; i++) {
      const d = Math.hypot(tx - x, tz - z);
      if (d < 0.1) break;
      const r = walk.move(x, z, x + ((tx - x) / d) * Math.min(d, 0.05), z + ((tz - z) / d) * Math.min(d, 0.05), y);
      [x, z] = [r.x, r.z];
      const to = walk.floor(x, z, r.y) ?? r.y;
      drop = Math.max(drop, y - to);
      y = to;
    }
    if (Math.hypot(tx - x, tz - z) > 0.4) return { stuck: [x, z, y].map((v) => +v.toFixed(1)), y, drop };
  }
  return { y, drop };
}

for (const v of visits) {
  if (process.argv[2] && !v.id.includes(process.argv[2])) continue;
  const faults: string[] = [],
    start = walk.ground(...v.walk[0]!)!,
    into = follow(v.walk, walk.surfaceBelow(...v.walk[0]!, start + 0.8)!),
    [x, z] = v.walk.at(-1)!;
  if (into.stuck) faults.push(`stuck going in at ${into.stuck}`);
  else {
    if (Math.abs(into.y - v.floor) > 0.12) faults.push(`floor is ${into.y.toFixed(2)}, not ${v.floor}`);
    if (!v.open && walk.ceiling(x, z, into.y + 1.9, into.y + 25) === null) faults.push('no ceiling');
    const back = follow([...v.walk].reverse(), into.y);
    if (back.stuck) faults.push(`stuck coming out at ${back.stuck}`);
    const drop = Math.max(into.drop, back.drop);
    if (drop > 0.45) faults.push(`falls ${drop.toFixed(2)} m`);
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
  console.log(faults.length ? 'FAIL' : 'ok  ', v.id, faults.join('; '));
  if (faults.length) bad++;
}
process.exitCode = bad ? 1 : 0;
