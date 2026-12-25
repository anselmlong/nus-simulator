import { clean, defineBuilding, surf, type Builder, type P3, type Site } from '../../bake/builder.ts';
import { C, Frame, Face, faces, gable, galleryBlock, globeLamp, infill, inset, pipes, railing, sunscreen } from './kit.ts';

const Y0 = 44.4,
  FH = 3.8;
const YELLOW = surf('render', '#d9ab35'),
  PANEL = surf('render', '#dedfdd');

export default defineBuilding({
  id: 'cde-e5',
  replaces: ['w54583929'],
  sources: [
    '.audit/dossiers/cde/e5-03.jpg: south side, white slab bands, louvre brackets and posts, waffle soffit, square columns, yellow band, brick-tile bank, brick store',
    '.audit/dossiers/cde/e5-02.jpg: west entrance, quarry tile steps, yellow fascia, open undercroft, globe lamps',
    '.audit/dossiers/cde/e5-01.jpg: end wall with ENGINEERING E5, low gable behind the parapet, precast panel band, brick plant enclosures',
    'OSM w54583929: outline',
  ],
  guesses: ['north side repeats the south', 'ENGINEERING E5 is on the east end', 'floor heights'],
  build(b: Builder, site: Site) {
    const ring = clean(site.def('w54583929').poly),
      fs = faces(ring),
      long = (f: Face) => f.len > 25,
      south = fs.filter((f) => f.len > 25 && f.n[1] > 0),
      west = fs.filter((f) => f.n[0] < -0.8)[1],
      east = fs.filter((f) => f.n[0] > 0.8).reduce((m, f) => (f.len > m.len ? f : m));
    // open entrance level: a tiled deck, a glazed core and columns
    b.prism(ring, 38, Y0, C.tile, { top: C.tile });
    b.storeys(inset(ring, (f) => (f.n[0] < -0.8 ? 22 : 6)), { y0: Y0, floors: 1, floorH: FH }, infill(PANEL, C.darkGlass));
    b.prism(inset(ring, () => 1.3), Y0 + FH - 1, Y0 + FH - 0.3, YELLOW, { bottom: surf('timber', '#a07a4a') });
    b.storeys(inset(ring, (f) => (long(f) ? 3 : 1)), { y0: Y0 + FH, floors: 1, floorH: FH }, infill(PANEL, C.darkGlass, { sill: 1.2, head: 3 }));
    const top = galleryBlock(b, ring, {
      y0: Y0 + 2 * FH,
      floors: 2,
      floorH: FH,
      depth: (f) => (long(f) ? 1.6 : 0.2),
      band: C.white,
      bandH: 0.95,
      base: Y0 + 2 * FH - 0.6,
      recipe: (a, c, len) => (len > 25 ? infill(C.grey, C.darkGlass) : { ...infill(C.grey, C.darkGlass), kind: 'blank' }),
      soffit: surf('concrete', '#cfcfca'),
    });
    for (const f of fs.filter(long)) {
      sunscreen(b, f, 0.5, f.len - 0.5, Y0 + 2 * FH, 2, FH, { at: 2.65, h: 0.7, out: 1.1, every: 4.2 });
      // waffle soffit ribs
      for (let u = 1; u < f.len; u += 1.4) f.bar(b, u, u + 0.12, Y0 + 2 * FH - 1.05, Y0 + 2 * FH - 0.84, -2.9, -0.2, C.offWhite, 'near');
      for (let u = 1; u < f.len; u += 9.2) f.bar(b, u - 0.32, u + 0.32, 39, Y0 + 2 * FH - 0.8, -1.6, -0.9, C.white, 'far');
      pipes(b, f, [10.4, 38, 65].filter((u) => u < f.len), Y0 + 0.5, top, 0.05);
      railing(b, f, 0.4, f.len - 0.4, Y0, 'rails', C.rail, -0.5);
      railing(b, f, 0.3, f.len - 0.3, top + 0.1, 'rails', C.rail, -0.3);
    }
    // low gable set back behind the roof rail
    const o = south.reduce((m, f) => (f.len > m.len ? f : m)),
      fr = new Frame(o.b, o.a);
    gable(b, fr, 5, 103, 1.8, 17, top + 0.1, 2.5, surf('metal', '#a9adae'), C.grey);

    // sloping bank faced in brick-red tiles along the car park
    for (const f of south) {
      const y1 = Y0 - 0.2,
        steps = Math.max(1, Math.round(f.len / 6));
      for (let i = 0; i < steps; i++) {
        const u0 = (f.len * i) / steps,
          u1 = (f.len * (i + 1)) / steps,
          low = (u: number): P3 => {
            const p = f.at(u, 3.6);
            return [p[0], site.ground(p[0], p[1]) - 0.15, p[1]];
          };
        b.face([f.p(u0, y1, 0.5), f.p(u1, y1, 0.5), low(u1), low(u0)], [f.n[0] * 0.5, 0.85, f.n[1] * 0.5], surf('brick', '#a6604f'));
      }
      b.barrier([f.at(0, 2), f.at(f.len, 2)], 40, Y0 - 0.4);
      b.planting(f.rect(1, f.len - 1, -0.6, 0.5), { y: Y0, size: 0.8 });
    }

    // west entrance: quarry tile steps down to the turning circle
    const e = west ?? fs[0],
      foot = e.at(e.len / 2, 3.4),
      gy = site.ground(foot[0], foot[1]);
    b.stairs(foot, e.at(e.len / 2, 0), Math.min(8, e.len - 1), Math.min(gy, Y0 - 0.3), Y0, C.tile);
    for (const u of [0.4, e.len - 0.4]) e.bar(b, u - 0.35, u + 0.35, 40, Y0 + FH, -0.6, 0.1, C.white, 'far');
    globeLamp(b, site, ...e.at(-1.5, 3));

    east.text(b, 'ENGINEERING E5', 4, Y0 + 2 * FH + 1.5, 0.75, surf('sign', '#3d4043'), { out: 0.12, reach: 'far' });
    east.bar(b, 1, east.len - 1, Y0 + 0.9, Y0 + FH - 0.2, -0.6, 0.1, surf('concrete', '#8a897f'), 'far');
    for (const u of [3, 9.5]) {
      const p = east.rect(u, u + 4.4, -3.5, 0.6);
      b.prism(p, 38, Y0 + 0.6, C.brick, { top: C.concrete });
    }
  },
});
