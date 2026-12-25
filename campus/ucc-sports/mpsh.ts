import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  offset,
  type Builder,
  type P2,
  type Ring,
  type Site,
} from '../../bake/builder.ts';
import { PAL, circleRing, groundRange, polyFace, wallBox, wallText } from './kit.ts';

/**
 * Multi-Purpose Sports Halls: MPSH 1 - 4 (w142090371), MPSH 5 (w54619808), MPSH 6 (w142090370).
 *
 * MPSH 1 - 4's west corner, north-west and south-west faces, arched cream stair tower,
 * curved glass-block drum, horizontal cream brick stripe bands, set-back upper brick hall
 * volume, and main entrance porch ("MULTI-PURPOSE SPORTS HALL") are modelled closely from
 * mpsh-01.jpg. MPSH 5 and 6 follow the same red-brick and cream-band architectural family.
 */
const MPSH14_DATUM = 13.3; // West & SW ground ~12.8..13.6 m
const MPSH14_TOP = MPSH14_DATUM + 12.9; // 26.2 m (3 storeys)
const MPSH14_UPPER = MPSH14_TOP + 3.4; // 29.6 m (set-back upper brick box in mpsh-01.jpg)

export default defineBuilding({
  id: 'ucc-sports-mpsh',
  replaces: ['w142090371', 'w54619808', 'w142090370'],
  sources: [
    'dossiers/ucc-sports/mpsh-01.jpg: MPSH 1-4 west corner, 3-storey red-brown brick with thin horizontal cream brick stripe bands, set-back upper brick clerestory box, NW arched cream stair tower with full-height arched window, NW cream curved drum with balcony & glass-block panel, SW 3-bay cream pilasters with bronze window strips over cream spandrels, external brick stair & pink-brown metal doors, entrance porch on 2 stout beige round columns with dark half-round fascia and MULTI-PURPOSE SPORTS HALL lettering, turning circle oval island and columnar trees',
    'OSM w142090371 (MPSH 1-4), w54619808 (MPSH 5), w142090370 (MPSH 6) footprints',
  ],
  guesses: [
    'MPSH 1-4 north-east and east elevations repeat the red-brick and cream-band treatment',
    'MPSH 5 and MPSH 6 elevations use the same red-brick, cream-band, and bronze-window palette (no direct photo)',
    'exact depth of the set-back upper hall clerestory box on MPSH 1-4',
  ],
  clearTrees: [
    // Keep camera sightline from Valour House (-151,-436) to MPSH 1-4 west corner clear; we plant the exact columnar evergreens & palms
    clean([
      [-155, -455],
      [-155, -415],
      [-60, -420],
      [-60, -500],
      [-115, -505],
    ]),
  ],
  build(b, site) {
    // --- 1. MPSH 1 - 4 (w142090371) ---
    buildMpsh14(b, clean(site.def('w142090371').poly), site);

    // --- 2. MPSH 5 (w54619808) & MPSH 6 (w142090370) ---
    buildSiblingMpsh(b, clean(site.def('w54619808').poly), site, 12.2);
    buildSiblingMpsh(b, clean(site.def('w142090370').poly), site, 12.2);
  },
});

