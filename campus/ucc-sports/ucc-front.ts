/** The front of the University Cultural Centre as it has stood since the 2018 works: see-through foyer, white shell over the drive, lawn. */
import { clean, edgeNormal, lerp, resample, spline, surf, type Builder, type P2, type P3, type Ring, type Site } from '../../bake/builder.ts';
import { blade, facet, fanPalm, limb, openGlazing, Plane } from '../parts.ts';
import { PAL } from './kit.ts';

export const DATUM = 16.25;
export const FOYER_ROOF = DATUM + 12.3;
const GLASS_TOP = FOYER_ROOF + 2.6;

const S = {
  fin: surf('metal', '#A9BAB4'),
  rail: surf('metal', '#C4BBAD'),
  strut: surf('render', '#E9ECEA'),
  balcony: surf('render', '#C9D6D1'),
  ceiling: surf('render', '#B9C2BE'),
  back: surf('interior', '#7F9C93'),
  backDark: surf('interior', '#4E6D64'),
  column: surf('render', '#C3D2CC'),
  shell: surf('render', '#E9E9EA'),
  soffit: surf('render', '#D2D1D4'),
  joint: surf('render', '#B9B9BC'),
  fasciaA: surf('metal', '#74503F'),
  fasciaB: surf('metal', '#6B493A'),
  cap: surf('metal', '#4E3A33'),
  post: surf('paint', '#2B2C2F'),
  bollard: surf('metal', '#B4B8BA'),
  yellow: surf('paint', '#E3B32C'),
  letter: surf('concrete', '#C9C8C5'),
  bronze: surf('metal', '#A97C40'),
  bronzeLit: surf('metal', '#C09A52'),
  silverLeaf: surf('render', '#A3B3A9'),
  palmBark: surf('concrete', '#8C8375'),
  glassRail: surf('glass', '#86AFA2'),
  void: surf('interior', '#1E211F'),
};

/** Glass line of the foyer, east to west, one point per pane. Outward side by `edgeNormal`. */
const PANE = 1.52;
export const foyer: P2[] = (() => {
  const v: P2[] = [[-484.2, -534.7], [-496.1, -536.85], [-501.65, -538.4], [-512.59, -542.37], [-527.08, -550], [-537.4, -560.4]];
  const line = resample(spline(v, 10), PANE);
  return shift(line, 0.75);
})();
function shift(line: Ring, d: number): P2[] {
  return line.map((p, i) => {
    const n = edgeNormal(line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]);
    return [p[0] + n[0] * d, p[1] + n[1] * d];
  });
}
const band = (d0: number, d1: number, i0 = 0, i1 = foyer.length): P2[] =>
  clean([...shift(foyer, -d0).slice(i0, i1), ...shift(foyer, -d1).slice(i0, i1).reverse()]);
/** The wall at the back of the room behind the glass, east to west. */
export const foyerBack = shift(foyer, -9.35);
/** The doors stand under the white shell. */
const DOOR = foyer.reduce((best, p, i) => (Math.hypot(p[0] + 511.2, p[1] + 541.3) < Math.hypot(foyer[best][0] + 511.2, foyer[best][1] + 541.3) ? i : best), 0);

