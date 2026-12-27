import { clean, defineBuilding, edgeNormal, offset, surf, type Builder, type P2, type Ring, type Surface } from '../../bake/builder.ts';
import { Draft, Frame, along, fillet, flaredFin, flutes, glaze, vault } from './kit.ts';

/** Plan frame: u runs along the long street front, v toward the hill. */
const Y = new Frame(-25.3);
/**
 * Slab tops. yih-04 resects to (-168.2, 25.6, -274.9), bearing 198, up 7.6, 53 deg tall, within 1.6 px; that puts the
 * slab edges of the middle tower at these heights, 3.6 m apart.
 */
const G = 24.05,
  F1 = 27.95,
  F2 = 31.25,
  F3 = 34.85,
  F4 = 38.4,
  F5 = 41.95,
  F6 = 45.5,
  F7 = 49.1,
  EDGE = 0.94;
/** Line where the vaults meet the terrace. */
const PORCH = { u0: -88.4, u1: -62.9, v0: -297, v1: -277.4 };
const ATRIUM = { u0: -37.2, u1: -22.6, v0: -263.9, v1: -250.4 };
/** The covered stair up the hill, open to the sky at neither side of the roof slab over it. */
const STREET = { u0: -139.6, u1: -77.5, v0: -280.4, v1: -277.4 };

const WHITE = surf('render', '#dcdbd8'),
  BEIGE = surf('render', '#d3c3a8'),
  WALL = surf('render', '#cdbca2'),
  FIN = surf('render', '#8a6a55'),
  LOUVRE = surf('louvre', '#a58a76'),
  GLASS = surf('glass', '#2d302f'),
  SHUTTER = surf('louvre', '#56524c'),
  SOLAR = surf('solar', '#3d4657'),
  DECK = surf('membrane', '#8f9a86'),
  STEP = surf('concrete', '#a9a7a2'),
  FLOOR = surf('paver', '#b4b8bd'),
  TIER = surf('render', '#c4b094'),
  STEEL = surf('metal', '#5c5a55'),
  LETTER = surf('render', '#4a4038'),
  GLOW = surf('sign', '#f7f3ea');

