import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  offset,
  surf,
  type Builder,
  type P2,
  type P3,
  type Site,
} from '../../bake/builder.ts';
import {
  barrelRoofOnRing,
  barrelVaultBox,
  groundRange,
  localRect,
  outwardEdge,
  PAL,
  steppedFascia,
  wallBox,
  wallText,
} from './kit.ts';

/**
 * Lim Seng Tjoe Lecture Theatre (LT27, w141907258), LT28 (w141907104), LT29 (w141907010),
 * their connecting concourse (w141907703), and the Science Drive 1 entrance forecourt.
 *
 * Calibrated against .audit/realism/refs/lt27-lt28-lt29/ (05-12.jpg, 2006-2022):
 * - 05.jpg & 11.jpg (2022): LT27 overhanging white-tiled fan box with triple-stepped grey fascia,
 *   barrel-vault metal roof, recessed NW stair notch with white solid sides & cantilevered canopy,
 *   2022 wall text "LIM SENG TJOE / LECTURE THEATRE LT27" (no brackets), bright red/yellow Co-op
 *   window graphics & dark blue "NUS / COOP" panel under the overhang, young open-crowned trees
 *   (7-9 m high) and continuous 1 m hedge along the front.
 * - 12.jpg (2021): pale grey-blue freestanding 3D "Science" letters on the lawn with an orange
 *   heart dotting the "i", plus the blue/orange/grey Science Drive 1 direction board.
 * - 08.jpg, 09.jpg, 10.jpg (2022): LT28 and LT29 white-tiled boxes with curved arched NNW gable
 *   ends carrying a row of blue-grey framed square panels following the arc and a rounded metal
 *   roof lip; dark "LT28" and "LT29" corner signs; 1 m horizontal slatted grey louvre band at the
 *   foot of the overhanging wall; recessed stair landing notch between LT28 and LT29 with solid
 *   white balustrade and tilted corrugated steel-framed canopy; tension-rodded SW side canopy on LT28.
 */

const LT27_ID = 'w141907258';
const LT28_ID = 'w141907104';
const LT29_ID = 'w141907010';
const CONCOURSE_ID = 'w141907703';

const C_TILE = surf('render', '#D8D9D6');
const C_TILE_JOINT = surf('paint', '#B4B7BC');
const C_FASCIA = surf('metal', '#ACB0B7');
const C_GABLE_FRAME = surf('metal', '#4D6173');
const C_GABLE_PANEL = surf('glass', '#BCC5CE');
const C_COOP_RED = surf('paint', '#C83228');
const C_COOP_YELLOW = surf('paint', '#E4B828');
const C_COOP_NAVY = surf('sign', '#1A3458');
const C_SCIENCE_LETTERS = surf('sign', '#BCC8D0');
const C_HEART_ORANGE = surf('paint', '#E46A18');
const C_LOUVRE_SLAT = surf('louvre', '#666E76');
const C_CORR_CANOPY = surf('metal', '#8E949A');

/**
 * Curved arched gable end for LT28 and LT29 (08, 09, 10.jpg):
 * Builds a shallow curved white-tiled gable wall rising above `yEave`, a row of framed pale square
 * panels outlined in blue-grey following the arc, and a rounded light-metal roof lip over the top.
 */
