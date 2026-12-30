import { clean, defineBuilding, triangulate, type Builder, type P2, type P3, type Ring, surf } from '../../bake/builder.ts';
import { blade, facet, openGlazing, Plane } from '../parts.ts';
import { PAL } from './kit.ts';

/**
 * Centre for Life Sciences, with the Brenner Centre for Molecular Medicine at its north-west end, all one outline on the map.
 *
 * The long front is blue glass with thin blades under a pale band that leans back and is pierced by round holes. The Brenner
 * wing ends in a rounded glass tower beside a tall pale fin. The east end stands over a drop-off with a wide metal canopy.
 *
 * Solved on the July 2022 street photo (cels 01) from (529, 203.6). Its true heading is 278 degrees: with that, the corners
 * of the mapped outline fall on the picture to about a degree. Heights follow from it and hold to about 1.5 m.
 */
const T: P2 = [-0.944, -0.33],
  IN: P2 = [-0.33, 0.944];
/** `s` along the long front, west positive, from the foot of the camera; `d` into the building. */
const at = (s: number, d: number): P2 => [517.8 + T[0] * s + IN[0] * d, 235.7 + T[1] * s + IN[1] * d];
const FRONT = new Plane(at(-31.2, 0), at(55, 0)),
  /** Position on FRONT of a given `s`. */
  U = (s: number) => s + 31.2;

const TOP = 57,
  BAND = 50.5,
  DECK = 52.6,
  SILL = 37.4,
  FLOOR = 33.9, // drop-off
  SOFFIT = 38.9,
  LOBBY = 35;

const S = {
  glass: surf('glass', '#35597A'),
  glassDark: surf('glass', '#26364A'),
  mullion: surf('metal', '#5E6B78'),
  blade: surf('metal', '#A9B4BC'),
  ledge: surf('metal', '#59626C'),
  pale: surf('metal', '#B5B8BB'),
  joint: surf('metal', '#8D9195'),
  beam: surf('metal', '#C9CDCF'),
  dark: surf('metal', '#2C3036'),
  plinth: surf('metal', '#4A4541'),
  shade: surf('metal', '#8F969C'),
  lattice: surf('metal', '#C3C9CC'),
  tilt: surf('glass', '#2B3550'),
  plank: surf('timber', '#A79C74'),
  soffit: surf('metal', '#A39C9C'),
  soffitLine: surf('metal', '#6F6D6A'),
  rim: surf('metal', '#C2C2C0'),
  column: surf('metal', '#9E9FA3'),
  lamp: surf('sign', '#F4E8C8'),
  stone: surf('render', '#A89C94'),
  post: surf('metal', '#CFD2D2'),
  step: surf('render', '#BDB3A6'),
  magenta: surf('paint', '#C2185B'),
  yellow: surf('paint', '#D9A02E'),
  floor: surf('paver', '#B9B4AA'),
  hall: surf('render', '#D6D3CB'),
  day: surf('glass', '#A9C4BE'),
  steel: surf('metal', '#A9AEB2'),
  sign: surf('sign', '#4B4B50'),
};

/** Main block, and the same without its drop-off corner. */
const MAIN = clean([[465.79, 217.59], [521.32, 237.01], [547.28, 246.1], [531.75, 289.97], [520.27, 294.6], [512.2, 291.76], [511.18, 294.56], [510.41, 296.69], [506.83, 295.64], [510.86, 282.95], [498.47, 278.33], [503.69, 263.41], [493.24, 259.68], [490.86, 266.53], [477.87, 261.76], [480.26, 255.35], [426.24, 235.64], [436.67, 204.29]]);
const LOW = clean([[465.79, 217.59], at(2, 0), at(2, 13), at(-3, 13), at(-3, 18), at(-30, 18), at(-30, 13), at(-31.2, 13), [531.75, 289.97], ...MAIN.slice(4)]);
/** Curved end of the tower, from the fin round to the inner corner. */
const CURVE: P2[] = Array.from({ length: 13 }, (_, i): P2 => {
  const t = i / 12,
    q = (a: number, c: number, e: number) => (1 - t) ** 2 * a + 2 * t * (1 - t) * c + t * t * e;
  return [q(487.3, 491.8, 471.5), q(193.5, 208.9, 210.6)];
});
const WEST = clean([[462.99, 184.96], [487.28, 193.55], [482, 203], [470.56, 204.6], [465.79, 217.59], [436.67, 204.29], [434.44, 203.4], [436.27, 197.93], [449.27, 202.49], [450.56, 203.1], [457.72, 183.11]]);

