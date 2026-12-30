import { clean, defineBuilding, dist2, hash, offset, surf, type Builder } from '../../bake/builder.ts';
import { louvres, Plane } from '../parts.ts';
import { groundRange, localRect, PAL } from './kit.ts';

/**
 * MD11, Clinical Research Centre, as re-clad before 2022: every floor wrapped in long metal strips of three greys with thin
 * ledges standing out, dark window ribbons under flat hoods, and a cube of dark perforated metal at the Medical Drive corner.
 *
 * Levels were read off the 2022 street photo from (643.9, 39) after fixing its heading on the cube corner (627.6, 48.4) and
 * the east end of the north wall (610.2, 40.4). Good to about half a metre.
 */
const F0 = 17.2,
  STOREY = 4.2,
  RIBBONS = 7,
  TOP = 49,
  WING_TOP = 26.6,
  CUBE_TOP = 26.3;

const S = {
  light: surf('metal', '#B9BCC2'),
  pale: surf('metal', '#C9CBCF'),
  mid: surf('metal', '#9396A3'),
  blue: surf('metal', '#7F8795'),
  dark: surf('metal', '#55626F'),
  ledge: surf('metal', '#D3D6DA'),
  hood: surf('metal', '#3F464E'),
  glass: surf('glass', '#2F4C5C'),
  frame: surf('metal', '#2A2F35'),
  orange: surf('metal', '#C46F55'),
  mesh: [surf('metal', '#6A656F'), surf('metal', '#625D67'), surf('metal', '#716C76')],
  meshBack: surf('metal', '#47434C'),
  meshRow: surf('metal', '#85808A'),
  slate: [surf('metal', '#66717D'), surf('metal', '#5E6975'), surf('metal', '#6D7884')],
  plinth: surf('concrete', '#8C8D90'),
  door: surf('metal', '#4A4D52'),
  letter: surf('sign', '#D9DCE0'),
  steel: surf('metal', '#A9AEB2'),
};
/** Tone of each course, bottom to top, repeated: fine pale bands on the tower, broad dark ones on the wing. */
const FINE = [S.light, S.blue, S.pale, S.mid, S.light, S.blue],
  BROAD = [S.mid, S.dark, S.light, S.blue, S.mid, S.dark, S.blue];

const MAIN = clean([[609.35, 98.94], [605.68, 97.62], [570.76, 84.98], [569.66, 84.58], [588.48, 32.54], [610.21, 40.4], [609.65, 41.95], [607.25, 49.11], [618.37, 74.02], [616.6, 78.94]]);
const WING = clean([[609.65, 41.95], [627.62, 48.45], [618.37, 74.02], [607.25, 49.11]]);

/** Metal strips in courses. Most of a course shares one tone; odd pieces take the next one, so the bands shift. */
function strips(b: Builder, w: Plane, u0: number, u1: number, y0: number, y1: number, o: number, course: number, long: number, shift = 0, tones = course > 0.45 ? BROAD : FINE) {
  const n = Math.max(1, Math.round((y1 - y0) / course)),
    h = (y1 - y0) / n,
    seed = w.l[0] * 3.1 + w.l[1];
  for (let k = 0; k < n; k++) {
    const y = y0 + k * h,
      row = Math.round(y / course) + shift;
    let u = u0 - long * hash(seed, row);
    for (let i = 0; u < u1; i++) {
      const e = u + long * (0.35 + 1.1 * hash(seed, row, i)),
        s = tones[(row + (hash(row, i, seed) > 0.72 ? 2 : 0)) % tones.length];
      w.rect(b, Math.max(u0, u), Math.min(u1, e) - 0.015, y + 0.012, y + h - 0.012, o, s, 'mid');
      u = e;
    }
  }
}
/** Thin ledges in broken lengths. */
function ledge(b: Builder, w: Plane, u0: number, u1: number, y: number, o: number) {
  let u = u0 + 2 * hash(y, w.l[0]);
  for (let i = 0; u < u1; i++) {
    const e = Math.min(u1, u + 3 + 7 * hash(i, y, w.l[1]));
    w.bar(b, u, e, y, y + 0.09, o, o + 0.2, S.ledge, 'near');
    u = e + 0.4 + 2.5 * hash(y, i, w.l[0]);
  }
}
function ribbon(b: Builder, w: Plane, u0: number, u1: number, y0: number, y1: number, hood = 0.5) {
  w.rect(b, u0, u1, y0, y1, 0.03, S.glass);
  const n = Math.max(1, Math.round((u1 - u0) / 1.3));
  for (let i = 0; i <= n; i++) w.rect(b, u0 + ((u1 - u0) * i) / n - 0.035, u0 + ((u1 - u0) * i) / n + 0.035, y0, y1, 0.06, S.frame, 'near');
  w.bar(b, u0, u1, y1, y1 + 0.14, 0, hood, S.hood, 'far');
  w.bar(b, u0, u1, y0 - 0.12, y0, 0, 0.2, S.ledge, 'mid');
}

