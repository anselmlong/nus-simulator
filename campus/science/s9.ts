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
  bridgeSpan,
  groundRange,
  localRect,
  louvreBand,
  outwardEdge,
  PAL,
  vertFins,
  wallBox,
  wallText,
} from './kit.ts';

/**
 * S9 - Wet Science Building (w141906130, 16 levels / ~70 m tall), plus its adjacent
 * overhead linkways (w1086101786, w142075681, w141906100) and the Frontier-facing garden deck.
 *
 * Calibrated against .audit/realism/refs/s9/ (01, 02, 03.jpg, 2019-2020):
 * - 03.jpg & 01.jpg: clear teal-blue curtain glass (#1F5F70) with a floor-by-floor pale grid;
 *   two dramatic stacked rounded-corner white aluminium frames ("phone cases", ~1.5 m corner
 *   radius, ~1.15 m thick) wrapping the NE/East corner — lower frame ~4 floors, upper frame ~11
 *   floors, separated by a dark glass waist floor continuing left as the white-rimmed bridge arm
 *   toward MD1; inside each frame sits a dense mid grey-blue (#6F7F88) horizontal louvre screen
 *   (and on the corner wrap, a narrow glass strip left + wide louvre panel right); across the
 *   north teal curtain wall, 4-5 staggered protruding teal-glass boxes (~1 m proud) each underlined
 *   by a crisp ~8 m white horizontal ledge; pale grey louvred crown parapet (#9CA4A8) with subtle
 *   grey "Science" letters at top right; foreground grey timber-plank garden deck with black block
 *   benches, low curved dark wall, strap-leaf clumps, and small ornamental trees.
 * - 02.jpg (2019): west plant yard behind 4 m dark-grey horizontal slats on a yellow kerb, silver
 *   caged vertical ladder on the white concrete room, and red fire hydrant in front.
 */

const S9_ID = 'w141906130';
const LINK_SE_ID = 'w1086101786';
const LINK_W_ID = 'w142075681';
const LINK_SW_ID = 'w141906100';

const C_GLASS_TEAL = surf('glass', '#1F5F70');
const C_GLASS_DEEP = surf('glass', '#0F4258');
const C_SPANDREL_LINE = surf('metal', '#548292');
const C_FRAME_WHITE = surf('metal', '#E6E9EC');
const C_LOUVRE_MID = surf('louvre', '#6F7F88');
const C_CROWN_GREY = surf('louvre', '#9CA4A8');
const C_DECK_TIMBER = surf('paver', '#848078');
const C_BENCH_DARK = surf('concrete', '#25282C');
const C_GARDEN_WALL = surf('concrete', '#585C60');
const C_HYDRANT_RED = surf('paint', '#C83228');

/**
 * Rounded-corner white aluminium "phone-case" frame protruding from edge a -> c (01, 03.jpg!).
 * Uses stepped corner chamfers (~1.5 m radius) so the big rounded white outline reads unmistakably,
 * enclosing mid grey-blue (#6F7F88) horizontal louvres (optionally split with a narrow teal-glass
 * strip on the left side when `glassStripLeft` is true, as seen on the NE corner wrap in 03.jpg).
 */
