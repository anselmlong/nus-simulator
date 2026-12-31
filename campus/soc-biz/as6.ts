import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  type FacadeRecipe,
  type P2,
} from '../../bake/builder.ts';
import { barrelRoof, groundRange, localRect, PAL, wallBox, wallText } from './kit.ts';
import { surf } from '../../bake/builder.ts';

/**
 * AS6 (r15347235_0) — 5-storey bent FASS/SoC block linking Arts & Social Sciences to COM1.
 *
 * Calibrated against realism refs as6/01..04.jpg (2023):
 * - Sculpted pure-white south stair/lift tower (#E9EAEE) composed of three blank upright slabs of
 *   stepped height (tallest ~3.2 m above roof), with deeply recessed dark windows stacked in the
 *   vertical slot between them and modern slate-grey `AS6` capitals high on the road-facing wall
 *   (the 2007 four-line `ARTS & SOCIAL SCIENCES AS6` sign is gone).
 * - Slate-blue horizontal balcony fascia bands (#5B6278, ~0.9 m) between crisp white piers on the
 *   south wing, crowned by the pale blue-grey metal barrel-vault roof (#A9B7C2).
 * - Three covered walkways at the foot filling the street view: high grey steel canopy (~5.8 m)
 *   crossing the drive over the zebra with orange globe beacons, low flat walkway canopy along
 *   Computing Drive on thin grey round posts, and arched dark-grey steel canopy over the hill stair.
 * - Red-brown brick retaining wall (#8E5648) with concrete steps & white tube handrail, dense dark
 *   forest planting along the west hill slope, and spreading raintree shading the arched stair.
 */

const ID = 'r15347235_0';
const AS6_WHITE = surf('render', '#e9eaee');
const AS6_SLATE = surf('render', '#5b6278');
const AS6_ROOF = surf('metal', '#a9b7c2');
const CANOPY_STEEL = surf('metal', '#6d757c');
const CANOPY_SOFFIT = surf('metal', '#8c8f90');
const BRICK_WALL = surf('brick', '#8e5648');
const BEACON_ORANGE = surf('paint', '#f0a020');

