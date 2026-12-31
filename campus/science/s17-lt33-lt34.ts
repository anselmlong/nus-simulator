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
  type P3,
  type Site,
} from '../../bake/builder.ts';
import { barrelVaultBox, groundRange, localRect, PAL, wallBox } from './kit.ts';

/**
 * S17 (w142074912) with LT34 (w142074910), LT33 (w142074913), and the front bus-stop /
 * walkway shelter (w1151101074) on the north side of Lower Kent Ridge Road.
 *
 * Calibrated against .audit/realism/refs/s17-lt33-lt34/ (01-06.jpg, 2006-2022):
 * - 01.jpg & 02.jpg (2006): 8-storey cool grey-white (#CBCFCF) rendered slab with ~3.5 m panel
 *   grid; east half has 5 rows of punched square windows (~1.4 x 1.2 m) with raised pale concrete
 *   surround/sill, bright blue frame (#2E6C9A), and cyan-blue glass; west half has long blue
 *   ribbon windows shaded by a light steel frame carried on sloping diagonal struts/brackets;
 *   parapet storey has round portholes; bright cyan-blue 5-storey glass atrium bay with 1.5 m grid
 *   fills the S17-LT34 corner; three descending blank cool-grey LT boxes step down eastwards with
 *   twin horizontal taupe grooves (#AAA5A1) near each top.
 * - 03.jpg (2022): 4-5 broad flat-topped rain trees along the south frontage hiding L1-L3, open
 *   railed L3 gallery, dark blue-black bus-stop canopy with notice boards, benches & vending machine.
 * - 04.jpg & 06.jpg (2022): narrow west end with full-height cyan-blue glass stair strip, recessed
 *   blue horizontal vent slots with round portholes centered above, and a curved light-metal-roofed
 *   walkway canopy at ground level.
 */

const S17_ID = 'w142074912';
const LT34_ID = 'w142074910';
const LT33_ID = 'w142074913';
const SHELTER_ID = 'w1151101074';

const C_WALL = surf('render', '#CBCFCF');
const C_WALL_SURROUND = surf('render', '#DFE2E4');
const C_PANEL_JOINT = surf('paint', '#A5ABB2');
const C_TAUPE_GROOVE = surf('paint', '#AAA5A1');
const C_WIN_FRAME = surf('metal', '#2E6C9A');
const C_GLASS_CYAN = surf('glass', '#156E9E');
const C_GLASS_ATRIUM = surf('glass', '#126492');
const C_BUS_DARK = surf('metal', '#182A42');
const C_BOARD_BG = surf('sign', '#E6E4DC');
const C_VEND_WHITE = surf('metal', '#ECEEF0');

/** Punched S17 window (~1.45 x 1.25 m) with raised pale surround/sill, blue frame & cyan-blue glass (02, 03.jpg). */
function s17PunchedWindow(b: Builder, a: P2, c: P2, u: number, wy0: number, w = 1.48, h = 1.26) {
  // Raised pale concrete surround & projecting sill
  wallBox(b, a, c, u - 0.1, u + w + 0.1, wy0 - 0.12, wy0 + h + 0.1, 0.01, 0.14, C_WALL_SURROUND, 'mid', false);
  wallBox(b, a, c, u - 0.12, u + w + 0.12, wy0 - 0.14, wy0 - 0.02, 0.04, 0.24, C_WALL_SURROUND, 'near', false);
  // Bright blue window frame
  wallBox(b, a, c, u, u + w, wy0, wy0 + h, 0.1, 0.17, C_WIN_FRAME, 'mid', false);
  // Cyan-blue glass pane
  wallBox(b, a, c, u + 0.1, u + w - 0.1, wy0 + 0.1, wy0 + h - 0.1, 0.15, 0.2, C_GLASS_CYAN, 'far', false);
}

