/** Walks the baked collision with the app's own Walk class: node tools/check-walk.ts */
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import type { LoadedLeaf } from '../app/tiles.ts';
import { Walk, type CoarseGround } from '../app/walk.ts';
import { GROUND_CELL, LEAF, RAISE_CELL, type TileHeader } from '../shared/format.ts';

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
      raise: b.slice(4 + n + c.raiseOff, 4 + n + c.raiseOff + (LEAF / RAISE_CELL) ** 2),
      walls: f(c.wallOff, c.wallCount * 6),
      floors: f(c.floorOff, c.floorLen),
    },
  });
}

// Synthetic coarse grid (all 12.0 m) to verify fallback over unloaded tiles.
const coarse: CoarseGround = { size: 5, heights: new Int16Array(25).fill(120) };
const walk = new Walk({ leaves }, coarse);

/** Step towards a target the way Controls does, using substepped walk.move. */
function go(from: [number, number], to: [number, number], stepLen = 0.05, startY = 10.8) {
  let [x, z] = from,
    y = walk.floor(x, z, startY)!;
  const L = Math.hypot(to[0] - x, to[1] - z),
    n = Math.max(1, Math.ceil(L / stepLen)),
    dx = (to[0] - x) / n,
    dz = (to[1] - z) / n;
  for (let i = 0; i < n; i++) {
    const r = walk.move(x, z, x + dx, z + dz, y);
    x = r.x;
    z = r.z;
    y = walk.floor(x, z, r.y) ?? r.y;
  }
  return { x, z, y, short: Math.hypot(to[0] - x, to[1] - z) };
}

let bad = 0;
const check = (name: string, ok: boolean, got: unknown) => {
  console.log(ok ? 'ok  ' : 'FAIL', name, JSON.stringify(got));
  if (!ok) bad++;
};

// 1. Slopes, stairs, kerbs, shopfront, canopy, open lawn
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

// 2. Anti-tunneling at sprint speed (1.5 m jump in a single frame straight at the ERC shopfront)
const sprint = go([-398.8, -987], [-398.8, -1000], 1.5);
check('sprint step does not tunnel through shopfront', sprint.short > 6 && sprint.z > -993, sprint);

// 3. Multi-level decks + floor rings with holes via a seam (ERC DECK = 15.3, COURTS holes)
const ercRoof = walk.land(-370, -1010, 50);
check('fly-to-walk above ERC lands on roof (not ground)', !!ercRoof && ercRoof.y > 28, ercRoof);

// ERC courtyard hole at (-398, -1056): open to sky through roof/upper slab holes, lands on DECK (15.3) or terrain
const courtLand = walk.land(-398, -1056, 50);
check(
  'floor ring hole via seam lets fly-to-walk drop into ERC courtyard (not stuck on roof)',
  !!courtLand && courtLand.y < 18,
  courtLand,
);

// 4. Fly-to-walk from INSIDE a solid building (under auditorium glass box / generic tower) slides to free spot
// Cinnamon/Tembusu or ERC auditorium core: (-360, -996) has ground ~10.7, solid dark glazing core up to T+7.2, roof at T+21.2
const insideCore = walk.isInsideBuilding(-360, -996, 10.7);
const coreLand = walk.land(-360, -996, 14);
check(
  'fly-to-walk inside solid building slides out to nearest free spot',
  insideCore && !!coreLand && !walk.isInsideBuilding(coreLand.x, coreLand.z, coreLand.y) && Math.hypot(coreLand.x + 360, coreLand.z + 996) > 2,
  { insideCore, coreLand },
);

// 5. Under open café canopy is NOT flagged as inside a building
const canopyLand = walk.land(-365, -981.5, 13.5);
check(
  'fly-to-walk under open canopy stays on terrace (not evicted)',
  !!canopyLand && Math.abs(canopyLand.y - 10.7) < 0.05 && Math.hypot(canopyLand.x + 365, canopyLand.z + 981.5) < 0.5,
  canopyLand,
);

// 6. Unloaded tile guard + coarse ground fallback (south past tile iz=4 boundary at z=-720)
const unloadedMove = walk.move(-370, -730, -370, -710, 8);
check('walk holds at unloaded tile boundary', unloadedMove.unloaded && unloadedMove.z <= -720, unloadedMove);

