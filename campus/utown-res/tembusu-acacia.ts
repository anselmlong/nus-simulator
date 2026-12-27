import {
  clean,
  defineBuilding,
  dist2,
  obb,
  offset,
  type Builder,
  type FacadeRecipe,
  type P2,
  type Site,
} from '../../bake/builder.ts';
import {
  brickBondBoxFace,
  groundRange,
  localRect,
  PAL,
  pitchedRoof,
  plinth,
  wallBox,
  wallQuad,
} from './kit.ts';

/**
 * Tembusu College & Acacia (Cinnamon) College, DP Architects.
 *
 * Tower massing and elevations come from utown-core/erc-04.jpg and the DPA dusk view noted in
 * docs/sources/utown-res.md: two parallel white slabs separated by a narrow recessed dark core slot,
 * dense staggered brick-bond tilted box-bay windows on the long faces, flat white end walls with one
 * vertical column of tall dark openings beside one column of small tilted box bay windows, and a
 * dark grey ribbed metal crown wrapping each slab top.
 */

const PODIUM_RECIPE: FacadeRecipe = {
  kind: 'punched',
  wall: PAL.white,
  glass: PAL.greenGlass,
  bay: 3.6,
  open: 0.44,
  sill: 0.35,
  head: 2.95,
  reveal: 0.38,
  endPier: 1.1,
  mullion: { width: 0.08, depth: 0, surface: PAL.darkHood },
};

/**
 * Short end face of one Tembusu/Acacia slab (11 m wide, seen in erc-04.jpg):
 * flat white wall, one vertical column of tall dark recessed openings, and beside it
 * one vertical column of small tilted box bay windows.
 */
function slabEndFace(b: Builder, a: P2, c: P2, y0: number, floors: number, fh: number, flip = false) {
  const L = dist2(a, c);
  const y1 = y0 + floors * fh;
  wallQuad(b, a, c, 0, L, y0, y1, 0, PAL.white, 'always');

  // Column of tall dark recessed slot openings (closer to the inner core side)
  const uSlot = flip ? L * 0.28 : L * 0.72;
  const slotW = 1.65;
  // Column of small projecting tilted box bay windows (outer half of end wall)
  const uBay = flip ? L * 0.68 : L * 0.32;
  const bayW = 1.45;

  for (let k = 0; k < floors; k++) {
    const fy = y0 + k * fh;
    // Tall dark opening
    wallQuad(b, a, c, uSlot - slotW / 2, uSlot + slotW / 2, fy + 0.35, fy + fh - 0.32, 0.04, PAL.darkGlass, 'far');
    wallBox(b, a, c, uSlot - slotW / 2, uSlot + slotW / 2, fy + fh - 0.36, fy + fh - 0.22, 0.02, 0.28, PAL.darkHood, 'mid');

    // Small tilted box bay window
    const s = fy + fh * 0.26;
    const h = fy + fh * 0.76;
    wallQuad(b, a, c, uBay - bayW / 2, uBay + bayW / 2, s, h, 0.04, PAL.darkGlass, 'far');
    wallBox(b, a, c, uBay - bayW / 2 - 0.05, uBay + bayW / 2 + 0.05, h - 0.05, h + 0.14, 0.02, 0.56, PAL.darkHood, 'far');
    wallBox(b, a, c, uBay + bayW / 2 - 0.14, uBay + bayW / 2 + 0.04, s, h, 0.02, 0.48, PAL.whiteShade, 'mid');
  }
}

