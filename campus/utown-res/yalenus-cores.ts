import {
  clean,
  defineBuilding,
  dist2,
  obb,
  offset,
  type Builder,
  type P2,
  type P3,
  type Site,
} from '../../bake/builder.ts';
import {
  facing,
  groundRange,
  localRect,
  PAL,
  pitchedRoof,
  plinth,
  quad3,
  wallBox,
  wallFrame,
  wallQuad,
  yaleNusFace,
} from './kit.ts';

/**
 * NUS College (former Yale-NUS College) Cores, Oculus, Courtyard, and Low Residential/Hall Blocks.
 *
 * Covers:
 *   - West Core & Oculus (w732229049)
 *   - East Core (w732229050)
 *   - Central Courtyard (bio-pond, stepping-stone path, viewing deck, retained rain tree)
 *   - 12 low blocks surrounding Saga, Elm and Cendana (w732229035, 037, 038, 039, 042..047, 051, 052)
 */

/** Square inward-sloping Oculus canopy with central square hole, warm timber soffit, and tall slender columns (yalenus-campus-01, westcore-02). */
function buildOculus(b: Builder, c: P2, u: P2, halfU: number, halfV: number, holeHalf: number, yBase: number, yEave: number) {
  const v: P2 = [-u[1], u[0]];
  const P = (pu: number, pv: number, y: number): P3 => [
    c[0] + u[0] * pu + v[0] * pv,
    y,
    c[1] + u[1] * pu + v[1] * pv,
  ];
  const yInner = yEave - 1.35; // slopes gently inward toward the central oculus opening
  const thick = 0.24;

  // Four trapezoid roof panels framing the square central hole
  const panels: [P2, P2, P2, P2][] = [
    [[-halfU, -halfV], [halfU, -halfV], [holeHalf, -holeHalf], [-holeHalf, -holeHalf]],
    [[halfU, -halfV], [halfU, halfV], [holeHalf, holeHalf], [holeHalf, -holeHalf]],
    [[halfU, halfV], [-halfU, halfV], [-holeHalf, holeHalf], [holeHalf, holeHalf]],
    [[-halfU, halfV], [-halfU, -halfV], [-holeHalf, -holeHalf], [-holeHalf, holeHalf]],
  ];

  for (const [o0, o1, i1, i0] of panels) {
    // Dark grey standing-seam top surface
    quad3(
      b,
      [P(o0[0], o0[1], yEave), P(o1[0], o1[1], yEave), P(i1[0], i1[1], yInner), P(i0[0], i0[1], yInner)],
      [0, 1, 0],
      PAL.ynRoof,
      'always',
    );
    // Warm orange-brown coffered timber soffit underside
    quad3(
      b,
      [
        P(o0[0], o0[1], yEave - thick),
        P(o1[0], o1[1], yEave - thick),
        P(i1[0], i1[1], yInner - thick),
        P(i0[0], i0[1], yInner - thick),
      ],
      [0, -1, 0],
      PAL.ynSoffit,
      'always',
    );
    // Outer fascia rim
    const mx = (o0[0] + o1[0]) / 2;
    const mv = (o0[1] + o1[1]) / 2;
    quad3(
      b,
      [
        P(o0[0], o0[1], yEave - thick),
        P(o1[0], o1[1], yEave - thick),
        P(o1[0], o1[1], yEave),
        P(o0[0], o0[1], yEave),
      ],
      [u[0] * mx + v[0] * mv, 0, u[1] * mx + v[1] * mv],
      PAL.ynRoof,
      'far',
    );
    // Inner oculus lip fascia
    quad3(
      b,
      [
        P(i0[0], i0[1], yInner - thick),
        P(i1[0], i1[1], yInner - thick),
        P(i1[0], i1[1], yInner),
        P(i0[0], i0[1], yInner),
      ],
      [-(u[0] * mx + v[0] * mv), 0, -(u[1] * mx + v[1] * mv)],
      PAL.ynRoof,
      'far',
    );
  }

  // Tall slender round white columns supporting the Oculus roof around the perimeter
  const cols: [number, number][] = [
    [-halfU + 2.4, -halfV + 2.4],
    [0, -halfV + 2.4],
    [halfU - 2.4, -halfV + 2.4],
    [halfU - 2.4, 0],
    [halfU - 2.4, halfV - 2.4],
    [0, halfV - 2.4],
    [-halfU + 2.4, halfV - 2.4],
    [-halfU + 2.4, 0],
  ];
  for (const [cu, cv] of cols) {
    const px = c[0] + u[0] * cu + v[0] * cv;
    const pz = c[1] + u[1] * cu + v[1] * cv;
    b.column(px, pz, 0.28, yBase - 0.5, yEave - thick, PAL.ynPilaster, 'far');
  }

  // Paved Oculus plaza + circular black reflecting pool centered under the opening
  const deck = localRect(c, u, -halfU + 1.5, halfU - 1.5, -halfV + 1.5, halfV - 1.5);
  b.prism(deck, yBase - 1.5, yBase + 0.15, PAL.paver, { top: PAL.paver, reach: 'far' });
  const poolPts: P2[] = [];
  for (let i = 0; i < 20; i++) {
    const ang = (i / 20) * Math.PI * 2;
    poolPts.push([c[0] + Math.cos(ang) * 4.8, c[1] + Math.sin(ang) * 4.8]);
  }
  b.prism(clean(poolPts), yBase + 0.1, yBase + 0.28, PAL.ynBronze, { top: PAL.ynWater, reach: 'mid', collide: false });
}

