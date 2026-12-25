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

/**
 * Palette calibrated against dossier colour samples (docs/sources/science.md).
 */
export const PAL = {
  // Walls & cladding
  panelWhite: surf('render', '#DCDBD9'),
  whiteWall: surf('render', '#E2E3E5'),
  whiteTile: surf('render', '#DEDEDE'),
  renderGrey: surf('render', '#CBCFCF'),
  s9White: surf('render', '#D4D8DB'),
  concrete: surf('concrete', '#B4B6B4'),
  rawConcrete: surf('concrete', '#9EA09C'),
  darkConcrete: surf('concrete', '#6F7270'),
  plinth: surf('concrete', '#969894'),
  // Accent bands & fascias
  s16BlueBand: surf('paint', '#4F697E'),
  ltFascia: surf('metal', '#A8ADB5'),
  ltFasciaDark: surf('metal', '#7D838B'),
  taupeGroove: surf('paint', '#9E9994'),
  roofMetal: surf('metal', '#969EA2'),
  roofDarkMetal: surf('metal', '#4D5258'),
  roofFrontierTile: surf('rooftile', '#6E727E'),
  roofDeck: surf('membrane', '#8E9290'),
  // Louvres & sunshades
  louvreBrown: surf('louvre', '#5E5858'),
  louvreS12: surf('louvre', '#787574'),
  louvreDark: surf('louvre', '#363C44'),
  louvreGrey: surf('louvre', '#787E84'),
  // Glass
  glassDark: surf('glass', '#252E3D'),
  glassBlue: surf('glass', '#1B5980'),
  glassBlueMid: surf('glass', '#3B6682'),
  glassS9: surf('glass', '#314452'),
  glassGreen: surf('glass', '#334848'),
  glassClear: surf('glass', '#6A838E'),
  // Metals & frames
  steel: surf('metal', '#8E9498'),
  steelLight: surf('metal', '#C4C8CC'),
  steelDark: surf('metal', '#393E44'),
  // Signs & accents
  signDark: surf('sign', '#2B3036'),
  signWhite: surf('sign', '#F0F2F4'),
  nusOrange: surf('paint', '#D66514'),
  nusBlue: surf('sign', '#1E4674'),
  creamSign: surf('sign', '#E6DFCE'),
  linkOrangeSoffit: surf('paint', '#BE7A34'),
  yellowSoffit: surf('paint', '#C69A3B'),
  s1aTeal: surf('paint', '#3D8A78'),
  s5RedRail: surf('paint', '#D84B4B'),
  yellowKerb: surf('paint', '#D8AE34'),
  // Frontier canteen interior & finishes
  frontierCeil: surf('paint', '#23322E'),
  frontierGreen: surf('paint', '#1F4D3A'),
  frontierOrange: surf('paint', '#C65B2B'),
  frontierOak: surf('timber', '#BA9E7B'),
  frontierTable: surf('timber', '#C4A882'),
  frontierFloor: surf('paver', '#D4CFC5'),
  frontierStrip: surf('paver', '#494E52'),
  bridgeTimber: surf('timber', '#8F6A42'),
  // Ground & paving
  pinkTile: surf('paver', '#B88D88'),
  redPaver: surf('paver', '#9C5C5E'),
  brickPath: surf('brick', '#7B5A56'),
  granitePath: surf('paver', '#A4A29C'),
  hedgeGreen: surf('hedge', '#446632'),
  hedgeMaroon: surf('hedge', '#6E383C'),
  hedgeLime: surf('hedge', '#6E8E3E'),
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
 * Standing outside facing the wall, `bPt` is on the left and `a` is on the right, so `fromLeft` is
 * measured in metres from `bPt` toward `a`.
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
    depth: o.depth ?? 0.08,
    reach: o.reach ?? 'mid',
  });
}

/** Draw a quad prism standing out from wall edge a -> b, from u0..u1 along the edge and out0..out1 along normal. */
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
  const oMin = Math.min(out0, out1);
  const oMax = Math.max(out0, out1);
  const pt = (u: number, o: number): P2 => [a[0] + t[0] * u + n[0] * o, a[1] + t[1] * u + n[1] * o];
  b.prism([pt(u0, oMin), pt(u1, oMin), pt(u1, oMax), pt(u0, oMax)], y0, y1, s, {
    reach,
    collide,
    bottom: s,
    occlude: false,
  });
}