/** Build one twin-slab DP Architects residential tower (Tembusu or Acacia). */
function buildTwinSlabTower(b: Builder, site: Site, id: string, slideOffset: number) {
  const d = site.def(id);
  const ring = clean(d.poly);
  const o = obb(ring);
  const g = groundRange(site, ring);
  const y0 = g.min + 0.2;

  // 3-storey white podium across full footprint (~10.5 m) + 17 residential storeys (~55.25 m) + 4.6 m crown = ~70.35 m
  const podFloors = 3;
  const podFh = 3.5;
  const podTop = y0 + podFloors * podFh;
  const resFloors = 17;
  const resFh = 3.25;
  const resTop = podTop + resFloors * resFh;
  const crownH = 3.85;

  // Grounded plinth & 3-storey podium
  plinth(b, ring, g.min - 2.2, y0 + 0.1);
  b.storeys(ring, { y0, floors: podFloors, floorH: podFh, parapet: 0.9, base: g.min - 1.5 }, PODIUM_RECIPE);
  b.roof(ring, podTop, 0.9, PAL.podiumRoof, PAL.white);

  // Two parallel slabs (each ~10.8 m wide, separated by a ~4.8 m core gap) slid slightly past each other
  const halfLen = o.hu;
  const slabW = 10.6;
  const gapHalf = o.hv - slabW; // ~2.6-2.8 m half-gap -> ~5.2-5.6 m total core slot
  const slabs: { u0: number; u1: number; v0: number; v1: number; flipEnd: boolean }[] = [
    // North slab (slid slightly ENE)
    { u0: -halfLen + slideOffset, u1: halfLen, v0: -o.hv, v1: -Math.max(2.1, gapHalf), flipEnd: false },
    // South slab (slid slightly WSW, nearer in erc-04.jpg)
    { u0: -halfLen, u1: halfLen - slideOffset, v0: Math.max(2.1, gapHalf), v1: o.hv, flipEnd: true },
  ];

  // Recessed central lift core connecting the two slabs (stops slightly below crown so sky slot shows at top)
  const coreRing = localRect(o.c, o.u, -halfLen * 0.36, halfLen * 0.36, -Math.max(2.2, gapHalf) - 0.3, Math.max(2.2, gapHalf) + 0.3);
  b.prism(coreRing, podTop, resTop - 0.4, PAL.darkHood, {
    top: PAL.podiumRoof,
    reach: 'always',
    collide: true,
    occlude: true,
  });

  for (const sl of slabs) {
    const sr = localRect(o.c, o.u, sl.u0, sl.u1, sl.v0, sl.v1);
    // Solid inner core for collision, occlusion and roof base
    b.prism(offset(sr, -0.08), podTop, resTop, PAL.white, {
      top: PAL.podiumRoof,
      reach: 'always',
      collide: true,
      occlude: true,
    });

    // Apply detailed facade to all 4 edges of each slab
    for (let i = 0; i < sr.length; i++) {
      const a = sr[i],
        c = sr[(i + 1) % sr.length];
      const len = dist2(a, c);
      if (len > 20) {
        // Long side: staggered brick-bond tilted box-bay windows + horizontal fins at 1/3 and 2/3 height
        brickBondBoxFace(b, a, c, podTop, resFloors, resFh, {
          bay: 3.05,
          finFloors: [6, 12],
        });
      } else {
        // Short end: flat white wall with 1 dark slot column + 1 small tilted box-bay column
        slabEndFace(b, a, c, podTop, resFloors, resFh, sl.flipEnd);
      }
    }

    // Dark grey ribbed metal crown band wrapping each slab top (~1.5 storeys = 4.6 m, flat top)
    const crownRing = offset(sr, 0.2);
    b.prism(crownRing, resTop, resTop + crownH, PAL.crownGrey, {
      top: PAL.podiumRoof,
      bottom: PAL.crownRib,
      reach: 'always',
    });
    // Vertical ribs on crown faces
    for (let i = 0; i < crownRing.length; i++) {
      const a = crownRing[i],
        c = crownRing[(i + 1) % crownRing.length];
      const L = dist2(a, c);
      const step = 1.6;
      const n = Math.floor(L / step);
      for (let j = 1; j < n; j++) {
        const u = (L * j) / n;
        wallBox(b, a, c, u - 0.08, u + 0.08, resTop + 0.15, resTop + crownH - 0.15, 0.02, 0.16, PAL.crownRib, 'mid');
      }
    }
    b.roofPlant(sr, resTop + crownH, PAL.crownRib);
  }
}

