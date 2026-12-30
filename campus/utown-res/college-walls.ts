import { clean, dist2, edgeNormal, surf, type Builder, type P2, type P3, type Reach, type Ring } from '../../bake/builder.ts';
import { Axes, quad3, Wall } from './kit.ts';

const TILT = (8.7 * Math.PI) / 180;
/** Axes of Cendana, Elm and the cores: u east, v north. Saga stands square to the map. */
export const NUSC = new Axes([-480, -1180], [-480 + Math.cos(TILT), -1180 + Math.sin(TILT)]);
export const SAGA = new Axes([-480, -1180], [-479, -1180]);

/** The parts every NUS College building shares, read off the 2023 road views of Cendana, Elm, Saga and the two cores. */
export const NC = {
  wall: surf('render', '#d4d1cc'),
  band: surf('render', '#efefee'),
  groove: surf('paint', '#aeaba5'),
  clap: surf('render', '#dfdbd0'),
  stone: surf('concrete', '#a4968a'),
  brown: surf('brick', '#76594c'),
  hood: surf('metal', '#767c7a'),
  frame: surf('paint', '#3d3732'),
  spandrel: surf('render', '#b7b8b6'),
  glass: surf('glass', '#43564f'),
  dark: surf('paint', '#33363a'),
  louvre: surf('louvre', '#70757a'),
  paleLouvre: surf('louvre', '#d3d0c7'),
  crown: surf('render', '#eceae5'),
  crownGap: surf('render', '#c9cac7'),
  mesh: surf('louvre', '#8d9294'),
  grid: surf('paint', '#8b9092'),
  railMesh: surf('metal', '#9da2a3'),
  rail: surf('metal', '#6a7072'),
  deck: surf('membrane', '#a5a59f'),
  lawn: surf('hedge', '#7b8f58'),
  plant: surf('hedge', '#55753c'),
  slate: surf('metal', '#52575c'),
  plum: surf('metal', '#5b555a'),
  soffit: surf('timber', '#c96a42'),
  terrace: surf('louvre', '#c4bba4'),
  soffitLine: surf('timber', '#8d4427'),
  steel: surf('metal', '#4d5457'),
  door: surf('paint', '#dedbd2'),
  cap: surf('metal', '#a4543a'),
  ink: surf('paint', '#3c3c3c'),
  red: surf('paint', '#b5352c'),
} as const;

/**
 * One bay of one storey. f four narrow hooded windows, l the same as louvres, p a hooded pair, s two single windows,
 * w one wide window, o white open slats over a terrace, d plant doors, r a service opening, g a loggia with a rail,
 * a an arcade hung with mesh, t two tall louvres, y one slit of louvres between ribbed panels, q ribbed pale louvre only, i a plant
 * door beside dry-riser inlets, b dark and pale louvres mixed, c clapboard only, v climbing plants on cables, - plain.
 */
export type Bay = 'f' | 'l' | 'p' | 's' | 'w' | 'o' | 'd' | 'r' | 'g' | 'a' | 't' | 'c' | 'v' | 'y' | 'q' | 'i' | 'b' | '-';

export function hooded(w: Wall, x0: number, x1: number, y0: number, y1: number, glass = NC.glass) {
  w.quad(x0, x1, y0, y1, 0.03, glass, 'far');
  w.quad(x0 - 0.05, x1 + 0.05, y0 - 0.1, y0, 0.05, NC.frame, 'near');
  if (x1 - x0 > 1) w.quad((x0 + x1) / 2 - 0.035, (x0 + x1) / 2 + 0.035, y0, y1, 0.05, NC.frame, 'near');
  w.quad(x0, x1, y0 + (y1 - y0) * 0.3, y0 + (y1 - y0) * 0.3 + 0.07, 0.05, NC.frame, 'near');
  w.shelf(x0 - 0.12, x1 + 0.12, y1 - 0.02, y1 + 0.07, 0.02, 0.6, NC.hood, 'mid');
}
/** Grooves half a metre apart, stopped short of the `openings` [left, right] they would run into. */
export function clap(w: Wall, x0: number, x1: number, y0: number, y1: number, openings: readonly (readonly [number, number])[] = []) {
  const n = Math.max(1, Math.round((y1 - y0) / 0.5)),
    ends = [x0, ...openings.flatMap(([a, z]) => [a - 0.08, z + 0.08]), x1];
  for (let i = 1; i < n; i++)
    for (let k = 0; k < ends.length; k += 2) {
      const y = y0 + ((y1 - y0) * i) / n;
      if (ends[k + 1] - ends[k] > 0.05) w.quad(ends[k], ends[k + 1], y - 0.04, y + 0.04, 0.02, NC.groove, 'near');
    }
}

