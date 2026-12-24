import { clean, defineBuilding, dist2, edgeNormal, offset, type P2 } from '../../bake/builder.ts';
import { barrelRoof, circleRing, facing, groundRange, localRect, PAL, sunshadeBand, wallBox, wallText } from './kit.ts';

/**
 * AS3 (w142077984), AS4 (w142078389), and AS5 (w142080062) — FASS white-rendered academic blocks
 * with dark-slate accents, slatted sunshades, AS4's signature circular porte-cochere canopy, and
 * AS5's SW corner stair tower & curved blue-grey barrel roof.
 */

const AS3_ID = 'w142077984';
const AS4_ID = 'w142078389';
const AS5_ID = 'w142080062';

export default defineBuilding({
  id: 'fass-as3-as4-as5',
  replaces: [AS3_ID, AS4_ID, AS5_ID],
  sources: [
    'dossiers/fass/lt-fass-01.jpg: AS3 west Arts Link 3-storey open-corridor end wall, warm yellow entry soffits, `ARTS & SOCIAL SCIENCES AS3` signage, white roof railings, entry steps',
    'dossiers/fass/fass-03.jpg: AS3 white concrete slabs, dark-grey slatted horizontal sunshade screens, warm yellow soffit accents',
    'dossiers/fass/the-deck-as4-01.jpg: 2023 AS4 off-white rendered walls, punched rectangular windows with dark eyebrow hoods, full-height dark slate-grey vertical accent stripe, large circular white & glass waffle-grid porte-cochere canopy on 4 cylindrical columns over curved entry stairs; AS5 east wing with dark slate horizontal slab fascias, curved blue-grey barrel-vault roof, and bright blue exterior fire stair',
    'dossiers/fass/as5-01.jpg: AS5 SW projecting rectangular corner stair tower, horizontal concrete balcony aprons, stacked `ARTS & / SOCIAL / SCIENCES / AS5` signage, dark slatted sunshades, red L1 railings',
    'OSM w142077984 (AS3), w142078389 (AS4), w142080062 (AS5) footprints',
  ],
  guesses: [
    'AS3 retains its white concrete finish (post-2019 repaint state not shown in photos)',
    'AS4 north and south courtyard walls repeat the punched-window + eyebrow-hood rhythm shown on its east entrance',
    'AS5 north inner courtyard facade repeats the slatted-sunshade horizontal corridor rhythm',
  ],
  build(b, site) {
    // =========================================================================
    // AS3 (w142077984)
    // =========================================================================
    {
      const ring = clean(site.def(AS3_ID).poly);
      const g = groundRange(site, ring);
      const yBase = g.min - 1.8;

      // In lt-fass-01.jpg, AS3's west Arts Link wing (x < -572, g = 24..31 m) is 3 open-corridor storeys
      // above Arts Link (y = 24.4 -> 36.4 m, just above LT 13's 33.2 m crown and well below AS7's 47.4 m!),
      // while the uphill east wing (x > -572, g = 31..37 m) rises to 48.2 m (6 storeys from west base).
      const yWest0 = 24.4;
      const flH = 3.9;
      const yWestRoof = yWest0 + 3 * flH; // 36.1 m
      const yWestParapet = yWestRoof + 0.85;

      // Full base 3-storey lower body across the entire AS3 footprint (y = 24.4 .. 36.1 m)
      b.storeys(
        ring,
        { y0: yWest0, floors: 3, floorH: flH, parapet: 0.85, base: yBase },
        (a, c, len) => {
          // West Arts Link end wall e4 (-613.5,208.4) -> (-606.4,187.5): crisp white concrete with recessed corridor slots (lt-fass-01.jpg)
          if (facing(a, c, -1, 0, 0.75) && (a[0] + c[0]) / 2 < -605) {
            return {
              kind: 'blank',
              wall: PAL.whiteWall,
              glass: PAL.glassDark,
              bay: 4,
              sill: 1,
              head: 2.8,
              reveal: 0.3,
            };
          }
          return {
            kind: len > 12 ? 'ribbon' : 'punched',
            wall: PAL.whiteWall,
            glass: PAL.glassDark,
            spandrel: PAL.whiteWall,
            bay: 2.5,
            open: 0.55,
            sill: 1.0,
            head: 2.8,
            reveal: 0.38,
            ledge: { depth: 0.38, thick: 0.16, at: 0.0, surface: PAL.whiteWall },
            mullion: { width: 0.06, depth: 0.08, surface: PAL.metalDark },
          };
        },
      );
      b.roof(ring, yWestRoof, 0.85, PAL.roofDeck, PAL.whiteWall);
      b.railing(offset(ring, -0.35), yWestParapet, 1.05, PAL.whiteWall, null, true);

      // Uphill east wing upper 3 storeys (x > -572, rising 36.1 -> 47.8 m so AS3 is 6 storeys overall while keeping west wing at 3 storeys)
      const eastUpper = clean([
        [-524.3, 200.8],
        [-561.6, 218.4],
        [-565.8, 220.7],
        [-570.8, 223.8],
        [-572.8, 206.6],
        [-564.0, 203.2],
        [-530.7, 187.2],
      ]);
      const yEastRoof = yWestRoof + 3 * flH; // 47.8 m
      b.storeys(
        eastUpper,
        { y0: yWestRoof, floors: 3, floorH: flH, parapet: 0.9 },
        {
          kind: 'ribbon',
          wall: PAL.whiteWall,
          glass: PAL.glassDark,
          spandrel: PAL.whiteWall,
          bay: 2.5,
          sill: 1.0,
          head: 2.8,
          reveal: 0.38,
          ledge: { depth: 0.38, thick: 0.16, at: 0.0, surface: PAL.whiteWall },
          mullion: { width: 0.06, depth: 0.08, surface: PAL.metalDark },
        },
      );
      b.roof(eastUpper, yEastRoof, 0.9, PAL.roofDeck, PAL.whiteWall);
      b.railing(offset(eastUpper, -0.35), yEastRoof + 0.9, 1.0, PAL.whiteWall, null, true);

      // West Arts Link end wall details from lt-fass-01.jpg:
      // Horizontal projecting white slab ledges, recessed dark open-corridor slots on left, warm yellow soffit reveals, & signage!
      const wA: P2 = [-613.5, 208.4];
      const wB: P2 = [-606.4, 187.5];
      const Lw = dist2(wA, wB);
      for (let fl = 0; fl < 3; fl++) {
        const yFl = yWest0 + fl * flH;
        // Projecting white horizontal slab edge across full west wall
        wallBox(b, wA, wB, 0, Lw, yFl - 0.15, yFl + 0.25, 0.0, 0.65, PAL.whiteWall, 'far');
        // Recessed open-corridor slot on the north (left in lt-fass-01.jpg) half of the west wall
        wallBox(b, wA, wB, Lw - 9.2, Lw - 2.6, yFl + 1.05, yFl + 3.3, 0.01, 0.1, PAL.glassDark, 'mid');
        // Warm yellow painted soffit accent directly above the L1 & L2 corridor slots (lt-fass-01.jpg, fass-03.jpg)
        if (fl < 2) {
          wallBox(b, wA, wB, Lw - 9.2, Lw - 2.6, yFl + 3.1, yFl + 3.55, 0.02, 0.28, PAL.yellowAccent, 'mid');
        }
      }
      // Raised dark charcoal uppercase `ARTS & SOCIAL / SCIENCES AS3` signage on upper right of west fascia (lt-fass-01.jpg)
      wallText(b, wA, wB, 'ARTS & SOCIAL', {
        fromLeft: 10.6,
        y: yWest0 + 2 * flH + 2.35,
        height: 0.44,
        out: 0.12,
        surface: PAL.signDark,
        reach: 'far',
      });
      wallText(b, wA, wB, 'SCIENCES AS3', {
        fromLeft: 10.6,
        y: yWest0 + 2 * flH + 1.65,
        height: 0.44,
        out: 0.12,
        surface: PAL.signDark,
        reach: 'far',
      });
      // Concrete entry steps descending from AS3 west plaza toward Arts Link (lt-fass-01.jpg)
      b.stairs([-616.5, 200.5], [-612.2, 199.0], 5.5, 22.8, yWest0, PAL.concrete);

      // Slatted dark-grey horizontal sunshade screens along AS3's long courtyard sides (fass-03.jpg), NOT the west end wall
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const c = ring[(i + 1) % ring.length];
        const L = dist2(a, c);
        if (L < 24 || facing(a, c, -1, 0, 0.7)) continue;
        for (let fl = 0; fl < 3; fl++) {
          const yFl = yWest0 + fl * flH;
          sunshadeBand(b, a, c, 1.0, L - 1.0, yFl + 1.45, yFl + 2.75, {
            out: 0.55,
            depth: 0.15,
            slats: 4,
            surface: PAL.louvreDark,
            reach: 'near',
          });
        }
      }
    }

    // =========================================================================
    // AS4 (w142078389) — with signature circular white & glass waffle-grid porte-cochere canopy!
    // =========================================================================
    {
      const ring = clean(site.def(AS4_ID).poly);
      const g = groundRange(site, ring);
      const yBase = g.min - 1.8;
      // 6 storeys from west base (y0 = 34.4 -> 58.4 m; 5 storeys visible above east Deck road at 39.8 m!)
      const y0 = 34.4;
      const flH = 4.0;
      const yRoof = y0 + 6 * flH; // 58.4 m
      const yParapet = yRoof + 1.0;

      b.storeys(
        ring,
        { y0, floors: 6, floorH: flH, parapet: 1.0, base: yBase },
        {
          kind: 'punched',
          wall: PAL.whiteWall,
          glass: PAL.glassDark,
          bay: 3.4,
          open: 0.52,
          sill: 1.15,
          head: 2.55,
          reveal: 0.28,
          // Slim dark-grey projecting eyebrow hood above every punched window (the-deck-as4-01.jpg)
          ledge: { depth: 0.36, thick: 0.11, at: 2.62, surface: PAL.slateAccent },
          mullion: { width: 0.06, depth: 0.06, surface: PAL.metalDark },
        },
      );
      b.roof(ring, yRoof, 1.0, PAL.roofDeck, PAL.whiteWall);
      b.roofPlant(offset(ring, -2.5), yRoof, PAL.louvreGrey);

      // Full-height dark slate-grey vertical accent stripe on east entrance facade (the-deck-as4-01.jpg)
      // East facade edges facing the service lane: e6 (-465.3,197.9)->(-460.3,211.7) & e10 (-468.4,223.0)->(-471.3,229.3)
      const eEastA: P2 = [-465.3, 197.9];
      const eEastB: P2 = [-460.3, 211.7];
      wallBox(b, eEastA, eEastB, 1.8, 3.4, y0, yParapet, 0.02, 0.18, PAL.slateAccent, 'far');
      const eSEa: P2 = [-468.4, 223.0];
      const eSEb: P2 = [-471.3, 229.3];
      wallBox(b, eSEa, eSEb, 0.6, 2.2, y0, yParapet, 0.02, 0.18, PAL.slateAccent, 'far');

      // --- Signature LARGE CIRCULAR WHITE CONCRETE & TRANSLUCENT GLASS WAFFLE-GRID PORTE-COCHERE CANOPY (the-deck-as4-01.jpg) ---
      // Projects out from AS4's SE entrance facing the service road & The Deck at (-470.8, 223.8)
      const canC: P2 = [-470.8, 223.8];
      const gRoad = site.ground(canC[0], canC[1]); // ~39.8 m
      const yCanBot = gRoad + 6.2; // Tall ~6.2 m clear height matching the-deck-as4-01.jpg
      const yCanTop = yCanBot + 0.95;
      const canR = 4.6;
      const canOut = circleRing(canC[0], canC[1], canR, 24);
      const canIn = circleRing(canC[0], canC[1], canR - 0.68, 24);

      // Bold circular white concrete perimeter ring fascia beam
      b.prism(canOut, yCanBot, yCanTop, PAL.whiteWall, {
        holes: [canIn],
        top: PAL.whiteWall,
        bottom: PAL.whiteWall,
        reach: 'always',
        collide: false,
      });
      // Translucent pale-blue/clear skylight glass infill inside the circular ring
      b.prism(circleRing(canC[0], canC[1], canR - 0.55, 20), yCanTop - 0.24, yCanTop - 0.1, PAL.glassClear, {
        top: PAL.glassClear,
        bottom: PAL.glassClear,
        reach: 'mid',
        collide: false,
        occlude: false,
      });
      // Waffle-grid white concrete beams crisscrossing inside the circular skylight (the-deck-as4-01.jpg)
      const canU: P2 = [0.9, 0.436];
      for (const off of [-2.0, 0.0, 2.0]) {
        const halfLen = Math.sqrt(Math.max(1, (canR - 0.5) ** 2 - off * off));
        b.prism(localRect(canC, canU, -halfLen, halfLen, off - 0.16, off + 0.16), yCanBot + 0.1, yCanTop - 0.18, PAL.whiteWall, {
          reach: 'mid',
          collide: false,
          bottom: PAL.whiteWall,
          occlude: false,
        });
        b.prism(localRect(canC, canU, off - 0.16, off + 0.16, -halfLen, halfLen), yCanBot + 0.1, yCanTop - 0.18, PAL.whiteWall, {
          reach: 'mid',
          collide: false,
          bottom: PAL.whiteWall,
          occlude: false,
        });
      }
      // 4 tall smooth white cylindrical columns supporting the circular canopy (the-deck-as4-01.jpg)
      for (const deg of [18, 92, 165, 245]) {
        const a = (deg * Math.PI) / 180;
        const cx = canC[0] + Math.cos(a) * (canR - 0.45);
        const cz = canC[1] + Math.sin(a) * (canR - 0.45);
        b.column(cx, cz, 0.3, gRoad - 1.2, yCanBot + 0.1, PAL.piloWhite, 'always');
      }
      // Curved brick-paved & concrete entry stair podium + stainless tubular railing beneath the circular canopy
      const stairRing = circleRing(canC[0], canC[1], canR - 0.2, 20);
      b.prism(stairRing, gRoad - 1.2, gRoad + 0.45, PAL.paverBrick, { top: PAL.concrete, reach: 'mid', occlude: false });
      b.railing(
        [
          [canC[0] + 4.3, canC[1] + 0.8],
          [canC[0] + 3.2, canC[1] + 3.3],
          [canC[0] + 0.5, canC[1] + 4.4],
          [canC[0] - 2.6, canC[1] + 3.5],
        ],
        gRoad + 0.45,
        1.0,
        PAL.steelGalv,
        null,
        false,
      );
    }

    // =========================================================================
    // AS5 (w142080062) — SW corner stair tower, slatted sunshades, & east curved blue-grey barrel roof
    // =========================================================================
    {
      const ring = clean(site.def(AS5_ID).poly);
      const g = groundRange(site, ring);
      const yBase = g.min - 1.8;

      // Ground climbs from 27.4 m (SW corner stair tower) to 38.8 m (east end facing The Deck).
      // Base 5 storeys from SW ground (y0 = 28.0 -> 47.5 m), plus uphill east wing stepping to 51.4 m + curved roof!
      const ySW0 = 28.0;
      const flH = 3.9;
      const yRoofSW = ySW0 + 5 * flH; // 47.5 m
      const yParapetSW = yRoofSW + 0.9;

      b.storeys(
        ring,
        { y0: ySW0, floors: 5, floorH: flH, parapet: 0.9, base: yBase },
        (a, c, len) => {
          const mx = (a[0] + c[0]) / 2;
          // East wing facing The Deck (x > -508): white render with dark slate-grey horizontal slab fascia bands (the-deck-as4-01.jpg)
          if (mx > -508) {
            return {
              kind: 'ribbon',
              wall: PAL.whiteWall,
              glass: PAL.glassDark,
              spandrel: PAL.slateAccent,
              bay: 2.5,
              sill: 0.95,
              head: 2.85,
              reveal: 0.35,
              ledge: { depth: 0.35, thick: 0.24, at: 0.0, surface: PAL.slateAccent },
              mullion: { width: 0.06, depth: 0.08, surface: PAL.metalDark },
            };
          }
          // West & south 1970s wings (as5-01.jpg): crisp white painted concrete with recessed dark ribbon corridors
          return {
            kind: len > 10 ? 'ribbon' : 'punched',
            wall: PAL.whiteWall,
            glass: PAL.glassDark,
            spandrel: PAL.whiteWall,
            bay: 2.6,
            open: 0.55,
            sill: 1.0,
            head: 2.85,
            reveal: 0.45,
            ledge: { depth: 0.45, thick: 0.18, at: 0.0, surface: PAL.whiteWall },
            mullion: { width: 0.06, depth: 0.08, surface: PAL.metalDark },
          };
        },
      );
      b.roof(ring, yRoofSW, 0.9, PAL.roofDeck, PAL.whiteWall);
      b.railing(offset(ring, -0.35), yParapetSW, 1.0, PAL.steelGalv, null, true);

      // Uphill east wing upper storey + shallow curved blue-grey metal barrel-vault roof (the-deck-as4-01.jpg edges!)
      const eastWing = clean([
        [-503.4, 248.7],
        [-482.4, 239.2],
        [-476.1, 252.9],
        [-509.7, 269.6],
      ]);
      const yEastRoof = yRoofSW + flH; // 51.4 m (3.5 storeys above east ground 38 m!)
      b.storeys(
        eastWing,
        { y0: yRoofSW, floors: 1, floorH: flH, parapet: 0.6 },
        {
          kind: 'ribbon',
          wall: PAL.whiteWall,
          glass: PAL.glassDark,
          spandrel: PAL.slateAccent,
          bay: 2.5,
          sill: 0.95,
          head: 2.85,
          reveal: 0.35,
          ledge: { depth: 0.35, thick: 0.24, at: 0.0, surface: PAL.slateAccent },
          mullion: { width: 0.06, depth: 0.08, surface: PAL.metalDark },
        },
      );
      b.roof(eastWing, yEastRoof, 0.6, PAL.roofDeck, PAL.slateAccent);
      // Shallow curved blue-grey barrel-vault roof over AS5's east wing (the-deck-as4-01.jpg)
      const eCenter: P2 = [-492.5, 252.8];
      const eAxis: P2 = [0.905, -0.425]; // along e10/e12
      barrelRoof(b, eCenter, eAxis, -14.5, 14.5, 7.6, yEastRoof + 0.5, 2.2, PAL.roofBarrelBlue, PAL.whiteWall, 10, 'far');

      // Bright-blue exterior steel fire-escape stair on the SE corner of AS5 (the-deck-as4-01.jpg far right)
      const fireC: P2 = [-474.8, 253.8];
      const gFire = site.ground(fireC[0], fireC[1]);
      for (const [dx, dz] of [
        [-1.3, -1.3],
        [1.3, -1.3],
        [1.3, 1.3],
        [-1.3, 1.3],
      ] as const) {
        b.column(fireC[0] + dx, fireC[1] + dz, 0.09, gFire - 0.5, yEastRoof, PAL.blueStair, 'mid');
      }
      for (let y = gFire + 2.5; y < yEastRoof; y += 3.5) {
        b.box([fireC[0], y, fireC[1]], [2.7, 0.14, 2.7], PAL.blueStair, { reach: 'mid' });
        b.railing(
          [
            [fireC[0] - 1.3, fireC[1] - 1.3],
            [fireC[0] + 1.3, fireC[1] - 1.3],
            [fireC[0] + 1.3, fireC[1] + 1.3],
            [fireC[0] - 1.3, fireC[1] + 1.3],
          ],
          y + 0.14,
          1.0,
          PAL.blueStair,
          null,
          true,
        );
      }

      // --- SW projecting rectangular corner stair tower & stacked signage (as5-01.jpg) ---
      // Corner tower sits at e15 (-544.0, 298.3) -> (-540.7, 289.6) & e14 (-523.1, 306.0) -> (-544.0, 298.3)
      const twA: P2 = [-544.0, 298.3]; // SW outer corner
      const twB: P2 = [-540.7, 289.6]; // NW corner of tower (L = 9.3 m)
      const swS: P2 = [-523.1, 306.0]; // SE corner along e14 (L = 22.3 m)
      const LtwW = dist2(twA, twB);
      const LtwS = dist2(swS, twA);

      // Projecting horizontal white concrete balcony aprons wrapping the stair tower's dark windows on west face (as5-01.jpg)
      for (let fl = 0; fl < 5; fl++) {
        const yFl = ySW0 + fl * flH;
        // Solid white projecting concrete apron panel
        wallBox(b, twA, twB, 1.1, LtwW - 1.1, yFl, yFl + 1.45, 0.02, 0.52, PAL.whiteWall, 'far');
        // Deeply recessed dark horizontal stair window above each apron
        wallBox(b, twA, twB, 1.3, LtwW - 1.3, yFl + 1.45, yFl + 3.45, 0.01, 0.09, PAL.glassDark, 'far');
      }
      // Solid white stair-tower cheek wall on the SW-facing end of e14 (width 5.8 m from SW corner twA)
      wallBox(b, swS, twA, LtwS - 5.8, LtwS, yBase, yParapetSW + 1.8, 0.01, 0.24, PAL.whiteWall, 'always');
      // Stacked raised dark uppercase `ARTS & / SOCIAL / SCIENCES / AS5` signage high on that white face (as5-01.jpg)
      for (const [line, yOff] of [
        ['ARTS &', yParapetSW - 1.9],
        ['SOCIAL', yParapetSW - 2.65],
        ['SCIENCES', yParapetSW - 3.4],
        ['AS5', yParapetSW - 4.15],
      ] as const) {
        wallText(b, swS, twA, line, {
          fromLeft: 0.55,
          y: yOff,
          height: 0.45,
          out: 0.3,
          surface: PAL.signDark,
          reach: 'far',
        });
      }

      // Slatted dark-grey horizontal sunshade screens & Level 1 red tubular railings along west & south wings (as5-01.jpg)
      const wWingA: P2 = [-535.4, 291.5];
      const wWingB: P2 = [-523.3, 258.0];
      const LwWing = dist2(wWingA, wWingB);
      for (let fl = 1; fl < 5; fl++) {
        const yFl = ySW0 + fl * flH;
        sunshadeBand(b, wWingA, wWingB, 0.8, LwWing - 0.8, yFl + 1.45, yFl + 2.75, {
          out: 0.6,
          depth: 0.16,
          slats: 5,
          surface: PAL.louvreDark,
          reach: 'mid',
        });
        sunshadeBand(b, swS, twA, 1.2, LtwS - 6.6, yFl + 1.45, yFl + 2.75, {
          out: 0.6,
          depth: 0.16,
          slats: 5,
          surface: PAL.louvreDark,
          reach: 'mid',
        });
      }
      // Iconic red-painted tubular railings at Level 1 along the west wing (as5-01.jpg bottom-left)
      const wN = edgeNormal(wWingA, wWingB);
      b.railing(
        [
          [wWingA[0] + wN[0] * 0.45, wWingA[1] + wN[1] * 0.45],
          [wWingB[0] + wN[0] * 0.45, wWingB[1] + wN[1] * 0.45],
        ],
        ySW0 + 0.15,
        1.05,
        PAL.redRailing,
        null,
        false,
      );
    }
  },
});
