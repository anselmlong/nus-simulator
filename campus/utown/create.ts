import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  inside,
  offset,
  resample,
  ringDist,
  surf,
  type Builder,
  type FacadeRecipe,
  type P2,
  type Ring,
} from '../../bake/builder.ts';
import { cell, frame, LV, PAL, sign, stall, strut, tableSet, type StallLook } from './kit.ts';

/**
 * CREATE Tower: three slabs that slide past one another over a three-storey podium. Plan comes from the steps in OSM
 * w125842215, which match the edges of the north face in create-02 and the end walls in utown-skyline-02.
 * `u` runs across the slabs towards the expressway, `v` along them towards the plaza.
 */
const at = (u: number, v: number): P2 => [0.402 * u + 0.916 * v, 0.916 * u - 0.402 * v];
const box4 = (u0: number, u1: number, v0: number, v1: number): P2[] =>
  clean([at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]);
const G = LV.plaza,
  F = 4.95,
  POD = 30.3,
  /** Floor of the first storey clear of the podium. */
  BASE = 30.2;
const FRAME = surf('metal', '#4e5a5c'),
  SHADE_LINE = surf('metal', '#b9a77f'),
  WHITE = surf('render', '#e4e8ec'),
  ENDWALL = surf('louvre', '#a5a8aa'),
  STONE = surf('concrete', '#cfc5bc'),
  RED = surf('sign', '#c23a34'),
  GOLD = surf('metal', '#c7a454'),
  VINE = surf('hedge', '#5e7a35'),
  SOFFIT_WOOD = surf('timber', '#a9643f'),
  MAUVE = surf('metal', '#6e606b'),
  SOLAR = surf('solar', '#2b3b4e'),
  DECK = surf('membrane', '#a3a5a1');
const STRIPES: FacadeRecipe = {
  kind: 'curtain',
  wall: WHITE,
  glass: surf('glass', '#2a6a7c'),
  spandrel: surf('glass', '#c5cbd3'),
  bay: 1.4,
  sill: 2.95,
  head: 4.5,
  reveal: 0.06,
  mullion: { width: 0.06, depth: 0.1, surface: FRAME },
  ledge: { depth: 0.38, thick: 0.1, at: 4.52, surface: SHADE_LINE },
};
const BLANK: FacadeRecipe = { ...STRIPES, kind: 'blank', wall: ENDWALL, ledge: undefined, mullion: undefined };

export default defineBuilding({
  id: 'utown-create-tower',
  replaces: ['w125842215'],
  sources: [
    'dossiers/utown-core/create-02.jpg and .audit/realism/refs/create/01,02,12.jpg: north/south faces, bright teal clear strips & near-white fritted panels, gold-beige sunshade lines, white blades, louvred stair corner, rooftop trellis & solar array, storey count',
    'dossiers/utown-core/create-01.jpg and .audit/realism/refs/create/03,06.jpg: south-east slab with red CREATE sign and scattered dark mauve blind panels on plaza face, sky terraces with orange-brown timber soffits & tall narrow vine columns',
    '.audit/realism/refs/create/08,10,11.jpg: horizontally ribbed warm-grey metal end walls with 2-storey white horizontal joints, pale beige coursed stone podium wall with gold round crest and red CREATE sign',
    'OSM w125842215 outline, food court w1166270741',
  ],
  guesses: [
    'storey height 4.95 m (the architect section scales to 4.4 to 4.7, create-02 with the camera solved on the Stephen Riady Centre to about 5.2)',
    'plaza-side podium openings, everything inside the podium except the outline of the food court',
    'Fine Food stalls, tables and colours: no photo of the inside was found; stall kinds are carried over from the old model',
    'exact placement pattern of scattered mauve blind panels on the south-east slab plaza face and exact tilt angle of the rooftop trellis solar array',
  ],
  build(b, site) {
    const ring = clean(site.def('w125842215').poly);
    podium(b, ring);
    tower(b);
  },
});

