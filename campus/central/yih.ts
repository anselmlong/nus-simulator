import { clean, defineBuilding, dist2, edgeNormal, offset, surf, type Builder, type P2, type P3, type Ring, type Surface } from '../../bake/builder.ts';
import { Draft, Frame, along, fillet, glaze } from './kit.ts';

/** Plan frame: u runs along the long street front, v toward the hill. */
const Y = new Frame(-25.3);
/**
 * Slab tops. yih-04 resects to (-168.2, 25.6, -274.9), bearing 198, up 7.6, 53 deg tall, within 1.6 px; that puts the
 * slab edges of the middle tower at these heights, ~3.55 m apart, with 1.16 m fluted precast bands (2.4 m clear gap).
 */
const G = 24.05,
  F1 = 27.95,
  F2 = 31.25,
  F3 = 34.85,
  F4 = 38.4,
  F5 = 41.95,
  F6 = 45.5,
  F7 = 49.1,
  EDGE = 1.16;

/** Line where the vaults meet the terrace. */
const PORCH = { u0: -88.8, u1: -62.9, v0: -297.2, v1: -277.4 };
const ATRIUM = { u0: -37.2, u1: -22.6, v0: -263.9, v1: -250.4 };
/** The covered stair up the hill, open to the sky at neither side of the roof slab over it. */
const STREET = { u0: -139.6, u1: -77.5, v0: -280.4, v1: -277.4 };

// 2025 renovated palette: pale, dusty, calm warm-grey / cream concrete + light walnut fins (calibrated to 01, 03, 05, 10, 13.jpg).
const BAND = surf('concrete', '#dfdad1'),
  BAND_SHADE = surf('concrete', '#cdc7be'),
  CREAM = surf('concrete', '#e3ded5'),
  SOFFIT = surf('concrete', '#d0cabf'),
  WALL = surf('render', '#d7d1c0'),
  COL = surf('concrete', '#d2cbbe'),
  COL_JOINT = surf('concrete', '#afa79a'),
  FIN = surf('render', '#aa937f'),
  FIN_DEEP = surf('render', '#877260'),
  LOUVRE = surf('louvre', '#a6907c'),
  GLASS = surf('glass', '#39403e'),
  DARK_FRAME = surf('metal', '#34322e'),
  SHUTTER = surf('louvre', '#8a7e70'),
  SOLAR = surf('solar', '#444c5c'),
  DECK = surf('membrane', '#8f9a86'),
  STEP = surf('concrete', '#c7c5bf'),
  PAVER = surf('paver', '#8e7c62'),
  BENCH = surf('concrete', '#cfc5b4'),
  FLOOR = surf('paver', '#c8c5be'),
  SEAT = surf('render', '#bdb09a'),
  PARAPET_SAND = surf('render', '#cbb695'),
  BOOTH = surf('timber', '#b8824b'),
  STEEL = surf('metal', '#706e69'),
  BOLLARD = surf('metal', '#2c2b29'),
  LETTER = surf('render', '#453c35'),
  GLOW = surf('sign', '#f8f3e6'),
  CHAIR_GREEN = surf('metal', '#2f5d50'),
  CHAIR_CORAL = surf('metal', '#c8482e');

interface Block {
  slab: P2[];
  /** Bottom of the lowest wall, then the slab tops above it. */
  base: number;
  levels: number[];
  /** Edges with wide horizontal timber louvre bays in place of windows, by index in `slab`. */
  screens?: number[];
  /** Corners of `slab` to round (concave sweeps or rounded outer corners). */
  round?: { corners: number[]; r: number };
  /** Street-facing blocks get fine precast fluting & detailed twin-plate fins. */
  front?: boolean;
}
const at = (r: Ring) => Y.ring(r);
const TOWER: Block = {
  slab: [[-62.9, -299.4], [-52.7, -299.4], [-52.7, -286], [-62.9, -286]],
  base: F1,
  levels: [F2, F3, F4, F5],
  front: true,
};
const BLOCKS: Block[] = [
  TOWER,
  // Over the drive: long horizontal walnut louvre bays between the two towers, sweeping smoothly into both (01.jpg, 03.jpg).
  {
    slab: [
      [-54.5, -291.6],
      [-52.7, -291.6],
      [-52.7, -289.2],
      [-36.7, -289.2],
      [-36.7, -276.6],
      [-22.4, -276.6],
      [-18.6, -266.8],
      [-22.2, -263.9],
      [-36.9, -263.9],
      [-36.9, -250.4],
      [-54.5, -250.4],
    ],
    base: F1,
    levels: [F2, F3],
    screens: [2, 3],
    round: { corners: [2, 3, 4], r: 2.0 },
    front: true,
  },
  // Upper floor of the east sign tower.
  {
    slab: [[-36.7, -276.6], [-22.4, -276.6], [-18.6, -266.8], [-22.2, -263.9], [-36.7, -263.9]],
    base: F3,
    levels: [F4],
    front: true,
  },
  { slab: [[-73.8, -286.5], [-52.7, -286.5], [-52.7, -233.9], [-73.8, -233.9]], base: G - 1.5, levels: [F1, F2, F3, F4] },
  { slab: [[-37.4, -250.4], [-22.5, -250.4], [-22.5, -216.4], [-52.6, -216.4], [-52.6, -229.4], [-37.4, -229.4]], base: 20.5, levels: [F1, F2, F3, F4] },
  // Long wing up the hill, split by the covered stair.
  {
    slab: [[-104, -293.5], [-62.9, -293.5], [-62.9, -280.4], [-104, -280.4]],
    base: F3 - 1.4,
    levels: [F4, F5],
    front: true,
  },
  { slab: [[-104, -293.5], [-78.6, -293.5], [-78.6, -280.4], [-104, -280.4]], base: 27, levels: [F2, F3] },
  { slab: [[-104, -277.4], [-73.8, -277.4], [-73.8, -247.1], [-83.9, -247.1], [-83.9, -253.5], [-104, -253.5]], base: 24.5, levels: [F1, F2, F3, F4, F5] },
  { slab: [[-139.6, -288.5], [-104, -288.5], [-104, -280.4], [-139.6, -280.4]], base: 30, levels: [F4, F5, F6, F7] },
  { slab: [[-139.6, -277.4], [-104, -277.4], [-104, -251.6], [-124.7, -251.6], [-124.7, -268], [-139.6, -268]], base: 31, levels: [F4, F5, F6, F7] },
];

