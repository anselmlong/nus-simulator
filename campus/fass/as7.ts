import { clean, defineBuilding, dist2, surf, type P2 } from '../../bake/builder.ts';
import { groundRange, localRect, PAL, wallBox, wallText } from './kit.ts';

/**
 * AS7 — The Shaw Foundation Building (w142079835, 5 Arts Link).
 *
 * Updated from 2023 photos (.audit/realism/refs/as7/01.jpg–06.jpg & as3/02.jpg):
 * - Crisp white square-gridded panel cladding (#E2E4E6, 1.8 x 1.2 m grid with #3B3F45 joints)
 *   and deep saturated blue square-gridded glass (#1F4E93, 1.2 m grid).
 * - Elevated 2-storey office bridge (L5–L6) over monumental 3-storey open void on 1.0 m round
 *   white pilotis with crisp black horizontal cladding joints every 2.0 m, beneath a deep exposed
 *   concrete waffle-grid coffered soffit.
 * - Removed obsolete 2006 upper facade lettering; retains bold grey `THE SHAW FOUNDATION BUILDING AS7`
 *   (0.58 m) on the lower trellis pergola beam.
 * - Lower open-grid white trellis porch (1.5 x 1.5 m beam grid) with milky-white translucent glass
 *   panes (#E9EDEA) and spot-lamp housings underneath; 8 wide grey entrance steps with 3-tube
 *   stainless rails, dark bronze-framed black glass entrance doors, ivy & pebble sloped planters,
 *   orange-over-white `Shaw Foundation Building (AS7)` pylon, and right-side bronze sculpture.
 * - North anchor podium with 3 floors of upright windows in groups of three (as3/02.jpg).
 * - Two dense clumps of tall slim MacArthur palms (12–14 m) against the wall left of the porch,
 *   large round shrub screening the pergola center, raintrees on the western lawn bank, and
 *   steel-railed 14-riser steps up the bank from Kent Ridge Drive (as7/05.jpg).
 */

const ID = 'w142079835';

const C = {
  panel: surf('render', '#e2e4e6'),
  joint: surf('concrete', '#3b3f45'),
  blueGlass: surf('glass', '#1f4e93'),
  milkyGlass: surf('glass', '#e9edea'),
  blackDoor: surf('glass', '#161b22'),
  bronzeFrame: surf('metal', '#3a342e'),
  signGrey: surf('sign', '#55585c'),
  stepsGrey: surf('concrete', '#9a938c'),
  pebbleGrey: surf('concrete', '#84888a'),
  pylonOrange: surf('paint', '#e07a24'),
  sculptureBronze: surf('metal', '#6e523a'),
} as const;

