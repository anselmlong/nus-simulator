import { clean, defineBuilding, surf, type Builder, type P2, type Surface } from '../../bake/builder.ts';
import { Draft, Frame, clearFront, glaze, wall } from './kit.ts';

/** Plan frame: -u is the front that carries the name, v runs south-west along it. */
const H = new Frame(-25);
const PLAZA = 18.4,
  SOFFIT = 22.6,
  BAND = 28.8,
  CUBE = 35,
  BACK = 36.4;
const GRANITE = surf('render', '#b9b2ab'),
  JOINT = surf('render', '#99928b'),
  DECK = surf('membrane', '#a9a7a0'),
  TINT = surf('glass', '#1f2220'),
  SOFFIT_WHITE = surf('render', '#b9b8b4'),
  BRONZE = surf('metal', '#6b4a38'),
  INK = surf('render', '#2f2c2a'),
  STEEL = surf('metal', '#a4abb0'),
  GLOBE = surf('render', '#c9bc86'),
  TILE = surf('paver', '#b39a92'),
  TILE2 = surf('paver', '#8f8d8c');

/** Granite block with its coursing: long joints every 0.6 m, drawn close up only. */
function cube(b: Builder, plan: readonly P2[], y0: number, y1: number, bottom: Surface | null = null) {
  const ring = clean(H.ring(plan));
  b.prism(ring, y0, y1, GRANITE, { top: DECK, ...(bottom ? { bottom } : {}) });
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]!,
      L = Math.hypot(q[0] - p[0], q[1] - p[1]),
      n: P2 = [(q[1] - p[1]) / L, -(q[0] - p[0]) / L];
    for (let y = y0 + 0.75; y < y1 - 0.2; y += 0.75)
      b.face(
        [[p[0] + n[0] * 0.015, y, p[1] + n[1] * 0.015], [q[0] + n[0] * 0.015, y, q[1] + n[1] * 0.015], [q[0] + n[0] * 0.015, y + 0.03, q[1] + n[1] * 0.015], [p[0] + n[0] * 0.015, y + 0.03, p[1] + n[1] * 0.015]],
        [n[0], 0, n[1]],
        JOINT,
        'near',
      );
  });
}
const box = (u0: number, v0: number, u1: number, v1: number): P2[] => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];

export default defineBuilding({
  id: 'hon-sui-sen-memorial-library',
  replaces: ['w54619685'],
  sources: [
    'dossiers/central/hssml-02.jpg to hssml-04.jpg: granite cubes, overhang, letters, lamps, hedge',
    'dossiers/central/hssml-01.jpg: glazed entrance, name bar, tiled steps and floor',
    'dossiers/biz/biz2-kv-01.jpg: upright bronze fins on the Business Link side',
    'OSM w54619685 footprint',
  ],
  guesses: [
    'the named cube is the 15.5 m wide block on the west side: only that part of the footprint fits its width, its neighbours and the lawn in front',
    'heights: front cube 13 m tall over a 4 m glazed floor, scaled from its width in hssml-03',
    'south and north walls, roof lights',
  ],
  grades: [
    { ring: H.ring([[-406, 233], [-374.5, 233], [-374.5, 264], [-406, 264]]), y: PLAZA - 0.1, falloff: 6 },
  ],
  paving: [H.ring([[-398, 226], [-376, 226], [-376, 247], [-398, 247]])],
  clearTrees: [H.ring([[-436, 238], [-390, 238], [-390, 268], [-436, 268]])],
  build(b) {
    const d = new Draft(b, H);
    cube(b, box(-398.2, 247, -386, 262.5), SOFFIT, CUBE, SOFFIT_WHITE);
    cube(b, box(-388.1, 262.4, -374, 272.8), 10, BACK);
    cube(b, box(-393.5, 272.8, -374, 288), 10, 27);
    d.box(-388.8, 262.3, -388, 262.7, PLAZA, CUBE, INK, { reach: 'mid' });
    cube(b, [[-393.3, 288], [-374, 288], [-374, 281], [-339, 281], [-339, 294], [-393.3, 294.6]], 10, 25.6);
    // Low band joining the cube to the wing on the left, over the entrance.
    cube(b, box(-391.4, 243.4, -375, 247.2), SOFFIT, BAND, SOFFIT_WHITE);
    cube(b, box(-381, 233.9, -375, 243.4), SOFFIT, BAND, SOFFIT_WHITE);
    cube(b, box(-375, 234, -357.7, 262.5), 17.5, 31.6);
    cube(b, box(-386, 247, -374, 262.5), SOFFIT, 32.6, SOFFIT_WHITE);
    cube(b, [[-374, 258.8], [-330.4, 258.8], [-330, 279], [-335.3, 279], [-335.3, 281.2], [-374, 281.2]], 17.5, 32.6);
    d.bit(-381.5, 250, -379, 252, 32.6, 33.6, surf('louvre', '#bdbab5'), 'mid');

    // Ground floor under the cube: dark glass set back, piers at the ends.
    for (const v of [247.3, 261.3]) d.box(-395.6, v, -394, v + 1, PLAZA - 1, SOFFIT, GRANITE, { reach: 'far', collide: true, occlude: true });
    const recess = clean(H.rect(-394.6, 248.3, -386, 261.3));
    b.prism(recess, PLAZA - 1, SOFFIT, INK);
    glaze(b, recess, { y0: PLAZA, y1: SOFFIT - 0.1, bay: 1.5, glass: TINT, mullion: { width: 0.05, depth: 0.04, surface: INK }, collide: false }, 0.05);
    entrance(b, d);

    // Business Link side: reading room window behind nine bronze fins.
    glaze(b, clean(H.rect(-334, 261.5, -329.9, 276.8)), { y0: 23.6, y1: 31, bay: 1.7, glass: TINT, collide: false }, 0.05);
    for (let i = 0; i < 9; i++) d.box(-329.9, 262.4 + i * 1.7, -329, 262.6 + i * 1.7, 23.4, 31.4, BRONZE, { reach: 'far' });
    wall(b, H.at(-339, 294), H.at(-393.3, 294.6), 12, 3, 4.2, 25.5, { kind: 'ribbon', wall: GRANITE, glass: TINT, bay: 1.6, sill: 1, head: 2.9, reveal: 0.4, endPier: 5 });

    const say = (t: string, v: number, y: number) =>
      d.text(t, -398.28, v, y, [0, 1], 0.46, INK, { depth: 0.16, reach: 'far', spacing: 1.08 });
    say('HON SUI SEN', 252.8, CUBE - 1.5);
    say('MEMORIAL LIBRARY', 251.4, CUBE - 2.4);
    grounds(b, d);
  },
});

