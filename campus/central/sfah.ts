import { clean, defineBuilding, dist2, edgeNormal, hash, offset, surf, type Builder, type P2, type P3 } from '../../bake/builder.ts';
import { sheet, strut } from './kit.ts';

/**
 * Shaw Foundation Alumni House (w142080252, 11 Kent Ridge Drive) + BIZ1 glazed link bridge (w142086194).
 *
 * Rebuilt from .audit/realism/refs/shaw-alumni-house/01.jpg..06.jpg (2023):
 * - 01.jpg, 02.jpg, 06.jpg (front & entrance): bowed warm-white plinth (#e2ddd6) with green glass & round
 *   columns, projecting navy-blue box (#2f4e7c, 8 x 2.5 m) near the south end, bold large kite/sliver
 *   faceted blue-grey metallic cladding (#a8c6cb..#3f5a6b) cut by a long slanting 14 m dark slot window
 *   and trios of narrow upright slits, thin oversailing roof (3 m out, dark underside, rising gently north),
 *   rough brown-grey stone entrance tower/gable (#7b746b) with green corner glass, cantilevered white-edged
 *   glass balcony box & curved porch hood; landscaped entrance mound with low white stone sign block
 *   `NUS / SHAW FOUNDATION ALUMNI HOUSE` and rough dark boulders behind.
 * - 04.jpg, 05.jpg (rear east wall): 5 storeys of warm off-white wall (#e4e0dc) over an open ground floor
 *   on round white columns, scattered small square teal windows (#3e8c8a) each under a dark blue-grey hood
 *   (#4d6377), staggered long projecting multi-pane window boxes (4–8 m wide) with white frames, and a tall
 *   vertical strip of grey perforated panels at the south end.
 */

const FLOOR = 20.6,
  GLASS0 = 21.7,
  LIP = 25.6,
  ROOF = 35.6;

const WHITE = surf('render', '#e2ddd6'),
  REAR_WHITE = surf('render', '#e4e0dc'),
  SOFFIT_DARK = surf('render', '#353a40'),
  SOFFIT_PALE = surf('render', '#c9cbca'),
  STONE = surf('concrete', '#7b746b'),
  STONE_DARK = surf('concrete', '#635d55'),
  GREEN = surf('glass', '#2f5a52'),
  TEAL_GLASS = surf('glass', '#3e8c8a'),
  HOOD_BLUE = surf('metal', '#4d6377'),
  BLUE_BOX = surf('render', '#2f4e7c'),
  FRAME = surf('metal', '#d4d8da'),
  GREY = surf('metal', '#8995a0'),
  PERF_GREY = surf('louvre', '#868d94'),
  DARK = surf('render', '#23272b'),
  DECK = surf('membrane', '#a8abaa'),
  SEAM = surf('metal', '#2f3a42'),
  SIGN_WHITE = surf('render', '#ebeae6'),
  SIGN_NAVY = surf('paint', '#16386e'),
  SIGN_DARK = surf('sign', '#2a2e34'),
  HEDGE_LIGHT = surf('hedge', '#6e8c36');

const FACET_PAL = ['#a8c6cb', '#7fa3ae', '#5b7c8c', '#3f5a6b', '#cfe0e0'].map((h) => surf('metal', h));