/** Signature Science S-block horizontal louvre band on slender vertical rods. */
export function louvreBand(
  b: Builder,
  a: P2,
  bPt: P2,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  o: {
    slats?: number;
    out?: number;
    depth?: number;
    surface?: Surface;
    postStep?: number;
    postSurf?: Surface;
    reach?: Reach;
  } = {},
) {
  const slats = o.slats ?? 4;
  const out = o.out ?? 0.28;
  const depth = o.depth ?? 0.14;
  const s = o.surface ?? PAL.louvreBrown;
  const reach = o.reach ?? 'mid';
  const span = y1 - y0;
  if (span < 0.2 || u1 - u0 < 0.3) return;
  const thick = Math.max(0.06, Math.min(0.11, (span / slats) * 0.45));
  for (let i = 0; i < slats; i++) {
    const y = y0 + ((i + 0.5) / slats) * span - thick / 2;
    wallBox(b, a, bPt, u0, u1, y, y + thick, out, out + depth, s, i === 0 || i === slats - 1 ? reach : 'near');
  }
  const postStep = o.postStep ?? 3.6;
  const nPosts = Math.max(2, Math.round((u1 - u0) / postStep) + 1);
  const ps = o.postSurf ?? PAL.steel;
  for (let i = 0; i < nPosts; i++) {
    const u = lerp(u0 + 0.15, u1 - 0.15, i / Math.max(1, nPosts - 1));
    wallBox(b, a, bPt, u - 0.04, u + 0.04, y0 - 0.15, y1 + 0.15, 0.02, out + depth + 0.03, ps, 'near');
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
  const hw = Math.max(0.03, o.width / 2);
  for (let i = 0; i <= n; i++) {
    const u = u0 + i * step;
    wallBox(b, a, bPt, u - hw, u + hw, y0, y1, out, out + o.depth, o.surface, reach);
  }
}

/** Build a clean axis-aligned rectangle in a local (u, v) frame centered at `c`. */
export function localRect(c: P2, u: P2, u0: number, u1: number, v0: number, v1: number): P2[] {
  const v: P2 = [-u[1], u[0]];
  const p = (pu: number, pv: number): P2 => [c[0] + u[0] * pu + v[0] * pv, c[1] + u[1] * pu + v[1] * pv];
  return clean([p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)]);
}

/** Shallow curved barrel-vault roof over a box defined by center, axis u (along ridge), half-length hu, half-width hv. */
export function barrelVaultBox(
  b: Builder,
  c: P2,
  u: P2,
  hu: number,
  hv: number,
  yEave: number,
  rise: number,
  o: {
    roofSurf?: Surface;
    gableSurf?: Surface;
    soffitSurf?: Surface;
    segs?: number;
    thick?: number;
    reach?: Reach;
    gableGlass?: boolean;
  } = {},
) {
  const segs = o.segs ?? 10;
  const thick = o.thick ?? 0.22;
  const roof = o.roofSurf ?? PAL.roofMetal;
  const gable = o.gableSurf ?? PAL.whiteTile;
  const soffit = o.soffitSurf ?? PAL.steelLight;
  const reach = o.reach ?? 'always';
  const v: P2 = [-u[1], u[0]];
  const pt = (pu: number, pv: number, py: number): P3 => [
    c[0] + u[0] * pu + v[0] * pv,
    py,
    c[1] + u[1] * pu + v[1] * pv,
  ];
  const archY = (t: number) => yEave + rise * Math.cos((t * Math.PI) / 2);

  for (let i = 0; i < segs; i++) {
    const t0 = -1 + (2 * i) / segs;
    const t1 = -1 + (2 * (i + 1)) / segs;
    const v0 = t0 * hv;
    const v1 = t1 * hv;
    const y0 = archY(t0);
    const y1 = archY(t1);
    const tm = (t0 + t1) / 2;
    const slopeV = -((rise * Math.PI) / (2 * hv)) * Math.sin((tm * Math.PI) / 2);
    const ny = 1 / Math.hypot(1, slopeV);
    const nv = -slopeV * ny;
    const Ntop: P3 = [v[0] * nv, ny, v[1] * nv];
    const Nbot: P3 = [-Ntop[0], -Ntop[1], -Ntop[2]];
    // Top roof skin
    b.face([pt(-hu, v0, y0 + thick), pt(hu, v0, y0 + thick), pt(hu, v1, y1 + thick), pt(-hu, v1, y1 + thick)], Ntop, roof, reach);
    // Underside soffit
    b.face([pt(-hu, v1, y1), pt(hu, v1, y1), pt(hu, v0, y0), pt(-hu, v0, y0)], Nbot, soffit, 'mid');
    // End gables closing the arch
    const gs = o.gableGlass && Math.abs(tm) < 0.78 ? PAL.glassBlueMid : gable;
    b.face(
      [pt(-hu, v0, yEave), pt(-hu, v1, yEave), pt(-hu, v1, y1), pt(-hu, v0, y0)],
      [-u[0], 0, -u[1]],
      gs,
      reach,
    );
    b.face(
      [pt(hu, v1, yEave), pt(hu, v0, yEave), pt(hu, v0, y0), pt(hu, v1, y1)],
      [u[0], 0, u[1]],
      gs,
      reach,
    );
    // Fascia thickness at ends
    b.face(
      [pt(-hu, v0, y0), pt(-hu, v1, y1), pt(-hu, v1, y1 + thick), pt(-hu, v0, y0 + thick)],
      [-u[0], 0, -u[1]],
      PAL.ltFascia,
      reach,
    );
    b.face(
      [pt(hu, v1, y1), pt(hu, v0, y0), pt(hu, v0, y0 + thick), pt(hu, v1, y1 + thick)],
      [u[0], 0, u[1]],
      PAL.ltFascia,
      reach,
    );
  }
}

