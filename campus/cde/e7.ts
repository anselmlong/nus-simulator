import { clean, defineBuilding, fillet, hash, surf, type Builder, type P2, type Site, type Surface } from '../../bake/builder.ts';
import { louvres, Plane } from '../parts.ts';
import { C, bladeSign, faces, inset, railing } from './kit.ts';

/**
 * E7. A dark glass block in three stacked groups of floors behind bronze fins, parted by recessed lines with rails, under a
 * set-back ribbed crown. At the south-west corner stands a windowless tower hung with strips of climbers.
 *
 * Plan coordinates: u runs from the west corner along the north face, v from the north face to Kent Ridge Crescent, metres.
 * Heights were scaled off the front photo (02) and the valley photo (04) against the mapped 53 m of the east side, and agree
 * with the 2023 street photo (09) to about 3 m. They are more than the 32 m in the map, which counts storeys only.
 */
const O: P2 = [-377.17, -233.53],
  EU: P2 = [0.8971, -0.4418],
  EV: P2 = [0.4418, 0.8971];
const F = (u: number, v: number): P2 => [O[0] + EU[0] * u + EV[0] * v, O[1] + EU[1] * u + EV[1] * v];
const rect = (u0: number, u1: number, v0: number, v1: number): P2[] => clean([F(u0, v0), F(u1, v0), F(u1, v1), F(u0, v1)]);
const wall = (u0: number, v0: number, u1: number, v1: number) => new Plane(F(u0, v0), F(u1, v1));

const Y = 28.9, // undercroft floor on the west and north
  L1 = 34.3,
  YS = 34.4, // entrance floor on the crescent side
  LOW: [number, number] = [L1, 41],
  MID: [number, number] = [42.2, 54],
  TOP: [number, number] = [55.3, 63.3],
  CROWN = 68.8,
  TOWER = 69.6,
  /** East wall, south wall, and the planted corner at the west. */
  UE = 54,
  VS = 44,
  PLANT = 11.5;

const S = {
  glass: surf('glass', '#414E5C'),
  window: surf('glass', '#5A6E84'),
  span: surf('paint', '#565C63'),
  recess: surf('paint', '#33363A'),
  rail: surf('metal', '#6A6F73'),
  fin: surf('paint', '#5F4538'),
  finLight: surf('paint', '#7C5340'),
  finRed: surf('paint', '#68463A'),
  frame: surf('paint', '#4B3429'),
  crown: surf('louvre', '#7E766D'),
  crownBar: surf('metal', '#8C847A'),
  crownBack: surf('paint', '#4B4640'),
  panel: surf('paint', '#24282A'),
  panelLine: surf('paint', '#34393B'),
  leaf: ['#7F8D36', '#5F7230', '#465A2A', '#8C9A3A', '#3A4A22'].map((h) => surf('hedge', h)),
  soffit: surf('metal', '#8D7B66'),
  edge: surf('metal', '#B3B6B4'),
  base: surf('paint', '#3E3A37'),
  brown: surf('render', '#4A3D36'),
  lobby: surf('glass', '#2B3337'),
  column: surf('render', '#DDE1E3'),
  tray: surf('render', '#B9BFC1'),
  lamp: surf('sign', '#F6EBD2'),
  letter: surf('sign', '#C9CDD0'),
};

export default defineBuilding({
  id: 'cde-e7',
  replaces: ['w1060426986'],
  sources: [
    'realism refs e7/01, 02, 03 (architects 61, 2021): crescent front with the planted tower, five-storey bay, canopy, E7 letters',
    'realism refs e7/04 (architects 61, 2021): east side over the valley, groups of floors, terrace on columns',
    'realism refs e7/05, 06 (architects 61, 2021): north-west side with bronze fins, planted corner, crown, fin pattern',
    'realism refs e7/09, 10, 11 (KartaView, 2021 and 2023, CC BY-SA): street views, entrance ramp, undercroft with bike racks',
    '.audit/dossiers/cde/e7-01.jpg: west corner, curved pale planter, louvre band, white columns, block sign',
    'OSM w1060426986: outline, 8 levels',
  ],
  guesses: ['roof', 'how the west side runs on behind the planted tower', 'heights to about 3 m', 'depth of the entrance hall behind its glass'],
  grades: [
    { ring: [[-375.4, -230], [-350.2, -242.3], [-331, -199.5], [-353.5, -186.5]], y: 28.7, falloff: 4 },
    { ring: rect(23, 57, 49, 55.5), y: YS - 0.15, falloff: 4 },
  ],
  paving: [{ ring: rect(22, 57.6, 52.8, 56), kind: 'concrete' }],
  build(b: Builder, site: Site) {
    const ring = clean(site.def('w1060426986').poly);
    undercroft(b, ring);
    body(b);
    tower(b);
    plantedCorner(b);
    bladeSign(b, site, [-374.6, -237.4], [-384, -240.6], 'E7', '15 Kent Ridge Crescent');
  },
});