/** Drive side from the porch round to the point over Hon Sui Sen Drive, bowed as in 01.jpg & 02.jpg. */
const DRIVE: P2[] = [
  [-341.6, 371.2],
  [-337.2, 374.2],
  [-332.6, 379.6],
  [-328.4, 386.6],
  [-322.4, 397.8],
  [-316.2, 409.2],
  [-310.6, 418.8],
];
const DRIVE_Y = [19.4, 19.4, 19.4, 19.3, 17.8, 14.3, 10.6];
function driveY(x: number, z: number) {
  let best = Infinity,
    y = DRIVE_Y[0]!;
  for (let i = 0; i + 1 < DRIVE.length; i++) {
    const [a, c] = [DRIVE[i]!, DRIVE[i + 1]!],
      t = Math.min(1, Math.max(0, ((x - a[0]) * (c[0] - a[0]) + (z - a[1]) * (c[1] - a[1])) / dist2(a, c) ** 2)),
      d = Math.hypot(a[0] + (c[0] - a[0]) * t - x, a[1] + (c[1] - a[1]) * t - z);
    if (d < best) [best, y] = [d, DRIVE_Y[i]! + (DRIVE_Y[i + 1]! - DRIVE_Y[i]!) * t];
  }
  return y;
}
const POINT: P2[] = [...DRIVE, [-293.6, 401.8], [-292.8, 393]];
const REAR: P2[] = [
  [-306.2, 327.1],
  [-280.4, 383.3],
  [-292.5, 392.9],
  [-300, 398],
  [-339.8, 367.4],
  [-329.1, 351.8],
  [-325.5, 347.4],
  [-312.1, 331.1],
];

export default defineBuilding({
  id: 'shaw-foundation-alumni-house',
  replaces: ['w142080252'],
  replacesRoads: ['w142086194'],
  sources: [
    '.audit/realism/refs/shaw-alumni-house/01.jpg, 02.jpg & 06.jpg (KartaView CC BY-SA 4.0, 2023): bowed white base, projecting navy-blue box, large kite/sliver faceted blue-grey cladding with slanting dark slot & triple vertical slits, rising thin roof overhang, rough brown-grey stone entrance tower with cantilevered balcony box & curved porch hood, mound sign & boulders',
    '.audit/realism/refs/shaw-alumni-house/04.jpg & 05.jpg (KartaView CC BY-SA 4.0, 2023): 5-storey warm off-white rear east wall with hooded square teal windows, staggered long projecting multi-pane window boxes, vertical grey perforated panel strip & open round-column ground floor',
    'dossiers/central/sfah-02.jpg: link bridge to BIZ1 and its raking concrete strut',
    'OSM w142080252 footprint, w142086194 bridge',
  ],
  guesses: [
    'north side facing the Kent Ridge Guild House repeats the warm off-white hooded square window rhythm',
    'exact kite/sliver polygon tessellation of the front metallic cladding approximates 01.jpg & 02.jpg in scale and dark/light balance rather than tracing every seam',
    'interior behind the ground lobby glass and rear ground-floor carpark bays',
  ],
  paving: [
    [
      [-341, 370],
      [-335.5, 374],
      [-330, 380.5],
      [-319.5, 400],
      [-309, 418],
      [-318, 424],
      [-328, 405],
      [-337.5, 387],
      [-349, 377],
    ],
  ],
  grades: [
    {
      ring: [...DRIVE.map((_, i) => shift(DRIVE, i, -2.5)), ...DRIVE.map((_, i) => shift(DRIVE, i, 5)).reverse()],
      y: driveY,
      falloff: 3,
    },
  ],
  clearTrees: [[[-348, 368], [-309, 420], [-322, 428], [-356, 386]]],
  build(b, s) {
    rear(b);
    point(b);
    stoneTower(b);
    entranceMound(b, s);
    bridge(b, s.ground(-277, 414));
  },
});

