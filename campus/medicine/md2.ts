import { clean, defineBuilding, dist2, hash, surf, type Builder, type P2 } from '../../bake/builder.ts';
import { louvres, Plane } from '../parts.ts';
import { PAL } from './kit.ts';

/**
 * MD2: a cube of pale blue glass on the ramp of Medical Drive, set against a windowless body clad in warm grey stone slabs of
 * mixed heights, some standing out so that they throw thin shadows. The west part goes up one storey more.
 *
 * Heights were read off the 2022 street photo (md2 01) from (626.5, 182.9): cube 45 m, stone strip 42.3 m. The photo's
 * bearing agrees with the mapped corners to about two degrees.
 */
const A: P2 = [566.08, 208.93],
  C: P2 = [574.59, 184.45],
  E1 = new Plane(A, C), // east side, south to north
  STRIP = 5.1,
  CUBE = 45,
  BODY = 42.3,
  TALL = 47.4,
  FOOT = 26.4;

const S = {
  glass: surf('glass', '#86A6C8'),
  glassBand: surf('glass', '#7597BB'),
  fin: surf('metal', '#E9EDF0'),
  line: surf('metal', '#9FB3C6'),
  stone: ['#C2B5AD', '#B7AAA2', '#CBBFB6', '#BDB0A8'].map((h) => surf('concrete', h)),
  back: surf('concrete', '#9E918A'),
  blue: surf('glass', '#A9C0CE'),
  white: surf('render', '#D9D7D2'),
  canopy: surf('metal', '#33363A'),
  brown: surf('render', '#5D4A42'),
  letter: surf('sign', '#F2F3F1'),
  louvre: surf('metal', '#7C6A62'),
  dark: surf('metal', '#3B3634'),
  shutter: surf('louvre', '#B7A583'),
  door: surf('render', '#DADBD8'),
  cap: surf('metal', '#8FA9A6'),
};

/** Inner corner where the tall part begins, on the south wall and on the north wall. */
const SW: P2 = [520.11, 192.51],
  K1 = new Plane(SW, A), // south wall, west to east
  JOINT = 5.6;
const south = K1.xz(JOINT),
  north: P2 = [533.2, 169.1];
/** The mapped outline bulges to z 194.7 on the south side; it is kept behind 193.5 so that the mapped steps (w1311975805) come free. */
const LOWER = clean([A, C, north, south]),
  UPPER = clean([south, north, [514.88, 162.42], [512.94, 167.44], [506.53, 164.9], [503.09, 174.75], [501.3, 173.85], [496.68, 186.98], [511.01, 192.51], [512.1, 193.5], [519.9, 193.4], SW]);

