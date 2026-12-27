import {
  clean,
  dist2,
  edgeNormal,
  fillet,
  offset,
  surf,
  type Builder,
  type FacadeRecipe,
  type P2,
  type P3,
  type Reach,
  type Ring,
  type Site,
  type Surface,
} from '../../bake/builder.ts';
import { packSurface } from '../../bake/mesh.ts';

export const C = {
  white: surf('render', '#e4e5e3'),
  offWhite: surf('render', '#d4d5d2'),
  grey: surf('render', '#a3a7aa'),
  midGrey: surf('render', '#83888b'),
  slate: surf('render', '#5d666f'),
  concrete: surf('concrete', '#b1afa8'),
  oldConcrete: surf('concrete', '#8d897f'),
  brick: surf('brick', '#8a4638'),
  tile: surf('paver', '#6b352c'),
  yellow: surf('render', '#e0b43c'),
  gold: surf('metal', '#a89670'),
  goldLouvre: surf('louvre', '#9f8e6b'),
  goldDark: surf('metal', '#7b6c50'),
  rail: surf('metal', '#a3a6a5'),
  steel: surf('metal', '#c3c6c7'),
  dark: surf('metal', '#4a4b49'),
  darkLouvre: surf('louvre', '#6a675f'),
  greyLouvre: surf('louvre', '#8f9496'),
  shutter: surf('louvre', '#6f7274'),
  teal: surf('glass', '#4f8583'),
  blueGlass: surf('glass', '#47718c'),
  darkGlass: surf('glass', '#34444a'),
  deck: surf('membrane', '#9b9d98'),
  sign: surf('sign', '#33373a'),
  void: surf('render', '#5a5753'),
  granite: surf('paver', '#b3b5b6'),
  hedge: surf('hedge', '#4c6b34'),
  maroonHedge: surf('hedge', '#5f3a3d'),
};

