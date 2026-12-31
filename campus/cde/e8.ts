import { clean, defineBuilding, surf, type Builder, type Site } from '../../bake/builder.ts';
import { C, blades, faces, fins, galleryBlock, infill, railing, stairTower } from './kit.ts';

const BROWN = surf('render', '#6e3b2e'),
  FIN_LIGHT = surf('metal', '#a9aeb4'),
  FIN_DARK = surf('metal', '#34383d'),
  FIN_DARK_FAR = surf('louvre', '#34383d'),
  DUCT = surf('metal', '#c9cccd'),
  AQUA = surf('glass', '#5fb3a5'),
  AQUA_FRAME = surf('metal', '#3c494d'),
  PAVILION = surf('render', '#d3d6d8');

export default defineBuilding({
  id: 'cde-e8',
  replaces: ['w139959807'],
  sources: [
    'realism refs e6-e8-t-lab/01, 03, 04 (KartaView, 2023): E8 north end eight-storey aqua-green curtain-wall tower in dark frame with open steel roof frame, dark charcoal finned slab beside it, tall white-framed E8 tower on east corner, and lower two-storey pale-grey panelled pavilion with big aqua windows and stone garden steps in front',
    'realism refs e6-e8-t-lab/09 (2023): E8 south side red-brown ground wall and upper bays, white slab bands with grey bar rails, dense light-grey vertical fin screens from level 3 upward',
    'realism refs e6-e8-t-lab/10 (2023): E8 west side dark fin screen wrapping north-west corner, two grey stair towers with small square windows, eight tall silver exhaust ducts rising past the roof, low concrete plant annexe',
    'OSM w139959807: outline',
  ],
  guesses: [
    'east side south of the north-east tower repeats the south brown-and-fin facade',
    'roof equipment behind the north open steel frame',
    'seven main gallery floors of 3.7 m plus the taller north aqua tower',
  ],
  build(b: Builder, site: Site) {
    const ring = clean(site.def('w139959807').poly),
      [north, east, south, west] = faces(ring),
      Y = 33,
      H = 3.7;
    const top = galleryBlock(b, ring, {
      y0: Y,
      floors: 7,
      floorH: H,
      depth: (f) => (f.is(north) ? 0.6 : 1.9),
      band: C.white,
      bandH: 0.95,
      base: 29,
      parapet: 0.5,
      rail: 'rails',
      railFrom: 1,
      recipe: infill(BROWN, C.teal, { sill: 1.1, head: 2.7 }),
    });

    // ---- E8 NORTH END (01, 03, 04): 8-storey aqua-green curtain-wall tower center (u=5.5..29), dark fin slab west (u=0.2..5.2), 2-storey pavilion east (u=21..35)
    const towerTop = top + 3.2;
    const aquaU0 = 5.5,
      aquaU1 = 29.0;
    // Tall aqua-green curtain-wall volume rising 8 storeys on the north face (04)
    b.prism(north.rect(aquaU0, aquaU1, -9.5, 0.55), 29, towerTop, AQUA_FRAME, { top: C.deck });
    north.panel(b, aquaU0 + 0.2, aquaU1 - 0.2, 32.5, towerTop - 0.2, 0.58, AQUA, 'always');
    // Dark structural curtain-wall mullions & transoms across all 8 storeys (04)
    const mCols = 9;
    for (let i = 0; i <= mCols; i++) {
      const u = aquaU0 + 0.2 + ((aquaU1 - aquaU0 - 0.4) * i) / mCols;
      north.bar(b, u - 0.06, u + 0.06, 32.5, towerTop + 2.4, 0.56, 0.72, AQUA_FRAME, 'mid');
    }
    for (let k = 0; k <= 8; k++) {
      const y = Y + k * H;
      north.bar(b, aquaU0, aquaU1, y - 0.14, y + 0.14, 0.56, 0.72, AQUA_FRAME, 'mid');
    }
    // Open silver steel roof frame & exhaust stacks crowning the aqua tower (03, 04)
    north.bar(b, aquaU0, aquaU1, towerTop + 2.25, towerTop + 2.45, 0.45, 0.72, C.steel, 'mid');
    for (let y = towerTop + 0.45; y < towerTop + 2.2; y += 0.55) {
      north.bar(b, aquaU0, aquaU1, y, y + 0.06, 0.56, 0.66, C.steel, 'near');
    }
    for (const u of [aquaU0 + 4, aquaU0 + 8, aquaU0 + 12, aquaU0 + 16]) {
      const p = north.at(u, -2.5);
      b.column(p[0], p[1], 0.35, towerTop, towerTop + 2.9, DUCT, 'mid');
    }

    // Dark charcoal vertical-fin slab on the west edge of north face (right in 04.jpg, next to T-Lab) wrapping onto west face (10)
    fins(b, north, 0.2, aquaU0 - 0.2, 31.0, towerTop + 2.5, 0.45, 0.13, 0.5, 0.95, FIN_DARK, FIN_DARK_FAR);
    fins(b, west, west.len - 10.5, west.len - 0.2, 31.0, towerTop + 2.4, 0.48, 0.13, 0.55, 1.0, FIN_DARK, FIN_DARK_FAR);

    // Tall aqua corner strip & white-framed E8 tower at the far north-east edge (03, 04)
    const neU0 = aquaU1 + 0.2,
      neU1 = north.len - 0.1;
    b.prism(north.rect(neU0, neU1, -9.5, 0.7), 29, towerTop + 1.4, C.white, { top: C.deck });
    north.panel(b, neU0 + 0.25, neU0 + 3.2, 32.5, towerTop + 1.1, 0.74, AQUA, 'always');
    east.text(b, 'E8', east.len - 4.2, towerTop + 0.2, 1.2, C.sign, { out: 0.85, reach: 'far' });

    // Lower 2-storey pale-grey panelled pavilion stepping forward on the east/left side of north face + stone steps (01, 03, 04)
    const pavU0 = 20.5,
      pavU1 = north.len - 0.4,
      pavY1 = Y + 2 * H + 0.6;
    const pavRing = north.rect(pavU0, pavU1, 0.4, 7.2);
    b.prism(pavRing, 28.5, pavY1, PAVILION, { top: C.deck });
    const pavF = north.sub(pavU0, pavU1, 7.2);
    pavF.panel(b, 0.8, pavF.len - 0.8, Y + 0.4, pavY1 - 0.8, 0.04, AQUA, 'always');
    for (let u = 0.8; u <= pavF.len - 0.8; u += 2.6) pavF.bar(b, u - 0.12, u + 0.12, Y + 0.4, pavY1 - 0.8, 0.03, 0.18, PAVILION, 'mid');
    pavF.bar(b, 0.8, pavF.len - 0.8, Y + H, Y + H + 0.35, 0.03, 0.18, PAVILION, 'mid');
    // Stone garden steps in front of the 2-storey pavilion (01, 04)
    const stMid = pavF.at(pavF.len * 0.35, 2.8),
      stg = site.ground(stMid[0], stMid[1]);
    b.stairs(pavF.at(pavF.len * 0.35, 3.6), pavF.at(pavF.len * 0.35, 0.2), 4.6, Math.min(stg, Y - 0.4), Y + 0.2, C.concrete);

    // ---- Ground floor flush brown-red render on south & east (09)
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

    // ---- South & east dense light silver-grey vertical fin screens from level 3 upward (e6-e8-t-lab/09)
    const y0 = Y + 2 * H + 0.4,
      finFar = surf('louvre', '#8c9298');
    const finScreen = (f: typeof south, u0: number, u1: number, fromY = y0) => {
      fins(b, f, u0, u1, fromY, top + 0.9, 0.45, 0.12, 0.55, 0.78, FIN_LIGHT, finFar);
      for (let k = 2; k <= 7; k++) f.bar(b, u0, u1, Y + k * H + 0.5, Y + k * H + 0.58, 0, 0.56, C.dark, 'near');
    };
    finScreen(south, 0.4, 9.2);
    finScreen(south, 11.0, 26.5, y0 - 0.8);
    finScreen(east, 12.5, 32.0);
    finScreen(east, 34.0, east.len - 0.4);
    for (const k of [2, 3, 4]) south.bar(b, 9.2, 13.5, Y + k * H + 2.2, Y + k * H + 2.8, -0.6, 0.1, DUCT, 'near');

    // North-east aqua-glass accent bays on east face (03)
    east.panel(b, 0.1, 11.5, 32.6, towerTop + 0.8, 0.45, AQUA, 'always');
    for (let i = 0; i <= 3; i++) {
      const u = 0.1 + (11.4 * i) / 3;
      east.bar(b, Math.max(0.1, u - 0.35), Math.min(11.5, u + 0.35), 30, towerTop + 1.2, 0, 0.75, C.white, 'far');
    }
    for (let k = 0; k <= 7; k += k ? 2 : 1) east.bar(b, 0.1, 11.5, Y + k * H - 0.55, Y + k * H + 0.45, 0, 0.72, C.white, 'far');

    // ---- West side (10): two grey stair towers, eight tall silver exhaust ducts rising past roof, and low concrete plant annexe
    for (const [u0, u1] of [
      [west.len - 18.5, west.len - 12.5],
      [6.5, 12.0],
    ]) {
      const tw = west.rect(u0, u1, -5, 1.6);
      stairTower(b, tw, 30, top + 1.8, C.grey, { on: (f) => f.n[0] * west.n[0] + f.n[1] * west.n[1] > 0.9, from: Y + 3, step: H });
    }
    // Eight tall silver exhaust ducts rising above the roofline (10)
    for (const [u, r] of [
      [west.len - 11.2, 0.28],
      [west.len - 10.4, 0.28],
      [41.0, 0.26],
      [37.5, 0.26],
      [34.0, 0.26],
      [27.5, 0.28],
      [23.5, 0.28],
      [15.0, 0.26],
    ]) {
      const p = west.at(u, 0.65);
      b.column(p[0], p[1], r, Y + H, top + 2.8, DUCT, 'far');
    }
    for (const [u, k] of [
      [30, 3],
      [22, 2],
      [14, 4],
    ])
      west.bar(b, u, u + 6, Y + k * H + 2, Y + k * H + 2.7, -0.4, 0.4, DUCT, 'mid');

    const ann = west.rect(18, west.len - 1, 1.6, 6.4);
    b.prism(ann, Y + 1.8, Y + 5, C.concrete, { top: C.deck, bottom: C.oldConcrete });
    for (let u = 20; u < west.len - 1; u += 9)
      for (const o of [2, 6]) west.bar(b, u - 0.25, u + 0.25, 29, Y + 1.8, o - 0.25, o + 0.25, C.concrete, 'mid');
    railing(b, west, 0.2, 17.5, Y + H + 0.1, 'bars', C.rail, 0.02);
    b.roofPlant(ring, top + 0.1, C.greyLouvre);
    blades(b, west.at(0.5, 0.4), west.at(west.len - 19, 0.4), top + 0.7, top + 1.7, { step: 0.25, depth: 0.15, surface: C.steel });
  },
});