/** Shallow curved barrel-vault roof directly over an arbitrary polygon using its OBB. */
export function barrelRoofOnRing(
  b: Builder,
  ring: Ring,
  yEave: number,
  rise: number,
  o: {
    overhang?: number;
    roofSurf?: Surface;
    gableSurf?: Surface;
    ridgeAlongShort?: boolean;
    gableGlass?: boolean;
  } = {},
) {
  const box = obb(ring);
  const over = o.overhang ?? 0.55;
  const u = o.ridgeAlongShort ? ([-box.u[1], box.u[0]] as P2) : box.u;
  const hu = (o.ridgeAlongShort ? box.hv : box.hu) + over;
  const hv = (o.ridgeAlongShort ? box.hu : box.hv) + over;
  barrelVaultBox(b, box.c, u, hu, hv, yEave, rise, {
    roofSurf: o.roofSurf,
    gableSurf: o.gableSurf,
    gableGlass: o.gableGlass,
  });
}

/** Triple-stepped grey fascia cornice seen on LT27, LT28, LT29. */
export function steppedFascia(b: Builder, ring: Ring, yTop: number, totalH = 0.95) {
  const stepH = totalH / 3;
  b.prism(offset(ring, 0.14), yTop - totalH, yTop - 2 * stepH, PAL.ltFasciaDark, {
    bottom: PAL.ltFasciaDark,
    collide: false,
    occlude: false,
    reach: 'mid',
  });
  b.prism(offset(ring, 0.28), yTop - 2 * stepH, yTop - stepH, PAL.ltFascia, {
    bottom: PAL.ltFasciaDark,
    collide: false,
    occlude: false,
    reach: 'mid',
  });
  b.prism(offset(ring, 0.42), yTop - stepH, yTop, PAL.ltFascia, {
    top: PAL.roofMetal,
    bottom: PAL.ltFasciaDark,
    collide: false,
    occlude: false,
    reach: 'always',
  });
}

/** Rounded rectangle ring in local (u, v) frame. */
export function roundedLocalRect(
  c: P2,
  u: P2,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  r: number,
  cornerSegs = 4,
): P2[] {
  const v: P2 = [-u[1], u[0]];
  const rad = Math.min(r, (u1 - u0) / 2 - 0.1, (v1 - v0) / 2 - 0.1);
  const pts: P2[] = [];
  const corners: [number, number, number, number][] = [
    [u1 - rad, v0 + rad, -Math.PI / 2, 0],
    [u1 - rad, v1 - rad, 0, Math.PI / 2],
    [u0 + rad, v1 - rad, Math.PI / 2, Math.PI],
    [u0 + rad, v0 + rad, Math.PI, 1.5 * Math.PI],
  ];
  for (const [cu, cv, a0, a1] of corners) {
    for (let i = 0; i <= cornerSegs; i++) {
      const a = lerp(a0, a1, i / cornerSegs);
      const pu = cu + Math.cos(a) * rad;
      const pv = cv + Math.sin(a) * rad;
      pts.push([c[0] + u[0] * pu + v[0] * pv, c[1] + u[1] * pu + v[1] * pv]);
    }
  }
  return clean(pts);
}

