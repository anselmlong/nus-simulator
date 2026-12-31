import { defineBuilding, hash, surf, type Builder, type FacadeRecipe, type P2, type P3, type Site } from '../../bake/builder.ts';
import { packSurface } from '../../bake/mesh.ts';
import { C, Face, Frame, railing } from './kit.ts';

/** u runs west to east along Clementi Road's side, v from the portico edge north to Architecture Drive. */
const F = new Frame([-715.5, -16.9], [-642.1, 7.8]),
  W = 77.4,
  D = 37.9,
  L1 = 24.6,
  // storey heights scaled off the published section (~25 m overall)
  H = [5.3, 4.2, 4.3, 4.5, 5.4],
  Y = H.reduce((a, h) => [...a, a[a.length - 1] + h], [L1]),
  SOFFIT = Y[5],
  TOP = SOFFIT + 1.05;

const ROOF_EDGE = surf('metal', '#e8e9ea'),
  PORTICO_COL = surf('render', '#edebe4'),
  SOFFIT_METAL = surf('metal', '#d2d0ca'),
  SOFFIT_EDGE = surf('metal', '#dcddd8'),
  PLEAT_A = surf('metal', '#c6b9a6'),
  PLEAT_B = surf('metal', '#cdb88f'),
  PLEAT_C = surf('metal', '#b8a68a'),
  PLEAT_JOINT = surf('metal', '#8e7b5e'),
  CONC = surf('concrete', '#a7a195'),
  CONC_SHADE = surf('concrete', '#78644e'),
  FAIR = surf('concrete', '#a5a198'),
  INNER_WALL = surf('render', '#c79f86'),
  DARK_BASE = surf('metal', '#56473d'),
  GLASS = surf('glass', '#6f8fa0'),
  GLASS_RAIL = surf('glass', '#8fb0b8'),
  FRAME = surf('metal', '#5d6469'),
  STRIPE_A = surf('paver', '#a9a6a0'),
  STRIPE_B = surf('paver', '#7b7069'),
  SIGN_LETTER = surf('sign', '#8f877c'),
  LAMP = surf('sign', '#f3eee0');

const GLAZED: FacadeRecipe = {
  kind: 'curtain',
  wall: CONC,
  glass: GLASS,
  bay: 1.4,
  sill: 0.08,
  head: 3.6,
  reveal: 0.06,
  mullion: { width: 0.06, depth: 0.1, surface: FRAME },
  endPier: 0.1,
};

/** Glazed studio boxes per level as [u0, u1, v0]; between them the floor is an open shaded terrace. */
const ROOMS: [number, number, number][][] = [
  [
    [16, 42, 12.5],
    [50, 73, 12],
  ],
  [
    [3.5, 25, 11],
    [36, 73.5, 12],
  ],
  [
    [3.5, 19.5, 10],
    [30, 61, 11],
    [67.5, 73.5, 12.5],
  ],
  [
    [3.5, 25.5, 11.5],
    [33.5, 73.5, 11],
  ],
  [
    [3.5, 48, 10.5],
    [57, 73.5, 11.5],
  ],
];

/** Front edge of each concrete floor tray, stepping in and out behind the 7 m south portico. */
const SLAB = [0.6, 8.2, 6.0, 8.4, 6.4];

/**
 * Six tiers of tall narrow vertical aluminium pleats with varied widths (0.2–0.6 m),
 * hairline tier joints, and occasional forward-leaning slats so it reads as wavy cloth (sde4/01, 02, 06).
 */
