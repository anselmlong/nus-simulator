import { clean, defineBuilding, surf, type Builder, type P2, type P3, type Ring, type Site } from '../../bake/builder.ts';
import { Axes, Wall } from '../utown-res/kit.ts';
import { PAL as HALLS, groundRange, orientedFace, strut } from './kit.ts';

/**
 * Ridge View Residential College: the Annex (Block G) on the lawn and the coral-and-white Tower (Block F) beside it.
 * Blocks A to E up the slope are in rvrc-blocks.ts.
 */
const C = {
  brick: surf('brick', '#9d6050'),
  band: surf('metal', '#dfe1e2'),
  steel: surf('metal', '#4a4f55'),
  roof: surf('paint', '#2b2d32'),
  soffit: surf('paint', '#25272a'),
  strut: surf('paint', '#2a2c30'),
  mesh: surf('metal', '#8d908e'),
  green: surf('glass', '#2f6660'),
  dark: surf('glass', '#28343a'),
  sky: surf('glass', '#5d7480'),
  void: surf('render', '#2a2826'),
  deck: surf('paver', '#8f8a83'),
  solar: surf('glass', '#2b3040'),
  sheet: surf('metal', '#a3a7a8'),
  cream: surf('render', '#d2cfba'),
  timber: surf('timber', '#7c5b43'),
  louvre: surf('louvre', '#2d2a29'),
  plant: surf('metal', '#d5d6d2'),
  white: surf('render', '#e6e4de'),
  coral: surf('render', '#cc948c'),
  coping: surf('render', '#bc867d'),
  upper: surf('render', '#efeae2'),
  shutter: surf('louvre', '#d8cdb8'),
  frame: surf('paint', '#b29c7e'),
  hood: surf('metal', '#eceae4'),
  tile: surf('rooftile', '#b9573f'),
  stone: surf('concrete', '#8f8f85'),
  blue: surf('sign', '#24458f'),
  orange: surf('sign', '#e0852f'),
  red: surf('sign', '#dc7a62'),
  panel: surf('sign', '#eceeef'),
  ink: surf('sign', '#4b5157'),
};
const CLOTHS = ['#d6cf3a', '#5b55b5', '#1f8f63', '#53b59b', '#2f9fc4', '#c65a78'].map((c) => surf('sign', c));

// ------------------------------------------------------------------ Annex

/** u runs east along the garden front, v north towards the lawn. The surveyed outline sits some 5 m north-west of the building. */
const R = new Axes([31.5, -106.6], [70.9, -95.5]);
const G = 15,
  L2 = 18.6,
  L3 = 22.2,
  L4 = 25.8,
  ROOF = 29.5,
  BAY = 4.25,
  BAYS = 10;

const at3 = (a: Axes, u: number, v: number, y: number): P3 => {
  const p = a.at(u, v);
  return [p[0], y, p[1]];
};
const wallOf = (b: Builder, a: Axes, p: P2, q: P2) => new Wall(b, a.at(...p), a.at(...q));

/** A mesh balustrade: posts, a rail and see-through bars. */
function mesh(b: Builder, a: Axes, path: P2[], y: number, h = 1.15) {
  const ring = path.map((p) => a.at(...p));
  b.railing(ring, y, h, C.mesh);
  for (let i = 0; i + 1 < path.length; i++) {
    for (const f of [new Wall(b, ring[i], ring[i + 1]), new Wall(b, ring[i + 1], ring[i])])
      for (let x = 0.15; x < f.L; x += 0.3) f.quad(x - 0.02, x + 0.02, y + 0.08, y + h, 0, C.mesh, 'near');
  }
}

