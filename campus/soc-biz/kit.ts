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

/** SoC & Business School palette sampled directly from dossier photos (2006-2023). */
export const PAL = {
  // COM1 & COM2
  com1Cream: surf('render', '#efe7df'), // COM1 warm cream/pinkish-beige masonry
  com1Granite: surf('concrete', '#8c7268'), // COM1 speckled pink-brown granite portal
  com1GraniteDark: surf('concrete', '#6c5a54'),
  com1GlassBox: surf('glass', '#4e7c82'), // COM1 reflective green-tinted frameless glass box
  com1AwningTeal: surf('glass', '#639eb0'), // COM1 sloped teal glass awnings
  com1MullionTeal: surf('metal', '#3d6f74'),
  com2Beige: surf('render', '#ded7d4'), // COM2 pinkish-beige concrete piers & beams
  com2WhitePanel: surf('render', '#edf0f4'), // COM2 white ACP entrance portal
  com2SignFascia: surf('render', '#c8d6e4'), // COM2 pale blue-grey sign backing fascia
  com2LouvreWhite: surf('metal', '#d4d8dc'), // COM2 white/silver horizontal louvres
  com2LouvreDark: surf('louvre', '#484b5d'), // COM2 south wing repainted dark-slate louvres

  // COM3 (Sea Building) & COM4
  com3Podium: surf('concrete', '#96939c'), // COM3 smooth mid-grey precast ground wall
  com3Metal: surf('metal', '#9fa6b1'), // COM3 vertically ribbed silver-grey cladding
  com3Fascia: surf('metal', '#4e484c'), // COM3 dark charcoal overhanging roof eaves & slabs
  com3SoffitWood: surf('timber', '#8a6248'), // COM3 warm bronze/wood-grain soffits
  com3Glass: surf('glass', '#384654'), // COM3 blue-tinted ribbon curtain glazing
  com3Ivy: surf('hedge', '#4f702e'), // COM3 cascading green terrace ivy
  com3IvyLight: surf('hedge', '#618238'), // COM3 sunlit cascading ivy tips
  com4Glass: surf('glass', '#52737f'), // COM4 reflective blue-grey curtain glass
  com4Spandrel: surf('metal', '#3c4c58'), // COM4 dark charcoal spandrel & roof fascia
  com4Pier: surf('render', '#c8c1b4'), // COM4 warm sand-beige vertical piers

  // BIZ1 (Mochtar Riady) & BIZ2 & LTs
  biz1Glass: surf('glass', '#5f8694'), // BIZ1 pale blue-green reflective curtain glass
  biz1SpandrelSage: surf('glass', '#6e8372'), // BIZ1 opaque sage-green spandrel bands
  biz1ColumnWhite: surf('render', '#e6eaec'), // BIZ1 branching white exoskeleton columns
  biz1Granite: surf('concrete', '#6e686b'), // BIZ1 dark honed grey granite entry stairs & plinth
  biz1LobbyDark: surf('glass', '#233138'),
  biz2White: surf('render', '#dfe2e6'), // BIZ2 off-white structural piers & roof fascia
  biz2BandDark: surf('concrete', '#49464b'), // BIZ2 horizontal ribbed dark brown-grey parapet bands
  biz2Pier: surf('render', '#c6cbd1'),
  biz2PortalWall: surf('render', '#c8c9cb'), // BIZ2 tunnel interior side walls
  biz2KioskRoof: surf('metal', '#64686e'),
  ltOffWhite: surf('render', '#dfe2e4'), // LT 16-19 windowless off-white auditorium render
  ltTrimDark: surf('metal', '#484d56'), // LT 16-19 dark slate roof fascia trim

  // AS6, i3, i4.0, SSLS
  as6White: surf('render', '#e6e8ea'),
  as6Slate: surf('render', '#52586e'), // AS6 2023 dark slate-grey balcony fascias
  as6BarrelRoof: surf('metal', '#9bb0c2'), // AS6 shallow pale blue-grey metal barrel roof
  as6YellowSoffit: surf('paint', '#d8a834'),
  i3Glass: surf('glass', '#364654'), // i3 dark smoky grey-blue reflective curtain glass
  i3White: surf('render', '#ecefee'), // i3 crisp white end core & corner pilotis
  i4White: surf('render', '#eef0f2'), // i4.0 crisp white panels
  i4Glass: surf('glass', '#5c84a2'), // i4.0 pale blue-tinted corner curtain bays
  sslsBrown: surf('concrete', '#9c7872'), // SSLS pinkish-brown/mauve circular plinth & attic
  sslsGlass: surf('glass', '#3c8894'), // SSLS turquoise/blue-green curved glazing
  sslsLouvre: surf('louvre', '#455466'), // SSLS dark blue-grey ribbed fascia

  // Common architectural & interior surfaces
  whiteWall: surf('render', '#eaeae6'),
  offWhite: surf('render', '#dcdcd6'),
  concrete: surf('concrete', '#a8aaa6'),
  concreteDark: surf('concrete', '#585a5e'),
  soffitLight: surf('render', '#cbccc8'),
  brickRed: surf('brick', '#7e4438'),
  paverBrick: surf('paver', '#945d50'),
  paverGrey: surf('paver', '#727476'),
  tileLobby: surf('paver', '#d4d0c8'),
  tileCanteen: surf('paver', '#cfc8bc'),
  glassDark: surf('glass', '#252c32'),
  glassClear: surf('glass', '#7c9aa0'),
  metalLight: surf('metal', '#c2c6ca'),
  metalMid: surf('metal', '#7e848c'),
  metalDark: surf('metal', '#3a3e44'),
  roofDeck: surf('membrane', '#8c908e'),
  signWhite: surf('sign', '#f4f6f8'),
  signDark: surf('sign', '#2a2e34'),
  nusOrange: surf('paint', '#ef7c00'),
  nusNavy: surf('paint', '#003d7c'),
  timber: surf('timber', '#8c6846'),
  hydrantRed: surf('paint', '#b82a24'),

  // Canteen stalls & furniture
  stallRed: surf('paint', '#a62a24'),
  stallGreen: surf('paint', '#2c763c'),
  stallNavy: surf('paint', '#223e64'),
  stallOrange: surf('paint', '#d87624'),
  stallTeal: surf('paint', '#1e745c'),
  stallGold: surf('paint', '#dca424'),
  stallCream: surf('render', '#e6e0d4'),
  stoolYellow: surf('paint', '#e0a21f'),
  tableTop: surf('render', '#989a9c'),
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

export function facing(a: P2, b: P2, nx: number, nz: number, minDot = 0.5): boolean {
  const n = edgeNormal(a, b);
  return n[0] * nx + n[1] * nz >= minDot;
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

/** Draw a box standing out from wall segment a -> b, from u0..u1 along edge and out0..out1 along outward normal. */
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
  if (L < 1e-3 || u1 - u0 < 0.06 || y1 - y0 < 0.06 || Math.abs(out1 - out0) < 0.06) return;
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

/** Draw an inclined rectangular-section strut between two 3D points (BIZ1 V-columns, COM1 awning rods). */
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
  const c = (base: P3, su: number, sv: number): P3 => [
    base[0] + u[0] * su * hw + v[0] * sv * hd,
    base[1] + u[1] * su * hw + v[1] * sv * hd,
    base[2] + u[2] * su * hw + v[2] * sv * hd,
  ];
  const a0 = c(p0, -1, -1),
    a1 = c(p0, 1, -1),
    a2 = c(p0, 1, 1),
    a3 = c(p0, -1, 1);
  const b0 = c(p1, -1, -1),
    b1 = c(p1, 1, -1),
    b2 = c(p1, 1, 1),
    b3 = c(p1, -1, 1);
  b.face([a0, a1, b1, b0], [-v[0], -v[1], -v[2]], s, reach);
  b.face([a1, a2, b2, b1], u, s, reach);
  b.face([a2, a3, b3, b2], v, s, reach);
  b.face([a3, a0, b0, b3], [-u[0], -u[1], -u[2]], s, reach);
}

/** Build a clean rectangle in local (u, v) frame centered at `c`. */
export function localRect(c: P2, u: P2, u0: number, u1: number, v0: number, v1: number): P2[] {
  const v: P2 = [-u[1], u[0]];
  const p = (pu: number, pv: number): P2 => [c[0] + u[0] * pu + v[0] * pv, c[1] + u[1] * pu + v[1] * pv];
  return clean([p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)]);
}