function tower(b: Builder) {
  const roof = BASE + 14 * F;
  // --- North-west slab.
  slab(b, [-867, -853, 10.2, 52], roof);
  const north = box4(-867, -853, 10.2, 52);
  b.roof(north, roof, 0.4, DECK, WHITE);
  // louvred crown behind a rail
  for (const f of [frame(at(-867, 46.8), at(-867, 15.2)), frame(at(-853, 14), at(-853, 52))]) {
    b.prism(cell(f, 0, f.L, -0.3, 0), roof, roof + 4.5, surf('louvre', '#565b5e'), { reach: 'always' });
    b.prism(cell(f, -0.4, f.L + 0.4, -0.35, 0.3), roof + 4.5, roof + 4.75, WHITE, { collide: false });
  }
  b.prism(cell(frame(at(-853, 10.2), at(-867, 10.2)), 0, 14, -0.4, 0), roof, roof + 4.7, ENDWALL);
  b.prism(cell(frame(at(-867, 52), at(-853, 52)), 0, 14, -0.4, 0), roof, roof + 4.7, WHITE);
  blade(b, at(-867, 52.1), at(-867, 46.8), BASE, roof + 6.7);
  blade(b, at(-867, 15.2), at(-867, 10.1), 8, roof + 4.7);
  blade(b, at(-853, 10.1), at(-853, 13.8), 8, roof + 4.7);
  sign(b, [at(-853, 10.2), at(-867, 10.2)], 'CREATE', {
    y: roof + 2.2,
    height: 1.5,
    surface: RED,
    at: 0.32,
    reach: 'far',
    out: 0.1,
    depth: 0.15,
  });

  // --- Central slab: void and hanging garden at its west end, sky terraces at the plaza end.
  const top = roof - 0.8;
  slab(b, [-853, -838, 32, 58], top);
  slab(b, [-852.6, -838.2, 22, 32], top, 45.6);
  gardenVoid(b);
  terraces(b, top);
  b.prism(box4(-854, -837, 21, 70), top, top + 0.7, WHITE, { bottom: PAL.whiteShade, top: DECK });
  for (const u of [-852.8, -838])
    for (const n of [1, 2, 3]) {
      const y = 45.6 + n * 2.87 * F,
        p = at(u, 21.6);
      b.box([p[0], y, p[1]], [2.6, 0.7, 2.2], WHITE, { yaw: -0.4135, reach: 'far' });
    }
  trellis(b, top + 0.7);

  // --- Louvred stair on the north corner.
  const stair = clean([at(-862, 52.05), at(-862, 59.5), at(-853, 66.6), at(-849, 66.6), at(-849, 52.05)]);
  b.prism(stair, POD - 1, top, surf('louvre', '#6a7174'), { top: DECK });
  for (let y = POD + 3; y < top - 1; y += F)
    b.prism(offset(stair, 0.12), y, y + 0.14, PAL.darkMetal, { reach: 'mid', collide: false, occlude: false });
  b.prism(cell(frame(at(-863.6, 52), at(-863.6, 53.6)), 0, 1.6, -9, 0), POD - 1, top - 1, PAL.blackGlass, {
    collide: false,
  });
  for (const v of [54, 57, 60])
    b.prism(box4(-859.5, -855, v, v + 2.6), top + 0.7, top + 3.6, WHITE, { reach: 'far', collide: false });

  // --- South-east slab with the red name on its top band (facing AYE) and scattered mauve blind panels on plaza face (ref 03, 06).
  const low = BASE + 10.4 * F,
    s: [number, number, number, number] = [-838, -824, 35, 64];
  slab(b, s, low);
  // Scattered dark mauve blind panels on the narrow plaza-facing (v = 64) facade beside the sky terraces (ref 03, 06)
  const sePlaza = frame(at(-838, 64), at(-824, 64));
  for (let fl = 0; fl < 10; fl++) {
    const y0 = BASE + fl * F + 0.35;
    const cols = fl % 2 === 0 ? [0.6, 5.2, 10.2] : [2.8, 7.8];
    for (const u of cols) {
      b.prism(cell(sePlaza, u, u + 2.8, 0.04, 0.14), y0, y0 + 1.35, MAUVE, {
        collide: false,
        reach: 'far',
        occlude: false,
      });
    }
  }
  const south = box4(...s);
  b.prism(south, low, low + 4.6, surf('concrete', '#7f8283'), { top: DECK });
  b.sweep(
    south,
    [
      [0, low + 4.6],
      [0.25, low + 4.65],
      [0.25, low + 5],
      [-0.3, low + 5.05],
    ],
    WHITE,
  );
  blade(b, at(-824, 34.9), at(-824, 39.2), 7, low + 5.1);
  sign(b, [at(-824, 64), at(-824, 39.2)], 'CREATE', {
    y: low + 1.05,
    height: 2.4,
    surface: RED,
    at: 0.34,
    out: 0.12,
    reach: 'always',
    depth: 0.25,
    spacing: 1.15,
  });
}

