import {
  clean,
  defineBuilding,
  dist2,
  offset,
  type Builder,
  type P2,
  type Site,
} from '../../bake/builder.ts';
import { groundRange, PAL, wallBox } from './kit.ts';

/**
 * Older Business-cluster Lecture Theatres (LT 16, LT 17, LT 18, LT 19)
 * + Courtyard 1-storey red-brick & white substation shed & covered chiller enclosure (w1150409850, w1150409851).
 *
 * Synthesizes:
 * - dossiers/biz/biz-old-blocks-01.jpg (March 2023):
 *   - LT 17 (w142082470) & LT 19 (w142083509): windowless off-white rendered trapezoidal/chamfered
 *     auditorium boxes (~11.5 m high, correcting OSM's over-tall default 16 m) with crisp vertical panel
 *     joints, thin dark slate-grey perimeter roof fascia/gutter trim, shallow low-pitch roof, and an
 *     open exterior staircase climbing the grassy slope beside LT 17.
 *   - w1150409850 & w1150409851 (center of biz-old-blocks-01.jpg): single-storey red-brick & off-white
 *     rendered substation shed with grey metal louver doors and overhanging flat concrete roof + adjacent
 *     low dark-framed covered chiller enclosure (correcting OSM's erroneous 16 m / 4 lv!).
 */

const LT_IDS = ['w142082467', 'w142082470', 'w142083506', 'w142083509'] as const;
const SHED_ID = 'w1150409850';
const CHILLER_ID = 'w1150409851';

export default defineBuilding({
  id: 'biz-lts-courtyard',
  replaces: [...LT_IDS, SHED_ID, CHILLER_ID],
  sources: [
    'dossiers/biz/biz-old-blocks-01.jpg: 2023 LT 17/19 windowless off-white trapezoidal mass with dark slate top roof trim & hillside access stair; center 1-storey red-brick & white substation shed (w1150409850) + covered chiller enclosure (w1150409851)',
    'OSM footprints w142082467 (LT 16), w142082470 (LT 17), w142083506 (LT 18), w142083509 (LT 19), w1150409850, w1150409851',
  ],
  guesses: [
    'LT 16 and LT 18 (no direct exterior photos) share the same windowless off-white trapezoidal auditorium typology as LT 17/19',
    'roof deck behind the dark slate fascia trim is low-slope membrane with rooftop plant',
  ],
  build(b, site) {
    for (const id of LT_IDS) {
      buildLectureTheatre(b, site, id);
    }

    // Exterior concrete staircase climbing the grassy bank on the south flank of LT 17 (biz-old-blocks-01.jpg right)
    const gFoot = site.ground(-259.0, 353.5);
    const gTop = site.ground(-256.5, 344.5);
    if (gTop > gFoot + 0.3) {
      b.stairs([-259.0, 353.5], [-256.5, 344.5], 2.2, gFoot, gTop, PAL.concrete);
      b.railing(
        [
          [-260.1, 353.5],
          [-257.6, 344.5],
        ],
        (gFoot + gTop) * 0.5,
        1.0,
        PAL.metalDark,
        null,
        false,
      );
    }

    // --- w1150409850: 1-storey red-brick & white-rendered substation shed (biz-old-blocks-01.jpg center!) ---
    buildSubstationShed(b, site, SHED_ID);

    // --- w1150409851: 1-storey dark-framed covered chiller enclosure beside the shed (biz-old-blocks-01.jpg center!) ---
    buildChillerEnclosure(b, site, CHILLER_ID);
  },
});