export function buildFoyer(b: Builder, low: number) {
  // Floor, ceiling and the walls at the back of the room.
  b.prism(band(-0.15, 9.2), low, DATUM + 0.05, PAL.granite, { top: PAL.foyerFloor });
  b.prism(band(-0.02, 9.2), FOYER_ROOF - 0.55, FOYER_ROOF, S.balcony, { bottom: S.ceiling, top: PAL.roofDeck, collide: false });
  const back = shift(foyer, -8.98);
  for (let i = 0; i + 1 < back.length; i++) {
    const w = Plane.edge(back[i], back[i + 1]);
    for (const [y0, y1, s] of [
      [DATUM, DATUM + 3.3, S.backDark],
      [DATUM + 3.3, DATUM + 7.6, S.back],
      [DATUM + 7.6, FOYER_ROOF - 0.5, S.back],
    ] as const)
      w.rect(b, 0, w.len, y0, y1, 0, s);
  }
  for (const [i, j] of [
    [0, 1],
    [foyer.length - 1, foyer.length - 2],
  ]) {
    const n = edgeNormal(foyer[Math.min(i, j)], foyer[Math.max(i, j)]),
      a = foyer[i],
      c: P2 = [a[0] - n[0] * 9, a[1] - n[1] * 9],
      into: P3 = [foyer[j][0] - a[0], 0, foyer[j][1] - a[1]];
    facet(b, [[a[0], DATUM, a[1]], [c[0], DATUM, c[1]], [c[0], FOYER_ROOF, c[1]], [a[0], FOYER_ROOF, a[1]]], S.balcony, into);
    b.barrier([a, c], DATUM, FOYER_ROOF);
  }

  // Two balconies with deep white fronts, held on round columns that rise through them.
  for (const y of [DATUM + 3.3, DATUM + 7.55]) {
    b.prism(band(3.7, 9), y, y + 0.4, S.balcony, { bottom: S.ceiling, collide: false, occlude: true });
    b.floor(band(3.7, 9), y + 0.4);
    const f = shift(foyer, -3.7),
      g = shift(foyer, -3.85);
    for (let i = 0; i + 1 < f.length; i++) {
      const w = Plane.edge(f[i], f[i + 1]);
      w.rect(b, 0, w.len, y, y + 1.15, 0, S.balcony);
      const v = Plane.edge(g[i + 1], g[i]);
      v.rect(b, 0, v.len, y + 0.4, y + 1.15, 0, S.balcony, 'mid');
    }
    // Room for the stair that comes up in front of the lower balcony.
    b.barrier(y < DATUM + 5 ? f.filter((_, i) => i < STAIR.top - 1 || i > STAIR.top + 1).slice(0, STAIR.top - 1) : f, y + 0.4, y + 1.4);
    if (y < DATUM + 5) b.barrier(f.slice(STAIR.top + 1), y + 0.4, y + 1.4);
  }
  const cols = shift(foyer, -2.6);
  for (let i = 3; i < cols.length; i += 5) {
    if (Math.abs(i - DOOR) < 2) continue;
    b.column(cols[i][0], cols[i][1], 0.5, DATUM, FOYER_ROOF - 0.5, S.column, 'far');
  }

  // The stair runs beside the glass, down towards the doors, with a glass side (ucc-museum 01, 15).
  const run = shift(foyer, -2.45),
    top = run[STAIR.top],
    foot = run[STAIR.foot];
  b.stairs(foot, top, 1.9, DATUM + 0.05, DATUM + 3.7, PAL.foyerCarpet);
  const land = clean([top, shift(foyer, -4)[STAIR.top], shift(foyer, -4)[STAIR.top + 2], shift(foyer, -1.4)[STAIR.top + 2], shift(foyer, -1.4)[STAIR.top]]);
  b.prism(land, DATUM + 3.3, DATUM + 3.7, S.balcony, { bottom: S.ceiling, reach: 'mid' });
  for (const side of [-1.0, 1.0]) {
    const w = new Plane(foot, top),
      a = w.p(0, DATUM + 0.05, side),
      c = w.p(w.len, DATUM + 3.7, side);
    blade(b, [a, c, [c[0], c[1] + 0.95, c[2]], [a[0], a[1] + 0.95, a[2]]], S.glassRail);
    b.barrier([[a[0], a[2]], [c[0], c[2]]], DATUM, DATUM + 4.6);
  }

  // Glass: panes are left out so that the room shows; fins, rails and a wall for walkers stand on the line.
  const [d0, d1] = [DOOR - 1, DOOR + 1];
  b.prism(band(-0.14, 0.16), DATUM + 0.05, DATUM + 0.22, S.strut, { reach: 'mid', collide: false, occlude: false });
  openGlazing(b, foyer.slice(0, d0 + 1), DATUM + 0.2, GLASS_TOP, { fin: S.fin });
  openGlazing(b, foyer.slice(d1), DATUM + 0.2, GLASS_TOP, { fin: S.fin });
  openGlazing(b, foyer.slice(d0, d1 + 1), DATUM + 3.3, GLASS_TOP, { fin: S.fin, collide: false });
  for (const [y, r] of [[3.2, 0.09], [4.35, 0.09], [7.5, 0.09], [8.6, 0.09], [12.3, 0.1], [14.9, 0.1]] as const)
    for (let i = 0; i + 1 < foyer.length; i++) {
      const w = Plane.edge(foyer[i], foyer[i + 1]);
      w.bar(b, 0, w.len, DATUM + y - r, DATUM + y + r, 0.12, 0.12 + 2 * r, S.rail, 'far');
    }
  // Behind the parapet panes stand white blades that slope back to the roof: seen along the wall they read as a saw.
  const foot2 = shift(foyer, -2.1),
    head = shift(foyer, -0.25);
  for (let i = 0; i < foyer.length; i++) {
    const [p, q] = [head[i], foot2[i]];
    blade(
      b,
      [[p[0], GLASS_TOP - 0.05, p[1]], [p[0], GLASS_TOP - 0.75, p[1]], [q[0], FOYER_ROOF, q[1]], [lerp(q[0], p[0], 0.24), FOYER_ROOF, lerp(q[1], p[1], 0.24)]],
      S.strut,
      'far',
    );
  }
  b.floor(band(0, 9), FOYER_ROOF);
}
const STAIR = { foot: Math.min(DOOR + 4, foyer.length - 9), top: Math.min(DOOR + 11, foyer.length - 3) };

