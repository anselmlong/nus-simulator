import {
  clean,
  defineBuilding,
  lerp,
  type Builder,
  type FacadeRecipe,
  type P2,
  type P3,
  type Site,
} from '../../bake/builder.ts';
import {
  PAL,
  circleRing,
  flagpole,
  groundRange,
  localRect,
  polyTiledRoof,
  seatPlinth,
  slopedSlab,
  strut,
  wallBox,
  wallText,
} from './kit.ts';

/**
 * Temasek Hall (12 Kent Ridge Drive):
 * - Main Entrance / Communal Pavilion (w142221851): Iconic asymmetric A-frame cream stucco gable whose right
 *   roof slope sweeps all the way down to ground level, flat cantilevered entrance canopy with dark 3D
 *   "TEMASEK HALL" sign, vertical forest-green wall lettering, trapezoidal top window, recessed L3 balcony,
 *   dark-green pillar banners, red fire-breeching inlets, adjacent brown-tiled east gallery wing, and the
 *   planted roundabout island with brushed stainless-steel ribbon sculpture ("Rhythm in Space") and 3 flagpoles
 *   (temasek-01.jpg).
 * - Residential Blocks A-E (w142221852, w142221865, w142221858, w142221853, w142221863): 4-storey warm cream
 *   concrete-frame courtyard slabs with deeply recessed dark windows and terracotta-brown pitched tiled roofs.
 */

const RES_BLOCKS = ['w142221852', 'w142221865', 'w142221858', 'w142221853', 'w142221863'] as const;

