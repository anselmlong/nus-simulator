import {
  clean,
  defineBuilding,
  dist2,
  hash,
  lerp,
  obb,
  offset,
  surf,
  type Builder,
  type P2,
  type P3,
  type Reach,
  type Surface,
} from '../../bake/builder.ts';
import { blade, facet, Plane } from '../parts.ts';
import { PAL } from './kit.ts';

/**
 * University Sports Centre (w730956214) and the two outdoor pools east of it.
 *
 * The corners below are survey points. Two photos were solved against them: the entrance photo (refs/university-sports-centre
 * 01) from (-146, -398) looking 125 degrees, and the 2023 street photo (04) from Sports Drive. They agree to about a metre:
 * the gold mouth opens to the north-west between A and B, the sign wall B to E faces west, the red vault runs north to south
 * behind it and peaks at 41 m by its north end, and the stair tower T to N faces north.
 */
const A: P2 = [-122.43, -400.99], // far lip of the mouth
  B: P2 = [-132.55, -389.66], // near lip and north end of the sign wall
  E: P2 = [-131.51, -370.47], // south end of the sign wall
  G: P2 = [-136.49, -369.62], // glass corner room
  G2: P2 = [-134.94, -353.5],
  T: P2 = [-120.88, -385.04], // tower, west and east ends of its north face
  N: P2 = [-112.2, -387.44],
  N2: P2 = [-107.85, -388.64];
const FORE = 16.9, // forecourt
  SOFFIT = 21.9,
  LID = 30.1, // roof of the mouth and the sign block
  HALL = 22.1, // sports hall floor, over the indoor pool
  HALL_TOP = 33.6;

const S = {
  metal: ['#7B808C', '#747986', '#828793', '#6F7480'].map((h) => surf('metal', h)),
  fold: surf('metal', '#565B66'),
  tower: ['#8E8D93', '#86868D', '#96959B', '#7F8087'].map((h) => surf('metal', h)),
  towerLine: surf('metal', '#4C4E55'),
  lip: surf('paint', '#3F434B'),
  ceiling: surf('metal', '#5B4436'),
  gold: ['#C9A24A', '#B8923F', '#D3B05C', '#BE9A48'].map((h) => surf('metal', h)),
  goldDark: surf('metal', '#5E4730'),
  goldGrey: surf('metal', '#8D867A'),
  goldBack: surf('metal', '#A8853A'),
  glow: surf('render', '#C99B56'),
  lamp: surf('sign', '#FFE9BE'),
  slab: surf('metal', '#4A3A31'),
  cream: surf('render', '#D3C3A6'),
  creamCap: surf('render', '#6D4A3E'),
  glass: surf('glass', '#4C5F6A'),
  glassDark: surf('glass', '#2C363D'),
  frame: surf('paint', '#33363C'),
  rib: surf('paint', '#4A4D55'),
  slat: [surf('paint', '#B8482E'), surf('paint', '#A84029'), surf('paint', '#C25437')],
  behind: surf('paint', '#5A2B22'),
  terracotta: [surf('paint', '#9A4B38'), surf('paint', '#8F4534'), surf('paint', '#A3523D')],
  roof: surf('metal', '#7A7E86'),
  letter: surf('sign', '#E4E2DC'),
  bollard: surf('metal', '#22242A'),
  white: surf('render', '#D9DEDD'),
  tile: surf('paver', '#CDB987'),
  yellow: surf('paint', '#F0C22A'),
  orange: surf('paint', '#E8822A'),
  colBack: surf('render', '#B9BCBC'),
  water: surf('water', '#22B4C4'),
  lane: surf('water', '#125A86'),
  concrete: surf('concrete', '#B9B8B4'),
  deck: surf('membrane', '#8C8E90'),
};
/** Corners traced off the satellite image, shifted for building lean: good to about 1 m. */
const SOLAR_FIELDS: P2[][] = [
  [[-111.4, -381.0], [-97.6, -381.0], [-95.6, -354.8], [-109.2, -352.4]],
  [[-96.4, -379.0], [-81.8, -379.0], [-79.8, -356.2], [-94.6, -354.8]],
  [[-108.8, -350.0], [-95.0, -352.6], [-92.8, -325.0], [-106.6, -321.2]],
  [[-93.8, -353.3], [-79.6, -354.2], [-77.6, -326.0], [-91.6, -325.0]],
];
const POOL_DECK = 13.7; // Graded concrete deck around the outdoor 50 m Main Pool & Training Pool

// Exact OSM coordinates of the outdoor 50 m Olympic Main Pool (w54583486, from old central.ts)
const MAIN_POOL_POLY: P2[] = clean([
  [-65.64, -383.44],
  [-40.32, -385.42],
  [-36.39, -335.14],
  [-61.71, -333.17],
]);

// Outdoor Training Pool north of Main Pool (~25 x 14 m around (-48, -321), dossier section 7)
const TRAIN_POOL_POLY: P2[] = clean([
  [-60.5, -327.8],
  [-36.0, -329.7],
  [-34.9, -315.7],
  [-59.4, -313.8],
]);


