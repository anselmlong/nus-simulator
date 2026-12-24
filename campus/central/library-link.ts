import { clean, defineBuilding, surf, type P2 } from '../../bake/builder.ts';
import { Draft, wall } from './kit.ts';
import { DARK, FRAME, L4, L6, LIB, RAIL, SHADE, WHITE } from './library-plan.ts';

const PLAN: P2[] = [[-340.7, 178.6], [-327.2, 178.6], [-327.2, 196.9], [-332.8, 196.9], [-332.8, 184], [-340.7, 184]];
const WALK = 36.9;

export default defineBuilding({
  id: 'central-library-link',
  replaces: ['w142079254'],
  sources: [
    'OSM w142079254 footprint between the Forum and the arts blocks, w1201226901 footway passing below it',
    'https://lib.nus.edu.sg/learning/gen_pub/outreach/cl/CLMap_2024.pdf: "Level 4 corridor to FASS, Arts Canteen"',
  ],
  guesses: ['two storeys on columns with the footway passing under; no photo shows it'],
  build(b) {
    const d = new Draft(b, LIB),
      ring = clean(LIB.ring(PLAN));
    b.prism(ring, L4 - 0.6, L4, WHITE, { bottom: SHADE });
    ring.forEach((p, i) =>
      wall(b, p, ring[(i + 1) % ring.length]!, L4, 2, (L6 - L4) / 2, L6 + 0.7, {
        kind: 'ribbon', wall: WHITE, glass: DARK, bay: 1.3, sill: 1.1, head: 2.6, reveal: 0.4,
        mullion: { width: 0.07, depth: 0.08, surface: FRAME }, ledge: { depth: 0.5, thick: 0.45, at: 0, surface: WHITE },
      }),
    );
    b.roof(ring, L6, 0.7, surf('membrane', '#aeb0ac'), WHITE);
    for (const [u, v] of [[-340, 183.3], [-333.3, 183.3], [-327.7, 183.3], [-332.3, 190], [-327.7, 190], [-332.3, 196.3], [-327.7, 196.3]] as const)
      d.box(u - 0.3, v - 0.3, u + 0.3, v + 0.3, 35, L4 - 0.6, WHITE, { reach: 'far', collide: true });
    d.box(-332.4, 180.4, -329, 183.1, 35.5, WALK, surf('paver', '#a5a29a'), { reach: 'mid', collide: false });
    b.floor(LIB.rect(-332.4, 180.4, -329, 183.1), WALK);
    b.stairs(LIB.at(-330.7, 183), LIB.at(-330.7, 196.5), 2.6, WALK, 40.1, surf('concrete', '#a9a59b'));
    d.rail([[-332.2, 183], [-332.2, 196.3]], 40, 0.9, RAIL);
  },
});
