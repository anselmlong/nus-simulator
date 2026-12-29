import { inside, surf, type Builder, type P2, type Ring } from '../../bake/builder.ts';
import { ceiling, Face, goods, lamps } from '../rooms/kit.ts';
import { circleRing } from './kit.ts';

/**
 * The Terrace, laid out from the official COM3 Level 1 plan: eight stalls on an arc south-east of a round skylight, the
 * washing area, toilets and stairs shut behind them, and open floor to the corridors on the west, north and east.
 * Look from the photo on page 5 of the 2025 BIZ walking tour.
 */
const W: P2 = [-231, 255.5],
  WELL = 4.4,
  COUNTER = 9.4,
  BACK = 13,
  A0 = 0.03,
  A1 = 2.1;
const at = (r: number, a: number): P2 => [W[0] + Math.cos(a) * r, W[1] + Math.sin(a) * r];

const WHITE = surf('render', '#eceae5'),
  GREY = surf('paver', '#8f9296'),
  OAK = surf('timber', '#a98a63'),
  DARK = surf('render', '#2e2c2b'),
  LETTER = surf('metal', '#8e8c88'),
  GLOW = surf('sign', '#f4f8fb'),
  STEEL = surf('metal', '#9a9da0'),
  TOP = surf('render', '#efece6'),
  OLIVE = surf('render', '#8a7f3c'),
  LED = surf('sign', '#5a86b8');
const STALLS = ['WESTERN', 'MALAY', 'INDIAN', 'KOREAN', 'CHICKEN RICE', 'MIXED RICE', 'YONG TAU FOO', 'DRINKS'];

