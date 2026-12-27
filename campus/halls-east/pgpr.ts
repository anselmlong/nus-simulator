import {
  clean,
  defineBuilding,
  dist2,
  hash,
  obb,
  offset,
  resample,
  type Builder,
  type FacadeRecipe,
  type P2,
  type Ring,
} from '../../bake/builder.ts';
import { PAL, framePt, frameRect, groundRange, strut, wallBox, wallText } from './kit.ts';

/**
 * Prince George's Park Residences (PGPR), including Pioneer House & Helix House:
 *   - 21 curved/stepped residential slabs (7, 9, and 14 storeys) with signature 3-tone
 *     colour blocking (warm tan lower base, pale cream upper walls, crisp off-white
 *     projecting vertical window bay stacks), white window sunshade hoods, stair headhouses,
 *     and cantilevered dark-charcoal steel pergola roof trellises.
 *   - Main Foyer (w251677507): silver-grey 3D tubular steel space-frame glass skylight canopy
 *     on tall square cream concrete columns over a slate-tiled ramp, backed by the golden
 *     stacked-stone feature wall bearing "21, 25, 27, 29, 35, 37 & 39 / PRINCE GEORGE'S PARK /
 *     RESIDENCES".
 *   - Central Dining / Foodgle Hub Pavilion (w732229814) with full-height dark glazing, white
 *     curved fascia, curved horizontal metal-louvered rooftop screen, reflecting pool, and
 *     stepped square concrete seating/planter blocks in the central plaza.
 *   - Remaining PGPR amenity blocks (w732229815 Former Green Canteen, w241523920, w238932795).
 */

const PGPR_RES_IDS = [
  'w238932786', // Block 1 (7 lv)
  'w238932783', // Block 2 (7 lv)
  'w238932785', // Block 3 (7 lv)
  'w238932792', // Block 4 (7 lv)
  'w238932778', // Block 5 (7 lv)
  'w238932780', // Block 6 (7 lv)
  'w238932775', // Block 7 (7 lv)
  'w1084099106', // Block 8 (7 lv)
  'w238932782', // Block 9 (9 lv)
  'w238932777', // Block 10 (9 lv)
  'w238932781', // Block 11 (9 lv)
  'w238932776', // Block 12 (9 lv)
  'w238932768', // Block 13 (14 lv)
  'w238932769', // Block 14 (14 lv)
  'w238932790', // Blk 26 (7 lv)
  'w238932766', // Pioneer/Helix residential (7 lv)
  'w238932772', // Pioneer/Helix residential (7 lv)
  'w238932773', // Pioneer/Helix residential (7 lv)
  'w238932774', // Pioneer/Helix residential (7 lv)
  'w238932793', // Pioneer/Helix residential (7 lv)
  'w238932794', // Pioneer/Helix residential (7 lv)
] as const;

const PGPR_AMENITY_IDS = [
  'w251677507', // Main Foyer space-frame canopy
  'w732229814', // Central dining / Foodgle Hub pavilion
  'w732229815', // Former Green Canteen
  'w241523920', // 2-storey amenity block
  'w238932795', // Circular 2-storey amenity pavilion
] as const;

const TAN_BASE_RECIPE: FacadeRecipe = {
  kind: 'punched',
  wall: PAL.pgprTan,
  spandrel: PAL.pgprTan,
  glass: PAL.pgprGlass,
  bay: 3.1,
  open: 0.56,
  sill: 0.9,
  head: 2.35,
  reveal: 0.22,
  endPier: 0.45,
  mullion: { width: 0.08, depth: 0.04, surface: PAL.pgprBayWhite },
  ledge: { depth: 0.35, thick: 0.12, at: 2.42, surface: PAL.pgprBayWhite },
};

