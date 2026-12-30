import { hash, surf, type Builder, type P2, type Surface } from '../../bake/builder.ts';
import { Draft, books, clearFront } from './kit.ts';
import { BAFFLE, BAFFLE_VOID, BLACK, CEIL, FRAME, GLASS_V, GRID_U, L1, LIB, PAINT, SOFFIT, STEEL, WHITE, WOOD, ceiling } from './library-plan.ts';

/**
 * Central Library Level 1, laid out from the CL map 2024 (page 2) and 2021–2024 revamp photos. Along the Forum glass a
 * concourse runs from the Kent Ridge Crescent door to the park door under the glowing BookBridge. North of it lies the
 * study floor, with the gates to Staircase 6 and the lifts, service desk, CALR rooms, Co-op and Anna's x Union cafe.
 */
const CARPET = surf('membrane', '#8c8276'),
  VINYL = surf('paver', '#d4c3a3'),
  TILE = surf('paver', '#b3aca0'),
  LAMP = surf('sign', '#fffdf8'),
  WARM_GLOW = surf('sign', '#f0c478'),
  GREEN = surf('metal', '#23573b'),
  OAK = surf('timber', '#c89b62'),
  WALNUT = surf('timber', '#563928'),
  YELLOW = surf('render', '#e9b80f'),
  ORANGE = surf('render', '#e07a1f'),
  SOFA_RED = surf('render', '#bf0a0e'),
  SOFA_DARK = surf('render', '#353a42'),
  SOFA_LIGHT = surf('render', '#a5aeb8'),
  MAGENTA = surf('render', '#7a1f4c'),
  PURPLE = surf('render', '#4b3a8c'),
  PINK = surf('render', '#d47c86'),
  BOOTH_FELT = surf('render', '#9b7142'),
  BOOTH_IN = surf('render', '#b8b6b0'),
  TABLE = surf('render', '#4b433b'),
  GLASS = surf('glass', '#93a7a8'),
  INK = surf('render', '#2c2d30');
/** Inside faces: [u0, v0, u1, v1] of each room that makes up the floor. */
const HALL = [-360.4, 99.7, -325.3, 125],
  KRC = [-376.4, 118.2, -360.4, 125],
  NORTH = [-349.6, 47.6, -325.3, 99.7],
  EAST = [-325.3, 53, -308.6, 120],
  RBR = [-367.6, 68.4, -349.6, 82.4],
  WASH = [-364, 90.2, -349.6, 98.9];
type Box4 = number[];
const inBox = (r: Box4, u: number, v: number, m = 0) => u > r[0] + m && u < r[2] - m && v > r[1] + m && v < r[3] - m;