/** Draw the 3-storey Yale-NUS colonnade/hall pavilion facade seen on West Core & East Core. */
function coreFacade(
  b: Builder,
  a: P2,
  c: P2,
  y0: number,
  fh: number,
  o: { colonnade?: boolean; terracottaDeck?: boolean; canopyGlass?: boolean; streetSide?: boolean } = {},
) {
  const L = dist2(a, c);
  if (L < 2) return;
  const f = wallFrame(a, c);
  const y1 = y0 + fh;
  const y2 = y0 + 2 * fh;
  const y3 = y0 + 3 * fh;
  const bay = 4.2;
  const n = Math.max(2, Math.round(L / bay));
  const bw = L / n;

  // Base recessed cream wall
  wallQuad(b, a, c, 0, L, y0, y3, 0, PAL.ynCream, 'always');

  // Horizontal cornice bands at L2 and L3
  wallBox(b, a, c, 0, L, y1 - 0.22, y1 + 0.22, 0.02, 0.36, PAL.ynPilaster, 'far');
  wallBox(b, a, c, 0, L, y2 - 0.22, y2 + 0.22, 0.02, 0.36, PAL.ynPilaster, 'far');

  if (o.streetSide) {
    // East Core street elevation along College Ave West (yalenus-facade-01.jpg):
    // mostly pale cream precast walls with crisp horizontal bands, louvered service bays on L1,
    // tall slatted vertical screen bays on L2, and an open colonnade on L3 under timber eaves!
    for (let i = 0; i < n; i++) {
      const u0 = i * bw + 0.45;
      const u1 = (i + 1) * bw - 0.45;
      // L1: pale cream wall with alternate grey louvered service doors
      if (i % 2 === 1) {
        wallQuad(b, a, c, u0 + 0.15, u1 - 0.15, y0 + 0.1, y1 - 0.45, 0.04, PAL.ynScreen, 'mid');
      }
      // L2: recessed slatted grey metal screen window bays framed cleanly in cream precast
      wallQuad(b, a, c, u0 + 0.2, u1 - 0.2, y1 + 0.45, y2 - 0.35, 0.04, PAL.ynScreen, 'far');
      wallBox(b, a, c, (u0 + u1) / 2 - 0.08, (u0 + u1) / 2 + 0.08, y1 + 0.45, y2 - 0.35, 0.02, 0.16, PAL.ynPilaster, 'mid');
      // L3: bright open-air verandah bays with light railing under overhanging warm timber roof
      wallQuad(b, a, c, u0, u1, y2 + 0.25, y3 - 0.2, 0.03, PAL.ynCreamShade, 'far');
      wallBox(b, a, c, u0, u1, y2 + 0.22, y2 + 1.1, 0.04, 0.16, PAL.railMetal, 'near');
    }
    for (let i = 0; i <= n; i++) {
      const u = i * bw;
      wallBox(b, a, c, u - 0.2, u + 0.2, y0, y3, 0.02, 0.36, PAL.ynPilaster, 'far');
    }
    return;
  }

  // Courtyard elevation (yalenus-westcore-01.jpg): crisp white frames, narrower multi-pane dark windows with white
  // mullions/dividers, white L2 parapet fascia, and open L3 verandah columns under deep timber soffit
  for (let i = 0; i < n; i++) {
    const u0 = i * bw + 0.42;
    const u1 = (i + 1) * bw - 0.42;
    const um = (u0 + u1) / 2;
    // Ground floor dark opening + lattice transom
    wallQuad(b, a, c, u0, u1, y0 + 0.15, y1 - 0.45, 0.04, PAL.darkGlass, 'far');
    wallBox(b, a, c, u0, u1, y1 - 0.9, y1 - 0.35, 0.04, 0.18, PAL.ynScreen, 'mid');
    // Level 2 framed pair of dark slatted windows (crisp white pier between them matching westcore-01)
    wallQuad(b, a, c, u0 + 0.12, um - 0.18, y1 + 0.48, y2 - 0.38, 0.04, PAL.darkGlass, 'far');
    wallQuad(b, a, c, um + 0.18, u1 - 0.12, y1 + 0.48, y2 - 0.38, 0.04, PAL.darkGlass, 'far');
    wallBox(b, a, c, um - 0.14, um + 0.14, y1 + 0.22, y2 - 0.22, 0.02, 0.28, PAL.ynPilaster, 'mid');
    // Level 3 open verandah alcove + pale railing
    wallQuad(b, a, c, u0, u1, y2 + 0.22, y3 - 0.18, 0.03, PAL.ynCreamShade, 'far');
    wallBox(b, a, c, u0, u1, y2 + 0.22, y2 + 1.15, 0.12, 0.22, PAL.ynPilaster, 'mid');
  }

  // Slender pale vertical columns standing proud on all 3 storeys
  for (let i = 0; i <= n; i++) {
    const u = i * bw;
    wallBox(b, a, c, u - 0.18, u + 0.18, y0, y3, 0.02, 0.38, PAL.ynPilaster, 'far');
  }

  // Optional protruding 1-storey courtyard colonnade + terracotta deck + planted L2 terrace (West Core east face!)
  if (o.colonnade) {
    const depth = 3.4;
    const colRing = clean([f.at(0, 0), f.at(L, 0), f.at(L, depth), f.at(0, depth)]);
    // Terracotta-tiled ground colonnade deck
    b.prism(colRing, y0 - 1.4, y0 + 0.18, PAL.plinth, {
      top: o.terracottaDeck ? PAL.ynTerracotta : PAL.paver,
      reach: 'far',
    });
    // Flat colonnade roof slab with planted green roof edge (yalenus-courtyard-01 & westcore-01!)
    b.prism(colRing, y1 - 0.35, y1 + 0.22, PAL.ynPilaster, {
      top: PAL.hedge,
      bottom: PAL.ynCreamShade,
      reach: 'far',
    });
    // Colonnade perimeter posts + upper lattice transom
    for (let i = 0; i <= n; i++) {
      const u = i * bw;
      const p = f.at(u, depth - 0.22);
      b.box([p[0], y0 + 0.18, p[1]], [0.34, fh - 0.5, 0.34], PAL.ynPilaster, { reach: 'far', collide: true });
    }
    wallBox(b, a, c, 0, L, y1 - 1.0, y1 - 0.35, depth - 0.24, depth - 0.08, PAL.ynScreen, 'mid');
    // White parapet to the terrace, and slender columns rising from it to the eaves (yalenus-westcore-01, yalenus-courtyard-01)
    wallBox(b, a, c, 0, L, y1 + 0.2, y1 + 1.1, depth - 0.2, depth, PAL.ynPilaster, 'far');
    for (let i = 0; i <= n; i++) {
      const p = f.at(Math.min(L - 0.15, Math.max(0.15, i * bw)), 2.35);
      b.box([p[0], y1 + 0.2, p[1]], [0.24, y3 - y1 - 0.2, 0.24], PAL.ynPilaster, { reach: 'far' });
    }
  }

  // Optional green-tinted glass path canopy (East Core courtyard side, yalenus-courtyard-01 bottom-right!)
  if (o.canopyGlass) {
    const cDepth = 3.2;
    const cRing = clean([f.at(0, 0.05), f.at(L, 0.05), f.at(L, cDepth), f.at(0, cDepth)]);
    b.prism(cRing, y1 - 0.2, y1 - 0.08, PAL.ynCanopyGlass, {
      top: PAL.ynCanopyGlass,
      bottom: PAL.ynCanopyGlass,
      reach: 'mid',
      collide: false,
      occlude: false,
    });
  }
}