export default defineBuilding({
  id: 'yusof-ishak-house',
  replaces: ['w54583491'],
  replacesRoads: ['w766244973', 'w546382547', 'w628774812', 'w762169606'],
  sources: [
    'refs/yusof-ishak-house/01.jpg, 13.jpg (yih-04): 2025 reopened road corner, pale warm-grey fluted bands, flared walnut twin-plate fins, open undercroft drive with horizontal louvre bays & black bollards, round ground columns, plinth sign (camera solved)',
    'refs/yusof-ishak-house/02.jpg, 03.jpg, 10.jpg, 11.jpg: 1.5 m fin pitch with top/foot flare, concave swept bands, 6 barrel vaults with stepped double rims, 0.8 m round valley columns with joint rings, street stair & slope drain',
    'refs/yusof-ishak-house/05.jpg, 09.jpg, 12.jpg: curved cream terrace parapet, cantilevered ledge & L-shaped slab concrete benches, brown-grey brick pavers, old rain tree cutout, sliding glass doors & canteen veranda with dark green / coral chairs',
    'refs/yusof-ishak-house/06.jpg, 07.jpg, 08.jpg, 15.jpg (yih-02, yih-03): ribbed barrel undercroft, renovated atrium wide stair + sand seat steps + vaulted luminous ceiling + arched timber booths + 2025 stalls (Potato Corner, Wuyang, Tempura Ramen, Wok, Chagee) & PitStop',
    'refs/yusof-ishak-house/14.jpg (yih-01): 2026 roofscape from north, YUSOF/ISHAK/HOUSE roof box, solar PV arrays, open dining terrace, green tower roof',
    'OSM w54583491 footprint, w543548335 drive under the building, w766244973 covered stair',
  ],
  guesses: [
    'exact plan location of the renovated atrium stair (placed in the east notch behind the drive, consistent with drive sighting in 08.jpg and yih-03.jpg)',
    'exact heights and rear/south-west hillside facades of the two western blocks (repeat the visible pale concrete band and walnut fin grammar)',
    'exact routing of the covered stair between the two hillside wings; no photo shows its interior',
    'exact position of CHAGEE cafe relative to the 4 food kiosks (placed on the adjacent grey wall bay of the atrium)',
    'exact alignment of the curved terrace parapet around the old rain tree west of the 6 vaults',
  ],
  grades: [
    { ring: at([[-66, -304], [-36, -304], [-36, -229], [-53, -229], [-53, -286], [-66, -286]]), y: G - 0.06, falloff: 5 },
    { ring: at([[-37.4, -264], [-22, -264], [-22, -250.4], [-37.4, -250.4]]), y: G - 0.4, falloff: 3 },
    { ring: at([[-93.5, -299.4], [-73.5, -299.4], [-73.5, -277], [-93.5, -277]]), y: F1 - 0.45, falloff: 2.2 },
    { ring: at([[-73.5, -297.2], [-62.9, -297.2], [-62.9, -277], [-73.5, -277]]), y: F1 - 0.45, falloff: 1.8 },
    ...Array.from({ length: 8 }, (_, i) => {
      const w = (STREET.u1 - STREET.u0) / 8,
        u = STREET.u1 - i * w;
      return { ring: at([[u - w, STREET.v0 - 0.3], [u, STREET.v0 - 0.3], [u, STREET.v1 + 0.3], [u - w, STREET.v1 + 0.3]]), y: F1 + ((40.7 - F1) * i) / 8 - 0.5, falloff: 1.2 };
    }),
  ],
  paving: [
    at([[-67, -303], [-36, -303], [-36, -286], [-67, -286]]),
    [[-123.6, -235.2], [-119, -221.1], [-112.9, -202.2], [-109.3, -191.2], [-91.5, -196], [-85.8, -214.8], [-81.2, -230], [-90.9, -231.2]],
  ],
  // Keep the middle tower and 6 vaults unobstructed from Lower Kent Ridge Rd, while planting the old terrace rain tree explicitly.
  clearTrees: [
    at([[-94, -318], [-34, -318], [-34, -286], [-94, -286]]),
    [[-169.6, -271.2], [-192.5, -217.9], [-214.3, -233.5], [-187.6, -260.9], [-191.2, -268.4], [-172.0, -273.8]],
  ],
  build(b, s) {
    const d = new Draft(b, Y);
    for (const k of BLOCKS) block(b, k);
    lowSlab(b, d);
    porch(b, d);
    street(b, d);
    drive(b, d);
    atrium(b, d);
    roofs(b, d);
    signs(b, d, s.ground);
  },
});

function block(b: Builder, k: Block) {
  const slab = clean(at(k.round ? fillet(k.slab, k.round.corners, k.round.r, 4) : k.slab)),
    wall = offset(slab, -1.15),
    screened = new Set(k.screens ?? []);
  let y0 = k.base;
  k.levels.forEach((top, l) => {
    const ceiling = top - EDGE,
      roof = l === k.levels.length - 1;
    b.prism(wall, y0, ceiling, WALL, { top: false, occlude: true });
    // Overhanging precast fluted bands are not walkable floors (prevents guards.ts adding railings onto facade bands).
    b.prism(slab, ceiling, top, BAND, { bottom: SOFFIT, top: roof ? DECK : BAND, collide: false, occlude: true });
    if (k.front)
      slab.forEach((p, i) => {
        const q = slab[(i + 1) % slab.length]!,
          m = Y.inv([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]);
        if (m[1] < -276) bandFlutes(b, p, q, ceiling + 0.02, top - 0.03, m[1] < -286 ? 0.48 : 0.6);
      });
    if (ceiling - y0 < 4.2 && ceiling - y0 > 1.8) floorFronts(b, wall, y0, ceiling, k, screened);
    y0 = top;
  });
}

/** Fine vertical precast concrete fluting (03.jpg): narrow shallow ribs on street-visible bands. */
function bandFlutes(b: Builder, a: P2, c: P2, y0: number, y1: number, pitch: number) {
  if (dist2(a, c) < pitch * 1.6) return;
  for (const { p, n, t } of along(a, c, pitch)) {
    const h = pitch * 0.24,
      q = (k: number, o: number, y: number): P3 => [p[0] + t[0] * k * h + n[0] * o, y, p[1] + t[1] * k * h + n[1] * o];
    b.face([q(-1, 0, y0), q(1, 0.055, y0), q(1, 0.055, y1), q(-1, 0, y1)], [n[0] * 0.85 - t[0] * 0.52, 0, n[1] * 0.85 - t[1] * 0.52], BAND_SHADE, 'near');
  }
}

/**
 * Light walnut fin flaring out at top into the band and subtly at foot (03.jpg, 10.jpg, 11.jpg).
 * Front blocks get a smooth 3-segment flare + dark inner reveal line for the twin-plate look; rear blocks use a light 2-segment silhouette.
 */
function walnutFin(b: Builder, atPt: { p: P2; n: P2; t: P2 }, y0: number, y1: number, depth: number, head: number, foot: number, w: number, detailed: boolean) {
  const { p, n, t } = atPt,
    h = y1 - y0,
    q = (o: number, y: number, k: number): P3 => [p[0] + n[0] * o + t[0] * k * w * 0.5, y, p[1] + n[1] * o + t[1] * k * w * 0.5];
  const prof: [number, number][] = detailed
    ? [
        [foot, y0],
        [depth, y0 + Math.min(0.26, h * 0.13)],
        [depth, y1 - Math.min(0.84, h * 0.38)],
        [head, y1],
      ]
    : [
        [depth, y0],
        [depth, y1 - Math.min(0.8, h * 0.36)],
        [head, y1],
      ];
  for (const k of [-1, 1]) {
    const N: P3 = [t[0] * k, 0, t[1] * k];
    for (let i = 0; i < prof.length - 1; i++) {
      const [d0, z0] = prof[i]!,
        [d1, z1] = prof[i + 1]!;
      b.face([q(0, z0, k), q(d0, z0, k), q(d1, z1, k), q(0, z1, k)], N, FIN, 'near');
    }
  }
  const F: P3 = [n[0], 0, n[1]];
  for (let i = 0; i < prof.length - 1; i++) {
    const [d0, z0] = prof[i]!,
      [d1, z1] = prof[i + 1]!,
      dy = z1 - z0,
      dd = d1 - d0,
      L = Math.hypot(dy, dd) || 1,
      Nf: P3 = [(n[0] * dy) / L, -dd / L, (n[1] * dy) / L];
    b.face([q(d0, z0, -1), q(d0, z0, 1), q(d1, z1, 1), q(d1, z1, -1)], Nf, FIN, i === 1 ? 'mid' : 'near');
  }
  // Subtle recessed centre groove on the shaft of front fins to read as paired thin plates (03.jpg).
  if (detailed) {
    const [, z0] = prof[1]!,
      [, z1] = prof[2]!;
    b.face([q(depth + 0.008, z0, -0.32), q(depth + 0.008, z0, 0.32), q(depth + 0.008, z1, 0.32), q(depth + 0.008, z1, -0.32)], F, FIN_DEEP, 'near');
  }
}

