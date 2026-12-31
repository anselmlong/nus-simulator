import { clean, defineBuilding, surf, type Builder, type P2, type Surface } from '../../bake/builder.ts';
import { Draft, Frame, clearFront, glaze, strut } from './kit.ts';

/**
 * Hon Sui Sen Memorial Library (w54619685, 1 Hon Sui Sen Drive).
 *
 * Rebuilt from .audit/realism/refs/hon-sui-sen-library/01.jpg..07.jpg (2022–2023):
 * - 06.jpg (west face): light grey-beige coursed granite cubes (#c9c1b8, joints #8d867f), dark
 *   recessed ground floor, black block capitals `HON SUI SEN / MEMORIAL LIBRARY`, globe lamps,
 *   white retaining wall with twin turquoise chilled-water pipes (#3fa79a) climbing the bank.
 * - 01.jpg, 02.jpg (SSE forecourt front): left blank granite wing (12 m), slim tall blank granite
 *   stair tower (6 m) rising ~4 m above the roofs with high slotted grille, glazed middle (16 m)
 *   featuring a copper-brown/bronze reflective mirror glass top floor (#8a6456 / #4b332c, frames
 *   #5c4037), row of 12 crisp white upright wedge fins (#edebe8) over dark windows, deep horizontal
 *   granite beams & recessed dark glass ribbon, and a 5 m open ground arcade on round columns; right
 *   20 m blank granite box crowned by the continuous bronze glass top floor wrapping the SE corner.
 * - 03.jpg, 04.jpg, 05.jpg (east Business Link face): bronze glass top floor over white upright
 *   wedge fins, slim projecting granite stair tower, clipped egg-shaped roadside bushes, and NE
 *   covered entry ramp with thin dark-grey metal canopy, recessed downlights & white ramp parapet.
 */

/** Plan frame: -u is the west front carrying the name; +v is the SSE forecourt front; +u is the east Business Link side. */
const H = new Frame(-25);
const PLAZA = 18.4,
  SOFFIT = 22.6,
  BAND = 28.8,
  CUBE = 35,
  BACK = 36.4,
  BRONZE0 = 28.9,
  BRONZE1 = 33.1;

const GRANITE = surf('render', '#d0c8bf'),
  GRANITE_SHADE = surf('render', '#b0a9a0'),
  JOINT = surf('render', '#8d867f'),
  DECK = surf('membrane', '#a9a7a0'),
  TINT = surf('glass', '#1f2220'),
  SOFFIT_WHITE = surf('render', '#cac8c2'),
  BRONZE_GLASS = surf('glass', '#9a715f'),
  BRONZE_DARK = surf('glass', '#583b32'),
  BRONZE_FRAME = surf('metal', '#64463c'),
  FIN_WHITE = surf('render', '#edebe8'),
  DARK_BAND = surf('render', '#3b3836'),
  INK = surf('render', '#2f2c2a'),
  STEEL = surf('metal', '#a4abb0'),
  CANOPY_GREY = surf('metal', '#686b70'),
  PIPE_TEAL = surf('paint', '#3fa79a'),
  GLOBE = surf('render', '#c9bc86'),
  TILE = surf('paver', '#b39a92'),
  TILE2 = surf('paver', '#8f8d8c');

/** Granite block with subtle horizontal coursing joints drawn close up only. */
function cube(b: Builder, plan: readonly P2[], y0: number, y1: number, bottom: Surface | null = null) {
  const ring = clean(H.ring(plan));
  b.prism(ring, y0, y1, GRANITE, { top: DECK, ...(bottom ? { bottom } : {}) });
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]!,
      L = Math.hypot(q[0] - p[0], q[1] - p[1]),
      n: P2 = [(q[1] - p[1]) / L, -(q[0] - p[0]) / L];
    for (let y = y0 + 1.2; y < y1 - 0.2; y += 1.2)
      b.face(
        [
          [p[0] + n[0] * 0.02, y, p[1] + n[1] * 0.02],
          [q[0] + n[0] * 0.02, y, q[1] + n[1] * 0.02],
          [q[0] + n[0] * 0.02, y + 0.03, q[1] + n[1] * 0.02],
          [p[0] + n[0] * 0.02, y + 0.03, p[1] + n[1] * 0.02],
        ],
        [n[0], 0, n[1]],
        JOINT,
        'near',
      );
  });
}
const box = (u0: number, v0: number, u1: number, v1: number): P2[] => [
  [u0, v0],
  [u1, v0],
  [u1, v1],
  [u0, v1],
];

