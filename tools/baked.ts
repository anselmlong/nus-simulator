/** The baked collision of every near tile, for checks that walk the campus with the app's own Walk class. */
import { readdirSync, readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import type { LoadedLeaf } from '../app/tiles.ts';
import { GROUND_CELL, LEAF, RAISE_CELL, type TileHeader } from '../shared/format.ts';

const dir = new URL('../public/campus/', import.meta.url);

export function bakedLeaves(): Map<string, LoadedLeaf> {
  const leaves = new Map<string, LoadedLeaf>();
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
  return leaves;
}
