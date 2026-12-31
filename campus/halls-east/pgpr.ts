import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  hash,
  obb,
  offset,
  resample,
  surf,
  type Builder,
  type FacadeRecipe,
  type P2,
  type P3,
  type Ring,
} from '../../bake/builder.ts';
import { PAL, framePt, frameRect, groundRange, strut, wallBox, wallText } from './kit.ts';

/**
 * Prince George's Park Residences (PGPR), Pioneer House & Helix House:
 * Rebuilt from 2022-2023 KartaView reference photos (.audit/realism/refs/pgpr/01..15.jpg):
 * - Road-side Blocks 1-12: crisp WHITE projecting bays (#E6E8EE) with TEAL-GREEN glass (#2F6F6B / #5FA79B),
 *   yellow-cream vertical recesses (#E3D09A) between bays (reversed from the old wrong yellow wall!), top
 *   two storeys of every bay crowned by a dark-steel & bright-teal-glass corner box rising 0.8 m above the
 *   parapet, continuous sloping dark blue-grey roof pergola (#55616E, 3.4 m overhang on raking struts),
 *   and dark raised block numerals (photos 01, 02, 04).
 * - Blocks 1-4 (w238932786..w238932792): 4 tall open WHITE ZIGZAG STAIR TOWERS standing in a row toward
 *   Prince George's Park Road (3.5 x 6 m, rising 1.5 m above the roof with white zigzag flights & silver
 *   rails, photos 02, 03).
 * - Repainted South Blocks (Blk 26 + Pioneer/Helix): crisp white walls over a 2 m DARK BROWN-BLACK BASE
 *   (#3A3236) with bright ORANGE-BANDED (#C77A3C) full-height glazed study-lounge stacks (photos 10-12).
 * - Former Green Canteen (w732229815) & South Amenity Block (w241523920): white walls crowned by BIG ANGULAR
 *   PROJECTING TEAL FISH-SCALE BOXES (#1F8F92 with #1B6E70 seam ribs, photo 09).
 * - Main Foyer (w251677507): silver 3D space-frame skylight canopy with pale blue-green glass (#8FC2C2),
 *   curved split-stone feature wall with rectangular planter cutout & dark-bronze "21, 25, 27, 29, 35, 37 & 39
 *   / PRINCE GEORGE'S PARK / RESIDENCES" lettering, 6 silver flagpoles, fan palms, and green slate drive (photo 06).
 * - Central Dining / Foodgle Hub Pavilion (w732229814): full-height dark glazing, white fascia, curved
 *   horizontal louvered rooftop screen, reflecting pool, and stepped concrete plaza seating.
 */

const PG = {
  white: surf('render', '#e6e8ee'),
  recessCream: surf('render', '#e3d09a'),
  glassTeal: surf('glass', '#2f6f6b'),
  glassBright: surf('glass', '#5fa79b'),
  steelGrid: surf('metal', '#3c4650'),
  pergola: surf('metal', '#55616e'),
  darkBase: surf('concrete', '#3a3236'),
  orangeBand: surf('paint', '#c77a3c'),
  tealScale: surf('metal', '#1f8f92'),
  tealSeam: surf('metal', '#1b6e70'),
  tanBase: surf('render', '#c99c66'),
  skylightTeal: surf('glass', '#8fc2c2'),
  railGreen: surf('metal', '#2f826c'),
} as const;

const PGPR_ROAD_BLOCKS: readonly { id: string; num?: string; stairTower?: boolean; tanFoot?: boolean }[] = [
  { id: 'w238932786', stairTower: true, tanFoot: true },
  { id: 'w238932783', num: '2', stairTower: true, tanFoot: true },
  { id: 'w238932785', num: '3', stairTower: true, tanFoot: true },
  { id: 'w238932792', stairTower: true, tanFoot: true },
  { id: 'w238932778', num: '5' },
  { id: 'w238932780', num: '6' },
  { id: 'w238932775' },
  { id: 'w1084099106' },
  { id: 'w238932782' },
  { id: 'w238932777' },
  { id: 'w238932781' },
  { id: 'w238932776' },
  { id: 'w238932768', tanFoot: true }, // Block 13 (14 lv)
  { id: 'w238932769', tanFoot: true }, // Block 14 (14 lv)
];

const PGPR_SOUTH_BLOCKS = [
  'w238932790', // Blk 26 (7 lv)
  'w238932766',
  'w238932772',
  'w238932773',
  'w238932774',
  'w238932793',
  'w238932794',
] as const;

