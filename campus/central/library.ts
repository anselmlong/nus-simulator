import { clean, defineBuilding, offset, surf, type Builder, type FacadeRecipe, type P2 } from '../../bake/builder.ts';
import { Draft, glaze, porthole, strut, wall } from './kit.ts';
import { forum } from './library-forum.ts';
import { levelOne } from './library-interior.ts';
import {
  DARK, FRAME, GRID_U, GRID_V, L1, L3, L4, L5, L6, LIB, RAIL, SHADE, SOFFIT, TOP, W, WHITE, WING,
} from './library-plan.ts';

const at = (r: readonly P2[]) => LIB.ring(r);
/** Column line, and the lines the photos show set back behind it. */
const COLS = clean(LIB.rect(WING.u0, WING.v0, WING.u1, WING.v1)),
  BOX = offset(COLS, -3.8),
  L4_GLASS = offset(COLS, -5.6);
/** North wing: the Chinese Library block with the library's own middle part, one mass on every floor map. */
const NORTH: P2[] = [
  [-341.9, 43.9],
  [-314.4, 43.9],
  [-314.4, 51.4],
  [-306.8, 51.4],
  [-307.8, 120.3],
  [-317.4, 120.3],
  [-317.4, 117.5],
  [-360.8, 117.5],
  [-360.8, 99.3],
  [-350, 99.3],
  [-350, 62.1],
  [-341.9, 62.1],
];
const STOREY = 3.78,
  N0 = L1 + STOREY;
const DECK = surf('membrane', '#aeb0ac'),
  GREENISH = surf('glass', '#70837b'),
  CREAM = surf('render', '#cfcbbd'),
  RUST = surf('metal', '#8a4a3a'),
  OCHRE = surf('render', '#c08d4e'),
  PLINTH = surf('render', '#8b8e90');

const TERRACED: FacadeRecipe = {
  kind: 'ribbon',
  wall: WHITE,
  glass: DARK,
  bay: 1.25,
  sill: 1.15,
  head: 3.05,
  reveal: 1.1,
  mullion: { width: 0.07, depth: 0.08, surface: FRAME },
  ledge: { depth: 1.1, thick: 0.95, at: 0, surface: WHITE },
  endPier: 0.6,
};
/** Level 5 windows step out between the columns and back behind them; `rise` lines run along one side. */
function battlement(c0: number, c1: number, lines: readonly number[], front: (s: number, back: boolean) => P2): P2[] {
  const out: P2[] = [];
  for (let i = 1; i < lines.length; i++) {
    const a = Math.max(c0, lines[i - 1]! + 1.15),
      c = Math.min(c1, lines[i]! - 1.15);
    out.push(front(a, true), front(a, false), front(c, false), front(c, true));
  }
  return out;
}

