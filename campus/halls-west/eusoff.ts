import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  spline,
  type Builder,
  type FacadeRecipe,
  type P2,
  type P3,
  type Site,
} from '../../bake/builder.ts';
import {
  PAL,
  globeLamp,
  groundRange,
  polyTiledRoof,
  seatPlinth,
  slopedSlab,
  wallBox,
} from './kit.ts';

/**
 * Eusoff Hall (10 Kent Ridge Drive):
 * - Blocks A (w142219217), B & C (w142219214), D (w142219212), E (w142219213):
 *   4-storey red-brown face-brick residential wings stepping down the steep south hillside, horizontally
 *   banded at every floor by thick crisp white painted concrete slabs (~0.58 m deep), ground-floor
 *   teal-green louvred privacy screens, open-air end stair/corridor lobbies with bright 3-bar teal-green
 *   tubular steel railings, and steeply pitched terracotta-red clay-tile roofs with bold deep crimson-red
 *   fascia boards (eusoff-01.jpg, eusoff-02.jpg, eusoff-03.jpg).
 * - Sweeping elevated curved concrete courtyard walkway and stepped red-quarry-tile ramp with bright
 *   teal-green tubular railings linking the central courtyard between Blocks B/C, D and E (eusoff-03.jpg),
 *   plus uphill Kent Ridge Drive entry ramp and white spherical globe lamps (eusoff-01.jpg).
 */

const BLOCK_IDS = ['w142219217', 'w142219214', 'w142219212', 'w142219213'] as const;

function buildEusoffBlock(b: Builder, site: Site, id: string) {
  const def = site.def(id);
  const ring = clean(def.poly);
  const g = groundRange(site, ring);
  const floors = 4;
  const floorH = 3.45;
  // Seat close to lowest downhill ground so upper blocks tuck under Kent Ridge Drive (eusoff-01.jpg)
  // while revealing all 4 full storeys downhill (eusoff-03.jpg).
  const y0 = g.min + 0.12;
  const top = y0 + floors * floorH;

  seatPlinth(b, ring, g.min - 2.0, y0 + 0.1, PAL.plinthConcrete);

  // Ground floor (L1): red-brown face brick with distinctive teal-green louvred privacy screens (eusoff-03.jpg)
  const groundRecipe: FacadeRecipe = {
    wall: PAL.eusoffBrick,
    glass: PAL.tealLouvre,
    kind: 'punched',
    bay: 3.3,
    open: 0.66,
    sill: 0.35,
    head: 2.6,
    reveal: 0.22,
    // Iconic thick crisp white painted concrete floor-slab bands at every storey (eusoff-03.jpg)
    ledge: { depth: 0.42, thick: 0.58, at: 3.15, surface: PAL.whiteConcrete },
    mullion: { width: 0.08, depth: 0.06, surface: PAL.tealRail },
  };
  // Upper storeys (L2-L4): red-brown face brick, continuous sliding/louvre windows with pale green glass vents
  const upperRecipe: FacadeRecipe = {
    wall: PAL.eusoffBrick,
    glass: PAL.glassGreen,
    kind: 'punched',
    bay: 3.3,
    open: 0.68,
    sill: 0.85,
    head: 2.65,
    reveal: 0.24,
    ledge: { depth: 0.42, thick: 0.58, at: 3.15, surface: PAL.whiteConcrete },
    mullion: { width: 0.07, depth: 0.06, surface: PAL.mullionWhite },
  };
  const endWallRecipe: FacadeRecipe = {
    wall: PAL.eusoffBrick,
    glass: PAL.glassDark,
    kind: 'punched',
    bay: 5.5,
    open: 0.26,
    sill: 1.15,
    head: 2.35,
    reveal: 0.25,
    ledge: { depth: 0.38, thick: 0.54, at: 3.15, surface: PAL.whiteConcrete },
    mullion: { width: 0.07, depth: 0.05, surface: PAL.mullionWhite },
  };

  b.storeys(ring, { y0, floors: 1, floorH, base: g.min - 2.0 }, (_a, _c, len) =>
    len < 11 ? endWallRecipe : groundRecipe,
  );
  b.storeys(ring, { y0: y0 + floorH, floors: floors - 1, floorH }, (_a, _c, len) =>
    len < 11 ? endWallRecipe : upperRecipe,
  );

  // Open-air end stair/corridor lobbies with chunky white concrete slabs & bright 3-bar teal-green railings (eusoff-03.jpg)
  // Place on courtyard-facing short stair-lobby bays (8-16 m edges facing toward central court (-712, 355))
  const courtC: P2 = [-712, 355];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      c = ring[(i + 1) % ring.length];
    const len = dist2(a, c);
    if (len < 7.5 || len > 16.5) continue;
    const mid: P2 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
    const n = edgeNormal(a, c);
    if (n[0] * (courtC[0] - mid[0]) + n[1] * (courtC[1] - mid[1]) <= 0) continue;
    for (let f = 1; f < floors; f++) {
      const ySlab = y0 + f * floorH;
      // Projecting white concrete open lobby slab
      wallBox(b, a, c, 0.4, len - 0.4, ySlab - 0.48, ySlab + 0.12, 0.35, 1.85, PAL.whiteConcrete, 'mid');
      // 3-bar bright teal-green tubular railing along outer edge of lobby
      const p0: P2 = [
        a[0] + ((c[0] - a[0]) * 0.5) / len + n[0] * 1.75,
        a[1] + ((c[1] - a[1]) * 0.5) / len + n[1] * 1.75,
      ];
      const p1: P2 = [
        a[0] + ((c[0] - a[0]) * (len - 0.5)) / len + n[0] * 1.75,
        a[1] + ((c[1] - a[1]) * (len - 0.5)) / len + n[1] * 1.75,
      ];
      b.railing([p0, p1], ySlab + 0.12, 1.05, PAL.tealRail);
    }
  }

  // Steeply pitched terracotta-red clay-tile roof with bold deep crimson-red fascia board (#8E2428, eusoff-01.jpg)
  polyTiledRoof(b, ring, top, {
    tile: PAL.terracottaMid,
    fascia: PAL.eusoffFascia,
    soffit: PAL.whiteConcrete,
    overhang: 0.75,
    fasciaH: 0.44,
    pitch: 0.48,
    maxRise: 3.9,
  });
}

