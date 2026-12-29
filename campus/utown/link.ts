import {
  clamp,
  defineBuilding,
  edgeNormal,
  lerp,
  pathLength,
  resample,
  segDist,
  smooth,
  surf,
  type Builder,
  type P2,
  type P3,
  type Surface,
} from '../../bake/builder.ts';
import { cell, frame, LV, PAL, quad, shift } from './kit.ts';

/** College Link: the bridge from Kent Ridge Crescent over Estate Office Drive and the Ayer Rajah Expressway, with a
 *  sheltered promenade on its west side. */
const ROAD: P2[] = [
  [-225.5, -477],
  [-224.1, -478.7],
  [-219.5, -486.7],
  [-215.1, -502.1],
  [-213.2, -525.1],
  [-216.1, -540],
  [-223.7, -560.7],
  [-228.67, -569.98],
  [-260.26, -636.33],
  [-269.75, -664.45],
  [-272.2, -686.44],
  [-271.91, -699.61],
  [-268.15, -715.97],
  [-261.66, -730.07],
  [-256.12, -737.87],
  [-249.72, -745.21],
  [-241.47, -752],
];
const HALF = 4.3,
  WALK = 5,
  /** Metres from the south end to beyond Estate Office Drive, and the deck level there. */
  CLIMB = 95,
  PAST = 13.7;
/** Kept clear of piers and parapets: Estate Office Drive, its slip, and Create Way where it meets the bridge. */
const DRIVES: P2[][] = [
  [
    [-205.1, -515.3],
    [-213.3, -537.1],
    [-221.7, -545.8],
    [-233, -552.4],
    [-250.5, -558.9],
  ],
  [
    [-250.5, -558.9],
    [-237, -593.5],
  ],
];
const CREATE: P2[] = [
  [-272.8, -748.7],
  [-261, -750],
  [-248, -753],
];
const from = (q: P2, way: P2[]) => Math.min(...way.slice(1).map((c, i) => segDist(q[0], q[1], way[i], c)));
/** The covered walk leaves the south end of the bridge for the bus stop (OSM w125843598). */
const TAIL: P2[] = [
  [-236.47, -480.19],
  [-242.28, -475.12],
  [-250.41, -473.7],
];

