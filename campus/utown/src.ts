import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  fillet,
  offset,
  resample,
  spline,
  surf,
  type Builder,
  type P2,
  type P3,
} from '../../bake/builder.ts';
import {
  band,
  cell,
  colonnade,
  extrude,
  frame,
  LV,
  oval,
  PAL,
  planter,
  quad,
  ribbon,
  shift,
  sign,
  strut,
  windingStair,
} from './kit.ts';
import { COURT_LINE, COURT_ROOF, DRUM, GLASS_BAR, GLASS_LINE, HOLLOW, rect, U_END, U_GLASS, W } from './src-frame.ts';

/**
 * Stephen Riady Centre: separate volumes round open streets. Heights on the Town Green side are read off src-01 with the
 * camera given in green.ts; the disc comes out level, 37 m across, its rim 28.4 to 29.4 m above sea level.
 */
const L1 = LV.srcL1,
  L2 = LV.plaza,
  L3 = LV.srcL3,
  POOL = 19.9;
const WHITE = PAL.white,
  SOFFIT = PAL.whiteShade,
  ROOF_METAL = surf('metal', '#c1b9b4'),
  ROOF_SEAM = surf('metal', '#8f8780'),
  DISC_LATTICE = surf('metal', '#57524e'),
  DISC_COPPER = surf('metal', '#7c4f3f'),
  DISC_GLASS = surf('glass', '#7ea4b8'),
  WARM_GLOW = surf('interior', '#f0dec0'),
  ROCK_WALL = surf('concrete', '#b9886e'),
  POOL_CYAN = surf('water', '#2bb8da'),
  POOL_MOSAIC = surf('render', '#263b5e'),
  LIGHT_TUBE = surf('sign', '#f7f5ee');
const reversed = (p: readonly P2[]) => p.slice().reverse();
/** Face of the pool block from its north corner to the nose under the disc. */
const POOL_FRONT = spline(
  [
    [-447, -977],
    [-444.8, -963.5],
    [-441.6, -952],
    [-438.4, -941],
    [-436.4, -934.6],
    [-436.4, -928.4],
    [-439.4, -924.6],
    [-445.6, -923.6],
  ],
  4,
);
const POOL_BLOCK = clean([...POOL_FRONT, [-453, -925], [-463, -935], [-468.5, -973.4], [-455.5, -974.6]]);
/** Edge of the level 2 terrace below the name, and of the thin awning under it. */
const TERRACE = spline(
  [
    [-446.4, -975],
    [-443.4, -962],
    [-438.8, -946],
    [-435.6, -939],
    [-432, -932],
    [-431.6, -926.6],
    [-435, -922.6],
    [-441, -921.4],
  ],
  4,
);
const POOL_WATER = clean([
  ...shift(
    POOL_FRONT.filter((p) => p[1] > -971.5 && p[1] < -940),
    -0.75,
  ),
  [-441.6, -937.6],
  [-446.4, -938],
  [-450.2, -941.4],
  [-453, -946.4],
  [-452.8, -951],
  [-452.6, -955.6],
  [-454, -961.4],
  [-453, -966],
  [-450.4, -969.7],
]);
const DISC: P2 = [-427.9, -921.2],
  DISC_R = 18.5,
  DISC_Y = 28.35;

export default defineBuilding({
  id: 'utown-src',
  replaces: ['w125774787', 'w438349842', 'w1136122283'],
  replacesRoads: ['w439272336', 'w438349836'],
  sources: [
    'KartaView 1872629177 (2023-03-09, CC BY-SA 4.0): College Avenue West drop-off porch, soffit, struts, map board, tan terrace wall, columns, door',
    'dossiers/utown-core/src-01.jpg, src-02.jpg and .audit/realism/refs/stephen-riady-centre/01,03,04,12,13,14.jpg: Town Green side, translucent glass-and-lattice disc with copper-brown inner rim, forum planters & light tubes, warm-lit hollow galleries, infinity pool deck & pergola, name, openings',
    '.audit/realism/refs/stephen-riady-centre/02,05..07,10,11.jpg: College Avenue West stepped teardrop entry canopy, oval flower island, stair light posts, blue figure sculpture, champagne-silver standing-seam hall roofs with white gables, inner street skylight strips and brown rock-climbing wall',
    'dossiers/utown-core/create-02.jpg: open food court end, winding stair, black curtain wall, metal roofs, planters',
    'DP Architects plans and section (view only, docs/sources/utown-core.md section 1): volumes, streets, south-west entry; east-tip stair open to the sky, curved, black treads in a white curved parapet, level 1 to level 2 to the level-3 roof garden (L1 to L3 plans)',
    'OSM w125774787 outline',
  ],
  guesses: [
    'elevations of the lecture and rehearsal blocks and both sports halls towards the streets and College Avenue West',
    'height and exact outline of the south-west entry canopy and exact placement of inner street rock-climbing wall',
    'inside of the pool office and the gallery floors behind the hollow wall',
    'east-tip stair: drum centre, radii and arc (plan fit about 5 m), one even flight per storey with no intermediate landing, so treads are ~0.5 m on the lower flight and ~0.3 m on the upper; real step count unknown',
    'porch w1136122283: canopy height (~L1 + 3.3 m), tan wall length, column spacing and door width, all read off one panorama (KartaView 1872629177)',
  ],
  build(b, site) {
    // OSM draws one corner across the drop-off loop (w1145117020), which KartaView 1872628681 shows clear.
    const outline = clean(site.def('w125774787').poly.filter(([x, z]) => !(x < -480 && x > -482 && z < -872 && z > -877)));
    // --- Level 1: one paved floor for the streets, on a coursed stone base towards College Avenue West.
    b.prism(offset(outline, -0.15), 4.6, L1, PAL.stone, { top: surf('paver', '#a3a19a'), occlude: false });
    glassBlock(b);
    foodCourtShell(b);
    hollowWall(b);
    poolBlock(b);
    disc(b);
    halls(b);
    lectureBlocks(b);
    southWestEntry(b);
    // Porch roof & covered drop-off bay on College Avenue West (OSM w1136122283 + taxi stand, bench, map board).
    // KartaView 1872629177 (2023-03-09, from (-443.4, -837.3)): the drive-in bay is at road level under a deep
    // canopy with a brown metal soffit and no posts on the road side.
    const porch = clean(site.def('w1136122283').poly);
    // The photo shows the bay at road level; the floor still sits on the highest corner until a ground patch cuts the
    // verge down there (the terrain rises toward the wall).
    const pg = Math.max(...porch.map((p) => site.ground(p[0], p[1])));
    const pFloor = pg + 0.16;
    // KartaView 1872629177, rear view: the soffit sits about 1.4 wall heights above the tan wall's top, i.e. roughly
    // level 1 + 3.3 m (low confidence: one panorama, scaled by the ~2.3 m drop from level 1 to the bay).
    const pCeil = L1 + 3.3;
    b.prism(porch, pg - 0.9, pFloor, PAL.kerb, { top: PAL.granite, occlude: false, reach: 'mid' });
    b.prism(porch, pCeil, pCeil + 0.36, WHITE, { bottom: PAL.vault, top: PAL.deck, reach: 'far' });
    // Back of the bay, read off the same panorama (low confidence on lengths): the level-1 terrace edge (the SRC
    // outline here, ~2.3 m above the bay) is faced in large tan tiles with a tiled upstand on top for its west ~6.4 m (photo order west to east: tan wall, map board, door);
    // three round white columns stand on the terrace behind it up to the soffit; the east end is a white wall with a
    // dark double door at drive level (no steps or ramp visible from the road). The road side has no posts.
    const pw = frame(porch[0], porch[3]);
    // clean() leaves the frame running east to west here, so the door end is u = 0.
    const tan0 = Math.max(1.6, pw.L - 6.4);
    b.prism(cell(pw, tan0, pw.L, -0.25, 0.05), pg - 0.9, L1, PAL.tan, { reach: 'mid' });
    b.prism(cell(pw, tan0, pw.L, -0.6, -0.3), L1, L1 + 1.1, PAL.tan, { reach: 'mid' });
    for (const f of [0.18, 0.5, 0.82]) {
      const [cx, cz] = pw.at(tan0 + (pw.L - tan0) * f, -1.4);
      b.column(cx, cz, 0.28, L1, pCeil, WHITE, 'mid');
    }
    b.prism(cell(pw, 0, tan0, -0.3, 0.05), pg - 0.9, pCeil, WHITE, { reach: 'mid' });
    b.prism(cell(pw, tan0 / 2 - 0.75, tan0 / 2 + 0.75, 0.05, 0.1), pFloor, pFloor + 2.4, PAL.darkMetal, {
      reach: 'near',
      collide: false,
    });
    // Bench and wayfinding map board under the drop-off porch (OSM n10591242270); the board's dark blue body and
    // orange top are from KartaView 1872629177.
    const pf = pw;
    b.prism(cell(pf, 1.4, 3.6, 0.5, 1.05), pFloor, pFloor + 0.46, PAL.graniteDark, { reach: 'near' });
    b.prism(cell(pf, 4.6, 6.2, 0.45, 0.65), pFloor, pFloor + 2.1, PAL.nusBlue, { reach: 'near' });
    b.prism(cell(pf, 4.6, 6.2, 0.44, 0.66), pFloor + 1.9, pFloor + 2.15, PAL.nusOrange, { reach: 'near', collide: false });
  },
});

