import { clean, defineBuilding, inside, surf, type Builder, type P2, type Site } from '../../bake/builder.ts';
import { C, Face, bladeSign, blades, faces, galleryBlock, globeLamp, infill, inset, linkBridge, pipes, railing, stairTower, tube } from './kit.ts';

const WHITE_PAINT = surf('render', '#dddfe0'),
  BRICK = surf('brick', '#8e4636'),
  E1A_GREY = surf('render', '#a9aeb6'),
  E1A_GLASS = surf('glass', '#2f4a46'),
  E2_WHITE = surf('render', '#d6d8d6'),
  E2_LOUVRE = surf('metal', '#55524c'),
  E2_LOUVRE_FAR = surf('louvre', '#55524c'),
  TOWER = surf('render', '#8c8d8b'),
  YELLOW_SOFFIT = surf('render', '#e0c24d'),
  RED_PIPE = surf('metal', '#b8322c'),
  STAINLESS = surf('metal', '#c7cbcd'),
  BULKHEAD = surf('sign', '#e6b843');

/** Deep off-wall dark grey-brown louvre band (6 blades, 1.2 m high) held 0.85 m off the slab on full-height slim black posts (e2-e3-e3a/01). */
function deepLouvreBand(b: Builder, f: Face, u0: number, u1: number, y0: number, floors: number, floorH: number) {
  const out = 0.85;
  for (let k = 0; k < floors; k++) {
    const y = y0 + k * floorH + 1.85;
    blades(b, f.at(u0, out), f.at(u1, out), y, y + 1.2, { step: 0.24, depth: 0.1, surface: E2_LOUVRE, far: E2_LOUVRE_FAR, tilt: 0.65 });
  }
  const n = Math.max(1, Math.round((u1 - u0) / 3.8));
  for (let i = 0; i <= n; i++) {
    const u = u0 + ((u1 - u0) * i) / n;
    f.bar(b, u - 0.045, u + 0.045, y0 - 0.2, y0 + floors * floorH, out - 0.1, out - 0.01, C.dark, 'mid');
    for (let k = 1; k <= floors; k += 2) {
      f.bar(b, u - 0.035, u + 0.035, y0 + k * floorH - 0.25, y0 + k * floorH - 0.15, 0, out - 0.05, C.dark, 'near');
    }
  }
}