interface Block {
  slab: P2[];
  /** Bottom of the lowest wall, then the slab tops above it. */
  base: number;
  levels: number[];
  /** Edges with wide timber louvre bays in place of windows, by index in `slab`. */
  screens?: number[];
  round?: number[];
}
const at = (r: Ring) => Y.ring(r);
const TOWER: Block = { slab: [[-62.9, -299.4], [-52.7, -299.4], [-52.7, -286], [-62.9, -286]], base: F1, levels: [F2, F3, F4, F5] };
const BLOCKS: Block[] = [
  TOWER,
  // Over the drive: louvre bays between the two towers, swept round into both of them.
  {
    slab: [[-53.5, -289.2], [-36.7, -289.2], [-36.7, -276.6], [-22.4, -276.6], [-18.6, -266.8], [-22.2, -263.9], [-36.9, -263.9], [-36.9, -250.4], [-53.5, -250.4]],
    base: F1,
    levels: [F2, F3],
    screens: [0, 1],
    round: [2],
  },
  // Upper floor of the sign tower.
  { slab: [[-36.7, -276.6], [-22.4, -276.6], [-18.6, -266.8], [-22.2, -263.9], [-36.7, -263.9]], base: F3, levels: [F4] },
  { slab: [[-73.8, -286.5], [-52.7, -286.5], [-52.7, -233.9], [-73.8, -233.9]], base: G - 1.5, levels: [F1, F2, F3, F4] },
  { slab: [[-37.4, -250.4], [-22.5, -250.4], [-22.5, -216.4], [-52.6, -216.4], [-52.6, -229.4], [-37.4, -229.4]], base: 20.5, levels: [F1, F2, F3, F4] },
  // Long wing up the hill, split by the covered stair.
  { slab: [[-104, -293.5], [-62.9, -293.5], [-62.9, -280.4], [-104, -280.4]], base: F3 - 1.4, levels: [F4, F5] },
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
    'dossiers/central/yih-04.jpg: middle tower, vaults, fluted slab edges, fins, terrace, stair, planter, plinth sign (camera solved)',
    'dossiers/central/yih-01.jpg: whole roofscape from the north, sign box, open terrace, solar roofs, penthouses',
    'dossiers/central/yih-02.jpg, yih-03.jpg: atrium, kiosks, stair and seating steps, glazed roof',
    'OSM w54583491 footprint, w543548335 drive under the building, w766244973 covered stair',
  ],
  guesses: [
    'place of the atrium: the notch east of the drive, because the photos show the drive behind the seating steps',
    'heights of the two western blocks and all south and west walls',
    'the covered stair runs straight between two wings; no photo shows it',
    'plan depth of the vaults',
  ],
  grades: [
    { ring: at([[-66, -304], [-36, -304], [-36, -229], [-53, -229], [-53, -286], [-66, -286]]), y: G - 0.06, falloff: 5 },
    { ring: at([[-37.4, -264], [-22, -264], [-22, -250.4], [-37.4, -250.4]]), y: G - 0.4, falloff: 3 },
    { ring: at([[-79, -297.4], [-62.9, -297.4], [-62.9, -277], [-79, -277]]), y: F1 - 0.4, falloff: 2.5 },
    ...Array.from({ length: 8 }, (_, i) => {
      const w = (STREET.u1 - STREET.u0) / 8,
        u = STREET.u1 - i * w;
      return { ring: at([[u - w, STREET.v0 - 0.3], [u, STREET.v0 - 0.3], [u, STREET.v1 + 0.3], [u - w, STREET.v1 + 0.3]]), y: F1 + ((40.7 - F1) * i) / 8 - 0.5, falloff: 1.2 };
    }),
  ],
  paving: [at([[-67, -303], [-53, -303], [-53, -287], [-67, -287]]), [[-123.6, -235.2], [-119, -221.1], [-112.9, -202.2], [-109.3, -191.2], [-91.5, -196], [-85.8, -214.8], [-81.2, -230], [-90.9, -231.2]]],
  // The second ring keeps the vaults in sight from the road sign, as in yih-04.
  clearTrees: [at([[-92, -318], [-34, -318], [-34, -286], [-92, -286]]), [[-169.6, -271.2], [-192.5, -217.9], [-214.3, -233.5], [-187.6, -260.9], [-191.2, -268.4], [-172.0, -273.8]]],
  build(b) {
    const d = new Draft(b, Y);
    for (const k of BLOCKS) block(b, k);
    lowSlab(b, d);
    porch(b, d);
    street(b, d);
    drive(b, d);
    atrium(b, d);
    roofs(b, d);
    signs(b, d);
  },
});

function block(b: Builder, k: Block) {
  const slab = clean(at(k.round ? fillet(k.slab, k.round, 5) : k.slab)),
    wall = offset(slab, -1.25),
    screened = new Set((k.screens ?? []).map((i) => i));
  let y0 = k.base;
  k.levels.forEach((top, l) => {
    const ceiling = top - EDGE,
      roof = l === k.levels.length - 1;
    b.prism(wall, y0, ceiling, WALL, { top: false, occlude: true });
    b.prism(slab, ceiling, top, WHITE, { bottom: WHITE, top: roof ? DECK : WHITE, occlude: true });
    slab.forEach((p, i) => flutes(b, p, slab[(i + 1) % slab.length]!, ceiling + 0.02, top - 0.04, 0.42, WHITE));
    if (ceiling - y0 < 4.2 && ceiling - y0 > 2) floorFronts(b, wall, y0, ceiling, k, screened);
    y0 = top;
  });
}

