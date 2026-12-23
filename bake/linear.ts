import type { LanduseDef, RoadDef, WorldData } from './world.ts';
import {
  area,
  clean,
  dist2,
  edgeNormal,
  lerp,
  offset,
  pathLength,
  resample,
  surf,
  type Builder,
  type P2,
  type Ring,
} from './builder.ts';
import type { Terrain } from './terrain.ts';

const white = surf('paint', '#e8e8e2'),
  slab = surf('concrete', '#c3c1b8'),
  post = surf('metal', '#b9bbb8');

/** Closed ribbon around a polyline. */
export function ribbon(path: Ring, half: number): P2[] {
  const n = path.length,
    side = (s: number) =>
      path.map((p, i): P2 => {
        const a = edgeNormal(path[Math.max(0, i - 1)], path[Math.max(1, i)]),
          b = edgeNormal(path[Math.min(n - 2, i)], path[Math.min(n - 1, i + 1)]);
        const x = a[0] + b[0],
          z = a[1] + b[1],
          k = Math.min(2, 2 / Math.max(0.1, x * x + z * z));
        return [p[0] + x * k * half * s, p[1] + z * k * half * s];
      });
  return [...side(1), ...side(-1).reverse()];
}

/** Flat-roofed covered walk: utown-colleges/ref_01 shows a thin dark-edged slab on slim square posts. */
export function linkway(b: Builder, r: RoadDef, t: Terrain) {
  const p = resample(r.pts, 3),
    roof = surf('metal', '#8f9391'),
    h = p.map((q) => t.at(q[0], q[1]) + 2.9);
  for (let k = 0; k < 3; k++) for (let i = 1; i < h.length - 1; i++) h[i] = (h[i - 1] + h[i] + h[i + 1]) / 3;
  const half = r.width / 2 + 0.2;
  strip(
    b,
    p,
    half,
    h.map((y) => y + 0.22),
    h,
    roof,
    surf('render', '#d5d6d2'),
  );
  for (let i = 1; i < p.length - 1; i += 2) {
    const n = edgeNormal(p[i], p[i + 1]);
    for (const s of [-1, 1]) {
      const x = p[i][0] + n[0] * (half - 0.3) * s,
        z = p[i][1] + n[1] * (half - 0.3) * s;
      b.box([x, t.at(x, z) - 0.2, z], [0.16, h[i] - t.at(x, z) + 0.2, 0.16], post, {
        yaw: Math.atan2(n[1], n[0]),
        reach: 'mid',
      });
    }
  }
}

/** A deck that follows a path at given heights: linkway roofs, bridges. */
function strip(
  b: Builder,
  p: Ring,
  half: number,
  top: number[],
  bot: number[],
  s: ReturnType<typeof surf>,
  under: ReturnType<typeof surf>,
) {
  const L = ribbon(p, half),
    n = p.length;
  for (let i = 0; i < n - 1; i++) {
    const a = L[i],
      c = L[i + 1],
      d = L[2 * n - 2 - i],
      e = L[2 * n - 1 - i],
      N = edgeNormal(p[i], p[i + 1]);
    b.face(
      [
        [a[0], top[i], a[1]],
        [c[0], top[i + 1], c[1]],
        [d[0], top[i + 1], d[1]],
        [e[0], top[i], e[1]],
      ],
      [0, 1, 0],
      s,
    );
    b.face(
      [
        [a[0], bot[i], a[1]],
        [c[0], bot[i + 1], c[1]],
        [d[0], bot[i + 1], d[1]],
        [e[0], bot[i], e[1]],
      ],
      [0, -1, 0],
      under,
      'mid',
    );
    b.face(
      [
        [a[0], bot[i], a[1]],
        [c[0], bot[i + 1], c[1]],
        [c[0], top[i + 1], c[1]],
        [a[0], top[i], a[1]],
      ],
      [N[0], 0, N[1]],
      s,
      'far',
    );
    b.face(
      [
        [e[0], bot[i], e[1]],
        [d[0], bot[i + 1], d[1]],
        [d[0], top[i + 1], d[1]],
        [e[0], top[i], e[1]],
      ],
      [-N[0], 0, -N[1]],
      s,
      'far',
    );
  }
}

export function steps(b: Builder, r: RoadDef, t: Terrain) {
  let a = r.pts[0],
    c = r.pts[r.pts.length - 1];
  if (r.underground || r.conveying || dist2(a, c) < 0.8) return;
  if (t.at(a[0], a[1]) > t.at(c[0], c[1])) [a, c] = [c, a];
  const y0 = t.at(a[0], a[1]),
    y1 = Math.max(t.at(c[0], c[1]), y0 + 0.15);
  b.stairs(a, c, r.width, y0 - 0.05, y1 + 0.05, slab);
}