/** One slab: bright teal/white-frit striped long faces with gold-beige sunshade lines, ribbed metal end wall with 2-storey white joints to the west. */
function slab(b: Builder, [u0, u1, v0, v1]: [number, number, number, number], top: number, from = BASE) {
  const ring = box4(u0, u1, v0, v1),
    n = Math.round((top - from) / F),
    h = (top - from) / n;
  b.storeys(ring, { y0: from, floors: n, floorH: h }, (p, q) => {
    const e = edgeNormal(p, q),
      west = e[0] * 0.916 - e[1] * 0.402 < -0.7;
    return west && v0 < 40 && u1 - u0 < 14.2
      ? BLANK
      : { ...STRIPES, sill: h * 0.62, head: h * 0.94, ledge: { ...STRIPES.ledge!, at: h * 0.94 } };
  });
  b.prism(ring, top - 0.05, top, DECK, { sides: false, occlude: false, collide: false });
  if (from === BASE && u1 - u0 < 14.2) {
    // End wall runs down to the ground past the podium's notch: horizontally ribbed metal split by white joints every 2 storeys (ref 08, 10)
    const f = frame(at(u1, v0), at(u0, v0));
    b.prism(cell(f, 0, f.L, -1.5, 0), 6, BASE, ENDWALL);
    for (let y = BASE; y < top; y += 2 * F) {
      b.prism(cell(f, 0.3, f.L - 0.3, 0.02, 0.12), y - 0.12, y + 0.12, WHITE, {
        collide: false,
        reach: 'far',
        occlude: false,
      });
    }
    for (const u of [0, f.L - 0.45])
      b.prism(cell(f, u, u + 0.45, -0.3, 0.35), 7, top + 4.6, WHITE, { collide: false, reach: 'always' });
  }
}
function blade(b: Builder, p: P2, q: P2, y0: number, y1: number) {
  const f = frame(p, q);
  b.prism(cell(f, 0, f.L, -0.4, 0.45), y0, y1, WHITE, { collide: false });
}

/** Three storeys left open low on the west end: planted floor, vines on cables, blank wall behind. */
function gardenVoid(b: Builder) {
  const floor = box4(-853, -838, 20.8, 32);
  b.prism(floor, 31.7, 32.5, WHITE, { bottom: PAL.whiteShade, top: PAL.granite });
  b.prism(floor, 44.9, 45.6, WHITE, { bottom: SOFFIT_WOOD });
  b.prism(box4(-852.8, -838.2, 23, 32), 6, 31.7, WHITE);
  const back = frame(at(-838, 31.9), at(-853, 31.9));
  b.prism(cell(back, 0, back.L, 0, 0.2), 32.5, 44.9, WHITE, { collide: false });
  b.prism(cell(back, 5, 10, 0.2, 0.25), 34, 41.5, PAL.blackGlass, { collide: false, reach: 'far' });
  for (const u of [-852, -839]) b.column(...at(u, 21.8), 0.45, 7, 44.9, WHITE, 'always');
  b.planting(box4(-848.5, -842.5, 22, 25), { y: 32.5, size: 3.4, density: 1.2 });
  for (const u of [-850, -847.4, -844, -841.4]) vine(b, at(u, 20.9), 32.5, 44.9, true);
}
function vine(b: Builder, p: P2, y0: number, y1: number, dense = true) {
  b.box([p[0], y0, p[1]], [0.05, y1 - y0, 0.05], PAL.steel, { reach: 'mid', collide: false });
  // Tall narrow tapered vine column hanging on cables (ref 03, 01)
  const step = dense ? 2.0 : 2.8;
  for (let y = y0, k = 0; y < y1 - 0.8; y += step, k++) {
    const frac = (y - y0) / Math.max(1, y1 - y0);
    const w = (dense ? 0.62 : 0.42) * (1 - 0.35 * frac) + (k % 2) * 0.1;
    b.box([p[0], y, p[1]], [w, step * 0.92, w], VINE, { yaw: k * 0.7, reach: 'far', collide: false });
  }
}

