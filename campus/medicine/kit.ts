import {
  clean,
  dist2,
  edgeNormal,
  lerp,
  surf,
  type Builder,
  type P2,
  type P3,
  type Reach,
  type Ring,
  type Site,
  type Surface,
} from '../../bake/builder.ts';

export const PAL = {
  whitePanel: surf('render', '#e6eaee'),
  offWhite: surf('render', '#dcded9'),
  warmStone: surf('concrete', '#b4aeaa'),
  limestone: surf('concrete', '#c2beb8'),
  paleMint: surf('render', '#c9d0cb'),
  lightGrey: surf('concrete', '#cfd2d4'),
  midGrey: surf('concrete', '#7c848c'),
  darkGrey: surf('metal', '#3a4046'),
  granite: surf('concrete', '#b9bab6'),
  paver: surf('paver', '#b3b2ac'),
  silver: surf('metal', '#d4d8dc'),
  louvreGrey: surf('louvre', '#7c848c'),
  louvreDark: surf('louvre', '#3b3937'),
  louvreBeige: surf('louvre', '#c2bea8'),
  terracotta: surf('louvre', '#8a4e3c'),
  timberLouvre: surf('timber', '#8a6650'),
  glassBlue: surf('glass', '#46627c'),
  glassSky: surf('glass', '#668db5'),
  glassTeal: surf('glass', '#6f9192'),
  glassDeep: surf('glass', '#1d3a52'),
  glassDark: surf('glass', '#232c36'),
  glassClear: surf('glass', '#7b9296'),
  spandrelDark: surf('glass', '#2c3944'),
  spandrelGrey: surf('metal', '#8e979e'),
  soffitLight: surf('render', '#c6c9cc'),
  soffitDark: surf('metal', '#4e545c'),
  roofDeck: surf('membrane', '#8c908e'),
  roofGreen: surf('hedge', '#5e6e51'),
  nuhRed: surf('paint', '#8f1f2b'),
  mrtRed: surf('paint', '#b82534'),
  nuhBlue: surf('sign', '#24528a'),
  nuhBlueLight: surf('sign', '#4b86c4'),
  nusOrange: surf('paint', '#d4602c'),
  mrtTeal: surf('sign', '#1b4a5e'),
  mrtYellow: surf('sign', '#e5b82e'),
  mrtOrange: surf('sign', '#df6d27'),
  signWhite: surf('sign', '#f2f4f5'),
  signDark: surf('sign', '#33383e'),
  signSilver: surf('metal', '#c8ccd0'),
  tealPipe: surf('metal', '#4e7a72'),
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

/** Outward normal dot check for choosing facade treatment by compass direction. */
export function facing(a: P2, b: P2, nx: number, nz: number, minDot = 0.5): boolean {
  const n = edgeNormal(a, b);
  return n[0] * nx + n[1] * nz >= minDot;
}

/** Order two endpoints so that edgeNormal(a, b) points toward (wantNx, wantNz). */
export function outwardEdge(p0: P2, p1: P2, wantNx: number, wantNz: number): [P2, P2] {
  const n = edgeNormal(p0, p1);
  return n[0] * wantNx + n[1] * wantNz >= 0 ? [p0, p1] : [p1, p0];
}

/**
 * Place 3D lettering on an outward-facing wall edge a -> b (where edgeNormal(a, b) points outward).
 * Standing outside facing the wall, `b` is on the left and `a` is on the right, so `fromLeft` is
 * measured in metres from `b` toward `a`.
 */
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
  const out = o.out ?? 0.12;
  b.text(str, {
    at: [bPt[0] + along[0] * o.fromLeft + n[0] * out, o.y, bPt[1] + along[1] * o.fromLeft + n[1] * out],
    along,
    height: o.height,
    surface: o.surface,
    font: o.font ?? 'helvetiker_bold',
    spacing: o.spacing,
    depth: o.depth,
    reach: o.reach ?? 'mid',
  });
}

