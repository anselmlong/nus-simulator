import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  surf,
  type FacadeRecipe,
  type P2,
} from '../../bake/builder.ts';
import { groundRange, outwardEdge, PAL, strut, wallBox } from './kit.ts';

/**
 * NUHS Tower Block (National University Health System, opened Oct 2010).
 *
 * Per nuhs-tower-01.jpg:
 * - Broad chamfered-corner 12-storey slab sitting on a 3-storey pale-grey stone/panel podium
 *   over a landscaped embankment
 * - 9 uniform upper storeys of blue-grey reflective curtain-wall glass banded by narrow silver
 *   horizontal aluminium spandrel ledges and slender vertical mullions
 * - Cantilevered 4-storey darker-blue glass sky-box projecting ~3.2 m out from the upper-east flank
 *   (Floors 6-9) with a crisp dark soffit underside
 * - Distinctive row of 8 L-shaped silver-grey steel roof pergola ribs framing a horizontal louvre
 *   canopy along the south parapet, plus rooftop trees on the NE corner terrace
 * - Giant freestanding metallic-grey 3D embankment lettering: "National University Health System".
 */
const POD_STONE = surf('concrete', '#d2d4d6');
const TOWER_GLASS = surf('glass', '#455d77');
const BOX_GLASS = surf('glass', '#3b5778');
const SPANDREL_SILVER = surf('metal', '#b9c2cc');
const RIB_STEEL = surf('metal', '#cdd5e0');

const NUHS_CURTAIN: FacadeRecipe = {
  kind: 'curtain',
  wall: POD_STONE,
  glass: TOWER_GLASS,
  spandrel: surf('glass', '#2d4054'),
  bay: 1.9,
  sill: 0.45,
  head: 3.45,
  reveal: 0.08,
  mullion: { width: 0.07, depth: 0.1, surface: SPANDREL_SILVER },
  ledge: { depth: 0.24, thick: 0.14, at: 3.5, surface: SPANDREL_SILVER },
  endPier: 0.45,
};

