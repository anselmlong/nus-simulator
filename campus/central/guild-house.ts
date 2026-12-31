import { clean, defineBuilding, dist2, edgeNormal, offset, surf, type Builder, type P2, type P3, type Site } from '../../bake/builder.ts';
import { Draft, Frame, sheet, strut, wall } from './kit.ts';

/**
 * Kent Ridge Guild House (NUSS, 9 Kent Ridge Drive) — main block (w858981035) + extension (w54619694)
 * + covered link walkway to Shaw Foundation Alumni House (w142086195).
 *
 * Rebuilt from .audit/realism/refs/kent-ridge-guild-house/01.jpg..06.jpg (2023):
 * - 01.jpg, 04.jpg (south-east front): dramatic huge thin folded cantilevered roof plane projecting ~6 m
 *   and soaring upward to a sharp beak at the SE corner, with ribbed grey-beige board soffit (#a59c93) &
 *   crisp 0.4 m white fascia edge; white wall left fronted by a sloped-top ribbed grey-pink concrete stair/
 *   sign wall (#a79c97) carrying silver `NUSS` + `The Graduate Club` lettering and a large dark round urn on
 *   a stone ledge; beside it 5 m tall dark blue-green glass (#2b4a52) with horizontal louvres; long flat
 *   white covered walkway on slim posts linking cleanly to Shaw Foundation Alumni House.
 * - 03.jpg (Kent Ridge Drive corner): grass mound under raintrees with a dark charcoal/black sign wall
 *   bearing white lettering `Kent Ridge Guild House / National University of Singapore Society`.
 * - 05.jpg (north Computing Drive side): long 3.5–4 m grey-white retaining wall (#c6c6c2) with recessed
 *   square vent grilles, behind it a row of slanting white columns under a thin flat roof, palms & dark-green
 *   roadside rail (#2f5e4a).
 * - 06.jpg (east pool terrace): bright blue swimming pool deck with red parasols toward Computing Drive.
 */

const MAIN_ID = 'w858981035';
const EXT_ID = 'w54619694';
const WALK_ROAD_ID = 'w142086195';

const K = new Frame(41.5);
const [u0, v0, u1, v1] = [-127.2, 476.7, -88.5, 547.7];
const FLOOR = 21.0,
  EAVE = 28.0,
  RIDGE = 31.2;

const WHITE = surf('render', '#e3e1dd'),
  FASCIA_WHITE = surf('render', '#efede9'),
  ROOF = surf('metal', '#8b8e8c'),
  DECK = surf('membrane', '#959896'),
  SOFFIT_RIB = surf('render', '#a59c93'),
  SOFFIT_PALE = surf('render', '#cfc8ba'),
  PINK_WALL = surf('concrete', '#a79c97'),
  RETAIN_GREY = surf('concrete', '#c6c6c2'),
  GLASS_TEAL = surf('glass', '#2b4a52'),
  LOUVRE_DARK = surf('metal', '#28363c'),
  FRAME = surf('timber', '#6e5a47'),
  SILVER_TEXT = surf('sign', '#e6e8ea'),
  SIGN_BLACK = surf('render', '#24272a'),
  SIGN_WHITE = surf('sign', '#f2f3f0'),
  URN_DARK = surf('metal', '#332e2c'),
  GREEN_RAIL = surf('metal', '#2f5e4a'),
  POOL_BLUE = surf('glass', '#3898c8'),
  PARASOL_RED = surf('paint', '#c8322c');

export default defineBuilding({
  id: 'kent-ridge-guild-house',
  replaces: [MAIN_ID, EXT_ID],
  replacesRoads: [WALK_ROAD_ID],
  sources: [
    '.audit/realism/refs/kent-ridge-guild-house/01.jpg & 04.jpg (KartaView CC BY-SA 4.0, 2023): SE soaring folded cantilevered beak roof with grey-beige soffit & white fascia, sloped grey-pink ribbed wall with `NUSS` silver lettering & dark urn, 5 m dark blue-green louvred glazing, and long flat white covered walkway to Shaw Alumni House',
    '.audit/realism/refs/kent-ridge-guild-house/02.jpg & 03.jpg (KartaView CC BY-SA 4.0, 2023): south car park elevation & Kent Ridge Drive corner mound with black `Kent Ridge Guild House` sign wall under raintrees',
    '.audit/realism/refs/kent-ridge-guild-house/05.jpg (KartaView CC BY-SA 4.0, 2023): north Computing Drive 3.5–4 m grey-white retaining wall with square vents, slanting white columns behind under flat roof, palms & dark-green railing',
    '.audit/realism/refs/kent-ridge-guild-house/06.jpg (KartaView CC BY-SA 4.0, 2023): east swimming pool terrace with blue water & red parasols',
    'OSM footprints w858981035, w54619694 & walkway w142086195',
  ],
  guesses: [
    'west side facing Kent Ridge Drive upper slope repeats the white colonnade and blue-green glazed bays',
    'interior rooms behind the SE blue-green glazing and main pavilion roof truss structure',
    'exact dimensions and placement of the rooftop tennis/court fence visible behind the south fascia in 02.jpg',
  ],
  build(b, site) {
    buildMainWing(b);
    buildExtension(b, site);
    buildCoveredWalkway(b, site);
    buildCornerSignMound(b, site);
  },
});

