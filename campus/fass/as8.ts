import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  offset,
  resample,
  spline,
  surf,
  type P2,
  type Ring,
} from '../../bake/builder.ts';
import { groundRange, PAL, wallBox } from './kit.ts';

/**
 * AS8 — FASS Administration Building (w54583485, Architects 61, c. 2017).
 *
 * Updated from 2023 photos (.audit/realism/refs/as8/01.jpg–05.jpg):
 * - Grand SW amphitheatre steps (as8/01.jpg): ~24 m wide, ~5.5 m high broad light-grey concrete
 *   flight and terraced bench-seats (#B5B1AA) climbing from Arts Link into a shaded open hall
 *   under the building, supported by massive 1.2 m round white columns (~7.5 m spacing) under a
 *   smooth white soffit (#DAD6D0), framed by spreading raintrees & yellow-banded steel bollards.
 * - Basement car park entrance mouth at the far SW corner (as8/05.jpg): dark charcoal plinth
 *   (#4B4F58) with blue `Restricted Carpark - Staff Only` fascia sign, red fire hydrant boxes &
 *   orange-white barrier arms.
 * - Long north entrance drop-off canopy on Kent Ridge Crescent (as8/02.jpg, 03.jpg): ~28.5 m long
 *   cantilevered canopy with 1.8 m pale-green translucent glass walls (#7FA39B) above a white
 *   sloping/ribbed soffit on white posts, accessible concrete ramp, white vertical-picket rail,
 *   and warm beige inner wall with glass notice boards.
 * - Upper 6 floors (4.0 m floor-to-floor): deep blue-black reflective glass (#26344A) wrapped in
 *   tight slim horizontal dark grey-brown fins (#4A4648, 4 per floor), curved corners, and the
 *   carved double-height white sky terrace at L4–L5 with inner blue-teal glass bay (as8/04.jpg).
 * - North-east lawn with raised silver `AS8` lawn letters and young 7 m layered trees (as8/04.jpg).
 */

const ID = 'w54583485';
const L1 = 33.8;
const KERB: P2 = [-474, 33.4];
const ALONG: P2 = [0.933, -0.36];
const BACK: P2 = [0.36, 0.933];

const forecourt = (x: number, z: number) => {
  const kerb = 30.8 + (x + 478) * 0.07;
  const d = (x - KERB[0]) * BACK[0] + (z - KERB[1]) * BACK[1];
  return lerp(kerb, L1 - 0.05, Math.max(0, Math.min(1, d / 8)));
};

const APRON: Ring = [
  [-474.3, 33.1],
  [-460.2, 27.6],
  [-446.5, 22.0],
  [-440.0, 26.5],
  [-441.5, 43.5],
  [-460.5, 39.0],
  [-474.0, 35.7],
];

const C = {
  glassDeep: surf('glass', '#26344a'),
  finBrown: surf('metal', '#4a4648'),
  soffit: surf('render', '#dad6d0'),
  plinth: surf('concrete', '#4b4f58'),
  canopyGreen: surf('glass', '#7fa39b'),
  stepsGrey: surf('concrete', '#b5b1aa'),
  rampBeige: surf('render', '#c4b096'),
  carparkBlue: surf('sign', '#24529a'),
  hydrantRed: surf('paint', '#c02d28'),
  terraceTeal: surf('glass', '#5f8fcb'),
} as const;

