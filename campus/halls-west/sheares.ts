import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  obb,
  surf,
  type Builder,
  type FacadeRecipe,
  type P2,
  type Site,
} from '../../bake/builder.ts';
import {
  PAL,
  flagpole,
  frameRect,
  groundRange,
  outwardEdge,
  pitchedRectRoof,
  polyTiledRoof,
  seatPlinth,
  slopedSlab,
  wallBox,
  wallText,
} from './kit.ts';

/**
 * Sheares Hall (20 Heng Mui Keng Terrace):
 * Rebuilt from 2023 KartaView & student reference photos (.audit/realism/refs/sheares-hall/01..11.jpg):
 * - Off-white smooth-rendered room faces (#E3DDD2) arranged in crisp 3.0 m window-box grids, each bay
 *   carrying a green-tinted casement window, a projecting brown timber-slat balcony box (1.2 x 0.9 x 0.45 m)
 *   and a brown timber slat awning hood above.
 * - Large dark grey-brown (taupe, #7C7172) end walls, stair slabs, links, entrance sign wall, and rooftop
 *   lift headhouse boxes contrasting sharply with the off-white room faces. No orange trim.
 * - Dark red-brown clay-tile low hipped roofs (#7C4A40) with wide dark eaves (#3A2E2C) on the tall towers
 *   (Blocks C & E, plus B & D); Block A reads flat-topped from Heng Mui Keng Terrace with an open 2.5 m
 *   corridor slot between its two road-facing wings.
 * - Block F (w627395974): tall blank off-white hall facing Heng Mui Keng Terrace with upper green-glazed
 *   openings and an open ground-level parking undercroft behind white piers; taupe entrance wall set back
 *   carrying pale-gold "SHEARES HALL" capitals at third-storey height, thin dark entrance canopy, red hall
 *   crest on the white end, red-brown block-paved forecourt, 4 flagpoles, drop-arm barriers, and a row of
 *   tall fan palms along the road.
 */

const SH = {
  wallWhite: surf('render', '#e3ddd2'),
  taupe: surf('render', '#938887'),
  taupeDark: surf('render', '#726767'),
  timber: surf('louvre', '#a9693f'),
  timberDark: surf('timber', '#6d4126'),
  roofTile: surf('rooftile', '#7c4a40'),
  eavesDark: surf('metal', '#3a2e2c'),
  greenGlass: surf('glass', '#3f7f74'),
  railDark: surf('metal', '#3f3a3c'),
  signGold: surf('sign', '#d9c09a'),
  hoodWhite: surf('concrete', '#ddd7cc'),
  walkwayRoof: surf('metal', '#8c9390'),
  paverRed: surf('paver', '#8b4d42'),
} as const;

const RES_BLOCKS: readonly { id: string; letter: string; floors: number; pitchedRoof: boolean; liftTurret: boolean }[] = [
  { id: 'w455250294', letter: 'A', floors: 6, pitchedRoof: false, liftTurret: false },
  { id: 'w627395979', letter: 'B', floors: 6, pitchedRoof: true, liftTurret: false },
  { id: 'w455250299', letter: 'C', floors: 8, pitchedRoof: true, liftTurret: true },
  { id: 'w455250300', letter: 'D', floors: 5, pitchedRoof: true, liftTurret: false },
  { id: 'w639080232', letter: 'E', floors: 8, pitchedRoof: true, liftTurret: true },
];

