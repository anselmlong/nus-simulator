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
  bladeSign,
  bridgeSpan,
  groundRange,
  localRect,
  louvreBand,
  PAL,
  wallBox,
  wallText,
} from './kit.ts';

/**
 * S12 (w141905202), S12 east stair tower (w883097350), S13 (w141905403) and its north annex
 * (w877717635), the three stacked enclosed bridges spanning Science Drive 3, and the orange-soffit
 * covered linkway along Lower Kent Ridge Road in front of S12.
 *
 * Synthesizes:
 * - s12-02.jpg (2022) & s12-03.jpg (2023): 4-storey white slab block with 4 light grey-brown
 *   horizontal slat louvre bands on thin posts, dark strip windows, slender roof-edge guardrail,
 *   front covered linkway with warm orange-amber soffit, grey posts & red-brick path.
 * - s12-s13-01.jpg (2006): S12 blank white east stair tower with small horizontal slit windows and
 *   dark raised "SCIENCE S12" sign; S12/S13 louvre rhythm along Science Drive 3.
 * - s13-01.jpg (2023): 5-storey S13 with brown-grey horizontal louvre bands, three stacked enclosed
 *   glazed bridges over Science Drive 3 to S12, and orange-topped cream "S13" blade sign on lawn.
 */

const S12_ID = 'w141905202';
const S12_TOWER_ID = 'w883097350';
const S13_ID = 'w141905403';
const S13_ANNEX_ID = 'w877717635';