/**
 * Iconic sweeping curved elevated concrete walkway & stepped red-quarry-tile ramp with bright teal-green
 * railings in the central courtyard between Blocks B/C, D and E (eusoff-02.jpg, eusoff-03.jpg).
 */
function buildCourtyardCurvedWalkways(b: Builder, site: Site) {
  // Curved centerline sweeping through the open central lawn between Blocks A, B/C, D and E
  // (verified outside all building footprints: x = -724..-702, z = 348..366)
  const curvePts = spline(
    [
      [-725.5, 357.5],
      [-718.5, 355.0],
      [-711.5, 354.5],
      [-706.5, 358.5],
      [-702.5, 366.5],
    ],
    4,
  );

  const width = 3.1;
  const halfW = width / 2;
  const nSeg = curvePts.length - 1;
  const yStart = site.ground(-725.5, 357.5) + 0.6;
  const yEnd = site.ground(-702.5, 366.5) + 2.4;

  const leftRail: P2[] = [];
  const rightRail: P2[] = [];
  const deckRings: { pts: [P2, P2, P2, P2]; y0: number; y1: number }[] = [];

  for (let i = 0; i < nSeg; i++) {
    const a = curvePts[i],
      c = curvePts[i + 1];
    const n = edgeNormal(a, c);
    const t0 = i / nSeg;
    const t1 = (i + 1) / nSeg;
    const y0 = lerp(yStart, yEnd, t0);
    const y1 = lerp(yStart, yEnd, t1);

    const aL: P2 = [a[0] + n[0] * halfW, a[1] + n[1] * halfW];
    const aR: P2 = [a[0] - n[0] * halfW, a[1] - n[1] * halfW];
    const cL: P2 = [c[0] + n[0] * halfW, c[1] + n[1] * halfW];
    const cR: P2 = [c[0] - n[0] * halfW, c[1] - n[1] * halfW];

    // Sloped red quarry-tile walkway slab with deep white concrete side fascia (eusoff-03.jpg)
    slopedSlab(b, [aL, cL, cR, aR], [y0, y1, y1, y0], 0.95, PAL.quarryTile, PAL.soffitLight, PAL.creamBright, 'far');
    b.floor([aL, cL, cR, aR], (y0 + y1) / 2);

    // Support columns under elevated sections
    if (i % 3 === 1) {
      const gx = site.ground(a[0], a[1]);
      if (y0 - 0.9 > gx) {
        b.column(a[0], a[1], 0.28, gx - 0.4, y0 - 0.85, PAL.whiteConcrete, 'mid');
      }
    }

    // Stepped 3-bar bright teal-green tubular railings along both sides of the curved ramp
    const hRail = 1.05;
    for (const [p0, p1] of [
      [aL, cL],
      [aR, cR],
    ] as [P2, P2][]) {
      const rn = edgeNormal(p0, p1);
      // Posts + 3 horizontal teal bars sloping cleanly with the ramp
      b.column(p0[0], p0[1], 0.035, y0, y0 + hRail, PAL.tealRail, 'near');
      for (const frac of [0.32, 0.64, 1.0]) {
        const dy = hRail * frac;
        const pA: P3 = [p0[0], y0 + dy, p0[1]];
        const pB: P3 = [p1[0], y1 + dy, p1[1]];
        const r = frac === 1.0 ? 0.05 : 0.03;
        b.face(
          [
            [pA[0], pA[1] - r, pA[2]],
            [pB[0], pB[1] - r, pB[2]],
            [pB[0], pB[1] + r, pB[2]],
            [pA[0], pA[1] + r, pA[2]],
          ],
          [rn[0], 0, rn[1]],
          PAL.tealRail,
          'mid',
        );
        b.face(
          [
            [pB[0], pB[1] - r, pB[2]],
            [pA[0], pA[1] - r, pA[2]],
            [pA[0], pA[1] + r, pA[2]],
            [pB[0], pB[1] + r, pB[2]],
          ],
          [-rn[0], 0, -rn[1]],
          PAL.tealRail,
          'mid',
        );
      }
    }
    leftRail.push(aL);
    rightRail.push(aR);
    deckRings.push({ pts: [aL, cL, cR, aR], y0, y1 });
  }

  // Secondary elevated branch connecting curved walkway cleanly down to Block E courtyard lawn
  const brA: P2 = [-709.0, 355.0];
  const brB: P2 = [-704.5, 348.5];
  const yBr0 = lerp(yStart, yEnd, 0.55);
  const yBr1 = site.ground(brB[0], brB[1]) + 0.12;
  const brHigh = Math.max(yBr0, yBr1);
  const brLow = Math.min(yBr0, yBr1);
  if (brHigh > brLow + 0.25) {
    b.stairs(yBr0 > yBr1 ? brB : brA, yBr0 > yBr1 ? brA : brB, 2.4, brLow, brHigh, PAL.quarryTile);
    b.column(brA[0], brA[1], 0.26, site.ground(brA[0], brA[1]) - 0.4, yBr0, PAL.whiteConcrete, 'mid');
  }

  // Uphill Kent Ridge Drive entry ramp into Block E with teal-green railings (eusoff-01.jpg)
  const upA: P2 = [-676.0, 312.0];
  const upB: P2 = [-683.0, 323.5];
  const yUpHigh = site.ground(upA[0], upA[1]) + 0.1;
  const yUpLow = Math.min(yUpHigh - 0.8, site.ground(upB[0], upB[1]) + 0.1);
  const uRamp: P2 = [upB[0] - upA[0], upB[1] - upA[1]];
  const uRL = Math.hypot(uRamp[0], uRamp[1]);
  const ur: P2 = [uRamp[0] / uRL, uRamp[1] / uRL];
  const vr: P2 = [-ur[1], ur[0]];
  const rp = (a: P2, s: number): P2 => [a[0] + vr[0] * s, a[1] + vr[1] * s];
  slopedSlab(
    b,
    [rp(upA, -2.4), rp(upB, -2.4), rp(upB, 2.4), rp(upA, 2.4)],
    [yUpHigh, yUpLow, yUpLow, yUpHigh],
    0.4,
    PAL.greyPaver,
    PAL.plinthConcrete,
    PAL.whiteConcrete,
    'mid',
  );
  b.railing([rp(upA, -2.2), rp(upB, -2.2)], (yUpHigh + yUpLow) / 2, 1.0, PAL.tealRail);
  b.railing([rp(upA, 2.2), rp(upB, 2.2)], (yUpHigh + yUpLow) / 2, 1.0, PAL.tealRail);

  // Trimmed hedges & white spherical globe lamps along Kent Ridge Drive and central courtyard (eusoff-01.jpg, eusoff-02.jpg)
  b.planting(
    clean([
      [-698, 314],
      [-679, 307],
      [-677, 312],
      [-696, 319],
    ]),
    { size: 1.5, density: 1.3 },
  );
  globeLamp(b, -687, 315, site.ground(-687, 315), 3.6);
  globeLamp(b, -709, 380, site.ground(-709, 380), 3.0);
  globeLamp(b, -695, 378, site.ground(-695, 378), 3.0);
}