/** 1.5 m pitched light-walnut flared fins over pale wall panels & recessed louvered windows, or wide horizontal timber louvre bays over the drive. */
function floorFronts(b: Builder, wall: readonly P2[], y0: number, y1: number, k: Block, screened: Set<number>) {
  const detailed = Boolean(k.front);
  wall.forEach((p, i) => {
    const q = wall[(i + 1) % wall.length]!,
      L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (L < 1.8) return;
    const n = edgeNormal(p, q),
      m = Y.inv([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]),
      screen = screened.size > 0 && k.base === F1 && m[1] < -275 && [...screened].some((e) => onEdge(k.slab, e, p, q)),
      inset = (s: number): P2 => [p[0] + ((q[0] - p[0]) * s) / L, p[1] + ((q[1] - p[1]) * s) / L],
      out = (r: P2, o: number): P2 => [r[0] + n[0] * o, r[1] + n[1] * o];
    if (screen) {
      // Wide horizontal timber louvre bays over the open undercroft drive (01.jpg, 13.jpg).
      b.glazing([out(inset(0.15), 0.04), out(inset(L - 0.15), 0.04)], { y0: y0 + 0.15, y1: y1 - 0.08, bay: 2.7, glass: GLASS, collide: false });
      for (let y = y0 + 0.22; y < y1 - 0.1; y += 0.22) bar(b, out(inset(0.15), 0.42), out(inset(L - 0.15), 0.42), y, 0.11, LOUVRE);
      for (const f of along(p, q, 2.7)) walnutFin(b, f, y0, y1, 0.48, 1.02, 0.65, 0.24, true);
      return;
    }
    // Plain cream concrete corner wall panels with recessed windows & upper louvres only in the middle bays (01.jpg, 03.jpg).
    const e = Math.min(2.0, L * 0.22);
    if (L > 4.8) {
      b.glazing([out(inset(e), 0.04), out(inset(L - e), 0.04)], {
        y0: y0 + 0.35,
        y1: y0 + 1.25,
        bay: detailed ? 1.5 : 3.0,
        glass: GLASS,
        collide: false,
      });
      b.glazing([out(inset(e), 0.04), out(inset(L - e), 0.04)], {
        y0: y0 + 1.25,
        y1: y1 - 0.08,
        bay: detailed ? 1.5 : 3.0,
        glass: LOUVRE,
        collide: false,
      });
    }
    if (detailed || m[1] < -262) {
      for (const f of along(p, q, detailed ? 1.5 : 3.6)) walnutFin(b, f, y0, y1, 0.42, 0.96, 0.58, 0.26, detailed);
    }
  });
}
function onEdge(slab: readonly P2[], e: number, p: P2, q: P2) {
  const a = Y.at(...slab[e]!),
    c = Y.at(...slab[(e + 1) % slab.length]!),
    L = Math.hypot(c[0] - a[0], c[1] - a[1]),
    off = (r: P2) => Math.abs(((c[0] - a[0]) * (r[1] - a[1]) - (c[1] - a[1]) * (r[0] - a[0])) / L);
  return off(p) < 1.8 && off(q) < 1.8;
}
function bar(b: Builder, a: P2, c: P2, y: number, h: number, s: Surface) {
  const n = edgeNormal(a, c);
  b.face([[a[0], y, a[1]], [c[0], y, c[1]], [c[0], y + h, c[1]], [a[0], y + h, a[1]]], [n[0] * 0.85, 0.52, n[1] * 0.85], s, 'near');
}

function lowSlab(b: Builder, d: Draft) {
  // Ground-level fluted slab reaching past the middle tower corner on smooth round concrete columns (01.jpg, 02.jpg, 13.jpg).
  const ring = clean(at([[-66.8, -299.5], [-53.5, -299.5], [-51.8, -284.5], [-53.5, -284.5], [-53.5, -286.5], [-66.8, -286.5]]));
  b.prism(ring, F1 - EDGE, F1, BAND, { bottom: SOFFIT, top: BAND, collide: false, occlude: true });
  ring.forEach((p, i) => bandFlutes(b, p, ring[(i + 1) % ring.length]!, F1 - EDGE + 0.02, F1 - 0.03, 0.34));
  // Recessed ground unit behind the corner column, with slatted bronze-grey roller shutters (01.jpg, 13.jpg).
  d.box(-62.9, -295.6, -55.2, -286, G - 1, F1 - EDGE, WALL, { reach: 'far', collide: true, occlude: true });
  for (const u of [-60.9, -57.6]) d.bit(u - 1.35, -295.68, u + 1.35, -295.6, G, G + 2.65, SHUTTER, 'mid');
  // Smooth fat round columns at the low-slab corners (01.jpg, 02.jpg, 13.jpg).
  for (const [u, v] of [[-65.8, -298.6], [-59.5, -298.7], [-54.4, -298.6]] as const) {
    const p = Y.at(u, v);
    ribbedColumn(b, p[0], p[1], 0.36, G - 0.5, F1 - EDGE, G + 1.5);
  }
  // Subtle light mural panel on the drive-facing wall of the ground bay (13.jpg).
  d.bit(-55.2, -294.2, -55.14, -289.4, G + 0.1, G + 2.6, surf('render', '#e0dad0'));
}

/** Smooth round concrete column with subtle ribbed joint ring ~1.5 m up and chamfered base collar (06.jpg, 07.jpg, 10.jpg). */
function ribbedColumn(b: Builder, x: number, z: number, r: number, y0: number, y1: number, jointY: number) {
  b.column(x, z, r, y0, y1, COL, 'far');
  b.column(x, z, r + 0.028, y0, y0 + 0.14, COL_JOINT, 'near');
  if (jointY > y0 + 0.4 && jointY < y1 - 0.4) {
    b.column(x, z, r + 0.015, jointY - 0.035, jointY + 0.035, COL_JOINT, 'near');
  }
}

