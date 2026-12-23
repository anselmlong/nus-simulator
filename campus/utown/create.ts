import { clean, defineBuilding, offset, resample, surf, type FacadeRecipe, type P2 } from '../../bake/builder.ts';

/** CREATE Tower: three ~15 m bars sliding past one another over a podium. Bar positions carried over from src/landmarks/utown.ts. */
const V: P2 = [0.916, -0.402],
  U: P2 = [0.402, 0.916],
  F = 4;
const BARS = [
  { u0: -891, u1: -871.4, v0: -5, v1: 34, floors: 16, crown: true, sign: false },
  { u0: -871.4, u1: -853.1, v0: 10, v1: 46, floors: 13, crown: false, sign: true },
  { u0: -853.1, u1: -837.9, v0: 21.7, v1: 56, floors: 15, crown: false, sign: false },
];
const at = (u: number, v: number): P2 => [U[0] * u + V[0] * v, U[1] * u + V[1] * v];
const WHITE = surf('render', '#e9e8e4'),
  FRAME = surf('metal', '#a7b0ae');
const CURTAIN: FacadeRecipe = {
  kind: 'curtain',
  wall: WHITE,
  glass: surf('glass', '#3f6660'),
  spandrel: surf('glass', '#98a5a0'),
  bay: 1.5,
  sill: 1.5,
  head: 3.95,
  reveal: 0.08,
  mullion: { width: 0.07, depth: 0.12, surface: FRAME },
  ledge: { depth: 0.22, thick: 0.1, at: 1.45, surface: FRAME },
  endPier: 1.6,
};
export default defineBuilding({
  id: 'utown-create-tower',
  replaces: ['w125842215'],
  sources: [
    'references/utown-create-plaza/ref_01.jpg, ref_02.jpg, ref_04.jpg: bars, white end walls, green glass with pale spandrels, roof frame, red sign',
    'OSM w125842215 (64 m, 16 levels)',
  ],
  guesses: ['which bar sits where in plan', 'podium openings'],
  build(b, site) {
    const pod = clean(site.def('w125842215').poly),
      y0 = Math.max(...pod.map((p) => site.ground(p[0], p[1]))) - 2,
      low = Math.min(...pod.map((p) => site.ground(p[0], p[1]))) - 1;
    b.storeys(
      pod,
      { y0, floors: 3, floorH: F, parapet: 0.8, base: low },
      {
        ...CURTAIN,
        kind: 'ribbon',
        wall: surf('concrete', '#b9b6ac'),
        spandrel: surf('concrete', '#b9b6ac'),
        sill: 1.4,
        head: 3.2,
        reveal: 0.3,
        ledge: undefined,
        endPier: 2,
      },
    );
    b.roof(pod, y0 + 3 * F, 0.8, surf('membrane', '#8f938c'), WHITE);
    for (const r of BARS) {
      const ring = clean([at(r.u0, r.v0), at(r.u1, r.v0), at(r.u1, r.v1), at(r.u0, r.v1)]),
        top = y0 + r.floors * F;
      b.storeys(ring, { y0: y0 + 3 * F, floors: r.floors - 3, floorH: F, parapet: 1.2 }, (p, q) =>
        Math.abs((q[0] - p[0]) * V[0] + (q[1] - p[1]) * V[1]) > 20
          ? CURTAIN
          : { ...CURTAIN, kind: 'punched', bay: 5, open: 0.3, spandrel: WHITE },
      );
      b.roof(ring, top, 1.2, surf('membrane', '#a3a5a1'), WHITE);
      if (r.crown) {
        // open steel frame over the tallest bar
        for (const p of resample(offset(ring, -0.3), 4.5, true))
          b.box([p[0], top + 1, p[1]], [0.25, 6.4, 0.25], FRAME, { reach: 'far' });
        for (const h of [3.6, 7.2])
          b.sweep(
            ring,
            [
              [0, top + h],
              [0.3, top + h + 0.05],
              [0.3, top + h + 0.35],
              [0, top + h + 0.4],
              [-0.6, top + h + 0.4],
            ],
            FRAME,
            'far',
          );
        b.box([mid(ring)[0], top, mid(ring)[1]], [16, 4, 9], WHITE, { yaw: Math.atan2(V[1], V[0]), reach: 'far' });
      } else b.roofPlant(ring, top, surf('louvre', '#b7b9b6'));
      if (r.sign) {
        // on the end wall, as in ref_01 and ref_02
        const s = at(r.u1 - 3, r.v1 + 0.1);
        b.text('CREATE', {
          at: [s[0], top - 1.9, s[1]],
          along: [-U[0], -U[1]],
          height: 1.9,
          spacing: 1.15,
          surface: surf('sign', '#a83a34'),
          font: 'helvetiker_bold',
          reach: 'far',
          depth: 0.2,
        });
      }
    }
  },
});
const mid = (r: P2[]): P2 => [(r[0][0] + r[2][0]) / 2, (r[0][1] + r[2][1]) / 2];
