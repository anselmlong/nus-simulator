import { clean, defineBuilding, dist2, offset, resample, type P2 } from '../../bake/builder.ts';
import { barrelRoof, facing, groundRange, PAL, sunshadeBand, wallBox, wallText } from './kit.ts';

/**
 * AS1 (w142077688) & AS2 (w142077129) — 1970s FASS academic slabs repainted dark charcoal-grey
 * with crisp white stair/service core accents (2019–2023 state).
 *
 * Key visual features from as1-as2-kv-02.jpg, as8-kv-02.jpg, central/ventus-01.jpg, fass-02.jpg:
 * - AS2: Long bent 130 m slab in dark charcoal-grey with continuous horizontal ribbed metal
 *   sunshade louvres along open corridors, continuous pale metal rain canopy over L1 walkway,
 *   open ground-level carpark/piloti undercroft along the north Arts Link carpark, white tubular
 *   roof safety railing, shallow curved silver-grey barrel-vault roof pavilion rising over the
 *   central rear bay, AND a crisp white west end block on Kent Ridge Drive with dark charcoal
 *   spandrel bands and `AS2` signage (ventus-01.jpg).
 * - AS1: Long bent slab repainted dark charcoal-grey with continuous horizontal sunshade bands,
 *   interrupted by crisp vertical white concrete stair/service core bays (as8-kv-02.jpg), red-brown
 *   brick lower courtyard band (fass-02.jpg), and white perimeter roof guardrails.
 */

const AS1_ID = 'w142077688';
const AS2_ID = 'w142077129';

