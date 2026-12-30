import { surf, type Builder } from '../builder.ts';
import { dist2, segDist, type P2, type P3, type Ring } from '../geom.ts';
import type { Terrain } from '../terrain.ts';
import { PAD_LENGTH, type BusStopDef, type RoadDef, type WorldData } from '../world.ts';
import { deckAt, type DeckPlan } from './decks.ts';
import { cover, grating, setGutterContext } from './gutters.ts';
import { letters } from './letters.ts';
import { DRIVE, type Outline } from './outline.ts';
import { cuboid, frame, pole, type Frame } from './solids.ts';

/**
 * ISB stops. Sizes come from the old build's reading of busstop-01 (AS5): pad 8.2 x 3.1 m, canopy edge about 3 m up.
 * LT27 and S17 have the blue shelter of busstop-02, -09 and -10. The slim dark one of AS5 stands in everywhere else.
 * Where OSM maps the shelter's roof (BusStopDef.shelter), the pad and roof take its place, direction and size. The posts
 * and lights then repeat at the same spacing as on the usual shelter, which is a guess.
 */
const BLUE = new Set(['lt27', 's17']);

const slab = surf('concrete', '#b9b7b0'),
  dark = surf('metal', '#4f4b47'),
  steel = surf('metal', '#a9adae'),
  timber = surf('timber', '#9c6a40'),
  lit = surf('sign', '#fff3d6'),
  navy = surf('metal', '#1d4a7c'),
  ceiling = surf('render', '#cfcdbd'),
  board = surf('paint', '#dfe3e4'),
  blue = surf('paint', '#1c3f86'),
  orange = surf('paint', '#e07b28'),
  white = surf('paint', '#efefec'),
  ink = surf('paint', '#26292e'),
  bench = surf('concrete', '#a8a59c'),
  band = surf('render', '#dfe0dd'),
  // LTA pole plates: colours read off KartaView 1872658201 / 1872659145 (2023-03-09, IT and Opp YIH), lifted out of shade.
  ltaTeal = surf('paint', '#1f6676'),
  ltaPale = surf('paint', '#a8cdbf'),
  ltaStrip = surf('paint', '#d3dcdb'),
  ltaYellow = surf('paint', '#e2a83e');

const PAD_WIDTH = 3.1,
  KERB = 0.25;

/** Roof edges in the shelter's frame: along the kerb and across it. */
interface Roof {
  u: P2;
  v: P2;
}
/** The side of a line that faces the road. */
const across = ([dx, dz]: P2, toRoad: P2): P2 => (dx * toRoad[1] - dz * toRoad[0] > 0 ? [-dz, dx] : [dz, -dx]);
/** Points at most 4 m apart from one end of a pad to the other. */
const along = (half: number) => Array.from({ length: 2 * Math.ceil(half / 4) + 1 }, (_, i, a = Math.ceil(half / 4)) => ((i - a) / a) * half);
/** Posts from one end of a roof to the other, about `gap` apart. */
function posts([u0, u1]: P2, inset: number, gap: number) {
  const run = u1 - u0 - inset * 2,
    n = Math.max(1, Math.round(run / gap));
  return Array.from({ length: n + 1 }, (_, i) => u0 + inset + (run * i) / n);
}
/** Lights `gap` apart from the middle of a roof outward. */
function lights([u0, u1]: P2, gap: number) {
  const n = Math.floor(((u1 - u0) / 2 - 0.5) / gap);
  return Array.from({ length: n * 2 + 1 }, (_, i) => (u0 + u1) / 2 + (i - n) * gap);
}

export interface StopContext {
  world: WorldData;
  terrain: Terrain;
  outline: Outline;
  plan: DeckPlan;
  inBuilding(x: number, z: number): boolean;
  /** A covered way already shelters this point. */
  roofed(x: number, z: number): boolean;
  near(x: number, z: number, pad?: number): boolean;
}

