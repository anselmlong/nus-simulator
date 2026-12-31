import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  offset,
  surf,
  type Builder,
  type P2,
  type Ring,
  type Site,
} from '../../bake/builder.ts';
import { PAL, circleRing, groundRange, polyFace, wallBox, wallText } from './kit.ts';

const BRICK_DARK = surf('brick', '#7b3e31');
const STRIPE_CREAM = surf('render', '#cfc6b8');
const TEAL_GLASS = surf('glass', '#3b6f72');
const FRAME_BROWN = surf('metal', '#6e4738');
const LOUVRE_BROWN = surf('louvre', '#784836');
const GLASS_BLOCK = surf('glass', '#9eb0ae');
const PAV_CONCRETE = surf('concrete', '#a7999c');
const IXORA_RED = surf('paint', '#c2322c');
const BIN_GREEN = surf('paint', '#2d6e3e');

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
    'dossiers/ucc-sports/mpsh-01.jpg and .audit/realism/refs/mpsh/01,02,05.jpg: MPSH 1-4 west corner, 3-storey dark red-brown brick with 3 paired pale grey-cream stripe bands, set-back upper brick clerestory box, smooth semicircular arched cream stair tower with teal-green glass window, curved cream drum with row of small top holes & balcony & glass-block base, recessed bays with glass-block headers, teal-green 4-pane brown-framed windows & brown ground louvres, entrance porch on 2 fat cream columns, 4 columnar narrow trees & red ixora hedge',
    '.audit/realism/refs/mpsh/03.jpg: MPSH 5 two-storey pebble-grey concrete pavilion with upright projecting fins along the top, dark open band behind, brick infill below, AC units, green bins',
    '.audit/realism/refs/mpsh/04.jpg: MPSH 1-4 east brick hall end with large framed translucent glass-block window behind young trees',
    'OSM w142090371 (MPSH 1-4), w54619808 (MPSH 5), w142090370 (MPSH 6) footprints',
  ],
  guesses: [
    'MPSH 1-4 north-east elevation repeats the dark red-brown brick and 3 paired cream-band treatment',
    'MPSH 6 elevations use the same red-brick, cream-band, and teal-window palette (no direct photo)',
    'exact depth of the set-back upper hall clerestory box and rooftop plant cage on MPSH 1-4, and interior hall layouts',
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

    // --- 2. MPSH 5 (w54619808): two-storey pebble-grey concrete finned pavilion (ref 03) ---
    buildConcretePavilion(b, clean(site.def('w54619808').poly), site);

    // --- 3. MPSH 6 (w142090370): sibling red-brick sports hall ---
    buildSiblingMpsh(b, clean(site.def('w142090370').poly), site, 12.2);
  },
});

