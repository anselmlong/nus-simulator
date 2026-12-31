import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  offset,
  surf,
  type P2,
  type P3,
} from '../../bake/builder.ts';
import { groundRange, localRect, PAL, wallBox, wallText } from './kit.ts';

/**
 * LT 13 — NUS Theatrette (w142077734) & the FASS 3D monument sign on Kent Ridge Drive.
 *
 * Updated from 2023 photos (.audit/realism/refs/lt13/01.jpg, 02.jpg, 03.jpg):
 * - Compact windowless auditorium box (~7.8 m tall above west verge) clad in warm beige-pink
 *   mosaic tiles (#D8CCC0) with thin vertical panel joints every ~1.4 m.
 * - Low hipped standing-seam grey metal roof (~1.7 m rise, NO barrel vault!) overhanging 0.6 m
 *   above a crisp two-step dark grey-brown cornice (#6E6863).
 * - Crisp straight slate-grey `LT13` capitals (~1.1 m) near the top-right of the west front.
 * - High small dark window pair on the north wall (lt13/01) and rectangular high window pair
 *   on the south-west bevel (lt13/03).
 * - Dark sloping covered-walkway lean-to roof running along the foot of the west front, plus
 *   a concrete stair with metal rails climbing along the north flank toward AS2 (lt13/01).
 * - 2023 garden (old 2006 palms are gone): clipped layered hedges, round topiary shrubs,
 *   3–4 small flat-topped layered ornamental trees (4–5 m), big raintree on NW lawn, multi-colour
 *   3D `Faculty of Arts & Social Sciences` monument sign on white `NUS` plinth, and the Arts Link
 *   orange-top grey directory board.
 */

const ID = 'w142077734';

const LT13 = {
  tile: surf('concrete', '#d8ccc0'),
  joint: surf('concrete', '#9e9389'),
  cornice: surf('metal', '#6e6863'),
  roofMetal: surf('metal', '#7e848a'),
  leanTo: surf('metal', '#44484e'),
  signSlate: surf('sign', '#4c525a'),
  dirOrange: surf('paint', '#d86c28'),
  dirGrey: surf('metal', '#8c949c'),
  streetGreen: surf('sign', '#2b6a48'),
} as const;

/** Build a clean low hipped roof over a polygon ring, rising from yBase to yPeak. */
function hippedRoof(
  b: Parameters<Parameters<typeof defineBuilding>[0]['build']>[0],
  outer: P2[],
  yBase: number,
  yPeak: number,
  metal: ReturnType<typeof surf>,
) {
  const inner = offset(outer, -4.5);
  // Compute centroid for fallback if inset shrinks too far
  let cx = 0,
    cz = 0;
  for (const p of outer) {
    cx += p[0];
    cz += p[1];
  }
  cx /= outer.length;
  cz /= outer.length;
  const ridgeOk = inner.length === outer.length;
  const peakPt = (i: number): P3 =>
    ridgeOk ? [inner[i][0], yPeak, inner[i][1]] : [lerp(outer[i][0], cx, 0.72), yPeak, lerp(outer[i][1], cz, 0.72)];

  for (let i = 0; i < outer.length; i++) {
    const j = (i + 1) % outer.length;
    const a = outer[i];
    const c = outer[j];
    const p0: P3 = [a[0], yBase, a[1]];
    const p1: P3 = [c[0], yBase, c[1]];
    const p2 = peakPt(j);
    const p3 = peakPt(i);
    const n = edgeNormal(a, c);
    const slopeN: P3 = [n[0] * 0.35, 0.94, n[1] * 0.35];
    b.face([p0, p1, p2, p3], slopeN, metal, 'always');
  }
  // Cap the flat inner ridge deck
  if (ridgeOk) {
    b.prism(clean(inner), yPeak - 0.08, yPeak + 0.04, metal, {
      top: metal,
      bottom: false,
      reach: 'always',
      collide: false,
      occlude: false,
    });
  }
}