const coarseFallback = walk.approxGround(900, 900);
check('approxGround falls back to coarse height grid on unloaded tile', coarseFallback === 12, { coarseFallback });

// 7. Synthetic corner + exact floor-hole seam test
const synLeaves = new Map<string, LoadedLeaf>([
  [
    '0-7-9',
    {
      ix: 7,
      iz: 9,
      shrubs: new Float32Array(),
      collision: {
        heights: new Float32Array((LEAF / GROUND_CELL + 1) ** 2).fill(10),
        // Two walls forming a corner at (10, 10) with an opening to the west
        walls: new Float32Array([
          0, 10, 10, 10, 8, 15,
          10, 0, 10, 10, 8, 15,
        ]),
        // 20x20 deck at y=15 with a 6x6 hole joined by seam (20,20)<->(27,27)
        floors: new Float32Array([
          10, 15,
          20, 20, 40, 20, 40, 40, 20, 40,
          20, 20, 27, 27, 33, 27, 33, 33, 27, 33, 27, 27,
        ].slice(0, 2 + 10 * 2)),
      },
    },
  ],
]);
// Wait: include closing return vertex to (20,20) matching Builder.floor()
synLeaves.get('0-7-9')!.collision.floors = new Float32Array([
  11, 15,
  20, 20, 40, 20, 40, 40, 20, 40,
  20, 20, 27, 27, 33, 27, 33, 33, 27, 33, 27, 27, 20, 20,
]);
const synWalk = new Walk({ leaves: synLeaves });
// Push hard diagonally into corner (10, 10) from (8, 8)
let sx = 8,
  sz = 8;
for (let i = 0; i < 40; i++) {
  const r = synWalk.move(sx, sz, sx + 0.5, sz + 0.5, 10);
  sx = r.x;
  sz = r.z;
}
const stayedInside = sx < 10 - Walk.RADIUS + 0.02 && sz < 10 - Walk.RADIUS + 0.02;
// Now walk west out of the corner: must slide free immediately!
const out = synWalk.move(sx, sz, sx - 2, sz, 10);
check('corner blocks tunneling and slides free cleanly', stayedInside && out.x < sx - 1.5, { sx, sz, out });
// Exact seam point (23.5, 23.5) lies ON the seam between (20,20) and (27,27): must still be on deck y=15!
const onSeam = synWalk.surfaceBelow(23.5, 23.5, 20);
const inHole = synWalk.surfaceBelow(30, 30, 20);
const onDeck = synWalk.surfaceBelow(25, 35, 20);
check(
  'floor ring with hole seam handles seam point, hole, and deck accurately',
  onSeam === 15 && inHole === 10 && onDeck === 15,
  { onSeam, inHole, onDeck },
);

// SRC east-tip winding stair (campus/utown/src.ts, DRUM in src-frame.ts): both flights climb round the drum,
// Town Green / level 1 (9.15 m) to the Flavours court (14.4 m), then on to the roof garden (22.7 m).
{
  const c = [-360, -857.5],
    at = (a: number): [number, number] => [c[0] + 11 * Math.cos(a), c[1] + 11 * Math.sin(a)];
  const arcWalk = (a0: number, a1: number, y0: number) => {
    let [x, z] = at(a0),
      y = walk.floor(x, z, y0 + 0.3) ?? y0;
    const n = 400;
    for (let i = 1; i <= n; i++) {
      const [tx, tz] = at(a0 + ((a1 - a0) * i) / n);
      for (let k = 0; k < 4; k++) {
        const r = walk.move(x, z, x + (tx - x) / (4 - k), z + (tz - z) / (4 - k), y);
        x = r.x;
        z = r.z;
        y = walk.floor(x, z, r.y) ?? r.y;
      }
    }
    const [ex, ez] = at(a1);
    return { x, z, y, short: Math.hypot(ex - x, ez - z) };
  };
  const low = arcWalk(-1.7, -0.1, 9.15);
  check('SRC east-tip stair climbs level 1 to the Flavours court (14.4 m)', Math.abs(low.y - 14.4) < 0.2 && low.short < 0.5, low);
  const high = arcWalk(-1.7, -0.1, 14.4);
  check('SRC east-tip stair climbs the court to the roof garden (22.7 m)', Math.abs(high.y - 22.7) < 0.2 && high.short < 0.5, high);
}

process.exitCode = bad ? 1 : 0;
