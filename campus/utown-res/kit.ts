import {
  clean,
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

/** Surfaces calibrated against the utown-res dossier photos. */
export const PAL = {
  // Tembusu, Acacia, CAPT, RC4
  white: surf('render', '#e6e5e0'),
  whiteWarm: surf('render', '#dedcd5'),
  whiteShade: surf('render', '#c8c8c2'),
  crownGrey: surf('metal', '#5d6266'),
  crownRib: surf('louvre', '#505559'),
  darkHood: surf('metal', '#3c4146'),
  darkGlass: surf('glass', '#232c32'),
  tealGlass: surf('glass', '#385258'),
  greenGlass: surf('glass', '#465e59'),
  bronzeFin: surf('metal', '#6a5241'),
  bronzeDark: surf('metal', '#4b3b30'),
  podiumRoof: surf('membrane', '#8a8d8a'),
  metalRoof: surf('metal', '#6f7477'),

  // CAPT and RC4 in daylight (KartaView 1872620185, 1872620073, 1872625433)
  captWhite: surf('render', '#f4f4f2'),
  captTeal: surf('glass', '#5d8d90'),
  captPanel: surf('timber', '#8a5a4c'),
  captHood: surf('metal', '#9c5f45'),
  captSlat: surf('metal', '#4a3432'),
  captFrame: surf('metal', '#423a3d'),
  captLattice: surf('metal', '#5a3d38'),
  captSoffit: surf('timber', '#a4552b'),
  captDoor: surf('metal', '#a3675a'),
  captShutter: surf('louvre', '#6d5450'),
  greyShutter: surf('louvre', '#8f9396'),
  deckRoof: surf('membrane', '#a3a39c'),
  voidDark: surf('paint', '#2a2a2c'),
  asphalt: surf('concrete', '#55565a'),
  kerbWhite: surf('concrete', '#d9d8d2'),
  totemCream: surf('render', '#e4e0d2'),
  totemOrange: surf('render', '#d9743a'),
  totemInk: surf('paint', '#3a3a3a'),
  wayBlue: surf('sign', '#2a4c9b'),
  // Tembusu and Cinnamon (KartaView 1872624121, 1872623849)
  boxHead: surf('metal', '#5f666c'),
  ledge: surf('metal', '#53585d'),
  crown: surf('louvre', '#777c82'),
  mesh: surf('louvre', '#a8a9a8'),
  stoneWall: surf('render', '#cdb49c'),
  louvreWhite: surf('louvre', '#dcdedd'),
  louvreGrey: surf('louvre', '#a4a7a8'),
  louvreDark: surf('louvre', '#4d4f52'),
  slatGrey: surf('metal', '#85888b'),
  canopyGrey: surf('metal', '#7d8285'),
  canopySoffit: surf('metal', '#9a9d9e'),
  plantRed: surf('metal', '#b5533f'),
  riserRed: surf('metal', '#c8322b'),
  redDeck: surf('timber', '#7b5247'),
  hedgeLawn: surf('hedge', '#6d8f45'),
  lampGrey: surf('metal', '#8d9499'),
  pv: surf('solar', '#1f2a3c'),

  // UTown Residence (UTR)
  utrBuff: surf('render', '#dfd3c0'),
  utrBuffLight: surf('render', '#e8dfd0'),
  utrFrame: surf('render', '#696d72'),
  utrFrameDark: surf('metal', '#55595e'),
  utrOchre: surf('render', '#c5774b'),
  utrGlass: surf('glass', '#2f454c'),
  nusOrange: surf('sign', '#e67225'),

  // NUS College (former Yale-NUS)
  ynCream: surf('render', '#ece8da'),
  ynCreamShade: surf('render', '#dcd6c4'),
  ynPilaster: surf('render', '#f3f1e8'),
  ynCrown: surf('render', '#e2e4e1'),
  ynCrownLit: surf('render', '#ebeae2'),
  ynBronze: surf('metal', '#282a2e'),
  ynHood: surf('metal', '#707478'),
  ynRoof: surf('metal', '#64686b'),
  ynSoffit: surf('timber', '#9e653d'),
  ynSoffitBeam: surf('timber', '#6d4428'),
  ynTerracotta: surf('paver', '#966651'),
  ynCanopyGlass: surf('glass', '#7c9689'),
  ynScreen: surf('louvre', '#4a4d50'),
  ynWater: surf('water', '#344c3d'),

  // Shared site / landscape
  concrete: surf('concrete', '#a8a7a1'),
  plinth: surf('concrete', '#8d8c86'),
  paver: surf('paver', '#b8b4aa'),
  stepStone: surf('paver', '#d4d0c5'),
  hedge: surf('hedge', '#4e6c38'),
  soil: surf('hedge', '#544a3a'),
  railMetal: surf('metal', '#5c6064'),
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

export function wallFrame(a: P2, b: P2) {
  const L = dist2(a, b);
  const t: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  const n = edgeNormal(a, b);
  return {
    L,
    t,
    n,
    at: (u: number, o: number): P2 => [a[0] + t[0] * u + n[0] * o, a[1] + t[1] * u + n[1] * o],
  };
}

/** Axis-aligned box standing out from wall edge a -> b (`u` along edge, `o` outward along edgeNormal). */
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
  const f = wallFrame(a, bPt);
  b.prism([f.at(u0, out0), f.at(u1, out0), f.at(u1, out1), f.at(u0, out1)], y0, y1, s, {
    reach,
    collide,
    bottom: s,
    occlude: false,
  });
}

/** Lightweight 3-face projecting shelf/hood (top + front + underside = 6 tris vs 12 for prism). */
export function wallShelf(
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
) {
  const L = dist2(a, bPt);
  if (L < 1e-3 || u1 - u0 < 0.02 || y1 - y0 < 0.02 || out1 - out0 < 0.02) return;
  const f = wallFrame(a, bPt);
  const i0 = f.at(u0, out0),
    i1 = f.at(u1, out0),
    o0 = f.at(u0, out1),
    o1 = f.at(u1, out1);
  // Front edge
  b.face(
    [
      [o0[0], y0, o0[1]],
      [o1[0], y0, o1[1]],
      [o1[0], y1, o1[1]],
      [o0[0], y1, o0[1]],
    ],
    [f.n[0], 0, f.n[1]],
    s,
    reach,
  );
  // Top face
  b.face(
    [
      [i0[0], y1, i0[1]],
      [i1[0], y1, i1[1]],
      [o1[0], y1, o1[1]],
      [o0[0], y1, o0[1]],
    ],
    [0, 1, 0],
    s,
    reach,
  );
  // Underside face
  b.face(
    [
      [i1[0], y0, i1[1]],
      [i0[0], y0, i0[1]],
      [o0[0], y0, o0[1]],
      [o1[0], y0, o1[1]],
    ],
    [0, -1, 0],
    s,
    reach,
  );
}

/** Outward-facing flat quad on wall edge a -> b at offset `out`. */
export function wallQuad(
  b: Builder,
  a: P2,
  bPt: P2,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  out: number,
  s: Surface,
  reach: Reach = 'mid',
) {
  const L = dist2(a, bPt);
  if (L < 1e-3 || u1 - u0 < 0.03 || y1 - y0 < 0.03) return;
  const f = wallFrame(a, bPt);
  const p0 = f.at(u0, out),
    p1 = f.at(u1, out);
  b.face(
    [
      [p0[0], y0, p0[1]],
      [p1[0], y0, p1[1]],
      [p1[0], y1, p1[1]],
      [p0[0], y1, p0[1]],
    ],
    [f.n[0], 0, f.n[1]],
    s,
    reach,
  );
}

/** Place 3D lettering on outward-facing wall a -> b (`fromLeft` measured from `b` toward `a`). */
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
    height: o.height / 1.38,
    surface: o.surface,
    font: o.font ?? 'helvetiker_bold',
    spacing: o.spacing,
    depth: o.depth ?? 0.1,
    reach: o.reach ?? 'far',
  });
}