export default defineBuilding({
  id: 'utown-college-link',
  replaces: [],
  replacesRoads: ['w174771671', 'w743307365', 'w743307366', 'w743307367', 'w743307368', 'w1431606700', 'w438517415', 'w125843598', 'w491082908', 'w1317516795', 'w1317516796'],
  sources: [
    'dossiers/utown-core/create-01.jpg: curved deck, parapet with planting along its edges',
    'KartaView 1872639481 and 1872639673 (2023-03-09): Estate Office Drive passes under the bridge, 4.5 m limit on its edge beam; one wide girder, planted edges',
    'sv-nw 04 (KartaView 2023): bridge meets Kent Ridge Crescent at grade between parapets with rails',
    'OSM w174771671 and w743307365 to w743307368 road, w438517415 cycleway and w125843598 covered walkway on the same deck',
  ],
  guesses: [
    'deck widths 8.6 m and 5 m',
    'profile: from the ground at Kent Ridge Crescent to 13.7 m past Estate Office Drive, then 14.4 m over the expressway',
    'pier spacing',
    'walkway roof',
  ],
  build(b, site) {
    const p = resample(ROAD, 6),
      s = pathLength(ROAD),
      south = site.ground(...ROAD[0]) + 0.08;
    const y = p.map((_, i) => {
      const d = (i / (p.length - 1)) * s;
      return d < CLIMB ? lerp(south, PAST, d / CLIMB) : lerp(PAST, LV.plaza, smooth(clamp((d - CLIMB) / 60, 0, 1)));
    });
    // outward side of this path is the promenade's side when it is positive
    const side = edgeNormal(p[0], p[1])[0] < 0 ? 1 : -1;
    const at = (o: number) => shift(p, o * side);
    const deck = surf('membrane', '#4a4c4e');
    slabBetween(b, at(-HALF), at(HALF), y, 1.5, deck, PAL.whiteShade);
    slabBetween(
      b,
      at(HALF),
      at(HALF + WALK),
      y.map((v) => v + 0.12),
      0.9,
      PAL.granite,
      PAL.whiteShade,
    );
    const line = at(0);
    for (let i = 1; i < p.length - 2; i += 1) {
      const f = frame(line[i], line[i + 1]);
      if (i % 2)
        b.prism(
          cell(f, 0, Math.min(3, f.L), -0.06, 0.06),
          Math.max(y[i], y[i + 1]) + 0.005,
          Math.max(y[i], y[i + 1]) + 0.02,
          surf('paint', '#e9e9e4'),
          { reach: 'near', collide: false, occlude: false },
        );
    }
    // parapets with a planted trough on the outside
    for (const o of [-HALF - 0.1, HALF + WALK + 0.1]) {
      const q = at(o),
        r = at(o + Math.sign(o) * 0.75);
      for (let i = 0; i < p.length - 1; i++) {
        if (from([(q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2], CREATE) < 6) continue;
        const f = frame(q[i], q[i + 1]),
          n: P3 = [f.n[0], 0, f.n[1]];
        const [a, c, d, e] = [q[i], q[i + 1], r[i + 1], r[i]];
        for (const [m, k] of [
          [a, c],
          [e, d],
        ] as const)
          quad(
            b,
            [
              [m[0], y[i] - 1.5, m[1]],
              [k[0], y[i + 1] - 1.5, k[1]],
              [k[0], y[i + 1] + 0.95, k[1]],
              [m[0], y[i] + 0.95, m[1]],
            ],
            m === a ? n : [-n[0], 0, -n[2]],
            PAL.white,
            'always',
          );
        quad(
          b,
          [
            [a[0], y[i] + 0.95, a[1]],
            [c[0], y[i + 1] + 0.95, c[1]],
            [d[0], y[i + 1] + 0.95, d[1]],
            [e[0], y[i] + 0.95, e[1]],
          ],
          [0, 1, 0],
          PAL.hedge,
          'far',
        );
        quad(
          b,
          [
            [a[0], y[i] - 1.5, a[1]],
            [c[0], y[i + 1] - 1.5, c[1]],
            [d[0], y[i + 1] - 1.5, d[1]],
            [e[0], y[i] - 1.5, e[1]],
          ],
          [0, -1, 0],
          PAL.whiteShade,
          'mid',
        );
        b.barrier([a, c], Math.min(y[i], y[i + 1]) - 0.5, Math.max(y[i], y[i + 1]) + 1);
        const h = Math.hypot(d[0] - e[0], d[1] - e[1]);
        for (let u = 0.8; u < h; u += 1.5) {
          const t = u / h;
          b.box(
            [
              lerp(a[0], c[0], t) * 0.5 + lerp(e[0], d[0], t) * 0.5,
              lerp(y[i], y[i + 1], t) + 0.75,
              lerp(a[1], c[1], t) * 0.5 + lerp(e[1], d[1], t) * 0.5,
            ],
            [1.4, 0.55 + (i % 3) * 0.12, 0.8],
            surf('hedge', '#58793a'),
            { yaw: Math.atan2(d[1] - e[1], d[0] - e[0]), reach: 'mid' },
          );
        }
      }
    }
    shelter(
      b,
      at(HALF + WALK - 1.9),
      y.map((v) => v + 0.12),
      1.8,
      surf('metal', '#8b9499'),
    );
    // piers, kept off the carriageways by standing them at even thirds of the clear runs
    p.forEach((q, i) => {
      const g = site.ground(q[0], q[1]);
      if (i % 5 !== 2 || y[i] - g < 4.2 || DRIVES.some((d) => [-2.4, 1.6, 5.6].some((o) => from(at(o)[i], d) < 4.2))) return;
      for (const o of [-2.4, 5.6]) {
        const c = at(o)[i];
        b.column(c[0], c[1], 0.75, g - 1, y[i] - 1.4, PAL.whiteShade, 'far');
      }
      const f = frame(at(-HALF)[i], at(HALF + WALK)[i]);
      b.prism(cell(f, 0.3, f.L - 0.3, -0.8, 0.8), y[i] - 2.4, y[i] - 1.4, PAL.whiteShade, { bottom: PAL.whiteShade });
    });
    // --- Covered walk on the ground south of the bridge.
    const t = resample([at(HALF + WALK / 2)[0], ...TAIL], 5),
      ty = t.map((q) => site.ground(q[0], q[1]) + 0.1);
    slabBetween(b, shift(t, -1.6), shift(t, 1.6), ty, 0.5, PAL.granite, PAL.whiteShade);
    shelter(b, t, ty, 1.6, surf('metal', '#8b9499'));
  },
});

/** Deck surface between two paths, its underside and both edges. */
function slabBetween(b: Builder, l: P2[], r: P2[], y: number[], thick: number, top: Surface, under: Surface) {
  for (let i = 0; i < l.length - 1; i++) {
    const c: [P2, number][] = [
      [l[i], y[i]],
      [l[i + 1], y[i + 1]],
      [r[i + 1], y[i + 1]],
      [r[i], y[i]],
    ];
    const up = c.map(([q, h]): P3 => [q[0], h, q[1]]) as [P3, P3, P3, P3],
      down = c.map(([q, h]): P3 => [q[0], h - thick, q[1]]) as [P3, P3, P3, P3];
    quad(b, up, [0, 1, 0], top, 'always');
    quad(b, down, [0, -1, 0], under, 'far');
    for (const [j, k] of [
      [0, 1],
      [2, 3],
    ])
      quad(b, [down[j], down[k], up[k], up[j]], null, under, 'far');
    b.floor(
      c.map(([q]) => q),
      (y[i] + y[i + 1]) / 2,
    );
  }
}

/** Flat white roof on single posts, following the deck. */
export function shelter(b: Builder, path: P2[], y: number[], half = 1.6, roof: Surface = PAL.white) {
  const [l, r] = [shift(path, -half), shift(path, half)];
  for (let i = 0; i < path.length - 1; i++) {
    const h = [y[i] + 3, y[i + 1] + 3],
      c = (k: number): [P3, P3, P3, P3] => [
        [l[i][0], h[0] + k, l[i][1]],
        [l[i + 1][0], h[1] + k, l[i + 1][1]],
        [r[i + 1][0], h[1] + k, r[i + 1][1]],
        [r[i][0], h[0] + k, r[i][1]],
      ],
      up = c(0.2),
      lo = c(0);
    quad(b, up, [0, 1, 0], roof, 'always');
    quad(b, lo, [0, -1, 0], PAL.whiteShade, 'far');
    quad(b, [lo[0], lo[1], up[1], up[0]], null, PAL.white, 'far');
    quad(b, [lo[2], lo[3], up[3], up[2]], null, PAL.white, 'far');
    b.column(path[i][0], path[i][1], 0.1, y[i] - 0.2, h[0], PAL.steel, 'mid');
  }
}
