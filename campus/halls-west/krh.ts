import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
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
  seatPlinth,
  slopedSlab,
  strut,
  wallBox,
  wallText,
} from './kit.ts';

/**
 * Kent Ridge Hall (10 Heng Mui Keng Terrace, reopened 2004):
 * - Entrance / Admin & MPH Block (w627395978): East corner holds the iconic 4-storey mustard-ochre
 *   entrance cube (#B38A4B) with full-height vertical green-tinted glass slot, twin Level 4 grey
 *   mechanical louvre grilles, navy-blue 3D "KENT RIDGE HALL" sign + hall crest, perimeter angled
 *   silver-grey steel rooftop pergola trellis, and sweeping curved-edge metallic-grey & glass
 *   porte-cochère canopy over a red-brick drop-off bay with "TO SEEK, STRIVE AND EXCEL" fascia text,
 *   orange drop-arm security barriers and 3 flagpoles (krh-01.jpg).
 * - Residential Blocks A-E (w455250293, w455250298, w455250297, w455250296, w455250295): 5-7 storey
 *   pale warm cream-grey concrete blocks (KR-A directly east of the ochre entrance block, linked by
 *   recessed open-air corridor landings).
 */

const RES_BLOCKS: readonly { id: string; label: string; floors: number }[] = [
  { id: 'w455250293', label: 'KR-A', floors: 6 },
  { id: 'w455250298', label: 'KR-B', floors: 5 },
  { id: 'w455250297', label: 'KR-C', floors: 7 },
  { id: 'w455250296', label: 'KR-D', floors: 6 },
  { id: 'w455250295', label: 'KR-E', floors: 7 },
];

