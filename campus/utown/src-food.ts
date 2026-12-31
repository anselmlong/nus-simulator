import {
  clean,
  defineBuilding,
  inside,
  resample,
  surf,
  type Builder,
  type P2,
  type Surface,
} from '../../bake/builder.ts';
import { cell, colonnade, frame, LV, PAL, sign, stall, tableSet, type StallLook } from './kit.ts';
import { BAR, COURT_LINE, COURT_ROOF, GLASS_BAR, rect, U_END, U_GLASS, W } from './src-frame.ts';

/** Flavours @ UTown on level 2 of the Stephen Riady Centre, with the gallery, stairs and footbridge that lead to it. */
const L1 = LV.srcL1,
  L2 = LV.plaza,
  CEIL = L2 + 4.2;
const TEAL = surf('interior', '#1f8a8a'),
  WOOD_FLOOR = surf('timber', '#9a7856'),
  BATTEN = surf('timber', '#9a6a48'),
  BOOTH_WOOD = surf('timber', '#b48b62'),
  CHAIR_ORANGE = surf('interior', '#e06d24'),
  CHAIR_WHITE = surf('interior', '#eceae4'),
  TABLE_WHITE = surf('interior', '#f0ede6'),
  PIPE_RED = surf('metal', '#a82c24'),
  PENDANT = surf('sign', '#f8f6ee');
/** A wall of the bar's grid with openings: gaps are [from, to] along it. */
function wall(
  b: Builder,
  a: P2,
  c: P2,
  y0: number,
  y1: number,
  s: Surface,
  gaps: [number, number][] = [],
  lintel = 2.7,
) {
  const f = frame(a, c);
  let u = 0;
  for (const [g0, g1] of [...gaps, [f.L, f.L] as [number, number]]) {
    if (g0 - u > 0.05) b.prism(cell(f, u, g0, -0.1, 0.1), y0, y1, s, { reach: 'mid' });
    if (g1 > g0) b.prism(cell(f, g0, g1, -0.1, 0.1), y0 + lintel, y1, s, { reach: 'mid', bottom: s });
    u = g1;
  }
}
/** Along the street wall, metres from its east end; rows as in the 2023 walk-through notes carried over from the old model. */
const WALL_STALLS: [number, StallLook][] = [
  [5.4, { width: 3.6, name: 'DRINKS', bg: '#f4b41a', fg: '#3a1f0b' }],
  [10.6, { width: 3.6, name: 'MIXED VEG RICE', bg: '#2f7d3a', fg: '#f7fbe9' }],
  [19.4, { width: 3.6, name: 'MALA XIANG GUO', bg: '#8e1414', fg: '#ffe6a3' }],
  [23.7, { width: 3.6, name: 'NOODLES', bg: '#8a2f1c', fg: '#fff3dc' }],
  [28.6, { width: 3.6, name: 'KOREAN', bg: '#2d4f9c', fg: '#ffffff' }],
  [37, { width: 3.2, name: 'CHICKEN RICE', bg: '#b8261f', fg: '#fff6e0' }],
];
const ISLAND: [number, StallLook][] = [
  [46.4, { width: 3.6, name: 'YONG TAU FOO', bg: '#f1ece0', fg: '#7a1e12' }],
  [51.2, { width: 3.6, name: 'WESTERN', bg: '#1f3a5f', fg: '#ffffff' }],
  [56, { width: 3.6, name: 'INDIAN', bg: '#e07a1f', fg: '#ffffff' }],
];

