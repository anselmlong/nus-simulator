import { clean, defineBuilding, surf, type Builder, type P3 } from '../../bake/builder.ts';
import { Draft, Frame, strut, wall } from './kit.ts';

/** Plan frame: u runs east-south-east along Lower Kent Ridge Road, +v faces the road. */
const C = new Frame(19.5);
const PITCH = 0.9; // Steep ~42° terracotta clay-tile gables (01–05.jpg)

// Sampled daylight palette from refs/university-health-centre/01.jpg–06.jpg
const CREAM = surf('render', '#eae6df'),
  SOFFIT = surf('render', '#e3dfd7'),
  TYMPANUM = surf('render', '#dcd8ce'),
  TILE = surf('rooftile', '#9e4a38'),
  RIDGE = surf('rooftile', '#823929'),
  TRUSS = surf('timber', '#362a24'),
  BRICK = surf('brick', '#9e4a36'),
  GLASS = surf('glass', '#2c3331'),
  MULLION = surf('metal', '#7c8082'),
  HEDGE = surf('hedge', '#2f5023'),
  PAVER_GREY = surf('paver', '#a9a6a0'),
  PAVER_CREAM = surf('paver', '#dedad0'),
  STEEL = surf('metal', '#a7abae'),
  POT = surf('render', '#3a3430'),
  NAVY_SIGN = surf('sign', '#245282'),
  NAVY_COLLAR = surf('metal', '#1c4068'),
  GLOW = surf('sign', '#f4efe2');

export default defineBuilding({
  id: 'university-health-centre',
  replaces: ['w54583487'],
  sources: [
    'refs/university-health-centre/01.jpg, 03.jpg, 04.jpg (2022–2023 KartaView): 1-storey east wing with 4 parallel steep terracotta gables, white gable soffits, dark-brown A-frame trusses, 2.2 m clipped hedge, blue UHC directory board',
    'refs/university-health-centre/02.jpg, 05.jpg (2022–2023 KartaView): 2-storey west main wing with 4 tall parallel steep terracotta gables, red-orange brick Level 2 spandrels, off-white concrete frame, open ground entrance porch, diamond-tiled plaza, ceramic planters, brick/cream monument sign, giant overhanging rain tree',
    'refs/university-health-centre/06.jpg (2023 KartaView): distant east approach along Lower Kent Ridge Road',
    'OSM w54583487 footprint (corrects wrong OSM roof=flat tag)',
  ],
  guesses: [
    'rear (north) elevation facing University Sports Centre & fields repeats the terracotta gable, off-white concrete frame, and red-brick spandrel language',
    'rear north block (5 gables) and west back return continue the parallel N-S roof rhythm',
    'recessed 1-storey connecting link behind the parking bay carries 2 lower gables',
    'interior room layout behind the recessed ground-floor sliding entrance doors',
  ],
  paving: [
    // Open surface parking bay & west entrance pedestrian apron facing Lower Kent Ridge Rd (02.jpg, 05.jpg)
    C.rect(-105.5, -252.5, -81.0, -237.5),
  ],
  clearTrees: [
    // Keep east gable row and west entrance apron clear of generic random trees; we plant the giant rain tree explicitly.
    C.ring([[-110, -248], [-55, -248], [-55, -232], [-110, -232]]),
  ],
  build(b, s) {
    const d = new Draft(b, C);
    westMainWing(b, d, s.ground);
    westBackWing(b, d, s.ground);
    centerLink(b, d, s.ground);
    eastClinicWing(b, d, s.ground);
    rearNorthWing(b, d, s.ground);
    entranceApron(b, d, s.ground);
    roadside(b, d, s.ground);
  },
});

/**
 * West main entrance wing (east pair of the 4 tall 2-storey west gables, u=-104.2..-91.6, v=-275..-244.0):
 * Open recessed ground entrance porch on white columns, Level 2 red-orange brick spandrels + ribbon windows, 2 steep terracotta gables (02.jpg, 05.jpg).
 */
