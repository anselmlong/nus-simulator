import { clean, defineBuilding, hash, offset, surf, type Builder, type FacadeRecipe, type P2, type Site } from '../../bake/builder.ts';
import { C, Face, blades, faces, galleryBlock, inset, railing, tube } from './kit.ts';

/** SDE1 and SDE3 share one floor datum: the antique gold-bronze tiers run level round the crank between them. */
const Y0 = 24.5,
  G = 4.2,
  T = 3.85,
  ROOF = Y0 + G + 3 * T,
  TOP = ROOF + 2.8,
  VEIL = 2.8;
const L = (k: number) => Y0 + G + k * T;

// True warm antique gold-bronze palette from sde1-sde3/01, 03, 04, 11, 14
const GOLD = surf('metal', '#b99a63'),
  GOLD_LEDGE = surf('metal', '#c3a56f'),
  GOLD_SHADE = surf('metal', '#7c653c'),
  GOLD_DEEP = surf('metal', '#594621'),
  GOLD_LOUVRE = surf('louvre', '#9c7f4d'),
  BRONZE_PANEL = surf('metal', '#6a6360'),
  SLATE = surf('render', '#4e535c'),
  PORCH_COL = surf('metal', '#3e4546'),
  GREY = surf('render', '#8f9499'),
  PALE = surf('render', '#b9bcbd'),
  BACK = surf('render', '#3c4045'),
  SOFFIT = surf('metal', '#826e4d'),
  TERRA = surf('render', '#b58c70'),
  PINK_RAIL = surf('metal', '#b99d8c'),
  PAVING = surf('paver', '#ccc0b4'),
  BRICK_PATH = surf('paver', '#9e6250'),
  GREEN_DARK = surf('hedge', '#35502a'),
  GREEN_MID = surf('hedge', '#4c6d31'),
  GREEN_LIGHT = surf('hedge', '#5b7a35');

const BEHIND: FacadeRecipe = {
  kind: 'ribbon',
  wall: BACK,
  glass: surf('glass', '#2d4559'),
  bay: 1.9,
  sill: 0.9,
  head: 3.0,
  reveal: 0.1,
  mullion: { width: 0.07, depth: 0.08, surface: C.dark },
};
const SHOPFRONT: FacadeRecipe = {
  ...BEHIND,
  wall: surf('render', '#2b323d'),
  glass: surf('glass', '#26324e'),
  bay: 2.5,
  sill: 0.08,
  head: 3.8,
};
const GALLERY: FacadeRecipe = { ...BEHIND, wall: surf('render', '#6f757a'), sill: 1, head: 2.8 };

/**
 * The Deep Veil: rippling folded antique gold-bronze louvre bays (each fold pointing opposite the next in plan,
 * creating zigzag ledges) with fine diagonal V-braces and dense blades, topped by a FLAT open-sky louvre tier (01, 03, 11).
 */
function veil(b: Builder, f: Face, u0: number, u1: number, from: number, dense = true) {
  const n = Math.max(1, Math.round((u1 - u0) / 3.8)),
    bw = (u1 - u0) / n,
    step = dense ? 0.28 : 0.35;

  for (let k = from; k <= 3; k++) {
    const y = k === 3 ? ROOF : L(k),
      y1 = k === 3 ? TOP : L(k + 1);
    // Horizontal floor ledge
    f.bar(b, u0, u1, y - 0.1, y + 0.08, -VEIL, 0.14, GOLD_LEDGE, 'always');

    for (let i = 0; i <= n; i++) {
      f.bar(b, u0 + i * bw - 0.055, u0 + i * bw + 0.055, y, y1, -0.3, 0.06, GOLD, 'mid');
    }

    for (let i = 0; i < n; i++) {
      const a = u0 + i * bw + 0.08,
        e = u0 + (i + 1) * bw - 0.08,
        m = (a + e) / 2;

      // Top tier (k === 3) is FLAT horizontal louvres behind slender vertical mullions, open to sky (01, 03, 11)
      if (k === 3) {
        blades(b, f.at(a, -0.08), f.at(e, -0.08), y + 0.14, y1 - 0.08, {
          step: dense ? 0.2 : 0.26,
          depth: 0.08,
          surface: GOLD,
          far: GOLD_LOUVRE,
          tilt: 0.55,
        });
        f.bar(b, m - 0.03, m + 0.03, y, y1, -0.14, 0.04, GOLD_SHADE, 'near');
        continue;
      }

      // Alternating fold depth so adjacent bays ripple across the facade (03)
      const o = 0.04,
        d = i % 2 === 0 ? -1.05 : -0.92;
      for (const [p, q] of [
        [f.at(a, o), f.at(m, d)],
        [f.at(m, d), f.at(e, o)],
      ]) {
        blades(b, p, q, y + 0.25, y1 - 0.16, {
          step,
          depth: 0.08,
          surface: GOLD,
          far: GOLD_LOUVRE,
          tilt: 0.62,
        });
      }
      // Fine diagonal V cross-brace across the base of each folded leaf (01, 03, 04)
      tube(b, f.p(a, y + 0.12, o), f.p(m, y + 0.72, d), 0.032, GOLD_SHADE, 'near');
      tube(b, f.p(e, y + 0.12, o), f.p(m, y + 0.72, d), 0.032, GOLD_SHADE, 'near');
      // Fold crease vertical post
      f.bar(b, m - 0.035, m + 0.035, y, y1, d - 0.03, d + 0.04, GOLD_DEEP, 'near');
    }
  }
  f.bar(b, u0, u1, TOP - 0.09, TOP + 0.08, -0.35, 0.14, GOLD_LEDGE, 'always');
  b.barrier([f.at(u0), f.at(u1)], from === 3 ? ROOF : L(from), TOP);
}