function buildBlockFAndEntrance(b: Builder, site: Site) {
  const def = site.def('w627395974');
  const ring = clean(def.poly);
  const g = groundRange(site, ring);

  // Block F drops ~6.3 m from Heng Mui Keng Terrace (north g ~ 21.3 m) to south courtyard (g ~ 15.0 m).
  const yLower = g.min + 0.15;
  const yEntry = 19.8;
  const floorH = 3.65;
  const upperFloors = 3;
  const yTop = yEntry + upperFloors * floorH;

  seatPlinth(b, ring, g.min - 2.0, yLower + 0.1, PAL.plinthConcrete);

  // Downhill lower-ground plinth storey
  b.storeys(
    ring,
    { y0: yLower, floors: 1, floorH: Math.max(1.2, yEntry - yLower), base: g.min - 2.0 },
    {
      wall: SH.taupeDark,
      glass: PAL.glassDark,
      kind: 'punched',
      bay: 4.5,
      open: 0.42,
      sill: 0.9,
      head: Math.max(1.5, yEntry - yLower - 0.6),
      reveal: 0.35,
    },
  );

  // Upper 3 storeys: tall blank off-white hall facing the road (photos 07, 08) with taupe recessed
  // entrance/admin return on the west side (photo 06) and sparse upper openings.
  const blankWhite: FacadeRecipe = {
    wall: SH.wallWhite,
    glass: SH.greenGlass,
    kind: 'blank',
    bay: 4.5,
    sill: 1.0,
    head: 2.2,
    reveal: 0.25,
  };
  const taupeWall: FacadeRecipe = {
    wall: SH.taupe,
    glass: SH.greenGlass,
    kind: 'punched',
    bay: 4.8,
    open: 0.28,
    sill: 1.0,
    head: 2.4,
    reveal: 0.3,
    mullion: { width: 0.06, depth: 0.05, surface: PAL.mullionWhite },
  };
  const courtSide: FacadeRecipe = {
    wall: SH.wallWhite,
    glass: SH.greenGlass,
    kind: 'punched',
    bay: 4.2,
    open: 0.46,
    sill: 1.1,
    head: 2.6,
    reveal: 0.35,
    mullion: { width: 0.06, depth: 0.06, surface: SH.railDark },
  };

  b.storeys(ring, { y0: yEntry, floors: upperFloors, floorH, parapet: 0.9 }, (a, c, len) => {
    const n = edgeNormal(a, c);
    const midX = (a[0] + c[0]) / 2;
    // Recessed west entrance section (x < -73) is taupe carrying SHEARES HALL sign (photo 06)
    if (midX < -73.0 && n[1] < -0.25) return taupeWall;
    // Main north/east road-facing hall volume is crisp blank white (photos 07, 08)
    if (n[1] < -0.2 || n[0] > 0.5) return blankWhite;
    if (len < 9.0) return taupeWall;
    return courtSide;
  });

  // Flat parapet roof on Block F (photo 07, 08)
  b.roof(ring, yTop, 0.9, PAL.flatDeck, SH.wallWhite);

  // Road-facing Block F details along north wall ([-73.3, 570.9] -> [-33.5, 574.8]):
  // upper wide green-glazed openings, open ground-level parking undercroft behind white piers, and red hall crest (photos 07, 08).
  const roadEdges: [P2, P2][] = [
    [
      [-73.3, 570.9],
      [-63.7, 572.4],
    ],
    [
      [-63.7, 572.4],
      [-52.2, 573.8],
    ],
    [
      [-52.2, 573.8],
      [-33.5, 574.8],
    ],
  ];
  for (const [p0, p1] of roadEdges) {
    const [eA, eB] = outwardEdge(p0, p1, 0.1, -0.99);
    const L = dist2(eA, eB);
    const count = Math.max(1, Math.floor((L - 1.4) / 4.2));
    const step = (L - 1.4) / count;
    for (let k = 0; k < count; k++) {
      const u0 = 0.7 + k * step + 0.5;
      const u1 = u0 + Math.min(2.8, step - 1.1);
      // Level 3 high hall opening with green glass transom
      wallBox(b, eA, eB, u0, u1, yEntry + 2 * floorH + 0.9, yEntry + 2 * floorH + 2.5, -0.04, 0.08, PAL.glassDark, 'mid', false);
      wallBox(b, eA, eB, u0, u1, yEntry + 2 * floorH + 2.5, yEntry + 2 * floorH + 3.05, -0.03, 0.09, SH.greenGlass, 'mid', false);
      // Level 2 darker recessed window
      wallBox(b, eA, eB, u0, u1, yEntry + floorH + 1.1, yEntry + floorH + 2.7, -0.04, 0.08, PAL.glassDark, 'mid', false);
      wallBox(b, eA, eB, u0, u1, yEntry + floorH + 2.7, yEntry + floorH + 3.1, -0.03, 0.09, SH.greenGlass, 'near', false);
      // Ground-level open parking undercroft recess between white piers (photos 07, 08)
      wallBox(b, eA, eB, u0 - 0.15, u1 + 0.15, yEntry + 0.05, yEntry + floorH - 0.45, -0.04, 0.07, PAL.glassDark, 'mid', false);
    }
  }

  // Small red-and-white hall crest on the west corner of Block F's white road wall (photo 07)
  const [crestA, crestB] = outwardEdge([-73.3, 570.9], [-63.7, 572.4], 0.15, -0.99);
  wallBox(b, crestA, crestB, 7.6, 8.6, yEntry + 2 * floorH + 0.4, yEntry + 2 * floorH + 1.6, 0.04, 0.14, PAL.fireRed, 'mid', false);
  wallBox(b, crestA, crestB, 7.8, 8.4, yEntry + 2 * floorH + 0.65, yEntry + 2 * floorH + 1.4, 0.09, 0.18, PAL.signWhite, 'near', false);

  // --- Taupe Entrance Wall with raised pale-gold "SHEARES HALL" letters & thin dark flat canopy (photos 05, 06, 07) ---
  const [signA, signB] = outwardEdge([-90.7, 572.6], [-76.4, 578.4], 0.38, -0.92);
  const signLen = dist2(signA, signB);
  const signN = edgeNormal(signA, signB);
  // Crisp taupe upper frieze band behind sign
  wallBox(b, signA, signB, 0.2, signLen - 0.2, yEntry + 1.4, yTop + 0.5, -0.04, 0.08, SH.taupe, 'far', false);
  // Pale-gold raised "SHEARES HALL" capitals at third-storey height (photo 06)
  wallText(b, signA, signB, 'SHEARES HALL', {
    fromLeft: 2.2,
    y: yEntry + 2 * floorH + 0.35,
    height: 0.68,
    out: 0.14,
    surface: SH.signGold,
    spacing: 1.04,
    reach: 'far',
  });

  // Thin dark flat entrance canopy projecting from the taupe entrance wall (clear of service drive w1214319735/6)
  const canT: P2 = [(signB[0] - signA[0]) / signLen, (signB[1] - signA[1]) / signLen];
  const canMid: P2 = [
    (signA[0] + signB[0]) / 2 + signN[0] * 2.1,
    (signA[1] + signB[1]) / 2 + signN[1] * 2.1,
  ];
  const yCanClear = yEntry + 3.55;
  b.prism(frameRect(canMid, canT, signN, -5.8, 5.8, -2.1, 2.1), yCanClear, yCanClear + 0.32, SH.eavesDark, {
    top: PAL.flatDeck,
    bottom: SH.taupeDark,
    collide: false,
    occlude: false,
    reach: 'far',
  });
  for (const su of [-4.8, 4.8]) {
    const cx = canMid[0] + canT[0] * su + signN[0] * 1.4;
    const cz = canMid[1] + canT[1] * su + signN[1] * 1.4;
    const cg = site.ground(cx, cz);
    if (yCanClear > cg + 0.5) {
      b.column(cx, cz, 0.14, cg - 0.3, yCanClear, SH.railDark, 'mid');
    }
  }

  // --- Red-brown block-paved entrance forecourt hugging sloped terrain, 4 flagpoles, drop-arm barriers & fire hydrant (photos 07, 10) ---
  const fcPts: [P2, P2, P2, P2] = [
    [-82.0, 557.5],
    [-64.5, 555.0],
    [-62.0, 569.5],
    [-80.0, 571.5],
  ];
  const fcYs: [number, number, number, number] = [
    site.ground(fcPts[0][0], fcPts[0][1]) + 0.06,
    site.ground(fcPts[1][0], fcPts[1][1]) + 0.06,
    site.ground(fcPts[2][0], fcPts[2][1]) + 0.06,
    site.ground(fcPts[3][0], fcPts[3][1]) + 0.06,
  ];
  slopedSlab(b, fcPts, fcYs, 0.35, SH.paverRed, PAL.plinthConcrete, SH.paverRed, 'mid');

  // 4 tall silver flagpoles beside the entrance driveway (shifted east so they don't obscure SHEARES HALL sign)
  const flags = [PAL.flagRed, PAL.nusOrange, PAL.nusBlue, PAL.flagWhite] as const;
  flags.forEach((fl, i) => {
    const fx = -77.5 - i * 1.4;
    const fz = 554.5 - i * 0.45;
    flagpole(b, fx, fz, site.ground(fx, fz), 9.2, fl, [0.95, 0.3]);
  });

  // Twin red-and-white drop-arm barrier housings along the forecourt mouth (photo 07)
  for (const [bx, bz] of [
    [-78.0, 558.5],
    [-68.5, 556.8],
  ] as const) {
    const bg = site.ground(bx, bz);
    b.box([bx, bg, bz], [0.34, 1.05, 0.34], PAL.barrierOrange, { reach: 'near' });
  }
  // Red fire hydrant on the verge beside Block F (photo 07)
  const hx = -58.5,
    hz = 562.5;
  const hg = site.ground(hx, hz);
  b.column(hx, hz, 0.14, hg, hg + 0.85, PAL.fireRed, 'near');
}