const PGPR_AMENITY_IDS = [
  'w251677507', // Main Foyer space-frame canopy
  'w732229814', // Central dining / Foodgle Hub pavilion
  'w732229815', // Former Green Canteen (teal fish-scale boxes!)
  'w241523920', // South 2-storey amenity block (teal fish-scale boxes!)
  'w238932795', // Circular 2-storey amenity pavilion
] as const;

const WHITE_TEAL_RECIPE: FacadeRecipe = {
  kind: 'ribbon',
  wall: PG.white,
  spandrel: PG.white,
  glass: PG.glassTeal,
  bay: 10.5,
  sill: 0.85,
  head: 2.35,
  reveal: 0,
  endPier: 0.45,
};

const BLANK_WHITE: FacadeRecipe = {
  kind: 'blank',
  wall: PG.white,
  glass: PG.glassTeal,
  bay: 5.0,
  sill: 1.0,
  head: 2.2,
  reveal: 0.1,
};

/** Build a tall open white zigzag stair tower standing proud on the road-facing end of Blocks 1-4 (photos 02, 03). */
function addRoadStairTower(b: Builder, a: P2, c: P2, y0: number, lv: number, floorH: number) {
  const L = dist2(a, c);
  const n = edgeNormal(a, c);
  const t: P2 = [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
  const w = Math.min(3.8, L * 0.42);
  const u0 = (L - w) / 2;
  const u1 = u0 + w;
  const dOut = 4.6;
  const topY = y0 + lv * floorH + 1.5;
  const p3 = (u: number, d: number, y: number): P3 => [a[0] + t[0] * u + n[0] * d, y, a[1] + t[1] * u + n[1] * d];
  const p2 = (u: number, d: number): P2 => [a[0] + t[0] * u + n[0] * d, a[1] + t[1] * u + n[1] * d];

  // Solid front/back spine walls framing the open side of the white stair tower
  const cMid = p2((u0 + u1) / 2, dOut / 2);
  // Two outer front piers + solid top header frame (photo 02!)
  for (const su of [u0 + 0.25, u1 - 0.25]) {
    const cp = p2(su, dOut);
    b.box([cp[0], y0 - 0.8, cp[1]], [0.55, topY - y0 + 0.8, 0.55], PG.white, {
      yaw: Math.atan2(t[1], t[0]),
      reach: 'far',
      collide: false,
    });
  }
  b.prism(frameRect(cMid, t, n, -w / 2, w / 2, -dOut / 2, dOut / 2), topY - 0.65, topY, PG.white, {
    bottom: PG.white,
    collide: false,
    occlude: false,
    reach: 'far',
  });
  // Solid side wall on the right half so the left side reveals open zigzag flights
  wallBox(b, a, c, u1 - 0.35, u1, y0 - 0.6, topY - 0.6, 0.0, dOut, PG.white, 'far', false);

  // Crisp white zigzag stair flights visible across all 7 storeys on the open face (photo 02!)
  for (let f = 0; f < lv; f++) {
    const yf = y0 + f * floorH;
    // Landing slab
    wallBox(b, a, c, u0, u1, yf, yf + 0.28, dOut - 1.3, dOut, PG.white, 'mid', false);
    if (f < lv - 1) {
      const dA = f % 2 === 0 ? 0.6 : dOut - 1.2;
      const dB = f % 2 === 0 ? dOut - 1.2 : 0.6;
      strut(b, p3(u0 + 0.2, dA, yf + 0.25), p3(u0 + 0.2, dB, yf + floorH + 0.25), 0.28, 0.55, PG.white, 'far');
      strut(b, p3(u0 + 0.15, dA, yf + 1.05), p3(u0 + 0.15, dB, yf + floorH + 1.05), 0.06, 0.06, PAL.steel, 'mid');
    }
  }
}

/**
 * Dress a road-side PGPR block with:
 * - Yellow-cream recessed vertical niches (#E3D09A) alternating with crisp white bays
 * - Top 2-storey dark-steel & bright-teal-glass corner boxes rising 0.8 m above the parapet (photos 02, 04!)
 * - Continuous sloping dark blue-grey steel pergola projecting 3.4 m on raking struts (photos 01, 04!)
 * - Optional raised dark block numeral
 */
function dressRoadBlock(
  b: Builder,
  ring: Ring,
  y0: number,
  topY: number,
  lv: number,
  floorH: number,
  opts: { num?: string; stairTower?: boolean },
) {
  let numPlaced = false;
  let stairPlaced = false;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const c = ring[(i + 1) % ring.length];
    const L = dist2(a, c);
    const n = edgeNormal(a, c);

    // Blocks 1-4 road-facing NNW ends get the tall white zigzag stair towers (photo 02)
    if (opts.stairTower && !stairPlaced && L >= 5.5 && L <= 15.0 && n[1] < -0.35) {
      stairPlaced = true;
      addRoadStairTower(b, a, c, y0, lv, floorH);
      continue;
    }

    if (L < 12.0) continue;
    // Focus rich architectural bays & pergolas on road-facing and side faces (skip hidden inner back faces to stay well under 35k tris)
    if (n[1] > 0.55) continue;

    const unitPitch = 12.5;
    const count = Math.max(1, Math.floor((L - 1.5) / unitPitch));
    const step = (L - 1.5) / count;
    const recessW = Math.min(3.4, step * 0.3);
    const bayW = Math.min(6.4, step - recessW - 0.6);

    for (let k = 0; k < count; k++) {
      const uStart = 0.75 + k * step;
      // 1. Yellow-cream vertical recess band (#E3D09A) between white bays (photo 04!)
      if (k > 0) {
        wallBox(b, a, c, uStart - recessW * 0.5, uStart + recessW * 0.5, y0 + 0.5, topY + 0.2, -0.02, 0.14, PG.recessCream, 'far', false);
      }

      // 2. Top 2-storey dark-steel & bright-teal-glass corner box rising 0.85 m above parapet (photos 02, 04!)
      const b0 = uStart + recessW * 0.5 + 0.25;
      const b1 = Math.min(L - 0.5, b0 + bayW);
      if (b1 - b0 > 2.2) {
        const yBox0 = Math.max(y0 + floorH, topY - 2 * floorH + 0.3);
        const yBox1 = topY + 1.15;
        const bMid = (b0 + b1) / 2;
        wallBox(b, a, c, b0, b1, yBox0, yBox1, 0.0, 0.58, PG.glassBright, 'far', false);
        // Crisp dark-steel top fascia, mid floor transom & center vertical grid mullion (photos 02, 04!)
        wallBox(b, a, c, b0 - 0.06, b1 + 0.06, yBox1 - 0.18, yBox1 + 0.04, 0.48, 0.68, PG.steelGrid, 'mid', false);
        wallBox(b, a, c, b0 - 0.06, b1 + 0.06, (yBox0 + yBox1) / 2 - 0.08, (yBox0 + yBox1) / 2 + 0.08, 0.48, 0.66, PG.steelGrid, 'mid', false);
        wallBox(b, a, c, bMid - 0.08, bMid + 0.08, yBox0, yBox1, 0.48, 0.66, PG.steelGrid, 'mid', false);

        // Dark raised block numeral on the road-facing white bay (photo 03, 04)
        if (opts.num && !numPlaced && n[1] < -0.25) {
          numPlaced = true;
          wallText(b, a, c, opts.num, {
            fromLeft: L - bMid,
            y: y0 + 2.2 * floorH,
            height: 0.8,
            out: 0.14,
            surface: PAL.signDark,
            reach: 'far',
          });
        }
      }
    }

    // 3. Continuous sloping dark blue-grey steel slatted roof pergola projecting 3.4 m (photos 01, 04!)
    const pYIn = topY + 1.15;
    const pYOut = topY + 1.95;
    const outDist = 3.4;
    // 3 crisp longitudinal purlins reading as a dense slatted canopy plane (front, mid, inner)
    for (const frac of [0.35, 0.68, 1.0]) {
      const d = outDist * frac;
      const yp = pYIn + (pYOut - pYIn) * frac;
      strut(b, [a[0] + n[0] * d, yp, a[1] + n[1] * d], [c[0] + n[0] * d, yp, c[1] + n[1] * d], 0.14, 0.16, PG.pergola, 'far');
    }
    const rafters = Math.max(2, Math.min(5, Math.round(L / 7.0)));
    for (let r = 0; r <= rafters; r++) {
      const f = r / rafters;
      const rx = a[0] + (c[0] - a[0]) * f;
      const rz = a[1] + (c[1] - a[1]) * f;
      strut(b, [rx, pYIn, rz], [rx + n[0] * outDist, pYOut, rz + n[1] * outDist], 0.12, 0.16, PG.pergola, 'far');
    }
  }
}

