import {
  dist2,
  edgeNormal,
  hash,
  surf,
  type Builder,
  type FacadeRecipe,
  type GlazingOpts,
  type P2,
  type P3,
  type PrismOpts,
  type Reach,
  type Ring,
  type Surface,
} from '../../bake/builder.ts';
import { wallFacade } from '../../bake/facade.ts';

/** A plan frame turned `deg` clockwise from east. u runs along it, v is u turned a further quarter. */
export class Frame {
  readonly u: P2;
  readonly v: P2;
  readonly yaw: number;
  readonly o: P2;
  constructor(deg: number, origin: P2 = [0, 0]) {
    this.yaw = (deg * Math.PI) / 180;
    this.u = [Math.cos(this.yaw), Math.sin(this.yaw)];
    this.v = [-this.u[1], this.u[0]];
    this.o = origin;
  }
  at(u: number, v: number): P2 {
    return [this.o[0] + this.u[0] * u + this.v[0] * v, this.o[1] + this.u[1] * u + this.v[1] * v];
  }
  inv([x, z]: P2): P2 {
    const dx = x - this.o[0],
      dz = z - this.o[1];
    return [dx * this.u[0] + dz * this.u[1], dx * this.v[0] + dz * this.v[1]];
  }
  p3(u: number, v: number, y: number): P3 {
    const p = this.at(u, v);
    return [p[0], y, p[1]];
  }
  rect(u0: number, v0: number, u1: number, v1: number): P2[] {
    return this.ring([
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
    ]);
  }
  ring(r: Ring): P2[] {
    return r.map(([u, v]) => this.at(u, v));
  }
}

function thicken(a: number, c: number): P2 {
  const lo = Math.min(a, c),
    hi = Math.max(a, c),
    pad = Math.max(0, 0.06 - (hi - lo)) / 2;
  return [lo - pad, hi + pad];
}

/** A Builder that speaks plan coordinates of one frame. */
export class Draft {
  readonly b: Builder;
  readonly f: Frame;
  constructor(b: Builder, f: Frame) {
    this.b = b;
    this.f = f;
  }
  box(u0: number, v0: number, u1: number, v1: number, y0: number, y1: number, s: Surface, o: PrismOpts = {}) {
    // The builder drops edges under 5 cm, so thin panels are drawn at 6.
    const [a, c] = thicken(u0, u1),
      [e, g] = thicken(v0, v1);
    this.b.prism(this.f.rect(a, e, c, g), y0, y1, s, { bottom: s, reach: 'near', occlude: false, ...o });
  }
  /** Furniture and trim: drawn close up, never in the way. */
  bit(u0: number, v0: number, u1: number, v1: number, y0: number, y1: number, s: Surface, reach: Reach = 'near') {
    this.box(u0, v0, u1, v1, y0, y1, s, { reach, collide: false });
  }
  text(str: string, u: number, v: number, y: number, along: P2, height: number, surface: Surface, o: TextOpts = {}) {
    const f = this.f;
    this.b.text(str, {
      at: f.p3(u, v, y),
      along: [f.u[0] * along[0] + f.v[0] * along[1], f.u[1] * along[0] + f.v[1] * along[1]],
      height,
      surface,
      font: 'helvetiker_bold',
      ...o,
    });
  }
  rail(path: Ring, y: number, h: number, s: Surface, infill: Surface | null = null, closed = false) {
    this.b.railing(this.f.ring(path), y, h, s, infill, closed);
  }
}
interface TextOpts {
  font?: string;
  spacing?: number;
  depth?: number;
  reach?: Reach;
}