/** Build one 3-storey Yale-NUS low residential/academic wing (yalenus-saga-01, campus-01). */
function buildLowBlock(
  b: Builder,
  site: Site,
  id: string,
  o: {
    floors: number;
    fh?: number;
    roof: 'pitched' | 'hip' | 'green';
    loggia?: boolean;
    baseY?: number;
  },
) {
  const d = site.def(id);
  const ring = clean(d.poly);
  const g = groundRange(site, ring);
  // Seat 3-storey blocks near upper side of moderate slopes (with grounded plinth down to g.min - 2.4)
  // so adjacent courtyard wings align their eaves cleanly as in yalenus-saga-01.jpg.
  const y0 = o.baseY ?? (g.max - g.min > 1.8 ? g.max - 0.6 : g.min + 0.15);
  const fh = o.fh ?? 3.55;
  const top = y0 + o.floors * fh;

  plinth(b, ring, g.min - 2.4, y0 + 0.1);
  b.prism(ring, y0, top, PAL.ynCream, {
    top: o.roof === 'green' ? PAL.hedge : PAL.podiumRoof,
    reach: 'always',
    collide: true,
    occlude: true,
  });

  // Dress each exterior wall with Yale-NUS precast pilasters, moulded L1 band, hooded windows & optional L3 loggia
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      c = ring[(i + 1) % ring.length];
    const len = dist2(a, c);
    if (len < 1.5) continue;

    yaleNusFace(b, a, c, y0, o.floors, fh, {
      bay: 3.4,
      openFrac: 0.4,
      hoodDepth: 0.48,
      ribbedEnd: len <= 9.5,
      pilasterEvery: 1,
    });

    // Recessed dark metal vertical bar screen at ground floor (yalenus-saga-01 bottom)
    if (len > 10) {
      wallBox(b, a, c, 1.0, len - 1.0, y0 + 0.2, y0 + fh - 0.55, 0.02, 0.12, PAL.ynScreen, 'near');
      // Prominent moulded white cornice band above ground floor (yalenus-saga-01)
      wallBox(b, a, c, 0, len, y0 + fh - 0.22, y0 + fh + 0.18, 0.02, 0.3, PAL.ynPilaster, 'far');
    }

    // Open planted 2-bay loggia cut into top floor on long facades (yalenus-saga-01!)
    if (o.loggia && o.floors >= 3 && len > 16) {
      const ly0 = y0 + (o.floors - 1) * fh;
      const u0 = len * 0.34;
      const u1 = len * 0.66;
      wallQuad(b, a, c, u0, u1, ly0 + 0.15, top - 0.15, 0.08, PAL.ynCreamShade, 'far');
      wallBox(b, a, c, u0, u1, ly0 + 0.15, ly0 + 1.1, 0.06, 0.24, PAL.railMetal, 'mid');
      wallBox(b, a, c, u0 + 0.5, u1 - 0.5, ly0 + 0.25, ly0 + 1.65, 0.04, 0.22, PAL.hedge, 'mid');
    }
  }

  const ob = obb(ring);
  if (o.roof === 'hip' || o.roof === 'pitched') {
    pitchedRoof(b, ob.c, ob.u, ob.hu, ob.hv, top, Math.min(3.4, Math.max(1.8, ob.hv * 0.2)), {
      overU: 1.2,
      overV: 2.0,
      hip: o.roof === 'hip',
      roofSurf: PAL.ynRoof,
      soffitSurf: PAL.ynSoffit,
      fasciaSurf: PAL.ynRoof,
      gableSurf: PAL.ynCream,
    });
  } else {
    b.roof(ring, top, 0.85, PAL.hedge, PAL.ynPilaster);
    const inner = offset(ring, -1.2);
    if (inner.length >= 3) b.planting(inner, { size: 0.75, density: 0.65, y: top + 0.05 });
  }
}

