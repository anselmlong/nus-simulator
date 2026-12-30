import {
  clean,
  dist2,
  edgeNormal,
  lerp,
  offset,
  surf,
  type Builder,
  type P2,
  type P3,
  type Reach,
  type Ring,
  type Site,
  type Surface,
} from '../../bake/builder.ts';

/** Surfaces calibrated against the utown-res dossier photos. */
export const PAL = {
  // Tembusu, Acacia, CAPT, RC4
  white: surf('render', '#e6e5e0'),
  whiteShade: surf('render', '#c8c8c2'),
  darkGlass: surf('glass', '#232c32'),
  podiumRoof: surf('membrane', '#8a8d8a'),

  // CAPT and RC4 in daylight (KartaView 1872620185, 1872620073, 1872625433)
  captWhite: surf('render', '#f4f4f2'),
  captTeal: surf('glass', '#5d8d90'),
  captPanel: surf('louvre', '#866051'),
  captHood: surf('paint', '#a67c69'),
  captBox: surf('paint', '#6e4d45'),
  captRoom: surf('glass', '#41605f'),
  captSlot: surf('paint', '#20282a'),
  captSlat: surf('paint', '#5a443d'),
  captFrame: surf('metal', '#423a3d'),
  captLattice: surf('paint', '#64453d'),
  captSoffit: surf('paint', '#c98250'),
  captDoor: surf('paint', '#a06c60'),
  captShutter: surf('louvre', '#6d5450'),
  captGrey: surf('render', '#8b8e90'),
  shieldRed: surf('paint', '#a8322c'),
  shieldGold: surf('paint', '#d0a24a'),
  roadYellow: surf('paint', '#d3a93a'),
  greyShutter: surf('louvre', '#8f9396'),
  deckRoof: surf('membrane', '#a3a39c'),
  voidDark: surf('paint', '#2a2a2c'),
  asphalt: surf('concrete', '#55565a'),
  driveTar: surf('concrete', '#6d6b67'),
  kerbBlack: surf('paint', '#2c2d2f'),
  kerbWhite: surf('concrete', '#d9d8d2'),
  totemCream: surf('render', '#e4e0d2'),
  totemOrange: surf('render', '#d9743a'),
  totemInk: surf('paint', '#3a3a3a'),
  wayBlue: surf('sign', '#2a4c9b'),
  // Tembusu and Cinnamon (KartaView 1872624121, 1872623849)
  boxHead: surf('metal', '#5f666c'),
  ledge: surf('metal', '#53585d'),
  crown: surf('louvre', '#777c82'),
  mesh: surf('paint', '#a5a19c'),
  courtGlass: surf('glass', '#5c9c92'),
  balustrade: surf('paint', '#a9bab7'),
  postGrey: surf('paint', '#6c7072'),
  stoneJoint: surf('render', '#b8a89d'),
  stoneWall: surf('render', '#ddd2ca'),
  louvreWhite: surf('louvre', '#dcdedd'),
  louvreGrey: surf('louvre', '#a4a7a8'),
  louvreDark: surf('louvre', '#4d4f52'),
  slatGrey: surf('metal', '#85888b'),
  canopyGrey: surf('metal', '#7d8285'),
  canopySoffit: surf('metal', '#9a9d9e'),
  plantRed: surf('metal', '#b5533f'),
  riserRed: surf('metal', '#c8322b'),
  redDeck: surf('paint', '#6a4d45'),
  hedgeLawn: surf('hedge', '#6d8f45'),
  lampGrey: surf('metal', '#8d9499'),
  pv: surf('solar', '#1f2a3c'),

  // UTown Residence (UTR)
  nusOrange: surf('sign', '#e67225'),

  // NUS College (former Yale-NUS)
  ynSoffitBeam: surf('timber', '#6d4428'),
  ynTerracotta: surf('paver', '#966651'),
  ynCanopyGlass: surf('glass', '#7c9689'),
  ynWater: surf('water', '#344c3d'),

  // Shared site / landscape
  concrete: surf('concrete', '#a8a7a1'),
  plinth: surf('concrete', '#8d8c86'),
  paver: surf('paver', '#b8b4aa'),
  stepStone: surf('paver', '#d4d0c5'),
  hedge: surf('hedge', '#4e6c38'),
  railMetal: surf('metal', '#5c6064'),
} as const;