/** Main NW pavilion wing (w858981035): two-storey white & blue-green glass clubhouse under low overhanging roof. */
function buildMainWing(b: Builder) {
  const d = new Draft(b, K),
    ring = clean(K.rect(u0 + 3.6, v0 + 4, u1 - 3.6, v1 - 4)),
    mid = (u0 + u1) / 2;
  b.prism(ring, 18.5, FLOOR, WHITE);
  ring.forEach((p, i) =>
    wall(b, p, ring[(i + 1) % 4]!, FLOOR, 2, 3.5, EAVE, {
      kind: 'ribbon',
      wall: WHITE,
      glass: GLASS_TEAL,
      bay: 1.8,
      sill: 0.5,
      head: 3.0,
      reveal: 0.35,
      mullion: { width: 0.1, depth: 0.08, surface: FRAME },
      fins: { every: 4, depth: 0.5, width: 0.4, surface: WHITE },
      endPier: 1,
    }),
  );
  b.prism(ring, EAVE - 0.2, EAVE, SOFFIT_PALE, { collide: false });
  // Solid 0.42 m thick shallow gable roof (offset soffit by 0.42 m so zero z-fighting, collide: false)
  for (const a of [u0 - 0.8, u1 + 0.8] as const) {
    const topQuad: P3[] = [K.p3(mid, v0 - 1, RIDGE), K.p3(a, v0 - 1, EAVE), K.p3(a, v1 + 1, EAVE), K.p3(mid, v1 + 1, RIDGE)];
    const botQuad: P3[] = [
      K.p3(mid, v0 - 1, RIDGE - 0.42),
      K.p3(mid, v1 + 1, RIDGE - 0.42),
      K.p3(a, v1 + 1, EAVE - 0.42),
      K.p3(a, v0 - 1, EAVE - 0.42),
    ];
    sheet(b, topQuad, ROOF, 'always');
    sheet(b, botQuad, SOFFIT_PALE, 'far');
    const e = a < mid ? -1 : 1;
    b.face(
      [K.p3(a, v0 - 1, EAVE - 0.42), K.p3(a, v1 + 1, EAVE - 0.42), K.p3(a, v1 + 1, EAVE), K.p3(a, v0 - 1, EAVE)],
      [K.u[0] * e, 0, K.u[1] * e],
      FASCIA_WHITE,
      'always',
    );
    for (const [v, k] of [
      [v0 - 1, -1],
      [v1 + 1, 1],
    ] as const) {
      b.face(
        [K.p3(mid, v, RIDGE - 0.42), K.p3(a, v, EAVE - 0.42), K.p3(a, v, EAVE), K.p3(mid, v, RIDGE)],
        [K.v[0] * k, 0, K.v[1] * k],
        FASCIA_WHITE,
        'always',
      );
      const w = k < 0 ? v0 + 4 : v1 - 4,
        at = a < mid ? u0 + 3.6 : u1 - 3.6;
      b.face([K.p3(mid, w, RIDGE - 0.42), K.p3(at, w, EAVE), K.p3(mid, w, EAVE)], [K.v[0] * k, 0, K.v[1] * k], WHITE, 'far');
    }
  }
  for (let v = v0 + 2; v < v1; v += 7.4)
    for (const u of [u0 + 0.8, u1 - 0.8])
      d.box(u - 0.22, v - 0.22, u + 0.22, v + 0.22, 18.5, EAVE + 0.1, WHITE, { reach: 'far', collide: true });
}

