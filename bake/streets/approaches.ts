import { dist2 } from '../geom.ts';
import type { RoadDef, WorldData } from '../world.ts';
import { RAMP, type DeckPlan } from './decks.ts';
import { atGrade, DRIVE } from './outline.ts';
import { Track } from './path.ts';

type Ground = (x: number, z: number) => number;

/**
 * The survey maps only the span of some flyovers as a bridge, too short to climb over the road below. Real ones climb on
 * the roads that lead to them, so the parts of those that must be off the ground become bridge ways of their own.
 */
export function raiseApproaches(world: WorldData, short: DeckPlan['short'], ground: Ground): WorldData {
  if (!short.length) return world;
  const roads = world.roads.filter((r) => DRIVE.has(r.kind) && r.kind !== 'service' && atGrade(r)),
    /** Lifted stretch of each road, in metres along it. */
    spans = new Map<RoadDef, [number, number][]>(),
    queue = short.map(({ p, y }) => ({ p, y }));
  for (const { p, y } of queue)
    for (const r of roads) {
      const tr = new Track(r.pts);
      for (const back of [false, true]) {
        if (dist2(back ? r.pts[r.pts.length - 1] : r.pts[0], p) > 1) continue;
        let s = 0;
        const at = (q: number) => tr.at(back ? tr.length - q : q);
        while (s < tr.length && y - RAMP * s > ground(...at(s)) + 0.05) s += 0.5;
        if (s > 0 && s < tr.length) {
          // Refine the touchdown point so the approach meets the grade road cleanly without a step lip.
          let lo = Math.max(0, s - 0.5),
            hi = Math.min(tr.length, s);
          for (let k = 0; k < 5; k++) {
            const m = (lo + hi) / 2;
            if (y - RAMP * m > ground(...at(m)) + 0.02) lo = m;
            else hi = m;
          }
          s = hi;
        }
        s = Math.min(s, tr.length);
        const old = spans.get(r) ?? [];
        if (s < 1 || old.some(([a, b]) => b - a >= tr.length - 0.01)) continue;
        spans.set(r, [...old, back ? [tr.length - s, tr.length] : [0, s]]);
        if (s === tr.length) queue.push({ p: at(s), y: y - RAMP * s });
      }
    }
  return { ...world, roads: world.roads.flatMap((r) => (spans.has(r) ? split(r, spans.get(r)!) : [r])) };
}

function split(r: RoadDef, rawSpans: [number, number][]): RoadDef[] {
  const tr = new Track(r.pts),
    sorted = [...rawSpans].sort((a, b) => a[0] - b[0]),
    spans: [number, number][] = [];
  for (const [a, b] of sorted) {
    const prev = spans[spans.length - 1];
    if (prev && a <= prev[1] + 0.5) prev[1] = Math.max(prev[1], b);
    else spans.push([a, b]);
  }
  const marks = [...new Set([0, ...spans.flat(), tr.length])].sort((a, b) => a - b).filter((s, i, all) => !i || s - all[i - 1] > 0.5 || s === tr.length);
  return marks.slice(1).map((to, i) => {
    const from = marks[i],
      mid = (from + to) / 2,
      runs = <T extends number[]>(list: T[] | undefined, k: number) =>
        list?.map((g) => g.map((v, j) => (j < k ? v : v - from)) as T).filter((g) => g[k + 1] > 0 && g[k] < to - from),
      up = spans.some(([a, b]) => mid > a && mid < b);
    return {
      ...r,
      id: i ? `${r.id}~${i}` : r.id,
      pts: tr.run(from, to).map(([x, z]) => [x, z]),
      ...(up && { bridge: true }),
      ...(r.yellowGaps && { yellowGaps: runs(r.yellowGaps, 1) }),
      ...(r.busBoxes && { busBoxes: runs(r.busBoxes, 1) }),
      ...(r.centreLineRuns && { centreLineRuns: runs(r.centreLineRuns, 0) }),
    };
  });
}