/** One long wall of the tower, from storey `from` up. */
function towerWall(b: Builder, w: Plane, from: number, plain: number, orange: boolean) {
  const L = w.len,
    a = L < 6 ? L : 1.1,
    z = L < 6 ? L : L - plain;
  let y = from ? F0 + from * STOREY + 0.1 : 15.4;
  for (let k = from; k < RIBBONS; k++) {
    const lo = F0 + k * STOREY + 1.2,
      hi = lo + 1.5;
    strips(b, w, 0, L, y, lo, 0.1, 0.38, 8);
    if (L >= 6) {
      ribbon(b, w, a, z, lo, hi);
      strips(b, w, 0, a, lo, hi, 0.1, 0.45, 1.1);
      strips(b, w, z + (orange ? 1 : 0), L, lo, hi, 0.1, 0.45, 2);
      if (orange) w.bar(b, z, z + 1, lo - 0.05, hi + 0.05, 0, 0.12, S.orange, 'far');
      ledge(b, w, 0.3, L - 0.3, lo - 0.98, 0.1);
      ledge(b, w, 0.3, L - 0.3, lo - 1.75, 0.1);
    } else strips(b, w, 0, L, lo, hi, 0.1, 0.45, 4.5);
    y = hi + 0.14;
  }
  strips(b, w, 0, L, y, TOP - 0.25, 0.1, 0.38, 8);
  w.bar(b, 0, L, TOP - 0.25, TOP + 0.02, -0.4, 0.22, S.ledge, 'far');
}

/** Dark perforated sheet in upright panels; rows of light dots read as thin lines from the road. */
function mesh(b: Builder, w: Plane, u0: number, u1: number, y0: number, y1: number, o: number) {
  w.rect(b, u0, u1, y0, y1, o, S.meshBack);
  const n = Math.round((u1 - u0) / 1.2),
    p = (u1 - u0) / n;
  for (let i = 0; i < n; i++) {
    const [a, z] = [u0 + i * p + 0.03, u0 + (i + 1) * p - 0.03];
    w.rect(b, a, z, y0, y1, o + 0.05, S.mesh[Math.floor(hash(i, u0, w.len) * 3) % 3], 'far');
    for (let y = y0 + 0.2; y < y1 - 0.1; y += 0.24) w.rect(b, a + 0.05, z - 0.05, y, y + 0.05, o + 0.065, S.meshRow, 'near');
  }
}

