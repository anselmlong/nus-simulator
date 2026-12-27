import {
  clean,
  defineBuilding,
  dist2,
  obb,
  offset,
  type Builder,
  type P2,
  type Ring,
} from '../../bake/builder.ts';
import {
  facing,
  groundRange,
  localRect,
  PAL,
  plinth,
  wallBox,
  wallQuad,
  yaleNusFace,
} from './kit.ts';

/**
 * NUS College (former Yale-NUS College) residential towers — Pelli Clarke Pelli & Forum Architects, 2015.
 *
 * Models all five towers:
 *   - Cendana Tall  (w732229053, 25F) & Cendana Short (w732229054, 13F)
 *   - Elm Tower     (w732229048, 24F)
 *   - Saga East     (w732229040, 21F) & Saga West     (w732229041, 18F)
 *
 * Storey heights are calibrated to ~3.15 m residential + ~3.45 m podium + stepped fluted lantern crown
 * (matching Elm's measured ~78-80 m top in utown-core/erc-04.jpg rather than OSM's 4 m/storey estimate).
 */

/** Fluted translucent pale lantern crown wrapping a stepped tower top (yalenus-campus-02, erc-04). */
function lanternCrown(b: Builder, ring: Ring, y0: number, h: number) {
  const insetRing = offset(ring, -0.55);
  const crown = insetRing.length >= 3 ? insetRing : ring;
  b.prism(crown, y0, y0 + h, PAL.ynCrown, {
    top: PAL.podiumRoof,
    bottom: PAL.ynPilaster,
    reach: 'always',
  });
  // Vertical white pilaster ribs creating the fluted screen texture
  for (let i = 0; i < crown.length; i++) {
    const a = crown[i],
      c = crown[(i + 1) % crown.length];
    const L = dist2(a, c);
    if (L < 1.5) continue;
    const n = Math.max(2, Math.round(L / 1.45));
    for (let j = 0; j <= n; j++) {
      const u = (L * j) / n;
      wallBox(b, a, c, u - 0.1, u + 0.1, y0, y0 + h + 0.15, 0.02, 0.22, PAL.ynPilaster, 'far');
    }
    // Luminous fluted inset panel strip near top of screen
    wallQuad(b, a, c, 0.2, L - 0.2, y0 + 0.35, y0 + h - 0.25, 0.04, PAL.ynCrownLit, 'mid');
  }
  b.roofPlant(crown, y0 + h, PAL.ynCreamShade);
}

/**
 * Draw a vertical stack of 2-storey open sky-garden terraces inset along wall edge a -> c
 * between u0 and u1 (as seen on Elm north face in yalenus-campus-01 & yalenus-facade-01,
 * Cendana west face in yalenus-cendana-01, and Saga West in yalenus-campus-02).
 */
function skyGardenColumn(
  b: Builder,
  a: P2,
  c: P2,
  u0: number,
  u1: number,
  y0: number,
  floors: number,
  fh: number,
  projectOut = 0.65,
) {
  const y1 = y0 + floors * fh;
  // Dark recessed sky-garden void backdrop
  wallQuad(b, a, c, u0, u1, y0, y1, 0.04, PAL.darkGlass, 'far');
  // Side framing piers
  wallBox(b, a, c, u0 - 0.35, u0 + 0.15, y0, y1, 0.02, projectOut + 0.15, PAL.ynPilaster, 'far');
  wallBox(b, a, c, u1 - 0.15, u1 + 0.35, y0, y1, 0.02, projectOut + 0.15, PAL.ynPilaster, 'far');

  // Every 2 storeys: projecting white sky-garden terrace slab + parapet + green planter box
  for (let k = 0; k < floors; k += 2) {
    const sy = y0 + k * fh;
    // Crisp white balcony floor slab
    wallBox(b, a, c, u0 - 0.1, u1 + 0.1, sy, sy + 0.36, 0.02, projectOut + 0.3, PAL.ynPilaster, 'far');
    // Light balustrade rail at outer edge
    wallBox(b, a, c, u0 + 0.15, u1 - 0.15, sy + 0.36, sy + 1.15, projectOut + 0.12, projectOut + 0.24, PAL.ynCrown, 'mid');
    // Greenery hedge strip sitting on the sky-garden balcony
    wallBox(b, a, c, u0 + 0.4, u1 - 0.4, sy + 0.36, sy + 1.45, 0.12, projectOut + 0.08, PAL.hedge, 'mid');
  }
}

/**
 * Draw a Yale-NUS face that has a central sky-garden slot flanked by regular hooded window bays
 * (e.g. Elm's north face in yalenus-campus-01.jpg & yalenus-facade-01.jpg).
 */
