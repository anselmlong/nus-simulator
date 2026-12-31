import {
  clean,
  defineBuilding,
  dist2,
  offset,
  surf,
  type FacadeRecipe,
  type P2,
  type P3,
} from '../../bake/builder.ts';
import { clipHalfPlane, groundRange, PAL, wallBox, wallText } from './kit.ts';

/**
 * BIZ2 (w54619697, 1 Business Link) — 6-storey 125 m bent concrete-frame bridge-slab spanning OVER Business Link.
 *
 * Rebuilt from .audit/realism/refs/biz2/01.jpg..06.jpg (2022–2023):
 * - 01.jpg (south-east tunnel front): 2-lane drive-through road portal with centre pier & yellow-black
 *   striped island block; cool grey-blue projecting piers (#a9adba, 0.6 m proud) framing white slab edges,
 *   light picket guard rails, and dense dark-grey slatted horizontal louvre veils (#4a4b52) over open
 *   corridors; left of tunnel a full-height 9 m blank crisp white wall (#e9eaee) pierced only by stacked
 *   narrow horizontal slots (3 x 0.4 m) near its right edge; open corner bay west of it with a bright
 *   yellow ceiling (#d9a93a) on the third floor; setback top storey with white guard rail & small black
 *   `BIZ2` lettering, topped by a thin overhanging metal eave with teal/green-blue fascia (#3f6e6a).
 * - 02.jpg, 03.jpg (east curve): crisp white facade with grey-blue piers, green-blue roof eave, and small
 *   black `BIZ2` lettering on the top east wing.
 * - 05.jpg (NW low foot): white walls with grey pilasters, dark ribbon windows, bright blue blinds (#2b5d9b)
 *   on the lowest floor, and twin outdoor AC units.
 * - 06.jpg (east end): bold tall white fin-like stair wall rising ~4 m above the roof with a sloped top
 *   and small slotted ventilation grille near its peak.
 */

const ID = 'w54619697';

const WALL_WHITE = surf('render', '#e9eaee');
const WALL_SHADE = surf('render', '#c8cbd2');
const PIER_BLUEGREY = surf('render', '#a9adba');
const LOUVRE_DARK = surf('louvre', '#4a4b52');
const CORRIDOR_DARK = surf('glass', '#1e2228');
const ROOF_TEAL = surf('metal', '#3f6e6a');
const ROOF_SOFFIT = surf('metal', '#363b40');
const YELLOW_SOFFIT = surf('paint', '#d9a93a');
const BLUE_BLIND = surf('glass', '#2b5d9b');
const RAIL_LIGHT = surf('metal', '#cfd3da');
const HAZARD_YELLOW = surf('paint', '#e5b822');

