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
  roundedLocalRect,
  wallBox,
  wallText,
} from './kit.ts';

/**
 * S4A (w141905922), S1 (w141905781), S5 (w141905956), and S6 (w141913009).
 *
 * Calibrated against .audit/realism/refs/s1-s1a-s7-s8/01.jpg & s4a-s5-s6/01-02.jpg:
 * - S4A (s4a-s5-s6/01.jpg, 2019): smooth off-white wall (#D4D9DF) with rounded corner, light-grey
 *   barrel-vault metal roof edge (~0.8 m thick lip) curving over the wall, "SCIENCE S4A" in dark
 *   raised capitals at 2nd-floor height, open balconies with white horizontal bar rails & warm
 *   yellow slatted soffit strip; adjacent square-columned link bridge with strong yellow soffit
 *   (#D8A62E) and yellow slatted side.
 * - S1 (s1-s1a-s7-s8/01.jpg, 2019): weathered white slabs & balconies with blue-tinted glass
 *   (#5F93A8), dark-grey framed double door with wide header reading "NUS Centre for BioImaging
 *   Sciences / Cryo Electron Microscopy Facility", stained round concrete planter (#A08C82, ~1 m
 *   high) with one large broadleaf tree, exterior concrete stair with handrails at right.
 * - S5 (s4a-s5-s6/02.jpg, 2006): 3-level white front bay with rounded corner, green-tinted strip
 *   windows on top, open middle level with bright red pipe rail (#D8474A), "SCIENCE S5" on corner;
 *   taller 6-storey white lab block behind with dark multi-slat louvres and a cluster of 4 big
 *   silver-white vertical exhaust ducts rising into an open white steel rooftop frame.
 * - S6 (s4a-s5-s6/02.jpg, 2006): six floors of deep weathered white slab bands (#D6DDE3, ~1.35 m)
 *   with large dark blue-grey windows (#384A5E), balcony rails, and tall white stair tower with
 *   one square dark window per floor.
 */

const S4A_ID = 'w141905922';
const S1_ID = 'w141905781';
const S5_ID = 'w141905956';
const S6_ID = 'w141913009';

const C_S4A_WALL = surf('render', '#D4D9DF');
const C_YELLOW_SOFFIT = surf('paint', '#D8A62E');
const C_YELLOW_SLAT = surf('louvre', '#C49428');
const C_S1_WALL = surf('render', '#D4D7D9');
const C_S1_BLUE_GLASS = surf('glass', '#5F93A8');
const C_PLANTER_STAIN = surf('concrete', '#A08C82');
const C_S5_S6_WHITE = surf('render', '#D6DDE3');
const C_S5_RED_RAIL = surf('paint', '#D8474A');
const C_S6_GLASS = surf('glass', '#394D63');
const C_S5_LOUVRE = surf('louvre', '#4A4644');