function buildLectureTheatre(b: Builder, site: Site, id: string) {
  const def = site.def(id);
  const fp = clean(def.poly);
  const g = groundRange(site, fp);

  const yBase = g.min - 2.0;
  // ~11.5 m above uphill entry level (visible proportion in biz-old-blocks-01.jpg, leaner than OSM default 16 m)
  const yTop = g.mid + 11.2;
  const trimH = 0.75;

  // Main windowless off-white rendered auditorium volume
  b.prism(fp, yBase, yTop, PAL.ltOffWhite, { top: PAL.roofDeck, reach: 'always', collide: true });

  // Crisp vertical construction-joint reveal pilasters & dark-grey base plinth strip along faces
  for (let i = 0; i < fp.length; i++) {
    const a = fp[i];
    const c = fp[(i + 1) % fp.length];
    const L = dist2(a, c);
    if (L < 4.0) continue;
    // Vertical shadow joints every ~4.5 m
    const nJoints = Math.max(1, Math.floor(L / 4.5));
    for (let k = 1; k < nJoints; k++) {
      const u = (L * k) / nJoints;
      wallBox(b, a, c, u - 0.05, u + 0.05, yBase + 1.0, yTop - 0.1, 0.0, 0.08, PAL.concrete, 'near');
    }
  }

  // Signature thin dark slate-grey overhanging perimeter roof fascia/gutter trim (biz-old-blocks-01.jpg)
  const fasciaRing = offset(fp, 0.45);
  b.prism(fasciaRing, yTop - 0.15, yTop + trimH, PAL.ltTrimDark, {
    top: PAL.roofDeck,
    bottom: PAL.ltTrimDark,
    collide: false,
    reach: 'always',
  });
  // Slight raised low-pitch center roof deck
  const innerRoof = offset(fp, -1.8);
  if (innerRoof.length >= 3) {
    b.prism(innerRoof, yTop + trimH, yTop + trimH + 0.65, PAL.metalMid, {
      top: PAL.roofDeck,
      collide: false,
      reach: 'far',
    });
  }
}

function buildSubstationShed(b: Builder, site: Site, id: string) {
  const def = site.def(id);
  const fp = clean(def.poly);
  const g = groundRange(site, fp);
  const yBase = g.min - 1.0;
  const yRoof = g.max + 3.8; // Single-storey ~3.8 m tall (correcting OSM's 16 m!)

  // Red-brick lower walls + off-white upper concrete fascia band
  b.prism(fp, yBase, yRoof - 0.65, PAL.brickRed, { top: PAL.concrete, reach: 'always', collide: true });
  b.prism(offset(fp, 0.05), yRoof - 0.65, yRoof, PAL.whiteWall, { top: PAL.roofDeck, reach: 'always', collide: false });
  // Overhanging flat light-grey concrete roof slab
  b.prism(offset(fp, 0.55), yRoof, yRoof + 0.35, PAL.concrete, {
    top: PAL.roofDeck,
    bottom: PAL.soffitLight,
    collide: false,
    reach: 'mid',
  });
  // Grey metal louver & utility doors on the front/side walls (biz-old-blocks-01.jpg)
  for (let i = 0; i < fp.length; i++) {
    const a = fp[i];
    const c = fp[(i + 1) % fp.length];
    const L = dist2(a, c);
    if (L > 4.0) {
      wallBox(b, a, c, L * 0.2, L * 0.78, g.max + 0.2, yRoof - 0.85, -0.04, 0.1, PAL.metalMid, 'near');
    }
  }
}

function buildChillerEnclosure(b: Builder, site: Site, id: string) {
  const def = site.def(id);
  const fp = clean(def.poly);
  const g = groundRange(site, fp);
  const yRoof = g.max + 3.2; // Low open-sided covered chiller shelter (biz-old-blocks-01.jpg)

  // Concrete pad & dark louvered chiller equipment box inside
  b.prism(fp, g.min - 0.8, g.max + 0.18, PAL.concrete, { top: PAL.concrete, reach: 'mid', collide: false });
  const equip = offset(fp, -0.9);
  if (equip.length >= 3) {
    b.prism(equip, g.max + 0.18, g.max + 2.3, PAL.metalDark, { reach: 'mid', collide: true });
  }
  // Slender dark steel corner posts & flat overhanging metal shelter roof
  for (const p of fp as P2[]) {
    b.column(p[0], p[1], 0.12, g.min - 0.5, yRoof, PAL.metalDark, 'near');
  }
  b.prism(offset(fp, 0.45), yRoof, yRoof + 0.25, PAL.metalMid, {
    top: PAL.roofDeck,
    bottom: PAL.metalDark,
    collide: false,
    reach: 'mid',
  });
}