/** Fins about a metre apart with louvres over windows between them, or wide louvre bays over the drive. */
function floorFronts(b: Builder, wall: readonly P2[], y0: number, y1: number, k: Block, screened: Set<number>) {
  wall.forEach((p, i) => {
    const q = wall[(i + 1) % wall.length]!,
      L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (L < 2.4) return;
    const n = edgeNormal(p, q),
      m = Y.inv(p),
      screen = screened.size > 0 && k.base === F1 && m[1] < -276 && [...screened].some((e) => onEdge(k.slab, e, p, q)),
      inset = (s: number): P2 => [p[0] + ((q[0] - p[0]) * s) / L, p[1] + ((q[1] - p[1]) * s) / L];
    const out = (r: P2, o: number): P2 => [r[0] + n[0] * o, r[1] + n[1] * o];
    if (screen) {
      b.glazing([out(inset(0.2), 0.05), out(inset(L - 0.2), 0.05)], { y0: y0 + 0.9, y1, bay: 2.6, glass: GLASS, collide: false });
      for (let y = y0 + 0.9; y < y1 - 0.2; y += 0.34) bar(b, out(inset(0.2), 0.35), out(inset(L - 0.2), 0.35), y, 0.17, LOUVRE);
      for (const f of along(p, q, 2.6)) flaredFin(b, f, y0, y1, 0.5, 1.1, 0.16, FIN);
      return;
    }
    const e = 1.7;
    if (L > 5) {
      b.glazing([out(inset(e), 0.05), out(inset(L - e), 0.05)], { y0: y0 + 0.45, y1: y0 + 1.35, bay: 1.05, glass: GLASS, collide: false });
      b.glazing([out(inset(e), 0.05), out(inset(L - e), 0.05)], { y0: y0 + 1.35, y1: y1 - 0.1, bay: 1.05, glass: LOUVRE, collide: false });
    }
    for (const f of along(p, q, 1.05)) flaredFin(b, f, y0, y1, 0.38, 0.95, 0.15, FIN);
  });
}
function onEdge(slab: readonly P2[], e: number, p: P2, q: P2) {
  const a = Y.at(...slab[e]!),
    c = Y.at(...slab[(e + 1) % slab.length]!),
    n = edgeNormal(p, q),
    L = Math.hypot(c[0] - a[0], c[1] - a[1]),
    off = (r: P2) => Math.abs(((c[0] - a[0]) * (r[1] - a[1]) - (c[1] - a[1]) * (r[0] - a[0])) / L);
  return off(p) < 1.6 && off(q) < 1.6 && Math.hypot(...n) > 0;
}
function bar(b: Builder, a: P2, c: P2, y: number, h: number, s: Surface) {
  const n = edgeNormal(a, c);
  b.face([[a[0], y, a[1]], [c[0], y, c[1]], [c[0], y + h, c[1]], [a[0], y + h, a[1]]], [n[0] * 0.8, 0.6, n[1] * 0.8], s, 'near');
}

function lowSlab(b: Builder, d: Draft) {
  // The first slab reaches past the tower on the street side and runs along the drive (yih-04).
  const ring = clean(at([[-66.6, -299.4], [-53.7, -299.4], [-51.6, -282], [-53.5, -282], [-53.5, -286.5], [-66.6, -286.5]]));
  b.prism(ring, F1 - EDGE, F1, WHITE, { bottom: WHITE, occlude: true });
  ring.forEach((p, i) => flutes(b, p, ring[(i + 1) % ring.length]!, F1 - EDGE + 0.02, F1 - 0.04, 0.42, WHITE));
  // Shop units set back under it, roller shutters, square posts at the edge.
  d.box(-62.9, -296, -55.4, -286, G - 1, F1 - EDGE, BEIGE, { reach: 'far', collide: true, occlude: true });
  for (const u of [-61.4, -57.9]) d.bit(u - 1.3, -296.08, u + 1.3, -296, G, G + 2.55, SHUTTER, 'mid');
  for (const [u, v] of [[-65.9, -298.7], [-59.6, -298.9], [-54.4, -298.7]] as const) d.box(u - 0.22, v - 0.22, u + 0.22, v + 0.22, G - 0.5, F1 - EDGE, BEIGE, { reach: 'mid', collide: true });
  d.bit(-55.4, -294.5, -55.34, -289.5, G + 0.05, G + 2.7, surf('render', '#e2d5bd'));
}

