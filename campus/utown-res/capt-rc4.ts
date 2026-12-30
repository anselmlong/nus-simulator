import { clean, defineBuilding, offset, type Builder, type P2, type Ring, type Site } from '../../bake/builder.ts';
import { Axes, bump, dishLamp, groundRange, laid, PAL, quad3, totem, Wall } from './kit.ts';

/**
 * College of Alice & Peter Tan (CAPT) and its twin Residential College 4 (RC4).
 *
 * Heights are read off KartaView panoramas whose cameras were resected on the surveyed corners of the tower and the
 * multi-purpose hall (1872620185, 1872620073): road 19.5, undercroft floor 21, its ceiling 26.1, room grid from 31.5.
 */

/** Undercroft floor, its ceiling, the first floor of rooms, and the storey height of the rooms. */
const FLOOR = 21,
  CEIL = 26.1,
  GRID = 31.5,
  STOREY = 3.3,
  FLOORS = 15,
  ROOF = GRID + FLOORS * STOREY,
  TOP = ROOF + 2.6;

const WIDE = 3.2,
  NARROW = 1.65;
/**
 * The long face as the RC4 court photo shows it (docs/sources/utown-res.md): three blocks of windows parted by two slots.
 * Every three storeys the order of wide and narrow units flips, so the white strips stagger. `W` wide, `n` narrow.
 */
const BLOCKS = [
  { from: 0, to: 0.374, rows: ['nWnnnnnn', 'nnnnnWnn'] },
  { from: 0.417, to: 0.632, rows: ['nnWn', 'Wnnn'] },
  { from: 0.675, to: 1, rows: ['nnWnnnn', 'WnnnnW'] },
];

/** Left edge and width of each unit in a block, with equal white strips between. */
function units(row: string, x0: number, x1: number): [number, number][] {
  const w = [...row].map((c) => (c === 'W' ? WIDE : NARROW)),
    gap = (x1 - x0 - w.reduce((a, b) => a + b, 0)) / (w.length + 1);
  let x = x0 + gap;
  return w.map((k) => {
    const at: [number, number] = [x, k];
    x += k + gap;
    return at;
  });
}

/** How far the white blades between the units stand out from the wall (nussu.net court photo). */
const FIN = 0.2;

/** One room window: red-brown ribbed panel, teal casements over it, and a thin box hood that juts out above. */
function unit(f: Wall, x: number, w: number, y: number) {
  f.quad(x, x + w, y + 1.42, y + 3, -0.38, PAL.captRoom, 'far');
  const n = w > 2 ? 4 : 2;
  for (let i = 0; i <= n; i++) {
    const m = x + 0.04 + ((w - 0.08) * i) / n;
    f.quad(m - 0.035, m + 0.035, y + 1.42, y + 3, -0.35, PAL.captFrame, 'near');
  }
  f.quad(x, x + w, y + 1.95, y + 2.01, -0.35, PAL.captFrame, 'near');
  f.shelf(x, x + w, y + 3, y + 3.12, -0.42, FIN + 0.4, PAL.captBox, 'far');
}

function longFace(f: Wall) {
  for (const { from, to, rows } of BLOCKS) {
    const x0 = from * f.L,
      x1 = to * f.L;
    for (let g = 0; g < FLOORS / 3; g++) {
      const y0 = ROOF - (g + 1) * 3 * STOREY,
        us = units(rows[g % 2], x0, x1);
      us.forEach(([x, w]) => {
        f.quad(x, x + w, y0, y0 + 3 * STOREY, -0.42, PAL.captPanel, 'far');
        for (let k = 0; k < 3; k++) unit(f, x, w, y0 + k * STOREY);
      });
      // White blades, unbroken over the three storeys
      [...us, [x1, 0]].forEach(([x], i) => {
        const l = i ? us[i - 1][0] + us[i - 1][1] : x0;
        f.box(l, x as number, y0, y0 + 3 * STOREY, -0.45, FIN, PAL.captWhite, 'far');
      });
    }
    // The parapet is pierced over each unit of the top storeys, with sky behind
    const top = units(rows[0], x0, x1);
    f.box(x0, x1, ROOF, ROOF + 0.75, -0.3, 0, PAL.captWhite, 'far');
    [...top, [x1, 0]].forEach(([x], i) => f.box(i ? top[i - 1][0] + top[i - 1][1] : x0, x as number, ROOF + 0.75, ROOF + 1.85, -0.3, 0, PAL.captWhite, 'far'));
    for (const [x, w] of top) {
      f.quad(x, x + w, ROOF + 1.26, ROOF + 1.32, -0.15, PAL.captWhite, 'near');
      for (let i = 1; i < (w > 2 ? 4 : 2); i++) f.quad(x + (w * i) / (w > 2 ? 4 : 2) - 0.03, x + (w * i) / (w > 2 ? 4 : 2) + 0.03, ROOF + 0.75, ROOF + 1.85, -0.15, PAL.captWhite, 'near');
    }
  }
  f.box(0, f.L, ROOF + 1.85, TOP, -0.3, 0, PAL.captWhite, 'far');
  // Corridor slots: a white slab edge and low wall on every floor, dark behind
  for (const i of [0, 1]) {
    const x0 = BLOCKS[i].to * f.L,
      x1 = BLOCKS[i + 1].from * f.L;
    f.box(x0, x1, ROOF, ROOF + 1.85, -0.3, 0, PAL.captWhite, 'far');
    for (let k = 0; k < FLOORS; k++) {
      const y = GRID + k * STOREY;
      f.box(x0, x1, y - 0.15, y + 0.15, -2.4, -0.9, PAL.captWhite, 'far');
      f.quad(x0 + 0.7, x1 - 0.1, y + 0.15, y + 2.4, -2.36, PAL.voidDark, 'far');
      f.box(x0, x1, y + 0.15, y + 1.1, -1.05, -0.95, PAL.captWhite, 'mid');
    }
  }
}

/** The white storey between undercroft and rooms. `f`: three tall windows parted by two deep brown fins; `b`: a blank recessed panel. */
function finStorey(f: Wall, bays: string) {
  const pitch = f.L / bays.length;
  f.box(0, f.L, CEIL, CEIL + 1.2, -0.7, 0, PAL.captWhite, 'always');
  f.box(0, f.L, CEIL + 4.3, GRID, -0.7, 0, PAL.captWhite, 'always');
  [...bays].forEach((kind, i) => {
    const x = i * pitch,
      y0 = CEIL + 1.2,
      y1 = CEIL + 4.3;
    f.box(x, x + 0.8, y0, y1, -0.7, 0, PAL.captWhite, 'far');
    f.box(x + pitch - 0.8, x + pitch, y0, y1, -0.7, 0, PAL.captWhite, 'far');
    if (kind === 'b') {
      f.box(x + 0.8, x + pitch - 0.8, y0, y1, -0.7, -0.5, PAL.captWhite, 'far');
      for (let k = 0; k < 8; k++) f.quad(x + 1.3 + k * 0.45, x + 1.6 + k * 0.45, y1 - 0.35, y1 - 0.25, -0.46, PAL.voidDark, 'near');
      return;
    }
    const w = pitch - 1.6;
    f.window(x + 0.8, x + 0.8 + w, y0, y1, -0.6, PAL.captTeal, PAL.captFrame, 6, 0.35);
    for (const k of [1 / 3, 2 / 3]) f.box(x + 0.8 + w * k - 0.09, x + 0.8 + w * k + 0.09, y0, y1, -0.58, 0.12, PAL.captHood, 'far');
  });
}