/** Black curtain wall floating over a recessed shopfront, under a thick white fascia. */
function glassBlock(b: Builder) {
  const inner = shift(GLASS_LINE, -4.6);
  const slab = clean(GLASS_BAR);
  b.glazing(inner, {
    y0: L1,
    y1: 13.2,
    bay: 2.2,
    glass: PAL.shopGlass,
    mullion: { width: 0.08, depth: 0.1, surface: PAL.iron },
    transoms: [L1 + 2.6],
  });
  b.prism(clean([...shift(GLASS_LINE, -4.8), W(U_GLASS, 0.4), W(U_END, 0.4), W(U_END, 12)]), L1, 13.6, PAL.offWhite, {
    bottom: false,
  });
  colonnade(b, shift(GLASS_LINE.slice(4, -4), -1.5), 7.6, 0.42, L1 - 0.4, 13.2, WHITE);
  // two broad steps down to the promenade
  for (let i = 0; i < 2; i++)
    b.prism(
      band(GLASS_LINE.slice(2, -3), 0.4 + i * 0.45, -0.6),
      LV.walk - 0.4,
      L1 - i * 0.075 - 0.01,
      PAL.graniteDark,
      { reach: 'mid', occlude: false },
    );
  b.prism(slab, 13.1, L2, SOFFIT, { bottom: SOFFIT, top: PAL.floor });
  fascia(b, GLASS_LINE, [
    [-0.6, 13.02],
    [0.1, 13.02],
    [0.42, 13.2],
    [0.42, 14.55],
    [0.25, 14.85],
    [0, 14.9],
  ]);
  b.glazing(GLASS_LINE, {
    y0: 14.88,
    y1: 25.7,
    bay: 1.35,
    glass: PAL.blackGlass,
    mullion: { width: 0.06, depth: 0.1, surface: PAL.iron },
  });
  b.prism(slab, L3 - 0.55, L3, SOFFIT, { bottom: PAL.ceiling, sides: false });
  b.prism(slab, 25.6, 27.4, SOFFIT, { top: PAL.hedge, bottom: SOFFIT });
  fascia(b, GLASS_LINE, [
    [-0.3, 25.55],
    [0.7, 25.62],
    [1.0, 25.95],
    [1.0, 26.9],
    [0.85, 27.9],
    [0.35, 28.6],
    [-0.4, 28.9],
    [-0.9, 28.9],
    [-0.9, 27.4],
  ]);
  // street side of the upper floor and the return towards the food court roof
  const street = frame(W(U_GLASS, 0), W(U_END, 0));
  b.prism(cell(street, 0, street.L, 0, 0.25), L3, 28.2, WHITE);
  for (let i = 0; i < 15; i++) quadWindow(b, street, 2 + i * 3.2, L3 + 1.1, 1.8, 2.2, 0.27);
  const ret = frame(W(U_GLASS, 0), W(U_GLASS, 27.4));
  b.prism(cell(ret, 0, ret.L, -0.12, 0.12), COURT_ROOF, 28.2, WHITE);
  const west = frame(W(U_END, 0), W(U_END, 17));
  b.glazing([west.at(west.L, 0), west.at(0, 0)], {
    y0: L3,
    y1: 25.6,
    bay: 1.6,
    glass: PAL.blackGlass,
    mullion: { width: 0.06, depth: 0.08, surface: PAL.iron },
  });
  for (const [x, z, yaw] of [
    [-397.4, -905.6, 0.64],
    [-408.6, -914.3, 0.66],
  ] as const) {
    planter(b, oval([x, z], 5, 1.5, yaw, 18), LV.walk, 0.5, WHITE, 1.3);
    for (const k of [-3, 0.4, 3.2])
      b.tree({ x: x + Math.cos(yaw) * k, z: z + Math.sin(yaw) * k, radius: 1.1, species: 'ornamental' });
  }
}

