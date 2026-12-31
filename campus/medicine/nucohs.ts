import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  fillet,
  lerp,
  surf,
  type FacadeRecipe,
  type P2,
} from '../../bake/builder.ts';
import {
  facing,
  groundRange,
  horizLouvres,
  nuhCross,
  outwardEdge,
  PAL,
  strut,
  vertFins,
  wallBox,
  wallText,
} from './kit.ts';

/**
 * National University Centre for Oral Health, Singapore (NUCOHS, B+H + A61, 2019).
 *
 * Calibrated against nucohs-01.jpg, nucohs-02.jpg, and realism refs kent-ridge-mrt/06.jpg:
 * - Rounded SW corner wrapped in dark-blue ribbon glass below and two stacked 3-storey projecting
 *   white frames packed with dense vertical silver-white fins, with an open sky-lit truss top rim.
 * - Long south elevation with interlocking bold white C-frame ribbons, steeply sloped white steel
 *   open Warren roof-truss pergola rising eastward into the SE fluted prow, and a 2-storey warm
 *   brown/timber vertical-ribbed SE podium corner box signed `National University / Centre for Oral
 *   Health` beside a smooth grey concrete stair/lift shaft.
 * - SE vertically fluted white precast wing sliced by a deep mid-height recessed glazed sky-terrace
 *   notch with horizontal white ceiling baffle slats, crowned by NUHS cross + title.
 * - NE angled face with stepped white framing around dark vertical fin screens, protruding bronze-
 *   framed atrium box, and burgundy-red `Dentistry` sign.
 */
const WHITE_FRAME = surf('render', '#dcdfde');
const FLUTED_WHITE = surf('render', '#e2e6e8');
const GLASS_DEEP = surf('glass', '#1d3652');
const GLASS_MID = surf('glass', '#395266');
const BRONZE = surf('metal', '#7e5f4d');
const PODIUM_BROWN = surf('timber', '#7c5646');
const FIN_SILVER = surf('metal', '#bfc3c4');
const DENTISTRY_RED = surf('sign', '#8f2530');

const NUCOHS_GLASS: FacadeRecipe = {
  kind: 'curtain',
  wall: WHITE_FRAME,
  glass: GLASS_DEEP,
  spandrel: surf('glass', '#283d4f'),
  bay: 1.8,
  sill: 0.4,
  head: 3.65,
  reveal: 0.1,
  mullion: { width: 0.07, depth: 0.1, surface: PAL.midGrey },
  ledge: { depth: 0.35, thick: 0.12, at: 3.7, surface: FIN_SILVER },
  endPier: 0.4,
};