export function levelOne(b: Builder, d: Draft) {
  const rooms = [HALL, KRC, NORTH, EAST, RBR, WASH];
  for (const r of rooms) {
    const deep = r === KRC;
    d.box(r[0], r[1], r[2], r[3], L1 - 0.3, L1, r === EAST ? TILE : CARPET, { reach: 'mid', collide: false });
    b.floor(LIB.rect(r[0], r[1], r[2], r[3]), L1);
    if (!deep) ceiling(b, LIB.rect(r[0], r[1], r[2], Math.min(r[3], 117.6)), CEIL, PAINT, undefined, 'mid');
  }
  // Behind the glass the hall is two storeys high under dense white metal baffles & linear lights (04.jpg, 09.jpg, 11.jpg).
  ceiling(b, LIB.rect(-376.4, 117.5, -325.3, GLASS_V), SOFFIT - 0.02, BAFFLE_VOID, [0.95, 0.3, 0], 'mid');
  d.box(-376.8, 117.2, -323.2, 121.6, SOFFIT, SOFFIT + 0.3, WHITE, { reach: 'always' });
  for (let u = -376; u < -325.5; u += 0.48) d.bit(u, 117.6, u + 0.08, GLASS_V - 0.05, SOFFIT - 0.28, SOFFIT - 0.06, BAFFLE);
  for (let u = -372; u < -327; u += 4.8) d.bit(u, 119.8, u + 0.1, GLASS_V - 0.4, SOFFIT - 0.32, SOFFIT - 0.27, LAMP);
  d.bit(-360.6, 117.35, -325.2, 117.6, CEIL, SOFFIT, PAINT, 'mid');

  const wall = (u0: number, v0: number, u1: number, v1: number, y1 = CEIL, y0 = L1, s: Surface = PAINT) =>
    d.box(u0, v0, u1, v1, y0, y1, s, { reach: 'mid', collide: true });
  // Outer walls, inside faces.
  wall(-376.8, 118, -360.4, 118.3, SOFFIT);
  for (const [v0, v1] of [[118, 119.8], [122.8, 125]]) wall(-376.7, v0, -376.4, v1, SOFFIT);
  wall(-376.7, 119.8, -376.4, 122.8, SOFFIT, L1 + 2.7);
  wall(-360.8, 99.3, -360.4, 118.3);
  wall(-360.6, 99.3, -349.6, 99.7);
  wall(-349.9, 47.3, -349.6, 76);
  wall(-349.9, 80, -349.6, 91.5);
  wall(-349.9, 97.2, -349.6, 99.7);
  wall(-349.9, 47.3, -308.6, 47.6);
  wall(-308.6, 47.3, -308.3, 116);
  wall(-367.9, 68.1, -367.6, 82.7);
  wall(-367.9, 68.1, -349.6, 68.4);
  wall(-367.9, 82.4, -349.6, 82.7);
  wall(-364.3, 89.9, -364, 99);
  wall(-364, 89.9, -349.6, 90.2);
  wall(-364, 98.9, -349.6, 99.2);

  const sign = (t: string, u: number, v: number, y: number, along: P2, h: number, s: Surface = INK) =>
    d.text(t, u, v, y, along, h * 1.4, s, { reach: 'near', depth: 0.02 });
  const hang = (t: string, u: number, v: number, w: number) => {
    d.bit(u - w / 2, v - 0.03, u + w / 2, v + 0.03, CEIL - 0.7, CEIL - 0.35, INK);
    sign(t, u - w / 2 + 0.18, v + 0.04, CEIL - 0.61, [1, 0], 0.16, LAMP);
    sign(t, u + w / 2 - 0.18, v - 0.04, CEIL - 0.61, [-1, 0], 0.16, LAMP);
  };

  // --- BookBridge: full-storey glowing amber timber-shelved box framed in dark charcoal steel, hung cleanly in front of the Level 3 beam so it glows right through the upper entrance glass (04.jpg, 09.jpg, 11.jpg).
  wall(-363, 119.5, -325.5, 122.4, L1 + 3.48, L1 + 2.85, surf('render', '#24272b'));
  // White baffle soffit & linear white lights on underside of the BookBridge (09.jpg)
  for (let v = 119.6; v < 122.3; v += 0.32) d.bit(-362.8, v, -325.7, v + 0.07, L1 + 2.74, L1 + 2.85, BAFFLE);
  for (let u = -360; u < -328; u += 5.5) d.bit(u, 120.8, u + 2.8, 120.92, L1 + 2.7, L1 + 2.74, LAMP);
  // Glowing warm amber backlit timber shelving & dark steel mullions filling the upper glass (04.jpg, 09.jpg, 11.jpg)
  d.bit(-362.8, 121.45, -325.7, 121.62, L1 + 3.48, SOFFIT - 0.16, WARM_GLOW, 'far');
  for (let r = 0; r <= 5; r++) d.bit(-362.8, 121.62, -325.7, 122.28, L1 + 3.5 + r * 0.43, L1 + 3.57 + r * 0.43, WOOD, 'mid');
  for (let u = -362.8; u <= -325.7; u += 1.55) {
    d.bit(u - 0.05, 121.62, u + 0.05, 122.3, L1 + 3.5, SOFFIT - 0.2, WOOD, 'mid');
    d.bit(u - 0.04, 122.32, u + 0.04, 122.42, L1 + 3.48, SOFFIT - 0.12, BLACK, 'mid');
  }
  d.bit(-363, 122.3, -325.5, 122.44, SOFFIT - 0.22, SOFFIT - 0.08, BLACK, 'mid');
  bookRow(b, [-325.8, 122.2], [-362.6, 122.2], L1 + 3.58, 5, 0.43, 0.35);

  // Curved sculptural modular sofas & timber stump stools in the double-height entrance hall (05.jpg, 09.jpg).
  // Bright red curved sofa & ottomans near the west glass bay (05.jpg)
  for (let i = 0; i < 6; i++) {
    const u = -368.5 + i * 1.15,
      v = 122.4 - Math.sin((i / 5) * Math.PI) * 1.1;
    d.box(u - 0.56, v - 0.45, u + 0.56, v + 0.45, L1, L1 + 0.44, SOFA_RED, { reach: 'near', collide: true });
    d.bit(u - 0.56, v + 0.24, u + 0.56, v + 0.45, L1 + 0.44, L1 + 0.82, SOFA_RED);
  }
  d.box(-365.4, 120.2, -364.3, 121.0, L1, L1 + 0.4, surf('render', '#2d7a46'), { reach: 'near', collide: true });
  d.box(-363.8, 120.4, -362.8, 121.2, L1, L1 + 0.4, WALNUT, { reach: 'near', collide: true });
  // Serpentine grey-blue & charcoal modular sofa + round timber stump stools under the BookBridge, clear of entrance doorways (09.jpg)
  for (let i = 0; i < 6; i++) {
    const u = -332.4 + i * 1.05,
      v = 122.1 + Math.sin((i / 5) * Math.PI * 1.4) * 0.65;
    d.box(u - 0.5, v - 0.45, u + 0.5, v + 0.45, L1, L1 + 0.42, SOFA_DARK, { reach: 'near', collide: true });
    d.bit(u - 0.5, v - 0.18, u + 0.5, v + 0.18, L1 + 0.42, L1 + 0.76, SOFA_LIGHT);
  }
  for (const [su, sv] of [[-334.0, 121.2], [-333.2, 120.2], [-326.6, 121.0]] as const) {
    const p = LIB.at(su, sv);
    b.column(p[0], p[1], 0.28, L1, L1 + 0.44, OAK, 'near');
  }

  // --- Kent Ridge Crescent end: art space, book drop outside, piano by the glass.
  sign('COMMUNITY ART SPACE', -371.2, 118.34, L1 + 3.1, [1, 0], 0.2);
  ['#b7583a', '#3f7f9e', '#cfa841'].forEach((c, i) => {
    d.bit(-374.4 + i * 4.2, 118.3, -372 + i * 4.2, 118.36, L1 + 1, L1 + 2.5, INK);
    d.bit(-374.3 + i * 4.2, 118.36, -372.1 + i * 4.2, 118.38, L1 + 1.1, L1 + 2.4, surf('render', c));
  });
  d.box(-377.4, 124, -376.8, 125, L1, L1 + 1.3, surf('render', '#55606b'), { collide: true });
  d.text('BOOK DROP', -377.42, 124.05, L1 + 0.8, [0, 1], 0.13, LAMP, { reach: 'near', depth: 0.02 });
  d.box(-358.2, 123.4, -356.7, 124, L1, L1 + 1.24, BLACK, { collide: true });
  d.bit(-358.15, 123.1, -356.75, 123.4, L1 + 0.7, L1 + 0.76, WHITE);
  d.bit(-357.9, 122.2, -357, 122.55, L1, L1 + 0.5, BLACK);

  // --- Staircase 6, lifts, gates and the curved glass that fences them off.
  wall(-357, 101.2, -351.4, 108.4);
  d.bit(-351.4, 102.4, -351.36, 103.9, L1, L1 + 2.2, YELLOW);
  d.bit(-351.4, 101.2, -351.36, 108.4, L1 + 2.45, L1 + 2.6, YELLOW);
  sign('6', -351.34, 105.2, L1 + 1.2, [0, -1], 0.9, YELLOW);
  sign('STAIRCASE 6', -351.34, 107.6, L1 + 2.75, [0, -1], 0.22);
  for (const v of [108.9, 111.6]) {
    d.bit(-360.4, v, -360.3, v + 1.4, L1, L1 + 2.35, STEEL);
    d.bit(-360.3, v + 0.69, -360.28, v + 0.71, L1, L1 + 2.3, BLACK);
  }
  sign('LIFT LOBBY', -360.36, 112.4, L1 + 2.6, [0, -1], 0.22);
  const arc = Array.from({ length: 9 }, (_, i): P2 => {
    const a = (i / 8) * (Math.PI / 2);
    return [-349.3 + 3 * Math.cos(a), 113 + 3 * Math.sin(a)];
  });
  const fence: P2[] = [[-346.3, 104.6], ...arc, [-360.4, 116]];
  glassFence(d, fence, 2.4);
  glassFence(d, [[-346.3, 99.7], [-351.4, 99.7]], 2.4);
  for (let k = 0; k <= 4; k++) gate(d, -346.3, 100.2 + k * 1.05);
  d.bit(-347, 99.6, -345.6, 104.7, L1, L1 + 0.012, INK);

  // Service desk just north of the gates.
  d.box(-351, 94.4, -346.4, 95.2, L1, L1 + 1.08, WHITE, { collide: true });
  d.bit(-351.1, 94.35, -346.3, 95.3, L1 + 1.08, L1 + 1.13, OAK);
  d.bit(-351, 94.6, -346.4, 95, L1 + 2.5, L1 + 2.85, ORANGE);
  sign('SERVICE DESK', -350.2, 95.02, L1 + 2.58, [1, 0], 0.2, LAMP);
  for (const u of [-349.9, -348.6, -347.3]) d.bit(u - 0.28, 94.55, u + 0.28, 94.6, L1 + 1.17, L1 + 1.55, BLACK);

  // Restrooms and water dispensers.
  wall(-364, 90.2, -354, 96.6);
  for (const v of [91.4, 94]) d.bit(-354, v, -353.95, v + 1.3, L1, L1 + 2.2, surf('render', '#6f7f8c'));
  sign('RESTROOMS', -353.94, 95.9, L1 + 2.5, [0, -1], 0.2);
  for (const u of [-357.4, -356.3]) d.box(u, 96.6, u + 0.7, 97.1, L1, L1 + 1.4, STEEL, { collide: true });

  // --- Reserved Books & Readings.
  for (let u = -365.6; u < -353; u += 2.05) shelf(d, u, 69.6, 80.6);
  gate(d, -349.75, 76.4);
  gate(d, -349.75, 78);
  gate(d, -349.75, 79.6);
  sign('RESERVED BOOKS & READINGS', -349.56, 84.8, L1 + 2.7, [0, -1], 0.2);

  // --- Collaboration and Active Learning Room: two rooms, a door each.
  const front: [number, number][] = [[-349.6, -348.4], [-347, -338.4], [-337, -329.5]];
  for (const [a, c] of front) {
    wall(a, 58.4, c, 58.6, L1 + 0.95);
    wall(a, 58.4, c, 58.6, CEIL, L1 + 2.5);
    d.bit(a, 58.46, c, 58.54, L1 + 0.95, L1 + 2.5, GLASS);
  }
  for (const u of [-348.4, -338.4]) d.bit(u, 58.4, u + 1.4, 58.6, L1 + 2.3, CEIL, PAINT);
  wall(-339.8, 47.6, -339.6, 58.4);
  wall(-329.6, 47.6, -329.4, 77);
  for (const [a, m] of [[-349.6, PURPLE], [-339.6, MAGENTA]] as const) {
    let k = 0;
    for (const v of [55.6, 52.6, 49.8]) for (const u of [a + 2.2, a + 5, a + 7.8]) if (k++ < 5) study(d, u, v, m);
    for (const v of [50, 54]) d.bit(a + 9.62, v, a + 9.7, v + 1.6, L1 + 1.2, L1 + 2.1, BLACK);
  }
  hang('COLLABORATIVE & ACTIVE LEARNING ROOM', -339.6, 60.2, 5.6);

  // --- NUS Co-op, open to the floor through a wide gap.
  wall(-329.6, 86, -329.4, 94.1);
  d.bit(-329.6, 77, -329.4, 86, L1 + 2.7, CEIL, PAINT, 'mid');
  sign('NUS CO-OP', -329.64, 80, L1 + 2.83, [0, 1], 0.36, surf('sign', '#003d7c'));
  wall(-329.6, 94, -308.6, 94.2);
  wall(-329.6, 59.9, -308.6, 60.1);
  const goods = ['#d9d2c0', '#1d3d73', '#e2761b', '#7a1f24', '#3b6e8f', '#e4bf47'].map((c) => surf('render', c));
  for (const v of [60.6, 66.5, 71.5, 76.5, 89]) {
    d.box(-326, v - 0.4, -312, v + 0.4, L1, L1 + 1.5, WHITE, { collide: true });
    for (let r = 0; r < 3; r++)
      for (let u = -325.9, k = 0; u < -313; u += 1.3, k++)
        d.bit(u, v - 0.44, u + 1.15, v + 0.44, L1 + 0.3 + r * 0.4, L1 + 0.55 + r * 0.4, goods[Math.floor(hash(u, v, r) * 6)]);
  }
  d.box(-327.8, 87.2, -326.9, 91, L1, L1 + 1.05, WHITE, { collide: true });

  cafe(b, d, wall, hang);

  // --- Study floor: magenta timber-frame armchairs & purple tub chairs (06.jpg) + brown felt study booths (07.jpg) + pink tub chairs (08.jpg).
  let k = 0;
  for (let v = 64; v < 115; v += 3.6)
    for (const u of [-346.4, -343.5, -338.5, -335.2]) {
      k++;
      if (inBox([-352, 91, -344, 118], u, v) || (u > -334.5 && v > 74 && v < 89) || GRID_U.some((g) => Math.abs(g - u) < 1.7 && near(v) < 1.7)) continue;
      if (v < 76 && u < -341) {
        feltBooth(d, u, v);
      } else {
        study(d, u, v, k % 5 === 0 ? PINK : (k * 7) % 5 < 2 ? MAGENTA : PURPLE);
      }
    }
  // Square columns with a timber band at desk height.
  for (const u of GRID_U)
    for (let v = 117.5 - 7.6; v > 50; v -= 7.6) {
      if (![NORTH, HALL, EAST, RBR].some((r) => inBox(r, u, v, 0.8)) || inBox([-358, 100, -350, 110], u, v) || Math.abs(v - 94.1) < 0.6) continue;
      d.box(u - 0.45, v - 0.45, u + 0.45, v + 0.45, L1, CEIL, WHITE, { reach: 'mid', collide: true });
      d.bit(u - 0.5, v - 0.5, u + 0.5, v + 0.5, L1 + 0.75, L1 + 1, OAK);
    }
  // Long light panels.
  for (const r of rooms.filter((x) => x !== KRC))
    for (let v = r[1] + 1.4; v < Math.min(r[3], 117) - 1.4; v += 3.4)
      for (let u = r[0] + 1.6; u < r[2] - 2.4; u += 4.2) ceiling(b, LIB.rect(u, v, u + 2.4, v + 0.55), CEIL - 0.03, LAMP);
  // Green exit signs where the CL map marks them: park door, two Forum doors, Kent Ridge Crescent door, Staircase 6, RBR.
  const EXIT = surf('sign', '#0f8a43');
  const exit = (u: number, v: number, along: P2, y = L1 + 2.85) => {
    const back: P2 = [along[1], -along[0]];
    d.box(u - 0.3 * Math.abs(along[0]) - 0.03 * Math.abs(along[1]), v - 0.3 * Math.abs(along[1]) - 0.03 * Math.abs(along[0]), u + 0.3 * Math.abs(along[0]) + 0.03 * Math.abs(along[1]), v + 0.3 * Math.abs(along[1]) + 0.03 * Math.abs(along[0]), y, y + 0.24, EXIT, { reach: 'near' });
    sign('EXIT', u - along[0] * 0.2 - back[0] * 0.035, v - along[1] * 0.2 - back[1] * 0.035, y + 0.05, along, 0.11, LAMP);
  };
  exit(-325.35, 120.5, [0, 1]);
  for (const i of [4, 5]) exit(GRID_U[i] + 4, 124.8, [-1, 0]);
  exit(-376.3, 121.3, [0, -1]);
  exit(-351.3, 103.15, [0, -1], L1 + 2.95);
  exit(-367.5, 79.5, [0, -1]);
  // Photo booth inside the glass, and the park door at the east end.
  const [pu, pv] = LIB.inv([-356.9, 5.69]);
  d.box(pu - 0.5, pv - 2.4, pu + 0.5, pv - 0.8, L1, L1 + 2, surf('render', '#2f3e63'), { collide: true });
  clearFront(b, LIB.at(-325.2, 117.5), LIB.at(-325.2, 125), { y0: L1, y1: SOFFIT, bay: 1.5, frame: FRAME, size: 0.1, transoms: [L1 + 2.7], gaps: [[1.5, 4.5]], head: 2.7 });
  d.text('CENTRAL LIBRARY', -325, 122.4, L1 + 2.95, [0, -1], 0.34, LAMP, { reach: 'mid', depth: 0.03 });
}
const near = (v: number) => {
  const m = (((v - 117.5) % 7.6) + 7.6) % 7.6;
  return Math.min(m, 7.6 - m);
};
type WallFn = (u0: number, v0: number, u1: number, v1: number, y1?: number, y0?: number, s?: Surface) => void;