/** An open path wearing a moulded profile: each point is [out, height]. */
function fascia(b: Builder, path: readonly P2[], prof: readonly P2[], s = WHITE, reach: 'always' | 'far' = 'always') {
  const rows = prof.map((p) => shift(path, p[0]));
  for (let k = 0; k < prof.length - 1; k++) {
    const dy = prof[k + 1][1] - prof[k][1],
      dx = prof[k + 1][0] - prof[k][0];
    for (let i = 0; i < path.length - 1; i++) {
      const n = edgeNormal(path[i], path[i + 1]),
        p = (r: number, j: number): P3 => [rows[r][j][0], prof[r][1], rows[r][j][1]];
      const N: P3 = [n[0] * dy, -dx, n[1] * dy];
      quad(b, [p(k, i), p(k, i + 1), p(k + 1, i + 1), p(k + 1, i)], N, dy < 0.12 && dx > 0 ? SOFFIT : s, reach);
    }
  }
}

function quadWindow(
  b: Builder,
  f: ReturnType<typeof frame>,
  u: number,
  y: number,
  w: number,
  h: number,
  out: number,
  trim = PAL.darkMetal,
) {
  const q = (u0: number, u1: number, y0: number, y1: number, o: number): [P3, P3, P3, P3] => {
    const p = f.at(u0, o),
      r = f.at(u1, o);
    return [
      [p[0], y0, p[1]],
      [r[0], y0, r[1]],
      [r[0], y1, r[1]],
      [p[0], y1, p[1]],
    ];
  };
  b.face(q(u - 0.12, u + w + 0.12, y - 0.12, y + h + 0.12, out), [f.n[0], 0, f.n[1]], trim, 'mid');
  b.face(q(u, u + w, y, y + h, out + 0.03), [f.n[0], 0, f.n[1]], PAL.blackGlass, 'mid');
}

/** East end: open food court between round columns, shops under it, roof garden above, winding stair at the tip. */
function foodCourtShell(b: Builder) {
  const front = COURT_LINE,
    inner = shift(front, -5);
  const floor = clean([...front, W(-1, 26), W(0, 0), W(U_GLASS, 0), W(U_GLASS, 29)]);
  b.glazing(inner, {
    y0: L1,
    y1: 13.4,
    bay: 2.4,
    glass: PAL.shopGlass,
    mullion: { width: 0.08, depth: 0.1, surface: PAL.iron },
    transoms: [L1 + 2.6],
  });
  b.prism(clean([...shift(front, -5.2), W(1.5, 0.4), W(U_GLASS, 0.4)]), L1, 13.6, PAL.offWhite);
  b.prism(floor, 13.6, L2, SOFFIT, { bottom: SOFFIT, top: PAL.floor });
  b.prism(rect(U_GLASS - 0.3, U_GLASS + 1, 0, 29), 13.6, L2 - 0.01, SOFFIT, { bottom: SOFFIT, top: PAL.floor });
  // white sill band; its glass-free openings run to the roof
  b.prism(band(front, -0.25, 0.12), 13.5, 15.55, WHITE);
  const wraps = ['#c8552f', '#24446e', '#2d62a8', '#7a2f28', '#c8552f'],
    cols = resample(shift(front, -0.7), 5.6);
  cols.slice(0, -1).forEach((p, i) => {
    b.column(p[0], p[1], 0.36, L1 - 0.4, 13.6, WHITE, 'far');
    b.column(p[0], p[1], 0.39, L1 + 0.3, L1 + 2.7, surf('sign', wraps[i % wraps.length]), 'near');
    b.column(p[0], p[1], 0.36, L2, COURT_ROOF, WHITE, 'far');
  });
  // tilted dark awning sashes, two rows
  const f = frame(W(33.2, 29.75), W(3.5, 28.35));
  for (let i = 0; i < 24; i++)
    for (const [y, tilt] of [
      [17.7, 1.15],
      [20.3, 0.7],
    ] as const) {
      const u = 0.6 + i * 1.22;
      if (u > f.L - 1.3) continue;
      const a = f.at(u, -0.1),
        c = f.at(u + 1.12, -0.1),
        d = f.at(u + 1.12, -0.1 + tilt),
        e = f.at(u, -0.1 + tilt),
        lo = y - Math.sqrt(1.6 * 1.6 - tilt * tilt);
      quad(
        b,
        [
          [a[0], y, a[1]],
          [c[0], y, c[1]],
          [d[0], lo, d[1]],
          [e[0], lo, e[1]],
        ],
        null,
        PAL.blackGlass,
        'mid',
      );
      strut(b, [a[0], y, a[1]], [e[0], lo, e[1]], 0.05, PAL.iron, 'near');
    }
  b.railing([f.at(0, -0.15), f.at(f.L, -0.15)], 17.75, 0.02, PAL.iron);
  // white wall with a pair of slots beside the glazed block
  const pier = frame(W(U_GLASS - 0.2, 29.2), W(33.4, 29.8));
  b.prism(cell(pier, 0, pier.L, -0.3, 0.1), 15.5, COURT_ROOF, WHITE);
  for (const [u, w] of [
    [0.6, 0.5],
    [1.5, 0.7],
    [2.6, 0.4],
    [3.4, 0.6],
  ])
    quadWindow(b, pier, u, 17, w, 3.4, 0.13);
  // roof garden
  b.prism(floor, COURT_ROOF - 0.5, COURT_ROOF, SOFFIT, { bottom: SOFFIT, top: PAL.deck });
  fascia(b, front, [
    [-0.4, COURT_ROOF - 0.55],
    [0.8, COURT_ROOF - 0.5],
    [1.05, COURT_ROOF - 0.2],
    [1.05, COURT_ROOF + 0.55],
    [0.8, COURT_ROOF + 1],
    [0.2, COURT_ROOF + 1.15],
    [-0.4, COURT_ROOF + 1.15],
    [-0.4, COURT_ROOF],
  ]);
  b.railing(shift(front, -0.6), COURT_ROOF, 1.7, PAL.steel, PAL.railGlass);
  b.planting(band(front.slice(0, -1), -1, -4.4), { y: COURT_ROOF, size: 2.4, density: 1.6 });
  b.planting(rect(12, 36, 3, 18), { y: COURT_ROOF, size: 1.8, density: 0.8 });
  const lift = rect(2, 7.4, 15, 20.5);
  b.prism(lift, COURT_ROOF, 27.6, WHITE);
  quadWindow(b, frame(lift[2], lift[3]), 1.2, 24.9, 0.6, 0.9, 0.03);
  b.railing([W(1.6, 0.3), W(U_GLASS, 0.3)], COURT_ROOF, 1.15, PAL.steel, PAL.railGlass);

  // The stair: two flights, both rising from the green end round to the east.
  const run = {
    c: DRUM.c,
    r0: DRUM.r0,
    r1: DRUM.r1,
    a0: DRUM.a0,
    a1: DRUM.a1,
    tread: surf('concrete', '#3d3f40'),
    side: WHITE,
  };
  windingStair(b, { ...run, y0: L1, y1: L2 });
  windingStair(b, { ...run, y0: L2, y1: COURT_ROOF, wall: 1.25 });
  const arc = (r: number, a: number): P2 => [DRUM.c[0] + r * Math.cos(a), DRUM.c[1] + r * Math.sin(a)],
    ring = (r0: number, r1: number, a0: number, a1: number) => {
      const s = Array.from({ length: 9 }, (_, i) => a0 + ((a1 - a0) * i) / 8);
      return [...s.map((a) => arc(r1, a)), ...s.reverse().map((a) => arc(r0, a))];
    };
  // landings where the flights meet the floors
  b.prism(ring(3, DRUM.r1, DRUM.a1, DRUM.a1 + 0.42), L2 - 0.4, L2, SOFFIT, { bottom: SOFFIT, top: PAL.floor });
  b.prism(ring(3, DRUM.r1, DRUM.a1, DRUM.a1 + 0.42), COURT_ROOF - 0.4, COURT_ROOF, SOFFIT, {
    bottom: SOFFIT,
    top: PAL.deck,
  });
  b.prism(
    clean([W(1, 0), W(0.6, 26), ...ring(0, 9.6, DRUM.a0, DRUM.a1 + 0.1).slice(0, 9), arc(3, DRUM.a1 + 0.42)]),
    COURT_ROOF - 0.4,
    COURT_ROOF - 0.01,
    SOFFIT,
    { bottom: SOFFIT, top: PAL.deck },
  );
  ribbon(
    b,
    reversed(ring(0, DRUM.r1, DRUM.a1, DRUM.a1 + 0.42).slice(0, 9)),
    Array(9).fill(COURT_ROOF - 0.55),
    1.8,
    0.14,
    WHITE,
  );
  ribbon(
    b,
    reversed(ring(0, DRUM.r1, DRUM.a1 + 0.14, DRUM.a1 + 0.42).slice(0, 9)),
    Array(9).fill(L2 - 0.55),
    1.7,
    0.14,
    WHITE,
  );
  b.prism(ring(0.4, 0.9, 0, 6.28), L1, COURT_ROOF, WHITE, { collide: true });
  b.planting(ring(12.7, 14.2, DRUM.a0 + 0.35, DRUM.a1), { size: 0.8, density: 3 });
}