export default defineBuilding({
  id: 'hon-sui-sen-memorial-library',
  replaces: ['w54619685'],
  sources: [
    '.audit/realism/refs/hon-sui-sen-library/01.jpg & 02.jpg (KartaView CC BY-SA 4.0, 2023): SSE forecourt elevation — granite wings, slim tall stair tower, copper-brown/bronze mirror glass top floor wrapping SE corner, 12 upright white wedge fins, deep granite beams & open ground arcade on round columns',
    '.audit/realism/refs/hon-sui-sen-library/03.jpg, 04.jpg & 05.jpg (KartaView CC BY-SA 4.0, 2022–2023): east Business Link facade with bronze top floor, white wedge fins, projecting stair tower, clipped egg-shaped roadside bushes & NE covered entry ramp',
    '.audit/realism/refs/hon-sui-sen-library/06.jpg & 07.jpg (KartaView CC BY-SA 4.0, 2023): west granite cubes, `HON SUI SEN / MEMORIAL LIBRARY` letters, white retaining wall & twin turquoise chilled-water pipes',
    'dossiers/central/hssml-01.jpg: glazed west entrance, name bar, tiled steps and checkerboard floor',
    'OSM w54619685 footprint',
  ],
  guesses: [
    'interior courtyard and reading-room layout behind the bronze mirror glazing and north rear walls',
    'exact skylight and rooftop plant configuration behind the bronze glass parapet',
    'ground-floor arcade doors recessed behind the forecourt colonnade',
  ],
  grades: [{ ring: H.ring([[-406, 233], [-374.5, 233], [-374.5, 264], [-406, 264]]), y: PLAZA - 0.1, falloff: 6 }],
  paving: [H.ring([[-398, 226], [-376, 226], [-376, 247], [-398, 247]])],
  clearTrees: [H.ring([[-436, 238], [-390, 238], [-390, 268], [-436, 268]])],
  build(b) {
    const d = new Draft(b, H);

    // --- 1. West Named Granite Cubes & Connecting Wings (06.jpg, hssml-01.jpg) ---
    cube(b, box(-398.2, 247, -386, 262.5), SOFFIT, CUBE, SOFFIT_WHITE);
    cube(b, box(-388.1, 262.4, -374, 272.8), 10, BACK);
    cube(b, box(-393.5, 272.8, -374, 286.0), 10, 31.6);
    d.box(-388.8, 262.3, -388, 262.7, PLAZA, CUBE, INK, { reach: 'mid' });
    // Low band joining the cube to the north wing over the west glazed entrance
    cube(b, box(-391.4, 243.4, -375, 247.2), SOFFIT, BAND, SOFFIT_WHITE);
    cube(b, box(-381, 233.9, -375, 243.4), SOFFIT, BAND, SOFFIT_WHITE);
    cube(b, box(-375, 234, -357.7, 262.5), 17.5, 31.6);
    cube(b, box(-386, 247, -374, 262.5), SOFFIT, 32.6, SOFFIT_WHITE);
    // Core middle body linking west cubes to east & SSE forecourt
    cube(b, box(-374, 258.8, -335.3, 281.2), 17.5, BRONZE0);

    // West ground floor under the cube: recessed dark glass & granite end piers
    for (const v of [247.3, 261.3])
      d.box(-395.6, v, -394, v + 1, PLAZA - 1, SOFFIT, GRANITE, { reach: 'far', collide: true, occlude: true });
    const recess = clean(H.rect(-394.6, 248.3, -386, 261.3));
    b.prism(recess, PLAZA - 1, SOFFIT, INK);
    glaze(
      b,
      recess,
      { y0: PLAZA, y1: SOFFIT - 0.1, bay: 1.5, glass: TINT, mullion: { width: 0.05, depth: 0.04, surface: INK }, collide: false },
      0.06,
    );
    entrance(b, d);

    // --- 2. SSE Forecourt Elevation (v ≈ 294, u = -393.3 .. -338.8) (01.jpg, 02.jpg, 03.jpg!) ---
    // 2a. Left blank granite wing (12 m wide: u = -393.3 .. -380.4)
    cube(b, box(-393.3, 286.0, -380.4, 294.6), 10.0, 31.8);

    // 2b. Slim tall blank granite stair tower (6 m wide: u = -380.4 .. -374.0), rising ~3.6 m above all roofs!
    cube(b, box(-380.4, 286.0, -374.0, 295.3), 10.0, 36.6);
    // Small dark slotted ventilation grille near top right of tower (03.jpg)
    d.bit(-376.4, 295.25, -374.6, 295.4, 34.4, 35.3, DARK_BAND, 'mid');
    d.bit(-374.05, 291.8, -373.92, 293.6, 34.4, 35.3, DARK_BAND, 'mid');

    // 2c. Glazed middle forecourt bay (16.5 m wide: u = -374.0 .. -357.5)
    // Open ground-floor arcade (y = 17.0 .. 22.0), recessed 4 m back behind round columns (01.jpg, 02.jpg)
    d.box(-374.0, 281.0, -357.5, 290.2, 14.0, 22.0, DARK_BAND, { reach: 'always', collide: true });
    glaze(
      b,
      clean(H.rect(-373.6, 289.8, -357.9, 290.4)),
      { y0: 17.4, y1: 21.8, bay: 2.0, glass: TINT, mullion: { width: 0.06, depth: 0.06, surface: INK }, collide: false },
      0.06,
    );
    // Arcade ceiling soffit & first deep horizontal granite spandrel beam (y = 21.8 .. 22.9)
    d.box(-374.0, 290.0, -357.5, 294.5, 21.8, 22.9, GRANITE, { reach: 'always', bottom: SOFFIT_WHITE, collide: false });
    // Round arcade columns along forecourt edge (clear of drive)
    for (const u of [-371.6, -367.2, -362.8, -358.8]) {
      const p = H.at(u, 293.5);
      b.column(p[0], p[1], 0.34, 15.0, 22.0, GRANITE_SHADE, 'far');
    }
    // Recessed Level 2 dark ribbon glass behind granite slab (y = 22.9 .. 25.5)
    d.box(-374.0, 281.0, -357.5, 291.6, 22.9, 25.5, DARK_BAND, { reach: 'always', collide: true });
    glaze(
      b,
      clean(H.rect(-373.8, 291.4, -357.7, 292.0)),
      { y0: 22.9, y1: 25.4, bay: 2.2, glass: TINT, mullion: { width: 0.06, depth: 0.06, surface: INK }, collide: false },
      0.06,
    );
    // Second deep horizontal granite beam carrying the white fins (y = 25.5 .. 26.3)
    d.box(-374.0, 291.6, -357.5, 294.6, 25.5, 26.3, GRANITE, { reach: 'always', bottom: SOFFIT_WHITE, collide: false });
    // Level 3 dark window band behind the 12 upright white wedge fins (y = 26.3 .. 28.9)
    d.box(-374.0, 281.0, -357.5, 293.0, 26.3, BRONZE0, DARK_BAND, { reach: 'always', collide: true });
    glaze(
      b,
      clean(H.rect(-373.8, 292.8, -357.7, 293.3)),
      { y0: 26.3, y1: BRONZE0, bay: 1.35, glass: TINT, mullion: { width: 0.05, depth: 0.05, surface: INK }, collide: false },
      0.06,
    );
    // Row of 12 crisp white upright wedge fins (#edebe8, 2.6 m tall x 1.0 m deep, 1.33 m spacing, collide: false)
    for (let i = 0; i < 12; i++) {
      const fu = -373.2 + i * 1.36;
      d.box(fu - 0.11, 293.35, fu + 0.11, 294.45, 26.3, BRONZE0, FIN_WHITE, { reach: 'always', collide: false });
    }
    // Crisp white sill & head bar framing the row of 12 white fins (01.jpg, 02.jpg)
    d.box(-374.0, 293.3, -357.5, 294.5, 26.22, 26.38, FIN_WHITE, { reach: 'far', collide: false });

    // 2d. Right SE blank granite corner box (19 m wide: u = -357.5 .. -338.6, v = 281.0 .. 294.4)
    cube(b, box(-357.5, 281.0, -338.6, 294.4), 16.0, BRONZE0);
    // Recessed ground loading bay shadow opening on the right granite box (02.jpg)
    d.box(-354.5, 294.2, -341.0, 294.55, 19.0, 22.4, DARK_BAND, { reach: 'mid', collide: false });

    // 2e. Continuous Copper-Brown / Bronze Mirror Glass Top Floor wrapping SSE front & stepping slightly forward on SE corner (01.jpg, 02.jpg)
    const bronzeMid = clean(H.rect(-374.0, 281.0, -357.5, 294.1));
    const bronzeCorner = clean(H.rect(-357.5, 281.0, -338.6, 294.9));
    for (const part of [bronzeMid, bronzeCorner]) {
      b.prism(part, BRONZE0, BRONZE1, BRONZE_DARK, { top: DECK, reach: 'always', collide: true });
      glaze(
        b,
        part,
        {
          y0: BRONZE0 + 0.08,
          y1: BRONZE0 + 1.45,
          bay: 1.42,
          glass: BRONZE_DARK,
          mullion: { width: 0.07, depth: 0.08, surface: BRONZE_FRAME },
          collide: false,
        },
        0.06,
      );
      glaze(
        b,
        part,
        {
          y0: BRONZE0 + 1.48,
          y1: BRONZE1 - 0.1,
          bay: 1.42,
          glass: BRONZE_GLASS,
          mullion: { width: 0.07, depth: 0.08, surface: BRONZE_FRAME },
          transoms: [BRONZE1 - 0.12],
          collide: false,
        },
        0.06,
      );
    }

    // --- 3. East Business Link Face (u ≈ -335 .. -329.8, v = 258.8 .. 286.5) (03.jpg, 04.jpg, 05.jpg!) ---
    // East projecting granite stair tower between SE corner and reading room (04.jpg)
    cube(b, box(-338.8, 278.8, -334.6, 286.5), 18.0, 35.8);
    // East reading room block (v = 258.8 .. 278.8, u = -338.8 .. -330.0)
    cube(b, box(-338.8, 258.8, -330.0, 278.8), 17.5, 26.2);
    // Recessed dark band behind the east white fins (y = 26.2 .. BRONZE0)
    d.box(-338.8, 259.2, -330.8, 278.4, 26.2, BRONZE0, DARK_BAND, { reach: 'always', collide: true });
    glaze(
      b,
      clean(H.rect(-331.2, 260.4, -330.6, 277.6)),
      { y0: 26.2, y1: BRONZE0, bay: 1.7, glass: TINT, mullion: { width: 0.06, depth: 0.06, surface: INK }, collide: false },
      0.06,
    );
    // Row of 9 crisp white upright wedge fins along the Business Link east face (04.jpg!)
    for (let i = 0; i < 9; i++) {
      const fv = 261.2 + i * 1.95;
      d.box(-330.7, fv - 0.12, -329.65, fv + 0.12, 26.2, BRONZE0, FIN_WHITE, { reach: 'always', collide: false });
    }
    // Continuous bronze mirror glass top floor crowning the east Business Link wing (04.jpg!)
    const bronzeEast = clean(H.rect(-338.8, 258.8, -330.0, 278.8));
    b.prism(bronzeEast, BRONZE0, BRONZE1, BRONZE_DARK, { top: DECK, reach: 'always', collide: true });
    glaze(
      b,
      bronzeEast,
      {
        y0: BRONZE0 + 0.08,
        y1: BRONZE1 - 0.1,
        bay: 1.5,
        glass: BRONZE_GLASS,
        mullion: { width: 0.07, depth: 0.08, surface: BRONZE_FRAME },
        transoms: [BRONZE0 + 1.45, BRONZE1 - 0.12],
        collide: false,
      },
      0.06,
    );

    // NE covered entry ramp with thin dark-grey metal canopy, recessed downlights & white ramp parapet (05.jpg)
    d.box(-341.0, 250.2, -330.0, 258.8, 23.6, 24.05, CANOPY_GREY, { reach: 'far', bottom: DARK_BAND, collide: false });
    // White square support column & white ramp parapet wall
    d.box(-331.4, 251.2, -330.8, 251.8, 19.5, 23.6, FIN_WHITE, { reach: 'mid', collide: true });
    d.box(-340.6, 250.2, -330.2, 250.7, 19.2, 21.4, FIN_WHITE, { reach: 'mid', collide: true });
    // Recessed ceiling downlight dots under the NE canopy
    for (const u of [-338.5, -335.5, -332.5]) {
      for (const v of [252.5, 255.8]) {
        d.bit(u - 0.14, v - 0.14, u + 0.14, v + 0.14, 23.48, 23.52, surf('sign', '#f4f3ea'), 'near');
      }
    }

    // Rooftop mechanical louvre penthouse
    d.bit(-381.5, 250, -379, 252, 32.6, 33.6, surf('louvre', '#bdbab5'), 'mid');

    // --- 4. West Face Exact Black Block Capitals `HON SUI SEN / MEMORIAL LIBRARY` (06.jpg) ---
    const say = (t: string, v: number, y: number) =>
      d.text(t, -398.32, v, y, [0, 1], 0.68, INK, { depth: 0.16, reach: 'far', spacing: 1.08 });
    say('HON SUI SEN', 252.8, CUBE - 1.5);
    say('MEMORIAL LIBRARY', 251.3, CUBE - 2.45);

    grounds(b, d);
  },
});

