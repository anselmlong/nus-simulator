import { surf, type Builder } from '../builder.ts';
import { dist2, lerp, type P2, type P3 } from '../geom.ts';
import { packSurface } from '../mesh.ts';
import type { Terrain } from '../terrain.ts';
import type { RoadDef } from '../world.ts';
import { drape, patch, simplify3 } from './drape.ts';
import { atGrade, DRIVE, Grid, type Outline } from './outline.ts';
import { RAIL } from './parts.ts';
import { Track } from './path.ts';
import { cuboid, extrude, frame, globe, pole, railing, rect } from './solids.ts';

export interface Place {
  terrain: Terrain;
  outline: Outline;
  roads: readonly RoadDef[];
  byId: ReadonlyMap<string, RoadDef>;
  /** Clear of buildings, roofs, stairs and paths by about this much. */
  free(x: number, z: number, pad?: number): boolean;
  near(x: number, z: number, pad?: number): boolean;
}

const grey = surf('metal', '#8f9496'),
  head = surf('metal', '#c3c6c6'),
  glass = surf('sign', '#eeeade'),
  yellow = surf('render', '#e0b83a'),
  black = surf('render', '#24262a'),
  blue = surf('paint', '#1f4fa0'),
  white = surf('paint', '#dedcd2'),
  steel = surf('metal', '#a7abac');

/** Zebras seen in photos: the crossing beside the camera point. No survey maps them, so these three are all there are. */
const ZEBRAS: { road: string; near: P2 }[] = [
  // sign-06, linkway-08: the raised crossing at the SDE drop-off.
  { road: 'w635396724', near: [-690, -117] },
  // linkway-04: S12, Lower Kent Ridge Road.
  { road: 'w652569818', near: [252, -73.5] },
  // road-05: stripes in front of the car at (351, -62), bearing 70.
  { road: 'w652569816', near: [356, -64] },
];
const ZEBRA_LONG = 3;

export type Zebra = { road: RoadDef; s: number };
export function zebras(byId: ReadonlyMap<string, RoadDef>): Zebra[] {
  return ZEBRAS.flatMap(({ road, near }) => {
    const r = byId.get(road);
    if (!r) return [];
    const tr = new Track(r.pts);
    let s = 0;
    for (let q = 0; q < tr.length; q += 0.25) if (dist2(tr.at(q), near) < dist2(tr.at(s), near)) s = q;
    return [{ road: r, s: Math.max(ZEBRA_LONG / 2, Math.min(tr.length - ZEBRA_LONG / 2, s)) }];
  });
}
/** Road stretches the other markings leave to a zebra. */
export const zebraCuts = (z: readonly Zebra[]) => new Map(z.map((q) => [q.road.id, [[q.s - ZEBRA_LONG / 2 - 0.5, q.s + ZEBRA_LONG / 2 + 0.5]] as [number, number][]]));

export function crossings(b: Builder, p: Place, list: readonly Zebra[]) {
  for (const { road, s } of list) {
    const tr = new Track(road.pts),
      c = tr.at(s);
    if (!p.near(c[0], c[1])) continue;
    const half = road.width / 2,
      // Stripes and gaps of about 0.6 m, read off road-05 against the lane width.
      n = Math.round((road.width - 0.6) / 1.2);
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * 1.2;
      patch(b, p.terrain, tr.at(s - ZEBRA_LONG / 2, o), tr.at(s + ZEBRA_LONG / 2, o), 0.6, white, 2);
    }
    // Belisha beacon on each side, on the approach edge (linkway-04, sign-06).
    for (const side of [1, -1]) {
      const [x, z] = tr.at(s - side * (ZEBRA_LONG / 2 + 0.4), side * (half + 0.55)),
        y = p.terrain.at(x, z),
        d = tr.dir(s);
      for (let k = 0; k < 8; k++) pole(b.lods.slice(0, 2), x, z, 0.06, 0.06, y + (k ? k * 0.35 : -0.3), y + (k + 1) * 0.35, k % 2 ? yellow : black, 6);
      globe(b.lods.slice(0, 2), x, y + 2.98, z, 0.18, surf('sign', '#e3b23a'), 8);
      const f = frame(x, y, z, Math.atan2(-d[0] * side, -d[1] * side));
      cuboid(b.lods.slice(0, 2), f, [0.08, 0.62], [2, 2.54], [-0.015, 0.015], blue, true);
      const [a, e, g] = [f.at(0.14, 2.07, 0.02), f.at(0.56, 2.07, 0.02), f.at(0.35, 2.47, 0.02)];
      b.face([a, e, g], f.front, white, 'near');
      b.barrier([[x - 0.06, z], [x + 0.06, z]], y, y + 3);
    }
  }
}