export default defineBuilding({
  id: 'fass-as1-as2',
  replaces: [AS1_ID, AS2_ID],
  sources: [
    'dossiers/fass/as1-as2-kv-02.jpg: 2019 AS2 dark charcoal-grey north facade, continuous ribbed horizontal metal sunshades, pale L1 rain canopy, ground carpark undercroft, white roof guardrail, shallow curved silver-grey barrel roof pavilion',
    'dossiers/central/ventus-01.jpg: 2023 AS2 west Kent Ridge Drive white concrete end tower with dark charcoal spandrel bands and `AS2` sign',
    'dossiers/fass/as8-kv-02.jpg: 2019 AS1 north facade repainted dark charcoal-grey with crisp white vertical stair core bays',
    'dossiers/fass/fass-02.jpg: 2006 FASS courtyard typology (slatted horizontal sunshade screens, red-brown brick lower ground wall)',
    'OSM w142077688 (AS1) and w142077129 (AS2) footprints',
  ],
  guesses: [
    'AS1 and AS2 south courtyard elevations repeat the dark charcoal-grey repainted horizontal sunshade rhythm with lower brick base',
    'exact dimensions of the central curved-roof pavilion atop AS2',
  ],
  build(b, site) {
    // =========================================================================
    // AS2 (w142077129)
    // =========================================================================
    {
      const ring = clean(site.def(AS2_ID).poly);
      const g = groundRange(site, ring);
      const yBase = g.min - 1.8;
      // North carpark sits at 19.3..25.8 m; east wing climbs to 32.1 m.
      // 5 storeys above the west/north carpark (y0 = 19.8, 5 * 3.85 = 19.25 -> yRoof = 39.05 m),
      // plus an upper step to 44.5 m on the uphill east half (x > -545) so it sits proud of the 32 m east slope.
      const yL1 = 19.8;
      const floorH = 3.85;
      const yRoofW = yL1 + 5 * floorH; // 39.05 m
      const yParapetW = yRoofW + 0.9;

      // Main AS2 charcoal body across full surveyed footprint (y0 = 19.8 .. 39.05)
      b.storeys(
        ring,
        { y0: yL1, floors: 5, floorH, parapet: 0.9, base: yBase },
        (a, c, len) => {
          const mx = (a[0] + c[0]) / 2;
          // West Kent Ridge Drive end tower (x < -618): crisp white concrete with dark charcoal spandrel bands (ventus-01.jpg)
          if (mx < -618) {
            return {
              kind: 'ribbon',
              wall: PAL.whiteWall,
              glass: PAL.glassDark,
              spandrel: PAL.charcoalWall,
              bay: 2.2,
              sill: 1.0,
              head: 2.7,
              reveal: 0.3,
              ledge: { depth: 0.28, thick: 0.22, at: 0.0, surface: PAL.whiteWall },
              mullion: { width: 0.06, depth: 0.08, surface: PAL.metalDark },
            };
          }
          // Long north/south facades: dark charcoal repainted slabs with ribbon openings (as1-as2-kv-02.jpg)
          return {
            kind: len > 10 ? 'ribbon' : 'punched',
            wall: PAL.charcoalWall,
            glass: PAL.glassDark,
            spandrel: PAL.charcoalWall,
            bay: 2.4,
            open: 0.55,
            sill: 1.05,
            head: 2.85,
            reveal: 0.45,
            ledge: { depth: 0.35, thick: 0.16, at: 0.0, surface: PAL.charcoalWall },
            mullion: { width: 0.06, depth: 0.08, surface: PAL.metalDark },
          };
        },
      );
      b.roof(ring, yRoofW, 0.9, PAL.roofDeck, PAL.charcoalWall);
      // White tubular roof safety railing wrapping AS2's parapet (as1-as2-kv-02.jpg)
      b.railing(offset(ring, -0.35), yParapetW, 1.05, PAL.whiteWall, null, true);

      // Continuous horizontal ribbed metal sunshade louvres & pale L1 rain canopy along long north & south facades
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const c = ring[(i + 1) % ring.length];
        const L = dist2(a, c);
        if (L < 16) continue;
        const isNorth = facing(a, c, 0, -1, 0.45);
        const isSouth = facing(a, c, 0, 1, 0.45);
        if (!isNorth && !isSouth) continue;

        // Ribbed screens hung from the slab above each floor, ceiling-height rods between them (as1-as2-kv-02.jpg)
        for (let fl = 1; fl < 5; fl++) {
          const yFl = yL1 + fl * floorH;
          wallBox(b, a, c, 0.6, L - 0.6, yFl + floorH - 1.35, yFl + floorH - 0.12, 0.6, 0.78, PAL.as2Screen, 'mid');
          wallBox(b, a, c, 0.6, L - 0.6, yFl + 1.75, yFl + 1.8, 0.3, 0.36, PAL.steelGalv, 'near');
        }
        for (let u = 3; u < L; u += 4.8) wallBox(b, a, c, u, u + 0.06, yL1 + floorH, yRoofW, 0.78, 0.84, PAL.metalDark, 'near');
        // Continuous pale white-grey metal rain canopy over L1 walkway & dark carpark piers on north facade
        if (isNorth) {
          const gMid = site.ground((a[0] + c[0]) / 2, (a[1] + c[1]) / 2);
          const yCanopy = Math.max(gMid + 3.2, yL1 + floorH - 0.3);
          wallBox(b, a, c, 0.5, L - 0.5, yCanopy, yCanopy + 0.22, 0.0, 1.85, PAL.offWhite, 'mid');
          // Exposed vertical stainless rainwater risers (distinctive silver pipes in as1-as2-kv-02.jpg)
          for (let u = 8; u < L - 6; u += 14) {
            wallBox(b, a, c, u, u + 0.18, yCanopy, yParapetW, 0.55, 0.72, PAL.steelGalv, 'near');
          }
          // Crisp white vertical stair/core panel bay interrupting the charcoal facade (as1-as2-kv-02.jpg left)
          if (L > 40) {
            wallBox(b, a, c, L * 0.78, L * 0.78 + 3.8, yL1 + floorH, yParapetW, 0.02, 0.3, PAL.whiteWall, 'far');
          }
        }
      }

      // West Kent Ridge Drive end tower white concrete face & `AS2` signage (central/ventus-01.jpg)
      const wEndA: P2 = [-628.5, 146.0];
      const wEndB: P2 = [-626.3, 139.8];
      const wEndC: P2 = [-621.5, 141.7];
      const wEndD: P2 = [-619.6, 136.0];
      wallBox(b, wEndA, wEndB, 0, dist2(wEndA, wEndB), yBase, yParapetW + 0.8, 0.0, 0.25, PAL.whiteWall, 'far');
      wallBox(b, wEndC, wEndD, 0, dist2(wEndC, wEndD), yBase, yParapetW + 0.8, 0.0, 0.25, PAL.whiteWall, 'far');
      // Dark horizontal spandrel accents on the west white tower (ventus-01.jpg)
      for (let fl = 1; fl < 5; fl++) {
        const ys = yL1 + fl * floorH;
        wallBox(b, wEndA, wEndB, 0, dist2(wEndA, wEndB), ys, ys + 0.55, 0.2, 0.34, PAL.charcoalWall, 'mid');
        wallBox(b, wEndC, wEndD, 0, dist2(wEndC, wEndD), ys, ys + 0.55, 0.2, 0.34, PAL.charcoalWall, 'mid');
      }
      wallText(b, wEndA, wEndB, 'AS2', {
        fromLeft: 1.5,
        y: yParapetW - 1.2,
        height: 0.75,
        out: 0.32,
        surface: PAL.signDark,
        reach: 'far',
      });

      // Shallow curved silver-grey barrel-vault roof pavilion rising over the central rear bay of AS2 (as1-as2-kv-02.jpg)
      const pavCenter: P2 = [-562.0, 155.0];
      const pavU: P2 = [0.94, -0.34]; // along the AS2 wing axis
      // Base drum wall of the central rooftop pavilion
      const pavBase = clean([
        [-574.0, 154.0],
        [-552.0, 146.5],
        [-548.5, 156.5],
        [-570.5, 164.0],
      ]);
      b.prism(pavBase, yRoofW - 0.1, yRoofW + 3.2, PAL.charcoalWall, { top: PAL.roofDeck, reach: 'far' });
      barrelRoof(b, pavCenter, pavU, -11.5, 11.5, 6.2, yRoofW + 3.15, 2.35, PAL.roofBarrel, PAL.whiteWall, 10, 'far');
    }

    // =========================================================================
    // AS1 (w142077688)
    // =========================================================================
    {
      const ring = clean(site.def(AS1_ID).poly);
      const g = groundRange(site, ring);
      const yBase = g.min - 1.8;
      // Ground climbs from 28.5 m (west) to 40.7 m (NE/east wing).
      // 4 storeys above the mid-hillside level (y0 = 33.0 -> 49.0 m, plus full base down to 26.7 m),
      // matching as8-kv-02.jpg where AS1 sits 4 crisp storeys above the green lawn slope.
      const yL1 = 33.2;
      const floorH = 3.9;
      const yRoof = yL1 + 4 * floorH; // 48.8 m
      const yParapet = yRoof + 0.9;

      b.storeys(
        ring,
        { y0: yL1, floors: 4, floorH, parapet: 0.9, base: yBase },
        (_a, _c, len) => ({
          kind: len > 12 ? 'ribbon' : 'punched',
          wall: PAL.charcoalWall,
          glass: PAL.glassDark,
          spandrel: PAL.charcoalWall,
          bay: 2.5,
          open: 0.55,
          sill: 1.0,
          head: 2.8,
          reveal: 0.42,
          ledge: { depth: 0.35, thick: 0.16, at: 0.0, surface: PAL.charcoalWall },
          mullion: { width: 0.06, depth: 0.08, surface: PAL.metalDark },
        }),
      );
      b.roof(ring, yRoof, 0.9, PAL.roofDeck, PAL.charcoalWall);
      b.railing(offset(ring, -0.35), yParapet, 1.0, PAL.whiteWall, null, true);

      // Horizontal sunshades, crisp vertical white stair/service core bays (as8-kv-02.jpg), & lower brick courtyard wall (fass-02.jpg)
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const c = ring[(i + 1) % ring.length];
        const L = dist2(a, c);
        if (L < 16) continue;

        // Horizontal slatted sunshade bands on Levels 2–4
        for (let fl = 1; fl < 4; fl++) {
          const yFl = yL1 + fl * floorH;
          sunshadeBand(b, a, c, 1.0, L - 1.0, yFl + 1.4, yFl + 2.65, {
            out: 0.5,
            depth: 0.15,
            slats: 4,
            surface: PAL.louvreGrey,
            bracketSurface: PAL.metalDark,
            reach: 'near',
          });
        }
        // Crisp vertical white concrete stair/service core bays interrupting the dark charcoal facade (as8-kv-02.jpg)
        for (const frac of L > 50 ? [0.22, 0.55, 0.82] : [0.35, 0.75]) {
          const u0 = L * frac - 2.2;
          const u1 = L * frac + 2.2;
          wallBox(b, a, c, u0, u1, yL1, yParapet + 0.1, 0.02, 0.32, PAL.whiteWall, 'far');
          // Dark vertical ribbon slots inside the white core bay
          for (let fl = 0; fl < 4; fl++) {
            const yFl = yL1 + fl * floorH;
            wallBox(b, a, c, u0 + 0.6, u1 - 0.6, yFl + 1.1, yFl + 2.7, 0.25, 0.36, PAL.glassDark, 'mid');
          }
        }
        // Red-brown face-brick lower courtyard plinth band on south/east courtyard edges (fass-02.jpg)
        if (facing(a, c, 0, 1, 0.35) || facing(a, c, 1, 0, 0.5)) {
          wallBox(b, a, c, 0, L, yBase, yL1 + floorH - 0.2, 0.01, 0.14, PAL.brickDark, 'mid');
        }
      }

      // Grounded pilotis along low west end where terrain drops to 28.5 m
      for (const p of resample(
        [
          [-515.4, 153.5],
          [-504.7, 168.9],
        ],
        6.5,
        false,
      )) {
        b.column(p[0], p[1], 0.32, yBase, yL1, PAL.concrete, 'mid');
      }
    }
  },
});
