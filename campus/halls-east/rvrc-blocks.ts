import { defineBuilding, surf, type Builder, type P2, type P3, type Site } from '../../bake/builder.ts';
import { Axes, bump, laid, Wall } from '../utown-res/kit.ts';
import { groundRange, orientedFace, strut } from './kit.ts';

/**
 * Ridge View Residential College, Blocks A to E: three-storey face-brick hostels on the slope below Kent Ridge.
 * All five share one kit of parts, read off the 2023 road views of Blocks C, D and E: wings one room deep with a low tiled
 * gable and wide white soffits, ribbons of dark windows between white posts under a white ledge, white-parapet corridors
 * towards the court, and gable ends cut by two white slots.
 */
const C = {
  brick: surf('brick', '#b27a62'),
  white: surf('render', '#ebe7e0'),
  soffit: surf('render', '#d9d4cb'),
  tile: surf('rooftile', '#8f4f41'),
  annexTile: surf('metal', '#a34f4c'),
  fascia: surf('paint', '#2e3331'),
  teal: surf('paint', '#26332f'),
  glass: surf('glass', '#39464c'),
  frame: surf('metal', '#23272b'),
  dark: surf('render', '#665d56'),
  louvre: surf('louvre', '#3b3431'),
  door: surf('metal', '#5b4a43'),
  sign: surf('sign', '#dcdad4'),
  slab: surf('concrete', '#a8a49b'),
  rail: surf('metal', '#c6cacd'),
  step: surf('brick', '#8f5444'),
  tar: surf('paver', '#5c5d5e'),
};
const FLOOR = 3,
  DEPTH = 1.5,
  PITCH = 0.27;

/** Shared axes of the hall: u runs east-south-east, v up the page towards the road. */
const A = new Axes([0, 0], [0.9354, 0.3536]);
type Side = 'N' | 'S' | 'E' | 'W';
type Rect = readonly [u0: number, u1: number, v0: number, v1: number];
interface Wing {
  r: Rect;
  ridge: 'u' | 'v';
  /** The side with the open corridor. */
  corridor?: Side;
  /** Open porch cut out of a corner from the ground up to `to`. */
  notch?: { r: Rect; to: number };
  /** Faces drawn by hand elsewhere. */
  skip?: string;
}
interface Block {
  id: string;
  letter: string;
  /** First floor of the three storeys. */
  ff: number;
  wings: Wing[];
  /** Ground around it: levelled to just under the first floor. */
  yard: Rect[];
}

const BLOCKS: Block[] = [
  {
    id: 'w427077073',
    letter: 'A',
    ff: 20.2,
    wings: [
      { r: [-84, -44.6, 100.5, 108.4], ridge: 'u', corridor: 'N' },
      { r: [-83.8, -76.2, 104, 121], ridge: 'v', corridor: 'E' },
      { r: [-83, -68.8, 97.2, 108.4], ridge: 'v' },
      { r: [-56.2, -44.6, 99.3, 123.4], ridge: 'v', corridor: 'W' },
    ],
    yard: [[-85, -44, 98, 124]],
  },
  {
    id: 'w427077081',
    letter: 'B',
    ff: 26.3,
    wings: [
      { r: [-116.2, -108.4, 112.2, 148.4], ridge: 'v', corridor: 'E' },
      { r: [-116, -91.8, 116, 123.8], ridge: 'u', corridor: 'N' },
      { r: [-116, -104.5, 112, 123.8], ridge: 'v' },
      { r: [-116, -105, 141.8, 148.4], ridge: 'u', corridor: 'S' },
      { r: [-105.2, -92.1, 141.8, 155.5], ridge: 'v' },
    ],
    yard: [[-116, -92, 113, 154]],
  },
  {
    id: 'w427077076',
    letter: 'C',
    ff: 18.2,
    wings: [
      { r: [-78.9, -53, 168.8, 176.5], ridge: 'u', corridor: 'S' },
      { r: [-59.3, -50.6, 140.2, 172], ridge: 'v', corridor: 'W' },
      { r: [-70, -50.6, 140.2, 148.4], ridge: 'u', corridor: 'N' },
      { r: [-75, -62, 136, 148.4], ridge: 'v' },
      { r: [-53.6, -43.8, 164.6, 176.5], ridge: 'v', skip: 'N' },
    ],
    yard: [[-79, -44, 137, 176.5]],
  },
  {
    id: 'w427077083',
    letter: 'D',
    ff: 23,
    wings: [
      { r: [-148.5, -140.5, 146, 181.6], ridge: 'v', corridor: 'E' },
      { r: [-148.5, -120.5, 174.6, 182.4], ridge: 'u', corridor: 'S' },
      { r: [-140.6, -131, 176, 189.5], ridge: 'u' },
      { r: [-132, -120.6, 176, 186.5], ridge: 'u' },
      { r: [-141, -121, 147, 154.8], ridge: 'u', corridor: 'N' },
      { r: [-147.5, -135, 142.2, 154.8], ridge: 'v' },
    ],
    yard: [[-148, -121, 143, 188]],
  },
  {
    id: 'w427077084',
    letter: 'E',
    ff: 20.9,
    wings: [
      { r: [-120, -108.5, 199, 212.7], ridge: 'u', skip: 'NWE', notch: { r: [-120, -117.3, 209.6, 212.7], to: 23.4 } },
      { r: [-109, -80, 199, 207.3], ridge: 'u', corridor: 'S' },
      { r: [-120, -112.4, 175, 200], ridge: 'v', corridor: 'W' },
      { r: [-90, -80, 178.9, 203], ridge: 'v', corridor: 'W' },
    ],
    yard: [[-119, -81, 176, 206]],
  },
];

