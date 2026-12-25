import { clean, defineBuilding, offset, surf, type Builder, type Site } from '../../bake/builder.ts';
import { C, Face, faces, railing } from './kit.ts';

const BASE = surf('render', '#797c7f'),
  RIB = surf('metal', '#4b4e50');

export default defineBuilding({
  id: 'cde-lt6',
  replaces: ['w139960627'],
  sources: [
    '.audit/dossiers/cde/lt6-01.jpg (2019): dark grey rendered base, white upper cladding with dark ribs overhanging it, square louvre, access gallery with bar rails, steel stair up the slope to E4',
    'OSM w139960627: outline',
  ],
  guesses: ['top at 50 m', 'roof', 'the sides away from the car park'],
  build(b: Builder, site: Site) {
    const ring = clean(site.def('w139960627').poly),
      M = 45,
      T = 50.3;
    b.prism(ring, 36, M, BASE);
    const up = offset(ring, 0.8);
    b.prism(up, M, T, C.white, { bottom: C.midGrey, top: C.deck });
    b.roof(up, T, 0.4, C.deck, C.midGrey);
    for (const f of faces(up)) for (let u = 0.6; u < f.len; u += 1.3) f.bar(b, u - 0.05, u + 0.05, M - 0.15, T + 0.35, 0, 0.12, RIB, 'mid');
    const fs = faces(ring),
      east = fs.filter((f) => f.n[0] > 0.8).reduce((m, f) => (f.a[0] + f.b[0] > m.a[0] + m.b[0] ? f : m));
    for (const f of [east]) {
      f.panel(b, f.len - 2.6, f.len - 1.5, 42.6, 43.8, 0.03, C.offWhite);
      f.panel(b, f.len - 2.5, f.len - 1.6, 42.7, 43.7, 0.05, C.greyLouvre);
      b.prism(f.rect(0.4, 5, 0, 1.2), 41.1, 41.35, C.concrete, { bottom: C.concrete });
      railing(b, f.sub(0.4, 5, 1.2), 0, 4.6, 41.35, 'bars', C.rail);
    }
    // steel stair climbing the bank between LT6 and E4
    const foot: [number, number] = [-473.4, -238.6],
      head: [number, number] = [-478.8, -231.8],
      y0 = site.ground(...foot),
      y1 = 42.2;
    b.stairs(foot, head, 1.8, y0, y1, C.steel);
    const run = new Face(foot, head);
    b.prism(run.rect(run.len, run.len + 3.4, -1.6, 1.6), y1 - 0.2, y1, C.steel, { bottom: C.steel });
    for (const [u, o] of [
      [run.len + 0.3, 1.4],
      [run.len + 3.1, -1.4],
      [run.len + 0.3, -1.4],
    ]) {
      const p = run.at(u, o);
      b.column(p[0], p[1], 0.1, site.ground(p[0], p[1]) - 0.4, y1 - 0.1, C.steel);
    }
    for (const o of [-1.55, 1.55]) railing(b, run.sub(run.len, run.len + 3.4, o), 0, 3.4, y1, 'bars', C.rail);
  },
});
