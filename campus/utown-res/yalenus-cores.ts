import { clean, defineBuilding, surf, type Builder, type P2, type Site } from '../../bake/builder.ts';
import { clap, eavesRoof, faces, grid, NC, NUSC, SAGA, storeys, type Side } from './college-walls.ts';
import { groundRange, PAL, Wall, type Axes } from './kit.ts';

/**
 * The low buildings of NUS College (built 2015 as Yale-NUS College): West Core with its square Oculus, East Core, the court
 * between them, and the three-storey ranges that tie the Cendana, Elm and Saga towers together.
 */
type Rect = readonly [u0: number, u1: number, v0: number, v1: number];
interface Low {
  id: string;
  A: Axes;
  r: Rect;
  /** First floor level, storey height and storeys. */
  ff: number;
  fh: number;
  rows: Partial<Record<Side, string[]>>;
  skip?: string;
  /** Flat roof surface, or a pitched one: rise, hip and direction. */
  flat?: 'lawn' | 'deck' | 'trellis';
  pitch?: { r?: Rect; rise: number; hip: number; along?: 'u' | 'v'; plum?: boolean };
  bay?: number;
}

const LOW: Low[] = [
  // Cendana's dining hall and studios, on the road.
  {
    id: 'w732229037',
    A: NUSC,
    r: [-24.8, 14.8, 86, 122.6],
    ff: 14,
    fh: 3.6,
    skip: 'E',
    flat: 'trellis',
    pitch: { r: [-13, 14.4, 86, 112], rise: 5.6, hip: 11 },
    rows: { W: ['idrrl-', 'blffsf', 'oo-sss'], N: ['p', 's', 'o'], S: ['w', 's', 's'] },
  },
  { id: 'w732229037', A: NUSC, r: [-24.8, -11, 80.1, 86], ff: 14, fh: 3.6, skip: 'NS', flat: 'deck', rows: { W: ['t', 'f', 's'], E: ['w', 's', 's'] } },
  { id: 'w732229037', A: NUSC, r: [14.8, 23.2, 115.8, 122.8], ff: 14, fh: 3.6, skip: 'EW', flat: 'deck', rows: { N: ['p', 's', 's'] } },
  // Cendana's court ranges.
  { id: 'w732229052', A: NUSC, r: [0.7, 46.6, 60, 70.6], ff: 10.4, fh: 3.6, flat: 'lawn', rows: { S: ['w', 's', 's'], N: ['w', 's', 's'] } },
  { id: 'w732229051', A: NUSC, r: [26.4, 37.6, 70.6, 98], ff: 10.4, fh: 3.6, skip: 'NS', flat: 'lawn', rows: { W: ['w', 's', 's'], E: ['w', 's', 's'] } },
  // Elm: link to the East Core, north range, road range, dining hall and east range.
  { id: 'w732229035', A: NUSC, r: [44.7, 52.7, -62.8, -47.4], ff: 8, fh: 3.8, skip: 'NS', flat: 'lawn', rows: { W: ['w', 's'], E: ['w', 's'] } },
  { id: 'w732229043', A: NUSC, r: [-1.2, 35.4, -80.8, -63], ff: 7, fh: 3.6, flat: 'trellis', rows: { N: ['w', 's', 's'], S: ['w', 's', 's'], W: ['c', 's', 's'] } },
  { id: 'w732229044', A: NUSC, r: [-25.4, -13.6, -92, -65.4], ff: 5, fh: 3.6, bay: 5.6, flat: 'deck', rows: { W: ['p', 'p', 'p'], E: ['w', 's', 's'], S: ['c', 's', 's'], N: ['w', 's', 's'] } },
  { id: 'w732229044', A: NUSC, r: [-23.6, -11.6, -113.3, -92], ff: 5, fh: 5.2, skip: 'N', flat: 'lawn', rows: { W: ['ccr'], E: ['w'] } },
  { id: 'w732229045', A: NUSC, r: [-5.6, 22.4, -113.6, -83], ff: 7.4, fh: 3.7, flat: 'deck', pitch: { rise: 5.6, hip: 12 }, rows: { W: ['w', 'w', '-'], E: ['w', 'w', '-'], S: ['w', 'w', '-'], N: ['w', 'w', '-'] } },
  { id: 'w732229045', A: NUSC, r: [-24, 0, -126, -113.5], ff: 5.2, fh: 3.8, flat: 'trellis', rows: { W: ['ri', '-c', 'ss'], S: ['w', 's', 's'], E: ['c', 's', 's'] } },
  { id: 'w732229045', A: NUSC, r: [0, 18.2, -133.4, -113.5], ff: 6.6, fh: 3.6, skip: 'W', flat: 'trellis', rows: { S: ['w', 's', 's'], E: ['w', 's', 's'] } },
  { id: 'w732229047', A: NUSC, r: [40.8, 55.5, -142.3, -82.5], ff: 12.4, fh: 3.6, flat: 'deck', pitch: { rise: 2.8, hip: 4, plum: true }, rows: { E: ['wwwraa', 's', 'gsssgs'], W: ['w', 's', 's'], N: ['c', 's', 's'], S: ['c', 's', 's'] } },
  // Saga: road range over an arcade, dining hall, and the links between the towers.
  { id: 'w732229042', A: SAGA, r: [-41.4, -27.4, -164.6, -135.4], ff: 5.9, fh: 4, bay: 5.8, flat: 'deck', pitch: { rise: 3, hip: 5, plum: true }, rows: { W: ['a', 'w', 'gsss'], N: ['a', 'w', 'g'], E: ['a', 's', 's'], S: ['c', 's', 's'] } },
  { id: 'w732229046', A: SAGA, r: [-26, 5.2, -155.6, -134], ff: 6.2, fh: 3.8, flat: 'deck', pitch: { r: [-26, 0, -155.6, -134], rise: 4.6, hip: 9 }, rows: { N: ['w', 'w', 's'], S: ['w', 'w', 's'], E: ['c', 's', 's'] } },
  { id: 'w732229046', A: SAGA, r: [5.2, 20.2, -146.7, -134], ff: 8, fh: 3.6, skip: 'W', flat: 'lawn', rows: { N: ['w', 's'], S: ['w', 's'], E: ['c', 's'] } },
  { id: 'w732229039', A: SAGA, r: [-17.7, 9.6, -189.8, -179.2], ff: 7, fh: 3.6, skip: 'EW', flat: 'deck', rows: { S: ['v', 'c', 's'], N: ['w', 's', 's'] } },
  { id: 'w732229038', A: SAGA, r: [20, 30.4, -163.1, -147.5], ff: 11.4, fh: 3.6, skip: 'S', bay: 4.8, flat: 'deck', rows: { E: ['wwr', 's', 's'], W: ['w', 's', 's'], N: ['c', 's', 's'] } },
];

