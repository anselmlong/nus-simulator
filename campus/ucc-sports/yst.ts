import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  offset,
  type Builder,
  type P2,
  type Ring,
} from '../../bake/builder.ts';
import { PAL, groundRange, polyFace, roundStrut, slopedSlab, strut, wallBox, wallText } from './kit.ts';

/**
 * Yong Siew Toh Conservatory of Music (w111973157).
 *
 * Surveyed footprint has its iconic glazed foyer facing due south along edge v8 (-370.2,-574.8)
 * to v9 (-404.3,-573.9), standing on a raised plaza (y = 9.55 m) above Conservatory Drive.
 * Twelve inclined round cream struts lean down from the sweeping overhanging roof edge to pierce
 * the blue-green curtain wall at ~1/3 height (yst-01, yst-02, yst-03).
 */
const PLAZA = 9.55;
const FOYER_GLASS_TOP = PLAZA + 15.5; // 25.05 m
const WING_TOP = PLAZA + 14.8; // 24.35 m (east/west white wings)
const CONCERT_TOP = PLAZA + 17.5; // 27.05 m (top block of the stepped north side, utown-skyline-02)
/** West to east the north side climbs in blocks (utown-skyline-02), split here at the survey's own corners. */
const BLOCKS = [
  { x0: -500, x1: -470.4, top: 21 },
  { x0: -470.4, x1: -450.4, top: 23.3 },
  { x0: -450.4, x1: -434.1, top: 25.4 },
  { x0: -434.1, x1: -362, top: CONCERT_TOP },
];
/** The part of a ring on one side of a line, either `axis` below `at` (sign 1) or above it (sign -1). */
function cut(ring: Ring, axis: 0 | 1, at: number, sign: 1 | -1): Ring {
  const d = (p: P2) => (at - p[axis]) * sign;
  return ring.flatMap((p, i) => {
    const q = ring[(i + 1) % ring.length],
      a = d(p),
      b = d(q),
      f = a / (a - b);
    const cross: P2[] = a * b < 0 ? [[lerp(p[0], q[0], f), lerp(p[1], q[1], f)]] : [];
    return a >= 0 ? [p, ...cross] : cross;
  });
}

