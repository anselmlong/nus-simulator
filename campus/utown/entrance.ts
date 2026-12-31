import { clean, defineBuilding, surf, type P2 } from '../../bake/builder.ts';
import { cell, frame, PAL, sign } from './kit.ts';

/** Name wall, tall NUS pylon, and walkway directory on the grass verge between Dover Road and College Avenue West. */
const FACE = frame([-363, -1354.2], [-369, -1354.6]);
const NUS_ORANGE = surf('sign', '#e8601c');
const NUS_BLUE = surf('sign', '#2a4a9b');
const SLAB_STONE = surf('concrete', '#e3e3df');
const DIR_BODY = surf('concrete', '#b9b6a8');
const PLINTH = surf('concrete', '#7c7e7c');

export default defineBuilding({
  id: 'utown-entrance',
  replaces: [],
  sources: [
    'dossiers/utown-core/utown-entrance-01.jpg and .audit/realism/refs/utown-entrance/01.jpg: Dover Road overlapping blue/white wall slabs, open verge setting without front hedge, tall slim-stemmed trees',
    '.audit/realism/refs/utown-entrance/02.jpg: 5.5 m tall NUS UTown pylon (curved orange front blade, taller slanted blue rear blade, grey plinth, crest & NUS lettering)',
    '.audit/realism/refs/utown-entrance/03.jpg: 2.2 m NUS wayfinding directory board with orange sloping header and pale grey body',
  ],
  guesses: [
    'exact spot of the wall sign on the verge, good to about 10 m',
    'exact position of the tall NUS pylon (ref 02) and walkway directory (ref 03) relative to the wall sign',
    'whether the Clementi Road mouth has a wall sign of its own (none seen in 2022-23 street photos)',
  ],
  build(b, site) {
    // People read the wall sign from Dover Road on the north
    const f = FACE.n[1] < 0 ? FACE : frame([-369, -1354.6], [-363, -1354.2]),
      y = Math.min(...[0, 3, 6].map((u) => site.ground(...f.at(u, 0.4)))) - 0.02,
      // `s` metres from the left end as read (total ~6.0 m: 2.6 m visible blue left + 3.45 m white stone right)
      at = (s0: number, s1: number, o0: number, o1: number) => cell(f, 6.05 - s1, 6.05 - s0, o0, o1);
    const blue = at(0, 3.8, -0.32, 0),
      white = at(2.55, 6.0, 0, 0.28);
    b.prism(blue, y - 0.6, y + 1.18, NUS_BLUE);
    b.prism(at(-0.02, 2.6, -0.3, 0.04), y + 0.01, y + 0.21, NUS_ORANGE, { collide: false });
    b.prism(white, y - 0.6, y + 0.98, SLAB_STONE);
    const words = (s0: number, s1: number, o: number): [P2, P2] => [f.at(6.05 - s1, o), f.at(6.05 - s0, o)];
    sign(b, words(2.75, 5.85, 0.28), 'University Town', {
      y: y + 0.36,
      height: 0.27,
      surface: PAL.signDark,
      reach: 'mid',
      font: 'helvetiker_bold',
      spacing: 1.14,
      at: 0.5,
    });
    sign(b, words(1.12, 2.15, 0), 'NUS', {
      y: y + 0.78,
      height: 0.28,
      surface: PAL.signWhite,
      reach: 'mid',
      at: 0.45,
    });
    sign(b, words(1.12, 2.32, 0), 'National University', {
      y: y + 0.63,
      height: 0.055,
      surface: PAL.signWhite,
      reach: 'near',
      font: 'helvetiker_regular',
    });
    sign(b, words(1.12, 1.9, 0), 'of Singapore', {
      y: y + 0.52,
      height: 0.055,
      surface: PAL.signWhite,
      reach: 'near',
      font: 'helvetiker_regular',
    });
    // NUS crest: orange shield with a white rim on the blue slab
    const shield = (k: number, o: number, s: ReturnType<typeof surf>) => {
      const c = 0.75,
        pts: P2[] = [
          [-0.2, 0.25],
          [0.2, 0.25],
          [0.2, 0],
          [0, -0.26],
          [-0.2, 0],
        ];
      const p = clean(pts).map(([u, h]) => {
        const q = f.at(6.05 - c - u * k, o);
        return [q[0], y + 0.74 + h * k, q[1]] as const;
      });
      b.face([p[0], p[1], p[2], p[4]], [f.n[0], 0, f.n[1]], s, 'mid');
      b.face([p[4], p[2], p[3]], [f.n[0], 0, f.n[1]], s, 'mid');
    };
    shield(1, 0.02, PAL.signWhite);
    shield(0.88, 0.035, NUS_ORANGE);

    // Tall NUS entrance pylon (~5.5 m high) on the grass mound near the junction (ref 02)
    const pyPt = f.at(-11.5, -2.6);
    const pyY = site.ground(pyPt[0], pyPt[1]) - 0.1;
    const pf = frame(f.at(-12.2, -2.6), f.at(-10.8, -2.6));
    b.prism(cell(pf, 0.1, 1.25, -0.25, 0.25), pyY - 0.5, pyY + 0.85, PLINTH, { reach: 'far', collide: true });
    // Taller slanted blue rear blade (0.85..5.65 m)
    b.prism(cell(pf, 0.0, 1.2, -0.26, -0.02), pyY + 0.85, pyY + 5.65, NUS_BLUE, { reach: 'far', collide: true });
    // Curved/chamfered orange front blade (0.85..5.15 m)
    b.prism(cell(pf, 0.14, 1.32, -0.02, 0.26), pyY + 0.85, pyY + 5.15, NUS_ORANGE, { reach: 'far', collide: true });
    // White crest & NUS lettering high on the pylon face
    const pyFace: [P2, P2] = [pf.at(0.14, 0.26), pf.at(1.32, 0.26)];
    sign(b, pyFace, 'NUS', { y: pyY + 4.05, height: 0.34, surface: PAL.signWhite, out: 0.04, reach: 'mid', at: 0.5 });
    sign(b, pyFace, 'UNIVERSITY TOWN', {
      y: pyY + 1.35,
      height: 0.08,
      surface: PAL.signWhite,
      out: 0.04,
      reach: 'near',
      at: 0.5,
    });

    // Walkway directory board (~2.2 m tall x 1.1 m wide, ref 03)
    const dirPt = f.at(9.5, -1.8);
    const dirY = site.ground(dirPt[0], dirPt[1]) - 0.05;
    const df = frame(f.at(9.0, -1.8), f.at(10.1, -1.8));
    b.prism(cell(df, 0, 1.1, -0.08, 0.08), dirY - 0.3, dirY + 1.65, DIR_BODY, { reach: 'mid', collide: true });
    b.prism(cell(df, 0, 1.1, -0.09, 0.09), dirY + 1.65, dirY + 1.72, NUS_BLUE, { reach: 'mid', collide: false });
    b.prism(cell(df, 0, 1.1, -0.09, 0.09), dirY + 1.72, dirY + 1.84, PAL.white, { reach: 'mid', collide: false });
    b.prism(cell(df, 0, 1.1, -0.1, 0.1), dirY + 1.84, dirY + 2.22, NUS_ORANGE, { reach: 'mid', collide: false });

    // Open grassy verge in front of the wall sign (NO hedge blocking the sign, ref 01); fern/shrub clusters only at the flanks
    b.planting(at(-3.2, -0.5, -0.6, 0.9), { size: 1.1, density: 1.6 });
    b.planting(at(6.8, 9.2, -0.8, 0.8), { size: 1.0, density: 1.5 });
    // Tall slim-stemmed trees with high crowns behind the sign so it isn't buried in dark shade (ref 01)
    for (const [u, o, r] of [
      [1.4, -2.4, 4.8],
      [5.4, -3.2, 5.2],
      [-2.8, -3.6, 5.0],
      [8.6, -2.8, 4.8],
      [-10.0, -4.8, 5.4],
    ]) {
      const [x, z] = f.at(u, o);
      b.tree({ x, z, radius: r, species: 'slim' });
    }
  },
});