export default defineBuilding({
  id: 'central-library',
  replaces: ['w54583490', 'w140087374'],
  replacesRoads: ['w611878399', 'w611878400', 'w1186359924', 'w1284884122', 'w1201226901', 'w1201226902', 'w1201226905', 'w1201226906', 'w1501057099', 'w1501057100', 'w1501057101', 'w876473740', 'w1202236356', 'w1010906807'],
  sources: [
    'refs/central-library/04.jpg, 11.jpg (clb-04): 2021–2024 revamped Forum entrance: dense white baffle ceiling on dark void, tapering leaning white piers, chestnut-brown mullions, frosted transom band, lit CENTRAL LIBRARY sign, exposed aggregate striped floor, glowing BookBridge',
    'refs/central-library/05.jpg–09.jpg: entrance hall red & grey-blue curved sofas, timber stump stools, dark-framed BookBridge box, magenta timber armchairs, purple/pink tub chairs, brown felt study booths, timber-ended stacks',
    'refs/central-library/10.jpg, 12.jpg, 13.jpg (clb-03, clb-01, cl-forum-01): weathered cantilevered concrete slabs, diagonal corner brackets, coffered soffits, downpipes, ochre lift tower, Forum seating tiers & red-brick forecourt',
    'refs/central-library/01.jpg, 02.jpg, dossiers/central/chinese-lib-01.jpg: 2023 street views, storey heights, north core tower with porthole, stair tower, oculus wall',
    'https://lib.nus.edu.sg/learning/gen_pub/outreach/cl/CLMap_2024.pdf: floor plans of all six levels',
    'OSM w54583490, w140087374 footprints; lift, entrance, ATM, vending and photo booth nodes; Forum steps and bleachers',
  ],
  guesses: [
    'north and east walls repeat the west terraces; Chinese Library road face only partly seen through rain trees in 01.jpg',
    'Level 1 room positions are read off the 2024 schematic plan',
    'whether the Forum terracotta seating tiers (13.jpg, 2007) survived the 2021 revamp unchanged; no recent photo shows them',
    'one south column is left out below Level 4 where the mapped steps leave the Forum',
    'extent of the forecourt brick north and west of what 10.jpg shows',
    'exact furniture counts and placement in the study hall; roof solar arrays reported in 2021 are not drawn because no photo shows them',
  ],
  grades: [
    // Forecourt, Forum and garden side are one level (clb-03, cl-forum-01, chinese-lib-01).
    { ring: at([[-394, 114], [-318, 114], [-318, 150], [-394, 147]]), y: L1 - 0.1, falloff: 7 },
    { ring: at([[-390, 88], [-362, 88], [-362, 116], [-390, 116]]), y: L1 - 0.05, falloff: 6 },
    { ring: at([[-377, 146], [-322, 146], [-322, 166], [-377, 166]]), y: L1 - 0.3, falloff: 3 },
    { ring: at([[-377, 166], [-322, 166], [-322, 178], [-377, 178]]), y: L1 + 1.6, falloff: 3 },
    { ring: at([[-374, 178], [-360, 178], [-360, 186], [-374, 186]]), y: 36.9, falloff: 5 },
    // Way out under the link to the arts blocks.
    { ring: at([[-341, 181], [-327, 181], [-327, 184], [-341, 184]]), y: 36.7, falloff: 2.5 },
    // Level 1 is dug into the hill on the north and north-east.
    {
      ring: at([[-367, 68.5], [-348, 68.5], [-348, 63.5], [-340, 63.5], [-340, 46], [-316, 46], [-316, 53], [-308, 53], [-305, 122], [-362, 122], [-362, 100], [-367, 100]]),
      y: L1 - 0.4,
      falloff: 2.6,
    },
  ],
  paving: [
    // clb-03 resected: a pale strip about 8.5 m wide along the columns, then red-brown brick.
    at([[-385.5, 117.6], [-377, 117.6], [-377, 150], [-385.5, 150]]),
    { ring: at([[-398, 117.6], [-385.5, 117.6], [-385.5, 150], [-390, 150]]), kind: 'brick' },
    at([[-416.8, 154.3], [-411.7, 161.7], [-403.3, 165.5], [-396.7, 162.8], [-395.4, 154.2], [-388.5, 147.1], [-378.9, 142.1], [-376.8, 178.3], [-382, 178.4], [-386.3, 187.6], [-426.8, 188.4], [-443, 189.2], [-432.6, 178.2], [-424.8, 168.3]]),
    at([[-324, 112], [-304, 116], [-318, 152], [-324, 152]]),
  ],
  clearTrees: [at([[-406, 108], [-376, 108], [-376, 158], [-406, 158]]), at([[-324, 118], [-316, 118], [-316, 160], [-324, 160]])],
  build(b) {
    const d = new Draft(b, LIB);
    northWing(b, d);
    forumWing(b, d);
    levelOne(b, d);
    forum(b, d);
  },
});