/** Local rectangle in OBB frame (c, u, v = [-u1, u0]). */
export function localRect(c: P2, u: P2, u0: number, u1: number, v0: number, v1: number): P2[] {
  const v: P2 = [-u[1], u[0]];
  const p = (pu: number, pv: number): P2 => [c[0] + u[0] * pu + v[0] * pv, c[1] + u[1] * pu + v[1] * pv];
  return clean([p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)]);
}

const sub3 = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross3 = (a: P3, b: P3): P3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit3 = (a: P3): P3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Oriented flat quad facing toward `towards` (or double-sided if null). */
export function quad3(b: Builder, p: readonly [P3, P3, P3, P3], towards: P3 | null, s: Surface, reach: Reach = 'far') {
  const n = unit3(cross3(sub3(p[2], p[0]), sub3(p[3], p[1])));
  const dot = towards ? n[0] * towards[0] + n[1] * towards[1] + n[2] * towards[2] : 1;
  const m: P3 = dot < 0 ? [-n[0], -n[1], -n[2]] : n;
  b.face(p, m, s, reach);
  if (!towards) b.face(p, [-m[0], -m[1], -m[2]], s, reach);
}

/** Shallow pitched (gable or hip) roof with deep overhanging eaves and warm coffered soffit. */
export function pitchedRoof(
  b: Builder,
  c: P2,
  u: P2,
  hu: number,
  hv: number,
  yEave: number,
  rise: number,
  o: {
    overU?: number;
    overV?: number;
    hip?: boolean;
    roofSurf?: Surface;
    soffitSurf?: Surface;
    fasciaSurf?: Surface;
    gableSurf?: Surface;
    thick?: number;
    reach?: Reach;
  } = {},
) {
  const v: P2 = [-u[1], u[0]];
  const ou = o.overU ?? 1.8;
  const ov = o.overV ?? 2.2;
  const huE = hu + ou;
  const hvE = hv + ov;
  const thick = o.thick ?? 0.22;
  const roof = o.roofSurf ?? PAL.ynRoof;
  const soffit = o.soffitSurf ?? PAL.ynSoffit;
  const fascia = o.fasciaSurf ?? PAL.ynRoof;
  const gable = o.gableSurf ?? PAL.ynCream;
  const reach = o.reach ?? 'always';
  const hipInset = o.hip ? Math.min(huE * 0.45, hvE * 0.85) : 0;

  const P = (pu: number, pv: number, y: number): P3 => [
    c[0] + u[0] * pu + v[0] * pv,
    y,
    c[1] + u[1] * pu + v[1] * pv,
  ];
  const r0 = -huE + hipInset;
  const r1 = huE - hipInset;

  // Two main roof slopes (top + soffit underside)
  for (const s of [-1, 1] as const) {
    const e0 = P(-huE, s * hvE, yEave);
    const e1 = P(huE, s * hvE, yEave);
    const k1 = P(r1, 0, yEave + rise);
    const k0 = P(r0, 0, yEave + rise);
    quad3(b, [e0, e1, k1, k0], [0, 1, 0], roof, reach);
    // Soffit underside
    const be0 = P(-huE, s * hvE, yEave - thick);
    const be1 = P(huE, s * hvE, yEave - thick);
    const bk1 = P(r1, 0, yEave + rise - thick);
    const bk0 = P(r0, 0, yEave + rise - thick);
    quad3(b, [be0, be1, bk1, bk0], [0, -1, 0], soffit, reach);
    // Eave fascia
    quad3(b, [be0, be1, e1, e0], [v[0] * s, 0, v[1] * s], fascia, reach);
  }

  // End hips or gables
  for (const s of [-1, 1] as const) {
    const eu = s * huE;
    const ru = s > 0 ? r1 : r0;
    const c0 = P(eu, -hvE, yEave);
    const c1 = P(eu, hvE, yEave);
    const top = P(ru, 0, yEave + rise);
    const bc0 = P(eu, -hvE, yEave - thick);
    const bc1 = P(eu, hvE, yEave - thick);
    const btop = P(ru, 0, yEave + rise - thick);
    if (o.hip) {
      b.face([c0, c1, top], unit3([u[0] * s * rise, hipInset || 1, u[1] * s * rise]), roof, reach);
      b.face([bc1, bc0, btop], unit3([-u[0] * s * rise, -(hipInset || 1), -u[1] * s * rise]), soffit, reach);
      quad3(b, [bc0, bc1, c1, c0], [u[0] * s, 0, u[1] * s], fascia, reach);
    } else {
      // Closed gable triangle at wall plane
      const g0 = P(s * hu, -hv, yEave);
      const g1 = P(s * hu, hv, yEave);
      const gTop = P(s * hu, 0, yEave + rise);
      b.face([g0, g1, gTop], [u[0] * s, 0, u[1] * s], gable, reach);
      // Bargeboard edges
      quad3(b, [bc0, btop, top, c0], [u[0] * s, 0, u[1] * s], fascia, reach);
      quad3(b, [btop, bc1, c1, top], [u[0] * s, 0, u[1] * s], fascia, reach);
    }
  }
}