export default defineBuilding({
  id: 'ucc-sports-yst',
  replaces: ['w111973157'],
  sources: [
    'dossiers/ucc-sports/yst-01.jpg, yst-02.jpg, yst-03.jpg, yst-04.jpg: south glazed foyer, 12 inclined cream cylindrical struts piercing glass at 1/3 height, tapered beige roof beams, dark ribbed soffit, overhanging sweeping roof, east top-floor loggia, exterior raking stair, purple-grey stepped deck plaza, 2022 YSTCM dark grey sign, west wing small square windows & stone base',
    'dossiers/ucc-sports/yst-05.jpg: east covered walkway on slim white T-posts along Conservatory Drive',
    'dossiers/utown-res/utown-skyline-02.jpg: north side as four white blocks climbing eastwards, dark flat roofs, tan slatted band along the curve at about a quarter of the height, one square and one slot window, two-line lettering on the lowest block',
    'OSM w111973157 footprint',
  ],
  guesses: [
    'height of the top north block (27.05 m); the lower three follow from their proportions in utown-skyline-02',
    'where the blocks split along the curve, and how far south they run',
    'exact overhang depth (4.8 m) and upward sweep angle of the foyer roof',
    'east ground-floor undercroft depth behind the T-post walkway',
  ],
  grades: [
    // Raised foyer plaza south of the conservatory, stepping gently down toward Kent Ridge Crescent
    {
      ring: clean([
        [-412, -574],
        [-368, -574],
        [-368, -554],
        [-412, -554],
      ]),
      y: PLAZA - 0.65,
      falloff: 6,
    },
  ],
  paving: [
    clean([
      [-412, -575],
      [-367, -575],
      [-367, -554],
      [-412, -554],
    ]),
  ],
  clearTrees: [
    // Keep south foyer plaza and east approach clean so the yst-03 camera matches the photo
    clean([
      [-418, -578],
      [-360, -578],
      [-358, -548],
      [-418, -548],
    ]),
  ],
  build(b, site) {
    const ring = clean(site.def('w111973157').poly);
    const g = groundRange(site, ring);
    const low = g.min - 2.0;

    // 1. Wing body and the blocks of the north side, each no wider than the footprint
    const inner = offset(ring, -0.3),
      west = BLOCKS[2].x1,
      // The stair at the re-entrant corner belongs to the third block; leaving it in would fold the cut back on itself
      east = inner.filter((p) => p[0] > -431 || p[1] < -642.5);
    b.prism(cut(east, 0, west, -1), low, WING_TOP, PAL.ystWhite, { top: PAL.roofDeck, collide: false, occlude: true });
    for (const k of BLOCKS) {
      const hall = k.top === CONCERT_TOP,
        slab = cut(cut(hall ? east : inner, 0, k.x1, 1), 0, k.x0, -1);
      b.prism(hall ? cut(slab, 1, -606, 1) : slab, hall ? WING_TOP - 0.5 : low, k.top, PAL.ystWhite, {
        top: PAL.ystBlockRoof,
        collide: hall,
        occlude: true,
      });
    }
    b.barrier(ring, low, WING_TOP, true);
    b.floor(ring, WING_TOP);

    // 2. Walk perimeter edges to dress South Foyer, East Wing (loggia + raking stair), West Wing, and North Curved Wall
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const a = ring[i];
      const c = ring[(i + 1) % n];
      const len = dist2(a, c);
      if (len < 0.3) continue;
      const mx = (a[0] + c[0]) / 2;
      const mz = (a[1] + c[1]) / 2;
      const en = edgeNormal(a, c);
      const blockTop = BLOCKS.find((k) => mx > k.x0 && mx < k.x1)?.top ?? WING_TOP;

      // South foyer front (v8 -> v9, facing due south, len ~34.1 m)
      if (en[1] > 0.9 && mz > -580 && len > 25) {
        buildSouthFoyer(b, a, c, low);
        continue;
      }

      // East long wing facing Conservatory Drive (v7 -> v8, len ~70.9 m, facing ESE)
      if (en[0] > 0.8 && len > 50) {
        buildEastElevation(b, a, c, low);
        continue;
      }

      // West long wing (v9 -> v10, len ~73.3 m, facing WSW)
      if (en[0] < -0.8 && len > 50) {
        buildWestElevation(b, a, c, low);
        continue;
      }

      // North curve facing the AYE and UTown
      if (en[1] < -0.7 && mz < -650) {
        buildNorthWall(b, a, c, low, blockTop);
        continue;
      }

      // All other secondary white wing walls
      wallBox(b, a, c, 0, len, low, Math.min(WING_TOP, blockTop + 0.5), -0.35, 0.15, PAL.ystWhite, 'always', true);
      if (len > 12) {
        // Row of small square windows like west wing (yst-01)
        const nW = Math.min(8, Math.floor(len / 4.2));
        for (let k = 1; k <= nW; k++) {
          const u = (k / (nW + 1)) * len;
          wallBox(b, a, c, u - 0.55, u + 0.55, PLAZA + 8.5, PLAZA + 9.6, 0.12, 0.22, PAL.ystGlass, 'mid');
        }
      }
    }

    // 3. Forecourt plaza: 3-tier purple-grey timber deck steps, stone planters, white east retaining wall, 2022 YSTCM sign
    buildPlazaAndSign(b, site);
  },
});

