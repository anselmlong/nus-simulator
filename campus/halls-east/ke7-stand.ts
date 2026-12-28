import { clean, defineBuilding, type P2 } from '../../bake/builder.ts';
import { PAL, framePt, frameRect } from './kit.ts';

/** Open concrete seating on the bank above King Edward VII Hall's basketball court (OSM building=grandstand). */
const COURT: P2 = [381.24, 388.62]; // north corner of the mapped court
const U: P2 = [0.8353, 0.5498]; // along the court's upper side
const V: P2 = [0.5498, -0.8353]; // up the bank
const [U0, U1, V0, V1] = [1.4, 31.4, 0.8, 8.2];
const TIERS = 7,
  RISER = 0.42,
  DEPTH = (V1 - V0) / TIERS,
  Y = 37.91,
  TOP = Y + TIERS * RISER;
const pt = (u: number, v: number) => framePt(COURT, U, V, u, v);
const rect = (u0: number, u1: number, v0: number, v1: number) => clean(frameRect(COURT, U, V, u0, u1, v0, v1));

export default defineBuilding({
  id: 'halls-east-ke7-stand',
  replaces: ['w1150363318'],
  sources: [
    'OSM w1150363318: building=grandstand beside the basketball court',
    'Esri World Imagery z19 (viewed 2026-12-28): seven open tiers, 30 by 7.4 m, one aisle up the middle, a wall at the west end, a short path at the top; the OSM outline is shorter',
  ],
  guesses: ['step height 0.42 m', 'plain concrete, and no rails: none can be made out from above'],
  grades: [{ ring: rect(U0 - 0.4, U1 + 0.4, V0, V1 + 1.6), y: (x, z) => Y + RISER * Math.min(TIERS, Math.max(0, ((x - COURT[0]) * V[0] + (z - COURT[1]) * V[1] - V0) / DEPTH)) - 0.25, falloff: 4 }],
  clearTrees: [rect(U0 - 1, U1 + 1, V0 - 2, V1 + 3)],
  build(b) {
    for (let i = 0; i < TIERS; i++) b.prism(rect(U0, U1, V0 + i * DEPTH, V1), Y - 0.8, Y + (i + 1) * RISER, PAL.bleacher, { reach: 'far', collide: true });
    const mid = 16.3;
    b.stairs(pt(mid, V0 - DEPTH / 2), pt(mid, V1 - DEPTH / 2), 1.6, Y, TOP, PAL.bleacher);
    b.prism(rect(mid - 0.8, mid + 0.8, V1, V1 + 2), TOP - 0.8, TOP, PAL.paver, { reach: 'far', collide: true });
    b.prism(rect(U0 - 0.25, U0, V0, V1), Y - 0.8, TOP + 0.3, PAL.bleacher, { reach: 'far', collide: true });
  },
});