function s9PhoneCaseFrame(
  b: Builder,
  a: P2,
  c: P2,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  depth = 1.5,
  glassStripLeft = false,
) {
  const frameT = 1.12;
  const r = 1.45;
  const uIn0 = u0 + frameT;
  const uIn1 = u1 - frameT;
  const yIn0 = y0 + frameT;
  const yIn1 = y1 - frameT;

  // Inner backing: optionally split into narrow teal-glass strip (left ~26%) + wide mid grey-blue louvre panel (right ~74%)
  const louvreU0 = glassStripLeft ? lerp(uIn0, uIn1, 0.28) : uIn0;
  if (glassStripLeft) {
    wallBox(b, a, c, uIn0 - 0.1, louvreU0, yIn0 - 0.1, yIn1 + 0.1, 0.02, 0.45, C_GLASS_TEAL, 'far', false);
    wallBox(b, a, c, louvreU0 - 0.08, louvreU0 + 0.08, yIn0, yIn1, 0.35, depth - 0.1, PAL.steelDark, 'mid', false);
  }
  // Dark recessed backing behind the mid grey-blue horizontal louvres
  wallBox(b, a, c, louvreU0, uIn1 + 0.1, yIn0 - 0.1, yIn1 + 0.1, 0.02, 0.38, C_GLASS_DEEP, 'far', false);

  // Mid grey-blue (#6F7F88) closely spaced horizontal louvre bars (01, 03.jpg: reads mid grey-blue, not black!)
  const slats = Math.max(6, Math.round((yIn1 - yIn0) / 0.88));
  for (let i = 0; i < slats; i++) {
    const sy = lerp(yIn0 + 0.15, yIn1 - 0.15, i / Math.max(1, slats - 1));
    wallBox(
      b,
      a,
      c,
      louvreU0 + 0.06,
      uIn1 - 0.06,
      sy - 0.16,
      sy + 0.16,
      0.38,
      depth - 0.16,
      C_LOUVRE_MID,
      i % 2 === 0 ? 'mid' : 'near',
      false,
    );
  }
  // Vertical mullions dividing the louvre panel into clean upright bays
  for (const f of [0.33, 0.67]) {
    const um = lerp(louvreU0, uIn1, f);
    wallBox(b, a, c, um - 0.07, um + 0.07, yIn0, yIn1, 0.38, depth - 0.1, PAL.steelDark, 'mid', false);
  }

  // Thick white rounded-corner perimeter frame (4 main straight bars + 4 curved corner bevel fillets!)
  // Bottom & top straight spans stopped back by radius `r` so corners round smoothly
  wallBox(b, a, c, u0 + r, u1 - r, y0, y0 + frameT, 0.01, depth, C_FRAME_WHITE, 'always', false);
  wallBox(b, a, c, u0 + r, u1 - r, y1 - frameT, y1, 0.01, depth, C_FRAME_WHITE, 'always', false);
  // Left & right vertical straight spans stopped back by radius `r`
  wallBox(b, a, c, u0, u0 + frameT, y0 + r, y1 - r, 0.01, depth, C_FRAME_WHITE, 'always', false);
  wallBox(b, a, c, u1 - frameT, u1, y0 + r, y1 - r, 0.01, depth, C_FRAME_WHITE, 'always', false);
  // 4 rounded corner arcs (3 overlapping stepped segments per corner -> crisp ~1.5 m curve at all distances!)
  const cornerArc = (cu: number, cy: number, su: number, sy: number) => {
    for (const ang of [Math.PI / 6, Math.PI / 4, Math.PI / 3]) {
      const du = Math.cos(ang);
      const dy = Math.sin(ang);
      const xA = cu + su * (r - frameT * 0.55) * du;
      const yA = cy + sy * (r - frameT * 0.55) * dy;
      const half = frameT * 0.56;
      wallBox(
        b,
        a,
        c,
        Math.min(xA - half, xA + half),
        Math.max(xA - half, xA + half),
        Math.min(yA - half, yA + half),
        Math.max(yA - half, yA + half),
        0.01,
        depth,
        C_FRAME_WHITE,
        'always',
        false,
      );
    }
  };
  cornerArc(u0 + r, y0 + r, -1, -1);
  cornerArc(u1 - r, y0 + r, 1, -1);
  cornerArc(u0 + r, y1 - r, -1, 1);
  cornerArc(u1 - r, y1 - r, 1, 1);
}

