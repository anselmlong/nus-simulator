import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  hash,
  inside,
  offset,
  type Builder,
  type FacadeRecipe,
  type P2,
} from '../../bake/builder.ts';
import { ceiling } from '../rooms/kit.ts';
import { TO_TERRACE } from './com2-hall.ts';
import { circleRing, clipHalfPlane, groundRange, PAL, slopedRailing, wallBox, wallText } from './kit.ts';

/**
 * COM3 — Sea Building (r15780831_0, 11 Research Link) + WALK-IN THE TERRACE CANTEEN
 * + Elevated Enclosed Link Bridge (w1167145239) to COM4.
 *
 * Synthesizes:
 * - com3-01.jpg, com3-02.jpg, com4-01.jpg (March 2023): LAUD Architects sweeping curved 6-storey
 *   "bridge building" spanning the green bioswale valley between COM2 and Research Link:
 *   (1) smooth mid-grey precast ground podium wall with crisp drip ledge & curved loading canopy;
 *   (2) continuous dark charcoal L2 planter trough overflowing with cascading green ivy & slim
 *       silver-grey vertical picket railings;
 *   (3) mid-level curved vertically ribbed silver-grey aluminium cladding bands;
 *   (4) upper blue-tinted ribbon curtain glazing sandwiched between bold dark-charcoal cantilevered
 *       slab/roof eaves lined underneath with warm wood/bronze soffits;
 *   (5) upper NE roof fascia signage `sea Building`;
 *   (6) elevated enclosed dark-charcoal & blue-glass pedestrian link bridge across Research Link to COM4;
 *   (7) low curved charcoal bioswale retaining wall draped in green groundcover.
 * - old-src/src/landmarks/canteens.ts & NUS News Aug 2022: walk-in The Terrace canteen carved into
 *   COM3's south wing (z > 246), with open entrances from COM2 & Research Link, circular light/air-well
 *   ceiling coffers, 8 colourful hawker stalls + tray return, dining tables & amber-yellow stools.
 */

const ID = 'r15780831_0';
const BRIDGE_ID = 'w1167145239';

const TERRACE_Z = 247.0;

