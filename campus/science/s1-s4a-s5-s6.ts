import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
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
  roundedLocalRect,
  wallBox,
  wallText,
} from './kit.ts';

/**
 * S4A (w141905922), S1 (w141905781), S5 (w141905956), and S6 (w141913009).
 *
 * Synthesizes:
 * - s4a-01.jpg (2019): 3-storey white rendered S4A with open balconies & white rails,
 *   shallow overhanging barrel-vault silver-grey metal roof, raised dark "SCIENCE S4A" letters,
 *   and adjacent covered link bridge with warm yellow soffit.
 * - s1-01.jpg (2019): 3-storey white slab S1 with blue-tinted strip windows, recessed open
 *   corridors with rails, grey portal surround at east ground entrance, and circular concrete
 *   tree planter with a large tree in front.
 * - s5-s6-01.jpg (2006): S5 round-cornered 3-level front bay with green-tinted strip windows,
 *   bright red horizontal pipe rail at level 2, "SCIENCE S5" sign, taller 6-storey louvred lab
 *   block behind with vertical silver exhaust ducts & rooftop frame; S6 6-storey white slab bands
 *   with large dark blue-grey windows and tall white stair tower (obsolete "SCIENCE LIBRARY S6"
 *   sign omitted).
 */

const S4A_ID = 'w141905922';
const S1_ID = 'w141905781';
const S5_ID = 'w141905956';
const S6_ID = 'w141913009';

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
    '.audit/dossiers/science/s4a-01.jpg: 2019 S4A white rendered block, overhanging barrel-vault metal roof, balconies with white rails, "SCIENCE S4A" sign, yellow-soffit link bridge',
    '.audit/dossiers/science/s1-01.jpg: 2019 S1 east end white slabs, blue-tinted strip windows, grey entrance portal, circular concrete tree planter',
    '.audit/dossiers/science/s5-s6-01.jpg: 2006 S5 round-cornered 3-level bay with green strip windows, red pipe rail, "SCIENCE S5" sign, tall louvred lab block & silver ducts; S6 white slab bands, large dark windows, white stair tower',
    'docs/sources/science.md: S4A (3 lv, 12 m), S1 (3 lv, 12.9 m), S5 (6 lv, 23.2 m), S6 (6 lv, 27.9 m), colour samples',
    'OSM w141905922, w141905781, w141905956, w141913009: footprints',
  ],
  guesses: [
    'rear and hidden faces repeat the documented white-slab and strip-window treatment',
    'S6 seated from low NW ground up to 58 m so 3 full storeys clear the 45.6 m SE hill',
    'obsolete "SCIENCE LIBRARY S6" sign omitted (moved to Medicine+Science Library in 2023)',
    'S5 bay and columns stand where they clear the mapped carriageway',
  ],
  build(b: Builder, site: Site) {
    // --- 1. S4A (3 storeys, overhanging curved barrel-vault roof, SCIENCE S4A, yellow-soffit bridge) ---
    const s4aPoly = clean(site.def(S4A_ID).poly);
    const g4a = groundRange(site, s4aPoly); // [22.0, 26.8]
    const y4aBase = g4a.min - 2.0;
    const y4a0 = g4a.min + 1.0; // ~23.0 m
    const fh4a = 3.85;
    const y4aEave = y4a0 + 3 * fh4a; // ~34.55 m

    const s4aBalc: FacadeRecipe = {
      kind: 'ribbon',
      wall: PAL.whiteWall,
      glass: PAL.glassDark,
      spandrel: PAL.whiteWall,
      bay: 2.6,
      sill: 1.15,
      head: 2.95,
      reveal: 0.45,
      endPier: 1.2,
      ledge: { depth: 0.75, thick: 0.2, at: 0.0, surface: PAL.whiteWall },
      mullion: { width: 0.06, depth: 0.05, surface: PAL.steel },
    };
    const blankWhite: FacadeRecipe = {
      kind: 'blank',
      wall: PAL.whiteWall,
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
    // Shallow overhanging barrel-vault silver-grey metal roof (s4a-01.jpg!)
    barrelRoofOnRing(b, s4aPoly, y4aEave - 0.1, 2.05, {
      overhang: 1.35,
      roofSurf: PAL.roofMetal,
      gableSurf: PAL.whiteWall,
    });

    // "SCIENCE S4A" raised dark sign & projecting open balconies on the east/SE end (edge [6], s4a-01.jpg)
    for (let i = 0; i < s4aPoly.length; i++) {
      const a = s4aPoly[i];
      const c = s4aPoly[(i + 1) % s4aPoly.length];
      const n = edgeNormal(a, c);
      const L = dist2(a, c);
      if (n[0] > 0.75 && L > 14) {
        wallText(b, a, c, 'SCIENCE S4A', {
          fromLeft: 8.2,
          y: y4a0 + 4.3,
          height: 0.54,
          out: 0.15,
          surface: PAL.signDark,
          reach: 'far',
        });
        // Open stacked balconies on the left (south) half of the east end wall (s4a-01.jpg)
        for (const f of [1, 2]) {
          const fy = y4a0 + f * fh4a;
          wallBox(b, a, c, L - 7.5, L - 0.5, fy, fy + 0.28, 0.01, 1.5, PAL.whiteWall, 'mid');
          wallBox(b, a, c, L - 7.5, L - 0.5, fy + 0.28, fy + 1.15, 1.38, 1.48, PAL.steelLight, 'near');
        }
      }
    }

    // Covered pedestrian link bridge on the SE corner of S4A with warm yellow soffit (s4a-01.jpg!)
    const gYel = site.ground(345, 97);
    bridgeSpan(b, site, [336.0, 95.0], [352.0, 102.0], 4.2, gYel + 4.3, {
      deckSurf: PAL.concrete,
      soffitSurf: PAL.yellowSoffit,
      sideSurf: PAL.whiteWall,
      railSurf: PAL.steelLight,
      columnsAt: [0.22, 0.78],
      colRadius: 0.3,
      colSurf: PAL.whiteWall,
    });

    // --- 2. S1 (3 storeys, blue-tinted strip windows, grey entrance portal, circular tree planter, s1-01.jpg) ---
    const s1Poly = clean(site.def(S1_ID).poly);
    const g1 = groundRange(site, s1Poly); // [37.0, 43.7]
    const y1Base = g1.min - 2.0;
    const y1_0 = g1.min + 1.2; // ~38.2 m
    const fh1 = 4.1;
    const y1Top = y1_0 + 3 * fh1; // ~50.5 m

    const s1Facade: FacadeRecipe = {
      kind: 'ribbon',
      wall: PAL.whiteWall,
      glass: PAL.glassBlueMid,
      spandrel: PAL.whiteWall,
      bay: 2.2,
      sill: 1.1,
      head: 2.9,
      reveal: 0.42,
      endPier: 0.8,
      ledge: { depth: 0.65, thick: 0.22, at: 0.0, surface: PAL.whiteWall },
      mullion: { width: 0.07, depth: 0.06, surface: PAL.steelLight },
    };
    b.storeys(s1Poly, { y0: y1_0, floors: 3, floorH: fh1, parapet: 0.7, base: y1Base }, s1Facade);
    b.roof(s1Poly, y1Top, 0.7, PAL.roofDeck, PAL.whiteWall);

    // East entrance grey portal frame & circular concrete planter with broadleaf tree (s1-01.jpg)
    const [e1A, e1B] = outwardEdge([186.9, 80.1], [181.1, 96.4], 0.94, 0.34);
    const gEnt1 = site.ground(185.0, 88.0);
    wallBox(b, e1A, e1B, 5.0, 11.2, gEnt1, gEnt1 + 3.4, 0.01, 0.32, PAL.ltFasciaDark, 'mid');
    wallBox(b, e1A, e1B, 5.6, 10.6, gEnt1 + 0.05, gEnt1 + 2.4, 0.25, 0.36, PAL.whiteWall, 'near');
    // Circular concrete tree planter in front of S1 east entrance (s1-01.jpg)
    const plX = 191.5;
    const plZ = 88.5;
    const gPl1 = site.ground(plX, plZ);
    const outerPl = circleRing(plX, plZ, 4.1, 18);
    const innerPl = circleRing(plX, plZ, 3.65, 18);
    b.prism(outerPl, gPl1 - 1.2, gPl1 + 1.15, PAL.concrete, { holes: [innerPl], reach: 'mid' });
    b.prism(innerPl, gPl1 - 1.0, gPl1 + 0.95, PAL.hedgeGreen, { reach: 'mid', collide: false });
    b.tree({ x: plX, z: plZ, radius: 4.5, species: 'broadleaf', y: gPl1 + 0.95 });

    // --- 3. S5 (6-storey hillside louvred block + round-cornered 3-level bay with red rail, s5-s6-01.jpg) ---
    const s5Poly = clean(site.def(S5_ID).poly);
    const g5 = groundRange(site, s5Poly); // [23.0, 34.6]
    const y5Base = g5.min - 2.0;
    const y5_0 = g5.min + 0.5; // ~23.5 m
    const f5 = 6;
    const fh5 = 3.95; // 23.7 m -> yTop = 47.2 m
    const y5Top = y5_0 + f5 * fh5;

    b.storeys(
      s5Poly,
      { y0: y5_0, floors: f5, floorH: fh5, parapet: 0.75, base: y5Base },
      {
        kind: 'ribbon',
        wall: PAL.whiteWall,
        glass: PAL.glassDark,
        spandrel: PAL.whiteWall,
        bay: 2.3,
        sill: 1.05,
        head: 2.75,
        reveal: 0.35,
        mullion: { width: 0.06, depth: 0.06, surface: PAL.steel },
      },
    );
    b.roof(s5Poly, y5Top, 0.75, PAL.roofDeck, PAL.whiteWall);
    // Horizontal brown-grey louvre bands on upper floors of S5 north/east faces + silver vertical ducts (s5-s6-01.jpg)
    for (let i = 0; i < s5Poly.length; i++) {
      const a = s5Poly[i];
      const c = s5Poly[(i + 1) % s5Poly.length];
      const L = dist2(a, c);
      if (L < 22) continue;
      for (let f = 2; f < f5; f++) {
        const fy = y5_0 + f * fh5;
        louvreBand(b, a, c, 1.0, L - 1.0, fy + 2.6, fy + fh5 - 0.02, {
          out: 0.32,
          depth: 0.14,
          surface: PAL.louvreBrown,
          postStep: 3.6,
          reach: 'mid',
        });
      }
      // Paired vertical stainless steel exhaust ducts rising up the NE corner (s5-s6-01.jpg)
      const n = edgeNormal(a, c);
      if (n[1] < -0.6 && L > 35) {
        for (const u of [L - 4.0, L - 6.8]) {
          wallBox(b, a, c, u - 0.32, u + 0.32, y5_0 + 2 * fh5, y5Top + 2.4, 0.25, 0.9, PAL.steelLight, 'mid');
        }
      }
    }
    // Rooftop white steel mechanical frame on S5 (s5-s6-01.jpg top-right)
    b.prism(offset(s5Poly, -3.5), y5Top + 0.5, y5Top + 3.1, PAL.louvreGrey, {
      top: PAL.roofDeck,
      reach: 'far',
      collide: false,
    });

    // Iconic round-cornered 3-level white bay projecting on S5's NE corner (s5-s6-01.jpg!)
    const u5: P2 = [0.94, 0.34];
    const bay5C: P2 = [391.8, 118.7];
    const gBay5 = site.ground(bay5C[0], bay5C[1]); // ~24.0 m
    const bay5Ring = roundedLocalRect(bay5C, u5, -8.5, 8.5, -5.5, 5.5, 2.2, 4);
    const yB5_0 = gBay5;
    const yB5_1 = yB5_0 + 3.6;
    const yB5_2 = yB5_1 + 3.6;
    const yB5_3 = yB5_2 + 3.6;
    // Recessed ground colonnade + perimeter columns
    b.prism(offset(bay5Ring, -1.8), yB5_0 - 1.5, yB5_1, PAL.whiteWall, { reach: 'mid' });
    for (const [cu, cv] of [
      [-7.5, -4.5],
      [0, -4.8],
      [4.6, -4.5],
      [4.6, 4.5],
    ]) {
      const v5: P2 = [-u5[1], u5[0]];
      const px = bay5C[0] + u5[0] * cu + v5[0] * cv;
      const pz = bay5C[1] + u5[1] * cu + v5[1] * cv;
      b.column(px, pz, 0.28, yB5_0 - 0.6, yB5_2, PAL.whiteWall, 'mid');
    }
    // Level 2 slab + recessed wall + signature BRIGHT RED horizontal pipe rail (s5-s6-01.jpg!)
    b.prism(bay5Ring, yB5_1 - 0.3, yB5_1 + 0.15, PAL.whiteWall, { bottom: PAL.concrete, reach: 'always' });
    b.prism(offset(bay5Ring, -1.4), yB5_1 + 0.15, yB5_2, PAL.concrete, { reach: 'mid' });
    b.railing(offset(bay5Ring, -0.25), yB5_1 + 0.15, 1.05, PAL.s5RedRail, null, true);
    // Level 3 slab + green-tinted strip windows + overhanging crisp white fascia cornice
    b.prism(bay5Ring, yB5_2 - 0.3, yB5_2 + 0.85, PAL.whiteWall, { bottom: PAL.concrete, reach: 'always' });
    b.glazing(offset(bay5Ring, -0.25), {
      y0: yB5_2 + 0.85,
      y1: yB5_3 - 0.55,
      bay: 1.9,
      closed: true,
      glass: PAL.glassGreen,
      mullion: { width: 0.07, depth: 0.06, surface: PAL.whiteWall },
      reach: 'far',
    });
    b.prism(offset(bay5Ring, 0.45), yB5_3 - 0.55, yB5_3 + 0.45, PAL.whiteWall, {
      top: PAL.roofDeck,
      bottom: PAL.concrete,
      reach: 'always',
    });
    // Raised dark "SCIENCE S5" sign on the white spandrel facing NE (s5-s6-01.jpg!)
    const [s5A, s5B] = outwardEdge(
      [bay5C[0] - 6.0, bay5C[1] - 7.5],
      [bay5C[0] + 6.0, bay5C[1] - 3.2],
      0.34,
      -0.94,
    );
    wallText(b, s5A, s5B, 'SCIENCE S5', {
      fromLeft: 2.8,
      y: yB5_2 + 0.1,
      height: 0.48,
      out: 0.25,
      surface: PAL.signDark,
      reach: 'far',
    });

    // --- 4. S6 (6-storey hillside white slab bands + large dark windows + white stair tower, s5-s6-01.jpg) ---
    const s6Poly = clean(site.def(S6_ID).poly);
    const g6 = groundRange(site, s6Poly); // [26.2, 45.6]
    const y6Base = g6.min - 2.0;
    const y6_0 = g6.min + 1.0; // ~27.2 m
    const f6 = 7; // B1 + 6 levels -> 30.8 m -> yTop = 58.0 m (cleanly 3 storeys above 45.6 m uphill back!)
    const fh6 = 4.4;
    const y6Top = y6_0 + f6 * fh6;

    const s6Slab: FacadeRecipe = {
      kind: 'ribbon',
      wall: PAL.whiteWall,
      glass: PAL.glassBlueMid,
      spandrel: PAL.whiteWall,
      bay: 3.0,
      sill: 1.05,
      head: fh6 - 0.85,
      reveal: 0.55,
      endPier: 0.9,
      ledge: { depth: 0.8, thick: 0.32, at: 0.0, surface: PAL.whiteWall },
      mullion: { width: 0.08, depth: 0.08, surface: PAL.steelDark },
    };

    b.storeys(s6Poly, { y0: y6_0, floors: f6, floorH: fh6, parapet: 0.85, base: y6Base }, s6Slab);
    b.roof(s6Poly, y6Top, 0.85, PAL.roofDeck, PAL.whiteWall);

    // Tall crisp white stair tower with stacked wide dark windows at the NW corner facing S5 (s5-s6-01.jpg!)
    const st6C: P2 = [400.5, 141.5];
    const st6Ring = localRect(st6C, u5, -4.2, 4.2, -4.6, 4.6);
    const ySt6Top = y6Top + 1.5;
    b.prism(st6Ring, y6Base, ySt6Top, PAL.whiteWall, { top: PAL.roofDeck, reach: 'always' });
    b.roof(st6Ring, ySt6Top, 0.7, PAL.roofDeck, PAL.whiteWall);
    for (let i = 0; i < st6Ring.length; i++) {
      const a = st6Ring[i];
      const c = st6Ring[(i + 1) % st6Ring.length];
      const n = edgeNormal(a, c);
      const L = dist2(a, c);
      if (n[1] < -0.6 && L > 6) {
        for (let f = 1; f < f6; f++) {
          const wy = y6_0 + f * fh6 + 1.1;
          wallBox(b, a, c, 1.2, L - 1.2, wy, wy + 2.1, 0.01, 0.14, PAL.glassDark, 'mid');
        }
      }
    }
    // Small bridge connectors linking S5 and S6 at level 2 (docs/sources/science.md)
    const g56 = site.ground(398, 134);
    bridgeSpan(b, site, [395.5, 131.5], [402.0, 139.0], 3.8, g56 + 5.2, {
      deckSurf: PAL.concrete,
      soffitSurf: PAL.whiteWall,
      sideSurf: PAL.whiteWall,
      roofH: 3.4,
      roofSurf: PAL.roofDeck,
      enclosedGlass: PAL.glassDark,
    });
  },
});
