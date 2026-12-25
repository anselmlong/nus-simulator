import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  offset,
  type P2,
} from '../../bake/builder.ts';
import { circleRing, groundRange, PAL, wallBox } from './kit.ts';

/**
 * Singapore Synchrotron Light Source (w54619730, 5 Research Link).
 *
 * Synthesizes:
 * - dossiers/soc/com4-02.jpg (right half, March 2023): distinctive 2-storey circular drum building
 *   directly across Research Link from COM4! Smooth pinkish-brown/mauve panelled curved lower plinth
 *   wall with curved concrete ramp & horizontal stainless tubular railing wrapping the road frontage,
 *   two stacked curved bands of large turquoise/blue-green reflective glazing divided by silver-grey
 *   mullions & horizontal transom, topped by a deep dark blue-grey horizontally ribbed curved metal
 *   fascia band and pinkish-brown attic rim.
 * - NUS SSLS official page (https://ssls.nus.edu.sg/): "2-storey, brown and blue circular building"
 *   housing the shielded Helios 2 storage ring (correcting OSM's over-tall default 16 m / 4 lv).
 */

const ID = 'w54619730';

export default defineBuilding({
  id: 'soc-ssls',
  replaces: [ID],
  sources: [
    'dossiers/soc/com4-02.jpg (right half): 2023 circular pinkish-brown drum plinth, curved concrete ramp & stainless horizontal railing, turquoise curved ribbon glazing, dark blue-grey ribbed metal fascia band',
    'https://ssls.nus.edu.sg/ (official NUS SSLS description: 2-storey brown and blue circular building)',
    'OSM w54619730 circular + east-annex footprint',
  ],
  guesses: [
    'north/west rear curve facing Kent Ridge slope repeats the pinkish-brown drum & dark blue-grey ribbed fascia',
    'east rectangular wing ([3]->[6]) is a matching 2-storey concrete/brown service & office annex',
    'low flat/domed central roof cap above the storage ring hall',
  ],
  build(b, site) {
    const def = site.def(ID);
    const fp = clean(def.poly);
    const g = groundRange(site, fp);

    // Research Link south/SE curve sits at g = 25.4-28.5 m; rear hillside climbs to 35.8 m.
    // From com4-02.jpg, the building is 2 storeys (~10.5 m above Research Link at the south front).
    const yBase = g.min - 2.0; // 23.4 m
    const yPlinthTop = 29.0; // Top of curved pinkish-brown plinth & ramp deck (~3.2 m above south kerb)
    const yGlassTop = 34.4; // Top of double-band turquoise curved glazing (~5.4 m glazed band)
    const yRibTop = 35.8; // Top of dark blue-grey horizontally ribbed curved metal fascia
    const yRoof = 37.2; // Top of pinkish-brown curved parapet/attic drum

    // --- 1. Main circular drum + east annex lower plinth (pinkish-brown smooth concrete, com4-02.jpg) ---
    b.prism(fp, yBase, yPlinthTop, PAL.sslsBrown, { top: PAL.concrete, reach: 'always', collide: true });

    // --- 2. Double-band curved turquoise/blue-green glazing around the circular frontage (com4-02.jpg) ---
    // Core recessed slightly behind glazing & mullions
    const glassCore = offset(fp, -0.35);
    b.prism(glassCore, yPlinthTop, yGlassTop, PAL.sslsGlass, { reach: 'always', collide: true });
    // Continuous curved glazing with crisp silver-grey mullions & horizontal mid-transom
    b.glazing(fp, {
      y0: yPlinthTop + 0.05,
      y1: yGlassTop - 0.05,
      bay: 2.3,
      glass: PAL.sslsGlass,
      mullion: { width: 0.14, depth: 0.16, surface: PAL.metalLight },
      transoms: [yPlinthTop + 2.75],
      closed: true,
      collide: false,
    });

    // --- 3. Deep dark blue-grey horizontally ribbed curved metal fascia band (com4-02.jpg) ---
    const ribOuter = offset(fp, 0.45);
    b.prism(ribOuter, yGlassTop - 0.1, yRibTop, PAL.sslsLouvre, {
      bottom: PAL.metalDark,
      top: PAL.sslsBrown,
      collide: false,
      reach: 'always',
    });
    // Horizontal rib accent lines on the fascia
    for (const dy of [0.25, 0.65, 1.05]) {
      b.prism(offset(fp, 0.56), yGlassTop + dy, yGlassTop + dy + 0.1, PAL.metalDark, {
        collide: false,
        occlude: false,
        reach: 'near',
      });
    }

    // --- 4. Top pinkish-brown curved attic/parapet rim & central storage-ring skylight/roof ---
    b.prism(offset(fp, 0.25), yRibTop, yRoof, PAL.sslsBrown, {
      top: PAL.roofDeck,
      collide: false,
      reach: 'always',
    });
    // Slightly raised central cylindrical shield/roof cap over the Helios 2 storage ring
    b.prism(circleRing(-146.5, 108.0, 14.5, 20), yRoof, yRoof + 1.4, PAL.metalLight, {
      top: PAL.roofDeck,
      collide: false,
      reach: 'far',
    });

    // --- 5. Curved concrete walkway ramp & stainless horizontal railing wrapping the south Research Link curve (com4-02.jpg) ---
    // Vertices [7]..[15] trace the sweeping SE-S-SW circular arc facing Research Link!
    const rampPts: P2[] = [];
    for (let i = 7; i <= 15; i++) {
      const p = fp[i % fp.length];
      const prev = fp[(i - 1 + fp.length) % fp.length];
      const next = fp[(i + 1) % fp.length];
      const n = edgeNormal(prev, next);
      rampPts.push([p[0] + n[0] * 1.4, p[1] + n[1] * 1.4]);
    }
    for (let i = 0; i < rampPts.length - 1; i++) {
      const a = rampPts[i];
      const c = rampPts[i + 1];
      const L = dist2(a, c);
      if (L < 0.5) continue;
      const gStep = Math.min(site.ground(a[0], a[1]), site.ground(c[0], c[1]));
      wallBox(b, a, c, 0, L, gStep - 0.8, yPlinthTop - 0.35, -1.4, 0.2, PAL.sslsBrown, 'mid', true);
    }
    b.railing(rampPts, yPlinthTop - 0.35, 1.05, PAL.metalLight, null, false);
  },
});