function point(b: Builder) {
  const ring = clean(POINT);
  b.prism(ring, 8, GLASS0, WHITE);
  // Over the drive: green glass recessed behind round white columns, white base rising toward the point
  const inner = offset(ring, -1);
  b.prism(inner, GLASS0, LIP, WHITE);
  const front = DRIVE.slice(0, 5).map((p): P2 => p);
  b.glazing(
    front.map((p, i): P2 => shift(front, i, -0.7)).reverse(),
    {
      y0: GLASS0,
      y1: LIP,
      bay: 1.5,
      glass: GREEN,
      mullion: { width: 0.07, depth: 0.06, surface: FRAME },
      transoms: [GLASS0 + 2.4],
      collide: false,
    },
  );
  for (const i of [0, 1, 2, 3, 4]) {
    const p = shift(front, i, 0.35);
    b.column(p[0], p[1], 0.32, FLOOR - 4, LIP + 0.1, WHITE, 'far');
  }
  const blank = clean([
    [-322.4, 397.8],
    [-316.2, 409.2],
    [-310.6, 418.8],
    [-300.5, 408.8],
    [-304, 400],
  ]);
  b.prism(blank, 8, LIP, WHITE);

  // Projecting navy-blue box (8 x 2.4 m, 1.0 m proud) sticking out of the white base near south end (02.jpg!)
  const bA = DRIVE[4]!; // (-322.4, 397.8)
  const bB = DRIVE[5]!; // (-316.2, 409.2)
  const bL = dist2(bA, bB);
  const bt: P2 = [(bB[0] - bA[0]) / bL, (bB[1] - bA[1]) / bL];
  const bn: P2 = [-bt[1], bt[0]]; // outward SW toward drive
  const bPt = (u: number, o: number): P2 => [bA[0] + bt[0] * u + bn[0] * o, bA[1] + bt[1] * u + bn[1] * o];
  b.prism(clean([bPt(1.0, -0.1), bPt(9.0, -0.1), bPt(9.0, 1.05), bPt(1.0, 1.05)]), 20.8, 23.3, BLUE_BOX, {
    bottom: BLUE_BOX,
    top: BLUE_BOX,
    collide: false,
    reach: 'far',
  });

  // SE service side (02.jpg far right): louvre door & dark blue service bay under overhang
  const [a, c] = [DRIVE[6]!, [-293.6, 401.8] as P2];
  panel(b, a, c, 0.22, 0.3, 10.4, 12.9, surf('louvre', '#8d979d'));
  panel(b, a, c, 0.62, 0.98, 12.5, 18.4, BLUE_BOX);
  panel(b, a, c, 0.66, 0.94, 12.6, 15.4, DARK);

  // Bold faceted upper volume oversailing the plinth (y = LIP .. ROOF, ~10 m tall)
  const upper = offset(ring, 1.45);
  b.prism(upper, LIP, ROOF, SEAM, { bottom: SOFFIT_PALE, top: DECK });
  upper.forEach((p, i) => facets(b, p, upper[(i + 1) % upper.length]!, LIP + 0.05, ROOF));

  // Signature recessed windows slicing the front faceted wall (02.jpg!):
  // 1) Long slanting dark slot window (~14 m long) spanning front segments 3..5
  const sA = upper[3]!;
  const sB = upper[5]!;
  const sn = outwardOf(sA, sB);
  const slotPt = (t: number, y: number, o: number): P3 => [
    sA[0] + (sB[0] - sA[0]) * t + sn[0] * o,
    y,
    sA[1] + (sB[1] - sA[1]) * t + sn[1] * o,
  ];
  b.face(
    [slotPt(0.08, LIP + 1.5, 0.14), slotPt(0.88, LIP + 3.0, 0.14), slotPt(0.88, LIP + 4.05, 0.14), slotPt(0.08, LIP + 2.55, 0.14)],
    [sn[0], 0, sn[1]],
    DARK,
    'far',
  );
  // 2) Upper gallery slot window & two trios of upright narrow vertical slits (02.jpg!)
  for (const [segIdx, t0, t1, y0, y1] of [
    [2, 0.1, 0.85, ROOF - 3.0, ROOF - 1.3],
    [3, 0.15, 0.9, ROOF - 3.2, ROOF - 1.5],
  ] as const) {
    const p = upper[segIdx]!;
    const q = upper[(segIdx + 1) % upper.length]!;
    panel(b, p, q, t0, t1, y0, y1, DARK, 0.14);
  }
  // Trios of narrow upright slit windows (02.jpg)
  for (const [segIdx, baseT, y0] of [
    [3, 0.25, LIP + 3.6],
    [4, 0.45, LIP + 5.2],
  ] as const) {
    const p = upper[segIdx]!;
    const q = upper[(segIdx + 1) % upper.length]!;
    for (let k = 0; k < 3; k++) {
      panel(b, p, q, baseT + k * 0.08, baseT + k * 0.08 + 0.035, y0, y0 + 2.2, DARK, 0.15);
    }
  }

  // Thin dramatic oversailing roof rising gently to the north (3.0 m out, dark underside, collide: false, 01.jpg & 02.jpg!)
  const cap = offset(ring, 3.1);
  // Slope slightly higher at lower z (north end toward stone tower)
  const capY = (p: P2) => ROOF + 0.55 + Math.max(0, (420 - p[1]) * 0.032);
  const topPts: P3[] = cap.map((p) => [p[0], capY(p) + 0.38, p[1]]);
  const botPts: P3[] = cap.map((p) => [p[0], capY(p), p[1]]);
  sheet(b, topPts, DECK, 'always');
  // Underside dark charcoal plane (offset >= 0.38 m below top, reversed winding)
  sheet(b, [...botPts].reverse(), SOFFIT_DARK, 'always');
  // Crisp thin pale fascia edge around perimeter
  for (let i = 0; i < cap.length; i++) {
    const j = (i + 1) % cap.length;
    const n = edgeNormal(cap[i]!, cap[j]!);
    b.face([botPts[i]!, botPts[j]!, topPts[j]!, topPts[i]!], [n[0], 0, n[1]], FRAME, 'always');
  }
  b.prism(offset(ring, 0.4), ROOF, ROOF + 0.85, DARK, { collide: false });
}