/** Dress repainted south blocks (Blk 26 & Pioneer/Helix) with orange-banded glazed study-lounge stacks (photo 10, 12). */
function dressSouthBlock(b: Builder, ring: Ring, y0: number, topY: number, lv: number, floorH: number) {
  let loungeDone = false;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const c = ring[(i + 1) % ring.length];
    const L = dist2(a, c);
    if (L < 10.5) continue;

    // Glazed study-lounge stack (~5.5 m wide) with proud bright ORANGE spandrel bands (#C77A3C, photo 10!)
    if (!loungeDone) {
      loungeDone = true;
      const u0 = L * 0.52;
      const u1 = Math.min(L - 0.8, u0 + 5.2);
      wallBox(b, a, c, u0, u1, y0 + 2.0, topY, 0.0, 0.28, PG.glassBright, 'far', false);
      for (let f = 1; f <= lv; f++) {
        const yf = y0 + f * floorH;
        wallBox(b, a, c, u0 - 0.08, u1 + 0.08, yf - 0.55, yf + 0.05, 0.18, 0.45, PG.orangeBand, 'far', false);
      }
    }

    // Sloping roof pergola along long south block edge
    const n = edgeNormal(a, c);
    const pYIn = topY + 1.1;
    const pYOut = topY + 1.85;
    const outDist = 3.0;
    strut(b, [a[0] + n[0] * outDist, pYOut, a[1] + n[1] * outDist], [c[0] + n[0] * outDist, pYOut, c[1] + n[1] * outDist], 0.14, 0.16, PG.pergola, 'far');
    const rafters = Math.max(3, Math.min(7, Math.round(L / 5.0)));
    for (let r = 0; r <= rafters; r++) {
      const f = r / rafters;
      const rx = a[0] + (c[0] - a[0]) * f;
      const rz = a[1] + (c[1] - a[1]) * f;
      strut(b, [rx, pYIn, rz], [rx + n[0] * outDist, pYOut, rz + n[1] * outDist], 0.1, 0.14, PG.pergola, 'mid');
    }
  }
}