function lowBlock(b: Builder, site: Site, d: Low) {
  const ring = d.A.rect(...d.r),
    floors = Object.values(d.rows)[0].length,
    top = d.ff + floors * d.fh,
    g = groundRange(site, ring);
  b.prism(ring, Math.min(g.min, d.ff) - 1.2, top, NC.wall, { top: d.flat === 'lawn' ? NC.lawn : NC.deck, reach: 'always' });
  faces(b, d.A, ring, (w, side) => {
    if (d.skip?.includes(side)) return;
    storeys(b, w, d.ff, d.fh, d.bay ?? 6.4, d.rows[side] ?? Array.from({ length: floors }, () => 'c'));
    if (side === 'W') w.quad(0, w.L, g.min - 0.6, d.ff - 0.2, 0.05, NC.stone, 'far');
    if (d.pitch && !d.pitch.r) return;
    // Mesh rail along the roof garden.
    w.quad(0.2, w.L - 0.2, top + 0.1, top + 1.15, -0.3, NC.railMesh, 'mid');
    w.box(0.2, w.L - 0.2, top + 1.12, top + 1.2, -0.34, -0.26, NC.rail, 'mid');
  });
  const [u0, u1, v0, v1] = d.r;
  if (d.flat === 'trellis') {
    // A pale slatted sun roof on thin posts covers the terrace.
    b.prism(d.A.rect(u0 + 0.6, u1 - 0.6, v0 + 0.6, v1 - 0.6), top + 2.3, top + 2.5, NC.band, { top: NC.terrace, bottom: NC.terrace, reach: 'far', collide: false });
    for (const u of [u0 + 0.9, (u0 + u1) / 2, u1 - 0.9])
      for (const v of [v0 + 0.9, v1 - 0.9]) {
        const p = d.A.at(u, v);
        b.column(p[0], p[1], 0.12, top, top + 2.35, NC.band, 'mid');
      }
  }
  if (d.pitch) {
    const [a, z, c, e] = d.pitch.r ?? d.r,
      up = d.pitch.r ? 2.8 : 0.5;
    if (d.pitch.r) b.prism(d.A.rect(a + 1, z - 1, c + 1, e - 1), top, top + up, NC.wall, { reach: 'always' });
    else b.prism(ring, top, top + up, NC.wall, { reach: 'always', collide: false });
    eavesRoof(b, d.A, [a - 1.7, z + 1.7, c - 1.7, e + 1.7], top + up + 0.3, d.pitch.rise, d.pitch.hip, d.pitch.plum ? NC.plum : NC.slate, d.pitch.along);
  }
}

