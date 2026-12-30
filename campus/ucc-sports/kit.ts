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
  // UCC & NUS Museum
  travertine: surf('render', '#CBB4A5'),
  travertineDark: surf('render', '#A68E80'),
  uccConcrete: surf('concrete', '#C6C4C2'),
  uccWestWall: surf('render', '#D4D7DC'),
  uccGlass: surf('glass', '#6F8280'),
  uccParapetGlass: surf('glass', '#B4C6C4'),
  uccBronzeRail: surf('metal', '#B8AB98'),
  uccCol: surf('render', '#C6CFCA'),
  uccCream: surf('render', '#DFD3BE'),
  uccCanopyGlass: surf('glass', '#9AB4B2'),
  uccSignBrown: surf('metal', '#6B5343'),
  uccSignLetter: surf('sign', '#DCDAD6'),
  goldBronze: surf('metal', '#BA9C52'),
  granite: surf('concrete', '#8E9193'),
  brickPath: surf('paver', '#9B5B4E'),
  museumStone: surf('concrete', '#745A42'),
  museumStoneLight: surf('concrete', '#87694c'),
  museumStoneDark: surf('concrete', '#634C37'),
  museumShade: surf('render', '#B4B3AE'),
  boardPost: surf('timber', '#5E4632'),
  uccBayGlass: surf('glass', '#8FA9A4'),
  uccMullion: surf('metal', '#8D9691'),
  museumRender: surf('render', '#E0DFDA'),
  museumSign: surf('sign', '#363437'),
  foyerFloor: surf('paver', '#D2C4B2'),
  foyerCarpet: surf('membrane', '#686A6E'),

  // YST Conservatory
  ystWhite: surf('render', '#EFEBE8'),
  ystCream: surf('render', '#D8D2C9'),
  ystStrut: surf('render', '#CFC9C0'),
  ystGlass: surf('glass', '#5B7482'),
  ystSoffit: surf('louvre', '#45484C'),
  ystDeck: surf('timber', '#9E8C8E'),
  ystStone: surf('paver', '#C4C1BB'),
  ystSignBg: surf('concrete', '#505356'),
  ystSignFg: surf('sign', '#ECEEEB'),
  ystBand: surf('render', '#B9A999'),
  ystBlockRoof: surf('concrete', '#827F7A'),
  ystWestStone: surf('concrete', '#B59E92'),

  // LKCNHM
  rockDark: surf('concrete', '#50535a'),
  rockMid: surf('concrete', '#5b5f67'),
  rockFacet: surf('concrete', '#6b6f77'),
  rockSouth: surf('concrete', '#565a61'),
  terracotta: surf('render', '#9A5B47'),
  terracottaDark: surf('render', '#7D4738'),
  podiumWhite: surf('render', '#E6E5E0'),
  planterBrown: surf('concrete', '#8D7E6E'),
  annexeGrey: surf('concrete', '#939596'),
  ribWall: surf('concrete', '#595B5D'),
  canopyWhite: surf('render', '#E8E6E0'),
  signSlate: surf('concrete', '#3E4246'),
  hexPlanter: surf('concrete', '#6E7275'),
  lavaRock: surf('concrete', '#6C4339'),

  // MPSH 1-6
  mpshBrick: surf('brick', '#844B3C'),
  mpshBrickDark: surf('brick', '#683C31'),
  mpshCream: surf('render', '#D8D1C2'),
  mpshPanel: surf('render', '#C7C0B0'),
  mpshWindow: surf('glass', '#3D3733'),
  mpshGlassBlock: surf('glass', '#9BA8A6'),
  mpshPorch: surf('metal', '#54575A'),
  mpshPorchBeam: surf('render', '#D1CABA'),
  mpshPave: surf('paver', '#87634C'),
  mpshDoor: surf('metal', '#8E5E55'),

  // USC & Pools
  uscConcrete: surf('concrete', '#D2D0CA'),
  uscDark: surf('concrete', '#4E5359'),
  uscGlass: surf('glass', '#5B7886'),
  uscYellow: surf('paint', '#D69736'),
  uscCeiling: surf('metal', '#99B8CC'),
  poolWater: surf('water', '#2AB8DA'),
  poolLane: surf('paint', '#F0F6F8'),
  poolOrange: surf('paint', '#D86428'),
  poolCoping: surf('concrete', '#E0DED8'),
  poolDeck: surf('paver', '#C5C2B9'),
  solar: surf('solar', '#293542'),

  // Shared
  railDark: surf('metal', '#2F3337'),
  steel: surf('metal', '#A2A8AD'),
  whiteMetal: surf('metal', '#DFE2E4'),
  asphalt: surf('membrane', '#55575A'),
  roofDeck: surf('membrane', '#989A96'),
  foliage: surf('hedge', '#446535'),
  foliageDark: surf('hedge', '#36522B'),
  signDark: surf('sign', '#2E3135'),
  signWhite: surf('sign', '#F0F2F0'),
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