export default defineBuilding({
  id: 'soc-com3-terrace',
  replaces: [ID],
  replacesRoads: [BRIDGE_ID],
  sources: [
    'dossiers/soc/com3-01.jpg: 2023 curved mid-grey precast podium, cascading green ivy terrace, silver picket railings, corrugated silver-grey metal cladding, curved bioswale wall',
    'dossiers/soc/com3-02.jpg: 2023 curved SW loading bay canopy on cylindrical column & tall charcoal retaining wall',
    'dossiers/soc/com4-01.jpg: 2023 COM3 sweeping east facade, dark charcoal deep overhanging eaves with warm bronze/wood soffits, blue ribbon glass, `sea Building` sign, enclosed link bridge to COM4',
    'old-src/src/landmarks/canteens.ts & NUS News Aug 2022: The Terrace walk-in canteen inside COM3 south wing (z > 245, 8 stalls, amber stools, circular air wells)',
    'OSM r15780831_0 footprint (6 storeys / 24.0 m) & w1167145239 link bridge',
  ],
  guesses: [
    'west facade of COM3 facing COM1/COM2 repeats the stratified curved dark-fascia, wood-soffit & ribbon-glass bands',
    'interior layout of The Terrace (north stall row along z=248, two circular ceiling light wells, dining tables) synthesized from old canteens.ts and NUS News revamp text',
    'flat green-bordered roof deck with rooftop plant enclosures',
  ],
  grades: [
    // Level ground smoothly inside The Terrace south-wing footprint (west/south graded down so hill never pokes through floor; east kept inset at x=-207.5 from Research Link valley)
    {
      ring: clean([
        [-252.0, 246.0],
        [-207.5, 246.0],
        [-207.5, 294.0],
        [-252.0, 294.0],
      ]),
      y: 25.95,
      falloff: 2.2,
    },
  ],
  clearTrees: [
    clean([
      [-252.0, 244.0],
      [-200.0, 244.0],
      [-200.0, 294.0],
      [-252.0, 294.0],
    ]),
    // Keep the immediate Research Link link-bridge sightline (com4-01.jpg) clear of overgrown world trees
    clean([
      [-155.0, 195.0],
      [-128.0, 195.0],
      [-128.0, 222.0],
      [-155.0, 222.0],
    ]),
  ],
  build(b, site) {
    const def = site.def(ID);
    const fp = clean(def.poly);
    const g = groundRange(site, fp);

    // Valley floor along Research Link curve sits around 18.6-21.5 m; south wing rises to 26-29 m.
    const yBase = g.min - 2.0; // 16.5 m
    const yPodiumTop = 25.8; // Top of smooth mid-grey precast podium & cascading ivy ledge
    const yTerrace = 26.2; // Walk-in The Terrace canteen floor datum (south wing z > 247)
    const yL3 = 30.8; // Top of The Terrace ceiling / L3 curved silver-grey ribbed metal deck
    const yL4 = 34.8; // Upper research level 4
    const yL5 = 38.8; // Upper research level 5
    const yRoof = 42.8; // Sweeping overhanging roof eaves (~24.2 m above valley floor)

    // Split footprint at z = TERRACE_Z so north main block is solid on the ground while south wing hosts walk-in The Terrace
    const northPart = clipHalfPlane(fp, [0, TERRACE_Z], [0, -1]);
    // The way in from COM2's hall takes the corner beside the shared wall (footway w1284613061).
    const corner = northPart.findIndex((p) => Math.abs(p[1] - TERRACE_Z) < 1e-6 && p[0] < -245),
      [join, , inner] = TO_TERRACE;
    northPart.splice(corner, 1, [inner[0], TERRACE_Z], TO_TERRACE[1], join);
    const inJoin = (p: P2) => TO_TERRACE.slice(0, 3).some((q) => dist2(p, q) < 0.01);
    const southPart = clipHalfPlane(fp, [0, TERRACE_Z], [0, 1]);

    // --- 1. Ground Podium Level (yBase .. yPodiumTop) ---
    // Full footprint below yTerrace forms the solid valley-spanning precast podium wall (com3-01.jpg)
    b.prism(fp, yBase, yPodiumTop, PAL.com3Podium, { top: PAL.tileCanteen, reach: 'always', collide: true });

    // Crisp thin rounded light-grey projecting drip ledge along the curved east/SE Research Link podium (com3-01.jpg)
    const dripRing = offset(fp, 0.55);
    b.prism(dripRing, yPodiumTop - 0.28, yPodiumTop + 0.08, PAL.metalLight, {
      bottom: PAL.soffitLight,
      reach: 'mid',
      collide: false,
      occlude: false,
    });

    // North wing intermediate level (yPodiumTop .. yL3): solid recessed glazed + grey corrugated metal volume
    if (northPart.length >= 3) {
      b.storeys(
        northPart,
        { y0: yPodiumTop, floors: 1, floorH: yL3 - yPodiumTop },
        (a, c) => ({
          kind: inJoin(a) && inJoin(c) ? 'blank' : 'ribbon',
          wall: inJoin(a) && inJoin(c) ? PAL.whiteWall : PAL.com3Metal,
          glass: PAL.com3Glass,
          spandrel: PAL.com3Metal,
          bay: 2.0,
          sill: 0.7,
          head: 3.6,
          reveal: 0.35,
          mullion: { width: 0.06, depth: 0.08, surface: PAL.metalDark },
        }),
      );
      b.prism(TO_TERRACE, yTerrace - 0.4, yTerrace, PAL.tileCanteen, { reach: 'mid', collide: false, occlude: false });
      b.floor(TO_TERRACE, yTerrace);
      ceiling(b, TO_TERRACE, yL3 - 0.15, PAL.whiteWall);
    }

    // --- 2. Cascading Green Ivy Planter Trough & Silver Picket Railings along Curved East/SE Valley Face (com3-01.jpg) ---
    // Vertices [1]..[11] wrap the sweeping east/SE Research Link frontage!
    const curvePts: P2[] = [];
    for (let i = 1; i <= 11; i++) curvePts.push(fp[i % fp.length]);
    for (let i = 0; i < curvePts.length - 1; i++) {
      const a = curvePts[i];
      const c = curvePts[i + 1];
      const L = dist2(a, c);
      if (L < 1.0) continue;
      // Dark charcoal planter trough rim sitting cleanly on the podium ledge
      wallBox(b, a, c, 0, L, yPodiumTop + 0.05, yPodiumTop + 0.85, 0.22, 0.9, PAL.com3Fascia, 'mid');
      // Organic cascading green ivy curtains in varied draped strips overflowing the planter rim (com3-01.jpg)
      const nDrape = Math.max(2, Math.round(L / 1.4));
      for (let k = 0; k < nDrape; k++) {
        const u0 = (L * k) / nDrape;
        const u1 = (L * (k + 1)) / nDrape;
        const h1 = hash(a[0] + k * 1.7, a[1] + i * 3.1);
        const h2 = hash(c[0] + k * 2.3, c[1] + i * 1.9);
        const drop = 0.55 + h1 * 1.05;
        const ivySurf = h2 > 0.45 ? PAL.com3Ivy : PAL.com3IvyLight;
        wallBox(b, a, c, u0 + 0.03, u1 - 0.03, yPodiumTop - drop, yPodiumTop + 0.95 + h2 * 0.25, 0.72, 1.05 + h1 * 0.25, ivySurf, 'mid');
      }
    }
    // Slim silver-grey vertical picket railing behind the cascading ivy along the curve
    const railPts = curvePts.map((p, idx) => {
      const prev = curvePts[Math.max(0, idx - 1)];
      const next = curvePts[Math.min(curvePts.length - 1, idx + 1)];
      const n = edgeNormal(prev, next);
      return [p[0] + n[0] * 0.4, p[1] + n[1] * 0.4] as P2;
    });
    b.railing(railPts, yPodiumTop + 0.95, 1.15, PAL.metalLight, null, false);

    // Curved overhanging concrete loading canopy on stout grey cylindrical column at SW service bend (com3-02.jpg)
    const bendPt = fp[11]; // (-210.2, 273.5)
    const gBend = site.ground(bendPt[0] + 2.5, bendPt[1] + 2.0);
    b.column(bendPt[0] + 3.2, bendPt[1] + 1.8, 0.45, gBend - 0.8, yPodiumTop + 0.2, PAL.com3Podium, 'mid');
    b.prism(circleRing(bendPt[0] + 1.8, bendPt[1] + 1.2, 4.0, 14), yPodiumTop - 0.35, yPodiumTop + 0.65, PAL.com3Fascia, {
      bottom: PAL.com3Podium,
      collide: false,
      reach: 'mid',
    });

    // --- 3. WALK-IN THE TERRACE CANTEEN inside South Wing (z > 247, y = 26.2..30.8 m) ---
    if (southPart.length >= 3) {
      buildTheTerraceCanteen(b, site, southPart, yTerrace, yL3);
    }

    // --- 4. Sweeping Upper Stratified Curved Research Levels (yL3 .. yRoof) across full COM3 footprint ---
    // L3 (yL3 .. yL4): vertically ribbed/corrugated silver-grey curved metal perimeter fascia band (com3-01.jpg).
    // Kept as a hollow perimeter ring ABOVE yL3 so it never covers The Terrace's white ceiling or circular light wells!
    const metalBandRing = offset(fp, 0.75);
    const metalBandInner = offset(fp, -1.2);
    b.prism(metalBandRing, yL3 + 0.05, yL3 + 1.2, PAL.com3Metal, {
      holes: [metalBandInner],
      bottom: PAL.com3Fascia,
      top: PAL.com3Fascia,
      collide: false,
      reach: 'always',
    });

    // L3-L5 (3 full upper floors, yL3 .. yRoof): bold continuous blue-tinted ribbon curtain wall
    const upperRecipe: FacadeRecipe = {
      kind: 'curtain',
      wall: PAL.com3Fascia,
      glass: PAL.com3Glass,
      spandrel: PAL.com3Fascia,
      bay: 1.8,
      sill: 0.7,
      head: 3.3,
      reveal: 0.14,
      mullion: { width: 0.06, depth: 0.08, surface: PAL.metalDark },
    };
    b.storeys(fp, { y0: yL3, floors: 3, floorH: 4.0, parapet: 0.7 }, upperRecipe);

    // Bold sweeping dark-charcoal cantilevered horizontal slab eaves with warm bronze/wood soffits (com4-01.jpg)
    for (const [ySlab, proj] of [
      [yL4, 1.45],
      [yL5, 1.85],
    ] as const) {
      const eave = offset(fp, proj);
      b.prism(eave, ySlab - 0.45, ySlab + 0.28, PAL.com3Fascia, {
        bottom: PAL.com3SoffitWood,
        top: PAL.com3Fascia,
        collide: false,
        reach: 'always',
      });
    }

    // Dramatic deep overhanging sweeping dark-charcoal roof eaves with warm timber soffit underneath (com4-01.jpg)
    const roofEave = offset(fp, 2.5);
    b.prism(roofEave, yRoof - 0.35, yRoof + 0.85, PAL.com3Fascia, {
      bottom: PAL.com3SoffitWood,
      top: PAL.roofDeck,
      collide: false,
      reach: 'always',
    });
    b.roof(fp, yRoof + 0.85, 0.55, PAL.roofDeck, PAL.com3Fascia);
    b.roofPlant(fp, yRoof + 0.85, PAL.metalMid);

    // --- 5. `sea Building` Signage on Upper SE/E Roof Fascia facing Research Link (com4-01.jpg center-left) ---
    // Edge [2]->[3]: (-147.4, 198.8) -> (-171.5, 208.1), outward normal (0.36, 0.93) facing SSE directly toward Research Link carpark!
    wallText(b, fp[2], fp[3], 'sea Building', {
      fromLeft: 12.2,
      y: yRoof - 0.16,
      height: 0.7,
      out: 2.68,
      surface: PAL.signWhite,
      font: 'helvetiker_bold',
      reach: 'far',
    });

    // --- 6. Elevated Enclosed Link Bridge (w1167145239) from COM3 NE corner across Research Link to COM4 (com4-01.jpg) ---
    buildCom3Com4Bridge(b);

    // --- 7. Low Curved Charcoal Bioswale Retaining Wall draped in Green Groundcover along Valley Drive (com3-01.jpg) ---
    const bioCurve: P2[] = [
      [-158.0, 214.0],
      [-172.0, 222.0],
      [-182.0, 232.0],
      [-189.0, 245.0],
      [-192.0, 258.0],
      [-192.0, 270.0],
    ];
    for (let i = 0; i < bioCurve.length - 1; i++) {
      const a = bioCurve[i];
      const c = bioCurve[i + 1];
      const gWall = Math.min(site.ground(a[0], a[1]), site.ground(c[0], c[1]));
      wallBox(b, a, c, 0, dist2(a, c), gWall - 0.8, gWall + 1.35, -0.25, 0.25, PAL.com3Fascia, 'mid', true);
      wallBox(b, a, c, 0, dist2(a, c), gWall + 1.05, gWall + 1.8, -0.5, 0.5, PAL.com3Ivy, 'mid', false);
    }
  },
});