export default defineBuilding({
  id: 'medicine-cels',
  replaces: ['w141913023'],
  sources: [
    'realism refs cels/01 (KartaView, 7 July 2022, CC BY-SA): rounded tower with ledges, lattice crown, pale fin, sign box, long front with pierced band. Enlarged, the sign reads BRENNER CENTRE / FOR MOLECULAR MEDICINE / 30 MEDICAL DRIVE',
    'realism refs cels/02 (same place): long front, tilted dark glass panel under the band',
    'realism refs md2/02, 03 (KartaView, 2019, CC BY-SA): blue glass and thin blades of the east end in daylight',
    'realism refs cels/03 to 06 (KartaView, 7 July 2022, CC BY-SA): canopy with round openings, clad columns, steps, glass lobby with magenta counter, stone wall, posts',
    'OSM w141913023: outline; w1311975808 and w1311975810: the turning circle and the lane under the building',
  ],
  guesses: [
    'the first figures of the last sign line are blurred; read as 30, the published address',
    'hill side and roof: the same glass and a plain pale band',
    'which columns and round openings of the canopy stand where',
    'everything west of the fin is seen edge on: sun-shades in steps, no more is known',
  ],
  grades: [{ ring: clean([at(1.5, 0.8), at(-30.5, 0.8), at(-30.5, 18.5), at(1.5, 18.5)]), y: FLOOR - 0.1, falloff: 3 }],
  paving: [clean([at(1.8, 0), at(-31, 0), at(-31, 13), at(1.8, 13)])],
  clearTrees: [clean([at(3, -10.5), at(-32, -11), at(-32, 0), at(3, 0)])],
  build(b) {
    long(b);
    tower(b);
    signBox(b);
    dropOff(b);
  },
});

/** Glass with a grid of slim bars and a blade every 1.35 m. */
function curtain(b: Builder, w: Plane, u0: number, u1: number, y0: number, y1: number, pane = 1.5, blades = true) {
  const n = Math.max(1, Math.round((u1 - u0) / pane));
  for (let i = 0; i <= n; i++) {
    const u = u0 + ((u1 - u0) * i) / n;
    w.rect(b, u - 0.035, u + 0.035, y0, y1, 0.05, S.mullion, 'near');
  }
  const m = Math.max(1, Math.round((y1 - y0) / 1.35));
  for (let k = 0; k <= m; k++) {
    const y = y0 + ((y1 - y0) * k) / m;
    if (blades && k % 3 === 0) w.bar(b, u0, u1, y - 0.05, y + 0.05, 0, 0.42, S.blade, 'mid');
    else w.rect(b, u0, u1, y - 0.03, y + 0.03, 0.055, S.mullion, 'near');
  }
}

