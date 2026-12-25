import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  type Builder,
  type FacadeRecipe,
  type P2,
  type Site,
} from '../../bake/builder.ts';
import {
  PAL,
  floorBands,
  frameRect,
  groundRange,
  outwardEdge,
  polyTiledRoof,
  seatPlinth,
  wallText,
} from './kit.ts';

/**
 * Sheares Hall (20 Heng Mui Keng Terrace):
 * - Blocks A (lv 6), B (lv 6), C (lv 8), D (lv 5), E (lv 8): stepped hillside residential blocks
 *   with warm neutral cream/beige institutional concrete facades, open-air horizontal corridor slabs,
 *   warm terracotta-orange accents, and terracotta orange-red clay-tile roofs (OSM roof:colour=#db714b).
 * - Block F (w627395974, lv 3): central dining/communal & admin block along Heng Mui Keng Terrace with
 *   grounded hillside lower level, covered drop-off porch facing the driveway, and hipped tiled roof.
 *
 * Note: No open-licensed photo was available in the dossier; massing, storey counts, roof colour and
 * footprint seating come from OSM and NUS/student descriptions, with facade bay rhythm documented in guesses.
 */

const RES_BLOCKS: readonly { id: string; floors: number }[] = [
  { id: 'w455250294', floors: 6 },
  { id: 'w627395979', floors: 6 },
  { id: 'w455250299', floors: 8 },
  { id: 'w455250300', floors: 5 },
  { id: 'w639080232', floors: 8 },
];

function buildBlockF(b: Builder, site: Site) {
  const def = site.def('w627395974');
  const ring = clean(def.poly);
  const g = groundRange(site, ring);

  // Block F drops 6.3 m from Heng Mui Keng Terrace (g ~ 21.3 m on north) to south courtyard (g ~ 15.0 m).
  // Seat a full hillside lower floor down to g.min and rise 3 storeys above the driveway datum (~19.5 m)
  // so it reads as a 3-storey communal/dining & admin block from the road without floating downhill.
  const yLower = g.min + 0.15;
  const yEntry = 19.6;
  const floorH = 3.55;
  const upperFloors = 3;
  const yTop = yEntry + upperFloors * floorH;

  seatPlinth(b, ring, g.min - 2.0, yLower + 0.1, PAL.plinthConcrete);
  // Downhill lower-ground level
  b.storeys(
    ring,
    { y0: yLower, floors: 1, floorH: yEntry - yLower, base: g.min - 2.0 },
    {
      wall: PAL.plinthConcrete,
      glass: PAL.glassDark,
      kind: 'punched',
      bay: 4.0,
      open: 0.46,
      sill: 1.0,
      head: Math.max(1.8, yEntry - yLower - 0.7),
      reveal: 0.3,
    },
  );
  // Upper 3 storeys: glazed communal/dining hall bays & cream institutional render with warm orange accent spandrels
  b.storeys(
    ring,
    { y0: yEntry, floors: upperFloors, floorH },
    {
      wall: PAL.shearesWall,
      glass: PAL.glassDark,
      kind: 'ribbon',
      bay: 2.6,
      sill: 0.9,
      head: 2.65,
      reveal: 0.35,
      spandrel: PAL.shearesWall,
      ledge: { depth: 0.5, thick: 0.22, at: 0, surface: PAL.creamBright },
      mullion: { width: 0.07, depth: 0.08, surface: PAL.mullionDark },
    },
  );
  // Subtle warm terracotta-orange accent trim band at top floor
  floorBands(b, ring, yEntry, 1, upperFloors * floorH, {
    depth: 0.22,
    thick: 0.32,
    offsetY: -0.1,
    surface: PAL.shearesAccent,
    reach: 'far',
  });
  polyTiledRoof(b, ring, yTop, {
    tile: PAL.terracottaBright,
    fascia: PAL.creamBright,
    soffit: PAL.soffitLight,
    overhang: 0.75,
    maxRise: 3.6,
  });

  // Sheltered entrance porte-cochère facing Heng Mui Keng Terrace driveway (w1214319735/w1214319736 at [-70, 562])
  const pA: P2 = [-73.3, 570.9];
  const pB: P2 = [-52.2, 573.8];
  const [eA, eB] = outwardEdge(pA, pB, 0.14, -0.99); // faces north toward Heng Mui Keng Terrace
  const len = dist2(eA, eB);
  const t: P2 = [(eB[0] - eA[0]) / len, (eB[1] - eA[1]) / len];
  const n = edgeNormal(eA, eB);
  const canC: P2 = [
    (eA[0] + eB[0]) / 2 + n[0] * 3.4,
    (eA[1] + eB[1]) / 2 + n[1] * 3.4,
  ];
  const canG = site.ground(canC[0], canC[1]);
  const canRing = frameRect(canC, t, n, -6.2, 6.2, -3.5, 3.2);
  const yCanClear = Math.max(canG + 3.6, yEntry + 3.4);
  b.prism(canRing, yCanClear, yCanClear + 0.95, PAL.creamBright, {
    top: PAL.flatDeck,
    bottom: PAL.soffitLight,
    reach: 'always',
  });
  // Orange accent stripe along canopy top edge
  b.prism(frameRect(canC, t, n, -6.25, 6.25, -3.55, 3.25), yCanClear + 0.82, yCanClear + 0.98, PAL.shearesAccent, {
    collide: false,
    occlude: false,
    reach: 'mid',
  });
  // 4 round concrete columns supporting drop-off canopy
  for (const su of [-5.2, 5.2]) {
    for (const sv of [2.4, -2.4]) {
      const cx = canC[0] + t[0] * su + n[0] * sv;
      const cz = canC[1] + t[1] * su + n[1] * sv;
      b.column(cx, cz, 0.24, site.ground(cx, cz) - 0.4, yCanClear, PAL.creamBright, 'mid');
    }
  }
  // Entrance canopy sign "SHEARES HALL" facing Heng Mui Keng Terrace
  const fEdgeA: P2 = [canC[0] - t[0] * 6.2 + n[0] * 3.2, canC[1] - t[1] * 6.2 + n[1] * 3.2];
  const fEdgeB: P2 = [canC[0] + t[0] * 6.2 + n[0] * 3.2, canC[1] + t[1] * 6.2 + n[1] * 3.2];
  const [sA, sB] = outwardEdge(fEdgeA, fEdgeB, n[0], n[1]);
  wallText(b, sA, sB, 'SHEARES HALL', {
    fromLeft: 2.3,
    y: yCanClear + 0.22,
    height: 0.48,
    out: 0.08,
    surface: PAL.signCharcoal,
    spacing: 1.05,
    reach: 'far',
  });
}