/** Two storeys of steel window between raised piers, crossed by deep metal shelves, with a pierced panel at the foot. */
function steelWindow(w: Wall, x0: number, x1: number, y0: number, y1: number, shelves: number, lattice = false) {
  w.quad(x0, x1, y0, y1, 0.03, NC.glass, 'far');
  for (const x of [x0, x0 + (x1 - x0) * 0.28, x1 - (x1 - x0) * 0.28, x1]) w.box(x - 0.05, x + 0.05, y0, y1, 0, 0.16, NC.steel, 'mid');
  for (let i = 0; i <= shelves; i++) {
    const y = y0 + ((y1 - y0) * (i + 0.6)) / (shelves + 0.6);
    w.shelf(x0 - 0.15, x1 + 0.15, y - 0.09, y, 0, 0.5, NC.steel, 'mid');
  }
  if (lattice) w.quad(x0, x1, y0, y0 + 1, 0.18, NC.mesh, 'mid');
}
/** A long elevation cut into bays by raised piers under the eaves. */
function bays(w: Wall, y0: number, y1: number, width: number, draw: (a: number, z: number, i: number) => void) {
  const n = Math.max(1, Math.round(w.L / width)),
    s = (w.L - 0.6) / n;
  for (let i = 0; i <= n; i++) w.box(i * s, i * s + 0.6, y0, y1, 0, 0.26, NC.band, 'far');
  for (let i = 0; i < n; i++) draw(i * s + 0.6, (i + 1) * s, i);
}

const FLOOR = 5.2,
  WEST = 6.6,
  EAST = 7.6,
  TALL = 4;
/** Middle of the Oculus. */
const O: P2 = [-12.8, -49.6];

