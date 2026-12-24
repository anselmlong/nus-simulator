import { clean, defineBuilding, dist2, type P2, type P3 } from '../../bake/builder.ts';
import { PAL, framePt, frameRect, groundRange, slopedSlab, strut } from './kit.ts';

/**
 * Spectator Gallery beside the NUS Multi-Purpose Field & running track (w876468747).
 *
 * Replaces the erroneous 4-storey (16 m) solid flat block in world.json with the real
 * 1-storey open-air terraced concrete bleacher grandstand (~6 seating tiers rising ~2.8 m)
 * sheltered along its rear two-thirds by a shallow double-pitched cantilevered dark-metal
 * canopy roof (~5.6 m ridge) facing east onto the interlocking-paver apron and red track.
 */
const NW: P2 = [135.3, -263.6];
const SW: P2 = [141.3, -183.8];
const NE: P2 = [149.4, -264.6];

const LEN = dist2(NW, SW); // 80.0 m (North -> South)
const WID = dist2(NW, NE); // 14.1 m (West -> East)
const U: P2 = [(SW[0] - NW[0]) / LEN, (SW[1] - NW[1]) / LEN]; // North -> South along bleachers
const V: P2 = [(NE[0] - NW[0]) / WID, (NE[1] - NW[1]) / WID]; // West -> East toward track

const pt = (u: number, v: number): P2 => framePt(NW, U, V, u, v);
const rect = (u0: number, u1: number, v0: number, v1: number): P2[] => frameRect(NW, U, V, u0, u1, v0, v1);

const BASE = 8.9; // smooth concourse/apron datum

