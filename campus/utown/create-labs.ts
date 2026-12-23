import { clean, defineBuilding, inside, offset, surf, type FacadeRecipe, type P2 } from '../../bake/builder.ts';

/** CREATE research wings: grey panel bands over green ribbon glass, PV arrays and cooling towers on the roof, a word on each bar's end wall. */
const PANEL = surf('concrete', '#a9aaa5'),
  FRAME = surf('metal', '#a5aba8'),
  F = 4.2;
const WALL: FacadeRecipe = {
  kind: 'ribbon',
  wall: PANEL,
  glass: surf('glass', '#4a6660'),
  bay: 1.8,
  sill: 1,
  head: 3.1,
  reveal: 0.25,
  endPier: 1,
  mullion: { width: 0.09, depth: 0.12, surface: FRAME },
  ledge: { depth: 0.3, thick: 0.12, at: 3.2, surface: PANEL },
};
/** End walls facing the tower, from the footprint's own edges; words as read in utown-erc-green/ref_02, nearest bar first. */
const WORDS: [string, P2, P2][] = [
  ['ENTERPRISE', [-297.98, -854.71], [-292.35, -843.08]],
  ['INNOVATION', [-277.88, -832.13], [-271.16, -818.26]],
  ['RESEARCH', [-254.69, -809.1], [-252.81, -791.79]],
];
export default defineBuilding({
  id: 'utown-create-labs',
  replaces: ['w420847275'],
  sources: [
    'references/utown-erc-green/ref_02.jpg: roofscape, words',
    'references/utown-create-plaza/ref_01.jpg: band rhythm, six storeys',
    'OSM w420847275',
  ],
  guesses: ['which word is on which bar', 'cooling tower positions'],
  build(b, site) {
    const ring = clean(site.def('w420847275').poly),
      g = ring.map((p) => site.ground(p[0], p[1])).sort((x, y) => x - y),
      y0 = g[g.length >> 1] + 0.2,
      top = y0 + 6 * F;
    b.storeys(ring, { y0, floors: 6, floorH: F, parapet: 2.4, base: g[0] - 1 }, WALL);
    b.roof(ring, top, 2.4, surf('membrane', '#a7a8a3'), PANEL);
    const inner = offset(ring, -1),
      a = Math.atan2(0.402, -0.916) + Math.PI,
      u: P2 = [Math.cos(a), Math.sin(a)],
      v: P2 = [-u[1], u[0]],
      ok = (x: number, z: number, r: number) =>
        [
          [r, 0],
          [-r, 0],
          [0, r],
          [0, -r],
        ].every(([p, q]) => inside(inner, x + p, z + q));
    for (let i = -14; i <= 14; i++)
      for (let j = -18; j <= 18; j++) {
        const x = -222 + u[0] * i * 7.2 + v[0] * j * 4.2,
          z = -838 + u[1] * i * 7.2 + v[1] * j * 4.2;
        if (Math.abs(i) <= 1) {
          if (j % 2 === 0 && ok(x, z, 2)) {
            b.column(x, z, 1.5, top, top + 4.2, surf('metal', '#d3d6d2'), 'far');
            b.prism(
              [
                [x - 1.2, z - 1.2],
                [x + 1.2, z - 1.2],
                [x + 1.2, z + 1.2],
                [x - 1.2, z + 1.2],
              ],
              top + 4.1,
              top + 4.2,
              surf('louvre', '#6b6f70'),
              { reach: 'mid', collide: false, occlude: false },
            );
          }
          continue;
        }
        if (ok(x, z, 3.6))
          b.box([x, top + 1.9, z], [6.9, 0.12, 3.9], surf('solar', '#26364f'), { yaw: a, reach: 'far' });
      }
    for (const [w, p, q] of WORDS) {
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]),
        t: P2 = [(q[0] - p[0]) / L, (q[1] - p[1]) / L],
        n: P2 = [-t[1], t[0]];
      b.text(w, {
        at: [p[0] + t[0] * 1.2 + n[0] * 0.06, top + 0.3, p[1] + t[1] * 1.2 + n[1] * 0.06],
        along: t,
        height: Math.min(1.5, (L - 2.4) / w.length / 0.95),
        spacing: 1.1,
        surface: surf('sign', '#3a3d40'),
        font: 'helvetiker_bold',
        reach: 'far',
        depth: 0.15,
      });
    }
  },
});