function westMainWing(b: Builder, d: Draft, ground: (x: number, z: number) => number) {
  const u0 = -104.2,
    u1 = -91.6,
    v0 = -275.0,
    v1 = -244.0,
    n = 2,
    w = (u1 - u0) / n,
    g0 = Math.min(ground(...C.at(u0, v1)), ground(...C.at(u1, v1))) - 0.1,
    l2 = 17.35,
    eave = 20.65;

  // Recessed ground floor core (pulled back 3.2 m from front column line to form the open entrance porch in 02.jpg)
  const core = clean(C.rect(u0 + 0.1, v0, u1 - 0.1, v1 - 3.1));
  b.prism(core, g0 - 1, l2, CREAM, { top: false, occlude: true });
  // Sliding glass entrance doors & subtle warm interior lobby glow at the back of the porch
  b.glazing([C.at(u0 + 1.2, v1 - 3.05), C.at(u1 - 1.2, v1 - 3.05)], {
    y0: g0 + 0.1,
    y1: l2 - 0.45,
    bay: 1.5,
    glass: GLASS,
    mullion: { width: 0.08, depth: 0.06, surface: TRUSS },
    transoms: [g0 + 2.45],
    reach: 'mid',
  });
  d.bit(u0 + 2.2, v1 - 3.2, u1 - 2.2, v1 - 3.12, g0 + 0.4, l2 - 0.8, GLOW, 'near');
  // Stout off-white rectangular concrete porch columns along the front line & gable valleys (02.jpg)
  for (let i = 0; i <= n; i++) {
    const u = u0 + i * w;
    d.box(u - 0.3, v1 - 0.55, u + 0.3, v1 + 0.05, g0 - 0.4, l2, CREAM, { reach: 'always', collide: true });
  }
  // Level 2 floor slab soffit & crisp horizontal concrete fascia beam
  const ring2 = clean(C.rect(u0, v0, u1, v1));
  b.prism(ring2, l2 - 0.48, l2 + 0.12, CREAM, { bottom: SOFFIT, top: CREAM, collide: false, occlude: true });

  // Level 2 walls: exposed warm red-orange face-brick spandrel bands (#9E4A36) below continuous ribbon windows between off-white concrete piers (02.jpg).
  const brickY0 = l2 + 0.12,
    brickY1 = l2 + 1.42,
    winY1 = eave - 0.45;
  b.prism(ring2, brickY0, brickY1, BRICK, { top: false, occlude: true });
  b.prism(ring2, brickY1, winY1, CREAM, { top: false, occlude: true });
  // Recessed continuous ribbon windows above the red-brick spandrel on front & sides
  b.glazing([C.at(u0 + 0.35, v1 + 0.04), C.at(u1 - 0.35, v1 + 0.04)], {
    y0: brickY1,
    y1: winY1,
    bay: w / 4,
    glass: GLASS,
    mullion: { width: 0.065, depth: 0.05, surface: MULLION },
    reach: 'mid',
    collide: false,
  });
  b.glazing([C.at(u0 - 0.04, v0 + 1), C.at(u0 - 0.04, v1 - 0.4)], {
    y0: brickY1,
    y1: winY1,
    bay: 1.8,
    glass: GLASS,
    mullion: { width: 0.065, depth: 0.05, surface: MULLION },
    reach: 'mid',
    collide: false,
  });
  b.glazing([C.at(u1 + 0.04, v1 - 0.4), C.at(u1 + 0.04, v0 + 1)], {
    y0: brickY1,
    y1: winY1,
    bay: 1.8,
    glass: GLASS,
    mullion: { width: 0.065, depth: 0.05, surface: MULLION },
    reach: 'mid',
    collide: false,
  });
  // Stout off-white vertical concrete piers rising cleanly past the brick spandrel & ribbon windows to the eave fascia (02.jpg)
  for (let i = 0; i <= n; i++) {
    const u = u0 + i * w;
    d.box(u - 0.32, v1 - 0.55, u + 0.32, v1 + 0.12, l2 - 0.1, eave, CREAM, { reach: 'always', collide: false });
  }
  b.prism(ring2, eave - 0.45, eave, CREAM, { collide: false });
  for (let i = 0; i < n; i++) gable(b, u0 + (i + 0.5) * w, w / 2, v0, v1, eave, 0.9);
}

