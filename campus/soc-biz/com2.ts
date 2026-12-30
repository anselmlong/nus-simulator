import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  type FacadeRecipe,
  type P2,
  type Surface,
} from '../../bake/builder.ts';
import { partition, type Gap } from '../rooms/kit.ts';
import { wall as bays } from '../central/kit.ts';
import { com2Hall, DOORS, FLOOR } from './com2-hall.ts';
import { barrelRoof, groundRange, PAL, sunshadeBand, wallBox, wallText } from './kit.ts';

/**
 * COM2 (w54619699, 15 Computing Drive) — 155 m linear School of Computing block.
 *
 * Synthesizes:
 * - com2-01.jpg, com2-02.jpg, com2-03.jpg, com2-05.jpg (2006-2010): 4-storey pinkish-beige concrete
 *   column-and-slab rhythm (~7.5 m structural bays), dark-tinted ribbon windows topped by 4-blade
 *   horizontal white/silver aluminium sunshade louvres, prominent 2-storey white ACP entrance portal
 *   over an open ground-floor breezeway, pale blue-grey sign fascia with white raised `COMPUTING / COM2`,
 *   sleek curved bullnose cantilevered white-steel-and-glass entrance canopy, shallow curved light-grey
 *   metal roof behind a dark-grey eaves fascia, and red-brick drop-off apron with circular granite inlay.
 * - biz/biz-old-blocks-01.jpg (2023): south end wing repainted off-white with dark slate-grey horizontal
 *   metal sunshade louvres, corridor railings, red fire-hydrant mains, and galvanized exterior escape stair.
 */

const ID = 'w54619699';

