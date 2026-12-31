import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  spline,
  surf,
  type Builder,
  type FacadeRecipe,
  type P2,
  type P3,
  type Site,
} from '../../bake/builder.ts';
import {
  PAL,
  flagpole,
  frameRect,
  globeLamp,
  groundRange,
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
 * Eusoff Hall (10 Kent Ridge Drive):
 * Rebuilt from 2023 KartaView, 2006 Flickr & Wikimedia photos (.audit/realism/refs/eusoff-hall/01..13.jpg):
 * - Signature Gabled Entrance Porch at x=-698, z=302 facing ENE over the arrival drive loop:
 *   big terracotta-maroon tiled gable (~9.4 m wide, ~8.5 m to ridge), white curved arched front beam
 *   carrying dark serif "EUSOFF HALL" capitals, dark-green curved steel ceiling braces under a pale vaulted
 *   soffit, fat round pale columns (0.7 m dia) set clear of the drive loop, plus adjacent white vertical-fin
 *   screen wall (12 white fins in front of a deep crimson wall) and 4 arrival-yard flagpoles (photos 01, 04, 10).
 * - Blocks A (w142219217), B & C (w142219214), D (w142219212), E (w142219213):
 *   4-storey darker brown-red face-brick wings (#9C5442) horizontally banded by thick warm-cream concrete
 *   slabs (#E2D8C4), window pairs split by projecting cream vertical fins (0.35 m wide), ground-floor
 *   teal-green louvre windows, open zigzag end stairways with chunky sloping cream concrete parapets and
 *   bright green 5-bar tubular railings (photo 02), and gabled terracotta-maroon tiled roofs with deep
 *   crimson-red fascia boards (#7E2B2E) and brick ridge upstands.
 * - Central courtyard sweeping curved red-quarry-tile ramp with cream mosaic parapet and twin green rails (photo 11).
 */

const EH = {
  brick: surf('brick', '#9c5442'),
  brickShade: surf('brick', '#7d4238'),
  cream: surf('render', '#e2d8c4'),
  tile: surf('rooftile', '#9a4b3e'),
  fasciaRed: surf('paint', '#7e2b2e'),
  railGreen: surf('metal', '#2f8c79'),
  braceGreen: surf('metal', '#1e4b3a'),
  colWhite: surf('concrete', '#c9cdd6'),
  quarryTile: surf('paver', '#9a5a48'),
  louvreGreen: surf('louvre', '#2f8c79'),
} as const;

const BLOCK_IDS = ['w142219217', 'w142219214', 'w142219212', 'w142219213'] as const;

/** Build an open zigzag end staircase with grounded posts, vertical-edged sloping cream parapets & green railings (photo 02). */
function addZigzagEndStair(b: Builder, site: Site, a: P2, c: P2, y0: number, floors: number, floorH: number) {
  const len = dist2(a, c);
  const n = edgeNormal(a, c);
  const t: P2 = [(c[0] - a[0]) / len, (c[1] - a[1]) / len];
  const u0 = 0.6;
  const u1 = Math.min(len - 0.6, 8.2);
  const depth = 2.6;
  const yTop = y0 + floors * floorH;
  const pAt = (u: number, d: number, y: number): P3 => [
    a[0] + t[0] * u + n[0] * d,
    y,
    a[1] + t[1] * u + n[1] * d,
  ];
  const p2At = (u: number, d: number): P2 => [a[0] + t[0] * u + n[0] * d, a[1] + t[1] * u + n[1] * d];

  // Outer structural white concrete frame posts grounded into terrain so nothing floats on steep slopes
  for (const su of [u0, u1]) {
    const colP = p2At(su, depth);
    const cg = site.ground(colP[0], colP[1]);
    const yBot = Math.min(y0 - 0.6, cg - 1.0);
    b.box([colP[0], yBot, colP[1]], [0.42, Math.max(1.0, yTop - yBot + 0.5), 0.42], EH.cream, {
      yaw: Math.atan2(t[1], t[0]),
      reach: 'far',
      collide: false,
    });
  }

  // Zigzag floor landings + vertical-edged sloping concrete stair parapets + bright green tubular rails (photo 02)
  for (let f = 0; f < floors; f++) {
    const yFloor = y0 + f * floorH;
    const yNext = yFloor + floorH;
    const landU0 = f % 2 === 0 ? u0 : u1 - 1.9;
    const landU1 = f % 2 === 0 ? u0 + 1.9 : u1;
    wallBox(b, a, c, landU0, landU1, yFloor - 0.15, yFloor + 0.95, depth - 0.25, depth + 0.1, EH.cream, 'mid', false);
    if (f < floors - 1) {
      const lo = f % 2 === 0 ? u0 + 1.75 : u1 - 1.75;
      const hi = f % 2 === 0 ? u1 - 0.2 : u0 + 0.2;
      slopedSlab(
        b,
        [p2At(lo, depth - 0.24), p2At(hi, depth - 0.24), p2At(hi, depth + 0.08), p2At(lo, depth + 0.08)],
        [yFloor + 0.95, yNext + 0.95, yNext + 0.95, yFloor + 0.95],
        0.92,
        EH.cream,
        EH.cream,
        EH.cream,
        'far',
      );
      strut(b, pAt(lo, depth - 0.02, yFloor + 1.15), pAt(hi, depth - 0.02, yNext + 1.15), 0.06, 0.06, EH.railGreen, 'mid');
      strut(b, pAt(lo, depth - 0.02, yFloor + 1.48), pAt(hi, depth - 0.02, yNext + 1.48), 0.07, 0.07, EH.railGreen, 'mid');
    }
    strut(b, pAt(landU0 + 0.1, depth - 0.02, yFloor + 1.3), pAt(landU1 - 0.1, depth - 0.02, yFloor + 1.3), 0.07, 0.07, EH.railGreen, 'mid');
  }

  // Sloping cream cap beam crowning the open stair tower (photo 02 top)
  slopedSlab(
    b,
    [p2At(u0 - 0.1, depth - 0.25), p2At(u1 + 0.1, depth - 0.25), p2At(u1 + 0.1, depth + 0.12), p2At(u0 - 0.1, depth + 0.12)],
    [yTop + 0.2, yTop + 1.3, yTop + 1.3, yTop + 0.2],
    0.75,
    EH.cream,
    EH.cream,
    EH.cream,
    'far',
  );
}

function buildEusoffBlock(b: Builder, site: Site, id: string) {
  const def = site.def(id);
  const ring = clean(def.poly);
  const g = groundRange(site, ring);
  const floors = 4;
  const floorH = 3.2;
  const y0 = g.min + 0.12;
  const top = y0 + floors * floorH;

  seatPlinth(b, ring, g.min - 2.0, y0 + 0.1, EH.brickShade);

  // Ground floor (L1): brown-red face brick, teal-green louvre windows split by cream vertical fins, thick cream band
  const groundRecipe: FacadeRecipe = {
    wall: EH.brick,
    glass: EH.louvreGreen,
    kind: 'punched',
    bay: 4.0,
    open: 0.68,
    sill: 0.65,
    head: 2.35,
    reveal: 0.22,
    ledge: { depth: 0.44, thick: 0.54, at: 2.85, surface: EH.cream },
    fins: { every: 1, depth: 0.3, width: 0.34, surface: EH.cream },
  };
  // Upper storeys (L2-L4): brown-red face brick, window pairs split by projecting cream vertical fins (photo 06, 11)
  const upperRecipe: FacadeRecipe = {
    wall: EH.brick,
    glass: PAL.glassGreen,
    kind: 'punched',
    bay: 4.0,
    open: 0.68,
    sill: 0.9,
    head: 2.4,
    reveal: 0.24,
    ledge: { depth: 0.44, thick: 0.54, at: 2.85, surface: EH.cream },
    fins: { every: 1, depth: 0.3, width: 0.34, surface: EH.cream },
  };
  const endWallRecipe: FacadeRecipe = {
    wall: EH.brick,
    glass: PAL.glassDark,
    kind: 'punched',
    bay: 5.5,
    open: 0.24,
    sill: 1.05,
    head: 2.25,
    reveal: 0.24,
    ledge: { depth: 0.36, thick: 0.48, at: 2.85, surface: EH.cream },
    mullion: { width: 0.07, depth: 0.05, surface: PAL.mullionWhite },
  };

  b.storeys(ring, { y0, floors: 1, floorH, base: g.min - 2.0 }, (_a, _c, len) =>
    len < 10.5 ? endWallRecipe : groundRecipe,
  );
  b.storeys(ring, { y0: y0 + floorH, floors: floors - 1, floorH }, (_a, _c, len) =>
    len < 10.5 ? endWallRecipe : upperRecipe,
  );

  // Add open zigzag end stairs on Block E's north arrival-yard end (photo 02) and courtyard-facing stair ends (photo 11)
  const courtC: P2 = [-712, 355];
  let stairCount = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const c = ring[(i + 1) % ring.length];
    const len = dist2(a, c);
    if (len < 6.0 || len > 15.5) continue;
    const mid: P2 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
    const n = edgeNormal(a, c);
    const facesArrival = id === 'w142219213' && n[1] < -0.5;
    const facesCourt = n[0] * (courtC[0] - mid[0]) + n[1] * (courtC[1] - mid[1]) > 0;
    if ((facesArrival || facesCourt) && stairCount < 2) {
      stairCount++;
      addZigzagEndStair(b, site, a, c, y0, floors, floorH);
    }
  }

  // Steeply pitched terracotta-maroon tiled gable roof with bold deep crimson-red fascia board (#7E2B2E)
  polyTiledRoof(b, ring, top, {
    tile: EH.tile,
    fascia: EH.fasciaRed,
    soffit: EH.cream,
    overhang: 0.78,
    fasciaH: 0.42,
    pitch: 0.46,
    maxRise: 3.7,
  });
}

/**
 * Hero Entrance Porch at x=-698, z=302 facing ENE toward the arrival yard (photos 01, 04, 10):
 * big tiled gable (~9.4 m wide, ~8.5 m to ridge), white curved arched front beam with "EUSOFF HALL",
 * dark-green curved steel braces under vaulted pale ceiling, fat round white columns clear of road loop,
 * plus adjacent white vertical-fin screen wall over deep crimson brick, palm island & 4 flagpoles.
 */
function buildEntrancePorchAndArrival(b: Builder, site: Site) {
  // Porch centered at [-698.0, 302.0]; u runs WSW (deep into porch, ridge axis), v runs NNW (width)
  // Front faces ENE (+f = [0.89, -0.45]) toward the arrival yard (-689.5, 304.7)!
  const center: P2 = [-698.5, 303.2];
  const fDir: P2 = [0.89, -0.45]; // outward ENE toward arrival yard
  const wDir: P2 = [fDir[1], -fDir[0]]; // right-to-left across porch width (NNW-SSE)
  const pt = (df: number, dw: number): P2 => [
    center[0] + fDir[0] * df + wDir[0] * dw,
    center[1] + fDir[1] * df + wDir[1] * dw,
  ];
  const p3 = (df: number, dw: number, y: number): P3 => {
    const p = pt(df, dw);
    return [p[0], y, p[1]];
  };

  const gC = site.ground(center[0], center[1]);
  const yFloor = gC + 0.08;
  const yEave = yFloor + 4.9;
  const yRidge = yFloor + 8.5;
  const halfF = 4.6; // 9.2 m deep
  const halfW = 4.8; // 9.6 m wide

  // Red quarry-tile lobby apron under the rear half of the porch (photo 01)
  b.prism(frameRect(center, fDir, wDir, -halfF - 1.5, 1.5, -halfW, halfW), gC - 1.2, yFloor, EH.cream, {
    top: EH.quarryTile,
    reach: 'far',
    collide: false,
    occlude: false,
  });

  // Fat round pale columns (0.7 m dia -> r = 0.35 m) positioned on the outer sides, clear of the drive loop (photo 01, 10)
  for (const df of [-halfF + 0.6, 0.2, halfF - 0.6]) {
    for (const dw of [-halfW + 0.55, halfW - 0.55]) {
      const cp = pt(df, dw);
      const cg = site.ground(cp[0], cp[1]);
      b.column(cp[0], cp[1], 0.34, cg - 0.5, yEave, EH.colWhite, 'far');
    }
  }

  // Deep side edge fascia beams connecting columns
  for (const s of [-1, 1]) {
    const beamRing = frameRect(center, fDir, wDir, -halfF - 0.5, halfF + 0.5, s * (halfW - 0.35) - 0.32, s * (halfW - 0.35) + 0.32);
    b.prism(beamRing, yEave - 0.55, yEave + 0.05, EH.cream, {
      bottom: EH.cream,
      collide: false,
      occlude: false,
      reach: 'far',
    });
  }

  // Big pitched terracotta-maroon gable roof over the entrance porch (photos 01, 10)
  pitchedRectRoof(b, center, fDir, halfF, halfW, yEave, yRidge - yEave, {
    tile: EH.tile,
    gableWall: EH.cream,
    fascia: EH.fasciaRed,
    soffit: EH.cream,
    hip: false,
    overhang: 0.75,
    fasciaH: 0.36,
  });

  // Curved white arched front beam + dark-green curved steel ceiling braces inside the vaulted porch (photos 01, 10!)
  const archSegs = 6;
  for (const df of [-halfF + 1.0, 0.0, halfF - 0.2]) {
    const isFront = df > 1.0;
    const surfUse = isFront ? EH.cream : EH.braceGreen;
    const bw = isFront ? 0.38 : 0.16;
    const bd = isFront ? 0.52 : 0.22;
    for (let k = 0; k < archSegs; k++) {
      const t0 = -1 + (2 * k) / archSegs;
      const t1 = -1 + (2 * (k + 1)) / archSegs;
      const yA = yEave - 0.1 + 1.55 * (1 - t0 * t0);
      const yB = yEave - 0.1 + 1.55 * (1 - t1 * t1);
      strut(b, p3(df, t0 * (halfW - 0.4), yA), p3(df, t1 * (halfW - 0.4), yB), bw, bd, surfUse, 'far');
    }
  }

  // Dark serif "EUSOFF HALL" capitals across the front gable arch beam (photo 10)
  const [fA, fB] = outwardEdge(pt(halfF + 0.55, -halfW), pt(halfF + 0.55, halfW), fDir[0], fDir[1]);
  wallText(b, fA, fB, 'EUSOFF HALL', {
    fromLeft: 2.3,
    y: yEave + 1.15,
    height: 0.45,
    out: 0.16,
    surface: PAL.signCharcoal,
    font: 'optimer_bold',
    reach: 'far',
  });

  // Adjacent white vertical-fin screen wall (12 white fins in front of deep crimson wall, photo 01 right / 04)
  const finWallC = pt(-3.5, -halfW - 4.8);
  const fwG = site.ground(finWallC[0], finWallC[1]);
  const fwRing = frameRect(finWallC, fDir, wDir, -1.8, 1.8, -4.4, 4.4);
  b.prism(fwRing, fwG - 0.6, fwG + 3.4, EH.fasciaRed, { top: EH.cream, reach: 'mid', collide: false });
  const [fwA, fwB] = outwardEdge(
    [finWallC[0] + fDir[0] * 1.8 - wDir[0] * 4.4, finWallC[1] + fDir[1] * 1.8 - wDir[1] * 4.4],
    [finWallC[0] + fDir[0] * 1.8 + wDir[0] * 4.4, finWallC[1] + fDir[1] * 1.8 + wDir[1] * 4.4],
    fDir[0],
    fDir[1],
  );
  for (let i = 0; i < 12; i++) {
    const u0 = 0.25 + i * 0.7;
    wallBox(b, fwA, fwB, u0, u0 + 0.24, fwG + 0.1, fwG + 3.3, 0.0, 0.35, EH.cream, 'mid', false);
  }
  // Curved cream balcony parapet above the fin screen (photo 01 right)
  b.prism(frameRect(finWallC, fDir, wDir, -1.9, 2.2, -4.5, 4.5), fwG + 3.35, fwG + 4.35, EH.cream, {
    reach: 'mid',
    collide: false,
    occlude: false,
  });

  // 4 silver flagpoles on the arrival yard grass bank by Kent Ridge Drive (photo 05)
  const flagSurfs = [PAL.flagRed, PAL.nusOrange, PAL.nusBlue, PAL.flagWhite] as const;
  flagSurfs.forEach((fl, i) => {
    const fx = -671.0 - i * 1.8;
    const fz = 292.5 + i * 0.9;
    flagpole(b, fx, fz, site.ground(fx, fz), 9.0, fl, fDir);
  });

  // Dense areca palm clump on island beside the porch (photos 04, 10)
  const isl = pt(2.2, -halfW - 1.5);
  b.tree({ x: isl[0], z: isl[1], y: site.ground(isl[0], isl[1]), radius: 2.3, species: 'palm' });
}

/**
 * Sweeping curved elevated concrete walkway & stepped red-quarry-tile ramp with cream mosaic parapet
 * and bright green tubular railings in the central courtyard between Blocks B/C, D and E (photo 11).
 */
function buildCourtyardCurvedWalkways(b: Builder, site: Site) {
  const curvePts = spline(
    [
      [-725.5, 357.5],
      [-718.5, 355.0],
      [-711.5, 354.5],
      [-706.5, 358.5],
      [-702.5, 366.5],
    ],
    4,
  );

  const width = 3.1;
  const halfW = width / 2;
  const nSeg = curvePts.length - 1;
  const yStart = site.ground(-725.5, 357.5) + 0.6;
  const yEnd = site.ground(-702.5, 366.5) + 2.4;

  for (let i = 0; i < nSeg; i++) {
    const a = curvePts[i];
    const c = curvePts[i + 1];
    const n = edgeNormal(a, c);
    const y0 = lerp(yStart, yEnd, i / nSeg);
    const y1 = lerp(yStart, yEnd, (i + 1) / nSeg);

    const aL: P2 = [a[0] + n[0] * halfW, a[1] + n[1] * halfW];
    const aR: P2 = [a[0] - n[0] * halfW, a[1] - n[1] * halfW];
    const cL: P2 = [c[0] + n[0] * halfW, c[1] + n[1] * halfW];
    const cR: P2 = [c[0] - n[0] * halfW, c[1] - n[1] * halfW];

    // Sloped red quarry-tile walkway slab with deep cream mosaic side fascia (photo 11)
    slopedSlab(b, [aL, cL, cR, aR], [y0, y1, y1, y0], 0.95, EH.quarryTile, PAL.soffitLight, EH.cream, 'far');
    b.floor([aL, cL, cR, aR], (y0 + y1) / 2);

    if (i % 3 === 1) {
      const gx = site.ground(a[0], a[1]);
      if (y0 - 0.9 > gx) {
        b.column(a[0], a[1], 0.28, gx - 0.4, y0 - 0.85, EH.cream, 'mid');
      }
    }

    // 3D tubular green rails along both sides using strut() — zero z-fighting!
    for (const [p0, p1] of [
      [aL, cL],
      [aR, cR],
    ] as [P2, P2][]) {
      b.column(p0[0], p0[1], 0.035, y0, y0 + 1.05, EH.railGreen, 'near');
      for (const frac of [0.55, 1.0]) {
        const dy = 1.05 * frac;
        const r = frac === 1.0 ? 0.07 : 0.05;
        strut(b, [p0[0], y0 + dy, p0[1]], [p1[0], y1 + dy, p1[1]], r, r, EH.railGreen, 'mid');
      }
    }
  }

  // Secondary branch connecting curved walkway down to Block E courtyard lawn
  const brA: P2 = [-709.0, 355.0];
  const brB: P2 = [-704.5, 348.5];
  const yBr0 = lerp(yStart, yEnd, 0.55);
  const yBr1 = site.ground(brB[0], brB[1]) + 0.12;
  const brHigh = Math.max(yBr0, yBr1);
  const brLow = Math.min(yBr0, yBr1);
  if (brHigh > brLow + 0.25) {
    b.stairs(yBr0 > yBr1 ? brB : brA, yBr0 > yBr1 ? brA : brB, 2.4, brLow, brHigh, EH.quarryTile);
    const bg = site.ground(brA[0], brA[1]);
    if (yBr0 > bg + 0.4) b.column(brA[0], brA[1], 0.26, bg - 0.4, yBr0, EH.cream, 'mid');
  }

  // Uphill Kent Ridge Drive entry ramp parapet with cream mosaic & twin green rails (photo 02, 03)
  const upA: P2 = [-676.0, 312.0];
  const upB: P2 = [-683.0, 323.5];
  const yUpHigh = site.ground(upA[0], upA[1]) + 0.1;
  const yUpLow = Math.min(yUpHigh - 0.8, site.ground(upB[0], upB[1]) + 0.1);
  const uRamp: P2 = [upB[0] - upA[0], upB[1] - upA[1]];
  const uRL = Math.hypot(uRamp[0], uRamp[1]);
  const ur: P2 = [uRamp[0] / uRL, uRamp[1] / uRL];
  const vr: P2 = [-ur[1], ur[0]];
  const rp = (a: P2, s: number): P2 => [a[0] + vr[0] * s, a[1] + vr[1] * s];
  slopedSlab(
    b,
    [rp(upA, -2.4), rp(upB, -2.4), rp(upB, 2.4), rp(upA, 2.4)],
    [yUpHigh, yUpLow, yUpLow, yUpHigh],
    0.55,
    PAL.greyPaver,
    PAL.plinthConcrete,
    EH.cream,
    'mid',
  );
  b.railing([rp(upA, -2.2), rp(upB, -2.2)], (yUpHigh + yUpLow) / 2, 1.0, EH.railGreen);
  b.railing([rp(upA, 2.2), rp(upB, 2.2)], (yUpHigh + yUpLow) / 2, 1.0, EH.railGreen);

  // Tall dark hedge along Kent Ridge Drive & courtyard white globe lamps (photos 08, 11)
  b.planting(
    clean([
      [-698, 314],
      [-679, 307],
      [-677, 312],
      [-696, 319],
    ]),
    { size: 1.6, density: 1.4 },
  );
  globeLamp(b, -687, 315, site.ground(-687, 315), 3.6);
  globeLamp(b, -709, 380, site.ground(-709, 380), 3.0);
  globeLamp(b, -695, 378, site.ground(-695, 378), 3.0);
}

export default defineBuilding({
  id: 'halls-west-eusoff',
  replaces: [...BLOCK_IDS],
  replacesRoads: ['w142219256', 'w142219257'],
  sources: [
    '.audit/realism/refs/eusoff-hall/01..09.jpg (2023 KartaView): gabled entrance porch with vaulted soffit, dark-green curved braces & fat columns, white vertical-fin screen wall over dark red wall, Block E open zigzag cream concrete end stair with green 5-bar rails, darker brown-red brick + warm cream bands, window groups split by cream vertical fins, 4 arrival-yard flagpoles',
    '.audit/realism/refs/eusoff-hall/10.jpg (private working ref): entrance gable with curved white arch beam carrying dark serif EUSOFF HALL capitals',
    '.audit/realism/refs/eusoff-hall/11..13.jpg (Wikimedia Commons): courtyard 4-storey brick & cream slab blocks, ground-floor teal louvre windows, sweeping curved red-quarry-tile elevated walkway with cream parapet and green rails',
    'OSM footprints w142219217 (Block A), w142219214 (Block B and C), w142219212 (Block D), w142219213 (Block E)',
  ],
  guesses: [
    'Entrance porch footprint (9.6 x 9.2 m) and 8.5 m ridge height scaled from reference photos 01 & 10 over the arrival loop at (-698.5, 303.2)',
    'Dining hall front, Block A inner court, and south faces below the hedge line repeat the photographed brown-red brick, cream vertical-fin window pairs, and crimson-fascia roof vocabulary',
    'Temporary 65/35 anniversary banner in 2023 photo 01.jpg omitted',
  ],
  clearTrees: [
    // Keep central courtyard lawn and arrival porch loop clear of stray world trees
    [
      [-734, 340],
      [-696, 338],
      [-694, 392],
      [-732, 394],
    ],
    [
      [-706, 294],
      [-684, 294],
      [-684, 314],
      [-706, 314],
    ],
  ],
  build(b, site) {
    for (const id of BLOCK_IDS) buildEusoffBlock(b, site, id);
    buildEntrancePorchAndArrival(b, site);
    buildCourtyardCurvedWalkways(b, site);

    // Signature leaning courtyard ornamental tree beside Block D lawn (photo 11)
    b.tree({ x: -707, z: 365, radius: 3.4, species: 'broadleaf', y: site.ground(-707, 365) });
  },
});
