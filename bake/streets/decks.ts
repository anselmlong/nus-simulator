import { bbox, clamp, dist2, edgeNormal, inside, ringDist, segDist, type P2 } from '../geom.ts';
import type { RoadDef, WorldData } from '../world.ts';
import { atGrade, DRIVE, Grid } from './outline.ts';

/**
 * Heights of bridge decks. LTA Civil Design Criteria E/GD/09/106/A1 cl. 9.4.1(a) asks 5.4 m of headroom over every
 * road; OSM `maxheight` (road_overrides.json) wins where it is signed. Decks then fall back to grade at 1:12.
 * The survey is a surface model, so it already holds flyovers as humps: a road deck never sits below the unshaped
 * survey (`raw`), while ground patches cut the road beneath back down.
 */
export interface Deck {
  road: RoadDef;
  /** Carries vehicles. */
  vehicle: boolean;
  pts: P2[];
  /** Distance along, deck top, and ground below, per point. */
  s: number[];
  y: number[];
  g: number[];
  /** Lowest ground across its width. */
  low: number[];
  /** Height at which it lies on the ground. */
  rest: number[];
  thick: number;
  /** Stands clear of the ground somewhere. */
  lifted: boolean;
}
export interface DeckPlan {
  decks: Map<string, Deck>;
  /** Steps way -> heights its first and last point must reach, null for the ground. */
  steps: Map<string, [number | null, number | null]>;
  /** Open ends of road bridges that could not climb over the road below, and the height wanted there. */
  short: { p: P2; y: number }[];
}

export const RAMP = 1 / 12;
/**
 * Road gradients [desirable, absolute maximum], LTA Civil Design Criteria E/GD/09/106/A1 table 10.8 (expressway 4 / 5 %,
 * major arterial 5 / 6 %, minor arterial 6 / 8 %) and table 10.9 (ramps and loops 6 / 8 %); cl. 10.1 asks the desirable
 * value. OSM motorway -> expressway (a ramp has the 2.0 m ramp shoulder), primary -> major arterial and secondary ->
 * minor arterial is a guess (low confidence). Campus and service roads are not LTA roads: they keep the 1:12 ramp (guess).
 */
export function roadGrade(r: RoadDef): readonly [number, number] {
  if (r.kind === 'expressway') return r.shoulderLeft === 2 ? [0.06, 0.08] : [0.04, 0.05];
  if (r.kind === 'primary') return [0.05, 0.06];
  if (r.kind === 'secondary') return [0.06, 0.08];
  return [RAMP, RAMP];
}
/** How steeply a deck may climb at each try. Roads: the desirable grade, the absolute one, 1:12, then 1:10 to land short mapped approaches. */
const tries = (d: Deck) => (d.vehicle ? [...new Set([...roadGrade(d.road), Math.max(RAMP, roadGrade(d.road)[1]), 0.1])] : [RAMP, 1 / 10, 1 / 8, 1 / 5]);
const PUBLIC = 5.4,
  /** ucc-sports.md section 5: the height limit where College Link crosses a service road. A guess for other such crossings. */
  CAMPUS = 4.5,
  /** A bridge that cannot clear this is a mapped slab at grade, not a bridge over people. */
  USEFUL = 2.4,
  BESIDE = 15,
  JOIN = 1,
  SKIN = 0.05;
const FOOT = new Set(['footway', 'covered', 'cycleway']);

const near = (a: P2, b: P2) => dist2(a, b) < JOIN;
const last = <T>(a: readonly T[]) => a[a.length - 1];

function crossing(a: P2, b: P2, c: P2, d: P2): number | null {
  const cr = (o: P2, p: P2, q: P2) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]),
    d1 = cr(c, d, a),
    d2 = cr(c, d, b);
  return d1 * d2 < 0 && cr(a, b, c) * cr(a, b, d) < 0 ? d1 / (d1 - d2) : null;
}

