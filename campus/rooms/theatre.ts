import { clean, edgeNormal, inside, offset, surf, type Grade, type Builder, type P2, type Ring, type Surface } from '../../bake/builder.ts';
import { Frame } from '../central/kit.ts';
import { ceiling, Face, lamps, partition } from './kit.ts';

export interface TheatreLook {
  /** Chairs row by row, back to front, then over again. */
  seats: string[];
  /** Back of the chairs, where it is not the colour of the seat. */
  backs?: string;
  carpet: string;
  /** Wall behind the panels, and the panels in turn. */
  wall: string;
  walls: string[];
  /** Uprights between the panels. */
  trim?: string;
  front: string;
  ceiling: string;
  /** Hanging bulkheads across the room, or a plain ceiling with downlights. */
  baffles?: string;
  stage?: string;
  desk?: string;
}
export interface Door {
  at: P2;
  width: number;
  head?: number;
}
export interface Theatre {
  /** Inside faces of the walls. */
  ring: Ring;
  /** Middle of the back wall, and the bearing of the stage from it: degrees clockwise from east. */
  back: P2;
  facing: number;
  /** Depth from back wall to stage wall along that line. */
  depth: number;
  yBack: number;
  yFront: number;
  ceil: number;
  look: TheatreLook;
  /** Open doorways: a point on or near the wall, and the clear width. Each stands on the row beside it. */
  doors: Door[];
  /** How far `ring` stands inside the outside face of the building: each doorway gets a sill that deep. */
  sill?: number;
  /** Aisle centres across the room, metres from the middle line, looking at the stage: left is negative. Without them each door in the back wall has one. */
  aisles?: number[];
  /** Level floor behind the last row and in front of the first. */
  behind?: number;
  apron?: number;
  /** Row pitch. */
  row?: number;
  screens?: number;
}

/** Keeps the part of a convex ring where lo <= u <= hi in the frame. */
function slice(ring: Ring, f: Frame, lo: number, hi: number): P2[] {
  let r = ring.map((p) => f.inv(p));
  for (const [k, sign] of [[lo, 1], [hi, -1]] as const) {
    const out: P2[] = [];
    r.forEach((p, i) => {
      const q = r[(i + 1) % r.length]!,
        [a, c] = [(p[0] - k) * sign, (q[0] - k) * sign];
      if (a >= 0) out.push(p);
      if (a >= 0 !== c >= 0) out.push([p[0] + ((q[0] - p[0]) * a) / (a - c), p[1] + ((q[1] - p[1]) * a) / (a - c)]);
    });
    r = out;
  }
  return r.length < 3 ? [] : clean(r.map(([u, v]) => f.at(u, v)));
}