function buildAFrameEntranceAndCommunal(b: Builder, site: Site) {
  const def = site.def('w142221851');
  const ring = clean(def.poly);
  const g = groundRange(site, ring);

  // North entrance edge e0: [-574.4, 411.0] -> [-557.0, 403.6] (facing NNW toward roundabout)
  // Standing at roundabout facing SSE toward the hall:
  //   u runs RIGHT (WSW, from [-557.0, 403.6] toward [-574.4, 411.0])
  //   v runs OUTWARD toward roundabout (NNW)
  const pLeft: P2 = [-557.0, 403.6];
  const pRight: P2 = [-574.4, 411.0];
  const uRaw: P2 = [pRight[0] - pLeft[0], pRight[1] - pLeft[1]];
  const uLen = Math.hypot(uRaw[0], uRaw[1]); // 18.9 m
  const u: P2 = [uRaw[0] / uLen, uRaw[1] / uLen]; // ~ (-0.92, 0.39)
  const v: P2 = [-u[1], u[0]]; // ~ (-0.39, -0.92) outward NNW toward roundabout

  // Center of the north gable base along e0
  const origin: P2 = [(pLeft[0] + pRight[0]) / 2, (pLeft[1] + pRight[1]) / 2]; // (-565.7, 407.3)
  const toWorld = (du: number, dv: number): P2 => [
    origin[0] + u[0] * du + v[0] * dv,
    origin[1] + u[1] * du + v[1] * dv,
  ];
  const P3at = (du: number, dv: number, y: number): P3 => {
    const p = toWorld(du, dv);
    return [p[0], y, p[1]];
  };

  // Roundabout / entrance ground level (~17.1 m); rear of w142221851 drops to g = 8.9 m!
  const yBase = 17.1;

  // --- 1. Rear communal / dining wing (stepped down the steep hillside from v = -18 to -52) ---
  const rearRing = clean([
    [-542.9, 422.3],
    [-530.9, 446.7],
    [-568.3, 465.3],
    [-586.8, 428.1],
    [-575.1, 421.9],
    [-551.0, 423.1],
  ]);
  const gRear = groundRange(site, rearRing);
  const yRear0 = gRear.min + 0.15;
  seatPlinth(b, rearRing, gRear.min - 2.0, yRear0 + 0.1, PAL.plinthConcrete);
  b.storeys(
    rearRing,
    { y0: yRear0, floors: 4, floorH: 3.55, base: gRear.min - 2.0 },
    {
      wall: PAL.temasekCream,
      glass: PAL.glassDark,
      kind: 'punched',
      bay: 4.0,
      open: 0.62,
      sill: 0.9,
      head: 2.6,
      reveal: 0.4,
      ledge: { depth: 0.35, thick: 0.25, at: 0, surface: PAL.temasekCream },
      mullion: { width: 0.08, depth: 0.08, surface: PAL.mullionDark },
    },
  );
  polyTiledRoof(b, rearRing, yRear0 + 4 * 3.55, {
    tile: PAL.terracottaDark,
    fascia: PAL.temasekCream,
    soffit: PAL.soffitWarm,
    maxRise: 3.4,
  });

  // --- 2. East adjoining gallery wing with terracotta-brown pitched tiled roof (left edge of temasek-01.jpg) ---
  const eastRing = clean([
    [-557.1, 412.4],
    [-548.5, 407.8],
    [-545.6, 413.7],
    [-553.6, 417.7],
    [-551.0, 423.1],
    [-544.2, 419.8],
    [-542.9, 422.3],
    [-557.0, 425.0],
  ]);
  const gEast = groundRange(site, eastRing);
  seatPlinth(b, eastRing, gEast.min - 1.8, yBase + 0.1, PAL.plinthConcrete);
  b.storeys(
    eastRing,
    { y0: yBase, floors: 2, floorH: 3.4, base: gEast.min - 1.8 },
    {
      wall: PAL.temasekCream,
      glass: PAL.glassDark,
      kind: 'punched',
      bay: 3.6,
      open: 0.55,
      sill: 0.95,
      head: 2.55,
      reveal: 0.45,
      ledge: { depth: 0.55, thick: 0.28, at: 0, surface: PAL.temasekCream },
    },
  );
  polyTiledRoof(b, eastRing, yBase + 6.8, {
    tile: PAL.terracottaDark,
    fascia: PAL.temasekCream,
    soffit: PAL.soffitWarm,
    maxRise: 3.2,
  });

  // --- 3. Iconic Asymmetric A-Frame Entrance Pavilion (temasek-01.jpg centerpiece) ---
  // Left wall at uL = -9.4, gable peak at uPeak = -1.2 (yPeak = yBase + 13.0),
  // Left eave at uL - 1.1 = -10.5 (yEaveL = yBase + 8.4),
  // Right sweeping roof slope descends from (uPeak = -1.2, yPeak = yBase + 13.0) all the way to (uToe = +13.6, yToe = yBase + 0.3)!
  const uL = -9.4;
  const uPeak = -1.2;
  const uWallR = 5.4; // main enclosed entrance hall ends here; open triangular porch continues to uToe
  const uToe = 13.6;
  const yEaveL = yBase + 8.4;
  const yPeak = yBase + 13.0;
  const yToe = yBase + 0.05;
  const depthV = -22.5; // runs SSE back into the communal block

  // Helper for roof height at any u along the asymmetric A-frame
  const roofY = (du: number): number =>
    du <= uPeak
      ? lerp(yEaveL, yPeak, (du - (uL - 1.1)) / (uPeak - (uL - 1.1)))
      : lerp(yPeak, yToe, (du - uPeak) / (uToe - uPeak));

  // Grounded base plinth under entire A-frame footprint (down to g.min - 1.5 so hillside rear never floats)
  const aBaseRing = localRect(origin, u, uL, uToe, depthV, 0.2);
  seatPlinth(b, aBaseRing, g.min - 1.8, yBase + 0.1, PAL.temasekShadow);

  // Main enclosed block below left eave (uL .. uWallR, yBase .. yEaveL)
  const mainBlock = localRect(origin, u, uL, uWallR, depthV, 0.0);
  b.prism(mainBlock, yBase, yEaveL, PAL.temasekCream, { reach: 'always' });

  // Upper gable triangular fill (front & back faces + sloped ceiling enclosure) above yEaveL up to yPeak
  const gLeft = P3at(uL, 0.0, yEaveL);
  const gPeak = P3at(uPeak, 0.0, yPeak);
  const gRight = P3at(uWallR, 0.0, roofY(uWallR));
  const gRightLow = P3at(uWallR, 0.0, yEaveL);
  // Front gable upper polygon (4 verts: left eave -> peak -> right wall intersection -> right eave)
  b.face([gLeft, gRightLow, gRight, gPeak], [v[0], 0, v[1]], PAL.temasekCream, 'always');
  // Back gable upper polygon
  const bLeft = P3at(uL, depthV, yEaveL);
  const bPeak = P3at(uPeak, depthV, yPeak);
  const bRight = P3at(uWallR, depthV, roofY(uWallR));
  const bRightLow = P3at(uWallR, depthV, yEaveL);
  b.face([bRightLow, bLeft, bPeak, bRight], [-v[0], 0, -v[1]], PAL.temasekCream, 'always');

  // Sweeping Asymmetric A-Frame Roof Slabs (left slope + long ground-reaching right slope)
  const roofOverFront = 1.4;
  const roofOverBack = -depthV + 0.8;
  // Left roof plane (from uL - 1.2 up to uPeak)
  slopedSlab(
    b,
    [
      toWorld(uL - 1.2, roofOverFront),
      toWorld(uPeak, roofOverFront),
      toWorld(uPeak, -roofOverBack),
      toWorld(uL - 1.2, -roofOverBack),
    ],
    [yEaveL, yPeak, yPeak, yEaveL],
    0.85,
    PAL.terracottaDark,
    PAL.temasekCream,
    PAL.temasekCream,
    'always',
  );
  // Right sweeping diagonal roof plane (from uPeak down to uToe touching the ground!)
  slopedSlab(
    b,
    [
      toWorld(uPeak, roofOverFront),
      toWorld(uToe, roofOverFront),
      toWorld(uToe, -roofOverBack),
      toWorld(uPeak, -roofOverBack),
    ],
    [yPeak, yToe + 0.75, yToe + 0.75, yPeak],
    0.9,
    PAL.terracottaDark,
    PAL.temasekCream,
    PAL.temasekCream,
    'always',
  );

  // Dark brown thin roof edge trim along front gable rake (temasek-01.jpg)
  strut(b, P3at(uL - 1.2, roofOverFront + 0.04, yEaveL + 0.04), P3at(uPeak, roofOverFront + 0.04, yPeak + 0.04), 0.16, 0.18, PAL.timberDark, 'far');
  strut(b, P3at(uPeak, roofOverFront + 0.04, yPeak + 0.04), P3at(uToe, roofOverFront + 0.04, yToe + 0.78), 0.16, 0.18, PAL.timberDark, 'far');

  // Right-side lower planted plinth wall beneath the open triangular porch void + bright red fire-breeching inlets
  const plinthR = localRect(origin, u, uWallR - 0.1, uToe - 0.3, -8.5, 0.4);
  b.prism(plinthR, yBase - 0.5, yBase + 2.3, PAL.temasekCream, { reach: 'mid' });
  // Cascading hedge planters along top of right plinth wall (temasek-01.jpg)
  b.planting(localRect(origin, u, uWallR + 0.2, uToe - 2.6, -0.4, 0.7), { y: yBase + 2.3, size: 0.85, density: 1.8 });
  // Red fire-breeching inlet pipe & twin red boxes on front of right plinth (temasek-01.jpg)
  // fA -> fB runs from uToe -> uL so edgeNormal(fA, fB) points along +v!
  const fA = toWorld(uToe, 0.0);
  const fB = toWorld(uL, 0.0);
  const fromRight = (du: number) => uToe - du; // distance from fA along fA -> fB

  // Red fire pipes & boxes near right toe (du = +8.0..+12.2)
  wallBox(b, fA, fB, fromRight(11.6), fromRight(8.0), yBase + 0.72, yBase + 0.84, 0.4, 0.55, PAL.fireRed, 'near');
  wallBox(b, fA, fB, fromRight(11.2), fromRight(10.5), yBase + 0.3, yBase + 0.95, 0.4, 0.65, PAL.fireRed, 'near');
  wallBox(b, fA, fB, fromRight(9.8), fromRight(9.1), yBase + 0.3, yBase + 0.95, 0.4, 0.65, PAL.fireRed, 'near');

  // --- Front Gable Elevation Articulation (temasek-01.jpg) ---
  // 1. Vertical forest-green "TEMASEK HALL" lettering down the left gable wall (u = -8.4)
  const vertLetters = ['T', 'E', 'M', 'A', 'S', 'E', 'K', '', 'H', 'A', 'L', 'L'];
  vertLetters.forEach((ch, idx) => {
    if (!ch) return;
    wallText(b, fA, fB, ch, {
      fromLeft: 1.0,
      y: yBase + 7.45 - idx * 0.48,
      height: 0.32,
      out: 0.07,
      surface: PAL.signForest,
      reach: 'mid',
    });
  });

  // 2. Left window stack (3 dark bronze-framed windows, u = -6.2 .. -3.4; top window is trapezoidal following roof rake!)
  wallBox(b, fA, fB, fromRight(-3.4), fromRight(-6.2), yBase + 0.8, yBase + 3.4, -0.04, 0.08, PAL.glassDark, 'mid');
  wallBox(b, fA, fB, fromRight(-3.4), fromRight(-6.2), yBase + 4.2, yBase + 6.9, -0.04, 0.08, PAL.glassDark, 'mid');
  // Trapezoidal Level 3 window directly under left roof slope
  const tw0 = P3at(-6.2, 0.08, yBase + 7.6);
  const tw1 = P3at(-3.4, 0.08, yBase + 7.6);
  const tw2 = P3at(-3.4, 0.08, roofY(-3.4) - 1.05);
  const tw3 = P3at(-6.2, 0.08, roofY(-6.2) - 1.05);
  b.face([tw1, tw0, tw3, tw2], [v[0], 0, v[1]], PAL.glassDark, 'mid');

  // 3. Center Level 3 recessed open-air balcony under the gable peak (u = -2.4 .. +3.2, y = yBase + 7.8 .. 10.6)
  wallBox(b, fA, fB, fromRight(3.2), fromRight(-2.4), yBase + 7.8, yBase + 10.6, -0.04, 0.08, PAL.glassDark, 'mid');
  // Balcony slab & metal railing with greenery
  wallBox(b, fA, fB, fromRight(3.3), fromRight(-2.5), yBase + 7.65, yBase + 7.9, 0.0, 0.55, PAL.temasekCream, 'mid');
  b.railing([toWorld(-2.4, 0.45), toWorld(3.2, 0.45)], yBase + 7.9, 0.95, PAL.mullionDark);
  b.planting(localRect(origin, u, -2.2, 3.0, -0.1, 0.45), { y: yBase + 7.9, size: 0.65, density: 1.5 });

  // 4. Center Level 2 wide dark-glazed ribbon window above entrance canopy (u = -2.4 .. +3.4, y = yBase + 4.9 .. 7.1)
  wallBox(b, fA, fB, fromRight(3.4), fromRight(-2.4), yBase + 4.9, yBase + 7.1, -0.04, 0.08, PAL.glassDark, 'mid');

  // 5. Shadowed entrance lobby recess + broad entry steps + twin dark-green vertical pillar banners
  wallBox(b, fA, fB, fromRight(3.4), fromRight(-2.4), yBase, yBase + 3.6, -0.04, 0.08, PAL.glassDark, 'mid');
  // Cantilevered flat concrete entrance canopy projecting toward the roundabout (temasek-01.jpg)
  const canRing = localRect(origin, u, -3.2, 4.6, -0.2, 4.4);
  b.prism(canRing, yBase + 3.45, yBase + 4.65, PAL.temasekCream, {
    top: PAL.flatDeck,
    bottom: PAL.soffitWarm,
    reach: 'always',
  });
  // Two dark-green square entrance columns carrying the vertical hall motto banners
  for (const su of [-2.4, 3.8]) {
    const cp = toWorld(su, 3.6);
    b.box([cp[0], yBase - 0.2, cp[1]], [0.58, 3.7, 0.58], PAL.bannerGreen, {
      yaw: Math.atan2(u[1], u[0]),
      reach: 'mid',
    });
  }
  // Bold dark-charcoal 3D "TEMASEK HALL" letters centered cleanly across the entrance canopy fascia
  const canFrontA = toWorld(4.6, 4.4);
  const canFrontB = toWorld(-3.2, 4.4); // edgeNormal points +v!
  wallText(b, canFrontA, canFrontB, 'TEMASEK HALL', {
    fromLeft: 0.9,
    y: yBase + 3.8,
    height: 0.43,
    out: 0.09,
    surface: PAL.signCharcoal,
    spacing: 1.03,
    reach: 'far',
  });

  // --- 4. Roundabout Island, "Rhythm in Space" Ribbon Sculpture & 3 Flagpoles (temasek-01.jpg) ---
  const rbC: P2 = toWorld(0.6, 11.2); // centered in the roundabout loop ~(-561.9, 396.7)
  const rbG = site.ground(rbC[0], rbC[1]);
  // Raised circular planted island with alternating black/white kerb feel
  b.prism(circleRing(rbC[0], rbC[1], 5.3, 20), rbG - 0.5, rbG + 0.18, PAL.curbWhite, {
    top: PAL.greyPaver,
    reach: 'mid',
    occlude: false,
  });
  b.planting(circleRing(rbC[0], rbC[1], 4.8, 16), { y: rbG + 0.18, size: 1.1, density: 1.3 });
  // Trimmed topiary cluster on right half of island
  b.tree({ x: rbC[0] + u[0] * 1.4, z: rbC[1] + u[1] * 1.4, y: rbG + 0.2, radius: 1.5, species: 'shrub' });
  // Stone plaque plinth in front of island ("Rhythm in Space")
  const plq = toWorld(-1.8, 15.2);
  b.box([plq[0], rbG, plq[1]], [0.75, 0.95, 0.45], PAL.plinthConcrete, {
    yaw: Math.atan2(u[1], u[0]),
    reach: 'near',
  });
  b.box([plq[0] + v[0] * 0.2, rbG + 0.45, plq[1] + v[1] * 0.2], [0.55, 0.35, 0.08], PAL.signWhite, {
    yaw: Math.atan2(u[1], u[0]),
    reach: 'near',
  });

  // Brushed stainless-steel ribbon sculpture ("Rhythm in Space"): cylindrical pedestal + twin twisting metallic ribbons
  const scP: P2 = [rbC[0] - u[0] * 0.6, rbC[1] - u[1] * 0.6];
  b.column(scP[0], scP[1], 0.48, rbG, rbG + 1.05, PAL.plinthConcrete, 'mid');
  const sPt = (du: number, dv: number, h: number): P3 => [
    scP[0] + u[0] * du + v[0] * dv,
    rbG + 1.05 + h,
    scP[1] + u[1] * du + v[1] * dv,
  ];
  // Sweeping S-curve metallic ribbon struts (temasek-01.jpg)
  const rib1: P3[] = [
    sPt(0.0, 0.0, 0.0),
    sPt(0.75, 0.15, 0.95),
    sPt(-0.65, -0.1, 2.0),
    sPt(0.4, 0.1, 3.1),
    sPt(-0.25, 0.0, 3.85),
  ];
  const rib2: P3[] = [
    sPt(0.15, -0.15, 0.0),
    sPt(-0.55, 0.2, 1.15),
    sPt(0.65, -0.1, 2.2),
    sPt(-0.35, 0.1, 3.35),
  ];
  for (let i = 0; i < rib1.length - 1; i++) strut(b, rib1[i], rib1[i + 1], 0.34, 0.08, PAL.steelBright, 'mid');
  for (let i = 0; i < rib2.length - 1; i++) strut(b, rib2[i], rib2[i + 1], 0.28, 0.08, PAL.steelLight, 'mid');

  // 3 tall silver flagpoles behind the sculpture (SG red, NUS orange, Hall white)
  const flagConfigs: [number, typeof PAL.flagRed][] = [
    [-0.7, PAL.flagRed],
    [0.7, PAL.flagGold],
    [2.1, PAL.flagWhite],
  ];
  for (const [su, fl] of flagConfigs) {
    const fp = toWorld(su, 9.0);
    flagpole(b, fp[0], fp[1], site.ground(fp[0], fp[1]), 9.2, fl, u);
  }

  // Orange parking barrier post on right driveway (temasek-01.jpg right)
  const barP = toWorld(15.2, 6.2);
  const barG = site.ground(barP[0], barP[1]);
  b.box([barP[0], barG, barP[1]], [0.35, 1.05, 0.35], PAL.barrierOrange, { reach: 'near' });
  b.box([barP[0], barG + 0.9, barP[1]], [0.1, 3.2, 0.1], PAL.signWhite, { reach: 'near' });
}

