import { clean, defineBuilding, surf, type Builder, type Site } from '../../bake/builder.ts';
import { C, blades, faces, fins, galleryBlock, infill, railing, stairTower } from './kit.ts';

const BROWN = surf('render', '#7d4735'),
  FIN = surf('metal', '#b4b8ba'),
  DUCT = surf('metal', '#c9cccd'),
  GREEN = surf('glass', '#3f7268');

export default defineBuilding({
  id: 'cde-e8',
  replaces: ['w139959807'],
  sources: [
    '.audit/dossiers/cde/e8-01.jpg: south side, red-brown render, white slab bands with grey bar rails, light grey vertical fins from level 3, brown ground floor with a high strip window and shutter',
    '.audit/dossiers/cde/e8-04.jpg, e4-01.jpg: west side, open galleries, grey stair tower with small square windows, steel ducts rising past the roof, low grey plant annexe, fin screen on the north end',
    '.audit/dossiers/cde/e8-03.jpg (2019): green glass bays in a white frame at the north-east corner, low planter wall',
    'OSM w139959807: outline',
  ],
  guesses: ['east side repeats the south', 'seven floors of 3.7 m', 'roof'],
  build(b: Builder, site: Site) {
    const ring = clean(site.def('w139959807').poly),
      [north, east, south, west] = faces(ring),
      Y = 33,
      H = 3.7;
    const top = galleryBlock(b, ring, {
      y0: Y,
      floors: 7,
      floorH: H,
      depth: (f) => (f.is(north) ? 1 : 1.9),
      band: C.white,
      bandH: 0.95,
      base: 29,
      parapet: 0.5,
      rail: 'bars',
      railFrom: 1,
      recipe: infill(BROWN, C.teal, { sill: 1.1, head: 2.7 }),
    });
    // ground floor flush with the slab above
    for (const f of [south, east]) {
      f.bar(b, 0.1, f.len - 0.1, 29, Y + H - 0.8, -1.9, -0.7, BROWN, 'far');
      for (let u = 1.5; u < f.len - 12; u += 8.2) {
        f.panel(b, u, u + 6.6, Y + 1.7, Y + 2.7, -0.66, C.darkGlass);
        f.bar(b, u + 7.3, u + 7.7, 30, Y + H - 0.8, -0.7, -0.6, BROWN, 'near');
        for (let k = 0; k <= 5; k++) f.bar(b, u + k * 1.32 - 0.03, u + k * 1.32 + 0.03, Y + 1.7, Y + 2.7, -0.66, -0.58, C.dark, 'near');
      }
      f.panel(b, f.len - 9.4, f.len - 5.8, 30, Y + 2.6, -0.66, C.shutter);
      b.barrier([f.at(0, -0.7), f.at(f.len, -0.7)], 29, Y + 3);
    }
    // fin screens hang from the roof to level 3, in two panels with an open slot between
    const y0 = Y + 2 * H + 0.4,
      dark = surf('louvre', '#7d8285');
    const screen = (f: typeof south, u0: number, u1: number) => {
      fins(b, f, u0, u1, y0, top + 0.9, 0.42, 0.13, 0.55, 0.75, FIN, dark);
      for (let k = 2; k <= 7; k++) f.bar(b, u0, u1, Y + k * H + 0.5, Y + k * H + 0.58, 0, 0.56, C.dark, 'near');
    };
    screen(south, 0.4, 9);
    screen(south, 11, 26);
    screen(east, 12, 32);
    screen(east, 34, east.len - 0.4);
    screen(north, 0.3, 22);
    for (const k of [2, 3, 4]) south.bar(b, 9.2, 13.5, Y + k * H + 2.2, Y + k * H + 2.8, -0.6, 0.1, DUCT, 'near');

    // green glass bays in a white frame, north-east corner
    for (const [f, u0, u1] of [
      [north, 23.5, north.len - 0.1],
      [east, 0.1, 11],
    ] as const) {
      f.panel(b, u0, u1, 32.6, top, 0.45, GREEN, 'always');
      const n = 3;
      for (let i = 0; i <= n; i++) {
        const u = u0 + ((u1 - u0) * i) / n;
        f.bar(b, Math.max(u0, u - 0.35), Math.min(u1, u + 0.35), 30, top + 0.5, 0, 0.75, C.white, 'far');
        if (i < n) for (const k of [1, 2]) f.bar(b, u + ((u1 - u0) / n) * (k / 3) - 0.04, u + ((u1 - u0) / n) * (k / 3) + 0.04, 33.6, top, 0.45, 0.55, C.white, 'near');
      }
      for (let k = 0; k <= 7; k += k ? 2 : 1) f.bar(b, u0, u1, Y + k * H - 0.6, Y + k * H + 0.5, 0, 0.7, C.white, 'far');
      f.bar(b, u0, u1, 30, 31.8, 1.6, 1.9, C.concrete, 'mid');
    }

    // west side: stair tower, ducts and the long plant annexe
    const tw = west.rect(west.len - 18, west.len - 12, -5, 1.6);
    stairTower(b, tw, 30, top + 1.8, C.grey, { on: (f) => f.n[0] * west.n[0] + f.n[1] * west.n[1] > 0.9, from: Y + 3, step: H });
    for (const [u, r] of [
      [west.len - 11, 0.3],
      [west.len - 10.2, 0.3],
      [40, 0.26],
      [36.5, 0.26],
      [33, 0.26],
      [24, 0.3],
      [14, 0.26],
    ]) {
      const p = west.at(u, 0.6);
      b.column(p[0], p[1], r, Y + H, top + 2.6, DUCT, 'far');
    }
    for (const [u, k] of [
      [30, 3],
      [22, 2],
      [8, 4],
    ])
      west.bar(b, u, u + 6, Y + k * H + 2, Y + k * H + 2.7, -0.4, 0.4, DUCT, 'mid');
    const ann = west.rect(18, west.len - 1, 1.6, 6.4);
    b.prism(ann, Y + 1.8, Y + 5, C.concrete, { top: C.deck, bottom: C.oldConcrete });
    for (let u = 20; u < west.len - 1; u += 9) for (const o of [2, 6]) west.bar(b, u - 0.25, u + 0.25, 29, Y + 1.8, o - 0.25, o + 0.25, C.concrete, 'mid');
    railing(b, west, 0.2, 17.5, Y + H + 0.1, 'bars', C.rail, 0.02);
    b.roofPlant(ring, top + 0.1, C.greyLouvre);
    // glazed clerestory at the top gallery
    blades(b, west.at(0.5, 0.4), west.at(west.len - 19, 0.4), top + 0.7, top + 1.7, { step: 0.25, depth: 0.15, surface: C.steel });
  },
});