/** Four sky gardens stacked at the plaza end: white slabs, round columns, warm orange-brown timber soffits, glass rails, tall vine columns (ref 03, 06). */
function terraces(b: Builder, top: number) {
  const levels = [0, 1, 2, 3].map((n) => 32.4 + n * 2.87 * F),
    f = frame(at(-849, 69.4), at(-838, 69.4));
  levels.forEach((y, i) => {
    const up = i < 3 ? levels[i + 1] - 0.7 : top,
      deck = box4(-849, -838, 58, 69.6);
    b.prism(deck, y - 0.7, y, WHITE, { bottom: SOFFIT_WOOD, top: PAL.granite });
    b.column(...at(-839.4, 67.6), 0.5, y, up, WHITE, 'always');
    b.column(...at(-847.6, 67.6), 0.5, y, up, WHITE, 'always');
    b.railing([at(-849, 69.3), at(-838.2, 69.3), at(-838.2, 58)], y, 1.15, PAL.steel, PAL.railGlass);
    b.planting(box4(-848.4, -839, 68.3, 69.1), { y, size: 1.2, density: 2 });
    // Tall vine columns dense on the lower three sky terraces, lighter at the top (ref 03, 01)
    for (let j = 0; j < 6; j++) vine(b, f.at(0.7 + j * 1.9, 0.4), y + 0.2, up - 0.2, i < 3);
    // small stub balconies that show from the south
    const p = at(-836.9, 68);
    b.box([p[0], y - 0.7, p[1]], [3.4, 0.7, 2.4], WHITE, { yaw: -0.4135, reach: 'far', collide: false });
  });
  for (const v of [60, 64]) vine(b, at(-837.4, v), 45, top, false);
}

/** Open white steel trellis over the central slab's roof (~8.5 m high) with tilted south solar array and north-side vines (ref 01, 03, 12). */
function trellis(b: Builder, y: number) {
  const ring = box4(-855, -836, 20.5, 70.5),
    h = 8.5,
    steel = WHITE;
  for (const p of resample(ring, 4.4, true))
    b.box([p[0], y, p[1]], [0.28, h, 0.28], steel, { yaw: 0.41, reach: 'always', collide: false });
  const closed = [...ring, ring[0]];
  for (let i = 0; i < 4; i++)
    for (const k of [0.48, 0.97])
      strut(
        b,
        [closed[i][0], y + h * k, closed[i][1]],
        [closed[i + 1][0], y + h * k, closed[i + 1][1]],
        0.34,
        steel,
        'always',
      );
  // Roof beams oversail by 1.4 m
  for (let v = 20.5; v <= 70.6; v += 4.17) {
    const p = at(-856.4, v),
      q = at(-834.6, v);
    strut(b, [p[0], y + h, p[1]], [q[0], y + h, q[1]], 0.28, steel, 'far');
  }
  for (const u of [-856.4, -850.5, -845.5, -840.5, -834.6]) {
    const p = at(u, 19),
      q = at(u, 72);
    strut(b, [p[0], y + h + 0.1, p[1]], [q[0], y + h + 0.1, q[1]], 0.34, steel, 'always');
  }
  // Rooftop tilted solar array mounted high inside the south-west trellis face (ref 12)
  for (let v = 24; v <= 56; v += 4.5) {
    const p = at(-846.5, v);
    b.box([p[0], y + h - 2.6, p[1]], [8.5, 0.16, 3.8], SOLAR, { yaw: -0.4135, reach: 'far', collide: false });
  }
  b.prism(box4(-850, -842, 26, 50), y, y + 4.0, surf('louvre', '#b7b9b6'), { collide: false });
  for (const v of [29, 33, 37, 41]) b.column(...at(-846, v), 0.7, y + 4.0, y + 6.6, PAL.steel, 'far');
  // Vines on the north/plaza trellis edge (ref 01, 03)
  for (let i = 0; i < 6; i++) vine(b, at(-854.5, 53 + i * 3.0), y + 0.4, y + h - 0.3, true);
  for (let j = 0; j < 5; j++) vine(b, at(-848.5 + j * 2.4, 70.2), y + 0.4, y + h - 0.3, false);
}

