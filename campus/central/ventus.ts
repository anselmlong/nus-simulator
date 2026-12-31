import { clean, defineBuilding, edgeNormal, hash, surf, type Builder, type P2, type P3 } from '../../bake/builder.ts';
import { wall } from './kit.ts';

/**
 * Ventus (w503403831, 8 Kent Ridge Drive) — Office of Campus Amenities / green-walled eco-building.
 *
 * Rebuilt from .audit/realism/refs/ventus/01.jpg..05.jpg (2023):
 * - 05.jpg (full Kent Ridge Drive pano): crisp white concrete end wall (#dddfde) with `Ventus` signage
 *   and adjacent full-height multi-tone slanting green planted wall facing Kent Ridge Drive.
 * - 01.jpg, 02.jpg, 03.jpg, 04.jpg: dense 10–15 m tropical tree belt (including huge 14 m fig crown at the
 *   south corner), 1 m perimeter hedges & purple-leaved ground cover screening the white horizontal slabs;
 *   low dark-green covered walkway (#2e5b45) on slim green posts along the west pavement, and hanging
 *   green creepers draping the adjacent high concrete footbridge entry.
 */

/** OSM outline, from the green wall on Kent Ridge Drive round by the south. */
const PLAN: P2[] = [
  [-653.5, 114.2], [-651.8, 127.3], [-671.7, 129.8], [-671.4, 136.2], [-656.9, 136.4], [-656.6, 143.9],
  [-663.6, 143.8], [-663.5, 149.3], [-677.8, 149.6], [-673.6, 159.7], [-679.5, 159.2], [-683.5, 159.1],
  [-686.3, 161], [-691, 167], [-697.7, 177.6], [-698.9, 177.1], [-696.7, 170.7], [-724.6, 172.4],
  [-724.1, 160.3], [-701.8, 158.1], [-703.5, 150], [-720.4, 151.1], [-719.9, 137.7], [-703.3, 137.7],
  [-703.8, 133.2], [-713, 134.7], [-713.8, 121.4],
];

const FIRST = 17.4,
  STOREY = 3.9,
  TOP = FIRST + 3 * STOREY;

const CONCRETE = surf('concrete', '#d8dad8'),
  EDGE = surf('render', '#dddfde'),
  GLASS = surf('glass', '#39434a'),
  DARK = surf('metal', '#3a3d40'),
  GREEN_POST = surf('metal', '#2e5b45'),
  CANOPY_FASCIA = surf('render', '#dde6e4'),
  LAWN = surf('membrane', '#6b7c42'),
  HEDGE = surf('hedge', '#3f5a2b'),
  PURPLE_COVER = surf('hedge', '#5a3b52'),
  LEAVES = ['#4c6a2c', '#859a4b', '#3f5a2b', '#a3b45a', '#5f7f38', '#6f8a55'].map((h) => surf('hedge', h));

