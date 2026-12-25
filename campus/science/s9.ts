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
 * utility/link blocks (w1086101786, w142075681, w141906100).
 *
 * Synthesizes:
 * - s9-01.jpg (2020): east end of S9 showing two dramatic stacked rounded-corner white aluminium
 *   frames enclosing dense dark-grey horizontal louvres (lower frame ~3-4 floors, dark recessed
 *   glazed waist, upper frame ~11-12 floors), blue-grey curtain glass behind, sloping green lawn
 *   with short black bollards, curved podium bridge linking east toward MD1.
 * - frontier-03.jpg (2022): north curtain wall with staggered white horizontal ledges & vertical
 *   dark-grey finned west wing towering behind Frontier's Science Drive 2 bridge.
 * - s8-s9-01.jpg (2019): west base dark-louvred mechanical enclosure sitting on a yellow kerb
 *   with white curved frame above.
 * - docs/sources/science.md: NUS Wet Science Building north curtain wall, white panel crown with
 *   "Science" in grey letters at top right, screened roof plant, glass entrance box with flat canopy.
 */

const S9_ID = 'w141906130';
const LINK_SE_ID = 'w1086101786';
const LINK_W_ID = 'w142075681';
const LINK_SW_ID = 'w141906100';

/** Build one rounded-corner white aluminium louvre-frame box protruding from edge a -> b. */
function s9RoundedFrame(
  b: Builder,
  a: P2,
  c: P2,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  depth = 1.45,
) {
  const frameT = 1.15;
  // Dark recessed backing behind the horizontal louvres
  wallBox(b, a, c, u0 + frameT * 0.7, u1 - frameT * 0.7, y0 + frameT * 0.7, y1 - frameT * 0.7, 0.01, 0.35, PAL.glassDark, 'far');
  // Dense dark-grey horizontal louvre blades inside the white frame (s9-01.jpg)
  const slats = Math.max(6, Math.round((y1 - y0 - 2 * frameT) / 0.85));
  const yStart = y0 + frameT;
  const yEnd = y1 - frameT;
  for (let i = 0; i < slats; i++) {
    const sy = lerp(yStart + 0.15, yEnd - 0.15, i / Math.max(1, slats - 1));
    wallBox(b, a, c, u0 + frameT * 0.8, u1 - frameT * 0.8, sy - 0.14, sy + 0.14, 0.35, depth - 0.18, PAL.louvreDark, i % 2 === 0 ? 'mid' : 'near');
  }
  // Vertical thin dark louvre mullions dividing the screen into 3 bays
  for (const f of [0.33, 0.67]) {
    const um = lerp(u0 + frameT, u1 - frameT, f);
    wallBox(b, a, c, um - 0.08, um + 0.08, yStart, yEnd, 0.35, depth - 0.12, PAL.steelDark, 'mid');
  }
  // Crisp thick white aluminium frame border (top, bottom, left, right)
  wallBox(b, a, c, u0, u1, y0, y0 + frameT, 0.01, depth, PAL.s9White, 'always');
  wallBox(b, a, c, u0, u1, y1 - frameT, y1, 0.01, depth, PAL.s9White, 'always');
  wallBox(b, a, c, u0, u0 + frameT, y0, y1, 0.01, depth, PAL.s9White, 'always');
  wallBox(b, a, c, u1 - frameT, u1, y0, y1, 0.01, depth, PAL.s9White, 'always');
}