function northWing(b: Builder, d: Draft) {
  const ring = at(NORTH);
  // Level 1 walls stand in earth banks. The south side is open to the entrance hall; the cafe glazes the tip.
  NORTH.forEach((p, i) => {
    const q = NORTH[(i + 1) % NORTH.length];
    if (p[1] > 117 && q[1] > 117) return;
    wall(b, LIB.at(...p), LIB.at(...q), L1 - 1.5, 1, STOREY + 1.5, N0, { ...TERRACED, kind: 'blank' });
  });
  NORTH.forEach((p, i) => {
    const q = NORTH[(i + 1) % NORTH.length];
    if (p[1] === 117.5 && q[1] === 117.5) wall(b, LIB.at(...p), LIB.at(...q), L6, 1, STOREY, TOP + 0.9, { ...TERRACED, kind: 'blank' });
    else wallAll(b, LIB.at(...p), LIB.at(...q));
  });
  b.prism(ring, N0 - 0.35, N0, WHITE, { bottom: SHADE, occlude: false });
  b.roof(ring, TOP, 0.9, DECK, WHITE);
  b.floor(ring, TOP);
  b.sweep(ring, [[0, TOP - 0.1], [1.5, TOP - 0.1], [1.5, TOP + 0.45], [0, TOP + 0.5]], WHITE);
  // Columns stand on the west terraces' edge with rust-coloured downpipes beside them.
  for (const v of [70, 77.7, 85.3, 92.9]) {
    d.box(-351.2, v - 0.35, -350, v + 0.35, N0, TOP, WHITE, { reach: 'far', collide: false });
    d.bit(-351.4, v + 0.4, -351.24, v + 0.56, N0, TOP, RUST, 'mid');
  }
  for (let k = 0; k < 4; k++) d.rail([[-351.05, 69], [-351.05, 98.6]], N0 + k * STOREY + 0.95, 0.35, RAIL);
  // Reserved Books & Readings lies under a planted terrace at the foot of the towers.
  const lobe = at([[-378.6, 84.5], [-369, 84.5], [-369, 67.4], [-350, 67.4], [-350, 99.3], [-364.8, 99.3], [-364.8, 108.8], [-378.6, 108.8]]);
  b.prism(lobe, L1 - 1.5, N0, WHITE, { top: DECK, sides: true, occlude: false });
  b.planting(at([[-377, 92], [-353, 92], [-353, 97], [-377, 97]]), { y: N0, size: 0.8, density: 0.5 });

  // North core tower: blank white, one slot a floor, the porthole at its foot.
  d.box(-373, 82.6, -349.9, 89.8, L1 - 1, TOP + 2.2, WHITE, { reach: 'always', top: DECK });
  for (let k = 0; k < 5; k++) {
    const y = L1 + 1.4 + k * STOREY;
    d.bit(-373.04, 84.6, -373, 89.85, y, y + 0.75, DARK, 'far');
    d.bit(-373.04, 89.8, -371.4, 89.84, y, y + 0.75, DARK, 'far');
  }
  porthole(b, LIB, -373.05, 83.7, L1 + 1.1, 0.75, W, DARK);
  // Stair 6 and lift core: slots at each half landing, then the taller wall with the round opening.
  d.box(-366, 107, -360.6, 114, L1 - 0.5, TOP + 1.6, WHITE, { reach: 'always', top: DECK });
  for (let k = 0; k < 5; k++) d.bit(-366.04, 109.4, -366, 113.4, L1 + 2.6 + k * STOREY, L1 + 3.2 + k * STOREY, DARK, 'far');
  d.box(-361, 113, -356.4, 117.4, L1 + STOREY, TOP + 5.6, WHITE, { reach: 'always', top: DECK });
  porthole(b, LIB, -361.05, 115.6, TOP + 4.2, 0.62, W, DARK);
  // Stepped decks between the stair and the Forum wing (left edge of clb-03).
  for (const [y, u] of [[L3, -372.5], [L4 + 0.3, -371], [L5, -374]] as const) {
    d.box(u, 113.9, -360.8, 118.4, y - 0.9, y, WHITE, { reach: 'far' });
    d.rail([[-366, 114], [u + 0.1, 114], [u + 0.1, 118.4]], y, 1, RAIL);
  }
}
function wallAll(b: Builder, p: P2, q: P2) {
  wall(b, p, q, N0, 4, STOREY, TOP + 0.9, TERRACED);
}