/** Barrel vault with stepped double front rim and transverse ceiling ribs (02.jpg, 05.jpg, 07.jpg, 10.jpg, 12.jpg). */
function yihVault(b: Builder, mouth: P2, axis: P2, length: number, spring: number, r: number) {
  const side: P2 = [-axis[1], axis[0]],
    K = 10,
    outerThick = 0.2,
    innerStep = 0.28,
    innerThick = 0.16,
    q = (i: number, R: number, l: number): P3 => {
      const a = (Math.PI * i) / K;
      return [mouth[0] + side[0] * Math.cos(a) * R + axis[0] * l, spring + Math.sin(a) * R, mouth[1] + side[1] * Math.cos(a) * R + axis[1] * l];
    },
    N = (i: number, k: number): P3 => {
      const a = (Math.PI * (i + 0.5)) / K;
      return [side[0] * Math.cos(a) * k, Math.sin(a) * k, side[1] * Math.cos(a) * k];
    };
  for (let i = 0; i < K; i++) {
    // Outer barrel shell + stepped front hood
    b.face([q(i, r, 0), q(i + 1, r, 0), q(i + 1, r, length), q(i, r, length)], N(i, 1), CREAM, 'always');
    b.face([q(i, r - outerThick, 0), q(i + 1, r - outerThick, 0), q(i + 1, r - outerThick, innerStep), q(i, r - outerThick, innerStep)], N(i, -1), SOFFIT, 'far');
    b.face([q(i, r - outerThick, 0), q(i, r, 0), q(i + 1, r, 0), q(i + 1, r - outerThick, 0)], [-axis[0], 0, -axis[1]], CREAM, 'always');
    // Recessed second rim & deep barrel ceiling soffit
    const rIn = r - outerThick - innerThick;
    b.face([q(i, rIn, innerStep), q(i, r - outerThick, innerStep), q(i + 1, r - outerThick, innerStep), q(i + 1, rIn, innerStep)], [-axis[0], 0, -axis[1]], BAND_SHADE, 'mid');
    b.face([q(i, rIn, innerStep), q(i + 1, rIn, innerStep), q(i + 1, rIn, length), q(i, rIn, length)], N(i, -1), SOFFIT, 'far');
  }
  // Transverse perforated ceiling ribs every ~4.5 m running back under the wing (07.jpg, 09.jpg).
  const rIn = r - outerThick - innerThick;
  for (let l = 4.5; l < length - 1; l += 6.0) {
    for (let i = 1; i < K - 1; i++) {
      b.face([q(i, rIn - 0.05, l), q(i + 1, rIn - 0.05, l), q(i + 1, rIn - 0.05, l + 0.14), q(i, rIn - 0.05, l + 0.14)], N(i, -1), BAND_SHADE, 'near');
    }
  }
}

/** Wavy spandrel wall linking the crowns of the terrace barrel vaults (05.jpg, 12.jpg). */
function wavyParapet(b: Builder, mouth: P2, axis: P2, spring: number, r: number, topY: number) {
  const side: P2 = [-axis[1], axis[0]],
    K = 10,
    q = (i: number, R: number, l: number): P3 => {
      const a = (Math.PI * i) / K;
      return [mouth[0] + side[0] * Math.cos(a) * R + axis[0] * l, spring + Math.sin(a) * R, mouth[1] + side[1] * Math.cos(a) * R + axis[1] * l];
    };
  for (let i = 0; i < K; i++) {
    const p0 = q(i, r, 0.2),
      p1 = q(i + 1, r, 0.2),
      t0: P3 = [p0[0], Math.max(p0[1] + 0.28, topY), p0[2]],
      t1: P3 = [p1[0], Math.max(p1[1] + 0.28, topY), p1[2]];
    b.face([p0, p1, t1, t0], [-axis[0], 0, -axis[1]], CREAM, 'far');
  }
}

function porch(b: Builder, d: Draft) {
  const { u0, u1, v0, v1 } = PORCH,
    pitch = 4.24,
    r = pitch / 2,
    spring = 31.65;

  // Brown-grey brick-paved terrace extending forward in front of the 6 vaults (05.jpg, 12.jpg).
  const terraceRing = clean(
    at(
      fillet(
        [
          [u0 - 4.2, -299.6],
          [u1 + 0.2, -299.6],
          [u1 + 0.2, v1],
          [u0 - 4.2, v1],
        ],
        [0],
        4.2,
        6,
      ),
    ),
  );
  b.prism(terraceRing, F1 - 1.6, F1, PAVER, { top: PAVER, reach: 'always', collide: false });
  b.floor(terraceRing, F1);

  // 6 continuous barrel vaults in a row with stepped double rims & deep ribbed ceilings (01.jpg, 02.jpg, 05.jpg, 10.jpg, 12.jpg).
  for (let i = 0; i < 6; i++) {
    const c = -65.2 - i * pitch,
      len = i < 4 ? v1 - v0 : 12.5;
    yihVault(b, Y.at(c, v0), Y.v, len, spring, r);
    // Wavy continuous parapet spandrel along the upper terrace vaults (05.jpg, 12.jpg).
    if (i >= 2) wavyParapet(b, Y.at(c, v0), Y.v, spring, r, spring + r + 0.25);
    // Tall dark-framed sliding glass doors & arched lunette transoms recessed behind the front columns (05.jpg, 09.jpg, 12.jpg).
    const doorV = v0 + 2.55;
    b.glazing([Y.at(c - r + 0.45, doorV), Y.at(c + r - 0.45, doorV)], {
      y0: F1,
      y1: spring - 0.15,
      bay: 1.25,
      glass: GLASS,
      mullion: { width: 0.055, depth: 0.055, surface: DARK_FRAME },
      transoms: [F1 + 2.55],
      reach: 'mid',
      collide: i < 4,
    });
    for (let k = 0; k < 6; k++) {
      const a0 = (Math.PI * k) / 6,
        a1 = (Math.PI * (k + 1)) / 6,
        ri = r - 0.34,
        p0 = Y.p3(c + Math.cos(a0) * ri, doorV, spring + Math.sin(a0) * ri),
        p1 = Y.p3(c + Math.cos(a1) * ri, doorV, spring + Math.sin(a1) * ri);
      b.face([Y.p3(c, doorV, spring), p0, p1], [-Y.v[0], 0, -Y.v[1]], GLASS, 'near');
    }
    // Linear warm soffit light bar running down the centre of each vault valley (10.jpg, 02.jpg).
    d.bit(c - 0.05, v0 + 0.9, c + 0.05, v0 + Math.min(len - 0.8, 12), spring + r - 0.42, spring + r - 0.36, GLOW, 'near');
  }

  // FAT smooth round columns (0.82 m diameter) standing DIRECTLY under every valley (01.jpg, 02.jpg, 07.jpg, 10.jpg).
  for (let i = 0; i <= 6; i++) {
    const u = -65.2 + r - i * pitch,
      deep = i < 4 ? v1 : v0 + 12.2;
    d.bit(u - 0.32, v0 + 0.05, u + 0.32, deep, spring - 0.28, spring + 0.22, CREAM, 'far');
    if (i > 0 && i < 6) d.bit(u - 0.1, v0 + 0.7, u + 0.1, v0 + 9.5, spring - 0.32, spring - 0.27, GLOW, 'near');
    const colRows = i < 4 ? [v0 + 1.15, v0 + 6.8, v0 + 12.4, v0 + 17.5] : [v0 + 1.15, v0 + 6.8];
    for (const v of colRows) {
      const p = Y.at(u, v);
      if (u < -63.4) ribbedColumn(b, p[0], p[1], 0.41, F1, spring - 0.25, F1 + 1.5);
    }
  }

  // Closing pale concrete wall behind the vault crowns and the F3 slab edge they tuck into.
  d.box(u0 + 0.6, -292.4, u1, -292, spring + 1.85, F3, CREAM, { reach: 'mid', collide: false });
  d.bit(-104, -293.6, u1, -292, F3 - EDGE, F3, BAND, 'mid');

  // Projecting room above the vaults with concave-swept fluted band (01.jpg, 02.jpg, 10.jpg).
  const bay = clean(at(fillet([[-66.2, -293.4], [-73.5, -293.4], [-73.5, -297.6], [-93.2, -297.6], [-93.2, -291], [-66.2, -291]], [1], 3.2, 5)));
  b.prism(bay, F4 - EDGE + 0.25, F4 + 0.25, BAND, { bottom: SOFFIT, top: BAND, collide: false, occlude: false });
  bay.forEach((p, i) => bandFlutes(b, p, bay[(i + 1) % bay.length]!, F4 - EDGE + 0.27, F4 + 0.22, 0.36));
  const room = Y.rect(-92, -296.4, -75, -292);
  b.prism(room, F3 - 0.2, F4 - EDGE + 0.25, WALL, { occlude: false });
  floorFronts(b, clean(room), F3 - 0.2, F4 - EDGE + 0.25, { slab: [], base: F3, levels: [], front: true }, new Set());
  d.box(-93.2, -297.6, -74, -292, F3 - 0.95, F3 - 0.2, BAND, { reach: 'far', collide: false });

  // Canteen veranda inside the sliding glass doors (09.jpg).
  canteen(b, d, v0 + 3.8);

  // Curved solid cream terrace parapet with rounded corner, semicircular rain-tree well & L-shaped slab benches (05.jpg, 12.jpg).
  terraceEdge(b, d);

  // Street stair up from the drive to the vaulted terrace + mown slope drainage channel (01.jpg, 02.jpg, 13.jpg).
  const v = -300.6;
  b.stairs(Y.at(-61.2, v), Y.at(-72.8, v), 2.8, G, F1, STEP);
  d.box(-79.6, v - 1.4, -72.8, v0 + 0.1, F1 - 3, F1, PAVER, { reach: 'mid', collide: true });
  for (const s of [-1.55, 1.55]) {
    raked(b, Y.at(-60.8, v + s), Y.at(-73, v + s), G + 0.6, F1 + 0.95, G - 1);
    if (s < 0) d.box(-79.6, v + s - 0.14, -73, v + s + 0.14, F1 - 3, F1 + 1.05, CREAM, { reach: 'mid', collide: true });
  }
  d.box(-73, v0 - 0.18, u1, v0 + 0.12, G - 0.5, F1 + 0.95, CREAM, { reach: 'mid', collide: true });
  d.box(-79.8, v - 1.5, -79.4, v0, F1 - 3, F1 + 1.05, CREAM, { reach: 'mid', collide: true });
  // Stepped dark-stone drainage channel running along the grassy slope beside the stair (01.jpg, 02.jpg).
  for (let i = 0; i < 8; i++) {
    const su = -63.5 - i * 2.1,
      sy = G + 0.25 + i * 0.45;
    d.bit(su - 1.1, -303.1, su + 1.1, -302.3, sy - 0.25, sy, surf('concrete', '#585a56'), 'near');
  }
  // Planted bank & low cream planter wall beside the drive (01.jpg, 13.jpg).
  d.box(-83, -304.9, -61, -304.55, G - 1, G + 0.78, CREAM, { reach: 'mid', collide: true });
  d.box(-61.3, -304.9, -61, -302.3, G - 1, G + 0.78, CREAM, { reach: 'mid', collide: true });
  b.planting(at([[-82, -304.4], [-61.5, -304.4], [-61.5, -302.4], [-82, -302.4]]), { y: G + 0.62, size: 0.95, density: 0.95 });
}

