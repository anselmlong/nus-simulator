import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  obb,
  offset,
  type Builder,
  type P2,
} from '../../bake/builder.ts';
import { PAL, groundRange, wallBox, wallText } from './kit.ts';

/**
 * University Sports Centre (USC, w730956214), its adjacent east poolside block (w1173229006),
 * and the outdoor 50 m Olympic Main Pool + Training Pool immediately to the east.
 *
 * Facts from NUS News (Oct 2017) & Forum Architects:
 * - Three storeys with a triple-height atrium/through-route, indoor Olympic pool open at the
 *   side (large yellow-orange columns, pale blue ribbed ceiling, beige tile deck, white starting
 *   blocks), and a 1,920 m2 indoor sports hall on Level 3.
 * - Off-form pale concrete elongated portals and shifting cladding rhythm.
 * - Because no open exterior photograph was found, the exterior massing is kept restrained and
 *   honest, with all non-documented exterior details explicitly recorded in `guesses`.
 */
const USC_DATUM = 13.65; // East pool-side ground level matching outdoor pool deck (13.7 m)
const L3_Y = USC_DATUM + 9.4; // 23.05 m (L3 indoor sports hall floor)
const USC_TOP = USC_DATUM + 17.6; // 31.25 m (tall L3 sports hall roof)

const POOL_DECK = 13.7; // Graded concrete deck around the outdoor 50 m Main Pool & Training Pool

// Exact OSM coordinates of the outdoor 50 m Olympic Main Pool (w54583486, from old central.ts)
const MAIN_POOL_POLY: P2[] = clean([
  [-65.64, -383.44],
  [-40.32, -385.42],
  [-36.39, -335.14],
  [-61.71, -333.17],
]);

// Outdoor Training Pool north of Main Pool (~25 x 14 m around (-48, -321), dossier section 7)
const TRAIN_POOL_POLY: P2[] = clean([
  [-60.5, -327.8],
  [-36.0, -329.7],
  [-34.9, -315.7],
  [-59.4, -313.8],
]);