export function framePt(origin: P2, u: P2, v: P2, du: number, dv: number): P2 {
  return [origin[0] + u[0] * du + v[0] * dv, origin[1] + u[1] * du + v[1] * dv];
}

export function frameRect(origin: P2, u: P2, v: P2, u0: number, u1: number, v0: number, v1: number): P2[] {
  return clean([
    framePt(origin, u, v, u0, v0),
    framePt(origin, u, v, u1, v0),
    framePt(origin, u, v, u1, v1),
    framePt(origin, u, v, u0, v1),
  ]);
}

export function facing(a: P2, b: P2, nx: number, nz: number, minDot = 0.5): boolean {
  const n = edgeNormal(a, b);
  return n[0] * nx + n[1] * nz >= minDot;
}

export function outwardEdge(p0: P2, p1: P2, wantNx: number, wantNz: number): [P2, P2] {
  const n = edgeNormal(p0, p1);
  return n[0] * wantNx + n[1] * wantNz >= 0 ? [p0, p1] : [p1, p0];
}

/**
 * Raised 3D lettering on outward-facing wall edge a -> b (edgeNormal(a, b) points outward).
 * Standing outside looking at the wall, `b` is on the left and `a` is on the right.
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
  const out = o.out ?? 0.1;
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

/** Box protruding from wall edge a -> b, covering u0..u1 along edge and out0..out1 along outward normal. */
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

/** Inclined rectangular-section strut between two 3D points. */
export function strut(b: Builder, p0: P3, p1: P3, w: number, d: number, s: Surface, reach: Reach = 'mid') {
  const dx = p1[0] - p0[0],
    dy = p1[1] - p0[1],
    dz = p1[2] - p0[2];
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
  const hw = w / 2,
    hd = d / 2;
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

/** Inclined cylindrical strut between two 3D points. */
export function roundStrut(
  b: Builder,
  p0: P3,
  p1: P3,
  r: number,
  s: Surface,
  segs = 10,
  reach: Reach = 'mid',
) {
  const dx = p1[0] - p0[0],
    dy = p1[1] - p0[1],
    dz = p1[2] - p0[2];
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
  const ringPt = (base: P3, ang: number): P3 => {
    const ca = Math.cos(ang) * r,
      sa = Math.sin(ang) * r;
    return [base[0] + u[0] * ca + v[0] * sa, base[1] + u[1] * ca + v[1] * sa, base[2] + u[2] * ca + v[2] * sa];
  };
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const am = (a0 + a1) / 2;
    const n: P3 = [
      u[0] * Math.cos(am) + v[0] * Math.sin(am),
      u[1] * Math.cos(am) + v[1] * Math.sin(am),
      u[2] * Math.cos(am) + v[2] * Math.sin(am),
    ];
    b.face([ringPt(p0, a0), ringPt(p0, a1), ringPt(p1, a1), ringPt(p1, a0)], n, s, reach);
  }
}

/** Flat quad or tri in 3D space with automatic unit normal oriented toward `outHint` if provided. */
export function polyFace(b: Builder, pts: readonly P3[], s: Surface, outHint?: P3, reach: Reach = 'always') {
  const a = pts[0],
    c = pts[1],
    d = pts[2];
  const ux = c[0] - a[0],
    uy = c[1] - a[1],
    uz = c[2] - a[2];
  const vx = d[0] - a[0],
    vy = d[1] - a[1],
    vz = d[2] - a[2];
  let nx = uy * vz - uz * vy,
    ny = uz * vx - ux * vz,
    nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz);
  if (len < 1e-6) return;
  nx /= len;
  ny /= len;
  nz /= len;
  if (outHint && nx * outHint[0] + ny * outHint[1] + nz * outHint[2] < 0) {
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }
  b.face(pts, [nx, ny, nz], s, reach);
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
  // Orient side fascia normals outward from centroid
  const cx = (pts[0][0] + pts[1][0] + pts[2][0] + pts[3][0]) / 4;
  const cz = (pts[0][1] + pts[1][1] + pts[2][1] + pts[3][1]) / 4;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    let en = edgeNormal(pts[i], pts[j]);
    const mx = (pts[i][0] + pts[j][0]) / 2 - cx;
    const mz = (pts[i][1] + pts[j][1]) / 2 - cz;
    if (en[0] * mx + en[1] * mz < 0) en = [-en[0], -en[1]];
    b.face([bot[i], bot[j], top[j], top[i]], [en[0], 0, en[1]], edgeSurf, reach);
  }
}

export function circleRing(cx: number, cz: number, r: number, segs = 16): P2[] {
  const pts: P2[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  return clean(pts);
}

export function polyRing(cx: number, cz: number, r: number, sides = 6, rot = 0): P2[] {
  const pts: P2[] = [];
  for (let i = 0; i < sides; i++) {
    const a = rot + (i / sides) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  return clean(pts);
}
