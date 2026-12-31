import {
  area,
  clamp,
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  obb,
  offset,
  surf,
  type Builder,
  type FacadeRecipe,
  type P2,
  type P3,
  type Ring,
  type Site,
} from '../../bake/builder.ts';
import { PAL, framePt, frameRect, groundRange, slopedSlab, wallBox, wallText } from './kit.ts';

/**
 * King Edward VII Hall (KEVII, 1A Kent Ridge Road) + Basketball Court Grandstand (w1150363318):
 * Rebuilt from 2022-2023 KartaView & Flickr reference photos (.audit/realism/refs/ke7-hall/01..12.jpg):
 * - Replaces the old wrong red-brick generic specs for all 14 KEVII Hall blocks cleanly via `replaces`.
 * - Cream-white concrete structural frame (#E4DCD0; warm pinkish cream #DDD0C2 on south terraced blocks)
 *   with tall full-height projecting white piers (~0.8 m wide, 0.7 m proud every ~8.2 m), crisp horizontal
 *   floor beams (0.45 m), dark-bronze sliding window bands (#2C3036), and signature PALE SEA-GREEN MOSAIC
 *   spandrel panels (#A9BDB3) under the windows (photos 01, 02, 05).
 * - Blocks stand over steep mown grass banks on short cream concrete piers with a dark ~0.9 m undercroft
 *   shadow gap beneath the road-side lowest floor (photo 01).
 * - Open white end stair towers projecting from block ends with chunky sloping solid cream concrete
 *   zigzag parapets, dark top-landing window strip, and low mono-pitch/gabled caps (photos 01, 05, 06).
 * - Low-pitch red-brown clay-tile gable roofs (#9C5F55) with wide flat cream eaves (1.15 m overhang,
 *   #CFC3B6 soffit) so from below the wide flat cream eaves dominate (photos 01, 05, 06).
 * - Communal Hall (w238933471): two-level cream concrete frame with deep brackets, trellis beam, and steep
 *   red-brown tiled gables above (photos 10, 12).
 * - Top gate on Kent Ridge Road: iconic black entrance monument with stepped white horizontal stripes,
 *   white serif "KING EDWARD VII HALL / 1A Kent Ridge Road", hall arms, red hibiscus bed, white finger sign,
 *   and white flat-roofed substation/service huts with brown louvres and teal gate (photos 07, 09, 11).
 * - Open 7-tier concrete grandstand above the basketball court (w1150363318) preserved intact.
 */

const KE = {
  cream: surf('render', '#e4dcd0'),
  creamSouth: surf('render', '#ddd0c2'),
  mosaicGreen: surf('render', '#a9bdb3'),
  windowDark: surf('glass', '#2c3036'),
  mullionDark: surf('metal', '#3a3f45'),
  roofTile: surf('rooftile', '#9c5f55'),
  soffitCream: surf('render', '#cfc3b6'),
  undercroft: surf('concrete', '#292c2e'),
  monumentBlack: surf('concrete', '#222528'),
  monumentStripe: surf('render', '#eceae4'),
  signWhite: surf('sign', '#f2f3f0'),
  crestBlue: surf('paint', '#2c5b94'),
  crestGold: surf('paint', '#d8a634'),
  hutWhite: surf('render', '#e6e5e0'),
  hutLouvre: surf('louvre', '#7a6250'),
  gateTeal: surf('metal', '#28847c'),
} as const;

// Basketball court grandstand constants (preserved exactly)
const COURT: P2 = [381.24, 388.62];
const U: P2 = [0.8353, 0.5498];
const V: P2 = [0.5498, -0.8353];
const [U0, U1, V0, V1] = [1.4, 31.4, 0.8, 8.2];
const TIERS = 7,
  RISER = 0.42,
  DEPTH = (V1 - V0) / TIERS,
  Y = 37.91,
  TOP = Y + TIERS * RISER;
const pt = (u: number, v: number) => framePt(COURT, U, V, u, v);
const rect = (u0: number, u1: number, v0: number, v1: number) => clean(frameRect(COURT, U, V, u0, u1, v0, v1));

