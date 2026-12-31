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
const WHITE = surf('render', '#edede8'),
  SOFFIT = surf('render', '#b9b6b0'),
  GREY = surf('concrete', '#8a8b86'),
  ZINC = surf('metal', '#6d7072'),
  TURF = surf('hedge', '#7c8650'),
  TURF_DRY = surf('hedge', '#899387'),
  GRAVEL = surf('membrane', '#b4b3ac'),
  SOLAR = surf('solar', '#2b3b4e'),
  BLACK_WALL = surf('render', '#1e232d'),
  SETT = surf('paver', '#35393d');
const STONE = surf('concrete', '#857c6e'),
  PAVE = surf('paver', '#a7a196'),
  POST = surf('render', '#e6e5e0'),
  DARK = surf('glass', '#1d2122');
const RIBBON = surf('glass', '#718b9d'),
  DRUM_DARK = surf('glass', '#232e33'),
  DRUM_PALE = surf('glass', '#718b9d'),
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
const TILE = surf('timber', '#957f6f'),
  COPING = surf('timber', '#aa9483'),
  RED = surf('render', '#b4532a'),
  STOOL = surf('concrete', '#6b6e68'),
  FERN = surf('hedge', '#4a5534');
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
    'references/utown-erc-green/ref_05.jpg and .audit/realism/refs/education-resource-centre/08,14,15.jpg: south front, heights, faceted SE glass drum with pale lower band, canopy, steps, Starbucks sign, white bud sculpture',
    '.audit/realism/refs/education-resource-centre/13.jpg: multi-zone roof with two angular green turf polygons, raised solar-panel pavilion, pale gravel/turf auditorium roof',
    '.audit/realism/refs/education-resource-centre/07,11,12.jpg: west road entrance with black-blue slotted wall, mixed-case sign, sweeping white slab canopy, pebble island, west drive covered walkway',
    'dossiers/utown-core/erc-01..03.jpg and .audit/realism/refs/education-resource-centre/03,05,06.jpg: pinkish-brown plank court floor, snaking bench ring and tail, clustered tapered drum stools, fern beds, orange-red undercroft panels and stair',
    'OSM w124549217, w124550688 footprints; courtyard grass polygons; w1230514316 linkway',
  ],
  guesses: [
    'north service facade beyond the turf roof edge repeats the south-west front',
    'ground-floor north room layout and exact upper-floor interior partitions (dark cores)',
    'exact placement and dimensions of the solar pavilion grid and pebble island radius (since March 2023)',
    'the courtyard floor is level with the café terrace and is reached by a passage beside the café',
    'exact coordinates of the west drive covered walkway posts (kept clear of the road carriageway)',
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
    // Starbucks round green logo medallion beside the entrance door (ref 08)
    b.box([-397.7, T + 1.55, -991.1], [0.68, 0.68, 0.08], surf('sign', '#00704a'), {
      yaw: 0.187,
      reach: 'near',
      collide: false,
    });
    b.box([-397.7, T + 1.65, -991.05], [0.42, 0.42, 0.05], surf('sign', '#f4f4f0'), {
      yaw: 0.187,
      reach: 'near',
      collide: false,
    });

    // --- West road drop-off entrance (ref 07, 11, 12): black-blue slotted wall, sign, sweeping white slab, pebble island.
    westRoadEntrance(b);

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

    // --- Upper floor: thin grey shadow lip, deep white band, bright sky-blue ribbon glass, curling white eaves.
    b.prism(offset(WING, 0.55), T + 9.75, T + 10.1, WHITE, { bottom: SOFFIT, holes: COURTS, collide: false });
    b.sweep(
      WING,
      [
        [0.1, T + 9.55],
        [0.35, T + 9.55],
        [0.35, T + 9.76],
        [0.1, T + 10.1],
        [0.1, T + 12.35],
        [-0.05, T + 12.48],
        [-0.6, T + 12.48],
      ],
      [GREY, GREY, GREY, WHITE, WHITE, WHITE],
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
    // Multi-zone roof (ref 13): pale concrete/gravel walk deck + two angular green turf polygons with crisp white parapets
    // + raised solar-panel pavilion between them.
    b.prism(offset(WING, -1.7), T + 19.5, T + 19.8, GRAVEL, { holes: COURTS, collide: false });
    const northTurf = clean([
      [-413, -1066],
      [-412, -1079],
      [-394.5, -1100.5],
      [-386.5, -1097.5],
      [-373.5, -1083],
      [-378.5, -1062],
      [-395, -1069],
    ]);
    const westTurf = clean([
      [-423, -1052],
      [-424, -1023],
      [-419, -1006],
      [-408, -996],
      [-387, -993],
      [-385, -1001],
      [-405, -1004],
      [-414, -1016],
      [-415, -1042],
    ]);
    b.prism(northTurf, T + 19.8, T + 20.18, WHITE, { top: TURF, collide: false, reach: 'far', occlude: false });
    b.prism(westTurf, T + 19.8, T + 20.18, WHITE, { top: TURF_DRY, collide: false, reach: 'far', occlude: false });
    b.planting(northTurf, { y: T + 20.15, size: 1.0, density: 0.35 });
    b.planting(westTurf, { y: T + 20.15, size: 1.0, density: 0.35 });

    // Raised solar-panel pavilion on the north roof (ref 13): louvred grey body, rounded white lip, 4x5 solar grid on top.
    const pavRing = fillet(
      clean([
        [-410, -1070],
        [-381, -1066],
        [-378, -1080],
        [-407, -1084],
      ]),
      4.0,
      15,
    );
    b.prism(offset(pavRing, -0.45), T + 19.8, T + 21.8, surf('louvre', '#666b69'), { collide: false, reach: 'far' });
    b.prism(pavRing, T + 21.65, T + 22.1, WHITE, {
      bottom: SOFFIT,
      top: surf('membrane', '#a9aaa6'),
      collide: false,
      reach: 'far',
    });
    // 20 solar panels in a 5x4 array on the pavilion roof (ref 13)
    const pavYaw = Math.atan2(4, 29);
    const pavCos = Math.cos(pavYaw),
      pavSin = Math.sin(pavYaw);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 5; col++) {
        const u = -9.6 + col * 4.8;
        const v = -3.9 + row * 2.6;
        const px = -394 + u * pavCos - v * pavSin;
        const pz = -1075 + u * pavSin + v * pavCos;
        b.box([px, T + 22.12, pz], [4.3, 0.14, 2.2], SOLAR, { yaw: -pavYaw, reach: 'far', collide: false });
      }
    }
    courtyards(b);

    // --- Auditorium: faceted SE glass drum lifted on fat white cylinders over the café terrace (ref 08, 14).
    b.prism(HALL, T + 7.2, T + 7.9, GREY, { bottom: SOFFIT, collide: false });
    // Distinct pale blue-grey lower glass band (1.7 m high, fine 1.45 m bays)
    b.glazing(offset(HALL, 0.12), {
      y0: T + 7.8,
      y1: T + 9.5,
      bay: 1.45,
      glass: DRUM_PALE,
      mullion: { width: 0.06, depth: 0.1, surface: FRAME },
      transoms: [T + 9.45],
      closed: true,
    });
    // Upper faceted dark cool-grey glass drum with tall narrow panes (1.45 m bays) and prominent projecting vertical fins
    b.glazing(offset(HALL, 0.1), {
      y0: T + 9.5,
      y1: T + 19.4,
      bay: 1.45,
      glass: DRUM_DARK,
      mullion: { width: 0.08, depth: 0.26, surface: FRAME },
      transoms: [T + 13.4, T + 16.4],
      closed: true,
    });
    b.prism(HALL, T + 9.5, T + 19.2, DRUM_DARK, { sides: false, collide: false });
    b.glazing(offset(HALL, -3.2), {
      y0: T,
      y1: T + 7.2,
      bay: 2.2,
      glass: DARK,
      mullion: { width: 0.09, depth: 0.1, surface: IRON },
      transoms: [T + 3, T + 4.6],
      closed: true,
    });
    // Fat white supporting cylinders (~1.25 m diameter) + white corner pier (ref 08, 14)
    for (const [x, z] of [
      [-370.4, -983.2],
      [-362.5, -983.4],
      [-354.6, -984.4],
      [-350.4, -988.6],
      [-371.4, -992],
      [-353, -997],
    ])
      b.column(x, z, 0.64, T, T + 7.3, WHITE, 'far');
    b.prism(HALL_ROOF, T + 19.15, T + 19.38, SOFFIT, { bottom: SOFFIT, collide: false });
    b.sweep(
      HALL_ROOF,
      [
        [-0.4, T + 19.2],
        [0.4, T + 19.4],
        [0.65, T + 19.78],
        [0.35, T + 20.18],
        [0, T + 20.25],
      ],
      WHITE,
    );
    b.sweep(
      HALL_ROOF,
      [
        [0, T + 20.25],
        [-0.15, T + 20.95],
        [-1.2, T + 21.25],
      ],
      surf('metal', '#8d8883'),
    );
    // Auditorium roof: pale gravel margin + central green turf pad (ref 13)
    b.prism(offset(HALL_ROOF, -1), T + 21.0, T + 21.22, GRAVEL, { collide: false });
    b.prism(offset(HALL_ROOF, -2.6), T + 21.22, T + 21.4, WHITE, {
      top: TURF,
      collide: false,
      reach: 'far',
      occlude: false,
    });

    // --- Café canopy on slim posts + white bud-shaped sculpture at the SE foot (ref 08, 14).
    b.prism(CANOPY, T + 4.25, T + 4.5, WHITE, { bottom: SOFFIT, top: surf('membrane', '#c9c8c3'), collide: false });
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
    // White bud sculpture on low rectangular plinth at SE corner (ref 08 bottom-right)
    b.box([-345.4, T, -979.2], [1.7, 0.35, 1.3], WHITE, { yaw: 0.25, reach: 'mid', collide: true });
    b.column(-345.4, -979.2, 0.55, T + 0.35, T + 1.35, WHITE, 'mid');
    b.column(-345.4, -979.2, 0.38, T + 1.35, T + 2.05, WHITE, 'mid');
    b.column(-345.4, -979.2, 0.18, T + 2.05, T + 2.45, WHITE, 'near');
    for (let i = 0; i < 14; i++) {
      // café tables with dark chairs visible all along the terrace
      const x = -378 + i * 2.2,
        z = -979.4 - (i % 2) * 2.2 - (i > 11 ? (i - 11) * 0.8 : 0);
      b.box([x, T + 0.68, z], [0.8, 0.05, 0.8], WHITE, { reach: 'near' });
      b.box([x, T, z], [0.08, 0.7, 0.08], IRON, { reach: 'near' });
      for (const s of [-1, 1]) {
        b.box([x + s * 0.72, T + 0.42, z], [0.42, 0.05, 0.42], IRON, { reach: 'near' });
        b.box([x + s * 0.92, T + 0.45, z], [0.04, 0.42, 0.42], IRON, { reach: 'near' });
      }
    }
  },
});

