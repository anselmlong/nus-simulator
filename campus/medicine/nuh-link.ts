import { defineBuilding, offset, surf, type P2 } from '../../bake/builder.ts';

/** The enclosed glass link between the Kent Ridge Wing and the hospital tower, over the drop-off road. */
const A: P2 = [822.4, 316.2],
  B: P2 = [841.8, 334.1],
  HALF = 2.6;
const GLASS = surf('glass', '#3f5a63'),
  FRAME = surf('metal', '#b9bfbf'),
  SLAB = surf('render', '#d3d4cf'),
  SOFFIT = surf('render', '#5b5d5c');

export default defineBuilding({
  id: 'medicine-nuh-link',
  replaces: [],
  replacesRoads: ['w1561302424'],
  sources: [
    'KartaView 1857440537 (2022-07-07, from (852.8, 296.2) looking south-west): two-storey link glazed from floor to roof in narrow bays, dark soffit, vehicles pass below',
    'OSM w1561302424: line',
  ],
  guesses: ['width 5.2 m', 'soffit 5 m over the road and 6.6 m of glass, scaled by eye'],
  build(b, site) {
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]),
      n: P2 = [((B[1] - A[1]) / L) * HALF, (-(B[0] - A[0]) / L) * HALF],
      ring: P2[] = [
        [A[0] + n[0], A[1] + n[1]],
        [B[0] + n[0], B[1] + n[1]],
        [B[0] - n[0], B[1] - n[1]],
        [A[0] - n[0], A[1] - n[1]],
      ],
      y0 = site.ground(832, 325) + 5,
      top = y0 + 7;
    b.prism(ring, y0, y0 + 0.4, SLAB, { bottom: SOFFIT, reach: 'far' });
    b.prism(ring, top, top + 0.4, SLAB, { bottom: SLAB, top: surf('membrane', '#a9aca9'), reach: 'always' });
    b.glazing(offset(ring, -0.12), {
      y0: y0 + 0.4,
      y1: top,
      bay: 1.5,
      closed: true,
      glass: GLASS,
      mullion: { width: 0.07, depth: 0.08, surface: FRAME },
      transoms: [y0 + 3.6],
      reach: 'always',
    });
  },
});