interface Tower {
  id: string;
  sw: P2;
  se: P2;
  /** Undercroft bays open along the south side, counted from the road end. */
  open: number;
  /** Fin storey, left to right as seen from in front. */
  south: string;
  north: string;
  drive: boolean;
}

const CAPT: Tower = { id: 'w124543527', sw: [-392.2, -1220], se: [-335.4, -1209.6], open: 5, south: 'ffffffffff', north: 'bbbffbffff', drive: true };
const RC4: Tower = { id: 'w124543999', sw: [-375.1, -1297.2], se: [-324.6, -1276.8], open: 3, south: 'ffffffffff', north: 'fbbbffffff', drive: false };

function tower(b: Builder, site: Site, t: Tower) {
  const poly = clean(site.def(t.id).poly),
    a = new Axes(t.sw, t.se),
    L = a.L,
    uv = poly.map((p) => a.uv(p)),
    D = Math.max(...uv.map((p) => p[1])),
    low = groundRange(site, poly).min - 1.5,
    // Both ends are notched between the two wings
    [v0, v1] = [6.7, 13.4],
    west = 5.2,
    east = L - 6.6;
  const S = new Wall(b, a.at(0, 0), a.at(L, 0)),
    N = new Wall(b, a.at(L, D), a.at(0, D)),
    E = new Wall(b, a.at(L, 0), a.at(L, D)),
    W = new Wall(b, a.at(0, D), a.at(0, 0));
  const southCut = (i: number): P2[] => {
    const [x0, x1] = [BLOCKS[i].to * L, BLOCKS[i + 1].from * L];
    return [[x0, 0.45], [x0, 2.85], [x1, 2.85], [x1, 0.45]];
  };
  // The north face is the south one turned round, so its slots are measured from the other end
  const nx = [1 - BLOCKS[0].to, 1 - BLOCKS[1].from, 1 - BLOCKS[1].to, 1 - BLOCKS[2].from].map((k) => k * L);
  const northCut = ([x1, x0]: number[]): P2[] => [[x1, D - 0.45], [x1, D - 2.85], [x0, D - 2.85], [x0, D - 0.45]];
  const shaft = a.ring([
    [0, 0.45],
    ...southCut(0),
    ...southCut(1),
    [L, 0.45],
    [L, v0],
    [east, v0],
    [east, v1],
    [L, v1],
    [L, D - 0.45],
    ...northCut([nx[0], nx[1]]),
    ...northCut([nx[2], nx[3]]),
    [0, D - 0.45],
    [0, v1],
    [west, v1],
    [west, v0],
    [0, v0],
  ]);
  b.prism(shaft, GRID, ROOF, PAL.captWhite, { top: PAL.deckRoof });
  longFace(S);
  longFace(N);

  // Gable walls run up as a parapet round the notches
  const run = (p: P2, q: P2) => {
    const w = new Wall(b, a.at(...q), a.at(...p));
    w.box(0, w.L, ROOF, TOP, -0.3, 0, PAL.captWhite, 'far');
  };
  run([L, v0], [L, 0]);
  run([L, D], [L, v1]);
  run([east, v1], [east, v0]);
  run([0, 0], [0, v0]);
  run([0, v1], [0, D]);
  run([west, v0], [west, v1]);
  // Roof: tank room and ducts (aerials in docs/sources/utown-res.md)
  b.prism(a.rect(L * 0.24, L * 0.4, 5.5, 14.5), ROOF, ROOF + 2.4, PAL.captWhite, { top: PAL.deckRoof, reach: 'far' });
  b.prism(a.rect(L * 0.62, L * 0.72, 7, 13), ROOF, ROOF + 1.8, PAL.captWhite, { top: PAL.deckRoof, reach: 'far' });
  for (const [u, v, l] of [[0.45, 4, 6], [0.52, 9, 5], [0.55, 15, 7], [0.13, 13, 4]] as const)
    b.prism(a.rect(L * u, L * u + l, v, v + 0.9), ROOF + 0.3, ROOF + 1, PAL.lampGrey, { reach: 'mid', occlude: false, collide: false });
  b.prism(a.rect(L * 0.79, L * 0.86, 1.5, D - 1.5), ROOF, ROOF + 0.5, PAL.kerbWhite, { reach: 'far', occlude: false });

  // Gable walls: one narrow window column beside the notch, the same panel, glass and hood as the rooms
  for (const [f, xs] of [
    [E, [v0 - 2.6, v1 + 1.2]],
    [W, [D - v1 - 2.6, D - v0 + 1.2]],
  ] as const)
    for (const x of xs)
      for (let k = -1; k < FLOORS; k++) {
        const y = k < 0 ? CEIL + 1.6 : GRID + k * STOREY;
        f.quad(x, x + 1.4, y, y + 1.42, 0.03, PAL.captPanel, 'far');
        f.quad(x, x + 1.4, y + 1.42, y + 3, 0.03, PAL.captRoom, 'far');
        for (const m of [0.04, 0.7, 1.36]) f.quad(x + m - 0.035, x + m + 0.035, y + 1.42, y + 3, 0.05, PAL.captFrame, 'near');
        f.shelf(x - 0.1, x + 1.5, y + 3, y + 3.12, 0.02, 0.7, PAL.captBox, 'far');
      }
  // East notch: slatted service balconies on the south half, a small window beside them
  const eIn = new Wall(b, a.at(east, v0), a.at(east, v1));
  for (let k = 0; k < FLOORS; k++) {
    const y = GRID + k * STOREY;
    eIn.box(0, 3.4, y - 0.15, y + 0.15, 0.02, 1.4, PAL.captWhite, 'far');
    eIn.quad(0.2, 3.2, y + 0.15, y + 3, 0.03, PAL.voidDark, 'far');
    eIn.box(0.1, 3.4, y + 0.15, y + 2.1, 1.25, 1.4, PAL.captShutter, 'far');
    eIn.quad(4.3, 5.8, y + 1.7, y + 2.5, 0.03, PAL.captFrame, 'mid');
  }
  // West notch: dark brown louvres on the north half, teal lounges with a white balcony on the south (KartaView 1872625849)
  const wIn = new Wall(b, a.at(west, v1), a.at(west, v0));
  for (let k = 0; k < FLOORS; k++) {
    const y = GRID + k * STOREY;
    wIn.box(3.1, wIn.L, y - 0.15, y + 0.15, 0.02, 3.4, PAL.captWhite, 'far');
    wIn.window(3.2, wIn.L - 0.1, y + 0.15, y + 2.9, 0.03, PAL.captTeal, PAL.captFrame, 3, 0.4);
    wIn.box(3.2, wIn.L, y + 0.15, y + 1.1, 3.3, 3.38, PAL.captTeal, 'mid');
  }
  wIn.box(0, 3.1, GRID, ROOF - 0.4, 0.02, 1.2, PAL.captShutter, 'far');

  // Fin storey: the notches are filled at this level and carry small terraces
  b.prism(a.rect(0, L, 0.7, D - 0.7), CEIL, GRID, PAL.captWhite, { top: PAL.deckRoof, bottom: PAL.captWhite });
  finStorey(S, t.south);
  finStorey(N, t.north);
  E.box(v0 + 0.5, v0 + 4.1, CEIL + 1.3, CEIL + 4, 0, 0.7, PAL.captShutter, 'far');
  E.slats(v0 + 0.3, v1 - 0.3, GRID, 1.1, -0.1, PAL.captSlat);
  E.quad(v0 + 4.5, v0 + 6.2, CEIL + 3.1, CEIL + 3.8, 0.03, PAL.captFrame);
  W.slats(D - v1 + 0.3, D - v0 - 0.3, GRID, 1.1, -0.1, PAL.captSlat);

  // Undercroft: square white columns over an open floor at the road end, rooms behind
  const pitch = L / 10,
    uo = L - t.open * pitch,
    back = t.drive ? L - 8 : L - 1,
    // The wall behind the drive stands far back in the shade (1872620185)
    vb = t.drive ? 12.6 : v0,
    rooms = a.ring([[0, 0], [uo, 0], [uo, vb], [back, vb], [back, D], [0, D]]);
  b.prism(rooms, low, CEIL, PAL.captWhite, {});
  b.prism(a.ring(t.drive ? [[uo, 0], [back, 0], [back, vb], [uo, vb]] : [[uo, 0], [L, 0], [L, v0], [uo, v0]]), low, FLOOR, PAL.concrete, { top: PAL.paver });
  const column = (u: number, v: number) => b.prism(a.rect(u - 0.5, u + 0.5, v - 0.5, v + 0.5), FLOOR - 3, CEIL, PAL.captWhite, { reach: 'always' });
  for (let i = 0; i <= t.open; i++) column(i ? uo + i * pitch - (i === t.open ? 0.5 : 0) : uo + 0.5, 0.5);
  column(L - 0.5, v0 - 0.2);
  if (t.drive) {
    column(L - 0.5, v1);
    column(L - 0.5, D - 0.5);
  }
  // Wall behind the walk and the drive
  const inner = new Wall(b, a.at(uo, vb), a.at(back, vb)),
    end = new Wall(b, a.at(back, vb), a.at(back, D));
  if (t.drive) {
    const side = new Wall(b, a.at(uo, 0), a.at(uo, vb));
    side.quad(0.6, side.L, FLOOR, CEIL, 0.03, PAL.captGrey, 'always');
    inner.quad(0, inner.L, FLOOR, CEIL, 0.03, PAL.captGrey, 'always');
    end.quad(0, end.L, FLOOR, CEIL, 0.03, PAL.captGrey, 'always');
    b.prism(a.rect(uo + 0.1, back - 0.1, 1.2, vb - 0.1), CEIL - 0.12, CEIL - 0.06, PAL.captGrey, { reach: 'always', collide: false, occlude: false });
    // Dark lift lobby and doors; the college shield hangs between them, high on the wall
    inner.quad(1, 7.4, FLOOR, FLOOR + 3.2, 0.08, PAL.captSlot, 'far');
    inner.box(8.6, 9.6, FLOOR, FLOOR + 2.2, 0.05, 0.1, PAL.captSlat, 'far');
    inner.quad(11, 14.2, FLOOR, FLOOR + 3.2, 0.08, PAL.captSlot, 'far');
    shield(b, inner, 17.4, FLOOR + 3, 1.6);
    end.box(1, 2.2, FLOOR, FLOOR + 2.4, 0.05, 0.09, PAL.captDoor);
    end.window(3, end.L - 0.6, FLOOR + 0.2, FLOOR + 3.5, 0.07, PAL.captTeal, PAL.captFrame, 4, 0.7);
    // Directory, orange over cream, and the slatted rail along the walk
    const board = new Wall(b, a.at(uo + 2.55 * pitch, 2.6), a.at(uo + 2.55 * pitch + 1, 2.6));
    board.box(0, 1, FLOOR, FLOOR + 1.75, -0.12, 0, PAL.totemCream, 'far');
    board.box(0, 1, FLOOR + 1.75, FLOOR + 2.05, -0.12, 0, PAL.totemOrange, 'far');
    S.slats(uo + 1.1, uo + 3 * pitch - 0.5, FLOOR, 1.05, -0.4, PAL.captSlat);
    b.barrier([a.at(uo + 1.1, 0.4), a.at(uo + 3 * pitch - 0.5, 0.4)], FLOOR, FLOOR + 1.05);
  } else {
    inner.box(inner.L - 5, inner.L - 3.2, FLOOR, FLOOR + 2.6, 0.02, 0.06, PAL.captFrame);
    inner.box(1.2, 2.3, FLOOR, FLOOR + 2.3, 0.02, 0.06, PAL.captDoor);
    for (let i = 0; i < 4; i++) inner.window(3.4 + i * 2.2, 5 + i * 2.2, FLOOR + 1.2, FLOOR + 2.6, 0.03, PAL.captTeal, PAL.captFrame, 2);
  }

  // Rooms under the west part face the falling ground on both sides
  for (const [f, from, bays] of [
    [S, 0, 10 - t.open],
    [N, t.drive ? 2 : 0, t.drive ? 8 : 10],
  ] as const)
    for (let i: number = from; i < from + bays; i++) {
      const x = i * pitch,
        p = f === S ? a.at(x + pitch / 2, -1) : a.at(L - x - pitch / 2, D + 1),
        g = site.ground(p[0], p[1]);
      const rc4North = !t.drive && f === N;
      if (rc4North && i < 4) f.box(x + 0.8, x + pitch - 0.6, FLOOR - 0.2, FLOOR + 3, 0, 0.05, PAL.captShutter, 'far');
      else if (rc4North && i === 4) f.box(x + 1.4, x + 3, FLOOR, FLOOR + 2.7, 0, 0.05, PAL.captDoor, 'far');
      else if (!rc4North && t.drive && f === N && i < 5) f.box(x + 1, x + 2.2, FLOOR - 0.6, FLOOR + 2, 0, 0.05, i % 2 ? PAL.captShutter : PAL.captDoor, 'far');
      else f.window(x + 0.9, x + pitch - 0.9, FLOOR + 0.7, FLOOR + 3.3, 0.04, PAL.captTeal, PAL.captFrame, 4);
      for (let y = FLOOR - 3.4; y > g - 0.6; y -= 3.4) f.window(x + 0.9, x + pitch - 0.9, Math.max(y + 0.7, g + 0.4), y + 3, 0.04, PAL.captTeal, PAL.captFrame, 4);
    }
  if (!t.drive) {
    // Brown eave sloping down over the door and windows
    const [x0, x1] = [3.7 * pitch, N.L];
    quad3(b, [N.at(x0, FLOOR + 4, 0.02), N.at(x1, FLOOR + 4, 0.02), N.at(x1, FLOOR + 3.55, 1.5), N.at(x0, FLOOR + 3.55, 1.5)], null, PAL.captHood, 'far');
    N.box(x0, x1, FLOOR + 3.4, FLOOR + 3.55, 1.4, 1.5, PAL.captHood, 'far');
  }
  for (let y = FLOOR - 3.4 * 2; y < CEIL - 2; y += 3.4)
    for (const x of [1.2, D / 2 - 2.2, D - 5.6]) W.window(x, x + 4.4, y + 0.7, y + 3, 0.04, PAL.captTeal, PAL.captFrame, 4);
  return a;
}