const CREAM_UPPER_RECIPE: FacadeRecipe = {
  kind: 'punched',
  wall: PAL.pgprCream,
  spandrel: PAL.pgprCream,
  glass: PAL.pgprGlass,
  bay: 3.1,
  open: 0.58,
  sill: 0.85,
  head: 2.4,
  reveal: 0.24,
  endPier: 0.45,
  mullion: { width: 0.08, depth: 0.04, surface: PAL.pgprBayWhite },
  ledge: { depth: 0.52, thick: 0.13, at: 2.48, surface: PAL.pgprBayWhite },
};

/**
 * Draw crisp off-white projecting vertical window bay stacks along long residential facades
 * and the signature cantilevered dark-charcoal steel roof pergola trellis (pgpr-01..03).
 */
function dressResidentialSlab(b: Builder, ring: Ring, yMid: number, topY: number, upperFloors: number, floorH: number) {
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const c = ring[(i + 1) % n];
    const L = dist2(a, c);
    if (L < 9.5) continue;

    // 1. Alternating crisp off-white projecting vertical bay stacks (pgpr-01, pgpr-03)
    const pitch = 9.0;
    const count = Math.max(1, Math.floor((L - 2.0) / pitch));
    const step = (L - 2.0) / count;
    const bayW = Math.min(3.9, step * 0.46);
    for (let k = 0; k < count; k++) {
      const uMid = 1.0 + (k + 0.5) * step;
      const u0 = uMid - bayW / 2;
      const u1 = uMid + bayW / 2;
      // Projecting crisp off-white bay spine
      wallBox(b, a, c, u0, u1, yMid, topY + 0.4, -0.05, 0.42, PAL.pgprBayWhite, 'far', false);
      // Dark window cutouts on the projecting bay face + white sunshade hood per storey
      for (let fl = 0; fl < upperFloors; fl++) {
        const wy0 = yMid + fl * floorH + 0.85;
        const wy1 = yMid + fl * floorH + 2.35;
        if (wy1 > topY - 0.1) break;
        wallBox(b, a, c, u0 + 0.35, u1 - 0.35, wy0, wy1, 0.36, 0.46, PAL.pgprGlass, 'mid', false);
        wallBox(b, a, c, u0 - 0.08, u1 + 0.08, wy1 + 0.05, wy1 + 0.18, 0.38, 0.88, PAL.pgprBayWhite, 'near', false);
      }
    }

    // 2. Signature cantilevered dark-charcoal steel pergola roof trellis (~3.1 m overhang, pgpr-01, pgpr-02)
    const pY = topY + 1.15;
    const outMax = 3.1;
    // Longitudinal front, mid, and rear fascia steel purlins
    wallBox(b, a, c, -0.4, L + 0.4, pY, pY + 0.16, outMax - 0.14, outMax, PAL.pgprPergola, 'far', false);
    wallBox(b, a, c, -0.3, L + 0.3, pY, pY + 0.14, outMax * 0.5 - 0.07, outMax * 0.5 + 0.07, PAL.pgprPergola, 'mid', false);
    wallBox(b, a, c, -0.3, L + 0.3, pY, pY + 0.14, 0.0, 0.14, PAL.pgprPergola, 'mid', false);
    // Transverse cantilevered steel rafters + vertical parapet stanchions
    const rafters = Math.max(3, Math.round(L / 2.6));
    for (let r = 0; r <= rafters; r++) {
      const u = (L * r) / rafters;
      wallBox(b, a, c, u - 0.06, u + 0.06, pY - 0.02, pY + 0.16, -0.1, outMax, PAL.pgprPergola, r % 2 === 0 ? 'far' : 'near', false);
      if (r % 3 === 0 || r === rafters) {
        wallBox(b, a, c, u - 0.08, u + 0.08, topY - 0.1, pY + 0.02, -0.05, 0.12, PAL.pgprPergola, 'mid', false);
      }
    }
  }
}

