import { clean, defineBuilding, surf, type Builder, type P3 } from '../../bake/builder.ts';
import { Draft, Frame, strut, wall } from './kit.ts';

/** Plan frame: u runs along the road front, +v faces Lower Kent Ridge Road. */
const C = new Frame(19.5);
const PITCH = 0.82;
const CREAM = surf('render', '#dedbd0'),
  TILE = surf('rooftile', '#9c6450'),
  RIDGE = surf('rooftile', '#8f5140'),
  TRUSS = surf('timber', '#2f2621'),
  TYMPANUM = surf('render', '#cfccc0'),
  BRICK = surf('brick', '#7a483a'),
  GLASS = surf('glass', '#2e3432'),
  HEDGE = surf('hedge', '#3d5a29');

/** Rows of parallel gables: u from, u to, count, back and front (road side) ends, eaves. */
const ROWS: [u0: number, u1: number, n: number, v0: number, v1: number, eave: number][] = [
  [-81.3, -57.1, 4, -268.9, -239.8, 17.9],
  [-92.6, -81.3, 2, -272.2, -251.5, 19.4],
  [-103.9, -92.6, 2, -285.2, -244, 20.2],
  [-121.2, -103.9, 3, -273.5, -253.7, 20.8],
  [-93, -62.9, 5, -283.2, -272, 18],
];

export default defineBuilding({
  id: 'university-health-centre',
  replaces: ['w54583487'],
  sources: [
    'dossiers/central/uhc-01.jpg: tiled gables side by side along the road, dark trusses in cream gable ends, white frame with brick infill, hedge, banner, notice board',
    'OSM w54583487 footprint; the road lies on its south side, so the photo looks north-west',
  ],
  guesses: ['six metre gables: the front of 24 m shows four', 'roofs behind the front row run through to the back of each block', 'eaves 6 m above the lower ground, set from two storeys'],
  clearTrees: [C.ring([[-80, -238], [-46, -238], [-46, -207], [-62, -207]])],
  build(b, s) {
    const d = new Draft(b, C);
    for (const [u0, u1, n, v0, v1, eave] of ROWS) {
      const w = (u1 - u0) / n,
        ring = clean(C.rect(u0, v0, u1, v1)),
        low = Math.min(eave - 6.5, ...ring.map((p) => s.ground(p[0], p[1])));
      b.prism(ring, low - 1, eave - 6.4, BRICK);
      ring.forEach((p, i) =>
        wall(b, p, ring[(i + 1) % 4]!, eave - 6.4, 2, 3.2, eave, {
          kind: 'ribbon', wall: CREAM, glass: GLASS, bay: w / 3, sill: 1.25, head: 2.75, reveal: 0.5, spandrel: BRICK,
          mullion: { width: 0.09, depth: 0.05, surface: TRUSS }, fins: { every: 3, depth: 0.12, width: 0.4, surface: CREAM },
          ledge: { depth: 0.5, thick: 0.42, at: 0, surface: CREAM }, endPier: 0.3,
        }),
      );
      b.prism(ring, eave - 0.4, eave, CREAM);
      for (let i = 0; i < n; i++) gable(b, u0 + (i + 0.5) * w, w / 2, v0, v1, eave);
    }
    roadside(b, d, s.ground);
  },
});

function gable(b: Builder, u: number, half: number, v0: number, v1: number, eave: number) {
  const over = 1.3,
    drop = 0.25,
    top = eave + 0.35 + half * PITCH,
    p = (du: number, v: number, y: number): P3 => C.p3(u + du, v, y);
  const [a, z] = [v0 - over, v1 + over];
  for (const k of [-1, 1]) {
    const n: P3 = [C.u[0] * k * PITCH, 1, C.u[1] * k * PITCH],
      L = Math.hypot(...n),
      N: P3 = [n[0] / L, n[1] / L, n[2] / L],
      foot = half + drop,
      y = top - foot * PITCH;
    b.face([p(0, a, top), p(k * foot, a, y), p(k * foot, z, y), p(0, z, top)], N, TILE, 'always');
    b.face([p(0, a, top - 0.14), p(k * foot, a, y - 0.14), p(k * foot, z, y - 0.14), p(0, z, top - 0.14)], [-N[0], -N[1], -N[2]], TRUSS, 'mid');
    for (const [e, v] of [[1, z], [-1, a]] as const) {
      b.face([p(0, v, top + 0.05), p(k * foot, v, y + 0.05), p(k * foot, v, y - 0.3), p(0, v, top - 0.3)], [C.v[0] * e, 0, C.v[1] * e], TRUSS, 'far');
      const w = e > 0 ? v1 : v0;
      b.face([p(0, w, top - 0.2), p(k * half, w, eave), p(0, w, eave)], [C.v[0] * e, 0, C.v[1] * e], TYMPANUM, 'far');
      // King post and struts of the truss stand proud of the recessed gable end.
      const f = w + e * 0.7;
      strut(b, p(0, f, eave + 0.55), p(k * half * 0.5, f, top - half * 0.5 * PITCH - 0.2), 0.14, 0.18, TRUSS, 'mid');
      if (k > 0) {
        strut(b, p(0, f, eave), p(0, f, top - 0.2), 0.16, 0.16, TRUSS, 'mid');
        strut(b, p(-half, f, eave + 0.45), p(half, f, eave + 0.45), 0.16, 0.2, TRUSS, 'mid');
      }
    }
  }
  strut(b, p(0, a, top + 0.03), p(0, z, top + 0.03), 0.3, 0.12, RIDGE, 'mid');
}

function roadside(b: Builder, d: Draft, ground: (x: number, z: number) => number) {
  // The hedge follows the road, so it is cut to the ground every three metres.
  for (let u = -100; u < -56; u += 3) {
    const v = u < -84 ? -238.6 + (u + 84) * 0.05 : -236.6 + (u + 84) * 0.02,
      y = ground(...C.at(u + 1.5, v));
    d.box(u, v - 0.7, u + 3.02, v + 0.7, y - 0.4, y + 2.2, HEDGE, { reach: 'far', collide: true });
  }
  const y = ground(...C.at(-62, -235.2)),
    WHITE = surf('render', '#eceeee'),
    NAVY = surf('render', '#1c2f63'),
    POST = surf('metal', '#a9adad');
  for (const u of [-64.6, -59.4]) d.box(u - 0.05, -235.3, u + 0.05, -235.2, y - 0.3, y + 2.5, POST, { reach: 'mid', collide: true });
  d.bit(-64.4, -235.28, -59.6, -235.22, y + 0.9, y + 2.4, WHITE, 'mid');
  d.text('UNIVERSITY HEALTH CENTRE', -64.2, -235.17, y + 1.72, [1, 0], 0.185, NAVY, { depth: 0.02, reach: 'mid', spacing: 0.94 });
  d.text('Skills to Heal, Heart to Care', -62.4, -235.17, y + 1.45, [1, 0], 0.13, NAVY, { font: 'optimer_regular', depth: 0.02, reach: 'near' });
  const s = ground(...C.at(-74, -235));
  d.box(-74.5, -235.3, -74.4, -235.2, s - 0.2, s + 2.3, POST, { reach: 'near', collide: true });
  d.bit(-75.3, -235.22, -73.6, -235.16, s + 1.1, s + 2.4, surf('sign', '#1d3f66'));
}
