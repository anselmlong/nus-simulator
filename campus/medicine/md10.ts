import { blade, facet, louvres, Plane } from '../parts.ts';
import { clean, defineBuilding, hash, surf, type Builder, type P2, type P3 } from '../../bake/builder.ts';
import { groundRange, PAL } from './kit.ts';

/**
 * MD10, Department of Anatomy: a pale mint block whose Medical Drive end is one tall wall with a sloping gable, cut by a slot
 * of dark louvre boxes and balconies over a square porch. A long wing with a curved roof and three louvre bands runs west.
 * Levels come from the July 2022 street photo, solved together with MD11 (see md11.ts).
 */
const EAVE = 32.4,
  LOW_TOP = 24.8,
  PEAK = 35.8,
  /** Middle of each louvre box, and the storey between them. */
  BOX = 22.1,
  STOREY = 5.05;

const S = {
  wall: surf('render', '#D5DED8'),
  shade: surf('render', '#C3CDC8'),
  louvre: surf('metal', '#5A4840'),
  louvreBack: surf('metal', '#2E2623'),
  dark: surf('glass', '#2A3236'),
  shutter: surf('metal', '#5B4438'),
  porch: surf('render', '#DDE2DF'),
  roof: surf('metal', '#A8A9AC'),
  lean: surf('metal', '#9DB9BE'),
  joint: surf('render', '#AEB8B3'),
  letter: surf('metal', '#565C60'),
  frame: surf('metal', '#4A5257'),
  totem: surf('sign', '#E9E2CF'),
  totemTop: surf('sign', '#D9772F'),
  rail: surf('metal', '#6E8D86'),
};
const E = new Plane([624.59, 31.17], [630.69, 15.04]), // Medical Drive wall
  DEEP = -6.6,
  U0 = 5.5,
  U1 = 10.1;

export default defineBuilding({
  id: 'medicine-md10',
  replaces: ['w141908489'],
  sources: [
    'realism refs md10-md11/03 (KartaView, 7 July 2022, CC BY-SA): Medical Drive wall, slot, porch, MD10 letters, conifers, totem',
    'realism refs md10-md11/04, 05 (KartaView, 26 July 2022, CC BY-SA): north end with two dark openings under the sloping roof, curved roof and louvre bands of the wing (then under scaffolding)',
    'dossiers/medicine/medicine-md-02.jpg (2006): balconies, railings and the curved roof in daylight',
    'OSM w141908489 footprint (4 levels)',
  ],
  guesses: [
    'west and south faces: plain mint walls with window strips',
    'what stands behind the louvre bands of the north wing',
    'the totem in front is too small to read and stands blank',
  ],
  paving: [clean([[626, 27.6], [634, 30.4], [636, 20.4], [628.4, 17.8]])],
  clearTrees: [clean([[617, 26], [634, 34], [638, 14], [632, 9], [626, 12]])],
  build(b, site) {
    const low = groundRange(site, site.def('w141908489').poly).min - 1.5;
    wing(b, low);
    front(b, low);
    porch(b);
    for (const [u, o, r] of [[-1.5, 2.6, 1.5], [2.3, 3, 1.3], [4, 2.4, 1.6], [13.2, 2.8, 1.6], [16.5, 3.2, 1.5]] as const) {
      const [x, z] = E.xz(u, o);
      b.tree({ x, z, radius: r, species: 'slim' });
    }
    const [x, z] = E.xz(12.4, 5.2),
      g = site.ground(x, z);
    b.box([x, g - 0.2, z], [1.5, 1.35, 0.4], S.totem, { yaw: Math.atan2(E.t[1], E.t[0]), reach: 'mid' });
    b.box([x, g + 1.15, z], [1.5, 0.28, 0.42], S.totemTop, { yaw: Math.atan2(E.t[1], E.t[0]), reach: 'mid' });
  },
});