export default defineBuilding({
  id: 'cde-e1-e2',
  replaces: ['w139976284', 'w139976357', 'w139974570', 'w628777635'],
  replacesRoads: ['w1512782318'],
  sources: [
    'realism refs e1-e1a-ew1/01, 02, 03, 04 (KartaView, 2023): E1 lane side with 4 mixed ground bay types (brick + wire-mesh windows, stainless double doors on steps with rails, tall white louvre doors, equipment cage & AC condensers), fat white downpipes with collars at every column, horizontal red/white conduits, yellow-soffit link bridge to EW1',
    'realism refs e1-e1a-ew1/05, 06: E1A six white bands with dark green ribbon windows over two-storey pale-grey podium with two 1.6 m round louvres, continuous ground ribbon window, right-end corner-windowed stair tower, young conical trees and E1A orange-topped totem',
    'realism refs e2-e3-e3a/01, 02 (2006): E2 deep dark grey-brown louvre bands standing 0.85 m off the wall on slim black posts every 2.6 m, kinked white downpipes, open undercroft with white square columns and hanging dark-glazed mezzanine box, blank grey panelled stair towers, globe lamps, rain tree & palms',
    'OSM w139976284, w139976357, w139974570, w628777635: outlines',
  ],
  guesses: [
    'E1 upper floors and east side repeat the gallery and louvre rhythm of E2',
    'E1A rear (east) facade',
    'E2 appearance since 2006',
    'E2A: no photo found, drawn neutrally in the E2 white-band manner',
  ],
  build(b: Builder, site: Site) {
    // ---- E1: eight storeys up from the service lane beside EW1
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
      band: WHITE_PAINT,
      bandH: 1.05,
      base: 34,
      rail: 'rails',
      railFrom: 1,
      parapet: 0.9,
      recipe: (_a, _c, len) =>
        len > 30 ? infill(C.offWhite, C.darkGlass, { bay: 2.4 }) : len > 10 ? infill(C.grey, C.darkGlass, { kind: 'punched', bay: 4, open: 0.4 }) : { ...infill(C.grey), kind: 'blank' },
      columns: { every: 5.4, size: 0.55, surface: WHITE_PAINT },
    });
    for (const f of [road, back]) {
      deepLouvreBand(b, f, 0.5, f.len - 0.5, Y1 + 2 * H1, 6, H1);
      // Fat white downpipes at every structural bay (01, 02)
      const pipeUs: number[] = [];
      for (let u = 5.4; u < f.len - 2; u += 5.4) pipeUs.push(u);
      pipes(b, f, pipeUs, Y1 - 0.4, top1, 0.08, 0.13, WHITE_PAINT);
    }

    // E1 ground floor along the service lane: 4 mixed bay types + service clutter (e1-e1a-ew1/01, 02)
    const bayW = 5.4;
    // Continuous overhead white & red conduits along the Level 2 slab edge
    road.bar(b, 0.4, road.len - 0.4, Y1 + 2.86, Y1 + 2.94, -0.05, 0.12, WHITE_PAINT, 'near');
    road.bar(b, 0.4, road.len - 0.4, Y1 + 2.72, Y1 + 2.79, -0.08, 0.08, RED_PIPE, 'near');

    for (let u = 0.4, bi = 0; u < road.len - bayW; u += bayW, bi++) {
      const kind = bi % 4;
      const g = site.ground(...road.at(u + bayW / 2, 0.6));
      const yBase = Math.min(Y1 - 0.5, g - 0.3);
      if (kind === 0) {
        // Brick to sill + dark wire-mesh gridded windows above + AC condenser on kerb (02)
        road.bar(b, u, u + bayW - 0.25, yBase, Y1 + 1.45, -0.35, -0.08, BRICK, 'mid');
        road.panel(b, u + 0.1, u + bayW - 0.35, Y1 + 1.48, Y1 + 2.78, -0.14, C.darkGlass, 'far');
        for (let k = 0; k <= 3; k++) {
          const mu = u + 0.1 + ((bayW - 0.45) * k) / 3;
          road.bar(b, mu - 0.03, mu + 0.03, Y1 + 1.48, Y1 + 2.78, -0.14, -0.07, C.steel, 'near');
        }
        road.bar(b, u + 0.1, u + bayW - 0.35, Y1 + 2.15, Y1 + 2.21, -0.14, -0.07, C.steel, 'near');
        // White AC condenser unit on kerb (01)
        road.bar(b, u + 0.6, u + 1.55, g, g + 0.85, 0.08, 0.48, WHITE_PAINT, 'near');
      } else if (kind === 1) {
        // Full brick flank + stainless steel double doors on raised concrete step + bulkhead lamp (02)
        road.bar(b, u, u + 1.8, yBase, Y1 + 2.8, -0.35, -0.08, BRICK, 'mid');
        road.panel(b, u + 1.85, u + 4.35, Y1 - 0.05, Y1 + 2.45, -0.12, STAINLESS, 'mid');
        road.bar(b, u + 3.08, u + 3.12, Y1 - 0.05, Y1 + 2.45, -0.12, -0.07, C.dark, 'near');
        road.bar(b, u + 2.6, u + 3.6, Y1 + 2.55, Y1 + 2.68, -0.1, 0.04, BULKHEAD, 'near');
        // Raised concrete step + short steel rails (01)
        road.bar(b, u + 1.7, u + 4.5, yBase, Y1 - 0.05, -0.1, 0.85, C.concrete, 'near');
        road.bar(b, u + 1.75, u + 1.82, Y1 - 0.05, Y1 + 0.85, 0.72, 0.79, C.steel, 'near');
        road.bar(b, u + 4.4, u + 4.47, Y1 - 0.05, Y1 + 0.85, 0.72, 0.79, C.steel, 'near');
        road.bar(b, u + 4.4, u + bayW - 0.25, yBase, Y1 + 2.8, -0.35, -0.08, BRICK, 'mid');
      } else if (kind === 2) {
        // Tall white louvre double doors + galvanized steel equipment cage (01)
        road.bar(b, u, u + 2.3, yBase, Y1 + 2.8, -0.35, -0.1, surf('louvre', '#d5d6d0'), 'mid');
        road.bar(b, u + 2.35, u + bayW - 0.25, yBase, Y1 + 1.6, -0.35, -0.08, BRICK, 'mid');
        road.panel(b, u + 2.4, u + bayW - 0.35, Y1 + 1.62, Y1 + 2.75, -0.14, C.darkGlass, 'mid');
        // Corrugated steel utility cage standing off the kerb (01)
        road.bar(b, u + 2.5, u + 4.7, g, g + 1.65, 0.05, 1.15, surf('louvre', '#b7b9b5'), 'near');
        road.bar(b, u + 2.4, u + 4.8, g + 1.65, g + 1.78, 0.0, 1.25, C.dark, 'near');
      } else {
        // Brick base + tall high windows + mounted AC unit above (01)
        road.bar(b, u, u + bayW - 0.25, yBase, Y1 + 1.55, -0.35, -0.08, BRICK, 'mid');
        road.panel(b, u + 0.15, u + bayW - 0.4, Y1 + 1.58, Y1 + 2.75, -0.14, C.darkGlass, 'far');
        road.bar(b, u + 3.4, u + 4.35, Y1 + 1.8, Y1 + 2.45, 0.02, 0.45, WHITE_PAINT, 'near');
      }
      // Downpipe collar ring at slab edge
      road.bar(b, u + bayW - 0.35, u + bayW + 0.05, Y1 + 2.6, Y1 + 2.95, 0.02, 0.3, WHITE_PAINT, 'near');
    }
    b.barrier([road.at(0, -0.1), road.at(road.len, -0.1)], 34, Y1 + 3);

    // Link bridge from EW1 over the service lane: white concrete with open rail sides and yellow soffit (01, 08)
    const p0: P2 = [-589.6, -202.2],
      p1: P2 = [-601.6, -196.7],
      axis = new Face(p0, p1);
    linkBridge(b, site, axis.rect(0, axis.len, -1.6, 1.6), [Y1 + H1 + 0.1], {
      side: WHITE_PAINT,
      soffit: YELLOW_SOFFIT,
      roof: Y1 + 2 * H1 - 0.9,
      ends: (f) => f.len < 4,
    });

    // ---- E1A: six white bands with dark green ribbon windows over a 2-storey pale-grey podium (05, 06)
    const ea = clean(site.def('w139976357').poly),
      fa = faces(ea),
      west = fa.reduce((m, f) => (f.n[0] < -0.8 && f.len > m.len ? f : m), new Face([0, 0], [0.1, 0]));
    const PA = 41.4,
      YA = 32;
    b.prism(ea, 29, PA, E1A_GREY, { top: C.deck });
    const tower = inset(ea, (f) => (f.n[0] < -0.8 ? (f.is(west) ? 7 : 5) : 0.2));
    const topA = galleryBlock(b, tower, {
      y0: PA,
      floors: 6,
      floorH: 3.4,
      depth: (f) => (f.len > 30 ? 0.65 : 0.05),
      band: WHITE_PAINT,
      bandH: 1.55,
      base: PA - 1,
      parapet: 0.85,
      recipe: (_a, _c, len) => (len > 30 ? infill(E1A_GREY, E1A_GLASS, { sill: 0.4, head: 1.9, bay: 2.4 }) : { ...infill(E1A_GREY), kind: 'blank' }),
    });
    // Left and right grey stair towers with stacked corner green windows (06)
    for (const [u, w] of [
      [-0.5, 7.5],
      [west.len - 7, 7.5],
    ])
      stairTower(b, west.rect(u, u + w, -13, -4), 30, topA + 1.8, E1A_GREY, { on: (f) => f.n[0] < -0.8, from: PA + 1.8, step: 3.4, round: false, glass: E1A_GLASS });

    // Podium front (06): two big 1.6 m round louvres + continuous dark-green ground ribbon window + ribbed grey plinth
    for (const u of [west.len * 0.34, west.len * 0.64]) {
      west.disc(b, u, PA - 3.3, 0.88, 0.02, surf('render', '#c4c8ce'));
      west.disc(b, u, PA - 3.3, 0.78, 0.04, C.greyLouvre);
    }
    west.panel(b, 0.8, west.len - 0.8, YA + 1.5, YA + 3.5, 0.03, E1A_GLASS, 'far');
    west.panel(b, 0.8, west.len - 0.8, YA - 1.5, YA + 1.5, 0.03, C.greyLouvre, 'mid');
    for (let u = 0.8; u <= west.len - 0.8; u += 1.45) west.bar(b, u - 0.04, u + 0.04, YA - 1.5, YA + 3.5, 0.03, 0.1, C.steel, 'near');
    west.bar(b, 0.8, west.len - 0.8, YA + 2.9, YA + 2.98, 0.03, 0.1, C.steel, 'near');
    // Young conical trees & clipped hedge along E1A front (06)
    for (let u = 4; u < west.len - 8; u += 5.5) {
      const p = west.at(u, 2.8);
      b.tree({ x: p[0], z: p[1], y: site.ground(p[0], p[1]), radius: 2.0, species: 'slim' });
    }
    const sp = west.at(west.len - 5.5, 1.5);
    bladeSign(b, site, sp, west.at(west.len - 5.5, 20), 'E1A', '11 Engineering Drive 1');

    // ---- E2: three deep-louvred floors over an open white-column undercroft (e2-e3-e3a/01, 02)
    const e2 = clean(site.def('w139974570').poly),
      f2 = faces(e2),
      G2 = 46.2,
      H2 = 3.9,
      U2 = G2 + 5.0;
    b.prism(e2, 40, G2, C.concrete, { top: surf('paver', '#5f5753') });
    // Recessed open undercroft + hanging dark-glazed mezzanine box on the south side (01)
    b.storeys(inset(e2, (f) => (f.len > 50 ? 5.2 : 1.2)), { y0: G2, floors: 1, floorH: 5 }, (a, c, len) =>
      len > 30 && (Math.round(a[0] + c[0]) & 1) === 0 ? infill(E2_WHITE, C.darkGlass, { sill: 2.3, head: 4.4 }) : infill(C.offWhite, C.darkGlass, { sill: 1, head: 4 }),
    );
    const top2 = galleryBlock(b, e2, {
      y0: U2,
      floors: 3,
      floorH: H2,
      depth: (f) => (f.len > 50 ? 1.45 : 0.15),
      band: E2_WHITE,
      bandH: 1.05,
      base: U2 - 0.4,
      parapet: 0.7,
      rail: 'rails',
      recipe: (_a, _c, len) => (len > 50 ? infill(C.offWhite, C.darkGlass) : { ...infill(TOWER), kind: 'blank' }),
    });
    for (const f of f2.filter((q) => q.len > 50)) {
      // Signature deep off-wall horizontal louvre bands on slim full-height black posts (01)
      deepLouvreBand(b, f, 0.4, f.len - 0.4, U2, 3, H2);
      // Tall white square columns across the open ground-floor undercroft (01)
      for (let u = 3; u < f.len; u += 9.2) f.bar(b, u - 0.3, u + 0.3, 40, U2 - 0.9, -1.45, -0.85, E2_WHITE, 'far');
      // Hanging dark-glazed mezzanine bays under the first slab (01)
      for (const [u0, u1] of [
        [10, 24],
        [44, 58],
      ]) {
        if (u1 < f.len - 4) {
          f.bar(b, u0, u1, U2 - 3.6, U2 - 0.9, -3.4, -1.3, E2_WHITE, 'mid');
          f.panel(b, u0 + 0.3, u1 - 0.3, U2 - 3.1, U2 - 1.2, -1.26, C.darkGlass, 'mid');
        }
      }
      // Thick white downpipes that kink diagonally back at the base (e2-e3-e3a/01)
      for (const u of [9, 28, 47, 66, 85].filter((x) => x < f.len - 2)) {
        f.bar(b, u - 0.12, u + 0.12, U2 - 0.9, top2, 0.06, 0.3, E2_WHITE, 'mid');
        tube(b, f.p(u, U2 - 0.9, 0.18), f.p(u - 1.4, U2 - 2.6, -1.0), 0.11, E2_WHITE, 'mid', 6);
        f.bar(b, u - 1.52, u - 1.28, G2, U2 - 2.55, -1.12, -0.88, E2_WHITE, 'mid');
      }
      railing(b, f, 0.3, f.len - 0.3, G2, 'bars', C.rail);
    }
    // Blank grey rough-render stair towers with vertical panel joints (02)
    const n2 = f2.reduce((m, f) => (f.n[1] < m.n[1] ? f : m)),
      s2 = f2.filter((f) => f.n[1] > 0.8).reduce((m, f) => (f.b[1] > m.b[1] ? f : m));
    stairTower(b, n2.rect(1, n2.len - 9, -1, 5.5), 39, top2 + 1.6, TOWER);
    stairTower(b, new Face(s2.a, s2.b).rect(0, s2.len, -5, 0.6), 44, top2 + 2.4, TOWER);
    for (const u of [2.2, 4.2]) {
      const p = n2.at(u + 1, 2.5);
      b.column(p[0], p[1], 0.85, top2 + 1.6, top2 + 3.5, surf('paint', '#3f6fa8'), 'far');
    }
    // Lawn globe lamps, rain tree and palms beside E2 (01)
    const lawn: P2[] = [[-544, -330], [-552, -346], [-538, -318]];
    for (const [x, z] of lawn) if (!inside(e2, x, z)) globeLamp(b, site, x, z);
    b.tree({ x: -545, z: -339, y: site.ground(-545, -339), radius: 5.5, species: 'raintree' });
    b.tree({ x: -548, z: -326, y: site.ground(-548, -326), radius: 2.2, species: 'palm' });

    // ---- E2A (no photo found; drawn neutrally after E2)
    const e2a = clean(site.def('w628777635').poly);
    galleryBlock(b, e2a, {
      y0: 46.8,
      floors: 4,
      floorH: 3.9,
      depth: (f) => (f.len > 18 ? 1.3 : 0.6),
      band: E2_WHITE,
      bandH: 1.05,
      base: 42,
      parapet: 0.7,
      recipe: infill(C.offWhite, C.darkGlass),
    });
  },
});