export default defineBuilding({
  id: 'science-s9',
  replaces: [S9_ID, LINK_SE_ID, LINK_W_ID, LINK_SW_ID],
  sources: [
    '.audit/realism/refs/s9/01.jpg: 2020 S9 east base, two stacked rounded-corner white frames with mid grey-blue horizontal louvres, recessed dark waist & bridge arm, sloping lawn with black bollards',
    '.audit/realism/refs/s9/02.jpg: 2019 west plant yard behind 4 m dark horizontal slats on yellow kerb, silver caged vertical ladder, red fire hydrant',
    '.audit/realism/refs/s9/03.jpg: 2020 full sunlit tower view — clear teal-blue curtain glass with pale floor grid, rounded phone-case frames, 4-5 sparse staggered white ledges capping slightly proud glass boxes, pale grey louvred crown with faint "Science" letters, timber garden deck with black block benches & ornamental trees',
    '.audit/realism/refs/frontier-canteen/04.jpg & 08.jpg: north curtain wall & west finned wing rising behind Frontier bridge',
    'OSM w141906130, w1086101786, w142075681, w141906100: footprints',
  ],
  guesses: [
    'south face of S9 repeats the teal-blue curtain-glass and pale floor-line rhythm',
    'exact interior layout and entrance canopy close-up',
    'neutral white/louvre treatment for overhead linkways w1086101786, w142075681, w141906100',
  ],
  clearTrees: [
    clean([
      [424, 42],
      [458, 42],
      [458, 86],
      [424, 86],
    ]),
  ],
  build(b: Builder, site: Site) {
    const poly = clean(site.def(S9_ID).poly);
    const g = groundRange(site, poly);
    const yBase = g.min - 2.2;
    const y0 = g.min + 0.1;
    const floors = 16;
    const floorH = 4.15; // 66.4 m + 3.6 m pale grey louvred crown = 70.0 m
    const yCrown0 = y0 + floors * floorH;
    const yCrown1 = yCrown0 + 3.6;

    // Clear teal-blue curtain glass (#1F5F70) with crisp pale floor-by-floor grid lines (03.jpg!)
    const curtainS9: FacadeRecipe = {
      kind: 'curtain',
      wall: C_FRAME_WHITE,
      glass: C_GLASS_TEAL,
      spandrel: C_SPANDREL_LINE,
      bay: 1.65,
      sill: 0.24,
      head: floorH - 0.16,
      reveal: 0.06,
      endPier: 0.2,
      mullion: { width: 0.06, depth: 0.09, surface: PAL.steelLight },
    };

    // --- 1. Main 16-Storey Teal-Blue Curtain-Glass Tower ---
    b.storeys(poly, { y0, floors, floorH, parapet: 0, base: yBase }, curtainS9);

    // Pale grey louvred parapet crown (#9CA4A8) across the top of the glass tower (03.jpg!)
    b.prism(offset(poly, 0.16), yCrown0, yCrown1, C_CROWN_GREY, {
      top: PAL.roofDeck,
      bottom: C_CROWN_GREY,
      reach: 'always',
    });
    b.roof(poly, yCrown1, 0.65, PAL.roofDeck, C_CROWN_GREY);
    // Screened rooftop mechanical plant
    b.prism(offset(poly, -4.5), yCrown1, yCrown1 + 3.6, PAL.louvreGrey, {
      top: PAL.roofDeck,
      reach: 'far',
      collide: false,
    });

    // --- 2. Edge-Specific Iconic S9 Architectural Features (01, 02, 03.jpg) ---
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const c = poly[(i + 1) % poly.length];
      const L = dist2(a, c);
      const n = edgeNormal(a, c);

      // East protruding facade (edge [7]: (433.6,70.7)->(425.8,93.0), L=23.6, n=(0.94,0.33), 01 & 03.jpg!)
      if (n[0] > 0.75 && L > 20) {
        // Lower stacked rounded white frame (floors 1..4)
        s9PhoneCaseFrame(b, a, c, 0.0, L - 2.4, y0 + 4.4, y0 + 20.0, 1.6, true);
        // Upper towering stacked rounded white frame (floors 6..16, recessed dark glass waist at floor 5!)
        s9PhoneCaseFrame(b, a, c, 0.0, L - 2.4, y0 + 24.4, yCrown1 - 0.15, 1.6, true);
      }

      // North-east lobe face (edge [6]: (414.3,64.0)->(433.6,70.7), L=20.4, n=(0.33,-0.94), 03.jpg!)
      if (n[1] < -0.75 && n[0] > 0.2 && L > 18 && L < 22) {
        // Flanking lower & upper rounded white frames turning the NE corner (u = L-11.5..L+1.4)
        s9PhoneCaseFrame(b, a, c, L - 11.4, L + 1.4, y0 + 4.4, y0 + 20.0, 1.5, false);
        s9PhoneCaseFrame(b, a, c, L - 11.4, L + 1.4, y0 + 24.4, yCrown1 - 0.15, 1.5, false);
      }

      // Main north teal curtain wall (edge [4]: (395.6,43.2)->(418.7,51.5), L=24.5, n=(0.34,-0.94), 03.jpg!)
      if (n[1] < -0.75 && L > 22) {
        // 5 sparse staggered white horizontal ledges (~7-9 m long), 3 of them underlining ~1.0 m proud teal-glass boxes (03.jpg!)
        const boxSpecs: [number, number, number, number, boolean][] = [
          [13.5, 22.0, 12, 15, true], // upper-left proud glass box + white underside ledge
          [6.5, 15.0, 8, 12, true], // mid-center proud glass box + white ledge
          [1.2, 9.5, 5, 9, true], // lower-right proud glass box + white ledge
          [14.5, 22.5, 4, 4, false], // lower-left standalone white ledge
          [2.0, 10.5, 13, 13, false], // upper-right standalone white ledge
        ];
        for (const [u0, u1, fBot, fTop, hasBox] of boxSpecs) {
          const yBot = y0 + fBot * floorH;
          const yTopBox = y0 + fTop * floorH;
          if (hasBox) {
            // Protruding teal-blue glass box standing ~1.05 m proud of the main curtain wall (03.jpg!)
            wallBox(b, a, c, u0, u1, yBot + 0.18, yTopBox, 0.02, 1.05, C_GLASS_TEAL, 'far', false);
            // Pale horizontal floor lines across the proud glass box
            for (let f = fBot + 1; f < fTop; f++) {
              const fy = y0 + f * floorH;
              wallBox(b, a, c, u0, u1, fy - 0.06, fy + 0.06, 1.03, 1.09, C_SPANDREL_LINE, 'mid', false);
            }
          }
          // Crisp white horizontal ledge underlining the glass box (03.jpg!)
          wallBox(b, a, c, u0 - 0.15, u1 + 0.15, yBot - 0.22, yBot + 0.22, 0.02, 1.25, C_FRAME_WHITE, 'far', false);
        }

        // Subtle grey "Science" letters on the pale grey louvred crown parapet at top-right (03.jpg!)
        wallText(b, a, c, 'Science', {
          fromLeft: 2.2,
          y: yCrown0 + 1.05,
          height: 1.35,
          out: 0.24,
          surface: PAL.steelDark,
          reach: 'far',
        });
        // Glazed ground-floor entrance box behind dark columns with flat white canopy
        wallBox(b, a, c, 6.0, 18.0, y0, y0 + 4.4, 0.02, 3.6, C_GLASS_DEEP, 'mid', true);
        wallBox(b, a, c, 4.5, 19.5, y0 + 4.4, y0 + 4.85, 0.02, 5.8, C_FRAME_WHITE, 'far', false);
      }

      // West facade (edge [11]: (366.3,92.2)->(380.2,52.2), L=42.3, n=(-0.94,-0.33))
      if (n[0] < -0.75 && L > 35) {
        vertFins(b, a, c, 1.5, L - 1.5, y0 + 4.5, yCrown0, {
          spacing: 1.6,
          width: 0.24,
          depth: 0.55,
          out: 0.02,
          surface: PAL.louvreDark,
          reach: 'far',
        });
      }
    }

    // --- 3. White-Rimmed Bridge Arm Continuing from the Recessed Waist Floor Toward MD1 (01, 03.jpg!) ---
    bridgeSpan(b, site, [426.0, 82.0], [452.0, 88.0], 5.6, y0 + 20.2, {
      deckSurf: PAL.concrete,
      soffitSurf: C_FRAME_WHITE,
      sideSurf: C_FRAME_WHITE,
      roofH: 4.1,
      roofSurf: PAL.roofDeck,
      enclosedGlass: C_GLASS_DEEP,
      columnsAt: [0.35, 0.78],
      colRadius: 0.36,
      colSurf: PAL.concrete,
    });

    // --- 4. West Plant Enclosure behind 4 m Dark Horizontal Slats, Caged Ladder & Red Hydrant (02.jpg!) ---
    const uW: P2 = [0.33, -0.94];
    const plantC: P2 = [370.5, 59.0];
    const gPl = site.ground(plantC[0], plantC[1]);
    const kerbRing = localRect(plantC, uW, -4.6, 4.6, -3.4, 3.4);
    b.prism(kerbRing, gPl - 1.0, gPl + 0.36, PAL.yellowKerb, { top: PAL.concrete, reach: 'mid' });
    b.prism(localRect(plantC, uW, -3.6, 3.6, -2.4, 2.4), gPl + 0.36, gPl + 4.85, PAL.whiteWall, { reach: 'mid' });
    for (let i = 0; i < kerbRing.length; i++) {
      const a = kerbRing[i];
      const c = kerbRing[(i + 1) % kerbRing.length];
      louvreBand(b, a, c, 0.1, dist2(a, c) - 0.1, gPl + 0.45, gPl + 4.05, {
        out: 0.05,
        depth: 0.12,
        surface: PAL.louvreDark,
        postStep: 2.5,
        postSurf: PAL.steelDark,
        reach: 'near',
      });
    }
    // Silver caged vertical maintenance ladder on the NW plant wall (02.jpg center!)
    const ladX = plantC[0] - 2.6;
    const ladZ = plantC[1] - 1.6;
    b.column(ladX - 0.22, ladZ, 0.03, gPl + 0.4, gPl + 6.4, PAL.steelLight, 'near');
    b.column(ladX + 0.22, ladZ, 0.03, gPl + 0.4, gPl + 6.4, PAL.steelLight, 'near');
    for (const cy of [gPl + 2.8, gPl + 3.8, gPl + 4.8, gPl + 5.8]) {
      b.box([ladX, cy, ladZ - 0.35], [0.75, 0.05, 0.72], PAL.steelLight, { reach: 'near', collide: false });
    }
    // Bright red fire hydrant standing on the verge in front of the yellow kerb (02.jpg!)
    const hydX = plantC[0] - 4.4;
    const hydZ = plantC[1] - 2.8;
    const gHyd = site.ground(hydX, hydZ);
    b.column(hydX, hydZ, 0.12, gHyd, gHyd + 0.72, C_HYDRANT_RED, 'near');
    b.box([hydX, gHyd + 0.48, hydZ], [0.36, 0.14, 0.16], C_HYDRANT_RED, { reach: 'near', collide: false });

    // --- 5. Foreground Garden Deck, Black Block Benches, Curved Wall & Ornamental Trees (01, 03.jpg!) ---
    const deckC: P2 = [434.5, 51.5];
    const deckU: P2 = [0.91, -0.41];
    const gDeck = site.ground(deckC[0], deckC[1]);
    const deckRing = localRect(deckC, deckU, -10.5, 10.5, -5.2, 5.2);
    b.prism(deckRing, gDeck - 0.8, gDeck + 0.16, C_GARDEN_WALL, { top: C_DECK_TIMBER, reach: 'mid' });
    // Black block garden benches seated on the timber-plank deck (03.jpg foreground!)
    const deckYaw = Math.atan2(deckU[1], deckU[0]);
    for (const [bx, bz] of [
      [430.5, 52.0],
      [436.2, 49.4],
      [441.5, 47.0],
      [434.0, 54.6],
    ] as const) {
      b.box([bx, gDeck + 0.16, bz], [2.1, 0.46, 0.62], C_BENCH_DARK, { yaw: deckYaw, reach: 'near', collide: true });
    }
    // Low curved dark-grey garden retaining wall along the lawn edge (03.jpg left foreground)
    const wallPts: P2[] = [
      [442.5, 55.0],
      [446.5, 59.0],
      [449.5, 64.5],
      [451.0, 70.5],
    ];
    for (let k = 0; k < wallPts.length - 1; k++) {
      const a = wallPts[k];
      const c = wallPts[k + 1];
      const gw = site.ground((a[0] + c[0]) / 2, (a[1] + c[1]) / 2);
      wallBox(b, a, c, 0, dist2(a, c), gw - 0.3, gw + 0.78, -0.15, 0.15, C_GARDEN_WALL, 'mid', true);
    }
    // Strap-leaf shrub clumps + small tiered ornamental trees across the lawn (01, 03.jpg!)
    b.planting(
      clean([
        [436, 55],
        [447, 56],
        [446, 62],
        [435, 60],
      ]),
      { size: 0.9, density: 1.5 },
    );
    for (const [tx, tz, rad] of [
      [434.0, 62.5, 2.3],
      [440.5, 65.0, 2.5],
      [445.5, 72.0, 2.4],
      [438.0, 74.5, 2.2],
    ] as const) {
      b.tree({ x: tx, z: tz, radius: rad, species: 'ornamental' });
    }
    // Short black lawn bollards along the east walkway edge (01.jpg)
    for (let k = 0; k < 6; k++) {
      const bx = lerp(430, 448, k / 5);
      const bz = lerp(60, 46, k / 5);
      const by = site.ground(bx, bz);
      b.column(bx, bz, 0.07, by - 0.1, by + 0.85, PAL.steelDark, 'near');
    }

    // --- 6. Elevated Overhead Linkways Spanning Roads & Footways (w1086101786, w142075681, w141906100) ---
    for (const [id, soffit] of [
      [LINK_SE_ID, PAL.whiteWall],
      [LINK_W_ID, PAL.yellowSoffit],
      [LINK_SW_ID, PAL.yellowSoffit],
    ] as [string, typeof PAL.whiteWall][]) {
      const lp = clean(site.def(id).poly);
      const gl = groundRange(site, lp);
      const yDeck = gl.max + 4.8;
      const yRoof = yDeck + 3.6;
      b.prism(lp, yDeck - 0.45, yDeck, PAL.whiteWall, {
        top: PAL.concrete,
        bottom: soffit,
        reach: 'always',
        collide: false,
      });
      b.glazing(lp, {
        y0: yDeck + 0.9,
        y1: yRoof - 0.3,
        bay: 2.2,
        closed: true,
        glass: PAL.glassDark,
        mullion: { width: 0.07, depth: 0.06, surface: PAL.steel },
        reach: 'mid',
      });
      b.prism(lp, yRoof - 0.3, yRoof + 0.2, PAL.whiteWall, {
        top: PAL.roofDeck,
        bottom: PAL.whiteWall,
        reach: 'always',
        collide: false,
      });
      for (let i = 0; i < lp.length; i += Math.max(1, Math.floor(lp.length / 4))) {
        const p = lp[i];
        b.column(p[0], p[1], 0.28, site.ground(p[0], p[1]) - 0.6, yDeck - 0.45, PAL.whiteWall, 'mid');
      }
    }

    // White retaining wall along the west road edge facing S8 (02.jpg left)
    const [rwA, rwB] = outwardEdge([356.0, 56.0], [362.0, 74.0], -0.94, 0.34);
    const gRw = site.ground(359, 65);
    wallBox(b, rwA, rwB, 0, dist2(rwA, rwB), gRw - 1.0, gRw + 1.4, 0.0, 0.35, PAL.whiteWall, 'mid', true);
  },
});
