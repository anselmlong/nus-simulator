import { surf, type Builder, type P2, type Surface } from '../../bake/builder.ts';
import { Draft, clearFront } from './kit.ts';
import { BLACK, BRONZE, GLASS_V, GRID_U, GRID_V, L1, LIB, MOSAIC, RAIL, SHADE, SOFFIT, STEEL, TILE, WHITE, WING } from './library-plan.ts';

const LIGHT = surf('paver', '#a8a6a1'),
  BAND = surf('paver', '#56575a'),
  STAIR = surf('concrete', '#a9a59b'),
  LAMP = surf('sign', '#fbfbf6');
const { u0, u1, v1 } = WING;
/** Seating tiers rise south to a terrace; the aisle and second flight are mapped beside them. */
const TERRACE = L1 + 2,
  TIER0 = 157,
  AISLE: P2 = [-332.2, -329.2],
  EXIT = 36.9;

export function forum(b: Builder, d: Draft) {
  d.box(u0 - 1, 117.5, u1 + 1.2, TIER0, L1 - 0.7, L1, LIGHT, { reach: 'always', collide: false });
  b.floor(LIB.rect(u0 - 1, 117.5, u1 + 1.2, TIER0), L1);
  d.bit(u0 + 1, GLASS_V + 0.05, u1, GLASS_V + 1.7, L1, L1 + 0.012, BAND);
  for (let u = u0 + 1.5, k = 0; u < u1 - 1; k++) {
    const w = [0.5, 0.75, 0.45, 0.9][k % 4];
    d.bit(u, GLASS_V + 1.7, u + w, GLASS_V + 10.5, L1, L1 + 0.012, BAND);
    u += w + [1.1, 0.8, 2.1, 1.3, 0.9][k % 5];
  }

  // Inner columns: the big square ones clad in mosaic (cl-forum-01), under a coffered soffit.
  for (const v of GRID_V.slice(2, -1))
    for (const u of GRID_U.slice(1, -1)) {
      if (u > AISLE[0] - 0.6 && u < AISLE[1] + 0.6) continue;
      d.box(u - 0.5, v - 0.5, u + 0.5, v + 0.5, L1 - 0.5, SOFFIT, MOSAIC, { reach: 'mid', collide: true });
    }
  for (const v of GRID_V.slice(1)) if (v < 174 && v > 134) d.bit(u0 + 4, v - 0.3, u1 - 4, v + 0.3, SOFFIT - 0.75, SOFFIT, SHADE, 'mid');
  for (const u of GRID_U.slice(1, -1)) d.bit(u - 0.3, 134, u + 0.3, v1 - 4, SOFFIT - 0.75, SOFFIT, SHADE, 'mid');
  for (let v = 135.2; v < 174; v += 2.53) d.bit(u0 + 4, v - 0.1, u1 - 4, v + 0.1, SOFFIT - 0.4, SOFFIT, SHADE);
  // White slatted ceiling in front of the 2024 entrance (clb-04).
  d.bit(u0 + 4.4, GLASS_V, u1 - 4.4, 133.8, SOFFIT - 0.02, SOFFIT, surf('render', '#5b5e60'), 'mid');
  for (let v = GLASS_V + 0.2; v < 133.8; v += 0.36) d.bit(u0 + 4.4, v, u1 - 4.4, v + 0.11, SOFFIT - 0.28, SOFFIT - 0.1, WHITE);

  // Forum glass wall. Each bay between piers has four lights; the two entrance bays flank the mapped main entrance.
  for (let i = 0; i < 7; i++) {
    const a = GRID_U[i] + 0.65,
      c = GRID_U[i + 1] - 0.65,
      doors: P2[] = i === 4 || i === 5 ? [[c - a - 4.8, c - a - 1.9]] : [];
    clearFront(b, LIB.at(c, GLASS_V), LIB.at(a, GLASS_V), {
      y0: L1,
      y1: SOFFIT,
      bay: 1.6,
      frame: BRONZE,
      size: 0.13,
      transoms: doors.length ? [L1 + 2.75, L1 + 3.55, L1 + 4.6] : [L1 + 1.5, L1 + 2.75, L1 + 3.55],
      gaps: doors,
      head: 2.75,
    });
  }
  for (const u of GRID_U) d.box(u - 0.65, GLASS_V - 0.7, u + 0.65, GLASS_V + 0.45, L1, SOFFIT, WHITE, { reach: 'far', collide: true });
  d.text('CENTRAL LIBRARY', GRID_U[4] + 2.6, GLASS_V + 0.16, L1 + 2.95, [1, 0], 0.3, LAMP, { depth: 0.03, spacing: 1.12 });

  // Red-tiled seating, top terrace and the two flights beside it.
  const slant = (v: number) => u0 + 0.6 + Math.max(0, (v - 158) * 0.02);
  for (let k = 0; k < 4; k++) {
    const v = TIER0 + k * 1.5,
      y = L1 + (k + 1) * 0.5;
    d.box(slant(v), v, AISLE[0], v1, L1 - 0.5, y, TILE, { reach: 'mid', collide: true });
    d.bit(slant(v), v - 0.02, AISLE[0], v + 0.08, y - 0.05, y + 0.006, STAIR);
  }
  d.box(AISLE[1], TIER0 + 5, u1, v1, L1 - 0.5, SOFFIT, WHITE, { reach: 'mid', collide: true }); // plant room behind the lift lobby
  const mid = (AISLE[0] + AISLE[1]) / 2;
  b.stairs(LIB.at(mid, TIER0 - 0.5), LIB.at(mid, TIER0 + 4.5), AISLE[1] - AISLE[0], L1, TERRACE, STAIR);
  d.box(AISLE[0], TIER0 + 4.5, AISLE[1], 170, L1, TERRACE, TILE, { reach: 'mid', collide: true });
  b.stairs(LIB.at(mid, 170), LIB.at(mid, 175.4), AISLE[1] - AISLE[0], TERRACE, EXIT, STAIR);
  d.box(AISLE[0], 175.4, AISLE[1], v1 + 0.4, L1, EXIT, STAIR, { reach: 'mid', collide: true });
  d.rail([[AISLE[0], 170], [AISLE[0], v1]], TERRACE + 0.7, 1.1, STEEL);
  d.rail([[AISLE[0], TIER0], [AISLE[0], 165]], L1 + 1.4, 1.5, STEEL);
  d.box(u0, v1, AISLE[0], v1 + 0.35, L1, TERRACE + 1.2, WHITE, { reach: 'far', collide: true });
  d.box(u0 - 0.2, TIER0 + 4.5, u0 + 0.15, v1, L1, TERRACE + 1, WHITE, { reach: 'far', collide: true });
  // White picnic tables on the terrace (cl-forum-01).
  for (let i = 0; i < 6; i++)
    for (const v of [165.2, 172.6]) {
      const u = u0 + 6.2 + i * 6.4;
      picnic(d, u, v, TERRACE);
    }
  // Two lift doors behind the glazed tower.
  for (const v of [150.9, 153.5]) {
    d.bit(u1 - 0.55, v - 0.7, u1 - 0.42, v + 0.7, L1, L1 + 2.35, STEEL);
    d.bit(u1 - 0.58, v - 0.01, u1 - 0.55, v + 0.01, L1, L1 + 2.2, BLACK);
  }
  d.box(u1 - 0.42, 149, u1 + 0.4, 155.4, L1, SOFFIT, WHITE, { reach: 'mid', collide: true });

  // Mapped machines, all in one line facing the footway through the Forum.
  machine(d, [-384.17, 17.18], 0.9, surf('render', '#5a626b'), true);
  machine(d, [-388.87, 15.61], 1.1, surf('render', '#a8252d'), false);
  machine(d, [-375.27, 20.03], 0.9, surf('render', '#dcdad4'), false);
  machine(d, [-371.09, 21.2], 1, surf('render', '#2c7a3a'), false);

  // Planted brick bank south-west of the Forum (clb-03, right).
  const BRICK = surf('brick', '#6d4231');
  d.box(-386, 152, u0 - 1.2, 152.4, L1 - 0.6, L1 + 1.7, BRICK, { reach: 'far', collide: true });
  d.box(-386.4, 152, -386, 166, L1 - 0.6, L1 + 1.7, BRICK, { reach: 'far', collide: true });
  d.box(-386, 152.4, u0 - 1.2, 166, L1 - 0.6, L1 + 1.45, surf('hedge', '#4b5a2e'), { reach: 'far', collide: true });
  b.planting(LIB.rect(-385.8, 152.6, u0 - 1.3, 160), { y: L1 + 1.4, size: 1.5, density: 0.8 });
  for (let i = 0; i < 8; i++) d.box(-392.6 - 0.01 * i, 152 + i * 0.42, -386.4, 160, L1 - 0.3, L1 + (i + 1) * 0.15, STAIR, { reach: 'near', collide: true });
  // Globe lamps on the forecourt.
  for (const [u, v] of [[-383.4, 150.5], [-383.4, 131]]) {
    const p = LIB.at(u, v);
    b.column(p[0], p[1], 0.06, L1 - 0.2, L1 + 4.2, RAIL);
    b.column(p[0], p[1], 0.2, L1 + 4.2, L1 + 4.6, LAMP);
  }
}

