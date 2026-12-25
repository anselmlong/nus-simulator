import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  offset,
  type Builder,
  type FacadeRecipe,
  type P2,
  type Site,
} from '../../bake/builder.ts';
import { clipHalfPlane, groundRange, PAL, wallBox } from './kit.ts';

/**
 * i3 building, NUSX (w54619687, 21 Heng Mui Keng Terrace)
 * + i4.0 (w54619703, 3 Research Link)
 * + i4.0 NW 2-storey white service annex (w1317064106).
 *
 * Synthesizes:
 * - dossiers/soc/i3-01.jpg: sharp 5-storey minimalist dark smoky grey-blue reflective glass curtain-wall
 *   prism (~1.5 m mullion grid) contrasting dramatically with a tall totally windowless crisp white
 *   structural end core standing on two tall 2-storey white square corner pilotis over a shaded recessed
 *   garden undercroft, plus rooftop lightning rod and dense tropical planter bed along Heng Mui Keng Terrace.
 * - dossiers/soc/com4-01.jpg (right half) & dossiers/biz/biz2-kv-02.jpg (background right):
 *   i4.0 is a stepped crisp white rendered/panelled 5-storey research block with stacked pale blue-tinted
 *   ribbon/curtain corner glazing bays, tall square white corner pilotis under an overhanging west block,
 *   and staggered vertical rectangular blue windows on the white walls; immediately abutting its NW corner
 *   sits w1317064106 — a crisp 2-storey white utility/substation wing with 3 pale-grey double doors and
 *   rooftop steel safety railings.
 */

const I3_ID = 'w54619687';
const I4_ID = 'w54619703';
const I4_ANNEX_ID = 'w1317064106';

export default defineBuilding({
  id: 'soc-i3-i4',
  replaces: [I3_ID, I4_ID, I4_ANNEX_ID],
  sources: [
    'dossiers/soc/i3-01.jpg: i3 / I-Cube dark grey-blue flush glass curtain wall, crisp grid mullions, contrasting windowless white end core on tall 2-storey white square corner pilotis',
    'dossiers/soc/com4-01.jpg (right half): 2023 i4.0 crisp white panels, blue-tinted corner curtain bays, square white corner pilotis, and 2-storey white NW utility annex (w1317064106) with 3 grey double doors & roof railing',
    'dossiers/biz/biz2-kv-02.jpg (background right): i4.0 crisp white upper facade with stacked blue corner glazing & staggered punched windows',
    'OSM footprints w54619687 (5 lv / 20 m), w54619703 (5 lv / 20 m), w1317064106',
  ],
  guesses: [
    'north & east rear elevations of i3 repeat the flush dark smoky glass curtain wall & white core contrast',
    'east uphill rear elevation of i4.0 repeats the crisp white panelled & blue-glazed bays',
    'flat roofs with standard rooftop plant enclosures',
  ],
  build(b, site) {
    buildI3(b, site);
    buildI4(b, site);
  },
});

