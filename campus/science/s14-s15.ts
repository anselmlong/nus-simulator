import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  offset,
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
  louvreBand,
  outwardEdge,
  PAL,
  wallBox,
  wallText,
} from './kit.ts';

/**
 * S14 (w140087728), S15 (w141906507), their Science Drive 2 link bridge, and the twin-deck
 * raw-concrete S15-S17 bridge over Lower Kent Ridge Road (w142075144).
 *
 * Synthesizes:
 * - s14-01.jpg & s15-01.jpg (2007) and s15-02.jpg (2022): twin 6-storey blocks with 5 lower
 *   levels of crisp white slab bands, recessed dark strip glazing, and prominent brown-grey
 *   horizontal slatted louvre bands on slender vertical posts; set-back 6th floor of blue-tinted
 *   glazing under a gently curved overhanging silver-grey metal roof; tall blank white stair/lift
 *   tower between S14 and S15 with wide recessed dark windows; open white railed end balconies on
 *   S15's east bay; maroon and lime foreground hedges.
 * - s14-s15-02.jpg (2022): white steel-deck bridge spanning Science Drive 2 between S14 and S15.
 * - s15-s17-bridge-01.jpg (2022): two stacked open raw-concrete decks (L3 and L4) over Lower Kent
 *   Ridge Road on tall square concrete columns, timber-brown soffits, stainless rails, planted top
 *   parapets, and a "7m" height-limit sign.
 * - Note: 2007 "COMPUTING S15" sign is obsolete and omitted; "SCIENCE S14" is retained.
 */

const S14_ID = 'w140087728';
const S15_ID = 'w141906507';
const BRIDGE_ROAD_ID = 'w142075144';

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
  const floorH = 3.8; // 5 lower floors = 19.0 m
  const yL5Top = y0 + lowerFloors * floorH;
  const topFloorH = 3.7; // 6th set-back floor = 22.7 m to curved roof eaves (+1.6 m rise -> ~24.3 m!)
  const yRoofEave = yL5Top + topFloorH;

  const stripBase: FacadeRecipe = {
    kind: 'ribbon',
    wall: PAL.whiteWall,
    glass: PAL.glassDark,
    spandrel: PAL.whiteWall,
    bay: 2.2,
    sill: 1.05,
    head: 2.8,
    reveal: 0.35,
    endPier: 0.5,
    mullion: { width: 0.06, depth: 0.06, surface: PAL.steelDark },
  };
  const endBlank: FacadeRecipe = {
    kind: 'punched',
    wall: PAL.whiteWall,
    glass: PAL.glassDark,
    bay: 4.4,
    open: 0.36,
    sill: 1.1,
    head: 2.7,
    reveal: 0.25,
    endPier: 1.2,
  };

  // Lower 5 storeys main mass
  b.storeys(
    poly,
    { y0, floors: lowerFloors, floorH, parapet: 0.45, base: yBase },
    (_a, _c, len) => (len > 16 ? stripBase : endBlank),
  );
  b.roof(poly, yL5Top, 0.45, PAL.roofDeck, PAL.whiteWall);

  // Add the signature Science brown-grey horizontal slat louvre bands along long north & south facades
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
      // Crisp white slab band line
      wallBox(b, a, c, 0, L, fy, fy + 0.22, 0.01, 0.32, PAL.whiteWall, 'mid');
      // Horizontal slatted brown-grey louvre band on thin vertical rods (s14-01, s15-01, s15-02)
      if (uEnd - uStart > 4.0 && f >= 0) {
        louvreBand(b, a, c, uStart, uEnd, fy + 2.5, fy + floorH - 0.02, {
          out: 0.34,
          depth: 0.14,
          surface: PAL.louvreBrown,
          postStep: 3.6,
          postSurf: PAL.steel,
          reach: 'mid',
        });
      }
      // Open white balcony railings on the non-louvred end bay (s15-02.jpg east end / s14-01.jpg east end)
      if (isNorth && opts.balconyEnd === 'east' && uEnd < L - 2.0 && f >= 1) {
        wallBox(b, a, c, uEnd + 0.3, L - 0.4, fy + 0.05, fy + 0.35, 0.01, 0.95, PAL.whiteWall, 'mid');
        wallBox(b, a, c, uEnd + 0.3, L - 0.4, fy + 0.35, fy + 1.15, 0.82, 0.9, PAL.steelLight, 'near');
      }
      if (isNorth && opts.balconyEnd === 'west' && uStart > 2.0 && f >= 1) {
        wallBox(b, a, c, 0.4, uStart - 0.3, fy + 0.05, fy + 0.35, 0.01, 0.95, PAL.whiteWall, 'mid');
        wallBox(b, a, c, 0.4, uStart - 0.3, fy + 0.35, fy + 1.15, 0.82, 0.9, PAL.steelLight, 'near');
      }
    }

    // "SCIENCE S14" sign on the 4th-floor white band facing Lower Kent Ridge Road (s14-01.jpg)
    if (isNorth && opts.sign) {
      wallText(b, a, c, opts.sign, {
        fromLeft: 8.5,
        y: y0 + 3 * floorH + 0.32,
        height: 0.52,
        out: 0.38,
        surface: PAL.signDark,
        reach: 'far',
      });
    }
  }

  // Set-back 6th floor of blue-tinted clerestory glazing under overhanging gently-curved metal roof (s14-01, s15-01)
  const topRing = offset(poly, -1.35);
  b.storeys(
    topRing,
    { y0: yL5Top, floors: 1, floorH: topFloorH, parapet: 0 },
    {
      kind: 'curtain',
      wall: PAL.whiteWall,
      glass: PAL.glassBlueMid,
      spandrel: PAL.whiteWall,
      bay: 2.0,
      sill: 0.75,
      head: topFloorH - 0.45,
      reveal: 0.08,
      endPier: 0.3,
      mullion: { width: 0.06, depth: 0.08, surface: PAL.steelLight },
    },
  );

  // Gently curved overhanging silver-grey metal roof (overhangs ~1.9 m past the main facade)
  barrelRoofOnRing(b, poly, yRoofEave - 0.25, 1.55, {
    overhang: 1.85,
    roofSurf: PAL.roofMetal,
    gableSurf: PAL.whiteWall,
  });

  // Slender perimeter roof-overhang struts along long edges
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const c = poly[(i + 1) % poly.length];
    const L = dist2(a, c);
    if (L < 25) continue;
    const n = edgeNormal(a, c);
    const steps = Math.max(4, Math.round(L / 7.5));
    for (let k = 1; k < steps; k++) {
      const t = k / steps;
      const px = lerp(a[0], c[0], t) + n[0] * 1.1;
      const pz = lerp(a[1], c[1], t) + n[1] * 1.1;
      b.column(px, pz, 0.07, yL5Top + 0.4, yRoofEave - 0.55, PAL.steelLight, 'near');
    }
  }
}