export default defineBuilding({
  id: 'halls-west-eusoff',
  replaces: [...BLOCK_IDS],
  replacesRoads: ['w142219256', 'w142219257'],
  sources: [
    '/home/ubuntu/nus-simulator-app/.audit/dossiers/halls/eusoff-01.jpg: Kent Ridge Drive uphill view, steeply pitched terracotta-red clay-tile roofs with deep crimson-red fascia boards, white soffits, uphill entry ramp with teal-green railings, white globe lamp, trimmed hedges',
    '/home/ubuntu/nus-simulator-app/.audit/dossiers/halls/eusoff-02.jpg: stepped 4-storey red-brown face-brick residential wings, terracotta-red pitched roofs, open staircases with teal-green railings',
    '/home/ubuntu/nus-simulator-app/.audit/dossiers/halls/eusoff-03.jpg: 4-storey red face-brick walls banded by thick crisp white concrete floor slabs, ground-floor teal-green louvred privacy screens, open end stair lobbies with 3-bar teal-green railings, sweeping curved red-quarry-tile elevated walkway/ramp',
    'OSM footprints w142219217 (Block A), w142219214 (Block B and C), w142219212 (Block D), w142219213 (Block E)',
  ],
  guesses: [
    'All four residential block complexes (A, B&C, D, E) share the uniform red-brick + thick white horizontal band + teal-green railing + crimson-fascia terracotta roof architecture',
    'Exact alignment of the central courtyard curved elevated ramp interpolated across the lawn between Blocks B/C, D and E',
    'Main Kent Ridge Drive hall entrance sign omitted as not shown in reference photos',
  ],
  clearTrees: [
    // Keep central courtyard lawn and elevated ramp clear for eye-level views matching eusoff-03.jpg
    [
      [-734, 340],
      [-696, 338],
      [-694, 392],
      [-732, 394],
    ],
  ],
  build(b, site) {
    for (const id of BLOCK_IDS) buildEusoffBlock(b, site, id);
    buildCourtyardCurvedWalkways(b, site);

    // Signature courtyard ornamental tree beside Block D lawn (eusoff-03.jpg right)
    b.tree({ x: -707, z: 365, radius: 3.4, species: 'broadleaf', y: site.ground(-707, 365) });
  },
});
