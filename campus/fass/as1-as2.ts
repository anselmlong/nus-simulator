import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  offset,
  resample,
  surf,
  type P2,
  type P3,
} from '../../bake/builder.ts';
import { barrelRoof, facing, groundRange, PAL, sunshadeBand, wallBox, wallText } from './kit.ts';

/**
 * AS1 (w142077688) & AS2 (w142077129) — 1970s FASS academic slabs repainted in the 2023
 * white-wall & slate-blue horizontal slab band scheme with brick lower infill.
 *
 * Key visual features from 2023 photos (.audit/realism/refs/as1/ & as2/):
 * - AS2: White walls (#E6E4E2) with slate-blue horizontal slab bands (#5A6072), 4 floors at
 *   3.6 m over the north car park; brown brick lower infill (#7A6258) between white columns;
 *   pale grey tilted perforated/slatted metal veil (#8D9095) across the top two floors;
 *   west gable with two stacks of projecting white window boxes, dark brown sashes & black
 *   picket guards (as2/03); stepped white curved-top north gable with slate `AS2` capitals
 *   (as2/02); ~70 m long first-floor covered concrete walkway bridge along the car park side
 *   with ribbed edge beam, steel posts, blue-grey roof, 3-tube rail & `RESERVED` boards (as2/04);
 *   wide east car-park stair (20 risers) & orange-white `AS2` pylon; 16 m corner raintree.
 * - AS1: 4-storey block in matching white walls (#E6E4E2) with slate-blue horizontal slab
 *   bands (#50586C), dark ribbon windows, hanging dark slatted sunshades, white roof rail,
 *   red-brown brick ground floor wall (#8C5B4B), and crisp white vertical stair core bays.
 */

const AS1_ID = 'w142077688';
const AS2_ID = 'w142077129';

const C = {
  white: surf('render', '#e6e4e2'),
  slateAS1: surf('render', '#50586c'),
  slateAS2: surf('render', '#5a6072'),
  veilGrey: surf('louvre', '#8d9095'),
  brickAS1: surf('brick', '#8c5b4b'),
  brickAS2: surf('brick', '#7a6258'),
  sashBrown: surf('metal', '#483b36'),
  bridgeRoof: surf('metal', '#6e7e8c'),
  pylonOrange: surf('paint', '#e07a24'),
  concreteBeam: surf('concrete', '#bdbbb6'),
} as const;

