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
 * National University Centre for Oral Health, Singapore (NUCOHS).
 *
 * Sculptural 11-storey clinical tower (B+H Architects + A61, 2019):
 * - Rounded SW corner wrapped in dark-blue ribbon glass below and two stacked 3-storey projecting
 *   white frames packed with dense vertical silver-white aluminium sunshade fins above (nucohs-02.jpg)
 * - Long south elevation with interlocking white C-frame ribbons, horizontal glass & louvres,
 *   a 2-storey warm timber-louvred lower podium box signed National University Centre for Oral Health,
 *   and an angled white steel roof-truss pergola sloping up from west to east (nuh-main-02.jpg)
 * - SE vertically fluted white precast wing sliced by a deep mid-height glazed sky-terrace cut-out
 *   with NUHS cross + title at top, and angled NE face with bronze-framed atrium bays & Dentistry sign
 *   (nucohs-01.jpg).
 */
const WHITE_FRAME = surf('render', '#e6e9ea');
const FLUTED_WHITE = surf('render', '#dfe3e5');
const GLASS_DEEP = surf('glass', '#1d3652');
const GLASS_MID = surf('glass', '#395266');
const BRONZE = surf('metal', '#7e5f4d');
const FIN_SILVER = surf('metal', '#cfd5d8');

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
    'dossiers/medicine/nucohs-02.jpg: rounded SW corner with stacked vertical-fin white frames, interlocking white C-frame ribbons on south elevation, angled white steel roof-truss pergola',
    'dossiers/medicine/nucohs-01.jpg: SE fluted white precast wing split by recessed mid-height sky terrace, NUHS logo & title, NE dark vertical fin screens, bronze-framed atrium bays, Dentistry sign',
    'dossiers/medicine/nuh-main-02.jpg: south elevation silhouette showing sloped roof truss rising eastward and 2-storey warm timber-louvred lower podium corner',
    'OSM w425242348 / w1559926568 / w1559926567 / w1559926569 footprints; B+H + A61 (11 storeys)',
  ],
  guesses: [
    'north rear elevation facing Service Block repeats the blue-grey curtain wall',
    'ground-level drop-off bay layout behind roadside trees',
  ],
  build(b, site) {
    const basePoly = clean(site.def('w1559926568').poly);
    const midPoly = clean(site.def('w1559926567').poly);
    const towerRaw = clean(site.def('w1559926569').poly);
    const g = groundRange(site, basePoly);
    const y0 = 15.0; // south/west street datum
    const low = g.min - 1.5;

    // --- Ground base podium (w1559926568, 1 tall storey ~6 m)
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

    // --- Lower mid-podium (w1559926567, Levels 2-4, +6m..+19.5m) with continuous dark-blue horizontal ribbon glass
    const midY0 = baseTop;
    const midFloors = 3;
    const midFH = 4.2;
    const midTop = midY0 + midFloors * midFH; // y0 + 18.6 m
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

    // Warm timber vertical-louvre 2-storey podium box on the SE/S corner (nuh-main-02.jpg lower right)
    const timberBox = clean([
      [804.0, 114.0],
      [832.8, 114.0],
      [832.8, 123.0],
      [804.0, 123.0],
    ]);
    b.prism(timberBox, y0 + 5.8, y0 + 15.2, PAL.glassDark, { top: PAL.roofDeck, reach: 'far' });
    vertFins(b, ...outwardEdge([804.0, 123.0], [832.8, 123.0], 0, 1), 0.4, 28.4, y0 + 5.8, y0 + 15.2, {
      spacing: 0.85,
      width: 0.22,
      depth: 0.45,
      surface: PAL.timberLouvre,
      reach: 'mid',
    });
    vertFins(b, ...outwardEdge([832.8, 114.0], [832.8, 123.0], 1, 0), 0.4, 8.6, y0 + 5.8, y0 + 15.2, {
      spacing: 0.85,
      width: 0.22,
      depth: 0.45,
      surface: PAL.timberLouvre,
      reach: 'mid',
    });
    b.text('Centre for Oral Health', {
      at: [808.5, y0 + 12.2, 123.65],
      along: [1, 0],
      height: 0.82,
      surface: PAL.signWhite,
      font: 'helvetiker_bold',
      reach: 'mid',
    });

    // --- Main 8-storey upper clinical tower (Levels 5-12, midTop .. top ~ y0 + 51 m)
    const towerFloors = 8;
    const towerFH = 4.05;
    const towerTop = midTop + towerFloors * towerFH; // y0 + 51.0 m (~66.0 m abs)
    b.storeys(towerRaw, { y0: midTop, floors: towerFloors, floorH: towerFH, parapet: 1.0 }, (a, c) => {
      // Only the SE fluted white precast wing (x > 812 on BOTH ends) is blank fluted white
      if (a[0] > 812 && c[0] > 812 && (a[1] > 100 || c[1] > 100)) {
        return { ...NUCOHS_GLASS, kind: 'blank', wall: FLUTED_WHITE };
      }
      return NUCOHS_GLASS;
    });
    b.roof(towerRaw, towerTop, 1.0, PAL.roofDeck, WHITE_FRAME);

    // --- Rounded SW corner: two stacked 3-storey projecting white frames packed with vertical fins (nucohs-02.jpg)
    const swCorner: P2[] = fillet(
      clean([
        [738.3, 102.0],
        [758.0, 102.0],
        [758.0, 122.1],
        [738.3, 122.1],
      ]),
      [0, 0, 0, 5.2],
      12,
    );
    // Extract the outer SW arc/legs (west face -> rounded corner -> south leg)
    const swPath: P2[] = [];
    for (const p of swCorner) {
      if (p[0] < 757.5 || p[1] > 102.5) swPath.push(p);
    }
    const zones: [number, number][] = [
      [midTop + 0.2, midTop + 3.6 * towerFH],
      [midTop + 4.3 * towerFH, towerTop + 1.0],
    ];
    for (const [zy0, zy1] of zones) {
      // Top & bottom bold projecting white frame ledges wrapping the rounded SW corner
      for (const fy of [zy0, zy1 - 0.75]) {
        b.sweep(
          swCorner,
          [
            [-0.1, fy],
            [0.85, fy],
            [0.85, fy + 0.75],
            [-0.1, fy + 0.75],
          ],
          WHITE_FRAME,
          'always',
        );
      }
      // Dense vertical silver-white sunshade fins across the SW corner zone
      for (let i = 0; i < swCorner.length; i++) {
        const a = swCorner[i];
        const c = swCorner[(i + 1) % swCorner.length];
        if (!facing(a, c, -0.7, 0.7, 0.1)) continue;
        vertFins(b, a, c, 0.05, Math.max(0.1, dist2(a, c) - 0.05), zy0 + 0.7, zy1 - 0.7, {
          spacing: 1.05,
          width: 0.16,
          depth: 0.65,
          out: 0.05,
          surface: FIN_SILVER,
          reach: 'mid',
        });
      }
    }

    // --- South elevation interlocking bold white C-frame ribbons (nucohs-02.jpg & nuh-main-02.jpg)
    const [sA, sB] = outwardEdge([760.0, 121.9], [826.0, 121.9], 0, 1);
    const sLen = dist2(sA, sB);
    // Lower C-frame (Levels 5..8)
    const c1Y0 = midTop + 0.4;
    const c1Y1 = midTop + 3.6 * towerFH;
    wallBox(b, sA, sB, 0, sLen, c1Y0, c1Y0 + 0.95, 0.05, 1.05, WHITE_FRAME, 'always');
    wallBox(b, sA, sB, 0, sLen, c1Y1 - 0.95, c1Y1, 0.05, 1.05, WHITE_FRAME, 'always');
    wallBox(b, sA, sB, sLen - 1.2, sLen, c1Y0, c1Y1, 0.05, 1.05, WHITE_FRAME, 'always');
    // Upper C-frame (Levels 9..12)
    const c2Y0 = midTop + 4.3 * towerFH;
    const c2Y1 = towerTop + 0.9;
    wallBox(b, sA, sB, 0, sLen - 4.5, c2Y0, c2Y0 + 0.95, 0.05, 1.05, WHITE_FRAME, 'always');
    wallBox(b, sA, sB, 0, 1.2, c2Y0, c2Y1, 0.05, 1.05, WHITE_FRAME, 'always');
    wallBox(b, sA, sB, sLen - 5.7, sLen - 4.5, c2Y0, c2Y1, 0.05, 1.05, WHITE_FRAME, 'always');

    // --- Signature angled open white steel roof-truss pergola sloping up from SW to SE (nuh-main-02.jpg, nucohs-02.jpg)
    const trussW: P2 = [760.0, 122.4];
    const trussE: P2 = [831.2, 122.4];
    const tyW = towerTop + 1.2;
    const tyE = towerTop + 6.4;
    // Sloped top chord & horizontal bottom chord
    strut(b, [trussW[0], tyW, trussW[1]], [trussE[0], tyE, trussE[1]], 0.9, 0.9, WHITE_FRAME, 'always');
    strut(
      b,
      [trussW[0], towerTop + 0.9, trussW[1]],
      [trussE[0], towerTop + 0.9, trussE[1]],
      0.7,
      0.7,
      WHITE_FRAME,
      'always',
    );
    // Vertical & diagonal open steel Warren truss web members
    const nBays = 9;
    for (let i = 0; i <= nBays; i++) {
      const t = i / nBays;
      const px = lerp(trussW[0], trussE[0], t);
      const pyTop = lerp(tyW, tyE, t);
      strut(b, [px, towerTop + 0.9, trussW[1]], [px, pyTop, trussW[1]], 0.38, 0.45, WHITE_FRAME, 'far');
      if (i < nBays) {
        const tN = (i + 1) / nBays;
        const nx = lerp(trussW[0], trussE[0], tN);
        const nyTop = lerp(tyW, tyE, tN);
        strut(b, [px, towerTop + 0.9, trussW[1]], [nx, nyTop, trussW[1]], 0.28, 0.35, WHITE_FRAME, 'far');
      }
    }
    // End return frame on the SE corner
    strut(b, [trussE[0], towerTop + 0.9, trussE[1]], [trussE[0], tyE, trussE[1]], 1.1, 1.1, WHITE_FRAME, 'always');

    // --- SE fluted white precast wing with deep mid-height recessed glazed sky-terrace cut-out (nucohs-01.jpg)
    const [seA, seB] = outwardEdge([831.4, 121.9], [820.7, 103.4], 0.86, -0.5);
    const seLen = dist2(seA, seB);
    const seAlong: P2 = [(seA[0] - seB[0]) / seLen, (seA[1] - seB[1]) / seLen];
    const seN = edgeNormal(seA, seB);
    const cutY0 = midTop + 2.4 * towerFH;
    const cutY1 = midTop + 4.1 * towerFH;
    // Lower fluted precast panel slab (below sky terrace)
    wallBox(b, seA, seB, 0, seLen, midY0, cutY0, 0.05, 1.5, FLUTED_WHITE, 'always');
    // Upper fluted precast panel slab (above sky terrace, rising to sloped crown height)
    wallBox(b, seA, seB, 0, seLen, cutY1, towerTop + 5.8, 0.05, 1.5, FLUTED_WHITE, 'always');
    // Deep recessed glazed sky-terrace notch between the two fluted slabs (behind the overhanging slabs)
    wallBox(b, seA, seB, 0.8, seLen - 0.8, cutY0, cutY1, -0.4, 0.15, GLASS_DEEP, 'far');
    // Subtle vertical flute ribs on the white SE precast wing
    vertFins(b, seA, seB, 0.8, seLen - 0.8, cutY1 + 0.3, towerTop + 5.5, {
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
    // NUHS cross + National University / Centre for Oral Health sign near top of SE fluted wing (nucohs-01.jpg)
    nuhCross(
      b,
      [seB[0] + seAlong[0] * 3.0 + seN[0] * 1.55, towerTop + 3.4, seB[1] + seAlong[1] * 3.0 + seN[1] * 1.55],
      seAlong,
      2.2,
      'far',
    );
    wallText(b, seA, seB, 'National University', {
      fromLeft: 5.0,
      y: towerTop + 3.8,
      height: 0.92,
      out: 1.58,
      surface: PAL.nuhBlue,
      reach: 'far',
    });
    wallText(b, seA, seB, 'Centre for Oral Health', {
      fromLeft: 5.0,
      y: towerTop + 2.4,
      height: 0.86,
      out: 1.58,
      surface: PAL.nuhBlue,
      reach: 'far',
    });

    // --- NE angled elevation: dark vertical fin screens, bronze-framed atrium box, & Dentistry sign (nucohs-01.jpg)
    const [neA, neB] = outwardEdge([817.1, 97.3], [807.3, 80.8], 0.86, -0.5);
    const neLen = dist2(neA, neB);
    // Bronze-brown protruding atrium frame around mid-height (nucohs-01.jpg)
    wallBox(b, neA, neB, 1.5, neLen - 2.0, cutY0 - 1.5, cutY1 + 2.5, 0.05, 0.9, BRONZE, 'far');
    wallBox(b, neA, neB, 2.3, neLen - 2.8, cutY0 - 0.7, cutY1 + 1.7, 0.15, 0.95, GLASS_MID, 'far');
    // Dense vertical dark-grey fin screens above & below the bronze frame
    vertFins(b, neA, neB, 1.0, neLen - 1.0, cutY1 + 2.8, towerTop + 1.0, {
      spacing: 0.95,
      width: 0.16,
      depth: 0.55,
      surface: PAL.darkGrey,
      reach: 'mid',
    });
    wallText(b, neA, neB, 'Dentistry', {
      fromLeft: 3.5,
      y: towerTop - 1.8,
      height: 0.9,
      out: 0.65,
      surface: PAL.signDark,
      reach: 'mid',
    });

    // Subtle horizontal sunshade blades on west/SW upper recessed windows
    horizLouvres(b, [738.5, 79.5], [738.5, 60.8], 1.0, 17.5, midTop + 1.0, towerTop, {
      step: 1.35,
      thick: 0.1,
      depth: 0.4,
      surface: FIN_SILVER,
      reach: 'near',
    });
  },
});