/** One edge of the north curve, `a` at its west end (utown-skyline-02). */
function buildNorthWall(b: Builder, a: P2, c: P2, low: number, top: number) {
  const len = dist2(a, c),
    lowest = top === BLOCKS[0].top;
  wallBox(b, a, c, 0, len, low, top + 0.5, -0.35, 0.2, PAL.ystWhite, 'always', true);
  // The slatted band stops part way along the lowest block
  const from = lowest ? len * 0.4 : 0;
  wallBox(b, a, c, from, len, PLAZA, PLAZA + 2.3, 0.1, 0.24, PAL.ystBand, 'far');
  for (let u = from + 0.8; u < len; u += 1.6) wallBox(b, a, c, u, u + 0.12, PLAZA, PLAZA + 2.3, 0.22, 0.36, PAL.ystCream, 'near');
  if (!lowest) return;
  wallBox(b, a, c, len * 0.62, len * 0.62 + 0.7, PLAZA + 3.0, PLAZA + 4.8, 0.1, 0.24, PAL.ystGlass, 'mid');
  wallBox(b, a, c, len * 0.4, len * 0.4 + 1.6, PLAZA + 4.6, PLAZA + 6.3, 0.1, 0.24, PAL.ystGlass, 'mid');
  const sign = { fromLeft: len * 0.18, out: 0.24, depth: 0.1, height: 0.87, surface: PAL.signDark, font: 'helvetiker_bold', reach: 'far' } as const;
  wallText(b, a, c, 'YONG SIEW TOH', { ...sign, y: top - 1.8 });
  wallText(b, a, c, 'CONSERVATORY OF MUSIC', { ...sign, y: top - 3.2 });
}