/** Guild House Extension (w54619694): soaring SE beak roof, NUSS wall & urn, north retaining wall & pool terrace. */
function buildExtension(b: Builder, site: Site) {
  const def = site.def(EXT_ID);
  const fp = clean(def.poly);

  const yBase = 16.5;
  const yFloor = 19.6;
  const yRoof = 27.0;

  // --- 1. Main Extension Volume (w54619694) ---
  b.prism(fp, yBase, yFloor, RETAIN_GREY, { top: DECK, reach: 'always', collide: true });
  b.storeys(fp, { y0: yFloor, floors: 2, floorH: (yRoof - yFloor) / 2 }, (a, c) => {
    const n = edgeNormal(a, c);
    // North Computing Drive frontage (05.jpg): blank grey-white retaining wall base + crisp white upper wall
    if (n[1] < -0.45) {
      return {
        kind: 'blank',
        wall: RETAIN_GREY,
        glass: GLASS_TEAL,
        bay: 4.0,
        sill: 1.0,
        head: 2.5,
        reveal: 0.2,
      };
    }
    // South-East front & east entrance face (01.jpg, 04.jpg): crisp white framing + tall dark blue-green glass
    if (n[1] > 0.65 || n[0] > 0.85) {
      return {
        kind: 'curtain',
        wall: WHITE,
        glass: GLASS_TEAL,
        spandrel: LOUVRE_DARK,
        bay: 2.0,
        sill: 0.25,
        head: 3.45,
        reveal: 0.18,
        mullion: { width: 0.07, depth: 0.08, surface: LOUVRE_DARK },
      };
    }
    return {
      kind: 'ribbon',
      wall: WHITE,
      glass: GLASS_TEAL,
      bay: 2.4,
      sill: 0.7,
      head: 2.8,
      reveal: 0.3,
      mullion: { width: 0.07, depth: 0.06, surface: LOUVRE_DARK },
    };
  });
  b.roof(fp, yRoof, 0.45, DECK, WHITE);

  // --- 2. Dramatic Folded Cantilevered Beak Roof over SE Front (01.jpg, 04.jpg!) ---
  // Spans across the SE wing (x = -408..-354, z = 344..379), projecting ~6 m beyond z=372 and rising
  // smoothly to a sharp soaring beak at (-354.5, 377.5, y = 32.8 m)!
  const foldTop: P3[] = [
    [-408.0, 27.6, 354.0], // back-west hinge
    [-360.0, 27.8, 344.0], // back-east hinge
    [-354.0, 32.9, 377.5], // SOARING SE BEAK PEAK! (01.jpg right, 04.jpg center-left)
    [-382.0, 31.2, 379.0], // mid-front raised crease
    [-409.5, 29.5, 376.5], // front-west cantilevered wing tip (01.jpg left)
  ];
  const thick = 0.44;
  const foldBot: P3[] = foldTop.map(([x, y, z]) => [x, y - thick, z]);
  // Top membrane plane
  sheet(b, foldTop, ROOF, 'always');
  // Underside ribbed grey-beige soffit plane (reversed winding, offset 0.44 m below top, collide: false)
  sheet(b, [...foldBot].reverse(), SOFFIT_RIB, 'always');
  // Crisp 0.44 m white fascia edge around all 5 edges of the folded beak roof
  for (let i = 0; i < foldTop.length; i++) {
    const j = (i + 1) % foldTop.length;
    const p0 = foldBot[i]!,
      p1 = foldBot[j]!,
      q1 = foldTop[j]!,
      q0 = foldTop[i]!;
    const n2 = edgeNormal([p0[0], p0[2]], [p1[0], p1[2]]);
    b.face([p0, p1, q1, q0], [n2[0], 0, n2[1]], FASCIA_WHITE, 'always');
  }
  // Subtle dark underside board ribs running across the cantilevered soffit (01.jpg)
  for (let k = 1; k <= 5; k++) {
    const f = k / 6;
    const rx0 = -408.0 + (-360.0 - -408.0) * f;
    const rz0 = 354.0 + (344.0 - 354.0) * f;
    const ry0 = 27.6 + 0.2 * f - thick - 0.04;
    const rx1 = -409.5 + (-354.0 - -409.5) * f;
    const rz1 = 377.8;
    const ry1 = 29.5 + (32.9 - 29.5) * f - thick - 0.04;
    strut(b, [rx0, ry0, rz0], [rx1, ry1, rz1], 0.08, 0.08, LOUVRE_DARK, 'mid');
  }

  // --- 3. South-East Front Details: White Left Wall, Sloped Grey-Pink `NUSS` Wall, Dark Urn & Horizontal Glass Louvres (01.jpg!) ---
  const gFront = 18.6;
  // Crisp white backing wall on the left half of the SE front (x = -404.3 .. -384.5)
  b.prism(
    clean([
      [-404.5, 371.6],
      [-384.5, 371.6],
      [-384.5, 372.8],
      [-404.5, 372.8],
    ]),
    gFront - 1.0,
    27.2,
    WHITE,
    { top: WHITE, reach: 'always', collide: true },
  );

  // Sloped-top ribbed grey-pink concrete stair/sign feature wall standing proud in front (x = -396.5 .. -384.8, z = 373.0..373.8, 01.jpg!)
  const wL = -396.8,
    wR = -384.6,
    z0 = 373.0,
    z1 = 373.85,
    yLo = gFront + 2.8,
    yHi = gFront + 6.2;
  // Front & back sloped trapezoidal faces (offset 0.85 m apart)
  b.face(
    [
      [wL, gFront - 0.5, z1],
      [wR, gFront - 0.5, z1],
      [wR, yHi, z1],
      [wL, yLo, z1],
    ],
    [0, 0, 1],
    PINK_WALL,
    'always',
  );
  b.face(
    [
      [wR, gFront - 0.5, z0],
      [wL, gFront - 0.5, z0],
      [wL, yLo, z0],
      [wR, yHi, z0],
    ],
    [0, 0, -1],
    PINK_WALL,
    'always',
  );
  // Sloped top cap & end caps
  b.face(
    [
      [wL, yLo, z1],
      [wR, yHi, z1],
      [wR, yHi, z0],
      [wL, yLo, z0],
    ],
    [-0.27, 0.96, 0],
    PINK_WALL,
    'always',
  );
  b.face(
    [
      [wR, gFront - 0.5, z1],
      [wR, gFront - 0.5, z0],
      [wR, yHi, z0],
      [wR, yHi, z1],
    ],
    [1, 0, 0],
    PINK_WALL,
    'always',
  );
  b.face(
    [
      [wL, gFront - 0.5, z0],
      [wL, gFront - 0.5, z1],
      [wL, yLo, z1],
      [wL, yLo, z0],
    ],
    [-1, 0, 0],
    PINK_WALL,
    'always',
  );

  // Silver `NUSS` + `The Graduate Club` lettering mounted on the sloped grey-pink wall (01.jpg!)
  b.text('NUSS', {
    at: [-395.2, gFront + 3.2, z1 + 0.12],
    along: [1, 0],
    height: 0.88,
    surface: SILVER_TEXT,
    font: 'helvetiker_bold',
    depth: 0.08,
    reach: 'always',
  });
  b.text('The Graduate Club', {
    at: [-395.2, gFront + 2.55, z1 + 0.1],
    along: [1, 0],
    height: 0.28,
    surface: SILVER_TEXT,
    font: 'helvetiker_regular',
    depth: 0.04,
    reach: 'mid',
  });

  // Large dark round ceremonial urn on a stone ledge to the left of the NUSS wall (01.jpg!)
  b.prism(
    clean([
      [-401.2, 372.8],
      [-396.8, 372.8],
      [-396.8, 374.5],
      [-401.2, 374.5],
    ]),
    gFront - 0.5,
    gFront + 0.9,
    PINK_WALL,
    { top: PINK_WALL, reach: 'mid', collide: true },
  );
  // Sculpted dark bronze/charcoal urn profile (3 stacked tapered cylinders)
  const ux = -398.8,
    uz = 373.7;
  b.column(ux, uz, 0.48, gFront + 0.9, gFront + 1.35, URN_DARK, 'mid');
  b.column(ux, uz, 0.72, gFront + 1.35, gFront + 2.25, URN_DARK, 'mid');
  b.column(ux, uz, 0.54, gFront + 2.25, gFront + 2.55, URN_DARK, 'mid');

  // Horizontal dark sunshade louvres across the 5 m tall dark blue-green glass right half (x = -384.5 .. -362.5, 01.jpg!)
  for (let ly = gFront + 2.6; ly <= gFront + 6.8; ly += 0.95) {
    b.prism(
      clean([
        [-384.4, 372.0],
        [-362.5, 371.6],
        [-362.5, 372.2],
        [-384.4, 372.6],
      ]),
      ly,
      ly + 0.1,
      LOUVRE_DARK,
      { collide: false, reach: 'mid' },
    );
  }

  // --- 4. North Computing Drive Retaining Wall, Vents, Slanting Columns & Green Rail (05.jpg) ---
  // North-east edge [1->2]: (-354.0, 234.9) -> (-310.7, 280.1), L = 62.6 m
  const nA = fp[1]!;
  const nB = fp[2]!;
  const nL = dist2(nA, nB);
  const nt: P2 = [(nB[0] - nA[0]) / nL, (nB[1] - nA[1]) / nL];
  const nn = edgeNormal(nA, nB); // outward NE toward Computing Drive
  const nPt = (u: number, o: number): P2 => [nA[0] + nt[0] * u + nn[0] * o, nA[1] + nt[1] * u + nn[1] * o];
  // Square ventilation grilles punched along the long grey-white retaining wall (05.jpg)
  for (let u = 5.0; u < nL - 4.0; u += 7.5) {
    const p = nPt(u, 0.08);
    const gN = site.ground(p[0], p[1]);
    b.prism(clean([nPt(u - 0.55, 0.02), nPt(u + 0.55, 0.02), nPt(u + 0.55, 0.16), nPt(u - 0.55, 0.16)]), gN + 1.5, gN + 2.4, LOUVRE_DARK, {
      reach: 'mid',
      collide: false,
    });
  }
  // Row of white slanting columns under a thin overhanging flat roof behind the north retaining wall (05.jpg!)
  for (let u = 4.0; u < nL - 3.0; u += 5.2) {
    const pBot = nPt(u, 0.5);
    const pTop = nPt(u + 0.6, 1.4);
    strut(b, [pBot[0], yFloor + 0.5, pBot[1]], [pTop[0], yRoof + 0.2, pTop[1]], 0.36, 0.36, WHITE, 'far');
  }
  // Thin overhanging flat roof along Computing Drive edge (collide: false)
  b.prism(clean([nPt(0, -1.0), nPt(nL, -1.0), nPt(nL, 2.2), nPt(0, 2.2)]), yRoof, yRoof + 0.36, FASCIA_WHITE, {
    bottom: SOFFIT_PALE,
    top: DECK,
    collide: false,
    reach: 'far',
  });
  // Dark-green roadside railing along the north verge & palms (05.jpg)
  const railPts: P2[] = [nPt(0, 3.2), nPt(nL * 0.5, 3.2), nPt(nL, 3.2)];
  const gRail = Math.min(site.ground(railPts[0]![0], railPts[0]![1]), site.ground(railPts[2]![0], railPts[2]![1]));
  b.railing(railPts, gRail + 0.1, 1.05, GREEN_RAIL, null, false);
  for (let u = 8.0; u < nL - 4.0; u += 10.0) {
    const tp = nPt(u, 2.0);
    b.tree({ x: tp[0], z: tp[1], radius: 3.2, species: 'royalpalm' });
  }

  // --- 5. Swimming Pool Terrace with Blue Water & Red Parasols toward Computing Drive (06.jpg) ---
  const poolCenter: P2 = [-327.0, 286.0];
  const gPool = site.ground(poolCenter[0], poolCenter[1]);
  const yDeck = Math.max(gPool + 0.4, 21.8);
  const poolDeck = clean([
    [-334.0, 278.0],
    [-319.0, 289.0],
    [-327.0, 300.0],
    [-342.0, 289.0],
  ]);
  b.prism(poolDeck, yDeck - 1.5, yDeck, WHITE, { top: SOFFIT_PALE, reach: 'mid', collide: true });
  b.prism(offset(poolDeck, -1.8), yDeck, yDeck + 0.09, POOL_BLUE, { top: POOL_BLUE, reach: 'far', collide: false });
  // Three signature red parasols beside the swimming pool (06.jpg)
  for (const [px, pz] of [
    [-332.5, 286.0],
    [-328.5, 291.5],
    [-324.5, 295.0],
  ] as const) {
    b.column(px, pz, 0.05, yDeck, yDeck + 2.35, WHITE, 'near');
    b.column(px, pz, 1.45, yDeck + 2.25, yDeck + 2.48, PARASOL_RED, 'mid');
  }
}