function front(b: Builder, low: number) {
  const part = (u0: number, u1: number, o: number, top: number) => b.prism(clean([E.xz(u0, o), E.xz(u1, o), E.xz(u1, DEEP), E.xz(u0, DEEP)]), low, top, S.wall, { top: PAL.roofDeck });
  part(0, U0, 0, EAVE);
  part(U1, E.len, 0, EAVE - 0.3);
  part(U0, U1, -1.9, EAVE);
  // The gable: level at the south end, a step up, then one long slope to the north.
  const slope = (u: number) => PEAK - ((PEAK - EAVE + 0.2) * (u - 4.8)) / (E.len - 4.8),
    H = EAVE - 0.35;
  for (const back of [false, true])
    E.sheet(b, clean([[4.8, H], [E.len, H], [E.len, slope(E.len)], [4.8, PEAK]], 1e-3), [], back ? DEEP : 0, S.wall, 'always', back);
  E.quad(b, [[4.8, PEAK, 0.1], [E.len, slope(E.len), 0.1], [E.len, slope(E.len), DEEP - 0.1], [4.8, PEAK, DEEP - 0.1]], S.wall, 'always', [0, 1, 0]);
  E.quad(b, [[4.8, H, 0], [4.8, H, DEEP], [4.8, PEAK, DEEP], [4.8, PEAK, 0]], S.shade, 'always', [-E.t[0], 0, -E.t[1]]);
  E.quad(b, [[U0, H, -0.01], [U1, H, -0.01], [U1, H, -1.95], [U0, H, -1.95]], S.shade, 'far', [0, -1, 0]);
  // Wall between the foot of the slot and the porch.
  E.rect(b, U0, U1, 17.6, 18.3, 0, S.wall);
  E.rect(b, U0, U1, low, 17.6, 0, S.wall);
  E.quad(b, [[U0, 18.3, 0], [U1, 18.3, 0], [U1, 18.3, -1.9], [U0, 18.3, -1.9]], S.shade, 'far', [0, 1, 0]);
  for (let k = 0; k < 3; k++) {
    const y = BOX + k * STOREY,
      floor = k ? y - STOREY + 1 : 18.3;
    louvres(b, E, U0 - 0.12, U1 + 0.05, y - 0.85, y + 0.85, 0.02, 0.3, 0.24, S.louvre, S.louvreBack);
    E.bar(b, U0 - 0.12, U1 + 0.05, y - 0.9, y + 0.88, -0.4, 0.02, S.louvreBack, 'far');
    // Balcony below each box: a dark way in on the left, pale wall on the right, a rail in front.
    E.rect(b, U0 + 0.1, U0 + 1.9, floor, y - 0.9, -1.88, S.dark, 'far');
    E.bar(b, U0, U1, floor - 0.2, floor, -1.9, 0.05, S.shade, 'mid');
    b.railing([E.xz(U1, -0.1), E.xz(U0, -0.1)], floor, 1.05, S.rail);
    for (let u = U0 + 0.2; u < U1; u += 0.24) E.rect(b, u, u + 0.03, floor, floor + 1, -0.1, S.rail, 'near');
  }
  // Panel joints.
  for (const y of [21.4, 26.4, 31.4]) for (const [p, q] of [[0, U0], [U1, E.len]]) E.rect(b, p, q, y, y + 0.03, 0.015, S.joint, 'near');
  for (const u of [2.7, 13.7]) E.rect(b, u, u + 0.03, 18, EAVE - 0.4, 0.015, S.joint, 'near');
  b.text('MD10', { at: E.p(12.6, 29.1, 0.12), along: E.t, height: 0.7, depth: 0.1, surface: S.letter, font: 'helvetiker_bold', spacing: 1.05, reach: 'mid' });
  // North end: deep openings one above another in a pale frame.
  const n = new Plane([630.69, 15.04], [625.04, 12.8]);
  for (let k = 0; k < 3; k++) {
    const y0 = 18.7 + k * STOREY - 0.6;
    n.rect(b, 0.9, n.len - 0.4, y0, y0 + 2.9, 0.03, S.dark);
    for (const u of [0.9, 2.7, 4.4]) n.bar(b, u - 0.04, u + 0.04, y0, y0 + 2.9, 0.03, 0.1, S.frame, 'near');
    n.bar(b, 0.6, n.len, y0 + 2.9, y0 + 3.5, 0, 0.75, S.wall, 'far');
    n.bar(b, 0.6, n.len, y0 - 0.35, y0, 0, 0.75, S.wall, 'far');
    b.railing([n.xz(n.len, 0.7), n.xz(0.6, 0.7)], y0, 1.05, S.rail);
  }
}