/** One wall seen from outside: u runs from a to b, o stands out from the wall. `left` below is the viewer's left, which is b. */
export class Face {
  readonly a: P2;
  readonly b: P2;
  readonly len: number;
  readonly n: P2;
  readonly t: P2;
  constructor(a: P2, b: P2) {
    this.a = a;
    this.b = b;
    this.len = dist2(a, b);
    this.n = edgeNormal(a, b);
    this.t = [(b[0] - a[0]) / this.len, (b[1] - a[1]) / this.len];
  }
  at(u: number, o = 0): P2 {
    return [this.a[0] + this.t[0] * u + this.n[0] * o, this.a[1] + this.t[1] * u + this.n[1] * o];
  }
  p(u: number, y: number, o = 0): P3 {
    const q = this.at(u, o);
    return [q[0], y, q[1]];
  }
  rect(u0: number, u1: number, o0: number, o1: number): P2[] {
    return clean([this.at(u0, o0), this.at(u1, o0), this.at(u1, o1), this.at(u0, o1)], 1e-3);
  }
  bar(b: Builder, u0: number, u1: number, y0: number, y1: number, o0: number, o1: number, s: Surface, reach: Reach = 'mid') {
    if (u1 - u0 < 0.02 || y1 - y0 < 0.01) return;
    // prism merges points closer than 5 cm, so slim bars are laid as faces
    if (Math.min(u1 - u0, o1 - o0) < 0.07) return this.slim(b, u0, u1, y0, y1, o0, o1, s, reach);
    b.prism(this.rect(u0, u1, o0, o1), y0, y1, s, { reach, collide: false, occlude: false, bottom: s });
  }
  private slim(b: Builder, u0: number, u1: number, y0: number, y1: number, o0: number, o1: number, s: Surface, reach: Reach) {
    const q = (u: number, y: number, o: number) => this.p(u, y, o),
      [nx, nz] = this.n,
      [tx, tz] = this.t;
    b.face([q(u0, y0, o1), q(u1, y0, o1), q(u1, y1, o1), q(u0, y1, o1)], [nx, 0, nz], s, reach);
    b.face([q(u0, y0, o0), q(u0, y0, o1), q(u0, y1, o1), q(u0, y1, o0)], [-tx, 0, -tz], s, reach);
    b.face([q(u1, y0, o0), q(u1, y0, o1), q(u1, y1, o1), q(u1, y1, o0)], [tx, 0, tz], s, reach);
    b.face([q(u0, y1, o0), q(u1, y1, o0), q(u1, y1, o1), q(u0, y1, o1)], [0, 1, 0], s, reach);
    b.face([q(u0, y0, o0), q(u1, y0, o0), q(u1, y0, o1), q(u0, y0, o1)], [0, -1, 0], s, reach);
  }
  /** A flat panel on the wall. */
  panel(b: Builder, u0: number, u1: number, y0: number, y1: number, o: number, s: Surface, reach: Reach = 'mid') {
    b.face([this.p(u0, y0, o), this.p(u1, y0, o), this.p(u1, y1, o), this.p(u0, y1, o)], [this.n[0], 0, this.n[1]], s, reach);
  }
  disc(b: Builder, u: number, y: number, r: number, o: number, s: Surface, reach: Reach = 'mid') {
    const k = 14,
      q = (i: number) => {
        const a = (i / k) * 2 * Math.PI;
        return this.p(u + Math.cos(a) * r, y + Math.sin(a) * r, o);
      };
    for (let i = 0; i < k; i++) b.face([this.p(u, y, o), q(i), q(i + 1)], [this.n[0], 0, this.n[1]], s, reach);
  }
  text(
    b: Builder,
    str: string,
    left: number,
    y: number,
    height: number,
    s: Surface = C.sign,
    o: { out?: number; font?: string; spacing?: number; reach?: Reach; depth?: number } = {},
  ) {
    b.text(str, {
      at: this.p(this.len - left, y, o.out ?? 0.06),
      along: [-this.t[0], -this.t[1]],
      height,
      surface: s,
      font: o.font ?? 'helvetiker_bold',
      spacing: o.spacing,
      depth: o.depth ?? 0.08,
      reach: o.reach ?? 'mid',
    });
  }
  is(f: Face) {
    return dist2(this.a, f.a) < 0.05 && dist2(this.b, f.b) < 0.05;
  }
  sub(u0: number, u1: number, o = 0): Face {
    return new Face(this.at(u0, o), this.at(u1, o));
  }
}
export const faces = (ring: Ring): Face[] => ring.map((a, i) => new Face(a, ring[(i + 1) % ring.length]));
/** Is the outward side of this face within ~45 degrees of a compass bearing? */
export const facing = (n: P2, bearing: number, tol = 46) => {
  const r = (bearing * Math.PI) / 180;
  return n[0] * Math.sin(r) - n[1] * Math.cos(r) > Math.cos((tol * Math.PI) / 180);
};

export function range(site: Site, ring: Ring) {
  let min = Infinity,
    max = -Infinity;
  for (const f of faces(ring))
    for (let k = 0; k < 6; k++) {
      const p = f.at((f.len * k) / 6),
        y = site.ground(p[0], p[1]);
      min = Math.min(min, y);
      max = Math.max(max, y);
    }
  return { min, max };
}

/** Move each edge inwards by its own distance. */
export function inset(ring: Ring, d: (f: Face) => number): P2[] {
  const L = faces(ring).map((f) => {
      const k = d(f);
      return { p: f.at(0, -k), t: f.t, end: f.at(f.len, -k) };
    }),
    n = L.length;
  return clean(
    L.flatMap((e, i) => {
      const q = L[(i + n - 1) % n],
        det = q.t[0] * e.t[1] - q.t[1] * e.t[0];
      if (Math.abs(det) < 0.05) return [q.end, e.p];
      const k = ((e.p[0] - q.p[0]) * e.t[1] - (e.p[1] - q.p[1]) * e.t[0]) / det;
      return [[q.p[0] + q.t[0] * k, q.p[1] + q.t[1] * k] as P2];
    }),
    0.05,
  );
}