function archedPanelGable(
  b: Builder,
  a: P2,
  bPt: P2,
  yEave: number,
  rise: number,
  panels = 6,
) {
  const L = dist2(a, bPt);
  if (L < 4) return;
  const tDir: P2 = [(bPt[0] - a[0]) / L, (bPt[1] - a[1]) / L];
  const n = edgeNormal(a, bPt);
  const segs = Math.max(8, panels * 2);
  const archY = (s: number) => yEave + rise * Math.cos((s * Math.PI) / 2);

  // Solid arched gable face + rounded metal roof lip projecting forward
  const lipOut = 0.55;
  const lipThick = 0.34;
  for (let i = 0; i < segs; i++) {
    const s0 = -1 + (2 * i) / segs;
    const s1 = -1 + (2 * (i + 1)) / segs;
    const u0 = ((s0 + 1) / 2) * L;
    const u1 = ((s1 + 1) / 2) * L;
    const y0 = archY(s0);
    const y1 = archY(s1);
    const p3 = (u: number, o: number, y: number): P3 => [
      a[0] + tDir[0] * u + n[0] * o,
      y,
      a[1] + tDir[1] * u + n[1] * o,
    ];
    // Recessed arched white-tile gable spandrel
    b.face([p3(u0, 0.04, yEave), p3(u1, 0.04, yEave), p3(u1, 0.04, y1), p3(u0, 0.04, y0)], [n[0], 0, n[1]], C_TILE, 'always');
    // Curved light-metal roof lip (front band + top + underside, >= 0.14 m thick)
    b.face(
      [p3(u0, lipOut, y0), p3(u1, lipOut, y1), p3(u1, lipOut, y1 + lipThick), p3(u0, lipOut, y0 + lipThick)],
      [n[0], 0, n[1]],
      C_FASCIA,
      'always',
    );
    b.face(
      [p3(u0, 0.0, y0 + lipThick), p3(u1, 0.0, y1 + lipThick), p3(u1, lipOut, y1 + lipThick), p3(u0, lipOut, y0 + lipThick)],
      [0, 1, 0],
      PAL.roofMetal,
      'mid',
    );
    b.face(
      [p3(u0, lipOut, y0), p3(u1, lipOut, y1), p3(u1, 0.0, y1), p3(u0, 0.0, y0)],
      [0, -1, 0],
      PAL.ltFasciaDark,
      'mid',
    );
  }

  // Row of blue-grey framed square panels following the shallow arc (08, 09, 10.jpg!)
  const margin = L * 0.11;
  const span = L - 2 * margin;
  const step = span / panels;
  for (let k = 0; k < panels; k++) {
    const pu0 = margin + k * step + 0.12;
    const pu1 = margin + (k + 1) * step - 0.12;
    const sMid = ((pu0 + pu1) / L) - 1;
    const yTopPanel = Math.max(yEave + 0.45, archY(sMid) - 0.22);
    const yBotPanel = yEave + 0.18;
    if (yTopPanel - yBotPanel < 0.35) continue;
    // Blue-grey outer frame
    wallBox(b, a, bPt, pu0, pu1, yBotPanel, yTopPanel, 0.05, 0.16, C_GABLE_FRAME, 'mid', false);
    // Pale grey-blue inset panel
    wallBox(
      b,
      a,
      bPt,
      pu0 + 0.14,
      pu1 - 0.14,
      yBotPanel + 0.14,
      yTopPanel - 0.14,
      0.12,
      0.2,
      C_GABLE_PANEL,
      'mid',
      false,
    );
  }
}

/** Multi-slat horizontal grey louvre band wrapping the foot of LT28 and LT29's overhanging wall (08, 09, 10.jpg). */
function ltLowerLouvreBand(b: Builder, a: P2, bPt: P2, y0: number, y1: number) {
  const L = dist2(a, bPt);
  if (L < 2) return;
  // Dark shadowed backing recess
  wallBox(b, a, bPt, 0, L, y0, y1, -0.02, 0.08, PAL.steelDark, 'mid', false);
  // 4 horizontal grey metal louvre blades + top/bottom trim
  const slats = 4;
  for (let k = 0; k < slats; k++) {
    const sy = lerp(y0 + 0.12, y1 - 0.12, k / (slats - 1));
    wallBox(b, a, bPt, 0, L, sy - 0.07, sy + 0.07, 0.08, 0.22, C_LOUVRE_SLAT, 'mid', false);
  }
  // Vertical louvre muntins every ~2.4 m
  const bays = Math.max(2, Math.round(L / 2.4));
  for (let k = 0; k <= bays; k++) {
    const u = (k / bays) * L;
    wallBox(b, a, bPt, u - 0.04, u + 0.04, y0, y1, 0.08, 0.24, PAL.steelDark, 'near', false);
  }
}