/**
 * West main wing (west pair of the 4 tall 2-storey west gables, u=-121.2..-104.2, v=-273.5..-251.5):
 * Matches the 2-storey brick-spandrel + white concrete frame + steep terracotta gable rhythm behind the rain tree & bus stop (05.jpg).
 */
function westBackWing(b: Builder, _d: Draft, ground: (x: number, z: number) => number) {
  const u0 = -121.2,
    u1 = -104.2,
    v0 = -273.5,
    v1 = -251.5,
    n = 2,
    w = (u1 - u0) / n,
    ring = clean(C.rect(u0, v0, u1, v1)),
    low = Math.min(14.0, ...ring.map((p) => ground(p[0], p[1]))),
    eave = 20.9;

  b.prism(ring, low - 1.2, eave - 6.6, BRICK);
  ring.forEach((p, i) =>
    wall(b, p, ring[(i + 1) % 4]!, eave - 6.6, 2, 3.3, eave - 0.45, {
      kind: 'ribbon',
      wall: CREAM,
      glass: GLASS,
      bay: w / 4,
      sill: 1.25,
      head: 2.75,
      reveal: 0.42,
      spandrel: BRICK,
      mullion: { width: 0.07, depth: 0.05, surface: MULLION },
      fins: { every: 4, depth: 0.14, width: 0.5, surface: CREAM },
      ledge: { depth: 0.45, thick: 0.42, at: 0, surface: CREAM },
      endPier: 0.35,
    }),
  );
  b.prism(ring, eave - 0.48, eave, CREAM, { collide: false });
  for (let i = 0; i < n; i++) gable(b, u0 + (i + 0.5) * w, w / 2, v0, v1, eave, 0.84);
}

/** 1-storey recessed link tucked behind the surface parking bay between West & East wings (02.jpg center). */
function centerLink(b: Builder, d: Draft, ground: (x: number, z: number) => number) {
  const u0 = -91.6,
    u1 = -81.3,
    v0 = -272.2,
    v1 = -251.5,
    n = 2,
    w = (u1 - u0) / n,
    ring = clean(C.rect(u0, v0, u1, v1)),
    low = Math.min(13.2, ...ring.map((p) => ground(p[0], p[1]))),
    eave = 16.95;

  b.prism(ring, low - 1, eave - 0.4, CREAM, { occlude: true });
  b.glazing([C.at(u0 + 0.6, v1 + 0.04), C.at(u1 - 0.6, v1 + 0.04)], {
    y0: low + 1.2,
    y1: eave - 0.7,
    bay: 1.6,
    glass: GLASS,
    mullion: { width: 0.06, depth: 0.04, surface: MULLION },
    collide: false,
  });
  // Thin projecting flat awning above the parking-bay clinic door (02.jpg center)
  d.box(u0 + 0.2, v1, u1 - 0.2, v1 + 2.2, low + 2.55, low + 2.7, surf('metal', '#545759'), { reach: 'mid', collide: false });
  b.prism(ring, eave - 0.4, eave, CREAM, { collide: false });
  for (let i = 0; i < n; i++) gable(b, u0 + (i + 0.5) * w, w / 2, v0, v1, eave, PITCH);
  // Flowering ornamental tree standing right at the corner between the west wing and parking bay (02.jpg center)
  const tp = C.at(-90.4, -246.2);
  b.tree({ x: tp[0], z: tp[1], radius: 3.1, species: 'ornamental' });
}

/**
 * East clinic/service wing (1 STOREY, 4 parallel lower steep terracotta gables, u=-81.3..-57.1, v=-268.9..-239.8):
 * Sits right behind the 2.2 m clipped hedge with red-brick lower wall along the parking bay (01.jpg, 02.jpg right, 03.jpg, 04.jpg).
 */