export default defineBuilding({
  id: 'ventus',
  replaces: ['w503403831'],
  sources: [
    '.audit/realism/refs/ventus/05.jpg (KartaView CC BY-SA 4.0, 2023): crisp white end wall with `Ventus` lettering and adjacent multi-tone slanting green planted wall facing Kent Ridge Drive',
    '.audit/realism/refs/ventus/01.jpg..04.jpg (KartaView CC BY-SA 4.0, 2023): dense 10–15 m tree belt with huge south-corner fig crown, 1 m perimeter hedges, purple ground cover, low dark-green covered walkway along west pavement & creepers on bridge entry',
    'dossiers/central/ventus-kv-01.jpg: white slabs, dark ribbon windows, thin dark canopy over the south drive',
    'OSM w503403831 footprint, three levels; mkpl.sg: green roof',
  ],
  guesses: [
    'west and north upper wall fenestration behind the dense tree belt repeats the white horizontal slab & dark ribbon window rhythm',
    'bands of colour in the vertical planted wall follow 05.jpg loosely rather than mapping individual trays',
    'internal open wind passage in the middle is omitted as no reference photo shows its interior geometry',
  ],
  build(b, s) {
    const ring = clean(PLAN);
    const low = Math.min(...ring.map((p) => s.ground(p[0], p[1])));
    b.prism(ring, low - 1, FIRST, CONCRETE);
    ring.forEach((p, i) =>
      wall(b, p, ring[(i + 1) % ring.length]!, FIRST, 3, STOREY, TOP + 0.9, {
        kind: 'ribbon',
        wall: CONCRETE,
        glass: GLASS,
        bay: 1.5,
        sill: 1,
        head: 3.1,
        reveal: 0.55,
        mullion: { width: 0.07, depth: 0.06, surface: DARK },
        ledge: { depth: 0.9, thick: 0.35, at: 0, surface: EDGE },
        endPier: 1.2,
      }),
    );
    b.roof(ring, TOP, 0.9, LAWN, EDGE);
    greenWall(b);

    // South canopy: thin dark blade on slim dark posts (collide: false so guards.ts adds no floating railing)
    const c = clean([
      [-671.5, 136.4],
      [-655.4, 136.6],
      [-654.2, 150.4],
      [-663, 151.6],
      [-672, 150.4],
    ]);
    b.prism(c, FIRST + 3.6, FIRST + 3.85, DARK, { bottom: surf('render', '#bfc0be'), collide: false, reach: 'always' });
    for (const p of [
      [-655.8, 145.4],
      [-655.4, 149.8],
      [-662.6, 150.6],
    ] as const) {
      const y0 = Math.min(s.ground(p[0], p[1]) - 0.3, FIRST + 2.5);
      b.column(p[0], p[1], 0.14, y0, FIRST + 3.6, DARK, 'far');
    }

    // Low dark-green covered walkway on thin green posts along the west pavement (01.jpg, clear of roadways)
    const w0: P2 = [-729.5, 128.0];
    const w1: P2 = [-729.2, 154.0];
    const wMidG = Math.max(s.ground(w0[0], w0[1]), s.ground(w1[0], w1[1]));
    const yWalkRoof = wMidG + 2.65;
    const walkRoof = clean([
      [w0[0] - 1.15, w0[1]],
      [w0[0] + 1.15, w0[1]],
      [w1[0] + 1.15, w1[1]],
      [w1[0] - 1.15, w1[1]],
    ]);
    b.prism(walkRoof, yWalkRoof, yWalkRoof + 0.18, GREEN_POST, {
      top: CANOPY_FASCIA,
      bottom: CANOPY_FASCIA,
      collide: false,
      reach: 'mid',
    });
    for (let z = 129.0; z <= 153.5; z += 4.8) {
      for (const dx of [-0.95, 0.95]) {
        const gp = s.ground(-729.3 + dx, z);
        b.column(-729.3 + dx, z, 0.06, Math.min(gp - 0.3, yWalkRoof - 0.5), yWalkRoof, GREEN_POST, 'mid');
      }
    }

    // Dense green creeper drapery framing the west footbridge landing corner (01.jpg)
    const creeperBox = clean([
      [-725.2, 157.5],
      [-723.4, 157.5],
      [-723.4, 164.5],
      [-725.2, 164.5],
    ]);
    b.prism(creeperBox, FIRST + 1.2, TOP - 0.4, HEDGE, { top: LEAVES[1]!, collide: false, reach: 'mid' });

    // Lush 1 m perimeter hedges & purple-leaved ground cover (01.jpg, 02.jpg, 03.jpg)
    const gCorner = s.ground(-660.0, 156.0);
    b.prism(
      clean([
        [-666.0, 154.0],
        [-653.0, 152.5],
        [-652.5, 154.2],
        [-665.5, 155.8],
      ]),
      gCorner - 0.4,
      gCorner + 0.95,
      HEDGE,
      { top: HEDGE, collide: false, reach: 'mid' },
    );
    b.planting(
      clean([
        [-722.0, 173.5],
        [-699.0, 174.5],
        [-699.5, 177.2],
        [-722.5, 176.2],
      ]),
      { size: 0.6, density: 1.4 },
    );
    const gPurp = s.ground(-655.0, 130.0);
    b.prism(
      clean([
        [-652.0, 129.0],
        [-649.5, 129.0],
        [-649.5, 135.5],
        [-652.0, 135.5],
      ]),
      gPurp - 0.3,
      gPurp + 0.38,
      PURPLE_COVER,
      { top: PURPLE_COVER, collide: false, reach: 'near' },
    );

    // Tall 10–15 m tropical tree belt screening Ventus along Kent Ridge Drive & south corner (01.jpg..04.jpg, clear of roads)
    // Large fig with ~14 m wide crown at south-west corner (03.jpg)
    b.tree({ x: -726.0, z: 176.0, radius: 7.0, species: 'raintree' });
    b.tree({ x: -682.0, z: 165.5, radius: 6.2, species: 'raintree' });
    b.tree({ x: -658.5, z: 155.0, radius: 5.5, species: 'broadleaf' });
    b.tree({ x: -649.0, z: 138.0, radius: 5.6, species: 'broadleaf' });
    b.tree({ x: -723.0, z: 144.0, radius: 5.8, species: 'broadleaf' });
    b.tree({ x: -718.0, z: 118.0, radius: 5.4, species: 'broadleaf' });
  },
});

