import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  obb,
  offset,
  type Builder,
  type FacadeRecipe,
  type P2,
  type P3,
  type Ring,
  type Site,
} from '../../bake/builder.ts';
import {
  PAL,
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
 * Raffles Hall (Block 1 Communal/Dining Hall + Blocks 2-6) and Kuok Foundation House (Block 7 & 8).
 *
 * Key landmarks:
 * - Block 1 (w241265458): 4-bay sawtooth terracotta roof with glazed triangular clerestory gables over the
 *   cantilevered Level 2 dining hall balcony (raffles-dining-01.jpg), and the flat white concrete entrance
 *   porte-cochère with dark 3D "RAFFLES HALL" letters & sloped covered linkway (raffles-01.jpg).
 * - Blocks 2-6: 3-storey red-brown face-brick walk-up blocks with cream concrete open-air corridor parapets,
 *   horizontal louvre ribbon windows, vertical white stair slits, and overhanging terracotta gable roofs
 *   (raffles-02..04.jpg).
 * - Kuok Foundation House (w241265457): 3 linked 8-storey towers + taller central stair turret, each crowned
 *   by a terracotta-red hipped clay-tile roof, white upper facades with pink-peach window hoods and square
 *   stairwell cutouts, dusty-rose ground entrance canopy and NUS monolith sign (kuok-01.jpg, kuok-02.jpg).
 */

const BLOCK_IDS = ['w241265455', 'w241265453', 'w241265454', 'w1309257814', 'w241265456'] as const;

function buildCommunalAndDiningHall(b: Builder, site: Site) {
  const def = site.def('w241265458');
  const ring = clean(def.poly);
  const g = groundRange(site, ring);

  // Local frame aligned with Block 1's long NNW-SSE axis (e7: [-260.4,-364.2]->[-250.8,-342.9])
  // u runs SSE along the hall length, v runs ENE toward the Kent Ridge Crescent driveway
  const uRaw: P2 = [-250.8 - -260.4, -342.9 - -364.2];
  const uLen = Math.hypot(uRaw[0], uRaw[1]);
  const u: P2 = [uRaw[0] / uLen, uRaw[1] / uLen]; // ~ (0.41, 0.91)
  const v: P2 = [u[1], -u[0]]; // ~ (0.91, -0.41) pointing ENE toward driveway
  const toWorld = (origin: P2, du: number, dv: number): P2 => [
    origin[0] + u[0] * du + v[0] * dv,
    origin[1] + u[1] * du + v[1] * dv,
  ];

  // --- 1. SE Dining Hall wing (4-bay sawtooth roof + cantilevered Level 2 dining balcony) ---
  // Center of the SE dining hall rectangle ([-250.8,-342.9], [-276.2,-330.7], [-289.1,-360.8], [-260.4,-364.2])
  const diningC: P2 = [-269.5, -349.8];
  const halfU = 14.2; // 28.4 m along NW-SE (4 sawtooth gables + 5 m flat timber corner on SE right)
  const halfV = 13.0; // 26.0 m deep from WSW courtyard (v=-13) to ENE driveway (v=+13)

  const yLower = 15.2; // lower ground floor seated below lowest courtyard ground (g=14.97..16.8)
  const yDining = 18.6; // Level 2 dining hall slab (matches uphill driveway grade ~18.5 m)
  const yEave = 22.1; // dining hall roof eaves

  // Grounded plinth & recessed lower-ground floor
  const lowerRing = frameRect(diningC, u, v, -halfU, halfU, -halfV + 1.2, halfV - 0.4);
  seatPlinth(b, lowerRing, g.min - 2.0, yLower + 0.1, PAL.plinthConcrete);
  b.storeys(
    lowerRing,
    { y0: yLower, floors: 1, floorH: yDining - yLower },
    {
      wall: PAL.rafflesBrick,
      glass: PAL.glassDark,
      kind: 'ribbon',
      bay: 2.2,
      sill: 0.25,
      head: 2.75,
      reveal: 0.2,
      mullion: { width: 0.08, depth: 0.1, surface: PAL.mullionWhite },
    },
  );

  // Cantilevered Level 2 dining hall floor slab + white mosaic-tiled solid balcony parapet
  const balcRing = frameRect(diningC, u, v, -halfU - 0.4, halfU + 0.4, -halfV - 1.2, halfV + 0.3);
  b.prism(balcRing, yDining - 0.35, yDining + 0.05, PAL.creamBright, {
    top: PAL.greyPaver,
    bottom: PAL.soffitLight,
    reach: 'always',
  });
  // Solid white mosaic parapet band (~1.05 m tall) wrapping the cantilevered balcony
  const balcOut = balcRing;
  const balcIn = frameRect(diningC, u, v, -halfU + 0.1, halfU - 0.1, -halfV - 0.7, halfV - 0.2);
  b.prism(balcOut, yDining, yDining + 1.05, PAL.creamBright, {
    holes: [balcIn],
    reach: 'always',
    collide: true,
    occlude: false,
  });
  // Slender silver top rail on top of parapet
  b.railing(offset(balcOut, -0.1), yDining + 1.05, 0.28, PAL.steelLight, null, true);

  // Level 2 recessed glazed dining hall core (full-height white-framed sliding glass doors)
  const coreRing = frameRect(diningC, u, v, -halfU + 0.4, halfU - 4.8, -halfV + 0.8, halfV - 0.5);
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

  // Right-hand (SE) vertical natural-timber clad service corner + flat white slab edge & 5 rooftop AC condensers
  const rightWing = frameRect(diningC, u, v, halfU - 4.8, halfU + 0.3, -halfV + 0.2, halfV - 0.2);
  b.prism(rightWing, yDining, yEave + 0.1, PAL.timberWarm, { reach: 'always' });
  // Vertical timber batten ribs on the WSW courtyard face
  const [rwA, rwB] = outwardEdge(
    toWorld(diningC, halfU - 4.8, -halfV + 0.2),
    toWorld(diningC, halfU + 0.3, -halfV + 0.2),
    -v[0],
    -v[1],
  );
  for (let i = 0; i < 10; i++) {
    const u0 = 0.2 + i * 0.48;
    wallBox(b, rwA, rwB, u0, u0 + 0.08, yDining + 0.1, yEave, 0.02, 0.12, PAL.timberDark, 'near');
  }
  // Overhanging flat white concrete roof slab over right corner (carrying AC condensers in raffles-dining-01.jpg)
  const rightSlab = frameRect(diningC, u, v, halfU - 5.2, halfU + 0.9, -halfV - 1.3, halfV + 0.6);
  b.prism(rightSlab, yEave - 0.1, yEave + 0.65, PAL.creamBright, {
    top: PAL.flatDeck,
    bottom: PAL.soffitLight,
    reach: 'always',
  });
  // 5 rooftop AC condenser units along the corner slab edge (raffles-dining-01.jpg right)
  for (let i = 0; i < 5; i++) {
    const acP = toWorld(diningC, halfU - 4.5 + i * 1.15, -halfV - 0.3);
    b.box([acP[0], yEave + 0.65, acP[1]], [0.85, 1.15, 0.55], PAL.creamRender, {
      yaw: Math.atan2(u[1], u[0]),
      reach: 'mid',
    });
    b.box([acP[0] - v[0] * 0.26, yEave + 0.85, acP[1] - v[1] * 0.26], [0.62, 0.68, 0.08], PAL.louvreGrey, {
      yaw: Math.atan2(u[1], u[0]),
      reach: 'near',
    });
  }

  // --- Iconic 4-Bay Sawtooth / Multi-Gable Terracotta Roof with Glazed Triangular Clerestories ---
  // Spans u from -halfU - 0.5 to halfU - 4.8 (~23.7 m = 4 bays x ~5.92 m), ridge runs along v (WSW <-> ENE)
  const bayCount = 4;
  const uStart = -halfU - 0.5;
  const uEnd = halfU - 4.8;
  const bayW = (uEnd - uStart) / bayCount;
  const ridgeRise = 3.55;
  const roofHalfV = halfV + 1.5; // overhangs dining balcony on both WSW & ENE faces

  // Flat ceiling soffit under sawtooth roof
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

    // Two pitched terracotta tile slopes for this gable bay
    b.face(
      [P3at(u0, -roofHalfV, yEave), P3at(u0, roofHalfV, yEave), P3at(uMid, roofHalfV, yEave + ridgeRise), P3at(uMid, -roofHalfV, yEave + ridgeRise)],
      [-u[0] * nSide, nUp, -u[1] * nSide],
      PAL.terracottaMid,
      'always',
    );
    b.face(
      [P3at(u1, roofHalfV, yEave), P3at(u1, -roofHalfV, yEave), P3at(uMid, -roofHalfV, yEave + ridgeRise), P3at(uMid, roofHalfV, yEave + ridgeRise)],
      [u[0] * nSide, nUp, u[1] * nSide],
      PAL.terracottaMid,
      'always',
    );

    // Glazed triangular gable clerestories on BOTH WSW (-v) and ENE (+v) ends, framed in dark green-grey steel
    for (const s of [-1, 1]) {
      const dvFace = s * (roofHalfV - 0.35);
      const dvEdge = s * roofHalfV;
      const gA = P3at(u0 + 0.15, dvFace, yEave + 0.08);
      const gB = P3at(u1 - 0.15, dvFace, yEave + 0.08);
      const gTop = P3at(uMid, dvFace, yEave + ridgeRise - 0.12);
      const nG: P3 = [s * v[0], 0, s * v[1]];
      b.face(s > 0 ? [gA, gB, gTop] : [gB, gA, gTop], nG, PAL.glassClerestory, 'always');

      // Dark green-grey steel gable bargeboards & horizontal transom bars (raffles-dining-01.jpg)
      const eA = P3at(u0, dvEdge, yEave);
      const eB = P3at(u1, dvEdge, yEave);
      const eTop = P3at(uMid, dvEdge, yEave + ridgeRise);
      strut(b, eA, eTop, 0.18, 0.24, PAL.mullionGreen, 'far');
      strut(b, eB, eTop, 0.18, 0.24, PAL.mullionGreen, 'far');
      strut(b, P3at(u0, dvFace, yEave + 0.06), P3at(u1, dvFace, yEave + 0.06), 0.16, 0.16, PAL.mullionGreen, 'mid');
      // Mid-height horizontal steel mullion across each triangular gable
      const tH = 0.42;
      strut(
        b,
        P3at(lerp(u0, uMid, tH), dvFace + s * 0.05, yEave + ridgeRise * tH),
        P3at(lerp(u1, uMid, tH), dvFace + s * 0.05, yEave + ridgeRise * tH),
        0.12,
        0.12,
        PAL.mullionGreen,
        'mid',
      );
      // Lower horizontal bar
      const tL = 0.18;
      strut(
        b,
        P3at(lerp(u0, uMid, tL), dvFace + s * 0.05, yEave + ridgeRise * tL),
        P3at(lerp(u1, uMid, tL), dvFace + s * 0.05, yEave + ridgeRise * tL),
        0.1,
        0.1,
        PAL.mullionGreen,
        'near',
      );
    }
  }

  // Terrain-following red-brick paved courtyard apron & green ramp railing in front of WSW Dining Hall (raffles-dining-01.jpg)
  const fcPts: [P2, P2, P2, P2] = [
    toWorld(diningC, -halfU - 3, -halfV - 11.5),
    toWorld(diningC, halfU + 4, -halfV - 11.5),
    toWorld(diningC, halfU + 4, -halfV - 1.2),
    toWorld(diningC, -halfU - 3, -halfV - 1.2),
  ];
  const fcYs: [number, number, number, number] = [
    site.ground(fcPts[0][0], fcPts[0][1]) + 0.16,
    site.ground(fcPts[1][0], fcPts[1][1]) + 0.16,
    site.ground(fcPts[2][0], fcPts[2][1]) + 0.16,
    site.ground(fcPts[3][0], fcPts[3][1]) + 0.16,
  ];
  slopedSlab(b, fcPts, fcYs, 0.45, PAL.redPaver, PAL.plinthConcrete, PAL.curbWhite, 'mid');
  const rampA = toWorld(diningC, -halfU + 1.5, -halfV - 3.6);
  const rampB = toWorld(diningC, -halfU + 10.5, -halfV - 3.6);
  const gRamp = Math.max(site.ground(rampA[0], rampA[1]), site.ground(rampB[0], rampB[1])) + 0.25;
  b.railing([rampA, rampB], gRamp, 1.05, PAL.tealRail);
  strut(b, [rampA[0], gRamp + 1.05, rampA[1]], [rampB[0], gRamp + 1.05, rampB[1]], 0.08, 0.08, PAL.tealRail, 'mid');
  strut(b, [rampA[0], gRamp + 0.55, rampA[1]], [rampB[0], gRamp + 0.55, rampB[1]], 0.06, 0.06, PAL.tealRail, 'mid');
  // Small red fire hydrant on left edge (raffles-dining-01.jpg)
  const hyd = toWorld(diningC, -halfU - 1.2, -halfV - 7.5);
  b.column(hyd[0], hyd[1], 0.14, site.ground(hyd[0], hyd[1]), site.ground(hyd[0], hyd[1]) + 0.85, PAL.fireRed, 'near');

  // --- 2. NW Communal / Admin Wing of Block 1 (behind the Dining Hall) ---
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
  const nwFloors = 2;
  const nwFloorH = 3.5;
  seatPlinth(b, nwRing, gNw.min - 1.8, yNw0 + 0.1, PAL.plinthConcrete);
  b.storeys(
    nwRing,
    { y0: yNw0, floors: nwFloors, floorH: nwFloorH },
    {
      wall: PAL.rafflesBrick,
      glass: PAL.glassDark,
      kind: 'ribbon',
      bay: 2.4,
      sill: 0.95,
      head: 2.55,
      reveal: 0.25,
      ledge: { depth: 0.35, thick: 0.25, at: 0, surface: PAL.creamRender },
      mullion: { width: 0.07, depth: 0.08, surface: PAL.mullionWhite },
    },
  );
  polyTiledRoof(b, nwRing, yNw0 + nwFloors * nwFloorH, {
    tile: PAL.terracottaBright,
    fascia: PAL.creamBright,
    soffit: PAL.soffitLight,
    maxRise: 3.4,
  });

  // --- 3. Iconic White Entrance Porte-Cochère ("RAFFLES HALL", raffles-01.jpg) ---
  // Sits on the projecting 11 x 11 m ENE entrance bay (e2..e4: [-269.0,-383.4] -> [-264.3,-373.2])
  // facing the Kent Ridge Crescent driveway (w241265466) at g ~ 19.3-19.9 m.
  const pcA: P2 = [-269.0, -383.4];
  const pcB: P2 = [-264.3, -373.2];
  const pcMid: P2 = [(pcA[0] + pcB[0]) / 2, (pcA[1] + pcB[1]) / 2];
  const pcW = dist2(pcA, pcB); // 11.2 m
  const pcG = site.ground(pcMid[0], pcMid[1]);
  const yFloor = pcG + 0.14;
  const yClear = yFloor + 3.45;
  const yFasciaTop = yClear + 1.15;

  // Raised red quarry-tile porte-cochère deck (using explicit frameRect so columns, canopy & fascia align 100%!)
  const deckRing = frameRect(pcMid, u, v, -pcW / 2 - 0.2, pcW / 2 + 0.2, -9.8, 0.5);
  b.prism(deckRing, pcG - 1.4, yFloor, PAL.rafflesBrick, { top: PAL.quarryTile, reach: 'always' });

  // Flat white concrete canopy roof with deep 1.15 m fascia
  const canopyRing = frameRect(pcMid, u, v, -pcW / 2 - 0.4, pcW / 2 + 0.4, -10.0, 0.8);
  b.prism(canopyRing, yClear, yFasciaTop, PAL.canopyWhite, {
    top: PAL.flatDeck,
    bottom: PAL.soffitLight,
    reach: 'always',
  });
  // Crisp white soffit cross-beams under the porte-cochère ceiling (raffles-01.jpg)
  for (const dv of [-1.2, -4.4, -7.6]) {
    const beamRing = frameRect(pcMid, u, v, -pcW / 2, pcW / 2, dv - 0.18, dv + 0.18);
    b.prism(beamRing, yClear - 0.25, yClear, PAL.canopyWhite, {
      bottom: PAL.soffitLight,
      collide: false,
      occlude: false,
      reach: 'near',
    });
  }

  // 4 pairs of slender white cylindrical columns on red-brick plinth bases (left & right edges)
  for (const su of [-pcW / 2 + 0.45, pcW / 2 - 0.45]) {
    for (const dv of [0.1, -3.1, -6.3, -9.3]) {
      const cp = toWorld(pcMid, su, dv);
      b.box([cp[0], yFloor, cp[1]], [0.42, 0.32, 0.42], PAL.rafflesBrick, {
        yaw: Math.atan2(u[1], u[0]),
        reach: 'near',
      });
      b.column(cp[0], cp[1], 0.14, yFloor + 0.3, yClear, PAL.canopyWhite, 'mid');
    }
  }

  // Bold dark-charcoal 3D "RAFFLES HALL" letters on the white front fascia + 3 rooftop floodlights
  const fasciaEdge = outwardEdge(
    toWorld(pcMid, -pcW / 2 - 0.4, 0.8),
    toWorld(pcMid, pcW / 2 + 0.4, 0.8),
    v[0],
    v[1],
  );
  wallText(b, fasciaEdge[0], fasciaEdge[1], 'RAFFLES HALL', {
    fromLeft: 1.85,
    y: yClear + 0.3,
    height: 0.52,
    out: 0.1,
    surface: PAL.signCharcoal,
    spacing: 1.04,
    reach: 'far',
  });
  for (const su of [-2.4, 0.2, 2.8]) {
    const fp = toWorld(pcMid, su, 0.45);
    b.box([fp[0], yFasciaTop, fp[1]], [0.22, 0.32, 0.28], PAL.steelGrey, {
      yaw: Math.atan2(u[1], u[0]),
      reach: 'near',
    });
  }

  // Sloped white-ceilinged linkway & steps descending from porte-cochère into Block 1 lower lobby
  const stepLow = toWorld(pcMid, 0, -14.2);
  const stepHigh = toWorld(pcMid, 0, -9.6);
  const yLinkLow = site.ground(stepLow[0], stepLow[1]) + 0.15;
  if (yFloor > yLinkLow + 0.2) {
    b.stairs(stepLow, stepHigh, 5.2, yLinkLow, yFloor, PAL.quarryTile);
  }
  const slopePts: [P2, P2, P2, P2] = [
    toWorld(pcMid, -2.8, -9.6),
    toWorld(pcMid, 2.8, -9.6),
    toWorld(pcMid, 2.8, -14.8),
    toWorld(pcMid, -2.8, -14.8),
  ];
  slopedSlab(
    b,
    slopePts,
    [yClear + 0.2, yClear + 0.2, yLinkLow + 3.0, yLinkLow + 3.0],
    0.26,
    PAL.flatDeck,
    PAL.canopyWhite,
    PAL.canopyWhite,
    'mid',
  );
}