const KE7_RES_BLOCKS: readonly { id: string; floors: number; south?: boolean; eastStair?: boolean }[] = [
  { id: 'w238933469', floors: 3, eastStair: true }, // Block A (3 storeys along Prince George's Park road, photo 01)
  { id: 'r15521866_0', floors: 3, south: true, eastStair: true }, // Block B east
  { id: 'r15521866_1', floors: 3, south: true }, // Block B west
  { id: 'r15521865_0', floors: 3, south: true, eastStair: true }, // Block C east
  { id: 'r15521865_1', floors: 3, south: true }, // Block C west
  { id: 'w238933484', floors: 3, south: true }, // Block D
  { id: 'w238933477', floors: 4 }, // Block E north
  { id: 'w238933479', floors: 4 }, // Block E south
  { id: 'w238933473', floors: 4 }, // Block F north
  { id: 'w238933482', floors: 3 }, // Block F south
  { id: 'r15521864_0', floors: 3 }, // Block G south
  { id: 'r15521864_1', floors: 4 }, // Block G north
  { id: 'w238933488', floors: 4 }, // Block H
];

/** Low-pitch red-brown tiled gable roof with wide flat cream eaves (1.15 m overhang, photos 01, 05, 06). */
function ke7Roof(b: Builder, ring0: Ring, yEave: number, steep = false) {
  const ring = clean(ring0);
  if (ring.length < 3) return;
  const ob = obb(ring);
  const fill = Math.abs(area(ring)) / Math.max(1, 4 * ob.hu * ob.hv);
  const pitch = steep ? 0.44 : 0.26;
  const over = steep ? 0.85 : 1.15;
  const rise = clamp(ob.hv * pitch, 1.3, steep ? 3.8 : 2.2);

  if (fill > 0.68) {
    const HU = ob.hu + over;
    const HV = ob.hv + over;
    const v: P2 = [-ob.u[1], ob.u[0]];
    const P = (pu: number, pv: number, h: number): P3 => [
      ob.c[0] + ob.u[0] * pu + v[0] * pv,
      yEave + h,
      ob.c[1] + ob.u[1] * pu + v[1] * pv,
    ];
    const N = (nu: number, ny: number, nv: number): P3 => {
      const l = Math.hypot(nu, ny, nv) || 1;
      return [(ob.u[0] * nu + v[0] * nv) / l, ny / l, (ob.u[1] * nu + v[1] * nv) / l];
    };
    // Two low-pitch red-brown tile slopes
    b.face([P(-HU, -HV, 0), P(HU, -HV, 0), P(HU, 0, rise), P(-HU, 0, rise)], N(0, HV, -rise), KE.roofTile, 'always');
    b.face([P(HU, HV, 0), P(-HU, HV, 0), P(-HU, 0, rise), P(HU, 0, rise)], N(0, HV, rise), KE.roofTile, 'always');
    // Cream gable triangles on both ends
    for (const s of [-1, 1]) {
      const pA = P(s * HU, -HV, 0);
      const pB = P(s * HU, HV, 0);
      const pC = P(s * HU, 0, rise);
      b.face(s > 0 ? [pA, pB, pC] : [pB, pA, pC], N(s, 0, 0), KE.cream, 'always');
    }
    // Wide flat cream eave soffit & thin cream fascia board
    const eaveRing = frameRect(ob.c, ob.u, v, -HU, HU, -HV, HV);
    b.prism(eaveRing, yEave - 0.22, yEave, KE.cream, {
      top: false,
      bottom: KE.soffitCream,
      collide: false,
      occlude: false,
      reach: 'always',
    });
    return;
  }

  // Concave polygon fallback: wide flat cream eave soffit + low-pitch tiled hip skirt
  const outRing = clean(offset(ring, 0.85, 1.4), 0.15);
  const useOut = outRing.length >= 3 && Math.abs(area(outRing)) > Math.abs(area(ring)) ? outRing : ring;
  b.prism(useOut, yEave - 0.22, yEave, KE.cream, {
    top: KE.roofTile,
    bottom: KE.soffitCream,
    collide: false,
    occlude: false,
    reach: 'always',
  });
  const ins = clamp(Math.min(ob.hu, ob.hv) * 0.4, 1.5, 4.0);
  const inner = clean(offset(useOut, -ins, 1.4), 0.15);
  if (inner.length >= 3 && Math.abs(area(inner)) > 16) {
    b.sweep(
      useOut,
      [
        [0, yEave],
        [-ins, yEave + rise],
      ],
      KE.roofTile,
      'always',
    );
    b.prism(inner, yEave + rise - 0.14, yEave + rise, KE.roofTile, {
      collide: false,
      occlude: false,
      reach: 'always',
    });
  }
}

