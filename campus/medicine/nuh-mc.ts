import { clean, defineBuilding, dist2, lerp, offset, surf, type FacadeRecipe } from '../../bake/builder.ts';
import { Plane } from '../parts.ts';
import { groundRange, horizLouvres, nuhCross, outwardEdge, PAL, vertFins, wallBox, wallText } from './kit.ts';

/**
 * NUH Medical Centre (20 storeys, Kahler Slater / CIAP, 2013).
 *
 * Calibrated against realism refs nuh-medical-centre/01..09.jpg:
 * - Main 19-20 storey blue-grey reflective curtain-wall slab (#4B6070) with floor-band sunshades,
 *   recessed L6-7 sky-garden loggia, and twin vertical-louvred white end cores carrying blue cross +
 *   `NUH` + `National University Hospital` on both south and east faces of the SE core.
 * - East/NE road frontage (03, 04, 06): huge ~58 m long × 6.4 m high floating white perforated
 *   podium prow (#C9CDD2 / #E8EAEB) cantilevering sharply over the bend above a continuous dark
 *   purple-grey perforated metal mesh screen (#3C3755 / #5B5C66), beige-pink coursed street-level
 *   stone (#C9B3A8), recessed dark glazed strip, and sloping steel louvre strip; carrying blue `3` +
 *   `MEDICAL CENTRE` at the NE end and NCIS cross + title at the SE end.
 * - North/NW planted corner balconies (01, 03): 10+ floors of hanging plants and tilted pale
 *   blue-grey glass blades (#7FA3B8) between two white fins.
 * - West podium (01, 02): staggered woven tilted blue-grey glass blades with green roof and high
 *   green climber wall below; white square-panel tower foot with narrow dark slits.
 * - Cascading magenta bougainvillea planters along the SE inner podium curve (09.jpg) and royal
 *   palms + tiered garden trees along South Buona Vista Rd and the west drop-off drive.
 */
const CORE_WHITE = surf('render', '#e8eaeb');
const PROW_WHITE = surf('metal', '#d4d8dc');
const PROW_SEAM = surf('metal', '#b2b7be');
const MESH_DARK = surf('metal', '#48455c');
const STONE_PINK = surf('concrete', '#c9b3a8');
const STONE_COURSE = surf('concrete', '#ab968c');
const MC_GLASS = surf('glass', '#4b6070');
const MC_SPANDREL = surf('glass', '#2d3b46');
const BLADE_BLUE = surf('glass', '#7fa3b8');
const LOUVRE_ALU = surf('louvre', '#868f96');
const BOUGAINVILLEA = surf('paint', '#b8326a');
const CLIMBER_GREEN = surf('hedge', '#446838');

const MC_CURTAIN: FacadeRecipe = {
  kind: 'curtain',
  wall: CORE_WHITE,
  glass: MC_GLASS,
  spandrel: MC_SPANDREL,
  bay: 1.8,
  sill: 0.45,
  head: 3.45,
  reveal: 0.08,
  mullion: { width: 0.07, depth: 0.1, surface: PAL.midGrey },
  ledge: { depth: 0.35, thick: 0.1, at: 3.5, surface: PAL.silver },
  endPier: 0.5,
};