export default defineBuilding({
  id: 'ucc-sports-usc',
  replaces: ['w730956214', 'w1173229006'],
  sources: [
    'realism refs university-sports-centre/01 (published photo of the entrance, near dusk): gold-lined mouth, sign block with UNIVERSITY / SPORTS CENTRE, V-shaped legs, red-slatted vault with dark curved ribs, glass corner room on a cream base, curved parapet',
    'realism refs university-sports-centre/04 (KartaView, 9 March 2023): stair tower in three grey bands with slanting edges and window strips between, chimney fin, grey back of the mouth, red north wall of the hall',
    'realism refs university-sports-centre/02 (2017): indoor pool open on its east side under a deep white ribbed ceiling, yellow and orange columns, beige tiles, starting blocks',
    'NUS News, Oct 2017, new-sporting-arena-on-campus: three storeys, hall on level 3, indoor and outdoor Olympic pools',
    'OSM w730956214, w1173229006, w54583486; Esri World Imagery z19 (viewed 2026-12-28): four solar fields on the hall roof',
  ],
  guesses: [
    'heights come from the two solved photos and are good to about 2 m; gold colour in daylight',
    'hall walls above the pool on the east and south: plain grey panels like the tower',
    'the vault falls 5 m along its length and meets the hall roof at 34 m',
    'south end by the two covered bridges: a plain grey block',
    'what was built between here and the wind tunnel in 2023 is not known and not drawn',
    'outdoor pool deck level, lanes and starting blocks',
  ],
  grades: [
    // Level pad for both outdoor pools, their deck and the pool hall
    {
      ring: clean([
        [-107, -378],
        [-84, -390],
        [-31, -392],
        [-29, -309],
        [-82, -308],
        [-107, -313],
      ]),
      y: POOL_DECK - 0.15,
      falloff: 6,
    },
    { ring: clean([[-141, -391], [-133, -391], [-127, -387], [-126, -372], [-133, -368], [-137.5, -368]]), y: FORE - 0.12, falloff: 3 },
  ],
  paving: [
    clean([
      [-73, -390],
      [-31, -392],
      [-29, -309],
      [-70, -308],
    ]),
    { ring: clean([[-137, -396], [-132.5, -389.7], [-125, -385], [-124, -371], [-137.4, -370.4], [-137.2, -388]]), kind: 'concrete' },
  ],
  clearTrees: [clean([[-139, -402], [-121, -404], [-118, -392], [-130, -370], [-139, -370]])],
  build(b, site) {
    mouth(b, site.ground(-121.6, -392));
    signBlock(b);
    tower(b);
    vault(b);
    cornerRoom(b);
    hall(b);
    poolHall(b);
    buildOutdoorPools(b);
  },
});

/** Upright strips of random width between two sloping lines; the gaps are the joints. */
function strips(b: Builder, w: Plane, u0: number, u1: number, lo: (u: number) => number, hi: (u: number) => number, o: number, tones: Surface[], back: Surface, wide: [number, number], reach: Reach = 'mid') {
  w.quad(b, [[u0, lo(u0), o], [u1, lo(u1), o], [u1, hi(u1), o], [u0, hi(u0), o]], back);
  let u = u0;
  for (let i = 0; u < u1 - 0.05; i++) {
    const e = Math.min(u1, u + lerp(wide[0], wide[1], hash(u0, i, o, w.l[0])));
    const s = tones[Math.floor(hash(i, w.l[1], u0) * tones.length) % tones.length];
    w.quad(b, [[u + 0.015, lo(u), o + 0.03], [e - 0.015, lo(e), o + 0.03], [e - 0.015, hi(e), o + 0.03], [u + 0.015, hi(u), o + 0.03]], s, reach);
    u = e;
  }
}

