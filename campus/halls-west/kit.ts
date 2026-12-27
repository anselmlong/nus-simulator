import {
  area,
  clean,
  clamp,
  dist2,
  edgeNormal,
  lerp,
  obb,
  offset,
  surf,
  type Builder,
  type P2,
  type P3,
  type Reach,
  type Ring,
  type Site,
  type Surface,
} from '../../bake/builder.ts';

/**
 * Shared palette and geometry helpers for the western residential halls
 * (Raffles Hall, Kuok Foundation House, Eusoff Hall, Temasek Hall, Kent Ridge Hall, Sheares Hall).
 * Hex values are daylight-sampled from docs/sources/halls.md reference photos.
 */
export const PAL = {
  // Bricks & masonry
  rafflesBrick: surf('brick', '#b05a4a'),
  rafflesBrickDark: surf('paint', '#a84f5c'),
  eusoffBrick: surf('brick', '#b35c44'),
  creamRender: surf('render', '#e6dfce'),
  creamBright: surf('render', '#f2efe8'),
  temasekCream: surf('render', '#ddd3c1'),
  temasekShadow: surf('render', '#c4b8a5'),
  krhOchre: surf('render', '#b38a4b'),
  krhCream: surf('render', '#cbc5b2'),
  kuokWhite: surf('render', '#f3f1ed'),
  kuokRose: surf('render', '#b88c94'),
  kuokHood: surf('render', '#e2c0b8'),
  shearesWall: surf('render', '#dfd8ca'),
  shearesAccent: surf('render', '#c96b4b'),

  // Concrete, soffits & paving
  whiteConcrete: surf('render', '#f0eee8'),
  canopyWhite: surf('render', '#e4e3de'),
  soffitLight: surf('render', '#d2cfc7'),
  soffitWarm: surf('render', '#c5beb2'),
  plinthConcrete: surf('concrete', '#9c9992'),
  curbWhite: surf('concrete', '#e5e4df'),
  curbBlack: surf('concrete', '#2e3134'),
  redPaver: surf('paver', '#8c4940'),
  quarryTile: surf('paver', '#843f35'),
  greyPaver: surf('paver', '#a6a49e'),

  // Roofs & fascias
  terracottaBright: surf('rooftile', '#cf6d4f'),
  terracottaMid: surf('rooftile', '#b95542'),
  terracottaDark: surf('rooftile', '#945245'),
  eusoffFascia: surf('paint', '#8e2428'),
  flatDeck: surf('membrane', '#959793'),

  // Metals, railings & glazing
  glassDark: surf('glass', '#232b2f'),
  glassGreen: surf('glass', '#39554e'),
  glassWarm: surf('glass', '#4a5458'),
  glassClerestory: surf('glass', '#7d8e8c'),
  glassSkylight: surf('glass', '#8ea3a6'),
  glassBlock: surf('glass', '#92a0a0'),
  mullionWhite: surf('metal', '#dfe2e0'),
  mullionDark: surf('metal', '#34393b'),
  mullionGreen: surf('metal', '#2d463f'),
  steelGrey: surf('metal', '#8a9190'),
  steelLight: surf('metal', '#c7ccce'),
  steelBright: surf('metal', '#dde1e3'),
  tealRail: surf('metal', '#1f7b62'),
  tealLouvre: surf('louvre', '#23705c'),
  louvreGrey: surf('louvre', '#7c8284'),
  timberWarm: surf('timber', '#96663c'),
  timberDark: surf('timber', '#543528'),

  // Signage & accents
  signCharcoal: surf('sign', '#2e3234'),
  signNavy: surf('sign', '#1c3454'),
  signForest: surf('sign', '#295740'),
  signWhite: surf('sign', '#f2f2ee'),
  nusOrange: surf('paint', '#e07b28'),
  nusBlue: surf('paint', '#24528a'),
  fireRed: surf('paint', '#b82825'),
  barrierOrange: surf('paint', '#dd5b24'),
  bannerGreen: surf('paint', '#1e4a3b'),
  flagRed: surf('paint', '#c82832'),
  flagWhite: surf('paint', '#f0f0ec'),
  flagGold: surf('paint', '#d88c28'),
} as const;