/** Draw a quad box standing out from a wall segment a -> b, from u0..u1 along the edge and out0..out1 along normal. */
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
  if (L < 1e-3 || u1 - u0 < 1e-3 || y1 - y0 < 1e-3) return;
  const t: P2 = [(bPt[0] - a[0]) / L, (bPt[1] - a[1]) / L];
  const n = edgeNormal(a, bPt);
  const pt = (u: number, o: number): P2 => [a[0] + t[0] * u + n[0] * o, a[1] + t[1] * u + n[1] * o];
  b.prism([pt(u0, out0), pt(u1, out0), pt(u1, out1), pt(u0, out1)], y0, y1, s, {
    reach,
    collide,
    bottom: s,
    occlude: false,
  });
}

/** Horizontal louvre blades along a wall segment. Keeps triangles lean by capping blade count and setting reach. */
export function horizLouvres(
  b: Builder,
  a: P2,
  bPt: P2,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  o: { step: number; thick: number; depth: number; out?: number; surface: Surface; reach?: Reach },
) {
  const out = o.out ?? 0.04;
  const reach = o.reach ?? 'near';
  const count = Math.max(1, Math.floor((y1 - y0) / o.step));
  const dy = (y1 - y0) / count;
  for (let i = 0; i < count; i++) {
    const y = y0 + i * dy;
    wallBox(b, a, bPt, u0, u1, y, y + o.thick, out, out + o.depth, o.surface, reach);
  }
}

/** Vertical fins along a wall segment. */
export function vertFins(
  b: Builder,
  a: P2,
  bPt: P2,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  o: { spacing: number; width: number; depth: number; out?: number; surface: Surface; reach?: Reach },
) {
  const out = o.out ?? 0.02;
  const reach = o.reach ?? 'mid';
  const span = u1 - u0;
  if (span < 0.2) return;
  const n = Math.max(1, Math.round(span / o.spacing));
  const step = span / n;
  const hw = o.width / 2;
  for (let i = 0; i <= n; i++) {
    const u = u0 + i * step;
    wallBox(b, a, bPt, u - hw, u + hw, y0, y1, out, out + o.depth, o.surface, reach);
  }
}

/** Draw an inclined rectangular-section strut between two 3D points. */
export function strut(b: Builder, p0: P3, p1: P3, w: number, d: number, s: Surface, reach: Reach = 'mid') {
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  const dz = p1[2] - p0[2];
  const L = Math.hypot(dx, dy, dz);
  if (L < 1e-3) return;
  const ax: P3 = [dx / L, dy / L, dz / L];
  // Build two axes perpendicular to ax
  const ref: P3 = Math.abs(ax[1]) < 0.92 ? [0, 1, 0] : [1, 0, 0];
  const uRaw: P3 = [
    ax[1] * ref[2] - ax[2] * ref[1],
    ax[2] * ref[0] - ax[0] * ref[2],
    ax[0] * ref[1] - ax[1] * ref[0],
  ];
  const uL = Math.hypot(...uRaw) || 1;
  const u: P3 = [uRaw[0] / uL, uRaw[1] / uL, uRaw[2] / uL];
  const v: P3 = [
    ax[1] * u[2] - ax[2] * u[1],
    ax[2] * u[0] - ax[0] * u[2],
    ax[0] * u[1] - ax[1] * u[0],
  ];
  const hw = w / 2;
  const hd = d / 2;
  const corner = (base: P3, su: number, sv: number): P3 => [
    base[0] + u[0] * su * hw + v[0] * sv * hd,
    base[1] + u[1] * su * hw + v[1] * sv * hd,
    base[2] + u[2] * su * hw + v[2] * sv * hd,
  ];
  const a0 = corner(p0, -1, -1),
    a1 = corner(p0, 1, -1),
    a2 = corner(p0, 1, 1),
    a3 = corner(p0, -1, 1);
  const b0 = corner(p1, -1, -1),
    b1 = corner(p1, 1, -1),
    b2 = corner(p1, 1, 1),
    b3 = corner(p1, -1, 1);
  b.face([a0, a1, b1, b0], [-v[0], -v[1], -v[2]], s, reach);
  b.face([a1, a2, b2, b1], u, s, reach);
  b.face([a2, a3, b3, b2], v, s, reach);
  b.face([a3, a0, b0, b3], [-u[0], -u[1], -u[2]], s, reach);
}