function annexWing(b: Builder) {
  const core: P2[] = [
    [0, -28],
    [50, -28],
    [51.5, -25.5],
    [55, -3],
    [55, -2.4],
    [0, -2.4],
  ];
  b.prism(R.ring(core), G - 2.5, L4, C.brick, { top: C.deck });
  b.floor(R.rect(-1, 55, -2.4, 8), G);
  const f = wallOf(b, R, [44, -2.4], [0, -2.4]),
    x = (i: number) => 44 - i * BAY; // piers counted from the west
  // Behind the galleries: brick bays at the east end, then glass
  for (let i = 0; i < BAYS; i++) {
    const x1 = x(i) - 0.1,
      x0 = x(i + 1) + 0.1;
    for (const [y, k] of [[G, 0], [L2, 1], [L3, 2]] as const) {
      const solid = k === 2 ? i > 7 || i < 2 : k === 1 ? i === 9 : i > 7;
      if (!solid) f.window(x0, x1, y + 0.05, y + 2.75, 0.03, k === 2 ? C.sky : C.dark, C.steel, 3, 0.3, 'mid');
      f.quad(x0, x1, y + 2.75, y + 3.3, 0.02, C.void, 'mid');
    }
  }
  const front = wallOf(b, R, [43, 0], [-1.2, 0]);
  for (const y of [L2, L3]) {
    b.prism(R.rect(-1.2, 43, -2.4, 0), y - 0.2, y, C.band, { top: C.deck });
    // Two broad white channels hang below each gallery
    for (const k of [0, 1]) front.box(0, front.L, y - 0.55 * (k + 1), y - 0.55 * k - 0.03, 0, 0.1, C.band, k ? 'far' : 'always');
    mesh(b, R, [[-1.2, -0.05], [43, -0.05]], y);
  }
  for (let i = 0; i <= BAYS; i++) b.prism(R.rect(i * BAY - 0.3, i * BAY + 0.3, -0.3, 0.3), G - 1, L4 - 0.4, C.brick, { top: false });
  // The top storey stands back behind a long dark eave, under raking struts
  b.prism(R.rect(-1.6, 44, -2.4, 1.5), L4 - 0.42, L4 - 0.05, C.roof, { bottom: C.soffit, reach: 'always' });
  const g = wallOf(b, R, [50, -3.4], [1.4, -3.4]);
  b.prism(R.rect(1.4, 50, -13, -3.4), L4, ROOF - 0.3, C.void, { top: false });
  g.quad(0, g.L, L4 + 0.05, L4 + 1.15, 0.03, C.green, 'far');
  g.quad(0, g.L, L4 + 1.15, ROOF - 0.35, 0.03, C.sky, 'far');
  for (let q = 0; q <= g.L; q += BAY / 2) g.box(q - 0.05, q + 0.05, L4, ROOF - 0.3, 0, 0.1, C.steel, 'mid');
  g.box(0, g.L, L4 + 1.1, L4 + 1.2, 0, 0.1, C.steel, 'mid');
  for (let i = 0; i <= BAYS; i++) {
    const u = i * BAY;
    b.prism(R.rect(u - 0.28, u + 0.28, -0.55, 0), L4, L4 + 0.95, C.brick, { reach: 'far' });
    strut(b, at3(R, u, -0.3, L4 + 0.9), at3(R, u, 1.5, ROOF - 0.05), 0.1, 0.16, C.strut, 'far');
    if (i === BAYS) continue;
    const s = wallOf(b, R, [u + BAY - 0.3, -0.25], [u + 0.3, -0.25]);
    if (i > 7) s.quad(0, s.L, L4 + 0.05, L4 + 0.95, 0, C.green, 'mid');
    else s.box(0, s.L, L4 + 0.55, L4 + 0.85, -0.3, 0, C.void, 'mid');
    s.box(0, s.L, L4 + 0.95, L4 + 1.02, -0.05, 0.02, C.mesh, 'mid');
  }
  // Closed grey end by the Tower
  b.prism(R.rect(-1.8, 1.4, -13, 0.6), L4 - 0.05, ROOF, C.sheet, { top: false });
  wallOf(b, R, [-1.8, 0.6], [-1.8, -13]).window(3, 3.7, L4 + 0.8, L4 + 2.6, 0.03, C.dark, C.steel, 1);
  // Roof, with solar panels in rows
  b.prism(R.ring([[-2, -27], [51, -27], [54.5, -8], [52, 1.9], [-2, 1.9]]), ROOF, ROOF + 0.4, C.roof, { top: C.sheet, bottom: C.soffit, reach: 'always' });
  for (let i = 0; i < 6; i++)
    for (const [u0, u1] of [[0, 23], [27, 49.5]] as const) b.prism(R.rect(u0 + 0.4, u1, -23.5 + i * 4, -20.6 + i * 4), ROOF + 0.45, ROOF + 0.55, C.solar, { reach: 'mid', collide: false });
}

