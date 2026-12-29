import { clean, defineBuilding, dist2, edgeNormal, hash, offset, surf, type Builder, type P2, type P3 } from '../../bake/builder.ts';
import { glaze, strut, wall } from './kit.ts';

const FLOOR = 20.6,
  GLASS0 = 21.7,
  LIP = 25.6,
  ROOF = 35.2;
const WHITE = surf('render', '#e4e6e6'),
  SOFFIT = surf('render', '#c9cbca'),
  GREEN = surf('glass', '#2f5a52'),
  BLUE = surf('render', '#17387a'),
  WINDOW = surf('glass', '#5d8f97'),
  FRAME = surf('metal', '#c4c9cb'),
  GREY = surf('metal', '#8995a0'),
  DARK = surf('render', '#23272b'),
  DECK = surf('membrane', '#a8abaa'),
  SEAM = surf('metal', '#3a454c');
const PANELS = ['#7697a9', '#587488', '#b9ccd2', '#8fb0b4', '#6f9aa0', '#d3dcdd'].map((h) => surf('metal', h));

/** Drive side from the porch round to the point over Hon Sui Sen Drive, bowed as in sfah-01. */
const DRIVE: P2[] = [[-341.6, 371.2], [-337.2, 374.2], [-332.6, 379.6], [-328.4, 386.6], [-322.4, 397.8], [-316.2, 409.2], [-310.6, 418.8]];
/** Ground beside each point of DRIVE, with the dips of the coarse terrain taken out. */
const DRIVE_Y = [19.4, 19.4, 19.4, 19.3, 17.8, 14.3, 10.6];
function driveY(x: number, z: number) {
  let best = Infinity,
    y = DRIVE_Y[0]!;
  for (let i = 0; i + 1 < DRIVE.length; i++) {
    const [a, c] = [DRIVE[i]!, DRIVE[i + 1]!],
      t = Math.min(1, Math.max(0, ((x - a[0]) * (c[0] - a[0]) + (z - a[1]) * (c[1] - a[1])) / dist2(a, c) ** 2)),
      d = Math.hypot(a[0] + (c[0] - a[0]) * t - x, a[1] + (c[1] - a[1]) * t - z);
    if (d < best) [best, y] = [d, DRIVE_Y[i]! + (DRIVE_Y[i + 1]! - DRIVE_Y[i]!) * t];
  }
  return y;
}
const POINT: P2[] = [...DRIVE, [-293.6, 401.8], [-292.8, 393]];
const REAR: P2[] = [[-306.2, 327.1], [-280.4, 383.3], [-292.5, 392.9], [-300, 398], [-339.8, 367.4], [-329.1, 351.8], [-325.5, 347.4], [-312.1, 331.1]];

export default defineBuilding({
  id: 'shaw-foundation-alumni-house',
  replaces: ['w142080252'],
  replacesRoads: ['w142086194'],
  sources: [
    'dossiers/central/sfah-01.jpg: bowed white plinth, green glass, round columns, faceted panels, brick drive',
    'dossiers/central/sfah-02.jpg: blank white wall and louvre door to the point, blue service bay, link bridge and its raking strut',
    'dossiers/biz/biz1-02.jpg: faceted end wall under a thin oversailing roof; dossiers/biz/biz-old-blocks-01.jpg: white rear wing with paired square windows',
    'OSM w142080252 footprint, w142086194 bridge',
  ],
  guesses: ['heights scaled from OSM levels; the photos give proportions only', 'north side facing the Guild House', 'the triangles follow the photo in size and colours, not one by one'],
  paving: [[[-341, 370], [-335.5, 374], [-330, 380.5], [-319.5, 400], [-309, 418], [-318, 424], [-328, 405], [-337.5, 387], [-349, 377]]],
  grades: [{ ring: [...DRIVE.map((_, i) => shift(DRIVE, i, -2.5)), ...DRIVE.map((_, i) => shift(DRIVE, i, 5)).reverse()], y: driveY, falloff: 3 }],
  clearTrees: [[[-345, 368], [-309, 420], [-322, 428], [-352, 382]]],
  build(b, s) {
    rear(b);
    point(b);
    bridge(b, s.ground(-277, 414));
  },
});

