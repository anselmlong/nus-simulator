import { clean, defineBuilding, dist2, edgeNormal, lerp, offset, resample, surf, type P2 } from '../../bake/builder.ts';
import { Plane } from '../parts.ts';
import { groundRange, localRect, outwardEdge, PAL, slopedSlab, strut, wallBox, wallText } from './kit.ts';

/**
 * Kent Ridge MRT Station (CC24) — Exit A pavilion, stepped louvre canopy trellis toward Lower Kent
 * Ridge Rd, Lower Kent Ridge Rd bus stop & footpath canopy, and Exit B escalator enclosure on
 * South Buona Vista Rd.
 *
 * Calibrated against realism refs kent-ridge-mrt/01..06.jpg:
 * - Clean brushed silver-grey wing canopy soffit with recessed glossy crimson-red inner bay soffit
 *   (#A3231F) and round downlights.
 * - Full W/V-profile slim light-grey steel legs (#B9BABB) along both the glass windscreen plinth
 *   and outer wing.
 * - Left side dark charcoal panel wall with deep royal-blue graphic mural under a ribbed silver
 *   lean-to roof + long smooth grey concrete parapet (#C2C1BE) flanking the 6 walkable granite steps.
 * - Complete dark-teal LTA hanging lightbox (#1E4B57): yellow MRT pill, orange `CC24` pill, white
 *   `Kent Ridge`, and yellow `A` square.
 * - Stepped light-grey louvre canopies climbing to the Lower Kent Ridge Rd bus stop (flat dark-rim
 *   roof on slanted steel legs, steel benches, orange-black chevron bollards).
 */
const CANOPY_TOP = surf('metal', '#b9bec2');
const CANOPY_SOFFIT = surf('render', '#eef0f2');
const CANOPY_EDGE = surf('metal', '#6e767e');
const STEEL_LEG = surf('metal', '#b9babb');
const RED_SOFFIT = surf('paint', '#a3231f');
const PARAPET = surf('concrete', '#c2c1be');
const DARK_WALL = surf('metal', '#2c3035');
const MURAL_BLUE = surf('paint', '#1e3c72');
const MURAL_ACCENT = surf('paint', '#3a68a8');
const SIGN_TEAL = surf('sign', '#1e4b57');
const GRANITE = PAL.granite;