export default defineBuilding({
  id: 'halls-east-pgpr',
  replaces: [...PGPR_ROAD_BLOCKS.map((x) => x.id), ...PGPR_SOUTH_BLOCKS, ...PGPR_AMENITY_IDS],
  sources: [
    '.audit/realism/refs/pgpr/01..08.jpg (2022-2023 KartaView): crisp white road-side residential bays (#E6E8EE) with yellow-cream vertical recesses (#E3D09A), bright teal-green glass corner boxes rising above roof parapets, 4 tall open white zigzag stair towers on Blocks 1-4, continuous sloping blue-grey roof pergolas, block numerals, Main Foyer space-frame canopy with blue-green glass, split-stone wall opening, 6 flagpoles & slate drive',
    '.audit/realism/refs/pgpr/09..14.jpg (2023 KartaView): south court angular teal fish-scale cladding boxes (#1F8F92) over white amenity walls, repainted white south blocks with dark brown-black base (#3A3236) and orange-banded glazed lounge stacks (#C77A3C), north service yard tan base',
    '.audit/realism/refs/pgpr/15.jpg (Wikimedia Commons): Foodgle Hub central plaza pavilion context',
    'OSM footprints & heights for PGPR Blocks 1-14, Blk 26, Pioneer/Helix blocks, w251677507, w732229814, w732229815, w241523920, w238932795',
  ],
  guesses: [
    'Central plaza layout between Foodgle Hub and Main Foyer retains the 2008 reflecting pool and stepped seating blocks (post-repaint central plaza unphotographed)',
    'Pioneer House & Helix House signage omitted; their residential slabs repeat the photographed 2023 south-side repainted white + dark base + orange lounge-stack vocabulary',
    'Tops of Blocks 10-12 repeat the photographed teal-glass corner boxes and continuous sloping roof pergolas',
    'Teal fish-scale diamond seams on Former Green Canteen (w732229815) and w241523920 simplified to angular teal boxes with dark-teal edge framing to stay under triangle budget',
  ],
  grades: [
    {
      ring: clean([
        [511, 616],
        [545, 616],
        [545, 637],
        [511, 637],
      ]),
      y: 25.8,
      falloff: 5,
    },
  ],
  paving: [
    clean([
      [511, 617],
      [545, 617],
      [545, 637],
      [511, 637],
    ]),
    clean([
      [485, 642],
      [542, 642],
      [542, 668],
      [485, 668],
    ]),
  ],
  clearTrees: [
    clean([
      [460, 602],
      [555, 602],
      [555, 636],
      [460, 636],
    ]),
  ],
  build(b, site) {
    // =========================================================================
    // 1. ROAD-SIDE RESIDENTIAL BLOCKS 1-14 (Crisp white + teal glass + yellow-cream recesses + pergolas)
    // =========================================================================
    for (const cfg of PGPR_ROAD_BLOCKS) {
      const def = site.def(cfg.id);
      const ring = clean(def.poly);
      const g = groundRange(site, ring);
      const lv = Math.max(5, def.levels);
      const floorH = 3.15;
      const y0 = g.min + 0.1;
      const baseLow = g.min - 2.0;
      const topY = y0 + lv * floorH;
      const isTower = lv >= 12; // Blocks 13 & 14

      // Tan service-yard foot survives only at Blocks 1-4 & 13-14 feet; Blocks 5-12 are crisp white down to ground (photos 01, 02, 04, 14)
      if (cfg.tanFoot) {
        b.storeys(ring, { y0, floors: 1, floorH, base: baseLow }, (_a, _c, len) =>
          len < 4.5 ? { ...BLANK_WHITE, wall: PG.tanBase } : { ...WHITE_TEAL_RECIPE, wall: PG.tanBase, spandrel: PG.tanBase },
        );
        b.storeys(ring, { y0: y0 + floorH, floors: lv - 1, floorH, parapet: 0.9 }, (_a, _c, len) =>
          len < (isTower ? 10.5 : 4.5) ? BLANK_WHITE : WHITE_TEAL_RECIPE,
        );
      } else {
        b.storeys(ring, { y0, floors: lv, floorH, parapet: 0.9, base: baseLow }, (_a, _c, len) =>
          len < 4.5 ? BLANK_WHITE : WHITE_TEAL_RECIPE,
        );
      }
      b.roof(ring, topY, 0.9, PAL.roofDeck, PG.white);

      dressRoadBlock(b, ring, y0, topY, lv, floorH, { num: cfg.num, stairTower: cfg.stairTower });

      // Rooftop stair/lift core headhouse
      const o = obb(ring);
      const coreW = Math.min(7.0, o.hu * 0.42);
      const coreD = Math.min(5.2, o.hv * 0.62);
      const coreRing = frameRect(o.c, o.u, [-o.u[1], o.u[0]], -coreW / 2, coreW / 2, -coreD / 2, coreD / 2);
      b.prism(coreRing, topY - 0.1, topY + 2.8, PG.white, { top: PAL.roofDeck, reach: 'far', collide: false });

      // Telecom masts on Blocks 9 & 10
      if (cfg.id === 'w238932782' || cfg.id === 'w238932777') {
        for (const du of [-2.0, 0.8, 2.6]) {
          const mp = framePt(o.c, o.u, [-o.u[1], o.u[0]], du, 0);
          b.column(mp[0], mp[1], 0.08, topY + 2.6, topY + 7.0, PAL.steel, 'mid');
        }
      }
    }

    // =========================================================================
    // 2. REPAINTED SOUTH BLOCKS (Blk 26 & Pioneer/Helix: white walls, 2 m dark base, orange lounge bands)
    // =========================================================================
    for (const id of PGPR_SOUTH_BLOCKS) {
      const def = site.def(id);
      const ring = clean(def.poly);
      const g = groundRange(site, ring);
      const lv = Math.max(5, def.levels);
      const floorH = 3.15;
      const y0 = g.min + 0.1;
      const topY = y0 + lv * floorH;

      // Dark brown-black repainted 2.0 m base plinth (#3A3236, photos 09, 11)
      b.prism(offset(ring, 0.08), g.min - 2.0, y0 + 2.0, PG.darkBase, { collide: false, occlude: false, reach: 'far' });
      b.storeys(ring, { y0, floors: lv, floorH, parapet: 0.9, base: g.min - 2.0 }, (_a, _c, len) =>
        len < 4.5 ? BLANK_WHITE : WHITE_TEAL_RECIPE,
      );
      b.roof(ring, topY, 0.9, PAL.roofDeck, PG.white);
      dressSouthBlock(b, ring, y0, topY, lv, floorH);
    }

    // =========================================================================
    // 3. PGPR MAIN FOYER SPACE-FRAME GLASS CANOPY & STACKED-STONE WALL (w251677507, photo 06)
    // =========================================================================
    const foyerDef = site.def('w251677507');
    const foyerRing = clean(foyerDef.poly);
    const foyerG = groundRange(site, foyerRing);
    const foyerFloorY = 26.0;
    const foyerCanopyY = foyerFloorY + 7.2;

    b.prism(foyerRing, foyerG.min - 1.5, foyerFloorY, PAL.concretePlinth, {
      top: PAL.pgprSlate,
      reach: 'always',
      collide: true,
    });
    for (const p of resample(offset(foyerRing, -1.2), 7.5, true)) {
      b.box([p[0], foyerFloorY - 0.3, p[1]], [0.72, 7.5, 0.72], PG.white, { reach: 'far', collide: true });
    }
    // Pale blue-green skylight glass roof slab (#8FC2C2, photo 06) + silver perimeter truss fascia
    b.prism(foyerRing, foyerCanopyY + 0.9, foyerCanopyY + 1.12, PG.skylightTeal, {
      top: PG.skylightTeal,
      bottom: PG.skylightTeal,
      reach: 'always',
      collide: false,
    });
    const fOut = offset(foyerRing, 0.25);
    const fIn = offset(foyerRing, -0.25);
    b.prism(fOut, foyerCanopyY + 0.65, foyerCanopyY + 1.15, PAL.pgprSpaceFrame, {
      holes: [fIn],
      reach: 'always',
      collide: false,
    });

    // 3D silver steel space-frame truss grid underneath skylight (photo 06)
    const sfX0 = 514,
      sfX1 = 542,
      sfZ0 = 619,
      sfZ1 = 635,
      sfStep = 5.5;
    const yBot = foyerCanopyY;
    const yTop = foyerCanopyY + 0.9;
    for (let x = sfX0; x <= sfX1; x += sfStep) {
      const zMin = Math.max(sfZ0, 617.5 + ((x - 528) * (x - 528)) / 22);
      if (zMin < sfZ1 - 2) {
        strut(b, [x, yBot, zMin], [x, yBot, sfZ1], 0.1, 0.1, PAL.pgprSpaceFrame, 'mid');
        strut(b, [x, yTop, zMin], [x, yTop, sfZ1], 0.1, 0.1, PAL.pgprSpaceFrame, 'mid');
      }
    }
    for (let z = sfZ0; z <= sfZ1; z += sfStep) {
      const halfSpan = Math.sqrt(Math.max(0, (z - 617.5) * 22));
      const xMin = Math.max(sfX0, 528 - halfSpan);
      const xMax = Math.min(sfX1, 528 + halfSpan);
      if (xMax - xMin > 3) {
        strut(b, [xMin, yBot, z], [xMax, yBot, z], 0.1, 0.1, PAL.pgprSpaceFrame, 'mid');
        strut(b, [xMin, yTop, z], [xMax, yTop, z], 0.1, 0.1, PAL.pgprSpaceFrame, 'mid');
        for (let x = Math.ceil(xMin / sfStep) * sfStep; x <= xMax - sfStep; x += sfStep) {
          strut(b, [x, yBot, z], [x + sfStep * 0.5, yTop, Math.min(sfZ1, z + sfStep * 0.5)], 0.07, 0.07, PAL.pgprSpaceFrame, 'near');
        }
      }
    }

    // Rusticated stacked-stone entrance feature wall with exact dark-bronze signage (photo 06!)
    const wallRing = clean([
      [521.0, 632.8],
      [536.5, 632.8],
      [536.5, 634.2],
      [521.0, 634.2],
    ]);
    b.prism(wallRing, foyerFloorY - 0.5, foyerFloorY + 6.0, PAL.pgprStoneWall, { reach: 'always', collide: true });
    // Freestanding split-stone wing wall, 6 flagpoles & fan palms south of the foyer turnaround loop (w540790023) so buses pass clear (photo 06!)
    const wingWall = clean([
      [544.5, 625.0],
      [546.0, 625.0],
      [546.0, 631.8],
      [544.5, 631.8],
    ]);
    b.prism(wingWall, foyerFloorY - 0.5, foyerFloorY + 4.8, PAL.pgprStoneWall, { reach: 'far', collide: true });
    // 6 silver flagpoles beside the wing wall (photo 06)
    for (let i = 0; i < 6; i++) {
      const fx = 547.2 + i * 1.1;
      const fz = 625.5 + i * 0.35;
      const fg = site.ground(fx, fz);
      b.column(fx, fz, 0.055, fg - 0.2, fg + 9.2, PAL.steel, 'mid');
    }
    // Fan palms lining the foyer approach south of the carriageway (photo 06 right)
    for (const [px, pz, r] of [
      [550.5, 624.0, 2.3],
      [555.0, 622.5, 2.5],
      [559.5, 621.0, 2.2],
    ] as const) {
      b.tree({ x: px, z: pz, radius: r, species: 'royalpalm', y: site.ground(px, pz) });
    }

    // Split-face texture courses (kept compact for triangle budget)
    const COURSE = 0.9;
    for (let row = 0; row * COURSE < 4.2; row++) {
      const y = foyerFloorY + 0.95 + row * COURSE;
      let u = 0;
      for (let k = 1; u < 14.5; k++) {
        const w = 2.6 + hash(row * 2.3, k * 4.1) * 1.8;
        const pick = hash(k * 7.3, row * 3.1, 40);
        const tone = pick > 0.84 ? PAL.pgprStoneBrown : pick > 0.55 ? PAL.pgprStoneGold : PAL.pgprStoneBuff;
        wallBox(b, [521.0, 632.8], [536.5, 632.8], u, Math.min(15.5, u + w) - 0.05, y, y + COURSE - 0.05, -0.05, 0.03 + hash(row * 5.7, k * 2.9) * 0.05, tone, 'near', false);
        u += w;
      }
    }
    b.prism(
      clean([
        [521.0, 631.6],
        [536.5, 631.6],
        [536.5, 632.8],
        [521.0, 632.8],
      ]),
      foyerFloorY,
      foyerFloorY + 0.85,
      PG.white,
      { reach: 'mid', collide: true },
    );
    b.planting(
      clean([
        [521.2, 631.7],
        [536.3, 631.7],
        [536.3, 632.7],
        [521.2, 632.7],
      ]),
      { y: foyerFloorY + 0.85, size: 0.9, density: 1.4 },
    );

    const swA: P2 = [521.0, 632.8];
    const swB: P2 = [536.5, 632.8];
    wallText(b, swA, swB, '21, 25, 27, 29, 35, 37 & 39', {
      fromLeft: 2.3,
      y: foyerFloorY + 4.45,
      height: 0.46,
      out: 0.11,
      surface: PAL.signBronze,
      font: 'optimer_bold',
      reach: 'mid',
    });
    wallText(b, swA, swB, "PRINCE GEORGE'S PARK", {
      fromLeft: 2.2,
      y: foyerFloorY + 3.65,
      height: 0.5,
      out: 0.11,
      surface: PAL.signBronze,
      font: 'optimer_bold',
      reach: 'mid',
    });
    wallText(b, swA, swB, 'RESIDENCES', {
      fromLeft: 5.0,
      y: foyerFloorY + 2.85,
      height: 0.52,
      out: 0.11,
      surface: PAL.signBronze,
      font: 'optimer_bold',
      reach: 'mid',
    });

    // =========================================================================
    // 4. CENTRAL DINING / FOODGLE HUB PAVILION (w732229814) & PLAZA
    // =========================================================================
    const hubRing = clean(site.def('w732229814').poly);
    const hubG = groundRange(site, hubRing);
    const hubY0 = hubG.min + 0.1;
    const hubL2 = hubY0 + 4.2;
    const hubRoof = hubL2 + 3.6;

    b.glazing(offset(hubRing, -1.2), {
      y0: hubY0 - 0.5,
      y1: hubL2,
      bay: 3.8,
      glass: PG.glassTeal,
      mullion: { width: 0.08, depth: 0.1, surface: PG.steelGrid },
      closed: true,
      reach: 'far',
    });
    for (const p of resample(offset(hubRing, -0.35), 6.5, true)) {
      b.column(p[0], p[1], 0.24, hubG.min - 1.0, hubL2, PG.white, 'mid');
    }
    b.prism(hubRing, hubL2 - 0.2, hubRoof, PG.white, { top: PAL.roofDeck, bottom: PG.white, reach: 'always' });
    b.prism(offset(hubRing, -0.4), hubRoof, hubRoof + 2.2, PAL.pgprLouvre, {
      holes: [offset(hubRing, -0.75)],
      reach: 'always',
      collide: false,
    });

    const poolRing = clean([
      [505.5, 650.0],
      [519.0, 652.0],
      [517.0, 665.0],
      [503.5, 663.0],
    ]);
    const poolG = groundRange(site, poolRing);
    const poolY = poolG.mid + 0.15;
    b.prism(poolRing, poolG.min - 1.5, poolY, PAL.concretePlinth, { top: PAL.pgprWater, reach: 'mid', collide: false });
    b.prism(offset(poolRing, 0.35), poolG.min - 1.5, poolY + 0.28, PAL.concretePlinth, {
      holes: [poolRing],
      reach: 'mid',
      collide: true,
    });
    for (let ix = 0; ix < 5; ix++) {
      for (let iz = 0; iz < 4; iz++) {
        const bx = 519.5 + ix * 3.1;
        const bz = 648.0 + iz * 3.1;
        const bg = site.ground(bx, bz);
        const h = 0.65 + ((ix + iz) % 3) * 0.42;
        if (ix === 2 && iz === 1) {
          b.box([bx, bg - 0.5, bz], [2.8, 1.4, 2.8], PAL.pgprStoneWall, { reach: 'mid', collide: true });
          b.tree({ x: bx, z: bz, y: bg + 0.9, radius: 3.4, species: 'ornamental' });
        } else {
          b.box([bx, bg - 0.4, bz], [1.65, h + 0.4, 1.65], PG.white, { reach: 'near', collide: true });
        }
      }
    }

    // =========================================================================
    // 5. FORMER GREEN CANTEEN (w732229815) & SOUTH AMENITY BLOCKS (w241523920, w238932795)
    //    Feature: BIG ANGULAR PROJECTING TEAL FISH-SCALE CLADDING BOXES (#1F8F92, photo 09!)
    // =========================================================================
    for (const id of ['w732229815', 'w241523920', 'w238932795'] as const) {
      const def = site.def(id);
      const ring = clean(def.poly);
      const g = groundRange(site, ring);
      const lv = Math.max(1, def.levels);
      const flH = 3.8;
      const y0 = g.min + 0.1;
      const drawnH = Math.max(lv * flH, g.max - g.min + 3.5);
      const floors = Math.max(1, Math.round(drawnH / flH));
      const actualFlH = drawnH / floors;
      const topY = y0 + drawnH;
      b.storeys(
        ring,
        { y0, floors, floorH: actualFlH, parapet: 0.7, base: g.min - 1.8 },
        {
          kind: 'ribbon',
          wall: PG.white,
          spandrel: PG.white,
          glass: PG.glassTeal,
          bay: 5.8,
          sill: 0.9,
          head: actualFlH - 0.75,
          reveal: 0.14,
        },
      );
      b.roof(ring, topY, 0.7, PAL.roofDeck, PG.white);

      // Iconic big angular projecting TEAL fish-scale boxes on w732229815 & w241523920 (photo 09!)
      if (id === 'w732229815' || id === 'w241523920') {
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i];
          const c = ring[(i + 1) % ring.length];
          const L = dist2(a, c);
          if (L < 14.0) continue;
          const nBoxes = Math.max(2, Math.min(3, Math.floor(L / 10.5)));
          const step = L / nBoxes;
          for (let k = 0; k < nBoxes; k++) {
            const u0 = k * step + 1.1;
            const u1 = u0 + Math.min(6.4, step - 2.2);
            const yB0 = topY - 0.2;
            const yB1 = topY + 3.6;
            // Big angular teal fish-scale box standing proud over the white lower wall (photo 09)
            wallBox(b, a, c, u0, u1, yB0, yB1, -2.5, 1.35, PG.tealScale, 'far', false);
            // Dark-teal edge seam ribs
            wallBox(b, a, c, u0 - 0.06, u1 + 0.06, yB0 - 0.06, yB0 + 0.1, 1.25, 1.42, PG.tealSeam, 'mid', false);
            wallBox(b, a, c, u0 - 0.06, u1 + 0.06, yB1 - 0.08, yB1 + 0.06, 1.25, 1.42, PG.tealSeam, 'mid', false);
          }
          break;
        }
      }
    }
  },
});
