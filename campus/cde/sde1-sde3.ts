import { clean, defineBuilding, offset, surf, type Builder, type FacadeRecipe, type P2, type Site } from '../../bake/builder.ts';
import { C, Face, blades, faces, galleryBlock, inset, railing, tube } from './kit.ts';

/** SDE1 and SDE3 share one floor datum: the gold tiers run level round the crank between them (sde1-02). */
const Y0 = 24.5,
  G = 4.1,
  T = 3.7,
  ROOF = Y0 + G + 3 * T,
  TOP = ROOF + 2.6,
  VEIL = 2.4;
const L = (k: number) => Y0 + G + k * T;
const SLATE = surf('render', '#565e68'),
  GREY = surf('render', '#8f9499'),
  PALE = surf('render', '#b9bcbd'),
  BACK = surf('render', '#474b50'),
  SOFFIT = surf('render', '#8a7a60'),
  TERRA = surf('render', '#b58c70');
const BEHIND: FacadeRecipe = {
  kind: 'ribbon',
  wall: BACK,
  glass: surf('glass', '#3f5f73'),
  bay: 1.9,
  sill: 0.9,
  head: 2.9,
  reveal: 0.1,
  mullion: { width: 0.07, depth: 0.08, surface: C.dark },
};
const SHOPFRONT: FacadeRecipe = {
  ...BEHIND,
  wall: surf('render', '#39424d'),
  glass: surf('glass', '#3b6272'),
  bay: 2.6,
  sill: 0.15,
  head: 3.4,
};
const GALLERY: FacadeRecipe = { ...BEHIND, wall: surf('render', '#6f757a'), sill: 1, head: 2.7 };

/** The veil: ledges between tiers, and in every bay a pair of louvred leaves folded inwards at the middle. */
function veil(b: Builder, f: Face, u0: number, u1: number, from: number) {
  const n = Math.max(1, Math.round((u1 - u0) / 3.8)),
    bw = (u1 - u0) / n;
  for (let k = from; k <= 3; k++) {
    const y = k === 3 ? ROOF : L(k),
      y1 = k === 3 ? TOP : L(k + 1);
    f.bar(b, u0, u1, y - 0.12, y + 0.12, -VEIL, 0.12, C.gold, 'always');
    for (let i = 0; i <= n; i++) f.bar(b, u0 + i * bw - 0.05, u0 + i * bw + 0.05, y, y1, -0.35, 0.02, C.gold, 'mid');
    for (let i = 0; i < n; i++) {
      const a = u0 + i * bw + bw * 0.12,
        e = u0 + (i + 1) * bw - bw * 0.12,
        m = (a + e) / 2;
      if (k === 3) {
        blades(b, f.at(u0 + i * bw + 0.05, -0.15), f.at(u0 + (i + 1) * bw - 0.05, -0.15), y + 0.15, y1 - 0.1, {
          step: 0.2,
          depth: 0.07,
          surface: C.gold,
          far: C.goldLouvre,
        });
        continue;
      }
      const o = -0.05,
        d = -0.85;
      for (const [p, q] of [
        [f.at(a, o), f.at(m, d)],
        [f.at(m, d), f.at(e, o)],
      ])
        blades(b, p, q, y + 0.45, y1 - 0.2, { step: 0.17, depth: 0.06, surface: C.gold, far: C.goldLouvre, tilt: 0.6 });
      for (const u of [a, e]) {
        f.bar(b, u - 0.04, u + 0.04, y, y1, -0.1, 0, C.gold, 'near');
        tube(b, f.p(u, y + 0.15, o), f.p(m, y + 0.62, d), 0.035, C.gold, 'near');
      }
      f.bar(b, m - 0.03, m + 0.03, y, y1, d - 0.03, d + 0.03, C.goldDark, 'near');
    }
  }
  f.bar(b, u0, u1, TOP - 0.1, TOP + 0.08, -0.4, 0.1, C.gold, 'always');
  b.barrier([f.at(u0), f.at(u1)], from === 3 ? ROOF : L(from), TOP);
}