function pleatedScreen(
  b: Builder,
  f: Face,
  y0: number,
  y1: number,
  tiers: number,
  seed: number,
  opening?: { tier: number; u0: number; u1: number },
) {
  const th = (y1 - y0) / tiers;
  const tones = [PLEAT_A, PLEAT_B, PLEAT_C];
  const packed = tones.map(packSurface);
  const jointCol = packSurface(PLEAT_JOINT);

  // Build deterministic irregular slat edges across the whole wall
  const us: number[] = [0];
  let u = 0;
  for (let i = 0; u < f.len - 0.15; i++) {
    const w = 0.24 + 0.36 * hash(seed, i, 3);
    u = Math.min(f.len, u + w);
    us.push(u);
  }
  if (f.len - us[us.length - 1] > 0.05) us.push(f.len);
  const n = us.length - 1;

  // Continuous warm champagne backing sheet behind the pleats (leaving the square opening clear) so zero slits appear
  for (let k = 0; k < tiers; k++) {
    const a = y0 + k * th,
      c = y0 + (k + 1) * th;
    if (opening && opening.tier === k) {
      f.panel(b, 0, opening.u0, a, c, 0.08, PLEAT_C, 'far');
      f.panel(b, opening.u1, f.len, a, c, 0.08, PLEAT_C, 'far');
    } else {
      f.panel(b, 0, f.len, a, c, 0.08, PLEAT_C, 'far');
    }
  }

  for (let k = 0; k < tiers; k++) {
    const a = y0 + k * th + 0.025,
      c = y0 + (k + 1) * th - 0.025;
    // Hairline horizontal shadow joint between tiers
    if (k > 0) {
      b.lods[0].quad(
        f.p(0, a - 0.04, 0.36),
        f.p(f.len, a - 0.04, 0.36),
        f.p(f.len, a, 0.36),
        f.p(0, a, 0.36),
        [f.n[0], 0, f.n[1]],
        jointCol,
      );
    }

    const skip = (x0: number, x1: number) =>
      opening && opening.tier === k && x1 > opening.u0 && x0 < opening.u1;

    for (let l = 0; l < 2; l++) {
      const s = l ? 2 : 1;
      // Continuous per-vertex offsets (bottom & top) so adjacent pleats meet cleanly with zero mesh tears
      const offBot = (j: number) => 0.14 + (j % 2 ? 0.18 : 0) + 0.08 * Math.sin(j * 0.85 + k * 1.7 + seed);
      const offTop = (j: number) => offBot(j) + (hash(seed, j, k, 7) > 0.72 ? 0.1 : 0);
      for (let i = 0; i < n; i += s) {
        const e = Math.min(n, i + s);
        const u0 = us[i],
          u1 = us[e];
        if (skip(u0, u1)) continue;
        const p0 = f.at(u0, offBot(i)),
          q0 = f.at(u1, offBot(e));
        const p1 = f.at(u0, offTop(i)),
          q1 = f.at(u1, offTop(e));
        const g = new Face(p0, q0);
        const N: P3 = [g.n[0], 0, g.n[1]];
        const ci = (i + (hash(seed, i, k, 11) > 0.65 ? 1 : 0)) % 3;
        b.lods[l].quad([p0[0], a, p0[1]], [q0[0], a, q0[1]], [q1[0], c, q1[1]], [p1[0], c, p1[1]], N, packed[ci]);
      }
    }
    for (const l of [2, 3]) {
      if (opening && opening.tier === k) {
        for (const [xa, xb] of [
          [0, opening.u0],
          [opening.u1, f.len],
        ])
          b.lods[l].quad(f.p(xa, a, 0.26), f.p(xb, a, 0.26), f.p(xb, c, 0.26), f.p(xa, c, 0.26), [f.n[0], 0, f.n[1]], packed[0]);
      } else {
        b.lods[l].quad(f.p(0, a, 0.26), f.p(f.len, a, 0.26), f.p(f.len, c, 0.26), f.p(0, c, 0.26), [f.n[0], 0, f.n[1]], packed[0]);
      }
    }

    // Recessed square opening near top of west screen (sde4/01)
    if (opening && opening.tier === k) {
      const { u0, u1 } = opening;
      f.panel(b, u0, u1, a, c, -0.55, CONC_SHADE, 'mid');
      f.bar(b, u0, u0 + 0.14, a, c, -0.55, 0.26, CONC, 'mid');
      f.bar(b, u1 - 0.14, u1, a, c, -0.55, 0.26, CONC, 'mid');
      f.bar(b, u0, u1, a, a + 0.14, -0.55, 0.26, CONC, 'mid');
      f.bar(b, u0, u1, c - 0.14, c, -0.55, 0.26, CONC, 'mid');
    }
  }
  b.barrier([f.a, f.b], y0, y1);
}

