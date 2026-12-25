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

/**
 * AS6 (r15347235_0) — 5-storey bent FASS/SoC block linking Arts & Social Sciences to COM1.
 *
 * Synthesizes:
 * - as6-01.jpg, fass-01.jpg, soc/com1-03.jpg: tall projecting white south stair/lift tower with
 *   dark raised stacked `ARTS & / SOCIAL / SCIENCES / AS6` lettering high on its south face, deeply
 *   recessed dark ribbon windows between projecting solid white horizontal apron panels, and a
 *   shallow curved pale blue-grey metal barrel-vault roof rising behind the top sign wall.
 * - fass/as6-lt14-15-01.jpg (2023): open cantilevered corridor balconies on the south end repainted
 *   with dark slate-grey horizontal balcony fascia bands (#555B74), grey steel railings, warm yellow
 *   ground-entry soffit accent, and a stepped red-brick retaining wall flanking the south parking bay.
 */

const ID = 'r15347235_0';

export default defineBuilding({
  id: 'soc-as6',
  replaces: [ID],
  sources: [
    'dossiers/fass/as6-01.jpg: AS6 white sign tower (`ARTS & SOCIAL SCIENCES AS6`) and shallow curved pale blue-grey metal barrel roof',
    'dossiers/fass/as6-lt14-15-01.jpg: 2023 south end dark slate-grey balcony fascia bands, grey steel railings, yellow ground soffit accent, stepped red-brick retaining wall',
    'dossiers/soc/com1-03.jpg: AS6 south tower & signage seen from Computing Drive behind COM1',
    'OSM r15347235_0 footprint (68 m long, 5 storeys / 20.0 m)',
  ],
  guesses: [
    'west elevation facing Central Library/AS8 and north end toward LT 14/15 repeat the white horizontal balcony/ribbon-window bays',
    'barrel-vault metal roof runs along the main 67 m NNW-SSE spine',
  ],
  build(b, site) {
    const def = site.def(ID);
    const fp = clean(def.poly);
    const g = groundRange(site, fp);

    // South parking bay sits around g = 37.8 m; north-west end climbs to 41.1 m; east link drops to 29.9 m.
    const yBase = g.min - 2.0; // 27.9 m
    const yMain = 37.6; // South parking-bay ground entry datum
    const floorH = 3.85;
    const floors = 5;
    const yTop = yMain + floors * floorH; // 56.85 m (~19.2 m above south drive, ~26.9 m above low east corner)
    const parapet = 0.8;

    // --- 1. Sloped lower basement plinth on the downhill east flank (yBase .. yMain) ---
    const plinthRecipe: FacadeRecipe = {
      kind: 'ribbon',
      wall: PAL.as6White,
      glass: PAL.glassDark,
      spandrel: PAL.as6White,
      bay: 2.8,
      sill: 1.0,
      head: 2.7,
      reveal: 0.35,
      ledge: { depth: 0.35, thick: 0.18, at: 0.0, surface: PAL.as6White },
    };
    b.storeys(fp, { y0: yBase, floors: 2, floorH: (yMain - yBase) / 2, base: yBase - 1.0 }, plinthRecipe);

    // --- 2. Main 5-storey AS6 body with recessed dark ribbon glazing & horizontal balcony bands ---
    const mainRecipe: FacadeRecipe = {
      kind: 'ribbon',
      wall: PAL.as6White,
      glass: PAL.glassDark,
      spandrel: PAL.as6White,
      bay: 2.4,
      sill: 1.1,
      head: 2.85,
      reveal: 0.5,
      ledge: { depth: 0.55, thick: 0.24, at: 0.0, surface: PAL.as6White },
      mullion: { width: 0.06, depth: 0.08, surface: PAL.metalDark },
    };
    const southBalconyRecipe: FacadeRecipe = {
      ...mainRecipe,
      ledge: { depth: 0.65, thick: 0.42, at: 0.0, surface: PAL.as6Slate },
    };

    b.storeys(fp, { y0: yMain, floors, floorH, parapet }, (a, c) => {
      const n = edgeNormal(a, c);
      // South-facing cantilever balconies (as6-lt14-15-01.jpg) carry the 2023 dark slate fascia bands
      return n[1] > 0.6 ? southBalconyRecipe : mainRecipe;
    });
    b.roof(fp, yTop, parapet, PAL.roofDeck, PAL.as6White);

    // --- 3. South-end projecting white stair/lift sign tower (as6-01.jpg, as6-lt14-15-01.jpg, com1-03.jpg) ---
    // Sited right at the south-west corner of AS6 facing Computing Drive: (-350.0, 156.8) -> (-338.3, 142.5)
    const eMainA = fp[5]; // (-350.0, 156.8)
    const eMainB = fp[6]; // (-378.8, 95.7)
    const Lmain = dist2(eMainA, eMainB);
    const uSpine: P2 = [(eMainB[0] - eMainA[0]) / Lmain, (eMainB[1] - eMainA[1]) / Lmain]; // NNW along spine
    const vSpine: P2 = [-uSpine[1], uSpine[0]]; // ENE across spine

    // Projecting white sign-tower box rising 3.4 m above main parapet on the south-east side of the end face
    const towerCenter: P2 = [
      eMainA[0] + uSpine[0] * 3.8 + vSpine[0] * 10.5,
      eMainA[1] + uSpine[1] * 3.8 + vSpine[1] * 10.5,
    ];
    const towerRing = localRect(towerCenter, vSpine, -4.4, 4.4, -3.6, 3.6);
    b.prism(towerRing, yMain - 2.0, yTop + 3.4, PAL.as6White, {
      top: PAL.roofDeck,
      reach: 'always',
      collide: true,
    });
    // Tall narrow white lift-overrun fin projecting right beside the sign wall (as6-01.jpg right)
    const finCenter: P2 = [
      eMainA[0] + uSpine[0] * 3.2 + vSpine[0] * 16.5,
      eMainA[1] + uSpine[1] * 3.2 + vSpine[1] * 16.5,
    ];
    const finRing = localRect(finCenter, vSpine, -1.6, 1.6, -2.8, 2.8);
    b.prism(finRing, yMain - 2.0, yTop + 5.2, PAL.as6White, {
      top: PAL.as6White,
      reach: 'always',
      collide: true,
    });

    // Recessed dark ribbon window slots on the south face of the stair tower (as6-lt14-15-01.jpg)
    // Find the south-facing edge of towerRing (outward normal pointing roughly SSE: -uSpine)
    let signA = towerRing[0];
    let signB = towerRing[1];
    let bestDot = -Infinity;
    for (let i = 0; i < towerRing.length; i++) {
      const a = towerRing[i];
      const c = towerRing[(i + 1) % towerRing.length];
      const n = edgeNormal(a, c);
      const dot = n[0] * -uSpine[0] + n[1] * -uSpine[1];
      if (dot > bestDot) {
        bestDot = dot;
        signA = a;
        signB = c;
      }
    }
    const signLen = dist2(signA, signB);
    for (let fl = 0; fl < 4; fl++) {
      const wy0 = yMain + fl * floorH + 1.15;
      wallBox(b, signA, signB, 0.8, signLen - 0.8, wy0, wy0 + 1.55, -0.05, 0.14, PAL.glassDark, 'mid');
      wallBox(b, signA, signB, 0.5, signLen - 0.5, wy0 - 0.25, wy0, 0.0, 0.24, PAL.as6White, 'mid');
    }

    // Stacked dark raised uppercase `ARTS & / SOCIAL / SCIENCES / AS6` high on the south tower face (as6-01.jpg, com1-03.jpg)
    // Note: b.text renders glyphs at ~1.38 * height, so 0.42 height -> 0.58 m cap height, clean 0.78 m line spacing.
    const ySignTop = yTop + 2.5;
    wallText(b, signA, signB, 'ARTS &', { fromLeft: 1.0, y: ySignTop, height: 0.42, out: 0.14, surface: PAL.signDark, reach: 'far' });
    wallText(b, signA, signB, 'SOCIAL', { fromLeft: 1.0, y: ySignTop - 0.78, height: 0.42, out: 0.14, surface: PAL.signDark, reach: 'far' });
    wallText(b, signA, signB, 'SCIENCES', { fromLeft: 1.0, y: ySignTop - 1.56, height: 0.42, out: 0.14, surface: PAL.signDark, reach: 'far' });
    wallText(b, signA, signB, 'AS6', { fromLeft: 1.0, y: ySignTop - 2.34, height: 0.48, out: 0.14, surface: PAL.signDark, reach: 'far' });

    // Warm yellow ground-entry soffit accent tucked under the south parking-bay doorway (as6-lt14-15-01.jpg)
    const entryCenter: P2 = [
      eMainA[0] + uSpine[0] * 1.4 + vSpine[0] * 4.5,
      eMainA[1] + uSpine[1] * 1.4 + vSpine[1] * 4.5,
    ];
    const entryRing = localRect(entryCenter, vSpine, -3.0, 3.0, -1.2, 1.2);
    b.prism(entryRing, yMain + floorH - 0.35, yMain + floorH + 0.05, PAL.as6Slate, {
      bottom: PAL.as6YellowSoffit,
      top: PAL.concrete,
      reach: 'mid',
      collide: false,
    });

    // --- 4. Shallow curved pale blue-grey metal barrel-vault roof (as6-01.jpg) ---
    const spineMid: P2 = [
      lerp(eMainA[0], eMainB[0], 0.5) + vSpine[0] * 8.2,
      lerp(eMainA[1], eMainB[1], 0.5) + vSpine[1] * 8.2,
    ];
    barrelRoof(b, spineMid, uSpine, -Lmain * 0.48, Lmain * 0.48, 8.8, yTop + parapet, 2.55, PAL.as6BarrelRoof, PAL.as6White, 10, 'always');

    // --- 5. Stepped red-brick retaining wall flanking the south parking bay (as6-lt14-15-01.jpg left) ---
    const rwStart: P2 = [eMainA[0] - vSpine[0] * 1.2 - uSpine[0] * 1.5, eMainA[1] - vSpine[1] * 1.2 - uSpine[1] * 1.5];
    const rwEnd: P2 = [rwStart[0] - vSpine[0] * 14.0, rwStart[1] - vSpine[1] * 14.0];
    const rwSteps = 4;
    for (let k = 0; k < rwSteps; k++) {
      const pa: P2 = [lerp(rwStart[0], rwEnd[0], k / rwSteps), lerp(rwStart[1], rwEnd[1], k / rwSteps)];
      const pb: P2 = [lerp(rwStart[0], rwEnd[0], (k + 1) / rwSteps), lerp(rwStart[1], rwEnd[1], (k + 1) / rwSteps)];
      const gStep = Math.min(site.ground(pa[0], pa[1]), site.ground(pb[0], pb[1]));
      const hStep = lerp(4.2, 1.8, k / (rwSteps - 1));
      wallBox(b, pb, pa, 0, dist2(pa, pb), gStep - 1.0, yMain + hStep, -0.35, 0.35, PAL.brickRed, 'mid', true);
    }
  },
});