/** Window bands and spandrels behind upright fins, for one group of floors on one wall. */
function finWall(b: Builder, w: Plane, u0: number, u1: number, [y0, y1]: [number, number], floors: number, step: number, tone: Surface, close = false) {
  const h = (y1 - y0) / floors;
  for (let k = 0; k < floors; k++) {
    const y = y0 + k * h;
    w.rect(b, u0, u1, y, y + 1.25, 0.03, S.span, 'far');
    w.rect(b, u0, u1, y + h - 0.45, y + h, 0.03, S.span, 'far');
    w.rect(b, u0, u1, y + 1.25, y + h - 0.45, 0.035, S.window, 'far');
    for (const d of [1.25, h - 0.5]) w.rect(b, u0, u1, y + d, y + d + 0.06, 0.06, S.rail, 'near');
    for (let u = u0 + 1.6; u < u1; u += 1.6) w.rect(b, u - 0.03, u + 0.03, y + 1.25, y + h - 0.45, 0.05, S.frame, 'near');
  }
  const n = Math.max(1, Math.round((u1 - u0) / step)),
    d = (u1 - u0) / n,
    [a, z] = close ? [0.19, 0.36] : [0.06, 0.28],
    ya = y0 - 0.1,
    yz = y1 + 0.1;
  for (let i = 0; i <= n; i++) {
    const u = u0 + i * d;
    w.rect(b, u - a / 2, u + a / 2, ya, yz, z, tone, 'mid');
    w.quad(b, [[u - a / 2, ya, 0.08], [u - a / 2, ya, z], [u - a / 2, yz, z], [u - a / 2, yz, 0.08]], tone, 'near', [-w.t[0], 0, -w.t[1]]);
    w.quad(b, [[u + a / 2, ya, 0.08], [u + a / 2, ya, z], [u + a / 2, yz, z], [u + a / 2, yz, 0.08]], tone, 'near', [w.t[0], 0, w.t[1]]);
  }
  if (close) w.rect(b, u0, u1, ya, yz, 0.1, surf('louvre', S.fin.hex), 'far');
  for (const y of [y0 - 0.16, y1]) w.bar(b, u0 - 0.05, u1 + 0.05, y, y + 0.16, 0, z + 0.06, S.frame, 'far');
}

/** The recessed line between two groups: dark wall, a walkway edge and three rails. */
function gap(b: Builder, w: Plane, u0: number, u1: number, y0: number, y1: number) {
  w.bar(b, u0, u1, y0 + 0.12, y0 + 0.34, -0.9, 0.35, S.rail, 'far');
  for (const f of [0.52, 0.72, 0.92]) w.bar(b, u0, u1, y0 + (y1 - y0) * f - 0.04, y0 + (y1 - y0) * f + 0.03, 0.26, 0.33, S.rail, 'mid');
}