/**
 * Tembusu / Acacia signature facade: staggered brick-bond tilted box-bay windows on a white slab face.
 * Alternate storeys shift by half a bay; each bay has a recessed dark window, projecting dark-grey hood,
 * and a tilted triangular cheek/wedge visible from oblique views (erc-04.jpg).
 */
export function brickBondBoxFace(
  b: Builder,
  a: P2,
  bPt: P2,
  y0: number,
  floors: number,
  floorH: number,
  o: {
    bay?: number;
    wall?: Surface;
    glass?: Surface;
    hood?: Surface;
    cheek?: Surface;
    finFloors?: number[];
  } = {},
) {
  const f = wallFrame(a, bPt);
  const L = f.L;
  const bay = o.bay ?? 3.1;
  const wall = o.wall ?? PAL.white;
  const glass = o.glass ?? PAL.darkGlass;
  const hood = o.hood ?? PAL.darkHood;
  const cheek = o.cheek ?? PAL.whiteShade;
  const pier = Math.min(1.0, L * 0.08);
  const usable = L - 2 * pier;
  const n = Math.max(1, Math.round(usable / bay));
  const bw = usable / n;
  const winW = bw * 0.52;
  const sill = floorH * 0.24;
  const head = floorH * 0.78;
  const topY = y0 + floors * floorH;

  // Solid base white wall across all LODs
  wallQuad(b, a, bPt, 0, L, y0, topY, 0, wall, 'always');

  // Staggered brick-bond projecting window boxes
  for (let k = 0; k < floors; k++) {
    const fy = y0 + k * floorH;
    const shift = k % 2 === 1 ? bw * 0.5 : 0;
    const count = k % 2 === 1 ? n - 1 : n;
    for (let i = 0; i < count; i++) {
      const uc = pier + (i + 0.5) * bw + shift;
      const u0 = uc - winW * 0.5;
      const u1 = uc + winW * 0.5;
      if (u0 < 0.3 || u1 > L - 0.3) continue;
      // Dark window glass panel proud by 4 cm (visible at far/mid)
      wallQuad(b, a, bPt, u0 + 0.06, u1 - 0.06, fy + sill, fy + head, 0.04, glass, 'far');
      // Projecting dark top hood canopy (shapes the iconic checkerboard shadow pattern at mid/near)
      wallShelf(b, a, bPt, u0, u1, fy + head - 0.06, fy + head + 0.14, 0.02, 0.62, hood, 'mid');
      // Projecting angled/side cheek box on the left/right of each bay (creates the tilted bay-window rhythm)
      const side = k % 2 === 0 ? 1 : -1;
      const cu0 = side > 0 ? u1 - 0.16 : u0;
      const cu1 = side > 0 ? u1 : u0 + 0.16;
      wallBox(b, a, bPt, cu0, cu1, fy + sill, fy + head, 0.02, 0.54, cheek, 'mid');
      // Thin sill lip
      wallShelf(b, a, bPt, u0, u1, fy + sill - 0.1, fy + sill, 0.02, 0.26, hood, 'near');
    }
  }

  // Pairs of dark horizontal architectural fins at ~1/3 and ~2/3 tower height (DPA dusk photo)
  for (const fk of o.finFloors ?? []) {
    if (fk > 0 && fk < floors) {
      const y = y0 + fk * floorH;
      wallBox(b, a, bPt, 0.2, L - 0.2, y - 0.14, y + 0.12, 0.02, 0.65, hood, 'far');
      wallBox(b, a, bPt, 0.2, L - 0.2, y + 0.45, y + 0.65, 0.02, 0.55, hood, 'mid');
    }
  }
}

