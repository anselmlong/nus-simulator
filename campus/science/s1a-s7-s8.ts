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
  barrelVaultBox,
  bridgeSpan,
  groundRange,
  localRect,
  PAL,
  wallBox,
  wallText,
} from './kit.ts';

/**
 * Lee Wee Kheng Building (S1A: w141905556 / w1552906211, LT32: w1552906212),
 * S7 (w141905434), S8 (w141905474), the S1A covered drive-in ramp & angled corner wall,
 * and the green ribbed barrel-vault skybridge linking S1A to S7.
 *
 * Calibrated against .audit/realism/refs/s1-s1a-s7-s8/ (02, 03, 04, 05, 06.jpg, 2019-2023):
 * - 04.jpg (2019): S1A weathered light grey-white metal panel tower (#C6CBD2) with double dark
 *   horizontal joint lines at each floor, paired 1.1 m square dark windows in 7-8 rows on the
 *   east face, "SCIENCE S1A" dark capitals, bright teal-green (#2F9A78) rooftop screen, green
 *   ribbed barrel-vault skybridge to S7, and S8/S7 weathered white slabs with multi-slat dark
 *   horizontal louvre bands (#3F4043, ~2/3 of each floor) on thin 3 m posts.
 * - 02.jpg, 05.jpg, 06.jpg (2023): S1A covered ramp — wide white slab (~1.2 m thick, ~4 m clear)
 *   carried on square white columns creating a covered drive into the block, angled blank pale-
 *   grey corner wall (#8E9597) with white stair-symbol plate, green pipe railing (#1F6B4F) along
 *   the kerb, and raised dark "SCIENCE S7" on S7's weathered white end wall.
 * - 03.jpg (2019): S1A base upright metal panels with double horizontal joints, dark ribbon
 *   windows, low white retaining parapets, two white AC condensers behind a low wall, green
 *   curved ribbed skybridge roof.
 */

const S1A_PARENT = 'w141905556';
const S1A_BODY = 'w1552906211';
const LT32_ID = 'w1552906212';
const S7_ID = 'w141905434';
const S8_ID = 'w141905474';

const C_S1A_PANEL = surf('metal', '#C6CBD2');
const C_S1A_JOINT = surf('metal', '#4A4E57');
const C_TEAL_GREEN = surf('paint', '#2F9A78');
const C_TEAL_RIB = surf('metal', '#1D6E54');
const C_RAMP_WALL = surf('concrete', '#8E9597');
const C_GREEN_RAIL = surf('paint', '#1F6B4F');
const C_S8_WALL = surf('render', '#CED2D4');
const C_S8_LOUVRE = surf('louvre', '#3F4043');
const C_AC_BOX = surf('metal', '#D6D8DA');

/** Multi-slat dark horizontal louvre band covering ~2/3 of each floor on S7 and S8 (04.jpg!). */
function s7s8LouvreFloor(b: Builder, a: P2, c: P2, fy: number, floorH: number) {
  const L = dist2(a, c);
  // Weathered white slab band
  wallBox(b, a, c, 0, L, fy, fy + 0.3, 0.01, 0.32, C_S8_WALL, 'mid', false);
  // Visible balcony rail behind the louvre screen
  wallBox(b, a, c, 0.6, L - 0.6, fy + 1.0, fy + 1.08, 0.16, 0.22, PAL.steelLight, 'near', false);
  // Multi-slat dark louvre screen covering ~2/3 of floor height (~2.3 m high, 04.jpg!)
  const yL0 = fy + 1.25;
  const yL1 = fy + floorH - 0.06;
  const slats = 5;
  for (let s = 0; s < slats; s++) {
    const sy = lerp(yL0 + 0.1, yL1 - 0.1, s / (slats - 1));
    wallBox(b, a, c, 0.6, L - 0.6, sy - 0.09, sy + 0.09, 0.34, 0.48, C_S8_LOUVRE, s % 2 === 0 ? 'mid' : 'near', false);
  }
  // Thin vertical steel suspension posts spaced ~3.0 m apart (04.jpg)
  const nPosts = Math.max(2, Math.round((L - 1.2) / 3.0));
  for (let k = 0; k <= nPosts; k++) {
    const u = lerp(0.75, L - 0.75, k / nPosts);
    wallBox(b, a, c, u - 0.03, u + 0.03, fy + 0.3, yL1 + 0.05, 0.44, 0.52, PAL.steelDark, 'near', false);
  }
}

