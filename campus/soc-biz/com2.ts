import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  offset,
  surf,
  type Builder,
  type FacadeRecipe,
  type P2,
  type P3,
  type Surface,
} from '../../bake/builder.ts';
import { partition, type Gap } from '../rooms/kit.ts';
import { wall as bays } from '../central/kit.ts';
import { com2Hall, DOORS, FLOOR } from './com2-hall.ts';
import { barrelRoof, clipHalfPlane, groundRange, PAL, strut, sunshadeBand, wallBox, wallText } from './kit.ts';

/**
 * COM2 (w54619699, 15 Computing Drive) — 155 m linear School of Computing block.
 *
 * Upgraded from March 2023 KartaView reference photos (.audit/realism/refs/com2/01-04.jpg, com1/03.jpg):
 * - Warm white-beige render (#D9CFC4), 4 storeys at 4.05 m on 7.5 m structural bays between 0.7 m square
 *   columns, dark ribbon windows (#1E2226), continuous 4-blade dark-grey horizontal sunshade louvres
 *   (#4A4C55) on brackets on Levels 2-4, and light-grey vertical-picket balcony rails (#A7ABB0, 0.95 m)
 *   in front of every window band.
 * - NW link arm to COM1 (fp[0..4]) steps down cleanly to 3 storeys with a rooftop tubular railing and
 *   Level 2 AC condenser units (com1/03.jpg).
 * - Refitted dark charcoal metal ACP 2-storey entrance portal (#565C66 panels, 2.2 m legs, 2.4 m header
 *   beam) with raised dark charcoal `COM2` letters on the beam, `15 / COMPUTING / DRIVE` in light-grey
 *   raised capitals on the right leg, an orange-capped NUS `COM2` pylon left of the portal, and a sleek
 *   6 m cantilevered dark-grey arched-rib steel & glass canopy over the drop-off.
 * - Shallow curved light-grey metal barrel roof behind a 1.5 m overhanging dark eave with blue-green
 *   metal roof edge trim (#6E8C8E).
 * - Computing Drive frontage: glossy 2.5 m shrub hedge hiding ground floor right of portal, `COM2` bus
 *   shelter with curved grey roof & arrival screen box, tall broadleaf tree beside LT16, and south-end
 *   twin turquoise cooling pipes & exterior escape stair (04.jpg).
 */

const ID = 'w54619699';

// Palette sampled from 2023 COM2 photos (refs/com2/01-04.jpg)
const RENDER = surf('render', '#d9cfc4');
const PORTAL = surf('metal', '#565c66');
const PORTAL_SEAM = surf('metal', '#363a42');
const PORTAL_LETTER = surf('sign', '#2b2f36');
const ADDR_LETTER = surf('sign', '#d4d8de');
const LOUVRE_DARK = surf('louvre', '#4a4c55');
const GLASS_DARK = surf('glass', '#1e2226');
const RAIL_LIGHT = surf('metal', '#a7abb0');
const ROOF_EDGE = surf('metal', '#6e8c8e');
const CANOPY_STEEL = surf('metal', '#484d55');
const CANOPY_GLASS = surf('glass', '#4f6470');
const TURQUOISE_PIPE = surf('paint', '#389c9e');

