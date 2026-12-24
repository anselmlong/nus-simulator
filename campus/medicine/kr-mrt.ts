import { clean, defineBuilding, dist2, edgeNormal, lerp, offset, resample, surf, type P2 } from '../../bake/builder.ts';
import { groundRange, localRect, outwardEdge, PAL, slopedSlab, strut, wallBox, wallText } from './kit.ts';

/**
 * Kent Ridge MRT Station (CC24) — Exit A pavilion, stepped louvre canopy trellis toward Lower Kent
 * Ridge Rd, footpath canopy, and Exit B escalator enclosure on South Buona Vista Rd.
 *
 * Replaces landmark road w439837569 (Exit B covered escalator) so nothing is left undrawn.
 */
const CANOPY_TOP = surf('metal', '#b9bec2');
const CANOPY_SOFFIT = surf('render', '#d0d3d6');
const CANOPY_EDGE = surf('metal', '#585f66');
const RED_SOFFIT = PAL.mrtRed;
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
    'dossiers/medicine/krmrt-exit-a-01.jpg: Exit A steps, granite parapet wall, wide overhanging wing roof, angled white V-columns, hanging dark-teal MRT CC24 Kent Ridge A lightbox, directory totem',
    'dossiers/medicine/krmrt-exit-a-02.jpg: side ramp entrance, white-tiled retaining walls, glossy crimson-red interior soffit ceiling, glass balustrade + angled V-struts',
    'dossiers/medicine/krmrt-exit-a-03.jpg: W-profile angled white steel colonnade on low granite plinth with frameless glass windscreen, 6 granite steps with stainless handrails, red concourse interior',
    'dossiers/medicine/krmrt-02.jpg: single-slope standing-seam steel wing roof & paired V-column skeleton',
    'dossiers/medicine/nuh-main-01.jpg & nuh-main-02.jpg: Exit A ribbed silver roof, crimson shaft wall, stepped white-steel louvre canopy trellis along footpath, yellow-and-grey SMRT pylon',
    'old src/landmarks/central.ts & Land Transport Guru: Exit B (w167631174) 1-storey escalator enclosure (no lift) with covered escalator w439837569 facing bus stop 15139 footway',
    'OSM w1131873883, w173224989, w231917878, w167631174 footprints',
  ],
  guesses: [
    'Exit B (w167631174) exterior look (4.2 m granite walls, flat overhanging fascia, dark escalator mouth) — no exterior photo',
    'underground concourse depth past the open Exit A & Exit B stairwell mouths',
  ],
  build(b, site) {
    // =========================================================================
    // 1. EXIT A PAVILION (w1131873883)
    //    Front plaza edge faces NNW along [899.0, 244.3] -> [874.2, 255.1]
    // =========================================================================
    const exitA = clean(site.def('w1131873883').poly);
    const gA = groundRange(site, exitA);
    const y0 = 19.75; // plaza ground datum around Exit A
    const lowA = gA.min - 1.2;

    // Local frame on Exit A:
    // Front edge faces NNW along [899.0, 244.3] -> [874.2, 255.1]
    // Standing on the NNW plaza looking SSE into Exit A: pL = left (ENE), pR = right (WNW)
    const pL: P2 = [899.0, 244.3];
    const pR: P2 = [874.2, 255.1];
    const frontLen = dist2(pL, pR); // ~27.0 m
    const uX: P2 = [(pR[0] - pL[0]) / frontLen, (pR[1] - pL[1]) / frontLen]; // (-0.917, +0.399): left -> right
    const uZ: P2 = [uX[1], -uX[0]]; // (+0.399, +0.917): INTO the station footprint (SSE!)
    const cA: P2 = [lerp(pL[0], pR[0], 0.5) + uZ[0] * 8.0, lerp(pL[1], pR[1], 0.5) + uZ[1] * 8.0];
    const atA = (x: number, z: number): P2 => [cA[0] + uX[0] * x + uZ[0] * z, cA[1] + uX[1] * x + uZ[1] * z];

    // Paved forecourt apron + raised concourse landing (+0.95 m) + 6 walkable granite steps
    const deckH = 0.95;
    b.prism(exitA, lowA, y0 + 0.08, GRANITE, { top: PAL.paver, occlude: false });
    const landing = clean([atA(-7.2, -2.5), atA(7.2, -2.5), atA(7.2, 7.6), atA(-7.2, 7.6)]);
    b.prism(landing, y0, y0 + deckH, GRANITE, { top: PAL.paver, occlude: false });
    // Six light-grey granite steps climbing from the NNW plaza onto the raised deck (krmrt-exit-a-01.jpg)
    b.stairs(atA(0, -5.2), atA(0, -2.5), 7.6, y0 + 0.06, y0 + deckH, GRANITE);
    // Stainless handrails flanking & dividing the steps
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

    // Light-grey granite parapet retaining wall on the left (ENE) side of the steps (krmrt-exit-a-01.jpg)
    const leftWall = clean([atA(-10.5, -7.8), atA(-4.0, -7.8), atA(-4.0, -2.4), atA(-10.5, -2.4)]);
    b.prism(leftWall, y0, y0 + 1.35, GRANITE, { top: GRANITE, reach: 'mid' });
    // Low polished granite plinth on the right (WNW) side carrying the glass windscreen & V-columns (krmrt-exit-a-03.jpg)
    const rightPlinth = clean([atA(4.2, -5.5), atA(12.2, -5.5), atA(12.2, 7.2), atA(4.2, 7.2)]);
    b.prism(rightPlinth, y0, y0 + 0.55, GRANITE, { top: GRANITE, reach: 'mid' });
    // Frameless glass wind-screen panels along the right colonnade
    b.glazing([atA(5.2, -4.6), atA(5.2, 6.8)], {
      y0: y0 + 0.55,
      y1: y0 + 4.3,
      bay: 2.0,
      glass: PAL.glassClear,
      mullion: { width: 0.05, depth: 0.06, surface: PAL.signSilver },
      reach: 'mid',
      collide: false,
    });

    // Crimson-red interior escalator shaft / enclosure walls flanking the open concourse mouth (krmrt-exit-a-01..03.jpg, nuh-main-01.jpg)
    const leftShaft = clean([atA(-13.2, -2.0), atA(-6.2, -2.0), atA(-6.2, 8.2), atA(-13.2, 8.2)]);
    b.prism(leftShaft, y0, y0 + 4.5, RED_SOFFIT, { top: PAL.darkGrey, reach: 'always' });
    // Dark recessed interior concourse wall at the back (open walkable passage in front of it)
    const backWall = clean([atA(-6.4, 7.4), atA(6.4, 7.4), atA(6.4, 8.4), atA(-6.4, 8.4)]);
    b.prism(backWall, y0 + deckH, y0 + 4.4, PAL.glassDark, { reach: 'mid' });
    // Crimson-red accent wall strip inside the right back corner (visible in krmrt-exit-a-03.jpg)
    const backRed = clean([atA(-5.8, 6.9), atA(2.0, 6.9), atA(2.0, 7.4), atA(-5.8, 7.4)]);
    b.prism(backRed, y0 + deckH, y0 + 4.2, RED_SOFFIT, { reach: 'mid', collide: false });

    // Wide overhanging single-slope silver-grey metal wing-roof (higher on front plaza edge, sloping down toward back)
    const roofPts: [P2, P2, P2, P2] = [atA(-14.2, -9.2), atA(14.5, -9.2), atA(14.5, 9.2), atA(-14.2, 9.2)];
    const yFront = y0 + 5.75;
    const yBack = y0 + 4.45;
    slopedSlab(b, roofPts, [yFront, yFront, yBack, yBack], 0.42, CANOPY_TOP, CANOPY_SOFFIT, CANOPY_EDGE, 'always');
    // Glossy crimson-red ceiling soffit panel recessed over the central interior concourse bay (krmrt-exit-a-02 & 03.jpg)
    const redPts: [P2, P2, P2, P2] = [atA(-6.6, -4.0), atA(4.8, -4.0), atA(4.8, 7.2), atA(-6.6, 7.2)];
    slopedSlab(
      b,
      redPts,
      [yFront - 0.52, yFront - 0.52, yBack - 0.12, yBack - 0.12],
      0.14,
      RED_SOFFIT,
      RED_SOFFIT,
      PAL.darkGrey,
      'mid',
    );

    // Signature angled white V/W-profile steel columns along the WNW colonnade (krmrt-exit-a-01.jpg & 03.jpg)
    const colZ = [-4.2, -1.2, 1.8, 4.8, 7.4];
    const roofYAt = (z: number) => lerp(yFront, yBack, (z + 9.2) / 18.4) - 0.42;
    for (let i = 0; i < colZ.length - 1; i++) {
      const z0 = colZ[i];
      const z1 = colZ[i + 1];
      const zm = (z0 + z1) / 2;
      const pFoot = atA(5.4, zm);
      const pTop0 = atA(5.4, z0);
      const pTop1 = atA(5.4, z1);
      strut(b, [pFoot[0], y0 + 0.55, pFoot[1]], [pTop0[0], roofYAt(z0), pTop0[1]], 0.28, 0.28, PAL.whitePanel, 'far');
      strut(b, [pFoot[0], y0 + 0.55, pFoot[1]], [pTop1[0], roofYAt(z1), pTop1[1]], 0.28, 0.28, PAL.whitePanel, 'far');
    }
    // Outer angled V-pair supporting the cantilevered right wing near NUH drop-off (krmrt-exit-a-01.jpg far right)
    {
      const f = atA(11.0, -3.0);
      const t0 = atA(11.0, -6.2);
      const t1 = atA(11.0, 0.2);
      strut(b, [f[0], y0, f[1]], [t0[0], roofYAt(-6.2), t0[1]], 0.3, 0.3, PAL.whitePanel, 'far');
      strut(b, [f[0], y0, f[1]], [t1[0], roofYAt(0.2), t1[1]], 0.3, 0.3, PAL.whitePanel, 'far');
    }

    // Hanging dark-teal LTA lightbox: [SMRT] MRT | [CC24] Kent Ridge | [A] (krmrt-exit-a-01.jpg & 03.jpg)
    const signZ = -5.4;
    const signY = y0 + 3.65;
    // Order [signA, signB] so edgeNormal points OUTWARD toward the NNW plaza (-uZ)
    const [signA, signB] = outwardEdge(atA(-4.0, signZ), atA(4.0, signZ), -uZ[0], -uZ[1]);
    // Backing dark-teal lightbox (width 8.0 m)
    wallBox(b, signA, signB, 0, 8.0, signY, signY + 0.94, -0.1, 0.14, PAL.mrtTeal, 'far');
    // Silver outer frame lip (thickness >= 0.08 m so clean() never drops thin faces)
    wallBox(b, signA, signB, -0.06, 8.06, signY - 0.06, signY + 0.02, -0.12, 0.18, PAL.signSilver, 'mid');
    wallBox(b, signA, signB, -0.06, 8.06, signY + 0.92, signY + 1.0, -0.12, 0.18, PAL.signSilver, 'mid');
    // u along signA->signB goes right-to-left, so left = u=8.0, right = u=0
    // Yellow SMRT badge on left (fromLeft 0.25..1.45), orange CC24 pill (fromLeft 2.0..2.9), yellow A square on right (fromLeft 7.0..7.75)
    wallBox(b, signA, signB, 6.55, 7.75, signY + 0.2, signY + 0.74, 0.12, 0.21, PAL.mrtYellow, 'mid');
    wallBox(b, signA, signB, 5.1, 6.0, signY + 0.26, signY + 0.68, 0.12, 0.21, PAL.mrtOrange, 'mid');
    wallBox(b, signA, signB, 0.25, 1.0, signY + 0.12, signY + 0.82, 0.12, 0.21, PAL.mrtYellow, 'mid');
    // White Kent Ridge text + dark A
    wallText(b, signA, signB, 'Kent Ridge', {
      fromLeft: 3.15,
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
      out: 0.23,
      surface: PAL.signDark,
      reach: 'mid',
    });
    // Suspension rods up to canopy
    for (const sx of [-2.4, 2.4]) {
      const p = atA(sx, signZ);
      b.column(p[0], p[1], 0.04, signY + 0.95, roofYAt(signZ), PAL.darkGrey, 'near');
    }

    // Standing green-capped directory totem right of the steps (krmrt-exit-a-01.jpg)
    const tot = atA(4.4, -5.3);
    b.box([tot[0], y0 + 0.55, tot[1]], [0.9, 2.1, 0.18], PAL.whitePanel, {
      yaw: Math.atan2(uX[1], uX[0]),
      reach: 'near',
    });
    b.box([tot[0], y0 + 2.35, tot[1]], [0.92, 0.35, 0.2], surf('sign', '#2b7a4b'), {
      yaw: Math.atan2(uX[1], uX[0]),
      reach: 'near',
    });

    // =========================================================================
    // 2. STEPPED WHITE-STEEL LOUVRE CANOPY TRELLIS (w173224989, nuh-main-02.jpg)
    // =========================================================================
    const trellis = clean(site.def('w173224989').poly);
    // Run stepped white portal frames & ribbed louvre roof along the footpath from Exit A toward Lower Kent Ridge Rd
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
      b.prism(bayRing, segY, segY + 0.24, PAL.louvreGrey, {
        top: PAL.louvreGrey,
        bottom: PAL.soffitLight,
        reach: 'mid',
        collide: false,
      });
      // White-painted structural portal beam framing each stepped bay (clearly visible in nuh-main-02.jpg)
      const beam = localRect(mid, trU, -0.22, 0.22, -3.4, 3.4);
      b.prism(beam, segY + 0.15, segY + 0.72, PAL.whitePanel, { reach: 'mid', collide: false });
      for (const s of [-2.9, 2.9]) {
        const px = mid[0] + trN[0] * s;
        const pz = mid[1] + trN[1] * s;
        b.column(px, pz, 0.14, site.ground(px, pz) - 0.3, segY + 0.2, PAL.whitePanel, 'near');
      }
    }
    // Yellow-and-grey SMRT / LTA street pylon beside the stepped trellis (nuh-main-02.jpg far right)
    const pyX = 911.5;
    const pyZ = 224.0;
    const pyG = site.ground(pyX, pyZ);
    b.box([pyX, pyG, pyZ], [0.45, 5.2, 0.45], PAL.midGrey, { reach: 'mid' });
    b.box([pyX + 0.7, pyG + 4.3, pyZ], [1.9, 0.9, 0.32], PAL.darkGrey, { reach: 'mid' });
    b.box([pyX + 1.25, pyG + 4.45, pyZ], [0.65, 0.6, 0.36], PAL.mrtYellow, { reach: 'mid' });

    // =========================================================================
    // 3. LOWER KENT RIDGE RD FOOTPATH CANOPY (w231917878)
    // =========================================================================
    const can2 = clean(site.def('w231917878').poly);
    const gC2 = groundRange(site, can2);
    b.prism(can2, gC2.max + 3.2, gC2.max + 3.55, CANOPY_TOP, {
      bottom: CANOPY_SOFFIT,
      reach: 'mid',
      collide: false,
    });
    for (const p of resample(offset(can2, -0.6), 7.5, true)) {
      b.column(p[0], p[1], 0.13, site.ground(p[0], p[1]) - 0.3, gC2.max + 3.25, PAL.silver, 'near');
    }

    // =========================================================================
    // 4. EXIT B ESCALATOR ENCLOSURE ON SOUTH BUONA VISTA RD (w167631174 + w439837569)
    //    Ported from old src/landmarks/central.ts: 1-storey enclosure (not 16 m generic block)
    // =========================================================================
    const exitB = clean(site.def('w167631174').poly);
    const gB = groundRange(site, exitB);
    // Entrance faces the covered footway from bus stop 15139 at (931.3, 457.4)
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

    // Granite-clad single-storey escalator enclosure + overhanging white fascia canopy
    b.prism(exitB, gB.min - 2.0, bTop, GRANITE, { top: PAL.roofDeck, reach: 'always' });
    b.prism(offset(exitB, 0.55), bTop, bTop + 0.4, PAL.whitePanel, {
      bottom: CANOPY_SOFFIT,
      top: CANOPY_TOP,
      reach: 'always',
    });
    // Paved apron + dark escalator mouth + MRT CC24 Kent Ridge B sign
    const apron = localRect([ox + eN[0] * 1.2, oz + eN[1] * 1.2], eT, -3.4, 3.4, -1.2, 1.2);
    b.prism(apron, bDatum - 0.6, bDatum + 0.05, PAL.paver, { reach: 'mid', occlude: false });
    wallBox(b, e1, e2, tA - 2.5, tA + 2.5, bDatum, bDatum + 3.1, -0.05, 0.12, PAL.glassDark, 'mid');
    // Sign box
    wallBox(b, e1, e2, tA - 2.9, tA + 2.9, bDatum + 3.25, bDatum + 4.05, 0.05, 0.24, PAL.mrtTeal, 'far');
    wallBox(b, e1, e2, tA - 2.7, tA - 2.0, bDatum + 3.35, bDatum + 3.95, 0.2, 0.29, PAL.mrtYellow, 'mid');
    wallText(b, e1, e2, 'Kent Ridge', {
      fromLeft: eLen - tA - 1.2,
      y: bDatum + 3.5,
      height: 0.34,
      out: 0.28,
      surface: PAL.signWhite,
      reach: 'mid',
    });
    wallText(b, e1, e2, 'B', {
      fromLeft: eLen - tA + 2.15,
      y: bDatum + 3.45,
      height: 0.4,
      out: 0.3,
      surface: PAL.signDark,
      reach: 'mid',
    });
    // Minimal descending steps geometry inside Exit B mouth representing landmark road w439837569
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