/** West road drop-off entrance (ref 07, 11, 12): black-blue slotted wall, sign, sweeping white slab, pebble island & covered walkway. */
function westRoadEntrance(b: Builder) {
  // Dark small-sett paving inside the drop-off loop (ref 07)
  b.prism(offset(ARRIVAL, -0.5), T - 0.85, T - 0.55, SETT, { top: SETT, occlude: false, reach: 'mid' });

  // Round pebble island with single spreading tree in the arrival circle (ref 07 right)
  const islC: P2 = [-432.5, -1009.5];
  const islRing = oval(islC, 4.4, 4.4, 0, 16);
  b.prism(islRing, T - 0.7, T - 0.25, GREY, { top: surf('paver', '#8b877d'), reach: 'mid', occlude: false });
  b.tree({ x: islC[0] + 1.2, z: islC[1] - 0.6, y: T - 0.3, radius: 5.5, species: 'broadleaf' });

  // Curved black-blue painted entrance wall along the building's west edge facing the drop-off (ref 07)
  // Four deep vertical recessed entrance slots on the north half, solid sign panel on the south half.
  const wallPts: P2[] = [
    [-424.6, -1022.0],
    [-423.8, -1016.2],
    [-422.4, -1011.2],
    [-420.0, -1006.4],
    [-417.0, -1002.6],
  ];
  // Solid panel piers with 4 recessed vertical slots between them
  const piers: [P2, P2][] = [
    [wallPts[0], [-424.2, -1019.2]],
    [[-424.0, -1018.1], [-423.3, -1015.0]],
    [[-423.0, -1013.9], [-422.1, -1011.4]],
    [[-421.7, -1010.3], wallPts[4]],
  ];
  for (const [p, q] of piers) {
    const dx = q[0] - p[0],
      dz = q[1] - p[1],
      L = Math.hypot(dx, dz) || 1;
    const nx = -dz / L,
      nz = dx / L;
    // Outward normal points west (-x) into the drop-off
    const s = nx < 0 ? 1 : -1;
    const ox = nx * s * 0.65,
      oz = nz * s * 0.65;
    b.prism([p, q, [q[0] - ox, q[1] - oz], [p[0] - ox, p[1] - oz]], T - 0.6, T + 3.4, BLACK_WALL, {
      reach: 'far',
      collide: true,
    });
  }
  // Recessed dark backing behind the 4 slots so they read as deep shadowed entries (ref 07 left)
  b.prism(
    [
      [-424.0, -1022.2],
      [-419.4, -1006.0],
      [-418.2, -1006.4],
      [-422.8, -1022.6],
    ],
    T - 0.6,
    T + 3.4,
    DARK,
    { reach: 'mid', collide: false },
  );
  // White mixed-case sign on the south black-blue panel facing the drop-off (ref 07)
  const sp = wallPts[3],
    sq = wallPts[4],
    sdx = sq[0] - sp[0],
    sdz = sq[1] - sp[1],
    sL = Math.hypot(sdx, sdz) || 1;
  const along: P2 = [sdx / sL, sdz / sL];
  const outN: P2 = [-along[1], along[0]]; // points roughly west-northwest toward drop-off
  const signDir = outN[0] < 0 ? 1 : -1;
  const ox = outN[0] * signDir * 0.12,
    oz = outN[1] * signDir * 0.12;
  b.text('ERC', {
    at: [sp[0] + along[0] * 1.4 + ox, T + 1.55, sp[1] + along[1] * 1.4 + oz],
    along,
    height: 0.34,
    surface: surf('sign', '#f2f2ee'),
    font: 'helvetiker_regular',
    reach: 'near',
  });
  // Subtle white address line bar representing "Education Resource Centre / 8 College Avenue West" on the dark road wall (ref 07)
  b.box([sp[0] + along[0] * 2.2 + ox, T + 1.24, sp[1] + along[1] * 2.2 + oz], [1.8, 0.08, 0.04], surf('sign', '#dfe1de'), {
    yaw: Math.atan2(along[1], along[0]),
    reach: 'near',
    collide: false,
  });

  // Sweeping white curved slab canopy (~1.4 m deep) projecting over the drop-off edge (ref 07)
  const sweepEdge = spline(
    [
      [-428.2, -1023.5],
      [-427.0, -1015.0],
      [-424.2, -1007.0],
      [-419.5, -1000.5],
      [-413.5, -996.5],
    ],
    4,
  );
  const sweepPoly = clean([...sweepEdge, [-416.0, -1002.5], [-421.8, -1011.0], [-424.2, -1022.5]]);
  b.prism(sweepPoly, T + 3.4, T + 4.75, WHITE, { bottom: SOFFIT, top: PAVE, collide: false, reach: 'far' });
  b.railing(sweepEdge, T + 4.75, 1.05, IRON, CLEAR);

  // Curving covered walkway on thin blade posts along the west drive south of the drop-off (ref 11, 12)
  // Positioned along the inner verge clear of the road carriageway.
  const walkPath = spline(
    [
      [-446.0, -996.5],
      [-442.0, -990.0],
      [-436.0, -984.5],
      [-427.0, -982.5],
    ],
    3,
  );
  const walkRoof = clean([...offsetPath(walkPath, 1.4), ...offsetPath(walkPath, -1.4).reverse()]);
  b.prism(walkRoof, T + 2.6, T + 2.9, WHITE, { bottom: SOFFIT, top: GRAVEL, collide: false, reach: 'mid' });
  for (const p of resample(walkPath, 5.2)) {
    b.box([p[0], T - 0.8, p[1]], [0.16, 3.45, 0.36], POST, { yaw: 0.7, reach: 'mid', collide: false });
  }
}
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
      bay: 1.35,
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
  // Orange-red accent panels in the dark undercroft wall beside the red stair (ref 06)
  b.box([-414.2, T, -1014.8], [0.16, 3.2, 3.6], RED, { reach: 'mid', collide: false });
  b.box([-414.2, T, -1019.2], [0.16, 3.2, 2.4], RED, { reach: 'mid', collide: false });

  // --- Bench ring round the big tree: a low outer wall, a sunken walk, a raised seat and the fern bed.
  const C: P2 = [-391.5, -1019];
  const ring = (r: number, w: number, y0: number, y1: number, s: Surface, top: Surface) =>
    b.prism(oval(C, r, r, 0, 24), T + y0, T + y1, s, {
      top,
      holes: [oval(C, r - w, r - w, 0, 24)],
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
  // Loose clusters of 3-7 tapered grey stone drums hugging the snaking bench (ref 05)
  for (const [x, z] of [
    // Cluster 1: tight group of 6 by the bench curve
    [-392.2, -1027.2],
    [-393.1, -1027.6],
    [-392.7, -1028.4],
    [-393.8, -1028.3],
    [-393.4, -1029.1],
    [-394.4, -1029.2],
    // Cluster 2: group of 4 along the S-tail
    [-395.4, -1030.2],
    [-396.1, -1030.9],
    [-395.8, -1031.8],
    [-396.7, -1031.9],
    // Cluster 3: group of 5 near the far bend
    [-397.4, -1033.6],
    [-396.8, -1034.4],
    [-397.7, -1035.0],
    [-397.1, -1035.9],
    [-398.1, -1036.1],
    // Cluster 4: tight cluster of 4 along east side of bench ring
    [-383.8, -1021.8],
    [-383.2, -1020.9],
    [-383.6, -1019.9],
    [-383.1, -1019.0],
    // Cluster 5: pair of 3 on south-east rim
    [-389.6, -1027.3],
    [-388.7, -1027.1],
    [-387.8, -1026.7],
  ] as P2[])
    b.column(x, z, 0.25, T, T + 0.54, STOOL, 'near');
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