function buildI3(b: Builder, site: Site) {
  const def = site.def(I3_ID);
  const fp = clean(def.poly);
  const g = groundRange(site, fp);

  // Heng Mui Keng Terrace SW side sits at g = 24.5-25.6 m; NW drops to 21.0 m; NE rises to 28.6 m.
  const yBase = g.min - 2.0; // 19.0 m
  const yL1 = 24.5; // Heng Mui Keng Terrace main level
  const floorH = 3.9;
  const floors = 5;
  const yTop = yL1 + floors * floorH; // 44.0 m (~19.5 m above Heng Mui Keng Terrace)
  const parapet = 0.65;

  // Split off the signature SE white piloti end core (x > -42, z > 480) from the main dark-glass curtain prism (i3-01.jpg)
  // Edge [32]->[33]: (-28.3, 506.3) -> (-91.8, 483.4), outward normal (-0.34, 0.94) facing SSW toward Heng Mui Keng Terrace!
  const pSouthE = fp[32]; // (-28.3, 506.3)
  const pSouthW = fp[33]; // (-91.8, 483.4)
  const sL = dist2(pSouthE, pSouthW);
  const ux = (pSouthW[0] - pSouthE[0]) / sL; // pointing WNW along south face
  const uz = (pSouthW[1] - pSouthE[1]) / sL;

  // White structural end core occupies the eastmost ~11 m of the south wing (standing on 2-storey white pilotis!)
  const splitPt: P2 = [pSouthE[0] + ux * 11.5, pSouthE[1] + uz * 11.5];
  const glassBody = clipHalfPlane(fp, splitPt, [ux, uz]);
  const whiteCore = clipHalfPlane(fp, splitPt, [-ux, -uz]);

  const darkCurtain: FacadeRecipe = {
    kind: 'curtain',
    wall: PAL.metalDark,
    glass: PAL.i3Glass,
    spandrel: PAL.i3Glass,
    bay: 1.5,
    sill: 0.15,
    head: 3.7,
    reveal: 0.04,
    mullion: { width: 0.05, depth: 0.06, surface: PAL.metalDark },
  };

  // Main flush dark grey-blue glass curtain-wall prism
  if (glassBody.length >= 3) {
    b.storeys(glassBody, { y0: yL1, floors, floorH, parapet, base: yBase }, darkCurtain);
    b.roof(glassBody, yTop, parapet, PAL.roofDeck, PAL.metalDark);
    b.roofPlant(glassBody, yTop, PAL.metalMid);
  }

  // Contrasting tall windowless crisp white end core standing on 2-storey white corner pilotis (i3-01.jpg right!)
  if (whiteCore.length >= 3) {
    const yPilotiTop = yL1 + 2 * floorH; // ~7.8 m clear open garden undercroft!
    // Recessed dark-glass undercroft behind the white corner pilotis
    const coreRecessed = offset(whiteCore, -3.2);
    if (coreRecessed.length >= 3) {
      b.storeys(coreRecessed, { y0: yBase, floors: 3, floorH: (yPilotiTop - yBase) / 3 }, darkCurtain);
    }
    // Upper 3 storeys (L3-L5): crisp windowless white rendered/panelled slab wrapping over the pilotis,
    // with flush curtain glazing recessed into its right-hand SE side face (i3-01.jpg far right)
    b.prism(whiteCore, yPilotiTop, yTop + parapet, PAL.i3White, {
      top: PAL.roofDeck,
      bottom: PAL.i3White,
      reach: 'always',
      collide: true,
    });
    const seA = fp[31];
    const seB = fp[32];
    if (dist2(seA, seB) > 4.0) {
      b.glazing([seA, seB], {
        y0: yPilotiTop + 0.3,
        y1: yTop - 0.8,
        bay: 1.5,
        glass: PAL.i3Glass,
        mullion: { width: 0.05, depth: 0.07, surface: PAL.metalDark },
        transoms: [yPilotiTop + floorH, yPilotiTop + 2 * floorH],
        collide: false,
      });
    }
    // Two tall slender white square corner pilotis (0.85 x 0.85 m) carrying the white core down to the ground (i3-01.jpg!)
    const pilotiPts: P2[] = [
      [pSouthE[0] + ux * 0.7 - uz * 0.7, pSouthE[1] + uz * 0.7 + ux * 0.7],
      [pSouthE[0] + ux * 10.6 - uz * 0.7, pSouthE[1] + uz * 10.6 + ux * 0.7],
      [fp[31][0] + ux * 0.8 + uz * 0.8, fp[31][1] + uz * 0.8 - ux * 0.8],
    ];
    for (const [px, pz] of pilotiPts) {
      const gp = site.ground(px, pz);
      b.box([px, gp - 1.0, pz], [0.85, yPilotiTop - gp + 1.2, 0.85], PAL.i3White, {
        yaw: Math.atan2(uz, ux),
        collide: true,
        reach: 'always',
      });
    }
    // Slender rooftop lightning rod on the crisp white core (i3-01.jpg top)
    b.column(pSouthE[0] + ux * 5.0 - uz * 4.0, pSouthE[1] + uz * 5.0 + ux * 4.0, 0.05, yTop + parapet, yTop + parapet + 3.2, PAL.metalLight, 'near');
  }

  // Dense tropical planter bed hugging the base of the SW glass curtain wall along Heng Mui Keng Terrace (i3-01.jpg)
  const bed = clean([
    [pSouthW[0] + ux * -4.0, pSouthW[1] + uz * -4.0],
    [splitPt[0], splitPt[1]],
    [splitPt[0] - uz * 3.8, splitPt[1] + ux * 3.8],
    [pSouthW[0] + ux * -4.0 - uz * 3.8, pSouthW[1] + uz * -4.0 + ux * 3.8],
  ]);
  b.planting(bed, { size: 1.15, density: 1.4 });
}