/** Enclosed dark-charcoal & blue-glass pedestrian link bridge w1167145239 spanning Research Link (com4-01.jpg). */
function buildCom3Com4Bridge(b: Builder) {
  const a: P2 = [-149.2, 198.8]; // Anchored cleanly inside COM3 NE facade
  const c: P2 = [-126.5, 190.1]; // Anchored cleanly inside COM4 SW corner
  const L = dist2(a, c);
  const t: P2 = [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
  const n: P2 = [-t[1], t[0]];
  const hw = 2.1; // ~4.2 m wide enclosed link bridge
  const yDeck = 30.2; // Connects COM3 L3 (~30.2 m) to COM4 L2 (~30.2 m), ~8 m clear over Research Link
  const yRoof = yDeck + 3.4;

  const pt = (s: number, o: number): P2 => [a[0] + t[0] * s + n[0] * o, a[1] + t[1] * s + n[1] * o];
  const deckRing = clean([pt(0, -hw), pt(L, -hw), pt(L, hw), pt(0, hw)]);
  // Structural dark-charcoal floor soffit girder & overhanging roof cap
  b.prism(deckRing, yDeck - 0.9, yDeck, PAL.com3Fascia, { bottom: PAL.com3SoffitWood, top: PAL.tileLobby, reach: 'always' });
  b.floor(deckRing, yDeck);
  b.prism(deckRing, yRoof, yRoof + 0.55, PAL.com3Fascia, { bottom: PAL.soffitLight, top: PAL.roofDeck, reach: 'always', collide: false });

  // Blue-tinted glazed side curtain walls on both sides of the bridge (com4-01.jpg)
  b.glazing([pt(0, hw), pt(L, hw)], {
    y0: yDeck,
    y1: yRoof,
    bay: 1.6,
    glass: PAL.com4Glass,
    mullion: { width: 0.06, depth: 0.08, surface: PAL.com3Fascia },
    transoms: [yDeck + 1.1],
    collide: true,
  });
  b.glazing([pt(L, -hw), pt(0, -hw)], {
    y0: yDeck,
    y1: yRoof,
    bay: 1.6,
    glass: PAL.com4Glass,
    mullion: { width: 0.06, depth: 0.08, surface: PAL.com3Fascia },
    transoms: [yDeck + 1.1],
    collide: true,
  });
}

/**
 * Walk-in THE TERRACE canteen carved into COM3's south wing (z > 247, y = 26.2..30.8 m).
 * Open enterable portals on both west (COM2 side) and east (Research Link stair) sides.
 */
function buildTheTerraceCanteen(b: Builder, site: { ground(x: number, z: number): number }, southPart: P2[], yFloor: number, yCeil: number) {
  const ceil = yCeil - 0.15;
  const roomH = ceil - yFloor;

  // Walkable tiled dining hall floor & ceiling soffit pierced by two circular light/air wells (NUS News 2022)
  b.prism(southPart, yFloor - 0.4, yFloor, PAL.tileCanteen, { top: PAL.tileCanteen, collide: false, occlude: false, reach: 'mid' });
  b.floor(southPart, yFloor);

  const well1 = circleRing(-231.0, 263.5, 2.8, 16);
  const well2 = circleRing(-218.5, 273.5, 2.8, 16);
  b.prism(southPart, ceil, yCeil + 0.1, PAL.com3Fascia, {
    holes: [well1, well2],
    bottom: PAL.whiteWall,
    collide: false,
    occlude: false,
    reach: 'mid',
  });
  // Circular timber light-well coffer rims + bright warm-lit coffer tops inside each well (NUS News 2022)
  for (const [wx, wz] of [
    [-231.0, 263.5],
    [-218.5, 273.5],
  ] as const) {
    b.prism(circleRing(wx, wz, 3.1, 16), ceil - 0.35, ceil + 0.15, PAL.com3SoffitWood, {
      holes: [circleRing(wx, wz, 2.75, 16)],
      collide: false,
      occlude: false,
      reach: 'near',
    });
    // Bright illuminated skylight/air-well coffer cap recessed 0.55 m above ceiling line
    b.prism(circleRing(wx, wz, 2.85, 16), ceil + 0.55, ceil + 0.7, PAL.signWhite, {
      bottom: PAL.signWhite,
      collide: false,
      occlude: false,
      reach: 'near',
    });
  }
  // Ceiling linear LED troffer strips brightening The Terrace dining hall
  for (let gx = -238; gx <= -210; gx += 7.0) {
    for (let gz = 254; gz <= 282; gz += 6.0) {
      if (!inside(southPart, gx, gz)) continue;
      if (dist2([gx, gz], [-231.0, 263.5]) < 3.6 || dist2([gx, gz], [-218.5, 273.5]) < 3.6) continue;
      b.box([gx, ceil - 0.06, gz], [2.4, 0.06, 0.45], PAL.signWhite, { reach: 'near' });
    }
  }

  // Structural columns supporting COM3's upper floors through the open-air Terrace dining hall
  for (const [cx, cz] of [
    [-239.0, 257.0],
    [-225.0, 257.0],
    [-212.0, 257.0],
    [-235.0, 272.0],
    [-223.0, 279.0],
    [-211.0, 272.0],
  ] as const) {
    if (inside(southPart, cx, cz)) {
      b.column(cx, cz, 0.42, yFloor, yCeil, PAL.com3Podium, 'mid');
    }
  }

  // --- Open Perimeter & Walk-In Entrances ---
  // Broad welcoming staircase on the east Research Link curve (x = -204.5, z = 259) climbing from valley path into The Terrace
  const gEastFoot = site.ground(-199.5, 259.5);
  if (yFloor - gEastFoot > 0.25) {
    b.stairs([-199.8, 259.5], [-204.6, 259.5], 4.8, gEastFoot, yFloor, PAL.concrete);
    for (const dz of [-2.45, 2.45]) {
      slopedRailing(b, [-199.8, 259.5 + dz], [-204.6, 259.5 + dz], gEastFoot, yFloor, 1.0, PAL.metalLight);
    }
  }
  // West/COM2 entrance ramp/steps at (-244.5, 258.5) — level or 1-2 steps from COM2 courtyard
  const gWestFoot = site.ground(-248.5, 258.5);
  if (Math.abs(yFloor - gWestFoot) > 0.15) {
    if (yFloor > gWestFoot) b.stairs([-248.5, 258.5], [-244.5, 258.5], 4.6, gWestFoot, yFloor, PAL.tileCanteen);
    else b.stairs([-244.5, 258.5], [-248.5, 258.5], 4.6, yFloor, gWestFoot, PAL.tileCanteen);
  }

  // Bold `THE TERRACE` entrance headers facing both entrances (east Research Link & west COM2)
  b.box([-205.2, yFloor + 3.45, 259.5], [0.22, 0.72, 5.2], PAL.signDark, { reach: 'mid' });
  b.box([-205.12, yFloor + 3.38, 259.5], [0.24, 0.08, 5.2], PAL.nusOrange, { reach: 'mid' });
  b.text('THE TERRACE', {
    at: [-204.96, yFloor + 3.65, 261.5],
    along: [0, -1],
    height: 0.36,
    surface: PAL.signWhite,
    font: 'helvetiker_bold',
    reach: 'mid',
  });

  // --- North Hawker Stall Row (8 stalls + Tray Return along z = 248.2, facing south into dining hall) ---
  // Ported from old-src/src/landmarks/canteens.ts: Western, Malay, Indian, Korean, Chicken Rice, Mixed Veg Rice, Drinks, Yong Tau Foo
  const stalls: { name: string; color: typeof PAL.stallRed }[] = [
    { name: 'WESTERN', color: PAL.stallNavy },
    { name: 'MALAY', color: PAL.stallTeal },
    { name: 'INDIAN', color: PAL.stallOrange },
    { name: 'KOREAN', color: PAL.stallNavy },
    { name: 'CHICKEN RICE', color: PAL.stallRed },
    { name: 'MIXED VEG', color: PAL.stallGreen },
    { name: 'DRINKS', color: PAL.stallGold },
    { name: 'YONG TAU FOO', color: PAL.stallRed },
    { name: 'TRAY RETURN', color: PAL.com3Fascia },
  ];
  const stallW = 3.4;
  const xStart = -240.0;
  const zBack = 247.3;
  const zFront = 250.3;

  // Continuous back wall behind the stall row separating The Terrace from north COM3 core
  b.box([xStart + (stalls.length * stallW) / 2, yFloor, zBack], [stalls.length * stallW + 2.0, roomH, 0.35], PAL.offWhite, {
    collide: true,
    reach: 'mid',
  });

  stalls.forEach((st, idx) => {
    const x0 = xStart + idx * stallW;
    const xm = x0 + stallW / 2;
    // Partition wall between stalls
    b.box([x0, yFloor, (zBack + zFront) / 2], [0.16, 3.2, zFront - zBack], PAL.offWhite, { collide: true, reach: 'near' });
    // Serving counter (low block with dark counter top)
    b.box([xm, yFloor, zFront], [stallW - 0.16, 0.96, 0.65], PAL.stallCream, { collide: true, reach: 'near' });
    b.box([xm, yFloor + 0.96, zFront], [stallW - 0.12, 0.08, 0.72], PAL.metalMid, { reach: 'near' });
    // Colourful illuminated overhead stall signboard fascia
    b.box([xm, yFloor + 2.35, zFront + 0.08], [stallW - 0.1, 0.82, 0.22], st.color, { reach: 'near' });
    // Menu board on the stall back wall
    b.box([xm, yFloor + 1.55, zBack + 0.25], [stallW - 0.6, 0.75, 0.08], PAL.signDark, { reach: 'near' });
    // 3D stall name text facing south (+z)
    b.text(st.name, {
      at: [x0 + 0.25, yFloor + 2.65, zFront + 0.22],
      along: [1, 0],
      height: 0.2,
      surface: PAL.signWhite,
      font: 'helvetiker_bold',
      reach: 'near',
    });
  });

  // --- Canteen Dining Tables & Amber-Yellow Stools (from old canteens.ts stoolColor: 0xe0a21f) ---
  for (let gx = -238; gx <= -210; gx += 4.6) {
    for (let gz = 256; gz <= 284; gz += 4.2) {
      // Keep clear of the two circular light-well centers & entry aisles
      if (!inside(southPart, gx, gz)) continue;
      if (Math.abs(gz - 259.5) < 2.2 && (gx < -236 || gx > -211)) continue;
      if (dist2([gx, gz], [-231.0, 263.5]) < 2.0 || dist2([gx, gz], [-218.5, 273.5]) < 2.0) continue;
      // Table top & central steel leg
      b.box([gx, yFloor + 0.72, gz], [1.65, 0.07, 0.85], PAL.tableTop, { collide: true, reach: 'near' });
      b.box([gx, yFloor, gz], [0.16, 0.72, 0.55], PAL.metalDark, { reach: 'near' });
      // 4 signature amber-yellow canteen stools
      for (const sx of [-0.48, 0.48]) {
        for (const sz of [-0.66, 0.66]) {
          b.box([gx + sx, yFloor + 0.42, gz + sz], [0.34, 0.07, 0.34], PAL.stoolYellow, { reach: 'near' });
          b.box([gx + sx, yFloor, gz + sz], [0.08, 0.42, 0.08], PAL.metalDark, { reach: 'near' });
        }
      }
    }
  }
}