const OUT: Record<Side, P2> = { N: [0, 1], S: [0, -1], E: [1, 0], W: [-1, 0] };

/** A face of a wing, as [left, right] seen from outside, in hall axes. */
function edge([u0, u1, v0, v1]: Rect, s: Side): [P2, P2] {
  if (s === 'N') return [[u1, v1], [u0, v1]];
  if (s === 'S') return [[u0, v0], [u1, v0]];
  if (s === 'E') return [[u1, v0], [u1, v1]];
  return [[u0, v1], [u0, v0]];
}
const lerp2 = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** The stretches of a face not buried in another wing. */
function exposed(wings: Wing[], w: Wing, s: Side): [P2, P2][] {
  const [a, b] = edge(w.r, s),
    L = Math.hypot(b[0] - a[0], b[1] - a[1]),
    n = Math.round(L / 0.1),
    open = (i: number) => {
      const p = lerp2(a, b, (i + 0.5) / n),
        q: P2 = [p[0] + OUT[s][0] * 0.3, p[1] + OUT[s][1] * 0.3];
      return !wings.some((o) => o !== w && q[0] > o.r[0] && q[0] < o.r[1] && q[1] > o.r[2] && q[1] < o.r[3]);
    },
    out: [P2, P2][] = [];
  for (let i = 0, from = -1; i <= n; i++) {
    const on = i < n && open(i);
    if (on && from < 0) from = i;
    if (!on && from >= 0) {
      if (i - from > 12) out.push([lerp2(a, b, from / n), lerp2(a, b, i / n)]);
      from = -1;
    }
  }
  return out;
}

/** A ribbon of windows: white ledge above, white posts between, a brick sill course below. */
function ribbon(f: Wall, x0: number, x1: number, y: number, h = 1.25) {
  const n = Math.max(1, Math.round((x1 - x0) / 2.45)),
    w = (x1 - x0) / n;
  f.quad(x0, x1, y, y + h, 0.02, C.glass, 'far');
  f.box(x0 - 0.1, x1 + 0.1, y + h, y + h + 0.16, 0, 0.28, C.white, 'far');
  f.shelf(x0 - 0.05, x1 + 0.05, y - 0.1, y, 0, 0.12, C.brick, 'mid');
  for (let i = 0; i <= n; i++) f.box(Math.max(x0, x0 + i * w - 0.17), Math.min(x1, x0 + i * w + 0.17), y, y + h, 0, 0.12, C.white, 'mid');
  for (let i = 0; i < n; i++) for (let k = 1; k < 4; k++) f.quad(x0 + (i + k / 4) * w - 0.03, x0 + (i + k / 4) * w + 0.03, y, y + h, 0.04, C.frame, 'near');
}

