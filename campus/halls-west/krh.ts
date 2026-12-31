import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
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
  flagpole,
  frameRect,
  groundRange,
  outwardEdge,
  seatPlinth,
  strut,
  wallBox,
  wallText,
} from './kit.ts';

/**
 * Kent Ridge Hall (10 Heng Mui Keng Terrace, 2023 repainted palette):
 * Rebuilt from 2023 KartaView & student reference photos (.audit/realism/refs/kent-ridge-hall/01..11.jpg):
 * - Sign / Admin Cube (w627395978 east corner): 4-storey SALMON PINK-ORANGE (#D8A396) front with stronger
 *   terracotta-orange (#BE7C60) east return & Block A landings, full-height vibrant EMERALD-GREEN glass slot
 *   (#55938E with #296E61 emerald spandrels in crisp silver frames), twin Level 4 grey mechanical louvres,
 *   blue bold condensed "KENT RIDGE HALL" raised capitals (#2F5C8F) + hall crest, perimeter angled silver
 *   steel rooftop pergola trellis.
 * - Sweeping metallic-grey (#909BA1) & glass skylight porte-cochère canopy over red-brown brick drop-off bay,
 *   "TO SEEK, STRIVE AND EXCEL." lobby fascia, orange drop-arm barriers, red-and-white bollards, roadside
 *   cream sign board ("KENT RIDGE HALL / 10 HENG MUI KENG TERRACE"), and 3 flagpoles.
 * - West MPH Block (right of canopy): plain crisp cream wall (#E4E1DC) with a raked top edge & white angled
 *   steel rooftop trellis, orange (#BE7C60) only on its return (photo 02).
 * - Residential Blocks A-E (w455250293..w455250295): signature deep crisp white concrete frame (#E4E1DC)
 *   filled with brown timber-look slatted louvre screens (#A9785A) per room bay (tall vertical panel swapping
 *   left/right by floor + louvred balcony front & small louvred awning), open ground undercroft under a thin
 *   orange ledge, recessed beige stair bays, and heliconia/red cordyline roadside planting (photos 01, 04).
 */

const KR = {
  salmon: surf('render', '#d8a396'),
  orangeReturn: surf('render', '#be7c60'),
  frameWhite: surf('render', '#e4e1dc'),
  timberSlat: surf('louvre', '#a9785a'),
  timberShade: surf('louvre', '#8a6d62'),
  stairBeige: surf('render', '#cdbba0'),
  glassEmerald: surf('glass', '#55938e'),
  spandrelEmerald: surf('glass', '#296e61'),
  frameSilver: surf('metal', '#c9ced0'),
  signBlue: surf('sign', '#2f5c8f'),
  canopyMetal: surf('metal', '#909ba1'),
  paverRed: surf('paver', '#8c4b45'),
} as const;

const RES_BLOCKS: readonly { id: string; label: string; floors: number }[] = [
  { id: 'w455250293', label: 'KR-A', floors: 6 },
  { id: 'w455250298', label: 'KR-B', floors: 5 },
  { id: 'w455250297', label: 'KR-C', floors: 7 },
  { id: 'w455250296', label: 'KR-D', floors: 6 },
  { id: 'w455250295', label: 'KR-E', floors: 7 },
];

// Local frame on the front edge of w627395978 facing NNE toward Heng Mui Keng Terrace
const pW: P2 = [-204.7, 522.6];
const pE: P2 = [-173.8, 536.1];
const uL = Math.hypot(pE[0] - pW[0], pE[1] - pW[1]);
const u: P2 = [(pE[0] - pW[0]) / uL, (pE[1] - pW[1]) / uL];
const v: P2 = [u[1], -u[0]];
const toWorld = (du: number, dv: number): P2 => [pE[0] + u[0] * du + v[0] * dv, pE[1] + u[1] * du + v[1] * dv];
const DROP = 15.6;
const APRON: P2[] = [toWorld(-34, 0), toWorld(-4, 0), toWorld(-4, 9.5), toWorld(-34, 9.5)];