function buildSouthFoyer(b: Builder, a: P2, c: P2, low: number) {
  // a = (-370.2, -574.8) SE corner, c = (-404.3, -573.9) SW corner
  const len = dist2(a, c);
  const t: P2 = [(c[0] - a[0]) / len, (c[1] - a[1]) / len]; // East -> West along front
  const n = edgeNormal(a, c); // Facing South (~0.02, 1.00)
  const pt = (u: number, o: number): P2 => [a[0] + t[0] * u + n[0] * o, a[1] + t[1] * u + n[1] * o];

  // Solid base plinth below plaza level
  wallBox(b, a, c, -0.5, len + 0.5, low, PLAZA, -2.0, 0.8, PAL.ystStone, 'always', true);

  // Tall blue-green glass curtain wall leaning slightly outward at the top (0.9 m lean at SE corner -> 0.4 m at SW, yst-01, yst-03)
  const bays = 20;
  const bayW = len / bays;
  const rows = 6;
  const rowH = (FOYER_GLASS_TOP - PLAZA) / rows;

  for (let i = 0; i < bays; i++) {
    const u0 = i * bayW;
    const u1 = (i + 1) * bayW;
    const lean0 = lerp(1.1, 0.45, u0 / len);
    const lean1 = lerp(1.1, 0.45, u1 / len);
    const b0 = pt(u0, 0);
    const b1 = pt(u1, 0);
    const t0 = pt(u0, lean0);
    const t1 = pt(u1, lean1);

    // Leaning glazed pane quad
    polyFace(
      b,
      [
        [b0[0], PLAZA, b0[1]],
        [b1[0], PLAZA, b1[1]],
        [t1[0], FOYER_GLASS_TOP, t1[1]],
        [t0[0], FOYER_GLASS_TOP, t0[1]],
      ],
      PAL.ystGlass,
      [n[0], -0.05, n[1]],
      'always',
    );

    // Slim vertical aluminium mullion along each leaning bay
    strut(
      b,
      [b0[0] + n[0] * 0.04, PLAZA, b0[1] + n[1] * 0.04],
      [t0[0] + n[0] * 0.04, FOYER_GLASS_TOP, t0[1] + n[1] * 0.04],
      0.08,
      0.14,
      PAL.steel,
      'near',
    );
  }
  // Horizontal glass transoms across the leaning wall
  for (let r = 1; r <= rows; r++) {
    const f = r / rows;
    const y = PLAZA + r * rowH;
    const pE = pt(0, lerp(0, 1.1, f) + 0.05);
    const pW = pt(len, lerp(0, 0.45, f) + 0.05);
    strut(b, [pE[0], y, pE[1]], [pW[0], y, pW[1]], 0.09, 0.12, PAL.steel, 'near');
  }

  // Sweeping overhanging flat roof projecting ~4.8 m south and ~1.5 m east, rising gently toward the front edge (yst-01..03)
  const overS = 4.9;
  const overBack = -15.5;
  const overE = -1.6;
  const overW = len + 1.0;
  const rSE = pt(overE, overS);
  const rSW = pt(overW, overS);
  const rNW = pt(overW, overBack);
  const rNE = pt(overE, overBack);
  const yFrontE = FOYER_GLASS_TOP + 2.15; // sweeping highest at south-east corner!
  const yFrontW = FOYER_GLASS_TOP + 1.55;
  const yBackE = WING_TOP + 0.7;
  const yBackW = WING_TOP + 0.45;

  // Main thick white roof fascia & slab
  slopedSlab(
    b,
    [rSE, rSW, rNW, rNE],
    [yFrontE, yFrontW, yBackW, yBackE],
    0.72,
    PAL.roofDeck,
    PAL.ystSoffit,
    PAL.ystWhite,
    'always',
  );
  // Crisp thin overhanging trim lip at the front fascia (yst-02)
  slopedSlab(
    b,
    [pt(overE - 0.12, overS + 0.18), pt(overW + 0.12, overS + 0.18), pt(overW + 0.12, overS - 0.2), pt(overE - 0.12, overS - 0.2)],
    [yFrontE + 0.08, yFrontW + 0.08, yFrontW + 0.06, yFrontE + 0.06],
    0.22,
    PAL.ystWhite,
    PAL.ystCream,
    PAL.ystWhite,
    'mid',
  );

  // TWELVE iconic inclined round cream struts + tapered beige roof beams (yst-01, yst-02, yst-03)!
  // Struts start under the outer roof fascia and lean back & down to pierce the glass at ~1/3 height.
  const nStruts = 12;
  for (let k = 0; k < nStruts; k++) {
    const f = k / (nStruts - 1);
    const u = lerp(0.5, len - 0.5, f);
    const roofY = lerp(yFrontE, yFrontW, f) - 0.72;
    const pTop2 = pt(u, overS - 0.45);
    const yBot = PLAZA + 4.9;
    const pBot2 = pt(u, (lerp(1.1, 0.45, f) * 4.9) / (FOYER_GLASS_TOP - PLAZA) - 0.1); // on the leaning glass (yst-02, yst-03)

    // Inclined cream cylindrical strut (r = 0.26 m)
    roundStrut(b, [pBot2[0], yBot, pBot2[1]], [pTop2[0], roofY, pTop2[1]], 0.26, PAL.ystStrut, 10, 'always');

    // Deep tapered beige roof beam running from the strut top back to the glass wall (yst-02)
    const beamBack2 = pt(u, 0.4);
    const beamBackY = lerp(FOYER_GLASS_TOP + 0.1, FOYER_GLASS_TOP - 0.2, f);
    const bw = 0.24;
    const bxL = pt(u - bw, overS - 0.45),
      bxR = pt(u + bw, overS - 0.45);
    const bbL = pt(u - bw, 0.4),
      bbR = pt(u + bw, 0.4);
    // Left & right sides + underside of tapered soffit beam
    polyFace(
      b,
      [
        [bxL[0], roofY - 0.25, bxL[1]],
        [bbL[0], beamBackY - 1.15, bbL[1]],
        [bbL[0], beamBackY + 0.4, bbL[1]],
        [bxL[0], roofY + 0.1, bxL[1]],
      ],
      PAL.ystCream,
      [-t[0], 0, -t[1]],
      'mid',
    );
    polyFace(
      b,
      [
        [bbR[0], beamBackY - 1.15, bbR[1]],
        [bxR[0], roofY - 0.25, bxR[1]],
        [bxR[0], roofY + 0.1, bxR[1]],
        [bbR[0], beamBackY + 0.4, bbR[1]],
      ],
      PAL.ystCream,
      [t[0], 0, t[1]],
      'mid',
    );
    polyFace(
      b,
      [
        [bxL[0], roofY - 0.25, bxL[1]],
        [bxR[0], roofY - 0.25, bxR[1]],
        [bbR[0], beamBackY - 1.15, bbR[1]],
        [bbL[0], beamBackY - 1.15, bbL[1]],
      ],
      PAL.ystCream,
      [0, -1, 0],
      'mid',
    );
    void beamBack2;
  }
}