/** Rectangle in a local frame: u along `t` (unit), v to the left of it seen from above with z down. */
export class Frame {
  readonly o: P2;
  readonly t: P2;
  constructor(o: P2, towards: P2) {
    const l = dist2(o, towards);
    this.o = o;
    this.t = [(towards[0] - o[0]) / l, (towards[1] - o[1]) / l];
  }
  at(u: number, v: number): P2 {
    return [this.o[0] + this.t[0] * u + this.t[1] * v, this.o[1] + this.t[1] * u - this.t[0] * v];
  }
  rect(u0: number, u1: number, v0: number, v1: number): P2[] {
    return clean([this.at(u0, v0), this.at(u1, v0), this.at(u1, v1), this.at(u0, v1)], 1e-3);
  }
  get yaw() {
    return Math.atan2(this.t[1], this.t[0]);
  }
}

export interface GalleryOpts {
  y0: number;
  floors: number;
  floorH: number;
  /** How far the glazed wall sits behind the slab edge on each face. */
  depth: (f: Face) => number;
  band: Surface;
  /** Height of the white slab edge, mostly below floor level. */
  bandH?: number;
  /** Railing kind on faces deeper than 0.7 m. */
  rail?: 'bars' | 'rails' | false;
  /** First floor with a rail; 0 where people could fall off the lowest slab. */
  railFrom?: number;
  railSurface?: Surface;
  recipe: FacadeRecipe | ((a: P2, b: P2, len: number) => FacadeRecipe);
  base: number;
  parapet?: number;
  deck?: Surface;
  soffit?: Surface;
  columns?: { every: number; size: number; surface: Surface };
}
/** The common Engineering block of the 1970s: white slab edges running past recessed ribbon windows, with railed galleries. */
export function galleryBlock(b: Builder, ring: Ring, o: GalleryOpts): number {
  const inner = inset(ring, o.depth),
    bh = o.bandH ?? 0.8,
    top = o.y0 + o.floors * o.floorH,
    soffit = o.soffit ?? surf('render', '#c2c2bd');
  b.storeys(inner, { y0: o.y0, floors: o.floors, floorH: o.floorH, parapet: 0, base: o.base }, o.recipe);
  for (let k = 0; k <= o.floors; k++) {
    const y = o.y0 + k * o.floorH;
    b.prism(ring, y - bh + 0.1, y + 0.1, o.band, { bottom: soffit, top: k === o.floors ? (o.deck ?? C.deck) : C.concrete });
  }
  if (o.parapet) b.roof(ring, top + 0.1, o.parapet, o.deck ?? C.deck, o.band);
  if (o.parapet) for (const f of faces(ring)) f.panel(b, 0, f.len, top + 0.05, top + 0.1 + o.parapet, 0, o.band, 'always');
  for (const f of faces(ring)) {
    if (o.depth(f) < 0.7 || f.len < 2) continue;
    for (let k = 0; k < o.floors; k++) {
      const y = o.y0 + k * o.floorH + 0.1;
      if (o.rail && k >= (o.railFrom ?? 0)) railing(b, f, 0.1, f.len - 0.1, y, o.rail, o.railSurface ?? C.rail);
    }
    if (o.columns) {
      const n = Math.max(1, Math.round(f.len / o.columns.every)),
        s = o.columns.size;
      for (let i = 0; i <= n; i++) {
        const u = Math.min(f.len - s / 2 - 0.1, Math.max(s / 2 + 0.1, (f.len * i) / n));
        f.bar(b, u - s / 2, u + s / 2, o.y0, top - 0.5, -s - 0.15, -0.15, o.columns.surface, 'mid');
      }
    }
  }
  return top;
}

/** Vertical-bar rail (Engineering galleries) or three-rail steel (SDE2). Collides. */
export function railing(b: Builder, f: Face, u0: number, u1: number, y: number, kind: 'bars' | 'rails', s: Surface, o = -0.08) {
  const g = f.sub(u0, u1, o);
  if (kind === 'rails') return b.railing([g.a, g.b], y, 1.05, s);
  const m = b.lods[0],
    c = packSurface(s),
    n: P3 = [g.n[0], 0, g.n[1]];
  g.bar(b, 0, g.len, y + 1, y + 1.06, -0.03, 0.03, s, 'near');
  g.bar(b, 0, g.len, y + 0.08, y + 0.12, -0.02, 0.02, s, 'near');
  const k = Math.max(1, Math.round(g.len / 0.3));
  for (let i = 0; i <= k; i++) {
    const u = (g.len * i) / k;
    m.quad(g.p(u - 0.02, y + 0.1), g.p(u + 0.02, y + 0.1), g.p(u + 0.02, y + 1), g.p(u - 0.02, y + 1), [n, n, n, n], c);
  }
  b.barrier([g.a, g.b], y, y + 1.05);
}