/** Curved solid cream terrace parapet, built-in cantilevered bench ledge, thick concrete slab benches & old rain tree cutout (05.jpg, 12.jpg). */
function terraceEdge(b: Builder, d: Draft) {
  const wallH = F1 + 1.05,
    baseY = F1 - 1.5;
  const curve: P2[] = [[-79.6, -299.5], [-83.2, -299.5]];
  // Semicircular tree-well bulge curving into the terrace around the old rain tree
  for (let i = 0; i <= 6; i++) {
    const a = (Math.PI * i) / 6;
    curve.push([-86.2 - Math.cos(a) * 2.8, -299.5 + Math.sin(a) * 2.1]);
  }
  // Sweeping rounded west corner of the terrace parapet (12.jpg)
  for (let i = 1; i <= 5; i++) {
    const a = (Math.PI * 0.5 * i) / 5;
    curve.push([-89.4 - Math.sin(a) * 3.4, -299.5 + (1 - Math.cos(a)) * 3.4]);
  }
  curve.push([-92.8, -294.5]);
  for (let i = 0; i < curve.length - 1; i++) {
    const p0 = Y.at(...curve[i]!),
      p1 = Y.at(...curve[i + 1]!),
      n = edgeNormal(p0, p1);
    const seg = clean([
      [p0[0] - n[0] * 0.14, p0[1] - n[1] * 0.14],
      [p1[0] - n[0] * 0.14, p1[1] - n[1] * 0.14],
      [p1[0] + n[0] * 0.14, p1[1] + n[1] * 0.14],
      [p0[0] + n[0] * 0.14, p0[1] + n[1] * 0.14],
    ]);
    b.prism(seg, baseY, wallH, CREAM, { reach: 'mid', collide: true, occlude: false });
    if (i >= 1 && i <= 9) {
      const ledge = clean([
        [p0[0] + n[0] * 0.12, p0[1] + n[1] * 0.12],
        [p1[0] + n[0] * 0.12, p1[1] + n[1] * 0.12],
        [p1[0] + n[0] * 0.62, p1[1] + n[1] * 0.62],
        [p0[0] + n[0] * 0.62, p0[1] + n[1] * 0.62],
      ]);
      b.prism(ledge, F1 + 0.52, F1 + 0.64, BENCH, { reach: 'near', collide: false, occlude: false });
    }
  }
  // Free-standing thick concrete slab & L-shaped benches on the terrace (05.jpg, 12.jpg).
  for (const [u, v, w, dep] of [
    [-82.4, -298.4, 2.2, 0.52],
    [-85.6, -296.8, 2.1, 0.52],
    [-89.5, -297.2, 1.9, 0.52],
  ] as const) {
    d.box(u - w / 2, v - dep / 2, u + w / 2, v + dep / 2, F1 + 0.36, F1 + 0.48, BENCH, { reach: 'near', collide: true });
    d.bit(u - w / 2 + 0.18, v - dep / 2 + 0.04, u - w / 2 + 0.34, v + dep / 2 - 0.04, F1, F1 + 0.36, BENCH);
    d.bit(u + w / 2 - 0.34, v - dep / 2 + 0.04, u + w / 2 - 0.18, v + dep / 2 - 0.04, F1, F1 + 0.36, BENCH);
  }
  d.box(-91.5, -296.6, -90.95, -294.7, F1 + 0.36, F1 + 0.48, BENCH, { reach: 'near', collide: true });
  d.bit(-91.45, -296.4, -91, -296.24, F1, F1 + 0.36, BENCH);
  d.bit(-91.45, -295.0, -91, -294.84, F1, F1 + 0.36, BENCH);

  // Huge old rain tree growing out of the semicircular terrace cutout (05.jpg, 12.jpg).
  const treePt = Y.at(-86.2, -300.6);
  b.tree({ x: treePt[0], z: treePt[1], radius: 7.2, species: 'raintree', y: F1 - 1.2 });
}