function forumWing(b: Builder, d: Draft) {
  // Sky shading for the undercroft only, leaving the east garden-side aisle opening bright (cl-forum-01).
  b.prism(LIB.rect(-377, 129, -329, 178), 38.5, TOP, WHITE, { sides: false, top: false, bottom: false, collide: false });

  const perimeter: P2[] = [
    ...GRID_V.flatMap((v): P2[] => [[WING.u0, v], [WING.u1, v]]),
    ...GRID_U.slice(1, -1).flatMap((u): P2[] => [[u, WING.v0], [u, WING.v1]]),
  ];
  for (const [u, v] of perimeter) {
    // The mapped way out runs through this column line, so that column starts at Level 4.
    const overExit = v === WING.v1 && Math.abs(u + 330.77) < 0.2;
    d.box(u - 0.5, v - 0.5, u + 0.5, v + 0.5, overExit ? L4 - 0.85 : L1 - 1, L5 - 0.55, WHITE, { reach: 'always', collide: true, occlude: false });
    // Coffer ribs out to the slab edge, and the white downpipe that cranks in under it.
    const o: P2 = [u === WING.u0 ? -1 : u === WING.u1 ? 1 : 0, v === WING.v0 ? -1 : v === WING.v1 ? 1 : 0];
    for (const [y, r] of [[L5 - 0.95, 2], [L6 - 0.95, 2.6]] as const)
      for (const k of [0, 1] as const) {
        if (!o[k]) continue;
        const a: P2 = k ? [u, v + o[1] * r] : [u + o[0] * r, v],
          c: P2 = k ? [u, v - o[1] * 5] : [u - o[0] * 5, v];
        d.bit(Math.min(a[0], c[0]) - (k ? 0.25 : 0), Math.min(a[1], c[1]) - (k ? 0 : 0.25), Math.max(a[0], c[0]) + (k ? 0.25 : 0), Math.max(a[1], c[1]) + (k ? 0 : 0.25), y, y + 0.42, WHITE, 'mid');
      }
    const k = o[0] ? 0 : 1,
      out = (r: number, y: number, t = 0.55) => (k ? LIB.p3(u + t, v + o[1] * r, y) : LIB.p3(u + o[0] * r, v + t, y));
    strut(b, out(0.62, overExit ? L4 : L1), out(0.62, L5 - 2.4), 0.16, 0.16, RAIL, 'mid');
    strut(b, out(0.62, L5 - 2.4), out(1.9, L5 - 0.6), 0.16, 0.16, RAIL, 'mid');
    strut(b, out(1.9, L5), out(1.9, L6 - 0.5), 0.14, 0.14, RAIL, 'mid');
    // Diagonal concrete knee-braces supporting the cantilevered Level 5 & Level 6 overhangs (12.jpg).
    if (o[0] !== 0) {
      strut(b, LIB.p3(u + o[0] * 0.45, v, L5 - 2.25), LIB.p3(u + o[0] * 2.05, v, L5 - 0.72), 0.24, 0.24, WHITE, 'mid');
      strut(b, LIB.p3(u + o[0] * 0.45, v, L6 - 2.25), LIB.p3(u + o[0] * 2.45, v, L6 - 0.72), 0.24, 0.24, WHITE, 'mid');
    }
    if (o[1] !== 0) {
      strut(b, LIB.p3(u, v + o[1] * 0.45, L5 - 2.25), LIB.p3(u, v + o[1] * 2.05, L5 - 0.72), 0.24, 0.24, WHITE, 'mid');
      strut(b, LIB.p3(u, v + o[1] * 0.45, L6 - 2.25), LIB.p3(u, v + o[1] * 2.45, L6 - 0.72), 0.24, 0.24, WHITE, 'mid');
    }
  }
  // Edge beam on the column line between the brackets.
  b.prism(offset(COLS, 0.3), L5 - 1, L5 - 0.55, WHITE, { holes: [offset(COLS, -0.3)], bottom: WHITE, reach: 'far', collide: false, occlude: false });
  coffers(d, L5 - 0.95, 2.1);
  coffers(d, L6 - 0.95, 2.8);

  // Level 3 box over the Forum: deep beam, cream panels, a strip of windows, then the Level 4 terrace.
  b.prism(BOX, 37.8, L3 + 0.1, WHITE, { holes: [offset(BOX, -0.6)], bottom: WHITE, occlude: false });
  b.prism(offset(BOX, -0.5), SOFFIT, L3, SHADE, { bottom: surf('render', '#d2d2ce'), sides: false, occlude: false });
  strip(b, L3 + 0.1, L3 + 0.95, CREAM);
  strip(b, L3 + 0.95, L4 - 0.45, DARK);
  b.prism(offset(BOX, 0.12), L4 - 0.45, L4, WHITE, { bottom: WHITE, occlude: false });
  b.prism(offset(BOX, 0.12), L4, L4 + 0.45, WHITE, { holes: [offset(BOX, -0.15)], occlude: false });
  b.railing(offset(BOX, 0.05), L4 + 0.45, 0.6, RUST, null, true);
  glaze(b, clean(L4_GLASS), { y0: L4, y1: L5 - 0.5, bay: 1.9, glass: GREENISH, mullion: { width: 0.08, depth: 0.1, surface: FRAME }, transoms: [L5 - 0.95]});
  // On the garden and south sides the Level 4 corridor runs out to the columns.
  const walk = at([[WING.u1 - 3.8, WING.v0], [WING.u1 + 0.4, WING.v0], [WING.u1 + 0.4, WING.v1 + 0.4], [WING.u0, WING.v1 + 0.4], [WING.u0, WING.v1 - 3.8], [WING.u1 - 3.8, WING.v1 - 3.8]]);
  b.prism(walk, L4 - 0.85, L4, WHITE, { bottom: SHADE, occlude: false });
  d.rail([[WING.u1 + 0.3, WING.v0], [WING.u1 + 0.3, WING.v1 + 0.3], [WING.u0, WING.v1 + 0.3]], L4, 1.05, RAIL);

  // Level 5: slab carried on brackets, deep-set window bays.
  const slab5 = offset(COLS, 2.3),
    roof = offset(COLS, 3);
  b.prism(slab5, L5 - 0.55, L5, WHITE, { bottom: SHADE, occlude: false });
  b.railing(offset(slab5, -0.12), L5, 1.05, RAIL, null, true);
  const { u0, u1, v0, v1 } = WING,
    out5 = 0.35,
    in5 = 2.4;
  const ring5 = clean(
    at([
      ...battlement(u0, u1, GRID_U, (u, k) => [u, v0 + (k ? in5 : out5)]),
      ...battlement(v0, v1, GRID_V, (v, k) => [u1 - (k ? in5 : out5), v]),
      ...battlement(u0, u1, GRID_U, (u, k) => [u, v1 - (k ? in5 : out5)]).reverse(),
      ...battlement(v0, v1, GRID_V, (v, k) => [u0 + (k ? in5 : out5), v]).reverse(),
    ]),
  );
  b.prism(ring5, L5, L6 - 0.55, SHADE, { top: false, occlude: false });
  glaze(b, ring5, { y0: L5 + 0.75, y1: L6 - 0.62, bay: 1.33, glass: DARK, mullion: { width: 0.08, depth: 0.05, surface: FRAME }, transoms: [L5 + 1.75] }, 0.04);
  for (const [u, v] of perimeter) d.box(u - 0.45, v - 0.45, u + 0.45, v + 0.45, L5, L6 - 0.5, WHITE, { reach: 'far' });
  b.prism(roof, L6 - 0.6, L6, WHITE, { bottom: SHADE, top: DECK, occlude: false });
  b.railing(offset(roof, -0.12), L6, 1.05, RAIL, null, true);
  // Level 6 is set back so far that clb-03 does not show it; its outline is on the floor map.
  const six = LIB.rect(-370, 121, -329, 170);
  clean(six).forEach((p, i, r) => wall(b, p, r[(i + 1) % 4], L6, 1, TOP - L6, TOP + 0.3, { ...TERRACED, ledge: undefined, reveal: 0.3, sill: 0.9, head: 2.6 }));
  b.roof(six, TOP, 0.3, DECK, WHITE);
  b.sweep(six, [[0, TOP - 0.35], [1.2, TOP - 0.3], [1.2, TOP + 0.1], [0, TOP + 0.3]], WHITE, 'far');
  d.box(-352, 119.5, -346, 122.5, L6, L6 + 1.7, surf('louvre', '#c9cbca'), { reach: 'far' });

  const BRONZE_LETTERS = surf('render', '#3a332c');
  d.text('CENTRAL LIBRARY', -373.05, 140.9, 38.95, [0, 1], 0.43, BRONZE_LETTERS, { depth: 0.1, spacing: 1.12, reach: 'far' });
  d.text('CENTRAL LIBRARY', -371.2, WING.v0 - 3.02, L6 - 0.5, [-1, 0], 0.56, BRONZE_LETTERS, { depth: 0.08, spacing: 1.1 });

  // Glazed lift tower on the garden front with ochre flanks.
  const [tu, tv] = [-321.9, 152.2];
  for (const s of [-1, 1]) d.box(tu - 1.4, tv + s * 1.95 - 0.1, tu + 1.3, tv + s * 1.95 + 0.1, L1 - 1, L6 + 0.6, OCHRE, { reach: 'far', collide: true });
  d.box(tu - 1.3, tv - 1.85, tu + 1.2, tv + 1.85, L1 + 1.2, L6 + 0.5, surf('glass', '#4a6c88'), { reach: 'far', collide: true });
  d.box(tu - 1.4, tv - 2.05, tu + 1.36, tv + 2.05, L1 - 1, L1 + 1.2, PLINTH, { reach: 'far', collide: true });
  for (const y of [L3, L4, L5, L6]) d.bit(tu - 1.3, tv - 1.85, tu + 1.32, tv + 1.85, y - 0.25, y + 0.1, PLINTH, 'mid');
  for (const k of [-0.62, 0.62]) d.bit(tu + 1.1, tv + k - 0.1, tu + 1.3, tv + k + 0.1, L1 + 1.2, L6 + 0.5, PLINTH, 'mid');

  function strip(q: Builder, y0: number, y1: number, glass: typeof DARK) {
    glaze(q, clean(BOX), { y0, y1, bay: 1.28, glass, mullion: { width: 0.09, depth: 0.08, surface: FRAME }, transoms: [y1 - 0.1]});
  }
}