function entrance(b: Builder, d: Draft) {
  // hssml-01: six frameless lights with a name bar, three tiled steps up, checkerboard floor.
  const u = -382,
    y = PLAZA + 0.45,
    v0 = 234.4,
    v1 = 243.4;
  for (let i = 0; i < 3; i++)
    d.box(u - 2.2 + i * 0.4, v0 - 0.4, -375, v1 + 0.2, PLAZA - 0.5, PLAZA + (i + 1) * 0.15, TILE, {
      reach: 'near',
      collide: true,
    });
  clearFront(b, H.at(u, v0), H.at(u, v1), {
    y0: y,
    y1: SOFFIT,
    bay: 1.5,
    frame: STEEL,
    size: 0.05,
    transoms: [y + 2.55, y + 2.9],
    gaps: [[3, 6]],
    head: 2.5,
  });
  d.bit(u - 0.12, v0, u - 0.02, v1, y + 2.55, y + 2.92, surf('render', '#d8d2c4'));
  d.text('HON SUI SEN MEMORIAL LIBRARY', u - 0.14, v0 + 2, y + 2.64, [0, 1], 0.25, surf('render', '#5a3d2c'), {
    font: 'optimer_bold',
    depth: 0.03,
    reach: 'near',
    spacing: 1.05,
  });
  d.bit(-375.2, v0, -375.05, v1, y, SOFFIT, surf('render', '#d9d0b4'));
  d.box(-378.6, v0 + 2, -377.9, v0 + 6.4, y, y + 1.05, surf('timber', '#a56a35'), { collide: true });
  for (const v of [235.6, 238.8, 242])
    d.bit(-381, v - 0.6, -376, v + 0.6, SOFFIT - 0.12, SOFFIT - 0.02, surf('sign', '#f4f3ea'));
  for (const v of [v0 - 0.5, v1 + 0.02])
    d.box(u - 1.2, v, u + 0.4, v + 0.5, PLAZA - 1, SOFFIT, GRANITE, { reach: 'mid', collide: true });
  for (let i = 0; i < 9; i++)
    for (let k = 0; k < 13; k++)
      if ((i + k) % 2)
        d.bit(-396 + i * 1.3, 230.5 + k * 1.25, -394.7 + i * 1.3, 231.75 + k * 1.25, PLAZA - 0.12, PLAZA - 0.06, k % 3 ? TILE2 : TILE);
}