export default defineBuilding({
  id: 'halls-east-spectator',
  replaces: ['w876468747'],
  sources: [
    'dossiers/uhall/spectator-gallery-01.jpg: 6 concrete bleacher tiers, stainless railings, interlocking grey paver apron, 1-storey dark-charcoal double-pitched cantilevered metal canopy, floodlight masts',
    'dossiers/uhall/fields-01.jpg: Multi-Purpose Field context along Lower Kent Ridge Rd',
    'OSM w876468747 footprint (80.0 x 14.1 m along west edge of running track)',
  ],
  guesses: [
    'rear (west) concrete retaining wall behind the top bleacher tier',
    'exact stanchion spacing (8 m bays) and roof ridge height (5.6 m above apron)',
    'positions of the two stadium floodlight masts flanking the gallery ends',
  ],
  grades: [
    {
      ring: rect(-2, LEN + 2, -2, WID + 6),
      y: BASE,
      falloff: 5,
    },
  ],
  paving: [rect(-2, LEN + 2, 0, WID + 5.5)],
  build(b, site) {
    const poly = clean(site.def('w876468747').poly);
    const g = groundRange(site, poly);
    const low = g.min - 1.5;

    // Interlocking concrete paver apron slab in front of bleachers (v = 9.5..18.5 m, 8 cm proud of graded turf)
    b.prism(rect(-1, LEN + 1, 9.2, WID + 4.5), low, BASE + 0.08, PAL.paver, {
      reach: 'always',
      collide: true,
      occlude: false,
    });

    // 6 broad open-air concrete bleacher seating tiers (west high at v=1.0 -> east low at v=10.6)
    const tiers = 6;
    const tierDepth = 1.6;
    const riser = 0.44;
    const vStart = 1.2;
    for (let i = 0; i < tiers; i++) {
      // i = 0 is lowest front tier (east), i = tiers - 1 is highest back tier (west)
      const v0 = vStart + (tiers - 1 - i) * tierDepth;
      const v1 = v0 + tierDepth + 0.05;
      const yTop = BASE + (i + 1) * riser;
      b.prism(rect(0, LEN, v0, v1), low, yTop, PAL.bleacher, {
        reach: 'always',
        collide: true,
      });
    }

    // Rear concrete retaining wall / parapet behind top seating tier (v = 0..1.2 m)
    const topTierY = BASE + tiers * riser; // ~11.54 m
    b.prism(rect(0, LEN, 0.0, 1.25), low, topTierY + 0.85, PAL.bleacher, {
      reach: 'always',
      collide: true,
    });

    // End low side walls & stainless steel handrails at north, south, and 3 mid-aisle stairs (spectator-gallery-01)
    for (const uEnd of [0.2, LEN - 0.2]) {
      b.railing([pt(uEnd, 1.2), pt(uEnd, 10.8)], BASE + 1.4, 1.0, PAL.steel);
    }
    // Front low stainless rail sections at south/north ends (bottom left of spectator-gallery-01)
    b.railing([pt(LEN - 0.3, 10.9), pt(LEN - 0.3, 14.5)], BASE, 0.95, PAL.steel);
    b.railing([pt(0.3, 10.9), pt(0.3, 14.5)], BASE, 0.95, PAL.steel);

    // 3 concrete access stair aisles cutting up the bleachers
    for (const uStair of [16, 40, 64]) {
      b.stairs(pt(uStair, 10.8), pt(uStair, 1.4), 2.0, BASE, topTierY, PAL.bleacher);
    }

    // Cantilevered shallow double-pitched dark-charcoal metal canopy roof covering rear ~9.6 m (v = -0.5..9.2)
    // Ridge at v = 5.4 m (slightly forward of centre, matching spectator-gallery-01 profile!)
    const canopyEaveBackY = BASE + 4.35;
    const canopyRidgeY = BASE + 5.75;
    const canopyEaveFrontY = BASE + 5.15;
    const vBack = -0.6;
    const vRidge = 5.2;
    const vFront = 9.4;

    // Rear roof slope (vBack -> vRidge)
    slopedSlab(
      b,
      [pt(-0.6, vBack), pt(LEN + 0.6, vBack), pt(LEN + 0.6, vRidge), pt(-0.6, vRidge)],
      [canopyEaveBackY, canopyEaveBackY, canopyRidgeY, canopyRidgeY],
      0.18,
      PAL.canopyDark,
      PAL.canopyDark,
      PAL.canopyDark,
      'always',
    );
    // Front roof slope (vRidge -> vFront)
    slopedSlab(
      b,
      [pt(-0.6, vRidge), pt(LEN + 0.6, vRidge), pt(LEN + 0.6, vFront), pt(-0.6, vFront)],
      [canopyRidgeY, canopyRidgeY, canopyEaveFrontY, canopyEaveFrontY],
      0.18,
      PAL.canopyDark,
      PAL.canopyDark,
      PAL.canopyDark,
      'always',
    );

    // Steel columns along back parapet & cantilevered roof rafters (every 8 m, 11 frames)
    const bays = 10;
    for (let i = 0; i <= bays; i++) {
      const uu = (LEN * i) / bays;
      const pBack = pt(uu, 0.75);
      const pMid = pt(uu, vRidge);
      const pFront = pt(uu, vFront - 0.3);
      // Vertical steel stanchion anchored into back parapet
      b.column(pBack[0], pBack[1], 0.14, topTierY - 0.5, canopyEaveBackY + 0.1, PAL.canopyDark, 'mid');
      // Diagonal knee brace from rear column forward to ridge beam
      strut(
        b,
        [pBack[0], topTierY + 1.0, pBack[1]],
        [pMid[0], canopyRidgeY - 0.25, pMid[1]],
        0.14,
        0.16,
        PAL.canopyDark,
        'mid',
      );
      // Cantilevered front rafter beam
      strut(
        b,
        [pMid[0], canopyRidgeY - 0.22, pMid[1]],
        [pFront[0], canopyEaveFrontY - 0.22, pFront[1]],
        0.12,
        0.16,
        PAL.canopyDark,
        'mid',
      );
    }
    // Longitudinal dark-steel purlin beams under the canopy
    for (const [vv, yy] of [
      [2.6, BASE + 4.9],
      [vRidge, canopyRidgeY - 0.22],
      [7.6, BASE + 5.2],
    ] as const) {
      const p0 = pt(0, vv);
      const p1 = pt(LEN, vv);
      strut(b, [p0[0], yy, p0[1]], [p1[0], yy, p1[1]], 0.1, 0.12, PAL.canopyDark, 'near');
    }

    // Two tall tapered stadium floodlight masts flanking the north and south ends of the gallery apron (spectator-gallery-01)
    for (const [uM, vM] of [
      [-10.0, WID + 3.0],
      [LEN + 10.0, WID + 3.0],
    ] as const) {
      const mp = pt(uM, vM);
      const mg = site.ground(mp[0], mp[1]);
      b.column(mp[0], mp[1], 0.26, mg - 0.4, mg + 11.0, PAL.steel, 'far');
      b.column(mp[0], mp[1], 0.18, mg + 11.0, mg + 22.0, PAL.steel, 'far');
      // Floodlight head rack at top
      const headPt: P3 = [mp[0], mg + 22.0, mp[1]];
      b.box(headPt, [0.4, 1.4, 3.2], PAL.canopyDark, { reach: 'far', yaw: -0.08 });
      b.box([mp[0] + 0.25, mg + 22.1, mp[1]], [0.15, 1.1, 2.8], PAL.signWhite, { reach: 'mid', yaw: -0.08 });
    }
  },
});
