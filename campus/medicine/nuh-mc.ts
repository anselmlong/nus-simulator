import { clean, defineBuilding, dist2, offset, surf, type FacadeRecipe } from '../../bake/builder.ts';
import { groundRange, horizLouvres, nuhCross, outwardEdge, PAL, vertFins, wallBox, wallText } from './kit.ts';

/**
 * NUH Medical Centre (20 storeys, Kahler Slater / CIAP, 2013).
 *
 * Signature silhouette from nuh-mc-01..04.jpg and nuh-main-05.jpg:
 * - Tall rectangular blue-grey reflective curtain-wall slab with thin horizontal sunshade fins on
 *   every floor and a recessed double-height sky-garden loggia across the SE/south face at Level 6-7
 * - Twin projecting white aluminium-clad end cores (SW and SE) rising ~3.8 m past the main roof,
 *   striped with dense vertical silver-grey louvres and carrying blue NUH cross + NUH logos on
 *   BOTH south and east faces of the SE corner core
 * - Dense horizontal silver-grey louvre screen veiling the upper 14 storeys of the east/NE face
 * - White concrete multi-storey carpark ramps & perforated grey metal mesh podium draped with
 *   magenta bougainvillea planters, plus blue "3 MEDICAL CENTRE" podium sign and 3-storey NW dark-glass wing.
 */
