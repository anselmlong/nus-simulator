import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  offset,
  surf,
  type FacadeRecipe,
  type P2,
} from '../../bake/builder.ts';
import { groundRange, localRect, nuhCross, outwardEdge, PAL, wallBox, wallText } from './kit.ts';

/**
 * NUH Kent Ridge Wing (7 storeys).
 *
 * Per nuh-krw-01.jpg:
 * - Long 7-storey bent/stepped slab (~125 m long) hinged at a solid white-panelled central core
 *   striped with narrow grey horizontal grooves
 * - 6 storeys of sleek reflective sky-blue curtain glass with dark horizontal spandrels,
 *   interrupted in the left-centre wing by three alternating white horizontal spandrel bands
 * - Deep (~3.4 m) 2-row white square-panelled roof parapet with flush recessed beige mechanical
 *   louvre bays at the top ends and blue NUH cross + "National University Hospital" centred on top
 * - Open white Warren-truss porte-cochère drop-off canopy on slender round columns, dark CARPARK
 *   ENTRANCE fascia, and curved polycarbonate-roofed covered pedestrian ramp on the left grass bank.
 */
const KRW_WHITE = surf('render', '#e2e9ec');
const KRW_GLASS = surf('glass', '#638db7');
const KRW_SPANDREL = surf('glass', '#2f4b68');

const KRW_CURTAIN: FacadeRecipe = {
  kind: 'curtain',
  wall: KRW_WHITE,
  glass: KRW_GLASS,
  spandrel: KRW_SPANDREL,
  bay: 2.2,
  sill: 0.45,
  head: 3.45,
  reveal: 0.06,
  mullion: { width: 0.06, depth: 0.08, surface: PAL.midGrey },
  endPier: 0.4,
};

const LOWER_PARTS = [
  'w1561302531',
  'w1561302532',
  'w1561302533',
  'w1561302535',
  'w1561302536',
  'w1561302537',
  'w1561302538',
  'w1561302539',
  'w1561302540',
] as const;