export default defineBuilding({
  id: 'ucc-sports-usc',
  replaces: ['w730956214', 'w1173229006'],
  sources: [
    'NUS News (Oct 2017, https://news.nus.edu.sg/new-sporting-arena-on-campus/): 3 storeys, triple-height atrium, L3 1,920 m2 indoor hall, 2 Olympic pools (indoor + outdoor) + outdoor training pool, indoor pool open to the air with large yellow-orange columns, pale blue ribbed ceiling, beige tile deck and white starting blocks',
    'Forum Architects project description: single-cast off-form pale concrete elongated portals and shifting cladding rhythm',
    'OSM w730956214 (USC), w1173229006 (east block), w54583486 (outdoor 50 m Main Pool at -51,-357 and Training Pool at -48,-321)',
  ],
  guesses: [
    'no open exterior photo exists: USC exterior bay rhythm, portal spacing, dark upper cladding contrast, rooftop solar layout, and east-facing UNIVERSITY SPORTS CENTRE sign are restrained architectural guesses',
    'total height 17.6 m above east pool datum (30.4 m elevation) based on 3 storeys with a tall L3 hall',
    'w1173229006 modelled as a 2-storey matching poolside pavilion/stair block rather than the erroneous 16 m OSM height',
    'outdoor pool deck elevation (13.7 m), 8 Olympic lanes, and starting block dimensions',
  ],
  grades: [
    // Level pad for the outdoor 50 m Main Pool, Training Pool deck, and USC's east poolside colonnade
    {
      ring: clean([
        [-84, -390],
        [-31, -392],
        [-29, -309],
        [-82, -308],
      ]),
      y: POOL_DECK - 0.15,
      falloff: 6,
    },
  ],
  paving: [
    clean([
      [-73, -390],
      [-31, -392],
      [-29, -309],
      [-70, -308],
    ]),
  ],
  build(b, site) {
    const uscRing = clean(site.def('w730956214').poly);
    const auxRing = clean(site.def('w1173229006').poly);
    const g = groundRange(site, uscRing);
    const low = g.min - 2.0;

    // --- 1. University Sports Centre (w730956214) ---
    // Grounded concrete foundation plinth for the 8 m west-to-east slope
    b.prism(uscRing, low, USC_DATUM + 0.1, PAL.uscDark, { top: PAL.poolDeck, reach: 'always', collide: true });

    // Lower double-height recessed volume (L1 & L2, y = 12.8..22.2 m) housing the indoor pool & atrium
    const innerLower = offset(uscRing, -2.4);
    b.prism(innerLower.length >= 3 ? innerLower : uscRing, USC_DATUM, L3_Y, PAL.uscGlass, {
      top: PAL.uscCeiling,
      reach: 'always',
      collide: true,
    });
    // Crisp L2 floor slab band & pale blue ribbed ceiling soffit over the open-air indoor pool side (NUS News)
    b.prism(uscRing, L3_Y - 0.65, L3_Y, PAL.uscConcrete, {
      bottom: PAL.uscCeiling,
      reach: 'always',
      collide: true,
    });

    // Large yellow-orange structural columns along the open east indoor-pool colonnade (NUS News photo!)
    for (let i = 0; i < uscRing.length; i++) {
      const a = uscRing[i];
      const c = uscRing[(i + 1) % uscRing.length];
      const len = dist2(a, c);
      const en = edgeNormal(a, c);
      if (len < 10) continue;

      if (en[0] > 0.75) {
        // East open-air poolside colonnade: tall yellow-orange round columns + elongated off-form concrete portal piers
        const nCols = Math.max(2, Math.floor(len / 7.5));
        for (let k = 0; k <= nCols; k++) {
          const f = k / nCols;
          const px = lerp(a[0], c[0], f) - en[0] * 1.0;
          const pz = lerp(a[1], c[1], f) - en[1] * 1.0;
          b.column(px, pz, 0.45, USC_DATUM, L3_Y - 0.6, PAL.uscYellow, 'always');
        }
        // Subtle indoor pool water strip visible inside the open colonnade
        wallBox(b, a, c, 2.0, len - 2.0, USC_DATUM + 0.05, USC_DATUM + 0.2, -3.5, -1.6, PAL.poolWater, 'near');
      } else {
        // West, north & south elongated off-form concrete structural portal piers (Forum Architects)
        const nPiers = Math.max(2, Math.floor(len / 8.0));
        for (let k = 0; k <= nPiers; k++) {
          const u = lerp(0.8, len - 0.8, k / nPiers);
          wallBox(b, a, c, u - 0.55, u + 0.55, low, L3_Y, -1.2, 0.15, PAL.uscConcrete, 'always');
        }
      }
    }

    // Level 3 tall indoor sports hall mass (y = 22.2..30.4 m) with shifting rhythmic cladding & high clerestory glazing
    b.prism(uscRing, L3_Y, USC_TOP, PAL.uscConcrete, {
      top: PAL.roofDeck,
      reach: 'always',
      collide: true,
    });
    b.roof(uscRing, USC_TOP, 0.75, PAL.roofDeck, PAL.uscConcrete);

    // Expressive shifting cladding panels & clerestory glazing bands along L3 hall faces
    for (let i = 0; i < uscRing.length; i++) {
      const a = uscRing[i];
      const c = uscRing[(i + 1) % uscRing.length];
      const len = dist2(a, c);
      const en = edgeNormal(a, c);
      if (len < 12) continue;
      // High horizontal clerestory ribbon window under overhanging fascia
      wallBox(b, a, c, 1.5, len - 1.5, USC_TOP - 2.3, USC_TOP - 0.7, -0.05, 0.12, PAL.uscGlass, 'mid');
      // Shifting vertical concrete & charcoal cladding fins (Forum Architects "movement" theme)
      const nPanels = Math.max(3, Math.floor(len / 5.5));
      for (let k = 0; k < nPanels; k++) {
        const u0 = lerp(1.2, len - 1.2, k / nPanels) + 0.25;
        const u1 = lerp(1.2, len - 1.2, (k + 1) / nPanels) - 0.25;
        const yBot = L3_Y + (k % 2 === 0 ? 0.5 : 1.3);
        const surfTone = k % 3 === 0 ? PAL.uscDark : PAL.uscConcrete;
        wallBox(b, a, c, u0, u1, yBot, USC_TOP - 2.5, 0.02, 0.22, surfTone, 'mid');
      }
      // East poolside facade sign overlooking the Olympic pool
      if (en[0] > 0.85 && len > 35) {
        wallText(b, a, c, 'UNIVERSITY SPORTS CENTRE', {
          fromLeft: Math.max(4, (len - 18) / 2),
          y: USC_TOP - 1.8,
          height: 0.85,
          out: 0.28,
          depth: 0.08,
          surface: PAL.signWhite,
          font: 'helvetiker_bold',
          reach: 'far',
        });
      }
    }

    // Rooftop solar PV panel rows on USC sports hall roof
    const o = obb(uscRing);
    const ux = o.u[0],
      uz = o.u[1],
      vx = -uz,
      vz = ux;
    const yaw = Math.atan2(uz, ux);
    for (let u = -o.hu + 12; u <= o.hu - 12; u += 10) {
      for (let v = -o.hv + 12; v <= o.hv - 12; v += 8) {
        const sx = o.c[0] + ux * u + vx * v;
        const sz = o.c[1] + uz * u + vz * v;
        b.box([sx, USC_TOP + 0.05, sz], [6.8, 0.25, 4.2], PAL.solar, { yaw, reach: 'far' });
      }
    }

    // --- 2. Adjacent East Poolside Block (w1173229006) ---
    // 2-storey concrete & glass pavilion/stair block matching USC (not 16 m generic block)
    b.prism(auxRing, low, USC_DATUM + 7.4, PAL.uscConcrete, {
      top: PAL.roofDeck,
      reach: 'always',
      collide: true,
    });
    b.roof(auxRing, USC_DATUM + 7.4, 0.45, PAL.roofDeck, PAL.uscConcrete);
    for (let i = 0; i < auxRing.length; i++) {
      const a = auxRing[i],
        c = auxRing[(i + 1) % auxRing.length];
      if (dist2(a, c) > 8) {
        wallBox(b, a, c, 1.0, dist2(a, c) - 1.0, USC_DATUM + 1.2, USC_DATUM + 6.2, 0.02, 0.14, PAL.uscGlass, 'mid');
      }
    }

    // --- 3. Outdoor 50 m Olympic Main Pool & Training Pool ---
    buildOutdoorPools(b);
  },
});

