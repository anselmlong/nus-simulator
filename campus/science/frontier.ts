import {
  clean,
  defineBuilding,
  dist2,
  inside,
  lerp,
  offset,
  resample,
  surf,
  type Builder,
  type P2,
  type P3,
  type Site,
  type Surface,
} from '../../bake/builder.ts';
import {
  barrelVaultBox,
  ceilingFan,
  groundRange,
  localRect,
  outwardEdge,
  PAL,
  roundedLocalRect,
  wallBox,
  wallText,
} from './kit.ts';

/**
 * Frontier Canteen & Frontier Phase 2 (w141910213), sweeping curved bridge/canopy over
 * Science Drive 2 (w874067395), plus adjacent Frontier service/link annexes (w141910524, w1086101788).
 *
 * Calibrated against .audit/realism/refs/frontier-canteen/ (01-08.jpg, 2022-2024):
 * - 01.jpg & 02.jpg (2024): open-sided dining hall with white round columns carrying mid-height
 *   printed wraps (1.0..2.4 m) in dark green, warm orange, or purple; long light-oak timber-top
 *   tables with steel legs and 6 loose slatted-back metal chairs in mixed silver/black/white;
 *   timber-look stall bulkhead (~1 m) with raised white capitals, projecting timber soffit with
 *   recessed linear light strips, glowing tilted menu screens, white tiled counters; charcoal
 *   ceiling with beams, round silver ventilation duct, white drum pendant lamps, and HVLS fans;
 *   beige-grey tiled floor with curved dark-grey walkway strip.
 * - 03.jpg, 04.jpg, 07.jpg, 08.jpg (2022): Science Drive 2 road passage with steep curved dark
 *   blue-grey diamond-shingle roof folding down over the white east abutment block, sweeping up
 *   into a thick ribbed undulating wave edge with dark panelled soffit; dark raised "FRONTIER"
 *   sign on the road-facing abutment wall above 4 dark grey entry steps with steel rail; grey
 *   service doors on NNW face; bridge upper deck with vertical-bar rail, banner, and big rounded
 *   glazed opening outlined in yellow; 4.5 m height sign + yellow-black clearance bar; Phase 1
 *   glazed colonnade behind lush two-tier shrub beds and hanging vine curtains.
 */

const HALL_ID = 'w141910213';
const PHASE1_ID = 'w1186359926';
const BRIDGE_ROOF_ID = 'w874067395';
const NE_ANNEX_ID = 'w141910524';
const SOUTH_LINK_ID = 'w1086101788';

const STALLS = [
  'FRUITS & JUICE',
  'CHICKEN RICE',
  'WESTERN',
  'MALA',
  'INDIAN',
  'NOODLES',
  'JAPANESE',
  'MIXED VEG',
  'DRINKS',
];

const C_SHINGLE = surf('rooftile', '#273348');
const C_SHINGLE_RIB = surf('metal', '#3A465C');
const C_SOFFIT_DARK = surf('metal', '#4A4E57');
const C_WALL = surf('render', '#E4E6EA');
const C_BULKHEAD = surf('timber', '#8A7A5E');
const C_TABLE_A = surf('timber', '#BAAD9F');
const C_TABLE_B = surf('timber', '#C89A66');
const C_COL_GREEN = surf('paint', '#2F5B4B');
const C_COL_ORANGE = surf('paint', '#995130');
const C_COL_PURPLE = surf('paint', '#5A4068');
const C_FLOOR_A = surf('paver', '#A9A19B');
const C_FLOOR_STRIP = surf('paver', '#3B3B3D');
const C_CEIL = surf('paint', '#2B2B2C');
const C_YELLOW_OUTLINE = surf('paint', '#C9A22A');
const C_LIGHT_GLOW = surf('sign', '#F5F4EC');
const C_MENU_GLOW = surf('sign', '#ECF2F8');
const C_STEP_DARK = surf('paver', '#464A4F');
const C_CHAIR_SILVER = surf('metal', '#B8BEC4');
const C_CHAIR_BLACK = surf('metal', '#282C32');
const C_CHAIR_WHITE = surf('paint', '#E4E6E8');
const C_BANNER = surf('sign', '#2A2F42');
const C_DUCT = surf('metal', '#7D848B');
const C_VINE_DARK = surf('hedge', '#335726');
const C_VINE_LIGHT = surf('hedge', '#4C7432');

/** Long timber-top dining table with brushed steel square legs and 6 loose metal slat-back chairs (01, 02). */
function frontierTableSet(b: Builder, cx: number, cz: number, y: number, yaw: number, seed: number) {
  const topSurf = seed % 2 === 0 ? C_TABLE_A : C_TABLE_B;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const pt = (du: number, dv: number): [number, number] => [cx + du * c - dv * s, cz + du * s + dv * c];

  // Long oak tabletop (2.0 x 0.85 m) + pair of brushed steel square leg pedestals
  b.box([cx, y + 0.72, cz], [2.0, 0.055, 0.84], topSurf, { yaw, reach: 'near', collide: false });
  for (const lu of [-0.74, 0.74]) {
    const [lx, lz] = pt(lu, 0);
    b.box([lx, y, lz], [0.09, 0.72, 0.56], C_CHAIR_SILVER, { yaw, reach: 'near', collide: false });
  }

  // 6 loose metal chairs (3 per side) in mixed silver, black, and white with vertical slat backs
  const chairSurfs: Surface[] = [C_CHAIR_SILVER, C_CHAIR_BLACK, C_CHAIR_WHITE];
  for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
    const side = sideIdx === 0 ? -1 : 1;
    for (let k = 0; k < 3; k++) {
      const du = -0.66 + k * 0.66;
      const dv = side * 0.62;
      const [px, pz] = pt(du, dv);
      const cs = chairSurfs[(seed + k * 2 + sideIdx) % 3];
      // Seat + leg block + vertical backrest (2 boxes per chair, lean tris at LOD0)
      b.box([px, y, pz], [0.4, 0.46, 0.38], cs, { yaw, reach: 'near', collide: false });
      const [bx, bz] = pt(du, dv + side * 0.17);
      b.box([bx, y + 0.46, bz], [0.38, 0.4, 0.045], cs, { yaw, reach: 'near', collide: false });
    }
  }
}