function buildI4(b: Builder, site: Site) {
  const def = site.def(I4_ID);
  const fp = clean(def.poly);
  const g = groundRange(site, fp);

  // West Research Link frontage sits at g = 21.9-24.5 m; east hillside climbs steeply to 40.1 m!
  // In com4-01.jpg, i4.0 rises ~5 storeys (~20 m) above Research Link at the west/NW corner -> yTop ≈ 44.5 m,
  // stepping up cleanly into the east hillside (with a 2-storey white upper tier above the 40 m ridge!).
  const yBase = g.min - 2.0; // 19.9 m
  const yL1 = 23.6; // Research Link carpark datum (com4-01.jpg)
  const floorH = 4.15;
  const floors = 5;
  const yTop = yL1 + floors * floorH; // 44.35 m
  const parapet = 1.0;

  // Recessed dark ground level under the overhanging white NW corner (piloti bay visible on right of com4-01.jpg!)
  const whitePunched: FacadeRecipe = {
    kind: 'punched',
    wall: PAL.i4White,
    glass: PAL.i4Glass,
    bay: 3.4,
    open: 0.44,
    sill: 0.9,
    head: 2.95,
    reveal: 0.25,
    mullion: { width: 0.06, depth: 0.07, surface: PAL.metalLight },
  };
  const cornerCurtain: FacadeRecipe = {
    kind: 'curtain',
    wall: PAL.i4White,
    glass: PAL.i4Glass,
    spandrel: PAL.i4White,
    bay: 1.8,
    sill: 0.5,
    head: 3.35,
    reveal: 0.12,
    mullion: { width: 0.06, depth: 0.08, surface: PAL.metalLight },
  };

  // Main 5-storey crisp white research block with blue-glazed corner bays on angled/short return faces (com4-01.jpg, biz2-kv-02.jpg)
  b.storeys(fp, { y0: yL1, floors, floorH, parapet, base: yBase }, (a, c, len) => {
    const n = edgeNormal(a, c);
    // Corner/SW/NW faceted bays get the bright pale blue-tinted ribbon curtain glass seen in com4-01.jpg & biz2-kv-02.jpg
    if (len < 12.5 && n[0] < 0.2) return cornerCurtain;
    return whitePunched;
  });
  b.roof(fp, yTop, parapet, PAL.roofDeck, PAL.i4White);
  b.roofPlant(fp, yTop, PAL.metalLight);

  // --- w1317064106: Crisp 2-storey white utility/substation annex right on i4.0's NW corner (com4-01.jpg right-center!) ---
  const annex = site.def(I4_ANNEX_ID);
  const afp = clean(annex.poly);
  const ga = groundRange(site, afp);
  const yAnnexTop = ga.min + 7.2; // 2 storeys (~7.2 m tall, correcting OSM's default 16 m!)
  b.prism(afp, ga.min - 1.5, yAnnexTop, PAL.i4White, { top: PAL.roofDeck, reach: 'always', collide: true });
  b.prism(offset(afp, 0.12), yAnnexTop - 0.22, yAnnexTop + 0.06, PAL.metalLight, {
    top: PAL.roofDeck,
    collide: false,
    reach: 'mid',
  });
  // 3 large pale-grey utility double doors facing Research Link (edge [2]->[3]: (-120.0, 200.7) -> (-122.7, 194.7))
  const dA = afp[2];
  const dB = afp[3];
  const dL = dist2(dA, dB);
  for (let k = 0; k < 3; k++) {
    const u0 = 0.5 + k * ((dL - 1.0) / 3);
    const u1 = u0 + (dL - 1.0) / 3 - 0.35;
    wallBox(b, dA, dB, u0, u1, ga.min + 0.1, ga.min + 3.4, -0.04, 0.12, PAL.metalLight, 'mid');
  }
  // Rooftop galvanized safety railing around the 2-storey white annex (com4-01.jpg right-center)
  b.railing(afp, yAnnexTop, 1.1, PAL.metalLight, null, true);
}
