import { edgeNormal, surf, type Builder, type P2 } from '../../bake/builder.ts';
import { Frame } from '../central/kit.ts';
import { Face, goods, lamps, partition, room, type Gap } from '../rooms/kit.ts';

/**
 * COM2 Level 1 hall outside LT16 and LT17, with Cool Spot. Laid out from the mapped indoor footway w1284584571, the
 * corridor w1203478212 beside the wall block w1203478213, the entrance nodes n5936531500 and n1345143358, the shop node
 * n11210351494, the steps w1429049936, and the photos on pages 6 and 7 of the 2025 BIZ walking tour.
 *
 * NORTH runs along the Computing Drive wall from its north corner: u south, v out to the road.
 * SOUTH runs along the next wall: u south, v into the building.
 */
const deg = (a: P2, c: P2) => (Math.atan2(c[1] - a[1], c[0] - a[0]) * 180) / Math.PI;
const NW: P2 = [-267.2, 246.6],
  SW: P2 = [-281.8, 281.9],
  S2: P2 = [-240.7, 370.3];
export const NORTH = new Frame(deg(NW, SW), NW);
export const SOUTH = { at: (s: number, t: number): P2 => S.at(s, -t) },
  S = new Frame(deg(SW, S2), SW);

export const FLOOR = 26.13;
const CEIL = FLOOR + 2.95;
export const LOW = FLOOR - 2.1;
const WEST = -6.2,
  EAST = -16.4,
  LABS = -8.7;
/** The way through to The Terrace, on the wall COM2 and COM3 share. */
const JOIN: [P2, P2] = [[-246.9, 242.79], [-248.16, 246.59]];
export const TO_TERRACE: P2[] = [JOIN[0], [-241.2, 242.8], [-241.2, 247], [-248.3, 247], JOIN[1]];
/** Openings in the outside walls, metres from the corner each wall starts at. */
export const DOORS = {
  /** Where the lecture theatres stand against that wall, so COM2 has no windows there. */
  theatres: [{ from: 4.9, to: 24 }, { from: 43, to: 62 }] as Gap[],
  roadWall: [{ from: 28.65, to: 36.55 }] as Gap[],
  northCorner: [{ from: 6.2, to: 7.8, head: 2.4 }] as Gap[],
  terraceWall: [{ from: 4.1, to: 8.1, head: 2.95 }] as Gap[],
  /** Metres south along the wall COM2 shares with the lecture theatres. */
  lt16: [{ from: 9, to: 10.7, head: 2.15 }, { from: 19, to: 20.8, head: 2.15 }] as Gap[],
  lt17: [{ from: 47, to: 49.4, head: 2.1 }, { from: 57.6, to: 59.4, head: 2.1 }] as Gap[],
};

const TILE = surf('paver', '#77645a'),
  GOLD = surf('render', '#b99a55'),
  WHITE = surf('render', '#d9d6cf'),
  MOSAIC = surf('paver', '#d6d5d0'),
  VENT = surf('render', '#33363a'),
  BROWN = surf('render', '#7d5a48'),
  FRAME = surf('metal', '#54493f'),
  STEEL = surf('metal', '#b9bdc1'),
  BLUE = surf('sign', '#1f3d78'),
  LETTER = surf('sign', '#ffffff'),
  BLACK = surf('render', '#1d1e21');

