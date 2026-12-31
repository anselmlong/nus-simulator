import { clean, defineBuilding, inside, surf, type Builder, type FacadeRecipe, type P2, type P3, type Site } from '../../bake/builder.ts';
import { C, Face, Frame, faces, tube } from './kit.ts';

const Y0 = 30.4,
  FH = 4,
  FLOORS = 7,
  TOP = Y0 + FH * FLOORS,
  JUT = Y0 + 4 * FH,
  DRIVE = 28.2,
  POD = 36.7;
const CORNER: P2 = [-627.4, -437.3],
  LEFT: P2 = [-617, -415.8],
  RIGHT: P2 = [-649, -426.8];
/** Entrance axis: u from the front of the podium into the building, v to the visitor's left (east). */
const E = new Frame([-623.25, -450.3], [-628.3, -435.64]);

const WHITE = surf('render', '#e3e6e8'),
  GREY = surf('render', '#8d9195'),
  POD_A = surf('render', '#b4bebf'),
  POD_B = surf('render', '#8d9697'),
  TOWER = surf('render', '#c0c5c8'),
  TOWER_DARK = surf('render', '#8b9093'),
  CREAM = surf('metal', '#d8c98f'),
  STONE = surf('paver', '#c9cdd0'),
  COLUMN = surf('metal', '#4d5157'),
  BRONZE = surf('metal', '#56605a'),
  GLASS = surf('glass', '#5d8f92'),
  MAROON_HEDGE = surf('hedge', '#5b2e38'),
  OAK_A = surf('timber', '#b68f66'),
  OAK_B = surf('timber', '#9b7650'),
  GOLD_LINE = surf('metal', '#c2a255'),
  ATRIUM_TILE = surf('paver', '#dcd3c0'),
  ATRIUM_GREY = surf('paver', '#b5b5ae'),
  MOSS = surf('hedge', '#4c7c32'),
  OLIVE_CHAIR = surf('paint', '#92a445'),
  WHITE_CHAIR = surf('paint', '#f1f1ed');

const WEDGE: FacadeRecipe = {
  kind: 'ribbon',
  wall: WHITE,
  glass: GLASS,
  bay: 0.9,
  sill: 0.75,
  head: 2.05,
  reveal: 0.12,
  mullion: { width: 0.045, depth: 0.07, surface: surf('metal', '#dfe3e5') },
  endPier: 0.05,
};
const WING: FacadeRecipe = { ...WEDGE, bay: 1.7, sill: 1, head: 2.3, reveal: 0.25, endPier: 0.4 };

/** Shallow, almost flat fan-shaped double-layer space frame in dull cream with pale green-clear glass (ea/03, 05). */
function canopy(b: Builder) {
  const outline: P2[] = [E.at(-7.2, 0), E.at(0.2, 7.7), E.at(13.6, 7.7), E.at(13.6, -7.7), E.at(0.2, -7.7)],
    // Shallow gentle pitch (nearly flat) matching ea/03 and ea/05
    yAt = (u: number) => 36.15 - u * 0.018,
    s = 1.65,
    depth = 0.88;
  const node = new Map<string, P3>(),
    at = (i: number, j: number): P3 | undefined => {
      const k = `${i},${j}`;
      if (!node.has(k)) {
        const u = -7.2 + i * s,
          v = j * s,
          p = E.at(u, v);
        if (Math.abs(v) > 7.8 || u > 13.8 || Math.abs(v) > u + 7.6) return undefined;
        node.set(k, [p[0], yAt(u), p[1]]);
      }
      return node.get(k);
    };
  for (let i = 0; i < 14; i++)
    for (let j = -5; j <= 5; j++) {
      const a = at(i, j),
        r = at(i + 1, j),
        c = at(i, j + 1),
        d = at(i + 1, j + 1);
      if (a && r) tube(b, a, r, 0.042, CREAM, 'mid');
      if (a && c) tube(b, a, c, 0.042, CREAM, 'mid');
      const near = [a, r, d, c].filter((q): q is P3 => !!q);
      if (near.length < 3) continue;
      const mu = -7.2 + (i + 0.5) * s,
        m = E.at(mu, (j + 0.5) * s),
        low: P3 = [m[0], yAt(mu) - depth, m[1]];
      if (!inside(outline, m[0], m[1])) continue;
      for (const q of near) tube(b, q, low, 0.036, CREAM, 'near');
      for (const [di, dj] of [
        [1, 0],
        [0, 1],
      ]) {
        const nu = -7.2 + (i + 0.5 + di) * s,
          n = E.at(nu, (j + 0.5 + dj) * s);
        if (inside(outline, n[0], n[1])) tube(b, low, [n[0], yAt(nu) - depth, n[1]], 0.042, CREAM, 'mid');
      }
    }
  const P = (u: number, v: number, dy = 0.14): P3 => {
    const p = E.at(u, v);
    return [p[0], yAt(u) + dy, p[1]];
  };
  // Pale green-tinted clear glass roof with >= 0.09 m separation between top and underside faces to avoid z-fighting
  const glass = surf('glass', '#a9c7b7');
  for (const [dy, ny] of [
    [0.18, 1],
    [0.08, -1],
  ]) {
    b.face([P(-7.2, 0, dy), P(0.2, 7.7, dy), P(0.2, -7.7, dy)], [0, ny, 0], glass, 'always');
    b.face([P(0.2, -7.7, dy), P(0.2, 7.7, dy), P(13.6, 7.7, dy), P(13.6, -7.7, dy)], [0, ny, 0], glass, 'always');
  }
  for (const [p, q] of [
    [P(-7.2, 0, 0), P(0.2, 7.7, 0)],
    [P(-7.2, 0, 0), P(0.2, -7.7, 0)],
  ])
    for (const l of [2, 3]) {
      const c = new Face([p[0], p[2]], [q[0], q[2]]);
      b.lods[l].quad(p, q, [q[0], q[1] - depth, q[2]], [p[0], p[1] - depth, p[2]], [c.n[0], 0, c.n[1]], 0xd8c98f);
    }
}