/** The pale band leans back over the glass; real holes, with the sky behind the upper half. */
function band(b: Builder, w: Plane, u0: number, u1: number, lean: number, holes: boolean) {
  const o = (y: number) => 0.25 + (lean * (TOP - y)) / (TOP - BAND),
    cut: Ring[] = [];
  if (holes)
    for (let k = 0, base = u0 + 2; base < u1 - 3; k++, base += 17.6)
      for (const [du, half] of [[0, 1], [3.5, 0], [5.7, 0], [10.4, 0], [14.1, 1]] as const) {
        const c = base + du;
        if (c > u1 - 1.2) continue;
        cut.push(half ? Array.from({ length: 9 }, (_, i): P2 => [c + 0.8 * Math.cos((i / 8) * Math.PI), 54.5 + 0.8 * Math.sin((i / 8) * Math.PI)]) : Array.from({ length: 12 }, (_, i): P2 => [c + 0.62 * Math.cos((i / 6) * Math.PI), 54.9 + 0.62 * Math.sin((i / 6) * Math.PI)]));
      }
  const { pts, tris } = triangulate([[u0, BAND], [u1, BAND], [u1, TOP], [u0, TOP]], cut);
  for (const t of tris) {
    const q = t.map((i): P3 => w.p(pts[i][0], pts[i][1], o(pts[i][1])));
    facet(b, q, S.pale, w.out);
    const back = t.map((i): P3 => w.p(pts[i][0], pts[i][1], o(pts[i][1]) - 0.35));
    if (pts[t[0]][1] > DECK - 2) facet(b, back, S.joint, [-w.n[0], 0, -w.n[1]], 'far');
  }
  for (const h of cut)
    h.forEach((p, i) => {
      const q = h[(i + 1) % h.length];
      blade(b, [w.p(p[0], p[1], o(p[1])), w.p(q[0], q[1], o(q[1])), w.p(q[0], q[1], o(q[1]) - 0.35), w.p(p[0], p[1], o(p[1]) - 0.35)], S.joint, 'near');
    });
  const clear = (a: number, z: number, y0: number, y1: number) => cut.every((h) => Math.max(...h.map((p) => p[0])) < a || Math.min(...h.map((p) => p[0])) > z || Math.max(...h.map((p) => p[1])) < y0 || Math.min(...h.map((p) => p[1])) > y1);
  for (let u = u0 + 1.9; u < u1; u += 1.9)
    for (const [p, q] of [[BAND, 53.9], [53.9, 55.7], [55.7, TOP]]) if (clear(u - 0.02, u + 0.02, p, q)) w.quad(b, [[u, p, o(p) + 0.01], [u + 0.03, p, o(p) + 0.01], [u + 0.03, q, o(q) + 0.01], [u, q, o(q) + 0.01]], S.joint, 'near');
  for (const y of [52.1, 53.9, 55.7]) w.quad(b, [[u0, y, o(y) + 0.01], [u1, y, o(y) + 0.01], [u1, y + 0.03, o(y + 0.03) + 0.01], [u0, y + 0.03, o(y + 0.03) + 0.01]], S.joint, 'near');
  // Top edge and underside.
  w.quad(b, [[u0, TOP, -0.1], [u1, TOP, -0.1], [u1, TOP, 0.25], [u0, TOP, 0.25]], S.pale, 'far', [0, 1, 0]);
  w.quad(b, [[u0, BAND, -0.2], [u1, BAND, -0.2], [u1, BAND, o(BAND)], [u0, BAND, o(BAND)]], S.dark, 'far', [0, -1, 0]);
  for (const [u, s] of [[u0, -1], [u1, 1]]) w.quad(b, [[u, BAND, -0.1], [u, BAND, o(BAND)], [u, TOP, 0.25], [u, TOP, -0.1]], S.pale, 'far', [w.t[0] * s, 0, w.t[1] * s]);
}