/** Half planes that cut the food court out of the podium: the OSM food court's three inner walls, inward normals. */
const CUTS: [P2, P2][] = [
  [
    [-324.03, -814.54],
    [0.5655, -0.8249],
  ],
  [
    [-309.95, -832.91],
    [0.7935, 0.6082],
  ],
  [
    [-302.494, -799.754],
    [-0.7828, -0.6224],
  ],
];
function cut(ring: Ring, [o, n]: [P2, P2]): P2[] {
  const d = (p: P2) => (p[0] - o[0]) * n[0] + (p[1] - o[1]) * n[1];
  return ring.flatMap((p, i) => {
    const q = ring[(i + 1) % ring.length],
      a = d(p),
      c = d(q),
      x: P2 = [p[0] + ((q[0] - p[0]) * a) / (a - c), p[1] + ((q[1] - p[1]) * a) / (a - c)];
    return a >= 0 ? (c < 0 ? [p, x] : [p]) : c >= 0 ? [x] : [];
  });
}

function podium(b: Builder, ring: P2[]) {
  const low = 5.5,
    food = clean(CUTS.reduce<P2[]>((r, c) => cut(r, c), ring));
  b.prism(ring, low, G, STONE, { top: PAL.granite });
  // walls of the ground storey, leaving out the stretch that is the food court's own front
  const onFood = (p: P2) => ringDist(food, p[0], p[1]) < 0.06 || inside(food, p[0], p[1]);
  const mid = (p: P2, q: P2): P2 => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const pts = ring.flatMap((p, i) => {
    const q = ring[(i + 1) % ring.length],
      hits = food.filter(
        (h) => dist2(h, p) > 0.1 && dist2(h, q) > 0.1 && Math.abs(dist2(p, h) + dist2(h, q) - dist2(p, q)) < 1e-3,
      );
    return [p, ...hits.sort((m, n) => dist2(m, p) - dist2(n, p))];
  });
  const front: [P2, P2][] = [];
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length],
      n = edgeNormal(p, q),
      plaza = n[0] * 0.55 - n[1] * 0.83 > 0.15 && p[0] > -340;
    if (onFood(mid(p, q))) front.push([p, q]);
    else if (plaza) shopfront(b, p, q);
    else b.prism(cell(frame(p, q), 0, dist2(p, q), -0.3, 0), G, 19.9, STONE);
  });
  fineFood(b, food, front);

  // --- Upper storeys: grey frame with one deep ribbon towards the plaza, coursed stone round the west and south.
  b.prism(ring, 19.7, POD, STONE, { bottom: PAL.whiteShade, top: PAL.hedge });
  b.sweep(
    ring,
    [
      [0, POD],
      [0.12, POD + 0.05],
      [0.12, POD + 0.5],
      [-0.4, POD + 0.55],
      [-0.4, POD],
    ],
    PAL.offWhite,
  );
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length],
      f = frame(p, q),
      plaza = f.n[0] * 0.55 - f.n[1] * 0.83 > 0.15 && p[0] > -340 && p[0] < -285;
    if (f.L < 1.2) return;
    if (plaza) {
      const grey = surf('concrete', '#8c8a84');
      b.prism(cell(f, 0, f.L, 0, 0.9), 19.6, 22.4, grey, { bottom: PAL.whiteShade, collide: false });
      b.prism(cell(f, 0, f.L, 0, 0.9), 26.8, POD - 0.2, grey, { bottom: PAL.whiteShade, collide: false });
      b.prism(cell(f, 0, f.L, 0, 0.08), 22.4, 26.8, PAL.blackGlass, { collide: false });
      const n = Math.max(1, Math.round(f.L / 7));
      for (let k = 0; k <= n; k++)
        b.prism(
          cell(f, Math.max(0, (k * f.L) / n - 0.4), Math.min(f.L, (k * f.L) / n + 0.4), 0, 0.85),
          22.4,
          26.8,
          grey,
          { collide: false, reach: 'far' },
        );
    } else if (f.L > 7)
      for (const [u, y, w, h] of [
        [0.2, 26.4, 1.7, 1.2],
        [0.62, 26.4, 1.7, 1.2],
        [0.8, 21, 1, 2.2],
      ])
        b.prism(cell(f, u * f.L, u * f.L + w, 0, 0.05), y, y + h, PAL.blackGlass, { collide: false, reach: 'mid' });
  });
  for (const [x, z, r, h] of [
    [-334, -832, 4.2, 2.2],
    [-340, -820, 2.2, 4],
  ])
    b.column(x, z, r, POD, POD + h, PAL.steel, 'far');
  // Gold round crest over red CREATE sign on the pale stone podium wall at the plaza door (ref 11, town-plaza 01)
  const crestEdge: [P2, P2] = [[-327.8, -842.5], [-337.3, -847.3]];
  const cf = frame(crestEdge[0], crestEdge[1]);
  const cp = cf.at(cf.L * 0.5, 0.14);
  b.box([cp[0], G + 3.2, cp[1]], [0.85, 0.85, 0.12], GOLD, {
    yaw: Math.atan2(cf.t[1], cf.t[0]),
    reach: 'mid',
    collide: false,
  });
  sign(b, crestEdge, 'CREATE', {
    y: G + 2.15,
    height: 0.48,
    surface: RED,
    at: 0.5,
    out: 0.12,
    reach: 'mid',
    depth: 0.08,
    spacing: 1.15,
  });
}
function shopfront(b: Builder, p: P2, q: P2) {
  const f = frame(p, q);
  b.glazing([p, q], {
    y0: G,
    y1: 19.8,
    bay: 2,
    glass: PAL.shopGlass,
    mullion: { width: 0.08, depth: 0.12, surface: PAL.iron },
    transoms: [G + 3],
  });
  for (let u = 3; u < f.L - 1; u += 7) b.column(...f.at(u, 0.75), 0.42, G, 19.7, PAL.offWhite, 'mid');
}