/** Anna's x Union: the glazed east tip, with its own door to the garden side. */
function cafe(b: Builder, d: Draft, wall: WallFn, hang: (t: string, u: number, v: number, w: number) => void) {
  wall(-325.3, 94.2, -325.1, 117.5);
  const ESPRESSO = surf('render', '#6b4a32'),
    STONE = surf('render', '#e0dbd1');
  d.box(-324.6, 94.3, -311, 94.95, L1, L1 + 0.92, ESPRESSO, { collide: true });
  d.bit(-324.6, 94.3, -311, 94.98, L1 + 0.92, L1 + 0.96, STONE);
  for (const u of [-323.6, -322.2]) d.bit(u, 94.4, u + 0.75, 94.9, L1 + 0.96, L1 + 1.45, STEEL);
  d.box(-310.6, 94.3, -309.2, 95, L1, L1 + 2, surf('glass', '#8fb4c4'), { collide: true });
  d.box(-324.2, 96.7, -313.4, 97.4, L1, L1 + 1, ESPRESSO, { collide: true });
  d.bit(-324.25, 96.67, -313.35, 97.43, L1 + 1, L1 + 1.05, STONE);
  d.bit(-323, 96.75, -320.4, 97.35, L1 + 1.05, L1 + 1.45, surf('glass', '#c0a27c'));
  hang("ANNA'S x UNION", -318.8, 98.4, 3.4);
  for (let v = 101.5; v < 117; v += 2.9)
    for (let u = -322.6; u < -310; u += 3.1) {
      if (GRID_U.some((g) => Math.abs(g - u) < 1.3 && near(v) < 1.3)) continue;
      cafeTable(d, u, v);
    }
  for (let i = 0; i < 4; i++) cafeTable(d, -320.6 + i * 3.4, 123.6);
  // The tip's south and notch faces are glass; the door stands at its mapped node.
  const front = { y0: L1, y1: CEIL + 0.2, bay: 1.6, frame: FRAME, size: 0.09, transoms: [L1 + 2.6] };
  const door = LIB.inv([-335.72, 11.73])[0];
  clearFront(b, LIB.at(-307.8, 120.3), LIB.at(-317.4, 120.3), { ...front, gaps: [[-307.8 - door - 1, -307.8 - door + 1]] });
  clearFront(b, LIB.at(-317.4, 120.3), LIB.at(-317.4, 117.5), front);
  clearFront(b, LIB.at(-317.4, 117.5), LIB.at(-325.2, 117.5), front);
  clearFront(b, LIB.at(-307.9, 106), LIB.at(-307.8, 120.3), front);
  d.text("ANNA'S x UNION", -316.6, 120.4, L1 + 3.05, [1, 0], 0.45, surf('sign', '#f3efe4'), { reach: 'mid', depth: 0.05 });
  d.box(-323.4, 120.4, -307.2, 125.4, L1 + 3.55, L1 + 3.7, surf('metal', '#4a4f55'), { reach: 'far' });
  for (const u of [-322.6, -315.4, -308.2]) {
    const p = LIB.at(u, 125);
    b.column(p[0], p[1], 0.06, L1 - 0.3, L1 + 3.55, surf('metal', '#4a4f55'));
  }
}
function cafeTable(d: Draft, u: number, v: number) {
  d.box(u - 0.36, v - 0.36, u + 0.36, v + 0.36, L1 + 0.72, L1 + 0.76, OAK, { collide: false });
  d.bit(u - 0.05, v - 0.05, u + 0.05, v + 0.05, L1, L1 + 0.72, BLACK);
  d.b.barrier(LIB.rect(u - 0.36, v - 0.36, u + 0.36, v + 0.36), L1, L1 + 0.8, true);
  for (const s of [-1, 1]) {
    d.bit(u + s * 0.62 - 0.2, v - 0.21, u + s * 0.62 + 0.2, v + 0.21, L1 + 0.42, L1 + 0.46, TABLE);
    d.bit(u + s * 0.82 - 0.02, v - 0.21, u + s * 0.82 + 0.02, v + 0.21, L1 + 0.05, L1 + 0.86, TABLE);
  }
}
/** Square dark pedestal table with magenta/purple/pink armchairs framed in dark walnut timber (06.jpg, 08.jpg). */
function study(d: Draft, u: number, v: number, chair: Surface) {
  d.bit(u - 0.72, v - 0.55, u + 0.72, v + 0.55, L1 + 0.7, L1 + 0.75, TABLE);
  d.bit(u - 0.06, v - 0.06, u + 0.06, v + 0.06, L1, L1 + 0.7, BLACK);
  d.b.barrier(LIB.rect(u - 0.72, v - 0.55, u + 0.72, v + 0.55), L1, L1 + 0.8, true);
  for (const s of [-1, 1])
    for (const k of [-0.38, 0.38]) {
      const cv = v + s * 0.85;
      d.bit(u + k - 0.24, cv - 0.23, u + k + 0.24, cv + 0.23, L1 + 0.16, L1 + 0.44, chair);
      d.bit(u + k - 0.27, cv + s * 0.21 - 0.04, u + k + 0.27, cv + s * 0.21 + 0.04, L1 + 0.42, L1 + 0.82, WALNUT);
    }
}
/** Brown felt acoustic study booth with pale grey interior lining & pale oak desk (07.jpg). */
function feltBooth(d: Draft, u: number, v: number) {
  d.box(u - 0.85, v - 0.72, u + 0.85, v - 0.62, L1, L1 + 1.25, BOOTH_FELT, { reach: 'near', collide: true });
  d.bit(u - 0.85, v - 0.62, u - 0.75, v + 0.65, L1, L1 + 1.25, BOOTH_FELT);
  d.bit(u + 0.75, v - 0.62, u + 0.85, v + 0.65, L1, L1 + 1.25, BOOTH_FELT);
  d.bit(u - 0.75, v - 0.62, u + 0.75, v - 0.58, L1 + 0.76, L1 + 1.22, BOOTH_IN);
  d.bit(u - 0.72, v - 0.56, u + 0.72, v + 0.15, L1 + 0.7, L1 + 0.74, VINYL);
}
/** Double-sided green steel range with timber ends (ref_04). */
function shelf(d: Draft, u: number, v0: number, v1: number) {
  for (let r = 0; r <= 5; r++) d.bit(u - 0.3, v0, u + 0.3, v1, L1 + 0.1 + r * 0.38, L1 + 0.13 + r * 0.38, GREEN);
  d.bit(u - 0.03, v0, u + 0.03, v1, L1, L1 + 2.05, GREEN);
  for (const v of [v0, v1]) d.bit(u - 0.32, v - 0.03, u + 0.32, v + 0.03, L1, L1 + 2.12, OAK);
  d.b.barrier(LIB.rect(u - 0.3, v0, u + 0.3, v1), L1, L1 + 2.1, true);
  bookRow(d.b, [u + 0.24, v0 + 0.05], [u + 0.24, v1 - 0.05], L1 + 0.14, 5, 0.38);
  bookRow(d.b, [u - 0.24, v1 - 0.05], [u - 0.24, v0 + 0.05], L1 + 0.14, 5, 0.38);
}
const bookRow = (b: Builder, a: P2, c: P2, y: number, rows: number, pitch: number, run = 0.42) => books(b, LIB.at(...a), LIB.at(...c), y, rows, pitch, run);
/** Steel speed gate, people walking along u (clb-05). */
function gate(d: Draft, u: number, v: number) {
  d.box(u - 0.7, v - 0.12, u + 0.7, v + 0.12, L1, L1 + 1, STEEL, { collide: true });
  d.bit(u - 0.71, v - 0.13, u + 0.71, v + 0.13, L1 + 1, L1 + 1.03, surf('sign', '#4fa3e0'));
}
function glassFence(d: Draft, path: P2[], h: number) {
  const p = LIB.ring(path);
  for (let i = 0; i < path.length - 1; i++) {
    const [a, c] = [p[i], p[i + 1]],
      L = Math.hypot(c[0] - a[0], c[1] - a[1]),
      yaw = Math.atan2(c[1] - a[1], c[0] - a[0]);
    for (const [y, t] of [[0, 0.1], [h - 0.06, 0.06], [1, 0.12]]) d.b.box([(a[0] + c[0]) / 2, L1 + y, (a[1] + c[1]) / 2], [L, t, 0.05], y === 1 ? surf('render', '#bfcfcf') : STEEL, { yaw, reach: 'near' });
    d.b.box([a[0], L1, a[1]], [0.05, h, 0.05], STEEL, { yaw, reach: 'near' });
  }
  d.b.barrier(p, L1, L1 + h);
}
