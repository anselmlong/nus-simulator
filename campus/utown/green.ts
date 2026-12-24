import { defineBuilding, resample, ringDist, spline, surf, type P2 } from '../../bake/builder.ts';
import { band, LV, PAL, shift, solidFlight } from './kit.ts';

/**
 * Town Green and the ground round it. Curves were read off src-01 with its resected camera: (-397.2, 17.1, -987.3),
 * 33.5 deg west of south, 4.1 deg down, 44.9 deg tall, which puts the surveyed lawn kerb within 1.5 m.
 */
const Y = LV.walk;
const LAWN: P2[] = [
  [-377.5, -970.5],
  [-391.3, -970.1],
  [-402.5, -969.8],
  [-409.5, -967.2],
  [-415, -962.6],
  [-418.9, -956],
  [-421.2, -949.5],
  [-421.8, -942.1],
  [-419.2, -934.8],
  [-410.5, -925.9],
  [-398.6, -918.9],
  [-390.6, -913.2],
  [-381.1, -904.6],
  [-369.5, -894.3],
  [-359.7, -884.6],
  [-346.1, -872.7],
];
const KERB = spline(LAWN, 4),
  STRIP: P2[] = [
    [-402, -975.2],
    [-405.8, -973.4],
    [-410.1, -970.8],
    [-413.5, -968.1],
    [-416.2, -965.3],
    [-418.1, -962.6],
    [-420.4, -957.9],
    [-422.5, -951.8],
    [-423.4, -946.4],
  ];
const SEAT1 = spline(
    [
      [-406.5, -978.8],
      [-410.2, -977.4],
      [-415.9, -973.6],
      [-419.1, -970.7],
      [-422.8, -966.8],
      [-425.8, -962.5],
      [-429.6, -955.3],
      [-432.7, -947],
      [-435.4, -940.6],
    ],
    4,
  ),
  SEAT2 = spline(
    [
      [-406.5, -981],
      [-411.2, -979.6],
      [-416.8, -976.6],
      [-420.6, -973.9],
      [-424.8, -969.8],
      [-428.6, -964.4],
      [-432, -957.9],
      [-435.2, -950.8],
      [-438.2, -943.6],
    ],
    4,
  );
/** Brick flight from Town Plaza down to the green (OSM w228622150). */
const STEP_TOP: P2 = [-324.7, -853.9],
  STEP_FOOT: P2 = [-342.9, -865.3];
/** College Avenue West beside the centre: the 23 m survey grid smears the basement into it. */
const ROAD: [number, number, number][] = [
  [-519, -938.6, 5.9],
  [-511.2, -910.9, 5.8],
  [-505.7, -895.8, 5.8],
  [-496.4, -877.6, 5.8],
  [-485.2, -863.4, 5.8],
  [-467, -851.5, 6],
  [-449.1, -840.9, 6.4],
  [-430, -827.5, 7.2],
  [-412.9, -815.9, 8.4],
  [-398.4, -807.3, 9.6],
];
function roadY(x: number, z: number): number {
  let best = Infinity,
    y = 0;
  for (let i = 0; i < ROAD.length - 1; i++) {
    const [ax, az, ay] = ROAD[i],
      [bx, bz, by] = ROAD[i + 1],
      t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2))),
      d = Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az));
    if (d < best) {
      best = d;
      y = ay + (by - ay) * t;
    }
  }
  return y;
}
const ROAD_LINE = ROAD.map(([x, z]): P2 => [x, z]);

const PROMENADE: P2[] = [
  [-394, -971.5],
  [-403, -970.4],
  [-409, -967.8],
  [-413.3, -965],
  ...STRIP.slice(5),
  [-422.6, -942],
  ...KERB.slice(KERB.findIndex((p) => p[1] > -936)).map((p): P2 => [p[0] - 0.3, p[1] + 0.3]),
  [-342.5, -868],
  [-338, -861],
  [-344, -855],
  [-352, -861],
  [-384, -884],
  [-414, -907],
  [-440, -925],
  ...SEAT1.slice().reverse(),
  [-403.5, -983.4],
  [-395.6, -983.4],
];