function porch(b: Builder, d: Draft) {
  const { u0, u1, v0, v1 } = PORCH,
    pitch = 4.24,
    spring = 32.35,
    SOFFIT = surf('render', '#d9cdb8');
  d.box(u0, v0, u1, v1, F1 - 1.6, F1, FLOOR, { reach: 'far', collide: false });
  b.floor(Y.rect(u0, v0, u1, v1), F1);
  d.box(-78.6, v0 + 1.2, -78.3, -293, F1 - 1.5, spring, WALL, { reach: 'mid', collide: true });
  for (let i = 0; i < 6; i++) {
    const c = -65.2 - i * pitch;
    vault(b, Y.at(c, v0), Y.v, i < 4 ? v1 - v0 : 4.5, spring, pitch / 2, 0.16, WHITE, SOFFIT);
  }
  for (let i = 0; i <= 6; i++) {
    const u = -65.2 + pitch / 2 - i * pitch,
      deep = i < 4 ? v1 : v0 + 4.5;
    d.bit(u - 0.3, v0 + 0.1, u + 0.3, deep, spring - 0.35, spring + 0.5, WHITE, 'mid');
    for (const v of i < 4 ? [v0 + 1.7, v0 + 8, v0 + 14.2] : [v0 + 1.7]) {
      const p = Y.at(u, v);
      if (u < -63.5) b.column(p[0], p[1], 0.38, i < 4 ? F1 : 28, spring - 0.3, BEIGE);
    }
  }
  // Closing wall above the vaults and the slab they run into.
  d.box(u0 + 1, -292.4, u1, -292, spring + 1.9, F3, WHITE, { reach: 'mid' });
  d.bit(-104, -293.6, u1, -292, F3 - EDGE, F3, WHITE, 'mid');

  // Projecting room above the vaults with its own swept edge.
  const bay = clean(at(fillet([[-66.5, -293.4], [-73.5, -293.4], [-73.5, -297.6], [-93, -297.6], [-93, -291], [-66.5, -291]], [1], 3.4)));
  b.prism(bay, F4 - EDGE + 0.35, F4 + 0.35, WHITE, { bottom: WHITE, occlude: false });
  bay.forEach((p, i) => flutes(b, p, bay[(i + 1) % bay.length]!, F4 - EDGE + 0.37, F4 + 0.3, 0.42, WHITE));
  const room = Y.rect(-92, -296.4, -75, -292);
  b.prism(room, F3 - 0.2, F4 - EDGE + 0.35, WALL, { occlude: false });
  floorFronts(b, clean(room), F3 - 0.2, F4 - EDGE + 0.35, { slab: [], base: F3, levels: [] }, new Set());
  d.box(-93, -297.6, -74, -292, F3 - 0.95, F3 - 0.2, WHITE, { reach: 'far' });

  // Street stair up to the terrace between raked beige walls, then on to the hill.
  const v = -300.7;
  b.stairs(Y.at(-61, v), Y.at(-73, v), 2.6, G, F1, STEP);
  d.box(-79.4, v - 1.3, -73, v0 + 0.05, F1 - 3, F1, STEP, { reach: 'mid', collide: true });
  for (const s of [-1.45, 1.45]) {
    raked(b, Y.at(-60.6, v + s), Y.at(-73.2, v + s), G + 0.55, F1 + 0.75, G - 1);
    if (s < 0) d.box(-79.4, v + s - 0.12, -73.2, v + s + 0.12, F1 - 3, F1 + 0.95, BEIGE, { reach: 'mid', collide: true });
  }
  d.box(-73, v0 - 0.15, u1, v0 + 0.1, G - 0.5, F1 + 0.85, BEIGE, { reach: 'mid', collide: true });
  d.box(-79.6, v - 1.4, -79.3, v0, F1 - 3, F1 + 0.95, BEIGE, { reach: 'mid', collide: true });
  // Planted bank and its low cream wall beside the drive.
  d.box(-83, -304.9, -61, -304.55, G - 1, G + 0.75, BEIGE, { reach: 'mid', collide: true });
  d.box(-61.3, -304.9, -61, -302.3, G - 1, G + 0.75, BEIGE, { reach: 'mid', collide: true });
  b.planting(at([[-82, -304.4], [-61.5, -304.4], [-61.5, -302.4], [-82, -302.4]]), { y: G + 0.6, size: 1, density: 0.9 });
}
function raked(b: Builder, a: P2, c: P2, y0: number, y1: number, foot: number) {
  const n = edgeNormal(a, c);
  for (const k of [-1, 1]) {
    const q = (p: P2, y: number): [number, number, number] => [p[0] + n[0] * 0.12 * k, y, p[1] + n[1] * 0.12 * k];
    b.face([q(a, foot), q(c, foot), q(c, y1), q(a, y0)], [n[0] * k, 0, n[1] * k], BEIGE, 'mid');
  }
  b.face([[a[0] + n[0] * 0.12, y0, a[1] + n[1] * 0.12], [a[0] - n[0] * 0.12, y0, a[1] - n[1] * 0.12], [c[0] - n[0] * 0.12, y1, c[1] - n[1] * 0.12], [c[0] + n[0] * 0.12, y1, c[1] + n[1] * 0.12]], [0, 1, 0], BEIGE, 'mid');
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
  d.box(-104, v0 - 0.3, u1, v1 + 0.3, F5 - 0.5, F5 - 0.1, WHITE, { reach: 'far', occlude: true });
  d.box(u0, v0 - 0.3, -104, v1 + 0.3, F7 - 0.5, F7 - 0.1, WHITE, { reach: 'far', occlude: true });
}