function buildEntranceAndMph(b: Builder, site: Site) {
  // Align local frame with front edge e2: [-204.7, 522.6] -> [-173.8, 536.1] facing NNE toward Heng Mui Keng Terrace
  const pW: P2 = [-204.7, 522.6];
  const pE: P2 = [-173.8, 536.1];
  const uRaw: P2 = [pE[0] - pW[0], pE[1] - pW[1]];
  const uL = Math.hypot(uRaw[0], uRaw[1]); // 33.7 m
  const u: P2 = [uRaw[0] / uL, uRaw[1] / uL]; // ~ (0.916, 0.400) ESE along front toward Blk A
  const v: P2 = [u[1], -u[0]]; // ~ (0.400, -0.916) NNE outward toward driveway

  // Anchor origin at the east-north corner of the ochre cube (pE = [-173.8, 536.1])
  const toWorld = (du: number, dv: number): P2 => [
    pE[0] + u[0] * du + v[0] * dv,
    pE[1] + u[1] * du + v[1] * dv,
  ];
  const P3at = (du: number, dv: number, y: number): P3 => {
    const p = toWorld(du, dv);
    return [p[0], y, p[1]];
  };

  // --- 1. Iconic 4-Storey Mustard-Ochre Entrance / Admin Cube (krh-01.jpg centerpiece) ---
  // Spans east 14.5 m of w627395978 (du = -14.5 .. 0.0, dv = -18.5 .. 0.0)
  const cubeW = 14.5;
  const cubeD = 18.5;
  const cubeC = toWorld(-cubeW / 2, -cubeD / 2);
  const cubeRing = frameRect(cubeC, u, v, -cubeW / 2, cubeW / 2, -cubeD / 2, cubeD / 2);
  const gCube = groundRange(site, cubeRing);
  const y0 = 15.6; // driveway/lobby datum (~15.6-16.5 m)
  const cubeH = 15.4; // 4 generous institutional storeys (~3.85 m each)
  const yTop = y0 + cubeH;
  const yPar = yTop + 0.65;

  seatPlinth(b, cubeRing, gCube.min - 2.0, y0 + 0.1, PAL.plinthConcrete);
  b.prism(cubeRing, y0, yPar, PAL.krhOchre, { top: PAL.flatDeck, reach: 'always' });

  // Front NNE face of ochre cube (facing Heng Mui Keng Terrace driveway, left side of krh-01.jpg)
  // Edge runs from du = -cubeW -> 0 so edgeNormal points +v!
  const fA = toWorld(-cubeW, 0);
  const fB = toWorld(0, 0); // standing outside looking SSW: fB (east/Blk A side) is on LEFT, fA (west/canopy side) is on RIGHT!

  // Crisp horizontal expansion-joint score lines across ochre cube (krh-01.jpg)
  for (let f = 1; f <= 3; f++) {
    const yLine = y0 + f * 3.85;
    wallBox(b, fA, fB, 0.05, cubeW - 0.05, yLine - 0.04, yLine + 0.04, 0.0, 0.07, PAL.plinthConcrete, 'near');
  }

  // Full-height vertical green-tinted curtain-glass slot at right corner of front face (near fA, u = 1.0 .. 3.4)
  wallBox(b, fA, fB, 1.0, 3.4, y0 + 0.1, yTop - 3.7, -0.02, 0.09, PAL.glassGreen, 'far');
  // Silver frame bars dividing vertical glass slot per floor
  for (let f = 1; f <= 3; f++) {
    const yBar = y0 + f * 3.85 - 0.35;
    wallBox(b, fA, fB, 0.95, 3.45, yBar, yBar + 0.16, 0.06, 0.16, PAL.steelLight, 'mid');
  }

  // Twin wide grey horizontal mechanical louvre grilles across Level 4 (krh-01.jpg top)
  wallBox(b, fA, fB, 1.0, 6.2, yTop - 3.1, yTop - 0.85, -0.02, 0.12, PAL.louvreGrey, 'far');
  wallBox(b, fA, fB, 7.2, 12.6, yTop - 3.1, yTop - 0.85, -0.02, 0.12, PAL.louvreGrey, 'far');
  // Horizontal louvre blade ribs across both grilles
  for (let k = 0; k < 5; k++) {
    const yRib = yTop - 2.9 + k * 0.44;
    wallBox(b, fA, fB, 1.0, 6.2, yRib, yRib + 0.08, 0.1, 0.18, PAL.steelGrey, 'near');
    wallBox(b, fA, fB, 7.2, 12.6, yRib, yRib + 0.08, 0.1, 0.18, PAL.steelGrey, 'near');
  }

  // Single small square window centered above "KENT RIDGE HALL" sign (krh-01.jpg)
  wallBox(b, fA, fB, 8.6, 9.5, yTop - 5.1, yTop - 4.2, -0.02, 0.08, PAL.glassDark, 'mid');

  // Bold navy-blue 3D "KENT RIDGE HALL" letters + hall crest shield centered left of vertical glass slot (krh-01.jpg)
  wallText(b, fA, fB, 'KENT RIDGE HALL', {
    fromLeft: 1.35,
    y: yTop - 6.7,
    height: 0.45,
    out: 0.1,
    surface: PAL.signNavy,
    spacing: 1.02,
    reach: 'far',
  });
  // Hall crest shield directly beneath "KENT RIDGE HALL"
  wallBox(b, fA, fB, 8.4, 9.6, yTop - 8.2, yTop - 7.0, 0.04, 0.16, PAL.signWhite, 'mid');
  wallBox(b, fA, fB, 8.55, 9.45, yTop - 8.05, yTop - 7.15, 0.1, 0.2, PAL.signNavy, 'near');

  // Right return (WNW) face of ochre cube (above the porte-cochère canopy, du = -cubeW, dv = -cubeD..0)
  const rA = toWorld(-cubeW, -cubeD);
  const rB = toWorld(-cubeW, 0); // edgeNormal points -u (WNW toward canopy)
  // Small punched windows + projecting white horizontal sunshade awning hood at Level 3 (krh-01.jpg)
  wallBox(b, rA, rB, cubeD - 6.5, cubeD - 5.6, yTop - 3.0, yTop - 2.1, -0.02, 0.08, PAL.glassDark, 'mid');
  wallBox(b, rA, rB, cubeD - 6.5, cubeD - 5.6, yTop - 6.8, yTop - 5.9, -0.02, 0.08, PAL.glassDark, 'mid');
  wallBox(b, rA, rB, cubeD - 11.4, cubeD - 7.8, yTop - 7.0, yTop - 5.4, -0.02, 0.08, PAL.glassDark, 'mid');
  // Projecting white metal sunshade hood over the wide Level 3 window
  wallBox(b, rA, rB, cubeD - 11.7, cubeD - 7.5, yTop - 5.4, yTop - 5.2, 0.0, 1.05, PAL.steelLight, 'mid');

  // --- Iconic Perimeter Angled Silver-Grey Steel Rooftop Pergola Trellis (~1.6 m tall, krh-01.jpg) ---
  const yPerg0 = yPar;
  const yPerg1 = yPar + 1.55;
  const pOut = 1.15;
  // Corner posts + perimeter outer steel ring beam + angled transverse rafters
  const pRingIn = frameRect(cubeC, u, v, -cubeW / 2 + 0.3, cubeW / 2 - 0.3, -cubeD / 2 + 0.3, cubeD / 2 - 0.3);
  const pRingOut = frameRect(cubeC, u, v, -cubeW / 2 - pOut, cubeW / 2 + pOut, -cubeD / 2 - pOut, cubeD / 2 + pOut);
  for (let i = 0; i < 4; i++) {
    const aO = pRingOut[i],
      bO = pRingOut[(i + 1) % 4];
    const aI = pRingIn[i],
      bI = pRingIn[(i + 1) % 4];
    // Outer top edge beam + inner raised beam
    strut(b, [aO[0], yPerg1, aO[1]], [bO[0], yPerg1, bO[1]], 0.14, 0.16, PAL.steelGrey, 'far');
    strut(b, [aI[0], yPerg1 - 0.25, aI[1]], [bI[0], yPerg1 - 0.25, bI[1]], 0.14, 0.14, PAL.steelGrey, 'far');
    // Vertical support posts + projecting louvre rafters every ~2.2 m
    const segs = Math.max(4, Math.round(dist2(aO, bO) / 2.2));
    for (let k = 0; k <= segs; k++) {
      const t = k / segs;
      const ox = lerp(aO[0], bO[0], t),
        oz = lerp(aO[1], bO[1], t);
      const ix = lerp(aI[0], bI[0], t),
        iz = lerp(aI[1], bI[1], t);
      if (k % 2 === 0) b.column(ix, iz, 0.06, yPerg0, yPerg1 - 0.2, PAL.steelGrey, 'mid');
      strut(b, [ix, yPerg1 - 0.25, iz], [ox, yPerg1, oz], 0.08, 0.12, PAL.steelLight, 'mid');
    }
  }

  // --- 2. Sweeping Curved-Edge Metallic-Grey & Glass Porte-Cochère Canopy (krh-01.jpg right) ---
  // Projects westward/forward from the ochre cube over the red-brick drop-off bay (du = -32 .. -14, dv = -11 .. +2.5)
  const canU0 = -32.0;
  const canU1 = -14.2;
  const canV0 = -12.0;
  const canV1 = 2.6;
  const canC = toWorld((canU0 + canU1) / 2, (canV0 + canV1) / 2);
  const yCanClear = y0 + 4.55;
  const yCanTop = yCanClear + 0.68;

  // Main canopy flat soffit & roof deck
  const canMain = frameRect(canC, u, v, -(canU1 - canU0) / 2, (canU1 - canU0) / 2, -(canV1 - canV0) / 2, (canV1 - canV0) / 2 - 1.4);
  b.prism(canMain, yCanClear, yCanTop, PAL.steelGrey, {
    top: PAL.flatDeck,
    bottom: PAL.soffitWarm,
    reach: 'always',
  });
  // Translucent glass skylight strip along front overhang + thick rounded metallic-grey front nose fascia (krh-01.jpg)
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
  // Thick curved-profile metallic-grey front nose beam
  const noseRing = frameRect(
    toWorld((canU0 + canU1) / 2, canV1 + 0.05),
    u,
    v,
    -(canU1 - canU0) / 2 - 0.1,
    (canU1 - canU0) / 2 + 0.1,
    -0.32,
    0.34,
  );
  b.prism(noseRing, yCanClear - 0.06, yCanTop + 0.04, PAL.steelGrey, {
    bottom: PAL.steelGrey,
    collide: false,
    occlude: false,
    reach: 'always',
  });
  // Transverse steel glazing ribs across skylight strip
  for (let du = canU0 + 0.8; du <= canU1 - 0.4; du += 1.6) {
    strut(b, P3at(du, canV1 - 1.4, yCanClear + 0.25), P3at(du, canV1 - 0.1, yCanClear + 0.25), 0.1, 0.16, PAL.steelGrey, 'mid');
  }

  // Round concrete columns + angled dark steel V-struts supporting the canopy (krh-01.jpg)
  for (const [cu, cv] of [
    [-16.8, -1.8],
    [-24.2, -1.8],
    [-31.2, -1.8],
  ] as const) {
    const p = toWorld(cu, cv);
    const gp = site.ground(p[0], p[1]);
    b.column(p[0], p[1], 0.34, gp - 0.5, yCanClear, PAL.plinthConcrete, 'mid');
    // Angled steel diagonal brace strut
    strut(b, [p[0], gp + 0.2, p[1]], P3at(cu + 1.4, cv + 2.2, yCanClear), 0.16, 0.16, PAL.mullionDark, 'mid');
  }

  // Recessed glazed ground lobby behind canopy with bold "TO SEEK, STRIVE AND EXCEL" fascia lettering (krh-01.jpg)
  const lobA = toWorld(-29.5, -9.8);
  const lobB = toWorld(-14.6, -9.8); // edgeNormal points +v
  b.glazing([lobA, lobB], {
    y0: y0 - 0.4,
    y1: yCanClear - 0.85,
    bay: 1.9,
    glass: PAL.glassGreen,
    mullion: { width: 0.07, depth: 0.08, surface: PAL.steelLight },
    transoms: [y0 + 2.2],
  });
  wallBox(b, lobA, lobB, 0, dist2(lobA, lobB), yCanClear - 0.9, yCanClear + 0.05, -0.1, 0.2, PAL.krhCream, 'mid');
  wallText(b, lobA, lobB, 'TO SEEK, STRIVE AND EXCEL', {
    fromLeft: 1.6,
    y: yCanClear - 0.65,
    height: 0.38,
    out: 0.24,
    surface: PAL.signCharcoal,
    font: 'optimer_bold',
    reach: 'mid',
  });

  // Terrain-following red-terracotta brick-paved entrance drop-off apron (krh-01.jpg foreground)
  const apPts: [P2, P2, P2, P2] = [
    toWorld(-34, -9.0),
    toWorld(-4, -9.0),
    toWorld(-4, 9.5),
    toWorld(-34, 9.5),
  ];
  const midBump = site.ground(toWorld(-19, 0.2)[0], toWorld(-19, 0.2)[1]);
  const apLift = (p: P2) => Math.max(site.ground(p[0], p[1]), midBump - 0.15) + 0.35;
  const apYs: [number, number, number, number] = [
    apLift(apPts[0]),
    apLift(apPts[1]),
    apLift(apPts[2]),
    apLift(apPts[3]),
  ];
  slopedSlab(b, apPts, apYs, 0.65, PAL.redPaver, PAL.plinthConcrete, PAL.curbWhite, 'mid');
  const gApr = apLift(toWorld(-12, 7.2));

  // Twin orange drop-arm security barriers across the brick driveway (krh-01.jpg foreground)
  for (const su of [-6.0, -17.5]) {
    const bp = toWorld(su, 7.2);
    const bg = site.ground(bp[0], bp[1]);
    b.box([bp[0], bg, bp[1]], [0.34, 1.05, 0.34], PAL.barrierOrange, {
      yaw: Math.atan2(u[1], u[0]),
      reach: 'near',
    });
  }
  strut(b, P3at(-6.2, 7.2, gApr + 0.85), P3at(-11.4, 7.2, gApr + 0.85), 0.08, 0.1, PAL.signWhite, 'near');
  strut(b, P3at(-17.3, 7.2, gApr + 0.85), P3at(-12.2, 7.2, gApr + 0.85), 0.08, 0.1, PAL.signWhite, 'near');

  // 3 tall silver flagpoles on the grassy kerb to the right (west) of the canopy (krh-01.jpg right)
  const flagCols = [PAL.flagRed, PAL.nusBlue, PAL.flagWhite] as const;
  flagCols.forEach((fl, i) => {
    const fp = toWorld(-26.5 - i * 1.6, 8.2);
    flagpole(b, fp[0], fp[1], site.ground(fp[0], fp[1]), 9.5, fl, u);
  });

  // --- 3. West MPH / Dining Wing of w627395978 (set back behind the glazed drop-off lobby & canopy) ---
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
  const wFloorH = 3.8;
  seatPlinth(b, westRing, gWest.min - 2.0, yW0 + 0.1, PAL.plinthConcrete);
  b.storeys(
    westRing,
    { y0: yW0, floors: wFloors, floorH: wFloorH, parapet: 0.85, base: gWest.min - 2.0 },
    {
      wall: PAL.krhCream,
      glass: PAL.glassGreen,
      kind: 'punched',
      bay: 3.8,
      open: 0.54,
      sill: 0.9,
      head: 2.6,
      reveal: 0.35,
      spandrel: PAL.krhOchre,
      ledge: { depth: 0.4, thick: 0.18, at: 2.65, surface: PAL.steelLight },
      mullion: { width: 0.07, depth: 0.06, surface: PAL.steelLight },
    },
  );
  b.roof(westRing, yW0 + wFloors * wFloorH, 0.85, PAL.flatDeck, PAL.krhOchre);

  // Recessed open-air corridor landings joining ochre cube seamlessly to Block A (KR-A) on the east (krh-01.jpg left)
  const linkRing = frameRect(toWorld(2.2, -5.5), u, v, -2.5, 2.5, -3.5, 3.5);
  for (let f = 1; f <= 4; f++) {
    const yl = y0 + f * 3.6;
    b.prism(linkRing, yl - 0.28, yl, PAL.krhOchre, { bottom: PAL.soffitWarm, reach: 'mid', occlude: false });
  }
}