export default defineBuilding({
  id: 'utown-green',
  replaces: [],
  replacesRoads: ['w228622150', 'w438739762', 'w228622393'],
  sources: [
    'dossiers/utown-core/src-01.jpg, src-02.jpg: lawn kerb, mown strip, promenade, two seat kerbs, wayfinding pillar, young trees',
    'dossiers/utown-core/create-02.jpg: brick steps to the plaza, tree row, SRC-side promenade step',
    'OSM lawn w125775139, steps w228622150',
  ],
  guesses: [
    'ground levels: the survey grid is 23 m wide here, so the flat of the green, the plaza at 14.4 m and College Avenue West at 6 m come from storey heights and stair counts',
    'length of the bench arms and pillar text',
    'width of the brick steps',
  ],
  grades: [
    {
      ring: [
        [-404, -985],
        [-404, -1001],
        [-345, -1001],
        [-341, -985],
        [-339, -962],
        [-341, -932],
        [-345, -900],
        [-347, -880],
        [-345, -866],
        [-352, -858],
        [-384, -884],
        [-436, -930],
        [-430, -958],
      ],
      y: Y,
      falloff: 18,
    },
    // the bank west of the seat kerbs
    {
      ring: [...SEAT2, [-445.5, -958], [-446, -976], [-437, -986], [-424, -987], [-407, -985]],
      y: (x, z) => Y + 1.1 + Math.min(3, Math.max(0, ringDist(SEAT2, x, z) - 0.4) * 0.28),
      falloff: 7,
    },
    { ring: [...SEAT1, ...SEAT2.slice().reverse()], y: Y + 0.6, falloff: 0.5 },
    { ring: [...shift(SEAT1, 0), [-428, -935], [-421, -944], [-414, -963], [-403, -971]], y: Y, falloff: 0.5 },
    // the foot of the café steps, clear of the bank
    {
      ring: [
        [-395, -987],
        [-404.6, -986.5],
        [-406.8, -978.6],
        [-404, -974],
        [-394, -974],
      ],
      y: Y,
      falloff: 0.5,
    },
    // inside the Stephen Riady Centre
    {
      ring: [
        [-438, -930],
        [-447, -976],
        [-505, -968],
        [-516, -957],
        [-511, -934],
        [-486, -930],
        [-468, -900],
        [-484, -884],
        [-462, -866],
        [-440, -848],
        [-406, -830],
        [-388, -846],
        [-398, -822],
        [-379, -810],
        [-347, -857],
        [-384, -886],
        [-414, -909],
      ],
      y: LV.srcL1 - 0.25,
      falloff: 4,
    },
    // world shrubs cannot be cleared, so the ground under the paved floors drops far enough to bury them
    {
      ring: [
        [-447, -934],
        [-452, -969],
        [-503, -964],
        [-511, -955],
        [-507, -938],
        [-484, -926],
        [-463, -899],
        [-478, -884],
        [-460, -872],
        [-440, -856],
        [-412, -838],
        [-394, -852],
        [-384, -838],
        [-380, -818],
        [-353, -856],
        [-386, -880],
        [-414, -902],
      ],
      y: 7.6,
      falloff: 2.5,
    },
    // the data's pool outlines are drawn on the ground; keep that ground under the pool block's floor
    {
      ring: [
        [-455, -976],
        [-455, -936],
        [-435.2, -936],
        [-435.6, -945],
        [-439.4, -956],
        [-440.4, -975],
      ],
      y: 7.9,
      falloff: 1.2,
    },
    { ring: band(ROAD_LINE, -6, 6), y: roadY, falloff: 9 },
  ],
  paving: [PROMENADE],
  clearTrees: [
    [
      [-403, -984],
      [-341, -978],
      [-343, -920],
      [-346, -872],
      [-334, -860],
      [-350, -852],
      [-440, -920],
      [-441, -958],
      [-425, -984],
    ],
  ],
  build(b) {
    // src-01 shows plain tan paving, where the ground's own paving is grey slabs
    b.prism(PROMENADE, Y - 0.5, Y + 0.06, PAL.kerb, { top: surf('concrete', '#b39880'), occlude: false });
    // --- Lawn kerb, flush with the grass on the inside; the SRC side has a second, higher lip with drain slots.
    b.prism(band(KERB, -0.2, 0.25), Y - 0.5, Y + 0.1, PAL.kerb, { occlude: false });
    const south = KERB.slice(KERB.findIndex((p) => p[1] > -930));
    b.prism(band(south, -1.6, -1.1), Y - 0.4, Y + 0.28, PAL.kerb, { reach: 'far', occlude: false });
    for (const p of resample(shift(south, -1.08), 2.4).slice(1, -1))
      b.box([p[0], Y + 0.05, p[1]], [1.1, 0.14, 0.14], PAL.darkMetal, { yaw: 0.72, reach: 'near' });
    // --- Two seat kerbs stepping up the west bank.
    b.prism(band(SEAT1, -0.35, 0.3), Y - 0.5, Y + 0.6, PAL.kerb, { reach: 'always' });
    b.prism(band(SEAT2, -0.3, 0.3), Y - 0.3, Y + 1.12, PAL.kerb, { reach: 'always' });
    const red = surf('metal', '#6e2b25');
    for (const [i, path, h] of [
      [9, SEAT1, 0.6],
      [21, SEAT1, 0.6],
      [28, SEAT1, 0.6],
      [12, SEAT2, 1.12],
    ] as const) {
      const p = path[i],
        q = path[i + 1],
        yaw = Math.atan2(q[1] - p[1], q[0] - p[0]);
      for (const k of [-0.42, 0.42])
        b.box([p[0] + Math.cos(yaw) * k, Y + h, p[1] + Math.sin(yaw) * k], [0.06, 0.45, 0.55], red, {
          yaw,
          reach: 'near',
        });
      b.box([p[0], Y + h + 0.42, p[1]], [0.9, 0.05, 0.55], red, { yaw, reach: 'near' });
    }

    // --- Wayfinding pillar, slim, white with an orange cap.
    b.box([-422, Y - 0.2, -946.4], [0.62, 2.25, 0.2], PAL.white, { yaw: 0.9, collide: true, reach: 'mid' });
    b.box([-422, Y + 2.05, -946.4], [0.62, 0.16, 0.21], PAL.nusOrange, { yaw: 0.9, reach: 'mid' });
    b.box([-422, Y + 0.7, -946.4], [0.5, 1.1, 0.23], surf('sign', '#dfe3e4'), { yaw: 0.9, reach: 'near' });

    // --- Young trees on the south-west corner of the lawn, a row at the foot of the plaza steps, shrubs on the bank.
    for (const [x, z, r] of [
      [-411.5, -934.2, 2.5],
      [-411, -938.2, 2.3],
      [-414.7, -935.6, 3],
      [-413.6, -941.6, 2.8],
      [-415.6, -945, 3],
      [-416.2, -948.6, 2.6],
      [-418.1, -940.6, 3.1],
      [-418.8, -946.1, 2.4],
    ] as const)
      b.tree({ x, z, radius: r, species: 'ornamental' });
    for (let i = 0; i < 6; i++)
      b.tree({ x: -349 + i * 3.6, z: -870.2 - (i % 2) * 1.2 - i * 0.7, radius: 2.4, species: 'ornamental' });
    for (const [x, z, r] of [
      [-436.5, -955.5, 3.6],
      [-435.4, -962, 4],
      [-438.9, -961.5, 3.4],
      [-431.4, -970.8, 4],
      [-436, -968.5, 3.6],
    ] as const)
      b.tree({ x, z, radius: r, species: 'broadleaf' });
    b.planting(
      [
        [-441.5, -958],
        [-438, -949.5],
        [-437.2, -950.6],
        [-436.4, -957],
        [-431, -967.5],
        [-425, -974],
        [-430, -979],
        [-442, -971],
      ],
      { size: 1.6, density: 0.9 },
    );
    b.planting(
      [
        [-435.4, -941.6],
        [-437.8, -943.2],
        [-436.2, -947.6],
        [-433.6, -946.2],
      ],
      { size: 1.1, density: 1.6 },
    );

    // --- Brick flight up to Town Plaza, in three runs with landings, between planted cheeks.
    const t: P2 = [(STEP_TOP[0] - STEP_FOOT[0]) / 21.5, (STEP_TOP[1] - STEP_FOOT[1]) / 21.5],
      n: P2 = [-t[1], t[0]],
      at = (u: number, w: number): P2 => [STEP_FOOT[0] + t[0] * u + n[0] * w, STEP_FOOT[1] + t[1] * u + n[1] * w],
      W = 7,
      rise = (LV.plaza - Y) / 3,
      run = 5.6;
    for (let k = 0; k < 3; k++) {
      const u0 = k * (run + 2.2),
        y0 = Y + k * rise;
      solidFlight(b, at(u0, 0), at(u0 + run, 0), W, y0, y0 + rise, Y - 1.2, PAL.brick, PAL.kerb);
      if (k < 2) {
        const land = [
          at(u0 + run - 0.05, -W / 2 - 0.38),
          at(u0 + run + 2.25, -W / 2 - 0.38),
          at(u0 + run + 2.25, W / 2 + 0.38),
          at(u0 + run - 0.05, W / 2 + 0.38),
        ];
        b.prism(land, Y - 1.2, y0 + rise, PAL.brick, { occlude: false, reach: 'mid' });
      }
    }
    // --- Steps along the pool front, from the café up to the ERC drop-off (OSM w228622393).
    solidFlight(b, [-435.4, -946.4], [-443.6, -977.4], 2.4, Y, Y + 3.6, Y - 1.2, PAL.graniteDark, PAL.kerb);
    // --- Tunnelled path w438739762 is the café terrace edge: nothing to draw. Bank planting east of the steps.
    b.planting([at(1, -4.2), at(19, -4.2), at(19, -8), at(6, -9), at(1, -7)], { size: 1, density: 1 });
  },
});