/** The lane side: one low cream storey, louvres, and the open top deck behind it. */
function annexLane(b: Builder, site: Site) {
  const f = wallOf(b, R, [0, -28], [50, -28]);
  f.quad(0, 45.5, L3 - 2.2, L4 - 0.3, 0.03, C.cream, 'always');
  for (const [u, w] of [[37, 3.1], [42, 3.1], [11, 2.4], [14.6, 3.2], [19.7, 1.9]]) {
    f.box(u - 0.06, u + w + 0.06, L3 + 0.79, L3 + 2.51, 0.03, 0.07, C.timber, 'mid');
    f.box(u, u + w, L3 + 0.85, L3 + 2.45, 0.09, 0.14, C.louvre, 'far');
    for (let k = 1; k < 12; k++) f.quad(u, u + w, L3 + 0.85 + k * 0.133, L3 + 0.87 + k * 0.133, 0.15, C.steel, 'near');
  }
  for (let i = 0; i < 4; i++) f.window(0.9 + i * 2.4, 2.1 + i * 2.4, L3 + 1, L3 + 2.1, 0.05, C.dark, C.steel, 2);
  f.box(0, 25.4, L3 - 2.6, L3 - 0.5, 0.03, 1.1, C.white, 'far', true);
  // White store against the west end
  b.prism(R.rect(-5, 0.4, -31.6, -29), L3 - 2.8, L3 + 0.9, C.white, { reach: 'far' });
  b.prism(R.rect(-5.2, 0.6, -31.8, -28.8), L3 + 0.9, L3 + 1.02, C.sheet, { reach: 'far' });
  for (const u of [10, 14, 18.7, 22.4, 25.4, 36, 41, 45.4]) f.box(u - 0.14, u + 0.14, L3 - 2.2, L4 - 0.3, 0.03, 0.18, C.cream, 'mid');
  // Way in: a deep dark porch with green-dark doors, pipes and a low planter
  f.quad(26, 35, L3, L4 - 0.45, 0.05, C.void, 'far');
  f.window(31.2, 34.6, L3, L3 + 2.7, 0.08, C.dark, C.steel, 4, 0.75);
  f.quad(26.4, 28.6, L3, L3 + 2.4, 0.08, C.cream, 'mid');
  f.quad(29, 30, L3, L3 + 2.2, 0.08, C.steel, 'mid');
  b.prism(R.rect(26.6, 29, -31.6, -30.7), L3 - 0.4, L3 + 0.95, C.deck, { reach: 'mid' });
  b.planting(R.rect(26.7, 28.9, -31.5, -30.8), { size: 0.4, density: 5, y: L3 + 0.95 });
  // Long low eave
  b.prism(R.rect(-1, 50.6, -29.6, -25), L4 - 0.35, L4 + 0.08, C.roof, { bottom: C.soffit, reach: 'always' });
  // Ramp behind a picket rail, falling east from the porch
  for (const v of [-28.9, -30.6]) {
    const s = wallOf(b, R, [35, v], [49.5, v]);
    for (let x = 0; x < s.L; x += 0.28) s.box(x, x + 0.04, L3 - (x / s.L) * 0.9 + 0.05, L3 - (x / s.L) * 0.9 + 1.05, -0.02, 0.02, C.timber, 'near');
    strut(b, at3(R, 35, v, L3 + 1.05), at3(R, 49.5, v, L3 + 0.15), 0.06, 0.06, C.timber, 'mid');
  }
  // Top deck seen over the low roof: brick stubs, struts and plant
  for (let i = 0; i <= BAYS + 1; i++) {
    const u = 1 + i * BAY;
    b.prism(R.rect(u - 0.28, u + 0.28, -25.8, -25.2), L4, L4 + 1, C.brick, { reach: 'far' });
    strut(b, at3(R, u, -25.4, L4 + 1), at3(R, u, -26.6, ROOF), 0.11, 0.18, C.strut, 'far');
    strut(b, at3(R, u, -25.4, L4 + 1), at3(R, u, -22.8, ROOF), 0.1, 0.16, C.strut, 'mid');
  }
  for (const [u, v] of [[46.4, -26.6], [47.8, -26.6], [49.2, -26.6], [45, -26.4], [42, -24.9]]) {
    b.prism(R.rect(u - 0.55, u + 0.55, v - 0.45, v + 0.45), L4 + 0.1, L4 + 1.75, C.plant, { reach: 'mid', collide: false });
    const s = wallOf(b, R, [u - 0.55, v - 0.45], [u + 0.55, v - 0.45]);
    for (const y of [0.55, 1.3]) s.quad(0.25, 0.85, L4 + 0.1 + y - 0.3, L4 + 0.1 + y + 0.3, 0.02, C.louvre, 'near');
  }
  // White slatted fence down to the service yard at the south-east corner
  const lo = site.ground(...R.at(57, -20)),
    s = wallOf(b, R, [51.5, -27.6], [57.5, -14]);
  for (let i = 0; i < 6; i++) s.box((i * s.L) / 6, ((i + 1) * s.L) / 6 - 0.08, lo - 0.5, L3 + 1.2 - i * 0.55, 0, 0.08, C.white, 'far', true);
}

/** The flat-topped service end above the loading bay. */
function annexService(b: Builder, site: Site) {
  const ring: P2[] = [[-22, -27.3], [0.2, -27.3], [0.2, -1.6], [-12, -1.6], [-12, -12.8], [-22, -12.8]],
    f = wallOf(b, R, [-22, -27.3], [0, -27.3]),
    y = site.ground(...R.at(-14, -30)) - 0.05;
  b.prism(R.ring(ring), G - 2, L4, C.white, { top: C.sheet });
  b.prism(R.ring(ring), L4, L4 + 2.1, C.sheet, { holes: [R.ring([[-21.7, -27], [-0.1, -27], [-0.1, -1.9], [-11.7, -1.9], [-11.7, -13.1], [-21.7, -13.1]])], reach: 'always' });
  for (let k = 0; k < 7; k++) f.box(0, 22, L4 + 0.15 + k * 0.28, L4 + 0.2 + k * 0.28, 0, 0.06, C.plant, 'near');
  f.box(-0.1, 22, L4 - 0.25, L4, 0, 0.25, C.plant, 'far');
  f.quad(0.8, 12.5, y, y + 4.4, 0.03, C.void, 'far');
  f.box(0.3, 0.8, y - 0.5, L4 - 0.2, 0, 0.15, C.white, 'far');
  f.box(12.5, 14.6, y - 0.5, y + 4.6, 0, 0.12, C.steel, 'mid');
  f.quad(12.8, 14.3, y + 3, y + 4.2, 0.14, C.louvre, 'near');
  f.text('LOADING AND UNLOADING ONLY', 1.6, y + 1.15, 0.28, 0.05, C.ink);
  for (const [u, v] of [[-7, -20], [-5.4, -20], [-9, -9]]) {
    const p = R.at(u, v);
    b.column(p[0], p[1], 0.55, L4, L4 + 3.1, C.plant, 'mid');
  }
  // Caged ladder at the corner
  const c = R.at(-22.6, -26.6);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2,
      p: P2 = [c[0] + Math.cos(a) * 0.4, c[1] + Math.sin(a) * 0.4];
    b.prism([[p[0] - 0.03, p[1] - 0.03], [p[0] + 0.03, p[1] - 0.03], [p[0] + 0.03, p[1] + 0.03], [p[0] - 0.03, p[1] + 0.03]], i ? y + 2.3 : y, L4 + 3.2, C.steel, { reach: 'near', collide: false });
  }
}