/** Drive frame: u runs along the drive to the east-south-east, v across it from the foyer to the south. */
const O: P2 = [-510.3, -531.7],
  U: P2 = [0.941, 0.338],
  V: P2 = [-0.338, 0.941];
const at = (u: number, v: number, y: number): P3 => [O[0] + U[0] * u + V[0] * v, DATUM + y, O[1] + U[1] * u + V[1] * v];
const xz = (u: number, v: number): P2 => {
  const p = at(u, v, 0);
  return [p[0], p[2]];
};

/** One white sheet that starts low at the foyer, climbs over the drive and turns down as a wall with an arched opening (ucc-museum 15, 03). */
export function buildShell(b: Builder, site: Site) {
  const [u0, u1, v0, v1, vi] = [-14, 7.6, -7.6, 9.9, 8.6],
    H = 4.75,
    base = -0.9;
  const top = (v: number) => 5.95 + 2.9 * ((v - v0) / (v1 - v0)) ** 1.9,
    brown = (v: number) => 0.75 + 1.2 * ((v - v0) / (v1 - v0));
  // Underside, flat and then rounded into the wall.
  const R = 1.5,
    under: P2[] = [[v0, H], [vi - R, H]];
  for (let k = 1; k <= 6; k++) under.push([vi - R + R * Math.sin((k * Math.PI) / 12), H - R + R * Math.cos((k * Math.PI) / 12)]);
  const out = (u: 0 | 1): P3 => (u ? [U[0], 0, U[1]] : [-U[0], 0, -U[1]]);

  const vs = Array.from({ length: 15 }, (_, i) => lerp(v0, v1, i / 14));
  for (const [e, u] of [[0, u0], [1, u1]] as const) {
    // End faces: one white outline, a strip of upright brown ribs above it, then a thin dark cap that stands forward.
    const w = e ? new Plane(xz(u, v1), xz(u, v0)) : new Plane(xz(u, v0), xz(u, v1)),
      local = ([v, y]: P2): P2 => [e ? v1 - v : v - v0, DATUM + y];
    w.sheet(b, clean([...under, [vi, base], [v1, base], ...vs.slice().reverse().map((v): P2 => [v, top(v) - brown(v)])].map((q) => local(q as P2)), 1e-4), [], 0, S.shell);
    const ribs = 62;
    for (let i = 0; i < ribs; i++) {
      const [p, q] = [lerp(v0, v1, i / ribs), lerp(v0, v1, (i + 1) / ribs)],
        o = u + (e ? 1 : -1) * (i % 2 ? 0.02 : 0.07);
      facet(b, [at(o, p, top(p) - brown(p)), at(o, q, top(q) - brown(q)), at(o, q, top(q)), at(o, p, top(p))], i % 2 ? S.fasciaB : S.fasciaA, out(e), i % 2 ? 'always' : 'mid');
      if (i % 2 === 0) facet(b, [at(u, p, top(p) - brown(p)), at(u, q, top(q) - brown(q)), at(u, q, top(q)), at(u, p, top(p))], S.fasciaA, out(e));
    }
    w.rect(b, e ? 0 : w.len - 0.28, e ? 0.28 : w.len, DATUM + base, DATUM + top(v1), 0.03, S.fasciaB);
    // Panel joints in the white, close up only.
    const j = u + (e ? 1 : -1) * 0.015;
    for (let i = 1; i < 7; i++) {
      const v = lerp(v0, vi, i / 7);
      facet(b, [at(j, v - 0.012, H + 0.02), at(j, v + 0.012, H + 0.02), at(j, v + 0.012, top(v) - brown(v)), at(j, v - 0.012, top(v) - brown(v))], S.joint, out(e), 'near');
    }
    for (let y = 1.1; y < 6.4; y += 1.25) facet(b, [at(j, vi + 0.02, y), at(j, v1, y), at(j, v1, y + 0.025), at(j, vi + 0.02, y + 0.025)], S.joint, out(e), 'near');
  }
  for (let i = 0; i + 1 < vs.length; i++) {
    const [p, q] = [vs[i], vs[i + 1]],
      [a, c] = [top(p), top(q)],
      [e0, e1] = [u0 - 0.35, u1 + 0.35];
    facet(b, [at(e0, p, a + 0.2), at(e1, p, a + 0.2), at(e1, q, c + 0.2), at(e0, q, c + 0.2)], S.cap, [0, 1, 0]);
    facet(b, [at(e0, p, a), at(e1, p, a), at(e1, q, c), at(e0, q, c)], S.cap, [0, -1, 0]);
    for (const [e, u] of [[0, e0], [1, e1]] as const) facet(b, [at(u, p, a), at(u, q, c), at(u, q, c + 0.2), at(u, p, a + 0.2)], S.cap, out(e));
  }
  for (let k = 0; k + 1 < under.length; k++) {
    const [p, q] = [under[k], under[k + 1]];
    facet(b, [at(u0, p[0], p[1]), at(u1, p[0], p[1]), at(u1, q[0], q[1]), at(u0, q[0], q[1])], k ? S.shell : S.soffit, [-V[0] * k, -1, -V[1] * k]);
  }
  // North edge, over the foyer path.
  facet(b, [at(u0, v0, H), at(u1, v0, H), at(u1, v0, top(v0)), at(u0, v0, top(v0))], S.shell, [-V[0], 0, -V[1]]);

  // The wall: one opening with rounded shoulders, brown on its sides and on the far face.
  const [a0, a1, ah, r] = [-8.2, 2.4, 3.05, 1.3],
    hole: P2[] = [[a0, base + 0.01]];
  for (let k = 0; k <= 4; k++) hole.push([a0 + r - r * Math.cos((k * Math.PI) / 8), ah - r + r * Math.sin((k * Math.PI) / 8)]);
  for (let k = 4; k >= 0; k--) hole.push([a1 - r + r * Math.cos((k * Math.PI) / 8), ah - r + r * Math.sin((k * Math.PI) / 8)]);
  hole.push([a1, base + 0.01]);
  const inner = new Plane(xz(u1, vi), xz(u0, vi)),
    outer = new Plane(xz(u0, v1), xz(u1, v1)),
    flip = (q: P2): P2 => [u1 - q[0], DATUM + q[1]],
    same = (q: P2): P2 => [q[0] - u0, DATUM + q[1]];
  const leg = (y1: number): P2[] => [[u0, base], ...hole, [u1, base], [u1, y1], [u0, y1]];
  inner.sheet(b, clean(leg(H - R).map(flip), 1e-4), [], 0, S.shell);
  outer.sheet(b, clean(leg(top(v1)).map(same), 1e-4), [], 0, S.fasciaB);
  for (let k = 0; k + 1 < hole.length; k++) {
    const [p, q] = [hole[k], hole[k + 1]],
      mid: P3 = [U[0] * (-2.9 - (p[0] + q[0]) / 2), 1 - (p[1] + q[1]) / 2, U[1] * (-2.9 - (p[0] + q[0]) / 2)];
    facet(b, [at(p[0], vi, p[1]), at(q[0], vi, q[1]), at(q[0], v1, q[1]), at(p[0], v1, p[1])], S.fasciaA, mid);
  }
  for (const y of [1.0, 2.1])
    for (const [p, q] of [[u0, a0], [a1, u1]]) facet(b, [at(p, vi - 0.015, y), at(q, vi - 0.015, y), at(q, vi - 0.015, y + 0.025), at(p, vi - 0.015, y + 0.025)], S.joint, [-V[0], 0, -V[1]], 'near');
  for (const u of [-11.2, 5]) facet(b, [at(u, vi - 0.015, 0), at(u + 0.025, vi - 0.015, 0), at(u + 0.025, vi - 0.015, H - R), at(u, vi - 0.015, H - R)], S.joint, [-V[0], 0, -V[1]], 'near');
  for (const [p, q] of [[u0, a0], [a1, u1]]) b.barrier([xz(p, vi), xz(q, vi), xz(q, v1), xz(p, v1)], DATUM + base, DATUM + 6, true);

  // Shade under the sheet.
  b.prism(clean([xz(u0 + 0.2, v0 + 0.2), xz(u1 - 0.2, v0 + 0.2), xz(u1 - 0.2, vi), xz(u0 + 0.2, vi)]), DATUM + H + 0.05, DATUM + H + 0.4, S.shell, { collide: false, reach: 'near' });

  // Slots of light in the underside, thin dark posts on the foyer side.
  for (const v of [-3.4, 1, 4.6]) for (const u of [-10.5, -3.2, 4]) for (const d of [0, 0.35]) facet(b, [at(u, v + d, H - 0.015), at(u + 0.9, v + d, H - 0.015), at(u + 0.9, v + d + 0.16, H - 0.015), at(u, v + d + 0.16, H - 0.015)], S.post, [0, -1, 0], 'near');
  for (const v of [-6.2, -1.4])
    for (const u of [-12.2, -6.6, -1, 4.8]) {
      const p = xz(u, v);
      b.box([p[0], DATUM - 0.4, p[1]], [0.17, H + 0.42, 0.17], S.post, { yaw: 0.345, reach: 'mid', collide: true });
    }
  // Row of steel bollards at the kerb.
  for (let i = 0; i < 6; i++) {
    const p = xz(1.6 + i * 1.15, -0.55);
    b.column(p[0], p[1], 0.11, site.ground(...p) - 0.1, DATUM + 0.85, S.bollard, 'near');
    b.column(p[0], p[1], 0.118, DATUM + 0.62, DATUM + 0.74, S.yellow, 'near');
  }

  // Brown entrance box: a porch in front of the doors, open towards the drive.
  const d = foyer[DOOR],
    n = edgeNormal(foyer[DOOR - 1], foyer[DOOR + 1]),
    // n is (dz, -dx) of an east-to-west step, so the left end as seen from outside lies to the west.
    P = new Plane([d[0] - n[1] * 2.6, d[1] + n[0] * 2.6], [d[0] + n[1] * 2.6, d[1] - n[0] * 2.6]);
  for (const [p, q] of [[0, 0.45], [P.len - 0.45, P.len]]) {
    P.bar(b, p, q, DATUM - 0.4, DATUM + 3, -0.4, 2.1, S.fasciaB, 'far');
    b.barrier([P.xz(p, -0.4), P.xz(p, 2.1), P.xz(q, 2.1), P.xz(q, -0.4)], DATUM - 0.4, DATUM + 3, true);
  }
  P.bar(b, 0, P.len, DATUM + 2.85, DATUM + 3.45, -0.4, 2.1, S.fasciaB, 'far');
  const door = clean([P.xz(0, -1), P.xz(P.len, -1), P.xz(P.len, 2.4), P.xz(0, 2.4)]);
  b.prism(door, DATUM - 0.5, DATUM + 0.05, PAL.granite, { reach: 'mid' });
}

