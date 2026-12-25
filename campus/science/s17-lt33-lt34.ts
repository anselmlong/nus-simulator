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
import { groundRange, localRect, PAL, wallBox } from './kit.ts';

/**
 * S17 (w142074912) with LT34 (w142074910), LT33 (w142074913), and the front bus-stop /
 * walkway shelter (w1151101074) on the north side of Lower Kent Ridge Road.
 *
 * Synthesizes:
 * - s17-01.jpg & s17-02.jpg (2006) and s17-03.jpg (2022): 8-storey white-grey rendered slab.
 *   South face west half: 4 upper levels of blue ribbon windows under projecting ledges with
 *   thin steel frame rods in front, open railed gallery below, punched square blue windows at L1-L2.
 *   South face east half: punched square blue windows (~1.4 m wide at ~3.5 m spacing) in 5 rows
 *   with round portholes in the top parapet storey. Full-height bright blue glass atrium bay
 *   filling the corner between S17 and LT34. LT34 & LT33 step down eastwards in blank boxes with
 *   twin horizontal taupe grooves near each parapet.
 * - s17-05.jpg (2022): narrow west end with full-height blue glass corner stair bay, narrow
 *   horizontal blue vent strips, and small round portholes.
 * - Note: 2006 "COMPUTING SOC1 / LECTURE THEATRES 33 & 34" sign is obsolete and omitted.
 */

const S17_ID = 'w142074912';
const LT34_ID = 'w142074910';
const LT33_ID = 'w142074913';
const SHELTER_ID = 'w1151101074';