/** Square bar between two points in space: struts, raking pipes, handrails. */
export function strut(b: Builder, a: P3, c: P3, w: number, h: number, s: Surface, reach: Reach = 'mid') {
  const d: P3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
    L = Math.hypot(...d),
    flat = Math.hypot(d[0], d[2]);
  const side: P3 = flat > 1e-3 ? [-d[2] / flat, 0, d[0] / flat] : [1, 0, 0];
  const t: P3 = [d[0] / L, d[1] / L, d[2] / L],
    up: P3 = [side[1] * t[2] - side[2] * t[1], side[2] * t[0] - side[0] * t[2], side[0] * t[1] - side[1] * t[0]];
  const q = (p: P3, i: number, j: number): P3 => [
    p[0] + side[0] * i * w * 0.5 + up[0] * j * h * 0.5,
    p[1] + side[1] * i * w * 0.5 + up[1] * j * h * 0.5,
    p[2] + side[2] * i * w * 0.5 + up[2] * j * h * 0.5,
  ];
  for (const k of [-1, 1]) {
    b.face([q(a, k, -1), q(c, k, -1), q(c, k, 1), q(a, k, 1)], [side[0] * k, side[1] * k, side[2] * k], s, reach);
    b.face([q(a, -1, k), q(c, -1, k), q(c, 1, k), q(a, 1, k)], [up[0] * k, up[1] * k, up[2] * k], s, reach);
  }
}

/** A polygon at its own height per corner, drawn as a fan of quads: raked roofs, canopies, ramps. */
export function sheet(b: Builder, p: readonly P3[], s: Surface, reach: Reach = 'always') {
  const e = (i: number, j: number): P3 => [p[j][0] - p[i][0], p[j][1] - p[i][1], p[j][2] - p[i][2]],
    a = e(0, 1),
    c = e(0, p.length > 3 ? p.length - 1 : 2);
  let n: P3 = [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
  const L = Math.hypot(...n) * (n[1] < 0 ? -1 : 1);
  n = [n[0] / L, n[1] / L, n[2] / L];
  for (let i = 1; i < p.length - 1; i += 2)
    b.face(i + 2 < p.length ? [p[0], p[i], p[i + 1], p[i + 2]] : [p[0], p[i], p[i + 1]], n, s, reach);
}

/** Repeating bays on one wall without shading what is under it, which `storeys` would. */
export function wall(b: Builder, a: P2, c: P2, y0: number, floors: number, floorH: number, y1: number, r: FacadeRecipe) {
  wallFacade(b.lods, { a, b: c, y0, floors, floorH, y1 }, r);
  b.barrier([a, c], y0, y1);
}

/** Glazing on every side of a ring, one side at a time so that corners stay square, `out` metres proud of it. */
export function glaze(b: Builder, ring: readonly P2[], o: Omit<GlazingOpts, 'closed'>, out = 0) {
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]!,
      n = edgeNormal(p, q);
    b.glazing(
      [
        [p[0] + n[0] * out, p[1] + n[1] * out],
        [q[0] + n[0] * out, q[1] + n[1] * out],
      ],
      o,
    );
  });
}

/**
 * A clear shopfront. Solids have no transparency, so the panes are left out and only the frame is drawn; `gaps` are
 * door openings [from, to] in metres along the wall.
 */
export function clearFront(
  b: Builder,
  a: P2,
  c: P2,
  o: { y0: number; y1: number; bay: number; frame: Surface; size?: number; transoms?: number[]; gaps?: P2[]; head?: number },
) {
  const L = dist2(a, c),
    t: P2 = [(c[0] - a[0]) / L, (c[1] - a[1]) / L],
    n = edgeNormal(a, c),
    w = o.size ?? 0.1,
    at = (s: number): P2 => [a[0] + t[0] * s, a[1] + t[1] * s],
    yaw = Math.atan2(t[1], t[0]);
  const bar = (s0: number, s1: number, y0: number, y1: number) => {
    const m = at((s0 + s1) / 2);
    b.box([m[0], y0, m[1]], [s1 - s0, y1 - y0, w * 1.6], o.frame, { yaw, reach: 'mid' });
  };
  const gaps = o.gaps ?? [],
    head = o.head ?? 2.6,
    clear = (s: number) => !gaps.some(([p, q]) => s > p + 0.05 && s < q - 0.05);
  const k = Math.max(1, Math.round(L / o.bay)),
    posts = new Set<number>([...gaps.flat()]);
  for (let i = 0; i <= k; i++) posts.add((L * i) / k);
  for (const s of posts) bar(Math.max(0, s - w / 2), Math.min(L, s + w / 2), clear(s) ? o.y0 : o.y0 + head, o.y1);
  for (const y of [o.y1 - w, ...(o.transoms ?? [])]) bar(0, L, y, y + w);
  let s = 0;
  for (const [p, q] of [...gaps].sort((x, y) => x[0] - y[0]).concat([[L, L]])) {
    if (p - s > 0.05) {
      bar(s, p, o.y0, o.y0 + w);
      b.barrier([at(s), at(p)], o.y0, o.y1);
    }
    if (q > p) bar(p, q, o.y0 + head, o.y0 + head + w);
    s = q;
  }
  return n;
}