/** Rough brown-grey stone entrance tower/gable at north end of front with cantilevered balcony & porch hood (01.jpg, 06.jpg). */
function stoneTower(b: Builder) {
  const towerRing = clean([
    [-343.6, 369.5],
    [-335.2, 376.4],
    [-330.6, 370.8],
    [-339.0, 363.9],
  ]);
  b.prism(towerRing, 18.5, 37.6, STONE, { top: DECK, reach: 'always', collide: true });
  // Subtle horizontal stone coursing strips on the front SW face ([-343.6,369.5] -> [-335.2,376.4])
  const a: P2 = [-343.6, 369.5];
  const c: P2 = [-335.2, 376.4];
  const n = outwardOf(a, c);
  // Green corner glass bay on upper stone tower (01.jpg, 06.jpg)
  panel(b, a, c, 0.42, 0.86, 28.0, 33.8, TEAL_GLASS, 0.1);
  // Cantilevered crisp white-edged glass balcony box projecting 1.8 m from the stone tower (06.jpg!)
  const balcA: P2 = [a[0] + (c[0] - a[0]) * 0.4, a[1] + (c[1] - a[1]) * 0.4];
  const balcB: P2 = [a[0] + (c[0] - a[0]) * 0.88, a[1] + (c[1] - a[1]) * 0.88];
  const balcRing = clean([
    balcA,
    balcB,
    [balcB[0] + n[0] * 1.85, balcB[1] + n[1] * 1.85],
    [balcA[0] + n[0] * 1.85, balcA[1] + n[1] * 1.85],
  ]);
  b.prism(balcRing, 27.1, 28.05, WHITE, { bottom: SOFFIT_PALE, top: WHITE, collide: false, reach: 'far' });
  b.glazing([balcRing[2]!, balcRing[3]!], {
    y0: 28.05,
    y1: 29.15,
    bay: 1.5,
    glass: TEAL_GLASS,
    mullion: { width: 0.05, depth: 0.05, surface: FRAME },
    collide: false,
  });

  // Curved white porch hood projecting over the entrance drop-off (01.jpg, 06.jpg)
  const hood = clean([
    [-341.4, 369.6],
    [-347.4, 372.4],
    [-349.6, 378.4],
    [-344.6, 383.0],
    [-337.4, 380.4],
    [-335.8, 373.8],
  ]);
  b.prism(hood, LIP - 0.55, LIP + 0.25, WHITE, { bottom: SOFFIT_PALE, collide: false, reach: 'always' });
  for (const [x, z] of [
    [-346.0, 374.4],
    [-346.4, 379.6],
  ] as const)
    b.column(x, z, 0.36, 19.0, LIP - 0.55, WHITE, 'far');

  // Stone tower top lettering `SHAW FOUNDATION / ALUMNI HOUSE` (01.jpg)
  const L = dist2(a, c);
  const along: P2 = [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
  b.text('SHAW FOUNDATION', {
    at: [a[0] + along[0] * 1.2 + n[0] * 0.14, 35.6, a[1] + along[1] * 1.2 + n[1] * 0.14],
    along,
    height: 0.52,
    surface: SIGN_NAVY,
    font: 'helvetiker_bold',
    depth: 0.06,
    reach: 'far',
  });
  b.text('ALUMNI HOUSE', {
    at: [a[0] + along[0] * 1.9 + n[0] * 0.14, 34.85, a[1] + along[1] * 1.9 + n[1] * 0.14],
    along,
    height: 0.52,
    surface: SIGN_NAVY,
    font: 'helvetiker_bold',
    depth: 0.06,
    reach: 'far',
  });
}

function shift(line: readonly P2[], i: number, out: number): P2 {
  const a = line[Math.max(0, i - 1)]!,
    c = line[Math.min(line.length - 1, i + 1)]!,
    L = dist2(a, c);
  return [line[i]![0] - ((c[1] - a[1]) / L) * out, line[i]![1] + ((c[0] - a[0]) / L) * out];
}

function outwardOf(p: P2, q: P2): P2 {
  const n = edgeNormal(p, q);
  const k = (p[0] + n[0] + 318) ** 2 + (p[1] + n[1] - 392) ** 2 > (p[0] + 318) ** 2 + (p[1] - 392) ** 2 ? 1 : -1;
  return [n[0] * k, n[1] * k];
}

function panel(b: Builder, p: P2, q: P2, t0: number, t1: number, y0: number, y1: number, s: typeof WHITE, out = 0.09) {
  const n = outwardOf(p, q);
  const at = (t: number, y: number): P3 => [p[0] + (q[0] - p[0]) * t + n[0] * out, y, p[1] + (q[1] - p[1]) * t + n[1] * out];
  b.face([at(t0, y0), at(t1, y0), at(t1, y1), at(t0, y1)], [n[0], 0, n[1]], s, 'far');
}

/** Larger, bolder kite & sliver metallic panels (5–6 m scale) in slate/blue-grey/pale-teal (01.jpg, 02.jpg). */
function facets(b: Builder, p: P2, q: P2, y0: number, y1: number) {
  const L = dist2(p, q),
    n = outwardOf(p, q),
    nu = Math.max(1, Math.round(L / 5.4)),
    nv = 2;
  const at = (i: number, j: number): P3 => {
    const e = i > 0 && i < nu ? 0.65 * (hash(p[0] + i, p[1], j) - 0.5) : 0,
      f = j > 0 && j < nv ? 0.55 * (hash(p[1], i, q[0] + j) - 0.5) : 0,
      t = (i + e) / nu;
    return [p[0] + (q[0] - p[0]) * t + n[0] * 0.09, y0 + ((y1 - y0) * (j + f)) / nv, p[1] + (q[1] - p[1]) * t + n[1] * 0.09];
  };
  const N: P3 = [n[0], 0, n[1]],
    pick = (i: number, j: number, k: number) => FACET_PAL[Math.floor(hash(p[0] + i * 2.9, j + 1.1, q[1] + k * 4.7) * FACET_PAL.length)]!;
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const [a, c, d, e] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      if (hash(i, j, p[0]) > 0.48) {
        b.face([a, c, d], N, pick(i, j, 0), 'far');
        b.face([a, d, e], N, pick(i, j, 1), 'far');
      } else {
        b.face([a, c, e], N, pick(i, j, 0), 'far');
        b.face([c, d, e], N, pick(i, j, 1), 'far');
      }
    }
}

