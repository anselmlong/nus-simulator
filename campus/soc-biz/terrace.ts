import { clean, inside, surf, type Builder, type P2, type Ring } from '../../bake/builder.ts';
import { ceiling, Face, goods } from '../rooms/kit.ts';
import { circleRing } from './kit.ts';

/**
 * The Terrace — canteen inside COM3 south wing, rebuilt from 2022 LAUD Architects photos
 * (.audit/realism/refs/com3-terrace/01-03.jpg) and COM3 Level 1 plan.
 *
 * Key features from photos 01-03:
 * - Large oval air well (~12.4 x 9.6 m) with smooth 1.6 m white rim, warm honey-timber ring on the
 *   ceiling underside around it, curved glazed gallery wall above, and a 5 m fiddle-leaf fig standing
 *   in a recessed dark square pit directly beneath the opening.
 * - Three-zone floor meeting on crisp diagonals: 3-tone grey checker tiles around the fig tree,
 *   warm oak-look planks in the seating bays, and plain mid-grey tiles along the circulation spine.
 * - Signature "lamp tree" column wrapped in vertical honey-oak slats opening into a 7 m wide circular
 *   recessed ceiling disc with radiating timber slats and white LED light lines (02.jpg).
 * - Smooth 5.5 m white ceiling with dark perimeter louvre slot, white pendant cylinders on stems,
 *   stout 1.1 m white round columns with mounted flat display screens at 2.6 m.
 * - Curved honey-oak high counters following the oval air well with stools, plus loose white/grey-top
 *   tables on black legs with mixed coral, mustard, sage, and light-grey shell chairs.
 * - Inner arc of stalls behind a clean white bulkhead with black counters and open black steel
 *   shelving holding greenery (no invented stall brand names).
 */

export const WELL_CENTER: P2 = [-231, 255.5];
export const WELL_RX = 6.2;
export const WELL_RZ = 4.8;

const COUNTER = 9.8;
const BACK = 13.4;
const A0 = 0.05;
const A1 = 2.08;
const at = (r: number, a: number): P2 => [WELL_CENTER[0] + Math.cos(a) * r, WELL_CENTER[1] + Math.sin(a) * r];

function ellipseRing(cx: number, cz: number, rx: number, rz: number, segs = 28): P2[] {
  const pts: P2[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]);
  }
  return clean(pts);
}

// Palette sampled from refs/com3-terrace/01-03.jpg
const WHITE = surf('render', '#eceae5');
const COL_WHITE = surf('render', '#dcd9d2');
const GREY_TILE = surf('paver', '#8f8c87');
const CHECKER_DARK = surf('paver', '#5f625f');
const CHECKER_MID = surf('paver', '#a3a399');
const CHECKER_LIGHT = surf('paver', '#c9c7bd');
const FLOOR_OAK = surf('timber', '#b99873');
const OAK = surf('timber', '#c58a45');
const SLAT_OAK = surf('timber', '#b8814c');
const RING_TIMBER = surf('timber', '#a9653b');
const BLACK = surf('metal', '#222428');
const DARK = surf('render', '#2c2e32');
const STEEL = surf('metal', '#9a9da0');
const TOP_WHITE = surf('render', '#efece6');
const GLASS_GALLERY = surf('glass', '#9ab2be');
const GLOW = surf('sign', '#f4f8fb');
const SCREEN_GLOW = surf('sign', '#a8c6e0');
const FIG_LEAF_DARK = surf('hedge', '#2a5226');
const FIG_LEAF_LIGHT = surf('hedge', '#3d6e34');
const FIG_TRUNK = surf('timber', '#6b533b');
const CHAIRS = [
  surf('paint', '#d9533f'), // coral
  surf('paint', '#d9a62e'), // mustard
  surf('paint', '#a9be9d'), // sage
  surf('paint', '#a9acae'), // light grey
];