export default defineBuilding({
  id: 'soc-com2',
  replaces: [ID],
  sources: [
    'dossiers/soc/com2-01.jpg: 2010 main entrance portal (`COMPUTING COM2`), 4-blade horizontal aluminium louvres, pinkish-beige concrete frame, curved roof',
    'dossiers/soc/com2-02.jpg: oblique portal & structural bay rhythm',
    'dossiers/soc/com2-03.jpg: bullnose cantilevered entrance canopy, open ground breezeway, red-brick drop-off apron with circular grey stone medallion',
    'dossiers/soc/com2-05.jpg: wide Computing Drive elevation, bus shelter & covered walkway',
    'dossiers/biz/biz-old-blocks-01.jpg: 2023 south wing with dark slate-grey louvres, red fire-hydrant mains & exterior galvanized steel stair',
    'bba.nus.edu.sg NUS BIZ School Self Guided Walking Tour 2025 (PDF, copyright NUS, looked at only) pages 6-7: Cool Spot, its sign, racks and photo wall, mosaic pillars, LT16 and LT17 signs, steel rails, breeze-block vents, brown doors, gold ceiling with square lights',
    'comp.nus.edu.sg/about/venues COM2 Level 1 floor plan (public page, copyright NUS, looked at only): drop-off passage, labs on the road side, corridor, the two back doors each of LT16 and LT17',
    'orcatalks.wordpress.com 2020 photo of the hall (copyright, looked at only): ceiling and vents',
    'OSM 2026-12-28: shop n11210351494, entrances n5936531500 and n1345143358, indoor ways w1284584571, w1203478212, w1203478213, w1429049936',
    'OSM w54619699 footprint (155.6 m long, 4 storeys / 16.8 m)',
  ],
  guesses: [
    'the plan of the Level 1 hall between its mapped doors, footway, shop and steps, and which way the counter and signs of Cool Spot face',
    'the flight down to the LT17 doors drops 2.1 m, scaled from the door heads seen below the upper rail on page 7 of the walking tour',
    'the brown doors in the hall are drawn shut: nothing shows what is behind them',
    'east rear courtyard elevation facing COM3 repeats the west structural frame & horizontal louvre rhythm',
    'north main west wing retains warm pinkish-beige render & light louvres from 2010 while south wing shows 2023 darker louvres',
    'shallow curved metal roof spans both the north entrance wing and the long south academic bar',
  ],
  paving: [
    // Red-brick drop-off apron in front of COM2 portal (com2-03.jpg)
    clean([
      [-283.5, 274.0],
      [-270.0, 241.5],
      [-282.0, 236.5],
      [-295.5, 269.0],
    ]),
  ],
  // The ground under the building climbs through the passage floor without this.
  grades: [
    { ring: clean([[-279.4, 271.5], [-273.5, 257.2], [-268, 243.5], [-263.5, 236], [-255.5, 230.5], [-248, 239], [-247.8, 250.5], [-258.8, 283], [-257.5, 296], [-274, 305], [-280, 287]]), y: 26.0, falloff: 3 },
    { ring: clean([[-272.0, 302.5], [-255.3, 294.7], [-237.7, 332.6], [-254.4, 340.4]]), y: 23.85, falloff: 1.5 },
  ],
  clearTrees: [
    // Keep the immediate drop-off apron in front of the COM2 portal unobstructed for the camera
    clean([
      [-285.0, 276.0],
      [-270.0, 242.0],
      [-288.0, 235.0],
      [-300.0, 269.0],
    ]),
  ],
  build(b, site) {
    const def = site.def(ID);
    const fp = clean(def.poly);
    const g = groundRange(site, fp);

    // Main entrance on Computing Drive (edge [12]->[13]) sits at g = 26.1-26.2 m; south end drops to 19.8 m.
    const yBase = g.min - 2.0; // 17.8 m
    const yEntry = 26.1; // Computing Drive ground datum at COM2 portal
    const floorH = 4.15;
    const yTop = yEntry + 4 * floorH; // 42.7 m (4 full storeys above Computing Drive = 16.6 m)
    const parapet = 0.85;

    // --- 1. Main 4-storey body + downhill south lower plinth ---
    // Below yEntry (south wing slope down to 19.8 m): solid off-white/beige sub-basement level
    const plinthRecipe: FacadeRecipe = {
      kind: 'punched',
      wall: PAL.com2Beige,
      glass: PAL.glassDark,
      bay: 6.8,
      open: 0.45,
      sill: 1.0,
      head: 2.8,
      reveal: 0.35,
      fins: { every: 1, depth: 0.35, width: 0.65, surface: PAL.com2Beige },
    };

    // 4 main academic storeys with bold projecting vertical structural piers (~7.4 m pitch) & recessed ribbon windows
    const northRecipe: FacadeRecipe = {
      kind: 'ribbon',
      wall: PAL.com2Beige,
      glass: PAL.glassDark,
      spandrel: PAL.com2Beige,
      bay: 1.85,
      sill: 1.05,
      head: 2.85,
      reveal: 0.48,
      fins: { every: 4, depth: 0.55, width: 0.68, surface: PAL.com2Beige },
      ledge: { depth: 0.4, thick: 0.22, at: 0.0, surface: PAL.com2Beige },
      mullion: { width: 0.06, depth: 0.08, surface: PAL.metalDark },
    };
    const southRecipe: FacadeRecipe = {
      ...northRecipe,
      wall: PAL.whiteWall,
      spandrel: PAL.whiteWall,
      fins: { every: 4, depth: 0.55, width: 0.68, surface: PAL.whiteWall },
      ledge: { depth: 0.4, thick: 0.22, at: 0.0, surface: PAL.whiteWall },
    };

    const recipe = (a: P2, c: P2) => ((a[1] + c[1]) / 2 > 315 ? southRecipe : northRecipe);
    // Level 1 is hollow: the hall in com2-hall.ts stands behind these walls.
    const flip = (gaps: Gap[]) => gaps.map((g) => ({ ...g, from: dist2(fp[11], fp[12]) - g.to, to: dist2(fp[11], fp[12]) - g.from })).reverse();
    const doors: Record<number, Gap[]> = { 5: DOORS.terraceWall, 11: flip(DOORS.theatres), 12: DOORS.roadWall, 13: DOORS.northCorner };
    const front = (i: number, gaps: Gap[], floor: number, draw: (p: P2, q: P2) => void, top: number, wall: Surface) => {
      const [a, c] = [fp[i], fp[(i + 1) % fp.length]],
        L = dist2(a, c),
        at = (s: number): P2 => [lerp(a[0], c[0], s / L), lerp(a[1], c[1], s / L)];
      let s = 0;
      for (const g of [...gaps, { from: L, to: L } as Gap]) {
        if (g.from - s > 0.05) draw(at(s), at(g.from));
        if (g.head) partition(b, at(g.from), at(g.to), floor + g.head, top, wall, { shift: -1 });
        s = g.to;
      }
    };
    fp.forEach((a, i) => {
      const r = recipe(a, fp[(i + 1) % fp.length]);
      front(i, i === 11 ? flip(DOORS.theatres.slice(1)) : [], FLOOR, (p, q) => bays(b, p, q, yBase, 2, (yEntry - yBase) / 2, yEntry, plinthRecipe), yEntry, PAL.com2Beige);
      front(i, doors[i] ?? [], FLOOR, (p, q) => bays(b, p, q, yEntry, 1, floorH, yEntry + floorH, r), yEntry + floorH, PAL.com2Beige);
    });
    com2Hall(b);
    b.storeys(fp, { y0: yEntry + floorH, floors: 3, floorH, parapet }, recipe);

    // Dark-grey recessed roof eaves fascia band under the curved metal roof (com2-01.jpg)
    b.roof(fp, yTop, parapet, PAL.roofDeck, PAL.metalDark);

    const uMid = 32.6; // Second bay from the north corner: com2-01, 02, 03 and 05, and the official Level 1 plan
    const pHalf = 5.6; // Total portal width ~11.2 m
    // --- 2. 4-blade horizontal aluminium sunshade louvres across main facades (com2-01.jpg, biz-old-blocks-01.jpg) ---
    for (let i = 0; i < fp.length; i++) {
      const a = fp[i];
      const c = fp[(i + 1) % fp.length];
      const L = dist2(a, c);
      if (L < 14) continue;
      const mz = (a[1] + c[1]) / 2;
      const isSouth = mz > 315;
      const louvreSurf = isSouth ? PAL.com2LouvreDark : PAL.com2LouvreWhite;
      // Add 4-blade louvre bands on Levels 2, 3, and 4
      for (let fl = 1; fl < 4; fl++) {
        const yLouvre0 = yEntry + fl * floorH + 2.65;
        const yLouvre1 = yLouvre0 + 0.88;
        // Skip portal opening zone on the main west entrance edge [12]->[13]
        const isPortalEdge = i === 12;
        if (isPortalEdge && fl === 1) {
          sunshadeBand(b, a, c, 1.0, uMid - pHalf - 0.6, yLouvre0, yLouvre1, { out: 0.45, depth: 0.16, slats: 4, surface: louvreSurf, reach: 'mid' });
        } else {
          sunshadeBand(b, a, c, 1.0, L - 1.0, yLouvre0, yLouvre1, { out: 0.45, depth: 0.16, slats: 4, surface: louvreSurf, reach: 'mid' });
        }
      }
      // Level 4 open-corridor cream wall & white steel railings on left bays of entrance face (com2-01.jpg)
      if (i === 12) {
        wallBox(b, a, c, 15.0, L - 0.8, yEntry + 3 * floorH + 0.1, yEntry + 4 * floorH - 0.2, -0.45, -0.22, PAL.com2Beige, 'mid');
        const t: P2 = [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
        const n = edgeNormal(a, c);
        const rA: P2 = [a[0] + t[0] * 15 + n[0] * 0.25, a[1] + t[1] * 15 + n[1] * 0.25];
        const rB: P2 = [a[0] + t[0] * (L - 1) + n[0] * 0.25, a[1] + t[1] * (L - 1) + n[1] * 0.25];
        b.railing([rA, rB], yEntry + 3 * floorH + 0.1, 1.05, PAL.com2WhitePanel, null, false);
      }
    }

    // --- 3. Prominent 2-storey White ACP Entrance Portal & Curved Bullnose Canopy (com2-01.jpg, com2-03.jpg) ---
    // Located along main Computing Drive facade edge [12]->[13]: (-281.8, 281.9) -> (-267.2, 246.6), L = 38.2 m.
    const eA = fp[12];
    const eB = fp[13];
    const eL = dist2(eA, eB);
    const eT: P2 = [(eB[0] - eA[0]) / eL, (eB[1] - eA[1]) / eL];
    const eN = edgeNormal(eA, eB); // points WNW toward Computing Drive (-0.92, -0.38)

    const pierW = 1.65;
    const yPortalTop = yEntry + 8.4; // 2 storeys tall
    const ySignBot = yEntry + 6.1;

    // Two white ACP side portal piers projecting 2.2 m out from facade
    wallBox(b, eA, eB, uMid - pHalf, uMid - pHalf + pierW, yEntry - 0.6, yPortalTop, 0.0, 2.2, PAL.com2WhitePanel, 'always', true);
    wallBox(b, eA, eB, uMid + pHalf - pierW, uMid + pHalf, yEntry - 0.6, yPortalTop, 0.0, 2.2, PAL.com2WhitePanel, 'always', true);
    // Horizontal panel joint lines on the white ACP piers
    for (let k = 1; k <= 5; k++) {
      const jy = yEntry + k * 1.45;
      wallBox(b, eA, eB, uMid - pHalf - 0.02, uMid - pHalf + pierW + 0.02, jy, jy + 0.06, 2.18, 2.24, PAL.metalMid, 'near');
      wallBox(b, eA, eB, uMid + pHalf - pierW - 0.02, uMid + pHalf + 0.02, jy, jy + 0.06, 2.18, 2.24, PAL.metalMid, 'near');
    }

    // Pale blue-grey sign backing fascia spanning between the white piers at the top of the portal (com2-01.jpg)
    wallBox(b, eA, eB, uMid - pHalf + pierW, uMid + pHalf - pierW, ySignBot, yPortalTop - 0.35, 0.0, 2.15, PAL.com2SignFascia, 'always');
    // Top white parapet cap across entire portal
    wallBox(b, eA, eB, uMid - pHalf - 0.08, uMid + pHalf + 0.08, yPortalTop - 0.35, yPortalTop + 0.12, -0.05, 2.3, PAL.com2WhitePanel, 'always');

    // White raised uppercase lettering `COMPUTING` / `COM2` centered cleanly on the pale blue-grey sign fascia (com2-01.jpg)
    const uLeftEdge = eL - (uMid + pHalf - pierW); // distance from eB to left edge of sign fascia
    wallText(b, eA, eB, 'COMPUTING', {
      fromLeft: uLeftEdge + 1.05,
      y: ySignBot + 1.25,
      height: 0.44,
      out: 2.22,
      surface: PAL.signWhite,
      font: 'helvetiker_bold',
      reach: 'far',
    });
    wallText(b, eA, eB, 'COM2', {
      fromLeft: uLeftEdge + 2.45,
      y: ySignBot + 0.5,
      height: 0.44,
      out: 2.22,
      surface: PAL.signWhite,
      font: 'helvetiker_bold',
      reach: 'far',
    });

    // Sleek cantilevered bullnose white-steel-and-glass entrance canopy jutting 3.6 m past portal (com2-01.jpg, com2-03.jpg)
    const yCanopy = yEntry + 4.45;
    const cHalf = pHalf - pierW + 0.65;
    // Translucent glass deck framed by curved bullnose white steel front & side tubes
    wallBox(b, eA, eB, uMid - cHalf, uMid + cHalf, yCanopy + 0.06, yCanopy + 0.18, 1.5, 5.2, PAL.glassClear, 'mid');
    // Thick rounded white bullnose front lip & side fascia beams
    wallBox(b, eA, eB, uMid - cHalf - 0.1, uMid + cHalf + 0.1, yCanopy - 0.12, yCanopy + 0.34, 5.1, 5.65, PAL.com2WhitePanel, 'always');
    wallBox(b, eA, eB, uMid - cHalf - 0.1, uMid - cHalf + 0.22, yCanopy - 0.08, yCanopy + 0.28, 1.5, 5.4, PAL.com2WhitePanel, 'mid');
    wallBox(b, eA, eB, uMid + cHalf - 0.22, uMid + cHalf + 0.1, yCanopy - 0.08, yCanopy + 0.28, 1.5, 5.4, PAL.com2WhitePanel, 'mid');
    // Transverse glazing rafters under the canopy
    for (let k = 0; k < 6; k++) {
      const ru = lerp(uMid - cHalf + 0.4, uMid + cHalf - 0.4, k / 5);
      wallBox(b, eA, eB, ru - 0.06, ru + 0.06, yCanopy - 0.06, yCanopy + 0.1, 1.5, 5.2, PAL.com2WhitePanel, 'near');
    }

    // --- 4. Shallow Curved Light-Grey Metal Roof along the main COM2 bars (com2-01.jpg, com2-05.jpg) ---
    // North entrance bar aligned with edge [12]->[13]
    const nC: P2 = [
      (eA[0] + eB[0]) / 2 - eN[0] * 9.5,
      (eA[1] + eB[1]) / 2 - eN[1] * 9.5,
    ];
    barrelRoof(b, nC, eT, -eL * 0.48, eL * 0.48, 9.8, yTop + parapet, 1.6, PAL.metalLight, PAL.metalDark, 8, 'always');

    // Long south academic bar aligned with edge [11]->[12] (-240.7, 370.3) -> (-281.8, 281.9)
    const sA = fp[11];
    const sB = fp[12];
    const sL = dist2(sA, sB);
    const sT: P2 = [(sB[0] - sA[0]) / sL, (sB[1] - sA[1]) / sL];
    const sN = edgeNormal(sA, sB);
    const sC: P2 = [
      (sA[0] + sB[0]) / 2 - sN[0] * 9.2,
      (sA[1] + sB[1]) / 2 - sN[1] * 9.2,
    ];
    barrelRoof(b, sC, sT, -sL * 0.48, sL * 0.48, 9.4, yTop + parapet, 1.55, PAL.metalLight, PAL.metalDark, 8, 'always');

    // --- 5. South-end exterior galvanized steel escape stair & red fire-hydrant risers (biz-old-blocks-01.jpg) ---
    const [sx, sz] = fp[11];
    const gSouth = site.ground(sx, sz);
    b.box([sx - 1.5, gSouth, sz - 0.5], [2.4, yTop - gSouth - 1.5, 4.2], PAL.metalMid, {
      yaw: Math.atan2(sT[1], sT[0]),
      reach: 'near',
    });
    // Vertical red fire-hydrant standpipes on south end pier
    const [hx, hz] = [fp[10][0] - 2.0, fp[10][1] + 0.5];
    b.column(hx, hz, 0.1, site.ground(hx, hz), yEntry + 1.5, PAL.hydrantRed, 'near');
  },
});