export default defineBuilding({
  id: 'utown-flavours',
  replaces: [],
  sources: [
    'OSM food court w1187504674: walls, stall nodes on level 2, entrances',
    'dossiers/utown-core/create-02.jpg and .audit/realism/refs/stephen-riady-centre/08,09.jpg: open-air & air-conditioned Flavours interiors, brown timber floor, white tables with white and orange shell chairs, high-backed timber booths, vertical timber-batten counter bars with cream swivel stools, white round flying-saucer pendant lamps, red sprinkler pipes',
    'archello.com/project/stephen-riady-centre (view only): air-conditioned half north-west, open-air half south-east, street behind',
    'docs/sources/utown-core.md (architect L2 plan, fit to w125774787, about 5 m): east passage at the tip beside the stair and lift, into the open-air court; footbridge (-350,-854) to (-337,-846)',
  ],
  guesses: [
    'stall order beyond the OSM nodes, current stall tenant names, ceiling height',
    'position of the stair from the street to the gallery and of the one in the south passage',
    'stall names are dishes, not tenants',
    'east passage width (4 m) and its exact line: the plan gives the opening, not its size',
  ],
  build(b) {
    // --- Walls. Main entrance at u 32.1-34.5, west door at the far end, passage to the footbridge in the east wall.
    const f = BAR;
    wall(b, W(0, 0), W(U_GLASS, 0), L2, COURT_ROOF - 0.5, PAL.wallIn, [
      [13.3, 16],
      [32.1, 34.6],
    ]);
    wall(b, W(U_GLASS, 0), W(U_END, 0), L2, LV.srcL3 - 0.5, PAL.wallIn, [[77.1 - U_GLASS, 79.6 - U_GLASS]]);
    wall(b, W(0.05, 0), W(-0.6, 26.2), L2, COURT_ROOF - 0.5, PAL.wallIn, [[16.4, 20.4]], 3.2);
    const west = frame(W(U_END, 17.2), W(U_END, 0));
    b.glazing([west.at(0, 0), west.at(west.L, 0)], {
      y0: L2,
      y1: LV.srcL3 - 0.5,
      bay: 1.6,
      glass: PAL.blackGlass,
      mullion: { width: 0.06, depth: 0.08, surface: PAL.iron },
    });
    // Glass screen with sliding doors between the open and air-conditioned halves (offset opposite skins by 0.09 m to avoid z-fighting)
    for (const [n0, n1] of [
      [0, 11],
      [15, 29.6],
    ] as const) {
      b.glazing([W(U_GLASS, n0), W(U_GLASS, n1)], {
        y0: L2,
        y1: COURT_ROOF - 0.5,
        bay: 1.8,
        glass: PAL.clearGlass,
        mullion: { width: 0.06, depth: 0.05, surface: PAL.steel },
        transoms: [L2 + 2.7],
        reach: 'mid',
      });
      b.glazing([W(U_GLASS + 0.09, n1), W(U_GLASS + 0.09, n0)], {
        y0: L2,
        y1: COURT_ROOF - 0.5,
        bay: 1.8,
        glass: PAL.clearGlass,
        mullion: { width: 0.06, depth: 0.05, surface: PAL.steel },
        transoms: [L2 + 2.7],
        reach: 'mid',
        collide: false,
      });
    }
    b.prism(cell(frame(W(U_GLASS, 11), W(U_GLASS, 15)), 0, 4, -0.1, 0.1), L2 + 2.7, COURT_ROOF - 0.5, PAL.wallIn, {
      bottom: PAL.wallIn,
      reach: 'mid',
    });

    // --- Floor & Ceilings: warm brown timber dining floor (ref 08, 09), white round flying-saucer pendant lamps, red sprinkler pipes in open half.
    const hall = clean(GLASS_BAR);
    b.prism(rect(41, 84, 2, 23), L2, L2 + 0.02, WOOD_FLOOR, {
      top: WOOD_FLOOR,
      sides: false,
      collide: false,
      occlude: false,
      reach: 'mid',
    });
    b.prism(hall, CEIL, CEIL + 0.1, PAL.ceiling, { bottom: PAL.ceiling, sides: false, reach: 'mid', collide: false });
    // White round flying-saucer / drum pendant lamps (~1.0 m diameter, ref 08, 09)
    for (let u = 43; u < 85; u += 5.4)
      for (let n = 4; n < 26; n += 5.4) {
        const p = W(u, n);
        if (inside(hall, ...p) && inside(hall, ...W(u + 1.5, n + 1.5))) {
          b.column(p[0], p[1], 0.48, CEIL - 0.16, CEIL - 0.02, PENDANT, 'near');
        }
      }
    for (let u = 5; u < 36; u += 6.2)
      for (const n of [9.0, 16.5, 23.0]) {
        const p = W(u, n);
        b.box([p[0], COURT_ROOF - 2.3, p[1]], [0.05, 1.8, 0.05], PAL.steel, { reach: 'near', collide: false });
        b.column(p[0], p[1], 0.48, COURT_ROOF - 2.45, COURT_ROOF - 2.28, PENDANT, 'near');
      }
    // Red overhead sprinkler pipes under the raw concrete ceiling in the open-air dining area (ref 08)
    for (const n of [10.5, 18.5]) {
      const p0 = W(4, n),
        p1 = W(36, n);
      const mid: P2 = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
      b.box([mid[0], COURT_ROOF - 0.75, mid[1]], [32, 0.07, 0.07], PIPE_RED, { yaw: 0.64, reach: 'near', collide: false });
    }
    for (const u of [9, 18, 27])
      for (const n of [10, 19]) b.column(...W(u, n), 0.35, L2, COURT_ROOF - 0.5, PAL.white, 'mid');

    // --- Stalls: a row along the street wall, and an island further west facing the green.
    for (const [u, look] of WALL_STALLS) stall(b, f, u, 0.15, L2, look);
    const isle = rect(44.2, 58.2, 5.4, 5.6);
    b.prism(isle, L2, L2 + 3.35, PAL.wallIn, { reach: 'mid' });
    for (const [u, look] of ISLAND) stall(b, f, u, 5.7, L2, look);
    // Vertical timber-batten counter bars with white tops and cream swivel stools (ref 08, 09)
    for (const [u0, u1, nBar] of [
      [19.5, 29.5, 13.5],
      [41.0, 49.0, 13.5],
    ] as const) {
      b.prism(rect(u0, u1, nBar - 0.45, nBar + 0.45), L2, L2 + 1.0, BATTEN, { top: TABLE_WHITE, reach: 'near' });
      for (let u = u0 + 0.8; u < u1 - 0.5; u += 1.45) {
        const sp = W(u, nBar + 0.95);
        b.box([sp[0], L2, sp[1]], [0.06, 0.72, 0.06], PAL.steel, { yaw: 0.64, reach: 'near' });
        b.box([sp[0], L2 + 0.72, sp[1]], [0.38, 0.06, 0.38], CHAIR_WHITE, { yaw: 0.64, reach: 'near' });
      }
    }
    // High-backed warm timber dining booths along the open-air green edge (ref 08)
    for (let u = 6; u <= 28; u += 4.4) {
      const bp = W(u, 24.5);
      b.box([bp[0], L2, bp[1]], [0.14, 1.35, 1.7], BOOTH_WOOD, { yaw: 0.64, reach: 'near', collide: true });
      b.box([W(u + 0.35, 24.5)[0], L2 + 0.45, W(u + 0.35, 24.5)[1]], [0.46, 0.08, 1.68], BOOTH_WOOD, {
        yaw: 0.64,
        reach: 'near',
      });
      b.box([W(u + 1.1, 24.5)[0], L2 + 0.72, W(u + 1.1, 24.5)[1]], [0.85, 0.05, 1.4], TABLE_WHITE, {
        yaw: 0.64,
        reach: 'near',
      });
    }

    // --- Tables: white rectangular tables with alternating white and bright orange shell chairs (ref 09; NO teal stools).
    const keep = (u: number, n: number) =>
      !(u > 31 && u < 35.6 && n < 12) &&
      !(u > 12.6 && u < 16.8 && n < 12) &&
      !(n > 14.6 && n < 20.6 && u < 4) &&
      !(n > 10.6 && n < 15.6 && Math.abs(u - U_GLASS) < 3) &&
      !(n > 11.8 && n < 15.8 && ((u > 18 && u < 31) || (u > 39.5 && u < 50.5))) &&
      !(u < 31 && n > 21.8);
    const court = clean([...COURT_LINE, W(-0.6, 26), W(0, 0), W(U_GLASS, 0)]);
    let tblIdx = 0;
    for (let u = 3; u < 86; u += 3.3)
      for (let n = 9; n < 28; n += 3.1) {
        const p = W(u, n);
        if (!keep(u, n) || (u > 42 && u < 60 && n < 11.4) || Math.abs(u - U_GLASS) < 2) continue;
        const room = u < U_GLASS ? court : hall;
        if ([W(u + 1.4, n + 1.5), W(u - 1.4, n + 1.5), W(u + 1.4, n - 1.5)].every((q) => inside(room, ...q))) {
          tableSet(b, p, 0.64, L2, 4, tblIdx++ % 3 === 0 ? CHAIR_ORANGE : CHAIR_WHITE, TABLE_WHITE);
        }
      }
    for (const u of [62, 65.3, 68.6, 71.9, 83])
      tableSet(b, W(u, 4.5), 0.64, L2, 4, tblIdx++ % 2 === 0 ? CHAIR_ORANGE : CHAIR_WHITE, TABLE_WHITE);

    street(b);
    southPassage(b);
    eastPassage(b);
  },
});