/**
 * Yale-NUS (NUS College) signature facade: cream precast panels, raised white pilasters,
 * 3-storey horizontal cornices, tall dark-bronze paired casements, and projecting flat grey
 * perforated metal shelf-hoods (yalenus-saga-01, elm-01, cendana-01, facade-01).
 */
export function yaleNusFace(
  b: Builder,
  a: P2,
  bPt: P2,
  y0: number,
  floors: number,
  floorH: number,
  o: {
    bay?: number;
    openFrac?: number;
    hoodDepth?: number;
    ribbedEnd?: boolean;
    wall?: Surface;
    pilaster?: Surface;
    glass?: Surface;
    hood?: Surface;
    frame?: Surface;
    pilasterEvery?: number;
  } = {},
) {
  const L = dist2(a, bPt);
  if (L < 0.8 || floors <= 0) return;
  const wall = o.wall ?? PAL.ynCream;
  const pilaster = o.pilaster ?? PAL.ynPilaster;
  const glass = o.glass ?? PAL.darkGlass;
  const hood = o.hood ?? PAL.ynHood;
  const frameSurf = o.frame ?? PAL.ynBronze;
  const topY = y0 + floors * floorH;

  // Base cream precast wall
  wallQuad(b, a, bPt, 0, L, y0, topY, 0, wall, 'always');

  // Horizontal cornices every 3 storeys (strongly visible in every photo!)
  for (let k = 0; k <= floors; k += 3) {
    const y = y0 + k * floorH;
    if (k > 0 && k < floors) {
      wallBox(b, a, bPt, 0, L, y - 0.14, y + 0.14, 0.02, 0.24, pilaster, 'far');
    }
  }
  // Thin intermediate floor string-lines
  for (let k = 1; k < floors; k++) {
    if (k % 3 === 0) continue;
    const y = y0 + k * floorH;
    wallShelf(b, a, bPt, 0, L, y - 0.05, y + 0.05, 0.01, 0.1, pilaster, 'near');
  }

  if (o.ribbedEnd) {
    // Narrow end wall: corner pilasters, single narrow vertical window slot, subtle vertical ribs (yalenus-saga-01)
    wallBox(b, a, bPt, 0, 0.42, y0, topY, 0.02, 0.24, pilaster, 'far');
    wallBox(b, a, bPt, L - 0.42, L, y0, topY, 0.02, 0.24, pilaster, 'far');
    if (L >= 4.2) {
      const uc = L * 0.5;
      const wHalf = Math.min(0.75, L * 0.11);
      // Flanking pilasters beside window column
      wallBox(b, a, bPt, uc - wHalf - 0.34, uc - wHalf - 0.08, y0, topY, 0.02, 0.2, pilaster, 'mid');
      wallBox(b, a, bPt, uc + wHalf + 0.08, uc + wHalf + 0.34, y0, topY, 0.02, 0.2, pilaster, 'mid');
      for (let k = 0; k < floors; k++) {
        const fy = y0 + k * floorH;
        const s = fy + floorH * 0.22;
        const h = fy + floorH * 0.82;
        wallQuad(b, a, bPt, uc - wHalf, uc + wHalf, s, h, 0.03, glass, 'far');
        wallShelf(b, a, bPt, uc - wHalf - 0.06, uc + wHalf + 0.06, h - 0.04, h + 0.1, 0.02, 0.42, hood, 'mid');
      }
    }
    return;
  }

  // Main windowed facade: paired casements + projecting grey shelf hoods + vertical white pilasters
  const pier = Math.min(0.65, L * 0.08);
  const usable = L - 2 * pier;
  const bay = o.bay ?? 3.15;
  const n = Math.max(1, Math.round(usable / bay));
  const bw = usable / n;
  const winW = bw * (o.openFrac ?? 0.48);
  const hoodDepth = o.hoodDepth ?? 0.56;
  const pilEvery = o.pilasterEvery ?? (n >= 5 ? 2 : 1);

  // Corner & intermediate raised white pilasters
  for (let i = 0; i <= n; i++) {
    const isEdge = i === 0 || i === n;
    const isMajor = isEdge || i % pilEvery === 0;
    const u = isEdge ? (i === 0 ? 0.25 : L - 0.25) : pier + i * bw;
    const pw = isMajor ? 0.46 : 0.26;
    const pd = isMajor ? 0.22 : 0.12;
    wallBox(b, a, bPt, u - pw / 2, u + pw / 2, y0, topY, 0.02, pd, pilaster, isMajor ? 'far' : 'mid');
  }

  for (let k = 0; k < floors; k++) {
    const fy = y0 + k * floorH;
    const s = fy + floorH * 0.24;
    const h = fy + floorH * 0.8;
    for (let i = 0; i < n; i++) {
      const uc = pier + (i + 0.5) * bw;
      const u0 = uc - winW / 2;
      const u1 = uc + winW / 2;
      // Dark bronze window glazing
      wallQuad(b, a, bPt, u0, u1, s, h, 0.03, glass, 'far');
      // Centre dark bronze mullion dividing paired casements (flat proud strip = 2 tris)
      wallQuad(b, a, bPt, uc - 0.04, uc + 0.04, s, h, 0.07, frameSurf, 'near');
      // Projecting flat grey perforated metal shelf-hood (6 tris, visible up to 400 m!)
      wallShelf(b, a, bPt, u0 - 0.06, u1 + 0.06, h - 0.02, h + 0.09, 0.02, hoodDepth, hood, 'mid');
    }
  }
}