/** Rear east wing: 5 storeys warm off-white, hooded square teal windows, staggered long window boxes, vertical perforated strip & open column ground (04.jpg). */
function rear(b: Builder) {
  const ring = clean(REAR);
  // Recessed ground floor under open round-column colonnade (04.jpg bottom)
  b.prism(offset(ring, -2.6), 14.5, FLOOR, REAR_WHITE);
  // Main 5-storey warm off-white block (y = FLOOR .. ROOF + 0.6)
  b.prism(ring, FLOOR, ROOF + 0.6, REAR_WHITE, { top: DECK, bottom: SOFFIT_PALE, reach: 'always', collide: true });
  b.roof(ring, ROOF, 0.6, DECK, REAR_WHITE);
  b.roofPlant(ring, ROOF, surf('louvre', '#b4b9ba'));

  // Primary rear east facade: edge [0->1] (-306.2, 327.1) -> (-280.4, 383.3), L = 61.8 m, facing ENE
  const pN = REAR[0]!; // north end (-306.2, 327.1)
  const pS = REAR[1]!; // south end (-280.4, 383.3)
  const L = dist2(pN, pS);
  const t: P2 = [(pS[0] - pN[0]) / L, (pS[1] - pN[1]) / L]; // north -> south
  const n = edgeNormal(pN, pS); // outward ENE (0.91, -0.42)
  const pt = (u: number, o: number): P2 => [pN[0] + t[0] * u + n[0] * o, pN[1] + t[1] * u + n[1] * o];
  const boxAlong = (u0: number, u1: number, y0: number, y1: number, o0: number, o1: number, s: typeof WHITE, reach: 'far' | 'mid' | 'near' = 'mid') =>
    b.prism(clean([pt(u0, o0), pt(u1, o0), pt(u1, o1), pt(u0, o1)]), y0, y1, s, {
      bottom: s,
      top: s,
      reach,
      collide: false,
      occlude: false,
    });

  // Open ground floor round white colonnade along the east rear edge (04.jpg bottom)
  for (let u = 4.0; u < L - 3.0; u += 6.8) {
    const col = pt(u, -0.45);
    b.column(col[0], col[1], 0.34, 15.0, FLOOR + 0.1, REAR_WHITE, 'far');
  }

  // Tall vertical strip of grey perforated panels near the south end (04.jpg far left!)
  boxAlong(L - 8.2, L - 5.4, FLOOR + 0.8, ROOF - 0.8, 0.04, 0.24, PERF_GREY, 'far');
  for (const hy of [FLOOR + 4.4, FLOOR + 8.0, FLOOR + 11.6]) {
    boxAlong(L - 8.4, L - 5.2, hy, hy + 0.18, 0.04, 0.42, HOOD_BLUE, 'mid');
  }

  // Four upper storeys of staggered small hooded square teal windows + long projecting window boxes (04.jpg!)
  // Defined per floor: list of long projecting window boxes [u0, u1] (metres from north end)
  const longBoxes: [number, number][][] = [
    [[24.0, 31.8]], // Floor 2
    [
      [12.0, 20.6],
      [35.0, 43.2],
    ], // Floor 3
    [[30.0, 40.5]], // Floor 4
    [[5.5, 13.5]], // Floor 5
  ];
  const floorH = 3.5;
  for (let fl = 0; fl < 4; fl++) {
    const y0 = FLOOR + 1.1 + fl * floorH;
    const y1 = y0 + 1.55;
    const boxes = longBoxes[fl]!;
    // Long projecting multi-pane window boxes (white frame, teal glass, mullions, dark blue-grey top hood)
    for (const [b0, b1] of boxes) {
      boxAlong(b0, b1, y0 - 0.1, y1 + 0.1, 0.02, 0.52, REAR_WHITE, 'far');
      boxAlong(b0 + 0.14, b1 - 0.14, y0, y1, 0.5, 0.58, TEAL_GLASS, 'far');
      boxAlong(b0 - 0.15, b1 + 0.15, y1 + 0.1, y1 + 0.26, 0.04, 0.72, HOOD_BLUE, 'far');
      for (let mu = b0 + 0.9; mu < b1 - 0.4; mu += 0.85) {
        boxAlong(mu - 0.04, mu + 0.04, y0, y1, 0.54, 0.62, FRAME, 'near');
      }
    }
    // Small square teal windows (1.35 m wide) with individual projecting dark blue-grey hoods (1.6 m wide)
    for (let u = 4.2; u < L - 10.2; u += 3.9) {
      const overlaps = boxes.some(([b0, b1]) => u + 1.8 > b0 - 0.8 && u < b1 + 0.8);
      if (overlaps) continue;
      boxAlong(u, u + 1.35, y0, y1, 0.04, 0.14, TEAL_GLASS, 'far');
      boxAlong(u - 0.14, u + 1.49, y1 + 0.02, y1 + 0.18, 0.04, 0.46, HOOD_BLUE, 'mid');
    }
  }

  // North side facing Guild House (guess): repeat hooded square teal windows sparsely
  const nA = REAR[4]!;
  const nB = REAR[5]!;
  const nL = dist2(nA, nB);
  const nt: P2 = [(nB[0] - nA[0]) / nL, (nB[1] - nA[1]) / nL];
  const nn = edgeNormal(nA, nB);
  const nPt = (u: number, o: number): P2 => [nA[0] + nt[0] * u + nn[0] * o, nA[1] + nt[1] * u + nn[1] * o];
  for (let fl = 0; fl < 4; fl++) {
    const y0 = FLOOR + 1.1 + fl * floorH;
    for (let u = 3.0; u < nL - 3.0; u += 4.5) {
      b.prism(clean([nPt(u, 0.04), nPt(u + 1.3, 0.04), nPt(u + 1.3, 0.14), nPt(u, 0.14)]), y0, y0 + 1.5, TEAL_GLASS, {
        reach: 'mid',
        collide: false,
      });
      b.prism(clean([nPt(u - 0.12, 0.04), nPt(u + 1.42, 0.04), nPt(u + 1.42, 0.42), nPt(u - 0.12, 0.42)]), y0 + 1.5, y0 + 1.66, HOOD_BLUE, {
        reach: 'mid',
        collide: false,
      });
    }
  }
}

