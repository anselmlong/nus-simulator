import {
  clean,
  dist2,
  edgeNormal,
  lerp,
  resample,
  surf,
  type Builder,
  type P2,
  type P3,
  type Reach,
  type Ring,
  type Surface,
} from '../../bake/builder.ts';

/** Floor levels shared by the modules round Town Green, metres above sea level. */
export const LV = {
  /** Promenade along the Stephen Riady Centre. */
  walk: 9,
  srcL1: 9.15,
  /** Stephen Riady Centre level 2, Town Plaza and the College Link deck all meet at this level. */
  plaza: 14.4,
  srcL3: 19.75,
} as const;

export const PAL = {
  white: surf('render', '#eceae5'),
  whiteShade: surf('render', '#c9c7c1'),
  offWhite: surf('render', '#d8d6cf'),
  stone: surf('concrete', '#b9ab97'),
  granite: surf('paver', '#a09d9b'),
  graniteDark: surf('concrete', '#77756f'),
  kerb: surf('concrete', '#cdb99c'),
  tan: surf('paver', '#bea38a'),
  brick: surf('brick', '#8c6150'),
  blackGlass: surf('glass', '#1b1f23'),
  shopGlass: surf('glass', '#2a3033'),
  clearGlass: surf('glass', '#6f8286'),
  railGlass: surf('glass', '#8fa09f'),
  iron: surf('metal', '#4a4e50'),
  steel: surf('metal', '#b7bbba'),
  vault: surf('metal', '#6b5d4c'),
  zinc: surf('metal', '#8f9391'),
  darkMetal: surf('metal', '#2e3234'),
  poolTile: surf('render', '#2a3a55'),
  paleBlue: surf('render', '#b9d3d8'),
  timber: surf('timber', '#a77a4d'),
  hedge: surf('hedge', '#56733c'),
  deck: surf('membrane', '#9a9c96'),
  floor: surf('interior', '#cfcac0'),
  ceiling: surf('interior', '#e4e2dc'),
  wallIn: surf('interior', '#e6e1d6'),
  signDark: surf('sign', '#23272a'),
  signWhite: surf('sign', '#f3f1ea'),
  nusBlue: surf('sign', '#1e4fa3'),
  nusOrange: surf('sign', '#ef7c00'),
} as const;

/** A frame on a wall: `o` metres out of it, `u` metres along it. */
export function frame(a: P2, b: P2) {
  const L = dist2(a, b),
    t: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L],
    n = edgeNormal(a, b);
  return { L, t, n, at: (u: number, o: number): P2 => [a[0] + t[0] * u + n[0] * o, a[1] + t[1] * u + n[1] * o] };
}
/** The rectangle u0..u1, o0..o1 of a frame. */
export const cell = (f: { at: (u: number, o: number) => P2 }, u0: number, u1: number, o0: number, o1: number): P2[] => [
  f.at(u0, o0),
  f.at(u1, o0),
  f.at(u1, o1),
  f.at(u0, o1),
];

/** An open path moved sideways, positive to its outward (edgeNormal) side. */
export function shift(path: Ring, d: number): P2[] {
  return path.map((p, i) => {
    const a = edgeNormal(path[Math.max(0, i - 1)], path[Math.max(1, i)]),
      b = edgeNormal(path[Math.min(path.length - 2, i)], path[Math.min(path.length - 1, i + 1)]),
      m: P2 = [a[0] + b[0], a[1] + b[1]],
      l = Math.hypot(m[0], m[1]) || 1,
      k = Math.max(0.5, (m[0] * a[0] + m[1] * a[1]) / l);
    return [p[0] + (m[0] / l / k) * d, p[1] + (m[1] / l / k) * d];
  });
}
/** The strip between two sideways offsets of an open path. */
export const band = (path: Ring, d0: number, d1: number): P2[] => [...shift(path, d0), ...shift(path, d1).reverse()];

