import { clean, defineBuilding, surf, type FacadeRecipe, type P2 } from '../../bake/builder.ts';
import { Draft, wall } from './kit.ts';
import { DARK, FRAME, L1, LIB, RAIL, WHITE } from './library-plan.ts';

const PLAN: P2[] = [[-302.5, 30], [-271.3, 30.6], [-271.5, 43.9], [-268, 43.9], [-268.9, 92.3], [-303.7, 91.7]];
// Aligned floor-for-floor with main Central Library (L1 = 33.5, 5 x 3.78 m = 52.4 m matching CLB TOP = 52.6 m; clb-01.jpg).
const FLOOR = 3.78,
  Y0 = L1,
  FLOORS = 5,
  TOP = Y0 + FLOORS * FLOOR;
const BASE = surf('render', '#c4c2bd'),
  DECK = surf('membrane', '#aeb0ac');
const BANDS: FacadeRecipe = {
  kind: 'ribbon',
  wall: WHITE,
  glass: DARK,
  bay: 1.25,
  sill: 1.15,
  head: 2.95,
  reveal: 0.6,
  mullion: { width: 0.07, depth: 0.08, surface: FRAME },
  ledge: { depth: 0.7, thick: 0.5, at: 0, surface: WHITE },
  endPier: 1.4,
};

export default defineBuilding({
  id: 'central-library-annexe',
  replaces: ['w140087398'],
  replacesRoads: ['w1166292704'],
  sources: [
    'OSM w140087398: footprint, five levels; w1166292704: drive in from Kent Ridge Road',
    'dossiers/central/clb-01.jpg: a white building with dark window bands stands behind the library here',
  ],
  guesses: ['no photo shows it: storeys, bands and colours follow the library it was built to extend', 'roof plant and the loading bay on the north side'],
  build(b) {
    const d = new Draft(b, LIB),
      ring = clean(LIB.ring(PLAN));
    b.prism(ring, 26.5, Y0, BASE);
    ring.forEach((p, i) => wall(b, p, ring[(i + 1) % ring.length]!, Y0, FLOORS, FLOOR, TOP + 0.8, BANDS));
    b.roof(ring, TOP, 0.8, DECK, WHITE);
    d.box(-296, 58, -288, 66, TOP, TOP + 3, WHITE, { reach: 'far' });
    d.box(-280, 74, -274.5, 81, TOP, TOP + 1.8, surf('louvre', '#b7bab8'), { reach: 'far' });
    // Loading bay at road level: a short deck from Kent Ridge Road to a recessed door.
    d.box(-299.5, 24, -292.6, 30.2, 52.4, 53.2, surf('concrete', '#a5a49f'), { reach: 'far', collide: false });
    b.floor(LIB.rect(-299.5, 24, -292.6, 30.2), 53.2);
    d.bit(-298, 29.95, -294, 30.1, 53.2, 55.9, surf('louvre', '#8d9194'), 'mid');
    d.box(-300, 28.4, -292, 30.1, 56, 56.2, WHITE, { reach: 'mid' });
    for (const u of [-299.4, -292.7]) d.rail([[u, 24.2], [u, 29.8]], 53.2, 1.05, RAIL);
  },
});