const CORE_WHITE = surf('render', '#e6e9eb');
const MC_GLASS = surf('glass', '#465d70');
const MC_SPANDREL = surf('glass', '#2d3b46');
const LOUVRE_ALU = surf('louvre', '#868f96');
const BOUGAINVILLEA = surf('paint', '#b8326a');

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
    'dossiers/medicine/nuh-mc-01.jpg, nuh-mc-02.jpg, nuh-mc-03.jpg: full SE/S elevation — 16 glazed tower storeys over 3-storey white carpark podium, recessed double-height sky-garden loggia at L6-7, twin vertical-louvred white end cores projecting above roof, 3-storey dark-glass podium wing with 2-band white parapet',
    'dossiers/medicine/nuh-mc-04.jpg: SE/NE corner core with blue NUH cross + NUH on BOTH faces, stacked narrow stair windows in corner crease, dense horizontal silver louvre veil on E/NE face, grey mesh podium with cascading magenta bougainvillea planters',
    'dossiers/medicine/nuh-main-05.jpg: NE podium parapet with blue "3 MEDICAL CENTRE" sign',
    'OSM w380518636 & parts w1560211583..591, w380518637..638 footprints (76 m / 19-20 storeys)',
  ],
  guesses: [
    'north courtyard elevation facing NUH Main Building repeats the blue-grey curtain wall',
    'exact carpark ramp interior depth behind the open south white slab bands',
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
    const towerTop = podTop + towerFloors * towerFH; // ~94.7 m (~74.2 m above y0)

    // --- 3-storey exposed white concrete carpark podium under the main slab (nuh-mc-01.jpg)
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

    // --- 16-storey glazed main slab above podium
    b.storeys(slab, { y0: podTop, floors: towerFloors, floorH: towerFH, parapet: 1.0 }, MC_CURTAIN);
    b.roof(slab, towerTop, 1.0, PAL.roofDeck, CORE_WHITE);
    b.roofPlant(slab, towerTop, LOUVRE_ALU);

    // --- Recessed double-height sky-garden / mechanical loggia at Level 6-7 on the south face (nuh-mc-01..02.jpg)
    const [southA, southB] = outwardEdge([860.2, 370.7], [918.0, 371.4], 0, 1);
    const sLen = dist2(southA, southB);
    const logY0 = podTop + 3 * towerFH;
    const logY1 = podTop + 5 * towerFH;
    // Deep dark recessed loggia notch across ~72% of the south slab width
    wallBox(b, southA, southB, 5.0, sLen - 6.0, logY0, logY1, -0.3, 0.08, PAL.glassDark, 'far');
    // Thin vertical white screening mullions across the recessed loggia (nuh-mc-01..02.jpg)
    vertFins(b, southA, southB, 5.5, sLen - 6.5, logY0 + 0.1, logY1 - 0.1, {
      spacing: 2.1,
      width: 0.18,
      depth: 0.34,
      out: 0.06,
      surface: CORE_WHITE,
      reach: 'mid',
    });

    // --- Twin projecting white vertical-louvred service/lift cores rising +4.2 m past the main roofline
    // 1. SE corner core (right side of nuh-mc-01..03.jpg, centre of nuh-mc-04.jpg)
    const seCore = clean([
      [917.5, 358.8],
      [929.4, 358.8],
      [929.4, 373.4],
      [917.5, 373.4],
    ]);
    const coreTop = towerTop + 5.2;
    b.prism(seCore, low, coreTop, CORE_WHITE, { top: PAL.roofDeck, reach: 'always' });
    // Dense vertical silver-grey louvres striping the south face of the SE core (outward normal = +z)
    vertFins(b, ...outwardEdge([917.5, 373.4], [929.4, 373.4], 0, 1), 1.2, 10.6, y0 + 2.0, coreTop - 7.0, {
      spacing: 0.72,
      width: 0.16,
      depth: 0.34,
      out: 0.02,
      surface: LOUVRE_ALU,
      reach: 'mid',
    });
    // Stacked narrow vertical stair windows down the east corner crease of the SE core (nuh-mc-04.jpg, outward normal = +x)
    const [seEastA, seEastB] = outwardEdge([929.4, 358.8], [929.4, 373.4], 1, 0);
    for (let fl = 2; fl < 18; fl++) {
      const sy = y0 + fl * 3.85;
      wallBox(b, seEastA, seEastB, 4.2, 6.2, sy + 0.6, sy + 2.8, 0.02, 0.14, PAL.glassDark, 'mid');
    }
    // Blue NUH cross + bold blue NUH logo on BOTH the south face AND east face of the SE core (nuh-mc-04.jpg)
    nuhCross(b, [920.2, coreTop - 3.6, 373.45], [1, 0], 2.2, 'far');
    b.text('NUH', {
      at: [922.2, coreTop - 3.8, 373.48],
      along: [1, 0],
      height: 1.55,
      surface: PAL.nuhBlue,
      font: 'helvetiker_bold',
      reach: 'far',
      depth: 0.12,
    });
    nuhCross(b, [929.45, coreTop - 3.6, 370.2], [0, -1], 2.2, 'far');
    b.text('NUH', {
      at: [929.48, coreTop - 3.8, 368.2],
      along: [0, -1],
      height: 1.55,
      surface: PAL.nuhBlue,
      font: 'helvetiker_bold',
      reach: 'far',
      depth: 0.12,
    });

    // 2. SW / West end core (left side of nuh-mc-01..03.jpg, plus w1560211590 north-west core)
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
    b.prism(nwCore, low, towerTop + 1.5, CORE_WHITE, { top: PAL.roofDeck, reach: 'far' });

    // --- Dense horizontal silver-grey louvre veil across the upper 14 storeys of the EAST / NE face (nuh-mc-04.jpg, nuh-main-05.jpg)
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

    // --- East / NE 5-6 storey podium & multi-storey carpark (w1560211589, w1560211586, w1560211587, w1560211588)
    // They share outlines, so the grey parts stand a little inside the white ones
    for (const [id, lv, fh, col] of [
      ['w1560211589', 5, 3.8, PAL.lightGrey],
      ['w1560211586', 6, 3.8, CORE_WHITE],
      ['w1560211587', 1, 4.2, CORE_WHITE],
      ['w1560211588', 1, 4.5, PAL.lightGrey],
    ] as const) {
      const r = offset(clean(site.def(id).poly), col === PAL.lightGrey ? -0.1 : 0);
      const g = groundRange(site, r);
      const baseY = g.min + 0.15;
      const topY = baseY + lv * fh;
      b.storeys(
        r,
        { y0: baseY, floors: lv, floorH: fh, parapet: 0.9, base: g.min - 1.5 },
        {
          kind: 'ribbon',
          wall: col,
          glass: PAL.glassDark,
          spandrel: col,
          bay: 2.8,
          sill: 1.3,
          head: 2.9,
          reveal: 0.25,
          endPier: 1.2,
        },
      );
      b.roof(r, topY, 0.9, PAL.roofGreen, col);
    }
    // Perforated grey mesh podium wrap + cascading pink/magenta bougainvillea planters along the SE/E edge (nuh-mc-04.jpg)
    const [pEdgeA, pEdgeB] = outwardEdge([935.8, 276.5], [948.4, 368.2], 0.98, -0.14);
    const pELen = dist2(pEdgeA, pEdgeB);
    // Mesh screen on south-east lower podium (near pEdgeB = south end)
    wallBox(b, pEdgeA, pEdgeB, pELen - 44.0, pELen - 2.0, 29.0, 38.5, 0.08, 0.35, LOUVRE_ALU, 'far');
    // Cascading bougainvillea flower planters at Levels 3 and 4 (nuh-mc-04.jpg)
    wallBox(b, pEdgeA, pEdgeB, pELen - 38.0, pELen - 10.0, 32.5, 34.4, 0.35, 0.95, BOUGAINVILLEA, 'mid');
    wallBox(b, pEdgeA, pEdgeB, pELen - 34.0, pELen - 14.0, 36.8, 38.4, 0.35, 0.9, BOUGAINVILLEA, 'mid');
    // Blue "3 MEDICAL CENTRE" sign on the NE podium parapet (nuh-main-05.jpg)
    wallBox(b, pEdgeA, pEdgeB, pELen - 55.2, pELen - 52.0, 36.0, 39.2, 0.12, 0.26, PAL.nuhBlue, 'far');
    wallText(b, pEdgeA, pEdgeB, '3', {
      fromLeft: 53.0,
      y: 36.8,
      height: 1.8,
      out: 0.28,
      surface: PAL.signWhite,
      reach: 'mid',
    });
    wallText(b, pEdgeA, pEdgeB, 'MEDICAL CENTRE', {
      fromLeft: 56.0,
      y: 37.0,
      height: 1.15,
      out: 0.24,
      surface: PAL.nuhBlue,
      reach: 'far',
    });

    // --- 3-4 storey dark-blue glass podium wings with crisp 2-band white composite parapet (nuh-mc-03.jpg left)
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
      b.prism(offset(r, 0.25), topY - 1.5, topY + 1.2, CORE_WHITE, { top: PAL.roofDeck, reach: 'far' });
    }
  },
});
