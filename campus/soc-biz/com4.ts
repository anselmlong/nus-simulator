import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  type FacadeRecipe,
} from '../../bake/builder.ts';
import { groundRange, PAL, wallBox } from './kit.ts';

/**
 * COM4 (w1084196072, 3A Research Link, opened August 2023) — 5-storey purpose-built SoC lab & teaching block.
 *
 * Synthesizes:
 * - com4-02.jpg (March 2023, near completion) & com3-01.jpg (background):
 *   Compact, sharp-edged rectilinear block directly NE of COM3 along Research Link.
 *   5 crisp above-ground floors of high-transparency reflective blue-grey modular curtain glass (#4975A0)
 *   banded horizontally by dark charcoal-black slab/spandrel strips (#40525F) and divided vertically
 *   every 2-3 glass bays by slim warm sand-beige cladding pier panels (#C5BEB2).
 *   Flat roof with thin dark charcoal parapet edge.
 *   Connected on SW corner (-128.0, 190.7) to COM3 via the elevated link bridge w1167145239.
 */

const ID = 'w1084196072';

export default defineBuilding({
  id: 'soc-com4',
  replaces: [ID],
  sources: [
    'dossiers/soc/com4-02.jpg: March 2023 north & west modular blue-grey curtain glass, dark charcoal horizontal spandrels, warm sand-beige vertical pier panels, flat roof',
    'dossiers/soc/com3-01.jpg: sunlit sand-beige vertical piers on west facade',
    'OSM w1084196072 footprint (launched Aug 2023, 5 visible storeys above Research Link)',
  ],
  guesses: [
    'east and south rear elevations repeat the modular curtain-glass, dark spandrel & sand-beige pier grid',
    'ground-level entrance/landscaping behind the March 2023 hoarding continues the dark glazed lobby base',
    'flat roof deck with standard rooftop plant',
  ],
  build(b, site) {
    const def = site.def(ID);
    const fp = clean(def.poly);
    const g = groundRange(site, fp);

    // West Research Link frontage sits at g = 23.4-25.0 m; east hillside climbs to 32.2 m!
    // In com4-02.jpg, 5 crisp full storeys rise above Research Link (~21.5 m -> y = 45.0 m).
    const yBase = g.min - 2.0; // 21.4 m
    const yL1 = 23.5; // Research Link ground datum
    const floorH = 4.25;
    const floors = 5;
    const yTop = yL1 + floors * floorH; // 44.75 m (~21.3 m above Research Link, ~12.5 m above uphill east side)
    const parapet = 0.85;

    const curtainRecipe: FacadeRecipe = {
      kind: 'curtain',
      wall: PAL.com4Spandrel,
      glass: PAL.com4Glass,
      spandrel: PAL.com4Spandrel,
      bay: 1.55,
      sill: 0.45,
      head: 3.35,
      reveal: 0.08,
      mullion: { width: 0.06, depth: 0.09, surface: PAL.metalDark },
    };

    // Main 5-storey curtain-glass block
    b.storeys(fp, { y0: yL1, floors, floorH, parapet, base: yBase }, curtainRecipe);
    b.roof(fp, yTop, parapet, PAL.roofDeck, PAL.com4Spandrel);
    b.roofPlant(fp, yTop, PAL.metalMid);

    // Signature warm sand-beige vertical pier cladding strips every ~4.6 m (2-3 glass bays) + corner piers (com4-02.jpg)
    for (let i = 0; i < fp.length; i++) {
      const a = fp[i];
      const c = fp[(i + 1) % fp.length];
      const L = dist2(a, c);
      if (L < 4.0) continue;
      // Crisp dark charcoal horizontal slab/spandrel bands projecting slightly proud of the glass
      for (let fl = 1; fl <= floors; fl++) {
        const yBand = yL1 + fl * floorH;
        wallBox(b, a, c, 0, L, yBand - 0.55, yBand + 0.3, 0.02, 0.16, PAL.com4Spandrel, 'mid');
      }
      // Slim warm sand-beige vertical pier panels dividing every 3 bays (com4-02.jpg)
      const baySpan = 6.2;
      const nPiers = Math.max(1, Math.round(L / baySpan));
      for (let k = 0; k <= nPiers; k++) {
        const u = (L * k) / nPiers;
        const pw = k === 0 || k === nPiers ? 1.1 : 0.95;
        const u0 = Math.max(0, u - pw / 2);
        const u1 = Math.min(L, u + pw / 2);
        const gLocal = Math.min(site.ground(a[0], a[1]), site.ground(c[0], c[1]));
        wallBox(b, a, c, u0, u1, Math.max(yBase, gLocal - 1.0), yTop + parapet - 0.1, 0.03, 0.22, PAL.com4Pier, 'always');
      }
    }

    // Thin dark charcoal coping cap wrapping the flat roofline
    for (let i = 0; i < fp.length; i++) {
      const a = fp[i];
      const c = fp[(i + 1) % fp.length];
      const n = edgeNormal(a, c);
      if (!Number.isFinite(n[0])) continue;
      wallBox(b, a, c, 0, dist2(a, c), yTop + parapet - 0.15, yTop + parapet + 0.15, 0.0, 0.26, PAL.com4Spandrel, 'always');
    }
  },
});