/** Flat roof with a shallow gabled edge on two square piers, and a brown shutter in the wall behind. */
function porch(b: Builder) {
  const w = new Plane([630.59, 28.02], [632.71, 21.38]),
    F = 14.95,
    y = 17.4;
  b.prism(clean([[626.53, 26.54], [630.59, 28.02], [632.71, 21.38], [628.96, 20.19]]), 12.5, F, PAL.granite, { top: PAL.paver });
  for (const u of [0.45, w.len - 0.45]) for (const o of [-0.45]) b.prism(clean([w.xz(u - 0.45, o - 0.45), w.xz(u + 0.45, o - 0.45), w.xz(u + 0.45, o + 0.45), w.xz(u - 0.45, o + 0.45)]), 12.5, y, S.porch);
  const [a, z, i, o] = [-0.9, w.len + 0.9, -4.6, 0.8],
    m = w.len / 2;
  w.quad(b, [[a, y, i], [z, y, i], [z, y, o], [a, y, o]], S.shade, 'always', [0, -1, 0]);
  const edge: [number, number][] = [[a, y], [z, y], [z, y + 0.55], [m, y + 1], [a, y + 0.55]];
  w.sheet(b, clean(edge, 1e-3), [], o, S.porch);
  for (const [p, q] of [[a, m], [m, z]]) {
    const h = (u: number) => (u === m ? y + 1 : y + 0.55);
    w.quad(b, [[p, h(p), i], [q, h(q), i], [q, h(q), o], [p, h(p), o]], S.porch, 'always', [0, 1, 0]);
  }
  for (const u of [a, z]) w.quad(b, [[u, y, i], [u, y, o], [u, y + 0.55, o], [u, y + 0.55, i]], S.porch, 'always', [w.t[0] * (u - m), 0, w.t[1] * (u - m)]);
  // Shutter.
  E.rect(b, 5.6, 10.9, F, F + 2.4, 0.04, S.shutter);
  for (let k = 0; k < 14; k++) E.rect(b, 5.6, 10.9, F + 0.1 + k * 0.165, F + 0.13 + k * 0.165, 0.055, S.louvreBack, 'near');
  E.bar(b, 5.4, 11.1, F + 2.4, F + 2.55, 0, 0.12, S.frame, 'mid');
  // Lean-to roofs of blue-grey sheet either side.
  for (const [p, q] of [[0.3, 4.4], [12.2, 15.8]]) {
    E.quad(b, [[p, 16.4, 1.5], [q, 16.4, 1.5], [q, 17.3, 0], [p, 17.3, 0]], S.lean, 'far', [E.n[0], 1, E.n[1]]);
    E.quad(b, [[p, 16.38, 1.5], [q, 16.38, 1.5], [q, 17.28, 0], [p, 17.28, 0]], S.shade, 'mid', [0, -1, 0]);
    E.rect(b, p + 0.3, q - 0.3, 14.6, 16.6, 0.03, S.louvreBack, 'far');
  }
}