function buildResidentialBlock(b: Builder, site: Site, id: string) {
  const def = site.def(id);
  const ring = clean(def.poly);
  const g = groundRange(site, ring);
  const floors = 3;
  const floorH = 3.45;
  // Seat from lowest ground with solid plinth, ensuring uphill side never loses more than ~1 floor
  const y0 = Math.max(g.min + 0.12, g.max - 2.6);
  const top = y0 + floors * floorH;

  seatPlinth(b, ring, g.min - 1.8, y0 + 0.1, PAL.rafflesBrickDark);

  // Red face-brick window walls, cream open-air corridor facades on courtyard sides, brick gable ends with vertical white stair strip
  const windowFacade: FacadeRecipe = {
    wall: PAL.rafflesBrick,
    glass: PAL.glassDark,
    kind: 'ribbon',
    bay: 2.2,
    sill: 1.05,
    head: 2.55,
    reveal: 0.22,
    ledge: { depth: 0.22, thick: 0.22, at: 0, surface: PAL.creamRender },
    mullion: { width: 0.06, depth: 0.08, surface: PAL.mullionWhite },
  };
  const corridorFacade: FacadeRecipe = {
    wall: PAL.rafflesBrick,
    glass: PAL.timberDark,
    kind: 'punched',
    bay: 3.1,
    open: 0.44,
    sill: 0.1,
    head: 2.35,
    reveal: 0.65,
    // Iconic continuous 1.05 m solid cream concrete corridor parapet bands (raffles-03.jpg, raffles-04.jpg)
    ledge: { depth: 1.15, thick: 1.05, at: 0, surface: PAL.creamRender },
    mullion: { width: 0.08, depth: 0.05, surface: PAL.mullionWhite },
  };
  const gableFacade: FacadeRecipe = {
    wall: PAL.rafflesBrick,
    glass: PAL.glassDark,
    kind: 'punched',
    bay: 6.2,
    open: 0.24,
    sill: 1.55,
    head: 2.15,
    reveal: 0.22,
    mullion: { width: 0.06, depth: 0.04, surface: PAL.mullionDark },
  };

  // Courtyard center of Raffles Hall is roughly (-355, -380); faces looking toward it get open-air cream corridors
  const quadC: P2 = [-355, -380];
  b.storeys(ring, { y0, floors, floorH, base: g.min - 1.8 }, (a, c, len) => {
    if (len < 11.5) return gableFacade;
    const mid: P2 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
    const n = edgeNormal(a, c);
    const toQuad: P2 = [quadC[0] - mid[0], quadC[1] - mid[1]];
    const dot = n[0] * toQuad[0] + n[1] * toQuad[1];
    return dot > 0 ? corridorFacade : windowFacade;
  });

  // Add dark metal top rails along cream corridor parapets and vertical white stair strips on gable ends (raffles-04.jpg)
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const c = ring[(i + 1) % ring.length];
    const len = dist2(a, c);
    const mid: P2 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
    const n = edgeNormal(a, c);
    const toQuad: P2 = [quadC[0] - mid[0], quadC[1] - mid[1]];
    if (len >= 11.5 && n[0] * toQuad[0] + n[1] * toQuad[1] > 0) {
      // Single dark top rail floating 18 cm above each cream corridor parapet
      for (let f = 1; f < floors; f++) {
        const yRail = y0 + f * floorH + 1.05;
        wallBox(b, a, c, 0.3, len - 0.3, yRail + 0.14, yRail + 0.21, 1.04, 1.12, PAL.mullionDark, 'near');
      }
    } else if (len >= 9.0 && len < 15.0) {
      // Painted crimson-red lower ground gable band (raffles-02.jpg) + vertical white stair strip (raffles-04.jpg)
      wallBox(b, a, c, 0.1, len - 0.1, y0, y0 + floorH, 0.0, 0.07, PAL.rafflesBrickDark, 'mid');
      wallBox(b, a, c, len * 0.62, len * 0.62 + 1.15, y0 + 0.2, top - 0.1, 0.02, 0.1, PAL.creamBright, 'mid');
    }
  }

  // Terracotta-orange pitched clay tile roof with crisp overhanging white eaves
  polyTiledRoof(b, ring, top, {
    tile: PAL.terracottaBright,
    fascia: PAL.creamBright,
    soffit: PAL.soffitLight,
    overhang: 0.7,
    maxRise: 3.3,
  });
}