function buildMpsh14(b: Builder, ring: Ring, site: Site) {
  const g = groundRange(site, ring);
  const low = g.min - 1.5;

  // Main solid 3-storey dark red-brown brick core (refs 01, 05)
  b.prism(offset(ring, -0.15), low, MPSH14_TOP, BRICK_DARK, {
    top: PAL.roofDeck,
    reach: 'always',
    collide: true,
  });
  // Thin cream roof coping around entire perimeter
  b.roof(ring, MPSH14_TOP, 0.45, PAL.roofDeck, STRIPE_CREAM);

  // Set-back taller upper red-brick clerestory box (ref 05 top-center)
  const upperRing = clean([
    [-77.0, -456.5],
    [-46.5, -445.5],
    [-39.0, -466.5],
    [-69.5, -477.5],
  ]);
  b.prism(upperRing, MPSH14_TOP - 0.3, MPSH14_UPPER, BRICK_DARK, {
    top: PAL.roofDeck,
    reach: 'always',
    collide: true,
  });
  b.roof(upperRing, MPSH14_UPPER, 0.35, PAL.roofDeck, STRIPE_CREAM);
  // Clerestory small teal-dark window rows on SW & NW faces of upper box (ref 05)
  const uSWa: P2 = [-46.5, -445.5],
    uSWb: P2 = [-77.0, -456.5];
  const uNWa: P2 = [-77.0, -456.5],
    uNWb: P2 = [-69.5, -477.5];
  for (let k = 0; k < 7; k++) {
    const u = 3.5 + k * 3.8;
    wallBox(b, uSWa, uSWb, u, u + 1.4, MPSH14_TOP + 1.2, MPSH14_TOP + 2.35, 0.02, 0.14, TEAL_GLASS, 'mid');
  }
  for (let k = 0; k < 4; k++) {
    const u = 3.0 + k * 4.5;
    wallBox(b, uNWa, uNWb, u, u + 2.8, MPSH14_TOP + 1.2, MPSH14_TOP + 2.25, 0.02, 0.14, TEAL_GLASS, 'mid');
  }
  // Paired cream stripe band around upper box base
  for (let i = 0; i < upperRing.length; i++) {
    const p = upperRing[i],
      q = upperRing[(i + 1) % upperRing.length];
    wallBox(b, p, q, 0, dist2(p, q), MPSH14_TOP + 0.45, MPSH14_TOP + 0.72, 0.02, 0.1, STRIPE_CREAM, 'mid');
  }

  // Dress every perimeter edge of MPSH 1-4
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const c = ring[(i + 1) % n];
    const len = dist2(a, c);
    if (len < 0.5) continue;
    const en = edgeNormal(a, c);

    // Three clean paired pale grey-cream brick stripe bands at each floor line (refs 01, 05)
    addCreamStripeBands(b, a, c, MPSH14_DATUM, MPSH14_TOP);

    // SOUTH-WEST MAIN FRONT FACE: v7 (-52.4,-438.9) -> v8 (-90.3,-452.6), len = 40.3 m
    if (len > 35 && en[1] > 0.85 && a[0] < -40) {
      buildMpshSouthWestFace(b, a, c, low);
      continue;
    }

    // NORTH-WEST SIDE FACE: v8 (-90.3,-452.6) -> v9 (-75.1,-494.7), len = 44.8 m
    if (len > 40 && en[0] < -0.85) {
      buildMpshNorthWestFace(b, a, c, low);
      continue;
    }

    // EAST HALL END FACE (ref 04): plain dark brick with large white-framed translucent glass-block window behind young trees
    if (len > 22 && en[0] > 0.85 && a[0] > -10) {
      const t: P2 = [(c[0] - a[0]) / len, (c[1] - a[1]) / len];
      const pt = (u: number, o: number): P2 => [a[0] + t[0] * u + en[0] * o, a[1] + t[1] * u + en[1] * o];
      const gw0 = len * 0.22,
        gw1 = len * 0.78;
      wallBox(b, a, c, gw0 - 0.8, gw1 + 0.8, MPSH14_DATUM, MPSH14_DATUM + 6.4, 0.02, 0.25, PAL.mpshCream, 'far');
      wallBox(b, a, c, gw0, gw1, MPSH14_DATUM + 0.5, MPSH14_DATUM + 5.6, 0.22, 0.34, GLASS_BLOCK, 'far');
      for (let u = gw0 + 1.5; u < gw1; u += 1.5) {
        wallBox(b, a, c, u - 0.04, u + 0.04, MPSH14_DATUM + 0.5, MPSH14_DATUM + 5.6, 0.32, 0.38, PAL.steel, 'near');
      }
      for (let k = 0; k < 5; k++) {
        const tp = pt(lerp(2.5, len - 2.5, k / 4), 4.2);
        b.tree({ x: tp[0], z: tp[1], radius: 2.1, species: 'slim' });
      }
      continue;
    }

    // Other walls: dark red-brown brick with recessed teal clerestory windows
    if (len > 10) {
      const bays = Math.max(2, Math.floor(len / 6.5));
      for (let k = 0; k < bays; k++) {
        const u0 = lerp(1.5, len - 1.5, k / bays) + 0.6;
        const u1 = lerp(1.5, len - 1.5, (k + 1) / bays) - 0.6;
        if (u1 - u0 > 1.2) {
          wallBox(b, a, c, u0, u1, MPSH14_DATUM + 8.6, MPSH14_DATUM + 10.6, 0.02, 0.14, TEAL_GLASS, 'mid');
        }
      }
    }
  }

  // Forecourt: turning circle oval grass island with palms + 4 tight columnar trees & red ixora hedge along NW wall (refs 01, 02, 05)
  buildMpshForecourt(b, site);
}