/** Brown lattice screen: bars thinner than the square holes between them. Give `back` where a wall stands behind it. */
function lattice(f: Wall, x0: number, x1: number, y0: number, y1: number, out: number, back = false) {
  if (back) f.quad(x0, x1, y0, y1, out - 0.06, PAL.captSlot, 'far');
  const n = Math.round((x1 - x0) / 0.42),
    m = Math.round((y1 - y0) / 0.42),
    bar = 0.07;
  for (let i = 0; i <= n; i++) {
    const x = x0 + bar + ((x1 - x0 - 2 * bar) * i) / n;
    f.box(x - bar, x + bar, y0, y1, out, out + 0.06, PAL.captLattice, 'far');
  }
  for (let j = 0; j <= m; j++) {
    const y = y0 + bar + ((y1 - y0 - 2 * bar) * j) / m;
    f.box(x0, x1, y - bar, y + bar, out + 0.01, out + 0.07, PAL.captLattice, 'far');
  }
}

/** The red and gold college shield; its small charges are too faint in the photo to draw. */
function shield(b: Builder, f: Wall, x: number, y: number, h: number) {
  const [o, e] = [f.at(0, 0, 0), f.at(0, 0, 1)],
    n: [number, number, number] = [e[0] - o[0], 0, e[2] - o[2]];
  for (const [k, out, s] of [[1, 0.1, PAL.shieldGold], [0.82, 0.16, PAL.shieldRed]] as const) {
    const p = ([[-0.42, 0.5], [-0.42, -0.08], [-0.26, -0.36], [0, -0.52], [0.26, -0.36], [0.42, -0.08], [0.42, 0.5]] as const).map(([u, v]) => f.at(x + u * h * k, y + v * h * k, out));
    for (let i = 2; i < p.length; i++) b.face([p[0], p[i - 1], p[i]], n, s, 'far');
  }
  f.box(x - 0.3, x + 0.3, y + 0.06, y + 0.16, 0.17, 0.22, PAL.shieldGold, 'near');
}