/** The end of a wing: brick, white slot, brick with one window a floor, white slot, brick with a ribbon. */
function gableEnd(f: Wall, y0: number, letter?: string) {
  const L = f.L,
    m = L * 0.5,
    slots: P2[] = [
      [m - 2.3, m - 1.55],
      [m + 1.55, m + 2.3],
    ];
  for (const [a, b] of slots) {
    f.quad(a, b, y0 + 0.2, y0 + 3 * FLOOR + 0.15, 0.02, C.white, 'far');
    for (let k = 0; k < 3; k++) f.quad(a, b, y0 + k * FLOOR + 1.1, y0 + k * FLOOR + 2.5, 0.04, C.glass, 'mid');
  }
  for (let k = 0; k < 3; k++) {
    const y = y0 + k * FLOOR + 1.35;
    f.quad(m - 1.05, m + 1.05, y, y + 0.8, 0.02, C.glass, 'mid');
    f.box(m - 1.15, m + 1.15, y + 0.8, y + 0.92, 0, 0.18, C.white, 'near');
    f.box(m - 1.15, m + 1.15, y - 0.1, y, 0, 0.1, C.white, 'near');
    if (L - m - 2.3 > 2.6) ribbon(f, m + 2.6, L - 0.5, y0 + k * FLOOR + 1.0);
  }
  if (letter) f.box(m - 4.2, m - 3.4, 0, 0.01, 0, 0.01, C.white, 'near');
}

function corridor(b: Builder, f: Wall, y0: number, top: number) {
  const L = f.L,
    n = Math.max(1, Math.round(L / 4.9));
  for (let k = 0; k < 3; k++) {
    const y = y0 + k * FLOOR;
    f.box(0, L, y - 0.18, y, -DEPTH, 0, k ? C.white : C.slab, 'always', true);
    if (k) f.box(0, L, y, y + 1.05, -0.12, 0, C.white, 'always', true);
    for (let i = 0; i < n; i++) {
      const x = (i * L) / n;
      f.quad(x + 0.6, x + 1.5, y, y + 2.1, -DEPTH + 0.02, C.door, 'mid');
      f.quad(x + 1.9, x + L / n - 0.4, y + 1, y + 2.2, -DEPTH + 0.02, C.glass, 'mid');
    }
  }
  f.box(0, L, top - 0.35, top, -DEPTH, 0, C.white, 'always');
  for (let i = 0; i <= n; i++) f.box(Math.max(0, (i * L) / n - 0.15), Math.min(L, (i * L) / n + 0.15), y0, top, -0.4, -0.12, C.white, 'far', true);
}

/** Two tiled slopes with a white soffit and dark gutters, and the brick triangles under their ends. */
function gable(b: Builder, r: Rect, ridge: 'u' | 'v', y: number, tile = C.tile, over = 0.95) {
  const [u0, u1, v0, v1] = r,
    along = ridge === 'u',
    [l0, l1, w0, w1] = along ? [u0, u1, v0, v1] : [v0, v1, u0, u1],
    mid = (w0 + w1) / 2,
    half = (w1 - w0) / 2,
    P = (l: number, w: number, h: number): P3 => {
      const p = along ? A.at(l, w) : A.at(w, l);
      return [p[0], h, p[1]];
    },
    dir = (l: number, w: number): P2 => {
      const p = along ? A.at(l, w) : A.at(w, l);
      return [p[0], p[1]];
    },
    top = y + half * PITCH,
    low = y - over * PITCH,
    T = 0.2,
    a = l0 - 0.7,
    z = l1 + 0.7;
  for (const s of [-1, 1]) {
    const e = mid + s * (half + over),
      o = dir(0, s),
      up = 1 / Math.hypot(1, PITCH),
      n: P3 = [o[0] * PITCH * up, up, o[1] * PITCH * up];
    orientedFace(b, [P(a, e, low + T), P(z, e, low + T), P(z, mid, top + T), P(a, mid, top + T)], n, tile);
    orientedFace(b, [P(a, e, low), P(z, e, low), P(z, mid, top), P(a, mid, top)], [-n[0], -n[1], -n[2]], C.soffit);
    orientedFace(b, [P(a, e, low - 0.05), P(z, e, low - 0.05), P(z, e, low + T), P(a, e, low + T)], [o[0], 0, o[1]], C.fascia);
    for (const q of [-1, 1]) {
      const l = q < 0 ? a : z,
        d = dir(q, 0);
      orientedFace(b, [P(l, e, low), P(l, mid, top), P(l, mid, top + T), P(l, e, low + T)], [d[0], 0, d[1]], C.fascia);
      // Purlin ends under the verge
      for (let i = 0; i < 3; i++) {
        const w = mid + s * (half * (0.25 + i * 0.35)),
          h = top - Math.abs(w - mid) * PITCH - 0.1;
        strut(b, P(l - q * 0.08, w, h), P(l - q * 0.72, w, h), 0.1, 0.16, C.white, 'near');
      }
    }
  }
  for (const q of [-1, 1]) {
    const l = q < 0 ? l0 : l1,
      d = dir(q, 0);
    orientedFace(b, [P(l, w0, y - 0.02), P(l, w1, y - 0.02), P(l, mid, top)], [d[0], 0, d[1]], C.brick);
  }
}