function long(b: Builder) {
  b.prism(LOW, 29, SOFFIT, S.dark);
  b.prism(MAIN, SOFFIT, DECK, S.glass, { bottom: S.soffit, top: PAL.roofDeck });
  // Front, from the sill of the big glass wall up.
  const L = U(54.6);
  FRONT.rect(b, U(2), L, 29, SILL, 0.03, S.dark);
  for (const y of [33.2, 34.6, 36]) FRONT.bar(b, U(2.2), L, y, y + 0.1, 0, 0.3, S.ledge, 'mid');
  curtain(b, FRONT, 0.3, L, SOFFIT + 0.3, 48.6);
  FRONT.bar(b, U(2), L, SILL, SILL + 0.35, 0, 0.55, S.beam, 'far');
  FRONT.bar(b, 0, L, SOFFIT + 0.05, SOFFIT + 0.35, 0, 0.55, S.beam, 'far');
  // Light beam, then a dark slot with short columns, then the band.
  FRONT.rect(b, 0, L, 48.8, BAND, 0.04, S.dark);
  FRONT.bar(b, -0.4, L, 48.6, 48.9, 0, 1.15, S.beam, 'far');
  for (let u = 3; u < L; u += 6.6) FRONT.bar(b, u, u + 0.8, 48.9, BAND, 0.05, 0.7, S.joint, 'mid');
  band(b, FRONT, 0, L, 1.5, true);
  // Tilted dark glass in front of the band near the east end.
  const g = (u: number, f: number): [number, number, number] => [u, 49.6 + f * 6, 3.1 - f * 2.3],
    [g0, g1] = [U(-20.5), U(-4.5)];
  FRONT.quad(b, [g(g0, 0), g(g1, 0), g(g1, 1), g(g0, 1)], S.tilt, 'always', [FRONT.n[0], 0.4, FRONT.n[1]]);
  for (let i = 0; i <= 10; i++) FRONT.quad(b, [g(g0 + i * 1.6 - 0.04, 0), g(g0 + i * 1.6 + 0.04, 0), g(g0 + i * 1.6 + 0.04, 1), g(g0 + i * 1.6 - 0.04, 1)].map(([u, y, o]) => [u, y, o + 0.03] as const), S.blade, 'mid');
  for (let k = 0; k <= 4; k++) FRONT.quad(b, [g(g0, k / 4), g(g1, k / 4), g(g1, k / 4 + 0.015), g(g0, k / 4 + 0.015)].map(([u, y, o]) => [u, y, o + 0.03] as const), S.blade, 'mid');
  for (const [u, s] of [[g0, -1], [g1, 1]]) FRONT.quad(b, [g(u, 0), g(u, 1), [u, 49.6, 0]], S.joint, 'far', [FRONT.t[0] * s, 0, FRONT.t[1] * s]);
  FRONT.quad(b, [g(g0, 0), g(g1, 0), [g1, 49.6, 0], [g0, 49.6, 0]], S.dark, 'far', [0, -1, 0]);

  // East end: the same glass inside a pale frame. Other sides: glass, slim blades, a plain band.
  MAIN.forEach((p, i) => {
    const w = Plane.edge(p, MAIN[(i + 1) % MAIN.length]);
    if (w.len < 3 || w.n[1] < -0.85) return;
    const inner = Math.hypot(p[0] - 436.67, p[1] - 204.29) < 0.5 || Math.hypot(p[0] - 465.79, p[1] - 217.59) < 0.5;
    if (inner && w.n[1] < 0) return;
    const east = w.n[0] > 0.85 && w.len > 30;
    curtain(b, w, 0.5, w.len - 0.5, SOFFIT + 0.3, 48.6, east ? 1.5 : 3, true);
    if (east) {
      for (const [q, r] of [[0, 0.5], [w.len - 0.5, w.len]]) w.bar(b, q, r, SOFFIT, BAND, 0, 0.5, S.beam, 'far');
      band(b, w, 0, w.len, 0.9, true);
    } else w.bar(b, 0, w.len, BAND, TOP - 1.5, -0.3, 0.25, S.pale, 'always');
    w.bar(b, 0, w.len, 48.6, 48.9, 0, 0.5, S.beam, 'far');
  });
  b.roofPlant(clean([at(45, 6), at(-22, 6), at(-22, 30), at(20, 24)]), DECK, PAL.louvreGrey);
}