/** The hollow white wall: two gallery floors open to the green and to the street behind, scattered small windows. */
function hollowWall(b: Builder) {
  const back = shift(HOLLOW, -4.6);
  const f = (i0: number, i1: number, y0: number, y1: number) =>
    b.prism(band(HOLLOW.slice(i0, i1 + 1), -0.45, 0), y0, y1, WHITE, { bottom: SOFFIT });
  const last = HOLLOW.length - 1,
    a = 5,
    z = 15;
  // solid ends, slabs between openings, then the parapet the disc columns stand on
  f(0, a, 13.4, 26.3);
  f(z, last, 13.4, 26.3);
  f(a, z, 13.4, 15.5);
  f(a, z, 18.9, 20.5);
  f(a, z, 23.4, 26.3);
  fascia(b, HOLLOW, [
    [0, 24.6],
    [0.45, 25.1],
    [0.55, 25.9],
    [0.3, 26.5],
    [-0.5, 26.6],
  ]);
  for (const y of [L2, L3])
    b.prism([...HOLLOW, ...reversed(back)], y - 0.6, y, SOFFIT, { bottom: WARM_GLOW, top: PAL.floor });
  b.prism([...HOLLOW, ...reversed(back)], 25.2, 25.6, SOFFIT, { bottom: WARM_GLOW, top: PAL.deck });
  for (const y of [L2, L3]) b.railing(back.slice(0, 16), y, 1.1, PAL.iron);
  for (const p of resample(shift(HOLLOW.slice(a, z + 1), -0.9), 4.6)) b.column(p[0], p[1], 0.3, L1, 25.2, WHITE, 'far');
  for (const p of resample(back.slice(0, 16), 5)) b.column(p[0], p[1], 0.28, L1, 25.2, WHITE, 'mid');
  // Forum under the disc (ref 03): four long low white planters with paired slim trees & tall glowing white light tubes, plus dark directory pillar
  const forumPlanters: [P2, number][] = [
    [[-422.5, -917.2], 0.64],
    [[-416.8, -922.5], 0.64],
    [[-433.8, -927.0], 0.64],
    [[-428.0, -932.2], 0.64],
  ];
  for (const [[px, pz], yaw] of forumPlanters) {
    planter(b, oval([px, pz], 3.4, 1.1, yaw, 14), L1, 0.45, WHITE, 0.9);
    for (const k of [-1.8, 1.8]) {
      const tx = px + Math.cos(yaw) * k;
      const tz = pz + Math.sin(yaw) * k;
      b.tree({ x: tx, z: tz, y: L1 + 0.4, radius: 1.5, species: 'ornamental' });
    }
    // Tall white cylindrical light tube standing at planter edge (ref 03)
    const lx = px - Math.sin(yaw) * 1.15;
    const lz = pz + Math.cos(yaw) * 1.15;
    b.column(lx, lz, 0.08, L1, L1 + 1.0, PAL.steel, 'near');
    b.column(lx, lz, 0.09, L1 + 1.0, L1 + 3.2, LIGHT_TUBE, 'mid');
  }
  // Dark charcoal directory pillar on left of forum (ref 03 bottom-left)
  b.box([-417.6, L1, -926.0], [0.65, 2.35, 0.24], PAL.darkMetal, { yaw: 0.64, reach: 'mid', collide: true });
  b.box([-417.6, L1 + 1.9, -926.0], [0.5, 0.3, 0.27], PAL.nusOrange, { yaw: 0.64, reach: 'near', collide: false });
  // windows, metres along the wall from its east end; reveals are timber coloured
  const lens = HOLLOW.reduce<number[]>((s, p, i) => [...s, i ? s[i - 1] + dist2(p, HOLLOW[i - 1]) : 0], []);
  for (const [s, y, w, h] of [
    [5.1, 22.1, 0.9, 1],
    [6.3, 21, 0.75, 2.2],
    [7.5, 20.4, 0.7, 1],
    [8.6, 22.8, 0.45, 0.6],
    [5.3, 16.6, 0.7, 1.5],
    [6.2, 15.4, 0.55, 2.7],
    [7.2, 16.8, 0.8, 1.3],
    [8.3, 16, 0.4, 2],
    [24.5, 22.6, 0.5, 0.6],
  ]) {
    const west = lens[lens.length - 1] - s - w,
      i = Math.max(0, lens.findIndex((l) => l > west) - 1),
      g = frame(HOLLOW[i], HOLLOW[i + 1]);
    quadWindow(b, g, west - lens[i], y, w, h, 0.06, PAL.timber);
  }
}