/** Open white end stair tower with grounded corner columns, vertical-edged sloping solid cream parapets & low cap (photos 01, 05, 06). */
function addOpenEndStair(b: Builder, site: Site, a: P2, c: P2, y0: number, floors: number, floorH: number, creamSurf = KE.cream) {
  const len = dist2(a, c);
  const n = edgeNormal(a, c);
  const t: P2 = [(c[0] - a[0]) / len, (c[1] - a[1]) / len];
  const u0 = 0.25;
  const u1 = Math.min(len - 0.25, 6.2);
  const depth = 3.2;
  const p2 = (u: number, d: number): P2 => [a[0] + t[0] * u + n[0] * d, a[1] + t[1] * u + n[1] * d];

  // Outer white corner columns grounded all the way into the sloped grass bank so nothing ever floats!
  const yTop = y0 + floors * floorH;
  for (const su of [u0, u1]) {
    const cp = p2(su, depth);
    const cg = site.ground(cp[0], cp[1]);
    const yBot = Math.min(y0 - 0.8, cg - 1.2);
    b.box([cp[0], yBot, cp[1]], [0.48, Math.max(1.0, yTop - yBot + 0.15), 0.48], creamSurf, {
      yaw: Math.atan2(t[1], t[0]),
      reach: 'far',
      collide: false,
    });
  }

  // Solid vertical-edged sloping cream concrete zigzag stair parapets & horizontal landing parapets (photos 05, 06!)
  for (let f = 0; f < floors; f++) {
    const yf = y0 + f * floorH;
    // Horizontal landing parapet slab
    const landU0 = f % 2 === 0 ? u0 : u1 - 1.8;
    const landU1 = f % 2 === 0 ? u0 + 1.8 : u1;
    wallBox(b, a, c, landU0, landU1, yf, yf + 1.0, depth - 0.24, depth + 0.06, creamSurf, 'mid', false);
    if (f < floors - 1) {
      const lo = f % 2 === 0 ? u0 + 1.65 : u1 - 1.65;
      const hi = f % 2 === 0 ? u1 - 0.2 : u0 + 0.2;
      const dOff = f % 2 === 0 ? 0 : 0.08;
      const pts: [P2, P2, P2, P2] = [
        p2(lo, depth - 0.26 + dOff),
        p2(hi, depth - 0.26 + dOff),
        p2(hi, depth - 0.02 + dOff),
        p2(lo, depth - 0.02 + dOff),
      ];
      slopedSlab(
        b,
        pts,
        [yf + 1.0, yf + floorH + 1.0, yf + floorH + 1.0, yf + 1.0],
        0.96,
        creamSurf,
        creamSurf,
        creamSurf,
        'far',
      );
    }
  }
  // Dark bronze window strip at the top landing (photo 06!)
  wallBox(b, a, c, u0 + 0.5, u1 - 0.5, yTop - 1.35, yTop - 0.25, depth - 0.14, depth + 0.02, KE.windowDark, 'mid', false);
  // Low-pitch gable/mono-pitch cap over the end stair tower
  const midC = p2((u0 + u1) / 2, depth / 2);
  const capRing = frameRect(midC, t, n, -(u1 - u0) / 2 - 0.65, (u1 - u0) / 2 + 0.65, -depth / 2 - 0.4, depth / 2 + 0.65);
  b.prism(capRing, yTop - 0.05, yTop + 0.35, creamSurf, { top: KE.roofTile, bottom: KE.soffitCream, collide: false, occlude: false, reach: 'far' });
}