function buildResidentialBlock(
  b: Builder,
  site: Site,
  cfg: { id: string; letter: string; floors: number; pitchedRoof: boolean; liftTurret: boolean },
) {
  const def = site.def(cfg.id);
  const ring = clean(def.poly);
  const g = groundRange(site, ring);
  const floorH = 3.3;
  const y0 = g.min + 0.15;
  const top = y0 + cfg.floors * floorH;

  seatPlinth(b, ring, g.min - 2.2, y0 + 0.1, SH.taupeDark);

  // Off-white room faces with 3.6 m bay grid, green-tinted casements & brown timber awning ledges (photos 01, 04, 11)
  const roomRecipe: FacadeRecipe = {
    wall: SH.wallWhite,
    glass: SH.greenGlass,
    kind: 'ribbon',
    bay: 3.6,
    sill: 0.9,
    head: 2.75,
    reveal: 0.14,
    ledge: { depth: 0.5, thick: 0.14, at: 2.74, surface: SH.timberDark },
  };
  // Taupe end walls & stair bays (photos 01, 02, 11)
  const taupeEndRecipe: FacadeRecipe = {
    wall: SH.taupe,
    glass: SH.greenGlass,
    kind: 'blank',
    bay: 5.0,
    sill: 1.0,
    head: 2.2,
    reveal: 0.2,
  };

  b.storeys(ring, { y0, floors: cfg.floors, floorH, parapet: cfg.pitchedRoof ? 0 : 0.85, base: g.min - 2.2 }, (_a, _c, len) =>
    len < 13.5 ? taupeEndRecipe : roomRecipe,
  );

  // Dress each face:
  // - Long off-white faces: projecting brown timber-slat balcony boxes (1.2 x 0.9 x 0.45 m) + timber awnings (1.9 x 0.55 m)
  // - Short taupe end walls: single narrow opening column with white concrete slab hoods + block letter
  let labelled = false;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const c = ring[(i + 1) % ring.length];
    const L = dist2(a, c);
    if (L >= 13.5) {
      const pier = 0.4;
      const usable = L - 2 * pier;
      const nBays = Math.max(1, Math.round(usable / 3.6));
      const bw = usable / nBays;
      const isBlkARoad = cfg.id === 'w455250294' && edgeNormal(a, c)[1] < -0.5;
      const slotBay = isBlkARoad ? Math.floor(nBays * 0.45) : -1;

      for (let k = 0; k < nBays; k++) {
        const uMid = pier + (k + 0.5) * bw;
        if (k === slotBay) {
          // Open corridor slot (~2.5 m wide) splitting Block A's road face with dark steel rails (photo 04)
          wallBox(b, a, c, uMid - 1.15, uMid + 1.15, y0 + 0.2, top - 0.1, -0.05, 0.08, SH.taupeDark, 'mid', false);
          for (let f = 1; f < cfg.floors; f++) {
            const yf = y0 + f * floorH;
            wallBox(b, a, c, uMid - 1.2, uMid + 1.2, yf - 0.12, yf + 0.14, 0.0, 0.35, SH.hoodWhite, 'mid', false);
          }
          continue;
        }
        // Each bay stack gets projecting brown timber-slat balcony box (1.15 wide x 0.92 high x 0.46 proud, photos 01, 04)
        for (let f = 0; f < cfg.floors; f++) {
          const yf = y0 + f * floorH;
          if (yf + 0.8 < site.ground((a[0] + c[0]) / 2, (a[1] + c[1]) / 2) - 1.5) continue;
          wallBox(b, a, c, uMid - 0.1, uMid + 1.05, yf + 0.82, yf + 1.74, 0.0, 0.46, SH.timber, 'near', false);
        }
      }
    } else if (L >= 6.5) {
      // Taupe end wall: vertical stair/corridor window stack under crisp white concrete slab hoods (photo 01, 11)
      const uMid = L * 0.48;
      for (let f = 1; f < cfg.floors; f++) {
        const yf = y0 + f * floorH;
        wallBox(b, a, c, uMid - 0.72, uMid + 0.72, yf + 0.95, yf + 2.55, -0.03, 0.07, PAL.glassDark, 'mid', false);
        wallBox(b, a, c, uMid - 0.82, uMid + 0.82, yf + 2.55, yf + 2.72, 0.0, 0.55, SH.hoodWhite, 'mid', false);
      }
      if (!labelled) {
        labelled = true;
        wallText(b, a, c, cfg.letter, {
          fromLeft: L * 0.22,
          y: y0 + floorH * 1.4,
          height: 0.52,
          out: 0.08,
          surface: SH.wallWhite,
          reach: 'mid',
        });
      }
    }
  }

  if (!cfg.pitchedRoof) {
    // Block A reads flat-topped from Heng Mui Keng Terrace (photo 03, 04)
    b.roof(ring, top, 0.85, PAL.flatDeck, SH.wallWhite);
    return;
  }

  // Dark red-brown clay-tile low hipped roof with wide dark eaves (#3A2E2C, photo 01)
  polyTiledRoof(b, ring, top, {
    tile: SH.roofTile,
    fascia: SH.eavesDark,
    soffit: SH.eavesDark,
    overhang: 0.95,
    fasciaH: 0.26,
    pitch: 0.3,
    maxRise: 2.7,
  });

  // Taupe rooftop lift headhouse rising 1 storey above with its own small hipped roof (photo 01!)
  if (cfg.liftTurret) {
    const ob = obb(ring);
    const turW = Math.min(8.0, ob.hu * 0.55);
    const turD = Math.min(6.0, ob.hv * 0.65);
    const turRing = frameRect(ob.c, ob.u, [-ob.u[1], ob.u[0]], -turW / 2, turW / 2, -turD / 2, turD / 2);
    b.prism(turRing, top + 0.6, top + 3.8, SH.taupe, { reach: 'far', collide: false });
    pitchedRectRoof(b, ob.c, ob.u, turW / 2, turD / 2, top + 3.8, 1.4, {
      tile: SH.roofTile,
      fascia: SH.eavesDark,
      soffit: SH.eavesDark,
      hip: true,
      overhang: 0.85,
      fasciaH: 0.22,
    });
  }
}

