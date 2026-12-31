import { clean, defineBuilding, dist2, edgeNormal, lerp, offset, surf, type FacadeRecipe, type P2, type P3 } from '../../bake/builder.ts';
import { Plane } from '../parts.ts';
import { groundRange, horizLouvres, localRect, outwardEdge, PAL, strut, wallBox, wallText } from './kit.ts';

/**
 * MD6 — Centre for Translational Medicine (CeTM), Yong Loo Lin School of Medicine (RMJM, 2012).
 *
 * Calibrated against realism refs md6/01..08.jpg:
 * - Pale blue-green glazed research wing with frosted white lower band on every floor + 2-storey
 *   white vertical-ribbed mechanical band & dark atrium notch.
 * - Sculptural stepped cream-limestone Tetris blade walls with horizontal stone joint grooves,
 *   fine terracotta-brown upper & charcoal lower sky-garden louvres, silver `MD6` sign.
 * - SE street-level windowless ~12 m perforated grey metal mesh box on concrete retaining base with
 *   pipe rail & basement car-park ramp entry below (04.jpg, 05.jpg).
 * - East side 3 tall projecting pale blue-grey horizontal louvre boxes floating above dense palm &
 *   pandanus planting, open-grid mechanical crowns, and exposed red diagonal fire-escape stairs
 *   behind a white square lattice (03.jpg, 05.jpg, 06.jpg).
 * - West/SW cobbled-lane dark charcoal relief-panel wall (08.jpg), zebra crossing canopy on slanted
 *   white columns (06.jpg), timber-baffle plaza walkway, orange `#NUS` sculpture, and tiered trees.
 */
const LIMESTONE = surf('concrete', '#aeada8');
const LIMESTONE_GROOVE = surf('concrete', '#8d8c86');
const LIMESTONE_SHADE = surf('concrete', '#9d9c96');
const LAB_GLASS = surf('glass', '#9ab5b2');
const LAB_SPANDREL_WHITE = surf('render', '#dce4e3');
const ATRIUM_GLASS = surf('glass', '#1d364d');
const MECH_WHITE = surf('render', '#e2e4e4');
const MECH_RIB = surf('metal', '#c7ccce');
const SUNSHADE = surf('metal', '#bcc6c8');
const FRAME = surf('metal', '#5d6b70');
const MESH_BOX = surf('metal', '#aeb4c0');
const MESH_SEAM = surf('metal', '#8c929e');
const LOUVRE_BLUE = surf('louvre', '#a9b4ce');
const CHARCOAL_LOUVRE = surf('louvre', '#485057');
const TERRACOTTA = surf('louvre', '#824f40');
const FIRE_RED = surf('paint', '#b8402f');
const LANE_DARK = surf('concrete', '#36393e');
const LANE_GROOVE = surf('concrete', '#272a2e');
const CANOPY_GREY = surf('metal', '#aeb3b8');
const CANOPY_EDGE = surf('metal', '#7a8086');
const HAZARD_YEL = surf('paint', '#e5b82e');
const HAZARD_BLK = surf('metal', '#22262a');

const LAB_CURTAIN: FacadeRecipe = {
  kind: 'curtain',
  wall: MECH_WHITE,
  glass: LAB_GLASS,
  spandrel: LAB_SPANDREL_WHITE, // frosted white lower band on every floor (02.jpg, 04.jpg)
  bay: 1.85,
  sill: 1.05,
  head: 3.68,
  reveal: 0.08,
  mullion: { width: 0.07, depth: 0.09, surface: FRAME },
  ledge: { depth: 0.52, thick: 0.11, at: 3.7, surface: SUNSHADE },
  endPier: 0.45,
};

