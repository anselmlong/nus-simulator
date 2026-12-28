/**
 * Walks every mapped footpath and flight of steps on the baked campus with the app's own Walk class:
 * node tools/check-paths.ts. A path counts as blocked when no try from either end, on the ground or on a deck above
 * it, gets through. Paths that stop at a building are listed apart: most of them lead to a door.
 * With --json every path that does not get through is printed as one line of JSON, with the walls it stopped at.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import type { LoadedLeaf } from '../app/tiles.ts';
import { Walk } from '../app/walk.ts';
import { inside, ringDist, segDist, type P2 } from '../bake/geom.ts';
import { loadWorld } from '../bake/world.ts';
import { GROUND_CELL, LEAF, RAISE_CELL, type TileHeader } from '../shared/format.ts';

const dir = new URL('../public/campus/', import.meta.url),
  leaves = new Map<string, LoadedLeaf>();
for (const name of readdirSync(dir)) {
  const at = /^0-(\d+)-(\d+)\.bin$/.exec(name);
  if (!at) continue;
  const b = Uint8Array.from(inflateRawSync(readFileSync(new URL(name, dir)))),
    base = 4 + new DataView(b.buffer).getUint32(0, true),
    c = (JSON.parse(new TextDecoder().decode(b.subarray(4, base))) as TileHeader).collision!,
    f = (o: number, k: number) => new Float32Array(b.slice(base + o, base + o + k * 4).buffer);
  leaves.set(`0-${at[1]}-${at[2]}`, {
    ix: +at[1],
    iz: +at[2],
    shrubs: new Float32Array(),
    collision: {
      heights: f(c.heightOff, (LEAF / GROUND_CELL + 1) ** 2),
      raise: b.slice(base + c.raiseOff, base + c.raiseOff + (LEAF / RAISE_CELL) ** 2),
      walls: f(c.wallOff, c.wallCount * 6),
      floors: f(c.floorOff, c.floorLen),
    },
  });
}

const walk = new Walk({ leaves }),
  world = loadWorld(),
  STEP = 0.1,
  REACH = 0.5;
let metres = 0;

/** Null when the far end is reached, else where the walker stuck and the height of the feet. */
function follow(pts: P2[], y: number): [number, number, number] | null {
  let [x, z] = pts[0];
  for (const [tx, tz] of pts.slice(1)) {
    let best = Infinity,
      still = 0;
    for (;;) {
      const d = Math.hypot(tx - x, tz - z);
      if (d < REACH) break;
      if (d > best - 0.005) {
        if (++still > 40) return [x, z, y];
      } else {
        best = d;
        still = 0;
      }
      const r = walk.move(x, z, x + ((tx - x) / d) * STEP, z + ((tz - z) / d) * STEP, y);
      metres += Math.hypot(r.x - x, r.z - z);
      [x, z] = [r.x, r.z];
      y = walk.floor(x, z, r.y) ?? r.y;
    }
  }
  return null;
}

/** Walls that stop feet at `y` within reach of a point: x0, z0, x1, z1, bottom, top. */
function wallsAt([x, z, y]: readonly number[]): number[][] {
  const out: number[][] = [];
  for (const l of leaves.values())
    for (let i = 0, W = l.collision.walls; i < W.length; i += 6) {
      const w = [...W.subarray(i, i + 6)];
      if (w[5] > y + Walk.STEP && w[4] < y + Walk.TALL && segDist(x, z, [w[0], w[1]], [w[2], w[3]]) < Walk.RADIUS + 0.15) out.push(w.map((v) => +v.toFixed(2)));
    }
  return [...new Map(out.map((w) => [`${w}`, w])).values()];
}

const json = process.argv.includes('--json');
let paths = 0,
  atBuilding = 0;
const blocked: string[] = [];
for (const r of world.roads) {
  if (!['footway', 'covered', 'cycleway', 'steps'].includes(r.kind) || r.tunnel || r.underground || r.indoor || r.bridge) continue;
  if (!r.pts.every(([x, z]) => walk.loaded(x, z))) continue;
  paths++;
  const stuck: [number, number, number][] = [];
  const through = [r.pts, [...r.pts].reverse()].some((pts) => {
    const g = walk.ground(...pts[0])!;
    return [g, walk.surfaceBelow(...pts[0], g + 7)!].some((y) => {
      const at = follow(pts, y);
      if (at) stuck.push(at);
      return !at;
    });
  });
  if (through) continue;
  const building = world.buildings.find((b) => stuck.some(([x, z]) => inside(b.poly, x, z) || ringDist(b.poly, x, z) < 1));
  if (json) console.log(JSON.stringify({ id: r.id, kind: r.kind, building: building?.id, name: building?.name, pts: r.pts, stuck: stuck.map((p) => ({ p, walls: wallsAt(p) })) }));
  if (building) atBuilding++;
  else blocked.push(`${r.id} ${r.kind} at ${stuck[0].map((v) => v.toFixed(1)).join(', ')}`);
}
if (!json) console.log(`${paths} paths, ${(metres / 1000).toFixed(1)} km walked, ${atBuilding} stop at a building, ${blocked.length} blocked in the open`);
if (!json) console.log(blocked.join('\n'));