/** lt27-02, ea-02, e1a-02: a tapered grey pole about 8.5 m high (est.) with one curved arm over the road. */
function streetLamp(b: Builder, x: number, y: number, z: number, d: P2) {
  const [near, mid, far] = b.lods,
    H = 8.5,
    f = frame(x, y, z, Math.atan2(d[0], d[1]));
  pole([near], x, z, 0.1, 0.05, y - 0.4, y + H - 1, grey, 7);
  pole([near], x, z, 0.14, 0.13, y - 0.4, y + 0.9, grey, 7);
  pole([mid], x, z, 0.1, 0.05, y - 0.4, y + H - 1, grey, 4);
  pole([far], x, z, 0.1, 0.06, y - 0.4, y + H - 0.4, grey, 3);
  const arm = (n: number) => Array.from({ length: n + 1 }, (_, i): P3 => {
    const a = (i / n) * (Math.PI / 2) * 0.96;
    return f.at(0, H - 1 + Math.sin(a), 1.7 * (1 - Math.cos(a)));
  });
  extrude([near], arm(6), rect(0, -0.03, 0.06, 0.06), grey, false);
  extrude([mid], arm(2), rect(0, -0.04, 0.07, 0.07), grey, false);
  cuboid(b.lods.slice(0, 3), f, [-0.13, 0.13], [H - 0.06, H + 0.07], [1.5, 2.15], head, true);
  cuboid([near], f, [-0.09, 0.09], [H - 0.1, H - 0.06], [1.66, 2.08], glass, true);
  b.barrier([[x - 0.1, z], [x + 0.1, z]], y, y + H);
}

/** e2-02, lt27-02: a white globe about 0.4 m across on a slim pole, 3.3 m high (est.). */
function pathLamp(b: Builder, x: number, y: number, z: number) {
  pole([b.lods[0]], x, z, 0.05, 0.04, y - 0.3, y + 3, grey, 6);
  pole([b.lods[0]], x, z, 0.07, 0.085, y + 2.94, y + 3.02, black, 6);
  pole([b.lods[1]], x, z, 0.05, 0.05, y - 0.3, y + 3, grey, 3);
  globe([b.lods[0]], x, y + 3.18, z, 0.2, glass, 10);
  globe([b.lods[1]], x, y + 3.18, z, 0.2, glass, 4);
  b.barrier([[x - 0.05, z], [x + 0.05, z]], y, y + 3);
}

/**
 * OSM maps five lamps in all, so spacing is chosen, not measured: 30 m staggered along roads, which is what Singapore
 * roads of this width usually have, and 24 m along the wider paths.
 */