export default defineBuilding({
  id: 'medicine-nuh-krw',
  replaces: ['r21426201_0', 'w1561302543', 'w1561302542', ...LOWER_PARTS],
  sources: [
    'dossiers/medicine/nuh-krw-01.jpg: S/SW elevation — 6 reflective sky-blue glass storeys, 3 alternating white spandrel bands in left-centre wing, central white horizontally-grooved hinge core, deep 2-row white parapet with beige end louvres & NUH cross + National University Hospital sign, open white steel-truss porte-cochère canopy, CARPARK ENTRANCE, curved left pedestrian ramp',
    'OSM r21426201_0 & parts w1561302531..543 footprints (7 levels / 28 m)',
  ],
  guesses: [
    'north elevation linking toward Main Building repeats the blue-glass curtain wall',
    'whether facade signage or cladding changed after the 2010 photograph',
  ],
  build(b, site) {
    // --- Lower 1-3 storey podium & connecting blocks behind/beneath the main wing
    // Note: w1561302535 sits on the south driveway slope as the basement carpark apron (not a 2-storey wall blocking the drop-off)
    for (const id of LOWER_PARTS) {
      if (id === 'w1561302535') continue;
      const d = site.def(id);
      const r = clean(d.poly);
      const g = groundRange(site, r);
      const lv = Math.max(1, d.levels);
      const fh = Math.max(3.6, d.height / lv);
      const yB = g.min + 0.15;
      b.storeys(
        r,
        { y0: yB, floors: lv, floorH: fh, parapet: 0.7, base: g.min - 1.5 },
        { ...KRW_CURTAIN, kind: 'ribbon', wall: KRW_WHITE, spandrel: KRW_WHITE, sill: 1.2, head: fh - 0.8 },
      );
      b.roof(r, yB + lv * fh, 0.7, PAL.roofDeck, KRW_WHITE);
    }

    // --- Main 7-storey bent/stepped glazed slab (w1561302543)
    const main = clean(site.def('w1561302543').poly);
    const gM = groundRange(site, main);
    const y0 = 25.0; // drop-off & carpark datum
    const low = gM.min - 1.8;
    const floorH = 3.85;
    const glassFloors = 6;
    const glassTop = y0 + glassFloors * floorH; // ~48.1 m
    const parapetH = 3.5;
    const roofTop = glassTop + parapetH; // ~51.6 m (+26.6 m above drop-off)

    b.storeys(main, { y0, floors: glassFloors, floorH, parapet: 0.3, base: low }, KRW_CURTAIN);
    // Deep 2-row white square-panelled roof parapet wrapping the entire 7-storey slab (nuh-krw-01.jpg)
    b.prism(offset(main, 0.16), glassTop, roofTop, KRW_WHITE, {
      top: PAL.roofDeck,
      bottom: KRW_WHITE,
      reach: 'always',
    });
    b.roof(main, roofTop, 0.4, PAL.roofDeck, KRW_WHITE);

    // --- South-facing signature details along the two stepped wings of w1561302543
    // Order edges so edgeNormal points SOUTH (+z); standing south looking north, wB (west) is LEFT, wA (east) is RIGHT
    const [wA, wB] = outwardEdge([753.2, 392.0], [795.8, 391.8], 0, 1);
    const wLen = dist2(wA, wB);
    const wAlong: P2 = [(wA[0] - wB[0]) / wLen, (wA[1] - wB[1]) / wLen];
    const wN = edgeNormal(wA, wB);

    // 1. Alternating white horizontal spandrel accent bands across 3 bays on Floors 2, 3, 4 (nuh-krw-01.jpg)
    for (const fl of [1, 2, 3]) {
      const fy = y0 + fl * floorH;
      wallBox(b, wA, wB, wLen - 35.5, wLen - 21.0, fy + 0.1, fy + 1.55, 0.04, 0.18, KRW_WHITE, 'far');
    }
    // 2. Flush recessed beige mechanical louvre bays in the white parapet at west and east ends
    wallBox(b, wA, wB, wLen - 12.5, wLen - 1.8, glassTop + 0.45, roofTop - 0.55, 0.12, 0.24, PAL.louvreBeige, 'far');
    const [eA, eB] = outwardEdge([803.0, 399.0], [845.8, 398.7], 0, 1);
    wallBox(b, eA, eB, 2.0, 14.0, glassTop + 0.45, roofTop - 0.55, 0.12, 0.24, PAL.louvreBeige, 'far');

    // 3. Centred NUH cross + National University Hospital sign on the white parapet (nuh-krw-01.jpg)
    nuhCross(
      b,
      [wB[0] + wAlong[0] * 14.5 + wN[0] * 0.24, glassTop + 1.75, wB[1] + wAlong[1] * 14.5 + wN[1] * 0.24],
      wAlong,
      1.65,
      'far',
    );
    wallText(b, wA, wB, 'National University Hospital', {
      fromLeft: 16.4,
      y: glassTop + 1.38,
      height: 0.78,
      out: 0.24,
      surface: PAL.nuhBlue,
      reach: 'far',
    });

    // 4. Solid white-panelled central hinge core (w1561302542 + transition at x = 795..805) with horizontal grey grooves
    const core = clean([
      [794.5, 389.0],
      [805.2, 389.0],
      [805.2, 399.5],
      [794.5, 399.5],
    ]);
    b.prism(core, low, roofTop + 0.3, KRW_WHITE, { top: PAL.roofDeck, reach: 'always' });
    const [coreA, coreB] = outwardEdge([794.5, 399.5], [805.2, 399.5], 0, 1);
    for (let fl = 1; fl <= 6; fl++) {
      const gy = y0 + fl * floorH;
      wallBox(b, coreA, coreB, 0.2, 10.5, gy, gy + 0.35, 0.02, 0.14, PAL.midGrey, 'mid');
    }

    // 5. Open white steel-truss porte-cochère drop-off canopy on slender round columns (nuh-krw-01.jpg foreground)
    const canY = y0 + 4.3;
    const canPoly = clean([
      [776.0, 391.8],
      [826.0, 398.8],
      [826.0, 408.2],
      [776.0, 404.0],
    ]);
    b.prism(canPoly, canY, canY + 0.35, PAL.glassClear, {
      top: PAL.glassClear,
      bottom: PAL.soffitLight,
      reach: 'mid',
      collide: false,
    });
    // Exposed 1.0 m deep white steel fascia truss around the canopy rim
    b.sweep(
      canPoly,
      [
        [0, canY - 0.8],
        [0.25, canY - 0.8],
        [0.25, canY + 0.35],
        [0, canY + 0.35],
      ],
      KRW_WHITE,
      'far',
    );
    // Slender round white columns supporting the canopy
    for (const [cx, cz] of [
      [779, 402.8],
      [792, 403.8],
      [806, 405.5],
      [821, 407.0],
    ]) {
      b.column(cx, cz, 0.24, site.ground(cx, cz) - 0.5, canY - 0.75, KRW_WHITE, 'mid');
    }
    // Dark CARPARK ENTRANCE fascia under the left end of the canopy
    wallBox(b, wA, wB, wLen - 31.0, wLen - 22.0, y0 + 2.8, y0 + 4.0, 0.1, 0.45, PAL.glassDark, 'mid');

    // 6. Curved grey polycarbonate-roofed enclosed pedestrian ramp on the far-left grass bank (nuh-krw-01.jpg left)
    const rampA: P2 = [734.0, 396.0];
    const rampB: P2 = [748.5, 390.5];
    const rLen = dist2(rampA, rampB);
    const rU: P2 = [(rampB[0] - rampA[0]) / rLen, (rampB[1] - rampA[1]) / rLen];
    const rMid: P2 = [lerp(rampA[0], rampB[0], 0.5), lerp(rampA[1], rampB[1], 0.5)];
    const rG = site.ground(rMid[0], rMid[1]);
    const rampPoly = localRect(rMid, rU, -rLen / 2, rLen / 2, -1.6, 1.6);
    b.prism(rampPoly, rG + 2.5, rG + 3.1, PAL.midGrey, {
      bottom: PAL.soffitDark,
      reach: 'mid',
      collide: false,
    });
    for (const t of [0.1, 0.5, 0.9]) {
      const px = lerp(rampA[0], rampB[0], t);
      const pz = lerp(rampA[1], rampB[1], t);
      b.column(px, pz, 0.1, site.ground(px, pz) - 0.4, rG + 2.55, PAL.midGrey, 'near');
    }
    // Royal palms along the Kent Ridge Wing drop-off driveway (nuh-krw-01.jpg right)
    for (const [px, pz] of [
      [828, 412],
      [836, 413],
      [843, 411],
    ]) {
      b.tree({ x: px, z: pz, radius: 3.4, species: 'palm' });
    }
  },
});
