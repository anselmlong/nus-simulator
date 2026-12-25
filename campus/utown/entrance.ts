import { clean, defineBuilding, spline, surf, type P2 } from '../../bake/builder.ts';
import { cell, frame, PAL, sign } from './kit.ts';

/** Name wall on the grass between Dover Road and College Avenue West: a blue NUS slab half hidden by a white one. */
const FACE = frame([-363, -1354.2], [-369, -1354.6]);

export default defineBuilding({
  id: 'utown-entrance',
  replaces: [],
  sources: ['dossiers/utown-core/utown-entrance-01.jpg: form, colours, lettering, trees; geotag (-377, -1360)'],
  guesses: [
    'exact spot on the verge, good to about 10 m',
    'sizes: 5.9 m long and 1.35 m high, scaled on the lamp post and car behind',
  ],
  build(b, site) {
    // people read it from Dover Road, on the north
    const f = FACE.n[1] < 0 ? FACE : frame([-369, -1354.6], [-363, -1354.2]),
      y = Math.min(...[0, 3, 6].map((u) => site.ground(...f.at(u, 0.4)))) - 0.02,
      // `s` metres from the left end as read
      at = (s0: number, s1: number, o0: number, o1: number) => cell(f, 6 - s1, 6 - s0, o0, o1);
    const blue = at(0, 3.3, -0.35, 0),
      white = at(1.7, 5.95, 0, 0.45);
    b.prism(blue, y - 0.6, y + 1.38, PAL.nusBlue);
    b.prism(at(-0.02, 1.75, -0.3, 0.03), y + 0.02, y + 0.24, PAL.nusOrange, { collide: false });
    b.prism(white, y - 0.6, y + 1.08, surf('render', '#d9d8d1'));
    const words = (s0: number, s1: number, o: number): [P2, P2] => [f.at(6 - s1, o), f.at(6 - s0, o)];
    sign(b, words(1.95, 5.75, 0.45), 'University Town', {
      y: y + 0.42,
      height: 0.3,
      surface: PAL.signDark,
      reach: 'mid',
      font: 'optimer_bold',
      spacing: 1.12,
      at: 0.5,
    });
    sign(b, words(0.72, 1.62, 0), 'NUS', { y: y + 0.86, height: 0.29, surface: PAL.signWhite, reach: 'mid', at: 0.45 });
    sign(b, words(0.76, 1.7, 0), 'National University', {
      y: y + 0.72,
      height: 0.055,
      surface: PAL.signWhite,
      reach: 'near',
      font: 'helvetiker_regular',
    });
    sign(b, words(0.76, 1.4, 0), 'of Singapore', {
      y: y + 0.6,
      height: 0.055,
      surface: PAL.signWhite,
      reach: 'near',
      font: 'helvetiker_regular',
    });
    // crest: an orange shield with a white rim
    const shield = (k: number, o: number, s: ReturnType<typeof surf>) => {
      const c = 0.48,
        pts: P2[] = [
          [-0.2, 0.26],
          [0.2, 0.26],
          [0.2, 0],
          [0, -0.27],
          [-0.2, 0],
        ];
      const p = clean(pts).map(([u, h]) => {
        const q = f.at(6 - c - u * k, o);
        return [q[0], y + 0.82 + h * k, q[1]] as const;
      });
      b.face([p[0], p[1], p[2], p[4]], [f.n[0], 0, f.n[1]], s, 'mid');
      b.face([p[4], p[2], p[3]], [f.n[0], 0, f.n[1]], s, 'mid');
    };
    shield(1, 0.02, PAL.signWhite);
    shield(0.88, 0.035, surf('sign', '#c8642c'));
    b.planting(at(-4.4, -1.3, -0.6, 1.2), { size: 1.5, density: 2 });
    b.planting(at(1, 6, -2.4, -0.7), { size: 1, density: 1.6 });
    b.planting(spline([f.at(-2.4, 0.4), f.at(-5, -0.5), f.at(-7, 1.4), f.at(-4, 2.4)], 3), { size: 1, density: 1.4 });
    for (const [u, o, r] of [
      [1.6, -2.6, 7],
      [6.6, -3.6, 6.5],
      [-3.4, -4.4, 6],
      [9.8, -1.6, 6],
    ]) {
      const [x, z] = f.at(u, o);
      b.tree({ x, z, radius: r, species: 'raintree' });
    }
  },
});