function buildMpsh14(b: Builder, ring: Ring, site: Site) {
  const g = groundRange(site, ring);
  const low = g.min - 1.5;

  // Main solid 3-storey red-brown brick core
  b.prism(offset(ring, -0.15), low, MPSH14_TOP, PAL.mpshBrick, {
    top: PAL.roofDeck,
    reach: 'always',
    collide: true,
  });
  // Thin cream roof coping around entire perimeter (mpsh-01.jpg)
  b.roof(ring, MPSH14_TOP, 0.45, PAL.roofDeck, PAL.mpshCream);

  // Set-back taller upper red-brick clerestory box (mpsh-01.jpg top-center)
  // Sits along the SW/central spine set back ~5 m from the west corner & SW edge
  const upperRing = clean([
    [-77.0, -456.5],
    [-46.5, -445.5],
    [-39.0, -466.5],
    [-69.5, -477.5],
  ]);
  b.prism(upperRing, MPSH14_TOP - 0.3, MPSH14_UPPER, PAL.mpshBrick, {
    top: PAL.roofDeck,
    reach: 'always',
    collide: true,
  });
  b.roof(upperRing, MPSH14_UPPER, 0.35, PAL.roofDeck, PAL.mpshCream);
  // Clerestory small dark window rows on SW & NW faces of upper box (mpsh-01.jpg)
  const uSWa: P2 = [-46.5, -445.5],
    uSWb: P2 = [-77.0, -456.5];
  const uNWa: P2 = [-77.0, -456.5],
    uNWb: P2 = [-69.5, -477.5];
  for (let k = 0; k < 7; k++) {
    const u = 3.5 + k * 3.8;
    wallBox(b, uSWa, uSWb, u, u + 1.4, MPSH14_TOP + 1.2, MPSH14_TOP + 2.35, 0.02, 0.14, PAL.mpshWindow, 'mid');
  }
  for (let k = 0; k < 4; k++) {
    const u = 3.0 + k * 4.5;
    wallBox(b, uNWa, uNWb, u, u + 2.8, MPSH14_TOP + 1.2, MPSH14_TOP + 2.25, 0.02, 0.14, PAL.mpshWindow, 'mid');
  }
  // Cream stripe band around upper box base
  for (let i = 0; i < upperRing.length; i++) {
    const p = upperRing[i],
      q = upperRing[(i + 1) % upperRing.length];
    wallBox(b, p, q, 0, dist2(p, q), MPSH14_TOP + 0.45, MPSH14_TOP + 0.72, 0.02, 0.1, PAL.mpshCream, 'mid');
  }

  // Dress every perimeter edge of MPSH 1-4
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const c = ring[(i + 1) % n];
    const len = dist2(a, c);
    if (len < 0.5) continue;
    const en = edgeNormal(a, c);

    // Signature horizontal cream brick stripe groups wrapping all walls at each floor line (mpsh-01.jpg)
    addCreamStripeBands(b, a, c, MPSH14_DATUM, MPSH14_TOP);

    // SOUTH-WEST MAIN FRONT FACE: v7 (-52.4,-438.9) -> v8 (-90.3,-452.6), len = 40.3 m, en = (-0.34, 0.94)
    if (len > 35 && en[1] > 0.85 && a[0] < -40) {
      buildMpshSouthWestFace(b, a, c, low);
      continue;
    }

    // NORTH-WEST SIDE FACE: v8 (-90.3,-452.6) -> v9 (-75.1,-494.7), len = 44.8 m, en = (-0.94, -0.34)
    if (len > 40 && en[0] < -0.85) {
      buildMpshNorthWestFace(b, a, c, low);
      continue;
    }

    // Other walls: clean red-brick with simple recessed bronze clerestory windows
    if (len > 10) {
      const bays = Math.max(2, Math.floor(len / 6.5));
      for (let k = 0; k < bays; k++) {
        const u0 = lerp(1.5, len - 1.5, k / bays) + 0.6;
        const u1 = lerp(1.5, len - 1.5, (k + 1) / bays) - 0.6;
        if (u1 - u0 > 1.2) {
          wallBox(b, a, c, u0, u1, MPSH14_DATUM + 8.6, MPSH14_DATUM + 10.6, 0.02, 0.14, PAL.mpshWindow, 'mid');
        }
      }
    }
  }

  // Forecourt: turning circle oval grass island with pygmy palms + 3 columnar evergreen trees along NW wall (mpsh-01.jpg)
  buildMpshForecourt(b, site);
}

function addCreamStripeBands(b: Builder, a: P2, c: P2, datum: number, top: number) {
  const len = dist2(a, c);
  // 3 groups of paired thin cream stripes: L1 plinth, L2 floor, L3 floor, and top frieze
  const bandGroups = [
    [datum + 1.0, datum + 1.35],
    [datum + 4.2, datum + 4.55, datum + 4.9],
    [datum + 8.3, datum + 8.65, datum + 9.0],
    [top - 0.55, top - 0.22],
  ];
  for (const grp of bandGroups) {
    for (const y of grp) {
      if (y < top) {
        wallBox(b, a, c, 0, len, y, y + 0.16, 0.01, 0.08, PAL.mpshCream, 'mid');
      }
    }
  }
}

