import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  surf,
  type Builder,
  type FacadeRecipe,
  type P2,
  type P3,
} from '../../bake/builder.ts';
import { clipHalfPlane, groundRange, PAL, strut, wallBox, wallText } from './kit.ts';

/**
 * COM1 (w54619721, 13 Computing Drive) — School of Computing main building
 * WITH WALK-IN LEVEL 1 LOBBY & COMPUTING GALLERY.
 *
 * Upgraded from 2023 KartaView & Wikimedia reference photos (.audit/realism/refs/com1/01-06.jpg):
 * - 3 storeys at 4.0 m on the Computing Drive side topped by a plain 1.5 m parapet, with a slightly taller
 *   SE stair/service core tower at (-278.2, 227.8) adjoining the COM1-COM2 open link.
 * - Warm cream-peach render (#E3D3C6), paired recessed dark-teal windows (2.6 x 1.7 m, bay 3.8 m) between
 *   flat pilasters, and solid 30-degree sloping teal glass awnings (#3F9C9C top / #1F6A6C underside) on
 *   twin diagonal tie-rods on all 3 floors.
 * - Cantilevered dark green-blue mirror glass entrance box (#2E5A5C, 12.6 x 6.8 m, 3.5 m projection)
 *   positioned over the real entrance at edge [14]->[15] (-312..-301, 185..200), supported on 6 dark-teal
 *   steel outrigger struts above a gently arched speckled salmon granite portal lintel (#B98672), with a
 *   2.5 m wide full-height polished salmon granite pier on the SE corner and a recessed 3-storey vertical
 *   green-glass foyer bay immediately to its right.
 * - White raised `NUS School of Computing` lettering low on the cantilevered glass box.
 * - Signature Computing Drive landscaping: raintree framing the entrance, dense clump of areca palms right
 *   of the granite pier, row of round ornamental trees along the office wing, and low hedge beds.
 */

const ID = 'w54619721';

// Palette sampled from 2023 COM1 photos (refs/com1/01-05.jpg)
const RENDER = surf('render', '#e3d3c6');
const GRANITE = surf('concrete', '#b98672');
const GRANITE_DARK = surf('concrete', '#8c6050');
const GLASS_BOX = surf('glass', '#2e5a5c');
const GLASS_WIN = surf('glass', '#234248');
const FRAME_TEAL = surf('metal', '#1e5e5a');
const AWNING_TOP = surf('glass', '#3f9c9c');
const AWNING_UNDER = surf('metal', '#1f6a6c');

// SW Computing Drive face frame anchored at vertex [14] (-301.09, 199.57):
// +t runs SE toward vertex [13] (-278.21, 227.75); -t runs NW along edge [14]->[15] toward (-312.67, 184.89);
// +s runs NE (inward into COM1).
const AX = -301.09;
const AZ = 199.57;
const UX = 0.63;
const UZ = 0.777;
const NX = 0.777;
const NZ = -0.63;

// Real entrance spans edge [14]->[15] (t = -14.5..-1.5) + right granite pier (t = -1.5..1.0) + glazed foyer slot (t = 1.0..4.6)
const LOBBY_T0 = -14.5;
const LOBBY_T1 = 5.5;
const LOBBY_DEPTH = 14.5;
const DOOR_T = -7.8; // Main sliding doors under granite lintel (05.jpg)
const DOOR_W = 3.4;
const SIDE_DOOR_T = 2.8; // Side lobby doors right of salmon granite pier (01.jpg, OSM w1201226106)
const SIDE_DOOR_W = 2.2;

const W = (t: number, s: number): P2 => [AX + UX * t + NX * s, AZ + UZ * t + NZ * s];
const YAW_FACE = Math.atan2(UZ, UX);

