import { clean, defineBuilding, dist2, offset, resample, surf, type P2 } from '../../bake/builder.ts';

/** The covered service reservoir on the ridge and the stone wall that holds its bank above Kent Ridge Road. */
const TANK = 'w453911862';
const WHITE = surf('render', '#dcdcd8'),
  ROOF = surf('membrane', '#c4c6c4'),
  STONE = surf('concrete', '#6f675d');
/** Foot of the wall, on the far side of the footpath from the road (OSM w634934091). */
const WALL: P2[] = [
  [313, 202.4],
  [294, 200.6],
  [271, 201.2],
  [248, 201.8],
];

export default defineBuilding({
  id: 'science-reservoir',
  replaces: [TANK],
  sources: [
    'KartaView 1872727161 (2023-03-09, from (298.4, 196.8) looking west): plain white cylinder with a shallow domed roof and a small central vent, on a grass bank held by a rubble-stone wall along the footpath',
    'OSM w453911862: outline',
  ],
  guesses: ['tank height 12 m, scaled by eye from the photo', 'the two ends of the stone wall, and its height of 1.6 m'],
  build(b, site) {
    const ring = clean(site.def(TANK).poly),
      g = Math.min(...ring.map((p) => site.ground(p[0], p[1]))),
      top = Math.max(...ring.map((p) => site.ground(p[0], p[1]))) + 12;
    b.prism(ring, g - 1, top, WHITE, { top: ROOF, reach: 'always' });
    b.prism(offset(ring, 0.25), top - 0.5, top, WHITE, { top: ROOF, bottom: WHITE, reach: 'far', collide: false });
    for (const [inset, up] of [
      [-2.5, 0.5],
      [-5.5, 0.9],
      [-9, 1.2],
    ])
      b.prism(offset(ring, inset), top - 0.1, top + up, ROOF, { top: ROOF, reach: 'far', collide: false });
    b.prism(offset(ring, -10.6), top, top + 2.2, WHITE, { top: ROOF, reach: 'mid', collide: false });

    const foot = resample(WALL, 6);
    for (let i = 1; i < foot.length; i++) {
      const [p, q] = [foot[i - 1], foot[i]],
        L = dist2(p, q),
        n: P2 = [(p[1] - q[1]) / L, (q[0] - p[0]) / L],
        s = n[1] > 0 ? 0.5 : -0.5,
        y = Math.min(site.ground(...p), site.ground(...q));
      b.prism(clean([p, q, [q[0] + n[0] * s, q[1] + n[1] * s], [p[0] + n[0] * s, p[1] + n[1] * s]]), y - 1, y + 1.6, STONE, { top: STONE, reach: 'far' });
    }
  },
});