export function groundRange(site: Site, ring: Ring): { min: number; max: number; mid: number } {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    for (const t of [0, 0.5]) {
      const y = site.ground(lerp(a[0], b[0], t), lerp(a[1], b[1], t));
      if (y < min) min = y;
      if (y > max) max = y;
    }
  }
  return { min, max, mid: (min + max) / 2 };
}

/** Order two endpoints so edgeNormal(a, b) points toward (wantNx, wantNz). */
export function outwardEdge(p0: P2, p1: P2, wantNx: number, wantNz: number): [P2, P2] {
  const n = edgeNormal(p0, p1);
  return n[0] * wantNx + n[1] * wantNz >= 0 ? [p0, p1] : [p1, p0];
}

/** Local axis-aligned rectangle in frame (c, u, v = [-u.z, u.x]). */
export function localRect(c: P2, u: P2, u0: number, u1: number, v0: number, v1: number): P2[] {
  const v: P2 = [-u[1], u[0]];
  const p = (pu: number, pv: number): P2 => [c[0] + u[0] * pu + v[0] * pv, c[1] + u[1] * pu + v[1] * pv];
  return clean([p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)]);
}

/** Local rectangle using explicit orthogonal axes (u, v) — eliminates handedness sign flips. */
export function frameRect(c: P2, u: P2, v: P2, u0: number, u1: number, v0: number, v1: number): P2[] {
  const p = (pu: number, pv: number): P2 => [c[0] + u[0] * pu + v[0] * pv, c[1] + u[1] * pu + v[1] * pv];
  return clean([p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)]);
}