export default defineBuilding({
  id: 'soc-com2',
  replaces: [ID],
  replacesRoads: ['w1503510958', 'w1150078062'],
  sources: [
    'refs/com2/01.jpg (2023): refitted charcoal ACP portal with dark `COM2` letters, `15 COMPUTING DRIVE` on right leg, arched-rib grey canopy, dark 4-blade louvres, light-grey balcony picket rails, glossy shrub hedge',
    'refs/com2/02.jpg (2023): full west Computing Drive elevation, warm white-beige render, dark louvres, blue-green roof edge, COM2 bus shelter, orange NUS pylon',
    'refs/com2/03.jpg (2023): west front, COM2 bus shelter with roof screen box, tall broadleaf tree, LT16 right',
    'refs/com2/04.jpg (2023): south end low-pitched arched metal roof, white retaining wall, twin turquoise pipes',
    'refs/com1/03.jpg (2023): 3-storey NW link arm between COM1 and COM2 with rooftop rail & AC units',
    'bba.nus.edu.sg NUS BIZ School Self Guided Walking Tour 2025 pages 6-7 & comp.nus.edu.sg COM2 L1 plan: Cool Spot & LT16/LT17 hall',
    'OSM w54619699 footprint & indoor ways w1284584571, w1203478212, w1203478213, w1429049936',
  ],
  guesses: [
    'the plan of the Level 1 hall between its mapped doors, footway, shop and steps, and exact orientation of Cool Spot fixtures',
    'the flight down to the LT17 doors drops 2.1 m, scaled from the door heads below the upper rail on page 7 of the walking tour',
    'the brown doors in the hall are drawn shut',
    'east rear courtyard elevation facing COM3 repeats the west structural frame, dark horizontal louvres & picket rails',
    'shallow curved metal roof spans both the north entrance wing and the long south academic bar',
  ],
  paving: [
    // Block-paved drop-off apron in front of COM2 portal (01.jpg, 02.jpg)
    clean([
      [-283.5, 274.0],
      [-270.0, 241.5],
      [-282.0, 236.5],
      [-295.5, 269.0],
    ]),
  ],
  grades: [
    {
      ring: clean([
        [-279.4, 271.5],
        [-273.5, 257.2],
        [-268, 243.5],
        [-263.5, 236],
        [-255.5, 230.5],
        [-248, 239],
        [-247.8, 250.5],
        [-258.8, 283],
        [-257.5, 296],
        [-274, 305],
        [-280, 287],
      ]),
      y: 26.0,
      falloff: 3,
    },
    {
      ring: clean([
        [-272.0, 302.5],
        [-255.3, 294.7],
        [-237.7, 332.6],
        [-254.4, 340.4],
      ]),
      y: 23.85,
      falloff: 1.5,
    },
  ],
  clearTrees: [
    // Keep immediate drop-off apron & west portal view clear of overgrown world trees
    clean([
      [-292.0, 286.0],
      [-268.0, 238.0],
      [-294.0, 228.0],
      [-310.0, 276.0],
    ]),
  ],
  build(b, site) {
    const def = site.def(ID);
    const fp = clean(def.poly);
    const g = groundRange(site, fp);

    // Main entrance on Computing Drive (edge [12]->[13]) sits at g = 26.1 m; south end drops to 19.8 m.
    const yBase = g.min - 2.0; // ~17.8 m
    const yEntry = 26.1; // Computing Drive ground datum at COM2 portal (FLOOR = 26.13 in com2-hall.ts)
    const floorH = 4.05;
    const yL3Top = yEntry + 3 * floorH; // 38.25 m (top of 3-storey NW link arm to COM1)
    const yTop = yEntry + 4 * floorH; // 42.30 m (top of 4-storey main COM2 bar)
    const parapet = 0.7;

    // Split fp into main 4-storey COM2 bar vs 3-storey NW link arm (fp[0..4] toward COM1, com1/03.jpg)
    // Cut line passes through fp[0] (-264.30, 238.47) -> fp[4] (-245.03, 237.11), normal pointing SE into main bar
    const cutPt = fp[0];
    const cutN: P2 = [0.0704, 0.9975];
    const mainBarFp = clipHalfPlane(fp, cutPt, cutN);
    const linkArmFp = clipHalfPlane(fp, cutPt, [-cutN[0], -cutN[1]]);

    // --- 1. Downhill sub-basement + hollow Level 1 hall + upper storeys ---
    const plinthRecipe: FacadeRecipe = {
      kind: 'punched',
      wall: RENDER,
      glass: GLASS_DARK,
      bay: 7.5,
      open: 0.45,
      sill: 1.0,
      head: 2.75,
      reveal: 0.35,
      fins: { every: 1, depth: 0.35, width: 0.7, surface: RENDER },
    };

    // 4-storey academic bar: 7.5 m bays (4 × 1.875 m) between 0.7 m square columns, dark ribbon glazing
    const mainRecipe: FacadeRecipe = {
      kind: 'ribbon',
      wall: RENDER,
      glass: GLASS_DARK,
      spandrel: RENDER,
      bay: 1.875,
      sill: 1.15,
      head: 3.05,
      reveal: 0.52,
      fins: { every: 4, depth: 0.62, width: 0.7, surface: RENDER },
      ledge: { depth: 0.48, thick: 0.22, at: 0.0, surface: RENDER },
      mullion: { width: 0.06, depth: 0.08, surface: PAL.metalDark },
    };

    // Level 1 is hollow where com2-hall.ts stands behind walls 5, 11, 12, 13
    const flip = (gaps: Gap[]) =>
      gaps
        .map((gap) => ({ ...gap, from: dist2(fp[11], fp[12]) - gap.to, to: dist2(fp[11], fp[12]) - gap.from }))
        .reverse();
    const doors: Record<number, Gap[]> = {
      5: DOORS.terraceWall,
      11: flip(DOORS.theatres),
      12: DOORS.roadWall,
      13: DOORS.northCorner,
    };
    const front = (i: number, gaps: Gap[], floor: number, draw: (p: P2, q: P2) => void, top: number, wall: Surface) => {
      const [a, c] = [fp[i], fp[(i + 1) % fp.length]];
      const L = dist2(a, c);
      const at = (s: number): P2 => [lerp(a[0], c[0], s / L), lerp(a[1], c[1], s / L)];
      let s = 0;
      for (const gap of [...gaps, { from: L, to: L } as Gap]) {
        if (gap.from - s > 0.05) draw(at(s), at(gap.from));
        if (gap.head) partition(b, at(gap.from), at(gap.to), floor + gap.head, top, wall, { shift: -1 });
        s = gap.to;
      }
    };
    fp.forEach((_, i) => {
      front(
        i,
        i === 11 ? flip(DOORS.theatres.slice(1)) : [],
        FLOOR,
        (p, q) => bays(b, p, q, yBase, 2, (yEntry - yBase) / 2, yEntry, plinthRecipe),
        yEntry,
        RENDER,
      );
      front(
        i,
        doors[i] ?? [],
        FLOOR,
        (p, q) => bays(b, p, q, yEntry, 1, floorH, yEntry + floorH, mainRecipe),
        yEntry + floorH,
        RENDER,
      );
    });
    com2Hall(b);

    // Levels 2-3 across the entire footprint (including the 3-storey NW link arm to COM1)
    b.storeys(fp, { y0: yEntry + floorH, floors: 2, floorH }, mainRecipe);

    // NW link arm terminates cleanly at Level 3 roof with rooftop railing & AC units (com1/03.jpg)
    if (linkArmFp.length >= 3) {
      b.roof(linkArmFp, yL3Top, 0.35, PAL.roofDeck, RENDER);
      // Silver tubular rooftop railing along the SW edge of the link arm facing Computing Drive (com1/03.jpg)
      b.railing([fp[0], fp[1], fp[2]], yL3Top + 0.35, 1.05, RAIL_LIGHT, null, false);
      // White air-conditioning condenser units on L2 ledge of link arm (com1/03.jpg)
      for (const u of [1.8, 3.3, 4.8]) {
        wallBox(b, fp[0], fp[1], u, u + 0.95, yEntry + floorH + 0.2, yEntry + floorH + 1.15, 0.05, 0.55, PAL.whiteWall, 'near');
      }
    }

    // Level 4 on the main COM2 bar only + overhanging roof eaves with blue-green edge trim (02.jpg, 03.jpg)
    const upperFp = mainBarFp.length >= 3 ? mainBarFp : fp;
    b.storeys(upperFp, { y0: yL3Top, floors: 1, floorH, parapet }, mainRecipe);
    b.roof(upperFp, yTop, parapet, PAL.roofDeck, PORTAL_SEAM);

    // Continuous overhanging roof eave (1.5 m out) with dark soffit & blue-green metal fascia edge (02.jpg, 03.jpg)
    const eaveOuter = offset(upperFp, 1.45);
    b.prism(eaveOuter, yTop + parapet - 0.28, yTop + parapet + 0.06, ROOF_EDGE, {
      bottom: PORTAL_SEAM,
      top: PAL.metalLight,
      collide: false,
      reach: 'always',
    });

    // --- 2. Continuous 4-Blade Dark-Grey Louvres & Light-Grey Vertical Picket Balcony Rails (01-03.jpg) ---
    const uMid = 32.6; // Center of open portal breezeway along edge [12]->[13] (DOORS.roadWall: 28.65..36.55)
    const pHalf = 6.2; // Total charcoal portal width ~12.4 m

    for (let i = 0; i < fp.length; i++) {
      const a = fp[i];
      const c = fp[(i + 1) % fp.length];
      const L = dist2(a, c);
      if (L < 7.5) continue;
      // Check if this edge belongs to the 3-storey NW link arm (indices 0, 1, 2, 3)
      const isLinkEdge = i <= 3;
      const maxFl = isLinkEdge ? 3 : 4;
      const isPortalEdge = i === 12;

      for (let fl = 1; fl < maxFl; fl++) {
        const yFloorFl = yEntry + fl * floorH;
        const yLouvre0 = yFloorFl + 2.7;
        const yLouvre1 = yLouvre0 + 0.88;

        // Skip portal opening zone on L2 of the main entrance edge [12]->[13]
        if (isPortalEdge && fl === 1) {
          sunshadeBand(b, a, c, 0.8, uMid - pHalf - 0.4, yLouvre0, yLouvre1, {
            out: 0.48,
            depth: 0.2,
            slats: 4,
            surface: LOUVRE_DARK,
            bracketSurface: PORTAL_SEAM,
            reach: 'mid',
          });
          addPicketRail(b, a, c, 0.8, uMid - pHalf - 0.4, yFloorFl + 0.95);
        } else {
          sunshadeBand(b, a, c, 0.8, L - 0.8, yLouvre0, yLouvre1, {
            out: 0.48,
            depth: 0.2,
            slats: 4,
            surface: LOUVRE_DARK,
            bracketSurface: PORTAL_SEAM,
            reach: 'mid',
          });
          addPicketRail(b, a, c, 0.8, L - 0.8, yFloorFl + 0.95);
        }
      }
    }

    // --- 3. Refitted Dark Charcoal ACP Entrance Portal & 6 m Arched-Rib Canopy (01-03.jpg, com1/03.jpg) ---
    const eA = fp[12];
    const eB = fp[13];
    const eL = dist2(eA, eB);
    const eT: P2 = [(eB[0] - eA[0]) / eL, (eB[1] - eA[1]) / eL];
    const eN = edgeNormal(eA, eB); // points WNW toward Computing Drive (-0.92, -0.38)

    const pierW = 2.2; // 2.2 m wide solid charcoal legs (01.jpg, BRIEF.md)
    const yPortalTop = yEntry + 8.85; // ~9 m tall 2-storey gate frame
    const yBeamBot = yPortalTop - 2.4; // 2.4 m high top header beam
    const portalProj = 2.35;

    // Two solid dark charcoal ACP side legs projecting 2.35 m forward of facade
    wallBox(b, eA, eB, uMid - pHalf, uMid - pHalf + pierW, yEntry - 0.6, yPortalTop, 0.0, portalProj, PORTAL, 'always', true);
    wallBox(b, eA, eB, uMid + pHalf - pierW, uMid + pHalf, yEntry - 0.6, yPortalTop, 0.0, portalProj, PORTAL, 'always', true);

    // Top charcoal ACP header beam spanning cleanly between legs
    wallBox(b, eA, eB, uMid - pHalf, uMid + pHalf, yBeamBot, yPortalTop, 0.0, portalProj, PORTAL, 'always', false);
    // Crisp dark top trim & horizontal/vertical ACP panel joint grooves (01.jpg)
    wallBox(b, eA, eB, uMid - pHalf - 0.06, uMid + pHalf + 0.06, yPortalTop - 0.14, yPortalTop + 0.08, -0.05, portalProj + 0.08, PORTAL_SEAM, 'mid');
    for (let k = 1; k <= 5; k++) {
      const jy = yEntry + k * 1.45;
      wallBox(b, eA, eB, uMid - pHalf - 0.02, uMid - pHalf + pierW + 0.02, jy, jy + 0.05, portalProj - 0.02, portalProj + 0.04, PORTAL_SEAM, 'near');
      wallBox(b, eA, eB, uMid + pHalf - pierW - 0.02, uMid + pHalf + 0.02, jy, jy + 0.05, portalProj - 0.02, portalProj + 0.04, PORTAL_SEAM, 'near');
    }
    // Vertical panel joint grooves across the header beam (01.jpg)
    for (const frac of [0.22, 0.42, 0.58, 0.78]) {
      const ju = lerp(uMid - pHalf + pierW, uMid + pHalf - pierW, frac);
      wallBox(b, eA, eB, ju - 0.025, ju + 0.025, yBeamBot, yPortalTop - 0.14, portalProj - 0.02, portalProj + 0.04, PORTAL_SEAM, 'near');
    }

    // Bold dark charcoal/black raised `COM2` lettering centered on the top beam (01.jpg, 02.jpg)
    const uLeftBeam = eL - (uMid + pHalf - pierW); // distance from eB (left end as viewer faces wall)
    wallText(b, eA, eB, 'COM2', {
      fromLeft: uLeftBeam + 2.55,
      y: yBeamBot + 0.85,
      height: 0.68,
      out: portalProj + 0.06,
      depth: 0.09,
      surface: PORTAL_LETTER,
      font: 'helvetiker_bold',
      reach: 'far',
    });

    // Small light-grey raised address `15 / COMPUTING / DRIVE` centered cleanly on the right (south) portal leg (01.jpg)
    const uRightLegLeft = eL - (uMid - pHalf + pierW); // left edge of the right leg from viewer's perspective
    wallText(b, eA, eB, '15', {
      fromLeft: uRightLegLeft + 0.9,
      y: yEntry + 4.05,
      height: 0.24,
      out: portalProj + 0.05,
      depth: 0.04,
      surface: ADDR_LETTER,
      font: 'helvetiker_bold',
      reach: 'mid',
    });
    wallText(b, eA, eB, 'COMPUTING', {
      fromLeft: uRightLegLeft + 0.22,
      y: yEntry + 3.68,
      height: 0.21,
      out: portalProj + 0.05,
      depth: 0.04,
      surface: ADDR_LETTER,
      font: 'helvetiker_bold',
      reach: 'mid',
    });
    wallText(b, eA, eB, 'DRIVE', {
      fromLeft: uRightLegLeft + 0.62,
      y: yEntry + 3.3,
      height: 0.21,
      out: portalProj + 0.05,
      depth: 0.04,
      surface: ADDR_LETTER,
      font: 'helvetiker_bold',
      reach: 'mid',
    });

    // Sleek grey steel cantilevered canopy with gently arched ribs & clear-tinted glass sailing ~5.8 m out (01.jpg, com1/03.jpg)
    // Kept strictly inside the inner portal opening so it never overlaps the right leg address lettering!
    const yCanopy = yEntry + 4.55;
    const cHalf = pHalf - pierW - 0.1; // ~3.9 m half-width, framed cleanly between the two 2.2 m legs
    const cOut0 = portalProj - 0.6;
    const cOut1 = portalProj + 5.75; // sails ~5.8 m past the portal legs!
    const archRise = 0.42;
    const cSegs = 6;
    // Gently arched translucent glass roof deck + curved transverse steel ribs
    for (let s = 0; s < cSegs; s++) {
      const f0 = -1 + (2 * s) / cSegs;
      const f1 = -1 + (2 * (s + 1)) / cSegs;
      const u0 = uMid + f0 * cHalf;
      const u1 = uMid + f1 * cHalf;
      const dy0 = archRise * (1 - f0 * f0);
      const dy1 = archRise * (1 - f1 * f1);
      const pt = (u: number, out: number, dy: number): P3 => [
        eA[0] + eT[0] * u + eN[0] * out,
        yCanopy + dy,
        eA[1] + eT[1] * u + eN[1] * out,
      ];
      b.face([pt(u0, cOut0, dy0 + 0.08), pt(u1, cOut0, dy1 + 0.08), pt(u1, cOut1, dy1 + 0.08), pt(u0, cOut1, dy0 + 0.08)], [0, 1, 0], CANOPY_GLASS, 'mid');
      b.face([pt(u0, cOut1, dy0 + 0.02), pt(u1, cOut1, dy1 + 0.02), pt(u1, cOut0, dy1 + 0.02), pt(u0, cOut0, dy0 + 0.02)], [0, -1, 0], CANOPY_GLASS, 'mid');
      // Curved front & back grey steel arch fascia beams
      for (const co of [cOut1, cOut0 + 0.5, lerp(cOut0, cOut1, 0.35), lerp(cOut0, cOut1, 0.68)]) {
        strut(b, pt(u0, co, dy0), pt(u1, co, dy1), 0.12, 0.16, CANOPY_STEEL, co === cOut1 ? 'always' : 'near');
      }
    }
    // Longitudinal grey steel cantilevered purlins & side tubes
    for (let k = 0; k <= 5; k++) {
      const f = -1 + (2 * k) / 5;
      const ru = uMid + f * cHalf;
      const dy = archRise * (1 - f * f);
      wallBox(b, eA, eB, ru - 0.07, ru + 0.07, yCanopy + dy - 0.12, yCanopy + dy + 0.1, cOut0, cOut1 + 0.15, CANOPY_STEEL, k === 0 || k === 5 ? 'always' : 'mid');
    }

    // Continuous dark-grey ground-floor walkway canopy ledge running south from the portal (01.jpg, 02.jpg)
    wallBox(b, eA, eB, 0.2, uMid - pHalf, yEntry + 3.45, yEntry + 3.72, 0.0, 1.55, CANOPY_STEEL, 'mid');

    // Orange-capped NUS `COM2` directory pylon beside the left (north) portal leg (02.jpg, com1/03.jpg)
    const pyPt: P2 = [
      eA[0] + eT[0] * (uMid + pHalf + 0.9) + eN[0] * 1.4,
      eA[1] + eT[1] * (uMid + pHalf + 0.9) + eN[1] * 1.4,
    ];
    const gPy = site.ground(pyPt[0], pyPt[1]);
    const pyYaw = Math.atan2(eT[1], eT[0]);
    b.box([pyPt[0], gPy, pyPt[1]], [1.1, 2.0, 0.24], PAL.offWhite, { yaw: pyYaw, reach: 'mid', collide: true });
    b.box([pyPt[0], gPy + 1.85, pyPt[1]], [1.12, 0.28, 0.26], PAL.nusOrange, { yaw: pyYaw, reach: 'mid' });

    // --- 4. Shallow Curved Light-Grey Metal Roof along the main COM2 bars (02-04.jpg) ---
    const nC: P2 = [(eA[0] + eB[0]) / 2 - eN[0] * 9.5, (eA[1] + eB[1]) / 2 - eN[1] * 9.5];
    barrelRoof(b, nC, eT, -eL * 0.48, eL * 0.48, 9.8, yTop + parapet, 1.55, PAL.metalLight, ROOF_EDGE, 8, 'always');

    const sA = fp[11];
    const sB = fp[12];
    const sL = dist2(sA, sB);
    const sT: P2 = [(sB[0] - sA[0]) / sL, (sB[1] - sA[1]) / sL];
    const sN = edgeNormal(sA, sB);
    const sC: P2 = [(sA[0] + sB[0]) / 2 - sN[0] * 9.2, (sA[1] + sB[1]) / 2 - sN[1] * 9.2];
    barrelRoof(b, sC, sT, -sL * 0.48, sL * 0.48, 9.4, yTop + parapet, 1.5, PAL.metalLight, ROOF_EDGE, 8, 'always');

    // --- 5. COM2 Bus Shelter, Glossy Shrub Hedge & Landscaping along Computing Drive (01-03.jpg) ---
    // Glossy 2.5 m tall shrub hedge in low concrete kerb hiding ground floor right (south) of portal (01.jpg, 02.jpg)
    wallBox(b, eA, eB, 7.5, uMid - pHalf - 0.5, yEntry - 0.5, yEntry + 0.42, 0.9, 3.6, PAL.concrete, 'mid', true);
    const hedgePt = (u: number, out: number): P2 => [eA[0] + eT[0] * u + eN[0] * out, eA[1] + eT[1] * u + eN[1] * out];
    b.planting(
      clean([
        hedgePt(7.8, 1.1),
        hedgePt(uMid - pHalf - 0.7, 1.1),
        hedgePt(uMid - pHalf - 0.7, 3.4),
        hedgePt(7.8, 3.4),
      ]),
      { size: 1.55, density: 1.8, y: yEntry + 0.42 },
    );

    // `COM2` Bus Shelter on the west bay island in front of COM2's right wing (02.jpg, 03.jpg)
    buildCom2BusShelter(b, site, eA, eT, eN);

    // Tall round broadleaf tree beside the bus shelter / LT16 & slim casuarina trees south (02.jpg, 03.jpg)
    const [t1x, t1z] = hedgePt(-2.5, 9.2);
    b.tree({ x: t1x, z: t1z, radius: 6.2, species: 'broadleaf' });
    const [t2x, t2z] = hedgePt(-10.5, 11.5);
    b.tree({ x: t2x, z: t2z, radius: 2.8, species: 'slim' });

    // --- 6. South-End Exterior Escape Stair, Twin Turquoise Pipes & Retaining Wall (04.jpg) ---
    const [sx, sz] = fp[11];
    const gSouth = site.ground(sx, sz);
    b.box([sx - 1.5, gSouth, sz - 0.5], [2.4, yTop - gSouth - 1.5, 4.2], PAL.metalMid, {
      yaw: Math.atan2(sT[1], sT[0]),
      reach: 'near',
    });
    // Twin fat turquoise cooling pipes running down the south-west lawn bank (04.jpg)
    for (const off of [-0.45, 0.45]) {
      const pTop: P3 = [sx - 6.0 + off, site.ground(sx - 6.0, sz + 2.0) + 0.35, sz + 2.0];
      const pMid: P3 = [sx - 15.0 + off, site.ground(sx - 15.0, sz + 11.0) + 0.35, sz + 11.0];
      const pBot: P3 = [sx - 15.8 + off, site.ground(sx - 15.8, sz + 12.2) - 0.2, sz + 12.2];
      strut(b, pTop, pMid, 0.38, 0.38, TURQUOISE_PIPE, 'mid');
      strut(b, pMid, pBot, 0.38, 0.38, TURQUOISE_PIPE, 'mid');
    }
    const [hx, hz] = [fp[10][0] - 2.0, fp[10][1] + 0.5];
    b.column(hx, hz, 0.1, site.ground(hx, hz), yEntry + 1.5, PAL.hydrantRed, 'near');
  },
});

