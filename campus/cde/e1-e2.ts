import { clean, defineBuilding, inside, surf, type Builder, type P2, type Site } from '../../bake/builder.ts';
import { C, Face, bladeSign, faces, galleryBlock, globeLamp, infill, inset, linkBridge, pipes, railing, stairTower, sunscreen } from './kit.ts';

const TOWER = surf('render', '#8f918c'),
  RED_SOFFIT = surf('render', '#d8bd5e');

export default defineBuilding({
  id: 'cde-e1-e2',
  replaces: ['w139976284', 'w139976357', 'w139974570', 'w628777635'],
  replacesRoads: ['w1512782318'],
  sources: [
    '.audit/dossiers/cde/e1-01.jpg, e1-02.jpg: E1 road side, brick infill, white louvred doors, white slab bands, vertical-bar rails, downpipes, link bridge to EW1 at the first floor',
    '.audit/dossiers/cde/e1a-01.jpg, e1a-02.jpg: E1A grey podium with round louvres over green strip windows and louvre panels, set-back tower with white bands between porthole stair towers, blade sign',
    '.audit/dossiers/cde/e2-01.jpg, e2-02.jpg (2006): E2 slab bands, dark louvre bands on posts, open ground floor on white columns, blank grey stair towers, water tanks, globe lamps',
    '.audit/dossiers/cde/ew1-04.jpg: yellow soffit of the link bridge',
    'OSM: outlines, 8, 8, 5 and 5 levels',
  ],
  guesses: [
    'E1 above its first floor: the same galleries with louvre bands, as on E2',
    'E1 and E1A east sides',
    'E2 as it was in 2006',
    'E2A: no photo, drawn in the E2 manner',
  ],
  build(b: Builder, site: Site) {
    // ---- E1: eight storeys up from Engineering Drive 3
    const e1 = clean(site.def('w139976284').poly),
      f1 = faces(e1),
      road = f1.reduce((m, f) => (f.n[0] < 0 && f.len > m.len ? f : m), new Face([0, 0], [0.1, 0])),
      back = f1.reduce((m, f) => (f.n[0] > 0 && f.len > m.len ? f : m), new Face([0, 0], [0.1, 0]));
    const Y1 = 38.1,
      H1 = 4;
    const top1 = galleryBlock(b, e1, {
      y0: Y1,
      floors: 8,
      floorH: H1,
      depth: (f) => (f.len > 30 ? 2 : 0.15),
      band: C.white,
      bandH: 1.15,
      base: 34,
      rail: 'bars',
      railFrom: 1,
      parapet: 0.9,
      recipe: (_a, _c, len) =>
        len > 30 ? infill(C.offWhite, C.darkGlass, { bay: 1.9 }) : len > 10 ? infill(C.grey, C.darkGlass, { kind: 'punched', bay: 4, open: 0.4 }) : { ...infill(C.grey), kind: 'blank' },
      columns: { every: 7.5, size: 0.6, surface: C.white },
    });
    for (const f of [road, back]) {
      sunscreen(b, f, 0.5, f.len - 0.5, Y1 + 2 * H1, 6, H1, { at: 2, h: 0.9, out: 0.6, every: 3.75 });
      pipes(b, f, [7.5, 22.5, 37.5, 52.5], Y1 - 0.2, top1, 0.1, 0.14);
    }
    // ground floor along the road, flush with the slab edge: brick, tall white louvred doors, high windows
    for (let u = 0.6; u < road.len - 7; u += 7.5) {
      road.bar(b, u, u + 2.2, Y1 - 0.6, Y1 + 2.85, -0.35, -0.12, surf('louvre', '#d5d4ca'), 'mid');
      road.bar(b, u + 2.2, u + 7.2, Y1 - 0.6, Y1 + 1.7, -0.35, -0.1, surf('brick', '#93402f'), 'mid');
      road.panel(b, u + 2.4, u + 5.2, Y1 + 1.75, Y1 + 2.8, -0.15, C.darkGlass);
      road.panel(b, u + 5.2, u + 6.8, Y1 - 0.4, Y1 + 1.75, -0.08, surf('metal', '#b9b6a9'));
    }
    b.barrier([road.at(0, -0.1), road.at(road.len, -0.1)], 34, Y1 + 3);

    // link bridge from EW1 over the road, white with a yellow soffit
    const p0: P2 = [-589.6, -202.2],
      p1: P2 = [-601.6, -196.7],
      axis = new Face(p0, p1);
    linkBridge(b, site, axis.rect(0, axis.len, -1.6, 1.6), [Y1 + H1 + 0.1], {
      side: C.white,
      soffit: RED_SOFFIT,
      roof: Y1 + 2 * H1 - 0.9,
      ends: (f) => f.len < 4,
    });

    // ---- E1A: grey podium to the road, white-banded tower between two stair towers
    const ea = clean(site.def('w139976357').poly),
      fa = faces(ea),
      west = fa.reduce((m, f) => (f.n[0] < -0.8 && f.len > m.len ? f : m), new Face([0, 0], [0.1, 0]));
    const PA = 41.4,
      YA = 32;
    b.prism(ea, 29, PA, C.grey, { top: C.deck });
    const tower = inset(ea, (f) => (f.n[0] < -0.8 ? (f.is(west) ? 7 : 5) : 0.2));
    const topA = galleryBlock(b, tower, {
      y0: PA,
      floors: 6,
      floorH: 3.8,
      depth: (f) => (f.len > 30 ? 0.7 : 0.05),
      band: C.white,
      bandH: 1.3,
      base: PA - 1,
      parapet: 0.8,
      recipe: (_a, _c, len) => (len > 30 ? infill(C.grey, C.teal, { sill: 0.9, head: 2.2 }) : { ...infill(C.grey), kind: 'blank' }),
    });
    for (const [u, w] of [
      [-0.5, 7.5],
      [west.len - 7, 7.5],
    ])
      stairTower(b, west.rect(u, u + w, -13, -4), 30, topA + 1.8, C.grey, { on: (f) => f.n[0] < -0.8, from: PA + 1.8, step: 3.8, round: true });
    for (let u = 1.2; u < west.len - 6; u += 8) {
      west.disc(b, u + 3.4, PA - 3.1, 1, 0.02, surf('render', '#b7bbbe'));
      west.disc(b, u + 3.4, PA - 3.1, 0.9, 0.04, C.greyLouvre);
      west.panel(b, u, u + 6.9, YA + 1.6, YA + 3.6, 0.03, C.teal, 'far');
      west.panel(b, u, u + 6.9, YA - 2, YA + 1.6, 0.03, C.greyLouvre, 'mid');
      for (let k = 0; k <= 5; k++) west.bar(b, u + k * 1.38 - 0.04, u + k * 1.38 + 0.04, YA - 2, YA + 3.6, 0.03, 0.1, C.steel, 'near');
      west.bar(b, u, u + 6.9, YA + 3, YA + 3.07, 0.03, 0.1, C.steel, 'near');
    }
    const sp = west.at(5, 4.2);
    bladeSign(b, site, sp, west.at(5, 20), 'E1A', '11 Engineering Drive 1');

    // ---- E2: three louvred floors over an open ground floor
    const e2 = clean(site.def('w139974570').poly),
      f2 = faces(e2),
      G2 = 46.2,
      H2 = 3.9,
      U2 = G2 + 5;
    b.prism(e2, 40, G2, C.concrete, { top: surf('paver', '#5f5753') });
    b.storeys(inset(e2, (f) => (f.len > 50 ? 4.5 : 1)), { y0: G2, floors: 1, floorH: 5 }, (a, c, len) =>
      len > 30 && (Math.round(a[0] + c[0]) & 1) === 0 ? infill(C.white, C.darkGlass, { sill: 2.4, head: 4.3 }) : infill(C.offWhite, C.darkGlass, { sill: 1, head: 4 }),
    );
    const top2 = galleryBlock(b, e2, {
      y0: U2,
      floors: 3,
      floorH: H2,
      depth: (f) => (f.len > 50 ? 1.3 : 0.15),
      band: C.white,
      bandH: 1.15,
      base: U2 - 0.4,
      parapet: 0.7,
      rail: 'rails',
      recipe: (_a, _c, len) => (len > 50 ? infill(C.offWhite, C.darkGlass) : { ...infill(TOWER), kind: 'blank' }),
    });
    for (const f of f2.filter((q) => q.len > 50)) {
      sunscreen(b, f, 0.4, f.len - 0.4, U2, 3, H2, { at: 1.9, h: 1.15, out: 0.7, every: 3.8 });
      for (let u = 3; u < f.len; u += 9.4) f.bar(b, u - 0.3, u + 0.3, 40, U2 - 1, -1.4, -0.8, C.white, 'far');
      pipes(b, f, [9, 28, 47, 66, 85], G2, top2, 0.12, 0.12);
      railing(b, f, 0.3, f.len - 0.3, G2, 'bars', C.rail);
    }
    const n2 = f2.reduce((m, f) => (f.n[1] < m.n[1] ? f : m)),
      s2 = f2.filter((f) => f.n[1] > 0.8).reduce((m, f) => (f.b[1] > m.b[1] ? f : m));
    stairTower(b, n2.rect(1, n2.len - 9, -1, 5.5), 39, top2 + 1.6, TOWER);
    stairTower(b, new Face(s2.a, s2.b).rect(0, s2.len, -5, 0.6), 44, top2 + 2.4, TOWER);
    for (const u of [2.2, 4.2]) {
      const p = n2.at(u + 1, 2.5);
      b.column(p[0], p[1], 0.85, top2 + 1.6, top2 + 3.5, surf('paint', '#3f6fa8'), 'far');
    }
    const lawn: P2[] = [[-544, -330], [-552, -346], [-538, -318]];
    for (const [x, z] of lawn) if (!inside(e2, x, z)) globeLamp(b, site, x, z);

    // ---- E2A
    const e2a = clean(site.def('w628777635').poly);
    galleryBlock(b, e2a, {
      y0: 46.8,
      floors: 4,
      floorH: 3.9,
      depth: (f) => (f.len > 18 ? 1.3 : 0.6),
      band: C.white,
      bandH: 1.05,
      base: 42,
      parapet: 0.7,
      recipe: infill(C.offWhite, C.darkGlass),
    });
  },
});