function greenWall(b: Builder) {
  const [n0, s0] = [PLAN[0]!, PLAN[1]!],
    L = Math.hypot(s0[0] - n0[0], s0[1] - n0[1]),
    t: P2 = [(s0[0] - n0[0]) / L, (s0[1] - n0[1]) / L],
    e = edgeNormal(n0, s0),
    k = e[0] > 0 ? 1 : -1,
    n: P2 = [e[0] * k, e[1] * k],
    p = (u: number, y: number, o: number): P3 => [n0[0] + t[0] * u + n[0] * o, y, n0[1] + t[1] * u + n[1] * o],
    slab = (u0: number, u1: number, o0: number, o1: number) =>
      clean([p(u0, 0, o0), p(u1, 0, o0), p(u1, 0, o1), p(u0, 0, o1)].map((q): P2 => [q[0], q[2]]));
  b.prism(slab(L - 3.5, L + 0.2, -0.3, 1.5), 15, TOP + 1.4, EDGE);
  b.prism(slab(-0.2, L - 3.5, -0.2, 0.9), 15.6, TOP + 0.6, LEAVES[0]!);
  // Planting in slanting organic colour drifts (~75 cm cells, offset >= 0.08 m clear of backing prism)
  const nu = 12,
    nv = 15,
    w = (L - 3.5) / nu,
    h = (TOP + 0.6 - 16.2) / nv;
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const drift = Math.sin(i * 0.55 + j * 0.42) + 0.5 * Math.sin(j * 0.9 - i * 0.3) + 0.7 * hash(i, j, 3),
        g = Math.floor((drift + 1.6) * 1.7) % LEAVES.length,
        o = 0.99 + 0.24 * hash(j, i, 7),
        y = 16.2 + j * h;
      b.face(
        [p(i * w, y, o), p((i + 1) * w, y, o), p((i + 1) * w, y + h, o + 0.12), p(i * w, y + h, o + 0.12)],
        [n[0], 0.15, n[1]],
        LEAVES[Math.abs(g)]!,
        'far',
      );
    }
  const a = p(L - 0.15, TOP + 0.45, 1.54),
    along: P2 = [-t[0], -t[1]];
  b.text('Ventus', { at: a, along, height: 0.72, surface: DARK, font: 'helvetiker_regular', depth: 0.06, reach: 'far' });
}
