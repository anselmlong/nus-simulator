import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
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
 * Synthesizes:
 * - com1-01.jpg, com1-02.jpg, com1-03.jpg, com2-04.jpg: dramatic cantilevered reflective green-glass
 *   entrance box on 6 dark-teal tubular steel outrigger struts over a speckled pink-brown granite
 *   monumental portal frame with gently arched lintel, bold white `NUS School of Computing` lettering,
 *   recessed double-height glazed lobby with cream square columns and teal mullions, and 3-4 storey
 *   warm cream/pinkish-beige academic wings with signature sloped teal-blue glass window awnings on
 *   twin diagonal tie-rods.
 * - fass/as6-lt14-15-01.jpg (2023): confirms north flank keeps salmon/beige render & sloped teal awnings.
 * - old-src/src/landmarks/com1.ts: walk-in Level 1 lobby carved behind the SW Computing Drive face
 *   (open main sliding doors, tiled floor, lifts, Level 2 stair, computer lab doors, and the 3-section
 *   NUS Computing Gallery with display panels, glass cases, and "Then & Now" student desks).
 */

const ID = 'w54619721';

// SW Computing Drive face frame (from old-src/src/landmarks/com1.ts):
// Origin A = (-301.09, 199.57) [NW end of straight face], +t runs SE toward (-278.2, 227.8),
// +s runs NE (inward into COM1).
const AX = -301.09;
const AZ = 199.57;
const UX = 0.63;
const UZ = 0.777;
const NX = 0.777;
const NZ = -0.63;
const LOBBY_T0 = 7.5;
const LOBBY_T1 = 31.5;
const LOBBY_DEPTH = 14.5;
const DOOR_T = 18.0;
const DOOR_W = 3.4;

const W = (t: number, s: number): P2 => [AX + UX * t + NX * s, AZ + UZ * t + NZ * s];
const YAW_FACE = Math.atan2(UZ, UX);

