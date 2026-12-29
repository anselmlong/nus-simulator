import { clean, defineBuilding, dist2, type P2 } from '../../bake/builder.ts';
import { groundRange, localRect, PAL, wallBox, wallText } from './kit.ts';

/**
 * AS7 — The Shaw Foundation Building (w142079835, 5 Arts Link).
 *
 * Key visual features from as7-01.jpg, as7-02.jpg, lt13-01.jpg, lt-fass-01.jpg:
 * - Main 2-storey elevated office volume (L5-L6) bridging high over a monumental 3-storey
 *   open-air void/undercroft on massive smooth white cylindrical pilotis (~1.1 m dia, ~11 m tall).
 * - Deep exposed concrete waffle-grid coffered soffit under the elevated L5 bridge.
 * - Recessed 3-storey dark-blue square-gridded glass curtain-wall atrium deep inside the void.
 * - Full-height 6-storey solid white gridded-panel north anchor wing on the left (north) side.
 * - Crisp white square-gridded panel cladding with 6 regular bays of twin-pane recessed blue-tinted
 *   punched windows on L5 & L6, and raised lettering `FACULTY OF ARTS & SOCIAL SCIENCES Blk AS7`.
 * - Driveway-level white open-grid pergola porte-cochere canopy on cylindrical columns carrying
 *   `THE SHAW FOUNDATION BUILDING AS7`.
 * - Flush white parapet ringed by slender vertical lightning/telecom masts, and towering palms in
 *   the NW corner pocket.
 */

const ID = 'w142079835';