/** Two storeys of brick and green glass stepping towards the lawn, an open deck on top and a thin roof far out over it. */
function pavilion(b: Builder) {
  const W0 = 46,
    E0 = 55;
  b.prism(R.rect(W0, E0, -3, 18.6), G - 2, L2, C.brick, { top: C.deck });
  b.prism(R.rect(W0 - 0.15, W0 + 4, 17, 19.4), G - 2, L2 + 0.02, C.brick, { top: C.deck });
  b.prism(R.rect(W0, E0, -3, 14), L2, L3, C.brick, { top: C.deck });
  const n1 = wallOf(b, R, [E0, 18.6], [W0 + 4, 18.6]),
    n2 = wallOf(b, R, [E0, 14], [W0, 14]),
    e = wallOf(b, R, [E0, -3], [E0, 18.6]);
  n1.window(0.7, n1.L, G + 0.1, L2 - 0.45, 0.04, C.green, C.steel, 4, 0.6);
  n2.window(0.7, 5, L2 + 0.05, L3 - 0.4, 0.04, C.green, C.steel, 4, 0.65);
  // East side: brick piers between tall green windows on both floors
  for (const [a, z] of [[0.6, 4.6], [5.6, 9.6], [10.6, 14.6], [15.6, 20.6]]) {
    e.window(a, z, G + 0.1, L2 - 0.5, 0.04, C.green, C.steel, 4, 0.62);
    if (z < 16) e.window(a, z, L2 + 0.1, L3 - 0.4, 0.04, C.green, C.steel, 4, 0.4);
  }
  e.box(0, 17, L2 - 0.4, L2 - 0.1, 0, 0.12, C.steel, 'mid');
  // Slim steel shelter along that side
  b.prism(R.rect(E0 + 0.2, E0 + 2.6, -1, 12.5), G + 3.0, G + 3.14, C.steel, { reach: 'far', collide: false });
  for (const v of [0, 4, 8, 12]) b.prism(R.rect(E0 + 2.1, E0 + 2.3, v - 0.1, v + 0.1), G - 1, G + 3, C.steel, { reach: 'mid', top: false });
  mesh(b, R, [[E0 - 0.1, 14.1], [E0 - 0.1, 18.5], [W0 + 4, 18.5], [W0 + 4, 19.3], [W0, 19.3], [W0, 14.1]], L2);
  mesh(b, R, [[E0 - 0.1, 3], [E0 - 0.1, 13.9], [W0 + 0.1, 13.9], [W0 + 0.1, 8.6]], L3);
  // Rooms at the back of the deck
  b.prism(R.rect(W0 + 1.2, E0 - 0.4, -3, 3), L3, L4 - 0.3, C.brick, { top: false });
  wallOf(b, R, [E0 - 0.4, 3], [W0 + 1.2, 3]).window(1.2, 6.6, L3, L3 + 2.6, 0.04, C.dark, C.steel, 4);
  // Roof
  const y = L4 - 0.15,
    hole = R.rect(47.6, 53.6, 11.5, 20.2);
  b.prism(R.rect(43.6, 57.2, -3.8, 23.2), y, y + 0.24, C.roof, { holes: [hole], bottom: C.soffit, reach: 'always' });
  for (let i = 0; i < 17; i++) b.prism(R.rect(47.6, 53.6, 11.7 + i * 0.51, 11.9 + i * 0.51), y + 0.05, y + 0.22, C.mesh, { reach: 'mid', collide: false, occlude: false });
  for (const v of [14.4, 17.3]) b.prism(R.rect(47.6, 53.6, v - 0.12, v + 0.12), y - 0.1, y + 0.25, C.roof, { reach: 'mid', collide: false });
  for (const [u, v, foot] of [[46.3, 19, L2], [54.6, 18.3, L2], [46.4, 11, L3], [54.6, 11, L3], [46.4, 13.6, L3], [54.6, 13.6, L3]]) {
    // Slender posts in pairs
    for (const k of [-0.16, 0.16]) {
      const p = R.at(u, v + k);
      b.column(p[0], p[1], 0.06, foot, y, C.strut, 'far');
    }
  }
  // Steel stair up from the deck to the top floor of the wing
  b.prism(R.rect(43.4, 46, 6.6, 9), L3 - 0.2, L3, C.steel, { top: C.deck });
  b.stairs(R.at(44.6, 6.6), R.at(44.6, 1), 1.5, L3, L4, C.steel);
  mesh(b, R, [[46, 9], [43.4, 9], [43.4, 6.6]], L3);
  // Open rails: a dark string under the treads, a handrail and thin bars
  for (const u of [43.75, 45.45]) {
    const at = (k: number, up: number) => at3(R, u, 6.6 - 5.6 * k, L3 + (L4 - L3) * k + up);
    strut(b, at(0, -0.12), at(1, -0.12), 0.06, 0.28, C.strut, 'far');
    strut(b, at(0, 1.08), at(1, 1.08), 0.05, 0.05, C.mesh, 'mid');
    for (let k = 0; k <= 24; k++) strut(b, at(k / 24, 0), at(k / 24, 1.08), 0.025, 0.025, C.mesh, 'near');
  }
}