export function com2Hall(b: Builder) {
  const N = NORTH;
  // The labs on the road side stand between the hall and the wall from the portal to the first door of LT16.
  const upper: P2[] = [
    N.at(-11.5, WEST), // 0 west side, north end
    N.at(-7.75, WEST),
    N.at(-6.25, WEST),
    N.at(1.65, WEST),
    N.at(9.55, WEST),
    N.at(9.55, LABS), // 5
    N.at(41.7, LABS),
    SOUTH.at(8.8, 1.2),
    SOUTH.at(25.5, 1.2),
    SOUTH.at(25.5, 3),
    SOUTH.at(25.5, 15), // 10
    SOUTH.at(14, 15),
    N.at(27, EAST),
    N.at(-7.35, EAST),
    N.at(-11.35, EAST),
    N.at(-11.5, EAST),
  ];
  const look = { y0: FLOOR, y1: CEIL, floor: TILE, wall: WHITE, ceiling: GOLD };
  room(b, upper, { ...look, gaps: { 1: [{ from: 0, to: 1.5, head: 2.4 }], 3: 'open', 7: DOORS.lt16.map((g) => ({ ...g, from: g.from - 8.8, to: g.to - 8.8 })), 9: 'open', 13: 'open' } });
  // The mapped corner door by the solid block, and the open breezeway behind the portal.
  room(b, [N.at(-7.75, 0.3), N.at(-6.25, 0.3), N.at(-6.25, WEST), N.at(-7.75, WEST)], { ...look, y1: FLOOR + 2.6, gaps: { 0: 'open', 2: 'open' } });
  room(b, [N.at(1.65, 0), N.at(9.55, 0), N.at(9.55, WEST), N.at(1.65, WEST)], { ...look, floor: surf('concrete', '#b7b3ab'), y1: FLOOR + 3.9, gaps: { 0: 'open', 2: 'open' } });
  partition(b, N.at(1.65, WEST), N.at(9.55, WEST), CEIL, FLOOR + 3.9, WHITE);
  const step = [N.at(1.65, 2.2), N.at(9.55, 2.2), N.at(9.55, 0), N.at(1.65, 0)];
  b.prism(step, FLOOR - 0.63, FLOOR, surf('concrete', '#b7b3ab'), { reach: 'mid' });
  // Through the shared wall towards The Terrace.
  room(b, [N.at(-11.35, EAST), N.at(-7.35, EAST), JOIN[1], JOIN[0]], { ...look, gaps: { 0: 'open', 2: 'open' } });
  // The lecture theatres' doorways through the wall COM2 shares with them.
  for (const [g, y, t] of [...DOORS.lt16.map((d) => [d, FLOOR, 1.2] as const), ...DOORS.lt17.map((d) => [d, LOW, 3] as const)])
    room(b, [SOUTH.at(g.from, t), SOUTH.at(g.to, t), SOUTH.at(g.to, -0.05), SOUTH.at(g.from, -0.05)], { ...look, y0: y, y1: y + g.head!, gaps: { 0: 'open', 2: 'open' } });
  // Shut lab doors along the corridor.
  const labs = new Face(b, N.at(9.55, LABS), N.at(41.7, LABS));
  for (const s of [3, 10.5, 18, 25.5]) labs.doors(s, s + 1.8, FLOOR, BROWN, FRAME);

  lowerLobby(b, look);
  pillars(b);
  coolSpot(b);

  const spots: P2[] = [];
  for (let u = -9; u < 27; u += 3.6) for (const v of u > 9 ? [-10.2, -12.8, -15.2] : [-7.6, -10.2, -12.8, -15.2]) spots.push(N.at(u, v));
  for (let s = 9; s < 25; s += 3.6) for (const t of [3, 6.4, 9.8, 13]) if (s > 14 || t < 10) spots.push(SOUTH.at(s, t));
  lamps(b, spots, CEIL, 0.6, 0.6, N.yaw);

  const north = new Face(b, N.at(-11.5, EAST), N.at(-11.5, WEST));
  north.doors(6.6, 7.6, FLOOR, BROWN, FRAME, 2.1, 1);
  north.box(5.3, 5.7, FLOOR + 0.75, FLOOR + 1.4, 0, 0.18, surf('render', '#ece9e2'));
  north.panel(5.36, 5.64, FLOOR + 0.82, FLOOR + 1.34, surf('render', '#a3221d'), 0.19);
}

