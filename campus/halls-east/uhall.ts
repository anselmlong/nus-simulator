import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  offset,
  type FacadeRecipe,
  type P2,
  type P3,
} from '../../bake/builder.ts';
import { PAL, circleRing, clipHalfPlane, framePt, frameRect, groundRange, strut, wallBox, wallText } from './kit.ts';

/**
 * University Hall: Lee Kong Chian Wing (w140087580) & Tan Chin Tuan Wing (w140087584).
 *
 * Local frame anchored on LKC Wing's NNE frontage facing Lower Kent Ridge Rd & drop-off loop:
 *   E = [198.5, -67.8] (Science Drive 4 corner, u = 0)
 *   W = [146.2, -86.6] (LKC/TCT junction, u = 55.6)
 *   u = East -> West along the main frontage (unit)
 *   d = Inward (SSW) from the frontage into the hillside (unit)
 *
 * OSM driveway w744601571 / w546382554 / w744601570 loops directly under LKC Wing between
 * u = 33.6..49.7 m, d = 0..17.3 m, confirming the 4-storey drive-through portal faces NNE
 * toward Lower Kent Ridge Rd (with the 6-storey east block on the left, the 2-storey projecting
 * glazed box on the right at the TCT step-out u = 55.9 d = -4.5, and the cylindrical silver
 * rooftop drum directly above TCT Wing near the junction).
 */
const E: P2 = [198.5, -67.8];
const W: P2 = [146.2, -86.6];
const FRONT_L = dist2(E, W);
const U: P2 = [(W[0] - E[0]) / FRONT_L, (W[1] - E[1]) / FRONT_L];
const OUT: P2 = edgeNormal(W, E); // NNE outward normal
const IN: P2 = [-OUT[0], -OUT[1]]; // SSW inward into building

const pt = (u: number, d: number): P2 => framePt(E, U, IN, u, d);
const rect = (u0: number, u1: number, d0: number, d1: number): P2[] => frameRect(E, U, IN, u0, u1, d0, d1);

const DATUM = 20.4; // flat drop-off cobblestone court & portal floor
const L1_H = 4.6;
const FLOOR_H = 3.6;
const PORTAL_TOP = DATUM + L1_H + 2 * FLOOR_H + 1.8; // 34.0 m (~13.6 m clear opening)
const BRIDGE_TOP = PORTAL_TOP + 5.6; // 39.6 m (granite sign beam + L5 ribbon + parapet)
const EAST_TOP = BRIDGE_TOP + 5.0; // 44.6 m (taller 6-storey east corner block)

const GRANITE_RIBBON: FacadeRecipe = {
  kind: 'ribbon',
  wall: PAL.granite,
  spandrel: PAL.granite,
  glass: PAL.uhallGlass,
  bay: 1.45,
  sill: 1.0,
  head: 2.65,
  reveal: 0.3,
  endPier: 0.9,
  mullion: { width: 0.08, depth: 0.1, surface: PAL.uhallFrame },
  fins: { every: 4, depth: 0.08, width: 0.9, surface: PAL.granite },
};

const GROUND_STOREFRONT: FacadeRecipe = {
  kind: 'curtain',
  wall: PAL.granite,
  spandrel: PAL.graniteMid,
  glass: PAL.uhallGlassDeep,
  bay: 2.2,
  sill: 0.12,
  head: L1_H - 0.55,
  reveal: 0.12,
  endPier: 0.6,
  mullion: { width: 0.07, depth: 0.12, surface: PAL.uhallFrame },
};

/**
 * KartaView 1872648777 (2023-03-09) shows the open stair w546382550 running down the TCT Wing's west corner along its
 * SSW (hillside) wall, from a road-level landing by a glazed door to the U stair w459364016. OSM draws that flight
 * ~3.3 m inside footprint w140087584, so the wall stands behind it: cut the corner back to the flight's inner edge
 * (4.4 m in from the OSM SSW face, 13.5 m along it from the west corner). Both sizes are read off one panorama and
 * the OSM line (low confidence).
 */