/** Nearest carriageway: a real road first, a service lane if the stop sits right beside it or nothing closer exists. */
function facing(roads: readonly RoadDef[], x: number, z: number): { foot: P2; road?: RoadDef } {
  let best = Infinity,
    foot: P2 = [x, z + 10],
    road: RoadDef | undefined;
  for (const r of roads)
    for (let i = 1; i < r.pts.length; i++) {
      const [a, b] = [r.pts[i - 1], r.pts[i]],
        edge = Math.max(0, segDist(x, z, a, b) - r.width / 2),
        d = edge + (r.kind === 'service' && edge > 2 ? 8 : 0);
      if (d >= best) continue;
      best = d;
      road = r;
      const L = dist2(a, b) ** 2 || 1,
        t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / L));
      foot = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
  return { foot, road };
}

/** Signed distance into the nearest driveable carriageway (positive inside); includes bridges, ignores car-park polygons. */
function roadDist(roads: readonly RoadDef[], x: number, z: number): number {
  let best = -Infinity;
  for (const r of roads)
    for (let i = 1; i < r.pts.length; i++) {
      const d = r.width / 2 - segDist(x, z, r.pts[i - 1], r.pts[i]);
      if (d > best) best = d;
    }
  return best;
}

/** Where a stop's pad ends up once it clears the kerb and the buildings. */
export interface StopSite {
  stop: BusStopDef;
  x: number;
  z: number;
  yaw: number;
  /** Top of the pad. */
  y: number;
  hl: number;
  hw: number;
  /** No room beside the kerb: only the pole is drawn. */
  indoors: boolean;
  kerbDist(x: number, z: number): number;
}

export function siteStops(c: StopContext): StopSite[] {
  const out: StopSite[] = [];
  const roads = c.world.roads.filter((r) => DRIVE.has(r.kind) && r.kind !== 'expressway' && !r.tunnel && !r.underground);
  // Real carriageway clearance: outline for exact returns/tapers (ignoring parking polygons), plus elevated roads (e.g. UTown).
  const kerbDist = (px: number, pz: number) => Math.max(roadDist(roads, px, pz), c.outline.owner(px, pz) ? c.outline.dist(px, pz) : -Infinity);
  for (const s of c.world.busStops) {
    if (!c.near(s.x, s.z)) continue;
    let x = s.shelterX ?? s.x,
      z = s.shelterZ ?? s.z;
    const { foot: road, road: beside } = facing(roads, x, z),
      L = dist2(road, [x, z]) || 1,
      toRoad: P2 = [(road[0] - x) / L, (road[1] - z) / L],
      n = s.shelter ? across(s.shelter.dir, toRoad) : toRoad,
      yaw = Math.atan2(n[0], n[1]),
      rx = Math.cos(yaw),
      rz = -Math.sin(yaw),
      hl = (s.shelter?.l ?? PAD_LENGTH) / 2,
      hw = (s.shelter?.w ?? PAD_WIDTH) / 2,
      kerbSteps = along(hl - 0.3),
      wallSteps = along(hl);
    const padKerbsClear = (cx: number, cz: number, minClear = -0.6) =>
      kerbSteps.every((u) => kerbDist(cx + n[0] * hw + rx * u, cz + n[1] * hw + rz * u) <= minClear && kerbDist(cx - n[0] * hw + rx * u, cz - n[1] * hw + rz * u) <= minClear);
    const padHitsBld = (cx: number, cz: number) =>
      wallSteps.some((u) => [-hw, 0, hw].some((v) => c.inBuilding(cx + rx * u + n[0] * v, cz + rz * u + n[1] * v)));
    // The pad's front edge stands 0.6 m behind the kerb.
    for (let k = 0; k < 24 && kerbSteps.some((u) => kerbDist(x + n[0] * hw + rx * u, z + n[1] * hw + rz * u) > -0.6); k++) {
      x -= n[0] * 0.25;
      z -= n[1] * 0.25;
    }
    // If the pad clips an adjacent building footprint or a second carriageway (e.g. BIZ 2, COM 3, S12), nudge forward or slide along the kerb.
    if (padHitsBld(x, z) || !padKerbsClear(x, z, -0.55)) {
      let best: { cx: number; cz: number; score: number } | null = null;
      for (const dv of [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, -0.5, -1, -1.5, -2])
        for (const du of [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6]) {
          const cx = x + rx * du + n[0] * dv,
            cz = z + rz * du + n[1] * dv;
          if (padHitsBld(cx, cz) || !padKerbsClear(cx, cz, -0.55)) continue;
          const score = Math.hypot(du, dv);
          if (!best || score < best.score) best = { cx, cz, score };
        }
      if (best) {
        x = best.cx;
        z = best.cz;
      }
    }
    const blocked = (u: number, v: number) => c.inBuilding(x + rx * u + n[0] * v, z + rz * u + n[1] * v),
      indoors = blocked(0, 0) || [-3, 0, 3].filter((u) => blocked(u, -1)).length > 1 || !padKerbsClear(x, z, -0.25);
    // A stop on a bridge stands level with its deck. The step up from the road is a guess, enough to top the Town Plaza paving.
    const deck = beside && c.plan.decks.get(beside.id),
      y = deck?.lifted ? deckAt(deck, road[0], road[1]) + KERB : c.terrain.at(x, z) + 0.12;
    out.push({ stop: s, x, z, yaw, y, hl, hw, indoors, kerbDist });
  }
  return out;
}