function buildKuokFoundationHouse(b: Builder, site: Site) {
  const def = site.def('w241265457');
  const ring = clean(def.poly);
  const g = groundRange(site, ring);
  const ob = obb(ring);

  // Align local frame with Kuok's NW-SE main spine (e1: [-312.9,-437.4]->[-302.1,-415.3])
  const uRaw: P2 = [-302.1 - -312.9, -415.3 - -437.4];
  const uL = Math.hypot(uRaw[0], uRaw[1]);
  const u: P2 = [uRaw[0] / uL, uRaw[1] / uL]; // ~ (0.44, 0.90) SSE along central spine
  const v: P2 = [u[1], -u[0]]; // ~ (0.90, -0.44) ENE toward driveway
  const c: P2 = [ob.c[0], ob.c[1]];

  // 8 storeys: seated from lowest ground + grounded dusty-rose podium base covering the NE driveway entry (2024 kuok-02.jpg)
  const floorH = 3.3;
  const floors = 8;
  const y0 = Math.max(g.min + 0.15, 14.5);
  const podiumFloors = 2; // L1 downhill + L2 driveway entry level (~18.8 m) painted dusty rose
  const yPodium = y0 + podiumFloors * floorH;
  const yTop = y0 + floors * floorH;

  // Decompose into the exact 3 linked 8-storey towers seen in kuok-01.jpg using explicit frameRect(c, u, v, ...):
  // 1) Central Spine Wing (41 x 13.6 m)
  // 2) SW Tower Wing (left in kuok-01.jpg, -v side)
  // 3) NE Tower Wing (right in kuok-01.jpg, +v side holding the curved ground entrance canopy)
  const spineRect = frameRect(c, u, v, -20.5, 20.5, -6.8, 6.8);
  const swTower = frameRect(c, u, v, -16.5, -2.0, -17.5, -6.2);
  const neTower = frameRect(c, u, v, -4.5, 10.0, 6.2, 17.5);

  const upperRecipe: FacadeRecipe = {
    wall: PAL.kuokWhite,
    glass: PAL.glassDark,
    kind: 'punched',
    bay: 3.1,
    open: 0.48,
    sill: 0.85,
    head: 2.45,
    reveal: 0.25,
    // Pale pink-peach window hood ledges seen on every storey in kuok-01.jpg
    ledge: { depth: 0.34, thick: 0.15, at: 2.52, surface: PAL.kuokHood },
    mullion: { width: 0.06, depth: 0.04, surface: PAL.mullionWhite },
  };
  const endWallWhite: FacadeRecipe = {
    wall: PAL.kuokWhite,
    glass: PAL.glassDark,
    kind: 'punched',
    bay: 8.5,
    open: 0.18,
    sill: 0.9,
    head: 2.35,
    reveal: 0.25,
    mullion: { width: 0.06, depth: 0.04, surface: PAL.mullionWhite },
  };
  const podiumRecipe: FacadeRecipe = {
    wall: PAL.kuokRose,
    glass: PAL.glassDark,
    kind: 'punched',
    bay: 3.4,
    open: 0.42,
    sill: 0.9,
    head: 2.4,
    reveal: 0.25,
    mullion: { width: 0.06, depth: 0.04, surface: PAL.mullionWhite },
  };

  for (const wing of [spineRect, swTower, neTower]) {
    seatPlinth(b, wing, g.min - 2.0, y0 + 0.1, PAL.kuokRose);
    b.storeys(wing, { y0, floors: podiumFloors, floorH, base: g.min - 2.0 }, podiumRecipe);
    b.storeys(wing, { y0: yPodium, floors: floors - podiumFloors, floorH }, (a, d) => {
      const n = edgeNormal(a, d);
      // Central spine SE front wall in kuok-01.jpg is crisp blank white with 1 central vertical window column
      if (wing === spineRect && n[0] * u[0] + n[1] * u[1] > 0.7) return endWallWhite;
      return upperRecipe;
    });
  }

  // Signature dark square stairwell cutouts on the outer white tower faces (kuok-01.jpg)
  const addStairCutouts = (wing: Ring, faceNx: number, faceNz: number) => {
    for (let i = 0; i < wing.length; i++) {
      const a = wing[i],
        d = wing[(i + 1) % wing.length];
      const n = edgeNormal(a, d);
      if (n[0] * faceNx + n[1] * faceNz < 0.7) continue;
      const L = dist2(a, d);
      for (let f = 1; f < floors; f++) {
        const yf = y0 + f * floorH + 0.85;
        wallBox(b, a, d, L * 0.16, L * 0.16 + 1.55, yf, yf + 1.55, -0.02, 0.08, PAL.glassDark, 'mid');
      }
    }
  };
  addStairCutouts(swTower, u[0], u[1]);
  addStairCutouts(neTower, u[0], u[1]);

  // 3 independent terracotta-red hipped clay-tile roofs aligned to the exact tower centers!
  pitchedRectRoof(b, c, u, 20.5, 6.8, yTop, 4.0, {
    tile: PAL.terracottaMid,
    fascia: PAL.kuokWhite,
    soffit: PAL.soffitLight,
    hip: true,
    overhang: 0.8,
  });
  const swC: P2 = [c[0] + u[0] * -9.25 + v[0] * -11.85, c[1] + u[1] * -9.25 + v[1] * -11.85];
  pitchedRectRoof(b, swC, u, 7.25, 5.65, yTop, 3.6, {
    tile: PAL.terracottaMid,
    fascia: PAL.kuokWhite,
    soffit: PAL.soffitLight,
    hip: true,
    overhang: 0.8,
  });
  const neC: P2 = [c[0] + u[0] * 2.75 + v[0] * 11.85, c[1] + u[1] * 2.75 + v[1] * 11.85];
  pitchedRectRoof(b, neC, u, 7.25, 5.65, yTop, 3.6, {
    tile: PAL.terracottaMid,
    fascia: PAL.kuokWhite,
    soffit: PAL.soffitLight,
    hip: true,
    overhang: 0.8,
  });

  // Taller central stair/lift turret rising 1 storey above the central ridge with pyramidal tiled cap (kuok-01.jpg)
  const turretC: P2 = [c[0] + u[0] * -8.5, c[1] + u[1] * -8.5];
  const turretRect = frameRect(turretC, u, v, -4.4, 4.4, -4.4, 4.4);
  b.prism(turretRect, yTop - 0.5, yTop + 3.4, PAL.kuokWhite, { reach: 'always' });
  pitchedRectRoof(b, turretC, u, 4.4, 4.4, yTop + 3.4, 2.8, {
    tile: PAL.terracottaMid,
    fascia: PAL.kuokWhite,
    soffit: PAL.soffitLight,
    hip: true,
    overhang: 0.7,
  });

  // Dusty-rose curved ground entrance canopy, glass-block sidelights, accessibility ramp & NUS sign (kuok-02.jpg)
  const entC: P2 = [c[0] + u[0] * 2.8 + v[0] * 19.3, c[1] + u[1] * 2.8 + v[1] * 19.3];
  const entG = site.ground(entC[0], entC[1]);
  const entCanopy = frameRect(entC, u, v, -5.2, 5.2, -2.0, 2.2);
  b.prism(entCanopy, entG + 3.0, entG + 3.8, PAL.kuokRose, {
    top: PAL.flatDeck,
    bottom: PAL.kuokRose,
    reach: 'mid',
  });
  // Round dusty-rose columns with white horizontal ring bands (kuok-02.jpg)
  for (const su of [-3.8, 0.2, 3.8]) {
    const cp: P2 = [entC[0] + u[0] * su + v[0] * 1.4, entC[1] + u[1] * su + v[1] * 1.4];
    b.column(cp[0], cp[1], 0.28, entG - 0.4, entG + 3.05, PAL.kuokRose, 'mid');
    b.column(cp[0], cp[1], 0.3, entG + 0.9, entG + 1.15, PAL.kuokWhite, 'near');
  }
  // Glass-block sidelight panel next to entrance door
  const gbP: P2 = [entC[0] + u[0] * -1.8 + v[0] * -1.6, entC[1] + u[1] * -1.8 + v[1] * -1.6];
  b.box([gbP[0], entG + 0.8, gbP[1]], [0.95, 1.8, 0.22], PAL.glassBlock, {
    yaw: Math.atan2(u[1], u[0]),
    reach: 'near',
  });
  // Stainless steel accessibility ramp & railing
  const rA: P2 = [entC[0] + u[0] * -5.2 + v[0] * 3.0, entC[1] + u[1] * -5.2 + v[1] * 3.0];
  const rB: P2 = [entC[0] + u[0] * -1.5 + v[0] * 2.4, entC[1] + u[1] * -1.5 + v[1] * 2.4];
  b.railing([rA, rB], entG + 0.05, 0.95, PAL.steelBright);
  // Standard NUS campus monolith sign: "Kuok / Foundation House / 21 KENT RIDGE CRESCENT"
  const signPos: P2 = [entC[0] + u[0] * 2.4 + v[0] * 3.8, entC[1] + u[1] * 2.4 + v[1] * 3.8];
  nusMonolithSign(
    b,
    signPos,
    site.ground(signPos[0], signPos[1]),
    v,
    ['Kuok', 'Foundation House'],
    '21 KENT RIDGE CRESCENT',
  );
  // Lush fern bed beneath the sign
  b.planting(frameRect(signPos, u, v, -2.4, 2.4, -1.2, 1.6), { size: 0.75, density: 1.4 });
}