function westCore(b: Builder) {
  const A = NUSC,
    top = WEST + 3 * TALL;
  const body = A.ring([[-28.4, -34], [1.4, -34], [1.4, 52.4], [-25, 52.4], [-25, 20], [-28.4, 20]]);
  b.prism(body, 3.6, top, NC.wall, { top: NC.deck, reach: 'always' });
  faces(b, A, body, (w, side, [, v]) => {
    if (w.L < 5) return;
    w.box(0, w.L, top - 0.4, top, 0, 0.3, NC.band, 'far');
    if (side === 'W') {
      const south = v < 0 || w.L > 40,
        hall = south ? 29 : 0;
      w.quad(0, w.L, 3.8, WEST + 0.5, 0.08, NC.stone, 'far');
      // Studios: clapboard below, steel windows above, an open gallery under the eaves at the north end.
      const part = (x0: number, x1: number) => {
        const p0 = w.at(x0, 0, 0),
          p1 = w.at(x1, 0, 0);
        return new Wall(b, [p0[0], p0[2]], [p1[0], p1[2]]);
      };
      bays(part(0, w.L - hall), WEST + 0.5, top, 6.6, (a, z, i) => {
        const f = part(0, w.L - hall);
        clap(f, a, z, WEST + 0.6, WEST + TALL - 0.5);
        f.shelf(a, z, WEST + TALL - 0.4, WEST + TALL, 0, 0.32, NC.band, 'far');
        const c = a + (z - a) * (i % 2 ? 0.34 : 0.66);
        steelWindow(f, c - 1.35, c + 1.35, WEST + TALL + 0.3, top - 0.9, 5);
        clap(f, i % 2 ? c + 1.8 : a, i % 2 ? z : c - 1.8, WEST + TALL + 0.3, top - 0.9);
      });
      if (!south) return;
      // Performance hall: pairs of slim windows set in projecting grey boxes, clapboard between.
      const h = part(w.L - hall, w.L);
      bays(h, WEST + 0.5, top, 7.2, (a, z) => {
        clap(h, a, z, WEST + 0.6, top - 0.5);
        for (const t of [0.27, 0.73]) {
          const c = a + (z - a) * t;
          h.box(c - 0.62, c - 0.5, WEST + 2, top - 0.7, 0, 0.42, NC.hood, 'mid');
          h.box(c + 0.5, c + 0.62, WEST + 2, top - 0.7, 0, 0.42, NC.hood, 'mid');
          h.quad(c - 0.5, c + 0.5, WEST + 2, top - 0.7, 0.05, NC.glass, 'far');
          for (let k = 0; k <= 4; k++) h.shelf(c - 0.62, c + 0.62, WEST + 2 + k * 2.2, WEST + 2.09 + k * 2.2, 0, 0.42, NC.hood, 'mid');
        }
      });
    }
    if (side === 'E')
      bays(w, 5, top, 4.1, (a, z) => {
        w.quad(a + 0.15, z - 0.15, WEST, WEST + TALL - 0.9, 0.03, PAL.darkGlass, 'far');
        w.quad(a + 0.25, z - 0.25, WEST + TALL + 0.8, WEST + 2 * TALL - 0.8, 0.03, PAL.darkGlass, 'far');
        for (const t of [0.33, 0.67]) w.quad(a + (z - a) * t - 0.05, a + (z - a) * t + 0.05, WEST + TALL + 0.8, WEST + 2 * TALL - 0.8, 0.06, NC.band, 'near');
        w.shelf(a, z, WEST + 2 * TALL - 0.3, WEST + 2 * TALL + 0.2, 0, 0.35, NC.band, 'far');
        clap(w, a, z, WEST + 2 * TALL + 0.3, top - 0.5);
        w.quad(a + (z - a) * 0.4, a + (z - a) * 0.62, WEST + 2 * TALL + 0.9, WEST + 2 * TALL + 2.3, 0.03, NC.dark, 'mid');
      });
    if (side === 'N') storeys(b, w, 10.8, 3.9, 6, ['w', 's']);
  });
  // The colonnade on the court: white posts from the lawn, a planted terrace, thinner posts on to the eaves.
  for (const [v0, v1] of [[-34, -9], [-9, 19.4], [19.4, 50]] as const) {
    const out = v0 === -9 ? 5.6 : 4.4;
    b.prism(A.rect(1.4, out, v0, v1), WEST + TALL - 0.35, WEST + TALL + 0.1, NC.band, { top: NC.stone, bottom: NC.band, reach: 'far', collide: false });
    b.prism(A.rect(1.4, out - 0.3, v0, v1), 3.6, WEST, PAL.ynTerracotta, { reach: 'mid' });
    b.floor(A.rect(1.4, out - 0.3, v0, v1), WEST);
    const f = new Wall(b, A.at(out, v0), A.at(out, v1)),
      n = Math.round((v1 - v0) / 4.1);
    f.quad(0, f.L, WEST + TALL - 1.5, WEST + TALL - 0.35, -0.3, NC.mesh, 'mid');
    f.quad(0, f.L, WEST + TALL + 0.1, WEST + TALL + 1.1, -0.1, NC.railMesh, 'mid');
    f.box(0, f.L, WEST + TALL + 1.08, WEST + TALL + 1.18, -0.15, -0.05, NC.rail, 'mid');
    for (let i = 0; i <= n; i++) {
      const v = v0 + ((v1 - v0) * i) / n,
        p = A.at(out - 0.25, v),
        q = A.at(2.6, v);
      b.column(p[0], p[1], 0.2, 4, WEST + TALL, NC.band, 'far');
      b.column(q[0], q[1], 0.14, WEST + TALL, top + 0.4, NC.band, 'mid');
    }
  }
  eavesRoof(b, A, [-32, 4.6, -35.4, 21.5], top + 0.9, 3.4, 0);
  eavesRoof(b, A, [-28.4, 3.4, 20.5, 55], top + 0.2, 3, 0);
  b.prism(A.rect(-27.6, 0.6, -33, 20), top, top + 0.7, NC.steel, { reach: 'far', collide: false });
  // Solar and louvre panel on the slope.
  for (const [u0, u1] of [[-19, -14.4], [-13.4, -5]] as const) {
    const y = (u: number) => top + 0.95 + 3.4 * (1 - Math.abs(u + 13.7) / 18.3);
    const c = [A.at(u0, 2), A.at(u1, 2), A.at(u1, 17), A.at(u0, 17)];
    b.face(c.map((p, i): [number, number, number] => [p[0], y(i === 1 || i === 2 ? u1 : u0) + 0.05, p[1]]), [0, 1, 0], PAL.pv, 'far');
  }
}