export function buildLawn(b: Builder, site: Site) {
  // Two of Ng Eng Teng's gold bird-women on grey posts, by the west stone block and beside the rain tree (ucc-museum 01, 05).
  for (const [x, z, yaw] of [[-543.6, -553.4, 0.5], [-531.2, -548.4, 0.62]] as const) birdWoman(b, x, z, site.ground(x, z), yaw);

  // Silver fan palms at both stone blocks (ucc-museum 05, 14, 03).
  for (const [x, z, t, r] of [
    [-547.6, -557.6, 1.5, 2.5],
    [-542.6, -556.6, 1.3, 2.3],
    [-479.6, -532, 2.4, 2.6],
    [-474.8, -532.4, 1.9, 2.4],
    [-470.2, -531.6, 1.6, 2.3],
  ] as const)
    fanPalm(b, x, z, site.ground(x, z), t, r, S.silverLeaf, S.palmBark);

  // I WAS HERE, concrete capitals on the grass in front of the east end of the glass (ucc-museum 03, 14).
  const l: P2 = [-495.2, -530.9],
    r: P2 = [-485.4, -532.6],
    along: P2 = [r[0] - l[0], r[1] - l[1]];
  let y = Infinity;
  for (let k = 0; k <= 4; k++) y = Math.min(y, site.ground(lerp(l[0], r[0], k / 4), lerp(l[1], r[1], k / 4)));
  const w = b.text('I WAS HERE', { at: [l[0], y - 0.05, l[1]], along, height: 1.75, surface: S.letter, font: 'helvetiker_bold', depth: 0.45, spacing: 1.02, reach: 'far' });
  const L = Math.hypot(...along);
  b.barrier([l, [l[0] + (along[0] / L) * w, l[1] + (along[1] / L) * w]], y, y + 1.7);

  // The brown wedge sign reads over the hedge on the road side.
  wedge(b, site);

  for (const [x, z, rad, species] of [
    [-534.4, -546.6, 7.5, 'raintree'],
    [-492.4, -526.6, 6.4, 'raintree'],
    [-474.6, -526.8, 7.2, 'raintree'],
    [-540.6, -551.8, 1.7, 'slim'],
    [-530.2, -545.6, 1.5, 'slim'],
    [-522.6, -543.6, 1.7, 'slim'],
    [-500.5, -534.6, 1.6, 'slim'],
    [-491.5, -532.2, 1.5, 'slim'],
    [-511, -515.8, 6.5, 'raintree'],
    [-492.6, -511.8, 7, 'raintree'],
    [-476, -507.6, 6.5, 'raintree'],
  ] as const)
    b.tree({ x, z, radius: rad, species });
  // Copper-leaf border along the drive and dark hedges.
  b.planting(clean([[-541.5, -541.2], [-534.5, -540], [-526, -539], [-525.6, -540.6], [-534, -542], [-541.5, -543.4]]), { size: 0.8, density: 2.2 });
  b.planting(clean([[-498.5, -529.3], [-497.9, -531.2], [-484.5, -526.8], [-483.9, -525]]), { size: 0.75, density: 2 });
  b.planting(clean([[-467.4, -520.8], [-466.6, -522.8], [-455, -518.8], [-455.8, -516.8]]), { size: 1.2, density: 2 });
  b.planting(clean([[-549.5, -559.6], [-539.5, -556.2], [-540.3, -553.8], [-550.3, -557]]), { size: 1.2, density: 1.4 });
}