function signs(b: Builder, site: Site) {
  // Low stone sign on the lawn, blue NUS panel at its left end
  const a: P2 = [97.3, -113],
    z: P2 = [94.7, -116.8],
    y = site.ground(96, -115),
    m = new Wall(b, a, z),
    box = (x0: number, x1: number, y0: number, y1: number, s: typeof C.stone) => m.box(x0, x1, y0, y1, -0.3, 0, s, 'far', true);
  box(1.1, m.L, y - 0.4, y + 0.95, C.stone);
  m.box(0, 2.2, y + 0.35, y + 1.1, -0.4, 0.02, C.blue, 'far');
  m.box(0, 1.1, y - 0.4, y + 0.35, -0.4, 0.02, C.orange, 'far');
  m.text('NUS', 0.45, y + 0.68, 0.22, 0.04, C.panel, 'mid');
  m.text('Ridge View Residential College', 1.35, y + 0.45, 0.17, 0.02, C.panel, 'mid');
  // Direction board by the path
  const l: P2 = [101.9, -122.9],
    r: P2 = [101.1, -125.1],
    f = new Wall(b, l, r),
    g = site.ground(101.5, -124),
    rows: [string, typeof C.stone, typeof C.stone][] = [
      ['University Hall', C.orange, C.panel],
      ['Tan Chin Tuan Wing', C.panel, C.ink],
      ['Car Park 6B', C.panel, C.ink],
      ['Ridge View Residential College', C.red, C.panel],
      ['BLOCK G', C.panel, C.ink],
      ['', C.panel, C.ink],
    ];
  for (const x of [0.25, 2.05]) f.box(x, x + 0.1, g - 0.3, g + 2.3, -0.12, -0.02, C.mesh, 'mid', true);
  f.box(-0.2, 2.05, g + 1.3, g + 2.15, -0.2, -0.14, C.blue, 'mid');
  rows.forEach(([t, s, ink], i) => {
    const y1 = g + 1.9 - i * 0.24;
    f.box(0, f.L, y1 - 0.22, y1, 0, 0.05, s, 'mid');
    if (t) f.text(t, 0.1, y1 - 0.165, 0.105, 0.06, ink);
    if (t === 'BLOCK G' || ink === C.ink) f.text(t ? '<' : '', f.L - 0.22, y1 - 0.165, 0.1, 0.06, ink);
  });
}

// ------------------------------------------------------------------ Tower

/** The hall's own axes: u east-south-east, v up towards the road. */
const T = new Axes([0, 0], [0.9354, 0.3536]);
const FL = 3;
/** Where the road end of the east wing steps back. */
const FRONT = 7.7;
/** Width of the balcony slot between the two halves of that end. */
const SLOT = 2.4;
type Rect = readonly [number, number, number, number];
const WINGS: Rect[] = [
  [-36.2, -26.2, 138, 162],
  [-20.4, -7, 139.5, 168.6],
  [-3.2, 13.2, 139.4, 165.3],
];
const LINKS: Rect[] = [
  [-26.2, -20.4, 149.3, 158.2],
  [-7, -3.2, 148, 160.5],
];

/** Hipped roof with wide eaves and a white soffit. */
function hip(b: Builder, [u0, u1, v0, v1]: Rect, y: number, along: 'u' | 'v', over = 0.9) {
  const s = 0.42,
    [l0, l1, w0, w1] = along === 'v' ? [v0 - over, v1 + over, u0 - over, u1 + over] : [u0 - over, u1 + over, v0 - over, v1 + over],
    h = (w1 - w0) / 2,
    m = (w0 + w1) / 2,
    P = (l: number, w: number, z: number) => (along === 'v' ? at3(T, w, l, z) : at3(T, l, w, z)),
    N = (l: number, w: number): P3 => {
      const p = along === 'v' ? T.at(w, l) : T.at(l, w),
        k = 1 / Math.hypot(1, s);
      return [p[0] * s * k, k, p[1] * s * k];
    },
    top = y + h * s;
  orientedFace(b, [P(l0, w0, y), P(l1, w0, y), P(l1 - h, m, top), P(l0 + h, m, top)], N(0, -1), C.tile);
  orientedFace(b, [P(l0, w1, y), P(l1, w1, y), P(l1 - h, m, top), P(l0 + h, m, top)], N(0, 1), C.tile);
  orientedFace(b, [P(l0, w0, y), P(l0, w1, y), P(l0 + h, m, top)], N(-1, 0), C.tile);
  orientedFace(b, [P(l1, w0, y), P(l1, w1, y), P(l1 - h, m, top)], N(1, 0), C.tile);
  b.prism(T.rect(...(along === 'v' ? ([w0, w1, l0, l1] as const) : ([l0, l1, w0, w1] as const))), y - 0.2, y, C.coping, { top: false, bottom: C.upper, collide: false, occlude: false });
}

