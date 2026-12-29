import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  offset,
  type Builder,
  type P2,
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
 * Synthesizes:
 * - lt27-01.jpg to lt27-04.jpg (2006-2019): splayed fan-shaped white-tiled box overhanging a
 *   recessed dark-glazed ground shopfront, triple-stepped grey fascia cornice (~1 m deep),
 *   shallow silver-grey barrel-vault metal roof, recessed NW stair notch with white solid stair
 *   sides, thin cantilevered metal landing canopy, tall vertical slot window beside the notch,
 *   dark raised capitals "LIM SENG TJOE / LECTURE THEATRE (LT27)".
 * - lt28-01.jpg (2022): white-tiled box, arched shallow barrel-vault roof with curved clerestory
 *   glazing on the NW gable, triple-stepped grey fascia, dark "LT28" corner sign, lower grey
 *   horizontal louvre band, cantilevered dark-roofed side canopy, clipped shrubs.
 * - lt28-lt29-01.jpg (2007): LT29 white-tiled box with triple fascia, barrel-vault roof, and
 *   three recessed vertical windows on the upper NW face.
 * - science-drive-1-01.jpg (2022): large freestanding white 3D "Science" letters on the lawn at
 *   Science Drive 1 mouth, NUS blue/orange direction sign, orange Car Park 8 gantry boxes.
 */

const LT27_ID = 'w141907258';
const LT28_ID = 'w141907104';
const LT29_ID = 'w141907010';
const CONCOURSE_ID = 'w141907703';

