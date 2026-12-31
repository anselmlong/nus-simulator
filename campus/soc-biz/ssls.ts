import {
  clean,
  defineBuilding,
  dist2,
  lerp,
  surf,
  type P2,
} from '../../bake/builder.ts';
import { Plane } from '../parts.ts';
import { circleRing, groundRange, localRect, PAL, strut, wallBox } from './kit.ts';

/**
 * Singapore Synchrotron Light Source (w54619730, 5 Research Link).
 *
 * Calibrated against realism refs ssls/01.jpg & 02.jpg (March 2023):
 * - Signature FREESTANDING curved ring beam of pink-brown granite slabs (#B38E86 / #8C6C66, 2.4 m
 *   high) carried on tall round pink-brown granite columns (0.9 m across, spaced ~7 m apart) standing
 *   ~4 m out in front of the glass drum with open sky and dark radial steel struts (#3D4A4C) visible
 *   between the ring beam and the inner circular drum.
 * - Bold black block capitals `SSLS` (0.72 m high) mounted on the granite ring beam right of centre.
 * - Recessed circular glass drum (5.5 m high) behind the colonnade: bright turquoise vertical
 *   curtains (#1F8F86) across the lower half, dark reflective upper glass, thin grey steel posts
 *   every ~3.2 m and one horizontal mid-transom, shaded by a thin dark-teal eyebrow canopy.
 * - Drum and round columns emerge cleanly from a smooth ~2 m grassy mound.
 * - Freestanding 3 m stepped pink-brown granite screen wall left of the drive with covered linkway
 *   behind it (01.jpg) and low orange-topped cream NUS entrance sign on the loop island (02.jpg).
 */

const ID = 'w54619730';
const GRANITE = surf('concrete', '#b38e86');
const GRANITE_SHADE = surf('concrete', '#8c6c66');
const GRANITE_JOINT = surf('concrete', '#d7c6c0');
const CURTAIN_TEAL = surf('glass', '#1f8f86');
const GLASS_UPPER = surf('glass', '#22333b');
const POST_GREY = surf('metal', '#8a9094');
const BRACKET_DARK = surf('metal', '#3d4a4c');
const CANOPY_TEAL = surf('glass', '#28565a');
const SIGN_BEIGE = surf('render', '#cfc6b4');