/** Letters centred on a wall, `y` at their baseline, `height` the true height of a capital in helvetiker. */
export function sign(
  b: Builder,
  wall: [P2, P2],
  str: string,
  o: {
    y: number;
    height: number;
    surface: Surface;
    at?: number;
    out?: number;
    font?: string;
    spacing?: number;
    reach?: Reach;
    depth?: number;
  },
) {
  const f = frame(wall[1], wall[0]),
    n = edgeNormal(wall[0], wall[1]),
    width = str.length * o.height * 0.77 * (o.spacing ?? 1),
    u = (o.at ?? 0.5) * f.L - width / 2,
    out = o.out ?? 0.06;
  b.text(str, {
    at: [wall[1][0] + f.t[0] * u + n[0] * out, o.y, wall[1][1] + f.t[1] * u + n[1] * out],
    along: f.t,
    height: o.height / 1.38,
    surface: o.surface,
    font: o.font ?? 'helvetiker_bold',
    spacing: o.spacing ?? 1,
    depth: o.depth ?? 0.08,
    reach: o.reach ?? 'mid',
  });
}

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: P3): P3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** Four corners, seen from the side `towards` points to; both sides when `towards` is null. */
export function quad(b: Builder, p: readonly [P3, P3, P3, P3], towards: P3 | null, s: Surface, reach: Reach = 'far') {
  const n = unit(cross(sub(p[2], p[0]), sub(p[3], p[1]))),
    dot = towards ? n[0] * towards[0] + n[1] * towards[1] + n[2] * towards[2] : 1,
    m: P3 = dot < 0 ? [-n[0], -n[1], -n[2]] : n;
  b.face(p, m, s, reach);
  if (!towards) b.face(p, [-m[0], -m[1], -m[2]], s, reach);
}

/** A bar of square section between two points. */
export function strut(b: Builder, p: P3, q: P3, w: number, s: Surface, reach: Reach = 'mid') {
  const ax = unit(sub(q, p)),
    u = unit(cross(ax, Math.abs(ax[1]) < 0.92 ? [0, 1, 0] : [1, 0, 0])),
    v = cross(ax, u),
    c = (e: P3, i: number): P3 => {
      const k = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ][i % 4];
      return [0, 1, 2].map((d) => e[d] + ((u[d] * k[0] + v[d] * k[1]) * w) / 2) as unknown as P3;
    };
  const n: P3[] = [[-v[0], -v[1], -v[2]], u, v, [-u[0], -u[1], -u[2]]];
  for (let i = 0; i < 4; i++) b.face([c(p, i), c(p, i + 1), c(q, i + 1), c(q, i)], n[i], s, reach);
}

/** A roof or wall of constant profile pushed along a line: `profile` holds [across, height] from one eave to the other. */
export function extrude(
  b: Builder,
  o: {
    at: P2;
    across: P2;
    along: P2;
    len: number;
    profile: readonly P2[];
    surface: Surface;
    soffit?: Surface;
    ends?: Surface;
    base?: number;
    reach?: Reach;
  },
) {
  const pt = (k: number, w: number): P3 => {
    const [a, h] = o.profile[k];
    return [o.at[0] + o.across[0] * a + o.along[0] * w, h, o.at[1] + o.across[1] * a + o.along[1] * w];
  };
  const seg = o.profile.slice(1).map((q, i) => {
      const p = o.profile[i],
        l = dist2(p, q);
      return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l] as P2;
    }),
    norm = (k: number, i: number): P3 => {
      const m = seg[Math.max(0, Math.min(seg.length - 1, k))],
        c = seg[i],
        t: P2 = m[0] * c[0] + m[1] * c[1] > 0.8 ? [m[0] + c[0], m[1] + c[1]] : c;
      return unit([o.across[0] * t[0], t[1], o.across[1] * t[0]]);
    };
  const reach = o.reach ?? 'always';
  seg.forEach((_, i) => {
    const n0 = norm(i - 1, i),
      n1 = norm(i + 1, i),
      n = unit([n0[0] + n1[0], n0[1] + n1[1], n0[2] + n1[2]]);
    b.face([pt(i, 0), pt(i, o.len), pt(i + 1, o.len), pt(i + 1, 0)], n, o.surface, reach);
    if (o.soffit) {
      const d = (p: P3): P3 => [p[0], p[1] - 0.25, p[2]];
      b.face(
        [d(pt(i, 0)), d(pt(i, o.len)), d(pt(i + 1, o.len)), d(pt(i + 1, 0))],
        [-n[0], -n[1], -n[2]],
        o.soffit,
        reach,
      );
    }
    if (o.ends)
      for (const [w, k] of [
        [0, -1],
        [o.len, 1],
      ] as const) {
        const p = pt(i, w),
          q = pt(i + 1, w),
          y = o.base ?? Math.min(p[1], q[1]) - 0.4;
        b.face([[p[0], y, p[2]], [q[0], y, q[2]], q, p], [o.along[0] * k, 0, o.along[1] * k], o.ends, reach);
      }
  });
}