export function groundRange(site: Site, ring: Ring): { min: number; max: number; mid: number } {
  let min = Infinity;
  let max = -Infinity;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    for (const t of [0, 0.5]) {
      const y = site.ground(lerp(a[0], b[0], t), lerp(a[1], b[1], t));
      if (y < min) min = y;
      if (y > max) max = y;
    }
  }
  return { min, max, mid: (min + max) / 2 };
}

export function facing(a: P2, b: P2, nx: number, nz: number, minDot = 0.5): boolean {
  const n = edgeNormal(a, b);
  return n[0] * nx + n[1] * nz >= minDot;
}

export function wallFrame(a: P2, b: P2) {
  const L = dist2(a, b);
  const t: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  const n = edgeNormal(a, b);
  return {
    L,
    t,
    n,
    at: (u: number, o: number): P2 => [a[0] + t[0] * u + n[0] * o, a[1] + t[1] * u + n[1] * o],
  };
}

/** Axis-aligned box standing out from wall edge a -> b (`u` along edge, `o` outward along edgeNormal). */
export function wallBox(
  b: Builder,
  a: P2,
  bPt: P2,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  out0: number,
  out1: number,
  s: Surface,
  reach: Reach = 'mid',
  collide = false,
) {
  const L = dist2(a, bPt);
  if (L < 1e-3 || u1 - u0 < 0.02 || y1 - y0 < 0.02 || out1 - out0 < 0.02) return;
  const f = wallFrame(a, bPt);
  b.prism([f.at(u0, out0), f.at(u1, out0), f.at(u1, out1), f.at(u0, out1)], y0, y1, s, {
    reach,
    collide,
    bottom: s,
    occlude: false,
  });
}

/** Lightweight 3-face projecting shelf/hood (top + front + underside = 6 tris vs 12 for prism). */
export function wallShelf(
  b: Builder,
  a: P2,
  bPt: P2,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  out0: number,
  out1: number,
  s: Surface,
  reach: Reach = 'mid',
) {
  const L = dist2(a, bPt);
  if (L < 1e-3 || u1 - u0 < 0.02 || y1 - y0 < 0.02 || out1 - out0 < 0.02) return;
  const f = wallFrame(a, bPt);
  const i0 = f.at(u0, out0),
    i1 = f.at(u1, out0),
    o0 = f.at(u0, out1),
    o1 = f.at(u1, out1);
  // Front edge
  b.face(
    [
      [o0[0], y0, o0[1]],
      [o1[0], y0, o1[1]],
      [o1[0], y1, o1[1]],
      [o0[0], y1, o0[1]],
    ],
    [f.n[0], 0, f.n[1]],
    s,
    reach,
  );
  // Top face
  b.face(
    [
      [i0[0], y1, i0[1]],
      [i1[0], y1, i1[1]],
      [o1[0], y1, o1[1]],
      [o0[0], y1, o0[1]],
    ],
    [0, 1, 0],
    s,
    reach,
  );
  // Underside face
  b.face(
    [
      [i1[0], y0, i1[1]],
      [i0[0], y0, i0[1]],
      [o0[0], y0, o0[1]],
      [o1[0], y0, o1[1]],
    ],
    [0, -1, 0],
    s,
    reach,
  );
}

/** Outward-facing flat quad on wall edge a -> b at offset `out`. */
export function wallQuad(
  b: Builder,
  a: P2,
  bPt: P2,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  out: number,
  s: Surface,
  reach: Reach = 'mid',
) {
  const L = dist2(a, bPt);
  if (L < 1e-3 || u1 - u0 < 0.03 || y1 - y0 < 0.03) return;
  const f = wallFrame(a, bPt);
  const p0 = f.at(u0, out),
    p1 = f.at(u1, out);
  b.face(
    [
      [p0[0], y0, p0[1]],
      [p1[0], y0, p1[1]],
      [p1[0], y1, p1[1]],
      [p0[0], y1, p0[1]],
    ],
    [f.n[0], 0, f.n[1]],
    s,
    reach,
  );
}