/** Open square mesh in a frame, seen through between its bars. */
export function grid(w: Wall, x0: number, x1: number, y0: number, y1: number, out: number, pitch = 0.24, reach: Reach = 'mid') {
  const n = Math.max(1, Math.round((x1 - x0) / pitch)),
    m = Math.max(1, Math.round((y1 - y0) / pitch));
  for (let i = 1; i < n; i++) w.quad(x0 + ((x1 - x0) * i) / n - 0.02, x0 + ((x1 - x0) * i) / n + 0.02, y0, y1, out, NC.grid, reach);
  for (let j = 0; j <= m; j++) w.quad(x0, x1, y0 + ((y1 - y0) * j) / m - 0.025, y0 + ((y1 - y0) * j) / m + 0.025, out + 0.01, NC.grid, 'far');
}

function bay(b: Builder, w: Wall, kind: Bay, x0: number, x1: number, y0: number, y1: number) {
  const W = x1 - x0,
    H = y1 - y0,
    each = (n: number, width: number, draw: (a: number, z: number) => void) => {
      for (let i = 0; i < n; i++) {
        const c = x0 + (W * (i + 0.5)) / n;
        draw(c - width / 2, c + width / 2);
      }
    };
  switch (kind) {
    case 'f':
      clap(w, x0, x1, y0, y0 + H * 0.25);
      return each(4, Math.min(0.72, W * 0.15), (a, z) => hooded(w, a, z, y0 + H * 0.27, y0 + H * 0.8));
    case 'l':
      clap(w, x0, x1, y0, y0 + H * 0.25);
      return each(4, Math.min(0.72, W * 0.15), (a, z) => w.quad(a, z, y0 + H * 0.24, y0 + H * 0.82, 0.03, NC.louvre, 'far'));
    case 'p': {
      const wide = Math.min(1.25, W * 0.22),
        pair = [0.32, 0.68].map((t) => [x0 + W * t - wide / 2, x0 + W * t + wide / 2] as const);
      clap(w, x0, x1, y0, y1, pair);
      // A light above the hood and a grey panel below the sill.
      for (const [l, r] of pair) {
        w.quad(l, r, y0 + H * 0.02, y0 + H * 0.2, 0.03, NC.spandrel, 'mid');
        hooded(w, l, r, y0 + H * 0.22, y0 + H * 0.78);
        w.quad(l, r, y0 + H * 0.8, y0 + H * 0.96, 0.03, NC.glass, 'mid');
      }
      return;
    }
    case 's': {
      const wide = Math.min(1.35, W * 0.3),
        pair = [0.25, 0.75].map((t) => [x0 + W * t - wide / 2, x0 + W * t + wide / 2] as const);
      clap(w, x0, x1, y0, y1, pair);
      for (const [a, z] of pair) hooded(w, a, z, y0 + H * 0.27, y0 + H * 0.78);
      return;
    }
    case 'w':
      return each(1, W * 0.68, (a, z) => {
        hooded(w, a, z, y0 + H * 0.25, y0 + H * 0.8);
        for (const t of [0.25, 0.75]) w.quad(a + (z - a) * t - 0.03, a + (z - a) * t + 0.03, y0 + H * 0.25, y0 + H * 0.8, 0.05, NC.frame, 'near');
      });
    case 'o':
      w.quad(x0 + 0.1, x1 - 0.1, y0 + H * 0.3, y1 - 0.25, 0.03, NC.dark, 'far');
      for (let i = 0; i < 9; i++) w.box(x0 + 0.1, x1 - 0.1, y0 + H * 0.33 + i * H * 0.065, y0 + H * 0.33 + i * H * 0.065 + 0.11, 0.05, 0.12, NC.band, 'mid');
      return each(1, 0.14, (a, z) => w.box(a, z, y0 + H * 0.3, y1 - 0.25, 0.05, 0.18, NC.band, 'mid'));
    case 'd':
      return each(3, W * 0.25, (a, z) => {
        w.quad(a, z, y0, y0 + H * 0.62, 0.03, NC.door, 'mid');
        w.quad(a, z, y0 + H * 0.7, y0 + H * 0.92, 0.03, NC.paleLouvre, 'mid');
        w.quad(a + 0.12, z - 0.12, y0 + 0.2, y0 + H * 0.55, 0.05, NC.paleLouvre, 'near');
        w.quad(a - 0.03, a + 0.02, y0, y0 + H * 0.62, 0.04, NC.frame, 'near');
      });
    case 'r':
      w.quad(x0 + 0.1, x1 - 0.1, y0, y1 - 0.25, 0.03, NC.dark, 'far');
      return w.quad(x0 + W * 0.62, x1 - 0.1, y0, y1 - 0.25, 0.08, NC.louvre, 'far');
    case 'g':
      w.quad(x0 + 0.1, x1 - 0.1, y0 + 0.35, y1 - 0.25, 0.03, NC.dark, 'far');
      w.quad(x0 + 0.1, x1 - 0.1, y0 + 0.35, y0 + 1.35, 0.1, NC.railMesh, 'mid');
      w.box(x0 + 0.1, x1 - 0.1, y0 + 1.33, y0 + 1.42, 0.05, 0.16, NC.rail, 'mid');
      return w.box(x0 + W * 0.15, x0 + W * 0.55, y0 + 1.2, y0 + 1.75, 0.05, 0.2, NC.plant, 'near');
    case 'a':
      w.quad(x0, x1, y0, y1 - 0.2, 0.03, NC.dark, 'far');
      return each(1, W, (a, z) => grid(w, a, z, y1 - 1.75, y1 - 0.1, 0.1));
    case 't':
      clap(w, x0, x1, y0, y1, [0.25, 0.75].map((t) => [x0 + W * (t - 0.085) - 0.09, x0 + W * (t + 0.085) + 0.09] as const));
      return each(2, W * 0.17, (a, z) => {
        w.quad(a - 0.09, z + 0.09, y0 - 0.8, y1 - 0.2, 0.02, NC.band, 'near');
        w.quad(a, z, y0 - 0.7, y1 - 0.25, 0.08, NC.louvre, 'far');
      });
    case 'v':
      clap(w, x0, x1, y0, y1);
      // Two slim columns of leaves on wires, thin at the edges.
      return each(W > 7 ? 2 : 1, 1.8, (a, z) => {
        const c = (a + z) / 2;
        for (const x of [a, a + 0.6, z - 0.6, z]) w.quad(x - 0.015, x + 0.015, y0, y1 + 0.5, 0.4, NC.rail, 'near');
        w.box(c - 0.12, c + 0.12, y0, y1 + 0.5, 0.05, 0.2, NC.plant, 'mid');
        for (let y = y0, k = 0; y < y1 + 0.4; y += 0.45, k++)
          for (const s of [-0.5, 0.5]) {
            const p = w.at(c + s * (0.7 + 0.35 * Math.sin(k * 2.4 + s)), y, 0.25);
            b.shrubs.push(p[0], p[1], p[2], 0.75 + 0.2 * Math.cos(k * 1.7 + s));
          }
      });
    case 'y':
      w.quad(x0 + 0.1, x1 - 0.1, y0 + 0.1, y1 - 0.1, 0.02, NC.paleLouvre, 'mid');
      return each(1, Math.min(1, W * 0.34), (a, z) => {
        w.quad(a - 0.12, z + 0.12, y0 + 0.1, y1 - 0.1, 0.06, NC.band, 'mid');
        w.quad(a, z, y0 + 0.2, y1 - 0.2, 0.12, NC.louvre, 'far');
      });
    case 'q':
      return w.quad(x0 + 0.15, x1 - 0.15, y0 + 0.1, y1 - 0.15, 0.03, NC.paleLouvre, 'mid');
    case 'i':
      w.quad(x0 + W * 0.3, x0 + W * 0.45, y0, y0 + H * 0.62, 0.03, NC.paleLouvre, 'mid');
      for (let i = 0; i < 4; i++) w.box(x0 + W * 0.6 + i * 0.36, x0 + W * 0.6 + i * 0.36 + 0.22, y0 + 1.35, y0 + 1.57, 0, 0.16, NC.cap, 'near');
      return w.quad(x0 + W * 0.58, x0 + W * 0.58 + 1.5, y0 + 0.75, y0 + 1.2, 0.04, NC.hood, 'near');
    case 'b':
      return each(4, Math.min(0.8, W * 0.16), (a, z) => w.quad(a, z, y0 + H * 0.22, y0 + H * 0.84, 0.03, a < x0 + W * 0.25 || a > x0 + W * 0.7 ? NC.louvre : NC.paleLouvre, 'far'));
    case 'c':
      return clap(w, x0, x1, y0, y1);
  }
}