/** Horizontal blades with daylight between them up close, one louvred panel from further off. */
export function blades(
  b: Builder,
  p0: P2,
  p1: P2,
  y0: number,
  y1: number,
  o: { step: number; depth: number; surface: Surface; far?: Surface; tilt?: number },
) {
  const f = new Face(p0, p1),
    c = packSurface(o.surface),
    tilt = o.tilt ?? 0.55,
    n = Math.max(1, Math.round((y1 - y0) / o.step)),
    s = (y1 - y0) / n,
    nn: P3 = [f.n[0] * tilt, 0.5, f.n[1] * tilt];
  for (let i = 0; i < n; i++) {
    const y = y0 + (i + 0.3) * s;
    b.lods[0].quad(f.p(0, y, o.depth), f.p(f.len, y, o.depth), f.p(f.len, y + s * tilt, 0), f.p(0, y + s * tilt, 0), nn, c);
  }
  const far = packSurface(o.far ?? surf('louvre', o.surface.hex));
  for (const l of [1, 2])
    b.lods[l].quad(f.p(0, y0), f.p(f.len, y0), f.p(f.len, y1), f.p(0, y1), [f.n[0], 0, f.n[1]], far);
}

/** Evenly spaced vertical fins; from far away, one ribbed panel would hide the wall, so they simply stop. */
export function fins(b: Builder, f: Face, u0: number, u1: number, y0: number, y1: number, every: number, w: number, o0: number, o1: number, s: Surface, far: Surface) {
  const n = Math.max(1, Math.round((u1 - u0) / every)),
    c = packSurface(s),
    fn: P3 = [f.n[0], 0, f.n[1]],
    l: P3 = [-f.t[0], 0, -f.t[1]],
    r: P3 = [f.t[0], 0, f.t[1]];
  for (let i = 0; i <= n; i++) {
    const u = u0 + ((u1 - u0) * i) / n;
    b.lods[0].quad(f.p(u - w / 2, y0, o1), f.p(u + w / 2, y0, o1), f.p(u + w / 2, y1, o1), f.p(u - w / 2, y1, o1), fn, c);
    b.lods[0].quad(f.p(u - w / 2, y0, o0), f.p(u - w / 2, y0, o1), f.p(u - w / 2, y1, o1), f.p(u - w / 2, y1, o0), l, c);
    b.lods[0].quad(f.p(u + w / 2, y0, o0), f.p(u + w / 2, y0, o1), f.p(u + w / 2, y1, o1), f.p(u + w / 2, y1, o0), r, c);
  }
  for (const k of [1, 2]) b.lods[k].quad(f.p(u0, y0, o0), f.p(u1, y0, o0), f.p(u1, y1, o0), f.p(u0, y1, o0), fn, packSurface(far));
}

/** Round bar between two points in space, `sides` faces. */
export function tube(b: Builder, p0: P3, p1: P3, r: number, s: Surface, reach: Reach = 'mid', sides = 4) {
  const d: P3 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]],
    L = Math.hypot(...d);
  if (L < 1e-3) return;
  const k: P3 = [d[0] / L, d[1] / L, d[2] / L],
    ref: P3 = Math.abs(k[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0],
    x0: P3 = [k[1] * ref[2] - k[2] * ref[1], k[2] * ref[0] - k[0] * ref[2], k[0] * ref[1] - k[1] * ref[0]],
    xl = Math.hypot(...x0),
    x: P3 = [x0[0] / xl, x0[1] / xl, x0[2] / xl],
    y: P3 = [k[1] * x[2] - k[2] * x[1], k[2] * x[0] - k[0] * x[2], k[0] * x[1] - k[1] * x[0]],
    dir = (i: number): P3 => {
      const a = (i / sides) * 2 * Math.PI + Math.PI / sides,
        c = Math.cos(a),
        q = Math.sin(a);
      return [x[0] * c + y[0] * q, x[1] * c + y[1] * q, x[2] * c + y[2] * q];
    },
    at = (p: P3, n: P3): P3 => [p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r];
  for (let i = 0; i < sides; i++) {
    const n0 = dir(i),
      n1 = dir(i + 1),
      m: P3 = [(n0[0] + n1[0]) / 1.42, (n0[1] + n1[1]) / 1.42, (n0[2] + n1[2]) / 1.42];
    b.face([at(p0, n0), at(p0, n1), at(p1, n1), at(p1, n0)], m, s, reach);
  }
}

