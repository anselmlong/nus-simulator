import { clean, defineBuilding, offset, surf, type Builder, type P2, type Site } from '../../bake/builder.ts';
import { C, faces, galleryBlock, infill, pipes, stairTower } from './kit.ts';

const CREAM = surf('render', '#d3d1c6'),
  E3A_WALL = surf('render', '#a9afb8');

export default defineBuilding({
  id: 'cde-e3',
  replaces: ['w139971771', 'w139974054'],
  sources: [
    '.audit/dossiers/cde/e3-01.jpg: north wing, cream precast panels, dark strip windows with a louvre panel, white corrugated awning, round concrete columns, gutter beams, red-brown door',
    '.audit/dossiers/cde/e3-02.jpg: blank white end of the east side, deep eaves slab, planted bank over a concrete retaining wall',
    '.audit/dossiers/cde/e3a-01.jpg (2019): E3A white bands and ribbon windows on grey, open drop-off under a deep white fascia, blank stair tower with round windows',
    '.audit/dossiers/cde/tlab-e3-lt6-01.jpg (2010): E3 from the south',
    'OSM: outlines, 5 and 6 levels',
  ],
  guesses: ['E3 main part: white slab bands as on E1 and E2', 'E3A north and west sides (under scaffold nets in e3a-02)', 'floor heights'],
  build(b: Builder, site: Site) {
    const r = clean(site.def('w139971771').poly),
      cut: P2 = [-540.9, -329.1];

    // ---- north wing: two tall storeys over the lower road
    const wing: P2[] = [r[0], r[1], r[2], cut],
      BASE = 33.4,
      TOP = 44;
    b.prism(wing, 31, TOP - 1.2, CREAM);
    b.prism(faces(wing)[1].rect(-1.2, faces(wing)[1].len, -20.2, 1.9), TOP - 1.2, TOP, C.offWhite, { top: C.deck, bottom: C.offWhite });
    for (const f of [faces(wing)[1], faces(wing)[0], faces(wing)[3]]) {
      const n = Math.max(2, Math.round(f.len / 7)),
        w = f.len / n;
      for (let i = 0; i < n; i++) {
        const u = i * w;
        f.panel(b, u + 0.5, u + w - 0.5, BASE + 5.3, BASE + 7.4, 0.03, C.darkGlass, 'far');
        for (let k = 0; k <= 5; k++) f.bar(b, u + 0.5 + ((w - 1) * k) / 5 - 0.03, u + 0.5 + ((w - 1) * k) / 5 + 0.03, BASE + 5.3, BASE + 7.4, 0.03, 0.09, C.steel, 'near');
        for (const y of [5.27, 6.4, 7.38]) f.bar(b, u + 0.5, u + w - 0.5, BASE + y, BASE + y + 0.06, 0.03, 0.09, C.steel, 'near');
        if (i % 2) f.panel(b, u + 0.5, u + w / 2, BASE + 5.35, BASE + 6.4, 0.07, surf('louvre', '#c9c9c1'));
        // precast joints
        for (let k = 1; k < 5; k++) f.bar(b, u + (w * k) / 5 - 0.015, u + (w * k) / 5 + 0.015, BASE + 4.2, TOP - 1.2, 0, 0.012, C.midGrey, 'near');
      }
      for (let i = 0; i <= n; i++) {
        const u = Math.min(f.len - 0.3, Math.max(0.3, i * w)),
          p = f.at(u, 0.55);
        b.column(p[0], p[1], 0.24, 31, TOP - 1.2, C.concrete);
        f.bar(b, u - 0.3, u + 0.3, TOP - 1.9, TOP - 1.2, 0, 1.8, C.concrete, 'mid');
      }
    }
    const e = faces(wing)[1];
    b.face([e.p(0, BASE + 4, 0), e.p(e.len, BASE + 4, 0), e.p(e.len, BASE + 3.4, 1.6), e.p(0, BASE + 3.4, 1.6)], [e.n[0] * 0.4, 0.9, e.n[1] * 0.4], surf('louvre', '#d9dcdd'));
    e.panel(b, 17, 18.2, BASE - 0.5, BASE + 2.1, 0.03, surf('render', '#7a4630'));
    pipes(b, e, [9.2, 23.5], 31, TOP - 1.5, 0.05, 0.1, surf('metal', '#a8a69c'));

    // ---- main part
    const main: P2[] = [cut, ...r.slice(2)],
      Y0 = 40;
    const top = galleryBlock(b, main, {
      y0: Y0,
      floors: 4,
      floorH: 3.9,
      depth: (f) => (f.len > 30 ? 1.6 : 0.15),
      band: C.white,
      bandH: 1.1,
      base: 32,
      parapet: 0.8,
      rail: 'bars',
      railFrom: 1,
      recipe: (_a, _c, len) => (len > 30 ? infill(C.offWhite, C.darkGlass) : { ...infill(C.grey, C.darkGlass), kind: 'blank' }),
      columns: { every: 7.5, size: 0.55, surface: C.white },
    });
    for (const f of faces(main).filter((q) => q.len > 30)) pipes(b, f, [f.len * 0.2, f.len * 0.5, f.len * 0.8], Y0, top, 0.05, 0.13);
    b.prism(faces(main)[4].rect(1, 9, -9, -1), top, top + 3, C.grey, { top: C.deck });

    // ---- E3A
    const a = clean(site.def('w139974054').poly),
      fa = faces(a),
      Y = 31,
      H = 4;
    const topA = galleryBlock(b, a, {
      y0: Y,
      floors: 6,
      floorH: H,
      depth: () => 0.35,
      band: C.white,
      bandH: 1.35,
      base: 27,
      parapet: 0.9,
      recipe: (_a, _c, len) => (len > 9.5 ? infill(E3A_WALL, C.darkGlass, { sill: 1.1, head: 2.7 }) : { ...infill(E3A_WALL), kind: 'blank' }),
    });
    const tip = [a[10], a[11], a[12], a[13], a[14]];
    stairTower(b, offset(clean(tip), 0.15), 27, topA + 2, E3A_WALL, { on: (f) => f.len > 8, round: true, from: Y + 5.6, step: H });
    // drop-off under a deep white fascia beside the tower
    const s = fa[15];
    b.prism(s.rect(0.2, 17, 0, 5.5), Y + 4.1, Y + 5.6, C.white, { top: C.deck, bottom: C.offWhite });
    s.panel(b, 0.5, 13, 29, Y + 4.1, 0.05, surf('render', '#6b6f75'), 'far');
    for (const u of [1.5, 8.5, 16]) {
      const p = s.at(u, 5);
      s.bar(b, u - 0.3, u + 0.3, site.ground(p[0], p[1]) - 0.5, Y + 4.1, 4.4, 5, C.grey, 'far');
    }
    for (const f of [fa[15], fa[8]])
      for (let u = 7; u < f.len - 3; u += 11.6) {
        f.bar(b, u, u + 0.9, Y, topA, 0, 0.12, E3A_WALL, 'far');
        for (const d of [0.2, 0.6]) f.bar(b, u + d, u + d + 0.16, Y + 5.6, topA, 0.12, 0.3, surf('metal', '#9fb0c4'), 'near');
      }
  },
});