/** Place 3D lettering on outward-facing wall a -> b (`fromLeft` measured from `b` toward `a`). */
export function wallText(
  b: Builder,
  a: P2,
  bPt: P2,
  str: string,
  o: {
    fromLeft: number;
    y: number;
    height: number;
    out?: number;
    surface: Surface;
    font?: string;
    spacing?: number;
    depth?: number;
    reach?: Reach;
  },
) {
  const L = dist2(a, bPt);
  if (L < 1e-3) return;
  const along: P2 = [(a[0] - bPt[0]) / L, (a[1] - bPt[1]) / L];
  const n = edgeNormal(a, bPt);
  const out = o.out ?? 0.1;
  b.text(str, {
    at: [bPt[0] + along[0] * o.fromLeft + n[0] * out, o.y, bPt[1] + along[1] * o.fromLeft + n[1] * out],
    along,
    height: o.height / 1.38,
    surface: o.surface,
    font: o.font ?? 'helvetiker_bold',
    spacing: o.spacing,
    depth: o.depth ?? 0.1,
    reach: o.reach ?? 'far',
  });
}

/** Local rectangle in OBB frame (c, u, v = [-u1, u0]). */
export function localRect(c: P2, u: P2, u0: number, u1: number, v0: number, v1: number): P2[] {
  const v: P2 = [-u[1], u[0]];
  const p = (pu: number, pv: number): P2 => [c[0] + u[0] * pu + v[0] * pv, c[1] + u[1] * pu + v[1] * pv];
  return clean([p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)]);
}

const sub3 = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross3 = (a: P3, b: P3): P3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit3 = (a: P3): P3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Oriented flat quad facing toward `towards` (or double-sided if null). */
export function quad3(b: Builder, p: readonly [P3, P3, P3, P3], towards: P3 | null, s: Surface, reach: Reach = 'far') {
  const n = unit3(cross3(sub3(p[2], p[0]), sub3(p[3], p[1])));
  const dot = towards ? n[0] * towards[0] + n[1] * towards[1] + n[2] * towards[2] : 1;
  const m: P3 = dot < 0 ? [-n[0], -n[1], -n[2]] : n;
  b.face(p, m, s, reach);
  if (!towards) b.face(p, [-m[0], -m[1], -m[2]], s, reach);
}

/** Grounded concrete plinth below lowest ground on every side so sloped sites never float. */
export function plinth(b: Builder, ring: Ring, lowY: number, topY: number, s: Surface = PAL.plinth) {
  if (topY <= lowY + 0.05) return;
  // Proud of the wall, whose own base runs down behind it
  b.prism(offset(ring, 0.06), lowY, topY, s, { top: s, reach: 'always', collide: true, occlude: true });
}

/** Metres along `u` (from the origin to `towards`) and `v` (to its left on a north-up map), for buildings that are not square to the grid. */
export class Axes {
  readonly L: number;
  private o: P2;
  private u: P2;
  constructor(o: P2, towards: P2) {
    this.o = o;
    this.L = dist2(o, towards);
    this.u = [(towards[0] - o[0]) / this.L, (towards[1] - o[1]) / this.L];
  }
  at(u: number, v: number): P2 {
    const [x, z] = this.u;
    return [this.o[0] + x * u + z * v, this.o[1] + z * u - x * v];
  }
  uv(p: P2): P2 {
    const [x, z] = this.u,
      dx = p[0] - this.o[0],
      dz = p[1] - this.o[1];
    return [dx * x + dz * z, dx * z - dz * x];
  }
  rect(u0: number, u1: number, v0: number, v1: number): P2[] {
    return clean([this.at(u0, v0), this.at(u1, v0), this.at(u1, v1), this.at(u0, v1)]);
  }
  ring(p: readonly P2[]): P2[] {
    return clean(p.map(([u, v]) => this.at(u, v)));
  }
}