/** Down by steps to the doors of LT17, under breeze-block vents. */
function lowerLobby(b: Builder, look: { floor: typeof TILE; wall: typeof TILE; ceiling: typeof TILE }) {
  const E = 61;
  const ring = [SOUTH.at(25.5, 15), SOUTH.at(25.5, 3), SOUTH.at(E, 3), SOUTH.at(E, 15)];
  room(b, ring, { ...look, y0: LOW, y1: CEIL, gaps: { 0: 'open', 1: DOORS.lt17.map((g) => ({ ...g, from: g.from - 25.5, to: g.to - 25.5 })) } });
  partition(b, ring[0], ring[1], LOW, FLOOR - 0.01, WHITE, { shift: -1, thick: 0.2 });
  b.stairs(SOUTH.at(29.7, 10), SOUTH.at(25.5, 10), 3, LOW, FLOOR, TILE);
  for (const t of [8.45, 11.55]) rake(b, SOUTH.at(25.5, t), SOUTH.at(29.7, t), FLOOR, LOW);
  b.railing([SOUTH.at(25.5, 3.1), SOUTH.at(25.5, 8.4)], FLOOR, 1.05, STEEL);
  b.railing([SOUTH.at(25.5, 11.6), SOUTH.at(25.5, 14.8)], FLOOR, 1.05, STEEL);
  const west = new Face(b, ring[1], ring[2]),
    south = new Face(b, ring[2], ring[3]);
  const vents = (f: Face, s0: number, n: number, y: number) => {
    for (let k = 0; k < n; k++)
      for (let r = 0; r < 7; r++)
        for (let c = 0; c < 8; c++) f.panel(s0 + k * 2.6 + c * 0.27, s0 + k * 2.6 + c * 0.27 + 0.17, y + r * 0.17, y + r * 0.17 + 0.09, VENT, 0.02);
  };
  south.doors(5.6, 7.4, LOW, BROWN, FRAME);
  vents(west, 1.6, 7, CEIL - 1.5);
  vents(west, 24.6, 2, CEIL - 1.5);
  vents(south, 2, 4, CEIL - 1.5);
  const lights: P2[] = [];
  for (let s = 28; s < E; s += 3.6) for (const t of [3, 6.4, 9.8, 13]) lights.push(SOUTH.at(s, t));
  lamps(b, lights, CEIL, 0.6, 0.6, S.yaw);
}

/** A pipe rail down a flight, with a post at each end. */
function rake(b: Builder, a: P2, c: P2, y0: number, y1: number) {
  const n = edgeNormal(a, c);
  for (const h of [0.55, 1.02])
    for (const k of [-1, 1])
      b.face([[a[0], y0 + h, a[1]], [c[0], y1 + h, c[1]], [c[0], y1 + h + 0.06, c[1]], [a[0], y0 + h + 0.06, a[1]]], [n[0] * k, 0, n[1] * k], STEEL, 'near');
  for (const [p, y] of [[a, y0], [c, y1]] as const) b.box([p[0], y, p[1]], [0.05, 1.05, 0.05], STEEL, { reach: 'near' });
  b.barrier([a, c], y1, y0 + 1);
}

/** White mosaic pillars on the facade's 7.4 m grid, with the blue lecture theatre signs. */
function pillars(b: Builder) {
  const pillar = (f: { at(u: number, v: number): P2 }, u: number, v: number, yaw: number, y0 = FLOOR) => {
    const [x, z] = f.at(u, v);
    b.box([x, y0, z], [0.7, CEIL - y0, 0.7], MOSAIC, { yaw, reach: 'mid', collide: true });
  };
  for (const u of [-4, 10.8, 18.2, 25.6]) pillar(NORTH, u, -10.9, NORTH.yaw);
  for (const [s, t] of [[17, 5.2], [17, 13.2], [25.1, 5.2], [25.1, 13.2]]) pillar(SOUTH, s, t, S.yaw);
  for (const [s, t] of [[33, 5.2], [33, 13.2], [40.5, 5.2], [40.5, 13.2], [52.8, 5.2], [52.8, 13.2]]) pillar(SOUTH, s, t, S.yaw, LOW);
  const sign = (text: string, p: P2, q: P2) => {
    for (const [a, c] of [[p, q], [q, p]]) {
      const f = new Face(b, a, c);
      f.box(0, 0.85, CEIL - 0.62, CEIL - 0.22, 0, 0.03, BLUE);
      f.text(text, 0.1, CEIL - 0.52, 0.2, LETTER, 0.035);
    }
  };
  sign('LT16', NORTH.at(10.45, -11.25), NORTH.at(10.45, -12.1));
  sign('LT17', SOUTH.at(24.75, 5.55), SOUTH.at(24.75, 6.4));
}