/** Canteen veranda inside the sliding glass doors (09.jpg): long counter tables, dark green & coral wire chairs, fans, timber wall. */
function canteen(b: Builder, d: Draft, vStart: number) {
  const TOP = surf('render', '#dad1c0'),
    TIMBER = surf('timber', '#a8845c');
  d.box(-80, vStart + 9.2, -64, vStart + 9.7, F1, F1 + 3.4, TIMBER, { reach: 'near', collide: true });
  d.bit(-80, vStart + 8.4, -64, vStart + 9.2, F1 + 0.92, F1 + 0.98, TIMBER);
  for (let row = 0; row < 2; row++) {
    const v = vStart + 1.8 + row * 3.2;
    for (const [u0, u1] of [[-78.5, -72.2], [-70.8, -65.0]] as const) {
      d.box(u0, v - 0.42, u1, v + 0.42, F1 + 0.78, F1 + 0.84, TOP, { reach: 'near', collide: false });
      for (const lx of [u0 + 0.35, u1 - 0.35]) d.bit(lx - 0.06, v - 0.35, lx + 0.06, v + 0.35, F1, F1 + 0.78, STEEL);
      const chairCol = row === 1 ? CHAIR_CORAL : CHAIR_GREEN;
      for (let cu = u0 + 0.8; cu < u1 - 0.4; cu += 2.2) {
        for (const s of [-0.66, 0.66]) {
          d.bit(cu - 0.2, v + s - 0.2, cu + 0.2, v + s + 0.2, F1 + 0.44, F1 + 0.49, chairCol);
          d.bit(cu - 0.2, v + s * 1.25 - 0.03, cu + 0.2, v + s * 1.25 + 0.03, F1 + 0.49, F1 + 0.86, chairCol);
        }
      }
    }
  }
  for (let i = 0; i < 4; i++) {
    const u = -65.2 - i * 4.24,
      v = vStart + 4.2,
      p = Y.at(u, v);
    b.column(p[0], p[1], 0.03, F1 + 3.85, F1 + 4.9, CREAM, 'near');
    d.bit(u - 0.65, v - 0.06, u + 0.65, v + 0.06, F1 + 3.83, F1 + 3.87, CREAM);
    d.bit(u - 0.06, v - 0.65, u + 0.06, v + 0.65, F1 + 3.83, F1 + 3.87, CREAM);
  }
}

function raked(b: Builder, a: P2, c: P2, y0: number, y1: number, foot: number, s: Surface = CREAM) {
  const n = edgeNormal(a, c);
  for (const k of [-1, 1]) {
    const q = (p: P2, y: number): [number, number, number] => [p[0] + n[0] * 0.14 * k, y, p[1] + n[1] * 0.14 * k];
    b.face([q(a, foot), q(c, foot), q(c, y1), q(a, y0)], [n[0] * k, 0, n[1] * k], s, 'mid');
  }
  b.face(
    [
      [a[0] + n[0] * 0.14, y0, a[1] + n[1] * 0.14],
      [a[0] - n[0] * 0.14, y0, a[1] - n[1] * 0.14],
      [c[0] - n[0] * 0.14, y1, c[1] - n[1] * 0.14],
      [c[0] + n[0] * 0.14, y1, c[1] + n[1] * 0.14],
    ],
    [0, 1, 0],
    s,
    'mid',
  );
  b.barrier([a, c], foot, y1);
}

/** Covered stair between the two wings, from the vaulted terrace to the slope behind. */
function street(b: Builder, d: Draft) {
  const { u0, u1, v0, v1 } = STREET,
    v = (v0 + v1) / 2,
    top = 40.7,
    legs = 4;
  for (let i = 0; i < legs; i++) {
    const w = (u1 - u0) / legs,
      a = u1 - i * w,
      y = (k: number) => F1 + ((top - F1) * k) / legs;
    b.stairs(Y.at(a - 2, v), Y.at(a - w, v), v1 - v0, y(i), y(i + 1), STEP);
    d.box(a - 2, v0, a, v1, y(i) - 0.5, y(i), STEP, { reach: 'near', collide: false });
    b.floor(Y.rect(a - 2, v0, a, v1), y(i));
  }
  d.box(-104, v0 - 0.3, u1, v1 + 0.3, F5 - 0.5, F5 - 0.1, BAND, { reach: 'far', collide: false, occlude: true });
  d.box(u0, v0 - 0.3, -104, v1 + 0.3, F7 - 0.5, F7 - 0.1, BAND, { reach: 'far', collide: false, occlude: true });
}

function drive(b: Builder, d: Draft) {
  // Clean ceiling soffit closing the bottom of the drive overpass so the open undercroft reads dark & deep (01.jpg).
  const overpass = Y.rect(-53.2, -289.2, -36.7, -250.4);
  b.prism(overpass, F1 - 0.65, F1, BAND, { bottom: surf('concrete', '#8f8b84'), top: BAND, collide: false, occlude: true });
  // Tall perimeter columns framing the dark road-level undercroft drive + row of black bollards along the right curb (01.jpg).
  for (const v of [-287.6, -279, -270.5, -262, -253.5]) d.box(-37.7, v - 0.34, -36.9, v + 0.34, G - 0.5, F1 - 0.6, COL, { reach: 'mid', collide: true });
  for (const v of [-287.6, -276, -264]) d.box(-51.5, v - 0.34, -50.7, v + 0.34, G - 0.5, F1 - 0.6, COL, { reach: 'mid', collide: true });
  for (let v = -295.5; v <= -274; v += 2.2) {
    const p = Y.at(-51.9, v);
    b.column(p[0], p[1], 0.075, G - 0.05, G + 0.85, BOLLARD, 'near');
  }
  d.box(-36.8, -275.4, -23.4, -264, 20.5, F1 - EDGE, WALL, { reach: 'far', collide: true, occlude: true });
  b.prism(clean(at([[-24, -275.4], [-22.6, -275.4], [-20, -267], [-22.6, -264], [-24, -264]])), 20.5, F1 - EDGE, WALL);
  glaze(b, clean(at([[-35, -275.5], [-24, -275.5], [-24, -275], [-35, -275]])), {
    y0: 23.6,
    y1: 26,
    bay: 1.6,
    glass: GLASS,
    mullion: { width: 0.08, depth: 0.05, surface: DARK_FRAME },
    collide: false,
  });
  for (let v = -286; v < -252; v += 5) d.bit(-46.5, v, -42, v + 0.25, F1 - 0.72, F1 - 0.64, GLOW);
}