function buildKe7Block(b: Builder, site: Site, cfg: { id: string; floors: number; south?: boolean; eastStair?: boolean }) {
  const def = site.def(cfg.id);
  const ring = clean(def.poly);
  const g = groundRange(site, ring);
  const floorH = 3.05;
  const wallCream = cfg.south ? KE.creamSouth : KE.cream;

  // Steep ridge seating: ensure the uphill side shows full storeys (min 2.5 storeys above g.max)
  // while the downhill base drops cleanly below g.min behind short piers & dark undercroft gap (photo 01!)
  const totalH = cfg.floors * floorH;
  const y0 = Math.max(g.min + 0.95, g.max - floorH * 0.45);
  const top = y0 + totalH;

  // Dark recessed undercroft foundation skirt behind perimeter cream piers (photo 01!)
  const innerSkirt = clean(offset(ring, -0.55, 1.4));
  const skirtRing = innerSkirt.length >= 3 ? innerSkirt : ring;
  b.prism(skirtRing, g.min - 2.2, y0 + 0.05, KE.undercroft, { collide: true, reach: 'far' });

  // Signature KE7 facade: pale sea-green mosaic spandrel panel (#A9BDB3, 1.2 m high) under a
  // dark-bronze sliding window band (#2C3036, 1.2 m high), framed by thick cream floor beams (0.45 m)
  // and major protruding full-height cream piers (~0.8 m wide, 0.65 m proud every ~8.2 m, photos 01, 02!)
  const mainRecipe: FacadeRecipe = {
    wall: wallCream,
    spandrel: KE.mosaicGreen,
    glass: KE.windowDark,
    kind: 'ribbon',
    bay: 4.3,
    sill: 1.45,
    head: 2.65,
    reveal: 0.24,
    ledge: { depth: 0.48, thick: 0.42, at: 0, surface: wallCream },
    fins: { every: 2, depth: 0.68, width: 0.72, surface: wallCream },
  };
  const endRecipe: FacadeRecipe = {
    wall: wallCream,
    spandrel: KE.mosaicGreen,
    glass: KE.windowDark,
    kind: 'ribbon',
    bay: 5.5,
    sill: 1.25,
    head: 2.5,
    reveal: 0.2,
    ledge: { depth: 0.38, thick: 0.36, at: 0, surface: wallCream },
  };

  b.storeys(ring, { y0, floors: cfg.floors, floorH }, (_a, _c, len) => (len < 11.5 ? endRecipe : mainRecipe));

  // Short cream concrete piers dropping from y0 down into the sloped grass bank along long walls (photo 01!)
  let addedStair = false;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const c = ring[(i + 1) % ring.length];
    const L = dist2(a, c);
    if (L >= 11.5) {
      const nPiers = Math.max(2, Math.round(L / 7.5));
      for (let k = 0; k <= nPiers; k++) {
        const px = a[0] + ((c[0] - a[0]) * k) / nPiers;
        const pz = a[1] + ((c[1] - a[1]) * k) / nPiers;
        const pg = site.ground(px, pz);
        if (y0 > pg - 0.1) {
          b.box([px, pg - 0.6, pz], [0.65, Math.max(0.8, y0 - pg + 0.7), 0.65], wallCream, {
            reach: 'mid',
            collide: false,
          });
        }
      }
    } else if (!addedStair && L >= 5.5 && L <= 10.5) {
      // Open white end stair tower on the east road-facing end (Blocks A, B, C) or outer short end (photos 01, 05, 06)
      const n = edgeNormal(a, c);
      if (!cfg.eastStair || n[0] > 0.45) {
        addedStair = true;
        addOpenEndStair(b, site, a, c, y0, cfg.floors, floorH, wallCream);
      }
    }
  }

  ke7Roof(b, ring, top, false);
}

