import { surf, type Builder, type P2, type P3, type Surface } from '../../bake/builder.ts';
import { Draft, clearFront, strut } from './kit.ts';
import { BAFFLE, BAFFLE_VOID, BLACK, BRONZE, GLASS_V, GRID_U, GRID_V, L1, LIB, MOSAIC, RAIL, SHADE, SOFFIT, STEEL, TILE, WHITE, WING } from './library-plan.ts';

const LIGHT = surf('paver', '#aeafb0'),
  BAND = surf('paver', '#63656b'),
  MAT = surf('paver', '#3b3d40'),
  TRANSOM_GLASS = surf('glass', '#a8b7b4'),
  STAIR = surf('concrete', '#a9a59b'),
  LAMP = surf('sign', '#fbfbf6');
const { u0, u1, v1 } = WING;
/** Seating tiers rise south to a terrace; the red-paved garden-side aisle steps climb ~3.4 m under the double-height garden opening. */
const TERRACE = L1 + 2,
  TIER0 = 157,
  AISLE: P2 = [-332.2, -329.2],
  GARDEN_AISLE: P2 = [-329.2, -323.7],
  EXIT = 36.9;

export function forum(b: Builder, d: Draft) {
  d.box(u0 - 1, GLASS_V, u1 + 1.2, TIER0, L1 - 0.7, L1, LIGHT, { reach: 'always', collide: false });
  b.floor(LIB.rect(u0 - 1, GLASS_V, u1 + 1.2, TIER0 + 0.3), L1);
  // Exposed aggregate plaza floor with softer charcoal stripes of uneven width fanning straight out from the entrance (04.jpg, 11.jpg).
  d.bit(u0 + 1, GLASS_V + 0.05, u1, GLASS_V + 1.35, L1, L1 + 0.012, BAND);
  for (let u = u0 + 1.4, k = 0; u < u1 - 1; k++) {
    const w = [0.55, 0.85, 0.42, 0.95, 0.6][k % 5]!;
    d.bit(u, GLASS_V + 1.35, u + w, GLASS_V + 11.5, L1, L1 + 0.012, BAND);
    u += w + [1.15, 0.82, 1.9, 1.25, 0.9][k % 5]!;
  }
  // Dark charcoal entrance mat & A-frame cafe/library standee sign outside the main doors (11.jpg)
  d.bit(GRID_U[4] + 2.0, GLASS_V + 0.08, GRID_U[5] - 1.5, GLASS_V + 1.45, L1 + 0.012, L1 + 0.024, MAT);
  const au = GRID_U[5] + 1.15,
    av = GLASS_V + 1.35;
  d.bit(au - 0.28, av - 0.08, au + 0.28, av + 0.08, L1, L1 + 0.92, surf('render', '#2e3136'));
  d.bit(au - 0.23, av + 0.07, au + 0.23, av + 0.09, L1 + 0.16, L1 + 0.84, surf('sign', '#e9dfd2'));

  // Inner columns: the big square ones clad in mosaic (cl-forum-01), under a coffered soffit.
  for (const v of GRID_V.slice(2, -1))
    for (const u of GRID_U.slice(1, -1)) {
      if (u > AISLE[0] - 0.6 && u < AISLE[1] + 0.6) continue;
      d.box(u - 0.5, v - 0.5, u + 0.5, v + 0.5, L1 - 0.5, SOFFIT, MOSAIC, { reach: 'mid', collide: true });
    }
  for (const v of GRID_V.slice(1)) if (v < 174 && v > 134) d.bit(u0 + 4, v - 0.3, u1 - 4, v + 0.3, SOFFIT - 0.75, SOFFIT, SHADE, 'mid');
  for (const u of GRID_U.slice(1, -1)) d.bit(u - 0.3, 134, u + 0.3, v1 - 4, SOFFIT - 0.75, SOFFIT, SHADE, 'mid');
  for (let v = 135.2; v < 174; v += 2.53) d.bit(u0 + 4, v - 0.1, u1 - 4, v + 0.1, SOFFIT - 0.4, SOFFIT, SHADE);
  // Dense parallel white metal baffles running OUT from the entrance hall over the plaza on a dark charcoal void (04.jpg, 11.jpg).
  d.bit(u0 + 3.8, GLASS_V, u1 - 3.8, 134.0, SOFFIT - 0.03, SOFFIT, BAFFLE_VOID, 'mid');
  for (let u = u0 + 4.2; u < u1 - 4.2; u += u > GRID_U[3] && u < GRID_U[6] ? 0.28 : 0.45) {
    d.bit(u, GLASS_V, u + 0.06, 133.9, SOFFIT - 0.26, SOFFIT - 0.05, BAFFLE);
  }
  for (const u of [GRID_U[4] + 2.4, GRID_U[4] + 5.2, GRID_U[5] + 2.6]) {
    d.bit(u - 0.06, GLASS_V + 0.6, u + 0.06, 132.5, SOFFIT - 0.29, SOFFIT - 0.25, LAMP);
  }

  // Forum glass wall: slim chestnut-brown mullions (#6D3721), frosted transom band, and glowing CENTRAL LIBRARY sign (04.jpg, 11.jpg).
  for (let i = 0; i < 7; i++) {
    const a = GRID_U[i] + 0.66,
      c = GRID_U[i + 1] - 0.66,
      doors: P2[] = i === 4 || i === 5 ? [[c - a - 4.8, c - a - 1.9]] : [];
    clearFront(b, LIB.at(c, GLASS_V), LIB.at(a, GLASS_V), {
      y0: L1,
      y1: SOFFIT,
      bay: 1.56,
      frame: BRONZE,
      size: 0.085,
      transoms: [L1 + 2.75, L1 + 3.55, L1 + 4.7],
      gaps: doors,
      head: 2.75,
    });
    // Pale frosted-glass transom band across the middle of the curtain wall behind the sign (04.jpg, 11.jpg)
    d.bit(a + 0.05, GLASS_V - 0.03, c - 0.05, GLASS_V + 0.03, L1 + 2.78, L1 + 3.52, TRANSOM_GLASS, 'mid');
  }
  // Sculptural tapering, leaning white blade piers (wider at the foot, leaning back toward the baffle ceiling: 04.jpg, 11.jpg).
  for (const u of GRID_U) slantedPier(b, u);
  d.text('CENTRAL LIBRARY', GRID_U[4] + 2.35, GLASS_V + 0.09, L1 + 2.94, [1, 0], 0.3, LAMP, { depth: 0.03, spacing: 1.1 });

  // Red-tiled seating tiers, top terrace, and open red-paved garden-side aisle steps with sloped stainless rails (cl-forum-01).
  const slant = (v: number) => u0 + 0.6 + Math.max(0, (v - 158) * 0.02);
  for (let k = 0; k < 4; k++) {
    const v = TIER0 + k * 1.5,
      y = L1 + (k + 1) * 0.5;
    d.box(slant(v), v, AISLE[0], v1, L1 - 0.5, y, TILE, { reach: 'mid', collide: true });
    d.bit(slant(v), v - 0.02, AISLE[0], v + 0.08, y - 0.05, y + 0.006, STAIR);
  }
  // Keep the garden side east of the aisle OPEN to the double-height garden edge (cl-forum-01 left!) instead of walling it off.
  // Inner aisle flight (terrace access) + wide red-paved garden-side aisle steps climbing ~3.4 m (L1 -> EXIT) with sloped stainless steel rails.
  const mid = (AISLE[0] + AISLE[1]) / 2;
  b.stairs(LIB.at(mid, TIER0 - 0.5), LIB.at(mid, TIER0 + 4.5), AISLE[1] - AISLE[0], L1, TERRACE, TILE);
  d.box(AISLE[0], TIER0 + 4.5, AISLE[1], 175.2, L1, TERRACE, TILE, { reach: 'mid', collide: true });
  b.stairs(LIB.at(mid, 175.1), LIB.at(mid, 180.5), AISLE[1] - AISLE[0], TERRACE, EXIT, TILE);
  d.box(AISLE[0], 180.4, GARDEN_AISLE[1], 183, L1, EXIT, TILE, { reach: 'mid', collide: true });

  // Garden-side continuous red-paved aisle steps (u = -329.2 .. -323.7, climbing L1 = 33.5 -> EXIT = 36.9 under the open double-height garden edge!)
  const gMid = (GARDEN_AISLE[0] + GARDEN_AISLE[1]) / 2;
  const gV0 = TIER0 + 0.5,
    gV1 = 176.5;
  b.stairs(LIB.at(gMid, gV0), LIB.at(gMid, gV1), GARDEN_AISLE[1] - GARDEN_AISLE[0], L1, EXIT, TILE);
  // Sloped 3-bar stainless steel handrails along the garden edge and aisle divider (cl-forum-01 left)
  const slopedRail = (u: number, v0: number, v1: number, y0: number, y1: number) => {
    for (const h of [0.35, 0.7, 1.05]) {
      strut(b, LIB.p3(u, v0, y0 + h), LIB.p3(u, v1, y1 + h), 0.045, 0.045, STEEL, 'mid');
    }
    const posts = Math.max(2, Math.round((v1 - v0) / 2.2));
    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      const pv = v0 + (v1 - v0) * t;
      const py = y0 + (y1 - y0) * t;
      const p = LIB.at(u, pv);
      b.column(p[0], p[1], 0.03, py, py + 1.08, STEEL, 'near');
    }
  };
  slopedRail(GARDEN_AISLE[1] - 0.12, gV0, gV1, L1, EXIT);
  slopedRail(AISLE[0] + 0.08, TIER0 - 0.5, TIER0 + 4.5, L1, TERRACE);
  slopedRail(AISLE[0] + 0.08, 175.1, 180.5, TERRACE, EXIT);
  d.rail([[GARDEN_AISLE[1] - 0.12, gV1], [GARDEN_AISLE[1] - 0.12, 182.8]], EXIT, 1.05, STEEL);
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
  const bank = LIB.ring([[-382.9, 143.7], [-378, 143.9], [-378, 166], [-388.4, 166], [-388.4, 147.1]]);
  b.prism(bank, L1 - 0.8, L1 + 1.5, BRICK, { top: surf('hedge', '#4b5a2e') });
  b.planting(LIB.ring([[-382.7, 144.4], [-378.4, 144.4], [-378.4, 160], [-387.8, 160], [-387.8, 147.6]]), { y: L1 + 1.45, size: 1.4, density: 1.1 });
  for (let i = 0; i < 9; i++) d.box(-394.6 - 0.01 * i, 147.3 + i * 0.42, -388.4, 158, L1 - 0.3, L1 + (i + 1) * 0.15, STAIR, { reach: 'near', collide: true });
  // Grey band between the pale strip and the brick (clb-03).
  d.bit(-385.7, 117.6, -385.3, 143.6, L1 - 0.3, L1 - 0.085, surf('paver', '#97948d'), 'mid');
  // Globe lamps on the forecourt.
  for (const [u, v] of [[-386.8, 144.8], [-383.4, 131]]) {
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

/** Tapering leaning white blade pier along the Forum glass wall: wider and projecting forward at the foot, tucking back at the ceiling (04.jpg, 11.jpg). */
function slantedPier(b: Builder, u: number) {
  const PIER = surf('render', '#e2e2df'),
    PIER_SIDE = surf('render', '#c8cacd'),
    wBot = 0.68,
    wTop = 0.54,
    vBack = GLASS_V - 0.62,
    vBot = GLASS_V + 0.64,
    vTop = GLASS_V + 0.18,
    p = (du: number, v: number, y: number): P3 => LIB.p3(u + du, v, y),
    fN: P3 = [LIB.v[0] * 0.99, 0.09, LIB.v[1] * 0.99];
  // Front slanted face
  b.face([p(-wBot, vBot, L1), p(wBot, vBot, L1), p(wTop, vTop, SOFFIT), p(-wTop, vTop, SOFFIT)], fN, PIER, 'far');
  // Back face inside hall
  b.face([p(wBot, vBack, L1), p(-wBot, vBack, L1), p(-wTop, vBack, SOFFIT), p(wTop, vBack, SOFFIT)], [-LIB.v[0], 0, -LIB.v[1]], PIER, 'far');
  // Left & right tapered side faces
  b.face([p(-wBot, vBack, L1), p(-wBot, vBot, L1), p(-wTop, vTop, SOFFIT), p(-wTop, vBack, SOFFIT)], [-LIB.u[0], 0, -LIB.u[1]], PIER_SIDE, 'far');
  b.face([p(wBot, vBot, L1), p(wBot, vBack, L1), p(wTop, vBack, SOFFIT), p(wTop, vTop, SOFFIT)], [LIB.u[0], 0, LIB.u[1]], PIER_SIDE, 'far');
  b.barrier(LIB.rect(u - wBot, vBack, u + wBot, vBot), L1, SOFFIT, true);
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
