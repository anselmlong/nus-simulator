import { clean, defineBuilding, offset, surf, type FacadeRecipe, type P2, type Ring } from '../../bake/builder.ts';

/** UTown Residence. OSM gives one 96-99 m outline per block, but ref_05 shows clear sky where the west half would stand, so that half is podium. */
const FRAME = surf('render', '#77787a'),
  BUFF = surf('render', '#cfc6b4');
const WALL: FacadeRecipe = {
  kind: 'punched',
  wall: BUFF,
  glass: surf('glass', '#33454a'),
  bay: 3.6,
  open: 0.74,
  sill: 0.9,
  head: 2.7,
  reveal: 0.4,
  endPier: 1.2,
  mullion: { width: 0.08, depth: 0, surface: surf('metal', '#d6d3ca') },
  ledge: { depth: 0.3, thick: 0.15, at: 0.7, surface: surf('render', '#d9d2c3') },
};
const BLOCKS: { id: string; tower: Ring; floors: number; height: number }[] = [
  {
    id: 'r7765113_0',
    floors: 25,
    height: 98.7,
    tower: [
      [-281.5, -993],
      [-268, -997.6],
      [-254.4, -951.7],
      [-269.4, -946.2],
    ],
  },
  {
    id: 'r7765114_0',
    floors: 24,
    height: 96,
    tower: [
      [-272, -936.5],
      [-259, -940.4],
      [-244, -902],
      [-262, -898],
    ],
  },
];
export default defineBuilding({
  id: 'utown-residence',
  replaces: BLOCKS.map((b) => b.id),
  sources: [
    'references/utown-colleges/ref_01.jpg: buff walls, banded windows, grey frame, NUS letters',
    'references/utown-erc-green/ref_05.jpg: clear sky up to a bearing that puts the tower south of z = -997 and east of x = -282',
    'OSM r7765113, r7765114: outline, floors, height',
  ],
  guesses: ['tower plan within the outline', 'two-storey podium'],
  build(b, site) {
    for (const k of BLOCKS) {
      const d = site.def(k.id),
        ring = clean(d.poly),
        holes = (d.holes ?? []).map((h) => clean(h)),
        g = ring.map((p) => site.ground(p[0], p[1])).sort((x, y) => x - y),
        y0 = g[g.length >> 1] + 0.2,
        fh = k.height / k.floors,
        pod = y0 + 2 * fh;
      b.storeys(ring, { y0, floors: 2, floorH: fh, parapet: 1, base: g[0] - 1, holes }, WALL);
      b.roof(ring, pod, 1, surf('membrane', '#a5a69f'), BUFF, holes);
      const t = clean(k.tower),
        top = y0 + k.height - 4;
      b.storeys(t, { y0: pod, floors: k.floors - 3, floorH: fh }, (_p, _q, len) =>
        len < 7 ? { ...WALL, kind: 'blank' } : WALL,
      );
      b.prism(offset(t, 0.6), pod + (k.floors - 3) * fh, top + 4, FRAME, {
        bottom: FRAME,
        top: surf('membrane', '#8c8d8a'),
      });
      if (k.id === 'r7765113_0') {
        // the framed end wall faces the ERC forecourt (ref_01)
        const a = [-281.5, -993] as P2,
          c = [-268, -997.6] as P2,
          L = Math.hypot(c[0] - a[0], c[1] - a[1]),
          n: P2 = [(c[1] - a[1]) / L, -(c[0] - a[0]) / L];
        b.text('NUS', {
          at: [c[0] + n[0] * 0.65 - ((c[0] - a[0]) / L) * 2, top + 0.6, c[1] + n[1] * 0.65 - ((c[1] - a[1]) / L) * 2],
          along: [a[0] - c[0], a[1] - c[1]],
          height: 2.2,
          surface: surf('sign', '#e0762c'),
          font: 'helvetiker_bold',
          reach: 'far',
        });
      }
    }
  },
});