function drive(b: Builder, d: Draft) {
  // Columns and side walls of the passage the service drive takes under the building.
  for (const v of [-287.6, -279, -270.5, -262, -253.5]) d.box(-37.6, v - 0.3, -37, v + 0.3, G - 0.5, F1 - EDGE, BEIGE, { reach: 'near', collide: true });
  for (const v of [-287.6, -276, -264]) d.box(-51.4, v - 0.3, -50.8, v + 0.3, G - 0.5, F1 - EDGE, BEIGE, { reach: 'near', collide: true });
  d.box(-36.8, -275.4, -23.4, -264, 20.5, F1 - EDGE, BEIGE, { reach: 'far', collide: true, occlude: true });
  b.prism(clean(at([[-24, -275.4], [-22.6, -275.4], [-20, -267], [-22.6, -264], [-24, -264]])), 20.5, F1 - EDGE, BEIGE);
  glaze(b, clean(at([[-35, -275.5], [-24, -275.5], [-24, -275], [-35, -275]])), { y0: 23.6, y1: 26, bay: 1.6, glass: GLASS, mullion: { width: 0.08, depth: 0.05, surface: STEEL }, collide: false });
  for (let v = -286; v < -252; v += 5) d.bit(-46.5, v, -42, v + 0.3, F1 - EDGE - 0.1, F1 - EDGE, GLOW);
}

function atrium(b: Builder, d: Draft) {
  const { u0, u1, v0, v1 } = ATRIUM,
    INNER = surf('render', '#c9baa4'),
    PALE = surf('render', '#d6d6d3'),
    top = F4 - 1.2;
  d.box(u0 - 1, v0, u1 + 0.4, v1, G - 0.8, G, FLOOR, { reach: 'mid', collide: false });
  b.floor(Y.rect(u0 - 1, v0, u1 + 0.4, v1), G);
  b.stairs(Y.at(u1 + 3.4, v1 - 4), Y.at(u1 + 0.4, v1 - 4), 7, 22.6, G, STEP);
  // North wall behind the seating, south wall over the kiosks.
  d.box(u0, v0, u1, v0 + 0.25, G - 1, top, INNER, { reach: 'mid', collide: true });
  d.box(u0, v1 - 0.3, u1, v1, F1 - 0.6, top, INNER, { reach: 'mid' });
  for (let i = 0; i < 4; i++) {
    const c = u0 + 2.3 + i * 3.5;
    d.box(c + 1.5, v1 - 0.9, c + 1.95, v1 - 0.35, G, top, PALE, { reach: 'mid', collide: true });
    glaze(b, clean(Y.rect(c - 1.3, v1 - 0.4, c + 1.2, v1 - 0.3)), { y0: F1 + 1, y1: F1 + 2.7, bay: 0.62, glass: surf('glass', '#4a4a42'), mullion: { width: 0.07, depth: 0.05, surface: STEEL }, transoms: [F1 + 2.1], collide: false });
    kiosk(b, d, c, v1 - 0.35, i);
  }
  // Seating steps with the stair beside them, rising over the drive to the student lounge.
  const foot = u0 + 8.4,
    s0 = v0 + 0.4,
    s1 = v0 + 6.2;
  for (let k = 0; k < 7; k++) {
    const h = ((F1 - G) * (k + 1)) / 7;
    d.box(u0 - 0.2, s0, foot - k * 1.15, s1, G - 0.2 + 0, G + h, TIER, { reach: 'near', collide: true });
  }
  b.stairs(Y.at(foot, s1 + 1), Y.at(u0 + 0.4, s1 + 1), 2, G, F1, STEP);
  raked(b, Y.at(foot + 0.4, s1 + 2.1), Y.at(u0 + 0.4, s1 + 2.1), G + 1, F1 + 1, G);
  d.box(u0 - 6, v0 + 0.4, u0 + 0.4, s1 + 2.2, F1 - 0.3, F1, FLOOR, { reach: 'near', collide: false });
  b.floor(Y.rect(u0 - 6, v0 + 0.4, u0 + 0.4, s1 + 2.2), F1);
  d.box(u0 - 0.1, s1 + 2.2, u0 + 0.2, v1, F1 - EDGE, F1 + 1.1, INNER, { reach: 'near', collide: true });
  d.box(u0 + 0.3, v0, u0 + 0.6, v1, F1 + 2.75, top, INNER, { reach: 'mid' });
  d.text('PitStop', u0 + 0.1, s1 - 0.8, F1 + 0.15, [0, -1], 1.23, surf('render', '#efe6d2'), { font: 'optimer_bold', depth: 0.12, reach: 'near' });
  // Glazed roof on beige beams.
  const roof = Y.rect(u0 - 0.5, v0 - 0.5, u1 + 0.8, v1 + 0.5);
  b.prism(roof, top + 0.4, top + 0.5, surf('glass', '#8fa3ab'), { bottom: surf('sign', '#c3d2d8'), collide: false, occlude: false });
  for (let u = u0 + 0.3; u < u1 + 0.8; u += 2.4) d.bit(u - 0.12, v0, u + 0.12, v1, top, top + 0.4, INNER);
  for (let v = v0 + 1; v < v1; v += 1.9) d.bit(u0, v - 0.06, u1 + 0.6, v + 0.06, top + 0.22, top + 0.4, INNER);
}