/** Slim matte bronze-green double helix (~7 m) on a 2 m grey concrete drum inside a round planter (ea/02). */
function helix(b: Builder, site: Site) {
  const [x, z] = [-627, -473],
    g = site.ground(x, z),
    ring = (r: number, n = 24) => Array.from({ length: n }, (_, i): P2 => [x + Math.cos((i / n) * 2 * Math.PI) * r, z + Math.sin((i / n) * 2 * Math.PI) * r]);
  b.prism(ring(4.4), g - 1.2, g + 0.65, surf('paver', '#9da1a4'), { holes: [ring(4.0)], bottom: false });
  b.prism(ring(4.0), g - 1.2, g + 0.5, surf('hedge', '#4b4632'), { sides: false, collide: false });
  b.prism(ring(3.85), g + 0.4, g + 1.15, C.hedge, { holes: [ring(2.35)], occlude: false, collide: false });
  b.prism(ring(2.05), g - 0.5, g + 2.0, surf('concrete', '#b3b5b2'));
  const path = (k: number, t: number): P3 => {
    // Two slim flat-ribbon hooks splay at the base, wind tightly 3 times, then sweep into one dramatic high upper hook
    const a = k * Math.PI + 0.55 + t * 7.2 * Math.PI,
      r = t < 0.22 ? 1.05 - 3.1 * t : 0.36,
      over = Math.max(0, t - 0.74) / 0.26,
      lean = Math.sin(over * Math.PI * 0.65) * (k ? 1.85 : 1.55) * over;
    const rr = r * (1 - over * 0.78);
    return [x + Math.cos(a) * rr - lean + Math.sin(over * Math.PI) * 0.55, g + 2.0 + 7.1 * t - over ** 2 * (k ? 0.55 : 0.15), z + Math.sin(a) * rr - lean * 0.22];
  };
  const N = 72;
  for (const k of [0, 1])
    for (let i = 0; i < N; i++) tube(b, path(k, i / N), path(k, Math.min(1, (i + 1.3) / N)), 0.17 - 0.05 * (i / N), BRONZE, 'far', 6);
}