/** Level 2 gallery on the street side, and the stair up to it. */
function street(b: Builder) {
  const N = -4.4;
  b.prism(rect(12.9, 92, N, 0.1), L2 - 0.5, L2, PAL.whiteShade, { bottom: PAL.whiteShade, top: PAL.granite });
  b.prism(rect(U_END, 92, 0, 17.5), L2 - 0.5, L2, PAL.whiteShade, { bottom: PAL.whiteShade, top: PAL.granite });
  b.prism(rect(12.9, 92, N - 0.6, 0.1), LV.srcL3 - 0.5, LV.srcL3 - 0.1, PAL.white, {
    bottom: PAL.whiteShade,
    top: PAL.deck,
  });
  colonnade(b, [W(18, N + 0.4), W(91, N + 0.4)], 8.1, 0.3, L1, LV.srcL3 - 0.5, PAL.white);
  // the stair leaves the street at u 66 and lands at u 53
  const s0 = 53,
    s1 = 66;
  b.stairs(W(s1, N - 1.5), W(s0, N - 1.5), 2.6, L1, L2, PAL.granite);
  b.prism(rect(s0 - 2.6, s0 + 0.05, N - 2.9, N + 0.02), L2 - 0.5, L2, PAL.whiteShade, {
    bottom: PAL.whiteShade,
    top: PAL.granite,
  });
  const steel = PAL.steel,
    glass = PAL.railGlass;
  b.railing([W(17.2, N + 0.08), W(s0 - 2.6, N + 0.08)], L2, 1.1, steel, glass);
  b.railing([W(s0 - 2.6, N), W(s0 - 2.6, N - 2.85), W(s0, N - 2.85)], L2, 1.1, steel, glass);
  b.railing([W(s0, N + 0.08), W(91.9, N + 0.08), W(91.9, 17.4)], L2, 1.1, steel, glass);
  for (const n of [N - 0.15, N - 2.85]) {
    const p = resample([W(s1, n), W(s0, n)], 1.3);
    for (let i = 0; i < p.length - 1; i++) {
      const y = (k: number) => L1 + ((L2 - L1) * k) / (p.length - 1);
      b.railing([p[i], p[i + 1]], (y(i) + y(i + 1)) / 2, 1, steel);
    }
  }
  // the wing south of the gallery's east end belongs to the seminar block
  b.railing([W(12.95, N + 0.1), W(12.95, 0)], L2, 1.1, steel, glass);
}