function block(b: Builder, site: Site, k: Block) {
  const poly = site.def(k.id).poly,
    low = groundRange(site, poly).min - 1.5,
    top = k.ff + 3 * FLOOR,
    wall = ([p, q]: [P2, P2]) => new Wall(b, A.at(...p), A.at(...q));
  for (const w of k.wings) {
    const [u0, u1, v0, v1] = w.r,
      c = w.corridor,
      body = A.rect(u0 + (c === 'W' ? DEPTH : 0), u1 - (c === 'E' ? DEPTH : 0), v0 + (c === 'S' ? DEPTH : 0), v1 - (c === 'N' ? DEPTH : 0));
    if (w.notch) {
      const [n0, n1, m0] = w.notch.r,
        { to } = w.notch;
      b.prism(A.ring([[u0, v0], [u1, v0], [u1, v1], [n1, v1], [n1, m0], [n0, m0]]), low, to, C.brick, { top: false });
      b.prism(body, to, top, C.brick, { top: false, bottom: C.soffit });
    } else b.prism(body, low, top, C.brick, { top: false });
    gable(b, w.r, w.ridge, top);
    for (const s of ['N', 'S', 'E', 'W'] as Side[]) {
      if (w.skip?.includes(s)) continue;
      const end = (s === 'N' || s === 'S') === (w.ridge === 'v');
      for (const e of exposed(k.wings, w, s)) {
        const f = wall(e);
        if (s === c) corridor(b, f, k.ff, top);
        else if (end && f.L > 7 && !(c && f.L < 5)) gableEnd(f, k.ff);
        else if (f.L > 3.2) for (let i = 0; i < 3; i++) ribbon(f, 0.5, f.L - 0.5, k.ff + i * FLOOR + 1.0);
      }
    }
  }
}

/** Block C's road corner: the lean-to with its porch, and the gable over the drive. */
function blockC(b: Builder) {
  const k = BLOCKS[2],
    y = k.ff,
    f = new Wall(b, A.at(-43.8, 176.5), A.at(-53.6, 176.5));
  // brick, slot, window, slot, then the ribbons of the wing carry on
  for (const [a, z] of [
    [2.7, 3.5],
    [6.1, 6.9],
  ]) {
    f.quad(a, z, y, y + 3 * FLOOR + 0.6, 0.02, C.white, 'far');
    for (let i = 0; i < 3; i++) f.quad(a, z, y + i * FLOOR + 0.9, y + i * FLOOR + 2.5, 0.04, C.glass, 'mid');
  }
  for (let i = 0; i < 3; i++) {
    f.quad(3.8, 5.8, y + i * FLOOR + 1.3, y + i * FLOOR + 2.1, 0.02, C.glass, 'mid');
    f.box(3.7, 5.9, y + i * FLOOR + 2.1, y + i * FLOOR + 2.24, 0, 0.18, C.white, 'near');
    f.box(3.7, 5.9, y + i * FLOOR + 1.2, y + i * FLOOR + 1.3, 0, 0.1, C.white, 'near');
    ribbon(f, 7.2, f.L, y + i * FLOOR + 1);
  }
  f.box(1.1, 1.7, y + 1.4, y + 2, -0.1, 0.06, C.white, 'near');
  f.quad(1.2, 1.6, y + 1.5, y + 1.9, 0.07, C.dark, 'near');
  // Lean-to along the road side: windows, then brick, then an open porch on one white column past the corner
  const eave = y + 2.35,
    high = y + 3.25,
    lean = (v0: number, v1: number, wallU: number, outU: number) => {
      const p = (u: number, v: number, h: number): P3 => {
        const q = A.at(u, v);
        return [q[0], h, q[1]];
      };
      const e = A.at(1, 0),
        n: P3 = [e[0] * 0.3, 0.95, e[1] * 0.3];
      orientedFace(b, [p(wallU, v0, high), p(outU, v0, eave), p(outU, v1, eave), p(wallU, v1, high)], n, C.tile);
      orientedFace(b, [p(wallU, v0, high - 0.15), p(outU, v0, eave - 0.15), p(outU, v1, eave - 0.15), p(wallU, v1, high - 0.15)], [-n[0], -n[1], -n[2]], C.soffit);
      orientedFace(b, [p(outU, v0, eave - 0.4), p(outU, v1, eave - 0.4), p(outU, v1, eave), p(outU, v0, eave)], [e[0], 0, e[1]], v1 > 176 ? C.white : C.fascia);
      for (const v of [v0, v1]) {
        const d = A.at(0, v === v0 ? -1 : 1);
        orientedFace(b, [p(wallU, v, high), p(outU, v, eave), p(outU, v, eave - 0.4), p(wallU, v, high - 0.4)], [d[0], 0, d[1]], C.white);
      }
    };
  lean(150, 168.6, -50.6, -40.7);
  lean(168.6, 179, -43.8, -40.7);
  b.prism(A.rect(-50.7, -41.4, 151, 172.5), y - 3, y + 2.35, C.brick, { top: false });
  const e = new Wall(b, A.at(-41.4, 151), A.at(-41.4, 172.5));
  e.quad(0, 15.5, y + 0.85, y + 2.1, 0.02, C.white, 'far');
  for (const [a, w] of [[0.5, 2.6], [3.6, 2.6], [6.7, 2.6], [9.8, 2.6], [13, 1.7]]) e.window(a, a + w, y + 0.95, y + 2.05, 0.04, C.glass, C.frame, 3, 0.5);
  e.box(0, e.L, y - 0.15, y + 0.05, 0, 0.12, C.white, 'mid');
  for (const x of [15.8, 17.1, 18.4]) e.box(x, x + 0.95, y + 0.05, y + 0.95, 0.1, 0.5, C.rail, 'near');
  b.prism(A.rect(-41.75, -41.35, 176.1, 176.5), y - 1, y + 2.4, C.white, { reach: 'far', top: false });
  b.prism(A.rect(-43.8, -41.4, 172.5, 177.5), y - 1, y, C.slab, {});
}