export default defineBuilding({
  id: 'fass-lt13',
  replaces: [ID],
  sources: [
    '.audit/realism/refs/lt13/01.jpg (2023): north-west view showing warm beige-pink vertical-jointed tile panels, two-step grey-brown cornice, low hipped ribbed metal roof, high north window pair, covered walk lean-to, north stair with rails, `LT13` capitals, `Faculty of Arts & Social Sciences` sign',
    '.audit/realism/refs/lt13/02.jpg (2023): west front, `LT13`, clipped topiary garden & flat-topped ornamental trees, NW raintree, `Arts Link` green road sign & orange-top `ARTS & SOCIAL SCIENCES` directory board',
    '.audit/realism/refs/lt13/03.jpg (2023): west front right half, SW bevel high window pair, dark covered walk lean-to roof',
    'OSM w142077734 footprint',
  ],
  guesses: [
    'east rear wall joining LT12 repeats the plain warm beige-pink tile cladding and cornice',
    'interior of LT13 is unmodeled (closed auditorium box)',
    'exact ridge height of the low hipped metal roof (~1.7 m rise above cornice)',
  ],
  clearTrees: [
    // Keep the sloped grass verge directly in front of LT 13 & the FASS monument sign clear of generic trees
    [
      [-640, 152],
      [-618, 152],
      [-624, 188],
      [-642, 184],
    ],
  ],
  build(b, site) {
    const def = site.def(ID);
    const ring = clean(def.poly);
    const g = groundRange(site, ring);

    // West front edge along Kent Ridge Drive: [12] (-628.4, 175.4) -> [0] (-621.9, 157.2), L = 19.3 m
    const wA: P2 = [-628.4, 175.4];
    const wB: P2 = [-621.9, 157.2];
    const Lwest = dist2(wA, wB);
    const uN: P2 = [(wB[0] - wA[0]) / Lwest, (wB[1] - wA[1]) / Lwest]; // (0.336, -0.942)
    const nW = edgeNormal(wA, wB); // (-0.942, -0.336), pointing WNW toward Kent Ridge Drive

    // North flank facing AS2: [0] (-621.9, 157.2) -> [1] (-613.1, 155.3)
    const nEdgeA: P2 = [-621.9, 157.2];
    const nEdgeB: P2 = [-613.1, 155.3];
    // SW bevel facing Arts Link: [11] (-622.7, 182.4) -> [12] (-628.4, 175.4)
    const swA: P2 = [-622.7, 182.4];
    const swB: P2 = [-628.4, 175.4];
    const Lsw = dist2(swA, swB);

    const yBase = g.min - 1.5;
    // West verge ground is ~20.7 m; wall is ~7.8 m high -> yEave = 28.5 m (fixes old 30.6 m / 33.2 m barrel!)
    const yEave = 28.5;
    const yCorniceBot = yEave - 0.55;
    const yCorniceTop = yEave + 0.15;

    // --- 1. Warm beige-pink mosaic tile auditorium box (~7.8 m high at west front) ---
    b.prism(ring, yBase, yEave, LT13.tile, { top: PAL.roofDeck, reach: 'always' });

    // Thin vertical panel expansion joints every ~1.4 m on west, north, and SW walls (lt13/01, 02)
    for (let u = 1.3; u < Lwest - 0.5; u += 1.4) {
      wallBox(b, wA, wB, u, u + 0.045, yBase + 1.0, yCorniceBot, 0.01, 0.05, LT13.joint, 'near', false);
    }
    for (let u = 1.3; u < Lsw - 0.5; u += 1.4) {
      wallBox(b, swA, swB, u, u + 0.045, yBase + 1.0, yCorniceBot, 0.01, 0.05, LT13.joint, 'near', false);
    }
    const Ln = dist2(nEdgeA, nEdgeB);
    for (let u = 1.3; u < Ln - 0.5; u += 1.4) {
      wallBox(b, nEdgeA, nEdgeB, u, u + 0.045, yBase + 1.0, yCorniceBot, 0.01, 0.05, LT13.joint, 'near', false);
    }

    // --- 2. Two-step grey-brown cornice (#6E6863) & low hipped standing-seam metal roof (lt13/01, 02) ---
    // Lower step of the cornice (overhang 0.35 m)
    b.prism(offset(ring, 0.35), yCorniceBot, yCorniceBot + 0.34, LT13.cornice, {
      bottom: PAL.soffitDark,
      top: LT13.cornice,
      reach: 'always',
      collide: false,
      occlude: false,
    });
    // Upper projecting eave fascia step (overhang 0.65 m)
    const roofEaveRing = offset(ring, 0.65);
    b.prism(roofEaveRing, yCorniceBot + 0.34, yCorniceTop, LT13.cornice, {
      bottom: LT13.cornice,
      top: LT13.roofMetal,
      reach: 'always',
      collide: false,
      occlude: false,
    });
    // Low hipped ribbed grey metal roof (~1.65 m rise, NO barrel arch!)
    hippedRoof(b, roofEaveRing, yCorniceTop, yCorniceTop + 1.65, LT13.roofMetal);

    // --- 3. Facade openings & straight slate-grey `LT13` signage (lt13/01, 02, 03) ---
    // High small dark window pair in the north wall (lt13/01.jpg left)
    wallBox(b, nEdgeA, nEdgeB, 2.2, 6.4, yCorniceBot - 2.35, yCorniceBot - 1.15, 0.01, 0.09, PAL.glassDark, 'far', false);
    wallBox(b, nEdgeA, nEdgeB, 2.1, 6.5, yCorniceBot - 2.43, yCorniceBot - 1.07, 0.0, 0.06, PAL.metalDark, 'mid', false);
    wallBox(b, nEdgeA, nEdgeB, 4.25, 4.35, yCorniceBot - 2.35, yCorniceBot - 1.15, 0.05, 0.11, PAL.metalDark, 'near', false);

    // High rectangular window/louver pair on the south-west bevel (lt13/03.jpg right)
    wallBox(b, swA, swB, 1.6, 6.8, yCorniceBot - 2.4, yCorniceBot - 1.1, 0.01, 0.1, PAL.metalMid, 'mid', false);
    wallBox(b, swA, swB, 1.5, 6.9, yCorniceBot - 2.48, yCorniceBot - 1.02, 0.0, 0.06, PAL.metalDark, 'mid', false);
    wallBox(b, swA, swB, 4.15, 4.25, yCorniceBot - 2.4, yCorniceBot - 1.1, 0.06, 0.12, PAL.metalDark, 'near', false);

    // Crisp straight slate-grey uppercase `LT13` near the top-right corner of the west front (lt13/01-03)
    wallText(b, wA, wB, 'LT13', {
      fromLeft: 14.4,
      y: yCorniceBot - 2.0,
      height: 1.08,
      out: 0.12,
      surface: LT13.signSlate,
      font: 'helvetiker_bold',
      spacing: 1.06,
      depth: 0.09,
      reach: 'always',
    });

    // --- 4. Dark sloping covered-walkway lean-to roof along the foot of the west front (lt13/01, 02, 03) ---
    const gWestMid = site.ground((wA[0] + wB[0]) / 2, (wA[1] + wB[1]) / 2);
    const yLeanTop = gWestMid + 3.25;
    const yLeanBot = gWestMid + 2.45;
    const leanOut = 2.65;
    const lp0: P3 = [wA[0] + nW[0] * 0.05, yLeanTop, wA[1] + nW[1] * 0.05];
    const lp1: P3 = [wB[0] + nW[0] * 0.05, yLeanTop, wB[1] + nW[1] * 0.05];
    const lp2: P3 = [wB[0] + nW[0] * leanOut, yLeanBot, wB[1] + nW[1] * leanOut];
    const lp3: P3 = [wA[0] + nW[0] * leanOut, yLeanBot, wA[1] + nW[1] * leanOut];
    const leanN: P3 = [nW[0] * 0.3, 0.95, nW[1] * 0.3];
    b.face([lp0, lp3, lp2, lp1], leanN, LT13.leanTo, 'far');
    b.face([lp0, lp1, lp2, lp3], [-leanN[0], -leanN[1], -leanN[2]], PAL.soffitDark, 'mid');
    // Slim dark posts under the lean-to eave
    for (let u = 1.5; u <= Lwest - 1.0; u += 4.5) {
      const px = wA[0] + uN[0] * u + nW[0] * (leanOut - 0.25);
      const pz = wA[1] + uN[1] * u + nW[1] * (leanOut - 0.25);
      const gp = site.ground(px, pz);
      b.column(px, pz, 0.08, gp - 0.3, yLeanBot + 0.05, PAL.metalDark, 'mid');
    }

    // Concrete stair with metal rails climbing along the north side between LT13 and AS2 (lt13/01.jpg left)
    const stBot: P2 = [-622.6, 155.8];
    const stTop: P2 = [-614.2, 153.8];
    const yStBot = site.ground(stBot[0], stBot[1]);
    const yStTop = Math.max(yStBot + 2.0, site.ground(stTop[0], stTop[1]));
    b.stairs(stBot, stTop, 1.8, yStBot, yStTop, PAL.concrete);
    b.railing([stBot, stTop], yStBot + 0.9, 1.0, PAL.metalMid, null, false);

    // --- 5. Multi-colour 3D FASS monument sign on the grass verge (lt13/01 right, lt13/03) ---
    const signCx = wA[0] + uN[0] * 11.4 + nW[0] * 6.8;
    const signCz = wA[1] + uN[1] * 11.4 + nW[1] * 6.8;
    const readDir: P2 = [nW[0] * 0.736 - uN[0] * 0.677, nW[1] * 0.736 - uN[1] * 0.677];
    const signOut: P2 = [uN[0] * 0.736 + nW[0] * 0.677, uN[1] * 0.736 + nW[1] * 0.677];
    const gSign = site.ground(signCx, signCz);
    const plinthRing = localRect([signCx, signCz], readDir, -1.95, 1.95, -0.34, 0.34);
    b.prism(plinthRing, gSign - 0.8, gSign + 0.7, PAL.whiteWall, { reach: 'mid', occlude: false });
    const signFace = (leftOff: number, y: number): [number, number, number] => [
      signCx + readDir[0] * (leftOff - 1.7) + signOut[0] * 0.35,
      y,
      signCz + readDir[1] * (leftOff - 1.7) + signOut[1] * 0.35,
    ];
    b.text('NUS', {
      at: signFace(0.15, gSign + 0.22),
      along: readDir,
      height: 0.26,
      surface: PAL.signNavy,
      depth: 0.05,
      reach: 'near',
    });
    b.text('Sciences', {
      at: signFace(0.05, gSign + 0.76),
      along: readDir,
      font: 'helvetiker_bold',
      height: 0.54,
      surface: PAL.signBlue,
      depth: 0.15,
      reach: 'mid',
    });
    b.text('&', {
      at: signFace(0.1, gSign + 1.42),
      along: readDir,
      font: 'helvetiker_bold',
      height: 0.54,
      surface: PAL.signGreen,
      depth: 0.15,
      reach: 'mid',
    });
    b.text('Social', {
      at: signFace(0.84, gSign + 1.42),
      along: readDir,
      font: 'helvetiker_bold',
      height: 0.54,
      surface: PAL.signBlue,
      depth: 0.15,
      reach: 'mid',
    });
    b.text('Arts', {
      at: signFace(0.62, gSign + 2.06),
      along: readDir,
      font: 'helvetiker_bold',
      height: 0.58,
      surface: PAL.signRed,
      depth: 0.15,
      reach: 'mid',
    });
    b.text('of', {
      at: signFace(0.05, gSign + 2.25),
      along: readDir,
      font: 'helvetiker_bold',
      height: 0.3,
      surface: PAL.signGrey,
      depth: 0.14,
      reach: 'mid',
    });
    b.text('Faculty', {
      at: signFace(0.82, gSign + 2.74),
      along: readDir,
      font: 'helvetiker_bold',
      height: 0.56,
      surface: PAL.signGreen,
      depth: 0.15,
      reach: 'mid',
    });

    // --- 6. Arts Link entrance directory board & green street sign (lt13/02.jpg bottom-left) ---
    const dirX = -636.2;
    const dirZ = 177.2;
    const gDir = site.ground(dirX, dirZ);
    const dirYaw = Math.atan2(uN[1], uN[0]);
    b.box([dirX, gDir - 0.1, dirZ], [2.2, 1.55, 0.16], LT13.dirGrey, { yaw: dirYaw, reach: 'mid' });
    b.box([dirX, gDir + 1.32, dirZ], [2.22, 0.34, 0.18], LT13.dirOrange, { yaw: dirYaw, reach: 'mid' });
    // Green `Arts Link` road name sign on tall silver pole beside the board
    b.column(dirX - 1.2, dirZ + 1.2, 0.05, gDir - 0.2, gDir + 2.6, PAL.steelGalv, 'near');
    b.box([dirX - 1.2, gDir + 2.35, dirZ + 1.2], [1.1, 0.26, 0.06], LT13.streetGreen, { yaw: dirYaw, reach: 'near' });

    // --- 7. 2023 Garden: clipped layered hedges, round topiary, 4–5 m flat-topped trees & NW raintree (NO 2006 palms!) ---
    const gardenBed = clean([
      [wA[0] + nW[0] * 1.4, wA[1] + nW[1] * 1.4],
      [wB[0] + nW[0] * 1.4, wB[1] + nW[1] * 1.4],
      [wB[0] + nW[0] * 5.6, wB[1] + nW[1] * 5.6],
      [wA[0] + nW[0] * 5.6, wA[1] + nW[1] * 5.6],
    ]);
    b.planting(gardenBed, { size: 0.72, density: 1.8 });
    // 3–4 small flat-topped layered ornamental trees (4–5 m) + round topiary shrubs in front of LT13 (lt13/01, 02)
    for (const [u, d, r, sp] of [
      [3.5, 4.2, 2.2, 'ornamental'],
      [8.2, 4.8, 2.4, 'ornamental'],
      [13.4, 4.5, 2.3, 'ornamental'],
      [16.8, 3.8, 1.5, 'shrub'],
      [5.8, 5.2, 1.3, 'shrub'],
    ] as const) {
      b.tree({ x: wA[0] + uN[0] * u + nW[0] * d, z: wA[1] + uN[1] * u + nW[1] * d, radius: r, species: sp });
    }
    // Iconic big raintree on the north-west lawn between LT13 and AS2 (lt13/01, 02)
    b.tree({ x: -628.8, z: 162.5, radius: 6.2, species: 'raintree' });
  },
});
