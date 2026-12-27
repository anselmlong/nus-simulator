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
    // Keep Business Link road portal approach & median sightline (biz2-kv-01.jpg) clear of overgrown world trees
    clean([
      [-164.0, 402.0],
      [-126.0, 382.0],
      [-122.0, 336.0],
      [-158.0, 355.0],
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

    // Small hipped-roof security/drop-off kiosk tucked west of the left portal pier (biz2-kv-01.jpg), clear of the OSM bus shelter
    const [kx, kz] = wingPt(uTunnelWest + 4.0, -2.0);
    const gKiosk = site.ground(kx, kz);
    const yawKiosk = Math.atan2(uz, ux);
    b.box([kx, gKiosk, kz], [2.5, 2.55, 2.1], PAL.biz2PortalWall, { yaw: yawKiosk, collide: true, reach: 'near' });
    b.box([kx, gKiosk + 2.55, kz], [3.4, 0.25, 2.9], PAL.biz2KioskRoof, { yaw: yawKiosk, reach: 'mid' });
    b.box([kx, gKiosk + 2.8, kz], [2.2, 0.35, 1.9], PAL.biz2KioskRoof, { yaw: yawKiosk, reach: 'mid' });
    b.box([kx, gKiosk + 3.15, kz], [1.1, 0.28, 0.95], PAL.biz2KioskRoof, { yaw: yawKiosk, reach: 'near' });

    // --- 2. Four Continuous Upper Horizontal Bridge Storeys spanning OVER Business Link (yPortalTop .. yTop) ---
    // Flat acoustic bridge soffit closing the tunnel ceiling (yPortalTop .. yPortalTop + 0.55)
    b.prism(fp, yPortalTop - 0.1, yPortalTop + 0.55, PAL.biz2White, {
      bottom: PAL.soffitLight,
      collide: false,
      reach: 'always',
    });

    // Each storey reads white slab edge, railing, dark opening, then a brown screen hung from the slab above (biz2-kv-01.jpg)
    const SLAB = 0.62;
    const SCREEN = 1.3;
    const upperRecipe: FacadeRecipe = {
      kind: 'ribbon',
      wall: PAL.biz2White,
      glass: PAL.glassDark,
      bay: 2,
      sill: SLAB,
      head: floorH - SCREEN + 0.1,
      reveal: 0.65,
      mullion: { width: 0.06, depth: 0.07, surface: PAL.metalDark },
    };
    b.storeys(fp, { y0: yPortalTop, floors: upperFloors, floorH, parapet: atticH }, upperRecipe);

    // The road runs through two pier bays, one pier on its centre line
    const BAY = 8;
    const uMid = (uTunnelEast + uTunnelWest) / 2;
    for (let i = 0; i < fp.length; i++) {
      const a = fp[i];
      const c = fp[(i + 1) % fp.length];
      const L = dist2(a, c);
      if (L < 8) continue;
      wallBox(b, a, c, 0, L, yTop - 0.05, yTop + atticH, 0.0, 0.6, PAL.biz2White, 'always');
      if (L < 35) continue;
      for (let fl = 0; fl < upperFloors; fl++) {
        const fy = yPortalTop + fl * floorH;
        wallBox(b, a, c, 0, L, fy - 0.1, fy + SLAB, 0.0, 0.55, PAL.biz2White, 'far');
        wallBox(b, a, c, 0, L, fy + floorH - SCREEN, fy + floorH - 0.1, 0.36, 0.52, PAL.biz2BandDark, 'far');
        for (const h of [0.35, 0.7, 1.05]) wallBox(b, a, c, 0, L, fy + SLAB + h, fy + SLAB + h + 0.05, 0.46, 0.51, PAL.metalMid, h > 1 ? 'mid' : 'near');
      }
      const road = a === p3;
      const n = Math.round(L / BAY);
      const piers = road
        ? Array.from({ length: Math.floor(L / BAY) + 1 }, (_, k) => (uMid % BAY) + k * BAY).filter((u) => u < L - 0.5)
        : Array.from({ length: n + 1 }, (_, k) => Math.min(L - 0.46, Math.max(0.46, (L * k) / n)));
      for (const u of piers) {
        const foot = road && Math.abs(u - uMid) < 0.1 ? yRoad - 0.6 : yBase;
        wallBox(b, a, c, u - 0.46, u + 0.46, foot, yTop - 0.05, 0.02, 0.82, PAL.biz2Pier, 'always', true);
        // Slim hanger rods between the piers
        if (u + BAY / 2 < L) wallBox(b, a, c, u + BAY / 2 - 0.04, u + BAY / 2 + 0.04, yPortalTop + SLAB, yTop, 0.55, 0.62, PAL.metalDark, 'near');
      }
    }
    // The centre pier's twin at the far mouth of the tunnel
    wallBox(b, wingPt(uMid - 0.46, portalDepth), wingPt(uMid + 0.46, portalDepth), 0, 0.92, yRoad - 0.6, yPortalTop, -0.4, 0.4, PAL.biz2Pier, 'mid', true);

    b.roof(fp, yTop + atticH - 0.4, 0.4, PAL.roofDeck, PAL.biz2White);
    b.roofPlant(fp, yTop + atticH - 0.4, PAL.metalMid);

    // --- 3. Crisp Dark Charcoal `BIZ2` Signage on Upper Off-White Panel on East Curve (biz2-03.jpg) ---
    // Edge [1]->[2] (-166.8, 341.9) -> (-85.9, 371.7), outward normal (0.35, -0.94) facing NE Business Link bend
    wallText(b, fp[1], fp[2], 'BIZ2', {
      fromLeft: 26.0,
      y: yTop + 0.7,
      height: 0.9,
      out: 0.84,
      surface: PAL.signDark,
      font: 'helvetiker_bold',
      reach: 'far',
    });
  },
});
