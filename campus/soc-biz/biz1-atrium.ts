import { surf, type Builder, type P2, type Ring } from '../../bake/builder.ts';
import { ceiling, Face, lamps, partition } from '../rooms/kit.ts';
import { PAL } from './kit.ts';

/**
 * The atrium of BIZ1 and the lobby at the head of the entry stairs, both on the podium. Laid out from the three atrium
 * photos in the school's walking tour: galleries hung with coloured banners on three sides, The Spread and a screen on
 * a marble wall, the donor wall, the BIZCareers door. The banners show people; here they are plain colours.
 */
/** Stair axis: S runs across the flight, T up it and into the building. */
export const STAIR = { top: [-267, 468.8] as P2, half: 8.25, s: [0.7572, 0.6532] as P2, t: [0.6532, -0.7572] as P2 };
const at = (s: number, t: number): P2 => [STAIR.top[0] + STAIR.s[0] * s + STAIR.t[0] * t, STAIR.top[1] + STAIR.s[1] * s + STAIR.t[1] * t];
const W = -262,
  E = -238,
  N = 446,
  FRONT = 465;
const WHITE = surf('render', '#e9e9e6'),
  FLOOR = surf('paver', '#4d4c50'),
  MARBLE = surf('render', '#cfd0d0'),
  DARK = surf('glass', '#2a3238'),
  METAL = surf('metal', '#26282b'),
  WOOD = surf('timber', '#5d4334'),
  SKY = surf('sign', '#d4e4ee'),
  LETTER = surf('sign', '#f2f2f2'),
  SHOP = surf('sign', '#c89a5c');
const BANNER = ['#b3202c', '#1f5fa8', '#d8742a', '#2f8f6b', '#c23a2e', '#2b86b8', '#e0a030'].map((c) => surf('render', c)),
  DONOR = ['#2e8fc4', '#5fa83a', '#6a2f7d', '#e08a35', '#2458a6', '#8f1f35'].map((c) => surf('render', c)),
  CHAIR = ['#7fae3c', '#e0b52c', '#3a78b8'].map((c) => surf('metal', c));

export function atrium(b: Builder, y: number, soffit: number, floorH: number, ground: (x: number, z: number) => number) {
  const hall: Ring = [[W, N], [E, N], [E, FRONT], [W, FRONT]],
    mouth = [at(-STAIR.half, -9), at(STAIR.half, -9), at(STAIR.half, 10), at(-STAIR.half, 10)];
  for (const cut of [hall, mouth, [[-262.5, 464], [-257.5, 464], [-257.5, 477], [-262.5, 477]] as Ring]) b.bore(cut, y + 0.01, soffit);

  // Dark granite underfoot over the whole way in (offset cleanly above podium slab).
  const all: Ring = [at(-STAIR.half, 0), at(-STAIR.half, 10), [W, 459.85], [W, N], [E, N], [E, 464.5], [-241.5, 464.5], [-241.5, 476], [-258.5, 473.9], at(STAIR.half, 0)];
  b.prism(all, y, y + 0.04, FLOOR, { reach: 'mid', collide: false, occlude: false, sides: false, bottom: false });
  const top = soffit - 0.08;
  ceiling(b, all, top, WHITE);

  // The mapped back way out: a door in the corner and steps down to the footpath behind.
  const [DW, DE] = [-239.9, -238.1],
    foot: P2 = [-237.65, 441.25];
  b.bore([[DW, 442.5], [DE, 442.5], [DE, N + 0.4], [DW, N + 0.4]], y + 0.01, y + 2.6);
  b.stairs(foot, [-239.12, 443.98], 1.8, ground(...foot), y, FLOOR);
  for (const x of [DW, DE]) partition(b, [x, x === DW ? 443.4 : 444.4], [x, N], y, y + 2.7, WHITE, { thick: 0.1 });
  const under: Ring = [[DW, 443.4], [DE, 444.4], [DE, N], [DW, N]];
  b.prism(under, y, y + 0.02, FLOOR, { reach: 'near', collide: false, occlude: false, sides: false, bottom: false });
  b.floor(under, y);
  ceiling(b, under, y + 2.6, WHITE);

  const o = { thick: 0.3, shift: 1 };
  const left: P2[] = [at(-STAIR.half, -1), at(-STAIR.half, 10), [W, 459.85], [W, N], [E, N], [E, 464.5]];
  for (let i = 0; i + 1 < left.length; i++) partition(b, left[i]!, left[i + 1]!, y, top, WHITE, i === 3 ? { ...o, gaps: [{ from: DW - W, to: DE - W, head: 2.6 }] } : o);
  partition(b, [E, 464.5], [-241.5, 464.5], y, top, WHITE, { thick: 0.3 });

  // Faces look into the hall: edges run so that their normal points inwards.
  const back = new Face(b, [E, N], [W, N]),
    west = new Face(b, [W, N], [W, 459.85]),
    east = new Face(b, [E, 464.5], [E, N]);
  for (const f of [back, west, east]) galleries(b, f, y, top, floorH);

  // Back wall, left to right as in the photos: The Spread, then marble with the screen.
  const L = back.L,
    left0 = back.n[1] > 0; // someone facing north sees west on the left
  const run = (from: number, to: number): [number, number] => (left0 ? [L - to, L - from] : [from, to]);
  back.panel(...run(1.2, 9), y, y + 3, DARK, 0.02);
  for (let s = 1.2; s <= 9.01; s += 1.3) back.box(run(s, s)[0] - 0.04, run(s, s)[0] + 0.04, y, y + 3, 0.02, 0.09, METAL);
  back.panel(...run(1.5, 6.2), y + 1.0, y + 2.1, SHOP, 0.03);
  back.box(...run(2.6, 5.2), y + 2.2, y + 2.85, 0.1, 0.16, METAL);
  back.text('the SPREAD', 2.95, y + 2.42, 0.24, LETTER, 0.18);
  back.panel(...run(10, 21.9), y, y + 3.55, MARBLE, 0.02);
  back.box(...run(12.6, 17.8), y + 1.0, y + 3.3, 0.02, 0.14, METAL);
  back.panel(...run(12.75, 17.65), y + 1.12, y + 3.18, surf('sign', '#9b2f33'), 0.15);

  // Donor wall over its timber counter, on the east side.
  const d0 = 4.2;
  east.box(d0 - 0.2, d0 + 9.8, y + 3.05, y + 3.75, 0, 0.12, surf('render', '#2c93a8'));
  DONOR.forEach((c, i) => east.box(d0 + i * 1.6, d0 + i * 1.6 + 1.52, y + 1.05, y + 3, 0, 0.1, c));
  east.box(d0 - 0.2, d0 + 9.8, y, y + 0.95, 0, 0.75, WOOD, true);

  // BIZCareers, on the west side beside the lifts.
  west.panel(1.6, 4.8, y, y + 2.75, METAL, 0.02);
  for (const s of [1.7, 3.24]) {
    west.panel(s, s + 1.46, y + 0.04, y + 2.68, surf('glass', '#9fb0ae'), 0.04);
    west.panel(s, s + 1.46, y + 1.05, y + 1.3, surf('render', '#d9672b'), 0.05);
    west.panel(s, s + 1.46, y + 1.3, y + 1.45, surf('render', '#22406f'), 0.05);
  }
  west.text('BIZCAREERS', 2.1, y + 2.2, 0.13, LETTER, 0.06);
  for (const s of [7, 9.6]) west.doors(s, s + 1.5, y, surf('metal', '#9aa0a2'), METAL, 2.2);

  for (const x of [-258.5, -250, -241.5]) {
    b.column(x, 464.6, 0.38, y, top, WHITE, 'mid');
    const r = 0.38;
    b.barrier([[x - r, 464.6 - r], [x + r, 464.6 - r], [x + r, 464.6 + r], [x - r, 464.6 + r]], y, top, true);
  }
  for (const [i, x, z] of [[0, -257, 451], [1, -252.4, 453.4], [2, -247.6, 450.8], [3, -243, 453.6], [4, -256, 457], [5, -250.4, 458.6], [6, -245, 458]] as const) table(b, x, z, y, i);

  // Daylight from the roof well, as large panels cleanly offset below the soffit.
  for (let k = 0; k < 4; k++)
    b.face([[W + 2 + k * 5.2, top - 0.09, N + 2.5], [W + 6.4 + k * 5.2, top - 0.09, N + 2.5], [W + 6.4 + k * 5.2, top - 0.09, FRONT - 3], [W + 2 + k * 5.2, top - 0.09, FRONT - 3]], [0, -1, 0], SKY, 'mid');
  lamps(b, [-6, -2, 2, 6].flatMap((s) => [at(s, 1.5), at(s, 5), at(s, 8)]), top, 0.4, 0.4);
}