/** A solid balustrade or fascia that follows a path and may climb: `ys` are its underside heights. */
export function ribbon(
  b: Builder,
  path: Ring,
  ys: readonly number[],
  height: number,
  thick: number,
  s: Surface,
  reach: Reach = 'far',
  collide = true,
) {
  const inner = shift(path, -thick);
  for (let i = 0; i < path.length - 1; i++) {
    const p = path[i],
      q = path[i + 1],
      P = inner[i],
      Q = inner[i + 1],
      n = edgeNormal(p, q),
      [y0, y1] = [ys[i], ys[i + 1]];
    b.face(
      [
        [p[0], y0, p[1]],
        [q[0], y1, q[1]],
        [q[0], y1 + height, q[1]],
        [p[0], y0 + height, p[1]],
      ],
      [n[0], 0, n[1]],
      s,
      reach,
    );
    b.face(
      [
        [P[0], y0, P[1]],
        [Q[0], y1, Q[1]],
        [Q[0], y1 + height, Q[1]],
        [P[0], y0 + height, P[1]],
      ],
      [-n[0], 0, -n[1]],
      s,
      reach,
    );
    b.face(
      [
        [p[0], y0 + height, p[1]],
        [q[0], y1 + height, q[1]],
        [Q[0], y1 + height, Q[1]],
        [P[0], y0 + height, P[1]],
      ],
      [0, 1, 0],
      s,
      reach,
    );
    b.face(
      [
        [p[0], y0, p[1]],
        [q[0], y1, q[1]],
        [Q[0], y1, Q[1]],
        [P[0], y0, P[1]],
      ],
      [0, -1, 0],
      s,
      reach,
    );
    if (collide) b.barrier([p, q], Math.min(y0, y1), Math.max(y0, y1) + height);
  }
}

/** A stair that winds round `c`, treads between radii r0 and r1, with a solid balustrade on both sides. */
export function windingStair(
  b: Builder,
  o: {
    c: P2;
    r0: number;
    r1: number;
    a0: number;
    a1: number;
    y0: number;
    y1: number;
    tread: Surface;
    side: Surface;
    wall?: number;
  },
) {
  const n = Math.round((o.y1 - o.y0) / 0.16),
    at = (r: number, k: number): P2 => {
      const a = lerp(o.a0, o.a1, k / n);
      return [o.c[0] + r * Math.cos(a), o.c[1] + r * Math.sin(a)];
    },
    y = (k: number) => lerp(o.y0, o.y1, k / n);
  for (let i = 0; i < n; i++) {
    const ring = [at(o.r0, i), at(o.r1, i), at(o.r1, i + 1), at(o.r0, i + 1)];
    b.prism(ring, y(i + 1) - 0.4, y(i + 1), o.tread, { reach: 'mid', bottom: o.side, collide: false, occlude: false });
    b.floor([at(o.r0, i), at(o.r1, i), at(o.r1, i + 1.05), at(o.r0, i + 1.05)], y(i + 1));
  }
  const ks = Array.from({ length: Math.ceil(n / 3) + 1 }, (_, i) => Math.min(n, i * 3)),
    dir = Math.sign(o.a1 - o.a0);
  for (const [r, out] of [
    [o.r1, 1],
    [o.r0, -1],
  ] as const) {
    const path = ks.map((k) => at(r, k)),
      flip = out * dir > 0,
      p = flip ? path.slice().reverse() : path,
      h = ks.map((k) => y(k) - 0.55);
    ribbon(b, p, flip ? h.slice().reverse() : h, 0.55 + (o.wall ?? 1.15), 0.14, o.side);
  }
}

/** A straight flight on solid cheeks that reach down to `base`, so nothing shows under the treads. */
export function solidFlight(
  b: Builder,
  foot: P2,
  head: P2,
  width: number,
  y0: number,
  y1: number,
  base: number,
  tread: Surface,
  coping: Surface,
) {
  b.stairs(foot, head, width, y0, y1, tread);
  const f = frame(foot, head);
  for (const s of [-1, 1]) {
    const w0 = s * (width / 2 + 0.02),
      w1 = s * (width / 2 + 0.38),
      p = (u: number, o: number, y: number): P3 => [f.at(u, o)[0], y, f.at(u, o)[1]];
    for (const o of [w0, w1])
      quad(b, [p(0, o, base), p(f.L, o, base), p(f.L, o, y1 + 0.35), p(0, o, y0 + 0.35)], null, tread, 'far');
    quad(
      b,
      [p(0, w1, y0 + 0.35), p(f.L, w1, y1 + 0.35), p(f.L, w0, y1 + 0.35), p(0, w0, y0 + 0.35)],
      [0, 1, 0],
      coping,
      'mid',
    );
    b.barrier([f.at(0, w1), f.at(f.L, w1)], base, y1 + 1);
  }
}

