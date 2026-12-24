import { defineBuilding, surf, type Builder } from '../../bake/builder.ts';
import { Draft, Frame } from './kit.ts';

const SLAB = surf('concrete', '#c3c8c6'),
  IRON = surf('metal', '#33383a'),
  POST = surf('metal', '#c9ccd0'),
  GLOBE = surf('sign', '#f3f2ea');

export default defineBuilding({
  id: 'central-library-garden',
  replaces: [],
  sources: ['dossiers/central/clb-02.jpg: lawn behind the library, slabs with two black mesh tables each, white globe lamps, red cordyline beds'],
  guesses: ['where the slabs and lamps stand along the mapped footways'],
  build(b, s) {
    for (const [x, z, deg] of [[-322, 47, 24], [-309.5, 53.5, 40]] as const) {
      const d = new Draft(b, new Frame(deg, [x, z])),
        y = Math.max(...d.f.rect(-3.4, -1.7, 3.4, 1.7).map((p) => s.ground(p[0], p[1]))) + 0.06;
      d.box(-3.4, -1.7, 3.4, 1.7, y - 1.8, y, SLAB, { reach: 'mid', collide: true });
      for (const u of [-1.7, 1.7]) meshTable(d, u, y);
      b.planting(d.f.rect(-4, -3, 4, -2), { size: 0.9, density: 0.9 });
      lamp(b, ...d.f.at(4.2, 0), s.ground(...d.f.at(4.2, 0)));
    }
  },
});

function meshTable(d: Draft, u: number, y: number) {
  const p = d.f.at(u, 0);
  d.b.column(p[0], p[1], 0.55, y + 0.7, y + 0.75, IRON, 'near');
  d.b.column(p[0], p[1], 0.06, y, y + 0.7, IRON, 'near');
  for (const [a, c] of [[0, 1], [1, 0], [0, -1], [-1, 0]] as const) {
    const [m, n] = [u + a * 1.02, c * 1.02];
    d.bit(m - 0.24, n - 0.24, m + 0.24, n + 0.24, y + 0.42, y + 0.46, IRON);
    d.bit(m - 0.24 + (a ? a * 0.24 : 0), n - 0.24 + (c ? c * 0.24 : 0), m + 0.24 - (a ? 0.24 - a * 0.24 : 0), n + 0.24 - (c ? 0.24 - c * 0.24 : 0), y + 0.46, y + 0.86, IRON);
    d.bit(m - 0.04, n - 0.04, m + 0.04, n + 0.04, y, y + 0.42, IRON);
  }
}
function lamp(b: Builder, x: number, z: number, y: number) {
  b.column(x, z, 0.05, y - 0.2, y + 2.9, POST, 'mid');
  b.column(x, z, 0.19, y + 2.9, y + 3.25, GLOBE, 'mid');
}
