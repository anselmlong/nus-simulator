import {
  clamp,
  clean,
  defineBuilding,
  dist2,
  inside,
  offset,
  resample,
  surf,
  type Builder,
  type P2,
} from '../../bake/builder.ts';
import { shelter } from './link.ts';
import { band, cell, frame, LV, PAL, shift, sign, strut } from './kit.ts';

/**
 * Town Plaza: an open granite deck between CREATE Tower and the research wings, under a high steel and glass canopy.
 * The deck meets the College Link road on the south, the footbridge to the Stephen Riady Centre on the west and the
 * brick steps to Town Green on the north-west.
 */
const G = LV.plaza;
const WHITE = surf('render', '#e4e5e1'),
  GLASS = surf('glass', '#c3cfcd'),
  STEEL = surf('metal', '#d5d8d5'),
  BENCH = surf('concrete', '#a7a59f');
/** Service lane from Create Way to the foot of the brick steps, in the cutting west of the tower (OSM w396880475). */
const LANE: P2[] = [
  [-379, -806.7],
  [-374.4, -810],
  [-359.6, -834.2],
  [-347.5, -855],
  [-344, -863.6],
];
const EAST_WALK: P2[] = [
  [-344.4, -982.9],
  [-339.1, -987.0],
  [-333.4, -987.0],
  [-330.4, -983.9],
  [-328.3, -976.3],
  [-327.7, -963.9],
  [-326.0, -957.7],
  [-324.6, -952.8],
  [-322.3, -943.1],
  [-321.6, -941.0],
  [-319.7, -935.0],
  [-313.0, -916.6],
  [-305.8, -908.4],
  [-296.8, -891.8],
  [-292.4, -879.3],
  [-295.4, -863.5],
];
const CANOPY = clean([
  [-271, -794.5],
  [-256, -793.5],
  [-256.4, -811],
  [-272.6, -819.6],
  [-279.4, -833.4],
  [-294.4, -842],
  [-303, -833],
  [-291, -820.4],
  [-295.6, -811.4],
  [-287.5, -803.2],
  [-281.6, -808],
]);
const HIGH = 29.4;
/** Create Way in the underpass below the College Link junction (OSM w1317522268 to w1317516798), and its fall. */
const UNDER: P2[] = [
  [-300.7, -754.2],
  [-286.5, -753.3],
  [-273.6, -754.1],
  [-266.2, -755.1],
  [-246.4, -759],
  [-235.6, -762],
  [-229, -764.3],
  [-213, -769.7],
  [-197, -775.2],
];
const underY = (x: number) =>
    x < -215 ? 8 + clamp((x + 266) / 51, 0, 1) : 9 + 1.1 * clamp((x + 215) / 18, 0, 1),
  /** Half the clear width between the walls, and the soffit. */
  CLEAR = 5.2,
  SOFFIT = G - 1.1;