export default defineBuilding({
  id: 'halls-east-pgpr',
  replaces: [...PGPR_RES_IDS, ...PGPR_AMENITY_IDS],
  sources: [
    'dossiers/halls/pgpr-01.jpg: curved PGPR slabs along driveway, alternating cream & white projecting bays, dark cantilevered steel pergola roof trellises, telecom masts, retaining walls',
    'dossiers/halls/pgpr-02.jpg: PGPR central plaza, stepped square concrete seating/planter blocks, reflecting pool, white Foodgle Hub pavilion with curved louvered rooftop screen, open exterior stair core',
    'dossiers/halls/pgpr-03.jpg: 3-tone colour blocking (warm tan L1-L2, pale cream upper walls, crisp off-white projecting window stacks with white sunshade hoods) & geometric courtyard',
    'dossiers/halls/pgpr-04.jpg: Main Foyer (w251677507) silver 3D tubular steel space-frame skylight canopy on tall square cream columns, slate-tiled concourse, golden stacked-stone sign wall',
    'dossiers/halls/pgpr-05.jpg: Foodgle Hub dining pavilion context',
    'OSM footprints & heights for PGPR Blocks 1-14, Blk 26, Pioneer/Helix blocks, w251677507, w732229814, w732229815, w241523920, w238932795',
  ],
  guesses: [
    'Blocks 13 & 14 (14 storeys) and Pioneer/Helix residential blocks use the same 3-tone PGPR facade palette and roof pergola language',
    'Former Green Canteen (w732229815), w241523920, and w238932795 use matching cream/white plaster and dark glazing',
    'exact interior layout of the space-frame grid and Foodgle Hub behind its glazed walls',
    'exact placement of stepped seating blocks and reflecting pool between w732229814 and w251677507',
  ],
  grades: [
    {
      // Smooth slate concourse datum under Main Foyer (w251677507)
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
    // Main Foyer slate concourse
    clean([
      [511, 617],
      [545, 617],
      [545, 637],
      [511, 637],
    ]),
    // Central terraced pedestrian plaza between Foodgle Hub & Blk 7/8
    clean([
      [485, 642],
      [542, 642],
      [542, 668],
      [485, 668],
    ]),
  ],
  clearTrees: [
    // Keep the immediate driveway view of Blocks 7-10 & Main Foyer clean (pgpr-01, pgpr-04)
    clean([
      [460, 602],
      [555, 602],
      [555, 636],
      [460, 636],
    ]),
  ],
  build(b, site) {
    // =========================================================================
    // 1. ALL 21 PGPR RESIDENTIAL BLOCKS (Blocks 1-14, Blk 26, Pioneer/Helix)
    // =========================================================================
    for (const id of PGPR_RES_IDS) {
      const def = site.def(id);
      const ring = clean(def.poly);
      const g = groundRange(site, ring);
      const lv = Math.max(5, def.levels);
      const floorH = 3.35;
      // Ensure downhill base seats below g.min and uphill facade still rises to full silhouette
      const y0 = g.min + 0.1;
      const baseLow = g.min - 2.0;
      const tanFloors = Math.min(2, lv - 2);
      const upperFloors = lv - tanFloors;
      const yMid = y0 + tanFloors * floorH;
      const topY = y0 + lv * floorH;

      // Grounded concrete/tan plinth + lower 2 tan-terracotta storeys (pgpr-03)
      b.storeys(ring, { y0, floors: tanFloors, floorH, base: baseLow }, (a, c, len) =>
        len < 4.0 ? { ...TAN_BASE_RECIPE, kind: 'blank' } : TAN_BASE_RECIPE,
      );
      // Upper pale-cream storeys
      b.storeys(ring, { y0: yMid, floors: upperFloors, floorH, parapet: 1.0 }, (a, c, len) =>
        len < 4.0 ? { ...CREAM_UPPER_RECIPE, kind: 'blank' } : CREAM_UPPER_RECIPE,
      );
      b.roof(ring, topY, 1.0, PAL.roofDeck, PAL.pgprCream);

      // Projecting off-white vertical window bay stacks & cantilevered charcoal steel roof pergolas
      dressResidentialSlab(b, ring, yMid, topY, upperFloors, floorH);

      // Rooftop stair/lift core headhouse (pgpr-01, pgpr-02)
      const o = obb(ring);
      const coreW = Math.min(7.5, o.hu * 0.45);
      const coreD = Math.min(5.5, o.hv * 0.65);
      const coreRing = frameRect(o.c, o.u, [-o.u[1], o.u[0]], -coreW / 2, coreW / 2, -coreD / 2, coreD / 2);
      b.prism(coreRing, topY - 0.1, topY + 3.0, PAL.pgprCream, { top: PAL.roofDeck, reach: 'far' });

      // Rooftop telecom masts on Block 9 & Block 10 (visible in pgpr-01!)
      if (id === 'w238932782' || id === 'w238932777') {
        for (const du of [-2.2, 0.5, 2.5]) {
          const mp = framePt(o.c, o.u, [-o.u[1], o.u[0]], du, 0);
          b.column(mp[0], mp[1], 0.09, topY + 2.8, topY + 7.2, PAL.steel, 'mid');
        }
      }
    }

    // =========================================================================
    // 2. PGPR MAIN FOYER SPACE-FRAME GLASS CANOPY & STACKED-STONE WALL (w251677507, pgpr-04)
    // =========================================================================
    const foyerDef = site.def('w251677507');
    const foyerRing = clean(foyerDef.poly);
    const foyerG = groundRange(site, foyerRing);
    const foyerFloorY = 26.0;
    const foyerCanopyY = foyerFloorY + 7.2; // ~33.2 m (tall airy 7.2 m space-frame hall!)

    // Slate-tiled concourse floor slab seated cleanly down to g.min - 1.5
    b.prism(foyerRing, foyerG.min - 1.5, foyerFloorY, PAL.concretePlinth, {
      top: PAL.pgprSlate,
      reach: 'always',
      collide: true,
    });

    // Tall square cream concrete columns (~0.7 x 0.7 m) supporting the space-frame canopy (pgpr-04)
    for (const p of resample(offset(foyerRing, -1.2), 7.5, true)) {
      b.box([p[0], foyerFloorY - 0.3, p[1]], [0.72, 7.5, 0.72], PAL.pgprPlaster, { reach: 'far', collide: true });
    }

    // Translucent clear-teal skylight glass roof slab + outer silver edge fascia
    b.prism(foyerRing, foyerCanopyY + 0.9, foyerCanopyY + 1.12, PAL.pgprSkylight, {
      top: PAL.pgprSkylight,
      bottom: PAL.pgprSkylight,
      reach: 'always',
      collide: false,
    });
    // Silver perimeter truss fascia around canopy rim
    const fOut = offset(foyerRing, 0.25);
    const fIn = offset(foyerRing, -0.25);
    b.prism(fOut, foyerCanopyY + 0.65, foyerCanopyY + 1.15, PAL.pgprSpaceFrame, {
      holes: [fIn],
      reach: 'always',
      collide: false,
    });

    // 3D tubular silver steel space-frame truss grid underneath skylight (pgpr-04!)
    const sfX0 = 514;
    const sfX1 = 542;
    const sfZ0 = 619;
    const sfZ1 = 635;
    const sfStep = 4.0;
    const yBot = foyerCanopyY;
    const yTop = foyerCanopyY + 0.9;
    for (let x = sfX0; x <= sfX1; x += sfStep) {
      // Lower & upper N-S chords (clipped roughly to the curved canopy envelope)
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
        // Diagonal space-frame web struts along each grid cell (pgpr-04!)
        for (let x = Math.ceil(xMin / sfStep) * sfStep; x <= xMax - sfStep; x += sfStep) {
          strut(b, [x, yBot, z], [x + sfStep * 0.5, yTop, Math.min(sfZ1, z + sfStep * 0.5)], 0.07, 0.07, PAL.pgprSpaceFrame, 'near');
          strut(b, [x + sfStep, yBot, z], [x + sfStep * 0.5, yTop, Math.min(sfZ1, z + sfStep * 0.5)], 0.07, 0.07, PAL.pgprSpaceFrame, 'near');
        }
      }
    }

    // Golden-ochre rusticated stacked-stone entrance feature wall inside the foyer (pgpr-04!)
    // Stands along the south-central chord (x = 521..536, z = 632.8..634.0), facing North (-z) toward drop-off!
    const wallRing = clean([
      [521.0, 632.8],
      [536.5, 632.8],
      [536.5, 634.2],
      [521.0, 634.2],
    ]);
    b.prism(wallRing, foyerFloorY - 0.5, foyerFloorY + 6.0, PAL.pgprStoneWall, {
      reach: 'always',
      collide: true,
    });
    // Split-face blocks standing proud of the courses in buff, gold and brown (pgpr-04)
    const COURSE = 0.27;
    for (let row = 0; row * COURSE < 5.0; row++) {
      const y = foyerFloorY + 0.95 + row * COURSE;
      let u = 0;
      for (let k = 1; u < 15.2; k++) {
        const w = 0.35 + hash(row * 2.3, k * 4.1) * 0.55;
        const pick = hash(k * 7.3, row * 3.1, 40);
        const tone = pick > 0.86 ? PAL.pgprStoneBrown : pick > 0.6 ? PAL.pgprStoneGold : PAL.pgprStoneBuff;
        wallBox(b, [521.0, 632.8], [536.5, 632.8], u, Math.min(15.5, u + w) - 0.02, y, y + COURSE - 0.02, -0.06, 0.02 + hash(row * 5.7, k * 2.9) * 0.06, tone, 'near');
        u += w;
      }
    }
    // Low cream planter trough along the north base of the stone sign wall (pgpr-04)
    b.prism(
      clean([
        [521.0, 631.6],
        [536.5, 631.6],
        [536.5, 632.8],
        [521.0, 632.8],
      ]),
      foyerFloorY,
      foyerFloorY + 0.85,
      PAL.pgprPlaster,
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

    // Dark-bronze 3D serif signage on the north face of the golden stone wall (pgpr-04!)
    // Outward normal facing North (-z): a = [521.0, 632.8], bPt = [536.5, 632.8] -> edgeNormal(a, bPt) = [0, -1]!
    // Wait: check edgeNormal([521, 632.8], [536.5, 632.8]): dz=0, dx=+15.5 -> (0, -15.5)/15.5 = [0, -1] (North)!
    // Standing north looking south at the wall, bPt (536.5) is on the LEFT and a (521.0) is on the RIGHT.
    const swA: P2 = [521.0, 632.8];
    const swB: P2 = [536.5, 632.8];
    wallText(b, swA, swB, '21, 25, 27, 29, 35, 37 & 39', {
      fromLeft: 2.3,
      y: foyerFloorY + 4.45,
      height: 0.46,
      out: 0.1,
      surface: PAL.signBronze,
      font: 'optimer_bold',
      reach: 'mid',
    });
    wallText(b, swA, swB, "PRINCE GEORGE'S PARK", {
      fromLeft: 2.2,
      y: foyerFloorY + 3.65,
      height: 0.5,
      out: 0.1,
      surface: PAL.signBronze,
      font: 'optimer_bold',
      reach: 'mid',
    });
    wallText(b, swA, swB, 'RESIDENCES', {
      fromLeft: 5.0,
      y: foyerFloorY + 2.85,
      height: 0.52,
      out: 0.1,
      surface: PAL.signBronze,
      font: 'optimer_bold',
      reach: 'mid',
    });

    // =========================================================================
    // 3. CENTRAL DINING / FOODGLE HUB PAVILION (w732229814) & PLAZA (pgpr-02)
    // =========================================================================
    const hubRing = clean(site.def('w732229814').poly);
    const hubG = groundRange(site, hubRing);
    const hubY0 = hubG.min + 0.1;
    const hubL2 = hubY0 + 4.2;
    const hubRoof = hubL2 + 3.6;

    // Ground floor: recessed full-height dark glazing behind perimeter white columns (pgpr-02 left)
    b.glazing(offset(hubRing, -1.2), {
      y0: hubY0 - 0.5,
      y1: hubL2,
      bay: 2.2,
      glass: PAL.glassDark,
      mullion: { width: 0.08, depth: 0.1, surface: PAL.pgprPergola },
      closed: true,
      reach: 'far',
    });
    for (const p of resample(offset(hubRing, -0.35), 4.5, true)) {
      b.column(p[0], p[1], 0.24, hubG.min - 1.0, hubL2, PAL.pgprPlaster, 'mid');
    }
    // Upper crisp white plastered curved fascia band + roof (pgpr-02 left)
    b.prism(hubRing, hubL2 - 0.2, hubRoof, PAL.pgprPlaster, {
      top: PAL.roofDeck,
      bottom: PAL.pgprPlaster,
      reach: 'always',
    });
    // Iconic curved horizontal metal-louvered rooftop screen crowning Foodgle Hub (pgpr-02 left!)
    const screenOut = offset(hubRing, -0.4);
    const screenIn = offset(hubRing, -0.75);
    b.prism(screenOut, hubRoof, hubRoof + 2.2, PAL.pgprLouvre, {
      holes: [screenIn],
      reach: 'always',
      collide: false,
    });

    // Reflecting fountain pool beside Foodgle Hub & stepped square concrete plaza seating blocks (pgpr-02!)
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
    // Stepped geometric concrete cube seating & stone planter islands in the central plaza (pgpr-02 foreground)
    for (let ix = 0; ix < 5; ix++) {
      for (let iz = 0; iz < 4; iz++) {
        const bx = 519.5 + ix * 3.1;
        const bz = 648.0 + iz * 3.1;
        const bg = site.ground(bx, bz);
        const h = 0.65 + ((ix + iz) % 3) * 0.42;
        if (ix === 2 && iz === 1) {
          // Stone-clad raised planter island with ornamental tree (pgpr-02)
          b.box([bx, bg - 0.5, bz], [2.8, 1.4, 2.8], PAL.pgprStoneWall, { reach: 'mid', collide: true });
          b.tree({ x: bx, z: bz, y: bg + 0.9, radius: 3.4, species: 'ornamental' });
        } else {
          b.box([bx, bg - 0.4, bz], [1.65, h + 0.4, 1.65], PAL.pgprCream, { reach: 'near', collide: true });
        }
      }
    }

    // =========================================================================
    // 4. REMAINING PGPR AMENITY BLOCKS (w732229815, w241523920, w238932795)
    // =========================================================================
    for (const id of ['w732229815', 'w241523920', 'w238932795'] as const) {
      const def = site.def(id);
      const ring = clean(def.poly);
      const g = groundRange(site, ring);
      const lv = Math.max(1, def.levels);
      const flH = 3.8;
      // Ensure downhill ground + uphill roof clearance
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
          wall: PAL.pgprPlaster,
          spandrel: PAL.pgprCream,
          glass: PAL.pgprGlass,
          bay: 2.6,
          sill: 0.9,
          head: actualFlH - 0.75,
          reveal: 0.25,
          mullion: { width: 0.07, depth: 0.08, surface: PAL.pgprPergola },
          ledge: { depth: 0.45, thick: 0.14, at: actualFlH - 0.65, surface: PAL.pgprBayWhite },
        },
      );
      b.roof(ring, topY, 0.7, PAL.roofDeck, PAL.pgprPlaster);
    }
  },
});