function buildEntranceAndMph(b: Builder, site: Site) {
  const P3at = (du: number, dv: number, y: number): P3 => {
    const p = toWorld(du, dv);
    return [p[0], y, p[1]];
  };

  // --- 1. 4-Storey Salmon Pink-Orange Sign / Admin Cube (photos 02, 03) ---
  const cubeW = 14.5;
  const cubeD = 18.5;
  const cubeC = toWorld(-cubeW / 2, -cubeD / 2);
  const cubeRing = frameRect(cubeC, u, v, -cubeW / 2, cubeW / 2, -cubeD / 2, cubeD / 2);
  const gCube = groundRange(site, cubeRing);
  const y0 = DROP;
  const cubeH = 14.4; // 4 storeys @ 3.6 m
  const yTop = y0 + cubeH;
  const yPar = yTop + 0.65;

  seatPlinth(b, cubeRing, gCube.min - 2.0, y0 + 0.1, PAL.plinthConcrete);
  b.prism(cubeRing, y0, yPar, KR.salmon, { top: PAL.flatDeck, reach: 'always' });

  // Stronger orange return skin on the east side facing Block A (photo 03 left)
  const [eRetA, eRetB] = outwardEdge(toWorld(0, 0), toWorld(0, -cubeD), u[0], u[1]);
  wallBox(b, eRetA, eRetB, 0.05, cubeD - 0.05, y0, yPar, -0.02, 0.09, KR.orangeReturn, 'far', false);

  const fA = toWorld(-cubeW, 0);
  const fB = toWorld(0, 0); // edgeNormal points +v (NNE toward road)

  // Horizontal score joints every storey
  for (let f = 1; f <= 3; f++) {
    const yLine = y0 + f * 3.6;
    wallBox(b, fA, fB, 0.05, cubeW - 0.05, yLine - 0.03, yLine + 0.03, 0.0, 0.06, KR.orangeReturn, 'near', false);
  }

  // Full-height vibrant EMERALD-GREEN vertical glass slot in crisp silver frame (photo 02, 03!)
  wallBox(b, fA, fB, 1.0, 3.4, y0 + 0.1, yTop - 3.3, -0.02, 0.09, KR.glassEmerald, 'far', false);
  // Deep emerald spandrel bands + silver frame bars at every floor
  for (let f = 1; f <= 3; f++) {
    const yBar = y0 + f * 3.6 - 0.55;
    wallBox(b, fA, fB, 1.02, 3.38, yBar, yBar + 0.55, 0.04, 0.12, KR.spandrelEmerald, 'mid', false);
    wallBox(b, fA, fB, 0.94, 3.46, yBar + 0.52, yBar + 0.64, 0.08, 0.16, KR.frameSilver, 'mid', false);
  }
  wallBox(b, fA, fB, 0.94, 1.08, y0 + 0.1, yTop - 3.3, 0.04, 0.15, KR.frameSilver, 'mid', false);
  wallBox(b, fA, fB, 3.32, 3.46, y0 + 0.1, yTop - 3.3, 0.04, 0.15, KR.frameSilver, 'mid', false);

  // Twin grey mechanical louvre grilles across Level 4 (photo 03, 04)
  wallBox(b, fA, fB, 1.0, 6.2, yTop - 2.9, yTop - 0.75, -0.02, 0.12, PAL.louvreGrey, 'far', false);
  wallBox(b, fA, fB, 7.2, 12.6, yTop - 2.9, yTop - 0.75, -0.02, 0.12, PAL.louvreGrey, 'far', false);

  // Single small emerald-glazed square window above "KENT RIDGE HALL" sign (photo 03)
  wallBox(b, fA, fB, 8.6, 9.5, yTop - 4.8, yTop - 3.9, -0.02, 0.09, KR.glassEmerald, 'mid', false);

  // Bold blue 3D "KENT RIDGE HALL" sign (#2F5C8F) + crest shield centered below (photo 03, 10)
  wallText(b, fA, fB, 'KENT RIDGE HALL', {
    fromLeft: 1.3,
    y: yTop - 6.3,
    height: 0.52,
    out: 0.11,
    surface: KR.signBlue,
    spacing: 1.02,
    reach: 'far',
  });
  wallBox(b, fA, fB, 8.4, 9.6, yTop - 7.8, yTop - 6.6, 0.04, 0.16, PAL.signWhite, 'mid', false);
  wallBox(b, fA, fB, 8.55, 9.45, yTop - 7.65, yTop - 6.75, 0.1, 0.2, KR.signBlue, 'near', false);

  // Right return (WNW) face of sign cube over the canopy: small vertical windows & white slatted sunshade hood
  const rA = toWorld(-cubeW, -cubeD);
  const rB = toWorld(-cubeW, 0);
  wallBox(b, rA, rB, cubeD - 6.5, cubeD - 5.6, yTop - 2.8, yTop - 1.9, -0.02, 0.08, PAL.glassDark, 'mid', false);
  wallBox(b, rA, rB, cubeD - 11.2, cubeD - 7.8, yTop - 6.5, yTop - 5.1, -0.02, 0.08, PAL.glassDark, 'mid', false);
  wallBox(b, rA, rB, cubeD - 11.5, cubeD - 7.5, yTop - 5.1, yTop - 4.9, 0.0, 1.05, KR.frameSilver, 'mid', false);

  // Perimeter angled silver-grey steel rooftop pergola trellis (photo 02, 03)
  const yPerg0 = yPar;
  const yPerg1 = yPar + 1.5;
  const pOut = 1.15;
  const pRingIn = frameRect(cubeC, u, v, -cubeW / 2 + 0.3, cubeW / 2 - 0.3, -cubeD / 2 + 0.3, cubeD / 2 - 0.3);
  const pRingOut = frameRect(cubeC, u, v, -cubeW / 2 - pOut, cubeW / 2 + pOut, -cubeD / 2 - pOut, cubeD / 2 + pOut);
  for (let i = 0; i < 4; i++) {
    const aO = pRingOut[i],
      bO = pRingOut[(i + 1) % 4];
    const aI = pRingIn[i],
      bI = pRingIn[(i + 1) % 4];
    strut(b, [aO[0], yPerg1, aO[1]], [bO[0], yPerg1, bO[1]], 0.14, 0.16, KR.frameSilver, 'far');
    strut(b, [aI[0], yPerg1 - 0.25, aI[1]], [bI[0], yPerg1 - 0.25, bI[1]], 0.14, 0.14, KR.frameSilver, 'far');
    const segs = Math.max(4, Math.round(dist2(aO, bO) / 2.2));
    for (let k = 0; k <= segs; k++) {
      const t = k / segs;
      const ox = lerp(aO[0], bO[0], t),
        oz = lerp(aO[1], bO[1], t);
      const ix = lerp(aI[0], bI[0], t),
        iz = lerp(aI[1], bI[1], t);
      if (k % 2 === 0) b.column(ix, iz, 0.06, yPerg0, yPerg1 - 0.2, KR.frameSilver, 'mid');
      strut(b, [ix, yPerg1 - 0.25, iz], [ox, yPerg1, oz], 0.08, 0.12, KR.frameSilver, 'mid');
    }
  }

  // --- 2. Sweeping Curved-Edge Metallic-Grey & Glass Porte-Cochère Canopy (photo 02) ---
  const canU0 = -32.0;
  const canU1 = -14.2;
  const canV0 = -12.0;
  const canV1 = 2.6;
  const canC = toWorld((canU0 + canU1) / 2, (canV0 + canV1) / 2);
  const yCanClear = y0 + 4.55;
  const yCanTop = yCanClear + 0.68;

  const canMain = frameRect(canC, u, v, -(canU1 - canU0) / 2, (canU1 - canU0) / 2, -(canV1 - canV0) / 2, (canV1 - canV0) / 2 - 1.4);
  b.prism(canMain, yCanClear, yCanTop, KR.canopyMetal, {
    top: PAL.flatDeck,
    bottom: PAL.soffitWarm,
    collide: false,
    reach: 'always',
  });
  const skyStrip = frameRect(
    toWorld((canU0 + canU1) / 2, canV1 - 0.8),
    u,
    v,
    -(canU1 - canU0) / 2,
    (canU1 - canU0) / 2,
    -0.65,
    0.55,
  );
  b.prism(skyStrip, yCanClear + 0.12, yCanTop - 0.06, PAL.glassSkylight, {
    bottom: PAL.glassSkylight,
    collide: false,
    occlude: false,
    reach: 'far',
  });
  const noseRing = frameRect(
    toWorld((canU0 + canU1) / 2, canV1 + 0.05),
    u,
    v,
    -(canU1 - canU0) / 2 - 0.1,
    (canU1 - canU0) / 2 + 0.1,
    -0.32,
    0.34,
  );
  b.prism(noseRing, yCanClear - 0.06, yCanTop + 0.04, KR.canopyMetal, {
    bottom: KR.canopyMetal,
    collide: false,
    occlude: false,
    reach: 'always',
  });
  for (let du = canU0 + 0.8; du <= canU1 - 0.4; du += 1.6) {
    strut(b, P3at(du, canV1 - 1.4, yCanClear + 0.25), P3at(du, canV1 - 0.1, yCanClear + 0.25), 0.1, 0.16, KR.canopyMetal, 'mid');
  }

  for (const [cu, cv] of [
    [-16.8, -1.8],
    [-24.2, -1.8],
    [-31.2, -1.8],
  ] as const) {
    const p = toWorld(cu, cv);
    const gp = site.ground(p[0], p[1]);
    b.column(p[0], p[1], 0.34, gp - 0.5, yCanClear, PAL.plinthConcrete, 'mid');
    strut(b, [p[0], gp + 0.2, p[1]], P3at(cu + 1.4, cv + 2.2, yCanClear), 0.15, 0.15, PAL.mullionDark, 'mid');
  }

  // Recessed glazed lobby + "TO SEEK, STRIVE AND EXCEL." fascia + rubble-stone planters (photo 02)
  const lobA = toWorld(-29.5, -9.8);
  const lobB = toWorld(-14.6, -9.8);
  b.glazing([lobA, lobB], {
    y0: y0 - 0.4,
    y1: yCanClear - 0.85,
    bay: 1.9,
    glass: KR.glassEmerald,
    mullion: { width: 0.07, depth: 0.08, surface: KR.frameSilver },
    transoms: [y0 + 2.2],
  });
  wallBox(b, lobA, lobB, 0, dist2(lobA, lobB), yCanClear - 0.9, yCanClear + 0.05, -0.1, 0.2, KR.frameWhite, 'mid', false);
  wallText(b, lobA, lobB, 'TO SEEK, STRIVE AND EXCEL.', {
    fromLeft: 1.4,
    y: yCanClear - 0.65,
    height: 0.38,
    out: 0.24,
    surface: PAL.signCharcoal,
    font: 'optimer_bold',
    reach: 'mid',
  });

  // Red brick drop-off bay, drop-arm barriers, red-white bollards, roadside sign board & 3 flagpoles (photo 02)
  b.prism(APRON, DROP - 0.4, DROP + 0.04, KR.paverRed, { reach: 'mid', collide: false, occlude: false });
  const gApr = DROP + 0.04;
  for (const su of [-6.0, -17.5]) {
    const bp = toWorld(su, 7.2);
    const bg = site.ground(bp[0], bp[1]);
    b.box([bp[0], bg, bp[1]], [0.34, 1.05, 0.34], PAL.barrierOrange, { yaw: Math.atan2(u[1], u[0]), reach: 'near' });
  }
  strut(b, P3at(-6.2, 7.2, gApr + 0.85), P3at(-11.4, 7.2, gApr + 0.85), 0.08, 0.1, PAL.signWhite, 'near');
  strut(b, P3at(-17.3, 7.2, gApr + 0.85), P3at(-12.2, 7.2, gApr + 0.85), 0.08, 0.1, PAL.signWhite, 'near');

  // Cream roadside sign board on two posts: "KENT RIDGE HALL / 10 HENG MUI KENG TERRACE" (photo 02 left foreground)
  const sbC = toWorld(-2.5, 9.8);
  const sbG = site.ground(sbC[0], sbC[1]);
  const [sbA, sbB] = outwardEdge(toWorld(-4.1, 9.8), toWorld(-0.9, 9.8), v[0], v[1]);
  for (const su of [-3.8, -1.2]) {
    const sp = toWorld(su, 9.8);
    b.box([sp[0], sbG - 0.2, sp[1]], [0.1, 1.5, 0.1], KR.frameWhite, { reach: 'near' });
  }
  wallBox(b, sbA, sbB, 0, 3.2, sbG + 0.55, sbG + 1.5, -0.06, 0.06, KR.frameWhite, 'near', false);
  wallText(b, sbA, sbB, 'KENT RIDGE HALL', {
    fromLeft: 0.45,
    y: sbG + 1.15,
    height: 0.18,
    out: 0.08,
    surface: PAL.signCharcoal,
    reach: 'near',
  });
  wallText(b, sbA, sbB, '10 HENG MUI KENG TERRACE', {
    fromLeft: 0.25,
    y: sbG + 0.78,
    height: 0.13,
    out: 0.08,
    surface: PAL.signCharcoal,
    reach: 'near',
  });

  // 3 tall silver flagpoles west of canopy
  [PAL.flagRed, PAL.nusBlue, PAL.flagWhite].forEach((fl, i) => {
    const fp = toWorld(-26.5 - i * 1.6, 8.2);
    flagpole(b, fp[0], fp[1], site.ground(fp[0], fp[1]), 9.5, fl, u);
  });

  // --- 3. West MPH Block right of canopy: PLAIN CREAM WALL with raked top edge & white steel trellis, orange return (photo 02!) ---
  const westRing = clean([
    [-246.9, 535.5],
    [-235.7, 514.0],
    [-212.0, 520.6],
    [-204.5, 534.5],
    [-197.5, 549.5],
    [-201.7, 551.1],
    [-204.2, 556.4],
  ]);
  const gWest = groundRange(site, westRing);
  const yW0 = gWest.min + 0.12;
  const wFloors = 4;
  const wFloorH = 3.6;
  const yWTop = yW0 + wFloors * wFloorH;
  seatPlinth(b, westRing, gWest.min - 2.0, yW0 + 0.1, PAL.plinthConcrete);
  b.storeys(westRing, { y0: yW0, floors: wFloors, floorH: wFloorH, parapet: 0.9, base: gWest.min - 2.0 }, (a, c) => {
    const n = edgeNormal(a, c);
    // East return facing the canopy is orange (#BE7C60); front facing driveway is plain blank cream (photo 02)
    if (n[0] > 0.65) {
      return { wall: KR.orangeReturn, glass: PAL.glassDark, kind: 'blank', bay: 5, sill: 1, head: 2, reveal: 0.1 };
    }
    if (n[1] < -0.45) {
      return { wall: KR.frameWhite, glass: PAL.glassDark, kind: 'blank', bay: 5, sill: 1, head: 2, reveal: 0.1 };
    }
    return {
      wall: KR.frameWhite,
      glass: KR.glassEmerald,
      kind: 'punched',
      bay: 4.2,
      open: 0.42,
      sill: 1.0,
      head: 2.5,
      reveal: 0.3,
      mullion: { width: 0.07, depth: 0.06, surface: KR.frameSilver },
    };
  });
  b.roof(westRing, yWTop, 0.9, PAL.flatDeck, KR.frameWhite);
  // Raked top white steel pergola trellis along the MPH front edge (photo 02 top right)
  const mphA: P2 = [-235.7, 514.0];
  const mphB: P2 = [-204.5, 534.5];
  const mphLen = dist2(mphA, mphB);
  const mphN = edgeNormal(mphA, mphB);
  const mN: P2 = mphN[1] < 0 ? mphN : [-mphN[0], -mphN[1]];
  strut(b, [mphA[0] + mN[0] * 1.1, yWTop + 2.3, mphA[1] + mN[1] * 1.1], [mphB[0] + mN[0] * 1.1, yWTop + 1.5, mphB[1] + mN[1] * 1.1], 0.14, 0.16, KR.frameWhite, 'far');
  for (let k = 0; k <= 8; k++) {
    const t = k / 8;
    const x = lerp(mphA[0], mphB[0], t);
    const z = lerp(mphA[1], mphB[1], t);
    const yh = lerp(yWTop + 2.3, yWTop + 1.5, t);
    if (k % 2 === 0) b.column(x, z, 0.06, yWTop + 0.8, yh - 0.15, KR.frameWhite, 'mid');
    strut(b, [x, yh - 0.2, z], [x + mN[0] * 1.1, yh, z + mN[1] * 1.1], 0.08, 0.1, KR.frameWhite, 'mid');
  }
  void mphLen;

  // Stronger orange open-air corridor landings joining sign cube to Block A (photo 03)
  const linkRing = frameRect(toWorld(2.2, -5.5), u, v, -2.5, 2.5, -3.5, 3.5);
  for (let f = 1; f <= 4; f++) {
    const yl = y0 + f * 3.45;
    b.prism(linkRing, yl - 0.3, yl, KR.orangeReturn, { bottom: PAL.soffitWarm, collide: false, occlude: false, reach: 'mid' });
  }
}