function buildResidentialBlock(b: Builder, site: Site, cfg: { id: string; label: string; floors: number }) {
  const def = site.def(cfg.id);
  const ring = clean(def.poly);
  const g = groundRange(site, ring);
  const floorH = 3.45;
  const y0 = g.min + 0.12;
  const top = y0 + cfg.floors * floorH;

  seatPlinth(b, ring, g.min - 2.0, y0 + 0.1, PAL.plinthConcrete);

  const windowRecipe: FacadeRecipe = {
    wall: PAL.krhCream,
    glass: PAL.glassDark,
    kind: 'punched',
    bay: 3.3,
    open: 0.56,
    sill: 0.9,
    head: 2.5,
    reveal: 0.32,
    ledge: { depth: 0.42, thick: 0.16, at: 2.55, surface: PAL.krhCream },
    mullion: { width: 0.06, depth: 0.05, surface: PAL.steelLight },
  };
  const blankEndRecipe: FacadeRecipe = {
    wall: PAL.krhCream,
    glass: PAL.glassDark,
    kind: 'blank',
    bay: 5,
    sill: 1,
    head: 2,
    reveal: 0.1,
  };

  // Only the stretch of Block A beside the ochre cube is in krh-01.jpg, and that stretch is blank with a score line at each
  // second floor; the rest of the wall repeats the residential bays.
  const BLANK = 10;
  const north = cfg.id === 'w455250293' ? ring.findIndex((a, i) => edgeNormal(a, ring[(i + 1) % ring.length])[1] < -0.75) : -1;
  const walls = [...ring];
  if (north >= 0) {
    const a = ring[north],
      c = ring[(north + 1) % ring.length],
      f = BLANK / dist2(a, c);
    walls.splice(north + 1, 0, [a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f]);
    for (const k of [1, 2, 3, 4, 5]) wallBox(b, a, c, 0, BLANK, y0 + k * floorH - 0.03, y0 + k * floorH + 0.03, -0.01, 0.02, PAL.plinthConcrete, 'near');
  }
  b.storeys(walls, { y0, floors: cfg.floors, floorH, parapet: 0.9, base: g.min - 2.0 }, (_a, _c, len) => {
    if (len < 12.5) return blankEndRecipe;
    return windowRecipe;
  });

  b.roof(ring, top, 0.9, PAL.flatDeck, PAL.krhCream);
  b.roofPlant(ring, top, PAL.louvreGrey);

  // Stencil "KR-A" at ground level on Block A's north-facing wall as seen on far left of krh-01.jpg
  if (cfg.id === 'w455250293') {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        c = ring[(i + 1) % ring.length];
      if (edgeNormal(a, c)[1] < -0.75) {
        wallText(b, a, c, 'KR-A', {
          fromLeft: dist2(a, c) - 4.2,
          y: y0 + 2.4,
          height: 0.36,
          out: 0.08,
          surface: PAL.signCharcoal,
          reach: 'mid',
        });
        // Small ground-level canopy ledge below KR-A (krh-01.jpg far left)
        wallBox(b, a, c, 0.2, 6.5, y0 + 1.4, y0 + 1.65, 0.0, 0.9, PAL.krhOchre, 'near');
        break;
      }
    }
  }
}

