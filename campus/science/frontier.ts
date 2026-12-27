import {
  clean,
  defineBuilding,
  dist2,
  inside,
  lerp,
  offset,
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
  replaces: [HALL_ID, BRIDGE_ROOF_ID, NE_ANNEX_ID, SOUTH_LINK_ID],
  sources: [
    '.audit/dossiers/science/frontier-01.jpg: 2024 open-sided dining hall interior, oak timber stall bulkhead, white raised stall signs, dark green ceiling, HVLS fans, orange/white columns, timber tables',
    '.audit/dossiers/science/frontier-02.jpg: 2024 dining hall looking across curved dark floor strip, green-banded white round columns, Indian/Noodles/Japanese stalls, open sunlit side',
    '.audit/dossiers/science/frontier-03.jpg: 2022 Science Drive 2 view of sweeping undulating dark-grey ribbed-fascia bridge & canopy over the road, trailing vines, white columns',
    '.audit/dossiers/science/s16-frontier-03.jpg: 2006 blue-grey pitched/hipped roof of the original west Frontier pavilion',
    '.audit/old-src/src/landmarks/canteens.ts: Frontier walk-in canteen stall types and open-sided layout',
    'docs/sources/science.md: Frontier canteen L1 & PitStop@FoS L2, colour samples',
    'OSM w141910213, w874067395, w141910524, w1086101788: footprints',
  ],
  guesses: [
    'exact placement of the curved dark-grey floor strip and dining table grid inside w141910213',
    'Level 2 PitStop@FoS glazed pavilion footprint and curved roof profile above the dining hall',
    'stairs connecting Level 1 dining hall to Level 2 PitStop@FoS and to the Science Drive 2 bridge deck',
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

    // --- 7. Sweeping Undulating Wave-Fascia Bridge & Canopy over Science Drive 2 (w874067395, frontier-03.jpg) ---
    // Spans Science Drive 2 from Frontier/S16 east side (x≈435) westwards to S9/S10 (x≈382),
    // keeping Science Drive 2 completely open underneath (~5.0 m clear drive-through headroom).
    const brU: P2 = [0.92, -0.39]; // roughly WSW->ENE across the road
    const brV: P2 = [0.39, 0.92]; // roughly NNW->SSE along the road
    const brC: P2 = [417.0, 26.5]; // centre right above Science Drive 2
    const bPt = (du: number, dv: number, y: number): P3 => [
      brC[0] + brU[0] * du + brV[0] * dv,
      y,
      brC[1] + brU[1] * du + brV[1] * dv,
    ];
    const bP2 = (du: number, dv: number): P2 => [
      brC[0] + brU[0] * du + brV[0] * dv,
      brC[1] + brU[1] * du + brV[1] * dv,
    ];

    const yBrDeck = 21.4; // Level 2 bridge deck matching Frontier yL2 (~5.2 m above Science Drive 2!)
    // Bridge deck slab spanning from east abutment (u = +18) across road (u = 0) to west landing (u = -22)
    const brDeck = localRect(brC, brU, -24.0, 19.0, -5.5, 8.5);
    b.prism(brDeck, yBrDeck - 0.55, yBrDeck, PAL.whiteWall, {
      top: PAL.frontierFloor,
      bottom: PAL.concrete,
      reach: 'always',
    });
    // Stainless steel balustrades along north and south edges of the Level 2 bridge deck
    b.railing([bP2(-23.5, -5.2), bP2(18.5, -5.2)], yBrDeck, 1.08, PAL.steelLight, null, false);
    b.railing([bP2(-23.5, 8.2), bP2(18.5, 8.2)], yBrDeck, 1.08, PAL.steelLight, null, false);

    // East abutment white service/stair pavilion beside Science Drive 2 (frontier-03.jpg left side, clear of road!)
    const eastAbut = localRect(brC, brU, 10.6, 20.5, -5.5, 7.5);
    b.prism(eastAbut, site.ground(428, 22) - 1.5, yBrDeck - 0.5, PAL.whiteWall, { reach: 'always' });
    // Dark service doors on east abutment facing Science Drive 2
    const [eaA, eaB] = outwardEdge(bP2(10.6, -5.5), bP2(20.0, -5.5), -brV[0], -brV[1]);
    wallBox(b, eaA, eaB, 1.5, 6.5, site.ground(428, 18) + 0.1, site.ground(428, 18) + 2.4, 0.01, 0.12, PAL.louvreGrey, 'near');

    // West side trailing green planter vines & recessed dark glass under-croft (frontier-03.jpg right side)
    const westPlanter = localRect(brC, brU, -24.0, -6.5, -6.2, -4.6);
    b.prism(westPlanter, yBrDeck - 0.9, yBrDeck + 0.55, PAL.hedgeGreen, {
      top: PAL.hedgeGreen,
      bottom: PAL.hedgeGreen,
      collide: false,
      occlude: false,
      reach: 'mid',
    });
    const westUnder = localRect(brC, brU, -24.0, -8.5, -3.0, 8.0);
    b.glazing(westUnder, {
      y0: site.ground(400, 30) - 1.0,
      y1: yBrDeck - 0.5,
      bay: 2.0,
      closed: true,
      glass: PAL.glassDark,
      mullion: { width: 0.07, depth: 0.07, surface: PAL.steelDark },
      reach: 'mid',
    });

    // Clear road portal support columns flanking both lanes of Science Drive 2
    for (const cu of [-7.5, 9.6]) {
      for (const cv of [-4.6, 1.5, 7.2]) {
        const p = bP2(cu, cv);
        const gy = site.ground(p[0], p[1]);
        b.column(p[0], p[1], 0.3, gy - 0.6, yBrDeck - 0.5, PAL.concrete, 'mid');
      }
    }
    // Slender white round columns on Level 2 deck supporting the undulating wave roof
    for (const cu of [-20, -12, -4, 4, 12, 18]) {
      for (const cv of [-4.6, 6.8]) {
        const p = bP2(cu, cv);
        b.column(p[0], p[1], 0.22, yBrDeck, yBrDeck + 4.3, PAL.whiteWall, 'mid');
      }
    }

    // Undulating sweeping wave-curved dark-grey ribbed-fascia roof canopy (frontier-03.jpg!)
    const segs = 16;
    const waveY = (t: number) => yBrDeck + 3.95 + 1.05 * Math.sin(t * Math.PI * 1.65 - 0.35);
    const vN = -6.6;
    const vS = 9.4;
    const fasciaH = 0.82;
    for (let i = 0; i < segs; i++) {
      const f0 = i / segs;
      const f1 = (i + 1) / segs;
      const u0 = lerp(-26.0, 21.0, f0);
      const u1 = lerp(-26.0, 21.0, f1);
      const y0 = waveY(f0);
      const y1 = waveY(f1);
      // Top dark metal roof surface & white soffit underside
      b.face([bPt(u0, vN, y0 + fasciaH), bPt(u1, vN, y1 + fasciaH), bPt(u1, vS, y1 + fasciaH), bPt(u0, vS, y0 + fasciaH)], [0, 1, 0], PAL.roofDarkMetal, 'always');
      b.face([bPt(u0, vS, y0), bPt(u1, vS, y1), bPt(u1, vN, y1), bPt(u0, vN, y0)], [0, -1, 0], PAL.whiteWall, 'mid');
      // Crisp dark-grey ribbed front (NNW) and rear (SSE) wave fascia bands
      b.face([bPt(u0, vN, y0), bPt(u1, vN, y1), bPt(u1, vN, y1 + fasciaH), bPt(u0, vN, y0 + fasciaH)], [-brV[0], 0, -brV[1]], PAL.roofDarkMetal, 'always');
      b.face([bPt(u1, vS, y1), bPt(u0, vS, y0), bPt(u0, vS, y0 + fasciaH), bPt(u1, vS, y1 + fasciaH)], [brV[0], 0, brV[1]], PAL.roofDarkMetal, 'always');
      // Horizontal silver-grey accent ribs along the NNW fascia edge (frontier-03.jpg)
      b.face(
        [bPt(u0, vN - 0.08, y0 + 0.25), bPt(u1, vN - 0.08, y1 + 0.25), bPt(u1, vN - 0.08, y1 + 0.42), bPt(u0, vN - 0.08, y0 + 0.42)],
        [-brV[0], 0, -brV[1]],
        PAL.ltFascia,
        'mid',
      );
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