/** A folded sheet: one roof and one wall, open to the north-west. Its wall leans out to a lip and is lined with gold. */
function mouth(b: Builder, g: number) {
  const inside = new Plane(A, T), // seen from the mouth: the lip is on the left
    L = inside.len,
    back = new Plane(T, A),
    ground = g - 0.6,
    edge: P2[] = [[0, LID], [4.5, SOFFIT], [9.3, SOFFIT - 0.2], [10.6, ground], [L, ground], [L, LID]];
  inside.sheet(b, clean(edge, 1e-3), [], 0, S.goldBack);
  back.sheet(b, clean(edge.map(([u, y]): P2 => [L - u, y]), 1e-3), [], 0.55, S.metal[1]);
  // Grey courses on the outside.
  const at = (y: number) => (y > SOFFIT ? (4.5 * (LID - y)) / (LID - SOFFIT) : 10.7);
  for (let y = ground, k = 0; y < LID - 0.05; k++) {
    const y1 = Math.min(LID, y + 0.95),
      end = L - Math.max(at(y + 0.01), at(y1 - 0.01));
    back.slabs(b, 0, end, [y, y1], 1.6, 3.2, 0.57, S.metal, { reach: 'mid', seed: k });
    y = y1;
  }
  // The dark lip along the leaning edge.
  for (let i = 0; i < 3; i++) {
    const [p, q] = [edge[i], edge[i + 1]];
    facet(b, [inside.p(p[0], p[1], 0), inside.p(q[0], q[1], 0), inside.p(q[0], q[1], -0.55), inside.p(p[0], p[1], -0.55)], S.lip, [-inside.t[0], i === 1 ? -3 : -0.4, -inside.t[1]]);
    const d = dist2(p, q),
      n: P2 = [-(q[1] - p[1]) / d, (q[0] - p[0]) / d],
      f = 0.42;
    inside.quad(b, [[p[0], p[1], 0.03], [q[0], q[1], 0.03], [q[0] + n[0] * f, q[1] + n[1] * f, 0.03], [p[0] + n[0] * f, p[1] + n[1] * f, 0.03]], S.lip, 'far');
  }
  b.barrier([inside.xz(10.6), T], ground, SOFFIT);
  // Gold lining: upright leaves 0.75 m wide in staggered rows, a few dark or grey.
  const clear = (u: number, y: number) => u > (y > SOFFIT ? 0.45 + (4.5 * (LID - y)) / (LID - SOFFIT) : y > SOFFIT - 0.4 ? 9.4 : 10.9);
  for (let c = 0; c * 0.76 < L; c++) {
    const u0 = c * 0.76,
      u1 = Math.min(L, u0 + 0.75),
      shift = 1.5 * hash(c, 7);
    for (let y = ground - shift, k = 0; y < LID; y += 1.5, k++) {
      const y0 = Math.max(ground, y) + 0.01,
        y1 = Math.min(LID, y + 1.5) - 0.01;
      if (y1 - y0 < 0.1 || !clear(u0, y0) || !clear(u0, y1)) continue;
      const r = hash(c, k, 3);
      inside.rect(b, u0, u1, y0, y1, 0.015 + 0.05 * hash(c, k), S.gold[Math.floor(r * 4) % 4], 'mid');
      if (r > 0.86 || r < 0.05) inside.rect(b, u0 + 0.05, u0 + 0.32, y0 + 0.1, y1 - 0.1, 0.09, r < 0.05 ? S.goldGrey : S.goldDark, 'mid');
    }
  }
  // Roof sheet with a deep dark edge, brown underneath.
  const lid = clean([A, B, E, [-124, -371], T]);
  b.prism(lid, LID, LID + 0.75, S.lip, { top: S.roof, bottom: S.ceiling });
  // Upper floor behind the mouth, glazed towards it.
  const f0: P2 = [-121.25, -389.2],
    f1: P2 = [-128.2, -381.4],
    w = new Plane(f0, f1);
  b.prism(clean([[A[0] + 0.45, A[1] + 4.7], [B[0] + 0.1, B[1] + 0.1], E, [-124, -371], T]), SOFFIT - 0.35, SOFFIT, S.slab, { bottom: S.glow, top: S.concrete });
  w.rect(b, 0, w.len, SOFFIT, LID, 0, S.glass);
  for (let u = 0; u <= w.len; u += w.len / 6) w.bar(b, u - 0.05, u + 0.05, SOFFIT, LID, 0, 0.14, S.frame);
  for (const y of [SOFFIT + 1.2, SOFFIT + 5.6]) w.bar(b, 0, w.len, y - 0.06, y + 0.06, 0, 0.14, S.frame);
  w.rect(b, 0, w.len, SOFFIT + 5.6, LID, 0.03, S.ceiling, 'mid');
  b.barrier([f0, f1], SOFFIT, LID);
  // Dark cheek of the sign block facing into the mouth.
  const cheek = new Plane(f1, [B[0] + 0.4, B[1] + 0.35]);
  cheek.rect(b, 0, cheek.len, SOFFIT, LID, 0, S.lip);

  // Undercroft: cream and gold back wall with doors, rows of lamps in the ceiling.
  const u = new Plane([-121.1, -387], [-126.4, -371.2]);
  u.rect(b, 0, u.len, FORE - 1.5, SOFFIT - 0.3, 0, S.glow);
  u.slabs(b, 0, u.len, [FORE + 0.1, FORE + 2.6, SOFFIT - 0.4], 0.7, 1.5, 0.02, [S.gold[0], S.gold[2], S.cream], { reach: 'mid' });
  for (const [p, q] of [[3, 5.2], [8, 11.6]]) {
    u.rect(b, p, q, FORE, FORE + 2.5, 0.05, S.glassDark, 'mid');
    for (let x = p; x <= q + 0.01; x += (q - p) / 2) u.bar(b, x - 0.05, x + 0.05, FORE, FORE + 2.5, 0.05, 0.14, S.frame);
    u.bar(b, p, q, FORE + 2.5, FORE + 2.62, 0.05, 0.14, S.frame);
  }
  b.barrier([u.xz(0), u.xz(u.len)], FORE - 1, SOFFIT);
  const floor = clean([[-122, -390], [-130.6, -389], [-131.4, -371], [-126.4, -371.2], [-121.1, -387]]);
  b.prism(floor, FORE - 2.2, FORE, S.concrete, { top: S.tile });
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 3; j++) {
      const p = u.xz(1.5 + i * 2.5 + (j % 2) * 0.8, 1.4 + j * 1.7);
      if (i === 0 && j > 1) continue;
      b.box([p[0], SOFFIT - 0.37, p[1]], [1.3, 0.03, 0.12], S.lamp, { yaw: Math.atan2(u.t[1], u.t[0]), reach: 'near' });
    }
}