function buildCommunalHallAndTopGate(b: Builder, site: Site) {
  // --- 1. Communal Hall (w238933471, photos 10, 12): two-level cream frame with deep brackets & steep red tile gables ---
  const def = site.def('w238933471');
  const ring = clean(def.poly);
  const g = groundRange(site, ring);
  const floorH = 3.5;
  const floors = 3;
  const y0 = Math.max(g.min + 0.2, g.max - floorH * 1.15);
  const top = y0 + floors * floorH;

  b.prism(offset(ring, 0.06), g.min - 2.0, y0 + 0.1, PAL.concretePlinth, { collide: false, occlude: false });
  b.storeys(
    ring,
    { y0, floors, floorH, base: g.min - 2.0 },
    {
      wall: KE.cream,
      spandrel: KE.mosaicGreen,
      glass: KE.windowDark,
      kind: 'ribbon',
      bay: 3.4,
      sill: 1.1,
      head: 2.85,
      reveal: 0.4,
      ledge: { depth: 0.85, thick: 0.38, at: 0, surface: KE.cream },
      fins: { every: 2, depth: 0.75, width: 0.48, surface: KE.cream },
      mullion: { width: 0.08, depth: 0.08, surface: KE.mullionDark },
    },
  );
  ke7Roof(b, ring, top, true);

  // --- 2. Top Gate Monument ("KING EDWARD VII HALL / 1A Kent Ridge Road") & White Substation Huts (photos 07, 09, 11) ---
  // Positioned along Kent Ridge Road top gate (~[526, 434], facing NE toward Kent Ridge Road [554, 419])
  const monC: P2 = [526.0, 434.0];
  const monG = site.ground(monC[0], monC[1]);
  const monU: P2 = [-0.62, -0.78]; // along sign face
  const monN: P2 = [0.78, -0.62]; // facing NE toward road
  const mA: P2 = [monC[0] - monU[0] * 2.2, monC[1] - monU[1] * 2.2];
  const mB: P2 = [monC[0] + monU[0] * 2.2, monC[1] + monU[1] * 2.2];
  // Check edgeNormal(mA, mB) points roughly along monN
  const [eA, eB] = edgeNormal(mA, mB)[0] * monN[0] + edgeNormal(mA, mB)[1] * monN[1] > 0 ? [mA, mB] : [mB, mA];
  // Black stone slab with stepped white horizontal stripes (photo 11!)
  wallBox(b, eA, eB, 0, 4.4, monG - 0.3, monG + 1.85, -0.24, 0.24, KE.monumentBlack, 'mid', true);
  wallBox(b, eA, eB, 0.1, 4.3, monG + 1.12, monG + 1.2, 0.22, 0.28, KE.monumentStripe, 'near', false);
  wallBox(b, eA, eB, 0.1, 3.8, monG + 0.82, monG + 0.88, 0.22, 0.28, KE.monumentStripe, 'near', false);
  wallText(b, eA, eB, 'KING EDWARD VII HALL', {
    fromLeft: 1.0,
    y: monG + 1.32,
    height: 0.22,
    out: 0.28,
    surface: KE.signWhite,
    font: 'optimer_bold',
    reach: 'mid',
  });
  wallText(b, eA, eB, '1A Kent Ridge Road', {
    fromLeft: 1.5,
    y: monG + 0.94,
    height: 0.13,
    out: 0.28,
    surface: KE.signWhite,
    reach: 'near',
  });
  // Full-colour hall crest shield standing on the left end of the monument (photo 11)
  wallBox(b, eA, eB, 3.55, 4.25, monG + 0.8, monG + 1.9, 0.24, 0.34, KE.crestBlue, 'mid', false);
  wallBox(b, eA, eB, 3.7, 4.1, monG + 1.05, monG + 1.65, 0.32, 0.38, KE.crestGold, 'near', false);
  // Red hibiscus & yellow-green shrub bed wrapping the monument (photo 11)
  b.planting(frameRect(monC, monU, monN, -2.6, 2.6, -1.0, 1.3), { size: 0.95, density: 1.5 });

  // White rendered flat-roofed substation / plant huts with overhanging roofs, brown louvres & teal gate (photos 09, 11)
  const hutC: P2 = [516.5, 418.0];
  const hutG = site.ground(hutC[0], hutC[1]);
  const hutRing = frameRect(hutC, monU, monN, -4.8, 4.8, -2.4, 2.4);
  b.prism(hutRing, hutG - 1.2, hutG + 3.8, KE.hutWhite, { top: PAL.roofDeck, reach: 'far', collide: true });
  b.prism(frameRect(hutC, monU, monN, -5.2, 5.2, -2.7, 3.1), hutG + 3.6, hutG + 4.2, KE.hutWhite, {
    top: PAL.roofDeck,
    bottom: KE.soffitCream,
    collide: false,
    reach: 'far',
  });
  // Brown horizontal louvre vent band & teal gate panel (photo 09, 11)
  const [hA, hB] = edgeNormal(
    framePt(hutC, monU, monN, -4.8, 2.4),
    framePt(hutC, monU, monN, 4.8, 2.4),
  )[0] * monN[0] > 0
    ? [framePt(hutC, monU, monN, -4.8, 2.4), framePt(hutC, monU, monN, 4.8, 2.4)]
    : [framePt(hutC, monU, monN, 4.8, 2.4), framePt(hutC, monU, monN, -4.8, 2.4)];
  wallBox(b, hA, hB, 1.0, 4.4, hutG + 1.0, hutG + 2.1, -0.02, 0.1, KE.hutLouvre, 'mid', false);
  wallBox(b, hA, hB, 5.4, 8.2, hutG + 0.1, hutG + 2.5, -0.02, 0.1, KE.gateTeal, 'mid', false);
}