const corners = (f: Frame, hl: number, hw: number) => [f.at(-hl, 0, -hw), f.at(hl, 0, -hw), f.at(hl, 0, hw), f.at(-hl, 0, hw)].map((p): P2 => [p[0], p[2]]);
/** Roofs of the shelters whose size is mapped. Covered walks stop at their edges. */
export const shelterRoofs = (sites: readonly StopSite[]): Ring[] =>
  sites.filter((q) => q.stop.shelter?.l && !q.indoors).map((q) => corners(frame(q.x, 0, q.z, q.yaw), q.hl, q.hw));

export function busStops(b: Builder, c: StopContext, sites: readonly StopSite[]) {
  setGutterContext(b, c.world, c.outline);
  for (const { stop: s, x, z, yaw, y, hl, hw, indoors, kerbDist } of sites) {
    const f = frame(x, y, z, yaw),
      covered = !s.shelter?.l && (c.roofed(x, z) || c.roofed(f.at(-2.5, 0, -0.8)[0], f.at(-2.5, 0, -0.8)[2]));
    if (!indoors) {
      cuboid(b.lods.slice(0, 2), f, [-hl, hl], [-0.6, 0], [-hw, hw], slab);
      b.floor(corners(f, hl, hw), f.at(0, 0, 0)[1]);
      const roof: Roof | null = s.shelter?.l ? { u: [-hl, hl], v: [-hw, hw] } : null,
        // Posts, seats and the map board keep their distance from the back edge of the pad.
        back = f.at(0, 0, PAD_WIDTH / 2 - hw),
        g = frame(back[0], back[1], back[2], yaw);
      if (!covered) (BLUE.has(s.id) ? blueShelter : slimShelter)(b, f, g, roof);
      seats(b, g, BLUE.has(s.id), hl, entries(c.world.roads, f, hl, hw));
      if (s.planter) {
        const { h, d } = s.planter;
        cuboid(b.lods.slice(0, 2), f, [-hl, hl], [-0.6, h - 0.12], [-hw - d, -hw], slab);
        cuboid(b.lods.slice(0, 2), f, [0.1 - hl, hl - 0.1], [h - 0.12, h + 0.12], [0.1 - hw - d, -0.1 - hw], surf('hedge', '#5f7d3a'));
        const w = [f.at(-hl, 0, -hw), f.at(hl, 0, -hw)].map((p): P2 => [p[0], p[2]]);
        b.barrier(w, f.at(0, -0.6, 0)[1], f.at(0, h + 0.1, 0)[1]);
      }
    }
    // The pole stands on the verge at the kerb, past the end of the shelter; flip ends or step along the kerb if blocked.
    const poleCandidates: [number, number][] = indoors
      ? [
          [0, 1.25], [2.5, 1.25], [-2.5, 1.25], [4.6, 1.25], [-4.6, 1.25],
          [0, 2.2], [2, 2.2], [-2, 2.2], [4, 2.2], [-4, 2.2], [6, 1.25], [-6, 1.25], [6, 2.2], [-6, 2.2], [8, 1.5], [-8, 1.5],
        ]
      : [[hl + 0.5, hw - 0.3], [-hl - 0.5, hw - 0.3], [hl + 0.5, hw - 0.75], [-hl - 0.5, hw - 0.75], [hl - 0.3, hw - 0.2], [0.3 - hl, hw - 0.2]];
    const at = poleCandidates.map(([u, v]) => f.at(u, 0, v)).find((p) => !c.inBuilding(p[0], p[2]) && kerbDist(p[0], p[2]) < -0.3) ?? f.at(hl + 0.5, 0, hw - 0.3);
    (s.ltaCode ? ltaSign : sign)(b, frame(at[0], Math.max(c.terrain.at(at[0], at[2]), y - KERB), at[2], yaw), s);
    for (const [gx, gz, gy] of s.gratings?.at ?? []) grating(b, c.terrain, gx, gz, gy, s.gratings!.l, s.gratings!.w, s.gratings!.bars === 'along', true);
    if (s.cover) cover(b, c.terrain, s.cover);
  }
}