export default defineBuilding({
  id: 'medicine-md2',
  replaces: ['w141912951'],
  sources: [
    'realism refs md2/01 (KartaView, 7 July 2022, CC BY-SA): glass cube, stone strip with MD2, ramp wall, dark canopy at the corner',
    'realism refs md2/02, 03 (KartaView, 2019, CC BY-SA): glass with white upright fins, stone slabs, letters',
    'realism refs md2/04 (KartaView, 7 July 2022, CC BY-SA): south wall, relief slabs, pale blue glazed slot, taller west part with louvre, shutter and door',
    'OSM w141912951: outline, 4 levels',
  ],
  guesses: [
    'uphill side and west side: the same stone slabs without windows',
    'where the glazed slot and the taller part begin: read from one photo, good to about 2 m',
    'roof; how far the glass runs along the north side',
    'the bulge of the mapped outline on the south side is held back 1.2 m to keep the mapped steps free',
  ],
  build(b, site) {
    b.prism(LOWER, 21, BODY, S.back, { top: PAL.roofDeck });
    b.prism(UPPER, 24, TALL, S.back, { top: PAL.roofDeck });
    for (const [ring, top] of [[LOWER, BODY], [UPPER, TALL]] as const)
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length],
          inner = [p, q].every((c) => dist2(c, south) < 0.1 || dist2(c, north) < 0.1);
        if (inner && ring === LOWER) return;
        const w = Plane.edge(p, q),
          from = inner ? BODY + 0.2 : 23;
        stone(b, w, 0, w.len, from, top);
        w.bar(b, 0, w.len, top - 0.02, top + 0.14, -0.4, 0.2, S.cap, 'far');
      });
    cube(b);
    southSide(b, (x, z) => site.ground(x, z));
    // White wall between the ramp road and the path to the door, with small square lamps let into it.
    const line: P2[] = [[571.4, 210.6], [575.1, 205], [582.2, 196.1], [583.4, 191]];
    for (let i = 0; i + 1 < line.length; i++) {
      const [p, q] = [line[i], line[i + 1]],
        w = new Plane(p, q),
        [y0, y1] = [site.ground(p[0], p[1]) + 1.05, site.ground(q[0], q[1]) + 1.05];
      for (const o of [0, -0.25]) w.quad(b, [[0, y0 - 3, o], [w.len, y1 - 3, o], [w.len, y1, o], [0, y0, o]], S.white, 'always', o ? [-w.n[0], 0, -w.n[1]] : w.out);
      w.quad(b, [[0, y0, 0], [w.len, y1, 0], [w.len, y1, -0.25], [0, y0, -0.25]], S.white, 'far', [0, 1, 0]);
      for (let u = 2; u < w.len; u += 3.5) w.rect(b, u, u + 0.2, y0 + ((y1 - y0) * u) / w.len - 0.4, y0 + ((y1 - y0) * u) / w.len - 0.2, 0.01, S.dark, 'near');
      b.barrier([p, q], Math.min(y0, y1) - 3, Math.max(y0, y1));
    }
    // The mapped path ends at a door in the east side.
    const y = site.ground(571.5, 195.1);
    E1.rect(b, 13.4, 16.2, y - 0.2, y + 2.35, 0.07, S.glassBand, 'far');
    for (const u of [13.4, 14.78, 16.15]) E1.bar(b, u, u + 0.06, y - 0.2, y + 2.35, 0.05, 0.14, S.canopy, 'mid');
  },
});

/** Slabs in courses of mixed height; about one in three stands forward by 5 to 15 cm. */
function stone(b: Builder, w: Plane, u0: number, u1: number, y0: number, y1: number, clear?: (a: number, z: number) => boolean) {
  const seed = w.l[0] + w.l[1] * 2;
  let y = y0;
  for (let k = 0; y < y1 - 0.05; k++) {
    let h = 0.7 + 0.75 * hash(seed, k);
    if (y1 - y - h < 0.6) h = y1 - y;
    let u = u0 - 2 * hash(k, seed);
    for (let i = 0; u < u1; i++) {
      const e = u + 1.9 + 1.7 * hash(seed, k, i),
        [a, z] = [Math.max(u0, u) + 0.012, Math.min(u1, e) - 0.012],
        r = hash(i, k, seed);
      u = e;
      if (z - a < 0.05 || (clear && !clear(a, z))) continue;
      const s = S.stone[Math.floor(hash(k, i, seed) * 4) % 4];
      if (r > 0.68) w.bar(b, a, z, y + 0.012, y + h - 0.012, 0, 0.06 + 0.3 * (r - 0.68), s, 'mid');
      else w.rect(b, a, z, y + 0.012, y + h - 0.012, 0.03, s, 'mid');
    }
    y += h;
  }
}