/** How far the wall stands out round each window, so that the glass lies deep in it (1857576745). */
const REVEAL = 0.42;
const WIN = { w: 1.5, h: 1.65, sill: 0.95 };

/** One room window at the back of its reveal: a slatted leaf, two dark lights in brown frames, and a white awning propped out from the head. */
function roomWindow(b: Builder, f: Wall, x: number, y: number, wall: typeof C.coral) {
  const { w, h } = WIN;
  f.quad(x, x + w, y, y + h, 0.02, C.dark, 'far');
  f.quad(x + 0.04, x + 0.48, y + 0.05, y + 1.25, 0.06, C.shutter, 'mid');
  for (const k of [0, 0.5, 0.99, 1.43]) f.quad(x + k, x + k + 0.07, y, y + h, 0.1, C.frame, 'mid');
  for (const k of [0, 1.27, h - 0.07]) f.quad(x, x + w, y + k, y + k + 0.07, 0.1, C.frame, 'near');
  f.box(x - 0.1, x + w + 0.1, y - 0.1, y, REVEAL, REVEAL + 0.08, wall, 'mid');
  const a: P3[] = [f.at(x + 0.02, y + h - 0.08, REVEAL - 0.08), f.at(x + w - 0.02, y + h - 0.08, REVEAL - 0.08), f.at(x + w - 0.02, y + h - 0.52, REVEAL + 0.56), f.at(x + 0.02, y + h - 0.52, REVEAL + 0.56)],
    o = f.at(0, 0, 1),
    i = f.at(0, 0, 0),
    n: P2 = [o[0] - i[0], o[2] - i[2]];
  orientedFace(b, a, [n[0] * 0.53, 0.85, n[1] * 0.53], C.hood, 'far');
  orientedFace(b, a.map((p): P3 => [p[0], p[1] - 0.04, p[2]]), [-n[0] * 0.53, -0.85, -n[1] * 0.53], C.hood, 'mid');
}

const rows = (y: number, fn: (y: number, k: number) => void) => {
  for (let k = 0; k < 8; k++) fn(y + k * FL, k);
};

/** Rooms on a face. The wall is built up round the windows; `turn` says which ends (left, right) meet another face of rooms. */
function rooms(b: Builder, f: Wall, y0: number, cols = Math.round((f.L - 0.8) / 2.75), turn: readonly [boolean, boolean] = [false, false]) {
  const p = (f.L - 0.8) / cols,
    [x0, x1] = [turn[0] ? -REVEAL : 0, f.L + (turn[1] ? REVEAL : 0)],
    mid = y0 + 3 * FL,
    at = (i: number) => 0.4 + (i + 0.5) * p - WIN.w / 2,
    skin = (a: number, z: number, y: number, h: number, low = false) => f.box(a, z, y, h, 0, REVEAL, h <= mid + 0.01 ? C.coral : C.upper, 'always', low);
  rows(y0, (y, k) => {
    const sill = y + WIN.sill;
    if (k === 3) skin(x0, x1, y - 0.4, mid);
    skin(x0, x1, k === 3 ? mid : k ? y - 0.4 : y0 - 2, sill, !k);
    for (let i = 0; i <= cols; i++) skin(i ? at(i - 1) + WIN.w : x0, i < cols ? at(i) : x1, sill, sill + WIN.h);
    for (let i = 0; i < cols; i++) roomWindow(b, f, at(i), sill, k < 3 ? C.coping : C.upper);
  });
  skin(x0, x1, y0 + 8 * FL - 0.4, y0 + 8 * FL);
  f.box(x0, x1, mid - 0.22, mid + 0.06, REVEAL, REVEAL + 0.14, C.coping, 'far');
}

/** Blank end wall, split up the middle by a stack of small curved balconies when `slot`. */
function endWall(b: Builder, f: Wall, y0: number, slot: boolean) {
  if (!slot) return;
  const m = f.L / 2;
  f.box(m - 1.2, m + 1.2, y0 + 3 * FL, y0 + 8 * FL, -0.02, 0.05, C.upper, 'far');
  rows(y0, (y, k) => {
    if (!k) return;
    f.quad(m - 0.95, m + 0.95, y + 1.05, y + 2.85, 0.1, C.void, 'far');
    bow(b, f, m - 1.15, m + 1.15, y - 0.15, y + 1.05, 0.95);
  });
}

/** A bowed white balcony front. */
function bow(b: Builder, f: Wall, x0: number, x1: number, y0: number, y1: number, out: number) {
  const n = 4,
    p = Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, out * (0.45 + 0.55 * Math.sin((Math.PI * i) / n))] as const),
    ring = clean([f.at(x0, 0, 0), ...p.map(([x, o]) => f.at(x, 0, o)), f.at(x1, 0, 0)].map((q): P2 => [q[0], q[2]]));
  b.prism(ring as Ring, y0, y1, C.upper, { reach: 'mid', collide: false });
}