function buildMpshSouthWestFace(b: Builder, a: P2, c: P2, low: number) {
  // a = (-52.4, -438.9) east end, c = (-90.3, -452.6) west corner (len = 40.3 m)
  // Note: u = 0 is EAST (porch end), u = 40.3 is WEST CORNER!
  const len = dist2(a, c);
  const t: P2 = [(c[0] - a[0]) / len, (c[1] - a[1]) / len];
  const n = edgeNormal(a, c); // Facing SSW
  const pt = (u: number, o: number): P2 => [a[0] + t[0] * u + n[0] * o, a[1] + t[1] * u + n[1] * o];

  // 1. Three wide recessed window bays between crisp white/cream square pilasters (u = 16..33 m, mpsh-01.jpg center-right)
  const bayStart = 15.8;
  const bayEnd = 33.2;
  const bayW = (bayEnd - bayStart) / 3;
  for (let k = 0; k < 3; k++) {
    const u0 = bayStart + k * bayW + 0.35;
    const u1 = bayStart + (k + 1) * bayW - 0.35;
    // L2 & L3 cream spandrel panels + bronze 4-pane window strips
    for (const flY of [MPSH14_DATUM + 4.4, MPSH14_DATUM + 8.5]) {
      wallBox(b, a, c, u0, u1, flY, flY + 1.8, -0.05, 0.12, PAL.mpshPanel, 'always');
      wallBox(b, a, c, u0, u1, flY + 1.8, flY + 3.45, -0.05, 0.14, PAL.mpshWindow, 'always');
      // Slim vertical window mullions dividing into 4 panes
      for (let m = 1; m <= 3; m++) {
        const mu = lerp(u0, u1, m / 4);
        wallBox(b, a, c, mu - 0.05, mu + 0.05, flY + 1.8, flY + 3.45, 0.1, 0.18, PAL.mpshCream, 'near');
      }
    }
    // Pink-brown metal ground doors under bay 2 & 3 (mpsh-01.jpg)
    if (k >= 1) {
      wallBox(b, a, c, u0 + 1.0, u0 + 3.2, MPSH14_DATUM, MPSH14_DATUM + 2.8, 0.02, 0.12, PAL.mpshDoor, 'near');
    }
  }
  // White/cream projecting square pilasters framing the 3 bays
  for (let k = 0; k <= 3; k++) {
    const pu = bayStart + k * bayW;
    wallBox(b, a, c, pu - 0.35, pu + 0.35, MPSH14_DATUM, MPSH14_TOP - 0.6, 0.05, 0.42, PAL.mpshCream, 'always');
  }

  // 2. Near west corner (u = 33.5..39.5): paired small square bronze windows at L3 + glass-block transom + brick stair (mpsh-01.jpg)
  wallBox(b, a, c, 34.4, 35.8, MPSH14_DATUM + 9.4, MPSH14_DATUM + 11.1, 0.02, 0.14, PAL.mpshWindow, 'mid');
  wallBox(b, a, c, 36.8, 38.2, MPSH14_DATUM + 9.4, MPSH14_DATUM + 11.1, 0.02, 0.14, PAL.mpshWindow, 'mid');
  // Glass-block horizontal strip & pink-brown door on raised brick landing (mpsh-01.jpg)
  wallBox(b, a, c, 34.2, 38.4, MPSH14_DATUM + 4.8, MPSH14_DATUM + 5.7, 0.02, 0.14, PAL.mpshGlassBlock, 'near');
  wallBox(b, a, c, 35.4, 37.2, MPSH14_DATUM + 1.2, MPSH14_DATUM + 3.9, 0.02, 0.14, PAL.mpshDoor, 'near');
  // External brick landing + short stair + steel handrail
  wallBox(b, a, c, 34.4, 38.8, low, MPSH14_DATUM + 1.2, 0.05, 2.2, PAL.mpshBrickDark, 'near', true);
  b.stairs(pt(33.6, 1.3), pt(34.9, 1.3), 1.6, MPSH14_DATUM - 0.2, MPSH14_DATUM + 1.2, PAL.mpshPave);
  b.railing([pt(34.4, 2.15), pt(38.7, 2.15), pt(38.7, 0.15)], MPSH14_DATUM + 1.2, 0.95, PAL.railDark);

  // 3. MAIN ENTRANCE PORCH near east end of SW face (u = 5.0..15.6 m, clear of v5-v7 return, mpsh-01.jpg right)
  const pU0 = 5.0;
  const pU1 = 15.6;
  const pOut = 6.2;
  const porchY = MPSH14_DATUM + 4.4;
  // Brick-paved porch platform
  wallBox(b, a, c, pU0 - 0.5, pU1 + 0.5, low, MPSH14_DATUM + 0.18, 0.0, pOut + 1.0, PAL.mpshPave, 'mid', true);
  // Two stout beige cylindrical columns supporting the porch front (mpsh-01.jpg)
  for (const cu of [pU0 + 1.2, pU1 - 1.2]) {
    const cp = pt(cu, pOut - 0.65);
    b.column(cp[0], cp[1], 0.48, MPSH14_DATUM + 0.1, porchY, PAL.mpshCream, 'always');
  }
  // Pale horizontal beam carrying "MULTI-PURPOSE SPORTS HALL" text (mpsh-01.jpg)
  wallBox(b, a, c, pU0, pU1, porchY, porchY + 0.72, 0.0, pOut, PAL.mpshPorchBeam, 'always', true);
  // Half-round dark-grey metal curved fascia hood capping the porch (mpsh-01.jpg)
  const hoodSegs = 6;
  const hoodR = 0.62;
  const hoodCy = porchY + 0.72 + hoodR * 0.5;
  for (let s = 0; s < hoodSegs; s++) {
    const a0 = lerp(-Math.PI * 0.45, Math.PI * 0.45, s / hoodSegs);
    const a1 = lerp(-Math.PI * 0.45, Math.PI * 0.45, (s + 1) / hoodSegs);
    const o0 = pOut + Math.cos(a0) * hoodR;
    const o1 = pOut + Math.cos(a1) * hoodR;
    const y0 = hoodCy + Math.sin(a0) * hoodR;
    const y1 = hoodCy + Math.sin(a1) * hoodR;
    const q0 = pt(pU0 - 0.15, o0),
      q1 = pt(pU1 + 0.15, o0),
      q2 = pt(pU1 + 0.15, o1),
      q3 = pt(pU0 - 0.15, o1);
    polyFace(b, [[q0[0], y0, q0[1]], [q1[0], y0, q1[1]], [q2[0], y1, q2[1]], [q3[0], y1, q3[1]]], PAL.mpshPorch, [n[0], Math.sin((a0 + a1) / 2), n[1]], 'always');
  }
  // Flat porch roof deck behind the curved fascia
  wallBox(b, a, c, pU0 - 0.1, pU1 + 0.1, porchY + 0.72, porchY + 1.38, -0.2, pOut + 0.05, PAL.mpshPorch, 'always');
  // Recessed dark entrance lobby doors behind porch
  wallBox(b, a, c, pU0 + 1.5, pU1 - 1.5, MPSH14_DATUM + 0.15, porchY, -0.1, 0.15, PAL.mpshWindow, 'mid');

  // Raised dark capitals "MULTI-PURPOSE SPORTS HALL" centered on the porch beam (mpsh-01.jpg)
  const beamA = pt(pU0, pOut + 0.04);
  const beamB = pt(pU1, pOut + 0.04);
  wallText(b, beamA, beamB, 'MULTI-PURPOSE SPORTS HALL', {
    fromLeft: 1.0,
    y: porchY + 0.18,
    height: 0.32,
    out: 0.14,
    depth: 0.05,
    surface: PAL.signDark,
    font: 'helvetiker_bold',
    spacing: 1.04,
    reach: 'mid',
  });
}

