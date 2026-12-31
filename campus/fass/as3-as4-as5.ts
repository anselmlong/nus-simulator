import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  offset,
  surf,
  type P2,
  type P3,
} from '../../bake/builder.ts';
import { barrelRoof, facing, groundRange, localRect, PAL, strut, sunshadeBand, wallBox, wallText } from './kit.ts';

/**
 * AS3 (w142077984), AS4 (w142078389), and AS5 (w142080062) — 2023 repainted FASS white-rendered
 * academic blocks with bold slate-blue horizontal slab bands, AS3's sloped-top lift tower &
 * yellow corridor portals, AS4's sweeping wave-front white waffle canopy, and AS5's timber-look
 * louvre packs & bright blue zigzag exterior fire stair.
 */

const AS3_ID = 'w142077984';
const AS4_ID = 'w142078389';
const AS5_ID = 'w142080062';

const C = {
  white: surf('render', '#e4e6ea'),
  whiteAS4: surf('render', '#e6e8ee'),
  canopyWhite: surf('render', '#f0efeb'),
  canopyShade: surf('render', '#cfc4b8'),
  slateAS3: surf('render', '#50586c'),
  slateAS4: surf('render', '#5b616b'),
  slateAS5: surf('render', '#4c5468'),
  frameDark: surf('metal', '#24272c'),
  yellowAS3: surf('paint', '#d2a32f'),
  yellowAS5: surf('paint', '#c9a24a'),
  slatTimber: surf('louvre', '#6b5a54'),
  blueStair: surf('metal', '#2e86b5'),
  roofArched: surf('metal', '#6e8c98'),
  pylonOrange: surf('paint', '#e07a24'),
  signBlue: surf('sign', '#245896'),
  stepsGrey: surf('concrete', '#b7b2aa'),
  stepsAS4: surf('concrete', '#b9a99a'),
  acWhite: surf('metal', '#d4d6d8'),
} as const;

/** Compact NUS orange-over-white wayfinding pylon. */
function nusPylon(
  b: Parameters<Parameters<typeof defineBuilding>[0]['build']>[0],
  x: number,
  z: number,
  y: number,
  yaw: number,
) {
  b.box([x, y - 0.15, z], [1.25, 1.3, 0.22], PAL.signWhite, { yaw, reach: 'mid' });
  b.box([x, y + 1.15, z], [1.26, 0.34, 0.24], C.pylonOrange, { yaw, reach: 'mid' });
}

