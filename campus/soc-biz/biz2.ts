import {
  clean,
  defineBuilding,
  dist2,
  type FacadeRecipe,
  type P2,
} from '../../bake/builder.ts';
import { clipHalfPlane, groundRange, PAL, wallBox, wallText } from './kit.ts';

/**
 * BIZ2 (w54619697, 1 Business Link) — 6-storey 125 m bent concrete-frame bridge-slab spanning OVER Business Link!
 *
 * Synthesizes:
 * - biz2-kv-01.jpg (2023): dramatic head-on view along Business Link into the massive 2-lane rectangular
 *   drive-through road tunnel/portal carrying 4 full horizontal upper storeys cleanly over Business Link!
 *   Strong vertical+horizontal grid: projecting off-white concrete piers (~7.6 m rhythm) rising continuously
 *   into a thick continuous off-white top attic/parapet fascia (~2.3 m tall), framing bold horizontal
 *   dark brown-grey ribbed balcony parapet bands (#49464B) alternating with deeply recessed shaded
 *   corridor/window slots & dark vertical railings; small grey-roofed security/drop-off kiosk on left pier.
 * - biz2-kv-02.jpg (2019): interior of the Business Link road tunnel portal — pale-grey panelled side walls,
 *   flat acoustic soffit, brick-paved footpath inside the portal, and mounted orange-top ISB bus-stop plate.
 * - biz2-03.jpg (2023): east/NE Business Link curve with crisp dark charcoal `BIZ2` wall signage painted on
 *   the upper off-white bay panel.
 */

const ID = 'w54619697';