/** Deck, parapets and piers between the ground at either end. */
export function bridge(b: Builder, r: RoadDef, t: Terrain) {
  const p = resample(r.pts, 8),
    half = r.width / 2,
    ya = t.at(p[0][0], p[0][1]),
    yb = t.at(p[p.length - 1][0], p[p.length - 1][1]);
  const y = p.map((q, i) => Math.max(lerp(ya, yb, i / (p.length - 1)), t.at(q[0], q[1])) + 0.08);
  const foot = r.kind === 'footway' || r.kind === 'covered' || r.kind === 'cycleway';
  strip(
    b,
    p,
    half,
    y,
    y.map((v) => v - (foot ? 0.4 : 1.4)),
    foot ? surf('paver', '#b9b4a8') : surf('membrane', '#4a4c4e'),
    slab,
  );
  for (let i = 0; i < p.length - 1; i++) {
    const n = edgeNormal(p[i], p[i + 1]);
    for (const s of [-1, 1]) {
      const o = half * s,
        A: P2 = [p[i][0] + n[0] * o, p[i][1] + n[1] * o],
        B: P2 = [p[i + 1][0] + n[0] * o, p[i + 1][1] + n[1] * o];
      for (const k of [-1, 1])
        b.face(
          [
            [A[0], y[i], A[1]],
            [B[0], y[i + 1], B[1]],
            [B[0], y[i + 1] + 1, B[1]],
            [A[0], y[i] + 1, A[1]],
          ],
          [n[0] * k, 0, n[1] * k],
          slab,
          'mid',
        );
      b.barrier([A, B], y[i] - 0.5, y[i] + 1);
    }
    b.floor(ribbon([p[i], p[i + 1]], half), (y[i] + y[i + 1]) / 2);
    const g = t.at(p[i][0], p[i][1]);
    if (i % 3 === 1 && y[i] - g > 3) b.column(p[i][0], p[i][1], foot ? 0.35 : 0.8, g - 1, y[i] - 0.4, slab);
  }
}

/** Centre dashes on two-way campus roads: 2 m mark, 4 m gap; lane width from the data. */
export function markings(b: Builder, r: RoadDef, t: Terrain) {
  if (!r.lanes || r.lanes < 2 || r.bridge || r.tunnel || pathLength(r.pts) < 8) return;
  const p = resample(r.pts, 1),
    lw = r.width / r.lanes;
  for (let l = 1; l < r.lanes; l++) {
    const o = -r.width / 2 + l * lw,
      mid = r.twoWay && l === (r.lanesLeft ?? r.lanes / 2);
    for (let i = 1; i < p.length - 3; i += mid ? 4 : 6) {
      const n = edgeNormal(p[i], p[i + 2]),
        P = (q: P2, k: number) => {
          const x = q[0] + n[0] * (o + k),
            z = q[1] + n[1] * (o + k);
          return [x, t.at(x, z) + 0.035, z] as const;
        };
      b.face([P(p[i], -0.06), P(p[i + 2], -0.06), P(p[i + 2], 0.06), P(p[i], 0.06)], [0, 1, 0], white, 'near');
    }
  }
}

const COURT: Partial<Record<LanduseDef['kind'], string>> = {
  tennis: '#3f6f57',
  basketball: '#8c4a3c',
  track: '#a4503f',
};
export function surfaces(b: Builder, world: WorldData, t: Terrain, keep: (x: number, z: number) => boolean) {
  for (const l of world.landuse) {
    const r = clean(l.poly);
    if (r.length < 3 || Math.abs(area(r)) < 3 || !keep(r[0][0], r[0][1])) continue;
    if (l.kind === 'pool' || l.kind === 'water') {
      const y = t.range(r).max + 0.12;
      b.prism(offset(r, 0.5), y - 0.7, y, surf('paver', '#cfcbc0'), { holes: [r], occlude: false });
      b.prism(r, y - 0.15, y - 0.12, surf('water', l.kind === 'pool' ? '#3fb2bf' : '#3b5a50'), {
        sides: false,
        collide: false,
        occlude: false,
      });
    } else if (COURT[l.kind]) {
      const holes = (l.holes ?? []).map((h) => clean(h)),
        y = t.range(r).max + 0.05;
      b.prism(r, y - 1, y, surf('membrane', COURT[l.kind]!), { holes, occlude: false });
    }
  }
}