export default defineBuilding({
  id: 'fass-as8',
  replaces: [ID],
  replacesRoads: ['w876473740'],
  sources: [
    '.audit/realism/refs/as8/01.jpg (2023): SW grand grey concrete amphitheatre steps & seats (~24 m wide), shaded open hall beneath with 1.2 m round white columns & smooth white soffit, raintrees, steel bollards with yellow bands',
    '.audit/realism/refs/as8/02.jpg, 03.jpg (2023): ~28.5 m long north entrance canopy with 1.8 m pale-green glass walls (#7FA39B), white ribbed soffit & posts, concrete ramp, picket rail, warm beige wall with notice boards',
    '.audit/realism/refs/as8/04.jpg (2023): NE view showing deep blue-black glass with dense slim horizontal dark grey-brown fins, carved L4-L5 white sky terrace with teal glazed inner bay, young 7 m layered trees & lawn `AS8` letters',
    '.audit/realism/refs/as8/05.jpg (2023): SW basement car park mouth in charcoal plinth with blue `Restricted Carpark - Staff Only / Maximum Height 2.2 m` fascia, red fire hydrant boxes, barrier posts',
    'Architects 61 project brief & OSM w54583485 footprint (79.3 x 56.9 m, 7 levels)',
  ],
  guesses: [
    'south courtyard elevation facing AS1 and far east elevation repeat the deep blue-black glass + dense horizontal fin cladding',
    'exact interior layout of the shaded open undercroft hall above the grand SW steps',
    'rooftop plant enclosure layout behind the louvred parapet',
  ],
  grades: [{ ring: APRON, y: forecourt, falloff: 2.5 }],
  paving: [APRON],
  clearTrees: [
    // Clear generic trees right on the grand SW steps & NE lawn so our placed raintrees and layered trees match as8/01 & 04
    [
      [-506, 22],
      [-430, 12],
      [-430, 48],
      [-504, 72],
    ],
  ],
  build(b, site) {
    const def = site.def(ID);
    const raw = clean(def.poly);
    const g = groundRange(site, raw);

    // Smooth curved NW Kent Ridge Crescent facade anchored to OSM E, S, W edges
    const nwArc = spline(
      [
        [-485.7, 33.9],
        [-474.0, 35.8],
        [-460.5, 39.2],
        [-445.0, 44.3],
        [-430.5, 49.8],
        [-418.4, 54.9],
      ],
      3,
    );
    const upperRing = clean([
      ...nwArc,
      [-423.4, 69.7],
      [-430.7, 90.7],
      [-489.8, 70.1],
      [-497.7, 67.1],
    ]);

    const yPlinthBase = g.min - 1.5;
    const yL1 = L1; // 33.8 m main foyer & undercroft terrace floor
    const yL2 = 40.0; // Underside of upper 6-floor slab (~6.2 m clear open hall above yL1!)
    const floorH = 4.0; // 6 upper floors at 4.0 m (as8/BRIEF.md): 40.0 -> 64.0 m (+1.3 m parapet = 65.3 m)
    const yL4 = yL2 + 2 * floorH; // 48.0 m: floor of carved L4–L5 white sky terrace
    const yL6 = yL2 + 4 * floorH; // 56.0 m: soffit above sky terrace
    const yRoof = yL2 + 6 * floorH; // 64.0 m
    const yParapet = yRoof + 1.3; // 65.3 m

    // --- 1. Grand SW amphitheatre steps, shaded open hall & SW basement car park mouth (as8/01.jpg, as8/05.jpg) ---
    // Inset interior lobby core so the entire west/SW frontage is a deep shaded open-air columned hall (as8/01.jpg!)
    const corePodium = offset(upperRing, -8.5);
    b.prism(corePodium, yPlinthBase, yL2, PAL.glassDark, { top: false });

    // West Arts Link face: wA (-497.7, 67.1) -> wB (-485.7, 33.9), L = 35.3 m
    const wA: P2 = [-497.7, 67.1];
    const wB: P2 = [-485.7, 33.9];
    const Lw = dist2(wA, wB);
    const wT: P2 = [(wB[0] - wA[0]) / Lw, (wB[1] - wA[1]) / Lw];
    const wN = edgeNormal(wA, wB); // points WSW toward Arts Link
    const wPt = (u: number, out: number): P2 => [wA[0] + wT[0] * u + wN[0] * out, wA[1] + wT[1] * u + wN[1] * out];

    // Open shaded hall floor deck at yL1 (33.8 m) extending under the west overhang
    const hallFloor = clean([wPt(9.5, -9.0), wPt(Lw - 0.5, -9.0), wPt(Lw - 0.5, 0.2), wPt(9.5, 0.2)]);
    b.prism(hallFloor, yPlinthBase, yL1, C.plinth, { top: C.stepsGrey, reach: 'always' });

    // Broad ~22 m wide light-grey concrete grand amphitheatre steps & tiered bench-seats (u = 10.5..30.0, clear of Kent Ridge Crescent w738258065!)
    const gStepFoot = site.ground(wPt(20.0, 4.0)[0], wPt(20.0, 4.0)[1]); // ~29.8 m
    // Central walkable grand staircase + flanking broad stepped seating terraces (7 tiered blocks)
    b.stairs(wPt(20.0, 4.2), wPt(20.0, 0.2), 12.0, gStepFoot, yL1, C.stepsGrey);
    // Flanking terraced concrete seating blocks on both sides of the central flight (as8/01.jpg)
    const nTiers = 7;
    for (let k = 0; k < nTiers; k++) {
      const frac = k / nTiers;
      const yTop = lerp(gStepFoot + 0.55, yL1, (k + 1) / nTiers);
      const outFront = lerp(4.4, 0.3, frac);
      // South-side & north-side stepped bench blocks
      wallBox(b, wA, wB, 10.0, 14.0, gStepFoot - 0.8, yTop, -0.2, outFront, C.stepsGrey, 'far', true);
      wallBox(b, wA, wB, 26.0, 30.0, gStepFoot - 0.8, yTop, -0.2, outFront, C.stepsGrey, 'far', true);
    }
    // Sleek steel handrails bisecting the grand steps & guarding the top flanking edges (as8/01.jpg)
    for (const uRail of [14.0, 20.0, 26.0]) {
      b.railing([wPt(uRail, 4.0), wPt(uRail, 0.2)], gStepFoot + 1.5, 0.95, PAL.steelGalv, null, false);
    }
    b.railing([wPt(9.8, 0.15), wPt(14.0, 0.15)], yL1, 1.05, PAL.steelGalv, null, false);
    // Brushed steel bollards with yellow bands lining the foot of the grand steps (clear of road)
    for (let u = 11.0; u <= 29.0; u += 3.6) {
      const [bx, bz] = wPt(u, 4.7);
      const by = site.ground(bx, bz);
      b.column(bx, bz, 0.1, by - 0.2, by + 0.98, PAL.steelGalv, 'near');
      b.column(bx, bz, 0.105, by + 0.74, by + 0.85, PAL.bollardYellow, 'near');
    }

    // Massive smooth round white 1.2 m diameter columns (~7.5 m apart) supporting the smooth white soffit (as8/01.jpg!)
    for (const [u, d] of [
      [11.5, -1.6],
      [19.2, -1.6],
      [27.0, -1.6],
      [33.8, -1.6],
      [19.2, -7.2],
      [27.0, -7.2],
    ] as const) {
      const [px, pz] = wPt(u, d);
      b.column(px, pz, 0.58, yL1 - 0.4, yL2 + 0.05, PAL.piloWhite, 'always');
    }

    // Basement car park mouth at the far SW corner (u = 0..9.8, as8/05.jpg!): dark charcoal plinth + blue height fascia + red hydrants
    const gCp = site.ground(wPt(4.8, 1.0)[0], wPt(4.8, 1.0)[1]);
    // Charcoal concrete surround piers & overhead lintel framing the dark car park portal
    wallBox(b, wA, wB, -0.2, 2.0, yPlinthBase, yL1 + 0.35, -3.5, 0.6, C.plinth, 'always', true);
    wallBox(b, wA, wB, 8.2, 10.0, yPlinthBase, yL1 + 0.35, -3.5, 0.6, C.plinth, 'always', true);
    wallBox(b, wA, wB, -0.2, 10.0, gCp + 2.85, yL1 + 0.35, -3.5, 0.6, C.plinth, 'always', true);
    // Dark recessed car park opening
    wallBox(b, wA, wB, 2.0, 8.2, yPlinthBase, gCp + 2.85, -3.4, -2.5, PAL.glassDark, 'far', false);
    // Iconic blue fascia sign `Restricted Carpark - Staff Only / Maximum Height 2.2 m` across the portal lintel (as8/05.jpg)
    wallBox(b, wA, wB, 1.4, 8.8, gCp + 2.95, gCp + 3.8, 0.56, 0.68, C.carparkBlue, 'far', false);
    wallBox(b, wA, wB, 1.4, 8.8, gCp + 2.9, gCp + 2.98, 0.58, 0.7, PAL.bollardYellow, 'mid', false);
    // Two red fire hydrant boxes on the left charcoal pier (as8/05.jpg bottom-left)
    wallBox(b, wA, wB, 0.4, 1.45, gCp + 0.4, gCp + 1.35, 0.58, 0.72, C.hydrantRed, 'near', false);
    // Orange barrier post & red-white boom arm inside the mouth
    const [bpX, bpZ] = wPt(7.6, -0.2);
    b.box([bpX, gCp, bpZ], [0.28, 1.15, 0.28], PAL.bollardYellow, { reach: 'near' });
    b.railing([wPt(0.2, 0.35), wPt(9.8, 0.35)], yL1 + 0.35, 1.1, PAL.steelGalv, null, false);

    // --- 2. Level 1 NW foyer & 28.5 m LONG north entrance glass-walled canopy on Kent Ridge Crescent (as8/02.jpg, 03.jpg, 04.jpg) ---
    // White podium enclosure on east/south rear (keeping west/SW hall completely open)
    const eastPodium = clean([
      [-460.5, 42.0],
      [-418.4, 54.9],
      [-423.4, 69.7],
      [-430.7, 90.7],
      [-476.0, 74.0],
    ]);
    b.prism(eastPodium, yPlinthBase, yL2, PAL.whiteWall, { top: false, bottom: false, reach: 'always' });

    // Long ~28.5 m north entrance canopy running beside Kent Ridge Crescent (as8/02.jpg!)
    const at = (u: number, v: number): P2 => [
      KERB[0] + ALONG[0] * u + BACK[0] * v,
      KERB[1] + ALONG[1] * u + BACK[1] * v,
    ];
    const canLen = 28.5;
    const canDepth = 5.4;
    const canOuter = clean([at(0, 0), at(canLen, 0), at(canLen, canDepth), at(0, canDepth)]);
    const yCanBot = yL1 + 3.2;
    const yCanTop = yCanBot + 2.15; // 1.8 m high pale-green glass fascia band (#7FA39B) between slim white frames!

    // White soffit deck & top cap (collide: false!)
    b.prism(canOuter, yCanBot, yCanBot + 0.22, PAL.whiteWall, { bottom: C.soffit, reach: 'always', collide: false });
    b.prism(canOuter, yCanTop - 0.18, yCanTop, PAL.whiteWall, { top: PAL.roofDeck, bottom: C.soffit, reach: 'far', collide: false });
    // Ribbed underside transverse beams visible under the sloping white soffit (as8/02.jpg!)
    for (let u = 2.0; u < canLen - 1.0; u += 2.6) {
      const rib = clean([at(u - 0.1, 0.2), at(u + 0.1, 0.2), at(u + 0.1, canDepth - 0.2), at(u - 0.1, canDepth - 0.2)]);
      b.prism(rib, yCanBot - 0.18, yCanBot + 0.02, C.soffit, { reach: 'mid', collide: false, bottom: C.soffit, occlude: false });
    }
    // Translucent pale-green glass fascia walls (1.8 m high) wrapping both long sides of the 28.5 m canopy (as8/02.jpg!)
    for (const v of [0.06, canDepth - 0.06]) {
      b.glazing(v < 1 ? [at(canLen - 0.2, v), at(0.2, v)] : [at(0.2, v), at(canLen - 0.2, v)], {
        y0: yCanBot + 0.22,
        y1: yCanTop - 0.18,
        bay: 1.8,
        glass: C.canopyGreen,
        mullion: { width: 0.06, depth: 0.08, surface: PAL.metalLight },
        reach: 'always',
        collide: false,
      });
    }
    // Slender white square support posts spaced along the 28.5 m canopy (as8/02.jpg)
    const canYaw = Math.atan2(ALONG[1], ALONG[0]);
    for (const [u, v] of [
      [0.4, 0.35],
      [6.8, 0.35],
      [13.4, 0.35],
      [20.2, 0.35],
      [27.8, 0.35],
      [27.8, canDepth - 0.4],
      [13.4, canDepth - 0.4],
    ] as const) {
      const p = at(u, v);
      const gp = site.ground(p[0], p[1]);
      b.box([p[0], gp - 0.5, p[1]], [0.34, yCanBot - gp + 0.6, 0.34], PAL.whiteWall, { yaw: canYaw, reach: 'always' });
    }
    // Accessible concrete ramp, dark charcoal ramp plinth, white picket rail & warm beige notice-board wall under canopy (as8/02.jpg!)
    const rampWall = clean([at(2.5, 2.9), at(22.0, 2.9), at(22.0, 3.4), at(2.5, 3.4)]);
    b.prism(rampWall, yPlinthBase, yL1 + 1.35, C.rampBeige, { reach: 'mid', collide: false, occlude: false });
    // Glass notice-board panels mounted on the warm beige wall (as8/02.jpg left)
    for (const u of [5.5, 11.5]) {
      const p = at(u, 2.84);
      b.box([p[0], yL1 - 0.6, p[1]], [2.2, 1.25, 0.08], PAL.glassClear, { yaw: canYaw, reach: 'near' });
    }
    // White vertical-picket railing guarding the ramp along the kerb side
    b.railing([at(3.0, 2.1), at(18.5, 2.1)], yL1 - 1.1, 1.05, PAL.whiteWall, null, false);
    // Brushed steel bollards with yellow bands tucked inside the north drop-off canopy edge (clear of Kent Ridge Crescent)
    for (let u = 2.0; u <= 27.0; u += 2.7) {
      const [bx, bz] = at(u, 0.45);
      const by = site.ground(bx, bz);
      b.column(bx, bz, 0.1, by - 0.2, by + 0.98, PAL.steelGalv, 'near');
      b.column(bx, bz, 0.105, by + 0.74, by + 0.85, PAL.bollardYellow, 'near');
    }

    // --- 3. Upper 6 floors (L2..L7): deep blue-black glass (#26344A) + dense horizontal dark grey-brown fins (#4A4648) ---
    // Smooth overhanging white soffit slab at L2 (yL2 = 40.0 m, clearly visible above the grand steps in as8/01.jpg!)
    b.prism(offset(upperRing, 0.25), yL2 - 0.45, yL2 + 0.05, PAL.whiteWall, {
      bottom: C.soffit,
      reach: 'always',
      collide: false,
    });

    // Carved double-height L4–L5 white open-air sky terrace on the west-NW curve (as8/04.jpg right)
    const cutStart = 1;
    const cutEnd = 5;
    const recessDepth = 5.4;
    const recessedNw: P2[] = nwArc.map((p, i) => {
      if (i < cutStart || i > cutEnd) return p;
      const prev = nwArc[Math.max(0, i - 1)];
      const next = nwArc[Math.min(nwArc.length - 1, i + 1)];
      const n = edgeNormal(prev, next);
      return [p[0] - n[0] * recessDepth, p[1] - n[1] * recessDepth];
    });
    const l45Ring = clean([
      ...nwArc.slice(0, cutStart + 1),
      ...recessedNw.slice(cutStart, cutEnd + 1),
      ...nwArc.slice(cutEnd),
      [-423.4, 69.7],
      [-430.7, 90.7],
      [-489.8, 70.1],
      [-497.7, 67.1],
    ]);

    const cladCurtain = (ring: Ring, y0: number, y1: number, skipSegment?: (a: P2, b: P2) => boolean) => {
      b.prism(offset(ring, -0.35), y0, y1, C.glassDeep, { top: false, bottom: false, reach: 'always' });
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const c = ring[(i + 1) % ring.length];
        if (skipSegment && skipSegment(a, c)) continue;
        b.glazing([a, c], {
          y0,
          y1,
          bay: 1.8,
          glass: C.glassDeep,
          mullion: { width: 0.06, depth: 0.08, surface: C.finBrown },
          reach: 'always',
        });
      }
      // Dense horizontal dark grey-brown sunshade fins (#4A4648, 4 per floor = ~1.0 m vertical pitch, collide: false!)
      const nFins = Math.max(2, Math.round((y1 - y0) / 1.0));
      for (let k = 0; k <= nFins; k++) {
        const fy = lerp(y0 + 0.12, y1 - 0.12, k / nFins);
        const isSlab = k % 4 === 0;
        const thick = isSlab ? 0.22 : 0.09;
        const depth = isSlab ? 0.42 : 0.34;
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i];
          const c = ring[(i + 1) % ring.length];
          if (skipSegment && skipSegment(a, c)) continue;
          wallBox(b, a, c, 0, dist2(a, c), fy, fy + thick, 0.04, 0.04 + depth, C.finBrown, isSlab ? 'far' : 'near', false);
        }
      }
    };

    cladCurtain(upperRing, yL2, yL4);

    const terracePts = recessedNw.slice(cutStart, cutEnd + 1);
    const isTerraceEdge = (a: P2, c: P2) => {
      const onCut = (p: P2) =>
        terracePts.some((q) => dist2(p, q) < 0.25) ||
        dist2(p, nwArc[cutStart]) < 0.25 ||
        dist2(p, nwArc[cutEnd]) < 0.25;
      const bothInCut = onCut(a) && onCut(c);
      if (!bothInCut) return false;
      const isOuterJoin =
        (dist2(a, nwArc[cutStart]) < 0.25 && dist2(c, nwArc[cutStart - 1]) < 0.25) ||
        (dist2(c, nwArc[cutStart]) < 0.25 && dist2(a, nwArc[cutStart - 1]) < 0.25) ||
        (dist2(a, nwArc[cutEnd]) < 0.25 && dist2(c, nwArc[cutEnd + 1]) < 0.25) ||
        (dist2(c, nwArc[cutEnd]) < 0.25 && dist2(a, nwArc[cutEnd + 1]) < 0.25);
      return !isOuterJoin;
    };
    cladCurtain(l45Ring, yL4, yL6, isTerraceEdge);

    // Carved double-height white sky terrace floor, soffit, walls, inner teal-glazed bay & round white columns (as8/04.jpg!)
    const terraceRing = clean([...nwArc.slice(cutStart, cutEnd + 1), ...terracePts.slice().reverse()]);
    b.prism(terraceRing, yL4, yL4 + 0.08, PAL.whiteWall, {
      top: PAL.paverGrey,
      bottom: C.soffit,
      reach: 'always',
      collide: false,
    });
    b.prism(terraceRing, yL6 - 0.35, yL6, PAL.whiteWall, {
      top: false,
      bottom: PAL.whiteWall,
      reach: 'always',
      collide: false,
    });
    for (let i = 0; i < terracePts.length - 1; i++) {
      const a = terracePts[i];
      const c = terracePts[i + 1];
      wallBox(b, a, c, 0, dist2(a, c), yL4, yL6, -0.4, 0.2, PAL.whiteWall, 'always', false);
    }
    // Translucent blue-teal glazed inner bay occupying the east half of L4 inside the terrace (as8/04.jpg!)
    const tealBayPts = offset(terracePts.slice(2), 1.8);
    b.glazing(tealBayPts, {
      y0: yL4 + 0.1,
      y1: yL4 + floorH - 0.15,
      bay: 1.6,
      glass: C.terraceTeal,
      mullion: { width: 0.06, depth: 0.08, surface: PAL.metalLight },
      reach: 'far',
      collide: false,
    });
    for (const [pOut, pIn] of [
      [nwArc[cutStart], recessedNw[cutStart]],
      [recessedNw[cutEnd], nwArc[cutEnd]],
    ] as const) {
      wallBox(b, pOut, pIn, 0, dist2(pOut, pIn), yL4, yL6, -0.35, 0.35, PAL.whiteWall, 'always', false);
    }
    const terraceEdge = nwArc.slice(cutStart, cutEnd + 1);
    for (const p of resample(terraceEdge, 7.5, false)) {
      b.column(p[0], p[1], 0.28, yL4, yL6, PAL.piloWhite, 'far');
    }
    b.railing(terraceEdge, yL4 + 0.08, 1.15, PAL.metalLight, PAL.glassBalustrade, false);

    cladCurtain(upperRing, yL6, yRoof);

    // --- 4. Roof & dark continuous louvred parapet ---
    b.roof(upperRing, yRoof, yParapet - yRoof, PAL.roofDeck, C.finBrown);
    for (let i = 0; i < upperRing.length; i++) {
      const a = upperRing[i];
      const c = upperRing[(i + 1) % upperRing.length];
      wallBox(b, a, c, 0, dist2(a, c), yRoof, yParapet, 0.02, 0.24, PAL.louvreDark, 'far', false);
    }
    b.roofPlant(offset(upperRing, -3), yRoof, PAL.louvreGrey);

    // --- 5. Lawn `AS8` raised silver letters & iconic trees (as8/01.jpg, as8/04.jpg) ---
    // Raised silver-grey `AS8` freestanding letters nestled on the north-east lawn (as8/04.jpg bottom-center)
    const signX = -436.0;
    const signZ = 36.2;
    const gSign = site.ground(signX, signZ);
    b.text('AS8', {
      at: [signX, gSign + 0.15, signZ],
      along: [-ALONG[0], -ALONG[1]],
      height: 1.25,
      surface: PAL.metalLight,
      font: 'helvetiker_bold',
      depth: 0.18,
      spacing: 1.25,
      reach: 'far',
    });
    // Old wide raintrees flanking the grand SW steps (as8/01.jpg left & right!)
    b.tree({ x: -498.5, z: 39.5, radius: 6.8, species: 'raintree' });
    b.tree({ x: -502.0, z: 59.0, radius: 6.5, species: 'raintree' });
    // Group of young layered trees (7 m) standing along the NE lawn behind the `AS8` letters (as8/04.jpg!)
    for (const [tx, tz, r] of [
      [-433.5, 41.5, 3.2],
      [-427.5, 44.0, 3.4],
      [-421.0, 46.5, 3.2],
      [-439.5, 39.5, 2.8],
    ] as const) {
      b.tree({ x: tx, z: tz, radius: r, species: 'ornamental' });
    }
  },
});