export default defineBuilding({
  id: 'medicine-nuh-mc',
  replaces: [
    'w380518636',
    'w1560211591',
    'w1560211590',
    'w1560211589',
    'w1560211586',
    'w1560211587',
    'w1560211588',
    'w1560211583',
    'w380518637',
    'w380518638',
  ],
  sources: [
    'realism refs nuh-medical-centre/03.jpg, 04.jpg, 05.jpg, 06.jpg (2022-2023): huge floating white perforated podium prow cantilevering over the road bend above dark purple-grey mesh screen, beige-pink coursed street-level stone, dark glazed strip & sloping steel louvre strip; blue square 3 + MEDICAL CENTRE (NE) & NCIS cross/title (SE); tall north louvre bay & planted corner balconies',
    'realism refs nuh-medical-centre/01.jpg, 02.jpg (2022): west side drive — woven tilted blue-grey glass blades with green roof & high green climber wall below; planted tower balconies with hanging foliage between white fins; white square-panel tower foot with vertical slits; tiered garden trees',
    'realism refs nuh-medical-centre/07.jpg, 08.jpg, 09.jpg (2025): SE/S full tower — blue-grey curtain glass with floor sunshades, L6-7 recessed loggia, twin white vertical-louvred cores with NUH cross + NUH + National University Hospital on both south and east faces, east horizontal louvre veil, SE curve magenta bougainvillea planters, royal palms on South Buona Vista Rd',
    'OSM w380518636 & parts w1560211583..591, w380518637..638 footprints (76 m / 19-20 storeys)',
  ],
  guesses: [
    'north courtyard elevation facing NUH Main Building repeats the blue-grey curtain wall',
    'main lobby interior, rooftop plant layout, and carpark interior depth behind open south bands',
  ],
  build(b, site) {
    const slab = clean(site.def('w1560211591').poly);
    const gSlab = groundRange(site, slab);
    const y0 = 20.5;
    const low = gSlab.min - 1.5;
    const podFloors = 3;
    const podFH = 4.2;
    const podTop = y0 + podFloors * podFH; // ~33.1 m
    const towerFloors = 16;
    const towerFH = 3.85;
    const towerTop = podTop + towerFloors * towerFH; // ~94.7 m

    // --- 1. 3-storey exposed white concrete carpark podium under the main slab (07.jpg) ---
    b.storeys(
      slab,
      { y0, floors: podFloors, floorH: podFH, base: low },
      {
        kind: 'ribbon',
        wall: CORE_WHITE,
        glass: PAL.glassDark,
        spandrel: CORE_WHITE,
        bay: 4.0,
        sill: 1.5,
        head: 3.1,
        reveal: 0.75,
        mullion: { width: 0.35, depth: 0.25, surface: CORE_WHITE },
        endPier: 1.5,
      },
    );

    // --- 2. 16-storey glazed main slab above podium ---
    b.storeys(slab, { y0: podTop, floors: towerFloors, floorH: towerFH, parapet: 1.0 }, MC_CURTAIN);
    b.roof(slab, towerTop, 1.0, PAL.roofDeck, CORE_WHITE);
    b.roofPlant(slab, towerTop, LOUVRE_ALU);

    // --- 3. Recessed double-height sky-garden loggia at L6-7 on the south face (07.jpg, 08.jpg) ---
    const [southA, southB] = outwardEdge([860.2, 370.7], [918.0, 371.4], 0, 1);
    const sLen = dist2(southA, southB);
    const logY0 = podTop + 3 * towerFH;
    const logY1 = podTop + 5 * towerFH;
    wallBox(b, southA, southB, 5.0, sLen - 6.0, logY0, logY1, -0.3, 0.08, PAL.glassDark, 'far', false);
    vertFins(b, southA, southB, 5.5, sLen - 6.5, logY0 + 0.1, logY1 - 0.1, {
      spacing: 2.1,
      width: 0.18,
      depth: 0.34,
      out: 0.06,
      surface: CORE_WHITE,
      reach: 'mid',
    });

    // --- 4. Twin projecting white vertical-louvred end cores rising past roofline (07.jpg, 09.jpg) ---
    const seCore = clean([
      [917.5, 358.8],
      [929.4, 358.8],
      [929.4, 373.4],
      [917.5, 373.4],
    ]);
    const coreTop = towerTop + 5.2;
    b.prism(seCore, low, coreTop, CORE_WHITE, { top: PAL.roofDeck, reach: 'always' });
    vertFins(b, ...outwardEdge([917.5, 373.4], [929.4, 373.4], 0, 1), 1.2, 10.6, y0 + 2.0, coreTop - 7.0, {
      spacing: 0.72,
      width: 0.16,
      depth: 0.34,
      out: 0.02,
      surface: LOUVRE_ALU,
      reach: 'mid',
    });
    const [seEastA, seEastB] = outwardEdge([929.4, 358.8], [929.4, 373.4], 1, 0);
    for (let fl = 2; fl < 18; fl++) {
      const sy = y0 + fl * 3.85;
      wallBox(b, seEastA, seEastB, 4.2, 6.2, sy + 0.6, sy + 2.8, 0.02, 0.14, PAL.glassDark, 'mid', false);
    }
    // Blue NUH cross + NUH + National University Hospital on BOTH south & east faces of SE core (07.jpg, 09.jpg)
    nuhCross(b, [920.0, coreTop - 3.3, 373.45], [1, 0], 2.1, 'far');
    b.text('NUH', {
      at: [922.0, coreTop - 3.4, 373.48],
      along: [1, 0],
      height: 1.5,
      surface: PAL.nuhBlue,
      font: 'helvetiker_bold',
      reach: 'far',
      depth: 0.12,
    });
    b.text('National University Hospital', {
      at: [922.0, coreTop - 4.4, 373.48],
      along: [1, 0],
      height: 0.34,
      surface: PAL.nuhBlue,
      font: 'helvetiker_bold',
      reach: 'mid',
    });
    nuhCross(b, [929.45, coreTop - 3.3, 370.4], [0, -1], 2.1, 'far');
    b.text('NUH', {
      at: [929.48, coreTop - 3.4, 368.4],
      along: [0, -1],
      height: 1.5,
      surface: PAL.nuhBlue,
      font: 'helvetiker_bold',
      reach: 'far',
      depth: 0.12,
    });
    b.text('National University Hospital', {
      at: [929.48, coreTop - 4.4, 368.4],
      along: [0, -1],
      height: 0.34,
      surface: PAL.nuhBlue,
      font: 'helvetiker_bold',
      reach: 'mid',
    });

    // SW & NW end cores + planted balconies between white fins on north/NW corner (01.jpg, 03.jpg)
    const swCore = clean([
      [841.2, 359.5],
      [860.4, 359.5],
      [860.4, 371.2],
      [841.2, 371.2],
    ]);
    b.prism(swCore, low, coreTop - 0.6, CORE_WHITE, { top: PAL.roofDeck, reach: 'always' });
    vertFins(b, ...outwardEdge([841.2, 371.2], [860.4, 371.2], 0, 1), 2.4, 16.4, y0 + 2.0, coreTop - 4.5, {
      spacing: 0.85,
      width: 0.16,
      depth: 0.34,
      out: 0.02,
      surface: LOUVRE_ALU,
      reach: 'mid',
    });
    const nwCore = clean(site.def('w1560211590').poly);
    b.prism(nwCore, low, towerTop + 2.8, CORE_WHITE, { top: PAL.roofDeck, reach: 'far' });
    // Blue NUH cross + NUH at top of NW north-facing core (03.jpg upper right!)
    nuhCross(b, [844.0, towerTop + 1.2, 319.35], [-1, 0], 1.8, 'far');
    b.text('NUH', {
      at: [847.2, towerTop + 1.0, 319.32],
      along: [-1, 0],
      height: 1.25,
      surface: PAL.nuhBlue,
      font: 'helvetiker_bold',
      reach: 'far',
    });

    // Planted balconies with tilted blue-grey glass blades & hanging greenery along north tower face (01.jpg, 03.jpg)
    const [northA, northB] = outwardEdge([852.0, 317.2], [916.0, 317.2], 0, -1);
    for (let fl = 2; fl < 13; fl += 2) {
      const by = podTop + fl * towerFH;
      // Tilted blue-grey glass shade blades & planted balcony trough boxes
      wallBox(b, northA, northB, 4.0, 26.0, by, by + 0.55, 0.1, 1.35, BLADE_BLUE, 'mid', false);
      wallBox(b, northA, northB, 5.0, 25.0, by + 0.55, by + 1.25, 0.25, 1.2, CLIMBER_GREEN, 'mid', false);
    }

    // --- 5. Dense horizontal silver-grey louvre veil across upper 14 storeys of EAST face (09.jpg) ---
    const [eastA, eastB] = outwardEdge([926.0, 317.5], [928.9, 358.5], 1, 0);
    const eLen = dist2(eastA, eastB);
    horizLouvres(b, eastA, eastB, 2.0, eLen - 2.0, podTop + 2 * towerFH, towerTop + 0.4, {
      step: 0.92,
      thick: 0.16,
      depth: 0.55,
      out: 0.15,
      surface: LOUVRE_ALU,
      reach: 'mid',
    });

    // --- 6. East / NE Podium with Huge Floating White Perforated Prow, Dark Mesh & Pink-Beige Stone (03, 04, 06) ---
    for (const [id, lv, fh, col] of [
      ['w1560211589', 5, 3.8, STONE_PINK],
      ['w1560211586', 6, 3.8, CORE_WHITE],
      ['w1560211587', 1, 4.2, CORE_WHITE],
      ['w1560211588', 1, 4.5, STONE_PINK],
    ] as const) {
      const r = offset(clean(site.def(id).poly), col === STONE_PINK ? -0.1 : 0);
      const g = groundRange(site, r);
      const baseY = g.min + 0.15;
      const topY = baseY + lv * fh;
      b.prism(r, g.min - 1.5, topY, col, { top: PAL.roofGreen, reach: 'always' });
    }

    // Road-side podium elevation along [935.8, 276.5] -> [948.4, 368.2] (length ~92.5 m, faces East/ENE)
    // Note: outwardEdge points +x (East): pEdgeA = [948.4, 368.2] (south), pEdgeB = [935.8, 276.5] (north)!
    const [pEdgeA, pEdgeB] = outwardEdge([935.8, 276.5], [948.4, 368.2], 0.98, -0.14);
    const pELen = dist2(pEdgeA, pEdgeB); // ~92.5 m
    const pPl = Plane.edge(pEdgeA, pEdgeB); // u=0 at north [935.8,276.5], u=pELen at south [948.4,368.2]
    const pBase = 21.0;

    // (a) Street-level beige-pink coursed stone wall (04.jpg, 06.jpg): y = 21..29.6 m
    wallBox(b, pEdgeA, pEdgeB, 2.0, pELen - 2.0, pBase - 1.0, 29.6, -0.05, 0.35, STONE_PINK, 'always', true);
    for (let sy = 22.8; sy < 29.2; sy += 0.85) {
      pPl.rect(b, 4.0, pELen - 4.0, sy, sy + 0.05, 0.38, STONE_COURSE, 'near');
    }
    // (b) Recessed dark glazed strip with bright interior ceiling hint (04.jpg): y = 29.6..32.0 m
    wallBox(b, pEdgeA, pEdgeB, 4.0, pELen - 14.0, 29.6, 32.0, -0.15, 0.12, PAL.glassDark, 'far', false);
    // (c) Continuous dark purple-grey perforated metal mesh screen wrapping the curve (03, 04, 06): y = 32.0..38.8 m
    wallBox(b, pEdgeA, pEdgeB, 14.0, pELen - 2.0, 32.0, 38.8, 0.1, 0.72, MESH_DARK, 'always', false);
    // (d) HUGE floating white perforated podium prow box cantilevering ~2.2 m over the bend (03, 04, 06)!
    // Runs ~68 m along the middle/north-south road edge, y = 38.6..45.2 m (collide: false)
    wallBox(b, pEdgeA, pEdgeB, 14.0, pELen - 8.0, 38.6, 45.2, 0.15, 2.35, PROW_WHITE, 'always', false);
    for (let u = 16.0; u < pELen - 10.0; u += 2.6) {
      pPl.rect(b, u, u + 0.05, 38.7, 45.1, 2.38, PROW_SEAM, 'near');
    }
    // (e) North end of east podium (u = 0..14 from north): tall horizontal silver louvre bay + white vertical-fin pilaster (03.jpg!)
    horizLouvres(b, pEdgeA, pEdgeB, pELen - 14.0, pELen - 2.2, 23.0, 44.5, {
      step: 0.72,
      thick: 0.12,
      depth: 0.65,
      out: 0.18,
      surface: LOUVRE_ALU,
      reach: 'mid',
    });
    wallBox(b, pEdgeA, pEdgeB, pELen - 2.2, pELen, 22.0, 45.5, 0.0, 1.8, CORE_WHITE, 'always', false);
    vertFins(b, pEdgeA, pEdgeB, pELen - 2.1, pELen - 0.1, 23.0, 45.0, {
      spacing: 0.45,
      width: 0.1,
      depth: 0.25,
      out: 1.78,
      surface: LOUVRE_ALU,
      reach: 'near',
    });

    // Signs on the floating white prow:
    // NE end: blue square `3` + `MEDICAL CENTRE` (03.jpg)
    wallBox(b, pEdgeA, pEdgeB, pELen - 21.0, pELen - 17.8, 40.4, 43.6, 2.32, 2.46, PAL.nuhBlue, 'far', false);
    wallText(b, pEdgeA, pEdgeB, '3', {
      fromLeft: 18.6,
      y: 41.2,
      height: 1.75,
      out: 2.5,
      surface: PAL.signWhite,
      reach: 'mid',
    });
    wallText(b, pEdgeA, pEdgeB, 'MEDICAL CENTRE', {
      fromLeft: 22.0,
      y: 41.4,
      height: 1.05,
      out: 2.44,
      surface: PAL.nuhBlue,
      reach: 'far',
    });
    // SE end: blue-and-red cross + `National University / Cancer Institute` (06.jpg)
    wallBox(b, pEdgeA, pEdgeB, 14.2, 16.0, 41.0, 42.8, 2.32, 2.46, PAL.nuhRed, 'far', false);
    wallText(b, pEdgeA, pEdgeB, 'National University', {
      fromLeft: pELen - 13.5,
      y: 42.2,
      height: 0.72,
      out: 2.44,
      surface: PAL.nuhBlue,
      reach: 'mid',
    });
    wallText(b, pEdgeA, pEdgeB, 'Cancer Institute', {
      fromLeft: pELen - 13.5,
      y: 41.1,
      height: 0.72,
      out: 2.44,
      surface: PAL.nuhBlue,
      reach: 'mid',
    });

    // Cascading magenta bougainvillea planters ONLY on the SE inner terrace curve (09.jpg right!)
    wallBox(b, pEdgeA, pEdgeB, 2.0, 14.0, 34.5, 36.4, 0.7, 1.3, BOUGAINVILLEA, 'mid', false);
    wallBox(b, pEdgeA, pEdgeB, 4.0, 13.0, 38.6, 40.2, 0.7, 1.25, BOUGAINVILLEA, 'mid', false);

    // --- 7. West Podium Wings (01.jpg, 02.jpg): Woven Tilted Blue-Grey Glass Blades & High Green Climber Wall ---
    for (const id of ['w1560211583', 'w380518637', 'w380518638'] as const) {
      const r = clean(site.def(id).poly);
      const g = groundRange(site, r);
      const yB = g.min + 0.15;
      const topY = yB + 13.5;
      b.storeys(
        r,
        { y0: yB, floors: 3, floorH: 4.0, parapet: 1.5, base: g.min - 1.5 },
        { ...MC_CURTAIN, glass: PAL.glassDeep, spandrel: PAL.glassDeep, ledge: undefined },
      );
      b.prism(offset(r, 0.25), topY - 1.2, topY + 0.8, CORE_WHITE, {
        top: PAL.roofGreen,
        reach: 'far',
        collide: false,
      });
      // Staggered woven blue-grey glass blades & lower green climber hedge on the west drop-off wing (w1560211583, 01.jpg)
      if (id === 'w1560211583') {
        for (let i = 0; i < r.length; i++) {
          const a = r[i];
          const c = r[(i + 1) % r.length];
          const L = dist2(a, c);
          if (L < 10) continue;
          // Lower lush green climber hedge wall (yB .. yB + 4.5)
          wallBox(b, a, c, 0.4, L - 0.4, yB, yB + 4.4, 0.12, 0.75, CLIMBER_GREEN, 'mid', false);
          // Staggered tilted blue-grey glass louver blades above (yB + 5.0 .. topY - 1.2)
          horizLouvres(b, a, c, 0.5, L - 0.5, yB + 5.0, topY - 1.2, {
            step: 0.82,
            thick: 0.16,
            depth: 0.48,
            out: 0.15,
            surface: BLADE_BLUE,
            reach: 'mid',
          });
        }
      }
    }

    // --- 8. Roadside Royal Palms (South Buona Vista Rd, 07.jpg, 09.jpg) & West Drop-Off Tiered Trees (01.jpg, 02.jpg) ---
    for (let k = 0; k < 5; k++) {
      const rx = lerp(858.0, 938.0, k / 4);
      const rz = lerp(384.0, 386.5, k / 4);
      b.trees.push({ x: rx, z: rz, radius: 2.8, species: 'royalpalm' });
    }
    for (const [tx, tz, r] of [
      [860.5, 310.0, 2.8],
      [856.0, 318.0, 2.6],
      [858.5, 326.0, 2.4],
    ] as const) {
      b.trees.push({ x: tx, z: tz, radius: r, species: 'ornamental' });
    }
  },
});