export default defineBuilding({
  id: 'yalenus-cores',
  replaces: [
    'w732229049', // West Core + Oculus
    'w732229050', // East Core
    'w732229035',
    'w732229037',
    'w732229038',
    'w732229039',
    'w732229042',
    'w732229043',
    'w732229044',
    'w732229045',
    'w732229046',
    'w732229047',
    'w732229051',
    'w732229052',
  ],
  sources: [
    'dossiers/utown-res/yalenus-courtyard-01.jpg: West Core & East Core shallow dark-grey standing-seam gable roofs, roof skylight patch, protruding West Core planted colonnade, green glass canopy on East Core, bio-pond, curved stepping-stone path, retained central rain tree, Cendana Dining Hall hipped roof',
    'dossiers/utown-res/yalenus-westcore-01.jpg: West Core 3-storey elevation, warm orange-brown coffered timber soffit under deep eaves, slender pale columns, patterned metal screens, terracotta colonnade floor, bio-pond, dark timber deck and stepping stones',
    'dossiers/utown-res/yalenus-westcore-02.jpg: Oculus deep overhanging timber-soffit roof on round columns and curved 2-storey link ramp with railings',
    'dossiers/utown-res/yalenus-campus-01.jpg: Oculus square inward-sloping roof with square central hole, Elm/Saga dining hall hipped roof, low block roofs',
    'dossiers/utown-res/yalenus-facade-01.jpg: East Core stepped pitched roofs with glowing orange-brown timber eaves along College Ave West, cream precast walls, horizontal moulded bands, dark bronze windows',
    'dossiers/utown-res/yalenus-saga-01.jpg: Low block 3-storey cream precast, moulded L1 band, hooded windows, open planted L3 loggia, deep sloping timber-soffit eaves, ground-floor dark metal screens',
    'OSM w732229049, w732229050, w732229035..052: footprints',
  ],
  guesses: [
    'west-facing elevations of West Core and west low blocks along Clementi Road repeat the photographed precast/eave grammar',
    'exact interior dimensions of the Oculus reflecting pool and curved link ramp radius',
    'East Core modelled at 3 storeys (~14.4 m to ridge) per yalenus-courtyard-01 and yalenus-facade-01 rather than OSM 5L/20 m',
  ],
  build(b, site) {
    // ── 1. West Core + Oculus (w732229049) ──────────────────────────────────
    {
      const d = site.def('w732229049');
      const ring = clean(d.poly);
      const o = obb(ring);
      const v: P2 = [-o.u[1], o.u[0]];
      const g = groundRange(site, ring);
      const y0 = g.min + 0.15;
      const fh = 3.65;
      const yTop = y0 + 3 * fh; // ~11.1 m above courtyard floor (~16.8 m ASL)

      // Main West Core 3-storey hall (north section u = -24..+59, v = -17..+13.5)
      const hallRing = localRect(o.c, o.u, -24.0, 58.5, -16.8, 13.4);
      plinth(b, hallRing, g.min - 2.4, y0 + 0.1);
      b.prism(offset(hallRing, -0.06), y0, yTop, PAL.ynCream, {
        top: PAL.podiumRoof,
        reach: 'always',
        collide: true,
        occlude: true,
      });

      for (let i = 0; i < hallRing.length; i++) {
        const a = hallRing[i],
          c = hallRing[(i + 1) % hallRing.length];
        const isCourtFace = facing(a, c, 0.95, 0.14, 0.7);
        coreFacade(b, a, c, y0, fh, {
          colonnade: isCourtFace,
          terracottaDeck: isCourtFace,
        });
      }

      // Long shallow standing-seam dark grey gable roof with deep warm timber-soffit eaves (yalenus-courtyard-01 & westcore-01!)
      const hallC: P2 = [
        o.c[0] + o.u[0] * 17.25 + v[0] * -1.7,
        o.c[1] + o.u[1] * 17.25 + v[1] * -1.7,
      ];
      pitchedRoof(b, hallC, o.u, 41.25, 15.1, yTop, 3.3, {
        overU: 2.0,
        overV: 2.8,
        hip: false,
        roofSurf: PAL.ynRoof,
        soffitSurf: PAL.ynSoffit,
        fasciaSurf: PAL.ynRoof,
        gableSurf: PAL.ynCream,
      });
      // Skylight louver grid patch centered on West Core roof (visible in yalenus-courtyard-01!)
      const skyC: P2 = [hallC[0] + o.u[0] * 4, hallC[1] + o.u[1] * 4];
      const skyRing = localRect(skyC, o.u, -8.5, 8.5, -4.5, 4.5);
      b.prism(skyRing, yTop + 2.85, yTop + 3.25, PAL.ynCanopyGlass, {
        top: PAL.ynCanopyGlass,
        reach: 'mid',
        collide: false,
        occlude: false,
      });

      // South Oculus Square Canopy Pavilion (u = -59..-24, v = -17..+16, yalenus-campus-01 & westcore-02!)
      const oculusC: P2 = [
        o.c[0] + o.u[0] * -41.5 + v[0] * -0.5,
        o.c[1] + o.u[1] * -41.5 + v[1] * -0.5,
      ];
      buildOculus(b, oculusC, o.u, 17.2, 16.5, 5.5, y0, yTop - 0.6);

      // Curved 2-storey link bridge/ramp sweeping between Oculus and West Core courtyard edge (yalenus-westcore-02!)
      const rampC: P2 = [
        o.c[0] + o.u[0] * -28.0 + v[0] * 6.5,
        o.c[1] + o.u[1] * -28.0 + v[1] * 6.5,
      ];
      const rampPts: P2[] = [];
      const rOuter = 12.0;
      const rInner = 8.4;
      for (let i = 0; i <= 10; i++) {
        const ang = -0.3 + (i / 10) * 1.45;
        rampPts.push([rampC[0] + Math.cos(ang) * rOuter, rampC[1] + Math.sin(ang) * rOuter]);
      }
      for (let i = 10; i >= 0; i--) {
        const ang = -0.3 + (i / 10) * 1.45;
        rampPts.push([rampC[0] + Math.cos(ang) * rInner, rampC[1] + Math.sin(ang) * rInner]);
      }
      const rampRing = clean(rampPts);
      b.prism(rampRing, y0 + fh - 0.45, y0 + fh + 0.15, PAL.ynPilaster, {
        top: PAL.ynTerracotta,
        bottom: PAL.ynCreamShade,
        reach: 'mid',
      });
      b.railing(rampPts.slice(0, 11), y0 + fh + 0.15, 1.05, PAL.railMetal, PAL.ynCanopyGlass);
    }

    // ── 2. East Core (w732229050) ───────────────────────────────────────────
    {
      const d = site.def('w732229050');
      const ring = clean(d.poly);
      const o = obb(ring);
      const v: P2 = [-o.u[1], o.u[0]];
      const g = groundRange(site, ring);
      // East Core sits along College Ave West (~11 m ASL on street side, dropping to ~6.5 m at courtyard);
      // ground level at street is ~10.8 m, with a concrete undercroft/retaining base down to courtyard level.
      const yStreet = Math.max(g.mid, g.max - 1.2);
      const fh = 3.55;
      const yTop = yStreet + 3 * fh; // 3 storeys above street (~21.4 m ASL, matching yalenus-facade-01 & courtyard-01!)

      // Two stepped shallow-gable roof pavilions along College Ave West (seen in yalenus-facade-01!)
      const wings: { u0: number; u1: number; v0: number; v1: number; ridgeBoost: number }[] = [
        // South Hall (Performance / Auditorium wing, u = -57..-4)
        { u0: -57.0, u1: -4.0, v0: -18.5, v1: 18.0, ridgeBoost: 0.5 },
        // North Hall (Library / Common wing, u = -4..+61)
        { u0: -4.0, u1: 61.0, v0: -13.5, v1: 10.5, ridgeBoost: 0.0 },
      ];

      // Full footprint retaining plinth down to courtyard level
      plinth(b, ring, g.min - 2.4, yStreet + 0.1);

      for (const w of wings) {
        const wr = localRect(o.c, o.u, w.u0, w.u1, w.v0, w.v1);
        b.prism(offset(wr, -0.06), yStreet, yTop + w.ridgeBoost, PAL.ynCream, {
          top: PAL.podiumRoof,
          reach: 'always',
          collide: true,
          occlude: true,
        });
        for (let i = 0; i < wr.length; i++) {
          const a = wr[i],
            c = wr[(i + 1) % wr.length];
          const isCourtFace = facing(a, c, -0.95, -0.14, 0.7);
          const isStreetFace = facing(a, c, 0.95, 0.14, 0.7);
          coreFacade(b, a, c, yStreet, fh, {
            canopyGlass: isCourtFace,
            streetSide: isStreetFace,
          });
        }
        const wc: P2 = [
          o.c[0] + o.u[0] * ((w.u0 + w.u1) / 2) + v[0] * ((w.v0 + w.v1) / 2),
          o.c[1] + o.u[1] * ((w.u0 + w.u1) / 2) + v[1] * ((w.v0 + w.v1) / 2),
        ];
        pitchedRoof(b, wc, o.u, (w.u1 - w.u0) / 2, (w.v1 - w.v0) / 2, yTop + w.ridgeBoost, 3.2, {
          overU: 1.8,
          overV: 2.6,
          hip: false,
          roofSurf: PAL.ynRoof,
          soffitSurf: PAL.ynSoffit,
          fasciaSurf: PAL.ynRoof,
          gableSurf: PAL.ynCream,
        });
      }

      // North & south flat-roofed 2-storey connector links at the ends of East Core
      for (const [u0, u1, v0, v1] of [
        [-77.0, -57.0, -15.5, 7.0],
        [61.0, 77.0, -10.1, 4.5],
      ] as const) {
        const lr = localRect(o.c, o.u, u0, u1, v0, v1);
        const lt = yStreet + 2 * fh;
        b.prism(lr, yStreet, lt, PAL.ynCream, { top: PAL.hedge, reach: 'always' });
        b.roof(lr, lt, 0.8, PAL.hedge, PAL.ynPilaster);
      }
    }

    // ── 3. Central Courtyard (between West Core & East Core, yalenus-courtyard-01 & westcore-01) ──
    {
      // Bio-pond water channel hugging West Core's east colonnade: 3 stepped shallow basins following the slope
      const basins: P2[][] = [
        [[-471.2, -1158], [-464.5, -1157], [-462.7, -1175], [-469.5, -1176]],
        [[-469.5, -1176], [-462.7, -1175], [-460.9, -1193], [-468.0, -1194]],
        [[-468.0, -1194], [-460.9, -1193], [-459.0, -1212], [-466.5, -1213]],
      ];
      for (const pts of basins) {
        const basin = clean(pts);
        const bg = groundRange(site, basin);
        const wy = bg.mid + 0.06;
        b.prism(offset(basin, 0.28), bg.min - 0.6, wy + 0.04, PAL.plinth, {
          top: PAL.concrete,
          reach: 'far',
          collide: false,
        });
        b.prism(basin, bg.min - 0.5, wy + 0.08, PAL.plinth, {
          top: PAL.ynWater,
          reach: 'far',
          collide: false,
        });
      }
      // Wetland reed/shrub planting bordering the pond (follows terrain naturally via undefined y)
      const reedEdge = clean([
        [-464.5, -1158],
        [-461.6, -1158],
        [-456.5, -1210],
        [-459.5, -1210],
      ]);
      b.planting(reedEdge, { size: 0.72, density: 1.3 });

      // Dark timber viewing deck beside the pond (seated flush on local ground, yalenus-westcore-01 bottom-left)
      const deck = clean([
        [-463.5, -1172],
        [-458.2, -1171.2],
        [-457.5, -1176.2],
        [-462.8, -1177.0],
      ]);
      const dg = groundRange(site, deck);
      b.prism(deck, dg.min - 0.4, dg.mid + 0.24, PAL.ynSoffitBeam, { top: PAL.ynSoffitBeam, reach: 'mid' });

      // Curved stepping-stone path winding across the lawn (yalenus-courtyard-01 & westcore-01)
      for (let i = 0; i < 24; i++) {
        const t = i / 23;
        const sx = -459.5 + Math.sin(t * Math.PI * 1.4) * 3.8 + t * 2.5;
        const sz = -1156 - t * 62;
        const gy = site.ground(sx, sz);
        b.box([sx, gy + 0.02, sz], [1.45, 0.1, 0.65], PAL.stepStone, { yaw: 0.15, reach: 'near' });
      }

      // Large retained heritage rain tree in the north courtyard (prominent in yalenus-courtyard-01 & campus-01)
      b.tree({ x: -454, z: -1208, radius: 10.5, species: 'raintree' });
      b.tree({ x: -458, z: -1152, radius: 6.5, species: 'broadleaf' });
    }

    // ── 4. Yale-NUS Low Blocks (Saga, Elm & Cendana wings + Dining/Performance Halls) ──
    // Halls with prominent dark-grey hipped roofs (visible in yalenus-campus-01 & yalenus-courtyard-01)
    buildLowBlock(b, site, 'w732229045', { floors: 3, fh: 3.7, roof: 'hip' }); // Elm/Saga Hall pavilion
    buildLowBlock(b, site, 'w732229037', { floors: 3, fh: 3.6, roof: 'hip' }); // Cendana Dining Hall pavilion

    // 3-storey residential low blocks with deep overhanging timber-soffit eaves & planted L3 loggias (yalenus-saga-01!)
    buildLowBlock(b, site, 'w732229047', { floors: 3, fh: 3.55, roof: 'pitched', loggia: true, baseY: 13.0 }); // East wing along Saga/Elm (foreground of yalenus-saga-01!)
    buildLowBlock(b, site, 'w732229046', { floors: 3, fh: 3.55, roof: 'pitched', loggia: true }); // Saga north-centre low wing
    buildLowBlock(b, site, 'w732229042', { floors: 3, fh: 3.55, roof: 'pitched', loggia: true }); // Saga west low wing
    buildLowBlock(b, site, 'w732229043', { floors: 3, fh: 3.55, roof: 'pitched', loggia: false }); // Elm west link wing
    buildLowBlock(b, site, 'w732229052', { floors: 3, fh: 3.55, roof: 'green', loggia: false }); // Cendana courtyard north link (planted roof deck in yalenus-courtyard-01!)
    buildLowBlock(b, site, 'w732229038', { floors: 2, fh: 3.65, roof: 'green', loggia: false, baseY: 13.0 }); // Flat-parapet connector between w732229047 and Saga East (yalenus-saga-01!)
    buildLowBlock(b, site, 'w732229039', { floors: 3, fh: 3.55, roof: 'pitched', loggia: false }); // Saga south bridge wing

    // 2-storey green-roofed low connectors
    buildLowBlock(b, site, 'w732229035', { floors: 2, fh: 3.6, roof: 'green' });
    buildLowBlock(b, site, 'w732229044', { floors: 2, fh: 3.6, roof: 'green' });
    buildLowBlock(b, site, 'w732229051', { floors: 2, fh: 3.6, roof: 'green' });
  },
});