function buildMpshNorthWestFace(b: Builder, a: P2, c: P2, low: number) {
  // a = (-90.3, -452.6) west corner -> c = (-75.1, -494.7) north corner (len = 44.8 m)
  // u = 0 is WEST CORNER, u = 44.8 is NORTH CORNER!
  const len = dist2(a, c);
  const t: P2 = [(c[0] - a[0]) / len, (c[1] - a[1]) / len];
  const n = edgeNormal(a, c); // Facing WNW
  const pt = (u: number, o: number): P2 => [a[0] + t[0] * u + n[0] * o, a[1] + t[1] * u + n[1] * o];

  // 1. Two recessed window bays right of the arched stair tower (u = 2.0..11.5, mpsh-01.jpg center-left)
  for (let k = 0; k < 2; k++) {
    const u0 = 2.2 + k * 4.5;
    const u1 = u0 + 3.4;
    for (const flY of [MPSH14_DATUM + 4.4, MPSH14_DATUM + 8.5]) {
      wallBox(b, a, c, u0, u1, flY, flY + 1.5, -0.05, 0.12, PAL.mpshPanel, 'always');
      wallBox(b, a, c, u0, u1, flY + 1.5, flY + 3.4, -0.05, 0.14, PAL.mpshWindow, 'always');
      wallBox(b, a, c, (u0 + u1) / 2 - 0.06, (u0 + u1) / 2 + 0.06, flY + 1.5, flY + 3.4, 0.1, 0.18, PAL.mpshCream, 'near');
    }
  }

  // 2. ICONIC CREAM RENDERED ARCHED STAIR TOWER rising above parapet (u = 12.2..16.2, mpsh-01.jpg left-center)
  const stU0 = 12.2;
  const stU1 = 16.2;
  const stTop = MPSH14_TOP + 1.35;
  // Main cream vertical tower projection
  wallBox(b, a, c, stU0, stU1, low, stTop, -0.2, 1.35, PAL.mpshCream, 'always', true);
  // Semicircular arched crown above stTop
  const archR = (stU1 - stU0) / 2;
  const archUc = (stU0 + stU1) / 2;
  const archSegs = 6;
  for (let s = 0; s < archSegs; s++) {
    const f0 = s / archSegs,
      f1 = (s + 1) / archSegs;
    const ang0 = lerp(0, Math.PI, f0),
      ang1 = lerp(0, Math.PI, f1);
    const au0 = archUc - Math.cos(ang0) * archR;
    const au1 = archUc - Math.cos(ang1) * archR;
    const ay0 = stTop + Math.sin(ang0) * (archR * 0.85);
    const ay1 = stTop + Math.sin(ang1) * (archR * 0.85);
    const yMid = Math.max(ay0, ay1);
    if (yMid > stTop + 0.06) {
      wallBox(b, a, c, Math.min(au0, au1), Math.max(au0, au1), stTop, yMid, -0.1, 1.35, PAL.mpshCream, 'always');
    }
  }
  // Tall narrow full-height arched bronze-glazed window slot running up the stair tower (mpsh-01.jpg)
  wallBox(b, a, c, archUc - 0.85, archUc + 0.85, MPSH14_DATUM + 0.8, stTop + 0.9, 1.25, 1.48, PAL.mpshWindow, 'always');
  // Horizontal floor transoms across the tall stair window
  for (let y = MPSH14_DATUM + 2.5; y < stTop + 0.4; y += 2.2) {
    wallBox(b, a, c, archUc - 0.85, archUc + 0.85, y, y + 0.1, 1.44, 1.54, PAL.mpshCream, 'near');
  }

  // 3. CREAM CURVED DRUM WITH BALCONY & CURVED GLASS-BLOCK PANEL on far left (u = 25..38, mpsh-01.jpg far left)
  const drumC = pt(31.5, 0.2);
  const drumR = 6.2;
  const drumRing = circleRing(drumC[0], drumC[1], drumR, 18);
  const drumTop = MPSH14_DATUM + 10.6;
  // Lower cream base + curved translucent glass-block wall (L1-L2) + curved upper balcony parapet (L3)
  b.prism(drumRing, low, MPSH14_DATUM + 2.4, PAL.mpshCream, { reach: 'always', collide: true });
  b.prism(offset(drumRing, -0.25), MPSH14_DATUM + 2.4, MPSH14_DATUM + 6.4, PAL.mpshGlassBlock, {
    reach: 'always',
    collide: true,
  });
  b.prism(drumRing, MPSH14_DATUM + 6.4, MPSH14_DATUM + 8.6, PAL.mpshCream, { reach: 'always', collide: true });
  // Recessed dark balcony opening under top cream ring beam (mpsh-01.jpg far left)
  b.prism(offset(drumRing, -0.8), MPSH14_DATUM + 8.6, drumTop - 1.2, PAL.mpshWindow, { reach: 'mid', collide: false });
  b.prism(drumRing, drumTop - 1.2, drumTop, PAL.mpshCream, { top: PAL.roofDeck, reach: 'always', collide: true });
  // Balcony curved dark metal railing
  b.railing(drumRing, MPSH14_DATUM + 8.6, 0.95, PAL.railDark, null, true);
}

