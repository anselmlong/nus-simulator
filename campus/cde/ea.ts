import { clean, defineBuilding, inside, surf, type Builder, type FacadeRecipe, type P2, type P3, type Site } from '../../bake/builder.ts';
import { C, Face, Frame, faces, tube } from './kit.ts';

const Y0 = 30.4,
  FH = 4,
  FLOORS = 7,
  TOP = Y0 + FH * FLOORS,
  // the sharp corner starts above the fourth floor
  JUT = Y0 + 4 * FH,
  DRIVE = 28.2,
  POD = 36.7;
const CORNER: P2 = [-627.4, -437.3],
  LEFT: P2 = [-617, -415.8],
  RIGHT: P2 = [-649, -426.8];
/** Entrance axis: u from the front of the podium into the building, v to the visitor's left (east). */
const E = new Frame([-623.25, -450.3], [-628.3, -435.64]);
const WHITE = surf('render', '#eceeee'),
  GREY = surf('render', '#8d9195'),
  POD_A = surf('render', '#989ca0'),
  POD_B = surf('render', '#72777c'),
  TOWER = surf('render', '#8b9095'),
  CREAM = surf('metal', '#cdbf98'),
  STONE = surf('paver', '#c9ccd0'),
  COLUMN = surf('metal', '#50555a'),
  BRONZE = surf('metal', '#3f4a44'),
  GLASS = surf('glass', '#5d8f94');
const WEDGE: FacadeRecipe = {
  kind: 'ribbon',
  wall: WHITE,
  glass: GLASS,
  bay: 0.85,
  sill: 0.75,
  head: 2.05,
  reveal: 0.12,
  mullion: { width: 0.05, depth: 0.08, surface: surf('metal', '#7f8b8d') },
  endPier: 0.05,
};
const WING: FacadeRecipe = { ...WEDGE, bay: 1.7, sill: 1, head: 2.3, reveal: 0.25, endPier: 0.4 };

/** Double-layer space frame, tilted up towards the visitor, glazed on top (ea-02, ea-06, ea-10). */
function canopy(b: Builder) {
  const outline: P2[] = [E.at(-7.4, 0), E.at(0.2, 7.6), E.at(13.5, 7.6), E.at(13.5, -7.6), E.at(0.2, -7.6)],
    yAt = (u: number) => 36.35 - u * 0.03,
    s = 1.9;
  const node = new Map<string, P3>(),
    at = (i: number, j: number): P3 | undefined => {
      const k = `${i},${j}`;
      if (!node.has(k)) {
        const u = -7.4 + i * s,
          v = j * s,
          p = E.at(u, v);
        if (Math.abs(v) > 7.7 || u > 13.8 || Math.abs(v) > u + 7.5) return undefined;
        node.set(k, [p[0], yAt(u), p[1]]);
      }
      return node.get(k);
    };
  for (let i = 0; i < 12; i++)
    for (let j = -4; j <= 4; j++) {
      const a = at(i, j),
        r = at(i + 1, j),
        c = at(i, j + 1),
        d = at(i + 1, j + 1);
      if (a && r) tube(b, a, r, 0.05, CREAM, 'mid');
      if (a && c) tube(b, a, c, 0.05, CREAM, 'mid');
      const near = [a, r, d, c].filter((q): q is P3 => !!q);
      if (near.length < 3) continue;
      const m = E.at(-7.4 + (i + 0.5) * s, (j + 0.5) * s),
        low: P3 = [m[0], yAt(-7.4 + (i + 0.5) * s) - 1.5, m[1]];
      if (!inside(outline, m[0], m[1])) continue;
      for (const q of near) tube(b, q, low, 0.045, CREAM, 'near');
      for (const [di, dj] of [
        [1, 0],
        [0, 1],
      ]) {
        const n = E.at(-7.4 + (i + 0.5 + di) * s, (j + 0.5 + dj) * s);
        if (inside(outline, n[0], n[1])) tube(b, low, [n[0], yAt(-7.4 + (i + 0.5 + di) * s) - 1.5, n[1]], 0.05, CREAM, 'mid');
      }
    }
  const P = (u: number, v: number, dy = 0.12): P3 => {
    const p = E.at(u, v);
    return [p[0], yAt(u) + dy, p[1]];
  };
  const glass = surf('glass', '#86aa9a');
  for (const [dy, ny] of [
    [0.16, 1],
    [0.1, -1],
  ]) {
    b.face([P(-7.4, 0, dy), P(0.2, 7.6, dy), P(0.2, -7.6, dy)], [0, ny, 0], glass, 'always');
    b.face([P(0.2, -7.6, dy), P(0.2, 7.6, dy), P(13.6, 7.6, dy), P(13.6, -7.6, dy)], [0, ny, 0], glass, 'always');
  }
  // far away the frame reads as one pale truss edge
  for (const [p, q] of [
    [P(-7.4, 0, 0), P(0.2, 7.6, 0)],
    [P(-7.4, 0, 0), P(0.2, -7.6, 0)],
  ])
    for (const l of [2, 3]) {
      const c = new Face([p[0], p[2]], [q[0], q[2]]);
      b.lods[l].quad(p, q, [q[0], q[1] - 1.4, q[2]], [p[0], p[1] - 1.4, p[2]], [c.n[0], 0, c.n[1]], 0xa9c2cf);
    }
}