function body(b: Builder) {
  const round = (u0: number, u1: number, v0: number, v1: number, r = 1.5) => fillet(rect(u0, u1, v0, v1), r, 15);
  const full = round(0, UE, 0, VS);
  // Three groups; the lowest exists only over the undercroft and the solid south-west part.
  b.prism(round(0, UE, 0, 26), LOW[0], LOW[1], S.glass, { bottom: S.soffit });
  b.prism(full, MID[0], MID[1], S.glass, { bottom: S.soffit, top: C.deck });
  b.prism(full, TOP[0], TOP[1], S.glass, { bottom: S.soffit, top: C.deck });
  for (const [y0, y1, v] of [[LOW[1], MID[0], VS - 0.9], [MID[1], TOP[0], VS - 0.9]]) b.prism(rect(0.9, UE - 0.9, 0.9, v), y0, y1, S.recess);
  b.prism(round(-0.12, UE + 0.12, -0.12, VS + 0.12), TOP[1], TOP[1] + 0.35, S.frame, { top: C.deck });

  const N = wall(UE, 0, 0, 0),
    E = wall(UE, VS, UE, 0),
    W = wall(0, 0, 0, VS),
    So = wall(0, VS, UE, VS),
    r = 1.5;
  for (const [g, k] of [[LOW, 2], [MID, 3], [TOP, 2]] as const) {
    for (const [p, q] of [[r, 20.5], [21.3, UE - PLANT]]) finWall(b, N, p, q, g, k, 0.62, S.finRed, true);
    for (const [p, q] of [[PLANT, 26.4], [27.2, 41.6]]) if (g !== LOW || p < 20) finWall(b, W, p, g === LOW ? 25.8 : q, g, k, 0.62, S.finRed, true);
    finWall(b, E, g === LOW ? VS - 26 + 0.3 : r, E.len - r, g, k, 1.15, S.fin);
    if (g !== LOW) finWall(b, So, 41.7, UE - r, g, k, 1.15, S.fin);
  }
  for (const [y0, y1] of [[LOW[1], MID[0]], [MID[1], TOP[0]]]) for (const w of [N, E, W, So]) gap(b, w, w === So ? 41.5 : 0, w === W ? 42 : w.len, y0, y1);
  // E7 high on the south-east corner.
  b.text('E7', { at: So.p(UE - 3.3, TOP[1] - 1.75, 0.55), along: So.t, height: 1.3, depth: 0.12, surface: S.letter, font: 'helvetiker_bold', reach: 'far' });

  // Spandrels run on round the curved corners.
  const spandrels = (ring: P2[], [y0, y1]: [number, number], floors: number) => {
    const h = (y1 - y0) / floors;
    for (let k = 0; k < floors; k++) {
      b.prism(ring, y0 + k * h, y0 + k * h + 1.25, S.span, { collide: false, reach: 'mid' });
      b.prism(ring, y0 + (k + 1) * h - 0.45, y0 + (k + 1) * h, S.span, { collide: false, reach: 'mid' });
    }
  };
  spandrels(round(-0.02, UE + 0.02, -0.02, VS + 0.02), MID, 3);
  spandrels(round(-0.02, UE + 0.02, -0.02, VS + 0.02), TOP, 2);

  // The bay in front: five floors in one frame, rounded glazed corner to the east.
  const top = 60.6,
    bay = fillet(rect(20, 41.5, 40, 50.5), 1.4, 15),
    front = wall(20.6, 50.5, 41.5, 50.5),
    side = wall(41.5, 50.5, 41.5, VS);
  b.prism(bay, MID[0], top, S.glass, { bottom: S.soffit, top: C.deck });
  spandrels(fillet(rect(20, 41.52, 40, 50.52), 1.4, 15), [MID[0], top], 5);
  finWall(b, front, 0.4, front.len - 1.4, [MID[0], top], 5, 1.15, S.finLight);
  finWall(b, side, 1.4, side.len - 0.1, [MID[0], top], 5, 1.15, S.finLight);
  b.prism(fillet(rect(20, 41.85, 40, 50.85), 1.6, 15), top, top + 0.4, S.frame, { top: C.deck });
  b.prism(fillet(rect(20, 41.85, 40, 50.85), 1.6, 15), MID[0] - 0.45, MID[0] - 0.05, S.frame, { bottom: S.soffit });

  // Crown: plain horizontal ribs, flush with the north and west walls, set back from the other two.
  const c = [0.4, 49, 0.4, 38] as const;
  b.prism(fillet(rect(...c), 1.5, 15), TOP[1] + 0.3, CROWN, S.crown, { top: C.deck });
  b.prism(fillet(rect(c[0] - 0.15, c[1] + 0.15, c[2] - 0.15, c[3] + 0.15), 1.6, 15), CROWN - 0.05, CROWN + 0.3, S.frame, { top: C.deck });
  for (const w of [wall(c[1], c[2], c[0], c[2]), wall(c[1], c[3], c[1], c[2]), wall(c[0], c[2], c[0], c[3]), wall(c[0], c[3], c[1], c[3])]) louvres(b, w, 1.5, w.len - 1.5, TOP[1] + 0.5, CROWN - 0.1, 0.02, 0.16, 0.3, S.crownBar, S.crownBack, 'near');
}