export default defineBuilding({
  id: 'medicine-md11',
  replaces: ['w141910336', 'w1559926565', 'w1559926564'],
  sources: [
    'realism refs md10-md11/01, 02 (KartaView, 7 July 2022, CC BY-SA): north wall, corner cube with MEDICINE MD 11, three-tone strips, hoods, orange end panels, louvred vertical screen on the wing',
    'realism refs md10-md11/04, 05 (KartaView, 26 July 2022, CC BY-SA): bar fence round the roof, plant box behind it',
    'dossiers/medicine/medicine-md-01.jpg (2006): entrance porch on a round column and the south link bridge, positions only',
    'OSM w141910336 / w1559926565 / w1559926564 footprints, 8 levels',
  ],
  guesses: [
    'west and south walls repeat the strips and ribbons of the north wall',
    'the east entrance porch still stands where it did in 2006, now in grey metal',
    'the service lane in front of the garage door lies lower in the photos than in our terrain, so the door is short',
    'exact order of the strip tones',
  ],
  clearTrees: [
    [
      [622, 55],
      [668, 55],
      [668, 92],
      [622, 92],
    ],
    clean([[612, 36], [637, 44], [634, 53], [627, 52], [611, 44]]),
  ],
  build(b, site) {
    const low = groundRange(site, MAIN).min - 1.5;
    b.prism(MAIN, low, TOP - 1, S.mid, { top: PAL.roofDeck });
    MAIN.forEach((p, i) => {
      const q = MAIN[(i + 1) % MAIN.length],
        w = Plane.edge(p, q),
        // Behind the low wing only the upper floors show.
        behind = [p, q].every((c) => WING.some((v) => dist2(c, v) < 0.3));
      towerWall(b, w, behind ? 2 : 0, w.len > 20 && w.n[1] < -0.8 ? 4.1 : 1.1, w.n[1] < -0.8);
      // Inside of the parapet.
      const r = new Plane(p, q);
      r.rect(b, 0.3, w.len - 0.3, TOP - 1.05, TOP, -0.4, S.mid, 'far');
      if (w.n[1] < -0.8 && w.len > 20) {
        w.slabs(b, w.len - 2.9, w.len, Array.from({ length: 13 }, (_, k) => low + 1 + (k * (TOP - 1.4 - low)) / 12), 1.4, 1.5, 0.16, S.slate, { reach: 'mid' });
        w.rect(b, w.len - 2.95, w.len, low, TOP - 0.25, 0.13, S.dark);
      }
    });
    // Bar fence set back round the roof, and the plant box.
    const fence = offset(MAIN, -2.2);
    fence.forEach((p, i) => {
      const w = Plane.edge(p, fence[(i + 1) % fence.length]);
      for (let u = 0; u < w.len; u += 0.45) w.rect(b, u, u + 0.07, TOP - 1, TOP + 1.5, 0, S.steel, 'near');
      for (let u = 0; u < w.len; u += 0.45) new Plane(p, fence[(i + 1) % fence.length]).rect(b, u, u + 0.07, TOP - 1, TOP + 1.5, 0, S.steel, 'near');
      w.bar(b, 0, w.len, TOP + 1.45, TOP + 1.55, -0.05, 0.05, S.steel, 'mid');
    });
    b.prism(localRect([597, 64], [0.34, -0.94], -14, 12, -8, 7), TOP - 1, TOP + 3.4, PAL.louvreGrey, { top: PAL.roofDeck });

    wing(b, low);
    porch(b, site.ground(616, 88));

    // Two-storey link at the south end.
    const link = clean([[599, 95.2], [604.2, 97.1], [601.5, 104.5], [596.3, 102.6]]),
      l0 = 25.4;
    b.prism(link, l0, l0 + 7.6, S.mid, { top: PAL.roofDeck, bottom: S.hood });
    link.forEach((p, i) => {
      const w = Plane.edge(p, link[(i + 1) % link.length]);
      if (w.len < 6) return;
      for (const y of [l0, l0 + 3.8]) {
        strips(b, w, 0, w.len, y, y + 1.2, 0.05, 0.4, 3);
        ribbon(b, w, 0.2, w.len - 0.2, y + 1.25, y + 2.75, 0.3);
        strips(b, w, 0, w.len, y + 2.9, y + 3.8, 0.05, 0.45, 3);
      }
    });
  },
});