function wing(b: Builder, low: number) {
  const sw: P2 = [616.38, 32.66];
  // Two-storey strip along the south side.
  b.prism(clean([[587.27, 22.21], sw, [618.02, 28.48], [588.9, 17.9]]), low, LOW_TOP, S.wall, { top: PAL.roofDeck });
  const s = new Plane([587.27, 22.21], sw),
    e = new Plane(sw, [618.02, 28.48]);
  for (let i = 0; i < 9; i++) for (const y of [18.8, 22.4]) s.rect(b, 1.6 + i * 3.2, 2.4 + i * 3.2, y, y + 1.7, 0.03, S.dark, 'far');
  e.bar(b, 1.5, 2, 18.6, 22.4, -0.1, 0.04, S.dark, 'far');
  for (const w of [s, e]) w.bar(b, 0, w.len, LOW_TOP - 0.1, LOW_TOP + 0.25, -0.3, 0.1, S.porch, 'far');
  b.railing([[618.02, 28.48], sw, [587.27, 22.21]], LOW_TOP + 0.25, 1, S.frame);

  const ring = clean([[588.9, 17.9], [618.02, 28.48], [625.04, 12.8], [627.01, 7.73], [583, -8.63], [581.28, -3.71], [570.22, -7.57], [565.64, 5.04], [567.32, 6.23], [563.88, 15.63], [566.27, 16.66], [567.78, 12.21], [571.6, 13.56], [574.44, 5.64], [578.03, 6.99], [576.98, 9.67], [584.29, 12.36], [582.94, 15.5], [585.48, 17.13]]);
  b.prism(ring, low, EAVE - 0.4, S.wall, { top: PAL.roofDeck });
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length],
      w = Plane.edge(p, q);
    w.bar(b, 0, w.len, EAVE - 0.55, EAVE, -0.3, 0.12, S.porch, 'far');
    if (w.len < 5 || (w.len > 40 && w.n[1] < 0)) return;
    if (w.n[0] > 0.8 && p[0] > 610) return;
    for (let k = 0; k < 3; k++) {
      const y = 18.6 + k * STOREY;
      if (w.n[1] > 0.8 && w.len > 25 && y < LOW_TOP) continue;
      w.rect(b, 0.8, w.len - 0.8, y, y + 1.6, 0.03, S.dark, 'far');
      for (let u = 0.8; u < w.len - 0.7; u += 1.8) w.bar(b, u, u + 0.07, y, y + 1.6, 0, 0.08, S.frame, 'near');
      w.bar(b, 0.6, w.len - 0.6, y + 1.6, y + 1.75, 0, 0.5, S.porch, 'mid');
    }
  });

  // North face: four louvre bands standing off the wall, pale panels between them.
  const n = new Plane([627.01, 7.73], [583, -8.63]);
  for (let k = -1; k < 3; k++) {
    const y = BOX + k * STOREY;
    for (let i = 0; i < 9; i++) {
      const [p, q] = [(i * n.len) / 9 + 0.06, ((i + 1) * n.len) / 9 - 0.06];
      louvres(b, n, p, q, y - 0.85, y + 0.85, 0.35, 0.3, 0.28, S.louvre, S.louvreBack);
    }
    n.bar(b, 0, n.len, y + 0.86, y + 1.1, 0, 0.6, S.porch, 'far');
    n.bar(b, 0, n.len, y - 0.95, y - 0.85, 0, 0.36, S.louvreBack, 'mid');
    if (k < 2) {
      n.rect(b, 0.3, n.len - 0.3, y + 2.4, y + STOREY - 0.95, 0.02, S.dark, 'far');
      for (let i = 0; i < 27; i++) if (hash(i, k) > 0.18) n.rect(b, 0.3 + (i * (n.len - 0.6)) / 27, 0.3 + ((i + 1) * (n.len - 0.6)) / 27, y + 2.4, y + STOREY - 0.95, 0.04, S.shade, 'far');
    }
  }
  for (let i = 0; i <= 9; i++) n.bar(b, (i * n.len) / 9 - 0.05, (i * n.len) / 9 + 0.05, 14, EAVE, 0.6, 0.72, S.frame, 'mid');
  // East return beside the front block: open balconies.
  const r = new Plane([625.04, 12.8], [627.01, 7.73]);
  for (let k = 0; k < 3; k++) {
    const y = 18.1 + k * STOREY;
    r.rect(b, 0.3, r.len, y, y + 2.9, 0.03, S.dark);
    r.bar(b, 0, r.len + 0.6, y - 0.35, y, 0, 1.1, S.porch, 'far');
    b.railing([r.xz(r.len + 0.5, 1), r.xz(0, 1)], y, 1.05, S.rail);
    louvres(b, r, r.len - 2.6, r.len + 0.6, y + 2.4, y + 4.4, 0.9, 0.25, 0.26, S.louvre, S.louvreBack);
  }

  // Curved roof along the wing.
  const W = 17,
    R = 3,
    N = 10,
    L = n.len - 3;
  const at = (i: number, u: number): P3 => {
    const t = i / N;
    return n.p(u, EAVE + R * Math.sin(Math.PI * (0.12 + 0.76 * t)) - R * Math.sin(Math.PI * 0.12) + 0.15, 0.2 - W * t);
  };
  for (let i = 0; i < N; i++) {
    facet(b, [at(i, 0), at(i, L), at(i + 1, L), at(i + 1, 0)], S.roof, [0, 1, 0]);
    for (const [u, s] of [[0.2, -1], [L - 0.2, 1]] as const) {
      const [p, q] = [at(i, u), at(i + 1, u)];
      facet(b, [[p[0], EAVE - 0.4, p[2]], [q[0], EAVE - 0.4, q[2]], q, p], S.shade, [n.t[0] * s, 0, n.t[1] * s]);
    }
  }
  blade(b, [at(0, 0), at(0, L), [at(0, L)[0], EAVE - 0.1, at(0, L)[2]], [at(0, 0)[0], EAVE - 0.1, at(0, 0)[2]]], S.roof, 'far');
  b.railing([n.xz(0.3, 0.3), n.xz(0.3, -W)], EAVE, 1.05, S.frame);
}