/** The bronze double helix on its drum, about 7.5 m (ea-01). */
function helix(b: Builder, site: Site) {
  const [x, z] = [-627, -473],
    g = site.ground(x, z),
    ring = (r: number, n = 24) => Array.from({ length: n }, (_, i): P2 => [x + Math.cos((i / n) * 2 * Math.PI) * r, z + Math.sin((i / n) * 2 * Math.PI) * r]);
  b.prism(ring(4.4), g - 1.2, g + 0.65, surf('paver', '#8a8f91'), { holes: [ring(4)], bottom: false });
  b.prism(ring(4), g - 1.2, g + 0.5, surf('hedge', '#4b4632'), { sides: false, collide: false });
  b.prism(ring(3.8), g + 0.4, g + 1.1, C.hedge, { holes: [ring(2.6)], occlude: false });
  b.prism(ring(2.1), g - 0.5, g + 2, surf('concrete', '#a9aaa6'));
  const path = (k: number, t: number): P3 => {
    // legs splay, the strands wind two and a half times, then sweep apart to the west
    const a = k * Math.PI + 0.6 + t * 6 * Math.PI,
      r = t < 0.2 ? 1.05 - 3.2 * t : 0.36,
      over = Math.max(0, t - 0.76) / 0.24,
      lean = Math.sin(over * Math.PI * 0.62) * (k ? 1.7 : 1.35) * over;
    const rr = r * (1 - over * 0.75);
    return [x + Math.cos(a) * rr - lean + Math.sin(over * Math.PI) * 0.7, g + 2 + 7.2 * t - (over ** 2) * (k ? 0.5 : 0), z + Math.sin(a) * rr - lean * 0.2];
  };
  const N = 84;
  // each length runs a little into the next so no gaps open on the outside of the bends
  for (const k of [0, 1]) for (let i = 0; i < N; i++) tube(b, path(k, i / N), path(k, Math.min(1, (i + 1.35) / N)), 0.3 - 0.08 * (i / N), BRONZE, 'far', 8);
}