function point(b: Builder) {
  const ring = clean(POINT);
  b.prism(ring, 8, GLASS0, WHITE);
  // Over the drive: glass between round columns, the white wall rising again toward the point.
  const inner = offset(ring, -1);
  b.prism(inner, GLASS0, LIP, WHITE);
  const front = DRIVE.slice(0, 5).map((p): P2 => p);
  // Panes face left of travel, so the line runs back toward the porch.
  b.glazing(front.map((p, i): P2 => shift(front, i, -0.7)).reverse(), { y0: GLASS0, y1: LIP, bay: 1.4, glass: GREEN, mullion: { width: 0.07, depth: 0.06, surface: FRAME }, transoms: [GLASS0 + 2.4] });
  for (const i of [0, 1, 2, 3, 4]) {
    const p = shift(front, i, 0.35);
    b.column(p[0], p[1], 0.34, FLOOR - 4, LIP + 0.1, WHITE, 'far');
  }
  const blank = clean([[-322.4, 397.8], [-316.2, 409.2], [-310.6, 418.8], [-300.5, 408.8], [-304, 400]]);
  b.prism(blank, 8, LIP, WHITE);
  const [a, c] = [DRIVE[6]!, [-293.6, 401.8] as P2];
  panel(b, a, c, 0.25, 0.32, 10.4, 12.9, surf('louvre', '#8d979d'));
  panel(b, a, c, 0.62, 0.98, 12.5, 18.4, BLUE);
  panel(b, a, c, 0.66, 0.94, 12.6, 15.4, DARK);

  // Faceted storeys oversailing the plinth, capped by a thin tilted roof.
  const upper = offset(ring, 1.4);
  b.prism(upper, LIP, ROOF, SEAM, { bottom: SOFFIT, top: DECK });
  upper.forEach((p, i) => facets(b, p, upper[(i + 1) % upper.length]!, LIP + 0.05, ROOF));
  for (const [i, t0, t1, y] of [[1, 0.2, 0.8, 30], [3, 0.1, 0.7, 28.5], [4, 0.3, 0.85, 31]] as const) {
    const p = upper[i]!,
      q = upper[(i + 1) % upper.length]!;
    panel(b, p, q, t0, t1, y, y + 1.5, DARK, 0.12);
  }
  const cap = offset(ring, 3);
  b.prism(cap, ROOF + 0.5, ROOF + 0.95, SOFFIT, { bottom: SOFFIT, top: DECK });
  b.prism(offset(ring, 0.4), ROOF, ROOF + 0.5, DARK);
}
function shift(line: readonly P2[], i: number, out: number): P2 {
  const a = line[Math.max(0, i - 1)]!,
    c = line[Math.min(line.length - 1, i + 1)]!,
    L = dist2(a, c);
  // The drive lies south-west of the wall.
  return [line[i]![0] - ((c[1] - a[1]) / L) * out, line[i]![1] + ((c[0] - a[0]) / L) * out];
}
function panel(b: Builder, p: P2, q: P2, t0: number, t1: number, y0: number, y1: number, s: typeof WHITE, out = 0.05) {
  const n = edgeNormal(p, q),
    m = (t: number, y: number): P3 => [p[0] + (q[0] - p[0]) * t + n[0] * out, y, p[1] + (q[1] - p[1]) * t + n[1] * out],
    // Rings here run either way round, so face away from the middle of the block.
    k = (p[0] + n[0] - -318) ** 2 + (p[1] + n[1] - 392) ** 2 > (p[0] - -318) ** 2 + (p[1] - 392) ** 2 ? 1 : -1;
  const at = (t: number, y: number): P3 => (k > 0 ? m(t, y) : [2 * (p[0] + (q[0] - p[0]) * t) - m(t, y)[0], y, 2 * (p[1] + (q[1] - p[1]) * t) - m(t, y)[2]]);
  b.face([at(t0, y0), at(t1, y0), at(t1, y1), at(t0, y1)], [n[0] * k, 0, n[1] * k], s, 'far');
}
/** Triangles of teal, slate and pale metal about three metres across. */
function facets(b: Builder, p: P2, q: P2, y0: number, y1: number) {
  const L = dist2(p, q),
    n = edgeNormal(p, q),
    nu = Math.max(1, Math.round(L / 3.4)),
    nv = 3;
  const at = (i: number, j: number): P3 => {
    const e = i > 0 && i < nu ? 0.55 * (hash(p[0] + i, p[1], j) - 0.5) : 0,
      f = j > 0 && j < nv ? 0.6 * (hash(p[1], i, q[0] + j) - 0.5) : 0,
      t = (i + e) / nu;
    return [p[0] + (q[0] - p[0]) * t + n[0] * 0.04, y0 + ((y1 - y0) * (j + f)) / nv, p[1] + (q[1] - p[1]) * t + n[1] * 0.04];
  };
  const N: P3 = [n[0], 0, n[1]],
    pick = (i: number, j: number, k: number) => PANELS[Math.floor(hash(p[0] + i * 3.1, j + 0.7, q[1] + k * 5.3) * PANELS.length)]!;
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const [a, c, d, e] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      if (hash(i, j, p[0]) > 0.5) {
        b.face([a, c, d], N, pick(i, j, 0), 'far');
        b.face([a, d, e], N, pick(i, j, 1), 'far');
      } else {
        b.face([a, c, e], N, pick(i, j, 0), 'far');
        b.face([c, d, e], N, pick(i, j, 1), 'far');
      }
    }
}