export default defineBuilding({
  id: 'science-s17-lt33-lt34',
  replaces: [S17_ID, LT34_ID, LT33_ID, SHELTER_ID],
  sources: [
    '.audit/dossiers/science/s17-01.jpg: 2006 SE view of S17 slab, west ribbon ledges, east punched square windows, porthole parapet, blue corner glass bay, stepped LT34/LT33 boxes',
    '.audit/dossiers/science/s17-02.jpg: 2006 close-up of punched blue windows, blue corner glass bay, twin taupe grooves on LT boxes',
    '.audit/dossiers/science/s17-03.jpg: 2022 street view of S17 south facade, open gallery railing, dark bus-stop canopy, bright blue corner glass bay',
    '.audit/dossiers/science/s17-05.jpg: 2022 west end blue glass stair bay, horizontal blue louvre slots, circular porthole vents',
    'docs/sources/science.md: S17 1-8 (32.4 m), LT34 on L4, LT33 on L2, colour samples',
    'OSM w142074912, w142074910, w142074913, w1151101074: footprints',
  ],
  guesses: [
    'north rear face of S17 repeats the punched square blue window facade',
    'rooftop mechanical penthouse on S17 (2006 satellite dish omitted as unconfirmed in 2022)',
    'exact LT34/LT33 step heights scaled from s17-01.jpg and s17-02.jpg',
  ],
  build(b: Builder, site: Site) {
    const s17Poly = clean(site.def(S17_ID).poly);
    const lt34Poly = clean(site.def(LT34_ID).poly);
    const lt33Poly = clean(site.def(LT33_ID).poly);
    const gS17 = groundRange(site, s17Poly);
    const yBase = gS17.min - 2.0;
    const y0 = gS17.min + 0.1; // ~8.4 m
    const floors = 8;
    const floorH = 3.95; // 31.6 m + 1.4 m parapet = 33.0 m
    const parapet = 1.4;
    const yTop = y0 + floors * floorH; // ~40.0 m

    // --- 1. S17 8-storey Main Slab ---
    const punchedBlue: FacadeRecipe = {
      kind: 'punched',
      wall: PAL.renderGrey,
      glass: PAL.glassBlue,
      bay: 3.6,
      open: 0.42,
      sill: 1.2,
      head: 2.65,
      reveal: 0.22,
      endPier: 1.4,
      mullion: { width: 0.06, depth: 0, surface: PAL.steel },
    };
    const blankWall: FacadeRecipe = {
      kind: 'blank',
      wall: PAL.renderGrey,
      glass: PAL.glassBlue,
      bay: 3.6,
      sill: 1.2,
      head: 2.6,
      reveal: 0.2,
    };

    // Build main 8-storey shell; south face gets custom split west-ribbon / east-punched overlays
    b.storeys(
      s17Poly,
      { y0, floors, floorH, parapet, base: yBase },
      (a, c, len) => {
        const n = edgeNormal(a, c);
        // Main south/SSE frontage (L≈58.7, n≈(0.42,0.91)): build solid base shell & layer exact split windows
        if (len > 45 && n[1] > 0.7) return blankWall;
        // West end edges: blank render with custom corner glass & horizontal strips
        if (n[0] < -0.7) return blankWall;
        return punchedBlue;
      },
    );

    // Custom south frontage of S17 (edge [2]: (492.9,-128.2) -> (439.6,-103.6), L=58.7, n=(0.42,0.91))
    // u = 0 is east end (meeting LT34), u = 58.7 is west end (meeting S15-S17 bridge!)
    for (let i = 0; i < s17Poly.length; i++) {
      const a = s17Poly[i];
      const c = s17Poly[(i + 1) % s17Poly.length];
      const L = dist2(a, c);
      const n = edgeNormal(a, c);

      if (L > 45 && n[1] > 0.7) {
        // Ground & Level 2 (f=0, 1): punched square blue-teal windows across the whole south face (s17-03.jpg)
        for (let f = 0; f < 2; f++) {
          const wy0 = y0 + f * floorH + 1.2;
          const wy1 = wy0 + 1.5;
          for (let u = 8.0; u < L - 3.5; u += 3.8) {
            wallBox(b, a, c, u, u + 1.55, wy0, wy1, 0.01, 0.14, PAL.glassBlue, 'mid');
            wallBox(b, a, c, u - 0.05, u + 1.6, wy0 - 0.08, wy0, 0.01, 0.22, PAL.concrete, 'near');
          }
        }
        // Level 3 (f=2): open recessed dark gallery corridor with crisp white horizontal rails & piers (s17-03.jpg)
        const yGal = y0 + 2 * floorH;
        wallBox(b, a, c, 12.0, L - 2.0, yGal + 1.0, yGal + floorH - 0.35, 0.01, 0.1, PAL.glassDark, 'far');
        wallBox(b, a, c, 12.0, L - 2.0, yGal + 0.05, yGal + 0.3, 0.01, 0.35, PAL.renderGrey, 'mid');
        wallBox(b, a, c, 12.0, L - 2.0, yGal + 0.92, yGal + 1.04, 0.2, 0.3, PAL.steelLight, 'mid');
        wallBox(b, a, c, 12.0, L - 2.0, yGal + 0.55, yGal + 0.64, 0.2, 0.28, PAL.steelLight, 'near');
        wallBox(b, a, c, 12.0, L - 2.0, yGal + floorH - 0.35, yGal + floorH, 0.01, 0.35, PAL.renderGrey, 'mid');
        for (let u = 13.0; u <= L - 2.5; u += 4.8) {
          wallBox(b, a, c, u - 0.16, u + 0.16, yGal + 0.05, yGal + floorH - 0.35, 0.08, 0.32, PAL.renderGrey, 'mid');
        }

        // Levels 4..7 (f=3..6):
        // - East half (u = 6..30): punched square blue windows (s17-01.jpg, s17-02.jpg)
        for (let f = 3; f <= 6; f++) {
          const wy0 = y0 + f * floorH + 1.25;
          const wy1 = wy0 + 1.55;
          for (let u = 7.5; u <= 28.5; u += 3.6) {
            wallBox(b, a, c, u, u + 1.55, wy0, wy1, 0.01, 0.14, PAL.glassBlue, 'far');
            wallBox(b, a, c, u - 0.05, u + 1.6, wy1, wy1 + 0.12, 0.01, 0.22, PAL.steel, 'near');
          }
          // - West half (u = 31.5..55.5): long blue ribbon windows under projecting ledges + steel rods!
          const ry0 = y0 + f * floorH + 1.2;
          const ry1 = ry0 + 1.55;
          wallBox(b, a, c, 31.5, L - 2.6, ry0, ry1, 0.01, 0.14, PAL.glassBlue, 'far');
          wallBox(b, a, c, 31.2, L - 2.3, ry1, ry1 + 0.16, 0.01, 0.72, PAL.renderGrey, 'mid');
        }
        // Thin vertical steel sunshade framing posts across the west-half ribbon zone (s17-01.jpg)
        for (let u = 32.0; u <= L - 2.5; u += 3.8) {
          wallBox(b, a, c, u - 0.04, u + 0.04, y0 + 2.8 * floorH, y0 + 7.1 * floorH, 0.62, 0.72, PAL.steelLight, 'near');
        }
        // Level 8 / top parapet storey (f=7): round porthole accents along west half + small punched windows east (s17-01.jpg)
        const yP8 = y0 + 7 * floorH + 1.3;
        for (let u = 8.0; u <= 28.0; u += 4.2) {
          wallBox(b, a, c, u, u + 1.4, yP8, yP8 + 1.3, 0.01, 0.14, PAL.glassDark, 'mid');
        }
        for (let u = 34.0; u <= 52.0; u += 5.5) {
          // Octagonal/small square porthole approximation
          wallBox(b, a, c, u, u + 1.15, yP8 + 0.15, yP8 + 1.25, 0.01, 0.14, PAL.glassDark, 'mid');
        }
        // Subtle horizontal taupe reveal grooves near parapet top
        wallBox(b, a, c, 0, L, yTop + 0.45, yTop + 0.58, 0.01, 0.09, PAL.taupeGroove, 'mid');
      }

      // West end edges (n[0] < -0.7, s17-05.jpg):
      if (n[0] < -0.7 && L > 4.5) {
        // Main protruding west-SW bay (L≈8.9, (434.0,-106.9)->(430.3,-115.0)): vertical blue glass stair strip + vents
        if (L > 7.0) {
          // Full-height bright blue curtain glass stair bay on the north half of the west face
          wallBox(b, a, c, L * 0.46, L - 0.3, y0 + 0.2, yTop + 0.4, 0.01, 0.18, PAL.glassBlue, 'far');
          // Narrow horizontal blue vent strips + small portholes on the south half (s17-05.jpg)
          for (let f = 1; f < floors; f++) {
            const fy = y0 + f * floorH + 1.4;
            wallBox(b, a, c, 0.8, L * 0.38, fy, fy + 0.65, 0.01, 0.12, PAL.glassBlue, 'mid');
            wallBox(b, a, c, L * 0.19 - 0.35, L * 0.19 + 0.35, fy + 0.85, fy + 1.45, 0.01, 0.12, PAL.louvreDark, 'near');
          }
        }
      }
    }

    // S17 roof + modest rooftop plant penthouse (s17-01.jpg)
    b.roof(s17Poly, yTop, parapet, PAL.roofDeck, PAL.renderGrey);
    const uS17: P2 = [0.908, -0.419];
    const plantBox = localRect([456, -125], uS17, -14, 14, -5.5, 5.5);
    b.prism(plantBox, yTop, yTop + 3.2, PAL.renderGrey, { top: PAL.roofDeck, reach: 'far', collide: false });

    // --- 2. Bright Blue Curtain-Glass Corner Atrium Bay (between S17 & LT34, s17-01, 02, 03) ---
    // Covers the south-west projecting lobe of w142074910 ((482.6,-123.4) to (490.3,-112.8))
    const bayPoly = clean([
      [482.6, -123.4],
      [490.8, -126.8],
      [490.3, -112.8],
      [483.4, -112.4],
    ]);
    const yBayTop = y0 + 5.2 * floorH; // ~29.0 m (5-storey tall bright blue glass corner bay!)
    b.prism(bayPoly, yBase, y0 + 0.3, PAL.plinth, { reach: 'mid' });
    b.glazing(bayPoly, {
      y0: y0 + 0.2,
      y1: yBayTop,
      bay: 1.75,
      closed: true,
      glass: PAL.glassBlue,
      mullion: { width: 0.08, depth: 0.1, surface: PAL.steel },
      transoms: [y0 + 3.8, y0 + 7.6, y0 + 11.4, y0 + 15.2, y0 + 19.0],
      reach: 'always',
    });
    b.prism(offset(bayPoly, 0.2), yBayTop, yBayTop + 0.9, PAL.renderGrey, {
      top: PAL.roofDeck,
      reach: 'always',
      collide: false,
    });

    // --- 3. Stepped Blank White-Grey LT34 & LT33 Lecture Theatre Boxes (s17-01.jpg, s17-02.jpg) ---
    // Axis aligned with LT34/LT33 (roughly E-W: u = (0.998, 0.065), v = (-0.065, 0.998))
    const uLT: P2 = [0.998, 0.064];
    const gLT = groundRange(site, lt34Poly);
    const yLT0 = gLT.min + 0.1;

    // Ground-level recessed dark colonnade plinth under LT34 and LT33
    b.prism(offset(lt34Poly, -1.2), yBase, yLT0 + 3.8, PAL.glassDark, { reach: 'mid' });
    b.prism(offset(lt33Poly, -1.2), yBase, yLT0 + 3.8, PAL.glassDark, { reach: 'mid' });
    // Perimeter colonnade columns along the south face of LT34/LT33
    for (let x = 491.5; x <= 513.5; x += 4.2) {
      b.column(x, -120.5, 0.28, yLT0 - 0.5, yLT0 + 3.8, PAL.renderGrey, 'mid');
    }

    // Three dramatic descending blank white-grey lecture-theatre boxes stepping down eastwards!
    const steps: { ring: P2[]; topH: number }[] = [
      // Step 1: Tallest LT34 west box (~24.8 m above ground)
      {
        ring: clean([
          [489.3, -136.1],
          [498.9, -136.7],
          [499.6, -120.4],
          [489.8, -119.8],
          [490.2, -128.2],
        ]),
        topH: 24.8,
      },
      // Step 2: Intermediate LT34/LT33 middle step (~20.8 m)
      {
        ring: localRect([503.0, -128.6], uLT, -4.2, 4.2, -8.2, 8.2),
        topH: 20.8,
      },
      // Step 3: Eastern LT33 front box (~16.8 m)
      {
        ring: lt33Poly,
        topH: 16.8,
      },
    ];

    for (const st of steps) {
      const yT = yLT0 + st.topH;
      b.prism(st.ring, yLT0 + 3.7, yT, PAL.renderGrey, {
        top: PAL.roofDeck,
        bottom: PAL.concrete,
        reach: 'always',
      });
      b.roof(st.ring, yT, 0.7, PAL.roofDeck, PAL.renderGrey);
      // Twin crisp horizontal taupe reveal grooves near each box's parapet top (s17-01.jpg, s17-02.jpg)
      for (let i = 0; i < st.ring.length; i++) {
        const a = st.ring[i];
        const c = st.ring[(i + 1) % st.ring.length];
        const L = dist2(a, c);
        if (L < 3.0) continue;
        wallBox(b, a, c, 0, L, yT - 0.85, yT - 0.7, 0.01, 0.08, PAL.taupeGroove, 'mid');
        wallBox(b, a, c, 0, L, yT - 1.55, yT - 1.4, 0.01, 0.08, PAL.taupeGroove, 'mid');
      }
    }

    // Small exterior concrete stair at far east base of LT33 (s17-01.jpg bottom-right)
    const gStair = site.ground(514.5, -120.0);
    b.stairs([514.5, -117.5], [514.5, -123.5], 2.0, gStair, gStair + 3.2, PAL.concrete);

    // --- 4. S17 Front Bus-Stop / Walkway Canopy (w1151101074, s17-03.jpg) ---
    const shPoly = clean(site.def(SHELTER_ID).poly);
    const gSh = groundRange(site, shPoly);
    const ySh = gSh.max + 3.05;
    b.prism(shPoly, ySh, ySh + 0.28, PAL.nusBlue, {
      top: PAL.roofDarkMetal,
      bottom: PAL.steelLight,
      reach: 'mid',
      collide: false,
    });
    for (const p of offset(shPoly, -0.45)) {
      b.column(p[0], p[1], 0.11, site.ground(p[0], p[1]) - 0.4, ySh, PAL.steelDark, 'near');
    }
    // Extended low dark walkway canopy along S17 south kerb (s17-03.jpg)
    const walkStart: P2 = [442.0, -101.0];
    const walkEnd: P2 = [472.0, -114.8];
    const wDir: P2 = [0.908, -0.419];
    const wN: P2 = [-wDir[1], wDir[0]];
    const walkMid: P2 = [lerp(walkStart[0], walkEnd[0], 0.5), lerp(walkStart[1], walkEnd[1], 0.5)];
    const gW = site.ground(walkMid[0], walkMid[1]);
    const walkRoof = localRect(walkMid, wDir, -15.5, 15.5, -1.5, 1.5);
    b.prism(walkRoof, gW + 2.7, gW + 2.95, PAL.roofMetal, {
      bottom: PAL.steelDark,
      reach: 'mid',
      collide: false,
    });
    for (let t = 0; t <= 5; t++) {
      const u = lerp(-14.0, 14.0, t / 5);
      const px = walkMid[0] + wDir[0] * u + wN[0] * 1.1;
      const pz = walkMid[1] + wDir[1] * u + wN[1] * 1.1;
      b.column(px, pz, 0.08, site.ground(px, pz) - 0.3, gW + 2.7, PAL.steelDark, 'near');
    }
  },
});
