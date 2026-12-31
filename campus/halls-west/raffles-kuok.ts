import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  obb,
  offset,
  surf,
  type Builder,
  type FacadeRecipe,
  type P2,
  type P3,
  type Ring,
  type Site,
} from '../../bake/builder.ts';
import {
  PAL,
  flagpole,
  frameRect,
  globeLamp,
  groundRange,
  nusMonolithSign,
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
 * Raffles Hall (Block 1 Communal/Dining Hall + Blocks 2-6) and Kuok Foundation House (Blocks 7 & 8).
 * Rebuilt from 2023 KartaView, 2025 video & Wikimedia photos
 * (.audit/realism/refs/raffles-hall/01..13.jpg & .audit/realism/refs/kuok-house/01..10.jpg):
 *
 * - Raffles Hall Entrance Porch (w241265458, photo 07): compact 9.4 x 7.2 m flat white weather-streaked
 *   concrete slab (#D5D6CE, 1.1 m fascia, 3.3 m clear) on 2 pairs of slender round white columns (0.25 m dia)
 *   resting on low red-brick plinths, dark-grey raised "RAFFLES   HALL" letters (#54585C) with wide word gap
 *   and 3 small floodlights above, sloped white linkway ceiling dropping to the lobby behind, framed tightly
 *   by dense 8-10 m Syzygium trees.
 * - Raffles Hall Dining Hall (w241265458, photo 11): 4-bay red-brown tiled gable roof (#A2553F) right to the
 *   front edge, dark green-grey gable frames (#2F5A50) with pale recessed panels inside each triangle,
 *   cantilevered Level 2 cream mosaic parapet (1.1 m), recessed white-framed glazing, natural-timber service
 *   end with 5 rooftop AC condensers, plus black phoenix-mural wall panel & arched linkway at the kitchen end (photo 01).
 * - Raffles Hall Blocks 2-6 (photos 08-10, 12): 3-storey warmer brown-red face-brick blocks (#A85C50) with
 *   real pitched gable roofs (wide 1.0 m eaves on dark rafters), cream open-air corridor parapets (#D9CDB2)
 *   backed by paired brown timber room doors, continuous horizontal ribbon louvre windows on window sides,
 *   gable-end slit windows & vertical white stair strip, and crimson painted lower band on end walls.
 * - Kuok Foundation House (w241265457, kuok photos 01-09): 3 linked 8-storey towers (3.05 m storey) with
 *   LOWER THREE STOREYS DUSTY ROSE (#B05C60), proud rose string course (#A3565A) at L3/L4, UPPER FIVE STOREYS
 *   CRISP WHITE (#EDE6EC), white sloping awning hoods (#F2EFEA) and white louvred shutters on every window,
 *   low thin dark-red tile hipped roofs (#8E4238) with wide 0.9 m dark-timber eaves, one central lift tower
 *   rising 3 m above, dark-grey "KUOK FOUNDATION HOUSE" wall lettering at L5 sill, east curved rose entrance
 *   canopy with white-banded columns, glass-block sidelights, stainless ramp, NUS monolith sign & round stone seats.
 */

const RH = {
  porchWhite: surf('render', '#d5d6ce'),
  porchLetters: surf('sign', '#54585c'),
  porchTile: surf('paver', '#6e3b35'),
  brick: surf('brick', '#a85c50'),
  crimsonBase: surf('paint', '#a83e4c'),
  creamParapet: surf('render', '#d9cdb2'),
  roofTile: surf('rooftile', '#a2553f'),
  gableGreen: surf('metal', '#2f5a50'),
  gablePanel: surf('render', '#d8d5c8'),
  doorTimber: surf('timber', '#5a3a2a'),
  muralBlack: surf('paint', '#232629'),
  phoenixOrange: surf('paint', '#d86e4c'),
  phoenixTeal: surf('paint', '#2f827c'),
  linkwayGrey: surf('metal', '#b9b7bc'),
  // Kuok Foundation House 2023 daylight hexes
  kuokRose: surf('render', '#b05c60'),
  kuokString: surf('render', '#a3565a'),
  kuokWhite: surf('render', '#ede6ec'),
  kuokHood: surf('metal', '#f2efea'),
  kuokEave: surf('timber', '#3a2a2a'),
  kuokTile: surf('rooftile', '#8e4238'),
} as const;

const BLOCK_IDS = ['w241265455', 'w241265453', 'w241265454', 'w1309257814', 'w241265456'] as const;

function buildCommunalAndDiningHall(b: Builder, site: Site) {
  const def = site.def('w241265458');
  const ring = clean(def.poly);
  const g = groundRange(site, ring);

  // u runs SSE along Block 1's long axis, v runs ENE toward Kent Ridge Crescent driveway
  const uRaw: P2 = [-250.8 - -260.4, -342.9 - -364.2];
  const uLen = Math.hypot(uRaw[0], uRaw[1]);
  const u: P2 = [uRaw[0] / uLen, uRaw[1] / uLen];
  const v: P2 = [u[1], -u[0]];
  const toWorld = (origin: P2, du: number, dv: number): P2 => [
    origin[0] + u[0] * du + v[0] * dv,
    origin[1] + u[1] * du + v[1] * dv,
  ];

  // --- 1. SE Dining Hall wing (4-bay terracotta gable roof + cantilevered Level 2 dining balcony, photo 11) ---
  const diningC: P2 = [-269.5, -349.8];
  const halfU = 14.5;
  const halfV = 13.0;
  const yLower = 15.2;
  const yDining = 18.6;
  const yEave = 22.1;

  const lowerRing = frameRect(diningC, u, v, -halfU, halfU, -halfV + 1.2, halfV - 0.4);
  seatPlinth(b, lowerRing, g.min - 2.0, yLower + 0.1, PAL.plinthConcrete);
  b.storeys(
    lowerRing,
    { y0: yLower, floors: 1, floorH: yDining - yLower },
    {
      wall: RH.brick,
      glass: PAL.glassDark,
      kind: 'ribbon',
      bay: 2.2,
      sill: 0.25,
      head: 2.75,
      reveal: 0.2,
      mullion: { width: 0.08, depth: 0.1, surface: PAL.mullionWhite },
    },
  );

  // Cantilevered Level 2 dining hall floor slab + cream mosaic parapet (1.1 m tall)
  const balcRing = frameRect(diningC, u, v, -halfU - 0.4, halfU + 0.4, -halfV - 1.4, halfV + 0.3);
  b.prism(balcRing, yDining - 0.35, yDining + 0.05, RH.creamParapet, {
    top: PAL.greyPaver,
    bottom: PAL.soffitLight,
    reach: 'always',
  });
  const balcIn = frameRect(diningC, u, v, -halfU + 0.1, halfU - 0.1, -halfV - 0.9, halfV - 0.2);
  b.prism(balcRing, yDining, yDining + 1.1, RH.creamParapet, {
    holes: [balcIn],
    reach: 'always',
    collide: true,
    occlude: false,
  });
  b.railing(offset(balcRing, -0.1), yDining + 1.1, 0.26, PAL.steelLight, null, true);

  // Level 2 recessed full-height white-framed glazed dining hall core (set 2 m back behind parapet)
  const coreRing = frameRect(diningC, u, v, -halfU + 0.4, halfU - 4.9, -halfV + 0.6, halfV - 0.5);
  b.prism(coreRing, yDining, yEave, PAL.glassWarm, { sides: false, top: PAL.soffitLight, collide: false });
  b.glazing(coreRing, {
    y0: yDining,
    y1: yEave,
    bay: 2.1,
    glass: PAL.glassWarm,
    mullion: { width: 0.08, depth: 0.1, surface: PAL.mullionWhite },
    transoms: [yDining + 2.35],
    closed: true,
  });

  // SE natural-timber clad service corner (~5 m wide) + flat roof slab + 5 rooftop AC condensers (photo 11 right)
  const rightWing = frameRect(diningC, u, v, halfU - 4.9, halfU + 0.3, -halfV + 0.2, halfV - 0.2);
  b.prism(rightWing, yDining, yEave + 0.1, PAL.timberWarm, { reach: 'always' });
  const [rwA, rwB] = outwardEdge(
    toWorld(diningC, halfU - 4.9, -halfV + 0.2),
    toWorld(diningC, halfU + 0.3, -halfV + 0.2),
    -v[0],
    -v[1],
  );
  for (let i = 0; i < 8; i++) {
    const u0 = 0.25 + i * 0.6;
    wallBox(b, rwA, rwB, u0, u0 + 0.08, yDining + 0.1, yEave, 0.02, 0.12, PAL.timberDark, 'near', false);
  }
  const rightSlab = frameRect(diningC, u, v, halfU - 5.2, halfU + 0.9, -halfV - 1.4, halfV + 0.6);
  b.prism(rightSlab, yEave - 0.1, yEave + 0.65, RH.porchWhite, {
    top: PAL.flatDeck,
    bottom: PAL.soffitLight,
    collide: false,
    reach: 'always',
  });
  for (let i = 0; i < 5; i++) {
    const acP = toWorld(diningC, halfU - 4.5 + i * 1.15, -halfV - 0.3);
    b.box([acP[0], yEave + 0.65, acP[1]], [0.85, 1.15, 0.55], RH.creamParapet, {
      yaw: Math.atan2(u[1], u[0]),
      reach: 'mid',
    });
  }

  // Black kitchen-end wall with orange-pink phoenix mural ring & arched linkway roof (photo 01!)
  const [muA, muB] = outwardEdge(
    toWorld(diningC, halfU + 0.3, -halfV + 0.2),
    toWorld(diningC, halfU + 0.3, halfV - 0.2),
    u[0],
    u[1],
  );
  wallBox(b, muA, muB, 4.0, 12.5, yLower + 0.3, yLower + 4.4, 0.0, 0.14, RH.muralBlack, 'mid', false);
  wallBox(b, muA, muB, 6.2, 9.8, yLower + 1.2, yLower + 3.6, 0.12, 0.2, RH.phoenixOrange, 'near', false);
  wallBox(b, muA, muB, 7.0, 9.0, yLower + 1.8, yLower + 3.0, 0.16, 0.24, RH.phoenixTeal, 'near', false);

  // --- 4-Bay Terracotta Gable Roof with Dark Green Frames & Pale Recessed Panels (photo 11!) ---
  const bayCount = 4;
  const uStart = -halfU - 0.5;
  const uEnd = halfU - 4.9;
  const bayW = (uEnd - uStart) / bayCount;
  const ridgeRise = 3.6;
  const roofHalfV = halfV + 1.6;

  b.prism(frameRect(diningC, u, v, uStart, uEnd, -roofHalfV + 0.3, roofHalfV - 0.3), yEave - 0.18, yEave, PAL.soffitLight, {
    bottom: PAL.soffitLight,
    collide: false,
    occlude: false,
  });

  const P3at = (du: number, dv: number, y: number): P3 => {
    const p = toWorld(diningC, du, dv);
    return [p[0], y, p[1]];
  };

  for (let k = 0; k < bayCount; k++) {
    const u0 = uStart + k * bayW;
    const u1 = u0 + bayW;
    const uMid = (u0 + u1) / 2;
    const halfBay = bayW / 2;
    const slLen = Math.hypot(halfBay, ridgeRise);
    const nUp = halfBay / slLen;
    const nSide = ridgeRise / slLen;

    // Red-brown terracotta roof tile planes right to the front edge (photo 11)
    b.face(
      [P3at(u0, -roofHalfV, yEave), P3at(u0, roofHalfV, yEave), P3at(uMid, roofHalfV, yEave + ridgeRise), P3at(uMid, -roofHalfV, yEave + ridgeRise)],
      [-u[0] * nSide, nUp, -u[1] * nSide],
      RH.roofTile,
      'always',
    );
    b.face(
      [P3at(u1, roofHalfV, yEave), P3at(u1, -roofHalfV, yEave), P3at(uMid, -roofHalfV, yEave + ridgeRise), P3at(uMid, roofHalfV, yEave + ridgeRise)],
      [u[0] * nSide, nUp, u[1] * nSide],
      RH.roofTile,
      'always',
    );

    // Pale recessed triangular gable panels inside dark-green steel frames (set back 1.4 m from eave, photo 11!)
    for (const s of [-1, 1]) {
      const dvFace = s * (roofHalfV - 1.4);
      const dvEdge = s * roofHalfV;
      const gA = P3at(u0 + 0.15, dvFace, yEave + 0.08);
      const gB = P3at(u1 - 0.15, dvFace, yEave + 0.08);
      const gTop = P3at(uMid, dvFace, yEave + ridgeRise - 0.14);
      const nG: P3 = [s * v[0], 0, s * v[1]];
      // Pale translucent/cream infill panel (NOT dark all-glass, photo 11!)
      b.face(s > 0 ? [gA, gB, gTop] : [gB, gA, gTop], nG, RH.gablePanel, 'always');

      // Dark green-grey steel gable bargeboards & horizontal transom bars
      const eA = P3at(u0, dvEdge, yEave);
      const eB = P3at(u1, dvEdge, yEave);
      const eTop = P3at(uMid, dvEdge, yEave + ridgeRise);
      strut(b, eA, eTop, 0.18, 0.24, RH.gableGreen, 'far');
      strut(b, eB, eTop, 0.18, 0.24, RH.gableGreen, 'far');
      strut(b, P3at(u0, dvFace, yEave + 0.06), P3at(u1, dvFace, yEave + 0.06), 0.16, 0.16, RH.gableGreen, 'mid');
      const tH = 0.44;
      strut(
        b,
        P3at(lerp(u0, uMid, tH), dvFace + s * 0.08, yEave + ridgeRise * tH),
        P3at(lerp(u1, uMid, tH), dvFace + s * 0.08, yEave + ridgeRise * tH),
        0.14,
        0.14,
        RH.gableGreen,
        'mid',
      );
    }
  }

  // Red-brick paved dining forecourt yard & green ramp railing (photo 11)
  const fcPts: [P2, P2, P2, P2] = [
    toWorld(diningC, -halfU - 3, -halfV - 11.5),
    toWorld(diningC, halfU + 4, -halfV - 11.5),
    toWorld(diningC, halfU + 4, -halfV - 1.2),
    toWorld(diningC, -halfU - 3, -halfV - 1.2),
  ];
  const fcYs: [number, number, number, number] = [
    site.ground(fcPts[0][0], fcPts[0][1]) + 0.07,
    site.ground(fcPts[1][0], fcPts[1][1]) + 0.07,
    site.ground(fcPts[2][0], fcPts[2][1]) + 0.07,
    site.ground(fcPts[3][0], fcPts[3][1]) + 0.07,
  ];
  slopedSlab(b, fcPts, fcYs, 0.45, PAL.redPaver, PAL.plinthConcrete, PAL.redPaver, 'mid');
  const rampA = toWorld(diningC, -halfU + 1.5, -halfV - 3.6);
  const rampB = toWorld(diningC, -halfU + 10.5, -halfV - 3.6);
  const gRamp = Math.max(site.ground(rampA[0], rampA[1]), site.ground(rampB[0], rampB[1])) + 0.25;
  b.railing([rampA, rampB], gRamp, 1.05, PAL.tealRail);
  const hyd = toWorld(diningC, -halfU - 1.2, -halfV - 7.5);
  const hg = site.ground(hyd[0], hyd[1]);
  b.column(hyd[0], hyd[1], 0.14, hg, hg + 0.85, PAL.fireRed, 'near');

  // --- 2. NW Communal / Admin Wing of Block 1 ---
  const nwRing = clean([
    [-283.6, -400.7],
    [-281.0, -395.0],
    [-286.1, -392.6],
    [-279.2, -379.1],
    [-274.3, -368.0],
    [-282.5, -362.5],
    [-289.1, -360.8],
    [-303.5, -353.7],
    [-308.6, -364.9],
    [-298.9, -369.5],
    [-305.7, -384.1],
    [-294.2, -389.2],
    [-297.0, -394.8],
  ]);
  const gNw = groundRange(site, nwRing);
  const yNw0 = gNw.min + 0.1;
  seatPlinth(b, nwRing, gNw.min - 1.8, yNw0 + 0.1, PAL.plinthConcrete);
  b.storeys(
    nwRing,
    { y0: yNw0, floors: 2, floorH: 3.4 },
    {
      wall: RH.brick,
      glass: PAL.glassDark,
      kind: 'ribbon',
      bay: 2.3,
      sill: 0.95,
      head: 2.5,
      reveal: 0.24,
      ledge: { depth: 0.35, thick: 0.24, at: 0, surface: RH.creamParapet },
      mullion: { width: 0.07, depth: 0.08, surface: PAL.mullionWhite },
    },
  );
  polyTiledRoof(b, nwRing, yNw0 + 6.8, {
    tile: RH.roofTile,
    fascia: RH.porchWhite,
    soffit: PAL.soffitLight,
    overhang: 0.85,
    pitch: 0.36,
    maxRise: 3.0,
  });

  // --- 3. Compact White Entrance Porte-Cochère ("RAFFLES   HALL", photo 07!) ---
  // Refined to exact real proportions: ~9.4 m wide x 7.2 m deep, 1.1 m fascia, 3.3 m clear,
  // 2 pairs of slender round white columns (0.25 m dia) on low red-brick plinths, flat soffit!
  const pcA: P2 = [-269.0, -383.4];
  const pcB: P2 = [-264.3, -373.2];
  const pcMid: P2 = [(pcA[0] + pcB[0]) / 2, (pcA[1] + pcB[1]) / 2];
  const pcHalfW = 4.75; // 9.5 m wide
  const pcDepth = 7.2; // 7.2 m deep
  const pcG = site.ground(pcMid[0], pcMid[1]);
  const yFloor = pcG + 0.14;
  const yClear = yFloor + 3.3;
  const yFasciaTop = yClear + 1.12;

  // Raised dark red-brown wet-look quarry-tile floor deck (#6E3B35) extended slightly so all 4 column plinths sit squarely on top
  const deckRing = frameRect(pcMid, u, v, -pcHalfW - 0.45, pcHalfW + 0.45, -pcDepth - 0.3, 0.75);
  b.prism(deckRing, pcG - 1.8, yFloor, RH.brick, { top: RH.porchTile, reach: 'always' });

  // Compact flat weather-streaked white concrete canopy roof with 1.12 m fascia (photo 07)
  const canopyRing = frameRect(pcMid, u, v, -pcHalfW - 0.35, pcHalfW + 0.35, -pcDepth - 0.2, 0.65);
  b.prism(canopyRing, yClear, yFasciaTop, RH.porchWhite, {
    top: PAL.flatDeck,
    bottom: RH.porchWhite,
    collide: false,
    reach: 'always',
  });

  // 2 pairs of slender round white columns (0.25 m dia -> r = 0.125 m) on low red-brick plinths (photo 07!)
  for (const su of [-pcHalfW + 0.45, pcHalfW - 0.45]) {
    for (const dv of [-0.15, -pcDepth + 0.55]) {
      const cp = toWorld(pcMid, su, dv);
      b.box([cp[0], yFloor, cp[1]], [0.42, 0.3, 0.42], RH.porchTile, {
        yaw: Math.atan2(u[1], u[0]),
        reach: 'near',
      });
      b.column(cp[0], cp[1], 0.125, yFloor + 0.28, yClear, RH.porchWhite, 'mid');
    }
  }

  // Dark grey raised "RAFFLES" + wide 1.2 m gap + "HALL" starting slightly right of centre + 3 floodlights (photo 07!)
  const [fA, fB] = outwardEdge(
    toWorld(pcMid, -pcHalfW - 0.35, 0.65),
    toWorld(pcMid, pcHalfW + 0.35, 0.65),
    v[0],
    v[1],
  );
  wallText(b, fA, fB, 'RAFFLES', {
    fromLeft: 3.1,
    y: yClear + 0.28,
    height: 0.54,
    out: 0.1,
    surface: RH.porchLetters,
    spacing: 1.04,
    reach: 'far',
  });
  wallText(b, fA, fB, 'HALL', {
    fromLeft: 7.45,
    y: yClear + 0.28,
    height: 0.54,
    out: 0.1,
    surface: RH.porchLetters,
    spacing: 1.04,
    reach: 'far',
  });
  for (const su of [-0.8, 1.4, 3.6]) {
    const fp = toWorld(pcMid, su, 0.35);
    b.box([fp[0], yFasciaTop, fp[1]], [0.22, 0.28, 0.26], PAL.steelGrey, {
      yaw: Math.atan2(u[1], u[0]),
      reach: 'near',
    });
  }

  // Sloping white ceiling & steps dropping from the porch to the lobby behind (photo 07)
  const stepLow = toWorld(pcMid, 0, -pcDepth - 5.8);
  const stepHigh = toWorld(pcMid, 0, -pcDepth);
  const yLinkLow = site.ground(stepLow[0], stepLow[1]) + 0.15;
  if (yFloor > yLinkLow + 0.2) {
    b.stairs(stepLow, stepHigh, 5.0, yLinkLow, yFloor, RH.porchTile);
  }
  slopedSlab(
    b,
    [
      toWorld(pcMid, -2.7, -pcDepth),
      toWorld(pcMid, 2.7, -pcDepth),
      toWorld(pcMid, 2.7, -pcDepth - 6.2),
      toWorld(pcMid, -2.7, -pcDepth - 6.2),
    ],
    [yClear + 0.15, yClear + 0.15, yLinkLow + 2.9, yLinkLow + 2.9],
    0.26,
    PAL.flatDeck,
    RH.porchWhite,
    RH.porchWhite,
    'mid',
  );

  // 3 white flagpoles in the hedge near the drive mouth (photo 04)
  for (const [idx, fl] of [PAL.flagRed, PAL.nusOrange, PAL.flagWhite].entries()) {
    const fp = toWorld(pcMid, 12.0 + idx * 1.4, 8.5);
    flagpole(b, fp[0], fp[1], site.ground(fp[0], fp[1]), 8.5, fl, u);
  }
}

function buildResidentialBlock(b: Builder, site: Site, id: string, idx: number) {
  const def = site.def(id);
  const ring = clean(def.poly);
  const g = groundRange(site, ring);
  const floors = 3;
  const floorH = 3.05;
  const y0 = Math.max(g.min + 0.12, g.max - 2.4);
  const top = y0 + floors * floorH;

  seatPlinth(b, ring, g.min - 1.8, y0 + 0.1, RH.brick);

  // Window sides: continuous horizontal ribbon louvre windows between warmer brown-red brick bands (photo 09, 12)
  const windowFacade: FacadeRecipe = {
    wall: RH.brick,
    glass: PAL.glassDark,
    kind: 'ribbon',
    bay: 2.8,
    sill: 1.0,
    head: 2.35,
    reveal: 0.2,
    ledge: { depth: 0.2, thick: 0.2, at: 0, surface: RH.creamParapet },
    mullion: { width: 0.06, depth: 0.07, surface: PAL.mullionWhite },
  };
  // Gallery side: cream solid parapets (1.0 m high) backed by paired brown timber doors between brick piers (photo 10)
  const corridorFacade: FacadeRecipe = {
    wall: RH.brick,
    glass: RH.doorTimber,
    kind: 'punched',
    bay: 3.3,
    open: 0.46,
    sill: 0.08,
    head: 2.25,
    reveal: 0.65,
    ledge: { depth: 1.25, thick: 1.0, at: 0, surface: RH.creamParapet },
    mullion: { width: 0.08, depth: 0.05, surface: PAL.mullionWhite },
  };
  // Brick gable ends: two horizontal dark window slots per floor + vertical white stair strip (photo 10)
  const gableFacade: FacadeRecipe = {
    wall: RH.brick,
    glass: PAL.glassDark,
    kind: 'punched',
    bay: 5.5,
    open: 0.34,
    sill: 1.65,
    head: 2.15,
    reveal: 0.2,
    mullion: { width: 0.06, depth: 0.04, surface: PAL.mullionDark },
  };

  const quadC: P2 = [-355, -380];
  b.storeys(ring, { y0, floors, floorH, base: g.min - 1.8 }, (a, c, len) => {
    if (len < 12.0) return gableFacade;
    const mid: P2 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
    const n = edgeNormal(a, c);
    return n[0] * (quadC[0] - mid[0]) + n[1] * (quadC[1] - mid[1]) > 0 ? corridorFacade : windowFacade;
  });

  // Single dark top rail above cream corridor parapets + vertical white stair strip & crimson lower band on gable ends (photos 08, 10)
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const c = ring[(i + 1) % ring.length];
    const len = dist2(a, c);
    const mid: P2 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
    const n = edgeNormal(a, c);
    if (len >= 12.0 && n[0] * (quadC[0] - mid[0]) + n[1] * (quadC[1] - mid[1]) > 0) {
      for (let f = 1; f < floors; f++) {
        const yRail = y0 + f * floorH + 1.0;
        wallBox(b, a, c, 0.3, len - 0.3, yRail + 0.14, yRail + 0.21, 1.12, 1.2, PAL.mullionDark, 'near', false);
      }
    } else if (len >= 8.5 && len < 14.5) {
      if (idx % 2 === 0) {
        wallBox(b, a, c, 0.1, len - 0.1, y0, y0 + floorH * 0.95, 0.0, 0.06, RH.crimsonBase, 'mid', false);
      }
      wallBox(b, a, c, len * 0.62, len * 0.62 + 0.95, y0 + 0.2, top - 0.1, 0.02, 0.1, RH.porchWhite, 'mid', false);
    }
  }

  // Real pitched gable roof (low pitch tile #A2553F, wide 1.0 m raking eaves, photo 10!)
  const ob = obb(ring);
  const fill = Math.abs(ring.reduce((acc, p, i) => {
    const q = ring[(i + 1) % ring.length];
    return acc + (p[0] * q[1] - q[0] * p[1]);
  }, 0) / 2) / Math.max(1, 4 * ob.hu * ob.hv);
  if (fill > 0.72) {
    pitchedRectRoof(b, ob.c, ob.u, ob.hu, ob.hv, top, Math.min(3.0, ob.hv * 0.36), {
      tile: RH.roofTile,
      gableWall: RH.brick,
      fascia: RH.porchWhite,
      soffit: PAL.soffitLight,
      hip: false,
      overhang: 0.95,
      fasciaH: 0.24,
    });
  } else {
    polyTiledRoof(b, ring, top, {
      tile: RH.roofTile,
      fascia: RH.porchWhite,
      soffit: PAL.soffitLight,
      overhang: 0.9,
      pitch: 0.36,
      maxRise: 3.0,
    });
  }
}

function buildKuokFoundationHouse(b: Builder, site: Site) {
  const def = site.def('w241265457');
  const ring = clean(def.poly);
  const g = groundRange(site, ring);
  const ob = obb(ring);

  const uRaw: P2 = [-302.1 - -312.9, -415.3 - -437.4];
  const uL = Math.hypot(uRaw[0], uRaw[1]);
  const u: P2 = [uRaw[0] / uL, uRaw[1] / uL]; // SSE along central spine
  const v: P2 = [u[1], -u[0]]; // ENE toward east car park & entrance
  const c: P2 = [ob.c[0], ob.c[1]];

  // 8 storeys at 3.05 m: LOWER 3 STOREYS DUSTY ROSE (#B05C60), proud rose string course (#A3565A),
  // UPPER 5 STOREYS CRISP WHITE (#EDE6EC) (kuok photos 01, 03, 08!)
  const floorH = 3.05;
  const floors = 8;
  const roseFloors = 3;
  const y0 = Math.max(g.min + 0.15, 14.8);
  const yString = y0 + roseFloors * floorH;
  const yTop = y0 + floors * floorH;

  const spineRect = frameRect(c, u, v, -20.5, 20.5, -6.8, 6.8);
  const swTower = frameRect(c, u, v, -16.5, -2.0, -17.5, -6.2);
  const neTower = frameRect(c, u, v, -4.5, 10.0, 6.2, 17.5);

  // Every window (1.5 x 1.3 m) carries a crisp WHITE sloping awning hood (#F2EFEA) & white frame (kuok 01, 08!)
  const roseLowerRecipe: FacadeRecipe = {
    wall: RH.kuokRose,
    glass: PAL.glassDark,
    kind: 'punched',
    bay: 3.6,
    open: 0.52,
    sill: 0.85,
    head: 2.15,
    reveal: 0.2,
    hood: { depth: 0.45, thick: 0.22, surface: RH.kuokHood },
  };
  const whiteUpperRecipe: FacadeRecipe = {
    wall: RH.kuokWhite,
    glass: PAL.glassDark,
    kind: 'punched',
    bay: 3.6,
    open: 0.52,
    sill: 0.85,
    head: 2.15,
    reveal: 0.2,
    hood: { depth: 0.42, thick: 0.18, surface: RH.kuokHood },
  };
  const blankRose: FacadeRecipe = { wall: RH.kuokRose, glass: PAL.glassDark, kind: 'blank', bay: 5, sill: 1, head: 2, reveal: 0.1 };
  const blankWhite: FacadeRecipe = { wall: RH.kuokWhite, glass: PAL.glassDark, kind: 'blank', bay: 5, sill: 1, head: 2, reveal: 0.1 };

  for (const wing of [spineRect, swTower, neTower]) {
    seatPlinth(b, wing, g.min - 2.0, y0 + 0.1, RH.kuokRose);
    const isHiddenJoin = (a: P2, d: P2) => {
      const n = edgeNormal(a, d);
      if (wing === spineRect && n[0] * u[0] + n[1] * u[1] > 0.7) return true;
      if (wing === swTower && n[0] * v[0] + n[1] * v[1] > 0.7) return true;
      if (wing === neTower && n[0] * v[0] + n[1] * v[1] < -0.7) return true;
      return false;
    };
    b.storeys(wing, { y0, floors: roseFloors, floorH, base: g.min - 2.0 }, (a, d) =>
      isHiddenJoin(a, d) ? blankRose : roseLowerRecipe,
    );
    b.storeys(wing, { y0: yString, floors: floors - roseFloors, floorH }, (a, d) =>
      isHiddenJoin(a, d) ? blankWhite : whiteUpperRecipe,
    );
    // Proud rose string course (0.4 m high) between Level 3 and Level 4 (kuok 01, 03, 08!)
    const strRing = clean(offset(wing, 0.18, 1.4));
    b.prism(strRing, yString - 0.12, yString + 0.28, RH.kuokString, {
      bottom: RH.kuokString,
      collide: false,
      occlude: false,
      reach: 'far',
    });
  }

  // Open stairwell slot cutouts + raised dark-grey "KUOK FOUNDATION HOUSE" letters at L5 sill on SE/east face (kuok 03!)
  const addStairSlot = (wing: Ring, faceNx: number, faceNz: number) => {
    for (let i = 0; i < wing.length; i++) {
      const a = wing[i];
      const d = wing[(i + 1) % wing.length];
      const n = edgeNormal(a, d);
      if (n[0] * faceNx + n[1] * faceNz < 0.7) continue;
      const L = dist2(a, d);
      for (let f = 1; f < floors; f++) {
        const yf = y0 + f * floorH + 0.9;
        wallBox(b, a, d, L * 0.14, L * 0.14 + 1.25, yf, yf + 1.4, -0.02, 0.08, PAL.glassDark, 'mid', false);
      }
    }
  };
  addStairSlot(swTower, u[0], u[1]);
  addStairSlot(neTower, u[0], u[1]);

  // "KUOK FOUNDATION HOUSE" raised dark-grey sans capitals at fifth-storey sill on the east wing white wall (kuok 02, 03)
  for (let i = 0; i < neTower.length; i++) {
    const a = neTower[i];
    const d = neTower[(i + 1) % neTower.length];
    const n = edgeNormal(a, d);
    if (n[0] * v[0] + n[1] * v[1] > 0.7) {
      wallText(b, a, d, 'KUOK FOUNDATION HOUSE', {
        fromLeft: 1.4,
        y: y0 + 4 * floorH + 0.28,
        height: 0.42,
        out: 0.1,
        surface: PAL.signCharcoal,
        reach: 'far',
      });
      break;
    }
  }

  // Low, thin dark-red tile hipped roofs (#8E4238) with wide 0.9 m dark-timber eaves (kuok 06, 08!)
  pitchedRectRoof(b, c, u, 20.5, 6.8, yTop, 2.2, {
    tile: RH.kuokTile,
    fascia: RH.kuokEave,
    soffit: RH.kuokEave,
    hip: true,
    overhang: 0.92,
    fasciaH: 0.22,
  });
  const swC: P2 = [c[0] + u[0] * -9.25 + v[0] * -11.85, c[1] + u[1] * -9.25 + v[1] * -11.85];
  pitchedRectRoof(b, swC, u, 7.25, 5.65, yTop, 2.0, {
    tile: RH.kuokTile,
    fascia: RH.kuokEave,
    soffit: RH.kuokEave,
    hip: true,
    overhang: 0.92,
    fasciaH: 0.22,
  });
  const neC: P2 = [c[0] + u[0] * 2.75 + v[0] * 11.85, c[1] + u[1] * 2.75 + v[1] * 11.85];
  pitchedRectRoof(b, neC, u, 7.25, 5.65, yTop, 2.0, {
    tile: RH.kuokTile,
    fascia: RH.kuokEave,
    soffit: RH.kuokEave,
    hip: true,
    overhang: 0.92,
    fasciaH: 0.22,
  });

  // Central lift tower rising ~3 m above with its own small dark-red hipped cap (kuok 08!)
  const turretC: P2 = [c[0] + u[0] * -8.5, c[1] + u[1] * -8.5];
  const turretRect = frameRect(turretC, u, v, -4.2, 4.2, -4.2, 4.2);
  b.prism(turretRect, yTop - 0.4, yTop + 3.1, RH.kuokWhite, { reach: 'always' });
  pitchedRectRoof(b, turretC, u, 4.2, 4.2, yTop + 3.1, 1.5, {
    tile: RH.kuokTile,
    fascia: RH.kuokEave,
    soffit: RH.kuokEave,
    hip: true,
    overhang: 0.78,
    fasciaH: 0.2,
  });

  // Dusty-rose curved ground entrance canopy, white-banded columns, glass-block sidelights, ramp, NUS sign & stone seats (kuok 01, 09)
  const entC: P2 = [c[0] + u[0] * 2.8 + v[0] * 19.3, c[1] + u[1] * 2.8 + v[1] * 19.3];
  const entG = site.ground(entC[0], entC[1]);
  const entCanopy = frameRect(entC, u, v, -5.2, 5.2, -2.0, 2.2);
  b.prism(entCanopy, entG + 3.0, entG + 3.8, RH.kuokRose, {
    top: PAL.flatDeck,
    bottom: RH.kuokRose,
    collide: false,
    reach: 'mid',
  });
  for (const su of [-3.8, 0.2, 3.8]) {
    const cp: P2 = [entC[0] + u[0] * su + v[0] * 1.4, entC[1] + u[1] * su + v[1] * 1.4];
    b.column(cp[0], cp[1], 0.28, entG - 0.4, entG + 3.05, RH.kuokRose, 'mid');
    b.column(cp[0], cp[1], 0.3, entG + 0.9, entG + 1.15, RH.kuokHood, 'near');
  }
  const gbP: P2 = [entC[0] + u[0] * -1.8 + v[0] * -1.6, entC[1] + u[1] * -1.8 + v[1] * -1.6];
  b.box([gbP[0], entG + 0.8, gbP[1]], [0.95, 1.8, 0.22], PAL.glassBlock, { yaw: Math.atan2(u[1], u[0]), reach: 'near' });
  const rA: P2 = [entC[0] + u[0] * -5.2 + v[0] * 3.0, entC[1] + u[1] * -5.2 + v[1] * 3.0];
  const rB: P2 = [entC[0] + u[0] * -1.5 + v[0] * 2.4, entC[1] + u[1] * -1.5 + v[1] * 2.4];
  b.railing([rA, rB], entG + 0.05, 0.95, PAL.steelBright);
  const signPos: P2 = [entC[0] + u[0] * 2.4 + v[0] * 3.8, entC[1] + u[1] * 2.4 + v[1] * 3.8];
  nusMonolithSign(b, signPos, site.ground(signPos[0], signPos[1]), v, ['Kuok', 'Foundation House'], '21 KENT RIDGE CRESCENT');
  b.planting(frameRect(signPos, u, v, -2.4, 2.4, -1.2, 1.6), { size: 0.75, density: 1.4 });

  // Round concrete stone seats & courtyard rain tree in front of east car park notch (kuok photo 01!)
  for (const [su, sv] of [
    [-11.5, 12.5],
    [-8.5, 14.0],
  ] as const) {
    const sp: P2 = [c[0] + u[0] * su + v[0] * sv, c[1] + u[1] * su + v[1] * sv];
    const sg = site.ground(sp[0], sp[1]);
    b.column(sp[0], sp[1], 0.85, sg - 0.1, sg + 0.5, PAL.plinthConcrete, 'near');
  }
  const treeP: P2 = [c[0] + u[0] * -7.5 + v[0] * 17.5, c[1] + u[1] * -7.5 + v[1] * 17.5];
  b.tree({ x: treeP[0], z: treeP[1], y: site.ground(treeP[0], treeP[1]), radius: 4.5, species: 'raintree' });
}

export default defineBuilding({
  id: 'halls-west-raffles-kuok',
  replaces: ['w241265458', ...BLOCK_IDS, 'w241265457'],
  sources: [
    '.audit/realism/refs/raffles-hall/01..12.jpg (2023 KartaView, Wikimedia & Flickr): compact white entrance porch with 2 pairs of thin columns & RAFFLES HALL wide-gap lettering in dense Syzygium trees, 4-gable dining hall with pale recessed gable panels in dark green frames, brown-red brick blocks with real pitched gable roofs, cream corridor parapets & paired brown timber doors, kitchen phoenix mural wall',
    '.audit/realism/refs/kuok-house/01..10.jpg (2023 KartaView, 2025 working ref & Wikimedia): Kuok Foundation House lower 3 storeys dusty rose (#B05C60), rose string course, upper 5 storeys crisp white (#EDE6EC), white sloping window awning hoods, low dark-red hipped roofs with wide dark eaves, lift turret, KUOK FOUNDATION HOUSE letters, curved rose entrance canopy, NUS sign, stone seats',
    'OSM footprints w241265458, w241265455, w241265453, w241265454, w1309257814, w241265456, w241265457',
  ],
  guesses: [
    'Raffles Hall Blocks 4 and 6 and north side of Block 1 repeat the photographed Block 3 brown-red brick, cream corridor parapet and ribbon window vocabulary',
    'Kuok Foundation House west face (facing Raffles Blocks 3/5) and north face behind trees repeat the photographed 3-storey rose / 5-storey white hooded-window facade',
    'Fixed white side shutters on Kuok windows represented via white mullions & projecting white awning hoods to stay within triangle budget',
  ],
  paving: [
    [
      [-269, -386],
      [-245, -376],
      [-239, -364],
      [-263, -372],
    ],
  ],
  clearTrees: [
    // Keep Raffles Block 3/4 courtyard lawn & dining forecourt clear; keep porch trees flanking sides!
    [
      [-370, -395],
      [-335, -405],
      [-328, -370],
      [-362, -360],
    ],
    [
      [-306, -334],
      [-262, -338],
      [-260, -368],
      [-304, -368],
    ],
  ],
  build(b, site) {
    buildCommunalAndDiningHall(b, site);
    for (let i = 0; i < BLOCK_IDS.length; i++) buildResidentialBlock(b, site, BLOCK_IDS[i], i);
    buildKuokFoundationHouse(b, site);

    // Dense 8-10 m Syzygium trees tightly framing BOTH sides of the Raffles Hall entrance porch (photo 07!)
    for (const [x, z, r] of [
      [-274.5, -387.0, 3.8],
      [-270.0, -391.0, 4.2],
      [-260.0, -366.5, 3.8],
      [-256.5, -363.5, 4.1],
    ] as const) {
      b.tree({ x, z, radius: r, species: 'broadleaf', y: site.ground(x, z) });
    }
    // Courtyard palms & globe lamps
    for (const [x, z, r] of [
      [-347, -383, 2.2],
      [-353, -376, 1.9],
    ] as const) {
      b.tree({ x, z, radius: r, species: 'palm', y: site.ground(x, z) });
    }
    globeLamp(b, -308, -365, site.ground(-308, -365));
    globeLamp(b, -328, -374, site.ground(-328, -374));
  },
});