/** Upgraded Frontier food stall bay with timber bulkhead, projecting lit soffit, glowing menu boards & tiled counter (01, 02). */
function frontierStallRich(
  b: Builder,
  a: P2,
  bPt: P2,
  u0: number,
  u1: number,
  yFloor: number,
  ceilH: number,
  name: string,
  idx: number,
) {
  // Warm-lit recessed stall kitchen interior backing
  wallBox(b, a, bPt, u0, u1, yFloor, yFloor + ceilH, -3.5, -3.2, PAL.darkConcrete, 'mid', true);
  wallBox(b, a, bPt, u0 + 0.25, u1 - 0.25, yFloor + 1.1, yFloor + 2.45, -3.18, -3.06, C_LIGHT_GLOW, 'near', false);
  // White tiled side divider partitions
  wallBox(b, a, bPt, u0, u0 + 0.14, yFloor, yFloor + 2.6, -3.2, 0.04, C_WALL, 'near', true);
  wallBox(b, a, bPt, u1 - 0.14, u1, yFloor, yFloor + 2.6, -3.2, 0.04, C_WALL, 'near', true);
  // White tiled service counter with dark counter top
  wallBox(b, a, bPt, u0 + 0.14, u1 - 0.14, yFloor, yFloor + 0.94, -0.7, 0.06, C_WALL, 'near', true);
  wallBox(b, a, bPt, u0 + 0.14, u1 - 0.14, yFloor + 0.94, yFloor + 1.02, -0.74, 0.14, PAL.steelDark, 'near', false);

  // Timber-look bulkhead (~1.05 m high) + projecting timber soffit over the queue (01, 02)
  wallBox(b, a, bPt, u0, u1, yFloor + 2.65, yFloor + 3.7, -0.9, 0.3, C_BULKHEAD, 'mid', false);
  wallBox(b, a, bPt, u0, u1, yFloor + 3.52, yFloor + 3.74, 0.3, 1.55, C_BULKHEAD, 'mid', false);
  // Thin white glowing linear light strip recessed in the projecting timber soffit
  wallBox(b, a, bPt, u0 + 0.5, u1 - 0.5, yFloor + 3.46, yFloor + 3.52, 0.82, 0.96, C_LIGHT_GLOW, 'near', false);

  // Glowing tilted backlit menu screens mounted under the bulkhead
  const midU = (u0 + u1) / 2;
  const span = u1 - u0;
  const mHalf = Math.min(1.35, span * 0.36);
  wallBox(b, a, bPt, midU - mHalf, midU + mHalf, yFloor + 1.98, yFloor + 2.58, -0.22, -0.06, C_MENU_GLOW, 'near', false);
  wallBox(
    b,
    a,
    bPt,
    midU - mHalf + 0.1,
    midU + mHalf - 0.1,
    yFloor + 2.42,
    yFloor + 2.54,
    -0.06,
    0.0,
    idx % 2 === 0 ? C_COL_ORANGE : C_COL_GREEN,
    'near',
    false,
  );

  // Raised white uppercase stall letters on the timber bulkhead
  const L = dist2(a, bPt);
  const fromLeft = Math.max(0.2, L - midU - name.length * 0.145);
  wallText(b, a, bPt, name, {
    fromLeft,
    y: yFloor + 3.0,
    height: 0.34,
    out: 0.34,
    surface: PAL.signWhite,
    depth: 0.05,
    reach: 'near',
  });
}

