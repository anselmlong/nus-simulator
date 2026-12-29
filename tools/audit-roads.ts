/**
 * Drives every carriageway of the assembled campus in 1 m steps: node tools/audit-roads.ts [x,z,radius] [-v]
 * Reports ways that are not built at all (tunnel), run into a building's walls or under something lower than a bus,
 * climb too steeply. -v lists each wall in the way: its ends, and its foot and top above the road.
 */
import { assemble } from '../bake/main.ts';
import { Builder } from '../bake/builder.ts';
import { dist2, inside, ringDist, segDist, type P2 } from '../bake/geom.ts';
import { deckAt } from '../bake/streets/decks.ts';
import { DRIVE, Grid } from '../bake/streets/outline.ts';
import { loadWorld } from '../bake/world.ts';

// Remember which file put up each wall. bake/carve.ts rebuilds the list, so walls are found again by their place.
const put = Builder.prototype.barrier,
  from = new Map<string, string>(),
  key = (x: number, z: number, y: number) => `${x.toFixed(2)},${z.toFixed(2)},${y.toFixed(2)}`;
Error.stackTraceLimit = 12;
Builder.prototype.barrier = function (this: Builder, ...a: Parameters<typeof put>) {
  const n = this.walls.length;
  put.apply(this, a);
  const file = (new Error().stack ?? '').split('\n').slice(2).map((l) => l.match(/\/([\w-]+)\.ts:\d+/)).find((f) => f && f[1] !== 'builder' && f[1] !== 'solids' && f[1] !== 'kit')?.[0].slice(1) ?? '?';
  for (let i = n; i < this.walls.length; i += 6) for (const k of [0, 2]) from.set(key(this.walls[i + k], this.walls[i + k + 1], this.walls[i + 5]), file);
};

const HEAD = 3.2,
  verbose = process.argv.includes('-v'),
  arg = process.argv.slice(2).find((a) => a !== '-v')?.split(',').map(Number) as [number, number, number] | undefined,
  world = loadWorld(),
  c = await assemble(arg),
  { builder: b, terrain: t } = c,
  walls = new Grid<{ a: P2; b: P2; y0: number; y1: number; by: string }>(8);
for (let i = 0; i < b.walls.length; i += 6) {
  const [ax, az, bx, bz, y0, y1] = b.walls.slice(i, i + 6);
  walls.add([Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)], { a: [ax, az], b: [bx, bz], y0, y1, by: from.get(key(ax, az, y1)) ?? from.get(key(bx, bz, y1)) ?? 'carve' }, 1.5);
}
const drive = world.roads.filter((r) => DRIVE.has(r.kind) && r.pts.length > 1),
  owner = (x: number, z: number) => world.buildings.find((q) => !q.openRoof && !q.partsOnly && inside(q.poly, x, z)),
  decks = c.streets.plan.decks,
  say = (what: string, r: (typeof drive)[0], p: P2, more = '') => console.log(`${what}\t${r.id}\t${r.name ?? r.kind}\t${p[0].toFixed(0)},${p[1].toFixed(0)}\t${more}`);
const ends = new Map<string, number>();
for (const r of drive) for (const p of r.pts) ends.set(p.join(), (ends.get(p.join()) ?? 0) + 1);
const count: Record<string, number> = {};
for (const r of drive) {
  if (!r.pts.some((p) => c.near(p[0], p[1]))) continue;
  const deck = decks.get(r.id),
    y = (p: P2) => (deck ? deckAt(deck, p[0], p[1]) : t.at(p[0], p[1])),
    names = new Set<string>(),
    found = new Set<string>();
  let blocked = 0,
    at: P2 | null = null,
    steep = 0,
    steepAt: P2 = r.pts[0],
    last: { p: P2; y: number } | null = null;
  for (let i = 1; i < r.pts.length; i++) {
    const [p, q] = [r.pts[i - 1], r.pts[i]],
      n = Math.max(1, Math.round(dist2(p, q)));
    for (let k = 0; k <= n; k++) {
      const s: P2 = [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n],
        g = y(s);
      const hits = walls.at(s[0], s[1]).filter((w) => w.y1 > g + 0.4 && w.y0 < g + HEAD && segDist(s[0], s[1], w.a, w.b) < 1.1);
      if (hits.length) {
        blocked++;
        at ??= s;
        for (const w of hits) {
          names.add(w.by);
          found.add(`    ${w.by} ${[...w.a, ...w.b].map((v) => v.toFixed(1))} from ${(w.y0 - g).toFixed(1)} to ${(w.y1 - g).toFixed(1)}`);
        }
        const o = owner(s[0], s[1]) ?? world.buildings.find((u) => ringDist(u.poly, s[0], s[1]) < 2);
        if (o) names.add(`${o.id} ${o.name ?? o.style}`);
      }
      if (last && dist2(last.p, s) > 5) {
        const grade = Math.abs(g - last.y) / dist2(last.p, s);
        if (grade > steep) [steep, steepAt] = [grade, s];
        last = { p: s, y: g };
      }
      last ??= { p: s, y: g };
    }
  }
  const tell = (what: string, p: P2, more = '') => ((count[what] = (count[what] ?? 0) + 1), say(what, r, p, more));
  if (r.tunnel) tell('UNBUILT', r.pts[0], `to ${r.pts[r.pts.length - 1].map(Math.round)}`);
  // A drive that ends at a door or a shutter is built as far as it goes.
  const end = r.pts.some((p, i) => (!i || i === r.pts.length - 1) && ends.get(p.join()) === 1 && dist2(p, at ?? p) < 2.5);
  if (at) tell(end && blocked < 4 ? 'ENDS AT WALL' : 'BLOCKED', at, `${blocked} m, ${[...names].join('; ')}`);
  if (verbose && at) console.log([...found].join('\n'));
  if (steep > 0.2 && !r.tunnel) tell('STEEP', steepAt, `${(steep * 100).toFixed(0)}%`);
}
console.log(`${drive.length} ways`, count);