const FOOD: [number, StallLook][] = [
  [2.6, { width: 3.4, name: 'MALA HOT POT', bg: '#8e1414', fg: '#ffe6a3' }],
  [6.5, { width: 3.4, name: 'INDIAN', bg: '#e07a1f', fg: '#ffffff' }],
  [10.4, { width: 3.4, name: 'MIXED VEG RICE', bg: '#2f7d3a', fg: '#f7fbe9' }],
  [14.3, { width: 3.4, name: 'THAI', bg: '#20408a', fg: '#ffffff' }],
  [18.2, { width: 3.4, name: 'TAIWANESE', bg: '#7a2a5a', fg: '#ffffff' }],
];
function fineFood(b: Builder, food: P2[], front: [P2, P2][]) {
  const ceil = G + 4.6;
  // inner walls, with a door to the lift lobby in the south-west one
  const lobby: P2 = [-312.6, -829.4];
  food.forEach((p, i) => {
    const q = food[(i + 1) % food.length],
      c: P2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    if (front.some(([a, d]) => dist2(c, [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2]) < 0.3) || dist2(p, q) < 0.2) return;
    const f = frame(p, q),
      u = (lobby[0] - p[0]) * f.t[0] + (lobby[1] - p[1]) * f.t[1],
      off = Math.abs((lobby[0] - p[0]) * f.n[0] + (lobby[1] - p[1]) * f.n[1]);
    if (off < 1.5 && u > 2 && u < f.L - 2) {
      b.prism(cell(f, 0, u - 1.1, -0.15, 0.05), G, 19.7, PAL.wallIn, { reach: 'mid' });
      b.prism(cell(f, u + 1.1, f.L, -0.15, 0.05), G, 19.7, PAL.wallIn, { reach: 'mid' });
      b.prism(cell(f, u - 1.1, u + 1.1, -0.15, 0.05), G + 2.5, 19.7, PAL.wallIn, { reach: 'mid', bottom: PAL.wallIn });
      // the lobby behind is shut: a lift front closes it
      b.prism(cell(f, u - 1.6, u + 1.6, 1.8, 2), G, 19.7, surf('metal', '#a9adad'), { reach: 'near' });
    } else b.prism(cell(f, 0, f.L, -0.15, 0.05), G, 19.7, PAL.wallIn, { reach: 'mid' });
  });
  // glass front with two open doors to the plaza
  const doors: P2[] = [
    [-293.2, -821.1],
    [-303.6, -829],
  ];
  for (const [p, q] of front) {
    const f = frame(p, q),
      us = doors
        .map((d) => [
          (d[0] - p[0]) * f.t[0] + (d[1] - p[1]) * f.t[1],
          Math.abs((d[0] - p[0]) * f.n[0] + (d[1] - p[1]) * f.n[1]),
        ])
        .filter(([u, o]) => o < 0.8 && u > 0 && u < f.L)
        .map(([u]) => Math.max(1.3, Math.min(f.L - 1.3, u)));
    let from = 0;
    const pane = (a: number, c: number) => {
      if (c - a > 0.1)
        b.glazing([f.at(a, 0), f.at(c, 0)], {
          y0: G,
          y1: 19.7,
          bay: 1.9,
          glass: PAL.clearGlass,
          mullion: { width: 0.08, depth: 0.12, surface: PAL.iron },
          transoms: [G + 2.7],
          reach: 'far',
        });
    };
    for (const u of f.L > 3 ? us : []) {
      pane(from, u - 1.1);
      b.prism(cell(f, u - 1.1, u + 1.1, -0.12, 0.12), G + 2.6, 19.7, PAL.iron, { bottom: PAL.iron, reach: 'mid' });
      from = u + 1.1;
    }
    pane(from, f.L);
  }
  b.prism(food, ceil, ceil + 0.1, PAL.ceiling, { bottom: PAL.ceiling, sides: false, collide: false, reach: 'mid' });
  // the stall row stands on the long inner wall
  const long = food
      .map((p, i): [P2, P2] => [p, food[(i + 1) % food.length]])
      .reduce(
        (m, e) => {
          const n = edgeNormal(...e);
          return n[0] * -0.5655 + n[1] * 0.8249 > 0.95 && dist2(...e) > dist2(...m) ? e : m;
        },
        [food[0], food[0]] as [P2, P2],
      ),
    w = frame(long[1], long[0]),
    seat = surf('interior', '#3a3f47'),
    top = surf('interior', '#caa77a');
  for (const [u, look] of FOOD) if (u + 1.8 < w.L) stall(b, w, u, 0.2, G, look);
  const yaw = Math.atan2(w.t[1], w.t[0]),
    room = offset(food, -1.3);
  for (const [u, look] of [
    [w.L - 5, { width: 3.2, name: 'FRUIT JUICE', bg: '#f28a1a', fg: '#ffffff' }],
    [w.L - 8.6, { width: 3.2, name: 'BUBBLE TEA', bg: '#c9a27a', fg: '#3a1f0b' }],
  ] as [number, StallLook][]) {
    const back = cell(w, u - 1.6, u + 1.6, 10, 10.15);
    if (back.every((p) => inside(food, p[0], p[1]))) {
      b.prism(back, G, G + 3.3, PAL.wallIn, { reach: 'near' });
      stall(b, w, u, 10.2, G, look);
    }
  }
  for (let o = 6; o < 26; o += 3.1)
    for (let u = 2; u < w.L + 6; u += 3.1) {
      const p = w.at(u, o);
      if (u > w.L - 11 && u < w.L - 2 && o > 7.5 && o < 15.5) continue;
      if (doors.some((d) => dist2(d, p) < 2.6) || dist2(lobby, p) < 2.6) continue;
      if (
        [
          [1.2, 1.2],
          [-1.2, 1.2],
          [1.2, -1.2],
          [-1.2, -1.2],
        ].every(([x, z]) => inside(room, p[0] + x, p[1] + z))
      )
        tableSet(b, p, yaw, G, 4, seat, top);
    }
  for (let o = 5; o < 24; o += 4)
    for (let u = 2; u < w.L + 4; u += 4.5) {
      const p = w.at(u, o);
      if (inside(room, p[0], p[1]))
        b.box([p[0], ceil - 0.05, p[1]], [1.6, 0.06, 0.3], surf('sign', '#fdf4dc'), { yaw, reach: 'near' });
    }
  // name over the plaza door
  const door = front.find(([p, q]) => dist2(p, q) > 3 && ringDist([p, q, p], ...doors[0]) < 0.8);
  if (door) sign(b, door, 'FINE FOOD', { y: G + 3.4, height: 0.5, surface: PAL.signWhite, out: 0.2, reach: 'mid' });
}