export default defineBuilding({
  id: 'science-frontier',
  replaces: [HALL_ID, PHASE1_ID, BRIDGE_ROOF_ID, NE_ANNEX_ID, SOUTH_LINK_ID],
  sources: [
    '.audit/realism/refs/frontier-canteen/01.jpg: 2024 open-sided dining hall interior, timber stall bulkhead & lit soffit, tilted glowing menu screens, white columns with 1-2.4m orange wrap, slat-back chairs, black ceiling with round duct, drum pendants & HVLS fans',
    '.audit/realism/refs/frontier-canteen/02.jpg: 2024 dining hall across curved dark floor strip, white columns with mid-height dark-green wrap, INDIAN/NOODLES/JAPANESE stalls, sunlit open side',
    '.audit/realism/refs/frontier-canteen/03.jpg: 2022 Science Drive 2 east abutment with steep curved dark blue-grey diamond-shingle roof folding down over the white block, dark raised FRONTIER sign, 4 dark steps with steel rail, 5 grey service doors, yellow-outlined bridge opening, 4.5m sign',
    '.audit/realism/refs/frontier-canteen/04.jpg: 2022 Phase 1 front with two-tier shrub bed, brick path, hanging vines, bridge railing banner & yellow-outlined rounded opening',
    '.audit/realism/refs/frontier-canteen/07.jpg & 08.jpg: 2022 approach and under-bridge passage over Science Drive 2, thick ribbed wave roof edge & dark panelled soffit',
    '.audit/dossiers/science/s16-frontier-03.jpg: 2006 blue-grey hipped roof of original west pavilion',
    'OSM w141910213, w1186359926, w874067395, w141910524, w1086101788: footprints',
  ],
  guesses: [
    'south side of Frontier Phase 2 and Phase 1 air-con hall w1186359926 repeats the documented open-sided / glazed colonnade treatment',
    'Phase 1 air-con hall interior and Level 2 PitStop@FoS interior fittings',
    'exact placement of the curved dark-grey floor strip and dining table rows inside w141910213',
    'stairs connecting Level 1 dining hall to Level 2 PitStop@FoS and to the Science Drive 2 bridge deck',
    'plain white utility/linkway treatment for adjacent annexes w141910524 and w1086101788',
  ],
  grades: [
    // Level the main walk-in canteen hall floor at 15.95 m so terrain never pokes through
    {
      ring: clean([
        [436, 8],
        [484, -14],
        [516, 7],
        [508, 25],
        [492, 34],
        [444, 41],
        [433, 20],
      ]),
      y: 15.95,
      falloff: 4.5,
    },
  ],
  paving: [
    clean([
      [428, 16],
      [485, -18],
      [522, 6],
      [496, 40],
      [442, 46],
    ]),
  ],
  clearTrees: [
    clean([
      [430, -16],
      [518, -16],
      [518, 44],
      [430, 44],
    ]),
  ],
  build(b: Builder, site: Site) {
    const hallPoly = clean(site.def(HALL_ID).poly);
    const gHall = groundRange(site, hallPoly);
    const yBase = gHall.min - 2.0;

    // Key floor & roof levels
    const yMain = 16.05; // Walk-in Level 1 dining hall floor
    const yCeil = yMain + 4.85; // 20.9 m dark charcoal ceiling soffit
    const yL2 = yCeil + 0.35; // 21.25 m Level 2 PitStop@FoS deck
    const yL2Ceil = yL2 + 3.6; // 24.85 m Level 2 roof eaves

    const uAx: P2 = [0.905, -0.425];
    const vAx: P2 = [0.425, 0.905];
    const yaw = Math.atan2(uAx[1], uAx[0]);
    const origin: P2 = [473.0, 12.0];
    const fPt = (u: number, v: number): P2 => [
      origin[0] + uAx[0] * u + vAx[0] * v,
      origin[1] + uAx[1] * u + vAx[1] * v,
    ];

    // --- 1. Level 1 Walk-in Floor Slab, Curved Dark Strip & Entry Steps ---
    b.prism(hallPoly, yBase, yMain, PAL.plinth, { top: C_FLOOR_A, reach: 'always' });

    // Curved dark-grey floor accent strip sweeping across the open dining hall (02.jpg)
    const stripPts: P2[] = [];
    const stripBack: P2[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = -1 + (2 * i) / 10;
      const u = t * 24;
      const v = 5.5 + 4.2 * Math.sin(t * 1.4);
      stripPts.push(fPt(u, v - 0.52));
      stripBack.unshift(fPt(u, v + 0.52));
    }
    b.prism(clean([...stripPts, ...stripBack]), yMain - 0.04, yMain + 0.025, C_FLOOR_STRIP, {
      reach: 'near',
      collide: false,
      occlude: false,
    });

    // Walkable entry steps connecting the floor to surrounding ground
    const stepSpots: [P2, P2, number][] = [
      [fPt(-26, -15.5), fPt(-26, -12.5), 5.0],
      [fPt(28, -14.5), fPt(28, -11.2), 6.0],
      [fPt(10, 23.5), fPt(10, 20.5), 6.0],
      [fPt(-18, 22.0), fPt(-18, 25.0), 5.0],
    ];
    for (const [a, c, w] of stepSpots) {
      const ga = site.ground(a[0], a[1]);
      const gc = site.ground(c[0], c[1]);
      if (Math.abs(ga - yMain) > 0.2) {
        if (ga < yMain) b.stairs(a, c, w, ga - 0.05, yMain, C_STEP_DARK);
        else b.stairs(c, a, w, yMain, Math.max(ga, gc) + 0.05, C_STEP_DARK);
      }
    }

    // --- 2. Open-Sided Column Grid: White from Floor to Ceiling with Mid-Height Printed Wrap (1.0..2.4 m, 01 & 02) ---
    const colUs = [-26, -18, -10, -2, 6, 14, 22, 30];
    const colVs = [-10.5, -2.5, 5.5, 13.5, 20.5];
    for (let iu = 0; iu < colUs.length; iu++) {
      for (let iv = 0; iv < colVs.length; iv++) {
        const p = fPt(colUs[iu], colVs[iv]);
        if (!inside(hallPoly, p[0], p[1])) continue;
        if (colVs[iv] < -8.0 && colUs[iu] > -24 && colUs[iu] < 24) continue;
        // White column base (0..1.0 m)
        b.column(p[0], p[1], 0.255, yMain, yMain + 1.0, C_WALL, 'mid');
        // Mid-height printed wrap sleeve (1.0..2.4 m) in green, orange, or purple (01, 02)
        const wrapSurf =
          iv === 1 && (iu === 2 || iu === 5)
            ? C_COL_ORANGE
            : (iu + iv) % 5 === 0
              ? C_COL_PURPLE
              : C_COL_GREEN;
        b.column(p[0], p[1], 0.268, yMain + 1.0, yMain + 2.4, wrapSurf, 'mid');
        // White upper shaft (2.4 m..ceiling)
        b.column(p[0], p[1], 0.255, yMain + 2.4, yCeil, C_WALL, 'mid');
      }
    }

    // --- 3. Food Stall Row along the NW Side (01, 02) ---
    const rowStart = fPt(-20.0, -9.2);
    const rowEnd = fPt(20.5, -9.2);
    const [stA, stB] = outwardEdge(rowStart, rowEnd, vAx[0], vAx[1]);
    const rowLen = dist2(stA, stB);
    const slotW = rowLen / STALLS.length;
    STALLS.forEach((name, i) => {
      frontierStallRich(b, stA, stB, i * slotW, (i + 1) * slotW, yMain, yCeil - yMain, name, i);
    });

    // Drinks / tray-return island kiosk near the west end (02.jpg right)
    const islandRing = localRect(fPt(-18.5, 6.5), uAx, -3.2, 3.2, -2.0, 2.0);
    b.prism(islandRing, yMain, yMain + 1.05, C_WALL, { top: PAL.steelDark, reach: 'near' });
    b.prism(localRect(fPt(-18.5, 6.5), uAx, -3.4, 3.4, -2.2, 2.2), yMain + 2.65, yMain + 3.5, C_CEIL, {
      reach: 'near',
      collide: false,
    });

    // --- 4. Long Timber Tables, 6 Slatted Chairs Each, HVLS Fans, Ducts & White Drum Pendant Lamps (01, 02) ---
    let tSeed = 0;
    for (let u = -20; u <= 26; u += 5.4) {
      for (const v of [-2.8, 1.5, 9.0, 13.5, 17.5]) {
        if (u > -24 && u < -13 && v > 2.5 && v < 10.5) continue;
        if (u > 19 && u < 26 && v > 12 && v < 18) continue;
        const p = fPt(u, v);
        if (!inside(offset(hallPoly, -2.4), p[0], p[1])) continue;
        frontierTableSet(b, p[0], p[1], yMain, yaw, tSeed++);
      }
    }

    // Large silver HVLS industrial fans (01, 02)
    for (const [fu, fv] of [
      [-14, 1.5],
      [0, 1.5],
      [14, 1.5],
      [6, 12.5],
      [-8, 12.5],
    ]) {
      const p = fPt(fu, fv);
      ceilingFan(b, p[0], p[1], yCeil, 2.2);
    }
    // Black painted ceiling beams + overhead silver-grey cylindrical ventilation duct running past the stalls (01.jpg)
    for (const bu of [-22, -12, -2, 8, 18, 28]) {
      const p = fPt(bu, 4.0);
      b.box([p[0], yCeil - 0.36, p[1]], [0.34, 0.36, 26.0], C_CEIL, {
        yaw,
        reach: 'mid',
        collide: false,
      });
    }
    const ductPt = fPt(0.0, -4.4);
    b.box([ductPt[0], yCeil - 0.95, ductPt[1]], [38.0, 0.65, 0.7], C_DUCT, {
      yaw,
      reach: 'near',
      collide: false,
    });
    // Rows of small white drum pendant lamps hanging on thin rods from the dark ceiling (01, 02)
    for (let lu = -18; lu <= 22; lu += 6.5) {
      for (const lv of [-2.2, 4.5, 11.5]) {
        const lp = fPt(lu, lv);
        if (!inside(offset(hallPoly, -3.0), lp[0], lp[1])) continue;
        b.column(lp[0], lp[1], 0.025, yCeil - 1.25, yCeil, PAL.steelDark, 'near');
        b.column(lp[0], lp[1], 0.14, yCeil - 1.4, yCeil - 1.22, C_LIGHT_GLOW, 'near');
      }
    }

    // --- 5. Level 1 Ceiling / Level 2 Deck + Walkable Stair to PitStop@FoS ---
    const stairHole = localRect(fPt(22.5, 15.0), uAx, -4.2, 4.2, -1.6, 1.6);
    b.prism(hallPoly, yCeil, yL2, C_WALL, {
      holes: [stairHole],
      top: C_FLOOR_A,
      bottom: C_CEIL,
      reach: 'always',
    });
    b.stairs(fPt(17.5, 15.0), fPt(26.5, 15.0), 2.4, yMain, yL2, PAL.concrete);
    b.railing(
      [fPt(18.3, 13.4), fPt(26.7, 13.4), fPt(26.7, 16.6), fPt(18.3, 16.6)],
      yL2,
      1.05,
      PAL.steelLight,
      null,
      false,
    );
    b.railing(offset(hallPoly, -0.35), yL2, 1.05, PAL.steelLight, null, true);

    // --- 6. Level 2 PitStop@FoS Glazed Pavilion & Sweeping Curved Metal Roof ---
    const l2Pav = roundedLocalRect(fPt(4.0, 3.0), uAx, -22.0, 26.0, -11.0, 12.0, 4.0, 4);
    b.glazing(l2Pav, {
      y0: yL2,
      y1: yL2Ceil,
      bay: 2.0,
      closed: true,
      glass: PAL.glassDark,
      mullion: { width: 0.08, depth: 0.08, surface: PAL.steelDark },
      reach: 'far',
    });
    barrelVaultBox(b, fPt(5.0, 4.0), uAx, 35.5, 22.0, yL2Ceil - 0.15, 2.35, {
      roofSurf: PAL.roofDarkMetal,
      gableSurf: PAL.roofMetal,
      soffitSurf: C_CEIL,
      segs: 12,
      thick: 0.28,
      reach: 'always',
    });

    // Original square blue-grey hipped roof pavilion at west end
    const westC = fPt(-27.0, 6.0);
    const pyW = 9.8;
    const pyH = 3.2;
    const yPy = yL2Ceil - 0.4;
    const wPt = (du: number, dv: number, y: number): P3 => [
      westC[0] + uAx[0] * du + vAx[0] * dv,
      y,
      westC[1] + uAx[1] * du + vAx[1] * dv,
    ];
    const apex = wPt(0, 0, yPy + pyH);
    const c0 = wPt(-pyW, -pyW, yPy);
    const c1 = wPt(pyW, -pyW, yPy);
    const c2 = wPt(pyW, pyW, yPy);
    const c3 = wPt(-pyW, pyW, yPy);
    const sN = (nu: number, nv: number): P3 => {
      const l = Math.hypot(nu * pyH, pyW, nv * pyH);
      return [(uAx[0] * nu * pyH + vAx[0] * nv * pyH) / l, pyW / l, (uAx[1] * nu * pyH + vAx[1] * nv * pyH) / l];
    };
    b.face([c0, c1, apex], sN(0, -1), PAL.roofFrontierTile, 'always');
    b.face([c1, c2, apex], sN(1, 0), PAL.roofFrontierTile, 'always');
    b.face([c2, c3, apex], sN(0, 1), PAL.roofFrontierTile, 'always');
    b.face([c3, c0, apex], sN(-1, 0), PAL.roofFrontierTile, 'always');
    b.prism(localRect(westC, uAx, -pyW, pyW, -pyW, pyW), yPy - 0.22, yPy, C_WALL, {
      bottom: C_CEIL,
      collide: false,
      occlude: false,
      reach: 'mid',
    });

    // "FRONTIER" sign on the main Phase 2 NW & SE fascias
    const [signFA, signFB] = outwardEdge(fPt(-6, -11.2), fPt(10, -11.2), -vAx[0], -vAx[1]);
    wallText(b, signFA, signFB, 'FRONTIER', {
      fromLeft: 4.5,
      y: yL2Ceil - 0.9,
      height: 0.72,
      out: 0.25,
      surface: PAL.signWhite,
      reach: 'far',
    });
    const [signSA, signSB] = outwardEdge(fPt(-6, 12.2), fPt(10, 12.2), vAx[0], vAx[1]);
    wallText(b, signSA, signSB, 'FRONTIER', {
      fromLeft: 4.5,
      y: yL2Ceil - 0.9,
      height: 0.72,
      out: 0.25,
      surface: PAL.signWhite,
      reach: 'far',
    });

    // --- 7. Frontier Phase 1 Air-Con Hall (w1186359926) & Science Drive 2 Bridge Passage (w874067395) ---
    // brU runs WSW->ENE across the road; brV runs NNW->SSE along Science Drive 2.
    const brU: P2 = [0.922, -0.387];
    const brV: P2 = [0.387, 0.922];
    const brC: P2 = [429.5, 29.0];
    const bPt = (du: number, dv: number, y: number): P3 => [
      brC[0] + brU[0] * du + brV[0] * dv,
      y,
      brC[1] + brU[1] * du + brV[1] * dv,
    ];
    const bP2 = (du: number, dv: number): P2 => [
      brC[0] + brU[0] * du + brV[0] * dv,
      brC[1] + brU[1] * du + brV[1] * dv,
    ];

    const yBrSoffit = 21.2; // ~4.65 m clear headroom over Science Drive 2 (16.55 m), matching 4.5 m height sign
    const yBrDeck = 21.78;

    // 7a. Frontier Phase 1 (air-con) glass hall on w1186359926 (04.jpg, 08.jpg right)
    const p1Poly = clean(site.def(PHASE1_ID).poly);
    const gP1 = groundRange(site, p1Poly);
    const yP1Floor = gP1.mid + 0.15;
    b.prism(p1Poly, gP1.min - 1.6, yP1Floor, PAL.plinth, { top: C_FLOOR_A, reach: 'always' });
    const p1GlassRing = offset(p1Poly, -1.65);
    b.prism(offset(p1Poly, -2.1), yP1Floor, yBrSoffit - 0.05, C_CEIL, {
      top: false,
      bottom: false,
      reach: 'mid',
      collide: true,
    });
    b.glazing(p1GlassRing, {
      y0: yP1Floor,
      y1: yBrSoffit,
      bay: 1.85,
      closed: true,
      glass: PAL.glassDark,
      mullion: { width: 0.06, depth: 0.08, surface: PAL.steelDark },
      transoms: [yP1Floor + 2.65],
      reach: 'far',
    });
    // White round perimeter columns along Phase 1 colonnade (04.jpg, 08.jpg)
    const p1ColRing = offset(p1Poly, -0.55);
    for (const p of resample(p1ColRing, 5.4, true)) {
      const gy = Math.min(yP1Floor, site.ground(p[0], p[1]));
      b.column(p[0], p[1], 0.25, gy - 0.5, yBrSoffit + 0.05, C_WALL, 'mid');
    }
    // Overhanging Level 2 concrete terrace slab capping w1186359926
    b.prism(offset(p1Poly, 0.45), yBrSoffit, yBrDeck, C_WALL, {
      top: C_FLOOR_A,
      bottom: C_WALL,
      reach: 'always',
    });
    b.railing(offset(p1Poly, 0.2), yBrDeck, 1.08, PAL.steelLight, null, true);

    // Lush two-tier shrub bed + dense hanging vine curtains draping off Phase 1's NNW terrace edge (04, 05, 08)
    const p1NorthEdge: P2[] = [
      [385.67, 21.6],
      [401.27, 26.56],
      [402.19, 23.67],
      [418.24, 28.58],
      [422.99, 25.24],
    ];
    for (let i = 0; i < p1NorthEdge.length - 1; i++) {
      const a = p1NorthEdge[i];
      const c = p1NorthEdge[i + 1];
      const segL = dist2(a, c);
      if (segL < 1.0) continue;
      const [ea, eb] = outwardEdge(a, c, 0.28, -0.96);
      // Planter hedge at slab edge
      wallBox(b, ea, eb, 0, segL, yBrDeck - 0.1, yBrDeck + 0.82, -0.25, 0.9, PAL.hedgeGreen, 'mid');
      // Hanging ferns/vines draping 0.35..0.95 m below the slab fascia (04, 08)
      const nDrape = Math.max(4, Math.round(segL / 0.72));
      for (let k = 0; k < nDrape; k++) {
        const u0 = (k / nDrape) * segL;
        const u1 = ((k + 1) / nDrape) * segL;
        const drop = 0.35 + 0.62 * (0.5 + 0.5 * Math.sin(k * 2.1 + i * 1.4));
        const depth = 0.24 + 0.16 * ((k + i) % 2);
        const leafSurf = (k + i) % 2 === 0 ? C_VINE_DARK : C_VINE_LIGHT;
        wallBox(b, ea, eb, u0 + 0.03, u1 - 0.03, yBrSoffit - drop, yBrDeck + 0.45, 0.4, 0.4 + depth, leafSurf, 'mid');
      }
      // Two-tier ground shrub bed along the red-brick footpath in front of Phase 1 (04, 08)
      const midP: P2 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
      const gShrub = site.ground(midP[0] + 0.4, midP[1] - 2.0);
      wallBox(b, ea, eb, 0.2, segL - 0.2, gShrub - 0.2, gShrub + 0.55, 0.9, 2.2, C_VINE_DARK, 'mid', false);
      wallBox(b, ea, eb, 0.4, segL - 0.4, gShrub + 0.25, gShrub + 1.05, 0.2, 1.35, C_VINE_LIGHT, 'mid', false);
    }
    // Dark grey 4-riser entry steps + steel handrail on the Phase 1 (west) side of Science Drive 2 (04, 08)
    const gP1Step = site.ground(422.5, 25.0);
    if (yP1Floor > gP1Step + 0.18) {
      b.stairs(bP2(-7.8, -5.6), bP2(-7.8, -3.2), 3.4, gP1Step - 0.04, yP1Floor, C_STEP_DARK);
      b.railing([bP2(-6.1, -5.6), bP2(-6.1, -3.2)], gP1Step + 0.35, 0.9, PAL.steelLight, null, false);
    }
    // Old rain tree with dense canopy beside the west garden edge (05, 07)
    b.tree({ x: 410.5, z: 18.5, radius: 7.5, species: 'raintree' });

    // 7b. Level 2 Bridge Deck spanning cleanly over Science Drive 2 (clear opening u = -5.2..+5.2)
    const brDeck = localRect(brC, brU, -6.0, 16.0, -6.5, 8.5);
    b.prism(brDeck, yBrSoffit, yBrDeck, C_WALL, {
      top: C_FLOOR_A,
      bottom: C_WALL,
      reach: 'always',
    });
    // Vertical-bar stainless balustrades along bridge edges
    b.railing([bP2(-5.8, -6.2), bP2(15.5, -6.2)], yBrDeck, 1.1, PAL.steelLight, null, false);
    b.railing([bP2(-5.8, 8.2), bP2(15.5, 8.2)], yBrDeck, 1.1, PAL.steelLight, null, false);

    // Bridge rail banner hung cleanly on the front stainless balustrade (03, 04, 08)
    const [railA, railB] = outwardEdge(bP2(-5.8, -6.28), bP2(5.8, -6.28), -brV[0], -brV[1]);
    wallBox(b, railA, railB, 3.6, 8.2, yBrDeck + 0.28, yBrDeck + 0.92, 0.04, 0.1, C_BANNER, 'near', false);
    wallBox(b, railA, railB, 4.1, 7.7, yBrDeck + 0.56, yBrDeck + 0.66, 0.09, 0.12, PAL.signWhite, 'near', false);

    // Recessed Level 2 curved-corner glazed lounge behind the bridge rail WITH BIG YELLOW OUTLINE (03, 04, 08!)
    const brLounge = localRect(brC, brU, -5.8, 5.2, -0.4, 7.6);
    b.prism(offset(brLounge, -0.35), yBrDeck, yBrDeck + 3.55, C_CEIL, {
      top: PAL.roofDeck,
      reach: 'mid',
      collide: false,
    });
    b.glazing(brLounge, {
      y0: yBrDeck,
      y1: yBrDeck + 3.3,
      bay: 1.9,
      closed: true,
      glass: PAL.glassDark,
      mullion: { width: 0.07, depth: 0.08, surface: PAL.steelDark },
      reach: 'mid',
      collide: false,
    });
    // Bold yellow-gold rounded outline framing the big Level 2 bridge opening (03.jpg, 04.jpg, 08.jpg)
    const [ylA, ylB] = outwardEdge(bP2(-5.6, -0.45), bP2(5.0, -0.45), -brV[0], -brV[1]);
    const ylLen = dist2(ylA, ylB);
    // Top horizontal yellow arch band + rounded chamfer ends + vertical jambs
    wallBox(b, ylA, ylB, 0.55, ylLen - 0.55, yBrDeck + 3.05, yBrDeck + 3.42, 0.02, 0.24, C_YELLOW_OUTLINE, 'far', false);
    wallBox(b, ylA, ylB, 0.0, 0.38, yBrDeck + 0.1, yBrDeck + 2.75, 0.02, 0.24, C_YELLOW_OUTLINE, 'far', false);
    wallBox(b, ylA, ylB, ylLen - 0.38, ylLen, yBrDeck + 0.1, yBrDeck + 2.75, 0.02, 0.24, C_YELLOW_OUTLINE, 'far', false);
    // Rounded-corner fillets connecting jambs to top yellow bar
    wallBox(b, ylA, ylB, 0.15, 0.72, yBrDeck + 2.68, yBrDeck + 3.22, 0.02, 0.24, C_YELLOW_OUTLINE, 'mid', false);
    wallBox(b, ylA, ylB, ylLen - 0.72, ylLen - 0.15, yBrDeck + 2.68, yBrDeck + 3.22, 0.02, 0.24, C_YELLOW_OUTLINE, 'mid', false);

    // 7c. Bridge NNW Fascia Signage: 4.5m Circular Height-Limit Sign + Yellow-Black Clearance Bar (03, 08)
    const [brFaceA, brFaceB] = outwardEdge(bP2(-6.0, -6.5), bP2(6.0, -6.5), -brV[0], -brV[1]);
    const brFaceL = dist2(brFaceA, brFaceB);
    const signRed = surf('sign', '#C82828');
    const hazardYellow = surf('sign', '#E5B818');
    const hazardBlack = surf('sign', '#1E2022');
    const signMid = brFaceL / 2;
    const signYMid = (yBrSoffit + yBrDeck) / 2 + 0.02;
    wallBox(b, brFaceA, brFaceB, signMid - 0.48, signMid + 0.48, signYMid - 0.45, signYMid + 0.45, 0.01, 0.08, signRed, 'mid');
    wallBox(b, brFaceA, brFaceB, signMid - 0.38, signMid + 0.38, signYMid - 0.35, signYMid + 0.35, 0.06, 0.11, PAL.signWhite, 'mid');
    wallText(b, brFaceA, brFaceB, '4.5m', {
      fromLeft: signMid - 0.35,
      y: signYMid - 0.09,
      height: 0.18,
      out: 0.13,
      surface: PAL.signDark,
      depth: 0.03,
      reach: 'mid',
    });
    const barU0 = signMid - 3.6;
    const barU1 = signMid + 3.6;
    const barSegs = 12;
    const barY0 = yBrSoffit - 0.28;
    const barY1 = yBrSoffit - 0.08;
    for (let k = 0; k < barSegs; k++) {
      const su0 = lerp(barU0, barU1, k / barSegs);
      const su1 = lerp(barU0, barU1, (k + 1) / barSegs);
      wallBox(
        b,
        brFaceA,
        brFaceB,
        su0,
        su1,
        barY0,
        barY1,
        -0.12,
        0.06,
        k % 2 === 0 ? hazardYellow : hazardBlack,
        'mid',
      );
    }
    for (const hu of [barU0 + 0.4, barU1 - 0.4]) {
      wallBox(b, brFaceA, brFaceB, hu - 0.04, hu + 0.04, barY1, yBrSoffit + 0.04, -0.06, 0.02, PAL.steelDark, 'near');
    }

    // 7d. East Abutment White Block beside Science Drive 2 (03.jpg left, 08.jpg left)
    const eastAbut = localRect(brC, brU, 6.2, 16.5, -5.8, 8.0);
    const gEA = site.ground(434.5, 21.5);
    b.prism(eastAbut, gEA - 1.5, yBrSoffit + 0.05, C_WALL, { reach: 'always' });
    // White overhanging ledge above the abutment at bridge deck level
    b.prism(localRect(brC, brU, 6.0, 16.8, -6.3, 8.2), yBrSoffit, yBrDeck, C_WALL, {
      top: C_FLOOR_A,
      bottom: C_WALL,
      reach: 'always',
    });

    // Dark grey raised "FRONTIER" capitals (~0.62 m tall) clearly visible on the road-facing wall above the steps (03, 08!)
    const [abRoadA, abRoadB] = outwardEdge(bP2(6.2, -5.8), bP2(6.2, 4.5), -brU[0], -brU[1]);
    wallText(b, abRoadA, abRoadB, 'FRONTIER', {
      fromLeft: 6.2,
      y: yBrSoffit - 2.15,
      height: 0.64,
      out: 0.16,
      surface: PAL.signDark,
      depth: 0.1,
      reach: 'far',
    });
    // Dark grey 4-riser steps + stainless steel handrail at the FRONTIER corner leading into the canteen (03, 08)
    const gStepE = site.ground(434.5, 27.5);
    b.stairs(bP2(6.2, -1.8), bP2(6.2, 1.4), 3.2, gStepE - 0.04, Math.max(gStepE + 0.72, yMain), C_STEP_DARK);
    b.railing([bP2(5.55, -1.8), bP2(5.55, 1.4)], gStepE + 0.42, 0.92, PAL.steelLight, null, false);
    // Thin glazed entrance canopy tucking out above the FRONTIER steps (03.jpg)
    wallBox(b, abRoadA, abRoadB, 0.2, 4.8, yBrSoffit - 1.15, yBrSoffit - 0.98, 0.02, 1.65, PAL.steelDark, 'mid', false);

    // 5 grey metal service doors on the NNW road-facing wall of the east abutment (3 wide + 2 tall narrow, 03.jpg!)
    const [eaA, eaB] = outwardEdge(bP2(6.2, -5.8), bP2(16.5, -5.8), -brV[0], -brV[1]);
    for (const [du0, du1, dh] of [
      [1.0, 2.0, 2.65],
      [2.25, 3.25, 2.55],
      [3.65, 4.9, 2.45],
      [4.95, 6.2, 2.45],
      [6.25, 7.5, 2.45],
    ] as const) {
      wallBox(b, eaA, eaB, du0 - 0.06, du1 + 0.06, gEA - 0.05, gEA + dh + 0.06, 0.0, 0.08, PAL.steelDark, 'near');
      wallBox(b, eaA, eaB, du0, du1, gEA - 0.02, gEA + dh, 0.04, 0.13, PAL.ltFascia, 'mid');
    }

    // White round portal columns flanking both lanes + sidewalks of Science Drive 2 (03, 08)
    for (const cu of [-5.2, 5.4]) {
      for (const cv of [-5.4, 1.0, 7.2]) {
        const p = bP2(cu, cv);
        const gy = site.ground(p[0], p[1]);
        b.column(p[0], p[1], 0.25, gy - 0.6, yBrSoffit + 0.05, C_WALL, 'mid');
      }
    }
    // Slender white round columns on Level 2 deck supporting the sweeping wave roof
    for (const cu of [-32, -22, -12, -5.2, 5.2, 11.2]) {
      for (const cv of [-5.4, 6.8]) {
        const p = bP2(cu, cv);
        b.column(p[0], p[1], 0.22, yBrDeck, yBrDeck + 4.35, C_WALL, 'mid');
      }
    }

    // 7e. Steep Curved Dark Blue-Grey Diamond-Shingle Folded Roof & Thick Ribbed Wave Canopy (03.jpg, 08.jpg!)
    // On the east abutment (u = +10..+20), the roof folds steeply DOWN over the white block in a curved diamond-shingle
    // hood (03.jpg left side!), then sweeps UP into the thick undulating wave fascia with dark panelled soffit over the road!
    const segs = 26;
    const waveY = (u: number): number => {
      if (u <= 8.5) {
        // Gentle undulating wave across Phase 1 (-42..0) rising to an expressive arch crest at u ≈ +7 (03.jpg!)
        const t = (u + 42.0) / 50.5;
        return yBrDeck + 3.9 + 0.82 * Math.sin(t * Math.PI * 2.25 - 0.55);
      }
      // Steep convex curved dark blue-grey diamond-shingle hood folding down over the east abutment (03.jpg left!)
      const s = Math.min(1, (u - 8.5) / 10.2);
      const yCrest = yBrDeck + 3.9 + 0.82 * Math.sin(1.0 * Math.PI * 2.25 - 0.55);
      return yCrest - 8.4 * Math.pow(s, 1.75);
    };
    const vN = -6.9;
    const vS = 9.4;
    const fasciaH = 0.92;
    const soffitOff = 0.14; // keep >= 0.08 m separation between upper roof skin and dark soffit skin!

    for (let i = 0; i < segs; i++) {
      const f0 = i / segs;
      const f1 = (i + 1) / segs;
      const u0 = lerp(-42.0, 20.2, f0);
      const u1 = lerp(-42.0, 20.2, f1);
      const y0 = waveY(u0);
      const y1 = waveY(u1);
      const du = u1 - u0;
      const dy = y1 - y0;
      const segL = Math.hypot(du, dy) || 1;
      // Outward roof normal along (brU, y)
      const nU = -dy / segL;
      const nY = du / segL;
      const topN: P3 = [brU[0] * nU, nY, brU[1] * nU];
      const botN: P3 = [-topN[0], -topN[1], -topN[2]];
      const isShingle = u1 > 10.0;
      const roofSurf = isShingle ? C_SHINGLE : PAL.roofDarkMetal;

      // Top roof skin (steep dark blue-grey diamond shingles on east hood, dark metal wave over bridge)
      b.face(
        [
          bPt(u0, vN, y0 + fasciaH),
          bPt(u1, vN, y1 + fasciaH),
          bPt(u1, vS, y1 + fasciaH),
          bPt(u0, vS, y0 + fasciaH),
        ],
        topN,
        roofSurf,
        'always',
      );
      // Dark panelled soffit underside (03.jpg, 08.jpg: #4A4E57, never plain white!)
      b.face(
        [
          bPt(u0, vS, y0 + soffitOff),
          bPt(u1, vS, y1 + soffitOff),
          bPt(u1, vN, y1 + soffitOff),
          bPt(u0, vN, y0 + soffitOff),
        ],
        botN,
        C_SOFFIT_DARK,
        'mid',
      );
      // Subtle pale panel-joint rib across the dark soffit at every 2nd segment (03.jpg, 08.jpg)
      if (i % 2 === 0 && !isShingle) {
        b.face(
          [
            bPt(u0, vS - 0.1, y0 + soffitOff - 0.05),
            bPt(u0 + 0.1, vS - 0.1, y0 + soffitOff - 0.05),
            bPt(u0 + 0.1, vN + 0.1, y0 + soffitOff - 0.05),
            bPt(u0, vN + 0.1, y0 + soffitOff - 0.05),
          ],
          botN,
          PAL.steelLight,
          'near',
        );
      }
      // Subtle diagonal diamond-shingle facet ribs along the steep east curved hood (03.jpg left)
      if (isShingle && i % 1 === 0) {
        b.face(
          [
            bPt(u0, vN + 0.1, y0 + fasciaH + 0.08),
            bPt(u0 + 0.16, vN + 0.1, y0 + dy * 0.1 + fasciaH + 0.08),
            bPt(u0 + 0.16, vS - 0.1, y0 + dy * 0.1 + fasciaH + 0.08),
            bPt(u0, vS - 0.1, y0 + fasciaH + 0.08),
          ],
          topN,
          C_SHINGLE_RIB,
          'near',
        );
      }

      // Thick ribbed dark-grey fascia edge along NNW & SSE sides (03.jpg, 08.jpg)
      b.face(
        [bPt(u0, vN, y0), bPt(u1, vN, y1), bPt(u1, vN, y1 + fasciaH), bPt(u0, vN, y0 + fasciaH)],
        [-brV[0], 0, -brV[1]],
        isShingle ? C_SHINGLE : C_SOFFIT_DARK,
        'always',
      );
      b.face(
        [bPt(u1, vS, y1), bPt(u0, vS, y0), bPt(u0, vS, y0 + fasciaH), bPt(u1, vS, y1 + fasciaH)],
        [brV[0], 0, brV[1]],
        isShingle ? C_SHINGLE : C_SOFFIT_DARK,
        'always',
      );
      // Four crisp horizontal silver-grey louvered fascia ribs along the NNW wave edge (03.jpg, 08.jpg)
      if (!isShingle) {
        for (const dyRib of [0.16, 0.36, 0.56, 0.76]) {
          b.face(
            [
              bPt(u0, vN - 0.09, y0 + dyRib),
              bPt(u1, vN - 0.09, y1 + dyRib),
              bPt(u1, vN - 0.09, y1 + dyRib + 0.06),
              bPt(u0, vN - 0.09, y0 + dyRib + 0.06),
            ],
            [-brV[0], 0, -brV[1]],
            PAL.ltFascia,
            'mid',
          );
        }
      }
    }

    // --- 8. Adjacent Frontier NE Annex (w141910524) & South 2-Storey Covered Linkway (w1086101788) ---
    const nePoly = clean(site.def(NE_ANNEX_ID).poly);
    const gNe = groundRange(site, nePoly);
    b.storeys(
      nePoly,
      { y0: gNe.min + 0.1, floors: 3, floorH: 3.4, parapet: 0.7, base: gNe.min - 1.8 },
      {
        kind: 'ribbon',
        wall: C_WALL,
        glass: PAL.glassDark,
        bay: 2.4,
        sill: 1.1,
        head: 2.5,
        reveal: 0.2,
        mullion: { width: 0.06, depth: 0.06, surface: PAL.steel },
      },
    );
    b.roof(nePoly, gNe.min + 0.1 + 3 * 3.4, 0.7, PAL.roofDeck, C_WALL);

    const sLinkPoly = clean(site.def(SOUTH_LINK_ID).poly);
    const gSL = groundRange(site, sLinkPoly);
    const ySLTop = gSL.max + 6.8;
    b.storeys(
      sLinkPoly,
      { y0: gSL.min + 0.1, floors: 2, floorH: (ySLTop - gSL.min - 0.1) / 2, parapet: 0.5, base: gSL.min - 1.8 },
      {
        kind: 'ribbon',
        wall: C_WALL,
        glass: PAL.glassDark,
        bay: 2.6,
        sill: 1.0,
        head: 2.7,
        reveal: 0.25,
        ledge: { depth: 0.45, thick: 0.16, at: 2.8, surface: PAL.roofDarkMetal },
      },
    );
    b.roof(sLinkPoly, ySLTop, 0.5, PAL.roofDarkMetal, C_WALL);
  },
});
