import { clean, defineBuilding, dist2, edgeNormal, offset, type P2 } from '../../bake/builder.ts';
import { barrelRoof, groundRange, localRect, PAL, wallBox, wallText } from './kit.ts';

/**
 * LT 13 — NUS Theatrette (w142077734) & the FASS 3D monument sign on Kent Ridge Drive.
 *
 * Key visual features from lt13-01.jpg, lt-fass-01.jpg, fass-sign-01.jpg:
 * - Compact windowless auditorium box (~9.5 m eave, ~12.2 m arched roof crown — fixing world.json's
 *   16 m / wrong gable roof) clad in small off-white square ceramic mosaic tiles in vertical panel strips.
 * - Shallow curved standing-seam silver-grey metal barrel-vault roof rising above a heavy grey
 *   projecting perimeter gutter/cornice.
 * - High recessed grey rectangular metal louver vent near the NW corner & recessed timber service door
 *   under a slim metal hood on the lower west wall (lt13-01.jpg).
 * - Upper west wall raised lettering `LT13` (2020 current state, fass-sign-01.jpg).
 * - Iconic multi-colour 3D architectural monument sign (`Faculty / of Arts / & Social / Sciences` on
 *   a white `NUS` plinth) on the sloped grass verge in front of LT 13, framed by sealing-wax palms
 *   and clipped shrubs.
 */

const ID = 'w142077734';