const KIOSKS: { name: string; board: string; ink: string; counter: string }[] = [
  { name: 'WOK', board: '#a3232f', ink: '#f4efe8', counter: '#5a5650' },
  { name: 'TEMPURA RAMEN', board: '#c3202c', ink: '#fff4ec', counter: '#c9ab86' },
  { name: 'Mini Wok & Dim Sum', board: '#5f756c', ink: '#f0f1ec', counter: '#b28a63' },
  { name: 'POTATO CORNER', board: '#18a046', ink: '#f6e337', counter: '#0f6b35' },
];
function kiosk(b: Builder, d: Draft, u: number, v: number, i: number) {
  const k = KIOSKS[i]!,
    s = (hex: string) => surf('render', hex);
  d.bit(u - 1.55, v - 0.02, u + 1.5, v + 0.02, G, G + 2.9, s('#3b3732'));
  d.box(u - 1.5, v - 0.6, u + 1.45, v - 0.1, G, G + 1.02, s(k.counter), { collide: true });
  d.bit(u - 1.55, v - 0.65, u + 1.5, v - 0.05, G + 1.02, G + 1.08, s('#dcd8cf'));
  d.bit(u - 1.55, v - 0.45, u + 1.5, v - 0.3, G + 2.5, G + 3.45, s(k.board));
  const h = Math.min(0.42, 3.4 / k.name.length);
  d.text(k.name, u + 1.35, v - 0.47, G + 2.98 - h / 2, [-1, 0], h * 1.4, surf('sign', k.ink), { depth: 0.03, reach: 'near' });
  for (const x of [-0.9, 0.1]) d.bit(u + x, v - 0.32, u + x + 0.85, v - 0.27, G + 1.9, G + 2.42, surf('sign', ['#c9a24e', '#d9b25a', '#9fd0cd', '#7cc47f'][i]!));
}

