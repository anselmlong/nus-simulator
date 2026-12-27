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
  // University Hall
  granite: surf('concrete', '#d8d9dc'),
  graniteMid: surf('concrete', '#c3c6c9'),
  graniteDark: surf('concrete', '#9fa3a6'),
  uhallGlass: surf('glass', '#9fbab2'),
  uhallGlassDeep: surf('glass', '#4f6d6c'),
  uhallFrame: surf('metal', '#3a4044'),
  uhallSilver: surf('metal', '#c7cacf'),
  uhallDrumCap: surf('metal', '#bfc3c8'),
  uhallSoffit: surf('render', '#1c1f22'),
  uhallCrate: surf('render', '#3b4044'),
  uhallSign: surf('sign', '#4d545b'),
  cobble: surf('paver', '#b0ada9'),
  signDark: surf('sign', '#2e3338'),
  signBronze: surf('sign', '#4a3f34'),
  signWhite: surf('sign', '#f2f3f0'),

  // Spectator Gallery
  bleacher: surf('concrete', '#9c948c'),
  paver: surf('paver', '#968e87'),
  canopyDark: surf('metal', '#4e5556'),
  steel: surf('metal', '#adb2b5'),

  // RVRC (RVA & Ridge View Tower)
  rvaBrick: surf('brick', '#b95c46'),
  rvaBand: surf('render', '#eaeae6'),
  rvaRoof: surf('metal', '#2a2c32'),
  rvaSteel: surf('metal', '#3c4047'),
  rvtCoral: surf('render', '#d59a8c'),
  rvtWhite: surf('render', '#f3efe9'),
  rvtRoof: surf('rooftile', '#b6523f'),
  rvtHood: surf('metal', '#eef0ee'),
  glassDark: surf('glass', '#2d373d'),
  glassTeal: surf('glass', '#466168'),

  // PGPR
  pgprTan: surf('render', '#b79277'),
  pgprCream: surf('render', '#dfd2b6'),
  pgprBayWhite: surf('render', '#e6e8ec'),
  pgprGlass: surf('glass', '#3b4a4d'),
  pgprPergola: surf('metal', '#3e444a'),
  pgprSpaceFrame: surf('metal', '#c6cacd'),
  pgprSkylight: surf('glass', '#b5cfd6'),
  pgprStoneWall: surf('brick', '#bfb38a'),
  pgprStoneBuff: surf('concrete', '#cabf9f'),
  pgprStoneGold: surf('concrete', '#bda77c'),
  pgprStoneBrown: surf('concrete', '#a3906e'),
  pgprSlate: surf('paver', '#8e9688'),
  pgprWater: surf('water', '#3b6a6c'),
  pgprLouvre: surf('louvre', '#a8a79f'),
  pgprPlaster: surf('render', '#e5e2d9'),

  // KEVII & generic
  keviiBrick: surf('brick', '#b05d47'),
  keviiBand: surf('render', '#ece8df'),
  keviiRoof: surf('rooftile', '#ad523e'),
  roofDeck: surf('membrane', '#949794'),
  concretePlinth: surf('concrete', '#9d9b94'),
  whitePanel: surf('render', '#e6e5e0'),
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
): number {
  const L = dist2(a, bPt);
  if (L < 1e-3) return 0;
  const along: P2 = [(a[0] - bPt[0]) / L, (a[1] - bPt[1]) / L];
  const n = edgeNormal(a, bPt);
  const out = o.out ?? 0.12;
  return b.text(str, {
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
  if (L < 1e-3 || u1 - u0 < 0.02 || y1 - y0 < 0.02 || Math.abs(out1 - out0) < 0.02) return;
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

/** Build a clean axis-aligned rectangle in a local (u, v) frame centered at `c`. */
export function localRect(c: P2, u: P2, u0: number, u1: number, v0: number, v1: number): P2[] {
  const v: P2 = [-u[1], u[0]];
  const p = (pu: number, pv: number): P2 => [c[0] + u[0] * pu + v[0] * pv, c[1] + u[1] * pu + v[1] * pv];
  return clean([p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)]);
}

/** Build a clean rectangle in an explicit (origin, u, d) frame. */
export function frameRect(origin: P2, u: P2, d: P2, u0: number, u1: number, d0: number, d1: number): P2[] {
  const p = (pu: number, pd: number): P2 => [
    origin[0] + u[0] * pu + d[0] * pd,
    origin[1] + u[1] * pu + d[1] * pd,
  ];
  return clean([p(u0, d0), p(u1, d0), p(u1, d1), p(u0, d1)]);
}

/** Point in an explicit (origin, u, d) frame. */
export function framePt(origin: P2, u: P2, d: P2, pu: number, pd: number): P2 {
  return [origin[0] + u[0] * pu + d[0] * pd, origin[1] + u[1] * pu + d[1] * pd];
}

/** Regular polygon circle ring. */
export function circleRing(cx: number, cz: number, r: number, segs = 24): P2[] {
  const pts: P2[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  return clean(pts);
}

/** Draw an inclined rectangular-section strut between two 3D points. */
export function strut(b: Builder, p0: P3, p1: P3, w: number, d: number, s: Surface, reach: Reach = 'mid') {
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  const dz = p1[2] - p0[2];
  const L = Math.hypot(dx, dy, dz);
  if (L < 1e-3) return;
  const ax: P3 = [dx / L, dy / L, dz / L];
  const ref: P3 = Math.abs(ax[1]) < 0.92 ? [0, 1, 0] : [1, 0, 0];
  const uRaw: P3 = [
    ax[1] * ref[2] - ax[2] * ref[1],
    ax[2] * ref[0] - ax[0] * ref[2],
    ax[0] * ref[1] - ax[1] * ref[0],
  ];
  const uL = Math.hypot(...uRaw) || 1;
  const u: P3 = [uRaw[0] / uL, uRaw[1] / uL, uRaw[2] / uL];
  const v: P3 = [ax[1] * u[2] - ax[2] * u[1], ax[2] * u[0] - ax[0] * u[2], ax[0] * u[1] - ax[1] * u[0]];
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

/** Draw a 3- or 4-vertex face with automatic winding check so it is never back-face culled against normal `n`. */
export function orientedFace(b: Builder, pts: readonly P3[], n: P3, s: Surface, reach: Reach = 'always') {
  const a = pts[0],
    c = pts[1],
    d = pts[2];
  const ux = c[0] - a[0],
    uy = c[1] - a[1],
    uz = c[2] - a[2];
  const vx = d[0] - a[0],
    vy = d[1] - a[1],
    vz = d[2] - a[2];
  const cx = uy * vz - uz * vy,
    cy = uz * vx - ux * vz,
    cz = ux * vy - uy * vx;
  const ordered = cx * n[0] + cy * n[1] + cz * n[2] < 0 ? pts.slice().reverse() : pts;
  b.face(ordered, n, s, reach);
}

/** Clip a convex or simple polygon against half-plane (p - pt) . n >= 0. */
export function clipHalfPlane(poly: Ring, pt: P2, n: P2): P2[] {
  const out: P2[] = [];
  const k = poly.length;
  if (k < 3) return [];
  const dot = (p: P2) => (p[0] - pt[0]) * n[0] + (p[1] - pt[1]) * n[1];
  for (let i = 0; i < k; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % k];
    const da = dot(a);
    const db = dot(b);
    if (da >= 0) out.push(a);
    if ((da >= 0) !== (db >= 0)) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out.length >= 3 ? clean(out, 0.02) : [];
}