function eastClinicWing(b: Builder, d: Draft, ground: (x: number, z: number) => number) {
  const u0 = -81.3,
    u1 = -57.1,
    v0 = -268.9,
    v1 = -239.8,
    n = 4,
    w = (u1 - u0) / n,
    ring = clean(C.rect(u0, v0, u1, v1)),
    low = Math.min(11.3, ...ring.map((p) => ground(p[0], p[1]))),
    eave = 16.45;

  // 1-storey off-white plastered body + crisp eave fascia band
  b.prism(ring, low - 1.2, eave - 0.45, CREAM, { occlude: true });
  // Red-brick recessed lower feature wall & service enclosure along the west parking-bay flank (02.jpg right)
  d.box(u0 - 0.25, -249.8, u0 + 0.05, -239.9, low - 0.4, eave - 1.15, BRICK, { reach: 'mid', collide: true });
  d.box(u0 - 0.28, -249.8, u0 + 0.08, -239.9, eave - 1.15, eave - 0.92, CREAM, { reach: 'mid', collide: false });
  // Subtle dark clerestory strip / louvered upper wall facing the road behind the clipped hedge
  b.glazing([C.at(u0 + 0.6, v1 + 0.04), C.at(u1 - 0.6, v1 + 0.04)], {
    y0: eave - 1.9,
    y1: eave - 0.55,
    bay: w / 3,
    glass: GLASS,
    mullion: { width: 0.07, depth: 0.05, surface: TRUSS },
    collide: false,
  });
  b.prism(ring, eave - 0.45, eave, CREAM, { collide: false });
  for (let i = 0; i < n; i++) gable(b, u0 + (i + 0.5) * w, w / 2, v0, v1, eave, PITCH);
}

/** Rear north wing behind the east/centre blocks (unseen from Lower Kent Ridge Rd; continues parallel terracotta gables). */
function rearNorthWing(b: Builder, _d: Draft, ground: (x: number, z: number) => number) {
  const u0 = -93,
    u1 = -62.9,
    v0 = -283.2,
    v1 = -272,
    n = 5,
    w = (u1 - u0) / n,
    ring = clean(C.rect(u0, v0, u1, v1)),
    low = Math.min(12.2, ...ring.map((p) => ground(p[0], p[1]))),
    eave = 16.8;
  b.prism(ring, low - 1.2, eave - 0.4, CREAM, { occlude: true });
  b.prism(ring, eave - 0.4, eave, CREAM, { collide: false });
  for (let i = 0; i < n; i++) gable(b, u0 + (i + 0.5) * w, w / 2, v0, v1, eave, PITCH);
}

/**
 * Steep terracotta clay-tile gable with off-white painted overhanging soffits, dark timber/steel A-frame roof truss,
 * and dark triangular gable recess (01.jpg, 02.jpg, 03.jpg, 04.jpg).
 */
function gable(b: Builder, u: number, half: number, v0: number, v1: number, eave: number, pitch: number) {
  const over = 1.35,
    drop = 0.28,
    top = eave + 0.35 + half * pitch,
    p = (du: number, v: number, y: number): P3 => C.p3(u + du, v, y);
  const [a, z] = [v0 - over, v1 + over];
  for (const k of [-1, 1]) {
    const n: P3 = [C.u[0] * k * pitch, 1, C.u[1] * k * pitch],
      L = Math.hypot(...n),
      N: P3 = [n[0] / L, n[1] / L, n[2] / L],
      foot = half + drop,
      y = top - foot * pitch;
    // Terracotta clay-tile roof slope + bright white painted underside soffit (01–04.jpg!)
    b.face([p(0, a, top), p(k * foot, a, y), p(k * foot, z, y), p(0, z, top)], N, TILE, 'always');
    b.face([p(0, a, top - 0.14), p(k * foot, a, y - 0.14), p(k * foot, z, y - 0.14), p(0, z, top - 0.14)], [-N[0], -N[1], -N[2]], SOFFIT, 'far');
    for (const [e, v] of [[1, z], [-1, a]] as const) {
      // Dark bargeboard trim along the gable verge
      b.face([p(0, v, top + 0.04), p(k * foot, v, y + 0.04), p(k * foot, v, y - 0.26), p(0, v, top - 0.26)], [C.v[0] * e, 0, C.v[1] * e], TRUSS, 'far');
      const w = e > 0 ? v1 : v0;
      // Recessed gable tympanum: dark glazed/louvered lower half + pale upper apex behind the A-frame truss (01–04.jpg)
      const splitY = eave + (top - eave) * 0.48,
        splitU = half * 0.52;
      b.face([p(0, w, top - 0.22), p(k * splitU, w, splitY), p(0, w, splitY)], [C.v[0] * e, 0, C.v[1] * e], TYMPANUM, 'far');
      b.face([p(0, w, splitY), p(k * splitU, w, splitY), p(k * half, w, eave), p(0, w, eave)], [C.v[0] * e, 0, C.v[1] * e], GLASS, 'far');
      // Exposed dark-brown timber/steel A-frame roof truss proud of the recessed gable wall (01–04.jpg)
      const f = w + e * 0.72;
      strut(b, p(0, f, eave + 0.45), p(k * half * 0.52, f, top - half * 0.52 * pitch - 0.22), 0.13, 0.16, TRUSS, 'mid');
      strut(b, p(0, f, top - 0.2), p(k * half, f, eave + 0.18), 0.12, 0.14, TRUSS, 'mid');
      if (k > 0) {
        strut(b, p(0, f, eave + 0.1), p(0, f, top - 0.2), 0.15, 0.15, TRUSS, 'mid');
        strut(b, p(-half, f, eave + 0.42), p(half, f, eave + 0.42), 0.16, 0.18, TRUSS, 'mid');
        // Upper horizontal collar beam across the gable A-frame (clearly visible in 01.jpg, 02.jpg, 04.jpg!)
        strut(b, p(-half * 0.52, f, splitY), p(half * 0.52, f, splitY), 0.14, 0.15, TRUSS, 'mid');
      }
    }
  }
  strut(b, p(0, a, top + 0.04), p(0, z, top + 0.04), 0.32, 0.14, RIDGE, 'mid');
}

