import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  offset,
  surf,
  type Builder,
  type FacadeRecipe,
  type P2,
  type Site,
} from '../../bake/builder.ts';
import {
  barrelRoofOnRing,
  bridgeSpan,
  groundRange,
  localRect,
  outwardEdge,
  PAL,
  wallBox,
  wallText,
} from './kit.ts';

/**
 * S14 (w140087728), S15 (w141906507), their Science Drive 2 link bridge, and the twin-deck
 * weathered raw-concrete S15-S17 bridge over Lower Kent Ridge Road (w142075144).
 *
 * Calibrated against .audit/realism/refs/s14-s15/ (01, 03, 05, 06, 07, 08, 09.jpg):
 * - 01.jpg, 03.jpg, 05.jpg: twin 6-storey blocks with 5 lower levels of off-white slab bands
 *   (#E4E3DF), fine multi-slat semi-open brown-grey louvre bands (#69615B) on thin vertical rods
 *   (3 m spacing) with visible balcony rails & dark windows behind; deeply set-back 6th floor of
 *   pale blue glass (#7FA6B5) under a thin gently-curved light-metal roof (#969EA0) overhanging
 *   ~2.0 m on slender struts; plain white shared stair tower with one large dark recessed square
 *   (1.8 x 1.8 m) per floor; "SCIENCE S14" sign; maroon & lime foreground hedges along S15.
 * - 06.jpg (2022): S14-S15 link underside with cream corrugated deck on white steel cross-beams,
 *   blue-framed doorway & "S15" door plate.
 * - 07.jpg & 08.jpg (2022): stained raw-concrete (#8D8880) twin-deck S15-S17 bridge on broad
 *   paired square concrete piers, warm orange-brown boarded soffits (#A0693A), white railings,
 *   planted green upper parapet, and "7m" height plate; large overarching rain trees along Lower
 *   Kent Ridge Road screening S14.
 */

const S14_ID = 'w140087728';
const S15_ID = 'w141906507';
const BRIDGE_ROAD_ID = 'w142075144';

const C_WALL = surf('render', '#E2E1DD');
const C_STAIN = surf('concrete', '#B4AFA8');
const C_LOUVRE = surf('louvre', '#69615B');
const C_GLASS_DARK = surf('glass', '#282D34');
const C_TOP_GLASS = surf('glass', '#7FA6B5');
const C_ROOF_METAL = surf('metal', '#969EA0');
const C_BR_CONC = surf('concrete', '#8D8880');
const C_BR_STAIN = surf('concrete', '#64605A');
const C_BR_SOFFIT = surf('timber', '#A0693A');
const C_LINK_CREAM = surf('metal', '#DDD6C6');
const C_DOOR_BLUE = surf('paint', '#2B628C');

/** Fine multi-slat semi-open brown-grey louvre band on slender posts with balcony rail behind (05.jpg). */
function s14LouvreFloor(b: Builder, a: P2, c: P2, uStart: number, uEnd: number, fy: number, floorH: number) {
  const L = dist2(a, c);
  // Crisp off-white slab band + subtle weathered underside drip
  wallBox(b, a, c, 0, L, fy, fy + 0.24, 0.01, 0.34, C_WALL, 'mid', false);
  wallBox(b, a, c, 0, L, fy - 0.08, fy, 0.01, 0.3, C_STAIN, 'near', false);
  if (uEnd - uStart < 3.0) return;
  // Visible horizontal stainless balcony rail behind the louvre screen (05.jpg!)
  wallBox(b, a, c, uStart, uEnd, fy + 1.02, fy + 1.09, 0.16, 0.23, PAL.steelLight, 'near', false);
  // 4 fine horizontal brown-grey louvre bars spanning upper ~1.25 m
  const yL0 = fy + floorH - 1.28;
  const yL1 = fy + floorH - 0.05;
  for (let s = 0; s < 4; s++) {
    const sy = lerp(yL0 + 0.08, yL1 - 0.08, s / 3);
    wallBox(b, a, c, uStart, uEnd, sy - 0.075, sy + 0.075, 0.35, 0.48, C_LOUVRE, s % 2 === 0 ? 'mid' : 'near', false);
  }
  // Slender vertical steel posts every ~3.1 m (05.jpg)
  const nPosts = Math.max(2, Math.round((uEnd - uStart) / 3.1));
  for (let k = 0; k <= nPosts; k++) {
    const u = lerp(uStart + 0.15, uEnd - 0.15, k / nPosts);
    wallBox(b, a, c, u - 0.03, u + 0.03, fy + 0.24, yL1 + 0.04, 0.44, 0.51, PAL.steel, 'near', false);
  }
}

