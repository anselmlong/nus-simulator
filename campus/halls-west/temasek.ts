import {
  clean,
  defineBuilding,
  dist2,
  lerp,
  surf,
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
  frameRect,
  groundRange,
  localRect,
  outwardEdge,
  pitchedRectRoof,
  polyTiledRoof,
  seatPlinth,
  slopedSlab,
  strut,
  wallBox,
  wallText,
} from './kit.ts';

/**
 * Temasek Hall (12 Kent Ridge Drive):
 * Rebuilt from 2023 KartaView & Wikimedia photos (.audit/realism/refs/temasek-hall/01..13.jpg):
 * - Main Entrance Pavilion (w142221851): Iconic asymmetric A-frame cream stucco gable (#D9CFC3, ~26 m wide,
 *   13.5 m peak) whose free-leaning right rafter sweeps down to ground over two open planted terraces,
 *   11 m wide flat cantilevered entrance canopy with exposed silver-grey steel space-frame ceiling (#77777F),
 *   raised dark-grey "TEMASEK HALL" capitals, vertical forest-green wall lettering, fat tapered cream columns
 *   carrying teal/navy vertical banners, and 12 full-width bright orange quarry-tile entry steps (#B4532F)
 *   with yellow nosings (#E0B23A) (photos 01, 02).
 * - Second Steep A-Frame Dining Hall Gable immediately left (east) of the main entrance gable, with red-pink
 *   tiled roof (#B05A55), dark triangular gable glass, two small wind turbines peeking behind, and the sweeping
 *   cream concrete stair footbridge on slender white columns dropping in orange quarry-tile flights with
 *   stainless rails across the front (photos 01, 02, 03).
 * - Residential Blocks A-E (w142221852, w142221865, w142221858, w142221853, w142221863):
 *   4-storey FLAT-ROOFED cream concrete grid blocks with deep 1.0 m cream vertical fins and slab ledges,
 *   peach recessed inner walls (#E0A98A), narrow vertical dark-blue-grey windows, brown slatted sunshades
 *   across upper bay heads, and deep flat cream parapets (photos 03, 06, 08).
 */

const TH = {
  cream: surf('render', '#d9cfc3'),
  creamShade: surf('render', '#a89f98'),
  peach: surf('render', '#e0a98a'),
  tile: surf('rooftile', '#b05a55'),
  gutterMaroon: surf('metal', '#6b2f32'),
  stepOrange: surf('paver', '#b4532f'),
  nosingYellow: surf('paint', '#e0b23a'),
  bridgeCream: surf('concrete', '#cfcac6'),
  spaceFrame: surf('metal', '#77777f'),
  bannerTeal: surf('paint', '#1d5f7d'),
  bannerNavy: surf('paint', '#14304a'),
  greenLetter: surf('sign', '#23614c'),
  glassBlue: surf('glass', '#3a434c'),
  sunshadeBrown: surf('louvre', '#694a38'),
  pinkPipe: surf('paint', '#d46b72'),
} as const;

const RES_BLOCKS = ['w142221852', 'w142221865', 'w142221858', 'w142221853', 'w142221863'] as const;