function buildResidentialBlock(b: Builder, site: Site, id: string) {
  const def = site.def(id);
  const ring = clean(def.poly);
  const g = groundRange(site, ring);
  const floors = 4;
  const floorH = 3.45;
  const y0 = Math.max(g.min + 0.12, g.max - 3.6);
  const top = y0 + floors * floorH;

  seatPlinth(b, ring, g.min - 1.8, y0 + 0.1, PAL.plinthConcrete);

  // Cream concrete frame grid (~4 m bays) with deeply recessed dark windows & solid cream spandrels (temasek-01.jpg background)
  const recipe: FacadeRecipe = {
    wall: PAL.temasekCream,
    glass: PAL.glassDark,
    kind: 'punched',
    bay: 3.9,
    open: 0.64,
    sill: 0.95,
    head: 2.55,
    reveal: 0.42,
    ledge: { depth: 0.32, thick: 0.24, at: 0, surface: PAL.temasekCream },
    fins: { every: 1, depth: 0.32, width: 0.38, surface: PAL.temasekCream },
    mullion: { width: 0.07, depth: 0.06, surface: PAL.mullionDark },
  };
  b.storeys(ring, { y0, floors, floorH, base: g.min - 1.8 }, recipe);

  polyTiledRoof(b, ring, top, {
    tile: PAL.terracottaDark,
    fascia: PAL.temasekCream,
    soffit: PAL.soffitWarm,
    overhang: 0.65,
    maxRise: 3.4,
  });
}