function buildScienceLouvreBlock(
  b: Builder,
  site: Site,
  poly: P2[],
  opts: {
    louvreSkipStart?: number;
    louvreSkipEnd?: number;
    balconyEnd?: 'east' | 'west';
    sign?: string;
  },
) {
  const g = groundRange(site, poly);
  const yBase = g.min - 2.0;
  const y0 = g.min + 0.1;
  const lowerFloors = 5;
  const floorH = 3.72; // 5 lower floors = 18.6 m
  const yL5Top = y0 + lowerFloors * floorH;
  const topFloorH = 3.65; // set-back 6th floor under curved roof
  const yRoofEave = yL5Top + topFloorH;

  const stripBase: FacadeRecipe = {
    kind: 'ribbon',
    wall: C_WALL,
    glass: C_GLASS_DARK,
    spandrel: C_WALL,
    bay: 2.2,
    sill: 1.0,
    head: 2.68,
    reveal: 0.42,
    endPier: 0.5,
    mullion: { width: 0.06, depth: 0.06, surface: PAL.steelDark },
  };
  const endBlank: FacadeRecipe = {
    kind: 'punched',
    wall: C_WALL,
    glass: C_GLASS_DARK,
    bay: 4.4,
    open: 0.34,
    sill: 1.1,
    head: 2.6,
    reveal: 0.25,
    endPier: 1.2,
  };

  b.storeys(
    poly,
    { y0, floors: lowerFloors, floorH, parapet: 0.45, base: yBase },
    (_a, _c, len) => (len > 16 ? stripBase : endBlank),
  );
  b.roof(poly, yL5Top, 0.45, PAL.roofDeck, C_WALL);

  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const c = poly[(i + 1) % poly.length];
    const L = dist2(a, c);
    const n = edgeNormal(a, c);
    if (L < 18) continue;
    const isNorth = n[1] < -0.5;
    const uStart = isNorth ? (opts.louvreSkipStart ?? 0.8) : 0.8;
    const uEnd = isNorth ? L - (opts.louvreSkipEnd ?? 0.8) : L - 0.8;

    for (let f = 0; f < lowerFloors; f++) {
      const fy = y0 + f * floorH;
      s14LouvreFloor(b, a, c, uStart, uEnd, fy, floorH);
      // Open white railed end balconies on non-louvred end bay (01, 03, 05.jpg)
      if (isNorth && opts.balconyEnd === 'east' && uEnd < L - 2.0 && f >= 1) {
        wallBox(b, a, c, uEnd + 0.3, L - 0.4, fy + 0.05, fy + 0.34, 0.01, 0.95, C_WALL, 'mid');
        wallBox(b, a, c, uEnd + 0.3, L - 0.4, fy + 0.34, fy + 1.15, 0.82, 0.9, PAL.steelLight, 'near');
      }
      if (isNorth && opts.balconyEnd === 'west' && uStart > 2.0 && f >= 1) {
        wallBox(b, a, c, 0.4, uStart - 0.3, fy + 0.05, fy + 0.34, 0.01, 0.95, C_WALL, 'mid');
        wallBox(b, a, c, 0.4, uStart - 0.3, fy + 0.34, fy + 1.15, 0.82, 0.9, PAL.steelLight, 'near');
      }
    }

    if (isNorth && opts.sign) {
      wallText(b, a, c, opts.sign, {
        fromLeft: 8.5,
        y: y0 + 3 * floorH + 0.3,
        height: 0.52,
        out: 0.38,
        surface: PAL.signDark,
        reach: 'far',
      });
    }
  }

  // Deeply set-back 6th floor of pale blue glass (#7FA6B5) under thin overhanging curved metal roof (01, 03.jpg!)
  const topRing = offset(poly, -2.0);
  b.storeys(
    topRing,
    { y0: yL5Top, floors: 1, floorH: topFloorH, parapet: 0 },
    {
      kind: 'curtain',
      wall: C_WALL,
      glass: C_TOP_GLASS,
      spandrel: C_WALL,
      bay: 2.0,
      sill: 0.65,
      head: topFloorH - 0.45,
      reveal: 0.08,
      endPier: 0.25,
      mullion: { width: 0.06, depth: 0.08, surface: PAL.steelLight },
    },
  );
  // Perimeter roof terrace guardrail along the set-back 6th floor edge
  b.railing(offset(poly, -0.35), yL5Top + 0.45, 0.98, PAL.steelLight, null, true);

  // Thin gently-curved light-metal roof overhanging ~2.1 m past the main facade (01, 03.jpg!)
  barrelRoofOnRing(b, poly, yRoofEave - 0.2, 1.45, {
    overhang: 2.1,
    roofSurf: C_ROOF_METAL,
    gableSurf: C_WALL,
  });

  // Slender steel roof-overhang struts along long facades (01, 03.jpg)
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const c = poly[(i + 1) % poly.length];
    const L = dist2(a, c);
    if (L < 25) continue;
    const n = edgeNormal(a, c);
    const steps = Math.max(4, Math.round(L / 6.5));
    for (let k = 1; k < steps; k++) {
      const t = k / steps;
      const px = lerp(a[0], c[0], t) + n[0] * 1.25;
      const pz = lerp(a[1], c[1], t) + n[1] * 1.25;
      b.column(px, pz, 0.065, yL5Top + 0.4, yRoofEave - 0.4, PAL.steelLight, 'near');
    }
  }
}