export default defineBuilding({
  id: 'cde-sde4',
  replaces: ['w628774809', 'w1151101064'],
  sources: [
    'realism refs sde4/01, 02 (Serie + Multiply, 2019): six tiers of irregular warm beige-gold aluminium pleats over full west wall, one square opening near top, subtle grey-beige raised sign, bougainvillea bank',
    'realism refs sde4/03, 04, 05, 13: south portico with 0.6 m white round columns on square plinths, long ground glass wall with dark louvre head, stepped concrete trays, cantilevered concrete exterior stair, rain trees between columns and rooms, NUS orange pylon at Clementi Road corner',
    'realism refs sde4/06: north-east pleated beige metal wrap, thin wedge roof soffit, dark brown metal-clad road slot under the building',
    'realism refs sde4/07, 08: striped grey/brown stone plaza paving, satin silver-metal soffit, fern and fan-palm walkway planters, glass balustrades',
    'realism refs sde4/14: undercroft round 0.8 m concrete columns, exposed pipes and trays, yellow-banded stainless bollards, pink-beige lobby panels',
    'OSM w628774809: outline',
  ],
  guesses: [
    'exact room and open-terrace subdivisions on each upper level',
    'east screen repeats the west pleated aluminium veil',
    'west half of north facade openings behind the trees',
    'whether the west sign was updated after the 2022 CDE rename',
    'interior studio layout behind the glazed walls',
  ],
  grades: [{ ring: F.rect(1, 52, 0.4, 31), y: L1 - 0.12, falloff: 8 }],
  paving: [F.rect(0, W, 0, D)],
  build(b: Builder, site: Site) {
    const g = (u: number, v: number) => {
      const p = F.at(u, v);
      return site.ground(p[0], p[1]);
    };

    // Ground terrace plinth: retains the slope where Architecture Drive falls away to the east
    b.prism(F.rect(0, 57, 0, D - 3.4), L1 - 5.5, L1, FAIR, { top: STRIPE_A });
    b.prism(F.rect(57, W, 0, 24), L1 - 5.5, L1, FAIR, { top: STRIPE_A });
    b.prism(F.rect(57, W, 24, D), L1 - 0.65, L1, DARK_BASE, { top: STRIPE_A, bottom: CONC_SHADE });

    // Striped grey and warm-brown stone plaza paving on the south terrace (sde4/07)
    for (let u = 1.2; u < W - 1.5; u += 2.2) {
      b.prism(F.rect(u, u + 0.9, 1.0, 12.2), L1, L1 + 0.02, STRIPE_B, { reach: 'near', collide: false, occlude: false });
    }

    // Long continuous ground-floor glass wall along the south garden (sde4/03): 5 m high, dark louvre strip above
    const southGlass = new Face(F.at(W - 4, 11.8), F.at(3.5, 11.8));
    b.glazing([southGlass.a, southGlass.b], {
      y0: L1,
      y1: L1 + 3.85,
      bay: 1.35,
      glass: GLASS,
      mullion: { width: 0.06, depth: 0.1, surface: FRAME },
      transoms: [L1 + 2.55],
    });
    // Dark louvre strip and crisp silver drip fascia above ground glazing
    southGlass.bar(b, 0, southGlass.len, L1 + 3.85, L1 + 4.75, -0.08, 0.08, C.darkLouvre, 'mid');
    southGlass.bar(b, -0.2, southGlass.len + 0.2, L1 + 4.7, L1 + 5.0, -0.1, 0.45, ROOF_EDGE, 'far');

    // Upper concrete floor trays stepping in and out behind the portico, with glass balustrades
    for (let k = 1; k < 5; k++) {
      const s = F.rect(1.2, W - 1.2, SLAB[k], D - 1.2),
        hole = F.rect(k % 2 ? 26 : 22, k % 2 ? 35 : 29.5, 15, 23),
        stairwell = F.rect(46, 58, 8.8, 10.5);
      b.prism(s, Y[k] - 0.52, Y[k], CONC, { bottom: CONC_SHADE, top: STRIPE_A, holes: [hole, stairwell] });
      // Crisp thin silver edge on south tray lip (sde4/03, 04)
      const front = new Face(F.at(W - 1.2, SLAB[k]), F.at(1.2, SLAB[k]));
      front.bar(b, 0, front.len, Y[k] - 0.52, Y[k] + 0.02, 0, 0.14, SOFFIT_EDGE, 'mid');
      b.railing([front.at(0, -0.12), front.at(front.len, -0.12)], Y[k], 1.1, FRAME, GLASS_RAIL);
      b.railing(hole, Y[k], 1.1, FRAME, GLASS_RAIL, true);
      // Striped terrace floor bands on Level 2 (sde4/07)
      if (k === 1) {
        for (let u = 2; u < W - 2; u += 2.1) {
          b.prism(F.rect(u, u + 0.85, SLAB[k] + 0.2, SLAB[k] + 4.5), Y[k], Y[k] + 0.02, STRIPE_B, { reach: 'near', collide: false, occlude: false });
        }
      }
    }

    // Glazed studio boxes + pink-beige inner core walls (sde4/11, 12)
    ROOMS.forEach((rooms, k) => {
      for (const [u0, u1, v0] of rooms) {
        b.storeys(
          F.rect(u0, u1, v0, k ? D - 6 : 23),
          { y0: Y[k], floors: 1, floorH: H[k] - 0.52 },
          { ...GLAZED, head: H[k] - 0.72 },
        );
        // Pink-beige inner stair/core accents visible between open terraces
        if (k >= 1 && k <= 3 && u1 - u0 > 20) {
          b.prism(F.rect(u0 + 2, u0 + 7.5, v0 + 1.5, v0 + 2.0), Y[k], Y[k] + H[k] - 0.55, INNER_WALL, { reach: 'mid', collide: false });
        }
      }
    });

    // Sculptural cantilevered raw concrete exterior stair descending into the south-west garden (sde4/04)
    const stairU0 = 13.5,
      stairU1 = 22.8,
      stairV = 5.6;
    b.stairs(F.at(stairU1, stairV), F.at(stairU0, stairV), 2.4, L1, Y[1], CONC);
    // Solid fair-faced concrete stair landing + parapet cheeks (aligned flush with flight cheek)
    b.prism(F.rect(stairU0 - 2.4, stairU0 + 0.05, stairV - 1.38, SLAB[1] + 0.2), Y[1] - 0.55, Y[1], CONC, { bottom: CONC_SHADE });
    b.prism(F.rect(stairU0 - 2.4, stairU0 + 0.05, stairV - 1.38, stairV - 1.12), Y[1] - 0.55, Y[1] + 1.15, CONC);
    // Angled solid side parapet cheeks hugging the flight
    const stairFace = new Face(F.at(stairU1, stairV - 1.3), F.at(stairU0, stairV - 1.3));
    const cheekPts = (off: number): P3[] => [
      stairFace.p(0, L1 - 0.1, off),
      stairFace.p(stairFace.len, Y[1] - 0.6, off),
      stairFace.p(stairFace.len, Y[1] + 1.15, off),
      stairFace.p(0, L1 + 1.1, off),
    ];
    b.face(cheekPts(0.08), [stairFace.n[0], 0, stairFace.n[1]], CONC, 'always');
    b.face(cheekPts(-0.18), [-stairFace.n[0], 0, -stairFace.n[1]], CONC_SHADE, 'mid');
    b.face(
      [stairFace.p(0, L1 + 1.1, 0.08), stairFace.p(stairFace.len, Y[1] + 1.15, 0.08), stairFace.p(stairFace.len, Y[1] + 1.15, -0.18), stairFace.p(0, L1 + 1.1, -0.18)],
      [0, 1, 0],
      CONC,
      'mid',
    );

    // Lobby wall behind the north undercroft (sde4/14): pink-beige panels and glazed doors
    const lobby = new Face(F.at(18, 23.4), F.at(54, 23.4));
    for (let u = 0; u < lobby.len; u += 4) {
      const door = u === 8 || u === 24;
      lobby.bar(b, u, u + 4, L1 + 2.9, L1 + 4.75, 0, 0.12, INNER_WALL);
      if (!door) {
        lobby.panel(b, u + 0.9, u + 4, L1 + 0.05, L1 + 2.9, 0.05, GLASS);
        lobby.bar(b, u, u + 0.9, L1, L1 + 2.9, 0, 0.12, INNER_WALL);
      }
    }

    // Eight full-height slim white round portico columns on square plinths (sde4/03, 04), plus 0.8 m undercroft columns (sde4/14)
    for (let i = 0; i < 8; i++) {
      const u = 0.9 + (i * (W - 1.8)) / 7,
        p = F.at(u, 0.9),
        q = F.at(u, D - 2.2),
        m = F.at(u, D - 13);
      const pg = Math.min(L1, site.ground(p[0], p[1]));
      b.column(p[0], p[1], 0.3, pg - 0.6, SOFFIT, PORTICO_COL, 'always');
      // Square concrete plinth at foot of each portico column (sde4/04)
      b.box([p[0], pg - 0.25, p[1]], [0.9, 0.55, 0.9], CONC, { yaw: F.yaw, reach: 'mid', collide: false });
      const y0 = u > 57 ? Math.min(Y[1] - 1.2, g(u, D - 2.2) - 0.6) : L1;
      b.column(q[0], q[1], 0.4, y0, Y[1] - 0.5, FAIR);
      if (i % 2 === 0) b.column(m[0], m[1], 0.4, L1, Y[1] - 0.5, FAIR);
    }
    // Inner structural round concrete columns along the south terrace (sde4/03, 07)
    for (let i = 1; i < 7; i++) {
      const u = 0.9 + (i * (W - 1.8)) / 7;
      const p = F.at(u, 9.2);
      b.column(p[0], p[1], 0.32, L1, Y[3] - 0.5, CONC, 'mid');
    }

    // Undercroft exposed white/grey pipes, concrete beams, pendant cylinders & yellow-banded bollards (sde4/14)
    const pipe = new Face(F.at(4, D - 8), F.at(W - 4, D - 8));
    for (const [o, r] of [
      [0, 0.16],
      [0.55, 0.1],
      [2.3, 0.22],
      [3.3, 0.1],
    ])
      pipe.bar(b, 0, pipe.len, Y[1] - 1.2 - r, Y[1] - 1.2 + r, o, o + 2 * r, surf('metal', '#c7cacb'), 'near');
    for (let u = 6; u < W - 4; u += 7.5) {
      const q = F.at(u, D - 7);
      b.box([q[0], Y[1] - 1.05, q[1]], [0.55, 0.5, 13], CONC, { yaw: F.yaw, reach: 'mid', collide: false });
      b.column(q[0], q[1], 0.08, Y[1] - 1.6, Y[1] - 1.25, LAMP, 'near');
    }
    for (let u = 8; u < 48; u += 2.6) {
      const q = F.at(u, D - 0.4);
      b.column(q[0], q[1], 0.075, L1, L1 + 0.95, C.steel, 'near');
      b.column(q[0], q[1], 0.082, L1 + 0.72, L1 + 0.82, surf('paint', '#e5b126'), 'near');
    }

    // West & east full-height pleated aluminium veils (sde4/01, 02)
    const west = new Face(F.at(0.5, 6.8), F.at(0.5, D - 0.5)),
      east = new Face(F.at(W - 0.5, D - 0.5), F.at(W - 0.5, 6.8)),
      north = new Face(F.at(0.5, D - 0.6), F.at(W - 0.5, D - 0.6));
    // West screen runs from turf/plinth (L1 - 1.2) right up to roof soffit in 6 tiers, with one square opening near top
    pleatedScreen(b, west, L1 - 1.0, SOFFIT, 6, 17, { tier: 4, u0: 6.5, u1: 10.2 });
    pleatedScreen(b, east, Y[1] - 0.6, SOFFIT, 5, 31);

    // North face (sde4/06): pleated beige metal wraps the north-east half above the dark-brown road slot
    const northEast = north.sub(48, north.len);
    pleatedScreen(b, northEast, Y[1] - 0.5, SOFFIT, 5, 53);
    // Dark brown metal-clad base framing the Architecture Drive road slot under the NE corner (sde4/06)
    north.bar(b, 48, 57.5, L1 - 5.5, Y[1] - 0.5, -0.3, 0.12, DARK_BASE, 'far');
    north.bar(b, 71, north.len, L1 - 5.5, Y[1] - 0.5, -0.3, 0.12, DARK_BASE, 'far');
    north.bar(b, 57, 71.5, L1 - 0.8, Y[1] - 0.5, -0.3, 0.12, DARK_BASE, 'far');
    // North-west half: warm pleated screen + recessed gallery bays
    for (let k = 1; k < 5; k++) {
      const y0 = Y[k] - 0.52,
        y1 = k < 4 ? Y[k + 1] - 0.52 : SOFFIT,
        open = [
          [7, 16],
          [28, 42],
        ].map(([a, c]) => [a + (k % 2) * 2.5, c + (k % 2) * 2]);
      let u = 0;
      for (const [a, c] of [...open, [48, 48]]) {
        north.bar(b, u, a, y0, y1, -0.25, 0.05, PLEAT_A, 'always');
        b.barrier([north.at(u), north.at(a)], y0, y1);
        if (c > a) {
          north.bar(b, a, c, y0, Y[k] + 1.05, -0.25, 0.05, CONC, 'always');
          b.barrier([north.at(a), north.at(c)], y0, Y[k] + 1.05);
        }
        u = c;
      }
    }

    // Floating PV roof: thin 1.05 m white metal edge, satin silver-metal soffit, edge-to-edge tilted solar panels
    const roof = F.rect(0, W, 0, D);
    b.prism(roof, SOFFIT, TOP, ROOF_EDGE, { bottom: SOFFIT_METAL, top: C.deck, collide: false });
    // Tapered metallic wedge trim under the perimeter soffit (sde4/06, 08)
    for (const f of [
      new Face(F.at(W, 0), F.at(0, 0)),
      new Face(F.at(0, D), F.at(W, D)),
    ]) {
      f.bar(b, 0, f.len, SOFFIT - 0.06, SOFFIT + 0.08, -0.4, 0.04, SOFFIT_EDGE, 'mid');
    }
    // Recessed soffit downlights along the south portico (sde4/08)
    for (let u = 4; u < W - 4; u += 5.5) {
      const p = F.at(u, 4.2);
      b.box([p[0], SOFFIT - 0.03, p[1]], [0.18, 0.03, 0.18], LAMP, { yaw: F.yaw, reach: 'near', collide: false });
    }
    for (let v = 1.4; v < D - 3; v += 3.55) {
      const cells = 14,
        cw = (W - 3) / cells;
      for (let i = 0; i < cells; i++) {
        const u = 1.5 + i * cw,
          P = (du: number, dv: number, y: number): P3 => {
            const p = F.at(u + du, v + dv);
            return [p[0], TOP + y, p[1]];
          };
        b.face([P(0, 0, 0.3), P(cw - 0.25, 0, 0.3), P(cw - 0.25, 3.2, 0.56), P(0, 3.2, 0.56)], [0, 1, 0], surf('solar', '#1f3150'), 'far');
      }
    }
    b.prism(F.rect(1.2, W - 1.2, 1.2, D - 1.2), TOP, TOP + 0.02, surf('solar', '#24344f'), { sides: false, collide: false, occlude: false });

    // Subtle raised grey-beige sign on top tier of west wall, right half (sde4/01, 02)
    west.text(b, 'Design and Environment', 2.6, SOFFIT - 1.55, 1.25, SIGN_LETTER, { out: 0.46, depth: 0.1, reach: 'far' });
    west.text(b, 'SDE4', 2.6, SOFFIT - 3.2, 1.25, SIGN_LETTER, { out: 0.46, depth: 0.1, reach: 'far' });
    const num = new Face(F.at(57.2, D - 1), F.at(57.2, 24));
    num.text(b, '1', 4, L1 - 3.4, 3.08, surf('paint', '#d9742a'), { out: 0.08 });

    // Lush planting: rain trees between south portico columns and glass (sde4/03, 04), upper walkway planters (08), bougainvillea hedge at west foot (01)
    for (const [u, v, rad] of [
      [11, 6.2, 4.6],
      [28, 6.4, 4.8],
      [44, 6.2, 4.6],
      [61, 6.4, 4.4],
    ] as const) {
      const p = F.at(u, v);
      b.tree({ x: p[0], z: p[1], y: L1, radius: rad, species: 'raintree' });
    }
    // Fern and fan-palm planter troughs along Level 2 walkway (sde4/08)
    for (const [u0, u1] of [
      [4, 18],
      [26, 42],
      [50, 68],
    ]) {
      b.prism(F.rect(u0, u1, SLAB[1] + 2.3, SLAB[1] + 3.4), Y[1], Y[1] + 0.55, CONC, { reach: 'mid', collide: false });
      b.planting(F.rect(u0 + 0.2, u1 - 0.2, SLAB[1] + 2.4, SLAB[1] + 3.3), { y: Y[1] + 0.55, size: 1.0, density: 2.0 });
    }
    // Natural shrub & bougainvillea planting along the foot of the west wall (sde4/01, 02)
    b.planting(F.rect(-2.4, 0.2, 7.5, 24), { size: 1.1, density: 2.0 });

    // NUS orange entrance pylon near the south-west Clementi Road junction (sde4/13)
    const py = F.at(-7.5, -14.5),
      pyg = site.ground(py[0], py[1]);
    b.box([py[0], pyg, py[1]], [1.1, 4.6, 0.32], surf('sign', '#e07224'), { yaw: F.yaw + 0.4, reach: 'far' });
    b.box([py[0], pyg + 4.0, py[1]], [1.12, 0.65, 0.34], surf('sign', '#1b3668'), { yaw: F.yaw + 0.4, reach: 'far', collide: false });

    // Retaining wall north of Architecture Drive
    const RETAIN: P2[] = [
        [-664.5, -48.9],
        [-659.3, -45.7],
        [-651.8, -41.1],
        [-644.3, -36.5],
        [-637.5, -32.3],
      ],
      behind = (p: P2) => site.ground(p[0] + 2.6, p[1] - 4.3);
    for (let i = 1; i < RETAIN.length; i++) {
      const f = new Face(RETAIN[i - 1], RETAIN[i]),
        gy = site.ground(...RETAIN[i]),
        h = Math.max(behind(RETAIN[i - 1]), behind(RETAIN[i])) + 0.5 - gy;
      b.prism(f.rect(-0.1, f.len + 0.1, -0.2, 0.2), gy - 2, gy + Math.max(1.2, Math.min(5.5, h)), CONC, { top: CONC, reach: 'far' });
    }

    // Interior stairs between levels + east stair down to the bank
    for (let k = 0; k < 4; k++) {
      const u0 = k % 2 ? 46 : 58,
        u1 = k % 2 ? 57 : 47;
      b.stairs(F.at(u0, 9.6), F.at(u1, 9.6), 1.6, Y[k], Y[k + 1], CONC);
    }
    const foot: P2 = F.at(W + 9, 3.5),
      fy = site.ground(foot[0], foot[1]);
    b.stairs(foot, F.at(W, 3.5), 4, Math.min(fy, L1 - 0.3), L1, FAIR);
    railing(b, new Face(F.at(W, 5.6), F.at(W, 24)), 0, 18.4, L1, 'rails', C.steel);
  },
});