/** Tables with stools round them, as in a food court. */
export function tableSet(b: Builder, c: P2, yaw: number, y: number, seats: 4 | 6, seat: Surface, top: Surface) {
  const t: P2 = [Math.cos(yaw), Math.sin(yaw)],
    n: P2 = [-t[1], t[0]],
    L = seats === 4 ? 1.2 : 1.8;
  b.box([c[0], y + 0.72, c[1]], [L, 0.05, 0.75], top, { yaw, reach: 'near' });
  b.box([c[0], y, c[1]], [L * 0.5, 0.72, 0.08], PAL.iron, { yaw, reach: 'near' });
  b.barrier(
    cell({ at: (u, o) => [c[0] + t[0] * u + n[0] * o, c[1] + t[1] * u + n[1] * o] }, -L / 2, L / 2, -0.37, 0.37),
    y,
    y + 0.9,
    true,
  );
  for (let i = 0; i < seats / 2; i++)
    for (const k of [-1, 1]) {
      const u = ((i + 0.5) / (seats / 2) - 0.5) * L,
        p: P2 = [c[0] + t[0] * u + n[0] * k * 0.68, c[1] + t[1] * u + n[1] * k * 0.68];
      b.box([p[0], y, p[1]], [0.07, 0.42, 0.07], PAL.iron, { yaw, reach: 'near' });
      b.box([p[0], y + 0.42, p[1]], [0.36, 0.05, 0.36], seat, { yaw, reach: 'near' });
    }
}

export interface StallLook {
  width: number;
  name: string;
  bg: string;
  fg: string;
}
/** A food stall against a wall. `u` is its middle along the frame; the counter looks along `+o`. */
export function stall(
  b: Builder,
  f: { at: (u: number, o: number) => P2; t: P2; n: P2 },
  u: number,
  o: number,
  y: number,
  v: StallLook,
) {
  const yaw = Math.atan2(f.t[1], f.t[0]),
    w = v.width / 2,
    put = (du: number, out: number, h: number, size: P3, s: Surface, collide = false) => {
      const p = f.at(u + du, o + out);
      b.box([p[0], y + h, p[1]], size, s, { yaw, reach: 'near', collide });
    };
  const bg = surf('sign', v.bg),
    steel = surf('metal', '#aeb3b4');
  put(0, 0.05, 0, [v.width, 3.3, 0.1], surf('interior', '#8f8d88'));
  for (const k of [-w, w]) put(k, 1.5, 0, [0.12, 3.3, 3], PAL.wallIn, true);
  put(0, 2.75, 0, [v.width - 0.1, 0.92, 0.5], bg, true);
  put(0, 2.8, 0.92, [v.width - 0.1, 0.06, 0.75], steel);
  put(-w * 0.35, 2.75, 0.98, [v.width * 0.5, 0.42, 0.4], PAL.railGlass);
  put(0, 2.4, 2.45, [v.width, 0.85, 1.1], bg);
  put(0, 1.4, 3.2, [v.width, 0.1, 2.9], PAL.wallIn);
  for (let i = 0; i < 3; i++)
    put((i - 1) * v.width * 0.3, 0.14, 1.65, [v.width * 0.26, 0.7, 0.05], surf('sign', '#f1ead2'));
  put(0, 0.45, 0, [v.width - 0.4, 0.9, 0.7], steel);
  const h = Math.min(0.42, (v.width - 0.5) / v.name.length / 0.86),
    n = f.n,
    width = v.name.length * h * 0.82,
    p = f.at(u, o + 2.97);
  const along: P2 = [n[1], -n[0]];
  b.text(v.name, {
    at: [p[0] - (along[0] * width) / 2, y + 2.68, p[1] - (along[1] * width) / 2],
    along,
    height: h / 1.38,
    surface: surf('sign', v.fg),
    font: 'helvetiker_bold',
    depth: 0.03,
    reach: 'near',
  });
}

/** Round-cornered ring: a circle or ellipse. */
export function oval(c: P2, rx: number, rz: number, yaw = 0, n = 32): P2[] {
  return clean(
    Array.from({ length: n }, (_, i): P2 => {
      const a = (i / n) * 2 * Math.PI,
        x = rx * Math.cos(a),
        z = rz * Math.sin(a);
      return [c[0] + x * Math.cos(yaw) - z * Math.sin(yaw), c[1] + x * Math.sin(yaw) + z * Math.cos(yaw)];
    }),
  );
}

/** Round columns at even steps along a path. */
export function colonnade(
  b: Builder,
  path: Ring,
  step: number,
  r: number,
  y0: number,
  y1: number,
  s: Surface,
  reach: Reach = 'far',
  closed = false,
) {
  for (const p of resample(path, step, closed)) b.column(p[0], p[1], r, y0, y1, s, reach);
}

/** A person-high free-standing planter with greenery. */
export function planter(b: Builder, ring: Ring, y: number, h: number, s: Surface, size = 1) {
  b.prism(ring, y - 0.4, y + h, s, { reach: 'far', top: surf('hedge', '#5a4a38'), occlude: false });
  b.planting(ring, { size, density: 1.4, y: y + h - 0.05 });
}