/** Block E's road front: plant doors, the blank white panel, the open corner porch, and the two teal-edged lean-tos. */
function blockE(b: Builder, site: Site) {
  const y = 16.9,
    f = new Wall(b, A.at(-108.5, 212.7), A.at(-120, 212.7)),
    ff = BLOCKS[4].ff;
  f.quad(0.1, 2.7, y, y + 2.35, 0.03, C.door, 'mid');
  f.quad(1.38, 1.42, y, y + 2.35, 0.05, C.frame, 'near');
  f.quad(0.1, 2.7, y + 2.35, y + 3.2, 0.03, C.louvre, 'mid');
  f.quad(3, 7.6, y + 2.3, y + 3.2, 0.03, C.louvre, 'mid');
  f.box(-0.02, 7.7, y + 3.2, y + 3.4, 0, 0.22, C.white, 'far');
  f.box(2.75, 3, y + 2.3, y + 3.2, 0, 0.1, C.white, 'mid');
  f.box(3, 7.6, y + 2.18, y + 2.3, 0, 0.12, C.white, 'near');
  f.box(0, 7.6, ff + 0.35, ff + 2.1, 0, 0.08, C.white, 'far');
  f.box(-0.02, 7.8, ff + 2.1, ff + 2.3, 0, 0.3, C.white, 'far');
  ribbon(f, 0.3, 6.2, ff + FLOOR + 0.75);
  ribbon(f, 0.3, 8.4, ff + 2 * FLOOR + 1.1);
  f.text('E', 9.1, ff + FLOOR + 1.6, 0.8, 0.06, C.sign, 'far');
  // White drain pipes beside the way in
  for (let i = 0; i < 4; i++) f.box(7.9 + i * 0.26, 8.05 + i * 0.26, y - 0.4, y + 3.2, 0.02, 0.16, C.white, 'near');
  const w = new Wall(b, A.at(-120, 212.7), A.at(-120, 199)),
    inner = new Wall(b, A.at(-108.5, 207.4), A.at(-108.5, 212.7));
  inner.quad(0.1, 1, y + 6, ff + 3 * FLOOR + 0.2, 0.02, C.white, 'far');
  // The gable to the west: one white slot, one window a floor, then the corridors running on
  w.quad(3.5, 4.3, ff, ff + 3 * FLOOR + 0.6, 0.02, C.white, 'far');
  for (let k = 0; k < 3; k++) {
    const h = ff + k * FLOOR;
    w.quad(3.5, 4.3, h + 0.9, h + 2.5, 0.04, C.glass, 'mid');
    if (k) {
      w.quad(4.9, 7, h + 1.35, h + 2.15, 0.03, C.glass, 'mid');
      w.box(4.8, 7.1, h + 2.15, h + 2.3, 0, 0.18, C.white, 'near');
      w.box(4.8, 7.1, h + 1.25, h + 1.35, 0, 0.1, C.white, 'near');
    }
    const x = k ? 7.9 : 4.9;
    w.quad(x, w.L, h, h + 2.6, 0.03, C.dark, 'far');
    w.box(x, w.L, h - 0.35, h + 1.05, 0, 0.12, C.white, 'far');
    w.box(x, w.L, h + 1.18, h + 1.23, 0.02, 0.08, C.rail, 'near');
  }
  w.box(7.4, 7.9, y, ff + FLOOR, 0, 0.14, C.brick, 'far');
  // The corner: a brick pier, open below, a white balcony above
  const [n0, n1, m0, m1] = [-120, -117.3, 209.6, 212.7];
  b.prism(A.rect(n0, n0 + 0.5, m1 - 0.5, m1), y - 2, ff + 2.5, C.brick, { top: false, reach: 'always' });
  b.prism(A.rect(n0 + 0.02, n1, m0, m1 - 0.02), ff - 0.55, ff - 0.35, C.white, { reach: 'always', bottom: C.soffit });
  b.prism(A.rect(n0 + 0.02, n1, m0, m1 - 0.02), y - 1.5, y + 0.6, C.slab, {});
  for (const back of [new Wall(b, A.at(n1, m0), A.at(n0, m0)), new Wall(b, A.at(n1, m1), A.at(n1, m0))]) {
    for (const [lo, hi] of [[y + 0.6, ff - 0.55], [ff - 0.35, ff + 2.5]]) {
      back.quad(0, back.L, lo, hi, 0.03, C.soffit, 'far');
      back.quad(back.L / 2 - 0.55, back.L / 2 + 0.55, lo, lo + 2.1, 0.08, C.door, 'mid');
    }
  }
  for (const s of [f, w]) {
    const at = s === f ? [f.L - 2.7, f.L - 0.5] : [0.5, 3.1];
    s.box(at[0], at[1], ff - 0.55, ff - 0.35, -0.1, 0.12, C.white, 'mid');
    s.box(at[0], at[1], ff - 0.35, ff + 0.95, -0.12, 0.08, C.white, 'far', true);
    s.box(at[0], at[1], ff + 1.02, ff + 1.07, -0.04, 0.02, C.rail, 'near');
    s.box(at[0] - 0.05, at[1] + 0.05, ff + 2.45, ff + 2.6, 0, 0.12, C.white, 'near');
  }
  // Lean-tos against the lower half of the wing east of it
  const p = (u: number, v: number, h: number): P3 => {
    const q = A.at(u, v);
    return [q[0], h, q[1]];
  };
  const nn = A.at(0, 1),
    lean = (u0: number, u1: number, v0: number, v1: number, lo: number, hi: number, wallV: number) => {
      const n: P3 = [nn[0] * 0.25, 0.97, nn[1] * 0.25];
      orientedFace(b, [p(u0, v0, hi), p(u1, v0, hi), p(u1, v1, lo), p(u0, v1, lo)], n, C.tile);
      orientedFace(b, [p(u0, v0, hi - 0.2), p(u1, v0, hi - 0.2), p(u1, v1, lo - 0.2), p(u0, v1, lo - 0.2)], [-n[0], -n[1], -n[2]], C.soffit);
      orientedFace(b, [p(u0, v1, lo - 0.22), p(u1, v1, lo - 0.22), p(u1, v1, lo), p(u0, v1, lo)], [nn[0], 0, nn[1]], C.teal);
      const e = A.at(1, 0);
      orientedFace(b, [p(u1, v0, hi - 0.2), p(u1, v1, lo - 0.2), p(u1, v1, lo), p(u1, v0, hi)], [e[0], 0, e[1]], C.teal);
      b.prism(A.rect(u0 + 0.6, u1 - 0.6, v0, wallV), y - 2, lo - 0.05, C.brick, { top: false });
    };
  lean(-108.6, -93, 209.9, 213.3, y + 5.1, y + 5.9, 212.5);
  lean(-108.6, -94.5, 207.2, 211, y + 7.4, y + 8.2, 210.3);
  const g = new Wall(b, A.at(-93.6, 212.5), A.at(-108.5, 212.5)),
    h = new Wall(b, A.at(-95.1, 210.3), A.at(-108.5, 210.3)),
    G = g.L,
    H = h.L;
  h.quad(0, H, y + 5.8, y + 7.2, 0.02, C.white, 'far');
  for (const x of [H - 2.7, H - 7, H - 11]) h.quad(x, x + 2.5, y + 5.9, y + 7.1, 0.04, C.glass, 'mid');
  h.quad(H - 3.9, H - 3.1, y + 6.6, y + 7, 0.04, C.dark, 'near');
  g.quad(G - 7.4, G - 0.1, y + 3.7, y + 4.8, 0.02, C.louvre, 'mid');
  g.quad(G - 2, G - 0.1, y + 1.7, y + 3.7, 0.02, C.door, 'mid');
  g.box(G - 7.6, G - 2, y + 3.5, y + 3.68, 0, 0.15, C.white, 'mid');
  g.box(G - 4.3, G - 4.05, y + 3.68, y + 4.8, 0, 0.08, C.white, 'near');
  g.quad(0.3, G - 7.7, y + 1.8, y + 4.8, 0.02, C.louvre, 'mid');
  g.box(0.2, G - 7.6, y + 1.55, y + 1.8, 0, 0.12, C.slab, 'near');
  for (let i = 0; i < 7; i++) g.box(G - 1.9, G - 0.5, y - 0.1 + i * 0.27, y - 0.06 + i * 0.27, 0.45, 0.5, C.step, 'near');
  for (const x of [G - 1.9, G - 0.55]) g.box(x, x + 0.05, y - 0.4, y + 2.6, 0.45, 0.5, C.step, 'near');
  // Brick steps from the pavement to the way in at the corner
  const lo = A.at(-117.8, 220.5),
    hi = A.at(-117.8, 213.8),
    yl = site.ground(lo[0], lo[1]);
  b.stairs(lo, hi, 2.6, yl, y + 0.6, C.step);
  b.prism(A.rect(-119.6, -116.2, 212.2, 213.9), y - 1.5, y + 0.6, C.slab, {});
  for (const u of [-119.2, -116.4]) strut(b, p(u, 220.5, yl + 0.95), p(u, 213.8, y + 1.55), 0.06, 0.06, C.rail, 'mid');
}