/** Grounded concrete plinth below lowest ground on every side so sloped sites never float. */
export function plinth(b: Builder, ring: Ring, lowY: number, topY: number, s: Surface = PAL.plinth) {
  if (topY <= lowY + 0.05) return;
  // Proud of the wall, whose own base runs down behind it
  b.prism(offset(ring, 0.06), lowY, topY, s, { top: s, reach: 'always', collide: true, occlude: true });
}

/** Ensure a clean OBB-based inset ring for stepped shoulders / rooftop plant boxes. */
export function obbBox(ring: Ring, insetU: number, insetV: number): P2[] {
  const o = obb(ring);
  return localRect(o.c, o.u, -(o.hu - insetU), o.hu - insetU, -(o.hv - insetV), o.hv - insetV);
}

/** Metres along `u` (from the origin to `towards`) and `v` (to its left on a north-up map), for buildings that are not square to the grid. */
export class Axes {
  readonly L: number;
  private o: P2;
  private u: P2;
  constructor(o: P2, towards: P2) {
    this.o = o;
    this.L = dist2(o, towards);
    this.u = [(towards[0] - o[0]) / this.L, (towards[1] - o[1]) / this.L];
  }
  at(u: number, v: number): P2 {
    const [x, z] = this.u;
    return [this.o[0] + x * u + z * v, this.o[1] + z * u - x * v];
  }
  uv(p: P2): P2 {
    const [x, z] = this.u,
      dx = p[0] - this.o[0],
      dz = p[1] - this.o[1];
    return [dx * x + dz * z, dx * z - dz * x];
  }
  rect(u0: number, u1: number, v0: number, v1: number): P2[] {
    return clean([this.at(u0, v0), this.at(u1, v0), this.at(u1, v1), this.at(u0, v1)]);
  }
  ring(p: readonly P2[]): P2[] {
    return clean(p.map(([u, v]) => this.at(u, v)));
  }
}