/** One face of a building as the viewer in front of it sees it: x runs from the left corner, `out` towards the viewer. */
export class Wall {
  readonly L: number;
  private l: P2;
  private r: P2;
  private b: Builder;
  constructor(b: Builder, left: P2, right: P2) {
    this.b = b;
    this.l = left;
    this.r = right;
    this.L = dist2(left, right);
  }
  at(x: number, y: number, out: number): P3 {
    const p = wallFrame(this.r, this.l).at(this.L - x, out);
    return [p[0], y, p[1]];
  }
  box(x0: number, x1: number, y0: number, y1: number, o0: number, o1: number, s: Surface, reach: Reach = 'mid', collide = false) {
    wallBox(this.b, this.r, this.l, this.L - x1, this.L - x0, y0, y1, o0, o1, s, reach, collide);
  }
  quad(x0: number, x1: number, y0: number, y1: number, out: number, s: Surface, reach: Reach = 'mid') {
    wallQuad(this.b, this.r, this.l, this.L - x1, this.L - x0, y0, y1, out, s, reach);
  }
  shelf(x0: number, x1: number, y0: number, y1: number, o0: number, o1: number, s: Surface, reach: Reach = 'mid') {
    wallShelf(this.b, this.r, this.l, this.L - x1, this.L - x0, y0, y1, o0, o1, s, reach);
  }
  text(str: string, x: number, y: number, height: number, out: number, surface: Surface, reach: Reach = 'near') {
    wallText(this.b, this.r, this.l, str, { fromLeft: x, y, height, out, surface, reach, depth: 0.03 });
  }
  /** A dark-framed window lying on the wall, divided into `cols` lights with one bar at `bar` of its height. */
  window(x0: number, x1: number, y0: number, y1: number, out: number, glass: Surface, frame: Surface, cols: number, bar = 0.35, reach: Reach = 'far') {
    this.quad(x0, x1, y0, y1, out, glass, reach);
    for (let i = 0; i <= cols; i++) {
      const x = lerp(x0 + 0.04, x1 - 0.04, i / cols);
      this.quad(x - 0.04, x + 0.04, y0, y1, out + 0.02, frame, 'near');
    }
    for (const y of [y0 + 0.04, lerp(y0, y1, bar), y1 - 0.04]) this.quad(x0, x1, y - 0.04, y + 0.04, out + 0.02, frame, 'near');
  }
  /** A rail of brown horizontal slats with gaps between them, in panels held by posts. */
  slats(x0: number, x1: number, y: number, h: number, out: number, s: Surface, reach: Reach = 'far') {
    const n = Math.round(h / 0.19),
      panels = Math.max(1, Math.round((x1 - x0) / 1.8));
    for (let i = 0; i < n; i++) this.box(x0, x1, y + 0.08 + (i * h) / n, y + 0.19 + (i * h) / n, out - 0.02, out + 0.03, s, reach);
    for (let i = 0; i <= panels; i++) {
      const x = lerp(x0 + 0.03, x1 - 0.03, i / panels);
      this.box(x - 0.03, x + 0.03, y, y + h, out - 0.07, out - 0.02, s, 'near');
    }
  }
  /** The same rail on a stair or ramp, its foot running from `ya` at x0 to `yb` at x1. */
  rake(x0: number, x1: number, ya: number, yb: number, h: number, out: number, s: Surface) {
    const n = Math.round(h / 0.17);
    for (let i = 0; i < n; i++) {
      const lo = 0.1 + (i * h) / n;
      quad3(this.b, [this.at(x0, ya + lo, out), this.at(x1, yb + lo, out), this.at(x1, yb + lo + 0.1, out), this.at(x0, ya + lo + 0.1, out)], null, s, 'mid');
    }
  }
}