/** The long grey wall with the name, hung over the drop-off on a V-shaped leg. */
function signBlock(b: Builder) {
  const w = new Plane(B, E),
    y0 = SOFFIT + 0.05;
  w.rect(b, 0, w.len, y0, LID, 0, S.fold);
  const courses: number[] = [];
  for (let y = y0; y < LID + 0.3; y += (LID + 0.75 - y0) / 11) courses.push(y);
  courses.push(LID + 0.75);
  // Slabs with slanting ends, drawn as leaning quads in courses.
  courses.slice(0, -1).forEach((y, k) => {
    const h = courses[k + 1] - y,
      lean = 0.32 * (k % 2 ? 1 : -1);
    let u = -2 * hash(k, 11);
    for (let i = 0; u < w.len; i++) {
      const e = u + 1.4 + 1.9 * hash(k, i, 4),
        c = (x: number) => Math.max(0, Math.min(w.len, x));
      w.quad(b, [[c(u + 0.02), y + 0.012, 0.03], [c(e - 0.02), y + 0.012, 0.03], [c(e - 0.02 + lean), y + h - 0.012, 0.03], [c(u + 0.02 + lean), y + h - 0.012, 0.03]], S.metal[Math.floor(hash(k, i) * 4) % 4], 'mid');
      u = e;
    }
  });
  b.barrier([B, E], y0, LID);
  b.text('UNIVERSITY', { at: w.p(0.55, LID - 2, 0.12), along: w.t, height: 0.78, depth: 0.14, surface: S.letter, font: 'helvetiker_bold', spacing: 0.98, reach: 'far' });
  b.text('SPORTS CENTRE', { at: w.p(1.35, LID - 3.1, 0.12), along: w.t, height: 0.78, depth: 0.14, surface: S.letter, font: 'helvetiker_bold', spacing: 0.98, reach: 'far' });
  // Brown edge of the floor above the drop-off, standing forward.
  w.bar(b, -0.3, w.len + 5.2, SOFFIT - 0.5, SOFFIT + 0.05, -0.5, 1.1, S.slab, 'far');
  // V-shaped leg, dark metal, wide at the top.
  const [c, d0, d1] = [11.4, 0.9, -1.0];
  const q = (u: number, y: number, o: number) => w.p(c + u, y, o);
  for (const o of [d0, d1])
    facet(b, [q(-1.1, FORE - 0.8, o), q(1.1, FORE - 0.8, o), q(2.4, SOFFIT - 0.4, o), q(-2.4, SOFFIT - 0.4, o)], S.metal[3], [w.n[0] * Math.sign(o), 0, w.n[1] * Math.sign(o)]);
  for (const s of [-1, 1]) facet(b, [q(1.1 * s, FORE - 0.8, d0), q(1.1 * s, FORE - 0.8, d1), q(2.4 * s, SOFFIT - 0.4, d1), q(2.4 * s, SOFFIT - 0.4, d0)], S.lip, [w.t[0] * s, -0.3, w.t[1] * s]);
  b.barrier([w.xz(c - 1.3, d0), w.xz(c + 1.3, d0), w.xz(c + 1.3, d1), w.xz(c - 1.3, d1)], FORE - 0.8, SOFFIT, true);
  // Black bollards along the drop-off.
  for (let i = 0; i < 6; i++) {
    const p = w.xz(1.6 + i * 1.5, 0.35);
    b.column(p[0], p[1], 0.08, FORE - 0.4, FORE + 0.9, S.bollard, 'near');
  }
  // Curved cream parapet on the way up from Sports Drive.
  const curve: P2[] = [[-129.6, -388.9], [-132, -391.8], [-135.2, -393.8], [-138.6, -394.6]];
  for (let i = 0; i + 1 < curve.length; i++) {
    const v = new Plane(curve[i + 1], curve[i]),
      r = new Plane(curve[i], curve[i + 1]);
    for (const x of [v, r]) x.rect(b, 0, x.len, FORE - 2.2, FORE + 0.95, 0.12, S.cream);
    v.bar(b, 0, v.len, FORE + 0.95, FORE + 1.05, -0.16, 0.16, S.creamCap, 'mid');
    b.barrier([curve[i], curve[i + 1]], FORE - 2, FORE + 1);
  }
}

/** Lift and stair tower: three grey bands whose edges slant, dark window strips between, a slim chimney at the west end. */
function tower(b: Builder) {
  const top = (u: number) => 35.7 + 0.46 * u, // u from the west end
    north = new Plane(N, T),
    L = north.len,
    y = (base: number) => (u: number) => base + 0.33 * (L - u); // plane runs east to west
  const body = clean([T, N, [-111.2, -380.6], [-119.9, -378.6]]);
  b.prism(body, 13.5, 35.4, S.fold, { top: S.roof });
  const lines: [number, number, boolean][] = [[13.5, 17.4, true], [17.4, 19.2, false], [19.2, 23.4, true], [23.4, 25.2, false], [25.2, 29.4, true], [29.4, 31.2, false]];
  const face = (w: Plane, up: (u: number) => (b0: number) => number, crown: (u: number) => number) => {
    for (const [lo, hi, solid] of lines) {
      const f = (v: number) => (u: number) => (v === 13.5 ? v : up(u)(v));
      if (solid) strips(b, w, 0, w.len, f(lo), f(hi), 0.45, S.tower, S.towerLine, [0.45, 1.2]);
      else {
        w.quad(b, [[0, f(lo)(0), 0.08], [w.len, f(lo)(w.len), 0.08], [w.len, f(hi)(w.len), 0.08], [0, f(hi)(0), 0.08]], S.glassDark);
        for (let u = 0.9; u < w.len; u += 1.35) w.quad(b, [[u, f(lo)(u), 0.12], [u + 0.07, f(lo)(u), 0.12], [u + 0.07, f(hi)(u), 0.12], [u, f(hi)(u), 0.12]], S.towerLine, 'near');
      }
      for (const v of [lo, hi]) if (v !== 13.5) w.quad(b, [[0, f(v)(0), 0.08], [w.len, f(v)(w.len), 0.08], [w.len, f(v)(w.len), 0.48], [0, f(v)(0), 0.48]], S.lip, 'mid', [0, (v === lo) === solid ? -1 : 1, 0]);
    }
    strips(b, w, 0, w.len, (u) => up(u)(31.2), crown, 0.45, S.tower, S.towerLine, [0.45, 1.2]);
  };
  // North face: u runs east to west as seen from the road.
  face(north, (u) => (v) => y(v - 3.0)(u) + 0, (u) => top(L - u));
  const east = new Plane([-111.2, -380.6], N);
  face(east, () => (v) => v - 3 + 0.33 * L, () => top(L));
  // Back of the raised parapet.
  const rear = new Plane(T, N);
  rear.quad(b, [[0, 35.3, -0.1], [L, 35.3, -0.1], [L, top(L), -0.1], [0, top(0), -0.1]], S.fold, 'far');
  for (const [u, o] of [[L, 0]] as const) rear.quad(b, [[u, 35.3, -0.1], [u, 35.3, 0.45], [u, top(L), 0.45], [u, top(L), -0.1]].map(([a, c, d]) => [a, c, -d - 0.1 * o] as const), S.tower[0], 'far', [rear.t[0], 0, rear.t[1]]);
  // Lower eastern block, set back.
  const low = clean([[-112, -386.4], [N2[0], N2[1] + 1], [-106.96, -380.78], [-111.2, -380.6]]);
  b.prism(low, 13.5, 37.4, S.tower[1], { top: S.roof });
  const w2 = new Plane([N2[0], N2[1] + 1], [-112, -386.4]);
  for (const v of [22, 28.2, 32.4]) w2.bar(b, 0, w2.len, v, v + 1.5, 0, 0.04, S.glassDark, 'far');
  // Chimney fin.
  const c = clean([[-121, -385.2], [-118.7, -385.9], [-118.1, -383.7], [-120.4, -383.1]]);
  b.prism(c, 30, 41.8, S.tower[2], { top: S.lip });
}