function poolBlock(b: Builder) {
  const front = POOL_FRONT;
  // ground floor café, recessed
  b.glazing(shift(front, -3.4), {
    y0: L1,
    y1: 13.3,
    bay: 2.2,
    glass: PAL.shopGlass,
    mullion: { width: 0.08, depth: 0.1, surface: PAL.iron },
    transoms: [L1 + 2.7],
  });
  b.prism(
    clean([...shift(front, -3.6), [-453, -925.6], [-462.4, -935.4], [-467.8, -973], [-455.5, -974]]),
    L1,
    13.6,
    PAL.offWhite,
  );
  b.prism(band(front.slice(1, 11), -3.6, 2.6), LV.walk - 1.4, LV.walk + 0.03, PAL.stone, {
    top: PAL.granite,
    occlude: false,
  });
  b.prism(
    [
      [-441, -935],
      [-435.6, -935],
      [-436, -947],
      [-441, -947],
    ],
    LV.walk - 1.4,
    LV.walk + 0.02,
    PAL.stone,
    { top: PAL.granite, occlude: false },
  );
  planter(b, band(front.slice(1, 11), 0.2, 1.3), LV.walk, 0.5, PAL.kerb, 1.2);
  colonnade(b, shift(front.slice(6, -2), -1.1), 6.5, 0.4, L1 - 0.4, 13.4, WHITE);
  // level 2 terrace and the thin awning with a rounded end
  const terrace = clean([...TERRACE, [-448, -924], [-462, -935], [-467, -972]]);
  b.prism(terrace, 13.55, L2, WHITE, { bottom: SOFFIT, top: PAL.granite });
  b.railing(shift(TERRACE, -0.15), L2, 1.25, PAL.steel, PAL.railGlass);
  const awn = TERRACE.slice(9);
  b.prism(band(awn, -0.4, 2.2), 13.1, 13.35, PAL.zinc, { bottom: SOFFIT, collide: false });
  for (const p of resample(shift(awn, 0.4), 5).slice(1, -1)) b.column(p[0], p[1], 0.09, L1 - 0.3, 13.1, PAL.iron);
  // café furniture: warm orange chairs under the café awning (ref 03 bottom-right)
  for (const [x, z] of [
    [-434.6, -929.4],
    [-433.6, -932.8],
    [-436.6, -938],
    [-431.6, -926.5],
    [-432.6, -930.4],
  ]) {
    b.box([x, L1 + 0.7, z], [1.5, 0.06, 0.8], PAL.offWhite, { yaw: 1.1, reach: 'near' });
    b.box([x, L1, z], [0.08, 0.7, 0.6], PAL.iron, { yaw: 1.1, reach: 'near' });
    for (const k of [-0.95, 0.95])
      b.box([x + k * 0.9, L1, z + k * 0.3], [0.42, 0.8, 0.42], surf('interior', '#e06a26'), {
        yaw: 1.1,
        reach: 'near',
      });
  }
  // gym windows, the white band with the name, the dark-blue mosaic infinity pool parapet & clear glass rail (ref 12, 13)
  b.prism(
    clean([...shift(front, -0.6), [-452.6, -925.4], [-462.6, -935.2], [-468, -973], [-455.5, -974.2]]),
    L2,
    18.3,
    PAL.offWhite,
  );
  b.glazing(shift(front, -0.45), {
    y0: L2 + 0.4,
    y1: 18.25,
    bay: 1.7,
    glass: PAL.blackGlass,
    mullion: { width: 0.06, depth: 0.08, surface: PAL.iron },
  });
  b.prism(POOL_BLOCK, 18.15, POOL, WHITE, { bottom: SOFFIT, top: surf('timber', '#b49a78'), holes: [POOL_WATER] });
  b.prism(POOL_WATER, 18.2, POOL - 0.05, POOL_CYAN, { collide: false });
  b.barrier(POOL_WATER, POOL, POOL + 1, true);
  b.prism(band(front, -0.3, 0.02), 20.05 - 0.2, 20.95, POOL_MOSAIC, { reach: 'always' });
  b.railing(shift(front, -0.12), 20.95, 0.95, PAL.steel, PAL.railGlass);
  // Dark timber pergola trellis at the north end of the pool deck (ref 13 left)
  for (let k = 0; k < 4; k++) {
    const px = -454.5 + k * 2.2;
    b.column(px, -970.5, 0.12, POOL, POOL + 3.0, PAL.darkMetal, 'mid');
    b.box([px, POOL + 2.95, -971.6], [0.14, 0.18, 2.8], PAL.darkMetal, { reach: 'mid', collide: false });
  }
  b.box([-451.2, POOL + 3.05, -971.6], [7.2, 0.16, 0.22], PAL.darkMetal, { reach: 'mid', collide: false });
  const i = front.findIndex((p) => p[1] > -953.5),
    j = front.findIndex((p) => p[1] > -943.5);
  sign(b, [front[i], front[j]], 'STEPHEN RIADY CENTRE', {
    y: 18.85,
    height: 0.56,
    surface: PAL.signDark,
    out: 0.05,
    reach: 'far',
    at: 0.5,
    spacing: 1.12,
  });

  // sun deck canopy: pale blue fascia and soffit under a white edge, planted roof
  const edge = spline(
    [
      [-456.6, -974],
      [-455.6, -960],
      [-453.9, -946],
      [-449.4, -934.6],
      [-442.6, -927.4],
      [-444, -924.4],
    ],
    4,
  );
  const roof = clean([...edge, [-452.8, -925.2], [-463, -935], [-468.4, -973.2]]);
  b.prism(offset(roof, -0.3), 23.6, 25.4, PAL.paleBlue, { bottom: PAL.paleBlue, top: PAL.deck });
  fascia(
    b,
    edge,
    [
      [-0.3, 23.45],
      [0.1, 23.45],
      [0.1, 24.95],
    ],
    PAL.paleBlue,
  );
  fascia(b, edge, [
    [0.1, 24.95],
    [0.5, 25.1],
    [0.55, 25.9],
    [0.2, 26.25],
    [-0.5, 26.25],
    [-0.5, 25.4],
  ]);
  b.planting(band(edge.slice(0, -4), -1.2, -4), { y: 25.4, size: 1.9, density: 1.4 });
  colonnade(b, shift(edge.slice(0, -5), -1.6), 5.8, 0.32, POOL, 23.6, PAL.paleBlue);
  // pool office and changing rooms behind, plant room with a railed white roof
  b.prism(
    clean([
      [-442.8, -924.9],
      [-446.6, -929.6],
      [-456, -937],
      [-462.6, -935.2],
      [-452.6, -925.6],
    ]),
    POOL,
    23.6,
    PAL.paleBlue,
  );
  b.prism(
    [
      [-460, -972.4],
      [-458.6, -940],
      [-463.4, -937],
      [-467.8, -972.8],
    ],
    POOL,
    23.6,
    surf('render', '#3f6f7a'),
  );
  const office = frame([-446.6, -929.6], [-442.8, -924.9]);
  quadWindow(b, office, 1, POOL + 0.1, 1, 2.1, 0.04);
  quadWindow(b, office, 2.8, POOL + 1, 2.6, 1.3, 0.04);
  const box: P2[] = [
    [-447, -926],
    [-453, -925.6],
    [-457.6, -930.4],
    [-451.6, -932.6],
  ];
  b.prism(box, 25.4, 29.4, WHITE, { top: PAL.deck });
  b.railing(offset(box, -0.3), 29.4, 1.1, PAL.steel, null, true);
  quadWindow(b, frame(box[3], box[0]), 5.4, 27.4, 0.8, 1.2, 0.04);
}

