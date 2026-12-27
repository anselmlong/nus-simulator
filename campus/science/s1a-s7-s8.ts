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
  barrelVaultBox,
  bridgeSpan,
  groundRange,
  louvreBand,
  PAL,
  wallBox,
  wallText,
} from './kit.ts';

/**
 * Lee Wee Kheng Building (S1A: w141905556 / w1552906211, LT32: w1552906212),
 * S7 (w141905434), S8 (w141905474), and the green barrel-vault skybridge linking S1A to S7.
 *
 * Synthesizes:
 * - s4a-s8-01.jpg (2019): tall white aluminium-panelled east face of S1A with paired square
 *   dark windows in 7-8 rows, "SCIENCE S1A" dark sign, bright teal-green rooftop screen, ground
 *   underpass portal, green barrel-vault skybridge to S7, and S8/S7 white slabs with full-width
 *   dark brown-grey horizontal louvre bands on the right.
 * - s1a-02.jpg (2019): S1A white aluminium panels with paired thin dark horizontal joint lines,
 *   continuous dark ribbon windows, green curved ribbed skybridge roof, S7 louvres beyond.
 * - s1a-01.jpg (2023): S1A NW side white gridded cladding and ground ramp/carport underpass.
 * - s8-s9-01.jpg (2019): S8 dark horizontal louvre bands and white parapet walls.
 */

const S1A_PARENT = 'w141905556';
const S1A_BODY = 'w1552906211';
const LT32_ID = 'w1552906212';
const S7_ID = 'w141905434';
const S8_ID = 'w141905474';

function buildS7S8Block(b: Builder, site: Site, poly: P2[], floors: number, targetH: number) {
  const g = groundRange(site, poly);
  const yBase = g.min - 2.0;
  const y0 = g.min + 0.1;
  const floorH = targetH / floors;
  const yTop = y0 + floors * floorH;

  const strip: FacadeRecipe = {
    kind: 'ribbon',
    wall: PAL.whiteWall,
    glass: PAL.glassDark,
    spandrel: PAL.whiteWall,
    bay: 2.2,
    sill: 1.05,
    head: floorH - 1.05,
    reveal: 0.32,
    endPier: 0.6,
    mullion: { width: 0.06, depth: 0.06, surface: PAL.steelDark },
  };
  const blank: FacadeRecipe = {
    kind: 'blank',
    wall: PAL.whiteWall,
    glass: PAL.glassDark,
    bay: 3.0,
    sill: 1.0,
    head: 2.5,
    reveal: 0.2,
  };

  b.storeys(
    poly,
    { y0, floors, floorH, parapet: 0.75, base: yBase },
    (_a, _c, len) => (len > 30 ? strip : blank),
  );
  b.roof(poly, yTop, 0.75, PAL.roofDeck, PAL.whiteWall);

  // Full-width dark brown-grey horizontal slatted louvre bands across long N & S facades (s4a-s8-01.jpg)
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const c = poly[(i + 1) % poly.length];
    const L = dist2(a, c);
    if (L < 35) continue;
    for (let f = 0; f < floors; f++) {
      const fy = y0 + f * floorH;
      wallBox(b, a, c, 0, L, fy, fy + 0.24, 0.01, 0.3, PAL.whiteWall, 'mid');
      louvreBand(b, a, c, 0.6, L - 0.6, fy + 2.5, fy + floorH - 0.02, {
        out: 0.34,
        depth: 0.14,
        surface: PAL.louvreDark,
        postStep: 3.4,
        postSurf: PAL.steelDark,
        reach: 'mid',
      });
    }
  }
}