function tower(b: Builder) {
  // Wing behind, and the flat blue wall in the corner beside the long front.
  b.prism(WEST, 29, 57, S.glassDark, { top: PAL.roofDeck });
  const link = clean([[470.56, 204.6], [465.79, 217.59], [459, 215], [463.6, 202]]);
  b.prism(link, 29, 60, S.glass, { top: PAL.roofDeck });
  const lw = new Plane([465.79, 217.59], [470.56, 204.6]);
  curtain(b, lw, 0.6, lw.len, 33, 59.6, 1.5, false);
  lw.bar(b, 0, 0.5, 31, 60.2, 0, 0.35, S.beam, 'far');
  lw.bar(b, 0, lw.len, 59.7, 60.15, -0.3, 0.35, S.beam, 'far');

  // The drum: floors marked by ledges that follow the curve.
  const ring = clean([...CURVE, [463.6, 202], [470, 187.4]]),
    top = 65;
  b.prism(ring, 29, top, S.glass, { top: PAL.roofDeck });
  for (let i = 0; i + 1 < CURVE.length; i++) {
    const w = Plane.edge(CURVE[i], CURVE[i + 1]);
    if (w.n[0] < 0) throw new Error('cels: tower curve runs the wrong way');
    for (let y = 38; y < top - 0.5; y += 2.02) w.bar(b, -0.03, w.len + 0.03, y, y + 0.14, 0, 0.45, S.ledge, 'far');
    for (const u of [0, w.len / 2]) w.rect(b, u - 0.03, u + 0.03, 34, top, 0.04, S.mullion, 'near');
    w.rect(b, 0, w.len, 29, 33.6, 0.03, S.dark);
    w.rect(b, 0, w.len, 33.6, 37.6, 0.03, surf('glass', '#5E8C94'), 'far');
    // Clear window strip near the top under a thin roof edge.
    if (i > 1) {
      w.rect(b, 0.1, w.len - 0.1, 60.6, 62.2, 0.05, surf('glass', '#8FB3B8'), 'far');
      w.bar(b, -0.02, w.len + 0.02, 62.4, 62.55, 0, 0.75, S.ledge, 'far');
    }
    if (i > 8) for (let k = 0; k < 4; k++) w.bar(b, 0, w.len, 58.4 + k * 0.45, 58.5 + k * 0.45, 0.4, 1.7, S.lattice, 'mid');
    // Open crown: posts and rails set on the edge; its northern third is a step higher.
    const h = i < 4 ? 4 : 2.6;
    for (let k = 0; k <= 8; k++) w.bar(b, 0, w.len, top + 0.1 + (k * h) / 8, top + 0.28 + (k * h) / 8, -0.1, 0.02, S.lattice, 'mid');
    for (const u of [0, w.len / 2]) {
      w.bar(b, u, u + 0.09, top, top + h + 0.1, -0.1, 0.03, S.lattice, 'mid');
      new Plane(w.xz(w.len, -0.05), w.xz(0, -0.05)).rect(b, w.len - u - 0.09, w.len - u, top, top + h, 0, S.lattice, 'mid');
    }
  }
  // Tall pale fin at the north end of the curve, in big flat panels.
  const a: P2 = [487.3, 193.5],
    e: P2 = [488.9, 189],
    fin = clean([a, e, [486.7, 188.2], [485.1, 192.7]]);
  b.prism(fin, 29, 61, S.pale);
  const f = new Plane(a, e);
  for (const w of [f, new Plane(e, [486.7, 188.2])]) {
    for (let y = 31.5; y < 60.5; y += 1.7) w.rect(b, 0, w.len, y, y + 0.03, 0.015, S.joint, 'near');
    w.rect(b, w.len / 2, w.len / 2 + 0.03, 30, 61, 0.015, S.joint, 'near');
  }
  // Dark entrance box in front of the curve and fin.
  b.prism(clean([[487.6, 201.5], [490.9, 202.3], [492.4, 190.6], [488.6, 189.4]]), 34.6, 37.6, S.dark, { bottom: S.dark, top: PAL.roofDeck });

  // North side behind the fin: sun-shades stepping out like a saw.
  const n = new Plane([486, 193.1], [462.99, 184.96]),
    steps = 7;
  for (let i = 0; i < steps; i++) {
    const [u0, u1] = [(i * n.len) / steps, ((i + 1) * n.len) / steps];
    for (let y = 34; y < 56; y += 3.7) {
      for (let k = 0; k < 4; k++) n.quad(b, [[u0, y + 1.6 + k * 0.42, 0.15], [u1, y + 1.6 + k * 0.42, 1.7], [u1, y + 1.74 + k * 0.42, 1.55], [u0, y + 1.74 + k * 0.42, 0.05]], S.shade, 'mid');
      n.quad(b, [[u0, y + 1.55, 0.1], [u1, y + 1.55, 1.7], [u1, y + 1.55, 0], [u0, y + 1.55, 0]], S.shade, 'far', [0, -1, 0]);
      n.quad(b, [[u0, y + 3.05, 0.1], [u1, y + 3.05, 1.7], [u1, y + 3.05, 0], [u0, y + 3.05, 0]], S.shade, 'far', [0, 1, 0]);
      n.bar(b, u1 - 0.06, u1, y + 1.55, y + 3.05, 0, 1.7, S.shade, 'far');
    }
  }
  n.bar(b, 0, n.len, 56.4, 57.3, 0, 0.5, S.pale, 'far');
}