const Z0 = -374.8,
  Z1 = -313.4,
  RIB = 2.36;
/** Outline of the vault from its foot on the west to the ridge, read off both photos at the north end. */
const CURVE: P2[] = [[-133.75, 22.5], [-133.45, 24.9], [-133, 27.2], [-132.5, 29.3], [-131.9, 31.2], [-131, 33.6], [-129.9, 36], [-128.7, 38.6], [-127.4, 41]];
/** The ridge sinks towards the south, slowly at first. */
const sink = (z: number) => 5 * ((z - Z0) / (Z1 - Z0)) ** 1.6;
const along = (i: number, z: number, d = 0): P3 => {
  const [x, y] = CURVE[i],
    [px, py] = CURVE[Math.max(0, i - 1)],
    [qx, qy] = CURVE[Math.min(CURVE.length - 1, i + 1)],
    L = Math.hypot(qx - px, qy - py),
    f = (y - CURVE[0][1]) / (41 - CURVE[0][1]);
  return [x - ((qy - py) / L) * d + 0.02 * (z - Z0), y - f * sink(z) + ((qx - px) / L) * d, z];
};
const mix = (p: P3, q: P3, t: number): P3 => [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)];

function vault(b: Builder) {
  const n = Math.round((Z1 - Z0) / RIB),
    zs = Array.from({ length: n + 1 }, (_, i) => lerp(Z0, Z1, i / n)),
    last = CURVE.length - 1,
    west: P3 = [-1, 0.4, 0],
    east: P3 = [0.5, 1, 0];
  const eave = (z: number): P3 => [-111.6, 34, z];
  for (let k = 0; k < n; k++) {
    const [p, q] = [zs[k], zs[k + 1]];
    // Dark skin, then slats that stand off it and lean like open blinds.
    for (let i = 0; i < last; i++) {
      facet(b, [along(i, p), along(i, q), along(i + 1, q), along(i + 1, p)], S.behind, west);
      const m = Math.max(1, Math.round(dist2(CURVE[i], CURVE[i + 1]) / 0.62));
      for (let j = 0; j < m; j++) {
        const [t0, t1] = [j / m, (j + 0.62) / m],
          lo = (z: number) => mix(along(i, z, 0.42), along(i + 1, z, 0.42), t0),
          hi = (z: number) => mix(along(i, z, 0.2), along(i + 1, z, 0.2), t1);
        facet(b, [lo(p), lo(q), hi(q), hi(p)], S.slat[(k * 7 + i * 3 + j) % 3], west, 'far');
      }
    }
    // Far slope down to the hall roof.
    facet(b, [along(last, p), along(last, q), eave(q), eave(p)], S.roof, east);
  }
  // Curved ribs, a little proud of the slats and running on past the ridge.
  for (const z of zs) {
    const h = 0.12,
      tip = (s: number, d: number): P3 => {
        const [c, e] = [along(last - 1, z, d), along(last, z, d)],
          v = mix(c, e, 1 + 0.9 / dist2([c[0], c[1]], [e[0], e[1]]));
        return [v[0], v[1], v[2] + s];
      },
      at = (i: number, s: number, d: number): P3 => {
        if (i > last) return tip(s, d);
        const v = along(i, z, d);
        return [v[0], v[1], v[2] + s];
      };
    for (let i = 0; i <= last; i++) {
      facet(b, [at(i, -h, 0.5), at(i, h, 0.5), at(i + 1, h, 0.5), at(i + 1, -h, 0.5)], S.rib, west);
      for (const s of [-h, h]) facet(b, [at(i, s, -0.05), at(i, s, 0.5), at(i + 1, s, 0.5), at(i + 1, s, -0.05)], S.rib, [0, 0, s], 'far');
      facet(b, [at(i, -h, -0.05), at(i, h, -0.05), at(i + 1, h, -0.05), at(i + 1, -h, -0.05)], S.rib, [1, -0.4, 0], 'mid');
    }
    facet(b, [at(last + 1, -h, 0.5), at(last + 1, h, 0.5), at(last + 1, h, -0.05), at(last + 1, -h, -0.05)], S.rib, [0.3, 1, 0], 'mid');
  }
  // Ends: glass in a grid under the roof, solid grey below.
  for (const [z, s] of [[Z0, -1], [Z1, 1]] as const) {
    const pts = CURVE.map((_, i) => along(i, z)),
      e = eave(z),
      base = 30.4;
    const x0 = (y: number) => {
      const i = pts.findIndex((p, k) => k > 0 && p[1] >= y);
      const [p, q] = [pts[Math.max(0, i - 1)], pts[Math.max(1, i)]];
      return lerp(p[0], q[0], (y - p[1]) / (q[1] - p[1]));
    };
    const ridge = pts[last],
      x1 = (y: number) => (y <= e[1] ? e[0] : lerp(e[0], ridge[0], (y - e[1]) / (ridge[1] - e[1])));
    const rows = [22.5, base, 32, 33.6, 35, 36.5, 38, 39.5, 40.9].filter((y) => y < ridge[1] - 0.05);
    rows.push(ridge[1]);
    for (let i = 0; i + 1 < rows.length; i++) {
      const [a, c] = [rows[i], rows[i + 1]];
      facet(b, [[x0(a), a, z], [x1(a), a, z], [x1(c), c, z], [x0(Math.min(c, ridge[1] - 0.01)), c, z]], a < base ? S.fold : S.glassDark, [0, 0, s]);
      if (a >= base) b.face([[x0(a), a, z + s * 0.05], [x1(a), a, z + s * 0.05], [x1(a), a + 0.1, z + s * 0.05], [x0(a), a + 0.1, z + s * 0.05]], [0, 0, s], S.frame, 'mid');
    }
    for (let x = -130.5; x < e[0]; x += 1.7) {
      const y = x < ridge[0] ? CURVE.reduce((m, _, i) => (i && pts[i][0] >= x && m < 0 ? lerp(pts[i - 1][1], pts[i][1], (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0])) : m), -1) : lerp(ridge[1], e[1], (x - ridge[0]) / (e[0] - ridge[0]));
      if (y > base) b.face([[x, base, z + s * 0.06], [x + 0.1, base, z + s * 0.06], [x + 0.1, y, z + s * 0.06], [x, y, z + s * 0.06]], [0, 0, s], S.frame, 'mid');
    }
    // Barge edge from ridge to eave.
    blade(b, [[ridge[0], ridge[1] + 0.1, z + s * 0.5], [e[0], e[1] + 0.1, z + s * 0.5], [e[0], e[1] - 0.5, z + s * 0.5], [ridge[0], ridge[1] - 0.6, z + s * 0.5]], S.rib, 'always');
    facet(b, [[ridge[0], ridge[1] + 0.1, z + s * 0.5], [e[0], e[1] + 0.1, z + s * 0.5], [e[0], e[1] + 0.1, z], [ridge[0], ridge[1] + 0.1, z]], S.rib, [0, 1, 0], 'far');
  }
  b.barrier([[-133.6, Z0], [-132.6, Z1]], 22.5, 33);
  // What the vault stands on: cream wall from the ground up, west of the hall.
  const base = clean([E, [-127.9, -353.66], [-127.74, -333.95], [-132.2, -333.26], [-131.18, -312.86], [-111.29, -313.72], [-110, -380.7], [-119.9, -378.6], [-124, -371]]);
  b.prism(base, 13.5, 22.5, S.cream, { top: S.concrete });
  const foot = new Plane([-133.7, -353.5], [-132.6, Z1]);
  foot.rect(b, 0, foot.len, 21.9, 22.6, 0.1, S.lip);
  // South of the corner room the slats carry on down to the bank.
  for (let i = 0; i < 17; i++) {
    const w = foot,
      u0 = (i * w.len) / 17;
    w.rect(b, u0, u0 + w.len / 17, 18.4, 21.9, -0.1, S.behind);
    for (let y = 18.7; y < 21.7; y += 0.62) w.quad(b, [[u0, y, 0.25], [u0 + w.len / 17, y, 0.25], [u0 + w.len / 17, y + 0.38, 0.05], [u0, y + 0.38, 0.05]], S.slat[(i + Math.round(y)) % 3], 'far');
    w.bar(b, u0 - 0.17, u0 + 0.17, 18, 21.9, -0.1, 0.55, S.rib, 'far');
  }
  b.barrier([foot.xz(0), foot.xz(foot.len)], 17.5, 22);
}

