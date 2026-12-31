import { clean, defineBuilding, offset, surf, type Builder, type Site } from '../../bake/builder.ts';
import { C, Face, faces, railing } from './kit.ts';

const BASE = surf('render', '#6e6f70'),
  UPPER_WHITE = surf('render', '#e9ebee'),
  RIB = surf('metal', '#54585c'),
  DOOR_GREY = surf('metal', '#7e8186');

export default defineBuilding({
  id: 'cde-lt6',
  replaces: ['w139960627'],
  sources: [
    'realism refs e4-e5-lt6/03 (KartaView, 2023): stained dark grey concrete base, overhanging crisp white ribbed metal upper box with vertical ribs every 1.2 m, recessed double service doors under square white-framed louvre vent, access gallery with vertical-bar steel rail, concrete stair climbing the grassy bank to E4',
    'OSM w139960627: outline',
  ],
  guesses: ['top height at 50.3 m', 'roof', 'sides facing away from the car park'],
  build(b: Builder, site: Site) {
    const ring = clean(site.def('w139960627').poly),
      M = 45.0,
      T = 50.5;
    b.prism(ring, 36, M, BASE);
    // Overhanging crisp white ribbed metal upper box (03)
    const up = offset(ring, 0.9);
    b.prism(up, M, T, UPPER_WHITE, { bottom: surf('render', '#5f6164'), top: C.deck, collide: false });
    b.roof(up, T, 0.35, C.deck, surf('metal', '#83878a'));
    for (const f of faces(up)) {
      for (let u = 0.6; u < f.len; u += 1.2) f.bar(b, u - 0.045, u + 0.045, M - 0.12, T + 0.3, 0, 0.1, RIB, 'mid');
    }
    const fs = faces(ring),
      east = fs.filter((f) => f.n[0] > 0.8).reduce((m, f) => (f.a[0] + f.b[0] > m.a[0] + m.b[0] ? f : m));
    // High horizontal dark slit window on north-east upper corner (03)
    const upFs = faces(up),
      upNorth = upFs.reduce((m, f) => (f.n[1] < m.n[1] ? f : m));
    upNorth.panel(b, 1.0, upNorth.len - 1.5, T - 2.3, T - 1.55, 0.04, C.darkGlass, 'mid');

    for (const f of [east]) {
      // Recessed double grey service doors under square white-framed louvre vent (03)
      f.panel(b, f.len - 3.6, f.len - 1.4, 41.35, 43.35, 0.03, DOOR_GREY, 'mid');
      f.bar(b, f.len - 2.52, f.len - 2.48, 41.35, 43.35, 0.03, 0.07, C.dark, 'near');
      f.panel(b, f.len - 3.1, f.len - 1.9, 43.65, 44.45, 0.03, UPPER_WHITE, 'mid');
      f.panel(b, f.len - 3.0, f.len - 2.0, 43.73, 44.37, 0.05, C.greyLouvre, 'mid');
      // Access gallery with concrete edge & vertical-bar steel rail (03)
      b.prism(f.rect(0.2, f.len - 0.4, 0, 1.4), 41.1, 41.35, C.concrete, { bottom: C.concrete });
      railing(b, f.sub(0.2, f.len - 0.4, 1.4), 0, f.len - 0.6, 41.35, 'bars', C.rail);
    }

    // Concrete stair with steel rail climbing the slope between LT6 and E4 (03)
    const foot: [number, number] = [-473.4, -238.6],
      head: [number, number] = [-478.8, -231.8],
      y0 = site.ground(...foot),
      y1 = 42.2;
    b.stairs(foot, head, 1.8, Math.min(y0, y1 - 0.5), y1, C.concrete);
    const run = new Face(foot, head);
    b.prism(run.rect(run.len, run.len + 3.4, -1.6, 1.6), y1 - 0.2, y1, C.concrete, { bottom: C.concrete });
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