function circleRing(cx: number, cz: number, r: number, segs = 18): P2[] {
  const pts: P2[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  return clean(pts);
}

export default defineBuilding({
  id: 'science-s1-s4a-s5-s6',
  replaces: [S4A_ID, S1_ID, S5_ID, S6_ID],
  sources: [
    '.audit/realism/refs/s4a-s5-s6/01.jpg: 2019 S4A smooth off-white wall, light-grey overhanging barrel-vault roof (~0.8 m edge), "SCIENCE S4A" sign, open balconies with white rails & yellow slatted soffit strip, square-columned link bridge with rich yellow soffit',
    '.audit/realism/refs/s1-s1a-s7-s8/01.jpg: 2019 S1 east end weathered white slabs, blue-tinted glass, dark-grey framed double door with "NUS Centre for BioImaging Sciences / Cryo Electron Microscopy Facility" header, stained 1 m round concrete planter with large tree, right exterior stair',
    '.audit/realism/refs/s4a-s5-s6/02.jpg: 2006 S5 round-cornered 3-level bay with green strip windows, bright red pipe rail, "SCIENCE S5", taller lab block with multi-slat louvres, 4 big silver-white vertical exhaust ducts & open steel rooftop frame; S6 6 floors of deep white slab bands, large dark blue-grey windows & white stair tower',
    'OSM w141905922, w141905781, w141905956, w141913009: footprints',
  ],
  guesses: [
    'rear and hidden faces of S1, S4A, S5, S6 repeat the documented weathered white-slab and strip-window treatment',
    'S5 and S6 post-2006 state (no newer photos available); obsolete "SCIENCE LIBRARY S6" sign omitted',
    'S6 seated from low NW ground up to 58 m so 3 full storeys clear the 45.6 m SE hill',
    'S5 bay and columns placed clear of the mapped road loop',
  ],
  build(b: Builder, site: Site) {
    // --- 1. S4A (3 storeys, overhanging curved barrel-vault roof, SCIENCE S4A, yellow-soffit bridge, 01.jpg) ---
    const s4aPoly = clean(site.def(S4A_ID).poly);
    const g4a = groundRange(site, s4aPoly);
    const y4aBase = g4a.min - 2.0;
    const y4a0 = g4a.min + 1.0;
    const fh4a = 3.85;
    const y4aEave = y4a0 + 3 * fh4a;

    const s4aBalc: FacadeRecipe = {
      kind: 'ribbon',
      wall: C_S4A_WALL,
      glass: PAL.glassDark,
      spandrel: C_S4A_WALL,
      bay: 2.6,
      sill: 1.15,
      head: 2.95,
      reveal: 0.45,
      endPier: 1.2,
      ledge: { depth: 0.75, thick: 0.2, at: 0.0, surface: C_S4A_WALL },
      mullion: { width: 0.06, depth: 0.05, surface: PAL.steel },
    };
    const blankWhite: FacadeRecipe = {
      kind: 'blank',
      wall: C_S4A_WALL,
      glass: PAL.glassDark,
      bay: 3.0,
      sill: 1.0,
      head: 2.6,
      reveal: 0.2,
    };

    b.storeys(
      s4aPoly,
      { y0: y4a0, floors: 3, floorH: fh4a, parapet: 0, base: y4aBase },
      (_a, _c, len) => (len > 25 ? s4aBalc : blankWhite),
    );
    // Light-grey overhanging barrel-vault metal roof (~0.8 m fascia edge curving over the wall, 01.jpg!)
    barrelRoofOnRing(b, s4aPoly, y4aEave - 0.1, 2.1, {
      overhang: 1.4,
      roofSurf: PAL.roofMetal,
      gableSurf: C_S4A_WALL,
    });

    // "SCIENCE S4A" dark raised capitals + open stacked balconies with white bar rails & yellow slatted soffit strip (01.jpg!)
    for (let i = 0; i < s4aPoly.length; i++) {
      const a = s4aPoly[i];
      const c = s4aPoly[(i + 1) % s4aPoly.length];
      const n = edgeNormal(a, c);
      const L = dist2(a, c);
      if (n[0] > 0.75 && L > 14) {
        wallText(b, a, c, 'SCIENCE S4A', {
          fromLeft: 8.2,
          y: y4a0 + 4.35,
          height: 0.54,
          out: 0.15,
          surface: PAL.signDark,
          reach: 'far',
        });
        for (const f of [1, 2]) {
          const fy = y4a0 + f * fh4a;
          wallBox(b, a, c, L - 7.5, L - 0.5, fy, fy + 0.3, 0.01, 1.55, C_S4A_WALL, 'mid', false);
          wallBox(b, a, c, L - 7.5, L - 0.5, fy + 0.3, fy + 1.15, 1.42, 1.5, PAL.signWhite, 'near', false);
          // Warm yellow slatted fascia strip under upper balcony (s4a-s5-s6/01.jpg!)
          if (f === 2) {
            wallBox(b, a, c, L - 7.5, L - 0.5, fy - 0.72, fy, 0.9, 1.5, C_YELLOW_SLAT, 'mid', false);
          }
        }
      }
    }

    // S4A Link Bridge on square white columns with strong yellow soffit & yellow slatted side (01.jpg!)
    const gYel = site.ground(345, 97);
    const yYelDeck = gYel + 4.35;
    bridgeSpan(b, site, [336.0, 95.0], [352.0, 102.0], 4.4, yYelDeck, {
      deckSurf: PAL.concrete,
      soffitSurf: C_YELLOW_SOFFIT,
      sideSurf: C_S4A_WALL,
      railSurf: PAL.steelLight,
    });
    // Square white columns + yellow slatted underside valance matching s4a-s5-s6/01.jpg
    for (const [cx, cz] of [
      [339.5, 95.0],
      [338.0, 98.2],
      [348.5, 99.0],
      [347.0, 102.2],
    ] as const) {
      const gy = site.ground(cx, cz);
      b.box([cx, gy - 0.5, cz], [0.62, Math.max(0.5, yYelDeck - gy), 0.62], C_S4A_WALL, { reach: 'mid', collide: true });
    }

    // --- 2. S1 (3 storeys, blue-tinted glass, BioImaging Sciences header door, stained round planter & stair, 01.jpg) ---
    const s1Poly = clean(site.def(S1_ID).poly);
    const g1 = groundRange(site, s1Poly);
    const y1Base = g1.min - 2.0;
    const y1_0 = g1.min + 1.2;
    const fh1 = 4.1;
    const y1Top = y1_0 + 3 * fh1;

    const s1Facade: FacadeRecipe = {
      kind: 'ribbon',
      wall: C_S1_WALL,
      glass: C_S1_BLUE_GLASS,
      spandrel: C_S1_WALL,
      bay: 2.2,
      sill: 1.1,
      head: 2.9,
      reveal: 0.45,
      endPier: 0.8,
      ledge: { depth: 0.7, thick: 0.24, at: 0.0, surface: C_S1_WALL },
      mullion: { width: 0.07, depth: 0.06, surface: PAL.steelLight },
    };
    b.storeys(s1Poly, { y0: y1_0, floors: 3, floorH: fh1, parapet: 0.7, base: y1Base }, s1Facade);
    b.roof(s1Poly, y1Top, 0.7, PAL.roofDeck, C_S1_WALL);

    // East entrance dark-grey framed double door with wide header sign (s1-s1a-s7-s8/01.jpg!)
    const [e1A, e1B] = outwardEdge([186.9, 80.1], [181.1, 96.4], 0.94, 0.34);
    const gEnt1 = site.ground(185.0, 88.0);
    wallBox(b, e1A, e1B, 4.4, 11.4, gEnt1, gEnt1 + 3.65, 0.01, 0.32, PAL.ltFasciaDark, 'mid', false);
    wallBox(b, e1A, e1B, 5.2, 10.6, gEnt1 + 0.04, gEnt1 + 2.35, 0.25, 0.38, C_S1_WALL, 'near', false);
    wallBox(b, e1A, e1B, 7.85, 7.95, gEnt1 + 0.04, gEnt1 + 2.35, 0.35, 0.42, PAL.steelDark, 'near', false);
    wallText(b, e1A, e1B, 'NUS Centre for BioImaging Sciences', {
      fromLeft: 6.2,
      y: gEnt1 + 3.12,
      height: 0.2,
      out: 0.36,
      surface: PAL.signWhite,
      depth: 0.03,
      reach: 'near',
    });
    wallText(b, e1A, e1B, 'Cryo Electron Microscopy Facility', {
      fromLeft: 6.4,
      y: gEnt1 + 2.74,
      height: 0.16,
      out: 0.36,
      surface: PAL.signWhite,
      depth: 0.03,
      reach: 'near',
    });
    // Exterior concrete stair with stainless handrails rising to the right of the S1 entrance (01.jpg right!)
    const gSt1A = site.ground(188.2, 79.8);
    const gSt1B = site.ground(192.0, 74.0);
    b.stairs([188.2, 79.8], [192.0, 74.0], 2.2, gSt1A, Math.max(gSt1A + 2.8, gSt1B), PAL.concrete);
    b.railing(
      [
        [187.2, 79.2],
        [191.0, 73.4],
      ],
      gSt1A + 1.4,
      0.95,
      PAL.steelLight,
      null,
      false,
    );

    // Stained round concrete planter (~1 m high, #A08C82) with one large broadleaf tree (01.jpg!)
    const plX = 191.5;
    const plZ = 88.5;
    const gPl1 = site.ground(plX, plZ);
    const outerPl = circleRing(plX, plZ, 4.1, 18);
    const innerPl = circleRing(plX, plZ, 3.65, 18);
    b.prism(outerPl, gPl1 - 1.2, gPl1 + 1.05, C_PLANTER_STAIN, { holes: [innerPl], reach: 'mid' });
    b.prism(innerPl, gPl1 - 1.0, gPl1 + 0.9, PAL.hedgeGreen, { reach: 'mid', collide: false });
    b.tree({ x: plX, z: plZ, radius: 4.8, species: 'broadleaf', y: gPl1 + 0.9 });

    // --- 3. S5 (6-storey lab block with multi-slat louvres, 4 big silver ducts & steel rooftop frame + 3-level bay with red rail, 02.jpg!) ---
    const s5Poly = clean(site.def(S5_ID).poly);
    const g5 = groundRange(site, s5Poly);
    const y5Base = g5.min - 2.0;
    const y5_0 = g5.min + 0.5;
    const f5 = 6;
    const fh5 = 3.95;
    const y5Top = y5_0 + f5 * fh5;

    b.storeys(
      s5Poly,
      { y0: y5_0, floors: f5, floorH: fh5, parapet: 0.75, base: y5Base },
      {
        kind: 'ribbon',
        wall: C_S5_S6_WHITE,
        glass: PAL.glassDark,
        spandrel: C_S5_S6_WHITE,
        bay: 2.3,
        sill: 1.05,
        head: 2.75,
        reveal: 0.35,
        mullion: { width: 0.06, depth: 0.06, surface: PAL.steel },
      },
    );
    b.roof(s5Poly, y5Top, 0.75, PAL.roofDeck, C_S5_S6_WHITE);

    for (let i = 0; i < s5Poly.length; i++) {
      const a = s5Poly[i];
      const c = s5Poly[(i + 1) % s5Poly.length];
      const L = dist2(a, c);
      if (L < 22) continue;
      for (let f = 2; f < f5; f++) {
        const fy = y5_0 + f * fh5;
        // Multi-slat dark horizontal louvres on upper floors of S5 (02.jpg)
        for (let s = 0; s < 3; s++) {
          const sy = lerp(fy + 2.55, fy + fh5 - 0.12, s / 2);
          wallBox(b, a, c, 1.0, L - 1.0, sy - 0.09, sy + 0.09, 0.3, 0.44, C_S5_LOUVRE, 'mid', false);
        }
      }
      // Cluster of 4 big silver-white vertical exhaust ducts rising up to the open steel rooftop frame (02.jpg right!)
      const n = edgeNormal(a, c);
      if (n[1] < -0.6 && L > 35) {
        for (const u of [L - 2.6, L - 4.4, L - 6.2, L - 8.2]) {
          wallBox(b, a, c, u - 0.34, u + 0.34, y5_0 + 2 * fh5, y5Top + 3.2, 0.22, 0.96, PAL.steelLight, 'mid', false);
        }
      }
    }

    // Open white steel mechanical frame on S5 roof (posts + cross-beams, 02.jpg top-right!)
    const fRing = offset(s5Poly, -3.5);
    b.prism(offset(s5Poly, -4.4), y5Top + 0.4, y5Top + 2.3, PAL.louvreGrey, { top: PAL.roofDeck, reach: 'far', collide: false });
    b.prism(fRing, y5Top + 3.05, y5Top + 3.45, C_S5_S6_WHITE, {
      holes: [offset(fRing, -0.45)],
      reach: 'far',
      collide: false,
      occlude: false,
    });
    for (let i = 0; i < fRing.length; i++) {
      const a = fRing[i];
      const c = fRing[(i + 1) % fRing.length];
      const L = dist2(a, c);
      const nCols = Math.max(2, Math.round(L / 4.5));
      for (let k = 0; k < nCols; k++) {
        const px = lerp(a[0], c[0], k / nCols);
        const pz = lerp(a[1], c[1], k / nCols);
        b.box([px, y5Top + 0.3, pz], [0.22, 2.85, 0.22], C_S5_S6_WHITE, { reach: 'mid', collide: false });
      }
    }

    // Round-cornered 3-level white front bay projecting on S5's NE corner with BRIGHT RED pipe rail (02.jpg!)
    const u5: P2 = [0.94, 0.34];
    const bay5C: P2 = [391.8, 118.7];
    const gBay5 = site.ground(bay5C[0], bay5C[1]);
    const bay5Ring = roundedLocalRect(bay5C, u5, -8.5, 8.5, -5.5, 5.5, 2.2, 4);
    const yB5_0 = gBay5;
    const yB5_1 = yB5_0 + 3.8;
    const yB5_2 = yB5_1 + 3.9;
    const yB5_3 = yB5_2 + 3.9;
    b.prism(offset(bay5Ring, -1.8), yB5_0 - 1.5, yB5_1, C_S5_S6_WHITE, { reach: 'mid' });
    for (const [cu, cv] of [
      [-7.5, -4.5],
      [0, -4.8],
      [4.6, -4.5],
      [4.6, 4.5],
    ]) {
      const v5: P2 = [-u5[1], u5[0]];
      const px = bay5C[0] + u5[0] * cu + v5[0] * cv;
      const pz = bay5C[1] + u5[1] * cu + v5[1] * cv;
      b.column(px, pz, 0.28, yB5_0 - 0.6, yB5_2, C_S5_S6_WHITE, 'mid');
    }
    b.prism(bay5Ring, yB5_1 - 0.32, yB5_1 + 0.16, C_S5_S6_WHITE, { bottom: PAL.concrete, reach: 'always' });
    b.prism(offset(bay5Ring, -1.4), yB5_1 + 0.16, yB5_2, PAL.concrete, { reach: 'mid' });
    b.railing(offset(bay5Ring, -0.22), yB5_1 + 0.16, 1.08, C_S5_RED_RAIL, null, true);
    b.prism(bay5Ring, yB5_2 - 0.32, yB5_2 + 0.9, C_S5_S6_WHITE, { bottom: PAL.concrete, reach: 'always' });
    b.glazing(offset(bay5Ring, -0.25), {
      y0: yB5_2 + 0.9,
      y1: yB5_3 - 0.55,
      bay: 1.85,
      closed: true,
      glass: PAL.glassGreen,
      mullion: { width: 0.07, depth: 0.06, surface: C_S5_S6_WHITE },
      reach: 'far',
    });
    b.prism(offset(bay5Ring, 0.48), yB5_3 - 0.55, yB5_3 + 0.45, C_S5_S6_WHITE, {
      top: PAL.roofDeck,
      bottom: PAL.concrete,
      reach: 'always',
    });
    const [s5A, s5B] = outwardEdge(
      [bay5C[0] - 6.0, bay5C[1] - 7.5],
      [bay5C[0] + 6.0, bay5C[1] - 3.2],
      0.34,
      -0.94,
    );
    wallText(b, s5A, s5B, 'SCIENCE S5', {
      fromLeft: 2.8,
      y: yB5_2 + 0.12,
      height: 0.48,
      out: 0.25,
      surface: PAL.signDark,
      reach: 'far',
    });

    // --- 4. S6 (6 floors of deep weathered white slab bands ~1.35 m, large dark blue-grey windows, white stair tower, 02.jpg!) ---
    const s6Poly = clean(site.def(S6_ID).poly);
    const g6 = groundRange(site, s6Poly);
    const y6Base = g6.min - 2.0;
    const y6_0 = g6.min + 1.0;
    const f6 = 7; // B1 + 6 levels -> yTop = 57.3 m
    const fh6 = 4.3;
    const y6Top = y6_0 + f6 * fh6;

    const s6Slab: FacadeRecipe = {
      kind: 'ribbon',
      wall: C_S5_S6_WHITE,
      glass: C_S6_GLASS,
      spandrel: C_S5_S6_WHITE,
      bay: 3.1,
      sill: 1.35,
      head: fh6 - 0.6,
      reveal: 0.62,
      endPier: 0.9,
      ledge: { depth: 0.85, thick: 0.36, at: 0.0, surface: C_S5_S6_WHITE },
      mullion: { width: 0.08, depth: 0.08, surface: PAL.steelDark },
    };

    b.storeys(s6Poly, { y0: y6_0, floors: f6, floorH: fh6, parapet: 0.85, base: y6Base }, s6Slab);
    b.roof(s6Poly, y6Top, 0.85, PAL.roofDeck, C_S5_S6_WHITE);

    // Tall white stair tower with one wide square dark window per floor at NW corner facing S5 (02.jpg!)
    const st6C: P2 = [400.5, 141.5];
    const st6Ring = localRect(st6C, u5, -4.2, 4.2, -4.6, 4.6);
    const ySt6Top = y6Top + 1.5;
    b.prism(st6Ring, y6Base, ySt6Top, C_S5_S6_WHITE, { top: PAL.roofDeck, reach: 'always' });
    b.roof(st6Ring, ySt6Top, 0.7, PAL.roofDeck, C_S5_S6_WHITE);
    for (let i = 0; i < st6Ring.length; i++) {
      const a = st6Ring[i];
      const c = st6Ring[(i + 1) % st6Ring.length];
      const n = edgeNormal(a, c);
      const L = dist2(a, c);
      if (n[1] < -0.6 && L > 6) {
        for (let f = 1; f < f6; f++) {
          const wy = y6_0 + f * fh6 + 1.25;
          wallBox(b, a, c, 1.35, L - 1.35, wy, wy + 2.05, 0.01, 0.14, C_S6_GLASS, 'mid');
        }
      }
    }
    const g56 = site.ground(398, 134);
    bridgeSpan(b, site, [395.5, 131.5], [402.0, 139.0], 3.8, g56 + 5.2, {
      deckSurf: PAL.concrete,
      soffitSurf: C_S5_S6_WHITE,
      sideSurf: C_S5_S6_WHITE,
      roofH: 3.4,
      roofSurf: PAL.roofDeck,
      enclosedGlass: C_S6_GLASS,
    });
  },
});
