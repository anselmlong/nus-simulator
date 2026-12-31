import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  hash,
  inside,
  lerp,
  offset,
  surf,
  type Builder,
  type P2,
} from '../../bake/builder.ts';
import { terrace, WELL_CENTER, WELL_RX, WELL_RZ } from './terrace.ts';
import { circleRing, clipHalfPlane, groundRange, PAL, slopedRailing, wallBox, wallText } from './kit.ts';

/**
 * COM3 — Sea Building (r15780831_0, 11 Research Link) + WALK-IN THE TERRACE CANTEEN
 * + Elevated Enclosed Link Bridge (w1167145239) to COM4.
 *
 * Upgraded from 2022 LAUD Architects & 2023 KartaView photos (.audit/realism/refs/com3/01-13.jpg):
 * - Open north-east valley bridge span (z < 216) carried on stout 0.9 m round grey-green columns
 *   (#7B8478) so Research Link (w644246500) and the green valley pass unobstructed beneath, with
 *   a timber-slat basement core wall at the hillside end (03.jpg, 06.jpg, 12.jpg).
 * - Smooth mid-grey precast ground podium wall (#96999E) along the south-east service drive curve
 *   (z >= 216), with curved loading canopy and drop-off bollards (02.jpg, 11.jpg).
 * - Planted L2 perimeter ledge with slim silver-grey picket railing (1.1 m) and long lush fringes of
 *   hanging green creepers (#7FA046 / #4E6E2C, 2-4 m drop) along the entire east/SE curve, the north
 *   road bridge portal, and the curved outer bioswale retaining wall (01.jpg, 02.jpg, 11.jpg, 12.jpg).
 * - Vertically ribbed silver-grey metal mid-level band (#8C9196, 2.6 m high) stepping subtly in and
 *   out in overlapping curved segments with dark glazed notches (01.jpg, 02.jpg, 11.jpg).
 * - Upper continuous sky-blue reflective ribbon glazing (#3E5F86) topped by a 1.8 m pale honey-tan
 *   timber-look vertical-grain panel band (#C2A681), punctuated by recessed 2-storey timber-lined
 *   balcony slots (~5 m wide) and capped by a sleek thin dark overhanging eave (#2C2E31, 2.1 m out).
 * - Exact signage on the pale timber upper band: bold blue `sea` (#2E4F8F) + dark-grey `Building`
 *   (#3A3D42) at the east end (01.jpg, 02.jpg, 13.jpg), `COM3` at the south-west end (02.jpg), and
 *   low `NUS` planter wall sign at the drop-off mouth (02.jpg).
 * - Signature roof (03.jpg, 04.jpg, 10.jpg): pale blue-grey standing-seam metal perimeter strip
 *   (~11 m wide) framing a checker-paved roof garden with round concrete planters, trees, a white
 *   circular skylight dome over The Terrace air well, and north-end plant enclosure.
 * - Valley rain garden (01.jpg, 04.jpg, 05.jpg): planted swale, stepping-stone zigzag path, big
 *   raintree in the valley center, and dark-grey metal link bridge with ribbon window to COM4.
 */

const ID = 'r15780831_0';
const BRIDGE_ID = 'w1167145239';

const TERRACE_Z = 237.5;
const BRIDGE_SPLIT_Z = 216.0; // North of z=216 spans openly over Research Link & valley on columns

// Palette sampled from refs/com3/01-13.jpg & com4/03.jpg
const TIMBER_BAND = surf('timber', '#c2a681');
const TIMBER_SLOT = surf('timber', '#a68963');
const TIMBER_SLAT_WALL = surf('timber', '#8a6845');
const RIBBED_METAL = surf('metal', '#8c9196');
const RIB_SHADOW = surf('metal', '#6e7378');
const FASCIA_DARK = surf('metal', '#3e4146');
const EAVE_DARK = surf('metal', '#2c2e31');
const GLASS_BLUE = surf('glass', '#3e5f86');
const PODIUM_GREY = surf('concrete', '#96999e');
const CREEPER_LIGHT = surf('hedge', '#7fa046');
const CREEPER_DARK = surf('hedge', '#4e6e2c');
const COL_GREEN_GREY = surf('concrete', '#7b8478');
const ROOF_METAL = surf('metal', '#9aa8b6');
const ROOF_GARDEN = surf('paver', '#d4d6d8');
const ROOF_CHECK = surf('paver', '#92969a');
const SEA_BLUE = surf('sign', '#2e4f8f');
const SIGN_CHARCOAL = surf('sign', '#3a3d42');
const BRIDGE_METAL = surf('metal', '#4a4d52');
const SWALE_SAND = surf('paver', '#b8a88a');