export default defineBuilding({
  id: 'science-s14-s15',
  replaces: [S14_ID, S15_ID],
  replacesRoads: [BRIDGE_ROAD_ID],
  sources: [
    '.audit/realism/refs/s14-s15/01.jpg & 03.jpg: 2007 S15 & S14 north faces, multi-slat brown-grey louvre bands, deeply set-back pale-blue 6th floor under thin curved overhanging metal roof, plain white shared stair tower with 1.8 m dark squares, SCIENCE S14 sign, big rain trees',
    '.audit/realism/refs/s14-s15/05.jpg: 2022 S15 close-up of semi-open brown-grey louvre bands on 3 m posts over railed balconies, maroon & lime foreground hedges, open east balconies',
    '.audit/realism/refs/s14-s15/06.jpg: 2022 S14-S15 link underside — cream corrugated deck on white steel beams, blue-framed door, S15 door plate',
    '.audit/realism/refs/s14-s15/07.jpg, 08.jpg & 09.jpg: 2022-2023 weathered stained raw-concrete twin-deck S15-S17 bridge on broad paired square concrete piers, orange-brown boarded soffits, white railings, 7m height plate, arching rain trees over road',
    'OSM w140087728, w141906507, w142075144: footprints and bridge line',
  ],
  guesses: [
    'south and court facades of S14 and S15 repeat the documented north white-slab and slatted louvre facade',
    'present wall sign on S15 omitted (2007 COMPUTING S15 obsolete; current text not seen in 2022-2023 photos)',
    'exact interior layout of S14-S15 link bridge and stair tower placement clear of Science Drive 2',
  ],
  build(b: Builder, site: Site) {
    const s14Poly = clean(site.def(S14_ID).poly);
    const s15Poly = clean(site.def(S15_ID).poly);

    // --- 1. S14 & S15 ---
    buildScienceLouvreBlock(b, site, s14Poly, {
      louvreSkipStart: 1.0,
      louvreSkipEnd: 7.5,
      balconyEnd: 'east',
      sign: 'SCIENCE S14',
    });
    buildScienceLouvreBlock(b, site, s15Poly, {
      louvreSkipStart: 1.0,
      louvreSkipEnd: 10.5,
      balconyEnd: 'east',
    });

    // --- 2. Plain White Shared Stair/Lift Tower (01, 03.jpg: one large 1.8 x 1.8 m dark recessed square per floor) ---
    const gT = site.ground(397.5, -49.5);
    const uS: P2 = [0.903, -0.43];
    const towerRing = localRect([397.5, -50.2], uS, 0.6, 7, -5.8, 5.8);
    const yTowerTop = gT + 25.4;
    b.prism(towerRing, gT - 2.0, yTowerTop, C_WALL, { top: PAL.roofDeck, reach: 'always' });
    b.roof(towerRing, yTowerTop, 0.8, PAL.roofDeck, C_WALL);
    for (let i = 0; i < towerRing.length; i++) {
      const a = towerRing[i];
      const c = towerRing[(i + 1) % towerRing.length];
      const L = dist2(a, c);
      const n = edgeNormal(a, c);
      if (Math.abs(n[1]) > 0.6) {
        const uMid = L / 2;
        for (let f = 1; f <= 6; f++) {
          const wy = gT + f * 3.65 - 1.9;
          wallBox(b, a, c, uMid - 0.95, uMid + 0.95, wy, wy + 1.85, 0.01, 0.14, C_GLASS_DARK, 'mid');
        }
      }
    }

    // --- 3. S14-S15 Cream Corrugated-Underside Link Bridge over Science Drive 2 (06.jpg!) ---
    const yRoadLink = site.ground(395.5, -55.0);
    const yLinkDeck = yRoadLink + 5.1;
    bridgeSpan(b, site, [391.5, -46.5], [401.5, -58.5], 7.0, yLinkDeck, {
      deckSurf: PAL.concrete,
      soffitSurf: C_LINK_CREAM,
      sideSurf: C_WALL,
      roofH: 3.4,
      roofSurf: C_ROOF_METAL,
      enclosedGlass: C_GLASS_DARK,
    });
    // White steel cross-beams visible under the cream corrugated link deck + blue-framed doorway & S15 plate (06.jpg)
    for (const f of [0.22, 0.5, 0.78]) {
      const bx = lerp(391.5, 401.5, f);
      const bz = lerp(-46.5, -58.5, f);
      b.box([bx, yLinkDeck - 0.78, bz], [0.24, 0.24, 6.8], C_WALL, {
        yaw: Math.atan2(-12.0, 10.0),
        reach: 'near',
        collide: false,
      });
    }
    const [dA, dB] = outwardEdge([398.0, -56.0], [401.2, -59.5], -0.75, -0.66);
    const gDoor = site.ground(399.5, -57.5);
    wallBox(b, dA, dB, 0.8, 2.5, gDoor, gDoor + 2.5, 0.01, 0.14, C_DOOR_BLUE, 'near', false);
    wallBox(b, dA, dB, 1.05, 2.25, gDoor + 0.02, gDoor + 2.25, 0.12, 0.18, PAL.steelDark, 'near', false);

    // --- 4. Twin-Deck Weathered Raw-Concrete S15-S17 Bridge over Lower Kent Ridge Road (07, 08.jpg!) ---
    const pS15: P2 = [454.5, -82.0];
    const pS17: P2 = [443.5, -106.5];
    const gMidRoad = site.ground(449.0, -94.2);
    const yDeckL3 = gMidRoad + 7.35; // 7 m vehicle clearance
    const yDeckL4 = yDeckL3 + 3.85;
    const dx = pS17[0] - pS15[0];
    const dz = pS17[1] - pS15[1];
    const brLen = Math.hypot(dx, dz);
    const brYaw = Math.atan2(dz, dx);
    const nx = -dz / brLen;
    const nz = dx / brLen;

    // Lower deck (L3) & upper deck (L4) with weathered raw concrete edges & orange-brown boarded soffits (07.jpg!)
    bridgeSpan(b, site, pS15, pS17, 4.7, yDeckL3, {
      deckSurf: PAL.concrete,
      soffitSurf: C_BR_SOFFIT,
      sideSurf: C_BR_CONC,
      railSurf: PAL.signWhite,
    });
    bridgeSpan(b, site, pS15, pS17, 4.7, yDeckL4, {
      deckSurf: PAL.concrete,
      soffitSurf: C_BR_SOFFIT,
      sideSurf: C_BR_CONC,
      railSurf: PAL.signWhite,
      planterTop: true,
    });
    // Dark weathered rain-streak drip band along the underside edges of both concrete bridge girders (07, 08.jpg)
    const [bA, bB] = outwardEdge(pS15, pS17, -0.9, -0.4);
    const [bC, bD] = outwardEdge(pS15, pS17, 0.9, 0.4);
    for (const yD of [yDeckL3, yDeckL4]) {
      wallBox(b, bA, bB, 0.5, brLen - 0.5, yD - 0.58, yD - 0.42, 2.34, 2.41, C_BR_STAIN, 'mid', false);
      wallBox(b, bC, bD, 0.5, brLen - 0.5, yD - 0.58, yD - 0.42, 2.34, 2.41, C_BR_STAIN, 'mid', false);
    }

    // Broad paired SQUARE raw-concrete piers supporting both bridge decks on each kerb (07.jpg!)
    for (const f of [0.14, 0.86]) {
      const mx = lerp(pS15[0], pS17[0], f);
      const mz = lerp(pS15[1], pS17[1], f);
      for (const s of [-1.95, 1.95]) {
        const px = mx + nx * s;
        const pz = mz + nz * s;
        const gy = site.ground(px, pz);
        // Sturdy 0.9 x 0.9 m square raw-concrete lower pier + corbelled pier cap
        b.box([px, gy - 0.6, pz], [0.92, yDeckL3 - gy + 0.08, 0.92], C_BR_CONC, { yaw: brYaw, reach: 'always', collide: true });
        b.box([px, yDeckL3 - 0.92, pz], [1.18, 0.42, 1.18], C_BR_STAIN, { yaw: brYaw, reach: 'mid', collide: false });
        // Square concrete upper pier linking L3 deck to L4 deck
        b.box([px, yDeckL3, pz], [0.76, yDeckL4 - yDeckL3 - 0.5, 0.76], C_BR_CONC, { yaw: brYaw, reach: 'mid', collide: false });
      }
    }

    // White "7m" height-limit sign plate on the west face of the lower bridge girder (07.jpg!)
    wallBox(b, bA, bB, 11.2, 12.6, yDeckL3 - 0.72, yDeckL3 - 0.04, 2.34, 2.44, PAL.signWhite, 'near');
    wallText(b, bA, bB, '7m', {
      fromLeft: dist2(bA, bB) - 12.45,
      y: yDeckL3 - 0.55,
      height: 0.36,
      out: 2.48,
      surface: PAL.signDark,
      reach: 'near',
    });

    // --- 5. Overarching Rain Trees along Lower Kent Ridge Road & Maroon/Lime Hedges along S15 (03, 05, 08, 09.jpg!) ---
    for (const [tx, tz, rad] of [
      [365.0, -41.5, 8.8],
      [382.0, -50.0, 8.5],
      [413.0, -68.0, 7.6],
      [432.0, -76.5, 8.2],
    ] as const) {
      b.tree({ x: tx, z: tz, radius: rad, species: 'raintree' });
    }
    // Alternating maroon & lime low clipped hedge beds along S15's north frontage (05.jpg!)
    for (let k = 0; k < 8; k++) {
      const u0 = -22 + k * 5.4;
      const hSurf = k % 2 === 0 ? PAL.hedgeMaroon : PAL.hedgeLime;
      const seg = localRect([423, -73.5], uS, u0, u0 + 5.2, -1.2, 0.8);
      const midPt: P2 = [
        423 + uS[0] * (u0 + 2.6),
        -73.5 + uS[1] * (u0 + 2.6),
      ];
      const gh = site.ground(midPt[0], midPt[1]);
      b.prism(seg, gh - 0.25, gh + 0.68, hSurf, { reach: 'mid', collide: false, occlude: false });
    }
  },
});