/** Skylight glass disc over the forum (ref 03, 04, 12): pale blue glass canopy above a square dark brown-grey steel lattice, inside a 1.2 m deep rim with copper-brown inner face and dark metallic outer fascia. */
function disc(b: Builder) {
  const ring = oval(DISC, DISC_R, DISC_R, 0, 56);
  // Thin bright sky-blue glass skylight skin ABOVE the lattice so daylight & sky read clearly through the steel grid (ref 03, 04)
  b.prism(offset(ring, -1.2), DISC_Y + 0.62, DISC_Y + 0.72, DISC_GLASS, {
    bottom: surf('glass', '#cde8f6'),
    top: DISC_GLASS,
    collide: false,
    occlude: false,
  });
  // Deep circular rim (~1.2 m high): copper-brown inner face, dark grey outer rim, pale silver top cap (ref 03, 04)
  b.sweep(
    ring,
    [
      [-1.35, DISC_Y + 0.65],
      [-1.15, DISC_Y - 0.05],
      [-0.25, DISC_Y - 0.05],
      [0.05, DISC_Y + 0.35],
      [0.05, DISC_Y + 1.05],
      [-0.35, DISC_Y + 1.2],
      [-1.35, DISC_Y + 1.1],
    ],
    [
      DISC_COPPER,
      DISC_COPPER,
      surf('metal', '#4e4b49'),
      surf('metal', '#595755'),
      surf('metal', '#d0d0c9'),
      DISC_COPPER,
    ],
  );
  // Crisp square steel lattice grid in dark brown-grey (#57524E) seen against the sky-blue glass (ref 03)
  const c = Math.cos(0.64),
    s = Math.sin(0.64);
  for (let i = -8; i <= 8; i++)
    for (const [ax, az, main] of [
      [c, s, true],
      [-s, c, false],
    ] as const) {
      const d = i * 2.1,
        h = Math.sqrt(Math.max(0, (DISC_R - 1.2) ** 2 - d * d));
      if (h < 2) continue;
      b.box(
        [DISC[0] - az * d, DISC_Y + (main ? 0.05 : 0.16), DISC[1] + ax * d],
        [h * 2, main ? 0.38 : 0.26, main ? 0.16 : 0.11],
        DISC_LATTICE,
        {
          yaw: Math.atan2(az, ax),
          reach: main ? 'far' : 'mid',
          collide: false,
        },
      );
    }
  for (const [x, z, y0, r] of [
    [-434.4, -935.6, L2, 0.42],
    [-440.9, -930.6, POOL, 0.38],
    [-409.6, -917, 27.4, 0.36],
    [-419.6, -906.6, 25.4, 0.3],
    [-425, -907.6, 25.4, 0.3],
    [-431.2, -910.2, 25.4, 0.3],
    [-437.3, -914, 25.4, 0.3],
    [-443.2, -918, 25.4, 0.3],
  ] as const)
    b.column(x, z, r, y0, DISC_Y + 0.3, WHITE, 'always');
}

