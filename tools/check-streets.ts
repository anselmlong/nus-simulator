/**
 * Walks every stair, foot bridge and covered way with the app's own Walk class, and measures every deck:
 * node tools/check-streets.ts. Reads the assembled campus, so it needs no bake.
 */
import type { LoadedLeaf } from '../app/tiles.ts';
import { Walk } from '../app/walk.ts';
import { assemble } from '../bake/main.ts';
import { Builder } from '../bake/builder.ts';
import { dist2, inside, ringDist, segDist, type P2 } from '../bake/geom.ts';
import { deckAt } from '../bake/streets/decks.ts';
import { Track } from '../bake/streets/path.ts';
import { loadWorld } from '../bake/world.ts';
import { GROUND_CELL, LEAF, tileOrigin, tilesAcross, WORLD } from '../shared/format.ts';

// Remember which file put up each wall and laid each floor, to say what is in the way.
const source: number[] = [],
  names: string[] = [],
  laid: { y: number; ring: P2[]; by: string }[] = [],
  put = Builder.prototype.barrier,
  lay = Builder.prototype.floor;
Error.stackTraceLimit = 6;
const caller = () => {
  const from = (new Error().stack ?? '').split('\n').slice(3).filter((l) => !l.includes('/builder.ts') && !l.includes('/solids.ts'))[0]?.match(/at (\S+).*\/(\w[\w-]*)\.ts/);
  return from ? `${from[2]}:${from[1]}` : '?';
};
Builder.prototype.floor = function (this: Builder, ...a: Parameters<typeof lay>) {
  lay.apply(this, a);
  laid.push({ y: a[1], ring: [...a[0]] as P2[], by: caller() });
};
Builder.prototype.barrier = function (this: Builder, ...a: Parameters<typeof put>) {
  put.apply(this, a);
  const name = caller();
  if (!names.includes(name)) names.push(name);
  const id = names.indexOf(name);
  while (source.length < this.walls.length / 6) source.push(id);
};
const c = await assemble(),
  { builder: b, terrain: t } = c,
  across = tilesAcross(0),
  bins = Array.from({ length: across * across }, () => ({ walls: [] as number[], floors: [] as number[] })),
  touch = (x: number[], z: number[], pad: number, f: (l: (typeof bins)[0]) => void) => {
    const at = (v: number, o: number) => Math.max(0, Math.min(across - 1, Math.floor((v - o) / LEAF)));
    for (let j = at(Math.min(...z) - pad, WORLD.minZ); j <= at(Math.max(...z) + pad, WORLD.minZ); j++)
      for (let i = at(Math.min(...x) - pad, WORLD.minX); i <= at(Math.max(...x) + pad, WORLD.minX); i++) f(bins[j * across + i]);
  };
for (let i = 0; i < b.walls.length; i += 6) {
  const w = b.walls.slice(i, i + 6);
  touch([w[0], w[2]], [w[1], w[3]], 1, (l) => l.walls.push(...w));
}
for (let i = 0; i < b.floors.length; ) {
  const n = b.floors[i],
    f = b.floors.slice(i, i + 2 + n * 2);
  touch(
    f.filter((_, k) => k > 1 && k % 2 === 0),
    f.filter((_, k) => k > 1 && k % 2 === 1),
    0,
    (l) => l.floors.push(...f),
  );
  i += 2 + n * 2;
}
const leaves = new Map<string, LoadedLeaf>();
bins.forEach((l, k) => {
  const ix = k % across,
    iz = (k - ix) / across,
    [ox, oz] = tileOrigin(0, ix, iz),
    n = LEAF / GROUND_CELL + 1,
    heights = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) heights[j * n + i] = t.at(ox + i * GROUND_CELL, oz + j * GROUND_CELL);
  leaves.set(`0-${ix}-${iz}`, { ix, iz, shrubs: new Float32Array(), collision: { heights, walls: new Float32Array(l.walls), floors: new Float32Array(l.floors) } } as LoadedLeaf);
});
const walk = new Walk({ leaves });
function inTheWay(x: number, z: number, y: number): string {
  const out = new Set<string>();
  for (let i = 0; i < b.walls.length; i += 6) {
    const W = b.walls;
    if (Math.min(W[i], W[i + 2]) > x + 1 || Math.max(W[i], W[i + 2]) < x - 1) continue;
    if (W[i + 5] > y + Walk.STEP && W[i + 4] < y + Walk.TALL && segDist(x, z, [W[i], W[i + 1]], [W[i + 2], W[i + 3]]) < Walk.RADIUS + 0.12) out.add(names[source[i / 6]]);
  }
  return [...out].join(' ') || 'a high step';
}

