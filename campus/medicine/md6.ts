import { clean, defineBuilding, dist2, edgeNormal, lerp, offset, surf, type FacadeRecipe, type P2, type P3 } from '../../bake/builder.ts';
import { groundRange, horizLouvres, localRect, outwardEdge, PAL, strut, wallBox, wallText } from './kit.ts';

/**
 * MD6 — Centre for Translational Medicine (CeTM), Yong Loo Lin School of Medicine (RMJM, 2012).
 *
 * Massing & facades calibrated against md6-01.jpg, md6-02.jpg, md6-03.jpg:
 * - Stepped 15-storey glazed research tower integrated with a lower 9-storey west academic wing
 *   and a recessed Level 5 collaboration terrace pocket.
 * - Deep dark-blue recessed glass atrium notch separating the SW blue-green glazed lab wing
 *   (with its 2-storey white vertical-ribbed mechanical band at L5-L6) from the sculptural
 *   stepped limestone precast Tetris blade walls & terracotta/charcoal louvred sky-garden cages.
 * - SE twin tall projecting metallic-louvre towers with TRUE open-grid mechanical crowns rising
 *   above the roof and exposed red diagonal fire-escape stairs behind the right bay, plus red/white
 *   `Medicine` parapet lettering visible from NUH Ambulance bay (md6-03.jpg).
 * - MD6 Plaza foreground: timber-baffle covered walkway + properly seated orange `#NUS` sculpture.
 */
const LIMESTONE = surf('concrete', '#c3beb7');
const LIMESTONE_SHADE = surf('concrete', '#a8a39c');
const LAB_GLASS = surf('glass', '#7ca09e');
const ATRIUM_GLASS = surf('glass', '#1d364d');
const MECH_WHITE = surf('render', '#e2e4e4');
const MECH_RIB = surf('metal', '#c7ccce');
const SUNSHADE = surf('metal', '#bcc6c8');
const FRAME = surf('metal', '#5d6b70');
const CHARCOAL_LOUVRE = surf('louvre', '#485057');
const TERRACOTTA = surf('louvre', '#95513c');
const FIRE_RED = surf('paint', '#c4322c');

const LAB_CURTAIN: FacadeRecipe = {
  kind: 'curtain',
  wall: MECH_WHITE,
  glass: LAB_GLASS,
  spandrel: surf('glass', '#58757a'),
  bay: 1.8,
  sill: 0.45,
  head: 3.65,
  reveal: 0.08,
  mullion: { width: 0.07, depth: 0.1, surface: FRAME },
  ledge: { depth: 0.55, thick: 0.12, at: 3.68, surface: SUNSHADE },
  endPier: 0.45,
};