export default defineBuilding({
  id: 'halls-west-krh',
  replaces: ['w627395978', ...RES_BLOCKS.map((x) => x.id)],
  sources: [
    '/home/ubuntu/nus-simulator-app/.audit/dossiers/halls/krh-01.jpg: 4-storey mustard-ochre entrance cube (#B38A4B), vertical green glass slot, twin L4 grey mechanical louvres, navy 3D KENT RIDGE HALL sign + crest, perimeter angled silver steel rooftop pergola trellis, curved-edge metallic-grey & glass porte-cochère canopy on round columns & angled struts, TO SEEK STRIVE AND EXCEL lobby fascia, red-brick drop-off bay, orange drop-arm barriers, 3 flagpoles, adjacent pale cream-grey Block A (KR-A) linked by open corridor slabs',
    'OSM footprints w627395978, w455250293 (Blk A, lv 6), w455250298 (Blk B, lv 5), w455250297 (Blk C, lv 7), w455250296 (Blk D, lv 6), w455250295 (Blk E, lv 7)',
  ],
  guesses: [
    'Ochre entrance cube placed on the east corner of w627395978 immediately adjacent to Block A (KR-A) matching krh-01.jpg and Heng Mui Keng Terrace driveway geometry',
    'West wing of w627395978 (MPH/dining hall) and residential Blocks B-E window faces extrapolate the cream-grey + ochre concrete vocabulary from krh-01.jpg',
    '2006 mustard-ochre and pale cream-grey paint scheme retained as documented',
  ],
  clearTrees: [
    // Keep KRH entrance driveway & porte-cochère clear for krh-01.jpg camera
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

    // Young ornamental tree in front of ochre wall & trimmed hedge beside Blk A (krh-01.jpg)
    b.tree({ x: -178.5, z: 530.5, radius: 2.3, species: 'ornamental', y: site.ground(-178.5, 530.5) });
    b.planting(
      clean([
        [-167, 531],
        [-158, 534],
        [-159, 537],
        [-168, 534],
      ]),
      { size: 0.9, density: 1.5 },
    );
  },
});
