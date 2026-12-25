import { clean, defineBuilding, surf } from '../../bake/builder.ts';
import { Draft, Frame, sheet, wall } from './kit.ts';

const K = new Frame(41.5);
const [u0, v0, u1, v1] = [-127.2, 476.7, -88.5, 547.7];
const FLOOR = 21,
  EAVE = 28,
  RIDGE = 31.6;
const WHITE = surf('render', '#e0dcd2'),
  ROOF = surf('metal', '#8b8e8c'),
  SOFFIT = surf('render', '#cfc8ba'),
  GLASS = surf('glass', '#39423f'),
  FRAME = surf('timber', '#6e5a47');

export default defineBuilding({
  id: 'kent-ridge-guild-house',
  replaces: ['w858981035'],
  sources: ['dossiers/central/sfah-01.jpg, right edge: one wide shallow roof with deep pale eaves over an open glazed front', 'OSM w858981035 footprint, two levels'],
  guesses: ['ridge along the long side, wall layout, everything not on the Alumni House side'],
  build(b) {
    const d = new Draft(b, K),
      ring = clean(K.rect(u0 + 3.6, v0 + 4, u1 - 3.6, v1 - 4)),
      mid = (u0 + u1) / 2;
    b.prism(ring, 18.5, FLOOR, WHITE);
    ring.forEach((p, i) =>
      wall(b, p, ring[(i + 1) % 4]!, FLOOR, 2, 3.5, EAVE, {
        kind: 'ribbon', wall: WHITE, glass: GLASS, bay: 1.8, sill: 0.5, head: 3, reveal: 0.35,
        mullion: { width: 0.1, depth: 0.08, surface: FRAME }, fins: { every: 4, depth: 0.5, width: 0.4, surface: WHITE }, endPier: 1,
      }),
    );
    b.prism(ring, EAVE - 0.2, EAVE, SOFFIT);
    for (const [a, s] of [[u0 - 0.8, 0], [u1 + 0.8, 0]] as const) {
      sheet(b, [K.p3(mid, v0 - 1, RIDGE), K.p3(a, v0 - 1, EAVE), K.p3(a, v1 + 1, EAVE), K.p3(mid, v1 + 1, RIDGE)], ROOF);
      sheet(b, [K.p3(mid, v0 - 1, RIDGE - 0.4), K.p3(a, v0 - 1, EAVE - 0.4), K.p3(a, v1 + 1, EAVE - 0.4), K.p3(mid, v1 + 1, RIDGE - 0.4)], SOFFIT, 'far');
      const e = a < mid ? -1 : 1;
      b.face([K.p3(a, v0 - 1, EAVE - 0.4), K.p3(a, v1 + 1, EAVE - 0.4), K.p3(a, v1 + 1, EAVE), K.p3(a, v0 - 1, EAVE)], [K.u[0] * e, s, K.u[1] * e], WHITE);
      for (const [v, k] of [[v0 - 1, -1], [v1 + 1, 1]] as const) {
        b.face([K.p3(mid, v, RIDGE - 0.4), K.p3(a, v, EAVE - 0.4), K.p3(a, v, EAVE), K.p3(mid, v, RIDGE)], [K.v[0] * k, 0, K.v[1] * k], WHITE);
        const w = k < 0 ? v0 + 4 : v1 - 4,
          at = a < mid ? u0 + 3.6 : u1 - 3.6;
        b.face([K.p3(mid, w, RIDGE - 0.4), K.p3(at, w, EAVE), K.p3(mid, w, EAVE)], [K.v[0] * k, 0, K.v[1] * k], WHITE);
      }
    }
    for (let v = v0 + 2; v < v1; v += 7.4) for (const u of [u0 + 0.8, u1 - 0.8]) d.box(u - 0.22, v - 0.22, u + 0.22, v + 0.22, 18.5, EAVE + 0.1, WHITE, { reach: 'far', collide: true });
  },
});