/** Walkable elevated bridge span between p0 and p1 with deck, railings, optional roof/enclosure, and support columns. */
export function bridgeSpan(
  b: Builder,
  site: Site,
  p0: P2,
  p1: P2,
  width: number,
  yDeck: number,
  o: {
    deckSurf?: Surface;
    soffitSurf?: Surface;
    sideSurf?: Surface;
    railSurf?: Surface;
    roofH?: number;
    roofSurf?: Surface;
    enclosedGlass?: Surface;
    columnsAt?: number[]; // fractions 0..1 along span
    colRadius?: number;
    colSurf?: Surface;
    planterTop?: boolean;
  } = {},
) {
  const L = dist2(p0, p1);
  if (L < 0.5) return;
  const t: P2 = [(p1[0] - p0[0]) / L, (p1[1] - p0[1]) / L];
  const n: P2 = [-t[1], t[0]];
  const hw = width / 2;
  const pt = (f: number, side: number): P2 => [
    p0[0] + t[0] * (f * L) + n[0] * (side * hw),
    p0[1] + t[1] * (f * L) + n[1] * (side * hw),
  ];
  const deckRing = clean([pt(0, -1), pt(1, -1), pt(1, 1), pt(0, 1)]);
  b.prism(deckRing, yDeck - 0.55, yDeck, o.sideSurf ?? PAL.rawConcrete, {
    top: o.deckSurf ?? PAL.concrete,
    bottom: o.soffitSurf ?? PAL.bridgeTimber,
    reach: 'always',
  });
  // Side curbs & rails
  for (const s of [-1, 1]) {
    const edgeA = pt(0, s * 0.94);
    const edgeB = pt(1, s * 0.94);
    if (o.enclosedGlass && o.roofH) {
      b.prism(clean([pt(0, s * 0.9), pt(1, s * 0.9), pt(1, s), pt(0, s)]), yDeck, yDeck + 0.95, o.sideSurf ?? PAL.whiteWall, {
        reach: 'mid',
      });
      const [ga, gb] = outwardEdge(edgeA, edgeB, n[0] * s, n[1] * s);
      b.glazing([ga, gb], {
        y0: yDeck + 0.95,
        y1: yDeck + o.roofH - 0.2,
        bay: 2.0,
        glass: o.enclosedGlass,
        mullion: { width: 0.06, depth: 0.06, surface: PAL.steel },
        reach: 'mid',
      });
    } else {
      b.railing([edgeA, edgeB], yDeck, 1.08, o.railSurf ?? PAL.steelLight, null, false);
      if (o.planterTop) {
        b.prism(
          clean([pt(0, s * 0.85), pt(1, s * 0.85), pt(1, s * 1.06), pt(0, s * 1.06)]),
          yDeck + 0.02,
          yDeck + 0.52,
          PAL.rawConcrete,
          { top: PAL.hedgeGreen, reach: 'mid', collide: false, occlude: false },
        );
      }
    }
  }
  if (o.roofH) {
    b.prism(deckRing, yDeck + o.roofH - 0.25, yDeck + o.roofH + 0.15, o.roofSurf ?? PAL.roofMetal, {
      bottom: o.soffitSurf ?? PAL.bridgeTimber,
      reach: 'always',
      collide: false,
    });
  }
  for (const f of o.columnsAt ?? []) {
    for (const s of [-0.82, 0.82]) {
      const p = pt(f, s);
      const gy = site.ground(p[0], p[1]);
      if (yDeck - 0.55 > gy + 0.2) {
        b.column(p[0], p[1], o.colRadius ?? 0.34, gy - 0.8, yDeck - 0.5, o.colSurf ?? PAL.rawConcrete, 'mid');
      }
    }
  }
}