const TCT_W_CORNER: P2 = [83.48, -50.87];
/** Unit vectors from that corner along the OSM SSW face and up the WNW face (both straight there). */
const TCT_SSW: P2 = [0.851, 0.525];
const TCT_WNW: P2 = [0.526, -0.851];
const NOTCH_ALONG = 13.5;
const NOTCH_IN = 4.4;
function notchStairCorner(poly: P2[]): P2[] {
  const n = poly.length,
    i = poly.findIndex((p) => dist2(p, TCT_W_CORNER) < 0.5);
  if (i < 0 || n < 4) return poly;
  const c = poly[i],
    q1: P2 = [c[0] + TCT_SSW[0] * NOTCH_ALONG, c[1] + TCT_SSW[1] * NOTCH_ALONG],
    q3: P2 = [c[0] + TCT_WNW[0] * NOTCH_IN, c[1] + TCT_WNW[1] * NOTCH_IN],
    q2: P2 = [q1[0] + TCT_WNW[0] * NOTCH_IN, q1[1] + TCT_WNW[1] * NOTCH_IN],
    prev = poly[(i - 1 + n) % n],
    prevOnSsw = (prev[0] - c[0]) * TCT_SSW[0] + (prev[1] - c[1]) * TCT_SSW[1] > 0,
    notch = prevOnSsw ? [q1, q2, q3] : [q3, q2, q1],
    // a vertex on either face that the notch takes in (OSM: one at 12.6 m along the SSW face, one at 3.2 m up the WNW)
    within = (p: P2) => {
      const u = (p[0] - c[0]) * TCT_SSW[0] + (p[1] - c[1]) * TCT_SSW[1],
        v = (p[0] - c[0]) * TCT_WNW[0] + (p[1] - c[1]) * TCT_WNW[1];
      return u > -0.1 && u < NOTCH_ALONG && v > -0.1 && v < NOTCH_IN;
    },
    out: P2[] = [];
  let k = i;
  while (within(poly[(k - 1 + n) % n]) && (k - 1 + n) % n !== i) k = (k - 1 + n) % n;
  // walk once round from the vertex after the notched run, then put the notch where the run was
  let j = k;
  while (within(poly[j])) j = (j + 1) % n;
  for (let m = 0, x = j; m < n; m++, x = (x + 1) % n) if (!within(poly[x])) out.push(poly[x]);
  return [...out, ...notch];
}