function cube(b: Builder) {
  const back = 20,
    depth: P2 = [-0.938, -0.347],
    p = E1.xz(STRIP, 0.6),
    q = E1.xz(E1.len + 0.3, 0.6),
    ring = clean([p, q, [q[0] + depth[0] * back, q[1] + depth[1] * back], [p[0] + depth[0] * back, p[1] + depth[1] * back]]);
  b.prism(ring, FOOT, CUBE, S.glass, { top: PAL.roofDeck, bottom: S.canopy });
  b.prism(ring, CUBE, CUBE + 0.15, S.fin, { top: PAL.roofDeck });
  ring.forEach((a, i) => {
    const c = ring[(i + 1) % ring.length],
      w = Plane.edge(a, c),
      east = w.n[0] > 0.8,
      side = w.n[1] < -0.8;
    if (!east && !side) {
      if (w.n[0] < -0.8 || w.n[1] > 0.8) for (let u = 1.5; u < w.len; u += 1.5) w.rect(b, u, u + 0.06, BODY, CUBE, 0.04, S.fin, 'mid');
      return;
    }
    const n = Math.round(w.len / 1.4);
    for (let k = 0; k <= n; k++) w.bar(b, Math.max(0, (k * w.len) / n - 0.035), Math.min(w.len, (k * w.len) / n + 0.035), FOOT, CUBE, 0, 0.16, S.fin, 'mid');
    // Faint floors: a slightly deeper blue band behind each slab, and hairline transoms.
    for (let y = FOOT + 3.4; y < CUBE - 1; y += 4) w.rect(b, 0.03, w.len - 0.03, y, y + 1.1, 0.02, S.glassBand, 'far');
    for (let y = FOOT + 1.9; y < CUBE - 0.4; y += 2) w.rect(b, 0.03, w.len - 0.03, y, y + 0.035, 0.03, S.line, 'near');
    w.bar(b, 0, w.len, FOOT - 0.02, FOOT + 0.16, 0, 0.18, S.fin, 'mid');
  });
  // Dark flat canopy at the north-east corner over a brown wall.
  E1.bar(b, E1.len - 8, E1.len + 3, FOOT - 0.35, FOOT - 0.05, -1, 3, S.canopy, 'far');
  E1.rect(b, E1.len - 8, E1.len, 21, FOOT - 0.35, 0.05, S.brown);
  // The name on the stone strip.
  b.text('MD2', { at: E1.p(1.35, 37.2, 0.24), along: E1.t, height: 0.85, depth: 0.1, surface: S.letter, font: 'helvetiker_bold', spacing: 1.02, reach: 'far' });
}

function southSide(b: Builder, g: (x: number, z: number) => number) {
  // Pale blue glazed slot where the tall part meets the lower one.
  K1.rect(b, JOINT - 0.9, JOINT + 0.9, 23, BODY - 0.5, 0.2, S.blue);
  for (let y = 25; y < BODY - 0.6; y += 1.15) K1.rect(b, JOINT - 0.9, JOINT + 0.9, y, y + 0.05, 0.215, S.line, 'near');
  for (const u of [JOINT - 0.95, JOINT + 0.87]) K1.bar(b, u, u + 0.08, 23, BODY - 0.4, 0, 0.3, S.fin, 'far');
  // Tall part: glass at its west corner, then shutter, louvre and a white door in the stone.
  const w = new Plane([496.68, 186.98], [511.01, 192.51]),
    y = g(w.xz(6, 1)[0], w.xz(6, 1)[1]);
  w.bar(b, 0, 3.8, 30, TALL - 0.3, 0, 0.25, S.blue, 'always');
  for (let k = 0; k <= 3; k++) w.bar(b, k * 1.25, k * 1.25 + 0.07, 30, TALL - 0.3, 0.25, 0.34, S.fin, 'mid');
  for (let h = 33; h < TALL; h += 2.2) w.rect(b, 0, 3.8, h, h + 0.05, 0.26, S.line, 'near');
  w.rect(b, 4.4, 7.4, y - 0.4, y + 3.6, 0.2, S.shutter, 'far');
  louvres(b, w, 9, 10.6, y + 2.2, y + 5, 0.2, 0.06, 0.16, S.louvre, S.dark, 'near');
  w.rect(b, 9.6, 10.7, y - 0.3, y + 2.05, 0.21, S.door, 'mid');
}