export default defineBuilding({
  id: 'biz-biz2',
  replaces: [ID],
  sources: [
    'dossiers/biz/biz2-kv-01.jpg: 2023 full south elevation bridging over Business Link, 2-lane road portal, projecting off-white piers, thick white roof fascia, dark brown-grey ribbed balcony bands, left security kiosk',
    'dossiers/biz/biz2-kv-02.jpg: 2019 road tunnel interior, pale-grey panelled portal walls, brick footpath & orange-top BIZ 2 ISB bus stop sign',
    'dossiers/biz/biz2-03.jpg: 2023 east/NE curve with dark charcoal `BIZ2` signage on upper white concrete panel',
    'OSM w54619697 footprint (125 m bent slab, 6 storeys / 24.0 m) & Business Link road alignment',
  ],
  guesses: [
    'north-west courtyard face abutting COM3 and LT 18/19 repeats the off-white pier & dark horizontal parapet rhythm',
    'flat roof deck with standard rooftop plant enclosures behind the thick white parapet fascia',
  ],
  clearTrees: [
    // Keep Business Link road portal approach & exit clear of generic trees
    clean([
      [-150.0, 385.0],
      [-126.0, 376.0],
      [-122.0, 336.0],
      [-146.0, 345.0],
    ]),
  ],
  build(b, site) {
    const def = site.def(ID);
    const fp = clean(def.poly);
    const g = groundRange(site, fp);

    // Business Link passes right through BIZ2's east wing at g = 17.5-17.8 m!
    // South edge of east wing: fp[3] (-93.0, 390.9) -> fp[4] (-182.1, 358.1), L = 95.0 m.
    // Business Link crosses at u = 50.0..51.7 m along [3]->[4].
    const p3 = fp[3];
    const p4 = fp[4];
    const wingL = dist2(p3, p4);
    const ux = (p4[0] - p3[0]) / wingL;
    const uz = (p4[1] - p3[1]) / wingL;
    const vx = -uz; // Points NNE into the building
    const vz = ux;
    const wingPt = (u: number, v: number): P2 => [p3[0] + ux * u + vx * v, p3[1] + uz * u + vz * v];

    const uTunnelEast = 42.2; // East wall of the 2-lane Business Link tunnel portal (~16 m clear opening)
    const uTunnelWest = 58.2; // West wall of the tunnel portal

    const yBase = g.min - 2.0; // 14.7 m
    const yRoad = 17.5; // Business Link carriageway level under BIZ2
    const yPortalTop = 23.4; // Underside of bridge deck (~5.9 m clear headroom over Business Link!)
    const floorH = 4.3;
    const upperFloors = 4; // 4 full horizontal upper storeys bridging cleanly over Business Link (biz2-kv-01.jpg!)
    const yTop = yPortalTop + upperFloors * floorH; // 40.6 m (~23.1 m above Business Link)
    const atticH = 2.35; // Thick continuous off-white top attic/parapet fascia (biz2-kv-01.jpg, biz2-03.jpg)

    // --- 1. Ground/Portal Level (yBase .. yPortalTop): SPLIT cleanly around Business Link tunnel! ---
    const groundEast = clipHalfPlane(fp, wingPt(uTunnelEast, 0), [-ux, -uz]);
    const groundWest = clipHalfPlane(fp, wingPt(uTunnelWest, 0), [ux, uz]);

    const groundRecipe: FacadeRecipe = {
      kind: 'punched',
      wall: PAL.biz2White,
      glass: PAL.glassDark,
      bay: 7.6,
      open: 0.45,
      sill: 1.0,
      head: 3.8,
      reveal: 0.4,
      fins: { every: 1, depth: 0.45, width: 0.72, surface: PAL.biz2White },
    };

    for (const piece of [groundEast, groundWest]) {
      if (piece.length >= 3) {
        b.storeys(piece, { y0: yBase, floors: 1, floorH: yPortalTop - yBase }, groundRecipe);
      }
    }

    // Tunnel interior details (biz2-kv-01.jpg, biz2-kv-02.jpg):
    // Smooth pale-grey panelled portal side walls lining the road tunnel
    const portalDepth = 20.6;
    const eastWallA = wingPt(uTunnelEast, 0);
    const eastWallB = wingPt(uTunnelEast, portalDepth);
    const westWallA = wingPt(uTunnelWest, portalDepth);
    const westWallB = wingPt(uTunnelWest, 0);
    wallBox(b, eastWallA, eastWallB, 0, portalDepth, yBase, yPortalTop, -0.15, 0.25, PAL.biz2PortalWall, 'mid', true);
    wallBox(b, westWallA, westWallB, 0, portalDepth, yBase, yPortalTop, -0.15, 0.25, PAL.biz2PortalWall, 'mid', true);

    // Raised red-brick pedestrian footpath inside the west side of the tunnel (BIZ 2 ISB stop, biz2-kv-02.jpg)
    const pathRing = clean([
      wingPt(uTunnelWest - 2.3, -1.0),
      wingPt(uTunnelWest - 0.1, -1.0),
      wingPt(uTunnelWest - 0.1, portalDepth + 1.0),
      wingPt(uTunnelWest - 2.3, portalDepth + 1.0),
    ]);
    b.prism(pathRing, yRoad - 0.5, yRoad + 0.22, PAL.concrete, { top: PAL.paverBrick, reach: 'mid', collide: false });
    b.floor(pathRing, yRoad + 0.22);

    // Mounted orange-top ISB bus-stop plate inside the west portal wall (biz2-kv-02.jpg)
    const [busX, busZ] = wingPt(uTunnelWest - 0.35, 11.5);
    const yawTunnel = Math.atan2(vz, vx);
    b.box([busX, yRoad + 2.35, busZ], [0.08, 0.22, 0.85], PAL.nusOrange, { yaw: yawTunnel, reach: 'near' });
    b.box([busX, yRoad + 1.9, busZ], [0.08, 0.45, 0.85], PAL.signWhite, { yaw: yawTunnel, reach: 'near' });

    // Small grey-roofed security/drop-off kiosk tucked against the left (west) portal pier on the south approach (biz2-kv-01.jpg)
    const [kx, kz] = wingPt(uTunnelWest + 2.6, -2.1);
    const gKiosk = site.ground(kx, kz);
    b.box([kx, gKiosk, kz], [2.6, 2.55, 2.2], PAL.biz2PortalWall, { yaw: Math.atan2(uz, ux), collide: true, reach: 'near' });
    b.box([kx, gKiosk + 2.55, kz], [3.4, 0.32, 3.0], PAL.biz2KioskRoof, { yaw: Math.atan2(uz, ux), reach: 'mid' });

    // --- 2. Four Continuous Upper Horizontal Bridge Storeys spanning OVER Business Link (yPortalTop .. yTop) ---
    // Flat acoustic bridge soffit closing the tunnel ceiling (yPortalTop .. yPortalTop + 0.55)
    b.prism(fp, yPortalTop - 0.1, yPortalTop + 0.55, PAL.biz2White, {
      bottom: PAL.soffitLight,
      collide: false,
      reach: 'always',
    });

    // Recessed dark-glazed / open-corridor body with bold off-white structural piers every ~7.6 m
    const upperRecipe: FacadeRecipe = {
      kind: 'ribbon',
      wall: PAL.biz2White,
      glass: PAL.glassDark,
      spandrel: PAL.biz2BandDark,
      bay: 1.9,
      sill: 1.45,
      head: 3.75,
      reveal: 0.65,
      fins: { every: 4, depth: 0.72, width: 0.74, surface: PAL.biz2White },
      ledge: { depth: 0.35, thick: 0.22, at: 0.0, surface: PAL.biz2White },
      mullion: { width: 0.06, depth: 0.07, surface: PAL.metalDark },
    };
    b.storeys(fp, { y0: yPortalTop, floors: upperFloors, floorH, parapet: atticH }, upperRecipe);

    // Bold dark brown-grey ribbed horizontal balcony parapet bands (#49464B) + continuous thick off-white roof attic fascia (biz2-kv-01.jpg, biz2-03.jpg)
    for (let i = 0; i < fp.length; i++) {
      const a = fp[i];
      const c = fp[(i + 1) % fp.length];
      const L = dist2(a, c);
      if (L < 8) continue;
      // Continuous thick off-white top attic/parapet band wrapping the entire curve!
      wallBox(b, a, c, 0, L, yTop - 0.15, yTop + atticH, 0.0, 0.62, PAL.biz2White, 'always');
      // Continuous off-white bridge soffit beam right above the road portal
      wallBox(b, a, c, 0, L, yPortalTop - 0.1, yPortalTop + 0.75, 0.0, 0.55, PAL.biz2White, 'always');

      // On every long facade (L > 35 m), add crisp dark brown-grey horizontal parapet bands & vertical off-white piers
      if (L > 35) {
        for (let fl = 0; fl < upperFloors; fl++) {
          const yBand0 = yPortalTop + fl * floorH + 0.25;
          wallBox(b, a, c, 0.4, L - 0.4, yBand0, yBand0 + 1.35, 0.04, 0.38, PAL.biz2BandDark, 'mid');
          // Thin horizontal dark railing bar above each parapet band
          wallBox(b, a, c, 0.4, L - 0.4, yBand0 + 1.85, yBand0 + 1.94, 0.1, 0.2, PAL.metalDark, 'near');
        }
        // Projecting off-white structural piers running uninterrupted from portal beam to top attic fascia!
        const nPiers = Math.max(2, Math.round(L / 7.8));
        for (let k = 0; k <= nPiers; k++) {
          const u = (L * k) / nPiers;
          const u0 = Math.max(0, u - 0.38);
          const u1 = Math.min(L, u + 0.38);
          wallBox(b, a, c, u0, u1, yPortalTop - 0.1, yTop + atticH, 0.02, 0.76, PAL.biz2White, 'always');
        }
      }
    }

    b.roof(fp, yTop + atticH - 0.4, 0.4, PAL.roofDeck, PAL.biz2White);
    b.roofPlant(fp, yTop + atticH - 0.4, PAL.metalMid);

    // --- 3. Crisp Dark Charcoal `BIZ2` Signage on Upper Off-White Panel on East Curve (biz2-03.jpg) ---
    // Edge [1]->[2] (-166.8, 341.9) -> (-85.9, 371.7), outward normal (0.35, -0.94) facing NE Business Link bend
    wallText(b, fp[1], fp[2], 'BIZ2', {
      fromLeft: 26.0,
      y: yTop + 0.65,
      height: 1.05,
      out: 0.72,
      surface: PAL.signDark,
      font: 'helvetiker_bold',
      reach: 'far',
    });
    // Also place `BIZ2` on the south approach parapet above the Business Link portal
    wallText(b, fp[3], fp[4], 'BIZ2', {
      fromLeft: wingL - uTunnelWest + 4.5,
      y: yTop + 0.65,
      height: 1.05,
      out: 0.72,
      surface: PAL.signDark,
      font: 'helvetiker_bold',
      reach: 'far',
    });
  },
});
