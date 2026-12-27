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
} from '../../bake/builder.ts';
import {
  barrelVaultBox,
  ceilingFan,
  diningTable,
  frontierStall,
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
 * Walk-in open-sided hawker dining hall on Level 1 (fully enterable on foot from Science Drive 2,
 * the LT27/bus-stop side, and S9 lawn) + Level 2 PitStop@FoS air-con pavilion under a sweeping
 * curved grey standing-seam roof, plus the original pyramid-roofed west pavilion and the undulating
 * wave-fascia bridge canopy over Science Drive 2.
 *
 * Synthesizes:
 * - frontier-01.jpg & frontier-02.jpg (2024): white round columns with dark-green and orange lower
 *   bands, exposed dark charcoal-green ceiling with large HVLS fans & pendant drum lights, warm oak
 *   timber bulkhead over the stalls with white raised block letters, beige/grey tile floor with a
 *   curved dark-grey walkway strip, timber-top tables with black & silver chairs.
 * - frontier-03.jpg (2022): two-level grey curved wave-fascia bridge/canopy spanning Science Drive 2,
 *   open clear roadway below, trailing green vines on west side, white columns and stainless rails.
 * - s16-frontier-03.jpg (2006): original west pavilion with square blue-grey hipped/pyramid metal roof.
 * - old-src/src/landmarks/canteens.ts: Frontier walk-in stall roster and open-sided layout.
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

export default defineBuilding({
  id: 'science-frontier',
  replaces: [HALL_ID, PHASE1_ID, BRIDGE_ROOF_ID, NE_ANNEX_ID, SOUTH_LINK_ID],
  sources: [
    '.audit/dossiers/science/frontier-01.jpg: 2024 open-sided dining hall interior, oak timber stall bulkhead, white raised stall signs, dark green ceiling, HVLS fans, orange/white columns, timber tables',
    '.audit/dossiers/science/frontier-02.jpg: 2024 dining hall looking across curved dark floor strip, green-banded white round columns, Indian/Noodles/Japanese stalls, open sunlit side',
    '.audit/dossiers/science/frontier-03.jpg: 2022 Science Drive 2 view of sweeping undulating dark-grey ribbed-fascia bridge & canopy over the road, 4.5m height-limit sign, recessed Phase 1 glass hall behind white round columns, trailing green vines, white east abutment with paired grey service doors',
    '.audit/dossiers/science/s16-frontier-03.jpg: 2006 blue-grey pitched/hipped roof of the original west Frontier pavilion',
    '.audit/old-src/src/landmarks/canteens.ts: Frontier walk-in canteen stall types and open-sided layout',
    'docs/sources/science.md: Frontier canteen L1, Phase 1 air-con hall w1186359926, KartaView 8315593/1178 (4.5 m sign & yellow-black height bar, railed L2 terrace, vines), PitStop@FoS L2, colour samples',
    'OSM w141910213, w1186359926, w874067395, w141910524, w1086101788: footprints',
  ],
  guesses: [
    'exact placement of the curved dark-grey floor strip and dining table grid inside w141910213',
    'Level 2 PitStop@FoS glazed pavilion footprint and curved roof profile above the dining hall',
    'stairs connecting Level 1 dining hall to Level 2 PitStop@FoS and to the Science Drive 2 bridge deck',
    'south side of Phase 1 air-con hall w1186359926 repeats the glazed shopfront and white column colonnade',
    'plain white utility/linkway treatment for adjacent annexes w141910524 and w1086101788',
  ],
  grades: [
    // Level the main walk-in canteen hall floor at 15.95 m so the terrain never pokes through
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
    // Granite-sett forecourt paths around Frontier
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

    // Key floor & roof levels (terrain around hall is ~14.5..17.0 m; graded pad is 15.95 m)
    const yMain = 16.05; // Walk-in Level 1 dining hall floor
    const yCeil = yMain + 4.85; // 20.9 m exposed dark charcoal-green ceiling soffit
    const yL2 = yCeil + 0.35; // 21.25 m Level 2 PitStop@FoS deck
    const yL2Ceil = yL2 + 3.6; // 24.85 m Level 2 roof eaves

    // Local frame aligned with the long NW edge of Frontier: u along WSW->ENE, v pointing SE into the hall
    const uAx: P2 = [0.905, -0.425];
    const vAx: P2 = [0.425, 0.905];
    const yaw = Math.atan2(uAx[1], uAx[0]);
    const origin: P2 = [473.0, 12.0];
    const fPt = (u: number, v: number): P2 => [
      origin[0] + uAx[0] * u + vAx[0] * v,
      origin[1] + uAx[1] * u + vAx[1] * v,
    ];

    // --- 1. Level 1 Walk-in Floor Slab, Curved Strip & Perimeter Entry Steps ---
    b.prism(hallPoly, yBase, yMain, PAL.plinth, { top: PAL.frontierFloor, reach: 'always' });

    // Curved dark-grey floor accent strip sweeping across the open dining hall (frontier-02.jpg)
    const stripPts: P2[] = [];
    const stripBack: P2[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = -1 + (2 * i) / 10;
      const u = t * 24;
      const v = 5.5 + 4.2 * Math.sin(t * 1.4);
      stripPts.push(fPt(u, v - 0.55));
      stripBack.unshift(fPt(u, v + 0.55));
    }
    b.prism(clean([...stripPts, ...stripBack]), yMain - 0.04, yMain + 0.02, PAL.frontierStrip, {
      reach: 'near',
      collide: false,
      occlude: false,
    });

    // Walkable entry steps connecting the floor to surrounding ground where terrain dips or rises
    const stepSpots: [P2, P2, number][] = [
      // NW side from S16 / Science Drive 2
      [fPt(-26, -15.5), fPt(-26, -12.5), 5.0],
      // NE bus-stop / LT27 side
      [fPt(28, -14.5), fPt(28, -11.2), 6.0],
      // SE lawn entrance
      [fPt(10, 23.5), fPt(10, 20.5), 6.0],
      // SW S9 lawn side (slight drop into hall from 17.0 m lawn)
      [fPt(-18, 22.0), fPt(-18, 25.0), 5.0],
    ];
    for (const [a, c, w] of stepSpots) {
      const ga = site.ground(a[0], a[1]);
      const gc = site.ground(c[0], c[1]);
      if (Math.abs(ga - yMain) > 0.2) {
        if (ga < yMain) b.stairs(a, c, w, ga - 0.05, yMain, PAL.granitePath);
        else b.stairs(c, a, w, yMain, Math.max(ga, gc) + 0.05, PAL.granitePath);
      }
    }

    // --- 2. Open-Sided Column Grid (White Round Columns with Dark-Green & Orange Sleeves) ---
    const colUs = [-26, -18, -10, -2, 6, 14, 22, 30];
    const colVs = [-10.5, -2.5, 5.5, 13.5, 20.5];
    for (let iu = 0; iu < colUs.length; iu++) {
      for (let iv = 0; iv < colVs.length; iv++) {
        const p = fPt(colUs[iu], colVs[iv]);
        if (!inside(hallPoly, p[0], p[1])) continue;
        // Skip columns that would land inside the stall counters
        if (colVs[iv] < -8.0 && colUs[iu] > -24 && colUs[iu] < 24) continue;
        const isOrange = iv === 1 && (iu === 2 || iu === 5);
        const sleeve = isOrange ? PAL.frontierOrange : PAL.frontierGreen;
        // Dark-green or orange lower bumper sleeve (frontier-01.jpg, frontier-02.jpg)
        b.column(p[0], p[1], 0.28, yMain, yMain + 2.05, sleeve, 'mid');
        // Upper white shaft up to dark ceiling
        b.column(p[0], p[1], 0.27, yMain + 2.05, yCeil, PAL.whiteWall, 'mid');
      }
    }

    // --- 3. Food Stall Row along the NW Side (frontier-01.jpg, frontier-02.jpg) ---
    // Stall front faces SE (+vAx) into the dining hall
    const rowStart = fPt(-20.0, -9.2);
    const rowEnd = fPt(20.5, -9.2);
    const [stA, stB] = outwardEdge(rowStart, rowEnd, vAx[0], vAx[1]);
    const rowLen = dist2(stA, stB);
    const slotW = rowLen / STALLS.length;
    STALLS.forEach((name, i) => {
      frontierStall(b, stA, stB, i * slotW, (i + 1) * slotW, yMain, yCeil - yMain, name);
    });

    // Small drinks / tray-return island pavilion near the west end (frontier-02.jpg right side)
    const islandRing = localRect(fPt(-18.5, 6.5), uAx, -3.2, 3.2, -2.0, 2.0);
    b.prism(islandRing, yMain, yMain + 1.05, PAL.whiteWall, { top: PAL.steelDark, reach: 'near' });
    b.prism(localRect(fPt(-18.5, 6.5), uAx, -3.4, 3.4, -2.2, 2.2), yMain + 2.6, yMain + 3.45, PAL.frontierCeil, {
      reach: 'near',
      collide: false,
    });

    // --- 4. Dining Furniture & HVLS Ceiling Fans ---
    for (let u = -22; u <= 28; u += 4.2) {
      for (const v of [-2.8, 1.4, 8.8, 13.0, 17.2]) {
        // Keep generous clear walkways around the curved floor strip, island kiosk, and stair
        if (u > -24 && u < -13 && v > 2.5 && v < 10.5) continue;
        if (u > 19 && u < 26 && v > 12 && v < 18) continue; // stair clearance
        const p = fPt(u, v);
        if (!inside(offset(hallPoly, -2.2), p[0], p[1])) continue;
        diningTable(b, p[0], p[1], yMain, yaw, (Math.round(u + v) & 1) === 0);
      }
    }

    // Large HVLS industrial ceiling fans & structural ceiling beams (frontier-01.jpg, frontier-02.jpg)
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
    for (const bu of [-22, -12, -2, 8, 18, 28]) {
      const p = fPt(bu, 4.0);
      b.box([p[0], yCeil - 0.35, p[1]], [0.35, 0.35, 26.0], PAL.frontierCeil, {
        yaw,
        reach: 'mid',
        collide: false,
      });
    }

    // --- 5. Level 1 Ceiling / Level 2 Deck + Walkable Stair to PitStop@FoS ---
    const stairHole = localRect(fPt(22.5, 15.0), uAx, -4.2, 4.2, -1.6, 1.6);
    b.prism(hallPoly, yCeil, yL2, PAL.whiteWall, {
      holes: [stairHole],
      top: PAL.frontierFloor,
      bottom: PAL.frontierCeil,
      reach: 'always',
    });
    // Wide walkable stair up to Level 2 PitStop@FoS
    b.stairs(fPt(17.5, 15.0), fPt(26.5, 15.0), 2.4, yMain, yL2, PAL.concrete);
    b.railing(
      [fPt(18.3, 13.4), fPt(26.7, 13.4), fPt(26.7, 16.6), fPt(18.3, 16.6)],
      yL2,
      1.05,
      PAL.steelLight,
      null,
      false,
    );
    // Perimeter safety railing around Level 2 open terrace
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
    // Sweeping curved overhanging grey standing-seam roof over Frontier Phase 2
    barrelVaultBox(b, fPt(5.0, 4.0), uAx, 35.5, 22.0, yL2Ceil - 0.15, 2.35, {
      roofSurf: PAL.roofDarkMetal,
      gableSurf: PAL.roofMetal,
      soffitSurf: PAL.frontierCeil,
      segs: 12,
      thick: 0.28,
      reach: 'always',
    });

    // Original square blue-grey hipped/pyramid roof pavilion at west end (s16-frontier-03.jpg)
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
    b.prism(localRect(westC, uAx, -pyW, pyW, -pyW, pyW), yPy - 0.22, yPy, PAL.whiteWall, {
      bottom: PAL.frontierCeil,
      collide: false,
      occlude: false,
      reach: 'mid',
    });

    // "FRONTIER" sign on the NW / S16-facing fascia and SE lawn-facing fascia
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

    // --- 7. Frontier Phase 1 Air-Con Glass Hall (w1186359926) & Science Drive 2 Bridge Passage (w874067395) ---
    // Centered cleanly on the actual Science Drive 2 carriageway under the bridge ([427.04, 23.05] -> [433.18, 37.47]).
    // brU runs WSW->ENE across the road; brV runs NNW->SSE along Science Drive 2.
    const brU: P2 = [0.922, -0.387];
    const brV: P2 = [0.387, 0.922];
    const brC: P2 = [429.5, 29.0]; // road centreline right under the bridge
    const bPt = (du: number, dv: number, y: number): P3 => [
      brC[0] + brU[0] * du + brV[0] * dv,
      y,
      brC[1] + brU[1] * du + brV[1] * dv,
    ];
    const bP2 = (du: number, dv: number): P2 => [
      brC[0] + brU[0] * du + brV[0] * dv,
      brC[1] + brU[1] * du + brV[1] * dv,
    ];

    const yBrSoffit = 21.2; // ~4.65 m clear headroom over Science Drive 2 (16.55 m), matching 4.5 m height limit!
    const yBrDeck = 21.78; // Level 2 bridge & planted terrace deck (0.58 m thick white concrete slab)

    // 7a. Frontier Phase 1 (air-con) single-storey glass hall on its surveyed footprint w1186359926 (frontier-03.jpg right)
    const p1Poly = clean(site.def(PHASE1_ID).poly);
    const gP1 = groundRange(site, p1Poly);
    const yP1Floor = gP1.mid + 0.15; // ~17.0 m single-storey floor seated cleanly on ground
    // Base floor slab & recessed dark-glazed shopfront hall (full-height glass behind white round colonnade!)
    b.prism(p1Poly, gP1.min - 1.6, yP1Floor, PAL.plinth, { top: PAL.frontierFloor, reach: 'always' });
    const p1GlassRing = offset(p1Poly, -1.65);
    // Dark interior backing & dark green ceiling inside the air-con hall so it reads deep & glazed, never a flat solid box
    b.prism(offset(p1Poly, -2.1), yP1Floor, yBrSoffit - 0.05, PAL.frontierCeil, {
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
    // White round structural columns standing along the overhanging perimeter colonnade of w1186359926 (frontier-03.jpg)
    const p1ColRing = offset(p1Poly, -0.55);
    for (const p of resample(p1ColRing, 5.4, true)) {
      const gy = Math.min(yP1Floor, site.ground(p[0], p[1]));
      b.column(p[0], p[1], 0.25, gy - 0.5, yBrSoffit + 0.05, PAL.whiteWall, 'mid');
      // Subtle dark-green lower sleeve matching Frontier's column family (frontier-01/02)
      b.column(p[0], p[1], 0.262, yP1Floor, yP1Floor + 1.15, PAL.frontierGreen, 'near');
    }
    // Overhanging Level 2 concrete terrace slab capping w1186359926 (joins seamlessly into bridge deck)
    b.prism(offset(p1Poly, 0.45), yBrSoffit, yBrDeck, PAL.whiteWall, {
      top: PAL.frontierFloor,
      bottom: PAL.whiteWall,
      reach: 'always',
    });
    // Stainless steel railing around Phase 1 Level 2 terrace
    b.railing(offset(p1Poly, 0.2), yBrDeck, 1.08, PAL.steelLight, null, true);

    // Planted green terrace lip & dense overhanging trailing vines along the north/NNW edge of w1186359926 (frontier-03.jpg!)
    const vineGreenDark = surf('hedge', '#375A28');
    const vineGreenLight = surf('hedge', '#4E7634');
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
      // Continuous planter hedge sitting along the Level 2 slab edge
      const [ea, eb] = outwardEdge(a, c, 0.28, -0.96);
      wallBox(b, ea, eb, 0, segL, yBrDeck - 0.1, yBrDeck + 0.72, -0.25, 0.85, PAL.hedgeGreen, 'mid');
      // Organic staggered hanging vine curtains draping 0.3..0.78 m below the white slab fascia (frontier-03.jpg)
      const nDrape = Math.max(4, Math.round(segL / 0.78));
      for (let k = 0; k < nDrape; k++) {
        const u0 = (k / nDrape) * segL;
        const u1 = ((k + 1) / nDrape) * segL;
        const drop = 0.28 + 0.48 * (0.5 + 0.5 * Math.sin(k * 1.9 + i * 1.3));
        const depth = 0.22 + 0.14 * ((k + i) % 2);
        const leafSurf = (k + i) % 2 === 0 ? vineGreenDark : vineGreenLight;
        wallBox(b, ea, eb, u0 + 0.03, u1 - 0.03, yBrSoffit - drop, yBrDeck + 0.42, 0.4, 0.4 + depth, leafSurf, 'mid');
      }
    }

    // 7b. Level 2 Bridge Deck spanning cleanly over Science Drive 2 (clear opening u = -5.2..+5.2!)
    const brDeck = localRect(brC, brU, -6.0, 16.0, -6.5, 8.5);
    b.prism(brDeck, yBrSoffit, yBrDeck, PAL.whiteWall, {
      top: PAL.frontierFloor,
      bottom: PAL.whiteWall,
      reach: 'always',
    });
    // Stainless steel vertical-bar balustrades along north (NNW) and south (SSE) edges of the bridge deck
    b.railing([bP2(-5.8, -6.2), bP2(15.5, -6.2)], yBrDeck, 1.1, PAL.steelLight, null, false);
    b.railing([bP2(-5.8, 8.2), bP2(15.5, 8.2)], yBrDeck, 1.1, PAL.steelLight, null, false);

    // Recessed Level 2 dark-glazed lounge/corridor box behind the bridge railing above the road (frontier-03.jpg upper center)
    const brLounge = localRect(brC, brU, -5.8, 5.2, 0.2, 7.6);
    b.prism(offset(brLounge, -0.35), yBrDeck, yBrDeck + 3.55, PAL.frontierCeil, {
      top: PAL.roofDeck,
      reach: 'mid',
      collide: false,
    });
    b.glazing(brLounge, {
      y0: yBrDeck,
      y1: yBrDeck + 3.5,
      bay: 1.9,
      closed: true,
      glass: PAL.glassDark,
      mullion: { width: 0.07, depth: 0.08, surface: PAL.steelDark },
      reach: 'mid',
      collide: false,
    });

    // 7c. Bridge NNW Fascia Signage: 4.5m Circular Height-Limit Sign + Yellow-Black Height Bar (frontier-03.jpg & KV 8315593)
    const [brFaceA, brFaceB] = outwardEdge(bP2(-6.0, -6.5), bP2(6.0, -6.5), -brV[0], -brV[1]);
    const brFaceL = dist2(brFaceA, brFaceB); // 12.0 m, centre at u = 6.0 m
    const signRed = surf('sign', '#C82828');
    const hazardYellow = surf('sign', '#E5B818');
    const hazardBlack = surf('sign', '#1E2022');
    // Circular red-bordered white 4.5m sign mounted dead-centre on the white concrete bridge fascia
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
    // Yellow-black striped height clearance bar suspended cleanly below the NNW fascia across the carriageway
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
    // Thin hanger rods suspending the height bar from the soffit
    for (const hu of [barU0 + 0.4, barU1 - 0.4]) {
      wallBox(b, brFaceA, brFaceB, hu - 0.04, hu + 0.04, barY1, yBrSoffit + 0.04, -0.06, 0.02, PAL.steelDark, 'near');
    }

    // 7d. East Abutment White Pavilion beside Science Drive 2 (frontier-03.jpg left side — clear of roadway & sidewalk!)
    const eastAbut = localRect(brC, brU, 6.2, 16.5, -5.8, 8.0);
    b.prism(eastAbut, site.ground(436, 25) - 1.5, yBrSoffit + 0.05, PAL.whiteWall, { reach: 'always' });
    // Paired narrow vertical grey-blue metal service doors on NNW face of east abutment (frontier-03.jpg left)
    const [eaA, eaB] = outwardEdge(bP2(6.2, -5.8), bP2(16.5, -5.8), -brV[0], -brV[1]);
    const gEA = site.ground(434, 21);
    for (const [du0, du1] of [
      [1.4, 2.55],
      [3.15, 4.3],
    ] as const) {
      wallBox(b, eaA, eaB, du0 - 0.08, du1 + 0.08, gEA - 0.1, gEA + 2.55, 0.0, 0.09, PAL.steelDark, 'near');
      wallBox(b, eaA, eaB, du0, du1, gEA - 0.05, gEA + 2.48, 0.04, 0.13, PAL.louvreGrey, 'mid');
    }
    // White round portal columns flanking both lanes + sidewalks of Science Drive 2 (frontier-03.jpg)
    for (const cu of [-5.2, 5.4]) {
      for (const cv of [-5.4, 1.0, 7.2]) {
        const p = bP2(cu, cv);
        const gy = site.ground(p[0], p[1]);
        b.column(p[0], p[1], 0.26, gy - 0.6, yBrSoffit + 0.05, PAL.whiteWall, 'mid');
      }
    }
    // Slender white round columns on Level 2 deck supporting the sweeping wave roof
    for (const cu of [-32, -22, -12, -5.2, 5.2, 12.5]) {
      for (const cv of [-5.4, 6.8]) {
        const p = bP2(cu, cv);
        b.column(p[0], p[1], 0.22, yBrDeck, yBrDeck + 4.35, PAL.whiteWall, 'mid');
      }
    }

    // 7e. Sweeping Undulating Wave-Curved Dark-Grey Ribbed-Fascia Roof Canopy (frontier-03.jpg!)
    // Spans from Phase 1 west end (u = -40) over Science Drive 2 (u = 0) and curves gracefully down at the east abutment (u = +17)
    const segs = 22;
    const waveY = (t: number) => {
      // Gentle double-wave over Phase 1 & road, rising slightly at the left-of-road arch and sweeping down smoothly at the east end (t -> 1)
      const arch = 0.72 * Math.sin(t * Math.PI * 2.1 - 0.45);
      const eastDrop = t > 0.78 ? -2.4 * ((t - 0.78) / 0.22) ** 2 : 0;
      return yBrDeck + 3.85 + arch + eastDrop;
    };
    const vN = -6.8;
    const vS = 9.4;
    const fasciaH = 0.88;
    for (let i = 0; i < segs; i++) {
      const f0 = i / segs;
      const f1 = (i + 1) / segs;
      const u0 = lerp(-42.0, 17.5, f0);
      const u1 = lerp(-42.0, 17.5, f1);
      const y0 = waveY(f0);
      const y1 = waveY(f1);
      // Top dark metal standing-seam roof surface & crisp white soffit underside
      b.face(
        [bPt(u0, vN, y0 + fasciaH), bPt(u1, vN, y1 + fasciaH), bPt(u1, vS, y1 + fasciaH), bPt(u0, vS, y0 + fasciaH)],
        [0, 1, 0],
        PAL.roofDarkMetal,
        'always',
      );
      b.face(
        [bPt(u0, vS, y0), bPt(u1, vS, y1), bPt(u1, vN, y1), bPt(u0, vN, y0)],
        [0, -1, 0],
        PAL.whiteWall,
        'mid',
      );
      // Crisp dark-grey wave fascia bands on NNW and SSE edges
      b.face(
        [bPt(u0, vN, y0), bPt(u1, vN, y1), bPt(u1, vN, y1 + fasciaH), bPt(u0, vN, y0 + fasciaH)],
        [-brV[0], 0, -brV[1]],
        PAL.roofDarkMetal,
        'always',
      );
      b.face(
        [bPt(u1, vS, y1), bPt(u0, vS, y0), bPt(u0, vS, y0 + fasciaH), bPt(u1, vS, y1 + fasciaH)],
        [brV[0], 0, brV[1]],
        PAL.roofDarkMetal,
        'always',
      );
      // Three crisp horizontal corrugated silver-grey accent ribs along the NNW fascia edge (frontier-03.jpg)
      for (const dy of [0.18, 0.42, 0.66]) {
        b.face(
          [
            bPt(u0, vN - 0.06, y0 + dy),
            bPt(u1, vN - 0.06, y1 + dy),
            bPt(u1, vN - 0.06, y1 + dy + 0.08),
            bPt(u0, vN - 0.06, y0 + dy + 0.08),
          ],
          [-brV[0], 0, -brV[1]],
          PAL.ltFascia,
          'mid',
        );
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
        wall: PAL.whiteWall,
        glass: PAL.glassDark,
        bay: 2.4,
        sill: 1.1,
        head: 2.5,
        reveal: 0.2,
        mullion: { width: 0.06, depth: 0.06, surface: PAL.steel },
      },
    );
    b.roof(nePoly, gNe.min + 0.1 + 3 * 3.4, 0.7, PAL.roofDeck, PAL.whiteWall);

    const sLinkPoly = clean(site.def(SOUTH_LINK_ID).poly);
    const gSL = groundRange(site, sLinkPoly);
    const ySLTop = gSL.max + 6.8;
    b.storeys(
      sLinkPoly,
      { y0: gSL.min + 0.1, floors: 2, floorH: (ySLTop - gSL.min - 0.1) / 2, parapet: 0.5, base: gSL.min - 1.8 },
      {
        kind: 'ribbon',
        wall: PAL.whiteWall,
        glass: PAL.glassDark,
        bay: 2.6,
        sill: 1.0,
        head: 2.7,
        reveal: 0.25,
        ledge: { depth: 0.45, thick: 0.16, at: 2.8, surface: PAL.roofDarkMetal },
      },
    );
    b.roof(sLinkPoly, ySLTop, 0.5, PAL.roofDarkMetal, PAL.whiteWall);
  },
});