/** The two sports halls: champagne-silver standing-seam vaults curving down on the road side, with plain white gables (ref 02, 10, 11). */
function halls(b: Builder) {
  const seams = (at: P2, across: P2, along: P2, len: number, prof: P2[]) => {
    for (let k = 0; k * 2.4 < len; k++)
      for (let i = 0; i < prof.length - 1; i++) {
        const p = (j: number): P3 => [
          at[0] + across[0] * prof[j][0] + along[0] * k * 2.4,
          prof[j][1] + 0.05,
          at[1] + across[1] * prof[j][0] + along[1] * k * 2.4,
        ];
        strut(b, p(i), p(i + 1), 0.09, ROOF_SEAM, 'near');
      }
  };
  for (const [corner, west, along] of [
    // corner on the street side, corner on the road side, far end on the street side
    [
      [-485.4, -968.2],
      [-514.2, -966.6],
      [-485.4, -933.4],
    ],
    [
      [-485.6, -931.4],
      [-505.2, -916.2],
      [-466, -899.2],
    ],
  ] as [P2, P2, P2][]) {
    const wa = dist2(corner, west),
      len = dist2(corner, along),
      ax: P2 = [(west[0] - corner[0]) / wa, (west[1] - corner[1]) / wa],
      al: P2 = [(along[0] - corner[0]) / len, (along[1] - corner[1]) / len],
      top = 32.6,
      prof: P2[] = [
        [0, top],
        [wa * 0.45, top - 0.5],
        [wa * 0.68, top - 2.2],
        [wa * 0.84, top - 5.2],
        [wa * 0.94, top - 9.2],
        [wa * 0.99, top - 14.5],
        [wa, 13.2],
      ];
    extrude(b, {
      at: corner,
      across: ax,
      along: al,
      len,
      profile: prof,
      surface: ROOF_METAL,
      ends: WHITE,
      base: L1,
    });
    seams(corner, ax, al, len, prof);
    const ring: P2[] = [
      corner,
      along,
      [along[0] + ax[0] * wa, along[1] + ax[1] * wa],
      [corner[0] + ax[0] * wa, corner[1] + ax[1] * wa],
    ];
    b.barrier(ring, 5, 30, true);
    // coursed stone foot and clerestory on the street side
    b.prism(offset(ring, 0.05), 4.8, 13.3, PAL.stone, { top: false, occlude: true });
    const st = frame(along, corner);
    const s2 = st.n[0] * ax[0] + st.n[1] * ax[1] > 0 ? frame(corner, along) : st;
    b.face(
      [[...pt(corner, 13.3)], [...pt(along, 13.3)], [...pt(along, top)], [...pt(corner, top)]] as unknown as P3[],
      [s2.n[0], 0, s2.n[1]],
      PAL.offWhite,
    );
    b.prism(cell(s2, 0, s2.L, 0, 0.5), top - 1, top + 0.15, ROOF_METAL, { bottom: ROOF_METAL, collide: false });
    for (let u = 1.2; u < s2.L - 3; u += 3.4) quadWindow(b, s2, u, 26.6, 2.9, 3.6, 0.04);
    for (let u = 1.2; u < s2.L - 3; u += 6.8) quadWindow(b, s2, u, L1 + 0.3, 3, 2.9, 0.07);
  }
  // Inner street 15 m brown rock-climbing wall (ref 05) + glass skylight strips between halls (ref 10)
  b.box([-479.0, L1, -932.5], [7.5, 14.8, 1.4], ROCK_WALL, { yaw: 0.64, reach: 'mid', collide: true });
  b.box([-478.6, L1 + 4.0, -932.2], [5.8, 5.2, 1.8], surf('concrete', '#a8785e'), {
    yaw: 0.64,
    reach: 'near',
    collide: false,
  });
  for (const [sx, sz, sLen, sYaw] of [
    [-477.5, -948.0, 18, 0.05],
    [-415.0, -860.0, 18, 0.64],
    [-388.0, -842.0, 16, 0.64],
  ] as const) {
    b.box([sx, 25.5, sz], [sLen, 0.18, 3.2], DISC_GLASS, { yaw: sYaw, reach: 'far', collide: false });
  }
}
const pt = (p: P2, y: number): P3 => [p[0], y, p[1]];

/** Lecture theatre, rehearsal and seminar blocks south of the street: brown roofs curving down to the road over beige stone. */
function lectureBlocks(b: Builder) {
  const roofs: [number, number, number, number, number, boolean][] = [
    // u0, u1, street face n, road face n, top, glazed gable at u0
    [-15.4, 12.6, -6.4, -33.2, 32.4, true],
    [18, 59.4, -13.2, -35.4, 31.2, false],
    [62.4, 78, -14, -39.8, 30, false],
  ];
  for (const [u0, u1, n0, n1, top, gable] of roofs) {
    const wide = n0 - n1,
      ring = rect(u0, u1, n1, n0),
      along: P2 = [-0.8015, -0.598],
      across: P2 = [-0.598, 0.8015],
      prof: P2[] = [
        [0, top - 1.6],
        [wide * 0.3, top],
        [wide * 0.62, top - 0.9],
        [wide * 0.82, top - 3.6],
        [wide * 0.94, top - 8],
        [wide, 18.6],
      ];
    b.prism(ring, L1, 18.7, PAL.stone, { top: false });
    extrude(b, {
      at: W(u0, n0),
      across,
      along,
      len: u1 - u0,
      profile: prof,
      surface: ROOF_METAL,
      ends: gable ? PAL.blackGlass : WHITE,
      base: 18.6,
    });
    b.barrier(ring, 18.6, top, true);
    // street face
    const s = frame(W(u0, n0), W(u1, n0)),
      face = s.n[0] * 0.598 - s.n[1] * 0.8015 > 0 ? s : frame(W(u1, n0), W(u0, n0));
    b.prism(cell(face, 0, face.L, 0, 0.15), 18.6, top - 1.7, WHITE, { collide: false });
    b.prism(cell(face, 0, face.L, 0, 1.4), top - 1.75, top - 1.45, ROOF_METAL, { bottom: SOFFIT, collide: false });
    b.prism(cell(face, 0, face.L, 0, 0.12), 13.3, 18.7, WHITE, { collide: false });
    for (let u = 1, k = 0; u < face.L - 2; u += 2.6, k++) {
      quadWindow(b, face, u, L1 + 0.1, 2.3, 2.8, 0.05);
      quadWindow(b, face, u, L2 + 0.2 + (k % 3) * 0.5, 0.8 + (k % 2) * 0.7, 2.4 - (k % 3) * 0.4, 0.15, PAL.timber);
      quadWindow(b, face, u + 0.3, 21 + ((k * 7) % 4) * 0.8, 1.1, 1.3, 0.18, PAL.timber);
    }
    // road face: long slot windows in the stone
    const r = frame(W(u0, n1), W(u1, n1)),
      road = r.n[0] * 0.598 - r.n[1] * 0.8015 < 0 ? r : frame(W(u1, n1), W(u0, n1));
    for (let u = 1.4; u < road.L - 3; u += 4.2)
      for (const y of [L1 + 0.9, L2 + 0.7]) quadWindow(b, road, u, y, 3, 1.7, 0.04);
  }
  // seminar wing over the passage to the footbridge
  const wing = rect(-15.2, -0.6, -6.2, 15.4);
  b.prism(wing, 18.9, 26.4, WHITE, { bottom: SOFFIT, top: PAL.hedge });
  b.prism(rect(-15.2, -0.6, -6.2, 15.4), 13.6, L2, SOFFIT, { bottom: SOFFIT, top: PAL.floor });
  b.prism(rect(-15, -0.8, -6.2, 14.9), L1, 13.6, PAL.stone);
  const east = frame(W(-15.2, 15.4), W(-15.2, -6.2));
  const e = east.n[0] > 0 ? east : frame(W(-15.2, -6.2), W(-15.2, 15.4));
  for (let u = 1; u < e.L - 3; u += 3.4) quadWindow(b, e, u, 20.6, 2.8, 2.6, 0.04);
  for (const [u, n] of [
    [-14.6, 14.6],
    [-14.6, 5],
    [-14.6, -4],
    [-1.2, 14.8],
  ])
    b.column(...W(u, n), 0.36, L2, 18.9, WHITE, 'far');
}

