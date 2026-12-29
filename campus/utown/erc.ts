import {
  clamp,
  clean,
  defineBuilding,
  fillet,
  offset,
  resample,
  spline,
  surf,
  type Builder,
  type P2,
  type Surface,
} from '../../bake/builder.ts';
import { colonnade, oval, shift, solidFlight } from './kit.ts';

/**
 * Education Resource Centre with the Ngee Ann Kongsi Auditorium.
 *
 * Heights are measured off ref_05: its camera resects to (-408, -932), 20 deg east of north, pitched up 15.7 deg,
 * focal 885 px, from the footprints of ERC, Tembusu Tower, Acacia Tower and w732229048. Elevations below are metres
 * above the café terrace, whose edge sits on the photo's horizon.
 */
const LAWN = 9,
  T = 10.7,
  DECK = T + 4.6;
const WHITE = surf('render', '#eceae5'),
  SOFFIT = surf('render', '#b9b6b0'),
  GREY = surf('concrete', '#7b7a7a'),
  ZINC = surf('metal', '#6d7072');
const STONE = surf('concrete', '#857c6e'),
  PAVE = surf('paver', '#a7a196'),
  POST = surf('render', '#dddbd6'),
  DARK = surf('glass', '#1d2122');
const RIBBON = surf('glass', '#5d7684'),
  BRONZE = surf('glass', '#443d38'),
  CLEAR = surf('glass', '#71807c');
const FRAME = surf('metal', '#b5b7b5'),
  IRON = surf('metal', '#3a3d3f');

/** The drop-off circle (OSM w124836365, w647112564). */
const ARRIVAL: P2[] = [
  [-446, -1000],
  [-443, -1013],
  [-435, -1020],
  [-427, -1022],
  [-419, -1020],
  [-414.5, -1015],
  [-415, -1007],
  [-423, -1001],
  [-434, -996.5],
];

// OSM w124549217, with the notch beside the auditorium redrawn to the sweeping nose in ref_05, and the west end to its
// unbroken eaves line (px 90-240).
const WING = fillet(
  clean([
    [-368, -1012],
    [-373.4, -1004],
    [-378.6, -996.5],
    [-383.4, -988.4],
    [-408.71, -993.16],
    [-416, -996.5],
    [-422.5, -1006],
    [-426.8, -1024],
    [-424.44, -1056.83],
    [-414.75, -1068.73],
    [-415.75, -1081.5],
    [-394.7, -1105.6],
    [-386.04, -1102.45],
    [-383.21, -1094.8],
    [-369.05, -1086.88],
    [-367.81, -1083.52],
    [-376.57, -1061.46],
    [-367.44, -1058.17],
    [-363.57, -1054.19],
    [-349.23, -1020.82],
    [-351.11, -1017.49],
  ]),
  3.6,
  8,
);
// OSM w124550688; the big corner radii are read off the glass in ref_05.
const HALL = fillet(
  clean([
    [-373.4, -1008],
    [-372.4, -980.2],
    [-346.7, -983.2],
    [-352.6, -1007.4],
    [-355.4, -1009.9],
  ]),
  5.5,
  8,
);
// The hall's roof overhangs ~2 m on the lawn side and flares out over the wing (ref_05, px 580-830).
const HALL_ROOF = fillet(
  clean([
    [-375.2, -977.6],
    [-344.8, -981.2],
    [-350.4, -1011],
    [-361, -1017],
    [-379, -1018],
    [-392, -1009],
    [-391, -998.5],
    [-381.6, -989],
  ]),
  5,
  8,
);
const CANOPY = fillet(
  clean([
    [-385, -984.8],
    [-381, -978.2],
    [-371.5, -975.6],
    [-357, -975.8],
    [-345.4, -978.8],
    [-342.6, -984.4],
    [-346.4, -988.6],
    [-371, -987],
    [-378, -989],
  ]),
  2.8,
  10,
);
const COURTS = (
  [
    [
      [-404.8, -1042.4],
      [-392, -1047],
      [-389.5, -1051.7],
      [-392.2, -1065],
      [-396, -1067.3],
      [-409, -1065.8],
      [-412, -1058],
      [-410, -1049.4],
    ],
    [
      [-393.5, -1006],
      [-387, -1005.6],
      [-379.6, -1009.3],
      [-376.8, -1014],
      [-379, -1030],
      [-380.6, -1038.1],
      [-384.8, -1042.2],
      [-387.4, -1042.6],
      [-397, -1040.4],
      [-401.8, -1038.8],
      [-404.9, -1033.8],
      [-404.6, -1028],
      [-402.6, -1020],
    ],
  ] as P2[][]
).map((c) => fillet(clean(c), 2.5));
/** Covered ring round both courts at café level, open to the terrace through the passage beside the café (first and last points). */
const UNDER: P2[] = [
  [-386, -1003],
  [-404, -1003],
  [-414, -1009],
  [-416.5, -1020],
  [-414.5, -1036],
  [-415, -1048],
  [-415.5, -1057],
  [-410.5, -1068],
  [-396, -1071.5],
  [-387, -1068],
  [-384.5, -1053],
  [-378, -1046],
  [-373.5, -1038],
  [-371.5, -1022],
  [-372.5, -1012],
  [-377.5, -1006],
  [-377.5, -1003],
];
const STAIR_HOLE: P2[] = [
  [-411.7, -1012],
  [-408.3, -1012],
  [-408.3, -1021.5],
  [-411.7, -1021.5],
];
const TILE = surf('paver', '#8d6552'),
  COPING = surf('paver', '#ab8270'),
  RED = surf('render', '#9c3f2a'),
  STOOL = surf('concrete', '#6c6c68'),
  FERN = surf('hedge', '#4a4030');