export default defineBuilding({
  id: 'fass-as7',
  replaces: [ID],
  sources: [
    'dossiers/fass/as7-01.jpg: west Arts Link front colonnade, 6-bay twin blue windows, white gridded panels, signage, pergola porte-cochere, NW palm cluster',
    'dossiers/fass/as7-02.jpg: cylindrical pilotis, concrete waffle-grid coffered soffit, recessed dark-blue square-gridded curtain-wall atrium, open-grid pergola canopy',
    'dossiers/fass/lt13-01.jpg: north flank asymmetric windows & L6 dark louvered vent, rooftop masts, NW corner proportions',
    'dossiers/fass/fass-sign-01.jpg: confirms 2020 white gridded panels & pilotis unchanged',
    'OSM w142079835 footprint (6 levels, 24.0 m)',
  ],
  guesses: [
    'east rear and south courtyard elevations repeat the white gridded panels and blue ribbon/punched windows',
    'exact interior lobby doors inside the recessed blue glass atrium',
  ],
  grades: [
    // Level the Arts Link undercroft driveway & plaza so terrain never pokes through the brick apron
    {
      ring: [
        [-604.0, 224.0],
        [-592.0, 228.0],
        [-608.0, 270.0],
        [-624.0, 264.0],
      ],
      y: 24.85,
      falloff: 5.0,
    },
  ],
  clearTrees: [
    // Clear generic trees inside the NW palm pocket & driveway so our placed palms and pergola match as7-01.jpg
    [
      [-624, 210],
      [-598, 210],
      [-618, 265],
      [-630, 260],
    ],
  ],
  build(b, site) {
    const def = site.def(ID);
    const fullRing = clean(def.poly);
    const g = groundRange(site, fullRing);

    // Local frame anchored at NW corner (-600.8, 213.0):
    // dirS runs south-southwest along Arts Link front edge e9 (-600.8,213.0) -> (-615.3,255.5) (L = 44.9 m)
    // dirE runs east-southeast into the building along north edge e10 (-600.8,213.0) -> (-570.8,223.8) (L = 31.9 m)
    const pNW: P2 = [-600.8, 213.0];
    const pSW: P2 = [-615.3, 255.5];
    const Lfront = dist2(pNW, pSW); // 44.9 m
    const dirS: P2 = [(pSW[0] - pNW[0]) / Lfront, (pSW[1] - pNW[1]) / Lfront]; // (-0.323, 0.946)
    const dirE: P2 = [dirS[1], -dirS[0]]; // (0.946, 0.323)

    const pt = (s: number, d: number): P2 => [
      pNW[0] + dirS[0] * s + dirE[0] * d,
      pNW[1] + dirS[1] * s + dirE[1] * d,
    ];
    const rect = (s0: number, s1: number, d0: number, d1: number) =>
      clean([pt(s0, d0), pt(s0, d1), pt(s1, d1), pt(s1, d0)]);

    // Ground elevations: NW corner 27.0 m, Arts Link driveway 24.7..25.5 m, east rear 33.4..34.3 m
    const yBase = g.min - 1.8;
    const yDrive = 25.0; // Driveway & undercroft plaza floor
    const yVoidCeil = 36.2; // Underside of elevated 2-storey bridge (~11.2 m clear void)
    const yL5 = 36.2;
    const yL6 = 41.0;
    const yRoof = 45.8;
    const yParapet = 47.4; // ~22.4 m above Arts Link

    // --- 1. Solid full-height north anchor wing (s = 0..14.0, d = 0..31.5) ---
    const northWing = rect(0, 14.0, 0, 31.5);
    b.prism(northWing, yBase, yRoof, PAL.as7Panel, { top: PAL.roofDeck, reach: 'always' });

    // North flank (e10: s = 0, d = 0..31.5) asymmetric blue windows & L6 louvered plant vent (lt13-01.jpg)
    const nEdgeA = pt(0, 0);
    const nEdgeB = pt(0, 31.5);
    // L6: small window + 2 windows + dark horizontal louvered vent
    for (const [u0, u1, y0, y1, surf] of [
      [8.2, 10.6, yL6 + 1.4, yL6 + 3.2, PAL.glassBlue],
      [11.6, 17.5, yL6 + 1.4, yL6 + 3.2, PAL.louvreDark],
      [8.0, 10.4, yL5 + 1.4, yL5 + 3.2, PAL.glassBlue],
      [11.2, 13.6, yL5 + 1.4, yL5 + 3.2, PAL.glassBlue],
      [14.4, 16.8, yL5 + 1.4, yL5 + 3.2, PAL.glassBlue],
      [9.5, 16.5, yL5 - 3.0, yL5 - 1.2, PAL.glassBlue],
    ] as const) {
      wallBox(b, nEdgeA, nEdgeB, u0, u1, y0, y1, 0.01, 0.09, surf, 'mid');
      wallBox(b, nEdgeA, nEdgeB, u0 - 0.08, u1 + 0.08, y0 - 0.08, y1 + 0.08, 0.0, 0.06, PAL.metalDark, 'near');
    }

    // --- 2. Elevated 2-storey bridging main block L5–L6 (s = 14.0..44.9, d = 0..29.5) ---
    const bridgeBox = rect(14.0, Lfront, 0, 29.5);
    b.prism(bridgeBox, yVoidCeil, yRoof, PAL.as7Panel, {
      top: PAL.roofDeck,
      bottom: PAL.concrete,
      reach: 'always',
    });

    // Exposed concrete waffle-grid coffered soffit under the L5 bridge (as7-02.jpg: s = 14..44.9, d = 0..15)
    const ribY0 = yVoidCeil - 0.62;
    const ribY1 = yVoidCeil + 0.04;
    for (let s = 14.0; s <= Lfront + 0.1; s += 3.1) {
      b.prism(rect(s - 0.18, s + 0.18, 0.2, 14.5), ribY0, ribY1, PAL.as7Panel, {
        reach: 'mid',
        collide: false,
        bottom: PAL.soffitLight,
        occlude: false,
      });
    }
    for (let d = 0.2; d <= 14.6; d += 3.0) {
      b.prism(rect(14.0, Lfront, d - 0.18, d + 0.18), ribY0, ribY1, PAL.as7Panel, {
        reach: 'mid',
        collide: false,
        bottom: PAL.soffitLight,
        occlude: false,
      });
    }

    // --- 3. West Arts Link facade cladding grid, 6-bay twin blue windows & signage (as7-01.jpg) ---
    // Outward-facing west edge: pSW -> pNW (so edgeNormal points WNW out toward Arts Link!)
    const wA = pSW;
    const wB = pNW;
    // Note: along wA -> wB, u = 0 is SW corner (s = 44.9), u = Lfront is NW corner (s = 0).
    // Horizontal panel reveal bands across the upper L5-L6 facade and north anchor wing
    for (let y = yDrive + 2.0; y < yParapet; y += 1.65) {
      const uStart = y >= yVoidCeil ? 0.1 : Lfront - 14.0;
      wallBox(b, wA, wB, uStart, Lfront - 0.1, y, y + 0.06, 0.01, 0.06, PAL.as7GridLine, 'near');
    }
    // Vertical panel reveal seams along the upper L5-L6 facade
    for (let u = 0.2; u < Lfront; u += 2.25) {
      const yStart = u >= Lfront - 14.0 ? yDrive : yVoidCeil;
      wallBox(b, wA, wB, u, u + 0.06, yStart, yParapet - 0.1, 0.01, 0.06, PAL.as7GridLine, 'near');
    }
    // Horizontal & vertical panel grid lines on north flank (lt13-01.jpg)
    for (let y = yDrive + 3.0; y < yParapet; y += 1.65) {
      wallBox(b, nEdgeA, nEdgeB, 0.1, 31.4, y, y + 0.06, 0.01, 0.06, PAL.as7GridLine, 'near');
    }
    for (let u = 1.5; u < 31.0; u += 2.4) {
      wallBox(b, nEdgeA, nEdgeB, u, u + 0.06, yDrive + 2.0, yParapet - 0.1, 0.01, 0.06, PAL.as7GridLine, 'near');
    }

    // Small asymmetric square windows down the left (NW) vertical strip of north anchor wing (as7-01.jpg)
    for (const wy of [28.0, 32.8, 37.6, 42.6, 45.2]) {
      const ww = wy > 44 ? 1.3 : 1.5;
      const wh = wy > 44 ? 0.9 : 1.1;
      const uL = Lfront - 4.4;
      wallBox(b, wA, wB, uL, uL + ww, wy, wy + wh, 0.01, 0.08, PAL.glassBlue, 'mid');
      wallBox(b, wA, wB, uL - 0.06, uL + ww + 0.06, wy - 0.06, wy + wh + 0.06, 0.0, 0.06, PAL.metalDark, 'near');
    }

    // 6 regular bays of twin-pane recessed blue-tinted punched windows across L5 & L6 (as7-01.jpg)
    for (let bay = 0; bay < 6; bay++) {
      // Spread from u = 2.0 (SW) to u = Lfront - 9.5 (into north wing)
      const uMid = 3.6 + bay * 6.0;
      const wW = 2.85;
      for (const yBaseWin of [yL5 + 1.5, yL6 + 1.8]) {
        const yTopWin = yBaseWin + 1.95;
        // Dark frame surround + blue glass + central vertical twin-pane mullion
        wallBox(b, wA, wB, uMid - wW / 2 - 0.08, uMid + wW / 2 + 0.08, yBaseWin - 0.08, yTopWin + 0.08, 0.0, 0.07, PAL.metalDark, 'mid');
        wallBox(b, wA, wB, uMid - wW / 2, uMid + wW / 2, yBaseWin, yTopWin, 0.01, 0.09, PAL.glassBlue, 'far');
        wallBox(b, wA, wB, uMid - 0.05, uMid + 0.05, yBaseWin, yTopWin, 0.04, 0.11, PAL.metalDark, 'near');
      }
    }

    // Raised dark uppercase signage between L5 and L6 windows (as7-01.jpg, lt13-01.jpg)
    wallText(b, wA, wB, 'FACULTY OF ARTS & SOCIAL SCIENCES Blk AS7', {
      fromLeft: 13.8,
      y: yL6 + 0.4,
      height: 0.45,
      out: 0.12,
      surface: PAL.signDark,
      spacing: 1.03,
      reach: 'far',
    });

    // --- 4. Monumental smooth white cylindrical pilotis (as7-01.jpg, as7-02.jpg) ---
    // Front colonnade row along d = 1.25 m + inner structural row along d = 9.8 m
    for (const [s, d] of [
      [21.8, 1.3],
      [32.4, 1.3],
      [43.2, 1.3],
      [32.4, 9.8],
      [43.2, 9.8],
    ] as const) {
      const [px, pz] = pt(s, d);
      b.column(px, pz, 0.56, yBase, yVoidCeil, PAL.piloWhite, 'always');
      // Subtle segmented aluminium cladding joint rings along each tall cylinder (as7-02.jpg)
      for (let ry = yDrive + 2.2; ry < yVoidCeil - 0.8; ry += 2.35) {
        b.column(px, pz, 0.575, ry, ry + 0.06, PAL.as7GridLine, 'near');
      }
    }

    // --- 5. Recessed 3-storey dark-blue square-gridded glass curtain-wall atrium (as7-02.jpg) ---
    const atriumCore = rect(14.0, 42.5, 11.5, 29.5);
    b.prism(atriumCore, yBase, yVoidCeil, PAL.glassDark, { top: false, reach: 'always' });
    // West-facing square-gridded blue glass curtain wall deep inside the open void (d = 11.45)
    b.glazing([pt(42.5, 11.4), pt(14.0, 11.4)], {
      y0: yDrive,
      y1: yVoidCeil - 0.5,
      bay: 1.35,
      glass: PAL.glassBlue,
      mullion: { width: 0.08, depth: 0.14, surface: PAL.metalDark },
      transoms: [
        yDrive + 1.4,
        yDrive + 2.8,
        yDrive + 4.2,
        yDrive + 5.6,
        yDrive + 7.0,
        yDrive + 8.4,
        yDrive + 9.8,
      ],
      reach: 'mid',
    });

    // --- 6. Crisp white open-grid pergola porte-cochere canopy (as7-01.jpg, as7-02.jpg) ---
    const yPergBot = yDrive + 5.1;
    const yPergTop = yDrive + 6.05;
    const pS0 = 26.5;
    const pS1 = 49.0;
    const pD0 = -6.2;
    const pD1 = 2.6;
    // Outer white frame beams of the pergola
    b.prism(rect(pS0, pS1, pD0, pD0 + 0.55), yPergBot, yPergTop, PAL.piloWhite, {
      reach: 'always',
      bottom: PAL.piloWhite,
      occlude: false,
    });
    b.prism(rect(pS0, pS1, pD1 - 0.55, pD1), yPergBot, yPergTop, PAL.piloWhite, {
      reach: 'mid',
      bottom: PAL.piloWhite,
      occlude: false,
    });
    b.prism(rect(pS0, pS0 + 0.55, pD0, pD1), yPergBot, yPergTop, PAL.piloWhite, {
      reach: 'always',
      bottom: PAL.piloWhite,
      occlude: false,
    });
    b.prism(rect(pS1 - 0.55, pS1, pD0, pD1), yPergBot, yPergTop, PAL.piloWhite, {
      reach: 'always',
      bottom: PAL.piloWhite,
      occlude: false,
    });
    // Open square pergola grid ribs visible against the sky in as7-02.jpg
    for (let s = pS0 + 2.25; s < pS1 - 0.5; s += 2.25) {
      b.prism(rect(s - 0.14, s + 0.14, pD0 + 0.4, pD1 - 0.4), yPergBot + 0.12, yPergTop - 0.08, PAL.piloWhite, {
        reach: 'mid',
        collide: false,
        bottom: PAL.piloWhite,
        occlude: false,
      });
    }
    for (let d = pD0 + 2.2; d < pD1 - 0.5; d += 2.2) {
      b.prism(rect(pS0 + 0.4, pS1 - 0.4, d - 0.14, d + 0.14), yPergBot + 0.12, yPergTop - 0.08, PAL.piloWhite, {
        reach: 'mid',
        collide: false,
        bottom: PAL.piloWhite,
        occlude: false,
      });
    }
    // White cylindrical columns supporting the outer pergola edge
    for (const ps of [27.6, 36.8, 46.8]) {
      const [cx, cz] = pt(ps, pD0 + 0.35);
      b.column(cx, cz, 0.42, yBase, yPergBot + 0.05, PAL.piloWhite, 'always');
    }
    // Raised lettering on the front beam of the pergola: THE SHAW FOUNDATION BUILDING AS7 (as7-01.jpg, as7-02.jpg)
    wallText(b, pt(pS1, pD0), pt(pS0, pD0), 'THE SHAW FOUNDATION BUILDING AS7', {
      fromLeft: 1.4,
      y: yPergBot + 0.28,
      height: 0.42,
      out: 0.1,
      surface: PAL.signDark,
      spacing: 1.04,
      reach: 'mid',
    });

    // --- 7. South wing behind the colonnade (exact rear footprint from OSM e0..e7, visible through void in as7-01.jpg) ---
    const southWing = clean([
      [-588.0, 259.3],
      [-563.1, 268.2],
      [-572.2, 294.8],
      [-599.7, 285.6],
      [-602.8, 281.4],
      [-600.1, 273.5],
      [-611.6, 269.6],
      [-607.6, 258.0],
    ]);
    b.storeys(
      southWing,
      { y0: yDrive, floors: 5, floorH: 4.1, parapet: 1.1, base: yBase },
      {
        kind: 'ribbon',
        wall: PAL.as7Panel,
        glass: PAL.glassBlue,
        spandrel: PAL.as7Panel,
        bay: 2.4,
        sill: 1.1,
        head: 2.9,
        reveal: 0.25,
        mullion: { width: 0.07, depth: 0.08, surface: PAL.metalDark },
      },
    );
    b.roof(southWing, yDrive + 5 * 4.1, 1.1, PAL.roofDeck, PAL.as7Panel);

    // --- 8. Flush white parapet roof & slender vertical lightning/telecom masts (as7-01.jpg, lt13-01.jpg) ---
    // The north wing runs 2 m deeper than the bridge, so the parapet steps with it.
    const mainRoofRing = clean([pt(0, 0), pt(0, 31.5), pt(14.0, 31.5), pt(14.0, 29.5), pt(Lfront, 29.5), pt(Lfront, 0)]);
    b.roof(mainRoofRing, yRoof, yParapet - yRoof, PAL.roofDeck, PAL.as7Panel);
    for (const [s, d, h] of [
      [1.2, 1.0, 3.2],
      [6.5, 1.0, 2.5],
      [43.8, 1.0, 2.8],
      [1.0, 8.0, 2.6],
      [1.0, 14.5, 3.1],
      [1.0, 21.0, 2.4],
      [1.0, 27.5, 2.9],
      [43.8, 27.5, 2.6],
    ] as const) {
      const [mx, mz] = pt(s, d);
      b.column(mx, mz, 0.06, yParapet - 0.1, yParapet + h, PAL.metalLight, 'far');
    }

    // --- 9. Driveway apron, stepped footpath, NW palm cluster & trimmed shrub beds (as7-01.jpg) ---
    // Undercroft paved plaza + sloping driveway apron
    // cut along the kerb of Arts Link (OSM w161640810; KartaView 1872788713)
    const apron = [pt(13.5, -7.5), pt(32, -7.5), pt(36.6, -4.2), pt(48, 5.5), pt(48, 12), pt(13.5, 12)];
    b.prism(clean(apron), yBase, yDrive, PAL.paverBrick, {
      reach: 'mid',
      occlude: false,
    });
    // Concrete footpath strip along Arts Link edge flush with driveway
    const walkRing = rect(0.5, 27.0, -9.5, -7.2);
    b.prism(walkRing, yBase, yDrive + 0.16, PAL.concrete, { reach: 'near', occlude: false });
    // Planted shrub bed in NW corner pocket under the palms
    const bedRing = rect(3.0, 22.5, -6.8, -0.4);
    b.planting(bedRing, { size: 1.0, density: 1.4 });
    // Iconic dense cluster of towering fishtail/sealing-wax palms in the NW corner pocket (as7-01.jpg)
    for (const [s, d, r] of [
      [11.5, -2.5, 4.2],
      [15.0, -1.8, 4.8],
      [18.2, -2.2, 4.5],
      [13.5, 0.5, 3.8],
      [17.5, 0.6, 4.2],
      [21.0, -2.8, 3.6],
    ] as const) {
      const [tx, tz] = pt(s, d);
      b.tree({ x: tx, z: tz, radius: r, species: 'palm' });
    }
    // Trimmed lush green shrub cluster around the pergola left columns (as7-01.jpg)
    const rightBed = localRect(pt(31.5, -3.5), dirS, -4.5, 4.5, -2.2, 2.2);
    b.planting(rightBed, { size: 1.6, density: 1.2 });
    const [shX, shZ] = pt(32.0, -3.2);
    b.tree({ x: shX, z: shZ, radius: 3.4, species: 'shrub' });
  },
});