export default defineBuilding({
  id: 'medicine-nucohs',
  replaces: ['w425242348', 'w1559926568', 'w1559926567', 'w1559926569'],
  sources: [
    'dossiers/medicine/nucohs-02.jpg: rounded SW corner with stacked vertical-fin white frames & open sky-lit truss top, interlocking white C-frame ribbons on south elevation, steeply sloped white steel roof-truss pergola',
    'dossiers/medicine/nucohs-01.jpg: SE fluted white precast wing split by recessed mid-height sky-terrace notch with horizontal ceiling louvres, NUHS cross & title, NE white stepped border frames around dark vertical fin screens, bronze-framed atrium box, burgundy Dentistry sign',
    'realism refs kent-ridge-mrt/06.jpg (2022): south/SE view confirming sloped roof truss rising eastward, 2-storey warm brown vertical-ribbed SE podium corner box signed National University / Centre for Oral Health, and smooth grey concrete stair shaft beside it',
    'OSM w425242348 / w1559926568 / w1559926567 / w1559926569 footprints; B+H + A61 (11 storeys)',
  ],
  guesses: [
    'north rear elevation facing Service Block repeats the blue-grey curtain wall',
    'ground-level drop-off bay layout behind roadside trees and interior clinical floors',
  ],
  build(b, site) {
    const basePoly = clean(site.def('w1559926568').poly);
    const midPoly = clean(site.def('w1559926567').poly);
    const towerRaw = clean(site.def('w1559926569').poly);
    const g = groundRange(site, basePoly);
    const y0 = 15.0;
    const low = g.min - 1.5;

    // --- 1. Ground base podium (w1559926568, 1 tall storey ~6 m) ---
    const baseTop = y0 + 6.0;
    b.storeys(
      basePoly,
      { y0, floors: 1, floorH: 6.0, parapet: 0.6, base: low },
      {
        kind: 'curtain',
        wall: PAL.midGrey,
        glass: PAL.glassDark,
        spandrel: PAL.midGrey,
        bay: 1.5,
        sill: 0.1,
        head: 5.5,
        reveal: 0.3,
        mullion: { width: 0.14, depth: 0.35, surface: PAL.darkGrey },
      },
    );
    b.roof(basePoly, baseTop, 0.6, PAL.roofGreen, WHITE_FRAME);

    // --- 2. Lower mid-podium (w1559926567, Levels 2-4) with continuous dark-blue horizontal ribbon glass ---
    const midY0 = baseTop;
    const midFloors = 3;
    const midFH = 4.2;
    const midTop = midY0 + midFloors * midFH;
    b.storeys(
      midPoly,
      { y0: midY0, floors: midFloors, floorH: midFH, parapet: 0.7 },
      {
        ...NUCOHS_GLASS,
        glass: GLASS_DEEP,
        ledge: { depth: 0.45, thick: 0.24, at: 0, surface: WHITE_FRAME },
      },
    );
    b.roof(midPoly, midTop, 0.7, PAL.roofGreen, WHITE_FRAME);

    // Warm brown vertical-ribbed 2-storey SE podium box + adjacent grey stair shaft (kent-ridge-mrt/06.jpg)
    const timberBox = clean([
      [804.0, 114.0],
      [832.8, 114.0],
      [832.8, 123.0],
      [804.0, 123.0],
    ]);
    b.prism(timberBox, y0 + 5.8, y0 + 15.6, PODIUM_BROWN, { top: PAL.roofDeck, reach: 'far' });
    vertFins(b, ...outwardEdge([804.0, 123.0], [832.8, 123.0], 0, 1), 0.4, 28.4, y0 + 5.8, y0 + 15.6, {
      spacing: 0.9,
      width: 0.18,
      depth: 0.38,
      surface: PAL.timberLouvre,
      reach: 'mid',
    });
    vertFins(b, ...outwardEdge([832.8, 114.0], [832.8, 123.0], 1, 0), 0.4, 8.6, y0 + 5.8, y0 + 15.6, {
      spacing: 0.9,
      width: 0.18,
      depth: 0.38,
      surface: PAL.timberLouvre,
      reach: 'mid',
    });
    // Smooth concrete stair/lift shaft tucked beside the SE brown box (kent-ridge-mrt/06.jpg)
    const seShaft = clean([
      [797.5, 117.5],
      [804.0, 117.5],
      [804.0, 123.0],
      [797.5, 123.0],
    ]);
    b.prism(seShaft, low, y0 + 14.8, PAL.lightGrey, { top: PAL.roofDeck, reach: 'far' });
    b.text('National University', {
      at: [808.5, y0 + 13.4, 123.58],
      along: [1, 0],
      height: 0.72,
      surface: PAL.signWhite,
      font: 'helvetiker_bold',
      reach: 'mid',
    });
    b.text('Centre for Oral Health', {
      at: [808.5, y0 + 12.1, 123.58],
      along: [1, 0],
      height: 0.72,
      surface: PAL.signWhite,
      font: 'helvetiker_bold',
      reach: 'mid',
    });

    // --- 3. Main 8-storey upper clinical tower ---
    const towerFloors = 8;
    const towerFH = 4.05;
    const towerTop = midTop + towerFloors * towerFH;
    b.storeys(towerRaw, { y0: midTop, floors: towerFloors, floorH: towerFH, parapet: 1.0 }, (a, c) => {
      if (a[0] > 812 && c[0] > 812 && (a[1] > 100 || c[1] > 100)) {
        return { ...NUCOHS_GLASS, kind: 'blank', wall: FLUTED_WHITE };
      }
      return NUCOHS_GLASS;
    });
    b.roof(towerRaw, towerTop, 1.0, PAL.roofDeck, WHITE_FRAME);

    // --- 4. Rounded SW corner: two stacked 3-storey white frames packed with vertical fins + airy top rim (nucohs-02.jpg) ---
    const swCorner: P2[] = fillet(
      clean([
        [738.3, 102.0],
        [758.0, 102.0],
        [758.0, 122.1],
        [738.3, 122.1],
      ]),
      [0, 0, 0, 5.4],
      12,
    );
    const zones: [number, number][] = [
      [midTop + 0.2, midTop + 3.6 * towerFH],
      [midTop + 4.3 * towerFH, towerTop + 2.4], // extends slightly past roof as open sky-lit truss screen (nucohs-02.jpg)
    ];
    for (const [zy0, zy1] of zones) {
      for (const fy of [zy0, zy1 - 0.72]) {
        b.sweep(
          swCorner,
          [
            [-0.1, fy],
            [0.88, fy],
            [0.88, fy + 0.72],
            [-0.1, fy + 0.72],
          ],
          WHITE_FRAME,
          'always',
        );
      }
      for (let i = 0; i < swCorner.length; i++) {
        const a = swCorner[i];
        const c = swCorner[(i + 1) % swCorner.length];
        if (!facing(a, c, -0.7, 0.7, 0.1)) continue;
        vertFins(b, a, c, 0.05, Math.max(0.1, dist2(a, c) - 0.05), zy0 + 0.68, zy1 - 0.68, {
          spacing: 1.15,
          width: 0.12,
          depth: 0.42,
          out: 0.05,
          surface: FIN_SILVER,
          reach: 'mid',
        });
      }
    }

    // --- 5. South elevation interlocking bold white C-frame ribbons (nucohs-02.jpg) ---
    const [sA, sB] = outwardEdge([760.0, 121.9], [826.0, 121.9], 0, 1);
    const sLen = dist2(sA, sB);
    const c1Y0 = midTop + 0.4;
    const c1Y1 = midTop + 3.6 * towerFH;
    wallBox(b, sA, sB, 0, sLen, c1Y0, c1Y0 + 0.95, 0.05, 1.05, WHITE_FRAME, 'always', false);
    wallBox(b, sA, sB, 0, sLen, c1Y1 - 0.95, c1Y1, 0.05, 1.05, WHITE_FRAME, 'always', false);
    wallBox(b, sA, sB, sLen - 1.2, sLen, c1Y0, c1Y1, 0.05, 1.05, WHITE_FRAME, 'always', false);
    const c2Y0 = midTop + 4.3 * towerFH;
    const c2Y1 = towerTop + 0.9;
    wallBox(b, sA, sB, 0, sLen - 4.5, c2Y0, c2Y0 + 0.95, 0.05, 1.05, WHITE_FRAME, 'always', false);
    wallBox(b, sA, sB, 0, 1.2, c2Y0, c2Y1, 0.05, 1.05, WHITE_FRAME, 'always', false);
    wallBox(b, sA, sB, sLen - 5.7, sLen - 4.5, c2Y0, c2Y1, 0.05, 1.05, WHITE_FRAME, 'always', false);

    // --- 6. Steeply sloped open white steel Warren roof-truss pergola (nucohs-02.jpg, kent-ridge-mrt/06.jpg) ---
    const trussW: P2 = [760.0, 122.4];
    const trussE: P2 = [831.2, 122.4];
    const tyW = towerTop + 1.4;
    const tyE = towerTop + 7.2;
    strut(b, [trussW[0], tyW, trussW[1]], [trussE[0], tyE, trussE[1]], 0.92, 0.92, WHITE_FRAME, 'always');
    strut(
      b,
      [trussW[0], towerTop + 0.9, trussW[1]],
      [trussE[0], towerTop + 0.9, trussE[1]],
      0.7,
      0.7,
      WHITE_FRAME,
      'always',
    );
    const nBays = 9;
    for (let i = 0; i <= nBays; i++) {
      const t = i / nBays;
      const px = lerp(trussW[0], trussE[0], t);
      const pyTop = lerp(tyW, tyE, t);
      strut(b, [px, towerTop + 0.9, trussW[1]], [px, pyTop, trussW[1]], 0.36, 0.44, WHITE_FRAME, 'far');
      if (i < nBays) {
        const tN = (i + 1) / nBays;
        const nx = lerp(trussW[0], trussE[0], tN);
        const nyTop = lerp(tyW, tyE, tN);
        strut(b, [px, towerTop + 0.9, trussW[1]], [nx, nyTop, trussW[1]], 0.26, 0.34, WHITE_FRAME, 'far');
      }
    }
    strut(b, [trussE[0], towerTop + 0.9, trussE[1]], [trussE[0], tyE, trussE[1]], 1.1, 1.1, WHITE_FRAME, 'always');

    // --- 7. SE fluted white precast prow with recessed sky-terrace notch & ceiling baffles (nucohs-01.jpg) ---
    const [seA, seB] = outwardEdge([831.4, 121.9], [820.7, 103.4], 0.86, -0.5);
    const seLen = dist2(seA, seB);
    const seAlong: P2 = [(seA[0] - seB[0]) / seLen, (seA[1] - seB[1]) / seLen];
    const seN = edgeNormal(seA, seB);
    const cutY0 = midTop + 2.4 * towerFH;
    const cutY1 = midTop + 4.1 * towerFH;
    wallBox(b, seA, seB, 0, seLen, midY0, cutY0, 0.05, 1.5, FLUTED_WHITE, 'always', false);
    wallBox(b, seA, seB, 0, seLen, cutY1, towerTop + 6.4, 0.05, 1.5, FLUTED_WHITE, 'always', false);
    wallBox(b, seA, seB, 0.8, seLen - 0.8, cutY0, cutY1, -0.4, 0.15, GLASS_DEEP, 'far', false);
    // Horizontal white ceiling baffle slats tucked under the upper precast overhang inside the sky-terrace notch (nucohs-01.jpg)
    vertFins(b, seA, seB, 1.2, seLen - 1.2, cutY1 - 0.55, cutY1, {
      spacing: 0.95,
      width: 0.12,
      depth: 1.25,
      out: 0.18,
      surface: FLUTED_WHITE,
      reach: 'mid',
    });
    vertFins(b, seA, seB, 0.8, seLen - 0.8, cutY1 + 0.3, towerTop + 6.1, {
      spacing: 1.5,
      width: 0.14,
      depth: 0.18,
      out: 1.48,
      surface: PAL.lightGrey,
      reach: 'near',
    });
    vertFins(b, seA, seB, 0.8, seLen - 0.8, midY0 + 0.3, cutY0 - 0.3, {
      spacing: 1.5,
      width: 0.14,
      depth: 0.18,
      out: 1.48,
      surface: PAL.lightGrey,
      reach: 'near',
    });
    nuhCross(
      b,
      [seB[0] + seAlong[0] * 3.0 + seN[0] * 1.55, towerTop + 4.0, seB[1] + seAlong[1] * 3.0 + seN[1] * 1.55],
      seAlong,
      2.2,
      'far',
    );
    wallText(b, seA, seB, 'National University', {
      fromLeft: 5.0,
      y: towerTop + 4.4,
      height: 0.92,
      out: 1.58,
      surface: PAL.nuhBlue,
      reach: 'far',
    });
    wallText(b, seA, seB, 'Centre for Oral Health', {
      fromLeft: 5.0,
      y: towerTop + 3.0,
      height: 0.86,
      out: 1.58,
      surface: PAL.nuhBlue,
      reach: 'far',
    });

    // --- 8. NE angled elevation: stepped white frame, dark vertical fins, bronze atrium box & burgundy Dentistry sign (nucohs-01.jpg) ---
    const [neA, neB] = outwardEdge([817.1, 97.3], [807.3, 80.8], 0.86, -0.5);
    const neLen = dist2(neA, neB);
    // Crisp white stepped outer border framing the upper & lower fin bays
    wallBox(b, neA, neB, 0.4, neLen - 0.4, towerTop + 0.6, towerTop + 1.35, 0.05, 0.78, WHITE_FRAME, 'far', false);
    wallBox(b, neA, neB, 0.4, neLen - 0.4, cutY1 + 2.3, cutY1 + 2.95, 0.05, 0.78, WHITE_FRAME, 'far', false);
    wallBox(b, neA, neB, 0.4, neLen - 0.4, cutY0 - 2.1, cutY0 - 1.5, 0.05, 0.78, WHITE_FRAME, 'far', false);
    // Protruding bronze-brown atrium frame
    wallBox(b, neA, neB, 1.5, neLen - 2.0, cutY0 - 1.5, cutY1 + 2.3, 0.05, 0.92, BRONZE, 'far', false);
    wallBox(b, neA, neB, 2.3, neLen - 2.8, cutY0 - 0.7, cutY1 + 1.5, 0.15, 0.98, GLASS_MID, 'far', false);
    vertFins(b, neA, neB, 1.0, neLen - 1.0, cutY1 + 2.95, towerTop + 0.6, {
      spacing: 0.95,
      width: 0.16,
      depth: 0.55,
      surface: PAL.darkGrey,
      reach: 'mid',
    });
    vertFins(b, neA, neB, 1.0, neLen - 1.0, midTop + 0.5, cutY0 - 2.1, {
      spacing: 0.95,
      width: 0.16,
      depth: 0.55,
      surface: PAL.darkGrey,
      reach: 'mid',
    });
    wallText(b, neA, neB, 'Dentistry', {
      fromLeft: 3.5,
      y: towerTop - 1.8,
      height: 0.92,
      out: 0.68,
      surface: DENTISTRY_RED,
      reach: 'mid',
    });

    horizLouvres(b, [738.5, 79.5], [738.5, 60.8], 1.0, 17.5, midTop + 1.0, towerTop, {
      step: 1.35,
      thick: 0.1,
      depth: 0.4,
      surface: FIN_SILVER,
      reach: 'near',
    });
  },
});
