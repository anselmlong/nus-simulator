/** Walks the baked collision with the app's own Walk class: node tools/check-walk.ts */
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import type { LoadedLeaf } from '../app/tiles.ts';
import { Walk } from '../app/walk.ts';
import { GROUND_CELL, LEAF, type TileHeader } from '../shared/format.ts';

const leaves = new Map<string, LoadedLeaf>();
for (const [ix, iz] of [
  [4, 2],
  [4, 3],
  [4, 4],
  [5, 3],
  [5, 2],
]) {
  const b = Uint8Array.from(
      inflateRawSync(readFileSync(new URL(`../public/campus/0-${ix}-${iz}.bin`, import.meta.url))),
    ),
    n = new DataView(b.buffer).getUint32(0, true);
  const c = (JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) as TileHeader).collision!,
    f = (o: number, k: number) => new Float32Array(b.slice(4 + n + o, 4 + n + o + k * 4).buffer);
  leaves.set(`0-${ix}-${iz}`, {
    ix,
    iz,
    shrubs: new Float32Array(),
    collision: {
      heights: f(c.heightOff, (LEAF / GROUND_CELL + 1) ** 2),
      walls: f(c.wallOff, c.wallCount * 6),
      floors: f(c.floorOff, c.floorLen),
    },
  });
}
const walk = new Walk({ leaves });
/** Step towards a target the way Controls does, 5 cm at a time. */
function go(from: [number, number], to: [number, number]) {
  let [x, z] = from,
    y = walk.floor(x, z, 10.8)!;
  const L = Math.hypot(to[0] - x, to[1] - z),
    dx = ((to[0] - x) / L) * 0.05,
    dz = ((to[1] - z) / L) * 0.05;
  for (let i = 0; i < L / 0.05; i++) {
    [x, z] = walk.resolve(x + dx, z + dz, y);
    y = walk.floor(x, z, y) ?? y;
  }
  return { x, z, y, short: Math.hypot(to[0] - x, to[1] - z) };
}
let bad = 0;
const check = (name: string, ok: boolean, got: unknown) => {
  console.log(ok ? 'ok  ' : 'FAIL', name, JSON.stringify(got));
  if (!ok) bad++;
};
const up = go([-400, -970], [-398.8, -988]);
check('lawn to café terrace by the steps (terrace is 10.7 m)', Math.abs(up.y - 10.7) < 0.05 && up.short < 0.3, up);
const tiers = go([-365, -965], [-365, -977]);
check('stone tiers are climbable', Math.abs(tiers.y - 10.7) < 0.05, tiers);
const wall = go([-398.8, -987], [-398.8, -1000]);
check('shopfront stops a walker', wall.short > 6, wall);
const under = go([-365, -977], [-365, -981.5]);
check('canopy overhead does not lift or block', Math.abs(under.y - 10.7) < 0.05 && under.short < 0.3, under);
const lawn = go([-370, -940], [-370, -900]);
check('open lawn is unobstructed', lawn.short < 0.3, lawn);
process.exitCode = bad ? 1 : 0;