/** Diagonal cream-and-grey diamond tiled entrance plaza, stainless ramp handrails, dark ceramic planters & red-brick monument sign (02.jpg, 05.jpg). */
function entranceApron(b: Builder, d: Draft, ground: (x: number, z: number) => number) {
  const y = ground(...C.at(-98, -241));
  // Grey concrete pedestrian plaza pad in front of the 2-storey entrance porch (02.jpg)
  d.box(-104.2, -244.4, -91.2, -238.2, y - 0.45, y + 0.04, PAVER_GREY, { reach: 'mid', collide: false });
  b.floor(C.rect(-104.2, -244.4, -91.2, -238.2), y + 0.04);
  // Two cream diamond tile inlays centered on the entrance apron (02.jpg foreground)
  for (const cu of [-101.2, -95.2]) {
    const cv = -241.0,
      diamond = clean(C.ring([[cu, cv - 2.1], [cu + 2.4, cv], [cu, cv + 2.1], [cu - 2.4, cv]]));
    b.prism(diamond, y + 0.04, y + 0.06, PAVER_CREAM, { reach: 'near', collide: false, occlude: false });
  }
  // Stainless steel ramp handrails & dark ceramic planter pots framing the open entrance (02.jpg)
  for (const u of [-103.5, -92.3]) {
    d.rail([[u, -244.2], [u, -240.6]], y + 0.04, 0.92, STEEL);
  }
  for (const [pu, pv] of [[-102.6, -242.8], [-101.8, -241.4], [-93.4, -242.6], [-92.8, -241.2]] as const) {
    const p = C.at(pu, pv);
    b.column(p[0], p[1], 0.24, y + 0.04, y + 0.72, POT, 'near');
    b.planting(C.rect(pu - 0.22, pv - 0.22, pu + 0.22, pv + 0.22), { y: y + 0.7, size: 0.45, density: 2 });
  }

  // Low red-brick & cream banded monument sign at the west entrance corner (02.jpg bottom-left, 05.jpg right of bus stop)
  const sy = ground(...C.at(-105.6, -241.4));
  d.box(-107.0, -241.7, -104.3, -241.15, sy - 0.3, sy + 1.55, BRICK, { reach: 'mid', collide: true });
  // Cream horizontal architectural bands on the monument sign (02.jpg, 05.jpg)
  for (const hy of [0.35, 0.85, 1.38]) d.bit(-107.05, -241.74, -104.25, -241.11, sy + hy, sy + hy + 0.14, CREAM, 'mid');
  d.text('UNIVERSITY', -106.7, -241.09, sy + 1.12, [1, 0], 0.17, surf('sign', '#f4f1ea'), { depth: 0.02, reach: 'near' });
  d.text('HEALTH CENTRE', -106.7, -241.09, sy + 0.62, [1, 0], 0.16, surf('sign', '#f4f1ea'), { depth: 0.02, reach: 'near' });
  d.text('20 LOWER KENT RIDGE ROAD', -106.7, -241.09, sy + 0.2, [1, 0], 0.088, surf('sign', '#e9e5dc'), { depth: 0.02, reach: 'near' });
  // Trimmed low green hedge & flowering shrub planter bed right beside the monument sign (02.jpg bottom-left)
  d.box(-107.2, -240.3, -103.5, -239.4, sy - 0.2, sy + 0.35, HEDGE, { reach: 'near', collide: true });
  b.planting(C.rect(-107.0, -241.1, -103.8, -240.2), { y: sy + 0.1, size: 0.65, density: 1.8 });

  // Giant mature rain tree overhanging the west corner and UHC bus stop (05.jpg)
  const rt = C.at(-114.2, -243.5);
  b.tree({ x: rt[0], z: rt[1], radius: 10.2, species: 'raintree' });
}