/** Follow a path in 5 cm steps. Returns how far along it the walker got stuck, or null. */
function follow(path: readonly P2[], y: number, high: (p: P2) => number | null): { at: P2; y: number; why: string } | null {
  let [x, z] = path[0];
  y = walk.floor(x, z, y) ?? y;
  for (const to of path.slice(1)) {
    for (let k = 0, n = dist2([x, z], to) * 40 + 20; dist2([x, z], to) > 0.3; k++) {
      if (k > n) return { at: [x, z], y, why: `blocked by ${inTheWay(x, z, y)}` };
      const L = dist2([x, z], to);
      [x, z] = walk.resolve(x + ((to[0] - x) / L) * 0.05, z + ((to[1] - z) / L) * 0.05, y);
      const next = walk.floor(x, z, y) ?? y;
      if (y - next > 1.5) return { at: [x, z], y, why: `fell ${(y - next).toFixed(2)} m` };
      y = next;
    }
    const want = high(to);
    if (want !== null && Math.abs(want - y) > 1) {
      const on = laid.find((f) => Math.abs(f.y - y) < 0.01 && inside(f.ring, x, z));
      return { at: to, y, why: on ? `blocked by the floor of ${on.by}, expected height ${want.toFixed(2)}` : `expected height ${want.toFixed(2)}` };
    }
  }
  return null;
}
const failed: Record<string, number> = {};
const report = (kind: string, id: string, r: ReturnType<typeof follow>) => {
  failed[kind] ??= 0;
  if (!r) return;
  // Paths that run into a surveyed building are the building's to open.
  const built = r.why.startsWith('blocked by') && !/(bridges|stairs|linkways|signs|furniture|busstops|courts|gutters|high step)/.test(r.why);
  if (built) failed[`${kind} into a building`] = (failed[`${kind} into a building`] ?? 0) + 1;
  else failed[kind]++;
  console.log(built ? 'BUILT' : 'FAIL', kind, id, r.at.map((v) => v.toFixed(1)).join(','), `y ${r.y.toFixed(2)}`, r.why);
};
const { flights, plan } = c.streets;
for (const f of flights) {
  const T = f.treads,
    mid = T.map((q): P2 => [(q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2]),
    tread = new Map(T.map((q, i) => [mid[i], q.y])),
    // Through the joints, so a turning flight is walked round its corners and not across them.
    path = T.flatMap((q, i) => (i ? [q.a, mid[i]] : [mid[i]]));
  report('stairs', `${f.road.id} forwards`, follow(path, T[0].y, (p) => tread.get(p) ?? null));
  report('stairs', `${f.road.id} backwards`, follow(path.slice().reverse(), T[T.length - 1].y, (p) => tread.get(p) ?? null));
}
// A deck that ends at a lift stops at its closed doors (bake/streets/bridges.ts): walk it up to them, not into them.
const shut = (d: { road: { liftEnd?: P2 }; pts: readonly P2[] }, k: number) => !!d.road.liftEnd && dist2(d.pts[k], d.road.liftEnd) < 1;
for (const d of plan.decks.values())
  if (!d.vehicle) {
    const track = new Track(d.pts),
      door = Walk.RADIUS + 0.4;
    report('foot bridge', d.road.id, follow(track.run(shut(d, 0) ? door : 0.2, shut(d, d.pts.length - 1) ? track.length - door : Infinity), d.y[0], (p) => deckAt(d, p[0], p[1])));
  }
const world = loadWorld();
for (const r of world.roads) if (r.kind === 'covered' && !r.bridge && !r.tunnel && !r.landmark) report('covered way', r.id, follow(r.pts, t.at(...r.pts[0]) + 0.3, () => null));

// Decks: room over the roads below, and ends that meet the ground, a flight or another deck.
const decks = [...plan.decks.values()];
for (const d of decks) {
  for (const i of [0, d.pts.length - 1]) {
    const p = d.pts[i],
      gap = d.y[i] - t.at(...(p as [number, number])),
      met = decks.some((o) => o !== d && o.pts.some((q, k) => k && segDist(p[0], p[1], o.pts[k - 1], q) < o.road.width / 2 + 0.5) && Math.abs(deckAt(o, p[0], p[1]) - d.y[i]) < 0.35);
    const step = flights.some((f) => [f.treads[0], f.treads[f.treads.length - 1]].some((q) => (dist2(q.a, p) < 1.5 || dist2(q.b, p) < 1.5) && Math.abs(q.y - d.y[i]) < 0.35));
    const wall = world.buildings.some((q) => inside(q.poly, p[0], p[1]) || ringDist(q.poly, p[0], p[1]) < 3);
    if (Math.abs(gap) > 0.35 && !met && !step && !shut(d, i)) console.log(wall ? 'END AT BUILDING' :'OPEN END', d.road.id, d.road.kind, p.map(Math.round).join(), `${gap.toFixed(2)} m above ground`);
  }
}
console.log(`${flights.length} flights, ${decks.length} decks; failures`, failed);
process.exitCode = Object.entries(failed).some(([k, n]) => n && !k.endsWith('building')) ? 1 : 0;
