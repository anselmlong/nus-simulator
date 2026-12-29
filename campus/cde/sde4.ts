import { defineBuilding, surf, type Builder, type FacadeRecipe, type P2, type P3, type Site } from '../../bake/builder.ts';
import { packSurface } from '../../bake/mesh.ts';
import { C, Face, Frame, railing } from './kit.ts';

/** u runs west to east along Clementi Road's side, v from the portico edge north to the road. */
const F = new Frame([-715.5, -16.9], [-642.1, 7.8]),
  W = 77.4,
  D = 37.9,
  L1 = 24.6,
  // storey heights scaled off the published section
  H = [5.3, 4.2, 4.3, 4.5, 5.4],
  Y = H.reduce((a, h) => [...a, a[a.length - 1] + h], [L1]),
  SOFFIT = Y[5],
  TOP = SOFFIT + 1.5;
const FASCIA = surf('render', '#d8d2c6'),
  SCREEN = surf('metal', '#c2b49b'),
  SCREEN_B = surf('metal', '#ab9c83'),
  CONC = surf('concrete', '#b5b2aa'),
  FAIR = surf('concrete', '#a5a49f'),
  PANEL = surf('render', '#b3a08c'),
  GLASS = surf('glass', '#5b7f86'),
  FRAME = surf('metal', '#8c8a84');
const GLAZED: FacadeRecipe = {
  kind: 'curtain',
  wall: CONC,
  glass: GLASS,
  bay: 1.5,
  sill: 0.1,
  head: 3.5,
  reveal: 0.06,
  mullion: { width: 0.06, depth: 0.1, surface: FRAME },
  endPier: 0.1,
};
/** Glazed rooms per level as [u0, u1, v0]; between them the floor is an open terrace. */
const ROOMS: [number, number, number][][] = [
  [
    [22, 40, 13],
    [52, 72, 12],
  ],
  [
    [3, 25, 11],
    [36, 74, 12],
  ],
  [
    [3, 19, 10],
    [30, 62, 11],
    [68, 74, 13],
  ],
  [
    [3, 25, 12],
    [33, 74, 11],
  ],
  [
    [3, 48, 11],
    [57, 74, 12],
  ],
];
/** Front edge of each floor slab, so the terraces step in and out behind the portico. */
const SLAB = [0.6, 7.6, 6.4, 7.8, 6.8];

function screen(b: Builder, f: Face, y0: number, y1: number, tiers: number) {
  const step = 0.55,
    n = Math.round(f.len / step),
    th = (y1 - y0) / tiers;
  for (let k = 0; k < tiers; k++) {
    const a = y0 + k * th + 0.06,
      c = y0 + (k + 1) * th - 0.06;
    for (let l = 0; l < 2; l++) {
      const s = l ? 2 : 1;
      for (let i = 0; i < n; i += s) {
        const o = (j: number) => 0.12 + (j % (2 * s) ? 0.3 : 0) + 0.12 * Math.sin(j * 0.7 + k * 1.9),
          e = Math.min(n, i + s),
          p = f.at((f.len * i) / n, o(i)),
          q = f.at((f.len * e) / n, o(e)),
          g = new Face(p, q),
          N: P3 = [g.n[0], 0, g.n[1]];
        b.lods[l].quad([p[0], a, p[1]], [q[0], a, q[1]], [q[0], c, q[1]], [p[0], c, p[1]], N, packSurface(i % (2 * s) ? SCREEN_B : SCREEN));
      }
    }
    for (const l of [2, 3])
      b.lods[l].quad(f.p(0, a, 0.3), f.p(f.len, a, 0.3), f.p(f.len, c, 0.3), f.p(0, c, 0.3), [f.n[0], 0, f.n[1]], packSurface(SCREEN));
  }
  b.barrier([f.a, f.b], y0, y1);
}