function buildMpshForecourt(b: Builder, site: { ground(x: number, z: number): number }) {
  // Oval grass island in the asphalt turning circle south of MPSH 1-4 (mpsh-01.jpg bottom right)
  const islC: P2 = [-76.5, -431.5];
  const islY = site.ground(islC[0], islC[1]);
  const islRing: P2[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    islRing.push([islC[0] + Math.cos(a) * 5.2, islC[1] + Math.sin(a) * 2.8]);
  }
  b.prism(clean(islRing), islY - 0.4, islY + 0.16, PAL.mpshCream, { top: PAL.foliage, reach: 'near', occlude: false });
  b.planting(offset(clean(islRing), -0.4), { y: islY + 0.15, size: 0.7, density: 1.0 });

  // Three neat tall columnar evergreen trees lined up along the NW face (mpsh-01.jpg bottom left)
  for (const [tx, tz, r] of [
    [-91.5, -460.0, 2.3],
    [-88.5, -468.5, 2.4],
    [-85.5, -477.0, 2.5],
  ] as const) {
    b.tree({ x: tx, z: tz, radius: r, species: 'ornamental' });
  }
  // Small pygmy date palms near the turning circle foreground (mpsh-01.jpg bottom)
  for (const [px, pz] of [
    [-96, -440],
    [-86, -434],
    [-70, -424],
  ] as P2[]) {
    b.tree({ x: px, z: pz, radius: 2.2, species: 'palm' });
  }
}