/** Two small brick buildings on the lawn between Blocks C and E, and the white wall by Block C's drive. */
function lawnBuildings(b: Builder, site: Site) {
  const box: Rect = [-65.4, -60.2, 197, 201.4], // coursed brick box held off the ground
    y = site.ground(...A.at(-62.8, 199.2));
  for (let i = 0; i < 4; i++) {
    const u = box[0] + 0.5 + i * 1.3;
    b.prism(A.rect(u, u + 0.3, box[2] + 0.5, box[3] - 0.5), y - 1, y + 1.3, C.brick, { top: false });
  }
  b.prism(A.rect(...box), y + 1.3, y + 4.1, C.brick, { bottom: C.dark });
  b.planting(A.rect(box[0] - 0.6, box[1] + 0.6, box[3] + 0.2, box[3] + 2.4), { size: 1.1, density: 1.8 });
  for (const s of ['N', 'E', 'W', 'S'] as Side[]) {
    const f = new Wall(b, ...(edge(box, s).map((p) => A.at(...p)) as [P2, P2]));
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 6; c++) if ((r * 5 + c * 3) % 4 < 2) f.box((c * f.L) / 6, ((c + 1) * f.L) / 6 - 0.05, y + 1.35 + r * 0.7, y + 1.97 + r * 0.7, 0, 0.12, C.brick, 'near');
  }
  const p: Rect = [-77, -67.5, 197.5, 204],
    g = site.ground(...A.at(-72, 201));
  b.prism(A.rect(p[0] + 0.5, p[1] - 0.5, p[2] + 0.5, p[3] - 0.5), g - 1, g + 3.1, C.glass, { top: false });
  b.prism(A.rect(p[0] - 0.6, p[1] + 0.6, p[2] - 0.6, p[3] + 0.6), g + 3.1, g + 3.6, C.fascia, {});
  for (const s of ['N', 'E'] as Side[]) {
    const f = new Wall(b, ...(edge(p, s).map((q) => A.at(...q)) as [P2, P2]));
    for (let x = 0.2; x < f.L; x += 1.55) f.box(x, x + 0.35, g - 0.8, g + 3.1, -0.5, 0.25, C.brick, 'far');
  }
  const wall: P2[] = [
    [8, -196.6],
    [25, -191.4],
  ];
  const w = new Wall(b, wall[1], wall[0]);
  w.box(0, w.L, site.ground(...wall[1]) - 0.8, 20, -0.3, 0, C.white, 'always', true);
}