export default defineBuilding({
  id: 'halls-east-ke7-stand',
  replaces: [
    'w1150363318',
    'w238933471',
    ...KE7_RES_BLOCKS.map((x) => x.id),
  ],
  sources: [
    'OSM w1150363318: building=grandstand beside the basketball court; Esri World Imagery z19 (7 open tiers, 30 x 7.4 m)',
    '.audit/realism/refs/ke7-hall/01..12.jpg (2022-2023 KartaView & Flickr): cream-white concrete structural grid (#E4DCD0) with tall full-height projecting piers, pale sea-green mosaic panels (#A9BDB3) under dark-bronze sliding window bands, short piers & dark undercroft gap over mown grass banks, open white end stair towers with sloping solid parapets, low-pitch red-brown tiled gable roofs with wide flat cream eaves (1.15 m), Communal Hall gables, black-and-white striped KING EDWARD VII HALL entrance monument & white substation huts by Kent Ridge Road top gate',
    'OSM footprints w238933469 (Blk A), r15521866_0/_1 (Blk B), r15521865_0/_1 (Blk C), w238933484 (Blk D), w238933477/w238933479 (Blk E), w238933473/w238933482 (Blk F), r15521864_0/_1 (Blk G), w238933488 (Blk H), w238933471 (Communal Hall)',
  ],
  guesses: [
    'Grandstand step height 0.42 m, plain concrete with no rails (unseen from aerial imagery)',
    'West wing Blocks E-H (screened by trees in photos 07-08) and Communal Hall north front repeat the photographed Block A/B/C cream concrete grid, pale sea-green mosaic panels, open end stairs and wide-eave tiled gable roofs',
    'Exact storey counts for Blocks E-H (3-4 storeys) inferred from hillside slope to match the 3 road-side storeys seen on Blocks A-C',
  ],
  grades: [
    {
      ring: rect(U0 - 0.4, U1 + 0.4, V0, V1 + 1.6),
      y: (x, z) =>
        Y + RISER * Math.min(TIERS, Math.max(0, ((x - COURT[0]) * V[0] + (z - COURT[1]) * V[1] - V0) / DEPTH)) - 0.25,
      falloff: 4,
    },
  ],
  clearTrees: [
    rect(U0 - 1, U1 + 1, V0 - 2, V1 + 3),
    // Keep mowed grass bank in front of Block A along Prince George's Park Road open as in photos 01, 02
    clean([
      [524, 554],
      [588, 554],
      [588, 566],
      [524, 566],
    ]),
  ],
  build(b, site) {
    // 1. Basketball court grandstand (preserved intact)
    for (let i = 0; i < TIERS; i++)
      b.prism(rect(U0, U1, V0 + i * DEPTH, V1), Y - 0.8, Y + (i + 1) * RISER, PAL.bleacher, {
        reach: 'far',
        collide: true,
      });
    const mid = 16.3;
    b.stairs(pt(mid, V0 - DEPTH / 2), pt(mid, V1 - DEPTH / 2), 1.6, Y, TOP, PAL.bleacher);
    b.prism(rect(mid - 0.8, mid + 0.8, V1, V1 + 2), TOP - 0.8, TOP, PAL.paver, { reach: 'far', collide: true });
    b.prism(rect(U0 - 0.25, U0, V0, V1), Y - 0.8, TOP + 0.3, PAL.bleacher, { reach: 'far', collide: true });

    // 2. King Edward VII Hall residential blocks A-H & Communal Hall + Top Gate
    for (const cfg of KE7_RES_BLOCKS) buildKe7Block(b, site, cfg);
    buildCommunalHallAndTopGate(b, site);
  },
});