function picnic(d: Draft, u: number, v: number, y: number) {
  d.box(u - 1, v - 0.4, u + 1, v + 0.4, y + 0.7, y + 0.78, WHITE, { collide: false });
  for (const s of [-1, 1]) d.bit(u - 1, v + s * 0.85 - 0.16, u + 1, v + s * 0.85 + 0.16, y + 0.42, y + 0.48, WHITE);
  for (const k of [-0.7, 0.7]) {
    d.bit(u + k - 0.05, v - 0.9, u + k + 0.05, v + 0.9, y + 0.36, y + 0.42, SHADE);
    for (const s of [-0.35, 0.35]) d.bit(u + k - 0.05, v + s - 0.05, u + k + 0.05, v + s + 0.05, y, y + 0.7, SHADE);
  }
  d.b.barrier(LIB.rect(u - 1, v - 0.95, u + 1, v + 0.95), y, y + 0.8, true);
}
function machine(d: Draft, node: P2, w: number, body: Surface, atm: boolean) {
  const [mu, v] = LIB.inv(node),
    near = GRID_U.find((g) => Math.abs(g - mu) < 1.2),
    u = near === undefined ? mu : near + (mu < near ? -1.2 : 1.2);
  d.box(u - w / 2, v - 0.4, u + w / 2, v + 0.4, L1, L1 + 1.88, body, { reach: 'near', collide: true });
  if (atm) {
    d.bit(u - w / 2 + 0.2, v + 0.4, u + w / 2 - 0.2, v + 0.42, L1 + 1.15, L1 + 1.5, surf('sign', '#8fc4f0'));
    d.bit(u - w / 2 + 0.15, v + 0.4, u + w / 2 - 0.15, v + 0.62, L1 + 0.95, L1 + 1, BLACK);
  } else {
    d.bit(u - w / 2 + 0.08, v + 0.4, u + w / 2 - 0.36, v + 0.42, L1 + 0.7, L1 + 1.72, surf('sign', '#dfe3e0'));
    d.bit(u + w / 2 - 0.3, v + 0.4, u + w / 2 - 0.06, v + 0.43, L1 + 0.95, L1 + 1.35, BLACK);
    d.bit(u - w / 2 + 0.08, v + 0.4, u + w / 2 - 0.36, v + 0.47, L1 + 0.18, L1 + 0.42, BLACK);
  }
}
