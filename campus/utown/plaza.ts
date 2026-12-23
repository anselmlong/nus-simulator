import { clean, defineBuilding, fillet, offset, resample, surf, type P2 } from '../../bake/builder.ts';

/** Town Plaza: a covered pedestrian deck beside CREATE (OSM building=roof), white slab on round columns. */
export default defineBuilding({
  id: 'utown-plaza',
  replaces: ['r15314907_0'],
  sources: [
    'OSM r15314907',
    'references/utown-create-plaza/ref_03.jpg: white soffit, slim columns',
    'references/utown-create-plaza/ref_04.jpg: low white block',
  ],
  guesses: ['roof height', 'column grid'],
  build(b, site) {
    const ring = fillet(clean(site.def('r15314907_0').poly), 1, 20),
      y = Math.max(...ring.map((p) => site.ground(p[0], p[1]))) + 3.4,
      W = surf('render', '#eceae5');
    b.prism(offset(ring, -0.3), y, y + 0.5, W, { bottom: surf('render', '#cfccc5'), top: surf('membrane', '#9ea19c') });
    b.sweep(
      ring,
      [
        [-0.3, y - 0.1],
        [0.4, y + 0.1],
        [0.4, y + 0.7],
        [-0.2, y + 0.9],
        [-0.4, y + 0.5],
      ],
      W,
    );
    resample(offset(ring, -1.4), 9, true).forEach((p: P2) =>
      b.column(p[0], p[1], 0.32, site.ground(p[0], p[1]) - 0.5, y, W),
    );
  },
});