/** 2024 Enclosed air-conditioned atrium hall with oak-slat balconies, faceted skylight ceiling, moss feature wall & seating (ea/14). */
function enclosedAtrium(b: Builder) {
  const N1: P2 = [-650.3, -394.4],
    N2: P2 = [-637, -390.1],
    S1: P2 = [-657, -370],
    S2: P2 = [-633, -381.6];
  const floorY = 36.4,
    ceilY = TOP - 0.5;
  // Beige polished tile floor with central grey tile patch (ea/14)
  b.prism(clean([N1, N2, S2, S1]), 30, floorY, ATRIUM_TILE, { sides: false, occlude: false });
  b.prism(clean([[-648, -389], [-639, -386], [-643, -377], [-652, -380]]), floorY, floorY + 0.02, ATRIUM_GREY, { sides: false, collide: false, occlude: false });

  // White faceted ceiling slab with gold seam ribs and triangular skylight openings
  const roofRing = clean([N1, N2, S2, S1]);
  b.prism(roofRing, ceilY, TOP + 0.6, WHITE, { bottom: WHITE, top: C.deck, collide: false });
  const m = (a: P2, c: P2): P2 => [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
  const cMid = m(m(N1, N2), m(S1, S2));
  // Triangular bright skylight glow panels + gold joint lines on underside
  b.face(
    [
      [cMid[0] - 2.5, ceilY - 0.06, cMid[1] - 4],
      [cMid[0] + 3.0, ceilY - 0.06, cMid[1] - 1.5],
      [cMid[0] - 1.0, ceilY - 0.06, cMid[1] + 3.5],
    ],
    [0, -1, 0],
    surf('sign', '#f4f7f8'),
    'mid',
  );
  tube(b, [cMid[0] - 2.5, ceilY - 0.08, cMid[1] - 4], [cMid[0] + 3.0, ceilY - 0.08, cMid[1] - 1.5], 0.07, GOLD_LINE, 'mid');
  tube(b, [cMid[0] + 3.0, ceilY - 0.08, cMid[1] - 1.5], [cMid[0] - 1.0, ceilY - 0.08, cMid[1] + 3.5], 0.07, GOLD_LINE, 'mid');

  // Oak-look vertical-slat balconies along the two long interior atrium walls (ea/14)
  for (const [a, c] of [
    [N1, S1],
    [S2, N2],
  ]) {
    const f = new Face(a, c);
    for (let k = 0; k < 3; k++) {
      const y = floorY + k * 3.8;
      f.bar(b, 0.5, f.len - 0.5, y, y + (k === 0 ? 3.2 : 1.65), -0.4, 0.15, k % 2 ? OAK_B : OAK_A, 'mid');
      for (let u = 1; u < f.len - 1; u += 1.4) f.bar(b, u, u + 0.06, y, y + 1.65, 0.15, 0.2, OAK_B, 'near');
    }
  }

  // South feature wall: diagonal oak timber & moss green panels (ea/14)
  const southWall = new Face(S1, S2);
  southWall.bar(b, 0, southWall.len, floorY + 3.5, floorY + 9.2, -0.3, 0.15, OAK_A, 'mid');
  for (let u = 2; u < southWall.len - 3; u += 4.6) {
    southWall.bar(b, u, u + 2.1, floorY + 3.8, floorY + 8.8, 0.15, 0.35, MOSS, 'mid');
  }

  // Square oak tables with white & olive shell chairs + curved planter bench (ea/14)
  const af = new Frame(m(N1, N2), m(S1, S2));
  for (const u of [4.5, 9.5, 14.5])
    for (const v of [-3.2, 2.2]) {
      const p = af.at(u, v);
      b.box([p[0], floorY + 0.72, p[1]], [1.35, 0.05, 1.35], OAK_A, { yaw: af.yaw, reach: 'near', collide: true });
      b.box([p[0], floorY, p[1]], [0.14, 0.72, 0.14], OAK_B, { yaw: af.yaw, reach: 'near' });
      const ch = (u + v) % 2 ? OLIVE_CHAIR : WHITE_CHAIR;
      for (const [du, dv] of [
        [-0.85, 0],
        [0.85, 0],
        [0, -0.85],
        [0, 0.85],
      ]) {
        const q = af.at(u + du, v + dv);
        b.box([q[0], floorY + 0.42, q[1]], [0.42, 0.06, 0.42], ch, { yaw: af.yaw, reach: 'near', collide: false });
        b.box([q[0], floorY + 0.48, q[1]], [0.38, 0.36, 0.06], ch, { yaw: af.yaw, reach: 'near', collide: false });
      }
    }
  // Curved planter seat in the atrium
  const pb = af.at(10, -6.2);
  b.column(pb[0], pb[1], 1.9, floorY, floorY + 0.48, OAK_A, 'near');
  b.column(pb[0], pb[1], 1.2, floorY + 0.45, floorY + 0.95, MOSS, 'near');
}

export default defineBuilding({
  id: 'cde-ea',
  replaces: ['w139978993', 'w140087805', 'w140087797', 'w139979070'],
  sources: [
    'realism refs ea-engineering-hq/02, 03 (2023): white banded wedge with slim white mullions, teal strip windows, warm-grey porthole stair towers, two-stripe grey podium with recessed slots and smaller dark LT7A / EA AUDITORIUM signs, slim bronze-green helix on drum, curved sett forecourt and two-tier green/maroon hedges',
    'realism refs ea-engineering-hq/04, 05: 11-riser pale granite steps with 3 stainless rails, VISION / MISSION fins, NUS ENGINEERING silver letters, shallow dull-cream space-frame canopy with pale green glass',
    'realism refs ea-engineering-hq/14 (March 2024): enclosed air-conditioned atrium hall with white faceted ceiling and gold seams, oak-slat balconies, beige/grey tile floor, oak tables with white/olive chairs, diagonal oak/moss feature wall',
    'OSM w139978993, w140087805, w140087797: outlines, 7 levels',
  ],
  guesses: [
    'exact corner position of the office wedge and canopy span',
    'south side elevations and roof plant details after the 2024 atrium enclosure',
    'exact table arrangement inside the 2024 atrium',
    'ground along the east side of LT7A',
  ],
  replacesRoads: ['w1512781038'],
  grades: [
    { ring: [E.at(-6, 7.5), E.at(20, 7.5), E.at(20, -7.5), E.at(-6, -7.5)], y: DRIVE - 0.05, falloff: 3 },
    { ring: [E.at(21, 8.4), E.at(39, 8.4), E.at(39, -8.4), E.at(21, -8.4)], y: Y0 - 0.6, falloff: 3 },
    { ring: [[-615, -449.5], [-590.5, -440.5], [-598.6, -416.5], [-603, -418]], y: (x, z) => 29.4 + Math.max(0, z + 442) * 0.21, falloff: 3 },
  ],
  paving: [[E.at(-20, 14), E.at(-3, 14), E.at(-3, 7.8), E.at(20, 7.8), E.at(20, -7.8), E.at(-3, -7.8), E.at(-3, -12), E.at(-20, -12)]],
  build(b: Builder, site: Site) {
    const r = clean(site.def('w139978993').poly),
      find = (x: number, z: number) => r.reduce((m, q) => (Math.hypot(q[0] - x, q[1] - z) < Math.hypot(m[0] - x, m[1] - z) ? q : m));
    const rest = [
      [-610.2, -414.9], [-616.8, -397.2], [-620.4, -389.9], [-609.9, -370.4], [-615, -367.9], [-613.3, -364.1], [-607, -367.1],
      [-605.1, -363.6], [-611.2, -360.4], [-616.6, -357.9], [-620.4, -355.9], [-637, -390.1], [-650.3, -394.4], [-658, -372.2],
      [-656.2, -368.2], [-652, -358.7], [-657, -356.4], [-668, -351.3], [-669.8, -355.3], [-665.3, -357.3], [-666.8, -360.9],
      [-671.6, -358.8], [-677.1, -370.7],
    ].map(([x, z]) => find(x, z));
    const along = (a: P2, q: P2, d: number): P2 => {
      const l = Math.hypot(q[0] - a[0], q[1] - a[1]);
      return [a[0] + ((q[0] - a[0]) * d) / l, a[1] + ((q[1] - a[1]) * d) / l];
    };
    const cutR = along(CORNER, RIGHT, 8.6),
      cutL = along(CORNER, LEFT, 8.6),
      westEnd: P2 = [-653.5, -424.8];
    const sharp = clean([westEnd, RIGHT, CORNER, LEFT, ...rest]),
      blunt = clean([westEnd, RIGHT, cutR, cutL, LEFT, ...rest]);
    const isWedge = (a: P2, q: P2) => {
      const f = new Face(a, q);
      return f.n[1] < -0.3 && a[1] < -414 && q[1] < -414;
    };
    const pick = (a: P2, q: P2, len: number): FacadeRecipe => (isWedge(a, q) ? WEDGE : len < 4.5 ? { ...WING, kind: 'blank', wall: GREY } : WING);

    // Floors 2–4 behind columns, floors 5–7 jutting out as the signature sharp corner wedge
    b.storeys(blunt, { y0: Y0 + FH, floors: 3, floorH: FH }, pick);
    b.storeys(sharp, { y0: JUT, floors: 3, floorH: FH, parapet: 1.1 }, pick);
    b.prism([cutR, CORNER, cutL], JUT, JUT + 0.06, WHITE, { bottom: surf('render', '#c3c5c0'), collide: false });
    b.roof(sharp, TOP, 1.1, C.deck, WHITE);
    b.roofPlant([[-672, -372], [-655, -422], [-640, -426], [-652, -396]], TOP, C.greyLouvre);

    // Ground floor + open entrance lobby
    for (const f of faces(blunt)) {
      const door = f.a === cutR || Math.hypot(f.a[0] - cutR[0], f.a[1] - cutR[1]) < 0.1;
      if (door) continue;
      b.prism(f.rect(0, f.len, -0.3, 0), 24, Y0 + FH, isWedge(f.a, f.b) ? POD_A : GREY, { bottom: false });
    }
    b.prism(blunt, Y0 + FH - 0.4, Y0 + FH, GREY, { bottom: surf('render', '#cfcdc6') });
    b.prism(clean([cutR, cutL, E.at(38, 8), E.at(38, -8)]), Y0 - 0.4, Y0, surf('paver', '#c8c0b4'), { bottom: false });
    b.prism(E.rect(38, 38.3, -9, 9), Y0 - 0.5, Y0 + FH, OAK_B, { reach: 'mid' });
    for (const v of [-8.6, 8.3]) b.prism(E.rect(20, 38.3, v, v + 0.3), Y0 - 0.5, Y0 + FH, surf('render', '#c9c6bf'), { reach: 'mid' });
    b.prism(E.rect(27, 28.1, -3, 3), Y0, Y0 + 1.1, OAK_A, { reach: 'near' });

    // Grey horizontal sill bands under the side wing windows
    for (const f of faces(sharp)) {
      if (isWedge(f.a, f.b) || f.len < 4.5) continue;
      for (let k = 0; k < FLOORS; k++) f.panel(b, 0, f.len, Y0 + k * FH + 0.05, Y0 + k * FH + 0.95, 0.015, GREY, 'far');
    }

    // Warm-grey stair towers beside the wedge, ~1 m taller than the white block, one round porthole per floor (ea/03)
    const towers: P2[][] = [
      [[-656.3, -432.1], [-648.6, -429.5], [-651.6, -420.6], [-659.3, -423.2]],
      [[-615.9, -420.3], [-609.2, -417.7], [-613.1, -406.4], [-619.8, -409]],
    ];
    for (const [i, t] of towers.entries()) {
      const ring = clean(t);
      b.prism(ring, 24, TOP + (i ? 1.5 : 1.0), i ? TOWER : TOWER_DARK, { top: C.deck });
      const fs = faces(ring),
        n = fs.reduce((m, f) => (f.n[1] < m.n[1] ? f : m)),
        side = fs.reduce((m, f) => ((i ? f.n[0] > m.n[0] : f.n[0] < m.n[0]) ? f : m));
      for (let k = 1; k < FLOORS; k++) {
        const y = Y0 + k * FH + 1.8;
        n.disc(b, i ? n.len * 0.44 : n.len * 0.5, y, 0.52, 0.02, surf('metal', '#b8bbbc'));
        n.disc(b, i ? n.len * 0.44 : n.len * 0.5, y, 0.42, 0.04, GLASS);
        side.panel(b, 0.4, 2, y - 1.4, y + 0.6, 0.05, GLASS);
        side.bar(b, 0.4, 2, y - 0.4, y - 0.3, 0.05, 0.45, C.steel, 'near');
      }
      if (!i) {
        n.bar(b, 1.2, n.len - 1, TOP - 8.4, TOP - 0.3, 0.02, 0.08, surf('sign', '#1d2f86'), 'far');
        n.text(b, 'WELCOME TO', 1.7, TOP - 3, 0.55, surf('sign', '#f1f2f4'), { out: 0.1 });
        n.text(b, 'NUS', 1.7, TOP - 5.2, 1.75, surf('sign', '#e0813a'), { out: 0.1 });
      }
    }

    // Podium: LT7A (east) and EA Auditorium (west) in light textured grey with two broad darker stripes and recessed vertical slots (ea/02, 03)
    const pod: P2[][] = [
      clean([find(-661.5, -437.9), find(-653.1, -461.2), find(-630.7, -452.7), E.at(20, -8), find(-648.3, -429.2), find(-647, -432.7)]),
      clean([find(-615.8, -447.9), find(-592.9, -439.2), find(-600.9, -416.1), find(-615.4, -421.6), E.at(20, 8)]),
    ];
    for (const ring of pod) {
      b.prism(ring, 22, POD, POD_A, { top: C.deck });
      for (const f of faces(ring)) {
        if (f.len < 5) continue;
        for (const y of [DRIVE + 1.1, DRIVE + 3.85]) f.panel(b, 0, f.len, y, y + 1.15, 0.02, POD_B, 'far');
        f.bar(b, 0, f.len, POD - 0.22, POD + 0.04, 0, 0.14, surf('metal', '#a8acae'));
      }
      b.roofPlant(ring, POD, C.greyLouvre);
    }
    const front = pod.map((ring) => faces(ring).reduce((m, f) => (f.n[1] < m.n[1] ? f : m)));
    // Smaller dark podium letters (~0.8 m high) matching ea/02, 03
    front[0].text(b, 'EA', 1.4, POD - 1.55, 0.92, COLUMN, { out: 0.09, reach: 'far' });
    front[0].text(b, 'AUDITORIUM', 3.4, POD - 1.55, 0.68, COLUMN, { out: 0.09, reach: 'far' });
    front[1].text(b, 'LT7A', front[1].len - 3.2, POD - 1.65, 0.85, COLUMN, { out: 0.09, reach: 'far' });
    // Deep tall slot recesses with jambs on the front podium flanks (ea/02, 03)
    for (const [f, u] of [
      [front[0], front[0].len - 3.6],
      [front[1], 2.0],
    ] as [Face, number][]) {
      f.panel(b, u, u + 1.6, DRIVE - 0.5, DRIVE + 5.2, 0.03, surf('render', '#4a4f54'));
      f.bar(b, u - 0.18, u, DRIVE - 0.5, DRIVE + 5.2, -0.1, 0.08, POD_B, 'mid');
      f.bar(b, u + 1.6, u + 1.78, DRIVE - 0.5, DRIVE + 5.2, -0.1, 0.08, POD_B, 'mid');
    }
    for (const f of faces(pod[1]).filter((q) => q.n[0] > 0.8))
      for (const u of [4, 9]) {
        f.disc(b, u, POD - 2.6, 1.05, 0.03, surf('render', '#a9adb0'));
        f.disc(b, u, POD - 2.6, 0.95, 0.05, C.greyLouvre);
      }

    // Front granite steps (11 risers, ~13.6 m wide), 3 stainless looped rails, VISION / MISSION fins, dark columns (ea/04)
    b.stairs(E.at(8.6, 0), E.at(14.6, 0), 12.6, DRIVE, Y0, STONE);
    b.prism(E.rect(14.6, 20.3, -7.9, 7.9), DRIVE - 1, Y0, STONE);
    for (const s of [-1, 1]) {
      const q = E.rect(7, 14.6, s * 6.3, s * 7.9);
      b.prism(q, DRIVE - 0.5, Y0 - 0.5, POD_A);
      b.prism(E.rect(7.3, 14.6, s * 6.5, s * 7.75), Y0 - 0.5, Y0 + 0.05, C.hedge, { reach: 'mid', occlude: false, collide: false });
      b.planting(E.rect(12, 18, s * 6.4, s * 7.8), { y: Y0 - 0.1, size: 1.4, density: 1.6 });
      const fin = new Face(E.at(16.2, s * 5.9 + 0.75), E.at(16.2, s * 5.9 - 0.75)),
        out = fin.n[0] * E.t[0] + fin.n[1] * E.t[1] < 0 ? fin : new Face(fin.b, fin.a);
      out.bar(b, 0, 1.5, Y0, Y0 + 3.4, -0.15, 0.12, surf('metal', '#7c8488'), 'mid');
      out.text(b, s > 0 ? 'VISION' : 'MISSION', 0.15, Y0 + 2.6, 0.42, surf('sign', '#2e3336'), { out: 0.14, reach: 'near' });
    }
    for (const v of [-4.2, 0, 4.2]) {
      const h = (u: number, y: number): P3 => [E.at(u, v)[0], y, E.at(u, v)[1]];
      for (const [u, y] of [
        [8.7, DRIVE],
        [11.6, (DRIVE + Y0) / 2],
        [14.6, Y0],
      ])
        tube(b, h(u, y), h(u, y + 1.0), 0.045, C.steel, 'near', 6);
      tube(b, h(8.7, DRIVE + 1.0), h(14.6, Y0 + 1.0), 0.036, C.steel, 'near', 6);
    }
    for (const v of [-4.5, 4.5]) {
      const c = E.at(18.4, v);
      b.column(c[0], c[1], 0.46, Y0 - 0.5, JUT, COLUMN, 'far');
    }

    // Glazed front doors & silver NUS ENGINEERING sign beam (ea/04)
    const glass = new Face(E.at(19.6, -7.8), E.at(19.6, 7.8)),
      g = glass.n[0] * E.t[0] + glass.n[1] * E.t[1] < 0 ? glass : new Face(glass.b, glass.a),
      pane = { bay: 1.5, glass: surf('glass', '#4d5f60'), mullion: { width: 0.05, depth: 0.06, surface: C.steel } };
    b.glazing([g.at(0), g.at(6)], { y0: Y0, y1: Y0 + 2.7, ...pane });
    b.glazing([g.at(9.6), g.at(g.len)], { y0: Y0, y1: Y0 + 2.7, ...pane });
    b.glazing([g.at(0), g.at(g.len)], { y0: Y0 + 3.5, y1: Y0 + FH + 3, ...pane });
    g.bar(b, 0, g.len, Y0 + 2.7, Y0 + 3.5, -0.3, 0.35, surf('render', '#c4c7c9'), 'far');
    g.text(b, 'NUS ENGINEERING', 3.8, Y0 + 2.86, 0.72, surf('metal', '#eff1f2'), { out: 0.4, spacing: 0.95 });
    canopy(b);

    // Wedge top-band lettering: black bold sans Design and Engineering (right) and EA (left) (ea/03)
    const right = new Face(RIGHT, CORNER),
      left = new Face(CORNER, LEFT);
    right.text(b, 'Design and Engineering', 1.6, TOP - 0.5, 1.25, C.sign, { out: 0.12, reach: 'far', font: 'helvetiker_bold' });
    left.text(b, 'EA', 1.0, TOP - 0.45, 1.25, C.sign, { out: 0.12, reach: 'far', font: 'helvetiker_bold' });
    for (const [x, z] of [[-629.6, -431.5], [-630.4, -430.6], [-628.8, -430.4], [-631, -431.7]])
      b.box([x, TOP, z], [0.24, 3.0, 0.24], C.steel, { reach: 'far', collide: false });

    // 2024 enclosed atrium hall + south link bridge
    enclosedAtrium(b);
    const link = clean(site.def('w139979070').poly);
    b.prism(link, 38.2, 38.8, WHITE, { bottom: C.offWhite, top: C.concrete });
    b.prism(link, 41.6, 42.2, GREY, { bottom: C.offWhite, top: C.deck });
    for (const f of faces(link)) {
      if (f.len < 9) continue;
      f.bar(b, 0, f.len, 38.8, 39.9, -0.15, 0, GREY);
      b.barrier([f.a, f.b], 38.8, 40);
      for (let u = 2; u < f.len; u += 5) f.bar(b, u, u + 0.4, 33, 41.6, -0.6, -0.2, GREY);
    }

    // Two-tier clipped hedges (green outside, maroon inside) + frangipani trees in the forecourt loop beds (ea/02, 03)
    for (const [u0, u1, v0, v1] of [
      [-10.4, -8.2, -5.6, 4.6],
      [-17.2, -15.6, -1.5, 7.2],
    ]) {
      const q = E.at((u0 + u1) / 2, (v0 + v1) / 2),
        y = site.ground(q[0], q[1]);
      b.prism(E.rect(u0, u1, v0, v1), y - 0.8, y + 0.52, C.hedge, { occlude: false });
      b.prism(E.rect(u0 + 0.45, u1 - 0.45, v0 + 0.55, v1 - 0.55), y, y + 0.92, MAROON_HEDGE, { occlude: false, collide: false });
      const tp = E.at((u0 + u1) / 2, (v0 + v1) / 2);
      b.tree({ x: tp[0], z: tp[1], y: y + 0.3, radius: 2.1, species: 'ornamental' });
    }
    helix(b, site);
  },
});