/** Dark stair tower with a column of square louvred windows. */
function tower(b: Builder, ring: P2[], low: number, top: number, s: typeof SLATE, windows: { f: Face; us: number[]; size: number }[]) {
  b.prism(ring, low, top, s, { top: C.deck });
  for (const w of windows)
    for (const u of w.us)
      for (let k = 0; k < 4; k++) {
        const y = L(k) - 1.6 + (u === w.us[0] ? 0 : 1.4);
        w.f.panel(b, u - w.size / 2, u + w.size / 2, y, y + w.size * 1.3, 0.03, C.darkGlass, 'mid');
        w.f.bar(b, u - w.size / 2, u + w.size / 2, y, y + w.size * 0.45, 0.03, 0.08, C.greyLouvre, 'near');
      }
}

export default defineBuilding({
  id: 'cde-sde1-sde3',
  replaces: ['r22059478_0', 'r22059478_1', 'w140079084'],
  sources: [
    '.audit/dossiers/cde/sde3-01.jpg: SDE3 west face, three folded louvre tiers over a recessed ground floor, louvred parapet, slate stair tower with square windows',
    '.audit/dossiers/cde/sde3-02.jpg: SDE3 north end, projecting two-tier gold box, bar-railed balconies, grey towers with slit windows',
    '.audit/dossiers/cde/sde3-03.jpg: SDE3 east side, grey roof parapet over planted galleries',
    '.audit/dossiers/cde/sde1-01.jpg: SDE1 drop-off, the gap between the halves, zigzag canopy, green wall, stairs to the courtyard, gold end panels',
    '.audit/dossiers/cde/sde1-02.jpg: the veil cranking from SDE1 into SDE3; sde4-03.jpg: curved terracotta-coloured corner with a glass strip, one storey lower',
    'Society of Facade Engineering, The Deep Veil: added envelope up to 7 m deep, 2015 to 2023 refit',
    'OSM r22059478 and w140079084: outlines; OSM levels 4 for SDE3',
  ],
  guesses: [
    'east bar of SDE1: veil on its outer long side and galleries to the courtyard',
    'south end of SDE1 in plain grey with ribbon windows',
    'window rhythm behind the veil',
    'roof equipment',
  ],
  grades: [
    // the drop-off and the open ground floor are level with the loop road; the courtyard is a storey up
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
    // east galleries: slabs, beige bar rails, pipe runs, heavy grey roof edge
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
          railing(b, g, a, c, y, 'bars', surf('metal', '#b39c7b'));
      if (k > 0) g.bar(b, box[1], g.len, y - 1.05, y - 0.75, -0.75, -0.4, surf('metal', '#cfd2d1'), 'near');
    }
    for (let u = 32; u < g.len; u += 7.6) g.bar(b, u - 0.15, u + 0.15, L(0) - 1.5, ROOF, -0.45, -0.15, C.midGrey);
    b.prism(g.rect(0, g.len, -2.1, 0.5), ROOF, ROOF + 1.7, PALE, { bottom: C.offWhite });
    // solid north end wall, then the gold box standing out over an open corner
    b.prism(g.rect(0, 5.5, -2.2, 0.9), 27, TOP + 0.6, GREY);
    const gb = g.sub(box[0], box[1], 2.1);
    b.prism(g.rect(box[0], box[1], -2.1, 1.6), L(1) - 0.4, L(1) - 0.1, C.gold, { bottom: SOFFIT });
    for (const f of [gb, new Face(g.at(box[0], 0), gb.a), new Face(gb.b, g.at(box[1], 0))]) veil(b, f, 0, f.len, 1);
    b.prism(g.rect(box[0], box[1], -2.1, -1.9), 28, ROOF, GREY);
    const tr = g.rect(twr[0], twr[1], -2, 3.2),
      tn = g.sub(twr[0], twr[1], 3.2);
    tower(b, tr, 26, ROOF + 1.7, GREY, [
      { f: tn, us: [2, 5], size: 0.55 },
      { f: new Face(g.at(twr[0], 0), g.at(twr[0], 3.2)), us: [1.6], size: 0.5 },
    ]);
    // slate tower at the south end of the west face, standing a little proud of the veil
    const wt = west.rect(8, 24, -7, 1.2);
    tower(b, wt, low, TOP + 1, SLATE, [{ f: west.sub(8, 24, 1.2), us: [13.3], size: 1.5 }]);
    veil(b, west, 24, west.len, 0);
    veil(b, west, 0, 8, 0);
    b.prism(west.rect(west.len - 0.3, west.len, -VEIL, 0.1), low, TOP, GREY);
    // planter wall and low planting along the car park
    b.prism(west.rect(26, west.len - 2, 2.2, 2.5), low, Y0 + 0.45, C.concrete, { reach: 'mid' });
    b.planting(west.rect(26, west.len - 2, 2.6, 5.2), { size: 0.8, density: 1.6 });
    b.roof(inset(r3, (f) => (f.len > 60 && f.n[0] < 0 ? VEIL : 0.1)), ROOF + 0.1, 0, C.deck, GREY);
    b.roofPlant(offset(r3, -4), ROOF + 0.1, C.greyLouvre);

    // ---------------------------------------------------------------- SDE1, west bar
    const r1 = clean(site.def('r22059478_1').poly),
      f1 = faces(r1),
      w1 = f1.filter((f) => f.len > 60 && f.n[0] < 0)[0],
      e1 = f1.filter((f) => f.len > 60 && f.n[0] > 0)[0];
    const across = (u: number): P2 => {
      // the opposite side of the bar, straight across from u on the west face
      const p = w1.at(u),
        k = ((e1.a[0] - p[0]) * e1.n[0] + (e1.a[1] - p[1]) * e1.n[1]) / -(w1.n[0] * e1.n[0] + w1.n[1] * e1.n[1]);
      return w1.at(u, -k);
    };
    const S1 = 26.6,
      N0 = 33.5,
      // north of here the lowest tier comes down to the car park; south of it the drop-off runs under the building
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
        ground = inset(part.ring, (f) => (onWest(f) ? (part.from ? 9 : 4) : onEast(f) ? 1.6 : 1.2));
      // the ground floor stands back behind dark columns
      b.storeys(ground, { y0: 26.35, floors: 1, floorH: L(0) + (part.from ? T : 0) - 26.35, base: 22 }, { ...SHOPFRONT, head: 3.2 });
      b.storeys(inner, { y0: L(part.from), floors: 3 - part.from, floorH: T }, (a, c, len) => {
        const n = new Face(a, c).n;
        return n[0] < -0.8 ? BEHIND : n[0] > 0.8 ? GALLERY : len < 15 ? { ...BEHIND, wall: GREY } : { ...BEHIND, kind: 'blank', wall: GREY };
      });
      b.prism(part.ring, L(part.from) - 0.4, L(part.from) - 0.05, C.goldDark, { bottom: SOFFIT });
      b.prism(part.ring, ROOF - 0.3, ROOF + 0.1, PALE, { top: C.deck });
      b.roofPlant(offset(inner, -3), ROOF + 0.1, C.greyLouvre);
      veil(b, w1, part.u[0], part.u[1], part.from);
      for (const f of faces(part.ring).filter(onEast)) {
        for (let k = part.from; k < 3; k++) {
          b.prism(f.rect(0, f.len, -1.7, 0), L(k) - 0.35, L(k), PALE, { bottom: C.offWhite });
          railing(b, f, 0.1, f.len - 0.1, L(k), 'bars', surf('metal', '#b39c7b'));
        }
        b.prism(f.rect(0, f.len, -1.7, 0.2), ROOF - 0.3, ROOF + 1.2, PALE);
      }
      for (let u = part.u[0] + 1; u < part.u[1]; u += 7.6) {
        const f = w1;
        f.bar(b, u - 0.3, u + 0.3, 22, L(part.from) - 0.3, -2.2, -1.2, SLATE, 'mid');
      }
    }
    // gold end panels on both sides of the gap, grey wall behind, and the green wall
    for (const [u, dir] of [
      [S1, 1],
      [N0, -1],
    ]) {
      const f = dir > 0 ? new Face(w1.at(u, 0), across(u)) : new Face(across(u), w1.at(u, 0)),
        y0 = L(1);
      const s = dir > 0 ? 0 : f.len - 4;
      f.bar(b, s, s + 4, y0 - 0.4, TOP, -0.05, 0.12, C.gold, 'always');
      f.bar(b, dir > 0 ? 4 : 0, dir > 0 ? f.len : f.len - 4, y0 - 0.4, ROOF + 1.2, -0.05, 0.05, GREY, 'always');
      if (dir > 0) f.bar(b, 11, f.len - 1, 27, ROOF - 0.5, 0.05, 0.5, C.hedge, 'far');
    }
    // the gap: paved floor and stairs up to the courtyard
    const mid = (S1 + N0) / 2,
      sy = 26.4,
      cy = Math.max(site.ground(...across(mid)), 30);
    b.prism(clean([w1.at(S1), w1.at(N0), w1.at(N0, -13), w1.at(S1, -13)]), 24, sy, C.granite);
    b.stairs(w1.at(mid, -13), w1.at(mid, -21), N0 - S1 - 0.6, sy, cy, C.concrete);
    b.prism(clean([w1.at(S1, -21), w1.at(N0, -21), across(N0), across(S1)]), 24, cy, C.granite);

    // zigzag canopy across the drop-off on slate columns
    const z = w1.sub(12, 52, 1.2),
      folds = 10,
      fw = z.len / folds,
      cyo = 30.1;
    for (let i = 0; i < folds; i++) {
      const u = i * fw,
        m = u + fw / 2;
      for (const [a, c, ya, yc] of [
        [u, m, 0, 0.75],
        [m, u + fw, 0.75, 0],
      ] as const) {
        const P = (q: number, o: number, y: number) => z.p(q, cyo + y, o);
        const l = Math.hypot(fw / 2, 0.75),
          up = (((ya - yc) * 1) / l) as number,
          N = [z.t[0] * up, fw / 2 / l, z.t[1] * up] as const;
        b.face([P(a, -3.4, ya + 0.3), P(c, -3.4, yc + 0.3), P(c, 2.6, yc + 0.3), P(a, 2.6, ya + 0.3)], N, C.gold, 'far');
        b.face([P(a, -3.4, ya), P(c, -3.4, yc), P(c, 2.6, yc), P(a, 2.6, ya)], [-N[0], -N[1], -N[2]], SOFFIT, 'far');
        b.face([P(a, 2.6, ya), P(c, 2.6, yc), P(c, 2.6, yc + 0.3), P(a, 2.6, ya + 0.3)], [z.n[0], 0, z.n[1]], C.gold, 'far');
      }
      if (i % 2 === 0) z.bar(b, u + 0.1, u + 0.5, 25, cyo + 0.1, 0.2, 0.9, SLATE);
    }

    // curved south-west corner, one storey lower: terracotta-coloured bands round a strip of blue glass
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
      recipe: (a, c, len) => (len < 40 ? { ...BEHIND, wall: GREY } : new Face(a, c).n[0] > 0 ? BEHIND : GALLERY),
      columns: { every: 7.6, size: 0.35, surface: SLATE },
    });
    for (const f of f0.filter((q) => q.len > 60 && q.n[0] < 0)) {
      for (let k = 1; k < 3; k++) railing(b, f, 0.1, f.len - 0.1, L(k) + 0.1, 'bars', surf('metal', '#b39c7b'));
      b.prism(f.rect(0, f.len, -1.8, 0.1), ROOF, ROOF + 1.2, PALE);
    }
    veil(b, e0, 1, e0.len - 1, 0);
    for (const f of f0.filter((q) => q.len < 40)) f.bar(b, 0, f.len, ROOF, TOP - 0.6, -0.25, 0, GREY, 'always');
    b.roofPlant(offset(r0, -5), ROOF + 0.1, C.greyLouvre);
    b.planting(e1.rect(26, 60, 2.5, 5), { size: 0.9 });
  },
});