/** Regular polygon approximating a circle. */
export function circleRing(cx: number, cz: number, r: number, segs = 24): P2[] {
  const pts: P2[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  return clean(pts);
}

/** Clip a 2D polygon against half-plane (p - pt) . n >= 0. */
export function clipHalfPlane(poly: Ring, pt: P2, n: P2): P2[] {
  if (poly.length < 3) return [];
  const d = (p: P2) => (p[0] - pt[0]) * n[0] + (p[1] - pt[1]) * n[1];
  const out: P2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = d(a);
    const db = d(b);
    if (da >= 0) out.push(a);
    if ((da >= 0 && db < 0) || (da < 0 && db >= 0)) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out.length >= 3 ? clean(out, 0.02) : [];
}

/**
 * Shallow barrel-vault arched metal roof aligned with local axis `u` (length `u0..u1`)
 * and arching across perpendicular axis `v` (width `-hv..+hv`) with crown rise `rise`.
 */
export function barrelRoof(
  b: Builder,
  c: P2,
  u: P2,
  u0: number,
  u1: number,
  hv: number,
  yBase: number,
  rise: number,
  metal: Surface,
  gable: Surface,
  segs = 10,
  reach: Reach = 'always',
) {
  const v: P2 = [-u[1], u[0]];
  const pt = (pu: number, pv: number, dy: number): P3 => [
    c[0] + u[0] * pu + v[0] * pv,
    yBase + dy,
    c[1] + u[1] * pu + v[1] * pv,
  ];
  const archY = (t: number) => rise * (1 - t * t);
  const thick = 0.28;
  const gInset = Math.min(0.35, Math.max(0.0, (u1 - u0) * 0.03));
  for (let i = 0; i < segs; i++) {
    const t0 = -1 + (2 * i) / segs;
    const t1 = -1 + (2 * (i + 1)) / segs;
    const v0 = t0 * hv;
    const v1 = t1 * hv;
    const y0 = archY(t0);
    const y1 = archY(t1);
    const tm = (t0 + t1) / 2;
    const nv = (2 * rise * tm) / Math.max(0.5, hv);
    const nL = Math.hypot(nv, 1);
    const N: P3 = [(v[0] * nv) / nL, 1 / nL, (v[1] * nv) / nL];
    const nDown: P3 = [-N[0], -N[1], -N[2]];
    const p00 = pt(u0, v0, y0),
      p10 = pt(u1, v0, y0),
      p11 = pt(u1, v1, y1),
      p01 = pt(u0, v1, y1);
    const q00 = pt(u0, v0, y0 - thick),
      q10 = pt(u1, v0, y0 - thick),
      q11 = pt(u1, v1, y1 - thick),
      q01 = pt(u0, v1, y1 - thick);
    b.face([p00, p01, p11, p10], N, metal, reach);
    b.face([q00, q10, q11, q01], nDown, PAL.soffitLight, reach);
    b.face([q00, q01, p01, p00], [-u[0], 0, -u[1]], PAL.metalLight, reach);
    b.face([q11, q10, p10, p11], [u[0], 0, u[1]], PAL.metalLight, reach);
    if (i === 0) b.face([q00, p00, p10, q10], [-v[0], 0, -v[1]], PAL.metalMid, reach);
    if (i === segs - 1) b.face([q11, p11, p01, q01], [v[0], 0, v[1]], PAL.metalMid, reach);
    const gu0 = u0 + gInset;
    const gu1 = u1 - gInset;
    b.face(
      [pt(gu0, v0, -thick), pt(gu0, v1, -thick), pt(gu0, v1, y1 - thick), pt(gu0, v0, y0 - thick)],
      [-u[0], 0, -u[1]],
      gable,
      reach,
    );
    b.face(
      [pt(gu1, v1, -thick), pt(gu1, v0, -thick), pt(gu1, v0, y0 - thick), pt(gu1, v1, y1 - thick)],
      [u[0], 0, u[1]],
      gable,
      reach,
    );
  }
}

/** Horizontal slatted sunshade louvres along wall segment a -> b. */
export function sunshadeBand(
  b: Builder,
  a: P2,
  bPt: P2,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  o: { out?: number; depth?: number; slats?: number; surface?: Surface; bracketSurface?: Surface; reach?: Reach } = {},
) {
  const out = o.out ?? 0.5;
  const depth = o.depth ?? 0.14;
  const slats = o.slats ?? 4;
  const surface = o.surface ?? PAL.com2LouvreWhite;
  const reach = o.reach ?? 'near';
  const span = y1 - y0;
  const step = span / Math.max(1, slats);
  const thick = Math.max(0.06, Math.min(0.1, step * 0.42));
  for (let i = 0; i < slats; i++) {
    const y = y0 + i * step;
    wallBox(b, a, bPt, u0, u1, y, y + thick, out, out + depth, surface, reach);
  }
  const L = u1 - u0;
  const nPosts = Math.max(2, Math.round(L / 3.6));
  const bSurf = o.bracketSurface ?? PAL.metalMid;
  for (let i = 0; i <= nPosts; i++) {
    const u = u0 + (L * i) / nPosts;
    wallBox(b, a, bPt, u - 0.04, u + 0.04, y0 - 0.06, y1 + 0.25, out - 0.06, out + 0.06, bSurf, 'near');
  }
}

/** Sloped stair handrail + mid-rail + vertical stanchions rising cleanly from (a, y0) to (bPt, y1). */
export function slopedRailing(
  b: Builder,
  a: P2,
  bPt: P2,
  y0: number,
  y1: number,
  h: number,
  s: Surface,
  reach: Reach = 'near',
) {
  const L = dist2(a, bPt);
  if (L < 0.2) return;
  strut(b, [a[0], y0 + h, a[1]], [bPt[0], y1 + h, bPt[1]], 0.06, 0.06, s, reach);
  strut(b, [a[0], y0 + h * 0.52, a[1]], [bPt[0], y1 + h * 0.52, bPt[1]], 0.035, 0.035, s, reach);
  const nPosts = Math.max(2, Math.round(L / 1.8));
  for (let i = 0; i <= nPosts; i++) {
    const t = i / nPosts;
    const px = lerp(a[0], bPt[0], t);
    const pz = lerp(a[1], bPt[1], t);
    const py = lerp(y0, y1, t);
    b.box([px, py - 0.05, pz], [0.06, h + 0.08, 0.06], s, { reach });
  }
}