export default defineBuilding({
  id: 'science-lt27-29',
  replaces: [LT27_ID, LT28_ID, LT29_ID, CONCOURSE_ID],
  sources: [
    '.audit/dossiers/science/lt27-01.jpg: 2007 NW view of LT27 white-tiled box overhanging dark ground shopfront, triple grey fascia, barrel roof, stair notch & canopy, "LIM SENG TJOE / LECTURE THEATRE (LT27)", orange car park gantries',
    '.audit/dossiers/science/lt27-02.jpg: 2006 Science Drive 1 mouth, LT27 north sign wall & barrel roof',
    '.audit/dossiers/science/lt27-03.jpg: 2007 west corner with tall vertical slot window, balcony stair & canopy, S16 behind',
    '.audit/dossiers/science/lt27-04.jpg: 2019 car-park side stair, cantilevered canopy, red paver lots',
    '.audit/dossiers/science/lt28-01.jpg: 2022 LT28 arched barrel-vault gable with clerestory glass, triple grey fascia, "LT28" sign, lower louvre band, side canopy, shrubs',
    '.audit/dossiers/science/lt28-lt29-01.jpg: 2007 LT29 white-tiled face with triple fascia & three upper recessed windows',
    '.audit/dossiers/science/science-drive-1-01.jpg: 2022 freestanding white "Science" letters on lawn, blue/orange direction sign, orange gantry',
    'OSM w141907258, w141907104, w141907010, w141907703: footprints',
  ],
  guesses: [
    'rear south/SE faces of LT27, LT28, LT29 repeat plain white-tiled cladding with triple fascia',
    'exact interior layout of the 1-storey concourse w141907703 linking LT27-29',
    '2007 NUS Co-op bookshop text omitted (possibly removed); recessed dark glazing kept',
  ],
  paving: [
    // Red-paver Car Park 8 apron & pedestrian forecourt west/north of LT27
    clean([
      [464, -64],
      [496, -70],
      [484, -30],
      [458, -36],
    ]),
  ],
  clearTrees: [
    // Keep Science Drive 1 lawn sign & LT27 front clear of obstructive generic trees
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
    const y27G = g27.min + 0.1; // ~10.0 m
    const y27Over = y27G + 3.6; // ~13.6 m overhang soffit above recessed ground shopfront
    const y27Eave = y27G + 11.4; // ~21.4 m top of white-tiled box

    // Recessed dark-glazed ground floor shopfront (inset ~1.8 m under the overhanging upper volume)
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
    // Dark fascia band immediately above the recessed shopfront windows (lt27-01.jpg)
    b.prism(offset(lt27Poly, -1.55), y27Over - 0.65, y27Over, PAL.steelDark, {
      bottom: PAL.steelDark,
      collide: false,
      occlude: false,
      reach: 'mid',
    });

    // Overhanging white-tiled main lecture theatre volume
    b.prism(lt27Poly, y27Over, y27Eave, PAL.whiteTile, {
      top: PAL.roofMetal,
      bottom: PAL.concrete,
      reach: 'always',
    });
    // Triple-stepped grey fascia cornice (~1.0 m deep)
    steppedFascia(b, lt27Poly, y27Eave + 0.1, 1.0);
    // Shallow curved silver-grey barrel-vault roof tucked cleanly inside LT27's splayed footprint (lt27-01.jpg)
    barrelVaultBox(b, [495.8, -45.5], [0.905, -0.425], 11.8, 12.8, y27Eave - 0.05, 1.85, {
      roofSurf: PAL.roofMetal,
      gableSurf: PAL.whiteTile,
      soffitSurf: PAL.steelLight,
      segs: 10,
      thick: 0.24,
      reach: 'always',
    });

    // Main north-facing sign wall: find the broad NNW face facing Lower Kent Ridge Road
    const signA: P2 = [491.8, -60.4];
    const signB: P2 = [501.2, -64.9];
    const [sA, sB] = outwardEdge(signA, signB, -0.44, -0.9);
    // Raised dark capitals "LIM SENG TJOE / LECTURE THEATRE (LT27)" clearing the right slot window (lt27-01.jpg, 02.jpg, 03.jpg)
    wallText(b, sA, sB, 'LIM SENG TJOE', {
      fromLeft: 0.35,
      y: y27Eave - 2.25,
      height: 0.46,
      out: 0.14,
      surface: PAL.signDark,
      reach: 'far',
    });
    wallText(b, sA, sB, 'LECTURE THEATRE (LT27)', {
      fromLeft: 0.35,
      y: y27Eave - 3.0,
      height: 0.35,
      out: 0.14,
      surface: PAL.signDark,
      reach: 'far',
    });
    // Tall vertical dark slot window right beside the stair notch corner (lt27-03.jpg)
    wallBox(b, sA, sB, 0.25, 1.15, y27Over + 0.8, y27Eave - 1.9, 0.01, 0.14, PAL.glassDark, 'mid');

    // Recessed NW stair notch, walkable white-sided exterior stair, & cantilevered flat metal canopy (lt27-01, 03, 04)
    const notchA: P2 = [485.8, -61.8];
    const notchB: P2 = [491.6, -60.2];
    const gNotch = site.ground(487.5, -63.0);
    const yLand = y27Over + 2.8; // upper stair landing
    // Walkable exterior stair climbing along the front notch from right/west up to the east landing
    b.stairs([483.8, -62.5], [489.6, -61.2], 2.0, gNotch, yLand, PAL.whiteTile);
    // Solid white stair side parapet & stainless handrail matching lt27-01.jpg / lt27-04.jpg
    for (let k = 0; k < 5; k++) {
      const f0 = k / 5;
      const f1 = (k + 1) / 5;
      const x0 = lerp(483.8, 489.6, f0);
      const z0 = lerp(-63.5, -62.2, f0);
      const x1 = lerp(483.8, 489.6, f1);
      const z1 = lerp(-63.5, -62.2, f1);
      const yStep = lerp(gNotch, yLand, f1);
      b.prism(
        clean([
          [x0, z0 - 0.12],
          [x1, z1 - 0.12],
          [x1, z1 + 0.12],
          [x0, z0 + 0.12],
        ]),
        Math.max(gNotch - 0.3, yStep - 1.2),
        yStep + 0.75,
        PAL.whiteTile,
        { reach: 'mid', collide: false, occlude: false },
      );
    }
    b.railing(
      [
        [483.8, -63.5],
        [489.6, -62.2],
      ],
      lerp(gNotch, yLand, 0.5) + 0.4,
      0.85,
      PAL.steelLight,
      null,
      false,
    );
    // Upper landing slab + thin flat cantilevered metal canopy above the landing (lt27-01.jpg, lt27-04.jpg)
    const landPoly = clean([
      [485.4, -62.8],
      [491.0, -61.4],
      [490.2, -58.6],
      [484.8, -60.0],
    ]);
    b.prism(landPoly, yLand - 0.35, yLand, PAL.whiteTile, { bottom: PAL.concrete, reach: 'mid' });
    const canPoly = offset(landPoly, 0.55);
    b.prism(canPoly, yLand + 2.65, yLand + 2.9, PAL.ltFascia, {
      top: PAL.roofMetal,
      bottom: PAL.concrete,
      collide: false,
      occlude: false,
      reach: 'mid',
    });
    for (const p of [notchA, notchB]) {
      b.column(p[0] - 0.4, p[1] - 0.8, 0.16, y27G - 0.5, yLand + 2.65, PAL.whiteTile, 'mid');
    }

    // --- 2. Science Drive 1 Mouth Forecourt (science-drive-1-01.jpg, lt27-01.jpg) ---
    // Large freestanding white 3D "Science" letters on the lawn facing NNW toward Lower Kent Ridge Road
    const gSign = site.ground(494.0, -76.0);
    const signU: P2 = [0.91, -0.41];
    const signAlong: P2 = [-0.91, 0.41]; // reading left-to-right when viewed from NNW (Lower Kent Ridge Road)
    const plinthRing = localRect([494.6, -75.3], signU, -5.8, 5.2, -0.5, 0.5);
    b.prism(plinthRing, gSign - 0.6, gSign + 0.35, PAL.concrete, { reach: 'mid' });
    b.text('Science', {
      at: [498.6, gSign + 0.35, -77.1],
      along: signAlong,
      height: 1.45,
      depth: 0.28,
      surface: PAL.signWhite,
      font: 'helvetiker_bold',
      reach: 'far',
    });

    // NUS blue & orange "Science Drive 1" direction sign board near the road junction (science-drive-1-01.jpg)
    const gDir = site.ground(494.5, -83.5);
    const dirYaw = Math.atan2(-0.41, 0.91);
    b.column(493.5, -83.2, 0.06, gDir - 0.3, gDir + 2.2, PAL.steel, 'near');
    b.column(495.5, -84.1, 0.06, gDir - 0.3, gDir + 2.2, PAL.steel, 'near');
    b.box([494.5, gDir + 0.8, -83.65], [2.2, 1.05, 0.1], PAL.concrete, { yaw: dirYaw, reach: 'near' });
    b.box([494.5, gDir + 1.85, -83.65], [2.2, 0.22, 0.11], PAL.nusOrange, { yaw: dirYaw, reach: 'near' });
    b.box([494.5, gDir + 2.07, -83.65], [2.2, 0.32, 0.11], PAL.nusBlue, { yaw: dirYaw, reach: 'near' });

    // Orange Car Park 8 gantry boxes beside the car park entry (lt27-01.jpg, science-drive-1-01.jpg)
    for (const [gx, gz] of [
      [479.0, -68.0],
      [472.0, -65.2],
    ]) {
      const gy = site.ground(gx, gz);
      b.box([gx, gy, gz], [0.45, 1.15, 0.45], PAL.nusOrange, { reach: 'near', collide: true });
    }
    // Low clipped hedge along the LT27 lawn edge (lt27-01.jpg)
    b.planting(
      clean([
        [486, -66],
        [504, -74],
        [506, -70],
        [488, -62],
      ]),
      { size: 0.75, density: 1.5 },
    );

    // --- 3. LT28 (w141907104, lt28-01.jpg) ---
    const lt28Poly = clean(site.def(LT28_ID).poly);
    const g28 = groundRange(site, lt28Poly);
    const y28Base = g28.min - 2.0;
    const y28G = g28.min + 0.1; // ~10.5 m
    const y28Lower = y28G + 3.5; // lower louvre & plinth zone
    const y28Eave = y28G + 11.8; // ~22.3 m eaves

    // Slightly inset white-rendered ground plinth
    b.prism(offset(lt28Poly, -0.7), y28Base, y28Lower, PAL.whiteWall, { reach: 'always' });
    // Horizontal grey louvre ventilation band wrapping the lower rim (lt28-01.jpg)
    b.prism(offset(lt28Poly, -0.05), y28Lower - 1.05, y28Lower, PAL.louvreGrey, {
      bottom: PAL.steelDark,
      collide: false,
      occlude: false,
      reach: 'mid',
    });
    // Main white-tiled upper box
    b.prism(lt28Poly, y28Lower, y28Eave, PAL.whiteTile, {
      top: PAL.roofMetal,
      bottom: PAL.concrete,
      reach: 'always',
    });
    steppedFascia(b, lt28Poly, y28Eave + 0.1, 0.95);
    // Arched shallow barrel-vault roof with curved clerestory glazing on the NNW gable (lt28-01.jpg)
    barrelRoofOnRing(b, lt28Poly, y28Eave + 0.05, 2.35, {
      overhang: 0.45,
      roofSurf: PAL.roofMetal,
      gableSurf: PAL.whiteTile,
      gableGlass: true,
    });

    // Dark "LT28" corner sign on the NNW gable edge facing Lower Kent Ridge Road (lt28-01.jpg)
    // Edge [0]: (525.3,-86.0)->(543.9,-79.3), n=(0.34,-0.94)
    const [lt28A, lt28B] = outwardEdge([525.3, -86.0], [543.9, -79.3], 0.34, -0.94);
    wallText(b, lt28A, lt28B, 'LT28', {
      fromLeft: 16.5,
      y: y28Eave - 1.85,
      height: 0.68,
      out: 0.15,
      surface: PAL.signDark,
      reach: 'far',
    });

    // Thin cantilevered dark-roofed metal canopy along the SW wall of LT28 (lt28-01.jpg)
    // Edge [4]: (516.2,-60.3)->(525.3,-86.0), n=(-0.94,-0.33)
    const [swA, swB] = outwardEdge([516.2, -60.3], [525.3, -86.0], -0.94, -0.33);
    wallBox(b, swA, swB, 1.0, dist2(swA, swB) - 1.0, y28Lower - 0.95, y28Lower - 0.72, 0.0, 2.2, PAL.roofDarkMetal, 'mid');
    // Clipped shrubs & cloud-pruned bushes in front of LT28 (lt28-01.jpg)
    b.planting(
      clean([
        [511, -66],
        [521, -86],
        [524, -85],
        [515, -65],
      ]),
      { size: 0.95, density: 1.3 },
    );

    // --- 4. LT29 (w141907010, lt28-lt29-01.jpg) ---
    const lt29Poly = clean(site.def(LT29_ID).poly);
    const g29 = groundRange(site, lt29Poly);
    const y29Base = g29.min - 2.0;
    const y29G = g29.min + 0.1;
    const y29Eave = y29G + 11.8;

    b.prism(lt29Poly, y29Base, y29Eave, PAL.whiteTile, { top: PAL.roofMetal, reach: 'always' });
    steppedFascia(b, lt29Poly, y29Eave + 0.1, 0.95);
    barrelRoofOnRing(b, lt29Poly, y29Eave + 0.05, 1.9, {
      overhang: 0.45,
      roofSurf: PAL.roofMetal,
      gableSurf: PAL.whiteTile,
    });
    // Three recessed vertical windows on the upper NW wall of LT29 (lt28-lt29-01.jpg right edge)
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

    // --- 5. Connecting 1-Storey Concourse Foyer (w141907703) ---
    const concPoly = clean(site.def(CONCOURSE_ID).poly);
    const gConc = groundRange(site, concPoly);
    const yConcTop = gConc.max + 4.3;
    b.storeys(
      concPoly,
      { y0: gConc.min + 0.1, floors: 1, floorH: yConcTop - gConc.min - 0.1, parapet: 0.55, base: gConc.min - 1.8 },
      {
        kind: 'ribbon',
        wall: PAL.whiteTile,
        glass: PAL.glassDark,
        bay: 2.8,
        sill: 0.9,
        head: Math.max(2.2, yConcTop - gConc.min - 1.3),
        reveal: 0.25,
        mullion: { width: 0.07, depth: 0.07, surface: PAL.steel },
      },
    );
    b.roof(concPoly, yConcTop, 0.55, PAL.roofDeck, PAL.ltFascia);
  },
});