/** Storeys up a face from `y0`: broad raised piers between bays and a double white band at every floor. Rows run left to right. */
export function storeys(b: Builder, w: Wall, y0: number, fh: number, width: number, rows: readonly string[]) {
  if (w.L < 1) return;
  const n = Math.max(1, Math.round((w.L - 0.6) / width)),
    P = Math.min(0.7, w.L * 0.12),
    step = (w.L - P) / n,
    top = y0 + rows.length * fh,
    arcade = [...rows[0]].every((k) => k === 'a');
  for (let i = 0; i <= n; i++) {
    const x = i * step;
    if (arcade) {
      const c = w.at(x + P / 2, 0, 0.12);
      b.column(c[0], c[2], 0.34, y0 - 0.6, y0 + fh, NC.band, 'far');
    }
    w.box(x, x + P, arcade ? y0 + fh : y0 - 0.5, top, 0, 0.24, NC.band, 'far');
  }
  rows.forEach((row, k) => {
    const y = y0 + k * fh;
    if (k > 0) {
      w.shelf(0, w.L, y - 0.5, y - 0.12, 0, 0.18, NC.band, 'far');
      w.shelf(0, w.L, y - 0.08, y + 0.14, 0, 0.36, NC.band, 'far');
    }
    for (let i = 0; i < n && w.L > 2; i++) bay(b, w, row[i % row.length] as Bay, i * step + P, (i + 1) * step, y + (k ? 0.14 : 0), y + fh - 0.5);
  });
  w.box(0, w.L, top - 0.35, top + 0.1, 0, 0.34, NC.band, 'far');
}