const BOOKS = ['#7c2f2b', '#27445f', '#c9b892', '#3c5a43', '#8c6a3f', '#2b2d33', '#b9b5a8', '#93512f', '#4d5f7a', '#d0a24a'];
/** One face of shelving: rows of book spines, coloured in runs. `s` runs from a to c, spines face the edge normal. */
export function books(b: Builder, a: P2, c: P2, y0: number, rows: number, pitch: number, run = 0.42) {
  const L = dist2(a, c),
    n = edgeNormal(a, c),
    k = Math.max(1, Math.round(L / run)),
    N: P3 = [n[0], 0, n[1]];
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < k; i++) {
      const p = (q: number): P2 => [a[0] + ((c[0] - a[0]) * q) / k, a[1] + ((c[1] - a[1]) * q) / k],
        g = hash(a[0] + i, a[1] + r, c[0]);
      if (g > 0.93) continue;
      const u = p(i + 0.03),
        v = p(i + 0.6 + 0.37 * hash(g, i)),
        y = y0 + r * pitch,
        h = pitch * (0.6 + 0.22 * hash(i, r, g));
      b.face(
        [
          [u[0], y, u[1]],
          [v[0], y, v[1]],
          [v[0], y + h, v[1]],
          [u[0], y + h, u[1]],
        ],
        N,
        surf('render', BOOKS[Math.floor(g * 100) % BOOKS.length]),
        'near',
      );
    }
}

/** Disc lying in a vertical wall: portholes and clocks. */
export function porthole(b: Builder, f: Frame, u: number, v: number, y: number, r: number, face: P2, s: Surface, reach: Reach = 'far') {
  const c = f.at(u, v),
    n: P3 = [f.u[0] * face[0] + f.v[0] * face[1], 0, f.u[1] * face[0] + f.v[1] * face[1]],
    t: P2 = [-n[2], n[0]],
    p = (i: number): P3 => {
      const a = (i / 16) * 2 * Math.PI;
      return [c[0] + t[0] * Math.cos(a) * r, y + Math.sin(a) * r, c[1] + t[1] * Math.cos(a) * r];
    };
  for (let i = 0; i < 16; i += 2) b.face([[c[0], y, c[1]], p(i), p(i + 1), p(i + 2)], n, s, reach);
}

/** Rounds the corners named by index into arcs of radius r. */
export function fillet(ring: readonly P2[], corners: readonly number[], r: number, steps = 5): P2[] {
  return ring.flatMap((p, i): P2[] => {
    if (!corners.includes(i)) return [p];
    const toward = (q: P2): P2 => {
        const L = dist2(p, q);
        return [p[0] + ((q[0] - p[0]) * r) / L, p[1] + ((q[1] - p[1]) * r) / L];
      },
      a = toward(ring[(i + ring.length - 1) % ring.length]!),
      c = toward(ring[(i + 1) % ring.length]!);
    return Array.from({ length: steps + 1 }, (_, k): P2 => {
      const t = k / steps,
        m = 1 - t;
      return [m * m * a[0] + 2 * m * t * p[0] + t * t * c[0], m * m * a[1] + 2 * m * t * p[1] + t * t * c[1]];
    });
  });
}