/** Two columns of small square vents (every lower wall of both colleges has them). */
function vents(f: Wall, x: number, y: number, cols: number, rows: number, s = 0.2, pitch = 0.3) {
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) f.quad(x + i * pitch, x + i * pitch + s, y + j * pitch, y + j * pitch + s, 0.03, PAL.voidDark, 'near');
}

/** The CAPT multi-purpose hall: a tall blank white hall, a two-storey wing under a thin brown eave on the road, a planted deck at the back. */
function captHall(b: Builder, site: Site) {
  const poly = clean(site.def('w124543528').poly),
    a = new Axes([-387.1, -1178.8], [-336.9, -1184.4]),
    L = a.L,
    D = 22.1,
    low = groundRange(site, poly).min - 1.5,
    top = 33.6,
    wing = 26.2,
    deck = 26.6;
  b.prism(a.rect(13, L - 2.6, 0, D), low, top, PAL.captWhite, { top: PAL.deckRoof });
  b.roof(a.rect(13, L - 2.6, 0, D), top - 0.7, 0.7, PAL.deckRoof, PAL.captWhite);
  b.prism(a.rect(0, 13, 0, D), low, deck - 0.9, PAL.captWhite, { top: PAL.hedge });
  b.roof(a.rect(0, 13, 0, D), deck - 0.9, 0.9, PAL.hedge, PAL.captWhite);
  b.prism(a.rect(L - 2.6, L, 0, D), low, wing, PAL.captWhite);
  // Eave: thin plate, brown underneath, running past both corners
  b.prism(a.rect(L - 2.6, L + 1.25, -1.1, D + 0.5), wing, wing + 0.16, PAL.captHood, { top: PAL.captSlat, bottom: PAL.captSoffit, collide: false });

  const E = new Wall(b, a.at(L, 0), a.at(L, D)),
    H = new Wall(b, a.at(L - 2.6, 0), a.at(L - 2.6, D)),
    S = new Wall(b, a.at(0, 0), a.at(L, 0)),
    N = new Wall(b, a.at(L, D), a.at(0, D));
  for (const x of [1, 11.6]) lattice(H, x, x + 9.6, top - 2.55, top - 1.1, 0.12, true);
  // Upper floor on the road: door onto the landing, three small windows, the shutter and the service doors
  const y1 = 22.9,
    g = 19.5;
  E.box(0.9, 2.2, y1, y1 + 3, 0.02, 0.06, PAL.captSlat);
  E.box(7.1, 8, y1 + 1.6, y1 + 2.4, 0.02, 0.06, PAL.captFrame);
  for (const x of [10.3, 13.2]) E.window(x, x + 1.5, y1 + 1.5, y1 + 2.3, 0.04, PAL.voidDark, PAL.captFrame, 2, 0.02, 'mid');
  for (const x of [5.6, 9.2, 12.4, 15.6]) E.box(x, x + 0.05, g + 1.7, wing, 0.01, 0.05, PAL.whiteShade, 'near');
  E.quad(16.1, 19.4, FLOOR, wing - 0.3, 0.03, PAL.greyShutter, 'far');
  E.quad(16.8, 18.9, FLOOR, FLOOR + 2.9, 0.04, PAL.captWhite);
  for (const x of [16.95, 18.05]) for (let j = 0; j < 15; j++) E.quad(x, x + 0.75, FLOOR + 0.1 + j * 0.18, FLOOR + 0.2 + j * 0.18, 0.05, PAL.greyShutter, 'near');
  E.quad(15.3, 15.9, FLOOR + 1.1, FLOOR + 2, 0.04, PAL.wayBlue);
  E.box(19.8, 20.7, FLOOR, FLOOR + 2.1, 0.02, 0.05, PAL.captDoor);
  E.box(20.95, 21.8, FLOOR, FLOOR + 2.1, 0.02, 0.05, PAL.captDoor);
  E.quad(20.95, 21.8, FLOOR + 2.7, FLOOR + 3.8, 0.03, PAL.captSlat);
  // Landing and stair down to the road, slatted rails, a louvred door and square vents below
  E.box(0, 5.4, y1 - 0.75, y1, 0, 1.5, PAL.captWhite, 'far', true);
  E.box(4.6, 5.4, g - 1, y1 - 0.75, 0, 1.5, PAL.captWhite, 'far', true);
  E.slats(0, 5.4, y1, 1.05, 1.45, PAL.captSlat);
  E.box(2.1, 3.3, g, g + 2, 0.02, 0.06, PAL.captSlat);
  vents(E, 1.1, g + 0.1, 2, 7);
  vents(E, 3.7, g + 0.1, 2, 7);
  const foot = a.at(L + 0.75, 9.8),
    y0 = site.ground(foot[0], foot[1]);
  b.stairs(foot, a.at(L + 0.75, 5.4), 1.4, y0, y1, PAL.concrete);
  for (let i = 0; i < 8; i++) E.box(5.4 + i * 0.55, 5.95 + i * 0.55, g - 1, y1 - ((y1 - y0) * (i + 0.6)) / 8, 1.38, 1.5, PAL.captWhite, 'far');
  E.rake(5.4, 9.8, y1 + 0.02, y0 + 0.1, 1, 1.45, PAL.captSlat);
  // High square windows in pairs light the hall; the lower block has a plain row (aerial, hall interior)
  for (const f of [S, N])
    for (let i = 0; i < 6; i++) {
      const x = (f === S ? 15.5 : 5) + i * 5.6;
      for (const k of [0, 1.7]) f.window(x + k, x + k + 1.1, 29.6, 30.8, 0.03, PAL.captTeal, PAL.captFrame, 1, 0.02, 'mid');
    }
  for (const f of [S, N])
    for (let i = 0; i < 7; i++) {
      const x = 2.4 + i * 6.4,
        p = f === S ? a.at(x, -1) : a.at(L - x, D + 1),
        q = Math.max(site.ground(p[0], p[1]) + 0.9, 21.6);
      if (q < 24.2) f.window(x, x + 1.4, q, q + 1.9, 0.03, PAL.captTeal, PAL.captFrame, 2, 0.35, 'mid');
    }
  // Covered walk along the north wall towards the court
  b.prism(a.rect(L - 17, L - 0.5, D, D + 3), 24.2, 24.38, PAL.captHood, { bottom: PAL.captSoffit, collide: false });
  for (let u = L - 16.5; u < L - 1; u += 5) {
    const [x, z] = a.at(u, D + 2.7),
      y = site.ground(x, z);
    b.prism(a.rect(u - 0.15, u + 0.15, D + 2.55, D + 2.85), y - 0.4, 24.2, PAL.captWhite, { reach: 'mid' });
  }
}