export default defineBuilding({
  id: 'soc-com1',
  replaces: [ID, 'w1150078058'],
  sources: [
    'refs/com1/01.jpg (2023): dark green-blue cantilevered glass box, `NUS School of Computing`, 2.5 m salmon granite pier, recessed glass foyer bay, raintree & palm clump',
    'refs/com1/02.jpg (2023): 3-storey cream office wing with plain 1.5 m parapet, solid 30-degree teal glass awnings on all 3 floors, row of round trees',
    'refs/com1/03.jpg (2023): full 9-bay office wing, slightly taller SE stair core, COM1-COM2 open link & drop-off',
    'refs/com1/04.jpg (2023): NW approach & covered steps toward AS6',
    'refs/com1/05.jpg (2008): close-up of point-fixed glass panels, 6 teal steel outrigger struts, arched salmon granite lintel & double-height glazed lobby',
    'old-src/src/landmarks/com1.ts: walk-in Level 1 lobby & NUS Computing Gallery layout',
    'OSM w54619721 footprint & footways w1201226106 / w1134219991',
  ],
  guesses: [
    'east rear courtyard facade facing COM3 repeats the 3-storey cream rendered bay & sloped teal awning rhythm',
    'interior layout of the Computing Gallery display panels, glass cases, lifts, and student desks beyond photo 05',
    'flat roof deck behind the 1.5 m parapet with standard rooftop plant enclosures',
  ],
  grades: [
    // Level ground smoothly across the walk-in entrance lobby & immediate drop-off apron
    {
      ring: clean([
        W(LOBBY_T0 - 1.5, -2.5),
        W(LOBBY_T1 + 1.5, -2.5),
        W(LOBBY_T1 + 1.5, LOBBY_DEPTH + 1.5),
        W(LOBBY_T0 - 1.5, LOBBY_DEPTH + 1.5),
      ]),
      y: 28.95,
      falloff: 3.5,
    },
  ],
  paving: [
    // Drop-off apron in front of COM1 entrance along Computing Drive
    clean([W(-16, -0.4), W(12, -0.4), W(12, -4.8), W(-16, -4.8)]),
  ],
  clearTrees: [
    // Clear world trees over COM1 and its Computing Drive frontage so photo-matched trees & palms stand cleanly
    clean([W(-24, -18), W(40, -18), W(40, 18), W(-24, 18)]),
  ],
  build(b, site) {
    const def = site.def(ID);
    const fp = clean(def.poly);
    const g = groundRange(site, fp);

    // Computing Drive sits at 28.5-29.5 m at the entrance; east valley side drops to 22.3 m.
    const yBase = g.min - 2.0; // ~20.3 m (seated cleanly below downhill east slope)
    const yFloor = 29.15; // Walk-in Level 1 lobby floor datum
    const floorH = 4.0;
    const yL2 = yFloor + floorH; // 33.15 m
    const yTop = yFloor + 3 * floorH; // 41.15 m (3 storeys on road side per 01-03.jpg)
    const parapet = 1.5; // Plain 1.5 m parapet -> top edge 42.65 m

    // --- 1. Downhill basement + carved Level 1 walk-in lobby + 2 upper storeys ---
    const lobbyRing = clean([
      W(LOBBY_T0, -0.05),
      W(LOBBY_T1, -0.05),
      W(LOBBY_T1, LOBBY_DEPTH),
      W(LOBBY_T0, LOBBY_DEPTH),
    ]);

    const basementRecipe: FacadeRecipe = {
      kind: 'punched',
      wall: RENDER,
      glass: GLASS_WIN,
      bay: 3.8,
      open: 0.58,
      sill: 0.9,
      head: 2.6,
      reveal: 0.35,
      mullion: { width: 0.06, depth: 0.05, surface: FRAME_TEAL },
    };
    b.storeys(fp, { y0: yBase, floors: 2, floorH: (yFloor - yBase) / 2, base: yBase - 1.0 }, basementRecipe);

    // Split Level 1 footprint around the walk-in lobby carve (t in [LOBBY_T0, LOBBY_T1], s in [0, LOBBY_DEPTH])
    const pieceNW = clipHalfPlane(fp, W(LOBBY_T0, 0), [-UX, -UZ]);
    const pieceSE = clipHalfPlane(fp, W(LOBBY_T1, 0), [UX, UZ]);
    const midBand = clipHalfPlane(clipHalfPlane(fp, W(LOBBY_T0, 0), [UX, UZ]), W(LOBBY_T1, 0), [-UX, -UZ]);
    const pieceBack = clipHalfPlane(midBand, W(LOBBY_T0, LOBBY_DEPTH), [NX, NZ]);

    // Cream rendered structural bays (3.8 m pitch) with recessed dark-teal paired windows & flat pilasters
    const mainRecipe: FacadeRecipe = {
      kind: 'punched',
      wall: RENDER,
      glass: GLASS_WIN,
      bay: 3.8,
      open: 0.68,
      sill: 0.95,
      head: 2.65,
      reveal: 0.38,
      mullion: { width: 0.07, depth: 0.06, surface: FRAME_TEAL },
      fins: { every: 1, depth: 0.16, width: 0.52, surface: RENDER },
      ledge: { depth: 0.18, thick: 0.18, at: 0.0, surface: RENDER },
    };

    // SE gable end wall facing COM1-COM2 link (edge [12]->[13]): mostly blank cream render with stacked service windows (03.jpg)
    const gableRecipe: FacadeRecipe = {
      kind: 'punched',
      wall: RENDER,
      glass: GLASS_WIN,
      bay: 7.5,
      open: 0.28,
      sill: 1.0,
      head: 2.6,
      reveal: 0.32,
      mullion: { width: 0.06, depth: 0.05, surface: FRAME_TEAL },
    };
    const sideRecipe = (a: P2, c: P2) => {
      const n = edgeNormal(a, c);
      // SE gable end facing COM2 link: n ≈ (0.67, 0.74)
      if (n[0] > 0.5 && n[1] > 0.55) return gableRecipe;
      return mainRecipe;
    };

    for (const piece of [pieceNW, pieceSE, pieceBack]) {
      if (piece.length >= 3) {
        b.storeys(piece, { y0: yFloor, floors: 1, floorH }, sideRecipe);
      }
    }

    // Upper storeys (Levels 2-3, yL2 .. yTop) + plain 1.5 m parapet
    b.storeys(fp, { y0: yL2, floors: 2, floorH, parapet }, sideRecipe);
    b.roof(fp, yTop, parapet, PAL.roofDeck, RENDER);
    b.roofPlant(fp, yTop, PAL.metalMid);

    // Slightly taller SE corner stair/service core tower rising ~1.9 m above the main parapet (03.jpg)
    const coreRing = clean([
      W(32.5, -0.35),
      W(36.35, -0.35),
      W(36.35, 11.5),
      W(32.5, 11.5),
    ]);
    b.prism(coreRing, yTop + parapet - 0.1, yTop + parapet + 1.9, RENDER, {
      top: PAL.roofDeck,
      reach: 'always',
      collide: false,
    });
    // Subtle salmon-beige vertical band on the SE stair core corner facing the road (03.jpg)
    const coreBand = clean([
      W(33.2, -0.42),
      W(36.4, -0.42),
      W(36.4, 3.8),
      W(33.2, 3.8),
    ]);
    b.prism(coreBand, yFloor - 1.5, yTop + parapet + 1.95, surf('render', '#d6c1b4'), {
      top: PAL.roofDeck,
      reach: 'mid',
      collide: false,
      occlude: false,
    });

    // --- 2. Solid 30-degree sloping teal glass window awnings on twin tie-rods across ALL 3 floors (01-03.jpg) ---
    for (let i = 0; i < fp.length; i++) {
      const a = fp[i];
      const c = fp[(i + 1) % fp.length];
      const L = dist2(a, c);
      if (L < 8) continue;
      const n = edgeNormal(a, c);
      // Skip SE gable end wall (03.jpg has no awnings on that blank stair-core return)
      if (n[0] > 0.5 && n[1] > 0.55) continue;
      const isSwFace = n[0] < -0.6 && n[1] > 0.45;
      const tVec: P2 = [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
      const bay = 3.8;
      const nBays = Math.max(1, Math.floor((L - 1.2) / bay));
      for (let fl = 0; fl < 3; fl++) {
        const yHead = yFloor + fl * floorH + 2.7;
        for (let k = 0; k < nBays; k++) {
          const uMid = 0.6 + (k + 0.5) * ((L - 1.2) / nBays);
          if (isSwFace) {
            const pMid: P2 = [a[0] + tVec[0] * uMid, a[1] + tVec[1] * uMid];
            const tPos = (pMid[0] - AX) * UX + (pMid[1] - AZ) * UZ;
            // Skip awnings behind the entrance glass box, salmon granite pier, recessed glass slot, and SE stair core
            if (tPos > -15.2 && tPos < 5.2) continue;
            if (tPos > 32.0) continue;
          }
          addTealAwning(b, a, c, uMid - 1.32, uMid + 1.32, yHead);
        }
      }
    }

    // --- 3. Cantilevered Dark Green-Blue Mirror Glass Entrance Box & Salmon Granite Portal (01.jpg, 05.jpg) ---
    // Box spans t = -14.0 .. -1.4 (12.6 m wide), right salmon granite pier t = -1.4 .. +1.1 (2.5 m wide),
    // recessed 3-storey glazed foyer slot immediately right of granite pier t = +1.1 .. +4.7 (3.6 m wide).
    const boxT0 = -14.0;
    const boxT1 = -1.4;
    const pierT0 = -1.4;
    const pierT1 = 1.1; // 2.5 m wide full-height polished salmon granite pier (01.jpg, BRIEF.md)
    const slotT0 = 1.1;
    const slotT1 = 4.7;
    const yPortalTop = yFloor + 5.75; // Top of salmon granite lintel beam (~1.5 storeys)
    const yBoxBot = yFloor + 5.85; // Cantilevered glass box bottom cleanly above struts & lintel (05.jpg)
    const yBoxTop = yFloor + 12.65; // 6.8 m tall glass box (~flush with 3-storey parapet top 42.65 m)
    const proj = 3.55; // 3.55 m projection forward of the recessed lobby face

    // Right (SE) monumental polished salmon granite pier (2.5 m wide, full 12.8 m height, 01.jpg)
    const rightPier = clean([
      W(pierT0, -proj + 0.3),
      W(pierT1, -proj + 0.3),
      W(pierT1, 0.35),
      W(pierT0, 0.35),
    ]);
    b.prism(rightPier, yFloor - 1.0, yBoxTop + 0.15, GRANITE, {
      top: GRANITE_DARK,
      reach: 'always',
      collide: true,
    });
    // Subtle granite ashlar joint lines on the front face of the right pier (01.jpg)
    for (let jy = yFloor + 1.4; jy < yBoxTop - 0.5; jy += 1.45) {
      wallBox(b, W(pierT1, -proj + 0.3), W(pierT0, -proj + 0.3), 0.02, pierT1 - pierT0 - 0.02, jy, jy + 0.04, 0.0, 0.03, GRANITE_DARK, 'near');
    }

    // Left (NW) salmon granite portal pier supporting the arched lintel (05.jpg)
    const leftPier = clean([
      W(boxT0 - 0.25, -1.85),
      W(boxT0 + 1.15, -1.85),
      W(boxT0 + 1.15, 0.35),
      W(boxT0 - 0.25, 0.35),
    ]);
    b.prism(leftPier, yFloor - 1.0, yPortalTop + 0.1, GRANITE, { reach: 'always', collide: true });

    // Gently arched salmon granite portal lintel beam spanning between left & right piers (05.jpg)
    const archSegs = 8;
    for (let i = 0; i < archSegs; i++) {
      const ta = lerp(boxT0 + 1.1, pierT0 + 0.05, i / archSegs);
      const tb = lerp(boxT0 + 1.1, pierT0 + 0.05, (i + 1) / archSegs);
      const frac = (i + 0.5) / archSegs;
      const archLift = Math.sin(frac * Math.PI) * 0.72;
      const segRing = clean([W(ta, -1.85), W(tb, -1.85), W(tb, -0.35), W(ta, -0.35)]);
      b.prism(segRing, yPortalTop - 1.45 + archLift, yPortalTop, GRANITE, {
        bottom: GRANITE_DARK,
        reach: 'always',
        collide: false,
      });
    }

    // Recessed Level 2 glazing right behind the granite lintel (double-height glazed foyer, 05.jpg)
    b.glazing([W(pierT0, -0.05), W(boxT0 + 1.15, -0.05)], {
      y0: yL2,
      y1: yPortalTop + 0.5,
      bay: 1.55,
      glass: GLASS_BOX,
      mullion: { width: 0.07, depth: 0.08, surface: FRAME_TEAL },
      transoms: [yL2 + 1.45],
      collide: false,
    });

    // Recessed 3-storey vertical green-glass curtain bay immediately right of the salmon granite pier (01.jpg!)
    // Open at ground floor for SIDE_DOOR_T = 2.8 (person exiting in 01.jpg, OSM w1201226106)
    b.glazing([W(slotT1 - 0.18, -0.25), W(slotT0 + 0.04, -0.25)], {
      y0: yL2 - 0.5,
      y1: yBoxTop + 0.1,
      bay: 1.7,
      glass: GLASS_BOX,
      mullion: { width: 0.06, depth: 0.07, surface: FRAME_TEAL },
      transoms: [yL2, yL2 + floorH, yL2 + 2 * floorH],
      collide: false,
    });
    // Right return cheek framing the recessed glass slot (cleanly clear of glazing plane to avoid z-fighting)
    wallBox(b, W(slotT1, -0.25), W(slotT1, 0.35), 0, 0.6, yFloor, yBoxTop + 0.1, -0.14, 0.14, RENDER, 'mid');

    // 6 dark-teal flat/tubular steel outrigger struts projecting forward from the granite lintel below the glass box (05.jpg)
    for (let i = 0; i < 6; i++) {
      const st = lerp(boxT0 + 1.2, pierT0 - 0.85, i / 5);
      const pBack = W(st, -1.2);
      const pFront = W(st, -proj - 0.1);
      strut(b, [pBack[0], yPortalTop - 0.3, pBack[1]], [pFront[0], yPortalTop - 0.3, pFront[1]], 0.16, 0.18, FRAME_TEAL, 'always');
      // Vertical steel hanger mullions rising inside the cantilevered glass screen
      const pMid = W(st, -proj + 0.35);
      strut(b, [pMid[0], yPortalTop - 0.3, pMid[1]], [pMid[0], yBoxTop - 0.18, pMid[1]], 0.12, 0.12, FRAME_TEAL, 'mid');
    }
    // Horizontal teal tie tube connecting the tips of the 6 outrigger struts (05.jpg)
    strut(
      b,
      [W(boxT0 + 0.8, -proj + 0.15)[0], yPortalTop - 0.3, W(boxT0 + 0.8, -proj + 0.15)[1]],
      [W(pierT0 - 0.5, -proj + 0.15)[0], yPortalTop - 0.3, W(pierT0 - 0.5, -proj + 0.15)[1]],
      0.1,
      0.1,
      FRAME_TEAL,
      'mid',
    );

    // Cantilevered dark green-blue mirror glass box: 1.5 x 2.0 m spider-jointed panels (01.jpg, 05.jpg)
    const boxFront: P2[] = [W(boxT1, -proj), W(boxT0 - 0.6, -proj)];
    const boxLeft: P2[] = [W(boxT0 - 0.6, -proj), W(boxT0 - 0.6, 0.15)];
    const boxRight: P2[] = [W(boxT1, 0.15), W(boxT1, -proj)];
    const boxTransoms = [yBoxBot + 2.0, yBoxBot + 4.0, yBoxBot + 6.0];
    for (const seg of [boxFront, boxLeft, boxRight]) {
      b.glazing(seg, {
        y0: yBoxBot,
        y1: yBoxTop,
        bay: 1.5,
        glass: GLASS_BOX,
        mullion: { width: 0.035, depth: 0.035, surface: FRAME_TEAL },
        transoms: boxTransoms,
        collide: false,
      });
    }
    // Slim top dark-teal roof cap on the cantilevered box (collide: false so no phantom rooftop railings)
    const boxCap = clean([W(boxT0 - 0.6, -proj), W(boxT1, -proj), W(boxT1, 0.15), W(boxT0 - 0.6, 0.15)]);
    b.prism(boxCap, yBoxTop - 0.08, yBoxTop + 0.12, FRAME_TEAL, { top: PAL.roofDeck, collide: false });

    // Bold white raised `NUS School of Computing` lettering low on the front of the cantilevered glass box (01.jpg, 05.jpg)
    wallText(b, boxFront[0], boxFront[1], 'NUS School of Computing', {
      fromLeft: 1.35,
      y: yBoxBot + 0.65,
      height: 0.54,
      out: 0.1,
      surface: PAL.signWhite,
      font: 'helvetiker_bold',
      reach: 'far',
    });

    // --- 4. Recessed Ground-Floor Glazed Foyer Wall & Open Entrances (01.jpg, 05.jpg) ---
    const yHead = yFloor + 2.75;
    // 0.6 m square cream lobby columns along s = 0.1 (05.jpg)
    for (const pt of [
      LOBBY_T0 + 0.5,
      DOOR_T - DOOR_W / 2 - 2.3,
      DOOR_T - DOOR_W / 2 - 0.35,
      DOOR_T + DOOR_W / 2 + 0.35,
      pierT0 - 0.35,
      slotT0 + 0.35,
      slotT1 - 0.35,
    ]) {
      const [px, pz] = W(pt, 0.1);
      b.box([px, yFloor, pz], [0.6, yL2 - yFloor, 0.6], RENDER, { yaw: YAW_FACE, collide: true, reach: 'mid' });
    }
    // Horizontal cream spandrel beam above L1 lobby glazing
    wallBox(b, W(LOBBY_T1, 0), W(LOBBY_T0, 0), 0, LOBBY_T1 - LOBBY_T0, yL2 - 0.55, yL2 + 0.1, -0.35, 0.35, RENDER, 'mid');

    // Glazing segments with TWO open walk-in entrances: main sliding doors at DOOR_T & right foyer doors at SIDE_DOOR_T
    const glazeSpans: [number, number, boolean][] = [
      [LOBBY_T0 + 0.5, DOOR_T - DOOR_W / 2, true],
      [DOOR_T + DOOR_W / 2, pierT0, true],
      [slotT0, SIDE_DOOR_T - SIDE_DOOR_W / 2, true],
      [SIDE_DOOR_T + SIDE_DOOR_W / 2, LOBBY_T1 - 0.2, true],
    ];
    for (const [t0, t1, collide] of glazeSpans) {
      if (t1 - t0 < 0.25) continue;
      b.glazing([W(t1, 0.05), W(t0, 0.05)], {
        y0: yFloor,
        y1: yL2 - 0.55,
        bay: 1.45,
        glass: PAL.glassClear,
        mullion: { width: 0.07, depth: 0.08, surface: FRAME_TEAL },
        transoms: [yHead],
        collide,
      });
    }
    // Open doorways: transom glass overhead (collide: false), door jambs, dark entrance mats & gentle entry steps
    for (const [dt, dw] of [
      [DOOR_T, DOOR_W],
      [SIDE_DOOR_T, SIDE_DOOR_W],
    ] as const) {
      b.glazing([W(dt + dw / 2, 0.05), W(dt - dw / 2, 0.05)], {
        y0: yHead,
        y1: yL2 - 0.55,
        bay: 1.6,
        glass: PAL.glassClear,
        mullion: { width: 0.07, depth: 0.07, surface: FRAME_TEAL },
        collide: false,
      });
      for (const sd of [-1, 1]) {
        const [jx, jz] = W(dt + sd * (dw / 2), 0.05);
        b.box([jx, yFloor, jz], [0.12, yHead - yFloor, 0.18], PAL.metalDark, { yaw: YAW_FACE, reach: 'near' });
      }
      const [mx, mz] = W(dt, 1.0);
      b.box([mx, yFloor, mz], [dw, 0.05, 1.6], PAL.metalDark, { yaw: YAW_FACE, reach: 'near' });
      const gApron = site.ground(...W(dt, -2.2));
      if (yFloor - gApron > 0.12) {
        b.stairs(W(dt, -2.2), W(dt, -0.15), dw + 1.4, gApron, yFloor, PAL.tileLobby);
      }
    }

    // --- 5. WALK-IN COM1 LEVEL 1 LOBBY & COMPUTING GALLERY INTERIOR ---
    buildCom1LobbyInterior(b, lobbyRing, yFloor, yL2);

    // --- 6. Photo-matched Trees, Areca Palm Clump & Low Hedges along Computing Drive (01-03.jpg, BRIEF.md) ---
    // Large 14 m raintree framing the left/road side of the entrance (01.jpg) & second raintree at SE end of wing (02.jpg)
    b.tree({ x: W(-15.5, -13.5)[0], z: W(-15.5, -13.5)[1], radius: 10.5, species: 'raintree' });
    b.tree({ x: W(26.5, -11.0)[0], z: W(26.5, -11.0)[1], radius: 9.8, species: 'raintree' });

    // Dense clump of 6 m areca palms right of the salmon granite pier (01.jpg, 02.jpg)
    for (const [pt, ps, r] of [
      [4.5, -6.2, 2.2],
      [6.2, -5.4, 2.1],
      [7.4, -6.8, 2.0],
      [5.4, -7.5, 2.3],
    ] as const) {
      const [tx, tz] = W(pt, ps);
      b.tree({ x: tx, z: tz, radius: r, species: 'palm' });
    }

    // Row of 5 round ~6 m ornamental trees standing against the office wing wall (02.jpg, 03.jpg)
    for (const pt of [11.5, 16.2, 21.0, 26.0, 30.8]) {
      const [tx, tz] = W(pt, -3.9);
      b.tree({ x: tx, z: tz, radius: 2.6, species: 'ornamental' });
    }

    // Low green shrub beds along the office wing base & median in front of entrance (01-03.jpg)
    b.planting(clean([W(5.5, -1.0), W(34.5, -1.0), W(34.5, -3.4), W(5.5, -3.4)]), { size: 0.85, density: 1.5 });
    b.planting(clean([W(-13.5, -4.6), W(-1.0, -4.6), W(-1.0, -6.2), W(-13.5, -6.2)]), { size: 0.7, density: 1.4 });
  },
});

/** Solid 30-degree sloping teal glass window awning blade on twin diagonal tie-rods (01-03.jpg, BRIEF.md). */
function addTealAwning(b: Builder, a: P2, c: P2, u0: number, u1: number, yTop: number) {
  const L = dist2(a, c);
  if (L < 1e-3 || u1 - u0 < 0.5) return;
  const t: P2 = [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
  const n = edgeNormal(a, c);
  const proj = 0.84;
  const drop = 0.48; // ~30 degree slope (atan(0.48/0.84) = 29.7 deg)
  const thick = 0.065; // Solid blade thickness so it reads crisply as teal dashes from the road
  const pt = (u: number, out: number, y: number): P3 => [a[0] + t[0] * u + n[0] * out, y, a[1] + t[1] * u + n[1] * out];

  const p0 = pt(u0, 0.04, yTop);
  const p1 = pt(u1, 0.04, yTop);
  const p2 = pt(u1, proj, yTop - drop);
  const p3 = pt(u0, proj, yTop - drop);
  const q0 = pt(u0, 0.04, yTop - thick);
  const q1 = pt(u1, 0.04, yTop - thick);
  const q2 = pt(u1, proj, yTop - drop - thick);
  const q3 = pt(u0, proj, yTop - drop - thick);

  const hyp = Math.hypot(proj, drop);
  const N: P3 = [(n[0] * drop) / hyp, proj / hyp, (n[1] * drop) / hyp];
  // Top teal glass face, dark teal underside, and crisp front fascia lip
  b.face([p0, p1, p2, p3], N, AWNING_TOP, 'mid');
  b.face([q3, q2, q1, q0], [-N[0], -N[1], -N[2]], AWNING_UNDER, 'mid');
  b.face([q3, q2, p2, p3], [n[0], 0, n[1]], AWNING_UNDER, 'mid');
  b.face([q0, q3, p3, p0], [-t[0], 0, -t[1]], AWNING_UNDER, 'near');
  b.face([q2, q1, p1, p2], [t[0], 0, t[1]], AWNING_UNDER, 'near');

  // Twin diagonal dark-teal steel tie-rods anchored to wall above
  for (const ru of [u0 + 0.25, u1 - 0.25]) {
    strut(b, pt(ru, 0.05, yTop + 0.52), pt(ru, proj - 0.1, yTop - drop + 0.03), 0.045, 0.045, FRAME_TEAL, 'near');
  }
}

/** Walk-in COM1 Level 1 Lobby & Computing Gallery interior. */
function buildCom1LobbyInterior(b: Builder, lobbyRing: P2[], yFloor: number, yCeil: number) {
  const ceil = yCeil - 0.15;
  const roomH = ceil - yFloor;

  // Walkable tiled floor slab & acoustic ceiling soffit
  b.prism(lobbyRing, yFloor - 0.25, yFloor, PAL.tileLobby, {
    top: PAL.tileLobby,
    collide: false,
    occlude: false,
    reach: 'mid',
  });
  b.floor(lobbyRing, yFloor);
  b.prism(lobbyRing, ceil, yCeil, PAL.offWhite, {
    bottom: PAL.whiteWall,
    collide: false,
    occlude: false,
    reach: 'mid',
  });

  // Painted interior partition walls on the 3 carved sides (NW, back NE, SE)
  wallBox(b, W(LOBBY_T1, LOBBY_DEPTH - 0.06), W(LOBBY_T0, LOBBY_DEPTH - 0.06), 0, LOBBY_T1 - LOBBY_T0, yFloor, ceil, -0.08, 0.08, PAL.offWhite, 'mid', true);
  wallBox(b, W(LOBBY_T0 + 0.06, LOBBY_DEPTH), W(LOBBY_T0 + 0.06, 0), 0, LOBBY_DEPTH, yFloor, ceil, -0.08, 0.08, PAL.offWhite, 'mid', true);
  wallBox(b, W(LOBBY_T1 - 0.06, 0), W(LOBBY_T1 - 0.06, LOBBY_DEPTH), 0, LOBBY_DEPTH, yFloor, ceil, -0.08, 0.08, PAL.offWhite, 'mid', true);

  // Two interior structural columns flanking the main entrance axis
  for (const ct of [DOOR_T - 3.8, DOOR_T + 4.4]) {
    const [cx, cz] = W(ct, 7.6);
    b.box([cx, yFloor, cz], [0.72, roomH, 0.72], PAL.whiteWall, { yaw: YAW_FACE, collide: true, reach: 'near' });
  }

  // Pair of stainless lifts on the back wall facing the entrance + LIFTS header sign
  const backS = LOBBY_DEPTH - 0.16;
  const liftT = -5.5;
  for (const lt of [liftT - 1.35, liftT + 1.35]) {
    const [lx, lz] = W(lt, backS);
    b.box([lx, yFloor, lz], [1.55, 2.45, 0.14], PAL.metalMid, { yaw: YAW_FACE, reach: 'near' });
    const [dx, dz] = W(lt, backS - 0.06);
    b.box([dx, yFloor, dz], [1.15, 2.25, 0.08], PAL.metalLight, { yaw: YAW_FACE, reach: 'near' });
  }
  const [lsx, lsz] = W(liftT, backS - 0.1);
  b.box([lsx, yFloor + 2.6, lsz], [2.8, 0.55, 0.08], PAL.whiteWall, { yaw: YAW_FACE, reach: 'near' });
  b.box([lsx, yFloor + 2.55, lsz], [2.8, 0.08, 0.1], PAL.nusOrange, { yaw: YAW_FACE, reach: 'near' });
  b.text('LIFTS', {
    at: [W(liftT - 0.7, backS - 0.16)[0], yFloor + 2.75, W(liftT - 0.7, backS - 0.16)[1]],
    along: [UX, UZ],
    height: 0.24,
    surface: PAL.signDark,
    font: 'helvetiker_bold',
    reach: 'near',
  });

  // Interior stair to Level 2 along the back-right wall (rises toward +t)
  const st0 = -1.6;
  const st1 = 4.8;
  const swMid = LOBBY_DEPTH - 1.3;
  b.stairs(W(st0, swMid), W(st1, swMid), 2.0, yFloor, ceil - 0.1, PAL.tileLobby);
  strut(
    b,
    [W(st0, LOBBY_DEPTH - 2.35)[0], yFloor + 1.0, W(st0, LOBBY_DEPTH - 2.35)[1]],
    [W(st1, LOBBY_DEPTH - 2.35)[0], ceil + 0.85, W(st1, LOBBY_DEPTH - 2.35)[1]],
    0.07,
    0.07,
    PAL.metalMid,
    'near',
  );

  // Computer Lab timber double doors on the NW wall
  for (const s of [4.2, 10.6]) {
    const [dx, dz] = W(LOBBY_T0 + 0.16, s);
    b.box([dx, yFloor, dz], [0.1, 2.35, 1.9], PAL.timber, { yaw: YAW_FACE, reach: 'near' });
    b.box([dx, yFloor + 2.48, dz], [0.1, 0.42, 2.0], PAL.whiteWall, { yaw: YAW_FACE, reach: 'near' });
    b.box([dx, yFloor + 2.44, dz], [0.12, 0.07, 2.0], PAL.nusOrange, { yaw: YAW_FACE, reach: 'near' });
  }

  // NUS Computing Gallery: dark banner with NUS orange rule + 3 display walls + 2 display cases + Then & Now desks
  const [bx, bz] = W(-10.8, backS - 0.08);
  b.box([bx, yFloor + 2.75, bz], [6.2, 0.85, 0.1], PAL.signDark, { yaw: YAW_FACE, reach: 'near' });
  b.box([bx, yFloor + 2.68, bz], [6.2, 0.1, 0.12], PAL.nusOrange, { yaw: YAW_FACE, reach: 'near' });
  b.text('COMPUTING GALLERY', {
    at: [W(-13.4, backS - 0.16)[0], yFloor + 3.04, W(-13.4, backS - 0.16)[1]],
    along: [UX, UZ],
    height: 0.24,
    surface: PAL.signWhite,
    font: 'helvetiker_bold',
    reach: 'near',
  });

  for (const [pt, ps] of [
    [-12.2, 10.4],
    [-8.6, 10.4],
    [2.6, 9.8],
  ] as const) {
    const [px, pz] = W(pt, ps);
    b.box([px, yFloor, pz], [3.2, 2.55, 0.22], PAL.offWhite, { yaw: YAW_FACE, collide: true, reach: 'near' });
    b.box([px, yFloor + 2.45, pz], [3.2, 0.12, 0.24], PAL.nusNavy, { yaw: YAW_FACE, reach: 'near' });
    b.box([px, yFloor, pz], [3.3, 0.14, 0.3], PAL.metalDark, { yaw: YAW_FACE, reach: 'near' });
  }

  for (const ct of [-12.2, -8.6]) {
    const [px, pz] = W(ct, 8.0);
    b.box([px, yFloor, pz], [1.3, 0.9, 0.8], PAL.whiteWall, { yaw: YAW_FACE, collide: true, reach: 'near' });
    b.box([px, yFloor + 0.9, pz], [1.26, 0.55, 0.76], PAL.glassClear, { yaw: YAW_FACE, reach: 'near' });
  }

  for (const [dt, now] of [
    [1.2, false],
    [3.6, true],
  ] as const) {
    const ds = 6.2;
    const [px, pz] = W(dt, ds);
    b.box([px, yFloor + 0.72, pz], [1.4, 0.06, 0.72], now ? PAL.whiteWall : PAL.timber, { yaw: YAW_FACE, collide: true, reach: 'near' });
    b.box([px, yFloor, pz], [1.2, 0.72, 0.55], now ? PAL.metalMid : PAL.metalDark, { yaw: YAW_FACE, reach: 'near' });
    if (!now) {
      b.box([px, yFloor + 0.78, pz], [0.42, 0.36, 0.42], PAL.offWhite, { yaw: YAW_FACE, reach: 'near' });
    } else {
      b.box([px, yFloor + 0.78, pz], [0.36, 0.24, 0.18], PAL.metalDark, { yaw: YAW_FACE, reach: 'near' });
    }
    const [chx, chz] = W(dt, ds - 0.65);
    b.box([chx, yFloor, chz], [0.48, 0.48, 0.48], now ? PAL.metalDark : PAL.timber, { yaw: YAW_FACE, reach: 'near' });
  }

  // Ceiling LED troffer light panels
  for (let t = LOBBY_T0 + 2.2; t < LOBBY_T1 - 1.5; t += 4.0) {
    for (let s = 2.2; s < LOBBY_DEPTH - 2.0; s += 3.6) {
      const [lx, lz] = W(t, s);
      b.box([lx, ceil - 0.06, lz], [2.2, 0.06, 0.55], PAL.signWhite, { yaw: YAW_FACE, reach: 'near' });
    }
  }
}