function buildEastElevation(b: Builder, a: P2, c: P2, low: number) {
  // a = (-348.0, -642.1) NE corner, c = (-370.2, -574.8) SE corner (len ~70.9 m)
  // Note: u = 0 is NORTH end, u = len is SOUTH (foyer) end!
  const len = dist2(a, c);
  const t: P2 = [(c[0] - a[0]) / len, (c[1] - a[1]) / len];
  const n = edgeNormal(a, c); // Facing ESE
  const pt = (u: number, o: number): P2 => [a[0] + t[0] * u + n[0] * o, a[1] + t[1] * u + n[1] * o];

  const uGlass0 = len - 14.2; // South-most 14.2 m: foyer glass corner return (yst-03)
  const uLoggia0 = len - 36.5; // Middle 22.3 m: white wall + top-floor open loggia (yst-01, yst-03, yst-05)
  const uStair0 = len - 54.0; // North-centre 17.5 m: solid white wall with diagonal exterior raking stair (yst-01, yst-03)

  // 1. South-east glazed foyer return (u = uGlass0..len)
  wallBox(b, a, c, uGlass0, len, low, PLAZA, -0.5, 0.2, PAL.ystStone, 'always');
  b.glazing([pt(uGlass0, 0.05), pt(len, 0.05)], {
    y0: PLAZA,
    y1: FOYER_GLASS_TOP,
    bay: 1.65,
    glass: PAL.ystGlass,
    mullion: { width: 0.07, depth: 0.1, surface: PAL.steel },
    transoms: [PLAZA + 2.6, PLAZA + 5.2, PLAZA + 7.8, PLAZA + 10.4, PLAZA + 13.0],
    collide: true,
  });

  // 2. White wall + Top-floor open loggia with big square openings under overhanging roof (u = uLoggia0..uGlass0)
  const loggiaFloorY = PLAZA + 8.6;
  const loggiaTopY = WING_TOP;
  // Solid lower white wall (below loggia)
  wallBox(b, a, c, uLoggia0, uGlass0, low, loggiaFloorY, -0.4, 0.25, PAL.ystWhite, 'always', true);
  // Recessed dark/shaded inner loggia back wall (set back 3.2 m)
  wallBox(b, a, c, uLoggia0, uGlass0, loggiaFloorY, loggiaTopY, -3.4, -2.8, PAL.ystCream, 'mid');
  // Four tall slim white square columns defining the big square loggia openings (yst-01, yst-03)
  const nPiers = 4;
  for (let k = 0; k <= nPiers; k++) {
    const u = lerp(uLoggia0 + 0.5, uGlass0 - 0.5, k / nPiers);
    wallBox(b, a, c, u - 0.42, u + 0.42, loggiaFloorY, loggiaTopY, -0.25, 0.28, PAL.ystWhite, 'always');
  }
  // Overhanging white roof fascia continuing smoothly over the loggia (yst-03, yst-05)
  wallBox(b, a, c, uLoggia0 - 1.0, uGlass0 + 1.0, loggiaTopY - 0.65, loggiaTopY + 0.35, -0.5, 1.8, PAL.ystWhite, 'always');

  // 3. Solid white wing wall with diagonal exterior raking stair (u = uStair0..uLoggia0, yst-01, yst-03)
  wallBox(b, a, c, 0, uLoggia0, low, WING_TOP - 1.2, -0.4, 0.25, PAL.ystWhite, 'always', true);
  // Stepped diagonal exterior stair parapet rising from south (uLoggia0 - 2) up toward north (uStair0 + 3)
  const stU0 = uLoggia0 - 2.0;
  const stU1 = uStair0 + 3.5;
  const stY0 = PLAZA + 0.4;
  const stY1 = PLAZA + 9.2;
  const stairSteps = 8;
  for (let s = 0; s < stairSteps; s++) {
    const f0 = s / stairSteps;
    const f1 = (s + 1) / stairSteps;
    const su0 = lerp(stU0, stU1, f1);
    const su1 = lerp(stU0, stU1, f0);
    const sy = lerp(stY0, stY1, f1);
    wallBox(b, a, c, su0, su1, sy - 0.9, sy + 0.95, 0.25, 1.55, PAL.ystWhite, 'mid');
  }
  // Actual walkable stair flight along the east wall
  b.stairs(pt(stU0, 0.85), pt(stU1, 0.85), 1.3, stY0, stY1, PAL.ystStone);

  // 4. Flat white covered walkway on slim white T-posts along the east base (yst-03, yst-05)
  const walkY = PLAZA + 3.65;
  const walkU0 = 42; // no walk beside the two-lane stretch north of here (KartaView 1872643225)
  const walkU1 = len - 2.0;
  wallBox(b, a, c, walkU0, walkU1, walkY, walkY + 0.38, 0.2, 4.4, PAL.ystWhite, 'mid');
  const nPosts = 5;
  for (let p = 0; p < nPosts; p++) {
    const u = lerp(walkU0 + 1.5, walkU1 - 1.5, p / (nPosts - 1));
    const cp = pt(u, 2.4);
    b.column(cp[0], cp[1], 0.16, low, walkY, PAL.ystWhite, 'mid');
    // T-head crossbeam
    wallBox(b, a, c, u - 0.14, u + 0.14, walkY - 0.22, walkY + 0.02, 0.6, 4.1, PAL.ystWhite, 'near');
  }
}