/** Glass room on a cream base at the west corner. */
function cornerRoom(b: Builder) {
  const ring = clean([G, G2, [-127.92, -353.66], [-127.5, -371], [E[0], E[1] - 0.05]]);
  b.prism(ring, FORE - 2.5, 23.8, S.cream, { top: S.concrete });
  b.prism(offset(ring, -0.08), 23.8, 26.7, S.glass, { top: false });
  b.prism(offset(ring, 0.25), 26.7, 27.15, S.lip, { top: S.roof, bottom: S.lip });
  b.prism(offset(ring, 0.06), 23.75, 23.95, S.lip, { collide: false });
  for (const w of [new Plane(E, G), new Plane(G, G2)]) {
    const n = Math.round(w.len / 1.15);
    for (let i = 0; i <= n; i++) w.bar(b, (i * w.len) / n - 0.04, (i * w.len) / n + 0.04, 23.9, 26.7, -0.1, 0.05, S.frame, 'mid');
  }
}

/** Level 3 sports hall over the pool, with a red north wall and solar panels on its roof. */
function hall(b: Builder) {
  const nw: P2 = [-110, -380.6],
    ne: P2 = [-78.19, -379.9],
    se: P2 = [-73.23, -317.15],
    sw: P2 = [-111.29, -313.72],
    ring = clean([nw, [-95.19, -382.12], [-90.62, -383.36], ne, se, sw]);
  b.prism(ring, HALL, HALL_TOP, S.tower[1], { top: S.deck });
  const top = (x: number) => HALL_TOP + 0.4 + ((x + 110) / 32) * 2.4;
  for (const [p, q] of [[ne, [-90.62, -383.36]], [[-90.62, -383.36], [-95.19, -382.12]], [[-95.19, -382.12], nw]] as [P2, P2][]) {
    const w = new Plane(p, q);
    strips(b, w, 0, w.len, () => HALL + 4.6, (u) => top(w.xz(u)[0]), 0.05, S.terracotta, S.behind, [0.8, 1.6]);
    strips(b, w, 0, w.len, () => HALL - 0.2, () => HALL + 4.3, 0.05, S.tower, S.towerLine, [0.8, 1.6]);
    const r = new Plane(q, p);
    r.quad(b, [[0, HALL_TOP, -0.02], [r.len, HALL_TOP, -0.02], [r.len, top(p[0]), -0.02], [0, top(q[0]), -0.02]], S.behind, 'far');
  }
  for (const [p, q] of [[se, ne], [sw, se]] as [P2, P2][]) {
    const w = new Plane(p, q);
    strips(b, w, 0, w.len, () => HALL - 0.2, () => HALL_TOP - 2.7, 0.05, S.tower, S.towerLine, [0.9, 1.8]);
    w.rect(b, 0, w.len, HALL_TOP - 2.7, HALL_TOP - 0.9, 0.03, S.glassDark);
    for (let u = 0; u < w.len; u += 1.8) w.bar(b, u, u + 0.08, HALL_TOP - 2.7, HALL_TOP - 0.9, 0, 0.1, S.towerLine, 'near');
    w.bar(b, 0, w.len, HALL_TOP - 0.9, HALL_TOP + 0.45, -0.3, 0.3, S.lip, 'far');
  }
  for (const field of SOLAR_FIELDS) b.prism(field.map(([x, z]): P2 => [Math.max(x, -109.8), z]), HALL_TOP, HALL_TOP + 0.3, PAL.solar, { reach: 'far', collide: false });
  // South block by the covered bridges.
  const south = clean([[-131.18, -312.9], [-126.2, -313.2], [-125.69, -291.6], [-110.6, -303.95], [-111.29, -313.72]]);
  b.prism(south, 14, 27, S.tower[1], { top: S.roof });
  for (const [p, q] of [[[-131.18, -312.9], [-125.69, -291.6]], [[-125.69, -291.6], [-110.6, -303.95]]] as [P2, P2][]) {
    const w = new Plane(p, q);
    if (p[0] === -131.18) continue;
    strips(b, w, 0, w.len, () => 23.4, () => 27.3, 0.05, S.tower, S.towerLine, [0.8, 1.6]);
    w.rect(b, 0.5, w.len - 0.5, 20.6, 23.2, 0.04, S.glassDark, 'far');
  }
}