/** A raked lecture theatre: stepped rows, tip-up chairs, aisles, panelled walls, screen, lectern and lights. */
export function theatre(b: Builder, t: Theatre) {
  const f = new Frame(t.facing, t.back),
    L = t.look,
    s = (hex: string, mat: Surface['mat'] = 'render') => surf(mat, hex),
    behind = t.behind ?? 1.8,
    apron = t.apron ?? 4,
    carpet = s(L.carpet, 'membrane'),
    rows = Math.max(3, Math.floor((t.depth - behind - apron) / (t.row ?? 0.95))),
    pitch = (t.depth - behind - apron) / rows,
    level = (k: number) => t.yBack + ((t.yFront - t.yBack) * Math.max(0, Math.min(rows, k))) / rows,
    seat = L.seats.map((c) => s(c)),
    shell = s('#26272a'),
    aisles = t.aisles ?? t.doors.map((d) => f.inv(d.at)[1]),
    base = Math.min(t.yBack, t.yFront) - 0.2;
  const tread = (u0: number, u1: number, y: number) => {
    const r = slice(t.ring, f, u0, u1);
    if (r.length < 3) return;
    b.prism(r, Math.max(base, y - 0.55), y, carpet, { reach: 'mid', collide: false, occlude: false });
    // Runs a little under the row behind, so no walker finds the joint between two rows.
    b.floor(slice(t.ring, f, u0 - 0.1, u1), y);
  };
  tread(-5, behind, t.yBack);
  for (let k = 0; k < rows; k++) {
    const u0 = behind + k * pitch,
      y = level(k + 1);
    tread(u0, k === rows - 1 ? t.depth + 5 : u0 + pitch, y);
    row(u0 + pitch * 0.5, y, k);
  }
  /** One line of chairs across the room at u, broken at the aisles. */
  function row(u: number, y: number, n0: number) {
    const ends = t.ring.flatMap((p, i): number[] => {
      const [a, c] = [f.inv(p), f.inv(t.ring[(i + 1) % t.ring.length]!)];
      return a[0] > u !== c[0] > u ? [a[1] + ((c[1] - a[1]) * (u - a[0])) / (c[0] - a[0])] : [];
    });
    // v grows to the right of someone facing the stage.
    const lo = Math.min(...ends) + 0.35,
      hi = Math.max(...ends) - 0.35,
      cuts = [lo, ...[...aisles].sort((p, q) => p - q).flatMap((v) => [v - 0.65, v + 0.65]), hi];
    for (let i = 0; i < cuts.length; i += 2) {
      const [v0, v1] = [cuts[i]!, cuts[i + 1]!],
        n = Math.floor((v1 - v0) / 0.56);
      if (n < 1) continue;
      const w = (v1 - v0) / n,
        q = (p: P2, h: number): [number, number, number] => [p[0], y + h, p[1]],
        [fu, fv] = [f.u, f.v];
      for (let k = 0; k < n; k++) {
        const colour = seat[(n0 * 2 + k) % seat.length]!;
        const [a, c] = [v0 + k * w + 0.03, v0 + (k + 1) * w - 0.03],
          [A, C, D, E] = [f.at(u, a), f.at(u, c), f.at(u - 0.07, a), f.at(u - 0.07, c)],
          [G, H] = [f.at(u + 0.42, a), f.at(u + 0.42, c)];
        b.face([q(A, 0.4), q(C, 0.4), q(C, 0.86), q(A, 0.86)], [fu[0], 0, fu[1]], colour, 'near');
        b.face([q(D, 0.3), q(E, 0.3), q(E, 0.86), q(D, 0.86)], [-fu[0], 0, -fu[1]], L.backs ? s(L.backs) : colour, 'near');
        b.face([q(A, 0.86), q(C, 0.86), q(E, 0.86), q(D, 0.86)], [0, 1, 0], shell, 'near');
        b.face([q(A, 0.44), q(C, 0.44), q(H, 0.44), q(G, 0.44)], [0, 1, 0], colour, 'near');
        b.face([q(G, 0.36), q(H, 0.36), q(H, 0.44), q(G, 0.44)], [fu[0], 0, fu[1]], shell, 'near');
      }
      for (const v of [v0, v1]) {
        const k = v === v0 ? -1 : 1;
        b.face([q(f.at(u - 0.07, v), 0), q(f.at(u + 0.35, v), 0), q(f.at(u + 0.35, v), 0.62), q(f.at(u - 0.07, v), 0.86)], [fv[0] * k, 0, fv[1] * k], shell, 'near');
      }
      b.barrier([f.at(u - 0.04, v0), f.at(u - 0.04, v1)], y, y + 0.86);
    }
  }

  const panels = L.walls.map((c) => s(c)),
    wallS = s(L.wall),
    low = base - 0.1,
    floorAt = (u: number) => level(Math.ceil((u - behind) / pitch - 1e-6)),
    own = t.doors.map((d) => nearest(t.ring, d.at));
  t.ring.forEach((p, i) => {
    const q = t.ring[(i + 1) % t.ring.length]!,
      wall = new Face(b, q, p),
      front = -(wall.n[0] * f.u[0] + wall.n[1] * f.u[1]) > 0.7,
      here = t.doors.flatMap((d, k) => {
        if (own[k]!.edge !== i) return [];
        const from = own[k]!.s - d.width / 2;
        return [{ from, to: from + d.width, head: d.head ?? 2.15, y: floorAt(f.inv(d.at)[0]) }];
      }),
      side = front ? s(L.front) : wallS;
    here.forEach((d) => sill(p, q, d));
    // Doors at different heights in one wall each cut their own stretch of it.
    const cuts = here.sort((m, n) => m.from - n.from).map((d, k) => (k ? (here[k - 1]!.to + d.from) / 2 : 0));
    const at = (m: number): P2 => [p[0] + ((q[0] - p[0]) * m) / wall.L, p[1] + ((q[1] - p[1]) * m) / wall.L];
    if (!here.length) partition(b, p, q, low, t.ceil, side, { shift: 1 });
    here.forEach((d, k) => {
      const [m0, m1] = [cuts[k]!, cuts[k + 1] ?? wall.L];
      partition(b, at(m0), at(m1), d.y, t.ceil, side, { shift: 1, gaps: [{ from: d.from - m0, to: d.to - m0, head: d.head }] });
      partition(b, at(m0), at(m1), low, d.y, side, { shift: 1 });
    });
    if (front) return;
    const n = Math.max(1, Math.round(wall.L / 1.5));
    for (let j = 0; j < n; j++) {
      const [a, c] = [(wall.L * j) / n, (wall.L * (j + 1)) / n],
        foot = floorAt(Math.min(f.inv(wall.at(a))[0], f.inv(wall.at(c))[0])),
        clear = !here.some((g) => wall.L - a > g.from - 0.1 && wall.L - c < g.to + 0.1);
      if (L.trim && clear) wall.box(a - 0.05, a + 0.05, foot, t.ceil, 0, 0.05, s(L.trim, 'timber'));
      if (clear) wall.panel(a + 0.06, c - 0.06, foot + 0.9, t.ceil - 0.45, panels[(j + i) % panels.length]!, 0.03);
    }
  });
  /** The floor and lining of a doorway, out to the face of the building. */
  function sill(p: P2, q: P2, d: { from: number; to: number; y: number }) {
    const out = new Face(b, p, q),
      r = clean([out.at(d.from, -0.02), out.at(d.to, -0.02), out.at(d.to, t.sill ?? 0.5), out.at(d.from, t.sill ?? 0.5)]);
    b.prism(r, d.y - 0.3, d.y, carpet, { reach: 'mid', collide: false, occlude: false });
    b.floor(r, d.y);
  }

  ceiling(b, t.ring, t.ceil, s(L.ceiling));
  const lights: P2[] = [];
  for (let u = 1.2; u < t.depth - 1; u += 2.4) for (let v = -14; v <= 14; v += 2.3) lights.push(f.at(u, v));
  lamps(b, lights.filter(([x, z]) => inside(t.ring, x, z)), t.ceil, 0.3, 0.3, f.yaw);
  if (L.baffles)
    for (let u = behind + 1; u < t.depth - 1.5; u += 2.6) {
      const strip = slice(t.ring, f, u, u + 1.1);
      if (strip.length > 2) b.prism(strip, t.ceil - 0.32, t.ceil - 0.02, s(L.baffles), { reach: 'near', bottom: s(L.baffles), collide: false, occlude: false });
    }

  // Stage end: platform, screens, lectern.
  const y = t.yFront,
    D = t.depth,
    n = t.screens ?? 1,
    wide = n === 1 ? 6.4 : 3.6,
    high = (wide * 9) / 16;
  if (L.stage) {
    const r = slice(t.ring, f, D - apron + 1.6, D + 5);
    if (r.length > 2) {
      b.prism(r, y, y + 0.2, s(L.stage, 'timber'), { reach: 'mid', collide: false, occlude: false });
      b.floor(r, y + 0.2);
    }
  }
  const up = y + (L.stage ? 0.2 : 0);
  /** Where the wall behind the stage stands, `v` metres off the middle line. */
  const wallAt = (v: number) =>
    Math.max(
      ...t.ring.flatMap((p, i): number[] => {
        const [a, c] = [f.inv(p), f.inv(t.ring[(i + 1) % t.ring.length]!)];
        return a[1] > v !== c[1] > v ? [a[0] + ((c[0] - a[0]) * (v - a[1])) / (c[1] - a[1])] : [];
      }),
    );
  for (let k = 0; k < n; k++) {
    const v = (k - (n - 1) / 2) * (wide + 0.3),
      [left, right] = [v - wide / 2, v + wide / 2],
      off = Math.min(0, wallAt(v) - (wallAt(left) + wallAt(right)) / 2) - 0.06,
      [P, Q] = [f.at(wallAt(left) + off, left), f.at(wallAt(right) + off, right)],
      scr = new Face(b, P, Q),
      h0 = Math.min(up + 1.3, t.ceil - high - 0.35);
    const face = scr.n[0] * f.u[0] + scr.n[1] * f.u[1] < 0 ? scr : new Face(b, Q, P);
    face.panel(-0.06, face.L + 0.06, h0 - 0.06, h0 + high + 0.06, shell, 0.02);
    face.panel(0, face.L, h0, h0 + high, s('#f1f2f0', 'sign'), 0.04);
  }
  const block = (u: number, v: number, w: number, d: number, h: number, c: Surface) => {
    const [x, z] = f.at(u, v);
    b.box([x, up, z], [d, h, w], c, { yaw: f.yaw, reach: 'near', collide: true });
  };
  const wood = s(L.desk ?? '#a8703c', 'timber');
  block(D - 1.9, 2.6, 2.6, 0.75, 0.85, wood);
  block(D - 2, -2.4, 0.7, 0.55, 1.15, wood);
}