/** Points every `pitch` metres along an edge, ends left clear by half a pitch, with the edge normal. */
export function along(a: P2, c: P2, pitch: number): { p: P2; n: P2; t: P2 }[] {
  const L = dist2(a, c),
    k = Math.floor(L / pitch),
    n = edgeNormal(a, c),
    t: P2 = [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
  return Array.from({ length: k }, (_, i) => {
    const s = L / 2 + (i - (k - 1) / 2) * pitch;
    return { p: [a[0] + t[0] * s, a[1] + t[1] * s] as P2, n, t };
  });
}

/** Vertical fin whose head flares out to carry the slab above. */
export function flaredFin(b: Builder, at: { p: P2; n: P2; t: P2 }, y0: number, y1: number, depth: number, head: number, w: number, s: Surface) {
  const { p, n, t } = at,
    q = (o: number, y: number, k: number): P3 => [p[0] + n[0] * o + t[0] * k * w * 0.5, y, p[1] + n[1] * o + t[1] * k * w * 0.5],
    bend = y1 - 1.05,
    lip = y1 - 0.3;
  for (const k of [-1, 1]) {
    const N: P3 = [t[0] * k, 0, t[1] * k];
    b.face([q(0, y0, k), q(depth, y0, k), q(depth, bend, k), q(0, bend, k)], N, s, 'near');
    b.face([q(0, bend, k), q(depth, bend, k), q(head, lip, k), q(0, lip, k)], N, s, 'near');
    b.face([q(0, lip, k), q(head, lip, k), q(head, y1, k), q(0, y1, k)], N, s, 'near');
  }
  const F: P3 = [n[0], 0, n[1]];
  b.face([q(depth, y0, -1), q(depth, y0, 1), q(depth, bend, 1), q(depth, bend, -1)], F, s, 'mid');
  b.face([q(depth, bend, -1), q(depth, bend, 1), q(head, lip, 1), q(head, lip, -1)], [n[0] * 0.8, -0.6, n[1] * 0.8], s, 'near');
  b.face([q(head, lip, -1), q(head, lip, 1), q(head, y1, 1), q(head, y1, -1)], F, s, 'near');
}

/** Upright ribs on a slab edge, seen close up only. */
export function flutes(b: Builder, a: P2, c: P2, y0: number, y1: number, pitch: number, s: Surface) {
  for (const { p, n, t } of along(a, c, pitch)) {
    const h = pitch * 0.2,
      q = (k: number, o: number, y: number): P3 => [p[0] + t[0] * k * h + n[0] * o, y, p[1] + t[1] * k * h + n[1] * o];
    b.face([q(-1, 0, y0), q(1, 0.07, y0), q(1, 0.07, y1), q(-1, 0, y1)], [n[0] * 0.6 - t[0] * 0.8, 0, n[1] * 0.6 - t[1] * 0.8], s, 'near');
  }
}

/** Barrel vault along `axis`, open underneath: shell, soffit and the ring seen at its mouth. */
export function vault(b: Builder, mouth: P2, axis: P2, length: number, y: number, r: number, thick: number, s: Surface, soffit: Surface) {
  const side: P2 = [-axis[1], axis[0]],
    K = 12,
    q = (i: number, R: number, l: number): P3 => {
      const a = (Math.PI * i) / K;
      return [mouth[0] + side[0] * Math.cos(a) * R + axis[0] * l, y + Math.sin(a) * R, mouth[1] + side[1] * Math.cos(a) * R + axis[1] * l];
    },
    N = (i: number, k: number): P3 => {
      const a = (Math.PI * (i + 0.5)) / K;
      return [side[0] * Math.cos(a) * k, Math.sin(a) * k, side[1] * Math.cos(a) * k];
    };
  for (let i = 0; i < K; i++) {
    b.face([q(i, r, 0), q(i + 1, r, 0), q(i + 1, r, length), q(i, r, length)], N(i, 1), s, 'far');
    b.face([q(i, r - thick, 0), q(i + 1, r - thick, 0), q(i + 1, r - thick, length), q(i, r - thick, length)], N(i, -1), soffit, 'far');
    b.face([q(i, r - thick, 0), q(i, r, 0), q(i + 1, r, 0), q(i + 1, r - thick, 0)], [-axis[0], 0, -axis[1]], s, 'far');
  }
}