/** Grand stair from College Avenue West under a stepped white teardrop canopy on four round columns, with oval flower island & blue sculpture (ref 02). */
function southWestEntry(b: Builder) {
  // its west cheek stops at the drop-off loop
  const a = W(88.7, -47),
    c = W(88.7, -39.6);
  b.stairs(a, c, 15.6, 5.95, L1, PAL.graniteDark);
  b.prism(rect(80.8, 97, -40, -30), 4.6, L1, PAL.stone, { top: surf('paver', '#a3a19a'), occlude: false });
  // White tubular light posts lining both flanks of the grand stair (ref 02)
  for (const k of [80.4, 97]) {
    b.prism(rect(k - 0.3, k + 0.3, -47.6, -38), 4.8, 9.6, PAL.stone, { top: PAL.kerb });
    for (let i = 0; i < 4; i++) {
      const lp = W(k, -46.2 + i * 2.3);
      const ly = 6.2 + i * 0.85;
      b.column(lp[0], lp[1], 0.08, ly, ly + 0.8, PAL.steel, 'near');
      b.column(lp[0], lp[1], 0.09, ly + 0.8, ly + 2.5, LIGHT_TUBE, 'mid');
    }
  }
  const drop = fillet(
      [
        [-492, -868.5],
        [-476.5, -857],
        [-463, -868],
        [-458, -886],
        [-466, -891],
      ],
      [6, 8, 9, 3.5, 4.5],
      12,
    ),
    cy = 19.6,
    eye = oval([-475.5, -873], 4.6, 3.6, 0.7, 22);
  // Stepped double-ring white teardrop canopy (ref 02: wide lower soffit ring + taller recessed upper white fascia rim)
  b.prism(offset(drop, -0.5), cy, cy + 0.7, WHITE, { bottom: SOFFIT, top: PAL.deck, holes: [eye], collide: false });
  b.sweep(
    drop,
    [
      [-1.0, cy],
      [0.0, cy + 0.12],
      [0.25, cy + 0.45],
      [0.25, cy + 1.45],
      [-0.35, cy + 1.55],
      [-0.7, cy + 0.8],
    ],
    WHITE,
  );
  // Recessed inner stepped soffit ring (ref 02)
  b.sweep(
    offset(drop, -1.6),
    [
      [0, cy - 0.18],
      [0.18, cy - 0.18],
      [0.18, cy + 0.05],
    ],
    SOFFIT,
  );
  for (const [x, z] of [
    [-484.5, -869.6],
    [-473.6, -863.6],
    [-466.2, -871.5],
    [-466.6, -885.4],
  ])
    b.column(x, z, 0.5, 5, cy + 0.1, WHITE, 'always');
  // Oval planted island with clipped green hedge ring and orange flowers in front of the grand stairs (ref 02 foreground)
  const islC = W(88.5, -51.5);
  const islOuter = oval(islC, 6.2, 2.7, 0.64, 24);
  b.prism(islOuter, 5.2, 6.1, WHITE, { top: surf('hedge', '#5d8432'), reach: 'mid', occlude: false });
  b.prism(offset(islOuter, -0.9), 6.1, 6.45, surf('hedge', '#5d8432'), {
    top: surf('paint', '#e07424'),
    reach: 'mid',
    collide: false,
    occlude: false,
  });
  b.planting(offset(islOuter, -0.5), { y: 6.15, size: 0.75, density: 1.6 });
  // Low curved tan split-face stone wall with silver STEPHEN RIADY / CENTRE sign + small blue figure sculpture right of it (ref 02)
  const wall: P2[] = [W(79, -45.5), W(75.5, -45.2), W(72, -44.2)];
  b.prism(band(wall, -0.25, 0.25), 5, 8.1, surf('concrete', '#c9a78c'), { top: PAL.kerb });
  const wf = [wall[0], wall[2]] as [P2, P2],
    out = edgeNormal(...wf)[1] > 0 ? wf : ([wf[1], wf[0]] as [P2, P2]);
  sign(b, out, 'STEPHEN RIADY', {
    y: 7.3,
    height: 0.42,
    surface: PAL.steel,
    out: 0.7,
    reach: 'mid',
    font: 'helvetiker_regular',
  });
  sign(b, out, 'CENTRE', {
    y: 6.6,
    height: 0.42,
    surface: PAL.steel,
    out: 0.7,
    reach: 'mid',
    font: 'helvetiker_regular',
  });
  // Small blue figure sculpture on the kerb right of the sign wall (ref 02 bottom-right)
  const figPt = W(69.5, -44.5);
  b.box([figPt[0], 6.0, figPt[1]], [0.32, 1.45, 0.24], PAL.nusBlue, { yaw: 0.64, reach: 'near', collide: false });
  // Slim young trees at the east hall gable foot (ref 11)
  for (let i = 0; i < 6; i++) {
    const tp = W(-16.5, -8 - i * 4.2);
    b.tree({ x: tp[0], z: tp[1], radius: 1.8, species: 'slim' });
  }
}