/** Lean-triangle canteen dining table + 4 chairs for Frontier's walk-in hall. */
export function diningTable(b: Builder, cx: number, cz: number, y: number, yaw: number, darkChair = true) {
  b.box([cx, y + 0.72, cz], [1.65, 0.06, 0.82], PAL.frontierTable, { yaw, reach: 'near', collide: false });
  b.box([cx, y, cz], [1.1, 0.72, 0.16], PAL.steelDark, { yaw, reach: 'near', collide: false });
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const chairSurf = darkChair ? PAL.steelDark : PAL.steelLight;
  for (const du of [-0.46, 0.46]) {
    for (const dv of [-0.62, 0.62]) {
      const px = cx + du * c - dv * s;
      const pz = cz + du * s + dv * c;
      b.box([px, y + 0.42, pz], [0.42, 0.05, 0.42], chairSurf, { yaw, reach: 'near', collide: false });
      b.box([px, y, pz], [0.34, 0.42, 0.34], chairSurf, { yaw, reach: 'near', collide: false });
    }
  }
}

/** HVLS industrial ceiling fan suspended from a hall ceiling. */
export function ceilingFan(b: Builder, cx: number, cz: number, yCeil: number, radius = 2.1) {
  const yHub = yCeil - 1.15;
  b.column(cx, cz, 0.05, yHub, yCeil, PAL.steel, 'near');
  b.column(cx, cz, 0.2, yHub - 0.1, yHub + 0.08, PAL.steelLight, 'near');
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    const bx = cx + Math.cos(a) * (radius * 0.55);
    const bz = cz + Math.sin(a) * (radius * 0.55);
    b.box([bx, yHub - 0.04, bz], [radius * 0.9, 0.05, 0.16], PAL.steelLight, { yaw: a, reach: 'near', collide: false });
  }
}

/** Frontier food stall bay facing outward from a -> b (outward normal = customer side). */
export function frontierStall(
  b: Builder,
  a: P2,
  bPt: P2,
  u0: number,
  u1: number,
  yFloor: number,
  ceilH: number,
  name: string,
) {
  // Back dark kitchen recess wall
  wallBox(b, a, bPt, u0, u1, yFloor, yFloor + ceilH, -3.4, -3.15, PAL.darkConcrete, 'mid', true);
  // Side divider partitions
  wallBox(b, a, bPt, u0, u0 + 0.14, yFloor, yFloor + 2.6, -3.15, 0.0, PAL.whiteWall, 'near', true);
  wallBox(b, a, bPt, u1 - 0.14, u1, yFloor, yFloor + 2.6, -3.15, 0.0, PAL.whiteWall, 'near', true);
  // White service counter with dark counter top
  wallBox(b, a, bPt, u0 + 0.14, u1 - 0.14, yFloor, yFloor + 0.92, -0.65, 0.05, PAL.whiteWall, 'near', true);
  wallBox(b, a, bPt, u0 + 0.14, u1 - 0.14, yFloor + 0.92, yFloor + 1.0, -0.7, 0.12, PAL.steelDark, 'near', false);
  // Light-oak timber bulkhead across the top (frontier-01.jpg, frontier-02.jpg)
  wallBox(b, a, bPt, u0, u1, yFloor + 2.55, yFloor + 3.55, -0.8, 0.25, PAL.frontierOak, 'mid', false);
  // Menu board backlit panel under bulkhead
  wallBox(b, a, bPt, u0 + 0.45, u1 - 0.45, yFloor + 1.95, yFloor + 2.5, -0.4, -0.25, PAL.signWhite, 'near', false);
  // Raised white uppercase stall letters on the timber bulkhead
  const L = dist2(a, bPt);
  const midU = (u0 + u1) / 2;
  const fromLeft = Math.max(0.2, L - midU - name.length * 0.14);
  wallText(b, a, bPt, name, {
    fromLeft,
    y: yFloor + 2.88,
    height: 0.34,
    out: 0.3,
    surface: PAL.signWhite,
    depth: 0.05,
    reach: 'near',
  });
}

/** NUS orange-top cream wayfinding blade sign (e.g. S13 in s13-01.jpg). */
export function bladeSign(b: Builder, x: number, z: number, yGround: number, yaw: number, label: string) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  // Main cream slab
  b.box([x, yGround, z], [1.45, 1.35, 0.16], PAL.creamSign, { yaw, reach: 'near', collide: true });
  // NUS orange top cap
  b.box([x, yGround + 1.35, z], [1.45, 0.26, 0.17], PAL.nusOrange, { yaw, reach: 'near', collide: false });
  // Label on front face
  b.text(label, {
    at: [x - c * 0.35 + s * 0.1, yGround + 0.85, z - s * 0.35 - c * 0.1],
    along: [c, s],
    height: 0.26,
    surface: PAL.signDark,
    depth: 0.04,
    reach: 'near',
  });
}