/** Open passage from College Avenue West between the seminar and lecture blocks, up to the gallery and the hall. */
function southPassage(b: Builder) {
  const a = W(14.9, -31),
    c = W(14.7, -18.5);
  b.prism([W(11.6, -35.6), W(18.2, -35.6), W(16.7, -18.6), W(13.1, -18.6)], 6, L1 - 0.15, PAL.stone, {
    top: PAL.granite,
    occlude: false,
  });
  b.stairs(W(14.9, -37.8), W(14.9, -35.5), 6.4, 8.1, L1 - 0.15, PAL.graniteDark);
  b.stairs(a, c, 2.6, L1 - 0.15, L2, PAL.graniteDark);
  b.prism([W(13.1, -18.6), W(16.7, -18.6), W(16.2, -4.3), W(13, -4.3)], L1 - 1, L2, PAL.stone, { top: PAL.granite });
  const board: [P2, P2] = [W(13.2, -4.9), W(16.1, -4.9)];
  b.prism([board[0], board[1], W(16.1, -4.7), W(13.2, -4.7)], L2 + 3, L2 + 3.7, surf('sign', '#1f8a8a'), {
    bottom: TEAL,
    collide: false,
  });
  const facing = frame(...board).n[1] > 0 ? board : ([board[1], board[0]] as [P2, P2]);
  sign(b, facing, 'FLAVOURS @ UTOWN', { y: L2 + 3.23, height: 0.2, surface: PAL.signWhite, out: 0.03, reach: 'near' });
}