export default defineBuilding({
  id: 'science-s9',
  replaces: [S9_ID, LINK_SE_ID, LINK_W_ID, LINK_SW_ID],
  sources: [
    '.audit/dossiers/science/s9-01.jpg: 2020 east end of S9 showing stacked rounded white frames enclosing dark-grey horizontal louvres, recessed dark waist, blue-grey glass, sloping lawn with short black bollards, podium bridge',
    '.audit/dossiers/science/frontier-03.jpg: 2022 north curtain wall with staggered white ledges and finned west tower wing behind Frontier',
    '.audit/dossiers/science/s8-s9-01.jpg: 2019 west base dark horizontal-louvre plant enclosure on yellow kerb',
    'docs/sources/science.md: S9 Wet Science Building B1 & 1-16 (~70 m), white panel crown with "Science" sign, screened roof plant, glass entrance box with flat white canopy, colour samples',
    'OSM w141906130, w1086101786, w142075681, w141906100: footprints',
  ],
  guesses: [
    'south face of S9 repeats the blue curtain-glass and white slab-edge rhythm',
    'exact height 70 m (16 storeys at 4.15 m + 3.6 m white crown)',
    'neutral white/louvre link treatment for unnamed adjacent utility blocks w1086101786, w142075681, w141906100',
  ],
  clearTrees: [
    // Keep the sloping lawn in front of S9 east end open like s9-01.jpg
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
    const y0 = g.min + 0.1; // ~17.4 m
    const floors = 16;
    const floorH = 4.15; // 66.4 m + 3.6 m crown = 70.0 m!
    const yCrown0 = y0 + floors * floorH; // ~83.8 m
    const yCrown1 = yCrown0 + 3.6; // ~87.4 m

    const curtainS9: FacadeRecipe = {
      kind: 'curtain',
      wall: PAL.s9White,
      glass: PAL.glassS9,
      spandrel: PAL.glassDark,
      bay: 1.85,
      sill: 0.18,
      head: floorH - 0.18,
      reveal: 0.08,
      endPier: 0.25,
      mullion: { width: 0.07, depth: 0.1, surface: PAL.steel },
    };

    // --- 1. Main 16-storey Blue Curtain-Glass Tower ---
    b.storeys(poly, { y0, floors, floorH, parapet: 0, base: yBase }, curtainS9);

    // Bold crisp white aluminium panel crown wrapping the top (3.6 m tall) + screened roof plant
    b.prism(offset(poly, 0.2), yCrown0, yCrown1, PAL.s9White, {
      top: PAL.roofDeck,
      bottom: PAL.s9White,
      reach: 'always',
    });
    b.roof(poly, yCrown1, 0.7, PAL.roofDeck, PAL.s9White);
    // Screened rooftop mechanical enclosure
    b.prism(offset(poly, -4.5), yCrown1, yCrown1 + 3.8, PAL.louvreDark, {
      top: PAL.roofDeck,
      reach: 'far',
      collide: false,
    });

    // --- 2. Edge-Specific Iconic S9 Architectural Features ---
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const c = poly[(i + 1) % poly.length];
      const L = dist2(a, c);
      const n = edgeNormal(a, c);

      // East protruding facade (edge [7]: (433.6,70.7)->(425.8,93.0), L=23.6, n=(0.94,0.33), s9-01.jpg!)
      if (n[0] > 0.75 && L > 20) {
        // Lower stacked rounded white frame (floors 1..4) wrapping flush to the NE corner
        s9RoundedFrame(b, a, c, 0.0, L - 2.5, y0 + 4.4, y0 + 19.6, 1.55);
        // Upper towering stacked rounded white frame (floors 6..16, recessed dark waist at floor 5!)
        s9RoundedFrame(b, a, c, 0.0, L - 2.5, y0 + 24.4, yCrown1 - 0.3, 1.55);
      }

      // North-east lobe face (edge [6]: (414.3,64.0)->(433.6,70.7), L=20.4, n=(0.33,-0.94), s9-01.jpg right side!)
      if (n[1] < -0.75 && n[0] > 0.2 && L > 18 && L < 22) {
        // Flanking lower & upper white frames turning seamlessly around the NE corner (s9-01.jpg!)
        s9RoundedFrame(b, a, c, L - 11.5, L + 1.5, y0 + 4.4, y0 + 19.6, 1.45);
        s9RoundedFrame(b, a, c, L - 11.5, L + 1.5, y0 + 24.4, yCrown1 - 0.3, 1.45);
      }

      // Main north face (edge [4]: (395.6,43.2)->(418.7,51.5), L=24.5, n=(0.34,-0.94), frontier-03.jpg & NUS photo)
      if (n[1] < -0.75 && L > 22) {
        // Staggered white horizontal slab ledges across the north curtain wall
        for (let f = 2; f < floors; f++) {
          const fy = y0 + f * floorH;
          const u0 = f % 2 === 0 ? 1.5 : 5.5;
          const u1 = f % 2 === 0 ? L - 5.5 : L - 1.5;
          wallBox(b, a, c, u0, u1, fy - 0.16, fy + 0.16, 0.02, 0.65, PAL.s9White, 'mid');
        }
        // Grey "Science" letters on the white panel crown at top-right (docs/sources/science.md)
        wallText(b, a, c, 'Science', {
          fromLeft: 2.5,
          y: yCrown0 + 1.0,
          height: 1.4,
          out: 0.3,
          surface: PAL.steel,
          reach: 'far',
        });
        // Ground-floor glass entrance box with flat overhanging white canopy (docs/sources/science.md)
        wallBox(b, a, c, 6.0, 18.0, y0, y0 + 4.4, 0.02, 3.8, PAL.glassDark, 'mid', true);
        wallBox(b, a, c, 4.5, 19.5, y0 + 4.4, y0 + 4.85, 0.02, 6.2, PAL.s9White, 'far', false);
      }

      // West facade (edge [11]: (366.3,92.2)->(380.2,52.2), L=42.3, n=(-0.94,-0.33), frontier-03.jpg & s8-s9-01.jpg)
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

    // --- 3. Podium Link Bridge Extending East-Southeast Toward MD1 (s9-01.jpg centre-left) ---
    bridgeSpan(b, site, [426.0, 82.0], [452.0, 88.0], 5.6, y0 + 8.5, {
      deckSurf: PAL.concrete,
      soffitSurf: PAL.s9White,
      sideSurf: PAL.s9White,
      roofH: 4.0,
      roofSurf: PAL.roofDeck,
      enclosedGlass: PAL.louvreDark,
      columnsAt: [0.35, 0.78],
      colRadius: 0.35,
      colSurf: PAL.concrete,
    });

    // --- 4. West Base Dark-Louvred Mechanical Plant Enclosure on Yellow Kerb (s8-s9-01.jpg) ---
    const uW: P2 = [0.33, -0.94];
    const plantC: P2 = [370.5, 59.0];
    const gPl = site.ground(plantC[0], plantC[1]);
    const kerbRing = localRect(plantC, uW, -4.6, 4.6, -3.4, 3.4);
    b.prism(kerbRing, gPl - 1.0, gPl + 0.35, PAL.yellowKerb, { top: PAL.concrete, reach: 'mid' });
    // White concrete inner plant room
    b.prism(localRect(plantC, uW, -3.6, 3.6, -2.4, 2.4), gPl + 0.35, gPl + 4.8, PAL.whiteWall, { reach: 'mid' });
    // Wrap-around dark horizontal louvre fence screen (s8-s9-01.jpg)
    for (let i = 0; i < kerbRing.length; i++) {
      const a = kerbRing[i];
      const c = kerbRing[(i + 1) % kerbRing.length];
      louvreBand(b, a, c, 0.1, dist2(a, c) - 0.1, gPl + 0.45, gPl + 3.6, {
        slats: 8,
        out: 0.05,
        depth: 0.12,
        surface: PAL.louvreDark,
        postStep: 2.5,
        postSurf: PAL.steelDark,
        reach: 'near',
      });
    }

    // --- 5. Sloping East Lawn Short Black Bollards (s9-01.jpg foreground) ---
    for (let k = 0; k < 6; k++) {
      const bx = lerp(430, 448, k / 5);
      const bz = lerp(60, 46, k / 5);
      const by = site.ground(bx, bz);
      b.column(bx, bz, 0.07, by - 0.1, by + 0.85, PAL.steelDark, 'near');
    }

    // --- 6. Elevated Overhead Linkways Spanning Roads & Footways (w1086101786, w142075681, w141906100) ---
    // These three OSM polygons span directly over Science Drive 2, Science Drive 4, and pedestrian footways
    // (w142075681 carries the warm yellow-soffit overhead bridge seen in s4a-01.jpg). Raise them clear on
    // slender perimeter columns (~4.8 m clear headroom) so every roadway and walk stays completely open below.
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
      // Corner support piers only, keeping the road lanes clear underneath
      for (let i = 0; i < lp.length; i += Math.max(1, Math.floor(lp.length / 4))) {
        const p = lp[i];
        b.column(p[0], p[1], 0.28, site.ground(p[0], p[1]) - 0.6, yDeck - 0.45, PAL.whiteWall, 'mid');
      }
    }

    // Add quiet white retaining wall along the west road edge facing S8 (s8-s9-01.jpg)
    const [rwA, rwB] = outwardEdge([356.0, 56.0], [362.0, 74.0], -0.94, 0.34);
    const gRw = site.ground(359, 65);
    wallBox(b, rwA, rwB, 0, dist2(rwA, rwB), gRw - 1.0, gRw + 1.4, 0.0, 0.35, PAL.whiteWall, 'mid', true);
  },
});