/** Length of one strip of climbers, two storeys, and the order of their tones across the wall. */
const LONG = 8,
  LEAVES = [0, 4, 3, 1, 2];
/** Dark panels with strips of climbers, each column shifted against the next. */
function tower(b: Builder) {
  const [u0, u1, v0, v1] = [-0.5, 20.2, 42, 52.4],
    y0 = 41;
  b.prism(fillet(rect(u0, u1, v0, v1), 1.2, 15), y0, TOWER, S.panel, { top: C.deck });
  b.prism(fillet(rect(u0 - 0.15, u1 + 0.15, v0 - 0.15, v1 + 0.15), 1.3, 15), TOWER - 0.05, TOWER + 0.3, S.recess, { top: C.deck });
  // Foot: dark cladding with a door, and rails where it meets the tower.
  b.prism(rect(0.3, 19.6, 26, 51.6), 26, y0 - 0.9, S.base);
  b.prism(rect(0.8, 19.4, 40, 51), y0 - 0.9, y0, S.recess);
  const foot = wall(0.3, 51.6, 19.6, 51.6);
  foot.slabs(b, 0, foot.len, Array.from({ length: 12 }, (_, k) => 32 + (k * 8.7) / 11), 1.9, 2.1, 0.03, [S.base, surf('paint', '#45403C'), surf('paint', '#38342F')], { reach: 'near' });
  foot.rect(b, 6.2, 7.6, 33, 37.6, 0.06, S.panel, 'far');
  for (let k = 0; k < 7; k++) foot.bar(b, 16 + k * 0.42, 16.16 + k * 0.42, 33, y0 - 1, 0, 0.22, S.fin, 'mid');
  const walls = [wall(u0, v1, u1, v1), wall(u0, v0, u0, v1), wall(u1, v1, u1, v0)];
  walls.forEach((w, wi) => {
    for (const y of [y0 - 0.7, y0 - 0.45, y0 - 0.2]) w.bar(b, 0, w.len, y, y + 0.07, 0, 0.12, S.rail, 'mid');
    const n = Math.round(w.len / 1.02),
      p = w.len / n;
    for (let i = 0; i < n; i++) {
      const a = i * p + 0.26,
        z = (i + 1) * p - 0.3,
        shift = LONG * [0, 0.5, 0.2, 0.7][(i + wi) % 4];
      w.rect(b, i * p, i * p + 0.05, y0, TOWER - 0.1, 0.02, S.panelLine, 'near');
      for (let y = y0 - shift, k = 0; y < TOWER; y += LONG, k++) {
        const lo = Math.max(y0 + 0.1, y + 0.1),
          hi = Math.min(TOWER - 0.2, y + LONG * (hash(i, k, wi) < 0.25 ? 0.7 : 0.96));
        if (hi - lo < 0.5) continue;
        // Lime and dark strips stand in turn; a few break the order.
        const t = LEAVES[(i + (hash(i, k, 11 + wi) < 0.25 ? 1 : 0)) % LEAVES.length];
        w.bar(b, a, z, lo, hi, 0, 0.16, S.leaf[t], 'far');
        // Close up the edges of a strip bulge unevenly.
        const m = Math.max(1, Math.round((hi - lo) / 0.8));
        for (let j = 0; j < m; j++) {
          const h = (hi - lo) / m,
            q = hash(i, k * 9 + j, wi),
            r = hash(j, i, k);
          w.quad(b, [[a - 0.09 * q, lo + j * h, 0.17], [z + 0.1 * r, lo + j * h, 0.17], [z + 0.1 * q, lo + (j + 1) * h, 0.19 + 0.16 * r], [a - 0.09 * r, lo + (j + 1) * h, 0.19 + 0.16 * r]], S.leaf[q > 0.75 ? (t + 2) % 5 : t], 'near');
        }
      }
    }
  });
}

