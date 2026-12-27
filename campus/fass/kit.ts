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

/** FASS palette sampled from dossier photos (2019–2024 current state where repainted). */
export const PAL = {
  // Architectural render & concrete
  whiteWall: surf('render', '#e6e7e4'),
  offWhite: surf('render', '#dcded9'),
  warmWhite: surf('render', '#e4e0d6'),
  tileOffWhite: surf('concrete', '#d5d8da'), // LT 13 mosaic tile & AS7 gridded panels
  as7Panel: surf('render', '#dce0e2'),
  as7GridLine: surf('concrete', '#7c8288'),
  piloWhite: surf('render', '#f0f0ee'),
  as2Screen: surf('louvre', '#8f877c'),
  charcoalWall: surf('render', '#57555e'), // Repainted AS1/AS2 dark charcoal
  slateAccent: surf('render', '#3a4250'), // AS4/AS5 dark slate fascia/stripe
  plinthDark: surf('concrete', '#383c42'), // AS8 west stepped retaining plinth
  concrete: surf('concrete', '#b6b8b4'),
  soffitLight: surf('render', '#c8cac6'),
  soffitDark: surf('concrete', '#54585c'),
  yellowAccent: surf('paint', '#d8a836'), // AS3 warm yellow entry soffit
  redRailing: surf('paint', '#b83c32'), // AS5 Level 1 red railing
  blueStair: surf('metal', '#2f6da8'), // AS5 SE exterior blue steel fire stair

  // Brick & paving
  brickDark: surf('brick', '#5c3c2e'), // The Deck hillside & AS1 lower courtyard brick
  brickRed: surf('brick', '#7a4536'),
  paverGrey: surf('paver', '#b0b2ae'),
  paverBrick: surf('paver', '#9d6a5c'),
  tileBeige: surf('paver', '#c8bfb0'), // The Deck interior beige ceramic floor tile
  columnCream: surf('paint', '#dfd8be'), // The Deck lower column bumper sleeve

  // Glazing
  glassAs8: surf('glass', '#3b414e'), // AS8 dark blue-grey reflective curtain glass
  glassCanopyGreen: surf('glass', '#7f958e'), // AS8 translucent pale green-tinted drop-off canopy
  glassBlue: surf('glass', '#34517a'), // AS7 blue-tinted punched & atrium glazing
  glassDark: surf('glass', '#222830'),
  glassRibbon: surf('glass', '#303b44'),
  glassTeal: surf('glass', '#4a7f7e'), // The Deck upper/balcony teal glazing
  glassClear: surf('glass', '#7a9294'),
  glassBalustrade: surf('glass', '#8ea4a8'),

  // Metal, louvres & roofs
  metalDark: surf('metal', '#3d4148'),
  metalMid: surf('metal', '#7e858c'),
  metalLight: surf('metal', '#c2c6c8'),
  steelGalv: surf('metal', '#b4b8ba'),
  louvreDark: surf('louvre', '#3a3d38'), // 1970s FASS slatted horizontal sunshades
  louvreGrey: surf('louvre', '#6c7278'),
  roofBarrel: surf('metal', '#828b94'), // LT 13 & AS2 silver-grey barrel roof
  roofBarrelBlue: surf('metal', '#7a8ea0'), // AS5 curved blue-grey barrel roof
  roofDeck: surf('membrane', '#8c908e'),
  roofTan: surf('metal', '#cdb798'), // The Deck east overhanging fascia trim
  awningTeal: surf('paint', '#79aa92'),

  // Signage & canteen interiors
  signDark: surf('sign', '#2e3238'),
  signNavy: surf('sign', '#20385c'),
  signWhite: surf('sign', '#f2f3f0'),
  signGreen: surf('sign', '#3c7a48'),
  signRed: surf('sign', '#b4322a'),
  signBlue: surf('sign', '#26548a'),
  signGrey: surf('sign', '#5a6066'),
  stallMaroon: surf('paint', '#5c2320'),
  stallCounter: surf('render', '#dcd8cf'),
  tableTop: surf('render', '#8e9092'),
  stoolDark: surf('metal', '#383c40'),
  bollardYellow: surf('paint', '#e0b428'),
  timberDoor: surf('timber', '#9a6b42'),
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
  if (L < 1e-3 || u1 - u0 < 0.05 || y1 - y0 < 0.05 || Math.abs(out1 - out0) < 0.05) return;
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

/** Horizontal slatted sunshade screen along wall segment a -> b (FASS 1970s blocks). */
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
  const out = o.out ?? 0.55;
  const depth = o.depth ?? 0.14;
  const slats = o.slats ?? 4;
  const surface = o.surface ?? PAL.louvreDark;
  const reach = o.reach ?? 'near';
  const span = y1 - y0;
  const step = span / Math.max(1, slats);
  const thick = Math.max(0.06, Math.min(0.11, step * 0.42));
  for (let i = 0; i < slats; i++) {
    const y = y0 + i * step;
    wallBox(b, a, bPt, u0, u1, y, y + thick, out, out + depth, surface, reach);
  }
  // Vertical hanger posts every ~3.2 m
  const L = u1 - u0;
  const nPosts = Math.max(2, Math.round(L / 3.2));
  const bSurf = o.bracketSurface ?? PAL.metalDark;
  for (let i = 0; i <= nPosts; i++) {
    const u = u0 + (L * i) / nPosts;
    wallBox(b, a, bPt, u - 0.04, u + 0.04, y0 - 0.08, y1 + 0.35, out - 0.06, out + 0.05, bSurf, 'near');
  }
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
  const archY = (t: number) => rise * (1 - t * t); // t in [-1, 1]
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
    // Outward roof normal in (v, y) plane: dy/dv = -2*rise*tm / hv -> normal ~ (2*rise*tm/hv, 1)
    const nv = (2 * rise * tm) / Math.max(0.5, hv);
    const nL = Math.hypot(nv, 1);
    const N: P3 = [(v[0] * nv) / nL, 1 / nL, (v[1] * nv) / nL];
    const nDown: P3 = [-N[0], -N[1], -N[2]];
    const p00 = pt(u0, v0, y0);
    const p10 = pt(u1, v0, y0);
    const p11 = pt(u1, v1, y1);
    const p01 = pt(u0, v1, y1);
    const q00 = pt(u0, v0, y0 - thick);
    const q10 = pt(u1, v0, y0 - thick);
    const q11 = pt(u1, v1, y1 - thick);
    const q01 = pt(u0, v1, y1 - thick);
    // Solid thick barrel-vault roof shell: top metal skin + underside soffit (visible from street level)
    b.face([p00, p01, p11, p10], N, metal, reach);
    b.face([q00, q10, q11, q01], nDown, PAL.soffitLight, reach);
    // Curved overhanging fascia rims at both ends of the shell
    b.face([q00, q01, p01, p00], [-u[0], 0, -u[1]], PAL.metalLight, reach);
    b.face([q11, q10, p10, p11], [u[0], 0, u[1]], PAL.metalLight, reach);
    // Side eave closure strips
    if (i === 0) b.face([q00, p00, p10, q10], [-v[0], 0, -v[1]], PAL.metalMid, reach);
    if (i === segs - 1) b.face([q11, p11, p01, q01], [v[0], 0, v[1]], PAL.metalMid, reach);
    // Standing-seam rib along arch at intermediate stations (near/mid)
    if (i > 0 && i < segs) {
      const ribP = pt((u0 + u1) / 2, v0, y0 + 0.04);
      const yaw = Math.atan2(u[1], u[0]);
      b.box([ribP[0], ribP[1], ribP[2]], [u1 - u0, 0.08, 0.1], PAL.metalLight, { yaw, reach: 'near' });
    }
    // End gables recessed slightly inside the curved roof overhang
    const gu0 = u0 + gInset;
    const gu1 = u1 - gInset;
    b.face([pt(gu0, v0, -thick), pt(gu0, v1, -thick), pt(gu0, v1, y1 - thick), pt(gu0, v0, y0 - thick)], [-u[0], 0, -u[1]], gable, reach);
    b.face([pt(gu1, v1, -thick), pt(gu1, v0, -thick), pt(gu1, v0, y0 - thick), pt(gu1, v1, y1 - thick)], [u[0], 0, u[1]], gable, reach);
  }
}

/** Inclined strut / escalator side stringer between two 3D points. */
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