export default defineBuilding({
  id: 'science-s14-s15',
  replaces: [S14_ID, S15_ID],
  replacesRoads: [BRIDGE_ROAD_ID],
  sources: [
    '.audit/dossiers/science/s14-01.jpg: 2007 S14 north face, brown-grey louvre bands, curved overhanging metal roof, blue top floor, white stair tower, "SCIENCE S14" sign',
    '.audit/dossiers/science/s15-01.jpg: 2007 S15 north face, louvre bands, curved metal roof, tall white shared stair tower, S15-S17 twin concrete bridge on left',
    '.audit/dossiers/science/s15-02.jpg: 2022 S15 east end open railed balconies, louvre bands, maroon/lime hedges, bridge columns',
    '.audit/dossiers/science/s14-s15-02.jpg: 2022 white steel-deck bridge spanning Science Drive 2 between S14 and S15',
    '.audit/dossiers/science/s15-s17-bridge-01.jpg: 2022 twin-deck raw-concrete S15-S17 bridge with timber soffits, stainless rails, planted parapets, 7m height sign',
    'docs/sources/science.md: S14 & S15 levels 1-6 (24.6 m), S15-S17 bridge at L3 & L4, colour samples',
    'OSM w140087728, w141906507, w142075144: footprints and bridge line',
  ],
  guesses: [
    'south facades of S14 and S15 repeat the documented north white-slab and louvre pattern',
    'exact deck elevation of the S14-S15 Science Drive 2 enclosed link bridge',
    'stair tower place beside Science Drive 2, set clear of the carriageway',
  ],
  build(b: Builder, site: Site) {
    const s14Poly = clean(site.def(S14_ID).poly);
    const s15Poly = clean(site.def(S15_ID).poly);

    // --- 1. S14 (6 storeys, curved metal roof, SCIENCE S14 sign) ---
    buildScienceLouvreBlock(b, site, s14Poly, {
      louvreSkipStart: 1.0,
      louvreSkipEnd: 7.5, // east recessed balcony bay right beside the tall stair tower (s14-01.jpg)
      balconyEnd: 'east',
      sign: 'SCIENCE S14',
    });

    // --- 2. S15 (6 storeys, curved metal roof, open railed east end balconies) ---
    buildScienceLouvreBlock(b, site, s15Poly, {
      louvreSkipStart: 1.0,
      louvreSkipEnd: 10.5, // east open railed balcony bay (s15-02.jpg)
      balconyEnd: 'east',
    });

    // --- 3. Tall White Shared Stair/Lift Tower at the S14-S15 Junction (s14-01.jpg, s15-01.jpg) ---
    const gT = site.ground(397.5, -49.5);
    const uS: P2 = [0.903, -0.43];
    const towerRing = localRect([397.5, -50.2], uS, 0.6, 7, -5.8, 5.8);
    const yTowerTop = gT + 25.8;
    b.prism(towerRing, gT - 2.0, yTowerTop, PAL.whiteWall, { top: PAL.roofDeck, reach: 'always' });
    b.roof(towerRing, yTowerTop, 0.8, PAL.roofDeck, PAL.whiteWall);
    // Wide dark recessed stair windows on the east/west side faces of the tall white tower (s14-01.jpg, s15-01.jpg)
    for (let i = 0; i < towerRing.length; i++) {
      const a = towerRing[i];
      const c = towerRing[(i + 1) % towerRing.length];
      const L = dist2(a, c);
      const n = edgeNormal(a, c);
      // Side walls facing NE/SW along the road (n roughly perpendicular to uS -> n[1] < -0.5 or > 0.5)
      if (Math.abs(n[1]) > 0.6) {
        for (let f = 1; f <= 6; f++) {
          const wy = gT + f * 3.7 - 2.0;
          wallBox(b, a, c, 1.4, L - 1.4, wy, wy + 1.85, 0.01, 0.14, PAL.glassDark, 'mid');
        }
      }
    }

    // --- 4. S14-S15 White Steel-Deck Link Bridge over Science Drive 2 (s14-s15-02.jpg) ---
    // Clear road drive-through headroom (~5.0 m above Science Drive 2 at (394, -57), g≈13.3 m)
    const yRoadLink = site.ground(395.5, -55.0);
    bridgeSpan(b, site, [391.5, -46.5], [401.5, -58.5], 6.8, yRoadLink + 5.2, {
      deckSurf: PAL.concrete,
      soffitSurf: PAL.whiteWall,
      sideSurf: PAL.whiteWall,
      roofH: 3.4,
      roofSurf: PAL.roofMetal,
      enclosedGlass: PAL.glassDark,
    });

    // --- 5. Twin-Deck Raw-Concrete S15-S17 Bridge over Lower Kent Ridge Road (w142075144, s15-s17-bridge-01.jpg) ---
    // Spans from S15 NE flank (454.5, -82.0) across Lower Kent Ridge Road to S17 SW flank (443.5, -106.5)
    const pS15: P2 = [454.5, -82.0];
    const pS17: P2 = [443.5, -106.5];
    const gMidRoad = site.ground(449.0, -94.2); // ~9.7 m
    const yDeckL3 = gMidRoad + 7.4; // ~17.1 m (clear 7 m vehicle headroom underneath!)
    const yDeckL4 = yDeckL3 + 3.85; // ~20.95 m (upper open deck!)

    // Lower deck (Level 3) with tall square raw-concrete columns on each kerb & timber soffit
    bridgeSpan(b, site, pS15, pS17, 4.6, yDeckL3, {
      deckSurf: PAL.concrete,
      soffitSurf: PAL.bridgeTimber,
      sideSurf: PAL.rawConcrete,
      railSurf: PAL.steelLight,
      columnsAt: [0.14, 0.86],
      colRadius: 0.42,
      colSurf: PAL.rawConcrete,
    });
    // Upper deck (Level 4) with planted green parapets & timber soffit (s15-s17-bridge-01.jpg)
    bridgeSpan(b, site, pS15, pS17, 4.6, yDeckL4, {
      deckSurf: PAL.concrete,
      soffitSurf: PAL.bridgeTimber,
      sideSurf: PAL.rawConcrete,
      railSurf: PAL.steelLight,
      planterTop: true,
    });
    // Upper columns linking lower deck beam up to upper deck beam
    for (const f of [0.14, 0.86]) {
      const mx = lerp(pS15[0], pS17[0], f);
      const mz = lerp(pS15[1], pS17[1], f);
      const dx = pS17[0] - pS15[0];
      const dz = pS17[1] - pS15[1];
      const L = Math.hypot(dx, dz);
      const nx = -dz / L;
      const nz = dx / L;
      for (const s of [-1.9, 1.9]) {
        b.column(mx + nx * s, mz + nz * s, 0.36, yDeckL3, yDeckL4 - 0.5, PAL.rawConcrete, 'mid');
      }
    }
    // Small white "7m" height-limit sign plate on the west side of the lower deck beam (s15-s17-bridge-01.jpg)
    const [bA, bB] = outwardEdge(pS15, pS17, -0.9, -0.4);
    wallBox(b, bA, bB, 11.2, 12.6, yDeckL3 - 0.72, yDeckL3 - 0.04, 2.32, 2.42, PAL.signWhite, 'near');
    wallText(b, bA, bB, '7m', {
      fromLeft: dist2(bA, bB) - 12.45,
      y: yDeckL3 - 0.55,
      height: 0.36,
      out: 2.46,
      surface: PAL.signDark,
      reach: 'near',
    });

    // Foreground maroon & lime hedges along S15 north frontage (s15-02.jpg)
    const hedgeBand = localRect([423, -73.5], uS, -24, 22, -1.6, 1.2);
    b.planting(hedgeBand, { size: 0.75, density: 1.5 });
  },
});