function undercroft(b: Builder, ring: P2[]) {
  const [north, east, , west] = faces(ring),
    core = inset(ring, (f) => (f.is(north) ? 14 : f.is(west) ? 17 : f.is(east) ? 8 : 6.5));
  b.prism(ring, 20, Y, C.concrete, { top: surf('paver', '#A9A6A0') });
  b.prism(core, 22, L1, S.brown);
  // Groups of red-brown fins and doors on the brown back walls.
  const back = wall(17, 14, 17, 26);
  for (const w of [back, wall(48, 14, 17, 14)])
    for (let u = 1.2; u < w.len - 2; u += 5.2) {
      for (let i = 0; i < 6; i++) w.bar(b, u + i * 0.25, u + 0.12 + i * 0.25, Y + 2.3, Y + 5, 0, 0.14, surf('metal', '#8C3F2C'), 'mid');
      w.rect(b, u, u + 1.1, Y, Y + 2.2, 0.03, S.base, 'mid');
    }
  // Louvre band and soffit above the open floor.
  b.prism(rect(0.05, UE, 0.05, 26), L1 - 0.4, L1 + 0.02, S.soffit, { bottom: S.soffit });
  for (const w of [wall(UE, 0, 0, 0), wall(0, 0, 0, 25.8), wall(UE, 26, UE, 0)]) {
    louvres(b, w, 0, w.len, L1 - 1.5, L1 - 0.15, 0.02, 0.12, 0.17, S.span, S.recess, 'near');
    const inner = new Plane(w.xz(w.len, -0.25), w.xz(0, -0.25));
    inner.rect(b, 0, w.len, L1 - 1.5, L1 - 0.2, 0, S.recess, 'far');
  }
  for (let i = 0; i < 6; i++) {
    const p = F(1.6 + i * 10, 1.5);
    b.column(p[0], p[1], 0.55, Y - 0.1, L1 - 0.4, S.column, 'far');
  }
  for (const v of [11, 20.5]) {
    const p = F(1.6, v);
    b.column(p[0], p[1], 0.55, Y - 0.1, L1 - 0.4, S.column, 'far');
  }
  for (let i = 0; i < 5; i++) for (const v of [5, 10]) if (i !== 2) {
    const [x, z] = F(5 + i * 9, v);
    b.box([x, L1 - 0.43, z], [0.25, 0.03, 0.25], S.lamp, { reach: 'near', collide: false });
  }
  railing(b, north, 16, north.len - 0.2, Y, 'rails', C.rail);
  railing(b, east, 0.2, 26, Y, 'rails', C.rail);
  // White bike racks beside the west corner.
  const rack = new Plane(F(5, 9), F(5, 20));
  for (let i = 0; i < 9; i++) {
    const u = i * 1.15;
    for (const o of [-0.45, 0.45]) rack.bar(b, u, u + 0.07, Y, Y + 1.25, o - 0.035, o + 0.035, S.column, 'near');
    rack.bar(b, u - 0.02, u + 0.09, Y + 1.25, Y + 1.33, -0.9, 0.9, S.column, 'near');
  }

  // Entrance floor on the crescent side: terrace on a plinth, dark glazed hall, canopy with a rounded nose.
  b.prism(rect(19.6, 57.5, 26, 53), 24, YS, C.concrete, { top: surf('paver', '#C4C2BA') });
  const hall = rect(19.6, 47, 26, 46.5);
  b.prism(hall, YS, MID[0] - 0.5, S.lobby);
  for (const w of [wall(19.6, 46.5, 47, 46.5), wall(47, 46.5, 47, 26)]) {
    for (let u = 0; u <= w.len; u += 1.9) w.bar(b, u - 0.04, u + 0.04, YS, LOW[1] - 0.4, 0, 0.12, S.recess, 'mid');
    w.bar(b, 0, w.len, YS + 2.7, YS + 2.8, 0, 0.12, S.recess, 'mid');
  }
  const nose = clean([F(19.8, 26.2), F(57.8, 26.2), F(57.8, 55.6), F(19.8, 55.6)]),
    slab = fillet(nose, nose.map((p) => (Math.hypot(p[0] - F(57.8, 55.6)[0], p[1] - F(57.8, 55.6)[1]) < 0.5 ? 4 : 0)), 15);
  b.prism(slab, LOW[1] - 0.45, LOW[1] + 0.35, S.edge, { bottom: S.soffit, top: C.hedge });
  for (let i = 0; i < 7; i++) for (const v of [49, 53]) {
    const [x, z] = F(23 + i * 5, v);
    b.box([x, LOW[1] - 0.48, z], [0.22, 0.03, 0.22], S.lamp, { reach: 'near', collide: false });
  }
  for (const v of [29, 36, 43, 50]) {
    const p = F(55.4, v);
    b.column(p[0], p[1], 0.55, YS - 0.3, LOW[1] - 0.4, S.column, 'far');
  }
  // Planting and rails on the canopy edge.
  b.planting(rect(54.6, 57.3, 27, 51), { y: LOW[1] + 0.35, size: 0.7, density: 1 });
  const edge = [F(57.4, 27), F(57.4, 51)];
  for (const h of [0.55, 0.85, 1.15]) new Plane(edge[1], edge[0]).bar(b, 0, 24, LOW[1] + h, LOW[1] + h + 0.05, 0, 0.06, S.rail, 'mid');
  b.railing([F(57.3, 52.8), F(57.3, 26.4)], YS, 1.1, S.fin);
  // Steel bollards with an orange band.
  for (let i = 0; i < 6; i++) {
    const [x, z] = F(26 + i * 5.2, 53.6);
    b.column(x, z, 0.11, YS - 0.4, YS + 0.8, C.steel, 'near');
    b.column(x, z, 0.118, YS + 0.6, YS + 0.7, surf('paint', '#E09A2E'), 'near');
  }
}