/** The arrival court: a square roof with a square hole, held on white columns over a round forecourt, a gallery ringing it. */
function oculus(b: Builder) {
  const A = NUSC,
    eave = 17.4,
    out: Rect = [-31, 5.6, -65.6, -34.4],
    hole: Rect = [-18, -9.6, -54, -45.2];
  const P = (u: number, v: number, y: number): [number, number, number] => {
      const p = A.at(u, v);
      return [p[0], y, p[1]];
    },
    c = (r: Rect, y: number) => [P(r[0], r[2], y), P(r[1], r[2], y), P(r[1], r[3], y), P(r[0], r[3], y)];
  // Slate slopes rise from the eaves to the lip of the hole; the timber ceiling below is gridded.
  const o = c(out, eave),
    h = c(hole, eave + 2.4);
  [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([u, v], i) => {
    const j = (i + 1) % 4,
      run = u ? 11 : 9,
      l = Math.hypot(run, 2.4),
      n = A.at((u * 2.4) / l, (v * 2.4) / l),
      z = A.at(0, 0);
    b.face([o[i], o[j], h[j], h[i]], [n[0] - z[0], run / l, n[1] - z[1]], NC.plum, 'always');
  });
  b.prism(A.rect(...out), eave - 0.45, eave, NC.steel, { holes: [A.rect(...hole)], top: false, bottom: NC.soffit, reach: 'always', collide: false });
  b.prism(A.rect(hole[0] - 0.25, hole[1] + 0.25, hole[2] - 0.25, hole[3] + 0.25), eave - 0.5, eave + 2.5, NC.band, { holes: [A.rect(...hole)], reach: 'far', collide: false });
  for (let i = 1; i < 7; i++) b.prism(A.rect(hole[0], hole[1], hole[2] + i * 1.25, hole[2] + i * 1.25 + 0.1), eave + 2.1, eave + 2.35, NC.hood, { reach: 'mid', collide: false, occlude: false });
  const line = (r: Rect) => {
    b.prism(A.rect(...r), eave - 0.5, eave - 0.44, NC.soffitLine, { reach: 'mid', collide: false, occlude: false, top: false, bottom: NC.soffitLine });
  };
  for (let u = out[0] + 1.3; u < out[1]; u += 1.3) {
    const cut = u > hole[0] && u < hole[1];
    line([u, u + 0.07, out[2], cut ? hole[2] : out[3]]);
    if (cut) line([u, u + 0.07, hole[3], out[3]]);
  }
  for (let v = out[2] + 1.3; v < out[3]; v += 1.3) {
    const cut = v > hole[2] && v < hole[3];
    line([out[0], cut ? hole[0] : out[1], v, v + 0.07]);
    if (cut) line([hole[1], out[1], v, v + 0.07]);
  }
  for (const [u, v] of [[-20.5, -58.6], [-20.5, -40.6], [-15, -62.6], [-15, -37.4], [-3, -61.6], [-3, -38.4], [3.2, -56], [3.2, -43.2]]) {
    const p = A.at(u, v);
    b.column(p[0], p[1], 0.34, FLOOR - 0.6, eave - 0.45, NC.band, 'far');
  }
  // Ring gallery, open to the road on the west.
  const DECK = FLOOR + 4.3,
    R0 = 13.2,
    R1 = 15.9,
    // Both ends run in behind the mesh screens by the road
    from = -2.34,
    to = 2.34,
    N = 22,
    at = (r: number, a: number): P2 => A.at(O[0] + 1.6 + r * Math.cos(a), O[1] + r * Math.sin(a));
  for (let i = 0; i < N; i++) {
    const a = from + ((to - from) * i) / N,
      z = from + ((to - from) * (i + 1)) / N,
      ring = clean([at(R0, a), at(R1, a), at(R1, z), at(R0, z)]);
    b.prism(ring, DECK - 0.55, DECK, NC.band, { bottom: NC.band, top: PAL.ynTerracotta, reach: 'far', collide: false });
    b.floor(ring, DECK);
    for (const [r, l, q] of [[R0, a, z], [R1, z, a]] as const) {
      const w = new Wall(b, at(r, l), at(r, q));
      // Inner face looks to the pool, outer face to the garden; both carry a rail, the inner one a mesh drape as well.
      for (const s of [w, new Wall(b, at(r, q), at(r, l))]) {
        for (let k = 0; k < 4; k++) s.quad(0, s.L, DECK + 0.12 + k * 0.23, DECK + 0.16 + k * 0.23, 0, NC.rail, 'mid');
        if (r === R0) grid(s, 0.05, s.L - 0.05, DECK - 2, DECK - 0.55, 0);
      }
      w.box(0, w.L, DECK + 1.04, DECK + 1.1, -0.03, 0.03, NC.rail, 'far');
      for (const x of [0, w.L / 2]) w.box(x, x + 0.05, DECK, DECK + 1.04, -0.03, 0.03, NC.rail, 'mid');
    }
    // One ring of slim columns under the inner edge
    if (i) {
      const p = at(R0 + 0.35, a);
      b.column(p[0], p[1], 0.17, FLOOR - 0.5, DECK - 0.5, NC.band, 'far');
    }
    // Rooms behind the northern arc, glazed on both floors.
    if (a > 0.75) {
      const w = new Wall(b, at(R1 + 0.1, z), at(R1 + 0.1, a));
      for (const [y0, y1] of [[FLOOR, DECK - 0.6], [DECK, DECK + 3.6]] as const) {
        w.quad(0, w.L, y0, y1, 0, NC.glass, 'far');
        for (const x of [0, w.L / 2]) w.box(x, x + 0.1, y0, y1, 0, 0.08, NC.steel, 'mid');
        w.box(0, w.L, y0 + 2.5, y0 + 2.6, 0, 0.08, NC.steel, 'mid');
      }
      w.box(0, w.L, DECK + 3.6, DECK + 4.4, -0.3, 0.2, NC.band, 'far');
    }
  }
  // Mesh screens either side of the way in from the road, clear of the footpath along it.
  for (const [v0, v1] of [[-61.4, -60.4], [-38.8, -37.8]] as const) {
    b.prism(A.rect(-26.6, -21.4, v0, v1), FLOOR - 0.8, FLOOR + 8.6, NC.wall, { reach: 'far' });
    faces(b, A, A.rect(-26.6, -21.4, v0, v1), (w) => {
      if (w.L < 3) return;
      const n = Math.round(w.L / 2.4);
      w.quad(0.1, w.L - 0.1, FLOOR + 0.2, FLOOR + 8.4, 0.1, NC.mesh, 'far');
      for (let i = 0; i <= n; i++) w.box((i * (w.L - 0.12)) / n, (i * (w.L - 0.12)) / n + 0.12, FLOOR, FLOOR + 8.6, 0.08, 0.2, NC.rail, 'mid');
      for (let k = 0; k <= 4; k++) w.box(0, w.L, FLOOR + 0.2 + k * 2, FLOOR + 0.3 + k * 2, 0.08, 0.2, NC.rail, 'mid');
    });
  }
  // One dark drive under the whole roof, from the road to the ring
  b.prism(clean([...Array.from({ length: 25 }, (_, i) => at(R1 - 0.2, from + ((to - from) * i) / 24)), A.at(-31.6, -38.9), A.at(-31.6, -60.3)]), FLOOR - 0.4, FLOOR + 0.05, DRIVE, { reach: 'far', collide: false, occlude: false });
  // The pool: a drum of black stone brimming with water.
  const disc = (r: number): P2[] => Array.from({ length: 36 }, (_, i): P2 => A.at(O[0] + r * Math.cos((i * Math.PI) / 18), O[1] + r * Math.sin((i * Math.PI) / 18)));
  b.prism(disc(5.4), FLOOR - 0.3, FLOOR + 0.14, PAL.voidDark, { reach: 'mid' });
  b.prism(disc(5.7), FLOOR + 0.14, FLOOR + 0.62, PAL.voidDark, { top: PAL.voidDark, bottom: PAL.voidDark, reach: 'far' });
  b.prism(disc(5.35), FLOOR + 0.6, FLOOR + 0.64, PAL.voidDark, { top: surfWater, reach: 'far', collide: false });
}
const surfWater = surf('water', '#0f1416');
const DRIVE = surf('concrete', '#5d5c5a');