function entrance(b: Builder, d: Draft) {
  // hssml-01: six frameless lights with a name bar, three tiled steps up, checkerboard floor.
  const u = -382,
    y = PLAZA + 0.45,
    v0 = 234.4,
    v1 = 243.4;
  for (let i = 0; i < 3; i++) d.box(u - 2.2 + i * 0.4, v0 - 0.4, -375, v1 + 0.2, PLAZA - 0.5, PLAZA + (i + 1) * 0.15, TILE, { reach: 'near', collide: true });
  clearFront(b, H.at(u, v0), H.at(u, v1), { y0: y, y1: SOFFIT, bay: 1.5, frame: STEEL, size: 0.05, transoms: [y + 2.55, y + 2.9], gaps: [[3, 6]], head: 2.5 });
  d.bit(u - 0.12, v0, u - 0.02, v1, y + 2.55, y + 2.92, surf('render', '#d8d2c4'));
  d.text('HON SUI SEN MEMORIAL LIBRARY', u - 0.14, v0 + 2, y + 2.64, [0, 1], 0.19, surf('render', '#5a3d2c'), { font: 'optimer_bold', depth: 0.03, reach: 'near', spacing: 1.05 });
  d.bit(-375.2, v0, -375.05, v1, y, SOFFIT, surf('render', '#d9d0b4'));
  d.box(-378.6, v0 + 2, -377.9, v0 + 6.4, y, y + 1.05, surf('timber', '#a56a35'), { collide: true });
  for (const v of [235.6, 238.8, 242]) d.bit(-381, v - 0.6, -376, v + 0.6, SOFFIT - 0.12, SOFFIT - 0.02, surf('sign', '#f4f3ea'));
  for (const v of [v0 - 0.5, v1 + 0.02]) d.box(u - 1.2, v, u + 0.4, v + 0.5, PLAZA - 1, SOFFIT, GRANITE, { reach: 'mid', collide: true });
  for (let i = 0; i < 9; i++)
    for (let k = 0; k < 13; k++) if ((i + k) % 2) d.bit(-396 + i * 1.3, 230.5 + k * 1.25, -394.7 + i * 1.3, 231.75 + k * 1.25, PLAZA - 0.12, PLAZA - 0.06, k % 3 ? TILE2 : TILE);
}

function grounds(b: Builder, d: Draft) {
  for (const [u, v] of [[-401, 242.5], [-401.6, 257.5]] as const) lamp(b, u, v);
  const HEDGE = surf('hedge', '#3f5a2b');
  d.box(-405.6, 232, -404.4, 251, PLAZA - 1.2, PLAZA + 0.9, HEDGE, { reach: 'far', collide: true });
  d.box(-404.6, 252.5, -403.4, 266, PLAZA - 1.6, PLAZA + 0.8, HEDGE, { reach: 'far', collide: true });
  b.planting(H.ring([[-403.4, 236], [-402, 236], [-402, 243], [-403.4, 243]]), { size: 0.9, density: 1 });
  for (const [u, v] of [[-409, 236], [-408, 268]] as const) {
    const p = H.at(u, v);
    b.tree({ x: p[0], z: p[1], radius: 3, species: 'palm' });
  }
}
function lamp(b: Builder, u: number, v: number) {
  const y = PLAZA - 0.6;
  [[0, 0, 4.9], [-0.25, 0.55, 4.1], [0.25, -0.55, 4.1]].forEach(([du, dv, h]) => {
    const p = H.at(u + du!, v + dv!);
    const f = H.at(u + du! * 0.4, v + dv! * 0.4);
    b.column(f[0], f[1], 0.05, y, y + h!, STEEL, 'mid');
    for (const [r, a, c] of [[0.2, -0.32, -0.2], [0.3, -0.2, 0.16], [0.2, 0.16, 0.28]] as const) b.column(p[0], p[1], r, y + h! + a, y + h! + c, GLOBE, 'near');
  });
}