/** Renovated 2025 Atrium (08.jpg, 15.jpg): wide straight stair (left seat steps, right stair), solid sand parapets, luminous vaulted glass ceiling, arched timber booths, exact 2025 stalls & PitStop. */
function atrium(b: Builder, d: Draft) {
  const { u0, u1, v0, v1 } = ATRIUM,
    INNER = surf('render', '#dad3c4'),
    PALE = surf('concrete', '#e2dfd8'),
    top = F4 - 1.0;

  d.box(u0 - 1, v0, u1 + 0.4, v1, G - 0.8, G, FLOOR, { reach: 'mid', collide: false });
  b.floor(Y.rect(u0 - 1, v0, u1 + 0.4, v1), G);
  b.stairs(Y.at(u1 + 3.4, v1 - 4), Y.at(u1 + 0.4, v1 - 4), 7, 22.6, G, STEP);

  d.box(u0, v0, u1, v0 + 0.25, G - 1, top, INNER, { reach: 'mid', collide: true });
  d.box(u0, v1 - 0.3, u1, v1, F1 - 0.6, top, INNER, { reach: 'mid' });

  // Right wall with TWO ARCHED OPENINGS framing warm orange-brown timber study booths (08.jpg right).
  for (let i = 0; i < 2; i++) {
    const bv0 = v0 + 1.2 + i * 5.2,
      bv1 = bv0 + 4.4;
    d.box(u1 - 2.2, bv0 + 0.2, u1 - 0.1, bv1 - 0.2, G, G + 1.05, BOOTH, { reach: 'near', collide: true });
    d.bit(u1 - 2.2, bv0 + 0.2, u1 - 0.1, bv0 + 0.35, G, G + 2.5, BOOTH);
    d.bit(u1 - 2.2, bv1 - 0.35, u1 - 0.1, bv1 - 0.2, G, G + 2.5, BOOTH);
    const midV = (bv0 + bv1) / 2,
      rad = 1.95;
    for (let k = 0; k < 6; k++) {
      const a0 = (Math.PI * k) / 6,
        a1 = (Math.PI * (k + 1)) / 6,
        vv0 = midV - Math.cos(a0) * rad,
        vv1 = midV - Math.cos(a1) * rad,
        yy0 = G + 1.3 + Math.sin(a0) * rad,
        yy1 = G + 1.3 + Math.sin(a1) * rad;
      b.face([Y.p3(u1 - 2.3, vv0, yy0), Y.p3(u1 - 2.3, vv1, yy1), Y.p3(u1 - 2.3, vv1, F1 + 0.1), Y.p3(u1 - 2.3, vv0, F1 + 0.1)], [-Y.u[0], 0, -Y.u[1]], INNER, 'near');
    }
  }
  d.box(u1 - 2.35, v0 + 0.5, u1 - 2.15, v1 - 0.5, F1 - 0.1, F1 + 1.15, PARAPET_SAND, { reach: 'mid', collide: true });

  // Four ground-floor food kiosks along the south atrium wall (15.jpg, exact Aug 2025 order).
  for (let i = 0; i < 4; i++) {
    const c = u0 + 2.1 + i * 3.5;
    d.box(c + 1.52, v1 - 0.9, c + 1.96, v1 - 0.35, G, top, PALE, { reach: 'mid', collide: true });
    glaze(b, clean(Y.rect(c - 1.3, v1 - 0.4, c + 1.2, v1 - 0.3)), {
      y0: F1 + 1,
      y1: F1 + 2.7,
      bay: 0.85,
      glass: surf('glass', '#464a45'),
      mullion: { width: 0.06, depth: 0.04, surface: DARK_FRAME },
      transoms: [F1 + 2.1],
      collide: false,
    });
    kiosk(d, c, v1 - 0.35, i);
  }
  // CHAGEE cafe on the adjacent calm medium-grey wall bay (BRIEF Signs).
  d.box(u0 + 0.4, v0 + 0.25, u0 + 4.4, v0 + 0.42, G, G + 3.4, surf('render', '#6d6f71'), { reach: 'near', collide: true });
  d.text('CHAGEE', u0 + 1.1, v0 + 0.44, G + 2.15, [1, 0], 0.42, surf('sign', '#f5f4f0'), { depth: 0.04, reach: 'near', spacing: 1.08 });
  for (let s = 0; s < 5; s++) d.bit(u0 + 1.35 + s * 0.42, v0 + 0.43, u0 + 1.55 + s * 0.42, v0 + 0.45, G + 1.72, G + 1.92, surf('sign', '#ecebe6'));

  // Wide monumental straight atrium stair (08.jpg): left half warm sand seat steps, right half concrete stair, solid sand parapets both sides.
  const foot = u0 + 8.6,
    s0 = v0 + 0.6,
    seatEnd = v0 + 4.6,
    stairEnd = v0 + 8.6;
  for (let k = 0; k < 7; k++) {
    const h = ((F1 - G) * (k + 1)) / 7,
      edgeU = foot - k * 1.12;
    d.box(u0 - 0.2, s0, edgeU, seatEnd, G - 0.1, G + h, SEAT, { reach: 'near', collide: true });
    d.box(u0 - 0.2, seatEnd, edgeU - 0.28, seatEnd + 0.35, G - 0.1, G + h, SEAT, { reach: 'near', collide: false });
  }
  b.stairs(Y.at(foot, (seatEnd + stairEnd) / 2), Y.at(u0 + 0.4, (seatEnd + stairEnd) / 2), stairEnd - seatEnd, G, F1, STEP);
  raked(b, Y.at(foot + 0.3, s0 - 0.15), Y.at(u0 + 0.4, s0 - 0.15), G + 1.05, F1 + 1.05, G, PARAPET_SAND);
  raked(b, Y.at(foot + 0.3, stairEnd + 0.15), Y.at(u0 + 0.4, stairEnd + 0.15), G + 1.05, F1 + 1.05, G, PARAPET_SAND);
  d.box(u0 - 6, s0 - 0.2, u0 + 0.4, stairEnd + 0.2, F1 - 0.3, F1, FLOOR, { reach: 'near', collide: false });
  b.floor(Y.rect(u0 - 6, s0 - 0.2, u0 + 0.4, stairEnd + 0.2), F1);
  d.box(u0 - 0.1, stairEnd + 0.2, u0 + 0.2, v1, F1 - EDGE, F1 + 1.1, PARAPET_SAND, { reach: 'near', collide: true });
  d.box(u0 + 0.3, v0, u0 + 0.6, v1, F1 + 2.75, top, INNER, { reach: 'mid' });
  d.text('PitStop', u0 + 0.1, stairEnd - 1.2, F1 + 0.2, [0, -1], 1.18, surf('sign', '#f3ecdc'), { font: 'optimer_bold', depth: 0.1, reach: 'near' });

  // Luminous vaulted white glass skylight ceiling + grid ribs + linear lights + ceiling fans (08.jpg).
  const roof = Y.rect(u0 - 0.5, v0 - 0.5, u1 + 0.8, v1 + 0.5);
  b.prism(roof, top + 0.85, top + 0.96, surf('glass', '#c8d6dc'), { bottom: surf('sign', '#eef1ee'), collide: false, occlude: false });
  for (let u = u0 + 0.2; u < u1 + 0.8; u += 3.4) {
    d.bit(u - 0.12, v0, u + 0.12, v1, top, top + 0.35, PALE);
    d.bit(u - 0.04, v0 + 0.4, u + 0.04, v1 - 0.4, top - 0.04, top, GLOW);
  }
  for (let v = v0 + 0.4; v < v1; v += 3.2) {
    d.bit(u0, v - 0.1, u1 + 0.6, v + 0.1, top + 0.08, top + 0.35, PALE);
    d.bit(u0 + 0.4, v - 0.04, u1 + 0.2, v + 0.04, top + 0.04, top + 0.08, GLOW);
  }
  for (const fu of [u0 + 3.6, u0 + 7.0, u0 + 10.4]) {
    const fv = (v0 + v1) / 2,
      p = Y.at(fu, fv);
    b.column(p[0], p[1], 0.03, top - 1.15, top + 0.1, PALE, 'near');
    d.bit(fu - 0.75, fv - 0.06, fu + 0.75, fv + 0.06, top - 1.18, top - 1.14, PALE);
    d.bit(fu - 0.06, fv - 0.75, fu + 0.06, fv + 0.75, top - 1.18, top - 1.14, PALE);
  }
}