/** Two storeys of open gallery under a deep brown soffit, white columns outside and slatted rails between them. `f` faces the court. */
function gallery(b: Builder, a: Axes, u0: number, u1: number, v0: number, v1: number, f: Wall, y0: number, h: number, face: 'u0' | 'v0', low: number) {
  const y1 = y0 + h,
    roof = y1 + h,
    depth = 2.6;
  const inner = face === 'u0' ? a.rect(u0 + depth, u1, v0, v1) : a.rect(u0, u1, v0 + depth, v1);
  b.prism(inner, low, roof, PAL.captWhite, { top: PAL.deckRoof });
  b.prism(a.rect(u0, u1, v0, v1), low, y0, PAL.concrete, { top: PAL.paver });
  b.prism(a.rect(u0, u1, v0, v1), y1 - 0.75, y1, PAL.captWhite, { top: PAL.paver, bottom: PAL.captWhite });
  const over = 2.2;
  b.prism(face === 'u0' ? a.rect(u0 - over, u1, v0 - 0.5, v1 + 0.5) : a.rect(u0 - 0.5, u1 + 0.5, v0 - over, v1), roof, roof + 0.2, PAL.captWhite, { top: PAL.deckRoof, bottom: PAL.captSoffit });
  // Dark joints between the soffit panels, a small light in every other one
  for (let x = 1.2, i = 0; x < f.L; x += 2.4, i++) {
    f.box(x - 0.03, x + 0.03, roof - 0.05, roof, 0.02, over - 0.15, PAL.captSlat, 'mid');
    if (i % 2) f.box(x + 1.1, x + 1.25, roof - 0.05, roof, over / 2, over / 2 + 0.15, PAL.white, 'near');
  }
  f.box(0, f.L, roof - 0.05, roof, over / 2 - 0.03, over / 2 + 0.03, PAL.captSlat, 'mid');
  const n = Math.max(2, Math.round(f.L / 6.4));
  for (let i = 0; i <= n; i++) {
    const x = Math.min(f.L - 0.45, Math.max(0, (f.L * i) / n - 0.22));
    f.box(x, x + 0.45, low, roof, -0.45, 0, PAL.captWhite, 'far', true);
    if (i === n) continue;
    const e = (f.L * (i + 1)) / n - 0.22;
    f.slats(x + 0.45, e, y1, 1.15, 0.02, PAL.captSlat, 'far');
    // Rooms behind: dark glazing upstairs, a door or window between square vents below
    f.quad(x + 0.7, e - 0.3, y1 + 0.1, roof - 0.5, -depth + 0.04, PAL.voidDark, 'mid');
    const c = (x + e) / 2;
    if (i % 2) f.quad(c - 0.6, c + 0.6, y0, y0 + 2.3, -depth + 0.04, PAL.captSlat);
    else f.window(c - 1, c + 1, y0 + 0.9, y0 + 2.5, -depth + 0.04, PAL.captTeal, PAL.captFrame, 2, 0.35, 'mid');
    const v = Math.min(6, Math.floor((h - 1.1) / 0.3));
    for (const k of [-1.9, 1.35]) for (let j = 0; j < v; j++) for (const m of [0, 0.3]) f.quad(c + k + m, c + k + m + 0.2, y0 + 0.5 + j * 0.3, y0 + 0.7 + j * 0.3, -depth + 0.04, PAL.voidDark, 'near');
  }
  b.barrier([a.at(u0, v0), face === 'u0' ? a.at(u0, v1) : a.at(u1, v0)], y1, y1 + 1.15);
}