/** The outline moved in by `by` metres on every side, for the inside faces of a building's walls. */
export function inset(ring: Ring, by: number | number[]): P2[] {
  const r = clean(ring),
    k = (i: number) => (typeof by === 'number' ? by : (by[i] ?? by[0]!));
  return r.map((p, i) => {
    const j = (i + r.length - 1) % r.length,
      [n0, n1] = [edgeNormal(r[j]!, p), edgeNormal(p, r[(i + 1) % r.length]!)],
      det = n0[0] * n1[1] - n0[1] * n1[0];
    return [p[0] - (k(j) * n1[1] - k(i) * n0[1]) / det, p[1] - (k(i) * n0[0] - k(j) * n1[0]) / det];
  });
}

function nearest(ring: Ring, [x, z]: P2): { edge: number; s: number } {
  let best = { edge: 0, s: 0 },
    far = Infinity;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]!,
      L = Math.hypot(q[0] - p[0], q[1] - p[1]),
      s = Math.max(0, Math.min(L, ((x - p[0]) * (q[0] - p[0]) + (z - p[1]) * (q[1] - p[1])) / L)),
      d = Math.hypot(p[0] + ((q[0] - p[0]) * s) / L - x, p[1] + ((q[1] - p[1]) * s) / L - z);
    if (d < far) [far, best] = [d, { edge: i, s }];
  });
  return best;
}