/** Three-storey wing towards Medical Drive, with the dark cube on its corner. */
function wing(b: Builder, low: number) {
  b.prism(WING, low - 1, WING_TOP - 0.6, S.mid, { top: PAL.roofGreen });
  const north = new Plane([627.62, 48.45], [609.65, 41.95]),
    east = new Plane([618.37, 74.02], [627.62, 48.45]);
  for (const w of [north, east]) {
    w.bar(b, 0, w.len, WING_TOP - 0.7, WING_TOP, -0.35, 0.14, S.light, 'far');
    w.rect(b, 0, w.len, low - 1, 17.6, 0.05, S.plinth);
  }
  // North: cube, then broad stripes with one window and the garage door below it.
  const cu = 8.9;
  strips(b, north, cu, north.len, 17.6, 18.45, 0.08, 0.42, 5);
  strips(b, north, cu, cu + 1, 18.45, 19.95, 0.08, 0.5, 5);
  ribbon(b, north, cu + 1, north.len - 2, 18.45, 19.95, 0.4);
  north.bar(b, north.len - 2, north.len - 1.1, 18.4, 20, 0, 0.12, S.orange, 'far');
  strips(b, north, north.len - 1.1, north.len, 18.45, 19.95, 0.08, 0.5, 5);
  strips(b, north, cu, north.len, 20.1, WING_TOP - 0.7, 0.08, 0.58, 7);
  north.rect(b, cu + 2, cu + 6, 15, 18.05, 0.1, S.door, 'far');
  for (let y = 16; y < 18; y += 0.3) north.rect(b, cu + 2, cu + 6, y, y + 0.03, 0.115, S.frame, 'near');
  // East: the same stripes, one long low window and a mesh screen from the window to the eaves.
  const e1 = east.len - 1;
  louvres(b, east, 1, e1 - 2, 17.4, 18.2, 0.06, 0.12, 0.2, S.dark, S.frame, 'near');
  strips(b, east, 0, east.len, 18.2, 18.45, 0.08, 0.25, 7);
  ribbon(b, east, 1.4, e1 - 3.2, 18.45, 19.95, 0.55);
  strips(b, east, 0, 1.4, 18.45, 19.95, 0.08, 0.5, 5);
  strips(b, east, e1 - 3.2, east.len, 18.45, 19.95, 0.08, 0.5, 5);
  strips(b, east, 0, east.len, 20.1, WING_TOP - 0.7, 0.08, 0.58, 7, 2);
  mesh(b, east, e1 - 8.2, e1 - 6.6, 20.1, WING_TOP - 0.4, 0.12);

  // The cube: two metres proud of the wall behind it on the road side.
  const ring = clean([north.xz(-0.7, 1.1), north.xz(cu, 1.1), north.xz(cu, -1), north.xz(-0.7, -1.3)]);
  b.prism(ring, low - 1, CUBE_TOP, S.meshBack, { top: PAL.roofGreen });
  const face = new Plane(north.xz(-0.7, 1.1), north.xz(cu, 1.1)),
    side = new Plane(north.xz(-0.7, -1.3), north.xz(-0.7, 1.1)),
    cheek = new Plane(north.xz(cu, 1.1), north.xz(cu, 0));
  mesh(b, face, 0, face.len, low - 1, CUBE_TOP, 0.03);
  mesh(b, side, 0, side.len, low - 1, CUBE_TOP, 0.03);
  mesh(b, cheek, 0, cheek.len, low - 1, CUBE_TOP, 0.02);
  for (const y of [18.6, 20.9, 23.2, 25.5]) side.bar(b, 0, side.len, y, y + 0.12, 0.03, 0.14, S.meshRow, 'mid');
  for (const w of [face, side, cheek]) w.bar(b, 0, w.len, CUBE_TOP - 0.05, CUBE_TOP + 0.12, -0.3, 0.14, S.dark, 'far');
  b.text('MEDICINE MD 11', { at: face.p(0.9, CUBE_TOP - 1.35, 0.22), along: face.t, height: 0.7, depth: 0.12, surface: S.letter, font: 'helvetiker_regular', spacing: 1.02, reach: 'far' });
  // Shrubs on the roof behind the sign.
  for (let i = 0; i < 7; i++) {
    const [x, z] = north.xz(1.5 + i * 1.7, -3.2 - 1.2 * hash(i, 3)),
      r = 0.5 + 0.35 * hash(i, 5);
    b.box([x, WING_TOP - 0.7, z], [r * 2, r * 2.4, r * 1.6], PAL.roofGreen, { yaw: i, reach: 'mid', collide: false });
  }
}

/** East entrance: flat porch on one fat round column. */
function porch(b: Builder, g: number) {
  const w = new Plane([609.35, 98.94], [616.6, 78.94]),
    y = Math.max(18.4, g);
  w.rect(b, 3, w.len - 2, y, y + 3.2, 0.2, S.glass);
  for (let u = 3; u <= w.len - 2; u += 1.6) w.bar(b, u - 0.05, u + 0.05, y, y + 3.2, 0.15, 0.32, S.frame, 'mid');
  w.bar(b, 2, w.len - 1, y + 3.4, y + 4.5, 0, 7.6, S.light, 'always');
  w.bar(b, 1.95, w.len - 0.95, y + 3.38, y + 3.5, 0, 7.65, S.dark, 'mid');
  const [x, z] = w.xz(w.len - 4, 5.8);
  b.column(x, z, 0.65, g - 1.5, y + 3.4, S.pale, 'far');
}