/** Sloped flat roof slab over a 4-corner ring (corners [0,1,2,3] with per-vertex top heights and uniform thickness). */
export function slopedSlab(
  b: Builder,
  pts: readonly [P2, P2, P2, P2],
  ys: readonly [number, number, number, number],
  thick: number,
  topSurf: Surface,
  botSurf: Surface,
  edgeSurf: Surface,
  reach: Reach = 'always',
) {
  const top: P3[] = pts.map((p, i) => [p[0], ys[i], p[1]]);
  const bot: P3[] = pts.map((p, i) => [p[0], ys[i] - thick, p[1]]);
  const ux = top[1][0] - top[0][0],
    uy = top[1][1] - top[0][1],
    uz = top[1][2] - top[0][2];
  const vx = top[3][0] - top[0][0],
    vy = top[3][1] - top[0][1],
    vz = top[3][2] - top[0][2];
  let nx = uy * vz - uz * vy,
    ny = uz * vx - ux * vz,
    nz = ux * vy - uy * vx;
  const nL = Math.hypot(nx, ny, nz) || 1;
  if (ny < 0) {
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }
  const N: P3 = [nx / nL, ny / nL, nz / nL];
  b.face([top[0], top[1], top[2], top[3]], N, topSurf, reach);
  b.face([bot[3], bot[2], bot[1], bot[0]], [-N[0], -N[1], -N[2]], botSurf, reach);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const en = edgeNormal(pts[i], pts[j]);
    b.face([bot[i], bot[j], top[j], top[i]], [en[0], 0, en[1]], edgeSurf, reach);
  }
}

/** Rounded-lobe NUH cross emblem placed on a wall face (`at` is centre of cross, `along` is reading direction). */
export function nuhCross(b: Builder, at: P3, along: P2, size: number, reach: Reach = 'far') {
  const L = Math.hypot(along[0], along[1]) || 1;
  const t: P2 = [along[0] / L, along[1] / L];
  const n: P2 = [-t[1], t[0]];
  const put = (du: number, dy: number, w: number, h: number, s: Surface) => {
    const p = (u: number, o: number): P2 => [at[0] + t[0] * u + n[0] * o, at[2] + t[1] * u + n[1] * o];
    b.prism(
      [p(du - w / 2, 0.02), p(du + w / 2, 0.02), p(du + w / 2, 0.22), p(du - w / 2, 0.22)],
      at[1] + dy - h / 2,
      at[1] + dy + h / 2,
      s,
      { reach, collide: false, occlude: false, bottom: s },
    );
  };
  const arm = size * 0.34;
  // Horizontal bar & lower vertical bar in NUH corporate blue
  put(0, -size * 0.03, size, arm, PAL.nuhBlue);
  put(0, -size * 0.24, arm, size * 0.52, PAL.nuhBlue);
  // Top lobe in lighter NUH blue
  put(0, size * 0.28, arm * 0.96, size * 0.36, PAL.nuhBlueLight);
}

/** Build a clean axis-aligned rectangle in a local (u, v) frame centered at `c`. */
export function localRect(c: P2, u: P2, u0: number, u1: number, v0: number, v1: number): P2[] {
  const v: P2 = [-u[1], u[0]];
  const p = (pu: number, pv: number): P2 => [c[0] + u[0] * pu + v[0] * pv, c[1] + u[1] * pu + v[1] * pv];
  return clean([p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)]);
}

/** Build a curved cylindrical drum ring (for DSO @ Kent Ridge). */
export function circleRing(cx: number, cz: number, r: number, segs = 20): P2[] {
  const pts: P2[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  return clean(pts);
}