export default defineBuilding({
  id: 'medicine-md6',
  replaces: ['w141912974'],
  sources: [
    'realism refs md6/01.jpg, 02.jpg: MD6 Plaza — stepped limestone precast Tetris piers with horizontal stone grooves, fine terracotta & charcoal sky-garden louvres, pale blue-green glass wing with frosted white lower floor bands & 2-storey white vertical-ribbed mechanical band, deep dark-blue atrium notch, silver MD6 letters, timber-baffle walkway, orange #NUS sign, young tiered trees',
    'realism refs md6/03.jpg: SE view from NUH Ambulance bay — red Medicine parapet sign, twin open-grid mechanical crowns, exposed red zigzag fire-escape stairs behind right louvre bay',
    'realism refs md6/04.jpg, 05.jpg, 06.jpg (2022): SE windowless ~12 m perforated grey metal mesh box on concrete base with pipe rail & basement car-park ramp below; east pale blue-grey floating louvre boxes framed by white posts above dense palm/pandanus planting; white square lattice over red stairs; flat grey crossing canopy on slanted round white columns',
    'realism refs md6/08.jpg (2022): long dark charcoal relief-panel lane wall (~10 m high) with no openings',
    'OSM w141912974 footprint (15 levels / ~60 m); RMJM (15-storey lab tower + 9-storey west wing)',
  ],
  guesses: [
    'north elevation facing MD5/MD11 repeats the glazed lab facade',
    '9-storey academic wing step-down mapped onto the projecting west lobe of w141912974',
    'rooftop chiller bay layout behind the open-grid mechanical crowns and interior rooms',
  ],
  build(b, site) {
    const poly = clean(site.def('w141912974').poly);
    const g = groundRange(site, poly);
    const y0 = 20.6;
    const low = g.min - 1.5;
    const floorH = 3.95;
    const floors = 15;
    const top = y0 + floors * floorH; // ~79.85 m

    const westAcademicWing = clean([
      [580.89, 134.83],
      [564.43, 128.79],
      [557.92, 147.1],
      [568.47, 151.16],
      [574.5, 153.4],
      [582.5, 136.0],
    ]);

    const towerPoly = clean([
      [591.5, 105.88],
      [580.89, 134.83],
      [568.47, 151.16],
      [561.31, 171.31],
      [583.0, 179.1],
      [587.2, 167.2],
      [594.8, 169.9],
      [593.0, 174.9],
      [615.49, 178.33],
      [623.54, 159.22],
      [623.73, 142.23],
      [623.99, 133.11],
      [621.15, 127.88],
      [615.93, 125.79],
      [616.68, 121.62],
      [612.79, 120.41],
      [614.89, 114.45],
      [605.69, 111.08],
      [602.22, 109.81],
    ]);

    // --- 1. Double-height recessed dark-glazed ground podium & lobby colonnade (02.jpg) ---
    b.storeys(
      offset(poly, -2.4),
      { y0, floors: 2, floorH: 3.8, base: low },
      {
        kind: 'curtain',
        wall: LIMESTONE,
        glass: ATRIUM_GLASS,
        spandrel: PAL.darkGrey,
        bay: 2.0,
        sill: 0.15,
        head: 3.55,
        reveal: 0.08,
        mullion: { width: 0.08, depth: 0.1, surface: PAL.darkGrey },
      },
    );
    for (const f of [0.15, 0.42, 0.68, 0.92]) {
      const cx = lerp(562.5, 582.5, f);
      const cz = lerp(170.5, 177.8, f);
      b.column(cx, cz, 0.34, site.ground(cx, cz) - 0.5, y0 + 2 * 3.8 + 0.1, LIMESTONE, 'mid');
    }

    // --- 2. 9-Storey West Academic Wing (L3..L9) ---
    const upperY0 = y0 + 2 * 3.8;
    const wingFloors = 7;
    const wingTop = upperY0 + wingFloors * floorH;
    b.storeys(westAcademicWing, { y0: upperY0, floors: wingFloors, floorH, parapet: 0.9 }, LAB_CURTAIN);
    b.roof(westAcademicWing, wingTop, 0.9, PAL.roofDeck, MECH_WHITE);

    // --- 3. Main 15-Storey Glazed Lab Tower with Deep Dark-Blue Atrium Notch (02.jpg) ---
    const isAtriumEdge = (a: P2, c: P2, len: number) => {
      const midX = (a[0] + c[0]) / 2;
      const midZ = (a[1] + c[1]) / 2;
      return midX > 581.5 && midX < 596.5 && midZ > 165.0 && midZ < 179.5 && len < 16;
    };
    b.storeys(towerPoly, { y0: upperY0, floors: floors - 2, floorH, parapet: 1.0 }, (a, c, len) => {
      if (isAtriumEdge(a, c, len)) {
        return {
          kind: 'curtain',
          wall: PAL.darkGrey,
          glass: ATRIUM_GLASS,
          spandrel: surf('glass', '#132536'),
          bay: 1.5,
          sill: 0.25,
          head: 3.7,
          reveal: 0.05,
          mullion: { width: 0.07, depth: 0.09, surface: PAL.darkGrey },
          endPier: 0.2,
        };
      }
      return LAB_CURTAIN;
    });
    b.roof(towerPoly, top, 1.0, PAL.roofDeck, MECH_WHITE);

    // --- 4. SW Glazed Lab Wing: 2-Storey White Vertical-Ribbed Mechanical Band & Red Medicine Sign (02.jpg, 03.jpg) ---
    const [swGlazedA, swGlazedB] = outwardEdge([561.31, 171.31], [583.0, 179.1], -0.34, 0.94);
    const swGlazedL = dist2(swGlazedA, swGlazedB);
    const bandY0 = y0 + 5 * floorH;
    const bandY1 = y0 + 7 * floorH;
    wallBox(b, swGlazedA, swGlazedB, 0, swGlazedL, bandY0, bandY1, 0.05, 0.42, MECH_WHITE, 'far');
    for (let u = 0.6; u < swGlazedL - 0.4; u += 1.0) {
      wallBox(b, swGlazedA, swGlazedB, u, u + 0.14, bandY0 + 0.1, bandY1 - 0.1, 0.4, 0.54, MECH_RIB, 'near');
    }
    wallBox(b, swGlazedA, swGlazedB, 0, swGlazedL, bandY0 - 0.35, bandY0, 0.02, 0.25, PAL.darkGrey, 'mid');
    wallBox(b, swGlazedA, swGlazedB, 0, swGlazedL, bandY1, bandY1 + 0.28, 0.05, 0.62, MECH_WHITE, 'mid');

    wallText(b, swGlazedA, swGlazedB, 'Medicine', {
      fromLeft: 1.8,
      y: top - 2.3,
      height: 1.95,
      out: 0.46,
      spacing: 1.06,
      surface: FIRE_RED,
      reach: 'always',
      depth: 0.16,
    });

    // --- 5. Sculptural Stepped Limestone Precast Tetris Blade Walls + Fine Terracotta/Charcoal Louvres (01.jpg, 02.jpg) ---
    const [sA, sB] = outwardEdge([593.0, 174.9], [615.49, 178.33], -0.15, 0.99);
    const sLen = dist2(sA, sB);
    const sPlane = Plane.edge(sA, sB);
    const bladeFrac = [0.0, 0.33, 0.66, 0.94];
    for (let bi = 0; bi < bladeFrac.length; bi++) {
      const u = bladeFrac[bi] * sLen;
      const isAtriumPier = bi === bladeFrac.length - 1;
      const bw = isAtriumPier ? 1.85 : bi === 0 ? 1.55 : 1.25;
      const u0 = Math.min(u, sLen - bw);
      const u1 = u0 + bw;
      const steps: [number, number, number, boolean][] = [
        [low, y0 + 2 * 3.8, 2.2, true],
        [y0 + 2 * 3.8, y0 + 5 * floorH, isAtriumPier ? 3.8 : 2.8, true],
        [y0 + 5 * floorH, y0 + 8 * floorH, bi % 2 === 0 ? 4.3 : 2.5, false],
        [y0 + 8 * floorH, y0 + 11 * floorH, bi % 2 === 0 ? 2.7 : 4.6, false],
        [y0 + 11 * floorH, top + 3.8, bi % 2 === 0 ? 4.1 : 3.2, false],
      ];
      for (const [sy0, sy1, outD, col] of steps) {
        wallBox(b, sA, sB, u0, u1, sy0, sy1, -0.4, outD, LIMESTONE, 'always', col);
        // Subtle horizontal precast limestone joint grooves every ~1.4 m (01.jpg, 02.jpg)
        const pu0 = sLen - u1;
        const pu1 = sLen - u0;
        for (let gy = Math.max(y0, sy0) + 1.4; gy < sy1 - 0.5; gy += 1.4) {
          sPlane.rect(b, pu0 + 0.04, pu1 - 0.04, gy, gy + 0.05, outD + 0.02, LIMESTONE_GROOVE, 'near');
        }
      }
    }

    // Atrium pier return fascia carrying crisp silver `MD6` letters (02.jpg)
    wallBox(b, sA, sB, sLen - 4.6, sLen, y0 + 5.2, y0 + 8.6, -0.4, 3.85, LIMESTONE, 'always', false);
    wallText(b, sA, sB, 'MD6', {
      fromLeft: 1.55,
      y: y0 + 6.45,
      height: 0.62,
      out: 3.94,
      surface: PAL.signWhite,
      reach: 'far',
      depth: 0.12,
    });

    // Fine-bladed stepped 3-storey terracotta-brown (upper) & charcoal (lower) sky-garden louvre cages (01.jpg)
    for (let bi = 0; bi < bladeFrac.length - 1; bi++) {
      const u0 = bladeFrac[bi] * sLen + (bi === 0 ? 1.55 : 1.25);
      const u1 = bladeFrac[bi + 1] * sLen - 0.05;
      const tiers: { fl0: number; fl1: number; out: number; surf: typeof TERRACOTTA }[] = [
        { fl0: 2.5, fl1: 6.5, out: 2.1, surf: CHARCOAL_LOUVRE },
        { fl0: 6.5, fl1: 9.5, out: bi % 2 === 0 ? 3.2 : 2.2, surf: TERRACOTTA },
        { fl0: 9.5, fl1: 12.5, out: bi % 2 === 0 ? 2.2 : 3.5, surf: TERRACOTTA },
        { fl0: 12.5, fl1: 15.7, out: bi % 2 === 0 ? 3.3 : 2.5, surf: TERRACOTTA },
      ];
      for (const tier of tiers) {
        const ty0 = y0 + tier.fl0 * floorH;
        const ty1 = y0 + tier.fl1 * floorH;
        wallBox(b, sA, sB, u0, u1, ty0 - 0.3, ty0, 0.2, tier.out + 0.5, LIMESTONE_SHADE, 'mid', false);
        wallBox(b, sA, sB, u0, u1, ty0, ty1, 0.35, 0.65, ATRIUM_GLASS, 'far', false);
        horizLouvres(b, sA, sB, u0, u1, ty0 + 0.1, ty1 - 0.1, {
          step: 0.58,
          thick: 0.1,
          depth: 0.55,
          out: tier.out,
          surface: tier.surf,
          reach: 'mid',
        });
      }
    }

    // --- 6. SE Street-Level Windowless Perforated Grey Metal Mesh Box + Basement Ramp (04.jpg, 05.jpg) ---
    // Sits on the SE corner along [615.49, 178.33] -> [623.54, 159.22], extending out cleanly clear of road x=632
    const [seA, seB] = outwardEdge([615.49, 178.33], [623.54, 159.22], 0.92, 0.38);
    const seL = dist2(seA, seB); // ~20.7 m
    const seG = Math.min(site.ground(seA[0], seA[1]), site.ground(seB[0], seB[1]));
    const baseTop = seG + 3.4;
    const meshTop = baseTop + 9.4; // ~12.8 m total height above street
    // Concrete retaining base wall
    wallBox(b, seA, seB, 0.2, seL - 0.4, seG - 1.2, baseTop, 0.2, 4.2, LIMESTONE, 'always', true);
    // Horizontal steel pipe rail along top of retaining base (04.jpg)
    wallBox(b, seA, seB, 0.2, seL - 0.4, baseTop + 0.15, baseTop + 0.32, 4.25, 4.42, PAL.silver, 'near', false);
    // Windowless perforated grey metal box on top of retaining base (04.jpg, 05.jpg)
    wallBox(b, seA, seB, 0.3, seL - 0.5, baseTop + 0.3, meshTop, 0.2, 4.0, MESH_BOX, 'always', true);
    // Square grid panel seams across the perforated mesh box (04.jpg)
    const sePl = Plane.edge(seA, seB);
    for (let u = 2.0; u < seL - 1.0; u += 2.2) {
      sePl.rect(b, u, u + 0.05, baseTop + 0.35, meshTop - 0.05, 4.03, MESH_SEAM, 'near');
    }
    for (let my = baseTop + 2.2; my < meshTop - 0.5; my += 2.2) {
      sePl.rect(b, 0.5, seL - 0.4, my, my + 0.05, 4.03, MESH_SEAM, 'near');
    }
    // Basement car-park ramp mouth & yellow-black clearance bar recessed cleanly into the SE retaining base (04.jpg)
    wallBox(b, seA, seB, 0.8, 6.0, seG - 0.8, seG + 3.2, 3.85, 4.28, PAL.glassDark, 'mid', false);
    for (let s = 0; s < 6; s++) {
      const su0 = lerp(0.9, 5.9, s / 6);
      const su1 = lerp(0.9, 5.9, (s + 1) / 6);
      wallBox(b, seA, seB, su0, su1, seG + 2.95, seG + 3.2, 4.24, 4.44, s % 2 === 0 ? HAZARD_YEL : HAZARD_BLK, 'near', false);
    }

    // --- 7. East/SE Floating Pale Blue-Grey Louvre Boxes, Open-Grid Crowns & Red Zigzag Stairs behind White Lattice (03.jpg, 05.jpg, 06.jpg) ---
    const eSegs: [P2, P2, boolean][] = [
      [seA, seB, false],
      [...outwardEdge([623.54, 159.22], [623.73, 142.23], 1.0, 0.0), true],
    ];
    for (const [pa, pb, hasRedStair] of eSegs) {
      const L = dist2(pa, pb);
      const tAx: P2 = [(pb[0] - pa[0]) / L, (pb[1] - pa[1]) / L];
      const nAx = edgeNormal(pa, pb);
      const crownTop = top + 4.8;
      const boxY0 = hasRedStair ? seG + 4.2 : meshTop + 0.6; // floats ~4 m above dense planting (05.jpg, 06.jpg)!

      // Twin crisp off-white vertical edge posts framing the tall floating louvre bays
      wallBox(b, pa, pb, 0, 1.05, low, crownTop, -0.2, 2.55, MECH_WHITE, 'always', true);
      wallBox(b, pa, pb, L * 0.5 - 0.35, L * 0.5 + 0.35, boxY0, crownTop, 0.0, 2.5, MECH_WHITE, 'far', false);
      wallBox(b, pa, pb, L - 1.05, L, low, crownTop, -0.2, 2.55, MECH_WHITE, 'always', true);
      wallBox(b, pa, pb, 0, L, crownTop - 0.45, crownTop, 0.0, 2.55, MECH_WHITE, 'always', false);

      // Open-grid vertical steel mullions in the top mechanical crown (sky visible through it, 03.jpg)
      for (let k = 1; k < 5; k++) {
        const gu = lerp(1.05, L - 1.05, k / 5);
        wallBox(b, pa, pb, gu - 0.09, gu + 0.09, top - 0.2, crownTop - 0.4, 2.1, 2.45, LOUVRE_BLUE, 'far', false);
      }

      if (!hasRedStair) {
        // Left twin bay: deep open pale blue-grey horizontal louvre blades
        horizLouvres(b, pa, pb, 1.05, L - 1.05, boxY0, top, {
          step: 0.72,
          thick: 0.13,
          depth: 0.52,
          out: 1.95,
          surface: LOUVRE_BLUE,
          reach: 'mid',
        });
      } else {
        // Right bay: left half = pale blue-grey horizontal louvres; right half = RED zigzag stairs behind WHITE square lattice (03.jpg, 06.jpg)!
        const midU = L * 0.5;
        horizLouvres(b, pa, pb, 1.05, midU - 0.35, boxY0, top, {
          step: 0.72,
          thick: 0.13,
          depth: 0.52,
          out: 1.95,
          surface: LOUVRE_BLUE,
          reach: 'mid',
        });
        // Fine white square lattice over the red escape stair bay (06.jpg)
        for (let lu = midU + 0.6; lu < L - 1.1; lu += 1.05) {
          wallBox(b, pa, pb, lu - 0.05, lu + 0.05, boxY0, top, 2.25, 2.42, MECH_WHITE, 'mid', false);
        }
        horizLouvres(b, pa, pb, midU + 0.35, L - 1.05, boxY0, top, {
          step: 1.05,
          thick: 0.08,
          depth: 0.18,
          out: 2.25,
          surface: MECH_WHITE,
          reach: 'mid',
        });
        // Exposed bright red steel diagonal zigzag fire-escape stairs behind the white lattice (03.jpg, 06.jpg)
        const pAt = (u: number, o: number, y: number): P3 => [
          pa[0] + tAx[0] * u + nAx[0] * o,
          y,
          pa[1] + tAx[1] * u + nAx[1] * o,
        ];
        for (let fl = 2; fl < floors; fl++) {
          const sy0 = y0 + fl * floorH;
          const syMid = sy0 + floorH * 0.5;
          const sy1 = sy0 + floorH;
          strut(b, pAt(midU + 0.9, 1.45, sy0), pAt(L - 1.6, 1.45, syMid), 0.28, 0.36, FIRE_RED, 'far');
          strut(b, pAt(L - 1.6, 1.45, syMid), pAt(midU + 0.9, 1.45, sy1), 0.28, 0.36, FIRE_RED, 'far');
          wallBox(b, pa, pb, midU + 0.6, midU + 2.0, sy0 - 0.12, sy0 + 0.16, 1.0, 1.75, FIRE_RED, 'mid', false);
          wallBox(b, pa, pb, L - 2.3, L - 1.2, syMid - 0.12, syMid + 0.16, 1.0, 1.75, FIRE_RED, 'mid', false);
        }
      }

      // Lighter spaced crown bars above roof parapet (sky visible through them)
      horizLouvres(b, pa, pb, 1.05, L - 1.05, top, crownTop - 0.5, {
        step: 0.95,
        thick: 0.11,
        depth: 0.35,
        out: 2.05,
        surface: LIMESTONE,
        reach: 'far',
      });
      // Recessed glazing backing ONLY below roofline
      wallBox(b, pa, pb, 1.05, L - 1.05, boxY0, top - 0.5, 0.4, 0.7, ATRIUM_GLASS, 'far', false);
    }

    // --- 8. West/SW Dark Grey Relief-Panel Lane Wall (08.jpg) ---
    // Runs along [568.47, 151.16] -> [561.31, 171.31] facing west/WNW over the cobbled lane
    const [lwA, lwB] = outwardEdge([568.47, 151.16], [561.31, 171.31], -0.94, -0.34);
    const lwL = dist2(lwA, lwB);
    const lwG = Math.min(site.ground(lwA[0], lwA[1]), site.ground(lwB[0], lwB[1]));
    const lwTop = lwG + 9.8;
    wallBox(b, lwA, lwB, 0.2, lwL - 0.2, lwG - 1.2, lwTop, -0.1, 0.42, LANE_DARK, 'far', true);
    const lwPl = Plane.edge(lwA, lwB);
    for (let ly = lwG + 1.2; ly < lwTop - 0.4; ly += 1.35) {
      lwPl.rect(b, 0.3, lwL - 0.3, ly, ly + 0.06, 0.45, LANE_GROOVE, 'near');
    }

    // --- 9. East Zebra Crossing Canopy on Slanted Round White Columns (06.jpg) ---
    // Spans cleanly over road w744674769 (x ≈ 632.0) at zebra crossing z ≈ 147.6; columns clear of road!
    const zcMid: P2 = [632.6, 147.6];
    const zcG = site.ground(zcMid[0], zcMid[1]);
    const zcRoof = localRect(zcMid, [1, 0], -6.4, 6.4, -2.1, 2.1);
    b.prism(zcRoof, zcG + 4.35, zcG + 4.78, CANOPY_EDGE, {
      top: CANOPY_GREY,
      bottom: MECH_WHITE,
      reach: 'mid',
      collide: false,
    });
    // Slanted round white support columns straddling the carriageway cleanly
    for (const [bx, tx] of [
      [626.8, 627.7],
      [638.4, 637.5],
    ]) {
      for (const dz of [-1.4, 1.4]) {
        const py = site.ground(bx, zcMid[1] + dz);
        strut(b, [bx, py - 0.2, zcMid[1] + dz], [tx, zcG + 4.42, zcMid[1] + dz], 0.22, 0.22, MECH_WHITE, 'mid');
      }
    }

    // --- 10. MD6 Plaza Foreground: Timber-Baffle Covered Walkway, Orange `#NUS` Sign, & Planting (02.jpg, 05.jpg, 06.jpg) ---
    const walkStart: P2 = [588.5, 177.2];
    const walkEnd: P2 = [611.5, 181.8];
    const wLen = dist2(walkStart, walkEnd);
    const wU: P2 = [(walkEnd[0] - walkStart[0]) / wLen, (walkEnd[1] - walkStart[1]) / wLen];
    const wMid: P2 = [lerp(walkStart[0], walkEnd[0], 0.5), lerp(walkStart[1], walkEnd[1], 0.5)];
    const wG = site.ground(wMid[0], wMid[1]);
    const walkRoof = localRect(wMid, wU, -wLen / 2, wLen / 2, -2.0, 2.0);
    b.prism(walkRoof, wG + 3.15, wG + 3.85, PAL.timberLouvre, {
      top: PAL.darkGrey,
      bottom: PAL.timberLouvre,
      reach: 'mid',
      collide: false,
    });
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const px = lerp(walkStart[0], walkEnd[0], t);
      const pz = lerp(walkStart[1], walkEnd[1], t);
      b.column(px, pz, 0.13, site.ground(px, pz) - 0.3, wG + 3.2, PAL.darkGrey, 'near');
    }

    const nusU: P2 = [0.955, 0.295];
    const nusStart: P2 = [581.2, 185.2];
    const nusWidth = 7.4;
    const nusMid: P2 = [nusStart[0] + nusU[0] * (nusWidth / 2), nusStart[1] + nusU[1] * (nusWidth / 2)];
    const nusG = Math.max(site.ground(nusStart[0], nusStart[1]), site.ground(nusMid[0], nusMid[1]));
    const plinthRing = localRect(nusMid, nusU, -nusWidth / 2 - 0.5, nusWidth / 2 + 0.5, -0.45, 0.45);
    b.prism(plinthRing, nusG - 0.8, nusG + 0.36, PAL.granite, { reach: 'mid', occlude: false });
    b.text('#NUS', {
      at: [nusStart[0] + nusU[0] * 0.2, nusG + 0.36, nusStart[1] + nusU[1] * 0.2],
      along: nusU,
      height: 1.52,
      spacing: 1.03,
      surface: PAL.nusOrange,
      font: 'helvetiker_bold',
      reach: 'mid',
      depth: 0.36,
    });

    // Dense palm & shrub planting hugging the east louvre bay base (05.jpg, 06.jpg) + young tiered plaza trees (02.jpg)
    for (const [tx, tz, r, sp] of [
      [626.8, 155.5, 2.2, 'palm'],
      [626.6, 151.8, 2.0, 'shrub'],
      [626.8, 143.5, 2.2, 'palm'],
      [626.5, 138.5, 2.0, 'shrub'],
      [571.0, 184.5, 2.6, 'ornamental'],
      [575.5, 186.2, 2.3, 'ornamental'],
      [579.0, 187.0, 2.0, 'ornamental'],
    ] as const) {
      b.trees.push({ x: tx, z: tz, radius: r, species: sp });
    }
  },
});