function buildResidentialBlock(b: Builder, site: Site, cfg: { id: string; label: string; floors: number }) {
  const def = site.def(cfg.id);
  const ring = clean(def.poly);
  const g = groundRange(site, ring);
  const floorH = 3.3;
  const y0 = g.min + 0.12;
  const top = y0 + cfg.floors * floorH;

  seatPlinth(b, ring, g.min - 2.0, y0 + 0.1, PAL.plinthConcrete);

  // Signature deep white concrete frame (#E4E1DC) with recessed green-tinted windows (photos 01, 04!)
  const frameRecipe: FacadeRecipe = {
    wall: KR.frameWhite,
    glass: KR.glassEmerald,
    kind: 'ribbon',
    bay: 3.8,
    sill: 0.55,
    head: 2.85,
    reveal: 0.42,
    ledge: { depth: 0.48, thick: 0.34, at: 0, surface: KR.frameWhite },
    fins: { every: 1, depth: 0.5, width: 0.34, surface: KR.frameWhite },
  };
  const blankEndRecipe: FacadeRecipe = {
    wall: KR.frameWhite,
    glass: PAL.glassDark,
    kind: 'blank',
    bay: 5,
    sill: 1,
    head: 2,
    reveal: 0.1,
  };

  // Block A keeps its blank off-white stretch right next to the sign block (photo 03)
  const BLANK = 9.5;
  const north = cfg.id === 'w455250293' ? ring.findIndex((a, i) => edgeNormal(a, ring[(i + 1) % ring.length])[1] < -0.75) : -1;
  const walls = [...ring];
  if (north >= 0) {
    const a = ring[north];
    const c = ring[(north + 1) % ring.length];
    const f = BLANK / dist2(a, c);
    walls.splice(north + 1, 0, [a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f]);
    for (const k of [1, 2, 3, 4, 5]) {
      wallBox(b, a, c, 0, BLANK, y0 + k * floorH - 0.03, y0 + k * floorH + 0.03, -0.01, 0.04, PAL.plinthConcrete, 'near', false);
    }
  }

  b.storeys(walls, { y0, floors: cfg.floors, floorH, parapet: 0.9, base: g.min - 2.0 }, (_a, _c, len) =>
    len < 12.0 ? blankEndRecipe : frameRecipe,
  );

  // Dress long room facades with the iconic BROWN TIMBER-LOOK LOUVRE SCREENS per bay (photo 01, 04!):
  // 1 tall vertical slatted panel (1.15 x 2.6 m, swapping right/left between lower & upper floors)
  // + 1 louvred balcony front (1.6 x 1.0 m) beside it + thin orange ledge above ground undercroft!
  for (let i = 0; i < walls.length; i++) {
    const a = walls[i];
    const c = walls[(i + 1) % walls.length];
    const L = dist2(a, c);
    if (L < 12.0) continue;
    const pier = 0.4;
    const usable = L - 2 * pier;
    const nBays = Math.max(1, Math.round(usable / 3.8));
    const bw = usable / nBays;
    const stairBay = nBays >= 5 ? Math.floor(nBays * 0.55) : -1;

    // Thin orange ledge above ground-level service undercroft (photo 04 bottom)
    wallBox(b, a, c, 0.1, L - 0.1, y0 + floorH - 0.12, y0 + floorH + 0.08, 0.0, 0.58, KR.orangeReturn, 'mid', false);

    for (let k = 0; k < nBays; k++) {
      const u0 = pier + k * bw + 0.22;
      const u1 = pier + (k + 1) * bw - 0.22;
      const uMid = (u0 + u1) / 2;

      if (k === stairBay) {
        // Recessed plain beige stair bay with dark slot per floor (photo 04)
        wallBox(b, a, c, u0 - 0.1, u1 + 0.1, y0 + floorH, top, -0.04, 0.12, KR.stairBeige, 'mid', false);
        for (let f = 1; f < cfg.floors; f++) {
          const yf = y0 + f * floorH;
          wallBox(b, a, c, u0 + 0.3, u1 - 0.3, yf + 1.5, yf + 2.15, 0.08, 0.18, PAL.glassDark, 'near', false);
        }
        continue;
      }

      for (let f = 1; f < cfg.floors; f++) {
        const yf = y0 + f * floorH;
        const tallOnLeft = f >= cfg.floors - 2; // swaps right on lower floors, left on top two (photo 04!)
        const t0 = tallOnLeft ? u0 : uMid + 0.06;
        const t1 = tallOnLeft ? uMid - 0.06 : u1;
        const b0 = tallOnLeft ? uMid + 0.04 : u0;
        const b1 = tallOnLeft ? u1 : uMid - 0.04;
        // Full-height brown timber louvre screen panel (1.25 x 2.6 m)
        wallBox(b, a, c, t0, t1, yf + 0.34, yf + 2.94, 0.16, 0.42, KR.timberSlat, 'near', false);
        // Louvred balcony front (1.0 m high) on Block A's prominent road/court faces (photo 01, 04)
        if (cfg.id === 'w455250293') {
          wallBox(b, a, c, b0, b1, yf + 0.34, yf + 1.32, 0.16, 0.42, KR.timberSlat, 'near', false);
        }
      }
    }
  }

  b.roof(ring, top, 0.9, PAL.flatDeck, KR.frameWhite);
  b.roofPlant(ring, top, PAL.louvreGrey);

  // Stencil "KR-A" on Block A's blank white corner wall beside the sign block (photo 03)
  if (cfg.id === 'w455250293') {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const c = ring[(i + 1) % ring.length];
      if (edgeNormal(a, c)[1] < -0.75) {
        wallText(b, a, c, 'KR-A', {
          fromLeft: dist2(a, c) - 4.0,
          y: y0 + 2.4,
          height: 0.36,
          out: 0.08,
          surface: KR.signBlue,
          reach: 'mid',
        });
        wallBox(b, a, c, 0.2, 6.5, y0 + 1.4, y0 + 1.65, 0.0, 0.9, KR.orangeReturn, 'near', false);
        break;
      }
    }
  }
}