/** The square ribs under the overhangs: two lines between column line and slab edge, cross ribs every third of a bay. */
function coffers(d: Draft, y: number, out: number) {
  const { u0, u1, v0, v1 } = WING;
  for (const r of [out * 0.95, -1.9]) {
    d.bit(u0 - r - 0.15, v0 - r, u0 - r + 0.15, v1 + r, y + 0.1, y + 0.42, WHITE);
    d.bit(u1 + r - 0.15, v0 - r, u1 + r + 0.15, v1 + r, y + 0.1, y + 0.42, WHITE);
    d.bit(u0 - r, v0 - r - 0.15, u1 + r, v0 - r + 0.15, y + 0.1, y + 0.42, WHITE);
    d.bit(u0 - r, v1 + r - 0.15, u1 + r, v1 + r + 0.15, y + 0.1, y + 0.42, WHITE);
  }
  for (let v = v0; v < v1; v += 2.53)
    for (const [a, c] of [[u0 - out, u0 + 4.6], [u1 - 4.6, u1 + out]]) d.bit(a, v - 0.13, c, v + 0.13, y + 0.1, y + 0.42, WHITE);
  for (let u = u0; u < u1; u += 2.56)
    for (const [a, c] of [[v0 - out, v0 + 4.6], [v1 - 4.6, v1 + out]]) d.bit(u - 0.13, a, u + 0.13, c, y + 0.1, y + 0.42, WHITE);
}