function grounds(b: Builder, d: Draft) {
  for (const [u, v] of [
    [-401, 242.5],
    [-401.6, 257.5],
  ] as const)
    lamp(b, u, v);
  const HEDGE = surf('hedge', '#3f5a2b');
  d.box(-405.6, 232, -404.4, 251, PLAZA - 1.2, PLAZA + 0.9, HEDGE, { reach: 'far', collide: true });
  d.box(-404.6, 252.5, -403.4, 266, PLAZA - 1.6, PLAZA + 0.8, HEDGE, { reach: 'far', collide: true });
  b.planting(H.ring([[-403.4, 236], [-402, 236], [-402, 243], [-403.4, 243]]), { size: 0.9, density: 1 });
  for (const [u, v] of [
    [-409, 236],
    [-408, 268],
  ] as const) {
    const p = H.at(u, v);
    b.tree({ x: p[0], z: p[1], radius: 3, species: 'palm' });
  }

  // West white retaining wall & twin fat turquoise chilled-water pipes climbing the bank (06.jpg!)
  d.box(-405.2, 226.0, -404.5, 233.5, PLAZA - 2.6, PLAZA + 0.4, FIN_WHITE, { reach: 'mid', collide: true });
  for (const dv of [0, 0.72]) {
    const pBot = H.p3(-405.4, 228.5 + dv, PLAZA - 2.4);
    const pTop = H.p3(-405.4, 228.5 + dv, PLAZA + 0.65);
    const pSlope = H.p3(-399.0, 228.5 + dv, PLAZA + 3.2);
    strut(b, pBot, pTop, 0.42, 0.42, PIPE_TEAL, 'mid');
    strut(b, pTop, pSlope, 0.42, 0.42, PIPE_TEAL, 'mid');
  }

  // Row of clipped rounded egg-shaped bushes along the east Business Link verge (03.jpg, 04.jpg)
  b.planting(
    H.ring([
      [-328.0, 264.0],
      [-324.5, 264.0],
      [-324.5, 289.0],
      [-328.0, 289.0],
    ]),
    { size: 1.5, density: 1.3 },
  );
}

function lamp(b: Builder, u: number, v: number) {
  const y = PLAZA - 0.6;
  [
    [0, 0, 4.9],
    [-0.25, 0.55, 4.1],
    [0.25, -0.55, 4.1],
  ].forEach(([du, dv, h]) => {
    const p = H.at(u + du!, v + dv!);
    const f = H.at(u + du! * 0.4, v + dv! * 0.4);
    b.column(f[0], f[1], 0.05, y, y + h!, STEEL, 'mid');
    for (const [r, a, c] of [
      [0.2, -0.32, -0.2],
      [0.3, -0.2, 0.16],
      [0.2, 0.16, 0.28],
    ] as const)
      b.column(p[0], p[1], r, y + h! + a, y + h! + c, GLOBE, 'near');
  });
}