export default defineBuilding({
  id: 'cde-ea',
  replaces: ['w139978993', 'w140087805', 'w140087797', 'w139979070'],
  sources: [
    '.audit/dossiers/cde/ea-01.jpg, ea-02.jpg: white wedge with its corner over the entrance, ribbon windows, grey stair towers with portholes, LT7A and EA Auditorium podium, lettering, hedges, helix sculpture',
    '.audit/dossiers/cde/ea-03.jpg, ea-10.jpg: granite steps, handrails, space-frame canopy, columns, NUS ENGINEERING beam, VISION and MISSION fins',
    '.audit/dossiers/cde/ea-05.jpg, ea-06.jpg, ea-11.jpg: side elevations, round louvres, west wing bands',
    '.audit/dossiers/cde/ea-07.jpg, ea-08.jpg: atrium with a pitched glass roof ending in an open portal',
    'OSM w139978993, w140087805, w140087797: outlines, 28 m and 7 levels, which also fit ea-02 when its camera is 43 m from the corner',
  ],
  guesses: [
    'exact corner position of the wedge, solved from ea-02',
    'south ends of both wings and the roof equipment',
    'canopy tilt and node spacing',
    'lobby depth and the planted atrium floor',
    'ground along the east side of LT7A, lowered to match ea-06',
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

    // floors 2 to 4 stand back behind the columns; the lobby behind them is open to the doors
    b.storeys(blunt, { y0: Y0 + FH, floors: 3, floorH: FH }, pick);
    b.storeys(sharp, { y0: JUT, floors: 3, floorH: FH, parapet: 1.1 }, pick);
    b.prism([cutR, CORNER, cutL], JUT, JUT + 0.05, WHITE, { bottom: surf('render', '#c3c5c0'), collide: false });
    b.roof(sharp, TOP, 1.1, C.deck, WHITE);
    b.roofPlant([[-672, -372], [-655, -422], [-640, -426], [-652, -396]], TOP, C.greyLouvre);
    // ground floor: closed except at the entrance between the two chamfer ends
    for (const f of faces(blunt)) {
      const door = f.a === cutR || Math.hypot(f.a[0] - cutR[0], f.a[1] - cutR[1]) < 0.1;
      if (door) continue;
      b.prism(f.rect(0, f.len, -0.3, 0), 24, Y0 + FH, isWedge(f.a, f.b) ? POD_A : GREY, { bottom: false });
    }
    b.prism(blunt, Y0 + FH - 0.4, Y0 + FH, GREY, { bottom: surf('render', '#cfcdc6') });
    b.prism(clean([cutR, cutL, E.at(38, 8), E.at(38, -8)]), Y0 - 0.4, Y0, surf('paver', '#bdb9b0'), { bottom: false });
    b.prism(E.rect(38, 38.3, -9, 9), Y0 - 0.5, Y0 + FH, surf('timber', '#9b7a55'), { reach: 'mid' });
    for (const v of [-8.6, 8.3]) b.prism(E.rect(20, 38.3, v, v + 0.3), Y0 - 0.5, Y0 + FH, surf('render', '#c9c6bf'), { reach: 'mid' });
    b.prism(E.rect(27, 28.1, -3, 3), Y0, Y0 + 1.1, surf('timber', '#8b6c4b'), { reach: 'near' });

    // grey horizontal bands under the wing windows
    for (const f of faces(sharp)) {
      if (isWedge(f.a, f.b) || f.len < 4.5) continue;
      for (let k = 0; k < FLOORS; k++) f.panel(b, 0, f.len, Y0 + k * FH + 0.05, Y0 + k * FH + 0.95, 0.015, GREY, 'far');
    }

    // stair towers beside the wedge
    const towers: P2[][] = [
      [[-656.3, -432.1], [-648.6, -429.5], [-651.6, -420.6], [-659.3, -423.2]],
      [[-615.9, -420.3], [-609.2, -417.7], [-613.1, -406.4], [-619.8, -409]],
    ];
    for (const [i, t] of towers.entries()) {
      const ring = clean(t);
      b.prism(ring, 24, TOP + (i ? 1.6 : 0.6), TOWER, { top: C.deck });
      const fs = faces(ring),
        n = fs.reduce((m, f) => (f.n[1] < m.n[1] ? f : m)),
        side = fs.reduce((m, f) => ((i ? f.n[0] > m.n[0] : f.n[0] < m.n[0]) ? f : m));
      for (let k = 1; k < FLOORS; k++) {
        const y = Y0 + k * FH + 1.8;
        n.disc(b, i ? n.len * 0.42 : n.len * 0.5, y, 0.52, 0.02, surf('metal', '#b8bbbc'));
        n.disc(b, i ? n.len * 0.42 : n.len * 0.5, y, 0.42, 0.04, GLASS);
        side.panel(b, 0.4, 2, y - 1.4, y + 0.6, 0.05, GLASS);
        side.bar(b, 0.4, 2, y - 0.4, y - 0.3, 0.05, 0.45, C.steel, 'near');
      }
      if (!i) {
        n.bar(b, 1.2, n.len - 1, TOP - 8.4, TOP - 0.3, 0.02, 0.08, surf('sign', '#1d2f86'), 'far');
        n.text(b, 'WELCOME TO', 1.7, TOP - 3, 0.59, surf('sign', '#f1f2f4'), { out: 0.1 });
        n.text(b, 'NUS', 1.7, TOP - 5.2, 1.82, surf('sign', '#e0813a'), { out: 0.1 });
      }
    }

    // podium: LT7A on the east, the auditorium on the west, two darker bands round both
    const pod: P2[][] = [
      clean([find(-661.5, -437.9), find(-653.1, -461.2), find(-630.7, -452.7), E.at(20, -8), find(-648.3, -429.2), find(-647, -432.7)]),
      clean([find(-615.8, -447.9), find(-592.9, -439.2), find(-600.9, -416.1), find(-615.4, -421.6), E.at(20, 8)]),
    ];
    for (const ring of pod) {
      b.prism(ring, 22, POD, POD_A, { top: C.deck });
      for (const f of faces(ring)) {
        if (f.len < 5) continue;
        for (const y of [DRIVE + 1.2, DRIVE + 3.9]) f.panel(b, 0, f.len, y, y + 0.9, 0.02, POD_B, 'far');
        f.bar(b, 0, f.len, POD - 0.25, POD, 0, 0.12, surf('metal', '#a8acae'));
      }
      b.roofPlant(ring, POD, C.greyLouvre);
    }
    const front = pod.map((ring) => faces(ring).reduce((m, f) => (f.n[1] < m.n[1] ? f : m)));
    front[0].text(b, 'EA', 1.2, POD - 1.7, 1.47, COLUMN, { out: 0.1, reach: 'far' });
    front[0].text(b, 'AUDITORIUM', 4.2, POD - 1.7, 0.98, COLUMN, { out: 0.1, reach: 'far' });
    front[1].text(b, 'LT7A', front[1].len - 3.6, POD - 1.9, 1.19, surf('sign', '#6c7074'), { out: 0.1, reach: 'far' });
    for (const [f, u] of [
      [front[0], front[0].len - 3.4],
      [front[1], 2],
    ] as [Face, number][]) f.panel(b, u, u + 1.4, DRIVE - 0.5, DRIVE + 4.6, 0.03, surf('render', '#5f646a'));
    for (const f of faces(pod[1]).filter((q) => q.n[0] > 0.8)) for (const u of [4, 9]) {
      f.disc(b, u, POD - 2.6, 1.05, 0.03, surf('render', '#a9adb0'));
      f.disc(b, u, POD - 2.6, 0.95, 0.05, C.greyLouvre);
    }

    // steps in two flights with a landing, planters on both sides, three stainless rails
    const mid = DRIVE + 1.2;
    b.stairs(E.at(8.5, 0), E.at(11, 0), 10.4, DRIVE, mid, STONE);
    b.prism(E.rect(11, 12.4, -5.2, 5.2), DRIVE - 0.4, mid, STONE);
    b.stairs(E.at(12.4, 0), E.at(14.6, 0), 10.4, mid, Y0, STONE);
    b.prism(E.rect(14.6, 20.3, -7.9, 7.9), DRIVE - 1, Y0, STONE);
    for (const s of [-1, 1]) {
      const q = E.rect(7, 14.6, s * 5.2, s * 7.9);
      b.prism(q, DRIVE - 0.5, Y0 - 0.6, POD_A);
      b.prism(E.rect(7.4, 14.6, s * 5.5, s * 7.7), Y0 - 0.6, Y0 - 0.05, C.hedge, { reach: 'mid', occlude: false });
      b.planting(E.rect(12, 18, s * 6, s * 7.8), { y: Y0 - 0.2, size: 1.5, density: 1.6 });
      const fin = new Face(E.at(16.2, s * 5.8 + 0.8), E.at(16.2, s * 5.8 - 0.8)),
        out = fin.n[0] * E.t[0] + fin.n[1] * E.t[1] < 0 ? fin : new Face(fin.b, fin.a);
      out.bar(b, 0, 1.6, Y0, Y0 + 3.3, -0.15, 0.1, surf('metal', '#566166'), 'mid');
      out.text(b, s > 0 ? 'VISION' : 'MISSION', 0.15, Y0 + 2.6, 0.42, surf('sign', '#dfe2e2'), { out: 0.12, reach: 'near' });
    }
    for (const v of [-3.4, 0, 3.4]) {
      const h = (u: number, y: number): P3 => [E.at(u, v)[0], y, E.at(u, v)[1]];
      for (const [u, y] of [
        [8.6, DRIVE],
        [11.7, mid],
        [14.8, Y0],
      ])
        tube(b, h(u, y), h(u, y + 1), 0.05, C.steel, 'near', 6);
      tube(b, h(8.6, DRIVE + 1), h(11.7, mid + 1), 0.035, C.steel, 'near', 6);
      tube(b, h(11.7, mid + 1), h(14.8, Y0 + 1), 0.035, C.steel, 'near', 6);
    }
    for (const v of [-4.4, 4.4]) {
      const c = E.at(18.4, v);
      b.column(c[0], c[1], 0.45, Y0 - 0.5, JUT, COLUMN, 'far');
    }
    // glass front with the sign beam; the middle three panes are the doors and stand open
    const glass = new Face(E.at(19.6, -7.8), E.at(19.6, 7.8)),
      g = glass.n[0] * E.t[0] + glass.n[1] * E.t[1] < 0 ? glass : new Face(glass.b, glass.a),
      pane = { bay: 1.5, glass: surf('glass', '#4d5f60'), mullion: { width: 0.05, depth: 0.06, surface: C.steel } };
    b.glazing([g.at(0), g.at(6)], { y0: Y0, y1: Y0 + 2.7, ...pane });
    b.glazing([g.at(9.6), g.at(g.len)], { y0: Y0, y1: Y0 + 2.7, ...pane });
    b.glazing([g.at(0), g.at(g.len)], { y0: Y0 + 3.5, y1: Y0 + FH + 3, ...pane });
    g.bar(b, 0, g.len, Y0 + 2.7, Y0 + 3.5, -0.3, 0.35, surf('render', '#b9bdbf'), 'far');
    g.text(b, 'NUS ENGINEERING', 4, Y0 + 2.86, 0.73, surf('metal', '#d6d9dc'), { out: 0.4, spacing: 0.95 });
    canopy(b);

    // wedge lettering
    const right = new Face(RIGHT, CORNER),
      left = new Face(CORNER, LEFT);
    right.text(b, 'Design and Engineering', 1.6, TOP - 0.55, 1.35, surf('sign', '#474b4f'), { out: 0.12, reach: 'far', font: 'optimer_bold' });
    left.text(b, 'EA', 1, TOP - 0.45, 1.35, surf('sign', '#6b6f73'), { out: 0.12, reach: 'far', font: 'optimer_bold' });
    for (const [x, z] of [[-629.6, -431.5], [-630.4, -430.6], [-628.8, -430.4], [-631, -431.7]]) b.box([x, TOP, z], [0.25, 3.1, 0.25], C.steel, { reach: 'far' });

    // atrium between the wings: paved floor, pitched glass roof on pale frames, open grey portal to the south
    const N1: P2 = [-650.3, -394.4],
      N2: P2 = [-637, -390.1],
      S1: P2 = [-657, -370],
      S2: P2 = [-633, -381.6],
      m = (a: P2, c: P2): P2 => [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2],
      eave = TOP + 0.4,
      ridgeN = m(m(N1, N2), m(S1, S2)),
      ridgeS = m(S1, S2),
      R = 4.6,
      at3 = (q: P2, y: number): P3 => [q[0], y, q[1]];
    const glassRoof = surf('glass', '#a9bcc2'),
      frame = surf('render', '#b9bbba');
    const slope = (a: P2, c: P2, q0: P2, q1: P2) => {
      const mx = m(a, c),
        rm = m(q0, q1),
        d: P2 = [mx[0] - rm[0], mx[1] - rm[1]],
        l = Math.hypot(d[0], d[1], 6);
      const n: P3 = [d[0] / l, 6 / l, d[1] / l];
      b.face([at3(a, eave), at3(c, eave), at3(q1, eave + R), at3(q0, eave + R)], n, glassRoof);
      for (let k = 0; k <= 6; k++) {
        const t = k / 6,
          lerp = (x: P2, y: P2): P2 => [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t];
        tube(b, at3(lerp(a, c), eave - 0.2), at3(lerp(q0, q1), eave + R - 0.2), 0.16, frame, 'mid');
      }
    };
    slope(N1, S1, ridgeN, ridgeS);
    slope(N2, S2, ridgeN, ridgeS);
    b.face([at3(N1, eave), at3(N2, eave), at3(ridgeN, eave + R)], [0.2, 0.6, -0.75], glassRoof);
    for (const q of [S1, S2]) tube(b, at3(q, eave - 0.2), at3(ridgeS, eave + R), 0.45, GREY, 'always');
    b.prism(clean([N1, N2, S2, S1]), 30, 36.4, surf('paver', '#a89f94'), { sides: false, occlude: false });
    b.planting(clean([[-647, -387], [-641, -385], [-643, -380], [-649, -382]]), { y: 36.4, size: 1.2 });
    for (const [x, z] of [[-646, -384], [-643, -382]]) b.tree({ x, z, y: 36.4, radius: 1.8, species: 'palm' });
    // two-level bridge that closes the court below the portal (ea-08)
    const link = clean(site.def('w139979070').poly);
    b.prism(link, 38.2, 38.8, WHITE, { bottom: C.offWhite, top: C.concrete });
    b.prism(link, 41.6, 42.2, GREY, { bottom: C.offWhite, top: C.deck });
    for (const f of faces(link)) {
      if (f.len < 9) continue;
      f.bar(b, 0, f.len, 38.8, 39.9, -0.15, 0, GREY);
      b.barrier([f.a, f.b], 38.8, 40);
      for (let u = 2; u < f.len; u += 5) f.bar(b, u, u + 0.4, 33, 41.6, -0.6, -0.2, GREY);
    }

    // clipped hedge inside the drop-off loop; the outer one of ea-02 has no room beside Engineering Drive 1 as OSM draws it
    for (const [u0, u1, v0, v1] of [
      [-10, -8.6, -5, 4],
    ]) {
      const q = E.at((u0 + u1) / 2, (v0 + v1) / 2),
        y = site.ground(q[0], q[1]);
      b.prism(E.rect(u0, u1, v0, v1), y - 1, y + 0.55, C.hedge, { occlude: false });
      b.prism(E.rect(u0 + 0.5, u1 - 0.5, v0 + 0.6, v1 - 0.6), y, y + 0.95, C.maroonHedge, { occlude: false, collide: false });
    }
    helix(b, site);
  },
});
