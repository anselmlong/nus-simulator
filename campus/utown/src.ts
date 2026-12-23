import { clean, defineBuilding, fillet, offset, resample, surf } from '../../bake/builder.ts';

/** Stephen Riady Centre, from the lawn front in utown-create-plaza/ref_04: recessed ground floor on columns, white slab, tall near-black glass, white fascia, planted roof. */
const WHITE = surf('render', '#eeede8'),
  SOFFIT = surf('render', '#c4c1ba'),
  BLACK = surf('glass', '#23272a'),
  IRON = surf('metal', '#4a4e50');
export default defineBuilding({
  id: 'utown-src',
  replaces: ['w125774787', 'w438349842'],
  sources: [
    'references/utown-create-plaza/ref_04.jpg: lawn front',
    'OSM w125774787, w438349842',
    'src/landmarks/utown.ts: 36 m dark disc over the forum, 14.5 m overall height',
  ],
  guesses: ['road side repeats the lawn front', 'disc height and column positions'],
  build(b, site) {
    const ring = fillet(clean(site.def('w125774787').poly), 2.2, 15),
      y = [...ring].map((p) => site.ground(p[0], p[1])).sort((a, c) => a - c),
      y0 = y[Math.floor(y.length * 0.3)] + 0.3,
      low = y[0] - 1,
      F1 = y0 + 4.4,
      F2 = y0 + 12.4;
    b.prism(offset(ring, -0.4), low, y0, surf('concrete', '#b2aea4'), {
      top: surf('paver', '#b9ab95'),
      occlude: false,
    });
    b.glazing(offset(ring, -3.4), {
      y0,
      y1: F1,
      bay: 2.2,
      glass: surf('glass', '#2a2f31'),
      mullion: { width: 0.08, depth: 0.1, surface: IRON },
      transoms: [y0 + 2.7],
      closed: true,
    });
    for (const p of resample(offset(ring, -1), 8, true)) b.column(p[0], p[1], 0.4, low, F1, WHITE, 'far');
    b.sweep(
      ring,
      [
        [-3.4, F1 - 0.05],
        [0, F1],
        [0.25, F1 + 0.15],
        [0.25, F1 + 1.05],
        [-0.5, F1 + 1.15],
      ],
      [SOFFIT, WHITE],
    );
    b.glazing(offset(ring, -0.6), {
      y0: F1 + 1.1,
      y1: F2,
      bay: 1.7,
      glass: BLACK,
      mullion: { width: 0.06, depth: 0.09, surface: IRON },
      closed: true,
    });
    b.sweep(
      ring,
      [
        [-0.7, F2 - 0.1],
        [0.5, F2],
        [0.8, F2 + 0.3],
        [0.7, F2 + 1],
        [0.2, F2 + 1.4],
        [-0.5, F2 + 1.4],
        [-0.5, F2 + 0.6],
      ],
      [SOFFIT, WHITE],
    );
    b.prism(offset(ring, -0.5), F2 + 0.4, F2 + 0.65, surf('hedge', '#5d7a41'));
    const c = site.def('w438349842'),
      disc = Array.from(
        { length: 40 },
        (_, i) => [c.cx + 18 * Math.cos((i / 40) * 6.28318), c.cz + 18 * Math.sin((i / 40) * 6.28318)] as const,
      );
    b.prism(disc, F2 + 3.6, F2 + 4.2, surf('metal', '#3e4244'), { bottom: surf('metal', '#4b4f51') });
    b.sweep(
      disc,
      [
        [0, F2 + 3.5],
        [0.4, F2 + 3.9],
        [0, F2 + 4.3],
      ],
      WHITE,
    );
    for (let i = 0; i < 40; i += 5)
      b.column(c.cx + (disc[i][0] - c.cx) * 0.8, c.cz + (disc[i][1] - c.cz) * 0.8, 0.35, low, F2 + 3.6, WHITE, 'far');
  },
});