/** Circle ring for round planters, columns or sculptures. */
export function circleRing(cx: number, cz: number, r: number, segs = 16): P2[] {
  const pts: P2[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  return clean(pts);
}

/**
 * Place 3D lettering on an outward-facing wall edge a -> b (edgeNormal(a, b) points outward).
 * Standing outside facing the wall, b is on the left and a is on the right, so fromLeft runs b -> a.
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
  const out = o.out ?? 0.08;
  b.text(str, {
    at: [bPt[0] + along[0] * o.fromLeft + n[0] * out, o.y, bPt[1] + along[1] * o.fromLeft + n[1] * out],
    along,
    height: o.height,
    surface: o.surface,
    font: o.font ?? 'helvetiker_bold',
    spacing: o.spacing,
    depth: o.depth ?? 0.07,
    reach: o.reach ?? 'mid',
  });
}

/** Draw a quad prism standing out from wall segment a -> b. Enforces >= 6 cm thickness so prisms never collapse. */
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

/** Inclined rectangular-section beam/strut between two 3D points. */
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

/** Sloped roof plane slab over 4 corners with per-vertex top heights and uniform thickness. */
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

/**
 * Gabled or hipped pitched roof over a rectangular (u, v) footprint centered at c.
 * Ridge runs along u (length 2*hu), slopes fall along +-v (width 2*hv).
 */
export function pitchedRectRoof(
  b: Builder,
  c: P2,
  u: P2,
  hu: number,
  hv: number,
  yEave: number,
  rise: number,
  o: {
    tile: Surface;
    gableWall?: Surface;
    fascia?: Surface;
    soffit?: Surface;
    hip?: boolean;
    overhang?: number;
    fasciaH?: number;
    reach?: Reach;
  },
) {
  const over = o.overhang ?? 0.7;
  const HU = hu + over;
  const HV = hv + over;
  const inset = o.hip ? Math.min(HU * 0.85, HV * 0.95) : 0;
  const reach = o.reach ?? 'always';
  const v: P2 = [-u[1], u[0]];
  const P = (pu: number, pv: number, h: number): P3 => [
    c[0] + u[0] * pu + v[0] * pv,
    yEave + h,
    c[1] + u[1] * pu + v[1] * pv,
  ];
  const N = (nu: number, ny: number, nv: number): P3 => {
    const l = Math.hypot(nu, ny, nv) || 1;
    return [(u[0] * nu + v[0] * nv) / l, ny / l, (u[1] * nu + v[1] * nv) / l];
  };
  const soffit = o.soffit ?? PAL.soffitLight;
  const fascia = o.fascia ?? PAL.whiteConcrete;
  const fH = o.fasciaH ?? 0.24;

  // Two main roof slopes
  b.face([P(-HU, -HV, 0), P(HU, -HV, 0), P(HU - inset, 0, rise), P(-HU + inset, 0, rise)], N(0, HV, -rise), o.tile, reach);
  b.face([P(HU, HV, 0), P(-HU, HV, 0), P(-HU + inset, 0, rise), P(HU - inset, 0, rise)], N(0, HV, rise), o.tile, reach);

  // End triangles (hipped tile slopes or vertical gable walls)
  const endSurf = o.hip ? o.tile : (o.gableWall ?? PAL.creamRender);
  for (const s of [-1, 1]) {
    const pA = P(s * HU, -HV, 0);
    const pB = P(s * HU, HV, 0);
    const pC = P(s * (HU - inset), 0, rise);
    const nEnd = o.hip ? N(s * rise, inset || 1, 0) : N(s, 0, 0);
    b.face(s > 0 ? [pA, pB, pC] : [pB, pA, pC], nEnd, endSurf, reach);
    if (!o.hip) {
      // Gable-end rake bargeboards
      strut(b, pA, pC, 0.14, fH, fascia, 'mid');
      strut(b, pB, pC, 0.14, fH, fascia, 'mid');
    }
  }

  // Eave fascia & soffit box
  const eaveRing = localRect(c, u, -HU, HU, -HV, HV);
  b.prism(eaveRing, yEave - fH, yEave, fascia, {
    top: false,
    bottom: soffit,
    collide: false,
    occlude: false,
    reach,
  });
}

function isSelfIntersecting(r: Ring): boolean {
  const n = r.length;
  const ccw = (a: P2, b: P2, c: P2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let i = 0; i < n; i++) {
    const a = r[i],
      b = r[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = r[j],
        d = r[(j + 1) % n];
      const d1 = ccw(a, b, c),
        d2 = ccw(a, b, d),
        d3 = ccw(c, d, a),
        d4 = ccw(c, d, b);
      if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
    }
  }
  return false;
}

/**
 * Watertight hipped/gabled tiled roof over any rectangular or concave L/U/T polygon.
 * Rectangular footprints get a full pitched gable roof; concave footprints get a smooth
 * mitered sloped hip skirt via b.sweep() with a self-intersection-safe ridge inset.
 */
export function polyTiledRoof(
  b: Builder,
  ring0: Ring,
  yEave: number,
  o: {
    tile: Surface;
    fascia?: Surface;
    soffit?: Surface;
    pitch?: number;
    maxRise?: number;
    overhang?: number;
    fasciaH?: number;
  },
) {
  const ring = clean(ring0);
  if (ring.length < 3) return;
  const ob = obb(ring);
  const fillRatio = Math.abs(area(ring)) / Math.max(1, 4 * ob.hu * ob.hv);
  const pitch = o.pitch ?? 0.42;
  const rise = clamp(ob.hv * pitch, 1.8, o.maxRise ?? 4.2);

  if (fillRatio > 0.8) {
    pitchedRectRoof(b, ob.c, ob.u, ob.hu, ob.hv, yEave, rise, {
      tile: o.tile,
      fascia: o.fascia,
      soffit: o.soffit,
      hip: false,
      overhang: o.overhang ?? 0.65,
      fasciaH: o.fasciaH ?? 0.28,
    });
    return;
  }

  // Safe outward eave overhang
  let useRing = ring;
  for (const ov of [o.overhang ?? 0.5, 0.25, 0]) {
    if (ov === 0) break;
    const cand = clean(offset(ring, ov, 1.5), 0.12);
    if (cand.length >= 3 && Math.abs(area(cand)) > Math.abs(area(ring)) * 0.9 && !isSelfIntersecting(cand)) {
      useRing = cand;
      break;
    }
  }
  const fH = o.fasciaH ?? 0.3;
  b.prism(useRing, yEave - fH, yEave, o.fascia ?? PAL.whiteConcrete, {
    top: o.tile,
    bottom: o.soffit ?? PAL.soffitLight,
    collide: false,
    occlude: false,
  });

  // Smooth sloped hip roof skirt via b.sweep() at the largest non-self-intersecting inset
  const targetInset = clamp(rise / Math.max(0.32, pitch), 3.0, Math.min(ob.hu, ob.hv) * 0.62);
  let swept = false;
  for (const frac of [1.0, 0.78, 0.6, 0.44, 0.3, 0.18]) {
    const ins = targetInset * frac;
    if (ins < 0.8) continue;
    const inner = clean(offset(useRing, -ins, 1.4), 0.15);
    if (inner.length >= 3 && Math.abs(area(inner)) > 16 && !isSelfIntersecting(inner)) {
      const hSlope = clamp(ins * pitch * 1.15, 1.2, rise);
      b.sweep(
        useRing,
        [
          [0, yEave],
          [-ins, yEave + hSlope],
        ],
        o.tile,
        'always',
      );
      b.prism(inner, yEave + hSlope - 0.14, yEave + hSlope, o.tile, {
        collide: false,
        occlude: false,
        reach: 'always',
      });
      swept = true;
      break;
    }
  }
  if (!swept) {
    // Fallback for ultra-thin rings: single clean pitched cap over inner safe ring
    b.prism(useRing, yEave, yEave + 1.2, o.tile, { collide: false, occlude: false, reach: 'always' });
  }
}

/** Horizontal concrete slab/parapet belt wrapping a polygon ring at each floor. */
export function floorBands(
  b: Builder,
  ring0: Ring,
  y0: number,
  floors: number,
  floorH: number,
  o: { depth?: number; thick?: number; surface: Surface; offsetY?: number; reach?: Reach },
) {
  const ring = clean(ring0);
  const depth = o.depth ?? 0.35;
  const thick = o.thick ?? 0.45;
  const offY = o.offsetY ?? 0;
  const outer = offset(ring, depth, 1.5);
  const useOuter = outer.length >= 3 && Math.abs(area(outer)) > Math.abs(area(ring)) ? clean(outer) : ring;
  for (let f = 1; f <= floors; f++) {
    const y = y0 + f * floorH + offY;
    b.prism(useOuter, y - thick, y, o.surface, {
      bottom: o.surface,
      collide: false,
      occlude: false,
      reach: o.reach ?? 'far',
    });
  }
}

/** Standard NUS campus entrance monolith sign (cream panel, orange+blue top stripes, dark text). */
export function nusMonolithSign(
  b: Builder,
  at: P2,
  groundY: number,
  facingNormal: P2,
  lines: string[],
  address: string,
  width = 2.6,
  height = 1.9,
) {
  const nL = Math.hypot(facingNormal[0], facingNormal[1]) || 1;
  const n: P2 = [facingNormal[0] / nL, facingNormal[1] / nL];
  // Build edge a -> b with edgeNormal(a, b) == n: (b.z - a.z, -(b.x - a.x)) = (nx, nz) => b - a = (-nz, nx)
  const dx = -n[1] * (width / 2);
  const dz = n[0] * (width / 2);
  const a: P2 = [at[0] - dx, at[1] - dz];
  const bPt: P2 = [at[0] + dx, at[1] + dz];
  // Two support legs
  for (const s of [-0.38, 0.38]) {
    const lx = at[0] - n[1] * width * s;
    const lz = at[1] + n[0] * width * s;
    b.box([lx, groundY - 0.3, lz], [0.16, 0.8, 0.16], PAL.canopyWhite, { reach: 'near' });
  }
  const y0 = groundY + 0.45;
  const y1 = y0 + height;
  wallBox(b, a, bPt, 0, width, y0, y1, -0.09, 0.09, PAL.canopyWhite, 'near', true);
  // Orange + blue NUS top header stripes
  wallBox(b, a, bPt, 0, width, y1 - 0.1, y1 + 0.01, -0.1, 0.11, PAL.nusOrange, 'near');
  wallBox(b, a, bPt, 0, width, y1 - 0.17, y1 - 0.1, -0.1, 0.11, PAL.nusBlue, 'near');
  // Thin orange divider rule
  wallBox(b, a, bPt, 0.18, width - 0.18, y1 - 0.56, y1 - 0.5, 0.08, 0.15, PAL.nusOrange, 'near');
  // Text lines (left-aligned from bPt toward a)
  lines.forEach((line, i) => {
    wallText(b, a, bPt, line, {
      fromLeft: 0.18,
      y: y1 - 0.88 - i * 0.28,
      height: 0.16,
      out: 0.1,
      surface: PAL.signCharcoal,
      reach: 'near',
    });
  });
  wallText(b, a, bPt, address, {
    fromLeft: 0.18,
    y: y0 + 0.22,
    height: 0.09,
    out: 0.1,
    surface: PAL.nusBlue,
    reach: 'near',
  });
  // Small NUS crest text top right
  wallText(b, a, bPt, 'NUS', {
    fromLeft: width - 0.62,
    y: y1 - 0.42,
    height: 0.13,
    out: 0.1,
    surface: PAL.nusBlue,
    reach: 'near',
  });
}

/** Tall silver flagpole with optional flag banner. */
export function flagpole(
  b: Builder,
  x: number,
  z: number,
  y0: number,
  height = 8.5,
  flagSurf?: Surface,
  flagDir: P2 = [1, 0],
) {
  b.column(x, z, 0.055, y0 - 0.3, y0 + height, PAL.steelLight, 'mid');
  if (flagSurf) {
    const L = Math.hypot(flagDir[0], flagDir[1]) || 1;
    const dx = flagDir[0] / L,
      dz = flagDir[1] / L;
    const nx = -dz,
      nz = dx;
    const fW = 1.35,
      fH = 0.88;
    const yTop = y0 + height - 0.15;
    b.face(
      [
        [x + dx * 0.06, yTop - fH, z + dz * 0.06],
        [x + dx * (0.06 + fW), yTop - fH, z + dz * (0.06 + fW)],
        [x + dx * (0.06 + fW), yTop, z + dz * (0.06 + fW)],
        [x + dx * 0.06, yTop, z + dz * 0.06],
      ],
      [nx, 0, nz],
      flagSurf,
      'near',
    );
    b.face(
      [
        [x + dx * (0.06 + fW), yTop - fH, z + dz * (0.06 + fW)],
        [x + dx * 0.06, yTop - fH, z + dz * 0.06],
        [x + dx * 0.06, yTop, z + dz * 0.06],
        [x + dx * (0.06 + fW), yTop, z + dz * (0.06 + fW)],
      ],
      [-nx, 0, -nz],
      flagSurf,
      'near',
    );
  }
}

/** Campus lamp post with white spherical globe (seen at Eusoff & Raffles). */
export function globeLamp(b: Builder, x: number, z: number, y0: number, height = 3.2) {
  b.column(x, z, 0.045, y0 - 0.2, y0 + height, PAL.steelGrey, 'near');
  b.box([x, y0 + height - 0.05, z], [0.34, 0.34, 0.34], PAL.signWhite, { reach: 'near' });
}

/** Grounded concrete/brick foundation skirt below a sloped building footprint so nothing floats. */
export function seatPlinth(b: Builder, ring: Ring, yLow: number, yTop: number, s: Surface = PAL.plinthConcrete) {
  if (yTop <= yLow + 0.08) return;
  // Proud of the wall above, which reaches down behind it on the same line
  b.prism(offset(ring, 0.06), yLow, yTop, s, { collide: false, occlude: false });
}
