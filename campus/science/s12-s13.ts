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
  type Surface,
} from '../../bake/builder.ts';
import {
  bladeSign,
  groundRange,
  localRect,
  PAL,
  wallBox,
  wallText,
} from './kit.ts';

/**
 * S12 (w141905202), S12 east stair tower (w883097350), S13 (w141905403) and its north annex
 * (w877717635), the 4-level bare off-white concrete open-deck bridge spanning Science Drive 3,
 * and the warm orange-brown soffit covered linkway along Lower Kent Ridge Road.
 *
 * Calibrated against .audit/realism/refs/s12-s13/ (01-06.jpg, 2006-2023):
 * - 02.jpg (2022) & 04.jpg (2023): light grey-brown (#8B8784) see-through slatted louvre bands
 *   hung on thin vertical posts (~3 m apart) in front of open balconies with visible horizontal
 *   railings and recessed dark windows behind; weathered white slab bands (#D6DADE) with subtle
 *   grey rain-drip streaks along ledges; flat-roof perimeter guardrail.
 * - 04.jpg & 06.jpg (2023): S12-S13 bridge over Science Drive 3 is bare off-white concrete with
 *   4 levels of open deck, solid concrete parapets, shadowed interior bays, and white columns
 *   flanking the road; dense rain trees and 5 m shrubs along the bank; green "Science Dr 3"
 *   street sign, blue "P" parking rate board, and cream/orange "S13" totem.
 * - 02.jpg, 03.jpg, 05.jpg: front covered linkway with dark blue-grey steel posts (~4 m), muted
 *   warm orange-brown underside (#825830), brown roof trim, steel bar fence behind, red-brick
 *   footpath (#7F5F5D) with diagonal grey stripe bands.
 * - 01.jpg (2006): S12 blank white east stair tower with horizontal slit windows & "SCIENCE S12".
 */

const S12_ID = 'w141905202';
const S12_TOWER_ID = 'w883097350';
const S13_ID = 'w141905403';
const S13_ANNEX_ID = 'w877717635';

const C_WALL_WEATHERED = surf('render', '#D4D8DC');
const C_STAIN_LINE = surf('concrete', '#A5ABB0');
const C_LOUVRE_S12 = surf('louvre', '#8B8784');
const C_LOUVRE_S13 = surf('louvre', '#76726E');
const C_GLASS_SHADED = surf('glass', '#28323B');
const C_BRIDGE_CONC = surf('concrete', '#C8CBC8');
const C_LINK_SOFFIT = surf('paint', '#825830');
const C_LINK_POST = surf('metal', '#48525C');
const C_LINK_EDGE = surf('metal', '#5A4A3C');
const C_BRICK_RED = surf('brick', '#7F5F5D');
const C_BRICK_STRIPE = surf('paver', '#8A8D90');
const C_SIGN_GREEN = surf('sign', '#116460');

/** Multi-slat semi-open grey-brown louvre screen on thin posts with open balcony rail behind (02, 04.jpg!). */
function openSlatLouvreBay(
  b: Builder,
  a: P2,
  c: P2,
  u0: number,
  u1: number,
  fy: number,
  floorH: number,
  louvreSurf: Surface,
) {
  if (u1 - u0 < 1.0) return;
  const L = dist2(a, c);
  // Crisp white slab band line + subtle rain-streak drip underside (04.jpg)
  wallBox(b, a, c, 0, L, fy, fy + 0.24, 0.01, 0.34, C_WALL_WEATHERED, 'mid', false);
  wallBox(b, a, c, 0, L, fy - 0.09, fy, 0.01, 0.3, C_STAIN_LINE, 'near', false);
  // Open balcony horizontal handrail behind the louvre screen (02.jpg!)
  wallBox(b, a, c, u0, u1, fy + 1.02, fy + 1.09, 0.16, 0.22, PAL.steelLight, 'near', false);
  // 4 thin horizontal see-through slatted louvre bars spanning the upper 1.25 m of the floor
  const yL0 = fy + floorH - 1.25;
  const yL1 = fy + floorH - 0.06;
  for (let s = 0; s < 4; s++) {
    const sy = lerp(yL0 + 0.08, yL1 - 0.08, s / 3);
    wallBox(b, a, c, u0, u1, sy - 0.075, sy + 0.075, 0.36, 0.49, louvreSurf, s % 2 === 0 ? 'mid' : 'near', false);
  }
  // Slender vertical steel suspension rods spaced every ~3.1 m (02, 04.jpg)
  const nPosts = Math.max(2, Math.round((u1 - u0) / 3.1));
  for (let k = 0; k <= nPosts; k++) {
    const u = lerp(u0 + 0.15, u1 - 0.15, k / nPosts);
    wallBox(b, a, c, u - 0.03, u + 0.03, fy + 0.24, yL1 + 0.05, 0.44, 0.51, PAL.steel, 'near', false);
  }
}

