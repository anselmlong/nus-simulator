import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  inside,
  lerp,
  offset,
  spline,
  surf,
  type P2,
  type P3,
} from '../../bake/builder.ts';
import { circleRing, groundRange, localRect, PAL, strut, wallBox } from './kit.ts';

/**
 * The Deck — FASS Canteen (w140087193), with full walk-in circular atrium interior and
 * 2023 ship-like curved south/east road elevation.
 *
 * Synthesizes:
 * - the-deck/01.jpg, 02.jpg, 03.jpg (2023 KartaView): ship-like curved south & east rim with
 *   continuous 2.6 m teal ribbon glass (#2F8F95), white curved band below with spaced `the DECK`
 *   letters, folded triangular pleated white soffit/canopy rising outward over two-level open
 *   terraces with round white columns and grey picket rails, square black-louvred east prow box,
 *   3-flight white concrete stair cantilevered down the grassy bank to Computing Drive, open
 *   concrete hillside drain, shrubs under stair, slim trees on NE bank.
 * - the-deck/04.jpg, 05.jpg (2024 Wikimedia) & 06.jpg (2008): circular double-height central
 *   atrium, concentric white ring beams & hung round ceiling disc, louvred clerestory lantern,
 *   0.8 m round white columns with 2.4 m cream sleeves, glazed air-con mezzanine with bold
 *   `THE DECK` capitals and red/white posters, diagonal escalator, stepped beige tile floor
 *   with stainless rails, maroon-red food stalls, grey-white tables with fixed-style steel-leg
 *   stools, black cone pendant lamps, white ceiling fans, hanging screens, yellow wet-floor stand.
 * - the-deck-as4-01.jpg (2023): curved white west service wing with dark top vent louvres and
 *   open-air white colonnade facing AS4.
 */

const ID = 'w140087193';
const CENTER: P2 = [-435.5, 213.5];

const DECK = {
  roofEdge: surf('metal', '#3e4a4e'),
  tealGlass: surf('glass', '#2f8f95'),
  white: surf('render', '#e4e6e3'),
  shade: surf('render', '#a3a7a5'),
  louvre: surf('louvre', '#3b3e42'),
  tile: surf('paver', '#b9a58c'),
  cream: surf('paint', '#dcd3a2'),
  maroon: surf('paint', '#8a3b2a'),
  rail: surf('metal', '#a5a8aa'),
  pleatEdge: surf('metal', '#4e7b76'),
  drain: surf('concrete', '#9c9e9a'),
  letterGrey: surf('metal', '#8c9296'),
  posterRed: surf('paint', '#b83228'),
  wetYellow: surf('paint', '#e5b822'),
  screenBlue: surf('glass', '#9ec0d8'),
} as const;

/** Build an arc polyline of points around CENTER from a0 to a1 (radians, 0 = +x east, pi/2 = +z south). */
function arcPts(r: number, a0: number, a1: number, segs: number): P2[] {
  const pts: P2[] = [];
  for (let i = 0; i <= segs; i++) {
    const a = lerp(a0, a1, i / segs);
    pts.push([CENTER[0] + Math.cos(a) * r, CENTER[1] + Math.sin(a) * r]);
  }
  return pts;
}

/** Build an annular sector ring between rIn and rOut from angle a0 to a1. */
function sectorRing(rIn: number, rOut: number, a0: number, a1: number, segs = 14): P2[] {
  return clean([...arcPts(rOut, a0, a1, segs), ...arcPts(rIn, a1, a0, segs)]);
}

/** Outward unit normal at vertex i of an open polyline (matching edgeNormal convention). */
function polyNormal(pts: P2[], i: number): P2 {
  const prev = pts[Math.max(0, i - 1)];
  const next = pts[Math.min(pts.length - 1, i + 1)];
  return edgeNormal(prev, next);
}