export default defineBuilding({
  id: 'cde-sde4',
  replaces: ['w628774809', 'w1151101064'],
  sources: [
    '.audit/dossiers/cde/sde4-01.jpg: thin roof on full-height round columns, deep soffit, screens standing in from the south-west corner, glass balustrades on stepped slabs',
    '.audit/dossiers/cde/sde4-02.jpg: road-level undercroft, 0.8 m concrete columns, beige panel and glass lobby, bollards',
    '.audit/dossiers/cde/sde4-03.jpg: ribbed west screen flush with the roof edge, raised sign at its top right, roof edge height',
    'designboom / Serie + Multiply section: storeys 5.3, 4.2, 4.3, 4.5, 5.4 m; 1,225 PV panels; 8 columns in 7 bays',
    'OSM w628774809: outline',
  ],
  guesses: [
    'where the glazed rooms and open terraces fall on each level',
    'east screen repeats the west one',
    'north wall openings',
    'the turf bank slope on the south',
    'stair positions between levels',
    'the plinth edge and retaining wall along the lane, set back to clear the mapped road',
  ],
  grades: [{ ring: F.rect(1, 52, 0.4, 31), y: L1 - 0.12, falloff: 8 }],
  paving: [F.rect(0, W, 0, D)],
  build(b: Builder, site: Site) {
    const g = (u: number, v: number) => {
      const p = F.at(u, v);
      return site.ground(p[0], p[1]);
    };
    // the entrance slab: a retaining plinth where the road falls away to the east
    b.prism(F.rect(0, 57, 0, D - 3.4), L1 - 5.5, L1, FAIR, { top: surf('paver', '#a9a49b') });
    b.prism(F.rect(57, W, 0, 24), L1 - 5.5, L1, FAIR, { top: surf('paver', '#a9a49b') });
    b.prism(F.rect(57, W, 24, D), L1 - 0.6, L1, FAIR, { top: surf('paver', '#a9a49b'), bottom: CONC });
    for (const v of [2.2, 5.4]) b.prism(F.rect(0.5, W - 0.5, v, v + 0.8), L1, L1 + 0.02, surf('paver', '#8a7866'), { reach: 'near', collide: false });

    // floors above
    for (let k = 1; k < 5; k++) {
      const s = F.rect(1.2, W - 1.2, SLAB[k], D - 1.2),
        // a void rises through the middle of the building
        hole = F.rect(k % 2 ? 26 : 22, k % 2 ? 35 : 29.5, 15, 23),
        stairwell = F.rect(46, 58, 8.8, 10.5);
      b.prism(s, Y[k] - 0.55, Y[k], CONC, { bottom: surf('render', '#a8a49b'), holes: [hole, stairwell] });
      const front = new Face(F.at(W - 1.2, SLAB[k]), F.at(1.2, SLAB[k]));
      b.railing([front.at(0, -0.12), front.at(front.len, -0.12)], Y[k], 1.1, FRAME, surf('glass', '#8fb0b0'));
      b.railing(hole, Y[k], 1.1, FRAME, surf('glass', '#8fb0b0'), true);
    }
    ROOMS.forEach((rooms, k) => {
      for (const [u0, u1, v0] of rooms)
        b.storeys(
          F.rect(u0, u1, v0, k ? D - 6 : 23),
          { y0: Y[k], floors: 1, floorH: H[k] - 0.55 },
          { ...GLAZED, head: H[k] - 0.75 },
        );
    });

    // lobby wall behind the undercroft: beige panels and glass, with the doors left open
    const lobby = new Face(F.at(20, 23.4), F.at(52, 23.4));
    for (let u = 0; u < lobby.len; u += 4) {
      const door = u === 8 || u === 20;
      lobby.bar(b, u, u + 4, L1 + 2.9, L1 + 4.7, 0, 0.1, PANEL);
      if (!door) {
        lobby.panel(b, u + 0.9, u + 4, L1 + 0.05, L1 + 2.9, 0.05, C.teal);
        lobby.bar(b, u, u + 0.9, L1, L1 + 2.9, 0, 0.12, PANEL);
      }
    }

    // round columns: seven 11 m bays along the portico, and thick ones under the north edge
    for (let i = 0; i < 8; i++) {
      const u = 0.9 + (i * (W - 1.8)) / 7,
        p = F.at(u, 0.9),
        q = F.at(u, D - 2.2),
        m = F.at(u, D - 13);
      b.column(p[0], p[1], 0.3, Math.min(L1, site.ground(p[0], p[1])) - 0.6, SOFFIT, FASCIA, 'always');
      const y0 = u > 57 ? g(u, D - 2.2) - 0.6 : L1;
      b.column(q[0], q[1], 0.4, y0, Y[1] - 0.5, FAIR);
      if (i % 2 === 0) b.column(m[0], m[1], 0.4, L1, Y[1] - 0.5, FAIR);
    }
    // pipes under the raw concrete soffit
    const pipe = new Face(F.at(4, D - 8), F.at(W - 4, D - 8));
    for (const [o, r] of [
      [0, 0.16],
      [0.6, 0.1],
      [2.4, 0.22],
      [3.4, 0.1],
    ])
      pipe.bar(b, 0, pipe.len, Y[1] - 1.2 - r, Y[1] - 1.2 + r, o, o + 2 * r, surf('metal', '#b9bcbc'), 'near');
    for (let u = 6; u < W - 4; u += 7.5) {
      const q = F.at(u, D - 7);
      b.box([q[0], Y[1] - 1.05, q[1]], [0.6, 0.5, 13], CONC, { yaw: F.yaw, reach: 'mid' });
    }
    for (let u = 8; u < 46; u += 2.6) {
      const q = F.at(u, D - 0.4);
      b.column(q[0], q[1], 0.075, L1, L1 + 0.95, C.steel, 'near');
      b.column(q[0], q[1], 0.08, L1 + 0.7, L1 + 0.8, surf('paint', '#e0a92c'), 'near');
    }

    // closed ends of the building, and the north wall: white panels with a few deep openings
    const west = new Face(F.at(0.5, 7), F.at(0.5, D - 0.5)),
      east = new Face(F.at(W - 0.5, D - 0.5), F.at(W - 0.5, 7)),
      north = new Face(F.at(0.5, D - 0.6), F.at(W - 0.5, D - 0.6));
    for (const f of [west, east]) screen(b, f, f === west ? L1 + 0.4 : Y[1] - 0.6, SOFFIT, f === west ? 6 : 5);
    for (let k = 1; k < 5; k++) {
      const y0 = Y[k] - 0.55,
        y1 = k < 4 ? Y[k + 1] - 0.55 : SOFFIT,
        open = [
          [8, 16],
          [31, 45],
          [58, 68],
        ].map(([a, c]) => [a + (k % 2) * 3, c + (k % 2) * 2]);
      let u = 0;
      for (const [a, c] of [...open, [north.len, north.len]]) {
        north.bar(b, u, a, y0, y1, -0.25, 0, FASCIA, 'always');
        b.barrier([north.at(u), north.at(a)], y0, y1);
        if (c > a) {
          north.bar(b, a, c, y0, Y[k] + 1.05, -0.25, 0, FASCIA, 'always');
          b.barrier([north.at(a), north.at(c)], y0, Y[k] + 1.05);
        }
        u = c;
      }
    }

    // the floating roof: outline from OSM without its stair notch, pale fascia, solar panels edge to edge
    const roof = F.rect(0, W, 0, D);
    b.prism(roof, SOFFIT, TOP, FASCIA, { bottom: surf('render', '#6d655b'), top: C.deck });
    for (let v = 1.4; v < D - 3; v += 3.55) {
      const cells = 14,
        cw = (W - 3) / cells;
      for (let i = 0; i < cells; i++) {
        const u = 1.5 + i * cw,
          P = (du: number, dv: number, y: number): P3 => {
            const p = F.at(u + du, v + dv);
            return [p[0], TOP + y, p[1]];
          };
        b.face([P(0, 0, 0.35), P(cw - 0.25, 0, 0.35), P(cw - 0.25, 3.2, 0.62), P(0, 3.2, 0.62)], [0, 1, 0], surf('solar', '#1f3150'), 'far');
      }
    }
    b.prism(F.rect(1.2, W - 1.2, 1.2, D - 1.2), TOP, TOP + 0.02, surf('solar', '#24344f'), { sides: false, collide: false, occlude: false });

    // west wall sign, top right in sde4-03
    west.text(b, 'Design and Environment', 3, SOFFIT - 1.7, 1.54, surf('sign', '#4d463e'), { out: 0.95, reach: 'far' });
    west.text(b, 'SDE4', 3, SOFFIT - 3.8, 1.54, surf('sign', '#4d463e'), { out: 0.95, reach: 'far' });
    const num = new Face(F.at(57.2, D - 1), F.at(57.2, 24));
    num.text(b, '1', 4, L1 - 3.4, 3.08, surf('paint', '#d9742a'), { out: 0.08 });

    // The bank north of Architecture Drive stands behind a tall plain concrete wall.
    const RETAIN: P2[] = [
        [-664.5, -48.9],
        [-659.3, -45.7],
        [-651.8, -41.1],
        [-644.3, -36.5],
        [-637.5, -32.3],
      ],
      behind = (p: P2) => site.ground(p[0] + 2.6, p[1] - 4.3);
    for (let i = 1; i < RETAIN.length; i++) {
      const f = new Face(RETAIN[i - 1], RETAIN[i]),
        g = site.ground(...RETAIN[i]),
        h = Math.max(behind(RETAIN[i - 1]), behind(RETAIN[i])) + 0.5 - g;
      b.prism(f.rect(-0.1, f.len + 0.1, -0.2, 0.2), g - 2, g + Math.max(1.2, Math.min(5.5, h)), CONC, { top: CONC, reach: 'far' });
    }

    // stairs: plaza to the bank, and one flight per level inside the void so every terrace can be reached
    for (let k = 0; k < 4; k++) {
      const u0 = k % 2 ? 46 : 58,
        u1 = k % 2 ? 57 : 47;
      b.stairs(F.at(u0, 9.6), F.at(u1, 9.6), 1.6, Y[k], Y[k + 1], CONC);
    }
    const foot: P2 = F.at(W + 9, 3.5),
      fy = site.ground(foot[0], foot[1]);
    b.stairs(foot, F.at(W, 3.5), 4, fy, L1, FAIR);
    railing(b, new Face(F.at(W, 5.6), F.at(W, 24)), 0, 18.4, L1, 'rails', C.steel);
  },
});