/** Open corridor between two wings: white fronts on every floor, about a full-height white pier where there is room. */
function gallery(b: Builder, f: Wall, y0: number) {
  const L = f.L,
    m = L / 2,
    w = L > 5 ? 1.2 : 0;
  if (w) f.box(m - w, m + w, y0 - 2, y0 + 8 * FL, -0.2, 1.1, C.upper, 'always', true);
  if (w) f.box(m + w * 0.35, m + w * 0.5, y0, y0 + 8 * FL, 1.1, 1.18, C.coping, 'mid');
  for (const [x0, x1] of [[0, m - w], [m + w, L]]) {
    f.quad(x0, x1, y0, y0 + 8 * FL, 0.02, C.void, 'far');
    rows(y0, (y, k) => {
      if (k) bow(b, f, x0, x1, y - 0.15, y + 1, 0.95);
    });
  }
}

function tower(b: Builder, site: Site) {
  const g = groundRange(site, site.def('w427077072').poly),
    y0 = g.min + 0.1,
    mid = y0 + 3 * FL,
    top = y0 + 8 * FL,
    face = (p: P2, q: P2) => wallOf(b, T, p, q);
  WINGS.forEach((r, i) => {
    const [u0, u1, v0, v1] = r;
    // The Tower's road-facing east side is cut by one narrow corridor slot
    const ring: P2[] =
      i === 2
        ? [[u0, v0], [u1, v0], [u1, 150.7], [u1 - 2.2, 150.7], [u1 - 2.2, 152.8], [u1, 152.8], [u1, v1], [FRONT, v1], [FRONT, v1 - 4.4], [FRONT - SLOT, v1 - 4.4], [FRONT - SLOT, v1 - 2], [u0, v1 - 2]] : [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    b.prism(T.ring(ring), g.min - 2, mid, C.coral, { top: false });
    b.prism(T.ring(ring), mid, top, C.upper, { top: false });
    const cope = (a: number, z: number, n: number, v = v0) =>
      b.prism(T.rect(a - 0.14, z + 0.14, v - 0.14, n + 0.14), mid - 0.22, mid + 0.06, C.coping, { reach: 'far', collide: false, occlude: false });
    if (i < 2) cope(u0, u1, v1);
    else {
      cope(u0, u1, 150.7);
      cope(u0, FRONT - SLOT, v1 - 2, 152.8);
      cope(FRONT, u1, v1, 152.8);
      // The rear half carries its coral a storey lower than the front one (1857576745, 1872651193)
      const rear = face([FRONT - SLOT, v1 - 2], [u0, v1 - 2]);
      rear.box(0, rear.L, mid - FL, mid + 0.1, 0, 0.18, C.upper, 'always');
      rear.box(0, rear.L, mid - FL - 0.25, mid - FL + 0.06, 0, 0.34, C.coping, 'always');
      face([u1, v1], [FRONT, v1]).box(0, u1 - FRONT, mid - 0.22, mid + 0.08, 0, 0.3, C.coping, 'far');
      // Bowed balconies stacked the full height of the slot, dark openings over each
      const q = face([FRONT, v1 - 4.38], [FRONT - SLOT, v1 - 4.38]);
      q.quad(0, q.L, y0, top, 0.03, C.void, 'far');
      rows(y0, (y) => bow(b, q, 0.02, q.L - 0.02, y - 0.15, y + 1.05, 2.9));
    }
    hip(b, i < 2 ? r : [3.4, u1, v0, v1], top, 'v');
    const west = i ? LINKS[i - 1] : null,
      east = i < 2 ? LINKS[i] : null;
    if (west) {
      rooms(b, face([u0, v1], [u0, west[3]]), y0);
      rooms(b, face([u0, west[2]], [u0, v0]), y0, undefined, [false, true]);
    } else rooms(b, face([u0, v1], [u0, v0]), y0, undefined, [false, true]);
    if (east) {
      rooms(b, face([u1, v0], [u1, east[2]]), y0, undefined, [true, false]);
      rooms(b, face([u1, east[3]], [u1, v1]), y0);
    }
    endWall(b, face([u1, v1], [u0, v1]), y0, i < 2);
    rooms(b, face([u0, v0], [u1, v0]), y0, undefined, [true, true]);
  });
  LINKS.forEach((r) => {
    const [u0, u1, v0, v1] = r;
    b.prism(T.rect(u0, u1, v0 + 1, v1 - 1), g.min - 2, top, C.upper, { top: false });
    gallery(b, face([u1, v1 - 1], [u0, v1 - 1]), y0);
    gallery(b, face([u0, v0 + 1], [u1, v0 + 1]), y0);
  });
  hip(b, [-28.2, -18.4, 149.3, 158.2], top - 0.05, 'u', 0.7);
  hip(b, [-9, 6, 148, 163.3], top - 0.05, 'u', 0.6);
  // East side, rooms on each side of the slot
  const [, U, v0, v1] = WINGS[2];
  rooms(b, face([U, v0], [U, 150.7]), y0, 4, [true, false]);
  rooms(b, face([U, 152.8], [U, v1]), y0, 4);
  const s = face([U - 2.2, 150.7], [U - 2.2, 152.8]);
  rows(y0, (y, k) => {
    s.quad(0.05, 2.05, y + (k ? 1 : 0.3), y + 2.6, 0.03, k ? C.dark : C.panel, 'mid');
    if (!k) for (let q = 1; q < 6; q++) s.quad(0.05, 2.05, y + 0.3 + q * 0.38, y + 0.34 + q * 0.38, 0.05, C.stone, 'near');
    if (k) s.box(0, 2.1, y - 0.12, y + 0.65, 1.9, 2.1 + REVEAL, C.upper, 'far');
    if (k) s.box(0, 2.1, y + 0.95, y + 1.0, 1.95, 2.0, C.mesh, 'near');
  });
  face([U, 152.8], [U, v1]).text('F', 11.9, mid - 0.95, 0.6, REVEAL + 0.05, C.ink, 'mid');

  // Way in between the two halves of the middle wing's end wall
  const [a0, a1, , av] = WINGS[1],
    e = face([a1, av], [a0, av]),
    m = e.L / 2,
    door = T.at((a0 + a1) / 2, av + 1),
    gy = Math.max(site.ground(...door), y0);
  bowCanopy(b, e, m, gy);
  e.window(m - 1.5, m + 1.5, gy, gy + 2.6, 0.08, C.dark, C.frame, 4, 0.8);
  e.text('RIDGE VIEW', m + 1.7, y0 + 6.75, 0.4, 0.1, HALLS.signDark, 'mid');
  e.text('RESIDENCES', m + 1.65, y0 + 6.05, 0.4, 0.1, HALLS.signDark, 'mid');
  const lo = T.at((a0 + a1) / 2, av + 6),
    hi = T.at((a0 + a1) / 2, av + 2.6),
    ylo = site.ground(...lo);
  if (gy > ylo + 0.3) b.stairs(lo, hi, 3, ylo, gy, C.stone);
  // The west wing's own small door under a curved hood
  const w = face([WINGS[0][1], WINGS[0][3]], [WINGS[0][0], WINGS[0][3]]);
  w.window(w.L / 2 - 1, w.L / 2 + 1, y0, y0 + 2.4, 0.08, C.dark, C.frame, 2, 0.8);
  bow(b, w, w.L / 2 - 2.6, w.L / 2 + 1.6, y0 + 2.6, y0 + 2.95, 1.5);
}

function bowCanopy(b: Builder, e: Wall, m: number, y: number) {
  const ring = clean(
    [-3, -2.4, -1.3, 0, 1.3, 2.4, 3].map((x): P2 => {
      const p = e.at(m + x, 0, x === -3 || x === 3 ? 0 : 1.6 + 1.1 * Math.cos((x / 2.4) * 1.2));
      return [p[0], p[2]];
    }),
  );
  b.prism(ring, y + 3, y + 3.6, C.coral, { reach: 'far', collide: false });
  for (const x of [-2.1, 2.1]) {
    const p = e.at(m + x, 0, 1.8);
    b.column(p[0], p[2], 0.28, y - 0.4, y + 3, C.coral, 'mid');
  }
}

export default defineBuilding({
  id: 'halls-east-rvrc',
  replaces: ['w546382548', 'w427077072'],
  sources: [
    'refs/ridge-view-annex/05.jpg and dossiers/halls/rvrc-rva-01.jpg (2020-02): the Annex from the lawn',
    'KartaView 1872651193, 1872651241, 1857576745, 1872651081 (2022-07, 2023-03): galleries, cloths, Tower east side and road ends',
    'KartaView 1872649593, 1872648809, 1872648729, 1872649193 (2023-03): lane side, service yard corner, loading bay',
    'KartaView 1872650825, 1872646505 (2023-03): pavilion east side, stone sign and direction board',
    'KartaView 1872651305, 1872651097 (2023-03) and dossiers/halls/rvrc-01.jpg, rvrc-02.jpg (2006): Tower ends, galleries and entrance',
    'Esri World Imagery: roof outlines; the Annex stands about 5 m south-east of its OSM outline and its pavilion is 6 m shorter',
  ],
  guesses: [
    'the Tower from the garden side repeats the rooms and galleries of the road side',
    'the end of the Annex next to the Tower beyond the grey panel seen from the lawn',
    'rooms on the top deck of the Annex behind the glass',
    'where along the lane wall the porch falls, read from one oblique view',
    'depth of the window reveals and of the bowed balconies, judged from shadows',
  ],
  clearTrees: [R.rect(-2, 44, 0.5, 22), R.rect(43, 58, -4, 24)],
  grades: [
    { ring: R.rect(-1, 45, -2, 5), y: G - 0.02, falloff: 6 },
    { ring: R.rect(45, 57.5, -2, 19), y: G - 0.05, falloff: 4 },
    { ring: R.rect(24, 50, -31.5, -28), y: L3 - 0.04, falloff: 3 },
  ],
  paving: [
    { ring: R.rect(26, 35, -34, -28), kind: 'concrete' },
    { ring: R.rect(55, 58, -2, 19), kind: 'concrete' },
  ],
  build(b, site) {
    annexWing(b);
    annexLane(b, site);
    annexService(b, site);
    pavilion(b);
    const front = wallOf(b, R, [43, 0], [-1.2, 0]);
    CLOTHS.forEach((s, i) => front.box(front.L - (9 - i) * BAY + 0.9, front.L - (9 - i) * BAY + 2.8, L3 - 0.9, L3 + 1.1, 0.12, 0.16, s, 'mid'));
    b.planting(R.rect(3, 40, 2, 4.5), { size: 0.8, density: 3 });
    signs(b, site);
    tower(b, site);
  },
});