function birdWoman(b: Builder, x: number, z: number, g: number, yaw: number) {
  b.column(x, z, 0.23, g - 0.3, g + 1.95, PAL.granite, 'mid');
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    q = (a: number, y: number): P3 => [x + c * a, g + 1.95 + y, z + s * a];
  // Body like a boat: tail to breast, then neck, face and a horn-shaped hood that points back.
  const body: [number, number, number][] = [[-1.15, 0.62, 0.05], [-0.95, 0.5, 0.17], [-0.55, 0.3, 0.32], [0, 0.26, 0.42], [0.45, 0.4, 0.38], [0.75, 0.68, 0.26], [0.86, 0.95, 0.14]];
  for (let i = 0; i + 1 < body.length; i++) limb(b, q(body[i][0], body[i][1]), q(body[i + 1][0], body[i + 1][1]), body[i][2], body[i + 1][2], i % 2 ? S.bronze : S.bronzeLit, 10, 'mid');
  limb(b, q(0.86, 0.95), q(0.92, 1.2), 0.13, 0.17, S.bronzeLit, 8, 'mid');
  limb(b, q(0.92, 1.2), q(0.88, 1.38), 0.17, 0.12, S.bronze, 8, 'mid');
  limb(b, q(0.98, 1.36), q(0.15, 1.62), 0.17, 0.36, S.bronzeLit, 10, 'mid');
  limb(b, q(0.15, 1.62), q(0.17, 1.61), 0.36, 0.02, S.bronze, 10, 'mid');
  limb(b, q(0.6, 0.6), q(0.95, 0.72), 0.09, 0.05, S.bronze, 6, 'near');
}

