import { bbox, lerp, segDist, type P2, type P3 } from '../geom.ts';
import type { Terrain } from '../terrain.ts';
import type { WorldData } from '../world.ts';
import { deckAt, type DeckPlan } from './decks.ts';
import { atGrade, Grid, PATHS } from './outline.ts';
import type { Flight } from './stairs.ts';

/**
 * Where people walk, with heights: foot decks, flights, and the paths that join either. A railing of one way opens
 * where another way passes through it at the same level, whichever of them the survey joined to the other.
 */
export class Passages {
  private grid = new Grid<{ id: string; a: P2; b: P2; half: number; y(x: number, z: number): number }>(8);
  constructor(world: WorldData, t: Terrain, plan: DeckPlan, flights: readonly Flight[]) {
    const add = (id: string, a: P2, b: P2, half: number, y: (x: number, z: number) => number) => this.grid.add(bbox([a, b]), { id, a, b, half, y }, half);
    for (const d of plan.decks.values()) if (!d.vehicle) for (let i = 1; i < d.pts.length; i++) add(d.road.id, d.pts[i - 1], d.pts[i], d.road.width / 2, (x, z) => deckAt(d, x, z));
    for (const f of flights) for (const q of f.treads) add(f.road.id, q.a, q.b, f.half, () => q.y);
    const ends = [
      ...flights.flatMap((f) => f.treads.flatMap((q) => [q.a, q.b].map((p) => ({ p, half: f.half })))),
      ...[...plan.decks.values()].flatMap((d) => (d.vehicle ? [] : [0, d.pts.length - 1].map((i) => ({ p: d.pts[i], half: d.road.width / 2 })))),
    ];
    // Steps too shallow to need a riser are a path on the ground.
    const drawn = new Set(flights.map((f) => f.road.id));
    for (const r of world.roads)
      if (PATHS.has(r.kind) && !drawn.has(r.id) && atGrade(r))
        for (let i = 1; i < r.pts.length; i++) {
          const [a, b] = [r.pts[i - 1], r.pts[i]];
          if (ends.some((e) => segDist(e.p[0], e.p[1], a, b) < e.half + 0.35)) add(r.id, a, b, r.width / 2, (x, z) => t.at(x, z));
        }
  }
  /**
   * Does a way other than `id` pass through this point at about this height? Its own path counts only well inside it:
   * the inner rail of a tight turn would otherwise cut the corner across the way. `within` limits it to the middle of
   * the other way.
   */
  through(id: string, [x, y, z]: P3, within = Infinity): boolean {
    return this.grid.at(x, z).some((s) => segDist(x, z, s.a, s.b) < Math.min(within, s.half - (s.id === id ? 0.4 : 0.05)) && Math.abs(s.y(x, z) - y) < 0.7);
  }
}

/** The stretches of a path that stay after opening it wherever `open` says so. */
export function closed(path: readonly P3[], open: (p: P3) => boolean, step = 0.4): P3[][] {
  const out: P3[][] = [[]];
  path.forEach((a, i) => {
    const b = path[i + 1],
      n = b ? Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / step)) : 1;
    for (let k = 0; k < n; k++) {
      const p: P3 = b ? [lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n), lerp(a[2], b[2], k / n)] : a;
      if (!open(p)) out[out.length - 1].push(p);
      else if (out[out.length - 1].length) out.push([]);
    }
  });
  return out.filter((r) => r.length > 1);
}