export type Side = 'N' | 'S' | 'E' | 'W';
/** Every face of a ring as the viewer in front sees it, with the way it looks in the college's own axes. */
export function faces(b: Builder, A: Axes, ring0: Ring, draw: (w: Wall, side: Side, mid: P2) => void) {
  const ring = clean(ring0);
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    if (dist2(p, q) < 0.8) return;
    const n = edgeNormal(p, q),
      o = A.uv([0, 0]),
      d = A.uv([n[0], n[1]]),
      u = d[0] - o[0],
      v = d[1] - o[1],
      side: Side = Math.abs(u) > Math.abs(v) ? (u > 0 ? 'E' : 'W') : v > 0 ? 'N' : 'S';
    draw(new Wall(b, q, p), side, A.uv([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]));
  });
}

/** A residential shaft: a hooded window to every room, a white band every third floor, ends with one slit of small windows. */
export function shaft(b: Builder, A: Axes, ring: Ring, y0: number, floors: number, fh: number, o: { crown?: number; bay?: number; kind?: (side: Side, mid: P2, L: number) => 'grid' | 'end' | 'blank' | 'none' } = {}) {
  const top = y0 + floors * fh;
  b.prism(ring, y0 - 0.1, top, NC.wall, { top: NC.deck, reach: 'always' });
  faces(b, A, ring, (w, side, mid) => {
    const kind = o.kind?.(side, mid, w.L) ?? (w.L < 3 ? 'blank' : 'grid');
    if (kind === 'none') return;
    for (const x of [0, w.L - 0.45]) w.box(x, x + 0.45, y0, top, 0, 0.2, NC.band, 'far');
    for (let k = 3; k <= floors; k += 3) {
      w.shelf(0, w.L, y0 + k * fh - 0.42, y0 + k * fh - 0.14, 0, 0.2, NC.band, 'mid');
      w.shelf(0, w.L, y0 + k * fh - 0.12, y0 + k * fh + 0.12, 0, 0.36, NC.band, 'far');
    }
    if (kind === 'grid') {
      const n = Math.max(1, Math.round((w.L - 1) / (o.bay ?? 2.95))),
        step = (w.L - 1) / n,
        ww = Math.min(1.55, step * 0.54);
      for (let i = 0; i < n; i++) {
        const c = 0.5 + (i + 0.5) * step;
        w.quad(c + ww / 2 + 0.06, c + ww / 2 + 0.14, y0, top - 0.5, 0.3, NC.hood, 'near');
        for (let k = 0; k < floors; k++) {
          hooded(w, c - ww / 2, c + ww / 2, y0 + k * fh + 0.95, y0 + k * fh + 2.5);
          w.quad(c - ww / 2, c + ww / 2, y0 + k * fh + 0.55, y0 + k * fh + 0.92, 0.05, NC.spandrel, 'mid');
        }
      }
      for (let k = 0; k < floors; k++) w.quad(0.45, w.L - 0.45, y0 + k * fh + 0.42, y0 + k * fh + 0.48, 0.015, NC.groove, 'near');
    }
    if (kind === 'end') {
      const c = w.L / 2;
      for (const x of [w.L * 0.2, w.L * 0.8]) w.quad(x - 0.13, x + 0.13, y0, top, 0.03, NC.hood, 'far');
      for (const x of [c - 1.1, c + 0.85]) w.box(x, x + 0.25, y0, top, 0, 0.12, NC.band, 'mid');
      for (let k = 0; k < floors; k++) {
        w.quad(c - 0.42, c + 0.42, y0 + k * fh + 0.9, y0 + k * fh + 2.3, 0.03, NC.glass, 'far');
        w.quad(0.45, w.L - 0.45, y0 + k * fh + 0.42, y0 + k * fh + 0.48, 0.015, NC.groove, 'near');
      }
    }
  });
  if (o.crown) crown(b, A, ring, top, o.crown);
  return top;
}
/** The pale fluted screen that hides the plant on every roof. */
export function crown(b: Builder, A: Axes, ring: Ring, y: number, h: number) {
  faces(b, A, ring, (w) => {
    w.box(0, w.L, y, y + h, -0.3, 0, NC.crownGap, 'always');
    const n = Math.max(1, Math.round(w.L / 1.05));
    for (let i = 0; i <= n; i++) {
      const x = (i * (w.L - 0.4)) / n;
      w.box(x, x + 0.4, y, y + h + (i === 0 || i === n ? 0.3 : 0), 0, 0.22, NC.band, 'far');
    }
    w.shelf(0, w.L, y + h - 0.3, y + h, 0, 0.12, NC.band, 'mid');
    // Two broad flutes stand a little proud of the rest.
    if (w.L > 6) for (const t of [0.3, 0.7]) w.box(w.L * t - 0.5, w.L * t + 0.5, y - 1, y + h + 0.5, 0, 0.32, NC.band, 'far');
  });
}