export default defineBuilding({
  id: 'halls-west-sheares',
  replaces: ['w627395974', ...RES_BLOCKS.map((x) => x.id)],
  sources: [
    '.audit/realism/refs/sheares-hall/01..10.jpg (2023 KartaView): off-white 3.0 m room grids with brown timber-slat balcony boxes and timber awnings, taupe end walls/stair slabs/lift headhouses, dark red-brown low hipped roofs with wide dark eaves, Block F blank off-white road face with parking undercroft and pale-gold SHEARES HALL sign on taupe entrance wall, red-brown block forecourt, 4 flagpoles, fan palms',
    '.audit/realism/refs/sheares-hall/11.jpg (private working ref): Block D court face window boxes and taupe end wall with pale raised letter D',
    'OSM footprints & levels on w455250294 (A, 6), w627395979 (B, 6), w455250299 (C, 8), w455250300 (D, 5), w639080232 (E, 8), w627395974 (F, 3)',
  ],
  guesses: [
    'Full south faces of Blocks B, C, D and E (unphotographed) repeat the photographed off-white window-box grid and taupe end-wall vocabulary',
    'Tall tower photo 01.jpg inferred as Block E (repeated on twin 8-storey Block C with taupe rooftop lift headhouse)',
    'Dining hall interior inside Block F is a closed shell; south courtyard facade repeats upper punched openings',
  ],
  clearTrees: [
    // Keep Heng Mui Keng Terrace entrance forecourt and Block F fan-palm verge clear of random world trees
    [
      [-92, 550],
      [-32, 560],
      [-34, 578],
      [-94, 568],
    ],
  ],
  build(b, site) {
    buildBlockFAndEntrance(b, site);
    for (const cfg of RES_BLOCKS) buildResidentialBlock(b, site, cfg);

    // Row of tall fan palms (Livistona, 9-11 m) lining Heng Mui Keng Terrace in front of Block F (photo 07)
    for (const [px, pz, r] of [
      [-65.5, 566.5, 2.3],
      [-58.0, 568.0, 2.4],
      [-50.5, 569.2, 2.5],
      [-43.0, 570.0, 2.4],
      [-36.0, 570.6, 2.3],
    ] as const) {
      b.tree({ x: px, z: pz, radius: r, species: 'royalpalm', y: site.ground(px, pz) });
    }
    // Heliconia / red cordyline roadside planting strip outside Block A (photos 03, 04)
    b.planting(
      clean([
        [-132, 540],
        [-100, 552],
        [-102, 556],
        [-134, 544],
      ]),
      { size: 1.1, density: 1.5 },
    );
  },
});