export function lamps(b: Builder, p: Place) {
  const placed = new Grid<P2>(32),
    clear = (x: number, z: number, d: number) => {
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (placed.at(x + i * 32, z + j * 32).some((q) => dist2(q, [x, z]) < d)) return false;
      return true;
    },
    put = (x: number, z: number) => placed.add([x, z, x, z], [x, z]);
  for (const r of p.roads) {
    if (!DRIVE.has(r.kind) || r.kind === 'expressway' || r.kind === 'service' || !atGrade(r)) continue;
    const tr = new Track(r.pts);
    for (let s = Math.min(6, tr.length / 2), side = 1; s < tr.length; s += 3) {
      for (const k of [side, -side]) {
        const [x, z] = tr.at(s, k * (r.width / 2 + 0.7));
        if (p.outline.dist(x, z) > -0.45 || !p.free(x, z, 0.2) || !clear(x, z, 24)) continue;
        put(x, z);
        const d = tr.dir(s);
        if (p.near(x, z)) streetLamp(b, x, p.terrain.at(x, z), z, [-d[1] * k, d[0] * k]);
        side = -side;
        break;
      }
    }
  }
  for (const r of p.roads) {
    if (r.kind !== 'footway' || r.width < 2 || !atGrade(r)) continue;
    const tr = new Track(r.pts);
    for (let s = Math.min(4, tr.length / 2), side = 1; s < tr.length; s += 4) {
      const [x, z] = tr.at(s, side * (r.width / 2 + 0.35));
      if (p.outline.dist(x, z) > -2 || !p.free(x, z, 0.15) || !clear(x, z, 24)) continue;
      put(x, z);
      if (p.near(x, z)) pathLamp(b, x, p.terrain.at(x, z), z);
      side = -side;
    }
  }
}

/** Runs beside a way: [way, side (1 left of its nodes), from, to, offset from the kerb]. */
const GUARDRAILS: [string, 1 | -1, number, number, number][] = [
    // road-07: forest side of Kent Ridge Road from the camera at (317, 195) round the bend ahead.
    ['w634934091', 1, 95, Infinity, 0.75],
    // road-04: outer side of the bend at (-692, -357).
    ['w399017460', 1, 0, Infinity, 0.6],
  ],
  GREEN: typeof GUARDRAILS = [
    // road-04: behind the 1.3 m path on the inner side of the same bend.
    ['w399017460', -1, 0, Infinity, 1.5],
  ];

/** W-beam, 0.31 m deep with its top 0.75 m up (standard section), painted in black and yellow blocks. */
function guardrail(b: Builder, t: Terrain, path: P2[]) {
  const tr = new Track(path),
    [near, mid] = b.lods,
    y = (q: P2) => t.at(q[0], q[1]);
  for (let s = 0; s < tr.length; s += 0.6) {
    const run = tr.run(s, Math.min(tr.length, s + 0.6)).map((q): P3 => [q[0], y(q) + 0.44, q[1]]);
    if (run.length < 2) continue;
    const c = Math.round(s / 0.6) % 2 ? yellow : black;
    extrude([near], run, [[-0.02, 0], [0.05, 0.05], [0.05, 0.1], [-0.02, 0.155], [0.05, 0.21], [0.05, 0.26], [-0.02, 0.31], [-0.05, 0.31], [-0.05, 0]], c, false);
    extrude([mid], run, rect(0, 0, 0.08, 0.31), c, false);
  }
  for (let s = 0.3; s < tr.length; s += 2) {
    const q = tr.at(s, -0.1);
    pole([near], q[0], q[1], 0.07, 0.07, y(q) - 0.4, y(q) + 0.7, grey, 4);
  }
  const ys = path.map(y);
  for (let i = 1; i < path.length; i++) b.barrier([path[i - 1], path[i]], Math.min(ys[i - 1], ys[i]), Math.max(ys[i - 1], ys[i]) + 0.75);
}

export function barriers(b: Builder, p: Place) {
  const beside = ([id, side, from, to, off]: (typeof GUARDRAILS)[number]): P2[][] => {
    const r = p.byId.get(id);
    if (!r || !r.pts.some((q) => p.near(q[0], q[1]))) return [];
    const run = new Track(r.pts).run(from, to, side * (r.width / 2 + off)),
      // A side road opens the rail.
      out: P2[][] = [[]];
    for (const q of drape(p.terrain, run, 0, 0).map((v): P2 => [v[0], v[2]])) {
      if (p.outline.dist(q[0], q[1]) < -0.3) out[out.length - 1].push(q);
      else if (out[out.length - 1].length) out.push([]);
    }
    return out.filter((q) => q.length > 1);
  };
  for (const g of GUARDRAILS) for (const run of beside(g)) guardrail(b, p.terrain, g[1] > 0 ? run.slice().reverse() : run);
  for (const g of GREEN) for (const run of beside(g)) railing(b, simplify3(run.map((q): P3 => [q[0], p.terrain.at(q[0], q[1]), q[1]]), 0.03), RAIL.green);
}