/** The dining hall both colleges share: blank and white to the road under a band of brown lattice, a two-storey gallery to the court. */
function dining(b: Builder, site: Site) {
  const poly = clean(site.def('w124543529').poly),
    a = new Axes([-371.7, -1245.3], [-330.1, -1237.5]),
    L = a.L,
    D = 33.1,
    low = groundRange(site, poly).min - 1.5,
    top = 30.6;
  b.prism(a.rect(5.4, L, 0, D), low, top - 3.9, PAL.captWhite, { top: PAL.deckRoof });
  const E = new Wall(b, a.at(L, 0), a.at(L, D)),
    S = new Wall(b, a.at(5.4, 0), a.at(L, 0)),
    N = new Wall(b, a.at(L, D), a.at(5.4, D)),
    W = new Wall(b, a.at(0, D), a.at(0, 0)),
    WU = new Wall(b, a.at(5.4, D), a.at(5.4, 0));
  // Four lattice screens on the road side, open to the sky over the plant deck, with piers between
  const screens = [[1.2, 8.6], [9.3, 15.9], [16.6, 21.3], [21.9, 25.8]] as const,
    [s0, s1] = [top - 2.6, top - 0.6];
  for (const [x0, x1] of screens) lattice(E, x0, x1, s0, s1, -0.2);
  E.box(0, E.L, top - 4, s0, -0.3, 0, PAL.captWhite, 'always');
  E.box(0, E.L, s1, top, -0.3, 0, PAL.captWhite, 'always');
  [...screens, [E.L, 0] as const].forEach(([x], i) => E.box(i ? screens[i - 1][1] : 0, x, s0, s1, -0.3, 0, PAL.captWhite, 'always'));
  // Towards the court the deck has only a low kerb: the photo shows sky over the gallery eave
  WU.box(0, WU.L, top - 4, top - 3.3, -0.3, 0, PAL.captWhite, 'always');
  for (const f of [S, N]) f.box(0, f.L, top - 4, top, -0.3, 0, PAL.captWhite, 'always');
  for (const f of [E, S, N]) {
    f.box(0, f.L, top - 4.1, top - 3.85, 0, 0.14, PAL.captWhite, 'mid');
  }
  // Tall narrow windows, louvred over glass, at the places read off KartaView 1872619929
  const g = 19.6;
  for (const [x0, x1, y0, y1] of [[9.5, 10.5, 2.5, 5.4], [11.7, 12.5, 2.4, 5.3], [13.8, 14.6, 2.6, 5.3], [16.5, 17.3, 2.4, 5.2], [18.3, 19, 2.5, 5.2], [22.2, 22.8, 2.7, 5.1], [23.6, 25.4, 2.3, 5.2], [26.8, 27.3, 2.7, 5.1]]) {
    const wide = x1 - x0 > 1.5;
    E.box(x0, x1, g + y1 - 1.1, g + y1, 0.01, 0.04, PAL.captLattice, 'far');
    E.window(x0, x1, g + y0, g + y1 - 1.1, 0.03, wide ? PAL.captRoom : PAL.captSlot, PAL.captLattice, wide ? 2 : 1, 0.5);
    E.box(x0 - 0.08, x1 + 0.08, g + y0 - 0.14, g + y0, 0, 0.12, PAL.captWhite);
  }
  E.box(19.8, 20.6, g + 0.1, g + 5.3, 0.01, 0.05, PAL.captLattice, 'far');
  // Service bay and its roller shutter at the RC4 end
  E.quad(28, 30.4, g, g + 5.3, 0.02, PAL.whiteShade, 'far');
  E.quad(28, 30.4, g, g + 2.2, 0.07, PAL.captGrey, 'far');
  E.quad(30.7, 32.9, g, g + 5.3, 0.02, PAL.greyShutter, 'far');
  // Asphalt in front of it, with parking bays (1872619577)
  const apron: P2[] = [a.at(L + 0.1, 29.4), a.at(L + 9, 29.4), a.at(L + 17.4, 29.4)],
    level = (x: number, z: number) => 0.09 + (a.uv([x, z])[0] > L + 15.6 ? 0.09 : 0);
  laid(b, site, apron, 3.7, PAL.driveTar, 'far', level);
  for (const v of [26, 28.5, 31]) laid(b, site, [a.at(L + 1, v), a.at(L + 5.6, v)], 0.05, PAL.white, 'mid', 0.15);
  // Side door on a landing, up a short ramp with slatted rails
  E.box(6.4, 7.9, g + 0.9, g + 3.5, 0.01, 0.05, PAL.whiteShade, 'far');
  E.box(6.4, 6.8, g + 0.9, g + 3.5, 0.05, 0.08, PAL.captSlat);
  E.box(6.2, 9.3, g - 1, g + 0.85, 0, 1.3, PAL.captWhite, 'far', true);
  E.slats(6.2, 9.3, g + 0.85, 1.05, 1.25, PAL.captSlat);
  E.rake(4, 6.2, g, g + 0.85, 1.05, 1.25, PAL.captSlat);
  b.stairs(a.at(L + 0.65, 4), a.at(L + 0.65, 6.2), 1.2, g, g + 0.85, PAL.concrete);
  for (const f of [S, N])
    for (let i = f === N ? 2 : 0; i < 5; i++) {
      const x = 4 + i * 6.8;
      f.window(x, x + 2.6, 21.6, 24.2, 0.03, PAL.captTeal, PAL.captFrame, 3, 0.35, 'mid');
    }
  // Blank wall and a brown double door face the RC4 undercroft (1872619577)
  N.box(6.4, 8.2, g + 0.5, g + 2.9, 0.01, 0.05, PAL.captDoor, 'far');
  gallery(b, a, 0, 5.4, 0, D, W, 16.9, 3.7, 'u0', low);
  // Roof: solar panels and two white pyramids over the hall, plant behind the lattice
  const deck = top - 3.9;
  b.prism(a.rect(7, 23.5, 1.5, D - 1.5), deck, deck + 0.3, PAL.pv, { reach: 'far', occlude: false });
  for (const v of [9, 22.5]) {
    const c = a.at(15.2, v),
      y = deck + 0.3,
      r = a.rect(11.4, 19, v - 3.4, v + 3.4);
    b.prism(r, y, y + 0.5, PAL.captWhite, { reach: 'far', occlude: false });
    r.forEach((p, i) => {
      const q = r[(i + 1) % 4],
        n = [q[1] - p[1], p[0] - q[0]],
        l = Math.hypot(n[0], n[1]);
      b.face([[p[0], y + 0.5, p[1]], [q[0], y + 0.5, q[1]], [c[0], y + 2.6, c[1]]], [(n[0] / l) * 0.5, 0.86, (n[1] / l) * 0.5], PAL.captWhite, 'far');
    });
  }
  b.prism(a.rect(24.6, 24.9, 0.3, D - 0.3), deck, top - 0.4, PAL.captWhite, { reach: 'far', occlude: false });
  for (const [u, v, w, d] of [[27, 4, 5, 3], [34, 5, 4, 4], [28, 12, 4, 5], [35, 14, 4, 6], [28, 21, 5, 5], [35, 25, 4, 5]] as const)
    b.prism(a.rect(u, u + w, v, v + d), deck, deck + 1.7, PAL.lampGrey, { reach: 'mid', occlude: false });
}

/** The RC4 multi-purpose hall at the north, with a lower gallery wing turned to the court at the south. */
function rc4Hall(b: Builder, site: Site) {
  const poly = clean(site.def('w124543998').poly),
    a = new Axes([-401, -1289.6], [-382.9, -1281.4]),
    L = a.L,
    D = 50.7,
    low = groundRange(site, poly).min - 1.5,
    top = 33.2;
  b.prism(a.rect(0, L, 19.5, D), low, top - 0.8, PAL.captWhite, { top: PAL.deckRoof });
  b.roof(a.rect(0, L, 19.5, D), top - 0.8, 0.8, PAL.deckRoof, PAL.captWhite);
  b.prism(a.rect(1.5, 8.6, 22, D - 8), top - 0.75, top - 0.35, PAL.pv, { reach: 'far', occlude: false });
  b.prism(a.rect(11, 18.2, 22, D - 8), top - 0.75, top - 0.35, PAL.pv, { reach: 'far', occlude: false });
  for (const v of [D - 6, D - 3]) b.prism(a.rect(3, 9, v, v + 1.8), top - 0.8, top + 0.9, PAL.lampGrey, { reach: 'mid', occlude: false });
  const W = new Wall(b, a.at(0, D), a.at(0, 19.5)),
    N = new Wall(b, a.at(L, D), a.at(0, D)),
    E = new Wall(b, a.at(L, 19.5), a.at(L, D));
  // Pairs of small square windows low on the hall, and a string course (aerial, legacy.yale-nus.edu.sg)
  for (const f of [W, E, N]) {
    f.box(0, f.L, 27.6, 27.8, 0, 0.12, PAL.captWhite, 'mid');
    for (let x = 2.2; x + 2.6 < f.L; x += 4.6) for (const k of [0, 1.6]) f.window(x + k, x + k + 1, 28.6, 29.8, 0.03, PAL.captTeal, PAL.captFrame, 1, 0.02, 'far');
  }
  lattice(N, 2, L - 2, top - 2.6, top - 1.4, 0.12, true);
  const S = new Wall(b, a.at(0, 0), a.at(L, 0));
  gallery(b, a, 0, L, 0, 15, S, 16.6, 3.7, 'v0', low);
  b.prism(a.rect(0, L, 15, 19.5), low, 23.6, PAL.captWhite, { top: PAL.deckRoof });
  b.prism(a.rect(3, L - 3, 4, 12.5), 24.4, 24.75, PAL.pv, { reach: 'far', occlude: false });
}