export default defineBuilding({
  id: 'medicine-nuhs-tower',
  replaces: ['w546374638', 'w1560211601', 'w1560211602', 'w1560211600'],
  sources: [
    'dossiers/medicine/nuhs-tower-01.jpg: SE/E elevation — 3-storey pale-grey stone podium, 9 uniform blue-grey curtain-wall storeys with silver spandrel bands, cantilevered 4-storey darker-blue glass sky-box on upper-east flank, 8 L-shaped silver steel roof pergola ribs, rooftop trees on NE terrace, freestanding embankment lettering "National University Health System"',
    'OSM w546374638 / w1560211601 / w1560211602 / w1560211600 footprints (12 levels / 48 m)',
  ],
  guesses: [
    'north elevation facing Kent Ridge Wing repeats the blue-grey curtain wall',
    'exact recessed depth of the podium drop-off porch under w1560211600',
  ],
  clearTrees: [
    // Keep the South Buona Vista Rd embankment lettering "National University Health System" visible (nuhs-tower-01.jpg)
    [
      [764, 505],
      [822, 505],
      [822, 520],
      [764, 520],
    ],
  ],
  build(b, site) {
    const slab = clean(site.def('w1560211601').poly);
    const porch = clean(site.def('w1560211600').poly);
    const g = groundRange(site, slab);
    const y0 = 39.5;
    const low = g.min - 2.0;

    // --- 3-storey pale-grey stone/panel podium with recessed vertical slits
    const podFloors = 3;
    const podFH = 4.0;
    const podTop = y0 + podFloors * podFH; // 51.5 m
    b.storeys(
      slab,
      { y0, floors: podFloors, floorH: podFH, base: low },
      {
        kind: 'punched',
        wall: POD_STONE,
        glass: PAL.glassDark,
        spandrel: POD_STONE,
        bay: 3.4,
        open: 0.26,
        sill: 0.4,
        head: 3.5,
        reveal: 0.35,
        endPier: 1.5,
      },
    );
    // Drop-off porch canopy on the south face (w1560211600)
    b.prism(porch, y0 + 4.0, y0 + 5.1, POD_STONE, {
      bottom: PAL.soffitDark,
      top: PAL.roofDeck,
      reach: 'far',
      collide: false,
    });
    for (const p of [
      [790.5, 503.5],
      [810.5, 503.5],
    ]) {
      b.column(p[0], p[1], 0.45, site.ground(p[0], p[1]) - 0.5, y0 + 4.1, POD_STONE, 'mid');
    }

    // --- 9 uniform upper storeys of blue-grey reflective curtain-wall glass
    const upperFloors = 9;
    const upperFH = 3.85;
    const top = podTop + upperFloors * upperFH; // ~86.15 m (~46.6 m above podium base)
    b.storeys(slab, { y0: podTop, floors: upperFloors, floorH: upperFH, parapet: 0.9 }, NUHS_CURTAIN);
    b.roof(slab, top, 0.9, PAL.roofDeck, SPANDREL_SILVER);
    b.roofPlant(slab, top, PAL.louvreGrey);

    // --- Cantilevered 4-storey darker-blue glass sky-box on the upper-east flank (Floors 6-9, nuhs-tower-01.jpg right)
    // Projects ~3.6 m outward from the SE chamfered edge [832.0, 478.6] -> [812.6, 495.0] (outward normal = SE)
    const [cA, cB] = outwardEdge([812.6, 495.0], [832.0, 478.6], 0.7, 0.7);
    const cN = edgeNormal(cA, cB);
    const boxY0 = podTop + 4 * upperFH; // Level 7 base
    const boxY1 = podTop + 8 * upperFH; // Level 11 top
    const boxPoly = clean([
      [lerp(cA[0], cB[0], 0.25), lerp(cA[1], cB[1], 0.25)],
      [lerp(cA[0], cB[0], 0.78), lerp(cA[1], cB[1], 0.78)],
      [lerp(cA[0], cB[0], 0.78) + cN[0] * 3.8, lerp(cA[1], cB[1], 0.78) + cN[1] * 3.8],
      [lerp(cA[0], cB[0], 0.25) + cN[0] * 3.8, lerp(cA[1], cB[1], 0.25) + cN[1] * 3.8],
    ]);
    b.storeys(
      boxPoly,
      { y0: boxY0, floors: 4, floorH: upperFH, parapet: 0.5 },
      { ...NUHS_CURTAIN, glass: BOX_GLASS, spandrel: PAL.glassDeep, ledge: undefined },
    );
    b.prism(boxPoly, boxY0 - 0.35, boxY0, PAL.soffitDark, { bottom: PAL.soffitDark, reach: 'always', collide: false });
    b.roof(boxPoly, boxY1, 0.5, PAL.roofDeck, SPANDREL_SILVER);

    // --- 8 L-shaped silver-grey steel roof pergola ribs framing a horizontal louvre canopy along the south parapet (nuhs-tower-01.jpg)
    const [sA, sB] = outwardEdge([760.3, 494.7], [812.6, 495.0], 0, 1);
    const sLen = dist2(sA, sB);
    const sT: P2 = [(sB[0] - sA[0]) / sLen, (sB[1] - sA[1]) / sLen];
    const sN = edgeNormal(sA, sB); // points SOUTH (+z, outward!)
    const ribY0 = top + 0.85;
    const ribY1 = top + 4.6;
    const ribCount = 8;
    for (let i = 0; i < ribCount; i++) {
      const u = lerp(2.0, sLen - 2.0, i / (ribCount - 1));
      const bx = sA[0] + sT[0] * u;
      const bz = sA[1] + sT[1] * u;
      // Vertical steel leg on south parapet + horizontal roof arm extending INWARD (-sN, north over roof!)
      strut(b, [bx, ribY0, bz], [bx, ribY1, bz], 0.34, 0.42, RIB_STEEL, 'always');
      strut(b, [bx, ribY1, bz], [bx - sN[0] * 5.2, ribY1, bz - sN[1] * 5.2], 0.32, 0.36, RIB_STEEL, 'always');
      strut(b, [bx - sN[0] * 3.2, ribY0, bz - sN[1] * 3.2], [bx, ribY1 - 0.2, bz], 0.22, 0.22, RIB_STEEL, 'far');
    }
    // Longitudinal silver steel purlins & louvre fascia linking all 8 ribs (over the roof, -sN side)
    wallBox(b, sA, sB, 1.5, sLen - 1.5, ribY1 - 0.4, ribY1 + 0.1, -0.35, 0.25, RIB_STEEL, 'always');
    wallBox(b, sA, sB, 1.5, sLen - 1.5, ribY1 - 0.25, ribY1, -4.8, -0.3, PAL.louvreGrey, 'far');
    // Rooftop ornamental trees visible on the NE corner terrace (nuhs-tower-01.jpg top right)
    b.tree({ x: 823, z: 460, y: top + 0.2, radius: 3.5, species: 'ornamental' });
    b.tree({ x: 817, z: 454, y: top + 0.2, radius: 3.2, species: 'ornamental' });

    // --- Giant freestanding metallic-grey 3D embankment lettering along South Buona Vista Rd (nuhs-tower-01.jpg)
    const signX = 768.0;
    const signZ = 511.5;
    const signG = site.ground(signX, signZ);
    // Low retaining wall plinth on the embankment behind the letters
    b.prism(
      [
        [766.0, 509.5],
        [818.0, 509.5],
        [818.0, 512.2],
        [766.0, 512.2],
      ],
      signG - 2.0,
      signG + 1.25,
      PAL.granite,
      { reach: 'mid', occlude: false },
    );
    b.text('National University Health System', {
      at: [768.5, signG + 1.3, 511.8],
      along: [1, 0],
      height: 1.25,
      spacing: 1.04,
      surface: PAL.signSilver,
      font: 'helvetiker_bold',
      reach: 'far',
      depth: 0.22,
    });
  },
});