/** busstop-01: a thin dark roof with lights in it, on a row of posts at the back. */
function slimShelter(b: Builder, f: Frame, g: Frame, roof: Roof | null) {
  const far = b.lods.slice(0, 3),
    near = b.lods[0],
    { u, v } = roof ?? { u: [-4, 3.4], v: [-1.35, 1.65] },
    [u0, u1] = u,
    [v0, v1] = v;
  cuboid(far, f, u, [2.8, 2.9], v, dark, true);
  // Crisp perimeter fascia lip all round the roof and light soffit inset underneath.
  cuboid(b.lods.slice(0, 2), f, [u0 - 0.04, u1 + 0.04], [2.72, 2.94], [v1 - 0.05, v1 + 0.04], dark, true);
  cuboid(b.lods.slice(0, 2), f, [u0 - 0.04, u1 + 0.04], [2.74, 2.94], [v0 - 0.04, v0 + 0.02], dark, true);
  cuboid([near], f, [u0 - 0.04, u0 + 0.04], [2.74, 2.94], [v0 + 0.02, v1 - 0.05], dark, true);
  cuboid([near], f, [u1 - 0.04, u1 + 0.04], [2.74, 2.94], [v0 + 0.02, v1 - 0.05], dark, true);
  cuboid([near], f, [u0 + 0.08, u1 - 0.08], [2.79, 2.8], [v0 + 0.07, v1 - 0.09], ceiling, true);
  const front = g.at(0, 0, 0),
    reach = v1 - 0.2 - ((front[0] - f.at(0, 0, 0)[0]) * f.front[0] + (front[2] - f.at(0, 0, 0)[2]) * f.front[2]);
  for (const u of posts([u0, u1], 0.4, 3.3)) {
    cuboid(b.lods.slice(0, 2), g, [u - 0.06, u + 0.06], [0, 2.8], [-1.21, -1.09], dark);
    // Post base plate and cantilevered roof support rib.
    cuboid([near], g, [u - 0.11, u + 0.11], [0, 0.04], [-1.26, -1.04], dark);
    cuboid([near], g, [u - 0.045, u + 0.045], [2.68, 2.8], [-1.21, reach], dark, true);
    stop(b, g, u, -1.15, 0.06, 2.8);
  }
  // Slim rainwater downpipe tucked behind the back-left post.
  const dp = g.at(u0 + 0.4, 0, -1.27);
  pole([near], dp[0], dp[2], 0.032, 0.032, dp[1], dp[1] + 2.78, dark, 6);
  for (const u of lights([u0, u1], 2.5)) cuboid([near], f, [u - 0.11, u + 0.11], [2.76, 2.79], [0.41, 0.59], lit, true);
}
/** busstop-02, -09: a flat roof with a deep blue edge on fat blue columns with white rings. */
function blueShelter(b: Builder, f: Frame, g: Frame, roof: Roof | null) {
  const far = b.lods.slice(0, 3),
    near = b.lods[0],
    { u, v } = roof ?? { u: [-4.4, 4.4], v: [-1.7, 1.75] };
  cuboid(far, f, u, [2.6, 3], v, navy);
  for (const m of b.lods.slice(0, 2)) cuboid([m], f, [u[0] + 0.1, u[1] - 0.1], [2.59, 2.6], [v[0] + 0.1, v[1] - 0.1], ceiling, true);
  for (const at of posts(u, 0.8, 3.6)) {
    const p = g.at(at, 0, -1.1);
    pole([near], p[0], p[2], 0.18, 0.18, p[1], p[1] + 2.6, navy, 12);
    pole([near], p[0], p[2], 0.21, 0.21, p[1], p[1] + 0.08, navy, 12, true);
    pole(b.lods.slice(1, 3), p[0], p[2], 0.18, 0.18, p[1], p[1] + 2.6, navy, 5);
    for (const h of [0.35, 1.1, 1.85]) pole([near], p[0], p[2], 0.192, 0.192, p[1] + h, p[1] + h + 0.04, band, 12);
    stop(b, g, at, -1.1, 0.18, 2.6);
  }
  for (const at of lights(u, 2.4)) cuboid([near], f, [at - 0.12, at + 0.12], [2.56, 2.59], [0.25, 0.45], lit, true);
}
const stop = (b: Builder, f: Frame, u: number, v: number, r: number, h: number) => {
  const [a, e] = [f.at(u - r, 0, v), f.at(u + r, 0, v)];
  b.barrier([[a[0], a[2]], [e[0], e[2]]], a[1], a[1] + h);
};