function buildSiblingMpsh(
  b: Builder,
  ring: Ring,
  site: Site,
  height: number,
) {
  const g = groundRange(site, ring);
  const datum = g.min + 0.3;
  const top = datum + height;
  const low = g.min - 1.5;

  b.prism(offset(ring, -0.15), low, top, PAL.mpshBrick, {
    top: PAL.roofDeck,
    reach: 'always',
    collide: true,
  });
  b.roof(ring, top, 0.45, PAL.roofDeck, PAL.mpshCream);

  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const c = ring[(i + 1) % ring.length];
    const len = dist2(a, c);
    if (len < 1.5) continue;
    addCreamStripeBands(b, a, c, datum, top);
    if (len > 12) {
      const bays = Math.max(2, Math.floor(len / 7.5));
      for (let k = 0; k < bays; k++) {
        const u0 = lerp(1.5, len - 1.5, k / bays) + 0.6;
        const u1 = lerp(1.5, len - 1.5, (k + 1) / bays) - 0.6;
        if (u1 - u0 > 1.5) {
          wallBox(b, a, c, u0, u1, datum + 4.4, datum + 5.8, -0.02, 0.12, PAL.mpshPanel, 'mid');
          wallBox(b, a, c, u0, u1, datum + 5.8, datum + 7.4, -0.02, 0.14, PAL.mpshWindow, 'mid');
          wallBox(b, a, c, u0, u1, datum + 8.6, datum + 10.6, -0.02, 0.14, PAL.mpshWindow, 'mid');
        }
      }
    }
  }
}