export default defineBuilding({
  id: 'halls-west-krh',
  replaces: ['w627395978', ...RES_BLOCKS.map((x) => x.id)],
  sources: [
    '.audit/realism/refs/kent-ridge-hall/01..07.jpg (2023 KartaView): salmon pink-orange sign cube (#D8A396) with orange returns (#BE7C60), full-height emerald-green glass slot in silver frames, blue KENT RIDGE HALL sign + crest, silver rooftop pergola, plain cream MPH block with raked top white trellis, sweeping grey skylight canopy, TO SEEK STRIVE AND EXCEL lobby fascia, roadside cream board, Block A deep white frame filled with brown timber-look slatted louvre screens swapping left/right by floor, heliconia & cordyline planting',
    '.audit/realism/refs/kent-ridge-hall/08..10.jpg (private working ref): inner court timber screens, flat cream roof parapets, sign detail',
    'OSM footprints w627395978, w455250293 (Blk A, lv 6), w455250298 (Blk B, lv 5), w455250297 (Blk C, lv 7), w455250296 (Blk D, lv 6), w455250295 (Blk E, lv 7)',
  ],
  guesses: [
    'Residential Blocks B-E (mostly screened by trees in photos 07-08) repeat Block A\'s photographed deep white frame and alternating brown timber louvre screen pattern',
    'Inner court layout and back faces of MPH wing extrapolated from photographed cream-white & orange vocabulary',
  ],
  grades: [{ ring: APRON, y: DROP, falloff: 7 }],
  clearTrees: [
    // Keep KRH entrance driveway & porte-cochère clear for photo 02/03 camera
    [
      [-210, 505],
      [-155, 515],
      [-158, 540],
      [-212, 530],
    ],
  ],
  build(b, site) {
    buildEntranceAndMph(b, site);
    for (const cfg of RES_BLOCKS) buildResidentialBlock(b, site, cfg);

    // Young ornamental tree in front of sign block & continuous heliconia/red cordyline planting strip along Blk A (photos 01, 02, 04)
    b.tree({ x: -178.5, z: 530.5, radius: 2.3, species: 'ornamental', y: site.ground(-178.5, 530.5) });
    b.planting(
      clean([
        [-170, 527],
        [-138, 540],
        [-140, 544],
        [-172, 531],
      ]),
      { size: 1.15, density: 1.6 },
    );
  },
});