export default defineBuilding({
  id: 'soc-com3-terrace',
  replaces: [ID],
  replacesRoads: [BRIDGE_ID],
  sources: [
    'refs/com3/01.jpg, 02.jpg (2022 LAUD Architects): sweeping curved facade with pale timber top band, recessed 2-storey timber balcony slots, thin dark eave, ribbed grey metal bands, hanging creeper curtains, `sea Building` & `COM3` signs, valley rain garden',
    'refs/com3/03.jpg, 04.jpg, 10.jpg (2022): drone views of pale blue-grey standing-seam metal perimeter roof strip, checker-paved roof garden with circular concrete planters, white oval skylight dome & plant box',
    'refs/com3/06.jpg, 12.jpg (2022-2023): open valley/road bridge span on 0.9 m round grey-green columns, timber-slat basement wall, hanging creepers over Research Link',
    'refs/com3/11.jpg, 13.jpg (2023 KartaView): south service drive smooth grey wall, loading bay bollards, east facade `sea Building` & dark link bridge',
    'refs/com3-terrace/01-03.jpg (2022): The Terrace oval air well, fiddle-leaf fig tree, lamp tree column, 3-zone floor, curved oak high tables & mixed coloured shell chairs',
    'OSM r15780831_0 footprint, w1167145239 link bridge, w644246500 Research Link',
  ],
  guesses: [
    'west facade of COM3 facing COM1/COM2 repeats the stratified curved pale-timber, ribbon-glass & ribbed-metal bands',
    'exact stall count, back-of-house room boundaries, and table positions inside The Terrace beyond photos 01-03',
    'interior foyer and upper-level corridors not entered by the player',
  ],
  grades: [
    // Level ground smoothly inside The Terrace south-wing footprint (east inset from Research Link valley)
    {
      ring: clean([
        [-250.0, 236.0],
        [-207.5, 236.0],
        [-207.5, 294.0],
        [-252.0, 294.0],
      ]),
      y: 25.95,
      falloff: 2.2,
    },
  ],
  clearTrees: [
    clean([
      [-252.0, 235.0],
      [-200.0, 235.0],
      [-200.0, 294.0],
      [-252.0, 294.0],
    ]),
    // Clear world trees over the rain garden & Research Link sightline so photo-matched valley raintree & palms stand cleanly
    clean([
      [-196.0, 195.0],
      [-125.0, 195.0],
      [-125.0, 285.0],
      [-196.0, 285.0],
    ]),
  ],
  build(b, site) {
    const def = site.def(ID);
    const fp = clean(def.poly);
    const g = groundRange(site, fp);

    // Valley floor along Research Link sits at 19.3-21.5 m; south Terrace sits at 26.2 m.
    const yBase = g.min - 2.0; // ~16.8 m
    const yPodiumTop = 25.8; // Top of podium / bridge deck soffit & planted ivy edge
    const yTerrace = 26.2; // Walk-in The Terrace canteen floor datum
    const yRibBot = 28.4; // Bottom of ribbed silver-grey metal band
    const yRibTop = 31.1; // Top of ribbed metal band (~2.7 m high)
    const yTerraceCeil = 31.7; // 5.5 m high Terrace ceiling (refs/com3-terrace/BRIEF.md!)
    const yRibbonBot = 33.8; // Bottom of upper sky-blue ribbon glass
    const yTimberBot = 37.0; // Bottom of 1.9 m pale honey-tan timber-look top band
    const yEave = 38.9; // Thin crisp dark overhanging roof eave (~19.5 m above valley floor)

    const northPart = clipHalfPlane(fp, [0, TERRACE_Z], [0, -1]);
    const southPart = clipHalfPlane(fp, [0, TERRACE_Z], [0, 1]);
    const solidPodiumPart = clipHalfPlane(fp, [0, BRIDGE_SPLIT_Z], [0, 1]);
    const bridgeDeckPart = clipHalfPlane(fp, [0, BRIDGE_SPLIT_Z], [0, -1]);

    // --- 1. Ground Level: Solid Smooth Grey Podium (south curve z >= 216) + Open Bridge Span on Columns (north z < 216) ---
    if (solidPodiumPart.length >= 3) {
      b.prism(solidPodiumPart, yBase, yPodiumTop, PODIUM_GREY, {
        top: PAL.tileCanteen,
        reach: 'always',
        collide: true,
      });
    }
    if (bridgeDeckPart.length >= 3) {
      // Elevated bridge deck slab over Research Link & valley (open underneath from ground to yPodiumTop - 0.9!)
      b.prism(bridgeDeckPart, yPodiumTop - 0.95, yPodiumTop, PODIUM_GREY, {
        bottom: PODIUM_GREY,
        top: PAL.tileCanteen,
        reach: 'always',
        collide: false,
      });
      b.floor(bridgeDeckPart, yPodiumTop);

      // Hillside timber-slat basement core wall on the far NW end (x < -214, z < 216, 06.jpg)
      const hillCore = clipHalfPlane(bridgeDeckPart, [-214.0, 0], [-1, 0]);
      if (hillCore.length >= 3) {
        b.prism(hillCore, yBase, yPodiumTop - 0.95, TIMBER_SLAT_WALL, { reach: 'mid', collide: true });
      }

      // Tall 0.9 m round grey-green columns carrying the north bridge over Research Link & the valley (03.jpg, 06.jpg, 12.jpg)
      // Placed cleanly flanking Research Link (which runs [-169.3, 157.2] -> [-157.1, 184.2] -> [-149.9, 200.5])
      const bridgeCols: P2[] = [
        [-210.0, 174.0],
        [-200.0, 173.0],
        [-188.0, 171.0],
        [-176.0, 166.0],
        [-157.0, 164.0],
        [-205.0, 190.0],
        [-192.0, 188.0],
        [-178.0, 185.0],
        [-151.0, 182.0],
        [-196.0, 206.0],
        [-182.0, 204.0],
        [-169.0, 201.0],
        [-149.5, 196.5],
      ];
      for (const [cx, cz] of bridgeCols) {
        const gc = site.ground(cx, cz);
        b.column(cx, cz, 0.46, gc - 0.8, yPodiumTop - 0.9, COL_GREEN_GREY, 'always');
      }
    }

    // Crisp light-grey projecting drip ledge along the podium/bridge soffit
    const dripRing = offset(fp, 0.55);
    b.prism(dripRing, yPodiumTop - 0.3, yPodiumTop + 0.08, PAL.metalLight, {
      bottom: PODIUM_GREY,
      reach: 'mid',
      collide: false,
      occlude: false,
    });

    // North wing Level 2 solid core (above bridge deck, yPodiumTop .. yTerraceCeil)
    if (northPart.length >= 3) {
      b.storeys(
        northPart,
        { y0: yPodiumTop, floors: 1, floorH: yTerraceCeil - yPodiumTop },
        {
          kind: 'ribbon',
          wall: FASCIA_DARK,
          glass: GLASS_BLUE,
          spandrel: FASCIA_DARK,
          bay: 1.8,
          sill: 0.7,
          head: 4.5,
          reveal: 0.3,
          mullion: { width: 0.06, depth: 0.08, surface: EAVE_DARK },
        },
      );
    }

    // --- 2. Planted Ivy Edge, Silver Picket Rail & Long Hanging Creepers along Curves (01.jpg, 02.jpg, 11.jpg, 12.jpg) ---
    // Sweeping east/SE curve: vertices [2]..[10]; North road bridge face: vertices [25]..[0]
    const seCurve: P2[] = [];
    for (let i = 2; i <= 10; i++) seCurve.push(fp[i % fp.length]!);
    const northCurve: P2[] = [];
    for (let i = 25; i <= 29; i++) northCurve.push(fp[i % fp.length]!);

    for (const [curve, isNorth] of [
      [seCurve, false],
      [northCurve, true],
    ] as const) {
      for (let i = 0; i < curve.length - 1; i++) {
        const a = curve[i]!;
        const c = curve[i + 1]!;
        const L = dist2(a, c);
        if (L < 1.0) continue;
        // Dark planter edge ledge (1.1 m high)
        wallBox(b, a, c, 0, L, yPodiumTop + 0.02, yPodiumTop + 1.12, 0.2, 0.92, FASCIA_DARK, 'mid');
        // Delicate thin hanging creeper curtain strips draping 1.4-3.4 m down over the ledge (01.jpg, 02.jpg, 12.jpg)
        // Top stops at yPodiumTop + 1.05 so the silver picket rail (yPodiumTop + 1.15..2.25) shines cleanly above!
        const nDrape = Math.max(4, Math.round(L / 0.85));
        for (let k = 0; k < nDrape; k++) {
          const u0 = (L * k) / nDrape;
          const u1 = (L * (k + 1)) / nDrape;
          const h1 = hash(a[0] + k * 2.1, a[1] + i * 3.7);
          const h2 = hash(c[0] + k * 1.3, c[1] + i * 2.9);
          const drop = (isNorth ? 2.0 : 1.3) + h1 * 1.7;
          const surfIvy = h2 > 0.44 ? CREEPER_LIGHT : CREEPER_DARK;
          // Thin layered vine fringe (0.09 m thick, slightly inset gaps) instead of chunky blocks
          wallBox(
            b,
            a,
            c,
            u0 + 0.06,
            u1 - 0.06,
            yPodiumTop - drop,
            yPodiumTop + 1.02 + h2 * 0.14,
            0.88 + h2 * 0.05,
            0.98 + h2 * 0.05,
            surfIvy,
            'mid',
          );
        }
      }
      // Slim silver-grey vertical picket railing behind the planter along the curve (01.jpg, 11.jpg)
      const railPts = curve.map((p, idx) => {
        const prev = curve[Math.max(0, idx - 1)]!;
        const next = curve[Math.min(curve.length - 1, idx + 1)]!;
        const n = edgeNormal(prev, next);
        return [p[0] + n[0] * 0.45, p[1] + n[1] * 0.45] as P2;
      });
      b.railing(railPts, yPodiumTop + 1.15, 1.1, PAL.metalLight, null, false);
    }

    // Curved overhanging concrete loading canopy & bollards at SW service bend (11.jpg)
    const bendPt = fp[11];
    const gBend = site.ground(bendPt[0] + 2.5, bendPt[1] + 2.0);
    b.column(bendPt[0] + 3.2, bendPt[1] + 1.8, 0.45, gBend - 0.8, yPodiumTop + 0.2, PODIUM_GREY, 'mid');
    b.prism(circleRing(bendPt[0] + 1.8, bendPt[1] + 1.2, 4.0, 14), yPodiumTop - 0.35, yPodiumTop + 0.55, FASCIA_DARK, {
      bottom: PODIUM_GREY,
      collide: false,
      reach: 'mid',
    });

    // Keep Research Link east entrance into The Terrace unobstructed
    b.bore(
      [
        [-206.5, 257.2],
        [-201.5, 257.2],
        [-201.5, 261.8],
        [-206.5, 261.8],
      ],
      yPodiumTop + 0.02,
      yTerraceCeil - 0.5,
    );

    // --- 3. WALK-IN THE TERRACE CANTEEN inside South Wing (z > 237.5, y = 26.2..31.7 m) ---
    if (southPart.length >= 3) {
      buildTheTerraceCanteen(b, site, southPart, yTerrace, yTerraceCeil);
    }

    // --- 4. Stratified Upper Curved Facades (yTerraceCeil .. yEave): Ribbed Metal + Ribbon Glass + Pale Timber Band ---
    // Ribbed silver-grey metal band (yRibBot .. yRibTop) stepping slightly in/out in curved segments around perimeter (01.jpg, 02.jpg, 11.jpg)
    // Kept strictly outside the building perimeter so it never blocks The Terrace's interior or air well!
    for (let i = 0; i < fp.length; i++) {
      const a = fp[i]!;
      const c = fp[(i + 1) % fp.length]!;
      const L = dist2(a, c);
      if (L < 3.5) continue;
      // Alternating subtle step-out (0.45 m vs 0.95 m) creating the overlapping curved band effect in 01.jpg & 02.jpg
      const stepOut = i % 3 === 0 ? 0.95 : 0.52;
      // Occasional tall dark glazed notch interrupting the ribbed metal band (01.jpg, 02.jpg)
      if (L > 10 && (i === 5 || i === 8 || i === 27)) {
        const notch0 = L * 0.36;
        const notch1 = notch0 + 3.4;
        wallBox(b, a, c, 0, notch0, yRibBot, yRibTop, 0.08, stepOut, RIBBED_METAL, 'always');
        wallBox(b, a, c, notch1, L, yRibBot, yRibTop, 0.08, stepOut, RIBBED_METAL, 'always');
        // Dark glazed notch recessed between the ribbed panels
        wallBox(b, a, c, notch0, notch1, yRibBot - 0.1, yRibTop + 0.1, -0.05, 0.12, GLASS_BLUE, 'mid');
      } else {
        wallBox(b, a, c, 0, L, yRibBot, yRibTop, 0.08, stepOut, RIBBED_METAL, 'always');
      }
      // Subtle vertical rib shadow lines along the silver-grey metal band (near reach for budget)
      const nRibs = Math.floor(L / 1.4);
      for (let k = 1; k < nRibs; k++) {
        const ru = (L * k) / nRibs;
        wallBox(b, a, c, ru - 0.04, ru + 0.04, yRibBot + 0.06, yRibTop - 0.06, stepOut - 0.01, stepOut + 0.04, RIB_SHADOW, 'near');
      }
    }

    // Upper structural enclosure (yTerraceCeil .. yEave):
    // Floor A (yTerraceCeil .. yRibbonBot, 2.1 m): recessed dark fascia & clerestory glazing band
    b.storeys(
      fp,
      { y0: yTerraceCeil, floors: 1, floorH: yRibbonBot - yTerraceCeil },
      {
        kind: 'curtain',
        wall: FASCIA_DARK,
        glass: GLASS_BLUE,
        spandrel: FASCIA_DARK,
        bay: 1.8,
        sill: 0.35,
        head: 1.8,
        reveal: 0.25,
        mullion: { width: 0.06, depth: 0.07, surface: EAVE_DARK },
      },
    );

    // Crisp mid-grey projecting slab shelf directly under the upper sky-blue ribbon glass (01.jpg, 02.jpg)
    const midShelf = offset(fp, 0.85);
    b.prism(midShelf, yRibbonBot - 0.28, yRibbonBot + 0.08, PODIUM_GREY, {
      holes: [offset(fp, -1.2)],
      bottom: FASCIA_DARK,
      top: FASCIA_DARK,
      collide: false,
      reach: 'always',
    });

    // Floor B (yRibbonBot .. yTimberBot, 3.2 m): continuous sky-blue reflective ribbon curtain glazing (1.6 m panes + high transom)
    b.storeys(
      fp,
      { y0: yRibbonBot, floors: 1, floorH: yTimberBot - yRibbonBot },
      {
        kind: 'curtain',
        wall: EAVE_DARK,
        glass: GLASS_BLUE,
        spandrel: EAVE_DARK,
        bay: 1.6,
        sill: 0.12,
        head: 3.05,
        reveal: 0.1,
        mullion: { width: 0.06, depth: 0.07, surface: EAVE_DARK },
      },
    );

    // Top Signature Pale Honey-Tan Timber-Look Panel Band (yTimberBot .. yEave, 1.9 m high, #C2A681) (01.jpg, 02.jpg, 13.jpg)
    // Solid continuous outer perimeter band above the ribbon glass
    const timberBand = offset(fp, 0.35);
    b.prism(timberBand, yTimberBot, yEave, TIMBER_BAND, {
      holes: [offset(fp, -0.8)],
      bottom: TIMBER_SLOT,
      top: FASCIA_DARK,
      collide: false,
      reach: 'always',
    });

    // Recessed 2-storey timber-lined balcony "slots" (~5 m wide) cutting the ribbon every 25-30 m along SE curve (01.jpg, 02.jpg)
    for (const [edgeIdx, frac] of [
      [2, 0.78], // near east end left of sea Building
      [5, 0.5], // mid curve
      [8, 0.5], // south-west curve
      [26, 0.5], // north curve (03.jpg)
    ] as const) {
      const a = fp[edgeIdx]!;
      const c = fp[(edgeIdx + 1) % fp.length]!;
      const L = dist2(a, c);
      if (L < 6) continue;
      const uMid = L * frac;
      const hw = Math.min(2.6, L * 0.3);
      // Warm recessed timber-lined balcony box cheeks + floor slab + slim balcony rail
      wallBox(b, a, c, uMid - hw, uMid - hw + 0.32, yRibbonBot, yEave, -0.35, 0.45, TIMBER_SLOT, 'mid');
      wallBox(b, a, c, uMid + hw - 0.32, uMid + hw, yRibbonBot, yEave, -0.35, 0.45, TIMBER_SLOT, 'mid');
      // Projecting stepped concrete balcony tray directly underneath the slot (distinctive detail in 01.jpg & 02.jpg!)
      wallBox(b, a, c, uMid - hw - 0.25, uMid + hw + 0.25, yRibbonBot - 0.72, yRibbonBot + 0.05, 0.25, 1.35, PODIUM_GREY, 'mid');
      wallBox(b, a, c, uMid - hw + 0.32, uMid + hw - 0.32, yRibbonBot + 0.95, yRibbonBot + 1.05, 0.3, 0.38, EAVE_DARK, 'mid');
    }

    // Sleek Thin Dark Overhanging Roof Eave (0.4 m thick, projecting 2.1 m out, #2C2E31) (01.jpg, 02.jpg, 12.jpg)
    const roofEave = offset(fp, 2.1);
    // Drop short micro-edges (< 4 m) before insetting so the roof garden hole cleanly reveals a bold 9-10 m standing-seam metal roof rim (03.jpg, 04.jpg)!
    const coarseFp = clean(
      fp.filter((p, idx) => idx === 0 || dist2(p, fp[idx - 1]!) > 4.2),
      0.5,
    );
    const innerCourtRing = offset(coarseFp.length >= 4 ? coarseFp : fp, -8.5);
    b.prism(roofEave, yEave - 0.05, yEave + 0.38, EAVE_DARK, {
      bottom: EAVE_DARK,
      top: ROOF_METAL,
      collide: false,
      reach: 'always',
    });

    // --- 5. Signature Standing-Seam Metal Perimeter Roof + Checker Roof Garden + White Skylight Dome (03.jpg, 04.jpg, 10.jpg) ---
    // Pale blue-grey standing-seam metal perimeter strip (~10 m wide) rising gently behind the dark eave
    const metalOuter = offset(fp, 1.85);
    b.prism(metalOuter, yEave + 0.38, yEave + 0.95, ROOF_METAL, {
      holes: innerCourtRing.length >= 3 ? [innerCourtRing] : undefined,
      top: ROOF_METAL,
      collide: false,
      reach: 'always',
    });
    // Inner roof garden court floor (white pebble / light checker paving strictly inside the metal roof rim)
    const gardenRing = innerCourtRing.length >= 3 ? innerCourtRing : fp;
    b.prism(gardenRing, yEave + 0.25, yEave + 0.52, ROOF_GARDEN, {
      top: ROOF_GARDEN,
      sides: false,
      bottom: false,
      collide: false,
      reach: 'always',
    });

    // Checkerboard roof garden tiles + circular concrete planters with small roof-garden trees (03.jpg, 04.jpg, 10.jpg)
    const roofGardenY = yEave + 0.54;
    const roofPlanters: [number, number, number][] = [
      [-216.0, 224.0, 2.1],
      [-219.5, 236.0, 1.9],
      [-224.5, 244.0, 2.0],
      [-208.0, 210.0, 2.2],
      [-192.0, 198.0, 2.3],
      [-226.0, 270.0, 2.1],
    ];
    for (const [px, pz, r] of roofPlanters) {
      if (!inside(fp, px, pz)) continue;
      b.prism(circleRing(px, pz, r, 14), roofGardenY, roofGardenY + 0.65, PODIUM_GREY, {
        top: CREEPER_DARK,
        collide: false,
        reach: 'mid',
      });
      b.tree({ x: px, z: pz, radius: r * 1.15, species: 'ornamental', y: roofGardenY + 0.6 });
    }
    // Scattered dark checker paving accents on the roof garden deck
    for (let x = -238; x < -175; x += 6.5) {
      for (let z = 182; z < 276; z += 6.5) {
        if (!inside(innerCourtRing.length >= 3 ? innerCourtRing : fp, x, z)) continue;
        if (Math.hypot(x - WELL_CENTER[0], z - WELL_CENTER[1]) < WELL_RX + 1.5) continue;
        b.face(
          [
            [x - 1.5, roofGardenY + 0.02, z - 1.5],
            [x + 1.5, roofGardenY + 0.02, z - 1.5],
            [x + 1.5, roofGardenY + 0.02, z + 1.5],
            [x - 1.5, roofGardenY + 0.02, z + 1.5],
          ],
          [0, 1, 0],
          ROOF_CHECK,
          'mid',
        );
      }
    }

    // White circular/oval skylight dome directly over The Terrace air well (03.jpg!)
    const domeRing = circleRing(WELL_CENTER[0], WELL_CENTER[1], (WELL_RX + WELL_RZ) / 2 + 0.4, 20);
    b.prism(domeRing, roofGardenY, roofGardenY + 0.9, PAL.whiteWall, {
      top: PAL.signWhite,
      collide: false,
      reach: 'far',
    });
    b.prism(circleRing(WELL_CENTER[0], WELL_CENTER[1], (WELL_RX + WELL_RZ) / 2 - 1.2, 16), roofGardenY + 0.9, roofGardenY + 1.45, PAL.signWhite, {
      top: PAL.signWhite,
      collide: false,
      reach: 'far',
    });

    // Clean rectangular light-grey mechanical plant enclosure at the north-east roof court (03.jpg)
    b.box([-174.0, roofGardenY, 184.0], [16.5, 3.6, 12.5], PAL.offWhite, { yaw: -0.4, reach: 'far' });
    b.box([-174.0, roofGardenY + 3.55, 184.0], [16.7, 0.25, 12.7], PAL.metalMid, { yaw: -0.4, reach: 'far' });

    // --- 6. Exact Signage on the Pale Timber Top Band (01.jpg, 02.jpg, 13.jpg) ---
    // East end edge [2]->[3] (-147.4, 198.8) -> (-171.5, 208.1): bold blue `sea` + dark charcoal `Building`
    wallText(b, fp[2]!, fp[3]!, 'sea', {
      fromLeft: 13.8,
      y: yTimberBot + 0.4,
      height: 1.08,
      out: 0.46,
      depth: 0.08,
      surface: SEA_BLUE,
      font: 'helvetiker_bold',
      reach: 'far',
    });
    wallText(b, fp[2]!, fp[3]!, 'Building', {
      fromLeft: 16.95,
      y: yTimberBot + 0.42,
      height: 1.02,
      out: 0.46,
      depth: 0.06,
      surface: SIGN_CHARCOAL,
      font: 'helvetiker_regular',
      reach: 'far',
    });

    // South-west curve edge [9]->[10] (-203.8, 248.3) -> (-205.1, 260.2): dark grey `COM3` (02.jpg far left)
    wallText(b, fp[9]!, fp[10]!, 'COM3', {
      fromLeft: 2.2,
      y: yTimberBot + 0.52,
      height: 0.82,
      out: 0.46,
      depth: 0.06,
      surface: SIGN_CHARCOAL,
      font: 'helvetiker_bold',
      reach: 'far',
    });

    // --- 7. Elevated Enclosed Link Bridge (w1167145239) to COM4 (com3/13.jpg, com4/03.jpg, com4/BRIEF.md) ---
    buildCom3Com4Bridge(b, site);

    // --- 8. Curved Outer Bioswale Retaining Wall with Draped Creepers + Valley Rain Garden (01.jpg, 02.jpg, 04.jpg, 05.jpg) ---
    const bioCurve: P2[] = [
      [-158.0, 214.0],
      [-172.0, 222.0],
      [-182.0, 232.0],
      [-189.0, 245.0],
      [-192.0, 258.0],
      [-192.0, 272.0],
    ];
    for (let i = 0; i < bioCurve.length - 1; i++) {
      const a = bioCurve[i]!;
      const c = bioCurve[i + 1]!;
      const L = dist2(a, c);
      const gWall = Math.min(site.ground(a[0], a[1]), site.ground(c[0], c[1]));
      // Tall curved charcoal retaining wall draped in overflowing green creepers (01.jpg, 02.jpg)
      wallBox(b, a, c, 0, L, gWall - 0.8, gWall + 2.4, -0.3, 0.3, FASCIA_DARK, 'mid', true);
      wallBox(b, a, c, 0, L, gWall + 0.4, gWall + 2.85, -0.65, 0.65, CREEPER_LIGHT, 'mid', false);
    }

    // `NUS` planter wall sign at the mouth of the drop-off driveway (02.jpg, 04.jpg)
    const gNus = site.ground(-194.0, 231.0);
    b.box([-194.0, gNus, 231.0], [2.4, 1.15, 0.45], FASCIA_DARK, { yaw: -0.7, reach: 'mid', collide: true });
    b.text('NUS', {
      at: [-194.6, gNus + 0.42, 231.5],
      along: [0.76, -0.65],
      height: 0.45,
      surface: PAL.nusOrange,
      font: 'helvetiker_bold',
      reach: 'mid',
    });

    // Valley Rain Garden: sandy swale bed embedded cleanly into valley floor, zigzag stepping path & big raintree (01.jpg, 04.jpg)
    const swaleRing = clean([
      [-182.0, 240.0],
      [-172.0, 232.0],
      [-164.0, 242.0],
      [-174.0, 258.0],
      [-184.0, 254.0],
    ]);
    const gSwaleMin = Math.min(...swaleRing.map(([sx, sz]) => site.ground(sx, sz)));
    b.prism(swaleRing, gSwaleMin - 0.8, gSwaleMin + 0.12, SWALE_SAND, {
      top: SWALE_SAND,
      collide: false,
      occlude: false,
      reach: 'mid',
    });
    // Zigzag pale concrete stepping-stone slabs crossing the rain garden swale (01.jpg, 04.jpg)
    const stepPath: P2[] = [
      [-186.0, 260.0],
      [-176.0, 255.0],
      [-170.0, 244.0],
      [-162.0, 236.0],
    ];
    for (let i = 0; i < stepPath.length - 1; i++) {
      const a = stepPath[i]!;
      const c = stepPath[i + 1]!;
      const L = dist2(a, c);
      const nSteps = Math.max(3, Math.round(L / 1.1));
      const yaw = Math.atan2(c[1] - a[1], c[0] - a[0]);
      for (let k = 0; k < nSteps; k++) {
        const px = lerp(a[0], c[0], (k + 0.5) / nSteps);
        const pz = lerp(a[1], c[1], (k + 0.5) / nSteps);
        const gy = site.ground(px, pz);
        b.box([px, gy + 0.02, pz], [0.55, 0.08, 1.35], PAL.offWhite, { yaw, reach: 'near' });
      }
    }
    // Iconic big spreading raintree in the middle of the rain garden (01.jpg, 04.jpg) + flanking tropical trees/palms
    b.tree({ x: -168.0, z: 248.0, radius: 9.2, species: 'raintree' });
    b.tree({ x: -183.0, z: 266.0, radius: 5.0, species: 'broadleaf' });
    b.tree({ x: -158.0, z: 228.0, radius: 2.5, species: 'palm' });
    b.tree({ x: -154.0, z: 233.0, radius: 2.3, species: 'palm' });
    b.tree({ x: -146.0, z: 215.0, radius: 2.6, species: 'palm' });
    b.tree({ x: -140.0, z: 219.0, radius: 2.4, species: 'palm' });
  },
});