function buildWestElevation(b: Builder, a: P2, c: P2, low: number) {
  // a = (-404.3,-573.9) SW corner -> c = (-425.5,-644.2) NW corner (len ~73.3 m)
  const len = dist2(a, c);
  // Pink-brown stone base strip along lower wall (yst-01 far left)
  wallBox(b, a, c, 0, len, low, PLAZA + 3.2, -0.35, 0.22, PAL.ystWestStone, 'always', true);
  // Crisp white upper wall
  wallBox(b, a, c, 0, len, PLAZA + 3.2, WING_TOP - 1.5, -0.35, 0.2, PAL.ystWhite, 'always', true);
  // Row of small square dark windows (yst-01 far left)
  for (let u = 5; u < len - 5; u += 4.2) {
    wallBox(b, a, c, u - 0.5, u + 0.5, PLAZA + 7.2, PLAZA + 8.3, 0.18, 0.26, PAL.ystGlass, 'mid');
  }
  // Glazed ground lobby bay near south end (yst-01 left)
  const t: P2 = [(c[0] - a[0]) / len, (c[1] - a[1]) / len];
  const n = edgeNormal(a, c);
  const pt = (u: number, o: number): P2 => [a[0] + t[0] * u + n[0] * o, a[1] + t[1] * u + n[1] * o];
  b.glazing([pt(2, 0.26), pt(16, 0.26)], {
    y0: PLAZA,
    y1: PLAZA + 4.4,
    bay: 2.0,
    glass: PAL.ystGlass,
    mullion: { width: 0.07, depth: 0.08, surface: PAL.steel },
    collide: false,
  });
}