/** Indoor 50 m pool, open to the outdoor deck on the east between yellow and orange columns. */
function poolHall(b: Builder) {
  const axis = new Plane([-73.23, -317.15], [-78.19, -379.9]), // east side seen from the outdoor pool: u runs south to north
    at = (u: number, v: number) => axis.xz(u, -v),
    rect = (u0: number, u1: number, v0: number, v1: number) => clean([at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]),
    L = axis.len,
    D = 31.5,
    Y = POOL_DECK,
    CEIL = HALL - 0.1;
  const water = rect(8.5, 58.5, 5.6, 26.6);
  b.prism(rect(-0.4, L + 0.4, -1.2, D), Y - 2, Y, S.tile, { holes: [water] });
  b.prism(water, Y - 0.6, Y - 0.12, S.water, { collide: false, occlude: false });
  b.barrier(water, Y - 0.6, Y + 0.6, true);
  for (let i = 0; i < 9; i++) b.prism(rect(9.5, 57.5, 7.0 + i * 2.27, 7.28 + i * 2.27), Y - 0.12, Y - 0.105, S.lane, { sides: false, collide: false, occlude: false, reach: 'near' });
  // Raised white-tiled ends with starting blocks.
  for (const [u0, u1, s] of [[6.6, 8.4, 1], [58.6, 60.4, -1]] as const) {
    b.prism(rect(u0, u1, 5.6, 26.6), Y, Y + 0.3, S.white, { reach: 'mid', top: S.tile });
    for (let i = 0; i < 8; i++) {
      const [x, z] = at((u0 + u1) / 2 + 0.35 * s, 7.4 + i * 2.45);
      b.box([x, Y + 0.3, z], [0.6, 0.55, 0.45], S.white, { yaw: 0.08, reach: 'near' });
      b.box([x, Y + 0.85, z], [0.75, 0.1, 0.9], S.white, { yaw: 0.08, reach: 'near' });
    }
  }
  // Ceiling, deep cross beams, long lamp tracks.
  b.prism(rect(0, L, 0, D + 0.6), CEIL - 0.1, CEIL, S.white, { bottom: S.white, collide: false });
  for (let u = 2; u < L; u += 5.6) b.prism(rect(u, u + 0.4, 0.2, D), CEIL - 0.9, CEIL - 0.1, S.white, { bottom: S.white, reach: 'mid', collide: false, occlude: false });
  for (const v of [6, 24]) {
    b.prism(rect(3, L - 3, v, v + 0.3), CEIL - 2, CEIL - 1.7, S.lip, { bottom: S.lip, reach: 'mid', collide: false, occlude: false });
    for (let u = 6; u < L - 4; u += 5.6) b.prism(rect(u, u + 1, v - 0.02, v + 0.32), CEIL - 2.02, CEIL - 1.98, S.lamp, { bottom: S.lamp, reach: 'near', collide: false, occlude: false });
  }
  // East edge beam and the colonnade.
  b.prism(rect(-0.2, L + 0.2, -0.3, 0.9), CEIL - 1.9, HALL + 0.1, S.white, { bottom: S.white, collide: false });
  for (let i = 0; i < 8; i++) {
    const [x, z] = at(4 + i * 7.9, 1.2);
    b.column(x, z, 0.62, Y - 0.3, CEIL - 1.8, i < 2 ? S.orange : S.yellow, 'far');
  }
  // West wall with the gallery; low walls and piers at the ends.
  const r = new Plane(at(L, D), at(0, D));
  r.rect(b, 0, r.len, Y - 1, CEIL, 0.02, S.cream);
  b.barrier([at(0, D), at(L, D)], Y - 1, CEIL);
  b.prism(rect(3, L - 3, D - 3.6, D), Y + 3.3, Y + 3.6, S.concrete, { bottom: S.white });
  b.railing([at(L - 3, D - 3.55), at(3, D - 3.55)], Y + 3.6, 1.05, S.frame);
  for (const [u, s] of [[0, 1], [L, -1]] as const) {
    const e = s > 0 ? new Plane(at(0, D), at(0, 0)) : new Plane(at(L, 0), at(L, D)),
      f = s > 0 ? new Plane(at(0, 0), at(0, D)) : new Plane(at(L, D), at(L, 0));
    for (const x of [e, f]) {
      x.rect(b, 0, x.len, Y - 1, Y + 1.1, 0.12, S.cream);
      x.rect(b, 0, x.len, CEIL - 2.2, CEIL, 0.12, S.white);
    }
    e.bar(b, 0, e.len, Y + 1.1, Y + 1.2, -0.14, 0.14, S.cream, 'mid');
    b.barrier([at(u, 0), at(u, D)], Y - 1, Y + 1.2);
    for (let v = 3; v < D; v += 7) {
      const [x, z] = at(u, v);
      b.column(x, z, 0.5, Y, CEIL - 2, S.colBack, 'mid');
    }
  }
}