export default defineBuilding({
  id: 'science-lt27-29',
  replaces: [LT27_ID, LT28_ID, LT29_ID, CONCOURSE_ID],
  sources: [
    '.audit/realism/refs/lt27-lt28-lt29/05.jpg: 2007 NW view of LT27 white-tiled box, triple grey fascia, barrel roof, stair notch & canopy, orange car park gantries',
    '.audit/realism/refs/lt27-lt28-lt29/08.jpg: 2022 LT28 arched barrel-vault gable with blue-grey framed panels, LT28 sign, slatted lower louvre band, tension-rodded SW side canopy, cloud shrubs',
    '.audit/realism/refs/lt27-lt28-lt29/09.jpg & 10.jpg: 2022 LT28-LT29 stair landing notch with white solid balustrade & tilted corrugated canopy, LT29 curved framed gable & LT29 sign, continuous lower grey louvre band',
    '.audit/realism/refs/lt27-lt28-lt29/11.jpg: 2022 LT27 corner with "LECTURE THEATRE LT27" (no brackets), red/yellow Co-op graphics & navy "NUS / COOP" panel, 7-9 m open-crowned trees & front hedge',
    '.audit/realism/refs/lt27-lt28-lt29/12.jpg: 2021 pale grey-blue "Science" letters with orange heart dot on "i" and Science Drive 1 direction board',
    'OSM w141907258, w141907104, w141907010, w141907703: footprints',
  ],
  guesses: [
    'rear south/SE faces of LT27, LT28, LT29 repeat plain white-tiled cladding with triple fascia',
    'exact interior layouts of LT27, LT28, LT29 and the 1-storey connecting concourse w141907703 (interiors not walked into)',
    'exact Co-op window graphic layout scaled from partial 2022 view in 11.jpg',
  ],
  paving: [
    clean([
      [464, -64],
      [496, -70],
      [484, -30],
      [458, -36],
    ]),
  ],
  clearTrees: [
    // Clear generic trees right over the Science sign & LT27 frontage so we place the exact 2022 young trees cleanly
    clean([
      [482, -82],
      [512, -82],
      [512, -58],
      [482, -58],
    ]),
  ],
  build(b: Builder, site: Site) {
    // --- 1. LT27 (Lim Seng Tjoe Lecture Theatre) ---
    const lt27Poly = clean(site.def(LT27_ID).poly);
    const g27 = groundRange(site, lt27Poly);
    const y27Base = g27.min - 2.0;
    const y27G = g27.min + 0.1;
    const y27Over = y27G + 3.6;
    const y27Eave = y27G + 11.4;

    // Recessed ground floor shopfront under the overhanging upper volume
    const shopRing = offset(lt27Poly, -1.85);
    b.prism(offset(shopRing, -0.1), y27Base, y27Over, PAL.concrete, { top: false, reach: 'mid' });
    b.glazing(shopRing, {
      y0: y27G + 0.15,
      y1: y27Over - 0.15,
      bay: 2.0,
      closed: true,
      glass: PAL.glassDark,
      mullion: { width: 0.08, depth: 0.08, surface: PAL.steelDark },
      reach: 'mid',
    });
    // Dark fascia band immediately above the recessed shopfront windows
    b.prism(offset(lt27Poly, -1.55), y27Over - 0.65, y27Over, PAL.steelDark, {
      bottom: PAL.steelDark,
      collide: false,
      occlude: false,
      reach: 'mid',
    });

    // Bright red & yellow Co-op shopfront window graphics + dark blue "NUS / COOP" panel under LT27 overhang (11.jpg, 2022!)
    const [coopA, coopB] = outwardEdge([491.8, -58.6], [500.8, -62.9], -0.44, -0.9);
    const coopL = dist2(coopA, coopB);
    wallBox(b, coopA, coopB, 0.3, coopL * 0.28, y27G + 0.35, y27Over - 0.68, 0.05, 0.14, C_COOP_NAVY, 'mid', false);
    wallBox(b, coopA, coopB, coopL * 0.31, coopL * 0.64, y27G + 0.35, y27Over - 0.68, 0.05, 0.14, C_COOP_RED, 'mid', false);
    wallBox(b, coopA, coopB, coopL * 0.66, coopL * 0.96, y27G + 0.35, y27Over - 0.68, 0.05, 0.14, C_COOP_YELLOW, 'mid', false);
    wallText(b, coopA, coopB, 'NUS', {
      fromLeft: coopL * 0.78,
      y: y27G + 1.85,
      height: 0.34,
      out: 0.18,
      surface: PAL.signWhite,
      depth: 0.04,
      reach: 'near',
    });
    wallText(b, coopA, coopB, 'COOP', {
      fromLeft: coopL * 0.75,
      y: y27G + 1.32,
      height: 0.32,
      out: 0.18,
      surface: PAL.signWhite,
      depth: 0.04,
      reach: 'near',
    });

    // Overhanging white-tiled main lecture theatre volume
    b.prism(lt27Poly, y27Over, y27Eave, C_TILE, {
      top: PAL.roofMetal,
      bottom: PAL.concrete,
      reach: 'always',
    });
    steppedFascia(b, lt27Poly, y27Eave + 0.1, 1.0);
    barrelVaultBox(b, [495.8, -45.5], [0.905, -0.425], 11.8, 12.8, y27Eave - 0.05, 1.85, {
      roofSurf: PAL.roofMetal,
      gableSurf: C_TILE,
      soffitSurf: PAL.steelLight,
      segs: 10,
      thick: 0.24,
      reach: 'always',
    });

    // Main north-facing sign wall: 2022 text "LIM SENG TJOE / LECTURE THEATRE LT27" (no brackets, 11.jpg!)
    const signA: P2 = [491.8, -60.4];
    const signB: P2 = [501.2, -64.9];
    const [sA, sB] = outwardEdge(signA, signB, -0.44, -0.9);
    const signL = dist2(sA, sB);
    // Subtle vertical tile-bay joint lines every ~2.4 m (05.jpg)
    for (let u = 2.4; u < signL - 0.6; u += 2.4) {
      wallBox(b, sA, sB, u - 0.025, u + 0.025, y27Over + 0.1, y27Eave - 1.0, 0.01, 0.04, C_TILE_JOINT, 'near', false);
    }
    wallText(b, sA, sB, 'LIM SENG TJOE', {
      fromLeft: 0.45,
      y: y27Eave - 2.25,
      height: 0.46,
      out: 0.14,
      surface: PAL.signDark,
      reach: 'far',
    });
    wallText(b, sA, sB, 'LECTURE THEATRE LT27', {
      fromLeft: 0.45,
      y: y27Eave - 3.0,
      height: 0.36,
      out: 0.14,
      surface: PAL.signDark,
      reach: 'far',
    });
    // Tall vertical dark slot window right beside the stair notch corner
    wallBox(b, sA, sB, 0.25, 1.15, y27Over + 0.8, y27Eave - 1.9, 0.01, 0.14, PAL.glassDark, 'mid');

    // Recessed NW stair notch, walkable white-sided exterior stair, & cantilevered flat metal canopy (05.jpg)
    const notchA: P2 = [485.8, -61.8];
    const notchB: P2 = [491.6, -60.2];
    const gNotch = site.ground(487.5, -63.0);
    const yLand = y27Over + 2.8;
    b.stairs([484.2, -62.3], [489.6, -61.1], 1.9, gNotch, yLand, C_TILE);
    for (let k = 0; k < 5; k++) {
      const f0 = k / 5;
      const f1 = (k + 1) / 5;
      const x0 = lerp(484.2, 489.6, f0);
      const z0 = lerp(-63.25, -62.05, f0);
      const x1 = lerp(484.2, 489.6, f1);
      const z1 = lerp(-63.25, -62.05, f1);
      const yStep = lerp(gNotch, yLand, f1);
      b.prism(
        clean([
          [x0, z0 - 0.1],
          [x1, z1 - 0.1],
          [x1, z1 + 0.1],
          [x0, z0 + 0.1],
        ]),
        Math.max(gNotch - 0.15, yStep - 1.15),
        yStep + 0.85,
        C_TILE,
        { reach: 'mid', collide: false, occlude: false },
      );
    }
    const landPoly = clean([
      [485.4, -62.6],
      [491.0, -61.2],
      [490.2, -58.6],
      [484.8, -60.0],
    ]);
    b.prism(landPoly, yLand - 0.35, yLand, C_TILE, { bottom: PAL.concrete, reach: 'mid' });
    b.railing(
      [
        [485.5, -62.45],
        [490.8, -61.1],
      ],
      yLand,
      0.95,
      PAL.steelLight,
      null,
      false,
    );
    const canPoly = offset(landPoly, 0.55);
    b.prism(canPoly, yLand + 2.65, yLand + 2.9, C_FASCIA, {
      top: PAL.roofMetal,
      bottom: PAL.concrete,
      collide: false,
      occlude: false,
      reach: 'mid',
    });
    for (const p of [notchA, notchB]) {
      b.column(p[0] - 0.4, p[1] - 0.8, 0.16, y27G - 0.5, yLand + 2.65, C_TILE, 'mid');
    }

    // --- 2. Science Drive 1 Mouth Forecourt (11.jpg & 12.jpg, 2021-2022) ---
    // Pale grey-blue freestanding 3D "Science" letters (~1.7 m high) with orange heart dotting the "i" (12.jpg!)
    const gSign = site.ground(494.0, -76.0);
    const signU: P2 = [0.91, -0.41];
    const signAlong: P2 = [-0.91, 0.41];
    const plinthRing = localRect([494.6, -75.3], signU, -5.8, 5.2, -0.48, 0.48);
    b.prism(plinthRing, gSign - 0.6, gSign + 0.28, PAL.concrete, { reach: 'mid' });
    b.text('Science', {
      at: [498.6, gSign + 0.28, -77.1],
      along: signAlong,
      height: 1.55,
      depth: 0.3,
      surface: C_SCIENCE_LETTERS,
      font: 'helvetiker_bold',
      reach: 'far',
    });
    // Orange heart dot perched directly over the "i" of "Science" (about 2.65 m from the left start of "S")
    const heartX = 498.6 + signAlong[0] * 2.48;
    const heartZ = -77.1 + signAlong[1] * 2.48;
    const heartYaw = Math.atan2(signU[1], signU[0]);
    b.box([heartX, gSign + 1.55, heartZ], [0.42, 0.38, 0.32], C_HEART_ORANGE, {
      yaw: heartYaw,
      reach: 'far',
      collide: false,
    });

    // NUS blue/orange/grey "Science Drive 1" direction sign board with readable rows (12.jpg)
    const gDir = site.ground(494.5, -83.5);
    const dirYaw = Math.atan2(-0.41, 0.91);
    b.column(493.5, -83.2, 0.06, gDir - 0.3, gDir + 2.25, PAL.steel, 'near');
    b.column(495.5, -84.1, 0.06, gDir - 0.3, gDir + 2.25, PAL.steel, 'near');
    b.box([494.5, gDir + 0.72, -83.65], [2.3, 1.12, 0.1], C_FASCIA, { yaw: dirYaw, reach: 'near' });
    b.box([494.5, gDir + 1.86, -83.65], [2.3, 0.24, 0.11], PAL.nusOrange, { yaw: dirYaw, reach: 'near' });
    b.box([494.5, gDir + 2.1, -83.65], [2.3, 0.34, 0.11], PAL.nusBlue, { yaw: dirYaw, reach: 'near' });
    const [dirA, dirB] = outwardEdge([493.35, -83.13], [495.65, -84.17], -0.41, -0.91);
    wallText(b, dirA, dirB, 'Science Drive 1', {
      fromLeft: 0.25,
      y: gDir + 2.18,
      height: 0.16,
      out: 0.1,
      surface: PAL.signWhite,
      depth: 0.02,
      reach: 'near',
    });
    wallText(b, dirA, dirB, 'SCIENCE', {
      fromLeft: 0.25,
      y: gDir + 1.9,
      height: 0.13,
      out: 0.1,
      surface: PAL.signWhite,
      depth: 0.02,
      reach: 'near',
    });

    // Orange Car Park 8 gantry boxes
    for (const [gx, gz] of [
      [479.0, -68.0],
      [472.0, -65.2],
    ]) {
      const gy = site.ground(gx, gz);
      b.box([gx, gy, gz], [0.45, 1.15, 0.45], PAL.nusOrange, { reach: 'near', collide: true });
    }

    // Open-crowned young trees (7-9 m high) between bus stop & LT27 + continuous 1 m front hedge (11.jpg, 12.jpg!)
    for (const [tx, tz, rad] of [
      [505.5, -73.0, 3.6],
      [501.0, -70.5, 3.3],
      [494.0, -69.2, 3.1],
      [509.5, -77.0, 3.4],
    ] as const) {
      b.tree({ x: tx, z: tz, radius: rad, species: 'broadleaf' });
    }
    b.planting(
      clean([
        [485, -66.5],
        [508, -77.0],
        [510, -73.0],
        [487, -62.5],
      ]),
      { size: 0.95, density: 1.6 },
    );

    // --- 3. LT28 (w141907104, 08.jpg & 09.jpg) ---
    const lt28Poly = clean(site.def(LT28_ID).poly);
    const g28 = groundRange(site, lt28Poly);
    const y28Base = g28.min - 2.0;
    const y28G = g28.min + 0.1;
    const y28Lower = y28G + 3.5;
    const y28Eave = y28G + 11.8;

    // Inset ground plinth
    b.prism(offset(lt28Poly, -0.75), y28Base, y28Lower, PAL.whiteWall, { reach: 'always' });
    // Multi-slat horizontal grey louvre ventilation band wrapping the foot of LT28's overhanging wall (08, 09)
    for (let i = 0; i < lt28Poly.length; i++) {
      const a = lt28Poly[i];
      const c = lt28Poly[(i + 1) % lt28Poly.length];
      ltLowerLouvreBand(b, a, c, y28Lower - 1.05, y28Lower);
    }
    // Main white-tiled upper box
    b.prism(lt28Poly, y28Lower, y28Eave, C_TILE, {
      top: PAL.roofMetal,
      bottom: PAL.concrete,
      reach: 'always',
    });
    steppedFascia(b, lt28Poly, y28Eave + 0.1, 0.92);
    // Shallow barrel-vault metal roof running along LT28
    barrelRoofOnRing(b, lt28Poly, y28Eave + 0.05, 2.35, {
      overhang: 0.45,
      roofSurf: PAL.roofMetal,
      gableSurf: C_TILE,
      gableGlass: false,
    });
    // Arched NNW gable with blue-grey framed square panels following the arc & rounded metal lip (08, 09.jpg!)
    const [lt28A, lt28B] = outwardEdge([525.3, -86.0], [543.9, -79.3], 0.34, -0.94);
    archedPanelGable(b, lt28A, lt28B, y28Eave + 0.05, 2.35, 6);
    // Subtle vertical tile-bay joint grooves along LT28's main NNW facade
    const lt28L = dist2(lt28A, lt28B);
    for (let u = 2.4; u < lt28L - 0.6; u += 2.4) {
      wallBox(b, lt28A, lt28B, u - 0.025, u + 0.025, y28Lower + 0.05, y28Eave - 0.95, 0.01, 0.04, C_TILE_JOINT, 'near', false);
    }
    // Dark "LT28" sign high near the right/SW end of the NNW wall (08, 09.jpg)
    wallText(b, lt28A, lt28B, 'LT28', {
      fromLeft: 16.5,
      y: y28Eave - 1.85,
      height: 0.68,
      out: 0.15,
      surface: PAL.signDark,
      reach: 'far',
    });

    // Thin cantilevered metal canopy along the SW wall of LT28 with diagonal tension tie-rods (08.jpg!)
    const [swA, swB] = outwardEdge([516.2, -60.3], [525.3, -86.0], -0.94, -0.33);
    const swL = dist2(swA, swB);
    wallBox(b, swA, swB, 1.0, swL - 1.0, y28Lower - 0.95, y28Lower - 0.72, 0.0, 2.35, PAL.roofDarkMetal, 'mid', false);
    for (let u = 2.6; u < swL - 2.0; u += 4.2) {
      // Diagonal tension rods sloping from upper wall down to canopy outer rim (08.jpg)
      const tDir: P2 = [(swB[0] - swA[0]) / swL, (swB[1] - swA[1]) / swL];
      const nSw = edgeNormal(swA, swB);
      const xW = swA[0] + tDir[0] * u;
      const zW = swA[1] + tDir[1] * u;
      const xOut = xW + nSw[0] * 2.1;
      const zOut = zW + nSw[1] * 2.1;
      const midX = (xW + xOut) / 2;
      const midZ = (zW + zOut) / 2;
      b.box([midX, y28Lower + 0.35, midZ], [0.05, 0.05, 2.7], PAL.steelLight, {
        yaw: Math.atan2(nSw[0], nSw[1]),
        reach: 'near',
        collide: false,
      });
    }
    // Clipped cloud shrubs & front hedge in front of LT28 (08.jpg, 09.jpg)
    b.planting(
      clean([
        [511, -66],
        [521, -86],
        [524, -85],
        [515, -65],
      ]),
      { size: 1.05, density: 1.4 },
    );
    b.planting(
      clean([
        [525, -88.2],
        [545, -81.0],
        [544, -79.4],
        [524, -86.6],
      ]),
      { size: 0.9, density: 1.6 },
    );

    // --- 4. Recessed Stair Landing Notch Between LT28 and LT29 (09.jpg & 10.jpg!) ---
    // Sits tucked along LT28's NE step-back wall (543.9,-79.3)->(541.3,-72.3), L=7.5 m, n=(0.94,0.35)
    const [ntA, ntB] = outwardEdge([543.9, -79.3], [541.3, -72.3], 0.94, 0.35);
    const ntL = dist2(ntA, ntB);
    const yNotchLand = y28Lower + 2.55;
    // Recessed dark stair landing cavity + solid white balustrade (~1.15 m high)
    wallBox(b, ntA, ntB, 0.2, ntL - 0.1, y28Lower - 0.1, yNotchLand, 0.0, 2.7, C_TILE, 'mid', true);
    wallBox(b, ntA, ntB, 0.2, ntL - 0.1, yNotchLand, yNotchLand + 1.15, 2.35, 2.7, C_TILE, 'mid', false);
    wallBox(b, ntA, ntB, 0.2, 0.55, yNotchLand, yNotchLand + 1.15, 0.0, 2.7, C_TILE, 'mid', false);
    wallBox(b, ntA, ntB, 0.35, ntL - 0.2, yNotchLand + 1.15, y28Eave - 0.8, 0.02, 0.35, PAL.steelDark, 'mid', false);
    // Tilted corrugated canopy on thin steel frame above the LT28-LT29 landing notch (09, 10.jpg!)
    const ntDir: P2 = [(ntB[0] - ntA[0]) / ntL, (ntB[1] - ntA[1]) / ntL];
    const ntN = edgeNormal(ntA, ntB);
    const cPt = (u: number, o: number, y: number): P3 => [
      ntA[0] + ntDir[0] * u + ntN[0] * o,
      y,
      ntA[1] + ntDir[1] * u + ntN[1] * o,
    ];
    const yCanIn = y28Eave - 1.15;
    const yCanOut = y28Eave - 1.85;
    const canThick = 0.16;
    b.face(
      [cPt(0.0, 0.0, yCanIn + canThick), cPt(ntL, 0.0, yCanIn + canThick), cPt(ntL, 3.6, yCanOut + canThick), cPt(0.0, 3.6, yCanOut + canThick)],
      [ntN[0] * 0.2, 0.98, ntN[1] * 0.2],
      C_CORR_CANOPY,
      'mid',
    );
    b.face(
      [cPt(0.0, 3.6, yCanOut), cPt(ntL, 3.6, yCanOut), cPt(ntL, 0.0, yCanIn), cPt(0.0, 0.0, yCanIn)],
      [-ntN[0] * 0.2, -0.98, -ntN[1] * 0.2],
      PAL.ltFasciaDark,
      'mid',
    );
    // Front edge trim + thin steel canopy frame struts
    b.face(
      [cPt(0.0, 3.6, yCanOut), cPt(ntL, 3.6, yCanOut), cPt(ntL, 3.6, yCanOut + canThick), cPt(0.0, 3.6, yCanOut + canThick)],
      [ntN[0], 0, ntN[1]],
      PAL.steelDark,
      'mid',
    );
    for (const su of [0.5, ntL * 0.5, ntL - 0.5]) {
      const px = ntA[0] + ntDir[0] * su + ntN[0] * 2.55;
      const pz = ntA[1] + ntDir[1] * su + ntN[1] * 2.55;
      b.column(px, pz, 0.06, yNotchLand + 1.1, yCanOut + 0.18, PAL.steelDark, 'near');
    }

    // --- 5. LT29 (w141907010, 10.jpg) ---
    const lt29Poly = clean(site.def(LT29_ID).poly);
    const g29 = groundRange(site, lt29Poly);
    const y29Base = g29.min - 2.0;
    const y29G = g29.min + 0.1;
    const y29Lower = y29G + 3.5;
    const y29Eave = y29G + 11.8;

    b.prism(offset(lt29Poly, -0.7), y29Base, y29Lower, PAL.whiteWall, { reach: 'always' });
    for (let i = 0; i < lt29Poly.length; i++) {
      const a = lt29Poly[i];
      const c = lt29Poly[(i + 1) % lt29Poly.length];
      ltLowerLouvreBand(b, a, c, y29Lower - 1.05, y29Lower);
    }
    b.prism(lt29Poly, y29Lower, y29Eave, C_TILE, {
      top: PAL.roofMetal,
      bottom: PAL.concrete,
      reach: 'always',
    });
    steppedFascia(b, lt29Poly, y29Eave + 0.1, 0.92);
    barrelRoofOnRing(b, lt29Poly, y29Eave + 0.05, 1.95, {
      overhang: 0.45,
      roofSurf: PAL.roofMetal,
      gableSurf: C_TILE,
    });
    // Arched NNW gable with blue-grey framed panels & "LT29" dark corner sign (10.jpg!)
    const [lt29A, lt29B] = outwardEdge([541.3, -72.3], [554.3, -67.7], 0.34, -0.94);
    archedPanelGable(b, lt29A, lt29B, y29Eave + 0.05, 1.95, 5);
    wallText(b, lt29A, lt29B, 'LT29', {
      fromLeft: 1.4,
      y: y29Eave - 1.85,
      height: 0.68,
      out: 0.15,
      surface: PAL.signDark,
      reach: 'far',
    });
    // Three recessed vertical windows on the upper NW wall of LT29
    for (let i = 0; i < lt29Poly.length; i++) {
      const a = lt29Poly[i];
      const c = lt29Poly[(i + 1) % lt29Poly.length];
      const n = edgeNormal(a, c);
      const L = dist2(a, c);
      if (n[0] < -0.7 && L > 18) {
        for (let k = 0; k < 3; k++) {
          const u = lerp(5.0, 14.0, k / 2);
          wallBox(b, a, c, u, u + 1.8, y29Eave - 4.4, y29Eave - 1.6, 0.01, 0.14, PAL.glassDark, 'mid');
        }
      }
    }

    // --- 6. Connecting 1-Storey Concourse Foyer (w141907703) ---
    const concPoly = clean(site.def(CONCOURSE_ID).poly);
    const gConc = groundRange(site, concPoly);
    const yConcTop = gConc.max + 4.3;
    b.storeys(
      concPoly,
      { y0: gConc.min + 0.1, floors: 1, floorH: yConcTop - gConc.min - 0.1, parapet: 0.55, base: gConc.min - 1.8 },
      {
        kind: 'ribbon',
        wall: C_TILE,
        glass: PAL.glassDark,
        bay: 2.8,
        sill: 0.9,
        head: Math.max(2.2, yConcTop - gConc.min - 1.3),
        reveal: 0.25,
        mullion: { width: 0.07, depth: 0.07, surface: PAL.steel },
      },
    );
    b.roof(concPoly, yConcTop, 0.55, PAL.roofDeck, C_FASCIA);
  },
});
