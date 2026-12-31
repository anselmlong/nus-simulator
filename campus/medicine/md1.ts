import { clean, defineBuilding, dist2, lerp, offset, surf, type FacadeRecipe, type P2 } from '../../bake/builder.ts';
import { Plane } from '../parts.ts';
import { facing, groundRange, horizLouvres, PAL, wallBox, wallText } from './kit.ts';

/**
 * MD1 — Tahir Foundation Building (Yong Loo Lin School of Medicine).
 *
 * Calibrated against realism refs md1/01..03.jpg:
 * - Dense tall white aluminium fins (~0.7 m deep, spaced ~1.6 m) shifting sideways in stepped
 *   3-4 floor groups so diagonal slip lines cross the predominantly white-reading north facade,
 *   extending ~1.2 m above the roof as a crisp comb.
 * - Narrow recessed dark teal-grey glass between fins.
 * - Podium: bold projecting white metal band (~2.9 m high) stepping above a dark slate-grey stone
 *   band carrying pale metal `TAHIR FOUNDATION BUILDING` capitals, over a dark recessed colonnade
 *   with grey columns and west louvered annex bridging toward S9.
 * - East end (02.jpg): sleek plain glazed slab without vertical fins, beside MD2's stone wall.
 * - Ground passage (03.jpg): light grey stone portal wall with square bay openings, yellow-black
 *   height bar, and overhead steel utility/link bridge with `4.5m` clearance plate and pipes.
 */
const FIN_WHITE = surf('render', '#e6ecef');
const FIN_SHADE = surf('render', '#cdd7dc');
const PODIUM_GREY = surf('concrete', '#5b6468');
const PORTAL_STONE = surf('concrete', '#a9a7a3');
const TOWER_GLASS = surf('glass', '#184a62');
const EAST_GLASS = surf('glass', '#466475');
const FRAME = surf('metal', '#8d9ba3');
const SIGN_METAL = surf('sign', '#e3e8ec');
const HAZARD_YEL = surf('paint', '#e5b82e');
const HAZARD_BLK = surf('metal', '#22262a');
const BRIDGE_STEEL = surf('metal', '#5d656b');
const PIPE_GREY = surf('metal', '#c7cac6');

const TOWER_CURTAIN: FacadeRecipe = {
  kind: 'curtain',
  wall: FIN_WHITE,
  glass: TOWER_GLASS,
  spandrel: surf('glass', '#1c3e50'),
  bay: 1.6,
  sill: 0.45,
  head: 3.7,
  reveal: 0.14,
  mullion: { width: 0.08, depth: 0.1, surface: FRAME },
  endPier: 0.65,
};

const EAST_CURTAIN: FacadeRecipe = {
  kind: 'curtain',
  wall: PORTAL_STONE,
  glass: EAST_GLASS,
  spandrel: surf('glass', '#395262'),
  bay: 2.2,
  sill: 0.35,
  head: 3.75,
  reveal: 0.06,
  mullion: { width: 0.06, depth: 0.08, surface: PAL.midGrey },
  endPier: 0.4,
};