export default defineBuilding({
  id: 'science-s1a-s7-s8',
  replaces: [S1A_PARENT, S1A_BODY, LT32_ID, S7_ID, S8_ID],
  sources: [
    '.audit/dossiers/science/s4a-s8-01.jpg: 2019 S1A east face paired square windows, "SCIENCE S1A" sign, teal-green roof screen, green curved bridge, S7 & S8 dark louvre bands',
    '.audit/dossiers/science/s1a-02.jpg: 2019 S1A white aluminium panels with paired dark horizontal joints, ribbon windows, green barrel-vault skybridge to S7',
    '.audit/dossiers/science/s1a-01.jpg: 2023 S1A NW gridded cladding and ground ramp underpass',
    '.audit/dossiers/science/s8-s9-01.jpg: 2019 S8 dark horizontal louvre bands',
    'docs/sources/science.md: S1A B1 & 1-7 (28.5 m), S7 1-4 (18.9 m), S8 1-5 (23.1 m), S7-S8 bridges at L2-4',
    'OSM w141905556, w1552906211, w1552906212, w141905434, w141905474: footprints',
  ],
  guesses: [
    'S1A upper floor elevation starts at road datum (27.5 m) with basement plinth seated below lowest ground (20.4 m) so 7 storeys match s4a-s8-01.jpg and clear the 38 m SW hill',
    'LT32 uses matching S1A white aluminium panel cladding (no separate exterior photo)',
    'north faces of S7 and S8 repeat the documented south louvre-band facade',
  ],
  build(b: Builder, site: Site) {
    // --- 1. S1A (Lee Wee Kheng Building: B1 + 7 levels, teal-green roof screen) ---
    const s1aPoly = clean(site.def(S1A_BODY).poly);
    const g1a = groundRange(site, s1aPoly); // [22.4, 38.3]
    const y1aBase = g1a.min - 2.0;
    const y1aRoad = 27.6; // road level on Science Drive 2 east frontage (243,64) = 27.84 m
    const f1a = 7;
    const fh1a = 4.05; // 28.35 m above road -> yTop = 55.95 m (clear of 38.3 m SW slope!)
    const y1aTop = y1aRoad + f1a * fh1a;

    const pairedSquare: FacadeRecipe = {
      kind: 'punched',
      wall: PAL.s9White,
      glass: PAL.glassDark,
      bay: 4.8,
      open: 0.44,
      sill: 1.25,
      head: 2.65,
      reveal: 0.16,
      endPier: 1.8,
      mullion: { width: 0.16, depth: 0.04, surface: PAL.s9White },
    };
    const ribbonS1A: FacadeRecipe = {
      kind: 'ribbon',
      wall: PAL.s9White,
      glass: PAL.glassDark,
      spandrel: PAL.s9White,
      bay: 2.0,
      sill: 1.25,
      head: 2.75,
      reveal: 0.12,
      endPier: 1.4,
      mullion: { width: 0.06, depth: 0.04, surface: PAL.steelDark },
    };

    // Grounded basement plinth below road datum down to lowest ground on NE slope
    b.prism(offset(s1aPoly, 0.06), y1aBase, y1aRoad + 0.1, PAL.concrete, { top: PAL.concrete, reach: 'always' });

    b.storeys(
      s1aPoly,
      { y0: y1aRoad, floors: f1a, floorH: fh1a, parapet: 0.9, base: y1aBase },
      (a, c, len) => {
        const n = edgeNormal(a, c);
        // East tower face facing Science Drive 2 (edge [5]: (250.8,41.1)->(237.7,77.3), L=38.5, n=(0.94,0.34)):
        // paired square dark windows (s4a-s8-01.jpg)!
        if (n[0] > 0.75 && len > 25) return pairedSquare;
        // Long SE/NW ribbon window facades (s1a-02.jpg)
        return ribbonS1A;
      },
    );
    b.roof(s1aPoly, y1aTop, 0.9, PAL.roofDeck, PAL.s9White);

    // Paired thin dark horizontal panel joint lines at every floor + "SCIENCE S1A" sign (s1a-02.jpg, s4a-s8-01.jpg)
    for (let i = 0; i < s1aPoly.length; i++) {
      const a = s1aPoly[i];
      const c = s1aPoly[(i + 1) % s1aPoly.length];
      const L = dist2(a, c);
      const n = edgeNormal(a, c);
      if (L < 6) continue;
      for (let f = 1; f <= f1a; f++) {
        const fy = y1aRoad + f * fh1a;
        wallBox(b, a, c, 0, L, fy - 0.14, fy - 0.06, 0.01, 0.07, PAL.steelDark, 'near');
        wallBox(b, a, c, 0, L, fy + 0.06, fy + 0.14, 0.01, 0.07, PAL.steelDark, 'near');
      }
      // East face facing Science Drive 2 (n≈(0.94, 0.34), L≈38.5): "SCIENCE S1A" + ground portal recess
      if (n[0] > 0.75 && L > 25) {
        wallText(b, a, c, 'SCIENCE S1A', {
          fromLeft: 14.0,
          y: y1aRoad + 3.2 * fh1a,
          height: 0.65,
          out: 0.16,
          surface: PAL.signDark,
          reach: 'far',
        });
        // Dark underpass/drive-in portal recess at road level (s4a-s8-01.jpg)
        wallBox(b, a, c, 12.0, 22.0, y1aRoad + 0.1, y1aRoad + 3.6, 0.01, 0.16, PAL.steelDark, 'mid');
      }
    }

    // Iconic bright teal-green rooftop plant screen crowning S1A (s4a-s8-01.jpg)
    const screenRing = offset(s1aPoly, -1.8);
    b.prism(screenRing, y1aTop + 0.4, y1aTop + 3.1, PAL.s1aTeal, {
      top: PAL.roofDeck,
      reach: 'always',
      collide: false,
    });

    // --- 2. LT32 (w1552906212, 3-storey white-panelled podium tucked into S1A NW) ---
    const lt32Poly = clean(site.def(LT32_ID).poly);
    const g32 = groundRange(site, lt32Poly);
    const y32Top = Math.max(g32.max + 6.5, y1aRoad + 3.5 * fh1a);
    b.prism(lt32Poly, g32.min - 2.0, y32Top, PAL.s9White, { top: PAL.roofDeck, reach: 'always' });
    b.roof(lt32Poly, y32Top, 0.75, PAL.roofDeck, PAL.s9White);

    // --- 3. S7 (4 storeys, 18.9 m) & S8 (5 storeys, 23.1 m) ---
    const s7Poly = clean(site.def(S7_ID).poly);
    const s8Poly = clean(site.def(S8_ID).poly);
    buildS7S8Block(b, site, s7Poly, 4, 18.8);
    buildS7S8Block(b, site, s8Poly, 5, 23.0);

    // --- 4. Green Barrel-Vault Skybridge Linking S1A to S7 (s1a-02.jpg, s4a-s8-01.jpg) ---
    const brP0: P2 = [245.5, 43.0];
    const brP1: P2 = [254.0, 32.5];
    const gBr = site.ground(249.8, 37.8);
    const yBr = Math.max(gBr + 4.8, 31.2);
    bridgeSpan(b, site, brP0, brP1, 4.0, yBr, {
      deckSurf: PAL.concrete,
      soffitSurf: PAL.whiteWall,
      sideSurf: PAL.whiteWall,
      railSurf: PAL.steelLight,
      columnsAt: [0.25, 0.75],
      colRadius: 0.28,
      colSurf: PAL.whiteWall,
    });
    // Curved green ribbed barrel-vault skylight canopy over the S1A-S7 bridge (s1a-02.jpg, s4a-s8-01.jpg)
    const brL = dist2(brP0, brP1);
    const brU: P2 = [(brP1[0] - brP0[0]) / brL, (brP1[1] - brP0[1]) / brL];
    barrelVaultBox(
      b,
      [(brP0[0] + brP1[0]) / 2, (brP0[1] + brP1[1]) / 2],
      brU,
      brL / 2 + 0.4,
      2.15,
      yBr + 2.45,
      1.05,
      {
        roofSurf: PAL.s1aTeal,
        gableSurf: PAL.glassGreen,
        soffitSurf: PAL.s1aTeal,
        segs: 8,
        thick: 0.14,
        reach: 'mid',
      },
    );

    // --- 5. S7-S8 Enclosed Connecting Bridges (levels 2-4, docs/sources/science.md) ---
    const g78 = site.ground(300.5, 41.0);
    for (let lvl = 0; lvl < 3; lvl++) {
      bridgeSpan(b, site, [295.5, 38.5], [304.5, 43.0], 4.2, g78 + 5.0 + lvl * 4.2, {
        deckSurf: PAL.concrete,
        soffitSurf: PAL.whiteWall,
        sideSurf: PAL.whiteWall,
        roofH: 3.6,
        roofSurf: lvl === 2 ? PAL.roofDeck : PAL.whiteWall,
        enclosedGlass: PAL.glassDark,
      });
    }
  },
});