/** Light-grey vertical-picket balcony rail in front of each window band on L2-L4 (01.jpg, BRIEF.md). */
function addPicketRail(b: Builder, a: P2, c: P2, u0: number, u1: number, y0: number) {
  const L = dist2(a, c);
  if (L < 1e-3 || u1 - u0 < 0.8) return;
  const t: P2 = [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
  const n = edgeNormal(a, c);
  const out = 0.26;
  const h = 0.92;
  // Top and bottom horizontal rails (mid reach) + vertical pickets (near reach)
  wallBox(b, a, c, u0, u1, y0 + h - 0.05, y0 + h, out - 0.02, out + 0.04, RAIL_LIGHT, 'mid');
  wallBox(b, a, c, u0, u1, y0 + 0.04, y0 + 0.09, out - 0.02, out + 0.04, RAIL_LIGHT, 'mid');
  // Light vertical pickets spaced every ~0.55 m as slim 2-triangle strips so the rail reads crisply within triangle budget
  const step = 0.55;
  const count = Math.floor((u1 - u0) / step);
  const hw = 0.022;
  const N: P3 = [n[0], 0, n[1]];
  for (let i = 0; i <= count; i++) {
    const u = u0 + i * step;
    const bx = a[0] + t[0] * u + n[0] * (out + 0.02);
    const bz = a[1] + t[1] * u + n[1] * (out + 0.02);
    b.face(
      [
        [bx - t[0] * hw, y0 + 0.06, bz - t[1] * hw],
        [bx + t[0] * hw, y0 + 0.06, bz + t[1] * hw],
        [bx + t[0] * hw, y0 + h - 0.03, bz + t[1] * hw],
        [bx - t[0] * hw, y0 + h - 0.03, bz - t[1] * hw],
      ],
      N,
      RAIL_LIGHT,
      'near',
    );
  }
}

/** `COM2` bus shelter along Computing Drive with curved grey roof, glass back, arrival screen & benches (02.jpg, 03.jpg). */
function buildCom2BusShelter(b: Builder, site: { ground(x: number, z: number): number }, eA: P2, eT: P2, eN: P2) {
  const pt = (u: number, out: number): P2 => [eA[0] + eT[0] * u + eN[0] * out, eA[1] + eT[1] * u + eN[1] * out];
  const u0 = 3.5;
  const u1 = 17.0; // ~13.5 m long shelter (BRIEF.md: 14 m)
  const outBack = 10.2;
  const outFront = 12.6;
  const outMid = (outBack + outFront) / 2;
  const gS = Math.min(site.ground(...pt(u0, outMid)), site.ground(...pt(u1, outMid)));
  const yDeck = gS + 0.18;
  const yRoof = yDeck + 2.65;
  const yaw = Math.atan2(eT[1], eT[0]);

  // Raised concrete platform kerb
  const plat = clean([pt(u0 - 0.6, outBack - 0.3), pt(u1 + 0.6, outBack - 0.3), pt(u1 + 0.6, outFront + 0.4), pt(u0 - 0.6, outFront + 0.4)]);
  b.prism(plat, gS - 0.5, yDeck, PAL.concrete, { top: PAL.tileLobby, reach: 'mid', collide: false });
  b.floor(plat, yDeck);

  // Steel support posts along back & front edges
  for (let k = 0; k < 5; k++) {
    const u = lerp(u0 + 0.5, u1 - 0.5, k / 4);
    const [bx, bz] = pt(u, outBack + 0.2);
    b.column(bx, bz, 0.08, yDeck, yRoof, CANOPY_STEEL, 'mid');
    if (k === 0 || k === 2 || k === 4) {
      const [fx, fz] = pt(u, outFront - 0.25);
      b.column(fx, fz, 0.08, yDeck, yRoof, CANOPY_STEEL, 'mid');
    }
  }

  // Curved light-grey metal shelter roof
  const [rcx, rcz] = pt((u0 + u1) / 2, outMid);
  barrelRoof(b, [rcx, rcz], eT, -(u1 - u0) / 2 - 0.3, (u1 - u0) / 2 + 0.3, (outFront - outBack) / 2 + 0.35, yRoof, 0.38, PAL.metalLight, CANOPY_STEEL, 6, 'mid');

  // Glass back screen & dark LED arrival display board mounted above the roof center (02.jpg, 03.jpg)
  b.glazing([pt(u1 - 0.6, outBack + 0.25), pt(u0 + 0.6, outBack + 0.25)], {
    y0: yDeck + 0.3,
    y1: yRoof - 0.15,
    bay: 2.0,
    glass: PAL.glassClear,
    mullion: { width: 0.05, depth: 0.05, surface: CANOPY_STEEL },
    collide: true,
    reach: 'mid',
  });
  const [sx, sz] = pt((u0 + u1) / 2, outMid + 0.4);
  b.box([sx, yRoof + 0.28, sz], [2.4, 1.05, 0.22], PAL.signDark, { yaw, reach: 'mid' });

  // Concrete waiting benches inside shelter
  for (const bu of [u0 + 2.8, u1 - 2.8]) {
    const [bx, bz] = pt(bu, outBack + 0.85);
    b.box([bx, yDeck, bz], [2.6, 0.46, 0.55], PAL.concrete, { yaw, reach: 'near', collide: true });
  }
}