export default defineBuilding({
  id: 'medicine-kr-mrt',
  replaces: ['w1131873883', 'w173224989', 'w231917878', 'w167631174'],
  replacesRoads: [
    'w439837569',
    'w1561302518',
    'w1561302510',
    'w1561302512',
    'w1561302513',
    'w1561302515',
    'w1561302516',
    'w1561302517',
    'w174886375',
    'w1561302526',
  ],
  sources: [
    'realism refs kent-ridge-mrt/01.jpg, 02.jpg, 03.jpg, 04.jpg: Exit A clean silver wing roof soffit & glossy red inner concourse soffit, slim light-grey V/W steel columns along glass windscreen & outer wing, dark-grey left wall with blue mural under ribbed lean-to canopy, smooth light-grey concrete step parapet, 6 walkable granite steps with stainless handrails, complete dark-teal hanging lightbox (MRT | CC24 | Kent Ridge | A), clipped hedge & bamboo palms',
    'realism refs kent-ridge-mrt/05.jpg, 06.jpg (2022): stepped light-grey steel louvre canopies climbing along path to Lower Kent Ridge Rd bus stop (flat dark-rimmed roof on slanted steel legs, CC24 Kent Ridge fascia, steel benches, orange-black chevron bollards)',
    'Land Transport Guru & OSM w167631174 + w439837569: Exit B 1-storey escalator enclosure facing bus stop 15139 footway',
    'OSM w1131873883, w173224989, w231917878, w167631174 footprints',
  ],
  guesses: [
    'Exit B (w167631174) exterior look (4.3 m granite walls, flat overhanging fascia, dark escalator mouth) — no exterior photo',
    'underground concourse & platform interior past the open Exit A & Exit B stairwell mouths',
  ],
  build(b, site) {
    // =========================================================================
    // 1. EXIT A PAVILION (w1131873883)
    // =========================================================================
    const exitA = clean(site.def('w1131873883').poly);
    const gA = groundRange(site, exitA);
    const y0 = 19.75;
    const lowA = gA.min - 1.2;

    // Standing on NNW plaza looking SSE into Exit A: pL = left (ENE), pR = right (WNW)
    const pL: P2 = [899.0, 244.3];
    const pR: P2 = [874.2, 255.1];
    const frontLen = dist2(pL, pR);
    const uX: P2 = [(pR[0] - pL[0]) / frontLen, (pR[1] - pL[1]) / frontLen];
    const uZ: P2 = [uX[1], -uX[0]];
    const cA: P2 = [lerp(pL[0], pR[0], 0.5) + uZ[0] * 8.0, lerp(pL[1], pR[1], 0.5) + uZ[1] * 8.0];
    const atA = (x: number, z: number): P2 => [cA[0] + uX[0] * x + uZ[0] * z, cA[1] + uX[1] * x + uZ[1] * z];

    // Walkable paved forecourt apron + raised concourse landing (+0.95 m) + 6 granite steps
    const deckH = 0.95;
    b.prism(exitA, lowA, y0 + 0.08, GRANITE, { top: PAL.paver, occlude: false });
    const landing = clean([atA(-7.2, -2.5), atA(7.2, -2.5), atA(7.2, 7.6), atA(-7.2, 7.6)]);
    b.prism(landing, y0, y0 + deckH, GRANITE, { top: PAL.paver, occlude: false });
    b.stairs(atA(0, -5.2), atA(0, -2.5), 7.6, y0 + 0.06, y0 + deckH, GRANITE);
    for (const sx of [-3.7, 0, 3.7]) {
      strut(
        b,
        [atA(sx, -5.2)[0], y0 + 0.95, atA(sx, -5.2)[1]],
        [atA(sx, -2.5)[0], y0 + deckH + 0.9, atA(sx, -2.5)[1]],
        0.05,
        0.05,
        PAL.signSilver,
        'near',
      );
    }

    // Smooth light-grey granite/concrete parapet retaining wall along left (ENE) side of steps (01.jpg)
    const leftParapet = clean([atA(-10.5, -8.2), atA(-4.0, -8.2), atA(-4.0, -2.4), atA(-10.5, -2.4)]);
    b.prism(leftParapet, y0, y0 + 1.32, PARAPET, { top: PARAPET, reach: 'mid' });

    // Low polished granite plinth on right (WNW) side carrying glass windscreen & W/V-columns (01.jpg, 03.jpg)
    const rightPlinth = clean([atA(4.2, -5.8), atA(12.2, -5.8), atA(12.2, 7.2), atA(4.2, 7.2)]);
    b.prism(rightPlinth, y0, y0 + 0.55, PARAPET, { top: PARAPET, reach: 'mid' });
    b.glazing([atA(5.2, -4.8), atA(5.2, 6.8)], {
      y0: y0 + 0.55,
      y1: y0 + 4.3,
      bay: 2.0,
      glass: PAL.glassClear,
      mullion: { width: 0.05, depth: 0.06, surface: PAL.signSilver },
      reach: 'mid',
      collide: false,
    });

    // Left (ENE) side enclosure wall: DARK charcoal-grey panel wall with deep royal-blue graphic mural (01.jpg!)
    // (NOT flat red beside the steps — only the far-left stairwell trim and interior concourse back are red!)
    const leftEnclosure = clean([atA(-13.4, -2.0), atA(-6.2, -2.0), atA(-6.2, 8.2), atA(-13.4, 8.2)]);
    b.prism(leftEnclosure, y0, y0 + 4.5, DARK_WALL, { top: PAL.darkGrey, reach: 'always' });
    // Deep royal-blue graphic mural mounted on the front NNW face of the dark left enclosure wall (01.jpg)
    const [murA, murB] = outwardEdge(atA(-11.4, -2.0), atA(-6.4, -2.0), -uZ[0], -uZ[1]);
    wallBox(b, murA, murB, 0.3, dist2(murA, murB) - 0.3, y0 + 1.35, y0 + 3.65, 0.04, 0.14, MURAL_BLUE, 'mid', false);
    wallBox(b, murA, murB, 1.0, dist2(murA, murB) - 1.2, y0 + 2.2, y0 + 3.25, 0.12, 0.18, MURAL_ACCENT, 'near', false);
    // Red far-left stairwell flank edge (01.jpg far left edge)
    const farLeftRed = clean([atA(-14.2, -2.4), atA(-13.4, -2.4), atA(-13.4, 5.5), atA(-14.2, 5.5)]);
    b.prism(farLeftRed, y0, y0 + 3.9, RED_SOFFIT, { top: PAL.darkGrey, reach: 'mid', collide: false });

    // Ribbed lean-to canopy roof sheltering the left dark mural wall & ramp apron (01.jpg left!)
    const leanPts: [P2, P2, P2, P2] = [atA(-14.5, -7.8), atA(-5.8, -7.8), atA(-5.8, -1.8), atA(-14.5, -1.8)];
    slopedSlab(
      b,
      leanPts,
      [y0 + 3.35, y0 + 3.35, y0 + 4.25, y0 + 4.25],
      0.22,
      CANOPY_TOP,
      CANOPY_SOFFIT,
      CANOPY_EDGE,
      'mid',
    );

    // Dark recessed interior concourse back wall & crimson interior back accent wall (03.jpg)
    const backWall = clean([atA(-6.4, 7.4), atA(6.4, 7.4), atA(6.4, 8.4), atA(-6.4, 8.4)]);
    b.prism(backWall, y0 + deckH, y0 + 4.4, PAL.glassDark, { reach: 'mid' });
    const backRed = clean([atA(-5.8, 6.9), atA(2.4, 6.9), atA(2.4, 7.4), atA(-5.8, 7.4)]);
    b.prism(backRed, y0 + deckH, y0 + 4.2, RED_SOFFIT, { reach: 'mid', collide: false });

    // Wide overhanging single-slope brushed silver metal wing-roof (clean bright silver soffit, 01.jpg & 03.jpg)
    const roofPts: [P2, P2, P2, P2] = [atA(-14.2, -9.2), atA(14.5, -9.2), atA(14.5, 9.2), atA(-14.2, 9.2)];
    const yFront = y0 + 5.75;
    const yBack = y0 + 4.45;
    slopedSlab(b, roofPts, [yFront, yFront, yBack, yBack], 0.42, CANOPY_TOP, CANOPY_SOFFIT, CANOPY_EDGE, 'always');
    // Glossy crimson-red recessed inner ceiling soffit bay over central concourse (02.jpg, 03.jpg)
    const redPts: [P2, P2, P2, P2] = [atA(-6.6, -4.4), atA(4.8, -4.4), atA(4.8, 7.2), atA(-6.6, 7.2)];
    slopedSlab(
      b,
      redPts,
      [yFront - 0.54, yFront - 0.54, yBack - 0.16, yBack - 0.16],
      0.16,
      RED_SOFFIT,
      RED_SOFFIT,
      PAL.darkGrey,
      'mid',
    );

    // Slim light-grey W/V-profile steel columns along BOTH the glass windscreen plinth AND outer right wing (01.jpg, 03.jpg)
    const colZ = [-5.0, -2.0, 1.0, 4.0, 7.0];
    const roofYAt = (z: number) => lerp(yFront, yBack, (z + 9.2) / 18.4) - 0.42;
    for (let i = 0; i < colZ.length - 1; i++) {
      const z0 = colZ[i];
      const z1 = colZ[i + 1];
      const zm = (z0 + z1) / 2;
      const pFoot = atA(5.35, zm);
      const pTop0 = atA(5.35, z0);
      const pTop1 = atA(5.35, z1);
      strut(b, [pFoot[0], y0 + 0.55, pFoot[1]], [pTop0[0], roofYAt(z0), pTop0[1]], 0.22, 0.24, STEEL_LEG, 'far');
      strut(b, [pFoot[0], y0 + 0.55, pFoot[1]], [pTop1[0], roofYAt(z1), pTop1[1]], 0.22, 0.24, STEEL_LEG, 'far');
    }
    // Outer V/W steel column pairs supporting the cantilevered right wing toward NUH drop-off (01.jpg far right)
    for (const zMid of [-3.6, 2.2]) {
      const f = atA(10.8, zMid);
      const t0 = atA(10.8, zMid - 2.6);
      const t1 = atA(10.8, zMid + 2.6);
      strut(b, [f[0], y0, f[1]], [t0[0], roofYAt(zMid - 2.6), t0[1]], 0.24, 0.26, STEEL_LEG, 'far');
      strut(b, [f[0], y0, f[1]], [t1[0], roofYAt(zMid + 2.6), t1[1]], 0.24, 0.26, STEEL_LEG, 'far');
    }

    // Complete hanging dark-teal LTA lightbox: [MRT] | [CC24] Kent Ridge | [A] (01.jpg, 02.jpg, 03.jpg)
    const signZ = -5.4;
    const signY = y0 + 3.65;
    const [signA, signB] = outwardEdge(atA(-4.0, signZ), atA(4.0, signZ), -uZ[0], -uZ[1]);
    wallBox(b, signA, signB, 0, 8.0, signY, signY + 0.94, -0.1, 0.14, SIGN_TEAL, 'far', false);
    wallBox(b, signA, signB, -0.06, 8.06, signY - 0.06, signY + 0.02, -0.12, 0.18, PAL.signSilver, 'mid', false);
    wallBox(b, signA, signB, -0.06, 8.06, signY + 0.92, signY + 1.0, -0.12, 0.18, PAL.signSilver, 'mid', false);
    // Yellow MRT pill (left), orange CC24 pill (left-center), yellow A square (right)
    wallBox(b, signA, signB, 6.5, 7.75, signY + 0.2, signY + 0.74, 0.12, 0.21, PAL.mrtYellow, 'mid', false);
    wallBox(b, signA, signB, 5.0, 6.05, signY + 0.24, signY + 0.7, 0.12, 0.21, PAL.mrtOrange, 'mid', false);
    wallBox(b, signA, signB, 0.22, 1.02, signY + 0.12, signY + 0.82, 0.12, 0.21, PAL.mrtYellow, 'mid', false);
    wallText(b, signA, signB, 'MRT', {
      fromLeft: 0.42,
      y: signY + 0.36,
      height: 0.22,
      out: 0.24,
      surface: PAL.signDark,
      reach: 'near',
    });
    wallText(b, signA, signB, 'CC24', {
      fromLeft: 2.08,
      y: signY + 0.35,
      height: 0.23,
      out: 0.24,
      surface: PAL.signDark,
      reach: 'mid',
    });
    wallText(b, signA, signB, 'Kent Ridge', {
      fromLeft: 3.18,
      y: signY + 0.3,
      height: 0.34,
      out: 0.2,
      surface: PAL.signWhite,
      reach: 'mid',
    });
    wallText(b, signA, signB, 'A', {
      fromLeft: 7.22,
      y: signY + 0.24,
      height: 0.42,
      out: 0.24,
      surface: PAL.signDark,
      reach: 'mid',
    });
    for (const sx of [-2.4, 2.4]) {
      const p = atA(sx, signZ);
      b.column(p[0], p[1], 0.04, signY + 0.95, roofYAt(signZ), PAL.darkGrey, 'near');
    }

    // Standing green-capped directory totem right of steps (01.jpg, 03.jpg)
    const tot = atA(4.4, -5.3);
    b.box([tot[0], y0 + 0.55, tot[1]], [0.9, 2.1, 0.18], PAL.whitePanel, {
      yaw: Math.atan2(uX[1], uX[0]),
      reach: 'near',
    });
    b.box([tot[0], y0 + 2.35, tot[1]], [0.92, 0.35, 0.2], surf('sign', '#2b7a4b'), {
      yaw: Math.atan2(uX[1], uX[0]),
      reach: 'near',
    });

    // Clipped yellow-green hedges & bamboo palms beside the ramp & forecourt (01.jpg, 02.jpg)
    for (const [hx, hz, r, sp] of [
      [atA(11.8, -7.2)[0], atA(11.8, -7.2)[1], 1.4, 'shrub'],
      [atA(13.2, -5.5)[0], atA(13.2, -5.5)[1], 1.6, 'shrub'],
      [atA(-13.0, -9.5)[0], atA(-13.0, -9.5)[1], 1.8, 'palm'],
    ] as const) {
      b.trees.push({ x: hx, z: hz, radius: r, species: sp });
    }

    // =========================================================================
    // 2. STEPPED LIGHT-STEEL LOUVRE CANOPY TRELLIS (w173224989, 05.jpg)
    // =========================================================================
    const trStart: P2 = [910.0, 249.0];
    const trEnd: P2 = [883.0, 194.0];
    const trLen = dist2(trStart, trEnd);
    const trU: P2 = [(trEnd[0] - trStart[0]) / trLen, (trEnd[1] - trStart[1]) / trLen];
    const trN: P2 = [-trU[1], trU[0]];
    const trSteps = 9;
    for (let i = 0; i < trSteps; i++) {
      const t0 = i / trSteps;
      const t1 = (i + 1) / trSteps;
      const mid: P2 = [lerp(trStart[0], trEnd[0], (t0 + t1) / 2), lerp(trStart[1], trEnd[1], (t0 + t1) / 2)];
      const segY = site.ground(mid[0], mid[1]) + 3.4 + (i % 2 === 0 ? 0.25 : 0);
      const bayRing = localRect(mid, trU, -trLen / (2 * trSteps) - 0.2, trLen / (2 * trSteps) + 0.2, -3.2, 3.2);
      b.prism(bayRing, segY, segY + 0.24, CANOPY_TOP, {
        top: CANOPY_TOP,
        bottom: CANOPY_SOFFIT,
        reach: 'mid',
        collide: false,
      });
      const beam = localRect(mid, trU, -0.22, 0.22, -3.4, 3.4);
      b.prism(beam, segY + 0.15, segY + 0.68, PAL.whitePanel, { reach: 'mid', collide: false });
      for (const s of [-2.9, 2.9]) {
        const px = mid[0] + trN[0] * s;
        const pz = mid[1] + trN[1] * s;
        b.column(px, pz, 0.14, site.ground(px, pz) - 0.3, segY + 0.2, STEEL_LEG, 'near');
      }
    }
    // Yellow-and-grey SMRT / LTA street pylon beside the stepped trellis
    const pyX = 911.5;
    const pyZ = 224.0;
    const pyG = site.ground(pyX, pyZ);
    b.box([pyX, pyG, pyZ], [0.45, 5.2, 0.45], PAL.midGrey, { reach: 'mid' });
    b.box([pyX + 0.7, pyG + 4.3, pyZ], [1.9, 0.9, 0.32], PAL.darkGrey, { reach: 'mid', collide: false });
    b.box([pyX + 1.25, pyG + 4.45, pyZ], [0.65, 0.6, 0.36], PAL.mrtYellow, { reach: 'mid', collide: false });

    // =========================================================================
    // 3. LOWER KENT RIDGE RD BUS STOP & FOOTPATH CANOPY (w231917878, 05.jpg, 06.jpg)
    // =========================================================================
    const can2 = clean(site.def('w231917878').poly);
    const gC2 = groundRange(site, can2);
    const busRoofY = gC2.max + 3.25;
    b.prism(can2, busRoofY, busRoofY + 0.34, CANOPY_EDGE, {
      top: CANOPY_TOP,
      bottom: CANOPY_SOFFIT,
      reach: 'mid',
      collide: false,
    });
    // Slanted light-grey steel legs, steel benches, and orange-black chevron bollards along bus stop edge (05.jpg, 06.jpg)
    const canPts = resample(offset(can2, -0.7), 7.5, true);
    for (let i = 0; i < canPts.length; i++) {
      const p = canPts[i];
      const pg = site.ground(p[0], p[1]);
      // Slightly slanted steel leg for realistic bus-stop silhouette
      strut(b, [p[0], pg - 0.3, p[1]], [p[0] + 0.22, busRoofY + 0.05, p[1] + 0.12], 0.16, 0.16, STEEL_LEG, 'near');
    }
    // Bus stop roadside fascia sign (`CC24 Kent Ridge`) & kerb bollards along the w231917878 shelter edge, clear of Lower Kent Ridge Rd (05.jpg)
    const bsA: P2 = [934.0, 211.5];
    const bsB: P2 = [923.5, 197.5];
    const bsPl = new Plane(bsB, bsA);
    const bsY = site.ground(928.8, 204.5);
    bsPl.bar(b, 1.0, 9.0, busRoofY - 0.65, busRoofY - 0.1, 0.05, 0.22, PAL.darkGrey, 'mid');
    for (let k = 0; k < 4; k++) {
      const bx = lerp(bsA[0], bsB[0], (k + 0.5) / 4);
      const bz = lerp(bsA[1], bsB[1], (k + 0.5) / 4);
      const bg = site.ground(bx, bz);
      b.column(bx, bz, 0.09, bg - 0.1, bg + 0.92, STEEL_LEG, 'near');
      b.column(bx, bz, 0.1, bg + 0.62, bg + 0.82, PAL.mrtOrange, 'near');
    }
    // Steel bus-stop bench under canopy
    b.box([930.5, bsY + 0.42, 202.5], [3.6, 0.08, 0.52], STEEL_LEG, { yaw: 0.92, reach: 'near', collide: false });

    // =========================================================================
    // 4. EXIT B ESCALATOR ENCLOSURE ON SOUTH BUONA VISTA RD (w167631174 + w439837569)
    // =========================================================================
    const exitB = clean(site.def('w167631174').poly);
    const gB = groundRange(site, exitB);
    const ax = 931.3;
    const az = 457.4;
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < exitB.length; i++) {
      const a = exitB[i];
      const c = exitB[(i + 1) % exitB.length];
      const dx = c[0] - a[0];
      const dz = c[1] - a[1];
      const t = Math.max(0, Math.min(1, ((ax - a[0]) * dx + (az - a[1]) * dz) / (dx * dx + dz * dz)));
      const d = Math.hypot(a[0] + dx * t - ax, a[1] + dz * t - az);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    const e1 = exitB[best];
    const e2 = exitB[(best + 1) % exitB.length];
    const eLen = dist2(e1, e2);
    const eT: P2 = [(e2[0] - e1[0]) / eLen, (e2[1] - e1[1]) / eLen];
    const eN = edgeNormal(e1, e2);
    const tA = Math.max(3.5, Math.min(eLen - 3.5, (ax - e1[0]) * eT[0] + (az - e1[1]) * eT[1]));
    const ox = e1[0] + eT[0] * tA;
    const oz = e1[1] + eT[1] * tA;
    const bDatum = site.ground(ox + eN[0] * 1.5, oz + eN[1] * 1.5) + 0.12;
    const bTop = bDatum + 4.3;

    b.prism(exitB, gB.min - 2.0, bTop, GRANITE, { top: PAL.roofDeck, reach: 'always' });
    b.prism(offset(exitB, 0.55), bTop, bTop + 0.4, PAL.whitePanel, {
      bottom: CANOPY_SOFFIT,
      top: CANOPY_TOP,
      reach: 'always',
      collide: false,
    });
    const apron = localRect([ox + eN[0] * 1.2, oz + eN[1] * 1.2], eT, -3.4, 3.4, -1.2, 1.2);
    b.prism(apron, bDatum - 0.6, bDatum + 0.05, PAL.paver, { reach: 'mid', occlude: false });
    wallBox(b, e1, e2, tA - 2.5, tA + 2.5, bDatum, bDatum + 3.1, -0.05, 0.12, PAL.glassDark, 'mid', false);
    wallBox(b, e1, e2, tA - 3.1, tA + 3.1, bDatum + 3.25, bDatum + 4.05, 0.05, 0.24, SIGN_TEAL, 'far', false);
    wallBox(b, e1, e2, tA - 2.9, tA - 2.2, bDatum + 3.35, bDatum + 3.95, 0.2, 0.29, PAL.mrtYellow, 'mid', false);
    wallBox(b, e1, e2, tA + 1.5, tA + 2.3, bDatum + 3.4, bDatum + 3.9, 0.2, 0.29, PAL.mrtOrange, 'mid', false);
    wallText(b, e1, e2, 'CC24', {
      fromLeft: eLen - tA - 2.2,
      y: bDatum + 3.53,
      height: 0.22,
      out: 0.31,
      surface: PAL.signDark,
      reach: 'near',
    });
    wallText(b, e1, e2, 'Kent Ridge', {
      fromLeft: eLen - tA - 1.15,
      y: bDatum + 3.5,
      height: 0.33,
      out: 0.28,
      surface: PAL.signWhite,
      reach: 'mid',
    });
    wallText(b, e1, e2, 'B', {
      fromLeft: eLen - tA + 2.35,
      y: bDatum + 3.45,
      height: 0.4,
      out: 0.31,
      surface: PAL.signDark,
      reach: 'mid',
    });
    // Walkable descending steps inside Exit B mouth representing landmark road w439837569
    b.stairs(
      [ox - eN[0] * 2.2, oz - eN[1] * 2.2],
      [ox + eN[0] * 0.5, oz + eN[1] * 0.5],
      2.8,
      bDatum - 0.8,
      bDatum + 0.05,
      GRANITE,
    );
  },
});