const KIOSKS: { name: string; board: string; ink: string; counter: string; menu: string }[] = [
  { name: 'WOK', board: '#b52933', ink: '#f8f5f0', counter: '#4e4944', menu: '#d9a44e' },
  { name: 'TEMPURA', board: '#d1282e', ink: '#fffaf4', counter: '#c8a67d', menu: '#e3bc68' },
  { name: 'WUYANG', board: '#7e968a', ink: '#242b28', counter: '#bfa27a', menu: '#a5cfc9' },
  { name: 'POTATO CORNER', board: '#18a046', ink: '#f6e337', counter: '#15803d', menu: '#8ad463' },
];
function kiosk(d: Draft, u: number, v: number, i: number) {
  const k = KIOSKS[i]!,
    s = (hex: string) => surf('render', hex);
  d.bit(u - 1.55, v - 0.02, u + 1.5, v + 0.02, G, G + 2.9, s('#3b3732'));
  d.box(u - 1.5, v - 0.6, u + 1.45, v - 0.1, G, G + 1.02, s(k.counter), { collide: true });
  d.bit(u - 1.55, v - 0.65, u + 1.5, v - 0.05, G + 1.02, G + 1.08, s('#dcd8cf'));
  d.bit(u - 1.55, v - 0.45, u + 1.5, v - 0.3, G + 2.5, G + 3.45, s(k.board));
  const h = Math.min(0.42, 3.2 / k.name.length);
  d.text(k.name, u + 1.38, v - 0.47, G + 2.96 - h / 2, [-1, 0], h * 1.4, surf('sign', k.ink), { depth: 0.03, reach: 'near' });
  for (const x of [-0.9, 0.1]) d.bit(u + x, v - 0.32, u + x + 0.85, v - 0.27, G + 1.9, G + 2.42, surf('sign', k.menu));
}

function roofs(b: Builder, d: Draft) {
  const panels = (u0: number, v0: number, u1: number, v1: number, y: number) => {
    for (let v = v0; v + 3.2 <= v1; v += 3.6) d.box(u0, v, u1, v + 3.2, y + 0.25, y + 0.42, SOLAR, { reach: 'far', collide: false });
  };
  panels(-102, -291.5, -64.5, -282, F5);
  panels(-102, -275.5, -85.5, -255.5, F5);
  panels(-82, -275.5, -75.5, -249, F5);
  panels(-137, -287, -106, -281, F7);
  panels(-122.5, -275.5, -106, -253.5, F7);
  panels(-72, -278, -54.5, -236, F4);
  panels(-50, -246, -24.5, -218.5, F4);
  const canopy = Y.rect(-52.6, -287.5, -37.5, -262);
  b.prism(canopy, F4 - 0.65, F4, BAND, { bottom: SOFFIT, collide: false });
  panels(-51.5, -286.5, -38.5, -263, F4);
  for (const v of [-286.6, -278.4, -270.4, -263]) for (const u of [-51.6, -45, -38.4]) d.box(u - 0.2, v - 0.2, u + 0.2, v + 0.2, F3, F4 - 0.65, COL, { reach: 'mid', collide: false });
  d.box(-53, -288.7, -37.2, -287.8, F3, F3 + 0.5, BAND, { reach: 'mid', collide: false });
  b.planting(Y.rect(-52.6, -288.6, -37.4, -287.9), { y: F3 + 0.4, size: 0.5, density: 1.4 });
  for (let i = 0; i < 6; i++) for (const v of [-283, -276, -268]) table(d, -50 + i * 2.2, v, F3);
  d.box(-60.5, -295.5, -56, -290.5, F5, F5 + 1.9, surf('render', '#dad9c8'), { reach: 'far', collide: false });
  b.prism(Y.rect(-76, -278, -64, -274.6), F5, F5 + 1.5, BAND, { top: surf('glass', '#93a4ad'), reach: 'far', collide: false });
}
function table(d: Draft, u: number, v: number, y: number) {
  d.bit(u - 0.4, v - 0.4, u + 0.4, v + 0.4, y + 0.7, y + 0.75, surf('timber', '#b08a5e'));
  d.bit(u - 0.05, v - 0.05, u + 0.05, v + 0.05, y, y + 0.7, STEEL);
}

function signs(b: Builder, d: Draft, ground: (x: number, z: number) => number) {
  // Roof sign box on the east corner: warm cream-yellow box with bold dark stacked YUSOF / ISHAK / HOUSE (14.jpg).
  const a = Y.at(-18.9, -267.2),
    t: P2 = (() => {
      const c = Y.at(-22.4, -276.6),
        L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      return [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
    })(),
    n: P2 = [-t[1], t[0]],
    q = (s: number, o: number): P2 => [a[0] + t[0] * s + n[0] * o, a[1] + t[1] * s + n[1] * o],
    BOX_CREAM = surf('render', '#e6d9b8'),
    y = F4 - 0.1;
  b.prism(clean([q(0.4, -0.5), q(9.4, -0.5), q(9.4, -4.6), q(0.4, -4.6)]), F4, F4 + 5.3, BOX_CREAM, { reach: 'always', collide: false });
  ['HOUSE', 'ISHAK', 'YUSOF'].forEach((w, i) => {
    const p = q(2.4, -0.46);
    b.text(w, { at: [p[0], y + 0.75 + i * 1.5, p[1]], along: t, height: 1.29, surface: LETTER, font: 'helvetiker_bold', depth: 0.1, reach: 'far', spacing: 1.05 });
  });
  d.box(-35, -271, -30, -265.5, F4, F4 + 3.4, BAND, { reach: 'far', collide: false });

  // Plinth sign at the mouth of the drive (13.jpg): warm pale concrete monument, NUS crest + NUS left, bronze YUSOF ISHAK HOUSE + address.
  const stone: Surface = surf('concrete', '#dedad2'),
    e: P2 = [-0.9994, 0.0349],
    [u0, v0] = [-38.2, -312.9],
    A = Y.at(u0, v0),
    T: P2 = [Y.u[0] * e[0] + Y.v[0] * e[1], Y.u[1] * e[0] + Y.v[1] * e[1]],
    N: P2 = [-T[1], T[0]],
    r = (l: number, o: number): P2 => [A[0] + T[0] * l + N[0] * o, A[1] + T[1] * l + N[1] * o];
  b.prism(clean([r(0, 0), r(4.7, 0), r(4.7, -0.44), r(0, -0.44)]), 23.5, 24.88, stone, { reach: 'mid' });
  b.prism(clean([r(0.42, 0.04), r(0.62, 0.04), r(0.62, -0.03), r(0.42, -0.03)]), 24.5, 24.72, surf('metal', '#43516b'), { reach: 'near', collide: false });
  b.planting(clean([r(-0.4, 0.25), r(5.1, 0.25), r(5.1, 1.15), r(-0.4, 1.15)]), { size: 0.35, density: 2 });
  b.planting(clean([r(-1.5, -0.8), r(5.2, -0.8), r(5.2, -4.2), r(-1.5, -4.2)]), { size: 0.95, density: 1.1 });
  const put = (w: string, l: number, h: number, size: number, ink: string) => {
    const p = r(l, 0.015);
    b.text(w, { at: [p[0], h, p[1]], along: T, height: size * 1.4, surface: surf('metal', ink), font: 'helvetiker_bold', depth: 0.04, reach: 'near', spacing: 1.04 });
  };
  put('NUS', 0.68, 24.54, 0.16, '#3b4a66');
  put('YUSOF ISHAK HOUSE', 1.48, 24.56, 0.142, '#735035');
  put('31 LOWER KENT RIDGE ROAD, SINGAPORE 119078', 1.48, 24.37, 0.056, '#564c44');
  // Black-and-yellow bollard post right of the plinth at the curb corner (13.jpg), seated cleanly on the ground.
  const bp = r(5.1, 2.5),
    by = ground(bp[0], bp[1]);
  b.column(bp[0], bp[1], 0.065, by - 0.1, by + 0.85, BOLLARD, 'near');
  b.column(bp[0], bp[1], 0.068, by + 0.52, by + 0.72, surf('paint', '#e0b828'), 'near');
}