function buildOutdoorPools(b: Builder) {
  // Continuous concrete pool deck surrounding both outdoor pools
  const deckRing = clean([
    [-70.5, -388.5],
    [-33.5, -390.8],
    [-30.5, -310.5],
    [-66.0, -309.5],
  ]);
  b.prism(deckRing, POOL_DECK - 3.5, POOL_DECK, PAL.uscDark, {
    top: PAL.poolDeck,
    reach: 'always',
    collide: true,
    occlude: false,
  });

  // 1. 50 m Olympic Main Pool
  const mpCoping = offset(MAIN_POOL_POLY, 0.55);
  b.prism(mpCoping, POOL_DECK - 0.1, POOL_DECK + 0.14, PAL.poolCoping, {
    holes: [MAIN_POOL_POLY],
    reach: 'always',
    collide: false,
    occlude: false,
  });
  b.prism(MAIN_POOL_POLY, POOL_DECK - 0.25, POOL_DECK + 0.06, PAL.poolWater, {
    reach: 'always',
    collide: false,
    occlude: false,
  });

  // 8 Olympic lane ropes + white starting blocks at both ends of the 50 m pool
  const o = obb(MAIN_POOL_POLY);
  const longIsU = o.hu >= o.hv;
  const ax: P2 = longIsU ? o.u : [-o.u[1], o.u[0]];
  const ay: P2 = [-ax[1], ax[0]];
  const halfL = (longIsU ? o.hu : o.hv) - 0.6;
  const halfW = (longIsU ? o.hv : o.hu) - 0.5;
  const yaw = Math.atan2(ax[1], ax[0]);

  for (let lane = 1; lane <= 7; lane++) {
    const f = lerp(-halfW, halfW, lane / 8);
    const lx = o.c[0] + ay[0] * f;
    const lz = o.c[1] + ay[1] * f;
    b.box([lx, POOL_DECK + 0.06, lz], [halfL * 2, 0.06, 0.14], lane === 4 ? PAL.poolOrange : PAL.poolLane, {
      yaw,
      reach: 'near',
    });
  }
  for (let lane = 0; lane < 8; lane++) {
    const f = lerp(-halfW, halfW, (lane + 0.5) / 8);
    for (const endSign of [-1, 1]) {
      const bx = o.c[0] + ax[0] * (endSign * (halfL + 0.85)) + ay[0] * f;
      const bz = o.c[1] + ax[1] * (endSign * (halfL + 0.85)) + ay[1] * f;
      b.box([bx, POOL_DECK + 0.12, bz], [0.68, 0.55, 0.62], PAL.poolCoping, { yaw, reach: 'near' });
    }
  }

  // 2. Adjacent Outdoor Training Pool (north of Main Pool)
  const tpCoping = offset(TRAIN_POOL_POLY, 0.45);
  b.prism(tpCoping, POOL_DECK - 0.1, POOL_DECK + 0.14, PAL.poolCoping, {
    holes: [TRAIN_POOL_POLY],
    reach: 'always',
    collide: false,
    occlude: false,
  });
  b.prism(TRAIN_POOL_POLY, POOL_DECK - 0.25, POOL_DECK + 0.06, PAL.poolWater, {
    reach: 'always',
    collide: false,
    occlude: false,
  });
}
