import { clean, defineBuilding, surf, type Builder, type Site } from '../../bake/builder.ts';
import { C, faces, galleryBlock, gable, infill, stairTower, Frame } from './kit.ts';

const BRICK = surf('brick', '#8d4a38'),
  DARK = surf('render', '#6d6f73'),
  SHADE = surf('render', '#c9c9cc');

export default defineBuilding({
  id: 'cde-e4',
  replaces: ['w139970613', 'w139960333'],
  sources: [
    '.audit/dossiers/cde/lt6-01.jpg: E4 above LT6, brick infill between white slab bands, blue-green windows, white round columns and downpipes, open undercroft',
    '.audit/dossiers/cde/e4-01.jpg: E4 and E8 galleries meeting E4A (then under blue nets)',
    '.audit/dossiers/cde/e4a-01.jpg, e4a-02.jpg (2010): E4A grey render, green ribbon windows, white sunshade fascias on brackets, round windows, link to E4, low metal roof over the E4 galleries',
    'OSM: outlines, 7 and 7 levels',
  ],
  guesses: ['E4 has five floors above Engineering Drive 3 side ground', 'E4A colours after the 2023 repaint', 'E4 south side repeats the north'],
  build(b: Builder, site: Site) {
    const e4 = clean(site.def('w139970613').poly),
      f4 = faces(e4),
      Y = 41.5,
      H = 3.9;
    const top = galleryBlock(b, e4, {
      y0: Y,
      floors: 5,
      floorH: H,
      depth: (f) => (f.len > 18 ? 1.3 : 0.15),
      band: C.white,
      bandH: 1.1,
      base: 33,
      parapet: 0.6,
      rail: 'rails',
      railFrom: 0,
      recipe: (_a, _c, len) => (len > 18 ? infill(BRICK, C.teal) : { ...infill(C.grey), kind: 'blank' }),
    });
    for (const f of f4.filter((q) => q.len > 18)) {
      // brick balcony fronts on every other bay
      const n = Math.round(f.len / 7.5),
        w = f.len / n;
      for (let i = 0; i < n; i++) {
        for (let k = 1; k < 5; k++)
          if ((i + k) % 3) f.bar(b, i * w + 0.5, i * w + w - 0.9, Y + k * H + 0.1, Y + k * H + 1.15, -0.2, -0.04, BRICK, 'mid');
        const p = f.at(i * w, 0.35);
        b.column(p[0], p[1], 0.28, 34, top, C.white, 'far');
        if (i % 3 === 1) {
          f.bar(b, i * w + 1.2, i * w + 2, Y + 1, top + 1.5, 0.1, 0.8, C.white, 'mid');
          f.bar(b, i * w + 1.2, i * w + 5.6, Y + 2 * H + 2.4, Y + 2 * H + 3, 0.15, 0.75, C.white, 'near');
        }
      }
    }
    // end walls carry the stairs
    for (const i of [4, 7, 21]) {
      const f = f4[i];
      stairTower(b, f.rect(f.len * 0.15, f.len * 0.85, -4, 0.7), 34, top + 2.6, C.grey, { on: (q) => q.n[0] * f.n[0] + q.n[1] * f.n[1] > 0.9, from: Y + 2, step: H });
    }
    // low metal roofs behind the parapet
    for (const [i, len, d] of [
      [2, 55, 11],
      [5, 44, 9],
    ]) {
      const f = f4[i],
        fr = new Frame(f.b, f.a);
      gable(b, fr, 1.5, len, 2, d, top + 0.12, 2, surf('metal', '#8f9498'), C.grey);
    }

    // ---- E4A
    const a = clean(site.def('w139960333').poly),
      fa = faces(a),
      YA = 33.5,
      HA = 4;
    b.storeys(a, { y0: YA + HA, floors: 6, floorH: HA, parapet: 1, base: 30 }, (_a, _c, len) =>
      len > 30 ? infill(DARK, C.teal, { sill: 1, head: 2.7, reveal: 0.2, endPier: 6 }) : { ...infill(DARK), kind: 'blank' },
    );
    b.prism(a, 30, YA + HA, DARK);
    const topA = YA + 7 * HA;
    b.roof(a, topA, 1, C.deck, DARK);
    for (const f of fa.filter((q) => q.len > 30)) {
      for (let k = 1; k < 7; k++) {
        const y = YA + k * HA + 2.75;
        f.bar(b, 5.5, f.len - 5.5, y, y + 0.85, 1, 1.12, SHADE, 'far');
        for (let u = 5.8; u < f.len - 5.5; u += 1.6) f.bar(b, u, u + 0.12, y + 0.1, y + 0.6, 0, 1, SHADE, 'near');
      }
      for (const u of [2.8, f.len - 2.8])
        for (let k = 1; k < 7; k++) {
          f.disc(b, u, YA + k * HA + 1.9, 0.65, 0.02, C.offWhite);
          f.disc(b, u, YA + k * HA + 1.9, 0.52, 0.04, C.teal);
        }
      for (let u = 7; u < f.len - 6; u += 7) {
        f.panel(b, u, u + 5, YA + 0.4, YA + 2.9, 0.03, C.darkGlass);
        for (let k = 0; k <= 4; k++) f.bar(b, u + k * 1.25 - 0.03, u + k * 1.25 + 0.03, YA + 0.4, YA + 2.9, 0.03, 0.09, C.steel, 'near');
      }
    }
    for (const i of [1, 4]) {
      const f = fa[i];
      for (let k = 0; k < 7; k++) f.panel(b, f.len / 2 - 1.5, f.len / 2 + 1.5, YA + k * HA + 1, YA + k * HA + 2.2, 0.03, C.teal);
    }
    b.prism(fa[4].rect(3, 13, -8, -1), topA, topA + 3, DARK, { top: C.deck });
  },
});