/** A low NUS totem: orange cap over a cream board, black lettering on both faces. `along` is the way the front reads. */
export function totem(b: Builder, site: Site, at: P2, along: P2, lines: readonly string[], address = '') {
  const l = Math.hypot(along[0], along[1]),
    t: P2 = [along[0] / l, along[1] / l],
    y = site.ground(at[0], at[1]),
    end = (k: number): P2 => [at[0] + t[0] * k, at[1] + t[1] * k];
  b.prism(fat(end(-0.72), end(0.72), 0.14), y - 0.6, y + 1.65, PAL.totemCream, { reach: 'mid' });
  b.prism(fat(end(-0.74), end(0.74), 0.16), y + 1.65, y + 1.92, PAL.totemOrange, { reach: 'mid', collide: false });
  for (const k of [0.72, -0.72]) {
    const f = new Wall(b, end(-k), end(k));
    lines.forEach((s, i) => f.text(s, 0.2, y + 1.3 - i * 0.2, 0.13, 0.15, PAL.totemInk));
    f.box(0.2, 1.24, y + 0.93, y + 0.945, 0.14, 0.15, PAL.totemInk, 'near');
    if (address) f.text(address, 0.2, y + 0.8, 0.055, 0.15, PAL.totemInk);
    f.text('NUS', 1.08, y + 1.74, 0.09, 0.17, PAL.white);
  }
}
const fat = (a: P2, b: P2, half: number): P2[] => {
  const n = edgeNormal(a, b);
  return clean([
    [a[0] + n[0] * half, a[1] + n[1] * half],
    [b[0] + n[0] * half, b[1] + n[1] * half],
    [b[0] - n[0] * half, b[1] - n[1] * half],
    [a[0] - n[0] * half, a[1] - n[1] * half],
  ]);
};

/** The grey post with a shallow dish head that lights every college forecourt, about 4 m high. */
export function dishLamp(b: Builder, site: Site, [x, z]: P2) {
  const y = site.ground(x, z);
  b.column(x, z, 0.07, y - 0.3, y + 3.7, PAL.lampGrey, 'mid');
  const ring = (r: number): P2[] => clean(Array.from({ length: 10 }, (_, i): P2 => [x + r * Math.cos((i * Math.PI) / 5), z + r * Math.sin((i * Math.PI) / 5)]));
  b.sweep(ring(0.12), [[0, y + 3.6], [0.43, y + 4], [0.43, y + 4.05]], PAL.lampGrey, 'mid');
  b.prism(ring(0.55), y + 4.04, y + 4.06, PAL.lampGrey, { bottom: PAL.white, reach: 'mid', collide: false, occlude: false });
}

export { offset };

/** How far the ground stands above a point within half a metre of it: a laid strip needs that much more lift to stay clear. */
export const bump = (site: Site, x: number, z: number) =>
  Math.max(0, ...([[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]] as const).map(([i, j]) => site.ground(x + i, z + j) - site.ground(x, z)));

/** Asphalt or slabs laid over the slope along a line, with clean edges: a sheet a few centimetres above the ground. */
export function laid(b: Builder, site: Site, line: readonly P2[], half: number, s: Surface, reach: Reach = 'far', lift: number | ((x: number, z: number) => number) = 0.06) {
  const across = Math.max(2, Math.ceil(half * 2)),
    rows: P3[][] = [];
  line.forEach((p, i) => {
    if (!i) return;
    const a = line[i - 1],
      n = Math.max(1, Math.ceil(dist2(a, p))),
      side = (k: number): P2 => {
        const q = line[Math.max(0, k - 1)],
          r = line[Math.min(line.length - 1, k + 1)],
          l = dist2(q, r);
        return [-(r[1] - q[1]) / l, (r[0] - q[0]) / l];
      },
      [m0, m1] = [side(i - 1), side(i)];
    for (let k = i > 1 ? 1 : 0; k <= n; k++) {
      const t = k / n,
        row: P3[] = [];
      for (let j = 0; j <= across; j++) {
        const o = ((2 * j) / across - 1) * half,
          x = a[0] + (p[0] - a[0]) * t + (m0[0] + (m1[0] - m0[0]) * t) * o,
          z = a[1] + (p[1] - a[1]) * t + (m0[1] + (m1[1] - m0[1]) * t) * o;
        row.push([x, site.ground(x, z) + (typeof lift === 'number' ? lift : lift(x, z)), z]);
      }
      rows.push(row);
    }
  });
  for (let i = 1; i < rows.length; i++)
    for (let j = 1; j <= across; j++) quad3(b, [rows[i - 1][j - 1], rows[i - 1][j], rows[i][j], rows[i][j - 1]], [0, 1, 0], s, reach);
}