function buildOutdoorPools(b: Builder) {
  // Continuous concrete pool deck surrounding both outdoor pools
  const deckRing = clean([
    [-70.5, -388.5],
    [-33.5, -390.8],
    [-30.5, -310.5],
    [-66.0, -309.5],
  ]);
  b.prism(deckRing, POOL_DECK - 3.5, POOL_DECK, PAL.uscDark, {
    top: PAL.poolDeck,
    reach: 'always',
    collide: true,
    occlude: false,
  });

  // 1. 50 m Olympic Main Pool
  const mpCoping = offset(MAIN_POOL_POLY, 0.55);
  b.prism(mpCoping, POOL_DECK - 0.1, POOL_DECK + 0.14, PAL.poolCoping, {
    holes: [MAIN_POOL_POLY],
    reach: 'always',
    collide: false,
    occlude: false,
  });
  b.prism(MAIN_POOL_POLY, POOL_DECK - 0.25, POOL_DECK + 0.06, PAL.poolWater, {
    reach: 'always',
    collide: false,
    occlude: false,
  });

  // 8 Olympic lane ropes + white starting blocks at both ends of the 50 m pool
  const o = obb(MAIN_POOL_POLY);
  const longIsU = o.hu >= o.hv;
  const ax: P2 = longIsU ? o.u : [-o.u[1], o.u[0]];
  const ay: P2 = [-ax[1], ax[0]];
  const halfL = (longIsU ? o.hu : o.hv) - 0.6;
  const halfW = (longIsU ? o.hv : o.hu) - 0.5;
  const yaw = Math.atan2(ax[1], ax[0]);

  for (let lane = 1; lane <= 7; lane++) {
    const f = lerp(-halfW, halfW, lane / 8);
    const lx = o.c[0] + ay[0] * f;
    const lz = o.c[1] + ay[1] * f;
    b.box([lx, POOL_DECK + 0.06, lz], [halfL * 2, 0.06, 0.14], lane === 4 ? PAL.poolOrange : PAL.poolLane, {
      yaw,
      reach: 'near',
    });
  }
  for (let lane = 0; lane < 8; lane++) {
    const f = lerp(-halfW, halfW, (lane + 0.5) / 8);
    for (const endSign of [-1, 1]) {
      const bx = o.c[0] + ax[0] * (endSign * (halfL + 0.85)) + ay[0] * f;
      const bz = o.c[1] + ax[1] * (endSign * (halfL + 0.85)) + ay[1] * f;
      b.box([bx, POOL_DECK + 0.12, bz], [0.68, 0.55, 0.62], PAL.poolCoping, { yaw, reach: 'near' });
    }
  }

  // 2. Adjacent Outdoor Training Pool (north of Main Pool)
  const tpCoping = offset(TRAIN_POOL_POLY, 0.45);
  b.prism(tpCoping, POOL_DECK - 0.1, POOL_DECK + 0.14, PAL.poolCoping, {
    holes: [TRAIN_POOL_POLY],
    reach: 'always',
    collide: false,
    occlude: false,
  });
  b.prism(TRAIN_POOL_POLY, POOL_DECK - 0.25, POOL_DECK + 0.06, PAL.poolWater, {
    reach: 'always',
    collide: false,
    occlude: false,
  });
}