function eastCore(b: Builder, site: Site) {
  const A = NUSC,
    top = EAST + 3 * TALL + 0.6;
  const body = A.ring([[36, -47.3], [61.8, -47.3], [61.8, 32], [64, 32], [64, 58.4], [40.6, 58.4], [40.6, 28.2], [36, 28.2]]);
  b.prism(body, 5.4, top, NC.wall, { top: NC.deck, reach: 'always' });
  faces(b, A, body, (w, side) => {
    if (w.L < 5) return;
    w.box(0, w.L, top - 0.4, top, 0, 0.3, NC.band, 'far');
    if (side === 'W')
      bays(w, 6, top, 6, (a, z) => {
        w.quad(a + 0.4, z - 0.4, EAST + 0.2, EAST + TALL - 1, 0.03, PAL.darkGlass, 'far');
        w.shelf(a, z, EAST + TALL - 0.4, EAST + TALL + 0.1, 0, 0.34, NC.band, 'far');
        for (const t of [0.3, 0.7]) steelWindow(w, a + (z - a) * t - 0.95, a + (z - a) * t + 0.95, EAST + TALL + 0.5, top - 0.9, 5, true);
      });
    else if (side === 'E')
      bays(w, 9, top, 5.4, (a, z) => {
        clap(w, a, z, 10.4, EAST + 2 * TALL - 0.6);
        w.quad(a + 0.4, z - 0.4, EAST + TALL + 1.4, EAST + 2 * TALL - 0.7, 0.03, NC.louvre, 'far');
        w.shelf(a, z, EAST + 2 * TALL - 0.4, EAST + 2 * TALL + 0.1, 0, 0.34, NC.band, 'far');
        w.quad(a + 0.3, z - 0.3, EAST + 2 * TALL + 1, top - 0.7, 0.03, PAL.darkGlass, 'far');
        w.quad(a, z, EAST + 2 * TALL + 0.1, EAST + 2 * TALL + 1.1, 0.12, NC.mesh, 'mid');
      });
    else bays(w, 7, top, 6.4, (a, z) => clap(w, a, z, 9, top - 0.5));
  });
  eavesRoof(b, A, [32.4, 65, -50, 29.4], top + 0.9, 3.4, 0);
  eavesRoof(b, A, [37.6, 66.6, 28.6, 50], top + 0.2, 3, 0);
  b.prism(A.rect(37, 61, -46, 28), top, top + 0.7, NC.steel, { reach: 'far', collide: false });
  // Two green-roofed studios step down to the walk on the east.
  for (const [v0, v1] of [[-27, 9], [15, 25.6]] as const) {
    const ring = A.rect(61.8, 73, v0, v1);
    b.prism(ring, groundRange(site, ring).min - 1, 14.8, NC.wall, { top: NC.lawn, reach: 'always' });
    faces(b, A, ring, (w, side) => side !== 'W' && storeys(b, w, 11, 3.8, 5.4, [side === 'E' ? 'w' : 'c']));
  }
  // Glass canopy over the path along the court.
  const c = [A.at(27.6, -30), A.at(35.8, -30), A.at(35.8, 28), A.at(27.6, 28)];
  b.face(c.map((p, i): [number, number, number] => [p[0], i === 0 || i === 3 ? EAST + 6.4 : EAST + 6.9, p[1]]), [0, 1, 0], PAL.ynCanopyGlass, 'far');
  b.face([...c].reverse().map((p, i): [number, number, number] => [p[0], i === 0 || i === 3 ? EAST + 6.38 : EAST + 6.88, p[1]]), [0, -1, 0], PAL.ynCanopyGlass, 'far');
  for (let v = -29; v <= 28; v += 5.7) {
    const p = A.at(28.6, v);
    b.column(p[0], p[1], 0.11, 4.5, EAST + 6.4, NC.band, 'mid');
    const q = A.rect(27.6, 36, v - 0.06, v + 0.06);
    b.prism(q, EAST + 6.15, EAST + 6.33, NC.band, { reach: 'mid', collide: false, occlude: false });
  }
  // Flat-roofed range on to Cendana, its roof covered by panels.
  lowBlock(b, site, { id: '', A, r: [46.6, 62, 58.4, 106.6], ff: 10.8, fh: 3.6, skip: 'S', flat: 'trellis', rows: { E: ['w', 's', 's'], W: ['w', 's', 's'], N: ['c', 's', 's'] } });
}