/** Octagonal / circular porthole vent on S17's parapet & west end (01, 04.jpg). */
function s17Porthole(b: Builder, a: P2, c: P2, uCenter: number, yCenter: number, r = 0.44) {
  // Pale circular surround approximated by crossed bars + dark octagonal core
  wallBox(b, a, c, uCenter - r, uCenter + r, yCenter - r * 0.58, yCenter + r * 0.58, 0.01, 0.11, C_WALL_SURROUND, 'near', false);
  wallBox(b, a, c, uCenter - r * 0.58, uCenter + r * 0.58, yCenter - r, yCenter + r, 0.01, 0.11, C_WALL_SURROUND, 'near', false);
  wallBox(b, a, c, uCenter - r * 0.78, uCenter + r * 0.78, yCenter - r * 0.46, yCenter + r * 0.46, 0.08, 0.15, PAL.louvreDark, 'mid', false);
  wallBox(b, a, c, uCenter - r * 0.46, uCenter + r * 0.46, yCenter - r * 0.78, yCenter + r * 0.78, 0.08, 0.15, PAL.louvreDark, 'mid', false);
}

/** Sloping light-steel bracket strut supporting S17's west-half sunshade frame (01, 04.jpg!). */
function slopingStrut(b: Builder, a: P2, c: P2, u: number, yWall: number, yOut: number, outDist: number) {
  const L = dist2(a, c);
  if (L < 1) return;
  const tDir: P2 = [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
  const n = edgeNormal(a, c);
  const p = (du: number, o: number, y: number): P3 => [
    a[0] + tDir[0] * (u + du) + n[0] * o,
    y,
    a[1] + tDir[1] * (u + du) + n[1] * o,
  ];
  const hw = 0.03;
  // Two side faces offset by 2*hw (0.06 m) + top skin so the diagonal steel rod reads cleanly from all angles
  b.face([p(-hw, 0.02, yWall), p(hw, 0.02, yWall), p(hw, outDist, yOut), p(-hw, outDist, yOut)], [0, 0.7, 0.7], PAL.steelLight, 'near');
  b.face([p(-hw, outDist, yOut - 0.05), p(hw, outDist, yOut - 0.05), p(hw, 0.02, yWall - 0.05), p(-hw, 0.02, yWall - 0.05)], [0, -0.7, -0.7], PAL.steel, 'near');
}

export default defineBuilding({
  id: 'science-s17-lt33-lt34',
  replaces: [S17_ID, LT34_ID, LT33_ID, SHELTER_ID],
  sources: [
    '.audit/realism/refs/s17-lt33-lt34/01.jpg & 02.jpg: 2006 S17 cool grey-white slab with 3.5 m panel grid, west light-steel sunshade frames on sloping struts, east punched blue-framed windows with raised surrounds, parapet portholes, bright cyan-blue corner glass bay, 3 stepped LT34/LT33 boxes with twin taupe grooves',
    '.audit/realism/refs/s17-lt33-lt34/03.jpg: 2022 S17 street view, broad flat-topped rain trees hiding L1-L3, open railed L3 gallery, dark blue-black bus-stop canopy with notice boards & vending machine, bright cyan-blue corner atrium bay',
    '.audit/realism/refs/s17-lt33-lt34/04.jpg & 06.jpg: 2022 west end cyan-blue stair glass bay, recessed blue horizontal louvre slots with circular portholes above, curved light-metal-roofed ground walkway',
    '.audit/realism/refs/s17-lt33-lt34/05.jpg: 2022 east approach past LT33/LT34 stepped boxes & rain trees',
    'OSM w142074912, w142074910, w142074913, w1151101074: footprints',
  ],
  guesses: [
    'north rear face of S17 repeats the cool grey-white punched blue-window facade',
    'present wall lettering on LT33/LT34 omitted (2006 COMPUTING SOC1 text obsolete; 2022 letters in 05.jpg unreadable)',
    'rooftop mechanical penthouse on S17 and exact LT34/LT33 interiors',
  ],
  build(b: Builder, site: Site) {
    const s17Poly = clean(site.def(S17_ID).poly);
    const lt34Poly = clean(site.def(LT34_ID).poly);
    const lt33Poly = clean(site.def(LT33_ID).poly);
    const gS17 = groundRange(site, s17Poly);
    const yBase = gS17.min - 2.0;
    const y0 = gS17.min + 0.1;
    const floors = 8;
    const floorH = 3.9; // 31.2 m + 1.4 m parapet = 32.6 m
    const parapet = 1.4;
    const yTop = y0 + floors * floorH;

    // --- 1. S17 8-Storey Cool Grey-White Slab ---
    const punchedBlue: FacadeRecipe = {
      kind: 'punched',
      wall: C_WALL,
      glass: C_GLASS_CYAN,
      bay: 3.55,
      open: 0.42,
      sill: 1.2,
      head: 2.55,
      reveal: 0.22,
      endPier: 1.4,
      mullion: { width: 0.08, depth: 0.04, surface: C_WIN_FRAME },
    };
    const blankWall: FacadeRecipe = {
      kind: 'blank',
      wall: C_WALL,
      glass: C_GLASS_CYAN,
      bay: 3.55,
      sill: 1.2,
      head: 2.55,
      reveal: 0.2,
    };

    b.storeys(
      s17Poly,
      { y0, floors, floorH, parapet, base: yBase },
      (a, c, len) => {
        const n = edgeNormal(a, c);
        if (len > 45 && n[1] > 0.7) return blankWall;
        if (n[0] < -0.7) return blankWall;
        return punchedBlue;
      },
    );

    // Custom south frontage (edge [2]: (492.9,-128.2)->(439.6,-103.6), L=58.7, n=(0.42,0.91))
    // u = 0 is east (meeting LT34), u = 58.7 is west (meeting S15-S17 bridge!)
    for (let i = 0; i < s17Poly.length; i++) {
      const a = s17Poly[i];
      const c = s17Poly[(i + 1) % s17Poly.length];
      const L = dist2(a, c);
      const n = edgeNormal(a, c);

      if (L > 45 && n[1] > 0.7) {
        // Cool grey-white ~3.5 m panel grid joint lines across the south facade (01, 02.jpg)
        for (let u = 3.5; u < L - 1.5; u += 3.55) {
          wallBox(b, a, c, u - 0.02, u + 0.02, y0 + 0.2, yTop + parapet - 0.2, 0.01, 0.04, C_PANEL_JOINT, 'near', false);
        }
        for (let f = 1; f <= floors; f++) {
          const fy = y0 + f * floorH;
          wallBox(b, a, c, 0, L, fy - 0.025, fy + 0.025, 0.01, 0.04, C_PANEL_JOINT, 'near', false);
        }

        // Ground & Level 2 (f=0, 1): punched cyan-blue windows with raised pale surrounds (02, 03.jpg)
        for (let f = 0; f < 2; f++) {
          const wy0 = y0 + f * floorH + 1.25;
          for (let u = 7.8; u < L - 3.5; u += 3.55) {
            s17PunchedWindow(b, a, c, u, wy0, 1.48, 1.28);
          }
        }

        // Level 3 (f=2): open recessed dark gallery corridor with white horizontal rails & sloping bracket struts (03, 04.jpg)
        const yGal = y0 + 2 * floorH;
        wallBox(b, a, c, 12.0, L - 2.0, yGal + 1.0, yGal + floorH - 0.35, 0.01, 0.1, PAL.glassDark, 'far');
        wallBox(b, a, c, 12.0, L - 2.0, yGal + 0.05, yGal + 0.32, 0.01, 0.35, C_WALL, 'mid');
        wallBox(b, a, c, 12.0, L - 2.0, yGal + 0.92, yGal + 1.04, 0.22, 0.32, PAL.steelLight, 'mid');
        wallBox(b, a, c, 12.0, L - 2.0, yGal + 0.56, yGal + 0.65, 0.22, 0.29, PAL.steelLight, 'near');
        wallBox(b, a, c, 12.0, L - 2.0, yGal + floorH - 0.35, yGal + floorH, 0.01, 0.35, C_WALL, 'mid');
        for (let u = 13.0; u <= L - 2.5; u += 4.6) {
          wallBox(b, a, c, u - 0.16, u + 0.16, yGal + 0.05, yGal + floorH - 0.35, 0.08, 0.32, C_WALL, 'mid');
        }

        // Levels 4..7 (f=3..6):
        // - East half (u = 7.8..29): punched square blue-framed windows with raised surrounds (01, 02.jpg!)
        for (let f = 3; f <= 6; f++) {
          const wy0 = y0 + f * floorH + 1.25;
          for (let u = 7.8; u <= 28.5; u += 3.55) {
            s17PunchedWindow(b, a, c, u, wy0, 1.46, 1.26);
          }

          // - West half (u = 31.5..55.5): long blue ribbon windows + LIGHT STEEL SUNSHADE FRAME ON SLOPING STRUTS (01, 04.jpg!)
          const ry0 = y0 + f * floorH + 1.2;
          const ry1 = ry0 + 1.5;
          wallBox(b, a, c, 31.5, L - 2.4, ry0, ry1, 0.01, 0.14, C_GLASS_CYAN, 'far', false);
          wallBox(b, a, c, 31.5, L - 2.4, ry0 - 0.06, ry0, 0.02, 0.18, C_WIN_FRAME, 'mid', false);
          // Thin horizontal light-steel sunshade hood bar out at +0.72 m (NOT a solid thick wall ledge!)
          wallBox(b, a, c, 31.2, L - 2.2, ry1 + 0.04, ry1 + 0.14, 0.45, 0.85, PAL.steelLight, 'mid', false);
          wallBox(b, a, c, 31.2, L - 2.2, ry1 + 0.08, ry1 + 0.13, 0.06, 0.48, PAL.steel, 'near', false);
          // Sloping diagonal steel struts angling from below the window sill up to the outer sunshade rail (01, 04.jpg!)
          for (let u = 32.0; u <= L - 2.5; u += 3.55) {
            slopingStrut(b, a, c, u, ry0 - 0.45, ry1 + 0.08, 0.78);
          }
        }
        // Continuous thin vertical steel tie-rods connecting the west-half sunshade tiers (01, 04.jpg)
        for (let u = 32.0; u <= L - 2.5; u += 3.55) {
          wallBox(b, a, c, u - 0.035, u + 0.035, y0 + 2.85 * floorH, y0 + 7.1 * floorH, 0.74, 0.82, PAL.steelLight, 'near', false);
        }

        // Level 8 / parapet storey (f=7): round portholes along west half + punched windows east (01, 02.jpg)
        const yP8 = y0 + 7 * floorH + 1.3;
        for (let u = 7.8; u <= 28.5; u += 3.55) {
          s17PunchedWindow(b, a, c, u, yP8, 1.42, 1.2);
        }
        for (let u = 34.5; u <= 53.0; u += 5.2) {
          s17Porthole(b, a, c, u, yP8 + 0.65, 0.48);
        }
        // Crisp horizontal taupe reveal grooves near top of S17 parapet
        wallBox(b, a, c, 0, L, yTop + 0.45, yTop + 0.58, 0.01, 0.08, C_TAUPE_GROOVE, 'mid', false);
      }

      // West end edges (n[0] < -0.7, 04.jpg & 06.jpg):
      if (n[0] < -0.7 && L > 7.0) {
        // Full-height bright cyan-blue gridded glass stair bay on the north half (04.jpg left!)
        wallBox(b, a, c, L * 0.48, L - 0.25, y0 + 0.15, yTop + 0.3, 0.01, 0.16, C_GLASS_ATRIUM, 'far', false);
        // Horizontal transom grid bars on the west stair glass bay
        for (let f = 1; f <= floors; f++) {
          const ty = y0 + f * floorH;
          wallBox(b, a, c, L * 0.48, L - 0.25, ty - 0.05, ty + 0.05, 0.14, 0.21, C_WIN_FRAME, 'mid', false);
        }
        // South half: horizontal recessed blue louvre slot window + centered circular porthole above (04.jpg!)
        for (let f = 1; f < floors; f++) {
          const fy = y0 + f * floorH + 1.35;
          wallBox(b, a, c, 0.7, L * 0.4, fy - 0.06, fy + 0.74, 0.01, 0.12, C_WIN_FRAME, 'mid', false);
          wallBox(b, a, c, 0.8, L * 0.39, fy, fy + 0.66, 0.09, 0.15, C_GLASS_CYAN, 'mid', false);
          s17Porthole(b, a, c, L * 0.23, fy + 1.25, 0.42);
        }
      }
    }

    // S17 roof + modest rooftop plant penthouse
    b.roof(s17Poly, yTop, parapet, PAL.roofDeck, C_WALL);
    const uS17: P2 = [0.908, -0.419];
    const plantBox = localRect([456, -125], uS17, -14, 14, -5.5, 5.5);
    b.prism(plantBox, yTop, yTop + 3.2, C_WALL, { top: PAL.roofDeck, reach: 'far', collide: false });

    // --- 2. Bright Cyan-Blue Slanted Curtain-Glass Corner Atrium Bay (01, 02, 03.jpg!) ---
    const bayPoly = clean([
      [482.6, -123.4],
      [490.8, -126.8],
      [490.3, -112.8],
      [483.4, -112.4],
    ]);
    const yBayTop = y0 + 5.25 * floorH;
    b.prism(bayPoly, yBase, y0 + 0.3, PAL.plinth, { reach: 'mid' });
    b.glazing(bayPoly, {
      y0: y0 + 0.2,
      y1: yBayTop,
      bay: 1.5,
      closed: true,
      glass: C_GLASS_ATRIUM,
      mullion: { width: 0.08, depth: 0.1, surface: C_WIN_FRAME },
      transoms: [y0 + 3.8, y0 + 7.6, y0 + 11.4, y0 + 15.2, y0 + 19.0],
      reach: 'always',
    });
    // Crisp projecting flat cool-grey cap crowning the cyan-blue glass bay (02, 03.jpg)
    b.prism(offset(bayPoly, 0.32), yBayTop, yBayTop + 0.95, C_WALL, {
      top: PAL.roofDeck,
      bottom: C_WALL,
      reach: 'always',
      collide: false,
    });

    // --- 3. Three Descending Blank Cool-Grey LT34 & LT33 Boxes with Twin Taupe Grooves (01, 02, 05.jpg) ---
    const uLT: P2 = [0.998, 0.064];
    const gLT = groundRange(site, lt34Poly);
    const yLT0 = gLT.min + 0.1;

    b.prism(offset(lt34Poly, -1.2), yBase, yLT0 + 3.8, PAL.glassDark, { reach: 'mid' });
    b.prism(offset(lt33Poly, -1.2), yBase, yLT0 + 3.8, PAL.glassDark, { reach: 'mid' });
    for (let x = 491.5; x <= 513.5; x += 4.2) {
      b.column(x, -120.5, 0.28, yLT0 - 0.5, yLT0 + 3.8, C_WALL, 'mid');
    }

    const steps: { ring: P2[]; topH: number }[] = [
      {
        ring: clean([
          [489.3, -136.1],
          [498.9, -136.7],
          [499.6, -120.4],
          [489.8, -119.8],
          [490.2, -128.2],
        ]),
        topH: 25.0,
      },
      {
        ring: localRect([503.0, -128.6], uLT, -4.2, 4.2, -8.2, 8.2),
        topH: 20.8,
      },
      {
        ring: lt33Poly,
        topH: 16.8,
      },
    ];

    for (const st of steps) {
      const yT = yLT0 + st.topH;
      b.prism(st.ring, yLT0 + 3.7, yT, C_WALL, {
        top: PAL.roofDeck,
        bottom: PAL.concrete,
        reach: 'always',
      });
      b.roof(st.ring, yT, 0.7, PAL.roofDeck, C_WALL);
      for (let i = 0; i < st.ring.length; i++) {
        const a = st.ring[i];
        const c = st.ring[(i + 1) % st.ring.length];
        const L = dist2(a, c);
        if (L < 3.0) continue;
        // Twin crisp horizontal taupe reveal grooves near each box's parapet top (01, 02.jpg)
        wallBox(b, a, c, 0, L, yT - 0.85, yT - 0.68, 0.01, 0.08, C_TAUPE_GROOVE, 'mid', false);
        wallBox(b, a, c, 0, L, yT - 1.6, yT - 1.43, 0.01, 0.08, C_TAUPE_GROOVE, 'mid', false);
        // Subtle vertical concrete panel joints every ~3.5 m
        for (let u = 3.5; u < L - 1.2; u += 3.5) {
          wallBox(b, a, c, u - 0.02, u + 0.02, yLT0 + 3.8, yT - 0.1, 0.01, 0.04, C_PANEL_JOINT, 'near', false);
        }
      }
    }

    // Small exterior concrete stair at far east base of LT33 (01.jpg bottom-right)
    const gStair = site.ground(514.5, -120.0);
    b.stairs([514.5, -117.5], [514.5, -123.5], 2.0, gStair, gStair + 3.2, PAL.concrete);

    // --- 4. Dark Blue-Black Bus-Stop Shelter with Notice Boards & Curved Light-Metal Walkway (03, 04.jpg!) ---
    const shPoly = clean(site.def(SHELTER_ID).poly);
    const gSh = groundRange(site, shPoly);
    const ySh = gSh.max + 3.05;
    b.prism(shPoly, ySh, ySh + 0.34, C_BUS_DARK, {
      top: PAL.roofDarkMetal,
      bottom: PAL.steelLight,
      reach: 'mid',
      collide: false,
    });
    for (const p of offset(shPoly, -0.45)) {
      b.column(p[0], p[1], 0.11, site.ground(p[0], p[1]) - 0.4, ySh, C_BUS_DARK, 'near');
    }
    // Bus stop notice boards, concrete benches & white vending machine along the shelter front (03.jpg!)
    const shYaw = Math.atan2(-0.419, 0.908);
    const shCx = shPoly.reduce((s, p) => s + p[0], 0) / shPoly.length;
    const shCz = shPoly.reduce((s, p) => s + p[1], 0) / shPoly.length;
    for (const du of [-2.8, 0.4]) {
      const bx = shCx + uS17[0] * du;
      const bz = shCz + uS17[1] * du;
      const gy = site.ground(bx, bz);
      // Notice board frame & cream backing
      b.box([bx, gy + 0.65, bz], [1.9, 1.45, 0.12], C_BUS_DARK, { yaw: shYaw, reach: 'near', collide: false });
      b.box([bx, gy + 0.72, bz], [1.72, 1.25, 0.15], C_BOARD_BG, { yaw: shYaw, reach: 'near', collide: false });
      // Low concrete bus-stop bench in front of board
      b.box([bx + 0.35, gy, bz + 0.75], [1.6, 0.46, 0.44], PAL.concrete, { yaw: shYaw, reach: 'near', collide: true });
    }
    // White vending machine at east end of the bus stop (03.jpg right)
    const vx = shCx + uS17[0] * 3.4;
    const vz = shCz + uS17[1] * 3.4;
    const gV = site.ground(vx, vz);
    b.box([vx, gV, vz], [1.05, 1.85, 0.75], C_VEND_WHITE, { yaw: shYaw, reach: 'near', collide: true });

    // Curved light-metal-roofed walkway canopy along S17 south kerb & west end (04.jpg, 06.jpg!)
    const walkStart: P2 = [436.0, -98.5];
    const walkEnd: P2 = [470.0, -114.0];
    const wDir: P2 = [0.908, -0.419];
    const wN: P2 = [-wDir[1], wDir[0]];
    const walkMid: P2 = [lerp(walkStart[0], walkEnd[0], 0.5), lerp(walkStart[1], walkEnd[1], 0.5)];
    const gW = site.ground(walkMid[0], walkMid[1]);
    barrelVaultBox(b, walkMid, wDir, 18.5, 1.65, gW + 2.65, 0.45, {
      roofSurf: PAL.steelLight,
      gableSurf: PAL.steelDark,
      soffitSurf: PAL.steel,
      segs: 6,
      thick: 0.1,
      reach: 'mid',
    });
    for (let t = 0; t <= 6; t++) {
      const u = lerp(-16.5, 16.5, t / 6);
      const px = walkMid[0] + wDir[0] * u + wN[0] * 1.2;
      const pz = walkMid[1] + wDir[1] * u + wN[1] * 1.2;
      b.column(px, pz, 0.08, site.ground(px, pz) - 0.3, gW + 2.68, PAL.steelDark, 'near');
    }

    // --- 5. Broad Flat-Topped Rain Trees & Front Hedge along S17/LT34/LT33 (01, 02, 03, 05.jpg!) ---
    for (const [tx, tz, rad] of [
      [458.5, -104.5, 7.6],
      [476.0, -112.5, 7.8],
      [496.5, -114.0, 8.2],
      [512.0, -114.8, 7.4],
      [443.0, -98.0, 6.4],
    ] as const) {
      b.tree({ x: tx, z: tz, radius: rad, species: 'raintree' });
    }
    b.planting(
      clean([
        [445, -102.5],
        [470, -114.0],
        [471, -112.2],
        [446, -100.7],
      ]),
      { size: 0.85, density: 1.5 },
    );
  },
});