/** Snack racks on one side, the counter on the other, and room for the shopkeeper between it and the wall of photos. */
function coolSpot(b: Builder) {
  const N = NORTH,
    y = FLOOR,
    PACKS = ['#b3231f', '#e0a11d', '#2f7d3a', '#d9d4c6', '#7a3f8f', '#e06a1c', '#1f5fa8', '#c79a55'].map((c) => surf('render', c)),
    WRAPS = ['#d8b98a', '#e6dccb', '#c9974f', '#efe9dc'].map((c) => surf('render', c)),
    WIRE = surf('metal', '#e4e6e6'),
    ICE = surf('render', '#5fb2dc'),
    CRATE = surf('render', '#2f8f3c');
  // The wall of framed photos.
  const wall = new Face(b, N.at(8.4, EAST), N.at(0.6, EAST));
  for (let r = 0; r < 4; r++)
    for (let k = 0; k < 17; k++) {
      const s = 0.2 + k * 0.44 + (r % 2) * 0.12,
        w = 0.28 + ((k * 7 + r * 3) % 4) * 0.03,
        lo = y + 1.25 + r * 0.4;
      wall.panel(s, s + w, lo, lo + 0.34, BLACK, 0.02);
      wall.panel(s + 0.035, s + w - 0.035, lo + 0.035, lo + 0.305, surf('render', ['#b9b4aa', '#8d8a86', '#cfc8ba'][(k + r) % 3]), 0.03);
    }
  // Counter: customers on its west side, the shopkeeper on its east.
  const block = (u0: number, v0: number, u1: number, v1: number, y0: number, y1: number, s = WHITE, collide = false) => {
    const [x, z] = N.at((u0 + u1) / 2, (v0 + v1) / 2);
    b.box([x, y + y0, z], [Math.abs(u1 - u0), y1 - y0, Math.abs(v1 - v0)], s, { yaw: N.yaw, reach: 'near', collide });
  };
  block(1.4, -13.3, 6, -14, 0, 0.92, surf('render', '#3c4046'), true);
  block(1.35, -13.25, 6.05, -14.05, 0.92, 0.96, STEEL);
  // Drinks light box and sign at the north end, facing the way from The Terrace.
  block(1.05, -13.1, 1.35, -14.7, 0, 2.05, BLACK, true);
  const board = new Face(b, N.at(1.04, -13.1), N.at(1.04, -14.7)),
    lit = surf('sign', '#a9d8f2');
  board.panel(0.06, 1.54, 0.12 + y, 2 + y, lit, 0.01);
  for (let k = 0; k < 4; k++) board.panel(0.16 + k * 0.35, 0.4 + k * 0.35, y + 1.68, y + 1.86, surf('sign', k % 2 ? '#6b3a1e' : '#f4efe6'), 0.02);
  for (let k = 0; k < 4; k++) board.panel(0.2 + k * 0.35, 0.36 + k * 0.35, y + 1.22, y + 1.56, surf('sign', ['#c9792c', '#8a5230', '#d8b48a', '#d98d1f'][k]!), 0.02);
  board.panel(0.06, 1.54, y + 0.92, y + 1.12, surf('sign', '#d59a45'), 0.02);
  for (let r = 0; r < 2; r++) for (let k = 0; k < 6; k++) board.panel(0.14 + k * 0.24, 0.23 + k * 0.24, y + 0.2 + r * 0.36, y + 0.5 + r * 0.36, surf('sign', ['#c8242b', '#2c8a43', '#e8e4da', '#2b6fb5', '#e0b01f'][(k + r * 2) % 5]!), 0.02);
  block(1.05, -13, 1.35, -14.8, 2.08, 2.82, surf('metal', '#cfd3d6'));
  const top = new Face(b, N.at(1.03, -13), N.at(1.03, -14.8));
  top.panel(0.05, 1.75, y + 2.12, y + 2.78, surf('sign', '#f0cc38'), 0.01);
  top.text('COOL SPOT', 0.16, y + 2.42, 0.2, surf('sign', '#1d428a'));
  top.text('DRINKS & SNACKS', 0.3, y + 2.2, 0.1, surf('sign', '#1d428a'));
  // Warmer cabinet on its stand, beside the board.
  block(1.05, -12.35, 1.6, -12.95, 0, 0.8, STEEL, true);
  block(1.05, -12.35, 1.6, -12.95, 0.8, 1.75, surf('glass', '#a7a08c'));
  for (const h of [1, 1.25, 1.5]) goods(b, N.at(1.03, -12.37), N.at(1.03, -12.93), y + h, 0.12, WRAPS, 0.14);
  // On the counter: hanging packets, jars, a shelf over the middle.
  for (let u = 2; u < 5.6; u += 1.2) {
    block(u, -13.35, u + 0.9, -13.6, 0.96, 1.5, BLACK);
    for (const h of [0.98, 1.16, 1.34]) goods(b, N.at(u + 0.9, -13.34), N.at(u, -13.34), y + h, 0.17, PACKS, 0.13);
  }
  block(3.2, -13.4, 5, -13.95, 1.95, 1.99, STEEL);
  for (const u of [3.22, 4.98]) block(u - 0.02, -13.66, u + 0.02, -13.7, 0.96, 2.4, STEEL);
  goods(b, N.at(5, -13.42), N.at(3.2, -13.42), y + 1.99, 0.28, PACKS, 0.2);
  // Chest freezer across the south end, fruit and bread crates in front of it.
  block(6.1, -13.4, 6.85, -15, 0, 0.88, ICE, true);
  block(6.08, -13.38, 6.87, -15.02, 0.88, 0.94, surf('glass', '#cfe6ee'));
  const end = new Face(b, N.at(6.86, -15), N.at(6.86, -13.4));
  end.panel(0.05, 1.55, y + 0.1, y + 0.8, surf('render', '#d8ecf5'), 0.01);
  block(6.15, -12.7, 6.75, -13.3, 0, 0.62, CRATE, true);
  goods(b, N.at(6.77, -13.28), N.at(6.77, -12.72), y + 0.62, 0.14, [surf('render', '#d9b52a'), surf('render', '#c7a31f')], 0.12);
  for (const u of [2, 3.3, 4.6]) {
    block(u, -12.85, u + 1, -13.25, 0, 0.55, surf('render', '#c8842f'), true);
    goods(b, N.at(u + 1, -12.84), N.at(u, -12.84), y + 0.42, 0.24, WRAPS, 0.2);
  }
  // White wire racks of crisps and bread along the pillar line.
  for (let k = 0; k < 4; k++) {
    const u = 1.9 + k * 1.25,
      back = -10.4;
    b.barrier([N.at(u, back - 0.45), N.at(u + 1.2, back - 0.45), N.at(u + 1.2, back), N.at(u, back)], y, y + 1.9, true);
    for (const [p, q] of [[u, back], [u + 1.2, back], [u, back - 0.45], [u + 1.2, back - 0.45]]) block(p - 0.015, q - 0.015, p + 0.015, q + 0.015, 0, 1.95, WIRE);
    for (let r = 0; r < 5; r++) {
      const h = 0.18 + r * 0.38;
      block(u, back - 0.45, u + 1.2, back, h, h + 0.03, WIRE);
      goods(b, N.at(u + 0.02, back - 0.46), N.at(u + 1.18, back - 0.46), y + h + 0.03, 0.27, r === 4 ? PACKS.slice(0, 3) : r === 2 ? WRAPS : PACKS, 0.24);
      goods(b, N.at(u + 1.18, back + 0.01), N.at(u + 0.02, back + 0.01), y + h + 0.03, 0.27, PACKS, 0.24);
    }
  }
}