export default defineBuilding({
  id: 'soc-ssls',
  replaces: [ID],
  sources: [
    'realism refs ssls/01.jpg (March 2023): freestanding curved pink-brown granite ring beam (~2.4 m high) on tall round granite columns (~0.9 m diam, ~7 m spacing) standing ~4 m in front of recessed glass drum with open sky & radial steel brackets between; black `SSLS` letters right of centre; turquoise lower curtains & dark upper glass with thin grey posts & mid transom; smooth grass mound; freestanding stepped pink granite screen wall left of drive',
    'realism refs ssls/02.jpg (March 2023): ring beam & granite colonnade curving along loop drive, orange-topped cream boulder-like NUS sign on loop island',
    'https://ssls.nus.edu.sg/ (2-storey circular building housing the shielded Helios 2 storage ring)',
    'OSM w54619730 circular + east-annex footprint',
  ],
  guesses: [
    'east rectangular service/office annex ([-120.5,101.7]..[-106.6,112.9]) clad in matching pink-brown granite',
    'flat/low-domed central storage ring roof deck behind the granite parapet',
  ],
  build(b, site) {
    const def = site.def(ID);
    const fp = clean(def.poly);
    const g = groundRange(site, fp);

    // Center of the circular drum (matches OSM w54619730 circular arc of radius ~25.0 m)
    const cx = -146.5;
    const cz = 108.0;
    const rRingOut = 24.8; // freestanding outer granite ring beam outer face (inside OSM edge, clear of loop drive)
    const rRingIn = 23.7; // ring beam inner face (~1.1 m radial thickness)
    const rCol = 24.25; // centerline of tall round granite columns
    const rDrum = 20.4; // recessed circular glass drum (~4.0 m behind outer ring beam!)

    const yBase = g.min - 2.0; // ~23.5 m
    const yPlinthTop = 28.6; // top of smooth drum sill emerging from grass mound
    const yGlassMid = 31.35; // mid-transom dividing turquoise curtains below from dark glass above
    const yGlassTop = 34.1; // top of 5.5 m curved glass wall
    const yRingBot = 33.4; // underside of freestanding 2.4 m granite ring beam
    const yRingTop = 35.8; // top of granite ring beam (~10 m above road!)
    const yDrumRoof = 35.2;

    // --- 1. Recessed Circular Inner Drum (plinth + turquoise-curtained glass wall + roof) ---
    const innerDrum = circleRing(cx, cz, rDrum, 28);
    // Lower granite plinth emerging cleanly from the grass mound
    b.prism(innerDrum, yBase, yPlinthTop, GRANITE_SHADE, { top: PAL.concrete, reach: 'always', collide: true });
    // Core backing behind curved glazing: turquoise curtains on lower half, dark glass on upper half (01.jpg)
    const coreRing = circleRing(cx, cz, rDrum - 0.18, 28);
    b.prism(coreRing, yPlinthTop, yGlassMid, CURTAIN_TEAL, { reach: 'always', collide: true });
    b.prism(coreRing, yGlassMid, yGlassTop, GLASS_UPPER, { top: PAL.roofDeck, reach: 'always', collide: true });
    // Thin grey steel window mullions (~3.2 m spacing) & single horizontal mid-transom around the recessed drum
    b.glazing(innerDrum, {
      y0: yPlinthTop,
      y1: yGlassTop,
      bay: 3.2,
      glass: GLASS_UPPER,
      mullion: { width: 0.12, depth: 0.16, surface: POST_GREY },
      transoms: [yGlassMid],
      closed: true,
      reach: 'far',
      collide: false,
    });
    // Subtle vertical curtain pleat lines on the lower turquoise zone facing SW-W-NW (01.jpg)
    for (let i = 0; i < 36; i++) {
      const a = lerp(1.15, 4.45, i / 35);
      const px = cx + Math.cos(a) * (rDrum - 0.04);
      const pz = cz + Math.sin(a) * (rDrum - 0.04);
      b.box([px, yPlinthTop + 0.05, pz], [0.06, yGlassMid - yPlinthTop - 0.1, 0.06], surf('glass', '#156d66'), {
        yaw: a,
        reach: 'near',
        collide: false,
      });
    }
    // Granite attic rim & raised central storage-ring roof cap above the recessed drum
    b.prism(circleRing(cx, cz, rDrum + 0.12, 28), yGlassTop, yDrumRoof, GRANITE, {
      top: PAL.roofDeck,
      reach: 'always',
      collide: false,
    });
    b.prism(circleRing(cx, cz, 14.5, 20), yDrumRoof, yDrumRoof + 1.35, PAL.metalLight, {
      top: PAL.roofDeck,
      reach: 'far',
      collide: false,
    });

    // --- 2. East Rectangular Service/Office Annex (matching 2-storey pink-brown granite) ---
    const eastAnnex = clean([
      [-126.0, 100.8],
      [-106.7, 101.7],
      [-106.6, 112.9],
      [-126.0, 113.5],
    ]);
    b.prism(eastAnnex, yBase, yDrumRoof, GRANITE, { top: PAL.roofDeck, reach: 'always', collide: true });

    // --- 3. Freestanding Curved Pink-Brown Granite Ring Beam on Tall Round Granite Columns (01.jpg, 02.jpg) ---
    // Sweeps around the entire visible S -> SW -> W -> NW -> N circular arc (angles 0.85 .. 4.75 rad)
    const aStart = 0.85;
    const aEnd = 4.75;
    const segs = 22;
    const ringPoly: P2[] = [];
    for (let i = 0; i <= segs; i++) {
      const a = lerp(aStart, aEnd, i / segs);
      ringPoly.push([cx + Math.cos(a) * rRingOut, cz + Math.sin(a) * rRingOut]);
    }
    for (let i = segs; i >= 0; i--) {
      const a = lerp(aStart, aEnd, i / segs);
      ringPoly.push([cx + Math.cos(a) * rRingIn, cz + Math.sin(a) * rRingIn]);
    }
    // 2.4 m tall freestanding curved granite ring beam floating cleanly at y = 33.4..35.8 (collide: false!)
    b.prism(clean(ringPoly, 0.02), yRingBot, yRingTop, GRANITE, {
      top: GRANITE_SHADE,
      bottom: GRANITE_SHADE,
      reach: 'always',
      collide: false,
    });
    // Subtle pale granite slab joint bands along outer ring beam face (01.jpg)
    for (let i = 0; i < segs; i++) {
      const a0 = lerp(aStart, aEnd, i / segs);
      const a1 = lerp(aStart, aEnd, (i + 1) / segs);
      const p0: P2 = [cx + Math.cos(a0) * (rRingOut + 0.03), cz + Math.sin(a0) * (rRingOut + 0.03)];
      const p1: P2 = [cx + Math.cos(a1) * (rRingOut + 0.03), cz + Math.sin(a1) * (rRingOut + 0.03)];
      const pl = new Plane(p1, p0);
      // Vertical slab joint line every segment (~4.3 m) & horizontal mid-course joint
      pl.rect(b, 0.02, 0.07, yRingBot + 0.04, yRingTop - 0.04, 0.02, GRANITE_JOINT, 'near');
      pl.rect(b, 0.04, pl.len - 0.04, yRingBot + 1.18, yRingBot + 1.24, 0.02, GRANITE_JOINT, 'near');
    }

    // Thin curved dark-teal cantilevered eyebrow canopy projecting ~2.2 m out from the inner drum under the ring (01.jpg)
    const canopyPoly: P2[] = [];
    for (let i = 0; i <= segs; i++) {
      const a = lerp(aStart + 0.15, aEnd - 0.15, i / segs);
      canopyPoly.push([cx + Math.cos(a) * (rDrum + 2.2), cz + Math.sin(a) * (rDrum + 2.2)]);
    }
    for (let i = segs; i >= 0; i--) {
      const a = lerp(aStart + 0.15, aEnd - 0.15, i / segs);
      canopyPoly.push([cx + Math.cos(a) * (rDrum - 0.1), cz + Math.sin(a) * (rDrum - 0.1)]);
    }
    b.prism(clean(canopyPoly, 0.02), yGlassTop - 0.55, yGlassTop - 0.38, CANOPY_TEAL, {
      top: BRACKET_DARK,
      bottom: CANOPY_TEAL,
      reach: 'mid',
      collide: false,
    });

    // Tall round pink-brown granite columns (0.9 m across, ~7 m apart) coming down into the grass mound + radial steel struts!
    const nCols = 13;
    for (let k = 0; k <= nCols; k++) {
      const a = lerp(aStart + 0.08, aEnd - 0.08, k / nCols);
      const colX = cx + Math.cos(a) * rCol;
      const colZ = cz + Math.sin(a) * rCol;
      const cg = site.ground(colX, colZ);
      // Smooth round granite column drum (radius 0.45 m) grounded into the lawn mound
      b.column(colX, colZ, 0.45, cg - 0.6, yRingBot + 0.08, GRANITE, 'always');
      // Radial dark-grey steel structural tie-beam bridging the 4 m open sky gap back to the inner drum (01.jpg!)
      const inX = cx + Math.cos(a) * rDrum;
      const inZ = cz + Math.sin(a) * rDrum;
      strut(b, [colX, yRingBot + 0.45, colZ], [inX, yGlassTop - 0.35, inZ], 0.24, 0.28, BRACKET_DARK, 'far');
      // Subtle granite column drum ring joints every ~1.5 m (01.jpg)
      for (let cy = cg + 1.4; cy < yRingBot - 0.5; cy += 1.55) {
        b.column(colX, colZ, 0.465, cy, cy + 0.04, GRANITE_JOINT, 'near');
      }
    }

    // --- 4. Bold Black `SSLS` Block Capitals on Granite Ring Beam Right of Centre (01.jpg) ---
    // Viewed from (-182.2, 137.8) looking NE, angle ~2.12 rad is right-of-centre facing SW directly at the viewer!
    const signA = 2.12;
    const alongSign: P2 = [Math.sin(signA), -Math.cos(signA)]; // left-to-right when facing SW; normal = [cos, sin]
    const sx = cx + Math.cos(signA) * (rRingOut + 0.14);
    const sz = cz + Math.sin(signA) * (rRingOut + 0.14);
    b.text('SSLS', {
      at: [sx - alongSign[0] * 1.4, yRingBot + 0.88, sz - alongSign[1] * 1.4],
      along: alongSign,
      height: 0.72,
      surface: PAL.signDark,
      font: 'helvetiker_bold',
      reach: 'far',
      depth: 0.12,
    });

    // --- 5. Freestanding Stepped Pink-Brown Granite Screen Wall Left of Drive + Covered Link (01.jpg left) ---
    // Clear of loop road w146926660 ([-181.1,98.4] -> [-178.4,101.9])
    const swA: P2 = [-174.2, 91.2];
    const swB: P2 = [-169.0, 97.6];
    const swL = dist2(swA, swB);
    const swG = Math.min(site.ground(swA[0], swA[1]), site.ground(swB[0], swB[1]));
    wallBox(b, swB, swA, 0, swL * 0.55, swG - 0.6, swG + 3.25, -0.25, 0.25, GRANITE, 'mid', true);
    wallBox(b, swB, swA, swL * 0.55, swL, swG - 0.6, swG + 2.35, -0.25, 0.25, GRANITE, 'mid', true);
    // Low covered walkway tucking behind the screen wall toward the drum entrance
    const cwMid: P2 = [-167.8, 95.8];
    const cwG = site.ground(cwMid[0], cwMid[1]);
    const cwRing = localRect(cwMid, [0.78, 0.62], -3.6, 3.6, -1.3, 1.3);
    b.prism(cwRing, cwG + 2.6, cwG + 2.84, POST_GREY, { top: POST_GREY, bottom: PAL.soffitLight, reach: 'mid', collide: false });

    // --- 6. Orange-Topped Cream Boulder-Like NUS Entrance Sign on the Loop Island (02.jpg) ---
    // Positioned cleanly on the grass island inside the loop drive west of w747392527
    const islX = -182.8;
    const islZ = 114.5;
    const islG = site.ground(islX, islZ);
    b.box([islX, islG - 0.2, islZ], [2.4, 1.35, 0.55], SIGN_BEIGE, { yaw: -0.45, reach: 'mid', collide: true });
    b.box([islX, islG + 1.15, islZ], [2.44, 0.35, 0.58], PAL.nusOrange, { yaw: -0.45, reach: 'mid', collide: false });

    // --- 7. Porch Lady-Palm Planters & Roadside Trees (01.jpg, 02.jpg) ---
    for (const [tx, tz, r, sp] of [
      [-167.5, 102.5, 1.8, 'palm'],
      [-161.0, 130.5, 2.0, 'shrub'],
      [-175.5, 100.0, 1.5, 'shrub'],
    ] as const) {
      b.trees.push({ x: tx, z: tz, radius: r, species: sp });
    }
  },
});
