import { defineBuilding, dist2, surf, type Builder, type P2, type Surface } from '../../bake/builder.ts';
import { ceiling, lamps, partition } from './kit.ts';

/**
 * Mapped footways that run through a building at ground level. Each is cut through whatever stands there and lined with
 * a floor, side walls and a ceiling.
 */
export interface Passage {
  /** OSM way. */
  way: string;
  building: string;
  /** Middle line, end to end; the ends stand just outside the walls. */
  line: P2[];
  width: number;
  /** Floor at each point of `line`, or one height. */
  y: number | number[];
  /** Ceiling above the highest floor. */
  head: number;
  /** Sides open between columns, left and right of someone walking along `line`. */
  open?: [boolean, boolean];
  /** Where another way comes in through a side wall: the middle of a 3.2 m opening. */
  door?: P2;
  floor?: Surface;
  wall?: Surface;
}
const PAVE = surf('paver', '#a8a49b'),
  WALL = surf('render', '#d5d3cc'),
  SOFFIT = surf('render', '#dcdad4');

export const PASSAGES: Passage[] = [
  { way: 'w438846905', building: 'UTown Residence North Tower', line: [[-255.4, -967.5], [-260.6, -965.9], [-255.2, -948], [-251.2, -949.1]], width: 3, y: [18.4, 17.7, 17.9, 18.4], head: 3, open: [true, false], door: [-256.6, -947.6] },
  { way: 'w746945693', building: 'BIZ2', line: [[-98.9, 366], [-98.3, 376.1], [-96.6, 390.5]], width: 3.2, y: [19.75, 20.6, 21.85], head: 2.8 },
  { way: 'w1035571337', building: 'MD11', line: [[568.2, 84], [605.7, 97.6], [610.2, 99.2]], width: 3.2, y: 20.42, head: 3.2, open: [false, true] },
  { way: 'w438383146', building: 'Chinese Library', line: [[-341.2, -68.6], [-309.6, -57.6]], width: 3, y: [44.35, 42], head: 2.8, open: [true, false] },
  { way: 'w1430299787 and w1284673668', building: 'AS5', line: [[-514.2, 237.8], [-507.6, 251.6], [-500.6, 261.8], [-499.57, 264.5]], width: 3, y: [38.1, 37.4, 36.1, 35.9], head: 2.7 },
];

/** Left and right edges of the way, mitred at the bends. */
function sides(p: Passage): [P2[], P2[]] {
  const n = p.line.map((a, i): P2 => {
    const dir = (q: P2, r: P2): P2 => [(r[0] - q[0]) / dist2(q, r), (r[1] - q[1]) / dist2(q, r)],
      u = dir(p.line[Math.max(0, i - 1)]!, p.line[Math.max(1, i)]!),
      v = dir(p.line[Math.min(i, p.line.length - 2)]!, p.line[Math.min(i + 1, p.line.length - 1)]!),
      m: P2 = [-(u[1] + v[1]), u[0] + v[0]],
      k = p.width / 2 / ((m[0] * -u[1] + m[1] * u[0]) || 1);
    return [m[0] * k, m[1] * k];
  });
  return [p.line.map((a, i): P2 => [a[0] - n[i]![0], a[1] - n[i]![1]]), p.line.map((a, i): P2 => [a[0] + n[i]![0], a[1] + n[i]![1]])];
}