/** Ground under a hall: a slope just below its rows, a little wider than the building. */
export function bed(outline: Ring, t: Pick<Theatre, 'back' | 'facing' | 'depth' | 'yBack' | 'yFront' | 'behind' | 'apron'>, out = 1.5): Grade {
  const f = new Frame(t.facing, t.back),
    [a, z] = [t.behind ?? 1.8, t.depth - (t.apron ?? 4)];
  return { ring: offset(clean(outline), out), y: (x, w) => {
    // Level with the back floor at the doors, clear of the steps further down.
    const [u] = f.inv([x, w]);
    return t.yBack - 0.12 - 0.33 * Math.max(0, Math.min(1, u)) - (t.yBack - t.yFront) * Math.max(0, Math.min(1, (u - a) / (z - a)));
  }, falloff: 2 };
}

/** The outside walls of a hall that is hollow inside: one thickness of wall with the same doorways. `facade` draws the sides without doors. */
export function shell(
  b: Builder,
  ring: Ring,
  o: { y0: number; y1: number; wall: Surface; doors: (Door & { y: number })[]; thick?: number; facade?: (p: P2, q: P2) => void },
) {
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]!,
      L = Math.hypot(q[0] - p[0], q[1] - p[1]),
      at = (m: number): P2 => [p[0] + ((q[0] - p[0]) * m) / L, p[1] + ((q[1] - p[1]) * m) / L],
      here = o.doors.flatMap((d) => {
        const n = nearest(ring, d.at);
        return n.edge === i ? [{ from: n.s - d.width / 2, to: n.s + d.width / 2, y: d.y, head: d.head ?? 2.15 }] : [];
      }).sort((m, n) => m.from - n.from),
      side = { shift: -1, thick: o.thick ?? 0.3, reach: 'always' as const };
    if (!here.length && o.facade) return o.facade(p, q);
    if (!here.length) return partition(b, p, q, o.y0, o.y1, o.wall, side);
    here.forEach((d, k) => {
      const m0 = k ? (here[k - 1]!.to + d.from) / 2 : 0,
        m1 = here[k + 1] ? (d.to + here[k + 1]!.from) / 2 : L;
      partition(b, at(m0), at(m1), d.y, o.y1, o.wall, { ...side, gaps: [{ from: d.from - m0, to: d.to - m0, head: d.head }] });
      partition(b, at(m0), at(m1), o.y0, d.y, o.wall, side);
    });
  });
}