/** Floors 2 and 3 seen across the hall: white parapets with banners, dark openings above them. */
function galleries(b: Builder, f: Face, y: number, top: number, floorH: number) {
  for (const k of [1, 2]) {
    const y0 = y + k * floorH - 0.25;
    f.box(0, f.L, y0, y0 + 1.45, 0, 0.35, WHITE, false, 'mid');
    f.panel(0, f.L, y0 + 1.45, Math.min(top, y0 + floorH), surf('render', '#34383b'), 0.02, 'mid');
    f.box(0, f.L, y0 + 1.75, y0 + 1.8, 0.2, 0.26, PAL.metalLight);
    for (let s = 0.5, i = k; s + 2.3 < f.L; s += 2.75, i++) f.panel(s, s + 2.3, y0 + 0.12, y0 + 1.33, BANNER[(i * 3) % BANNER.length]!, 0.37, 'mid');
    for (let s = 0; s <= f.L; s += 5.5) f.box(Math.max(0, s - 0.2), Math.min(f.L, s + 0.2), y0 + 1.45, Math.min(top, y0 + floorH), 0, 0.3, WHITE, false, 'mid');
  }
}

function table(b: Builder, x: number, z: number, y: number, i: number) {
  const yaw = i * 0.7;
  b.box([x, y + 0.71, z], [0.75, 0.03, 0.75], WHITE, { yaw, reach: 'near' });
  b.box([x, y, z], [0.06, 0.71, 0.06], METAL, { reach: 'near' });
  b.box([x, y, z], [0.45, 0.03, 0.45], METAL, { yaw, reach: 'near' });
  b.barrier([[x - 0.35, z - 0.35], [x + 0.35, z - 0.35], [x + 0.35, z + 0.35], [x - 0.35, z + 0.35]], y, y + 0.75, true);
  for (let k = 0; k < 3; k++) {
    const a = yaw + (k * 2 * Math.PI) / 3,
      [c, s] = [Math.cos(a), Math.sin(a)],
      m = CHAIR[(i + k) % CHAIR.length]!;
    b.box([x + c * 0.75, y + 0.43, z + s * 0.75], [0.4, 0.03, 0.4], m, { yaw: a, reach: 'near' });
    b.box([x + c * 0.96, y + 0.6, z + s * 0.96], [0.03, 0.26, 0.4], m, { yaw: a, reach: 'near' });
    for (const q of [-0.17, 0.17]) b.box([x + c * 0.76 - s * q, y, z + s * 0.76 + c * q], [0.36, 0.43, 0.025], m, { yaw: a, reach: 'near' });
  }
}