/** Entrance lawn mound with low white stone sign block `NUS / SHAW FOUNDATION ALUMNI HOUSE` & rough boulders (01.jpg). */
function entranceMound(b: Builder, s: { ground(x: number, z: number): number }) {
  // Low white stone sign wall 5.0 x 1.4 m facing Kent Ridge Drive (SW), clear of drive & pavement
  const sL: P2 = [-342.4, 396.8];
  const sR: P2 = [-338.2, 399.5];
  const L = dist2(sL, sR);
  const along: P2 = [(sR[0] - sL[0]) / L, (sR[1] - sL[1]) / L];
  const out: P2 = [-along[1], along[0]]; // SW toward Kent Ridge Drive
  const gSign = Math.min(s.ground(sL[0], sL[1]), s.ground(sR[0], sR[1]));
  const sp = (u: number, o: number): P2 => [sL[0] + along[0] * u + out[0] * o, sL[1] + along[1] * u + out[1] * o];
  b.prism(clean([sp(0, 0), sp(L, 0), sp(L, 0.45), sp(0, 0.45)]), gSign - 0.6, gSign + 1.35, SIGN_WHITE, {
    top: SIGN_WHITE,
    reach: 'far',
    collide: true,
  });
  // Navy blue NUS stripe along bottom & left badge
  b.prism(clean([sp(0, 0.44), sp(L, 0.44), sp(L, 0.5), sp(0, 0.5)]), gSign + 0.05, gSign + 0.2, SIGN_NAVY, {
    reach: 'mid',
    collide: false,
  });
  b.text('NUS', {
    at: [sp(0.4, 0.49)[0], gSign + 0.72, sp(0.4, 0.49)[1]],
    along,
    height: 0.34,
    surface: SIGN_NAVY,
    font: 'helvetiker_bold',
    depth: 0.04,
    reach: 'far',
  });
  b.text('SHAW FOUNDATION', {
    at: [sp(1.7, 0.49)[0], gSign + 0.9, sp(1.7, 0.49)[1]],
    along,
    height: 0.24,
    surface: SIGN_DARK,
    font: 'helvetiker_bold',
    depth: 0.03,
    reach: 'mid',
  });
  b.text('ALUMNI HOUSE', {
    at: [sp(1.9, 0.49)[0], gSign + 0.56, sp(1.9, 0.49)[1]],
    along,
    height: 0.24,
    surface: SIGN_DARK,
    font: 'helvetiker_bold',
    depth: 0.03,
    reach: 'mid',
  });
  // Low bright yellow-green hedge bed right in front of the sign block (01.jpg)
  b.prism(clean([sp(-0.3, 0.7), sp(L + 0.3, 0.7), sp(L + 0.3, 1.55), sp(-0.3, 1.55)]), gSign - 0.4, gSign + 0.52, HEDGE_LIGHT, {
    top: HEDGE_LIGHT,
    reach: 'mid',
    collide: false,
  });
  // Three rough faceted brown-grey boulders behind the sign block (01.jpg)
  for (const [bx, bz, r, h] of [
    [-343.6, 392.4, 1.35, 1.55],
    [-340.5, 393.8, 1.15, 1.35],
    [-336.8, 395.5, 1.05, 1.15],
  ] as const) {
    const gb = s.ground(bx, bz);
    const poly = clean(
      Array.from({ length: 7 }, (_, i) => {
        const ang = (i / 7) * Math.PI * 2;
        const rad = r * (0.78 + 0.35 * hash(bx, i, bz));
        return [bx + Math.cos(ang) * rad, bz + Math.sin(ang) * rad] as P2;
      }),
    );
    b.prism(poly, gb - 0.5, gb + h, STONE_DARK, { top: STONE, reach: 'mid', collide: true });
  }
  // Framing raintrees along Kent Ridge Drive lawn edge (01.jpg, 03.jpg)
  b.tree({ x: -347.0, z: 386.0, radius: 5.5, species: 'raintree' });
  b.tree({ x: -327.0, z: 406.0, radius: 5.8, species: 'raintree' });
}