/** One face of a building as the viewer in front of it sees it: x runs from the left corner, `out` towards the viewer. */
export class Wall {
  readonly L: number;
  private l: P2;
  private r: P2;
  private b: Builder;
  constructor(b: Builder, left: P2, right: P2) {
    this.b = b;
    this.l = left;
    this.r = right;
    this.L = dist2(left, right);
  }
  at(x: number, y: number, out: number): P3 {
    const p = wallFrame(this.r, this.l).at(this.L - x, out);
    return [p[0], y, p[1]];
  }
  box(x0: number, x1: number, y0: number, y1: number, o0: number, o1: number, s: Surface, reach: Reach = 'mid', collide = false) {
    wallBox(this.b, this.r, this.l, this.L - x1, this.L - x0, y0, y1, o0, o1, s, reach, collide);
  }
  quad(x0: number, x1: number, y0: number, y1: number, out: number, s: Surface, reach: Reach = 'mid') {
    wallQuad(this.b, this.r, this.l, this.L - x1, this.L - x0, y0, y1, out, s, reach);
  }
  shelf(x0: number, x1: number, y0: number, y1: number, o0: number, o1: number, s: Surface, reach: Reach = 'mid') {
    wallShelf(this.b, this.r, this.l, this.L - x1, this.L - x0, y0, y1, o0, o1, s, reach);
  }
  text(str: string, x: number, y: number, height: number, out: number, surface: Surface, reach: Reach = 'near') {
    wallText(this.b, this.r, this.l, str, { fromLeft: x, y, height, out, surface, reach, depth: 0.03 });
  }
  /** A dark-framed window lying on the wall, divided into `cols` lights with one bar at `bar` of its height. */
  window(x0: number, x1: number, y0: number, y1: number, out: number, glass: Surface, frame: Surface, cols: number, bar = 0.35, reach: Reach = 'far') {
    this.quad(x0, x1, y0, y1, out, glass, reach);
    for (let i = 0; i <= cols; i++) {
      const x = lerp(x0 + 0.04, x1 - 0.04, i / cols);
      this.quad(x - 0.04, x + 0.04, y0, y1, out + 0.02, frame, 'near');
    }
    for (const y of [y0 + 0.04, lerp(y0, y1, bar), y1 - 0.04]) this.quad(x0, x1, y - 0.04, y + 0.04, out + 0.02, frame, 'near');
  }
  /** A rail of brown horizontal slats between posts. */
  slats(x0: number, x1: number, y: number, h: number, out: number, s: Surface, reach: Reach = 'mid') {
    const n = Math.round(h / 0.17);
    for (let i = 0; i < n; i++) this.box(x0, x1, y + 0.1 + (i * h) / n, y + 0.19 + (i * h) / n, out - 0.03, out + 0.03, s, 'near');
    this.quad(x0, x1, y + 0.08, y + h, out - 0.035, s, reach);
  }
  /** The same rail on a stair or ramp, its foot running from `ya` at x0 to `yb` at x1. */
  rake(x0: number, x1: number, ya: number, yb: number, h: number, out: number, s: Surface) {
    const n = Math.round(h / 0.17);
    for (let i = 0; i < n; i++) {
      const lo = 0.1 + (i * h) / n;
      quad3(this.b, [this.at(x0, ya + lo, out), this.at(x1, yb + lo, out), this.at(x1, yb + lo + 0.1, out), this.at(x0, ya + lo + 0.1, out)], null, s, 'mid');
    }
  }
}