/** Panelled box with the name, leaning outwards on a dark foot. */
function signBox(b: Builder) {
  const top: P2[] = clean([[497.95, 206], [496.7, 213.2], [488.32, 210.12], [490.86, 203.1]]),
    [y0, y1] = [34.4, 40.3],
    c: P2 = [493.4, 208.1],
    lean = (p: P2): P2 => [c[0] + (p[0] - c[0]) * 0.93, c[1] + (p[1] - c[1]) * 0.93],
    foot = top.map(lean);
  b.prism(clean(foot), 31, y0, S.plinth);
  top.forEach((p, i) => {
    const j = (i + 1) % top.length,
      q = top[j],
      w = Plane.edge(p, q);
    facet(b, [[foot[i][0], y0, foot[i][1]], [foot[j][0], y0, foot[j][1]], [q[0], y1, q[1]], [p[0], y1, p[1]]], S.pale, w.out);
    // Joints follow the lean.
    const k = (t: number, u: number, d: number): P3 => {
      const [x0, z0] = [foot[i][0] + (p[0] - foot[i][0]) * t, foot[i][1] + (p[1] - foot[i][1]) * t],
        [x1, z1] = [foot[j][0] + (q[0] - foot[j][0]) * t, foot[j][1] + (q[1] - foot[j][1]) * t];
      return [x0 + (x1 - x0) * u + w.n[0] * d, y0 + (y1 - y0) * t, z0 + (z1 - z0) * u + w.n[1] * d];
    };
    for (let r = 1; r < 5; r++) facet(b, [k(r / 5, 0, 0.015), k(r / 5, 1, 0.015), k(r / 5 + 0.006, 1, 0.015), k(r / 5 + 0.006, 0, 0.015)], S.joint, w.out, 'near');
    for (const u of [1 / 3, 2 / 3]) facet(b, [k(0, u, 0.015), k(0, u + 0.005, 0.015), k(1, u + 0.005, 0.015), k(1, u, 0.015)], S.joint, w.out, 'near');
  });
  b.prism(top, y1 - 0.02, y1 + 0.12, S.pale, { top: PAL.roofDeck });
  // The name on the east side, low and to the left.
  const w = new Plane(lean([496.7, 213.2]), lean([497.95, 206])),
    line = (str: string, u: number, y: number, h: number) => b.text(str, { at: w.p(u, y, 0.08 + ((y - y0) / (y1 - y0)) * 0.35), along: w.t, height: h, depth: 0.03, surface: S.sign, font: 'helvetiker_regular', spacing: 1, reach: h > 0.3 ? 'mid' : 'near' });
  line('BRENNER CENTRE', 1.55, 36.35, 0.36);
  line('FOR MOLECULAR MEDICINE', 1.5, 35.95, 0.2);
  line('30 MEDICAL DRIVE', 2.1, 35.62, 0.2);
  // Pale plank rail curving round its foot towards the steps.
  const rail: P2[] = [[498.6, 205.6], [501.8, 202.4], [503.6, 200.8]];
  for (let i = 0; i + 1 < rail.length; i++) {
    const p = new Plane(rail[i], rail[i + 1]);
    for (let u = 0; u < p.len; u += 0.36) for (const s of [p, new Plane(p.xz(p.len), p.xz(0))]) s.rect(b, s === p ? u : p.len - u - 0.3, s === p ? u + 0.3 : p.len - u, 32, 34.9, 0.04, S.plank, 'mid');
    b.barrier([rail[i], rail[i + 1]], 31, 35);
  }
}