/** Glazed link bridge to BIZ1, held up by one bold raking strut (sfah-02.jpg, biz1/01.jpg). */
function bridge(b: Builder, foot: number) {
  const a: P2 = [-292.2, 393.6],
    c: P2 = [-266.4, 432.4],
    L = dist2(a, c),
    t: P2 = [(c[0] - a[0]) / L, (c[1] - a[1]) / L],
    n: P2 = [-t[1], t[0]],
    y = 27.2,
    p = (s: number, o: number): P2 => [a[0] + t[0] * s + n[0] * o, a[1] + t[1] * s + n[1] * o],
    box = (s0: number, s1: number, o0: number, o1: number) => clean([p(s0, o0), p(s1, o0), p(s1, o1), p(s0, o1)]);
  b.prism(box(0, L, -1.7, 1.7), y - 1.1, y, WHITE, { bottom: GREY });
  b.floor(box(0, L, -1.6, 1.6), y);
  b.prism(box(0, L, -1.9, 1.9), y + 2.9, y + 3.12, GREY, { bottom: SOFFIT_PALE, collide: false });
  for (const o of [-1.65, 1.65]) {
    b.barrier([p(0, o), p(L, o)], y, y + 3);
    for (let s = 0; s <= L; s += L / 18)
      b.box([p(s, o)[0], y, p(s, o)[1]], [0.1, 2.9, 0.1], GREY, { yaw: Math.atan2(t[1], t[0]), reach: 'far' });
    for (const h of [0.55, 1.1])
      strut(b, [p(0, o)[0], y + h, p(0, o)[1]], [p(L, o)[0], y + h, p(L, o)[1]], 0.06, 0.06, GREY);
  }
  const top = p(L * 0.52, 0),
    low = p(L * 0.86, 0);
  strut(b, [top[0], y - 1, top[1]], [low[0], Math.min(foot, 11) - 1.5, low[1]], 1.5, 1.1, WHITE, 'far');
}