export default defineBuilding({
  id: 'fass-as7',
  replaces: [ID],
  sources: [
    '.audit/realism/refs/as7/01.jpg (2023): front porch, `THE SHAW FOUNDATION BUILDING AS7` grey capitals, deep blue square-gridded glass, tall 1.0 m white pilotis with dark horizontal joints, dense 12-14 m slim MacArthur palm clumps on left, large round shrub screening porch center',
    '.audit/realism/refs/as7/02.jpg (2023): 8 wide grey entrance steps, 3-tube stainless handrails, black glass doors in dark bronze frame, 1.5 x 1.5 m trellis pergola with milky glass (#E9EDEA) & spot lamps, ivy & grey pebble banks, right-side bronze sculpture',
    '.audit/realism/refs/as7/03.jpg (2023): trellis porch & orange-over-white `Shaw Foundation Building (AS7)` pylon',
    '.audit/realism/refs/as7/04.jpg, 05.jpg, 06.jpg (2023): western lawn bank to Kent Ridge Drive with 15 m raintrees & steel-railed 14-riser steps up the bank',
    '.audit/realism/refs/as3/02.jpg (2023): north podium left of porch with 3 floors of gridded white panels and upright windows in groups of three',
    'OSM w142079835 footprint (6 levels, 24.0 m)',
  ],
  guesses: [
    'east rear and south inner courtyard elevations repeat the white gridded panels and deep blue ribbon/punched windows',
    'exact interior lobby layout behind the black tinted entrance doors',
  ],
  grades: [
    {
      ring: [
        [-604.0, 224.0],
        [-592.0, 228.0],
        [-608.0, 270.0],
        [-624.0, 264.0],
      ],
      y: 24.85,
      falloff: 5.0,
    },
  ],
  clearTrees: [
    // Keep the NW palm pocket, driveway, and western bank stair clear of generic trees
    [
      [-642, 210],
      [-598, 210],
      [-618, 272],
      [-644, 266],
    ],
  ],
  build(b, site) {
    const def = site.def(ID);
    const fullRing = clean(def.poly);
    const g = groundRange(site, fullRing);

    const pNW: P2 = [-600.8, 213.0];
    const pSW: P2 = [-615.3, 255.5];
    const Lfront = dist2(pNW, pSW); // 44.9 m
    const dirS: P2 = [(pSW[0] - pNW[0]) / Lfront, (pSW[1] - pNW[1]) / Lfront]; // (-0.323, 0.946)
    const dirE: P2 = [dirS[1], -dirS[0]]; // (0.946, 0.323)

    const pt = (s: number, d: number): P2 => [
      pNW[0] + dirS[0] * s + dirE[0] * d,
      pNW[1] + dirS[1] * s + dirE[1] * d,
    ];
    const rect = (s0: number, s1: number, d0: number, d1: number) =>
      clean([pt(s0, d0), pt(s0, d1), pt(s1, d1), pt(s1, d0)]);

    const yBase = g.min - 1.8;
    const yDrive = 25.0;
    const yLobby = yDrive + 1.25; // Raised 8-step entrance platform (as7/02.jpg)
    const yVoidCeil = 36.2;
    const yL5 = 36.2;
    const yL6 = 41.0;
    const yRoof = 45.8;
    const yParapet = 47.4;

    // --- 1. Solid full-height north anchor wing (s = 0..14.0, d = 0..31.5) ---
    const northWing = rect(0, 14.0, 0, 31.5);
    b.prism(northWing, yBase, yRoof, C.panel, { top: PAL.roofDeck, reach: 'always' });

    // North flank (s = 0, d = 0..31.5): 3 floors of upright blue windows in groups of three (as3/02.jpg!) + upper vents
    const nEdgeA = pt(0, 0);
    const nEdgeB = pt(0, 31.5);
    for (const [y0, y1] of [
      [yDrive + 3.2, yDrive + 5.2],
      [yDrive + 7.2, yDrive + 9.8],
    ] as const) {
      for (const u0 of [4.2, 6.0, 7.8]) {
        wallBox(b, nEdgeA, nEdgeB, u0, u0 + 1.25, y0, y1, 0.01, 0.09, C.blueGlass, 'far', false);
        wallBox(b, nEdgeA, nEdgeB, u0 - 0.06, u0 + 1.31, y0 - 0.06, y1 + 0.06, 0.0, 0.06, C.joint, 'mid', false);
      }
    }
    for (const [u0, u1, y0, y1, surf] of [
      [8.2, 10.6, yL6 + 1.4, yL6 + 3.2, C.blueGlass],
      [11.6, 17.5, yL6 + 1.4, yL6 + 3.2, PAL.louvreDark],
      [8.0, 10.4, yL5 + 1.4, yL5 + 3.2, C.blueGlass],
      [11.2, 13.6, yL5 + 1.4, yL5 + 3.2, C.blueGlass],
      [14.4, 16.8, yL5 + 1.4, yL5 + 3.2, C.blueGlass],
    ] as const) {
      wallBox(b, nEdgeA, nEdgeB, u0, u1, y0, y1, 0.01, 0.09, surf, 'mid', false);
      wallBox(b, nEdgeA, nEdgeB, u0 - 0.08, u1 + 0.08, y0 - 0.08, y1 + 0.08, 0.0, 0.06, C.joint, 'near', false);
    }

    // --- 2. Elevated 2-storey bridging main block L5–L6 (s = 14.0..44.9, d = 0..29.5) ---
    const bridgeBox = rect(14.0, Lfront, 0, 29.5);
    b.prism(bridgeBox, yVoidCeil, yRoof, C.panel, {
      top: PAL.roofDeck,
      bottom: PAL.concrete,
      reach: 'always',
    });

    // Deep exposed concrete waffle-grid coffered soffit under the L5 bridge (as7/01.jpg, 02.jpg)
    const ribY0 = yVoidCeil - 0.65;
    const ribY1 = yVoidCeil + 0.04;
    for (let s = 14.0; s <= Lfront + 0.1; s += 3.1) {
      b.prism(rect(s - 0.18, s + 0.18, 0.2, 14.5), ribY0, ribY1, C.panel, {
        reach: 'mid',
        collide: false,
        bottom: PAL.soffitLight,
        occlude: false,
      });
    }
    for (let d = 0.2; d <= 14.6; d += 3.0) {
      b.prism(rect(14.0, Lfront, d - 0.18, d + 0.18), ribY0, ribY1, C.panel, {
        reach: 'mid',
        collide: false,
        bottom: PAL.soffitLight,
        occlude: false,
      });
    }

    // --- 3. West Arts Link facade cladding grid (1.8 x 1.2 m white panels, dark #3B3F45 joints) & 6-bay blue windows ---
    const wA = pSW;
    const wB = pNW;
    for (let y = yDrive + 1.2; y < yParapet; y += 1.2) {
      const uStart = y >= yVoidCeil ? 0.1 : Lfront - 14.0;
      wallBox(b, wA, wB, uStart, Lfront - 0.1, y, y + 0.045, 0.01, 0.055, C.joint, 'near', false);
    }
    for (let u = 0.2; u < Lfront; u += 1.8) {
      const yStart = u >= Lfront - 14.0 ? yDrive : yVoidCeil;
      wallBox(b, wA, wB, u, u + 0.045, yStart, yParapet - 0.1, 0.01, 0.055, C.joint, 'near', false);
    }
    for (let y = yDrive + 2.4; y < yParapet; y += 1.2) {
      wallBox(b, nEdgeA, nEdgeB, 0.1, 31.4, y, y + 0.045, 0.01, 0.055, C.joint, 'near', false);
    }
    for (let u = 1.8; u < 31.0; u += 1.8) {
      wallBox(b, nEdgeA, nEdgeB, u, u + 0.045, yDrive + 2.0, yParapet - 0.1, 0.01, 0.055, C.joint, 'near', false);
    }

    // Upright blue windows in groups of three on the north anchor podium left of the porch (as3/02.jpg)
    for (const wy of [27.4, 31.8, 36.8]) {
      for (const du of [0, 1.8, 3.6]) {
        const uL = Lfront - 10.6 + du;
        wallBox(b, wA, wB, uL, uL + 1.25, wy, wy + 2.1, 0.01, 0.08, C.blueGlass, 'far', false);
        wallBox(b, wA, wB, uL - 0.05, uL + 1.3, wy - 0.05, wy + 2.15, 0.0, 0.06, C.joint, 'near', false);
      }
    }

    // 6 regular bays of twin-pane recessed deep-blue punched windows across L5 & L6 (as7/01.jpg)
    for (let bay = 0; bay < 6; bay++) {
      const uMid = 3.6 + bay * 6.0;
      const wW = 2.9;
      for (const yBaseWin of [yL5 + 1.5, yL6 + 1.8]) {
        const yTopWin = yBaseWin + 1.95;
        wallBox(b, wA, wB, uMid - wW / 2 - 0.08, uMid + wW / 2 + 0.08, yBaseWin - 0.08, yTopWin + 0.08, 0.0, 0.07, C.joint, 'mid', false);
        wallBox(b, wA, wB, uMid - wW / 2, uMid + wW / 2, yBaseWin, yTopWin, 0.01, 0.09, C.blueGlass, 'far', false);
        wallBox(b, wA, wB, uMid - 0.05, uMid + 0.05, yBaseWin, yTopWin, 0.04, 0.11, C.joint, 'near', false);
      }
    }

    // --- 4. Monumental 1.0 m smooth white cylindrical pilotis with crisp black horizontal joints every 2.0 m (as7/01-03) ---
    for (const [s, d] of [
      [21.8, 1.3],
      [32.4, 1.3],
      [43.2, 1.3],
      [32.4, 9.8],
      [43.2, 9.8],
    ] as const) {
      const [px, pz] = pt(s, d);
      b.column(px, pz, 0.52, yBase, yVoidCeil, PAL.piloWhite, 'always');
      for (let ry = yDrive + 2.0; ry < yVoidCeil - 0.6; ry += 2.0) {
        b.column(px, pz, 0.54, ry, ry + 0.06, C.joint, 'mid');
      }
    }

    // --- 5. Recessed 3-storey deep saturated blue (#1F4E93) 1.2 m square-gridded glass curtain-wall atrium (as7/01, 02) ---
    const atriumCore = rect(14.0, 42.5, 11.5, 29.5);
    b.prism(atriumCore, yBase, yVoidCeil, PAL.glassDark, { top: false, reach: 'always' });
    b.glazing([pt(42.5, 11.4), pt(14.0, 11.4)], {
      y0: yLobby,
      y1: yVoidCeil - 0.5,
      bay: 1.2,
      glass: C.blueGlass,
      mullion: { width: 0.08, depth: 0.14, surface: C.joint },
      transoms: [
        yLobby + 1.2,
        yLobby + 2.4,
        yLobby + 3.6,
        yLobby + 4.8,
        yLobby + 6.0,
        yLobby + 7.2,
        yLobby + 8.4,
      ],
      reach: 'always',
    });

    // --- 6. Entrance lobby: 8 wide grey steps, 3-tube rails, black tinted doors, pebble & ivy planters, sculpture (as7/02.jpg) ---
    b.prism(rect(24.0, 41.0, 6.2, 11.6), yBase, yLobby, C.stepsGrey, { top: C.stepsGrey, reach: 'mid', occlude: false });
    // 8 wide grey steps ascending from driveway (25.0 m) to raised entrance lobby (26.25 m)
    b.stairs(pt(33.0, 2.8), pt(33.0, 6.2), 7.4, yDrive, yLobby, C.stepsGrey);
    // Secondary diagonal side steps on the left of the lobby (as7/02.jpg left)
    b.stairs(pt(24.2, 3.2), pt(27.2, 6.2), 2.2, yDrive, yLobby, C.stepsGrey);
    for (const sSide of [29.2, 36.8]) {
      b.railing([pt(sSide, 2.8), pt(sSide, 6.2)], yDrive + 0.55, 1.0, PAL.steelGalv, null, false);
    }
    // Dark bronze-framed black tinted glass entrance doors & sidelights (as7/02.jpg center)
    b.glazing([pt(38.0, 11.1), pt(27.0, 11.1)], {
      y0: yLobby,
      y1: yLobby + 3.6,
      bay: 1.5,
      glass: C.blackDoor,
      mullion: { width: 0.08, depth: 0.1, surface: C.bronzeFrame },
      transoms: [yLobby + 2.4],
      reach: 'mid',
      collide: false,
    });
    // Sloped grey pebble strip & lush ivy bed flanking the left side of the entrance steps (as7/02.jpg bottom-left)
    b.prism(rect(20.5, 25.5, 1.5, 5.8), yBase, yDrive + 0.55, C.pebbleGrey, { reach: 'near', occlude: false });
    b.planting(rect(21.5, 26.8, 2.0, 5.5), { size: 0.55, density: 2.2, y: yDrive + 0.45 });
    // Bronze-brown vertical sculpture on dark stone plinth at right of the entrance doors (as7/02.jpg far right)
    const [scX, scZ] = pt(41.2, 0.2);
    b.box([scX, yDrive, scZ], [0.95, 0.85, 0.95], C.joint, { reach: 'near' });
    b.column(scX, scZ, 0.24, yDrive + 0.85, yDrive + 3.05, C.sculptureBronze, 'near');

    // --- 7. Lower white open-grid trellis pergola porte-cochere with milky-white glass & spot lamps (as7/01-03) ---
    const yPergBot = yDrive + 5.1;
    const yPergTop = yDrive + 6.05;
    const pS0 = 24.5;
    const pS1 = 48.5;
    const pD0 = -6.2;
    const pD1 = 2.6;
    // Outer white frame beams of the pergola
    b.prism(rect(pS0, pS1, pD0, pD0 + 0.55), yPergBot, yPergTop, PAL.piloWhite, {
      reach: 'always',
      collide: false,
      bottom: PAL.piloWhite,
      occlude: false,
    });
    b.prism(rect(pS0, pS1, pD1 - 0.55, pD1), yPergBot, yPergTop, PAL.piloWhite, {
      reach: 'mid',
      collide: false,
      bottom: PAL.piloWhite,
      occlude: false,
    });
    b.prism(rect(pS0, pS0 + 0.55, pD0, pD1), yPergBot, yPergTop, PAL.piloWhite, {
      reach: 'always',
      collide: false,
      bottom: PAL.piloWhite,
      occlude: false,
    });
    b.prism(rect(pS1 - 0.55, pS1, pD0, pD1), yPergBot, yPergTop, PAL.piloWhite, {
      reach: 'always',
      collide: false,
      bottom: PAL.piloWhite,
      occlude: false,
    });
    // Crisp 1.5 x 1.5 m white concrete trellis beam grid + milky-white translucent glass infill (#E9EDEA, collide: false)
    for (let s = pS0 + 1.5; s < pS1 - 0.4; s += 1.5) {
      b.prism(rect(s - 0.12, s + 0.12, pD0 + 0.45, pD1 - 0.45), yPergBot + 0.12, yPergTop - 0.08, PAL.piloWhite, {
        reach: 'mid',
        collide: false,
        bottom: PAL.piloWhite,
        occlude: false,
      });
    }
    for (let d = pD0 + 1.5; d < pD1 - 0.4; d += 1.5) {
      b.prism(rect(pS0 + 0.45, pS1 - 0.45, d - 0.12, d + 0.12), yPergBot + 0.12, yPergTop - 0.08, PAL.piloWhite, {
        reach: 'mid',
        collide: false,
        bottom: PAL.piloWhite,
        occlude: false,
      });
    }
    b.prism(rect(pS0 + 0.45, pS1 - 0.45, pD0 + 0.45, pD1 - 0.45), yPergTop - 0.14, yPergTop - 0.04, C.milkyGlass, {
      top: C.milkyGlass,
      bottom: C.milkyGlass,
      reach: 'mid',
      collide: false,
      occlude: false,
    });
    // Small black spot-lamp housings tucked under the pergola grid (as7/02.jpg)
    for (const [ls, ld] of [
      [29.0, -2.5],
      [35.0, -2.5],
      [41.0, -2.5],
      [32.0, 0.5],
      [38.0, 0.5],
    ] as const) {
      const [lx, lz] = pt(ls, ld);
      b.box([lx, yPergBot - 0.12, lz], [0.28, 0.14, 0.22], PAL.metalDark, { reach: 'near' });
    }
    // Tall white cylindrical columns with black cladding joints supporting the outer pergola edge (as7/01, 03)
    for (const ps of [25.6, 36.2, 46.8]) {
      const [cx, cz] = pt(ps, pD0 + 0.35);
      b.column(cx, cz, 0.42, yBase, yPergBot + 0.05, PAL.piloWhite, 'always');
      for (let ry = yDrive + 2.0; ry < yPergBot - 0.5; ry += 2.0) {
        b.column(cx, cz, 0.435, ry, ry + 0.055, C.joint, 'mid');
      }
    }
    // Bold grey uppercase `THE SHAW FOUNDATION BUILDING AS7` (0.56 m) on the pergola front beam (as7/01.jpg)
    wallText(b, pt(pS1, pD0), pt(pS0, pD0), 'THE SHAW FOUNDATION BUILDING AS7', {
      fromLeft: 1.1,
      y: yPergBot + 0.22,
      height: 0.52,
      out: 0.1,
      surface: C.signGrey,
      font: 'helvetiker_bold',
      spacing: 1.03,
      depth: 0.07,
      reach: 'always',
    });

    // Orange-top / white-body `Shaw Foundation Building (AS7)` NUS pylon beside the trellis porch (as7/03.jpg)
    const [pyX, pyZ] = pt(23.2, -3.6);
    const gPy = site.ground(pyX, pyZ);
    const pyYaw = Math.atan2(dirS[1], dirS[0]);
    b.box([pyX, gPy - 0.15, pyZ], [1.25, 1.35, 0.24], PAL.signWhite, { yaw: pyYaw, reach: 'mid' });
    b.box([pyX, gPy + 1.2, pyZ], [1.26, 0.35, 0.26], C.pylonOrange, { yaw: pyYaw, reach: 'mid' });

    // --- 8. South wing behind the colonnade ---
    const southWing = clean([
      [-588.0, 259.3],
      [-563.1, 268.2],
      [-572.2, 294.8],
      [-599.7, 285.6],
      [-602.8, 281.4],
      [-600.1, 273.5],
      [-611.6, 269.6],
      [-607.6, 258.0],
    ]);
    b.storeys(
      southWing,
      { y0: yDrive, floors: 5, floorH: 4.1, parapet: 1.1, base: yBase },
      {
        kind: 'ribbon',
        wall: C.panel,
        glass: C.blueGlass,
        spandrel: C.panel,
        bay: 2.4,
        sill: 1.1,
        head: 2.9,
        reveal: 0.25,
        mullion: { width: 0.07, depth: 0.08, surface: C.joint },
      },
    );
    b.roof(southWing, yDrive + 5 * 4.1, 1.1, PAL.roofDeck, C.panel);

    // --- 9. Flush white parapet roof & slender vertical lightning/telecom masts ---
    const mainRoofRing = clean([pt(0, 0), pt(0, 31.5), pt(14.0, 31.5), pt(14.0, 29.5), pt(Lfront, 29.5), pt(Lfront, 0)]);
    b.roof(mainRoofRing, yRoof, yParapet - yRoof, PAL.roofDeck, C.panel);
    for (const [s, d, h] of [
      [1.2, 1.0, 3.2],
      [6.5, 1.0, 2.5],
      [43.8, 1.0, 2.8],
      [1.0, 8.0, 2.6],
      [1.0, 14.5, 3.1],
      [1.0, 21.0, 2.4],
      [1.0, 27.5, 2.9],
      [43.8, 27.5, 2.6],
    ] as const) {
      const [mx, mz] = pt(s, d);
      b.column(mx, mz, 0.06, yParapet - 0.1, yParapet + h, PAL.metalLight, 'far');
    }

    // --- 10. Driveway apron, western bank steps (14 risers), tall slim MacArthur palms & raintrees (as7/01, 04, 05) ---
    const apron = [pt(13.5, -7.5), pt(32, -7.5), pt(36.6, -4.2), pt(48, 5.5), pt(48, 12), pt(13.5, 12)];
    b.prism(clean(apron), yBase, yDrive, PAL.paverBrick, { reach: 'mid', occlude: false });
    const walkRing = rect(0.5, 27.0, -9.5, -7.2);
    b.prism(walkRing, yBase, yDrive + 0.16, PAL.concrete, { reach: 'near', occlude: false });

    // 14-riser steel-railed concrete steps climbing the western lawn bank from Kent Ridge Drive to AS7 front (as7/05.jpg)
    const bankBot = pt(37.5, -21.0);
    const bankTop = pt(37.5, -13.5);
    const gBankBot = site.ground(bankBot[0], bankBot[1]);
    const gBankTop = Math.max(gBankBot + 2.1, site.ground(bankTop[0], bankTop[1]));
    b.stairs(bankBot, bankTop, 2.4, gBankBot, gBankTop, C.stepsGrey);
    b.railing([pt(36.2, -21.0), pt(36.2, -13.5)], gBankBot + 0.9, 1.0, PAL.steelGalv, null, false);
    b.railing([pt(38.8, -21.0), pt(38.8, -13.5)], gBankBot + 0.9, 1.0, PAL.steelGalv, null, false);

    // Two dense clumps of tall slim MacArthur palms (12–14 m) tight against the north wall left of the porch (as7/01.jpg!)
    const bedRing = rect(2.5, 22.0, -6.5, -0.4);
    b.planting(bedRing, { size: 0.95, density: 1.5 });
    for (const [s, d, r] of [
      [8.5, -1.6, 3.0],
      [11.2, -1.8, 3.4],
      [13.8, -1.4, 3.2],
      [16.5, -1.9, 3.5],
      [19.2, -1.6, 3.1],
      [12.5, -3.4, 2.9],
      [17.5, -3.5, 3.0],
    ] as const) {
      const [tx, tz] = pt(s, d);
      b.tree({ x: tx, z: tz, radius: r, species: 'slim' });
    }
    // Big round lush green shrub screening the center of the pergola (as7/01.jpg)
    const rightBed = localRect(pt(30.5, -5.2), dirS, -4.5, 4.5, -2.2, 2.2);
    b.planting(rightBed, { size: 1.6, density: 1.2 });
    const [shX, shZ] = pt(31.2, -5.0);
    b.tree({ x: shX, z: shZ, radius: 3.6, species: 'shrub' });

    // Spreading 15 m raintrees on the western lawn bank facing Kent Ridge Drive (as7/04, 05, 06)
    for (const [s, d, r] of [
      [25.0, -18.5, 7.2],
      [44.5, -17.5, 7.5],
      [54.0, -12.0, 6.8],
    ] as const) {
      const [tx, tz] = pt(s, d);
      b.tree({ x: tx, z: tz, radius: r, species: 'raintree' });
    }
  },
});