export function planDecks(world: WorldData, ground: (x: number, z: number) => number, raw: (x: number, z: number) => number, skip: ReadonlySet<string>): DeckPlan {
  const graded = new Set((world.groundPatches ?? []).flatMap((p) => p.decks ?? [])),
    decks: Deck[] = [],
    spans = world.roads.filter((r) => r.bridge && FOOT.has(r.kind)).flatMap((r) => [r.pts[0], last(r.pts)]),
    /** A few metres of path between two bridges, mapped without the tag, are part of the bridge. */
    link = (r: RoadDef) => FOOT.has(r.kind) && !r.bridge && r.pts.length > 1 && dist2(r.pts[0], last(r.pts)) < 8 && [r.pts[0], last(r.pts)].every((p) => spans.some((q) => near(p, q)));
  for (const r of world.roads) {
    const vehicle = DRIVE.has(r.kind);
    if (!(r.bridge || link(r)) || r.tunnel || skip.has(r.id) || r.pts.length < 2 || (!vehicle && !FOOT.has(r.kind))) continue;
    if (r.landmark && !vehicle) continue;
    const pts: P2[] = [r.pts[0]],
      s = [0];
    for (let i = 1; i < r.pts.length; i++) {
      const a = r.pts[i - 1],
        b = r.pts[i],
        L = dist2(a, b),
        n = Math.max(1, Math.ceil(L / 2)),
        s0 = last(s);
      for (let k = 1; k <= n; k++) {
        pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
        s.push(s0 + (L * k) / n);
      }
    }
    // The ground is not levelled under a deck, so one at grade lies on the highest ground across its width.
    const g = pts.map((p) => ground(p[0], p[1])),
      across = pts.map((p, i) => {
        // The ends meet what they join.
        if (!i || i === pts.length - 1) return [ground(p[0], p[1])];
        const n = edgeNormal(pts[Math.max(0, i - 1)], pts[Math.max(1, i)]);
        return [-0.5, -0.25, 0, 0.25, 0.5].map((q) => ground(p[0] + n[0] * r.width * q, p[1] + n[1] * r.width * q));
      }),
      keep = vehicle && !graded.has(r.id);
    decks.push({ road: r, vehicle, pts, s, g, low: across.map((q) => Math.min(...q)), rest: across.map((q) => Math.max(...q) + SKIN), y: across.map((q, i) => Math.max(...q, keep ? raw(...pts[i]) : -Infinity) + SKIN), thick: vehicle ? 1.1 : 0.45, lifted: false });
  }
  const floor = new Map(decks.map((d) => [d, d.y.slice()]));

  const below = world.roads.filter((r) => DRIVE.has(r.kind) && atGrade(r)),
    grid = new Grid<{ r: RoadDef; a: P2; b: P2 }>(20);
  for (const r of below) for (let i = 1; i < r.pts.length; i++) grid.add(bbox([r.pts[i - 1], r.pts[i]]), { r, a: r.pts[i - 1], b: r.pts[i] });
  const walls = new Grid<P2[]>(32);
  for (const b of world.buildings) if (b.poly.length > 2) walls.add(bbox(b.poly), b.poly as P2[], 6);
  const atBuilding = (p: P2, reach = 2) => walls.at(p[0], p[1]).some((r) => inside(r, p[0], p[1]) || ringDist(r, p[0], p[1]) < reach);
  const flights = world.roads.filter((r) => r.kind === 'steps' && !r.tunnel && !r.conveying && !r.underground && !r.indoor),
    atSteps = (p: P2) => flights.some((f) => near(f.pts[0], p) || near(last(f.pts), p)),
    /** OSM highway=elevator at a deck end (road_overrides.json liftEnd): the deck stays up there. */
    atLift = (d: Deck, k: number) => !!d.road.liftEnd && near(d.road.liftEnd, d.pts[k]);

  // A path beside a road bridge is that bridge's footway.
  const roads = decks.filter((d) => d.vehicle),
    beside = (d: Deck) => d.pts.filter((p) => roads.some((r) => r.pts.some((q, i) => i && segDist(p[0], p[1], r.pts[i - 1], q) < BESIDE))).length >= d.pts.length / 2,
    side = new Set(decks.filter((d) => !d.vehicle && beside(d)));

  interface Need {
    s0: number;
    s1: number;
    y: number;
  }
  const needs = new Map<Deck, Need[]>();
  for (const d of decks) {
    if (side.has(d)) continue;
    const list: Need[] = d.road.deckLevel ? [{ s0: 0, s1: last(d.s), y: d.road.deckLevel }] : [];
    for (let i = 1; i < d.pts.length; i++) {
      const a = d.pts[i - 1],
        b = d.pts[i],
        L = d.s[i] - d.s[i - 1];
      for (const o of new Set([...grid.at(a[0], a[1]), ...grid.at(b[0], b[1])])) {
        const t = crossing(a, b, o.a, o.b);
        if (t === null) continue;
        const M = dist2(o.a, o.b) || 1,
          sin = Math.abs((b[0] - a[0]) * (o.b[1] - o.a[1]) - (b[1] - a[1]) * (o.b[0] - o.a[0])) / (L * M),
          half = Math.min(o.r.width / 2 / Math.max(sin, 0.35), 40),
          sc = d.s[i - 1] + L * t;
        const top = Math.max(...d.g.filter((_, k) => k === i || Math.abs(d.s[k] - sc) <= half));
        const room = o.r.maxheight ?? (o.r.kind === 'service' || o.r.kind === 'campus' ? CAMPUS : PUBLIC);
        list.push({ s0: sc - half, s1: sc + half, y: top + room + d.thick });
      }
    }
    if (list.length) needs.set(d, list);
  }
  const lift = (d: Deck, list: readonly Need[], g = tries(d)[0]) => {
    for (let k = 0; k < d.s.length; k++)
      for (const n of list) d.y[k] = Math.max(d.y[k], n.y - g * Math.max(0, n.s0 - d.s[k], d.s[k] - n.s1));
  };
  /** Bridges between buildings or stair towers are one level deck. */
  const level = new Set<Deck>();
  for (const [d, list] of needs) {
    const ends = [d.pts[0], last(d.pts)];
    if (!d.vehicle && ends.some((p) => atSteps(p) || atBuilding(p))) {
      level.add(d);
      const y = Math.max(...list.map((n) => n.y));
      lift(d, [{ s0: 0, s1: last(d.s), y }]);
    } else lift(d, list);
  }
  // Chains of ways share heights where they meet.
  const joined = (d: Deck, k: number) =>
    decks.filter((o) => o !== d && o.vehicle === d.vehicle && side.has(o) === side.has(d)).flatMap((o) => [0, o.pts.length - 1].filter((j) => near(o.pts[j], d.pts[k])).map((j) => ({ o, j })));
  const spread = (v: Map<Deck, number[]>, up: boolean, slope: number | ((d: Deck) => number)) => {
    const set = up ? Math.max : Math.min;
    for (let pass = 0, moved = true; moved && pass < 12; pass++) {
      moved = false;
      for (const [d, y] of v) {
        const g = typeof slope === 'number' ? slope : slope(d),
          sg = up ? -g : g;
        const put = (k: number, h: number) => {
          const q = set(y[k], h);
          if (Math.abs(q - y[k]) > 1e-3) {
            y[k] = q;
            moved = true;
          }
        };
        for (let k = 1; k < y.length; k++) put(k, y[k - 1] + sg * (d.s[k] - d.s[k - 1]));
        for (let k = y.length - 2; k >= 0; k--) put(k, y[k + 1] + sg * (d.s[k + 1] - d.s[k]));
        for (const k of [0, y.length - 1]) for (const { o, j } of joined(d, k)) if (v.has(o)) put(k, v.get(o)![j]);
      }
    }
  };
  const free = decks.filter((d) => !side.has(d)),
    heights = new Map(free.map((d) => [d, d.y]));
  spread(new Map([...heights].filter(([d]) => !d.vehicle)), true, RAMP);
  spread(new Map([...heights].filter(([d]) => d.vehicle)), true, (d) => tries(d)[0]);
  // A link to a lift is one level deck at the height it leaves the bridge.
  for (const d of free) if (d.road.liftEnd && !d.vehicle) d.y = d.y.map(() => Math.max(...d.y));

  // An end that meets neither steps, a building nor another deck lands on the ground.
  const comp = new Map<Deck, Deck[]>();
  for (const d of free) {
    if (comp.has(d)) continue;
    const list = [d];
    comp.set(d, list);
    for (let i = 0; i < list.length; i++)
      for (const k of [0, list[i].pts.length - 1])
        for (const { o } of joined(list[i], k))
          if (!comp.has(o)) {
            comp.set(o, list);
            list.push(o);
          }
  }
  const short: DeckPlan['short'] = [];
  for (const list of new Set(comp.values())) {
    if (!list.some((d) => needs.has(d))) continue;
    const want = new Map(list.map((d) => [d, d.y.slice()])),
      clears = (d: Deck, room: number) => (needs.get(d) ?? []).every((n) => d.y.every((y, k) => d.s[k] < n.s0 || d.s[k] > n.s1 || y > n.y - room));
    let ok = false;
    // Short mapped approaches need steeper ramps; past 1:5 the bridge stays at grade. A road deck climbs and falls at
    // one grade per try, so its approaches never kink.
    for (let step = 0; step < tries(list[0]).length; step++) {
      const slope = (d: Deck) => tries(d)[Math.min(step, tries(d).length - 1)];
      // The last, steepest try only lands the ends: the deck still climbs at 1:12 (or the road's absolute grade).
      const climb = (d: Deck) => Math.min(slope(d), Math.max(RAMP, roadGrade(d.road)[1]));
      if (list[0].vehicle && step) {
        for (const d of list) {
          d.y = floor.get(d)!.slice();
          lift(d, needs.get(d) ?? [], climb(d));
        }
        spread(new Map(list.map((d) => [d, d.y])), true, climb);
        for (const d of list) want.set(d, d.y.slice());
      }
      const cap = new Map(list.map((d) => [d, d.y.map(() => Infinity)]));
      for (const d of list)
        for (const k of [0, d.pts.length - 1])
          if (!joined(d, k).length && !atLift(d, k) && (d.vehicle || !(atSteps(d.pts[k]) || atBuilding(d.pts[k], want.get(d)![k] - floor.get(d)![k] < 3 ? 1 : 6)))) cap.get(d)![k] = floor.get(d)![k];
      spread(cap, false, slope);
      for (const d of list) d.y = d.y.map((_, k) => Math.max(floor.get(d)![k], Math.min(want.get(d)![k], cap.get(d)![k])));
      if ((ok = list.every((d) => clears(d, 0.05)))) break;
    }
    const worst = headroom(list, needs);
    if (ok || worst >= USEFUL) continue;
    for (const d of list) {
      if (d.vehicle) for (const k of [0, d.pts.length - 1]) if (!joined(d, k).length) short.push({ p: d.pts[k], y: want.get(d)![k] });
      d.y = d.rest.slice();
    }
  }
  // Beside a road deck, ride it; past its ends ramp down. Where a footway overlaps a vehicle deck's width
  // (e.g. Clementi Road bridge footpath w851414559), sit 0.16 m higher like a raised bridge sidewalk so the
  // grey slab never z-fights with the road asphalt.
  const ride = new Map<Deck, number[]>();
  for (const d of side) {
    d.y = d.y.map((y, k) => {
      let best = BESIDE,
        h = y;
      for (const v of roads) {
        const reach = v.road.width / 2 + d.road.width / 2 + 0.2;
        for (let j = 0; j < v.pts.length; j++) {
          const q = dist2(v.pts[j], d.pts[k]);
          if (q < best) {
            best = q;
            h = Math.max(y, v.y[j] + (q < reach ? 0.16 : 0));
          }
        }
      }
      return h;
    });
    ride.set(d, d.y);
  }
  spread(ride, true, RAMP);
  const land = new Map([...side].map((d) => [d, d.y.map(() => Infinity)]));
  for (const [d, cap] of land)
    for (const k of [0, d.pts.length - 1]) {
      const h = d.rest[k];
      if (d.y[k] - h < 3 && !atSteps(d.pts[k]) && !atBuilding(d.pts[k], 1) && !decks.some((o) => o !== d && [0, o.pts.length - 1].some((j) => near(o.pts[j], d.pts[k])))) cap[k] = h;
    }
  // The steepest a road deck falls, so a footway keeps up with the road beside it.
  spread(land, false, 0.1);
  for (const [d, cap] of land) d.y = d.y.map((y, k) => Math.max(d.rest[k], Math.min(y, cap[k])));
  for (const d of decks) d.lifted = d.y.some((y, k) => y - d.thick - d.g[k] > 0.3);

  const steps: DeckPlan['steps'] = new Map();
  for (const f of flights) {
    const h = [f.pts[0], last(f.pts)].map((p) => {
      let y: number | null = null;
      for (const d of decks) {
        if (!d.lifted) continue;
        // Steps may also leave a deck part way along, from a node the two ways share.
        const ends = [d.pts[0], last(d.pts)].filter((q) => near(q, p)),
          node = ends[0] ?? d.road.pts.find((q) => dist2(q, p) < 0.3);
        if (!node) continue;
        const h = deckAt(d, node[0], node[1]);
        if (h > ground(p[0], p[1]) + 0.3) y = Math.max(y ?? -Infinity, h);
      }
      return y;
    }) as [number | null, number | null];
    // Both ends at one deck: the way folds back under it, and only its high end is up there.
    if (h[0] !== null && h[0] === h[1] && f.incline) h[f.incline === 'down' ? 1 : 0] = null;
    if (h[0] !== null || h[1] !== null) steps.set(f.id, h);
  }
  return { decks: new Map(decks.map((d) => [d.road.id, d])), steps, short };
}

/** The tightest headroom any deck of a chain leaves over the roads it crosses. */
function headroom(list: readonly Deck[], needs: ReadonlyMap<Deck, readonly { s0: number; s1: number }[]>) {
  let m = Infinity;
  for (const d of list)
    for (const n of needs.get(d) ?? []) d.y.forEach((y, k) => d.s[k] >= n.s0 - 1 && d.s[k] <= n.s1 + 1 && (m = Math.min(m, y - d.thick - d.g[k])));
  return m;
}

/** Deck top at the point of the deck nearest (x, z). */
export function deckAt(d: Deck, x: number, z: number): number {
  let best = Infinity,
    y = 0;
  for (let i = 1; i < d.pts.length; i++) {
    const a = d.pts[i - 1],
      b = d.pts[i],
      dx = b[0] - a[0],
      dz = b[1] - a[1],
      t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1),
      q = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
    if (q < best) {
      best = q;
      y = d.y[i - 1] + (d.y[i] - d.y[i - 1]) * t;
    }
  }
  return y;
}
