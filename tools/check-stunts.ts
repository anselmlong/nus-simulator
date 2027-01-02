/**
 * Rides a bike off every real flight of steps with the app's own Controls and Walk, then rides at random:
 *   node tools/check-stunts.ts
 * Fails if the bike ever drops under the ground, gets stuck, or no staircase gives air. Needs a baked public/campus.
 */
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import type { Landing } from '../app/stunts.ts';
import type { LoadedLeaf } from '../map/engine/tiles.ts';
import { GROUND_CELL, LEAF, RAISE_CELL, type Manifest, type TileHeader } from '../map/shared/format.ts';

const nothing = () => {},
  target = { addEventListener: nothing, getElementById: () => null, body: { classList: { toggle: nothing } } };
Object.assign(globalThis, { window: globalThis, document: target, addEventListener: nothing, HTMLElement: class {} });
const { Controls } = await import('../app/controls.ts'),
  { Walk } = await import('../map/engine/walk.ts');

const dir = new URL('../public/campus/', import.meta.url),
  manifest = JSON.parse(readFileSync(new URL('manifest.json', dir), 'utf8')) as Manifest,
  leaves = new Map<string, LoadedLeaf>();
for (const { l, x: ix, z: iz } of manifest.nodes) {
  if (l) continue;
  const b = Uint8Array.from(inflateRawSync(readFileSync(new URL(`0-${ix}-${iz}.bin`, dir)))),
    n = new DataView(b.buffer).getUint32(0, true),
    c = (JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) as TileHeader).collision!,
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
const walk = new Walk({ leaves }),
  ctl = new Controls(target as unknown as HTMLElement, walk),
  keys = (ctl as unknown as { keys: Set<string> }).keys;
let landings: Landing[] = [],
  under = 0,
  seed = 7;
ctl.stunt.onLand = (l) => landings.push(l);
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function place(x: number, z: number, yaw: number, y: number) {
  ctl.setPose({ x, y: y + 1.62, z }, yaw, -0.1, 'walk');
  ctl.biking = true;
  keys.clear();
}
function step(dt: number) {
  ctl.update(dt);
  const g = walk.ground(ctl.pos.x, ctl.pos.z);
  if (!Number.isFinite(ctl.feet) || (g !== null && ctl.feet < g - 0.3)) {
    if (!under++) console.log('under', ctl.pos.x, ctl.pos.z, ctl.feet, g);
  }
}
/** Can it still ride at least 1.5 m some way or other? */
function free(): boolean {
  for (let i = 0; i < 200 && !ctl.grounded; i++) step(1 / 30);
  const x = ctl.pos.x,
    z = ctl.pos.z,
    y = ctl.feet;
  for (let k = 0; k < 8; k++) {
    place(x, z, (k * Math.PI) / 4, y);
    keys.add('KeyW');
    if (k > 3) ctl.jump();
    for (let i = 0; i < 45; i++) step(1 / 30);
    if (Math.hypot(ctl.pos.x - x, ctl.pos.z - z) > 1.5) return true;
  }
  return false;
}

interface Flight { id: string; pts: [number, number][]; kind: string }
const world = JSON.parse(readFileSync(new URL('../map/data/world.json', import.meta.url), 'utf8')) as { roads: Flight[] };
let flew = 0,
  clean = 0,
  ridden = 0,
  stuck = 0;
const best: string[] = [];
for (const r of world.roads) {
  if (r.kind !== 'steps' || r.pts.length < 2) continue;
  let [a, b] = [r.pts[0], r.pts[r.pts.length - 1]];
  // Not the canopy or roof above them.
  const at = (p: [number, number]) => walk.floor(...p, walk.ground(...p) ?? -Infinity),
    ga = at(a),
    gb = at(b);
  if (ga === null || gb === null || Math.abs(ga - gb) < 1.2) continue;
  if (ga < gb) [a, b] = [b, a];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]),
    dx = (b[0] - a[0]) / L,
    dz = (b[1] - a[1]) / L;
  for (const dt of [1 / 60, 1 / 30, 0.1]) {
    landings = [];
    // Back up from the top of the steps as far as a rider could.
    const back = walk.move(a[0], a[1], a[0] - dx * 16, a[1] - dz * 16, Math.max(ga, gb));
    place(back.x, back.z, Math.atan2(dx, -dz), back.y);
    if (!free()) continue; // the way starts inside something, where no rider gets to
    place(back.x, back.z, Math.atan2(dx, -dz), back.y);
    landings = [];
    keys.add('KeyW').add('ShiftLeft');
    for (let t = 0; t < 4; t += dt) step(dt);
    ridden++;
    const top = landings.reduce((m, l) => Math.max(m, l.air), 0);
    if (top >= 0.45) flew++;
    if (landings.some((l) => l.score)) clean++;
    if (dt < 0.02 && top >= 0.45) best.push(`${top.toFixed(2)}s, ${landings.map((l) => l.score || (l.clean ? 'small' : 'wobble')).join('+')} points, drop ${Math.abs(ga - gb).toFixed(1)} m at ${a.map((v) => v.toFixed(1))} going ${b.map((v) => v.toFixed(1))}`);
    if (!free()) {
      stuck++;
      console.log('stuck', r.id, ctl.pos.x.toFixed(1), ctl.pos.z.toFixed(1), ctl.feet.toFixed(1));
    }
  }
}
best.sort().reverse();
console.log(`steps: ${ridden} rides, ${flew} off the ground for 0.45 s or more, ${clean} landed clean for points, ${stuck} stuck, ${under} frames under the ground`);
console.log(best.slice(0, 12).join('\n'));

// Random riding with jumps and spins from every campus area.
let airs = 0,
  scored = 0,
  wobbles = 0,
  secs = 0;
for (const area of manifest.areas) {
  if (area.mode !== 'walk') continue;
  for (const dt of [1 / 60, 1 / 30, 0.1]) {
    landings = [];
    place(area.pos[0], area.pos[2], rnd() * 6.28, area.pos[1] - 1.62);
    for (let t = 0; t < 90; t += dt) {
      if (rnd() < dt) {
        keys.clear();
        keys.add('KeyW');
        if (rnd() < 0.7) keys.add('ShiftLeft');
        if (rnd() < 0.4) keys.add(rnd() < 0.5 ? 'KeyA' : 'KeyD');
        ctl.yaw += (rnd() - 0.5) * 2.5;
        if (rnd() < 0.4) ctl.jump();
      }
      step(dt);
      secs += dt;
    }
    airs += landings.length;
    scored += landings.filter((l) => l.score).length;
    wobbles += landings.filter((l) => !l.clean).length;
    if (!free()) {
      stuck++;
      console.log('stuck', area.id, ctl.pos.x.toFixed(1), ctl.pos.z.toFixed(1), ctl.feet.toFixed(1));
    }
  }
}
console.log(`random: ${Math.round(secs)} s, ${airs} landings, ${scored} scored, ${wobbles} wobbles, ${stuck} stuck, ${under} frames under the ground`);
process.exitCode = under || stuck || !flew ? 1 : 0;