function rear(b: Builder) {
  const ring = clean(REAR);
  b.prism(ring, 17, FLOOR, WHITE);
  // solid behind the facade, so the drop-off cut through it (OSM w142092152) is closed at the back
  b.prism(offset(ring, -0.4), FLOOR, ROOF, WHITE, { top: false, collide: false });
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]!;
    wall(b, p, q, FLOOR, 4, 3.65, ROOF + 0.6, {
      kind: 'punched', wall: WHITE, glass: WINDOW, bay: 2.1, open: 0.66, sill: 0.95, head: 2.35, reveal: 0.3,
      mullion: { width: 0.06, depth: 0, surface: FRAME }, ledge: { depth: 0.12, thick: 0.08, at: 0, surface: SOFFIT }, endPier: 2.2,
    });
  });
  b.roof(ring, ROOF, 0.6, DECK, WHITE);
  b.roofPlant(ring, ROOF, surf('louvre', '#b4b9ba'));
  // Porch between the drive and the Guild House: tall columns under a curved white hood.
  const hood = clean([[-341.4, 369.6], [-347.4, 372.4], [-349.6, 378.4], [-344.6, 383], [-337.4, 380.4], [-335.8, 373.8]]);
  b.prism(hood, LIP - 0.2, LIP + 0.7, WHITE, { bottom: SOFFIT });
  for (const [x, z] of [[-346, 374.4], [-346.4, 379.6]] as const) b.column(x, z, 0.4, 19, LIP - 0.2, WHITE, 'far');
  glaze(b, clean([[-341, 370.6], [-337.4, 373.4], [-336.8, 372.6], [-340.4, 369.8]]), { y0: FLOOR, y1: LIP - 0.2, bay: 1.5, glass: GREEN, mullion: { width: 0.07, depth: 0.05, surface: FRAME } });
}

/** Glazed link to the business school, held up by one raking strut. */
function bridge(b: Builder, foot: number) {
  const a: P2 = [-292.2, 393.6],
    c: P2 = [-266.4, 432.4],
    L = dist2(a, c),
    t: P2 = [(c[0] - a[0]) / L, (c[1] - a[1]) / L],
    n: P2 = [-t[1], t[0]],
    y = 27.2,
    p = (s: number, o: number): P2 => [a[0] + t[0] * s + n[0] * o, a[1] + t[1] * s + n[1] * o],
    box = (s0: number, s1: number, o0: number, o1: number) => clean([p(s0, o0), p(s1, o0), p(s1, o1), p(s0, o1)]);
  b.prism(box(0, L, -1.7, 1.7), y - 1.1, y, GREY, { bottom: GREY });
  b.floor(box(0, L, -1.6, 1.6), y);
  b.prism(box(0, L, -1.9, 1.9), y + 2.9, y + 3.1, GREY, { bottom: SOFFIT });
  for (const o of [-1.65, 1.65]) {
    b.barrier([p(0, o), p(L, o)], y, y + 3);
    for (let s = 0; s <= L; s += L / 18) b.box([p(s, o)[0], y, p(s, o)[1]], [0.1, 2.9, 0.1], GREY, { yaw: Math.atan2(t[1], t[0]), reach: 'far' });
    for (const h of [0.55, 1.1]) strut(b, [p(0, o)[0], y + h, p(0, o)[1]], [p(L, o)[0], y + h, p(L, o)[1]], 0.06, 0.06, GREY);
  }
  const top = p(L * 0.52, 0),
    low = p(L * 0.86, 0);
  strut(b, [top[0], y - 1, top[1]], [low[0], Math.min(foot, 11) - 1.5, low[1]], 1.5, 1.1, GREY, 'far');
}