/** A low hipped (`hip` > 0) or gabled roof over a rectangle of the axes, ridge along v, with a deep timber soffit. */
export function eavesRoof(b: Builder, A: Axes, [u0, u1, v0, v1]: readonly [number, number, number, number], y: number, rise: number, hip: number, s = NC.slate, along: 'u' | 'v' = 'v') {
  const T = 0.3,
    P = (u: number, v: number, h: number): P3 => {
      const p = A.at(u, v);
      return [p[0], y + h, p[1]];
    },
    U = (u0 + u1) / 2,
    V = (v0 + v1) / 2,
    r0 = along === 'v' ? P(U, v0 + hip, rise) : P(u0 + hip, V, rise),
    r1 = along === 'v' ? P(U, v1 - hip, rise) : P(u1 - hip, V, rise),
    c = [P(u0, v0, 0), P(u1, v0, 0), P(u1, v1, 0), P(u0, v1, 0)],
    up: P3 = [0, 1, 0],
    tri = (a: P3, d: P3, e: P3) => {
      const n: P3 = [(d[1] - a[1]) * (e[2] - a[2]) - (d[2] - a[2]) * (e[1] - a[1]), (d[2] - a[2]) * (e[0] - a[0]) - (d[0] - a[0]) * (e[2] - a[2]), (d[0] - a[0]) * (e[1] - a[1]) - (d[1] - a[1]) * (e[0] - a[0])],
        l = (Math.hypot(...n) || 1) * (n[1] < 0 ? -1 : 1),
        m: P3 = [n[0] / l, n[1] / l, n[2] / l];
      b.face([a, d, e], m, s, 'always');
    };
  if (along === 'v') {
    quad3(b, [c[0], c[3], r1, r0], up, s, 'always');
    quad3(b, [c[1], c[2], r1, r0], up, s, 'always');
    if (hip) {
      tri(c[0], c[1], r0);
      tri(c[3], c[2], r1);
    }
  } else {
    quad3(b, [c[0], c[1], r1, r0], up, s, 'always');
    quad3(b, [c[3], c[2], r1, r0], up, s, 'always');
    if (hip) {
      tri(c[0], c[3], r0);
      tri(c[1], c[2], r1);
    }
  }
  if (!hip)
    for (const [a, z, r] of along === 'v' ? ([[c[0], c[1], r0], [c[3], c[2], r1]] as const) : ([[c[0], c[3], r0], [c[1], c[2], r1]] as const)) {
      const o = A.at(U, V),
        m: P2 = [(a[0] + z[0]) / 2 - o[0], (a[2] + z[2]) / 2 - o[1]],
        l = Math.hypot(...m);
      b.face([a, z, r], [m[0] / l, 0, m[1] / l], NC.hood, 'always');
    }
  b.prism(A.rect(u0, u1, v0, v1), y - T, y, NC.steel, { top: false, bottom: NC.soffit, reach: 'always', collide: false });
  const lines = (a0: number, a1: number, at: (t: number) => [P2, P2]) => {
    const n = Math.round((a1 - a0) / 1.6);
    for (let i = 1; i < n; i++) {
      const [p, q] = at(a0 + ((a1 - a0) * i) / n),
        d = [(q[0] - p[0]) / dist2(p, q), (q[1] - p[1]) / dist2(p, q)],
        k = 0.05;
      b.face(
        [
          [p[0] - d[1] * k, y - T - 0.02, p[1] + d[0] * k],
          [q[0] - d[1] * k, y - T - 0.02, q[1] + d[0] * k],
          [q[0] + d[1] * k, y - T - 0.02, q[1] - d[0] * k],
          [p[0] + d[1] * k, y - T - 0.02, p[1] - d[0] * k],
        ],
        [0, -1, 0],
        NC.soffitLine,
        'mid' satisfies Reach,
      );
    }
  };
  lines(v0, v1, (t) => [A.at(u0, t), A.at(u1, t)]);
  lines(u0, u1, (t) => [A.at(t, v0), A.at(t, v1)]);
}