function court(b: Builder, site: Site) {
  // Three shallow ponds step down beside the West Core.
  for (const pts of [
    [[-471.2, -1158], [-464.5, -1157], [-462.7, -1175], [-469.5, -1176]],
    [[-469.5, -1176], [-462.7, -1175], [-460.9, -1193], [-468, -1194]],
    [[-468, -1194], [-460.9, -1193], [-459, -1212], [-466.5, -1213]],
  ] as P2[][]) {
    const g = groundRange(site, pts);
    b.prism(clean(pts), g.min - 0.5, g.mid + 0.14, PAL.plinth, { top: PAL.ynWater, reach: 'far', collide: false });
  }
  b.planting(clean([[-464.5, -1158], [-461.6, -1158], [-456.5, -1210], [-459.5, -1210]]), { size: 0.72, density: 1.3 });
  const deck = clean([[-463.5, -1172], [-458.2, -1171.2], [-457.5, -1176.2], [-462.8, -1177]]),
    dg = groundRange(site, deck);
  b.prism(deck, dg.min - 0.4, dg.mid + 0.24, PAL.ynSoffitBeam, { reach: 'mid' });
  for (let i = 0; i < 40; i++) {
    const t = i / 39,
      x = -459.5 + Math.sin(t * Math.PI * 1.4) * 3.8 + t * 2.5,
      z = -1156 - t * 62;
    b.box([x, site.ground(x, z) + 0.02, z], [1.7, 0.1, 1], PAL.stepStone, { yaw: 0.15, reach: 'near' });
  }
  b.tree({ x: -454, z: -1208, radius: 10.5, species: 'raintree' });
  b.tree({ x: -458, z: -1152, radius: 6.5, species: 'broadleaf' });
}