/** The palm court between the hall wings: a level lawn with a pale kerb, and broad rounded steps up to the gallery (nussu.net photo). */
function court(b: Builder, site: Site) {
  const a = new Axes([-371.7, -1245.3], [-330.1, -1237.5]),
    g = site.ground(-382, -1262),
    // Steps run along the gallery and turn round its far end
    tier = (k: number): P2[] => {
      const out = 3.2 + k * 0.42,
        far = 27 + k * 0.42,
        r = 3 + k * 0.42,
        bend = Array.from({ length: 7 }, (_, i): P2 => {
          const t = ((i / 6) * Math.PI) / 2;
          return [-out + r - r * Math.cos(t), far - r + r * Math.sin(t)];
        });
      return a.ring([[0, 1], [-out, 1], ...bend, [0, far]]);
    };
  for (let k = 0; k < 5; k++) b.prism(tier(k), g - 0.6, 16.9 - (k + 1) * 0.15, PAL.stepStone, { reach: 'far' });
  // Lawn, held by a pale kerb that curves back to the steps
  const lawn = clean([[-394, -1251], [-384.6, -1250.4], [-380.4, -1254], [-379.6, -1262], [-378.8, -1270], [-383, -1275.4], [-391, -1274], [-395.4, -1266], [-396, -1257]]);
  b.prism(offset(lawn, 0.3), g - 0.4, g + 0.06, PAL.kerbWhite, { reach: 'mid', collide: false, occlude: false });
  b.prism(lawn, g - 0.4, g + 0.1, PAL.hedgeLawn, { reach: 'mid', collide: false, occlude: false });
  for (const [x, z] of [[-381.4, -1271.6], [-385.6, -1273], [-389.6, -1272.6], [-377.6, -1277.4]] as const) b.tree({ x, z, radius: 2, species: 'palm' });
  for (const [x, z] of [[-386, -1264], [-383.2, -1267], [-389, -1266.6], [-391.6, -1262], [-388, -1270], [-393, -1268], [-382.4, -1261.6]] as const) b.tree({ x, z, radius: 1, species: 'broadleaf' });
  for (const [x, z] of [[-381.6, -1258], [-386.6, -1259.6], [-392.4, -1258.6], [-394.4, -1263], [-381, -1265.6]] as const) b.column(x, z, 0.09, g - 0.2, g + 0.75, PAL.lampGrey, 'near');
}