/** Three paired pale grey-cream stripe bands at L1, L2, and L3 floor lines (refs 01, 05). */
function addCreamStripeBands(b: Builder, a: P2, c: P2, datum: number, top: number) {
  const len = dist2(a, c);
  const bandGroups = [
    [datum + 3.85, datum + 4.25],
    [datum + 8.05, datum + 8.45],
    [top - 0.72, top - 0.32],
  ];
  for (const grp of bandGroups) {
    for (const y of grp) {
      if (y < top) {
        wallBox(b, a, c, 0, len, y, y + 0.2, 0.01, 0.08, STRIPE_CREAM, 'mid');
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

  // 1. Three wide recessed window bays between crisp cream square pilasters (u = 16..33 m, refs 01, 05)
  const bayStart = 15.8;
  const bayEnd = 33.2;
  const bayW = (bayEnd - bayStart) / 3;
  for (let k = 0; k < 3; k++) {
    const u0 = bayStart + k * bayW + 0.35;
    const u1 = bayStart + (k + 1) * bayW - 0.35;
    // L2 & L3 cream spandrel panels + teal-green 4-pane windows in warm brown frames
    for (const flY of [MPSH14_DATUM + 4.4, MPSH14_DATUM + 8.5]) {
      wallBox(b, a, c, u0, u1, flY, flY + 1.8, -0.05, 0.12, PAL.mpshPanel, 'always');
      wallBox(b, a, c, u0, u1, flY + 1.8, flY + 3.45, -0.05, 0.14, TEAL_GLASS, 'always');
      wallBox(b, a, c, u0, u1, flY + 1.8, flY + 1.9, 0.1, 0.2, FRAME_BROWN, 'near');
      wallBox(b, a, c, u0, u1, flY + 3.35, flY + 3.45, 0.1, 0.2, FRAME_BROWN, 'near');
      for (let m = 1; m <= 3; m++) {
        const mu = lerp(u0, u1, m / 4);
        wallBox(b, a, c, mu - 0.05, mu + 0.05, flY + 1.8, flY + 3.45, 0.1, 0.2, FRAME_BROWN, 'near');
      }
    }
    // Pink-brown metal ground doors under bay 2 & 3 (ref 05)
    if (k >= 1) {
      wallBox(b, a, c, u0 + 1.0, u0 + 3.2, MPSH14_DATUM, MPSH14_DATUM + 2.8, 0.02, 0.12, PAL.mpshDoor, 'near');
    }
  }
  // White/cream projecting square pilasters framing the 3 bays
  for (let k = 0; k <= 3; k++) {
    const pu = bayStart + k * bayW;
    wallBox(b, a, c, pu - 0.35, pu + 0.35, MPSH14_DATUM, MPSH14_TOP - 0.6, 0.05, 0.42, PAL.mpshCream, 'always');
  }

  // 2. Near west corner (u = 33.5..39.5): paired small square teal windows at L3 + glass-block transom + brick stair (ref 05)
  wallBox(b, a, c, 34.4, 35.8, MPSH14_DATUM + 9.4, MPSH14_DATUM + 11.1, 0.02, 0.14, TEAL_GLASS, 'mid');
  wallBox(b, a, c, 36.8, 38.2, MPSH14_DATUM + 9.4, MPSH14_DATUM + 11.1, 0.02, 0.14, TEAL_GLASS, 'mid');
  // Glass-block horizontal strip & pink-brown door on raised brick landing (ref 05)
  wallBox(b, a, c, 34.2, 38.4, MPSH14_DATUM + 4.8, MPSH14_DATUM + 5.7, 0.02, 0.14, GLASS_BLOCK, 'near');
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

  // 1. Two tall recessed cream bays between brick piers (u = 2.0..11.5, refs 01, 05):
  // brown horizontal louvres at foot, pale sill, cream middle, translucent glass-block header at L2, teal-green 4-pane brown-framed window at L3.
  for (let k = 0; k < 2; k++) {
    const u0 = 2.2 + k * 4.5;
    const u1 = u0 + 3.4;
    // Foot brown louvres + pale concrete sill (ref 01)
    wallBox(b, a, c, u0, u1, MPSH14_DATUM + 0.2, MPSH14_DATUM + 1.5, -0.05, 0.12, LOUVRE_BROWN, 'mid');
    wallBox(b, a, c, u0 - 0.05, u1 + 0.05, MPSH14_DATUM + 1.5, MPSH14_DATUM + 2.2, 0.02, 0.26, STRIPE_CREAM, 'mid');
    // Cream infill + glass-block upper panel (ref 01 center)
    wallBox(b, a, c, u0, u1, MPSH14_DATUM + 2.2, MPSH14_DATUM + 5.2, -0.05, 0.12, PAL.mpshPanel, 'always');
    wallBox(b, a, c, u0, u1, MPSH14_DATUM + 5.2, MPSH14_DATUM + 6.5, -0.05, 0.14, GLASS_BLOCK, 'always');
    // L2/L3 teal-green 4-pane windows in warm brown frames (ref 01, 05)
    wallBox(b, a, c, u0, u1, MPSH14_DATUM + 6.5, MPSH14_DATUM + 8.5, -0.05, 0.12, PAL.mpshPanel, 'always');
    wallBox(b, a, c, u0, u1, MPSH14_DATUM + 8.5, MPSH14_DATUM + 10.6, -0.05, 0.14, TEAL_GLASS, 'always');
    wallBox(b, a, c, u0, u1, MPSH14_DATUM + 9.5, MPSH14_DATUM + 9.6, 0.1, 0.2, FRAME_BROWN, 'near');
    for (let m = 1; m <= 3; m++) {
      const mu = lerp(u0, u1, m / 4);
      wallBox(b, a, c, mu - 0.05, mu + 0.05, MPSH14_DATUM + 8.5, MPSH14_DATUM + 10.6, 0.1, 0.2, FRAME_BROWN, 'near');
    }
  }

  // 2. ICONIC CREAM RENDERED ARCHED STAIR TOWER with smooth 12-segment semicircular arch crown (u = 12.2..16.2, refs 02, 05)
  const stU0 = 12.2;
  const stU1 = 16.2;
  const stTop = MPSH14_TOP + 1.35;
  wallBox(b, a, c, stU0, stU1, low, stTop, -0.2, 1.35, PAL.mpshCream, 'always', true);
  // Smooth semicircular arch extrusion (12 segments) using polyFace
  const archR = (stU1 - stU0) / 2;
  const archUc = (stU0 + stU1) / 2;
  const archSegs = 12;
  const fC = pt(archUc, 1.35);
  const bC = pt(archUc, -0.1);
  for (let s = 0; s < archSegs; s++) {
    const a0 = lerp(0, Math.PI, s / archSegs),
      a1 = lerp(0, Math.PI, (s + 1) / archSegs);
    const u0 = archUc - Math.cos(a0) * archR,
      u1 = archUc - Math.cos(a1) * archR;
    const y0 = stTop + Math.sin(a0) * archR,
      y1 = stTop + Math.sin(a1) * archR;
    const pF0 = pt(u0, 1.35),
      pF1 = pt(u1, 1.35);
    const pB0 = pt(u0, -0.1),
      pB1 = pt(u1, -0.1);
    const midA = (a0 + a1) / 2;
    // Front & back curved arch tympanum triangles
    polyFace(b, [[fC[0], stTop, fC[1]], [pF0[0], y0, pF0[1]], [pF1[0], y1, pF1[1]]], PAL.mpshCream, [n[0], 0, n[1]], 'always');
    polyFace(b, [[bC[0], stTop, bC[1]], [pB1[0], y1, pB1[1]], [pB0[0], y0, pB0[1]]], PAL.mpshCream, [-n[0], 0, -n[1]], 'mid');
    // Curved barrel top of the arch
    polyFace(
      b,
      [
        [pF0[0], y0, pF0[1]],
        [pB0[0], y0, pB0[1]],
        [pB1[0], y1, pB1[1]],
        [pF1[0], y1, pF1[1]],
      ],
      PAL.mpshCream,
      [-t[0] * Math.cos(midA), Math.sin(midA), -t[1] * Math.cos(midA)],
      'always',
    );
  }
  // Tall full-height teal-green arched window slot running up the stair tower (refs 02, 05)
  wallBox(b, a, c, archUc - 0.85, archUc + 0.85, MPSH14_DATUM + 0.8, stTop + 0.9, 1.25, 1.48, TEAL_GLASS, 'always');
  for (let y = MPSH14_DATUM + 2.2; y < stTop + 0.6; y += 1.8) {
    wallBox(b, a, c, archUc - 0.85, archUc + 0.85, y, y + 0.09, 1.44, 1.54, FRAME_BROWN, 'near');
  }
  wallBox(b, a, c, archUc - 0.05, archUc + 0.05, MPSH14_DATUM + 0.8, stTop + 0.9, 1.44, 1.54, FRAME_BROWN, 'near');
  // Rooftop plant enclosure tucked right behind the stair tower (ref 05 top center-left)
  wallBox(b, a, c, stU0 - 0.4, stU1 + 0.4, MPSH14_TOP, stTop + 0.4, -7.2, -0.2, PAL.mpshCream, 'mid');

  // 3. CREAM CURVED DRUM WITH TOP ROW OF SMALL HOLES, BALCONY & GLASS-BLOCK BAND (u = 25..38, refs 02, 05 far left)
  const drumC = pt(31.5, 0.2);
  const drumR = 6.2;
  const drumRing = circleRing(drumC[0], drumC[1], drumR, 18);
  const drumTop = MPSH14_DATUM + 10.6;
  b.prism(drumRing, low, MPSH14_DATUM + 2.4, PAL.mpshCream, { reach: 'always', collide: true });
  b.prism(offset(drumRing, -0.25), MPSH14_DATUM + 2.4, MPSH14_DATUM + 6.4, GLASS_BLOCK, {
    reach: 'always',
    collide: true,
  });
  b.prism(drumRing, MPSH14_DATUM + 6.4, MPSH14_DATUM + 8.6, PAL.mpshCream, { reach: 'always', collide: true });
  b.prism(offset(drumRing, -0.8), MPSH14_DATUM + 8.6, drumTop - 1.3, PAL.mpshWindow, { reach: 'mid', collide: false });
  b.prism(drumRing, drumTop - 1.3, drumTop, PAL.mpshCream, { top: PAL.roofDeck, reach: 'always', collide: true });
  // Iconic row of 6 small recessed holes along the top cream parapet ring of the curved drum (refs 02, 05)
  const outAng = Math.atan2(n[1], n[0]);
  for (let h = -2.5; h <= 2.5; h += 1.0) {
    const ang = outAng + h * 0.28;
    const hx = drumC[0] + Math.cos(ang) * (drumR + 0.04);
    const hz = drumC[1] + Math.sin(ang) * (drumR + 0.04);
    b.box([hx, drumTop - 0.85, hz], [0.42, 0.42, 0.16], PAL.mpshWindow, {
      yaw: ang + Math.PI / 2,
      reach: 'mid',
      collide: false,
    });
  }
  b.railing(drumRing, MPSH14_DATUM + 8.6, 0.95, PAL.railDark, null, true);
}

function buildMpshForecourt(b: Builder, site: { ground(x: number, z: number): number }) {
  // Oval grass island in the asphalt turning circle south of MPSH 1-4 (ref 05 bottom right)
  const islC: P2 = [-76.5, -431.5];
  const islY = site.ground(islC[0], islC[1]);
  const islRing: P2[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    islRing.push([islC[0] + Math.cos(a) * 5.2, islC[1] + Math.sin(a) * 2.8]);
  }
  b.prism(clean(islRing), islY - 0.4, islY + 0.16, PAL.mpshCream, { top: PAL.foliage, reach: 'near', occlude: false });
  b.planting(offset(clean(islRing), -0.4), { y: islY + 0.15, size: 0.7, density: 1.0 });

  // Four upright dark narrow columnar trees standing tight against the NW wall between bays + red ixora hedge below (refs 01, 02, 05)
  for (const [tx, tz, r] of [
    [-91.2, -456.5, 2.0],
    [-89.0, -463.0, 2.1],
    [-86.4, -470.5, 2.1],
    [-83.8, -478.0, 2.2],
  ] as const) {
    b.tree({ x: tx, z: tz, radius: r, species: 'slim' });
  }
  // Low red-flowered ixora hedge along the NW wall foot (refs 01, 02)
  const hedgeRing = clean([
    [-92.2, -454.5],
    [-89.8, -453.8],
    [-82.2, -478.5],
    [-84.5, -479.2],
  ]);
  b.planting(hedgeRing, { size: 0.95, density: 2.2 });
  for (let k = 0; k < 8; k++) {
    const hx = lerp(-91.2, -83.6, k / 7);
    const hz = lerp(-455.2, -478.0, k / 7);
    const hy = site.ground(hx, hz);
    b.box([hx, hy + 0.65, hz], [0.45, 0.25, 0.45], IXORA_RED, { yaw: k * 0.5, reach: 'near', collide: false });
  }
  // Small pygmy date palms near the turning circle foreground (ref 05 bottom)
  for (const [px, pz] of [
    [-96, -440],
    [-86, -434],
    [-70, -424],
  ] as P2[]) {
    b.tree({ x: px, z: pz, radius: 2.2, species: 'palm' });
  }
}

/** MPSH 5 (w54619808): two-storey pebble-grey concrete pavilion with upright projecting fins, dark open upper band & brick infill below (ref 03). */
function buildConcretePavilion(b: Builder, ring: Ring, site: Site) {
  const g = groundRange(site, ring);
  const datum = g.min + 0.25;
  const l2 = datum + 3.6;
  const top = datum + 9.2;
  const low = g.min - 1.5;

  // Lower storey: recessed brick infill & white columns (ref 03 bottom)
  b.prism(offset(ring, -0.55), low, l2, BRICK_DARK, { reach: 'always', collide: true });
  // Upper storey: pebble-grey concrete apron + recessed dark open gallery band + upper beam (ref 03)
  b.prism(ring, l2, l2 + 2.3, PAV_CONCRETE, { bottom: PAV_CONCRETE, reach: 'always', collide: true });
  b.prism(offset(ring, -1.6), l2 + 2.3, top - 1.0, PAL.mpshWindow, { reach: 'always', collide: true });
  b.prism(ring, top - 1.0, top, PAV_CONCRETE, { top: PAL.roofDeck, bottom: PAV_CONCRETE, reach: 'always', collide: true });

  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      c = ring[(i + 1) % ring.length],
      len = dist2(a, c);
    if (len < 12) continue;
    const t: P2 = [(c[0] - a[0]) / len, (c[1] - a[1]) / len];
    const en = edgeNormal(a, c);
    const pt = (u: number, o: number): P2 => [a[0] + t[0] * u + en[0] * o, a[1] + t[1] * u + en[1] * o];

    // Upright projecting concrete fins extending above the parapet along the upper storey (ref 03)
    const nFins = Math.max(3, Math.round(len / 7.5));
    for (let k = 0; k <= nFins; k++) {
      const u = lerp(1.5, len - 1.5, k / nFins);
      wallBox(b, a, c, u - 0.16, u + 0.16, l2 + 2.3, top + 1.05, -1.5, 0.3, PAV_CONCRETE, 'always');
      // Slim white structural piers below
      wallBox(b, a, c, u - 0.24, u + 0.24, low, l2, -0.5, 0.05, PAL.mpshCream, 'mid');
    }
    // AC condenser units & pair of green wheelie bins on the north-east drive side (ref 03 right)
    if (en[1] < -0.5 && len > 40) {
      for (const au of [len * 0.35, len * 0.41, len * 0.46]) {
        wallBox(b, a, c, au, au + 0.9, datum + 0.2, datum + 1.35, -0.4, 0.1, PAL.whiteMetal, 'near');
      }
      for (const bu of [len * 0.12, len * 0.16]) {
        const bp = pt(bu, 1.4);
        b.box([bp[0], datum, bp[1]], [1.1, 1.25, 0.9], BIN_GREEN, { yaw: Math.atan2(t[1], t[0]), reach: 'near' });
      }
    }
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

  b.prism(offset(ring, -0.15), low, top, BRICK_DARK, {
    top: PAL.roofDeck,
    reach: 'always',
    collide: true,
  });
  b.roof(ring, top, 0.45, PAL.roofDeck, STRIPE_CREAM);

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
          wallBox(b, a, c, u0, u1, datum + 5.8, datum + 7.4, -0.02, 0.14, TEAL_GLASS, 'mid');
          wallBox(b, a, c, u0, u1, datum + 8.6, datum + 10.6, -0.02, 0.14, TEAL_GLASS, 'mid');
        }
      }
    }
  }
}