function buildAFrameEntranceAndCommunal(b: Builder, site: Site) {
  const def = site.def('w142221851');
  const ring = clean(def.poly);
  const g = groundRange(site, ring);

  // North entrance edge: [-574.4, 411.0] -> [-557.0, 403.6] (facing NNW toward roundabout)
  const pLeft: P2 = [-557.0, 403.6];
  const pRight: P2 = [-574.4, 411.0];
  const uRaw: P2 = [pRight[0] - pLeft[0], pRight[1] - pLeft[1]];
  const uLen = Math.hypot(uRaw[0], uRaw[1]); // 18.9 m
  const u: P2 = [uRaw[0] / uLen, uRaw[1] / uLen]; // runs RIGHT (WSW)
  const v: P2 = [-u[1], u[0]]; // runs OUTWARD (NNW) toward roundabout

  const origin: P2 = [(pLeft[0] + pRight[0]) / 2, (pLeft[1] + pRight[1]) / 2]; // (-565.7, 407.3)
  const toWorld = (du: number, dv: number): P2 => [
    origin[0] + u[0] * du + v[0] * dv,
    origin[1] + u[1] * du + v[1] * dv,
  ];
  const P3at = (du: number, dv: number, y: number): P3 => {
    const p = toWorld(du, dv);
    return [p[0], y, p[1]];
  };

  const yBase = 17.1;

  // --- 1. Rear communal / dining wing stepping down hillside ---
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
    { y0: yRear0, floors: 4, floorH: 3.4, base: gRear.min - 2.0 },
    {
      wall: TH.cream,
      glass: TH.glassBlue,
      kind: 'punched',
      bay: 3.8,
      open: 0.56,
      sill: 0.9,
      head: 2.5,
      reveal: 0.45,
      ledge: { depth: 0.35, thick: 0.25, at: 0, surface: TH.cream },
      mullion: { width: 0.08, depth: 0.08, surface: PAL.mullionDark },
    },
  );
  polyTiledRoof(b, rearRing, yRear0 + 4 * 3.4, {
    tile: TH.tile,
    fascia: TH.cream,
    soffit: TH.creamShade,
    maxRise: 3.5,
  });

  // --- 2. Second Steep Red-Tile A-Frame Dining Hall Gable LEFT (east) of Main Gable (photo 01!) ---
  const dinC = toWorld(-16.2, -10.5);
  const dinHalfW = 7.2; // ~14.4 m wide gable facing the drive
  const dinHalfD = 12.0; // ~24 m deep
  const dinG = site.ground(dinC[0], dinC[1]);
  const dinRing = frameRect(dinC, u, v, -dinHalfW, dinHalfW, -dinHalfD, dinHalfD);
  seatPlinth(b, dinRing, Math.min(dinG, gRear.min) - 1.8, yBase + 0.1, PAL.plinthConcrete);
  // Lower cream dining base (2 levels, open gallery below)
  b.prism(dinRing, yBase, yBase + 5.2, TH.cream, { top: TH.cream, reach: 'always' });
  // Steep red-pink clay-tile A-frame gable roof facing NNW toward drive (ridge runs along v!)
  pitchedRectRoof(b, dinC, v, dinHalfD, dinHalfW, yBase + 5.0, 6.4, {
    tile: TH.tile,
    gableWall: TH.cream,
    fascia: TH.cream,
    soffit: TH.creamShade,
    hip: false,
    overhang: 0.9,
    fasciaH: 0.72,
  });
  // Dark triangular gable glass tucked inside the front A-frame gable (photo 01)
  const dg0 = P3at(-16.2 - 5.2, dinHalfD - 10.5 + 0.15, yBase + 5.2);
  const dg1 = P3at(-16.2 + 5.2, dinHalfD - 10.5 + 0.15, yBase + 5.2);
  const dgTop = P3at(-16.2, dinHalfD - 10.5 + 0.15, yBase + 10.3);
  b.face([dg1, dg0, dgTop], [v[0], 0, v[1]], TH.glassBlue, 'far');
  // Two small wind turbines on tall poles peeking behind the dining roof (photo 01!)
  for (const [du, dv] of [
    [-12.5, -13.5],
    [-14.5, -16.5],
  ] as const) {
    const wp = toWorld(du, dv);
    b.column(wp[0], wp[1], 0.08, yBase + 5.0, yBase + 12.2, PAL.steelLight, 'mid');
    for (let k = 0; k < 3; k++) {
      const ang = (k * 2 * Math.PI) / 3 + 0.4;
      strut(
        b,
        [wp[0], yBase + 12.2, wp[1]],
        [wp[0] + u[0] * Math.cos(ang) * 1.15, yBase + 12.2 + Math.sin(ang) * 1.15, wp[1] + u[1] * Math.cos(ang) * 1.15],
        0.08,
        0.05,
        PAL.steelBright,
        'near',
      );
    }
  }

  // --- 3. Iconic Sweeping Cream Footbridge & Orange Quarry-Tile Stair Flights (photos 01, 02, 03!) ---
  // Runs from Block D (~du = -32, dv = +1.5) across the front of the dining hall gable to du = -10.5, dv = +3.5
  const brHighY = yBase + 4.2;
  const brMidY = yBase + 3.6;
  const brLandP = toWorld(-20.5, 4.0);
  const brStartP = toWorld(-31.5, -1.5);
  const brFootP = toWorld(-11.8, 2.2);
  // Upper horizontal bridge deck coming from Block D
  const brDeckRing = frameRect(toWorld(-26.0, 1.5), u, v, -6.5, 6.5, -1.35, 1.35);
  b.prism(brDeckRing, brHighY - 0.55, brHighY, TH.bridgeCream, {
    top: TH.stepOrange,
    bottom: TH.bridgeCream,
    reach: 'far',
  });
  b.railing([toWorld(-32.2, 2.75), toWorld(-19.8, 2.75)], brHighY, 1.05, PAL.steelBright);
  b.railing([toWorld(-32.2, 0.25), toWorld(-19.8, 0.25)], brHighY, 1.05, PAL.steelBright);
  // Slender white bridge columns
  for (const [du, dv] of [
    [-29.5, 2.6],
    [-29.5, 0.4],
    [-20.5, 2.6],
    [-20.5, 0.4],
    [-15.5, 2.8],
  ] as const) {
    const cp = toWorld(du, dv);
    const cg = site.ground(cp[0], cp[1]);
    if (brHighY - 0.5 > cg + 0.3) {
      b.column(cp[0], cp[1], 0.16, cg - 0.3, brHighY - 0.45, TH.bridgeCream, 'mid');
    }
  }
  // Descending bright orange quarry-tile stair flight in front of the dining hall gable (photo 01!)
  const yStairLow = Math.min(brMidY - 1.2, site.ground(brFootP[0], brFootP[1]) + 0.12);
  if (brHighY > yStairLow + 0.4) {
    b.stairs(brFootP, brLandP, 2.5, yStairLow, brHighY, TH.stepOrange);
    // Solid cream stair stringer parapets flanking the orange flight
    strut(b, [brFootP[0] + v[0] * 1.3, yStairLow + 0.3, brFootP[1] + v[1] * 1.3], [brLandP[0] + v[0] * 1.3, brHighY + 0.3, brLandP[1] + v[1] * 1.3], 0.22, 0.72, TH.bridgeCream, 'far');
    strut(b, [brFootP[0] + v[0] * 1.3, yStairLow + 1.15, brFootP[1] + v[1] * 1.3], [brLandP[0] + v[0] * 1.3, brHighY + 1.15, brLandP[1] + v[1] * 1.3], 0.06, 0.06, PAL.steelBright, 'mid');
    strut(b, [brFootP[0] - v[0] * 1.3, yStairLow + 0.3, brFootP[1] - v[1] * 1.3], [brLandP[0] - v[0] * 1.3, brHighY + 0.3, brLandP[1] - v[1] * 1.3], 0.22, 0.72, TH.bridgeCream, 'far');
    strut(b, [brFootP[0] - v[0] * 1.3, yStairLow + 1.15, brFootP[1] - v[1] * 1.3], [brLandP[0] - v[0] * 1.3, brHighY + 1.15, brLandP[1] - v[1] * 1.3], 0.06, 0.06, PAL.steelBright, 'mid');
  }
  // Bougainvillea mound under the bridge (photo 01 left foreground)
  b.planting(frameRect(brStartP, u, v, -2.5, 4.5, 1.5, 5.2), { size: 1.4, density: 1.5 });

  // --- 4. Iconic Asymmetric A-Frame Entrance Pavilion (photos 01, 02, 04) ---
  const uL = -9.6;
  const uPeak = -1.2;
  const uWallR = 5.4;
  const uToe = 14.8; // ~16 m right slope reaching ground
  const yEaveL = yBase + 8.6;
  const yPeak = yBase + 13.5;
  const yToe = yBase + 0.05;
  const depthV = -22.5;

  const roofY = (du: number): number =>
    du <= uPeak
      ? lerp(yEaveL, yPeak, (du - (uL - 1.1)) / (uPeak - (uL - 1.1)))
      : lerp(yPeak, yToe, (du - uPeak) / (uToe - uPeak));

  const aBaseRing = localRect(origin, u, uL, uToe, depthV, 0.2);
  seatPlinth(b, aBaseRing, g.min - 1.8, yBase + 0.1, TH.creamShade);

  const mainBlock = localRect(origin, u, uL, uWallR, depthV, 0.0);
  b.prism(mainBlock, yBase, yEaveL, TH.cream, { reach: 'always' });

  // Upper gable triangular fill
  const gLeft = P3at(uL, 0.0, yEaveL);
  const gPeak = P3at(uPeak, 0.0, yPeak);
  const gRight = P3at(uWallR, 0.0, roofY(uWallR));
  const gRightLow = P3at(uWallR, 0.0, yEaveL);
  b.face([gLeft, gRightLow, gRight, gPeak], [v[0], 0, v[1]], TH.cream, 'always');
  const bLeft = P3at(uL, depthV, yEaveL);
  const bPeak = P3at(uPeak, depthV, yPeak);
  const bRight = P3at(uWallR, depthV, roofY(uWallR));
  const bRightLow = P3at(uWallR, depthV, yEaveL);
  b.face([bRightLow, bLeft, bPeak, bRight], [-v[0], 0, -v[1]], TH.cream, 'always');

  // Sweeping Asymmetric A-Frame Roof Slabs (1.0 m deep cream edge, red-pink tile top, maroon thin cap)
  const roofOverFront = 1.4;
  const roofOverBack = -depthV + 0.8;
  slopedSlab(
    b,
    [
      toWorld(uL - 1.2, roofOverFront),
      toWorld(uPeak, roofOverFront),
      toWorld(uPeak, -roofOverBack),
      toWorld(uL - 1.2, -roofOverBack),
    ],
    [yEaveL, yPeak, yPeak, yEaveL],
    1.0,
    TH.tile,
    TH.cream,
    TH.cream,
    'always',
  );
  slopedSlab(
    b,
    [
      toWorld(uPeak, roofOverFront),
      toWorld(uToe, roofOverFront),
      toWorld(uToe, -roofOverBack),
      toWorld(uPeak, -roofOverBack),
    ],
    [yPeak, yToe + 0.85, yToe + 0.85, yPeak],
    1.0,
    TH.tile,
    TH.cream,
    TH.cream,
    'always',
  );
  // Thin maroon/dark cap trim along front gable rake (photo 01)
  strut(b, P3at(uL - 1.2, roofOverFront + 0.04, yEaveL + 0.06), P3at(uPeak, roofOverFront + 0.04, yPeak + 0.06), 0.16, 0.2, TH.gutterMaroon, 'far');
  strut(b, P3at(uPeak, roofOverFront + 0.04, yPeak + 0.06), P3at(uToe, roofOverFront + 0.04, yToe + 0.9), 0.16, 0.2, TH.gutterMaroon, 'far');

  // Two open planted terraces behind the free-leaning right rafter (photo 04) + pink fire pipe & red hose boxes
  const plinthR1 = localRect(origin, u, uWallR - 0.1, uToe - 1.2, -8.5, 0.4);
  b.prism(plinthR1, yBase - 0.5, yBase + 2.2, TH.cream, { reach: 'mid' });
  b.planting(localRect(origin, u, uWallR + 0.2, uToe - 3.2, -0.4, 0.7), { y: yBase + 2.2, size: 0.85, density: 1.7 });
  const plinthR2 = localRect(origin, u, uWallR - 0.1, uWallR + 4.4, -7.5, -0.6);
  b.prism(plinthR2, yBase + 2.2, yBase + 5.1, TH.cream, { reach: 'mid', collide: false });
  b.planting(localRect(origin, u, uWallR + 0.3, uWallR + 3.8, -1.2, -0.3), { y: yBase + 5.1, size: 0.75, density: 1.5 });

  const fA = toWorld(uToe, 0.0);
  const fB = toWorld(uL, 0.0);
  const fromRight = (du: number) => uToe - du;
  // Pink fire pipe & red hose boxes on front wall right of steps (photo 04)
  wallBox(b, fA, fB, fromRight(12.2), fromRight(7.8), yBase + 0.72, yBase + 0.86, 0.4, 0.56, TH.pinkPipe, 'near');
  wallBox(b, fA, fB, fromRight(11.4), fromRight(10.6), yBase + 0.3, yBase + 1.0, 0.4, 0.66, PAL.fireRed, 'near');
  wallBox(b, fA, fB, fromRight(9.8), fromRight(9.0), yBase + 0.3, yBase + 1.0, 0.4, 0.66, PAL.fireRed, 'near');

  // Vertical forest-green "TEMASEK HALL" lettering down left gable wall (photo 01, 12)
  const vertLetters = ['T', 'E', 'M', 'A', 'S', 'E', 'K', '', 'H', 'A', 'L', 'L'];
  vertLetters.forEach((ch, idx) => {
    if (!ch) return;
    wallText(b, fA, fB, ch, {
      fromLeft: 1.2,
      y: yBase + 7.65 - idx * 0.52,
      height: 0.42,
      out: 0.08,
      surface: TH.greenLetter,
      reach: 'mid',
    });
  });

  // 3 stacked dark grey-blue windows left of canopy (2.2 x 2.4 m; top window cut by roof slope, photo 01)
  wallBox(b, fA, fB, fromRight(-3.6), fromRight(-6.0), yBase + 1.1, yBase + 3.5, -0.04, 0.08, TH.glassBlue, 'mid');
  wallBox(b, fA, fB, fromRight(-3.6), fromRight(-6.0), yBase + 4.4, yBase + 6.8, -0.04, 0.08, TH.glassBlue, 'mid');
  const tw0 = P3at(-6.0, 0.08, yBase + 7.6);
  const tw1 = P3at(-3.6, 0.08, yBase + 7.6);
  const tw2 = P3at(-3.6, 0.08, roofY(-3.6) - 1.05);
  const tw3 = P3at(-6.0, 0.08, roofY(-6.0) - 1.05);
  b.face([tw1, tw0, tw3, tw2], [v[0], 0, v[1]], TH.glassBlue, 'mid');

  // Open triangular Level 3 terrace under gable peak with plants & low rail (photo 01)
  wallBox(b, fA, fB, fromRight(3.2), fromRight(-2.4), yBase + 7.8, yBase + 10.6, -0.04, 0.08, TH.glassBlue, 'mid');
  wallBox(b, fA, fB, fromRight(3.3), fromRight(-2.5), yBase + 7.65, yBase + 7.9, 0.0, 0.55, TH.cream, 'mid');
  b.railing([toWorld(-2.4, 0.45), toWorld(3.2, 0.45)], yBase + 7.9, 0.95, PAL.mullionDark);
  b.planting(localRect(origin, u, -2.2, 3.0, -0.1, 0.45), { y: yBase + 7.9, size: 0.7, density: 1.6 });

  // Level 2 wide dark-glazed ribbon window above canopy
  wallBox(b, fA, fB, fromRight(3.4), fromRight(-2.4), yBase + 5.1, yBase + 7.2, -0.04, 0.08, TH.glassBlue, 'mid');

  // --- 5. Full-Width Bright Orange Quarry-Tile Steps with Yellow Nosings + Space-Frame Canopy (photos 01, 02!) ---
  const yLobby = yBase + 1.8;
  // Recessed entrance lobby doors at top of steps
  wallBox(b, fA, fB, fromRight(3.6), fromRight(-2.6), yLobby, yBase + 4.3, -0.04, 0.08, TH.glassBlue, 'mid');
  // 12 full-width bright orange quarry-tile steps rising from driveway (dv = 4.2) up to lobby (dv = 0.2)
  b.stairs(toWorld(0.6, 4.3), toWorld(0.6, 0.2), 7.6, yBase + 0.04, yLobby, TH.stepOrange);
  // Crisp yellow nosing strips across the front edge of the orange steps (photo 02!)
  for (let s = 1; s <= 10; s += 2) {
    const t = s / 12;
    const ys = lerp(yBase + 0.04, yLobby, t);
    const dvs = lerp(4.3, 0.2, t);
    strut(b, P3at(-3.1, dvs, ys + 0.02), P3at(4.3, dvs, ys + 0.02), 0.06, 0.04, TH.nosingYellow, 'near');
  }

  // Cantilevered 11 m wide flat entrance canopy projecting ~7.6 m over steps & drive (1.3 m deep fascia, photo 01, 02)
  const canU0 = -4.2;
  const canU1 = 6.8;
  const canV1 = 7.4;
  const yCanClear = yBase + 4.15;
  const yCanTop = yCanClear + 1.3;
  // Perimeter white fascia box (hollow underside revealing exposed steel space frame!)
  const canOut = localRect(origin, u, canU0, canU1, -0.2, canV1);
  const canIn = localRect(origin, u, canU0 + 0.55, canU1 - 0.55, 0.35, canV1 - 0.55);
  b.prism(canOut, yCanClear, yCanTop, TH.cream, {
    holes: [canIn],
    top: PAL.flatDeck,
    bottom: TH.cream,
    collide: false,
    reach: 'always',
  });
  // Dark roof sheet sitting at the top of the canopy recess above the silver steel space frame
  b.prism(canIn, yCanTop - 0.22, yCanTop - 0.05, TH.glassBlue, {
    top: PAL.flatDeck,
    bottom: TH.glassBlue,
    collide: false,
    occlude: false,
    reach: 'far',
  });
  // Exposed silver-grey 3D steel space-frame grid under the canopy (photo 02!)
  const sfStep = 1.85;
  const ySfBot = yCanClear + 0.22;
  const ySfTop = yCanTop - 0.28;
  for (let du = canU0 + 1.0; du <= canU1 - 0.8; du += sfStep) {
    strut(b, P3at(du, 0.4, ySfBot), P3at(du, canV1 - 0.6, ySfBot), 0.07, 0.07, TH.spaceFrame, 'mid');
  }
  for (let dv = 0.8; dv <= canV1 - 0.8; dv += sfStep) {
    strut(b, P3at(canU0 + 0.6, dv, ySfBot), P3at(canU1 - 0.6, dv, ySfBot), 0.07, 0.07, TH.spaceFrame, 'mid');
    for (let du = canU0 + 1.0; du <= canU1 - 1.0 - sfStep; du += sfStep) {
      strut(b, P3at(du, dv, ySfBot), P3at(du + sfStep * 0.5, dv + sfStep * 0.5, ySfTop), 0.05, 0.05, TH.spaceFrame, 'near');
    }
  }

  // Two fat tapered cream concrete columns wrapped in teal/navy cloth banners (photo 02!)
  for (const [su, bannerCol] of [
    [-3.3, TH.bannerTeal],
    [5.8, TH.bannerNavy],
  ] as const) {
    const cp = toWorld(su, 5.2);
    const cg = site.ground(cp[0], cp[1]);
    // Fat cream column (0.72 x 0.72 m)
    b.box([cp[0], cg - 0.2, cp[1]], [0.74, yCanClear - cg + 0.25, 0.74], TH.bridgeCream, {
      yaw: Math.atan2(u[1], u[0]),
      reach: 'far',
      collide: true,
    });
    // Cloth banner panel draped cleanly on the outward face (offset proud, no z-fighting)
    const bP = toWorld(su, 5.62);
    b.box([bP[0], cg + 0.35, bP[1]], [0.76, Math.max(1.5, yCanClear - cg - 0.75), 0.08], bannerCol, {
      yaw: Math.atan2(u[1], u[0]),
      reach: 'mid',
      collide: false,
    });
  }

  // Bold dark-grey raised "TEMASEK HALL" capitals (~0.72 m tall, wide spacing, photo 01)
  const [canFA, canFB] = outwardEdge(toWorld(canU0, canV1), toWorld(canU1, canV1), v[0], v[1]);
  wallText(b, canFA, canFB, 'TEMASEK HALL', {
    fromLeft: 1.0,
    y: yCanClear + 0.3,
    height: 0.7,
    out: 0.1,
    surface: PAL.signCharcoal,
    spacing: 1.12,
    reach: 'far',
  });

  // --- 6. Roundabout Island, Twisted Brushed-Steel Ribbon Sculpture & 3 Flagpoles (photo 01) ---
  const rbC: P2 = toWorld(0.6, 12.2);
  const rbG = site.ground(rbC[0], rbC[1]);
  b.prism(circleRing(rbC[0], rbC[1], 5.4, 20), rbG - 0.5, rbG + 0.2, PAL.curbWhite, {
    top: PAL.greyPaver,
    reach: 'mid',
    collide: false,
    occlude: false,
  });
  b.planting(circleRing(rbC[0], rbC[1], 4.9, 16), { y: rbG + 0.2, size: 1.25, density: 1.5 });
  b.tree({ x: rbC[0] + u[0] * 1.5, z: rbC[1] + u[1] * 1.5, y: rbG + 0.2, radius: 1.5, species: 'shrub' });
  const plq = toWorld(-1.8, 16.4);
  b.box([plq[0], rbG, plq[1]], [0.75, 0.95, 0.45], PAL.plinthConcrete, { yaw: Math.atan2(u[1], u[0]), reach: 'near' });

  // Single wide twisted brushed-steel ribbon (~4.2 m high) on round concrete drum (photo 01)
  const scP: P2 = [rbC[0] - u[0] * 0.5, rbC[1] - u[1] * 0.5];
  b.column(scP[0], scP[1], 0.55, rbG, rbG + 1.05, PAL.plinthConcrete, 'mid');
  const sPt = (du: number, dv: number, h: number): P3 => [
    scP[0] + u[0] * du + v[0] * dv,
    rbG + 1.05 + h,
    scP[1] + u[1] * du + v[1] * dv,
  ];
  const rib: P3[] = [
    sPt(0.0, 0.0, 0.0),
    sPt(0.65, 0.2, 0.9),
    sPt(-0.7, -0.15, 1.9),
    sPt(0.55, 0.25, 2.95),
    sPt(-0.2, 0.0, 4.1),
  ];
  for (let i = 0; i < rib.length - 1; i++) strut(b, rib[i], rib[i + 1], 0.52, 0.1, PAL.steelBright, 'mid');

  // 3 tall silver flagpoles in front of the canopy (Singapore, NUS, Hall)
  for (const [su, fl] of [
    [-0.9, PAL.flagRed],
    [0.7, PAL.flagGold],
    [2.3, PAL.flagWhite],
  ] as const) {
    const fp = toWorld(su, 9.6);
    flagpole(b, fp[0], fp[1], site.ground(fp[0], fp[1]), 9.5, fl, u);
  }
}