export default defineBuilding({
  id: 'utown-plaza',
  replaces: ['r15314907_0', 'w1151101087'],
  replacesRoads: ['w311360827', 'w496067063', 'w228622149'],
  sources: [
    'dossiers/utown-core/create-05.jpg, town-plaza-02.jpg: canopy three storeys up on tall white square columns, lamps, banners, trees',
    'dossiers/utown-core/town-plaza-01.jpg: grey granite planks, long granite benches, shallow pool with jets',
    'dossiers/utown-core/create-01.jpg: low sloping canopies on the south side',
    'KartaView 1872629769 and 1872629881 (2023-03-09): Create Way passes under the College Link junction, round columns beside the lanes, both ends open',
    'OSM r15314907 plaza, w1151101087 link roof, plaza pools',
  ],
  guesses: [
    'canopy outline in plan and its column positions',
    'plaza level 14.4 m, set to meet the footbridge, the College Link deck and the storey heights either side',
    'underpass: 10.4 m between the walls, 4.3 m headroom, column spacing, plain closed walls (the photo shows part of the south side open to planting)',
    'positions of benches, lamps and trees',
  ],
  grades: [
    {
      ring: [
        [-341, -836],
        [-326, -853],
        [-300, -857],
        [-294, -860],
        [-222, -895],
        [-211, -880],
        [-196, -850],
        [-196, -822],
        [-158, -816],
        [-157, -803],
        [-209, -795],
        [-213, -772],
        [-228, -757],
        [-244, -749],
        [-262, -747],
        [-262, -764],
        [-292, -770],
        [-315, -779],
        [-334, -788],
        [-352, -800],
        [-359, -812],
      ],
      y: G - 0.15,
      falloff: 9,
    },
    // buries the world shrubs under the deck
    {
      ring: [
        [-318, -843],
        [-303, -846],
        [-293, -838],
        [-282, -835],
        [-276, -820],
        [-259, -806],
        [-256, -789],
        [-218, -789],
        [-216, -781],
        [-236, -769],
        [-256, -770],
        [-266, -771],
        [-272, -790],
        [-292, -815],
        [-312, -832],
      ],
      y: G - 1.5,
      falloff: 2.5,
    },
    // under the brick steps down to the green, which stand on their own cheeks
    {
      ring: band(
        [
          [-341.7, -864.5],
          [-326, -854.7],
        ],
        -3,
        3,
      ),
      y: 8.2,
      falloff: 1.2,
    },
    // the underpass, cut back out of the raised plaza
    { ring: band(UNDER.slice(2), -CLEAR - 1.3, CLEAR + 1.3), y: underY, falloff: 1.5 },
    { ring: band(LANE, -2.6, 2.6), y: (x) => 9 + 0.6 * Math.max(0, Math.min(1, (-344 - x) / 35)), falloff: 4 },
  ],
  clearTrees: [
    [
      [-325, -856],
      [-296, -862],
      [-250, -862],
      [-236, -812],
      [-208, -796],
      [-212, -768],
      [-262, -756],
      [-300, -800],
    ],
  ],
  build(b, site) {
    // --- Deck: one granite floor, solid at its edges.
    const plaza = clean(site.def('r15314907_0').poly);
    b.prism(plaza, 6, G, PAL.stone, { top: PAL.granite, occlude: false });
    const apron: P2[] = [
      [-320, -838.6],
      [-329, -843],
      [-329.4, -846.6],
      [-322.2, -858.6],
      [-318, -853],
      [-306, -847.5],
    ];
    b.prism(apron, 7, G - 0.002, PAL.brick, { top: PAL.granite, occlude: false });
    const south: P2[] = [
      [-262, -774],
      // laps over the plaza's outline, which stops 4 m short of the south wing
      [-254.6, -774],
      [-254.6, -784.2],
      [-250, -785],
      [-211.4, -790],
      // flush with College Link (w1316185803) and Create Way ramp (w440207146) NW kerbs so the UTown bus stop opens straight onto the road
      [-209.2, -779.5],
      [-221.7, -770.2],
      [-233.5, -764.6],
      [-240.5, -759.7],
      [-246, -760.5],
      [-262, -760],
    ];
    b.prism(south, SOFFIT, G - 0.004, PAL.stone, { top: PAL.granite, occlude: false });
    underpass(b);
    // rail where the apron looks over the service lane
    b.railing(
      [
        [-329.2, -843.2],
        [-329.3, -845.2],
      ],
      G,
      1.1,
      PAL.steel,
      PAL.railGlass,
    );

    highCanopy(b);
    // --- Covered walk from the green's east side down to the plaza (w228622149); it ends where the canopy takes over.
    const way = resample(EAST_WALK, 5);
    shelter(
      b,
      way,
      way.map((p) => site.ground(p[0], p[1])),
    );
    // --- Low sheltered way from the College Link stop along the front of the south wing (w311360827).
    const walk = resample(
      [
        [-258.6, -769.4],
        [-254.9, -785.6],
        [-213.2, -792.6],
      ],
      4.5,
    );
    b.prism(band(walk, -1.7, 1.7), G + 3.3, G + 3.5, GLASS, { bottom: GLASS, collide: false });
    for (const s of [-1.75, 1.75])
      b.prism(band(walk, s - 0.1, s + 0.1), G + 3.2, G + 3.6, WHITE, { bottom: WHITE, collide: false, reach: 'far' });
    walk.forEach((p, i) => i % 2 || b.column(p[0], p[1], 0.11, G, G + 3.3, WHITE));
    // --- Link roof beside the road, white on slim columns.
    const link = clean(site.def('w1151101087').poly);
    b.prism(link, G + 3.4, G + 3.75, WHITE, { bottom: PAL.whiteShade, top: surf('membrane', '#b9bcb8') });
    for (const p of resample(
      [
        [-233, -764.6],
        [-212.6, -778.4],
        [-212.8, -788.4],
      ],
      5,
    ))
      b.column(p[0], p[1], 0.14, G - 0.3, G + 3.4, WHITE);
    // --- Two low sloping canopies by the tower's south corner (create-01).
    for (const [a, c, y] of [
      [[-291, -766.6], [-268, -764.4], 18.4],
      [[-274, -771.5], [-257.6, -774], 17.4],
    ] as [P2, P2, number][]) {
      const f = frame(a, c);
      b.prism(cell(f, 0, f.L, -1.8, 1.8), y, y + 0.22, STEEL, { bottom: PAL.whiteShade, collide: false });
      for (let u = 1; u < f.L; u += 5.2) for (const o of [-1.5, 1.5]) b.column(...f.at(u, o), 0.1, 8, y, WHITE);
    }
    furniture(b, plaza);
  },
});