/** busstop-09: white bollards with chevrons along the kerb at LT27; road-05: steel posts joined by chain. */
export function bollards(b: Builder, p: Place) {
  const kerbside: [P2, P2][] = [[[497, -91.5], [509, -92.5]]];
  for (const [a, e] of kerbside)
    for (let i = 0; i < 6; i++) {
      const x = lerp(a[0], e[0], i / 5),
        z = lerp(a[1], e[1], i / 5);
      if (!p.near(x, z) || p.outline.dist(x, z) > -0.3) continue;
      const y = p.terrain.at(x, z);
      pole(b.lods.slice(0, 2), x, z, 0.08, 0.08, y - 0.2, y + 0.95, surf('render', '#dcdcd6'), 8, true);
      pole([b.lods[0]], x, z, 0.1, 0.095, y - 0.05, y + 0.06, black, 8, true);
      for (const [h, c] of [[0.62, '#d96c2b'], [0.72, '#24262a'], [0.82, '#d96c2b']] as const) pole([b.lods[0]], x, z, 0.086, 0.086, y + h, y + h + 0.06, surf('render', c), 8);
      b.barrier([[x - 0.08, z], [x + 0.08, z]], y, y + 0.95);
    }
  // Six ball-top posts about 2.3 m apart (est.) on the lawn edge north of the zebra in road-05.
  const r = p.byId.get('w652569816');
  if (!r || !p.near(r.pts[0][0], r.pts[0][1])) return;
  const tr = new Track(r.pts),
    c = packSurface(surf('metal', '#c9cbca')),
    posts: P3[] = [];
  for (let i = 0; i < 6; i++) {
    const [x, z] = tr.at(3 + i * 2.3, r.width / 2 + 2.2);
    if (!p.free(x, z, 0.1) || p.outline.dist(x, z) > -1) continue;
    const y = p.terrain.at(x, z);
    pole(b.lods.slice(0, 2), x, z, 0.05, 0.05, y - 0.2, y + 0.9, steel, 8, true);
    globe([b.lods[0]], x, y + 0.94, z, 0.068, steel, 8);
    b.barrier([[x - 0.05, z], [x + 0.05, z]], y, y + 0.95);
    const last = posts[posts.length - 1],
      span = last ? dist2([last[0], last[2]], [x, z]) : 0;
    if (last && span > 0.1 && span < 3)
      for (let k = 0; k < 6; k++) {
        const at = (q: number): P3 => [lerp(last[0], x, q), lerp(last[1], y, q) + 0.82 - 0.9 * q * (1 - q), lerp(last[2], z, q)],
          [u, v] = [at(k / 6), at((k + 1) / 6)],
          n: P3 = [(z - last[2]) / span, 0, (last[0] - x) / span];
        for (const s of [1, -1]) b.lods[0].quad(u, v, [v[0], v[1] + 0.03, v[2]], [u[0], u[1] + 0.03, u[2]], [n[0] * s, 0, n[2] * s], c);
        b.lods[0].quad([u[0] - n[0] * 0.014, u[1] + 0.03, u[2] - n[2] * 0.014], [v[0] - n[0] * 0.014, v[1] + 0.03, v[2] - n[2] * 0.014], [v[0] + n[0] * 0.014, v[1] + 0.03, v[2] + n[2] * 0.014], [u[0] + n[0] * 0.014, u[1] + 0.03, u[2] + n[2] * 0.014], [0, 1, 0], c);
      }
    posts.push([x, y, z]);
  }
}