function buildPlazaAndSign(b: Builder, site: { ground(x: number, z: number): number }) {
  // 1. Raised plaza main granite deck immediately south of the foyer
  const deckBase = PLAZA - 0.65;
  const mainDeck = clean([
    [-407, -574],
    [-369, -574],
    [-369, -567.5],
    [-407, -566.5],
  ]);
  b.prism(mainDeck, deckBase - 1.5, PLAZA, PAL.ystStone, { reach: 'mid', collide: true, occlude: false });

  // 2. Three wide shallow stepped tiers of purple-grey timber-look decking with pale stone edges (yst-03)
  for (let step = 0; step < 3; step++) {
    const zBack = -567.2 + step * 2.1;
    const zFront = zBack + 2.3;
    const yTop = PLAZA - (step + 1) * 0.2;
    const tier = clean([
      [-406, zBack],
      [-371 + step * 2.5, zBack],
      [-371 + step * 2.5, zFront],
      [-406, zFront],
    ]);
    b.prism(tier, deckBase - 1.2, yTop, PAL.ystStone, { top: PAL.ystDeck, reach: 'mid', collide: true, occlude: false });
    // Pale stone nosing edge strip along front of each step
    const nose = clean([
      [-406, zFront - 0.25],
      [-371 + step * 2.5, zFront - 0.25],
      [-371 + step * 2.5, zFront + 0.06],
      [-406, zFront + 0.06],
    ]);
    b.prism(nose, yTop - 0.18, yTop + 0.02, PAL.ystStone, { reach: 'near', collide: false, occlude: false });
  }

  // 3. Low rectangular stone planter box on the west side of the deck (yst-03 left)
  const planter = clean([
    [-404.5, -567.5],
    [-389.0, -567.5],
    [-389.0, -562.8],
    [-404.5, -562.8],
  ]);
  b.prism(planter, deckBase - 0.5, PLAZA + 0.55, PAL.ystStone, { top: PAL.foliageDark, reach: 'mid', occlude: false });
  b.planting(offset(planter, -0.35), { y: PLAZA + 0.52, size: 1.0, density: 1.4 });
  // Signature leafy tree on the west edge of the planter (yst-03 far left)
  b.tree({ x: -403.5, z: -565.5, y: PLAZA + 0.4, radius: 5.5, species: 'broadleaf' });

  // 4. White retaining wall separating the raised plaza from Conservatory Drive on the east (yst-01 bottom right)
  const retWall = clean([
    [-369.5, -574.5],
    [-368.5, -574.5],
    [-368.5, -555.0],
    [-369.5, -555.0],
  ]);
  b.prism(retWall, site.ground(-368, -562) - 1.0, PLAZA + 0.35, PAL.ystWhite, { reach: 'mid', collide: true, occlude: false });

  // 5. 2022 dark-grey sign slab at the right (SE) foot of the foyer glass: "YSTCM | YONG SIEW TOH CONSERVATORY of MUSIC" (yst-03)
  const signA: P2 = [-370.8, -570.6]; // East end
  const signB: P2 = [-379.0, -570.4]; // West end (standing south facing north, B is left, A is right -> edgeNormal(signA, signB) faces south!)
  wallBox(b, signA, signB, 0, dist2(signA, signB), PLAZA - 0.2, PLAZA + 1.55, -0.25, 0.25, PAL.ystSignBg, 'mid', true);
  wallText(b, signA, signB, 'YSTCM', {
    fromLeft: 0.45,
    y: PLAZA + 0.46,
    height: 0.54,
    out: 0.28,
    depth: 0.04,
    surface: PAL.ystSignFg,
    font: 'helvetiker_bold',
    reach: 'mid',
  });
  wallText(b, signA, signB, 'YONG SIEW TOH', {
    fromLeft: 4.45,
    y: PLAZA + 0.94,
    height: 0.16,
    out: 0.28,
    depth: 0.03,
    surface: PAL.ystSignFg,
    font: 'helvetiker_regular',
    reach: 'near',
  });
  wallText(b, signA, signB, 'CONSERVATORY', {
    fromLeft: 4.45,
    y: PLAZA + 0.7,
    height: 0.16,
    out: 0.28,
    depth: 0.03,
    surface: PAL.ystSignFg,
    font: 'helvetiker_regular',
    reach: 'near',
  });
  wallText(b, signA, signB, 'of MUSIC', {
    fromLeft: 4.45,
    y: PLAZA + 0.46,
    height: 0.16,
    out: 0.28,
    depth: 0.03,
    surface: PAL.ystSignFg,
    font: 'helvetiker_regular',
    reach: 'near',
  });
}