/** Build a white Tembusu/Acacia podium hall, dining hall, or learn lobe. */
function buildCollegeHall(
  b: Builder,
  site: Site,
  id: string,
  o: { floors: number; fh: number; roof: 'hip' | 'flat' | 'planted' },
) {
  const d = site.def(id);
  const ring = clean(d.poly);
  const g = groundRange(site, ring);
  const y0 = g.min + 0.15;
  const top = y0 + o.floors * o.fh;

  plinth(b, ring, g.min - 2.2, y0 + 0.1);
  b.storeys(
    ring,
    { y0, floors: o.floors, floorH: o.fh, parapet: o.roof === 'hip' ? 0 : 0.9, base: g.min - 1.5 },
    {
      ...PODIUM_RECIPE,
      sill: Math.min(0.75, o.fh * 0.2),
      head: Math.max(1.8, o.fh * 0.78),
    },
  );

  if (o.roof === 'hip') {
    const ob = obb(ring);
    pitchedRoof(b, ob.c, ob.u, ob.hu, ob.hv, top, Math.min(3.6, ob.hv * 0.22), {
      overU: 1.1,
      overV: 1.1,
      hip: true,
      roofSurf: PAL.metalRoof,
      soffitSurf: PAL.whiteShade,
      fasciaSurf: PAL.crownGrey,
    });
  } else {
    b.roof(ring, top, 0.9, o.roof === 'planted' ? PAL.hedge : PAL.podiumRoof, PAL.white);
    if (o.roof === 'planted') {
      const inner = offset(ring, -1.4);
      if (inner.length >= 3) b.planting(inner, { size: 0.85, density: 0.7, y: top + 0.05 });
    } else {
      b.roofPlant(ring, top, PAL.crownGrey);
    }
  }
}

export default defineBuilding({
  id: 'tembusu-acacia',
  replaces: [
    'w124230878', // Tembusu Tower
    'w124542228', // Acacia (Cinnamon) Tower
    'w124230875', // Tembusu Multi-Purpose Hall
    'w124411297', // Tembusu West Learn Lobe
    'w124236990', // Dining Hall (Tembusu / Acacia)
    'w124549211', // Acacia South Learn Lobe
    'w124543531', // USP Office
    'w124543532', // Chua Thian Poh Hall
  ],
  sources: [
    'dossiers/utown-core/erc-04.jpg: Tembusu and Acacia twin-slab massing, recessed core gap, flat white south/WSW end walls (1 dark slot column + 1 small box-bay column), staggered brick-bond tilted box-bay windows on long east/SSE face, dark grey ribbed crown band wrapping each slab top',
    'DPA dusk view & legacy.yale-nus.edu.sg aerial (view-only, docs/sources/utown-res.md): pairs of dark horizontal fins at ~1/3 and ~2/3 height, white 3-storey podiums with irregular tall vertical slot windows and grey/planted roofs',
    'OSM w124230878, w124542228, w124230875, w124411297, w124236990, w124549211, w124543531, w124543532: footprints, storey counts, hipped roofs on Dining Hall and Chua Thian Poh Hall',
  ],
  guesses: [
    'north and west rear faces of Tembusu and Acacia towers repeat the photographed staggered brick-bond long face and end-wall pattern',
    'ground-level entrances, learn lobe facades, dining hall and Chua Thian Poh Hall window rhythm use the white-podium vertical-slot language (no close ground photos)',
  ],
  build(b, site) {
    // Twin-slab towers (Tembusu & Acacia/Cinnamon)
    buildTwinSlabTower(b, site, 'w124230878', 2.4);
    buildTwinSlabTower(b, site, 'w124542228', 2.8);

    // Tembusu podium blocks
    buildCollegeHall(b, site, 'w124230875', { floors: 4, fh: 3.5, roof: 'flat' }); // Tembusu MPH
    buildCollegeHall(b, site, 'w124411297', { floors: 2, fh: 3.5, roof: 'planted' }); // Tembusu West Learn Lobe
    buildCollegeHall(b, site, 'w124236990', { floors: 3, fh: 3.5, roof: 'hip' }); // Dining Hall

    // Acacia / USP podium blocks
    buildCollegeHall(b, site, 'w124549211', { floors: 2, fh: 4.0, roof: 'planted' }); // Acacia South Learn Lobe
    buildCollegeHall(b, site, 'w124543531', { floors: 2, fh: 4.0, roof: 'planted' }); // USP Office
    buildCollegeHall(b, site, 'w124543532', { floors: 5, fh: 3.5, roof: 'hip' }); // Chua Thian Poh Hall
  },
});