function faceWithSkyGarden(
  b: Builder,
  a: P2,
  c: P2,
  y0: number,
  floors: number,
  fh: number,
  slotFrac0: number,
  slotFrac1: number,
  projectOut = 0.7,
) {
  const L = dist2(a, c);
  const dx = (c[0] - a[0]) / L;
  const dz = (c[1] - a[1]) / L;
  const pt = (u: number): P2 => [a[0] + dx * u, a[1] + dz * u];
  const u0 = L * slotFrac0;
  const u1 = L * slotFrac1;

  if (u0 > 2.2) yaleNusFace(b, a, pt(u0), y0, floors, fh, { bay: 2.95, pilasterEvery: 1 });
  skyGardenColumn(b, a, c, u0, u1, y0, floors, fh, projectOut);
  if (L - u1 > 2.2) yaleNusFace(b, pt(u1), c, y0, floors, fh, { bay: 2.95, pilasterEvery: 1 });
}

/** Standard Yale-NUS tower shaft built from a polygon with automatic hooded long faces & ribbed short ends. */
function dressTowerRing(
  b: Builder,
  ring: Ring,
  y0: number,
  floors: number,
  fh: number,
  custom?: (a: P2, c: P2, len: number, idx: number) => boolean,
) {
  const top = y0 + floors * fh;
  b.prism(ring, y0, top, PAL.ynCream, {
    top: PAL.podiumRoof,
    reach: 'always',
    collide: true,
    occlude: true,
  });
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      c = ring[(i + 1) % ring.length];
    const len = dist2(a, c);
    if (len < 1.2) continue;
    if (custom?.(a, c, len, i)) continue;
    const isNarrowEnd = len <= 10.6;
    yaleNusFace(b, a, c, y0, floors, fh, {
      bay: 3.1,
      ribbedEnd: isNarrowEnd,
      pilasterEvery: len > 16 ? 2 : 1,
    });
  }
}