/** Walls, round columns and roof of the Create Way underpass; the junction above lies on the roof. */
function underpass(b: Builder) {
  const roofed = resample([...UNDER.slice(3, 7), [-219.5, -767.5] as P2], 6),
    WALL = surf('render', '#c4c1b9');
  // wide enough to cover the banks behind the walls, but clear of the ramp that falls away on the north-east
  for (const [path, half] of [
    [UNDER.slice(3, 6), CLEAR + 3.8],
    [roofed.slice(-4), CLEAR + 0.4],
  ] as const)
    b.prism(clean(band(path, -half, half)), SOFFIT, G - 0.16, WALL, { top: PAL.granite, bottom: PAL.whiteShade, occlude: false });
  for (const s of [-1, 1]) {
    b.prism(clean(band(roofed, s * CLEAR, s * (CLEAR + 0.4))), 6.5, SOFFIT, WALL, { occlude: false });
    shift(roofed, s * (CLEAR - 0.55)).forEach((p, i) => i % 2 || b.column(p[0], p[1], 0.4, 7, SOFFIT, WALL, 'far'));
  }
  // the plaza's own edge wall south of the portal
  b.prism(
    clean(
      band(
        [
          [-211.4, -790],
          [-210.6, -779],
          [-213.5, -775.5],
        ],
        -0.2,
        0.2,
      ),
    ),
    6,
    SOFFIT,
    PAL.stone,
    { occlude: false },
  );
}

function highCanopy(b: Builder) {
  const u: P2 = [0.9, -0.436],
    v: P2 = [0.436, 0.9];
  b.prism(offset(CANOPY, -0.4), HIGH, HIGH + 0.08, GLASS, { bottom: GLASS, collide: false });
  b.sweep(
    CANOPY,
    [
      [-0.35, HIGH - 0.5],
      [0.2, HIGH - 0.4],
      [0.3, HIGH + 0.2],
      [0, HIGH + 0.5],
      [-0.45, HIGH + 0.5],
    ],
    WHITE,
  );
  // steel ribs both ways, clipped to the outline by sampling
  for (const [d, e, step, w] of [
    [u, v, 3, 0.2],
    [v, u, 5.4, 0.34],
  ] as const)
    for (let k = -14; k <= 14; k++) {
      let start: P2 | null = null;
      for (let s = -46; s <= 46; s += 0.5) {
        const p: P2 = [-279 + d[0] * s + e[0] * k * step, -817 + d[1] * s + e[1] * k * step],
          is = inside(CANOPY, p[0], p[1]);
        if (is && !start) start = p;
        if (!is && start) {
          if (dist2(start, p) > 1.5)
            strut(b, [start[0], HIGH - w / 2, start[1]], [p[0], HIGH - w / 2, p[1]], w, STEEL, w > 0.3 ? 'far' : 'mid');
          start = null;
        }
      }
    }
  for (const [x, z] of [
    [-258, -796.6],
    [-259, -809.6],
    [-268.6, -797],
    [-274.6, -817.6],
    [-281.6, -831.6],
    [-292.6, -838.6],
    [-299.6, -833.8],
  ])
    b.box([x, G - 0.4, z], [0.5, HIGH - G + 0.2, 0.5], WHITE, { yaw: 0.45, reach: 'always', collide: true });
}