function buildS7S8Block(
  b: Builder,
  site: Site,
  poly: P2[],
  floors: number,
  targetH: number,
  endSign?: string,
) {
  const g = groundRange(site, poly);
  const yBase = g.min - 2.0;
  const y0 = g.min + 0.1;
  const floorH = targetH / floors;
  const yTop = y0 + floors * floorH;

  const strip: FacadeRecipe = {
    kind: 'ribbon',
    wall: C_S8_WALL,
    glass: PAL.glassDark,
    spandrel: C_S8_WALL,
    bay: 2.2,
    sill: 1.0,
    head: floorH - 0.95,
    reveal: 0.38,
    endPier: 0.6,
    mullion: { width: 0.06, depth: 0.06, surface: PAL.steelDark },
  };
  const blank: FacadeRecipe = {
    kind: 'blank',
    wall: C_S8_WALL,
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
  b.roof(poly, yTop, 0.75, PAL.roofDeck, C_S8_WALL);

  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const c = poly[(i + 1) % poly.length];
    const L = dist2(a, c);
    const n = edgeNormal(a, c);
    if (L >= 35) {
      for (let f = 0; f < floors; f++) {
        s7s8LouvreFloor(b, a, c, y0 + f * floorH, floorH);
      }
    } else if (endSign && n[0] < -0.7 && L > 10) {
      // Raised dark "SCIENCE S7" on S7's weathered white west end wall facing S1A (05.jpg left!)
      wallText(b, a, c, endSign, {
        fromLeft: 2.2,
        y: yTop - 3.6,
        height: 0.56,
        out: 0.14,
        surface: PAL.signDark,
        reach: 'far',
      });
      // Recessed dark doorway & upper square window on S7 west end (05.jpg)
      wallBox(b, a, c, L * 0.4, L * 0.72, y0 + 0.1, y0 + 3.2, 0.01, 0.14, PAL.glassDark, 'mid', false);
      wallBox(b, a, c, L * 0.4, L * 0.72, y0 + 4.8, y0 + 8.0, 0.01, 0.14, PAL.glassDark, 'mid', false);
    }
  }
}