/** Dark slate stair tower with vertically stacked recessed square windows and guard bars (sde1-sde3/14). */
function tower(b: Builder, ring: P2[], low: number, top: number, s: typeof SLATE, windows: { f: Face; us: number[]; size: number }[]) {
  b.prism(ring, low, top, s, { top: C.deck });
  for (const w of windows)
    for (const u of w.us)
      for (let k = 0; k < 3; k++) {
        const y = L(k) - 1.2 + (u === w.us[0] ? 0 : 1.1);
        w.f.panel(b, u - w.size / 2, u + w.size / 2, y, y + w.size * 1.25, 0.03, C.darkGlass, 'mid');
        w.f.bar(b, u - w.size / 2, u + w.size / 2, y, y + w.size * 0.48, 0.03, 0.09, C.greyLouvre, 'near');
      }
}

export default defineBuilding({
  id: 'cde-sde1-sde3',
  replaces: ['r22059478_0', 'r22059478_1', 'w140079084'],
  sources: [
    'realism refs sde1-sde3/01, 02, 03, 04, 06 (NUS CDE / Erik LHeureux, 2023): antique gold-bronze rippling folded louvre veil, flat top tier, 14-fold shallow gold zigzag canopy on 0.8 m dark square columns, wide seating stair, full-height living green wall and high glazed link bridge in the gap, bronze-grey end panels, brick garden path',
    'realism refs sde1-sde3/11, 12, 14 (KartaView, 2023): SDE3 four tiers over recessed dark blue-glass ground floor, dark slate south tower with 3 stacked windows, north end sloped grey wall with staggered windows, open galleries with pink-beige bar rails, exposed white ducts and two-tier gold corner bay',
    'OSM r22059478 and w140079084: outlines',
  ],
  guesses: [
    'east bar of SDE1: gold veil on its outer long side and open galleries to the courtyard',
    'uphill rear faces beyond the courtyard stair gap',
    'window rhythm behind the gold veil',
    'roof equipment and parapet details',
  ],
  grades: [
    { ring: [[-690.9, -91.2], [-676.1, -132.7], [-663, -128], [-677.8, -86.5]], y: 26.3, falloff: 3 },
    { ring: [[-703, -228], [-690, -233], [-664, -178], [-676, -172]], y: Y0 - 0.1, falloff: 5 },
  ],
  paving: [
    [[-664, -99], [-655, -120], [-642, -118], [-650, -94]],
    [[-689.5, -88], [-674, -131.5], [-655, -125], [-664, -86]],
  ],
  build(b: Builder, site: Site) {
    // ---------------------------------------------------------------- SDE3
    const r3 = clean(site.def('w140079084').poly),
      f3 = faces(r3),
      west = f3.reduce((m, f) => (f.n[0] < m.n[0] ? f : m)),
      east = f3.reduce((m, f) => (f.n[0] > m.n[0] ? f : m));
    const body = inset(r3, (f) => (f.is(west) || (f.len > 60 && f.n[0] < 0) ? VEIL : f.len > 60 ? 2 : 0));
    const isW = (a: P2, c: P2) => new Face(a, c).n[0] < -0.8,
      low = 21;
    b.storeys(body, { y0: Y0, floors: 1, floorH: G, base: low }, (a, c) =>
      isW(a, c) ? SHOPFRONT : { ...BEHIND, kind: 'blank', wall: GREY },
    );
    b.storeys(body, { y0: L(0), floors: 3, floorH: T }, (a, c, len) =>
      isW(a, c) ? BEHIND : len > 40 ? GALLERY : { ...BEHIND, kind: 'blank', wall: GREY },
    );

    // SDE3 east galleries: slabs, pink-beige bar rails, exposed white overhead ducts (sde1-sde3/12)
    const g = east,
      box = [5.5, 11.5],
      twr = [21, 28];
    for (let k = 0; k <= 3; k++) {
      const y = L(k);
      b.prism(g.rect(0, g.len, -2.1, 0), y - 0.4, y, PALE, { bottom: C.offWhite, collide: k > 0 });
      if (k < 3)
        for (const [a, c] of [
          [box[1], twr[0]],
          [twr[1], g.len],
        ])
          railing(b, g, a, c, y, 'bars', PINK_RAIL);
      if (k > 0) {
        // Exposed white ducts running under the gallery soffit (12)
        g.bar(b, box[1], g.len, y - 1.1, y - 0.72, -1.25, -0.65, C.white, 'near');
        g.bar(b, box[1], g.len, y - 0.95, y - 0.75, -0.6, -0.35, surf('metal', '#cfd2d1'), 'near');
      }
    }
    for (let u = 32; u < g.len; u += 7.6) g.bar(b, u - 0.15, u + 0.15, L(0) - 1.5, ROOF, -0.45, -0.15, C.midGrey);
    b.prism(g.rect(0, g.len, -2.1, 0.5), ROOF, ROOF + 1.7, PALE, { bottom: C.offWhite });

    // SDE3 north end: solid grey wall with sloped top line + projecting 2-tier folded gold corner bay (12)
    b.prism(g.rect(0, 5.5, -2.2, 0.9), 27, TOP + 0.6, GREY);
    const gb = g.sub(box[0], box[1], 2.1);
    b.prism(g.rect(box[0], box[1], -2.1, 1.6), L(1) - 0.4, L(1) - 0.08, GOLD_SHADE, { bottom: SOFFIT });
    for (const f of [gb, new Face(g.at(box[0], 0), gb.a), new Face(gb.b, g.at(box[1], 0))]) veil(b, f, 0, f.len, 1, true);
    b.prism(g.rect(box[0], box[1], -2.1, -1.9), 28, ROOF, GREY);
    const tr = g.rect(twr[0], twr[1], -2, 3.2),
      tn = g.sub(twr[0], twr[1], 3.2);
    tower(b, tr, 26, ROOF + 1.9, GREY, [
      { f: tn, us: [1.8, 5.1], size: 0.6 },
      { f: new Face(g.at(twr[0], 0), g.at(twr[0], 3.2)), us: [1.6], size: 0.55 },
    ]);

    // SDE3 south end dark blue-grey corner tower with 3 stacked square windows (14)
    const wt = west.rect(8, 24, -7, 1.2);
    tower(b, wt, low, TOP + 1.2, SLATE, [{ f: west.sub(8, 24, 1.2), us: [13.2], size: 1.55 }]);
    veil(b, west, 24, west.len, 0, true);
    veil(b, west, 0, 8, 0, true);
    b.prism(west.rect(west.len - 0.35, west.len, -VEIL, 0.14), low, TOP, BRONZE_PANEL);
    // Planter wall, shrubs and mature rain trees tight against SDE3 west (11, 14)
    b.prism(west.rect(26, west.len - 2, 2.2, 2.5), low, Y0 + 0.45, C.concrete, { reach: 'mid' });
    b.planting(west.rect(26, west.len - 2, 2.6, 5.2), { size: 0.9, density: 1.8 });
    for (const u of [34, 54, 76]) {
      const p = west.at(u, 4.2);
      b.tree({ x: p[0], z: p[1], y: site.ground(p[0], p[1]), radius: 4.5, species: 'raintree' });
    }
    b.roof(inset(r3, (f) => (f.len > 60 && f.n[0] < 0 ? VEIL : 0.1)), ROOF + 0.1, 0, C.deck, GREY);
    b.roofPlant(offset(r3, -4), ROOF + 0.1, C.greyLouvre);

    // ---------------------------------------------------------------- SDE1, west bar
    const r1 = clean(site.def('r22059478_1').poly),
      f1 = faces(r1),
      w1 = f1.filter((f) => f.len > 60 && f.n[0] < 0)[0],
      e1 = f1.filter((f) => f.len > 60 && f.n[0] > 0)[0];
    const across = (u: number): P2 => {
      const p = w1.at(u),
        k = ((e1.a[0] - p[0]) * e1.n[0] + (e1.a[1] - p[1]) * e1.n[1]) / -(w1.n[0] * e1.n[0] + w1.n[1] * e1.n[1]);
      return w1.at(u, -k);
    };
    const S1 = 26.6,
      N0 = 33.5,
      N1 = 56;
    const notch: P2 = [-676.2, -72];
    const parts: { ring: P2[]; u: [number, number]; from: number }[] = [
      { ring: clean([w1.at(N0), w1.at(N1), across(N1), across(N0)]), u: [N0, N1], from: 1 },
      { ring: clean([w1.at(N1), w1.b, r1[13], r1[14], across(N1)]), u: [N1, w1.len], from: 0 },
      {
        ring: clean([w1.at(0), w1.at(S1), across(S1), r1[0], r1[1], r1[2], r1[3], r1[4], r1[5], notch, r1[10]]),
        u: [0, S1],
        from: 1,
      },
    ];
    const onWest = (f: Face) => Math.abs((f.a[0] - w1.a[0]) * w1.n[0] + (f.a[1] - w1.a[1]) * w1.n[1]) < 0.3 && f.len > 10 && f.n[0] < -0.8,
      onEast = (f: Face) => f.n[0] > 0.8 && f.len > 12;

    for (const part of parts) {
      const inner = inset(part.ring, (f) => (onWest(f) ? VEIL : onEast(f) ? 1.6 : 0.02)),
        ground = inset(part.ring, (f) => (onWest(f) ? (part.from ? 7.2 : 4.2) : onEast(f) ? 1.6 : 1.2));
      // Tall open porch behind dark 0.8 m square columns and blue-tinted ground hall glass (01, 04, 06)
      b.storeys(ground, { y0: 26.35, floors: 1, floorH: L(0) + (part.from ? T : 0) - 26.35, base: 22 }, SHOPFRONT);
      b.storeys(inner, { y0: L(part.from), floors: 3 - part.from, floorH: T }, (a, c, len) => {
        const n = new Face(a, c).n;
        return n[0] < -0.8 ? BEHIND : n[0] > 0.8 ? GALLERY : len < 15 ? { ...BEHIND, wall: BRONZE_PANEL } : { ...BEHIND, kind: 'blank', wall: BRONZE_PANEL };
      });
      b.prism(part.ring, L(part.from) - 0.42, L(part.from) - 0.06, GOLD_SHADE, { bottom: SOFFIT });
      b.prism(part.ring, ROOF - 0.3, ROOF + 0.1, PALE, { top: C.deck });
      b.roofPlant(offset(inner, -3), ROOF + 0.1, C.greyLouvre);
      veil(b, w1, part.u[0], part.u[1], part.from, true);
      for (const f of faces(part.ring).filter(onEast)) {
        for (let k = part.from; k < 3; k++) {
          b.prism(f.rect(0, f.len, -1.7, 0), L(k) - 0.35, L(k), PALE, { bottom: C.offWhite });
          railing(b, f, 0.1, f.len - 0.1, L(k), 'bars', PINK_RAIL);
        }
        b.prism(f.rect(0, f.len, -1.7, 0.2), ROOF - 0.3, ROOF + 1.2, PALE);
      }
      // Dark 0.8 m square porch columns under the deep bronze overhang (04, 06)
      for (let u = part.u[0] + 1.4; u < part.u[1] - 0.5; u += 5.1) {
        w1.bar(b, u - 0.38, u + 0.38, 22, L(part.from) - 0.35, -2.1, -1.34, PORCH_COL, 'mid');
      }
    }

    // End walls of the gap: smooth gold-bronze outer return + dark bronze-grey metal inner wall + FULL-HEIGHT living green wall (01, 04, 05)
    for (const [u, dir] of [
      [S1, 1],
      [N0, -1],
    ]) {
      const f = dir > 0 ? new Face(w1.at(u, 0), across(u)) : new Face(across(u), w1.at(u, 0)),
        y0 = L(1);
      const s = dir > 0 ? 0 : f.len - 3.6;
      f.bar(b, s, s + 3.6, y0 - 0.42, TOP, -0.05, 0.14, GOLD, 'always');
      // Subtle panel joints on the smooth gold return
      for (let k = 1; k <= 3; k++) f.bar(b, s, s + 3.6, L(k) - 0.03, L(k) + 0.03, 0.14, 0.16, GOLD_DEEP, 'near');
      f.bar(b, dir > 0 ? 3.6 : 0, dir > 0 ? f.len : f.len - 3.6, y0 - 0.42, ROOF + 1.2, -0.05, 0.06, BRONZE_PANEL, 'always');
      // Dense full-height multi-tone living green wall on the south/right flank of the gap (01, 04, 06)
      if (dir > 0) {
        f.bar(b, 5.2, f.len - 0.5, 26.5, TOP - 0.2, 0.06, 0.48, GREEN_DARK, 'far');
        const cols = 10,
          rows = 8,
          cw = (f.len - 6.0) / cols,
          rh = (TOP - 27.0) / rows;
        const greens = [GREEN_DARK, GREEN_MID, GREEN_LIGHT];
        for (let ci = 0; ci < cols; ci++)
          for (let ri = 0; ri < rows; ri++) {
            const q = hash(ci, ri, 41);
            f.bar(b, 5.3 + ci * cw, 5.3 + (ci + 0.92) * cw, 26.8 + ri * rh, 26.8 + (ri + 0.92) * rh, 0.44, 0.56 + 0.24 * q, greens[Math.floor(q * 3) % 3], 'mid');
          }
      }
    }

    // Gap between halves: monumental stone-tread seating stair + narrow hill stair + high glazed-louvre link bridge (01, 05, 06)
    const mid = (S1 + N0) / 2,
      sy = 26.4,
      cy = Math.max(site.ground(...across(mid)), 30.2);
    b.prism(clean([w1.at(S1), w1.at(N0), w1.at(N0, -12.5), w1.at(S1, -12.5)]), 24, sy, PAVING);
    // Wide seating stair on the left (north) under the overhang + narrow planted-flank stair on the right
    b.stairs(w1.at(N0 + 3.2, -3.2), w1.at(N0 + 3.2, -13.0), 5.6, sy, sy + 3.4, PAVING);
    b.stairs(w1.at(mid, -12.5), w1.at(mid, -21.5), N0 - S1 - 1.0, sy, cy, PAVING);
    b.prism(clean([w1.at(S1, -21.5), w1.at(N0, -21.5), across(N0), across(S1)]), 24, cy, PAVING);
    b.planting(clean([w1.at(S1 + 0.5, -5.5), w1.at(mid - 0.5, -5.5), w1.at(mid - 0.5, -13), w1.at(S1 + 0.5, -13)]), { y: sy + 0.1, size: 1.1, density: 2.0 });
    // High glazed-louvre link bridge spanning across the back of the gap (01, 04)
    const bridgeF = new Face(w1.at(S1, -17.5), w1.at(N0, -17.5));
    b.prism(bridgeF.rect(0, bridgeF.len, -3.6, 0), L(2) - 0.35, L(2), GOLD_SHADE, { bottom: SOFFIT, top: PAVING });
    b.prism(bridgeF.rect(0, bridgeF.len, -3.6, 0), ROOF, ROOF + 0.35, GOLD_LEDGE, { bottom: SOFFIT, top: C.deck, collide: false });
    b.glazing([bridgeF.at(0, -0.1), bridgeF.at(bridgeF.len, -0.1)], {
      y0: L(2),
      y1: ROOF,
      bay: 1.2,
      glass: surf('glass', '#5f7e8a'),
      mullion: { width: 0.06, depth: 0.08, surface: GOLD },
    });

    // Thin gold zigzag drop-off canopy: ~40 m long, 14 crisp shallow folds (0.5 m rise, ~2.85 m pitch), 0.3 m edge (01, 04, 06)
    const z = w1.sub(10, 50, 1.4),
      folds = 14,
      fw = z.len / folds,
      rise = 0.48,
      cyo = 30.15;
    for (let i = 0; i < folds; i++) {
      const u = i * fw,
        m = u + fw / 2;
      for (const [a, c, ya, yc] of [
        [u, m, 0, rise],
        [m, u + fw, rise, 0],
      ] as const) {
        const P = (q: number, o: number, y: number) => z.p(q, cyo + y, o);
        const l = Math.hypot(fw / 2, rise),
          up = (ya - yc) / l,
          N = [z.t[0] * up, fw / 2 / l, z.t[1] * up] as const;
        b.face([P(a, -3.4, ya + 0.28), P(c, -3.4, yc + 0.28), P(c, 2.7, yc + 0.28), P(a, 2.7, ya + 0.28)], N, GOLD_LEDGE, 'far');
        b.face([P(a, -3.4, ya), P(c, -3.4, yc), P(c, 2.7, yc), P(a, 2.7, ya)], [-N[0], -N[1], -N[2]], SOFFIT, 'far');
        b.face([P(a, 2.7, ya), P(c, 2.7, yc), P(c, 2.7, yc + 0.28), P(a, 2.7, ya + 0.28)], [z.n[0], 0, z.n[1]], GOLD_LEDGE, 'far');
      }
      if (i % 3 === 1) z.bar(b, u + 0.1, u + 0.72, 25, cyo + 0.08, 0.3, 0.92, PORCH_COL, 'mid');
    }
    // Yellow-banded stainless bollards lined along the drop-off kerb (01, 06)
    for (let u = 1.2; u < z.len - 1; u += 2.2) {
      const p = z.at(u, 1.55);
      b.column(p[0], p[1], 0.065, 26.2, 27.15, C.steel, 'near');
      b.column(p[0], p[1], 0.072, 26.95, 27.05, surf('paint', '#e5b126'), 'near');
    }

    // Mature rain trees and brick garden path beside SDE1 west (02, 04)
    for (const u of [5, 19, 59, 71]) {
      const p = w1.at(u, 4.6);
      b.tree({ x: p[0], z: p[1], y: site.ground(p[0], p[1]), radius: 4.8, species: 'raintree' });
    }
    b.prism(w1.rect(52, w1.len - 1, 5.2, 7.6), 24.0, 26.15, BRICK_PATH, { reach: 'mid', collide: false, occlude: false });
    b.planting(w1.rect(52, w1.len - 2, 1.4, 4.8), { size: 0.9, density: 1.8 });

    // Curved south-west corner drum, one storey lower: terracotta bands round blue glass
    const drum = clean([r1[5], r1[6], r1[7], r1[8], r1[9], r1[10], notch]);
    b.storeys(
      drum,
      { y0: Y0 + 0.6, floors: 3, floorH: 4.1, parapet: 0.9, base: 20 },
      {
        kind: 'ribbon',
        wall: TERRA,
        glass: surf('glass', '#4d7f97'),
        bay: 1.4,
        sill: 1.1,
        head: 3,
        reveal: 0.12,
        mullion: { width: 0.06, depth: 0.05, surface: C.steel },
        endPier: 0.05,
      },
    );
    b.roof(drum, Y0 + 0.6 + 12.3, 0.9, C.deck, TERRA);

    // ---------------------------------------------------------------- SDE1, east bar
    const r0 = clean(site.def('r22059478_0').poly),
      f0 = faces(r0),
      e0 = f0.filter((f) => f.len > 60 && f.n[0] > 0)[0];
    galleryBlock(b, r0, {
      y0: L(0),
      floors: 3,
      floorH: T,
      depth: (f) => (f.len > 60 ? (f.n[0] > 0 ? VEIL : 1.8) : 0.05),
      band: PALE,
      bandH: 0.5,
      base: 22,
      recipe: (a, c, len) => (len < 40 ? { ...BEHIND, wall: BRONZE_PANEL } : new Face(a, c).n[0] > 0 ? BEHIND : GALLERY),
      columns: { every: 7.6, size: 0.35, surface: PORCH_COL },
    });
    for (const f of f0.filter((q) => q.len > 60 && q.n[0] < 0)) {
      for (let k = 1; k < 3; k++) railing(b, f, 0.1, f.len - 0.1, L(k) + 0.1, 'bars', PINK_RAIL);
      b.prism(f.rect(0, f.len, -1.8, 0.1), ROOF, ROOF + 1.2, PALE);
    }
    veil(b, e0, 1, e0.len - 1, 0, false);
    for (const f of f0.filter((q) => q.len < 40)) f.bar(b, 0, f.len, ROOF, TOP - 0.6, -0.25, 0, BRONZE_PANEL, 'always');
    b.roofPlant(offset(r0, -5), ROOF + 0.1, C.greyLouvre);
    b.planting(e1.rect(26, 60, 2.5, 5), { size: 0.9 });
  },
});