function furniture(b: Builder, plaza: P2[]) {
  // shallow pools with jets between long granite benches
  for (const [a, c, w] of [
    [[-255, -788.4], [-265.6, -806.4], 1.6],
    [[-274.6, -818.4], [-281.4, -829.2], 1.7],
    [[-297.6, -850], [-303.8, -847], 1.4],
  ] as [P2, P2, number][]) {
    const f = frame(a, c),
      ring = cell(f, 0, f.L, -w / 2, w / 2);
    b.prism(offset(clean(ring), 0.45), G, G + 0.45, BENCH, { holes: [clean(ring)], occlude: false });
    b.prism(ring, G, G + 0.3, surf('water', '#6d8f90'), { sides: false, collide: false, occlude: false });
    for (let u = 1; u < f.L - 0.5; u += 1.7)
      b.box([f.at(u, 0)[0], G + 0.3, f.at(u, 0)[1]], [0.07, 0.55, 0.07], surf('water', '#e6eef0'), { reach: 'near' });
  }
  for (const [x, z, yaw, len] of [
    [-263.4, -788, 1.05, 6],
    [-246.6, -776.4, -0.16, 7],
    [-228, -779.4, -0.16, 7],
    [-313, -845.8, 0.5, 5],
  ])
    b.box([x, G, z], [len, 0.46, 0.8], BENCH, { yaw, collide: true });
  const bed = (ring: P2[], trees: [number, number, number][]) => {
    b.prism(ring, G, G + 0.5, BENCH, { top: PAL.hedge, occlude: false });
    b.planting(offset(clean(ring), -0.3), { y: G + 0.45, size: 0.9, density: 1.6 });
    for (const [x, z, r] of trees) b.tree({ x, z, y: G + 0.4, radius: r, species: 'ornamental' });
  };
  bed(
    [
      [-250, -778.2],
      [-238, -776.4],
      [-238.4, -773.4],
      [-250.4, -775],
    ],
    [
      [-247, -775.8, 2.8],
      [-241.4, -775, 3],
    ],
  );
  bed(
    [
      [-232, -775.4],
      [-222, -773.8],
      [-222.4, -771.2],
      [-232.4, -772.6],
    ],
    [
      [-229, -773.2, 2.6],
      [-224.6, -772.6, 2.8],
    ],
  );
  bed(
    [
      [-306.4, -853.6],
      [-302, -850.4],
      [-300.6, -853],
      [-303.6, -855.4],
    ],
    [[-303.2, -853, 3]],
  );
  for (const [x, z] of [
    [-270.4, -806.2],
    [-287.4, -835.8],
    [-317, -848.6],
  ])
    if (inside(plaza, x, z)) {
      b.prism(
        offset(
          [
            [x - 1, z - 1],
            [x + 1, z - 1],
            [x + 1, z + 1],
            [x - 1, z + 1],
          ],
          0,
        ),
        G,
        G + 0.45,
        BENCH,
        { top: PAL.hedge },
      );
      b.tree({ x, z, y: G + 0.4, radius: 2.6, species: 'ornamental' });
    }
  // lamps with a pair of banners
  for (const [x, z, yaw] of [
    [-252, -770.6, 0.2],
    [-236, -782.6, 0.2],
    [-264.6, -793.4, 1.1],
    [-289.8, -828.6, 0.7],
    [-309.8, -842.2, 0.7],
    [-321.2, -848, 0.5],
  ]) {
    b.column(x, z, 0.09, G, G + 5.2, PAL.steel, 'mid');
    b.column(x, z, 0.2, G + 5.2, G + 5.7, surf('sign', '#fbf8ea'), 'mid');
    for (const k of [-0.52, 0.52])
      b.box([x + Math.cos(yaw) * k, G + 3, z + Math.sin(yaw) * k], [0.8, 1.5, 0.03], surf('sign', '#a8232c'), {
        yaw,
        reach: 'mid',
      });
  }
  const totem: [P2, P2] = [
    [-268.2, -789.2],
    [-267.4, -788.2],
  ];
  b.prism(cell(frame(...totem), 0, 1.28, -0.12, 0.12), G, G + 2.3, PAL.white);
  sign(b, totem, 'U-TOWN', { y: G + 1.9, height: 0.14, surface: PAL.nusBlue, out: 0.13, reach: 'near' });
}