export function terrace(b: Builder, floor: Ring, y: number, yCeil: number) {
  const top = yCeil - 0.15;

  // --- 1. Three-zone Floor: Plain Grey Tile + Warm Oak Planks + 3-Tone Grey Checker under Air Well ---
  b.prism(floor, y - 0.4, y, GREY_TILE, { collide: false, occlude: false, reach: 'mid' });
  b.floor(floor, y);

  // Warm honey-oak plank dining zones meeting the grey circulation spine on slanting lines (02.jpg)
  const oakWest: P2[] = [
    [-245.5, 239.0],
    [-233.5, 239.0],
    [-237.0, 250.5],
    [-243.8, 261.5],
    [-246.5, 252.0],
  ];
  const oakNorthEast: P2[] = [
    [-227.5, 239.0],
    [-212.0, 239.5],
    [-211.5, 254.0],
    [-221.0, 250.5],
  ];
  for (const patch of [oakWest, oakNorthEast]) {
    b.prism(patch, y, y + 0.015, FLOOR_OAK, { collide: false, occlude: false, reach: 'mid', sides: false, bottom: false });
  }

  // 3-tone grey checker tiles around the central fiddle-leaf fig tree beneath the oval air well (01.jpg, 03.jpg)
  const tileSz = 0.85;
  const checkerSurfs = [CHECKER_DARK, CHECKER_MID, CHECKER_LIGHT];
  for (let gx = -6; gx <= 6; gx++) {
    for (let gz = -5; gz <= 5; gz++) {
      const tx = WELL_CENTER[0] + gx * tileSz;
      const tz = WELL_CENTER[1] + gz * tileSz;
      const nr = (gx * tileSz) / (WELL_RX + 1.0);
      const nz = (gz * tileSz) / (WELL_RZ + 1.0);
      if (nr * nr + nz * nz > 1.0) continue;
      if (Math.abs(gx) <= 0.6 && Math.abs(gz) <= 0.6) continue; // Square fig tree pit
      const tone = ((gx + 10) + (gz + 10) * 2) % 3;
      const h = tileSz * 0.495;
      b.face(
        [
          [tx - h, y + 0.018, tz - h],
          [tx + h, y + 0.018, tz - h],
          [tx + h, y + 0.018, tz + h],
          [tx - h, y + 0.018, tz + h],
        ],
        [0, 1, 0],
        checkerSurfs[tone]!,
        'near',
      );
    }
  }

  // --- 2. Oval Air Well, White 1.6 m Rim, Honey-Timber Ceiling Ring & Glazed Upper Gallery (01.jpg) ---
  const well = ellipseRing(WELL_CENTER[0], WELL_CENTER[1], WELL_RX, WELL_RZ, 28);
  const wellOuter = ellipseRing(WELL_CENTER[0], WELL_CENTER[1], WELL_RX + 1.4, WELL_RZ + 1.4, 28);
  ceiling(b, floor, top, WHITE, [well]);

  // Warm timber ring on the ceiling underside framing the oval opening (01.jpg)
  b.prism(wellOuter, top - 0.08, top - 0.01, RING_TIMBER, {
    holes: [well],
    bottom: RING_TIMBER,
    top: false,
    sides: false,
    collide: false,
    occlude: false,
    reach: 'mid',
  });

  // Smooth white 1.6 m deep inner rim rising through the oval well + glazed Level 2 gallery above it (01.jpg)
  for (let i = 0; i < well.length; i++) {
    const a = well[(i + 1) % well.length]!;
    const c = well[i]!;
    const f = new Face(b, a, c);
    f.panel(0, f.L + 0.02, top - 0.08, top + 1.6, WHITE, 0, 'mid');
    // Curved glazed gallery visible above the white rim
    f.panel(0, f.L + 0.02, top + 1.6, top + 3.6, GLASS_GALLERY, 0.04, 'mid');
    // Crisp vertical mullion strip between gallery glass panes
    f.panel(0, 0.07, top + 1.6, top + 3.6, STEEL, 0.02, 'near');
  }
  // Luminous skylight cap high above the gallery well
  b.prism(ellipseRing(WELL_CENTER[0], WELL_CENTER[1], WELL_RX + 0.2, WELL_RZ + 0.2, 24), top + 3.6, top + 3.72, GLOW, {
    bottom: GLOW,
    collide: false,
    occlude: false,
    reach: 'mid',
  });

  // 5 m Fiddle-Leaf Fig Tree standing in a recessed square dark soil pit under the air well (01.jpg, 03.jpg)
  const [fx, fz] = WELL_CENTER;
  b.box([fx, y + 0.01, fz], [1.35, 0.04, 1.35], BLACK, { reach: 'near', collide: false });
  b.prism(circleRing(fx, fz, 0.11, 8), y, y + 2.6, FIG_TRUNK, { collide: false, occlude: false, reach: 'mid' });
  // Layered broad fiddle-leaf foliage clusters (~5 m total height, ~2.4 m wide)
  const figClusters: [number, number, number, number, number][] = [
    [0, 2.2, 0, 1.05, 0.85],
    [0.55, 2.75, 0.45, 0.9, 0.78],
    [-0.55, 2.9, 0.35, 0.88, 0.75],
    [0.35, 3.1, -0.55, 0.88, 0.75],
    [-0.45, 3.45, -0.35, 0.92, 0.8],
    [0.2, 3.9, 0.25, 0.82, 0.75],
    [-0.15, 4.45, -0.1, 0.72, 0.7],
  ];
  for (const [dx, dy, dz, r, h] of figClusters) {
    const leafSurf = dy > 3.3 ? FIG_LEAF_LIGHT : FIG_LEAF_DARK;
    b.prism(circleRing(fx + dx, fz + dz, r, 10), y + dy - h * 0.4, y + dy + h * 0.5, leafSurf, {
      bottom: FIG_LEAF_DARK,
      collide: false,
      occlude: false,
      reach: 'mid',
    });
  }

  // --- 3. Signature "Lamp Tree" Column with Radiating 7 m Slat Disc (02.jpg) ---
  const [lx, lz] = [-238.8, 245.5]; // West dining bay featured in photo 02.jpg
  // Core column wrapped in vertical honey-oak slats (02.jpg)
  b.column(lx, lz, 0.46, y, top - 0.15, SLAT_OAK, 'mid');
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    b.box([lx + Math.cos(a) * 0.5, y, lz + Math.sin(a) * 0.5], [0.09, top - y - 0.3, 0.09], OAK, {
      yaw: a,
      reach: 'near',
    });
  }
  // 7 m wide circular ceiling disc (r = 3.5 m): dark recessed backing + inner oak halo + 24 radiating slats & LED lines
  b.prism(circleRing(lx, lz, 3.5, 24), top - 0.12, top - 0.02, DARK, {
    bottom: DARK,
    collide: false,
    occlude: false,
    reach: 'mid',
  });
  b.prism(circleRing(lx, lz, 1.35, 18), top - 0.24, top - 0.12, OAK, {
    bottom: WHITE,
    collide: false,
    occlude: false,
    reach: 'mid',
  });
  for (let k = 0; k < 24; k++) {
    const a = (k * Math.PI) / 12;
    const rad = 2.38;
    b.box([lx + Math.cos(a) * rad, top - 0.22, lz + Math.sin(a) * rad], [2.15, 0.12, 0.055], SLAT_OAK, {
      yaw: a,
      reach: 'near',
    });
    if (k % 2 === 0) {
      b.box([lx + Math.cos(a) * rad, top - 0.23, lz + Math.sin(a) * rad], [2.05, 0.035, 0.035], GLOW, {
        yaw: a,
        reach: 'near',
      });
    }
  }

  // --- 4. Stout 1.1 m White Round Columns with Hanging Flat Display Screens + White Pendant Lights (01.jpg, 02.jpg) ---
  const cols: [number, number, boolean][] = [
    [-237.6, 251.8, true],
    [-237.2, 259.6, false],
    [-231.0, 261.8, false],
    [-224.2, 252.2, true],
    [-229.6, 249.0, false],
    [-222.4, 243.4, true],
    [-214.4, 245.0, false],
    [-214.0, 253.4, false],
    [-243.4, 256.8, true],
  ];
  for (const [cx, cz, hasScreen] of cols) {
    b.column(cx, cz, 0.55, y, top, COL_WHITE, 'mid');
    if (hasScreen) {
      // Flat display screen mounted on the column at 2.6 m height (01.jpg, 02.jpg)
      const dx = WELL_CENTER[0] - cx;
      const dz = WELL_CENTER[1] - cz;
      const L = Math.hypot(dx, dz) || 1;
      const sx = cx + (dx / L) * 0.62;
      const sz = cz + (dz / L) * 0.62;
      const yaw = Math.atan2(-dx, dz);
      b.box([sx, y + 2.55, sz], [1.15, 0.68, 0.08], BLACK, { yaw, reach: 'near' });
      b.box([sx + (dx / L) * 0.04, y + 2.59, sz + (dz / L) * 0.04], [1.05, 0.58, 0.05], SCREEN_GLOW, { yaw, reach: 'near' });
    }
  }

  // White pendant cylinders (0.28 m dia) hanging on 1.4 m stems (01.jpg, 02.jpg)
  for (let x = -243; x < -208; x += 5.2) {
    for (let z = 240; z < 268; z += 5.2) {
      if (!inside(floor, x, z)) continue;
      const ex = (x - WELL_CENTER[0]) / (WELL_RX + 1.2);
      const ez = (z - WELL_CENTER[1]) / (WELL_RZ + 1.2);
      if (ex * ex + ez * ez < 1.0) continue;
      if (Math.hypot(x - lx, z - lz) < 3.8) continue;
      b.box([x, top - 1.35, z], [0.05, 1.35, 0.05], WHITE, { reach: 'near' });
      b.column(x, z, 0.14, top - 1.65, top - 1.32, WHITE, 'near');
    }
  }

  // --- 5. Inner Arc of Stalls behind Clean White Bulkhead & Open Black Shelving with Plants (01.jpg, 02.jpg) ---
  // Back service core (washing area, stores, lifts, toilets, stairs) behind the stall arc
  const back: P2[] = [
    ...Array.from({ length: 13 }, (_, i) => at(BACK, A0 + ((A1 - A0) * i) / 12)),
    [-239.9, 269.2],
    [-229.3, 292.6],
    [-226.5, 291.7],
    [-206.4, 282.3],
    [-210, 273.4],
    [-210.4, 268.5],
    [-212.4, 257.3],
  ];
  b.prism(back, y - 0.3, top, WHITE, { reach: 'mid', top: false, bottom: false });

  // 7 clean stall bays along the inner arc (no invented stall brand names per BRIEF.md)
  const nStalls = 7;
  const step = (A1 - A0) / nStalls;
  for (let i = 0; i < nStalls; i++) {
    const [a0, a1] = [A0 + i * step, A0 + (i + 1) * step];
    const front = new Face(b, at(COUNTER, a1), at(COUNTER, a0));
    const wall = new Face(b, at(BACK - 0.04, a1), at(BACK - 0.04, a0));
    const L = front.L;

    // Clean matte-black stall counter (#222) with light stone top
    front.box(0.06, L - 0.06, y, y + 0.96, -0.62, 0, BLACK, true);
    front.box(0, L, y + 0.96, y + 1.03, -0.7, 0.05, TOP_WHITE);
    // Warm food trays / display goods on counter
    goods(
      b,
      front.at(0.25, -0.32),
      front.at(L - 0.25, -0.32),
      y + 1.03,
      0.13,
      ['#c98b3a', '#7d8f3c', '#b0472c', '#d8c79a'].map((c) => surf('render', c)),
      0.32,
    );

    // Clean white upper bulkhead above stalls with open black steel shelving holding greenery (01.jpg, 02.jpg)
    front.box(0, L, y + 3.05, top, -0.35, 0, WHITE, false, 'mid');
    // Dark louvre slot right below ceiling on the bulkhead
    front.panel(0.02, L - 0.02, top - 0.55, top - 0.05, DARK, 0.02, 'mid');
    // Open black shelving frame hanging below bulkhead (y + 2.35 .. y + 3.05) with green plant pots
    front.box(0.08, L - 0.08, y + 2.35, y + 2.4, -0.32, -0.02, BLACK, false, 'near');
    front.box(0.08, L - 0.08, y + 2.7, y + 2.74, -0.32, -0.02, BLACK, false, 'near');
    for (const s of [0.1, L * 0.5, L - 0.12]) {
      front.box(s, s + 0.04, y + 1.03, y + 3.05, -0.1, -0.05, BLACK, false, 'near');
    }
    // Small potted greenery boxes sitting on the open black shelf (01.jpg, 02.jpg)
    for (const frac of [0.22, 0.5, 0.78]) {
      front.box(L * frac - 0.14, L * frac + 0.14, y + 2.4, y + 2.66, -0.26, -0.06, FIG_LEAF_LIGHT, false, 'near');
    }
    // Stainless steel kitchen back wall & neutral backlit menu panels inside
    wall.panel(0.1, L * 1.32 - 0.1, y, y + 2.35, surf('metal', '#b9bcbd'), 0.01);
    for (let k = 0; k < 2; k++) {
      wall.panel(0.3 + k * (L * 0.55), 0.2 + (k + 1) * (L * 0.55), y + 1.65, y + 2.25, GLOW, 0.03);
    }

    const side = new Face(b, at(COUNTER, a0), at(BACK, a0));
    side.box(0, side.L, y, top, -0.06, 0.06, WHITE, true);
  }
  const end = new Face(b, at(COUNTER, A1), at(BACK, A1));
  end.box(0, end.L, y, top, -0.06, 0.06, WHITE, true);

  // Clean north inner partition wall with white bulkhead & open shelving (no invented brand sign)
  const north = new Face(b, [-217.5, 237.65], [-230.0, 237.65]);
  const nWall = north.n[1] > 0 ? north : new Face(b, [-230.0, 237.65], [-217.5, 237.65]);
  nWall.panel(0, nWall.L, y, top, WHITE, 0.02, 'mid');
  nWall.panel(0, nWall.L, top - 0.65, top - 0.08, DARK, 0.04, 'mid');
  nWall.box(0.8, 5.8, y, y + 1.0, 0.8, 1.45, BLACK, true);
  nWall.box(0.75, 5.85, y + 1.0, y + 1.06, 0.75, 1.5, TOP_WHITE);

  // --- 6. Curved Honey-Oak High Counters following the Oval Air Well + Stools (01.jpg, 03.jpg) ---
  // Place curved bar counter segments outside the air well oval on the north, west & east sides
  const arcAngles = [-2.6, -2.05, -1.5, -0.95, -0.4, 2.55, 3.05];
  for (const ang of arcAngles) {
    const cx = WELL_CENTER[0] + Math.cos(ang) * (WELL_RX + 1.65);
    const cz = WELL_CENTER[1] + Math.sin(ang) * (WELL_RZ + 1.55);
    if (!inside(floor, cx, cz)) continue;
    // Tangent along the ellipse
    const tx = -Math.sin(ang) * WELL_RX;
    const tz = Math.cos(ang) * WELL_RZ;
    const yaw = Math.atan2(tz, tx);
    const len = 2.6;
    const h = 1.05;
    b.box([cx, y + h - 0.06, cz], [len, 0.06, 0.72], OAK, { yaw, reach: 'near', collide: true });
    // Slim twin black corner legs at each end of the high counter (01.jpg, 03.jpg)
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    for (const u of [-len * 0.44, len * 0.44]) {
      for (const v of [-0.26, 0.26]) {
        b.box([cx + u * c - v * s, y, cz + u * s + v * c], [0.06, h - 0.06, 0.06], BLACK, { yaw, reach: 'near' });
      }
    }
    // High bar stools in mixed coral/sage/mustard/grey along both sides (01.jpg, 03.jpg)
    for (let i = 0; i < 3; i++) {
      const u = -0.85 + i * 0.85;
      for (const sd of [-1, 1]) {
        const sx = cx + u * c - sd * 0.58 * s;
        const sz = cz + u * s + sd * 0.58 * c;
        const paint = CHAIRS[(i + (sd > 0 ? 1 : 0) + Math.round(Math.abs(ang * 3))) % CHAIRS.length]!;
        b.box([sx, y + 0.7, sz], [0.36, 0.05, 0.36], paint, { yaw, reach: 'near' });
        b.box([sx, y, sz], [0.05, 0.7, 0.05], BLACK, { yaw, reach: 'near' });
      }
    }
  }

  // --- 7. Loose White/Grey-Top Dining Tables (1.5 x 0.8 m) with Mixed Coloured Shell Chairs (02.jpg, 03.jpg) ---
  const addTable = (x: number, z: number, yaw: number, long = 1.6) => {
    const h = 0.74;
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    const p = (u: number, v: number): P2 => [x + u * c - v * s, z + u * s + v * c];
    b.box([x, y + h - 0.05, z], [long, 0.05, 0.8], TOP_WHITE, { yaw, reach: 'near' });
    b.barrier([p(-long / 2, -0.4), p(long / 2, -0.4), p(long / 2, 0.4), p(-long / 2, 0.4)], y, y + h, true);
    for (const u of [-long / 2 + 0.12, long / 2 - 0.12]) {
      for (const v of [-0.3, 0.3]) {
        const [lx2, lz2] = p(u, v);
        b.box([lx2, y, lz2], [0.055, h - 0.05, 0.055], BLACK, { yaw, reach: 'near' });
      }
    }
    const k = Math.max(2, Math.round(long / 0.75));
    for (let i = 0; i < k; i++) {
      for (const side of [-1, 1]) {
        const u = -long / 2 + ((i + 0.5) * long) / k;
        const [cx, cz] = p(u, side * 0.64);
        const paint = CHAIRS[(i + (side > 0 ? 2 : 0) + Math.round(Math.abs(x + z))) % CHAIRS.length]!;
        b.box([cx, y + 0.43, cz], [0.4, 0.04, 0.38], paint, { yaw, reach: 'near' });
        b.box([cx, y, cz], [0.05, 0.43, 0.05], BLACK, { yaw, reach: 'near' });
        const [bx, bz] = p(u, side * 0.82);
        b.box([bx, y + 0.56, bz], [0.4, 0.28, 0.035], paint, { yaw, reach: 'near' });
      }
    }
  };

  const tables: [number, number, number, number][] = [
    [-242.5, 243.0, 0.35, 1.6],
    [-240.0, 249.5, 0.5, 2.2],
    [-242.2, 255.0, 1.05, 1.6],
    [-241.5, 261.2, 1.1, 2.1],
    [-234.5, 243.0, 0.3, 2.2],
    [-226.5, 241.8, 0.2, 2.2],
    [-219.5, 242.2, 0.2, 2.2],
    [-215.2, 248.5, 0.15, 1.6],
    [-216.2, 256.8, 0.1, 2.1],
    [-220.8, 250.8, 0.3, 1.6],
    [-233.5, 259.0, 0.8, 1.6], // Near fig tree in 03.jpg!
    [-227.5, 258.5, 0.4, 1.6],
  ];
  for (const [tx, tz, yaw, long] of tables) {
    if (!inside(floor, tx, tz)) continue;
    addTable(tx, tz, yaw, long);
  }
}