export default defineBuilding({
  id: 'biz-biz2',
  replaces: [ID],
  sources: [
    '.audit/realism/refs/biz2/01.jpg & 04.jpg (KartaView CC BY-SA 4.0, 2023): south tunnel elevation, cool grey-blue piers, slatted dark horizontal louvre veils, 9 m blank white wall with stacked slots left of tunnel, bright yellow 3rd-floor corner soffit, setback top storey with `BIZ2` letters, green-blue roof eave & centre pier island',
    '.audit/realism/refs/biz2/02.jpg & 03.jpg (KartaView CC BY-SA 4.0, 2022–2023): east wing with `BIZ2` letters, green-blue overhanging roof edge & planted bank',
    '.audit/realism/refs/biz2/05.jpg (KartaView CC BY-SA 4.0, 2023): low wing foot with grey pilasters, blue blinds on lowest floor & twin AC units',
    '.audit/realism/refs/biz2/06.jpg (KartaView CC BY-SA 4.0, 2022): tall sloped-top white stair fin wall with high slotted grille at the east end',
    'OSM w54619697 footprint (125 m bent slab, 6 storeys) & Business Link road alignment',
  ],
  guesses: [
    'courtyard face toward COM3, LT18 and LT19 repeats the white slab, grey-blue pier & slatted dark louvre rhythm',
    'flat roof deck with standard rooftop plant enclosures behind the setback top storey',
  ],
  clearTrees: [
    // Keep Business Link road portal approach & median sightline (01.jpg) clear of overgrown world trees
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

    // Business Link passes right through BIZ2's east wing at g = 17.5-18.0 m.
    // South edge [3->4]: (-93.0, 390.9) -> (-182.1, 358.1), L = 95.0 m.
    const p3 = fp[3]!;
    const p4 = fp[4]!;
    const wingL = dist2(p3, p4);
    const ux = (p4[0] - p3[0]) / wingL;
    const uz = (p4[1] - p3[1]) / wingL;
    const vx = -uz; // Points NNE into the building
    const vz = ux;
    const wingPt = (u: number, v: number): P2 => [p3[0] + ux * u + vx * v, p3[1] + uz * u + vz * v];

    const uTunnelEast = 42.2; // East wall of the 2-lane Business Link tunnel portal (~16 m clear opening)
    const uTunnelWest = 58.2; // West wall of the tunnel portal
    const uMid = (uTunnelEast + uTunnelWest) / 2;

    const yBase = g.min - 2.0; // ~14.8 m
    const yRoad = 17.5; // Business Link carriageway level under BIZ2
    const yPortalTop = 23.0; // Underside of bridge deck (~5.5 m clear headroom over Business Link)
    const floorH = 3.9; // 6 floors @ 3.9 m (BRIEF)
    const upperFloors = 4; // 4 full bridge storeys over Business Link + setback top floor (01.jpg)
    const yMainTop = yPortalTop + upperFloors * floorH; // 38.6 m
    const yTopFloor = yMainTop + 3.0; // 41.6 m (setback top storey under thin green-blue eave)

    // --- 1. Ground/Portal Level (yBase .. yPortalTop): SPLIT cleanly around Business Link tunnel ---
    const groundEast = clipHalfPlane(fp, wingPt(uTunnelEast, 0), [-ux, -uz]);
    const groundWest = clipHalfPlane(fp, wingPt(uTunnelWest, 0), [ux, uz]);

    const groundRecipe: FacadeRecipe = {
      kind: 'ribbon',
      wall: WALL_WHITE,
      glass: CORRIDOR_DARK,
      spandrel: WALL_WHITE,
      bay: 2.4,
      sill: 0.9,
      head: 3.4,
      reveal: 0.35,
      mullion: { width: 0.06, depth: 0.07, surface: PAL.metalDark },
    };
    const lowBlueBlindRecipe: FacadeRecipe = {
      ...groundRecipe,
      glass: BLUE_BLIND, // Lowest floor blue blinds seen in 05.jpg
    };

    for (const piece of [groundEast, groundWest]) {
      if (piece.length >= 3) {
        b.storeys(piece, { y0: yBase, floors: 1, floorH: yPortalTop - yBase }, (a, c) => {
          // NW wing lower windows carry bright blue blinds (05.jpg)
          const mx = (a[0] + c[0]) / 2;
          const mz = (a[1] + c[1]) / 2;
          return mx < -150 && mz < 355 ? lowBlueBlindRecipe : groundRecipe;
        });
      }
    }

    // Tunnel interior: pale-grey panelled portal side walls + red-brick west footpath + orange-top ISB plate
    const portalDepth = 20.6;
    const eastWallA = wingPt(uTunnelEast, 0);
    const eastWallB = wingPt(uTunnelEast, portalDepth);
    const westWallA = wingPt(uTunnelWest, portalDepth);
    const westWallB = wingPt(uTunnelWest, 0);
    wallBox(b, eastWallA, eastWallB, 0, portalDepth, yBase, yPortalTop, -0.15, 0.25, PAL.biz2PortalWall, 'mid', true);
    wallBox(b, westWallA, westWallB, 0, portalDepth, yBase, yPortalTop, -0.15, 0.25, PAL.biz2PortalWall, 'mid', true);

    const pathRing = clean([
      wingPt(uTunnelWest - 2.3, -1.0),
      wingPt(uTunnelWest - 0.1, -1.0),
      wingPt(uTunnelWest - 0.1, portalDepth + 1.0),
      wingPt(uTunnelWest - 2.3, portalDepth + 1.0),
    ]);
    b.prism(pathRing, yRoad - 0.5, yRoad + 0.22, PAL.concrete, { top: PAL.paverBrick, reach: 'mid', collide: false });
    b.floor(pathRing, yRoad + 0.22);

    const [busX, busZ] = wingPt(uTunnelWest - 0.35, 11.5);
    const yawTunnel = Math.atan2(vz, vx);
    b.box([busX, yRoad + 2.35, busZ], [0.08, 0.22, 0.85], PAL.nusOrange, { yaw: yawTunnel, reach: 'near', collide: false });
    b.box([busX, yRoad + 1.9, busZ], [0.08, 0.45, 0.85], PAL.signWhite, { yaw: yawTunnel, reach: 'near', collide: false });

    // Yellow-black striped island block protecting the centre tunnel pier (01.jpg), anchored to actual road terrain (pier already collides)
    const [ix, iz] = wingPt(uMid, -1.5);
    const gIsl = site.ground(ix, iz);
    const yawRoad = Math.atan2(uz, ux);
    b.box([ix, gIsl - 0.1, iz], [1.4, 0.72, 2.0], HAZARD_YELLOW, { yaw: yawRoad, reach: 'mid', collide: false });
    b.box([ix, gIsl + 0.62, iz], [1.44, 0.16, 2.04], PAL.signDark, { yaw: yawRoad, reach: 'mid', collide: false });
    b.box([ix, gIsl + 0.22, iz], [1.44, 0.14, 2.04], PAL.signDark, { yaw: yawRoad, reach: 'mid', collide: false });

    // Small hipped-roof security/drop-off kiosk tucked west of the left portal pier (01.jpg)
    const [kx, kz] = wingPt(uTunnelWest + 4.0, -2.0);
    const gKiosk = site.ground(kx, kz);
    b.box([kx, gKiosk, kz], [2.5, 2.55, 2.1], WALL_SHADE, { yaw: yawRoad, collide: false, reach: 'near' });
    b.box([kx, gKiosk + 2.55, kz], [3.4, 0.22, 2.9], PAL.biz2KioskRoof, { yaw: yawRoad, reach: 'mid', collide: false });
    b.box([kx, gKiosk + 2.77, kz], [2.1, 0.32, 1.8], PAL.biz2KioskRoof, { yaw: yawRoad, reach: 'mid', collide: false });

    // --- 2. Four Continuous Upper Bridge Storeys (yPortalTop .. yMainTop) ---
    b.prism(fp, yPortalTop - 0.1, yPortalTop + 0.5, WALL_WHITE, {
      bottom: PAL.soffitLight,
      collide: false,
      reach: 'always',
    });

    const SLAB = 0.52;
    const LOUVRE_H = 1.4;
    const upperRecipe: FacadeRecipe = {
      kind: 'ribbon',
      wall: WALL_WHITE,
      glass: CORRIDOR_DARK,
      bay: 2.0,
      sill: SLAB,
      head: floorH - 0.2,
      reveal: 0.72,
      mullion: { width: 0.06, depth: 0.07, surface: PAL.metalDark },
    };
    b.storeys(fp, { y0: yPortalTop, floors: upperFloors, floorH }, upperRecipe);

    // Architectural grid: cool grey-blue projecting piers, white slab edges, picket rail & slatted dark louvre veils
    const BAY = 7.6;
    const uBlank0 = uTunnelWest; // Blank 9 m white wall directly left of tunnel (01.jpg, 04.jpg)
    const uBlank1 = uTunnelWest + 9.4;

    for (let i = 0; i < fp.length; i++) {
      const a = fp[i]!;
      const c = fp[(i + 1) % fp.length]!;
      const L = dist2(a, c);
      if (L < 8) continue;
      const road = a === p3;

      if (L >= 35) {
        // Long wing runs: slab edges, light picket rail, and slatted dark-grey horizontal louvre veils (01.jpg)
        const segs: [number, number][] = road
          ? [
              [0, uBlank0],
              [uBlank1, L],
            ]
          : [[0, L]];

        for (let fl = 0; fl < upperFloors; fl++) {
          const fy = yPortalTop + fl * floorH;
          for (const [s0, s1] of segs) {
            // White slab edge
            wallBox(b, a, c, s0, s1, fy - 0.08, fy + SLAB, 0.0, 0.52, WALL_WHITE, 'far');
            // On the 3rd-floor open corner bay west of the blank white wall, leave out dark louvres so the bright yellow ceiling shines (01.jpg, 04.jpg)
            const louvreEnd = road && fl === 1 && s0 >= uBlank1 ? Math.min(s1, uBlank1 + 8.0) : s1;
            if (louvreEnd - s0 > 1.0) {
              const ly0 = fy + floorH - LOUVRE_H;
              const ly1 = fy + floorH - 0.08;
              wallBox(b, a, c, s0, louvreEnd, ly0, ly1, 0.24, 0.34, LOUVRE_DARK, 'far');
              for (let k = 0; k < 5; k++) {
                const sy = ly0 + (k / 5) * (ly1 - ly0);
                wallBox(b, a, c, s0, louvreEnd, sy, sy + 0.11, 0.38, 0.56, LOUVRE_DARK, k % 2 === 0 ? 'mid' : 'near');
              }
            }
            // Light horizontal picket rail above the white slab edge
            wallBox(b, a, c, s0, s1, fy + SLAB + 0.95, fy + SLAB + 1.03, 0.44, 0.5, RAIL_LIGHT, 'mid');
            wallBox(b, a, c, s0, s1, fy + SLAB + 0.48, fy + SLAB + 0.53, 0.44, 0.49, RAIL_LIGHT, 'near');
          }
        }
      }

      // Cool grey-blue projecting structural piers (#a9adba, 0.62 m proud)
      const n = Math.round(L / BAY);
      const piers = road
        ? Array.from({ length: Math.floor(L / BAY) + 1 }, (_, k) => (uMid % BAY) + k * BAY).filter(
            (u) => u < L - 0.5 && !(u > uBlank0 + 0.8 && u < uBlank1 - 0.8),
          )
        : Array.from({ length: n + 1 }, (_, k) => Math.min(L - 0.46, Math.max(0.46, (L * k) / n)));

      for (const u of piers) {
        const foot = road && Math.abs(u - uMid) < 0.2 ? yRoad - 0.6 : yBase;
        wallBox(b, a, c, u - 0.42, u + 0.42, foot, yMainTop + 0.05, 0.02, 0.66, PIER_BLUEGREY, 'always', true);
      }
    }

    // Centre pier's twin at the far mouth of the tunnel
    wallBox(
      b,
      wingPt(uMid - 0.42, portalDepth),
      wingPt(uMid + 0.42, portalDepth),
      0,
      0.84,
      yRoad - 0.6,
      yPortalTop,
      -0.36,
      0.36,
      PIER_BLUEGREY,
      'mid',
      true,
    );

    // --- 3. Signature 9 m Blank White Wall with Stacked Horizontal Slots & Yellow Corner Soffit (01.jpg, 04.jpg) ---
    // Full-height crisp white concrete wall immediately left (west) of the tunnel
    wallBox(b, p3, p4, uBlank0, uBlank1, yBase, yTopFloor - 0.1, 0.02, 0.64, WALL_WHITE, 'always', true);
    // Stacked narrow horizontal dark slots (3.0 x 0.4 m) near the tunnel-side edge of the blank wall
    for (let fl = 0; fl <= upperFloors; fl++) {
      const sy = yPortalTop + fl * floorH - 1.1;
      wallBox(b, p3, p4, uBlank0 + 0.7, uBlank0 + 3.6, sy, sy + 0.42, 0.62, 0.7, CORRIDOR_DARK, 'mid');
    }
    // Bright ochre-yellow 3rd-floor soffit (#d9a93a) visible in the open corner bay west of the blank wall (01.jpg, 04.jpg)
    const yYellow = yPortalTop + 2 * floorH - 0.32;
    wallBox(b, p3, p4, uBlank1 + 0.1, wingL - 1.5, yYellow, yYellow + 0.32, -3.2, 0.56, YELLOW_SOFFIT, 'far');

    // --- 4. Setback Top Storey, White Guard Rail & Thin Overhanging Teal/Green-Blue Roof Eave (01.jpg, 03.jpg) ---
    const setback = offset(fp, -1.0);
    if (setback.length >= 3) {
      b.storeys(setback, { y0: yMainTop, floors: 1, floorH: yTopFloor - yMainTop }, {
        kind: 'ribbon',
        wall: WALL_WHITE,
        glass: CORRIDOR_DARK,
        spandrel: WALL_WHITE,
        bay: 2.2,
        sill: 0.9,
        head: 2.4,
        reveal: 0.25,
        mullion: { width: 0.06, depth: 0.06, surface: PAL.metalDark },
      });
    }
    // White guard rail along the setback terrace ledge (01.jpg, 03.jpg)
    b.railing(fp, yMainTop + 0.05, 1.05, WALL_WHITE, null, true);
    // Thin overhanging metal eave with dark underside & signature green-blue edge (#3f6e6a, collide: false)
    const eave = offset(fp, 0.95);
    b.prism(eave, yTopFloor - 0.1, yTopFloor + 0.22, ROOF_TEAL, {
      top: PAL.roofDeck,
      bottom: ROOF_SOFFIT,
      collide: false,
      reach: 'always',
    });
    b.roof(setback.length >= 3 ? setback : fp, yTopFloor + 0.18, 0.2, PAL.roofDeck, ROOF_TEAL);
    b.roofPlant(setback.length >= 3 ? setback : fp, yTopFloor + 0.18, PAL.metalMid);

    // --- 5. East End Bold Sloped-Top White Stair Fin Wall with High Slotted Grille (06.jpg) ---
    // Edge [2->3]: (-85.9, 371.7) -> (-93.0, 390.9), L = 20.5 m, facing ESE
    const eA = fp[2]!;
    const eB = fp[3]!;
    const eL = dist2(eA, eB);
    const ex = (eB[0] - eA[0]) / eL;
    const ez = (eB[1] - eA[1]) / eL;
    const enx = ez; // outward ESE normal
    const enz = -ex;
    const finPt = (u: number, out: number, y: number): P3 => [
      eA[0] + ex * u + enx * out,
      y,
      eA[1] + ez * u + enz * out,
    ];
    const fU0 = 3.2;
    const fU1 = 17.8;
    const yFinLo = yTopFloor + 0.5;
    const yFinHi = yTopFloor + 4.4; // Rises ~4 m taller than roof at SE peak (06.jpg!)
    // Rectangular lower shaft + sloped triangular crown (solid 1.1 m thick wall, no zero-thickness faces)
    wallBox(b, eA, eB, fU0, fU1, yBase, yFinLo, 0.0, 1.1, WALL_WHITE, 'always', true);
    const o0 = 0.0;
    const o1 = 1.1;
    // Front & back sloped triangular cheeks
    b.face([finPt(fU0, o1, yFinLo), finPt(fU1, o1, yFinLo), finPt(fU1, o1, yFinHi)], [enx, 0, enz], WALL_WHITE, 'always');
    b.face([finPt(fU1, o0, yFinLo), finPt(fU0, o0, yFinLo), finPt(fU1, o0, yFinHi)], [-enx, 0, -enz], WALL_WHITE, 'always');
    // Vertical SE peak edge & sloped top coping
    b.face(
      [finPt(fU1, o0, yFinLo), finPt(fU1, o1, yFinLo), finPt(fU1, o1, yFinHi), finPt(fU1, o0, yFinHi)],
      [ex, 0, ez],
      WALL_WHITE,
      'always',
    );
    b.face(
      [finPt(fU0, o0, yFinLo), finPt(fU1, o0, yFinHi), finPt(fU1, o1, yFinHi), finPt(fU0, o1, yFinLo)],
      [-ex * 0.25, 0.96, -ez * 0.25],
      WALL_SHADE,
      'always',
    );
    // Small dark slotted ventilation grille near the peak (06.jpg)
    wallBox(b, eA, eB, fU1 - 2.6, fU1 - 0.8, yFinHi - 1.4, yFinHi - 0.65, 1.08, 1.16, LOUVRE_DARK, 'mid');

    // --- 6. `BIZ2` Black Signage on BOTH South Front & East Wing (01.jpg, 02.jpg) ---
    // White rooftop parapet sign wall rising above the south roof eave right of the tunnel (01.jpg!)
    wallBox(b, p3, p4, 30.0, 44.0, yTopFloor + 0.15, yTopFloor + 3.3, -2.2, -1.0, WALL_WHITE, 'always', true);
    wallText(b, p3, p4, 'BIZ2', {
      fromLeft: 56.5,
      y: yTopFloor + 1.75,
      height: 0.92,
      out: -0.9,
      surface: PAL.signDark,
      font: 'helvetiker_bold',
      depth: 0.08,
      reach: 'always',
    });
    // East/NE Business Link wing crisp white sign panel + black `BIZ2` letters (02.jpg)
    wallBox(b, fp[1]!, fp[2]!, 52.0, 66.0, yMainTop - 1.6, yMainTop + 0.4, 0.02, 0.58, WALL_WHITE, 'far');
    wallText(b, fp[1]!, fp[2]!, 'BIZ2', {
      fromLeft: 25.0,
      y: yMainTop - 1.05,
      height: 0.9,
      out: 0.66,
      surface: PAL.signDark,
      font: 'helvetiker_bold',
      depth: 0.08,
      reach: 'far',
    });

    // --- 7. Twin AC Outdoor Units at NW Low Wing Foot (05.jpg) & Clipped Verge Shrubs (01.jpg) ---
    const [ac1x, ac1z] = wingPt(wingL - 2.0, 22.0);
    const gAc = site.ground(ac1x, ac1z);
    for (const off of [0, 1.25]) {
      b.box([ac1x + vx * off, gAc, ac1z + vz * off], [0.7, 1.5, 0.95], WALL_WHITE, { yaw: yawRoad, reach: 'near' });
      b.box([ac1x + vx * off + ux * 0.36, gAc + 0.2, ac1z + vz * off + uz * 0.36], [0.06, 1.1, 0.72], LOUVRE_DARK, {
        yaw: yawRoad,
        reach: 'near',
      });
    }
    // Row of clipped cone bushes & low hedge left of the tunnel approach (01.jpg, clear of Business Link road)
    b.planting(
      clean([
        wingPt(uTunnelWest + 1.8, -5.0),
        wingPt(uTunnelWest + 12.0, -5.0),
        wingPt(uTunnelWest + 12.0, -14.0),
        wingPt(uTunnelWest + 1.8, -14.0),
      ]),
      { size: 1.3, density: 1.3 },
    );
  },
});
