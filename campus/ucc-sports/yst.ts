import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  offset,
  surf,
  type Builder,
  type P2,
  type Ring,
} from '../../bake/builder.ts';
import { PAL, groundRange, polyFace, roundStrut, slopedSlab, strut, wallBox, wallText } from './kit.ts';

const YST_GLASS_CLEAR = surf('glass', '#6a8b8c');
const YST_RIBBON_DARK = surf('glass', '#283f54');
const YST_ROOF_EDGE = surf('concrete', '#e4e1db');
const YST_BEAM = surf('render', '#b5ad9f');
const YST_SOFFIT_RIB = surf('louvre', '#3e4046');
const YST_COURSE_LINE = surf('render', '#cbc6be');
const YST_BLUE_BAND = surf('render', '#6f717d');
const YST_PINK_BAND = surf('render', '#b9a395');
const YST_BANNER_RED = surf('sign', '#5b2a3a');
const YST_BANNER_NAVY = surf('sign', '#2d3560');
const YST_SIGN_SLATE = surf('concrete', '#5c6668');
const YST_GRANITE = surf('concrete', '#8c8f90');
const YST_PAVE_WHITE = surf('paver', '#e4e3df');
const YST_PAVE_MID = surf('paver', '#9b9e9f');
const YST_PAVE_CHARCOAL = surf('paver', '#585c60');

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
    'dossiers/ucc-sports/yst-01..05.jpg and .audit/realism/refs/yst-conservatory/04..13.jpg: south clear green-blue glazed foyer, 12 parallel inclined cream cylindrical struts piercing glass at 1/3 height, 6 maroon & navy hanging banners, thin 0.56 m overhanging roof folding down east wing, tapered beige soffit beams & dark ribbed ceiling panels, east top-floor loggia with round columns & small high windows, smooth sloped white raking stair, 1.25 m horizontal wall courses, multi-tone quadrilateral terrace paving, white parapet wall with green top strip & bench, sloped-top YSTCM slate sign on granite plinth',
    '.audit/realism/refs/yst-conservatory/01,02.jpg and utown-skyline-02.jpg: north-west curved white facade with horizontal blue-grey band, wide pink-beige ribbed band, deep 3-storey white portal with slim columns, east-north dark-blue glass ribbon under pink-beige louvred band, AYE-facing raised lettering',
    'OSM w111973157 footprint',
  ],
  guesses: [
    'height of the top north block (27.05 m); the lower three follow from their proportions in utown-skyline-02',
    'where the north blocks split along the curve, and exact depth of the 3-storey north-west portal opening',
    'exact overhang depth (4.8 m), upward sweep angle of the foyer roof, and roof plan behind the parapet',
    'exact west foyer end and service side layout',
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

/** One edge of the north curve, `a` at its west end (refs 01, 02, utown-skyline-02). */
function buildNorthWall(b: Builder, a: P2, c: P2, low: number, top: number) {
  const len = dist2(a, c),
    mx = (a[0] + c[0]) / 2,
    lowest = top === BLOCKS[0].top;
  const isEastRibbon = mx > -394; // e16, e17: dark blue glass ribbon under pink-beige ribbed band (ref 01)
  const isPortalEdge = mx > -452 && mx < -433; // e20: deep 3-storey white portal opening with slim columns inside (ref 02)

  wallBox(b, a, c, 0, len, low, top + 0.5, -0.35, 0.2, PAL.ystWhite, 'always', true);

  if (isEastRibbon) {
    // Long dark-blue glazed ribbon under a pink-beige louvred/panelled band with light-grey ledge below (ref 01)
    wallBox(b, a, c, 0, len, PLAZA + 1.8, PLAZA + 2.25, 0.18, 0.6, YST_ROOF_EDGE, 'mid');
    wallBox(b, a, c, 0, len, PLAZA + 2.25, PLAZA + 6.4, 0.14, 0.28, YST_RIBBON_DARK, 'always');
    for (let u = 1.6; u < len; u += 1.6) {
      wallBox(b, a, c, u - 0.04, u + 0.04, PLAZA + 2.25, PLAZA + 6.4, 0.26, 0.34, PAL.steel, 'near');
    }
    wallBox(b, a, c, 0, len, PLAZA + 7.2, PLAZA + 9.6, 0.14, 0.26, YST_PINK_BAND, 'far');
    for (let u = 1.4; u < len; u += 1.4) {
      wallBox(b, a, c, u, u + 0.08, PLAZA + 7.2, PLAZA + 9.6, 0.24, 0.32, YST_COURSE_LINE, 'near');
    }
    return;
  }

  // Banded white curved north-west wall (ref 02): white base -> narrow blue-grey band -> white -> wide pink-beige ribbed band -> white upper
  const from = lowest ? len * 0.38 : 0;
  const bandEnd = isPortalEdge ? len * 0.52 : len;
  wallBox(b, a, c, 0, bandEnd, PLAZA + 0.4, PLAZA + 1.7, 0.12, 0.24, YST_BLUE_BAND, 'far');
  wallBox(b, a, c, from, bandEnd, PLAZA + 4.0, PLAZA + 6.4, 0.12, 0.25, YST_PINK_BAND, 'far');
  for (let u = from + 1.3; u < bandEnd; u += 1.3) {
    wallBox(b, a, c, u, u + 0.08, PLAZA + 4.0, PLAZA + 6.4, 0.23, 0.32, YST_COURSE_LINE, 'near');
  }

  // Deep 3-storey square white portal with slim vertical columns inside (ref 02 right)
  if (isPortalEdge) {
    const p0 = len * 0.54,
      p1 = len * 0.96;
    wallBox(b, a, c, p0, p1, PLAZA, PLAZA + 9.8, 0.12, 0.24, PAL.ystSoffit, 'far');
    for (let k = 1; k <= 4; k++) {
      const pu = lerp(p0, p1, k / 5);
      wallBox(b, a, c, pu - 0.18, pu + 0.18, PLAZA, PLAZA + 9.8, 0.22, 0.48, PAL.ystWhite, 'mid');
    }
  }

  if (!lowest) return;
  wallBox(b, a, c, len * 0.62, len * 0.62 + 0.7, PLAZA + 6.8, PLAZA + 8.4, 0.12, 0.24, YST_GLASS_CLEAR, 'mid');
  wallBox(b, a, c, len * 0.4, len * 0.4 + 1.6, PLAZA + 7.2, PLAZA + 8.8, 0.12, 0.24, YST_GLASS_CLEAR, 'mid');
  const sign = {
    fromLeft: len * 0.18,
    out: 0.26,
    depth: 0.1,
    height: 0.87,
    surface: PAL.signDark,
    font: 'helvetiker_bold',
    reach: 'far',
  } as const;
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

    // Leaning glazed pane quad (clear green-blue tint matching refs 05, 13)
    polyFace(
      b,
      [
        [b0[0], PLAZA, b0[1]],
        [b1[0], PLAZA, b1[1]],
        [t1[0], FOYER_GLASS_TOP, t1[1]],
        [t0[0], FOYER_GLASS_TOP, t0[1]],
      ],
      YST_GLASS_CLEAR,
      [n[0], -0.05, n[1]],
      'always',
    );

    // Slim vertical aluminium mullion projecting slightly proud along each leaning bay
    strut(
      b,
      [b0[0] + n[0] * 0.08, PLAZA, b0[1] + n[1] * 0.08],
      [t0[0] + n[0] * 0.08, FOYER_GLASS_TOP, t0[1] + n[1] * 0.08],
      0.08,
      0.16,
      PAL.steel,
      'near',
    );
  }
  // Six vertical maroon & navy hanging banners visible behind the mullions (ref 05)
  for (let k = 0; k < 6; k++) {
    const uC = lerp(3.4, len - 3.4, k / 5);
    const hw = 0.72;
    const fY0 = 0.14,
      fY1 = 0.78;
    const y0 = lerp(PLAZA, FOYER_GLASS_TOP, fY0);
    const y1 = lerp(PLAZA, FOYER_GLASS_TOP, fY1);
    const leanC = lerp(1.1, 0.45, uC / len);
    const o0 = leanC * fY0 + 0.04;
    const o1 = leanC * fY1 + 0.04;
    const p0 = pt(uC - hw, o0),
      p1 = pt(uC + hw, o0),
      p2 = pt(uC + hw, o1),
      p3 = pt(uC - hw, o1);
    polyFace(
      b,
      [
        [p0[0], y0, p0[1]],
        [p1[0], y0, p1[1]],
        [p2[0], y1, p2[1]],
        [p3[0], y1, p3[1]],
      ],
      k % 2 === 0 ? YST_BANNER_RED : YST_BANNER_NAVY,
      [n[0], -0.05, n[1]],
      'mid',
    );
  }
  // Horizontal glass transoms across the leaning wall
  for (let r = 1; r <= rows; r++) {
    const f = r / rows;
    const y = PLAZA + r * rowH;
    const pE = pt(0, lerp(0, 1.1, f) + 0.08);
    const pW = pt(len, lerp(0, 0.45, f) + 0.08);
    strut(b, [pE[0], y, pE[1]], [pW[0], y, pW[1]], 0.09, 0.12, PAL.steel, 'near');
  }

  // Thin sweeping overhanging roof (~0.56 m thick, pale concrete edge) projecting ~4.9 m south (refs 05, 11, 13)
  const overS = 4.9;
  const overBack = -15.5;
  const overE = -1.8;
  const overW = len + 1.0;
  const rSE = pt(overE, overS);
  const rSW = pt(overW, overS);
  const rNW = pt(overW, overBack);
  const rNE = pt(overE, overBack);
  const yFrontE = FOYER_GLASS_TOP + 2.15;
  const yFrontW = FOYER_GLASS_TOP + 1.55;
  const yBackE = WING_TOP + 0.7;
  const yBackW = WING_TOP + 0.45;

  // Main thin overhanging roof fascia & ribbed dark soffit slab
  slopedSlab(
    b,
    [rSE, rSW, rNW, rNE],
    [yFrontE, yFrontW, yBackW, yBackE],
    0.56,
    PAL.roofDeck,
    YST_SOFFIT_RIB,
    YST_ROOF_EDGE,
    'always',
  );
  // Crisp thin pale-concrete overhanging trim lip at the front fascia (ref 05, 13)
  slopedSlab(
    b,
    [pt(overE - 0.12, overS + 0.18), pt(overW + 0.12, overS + 0.18), pt(overW + 0.12, overS - 0.2), pt(overE - 0.12, overS - 0.2)],
    [yFrontE + 0.06, yFrontW + 0.06, yFrontW + 0.04, yFrontE + 0.04],
    0.18,
    YST_ROOF_EDGE,
    YST_BEAM,
    YST_ROOF_EDGE,
    'mid',
  );

  // TWELVE parallel inclined round cream struts + deep tapered beige roof beams (refs 05, 11, 13)
  const nStruts = 12;
  for (let k = 0; k < nStruts; k++) {
    const f = k / (nStruts - 1);
    const u = lerp(0.5, len - 0.5, f);
    const roofY = lerp(yFrontE, yFrontW, f) - 0.56;
    const pTop2 = pt(u, overS - 0.45);
    const yBot = PLAZA + 5.1;
    const pBot2 = pt(u, (lerp(1.1, 0.45, f) * 5.1) / (FOYER_GLASS_TOP - PLAZA) - 0.12);

    // Parallel inclined cream cylindrical strut (r = 0.25 m)
    roundStrut(b, [pBot2[0], yBot, pBot2[1]], [pTop2[0], roofY - 0.15, pTop2[1]], 0.25, PAL.ystStrut, 10, 'always');
    // Capital collar at strut-to-beam junction (ref 11, 13)
    b.column(pTop2[0], pTop2[1], 0.31, roofY - 0.34, roofY - 0.04, YST_BEAM, 'near');

    // Deep tapered beige roof beam running from the strut top back past the glass wall (ref 11)
    const beamBackY = lerp(FOYER_GLASS_TOP + 0.1, FOYER_GLASS_TOP - 0.2, f);
    const bw = 0.25;
    const bxL = pt(u - bw, overS - 0.45),
      bxR = pt(u + bw, overS - 0.45);
    const bbL = pt(u - bw, 0.4),
      bbR = pt(u + bw, 0.4);
    polyFace(
      b,
      [
        [bxL[0], roofY - 0.28, bxL[1]],
        [bbL[0], beamBackY - 1.15, bbL[1]],
        [bbL[0], beamBackY + 0.4, bbL[1]],
        [bxL[0], roofY + 0.08, bxL[1]],
      ],
      YST_BEAM,
      [-t[0], 0, -t[1]],
      'mid',
    );
    polyFace(
      b,
      [
        [bbR[0], beamBackY - 1.15, bbR[1]],
        [bxR[0], roofY - 0.28, bxR[1]],
        [bxR[0], roofY + 0.08, bxR[1]],
        [bbR[0], beamBackY + 0.4, bbR[1]],
      ],
      YST_BEAM,
      [t[0], 0, t[1]],
      'mid',
    );
    polyFace(
      b,
      [
        [bxL[0], roofY - 0.28, bxL[1]],
        [bxR[0], roofY - 0.28, bxR[1]],
        [bbR[0], beamBackY - 1.15, bbR[1]],
        [bbL[0], beamBackY - 1.15, bbL[1]],
      ],
      YST_BEAM,
      [0, -1, 0],
      'mid',
    );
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
    glass: YST_GLASS_CLEAR,
    mullion: { width: 0.07, depth: 0.1, surface: PAL.steel },
    transoms: [PLAZA + 2.6, PLAZA + 5.2, PLAZA + 7.8, PLAZA + 10.4, PLAZA + 13.0],
    collide: true,
  });

  // 2. White wall with 1.25 m horizontal courses + Top-floor open loggia with slim round columns & high dark windows (refs 05, 11, 13)
  const loggiaFloorY = PLAZA + 8.6;
  const loggiaTopY = WING_TOP;
  // Solid lower white wall (below loggia) + crisp 1.25 m panel course shadow lines (ref 12)
  wallBox(b, a, c, uLoggia0, uGlass0, low, loggiaFloorY, -0.4, 0.25, PAL.ystWhite, 'always', true);
  for (let cy = PLAZA + 1.25; cy < loggiaFloorY - 0.4; cy += 1.25) {
    wallBox(b, a, c, uLoggia0, uGlass0, cy, cy + 0.05, 0.24, 0.29, YST_COURSE_LINE, 'near');
  }
  // Recessed shaded inner loggia back wall with small high dark windows (ref 13 right)
  wallBox(b, a, c, uLoggia0, uGlass0, loggiaFloorY, loggiaTopY, -3.4, -2.8, PAL.ystCream, 'mid');
  for (let k = 0; k < 4; k++) {
    const wu = lerp(uLoggia0 + 1.8, uGlass0 - 2.4, k / 3);
    wallBox(b, a, c, wu, wu + 2.1, loggiaTopY - 2.4, loggiaTopY - 0.9, -2.82, -2.68, PAL.ystSoffit, 'mid');
  }
  // Slim round columns defining the big loggia bays (ref 05, 13)
  const nCols = 5;
  for (let k = 0; k < nCols; k++) {
    const u = lerp(uLoggia0 + 1.0, uGlass0 - 1.0, k / (nCols - 1));
    const pBot = pt(u, 0.05);
    const pTop = pt(u, 0.35);
    roundStrut(b, [pBot[0], loggiaFloorY, pBot[1]], [pTop[0], loggiaTopY - 0.4, pTop[1]], 0.24, PAL.ystWhite, 10, 'always');
  }
  // Continuous sloped overhanging pale-concrete roof folding down smoothly from the foyer corner over the east wing (ref 05, 13)
  slopedSlab(
    b,
    [pt(uGlass0 + 1.2, 1.8), pt(uLoggia0 - 2.0, 1.8), pt(uLoggia0 - 2.0, -3.4), pt(uGlass0 + 1.2, -3.4)],
    [FOYER_GLASS_TOP + 1.2, loggiaTopY - 0.6, loggiaTopY - 0.35, FOYER_GLASS_TOP + 1.35],
    0.55,
    PAL.roofDeck,
    YST_SOFFIT_RIB,
    YST_ROOF_EDGE,
    'always',
  );

  // 3. Solid white wing wall with solid-sided triangular raking exterior stair & tiny low square windows (refs 05, 13)
  wallBox(b, a, c, 0, uLoggia0, low, WING_TOP - 1.2, -0.4, 0.25, PAL.ystWhite, 'always', true);
  for (let cy = PLAZA + 2.5; cy < WING_TOP - 2.0; cy += 2.5) {
    wallBox(b, a, c, 0, uLoggia0, cy, cy + 0.05, 0.24, 0.29, YST_COURSE_LINE, 'near');
  }
  for (let u = uStair0 + 2; u < uLoggia0 - 3; u += 4.5) {
    wallBox(b, a, c, u, u + 0.85, PLAZA + 1.2, PLAZA + 2.05, 0.22, 0.3, YST_GLASS_CLEAR, 'near');
  }
  // Solid-sided triangular white raking stair wall extending cleanly down to plaza level (ref 05 far right)
  const stU0 = uLoggia0 - 2.0;
  const stU1 = uStair0 + 3.5;
  const stY0 = PLAZA + 0.4;
  const stY1 = PLAZA + 9.2;
  const stOut0 = 0.25,
    stOut1 = 1.65;
  const pS0 = pt(stU0, stOut1),
    pS1 = pt(stU1, stOut1);
  const pI0 = pt(stU0, stOut0),
    pI1 = pt(stU1, stOut0);
  // Outer solid white wall from low/plaza base up to the diagonal raking parapet top (CCW looking from +n: north -> south -> south_top -> north_top)
  polyFace(
    b,
    [
      [pS1[0], low, pS1[1]],
      [pS0[0], low, pS0[1]],
      [pS0[0], stY0 + 1.05, pS0[1]],
      [pS1[0], stY1 + 1.05, pS1[1]],
    ],
    PAL.ystWhite,
    [n[0], 0, n[1]],
    'always',
  );
  // North end closure wall of the stair box
  polyFace(
    b,
    [
      [pS1[0], low, pS1[1]],
      [pI1[0], low, pI1[1]],
      [pI1[0], stY1 + 1.05, pI1[1]],
      [pS1[0], stY1 + 1.05, pS1[1]],
    ],
    PAL.ystWhite,
    [-t[0], 0, -t[1]],
    'mid',
  );
  // Top raking parapet coping
  polyFace(
    b,
    [
      [pS0[0], stY0 + 1.05, pS0[1]],
      [pS1[0], stY1 + 1.05, pS1[1]],
      [pI1[0], stY1 + 1.05, pI1[1]],
      [pI0[0], stY0 + 1.05, pI0[1]],
    ],
    YST_ROOF_EDGE,
    [0, 1, 0],
    'mid',
  );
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
  // 1. Raised plaza main granite deck immediately south of the foyer + bold geometric white/grey/charcoal paving patches (ref 13)
  const deckBase = PLAZA - 0.65;
  const mainDeck = clean([
    [-407, -574],
    [-369, -574],
    [-369, -567.5],
    [-407, -566.5],
  ]);
  b.prism(mainDeck, deckBase - 1.5, PLAZA, YST_GRANITE, { reach: 'mid', collide: true, occlude: false });
  const pavePatches: [P2[], ReturnType<typeof surf>][] = [
    [[[-402, -573.2], [-392, -573.4], [-391, -568.2], [-401, -568.0]], YST_PAVE_WHITE],
    [[[-391, -573.2], [-383, -573.0], [-384, -568.0], [-390.5, -568.2]], YST_PAVE_CHARCOAL],
    [[[-383, -573.0], [-374, -573.2], [-375, -568.2], [-383.5, -568.0]], YST_PAVE_MID],
    [[[-374, -573.2], [-369.5, -573.0], [-369.5, -568.2], [-374.5, -568.2]], YST_PAVE_WHITE],
  ];
  for (const [ring, mat] of pavePatches) {
    b.prism(clean(ring), PLAZA, PLAZA + 0.025, mat, { top: mat, sides: false, collide: false, occlude: false, reach: 'mid' });
  }

  // 2. Three wide shallow stepped tiers of purple-grey timber-look decking with pale stone edges (yst-03, ref 05)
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

  // 3. Low rectangular stone planter box on the west side of the deck (yst-03, ref 05 left)
  const planter = clean([
    [-404.5, -567.5],
    [-389.0, -567.5],
    [-389.0, -562.8],
    [-404.5, -562.8],
  ]);
  b.prism(planter, deckBase - 0.5, PLAZA + 0.55, PAL.ystStone, { top: PAL.foliageDark, reach: 'mid', occlude: false });
  b.planting(offset(planter, -0.35), { y: PLAZA + 0.52, size: 1.0, density: 1.4 });
  // Signature leafy tree on the west edge of the planter (ref 05 far left)
  b.tree({ x: -403.5, z: -565.5, y: PLAZA + 0.4, radius: 5.5, species: 'broadleaf' });

  // 4. Low white retaining kerb edge along Conservatory Drive (flush enough to keep the YSTCM sign & stepped deck 100% visible, ref 05)
  const retWall = clean([
    [-369.5, -574.5],
    [-368.5, -574.5],
    [-368.5, -567.5],
    [-369.5, -567.5],
  ]);
  const retBase = Math.min(site.ground(-368, -570) - 1.2, PLAZA - 1.2);
  b.prism(retWall, retBase, PLAZA + 0.15, PAL.ystWhite, { top: PAL.ystStone, reach: 'mid', collide: true, occlude: false });
  // Long white concrete bench at the east edge of the main terrace (ref 13)
  b.prism(
    clean([
      [-370.2, -573.2],
      [-369.5, -573.2],
      [-369.5, -568.0],
      [-370.2, -568.0],
    ]),
    PLAZA,
    PLAZA + 0.45,
    PAL.ystWhite,
    { reach: 'near', collide: true, occlude: false },
  );

  // 5. 2022 sloped-top dark slate-grey stone sign slab on a grey granite plinth (ref 05, 10)
  const signA: P2 = [-370.8, -570.6]; // East (higher) end
  const signB: P2 = [-379.0, -570.4]; // West (lower) end
  const sLen = dist2(signA, signB);
  const sT: P2 = [(signB[0] - signA[0]) / sLen, (signB[1] - signA[1]) / sLen];
  const sN = edgeNormal(signA, signB);
  const sPt = (u: number, o: number): P2 => [signA[0] + sT[0] * u + sN[0] * o, signA[1] + sT[1] * u + sN[1] * o];
  // Grey granite plinth below the sign slab (ref 10)
  wallBox(b, signA, signB, -0.04, sLen + 0.04, PLAZA - 0.1, PLAZA + 0.46, -0.28, 0.28, YST_GRANITE, 'mid', true);
  // Sloped-top dark slate stone slab (higher at east end PLAZA + 1.65, tapering gently to west end PLAZA + 1.28)
  slopedSlab(
    b,
    [sPt(0, 0.24), sPt(sLen, 0.24), sPt(sLen, -0.24), sPt(0, -0.24)],
    [PLAZA + 1.65, PLAZA + 1.28, PLAZA + 1.28, PLAZA + 1.65],
    1.2,
    YST_SIGN_SLATE,
    YST_SIGN_SLATE,
    YST_SIGN_SLATE,
    'mid',
  );
  wallText(b, signA, signB, 'YSTCM', {
    fromLeft: 0.45,
    y: PLAZA + 0.56,
    height: 0.54,
    out: 0.27,
    depth: 0.04,
    surface: PAL.ystSignFg,
    font: 'helvetiker_bold',
    reach: 'mid',
  });
  wallText(b, signA, signB, 'YONG SIEW TOH', {
    fromLeft: 4.45,
    y: PLAZA + 1.04,
    height: 0.16,
    out: 0.27,
    depth: 0.03,
    surface: PAL.ystSignFg,
    font: 'helvetiker_regular',
    reach: 'near',
  });
  wallText(b, signA, signB, 'CONSERVATORY', {
    fromLeft: 4.45,
    y: PLAZA + 0.8,
    height: 0.16,
    out: 0.27,
    depth: 0.03,
    surface: PAL.ystSignFg,
    font: 'helvetiker_regular',
    reach: 'near',
  });
  wallText(b, signA, signB, 'of MUSIC', {
    fromLeft: 4.45,
    y: PLAZA + 0.56,
    height: 0.16,
    out: 0.27,
    depth: 0.03,
    surface: PAL.ystSignFg,
    font: 'helvetiker_regular',
    reach: 'near',
  });
}