/** Where walks come in over the back edge of a pad: middle and half width, along the pad. */
function entries(roads: readonly RoadDef[], f: Frame, hl: number, hw: number): P2[] {
  const o = f.at(0, 0, 0),
    local = ([x, z]: P2): P2 => [(x - o[0]) * f.right[0] + (z - o[2]) * f.right[2], (x - o[0]) * f.front[0] + (z - o[2]) * f.front[2]],
    out: P2[] = [];
  for (const r of roads) {
    if (!(r.kind === 'covered' || r.kind === 'footway' || r.kind === 'steps') || r.tunnel || r.underground || r.indoor) continue;
    for (let i = 1; i < r.pts.length; i++) {
      const [a, e] = [local(r.pts[i - 1]), local(r.pts[i])];
      if (a[1] > -hw === e[1] > -hw) continue;
      const u = a[0] + ((e[0] - a[0]) * (-hw - a[1])) / (e[1] - a[1]);
      if (Math.abs(u) < hl) out.push([u, r.width / 2]);
    }
  }
  return out;
}

/** Two seats and a map board, each slid along the pad just far enough to leave the walks that come in open. */
function seats(b: Builder, f: Frame, plain: boolean, hl: number, open: readonly P2[]) {
  const m = b.lods[0],
    taken = [...open],
    put = (at: number, half: number) => {
      const clear = (u: number) => Math.abs(u) + half <= hl && taken.every(([t, h]) => Math.abs(t - u) >= h + half),
        u = !open.length ? at : ([...Array(40).keys()].flatMap((k) => [at + k * 0.25, at - k * 0.25]).find(clear) ?? null);
      if (u !== null) taken.push([u, half]);
      return u;
    },
    // Whatever finds no room is left out.
    mid = put(0, 0.62),
    pair = (plain ? [-1.8, 1.8] : [-1.95, 1.35]).map((u) => put(u, 1.07)).filter((u) => u !== null);
  for (const u of pair) {
    if (plain) {
      // grounds.md section 6: a cast concrete slab on two supports.
      cuboid([m], f, [u - 1, u + 1], [0.36, 0.46], [-0.85, -0.4], bench, true);
      for (const o of [-0.7, 0.7]) cuboid([m], f, [u + o - 0.08, u + o + 0.08], [0, 0.36], [-0.8, -0.45], bench);
    } else {
      // Three timber seat slats + two timber backrest slats supported by dark metal frame legs & backrest uprights.
      for (const v of [-0.85, -0.69, -0.53]) cuboid([m], f, [u - 1.07, u + 1.07], [0.44, 0.48], [v, v + 0.13], timber, true);
      for (const [h0, h1] of [[0.66, 0.79], [0.83, 0.96]] as const) cuboid([m], f, [u - 1.07, u + 1.07], [h0, h1], [-0.93, -0.88], timber, true);
      cuboid([m], f, [u - 0.86, u + 0.86], [0.38, 0.44], [-0.67, -0.61], dark, true);
      for (const o of [-0.82, 0.82]) {
        cuboid([m], f, [u + o - 0.04, u + o + 0.04], [0, 0.44], [-0.88, -0.42], dark);
        cuboid([m], f, [u + o - 0.03, u + o + 0.03], [0.44, 0.96], [-0.96, -0.92], dark);
      }
    }
    stop(b, f, u, -0.62, 1, 0.5);
  }
  // Map board between the posts, headed as in busstop-02 and -09.
  if (mid === null) return;
  const frameUp = plain ? navy : dark;
  cuboid([m], f, [mid - 0.62, mid + 0.62], [0.85, 2.05], [-1.42, -1.36], frameUp, true);
  for (const o of [-0.55, 0.55]) cuboid([m], f, [mid + o - 0.03, mid + o + 0.03], [0, 0.85], [-1.42, -1.36], frameUp);
  cuboid([m], f, [mid - 0.55, mid + 0.55], [0.92, 1.8], [-1.36, -1.352], board);
  letters(m, 'CAMPUS MAP', f.at(mid, 1.87, -1.352), f.right, 0.1, white, 1.1);
}