/** Clipped 2.2 m perimeter hedge screening the east wing & parking edge + blue NUS UHC directory board (01.jpg, 03.jpg, 04.jpg). */
function roadside(b: Builder, d: Draft, ground: (x: number, z: number) => number) {
  // Dense clipped 2.2 m dark-green hedge along the east wing road front (stops at u=-82.5 so the parking bay & entrance stay open!)
  for (let u = -82.5; u < -55.5; u += 3) {
    const v = -236.4 + (u + 82.5) * 0.02,
      y = ground(...C.at(u + 1.5, v));
    d.box(u, v - 0.68, u + 3.02, v + 0.68, y - 0.4, y + 2.2, HEDGE, { reach: 'far', collide: true });
  }
  // Short return hedge turning north along the east side of the driveway entry (03.jpg left of hedge)
  for (let v = -242.4; v < -236.4; v += 3) {
    const y = ground(...C.at(-82.5, v + 1.5));
    d.box(-83.1, v, -81.9, v + 3.02, y - 0.4, y + 2.15, HEDGE, { reach: 'mid', collide: true });
  }

  // Blue NUS campus directory board on grey steel post with dark-blue collar beside the east hedge (01.jpg, 03.jpg, 04.jpg)
  const su = -68.8,
    sv = -235.1,
    sy = ground(...C.at(su, sv));
  d.box(su + 0.85, sv - 0.06, su + 0.99, sv + 0.06, sy - 0.2, sy + 2.55, STEEL, { reach: 'mid', collide: true });
  d.box(su + 0.83, sv - 0.08, su + 1.01, sv + 0.08, sy - 0.1, sy + 0.55, NAVY_COLLAR, { reach: 'near', collide: false });
  // Blue signboard panel + thin warm-orange accent rule at top (03.jpg, 04.jpg)
  d.bit(su - 0.85, sv - 0.03, su + 0.85, sv + 0.04, sy + 1.15, sy + 2.42, NAVY_SIGN, 'mid');
  d.bit(su - 0.85, sv + 0.035, su + 0.85, sv + 0.05, sy + 2.33, sy + 2.39, surf('sign', '#d99a32'), 'near');
  d.text('University Health Centre (UHC)', su - 0.74, sv + 0.055, sy + 2.1, [1, 0], 0.105, surf('sign', '#eef3f7'), { font: 'helvetiker_bold', depth: 0.015, reach: 'near' });
  d.text('Counselling & Psychological', su - 0.74, sv + 0.055, sy + 1.76, [1, 0], 0.09, surf('sign', '#e2ebf2'), { font: 'helvetiker_regular', depth: 0.015, reach: 'near' });
  d.text('Dental Clinic', su - 0.74, sv + 0.055, sy + 1.52, [1, 0], 0.09, surf('sign', '#e2ebf2'), { font: 'helvetiker_regular', depth: 0.015, reach: 'near' });
}