export default defineBuilding({
  id: 'yalenus-cores',
  replaces: ['w732229049', 'w732229050', ...new Set(LOW.map((d) => d.id))],
  sources: [
    'KartaView 1872626137, 1872626345, 1872626553 (Cendana on the road), 1872626697, 1872626665 (West Core studios and performance hall), 1872626793 (Oculus), 1872627049, 1872626969 (Elm on the road and its dock), 1872627385 (Saga arcade), 1872627817 (east range of Elm)',
    'private references ynarch-15, -17, -27, -40, -44, am-01, am-02, yalenus-westcore-01 and -02, yalenus-courtyard-01, yalenus-facade-01: Oculus ceiling, ring gallery and pool, both sides of the court, roofs from above',
    'Esri aerial: two staggered roof sheets on each core, the square roof with its hole, green roofs and roof trellises',
    'OSM outlines and storey counts',
  ],
  guesses: [
    'floor levels, taken from the road views and the terrain; storey heights 3.6 m in the ranges and 4 m in the cores',
    'courtyard faces of the dining halls, which no open photo shows: plain wide windows',
    'radius of the ring gallery (15 m) and the number of its posts',
    'ponds, stepping stones and deck in the court placed from one oblique photo',
  ],
  grades: [{ ring: NUSC.rect(-31, 2, -65, -35), y: FLOOR - 0.02, falloff: 3 }],
  clearTrees: [NUSC.rect(-31, 5, -65, -34)],
  build(b, site) {
    westCore(b);
    oculus(b);
    eastCore(b, site);
    court(b, site);
    for (const d of LOW) lowBlock(b, site, d);
  },
});