/** busstop-04, -09: a blue bus disc over a white plate with an orange head, flagged across the road. */
function sign(b: Builder, f: Frame, s: BusStopDef) {
  const m = b.lods[0],
    p = f.at(0, 0, 0);
  pole([m], p[0], p[2], 0.045, 0.045, p[1] - 0.3, p[1] + 3.5, steel, 8, true);
  pole([m], p[0], p[2], 0.075, 0.075, p[1] - 0.1, p[1] + 0.08, dark, 8, true);
  pole([b.lods[1]], p[0], p[2], 0.045, 0.045, p[1], p[1] + 3.5, steel, 3);
  // Seen from along the road: the plate lies in the plane of the pole and the kerb's normal.
  cuboid(b.lods.slice(0, 2), f, [-0.02, 0.02], [3.1, 3.46], [-0.53, -0.05], blue, true);
  cuboid([m], f, [-0.02, 0.02], [2.88, 3.06], [-0.83, -0.05], orange, true);
  cuboid(b.lods.slice(0, 2), f, [-0.02, 0.02], [2.3, 2.88], [-0.83, -0.05], white, true);
  cuboid([m], f, [-0.05, 0.05], [0.95, 1.9], [-0.4, 0.22], dark, true);
  for (const side of [1, -1]) {
    const right: P3 = [-f.front[0] * side, 0, -f.front[2] * side],
      at = (h: number, v = -0.44) => f.at(0.026 * side, h, v);
    // Timetable sheet inset in the dark pole-mounted display case (busstop-01).
    cuboid([m], f, side > 0 ? [0.05, 0.056] : [-0.056, -0.05], [1.01, 1.84], [-0.35, 0.17], board);
    // The bus picto: body, windscreen and wheels as plain shapes.
    const plate = (u0: number, u1: number, h0: number, h1: number, surface: typeof white, out: number) =>
      cuboid([m], f, side > 0 ? [0.02, out] : [-out, -0.02], [h0, h1], [u0, u1], surface);
    plate(-0.43, -0.15, 3.21, 3.38, white, 0.026);
    plate(-0.4, -0.18, 3.28, 3.35, blue, 0.03);
    plate(-0.39, -0.34, 3.17, 3.21, white, 0.026);
    plate(-0.24, -0.19, 3.17, 3.21, white, 0.026);
    letters(m, 'NUS INTERNAL', at(2.985), right, 0.055, white, 0.72);
    letters(m, 'SHUTTLE BUS', at(2.905), right, 0.055, white, 0.72);
    letters(m, s.name, at(2.76), right, 0.075, ink, 0.72);
    if (s.ltaCode) letters(m, s.ltaCode, at(2.66), right, 0.05, ink, 0.72);
    const rows = s.routes.length > 3 ? [s.routes.slice(0, 3), s.routes.slice(3)] : [s.routes];
    rows.forEach((r, i) => letters(m, r.join('  '), at(2.51 - i * 0.14), right, 0.095, blue, 0.72));
  }
  stop(b, f, 0, 0, 0.06, 3.4);
}