export default defineBuilding({
  id: 'halls-east-uhall',
  replaces: ['w140087580', 'w140087584'],
  sources: [
    'dossiers/uhall/uhall-01.jpg: LKC Wing NNE front, 6-storey east corner with double-height windows, portal, 2-storey glazed box, flagpoles, monument',
    'dossiers/uhall/uhall-02.jpg: portal dark waffle ceiling, UNIVERSITY HALL sign, recessed glass skybridge & 4-storey lift shaft',
    'dossiers/uhall/uhall-03.jpg: rooftop angled steel-louvre pergola & cylindrical silver drum with radial louvre sunshade ring',
    'dossiers/uhall/uhall-04.jpg: portal beamed soffit, 2-storey corner glass box, Drop-Off Point sign',
    'dossiers/uhall/uhall-05.jpg: TCT Wing NW double-height colonnade, cantilevered canopy beam, planted roof terrace, rooftop drum, monument',
    'dossiers/uhall/uhall-06.jpg: portal interior, white helical spiral stair, cobblestone drop-off circle, right rain tree',
    'dossiers/uhall/uhall-07.jpg: granite cladding, double-height 2x2 corner windows, 3 brushed-steel flagpoles',
    'dossiers/uhall/s12-01.jpg: LKC Wing east flank ribbon windows along Science Drive 4',
    'dossiers/uhall/rva-uhall-tct-01.jpg: TCT Wing west flank ribbon windows & rooftop silver louvre screen',
    'OSM w140087580, w140087584 footprints and drop-off loop roads w744601570, w744601571, w546382554',
    'KartaView 1872648777, 1872648825 (2023-03-09, CC BY-SA): open stair w546382550 down the TCT Wing west corner',
  ],
  guesses: [
    'south hillside rear elevations facing Kent Ridge forest repeat the granite ribbon-window facade',
    'interior behind the glass lobby and skybridge is a dark glazed atrium core',
    'exact drum centre (u=61 m, d=14 m) and diameter (17.2 m) fitted from uhall-01..06 sightlines',
    'TCT Wing stepped terrace tree positions and sculpture form',
    'TCT Wing west-corner notch for stair w546382550: 13.5 m x 4.4 m from KartaView 1872648777 and the OSM stair line',
  ],
  grades: [
    {
      // Flatten the LKC Wing drop-off forecourt & drive-through portal floor so cars/walkers enter level
      ring: rect(24, 58, -14, 24),
      y: DATUM,
      falloff: 7,
    },
    {
      // Level TCT Wing NW drop-off apron & colonnade floor at ~17.7 m
      ring: rect(86, 106, -8, 38),
      y: 17.8,
      falloff: 7,
    },
  ],
  paving: [
    // Cobblestone drop-off circle & portal floor (uhall-06)
    rect(25, 57, -14, 24),
    // TCT Wing colonnade apron
    rect(86, 98, -6, 26),
  ],
  clearTrees: [
    // Keep the immediate NNE frontage & drop-off circle clear of random OSM trees; we plant the real right-side rain tree
    rect(-4, 96, -24, 8),
  ],
  build(b, site) {
    const lkcPoly = clean(site.def('w140087580').poly);
    const tctPoly = notchStairCorner(clean(site.def('w140087584').poly));
    const tctG = groundRange(site, tctPoly);

    // Portal opening along LKC Wing frontage: u = 28..53.5 m, d = 0..27 m (wide 25.5 m portal over driveway u=33.6..49.7)
    const P_U0 = 28.0;
    const P_U1 = 53.5;
    const P_D = 27.0;

    // -------------------------------------------------------------------------
    // 1. LKC WING LOWER MASSES (split around the 25.5 m through-portal)
    // -------------------------------------------------------------------------
    // 1a. East Block (left of portal: u = 0..28 m, full depth back to hillside)
    const eastLower = clipHalfPlane(lkcPoly, pt(P_U0, 0), [-U[0], -U[1]]);
    if (eastLower.length >= 3) {
      const eg = groundRange(site, eastLower);
      const base = eg.min - 2.0;
      // Recessed L1 glass ground floor along the NNE front (u = 0..27 m) behind round columns (uhall-01)
      b.storeys(eastLower, { y0: DATUM, floors: 1, floorH: L1_H, base }, (a, c) => {
        const n = edgeNormal(a, c);
        if (n[0] * OUT[0] + n[1] * OUT[1] > 0.7) return GROUND_STOREFRONT;
        return GRANITE_RIBBON;
      });
      // Round white columns outside the L1 frontage (uhall-01)
      for (let u = 2.0; u <= P_U0 - 2.0; u += 5.2) {
        const p = pt(u, 0.8);
        b.column(p[0], p[1], 0.34, DATUM - 0.5, DATUM + L1_H, PAL.whitePanel, 'mid');
      }
      // Levels 2..4 up to PORTAL_TOP (3 storeys of granite ribbon windows)
      const midH = (PORTAL_TOP - (DATUM + L1_H)) / 3;
      b.storeys(eastLower, { y0: DATUM + L1_H, floors: 3, floorH: midH }, GRANITE_RIBBON);
    }

    // 1b. Rear uphill mass behind the portal (d >= P_D, u = P_U0..55.6) & south rear of eastLower (d >= P_D, u = 0..P_U0)
    const eastRear = clipHalfPlane(eastLower, pt(0, P_D), IN);
    if (eastRear.length >= 3) {
      b.storeys(
        eastRear,
        { y0: PORTAL_TOP, floors: 1, floorH: BRIDGE_TOP - PORTAL_TOP, parapet: 0.45 },
        GRANITE_RIBBON,
      );
      b.roof(eastRear, BRIDGE_TOP, 0.45, PAL.roofDeck, PAL.granite);
    }
    const behindPortal = clipHalfPlane(
      clipHalfPlane(lkcPoly, pt(P_U0, 0), U),
      pt(0, P_D),
      IN,
    );
    if (behindPortal.length >= 3) {
      const bg = groundRange(site, behindPortal);
      const rearTop = DATUM + 11.8; // wooded hill shows between it and the soffit (uhall-02, uhall-06)
      const rearFloors = Math.max(4, Math.round((rearTop - DATUM) / FLOOR_H));
      b.storeys(
        behindPortal,
        { y0: DATUM, floors: rearFloors, floorH: (rearTop - DATUM) / rearFloors, base: bg.min - 2.0 },
        GRANITE_RIBBON,
      );
      b.roof(behindPortal, rearTop, 0.45, PAL.roofDeck, PAL.granite);
    }

    // 1c. Thin west pier of LKC Wing (u = 53.5..55.6 m) bridging seamlessly into TCT Wing
    const westPier = clipHalfPlane(lkcPoly, pt(P_U1, 0), U);
    if (westPier.length >= 3) {
      b.storeys(westPier, { y0: DATUM, floors: 3, floorH: (PORTAL_TOP - DATUM) / 3, base: DATUM - 2.0 }, GRANITE_RIBBON);
    }

    // -------------------------------------------------------------------------
    // 2. LKC WING LEVEL 5 BRIDGE & TALLER 6-STOREY EAST CORNER BLOCK
    // -------------------------------------------------------------------------
    // Level 5 bridge spans across the front strip (u = 0..55.6, d = 0..P_D) over the portal
    const frontBridge = clipHalfPlane(lkcPoly, pt(0, P_D + 1.0), OUT);
    if (frontBridge.length >= 3) {
      // Solid granite sign fascia band below the L5 ribbon windows (PORTAL_TOP .. PORTAL_TOP + 2.2 m)
      b.prism(frontBridge, PORTAL_TOP, PORTAL_TOP + 2.2, PAL.granite, {
        bottom: PAL.uhallSoffit,
        top: false,
      });
      // L5 ribbon windows + granite parapet (PORTAL_TOP + 2.2 .. BRIDGE_TOP)
      b.storeys(
        frontBridge,
        { y0: PORTAL_TOP + 2.2, floors: 1, floorH: 2.3, parapet: BRIDGE_TOP - (PORTAL_TOP + 4.5) },
        {
          ...GRANITE_RIBBON,
          sill: 0.15,
          head: 1.95,
          endPier: 0.8,
        },
      );
      b.roof(frontBridge, BRIDGE_TOP, 0.45, PAL.roofDeck, PAL.granite);
    }

    // Taller 6-storey East Corner Mass (u = 0..21.5 m, d = 0..42 m) rising to EAST_TOP (uhall-01, uhall-07)
    const eastCrown = clipHalfPlane(
      clipHalfPlane(lkcPoly, pt(21.5, 0), [-U[0], -U[1]]),
      pt(0, 42),
      OUT,
    );
    if (eastCrown.length >= 3) {
      // Solid granite L6 box
      b.prism(eastCrown, BRIDGE_TOP - 0.1, EAST_TOP, PAL.granite, { top: PAL.roofDeck, bottom: false });
      b.roof(eastCrown, EAST_TOP, 0.6, PAL.roofDeck, PAL.granite);

      // Iconic pair of double-height square corner windows (2x2 mullions) on the NNE face (uhall-01, uhall-07)
      const fA = pt(21.5, 0);
      const fB = pt(0, 0); // outward edgeNormal(fA, fB) = OUT (NNE)
      for (const [u0, u1] of [
        [2.2, 5.5],
        [6.5, 9.8],
      ] as const) {
        const y0 = BRIDGE_TOP - 1.2;
        const y1 = EAST_TOP - 0.85;
        // Dark frame backing + glass + 2x2 mullions
        wallBox(b, fA, fB, u0, u1, y0, y1, -0.02, 0.12, PAL.uhallFrame, 'far');
        wallBox(b, fA, fB, u0 + 0.12, u1 - 0.12, y0 + 0.12, y1 - 0.12, 0.04, 0.16, PAL.uhallGlass, 'far');
        // Central vertical & horizontal mullions
        const um = (u0 + u1) / 2;
        const ym = (y0 + y1) / 2;
        wallBox(b, fA, fB, um - 0.05, um + 0.05, y0, y1, 0.1, 0.2, PAL.uhallFrame, 'near');
        wallBox(b, fA, fB, u0, u1, ym - 0.05, ym + 0.05, 0.1, 0.2, PAL.uhallFrame, 'near');
      }
    }

    // -------------------------------------------------------------------------
    // 3. PORTAL SOFFIT, "UNIVERSITY HALL" SIGN, SKYBRIDGE, LIFT SHAFT & SPIRAL STAIR
    // -------------------------------------------------------------------------
    // Open egg-crate ceiling, cells about a metre (uhall-02, uhall-06)
    const crate = (ring: P2[]) =>
      b.prism(ring, PORTAL_TOP - 0.3, PORTAL_TOP - 0.02, PAL.uhallCrate, {
        reach: 'near',
        collide: false,
        top: false,
        occlude: false,
      });
    for (let d = 0.6; d < P_D; d += 1.02) crate(rect(P_U0, P_U1, d - 0.035, d + 0.035));
    for (let u = P_U0 + 0.75; u < P_U1; u += 1) crate(rect(u - 0.035, u + 0.035, 0.1, P_D - 0.1));

    // "UNIVERSITY   HALL" dark 3D lettering centred above the portal (uhall-01..04, uhall-06)
    // Outward edge on NNE front: a = W -> b = E has edgeNormal(W, E) = OUT (NNE).
    // Facing the wall from outside, E (u=0) is on the LEFT and W (u=55.6) is on the RIGHT!
    // So fromLeft = u. Portal runs u = 28..53.5 -> centre u = 40.75.
    wallText(b, W, E, 'UNIVERSITY   HALL', {
      fromLeft: 34.0,
      y: PORTAL_TOP + 0.85,
      height: 0.9,
      out: 0.14,
      spacing: 1.32,
      depth: 0.1,
      surface: PAL.uhallSign,
      font: 'helvetiker_bold',
      reach: 'far',
    });

    // Recessed 2-storey frameless glass skybridge across the back of the portal (d = 19..26 m, uhall-02, uhall-06)
    const skyY0 = DATUM + 3.6;
    const skyY1 = DATUM + 10.6;
    b.prism(rect(P_U0 + 0.2, P_U1 - 0.2, 19.2, 26.5), skyY0, skyY0 + 0.45, PAL.uhallFrame, {
      bottom: PAL.uhallSoffit,
      reach: 'mid',
      collide: false,
    });
    b.prism(rect(P_U0 + 0.2, P_U1 - 0.2, 19.2, 26.5), skyY1 - 0.35, skyY1, PAL.uhallFrame, {
      top: PAL.roofDeck,
      reach: 'mid',
      collide: false,
    });
    // Skybridge front glazed curtain wall facing NNE out of the portal
    b.glazing([pt(P_U1 - 0.2, 19.2), pt(P_U0 + 0.2, 19.2)], {
      y0: skyY0 + 0.45,
      y1: skyY1 - 0.35,
      bay: 2.0,
      glass: PAL.uhallGlass,
      mullion: { width: 0.08, depth: 0.14, surface: PAL.uhallFrame },
      transoms: [skyY0 + 3.7],
      reach: 'far',
      collide: false,
    });
    // Ground-floor dark glazed lobby entrance right of the spiral stair (d = 21..27, u = 40..53.5, uhall-06)
    b.glazing([pt(P_U1 - 0.2, 21.0), pt(41.0, 21.0)], {
      y0: DATUM,
      y1: skyY0,
      bay: 2.1,
      glass: PAL.uhallGlassDeep,
      mullion: { width: 0.08, depth: 0.12, surface: PAL.uhallFrame },
      reach: 'mid',
      collide: true,
    });

    // 4-storey panoramic glass-and-steel lift shaft rising inside the portal behind the skybridge glass (uhall-02, uhall-06)
    const liftRing = rect(43.2, 48.5, 20.0, 25.0);
    b.glazing(liftRing, {
      y0: DATUM,
      y1: PORTAL_TOP,
      bay: 1.7,
      glass: PAL.uhallGlass,
      mullion: { width: 0.1, depth: 0.14, surface: PAL.uhallFrame },
      transoms: [DATUM + 3.6, DATUM + 7.2, DATUM + 10.6],
      closed: true,
      reach: 'far',
    });
    b.prism(offset(liftRing, -0.35), DATUM, PORTAL_TOP - 0.1, PAL.uhallGlassDeep, {
      reach: 'mid',
      collide: true,
      occlude: false,
    });

    // Sculptural white helical concrete spiral staircase & textured stone relief wall (back-left of portal, uhall-06)
    b.prism(rect(P_U0 + 0.5, 40.5, 25.0, 26.2), DATUM, skyY0 + 0.2, PAL.graniteMid, {
      reach: 'near',
      collide: true,
    });
    const stC = pt(32.8, 22.0);
    const steps = 16;
    for (let i = 0; i < steps; i++) {
      const a0 = -Math.PI * 0.15 + (i / steps) * Math.PI * 1.35;
      const a1 = -Math.PI * 0.15 + ((i + 1.15) / steps) * Math.PI * 1.35;
      const rIn = 1.4;
      const rOut = 2.9;
      const y0 = DATUM + (i / steps) * 3.6;
      const y1 = y0 + 0.26;
      const seg = clean([
        [stC[0] + Math.cos(a0) * rIn, stC[1] + Math.sin(a0) * rIn],
        [stC[0] + Math.cos(a0) * rOut, stC[1] + Math.sin(a0) * rOut],
        [stC[0] + Math.cos(a1) * rOut, stC[1] + Math.sin(a1) * rOut],
        [stC[0] + Math.cos(a1) * rIn, stC[1] + Math.sin(a1) * rIn],
      ]);
      b.prism(seg, y0, y1, PAL.whitePanel, { reach: 'near', collide: false, bottom: PAL.whitePanel, occlude: false });
      // White curved outer balustrade ribbon
      const bal = clean([
        [stC[0] + Math.cos(a0) * (rOut - 0.14), stC[1] + Math.sin(a0) * (rOut - 0.14)],
        [stC[0] + Math.cos(a0) * rOut, stC[1] + Math.sin(a0) * rOut],
        [stC[0] + Math.cos(a1) * rOut, stC[1] + Math.sin(a1) * rOut],
        [stC[0] + Math.cos(a1) * (rOut - 0.14), stC[1] + Math.sin(a1) * (rOut - 0.14)],
      ]);
      b.prism(bal, y0, y0 + 1.1, PAL.whitePanel, { reach: 'near', collide: false, occlude: false });
    }

    // -------------------------------------------------------------------------
    // 4. ROOFTOP STEEL-LOUVRE PERGOLA TRELLIS ABOVE THE PORTAL (uhall-01..04)
    // -------------------------------------------------------------------------
    const perU0 = 22.0;
    const perU1 = 48.0;
    const perD0 = 1.2;
    const perD1 = 5.6;
    const perY0 = BRIDGE_TOP + 0.3;
    const perY1 = perY0 + 3.2;
    const rail = (d: number, y: number, t: number, reach: 'near' | 'far') => {
      const p0 = pt(perU0, d);
      const p1 = pt(perU1, d);
      strut(b, [p0[0], y, p0[1]], [p1[0], y, p1[1]], t, t, PAL.uhallSilver, reach);
    };
    // Upright front frame on the parapet, slats raking from its top rail down to the roof behind
    const slats = 20;
    for (let i = 0; i <= slats; i++) {
      const u = perU0 + ((perU1 - perU0) * i) / slats;
      const pF = pt(u, perD0);
      const pB = pt(u, perD1);
      if (i % 5 === 0) strut(b, [pF[0], perY0, pF[1]], [pF[0], perY1, pF[1]], 0.14, 0.14, PAL.uhallSilver, 'far');
      strut(b, [pF[0], perY1, pF[1]], [pB[0], perY0, pB[1]], 0.07, 0.12, PAL.uhallSilver, 'far');
    }
    rail(perD0, perY0, 0.12, 'far');
    rail(perD0, perY1, 0.14, 'far');
    rail(perD1, perY0, 0.12, 'far');
    for (let j = 1; j < 9; j++) rail(perD0 + ((perD1 - perD0) * j) / 9, perY1 + ((perY0 - perY1) * j) / 9, 0.04, 'near');

    // -------------------------------------------------------------------------
    // 5. TAN CHIN TUAN WING (w140087584): 2-STOREY GLAZED BOX, NW COLONNADE & STEPPED TERRACE
    // -------------------------------------------------------------------------
    // 5a. Projecting 2-storey glazed box at the portal-right corner (u = 54.0..71.5, d = -4.5..2.0, uhall-01, 04, 06)
    const glassBoxRing = rect(53.8, 71.5, -4.5, 2.5);
    const glassBoxTop = DATUM + L1_H + FLOOR_H; // 28.6 m (2 storeys)
    b.glazing(glassBoxRing, {
      y0: DATUM - 0.5,
      y1: glassBoxTop,
      bay: 2.0,
      glass: PAL.uhallGlass,
      mullion: { width: 0.09, depth: 0.14, surface: PAL.uhallFrame },
      transoms: [DATUM + 2.3, DATUM + L1_H, DATUM + L1_H + 1.8],
      closed: true,
      reach: 'far',
    });
    b.prism(glassBoxRing, glassBoxTop - 0.25, glassBoxTop + 0.15, PAL.graniteMid, {
      top: PAL.roofDeck,
      bottom: PAL.uhallSoffit,
      reach: 'far',
    });

    // 5b. Main TCT Wing body: clip upper storeys flush with LKC Wing's NNE front line (d >= -0.1) so ONLY
    //     the 2-storey glazed box steps forward to d = -4.5 (matching uhall-01, uhall-04, uhall-06).
    const tctFlush = clipHalfPlane(tctPoly, pt(55.6, -0.1), IN);
    const tctMainBase = tctG.min - 2.0;
    const tctLowTop = DATUM + 11.2; // 31.6 m (L1-L3)
    const tctMainTop = BRIDGE_TOP; // 39.6 m (L4-L5, flush with LKC bridge)

    // Cut out the NW colonnade recess along the WNW edge ([110.3,-94.2] -> [83.5,-50.9])
    const tctCore = offset(tctFlush, -0.1);
    // Lower 2 storeys of TCT Wing (with deeply recessed double-height colonnade bays on WNW face, uhall-05)
    const colY0 = 17.8;
    const colY1 = 25.0; // ~7.2 m double-height colonnade
    const tctRecessed = clipHalfPlane(tctCore, [104.5, -80.0], [0.85, 0.53]); // inset ~3.2 m from WNW edge
    if (tctRecessed.length >= 3) {
      b.storeys(tctRecessed, { y0: colY0, floors: 2, floorH: (colY1 - colY0) / 2, base: tctMainBase }, (a, c) => {
        const n = edgeNormal(a, c);
        if (n[0] * -0.85 + n[1] * -0.53 > 0.7) return GROUND_STOREFRONT;
        return GRANITE_RIBBON;
      });
    }
    // Thick granite colonnade piers along the WNW edge ([110.3,-94.2] -> [83.5,-50.9], uhall-05)
    const wA: P2 = [110.3, -94.2];
    const wB: P2 = [83.5, -50.9];
    // the pier row ends past the stair notch (notchStairCorner) so its corner pier stands clear of flight w546382550
    const wEnd: P2 = [TCT_W_CORNER[0] + TCT_WNW[0] * (NOTCH_IN + 0.7), TCT_W_CORNER[1] + TCT_WNW[1] * (NOTCH_IN + 0.7)];
    const wL = dist2(wA, wEnd);
    const wPiers = 6;
    for (let i = 0; i <= wPiers; i++) {
      const f = i / wPiers;
      const px = wA[0] + (wEnd[0] - wA[0]) * f;
      const pz = wA[1] + (wEnd[1] - wA[1]) * f;
      const wt: P2 = [(wEnd[0] - wA[0]) / wL, (wEnd[1] - wA[1]) / wL];
      const wn: P2 = edgeNormal(wB, wA); // outward WNW normal [-0.85, -0.53]
      const pRing = frameRect([px, pz], wt, [-wn[0], -wn[1]], -0.7, 0.7, 0.0, 3.3);
      b.prism(pRing, tctMainBase, colY1 + 0.2, PAL.granite, { reach: 'far', collide: true });
    }
    // Slender flat grey cantilevered entrance canopy beam across the TCT colonnade bays (uhall-05)
    wallBox(b, wB, wA, 22, 46, colY0 + 4.4, colY0 + 5.15, -0.3, 2.7, PAL.graniteMid, 'far', false);

    // Upper storeys of TCT Wing (L3..L4 across tctFlush up to 34.4 m, then L5 stepped back from NW edge)
    b.storeys(tctFlush, { y0: colY1, floors: 2, floorH: (tctLowTop + 2.8 - colY1) / 2 }, GRANITE_RIBBON);
    b.roof(tctFlush, tctLowTop + 2.8, 0.9, PAL.roofDeck, PAL.granite);

    // Level 5 stepped upper volume on TCT Wing (set back from NW corner for the planted roof terrace, uhall-05)
    const tctL5 = clipHalfPlane(tctFlush, [118, -86], [0.65, 0.76]);
    if (tctL5.length >= 3) {
      b.storeys(
        tctL5,
        { y0: tctLowTop + 2.8, floors: 1, floorH: 3.8, parapet: tctMainTop - (tctLowTop + 6.6) },
        GRANITE_RIBBON,
      );
      b.roof(tctL5, tctMainTop, 0.6, PAL.roofDeck, PAL.granite);
    }

    // Planted rooftop terrace trees on TCT Wing L4 roof (uhall-05)
    b.tree({ x: 112.5, z: -87.0, y: tctLowTop + 2.8, radius: 4.0, species: 'ornamental' });
    b.tree({ x: 105.0, z: -76.5, y: tctLowTop + 2.8, radius: 3.4, species: 'ornamental' });

    // Rooftop silver louvre screen along TCT Wing's west flank (rva-uhall-tct-01 left edge)
    wallBox(b, wB, wA, 6, 38, tctLowTop + 3.0, tctLowTop + 4.8, -1.2, -0.8, PAL.uhallSilver, 'far');

    // -------------------------------------------------------------------------
    // 6. ICONIC CYLINDRICAL SILVER ROOFTOP DRUM (Council Chamber, uhall-01..06)
    // -------------------------------------------------------------------------
    const drumC = pt(61.5, 11.5); // directly above TCT Wing near LKC junction, clearly visible from both LKC & TCT!
    const drumBaseY = tctMainTop + 1.4; // 41.0 m so full glass band + radial louvre ring rise cleanly above L5 parapet
    const drumR = 8.6;

    // Square granite penthouse collar directly beneath the drum (uhall-05)
    b.prism(rect(52.5, 70.5, 3.0, 20.5), tctMainTop - 1.5, drumBaseY + 1.0, PAL.granite, {
      top: PAL.roofDeck,
      reach: 'always',
    });

    // Tall curved pale-mint glass window band of the drum (y = 40.8 .. 44.8 m)
    const glassCyl = circleRing(drumC[0], drumC[1], drumR - 0.35, 32);
    b.glazing(glassCyl, {
      y0: drumBaseY + 1.0,
      y1: drumBaseY + 5.1,
      bay: 1.8,
      glass: PAL.uhallGlass,
      mullion: { width: 0.09, depth: 0.14, surface: PAL.uhallSilver },
      transoms: [drumBaseY + 3.1],
      closed: true,
      reach: 'always',
    });
    // Dark inner core inside glass band
    b.prism(circleRing(drumC[0], drumC[1], drumR - 0.85, 24), drumBaseY + 1.0, drumBaseY + 5.0, PAL.uhallGlassDeep, {
      reach: 'always',
      collide: false,
      occlude: false,
    });

    // Seamless brushed silver-grey aluminium cylindrical cap (y = 44.6 .. 48.4 m, uhall-03, uhall-05)
    const capRing = circleRing(drumC[0], drumC[1], drumR + 0.2, 32);
    b.prism(capRing, drumBaseY + 4.9, drumBaseY + 8.6, PAL.uhallDrumCap, {
      top: PAL.roofDeck,
      bottom: PAL.uhallSilver,
      reach: 'always',
    });

    // Cantilevered circular radial steel-louvre sunshade ring wrapping the drum (uhall-03, uhall-05)
    const ringY = drumBaseY + 4.35;
    const radSegs = 32;
    const rIn = drumR + 0.1;
    const rOut = drumR + 2.35;
    // Concentric tubular ring hoops (outer, middle, inner)
    for (const rr of [rIn + 0.55, rIn + 1.3, rOut]) {
      for (let i = 0; i < radSegs; i++) {
        const a0 = (i / radSegs) * Math.PI * 2;
        const a1 = ((i + 1) / radSegs) * Math.PI * 2;
        strut(
          b,
          [drumC[0] + Math.cos(a0) * rr, ringY, drumC[1] + Math.sin(a0) * rr],
          [drumC[0] + Math.cos(a1) * rr, ringY, drumC[1] + Math.sin(a1) * rr],
          0.09,
          0.09,
          PAL.uhallSilver,
          'far',
        );
      }
    }
    // Radial outrigger arms & angled vertical strut braces supporting the sunshade ring (uhall-05)
    for (let i = 0; i < radSegs; i++) {
      const a = (i / radSegs) * Math.PI * 2;
      const p0: P3 = [drumC[0] + Math.cos(a) * (drumR - 0.1), ringY, drumC[1] + Math.sin(a) * (drumR - 0.1)];
      const p1: P3 = [drumC[0] + Math.cos(a) * rOut, ringY, drumC[1] + Math.sin(a) * rOut];
      strut(b, p0, p1, 0.08, 0.1, PAL.uhallSilver, 'far');
      if (i % 2 === 0) {
        // Diagonal bracket down to glass sill
        const pLow: P3 = [
          drumC[0] + Math.cos(a) * (drumR - 0.1),
          drumBaseY + 1.4,
          drumC[1] + Math.sin(a) * (drumR - 0.1),
        ];
        const pMid: P3 = [drumC[0] + Math.cos(a) * (rIn + 1.4), ringY, drumC[1] + Math.sin(a) * (rIn + 1.4)];
        strut(b, pLow, pMid, 0.07, 0.07, PAL.uhallSilver, 'near');
      }
    }

    // -------------------------------------------------------------------------
    // 7. MONUMENT SIGNS, FLAGPOLES & FORECOURT LANDSCAPING (uhall-01, 05, 06, 07)
    // -------------------------------------------------------------------------
    // LKC Wing granite monument sign on NNE lawn right of drop-off curve (u = 45..52 m, d = -10.5 m, uhall-01)
    const lkcMon = rect(45.5, 52.5, -11.2, -10.2);
    const lkcMonG = site.ground(pt(49.0, -10.7)[0], pt(49.0, -10.7)[1]);
    b.prism(lkcMon, lkcMonG - 0.5, lkcMonG + 1.7, PAL.granite, { reach: 'mid', collide: true });
    const lkcMonA = pt(52.5, -11.2);
    const lkcMonB = pt(45.5, -11.2);
    wallText(b, lkcMonA, lkcMonB, 'UNIVERSITY HALL', {
      fromLeft: 1.4,
      y: lkcMonG + 1.05,
      height: 0.22,
      out: 0.08,
      surface: PAL.signDark,
      reach: 'near',
    });
    wallText(b, lkcMonA, lkcMonB, 'LEE KONG CHIAN WING', {
      fromLeft: 0.8,
      y: lkcMonG + 0.55,
      height: 0.28,
      out: 0.08,
      surface: PAL.signDark,
      reach: 'near',
    });

    // Three tall brushed-steel flagpoles beside the LKC monument in front of the 2-storey glazed box (uhall-01, uhall-07)
    for (const fu of [53.2, 54.7, 56.2]) {
      const fp = pt(fu, -7.8);
      const fg = site.ground(fp[0], fp[1]);
      b.column(fp[0], fp[1], 0.09, fg - 0.3, fg + 12.0, PAL.uhallSilver, 'mid');
    }

    // TCT Wing granite monument sign on NW verge facing Lower Kent Ridge Rd (uhall-05)
    const tctMonC: P2 = [87.2, -107.2]; // on the verge, clear of the drop-off loop (OSM w546382551)
    const tctMonU: P2 = [0.55, 0.83];
    const tctMonD: P2 = [-0.83, 0.55];
    const tctMonG = site.ground(tctMonC[0], tctMonC[1]);
    const tctMonRing = frameRect(tctMonC, tctMonU, tctMonD, -3.2, 3.2, -0.45, 0.45);
    b.prism(tctMonRing, tctMonG - 0.5, tctMonG + 1.65, PAL.granite, { reach: 'mid', collide: true });
    const tctMA = framePt(tctMonC, tctMonU, tctMonD, -3.2, 0.45);
    const tctMB = framePt(tctMonC, tctMonU, tctMonD, 3.2, 0.45);
    wallText(b, tctMA, tctMB, 'TAN CHIN TUAN WING', {
      fromLeft: 0.65,
      y: tctMonG + 0.6,
      height: 0.26,
      out: 0.08,
      surface: PAL.signDark,
      reach: 'near',
    });

    // Signature spreading rain tree on the right-hand landscaped island of the drop-off loop (uhall-02, uhall-06)
    const rtP = pt(56.5, -12.5);
    b.tree({ x: rtP[0], z: rtP[1], radius: 8.5, species: 'raintree' });
    // Shrub beds along the drop-off forecourt verges
    b.planting(rect(3, 21, -8, -3), { size: 0.85, density: 1.0 });
    b.planting(rect(56, 68, -15, -9), { size: 0.85, density: 1.0 });
  },
});