export default defineBuilding({
  id: 'fass-as1-as2',
  replaces: [AS1_ID, AS2_ID],
  sources: [
    '.audit/realism/refs/as2/01.jpg (2023): west end from Kent Ridge Drive, white walls, slate-blue slab bands, pale grey tilted louvre veil on top 2 floors, brown brick lower infill, corner raintree',
    '.audit/realism/refs/as2/02.jpg (2023): north car park side, stepped curved-top white gable with slate `AS2` capitals, elevated covered walkway',
    '.audit/realism/refs/as2/03.jpg (2023): west gable close-up with two stacks of projecting white window boxes, dark brown sashes, black picket guards, brown louvre door',
    '.audit/realism/refs/as2/04.jpg (2023): ~70 m first-floor covered concrete walkway bridge with ribbed beam, steel posts, blue-grey roof, 3-tube rail, `RESERVED` boards, 20-riser east stair',
    '.audit/realism/refs/as1/02.jpg (2023): AS1 4-storey block with slate-blue horizontal slab bands (#50586C), dark ribbon windows & hanging slats, white roof rail, red-brown brick ground floor wall (#8C5B4B)',
    '.audit/realism/refs/as1/03.jpg (2019): curved rooftop barrel pavilion on AS2 central bay',
    'OSM w142077688 (AS1) and w142077129 (AS2) footprints',
  ],
  guesses: [
    'AS1 unphotographed north/court sides and end walls repeat the white + slate-blue slab band & dark hanging-slat scheme seen in as1/02.jpg and neighbours AS2/AS3/AS5',
    'AS1 block code signage omitted on unphotographed ends (likely `AS1` in slate capitals like AS2/AS3)',
    'AS2 south courtyard side repeats the lower brown brick + upper pale grey tilted louvre veil scheme',
    'exact length and step count of the AS2 uphill east wing step over the 30 m eastern slope',
  ],
  clearTrees: [
    // Keep AS2 car park walkway & west gable clear of generic trees so our placed 16 m raintree and gable trees match as2/01-03
    [
      [-642, 120],
      [-592, 120],
      [-592, 156],
      [-642, 156],
    ],
  ],
  build(b, site) {
    // =========================================================================
    // AS2 (w142077129)
    // =========================================================================
    {
      const ring = clean(site.def(AS2_ID).poly);
      const g = groundRange(site, ring);
      const yBase = g.min - 1.8;
      // 4 storeys at 3.6 m over the car park (g ~ 19.6..22.6 m -> yL1 = 20.0, yRoofW = 34.4, parapet = 35.15 m)
      const yL1 = 20.0;
      const floorH = 3.6;
      const yRoofW = yL1 + 4 * floorH; // 34.4 m
      const yParapetW = yRoofW + 0.75;

      // Main 4-storey AS2 body: crisp white walls with bold slate-blue horizontal slab bands (as2/01-04)
      b.storeys(
        ring,
        { y0: yL1, floors: 4, floorH, parapet: 0.75, base: yBase },
        (a, c, len) => {
          const mx = (a[0] + c[0]) / 2;
          if (mx < -618) {
            // West Kent Ridge Drive gable: plain crisp white wall (window boxes & slate bands added cleanly below)
            return {
              kind: 'blank',
              wall: C.white,
              glass: PAL.glassDark,
              bay: 3.6,
              sill: 1.0,
              head: 2.6,
              reveal: 0.25,
            };
          }
          return {
            kind: len > 10 ? 'ribbon' : 'punched',
            wall: C.white,
            glass: PAL.glassDark,
            spandrel: C.white,
            bay: 3.6,
            open: 0.58,
            sill: 0.95,
            head: 2.8,
            reveal: 0.42,
            ledge: { depth: 0.35, thick: 0.72, at: 0.0, surface: C.slateAS2 },
            mullion: { width: 0.06, depth: 0.08, surface: C.sashBrown },
          };
        },
      );
      b.roof(ring, yRoofW, 0.75, PAL.roofDeck, C.slateAS2);
      // Slate-blue top parapet band wrapping the roofline (as2/01, as2/02)
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const c = ring[(i + 1) % ring.length];
        wallBox(b, a, c, 0, dist2(a, c), yRoofW, yParapetW, 0.01, 0.14, C.slateAS2, 'far', false);
      }
      b.railing(offset(ring, -0.35), yParapetW, 1.05, C.white, null, true);

      // Uphill east wing step (x > -556 where terrain climbs to ~30 m): 2 upper floors so AS2 clears the east slope
      const eastUpper = clean([
        [-553.6, 158.4],
        [-504.8, 133.9],
        [-498.8, 145.3],
        [-543.1, 167.8],
        [-553.4, 173.0],
        [-560.6, 170.4],
      ]);
      const yRoofE = yRoofW + 2 * floorH; // 41.6 m
      b.storeys(
        eastUpper,
        { y0: yRoofW, floors: 2, floorH, parapet: 0.75 },
        {
          kind: 'ribbon',
          wall: C.white,
          glass: PAL.glassDark,
          spandrel: C.white,
          bay: 3.6,
          sill: 0.95,
          head: 2.8,
          reveal: 0.42,
          ledge: { depth: 0.35, thick: 0.72, at: 0.0, surface: C.slateAS2 },
          mullion: { width: 0.06, depth: 0.08, surface: C.sashBrown },
        },
      );
      b.roof(eastUpper, yRoofE, 0.75, PAL.roofDeck, C.slateAS2);
      b.railing(offset(eastUpper, -0.35), yRoofE + 0.75, 1.05, C.white, null, true);

      // Long sides: brown brick lower infill (#7A6258) between white columns on L1-L2,
      // and pale grey tilted metal perforated/slatted veil (#8D9095) across top two floors L3-L4 (as2/01, as2/04)
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const c = ring[(i + 1) % ring.length];
        const L = dist2(a, c);
        if (L < 16) continue;
        const isNorth = facing(a, c, 0, -1, 0.4);
        const isSouth = facing(a, c, 0, 1, 0.4);
        if (!isNorth && !isSouth) continue;
        const n = edgeNormal(a, c);
        const t: P2 = [(c[0] - a[0]) / L, (c[1] - a[1]) / L];

        // Brown brick lower infill panels on L1–L2 between crisp white structural columns every 3.6 m (as2/01.jpg)
        for (let fl = 0; fl < 2; fl++) {
          const yFl = yL1 + fl * floorH;
          wallBox(b, a, c, 0.8, L - 0.8, yFl + 0.72, yFl + 2.45, 0.01, 0.12, C.brickAS2, 'mid', false);
        }
        for (let u = 1.8; u < L - 1.0; u += 7.2) {
          wallBox(b, a, c, u - 0.22, u + 0.22, yBase, yRoofW, 0.02, 0.34, C.white, 'mid', false);
        }

        // Tilted pale grey perforated/slatted metal veil hanging in front of top 2 floors L3–L4 (as2/01, as2/04)
        for (let fl = 2; fl < 4; fl++) {
          const yFl = yL1 + fl * floorH;
          const yTopV = yFl + floorH - 0.12;
          const yBotV = yFl + floorH - 1.75;
          const outTop = 0.58;
          const outBot = 0.88; // tilted outward at the bottom like as2/01.jpg!
          const p0: P3 = [a[0] + t[0] * 0.6 + n[0] * outBot, yBotV, a[1] + t[1] * 0.6 + n[1] * outBot];
          const p1: P3 = [a[0] + t[0] * (L - 0.6) + n[0] * outBot, yBotV, a[1] + t[1] * (L - 0.6) + n[1] * outBot];
          const p2: P3 = [a[0] + t[0] * (L - 0.6) + n[0] * outTop, yTopV, a[1] + t[1] * (L - 0.6) + n[1] * outTop];
          const p3: P3 = [a[0] + t[0] * 0.6 + n[0] * outTop, yTopV, a[1] + t[1] * 0.6 + n[1] * outTop];
          b.face([p0, p1, p2, p3], [n[0] * 0.98, 0.18, n[1] * 0.98], C.veilGrey, 'far');
          b.face([p3, p2, p1, p0], [-n[0] * 0.98, -0.18, -n[1] * 0.98], PAL.metalDark, 'near');
        }
        // Thin dark vertical steel hanger rods anchoring the tilted veil every 3.6 m
        for (let u = 2.4; u < L - 1.2; u += 3.6) {
          wallBox(b, a, c, u - 0.035, u + 0.035, yL1 + 2 * floorH, yRoofW, 0.62, 0.72, PAL.metalDark, 'near', false);
        }
      }

      // --- West Kent Ridge Drive gable: two stacks of projecting white window boxes (as2/03.jpg) ---
      const westFaces: [P2, P2][] = [
        [
          [-628.5, 146.0],
          [-626.3, 139.8],
        ],
        [
          [-621.5, 141.7],
          [-619.6, 136.0],
        ],
      ];
      for (const [wa, wb] of westFaces) {
        const Lw = dist2(wa, wb);
        // Slate-blue horizontal slab bands on the white gable
        for (let fl = 1; fl <= 4; fl++) {
          const ys = yL1 + fl * floorH;
          wallBox(b, wa, wb, 0, Lw, ys, ys + 0.62, 0.02, 0.18, C.slateAS2, 'far', false);
        }
        // Projecting white window boxes on L2–L4 with dark brown aluminium sashes & black picket guard (as2/03.jpg)
        const u0 = 0.8;
        const u1 = Math.max(2.6, Lw - 1.4);
        for (let fl = 1; fl < 4; fl++) {
          const yFl = yL1 + fl * floorH;
          // White projecting box sill & cheek surrounds
          wallBox(b, wa, wb, u0, u1, yFl, yFl + 1.05, 0.02, 0.65, C.white, 'far', false);
          wallBox(b, wa, wb, u0, u0 + 0.28, yFl, yFl + floorH, 0.02, 0.65, C.white, 'mid', false);
          wallBox(b, wa, wb, u1 - 0.28, u1, yFl, yFl + floorH, 0.02, 0.65, C.white, 'mid', false);
          // Dark brown aluminium window sash recessed inside the white box
          wallBox(b, wa, wb, u0 + 0.28, u1 - 0.28, yFl + 1.05, yFl + 3.25, 0.02, 0.18, PAL.glassDark, 'far', false);
          wallBox(b, wa, wb, (u0 + u1) / 2 - 0.05, (u0 + u1) / 2 + 0.05, yFl + 1.05, yFl + 3.25, 0.14, 0.24, C.sashBrown, 'near', false);
          // Black vertical picket guard rail across lower half of the sash (as2/03.jpg)
          wallBox(b, wa, wb, u0 + 0.28, u1 - 0.28, yFl + 1.75, yFl + 1.82, 0.45, 0.52, PAL.metalDark, 'near', false);
          for (let pu = u0 + 0.5; pu < u1 - 0.4; pu += 0.35) {
            wallBox(b, wa, wb, pu, pu + 0.04, yFl + 1.05, yFl + 1.78, 0.46, 0.5, PAL.metalDark, 'near', false);
          }
        }
        // Brown louvered service door at ground level (as2/03.jpg bottom center-left)
        wallBox(b, wa, wb, 1.0, 2.6, yL1 - 0.2, yL1 + 2.35, 0.02, 0.16, C.sashBrown, 'near', false);
      }

      // --- Stepped curved-top white north gable with `AS2` in slate capitals (as2/02.jpg) ---
      // Sits along the NW corner of north edge [0]->[1] (-619.6,136.0 -> -572.5,152.5), ~9 m wide
      const nA: P2 = [-619.6, 136.0];
      const nB: P2 = [-572.5, 152.5];
      const Ln = dist2(nA, nB);
      const nT: P2 = [(nB[0] - nA[0]) / Ln, (nB[1] - nA[1]) / Ln];
      const nN = edgeNormal(nA, nB); // points NNW toward car park
      // Projecting stepped white gable block (u = 0..9.2 m along north edge, 2.2 m proud)
      for (let s = 0; s < 6; s++) {
        const u0 = (s / 6) * 9.2;
        const u1 = ((s + 1) / 6) * 9.2;
        // Curved falling top edge: highest on west (right in as2/02? wait: looking SSE from north, west is RIGHT, east is LEFT)
        // In as2/02.jpg the curved white gable is on the RIGHT (west) end, curving gently down toward the right/west!
        const frac = s / 5;
        const curveRise = 3.1 * (1 - 0.45 * frac * frac);
        wallBox(b, nA, nB, u0, u1, yBase, yParapetW + curveRise, -0.3, 1.6, C.white, 'always', false);
      }
      // Crisp slate-grey uppercase `AS2` (1.0 m tall) near the top of the curved white gable (as2/02.jpg!)
      // Standing north looking south at nA->nB: left is nB (east), right is nA (west). So fromLeft = Ln - 6.8 places it centered on u = 2.4..6.8!
      wallText(b, nA, nB, 'AS2', {
        fromLeft: Ln - 6.6,
        y: yParapetW + 0.85,
        height: 1.0,
        out: 1.72,
        surface: C.slateAS2,
        reach: 'always',
      });

      // --- 70 m long first-floor covered concrete walkway bridge along the north car park (as2/04.jpg, as2/02.jpg) ---
      // Runs parallel to north edge nA -> nB (extending 20 m east past nB toward LT11) at offset 3.8..7.2 m out
      const brU0 = 2.0;
      const brU1 = Ln + 18.0; // ~68 m total length!
      const brOffIn = 2.8;
      const brOffOut = 6.4;
      const yBrDeck = yL1 + 3.6; // First floor deck (23.6 m, ~3.5 m clear headroom over car park!)
      const yBrBeamBot = yBrDeck - 1.35; // 1.35 m deep ribbed concrete edge beam (as2/04.jpg)
      const yBrRoof = yBrDeck + 2.9;

      const brPt = (u: number, o: number): P2 => [nA[0] + nT[0] * u + nN[0] * o, nA[1] + nT[1] * u + nN[1] * o];
      const brDeckRing = clean([brPt(brU0, brOffIn), brPt(brU1, brOffIn), brPt(brU1, brOffOut), brPt(brU0, brOffOut)]);
      // Walkable bridge deck slab + deep concrete fascia beam
      b.prism(brDeckRing, yBrDeck - 0.35, yBrDeck, C.concreteBeam, { top: PAL.concrete, bottom: PAL.soffitLight, reach: 'always' });
      // Ribbed 1.35 m deep outer concrete beam along car park side (as2/04.jpg)
      wallBox(b, nA, nB, brU0, brU1, yBrBeamBot, yBrDeck + 0.05, brOffOut - 0.35, brOffOut + 0.05, C.concreteBeam, 'far', false);
      // Horizontal shadow ribs along the outer concrete beam (as2/04.jpg)
      for (const ry of [yBrBeamBot + 0.32, yBrBeamBot + 0.72]) {
        wallBox(b, nA, nB, brU0, brU1, ry, ry + 0.08, brOffOut + 0.03, brOffOut + 0.14, PAL.concrete, 'near', false);
      }
      // Concrete support piers under the bridge (clear for parked cars between them!) + steel roof posts above
      for (let u = brU0 + 3.0; u <= brU1 - 2.0; u += 7.2) {
        const [px, pz] = brPt(u, brOffOut - 0.4);
        const gp = site.ground(px, pz);
        if (yBrBeamBot > gp - 0.25) {
          b.box([px, gp - 0.5, pz], [0.55, yBrBeamBot - gp + 0.6, 0.55], C.concreteBeam, {
            yaw: Math.atan2(nT[1], nT[0]),
            reach: 'far',
            collide: true,
          });
        }
        // Slender steel posts supporting the blue-grey walkway roof (as2/04.jpg)
        b.box([px, yBrDeck, pz], [0.14, yBrRoof - yBrDeck, 0.14], PAL.metalDark, {
          yaw: Math.atan2(nT[1], nT[0]),
          reach: 'mid',
        });
        // Small hanging white `RESERVED` parking board under the beam (as2/04.jpg right)
        if (yBrBeamBot - 0.52 > gp + 1.8) {
          const [rx, rz] = brPt(u + 3.2, brOffOut - 0.8);
          b.box([rx, yBrBeamBot - 0.52, rz], [0.75, 0.28, 0.04], PAL.signWhite, {
            yaw: Math.atan2(nT[1], nT[0]),
            reach: 'near',
          });
        }
      }
      // Blue-grey metal roof canopy over the entire walkway bridge (collide: false)
      const brRoofRing = clean([
        brPt(brU0 - 0.4, brOffIn - 0.4),
        brPt(brU1 + 0.4, brOffIn - 0.4),
        brPt(brU1 + 0.4, brOffOut + 0.65),
        brPt(brU0 - 0.4, brOffOut + 0.65),
      ]);
      b.prism(brRoofRing, yBrRoof, yBrRoof + 0.24, C.bridgeRoof, {
        top: C.bridgeRoof,
        bottom: PAL.soffitLight,
        reach: 'always',
        collide: false,
      });
      // Three-tube metallic railing along the outer bridge deck edge (as2/04.jpg)
      b.railing([brPt(brU0, brOffOut - 0.12), brPt(brU1, brOffOut - 0.12)], yBrDeck, 1.05, PAL.steelGalv, null, false);

      // Wide 20-riser concrete stair at the east end of the car park climbing up to the upper level (as2/04.jpg center-left)
      const stBot = brPt(brU1 - 2.0, brOffOut + 3.0);
      const stTop = brPt(brU1 + 5.5, brOffOut + 3.0);
      const yStBot = site.ground(stBot[0], stBot[1]);
      const yStTop = Math.max(yStBot + 2.8, site.ground(stTop[0], stTop[1]));
      b.stairs(stBot, stTop, 2.8, yStBot, yStTop, PAL.concrete);
      // Orange-and-white `AS2` pylon beside the east stair (as2/04.jpg)
      const pyPos = brPt(brU1 - 3.8, brOffOut + 6.0);
      const gPy = site.ground(pyPos[0], pyPos[1]);
      b.box([pyPos[0], gPy - 0.2, pyPos[1]], [1.3, 1.35, 0.24], PAL.signWhite, {
        yaw: Math.atan2(nT[1], nT[0]),
        reach: 'mid',
      });
      b.box([pyPos[0], gPy + 1.15, pyPos[1]], [1.3, 0.34, 0.25], C.pylonOrange, {
        yaw: Math.atan2(nT[1], nT[0]),
        reach: 'mid',
      });

      // Shallow curved silver-grey barrel-vault roof pavilion rising over the central rear bay of AS2 (as1/03.jpg)
      const pavCenter: P2 = [-562.0, 155.0];
      const pavU: P2 = [0.94, -0.34];
      const pavBase = clean([
        [-574.0, 154.0],
        [-552.0, 146.5],
        [-548.5, 156.5],
        [-570.5, 164.0],
      ]);
      b.prism(pavBase, yRoofW - 0.1, yRoofW + 3.2, C.white, { top: PAL.roofDeck, reach: 'far' });
      barrelRoof(b, pavCenter, pavU, -11.5, 11.5, 6.2, yRoofW + 3.15, 2.35, PAL.roofBarrel, C.white, 10, 'far');

      // Planting: 16 m spreading raintree on NW corner lawn + broadleaf trees before west gable + dark green lily bed (as2/01-03)
      b.tree({ x: -620.0, z: 127.0, radius: 7.8, species: 'raintree' });
      b.tree({ x: -632.5, z: 141.5, radius: 3.4, species: 'broadleaf' });
      b.tree({ x: -634.5, z: 148.5, radius: 3.6, species: 'broadleaf' });
      b.planting(
        clean([
          [-638, 136],
          [-629, 136],
          [-629, 152],
          [-638, 152],
        ]),
        { size: 0.9, density: 1.4 },
      );
    }

    // =========================================================================
    // AS1 (w142077688)
    // =========================================================================
    {
      const ring = clean(site.def(AS1_ID).poly);
      const g = groundRange(site, ring);
      const yBase = g.min - 1.8;
      // 4 storeys at 3.6 m above mid-hillside level (yL1 = 33.4 -> yRoof = 47.8 m, parapet = 48.55 m)
      const yL1 = 33.4;
      const floorH = 3.6;
      const yRoof = yL1 + 4 * floorH; // 47.8 m
      const yParapet = yRoof + 0.75;

      // Repainted white concrete with bold slate-blue horizontal slab bands (#50586C) matching as1/02.jpg!
      b.storeys(
        ring,
        { y0: yL1, floors: 4, floorH, parapet: 0.75, base: yBase },
        (_a, _c, len) => ({
          kind: len > 12 ? 'ribbon' : 'punched',
          wall: C.white,
          glass: PAL.glassDark,
          spandrel: C.white,
          bay: 3.6,
          open: 0.56,
          sill: 0.95,
          head: 2.75,
          reveal: 0.42,
          ledge: { depth: 0.36, thick: 0.75, at: 0.0, surface: C.slateAS1 },
          mullion: { width: 0.06, depth: 0.08, surface: PAL.metalDark },
        }),
      );
      b.roof(ring, yRoof, 0.75, PAL.roofDeck, C.slateAS1);
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const c = ring[(i + 1) % ring.length];
        wallBox(b, a, c, 0, dist2(a, c), yRoof, yParapet, 0.01, 0.14, C.slateAS1, 'far', false);
      }
      // Crisp white roof safety railing along AS1's roof edge (as1/02.jpg)
      b.railing(offset(ring, -0.35), yParapet, 1.05, C.white, null, true);

      // Horizontal dark hanging slats between slate bands, white vertical stair core bays, & red-brown brick ground wall (as1/02.jpg)
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const c = ring[(i + 1) % ring.length];
        const L = dist2(a, c);
        if (L < 16) continue;

        for (let fl = 1; fl < 4; fl++) {
          const yFl = yL1 + fl * floorH;
          sunshadeBand(b, a, c, 1.0, L - 1.0, yFl + 1.5, yFl + 2.7, {
            out: 0.48,
            depth: 0.14,
            slats: 4,
            surface: PAL.louvreDark,
            bracketSurface: PAL.metalDark,
            reach: 'near',
          });
        }
        // Crisp white vertical concrete stair/service core bays
        for (const frac of L > 50 ? [0.22, 0.55, 0.82] : [0.35, 0.75]) {
          const u0 = L * frac - 2.1;
          const u1 = L * frac + 2.1;
          wallBox(b, a, c, u0, u1, yL1, yParapet + 0.05, 0.02, 0.3, C.white, 'far', false);
          for (let fl = 0; fl < 4; fl++) {
            const yFl = yL1 + fl * floorH;
            wallBox(b, a, c, u0 + 0.55, u1 - 0.55, yFl + 1.0, yFl + 2.55, 0.24, 0.34, PAL.glassDark, 'mid', false);
          }
        }
        // Red-brown face-brick ground floor wall (#8C5B4B, clearly visible at foot of as1/02.jpg!)
        wallBox(b, a, c, 0, L, yBase, yL1 + floorH, 0.01, 0.14, C.brickAS1, 'far', false);
      }

      // Grounded concrete pilotis along low west end where terrain drops to ~29 m
      for (const p of resample(
        [
          [-515.4, 153.5],
          [-504.7, 168.9],
        ],
        6.5,
        false,
      )) {
        b.column(p[0], p[1], 0.32, yBase, yL1, PAL.concrete, 'mid');
      }
    }
  },
});