export default defineBuilding({
  id: 'fass-lt13',
  replaces: [ID],
  sources: [
    'dossiers/fass/lt13-01.jpg: off-white mosaic tile wall with vertical expansion seams, curved standing-seam silver-grey metal barrel roof, projecting grey cornice, high louver vent, lower timber service door',
    'dossiers/fass/lt-fass-01.jpg: Kent Ridge Drive approach, proportions relative to AS3 & AS7, sloped grass embankment, sealing-wax palms & clipped shrubs, Arts Link entry',
    'dossiers/fass/fass-sign-01.jpg: 2020 updated `LT13` facade letters and multi-colour 3D `Faculty of Arts & Social Sciences` monument sign on white NUS plinth',
    'OSM w142077734 footprint',
  ],
  guesses: [
    'north and east back walls repeat the plain windowless off-white tile cladding and cornice',
    'the FASS monument sign is placed and sized (4 m plinth, 3.6 m high) by resecting fass-sign-01.jpg, good to about 1 m',
  ],
  clearTrees: [
    // Keep the sloped grass verge directly in front of LT 13 & the FASS monument sign clear of generic trees
    [
      [-636, 155],
      [-620, 155],
      [-625, 186],
      [-639, 182],
    ],
  ],
  build(b, site) {
    const def = site.def(ID);
    const ring = clean(def.poly);
    const g = groundRange(site, ring);

    // West front edge along Kent Ridge Drive: e10 (-628.4, 175.4) -> (-621.9, 157.2), L = 19.3 m
    const wA: P2 = [-628.4, 175.4];
    const wB: P2 = [-621.9, 157.2];
    const Lwest = dist2(wA, wB);
    // Unit axis along the west wall (north-northeast) — barrel vault axis runs parallel to this!
    const uN: P2 = [(wB[0] - wA[0]) / Lwest, (wB[1] - wA[1]) / Lwest]; // (0.336, -0.942)
    const nW = edgeNormal(wA, wB); // (-0.942, -0.336), pointing WNW toward Kent Ridge Drive

    const yBase = g.min - 1.5;
    // Ground along west edge is 20.3..21.7 m; back edge rises to 24.9 m.
    // Eave sits at 30.6 m (~9.5 m above the west verge), barrel crown rises to 33.2 m (~12.1 m).
    const yEave = 30.6;
    const yCorniceBot = yEave - 0.55;
    const yCorniceTop = yEave + 0.35;

    // --- 1. Main windowless off-white mosaic-tile auditorium box ---
    b.prism(ring, yBase, yEave, PAL.tileOffWhite, { top: PAL.roofDeck, reach: 'always' });

    // Vertical panel expansion-joint seams along the west and south walls (~1.8 m pitch, lt13-01.jpg)
    for (let u = 1.6; u < Lwest - 0.6; u += 1.85) {
      wallBox(b, wA, wB, u, u + 0.05, yBase + 1.0, yCorniceBot, 0.01, 0.06, PAL.as7GridLine, 'near');
    }
    const sA: P2 = [-622.7, 182.4];
    const sB: P2 = [-628.4, 175.4];
    const Lsw = dist2(sA, sB);
    for (let u = 1.5; u < Lsw - 0.5; u += 1.85) {
      wallBox(b, sA, sB, u, u + 0.05, yBase + 1.0, yCorniceBot, 0.01, 0.06, PAL.as7GridLine, 'near');
    }

    // Heavy projecting grey perimeter cornice / gutter band wrapping the entire box (lt13-01.jpg)
    b.prism(offset(ring, 0.55), yCorniceBot, yCorniceTop, PAL.metalMid, {
      bottom: PAL.soffitDark,
      top: PAL.roofDeck,
      reach: 'always',
      collide: false,
    });
    // Thin crisp shadow drip lip directly under the cornice
    b.prism(offset(ring, 0.32), yCorniceBot - 0.22, yCorniceBot, PAL.soffitDark, {
      top: false,
      bottom: PAL.soffitDark,
      reach: 'mid',
      collide: false,
      occlude: false,
    });

    // --- 2. Shallow curved standing-seam silver-grey metal barrel-vault roof (lt13-01.jpg, lt-fass-01.jpg) ---
    // Ridge runs E-W (-nW) while the standing-seam metal roof arches N-S (uN), showing its curved
    // grey fascia gable end toward Kent Ridge Drive & sweeping down toward Arts Link (lt13-01.jpg)
    const uE: P2 = [-nW[0], -nW[1]];
    const roofCenter: P2 = [
      (wA[0] + wB[0]) / 2 + uE[0] * 11.4,
      (wA[1] + wB[1]) / 2 + uE[1] * 11.4,
    ];
    barrelRoof(b, roofCenter, uE, -11.0, 11.0, 9.8, yCorniceTop + 0.2, 2.35, PAL.roofBarrel, PAL.tileOffWhite, 12);

    // --- 3. West facade details: high grey louver vent, lower timber service door & `LT13` sign ---
    // High recessed grey rectangular metal louver vent near left/NW corner of e10 (lt13-01.jpg)
    wallBox(b, wA, wB, Lwest - 4.6, Lwest - 1.2, yCorniceBot - 3.0, yCorniceBot - 1.5, 0.0, 0.14, PAL.metalMid, 'mid');
    wallBox(b, wA, wB, Lwest - 4.4, Lwest - 1.4, yCorniceBot - 2.85, yCorniceBot - 1.65, 0.05, 0.16, PAL.louvreDark, 'near');

    // Lower recessed timber service door under slim metal rain hood (lt13-01.jpg bottom left)
    const gDoor = site.ground(wB[0] - uN[0] * 2.5, wB[1] - uN[1] * 2.5);
    wallBox(b, wA, wB, Lwest - 3.6, Lwest - 1.4, gDoor - 0.2, gDoor + 2.2, 0.01, 0.1, PAL.timberDoor, 'near');
    wallBox(b, wA, wB, Lwest - 4.1, Lwest - 0.9, gDoor + 2.25, gDoor + 2.42, 0.0, 0.65, PAL.metalMid, 'near');

    // Raised dark charcoal uppercase `LT13` signage on upper right (south-west) of west facade (fass-sign-01.jpg)
    wallText(b, wA, wB, 'LT13', {
      fromLeft: 15.5,
      y: yCorniceBot - 2.2,
      height: 1.05,
      out: 0.14,
      surface: PAL.signDark,
      spacing: 1.08,
      depth: 0.1,
      reach: 'far',
    });

    // --- 4. Iconic multi-colour 3D FASS monument sign on the grass verge (fass-sign-01.jpg) ---
    // Camera resected from the wall's vertical joints in fass-sign-01.jpg: the sign stands between the covered
    // linkway and the road, north of the linkway's branch, turned about 43 degrees off the wall to face the road.
    const signCx = wA[0] + uN[0] * 12.4 + nW[0] * 6.8;
    const signCz = wA[1] + uN[1] * 12.4 + nW[1] * 6.8;
    const readDir: P2 = [nW[0] * 0.736 - uN[0] * 0.677, nW[1] * 0.736 - uN[1] * 0.677];
    const signOut: P2 = [uN[0] * 0.736 + nW[0] * 0.677, uN[1] * 0.736 + nW[1] * 0.677];
    const gSign = site.ground(signCx, signCz);
    const plinthRing = localRect([signCx, signCz], readDir, -2.02, 2.02, -0.35, 0.35);
    b.prism(plinthRing, gSign - 0.8, gSign + 0.85, PAL.whiteWall, { reach: 'mid', occlude: false });
    const signFace = (leftOff: number, y: number): [number, number, number] => [
      signCx + readDir[0] * (leftOff - 1.75) + signOut[0] * 0.36,
      y,
      signCz + readDir[1] * (leftOff - 1.75) + signOut[1] * 0.36,
    ];
    b.text('NUS', {
      at: signFace(0.15, gSign + 0.32),
      along: readDir,
      height: 0.28,
      surface: PAL.signNavy,
      depth: 0.05,
      reach: 'near',
    });
    // Stacked multi-colour 3D architectural letters atop the plinth (fass-sign-01.jpg)
    b.text('Sciences', {
      at: signFace(0.05, gSign + 0.91),
      along: readDir,
      font: 'helvetiker_bold',
      height: 0.56,
      surface: PAL.signBlue,
      depth: 0.16,
      reach: 'mid',
    });
    b.text('&', {
      at: signFace(0.1, gSign + 1.60),
      along: readDir,
      font: 'helvetiker_bold',
      height: 0.56,
      surface: PAL.signGreen,
      depth: 0.16,
      reach: 'mid',
    });
    b.text('Social', {
      at: signFace(0.87, gSign + 1.60),
      along: readDir,
      font: 'helvetiker_bold',
      height: 0.56,
      surface: PAL.signBlue,
      depth: 0.16,
      reach: 'mid',
    });
    b.text('Arts', {
      at: signFace(0.65, gSign + 2.26),
      along: readDir,
      font: 'helvetiker_bold',
      height: 0.61,
      surface: PAL.signRed,
      depth: 0.16,
      reach: 'mid',
    });
    b.text('of', {
      at: signFace(0.05, gSign + 2.47),
      along: readDir,
      font: 'helvetiker_bold',
      height: 0.32,
      surface: PAL.signGrey,
      depth: 0.14,
      reach: 'mid',
    });
    b.text('Faculty', {
      at: signFace(0.85, gSign + 2.98),
      along: readDir,
      font: 'helvetiker_bold',
      height: 0.59,
      surface: PAL.signGreen,
      depth: 0.16,
      reach: 'mid',
    });

    // --- 5. Sloped grass embankment planting: sealing-wax palms & clipped shrubs (lt13-01.jpg, lt-fass-01.jpg) ---
    const palmBed = clean([
      [wA[0] + nW[0] * 0.8, wA[1] + nW[1] * 0.8],
      [wB[0] + nW[0] * 0.8, wB[1] + nW[1] * 0.8],
      [wB[0] + nW[0] * 3.8, wB[1] + nW[1] * 3.8],
      [wA[0] + nW[0] * 3.8, wA[1] + nW[1] * 3.8],
    ]);
    b.planting(palmBed, { size: 0.85, density: 1.5 });
    for (const u of [2.5, 6.2, 10.5, 14.5, 17.5]) {
      const px = wA[0] + uN[0] * u + nW[0] * 1.9;
      const pz = wA[1] + uN[1] * u + nW[1] * 1.9;
      b.tree({ x: px, z: pz, radius: 1.9, species: 'palm' });
    }
  },
});