export default defineBuilding({
  id: 'halls-west-raffles-kuok',
  replaces: ['w241265458', ...BLOCK_IDS, 'w241265457'],
  sources: [
    '/home/ubuntu/nus-simulator-app/.audit/dossiers/halls/raffles-01.jpg: white concrete entrance porte-cochère, RAFFLES HALL 3D sign, floodlights, columns, quarry-tile floor, sloped linkway',
    '/home/ubuntu/nus-simulator-app/.audit/dossiers/halls/raffles-02.jpg: red-brown face-brick gable end, painted crimson-red lower ground band, overhanging roof eaves',
    '/home/ubuntu/nus-simulator-app/.audit/dossiers/halls/raffles-03.jpg: Block 3 3-storey courtyard elevation, cream concrete open-air corridor parapets, ribbon louvre windows, courtyard lawn & palms',
    '/home/ubuntu/nus-simulator-app/.audit/dossiers/halls/raffles-04.jpg: gable end slit windows, vertical white stair strip, open corridor balconies',
    '/home/ubuntu/nus-simulator-app/.audit/dossiers/halls/raffles-dining-01.jpg: Block 1 Dining Hall 4-bay sawtooth terracotta roof with glazed triangular clerestories, white mosaic balcony parapet, timber right corner, AC condensers, red brick driveway',
    '/home/ubuntu/nus-simulator-app/.audit/dossiers/halls/kuok-01.jpg: Kuok Foundation House 3 linked 8-storey white towers + central stair turret with terracotta-red hipped clay-tile roofs, pink-peach window hoods, square stairwell cutouts',
    '/home/ubuntu/nus-simulator-app/.audit/dossiers/halls/kuok-02.jpg: Kuok Foundation House 2024 dusty-rose ground entrance canopy, banded columns, glass-block sidelights, stainless ramp, NUS monolith sign',
    'OSM footprints w241265458, w241265455, w241265453, w241265454, w1309257814, w241265456, w241265457',
  ],
  guesses: [
    '4-bay sawtooth dining hall roof runs full depth across SE wing of Block 1 with glazed clerestories on both WSW and ENE gable ends',
    'Raffles Hall porte-cochère placed on the 11x11 m ENE driveway projection of Block 1 facing Kent Ridge Crescent service road',
    'Kuok Foundation House upper storeys kept crisp white (2006 kuok-01.jpg) above dusty-rose 2024 ground podium/canopy (kuok-02.jpg)',
    'Blocks 2, 4, 5 and 6 repeat the Block 3 red-brick + cream corridor facade vocabulary seen in raffles-03.jpg and raffles-04.jpg',
    'Interior of Dining Hall and residential blocks are closed cores',
  ],
  paving: [
    // Asphalt arrival apron directly in front of the RAFFLES HALL porte-cochère (raffles-01.jpg)
    [
      [-269, -386],
      [-245, -376],
      [-239, -364],
      [-263, -372],
    ],
  ],
  clearTrees: [
    // Keep Raffles Block 3/4 courtyard quad open lawn as in raffles-03.jpg, and keep entrance canopy & dining forecourt clear
    [
      [-370, -395],
      [-335, -405],
      [-328, -370],
      [-362, -360],
    ],
    [
      [-308, -334],
      [-248, -340],
      [-246, -388],
      [-304, -388],
    ],
  ],
  build(b, site) {
    buildCommunalAndDiningHall(b, site);
    for (const id of BLOCK_IDS) buildResidentialBlock(b, site, id);
    buildKuokFoundationHouse(b, site);

    // Courtyard palm & shrub accents in Block 3/4 lawn (raffles-03.jpg)
    const lawnPts: [number, number, number][] = [
      [-347, -383, 2.2],
      [-353, -376, 1.9],
    ];
    for (const [x, z, r] of lawnPts) {
      b.tree({ x, z, radius: r, species: 'palm', y: site.ground(x, z) });
    }
    globeLamp(b, -308, -365, site.ground(-308, -365));
    globeLamp(b, -328, -374, site.ground(-328, -374));
  },
});