/** Long flat white covered walkway linking Guild House SE porch across w142086195 to Shaw Alumni House (01.jpg, 04.jpg). */
function buildCoveredWalkway(b: Builder, site: Site) {
  // Two connected straight spans: along Guild House SE porch (-383, 374.8 -> -361, 374.2) and across to SFAH (-362.4, 367.4 -> -339.8, 367.4)
  const spans: [P2, P2, number][] = [
    [[-383.5, 375.0], [-361.5, 374.2], 3.2],
    [[-362.4, 367.4], [-339.8, 367.4], 3.4],
  ];
  for (const [a, c, width] of spans) {
    const L = dist2(a, c);
    const t: P2 = [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
    const n: P2 = [-t[1], t[0]];
    const gMid = Math.max(site.ground(a[0], a[1]), site.ground(c[0], c[1]));
    const yCan = Math.max(22.9, gMid + 3.1);
    const hw = width / 2;
    const roofRing = clean([
      [a[0] + n[0] * hw, a[1] + n[1] * hw],
      [c[0] + n[0] * hw, c[1] + n[1] * hw],
      [c[0] - n[0] * hw, c[1] - n[1] * hw],
      [a[0] - n[0] * hw, a[1] - n[1] * hw],
    ]);
    b.prism(roofRing, yCan, yCan + 0.36, FASCIA_WHITE, {
      top: DECK,
      bottom: SOFFIT_PALE,
      collide: false,
      reach: 'always',
    });
    // Slim white posts along both edges (placed outside road w533648949 which runs south at z ~ 379.7)
    const steps = Math.max(3, Math.round(L / 5.5));
    for (let i = 0; i <= steps; i++) {
      const s = (L * i) / steps;
      for (const side of [-hw + 0.25, hw - 0.25]) {
        const px = a[0] + t[0] * s + n[0] * side;
        const pz = a[1] + t[1] * s + n[1] * side;
        const gp = site.ground(px, pz);
        b.column(px, pz, 0.11, Math.min(gp - 0.3, yCan - 0.5), yCan, FASCIA_WHITE, 'mid');
      }
    }
  }
  // Sealing-wax palms & framing raintrees in the front lawn (01.jpg, 04.jpg, clear of Kent Ridge Dr & driveway)
  for (const [tx, tz] of [
    [-374.0, 376.5],
    [-367.0, 376.0],
  ] as const) {
    b.tree({ x: tx, z: tz, radius: 2.2, species: 'palm' });
  }
  b.tree({ x: -386.0, z: 382.5, radius: 6.2, species: 'raintree' });
  b.tree({ x: -366.0, z: 384.0, radius: 6.0, species: 'raintree' });
}

/** Kent Ridge Drive SW corner grass mound with black `Kent Ridge Guild House` sign wall under thick trees (03.jpg). */
function buildCornerSignMound(b: Builder, site: Site) {
  const sL: P2 = [-442.0, 353.0];
  const sR: P2 = [-435.5, 357.8];
  const L = dist2(sL, sR);
  const along: P2 = [(sR[0] - sL[0]) / L, (sR[1] - sL[1]) / L];
  const out: P2 = [-along[1], along[0]]; // SW toward Kent Ridge Drive corner (03.jpg camera at -451.6, 364.5)
  const gSign = Math.min(site.ground(sL[0], sL[1]), site.ground(sR[0], sR[1]));
  const sp = (u: number, o: number): P2 => [sL[0] + along[0] * u + out[0] * o, sL[1] + along[1] * u + out[1] * o];
  b.prism(clean([sp(0, 0), sp(L, 0), sp(L, 0.45), sp(0, 0.45)]), gSign - 0.6, gSign + 1.9, SIGN_BLACK, {
    top: SIGN_BLACK,
    reach: 'far',
    collide: true,
  });
  b.text('Kent Ridge Guild House', {
    at: [sp(0.5, 0.49)[0], gSign + 1.2, sp(0.5, 0.49)[1]],
    along,
    height: 0.36,
    surface: SIGN_WHITE,
    font: 'optimer_bold',
    depth: 0.04,
    reach: 'far',
  });
  b.text('National University of Singapore Society', {
    at: [sp(0.8, 0.49)[0], gSign + 0.72, sp(0.8, 0.49)[1]],
    along,
    height: 0.19,
    surface: SIGN_WHITE,
    font: 'helvetiker_regular',
    depth: 0.03,
    reach: 'mid',
  });
  b.tree({ x: -437.0, z: 350.0, radius: 6.8, species: 'raintree' });
  b.tree({ x: -429.0, z: 358.0, radius: 6.0, species: 'raintree' });
}