/** The orange-topped block name signs of the current NUS set (e7-01, e1a-02). */
export function bladeSign(b: Builder, site: Site, p: P2, towards: P2, name: string, sub?: string) {
  const y = site.ground(p[0], p[1]) - 0.1,
    d = dist2(p, towards),
    n: P2 = [(towards[0] - p[0]) / d, (towards[1] - p[1]) / d],
    t: P2 = [n[1], -n[0]],
    q = (u: number, o: number): P2 => [p[0] + t[0] * u + n[0] * o, p[1] + t[1] * u + n[1] * o],
    slab = (y0: number, y1: number, s: Surface) =>
      b.prism([q(-0.6, -0.12), q(0.6, -0.12), q(0.6, 0.12), q(-0.6, 0.12)], y0, y1, s, { reach: 'mid', occlude: false });
  slab(y, y + 0.7, C.concrete);
  slab(y + 0.7, y + 1.6, surf('sign', '#d9d3bd'));
  slab(y + 1.6, y + 1.85, surf('sign', '#d9742a'));
  const put = (str: string, h: number, up: number, w: number) => {
    const a = q(-w / 2, 0.13);
    b.text(str, { at: [a[0], y + up, a[1]], along: t, height: h * 1.4, surface: C.sign, font: 'helvetiker_bold', depth: 0.02, reach: 'near' });
  };
  put(name, 0.26, 1.15, 0.26 * 0.72 * name.length);
  if (sub) put(sub, 0.048, 0.95, 0.048 * 0.72 * sub.length);
}

/** Globe lamp on a post (e2-01, e2-02). */
export function globeLamp(b: Builder, site: Site, x: number, z: number) {
  const y = site.ground(x, z),
    r = 0.24,
    globe = surf('sign', '#ecebe4'),
    ring = (k: number) =>
      Array.from({ length: 10 }, (_, i): P2 => [x + Math.cos((i / 10) * 2 * Math.PI) * k, z + Math.sin((i / 10) * 2 * Math.PI) * k]);
  b.column(x, z, 0.05, y - 0.2, y + 3, C.dark);
  b.sweep(
    ring(0.12),
    [0, 1, 2, 3, 4, 5].map((i): P2 => [Math.max(0.02, Math.sin((i / 5) * Math.PI) * r) - 0.12, y + 3.2 - Math.cos((i / 5) * Math.PI) * r]),
    globe,
    'near',
  );
}

/** Mansard-free gable over a rectangle: ridge along u of the frame. */
export function gable(
  b: Builder,
  f: Frame,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  y: number,
  rise: number,
  s: Surface,
  end: Surface | false,
) {
  const vm = (v0 + v1) / 2,
    P = (u: number, v: number, h: number): P3 => {
      const q = f.at(u, v);
      return [q[0], h, q[1]];
    },
    k = (v1 - v0) / 2,
    l = Math.hypot(k, rise),
    up = (sign: number): P3 => [(f.t[1] * sign * rise) / l, k / l, (-f.t[0] * sign * rise) / l];
  b.face([P(u0, v0, y), P(u1, v0, y), P(u1, vm, y + rise), P(u0, vm, y + rise)], up(-1), s);
  b.face([P(u0, v1, y), P(u1, v1, y), P(u1, vm, y + rise), P(u0, vm, y + rise)], up(1), s);
  if (end)
    for (const [u, k2] of [
      [u0, -1],
      [u1, 1],
    ])
      b.face([P(u, v0, y), P(u, v1, y), P(u, vm, y + rise)], [f.t[0] * k2, 0, f.t[1] * k2], end);
}