function roofs(b: Builder, d: Draft) {
  const panels = (u0: number, v0: number, u1: number, v1: number, y: number) => {
    for (let v = v0; v + 3.2 <= v1; v += 3.6) d.box(u0, v, u1, v + 3.2, y + 0.25, y + 0.42, SOLAR, { reach: 'far' });
  };
  panels(-102, -291.5, -64.5, -282, F5);
  panels(-102, -275.5, -85.5, -255.5, F5);
  panels(-82, -275.5, -75.5, -249, F5);
  panels(-137, -287, -106, -281, F7);
  panels(-122.5, -275.5, -106, -253.5, F7);
  panels(-72, -278, -54.5, -236, F4);
  panels(-50, -246, -24.5, -218.5, F4);
  // Open dining terrace over the drive under a thin solar roof, planted along its edge (yih-01).
  const canopy = Y.rect(-52.6, -287.5, -37.5, -262);
  b.prism(canopy, F4 - 0.65, F4, WHITE, { bottom: BEIGE });
  panels(-51.5, -286.5, -38.5, -263, F4);
  for (const v of [-286.6, -278.4, -270.4, -263]) for (const u of [-51.6, -45, -38.4]) d.box(u - 0.2, v - 0.2, u + 0.2, v + 0.2, F3, F4 - 0.65, BEIGE, { reach: 'mid' });
  d.box(-53, -288.7, -37.2, -287.8, F3, F3 + 0.5, WHITE, { reach: 'mid' });
  b.planting(Y.rect(-52.6, -288.6, -37.4, -287.9), { y: F3 + 0.4, size: 0.5, density: 1.4 });
  for (let i = 0; i < 6; i++) for (const v of [-283, -276, -268]) table(d, -50 + i * 2.2, v, F3);
  // Tower roof: green deck and a pale lift overrun.
  d.box(-60.5, -295.5, -56, -290.5, F5, F5 + 1.9, surf('render', '#d8d7c0'), { reach: 'far' });
  // Long skylight behind the middle tower.
  b.prism(Y.rect(-76, -278, -64, -274.6), F5, F5 + 1.5, WHITE, { top: surf('glass', '#93a4ad'), reach: 'far' });
}
function table(d: Draft, u: number, v: number, y: number) {
  d.bit(u - 0.4, v - 0.4, u + 0.4, v + 0.4, y + 0.7, y + 0.75, surf('timber', '#b08a5e'));
  d.bit(u - 0.05, v - 0.05, u + 0.05, v + 0.05, y, y + 0.7, STEEL);
}

function signs(b: Builder, d: Draft) {
  // Sign box on the sign tower: its face follows the skewed end wall.
  const a = Y.at(-18.9, -267.2),
    t: P2 = (() => {
      const c = Y.at(-22.4, -276.6),
        L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      return [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
    })(),
    n: P2 = [-t[1], t[0]],
    q = (s: number, o: number): P2 => [a[0] + t[0] * s + n[0] * o, a[1] + t[1] * s + n[1] * o],
    CREAM = surf('render', '#e6d9b8'),
    y = F4 - 0.1;
  b.prism(clean([q(0.4, -0.5), q(9.4, -0.5), q(9.4, -4.6), q(0.4, -4.6)]), F4, F4 + 5.3, CREAM, { reach: 'always' });
  ['HOUSE', 'ISHAK', 'YUSOF'].forEach((w, i) => {
    const p = q(2.4, -0.46);
    b.text(w, { at: [p[0], y + 0.75 + i * 1.5, p[1]], along: t, height: 1.29, surface: LETTER, font: 'helvetiker_bold', depth: 0.1, reach: 'far', spacing: 1.05 });
  });
  d.box(-35, -271, -30, -265.5, F4, F4 + 3.4, WHITE, { reach: 'far' });

  // Plinth sign at the mouth of the drive: ends read off yih-04 on the ground plane.
  const s: Surface = surf('concrete', '#c6c4bd'),
    e: P2 = [-0.9994, 0.0349];
  const [u0, v0] = [-38.2, -312.9];
  const A = Y.at(u0, v0);
  const T: P2 = [Y.u[0] * e[0] + Y.v[0] * e[1], Y.u[1] * e[0] + Y.v[1] * e[1]],
    N: P2 = [-T[1], T[0]],
    r = (l: number, o: number): P2 => [A[0] + T[0] * l + N[0] * o, A[1] + T[1] * l + N[1] * o];
  b.prism(clean([r(0, 0), r(4.5, 0), r(4.5, -0.45), r(0, -0.45)]), 23.4, 24.92, s, { reach: 'mid' });
  b.planting(clean([r(-0.4, 0.25), r(4.9, 0.25), r(4.9, 1.1), r(-0.4, 1.1)]), { size: 0.35, density: 2 });
  b.planting(clean([r(-1.5, -0.8), r(5, -0.8), r(5, -4), r(-1.5, -4)]), { size: 0.9, density: 1.1 });
  const put = (w: string, l: number, h: number, size: number, ink: string) => {
    const p = r(l, 0.01);
    b.text(w, { at: [p[0], h, p[1]], along: T, height: size * 1.4, surface: surf('metal', ink), font: 'helvetiker_bold', depth: 0.05, reach: 'near', spacing: 1.04 });
  };
  put('NUS', 0.7, 24.56, 0.17, '#3d4a63');
  put('YUSOF ISHAK HOUSE', 1.5, 24.6, 0.138, '#7a5230');
  put('31 LOWER KENT RIDGE ROAD, SINGAPORE 119078', 1.5, 24.42, 0.056, '#5a5048');
}