export default defineBuilding({
  id: 'medicine-md1',
  replaces: ['w141912739'],
  sources: [
    'realism refs md1/01.jpg: whole north face — dense white vertical fins (~0.7 m deep) shifting sideways in 3-4 floor stepped clusters, narrow dark teal glass, combed roof parapet, projecting white podium fascia over slate-grey stone band with TAHIR FOUNDATION BUILDING metal capitals, recessed ground colonnade, west louvered annex toward S9',
    'realism refs md1/02.jpg (2022): east end plain glass slab without fins beside MD2 stone wall',
    'realism refs md1/03.jpg (2019): ground passage light-grey stone portal wall with square bay openings, black-and-yellow height clearance bar, steel overhead utility/link bridge with 4.5m plate and pipes',
    'OSM w141912739 footprint (17 levels / ~68 m)',
  ],
  guesses: [
    'south and west upper elevations repeat the stepped vertical white fin curtain from the north face',
    'rooftop mechanical enclosure behind the combed fin parapet',
    'main interior lobby and uphill south retaining base below the podium datum',
  ],
  build(b, site) {
    const poly = clean(site.def('w141912739').poly);
    const g = groundRange(site, poly);
    const y0 = 20.4;
    const low = g.min - 1.5;
    const colH = 4.9; // dark recessed ground colonnade
    const stoneBandY0 = y0 + colH;
    const stoneBandY1 = stoneBandY0 + 2.4; // dark grey stone band carrying TAHIR FOUNDATION BUILDING
    const whiteBandY0 = stoneBandY1;
    const podTop = whiteBandY0 + 3.1; // bold white metal band (~10.4 m above plaza)
    const floors = 14; // 14 upper tower floors above 3-level podium = 17 storeys
    const floorH = 4.05;
    const towerTop = podTop + floors * floorH;

    // --- 1. Ground colonnade (inset dark glazed core behind stout grey piers) ---
    const core = offset(poly, -2.6);
    b.storeys(
      core,
      { y0, floors: 1, floorH: colH, base: low },
      {
        kind: 'curtain',
        wall: PODIUM_GREY,
        glass: PAL.glassDark,
        spandrel: PODIUM_GREY,
        bay: 2.2,
        sill: 0.15,
        head: colH - 0.3,
        reveal: 0.08,
        mullion: { width: 0.08, depth: 0.08, surface: PAL.darkGrey },
      },
    );

    // Dark slate-grey stone podium band wrapping the lower podium (y0+colH .. whiteBandY0)
    b.prism(offset(poly, 0.12), stoneBandY0, whiteBandY0, PODIUM_GREY, {
      bottom: PAL.soffitDark,
      top: false,
      reach: 'always',
    });
    // Back/uphill podium closure below stone band
    b.prism(offset(poly, -0.35), low, stoneBandY0, PODIUM_GREY, {
      top: false,
      bottom: false,
      reach: 'far',
    });
    // Bold projecting white aluminium-panelled podium band (01.jpg)
    b.prism(offset(poly, 0.42), whiteBandY0, podTop, FIN_WHITE, {
      bottom: PAL.soffitLight,
      top: PAL.roofDeck,
      reach: 'always',
      collide: false,
    });

    // North front colonnade piers, dark ribbon recess, and TAHIR FOUNDATION BUILDING sign (01.jpg)
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const c = poly[(i + 1) % poly.length];
      const L = dist2(a, c);
      if (facing(a, c, 0.3, -0.95, 0.7) && L > 40) {
        const nPiers = Math.max(5, Math.round(L / 7.2));
        for (let k = 0; k <= nPiers; k++) {
          const u = (L * k) / nPiers;
          wallBox(
            b,
            a,
            c,
            Math.max(0, u - 0.48),
            Math.min(L, u + 0.48),
            low,
            stoneBandY0,
            -1.6,
            0.12,
            surf('concrete', '#72797e'),
            'far',
            true,
          );
        }
        // Horizontal dark glazed louver/ribbon slit inside the stone band (01.jpg)
        b.glazing([a, c], {
          y0: stoneBandY0 + 0.95,
          y1: stoneBandY1 - 0.15,
          bay: 2.0,
          glass: PAL.glassDark,
          mullion: { width: 0.06, depth: 0.08, surface: PAL.darkGrey },
          reach: 'mid',
          collide: false,
        });
        // TAHIR FOUNDATION BUILDING pale metal capitals along lower edge of the grey stone band (01.jpg)
        wallText(b, a, c, 'TAHIR FOUNDATION BUILDING', {
          fromLeft: L * 0.56,
          y: stoneBandY0 + 0.22,
          height: 0.62,
          out: 0.22,
          spacing: 1.04,
          surface: SIGN_METAL,
          reach: 'far',
          depth: 0.08,
        });
        // MD1 ground entry column sign
        wallText(b, a, c, 'MD1', {
          fromLeft: L * 0.74,
          y: y0 + 2.8,
          height: 0.52,
          out: -0.08,
          surface: FIN_WHITE,
          reach: 'near',
        });
        // Subtle vertical panel seam grooves across the white podium fascia
        const wp = Plane.edge(a, c);
        for (let u = 3.0; u < L - 1.5; u += 3.0) {
          wp.rect(b, u, u + 0.05, whiteBandY0 + 0.06, podTop - 0.06, 0.45, FIN_SHADE, 'near');
        }
      }
    }

    // --- 2. Main 14-storey upper tower ---
    const towerPoly = offset(poly, -0.55);
    b.storeys(towerPoly, { y0: podTop, floors, floorH, parapet: 0.9 }, (a, c, len) => {
      // East end facing MD2 (02.jpg) is a sleek plain glazed slab without vertical fins!
      if (facing(a, c, 0.94, 0.34, 0.6)) return EAST_CURTAIN;
      if (len < 12 && !facing(a, c, 0.35, -0.94, 0.5)) return { ...TOWER_CURTAIN, kind: 'blank', wall: PODIUM_GREY };
      return TOWER_CURTAIN;
    });
    b.roof(towerPoly, towerTop, 0.9, PAL.roofDeck, FIN_WHITE);
    b.roofPlant(towerPoly, towerTop, PAL.louvreGrey);

    // --- 3. Signature dense stepped white vertical fins (01.jpg) ---
    // Grouped into 4 vertical bands (3-4 floors each) that slip sideways diagonally across the facade!
    const bands: [number, number][] = [
      [0, 3],
      [3, 7],
      [7, 11],
      [11, 14.32], // +1.3 m combed parapet past roof
    ];
    for (let i = 0; i < towerPoly.length; i++) {
      const a = towerPoly[i];
      const c = towerPoly[(i + 1) % towerPoly.length];
      const L = dist2(a, c);
      if (L < 12) continue;
      // Leave the east end plain glass as seen in 02.jpg!
      if (facing(a, c, 0.94, 0.34, 0.6)) continue;

      const isMain = facing(a, c, 0.34, -0.94, 0.5) || facing(a, c, -0.34, 0.94, 0.5);
      const spacing = isMain ? 1.56 : 2.6;
      const count = Math.max(2, Math.round(L / spacing));
      const step = L / count;
      const halfW = isMain ? 0.25 : 0.16;

      for (let bi = 0; bi < bands.length; bi++) {
        const [fl0, fl1] = bands[bi];
        const by0 = podTop + fl0 * floorH;
        const by1 = podTop + fl1 * floorH;
        // Horizontal slip offset per vertical cluster creates the diagonal stepped-strip rhythm of 01.jpg
        const slip = isMain ? ((bi % 2 === 0 ? 0 : 0.42) + bi * 0.14) * step : 0;
        for (let k = 0; k <= count; k++) {
          const uRaw = k * step + (k > 0 && k < count ? slip % step : 0);
          const u = Math.max(halfW, Math.min(L - halfW, uRaw));
          // Diagonal thickness modulation across the facade
          const diag = Math.floor((k * 0.18 + bi * 0.85) % 2);
          const depth = isMain ? (diag === 0 ? 0.74 : 0.56) : 0.52;
          const reach = k % 2 === 0 ? 'far' : 'mid';
          wallBox(b, a, c, u - halfW, u + halfW, by0, by1, 0.02, depth, FIN_WHITE, reach, false);
        }
        // Thin horizontal white slip-line transom marking the stepped band break
        if (bi > 0) {
          wallBox(b, a, c, 0, L, by0 - 0.16, by0 + 0.16, 0.02, 0.44, FIN_WHITE, 'mid', false);
        }
      }
    }

    // --- 4. West/NW 3-storey louvered annex wing bridging toward S9 (01.jpg right) ---
    const annex = clean([
      [406.5, 106.5],
      [421.2, 111.9],
      [417.0, 123.5],
      [402.3, 118.1],
    ]);
    b.prism(annex, stoneBandY0, y0 + 17.5, FIN_WHITE, { bottom: PAL.soffitLight, top: PAL.roofDeck, reach: 'far' });
    horizLouvres(b, annex[0], annex[1], 1.2, dist2(annex[0], annex[1]) - 1.2, stoneBandY0 + 1.2, y0 + 16.2, {
      step: 0.65,
      thick: 0.12,
      depth: 0.35,
      surface: PAL.louvreDark,
      reach: 'mid',
    });

    // --- 5. East ground passage portal & overhead steel pipe/link bridge (03.jpg) ---
    // East flank [499.1, 130.3] -> [504.5, 153.4]: light-grey stone portal wall with recessed loading bays
    const eA: P2 = [499.1, 130.3];
    const eB: P2 = [504.5, 153.4];
    const eL = dist2(eA, eB);
    const eG = Math.min(site.ground(eA[0], eA[1]), site.ground(eB[0], eB[1]));
    const portalTop = Math.max(eG + 6.8, podTop);
    const pWall = Plane.edge(eB, eA); // outward faces ESE (+x, -z)
    // Light grey stone portal fascia wrapping the ground bay level
    pWall.bar(b, 0.5, eL - 0.5, eG - 0.8, portalTop, -0.1, 0.55, PORTAL_STONE, 'far');
    // Two large recessed dark square portal openings with pale concrete jambs & yellow-black clearance bar
    for (const [u0, u1] of [
      [2.5, 9.2],
      [12.5, 18.8],
    ]) {
      pWall.bar(b, u0, u1, eG - 0.4, eG + 5.1, 0.5, 0.62, PAL.glassDark, 'mid');
      pWall.bar(b, u0 - 0.3, u0 + 0.25, eG - 0.4, eG + 5.3, 0.5, 0.72, FIN_WHITE, 'mid');
      pWall.bar(b, u1 - 0.25, u1 + 0.3, eG - 0.4, eG + 5.3, 0.5, 0.72, FIN_WHITE, 'mid');
      // Black-and-yellow striped height bar across opening head (03.jpg)
      const segs = 8;
      for (let s = 0; s < segs; s++) {
        const su0 = lerp(u0 + 0.3, u1 - 0.3, s / segs);
        const su1 = lerp(u0 + 0.3, u1 - 0.3, (s + 1) / segs);
        pWall.bar(b, su0, su1, eG + 4.75, eG + 4.95, 0.68, 0.86, s % 2 === 0 ? HAZARD_YEL : HAZARD_BLK, 'near');
      }
    }
    // Overhead steel pipe/utility link bridge crossing east from MD1 passage (03.jpg, collide: false)
    const brStart: P2 = [501.6, 138.5];
    const brEnd: P2 = [516.8, 144.2];
    const brL = dist2(brStart, brEnd);
    const brU: P2 = [(brEnd[0] - brStart[0]) / brL, (brEnd[1] - brStart[1]) / brL];
    const brN: P2 = [-brU[1], brU[0]];
    const brY = Math.max(site.ground(brStart[0], brStart[1]), site.ground(brEnd[0], brEnd[1])) + 4.75;
    const brMid: P2 = [lerp(brStart[0], brEnd[0], 0.5), lerp(brStart[1], brEnd[1], 0.5)];
    const brPts = clean([
      [brStart[0] - brN[0] * 1.1, brStart[1] - brN[1] * 1.1],
      [brEnd[0] - brN[0] * 1.1, brEnd[1] - brN[1] * 1.1],
      [brEnd[0] + brN[0] * 1.1, brEnd[1] + brN[1] * 1.1],
      [brStart[0] + brN[0] * 1.1, brStart[1] + brN[1] * 1.1],
    ]);
    b.prism(brPts, brY, brY + 0.45, BRIDGE_STEEL, { top: BRIDGE_STEEL, bottom: PAL.soffitDark, reach: 'mid', collide: false });
    // Side perforated parapet rails & insulated pale utility pipe along bridge side (03.jpg)
    for (const side of [-1.02, 1.02]) {
      const sA: P2 = [brStart[0] + brN[0] * side, brStart[1] + brN[1] * side];
      const sB: P2 = [brEnd[0] + brN[0] * side, brEnd[1] + brN[1] * side];
      const sp = new Plane(sA, sB);
      sp.bar(b, 0, brL, brY + 0.45, brY + 1.55, -0.06, 0.06, BRIDGE_STEEL, 'mid');
      sp.bar(b, 0, brL, brY + 0.55, brY + 0.92, 0.08, 0.42, PIPE_GREY, 'near');
    }
    // Small white-and-red 4.5m clearance plate centered on bridge side
    b.box([brMid[0] + brN[0] * 1.18, brY + 0.72, brMid[1] + brN[1] * 1.18], [0.68, 0.68, 0.08], PAL.signWhite, {
      yaw: Math.atan2(brU[1], brU[0]),
      reach: 'near',
      collide: false,
    });
  },
});