/** A deck between two buildings: floor slab, sides and roof, on columns where the ground is far below. */
export function linkBridge(
  b: Builder,
  site: Site,
  ring: Ring,
  levels: number[],
  o: { side: Surface; soffit?: Surface; sideH?: number; roof?: number; roofSurface?: Surface; ends: (f: Face) => boolean; columns?: boolean },
) {
  const fs = faces(ring).filter((f) => !o.ends(f) && f.len > 1),
    h = o.sideH ?? 1.1;
  for (const y of levels) {
    b.prism(ring, y - 0.45, y, o.side, { bottom: o.soffit ?? C.offWhite, top: C.concrete });
    for (const f of fs) {
      f.bar(b, 0, f.len, y - 0.45, y + h, -0.15, 0.02, o.side, 'always');
      b.barrier([f.at(0, -0.08), f.at(f.len, -0.08)], y, y + h);
    }
  }
  const top = o.roof ?? levels[levels.length - 1] + 3;
  if (o.roof) b.prism(offset(ring, 0.25), top, top + 0.3, o.roofSurface ?? o.side, { bottom: C.offWhite });
  for (const f of fs)
    for (const u of f.len > 10 ? [f.len * 0.08, f.len * 0.36, f.len * 0.64, f.len * 0.92] : [f.len * 0.15, f.len * 0.85]) {
      const p = f.at(u, -0.4),
        g = site.ground(p[0], p[1]);
      const y0 = o.columns === false ? levels[0] : g - 0.6;
      if (o.roof || o.columns !== false)
        f.bar(b, u - 0.2, u + 0.2, y0, o.roof ? top : levels[levels.length - 1], -0.5, -0.1, o.side, 'mid');
    }
}

/** Canteen table for four with fixed stools. */
export function table(b: Builder, p: P2, y: number, yaw: number, top: Surface, stool: Surface) {
  b.box([p[0], y + 0.7, p[1]], [1.5, 0.05, 0.75], top, { yaw, reach: 'near', collide: true });
  b.box([p[0], y, p[1]], [0.1, 0.7, 0.4], C.dark, { yaw, reach: 'near' });
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  for (const [u, v] of [
    [-0.42, -0.65],
    [0.42, -0.65],
    [-0.42, 0.65],
    [0.42, 0.65],
  ])
    b.box([p[0] + u * c - v * s, y, p[1] + u * s + v * c], [0.34, 0.45, 0.34], stool, { yaw, reach: 'near' });
}

/** Food stall against a wall: `f` runs along the counter front, the kitchen lies behind it. */
export function stall(b: Builder, f: Face, u0: number, u1: number, y: number, h: number, name: string, tint: string) {
  const w = u1 - u0;
  f.bar(b, u0, u0 + 0.12, y, y + h, -3, 0, C.offWhite, 'near');
  f.bar(b, u0 + 0.12, u1, y, y + 1, -0.75, -0.05, surf('metal', '#b8bcbd'), 'near');
  f.bar(b, u0 + 0.12, u1, y + 1, y + 1.05, -0.8, 0.12, surf('concrete', '#d8d6d0'), 'near');
  f.bar(b, u0 + 0.4, u1 - 0.9, y + 1.05, y + 1.5, -0.6, -0.2, surf('glass', '#a9c0c0'), 'near');
  f.bar(b, u0, u1, y + 2.35, y + 3, -0.25, 0.05, surf('sign', tint), 'mid');
  f.bar(b, u0 + 0.4, u1 - 0.4, y, y + 1.6, -2.9, -2.4, surf('metal', '#9da2a4'), 'near');
  f.panel(b, u0, u1, y, y + h, -2.95, surf('render', '#d9d7d0'), 'near');
  const size = Math.min(0.3, (w * 0.8) / (name.length * 0.24));
  new Face(f.at(u0), f.at(u1)).text(b, name, Math.max(0.15, (w - name.length * size * 0.8) / 2), y + 2.55, size * 1.4, surf('sign', '#f4f1ea'), {
    out: 0.07,
    depth: 0.02,
    reach: 'near',
  });
  b.barrier([f.at(u0), f.at(u1)], y, y + 1.1);
}