export function terrace(b: Builder, floor: Ring, y: number, yCeil: number) {
  const top = yCeil - 0.15;
  b.prism(floor, y - 0.4, y, GREY, { collide: false, occlude: false, reach: 'mid' });
  b.floor(floor, y);
  const wood: P2[] = [[-228.5, 239.2], [-212.6, 240], [-211.8, 256.6], ...Array.from({ length: 7 }, (_, i) => at(BACK - 0.4, A0 + ((A1 - A0) * i) / 6)), [-243.6, 262], [-245.2, 254], [-243, 249.6], [-237.4, 246.4], [-232.4, 243]];
  b.prism(wood, y, y + 0.015, OAK, { collide: false, occlude: false, reach: 'mid', sides: false, bottom: false });

  // Ceiling with one round skylight, the name running round the inside of its rim.
  const well = circleRing(W[0], W[1], WELL, 24);
  ceiling(b, floor, top, WHITE, [well]);
  well.forEach((p, i) => new Face(b, well[(i + 1) % 24]!, p).panel(0, 1.2, top - 0.02, top + 1.5, DARK, 0, 'mid'));
  b.prism(circleRing(W[0], W[1], WELL + 0.1, 24), top + 1.5, top + 1.6, GLOW, { bottom: GLOW, collide: false, occlude: false, reach: 'mid' });
  [...'THE TERRACE'].forEach((ch, i) => {
    if (ch === ' ') return;
    const a = -0.1 + (i - 5) * 0.2,
      p = at(WELL - 0.05, a - 0.07);
    b.text(ch, { at: [p[0], top + 0.35, p[1]], along: [-Math.sin(a), Math.cos(a)], height: 0.75, surface: LETTER, font: 'helvetiker_bold', depth: 0.03, reach: 'mid' });
  });
  const lights: P2[] = [];
  for (let x = -244; x < -206; x += 5) for (let z = 240; z < 272; z += 5) if (inside(floor, x, z) && Math.hypot(x - W[0], z - W[1]) > WELL + 1) lights.push([x, z]);
  lamps(b, lights, top, 0.35, 0.35);
  for (const [x, z] of [[-237.6, 251.6], [-237.4, 259.8], [-231.2, 262.2], [-224.8, 252.4], [-229.6, 248.8], [-240, 246.8], [-222.4, 243.4], [-214.4, 245], [-214, 253.4], [-243.4, 256.8]] as P2[]) b.column(x, z, 0.45, y, top, WHITE, 'mid');

  // Shut behind the stalls: washing area, stores, lifts, toilets and stairs.
  const back: P2[] = [...Array.from({ length: 13 }, (_, i) => at(BACK, A0 + ((A1 - A0) * i) / 12)), [-239.9, 269.2], [-229.3, 292.6], [-226.5, 291.7], [-206.4, 282.3], [-210, 273.4], [-210.4, 268.5], [-212.4, 257.3]];
  b.prism(back, y - 0.3, top, WHITE, { reach: 'mid', top: false, bottom: false });

  const n = STALLS.length,
    step = (A1 - A0) / n;
  STALLS.forEach((name, i) => {
    const [a0, a1] = [A0 + i * step, A0 + (i + 1) * step],
      front = new Face(b, at(COUNTER, a1), at(COUNTER, a0)),
      wall = new Face(b, at(BACK - 0.03, a1), at(BACK - 0.03, a0)),
      L = front.L;
    front.box(0.06, L - 0.06, y, y + 0.98, -0.6, 0, i % 2 ? surf('render', '#5c4a3c') : DARK, true);
    front.box(0, L, y + 0.98, y + 1.04, -0.68, 0.06, TOP);
    // Glass guard over the food, dark header with lit menus above it.
    for (const s of [0.1, L - 0.14]) front.box(s, s + 0.04, y + 1.04, y + 2.5, -0.1, -0.06, STEEL);
    goods(b, front.at(0.2, -0.3), front.at(L - 0.2, -0.3), y + 1.04, 0.14, ['#c98b3a', '#7d8f3c', '#b0472c', '#d8c79a'].map((c) => surf('render', c)), 0.3);
    front.box(0, L, y + 2.5, top, -0.25, 0, DARK, false, 'mid');
    for (let k = 0; k < 3; k++) front.panel(0.15 + (k * (L - 0.2)) / 3, 0.05 + ((k + 1) * (L - 0.2)) / 3, y + 2.55, y + 3.05, surf('sign', ['#c9d6dd', '#e2b13f', '#c8402f'][(k + i) % 3]!), 0.02);
    front.text(name, 0.15, y + 3.3, 0.2, surf('sign', '#f6f1e6'));
    wall.panel(0.1, L * 1.35 - 0.1, y, y + 2.3, surf('metal', '#b9bcbd'), 0.01);
    const side = new Face(b, at(COUNTER, a0), at(BACK, a0));
    side.box(0, side.L, y, top, -0.06, 0.06, WHITE, true);
  });
  const end = new Face(b, at(COUNTER, A1), at(BACK, A1));
  end.box(0, end.L, y, top, -0.06, 0.06, WHITE, true);

  // Frozen yoghurt kiosk under its red sign on the north wall, and the big screen beside it.
  const north = new Face(b, [-217.5, 237.65], [-229, 237.65]),
    kiosk = north.n[1] > 0 ? north : new Face(b, [-229, 237.65], [-217.5, 237.65]);
  kiosk.panel(0, kiosk.L, y, y + 3.4, surf('render', '#d9d4ca'), 0.02);
  kiosk.box(0.6, 5.4, y, y + 1.05, 1, 1.6, WHITE, true);
  kiosk.box(0.4, 5.6, y + 2.4, y + 3.1, 0.05, 0.4, surf('render', '#a92a3b'));
  kiosk.text('smooy', 1.6, y + 2.6, 0.36, surf('sign', '#ffffff'), 0.42);
  const screen = new Face(b, [-220.4, 246.4], [-215.8, 249]),
    lit = screen.n[0] < 0 ? screen : new Face(b, [-215.8, 249], [-220.4, 246.4]);
  lit.box(-0.1, lit.L + 0.1, y + 1.5, y + 4.1, -0.25, 0, DARK);
  lit.panel(0, lit.L, y + 1.6, y + 4, LED, 0.02);
  for (const [k, c] of ['#d9743c', '#7fb26a', '#f0ede4', '#b04a72'].entries()) lit.panel(0.2 + k * 1.25, 1.2 + k * 1.25, y + 2 + (k % 2) * 0.9, y + 2.8 + (k % 2) * 0.9, surf('sign', c), 0.03);

  // Timber sunbursts under the ceiling.
  for (const [x, z] of [[-218.6, 241.4], [-240.4, 251.6]] as P2[]) {
    for (let k = 0; k < 18; k++) {
      const a = (k * Math.PI) / 9;
      b.box([x + Math.cos(a) * 1.05, top - 0.9, z + Math.sin(a) * 1.05], [1.5, 0.12, 0.07], OAK, { yaw: a, reach: 'near' });
    }
    b.box([x, top - 0.8, z], [0.1, 0.8, 0.1], DARK, { reach: 'near' });
  }

  // Booths against the columns, long tables with chairs, and high tables with stools.
  const chairs = ['#d8a13a', '#b9c3a0', '#c0483a', '#e6e1d6'].map((c) => surf('render', c));
  const table = (x: number, z: number, yaw: number, high: boolean, long: number) => {
    const h = high ? 1.05 : 0.74,
      [c, s] = [Math.cos(yaw), Math.sin(yaw)],
      p = (u: number, v: number): P2 => [x + u * c - v * s, z + u * s + v * c];
    b.box([x, y + h - 0.05, z], [long, 0.05, 0.75], high ? OAK : TOP, { yaw, reach: 'near' });
    b.barrier([p(-long / 2, -0.37), p(long / 2, -0.37), p(long / 2, 0.37), p(-long / 2, 0.37)], y, y + h, true);
    for (const u of [-long / 2 + 0.25, long / 2 - 0.25]) b.box([p(u, 0)[0], y, p(u, 0)[1]], [0.07, h - 0.05, 0.5], DARK, { yaw, reach: 'near' });
    const k = Math.round(long / 0.7);
    for (let i = 0; i < k; i++)
      for (const side of [-1, 1]) {
        const [cx, cz] = p(-long / 2 + ((i + 0.5) * long) / k, side * 0.62),
          paint = chairs[(i + (side > 0 ? 1 : 0) + Math.round(Math.abs(x))) % 4]!,
          seat = high ? 0.72 : 0.45;
        b.box([cx, y + seat - 0.04, cz], [0.38, 0.04, 0.38], paint, { yaw, reach: 'near' });
        b.box([cx, y, cz], [0.05, seat - 0.04, 0.05], DARK, { yaw, reach: 'near' });
        if (!high) {
          const [bx, bz] = p(-long / 2 + ((i + 0.5) * long) / k, side * 0.8);
          b.box([bx, y + 0.55, bz], [0.38, 0.25, 0.03], paint, { yaw, reach: 'near' });
        }
      }
  };
  for (const [x, z, yaw, high, long] of [
    [-226.4, 241.6, 0.25, false, 2.8], [-218, 244, 0.25, false, 2.1], [-226, 245.8, 0.4, true, 2.8], [-233.4, 246.4, 0.6, false, 2.8], [-219.8, 250.2, 0.3, true, 2.1],
    [-215.8, 257, 0.1, false, 2.1], [-240.8, 257.6, 1.1, true, 2.8], [-241.4, 262.8, 1.1, false, 2.1], [-233, 251.6, 0.7, false, 2.1], [-228.6, 252.8, 0.2, false, 2.1],
    [-233.6, 256.4, 1.1, false, 2.1], [-228.2, 257.4, 0.4, false, 2.1], [-214.8, 241.6, 0.2, true, 2.1],
  ] as [number, number, number, boolean, number][]) if (Math.hypot(x - W[0], z - W[1]) < COUNTER - 1.6 || Math.hypot(x - W[0], z - W[1]) > COUNTER + 0.6) table(x, z, yaw, high, long);
  for (const [x, z, yaw] of [[-236.8, 254.6, 1.4], [-235.4, 250.2, 0.75], [-226.8, 250, -0.4]] as [number, number, number][]) {
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    b.box([x, y, z], [2.6, 0.45, 0.55], OLIVE, { yaw, reach: 'near', collide: true });
    b.box([x + s * 0.3, y + 0.45, z - c * 0.3], [2.6, 0.55, 0.12], OLIVE, { yaw, reach: 'near' });
  }
}