/** Face normal from 3 vertices (counter-clockwise). */
function triNorm(a: P3, b: P3, c: P3): P3 {
  const ux = b[0] - a[0],
    uy = b[1] - a[1],
    uz = b[2] - a[2];
  const vx = c[0] - a[0],
    vy = c[1] - a[1],
    vz = c[2] - a[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const L = Math.hypot(nx, ny, nz) || 1;
  return [nx / L, ny / L, nz / L];
}

export default defineBuilding({
  id: 'fass-the-deck',
  replaces: [ID],
  sources: [
    '.audit/realism/refs/the-deck/01.jpg (2023): south raised ship-like oval with 2.6 m teal ribbon glass (#2F8F95), white band with spaced `the DECK` letters, folded triangular pleated white soffit/canopy, two-level open terraces with round white columns & grey rails, cantilevered east prow stair',
    '.audit/realism/refs/the-deck/02.jpg (2023): east prow square black-louvred corner box, 3-flight white concrete stair down grassy bank to Computing Drive, open concrete drain, dark horizontal louvres on NE flank',
    '.audit/realism/refs/the-deck/03.jpg (2023): north-east bank, oval roof edge behind slim 10-12 m trees',
    '.audit/realism/refs/the-deck/04.jpg, 05.jpg (2024): circular atrium, 0.8 m columns with 2.4 m cream sleeves, louvred clerestory lantern, hung circular ceiling disc, `THE DECK` mezzanine with red/white posters, maroon food stalls (WESTERN, CUISINE, SNACKS, FRIED KWAY TEOW, JAPANESE, COOKED FOOD, YONG TAU FOO & LAKSA), tables & steel-leg stools, black cone pendants, ceiling fans, hanging screens, yellow wet-floor stand',
    '.audit/realism/refs/the-deck/06.jpg (2008): diagonal escalator to glazed air-con mezzanine',
    'dossiers/fass/the-deck-as4-01.jpg (2023): curved white west service wing with dark top vent louvres & open-air white colonnade facing AS4',
    'OSM w140087193 footprint (63.9 x 60.0 m)',
  ],
  guesses: [
    'kitchen back edges facing LT9 and LT10 use plain white walls with dark top ventilation louvres',
    'exact interior stall counter depth and radial seating grid positions',
    'flat membrane outer roof deck outside the circular clerestory lantern',
    'exact spacing of the folded triangular soffit pleats (~4.6 m per bay) along the curved south/SE rim',
  ],
  grades: [
    // Level the main central dining hall floor so the hillside never pokes through the circular atrium
    {
      ring: circleRing(CENTER[0], CENTER[1], 21.5, 20),
      y: 39.65,
      falloff: 5.5,
    },
  ],
  clearTrees: [
    // Keep the canteen interior, curved west lane frontage, and south/east hillside drain clear of generic trees
    [
      [-470, 184],
      [-396, 184],
      [-396, 250],
      [-470, 250],
    ],
  ],
  build(b, site) {
    const def = site.def(ID);
    const fp = clean(def.poly);
    const g = groundRange(site, fp);

    // Key floor & roof elevations:
    const yBase = g.min - 2.0;
    const yMain = 39.8; // Main circular atrium & west colonnade walk-in floor
    const yUpper = 41.0; // North upper terrace (stepped down 1.2 m to yMain with stainless handrails)
    const yBalc = 37.8; // Lower south-east open terrace (~6.8 m above Computing Drive)
    const yMezz = 43.3; // Upper glazed air-con mezzanine floor (3.5 m above yMain)
    const yCeil = 45.2; // Outer pavilion ceiling soffit
    const yRoof = 45.8; // Outer pavilion roof top
    const yDrumBot = 45.5; // Raised circular clerestory lantern drum base
    const yDrumTop = 48.4; // Top of circular clerestory lantern drum

    // --- 1. Terraced walkable floors & retaining plinths ---
    b.prism(fp, yBase, yMain, PAL.concrete, { top: DECK.tile, reach: 'always' });

    // North upper terrace band (z < 199.5 inside fp) stepping up 1.2 m toward AS1/LT 9
    const upperBand = clean([
      [-463.0, 198.5],
      [-455.8, 194.3],
      [-447.1, 188.3],
      [-436.4, 184.7],
      [-428.9, 186.8],
      [-419.6, 191.9],
      [-415.5, 196.4],
      [-409.0, 191.9],
      [-404.0, 199.5],
      [-459.0, 199.5],
    ]);
    b.prism(upperBand, yMain - 0.1, yUpper, PAL.concrete, { top: DECK.tile, reach: 'mid' });
    // Two wide walkable stairs with stainless tubular handrails connecting north upper terrace down to yMain (04.jpg)
    for (const sx of [-446.5, -425.0]) {
      b.stairs([sx, 202.2], [sx, 199.5], 3.4, yMain, yUpper, DECK.tile);
      for (const side of [-1.8, 1.8]) {
        b.railing(
          [
            [sx + side, 202.2],
            [sx + side, 199.5],
          ],
          yMain + 0.55,
          0.95,
          DECK.rail,
          null,
          false,
        );
      }
    }
    // Stainless safety handrails along the stepped terrace drop between the stairs
    for (const [x0, x1] of [
      [-456.0, -448.5],
      [-444.5, -427.0],
      [-423.0, -410.0],
    ] as const) {
      b.railing(
        [
          [x0, 199.6],
          [x1, 199.6],
        ],
        yUpper,
        1.0,
        DECK.rail,
        null,
        false,
      );
    }
    // Yellow A-frame "CAUTION WET FLOOR" stand at the bottom of the west terrace stair (04.jpg bottom left)
    const wfX = -444.4,
      wfZ = 202.6;
    b.face(
      [
        [wfX - 0.16, yMain, wfZ - 0.16],
        [wfX + 0.16, yMain, wfZ - 0.16],
        [wfX + 0.12, yMain + 0.62, wfZ],
        [wfX - 0.12, yMain + 0.62, wfZ],
      ],
      [0, 0.25, -0.97],
      DECK.wetYellow,
      'near',
    );
    b.face(
      [
        [wfX + 0.16, yMain, wfZ + 0.16],
        [wfX - 0.16, yMain, wfZ + 0.16],
        [wfX - 0.12, yMain + 0.62, wfZ],
        [wfX + 0.12, yMain + 0.62, wfZ],
      ],
      [0, 0.25, 0.97],
      DECK.wetYellow,
      'near',
    );

    // --- 2. Two-level open south-east terrace & ship-like curved oval facade (01.jpg, 02.jpg) ---
    // Smooth curve along the south & SE rim (running east->west so edgeNormal points OUTWARD south/SE!)
    const southRim = spline(
      [
        [-412.6, 232.8],
        [-417.9, 239.7],
        [-426.5, 242.9],
        [-439.6, 244.7],
        [-449.5, 242.3],
        [-456.7, 237.9],
      ],
      3,
    );
    // Lower terrace deck slab at yBalc (~6.8 m above road) + dark recessed undercroft base
    const balcPoly = clean([
      [-454.0, 232.5],
      [-412.5, 230.5],
      ...southRim,
    ]);
    b.prism(balcPoly, yBase, yBalc, DECK.shade, { top: DECK.tile, reach: 'always' });
    // Upper inner terrace step down to lower terrace + walkable stair
    b.stairs([-432.0, 236.2], [-432.0, 232.2], 3.6, yBalc, yMain, DECK.tile);
    // Grey picket railing along the curved lower terrace rim (01.jpg)
    b.railing(offset(southRim, -0.25), yBalc, 1.1, DECK.rail, null, false);
    // Second upper-terrace railing inside overlooking the lower terrace (01.jpg two-level terraces)
    b.railing(offset(southRim, -3.2), yMain, 1.05, DECK.rail, null, false);

    // Round white columns standing along the south/SE curved open terrace supporting the oval upper deck (01.jpg)
    for (let i = 0; i < southRim.length; i += 2) {
      const p = southRim[i];
      const n = polyNormal(southRim, i);
      const cx = p[0] - n[0] * 0.7;
      const cz = p[1] - n[1] * 0.7;
      b.column(cx, cz, 0.34, yBalc - 0.5, 41.7, DECK.white, 'far');
    }

    // Folded triangular pleated white soffit/canopy projecting outward beneath the curved white band (01.jpg, 02.jpg)
    const yBandBot = 41.55;
    const yBandTop = 42.95; // 1.4 m white fascia band
    const yGlassTop = 45.45; // 2.5 m teal ribbon glass (#2F8F95)
    const yRoofTop = 45.95; // 0.5 m dark-edged roof fascia
    const pleatInY = yBandBot - 0.35;
    const pleatPeakY = yBandBot + 0.42;
    const pleatValleyY = yBandBot - 0.48;
    const pleatOut = 2.15;

    for (let i = 0; i < southRim.length - 1; i++) {
      const a = southRim[i];
      const c = southRim[i + 1];
      const m: P2 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
      const na = polyNormal(southRim, i);
      const nc = polyNormal(southRim, i + 1);
      const nm = edgeNormal(a, c);
      // Inner edge tucked right against the curved wall under the white band
      const inA: P3 = [a[0] - na[0] * 0.25, pleatInY, a[1] - na[1] * 0.25];
      const inC: P3 = [c[0] - nc[0] * 0.25, pleatInY, c[1] - nc[1] * 0.25];
      // Outer valleys at segment ends, rising up to a crisp triangular peak at the midpoint!
      const outA: P3 = [a[0] + na[0] * pleatOut, pleatValleyY, a[1] + na[1] * pleatOut];
      const outM: P3 = [m[0] + nm[0] * (pleatOut + 0.35), pleatPeakY, m[1] + nm[1] * (pleatOut + 0.35)];
      const outC: P3 = [c[0] + nc[0] * pleatOut, pleatValleyY, c[1] + nc[1] * pleatOut];
      // Underside white folded triangles (clearly visible from Computing Drive in 01.jpg!)
      const u1N = triNorm(inA, outM, outA);
      const u2N = triNorm(inA, inC, outM);
      const u3N = triNorm(inC, outC, outM);
      b.face([inA, outM, outA], u1N, DECK.white, 'far');
      b.face([inA, inC, outM], u2N, DECK.shade, 'far');
      b.face([inC, outC, outM], u3N, DECK.white, 'far');
      // Top dark-green/slate folded roof skin lifted by `thick` so it never z-fights with the white underside
      const thick = 0.14;
      const up = (p: P3): P3 => [p[0], p[1] + thick, p[2]];
      const inAt = up(inA),
        inCt = up(inC),
        outAt = up(outA),
        outMt = up(outM),
        outCt = up(outC);
      b.face([inAt, outAt, outMt], [-u1N[0], -u1N[1], -u1N[2]], DECK.pleatEdge, 'mid');
      b.face([inAt, outMt, inCt], [-u2N[0], -u2N[1], -u2N[2]], DECK.pleatEdge, 'mid');
      b.face([inCt, outMt, outCt], [-u3N[0], -u3N[1], -u3N[2]], DECK.pleatEdge, 'mid');
      // Crisp dark-green pleated fascia trim strips along the outer zigzag gable edge
      b.face([outA, outM, outMt, outAt], [nm[0], 0, nm[1]], DECK.pleatEdge, 'far');
      b.face([outM, outC, outCt, outMt], [nm[0], 0, nm[1]], DECK.pleatEdge, 'far');
    }

    // White curved fascia band (1.4 m high) & overhanging dark-edged flat oval roof (1.2 m overhang) along southRim
    const rimBandRing = clean([...offset(southRim, 0.25), ...offset(southRim, -1.6).reverse()]);
    b.prism(rimBandRing, yBandBot, yBandTop, DECK.white, {
      top: DECK.white,
      bottom: DECK.shade,
      reach: 'always',
      collide: false,
    });
    // Spaced raised grey-silver letters `t h e   D E C K` on the white curved band facing Computing Drive (01.jpg!)
    const extSignChars: [string, number][] = [
      ['t', 0.62],
      ['h', 0.59],
      ['e', 0.56],
      ['D', 0.45],
      ['E', 0.36],
      ['C', 0.27],
      ['K', 0.18],
    ];
    for (const [ch, frac] of extSignChars) {
      const idxF = frac * (southRim.length - 1);
      const i0 = Math.min(southRim.length - 2, Math.floor(idxF));
      const t = idxF - i0;
      const a = southRim[i0];
      const c = southRim[i0 + 1];
      const L = dist2(a, c);
      // Standing south looking north at the wall, left is west (c) and right is east (a) -> reading dir = a - c!
      const along: P2 = [(a[0] - c[0]) / L, (a[1] - c[1]) / L];
      const n = edgeNormal(a, c);
      const px = lerp(a[0], c[0], t) + n[0] * 0.32;
      const pz = lerp(a[1], c[1], t) + n[1] * 0.32;
      b.text(ch, {
        at: [px, yBandBot + 0.35, pz],
        along,
        height: 0.55,
        surface: DECK.letterGrey,
        font: 'helvetiker_bold',
        depth: 0.08,
        reach: 'far',
      });
    }

    // Continuous 2.5 m curved teal ribbon glass (#2F8F95, 1.2 m bays) wrapping the raised ship-like oval (01.jpg, 02.jpg)
    b.glazing(offset(southRim, 0.05), {
      y0: yBandTop,
      y1: yGlassTop,
      bay: 1.25,
      glass: DECK.tealGlass,
      mullion: { width: 0.05, depth: 0.08, surface: PAL.metalDark },
      reach: 'always',
      collide: false,
    });
    // Dark backing wall inset slightly behind the teal ribbon so it never sees straight through to sky
    b.prism(clean([...offset(southRim, -0.3), ...offset(southRim, -1.2).reverse()]), yBandTop, yGlassTop, PAL.glassDark, {
      top: false,
      bottom: false,
      reach: 'far',
      collide: false,
    });
    // Overhanging curved oval roof rim (1.2 m overhang, 0.5 m dark slate-green roof edge, white soffit)
    const rimRoofRing = clean([...offset(southRim, 1.35), ...offset(southRim, -2.0).reverse()]);
    b.prism(rimRoofRing, yGlassTop, yRoofTop, DECK.roofEdge, {
      top: PAL.roofDeck,
      bottom: DECK.white,
      reach: 'always',
      collide: false,
    });

    // --- 3. East prow square black-louvred corner box, 3-flight white concrete stair & hillside drain (02.jpg) ---
    // Square projecting prow end wall right at the east end of southRim ([-412.6, 232.8])
    const prowC: P2 = [-412.2, 231.0];
    const prowU: P2 = [0.64, 0.77]; // aligned with the SE prow orientation
    const prowBox = localRect(prowC, prowU, -2.2, 2.3, -2.4, 2.3);
    // Solid dark core behind the prow louvres
    b.prism(localRect(prowC, prowU, -1.9, 2.0, -2.1, 2.0), yBandBot - 0.1, yGlassTop, PAL.glassDark, {
      top: false,
      bottom: DECK.shade,
      reach: 'far',
      collide: false,
    });
    // Horizontal black/dark-grey louvre blades wrapping the east prow box (02.jpg center)
    for (let ly = yBandBot + 0.05; ly < yGlassTop - 0.1; ly += 0.34) {
      b.prism(prowBox, ly, ly + 0.14, DECK.louvre, {
        top: DECK.louvre,
        bottom: DECK.louvre,
        reach: 'mid',
        collide: false,
        occlude: false,
      });
    }
    // Overhanging flat white-soffit roof prow projecting boldly past the louvred box (02.jpg top)
    b.prism(localRect(prowC, prowU, -2.6, 3.6, -2.8, 3.2), yGlassTop, yRoofTop + 0.05, DECK.roofEdge, {
      top: PAL.roofDeck,
      bottom: DECK.white,
      reach: 'always',
      collide: false,
    });
    // Tall white corner column supporting the cantilevered east prow box (01.jpg right, 02.jpg center)
    b.column(-410.8, 231.8, 0.36, yBalc - 0.5, yBandBot, DECK.white, 'always');

    // Cantilevered white concrete prow landing & 3-flight stair swinging out over the grassy bank (01.jpg, 02.jpg)
    const prowDeck = clean([
      [-408.2, 230.2],
      [-406.0, 233.6],
      [-410.8, 237.2],
      [-413.4, 233.8],
    ]);
    b.prism(prowDeck, yBalc - 0.55, yBalc, DECK.white, {
      top: PAL.concrete,
      bottom: DECK.shade,
      reach: 'always',
    });
    b.railing(
      [
        [-413.2, 233.8],
        [-408.2, 230.4],
        [-406.2, 233.6],
        [-409.5, 236.2],
      ],
      yBalc,
      1.1,
      DECK.rail,
      null,
      false,
    );
    // 3 flights descending from prow landing (37.8 m) to Computing Drive kerb (~31.0 m)
    const gFoot = site.ground(-422.2, 246.2);
    const yLand1 = lerp(gFoot, yBalc, 0.66);
    const yLand2 = lerp(gFoot, yBalc, 0.33);
    // Flight 1 (top): prow deck down SW to mid-upper landing
    b.stairs([-414.8, 239.4], [-409.8, 235.6], 2.2, yLand1, yBalc, DECK.white);
    // Mid-upper landing slab
    b.prism(
      clean([
        [-414.0, 238.2],
        [-417.0, 240.6],
        [-415.4, 242.6],
        [-412.4, 240.2],
      ]),
      yLand1 - 0.45,
      yLand1,
      DECK.white,
      { top: PAL.concrete, bottom: DECK.shade, reach: 'mid' },
    );
    // Flight 2 (middle): down SW to lower landing
    b.stairs([-419.2, 243.4], [-415.4, 240.8], 2.2, yLand2, yLand1, DECK.white);
    // Lower stair-foot white concrete retaining wall & landing (01.jpg center, 02.jpg far left)
    const footWall = clean([
      [-422.5, 244.4],
      [-418.2, 244.0],
      [-418.6, 247.4],
      [-423.0, 247.6],
    ]);
    b.prism(footWall, gFoot - 1.2, yLand2 + 0.1, DECK.white, { top: PAL.concrete, reach: 'mid' });
    // Flight 3 (bottom): straight down to the footpath
    b.stairs([-422.8, 247.2], [-419.6, 244.6], 2.2, gFoot, yLand2, DECK.white);
    // Grey handrails framing the cantilevered stair flights
    b.railing(
      [
        [-409.2, 236.4],
        [-414.2, 240.2],
        [-418.6, 244.2],
      ],
      yLand2 + 0.9,
      1.05,
      DECK.rail,
      null,
      false,
    );

    // Open concrete hillside drain running straight down the green grass bank beneath the east prow (02.jpg center!)
    const drainTop: P2 = [-407.4, 229.6];
    const drainBot: P2 = [-400.0, 225.8];
    const dL = dist2(drainTop, drainBot);
    const dU: P2 = [(drainBot[0] - drainTop[0]) / dL, (drainBot[1] - drainTop[1]) / dL];
    const dV: P2 = [-dU[1], dU[0]];
    for (let s = 0; s < 6; s++) {
      const t0 = s / 6;
      const t1 = (s + 1) / 6;
      const p0: P2 = [lerp(drainTop[0], drainBot[0], t0), lerp(drainTop[1], drainBot[1], t0)];
      const p1: P2 = [lerp(drainTop[0], drainBot[0], t1), lerp(drainTop[1], drainBot[1], t1)];
      const y0 = site.ground(p0[0], p0[1]);
      const y1 = site.ground(p1[0], p1[1]);
      const ym = (y0 + y1) / 2;
      for (const side of [-0.42, 0.42]) {
        const w0: P2 = [p0[0] + dV[0] * side, p0[1] + dV[1] * side];
        const w1: P2 = [p1[0] + dV[0] * side, p1[1] + dV[1] * side];
        b.prism(
          clean([
            [w0[0] - dV[0] * 0.08, w0[1] - dV[1] * 0.08],
            [w0[0] + dV[0] * 0.08, w0[1] + dV[1] * 0.08],
            [w1[0] + dV[0] * 0.08, w1[1] + dV[1] * 0.08],
            [w1[0] - dV[0] * 0.08, w1[1] - dV[1] * 0.08],
          ]),
          ym - 0.5,
          Math.max(y0, y1) + 0.18,
          DECK.drain,
          { reach: 'near', collide: false, occlude: false },
        );
      }
    }

    // Thick shrubs/ferns tucked under the cantilevered prow stair + slim 10-12 m trees along NE bank (02.jpg, 03.jpg)
    b.planting(
      clean([
        [-418.0, 241.5],
        [-408.5, 232.0],
        [-404.0, 236.0],
        [-414.5, 245.5],
      ]),
      { size: 1.5, density: 1.3 },
    );
    for (const [tx, tz, r, sp] of [
      [-401.5, 214.0, 4.2, 'broadleaf'],
      [-398.5, 205.0, 4.5, 'broadleaf'],
      [-402.0, 195.5, 3.8, 'slim'],
      [-409.5, 236.0, 2.6, 'shrub'],
      [-413.5, 240.0, 2.4, 'shrub'],
    ] as const) {
      b.tree({ x: tx, z: tz, radius: r, species: sp });
    }

    // --- 4. Outer pavilion roof with huge circular central atrium hole & overhanging eaves ---
    const atriumHole = circleRing(CENTER[0], CENTER[1], 12.2, 24);
    const roofOuter = offset(fp, 0.9);
    b.floor(fp, yCeil, [atriumHole]);
    b.prism(roofOuter, yCeil, yRoof, DECK.roofEdge, {
      holes: [atriumHole],
      top: PAL.roofDeck,
      bottom: DECK.white,
      reach: 'always',
      collide: false,
    });

    // --- 5. Iconic circular double-height central atrium, clerestory lantern & skylight (04.jpg, 05.jpg) ---
    const outerAtriumRing = circleRing(CENTER[0], CENTER[1], 13.0, 24);
    b.prism(outerAtriumRing, yCeil - 0.55, yRoof + 0.15, DECK.white, {
      holes: [atriumHole],
      top: DECK.white,
      bottom: DECK.white,
      reach: 'always',
      collide: false,
    });

    // Raised circular clerestory lantern drum with horizontal grey ventilation louvres (04.jpg)
    const drumOut = circleRing(CENTER[0], CENTER[1], 12.6, 24);
    const drumIn = circleRing(CENTER[0], CENTER[1], 11.7, 24);
    for (let k = 0; k < 5; k++) {
      const ly = yDrumBot + 0.35 + k * 0.38;
      b.prism(drumOut, ly, ly + 0.12, PAL.louvreGrey, {
        holes: [drumIn],
        top: PAL.louvreGrey,
        bottom: PAL.louvreGrey,
        reach: 'mid',
        collide: false,
        occlude: false,
      });
    }
    b.prism(circleRing(CENTER[0], CENTER[1], 12.9, 24), yDrumTop - 0.85, yDrumTop, DECK.white, {
      holes: [circleRing(CENTER[0], CENTER[1], 11.6, 24)],
      top: PAL.roofDeck,
      bottom: DECK.white,
      reach: 'always',
      collide: false,
    });

    // Concentric inner suspended white circular ceiling disc & luminous glazed skylight roof (04.jpg)
    const skyMidOut = circleRing(CENTER[0], CENTER[1], 12.8, 24);
    const skyMidIn = circleRing(CENTER[0], CENTER[1], 8.2, 24);
    b.prism(skyMidOut, yDrumTop - 0.25, yDrumTop + 0.18, DECK.white, {
      holes: [skyMidIn],
      top: PAL.roofDeck,
      bottom: DECK.white,
      reach: 'always',
      collide: false,
    });
    // Flat round white disc hung inside the oval ceiling opening (04.jpg top-left center)
    b.prism(circleRing(CENTER[0], CENTER[1], 6.4, 20), yDrumTop - 0.95, yDrumTop - 0.65, DECK.white, {
      top: DECK.white,
      bottom: DECK.white,
      reach: 'mid',
      collide: false,
      occlude: false,
    });
    const skyGlass = surf('glass', '#bfd6e4');
    const skyGlow = surf('render', '#e6eff4');
    b.prism(circleRing(CENTER[0], CENTER[1], 8.4, 20), yDrumTop + 0.12, yDrumTop + 0.28, skyGlass, {
      top: skyGlass,
      bottom: skyGlow,
      reach: 'mid',
      collide: false,
      occlude: false,
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const p0: P3 = [CENTER[0] + Math.cos(a) * 6.2, yDrumTop - 0.4, CENTER[1] + Math.sin(a) * 6.2];
      const p1: P3 = [CENTER[0] + Math.cos(a) * 12.0, yDrumTop - 0.4, CENTER[1] + Math.sin(a) * 12.0];
      strut(b, p0, p1, 0.28, 0.5, DECK.white, 'mid');
    }

    // Tall 0.8 m round white cylindrical columns ringing the atrium with 2.4 m cream bumper sleeves (04.jpg)
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.18;
      const cx = CENTER[0] + Math.cos(a) * 11.5;
      const cz = CENTER[1] + Math.sin(a) * 11.5;
      const colBase = cz < 199.5 ? yUpper : yMain;
      b.column(cx, cz, 0.4, colBase, yDrumTop - 0.1, PAL.piloWhite, 'always');
      b.column(cx, cz, 0.425, colBase, colBase + 2.4, DECK.cream, 'near');
    }
    // Outer ring of cylindrical columns supporting the wide pavilion roof
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.1;
      const cx = CENTER[0] + Math.cos(a) * 18.6;
      const cz = CENTER[1] + Math.sin(a) * 18.6;
      if (!inside(fp, cx, cz)) continue;
      const colBase = cz < 199.5 ? yUpper : cz > 233 ? yBalc : yMain;
      b.column(cx, cz, 0.3, colBase, yCeil + 0.1, PAL.piloWhite, 'mid');
    }

    // --- 6. West / NW sweeping curved white pavilion wing & open-air colonnade (the-deck-as4-01.jpg) ---
    const swWallPts: P2[] = [
      [-456.7, 237.9],
      [-466.8, 229.8],
      [-457.6, 219.4],
    ];
    for (let i = 0; i < swWallPts.length - 1; i++) {
      const a = swWallPts[i];
      const c = swWallPts[i + 1];
      const L = dist2(a, c);
      wallBox(b, a, c, 0, L, yBase, yCeil - 1.25, -0.5, 0.35, DECK.white, 'always', true);
      wallBox(b, a, c, 0, L, yCeil - 1.25, yCeil - 0.05, -0.35, 0.24, DECK.louvre, 'far', false);
      wallBox(b, a, c, 0, L, yCeil - 0.05, yRoof + 0.3, -0.45, 0.45, DECK.white, 'always', false);
    }
    for (const [px, pz, r] of [
      [-463.8, 233.4, 2.2],
      [-460.8, 235.8, 2.3],
      [-458.0, 237.6, 2.1],
    ] as const) {
      b.tree({ x: px, z: pz, radius: r, species: 'palm' });
    }

    // NW sweeping open-air white colonnade facing AS4's entrance canopy (open walk-in!)
    const nwColonnadePts: P2[] = [
      [-457.6, 219.4],
      [-459.9, 212.3],
      [-462.4, 205.9],
      [-465.3, 197.9],
    ];
    for (let i = 0; i < nwColonnadePts.length - 1; i++) {
      const a = nwColonnadePts[i];
      const c = nwColonnadePts[i + 1];
      const L = dist2(a, c);
      wallBox(b, a, c, 0, L, yCeil - 0.65, yRoof + 0.35, -0.45, 0.55, DECK.white, 'always', false);
      const nCols = Math.max(2, Math.round(L / 4.0));
      for (let k = 0; k <= nCols; k++) {
        const px = lerp(a[0], c[0], k / nCols);
        const pz = lerp(a[1], c[1], k / nCols);
        b.column(px, pz, 0.26, yBase, yCeil - 0.5, PAL.piloWhite, 'far');
      }
    }

    // --- 7. Glazed upper air-con mezzanine + `THE DECK` sign + red/white posters + escalator (04.jpg, 06.jpg) ---
    const mezzA0 = (205 * Math.PI) / 180;
    const mezzA1 = (272 * Math.PI) / 180;
    const mezzDeck = sectorRing(11.8, 20.8, mezzA0, mezzA1, 10);
    b.prism(mezzDeck, yMezz - 0.95, yMezz + 0.05, DECK.white, {
      top: DECK.tile,
      bottom: DECK.white,
      reach: 'always',
      collide: false,
    });
    const mezzArc = arcPts(11.95, mezzA0, mezzA1, 10);
    b.glazing(mezzArc, {
      y0: yMezz + 0.05,
      y1: yDrumBot + 1.2,
      bay: 1.8,
      glass: PAL.glassClear,
      mullion: { width: 0.06, depth: 0.08, surface: PAL.metalLight },
      transoms: [yMezz + 1.15],
      reach: 'mid',
      collide: false,
    });
    // Red & white food promo posters on the left end of the mezzanine glass (04.jpg far left)
    for (let pi = 0; pi < 2; pi++) {
      const pa = mezzArc[pi + 1];
      const pb = mezzArc[pi + 2];
      wallBox(b, pb, pa, 0.2, dist2(pa, pb) - 0.2, yMezz + 0.25, yMezz + 2.15, 0.05, 0.1, DECK.posterRed, 'near');
    }
    // Bold black/navy raised uppercase `THE DECK` lettering on the white mezzanine band (04.jpg)
    const signMidA = (242 * Math.PI) / 180;
    const signCenter: P2 = [
      CENTER[0] + Math.cos(signMidA) * 11.4,
      CENTER[1] + Math.sin(signMidA) * 11.4,
    ];
    const signAlong: P2 = [-Math.sin(signMidA), Math.cos(signMidA)];
    b.text('THE DECK', {
      at: [signCenter[0] - signAlong[0] * 2.3, yMezz - 0.72, signCenter[1] - signAlong[1] * 2.3],
      along: signAlong,
      height: 0.54,
      surface: PAL.signDark,
      depth: 0.08,
      spacing: 1.06,
      reach: 'mid',
    });

    // Diagonal escalator ascending from main dining hall floor up to the glazed mezzanine (06.jpg)
    const escBot: P2 = [CENTER[0] - 7.8, CENTER[1] + 2.2];
    const escTop: P2 = [CENTER[0] - 12.2, CENTER[1] - 4.0];
    const escLen = dist2(escBot, escTop);
    const escDir: P2 = [(escTop[0] - escBot[0]) / escLen, (escTop[1] - escBot[1]) / escLen];
    const escPerp: P2 = [-escDir[1], escDir[0]];
    b.stairs(escBot, escTop, 1.35, yMain, yMezz, PAL.metalDark);
    for (const side of [-0.75, 0.75]) {
      const p0: P3 = [escBot[0] + escPerp[0] * side, yMain + 0.55, escBot[1] + escPerp[1] * side];
      const p1: P3 = [escTop[0] + escPerp[0] * side, yMezz + 0.55, escTop[1] + escPerp[1] * side];
      strut(b, p0, p1, 0.14, 1.05, DECK.rail, 'near');
      strut(b, [p0[0], p0[1] + 0.55, p0[2]], [p1[0], p1[1] + 0.55, p1[2]], 0.09, 0.08, PAL.metalDark, 'near');
    }

    // --- 8. Perimeter food stalls with maroon-red fascias (04.jpg, 05.jpg) ---
    // Exact stall names legible in 04.jpg / 05.jpg
    const stallNames = [
      'WESTERN',
      'CUISINE',
      'SNACKS',
      'FRIED KWAY TEOW',
      'JAPANESE',
      'COOKED FOOD',
      'YONG TAU FOO',
    ];
    for (let i = 0; i < stallNames.length; i++) {
      const a = lerp((-54 * Math.PI) / 180, (20 * Math.PI) / 180, i / (stallNames.length - 1));
      const rStall = 16.8;
      const sx = CENTER[0] + Math.cos(a) * rStall;
      const sz = CENTER[1] + Math.sin(a) * rStall;
      if (!inside(fp, sx, sz)) continue;
      const along: P2 = [-Math.sin(a), Math.cos(a)];
      const inN: P2 = [-Math.cos(a), -Math.sin(a)];
      const yaw = Math.atan2(along[1], along[0]);
      const floorY = sz < 199.5 ? yUpper : yMain;

      b.box([sx, floorY, sz], [3.6, 1.02, 0.95], PAL.stallCounter, { yaw, reach: 'near', collide: true });
      const bx = sx - inN[0] * 2.1;
      const bz = sz - inN[1] * 2.1;
      b.box([bx, floorY, bz], [3.8, 3.6, 0.25], PAL.offWhite, { yaw, reach: 'near', collide: true });
      for (const s of [-1.82, 1.82]) {
        const px = sx + along[0] * s - inN[0] * 1.05;
        const pz = sz + along[1] * s - inN[1] * 1.05;
        b.box([px, floorY, pz], [0.14, 3.6, 2.2], DECK.maroon, { yaw, reach: 'near' });
      }
      b.box([sx + inN[0] * 0.2, floorY + 2.45, sz + inN[1] * 0.2], [3.75, 0.85, 0.45], DECK.maroon, {
        yaw,
        reach: 'mid',
      });
      const halfLabel = Math.min(1.52, stallNames[i].length * 0.082);
      b.text(stallNames[i], {
        at: [
          sx + inN[0] * 0.44 - along[0] * halfLabel,
          floorY + 2.76,
          sz + inN[1] * 0.44 - along[1] * halfLabel,
        ],
        along,
        height: 0.17,
        surface: PAL.signWhite,
        depth: 0.04,
        reach: 'near',
      });
    }

    // --- 9. Dining tables, steel-leg stools, black cone pendants, ceiling fans & hanging displays (04.jpg, 05.jpg) ---
    const placeTable = (tx: number, tz: number, yaw = 0) => {
      if (!inside(fp, tx, tz)) return;
      const fy = tz < 199.5 ? yUpper : tz > 233 ? yBalc : yMain;
      // Grey-white table top with thin steel edge + twin pedestal legs
      b.box([tx, fy + 0.72, tz], [1.42, 0.05, 0.82], PAL.offWhite, { yaw, reach: 'near' });
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      for (const lu of [-0.42, 0.42]) {
        b.box([tx + lu * c, fy, tz + lu * s], [0.06, 0.72, 0.56], DECK.rail, { yaw, reach: 'near' });
      }
      // 4 fixed-style thin white/silver-leg stools with dark seats (04.jpg)
      for (const [lu, lv] of [
        [-0.42, -0.58],
        [0.42, -0.58],
        [-0.42, 0.58],
        [0.42, 0.58],
      ] as const) {
        const sx = tx + lu * c - lv * s;
        const sz = tz + lu * s + lv * c;
        b.prism(circleRing(sx, sz, 0.155, 6), fy + 0.45, fy + 0.5, PAL.stoolDark, {
          reach: 'near',
          collide: false,
          bottom: PAL.stoolDark,
          occlude: false,
        });
        b.box([sx, fy, sz], [0.05, 0.45, 0.05], DECK.rail, { reach: 'near' });
      }
    };
    for (const [dx, dz, yaw] of [
      [-1.5, 2.5, 0.15],
      [2.8, 2.0, 0.15],
      [7.0, 1.5, 0.15],
      [-1.0, 6.2, 0.15],
      [3.5, 5.8, 0.15],
      [7.8, 5.2, 0.15],
      [11.8, 3.8, -0.2],
      [12.2, -1.0, -0.2],
      [8.0, -4.5, -0.1],
      [3.2, -5.0, -0.1],
      [-0.5, -8.5, 0.0],
      [4.5, -9.0, 0.0],
      [-6.8, 6.5, 0.3],
      [1.0, 10.2, 0.1],
      [5.5, 9.8, 0.1],
    ] as const) {
      placeTable(CENTER[0] + dx, CENTER[1] + dz, yaw);
    }

    // Black cone pendant lamps on long thin rods + white ceiling fans + two hanging information screens (04.jpg)
    for (const [dx, dz] of [
      [-4.0, 1.5],
      [2.0, 0.5],
      [8.0, 0.0],
      [13.5, 1.5],
      [5.0, 6.5],
      [-2.0, 8.0],
      [11.0, -4.5],
      [4.0, -7.5],
    ] as const) {
      const lx = CENTER[0] + dx;
      const lz = CENTER[1] + dz;
      const inAtrium = Math.hypot(dx, dz) < 11.8;
      const topY = inAtrium ? yDrumTop - 0.7 : yCeil;
      const lampY = yMain + 3.85;
      b.box([lx, lampY + 0.18, lz], [0.03, topY - lampY - 0.18, 0.03], PAL.metalDark, { reach: 'near' });
      b.prism(circleRing(lx, lz, 0.18, 6), lampY, lampY + 0.18, PAL.metalDark, {
        reach: 'near',
        collide: false,
        bottom: PAL.signWhite,
        occlude: false,
      });
    }
    for (const [dx, dz] of [
      [14.2, -2.5],
      [14.0, 4.5],
      [7.5, 11.0],
      [-3.5, 11.5],
    ] as const) {
      const fx = CENTER[0] + dx;
      const fz = CENTER[1] + dz;
      const fy = yCeil - 0.65;
      b.box([fx, fy, fz], [0.06, 0.65, 0.06], DECK.white, { reach: 'near' });
      b.box([fx, fy, fz], [1.45, 0.04, 0.14], DECK.white, { yaw: 0.4, reach: 'near' });
      b.box([fx, fy, fz], [1.45, 0.04, 0.14], { mat: 'render', hex: '#e4e6e3' }, { yaw: 1.97, reach: 'near' });
    }
    for (const [dx, dz, yaw] of [
      [-6.2, -3.5, 0.4],
      [1.2, -3.8, 0.25],
    ] as const) {
      const sx = CENTER[0] + dx;
      const sz = CENTER[1] + dz;
      b.box([sx, yMain + 3.05, sz], [1.6, 0.65, 0.08], DECK.screenBlue, { yaw, reach: 'near' });
      b.box([sx, yMain + 3.7, sz], [0.04, yCeil - yMain - 3.7, 0.04], DECK.rail, { reach: 'near' });
    }

    // --- 10. East / NE flank: dark horizontal louvres & open-air terrace railing (02.jpg right, 03.jpg) ---
    const eastFlankEdges: [P2, P2][] = [
      [
        [-409.0, 191.9],
        [-402.9, 201.5],
      ],
      [
        [-402.9, 201.5],
        [-412.8, 207.7],
      ],
      [
        [-412.8, 207.7],
        [-414.0, 212.5],
      ],
      [
        [-414.0, 212.5],
        [-415.2, 218.8],
      ],
      [
        [-415.2, 218.8],
        [-419.6, 223.8],
      ],
      [
        [-419.6, 223.8],
        [-411.6, 232.2],
      ],
    ];
    for (const [a, c] of eastFlankEdges) {
      const L = dist2(a, c);
      // White corner piers + dark horizontal louvre screen band across the upper flank (02.jpg right)
      wallBox(b, a, c, 0, Math.min(1.6, L * 0.25), yBase, yCeil, -0.4, 0.2, DECK.white, 'far', true);
      wallBox(b, a, c, 0, L, yMain + 2.0, yCeil, -0.25, 0.25, DECK.louvre, 'far', false);
      wallBox(b, a, c, 0, L, yCeil, yRoof + 0.1, -0.3, 0.55, DECK.roofEdge, 'far', false);
      // Grey vertical-picket terrace railing along the NE edge
      b.railing([a, c], yMain, 1.05, DECK.rail, null, false);
    }
  },
});