/** Round chosen corners: radii are given in the order of the points, whichever way round the ring ends up. */
export function rounded(pts: Ring, radii: number[]): P2[] {
  const ring = clean(pts);
  return fillet(
    ring,
    ring.map((p) => radii[pts.findIndex((q) => dist2(p, q) < 0.05)] ?? 0),
    15, // finer steps on small radii fall under clean()'s 2 cm collinear limit and lose the corner
  );
}

/** Dark louvred sunshade band hung in front of each storey on thin posts (e2-01, e5-03). */
export function sunscreen(b: Builder, f: Face, u0: number, u1: number, y0: number, floors: number, floorH: number, o: { at: number; h: number; out: number; every?: number }) {
  for (let k = 0; k < floors; k++) {
    const y = y0 + k * floorH + o.at;
    blades(b, f.at(u0, o.out), f.at(u1, o.out), y, y + o.h, { step: 0.2, depth: 0.08, surface: surf('metal', '#6e6a61'), far: C.darkLouvre, tilt: 0.7 });
  }
  const n = Math.max(1, Math.round((u1 - u0) / (o.every ?? 3.6)));
  for (let i = 0; i <= n; i++) {
    const u = u0 + ((u1 - u0) * i) / n;
    f.bar(b, u - 0.05, u + 0.05, y0, y0 + floors * floorH, o.out - 0.12, o.out - 0.02, C.dark, 'near');
    for (let k = 1; k <= floors; k++) f.bar(b, u - 0.04, u + 0.04, y0 + k * floorH - 0.25, y0 + k * floorH - 0.15, 0, o.out, C.dark, 'near');
  }
}

/** White downpipes on a face. */
export function pipes(b: Builder, f: Face, us: number[], y0: number, y1: number, out = 0.02, r = 0.11, s: Surface = C.white) {
  for (const u of us) f.bar(b, u - r, u + r, y0, y1, out, out + 2 * r, s, 'near');
}

/** Blank stair tower with a column of openings on its widest outward side. */
export function stairTower(b: Builder, ring0: Ring, y0: number, y1: number, s: Surface, o: { on?: (f: Face) => boolean; round?: boolean; from?: number; step?: number; glass?: Surface } = {}) {
  const ring = clean(ring0);
  b.prism(ring, y0, y1, s, { top: C.deck });
  for (const f of faces(ring).filter((q) => o.on?.(q)))
    for (let y = o.from ?? y0 + 3; y < y1 - 1.6; y += o.step ?? 3.9) {
      if (o.round) {
        f.disc(b, f.len / 2, y, 0.5, 0.02, surf('render', '#c4c7c8'));
        f.disc(b, f.len / 2, y, 0.4, 0.04, o.glass ?? C.teal);
      } else f.panel(b, f.len / 2 - 0.5, f.len / 2 + 0.5, y - 0.6, y + 0.6, 0.03, o.glass ?? C.darkGlass);
    }
}

/** Ribbon windows between a coloured sill panel and a white slab edge, the rule on most Engineering galleries. */
export const infill = (panel: Surface, glass: Surface = C.teal, over: Partial<FacadeRecipe> = {}): FacadeRecipe => ({
  kind: 'ribbon',
  wall: panel,
  glass,
  bay: 1.4,
  sill: 1.05,
  head: 2.75,
  reveal: 0.12,
  mullion: { width: 0.07, depth: 0.08, surface: C.dark },
  endPier: 0.4,
  ...over,
});

/** Covered way that follows the ground: thin roof on slim posts, open at the sides. */
export function coveredWay(b: Builder, site: Site, ring: Ring, o: { roof: Surface; post: Surface; h?: number; every?: number } = { roof: C.offWhite, post: C.rail }) {
  const y = range(site, ring).max + (o.h ?? 2.8);
  b.prism(offset(ring, 0.3), y, y + 0.28, o.roof, { bottom: C.offWhite, collide: false });
  for (const f of faces(ring)) {
    if (f.len < 6.5) continue;
    const n = Math.max(1, Math.round(f.len / (o.every ?? 6)));
    for (let i = 0; i <= n; i++) {
      const p = f.at(0.5 + ((f.len - 1) * i) / n, -0.35);
      b.column(p[0], p[1], 0.1, site.ground(p[0], p[1]) - 0.3, y, o.post);
    }
  }
}