/** Lawn edge of the terrace, west to east. */
const EDGE = spline(
  [
    [-404.5, -985.6],
    [-394, -984.4],
    [-384, -978],
    [-372, -974.9],
    [-357, -975],
    [-344.8, -978],
    [-341, -984],
  ],
  4,
);
const TERRACE = clean([...EDGE, [-345, -1004], [-404.5, -1004]]);

export default defineBuilding({
  id: 'utown-erc',
  replaces: ['w124549217', 'w124550688'],
  replacesRoads: ['w438739759', 'w439519693'],
  sources: [
    'references/utown-erc-green/ref_05.jpg: south front, heights, glazing, canopy, steps, sign, planting',
    'dossiers/utown-core/erc-01..03.jpg: courtyard floor, bench ring and its tail, fern beds, stools, ledges, white bands, dark undercroft wall, red stair',
    'references/utown-colleges/ref_01.jpg: north-west side, open deck on round columns, ribbon glazing, eaves',
    'OSM w124549217, w124550688 footprints; courtyard grass polygons; w1230514316 linkway',
  ],
  guesses: [
    'north and east elevations repeat the south-west front',
    'roof build-up behind the eaves',
    'upper floors are dark cores',
    'the courtyard floor is level with the café terrace and is reached by a passage beside the café',
    'which courtyard the photos show, and where the ring, beds and red stair sit in it',
  ],
  grades: [
    {
      ring: [
        [-430, -1030],
        [-404, -1002],
        [-374, -1004],
        [-346, -1004],
        [-346, -1020],
        [-364, -1058],
        [-368, -1088],
        [-394, -1108],
        [-420, -1082],
      ],
      y: DECK - 0.1,
      falloff: 9,
    },
    {
      ring: [
        [-344, -990],
        [-340, -980],
        [-331, -979],
        [-326, -991],
      ],
      y: T,
      falloff: 8,
    },
    // the data's shrubs stand on the ground: keep them under the deck
    { ring: offset(WING, -4), y: DECK - 1.2, falloff: 2 },
    { ring: offset(clean(UNDER), 2.2), y: T - 0.4, falloff: 0.8 },
    // the drop-off circle, level with the lobby (KartaView 1872627817)
    {
      ring: ARRIVAL,
      y: (x) => 10 + 0.6 * clamp((x + 443) / 20, 0, 1),
      falloff: 1.5,
    },
  ],
  clearTrees: [
    [
      [-428, -1004],
      [-404, -984],
      [-392, -960],
      [-340, -960],
      [-338, -1010],
      [-380, -1110],
      [-425, -1090],
    ],
  ],
  build(b) {
    // --- Terrace: stone tiers down to the lawn, a flight of steps by the café door, planted bank to the west.
    b.prism(TERRACE, LAWN - 1, T, STONE, { top: PAVE, occlude: false });
    for (let i = 1; i <= 2; i++)
      b.prism([...offsetPath(EDGE.slice(4), i * 0.85), [-341, -984], [-394, -984]], LAWN - 1, T - i * 0.57, STONE, {
        occlude: false,
      });
    b.stairs([-399.3, -982.6], [-398.9, -985.4], 6, LAWN, T, STONE);
    b.prism(
      [
        [-404.5, -985.6],
        [-404.5, -986.1],
        [-432, -987],
        [-432, -986.4],
      ],
      LAWN - 1.5,
      T - 0.5,
      STONE,
      { occlude: false },
    );
    b.planting(
      [
        [-431, -987],
        [-404.5, -986.4],
        [-404.5, -995],
        [-416, -999],
        [-431, -998],
      ],
      { size: 2.1, density: 0.75 },
    );
    b.planting(
      [
        [-404, -987.6],
        [-404, -986.2],
        [-431, -987],
        [-431, -988.5],
      ],
      { size: 1.6, density: 1.6 },
    );
    for (const [x, z, r] of [
      [-418, -992, 5.4],
      [-426, -990, 5.6],
      [-422, -999, 6],
      [-431, -997, 6.6],
    ] as const)
      b.tree({ x, z, radius: r, species: 'broadleaf' });

    // --- Ground floor: cafés behind dark shopfronts, tucked under the deck.
    b.prism(
      [
        [-411, -1003],
        [-411, -996],
        [-386, -992],
        [-386, -1003],
      ],
      T,
      T + 3.3,
      DARK,
      { collide: false, reach: 'near' },
    );
    b.glazing(
      resample(
        [
          [-411, -996],
          [-407, -991.8 - 0.9],
          [-386, -991],
          [-386, -1003],
        ],
        1.7,
      ),
      {
        y0: T,
        y1: T + 3.3,
        bay: 1.7,
        glass: DARK,
        mullion: { width: 0.08, depth: 0.1, surface: IRON },
        transoms: [T + 2.45],
      },
    );
    b.prism(
      [
        [-377.5, -998],
        [-371, -998],
        [-371, -1006],
        [-377.5, -1006],
      ],
      T,
      DECK,
      DARK,
      { collide: false },
    );
    b.box([-399.2, T, -991.7], [2.6, 2.5, 0.5], surf('render', '#d9d6cf'), { yaw: 0.187, reach: 'near' });
    b.box([-399.2, T, -991.4], [2, 2.2, 0.15], DARK, { yaw: 0.187, reach: 'near' });
    b.text('STARBUCKS', {
      at: [-396.6, T + 2.55, -990.55],
      along: [1, 0.187],
      height: 0.34,
      surface: surf('sign', '#f4f4f0'),
      reach: 'near',
      spacing: 1.15,
    });

    // --- Deck parapet band carrying the name.
    b.sweep(
      WING,
      [
        [-0.25, T + 3.25],
        [0, T + 3.4],
        [0, T + 6.05],
        [-0.12, T + 6.15],
        [-0.35, T + 6.15],
      ],
      GREY,
    );
    b.prism(offset(WING, -0.3), T + 3.3, DECK, SOFFIT, {
      top: PAVE,
      bottom: SOFFIT,
      sides: false,
      holes: [...COURTS, STAIR_HOLE],
    });
    b.barrier(WING, DECK, T + 6.1, true);
    b.railing(offset(WING, -0.4), T + 6.1, 0.35, IRON, null, true);
    b.text('EDUCATION RESOURCE CENTRE', {
      at: [-409, T + 4.55, -993.05],
      along: [23.3, 4.4],
      height: 0.58,
      spacing: 1.08,
      surface: surf('sign', '#33353a'),
      font: 'optimer_regular',
    });

    // --- Open deck: round columns, dark core, the orange stair.
    for (const p of resample(offset(WING, -2.6), 8.2, true)) b.column(p[0], p[1], 0.38, DECK, T + 9.8, POST, 'far');
    const core = resample(offset(WING, -4), 2.4, true),
      open = [
        [-422.5, -1026],
        [-396, -994],
        [-358, -1032],
        [-402, -1092],
      ];
    core.forEach((p, i) => {
      const q = core[(i + 1) % core.length];
      if (open.some((o) => Math.hypot(p[0] - o[0], p[1] - o[1]) < 8)) return;
      b.glazing([p, q], {
        y0: DECK,
        y1: T + 9.8,
        bay: 2.4,
        glass: DARK,
        mullion: { width: 0.06, depth: 0.08, surface: IRON },
      });
    });
    b.stairs([-396, -1000.4], [-389, -997.6], 2.2, DECK, T + 9.6, surf('render', '#b4532e'));

    // --- Upper floor: thin shadow lip, deep white band, ribbon of glass, white eaves curling up over it.
    b.prism(offset(WING, 0.55), T + 9.75, T + 10.1, WHITE, { bottom: SOFFIT, holes: COURTS });
    b.sweep(
      WING,
      [
        [0.1, T + 10.1],
        [0.1, T + 12.3],
        [-0.05, T + 12.45],
        [-0.6, T + 12.45],
      ],
      WHITE,
    );
    b.glazing(offset(WING, -0.45), {
      y0: T + 12.4,
      y1: T + 15,
      bay: 1.45,
      glass: RIBBON,
      mullion: { width: 0.07, depth: 0.09, surface: FRAME },
      closed: true,
    });
    b.sweep(
      WING,
      [
        [-0.5, T + 14.9],
        [1.1, T + 15.05],
        [1.75, T + 15.35],
        [2, T + 15.85],
        [1.85, T + 16.35],
        [1.2, T + 16.85],
        [0.2, T + 17.1],
        [-1.4, T + 17.2],
      ],
      [SOFFIT, SOFFIT, WHITE],
    );
    b.sweep(
      offset(WING, -1),
      [
        [0, T + 17],
        [0.25, T + 18.4],
        [0, T + 19.6],
        [-0.7, T + 19.9],
      ],
      ZINC,
    );
    b.prism(offset(WING, -1.7), T + 19.5, T + 19.8, surf('membrane', '#8d8f8c'), { holes: COURTS });
    b.sweep(
      fillet(
        clean([
          [-420, -1026],
          [-404, -1015],
          [-404, -1040],
          [-420, -1044],
        ]),
        6,
      ),
      [
        [0, T + 19.8],
        [0.6, T + 20.4],
        [0.6, T + 21],
        [0, T + 21.2],
      ],
      WHITE,
    );
    b.prism(
      fillet(
        clean([
          [-420, -1026],
          [-404, -1015],
          [-404, -1040],
          [-420, -1044],
        ]),
        6,
      ),
      T + 21,
      T + 21.2,
      surf('membrane', '#a9aaa6'),
      { sides: false },
    );
    courtyards(b);

    // --- Auditorium: a curved glass box lifted on drums over the café terrace.
    b.prism(HALL, T + 7.2, T + 7.9, GREY, { bottom: SOFFIT });
    b.glazing(offset(HALL, 0.12), {
      y0: T + 7.7,
      y1: T + 9.5,
      bay: 1.9,
      glass: CLEAR,
      mullion: { width: 0.06, depth: 0.08, surface: FRAME },
      transoms: [T + 9.45],
      closed: true,
    });
    b.glazing(offset(HALL, 0.1), {
      y0: T + 9.5,
      y1: T + 19.4,
      bay: 1.9,
      glass: BRONZE,
      mullion: { width: 0.09, depth: 0.22, surface: FRAME },
      transoms: [T + 13.9],
      closed: true,
    });
    b.prism(HALL, T + 9.5, T + 19.2, BRONZE, { sides: false, collide: false });
    b.glazing(offset(HALL, -3.2), {
      y0: T,
      y1: T + 7.2,
      bay: 2.6,
      glass: DARK,
      mullion: { width: 0.1, depth: 0.1, surface: IRON },
      transoms: [T + 3, T + 4.6],
      closed: true,
    });
    for (const [x, z] of [
      [-370.4, -983.2],
      [-362.5, -983.4],
      [-354.6, -984.4],
      [-350.4, -988.6],
      [-371.4, -992],
      [-353, -997],
    ])
      b.column(x, z, 0.62, T, T + 7.3, POST, 'far');
    b.prism(HALL_ROOF, T + 19.15, T + 19.35, SOFFIT, { bottom: SOFFIT });
    b.sweep(
      HALL_ROOF,
      [
        [-0.4, T + 19.2],
        [0.35, T + 19.4],
        [0.55, T + 19.75],
        [0.3, T + 20.15],
        [0, T + 20.2],
      ],
      WHITE,
    );
    b.sweep(
      HALL_ROOF,
      [
        [0, T + 20.2],
        [-0.15, T + 20.9],
        [-1.2, T + 21.2],
      ],
      surf('metal', '#8d8883'),
    );
    b.prism(offset(HALL_ROOF, -1), T + 21, T + 21.2, surf('membrane', '#9b9a96'));

    // --- Café canopy on slim posts.
    b.prism(CANOPY, T + 4.25, T + 4.5, WHITE, { bottom: SOFFIT, top: surf('membrane', '#c9c8c3') });
    b.sweep(
      CANOPY,
      [
        [-0.2, T + 4.2],
        [0.25, T + 4.35],
        [0.3, T + 4.8],
        [0, T + 4.95],
        [-0.4, T + 4.95],
      ],
      WHITE,
    );
    for (const p of resample(offset(CANOPY, -0.9), 6.2, true)) b.column(p[0], p[1], 0.11, T, T + 4.3, POST);
    for (let i = 0; i < 16; i++) {
      // café tables: white tops visible all along the terrace
      const x = -379 + i * 2.1,
        z = -979.4 - (i % 2) * 2.2 - (i > 12 ? (i - 12) * 0.8 : 0);
      b.box([x, T + 0.68, z], [0.8, 0.05, 0.8], WHITE, { reach: 'near' });
      b.box([x, T, z], [0.08, 0.7, 0.08], IRON, { reach: 'near' });
      for (const s of [-1, 1]) {
        b.box([x + s * 0.72, T + 0.42, z], [0.42, 0.05, 0.42], IRON, { reach: 'near' });
        b.box([x + s * 0.92, T + 0.45, z], [0.04, 0.42, 0.42], IRON, { reach: 'near' });
      }
    }
  },
});
/** Two courts at café level: terracotta paving, white galleries with ledges under them, fern beds and the bench ring. */
function courtyards(b: Builder) {
  b.prism(UNDER, T - 0.9, T, TILE, { occlude: false });
  b.glazing([...UNDER].reverse(), {
    y0: T,
    y1: T + 3.4,
    bay: 2.7,
    glass: surf('render', '#34322f'),
    mullion: { width: 0.35, depth: 0.05, surface: surf('render', '#77716a') },
  });
  for (const c of COURTS) {
    colonnade(b, offset(c, 1.2), 8, 0.36, T, T + 3.4, POST, 'mid', true);
    b.sweep(
      c,
      [
        [0.4, T + 5.8],
        [0, T + 5.8],
        [0, T + 4.5],
        [-1, T + 4.35],
        [-1, T + 4.15],
        [0, T + 4.1],
        [0, T + 3.8],
        [-2, T + 3.6],
        [-2, T + 3.35],
        [0.3, T + 3.3],
      ],
      [WHITE, WHITE, STONE, WHITE, SOFFIT, DARK, STONE, WHITE, SOFFIT],
    );
    b.barrier(c, DECK, T + 5.8, true);
    b.sweep(
      c,
      [
        [0.4, T + 11.5],
        [0, T + 11.5],
        [0, T + 9.7],
        [-0.5, T + 9.6],
        [-0.5, T + 9.4],
        [0.6, T + 9.3],
      ],
      WHITE,
    );
    b.barrier(c, T + 10, T + 11.5, true);
    const back = offset(c, 1.6).reverse();
    b.glazing([...back, back[0]], {
      y0: T + 10.1,
      y1: T + 15.2,
      bay: 0.9,
      glass: RIBBON,
      mullion: { width: 0.09, depth: 0.16, surface: FRAME },
    });
    b.sweep(
      c,
      [
        [0.3, T + 19.8],
        [-0.2, T + 19.7],
        [-1.1, T + 17.6],
        [-1.4, T + 16.6],
        [-1.2, T + 15.6],
        [1.8, T + 15.1],
      ],
      [WHITE, WHITE, WHITE, WHITE, SOFFIT],
    );
  }

  solidFlight(b, [-410, -1012.2], [-410, -1021.5], 2.4, T, DECK, T - 0.2, RED, RED);
  b.railing([STAIR_HOLE[3], STAIR_HOLE[0], STAIR_HOLE[1], STAIR_HOLE[2]], DECK, 1.1, IRON, CLEAR);

  // --- Bench ring round the big tree: a low outer wall, a sunken walk, a raised seat and the fern bed.
  const C: P2 = [-391.5, -1019];
  const ring = (r: number, w: number, y0: number, y1: number, s: Surface, top: Surface) =>
    b.prism(oval(C, r, r, 0, 40), T + y0, T + y1, s, {
      top,
      holes: [oval(C, r - w, r - w, 0, 40)],
      reach: 'mid',
      occlude: false,
    });
  ring(7, 0.45, -0.1, 1, TILE, COPING);
  ring(7.55, 0.55, 0.38, 0.5, COPING, COPING);
  ring(5, 0.3, -0.1, 0.95, TILE, COPING);
  ring(4.7, 2, -0.1, 0.55, TILE, COPING);
  bed(b, oval(C, 2.7, 2.7), 0.5);
  b.tree({ x: C[0] - 0.6, z: C[1], y: T + 0.4, radius: 9.5, species: 'broadleaf' });
  const tail = spline(
    [
      [-389.4, -1025.6],
      [-392.2, -1026.2],
      [-395, -1027.2],
      [-397.6, -1030.4],
      [-399.4, -1034.6],
      [-399.4, -1038],
    ],
    6,
  );
  for (let i = 0; i < tail.length - 1; i++)
    b.prism(
      [tail[i], tail[i + 1], ...shift([tail[i], tail[i + 1]], 0.45).reverse()],
      T - 0.1,
      T + 1 - (0.8 * i) / tail.length,
      TILE,
      {
        top: COPING,
        reach: 'mid',
        occlude: false,
      },
    );

  bed(b, oval([-389.5, -1035.6], 7.4, 3.6, -0.25), 0.14);
  b.tree({ x: -394.5, z: -1036.8, y: T, radius: 5, species: 'broadleaf' });
  bed(b, oval([-400.5, -1057], 6.2, 4.4, 0.35), 0.14);
  b.tree({ x: -400, z: -1056, y: T, radius: 10, species: 'broadleaf' });
  for (const [x, z] of [
    [-394.6, -1029],
    [-393.6, -1028.4],
    [-395.4, -1030.6],
    [-396.6, -1032.4],
    [-396, -1033.6],
    [-394.8, -1031.8],
    [-397.4, -1034.8],
    [-396.8, -1036.2],
    [-391.4, -1028.2],
    [-389.4, -1028],
    [-387.2, -1027],
    [-383.6, -1022.8],
    [-383, -1021],
    [-382.8, -1019.2],
    [-382.9, -1017],
  ] as P2[])
    b.column(x, z, 0.27, T, T + 0.55, STOOL, 'near');
}
function bed(b: Builder, ring: P2[], h: number) {
  b.prism(ring, T - 0.1, T + h, COPING, { top: FERN, reach: 'mid', occlude: false });
  b.planting(ring, { y: T + h - 0.05, size: 0.9, density: 2 });
}

/** Shift an open west-to-east path towards the lawn (south). */
function offsetPath(p: P2[], d: number): P2[] {
  return p.map((q, i) => {
    const a = p[Math.max(0, i - 1)],
      c = p[Math.min(p.length - 1, i + 1)],
      L = Math.hypot(c[0] - a[0], c[1] - a[1]);
    return [q[0] - ((c[1] - a[1]) / L) * d, q[1] + ((c[0] - a[0]) / L) * d];
  });
}