function buildResidentialBlock(b: Builder, site: Site, id: string) {
  const def = site.def(id);
  const ring = clean(def.poly);
  const g = groundRange(site, ring);
  const floors = 4;
  const floorH = 3.15;
  const y0 = Math.max(g.min + 0.12, g.max - 3.6);
  const top = y0 + floors * floorH;

  seatPlinth(b, ring, g.min - 1.8, y0 + 0.1, PAL.plinthConcrete);

  // Open cream concrete grid (3.8 m bays, 1.0 m deep fins & slabs) over PEACH recessed wall (#E0A98A)
  // with narrow vertical dark windows and brown slatted sunshades at the bay head (photos 03, 08!)
  const gridRecipe: FacadeRecipe = {
    wall: TH.peach,
    spandrel: TH.peach,
    glass: TH.glassBlue,
    kind: 'punched',
    bay: 3.8,
    open: 0.34,
    sill: 0.85,
    head: 2.45,
    reveal: 0.2,
    ledge: { depth: 0.95, thick: 0.32, at: 0, surface: TH.cream },
    fins: { every: 1, depth: 0.98, width: 0.35, surface: TH.cream },
    hood: { depth: 0.85, thick: 0.1, surface: TH.sunshadeBrown },
  };
  // Blank cream end walls (photo 08 right)
  const endRecipe: FacadeRecipe = {
    wall: TH.cream,
    glass: TH.glassBlue,
    kind: 'blank',
    bay: 5.0,
    sill: 1.0,
    head: 2.2,
    reveal: 0.1,
  };

  b.storeys(ring, { y0, floors, floorH, parapet: 1.1, base: g.min - 1.8 }, (_a, _c, len) =>
    len < 11.0 ? endRecipe : gridRecipe,
  );

  // CRITICAL FIX: Residential blocks A-E have FLAT roofs with a deep cream parapet (NOT pitched tile! Photos 03, 06, 08)
  b.roof(ring, top, 1.1, PAL.flatDeck, TH.cream);

  // Small projecting cream service box at top storey of blank end walls (photo 08)
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const c = ring[(i + 1) % ring.length];
    const L = dist2(a, c);
    if (L >= 6.5 && L < 11.0) {
      wallBox(b, a, c, L * 0.25, L * 0.72, top - floorH + 0.3, top + 0.8, 0.0, 1.1, TH.cream, 'mid', false);
      break;
    }
  }
}