export default defineBuilding({
  id: 'fass-as3-as4-as5',
  replaces: [AS3_ID, AS4_ID, AS5_ID],
  sources: [
    '.audit/realism/refs/as3/01.jpg (2023): AS3 west end repainted with slate-blue slab bands (#50586C), `AS3` only at top-right, blue `NUS PRESS` on L1, rising sloped-top blank white lift tower on left, dark openings with yellow back walls/soffits, silver rails across full width, flaring 7-riser grey stair, orange-white `AS3` pylon, palm clump',
    '.audit/realism/refs/as3/02.jpg (2023): AS3 south side dark ribbon windows, 6 outdoor AC units in two rows at foot, red cordyline planting',
    '.audit/realism/refs/as4/01.jpg, 02.jpg (2023): AS4 cool white walls (#E6E8EE), small near-square dark-framed windows with thin hoods, 1.2 m dark slate vertical strip right of canopy over open courtyard passage, sweeping wave-front white & glass open-grid porte-cochere canopy on 4 round white columns, landing/steps/ramp with picket rail, blue `AS4` plate, gnarled island tree',
    '.audit/realism/refs/as5/01.jpg, 02.jpg (2023): AS5 east wing with slate-blue slab bands, zigzag bright blue steel fire-escape stair (#2E86B5) with white perforated guard panels & roof cage ladder, yellow ground passage ceiling, curved blue-grey arched roof with overhanging eave',
    '.audit/realism/refs/as5/03.jpg (2023): AS5 SW gable with blank white left tower (no 2006 letters), packs of 5-6 brown-grey timber-look horizontal slats (#6B5A54) hanging 1.1 m proud, silver picket rails, orange-white `AS5` pylon',
    'OSM w142077984 (AS3), w142078389 (AS4), w142080062 (AS5) footprints',
  ],
  guesses: [
    'AS3 north side facing LT12 repeats the repainted white wall + slate-blue horizontal band & slatted sunshade rhythm',
    'AS4 unphotographed north and west courtyard elevations repeat the cool white punched near-square window + dark eyebrow hood rhythm',
    'AS5 inner courtyard facade repeats the white wall + slate-blue band + horizontal slatted sunshade rhythm',
  ],
  build(b, site) {
    // =========================================================================
    // AS3 (w142077984)
    // =========================================================================
    {
      const ring = clean(site.def(AS3_ID).poly);
      const g = groundRange(site, ring);
      const yBase = g.min - 1.8;

      // 3 storeys at 3.6 m above west Arts Link forecourt (yWest0 = 24.4 -> yWestRoof = 35.2 m, parapet = 35.9 m)
      const yWest0 = 24.4;
      const flH = 3.6;
      const yWestRoof = yWest0 + 3 * flH; // 35.2 m
      const yWestParapet = yWestRoof + 0.7;

      b.storeys(
        ring,
        { y0: yWest0, floors: 3, floorH: flH, parapet: 0.7, base: yBase },
        (a, c, len) => {
          // West Arts Link end wall (-613.5,208.4)->(-606.4,187.5): built with exact lift tower, yellow portals & slate bands below
          if (facing(a, c, -1, 0, 0.75) && (a[0] + c[0]) / 2 < -605) {
            return {
              kind: 'blank',
              wall: C.white,
              glass: PAL.glassDark,
              bay: 4,
              sill: 1,
              head: 2.6,
              reveal: 0.3,
            };
          }
          return {
            kind: len > 12 ? 'ribbon' : 'punched',
            wall: C.white,
            glass: PAL.glassDark,
            spandrel: C.white,
            bay: 2.6,
            open: 0.56,
            sill: 0.95,
            head: 2.75,
            reveal: 0.38,
            ledge: { depth: 0.38, thick: 0.7, at: 0.0, surface: C.slateAS3 },
            mullion: { width: 0.06, depth: 0.08, surface: PAL.metalDark },
          };
        },
      );
      b.roof(ring, yWestRoof, 0.7, PAL.roofDeck, C.slateAS3);
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const c = ring[(i + 1) % ring.length];
        if (facing(a, c, -1, 0, 0.75) && (a[0] + c[0]) / 2 < -605) continue;
        wallBox(b, a, c, 0, dist2(a, c), yWestRoof, yWestParapet, 0.01, 0.14, C.slateAS3, 'far', false);
      }
      b.railing(offset(ring, -0.35), yWestParapet, 1.1, C.white, null, true);

      // Uphill east wing upper 3 storeys (x > -572, rising 35.2 -> 46.0 m)
      const eastUpper = clean([
        [-524.3, 200.8],
        [-561.6, 218.4],
        [-565.8, 220.7],
        [-570.8, 223.8],
        [-572.8, 206.6],
        [-564.0, 203.2],
        [-530.7, 187.2],
      ]);
      const yEastRoof = yWestRoof + 3 * flH; // 46.0 m
      b.storeys(
        eastUpper,
        { y0: yWestRoof, floors: 3, floorH: flH, parapet: 0.7 },
        {
          kind: 'ribbon',
          wall: C.white,
          glass: PAL.glassDark,
          spandrel: C.white,
          bay: 2.6,
          sill: 0.95,
          head: 2.75,
          reveal: 0.38,
          ledge: { depth: 0.38, thick: 0.7, at: 0.0, surface: C.slateAS3 },
          mullion: { width: 0.06, depth: 0.08, surface: PAL.metalDark },
        },
      );
      b.roof(eastUpper, yEastRoof, 0.7, PAL.roofDeck, C.slateAS3);
      b.railing(offset(eastUpper, -0.35), yEastRoof + 0.7, 1.05, C.white, null, true);

      // --- AS3 West Arts Link end wall (as3/01.jpg) ---
      // wA -> wB runs south -> north (L = 22.1 m); standing west looking east, left is wB (u = Lw), right is wA (u = 0)
      const wA: P2 = [-613.5, 208.4];
      const wB: P2 = [-606.4, 187.5];
      const Lw = dist2(wA, wB);
      const wT: P2 = [(wB[0] - wA[0]) / Lw, (wB[1] - wA[1]) / Lw];
      const wN = edgeNormal(wA, wB);

      // Rising sloped-top blank white lift tower on the LEFT (north) side of the west end (as3/01.jpg top-left!)
      const ltU0 = Lw - 6.8;
      const ltU1 = Lw;
      for (let s = 0; s < 5; s++) {
        const su0 = lerp(ltU0, ltU1, s / 5);
        const su1 = lerp(ltU0, ltU1, (s + 1) / 5);
        // Slopes UP from north corner (u = Lw, +0.4 m) to peak at inner right edge (u = ltU0, +3.1 m above main roof!)
        const rise = lerp(3.1, 0.4, (s + 0.5) / 5);
        wallBox(b, wA, wB, su0, su1, yBase, yWestParapet + rise, -4.2, 0.16, C.white, 'always', false);
      }

      // Bold slate-blue horizontal slab bands (#50586C, 0.7 m high) at L2, L3, and roof across the right 15.3 m of the west end (as3/01.jpg)
      for (let fl = 1; fl <= 3; fl++) {
        const yBand = yWest0 + fl * flH;
        wallBox(b, wA, wB, -0.1, ltU0 + 0.1, yBand - 0.15, yBand + 0.58, 0.0, 0.85, C.slateAS3, 'always', false);
      }
      // Recessed dark open-corridor portals off-center to the left (u = ltU0 - 5.2 .. ltU0 - 1.8) with bright YELLOW back wall & soffit (as3/01.jpg!)
      const pU0 = ltU0 - 5.4;
      const pU1 = ltU0 - 1.8;
      for (let fl = 0; fl < 3; fl++) {
        const yFl = yWest0 + fl * flH;
        wallBox(b, wA, wB, pU0, pU1, yFl + 0.55, yFl + 3.05, 0.01, 0.09, PAL.glassDark, 'far', false);
        // Bright yellow painted soffit & upper reveal inside L1 & L2 openings (as3/01.jpg)
        if (fl < 2) {
          wallBox(b, wA, wB, pU0 + 0.1, pU1 - 0.1, yFl + 2.55, yFl + 3.15, 0.04, 0.26, C.yellowAS3, 'far', false);
        }
        // Continuous silver railings running across the full west balcony ledges on L2 & L3 (as3/01.jpg)
        if (fl >= 1) {
          const rA: P2 = [wA[0] + wT[0] * 0.2 + wN[0] * 0.75, wA[1] + wT[1] * 0.2 + wN[1] * 0.75];
          const rB: P2 = [wA[0] + wT[0] * (ltU0 - 0.1) + wN[0] * 0.75, wA[1] + wT[1] * (ltU0 - 0.1) + wN[1] * 0.75];
          b.railing([rA, rB], yFl + 0.58, 1.02, PAL.steelGalv, null, false);
        }
      }
      // 2023 Signage (as3/01.jpg): `AS3` ONLY in crisp slate-grey capitals (0.9 m) at top-right + blue `NUS PRESS` on ground floor!
      wallText(b, wA, wB, 'AS3', {
        fromLeft: 17.6,
        y: yWest0 + 2 * flH + 1.85,
        height: 0.9,
        out: 0.14,
        surface: C.slateAS3,
        font: 'helvetiker_bold',
        depth: 0.09,
        reach: 'always',
      });
      wallText(b, wA, wB, 'NUS PRESS', {
        fromLeft: 12.8,
        y: yWest0 + 2.1,
        height: 0.34,
        out: 0.12,
        surface: C.signBlue,
        font: 'helvetiker_bold',
        depth: 0.05,
        reach: 'mid',
      });

      // Foreground (as3/01.jpg): wide 7-riser grey concrete stair flaring at foot, low retaining walls, orange-white `AS3` pylon, yellow-green hedge & corner palms
      const gFore = site.ground(-617.0, 200.5);
      b.stairs([-616.8, 201.4], [-612.8, 199.9], 6.4, Math.min(gFore, yWest0 - 1.15), yWest0, C.stepsGrey);
      // Low flanking grey concrete retaining walls with steel handrails
      wallBox(b, wA, wB, 0.2, 5.2, gFore - 0.4, yWest0 + 1.0, 0.6, 3.8, C.stepsGrey, 'mid', true);
      wallBox(b, wA, wB, 11.4, 16.5, gFore - 0.4, yWest0 + 0.95, 0.6, 3.6, C.stepsGrey, 'mid', true);
      // Orange-over-white `AS3` pylon on the left bank (as3/01.jpg lower-left)
      const pyX = wA[0] + wT[0] * 13.8 + wN[0] * 4.6;
      const pyZ = wA[1] + wT[1] * 13.8 + wN[1] * 4.6;
      nusPylon(b, pyX, pyZ, site.ground(pyX, pyZ), Math.atan2(wT[1], wT[0]));
      // Yellow-green hedge bed on left slope + tall slim MacArthur palm clump at SW corner (as3/01.jpg)
      b.planting(
        clean([
          [wA[0] + wT[0] * 12.0 + wN[0] * 2.0, wA[1] + wT[1] * 12.0 + wN[1] * 2.0],
          [wA[0] + wT[0] * 21.0 + wN[0] * 2.0, wA[1] + wT[1] * 21.0 + wN[1] * 2.0],
          [wA[0] + wT[0] * 21.0 + wN[0] * 6.5, wA[1] + wT[1] * 21.0 + wN[1] * 6.5],
          [wA[0] + wT[0] * 12.0 + wN[0] * 6.5, wA[1] + wT[1] * 12.0 + wN[1] * 6.5],
        ]),
        { size: 0.85, density: 1.5 },
      );
      for (const [px, pz, r] of [
        [-613.2, 210.0, 2.8],
        [-611.4, 211.6, 3.0],
        [-614.6, 211.8, 2.6],
      ] as const) {
        b.tree({ x: px, z: pz, radius: r, species: 'slim' });
      }

      // South side (as3/02.jpg): 6 outdoor white AC units in two rows at the foot + slatted sunshades on long courtyard sides
      const sEdgeA: P2 = [-600.8, 213.0];
      const sEdgeB: P2 = [-613.5, 208.4];
      const gSouth = site.ground(-607.0, 211.0);
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 3; col++) {
          const u = 3.2 + col * 1.15;
          const yAc = gSouth + 0.45 + row * 1.05;
          wallBox(b, sEdgeA, sEdgeB, u, u + 0.82, yAc, yAc + 0.72, 0.05, 0.55, C.acWhite, 'near', false);
        }
      }
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const c = ring[(i + 1) % ring.length];
        const L = dist2(a, c);
        if (L < 24 || facing(a, c, -1, 0, 0.7)) continue;
        for (let fl = 0; fl < 3; fl++) {
          const yFl = yWest0 + fl * flH;
          sunshadeBand(b, a, c, 1.0, L - 1.0, yFl + 1.45, yFl + 2.6, {
            out: 0.52,
            depth: 0.14,
            slats: 4,
            surface: PAL.louvreDark,
            reach: 'near',
          });
        }
      }
    }

    // =========================================================================
    // AS4 (w142078389) — Cool white walls, near-square windows, & sweeping wave-front white pergola canopy!
    // =========================================================================
    {
      const ring = clean(site.def(AS4_ID).poly);
      const g = groundRange(site, ring);
      const yBase = g.min - 1.8;
      // 6 floors at 3.6 m (y0 = 36.2 -> yRoof = 57.8 m; 5 storeys visible cleanly above east Deck road at 39.7 m!)
      const y0 = 36.2;
      const flH = 3.6;
      const yRoof = y0 + 6 * flH; // 57.8 m
      const yParapet = yRoof + 0.9;

      b.storeys(
        ring,
        { y0, floors: 6, floorH: flH, parapet: 0.9, base: yBase },
        {
          kind: 'punched',
          wall: C.whiteAS4,
          glass: PAL.glassDark,
          bay: 3.8,
          open: 0.42, // small near-square windows (~1.6 x 1.5 m) per as4/02.jpg!
          sill: 1.15,
          head: 2.65,
          reveal: 0.24,
          hood: { depth: 0.34, thick: 0.1, surface: C.frameDark },
          mullion: { width: 0.06, depth: 0.06, surface: C.frameDark },
        },
      );
      b.roof(ring, yRoof, 0.9, PAL.roofDeck, C.whiteAS4);
      b.roofPlant(offset(ring, -2.5), yRoof, PAL.louvreGrey);

      // Full-height dark slate-grey vertical louvered strip (1.2 m wide) right of the canopy over open ground passage (as4/02.jpg!)
      const eEastA: P2 = [-465.3, 197.9];
      const eEastB: P2 = [-460.3, 211.7];
      wallBox(b, eEastA, eEastB, 5.4, 6.65, y0 + flH * 1.1, yParapet - 1.2, 0.02, 0.16, C.slateAS4, 'always', false);
      // Dark open ground-floor passage into courtyard directly right/below the slate strip (as4/02.jpg bottom-right)
      wallBox(b, eEastA, eEastB, 0.8, 5.2, y0 + 3.4, y0 + 6.4, 0.01, 0.12, PAL.glassDark, 'far', false);

      // Small blue `AS4` plate (0.6 m) at the lower left foot of the east entrance wall (as4/02.jpg bottom-left)
      const eSEa: P2 = [-468.4, 223.0];
      const eSEb: P2 = [-471.3, 229.3];
      const gSE = site.ground(-469.8, 226.1);
      wallBox(b, eSEa, eSEb, 4.4, 5.1, gSE + 1.8, gSE + 2.35, 0.04, 0.12, C.signBlue, 'mid', false);

      // --- Sweeping WAVE-FRONT white concrete & milky-glass open-grid porte-cochere canopy (as4/01.jpg, as4/02.jpg) ---
      // Projects cleanly out from AS4's recessed SE entrance alcove, keeping all 4 columns clear of the service road & footway
      const canC: P2 = [-471.6, 219.2];
      // Local axes: uAlong runs along AS4 entrance face (SW -> NE), vOut points SE toward the road
      const uAlong: P2 = [0.436, -0.9];
      const vOut: P2 = [0.9, 0.436];
      const gRoad = site.ground(canC[0], canC[1]); // ~39.75 m
      const yCanBase = gRoad + 5.75; // ~6 m tall clear height!
      const canHalfW = 4.2; // ~8.4 m wide curved front, clear of The Deck & road carve
      const canDepth = 2.7;

      // Curved front lip & wave height profile: rises in a graceful arch at center/left, sweeping lower toward the right (as4/02.jpg!)
      const nSegs = 12;
      const frontPt = (t: number): P2 => {
        // t in [-1, 1] from SW (left in as4/02) to NE (right in as4/02)
        const u = t * canHalfW;
        const v = canDepth * (0.68 + 0.32 * (1 - t * t));
        return [canC[0] + uAlong[0] * u + vOut[0] * v, canC[1] + uAlong[1] * u + vOut[1] * v];
      };
      const backPt = (t: number): P2 => {
        const u = t * canHalfW;
        const v = -0.8;
        return [canC[0] + uAlong[0] * u + vOut[0] * v, canC[1] + uAlong[1] * u + vOut[1] * v];
      };
      // Wave elevation profile: higher arched crest on left-center (t ~ -0.25), dipping down toward right (t = +1)
      const waveY = (t: number) => yCanBase + 0.85 * Math.cos((t + 0.25) * 1.35);

      // Wave-profile curved white concrete front fascia beam (1.05 m deep, collide: false!)
      for (let i = 0; i < nSegs; i++) {
        const t0 = -1 + (2 * i) / nSegs;
        const t1 = -1 + (2 * (i + 1)) / nSegs;
        const a = frontPt(t0);
        const c = frontPt(t1);
        const ya = waveY(t0);
        const yc = waveY(t1);
        const n = edgeNormal(a, c);
        const thick = 0.95;
        // Front outer face of the sweeping wave fascia
        b.face(
          [
            [a[0], ya, a[1]],
            [c[0], yc, c[1]],
            [c[0], yc + thick, c[1]],
            [a[0], ya + thick, a[1]],
          ],
          [n[0], 0, n[1]],
          C.canopyWhite,
          'always',
        );
        // Inner face & soffit of the front fascia beam
        const aIn: P2 = [a[0] - n[0] * 0.45, a[1] - n[1] * 0.45];
        const cIn: P2 = [c[0] - n[0] * 0.45, c[1] - n[1] * 0.45];
        b.face(
          [
            [cIn[0], yc, cIn[1]],
            [aIn[0], ya, aIn[1]],
            [aIn[0], ya + thick, aIn[1]],
            [cIn[0], yc + thick, cIn[1]],
          ],
          [-n[0], 0, -n[1]],
          C.canopyShade,
          'mid',
        );
        b.face(
          [
            [a[0], ya, a[1]],
            [aIn[0], ya, aIn[1]],
            [cIn[0], yc, cIn[1]],
            [c[0], yc, c[1]],
          ],
          [0, -1, 0],
          C.canopyShade,
          'far',
        );
        // Milky-clear skylight glass strip bridging from back wall to wave front
        const ba = backPt(t0);
        const bc = backPt(t1);
        const yBack = yCanBase + 0.55;
        b.face(
          [
            [ba[0], yBack, ba[1]],
            [bc[0], yBack, bc[1]],
            [c[0], yc + thick - 0.15, c[1]],
            [a[0], ya + thick - 0.15, a[1]],
          ],
          [0, 1, 0],
          PAL.glassClear,
          'mid',
        );
      }
      // Open waffle-grid white concrete beams crisscrossing underneath the skylight (as4/02.jpg!)
      for (const t of [-0.78, -0.45, -0.12, 0.22, 0.55, 0.85]) {
        const bp = backPt(t);
        const fp = frontPt(t);
        const yF = waveY(t) + 0.35;
        strut(b, [bp[0], yCanBase + 0.25, bp[1]], [fp[0], yF, fp[1]], 0.24, 0.52, C.canopyShade, 'far');
      }
      for (const frac of [0.32, 0.65]) {
        for (let i = 0; i < 6; i++) {
          const t0 = -0.9 + (1.8 * i) / 6;
          const t1 = -0.9 + (1.8 * (i + 1)) / 6;
          const p0: P2 = [lerp(backPt(t0)[0], frontPt(t0)[0], frac), lerp(backPt(t0)[1], frontPt(t0)[1], frac)];
          const p1: P2 = [lerp(backPt(t1)[0], frontPt(t1)[0], frac), lerp(backPt(t1)[1], frontPt(t1)[1], frac)];
          const y0b = lerp(yCanBase + 0.25, waveY(t0) + 0.35, frac);
          const y1b = lerp(yCanBase + 0.25, waveY(t1) + 0.35, frac);
          strut(b, [p0[0], y0b, p0[1]], [p1[0], y1b, p1[1]], 0.22, 0.45, C.canopyShade, 'mid');
        }
      }
      // 4 tall smooth round white columns (0.7 m dia, ~6 m high) spaced along the curved front (as4/02.jpg!)
      for (const t of [-0.82, -0.26, 0.32, 0.82]) {
        const fp = frontPt(t);
        const cx = fp[0] - vOut[0] * 0.45;
        const cz = fp[1] - vOut[1] * 0.45;
        b.column(cx, cz, 0.35, gRoad - 1.2, waveY(t) + 0.15, C.canopyWhite, 'always');
      }
      // Entrance concrete landing podium + steps down on left + accessible ramp & grey picket railing along right (as4/02.jpg)
      const landRing = localRect(canC, uAlong, -canHalfW + 0.4, canHalfW - 0.4, -0.5, canDepth - 0.6);
      b.prism(landRing, gRoad - 1.2, gRoad + 0.55, C.stepsAS4, { top: C.stepsAS4, reach: 'mid', occlude: false });
      const rPt = (u: number, v: number): P2 => [canC[0] + uAlong[0] * u + vOut[0] * v, canC[1] + uAlong[1] * u + vOut[1] * v];
      b.railing([rPt(-1.0, canDepth - 0.7), rPt(canHalfW + 3.5, canDepth - 0.9)], gRoad + 0.55, 1.05, PAL.steelGalv, null, false);

      // Iconic gnarled spreading tree in the grass island between AS4 and The Deck (as4/01.jpg right)
      b.tree({ x: -460.5, z: 234.5, radius: 5.2, species: 'raintree' });
    }

    // =========================================================================
    // AS5 (w142080062) — Slate-blue bands, timber-look SW louvre packs, east curved roof & bright blue zigzag fire stair!
    // =========================================================================
    {
      const ring = clean(site.def(AS5_ID).poly);
      const g = groundRange(site, ring);
      const yBase = g.min - 1.8;

      // 5 floors at 3.6 m from SW ground (ySW0 = 28.8 -> yRoofSW = 46.8 m), plus uphill east wing stepping to 50.4 m
      const ySW0 = 28.8;
      const flH = 3.6;
      const yRoofSW = ySW0 + 5 * flH; // 46.8 m
      const yParapetSW = yRoofSW + 0.8;

      b.storeys(
        ring,
        { y0: ySW0, floors: 5, floorH: flH, parapet: 0.8, base: yBase },
        (_a, _c, len) => ({
          kind: len > 10 ? 'ribbon' : 'punched',
          wall: C.white,
          glass: PAL.glassDark,
          spandrel: C.white,
          bay: 2.6,
          open: 0.56,
          sill: 0.95,
          head: 2.75,
          reveal: 0.42,
          // Bold slate-blue horizontal slab bands (#4C5468, 0.8 m high) at every floor on ALL sides (as5/01-04)!
          ledge: { depth: 0.45, thick: 0.8, at: 0.0, surface: C.slateAS5 },
          mullion: { width: 0.06, depth: 0.08, surface: PAL.metalDark },
        }),
      );
      b.roof(ring, yRoofSW, 0.8, PAL.roofDeck, C.slateAS5);
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const c = ring[(i + 1) % ring.length];
        wallBox(b, a, c, 0, dist2(a, c), yRoofSW, yParapetSW, 0.01, 0.16, C.slateAS5, 'far', false);
      }
      b.railing(offset(ring, -0.35), yParapetSW, 1.1, PAL.steelGalv, null, true);

      // Uphill east wing upper storey + curved blue-grey arched metal roof with 2 m overhanging eave (as5/01.jpg, 02.jpg)
      const eastWing = clean([
        [-503.4, 248.7],
        [-482.4, 239.2],
        [-476.1, 252.9],
        [-509.7, 269.6],
      ]);
      const yEastRoof = yRoofSW + flH; // 50.4 m
      b.storeys(
        eastWing,
        { y0: yRoofSW, floors: 1, floorH: flH, parapet: 0.7 },
        {
          kind: 'ribbon',
          wall: C.white,
          glass: PAL.glassDark,
          spandrel: C.white,
          bay: 2.6,
          sill: 0.95,
          head: 2.75,
          reveal: 0.38,
          ledge: { depth: 0.42, thick: 0.8, at: 0.0, surface: C.slateAS5 },
          mullion: { width: 0.06, depth: 0.08, surface: PAL.metalDark },
        },
      );
      b.roof(eastWing, yEastRoof, 0.7, PAL.roofDeck, C.slateAS5);
      // Warm yellow-ceiling ground passage on the east end (as5/01.jpg bottom center)
      const eEndA: P2 = [-482.4, 239.2];
      const eEndB: P2 = [-476.1, 252.9];
      const gEast = site.ground(-479.2, 246.0);
      wallBox(b, eEndA, eEndB, 2.0, 6.2, gEast + 2.8, gEast + 3.4, -2.5, 0.12, C.yellowAS5, 'mid', false);
      // Dark `AS5` plate over ground services on east end (as5/01.jpg)
      wallBox(b, eEndA, eEndB, 6.6, 7.35, gEast + 2.1, gEast + 2.65, 0.03, 0.1, PAL.signDark, 'near', false);
      // Shallow curved blue-grey arched metal roof projecting 2 m past the east end (as5/01.jpg top!)
      const eCenter: P2 = [-491.5, 252.2];
      const eAxis: P2 = [0.905, -0.425];
      barrelRoof(b, eCenter, eAxis, -15.5, 16.5, 8.2, yEastRoof + 0.65, 2.35, C.roofArched, C.white, 12, 'always');

      // --- Free-standing bright BLUE steel zigzag fire-escape stair at AS5 east end (as5/01.jpg, as5/02.jpg, as4/01.jpg!) ---
      const stBase: P2 = [-474.6, 252.2];
      const stU: P2 = [0.425, 0.905]; // along the east face
      const stV: P2 = [0.905, -0.425]; // projecting outward east toward the brick path
      const stPt = (u: number, v: number, y: number): P3 => [
        stBase[0] + stU[0] * u + stV[0] * v,
        y,
        stBase[1] + stU[1] * u + stV[1] * v,
      ];
      const gFire = site.ground(stBase[0], stBase[1]);
      const stTop = yEastRoof + 0.3;
      const stYaw = Math.atan2(stU[1], stU[0]);
      // 4 bright blue structural steel H-columns framing the 6.8 m x 2.6 m zigzag stair tower
      for (const [u, v] of [
        [-3.4, 0.0],
        [3.4, 0.0],
        [-3.4, 2.6],
        [3.4, 2.6],
      ] as const) {
        const [cx, , cz] = stPt(u, v, gFire);
        b.box([cx, gFire - 0.5, cz], [0.22, stTop - gFire + 1.0, 0.22], C.blueStair, { yaw: stYaw, reach: 'always' });
      }
      // Zigzagging flights, landings, diagonal blue X-bracing & white perforated guard panels up 4 floors (as5/01.jpg!)
      const nFlights = 4;
      for (let f = 0; f < nFlights; f++) {
        const y0f = lerp(gFire + 0.4, stTop - 1.2, f / nFlights);
        const y1f = lerp(gFire + 0.4, stTop - 1.2, (f + 1) / nFlights);
        const dir = f % 2 === 0 ? 1 : -1;
        // Landing slab at top of flight
        const landU = dir > 0 ? 2.4 : -2.4;
        const [lx, , lz] = stPt(landU, 1.3, y1f);
        b.box([lx, y1f - 0.16, lz], [2.2, 0.18, 2.7], C.blueStair, { yaw: stYaw, reach: 'far' });
        // Inclined bright blue zigzag stair stringers & soffit run
        const uFrom = -dir * 2.4;
        const uTo = dir * 2.4;
        strut(b, stPt(uFrom, 2.45, y0f), stPt(uTo, 2.45, y1f), 0.18, 0.34, C.blueStair, 'always');
        strut(b, stPt(uFrom, 0.15, y0f), stPt(uTo, 0.15, y1f), 0.18, 0.34, C.blueStair, 'far');
        // Inclined stair handrail
        strut(b, stPt(uFrom, 2.5, y0f + 1.0), stPt(uTo, 2.5, y1f + 1.0), 0.08, 0.08, C.blueStair, 'mid');
        // Diagonal blue X-brace across outer face
        strut(b, stPt(-3.3, 2.55, y0f), stPt(3.3, 2.55, y1f), 0.1, 0.1, C.blueStair, 'mid');
        // White perforated-look guard screen panels wrapping the upper landing bays (as4/01.jpg, as5/01.jpg!)
        if (f >= 1) {
          const [px, , pz] = stPt(0, 2.56, y1f - 1.05);
          b.box([px, y1f - 1.05, pz], [6.5, 1.15, 0.06], C.white, { yaw: stYaw, reach: 'far' });
        }
      }
      // Steel roof access cage ladder rising above the top blue stair frame (as5/01.jpg top-left)
      const [cadX, , cadZ] = stPt(-2.8, 2.2, stTop);
      b.box([cadX, stTop, cadZ], [0.75, 2.4, 0.75], PAL.steelGalv, { yaw: stYaw, reach: 'near' });

      // --- SW gable: blank white left tower + packs of 5-6 brown-grey timber-look horizontal slats + silver rails (as5/03.jpg) ---
      const twA: P2 = [-544.0, 298.3]; // SW outer corner
      const swS: P2 = [-523.1, 306.0]; // SE corner along e14 (L = 22.3 m)
      const LtwS = dist2(swS, twA);
      // Clean blank white 5.4 m wide left stair-tower cheek wall (NO obsolete 2006 letters!)
      wallBox(b, swS, twA, LtwS - 5.4, LtwS, yBase, yParapetSW + 1.4, 0.01, 0.24, C.white, 'always', false);

      // Right ~15 m of SW gable (u = 0.8 .. LtwS - 6.0): packs of 5 brown-grey timber-look horizontal slats (#6B5A54)
      // hanging 1.05 m proud below each slate-blue slab band, with thin silver picket rails above! (as5/03.jpg)
      const swN = edgeNormal(swS, twA);
      const swT: P2 = [(twA[0] - swS[0]) / LtwS, (twA[1] - swS[1]) / LtwS];
      for (let fl = 0; fl < 5; fl++) {
        const yFl = ySW0 + fl * flH;
        // Bold slate-blue horizontal band across the gable
        wallBox(b, swS, twA, 0.4, LtwS - 5.4, yFl + flH - 0.75, yFl + flH + 0.05, 0.02, 0.95, C.slateAS5, 'far', false);
        // Pack of 5 brown-grey timber-look horizontal slats hanging 1.05 m proud (as5/03.jpg!)
        sunshadeBand(b, swS, twA, 0.8, LtwS - 5.8, yFl + flH - 1.85, yFl + flH - 0.75, {
          out: 0.95,
          depth: 0.14,
          slats: 5,
          surface: C.slatTimber,
          bracketSurface: C.slateAS5,
          reach: 'mid',
        });
        // Thin silver picket railing standing atop every floor slab (as5/03.jpg)
        if (fl >= 1) {
          const rA: P2 = [swS[0] + swT[0] * 0.6 + swN[0] * 0.85, swS[1] + swT[1] * 0.6 + swN[1] * 0.85];
          const rB: P2 = [swS[0] + swT[0] * (LtwS - 5.6) + swN[0] * 0.85, swS[1] + swT[1] * (LtwS - 5.6) + swN[1] * 0.85];
          b.railing([rA, rB], yFl + 0.05, 1.08, PAL.steelGalv, null, false);
        }
      }
      // West wing slatted sunshades + silver picket rails (replacing outdated L1 red rail)
      const wWingA: P2 = [-535.4, 291.5];
      const wWingB: P2 = [-523.3, 258.0];
      const LwWing = dist2(wWingA, wWingB);
      for (let fl = 1; fl < 5; fl++) {
        const yFl = ySW0 + fl * flH;
        sunshadeBand(b, wWingA, wWingB, 0.8, LwWing - 0.8, yFl + 1.55, yFl + 2.75, {
          out: 0.62,
          depth: 0.14,
          slats: 5,
          surface: C.slatTimber,
          bracketSurface: C.slateAS5,
          reach: 'mid',
        });
      }
      // Orange-over-white `AS5` pylon at the SW footpath (as5/03.jpg bottom-left)
      const as5PyX = twA[0] + swN[0] * 3.8 - swT[0] * 2.2;
      const as5PyZ = twA[1] + swN[1] * 3.8 - swT[1] * 2.2;
      nusPylon(b, as5PyX, as5PyZ, site.ground(as5PyX, as5PyZ), Math.atan2(swT[1], swT[0]));

      // Planting (as5/01, 03, 05): row of dense round 7-8 m trees along east brick path + raintree by SW gable
      for (const [tx, tz, r, sp] of [
        [-471.5, 258.5, 3.8, 'broadleaf'],
        [-475.8, 265.0, 3.6, 'broadleaf'],
        [-480.5, 271.5, 3.8, 'broadleaf'],
        [-546.5, 305.5, 6.2, 'raintree'],
        [-531.0, 308.5, 3.4, 'broadleaf'],
      ] as const) {
        b.tree({ x: tx, z: tz, radius: r, species: sp });
      }
    }
  },
});