function wedge(b: Builder, site: Site) {
  // High at the west end, sloping down to the east, with an opening near the low end (ucc-museum 08).
  const w = new Plane([-535.6, -524.7], [-523, -519.9]),
    g = Math.min(site.ground(...w.xz(0)), site.ground(...w.xz(w.len))),
    base = g - 0.6,
    top = (u: number) => site.ground(...w.xz(0)) + 4 - (2.1 * u) / w.len,
    cut = [w.len * 0.66, w.len * 0.95, g + 1.55] as const,
    line = surf('metal', '#4B382E');
  const front: P2[] = [[0, base], [cut[0], base], [cut[0], cut[2]], [cut[1], cut[2]], [cut[1], base], [w.len, base], [w.len, top(w.len)], [0, top(0)]];
  w.sheet(b, front, [], 0.18, PAL.uccSignBrown, 'far');
  w.sheet(b, front, [], -0.18, PAL.uccSignBrown, 'far', true);
  front.forEach((p, i) => {
    const q = front[(i + 1) % front.length],
      d: P2 = [q[1] - p[1], -(q[0] - p[0])];
    facet(b, [w.p(p[0], p[1], 0.18), w.p(q[0], q[1], 0.18), w.p(q[0], q[1], -0.18), w.p(p[0], p[1], -0.18)], PAL.uccSignBrown, [w.t[0] * d[0], d[1], w.t[1] * d[0]], 'far');
  });
  // Upright strips of uneven width in three courses.
  const y1 = g + 1,
    y2 = g + 2.55;
  let u = 0;
  for (let i = 0; u < w.len - 0.3; i++) {
    u += 0.28 + 0.42 * (((i * 7) % 5) / 4);
    const holed = u > cut[0] - 0.05;
    if (!holed) w.rect(b, u, u + 0.018, base, y1, 0.195, line, 'near');
    if (!holed) w.rect(b, u + 0.13, u + 0.148, y1, y2, 0.195, line, 'near');
    w.rect(b, u, u + 0.018, Math.max(y2, holed ? cut[2] : 0), top(u), 0.195, line, 'near');
  }
  for (const y of [y1, y2]) w.rect(b, 0, cut[0], y, y + 0.02, 0.195, line, 'near');
  b.barrier([w.xz(0), w.xz(cut[0])], base, top(0));
  ['CENTRE', 'CULTURAL', 'UNIVERSITY'].forEach((str, i) =>
    b.text(str, { at: w.p(0.75, y1 + 0.12 + i * 0.49, 0.2), along: w.t, height: 0.37, depth: 0.05, surface: PAL.uccSignLetter, font: 'helvetiker_bold', spacing: 1.02, reach: 'mid' }),
  );
}