export default defineBuilding({
  id: 'soc-com1',
  replaces: [ID],
  sources: [
    'dossiers/soc/com1-01.jpg: cantilevered green-glass box, speckled pink-brown granite portal, cream wing with sloped teal window awnings',
    'dossiers/soc/com1-02.jpg: `NUS School of Computing` white signage on glass box, 6 teal outrigger struts, double-height glazed lobby & stairs',
    'dossiers/soc/com1-03.jpg: Computing Drive approach, arched granite lintel underside, brick drop-off strip, AS6 behind',
    'dossiers/soc/com2-04.jpg: 3-storey cream/beige structural bays & sloped teal glass awnings',
    'dossiers/fass/as6-lt14-15-01.jpg: 2023 north flank confirming unchanged pinkish-beige render & teal window awnings',
    'old-src/src/landmarks/com1.ts: walk-in Level 1 lobby & NUS Computing Gallery (3 sections, lifts, L2 stair, lab doors)',
    'OSM w54619721 footprint (4 storeys / 16.0 m)',
  ],
  guesses: [
    'east rear courtyard facade facing COM3 repeats the cream rendered structural bay & teal awning rhythm',
    'exact interior layout of the Computing Gallery display panels, cases, and student desks ported from old com1.ts',
    'flat roof deck with standard rooftop plant enclosures',
  ],
  grades: [
    // Level ground smoothly inside the walk-in lobby so the terrain never pokes through the lobby tile floor
    {
      ring: clean([W(LOBBY_T0 - 1, -1.5), W(LOBBY_T1 + 1, -1.5), W(LOBBY_T1 + 1, LOBBY_DEPTH + 1), W(LOBBY_T0 - 1, LOBBY_DEPTH + 1)]),
      y: 28.45,
      falloff: 3.5,
    },
  ],
  paving: [
    // Brick-paved drop-off apron in front of COM1 main entrance along Computing Drive (com1-01.jpg, com1-03.jpg)
    clean([W(4, -0.5), W(34, -0.5), W(34, -4.5), W(4, -4.5)]),
  ],
  clearTrees: [
    clean([W(2, -7), W(35, -7), W(35, 16), W(2, 16)]),
  ],
  build(b, site) {
    const def = site.def(ID);
    const fp = clean(def.poly);
    const g = groundRange(site, fp);

    // Computing Drive sits around 28.3-28.9 m along the main entrance; east side drops to 22.3 m.
    const yBase = g.min - 2.0; // 20.3 m (seated below downhill east ground)
    const yFloor = 28.65; // Walk-in Level 1 lobby floor datum
    const floorH = 3.85;
    const yL2 = yFloor + floorH; // 32.50 m
    const yTop = yFloor + 4 * floorH; // 44.05 m (4 storeys above Computing Drive; ~21.7 m above low east valley)
    const parapet = 1.0;

    // --- 1. Split COM1 ground level around the walk-in Level 1 lobby carve ---
    // Lobby rectangle in local (t, s): t in [LOBBY_T0, LOBBY_T1], s in [0, LOBBY_DEPTH].
    // Keep outer solid mass below yFloor (downhill basement/plinth) and above yL2 (full upper floors).
    const lobbyRing = clean([
      W(LOBBY_T0, -0.1),
      W(LOBBY_T1, -0.1),
      W(LOBBY_T1, LOBBY_DEPTH),
      W(LOBBY_T0, LOBBY_DEPTH),
    ]);

    // Foundation / downhill basement below yFloor across full footprint (forms solid basement facing COM3)
    const basementRecipe: FacadeRecipe = {
      kind: 'punched',
      wall: PAL.com1Cream,
      glass: PAL.glassDark,
      bay: 3.8,
      open: 0.56,
      sill: 0.9,
      head: 2.6,
      reveal: 0.35,
      mullion: { width: 0.06, depth: 0.05, surface: PAL.com1MullionTeal },
    };
    b.storeys(fp, { y0: yBase, floors: 2, floorH: (yFloor - yBase) / 2, base: yBase - 1.0 }, basementRecipe);

    // Carve Level 1 (yFloor .. yL2): split fp into 3 solid exterior pieces outside the lobby carve
    const pieceNW = clipHalfPlane(fp, W(LOBBY_T0, 0), [-UX, -UZ]);
    const pieceSE = clipHalfPlane(fp, W(LOBBY_T1, 0), [UX, UZ]);
    const midBand = clipHalfPlane(clipHalfPlane(fp, W(LOBBY_T0, 0), [UX, UZ]), W(LOBBY_T1, 0), [-UX, -UZ]);
    const pieceBack = clipHalfPlane(midBand, W(LOBBY_T0, LOBBY_DEPTH), [NX, NZ]);

    const mainRecipe: FacadeRecipe = {
      kind: 'punched',
      wall: PAL.com1Cream,
      glass: PAL.glassDark,
      bay: 3.8,
      open: 0.62,
      sill: 0.95,
      head: 2.75,
      reveal: 0.42,
      mullion: { width: 0.07, depth: 0.06, surface: PAL.com1MullionTeal },
      fins: { every: 1, depth: 0.32, width: 0.48, surface: PAL.com1Cream },
      ledge: { depth: 0.25, thick: 0.22, at: 0.0, surface: PAL.com1Cream },
    };

    for (const piece of [pieceNW, pieceSE, pieceBack]) {
      if (piece.length >= 3) {
        b.storeys(piece, { y0: yFloor, floors: 1, floorH }, mainRecipe);
      }
    }

    // Upper storeys (Levels 2-4, yL2 .. yTop) across full footprint — keep warm cream masonry
    // + paired recessed windows on ALL sides (including COM1's right wing in com1-01.jpg!).
    // The recessed glazed foyer & narrow glass bay right of the granite pier are overlaid below.
    b.storeys(fp, { y0: yL2, floors: 3, floorH, parapet }, mainRecipe);
    b.roof(fp, yTop, parapet, PAL.roofDeck, PAL.com1Cream);
    b.roofPlant(fp, yTop, PAL.metalMid);

    // --- 2. Signature sloped teal-blue glass window awnings on twin tie-rods (com1-01.jpg, com2-04.jpg, as6-lt14-15-01.jpg) ---
    for (let i = 0; i < fp.length; i++) {
      const a = fp[i];
      const c = fp[(i + 1) % fp.length];
      const L = dist2(a, c);
      if (L < 8) continue;
      const n = edgeNormal(a, c);
      const isMainEntryEdge = n[0] < -0.6 && n[1] > 0.45 && L > 30;
      const tVec: P2 = [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
      const bay = 3.8;
      const nBays = Math.max(1, Math.floor((L - 1.2) / bay));
      for (let fl = 0; fl < 3; fl++) {
        const yHead = yFloor + fl * floorH + 2.8;
        for (let k = 0; k < nBays; k++) {
          const uMid = 0.6 + (k + 0.5) * ((L - 1.2) / nBays);
          // On the main SW entrance face, skip awnings behind the cantilevered glass box & adjacent glass bay
          if (isMainEntryEdge) {
            const pMid: P2 = [a[0] + tVec[0] * uMid, a[1] + tVec[1] * uMid];
            const tPos = (pMid[0] - AX) * UX + (pMid[1] - AZ) * UZ;
            if (tPos > 5.0 && tPos < 27.2) continue;
          }
          addTealAwning(b, a, c, uMid - 1.45, uMid + 1.45, yHead);
        }
      }
    }

    // --- 3. Iconic Cantilevered Green-Glass Entrance Box & Granite Portal Frame (com1-01/02/03.jpg) ---
    // Spans t = 7.5 .. 22.8 along the SW Computing Drive face, right over the double-height entrance lobby.
    const boxT0 = 7.5;
    const boxT1 = 22.8;
    const granW = 1.55;
    const yPortalTop = yFloor + 6.35; // Top of speckled pink-brown granite lintel beam (~2 storeys)
    const yBoxBot = yFloor + 6.45; // Hanging glass screen starts cleanly above the granite lintel & struts (com1-02.jpg!)
    const yBoxTop = yFloor + 12.65; // Top edge of suspended glass box (~6.2 m tall)
    const proj = 3.5; // Cantilever projection forward of the facade

    // Right (SE) monumental pink-brown granite corner pier (full 3-storey vertical pier in com1-01.jpg!)
    const rightPier = clean([
      W(boxT1 - granW * 0.45, -proj + 0.35),
      W(boxT1 + granW * 0.65, -proj + 0.35),
      W(boxT1 + granW * 0.65, 0.3),
      W(boxT1 - granW * 0.45, 0.3),
    ]);
    b.prism(rightPier, yFloor - 0.8, yBoxTop + 0.35, PAL.com1Granite, { reach: 'always', collide: true });

    // Left (NW) granite portal pier supporting the lintel
    const leftPier = clean([
      W(boxT0 - 0.3, -1.65),
      W(boxT0 + 0.95, -1.65),
      W(boxT0 + 0.95, 0.3),
      W(boxT0 - 0.3, 0.3),
    ]);
    b.prism(leftPier, yFloor - 0.8, yPortalTop + 0.1, PAL.com1Granite, { reach: 'always', collide: true });

    // Granite portal lintel beam spanning between left & right piers with arched underside (com1-01.jpg, com1-03.jpg)
    const archSegs = 8;
    for (let i = 0; i < archSegs; i++) {
      const ta = lerp(boxT0 + 0.9, boxT1 - granW * 0.4, i / archSegs);
      const tb = lerp(boxT0 + 0.9, boxT1 - granW * 0.4, (i + 1) / archSegs);
      const frac = (i + 0.5) / archSegs;
      const archLift = Math.sin(frac * Math.PI) * 0.95;
      const segRing = clean([W(ta, -1.6), W(tb, -1.6), W(tb, -0.35), W(ta, -0.35)]);
      b.prism(segRing, yPortalTop - 1.6 + archLift, yPortalTop, PAL.com1Granite, {
        bottom: PAL.com1GraniteDark,
        reach: 'always',
        collide: false,
      });
    }

    // Recessed Level 2 glazing right behind the arched granite lintel (double-height foyer, com1-02.jpg)
    b.glazing([W(boxT1 - granW * 0.45, -0.05), W(boxT0 + 0.95, -0.05)], {
      y0: yL2,
      y1: yPortalTop + 0.6,
      bay: 1.8,
      glass: PAL.com1GlassBox,
      mullion: { width: 0.08, depth: 0.08, surface: PAL.com1MullionTeal },
      transoms: [yL2 + 1.5],
      collide: false,
    });
    // Single recessed 3-storey vertical green-glass curtain bay immediately right of the granite corner pier (com1-01.jpg!)
    const slotT0 = boxT1 + granW * 0.65;
    const slotT1 = slotT0 + 3.6;
    b.glazing([W(slotT1, -0.25), W(slotT0, -0.25)], {
      y0: yFloor,
      y1: yBoxTop + 0.2,
      bay: 1.8,
      glass: PAL.com1GlassBox,
      mullion: { width: 0.06, depth: 0.06, surface: PAL.com1MullionTeal },
      transoms: [yL2, yL2 + floorH, yL2 + 2 * floorH],
      collide: false,
    });

    // 6 dark-teal tubular steel outrigger struts projecting cleanly forward from the granite lintel below the glass box (com1-02.jpg)
    for (let i = 0; i < 6; i++) {
      const st = lerp(boxT0 + 1.1, boxT1 - 1.4, i / 5);
      const pBack = W(st, -1.1);
      const pFront = W(st, -proj - 0.15);
      strut(b, [pBack[0], yPortalTop - 0.35, pBack[1]], [pFront[0], yPortalTop - 0.35, pFront[1]], 0.18, 0.18, PAL.com1MullionTeal, 'always');
      // Vertical steel hanger struts rising inside the glass box
      const pMid = W(st, -proj + 0.4);
      strut(b, [pMid[0], yPortalTop - 0.35, pMid[1]], [pMid[0], yBoxTop - 0.2, pMid[1]], 0.14, 0.14, PAL.com1MullionTeal, 'mid');
    }

    // Cantilevered green-tinted frameless glass box: front curtain wall, left/right returns & roof cap
    const boxFront: P2[] = [W(boxT1 - 0.45, -proj), W(boxT0 - 1.2, -proj)];
    const boxLeft: P2[] = [W(boxT0 - 1.2, -proj), W(boxT0 - 1.2, 0.1)];
    const boxRight: P2[] = [W(boxT1 - 0.45, 0.1), W(boxT1 - 0.45, -proj)];
    b.glazing(boxFront, {
      y0: yBoxBot,
      y1: yBoxTop,
      bay: 1.65,
      glass: PAL.com1GlassBox,
      mullion: { width: 0.04, depth: 0.04, surface: PAL.com1MullionTeal },
      transoms: [yBoxBot + 2.05, yBoxBot + 4.1],
      collide: false,
    });
    b.glazing(boxLeft, {
      y0: yBoxBot,
      y1: yBoxTop,
      bay: 1.7,
      glass: PAL.com1GlassBox,
      mullion: { width: 0.04, depth: 0.04, surface: PAL.com1MullionTeal },
      transoms: [yBoxBot + 2.05, yBoxBot + 4.1],
      collide: false,
    });
    b.glazing(boxRight, {
      y0: yBoxBot,
      y1: yBoxTop,
      bay: 1.7,
      glass: PAL.com1GlassBox,
      mullion: { width: 0.04, depth: 0.04, surface: PAL.com1MullionTeal },
      collide: false,
    });
    // Top roof cap & slim bottom trim of the cantilevered box (leaving the granite lintel & 6 struts unobstructed below!)
    const boxCap = clean([W(boxT0 - 1.2, -proj), W(boxT1 - 0.45, -proj), W(boxT1 - 0.45, 0.1), W(boxT0 - 1.2, 0.1)]);
    b.prism(boxCap, yBoxTop - 0.1, yBoxTop + 0.12, PAL.com1MullionTeal, { top: PAL.roofDeck, collide: false });

    // Signature white raised lettering `NUS School of Computing` cleanly inside the lower face of the cantilevered glass box!
    wallText(b, boxFront[0], boxFront[1], 'NUS School of Computing', {
      fromLeft: 1.5,
      y: yBoxBot + 0.72,
      height: 0.48,
      out: 0.12,
      surface: PAL.signWhite,
      font: 'helvetiker_bold',
      reach: 'far',
    });

    // Recessed glazed foyer wall + cream square lobby piers along s = 0 (com1-02.jpg)
    // Open sliding glass main entrance gap at t = DOOR_T - DOOR_W/2 .. DOOR_T + DOOR_W/2!
    const yHead = yFloor + 2.75;
    for (const pt of [LOBBY_T0 + 0.5, DOOR_T - DOOR_W / 2 - 2.6, DOOR_T - DOOR_W / 2 - 0.35, DOOR_T + DOOR_W / 2 + 0.35, DOOR_T + DOOR_W / 2 + 3.4, LOBBY_T1 - 0.5]) {
      const [px, pz] = W(pt, 0.1);
      b.box([px, yFloor, pz], [0.58, yL2 - yFloor, 0.58], PAL.com1Cream, { yaw: YAW_FACE, collide: true, reach: 'mid' });
    }
    // Horizontal cream transom beam above L1 lobby doors
    wallBox(b, W(LOBBY_T1, 0), W(LOBBY_T0, 0), 0, LOBBY_T1 - LOBBY_T0, yL2 - 0.55, yL2 + 0.1, -0.35, 0.35, PAL.com1Cream, 'mid');
    // Left glazing segment (NW of open door)
    b.glazing([W(DOOR_T - DOOR_W / 2, 0.05), W(LOBBY_T0 + 0.5, 0.05)], {
      y0: yFloor,
      y1: yL2 - 0.55,
      bay: 1.45,
      glass: PAL.glassClear,
      mullion: { width: 0.07, depth: 0.08, surface: PAL.com1MullionTeal },
      transoms: [yHead],
      collide: true,
    });
    // Right glazing segment (SE of open door)
    b.glazing([W(LOBBY_T1 - 0.5, 0.05), W(DOOR_T + DOOR_W / 2, 0.05)], {
      y0: yFloor,
      y1: yL2 - 0.55,
      bay: 1.45,
      glass: PAL.glassClear,
      mullion: { width: 0.07, depth: 0.08, surface: PAL.com1MullionTeal },
      transoms: [yHead],
      collide: true,
    });
    // Transom glass above the OPEN doorway (no collider blocking entry!)
    b.glazing([W(DOOR_T + DOOR_W / 2, 0.05), W(DOOR_T - DOOR_W / 2, 0.05)], {
      y0: yHead,
      y1: yL2 - 0.55,
      bay: 1.7,
      glass: PAL.glassClear,
      mullion: { width: 0.07, depth: 0.07, surface: PAL.com1MullionTeal },
      collide: false,
    });
    // Door frame jambs & open sliding leaves parked to either side + entrance mat
    for (const sd of [-1, 1]) {
      const [jx, jz] = W(DOOR_T + sd * (DOOR_W / 2), 0.05);
      b.box([jx, yFloor, jz], [0.12, yHead - yFloor, 0.18], PAL.metalDark, { yaw: YAW_FACE, reach: 'near' });
    }
    const [mx, mz] = W(DOOR_T, 1.0);
    b.box([mx, yFloor, mz], [DOOR_W, 0.06, 1.6], PAL.metalDark, { yaw: YAW_FACE, reach: 'near' });
    // Gentle entry steps from Computing Drive apron up to lobby floor
    const gApron = site.ground(...W(DOOR_T, -2.2));
    if (yFloor - gApron > 0.12) {
      b.stairs(W(DOOR_T, -2.2), W(DOOR_T, -0.15), DOOR_W + 1.8, gApron, yFloor, PAL.tileLobby);
    }

    // --- 4. WALK-IN COM1 LEVEL 1 LOBBY & COMPUTING GALLERY INTERIOR (ported from old com1.ts) ---
    buildCom1LobbyInterior(b, lobbyRing, yFloor, yL2);

    // --- 5. Low green shrub median bed in front of COM1 entrance (com1-02.jpg, com1-03.jpg) ---
    const bed = clean([W(7, -3.5), W(24, -3.5), W(24, -5.2), W(7, -5.2)]);
    b.planting(bed, { size: 0.75, density: 1.4 });
  },
});

/** Sloped teal-blue glass window awning on twin diagonal tie-rods (com1-01.jpg, com2-04.jpg). */
function addTealAwning(b: Builder, a: P2, c: P2, u0: number, u1: number, yTop: number) {
  const L = dist2(a, c);
  if (L < 1e-3 || u1 - u0 < 0.5) return;
  const t: P2 = [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
  const n = edgeNormal(a, c);
  const proj = 0.85;
  const drop = 0.32;
  const pt = (u: number, out: number, y: number): P3 => [a[0] + t[0] * u + n[0] * out, y, a[1] + t[1] * u + n[1] * out];
  const p0 = pt(u0, 0.04, yTop);
  const p1 = pt(u1, 0.04, yTop);
  const p2 = pt(u1, proj, yTop - drop);
  const p3 = pt(u0, proj, yTop - drop);
  const ny = proj / Math.hypot(proj, drop);
  const no = drop / Math.hypot(proj, drop);
  const N: P3 = [n[0] * no, ny, n[1] * no];
  b.face([p0, p1, p2, p3], N, PAL.com1AwningTeal, 'mid');
  b.face([p3, p2, p1, p0], [-N[0], -N[1], -N[2]], PAL.com1MullionTeal, 'near');
  // Twin diagonal steel tie-rods anchored to wall above
  for (const ru of [u0 + 0.25, u1 - 0.25]) {
    strut(b, pt(ru, 0.05, yTop + 0.55), pt(ru, proj - 0.1, yTop - drop + 0.04), 0.05, 0.05, PAL.com1MullionTeal, 'near');
  }
}

/** Walk-in COM1 Level 1 Lobby & Computing Gallery interior (ported from old-src/src/landmarks/com1.ts). */
function buildCom1LobbyInterior(b: Builder, lobbyRing: P2[], yFloor: number, yCeil: number) {
  const ceil = yCeil - 0.15;
  const roomH = ceil - yFloor;

  // Walkable tiled floor slab & acoustic ceiling soffit
  b.prism(lobbyRing, yFloor - 0.25, yFloor, PAL.tileLobby, { top: PAL.tileLobby, collide: false, occlude: false, reach: 'mid' });
  b.floor(lobbyRing, yFloor);
  b.prism(lobbyRing, ceil, yCeil, PAL.offWhite, { bottom: PAL.whiteWall, collide: false, occlude: false, reach: 'mid' });

  // Painted interior partition walls with dark skirting on the 3 carved sides (NW, back NE, SE)
  const backA = W(LOBBY_T1, LOBBY_DEPTH - 0.06);
  const backB = W(LOBBY_T0, LOBBY_DEPTH - 0.06);
  wallBox(b, backA, backB, 0, LOBBY_T1 - LOBBY_T0, yFloor, ceil, -0.08, 0.08, PAL.offWhite, 'mid', true);
  const nwA = W(LOBBY_T0 + 0.06, LOBBY_DEPTH);
  const nwB = W(LOBBY_T0 + 0.06, 0);
  wallBox(b, nwA, nwB, 0, LOBBY_DEPTH, yFloor, ceil, -0.08, 0.08, PAL.offWhite, 'mid', true);
  const seA = W(LOBBY_T1 - 0.06, 0);
  const seB = W(LOBBY_T1 - 0.06, LOBBY_DEPTH);
  wallBox(b, seA, seB, 0, LOBBY_DEPTH, yFloor, ceil, -0.08, 0.08, PAL.offWhite, 'mid', true);

  // Two interior structural columns flanking the entrance axis
  for (const ct of [DOOR_T - 4.2, DOOR_T + 4.2]) {
    const [cx, cz] = W(ct, 7.8);
    b.box([cx, yFloor, cz], [0.75, roomH, 0.75], PAL.whiteWall, { yaw: YAW_FACE, collide: true, reach: 'near' });
  }

  // Pair of stainless lifts on the back wall facing the entrance + LIFTS header sign
  const backS = LOBBY_DEPTH - 0.16;
  for (const lt of [DOOR_T - 1.35, DOOR_T + 1.35]) {
    const [lx, lz] = W(lt, backS);
    b.box([lx, yFloor, lz], [1.55, 2.45, 0.14], PAL.metalMid, { yaw: YAW_FACE, reach: 'near' });
    const [dx, dz] = W(lt, backS - 0.06);
    b.box([dx, yFloor, dz], [1.15, 2.25, 0.08], PAL.metalLight, { yaw: YAW_FACE, reach: 'near' });
  }
  // Orange-accented LIFTS sign above the elevator bank
  const [lsx, lsz] = W(DOOR_T, backS - 0.1);
  b.box([lsx, yFloor + 2.6, lsz], [2.8, 0.55, 0.08], PAL.whiteWall, { yaw: YAW_FACE, reach: 'near' });
  b.box([lsx, yFloor + 2.55, lsz], [2.8, 0.08, 0.1], PAL.nusOrange, { yaw: YAW_FACE, reach: 'near' });
  b.text('LIFTS', {
    at: [W(DOOR_T - 0.7, backS - 0.16)[0], yFloor + 2.75, W(DOOR_T - 0.7, backS - 0.16)[1]],
    along: [UX, UZ],
    height: 0.24,
    surface: PAL.signDark,
    font: 'helvetiker_bold',
    reach: 'near',
  });

  // Interior stair to Level 2 along the back-right wall (rises toward +t) with glass balustrade
  const st0 = 23.6;
  const st1 = 30.6;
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

  // NUS Computing Gallery (opened May 2024): dark banner with NUS orange rule + 3 freestanding display walls + 2 display cases + "Then & Now" student desks
  const [bx, bz] = W(12.2, backS - 0.08);
  b.box([bx, yFloor + 2.75, bz], [6.6, 0.85, 0.1], PAL.signDark, { yaw: YAW_FACE, reach: 'near' });
  b.box([bx, yFloor + 2.68, bz], [6.6, 0.1, 0.12], PAL.nusOrange, { yaw: YAW_FACE, reach: 'near' });
  b.text('COMPUTING GALLERY', {
    at: [W(9.55, backS - 0.16)[0], yFloor + 3.04, W(9.55, backS - 0.16)[1]],
    along: [UX, UZ],
    height: 0.25,
    surface: PAL.signWhite,
    font: 'helvetiker_bold',
    reach: 'near',
  });

  // Three freestanding display walls (Innovations / Milestones / Desks Then & Now)
  for (const [pt, ps] of [
    [10.2, 10.4],
    [14.2, 10.4],
    [28.2, 9.8],
  ] as const) {
    const [px, pz] = W(pt, ps);
    b.box([px, yFloor, pz], [3.5, 2.55, 0.22], PAL.offWhite, { yaw: YAW_FACE, collide: true, reach: 'near' });
    b.box([px, yFloor + 2.45, pz], [3.5, 0.12, 0.24], PAL.nusNavy, { yaw: YAW_FACE, reach: 'near' });
    b.box([px, yFloor, pz], [3.6, 0.14, 0.3], PAL.metalDark, { yaw: YAW_FACE, reach: 'near' });
  }

  // Two glass display cases in front of sections 1 & 2
  for (const ct of [10.2, 14.2]) {
    const [px, pz] = W(ct, 8.1);
    b.box([px, yFloor, pz], [1.3, 0.9, 0.8], PAL.whiteWall, { yaw: YAW_FACE, collide: true, reach: 'near' });
    b.box([px, yFloor + 0.9, pz], [1.26, 0.55, 0.76], PAL.glassClear, { yaw: YAW_FACE, reach: 'near' });
  }

  // "Desks of a Computing Student — Then and Now" exhibit in front of section 3
  for (const [dt, now] of [
    [26.8, false],
    [29.4, true],
  ] as const) {
    const ds = 6.2;
    const [px, pz] = W(dt, ds);
    b.box([px, yFloor + 0.72, pz], [1.4, 0.06, 0.72], now ? PAL.whiteWall : PAL.timber, { yaw: YAW_FACE, collide: true, reach: 'near' });
    b.box([px, yFloor, pz], [1.2, 0.72, 0.55], now ? PAL.metalMid : PAL.metalDark, { yaw: YAW_FACE, reach: 'near' });
    // Vintage CRT (Then) vs modern laptop (Now)
    if (!now) {
      b.box([px, yFloor + 0.78, pz], [0.42, 0.36, 0.42], PAL.offWhite, { yaw: YAW_FACE, reach: 'near' });
    } else {
      b.box([px, yFloor + 0.78, pz], [0.36, 0.24, 0.18], PAL.metalDark, { yaw: YAW_FACE, reach: 'near' });
    }
    const [chx, chz] = W(dt, ds - 0.65);
    b.box([chx, yFloor, chz], [0.48, 0.48, 0.48], now ? PAL.metalDark : PAL.timber, { yaw: YAW_FACE, reach: 'near' });
  }

  // Ceiling LED troffer light panels
  for (let t = LOBBY_T0 + 2.4; t < LOBBY_T1 - 1.5; t += 4.2) {
    for (let s = 2.2; s < LOBBY_DEPTH - 2.0; s += 3.6) {
      const [lx, lz] = W(t, s);
      b.box([lx, ceil - 0.06, lz], [2.2, 0.06, 0.55], PAL.signWhite, { yaw: YAW_FACE, reach: 'near' });
    }
  }
}