/** Dark-grey metal box link bridge with continuous ribbon window on round concrete piers (com3/13.jpg, com4/03.jpg). */
function buildCom3Com4Bridge(b: Builder, site: { ground(x: number, z: number): number }) {
  const a: P2 = [-149.2, 198.8]; // Anchored cleanly inside COM3 NE facade
  const c: P2 = [-126.5, 190.1]; // Anchored cleanly inside COM4 SW corner
  const L = dist2(a, c);
  const t: P2 = [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
  const n: P2 = [-t[1], t[0]];
  const hw = 2.15;
  // Bridge underside ~5.2 m above Research Link (ground ~21.5 m -> yDeck ~27.6 m, total height 4.0 m -> 31.6 m)
  const yDeck = 28.4;
  const yWinBot = yDeck + 1.55;
  const yWinTop = yDeck + 3.25;
  const yRoof = yDeck + 3.85;

  const pt = (s: number, o: number): P2 => [a[0] + t[0] * s + n[0] * o, a[1] + t[1] * s + n[1] * o];
  const deckRing = clean([pt(0, -hw), pt(L, -hw), pt(L, hw), pt(0, hw)]);

  // Dark grey metal lower girder & flat dark metal roof box (no brown underside per com4/03.jpg & BRIEF.md!)
  b.prism(deckRing, yDeck - 0.7, yDeck, BRIDGE_METAL, { bottom: BRIDGE_METAL, top: PAL.tileLobby, reach: 'always' });
  b.floor(deckRing, yDeck);
  b.prism(deckRing, yWinTop, yRoof, BRIDGE_METAL, { bottom: PAL.soffitLight, top: BRIDGE_METAL, reach: 'always', collide: false });

  // Solid dark-grey metal lower spandrel panels along both sides of the bridge box (com4/03.jpg)
  wallBox(b, pt(0, hw), pt(L, hw), 0, L, yDeck - 0.1, yWinBot, -0.1, 0.08, BRIDGE_METAL, 'always', true);
  wallBox(b, pt(L, -hw), pt(0, -hw), 0, L, yDeck - 0.1, yWinBot, -0.1, 0.08, BRIDGE_METAL, 'always', true);

  // Single continuous sky-blue ribbon window running along the upper half of both bridge sides (com4/03.jpg)
  b.glazing([pt(0, hw), pt(L, hw)], {
    y0: yWinBot,
    y1: yWinTop,
    bay: 1.6,
    glass: GLASS_BLUE,
    mullion: { width: 0.06, depth: 0.06, surface: EAVE_DARK },
    collide: true,
  });
  b.glazing([pt(L, -hw), pt(0, -hw)], {
    y0: yWinBot,
    y1: yWinTop,
    bay: 1.6,
    glass: GLASS_BLUE,
    mullion: { width: 0.06, depth: 0.06, surface: EAVE_DARK },
    collide: true,
  });

  // Round concrete piers supporting the bridge tucked clear of the Research Link carriageway (com4/03.jpg, com3/13.jpg)
  for (const frac of [0.05, 0.92]) {
    for (const off of [-1.25, 1.25]) {
      const [px, pz] = pt(L * frac, off);
      const gy = site.ground(px, pz);
      b.column(px, pz, 0.38, gy - 0.8, yDeck - 0.65, PODIUM_GREY, 'always');
    }
  }
  // Thin cascading green creeper fringe draping over the COM3 end of the link bridge (com4/03.jpg)
  const bridgeCreeperLen = L * 0.32;
  const nVines = 6;
  for (let k = 0; k < nVines; k++) {
    const u0 = (bridgeCreeperLen * k) / nVines;
    const u1 = (bridgeCreeperLen * (k + 1)) / nVines;
    const h = hash(k * 3.7, 19.3);
    const drop = 0.8 + h * 1.1;
    const vSurf = k % 2 === 0 ? CREEPER_LIGHT : CREEPER_DARK;
    wallBox(b, pt(0, hw), pt(bridgeCreeperLen, hw), u0 + 0.05, u1 - 0.05, yDeck - drop, yWinBot + 0.1, 0.06, 0.16, vSurf, 'mid');
    wallBox(b, pt(bridgeCreeperLen, -hw), pt(0, -hw), u0 + 0.05, u1 - 0.05, yDeck - drop, yWinBot + 0.1, 0.06, 0.16, vSurf, 'mid');
  }
}

/** Walk-in THE TERRACE canteen carved into COM3's south wing (z > 237.5, y = 26.2..31.7 m). */
function buildTheTerraceCanteen(b: Builder, site: { ground(x: number, z: number): number }, southPart: P2[], yFloor: number, yCeil: number) {
  terrace(b, southPart, yFloor, yCeil);

  // Broad welcoming staircase on the east Research Link curve climbing into The Terrace
  const gEastFoot = site.ground(-199.5, 259.5);
  if (yFloor - gEastFoot > 0.25) {
    b.stairs([-199.8, 259.5], [-204.6, 259.5], 4.8, gEastFoot, yFloor, PAL.concrete);
    for (const dz of [-2.45, 2.45]) {
      slopedRailing(b, [-199.8, 259.5 + dz], [-204.6, 259.5 + dz], gEastFoot, yFloor, 1.0, PAL.metalLight);
    }
  }
  // West/COM2 entrance ramp/steps at (-244.5, 258.5)
  const gWestFoot = site.ground(-248.5, 258.5);
  if (Math.abs(yFloor - gWestFoot) > 0.15) {
    if (yFloor > gWestFoot) b.stairs([-248.5, 258.5], [-244.5, 258.5], 4.6, gWestFoot, yFloor, PAL.tileCanteen);
    else b.stairs([-244.5, 258.5], [-248.5, 258.5], 4.6, yFloor, gWestFoot, PAL.tileCanteen);
  }
}
