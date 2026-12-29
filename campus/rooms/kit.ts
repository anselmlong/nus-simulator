import { area, edgeNormal, hash, surf, triangulate, type Builder, type P2, type P3, type Reach, type Ring, type Surface } from '../../bake/builder.ts';

/** A stretch of an edge, in metres from its first corner, left open up to `head` metres above the floor. */
export interface Gap {
  from: number;
  to: number;
  /** Open to the ceiling when left out. */
  head?: number;
}
export interface RoomOpts {
  y0: number;
  /** Underside of the ceiling. */
  y1: number;
  floor: Surface;
  wall: Surface;
  ceiling: Surface;
  /** Openings by edge number: edge i runs from corner i to corner i + 1. `open` leaves the whole edge out. */
  gaps?: Record<number, Gap[] | 'open'>;
  thick?: number;
  /** Shafts and air wells: no ceiling there. */
  holes?: Ring[];
}

const LAMP = surf('sign', '#ffffff');
/** Solids have no lamps, so a ceiling's normal is turned to the horizon light to keep rooms from going black. */
const LIT: P3 = [0.97, -0.24, 0];

/**
 * A room that can be walked into. `ring` is its inside faces; walls stand outside it. The ceiling is also a floor for
 * collision, which keeps the third-person camera under it.
 */
export function room(b: Builder, ring: Ring, o: RoomOpts) {
  const outward = area(ring) > 0 ? 1 : -1;
  b.prism(ring, o.y0 - 0.12, o.y0, o.floor, { reach: 'mid', collide: false, occlude: false, sides: false, bottom: false });
  b.floor(ring, o.y0);
  ceiling(b, ring, o.y1, o.ceiling, o.holes);
  ring.forEach((p, i) => {
    const g = o.gaps?.[i];
    if (g === 'open') return;
    partition(b, p, ring[(i + 1) % ring.length]!, o.y0, o.y1, o.wall, { gaps: g, thick: o.thick, shift: outward });
  });
}
export function ceiling(b: Builder, ring: Ring, y: number, s: Surface, holes: Ring[] = [], reach: Reach = 'mid') {
  const { pts, tris } = triangulate(ring, holes);
  for (const t of tris) b.face(t.map((i): P3 => [pts[i]![0], y, pts[i]![1]]), LIT, s, reach);
  b.floor(ring, y + 0.02, holes);
}

/**
 * A straight wall with openings. `shift` 0 centres it on the line, 1 puts it on the side the edge normal points to and
 * -1 on the other.
 */
export function partition(
  b: Builder,
  a: P2,
  c: P2,
  y0: number,
  y1: number,
  s: Surface,
  o: { gaps?: Gap[]; thick?: number; shift?: number; reach?: Reach; occlude?: boolean } = {},
) {
  const L = Math.hypot(c[0] - a[0], c[1] - a[1]),
    t: P2 = [(c[0] - a[0]) / L, (c[1] - a[1]) / L],
    n = edgeNormal(a, c),
    w = o.thick ?? 0.2,
    k = ((o.shift ?? 0) * w) / 2,
    yaw = Math.atan2(t[1], t[0]);
  const slab = (s0: number, s1: number, lo: number, hi: number) => {
    if (s1 - s0 < 0.06 || hi - lo < 0.06) return;
    const m = (s0 + s1) / 2;
    b.box([a[0] + t[0] * m + n[0] * k, lo, a[1] + t[1] * m + n[1] * k], [s1 - s0, hi - lo, w], s, { yaw, reach: o.reach ?? 'mid', collide: true, occlude: o.occlude ?? true });
  };
  let at = 0;
  for (const g of [...(o.gaps ?? [])].sort((p, q) => p.from - q.from)) {
    slab(at, g.from, y0, y1);
    if (g.head) slab(g.from, g.to, y0 + g.head, y1);
    at = g.to;
  }
  slab(at, L, y0, y1);
}