/** Block A's low red-roofed hall at the end nearest the Tower. */
function annexA(b: Builder, site: Site) {
  const r: Rect = [-46, -34.8, 112.6, 123.9],
    y = 18.6,
    top = y + 5.4,
    low = groundRange(site, A.rect(...r)).min - 1.5;
  b.prism(A.rect(...r), low, top, C.brick, { top: false });
  gable(b, r, 'v', top, C.annexTile, 0.8);
  for (const s of ['N', 'S', 'E'] as Side[]) {
    const f = new Wall(b, ...(edge(r, s).map((p) => A.at(...p)) as [P2, P2]));
    ribbon(f, s === 'E' ? 0.6 : s === 'S' ? 2.2 : 0.6, f.L - (s === 'N' ? 2.2 : 0.6), y + 1.2, 1.6);
  }
}

export default defineBuilding({
  id: 'halls-east-rvrc-blocks',
  replaces: BLOCKS.map((b) => b.id),
  sources: [
    'KartaView 1857577257, 1872651529, 1872651657, 1872651737 (2022-07, 2023-03): Block E road front, plant doors, white panel, lean-tos with teal gutters, corner porch and gable end',
    'KartaView 1872651305, 1872651097 (2023-03): Block C road corner, lean-to and porch, gable end with two white slots, window ribbons',
    'KartaView 1872651753, 1872651689 (2023-03): Block D north front above the bus stop',
    'dossiers/halls/rvrc-03.jpg, rvrc-04.jpg (2006): brick ribbons, white corridor parapets, white columns, wide soffits',
    'KartaView 1872651273, 1872651417 (2023-03): the coursed brick box and the finned pavilion on the lawn',
    'Esri World Imagery: wings, ridges and the red roof at the end of Block A',
  ],
  guesses: [
    'Blocks A and B, hidden by trees from every public road view, repeat the parts of Blocks C, D and E',
    'corridors face the courts on all five blocks; the photos show them on Block E and on one unnamed block in 2006',
    'floor levels of Blocks A and B, set from the slope around them',
    'the low hall at the end of Block A: only its roof is seen',
    'the exact place, depth and use of the two small brick buildings between Blocks C and E, each seen through trees from the road',
    'floors and doors inside the open corner porch of Block E, in deep shade in the photo',
  ],
  grades: [
    ...BLOCKS.flatMap((k) => k.yard.map((r) => ({ ring: A.rect(...r), y: k.ff - 0.12, falloff: 6 }))),
    { ring: A.rect(-109, -106, 212, 217), y: 16.85, falloff: 3 },
  ],
  // The fire access stays clear of trunks
  clearTrees: [[[42, -191], [30, -191.8], [10, -196], [-4, -201], [-6, -195.6], [8, -190], [29, -185], [42, -184.6]]],
  build(b, site) {
    for (const k of BLOCKS) block(b, site, k);
    blockC(b);
    blockE(b, site);
    annexA(b, site);
    lawnBuildings(b, site);
    // Fire engine access between Block C and the white wall
    laid(b, site, [[41.6, -187.8], [30, -188.4], [9, -193], [-4.5, -198.3]], 2.3, C.tar, 'far', (x, z) => 0.12 + bump(site, x, z));
    // Slabs in the grass up to the double doors
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 8; j++) {
        const [u, v] = [-110.8 + i * 0.6, 213.1 + j * 0.55];
        laid(b, site, [A.at(u, v), A.at(u, v + 0.4)], 0.23, C.slab, 'near', 0.04);
      }
    const d = new Wall(b, A.at(-120.6, 186.5), A.at(-131, 186.5));
    d.text('D', 0.7, BLOCKS[3].ff + FLOOR + 2.55, 0.7, 0.32, C.sign, 'far');
  },
});