export default defineBuilding({
  id: 'science-s1a-s7-s8',
  replaces: [S1A_PARENT, S1A_BODY, LT32_ID, S7_ID, S8_ID],
  sources: [
    '.audit/realism/refs/s1-s1a-s7-s8/04.jpg: 2019 S1A east face paired 1.1 m square windows in 7-8 rows, double horizontal panel joints, "SCIENCE S1A", teal-green roof screen, green ribbed barrel-vault skybridge, S7 & S8 multi-slat dark louvre bands',
    '.audit/realism/refs/s1-s1a-s7-s8/03.jpg: 2019 S1A base upright metal panels with double horizontal joints, dark ribbon windows, low white parapets, AC condensers, green curved ribbed skybridge',
    '.audit/realism/refs/s1-s1a-s7-s8/02.jpg, 05.jpg & 06.jpg: 2023 S1A covered drive-in ramp slab on white square columns, angled pale-grey corner wall with stair symbol plate, green kerb railing, "SCIENCE S7" on S7 west end',
    'OSM w141905556, w1552906211, w1552906212, w141905434, w141905474: footprints',
  ],
  guesses: [
    'S1A upper floor elevation starts at road datum (27.6 m) with basement plinth seated below lowest ground so 7 storeys clear the 38 m SW hill',
    'LT32 uses matching S1A white-grey panel cladding (no separate exterior photo)',
    'north faces of S7 and S8 repeat the documented south multi-slat louvre facade',
  ],
  build(b: Builder, site: Site) {
    // --- 1. S1A (Lee Wee Kheng Building: B1 + 7 levels, teal-green roof screen) ---
    const s1aPoly = clean(site.def(S1A_BODY).poly);
    const g1a = groundRange(site, s1aPoly);
    const y1aBase = g1a.min - 2.0;
    const y1aRoad = 27.6;
    const f1a = 7;
    const fh1a = 4.0; // 28.0 m above road -> yTop = 55.6 m
    const y1aTop = y1aRoad + f1a * fh1a;

    // Paired 1.1 m square windows (0.5 m apart) on the east face (04.jpg, 05.jpg!)
    const pairedSquare: FacadeRecipe = {
      kind: 'punched',
      wall: C_S1A_PANEL,
      glass: PAL.glassDark,
      bay: 4.8,
      open: 0.48,
      sill: 1.35,
      head: 2.55,
      reveal: 0.16,
      endPier: 1.8,
      mullion: { width: 0.48, depth: 0.04, surface: C_S1A_PANEL },
    };
    const ribbonS1A: FacadeRecipe = {
      kind: 'ribbon',
      wall: C_S1A_PANEL,
      glass: PAL.glassDark,
      spandrel: C_S1A_PANEL,
      bay: 2.0,
      sill: 1.25,
      head: 2.75,
      reveal: 0.12,
      endPier: 1.4,
      mullion: { width: 0.06, depth: 0.04, surface: PAL.steelDark },
    };

    // Grounded basement plinth below road datum down to lowest NE slope
    b.prism(offset(s1aPoly, 0.06), y1aBase, y1aRoad + 0.1, PAL.concrete, { top: PAL.concrete, reach: 'always' });

    b.storeys(
      s1aPoly,
      { y0: y1aRoad, floors: f1a, floorH: fh1a, parapet: 0.9, base: y1aBase },
      (a, c, len) => {
        const n = edgeNormal(a, c);
        if (n[0] > 0.75 && len > 25) return pairedSquare;
        return ribbonS1A;
      },
    );
    b.roof(s1aPoly, y1aTop, 0.9, PAL.roofDeck, C_S1A_PANEL);

    // Double dark horizontal panel joint lines at every floor + upright 2.4 m vertical panel joints (03, 04, 05.jpg!)
    for (let i = 0; i < s1aPoly.length; i++) {
      const a = s1aPoly[i];
      const c = s1aPoly[(i + 1) % s1aPoly.length];
      const L = dist2(a, c);
      const n = edgeNormal(a, c);
      if (L < 6) continue;
      for (let f = 1; f <= f1a; f++) {
        const fy = y1aRoad + f * fh1a;
        wallBox(b, a, c, 0, L, fy - 0.15, fy - 0.07, 0.01, 0.065, C_S1A_JOINT, 'mid', false);
        wallBox(b, a, c, 0, L, fy + 0.07, fy + 0.15, 0.01, 0.065, C_S1A_JOINT, 'mid', false);
      }
      // Vertical panel module seams every 2.4 m (03, 05.jpg)
      for (let u = 2.4; u < L - 0.6; u += 2.4) {
        wallBox(b, a, c, u - 0.02, u + 0.02, y1aRoad + 0.2, y1aTop + 0.8, 0.01, 0.045, C_S1A_JOINT, 'near', false);
      }

      // East face facing Science Drive 2: "SCIENCE S1A" + ground drive-in portal + low white wall & AC units (03, 04.jpg!)
      if (n[0] > 0.75 && L > 25) {
        wallText(b, a, c, 'SCIENCE S1A', {
          fromLeft: 14.0,
          y: y1aRoad + 3.2 * fh1a,
          height: 0.64,
          out: 0.16,
          surface: PAL.signDark,
          reach: 'far',
        });
        wallBox(b, a, c, 12.0, 22.0, y1aRoad + 0.1, y1aRoad + 3.7, 0.01, 0.16, PAL.steelDark, 'mid', false);
        // Two white AC condensers behind a low white wall near base (03.jpg)
        wallBox(b, a, c, 24.5, 29.5, y1aRoad, y1aRoad + 1.15, 1.35, 1.65, C_S1A_PANEL, 'near', true);
        wallBox(b, a, c, 25.2, 26.8, y1aRoad, y1aRoad + 1.65, 0.2, 1.15, C_AC_BOX, 'near', false);
        wallBox(b, a, c, 27.2, 28.8, y1aRoad, y1aRoad + 1.65, 0.2, 1.15, C_AC_BOX, 'near', false);
      }
    }

    // Bright teal-green (#2F9A78) rooftop plant screen crowning S1A (04.jpg!)
    const screenRing = offset(s1aPoly, -1.8);
    b.prism(screenRing, y1aTop + 0.4, y1aTop + 3.1, C_TEAL_GREEN, {
      top: PAL.roofDeck,
      reach: 'always',
      collide: false,
    });

    // --- 1b. S1A Covered Drive-In Ramp Slab, Angled Pale-Grey Corner Wall & Green Kerb Railing (02, 05, 06.jpg!) ---
    // Projects off S1A's NW/north face (edge [0]/[1]: (221.1,66.4)->(232.8,32.5), n=(-0.94,-0.34))
    const rampC: P2 = [225.5, 44.5];
    const rampU: P2 = [-0.94, -0.34]; // outward from S1A NW face toward the side drive
    const gRamp = site.ground(rampC[0], rampC[1]);
    const yRampSlab = Math.max(gRamp + 4.1, y1aRoad + 0.4); // ~4.1 m clear drive headroom (02, 05.jpg!)
    // Wide white covered-drive slab (~1.15 m thick) carried on sturdy square white columns
    const rampSlabRing = localRect(rampC, rampU, -1.0, 9.5, -5.2, 5.2);
    b.prism(rampSlabRing, yRampSlab, yRampSlab + 1.15, C_S1A_PANEL, {
      top: PAL.roofDeck,
      bottom: PAL.concrete,
      reach: 'always',
      collide: false,
    });
    const rampYaw = Math.atan2(rampU[1], rampU[0]);
    const rampV: P2 = [-rampU[1], rampU[0]];
    for (const [du, dv] of [
      [7.8, -4.4],
      [7.8, 4.4],
      [2.8, -4.4],
      [2.8, 4.4],
    ] as const) {
      const px = rampC[0] + rampU[0] * du + rampV[0] * dv;
      const pz = rampC[1] + rampU[1] * du + rampV[1] * dv;
      const gy = site.ground(px, pz);
      b.box([px, gy - 0.5, pz], [0.58, Math.max(0.5, yRampSlab - gy + 0.55), 0.58], C_S1A_PANEL, {
        yaw: rampYaw,
        reach: 'mid',
        collide: true,
      });
    }
    // Angled blank pale-grey corner wall (#8E9597) with white stair-symbol plate & green kerb railing (02, 05.jpg!)
    const wallC: P2 = [219.0, 50.8];
    const gCW = site.ground(wallC[0], wallC[1]);
    const cornerWallRing = localRect(wallC, rampU, -0.5, 6.2, -0.45, 0.45);
    b.prism(cornerWallRing, gCW - 0.5, gCW + 5.8, C_RAMP_WALL, { reach: 'mid', collide: true });
    // White square stair-symbol plate on the corner wall
    b.box([wallC[0] + rampU[0] * 4.5, gCW + 1.4, wallC[1] + rampU[1] * 4.5 + 0.48], [0.65, 0.78, 0.06], PAL.signWhite, {
      yaw: rampYaw,
      reach: 'near',
      collide: false,
    });
    // Green tubular kerb railing flanking the ramp entry (02, 05.jpg!)
    b.railing(
      [
        [218.8, 46.5],
        [214.5, 48.0],
      ],
      gCW + 0.05,
      1.05,
      C_GREEN_RAIL,
      null,
      false,
    );

    // --- 2. LT32 (w1552906212, 3-storey white-panelled podium tucked into S1A NW) ---
    const lt32Poly = clean(site.def(LT32_ID).poly);
    const g32 = groundRange(site, lt32Poly);
    const y32Top = Math.max(g32.max + 6.5, y1aRoad + 3.5 * fh1a);
    b.prism(lt32Poly, g32.min - 2.0, y32Top, C_S1A_PANEL, { top: PAL.roofDeck, reach: 'always' });
    b.roof(lt32Poly, y32Top, 0.75, PAL.roofDeck, C_S1A_PANEL);

    // --- 3. S7 (4 storeys, 18.8 m, SCIENCE S7 sign) & S8 (5 storeys, 23.0 m) ---
    const s7Poly = clean(site.def(S7_ID).poly);
    const s8Poly = clean(site.def(S8_ID).poly);
    buildS7S8Block(b, site, s7Poly, 4, 18.8, 'SCIENCE S7');
    buildS7S8Block(b, site, s8Poly, 5, 23.0);

    // --- 4. Green Ribbed Barrel-Vault Skybridge Linking S1A to S7 (03, 04.jpg!) ---
    const brP0: P2 = [245.5, 43.0];
    const brP1: P2 = [254.0, 32.5];
    const gBr = site.ground(249.8, 37.8);
    const yBr = Math.max(gBr + 4.8, 31.2);
    bridgeSpan(b, site, brP0, brP1, 4.0, yBr, {
      deckSurf: PAL.concrete,
      soffitSurf: C_S8_WALL,
      sideSurf: C_S8_WALL,
      railSurf: PAL.steelLight,
      columnsAt: [0.25, 0.75],
      colRadius: 0.28,
      colSurf: C_S8_WALL,
    });
    const brL = dist2(brP0, brP1);
    const brU: P2 = [(brP1[0] - brP0[0]) / brL, (brP1[1] - brP0[1]) / brL];
    const brMid: P2 = [(brP0[0] + brP1[0]) / 2, (brP0[1] + brP1[1]) / 2];
    barrelVaultBox(b, brMid, brU, brL / 2 + 0.4, 2.15, yBr + 2.45, 1.05, {
      roofSurf: C_TEAL_GREEN,
      gableSurf: PAL.glassGreen,
      soffitSurf: C_TEAL_GREEN,
      segs: 8,
      thick: 0.14,
      reach: 'mid',
    });
    // Darker green curved arch ribs spaced along the barrel-vault skybridge (03.jpg!)
    const ribYaw = Math.atan2(brU[1], brU[0]);
    for (let k = -3; k <= 3; k++) {
      const du = (k / 3.5) * (brL / 2);
      const rx = brMid[0] + brU[0] * du;
      const rz = brMid[1] + brU[1] * du;
      b.box([rx, yBr + 3.45, rz], [0.1, 0.16, 4.32], C_TEAL_RIB, { yaw: ribYaw, reach: 'near', collide: false });
    }

    // --- 5. S7-S8 Enclosed Connecting Bridges (levels 2-4) ---
    const g78 = site.ground(300.5, 41.0);
    for (let lvl = 0; lvl < 3; lvl++) {
      bridgeSpan(b, site, [295.5, 38.5], [304.5, 43.0], 4.2, g78 + 5.0 + lvl * 4.2, {
        deckSurf: PAL.concrete,
        soffitSurf: C_S8_WALL,
        sideSurf: C_S8_WALL,
        roofH: 3.6,
        roofSurf: lvl === 2 ? PAL.roofDeck : C_S8_WALL,
        enclosedGlass: PAL.glassDark,
      });
    }
  },
});