export default defineBuilding({
  id: 'yalenus-towers',
  replaces: [
    'w732229053', // Cendana Tall (25F)
    'w732229054', // Cendana Short (13F)
    'w732229048', // Elm Tower (24F)
    'w732229040', // Saga East Tower (21F)
    'w732229041', // Saga West Tower (18F)
  ],
  sources: [
    'dossiers/utown-res/yalenus-saga-01.jpg: Saga East tower cream precast, raised white pilasters, 3-storey cornices, paired bronze casements with spiky grey shelf-hoods, ribbed narrow end with single window column',
    'dossiers/utown-res/yalenus-elm-01.jpg & yalenus-elm-02.jpg: Elm stepped lower west shoulder (~10-11F), main 24F L-shaft, recessed inner sky-balcony stack, stepped translucent lantern crown',
    'dossiers/utown-res/yalenus-campus-01.jpg & yalenus-facade-01.jpg: Elm north face central stacked 2-storey planted sky gardens flanked by 3 bays each side; Saga West massing',
    'dossiers/utown-res/yalenus-cendana-01.jpg: Cendana Tall west/SW deep 2-storey projecting sky-garden balconies, hooded windows, stepped top',
    'dossiers/utown-res/yalenus-courtyard-01.jpg: Cendana Short 13F massing and stepped lift-core crown',
    'dossiers/utown-res/yalenus-campus-02.jpg: Dusk overview of all five towers showing stepped shoulders, glowing fluted lantern crowns, and Saga West sky-garden stack',
    'dossiers/utown-core/erc-04.jpg: Saga East crown & Elm calibrated height (~78-80 m, ~3.15 m/storey residential)',
    'OSM w732229040, 041, 048, 053, 054: footprints and verified storey counts (21, 18, 24, 25, 13)',
  ],
  guesses: [
    'exact floor-to-floor height (3.15 m residential, 3.45 m podium) and hood projection depth (0.68 m)',
    'upper stepped-shoulder split lines on Cendana Tall and Saga towers inferred from OSM notches and yalenus-campus-02',
    'no Yale-NUS signage added (name retired)',
  ],
  build(b, site) {
    const POD_FH = 3.45;
    const RES_FH = 3.15;

    // ── 1. Elm Tower (w732229048, 24F, ~79 m) ───────────────────────────────
    {
      const d = site.def('w732229048');
      const ring = clean(d.poly);
      const o = obb(ring);
      const g = groundRange(site, ring);
      const y0 = g.min + 0.2;
      const podH = 2 * POD_FH;
      const podTop = y0 + podH;

      plinth(b, ring, g.min - 2.4, y0 + 0.1);
      dressTowerRing(b, ring, y0, 2, POD_FH);

      // Lower west shoulder wing (u = -18.4..-6.2, v = -4.5..+5.3) rises 10 storeys total (8 above podium), seen in yalenus-elm-01 & elm-02
      const westShoulder = localRect(o.c, o.u, -18.4, -5.8, -4.5, 5.3);
      const shFloors = 8;
      const shTop = podTop + shFloors * RES_FH;
      dressTowerRing(b, westShoulder, podTop, shFloors, RES_FH);
      b.roof(westShoulder, shTop, 1.1, PAL.podiumRoof, PAL.ynPilaster);

      // Main 24-storey L-shaped Elm shaft (22 storeys above 2-storey podium)
      const mainNorth = localRect(o.c, o.u, -6.2, 18.4, -14.5, -2.6);
      const mainSouth = localRect(o.c, o.u, -0.8, 9.1, -3.2, 14.5);
      const mainFloors = 22; // 2 + 22 = 24 storeys (~76.2 m + 3.8 m crown = ~80.0 m)
      const mainTop = podTop + mainFloors * RES_FH;

      // North bar (with central stacked 2-storey planted sky gardens on its north face! yalenus-campus-01 & facade-01)
      dressTowerRing(b, mainNorth, podTop, mainFloors, RES_FH, (a, c, len) => {
        if (len > 20 && facing(a, c, 0.15, -0.98, 0.7)) {
          faceWithSkyGarden(b, a, c, podTop, mainFloors, RES_FH, 0.36, 0.64, 0.85);
          return true;
        }
        return false;
      });
      // South projecting wing (with inner SE recessed sky-balcony notch on east face! yalenus-elm-02)
      dressTowerRing(b, mainSouth, podTop, mainFloors, RES_FH, (a, c, len) => {
        if (len > 14 && facing(a, c, 0.98, 0.15, 0.7)) {
          faceWithSkyGarden(b, a, c, podTop, mainFloors, RES_FH, 0.12, 0.34, 0.5);
          return true;
        }
        return false;
      });

      // Stepped fluted lantern crowns on both L arms (yalenus-campus-02)
      lanternCrown(b, localRect(o.c, o.u, -5.6, 17.6, -13.9, -3.2), mainTop, 3.8);
      lanternCrown(b, localRect(o.c, o.u, -0.2, 8.5, -3.0, 13.8), mainTop, 3.8);
    }

    // ── 2. Saga East Tower (w732229040, 21F, ~70.8 m) ───────────────────────
    {
      const d = site.def('w732229040');
      const ring = clean(d.poly);
      const o = obb(ring);
      const g = groundRange(site, ring);
      const y0 = g.min + 0.2;
      const podTop = y0 + 3 * POD_FH;

      plinth(b, ring, g.min - 2.4, y0 + 0.1);
      dressTowerRing(b, ring, y0, 3, POD_FH);

      // Primary tall N-S shaft (18 residential storeys above 3-storey podium = 21F, seen in yalenus-saga-01 & erc-04)
      const mainShaft = localRect(o.c, o.u, -12.8, 9.0, -10.4, 0.0);
      const mainFloors = 18;
      const mainTop = podTop + mainFloors * RES_FH;
      dressTowerRing(b, mainShaft, podTop, mainFloors, RES_FH);
      lanternCrown(b, mainShaft, mainTop, 3.8);

      // West stepped wing (15 residential storeys above 3F podium = 18F, steps down cleanly beside main shaft in yalenus-saga-01)
      const westWing = localRect(o.c, o.u, 3.0, 12.8, -3.5, 10.4);
      const westFloors = 15;
      const westTop = podTop + westFloors * RES_FH;
      dressTowerRing(b, westWing, podTop, westFloors, RES_FH);
      lanternCrown(b, westWing, westTop, 3.2);
    }

    // ── 3. Saga West Tower (w732229041, 18F, ~61.2 m) ───────────────────────
    {
      const d = site.def('w732229041');
      const ring = clean(d.poly);
      const o = obb(ring);
      const g = groundRange(site, ring);
      const y0 = g.min + 0.2;
      const podTop = y0 + 3 * POD_FH;

      plinth(b, ring, g.min - 2.4, y0 + 0.1);
      dressTowerRing(b, ring, y0, 3, POD_FH);

      // Main 18F shaft (15 residential above 3F podium) with west-facing sky-garden stack (yalenus-campus-02 foreground!)
      const mainFloors = 15;
      const mainTop = podTop + mainFloors * RES_FH;
      const westArm = localRect(o.c, o.u, -8.0, 12.5, -12.0, 1.0);
      const eastArm = localRect(o.c, o.u, -12.5, -1.8, -6.4, 12.0);

      dressTowerRing(b, westArm, podTop, mainFloors, RES_FH, (a, c, len) => {
        if (len > 15 && facing(a, c, -0.99, 0, 0.7)) {
          faceWithSkyGarden(b, a, c, podTop, mainFloors, RES_FH, 0.34, 0.6, 0.75);
          return true;
        }
        return false;
      });
      dressTowerRing(b, eastArm, podTop, mainFloors - 1, RES_FH);
      lanternCrown(b, westArm, mainTop, 3.6);
      lanternCrown(b, eastArm, podTop + (mainFloors - 1) * RES_FH, 3.2);
    }

    // ── 4. Cendana Tall Tower (w732229053, 25F, ~83.6 m) ────────────────────
    {
      const d = site.def('w732229053');
      const ring = clean(d.poly);
      const o = obb(ring);
      const g = groundRange(site, ring);
      const y0 = g.min + 0.2;
      const podTop = y0 + 3 * POD_FH;

      plinth(b, ring, g.min - 2.4, y0 + 0.1);
      dressTowerRing(b, ring, y0, 3, POD_FH);

      // Full 25F tall core (22 residential storeys above 3F podium) with dramatic projecting 2-storey sky-garden
      // balconies on the west/SW side (yalenus-cendana-01.jpg & yalenus-campus-02.jpg).
      // Both wings extend from y0 so neither can ever overhang a narrower podium corner.
      const mainFloors = 22;
      const mainTop = podTop + mainFloors * RES_FH;
      const tallShaft = localRect(o.c, o.u, -12.8, 12.6, -4.9, 8.6);
      const westWing = localRect(o.c, o.u, -6.9, 4.9, -12.8, -4.5);

      plinth(b, tallShaft, g.min - 2.4, y0 + 0.1);
      plinth(b, westWing, g.min - 2.4, y0 + 0.1);
      dressTowerRing(b, tallShaft, y0, 3, POD_FH);
      dressTowerRing(b, westWing, y0, 3, POD_FH);

      dressTowerRing(b, tallShaft, podTop, mainFloors, RES_FH, (a, c, len) => {
        if (len > 18 && facing(a, c, -0.98, -0.12, 0.7)) {
          faceWithSkyGarden(b, a, c, podTop, mainFloors, RES_FH, 0.42, 0.76, 1.35);
          return true;
        }
        return false;
      });
      // Lower stepped west shoulder (~16F total, 13 above podium, visible in yalenus-campus-02)
      const shFloors = 13;
      dressTowerRing(b, westWing, podTop, shFloors, RES_FH);
      b.roof(westWing, podTop + shFloors * RES_FH, 1.1, PAL.podiumRoof, PAL.ynPilaster);

      // Stepped fluted lantern crown on Cendana Tall
      lanternCrown(b, tallShaft, mainTop, 4.0);
      // Higher central penthouse lantern box (visible in yalenus-campus-02 top-left)
      const capCore = localRect(o.c, o.u, -4.5, 6.5, -3.5, 6.5);
      lanternCrown(b, capCore, mainTop + 3.8, 3.6);
    }

    // ── 5. Cendana Short Tower (w732229054, 13F, ~45.2 m) ───────────────────
    {
      const d = site.def('w732229054');
      const ring = clean(d.poly);
      const o = obb(ring);
      const g = groundRange(site, ring);
      const y0 = g.min + 0.2;
      const podTop = y0 + 3 * POD_FH;

      plinth(b, ring, g.min - 2.4, y0 + 0.1);
      dressTowerRing(b, ring, y0, 3, POD_FH);

      const resFloors = 10; // 3 + 10 = 13 storeys (~41.8 m + 3.4 m crown = ~45.2 m)
      const resTop = podTop + resFloors * RES_FH;
      dressTowerRing(b, ring, podTop, resFloors, RES_FH);
      // Use the actual L-shaped tower ring (never a wider bounding rectangle) so the crown stays flush!
      lanternCrown(b, ring, resTop, 3.4);
      // Tall crisp white/cream stair-core bay rising on the west side (prominent on left of Cendana Short in yalenus-courtyard-01!)
      const coreBox = localRect(o.c, o.u, 3.0, 12.6, -2.5, 10.6);
      plinth(b, coreBox, g.min - 2.4, y0 + 0.1);
      b.prism(coreBox, y0, resTop + 4.4, PAL.ynCream, {
        top: PAL.podiumRoof,
        reach: 'always',
        occlude: false,
      });
      // Corner pilasters and 3-storey scoring on the stair core
      for (let i = 0; i < coreBox.length; i++) {
        const a = coreBox[i],
          c = coreBox[(i + 1) % coreBox.length];
        const L = dist2(a, c);
        wallBox(b, a, c, 0, 0.4, podTop, resTop + 4.4, 0.02, 0.22, PAL.ynPilaster, 'far');
        wallBox(b, a, c, L - 0.4, L, podTop, resTop + 4.4, 0.02, 0.22, PAL.ynPilaster, 'far');
        for (let k = 3; k <= resFloors + 1; k += 3) {
          const y = podTop + k * RES_FH;
          wallBox(b, a, c, 0, L, y - 0.14, y + 0.14, 0.02, 0.22, PAL.ynPilaster, 'far');
        }
      }
    }
  },
});