function buildResidentialBlock(b: Builder, site: Site, cfg: { id: string; floors: number }) {
  const def = site.def(cfg.id);
  const ring = clean(def.poly);
  const g = groundRange(site, ring);
  const floorH = 3.45;
  // Steep hillside blocks (up to 7.3 m drop across a single block): seat from lowest ground
  // with full hillside plinth so every side meets terrain cleanly.
  const y0 = g.min + 0.15;
  const top = y0 + cfg.floors * floorH;

  seatPlinth(b, ring, g.min - 2.2, y0 + 0.1, PAL.plinthConcrete);

  const corridorRecipe: FacadeRecipe = {
    wall: PAL.shearesWall,
    glass: PAL.glassDark,
    kind: 'punched',
    bay: 3.4,
    open: 0.56,
    sill: 0.95,
    head: 2.45,
    reveal: 0.48,
    // Open-air corridor slabs & horizontal sunshade bands
    ledge: { depth: 0.72, thick: 0.28, at: 0, surface: PAL.creamBright },
    mullion: { width: 0.06, depth: 0.05, surface: PAL.mullionDark },
  };
  const endRecipe: FacadeRecipe = {
    wall: PAL.shearesWall,
    glass: PAL.glassDark,
    kind: 'punched',
    bay: 5.5,
    open: 0.22,
    sill: 1.05,
    head: 2.35,
    reveal: 0.25,
    spandrel: PAL.shearesAccent,
  };

  b.storeys(ring, { y0, floors: cfg.floors, floorH, base: g.min - 2.2 }, (_a, _c, len) =>
    len < 13 ? endRecipe : corridorRecipe,
  );

  // Terracotta orange-red clay-tile pitched/hipped roofs (OSM roof:colour=#db714b)
  polyTiledRoof(b, ring, top, {
    tile: PAL.terracottaBright,
    fascia: PAL.creamBright,
    soffit: PAL.soffitLight,
    overhang: 0.65,
    maxRise: 3.6,
  });
}

export default defineBuilding({
  id: 'halls-west-sheares',
  replaces: ['w627395974', ...RES_BLOCKS.map((x) => x.id)],
  sources: [
    'OSM footprints, building:levels (A=6, B=6, C=8, D=5, E=8, F=3), roof:colour=#db714b and hipped roof tags on w455250294, w627395979, w455250299, w455250300, w639080232, w627395974',
    'NUS Sheares Hall & NUSSU descriptions (20 Heng Mui Keng Terrace): open-air corridors, neutral cream/beige institutional concrete facades, warm orange accents, central Block F dining & communal hall',
  ],
  guesses: [
    'No open-licensed photo available: window bay rhythm (3.4 m), corridor slab depth (0.72 m), and warm terracotta-orange accent trim are inferred from late-1980s NUS hall typology',
    'Block F north porte-cochère canopy and SHEARES HALL fascia sign along Heng Mui Keng Terrace driveway are inferred from site access geometry (w1214319735/w1214319736)',
    'All residential blocks A-E given terracotta pitched/hipped roofs matching OSM #db714b roof colour',
  ],
  clearTrees: [
    // Keep Heng Mui Keng Terrace entrance drop-off bay of Block F clear
    [
      [-86, 554],
      [-50, 560],
      [-52, 576],
      [-88, 570],
    ],
  ],
  build(b, site) {
    buildBlockF(b, site);
    for (const cfg of RES_BLOCKS) buildResidentialBlock(b, site, cfg);
  },
});