export function passage(b: Builder, p: Passage) {
  const [left, right] = sides(p),
    ys = p.line.map((_, i) => (typeof p.y === 'number' ? p.y : p.y[i]!)),
    top = Math.max(...ys) + p.head,
    floor = p.floor ?? PAVE,
    wall = p.wall ?? WALL;
  // Door height a little past each end, where two buildings share a wall line.
  for (const [e, f] of [[0, 1], [p.line.length - 1, p.line.length - 2]] as const) {
    const [a, c] = [p.line[e]!, p.line[f]!],
      L = dist2(a, c),
      t: P2 = [(a[0] - c[0]) / L, (a[1] - c[1]) / L],
      w = p.width * 0.31;
    b.bore([[1, -1], [1, 1], [-1, 1], [-1, -1]].map(([k, s]): P2 => [a[0] + t[0] * 0.2 * k! - t[1] * w * s!, a[1] + t[1] * 0.2 * k! + t[0] * w * s!]), ys[e]! + 0.05, ys[e]! + 2.1);
  }
  for (let i = 0; i + 1 < p.line.length; i++) {
    const quad: P2[] = [left[i]!, left[i + 1]!, right[i + 1]!, right[i]!],
      [y0, y1] = [ys[i]!, ys[i + 1]!],
      low = Math.min(y0, y1);
    b.bore(quad, low - 0.05, top);
    const mix = (a: P2, c: P2, t: number): P2 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t],
      n = Math.max(1, Math.ceil(Math.abs(y1 - y0) / 0.06));
    // Standing height goes in shallow steps under one sloping face.
    for (let k = 0; k < n; k++) b.floor([mix(left[i]!, left[i + 1]!, k / n), mix(left[i]!, left[i + 1]!, (k + 1) / n), mix(right[i]!, right[i + 1]!, (k + 1) / n), mix(right[i]!, right[i + 1]!, k / n)], y0 + ((y1 - y0) * (k + 0.5)) / n);
    b.face([[left[i]![0], y0, left[i]![1]], [left[i + 1]![0], y1, left[i + 1]![1]], [right[i + 1]![0], y1, right[i + 1]![1]], [right[i]![0], y0, right[i]![1]]], [0, 1, 0], floor, 'mid');
    ceiling(b, quad, top, SOFFIT);
    for (const [s, side] of [left, right].entries()) {
      const [a, c] = [side[i]!, side[i + 1]!],
        L = dist2(a, c);
      if (!p.open?.[s]) {
        // The stretch of wall from one share of its length to another.
        const piece = (from: number, to: number) => {
          if ((to - from) * L > 0.05) partition(b, mix(a, c, from), mix(a, c, to), low - 0.4, top, wall, { shift: s ? -1 : 1 });
        };
        const g = p.door,
          t = g ? ((g[0] - a[0]) * (c[0] - a[0]) + (g[1] - a[1]) * (c[1] - a[1])) / L ** 2 : 0,
          off = g ? Math.hypot(a[0] + (c[0] - a[0]) * t - g[0], a[1] + (c[1] - a[1]) * t - g[1]) : Infinity;
        if (off > 1.2 || t < -1.6 / L || t > 1 + 1.6 / L) piece(0, 1);
        else {
          piece(0, Math.max(0, t - 1.6 / L));
          piece(Math.min(1, t + 1.6 / L), 1);
        }
        continue;
      }
      for (let d = 0.3, m = Math.max(1, Math.round(L / 4)); d < L; d += (L - 0.6) / m) {
        const q = mix(a, c, d / L);
        b.box([q[0], low - 0.4, q[1]], [0.35, top - low + 0.4, 0.35], wall, { yaw: Math.atan2(c[1] - a[1], c[0] - a[0]), reach: 'mid', collide: true });
      }
    }
    const lights = Math.max(1, Math.round(dist2(p.line[i]!, p.line[i + 1]!) / 5));
    lamps(b, Array.from({ length: lights }, (_, k) => mix(p.line[i]!, p.line[i + 1]!, (k + 0.5) / lights)), top, 0.3, 1.2, Math.atan2(p.line[i + 1]![1] - p.line[i]![1], p.line[i + 1]![0] - p.line[i]![0]));
  }
}

export default defineBuilding({
  id: 'passages',
  replaces: [],
  sources: PASSAGES.map((p) => `OSM ${p.way}, mapped through ${p.building} at ground level`),
  guesses: ['width, ceiling height, lining and lights of the ground-level ways through buildings, and which of them are open on one side'],
  grades: PASSAGES.map((p) => {
    const [left, right] = sides({ ...p, width: p.width + 5 }),
      ys = p.line.map((_, i) => (typeof p.y === 'number' ? p.y : p.y[i]!));
    return {
      ring: [...left, ...right.reverse()],
      // Just under the floor of the nearest stretch.
      y: (x: number, z: number) => {
        let [best, y] = [Infinity, ys[0]!];
        for (let i = 0; i + 1 < p.line.length; i++) {
          const [a, c] = [p.line[i]!, p.line[i + 1]!],
            L = dist2(a, c),
            t = Math.max(0, Math.min(1, ((x - a[0]) * (c[0] - a[0]) + (z - a[1]) * (c[1] - a[1])) / L ** 2)),
            d = Math.hypot(a[0] + (c[0] - a[0]) * t - x, a[1] + (c[1] - a[1]) * t - z);
          if (d < best) [best, y] = [d, ys[i]! + (ys[i + 1]! - ys[i]!) * t];
        }
        return y - 0.12;
      },
      falloff: 2,
    };
  }),
  build() {},
  after(b) {
    for (const p of PASSAGES) passage(b, p);
  },
});