export default defineBuilding({
  id: 'soc-as6',
  replaces: [ID],
  sources: [
    'realism refs as6/01.jpg, 02.jpg, 03.jpg, 04.jpg (2023): pure-white sculpted three-slab south tower with stacked dark slot windows & slate-grey `AS6` capitals only (2007 text removed), slate-blue balcony fascia bands (#5B6278), high zebra crossing steel canopy with orange globe beacons, low flat Computing Drive walkway canopy, arched hill-stair canopy, red-brown brick retaining wall with concrete steps & white tube rail, dense hill forest & raintree',
    'realism refs as6/05.jpg, 06.jpg (2006-2007): shallow curved pale blue-grey metal barrel-vault roof',
    'OSM r15347235_0 footprint (68 m long, 5 storeys)',
  ],
  guesses: [
    'west elevation facing Central Library/AS8 and north end toward LT14/15 repeat the white/slate horizontal balcony & ribbon-window bays',
    'barrel-vault metal roof continues along the main NNW-SSE spine behind the white stair tower',
  ],
  build(b, site) {
    const def = site.def(ID);
    const fp = clean(def.poly);
    const g = groundRange(site, fp);

    const yBase = g.min - 2.0; // ~27.9 m
    const yMain = 37.6; // South parking-bay ground entry datum
    const floorH = 3.65; // per BRIEF: 5 floors at ~3.6 m
    const floors = 5;
    const yTop = yMain + floors * floorH; // ~55.85 m
    const parapet = 0.85;

    // --- 1. Downhill basement plinth on east flank (yBase .. yMain) ---
    const plinthRecipe: FacadeRecipe = {
      kind: 'ribbon',
      wall: AS6_WHITE,
      glass: PAL.glassDark,
      spandrel: AS6_WHITE,
      bay: 2.8,
      sill: 1.0,
      head: 2.6,
      reveal: 0.35,
      ledge: { depth: 0.35, thick: 0.18, at: 0.0, surface: AS6_WHITE },
    };
    b.storeys(fp, { y0: yBase, floors: 2, floorH: (yMain - yBase) / 2, base: yBase - 1.0 }, plinthRecipe);

    // --- 2. Main 5-storey AS6 body with crisp slate-blue balcony bands (#5B6278) on south wing (01.jpg, 03.jpg) ---
    const mainRecipe: FacadeRecipe = {
      kind: 'ribbon',
      wall: AS6_WHITE,
      glass: PAL.glassDark,
      spandrel: AS6_WHITE,
      bay: 2.4,
      sill: 1.05,
      head: 2.75,
      reveal: 0.52,
      ledge: { depth: 0.55, thick: 0.24, at: 0.0, surface: AS6_WHITE },
      mullion: { width: 0.06, depth: 0.08, surface: PAL.metalDark },
    };
    const southBalconyRecipe: FacadeRecipe = {
      ...mainRecipe,
      ledge: { depth: 0.72, thick: 0.88, at: 0.0, surface: AS6_SLATE },
    };

    b.storeys(fp, { y0: yMain, floors, floorH, parapet }, (a, c) => {
      const n = edgeNormal(a, c);
      return n[1] > 0.45 ? southBalconyRecipe : mainRecipe;
    });
    b.roof(fp, yTop, parapet, PAL.roofDeck, AS6_WHITE);

    // --- 3. Sculpted Pure-White Three-Slab South Stair/Lift Tower with `AS6` Sign (01.jpg, 03.jpg) ---
    const eMainA = fp[5]; // (-350.0, 156.8)
    const eMainB = fp[6]; // (-378.8, 95.7)
    const Lmain = dist2(eMainA, eMainB);
    const uSpine: P2 = [(eMainB[0] - eMainA[0]) / Lmain, (eMainB[1] - eMainA[1]) / Lmain]; // NNW along spine
    const vSpine: P2 = [-uSpine[1], uSpine[0]]; // ENE across spine

    // Slab 1 (west-middle): main blank white stair facade carrying `AS6` (stands cleanly proud of slate balconies!)
    const slab1C: P2 = [
      eMainA[0] + uSpine[0] * 2.5 + vSpine[0] * 9.0,
      eMainA[1] + uSpine[1] * 2.5 + vSpine[1] * 9.0,
    ];
    const slab1Ring = localRect(slab1C, vSpine, -3.4, 3.4, -3.6, 3.6);
    b.prism(slab1Ring, yMain - 2.0, yTop + 3.2, AS6_WHITE, { top: PAL.roofDeck, reach: 'always', collide: true });

    // Slab 2 (center-east recessed window slot core): slightly recessed dark-windowed spine between Slab 1 and Slab 3
    const slotC: P2 = [
      eMainA[0] + uSpine[0] * 3.2 + vSpine[0] * 13.7,
      eMainA[1] + uSpine[1] * 3.2 + vSpine[1] * 13.7,
    ];
    const slotRing = localRect(slotC, vSpine, -1.6, 1.6, -2.8, 2.8);
    b.prism(slotRing, yMain - 2.0, yTop + 2.2, AS6_WHITE, { top: PAL.roofDeck, reach: 'always', collide: true });

    // Slab 3 (tallest east-most lift-overrun white blade rising +5.2 m above main roof, 01.jpg, 02.jpg, 03.jpg)
    const slab3C: P2 = [
      eMainA[0] + uSpine[0] * 2.1 + vSpine[0] * 16.5,
      eMainA[1] + uSpine[1] * 2.1 + vSpine[1] * 16.5,
    ];
    const slab3Ring = localRect(slab3C, vSpine, -1.45, 1.45, -3.4, 3.4);
    b.prism(slab3Ring, yMain - 2.0, yTop + 5.2, AS6_WHITE, { top: AS6_WHITE, reach: 'always', collide: true });

    // Find south-facing edge of Slab 1 (for `AS6` sign) and Slot Core (for stacked single dark windows)
    const southFaceOf = (ring: P2[]) => {
      let bestA = ring[0];
      let bestB = ring[1];
      let bestDot = -Infinity;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const c = ring[(i + 1) % ring.length];
        const n = edgeNormal(a, c);
        const dot = n[0] * -uSpine[0] + n[1] * -uSpine[1];
        if (dot > bestDot) {
          bestDot = dot;
          bestA = a;
          bestB = c;
        }
      }
      return [bestA, bestB] as const;
    };

    const [signA, signB] = southFaceOf(slab1Ring);
    const [slotA, slotB] = southFaceOf(slotRing);
    const slotLen = dist2(slotA, slotB);

    // Stacked single deeply recessed dark rectangular windows in the vertical slot between Slab 1 & Slab 3 (01.jpg, 03.jpg)
    for (let fl = 0; fl < 4; fl++) {
      const wy0 = yMain + fl * floorH + 1.1;
      wallBox(b, slotA, slotB, 0.25, slotLen - 0.25, wy0, wy0 + 1.65, -0.05, 0.14, PAL.glassDark, 'mid', false);
      wallBox(b, slotA, slotB, 0.15, slotLen - 0.15, wy0 - 0.22, wy0, 0.0, 0.26, AS6_WHITE, 'mid', false);
    }
    // Narrow vertical dark slit windows stacked up the blank white Slab 1 face (01.jpg, 03.jpg)
    for (let fl = 1; fl < 4; fl++) {
      const wy0 = yMain + fl * floorH + 1.3;
      wallBox(b, signA, signB, 5.2, 5.55, wy0, wy0 + 1.1, -0.02, 0.09, PAL.glassDark, 'mid', false);
    }

    // Modern 2023 signage: ONLY `AS6` in crisp slate-grey capitals (~0.95 m tall) high on Slab 1 (01.jpg, 03.jpg)
    wallText(b, signA, signB, 'AS6', {
      fromLeft: 2.1,
      y: yTop + 1.4,
      height: 0.92,
      out: 0.14,
      surface: AS6_SLATE,
      reach: 'far',
      depth: 0.12,
    });

    // Warm yellow ground-entry soffit accent tucked under south parking-bay doorway
    const entryCenter: P2 = [
      eMainA[0] + uSpine[0] * 1.4 + vSpine[0] * 4.5,
      eMainA[1] + uSpine[1] * 1.4 + vSpine[1] * 4.5,
    ];
    const entryRing = localRect(entryCenter, vSpine, -3.0, 3.0, -1.2, 1.2);
    b.prism(entryRing, yMain + floorH - 0.35, yMain + floorH + 0.05, AS6_SLATE, {
      bottom: PAL.as6YellowSoffit,
      top: PAL.concrete,
      reach: 'mid',
      collide: false,
    });

    // --- 4. Shallow curved pale blue-grey metal barrel-vault roof (05.jpg) ---
    const spineMid: P2 = [
      lerp(eMainA[0], eMainB[0], 0.5) + vSpine[0] * 8.2,
      lerp(eMainA[1], eMainB[1], 0.5) + vSpine[1] * 8.2,
    ];
    barrelRoof(b, spineMid, uSpine, -Lmain * 0.48, Lmain * 0.48, 8.8, yTop + parapet, 2.45, AS6_ROOF, AS6_WHITE, 10, 'always');

    // --- 5. Three Covered Canopies at the Foot (01.jpg, 02.jpg, 03.jpg — all roofs collide: false, posts clear of road) ---
    // (a) High grey steel canopy (~5.8 m high, 3.6 m wide) crossing AS6 service drive over the zebra at (-351.0, 169.4)
    const zMid: P2 = [-351.0, 169.4];
    const zCrossU: P2 = [0.76, 0.65]; // perpendicular to drive w174774038
    const zCrossN: P2 = [-zCrossU[1], zCrossU[0]];
    const zG = site.ground(zMid[0], zMid[1]);
    const zRoofY = zG + 5.65;
    const zRoof = localRect(zMid, zCrossU, -6.2, 6.2, -1.8, 1.8);
    b.prism(zRoof, zRoofY, zRoofY + 0.32, CANOPY_STEEL, {
      top: CANOPY_STEEL,
      bottom: CANOPY_SOFFIT,
      reach: 'far',
      collide: false,
    });
    // Pairs of round grey support posts straddling the drive cleanly at ±5.2 m (clear of carriageway)
    for (const s of [-5.2, 5.2]) {
      for (const dn of [-1.25, 1.25]) {
        const px = zMid[0] + zCrossU[0] * s + zCrossN[0] * dn;
        const pz = zMid[1] + zCrossU[1] * s + zCrossN[1] * dn;
        b.column(px, pz, 0.13, site.ground(px, pz) - 0.3, zRoofY + 0.05, CANOPY_STEEL, 'mid');
      }
      // Bright orange zebra globe beacon mounted on the roadside post (01.jpg, 03.jpg)
      const bx = zMid[0] + zCrossU[0] * s + zCrossN[0] * 1.35;
      const bz = zMid[1] + zCrossU[1] * s + zCrossN[1] * 1.35;
      const bg = site.ground(bx, bz);
      b.column(bx, bz, 0.06, bg, bg + 2.7, PAL.metalLight, 'near');
      b.box([bx, bg + 2.65, bz], [0.28, 0.28, 0.28], BEACON_ORANGE, { reach: 'near', collide: false });
    }

    // (b) Low flat walkway canopy along the north side of Computing Drive (01.jpg left, 02.jpg foreground)
    const walkStart: P2 = [-373.0, 178.5];
    const walkEnd: P2 = [-325.0, 180.5];
    const walkL = dist2(walkStart, walkEnd);
    const walkU: P2 = [(walkEnd[0] - walkStart[0]) / walkL, (walkEnd[1] - walkStart[1]) / walkL];
    const walkSegs = 10;
    for (let i = 0; i < walkSegs; i++) {
      const t0 = i / walkSegs;
      const t1 = (i + 1) / walkSegs;
      const pm: P2 = [lerp(walkStart[0], walkEnd[0], (t0 + t1) / 2), lerp(walkStart[1], walkEnd[1], (t0 + t1) / 2)];
      // Leave clean opening right where the service drive enters at x ≈ -362..-353
      if (pm[0] > -363.5 && pm[0] < -352.5) continue;
      const wg = site.ground(pm[0], pm[1]);
      const segRing = localRect(pm, walkU, -walkL / (2 * walkSegs) - 0.1, walkL / (2 * walkSegs) + 0.1, -1.25, 1.25);
      b.prism(segRing, wg + 2.75, wg + 2.98, CANOPY_STEEL, {
        top: CANOPY_STEEL,
        bottom: CANOPY_SOFFIT,
        reach: 'mid',
        collide: false,
      });
      b.column(pm[0], pm[1], 0.09, wg - 0.3, wg + 2.8, CANOPY_STEEL, 'near');
    }

    // (c) Arched dark-grey steel canopy over the hill stair climbing toward AS6 (w142086618, 02.jpg!)
    const archStart: P2 = [-324.0, 179.5];
    const archEnd: P2 = [-319.3, 168.1];
    const archL = dist2(archStart, archEnd);
    const archU: P2 = [(archEnd[0] - archStart[0]) / archL, (archEnd[1] - archStart[1]) / archL];
    const archMid: P2 = [lerp(archStart[0], archEnd[0], 0.5), lerp(archStart[1], archEnd[1], 0.5)];
    const archG = Math.max(site.ground(archStart[0], archStart[1]), site.ground(archEnd[0], archEnd[1]));
    barrelRoof(b, archMid, archU, -archL * 0.5, archL * 0.5, 2.2, archG + 3.1, 1.05, CANOPY_STEEL, CANOPY_STEEL, 8, 'mid');
    const archN: P2 = [-archU[1], archU[0]];
    for (const t of [0.1, 0.5, 0.9]) {
      for (const s of [-1.95, 1.95]) {
        const px = lerp(archStart[0], archEnd[0], t) + archN[0] * s;
        const pz = lerp(archStart[1], archEnd[1], t) + archN[1] * s;
        b.column(px, pz, 0.1, site.ground(px, pz) - 0.3, archG + 3.15, CANOPY_STEEL, 'near');
      }
    }

    // --- 6. Stepped red-brown brick retaining wall flanking the south parking bay + white stair rail (01.jpg, 03.jpg) ---
    const rwStart: P2 = [eMainA[0] - vSpine[0] * 1.2 - uSpine[0] * 1.5, eMainA[1] - vSpine[1] * 1.2 - uSpine[1] * 1.5];
    const rwEnd: P2 = [rwStart[0] - vSpine[0] * 14.0, rwStart[1] - vSpine[1] * 14.0];
    const rwSteps = 4;
    for (let k = 0; k < rwSteps; k++) {
      const pa: P2 = [lerp(rwStart[0], rwEnd[0], k / rwSteps), lerp(rwStart[1], rwEnd[1], k / rwSteps)];
      const pb: P2 = [lerp(rwStart[0], rwEnd[0], (k + 1) / rwSteps), lerp(rwStart[1], rwEnd[1], (k + 1) / rwSteps)];
      const gStep = Math.min(site.ground(pa[0], pa[1]), site.ground(pb[0], pb[1]));
      const hStep = lerp(4.0, 1.6, k / (rwSteps - 1));
      const yTopStep = Math.max(gStep + 1.0, yMain + hStep);
      wallBox(b, pb, pa, 0, dist2(pa, pb), gStep - 1.0, yTopStep, -0.35, 0.35, BRICK_WALL, 'mid', true);
    }

    // --- 7. Dense west hill forest planting & large raintree over the arched stair (01.jpg, 02.jpg, 04.jpg) ---
    for (const [tx, tz, r, sp] of [
      [-321.5, 170.5, 8.2, 'raintree'], // signature 18 m wide raintree over arched stair (02.jpg)
      [-367.0, 155.0, 5.5, 'forest'],
      [-374.0, 142.0, 6.0, 'forest'],
      [-379.0, 128.0, 5.8, 'forest'],
      [-360.0, 162.0, 4.2, 'forest'],
      [-357.5, 208.0, 2.2, 'shrub'],
    ] as const) {
      b.trees.push({ x: tx, z: tz, radius: r, species: sp });
    }
  },
});
