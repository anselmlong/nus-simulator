import { surf, type Builder } from '../builder.ts';
import { dist2, segDist, type P2, type P3 } from '../geom.ts';
import type { Terrain } from '../terrain.ts';
import type { BusStopDef, RoadDef, WorldData } from '../world.ts';
import { cover, grating, setGutterContext } from './gutters.ts';
import { letters } from './letters.ts';
import { DRIVE, type Outline } from './outline.ts';
import { cuboid, frame, pole, type Frame } from './solids.ts';

/**
 * ISB stops. Sizes come from the old build's reading of busstop-01 (AS5): pad 8.2 x 3.1 m, canopy edge about 3 m up.
 * LT27 and S17 have the blue shelter of busstop-02, -09 and -10. The slim dark one of AS5 stands in everywhere else.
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
  band = surf('render', '#dfe0dd');

export interface StopContext {
  world: WorldData;
  terrain: Terrain;
  outline: Outline;
  inBuilding(x: number, z: number): boolean;
  /** A covered way already shelters this point. */
  roofed(x: number, z: number): boolean;
  near(x: number, z: number, pad?: number): boolean;
}

/** Nearest carriageway: a real road first, a service lane if the stop sits right beside it or nothing closer exists. */
function facing(roads: readonly RoadDef[], x: number, z: number): P2 {
  let best = Infinity,
    foot: P2 = [x, z + 10];
  for (const r of roads)
    for (let i = 1; i < r.pts.length; i++) {
      const [a, b] = [r.pts[i - 1], r.pts[i]],
        edge = Math.max(0, segDist(x, z, a, b) - r.width / 2),
        d = edge + (r.kind === 'service' && edge > 2 ? 8 : 0);
      if (d >= best) continue;
      best = d;
      const L = dist2(a, b) ** 2 || 1,
        t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / L));
      foot = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
  return foot;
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