/** College road past CAPT (w634772448): the drop-off leaves it and comes back to it. */
const ROAD: readonly P2[] = [[-323.07, -1182.55], [-326.57, -1194.02], [-324.98, -1212.53], [-304.27, -1259.73]];
const kerbside = (x: number, z: number) =>
  Math.min(
    ...ROAD.slice(1).map((q, i) => {
      const p = ROAD[i],
        d = [q[0] - p[0], q[1] - p[1]],
        t = Math.max(0, Math.min(1, ((x - p[0]) * d[0] + (z - p[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2)));
      return Math.hypot(x - p[0] - d[0] * t, z - p[1] - d[1] * t);
    }),
  ) - 3.7;

/** The drop-off: one lane from the road past the totem, under the south-east bays, and out between tower and dining hall (1872620185, 1872624953). */
function dropOff(b: Builder, site: Site, a: Axes) {
  const HALF = 2.15,
    knots: P2[] = [[-327.4, -1199.2], [-329.6, -1202.6], [-333.4, -1206.4], a.at(54.5, 0.5), a.at(53.6, 6), a.at(53.4, 14), a.at(54.2, 20), [-331.2, -1233.6], [-326, -1235.6], [-319.4, -1236.6]],
    line: P2[] = [];
  for (let i = 1; i < knots.length; i++) {
    const [p0, p1, p2, p3] = [knots[Math.max(0, i - 2)], knots[i - 1], knots[i], knots[Math.min(knots.length - 1, i + 1)]],
      at = (t: number, k: 0 | 1) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t ** 3);
    for (let j = i > 1 ? 1 : 0; j <= 4; j++) line.push([at(j / 4, 0), at(j / 4, 1)]);
  }
  const shifted = (o: number) =>
      line.map((_, i): P2 => {
        const q = line[Math.max(0, i - 1)],
          r = line[Math.min(line.length - 1, i + 1)],
          l = Math.hypot(r[0] - q[0], r[1] - q[1]);
        return [line[i][0] - ((r[1] - q[1]) / l) * o, line[i][1] + ((r[0] - q[0]) / l) * o];
      }),
    // Over the kerb stone at both mouths, then close to the ground
    lift = (x: number, z: number) => {
      const e = kerbside(x, z);
      return bump(site, x, z) + 0.1 + 0.08 * Math.max(0, Math.min(1, e < 0.6 ? (e + 0.9) / 0.8 : (2.4 - e) / 1.8));
    };
  laid(b, site, line, HALF, PAL.driveTar, 'far', lift);
  const inside = (p: P2) => {
    const [u, v] = a.uv(p);
    return u > 0 && u < a.L && v > -0.8 && v < 20.6;
  };
  for (const o of [-HALF + 0.3, -HALF + 0.55, HALF - 0.55, HALF - 0.3]) {
    const off = shifted(o).filter((p) => kerbside(p[0], p[1]) > 0.4);
    laid(b, site, off, 0.05, PAL.roadYellow, 'mid', (x, z) => lift(x, z) + 0.05);
  }
  // White arrow on the way in
  const [p, q] = [line[9], line[12]],
    l = Math.hypot(q[0] - p[0], q[1] - p[1]),
    t = [(q[0] - p[0]) / l, (q[1] - p[1]) / l],
    at = (along: number, side: number): [number, number, number] => {
      const x = p[0] + t[0] * along - t[1] * side,
        z = p[1] + t[1] * along + t[0] * side;
      return [x, site.ground(x, z) + lift(x, z) + 0.05, z];
    };
  b.face([at(-1.6, -0.09), at(-1.6, 0.09), at(0.7, 0.09), at(0.7, -0.09)], [0, 1, 0], PAL.white, 'mid');
  b.face([at(0.7, -0.4), at(0.7, 0.4), at(2.1, 0)], [0, 1, 0], PAL.white, 'mid');
  // Black and white kerb blocks, a metre each, left out at the mouths, under the tower and where the footpath crosses
  for (const side of [-1, 1]) {
    const edge = shifted(side * (HALF + 0.08));
    let odd = 0;
    for (let i = 1; i < edge.length; i++) {
      const [e, f] = [edge[i - 1], edge[i]],
        d = Math.hypot(f[0] - e[0], f[1] - e[1]),
        n = Math.max(1, Math.round(d));
      for (let k = 0; k < n; k++) {
        const c = (m: number): P2 => [e[0] + ((f[0] - e[0]) * m) / n, e[1] + ((f[1] - e[1]) * m) / n],
          [g, h] = [c(k), c(k + 1)];
        odd ^= 1;
        if (kerbside(...g) < 0.5 || kerbside(...h) < 0.5 || inside(g) || inside(h) || onPath(g) || onPath(h)) continue;
        const nx = (-(h[1] - g[1]) / Math.hypot(h[0] - g[0], h[1] - g[1])) * 0.08,
          nz = ((h[0] - g[0]) / Math.hypot(h[0] - g[0], h[1] - g[1])) * 0.08,
          y = site.ground(...g);
        b.prism(clean([[g[0] - nx, g[1] - nz], [h[0] - nx, h[1] - nz], [h[0] + nx, h[1] + nz], [g[0] + nx, g[1] + nz]]), y - 0.3, y + 0.17, odd ? PAL.kerbBlack : PAL.white, { reach: 'mid', collide: false, occlude: false });
      }
    }
  }
}
/** Footpath w851423507 where it crosses the drop-off. */
const onPath = (p: P2) => {
  const path: P2[] = [[-320.8, -1234.54], [-327.07, -1214.99], [-329.9, -1204.09], [-330.5, -1192.59]];
  return path.slice(1).some((q, i) => {
    const o = path[i],
      d = [q[0] - o[0], q[1] - o[1]],
      t = Math.max(0, Math.min(1, ((p[0] - o[0]) * d[0] + (p[1] - o[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2)));
    return Math.hypot(p[0] - o[0] - d[0] * t, p[1] - o[1] - d[1] * t) < 1.4;
  });
};

const DRIVE: Ring = clean([[-324.6, -1200.4], [-329.5, -1204], [-337.4, -1206.8], [-365, -1212.4], [-362, -1232], [-331, -1236], [-321.4, -1238.4], [-322.4, -1230], [-325.4, -1218], [-325.2, -1208.4]]);
const COURT: Ring = clean([[-398, -1246], [-376, -1247.5], [-369.4, -1277], [-383, -1280.6], [-398, -1274]]);

export default defineBuilding({
  id: 'capt-rc4',
  replaces: ['w124543527', 'w124543528', 'w124543529', 'w124543999', 'w124543998'],
  sources: [
    '.audit/realism/refs/capt/BRIEF.md: 15 photos of both towers, the dining hall, the multi-purpose hall and the court, with colours and sign wording',
    'KartaView 1872620185, 1872620073, 1872620025 (2023-03-09, CC BY-SA 4.0): CAPT road end, resected for heights; drive under the tower, fin storey, eave wing with slatted stair, totem',
    'KartaView 1872624953, 1872619929 (2023-03-09): dining hall road wall, lattice band, narrow windows, ramp',
    'KartaView 1872625433, 1872619577, 1872625849 (2023-03-09): RC4 north base and totem, west notch with louvres and lounges',
    'nussu.net/images/residences/rc4-1.webp (view only): whole long face, three blocks and two slots, pierced parapet, court and gallery',
    'worldlandscapearchitect.com University Town (view only): palm court steps and lawn tiers',
    'Esri World Imagery and legacy.yale-nus.edu.sg aerial (view only): flat roofs, solar panels, pyramids, planted decks, plant',
    'OSM w124543527, w124543528, w124543529, w124543999, w124543998: footprints',
  ],
  guesses: [
    'the north long face repeats the south one turned round; only its lowest storeys are photographed',
    'windows of the lower storeys on the west half of both towers, seen by no photo at ground level',
    'side walls of the dining hall and of both multi-purpose halls beyond the parts seen from the road',
    'floor level of the undercroft (21.0) against a DTM that may be a metre out',
    'exact curves of the palm court steps',
    'line of the drop-off under the tower between its two photographed mouths, and how many cars park at the dining hall',
  ],
  // The drive climbs from the road to the undercroft floor
  grades: [
    { ring: DRIVE, y: (x) => 19.6 + Math.max(0, Math.min(1, (-325.5 - x) / 7.5)) * 1.38, falloff: 1.5 },
    { ring: clean([[-340, -1284], [-323.4, -1277.4], [-316.8, -1293.8], [-333.6, -1300]]), y: 20.95, falloff: 2.5 },
    // The court lawn is level: five steps below the lower gallery
    { ring: COURT, y: 16.1, falloff: 5 },
  ],
  paving: [
    { ring: clean([[-399, -1240], [-372, -1243], [-366, -1277], [-381, -1282], [-400, -1272]]), kind: 'concrete' },
    { ring: clean([[-370, -1236.4], [-332, -1229.6], [-330.4, -1237], [-370, -1244.6]]), kind: 'concrete' },
    clean([[-326, -1277.5], [-317, -1280], [-315.5, -1270], [-323, -1270.5]]),
  ],
  clearTrees: [COURT, clean([[-324, -1262], [-308.6, -1262], [-307.9, -1294], [-318, -1294]])],
  build(b, site) {
    const a = tower(b, site, CAPT);
    tower(b, site, RC4);
    captHall(b, site);
    dining(b, site);
    rc4Hall(b, site);
    court(b, site);

    b.prism(a.rect(a.L - 8, a.L, -0.8, 20.4), FLOOR - 0.6, FLOOR + 0.03, PAL.driveTar, { reach: 'mid', occlude: false });
    dropOff(b, site, a);
    // Hedge island between road and undercroft, and the bed round the totem
    const island = clean([[-333.4, -1212.6], [-329.4, -1211.6], [-326.6, -1213.4], [-325.6, -1222], [-324.6, -1230], [-326.6, -1230.6], [-331, -1226.8]]);
    b.planting(offset(island, -0.4), { size: 0.95, density: 1.6 });
    b.planting(clean([[-334.6, -1199.6], [-334.4, -1186], [-329.4, -1187], [-329.6, -1194.6], [-331.6, -1199]]), { size: 0.7, density: 1.5 });
    b.planting(clean([[-326.6, -1243], [-321.2, -1244], [-317.4, -1261.4], [-324, -1261.6]]), { size: 0.45, density: 1.6 });
    // Low white wall that holds the bed in front of the hall
    b.prism(clean([[-335.2, -1200.4], [-333.6, -1200.2], [-333.4, -1191.6], [-333.7, -1191.6], [-333.9, -1199.9], [-335.2, -1200.1]]), 18.8, 20.3, PAL.captWhite, { reach: 'mid' });
    totem(b, site, [-331.1, -1196.2], [0.83, -0.55], ['College of', 'Alice & Peter Tan'], '8 COLLEGE AVENUE EAST');
    // Bed along the road in front of RC4, with its row of slim trees
    b.planting(clean([[-317.4, -1273.6], [-311, -1273], [-309.2, -1283], [-309.8, -1292], [-312, -1292], [-314, -1284], [-316.8, -1278.4]]), { size: 0.45, density: 1.7 });
    for (const [x, z] of [[-311.6, -1275], [-311, -1282.4], [-311, -1290.4]] as const) b.tree({ x, z, radius: 2.8, species: 'forest' });
    totem(b, site, [-316, -1276.2], [-0.82, -0.57], ['Residential', 'College 4'], '6 COLLEGE AVENUE EAST');
    for (const p of [[-333, -1195.6], [-331.4, -1208.2], [-323.6, -1241.4], [-318.4, -1262]] as const) dishLamp(b, site, p);
    // RC4 road end: brown eave from the tower column to the dining hall
    b.prism(clean([[-324.8, -1276.4], [-317.4, -1293.8], [-314.6, -1292.6], [-320.6, -1275], [-323, -1270.4], [-327.4, -1271.2]]), FLOOR + 3.1, FLOOR + 3.28, PAL.captHood, { top: PAL.captSlat, bottom: PAL.captSoffit, collide: false });
  },
});