export default defineBuilding({
  id: 'halls-west-temasek',
  replaces: ['w142221851', ...RES_BLOCKS],
  sources: [
    '/home/ubuntu/nus-simulator-app/.audit/dossiers/halls/temasek-01.jpg: asymmetric A-frame cream stucco entrance pavilion, ground-reaching right slope, cantilevered TEMASEK HALL canopy, vertical forest-green wall lettering, trapezoidal L3 window, recessed peak balcony, green banners, red fire inlets, roundabout island, Rhythm in Space stainless ribbon sculpture, 3 flagpoles, orange barrier, adjacent brown-tiled wing, cream-framed residential block behind',
    'OSM footprints w142221851, w142221852, w142221865, w142221858, w142221853, w142221863',
  ],
  guesses: [
    'Rear communal/dining wing of w142221851 steps down hillside with matching cream frame and terracotta-brown pitched roof',
    'Residential Blocks A-E repeat the cream concrete frame and brown-terracotta tiled roof glimpsed at left and rear-right of temasek-01.jpg',
    'Roundabout sculpture ribbon curvature simplified to twin S-curve brushed-steel profiles',
  ],
  clearTrees: [
    // Keep Temasek roundabout and A-frame entrance facade clear of stray world trees
    [
      [-584, 386],
      [-544, 386],
      [-544, 418],
      [-584, 418],
    ],
  ],
  build(b, site) {
    buildAFrameEntranceAndCommunal(b, site);
    for (const id of RES_BLOCKS) buildResidentialBlock(b, site, id);

    // Tall conifers / Norfolk Island pines lining the right (west) embankment as in temasek-01.jpg
    for (const [x, z, r] of [
      [-586, 405, 3.6],
      [-592, 412, 4.2],
      [-596, 421, 4.4],
    ] as const) {
      b.tree({ x, z, radius: r, species: 'ornamental', y: site.ground(x, z) });
    }
  },
});