export default defineBuilding({
  id: 'halls-west-temasek',
  replaces: ['w142221851', ...RES_BLOCKS],
  sources: [
    '.audit/realism/refs/temasek-hall/01..11.jpg (2023 KartaView): asymmetric A-frame cream gable, second steep red-tile dining hall A-frame gable with dark triangular glass and wind turbines, sweeping cream footbridge with orange quarry-tile stair flights, 12 full-width orange quarry-tile entry steps with yellow nosings, silver space-frame canopy underside, fat tapered cream columns with teal/navy banners, twisted steel ribbon sculpture, flat-roofed cream concrete grid residential blocks with peach recessed walls and brown slatted sunshades',
    '.audit/realism/refs/temasek-hall/12.jpg (private working ref): vertical green TEMASEK HALL lettering and wind turbine detail',
    '.audit/realism/refs/temasek-hall/13.jpg (Wikimedia Commons): entrance A-frame front view',
    'OSM footprints w142221851, w142221852, w142221865, w142221858, w142221853, w142221863',
  ],
  guesses: [
    'Inner courts between Blocks A, B, and C, south face of Block E, and long side of the dining hall repeat the photographed cream concrete grid and tiled communal roof vocabulary',
    'Exact angle and pier placement of the dining-hall stair footbridge interpolated between Block D and the main entrance forecourt from photos 01-03',
    'Temporary event banner on Block D in 2023 photo 03.jpg omitted',
  ],
  clearTrees: [
    // Keep Temasek roundabout, dining gable, and footbridge clear of stray world trees
    [
      [-584, 384],
      [-532, 384],
      [-532, 420],
      [-584, 420],
    ],
  ],
  build(b, site) {
    buildAFrameEntranceAndCommunal(b, site);
    for (const id of RES_BLOCKS) buildResidentialBlock(b, site, id);

    // Tall conifers lining the west embankment (photo 01/13) and hedge along Kent Ridge Drive (photos 10, 11)
    for (const [x, z, r] of [
      [-586, 405, 3.6],
      [-592, 412, 4.2],
      [-596, 421, 4.4],
    ] as const) {
      b.tree({ x, z, radius: r, species: 'ornamental', y: site.ground(x, z) });
    }
  },
});