/** A low NUS totem: orange cap over a cream board, black lettering on both faces. `along` is the way the front reads. */
export function totem(b: Builder, site: Site, at: P2, along: P2, lines: readonly string[], address: string) {
  const l = Math.hypot(along[0], along[1]),
    t: P2 = [along[0] / l, along[1] / l],
    y = site.ground(at[0], at[1]),
    end = (k: number): P2 => [at[0] + t[0] * k, at[1] + t[1] * k];
  b.prism(fat(end(-0.72), end(0.72), 0.14), y - 0.6, y + 1.65, PAL.totemCream, { reach: 'mid' });
  b.prism(fat(end(-0.74), end(0.74), 0.16), y + 1.65, y + 1.92, PAL.totemOrange, { reach: 'mid', collide: false });
  for (const k of [0.72, -0.72]) {
    const f = new Wall(b, end(-k), end(k));
    lines.forEach((s, i) => f.text(s, 0.2, y + 1.3 - i * 0.2, 0.13, 0.15, PAL.totemInk));
    f.box(0.2, 1.24, y + 0.93, y + 0.945, 0.14, 0.15, PAL.totemInk, 'near');
    f.text(address, 0.2, y + 0.8, 0.055, 0.15, PAL.totemInk);
    f.text('NUS', 1.08, y + 1.74, 0.09, 0.17, PAL.white);
  }
}
const fat = (a: P2, b: P2, half: number): P2[] => {
  const n = edgeNormal(a, b);
  return clean([
    [a[0] + n[0] * half, a[1] + n[1] * half],
    [b[0] + n[0] * half, b[1] + n[1] * half],
    [b[0] - n[0] * half, b[1] - n[1] * half],
    [a[0] - n[0] * half, a[1] - n[1] * half],
  ]);
};

/** The grey post with a shallow dish head that lights every college forecourt, about 4 m high. */
export function dishLamp(b: Builder, site: Site, [x, z]: P2) {
  const y = site.ground(x, z);
  b.column(x, z, 0.07, y - 0.3, y + 3.7, PAL.lampGrey, 'mid');
  const ring = (r: number): P2[] => clean(Array.from({ length: 10 }, (_, i): P2 => [x + r * Math.cos((i * Math.PI) / 5), z + r * Math.sin((i * Math.PI) / 5)]));
  b.sweep(ring(0.12), [[0, y + 3.6], [0.43, y + 4], [0.43, y + 4.05]], PAL.lampGrey, 'mid');
  b.prism(ring(0.55), y + 4.04, y + 4.06, PAL.lampGrey, { bottom: PAL.white, reach: 'mid', collide: false, occlude: false });
}

export { offset };