export function busStops(b: Builder, c: StopContext) {
  setGutterContext(b, c.world, c.outline);
  const roads = c.world.roads.filter((r) => DRIVE.has(r.kind) && r.kind !== 'expressway' && !r.tunnel && !r.underground);
  // Real carriageway clearance: outline for exact returns/tapers (ignoring parking polygons), plus elevated roads (e.g. UTown).
  const kerbDist = (px: number, pz: number) => Math.max(roadDist(roads, px, pz), c.outline.owner(px, pz) ? c.outline.dist(px, pz) : -Infinity);
  for (const s of c.world.busStops) {
    if (!c.near(s.x, s.z)) continue;
    let x = s.shelterX ?? s.x,
      z = s.shelterZ ?? s.z;
    const road = facing(roads, x, z),
      L = dist2(road, [x, z]) || 1,
      n: P2 = [(road[0] - x) / L, (road[1] - z) / L],
      yaw = Math.atan2(n[0], n[1]),
      rx = Math.cos(yaw),
      rz = -Math.sin(yaw);
    const padKerbsClear = (cx: number, cz: number, minClear = -0.6) =>
      [-3.8, 0, 3.8].every((u) => kerbDist(cx + n[0] * 1.55 + rx * u, cz + n[1] * 1.55 + rz * u) <= minClear && kerbDist(cx - n[0] * 1.55 + rx * u, cz - n[1] * 1.55 + rz * u) <= minClear);
    const padHitsBld = (cx: number, cz: number) =>
      [-4.1, -2, 0, 2, 4.1].some((u) => [-1.55, 0, 1.55].some((v) => c.inBuilding(cx + rx * u + n[0] * v, cz + rz * u + n[1] * v)));
    // The pad's front edge stands 0.6 m behind the kerb.
    for (let k = 0; k < 24 && [-3.8, 0, 3.8].some((u) => kerbDist(x + n[0] * 1.55 + rx * u, z + n[1] * 1.55 + rz * u) > -0.6); k++) {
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
    const f = frame(x, c.terrain.at(x, z) + 0.12, z, yaw),
      blocked = (u: number, v: number) => {
        const p = f.at(u, 0, v);
        return c.inBuilding(p[0], p[2]);
      };
    const indoors = blocked(0, 0) || [-3, 0, 3].filter((u) => blocked(u, -1)).length > 1 || !padKerbsClear(x, z, -0.25),
      covered = c.roofed(x, z) || c.roofed(f.at(-2.5, 0, -0.8)[0], f.at(-2.5, 0, -0.8)[2]);
    if (!indoors) {
      cuboid(b.lods.slice(0, 2), f, [-4.1, 4.1], [-0.6, 0], [-1.55, 1.55], slab);
      const ring = [f.at(-4.1, 0, -1.55), f.at(4.1, 0, -1.55), f.at(4.1, 0, 1.55), f.at(-4.1, 0, 1.55)].map((p): P2 => [p[0], p[2]]);
      b.floor(ring, f.at(0, 0, 0)[1]);
      if (!covered) (BLUE.has(s.id) ? blueShelter : slimShelter)(b, f);
      seats(b, f, BLUE.has(s.id));
      if (s.planter) {
        const { h, d } = s.planter;
        cuboid(b.lods.slice(0, 2), f, [-4.1, 4.1], [-0.6, h - 0.12], [-1.55 - d, -1.55], slab);
        cuboid(b.lods.slice(0, 2), f, [-4, 4], [h - 0.12, h + 0.12], [-1.45 - d, -1.65], surf('hedge', '#5f7d3a'));
        const w = [f.at(-4.1, 0, -1.55), f.at(4.1, 0, -1.55)].map((p): P2 => [p[0], p[2]]);
        b.barrier(w, f.at(0, -0.6, 0)[1], f.at(0, h + 0.1, 0)[1]);
      }
    }
    // The pole stands on the verge at the kerb, past the end of the shelter; flip ends or step along the kerb if blocked.
    const poleCandidates: [number, number][] = indoors
      ? [
          [0, 1.25], [2.5, 1.25], [-2.5, 1.25], [4.6, 1.25], [-4.6, 1.25],
          [0, 2.2], [2, 2.2], [-2, 2.2], [4, 2.2], [-4, 2.2], [6, 1.25], [-6, 1.25], [6, 2.2], [-6, 2.2], [8, 1.5], [-8, 1.5],
        ]
      : [[4.6, 1.25], [-4.6, 1.25], [4.6, 0.8], [-4.6, 0.8], [3.8, 1.35], [-3.8, 1.35]];
    const at = poleCandidates.map(([u, v]) => f.at(u, 0, v)).find((p) => !c.inBuilding(p[0], p[2]) && kerbDist(p[0], p[2]) < -0.3) ?? f.at(4.6, 0, 1.25);
    sign(b, frame(at[0], c.terrain.at(at[0], at[2]), at[2], yaw), s);
    for (const [gx, gz, gy] of s.gratings?.at ?? []) grating(b, c.terrain, gx, gz, gy, s.gratings!.l, s.gratings!.w, s.gratings!.bars === 'along', true);
    if (s.cover) cover(b, c.terrain, s.cover);
  }
}

/** busstop-01: a thin dark roof with lights in it, on a row of posts at the back. */
function slimShelter(b: Builder, f: Frame) {
  const far = b.lods.slice(0, 3),
    near = b.lods[0];
  cuboid(far, f, [-4, 3.4], [2.8, 2.9], [-1.35, 1.65], dark, true);
  // Crisp perimeter fascia lip all round the roof and light soffit inset underneath.
  cuboid(b.lods.slice(0, 2), f, [-4.04, 3.44], [2.72, 2.94], [1.6, 1.69], dark, true);
  cuboid(b.lods.slice(0, 2), f, [-4.04, 3.44], [2.74, 2.94], [-1.39, -1.33], dark, true);
  cuboid([near], f, [-4.04, -3.96], [2.74, 2.94], [-1.33, 1.6], dark, true);
  cuboid([near], f, [3.36, 3.44], [2.74, 2.94], [-1.33, 1.6], dark, true);
  cuboid([near], f, [-3.92, 3.32], [2.79, 2.8], [-1.28, 1.56], ceiling, true);
  for (const u of [-3.6, -0.3, 3]) {
    cuboid(b.lods.slice(0, 2), f, [u - 0.06, u + 0.06], [0, 2.8], [-1.21, -1.09], dark);
    // Post base plate and cantilevered roof support rib.
    cuboid([near], f, [u - 0.11, u + 0.11], [0, 0.04], [-1.26, -1.04], dark);
    cuboid([near], f, [u - 0.045, u + 0.045], [2.68, 2.8], [-1.21, 1.45], dark, true);
    stop(b, f, u, -1.15, 0.06, 2.8);
  }
  // Slim rainwater downpipe tucked behind the back-left post.
  const dp = f.at(-3.6, 0, -1.27);
  pole([near], dp[0], dp[2], 0.032, 0.032, dp[1], dp[1] + 2.78, dark, 6);
  for (const u of [-2.8, -0.3, 2.2]) cuboid([near], f, [u - 0.11, u + 0.11], [2.76, 2.79], [0.41, 0.59], lit, true);
}
/** busstop-02, -09: a flat roof with a deep blue edge on fat blue columns with white rings. */
function blueShelter(b: Builder, f: Frame) {
  const far = b.lods.slice(0, 3),
    near = b.lods[0];
  cuboid(far, f, [-4.4, 4.4], [2.6, 3], [-1.7, 1.75], navy);
  for (const m of b.lods.slice(0, 2)) cuboid([m], f, [-4.3, 4.3], [2.59, 2.6], [-1.6, 1.65], ceiling, true);
  for (const u of [-3.6, 0, 3.6]) {
    const p = f.at(u, 0, -1.1);
    pole([near], p[0], p[2], 0.18, 0.18, p[1], p[1] + 2.6, navy, 12);
    pole([near], p[0], p[2], 0.21, 0.21, p[1], p[1] + 0.08, navy, 12, true);
    pole(b.lods.slice(1, 3), p[0], p[2], 0.18, 0.18, p[1], p[1] + 2.6, navy, 5);
    for (const h of [0.35, 1.1, 1.85]) pole([near], p[0], p[2], 0.192, 0.192, p[1] + h, p[1] + h + 0.04, band, 12);
    stop(b, f, u, -1.1, 0.18, 2.6);
  }
  for (const u of [-2.4, 0, 2.4]) cuboid([near], f, [u - 0.12, u + 0.12], [2.56, 2.59], [0.25, 0.45], lit, true);
}
const stop = (b: Builder, f: Frame, u: number, v: number, r: number, h: number) => {
  const [a, e] = [f.at(u - r, 0, v), f.at(u + r, 0, v)];
  b.barrier([[a[0], a[2]], [e[0], e[2]]], a[1], a[1] + h);
};

function seats(b: Builder, f: Frame, plain: boolean) {
  const m = b.lods[0];
  for (const u of plain ? [-1.8, 1.8] : [-1.95, 1.35]) {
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
  const frameUp = plain ? navy : dark;
  cuboid([m], f, [-0.62, 0.62], [0.85, 2.05], [-1.42, -1.36], frameUp, true);
  for (const o of [-0.55, 0.55]) cuboid([m], f, [o - 0.03, o + 0.03], [0, 0.85], [-1.42, -1.36], frameUp);
  cuboid([m], f, [-0.55, 0.55], [0.92, 1.8], [-1.36, -1.352], board);
  letters(m, 'CAMPUS MAP', f.at(0, 1.87, -1.352), f.right, 0.1, white, 1.1);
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