export default defineBuilding({
  id: 'science-s12-s13',
  replaces: [S12_ID, S12_TOWER_ID, S13_ID, S13_ANNEX_ID],
  sources: [
    '.audit/realism/refs/s12-s13/01.jpg: 2006 S12 blank white east stair tower with horizontal slit windows & "SCIENCE S12" sign',
    '.audit/realism/refs/s12-s13/02.jpg: 2022 S12 north face 4 semi-open light grey-brown slatted louvre bands on posts over railed balconies, roof guardrail, muted orange-brown soffit covered linkway, dark blue-grey posts, steel bar fence, red-brick path with grey stripes',
    '.audit/realism/refs/s12-s13/03.jpg & 05.jpg: 2022-2023 S12 west end & linkway along Lower Kent Ridge Road',
    '.audit/realism/refs/s12-s13/04.jpg & 06.jpg: 2023 S13 north face, 4-level bare off-white concrete open-deck bridge over Science Drive 3, dense rain trees & 5 m shrubs, green "Science Dr 3" sign, blue "P" board, orange-top "S13" totem',
    'OSM w141905202, w883097350, w141905403, w877717635: footprints',
  ],
  guesses: [
    'south faces of S12 and S13 repeat the documented north weathered white-slab and slatted louvre facade',
    'S13 roof layout and main ground-floor entrance doors',
    'exact interior floor heights of the 4-level concrete bridge linking S12 and S13',
  ],
  build(b: Builder, site: Site) {
    // --- 1. S12 Main Block (4 storeys, 15.2 m, 4 light grey-brown see-through louvre bands) ---
    const s12Poly = clean(site.def(S12_ID).poly);
    const g12 = groundRange(site, s12Poly);
    const y12Base = g12.min - 2.0;
    const y12_0 = g12.min + 0.1;
    const f12 = 4;
    const fh12 = 3.75; // ~15.0 m
    const y12Top = y12_0 + f12 * fh12;

    const stripRecipe: FacadeRecipe = {
      kind: 'ribbon',
      wall: C_WALL_WEATHERED,
      glass: C_GLASS_SHADED,
      spandrel: C_WALL_WEATHERED,
      bay: 2.2,
      sill: 1.05,
      head: 2.65,
      reveal: 0.42,
      endPier: 0.5,
      mullion: { width: 0.06, depth: 0.06, surface: PAL.steel },
    };
    const endBlank: FacadeRecipe = {
      kind: 'blank',
      wall: C_WALL_WEATHERED,
      glass: C_GLASS_SHADED,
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
    b.roof(s12Poly, y12Top, 0.65, PAL.roofDeck, C_WALL_WEATHERED);
    b.railing(offset(s12Poly, -0.25), y12Top + 0.65, 1.0, PAL.steelLight, null, true);

    for (let i = 0; i < s12Poly.length; i++) {
      const a = s12Poly[i];
      const c = s12Poly[(i + 1) % s12Poly.length];
      const L = dist2(a, c);
      if (L < 35) continue;
      for (let f = 0; f < f12; f++) {
        openSlatLouvreBay(b, a, c, 0.6, L - 0.6, y12_0 + f * fh12, fh12, C_LOUVRE_S12);
      }
    }

    // --- 2. S12 East Blank White Stair Tower (w883097350, 01.jpg) ---
    const tPoly = clean(site.def(S12_TOWER_ID).poly);
    const gT = groundRange(site, tPoly);
    const yTTop = y12Top + 1.8;
    b.prism(tPoly, gT.min - 2.0, yTTop, C_WALL_WEATHERED, { top: PAL.roofDeck, reach: 'always' });
    b.roof(tPoly, yTTop, 0.65, PAL.roofDeck, C_WALL_WEATHERED);
    b.railing(offset(tPoly, -0.2), yTTop + 0.65, 1.0, PAL.steelLight, null, true);
    for (let i = 0; i < tPoly.length; i++) {
      const a = tPoly[i];
      const c = tPoly[(i + 1) % tPoly.length];
      const n = edgeNormal(a, c);
      const L = dist2(a, c);
      if (n[0] > 0.7 && L > 6) {
        for (let f = 0; f < 4; f++) {
          const wy = y12_0 + f * fh12 + 1.85;
          wallBox(b, a, c, 0.4, 1.7, wy, wy + 0.52, 0.01, 0.12, C_GLASS_SHADED, 'mid');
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
      if (n[1] < -0.7 && L > 4) {
        for (let f = 0; f < 4; f++) {
          const wy = y12_0 + f * fh12 + 1.85;
          wallBox(b, a, c, L - 1.5, L - 0.35, wy, wy + 0.52, 0.01, 0.12, C_GLASS_SHADED, 'mid');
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

    // --- 3. S12 Front Covered Linkway (Muted Orange-Brown Soffit, Dark Blue-Grey Posts, Red-Brick Path, 02, 03, 05.jpg) ---
    const lwU: P2 = [0.94, 0.34];
    const lwN: P2 = [-lwU[1], lwU[0]];
    const lwStart: P2 = [223.5, -63.0];
    const lwEnd: P2 = [282.5, -41.5];
    const lwLen = dist2(lwStart, lwEnd);
    const lwSegs = 14; // ~4.4 m post spacing matching 02.jpg!
    for (let k = 0; k < lwSegs; k++) {
      const f0 = k / lwSegs;
      const f1 = (k + 1) / lwSegs;
      const p0: P2 = [lerp(lwStart[0], lwEnd[0], f0), lerp(lwStart[1], lwEnd[1], f0)];
      const p1: P2 = [lerp(lwStart[0], lwEnd[0], f1), lerp(lwStart[1], lwEnd[1], f1)];
      const mid: P2 = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
      const gy = site.ground(mid[0], mid[1]);
      const segLen = lwLen / lwSegs;
      const roofRing = localRect(mid, lwU, -segLen / 2 - 0.04, segLen / 2 + 0.04, -1.48, 1.48);
      // Brown-edged roof with muted warm orange-brown soffit underside (02.jpg!)
      b.prism(roofRing, gy + 2.85, gy + 3.08, C_LINK_EDGE, {
        top: PAL.roofMetal,
        bottom: C_LINK_SOFFIT,
        reach: 'mid',
        collide: false,
      });
      // Red-brick footpath pad with periodic grey stripe bands underneath (02.jpg)
      const pathSurf = k % 3 === 0 ? C_BRICK_STRIPE : C_BRICK_RED;
      b.prism(roofRing, gy - 0.14, gy + 0.04, pathSurf, {
        reach: 'near',
        collide: false,
        occlude: false,
      });
      // Dark blue-grey steel posts (~4.4 m spacing, 02.jpg)
      const g0 = site.ground(p0[0], p0[1]);
      b.column(p0[0] + lwN[0] * 1.12, p0[1] + lwN[1] * 1.12, 0.08, g0 - 0.3, gy + 2.85, C_LINK_POST, 'near');
      b.column(p0[0] - lwN[0] * 1.12, p0[1] - lwN[1] * 1.12, 0.08, g0 - 0.3, gy + 2.85, C_LINK_POST, 'near');
      // Steel bar fence running along the planted bank behind the linkway (02.jpg)
      b.railing(
        [
          [p0[0] + lwN[0] * 1.35, p0[1] + lwN[1] * 1.35],
          [p1[0] + lwN[0] * 1.35, p1[1] + lwN[1] * 1.35],
        ],
        gy + 0.04,
        1.02,
        C_LINK_POST,
        null,
        false,
      );
    }

    // --- 4. S13 Main Block & North Annex (w141905403 & w877717635, 5 storeys, 04 & 06.jpg) ---
    const s13Poly = clean(site.def(S13_ID).poly);
    const g13 = groundRange(site, s13Poly);
    const y13Base = g13.min - 2.0;
    const y13_0 = g13.min + 0.1;
    const f13 = 5;
    const fh13 = 4.15;
    const y13Top = y13_0 + f13 * fh13;

    b.storeys(
      s13Poly,
      { y0: y13_0, floors: f13, floorH: fh13, parapet: 0.75, base: y13Base },
      (_a, _c, len) => (len > 25 ? stripRecipe : endBlank),
    );
    b.roof(s13Poly, y13Top, 0.75, PAL.roofDeck, C_WALL_WEATHERED);
    b.railing(offset(s13Poly, -0.25), y13Top + 0.75, 1.0, PAL.steelLight, null, true);

    for (let i = 0; i < s13Poly.length; i++) {
      const a = s13Poly[i];
      const c = s13Poly[(i + 1) % s13Poly.length];
      const L = dist2(a, c);
      if (L < 30) continue;
      for (let f = 0; f < f13; f++) {
        openSlatLouvreBay(b, a, c, 0.6, L - 0.6, y13_0 + f * fh13, fh13, C_LOUVRE_S13);
      }
    }

    const annPoly = clean(site.def(S13_ANNEX_ID).poly);
    const gAnn = groundRange(site, annPoly);
    const fAnn = 4;
    const fhAnn = 3.95;
    const yAnn0 = gAnn.min + 0.1;
    b.storeys(
      annPoly,
      { y0: yAnn0, floors: fAnn, floorH: fhAnn, parapet: 0.6, base: gAnn.min - 1.8 },
      (_a, _c, len) => (len > 10 ? stripRecipe : endBlank),
    );
    b.roof(annPoly, yAnn0 + fAnn * fhAnn, 0.6, PAL.roofDeck, C_WALL_WEATHERED);
    for (let i = 0; i < annPoly.length; i++) {
      const a = annPoly[i];
      const c = annPoly[(i + 1) % annPoly.length];
      const L = dist2(a, c);
      if (L < 12) continue;
      for (let f = 0; f < fAnn; f++) {
        openSlatLouvreBay(b, a, c, 0.5, L - 0.5, yAnn0 + f * fhAnn, fhAnn, C_LOUVRE_S13);
      }
    }

    // --- 5. S12-S13 4-Level Bare Off-White Concrete Open-Deck Bridge over Science Drive 3 (04.jpg right!) ---
    // Substantial bare off-white concrete structure with 4 stacked open decks, solid concrete parapets,
    // shadowed openings behind wire-mesh/bars, and sturdy white columns flanking Science Drive 3.
    const brP0: P2 = [285.2, -31.4];
    const brP1: P2 = [295.6, -27.4];
    const brL = dist2(brP0, brP1);
    const brU: P2 = [(brP1[0] - brP0[0]) / brL, (brP1[1] - brP0[1]) / brL];
    const brN: P2 = [-brU[1], brU[0]];
    const brMid: P2 = [(brP0[0] + brP1[0]) / 2, (brP0[1] + brP1[1]) / 2];
    const gRoad3 = site.ground(brMid[0], brMid[1]);
    const brHalfW = 3.4;
    const brRing = localRect(brMid, brU, -brL / 2, brL / 2, -brHalfW, brHalfW);
    const brInnerRing = localRect(brMid, brU, -brL / 2 + 0.1, brL / 2 - 0.1, -brHalfW + 0.45, brHalfW - 0.45);
    const yBr0 = gRoad3 + 4.95; // ~5 m clear road headroom underneath (04.jpg!)
    const brLvlH = 3.65;
    for (let lvl = 0; lvl < 4; lvl++) {
      const yDeck = yBr0 + lvl * brLvlH;
      // Bare off-white concrete deck slab + solid concrete parapet wall (1.25 m tall, 04.jpg!)
      b.prism(brRing, yDeck - 0.35, yDeck + 1.15, C_BRIDGE_CONC, {
        top: PAL.concrete,
        bottom: C_BRIDGE_CONC,
        reach: 'always',
        collide: lvl === 0,
      });
      // Dark shadowed recessed open-deck gallery band above the solid concrete parapet
      b.prism(brInnerRing, yDeck + 1.15, yDeck + brLvlH - 0.35, C_GLASS_SHADED, {
        top: false,
        bottom: false,
        reach: 'mid',
        collide: false,
      });
      // Thin vertical mesh-frame mullions along the open-deck fronts
      for (const side of [-1, 1]) {
        const sA: P2 = [brP0[0] + brN[0] * side * (brHalfW - 0.12), brP0[1] + brN[1] * side * (brHalfW - 0.12)];
        const sB: P2 = [brP1[0] + brN[0] * side * (brHalfW - 0.12), brP1[1] + brN[1] * side * (brHalfW - 0.12)];
        for (const f of [0.25, 0.5, 0.75]) {
          const px = lerp(sA[0], sB[0], f);
          const pz = lerp(sA[1], sB[1], f);
          b.column(px, pz, 0.06, yDeck + 1.15, yDeck + brLvlH - 0.35, PAL.steelDark, 'near');
        }
      }
    }
    // Concrete roof cap crowning the 4th bridge deck
    const yBrRoof = yBr0 + 4 * brLvlH;
    b.prism(brRing, yBrRoof - 0.35, yBrRoof + 0.55, C_BRIDGE_CONC, {
      top: PAL.roofDeck,
      bottom: C_BRIDGE_CONC,
      reach: 'always',
      collide: false,
    });
    // Sturdy white portal columns flanking the road kerbs under the bridge (04.jpg)
    for (const f of [0.08, 0.92]) {
      const cx = lerp(brP0[0], brP1[0], f);
      const cz = lerp(brP0[1], brP1[1], f);
      for (const side of [-0.85, 0.85]) {
        const px = cx + brN[0] * side * brHalfW;
        const pz = cz + brN[1] * side * brHalfW;
        b.column(px, pz, 0.36, site.ground(px, pz) - 0.6, yBr0 - 0.3, C_WALL_WEATHERED, 'mid');
      }
    }

    // --- 6. Street Signs, S13 Blade Sign & Dense Rain Trees / 5 m Shrubs along the Bank (04, 05, 06.jpg!) ---
    const gBlade = site.ground(302.0, -39.5);
    bladeSign(b, 302.0, -39.5, gBlade, Math.atan2(-0.35, -0.94), 'S13');

    // Green "Science Dr 3" street sign + blue "P" parking rate board near Science Drive 3 corner (04.jpg!)
    const gSt = site.ground(304.5, -45.5);
    b.column(304.5, -45.5, 0.05, gSt - 0.2, gSt + 2.55, PAL.steelLight, 'near');
    b.box([304.5, gSt + 2.35, -45.5], [1.45, 0.28, 0.06], C_SIGN_GREEN, {
      yaw: Math.atan2(0.35, 0.94),
      reach: 'near',
      collide: false,
    });
    const gP = site.ground(302.6, -44.2);
    b.column(302.6, -44.2, 0.04, gP - 0.2, gP + 2.35, PAL.steel, 'near');
    b.box([302.6, gP + 1.85, -44.2], [0.55, 0.65, 0.06], PAL.nusBlue, { yaw: Math.atan2(0.35, 0.94), reach: 'near', collide: false });
    b.box([302.6, gP + 1.25, -44.2], [0.75, 0.52, 0.06], PAL.nusOrange, { yaw: Math.atan2(0.35, 0.94), reach: 'near', collide: false });

    // Rain trees and dense ~5 m tall shrubs screening the lower two floors of S13 and S12 (04, 05, 06.jpg!)
    for (const [tx, tz, rad, sp] of [
      [308.0, -44.0, 6.8, 'raintree'],
      [323.0, -37.5, 6.5, 'raintree'],
      [304.5, -36.5, 2.8, 'broadleaf'],
      [311.5, -34.2, 2.9, 'broadleaf'],
      [318.0, -31.8, 2.8, 'broadleaf'],
      [252.0, -47.0, 5.5, 'raintree'],
      [272.0, -40.5, 5.2, 'raintree'],
    ] as const) {
      b.tree({ x: tx, z: tz, radius: rad, species: sp });
    }
    b.planting(
      clean([
        [232, -55],
        [278, -38],
        [277, -34],
        [231, -51],
      ]),
      { size: 1.4, density: 1.4 },
    );
  },
});