/** Things fixed to one wall: s metres along a to c, on the side the edge normal points to. */
export class Face {
  readonly b: Builder;
  readonly a: P2;
  readonly t: P2;
  readonly n: P2;
  readonly L: number;
  constructor(b: Builder, a: P2, c: P2) {
    this.b = b;
    this.a = a;
    this.L = Math.hypot(c[0] - a[0], c[1] - a[1]);
    this.t = [(c[0] - a[0]) / this.L, (c[1] - a[1]) / this.L];
    this.n = edgeNormal(a, c);
  }
  at(s: number, out = 0): P2 {
    return [this.a[0] + this.t[0] * s + this.n[0] * out, this.a[1] + this.t[1] * s + this.n[1] * out];
  }
  /** One flat panel, two triangles. */
  panel(s0: number, s1: number, y0: number, y1: number, s: Surface, out = 0.02, reach: Reach = 'near') {
    const [p, q] = [this.at(s0, out), this.at(s1, out)];
    this.b.face([[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]], [this.n[0], 0, this.n[1]], s, reach);
  }
  box(s0: number, s1: number, y0: number, y1: number, out0: number, out1: number, s: Surface, collide = false, reach: Reach = 'near') {
    const [x, z] = this.at((s0 + s1) / 2, (out0 + out1) / 2);
    this.b.box([x, y0, z], [s1 - s0, y1 - y0, out1 - out0], s, { yaw: Math.atan2(this.t[1], this.t[0]), collide, reach });
  }
  /** Text read by someone facing the wall, starting `s` metres from the end on their left. */
  text(str: string, s: number, y: number, height: number, surface: Surface, out = 0.03, reach: Reach = 'near') {
    // Facing against the normal, left to right runs along the edge or against it.
    const right: P2 = [this.n[1], -this.n[0]],
      same = right[0] * this.t[0] + right[1] * this.t[1] > 0,
      [x, z] = this.at(same ? s : this.L - s, out);
    this.b.text(str, { at: [x, y, z], along: right, height, surface, font: 'helvetiker_bold', depth: 0.02, reach });
  }
  /** Shut double or single doors with a frame. */
  doors(s0: number, s1: number, y0: number, leaf: Surface, frame: Surface, h = 2.1, leaves = 2) {
    this.panel(s0 - 0.08, s1 + 0.08, y0, y0 + h + 0.08, frame, 0.015);
    const w = (s1 - s0) / leaves;
    for (let i = 0; i < leaves; i++) this.box(s0 + i * w + 0.02, s0 + (i + 1) * w - 0.02, y0 + 0.01, y0 + h, 0.02, 0.05, leaf);
  }
}

/** Square light panels set in a ceiling, as [x, z] centres. */
export function lamps(b: Builder, at: Ring, y: number, w: number, d: number, yaw = 0) {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  for (const [x, z] of at) {
    const p = ([u, v]: P2): P3 => [x + u * c - v * s, y - 0.02, z + u * s + v * c];
    b.face([p([-w / 2, -d / 2]), p([w / 2, -d / 2]), p([w / 2, d / 2]), p([-w / 2, d / 2])], [0, -1, 0], LAMP, 'near');
  }
}

/** Packets, bottles and boxes on a shelf front: flat quads in runs of colour. */
export function goods(b: Builder, a: P2, c: P2, y: number, h: number, colours: Surface[], pitch = 0.16) {
  const L = Math.hypot(c[0] - a[0], c[1] - a[1]),
    k = Math.max(1, Math.round(L / pitch)),
    n = edgeNormal(a, c);
  for (let i = 0; i < k; i++) {
    const p = (q: number): P2 => [a[0] + ((c[0] - a[0]) * q) / k, a[1] + ((c[1] - a[1]) * q) / k],
      [u, v] = [p(i + 0.05), p(i + 0.95)],
      g = hash(a[0] + i, y, a[1]),
      top = y + h * (0.75 + 0.25 * hash(i, y, c[0]));
    b.face([[u[0], y, u[1]], [v[0], y, v[1]], [v[0], top, v[1]], [u[0], top, u[1]]], [n[0], 0, n[1]], colours[Math.floor(g * 0.999 * colours.length)]!, 'near');
  }
}