export default defineBuilding({
  id: 'science-s12-s13',
  replaces: [S12_ID, S12_TOWER_ID, S13_ID, S13_ANNEX_ID],
  sources: [
    '.audit/dossiers/science/s12-02.jpg: 2022 S12 north face 4 louvre bands, roof guardrail, orange-soffit covered linkway, brick path',
    '.audit/dossiers/science/s12-03.jpg: 2023 S12 west end white wall and orange-soffit linkway',
    '.audit/dossiers/science/s12-s13-01.jpg: 2006 S12 blank white east stair tower with horizontal slits and "SCIENCE S12" sign',
    '.audit/dossiers/science/s13-01.jpg: 2023 S13 north face brown louvre bands, three stacked enclosed bridges over Science Drive 3, orange-top "S13" blade sign',
    'docs/sources/science.md: S12 (4 lv, 15.4 m), S13 (5 lv, 24.1 m), S12-S13 bridges at levels 2-4, colour samples',
    'OSM w141905202, w883097350, w141905403, w877717635: footprints',
  ],
  guesses: [
    'south faces of S12 and S13 repeat the documented north white-slab and louvre facade',
    'exact interior clear heights of the three enclosed S12-S13 bridges over Science Drive 3',
  ],
  build(b: Builder, site: Site) {
    // --- 1. S12 Main Block (4 storeys, 15.4 m, 4 light grey-brown louvre bands) ---
    const s12Poly = clean(site.def(S12_ID).poly);
    const g12 = groundRange(site, s12Poly);
    const y12Base = g12.min - 2.0;
    const y12_0 = g12.min + 0.1; // ~19.1 m
    const f12 = 4;
    const fh12 = 3.85; // 15.4 m -> yTop = 34.5 m
    const y12Top = y12_0 + f12 * fh12;

    const stripRecipe: FacadeRecipe = {
      kind: 'ribbon',
      wall: PAL.whiteWall,
      glass: PAL.glassDark,
      spandrel: PAL.whiteWall,
      bay: 2.2,
      sill: 1.05,
      head: 2.75,
      reveal: 0.3,
      endPier: 0.5,
      mullion: { width: 0.06, depth: 0.06, surface: PAL.steel },
    };
    const endBlank: FacadeRecipe = {
      kind: 'blank',
      wall: PAL.whiteWall,
      glass: PAL.glassDark,
      bay: 3.0,
      sill: 1.0,
      head: 2.5,
      reveal: 0.2,
    };

    b.storeys(
      s12Poly,
      { y0: y12_0, floors: f12, floorH: fh12, parapet: 0.65, base: y12Base },
      (_a, _c, len) => (len > 30 ? stripRecipe : endBlank),
    );
    b.roof(s12Poly, y12Top, 0.65, PAL.roofDeck, PAL.whiteWall);
    // Slender flat-roof perimeter railing seen clearly in s12-02.jpg and s12-s13-01.jpg
    b.railing(offset(s12Poly, -0.25), y12Top + 0.65, 1.0, PAL.steelLight, null, true);

    // 4 horizontal light grey-brown slat louvre bands along S12 north and south facades
    for (let i = 0; i < s12Poly.length; i++) {
      const a = s12Poly[i];
      const c = s12Poly[(i + 1) % s12Poly.length];
      const L = dist2(a, c);
      if (L < 35) continue;
      for (let f = 0; f < f12; f++) {
        const fy = y12_0 + f * fh12;
        wallBox(b, a, c, 0, L, fy, fy + 0.24, 0.01, 0.3, PAL.whiteWall, 'mid');
        louvreBand(b, a, c, 0.6, L - 0.6, fy + 1.45, fy + 3.05, {
          slats: 5,
          out: 0.32,
          depth: 0.14,
          surface: PAL.louvreS12,
          postStep: 3.4,
          postSurf: PAL.steel,
          reach: 'mid',
        });
      }
    }

    // --- 2. S12 East Blank White Stair Tower (w883097350, s12-s13-01.jpg) ---
    const tPoly = clean(site.def(S12_TOWER_ID).poly);
    const gT = groundRange(site, tPoly);
    const yTTop = y12Top + 1.8; // rises ~1.8 m proud of S12 main roof
    b.prism(tPoly, gT.min - 2.0, yTTop, PAL.whiteWall, { top: PAL.roofDeck, reach: 'always' });
    b.roof(tPoly, yTTop, 0.65, PAL.roofDeck, PAL.whiteWall);
    b.railing(offset(tPoly, -0.2), yTTop + 0.65, 1.0, PAL.steelLight, null, true);
    // Horizontal dark slit windows & "SCIENCE S12" raised sign on the east face facing Science Drive 3 (s12-s13-01.jpg)
    for (let i = 0; i < tPoly.length; i++) {
      const a = tPoly[i];
      const c = tPoly[(i + 1) % tPoly.length];
      const n = edgeNormal(a, c);
      const L = dist2(a, c);
      // East face (n≈(0.94, 0.35), L≈8.7) -> "SCIENCE S12" + right-edge slits
      if (n[0] > 0.7 && L > 6) {
        for (let f = 0; f < 4; f++) {
          const wy = y12_0 + f * fh12 + 1.9;
          wallBox(b, a, c, 0.4, 1.7, wy, wy + 0.55, 0.01, 0.12, PAL.glassDark, 'mid');
        }
        wallText(b, a, c, 'SCIENCE S12', {
          fromLeft: 1.6,
          y: y12_0 + 2.4 * fh12,
          height: 0.54,
          out: 0.14,
          surface: PAL.signDark,
          reach: 'far',
        });
      }
      // North face (n≈(0.34, -0.94), L≈6.4) -> slit windows & "SCIENCE S12" facing Lower Kent Ridge Road (s12-s13-01.jpg)
      if (n[1] < -0.7 && L > 4) {
        for (let f = 0; f < 4; f++) {
          const wy = y12_0 + f * fh12 + 1.9;
          wallBox(b, a, c, L - 1.5, L - 0.35, wy, wy + 0.55, 0.01, 0.12, PAL.glassDark, 'mid');
        }
        wallText(b, a, c, 'SCIENCE S12', {
          fromLeft: 1.5,
          y: y12_0 + 2.45 * fh12,
          height: 0.44,
          out: 0.14,
          surface: PAL.signDark,
          reach: 'far',
        });
      }
    }

    // --- 3. S12 Front Covered Linkway with Warm Orange-Amber Soffit (s12-02.jpg, s12-03.jpg) ---
    // Runs along Lower Kent Ridge Road parallel to S12's north facade
    const lwU: P2 = [0.94, 0.34];
    const lwStart: P2 = [223.5, -63.0];
    const lwEnd: P2 = [282.5, -41.5];
    const lwLen = dist2(lwStart, lwEnd);
    const lwSegs = 10;
    for (let k = 0; k < lwSegs; k++) {
      const f0 = k / lwSegs;
      const f1 = (k + 1) / lwSegs;
      const p0: P2 = [lerp(lwStart[0], lwEnd[0], f0), lerp(lwStart[1], lwEnd[1], f0)];
      const p1: P2 = [lerp(lwStart[0], lwEnd[0], f1), lerp(lwStart[1], lwEnd[1], f1)];
      const mid: P2 = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
      const gy = site.ground(mid[0], mid[1]);
      const segLen = lwLen / lwSegs;
      const roofRing = localRect(mid, lwU, -segLen / 2 - 0.05, segLen / 2 + 0.05, -1.45, 1.45);
      // Thin dark-trimmed roof with warm orange-amber underside soffit (s12-02.jpg)
      b.prism(roofRing, gy + 2.85, gy + 3.08, PAL.steelDark, {
        top: PAL.roofMetal,
        bottom: PAL.linkOrangeSoffit,
        reach: 'mid',
        collide: false,
      });
      // Red-brick footpath pad underneath (s12-02.jpg)
      b.prism(roofRing, gy - 0.15, gy + 0.04, PAL.brickPath, {
        reach: 'near',
        collide: false,
        occlude: false,
      });
      // Steel posts on kerb side
      b.column(p0[0] + 0.38, p0[1] - 1.05, 0.08, site.ground(p0[0], p0[1]) - 0.3, gy + 2.85, PAL.steel, 'near');
      b.column(p0[0] - 0.38, p0[1] + 1.05, 0.08, site.ground(p0[0], p0[1]) - 0.3, gy + 2.85, PAL.steel, 'near');
    }

    // --- 4. S13 Main Block & North Annex (w141905403 & w877717635, 5 storeys, s13-01.jpg) ---
    const s13Poly = clean(site.def(S13_ID).poly);
    const g13 = groundRange(site, s13Poly);
    const y13Base = g13.min - 2.0;
    const y13_0 = g13.min + 0.1; // ~14.4 m
    const f13 = 5;
    const fh13 = 4.25; // 21.25 m -> yTop = 35.65 m (aligns cleanly with S12 across Science Drive 3!)
    const y13Top = y13_0 + f13 * fh13;

    b.storeys(
      s13Poly,
      { y0: y13_0, floors: f13, floorH: fh13, parapet: 0.75, base: y13Base },
      (_a, _c, len) => (len > 25 ? stripRecipe : endBlank),
    );
    b.roof(s13Poly, y13Top, 0.75, PAL.roofDeck, PAL.whiteWall);
    b.railing(offset(s13Poly, -0.25), y13Top + 0.75, 1.0, PAL.steelLight, null, true);

    for (let i = 0; i < s13Poly.length; i++) {
      const a = s13Poly[i];
      const c = s13Poly[(i + 1) % s13Poly.length];
      const L = dist2(a, c);
      if (L < 30) continue;
      for (let f = 0; f < f13; f++) {
        const fy = y13_0 + f * fh13;
        wallBox(b, a, c, 0, L, fy, fy + 0.25, 0.01, 0.3, PAL.whiteWall, 'mid');
        louvreBand(b, a, c, 0.6, L - 0.6, fy + 1.55, fy + 3.35, {
          slats: 5,
          out: 0.32,
          depth: 0.14,
          surface: PAL.louvreBrown,
          postStep: 3.4,
          postSurf: PAL.steel,
          reach: 'mid',
        });
      }
    }

    // S13 north-east annex (w877717635) matched seamlessly in white slab + brown louvres
    const annPoly = clean(site.def(S13_ANNEX_ID).poly);
    const gAnn = groundRange(site, annPoly);
    const fAnn = 4;
    const fhAnn = 4.0;
    const yAnn0 = gAnn.min + 0.1;
    b.storeys(
      annPoly,
      { y0: yAnn0, floors: fAnn, floorH: fhAnn, parapet: 0.6, base: gAnn.min - 1.8 },
      (_a, _c, len) => (len > 10 ? stripRecipe : endBlank),
    );
    b.roof(annPoly, yAnn0 + fAnn * fhAnn, 0.6, PAL.roofDeck, PAL.whiteWall);
    for (let i = 0; i < annPoly.length; i++) {
      const a = annPoly[i];
      const c = annPoly[(i + 1) % annPoly.length];
      const L = dist2(a, c);
      if (L < 12) continue;
      for (let f = 0; f < fAnn; f++) {
        const fy = yAnn0 + f * fhAnn;
        louvreBand(b, a, c, 0.5, L - 0.5, fy + 1.4, fy + 3.1, {
          slats: 4,
          out: 0.3,
          depth: 0.13,
          surface: PAL.louvreBrown,
          postStep: 3.5,
          reach: 'mid',
        });
      }
    }

    // --- 5. Three Stacked Enclosed Bridges over Science Drive 3 (S12 <-> S13 at L2, L3, L4, s13-01.jpg) ---
    // Spanning from S12 east face (286.0, -31.0) to S13 west face (295.0, -27.5)
    const gRoad3 = site.ground(290.5, -29.2); // ~19.5 m
    for (let lvl = 0; lvl < 3; lvl++) {
      const yDeck = gRoad3 + 5.1 + lvl * 3.85; // ~24.6, 28.45, 32.3 m (~5.1 m clear headroom over road!)
      bridgeSpan(b, site, [285.5, -31.2], [295.5, -27.5], 5.2, yDeck, {
        deckSurf: PAL.concrete,
        soffitSurf: PAL.whiteWall,
        sideSurf: PAL.whiteWall,
        roofH: 3.65,
        roofSurf: lvl === 2 ? PAL.roofDeck : PAL.whiteWall,
        enclosedGlass: PAL.glassDark,
      });
    }

    // Orange-topped cream blade sign "S13" on the sloping green lawn east of Science Drive 3 (s13-01.jpg)
    const gBlade = site.ground(302.0, -39.5);
    bladeSign(b, 302.0, -39.5, gBlade, Math.atan2(-0.35, -0.94), 'S13');
  },
});