export default defineBuilding({
  id: 'medicine-md6',
  replaces: ['w141912974'],
  sources: [
    'dossiers/medicine/md6-01.jpg: stepped limestone precast concrete blade walls with sky-garden recesses, terracotta-brown upper & charcoal-grey lower horizontal louvres, glazed wing with projecting frosted horizontal sunshades & recessed L5 terrace',
    'dossiers/medicine/md6-02.jpg: MD6 Plaza SW view — glazed wing + 2-storey white vertical-ribbed mechanical band, deep dark-blue recessed atrium notch, monumental stepped limestone pier with centered MD6 sign, timber-baffle covered walkway, orange #NUS lawn sign',
    'dossiers/medicine/md6-03.jpg: SE view from NUH Ambulance bay — glazed slab with Medicine sign, twin tall metallic louvre bays extending above roof as open-grid crowns, red steel diagonal fire-escape stairs behind right bay',
    'OSM w141912974 footprint (15 levels / 59.7 m); RMJM / NUS News (15-storey lab tower + 9-storey academic wing, L5 terrace)',
  ],
  guesses: [
    'north elevation facing MD5/MD11 repeats the glazed lab facade',
    '9-storey academic wing step-down mapped onto the projecting west lobe of w141912974',
    'rooftop chiller bay layout behind the open-grid mechanical crowns',
  ],
  build(b, site) {
    const poly = clean(site.def('w141912974').poly);
    const g = groundRange(site, poly);
    const y0 = 20.6;
    const low = g.min - 1.5;
    const floorH = 3.95;
    const floors = 15;
    const top = y0 + floors * floorH; // ~79.85 m (~59.3 m tall)

    // Split the OSM polygon into:
    // 1. Main 15-storey slender slab tower (east/south-west core + atrium notch carved cleanly back!)
    // 2. Stepped 9-storey west academic wing (NW lobe v1..v4: [580.9,134.8],[564.4,128.8],[557.9,147.1],[568.5,151.2])
    const westAcademicWing = clean([
      [580.89, 134.83],
      [564.43, 128.79],
      [557.92, 147.1],
      [568.47, 151.16],
      [574.5, 153.4],
      [582.5, 136.0],
    ]);
    // Main 15-storey tower footprint with a DEEP recessed dark-blue atrium canyon carved between
    // the SW glazed wing ([584.6, 179.7]) and the stepped limestone/terracotta wing ([594.8, 171.0] -> [615.5, 178.3])!
    const towerPoly = clean([
      [591.5, 105.88],
      [580.89, 134.83],
      [568.47, 151.16],
      [561.31, 171.31],
      [583.0, 179.1], // SW glazed wing SE corner
      [587.2, 167.2], // deep dark-blue atrium recess (west wall of canyon)
      [594.8, 169.9], // deep dark-blue atrium recess (back wall -> east side)
      [593.0, 174.9], // limestone wing inner corner stepping forward into plaza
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

    // --- 1. Double-height recessed dark-glazed ground podium & lobby colonnade (md6-02.jpg) ---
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
    // Slender round lobby colonnade columns beneath the overhanging SW glazed wing (md6-02.jpg left)
    for (const f of [0.15, 0.42, 0.68, 0.92]) {
      const cx = lerp(562.5, 582.5, f);
      const cz = lerp(170.5, 177.8, f);
      b.column(cx, cz, 0.34, site.ground(cx, cz) - 0.5, y0 + 2 * 3.8 + 0.1, LIMESTONE, 'mid');
    }

    // --- 2. 9-Storey West Academic Wing (RMJM stepped massing, L3..L9) ---
    const upperY0 = y0 + 2 * 3.8;
    const wingFloors = 7; // L3..L9 above 2-storey podium
    const wingTop = upperY0 + wingFloors * floorH;
    b.storeys(westAcademicWing, { y0: upperY0, floors: wingFloors, floorH, parapet: 0.9 }, LAB_CURTAIN);
    b.roof(westAcademicWing, wingTop, 0.9, PAL.roofDeck, MECH_WHITE);

    // --- 3. Main 15-Storey Glazed Lab Tower with Deep Recessed Dark-Blue Atrium Notch (md6-02.jpg) ---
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

    // --- 4. SW Glazed Lab Wing: 2-Storey White Vertical-Ribbed Mechanical Band (L5-L6) & L5 Shadow Reveal (md6-02.jpg) ---
    const [swGlazedA, swGlazedB] = outwardEdge([561.31, 171.31], [583.0, 179.1], -0.34, 0.94);
    const swGlazedL = dist2(swGlazedA, swGlazedB);
    const bandY0 = y0 + 5 * floorH;
    const bandY1 = y0 + 7 * floorH;
    wallBox(b, swGlazedA, swGlazedB, 0, swGlazedL, bandY0, bandY1, 0.05, 0.42, MECH_WHITE, 'far');
    // Fine vertical architectural ribs across the 2-storey white mechanical band (clearly visible in md6-02.jpg!)
    for (let u = 0.6; u < swGlazedL - 0.4; u += 0.95) {
      wallBox(b, swGlazedA, swGlazedB, u, u + 0.14, bandY0 + 0.1, bandY1 - 0.1, 0.4, 0.56, MECH_RIB, 'near');
    }
    // Crisp dark recessed shadow reveal line below the mechanical band & cantilevered white soffit above L4
    wallBox(b, swGlazedA, swGlazedB, 0, swGlazedL, bandY0 - 0.35, bandY0, 0.02, 0.25, PAL.darkGrey, 'mid');
    wallBox(b, swGlazedA, swGlazedB, 0, swGlazedL, bandY1, bandY1 + 0.28, 0.05, 0.65, MECH_WHITE, 'mid');

    // Bold red/white `Medicine` sign high on the south-facing glazed parapet (visible in md6-03.jpg!)
    wallText(b, swGlazedA, swGlazedB, 'Medicine', {
      fromLeft: 1.8,
      y: top - 2.3,
      height: 1.95,
      out: 0.46,
      spacing: 1.06,
      surface: FIRE_RED,
      reach: 'always',
      depth: 0.18,
    });

    // --- 5. Sculptural Stepped Limestone Precast Tetris Blade Walls + Terracotta/Charcoal Sky-Garden Louvres ---
    // Starts at [593.0, 174.9] (EAST of the recessed dark-blue atrium canyon!) -> [615.49, 178.33] (md6-01.jpg & md6-02.jpg!)
    const [sA, sB] = outwardEdge([593.0, 174.9], [615.49, 178.33], -0.15, 0.99);
    const sLen = dist2(sA, sB); // ~22.75 m
    // Four monumental stepped limestone blade walls dividing 3 deep louvred sky-garden bays (md6-01.jpg & md6-02.jpg!)
    // Note: standing outside facing sA->sB, sB ([593.0,174.9] atrium side) is on LEFT, sA ([615.5,178.3] SE side) is on RIGHT!
    const bladeFrac = [0.0, 0.33, 0.66, 0.94];
    for (let bi = 0; bi < bladeFrac.length; bi++) {
      const u = bladeFrac[bi] * sLen;
      // Leftmost atrium-facing pier (bi === 3, near sB!) is the signature thick monumental Tetris wall carrying `MD6`!
      const isAtriumPier = bi === bladeFrac.length - 1;
      const bw = isAtriumPier ? 1.85 : bi === 0 ? 1.55 : 1.25;
      const u0 = Math.min(u, sLen - bw);
      const u1 = u0 + bw;
      // Ground-to-L2 recessed column/base pier
      wallBox(b, sA, sB, u0, u1, low, y0 + 2 * 3.8, -0.4, 2.2, LIMESTONE, 'always', true);
      // L2-L5 lower limestone Tetris step (projects out 3.4 m; carries MD6 sign on the atrium pier!)
      wallBox(b, sA, sB, u0, u1, y0 + 2 * 3.8, y0 + 5 * floorH, -0.4, isAtriumPier ? 3.8 : 2.8, LIMESTONE, 'always', true);
      // L5-L8 middle Tetris step (alternating cantilevers create open sky-garden soffit pockets underneath!)
      wallBox(
        b,
        sA,
        sB,
        u0,
        u1,
        y0 + 5 * floorH,
        y0 + 8 * floorH,
        -0.4,
        bi % 2 === 0 ? 4.3 : 2.5,
        LIMESTONE,
        'always',
      );
      // L8-L11 upper-mid Tetris step (steps out dramatically on atrium pier matching md6-02.jpg!)
      wallBox(
        b,
        sA,
        sB,
        u0,
        u1,
        y0 + 8 * floorH,
        y0 + 11 * floorH,
        -0.4,
        bi % 2 === 0 ? 2.7 : 4.6,
        LIMESTONE,
        'always',
      );
      // L11-Crown rising +3.8 m past roof parapet
      wallBox(
        b,
        sA,
        sB,
        u0,
        u1,
        y0 + 11 * floorH,
        top + 3.8,
        -0.4,
        bi % 2 === 0 ? 4.1 : 3.2,
        LIMESTONE,
        'always',
      );
    }

    // Wide limestone horizontal return fascia carrying centered `MD6` sign on the atrium-side corner pier (md6-02.jpg right!)
    // Spans the leftmost pier & adjacent soffit beam (near sB, u = sLen - 4.2 .. sLen) at L2-L3
    wallBox(b, sA, sB, sLen - 4.6, sLen, y0 + 5.2, y0 + 8.6, -0.4, 3.85, LIMESTONE, 'always', false);
    wallText(b, sA, sB, 'MD6', {
      fromLeft: 1.55,
      y: y0 + 6.45,
      height: 0.62,
      out: 3.92,
      surface: PAL.signDark,
      reach: 'far',
      depth: 0.12,
    });

    // Stepped 3-storey terracotta-brown (upper) & charcoal-grey (lower) horizontal louvre sky-garden cages (md6-01.jpg!)
    // Each 3-storey cage steps in/out with a crisp limestone underside soffit slab — NO solid flush black backing wall!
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
        // Crisp limestone cantilever soffit tray underneath each 3-storey louvre box (clearly visible in md6-01.jpg!)
        wallBox(b, sA, sB, u0, u1, ty0 - 0.35, ty0, 0.2, tier.out + 0.55, LIMESTONE_SHADE, 'mid');
        // Deep recessed glazed/shaded sky-garden wall behind the louvres (leaves ~1.4 m airy sky-garden pocket!)
        wallBox(b, sA, sB, u0, u1, ty0, ty1, 0.35, 0.65, ATRIUM_GLASS, 'far');
        // Projecting horizontal terracotta or charcoal louvre slats on outriggers
        horizLouvres(b, sA, sB, u0, u1, ty0 + 0.1, ty1 - 0.1, {
          step: 0.68,
          thick: 0.16,
          depth: 0.65,
          out: tier.out,
          surface: tier.surf,
          reach: 'mid',
        });
      }
    }

    // --- 6. East/SE Twin Tall Projecting Metallic-Louvre Towers with Open-Grid Mechanical Crowns & Red Zigzag Stairs (md6-03.jpg) ---
    const eSegs: [P2, P2, boolean][] = [
      [...outwardEdge([615.49, 178.33], [623.54, 159.22], 0.92, 0.38), false],
      [...outwardEdge([623.54, 159.22], [623.73, 142.23], 1.0, 0.0), true],
    ];
    for (const [pa, pb, hasRedStair] of eSegs) {
      const L = dist2(pa, pb);
      const tAx: P2 = [(pb[0] - pa[0]) / L, (pb[1] - pa[1]) / L];
      const nAx = edgeNormal(pa, pb);
      const crownTop = top + 4.8;
      // Slim off-white limestone concrete edge fins framing each louvre tower up to crownTop
      wallBox(b, pa, pb, 0, 1.15, low, crownTop, -0.2, 2.5, LIMESTONE, 'always', true);
      wallBox(b, pa, pb, L - 1.15, L, low, crownTop, -0.2, 2.5, LIMESTONE, 'always', true);
      // Top crown cap beam
      wallBox(b, pa, pb, 0, L, crownTop - 0.45, crownTop, 0.0, 2.5, LIMESTONE, 'always');
      // Open-grid vertical steel mullions in the top mechanical crown (top .. crownTop — SKY VISIBLE THROUGH IT per md6-03.jpg!)
      const nGrid = 5;
      for (let k = 1; k < nGrid; k++) {
        const gu = lerp(1.15, L - 1.15, k / nGrid);
        wallBox(b, pa, pb, gu - 0.1, gu + 0.1, top - 0.2, crownTop - 0.4, 2.1, 2.45, PAL.louvreGrey, 'far');
      }
      // Horizontal metallic louvres across tower shaft (L2..roof) AND lighter spaced crown bars (roof..crownTop)
      horizLouvres(b, pa, pb, 1.15, L - 1.15, y0 + 2 * floorH, top, {
        step: 0.78,
        thick: 0.14,
        depth: 0.48,
        out: 1.95,
        surface: PAL.louvreGrey,
        reach: 'mid',
      });
      horizLouvres(b, pa, pb, 1.15, L - 1.15, top, crownTop - 0.5, {
        step: 0.95,
        thick: 0.12,
        depth: 0.36,
        out: 2.05,
        surface: LIMESTONE,
        reach: 'far',
      });
      // Recessed backing ONLY below roofline (top - 0.5), NEVER behind the open-grid top crown!
      wallBox(b, pa, pb, 1.15, L - 1.15, y0 + 2 * floorH, top - 0.5, 0.4, 0.7, ATRIUM_GLASS, 'far');

      // Exposed bright red steel DIAGONAL zigzag fire-escape stairs behind the right louvre bay (md6-03.jpg!)
      if (hasRedStair) {
        const pAt = (u: number, o: number, y: number): P3 => [
          pa[0] + tAx[0] * u + nAx[0] * o,
          y,
          pa[1] + tAx[1] * u + nAx[1] * o,
        ];
        for (let fl = 2; fl < floors; fl++) {
          const sy0 = y0 + fl * floorH;
          const syMid = sy0 + floorH * 0.5;
          const sy1 = sy0 + floorH;
          // Half-flight diagonal up-right, mid landing, half-flight diagonal up-left (true scissor/zigzag!)
          strut(b, pAt(2.4, 1.45, sy0), pAt(L - 2.4, 1.45, syMid), 0.26, 0.36, FIRE_RED, 'far');
          strut(b, pAt(L - 2.4, 1.45, syMid), pAt(2.4, 1.45, sy1), 0.26, 0.36, FIRE_RED, 'far');
          wallBox(b, pa, pb, 1.8, 3.2, sy0 - 0.12, sy0 + 0.16, 1.0, 1.7, FIRE_RED, 'mid');
          wallBox(b, pa, pb, L - 3.2, L - 1.8, syMid - 0.12, syMid + 0.16, 1.0, 1.7, FIRE_RED, 'mid');
        }
      }
    }

    // Also place red/white `Medicine` sign on the SE-facing glazed edge ([615.49, 178.33] -> [593.0, 174.9] upper south/SE parapet visible from NUH Ambulance bay md6-03.jpg!)
    // Note: from NUH Ambulance bay (~(690, 225) looking WNW), the visible glazed slab on the left is the SW/S face [561.3,171.3]->[583.0,179.1] where `Medicine` is already mounted cleanly!

    // --- 7. MD6 Plaza Foreground: Timber-Baffle Covered Walkway & Properly Seated Orange `#NUS` Sign (md6-02.jpg) ---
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

    // Freestanding bright orange `#NUS` sculptural sign on the open green MD6 Plaza lawn IN FRONT of the walkway (md6-02.jpg!)
    // Oriented parallel to the plaza viewing axis so `#NUS` faces SW directly toward MD6 Plaza camera & sits squarely on its plinth!
    const nusU: P2 = [0.955, 0.295]; // along left-to-right facing SW
    const nusStart: P2 = [581.2, 185.2];
    const nusWidth = 7.4; // full span of `#NUS` at height 1.52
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
  },
});