/** Way from the hall's east wall (opening from the architect plan, 4 m width a guess) to the footbridge, and the bridge to Town Plaza. */
function eastPassage(b: Builder) {
  const EF = (t: number, m: number): P2 => [-356.37 - 0.5928 * t + 0.8054 * m, -867.44 + 0.8054 * t + 0.5928 * m];
  const north = frame(EF(11.9, 0.8), EF(11.9, 14.6));
  b.prism(cell(north, 0, north.L, -0.12, 0.12), L2, L2 + 4.5, PAL.white, { reach: 'mid' });
  // the way runs through the stair drum's well, clear of its treads
  b.prism(rect(-15.4, 0.1, 15.3, 23), L2 - 0.5, L2, PAL.whiteShade, { bottom: PAL.whiteShade, top: PAL.granite });
  b.railing([W(-15.3, 15.5), W(-15.3, 20.6)], L2, 1.15, PAL.steel, PAL.railGlass);
  b.railing([W(-10.4, 22.9), W(-0.1, 22.9)], L2, 1.15, PAL.steel, PAL.railGlass);
  const p: P2 = [-346.6, -853.4],
    q: P2 = [-327.4, -846.4],
    f = frame(p, q),
    L = f.L;
  b.prism(cell(f, -3.4, L + 0.6, -1.7, 1.7), L2 - 0.55, L2 + 0.001, PAL.white, {
    bottom: PAL.whiteShade,
    top: PAL.granite,
    reach: 'always',
  });
  for (const o of [-1.6, 1.6]) b.railing([f.at(-0.6, o), f.at(L - 0.4, o)], L2, 1.15, PAL.steel, PAL.railGlass);
  b.prism(cell(f, -1.4, L + 0.4, -2.2, 2.2), L2 + 3.2, L2 + 3.42, PAL.white, {
    bottom: PAL.whiteShade,
    reach: 'always',
    collide: false,
  });
  for (const u of [0.6, L * 0.35, L * 0.68, L - 0.8])
    for (const o of [-1.75, 1.75]) b.column(...f.at(u, o), 0.09, L2 - 0.4, L2 + 3.2, PAL.steel, 'mid');
  b.column(...f.at(L * 0.45, 0), 0.45, 7.5, L2 - 0.5, PAL.white, 'far');
}