/** Under the east end: canopy with round openings, fat clad columns, steps to the glass lobby. */
function dropOff(b: Builder) {
  const ring = (s: number, d: number, r: number, n = 24): P2[] => Array.from({ length: n }, (_, i) => at(s + r * Math.cos((i / n) * 2 * Math.PI), d + r * Math.sin((i / n) * 2 * Math.PI)));
  const eye = ring(-22.5, -5.4, 3.4),
    slab = clean([at(-3.5, 0.02), at(-32, 0.02), at(-32, -11.3), at(-6.5, -11.3), at(-3.5, -8.5)]);
  b.prism(slab, SOFFIT, SOFFIT + 0.9, S.rim, { holes: [eye], bottom: S.soffit, top: PAL.roofDeck });
  // Raised rims; the blind ones under the building are shallow domes.
  const rim = (c: P2[], r: P2[], y: number, blind: boolean) => {
    for (let i = 0; i < c.length; i++) {
      const j = (i + 1) % c.length;
      blade(b, [[c[i][0], y, c[i][1]], [c[j][0], y, c[j][1]], [c[j][0], y - 0.35, c[j][1]], [c[i][0], y - 0.35, c[i][1]]], S.rim, 'far');
      blade(b, [[r[i][0], y - 0.35, r[i][1]], [r[j][0], y - 0.35, r[j][1]], [c[j][0], y - 0.35, c[j][1]], [c[i][0], y - 0.35, c[i][1]]], S.rim, 'far');
      if (blind) facet(b, [[r[i][0], y - 0.3, r[i][1]], [r[j][0], y - 0.3, r[j][1]], [r[0][0], y - 0.3, r[0][1]]], S.joint, [0, -1, 0], 'mid');
    }
  };
  rim(eye, ring(-22.5, -5.4, 3.05), SOFFIT, false);
  rim(ring(-24.5, 6, 3.6), ring(-24.5, 6, 3.25), SOFFIT, true);
  rim(ring(-6.5, 4.6, 3), ring(-6.5, 4.6, 2.65), SOFFIT, true);
  rim(ring(-11.5, -5.4, 2.4), ring(-11.5, -5.4, 2.1), SOFFIT, true);
  // Diagonal joints of the soffit panels and small lamps.
  const inRing = (s: number, d: number) => [[-22.5, -5.4, 3.5], [-24.5, 6, 3.7], [-6.5, 4.6, 3.1], [-11.5, -5.4, 2.5]].some(([x, y, r]) => Math.hypot(s - x, d - y) < r + 0.1);
  const inside = (s: number, d: number) => (d > 0 ? s < 1.8 && s > -30.8 && d < 12.8 : s < -4 && s > -31.8 && d > -11);
  for (const k of [-1, 1])
    for (let c = -50; c < 40; c += 2.6)
      for (let d = -11; d < 12.6; d += 1.18) {
        const [s0, s1] = [c + k * d, c + k * (d + 1.18)];
        if (!inside(s0, d) || !inside(s1, d + 1.18) || inRing(s0, d) || inRing(s1, d + 1.18) || inRing((s0 + s1) / 2, d + 0.6)) continue;
        const [p, q, e] = [at(s0, d), at(s1, d + 1.18), 0.025];
        b.face([[p[0] - e, SOFFIT - 0.012, p[1]], [p[0] + e, SOFFIT - 0.012, p[1]], [q[0] + e, SOFFIT - 0.012, q[1]], [q[0] - e, SOFFIT - 0.012, q[1]]], [0, -1, 0], S.soffitLine, 'near');
      }
  for (const [s, d] of [[-15, 3], [-15, 8.5], [-19, 1.5], [-10.8, 1.8], [-1, 9], [-29, 1.5], [-16.8, -8], [-28, -9], [-7, -9.5]]) {
    const p = at(s, d);
    b.box([p[0], SOFFIT - 0.03, p[1]], [0.3, 0.025, 0.3], S.lamp, { reach: 'near', collide: false });
  }
  for (const [s, d] of [[-30.2, 7.4], [-16.6, 7.2], [-7.6, 8.2], [-30.8, -10.7], [-18, -10.8], [-6.6, -10.6]] as const) {
    const [x, z] = at(s, d);
    b.column(x, z, 0.5, 29, SOFFIT, S.column, 'far');
    for (const y of [35.2, 37.2]) b.column(x, z, 0.505, y, y + 0.03, S.soffitLine, 'near');
  }

  // Lobby recess: floor, back wall, magenta counter front, yellow columns, behind clear glass.
  const room = clean([at(-3, 13), at(-3, 18), at(-30, 18), at(-30, 13)]);
  b.prism(room, 33, LOBBY, S.hall, { top: S.floor });
  const back = new Plane(at(-30, 17.9), at(-3, 17.9));
  back.rect(b, 0, back.len, LOBBY, SOFFIT, 0, S.hall);
  // Daylight and planting show through the far side of the lobby.
  for (let u = 1; u < back.len - 3; u += 4.4) {
    back.rect(b, u, u + 3.7, LOBBY + 1, SOFFIT - 1, 0.03, S.day, 'far');
    back.rect(b, u + 0.4, u + 3.2, LOBBY + 1, LOBBY + 1.9, 0.04, PAL.roofGreen, 'mid');
  }
  for (const [s, k] of [[-3.1, -1], [-29.9, 1]] as const) {
    const w = k < 0 ? new Plane(at(s, 18), at(s, 13)) : new Plane(at(s, 13), at(s, 18));
    w.rect(b, 0, w.len, LOBBY, SOFFIT, 0, S.hall);
  }
  const counter = new Plane(at(-12.6, 14.4), at(-3.3, 14.4));
  counter.bar(b, 0, counter.len, LOBBY, LOBBY + 1.05, -0.7, 0, S.magenta, 'far');
  for (const s of [-28.5, -24.6, -15.8, -9]) {
    const [x, z] = at(s, 15.6);
    b.column(x, z, 0.32, LOBBY, SOFFIT, S.yellow, 'mid');
  }
  openGlazing(b, [at(-30, 13), at(-26.5, 12.7), at(-23.9, 12.6)], LOBBY, SOFFIT, { fin: S.steel, inward: 0.12 });
  openGlazing(b, [at(-18.6, 12.5), at(-14, 12.5), at(-8.5, 12.7), at(-3, 13)], LOBBY, SOFFIT, { fin: S.steel, inward: 0.12 });
  // Seven pale steps, where the map has a flight (w1311975809), with rails beside the open doors.
  const n = 7,
    rise = (LOBBY - FLOOR) / n;
  for (let i = 0; i < n; i++) b.prism(clean([at(-14, 9.9 + i * 0.37), at(-26.5, 9.9 + i * 0.37), at(-26.5, 13.02), at(-14, 13.02)]), i ? FLOOR + i * rise - 0.02 : 33, FLOOR + (i + 1) * rise, S.step);
  for (const s of [-18.4, -23.8]) {
    const [p, q] = [at(s, 9.9), at(s, 12.6)];
    b.face([[p[0], FLOOR + 0.95, p[1]], [q[0], LOBBY + 0.95, q[1]], [q[0], LOBBY + 1.01, q[1]], [p[0], FLOOR + 1.01, p[1]]], [T[0], 0, T[1]], S.dark, 'near');
    b.face([[p[0], FLOOR + 0.95, p[1]], [q[0], LOBBY + 0.95, q[1]], [q[0], LOBBY + 1.01, q[1]], [p[0], FLOOR + 1.01, p[1]]], [-T[0], 0, -T[1]], S.dark, 'near');
    for (const [r, y] of [[p, FLOOR], [q, LOBBY]] as const) b.column(r[0], r[1], 0.025, y, y + 1, S.steel, 'near');
  }
  for (const [a, z] of [[-3.05, -14], [-26.5, -29.95]]) b.prism(clean([at(a, 10.6), at(z, 10.6), at(z, 13), at(a, 13)]), 33, LOBBY + 0.05, S.step, { top: PAL.roofGreen });

  // West side: beige stone with a steel lift door behind a row of white posts; the rest is plain stone.
  const st = new Plane(at(1.95, 13), at(1.95, 0));
  st.rect(b, 0, st.len, 33, SOFFIT, 0.03, S.stone);
  st.slabs(b, 0, st.len, [33.4, 35.2, 37, SOFFIT], 1.9, 2.1, 0.045, [S.stone, surf('render', '#A2968E'), surf('render', '#AEA39B')], { reach: 'near' });
  st.rect(b, 5.2, 7.4, FLOOR, FLOOR + 2.4, 0.07, S.steel, 'mid');
  st.rect(b, 6.28, 6.32, FLOOR, FLOOR + 2.4, 0.08, S.dark, 'near');
  for (let i = 0; i < 15; i++) {
    const [x, z] = st.xz(2.6 + i * 0.52, 1.2);
    b.column(x, z, 0.09, FLOOR - 0.3, FLOOR + 1.2, S.post, 'near');
  }
  const e = new Plane(at(-31.2, 13), at(-30, 13));
  e.rect(b, 0, e.len, 33, SOFFIT, 0.02, S.stone);
}