/**
 * Public stops (LTA code): the pole of KartaView 1872658201 (IT, 2023-03-09) and 1872659145 (Opp YIH, same day). A
 * teal square with a white bus on top; flagged across the road below it, a plate with a teal head carrying the yellow
 * public-bus emblem over a pale green panel of service numbers (plain numbers in one row, lettered short workings in a
 * smaller row: IT reads "95 96 151" over a smaller row), and on the other side a plate with the stop code in a teal
 * head, a light strip and a teal band over a plain pale panel; a pale green case lower down. Sizes are scaled off the
 * photos from a guessed 0.55 m plate width, and which plate faces the road is a guess. The stop name on the light strip
 * is LTA's description of the stop (ltaName), too small to read in the photos. Neither photo shows an ISB plate on this pole.
 */
function ltaSign(b: Builder, f: Frame, s: BusStopDef) {
  const m = b.lods[0],
    p = f.at(0, 0, 0);
  pole([m], p[0], p[2], 0.045, 0.045, p[1] - 0.3, p[1] + 3.05, steel, 8, true);
  pole([m], p[0], p[2], 0.075, 0.075, p[1] - 0.1, p[1] + 0.08, dark, 8, true);
  pole([b.lods[1]], p[0], p[2], 0.045, 0.045, p[1], p[1] + 3.05, steel, 3);
  // Bus picto square on top of the pole.
  cuboid(b.lods.slice(0, 2), f, [-0.02, 0.02], [3.05, 3.41], [-0.16, 0.16], ltaTeal, true);
  // Services plate on the road side, code plate behind the pole.
  cuboid(b.lods.slice(0, 2), f, [-0.015, 0.015], [2.28, 3.0], [0.05, 0.6], ltaTeal, true);
  cuboid(b.lods.slice(0, 2), f, [-0.015, 0.015], [2.28, 3.0], [-0.6, -0.05], ltaTeal, true);
  cuboid([m], f, [-0.06, 0.06], [0.9, 2.0], [-0.12, 0.12], ltaPale, true);
  const services = s.publicServices ?? [],
    plain = services.filter((n) => /^\d+$/.test(n)),
    lettered = services.filter((n) => !/^\d+$/.test(n));
  for (const side of [1, -1]) {
    const right: P3 = [-f.front[0] * side, 0, -f.front[2] * side],
      at = (h: number, v: number) => f.at(0.021 * side, h, v),
      face = (u0: number, u1: number, h0: number, h1: number, surface: typeof white, out = 0.02) =>
        cuboid([m], f, side > 0 ? [0.015, out] : [-out, -0.015], [h0, h1], [u0, u1], surface);
    // Picto: white bus front (body, windscreen, bumper) on the teal square.
    face(-0.1, 0.1, 3.12, 3.35, white, 0.024);
    face(-0.075, 0.075, 3.22, 3.31, ltaTeal, 0.026);
    face(-0.08, 0.08, 3.15, 3.17, ltaTeal, 0.026);
    // Services plate: emblem in the head, numbers on the pale panel.
    face(0.2, 0.45, 2.79, 2.93, ltaYellow);
    face(0.08, 0.57, 2.31, 2.72, ltaPale);
    if (plain.length) letters(m, plain.join('  '), at(2.57, 0.325), right, 0.1, ink, 0.45);
    if (lettered.length) letters(m, lettered.join('  '), at(2.42, 0.325), right, 0.06, ink, 0.45);
    // Code plate: code in the head, name strip, band, plain panel.
    letters(m, s.ltaCode!, at(2.89, -0.325), right, 0.07, white, 0.45);
    face(-0.57, -0.08, 2.72, 2.83, ltaStrip);
    if (s.ltaName) letters(m, s.ltaName, at(2.75, -0.325), right, 0.045, ink, 0.45);
    face(-0.57, -0.08, 2.31, 2.62, ltaPale);
  }
  stop(b, f, 0, 0, 0.06, 3.4);
}