/** West corner: three bays of climbers on cables, a curved concrete tray under the lowest. */
function plantedCorner(b: Builder) {
  const whole = rect(-1.3, PLANT, -1.3, PLANT),
    nose = fillet(whole, whole.map((p) => (Math.hypot(p[0] - F(-1.3, -1.3)[0], p[1] - F(-1.3, -1.3)[1]) < 0.3 ? 2.5 : 0)), 15);
  b.prism(nose, L1 - 0.1, L1 + 1.3, S.tray, { bottom: S.tray, top: C.hedge, collide: false });
  b.planting(rect(-1, 11, -1, -0.1), { y: L1 + 1.2, size: 1.1, density: 2 });
  b.planting(rect(-1, -0.1, 0, 11), { y: L1 + 1.2, size: 1.1, density: 2 });
  for (const [y0] of [MID, TOP]) b.prism(nose, y0 - 0.5, y0 - 0.1, S.rail, { bottom: S.soffit, collide: false });
  const walls = [wall(PLANT, -0.75, 0.6, -0.75), wall(-0.75, 0.6, -0.75, PLANT)];
  walls.forEach((w, wi) => {
    for (const [y0, y1, dense] of [[LOW[0] + 1.3, LOW[1], 0.7], [MID[0], MID[1], 0.86], [TOP[0], TOP[1], 0.92]]) {
      for (let i = 0; i < 30; i++) {
        const u = 0.15 + i * 0.36;
        w.bar(b, u, u + 0.03, y0, y1, 0, 0.03, C.steel, 'near');
        // Climbers hang from the head of each bay in long thin strands and thin out towards its foot.
        for (let k = 0; k < 3; k++) {
          const q = hash(i, k, wi * 7 + y0);
          if (q > dense - 0.12 * k) continue;
          const len = (y1 - y0) * (0.3 + 0.65 * hash(k, i, y0)),
            r = 0.04 + 0.06 * hash(k, i, wi),
            top = y1 - k * (y1 - y0) * 0.24 * q;
          w.bar(b, u - r, u + r, Math.max(y0, top - len), top, -0.05, 0.05 + 0.2 * q, S.leaf[Math.floor(q * 40) % 5], k ? 'near' : 'mid');
        }
      }
    }
  });
}
