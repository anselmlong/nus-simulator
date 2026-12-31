import { clean, defineBuilding, surf, type Builder, type P3, type Site } from '../../bake/builder.ts';
import { C, Face, facing, faces, inset, pipes, railing, tube } from './kit.ts';

const SHEET = surf('louvre', '#c9cbd2'),
  WHITE = surf('render', '#dddfe0'),
  TERRACOTTA = surf('louvre', '#b4714e'),
  BROWN_SHEET = surf('louvre', '#7d6152'),
  PINK_RAIL = surf('metal', '#b98f88'),
  TRUSS = surf('metal', '#c9cdd0'),
  GREY = surf('render', '#5f6870'),
  SLAB = surf('concrete', '#a9adae'),
  BRICK = surf('brick', '#8e4636'),
  BLOCK = surf('glass', '#a9bcb8'),
  GREEN = surf('metal', '#2f5a48'),
  RED_BOX = surf('paint', '#b3272d');

export default defineBuilding({
  id: 'cde-ew1',
  replaces: ['w54619717', 'w624224897'],
  sources: [
    'realism refs e1-e1a-ew1/01, 03 (KartaView, 2023): EW1 lane-facing side (east) in white painted concrete, two storeys, big grey-framed dark windows, deep overhanging concrete gutter with brackets, exposed horizontal conduits and entry steps with steel rails',
    'realism refs e1-e1a-ew1/07: EW1 north-west end with black EW1 letters, ribbed white sheet, terracotta fascia on white roof truss, open 5x5 m Structural Engineering Laboratory bay, concrete test beams and NO PARKING stands',
    'realism refs e1-e1a-ew1/08, 11: EW1 east/south-east side facing Techno Edge with 2.5 m terracotta-orange ribbed roof fascia over 2 m brown ribbed sheet band, lower corrugated white lean-to roof with dusty-pink steel rail',
    'realism refs e1-e1a-ew1/09, 10: EW1A single-storey sloping concrete slab roof with deep white soffit, dark grey piers, red-brown brick infill, glass-block windows, outside concrete stair with green rails, two red fire hose boxes and overhead red fire pipe, taller pale-grey ribbed sheet box with dark green roof edge behind',
    'OSM w54619717, w624224897: outlines',
  ],
  guesses: [
    'EW1 eaves height at 41.3 m scaled from the laboratory doors',
    'EW1 south end away from the lane',
    'EW1A north end',
    'laboratory interior behind the open north-west bay',
  ],
  build(b: Builder, site: Site) {
    const r = clean(site.def('w54619717').poly),
      fs = faces(r),
      EAVE = 41.3,
      TOP = 43.8,
      west = fs.reduce((m, f) => (f.n[0] < 0 && f.len > m.len ? f : m), new Face([0, 0], [0.1, 0]));
    b.prism(r, 28, EAVE + 0.2, WHITE);

    // Deep roof overhang with 2.5 m terracotta-orange ribbed fascia on the west, north, and south-east bays (07, 11)
    const eaves = inset(r, (f) => (facing(f.n, 245) || (facing(f.n, 335) && f.len > 20) ? -2.4 : -1.3));
    b.prism(eaves, EAVE + 0.3, TOP, WHITE, { bottom: surf('metal', '#8b9296'), top: surf('metal', '#9aa0a3'), collide: false });
    for (const f of faces(eaves)) {
      if (facing(f.n, 245) || facing(f.n, 335)) f.panel(b, 0, f.len, EAVE + 0.3, TOP, 0.03, TERRACOTTA, 'always');
    }

    const truss = (f: Face, every: number) => {
      const n = Math.max(1, Math.round(f.len / every));
      for (let i = 0; i <= n; i++) {
        const u = (f.len * i) / n;
        tube(b, f.p(u, EAVE - 1.7, 0.1), f.p(u, EAVE + 0.2, 2.2), 0.06, TRUSS, 'near');
        if (i < n) {
          tube(b, f.p(u, EAVE + 0.2, 2.1), f.p(u + f.len / n / 2, EAVE - 0.5, 1.05), 0.045, TRUSS, 'near');
          tube(b, f.p(u + f.len / n / 2, EAVE - 0.5, 1.05), f.p(u + f.len / n, EAVE + 0.2, 2.1), 0.045, TRUSS, 'near');
        }
      }
      tube(b, f.p(0, EAVE - 0.5, 1.05), f.p(f.len, EAVE - 0.5, 1.05), 0.05, TRUSS, 'near');
    };
    const ground = (f: Face, u: number, o = 0.6) => {
        const p = f.at(u, o);
        return site.ground(p[0], p[1]);
      },
      strip = (f: Face, u0: number, u1: number, y0: number, y1: number) => {
        f.panel(b, u0, u1, y0, y1, 0.04, C.darkGlass, 'far');
        const n = Math.max(2, Math.round((u1 - u0) / 1.2));
        for (let i = 0; i <= n; i++) f.bar(b, u0 + ((u1 - u0) * i) / n - 0.03, u0 + ((u1 - u0) * i) / n + 0.03, y0, y1, 0.04, 0.1, C.rail, 'near');
        for (const y of [y0, (y0 + y1) / 2, y1 - 0.05]) f.bar(b, u0, u1, y, y + 0.05, 0.04, 0.1, C.rail, 'near');
      };

    // West side (Engineering Drive 1 / SDE3 side): ribbed white sheet above, strip windows, shutters & open 5x5 m Structural Lab bay (07)
    const BAY = west.len / 12;
    for (let i = 0; i < 12; i++) {
      const u0 = i * BAY + 0.35,
        u1 = (i + 1) * BAY - 0.35,
        g = ground(west, (u0 + u1) / 2);
      const kind = i === 10 ? 'lab' : i === 1 || i === 6 ? 'shutter' : i === 2 || i === 3 ? 'plain' : 'strip';
      if (kind !== 'plain') west.bar(b, u0, u1, kind === 'lab' ? g + 5.6 : g + 3.9, EAVE, 0, 0.1, SHEET, 'far');
      if (kind === 'strip') strip(west, u0 + 0.2, u1 - 0.2, g + 1.4, g + 3.7);
      if (kind === 'shutter') {
        west.panel(b, u0 + 1.2, u1 - 1.2, g - 0.3, g + 3.7, 0.05, surf('louvre', '#b3b6b5'), 'far');
        west.bar(b, u0, u1, g + 3.7, g + 3.95, 0, 0.25, WHITE, 'mid');
      }
      if (kind === 'lab') {
        west.panel(b, u0 + 0.9, u1, g - 0.4, g + 5.4, 0.04, surf('interior', '#2b2c2e'), 'always');
        west.bar(b, u1 - 0.9, u1, g - 0.4, g + 5.4, 0.05, 0.12, C.greyLouvre, 'mid');
        west.text(b, 'STRUCTURAL ENGINEERING LABORATORY', west.len - u1 + 2.2, g + 5.75, 0.22, C.sign, { out: 0.13, reach: 'near' });
      }
    }
    for (let i = 0; i <= 12; i++) {
      const u = Math.min(west.len - 0.35, Math.max(0.35, i * BAY));
      west.bar(b, u - 0.3, u + 0.3, 28, EAVE + 0.3, 0, 0.35, WHITE, 'mid');
      pipes(b, west, [u + 0.5], 28, EAVE + 0.4, 0.1, 0.12, C.steel);
    }
    truss(west, 4.8);
    west.text(b, 'EW1', 1.2, EAVE - 1.9, 1.05, C.sign, { out: 0.14, reach: 'far', depth: 0.12 });

    const north = fs.find((f) => facing(f.n, 335, 5) && f.len > 20)!;
    north.bar(b, 0.4, north.len - 0.4, 36.5, EAVE, 0, 0.1, SHEET, 'far');
    for (let u = 1; u < north.len - 6; u += 7) {
      const g = ground(north, u + 3);
      if (g < 34) strip(north, u, u + 5.8, g + 1.2, Math.min(36.3, g + 3.4));
    }
    truss(north, 4.8);

    // East side facing the E1 service lane (01, 03) AND the south-east face facing Techno Edge (11)
    for (const f of fs.filter((q) => facing(q.n, 65, 20) && q.len > 12)) {
      // South-east wing (len ~30 m facing Techno Edge roundabout, 11): terracotta fascia over 2 m brown ribbed sheet + corrugated white lean-to + dusty-pink rail
      if (f.len > 25 && f.len < 40) {
        f.bar(b, 0, f.len, EAVE + 0.3, TOP, 0.02, 0.14, TERRACOTTA, 'always');
        f.bar(b, 0, f.len, EAVE - 2.0, EAVE + 0.3, 0.02, 0.1, BROWN_SHEET, 'far');
        // Lower corrugated white lean-to roof sloping down toward the road + dusty-pink rail on top (11)
        const ly = EAVE - 2.1;
        b.face(
          [f.p(0, ly, 0.1), f.p(f.len, ly, 0.1), f.p(f.len, ly - 1.5, 3.6), f.p(0, ly - 1.5, 3.6)],
          [f.n[0] * 0.38, 0.92, f.n[1] * 0.38],
          SHEET,
          'mid',
        );
        railing(b, f, 0.2, f.len - 0.2, ly + 0.05, 'rails', PINK_RAIL, 0.25);
        continue;
      }

      // Main east lane face opposite E1 (01, 03): white painted concrete, 2 storeys, big grey-framed dark windows, deep gutter with brackets & conduits
      const n = Math.round(f.len / 7.2),
        w = f.len / n;
      // Continuous deep concrete gutter band + horizontal white service conduits along mid-band (01)
      f.bar(b, 0, f.len, EAVE - 0.3, EAVE + 0.35, 0, 1.35, WHITE, 'far');
      f.bar(b, 0, f.len, EAVE - 3.6, EAVE - 3.45, 0.02, 0.2, WHITE, 'near');
      f.bar(b, 0, f.len, EAVE - 3.85, EAVE - 3.74, 0.02, 0.16, C.steel, 'near');
      for (let i = 0; i <= n; i++) {
        const u = Math.min(f.len - 0.3, Math.max(0.3, i * w));
        f.bar(b, u - 0.24, u + 0.24, 30, EAVE + 0.3, 0, 0.3, WHITE, 'mid');
        // Deep concrete gutter corbel bracket (01)
        f.bar(b, u - 0.16, u + 0.16, EAVE - 0.95, EAVE - 0.25, 0.25, 1.25, WHITE, 'mid');
        pipes(b, f, [u + 0.45], 32, EAVE - 0.2, 0.08, 0.11, WHITE);
        if (i === n) continue;
        const g = Math.max(ground(f, i * w + 0.5), ground(f, i * w + w - 0.5));
        if (EAVE - g > 4.6) strip(f, i * w + 0.45, i * w + w - 0.45, g + 0.95, g + 2.65);
        strip(f, i * w + 0.45, i * w + w - 0.45, EAVE - 2.65, EAVE - 0.95);
      }
    }

    const south = fs.find((f) => facing(f.n, 155, 8) && f.len > 20)!,
      sg = ground(south, 14);
    south.panel(b, 11, 17, sg - 0.3, sg + 3.6, 0.05, C.shutter);
    strip(south, 2, 9, sg + 1.4, sg + 2.8);
    strip(south, 19, 27, sg + 1.4, sg + 2.8);

    // ---- EW1A: single-storey sloping concrete slab roof with wide white soffit, dark grey piers, brick infill & glass blocks (09, 10)
    const a = clean(site.def('w624224897').poly),
      fa = faces(a),
      w = fa.find((f) => facing(f.n, 271, 10))!,
      e = fa.find((f) => facing(f.n, 91, 10))!,
      W0 = 31.8,
      E0 = 36.8;
    const across = (p: readonly number[]) => ((p[0] - w.a[0]) * -w.n[0] + (p[1] - w.a[1]) * -w.n[1]) / 20,
      roofY = (p: readonly number[]) => W0 + (E0 - W0) * across(p);
    b.prism(a, 24, W0 - 0.1, GREY);
    const big = inset(a, (f) => (f.is(w) ? -2.2 : f.is(e) ? -0.6 : -1.8));
    const up = (p: readonly number[], d: number): P3 => [p[0], roofY(p) + d, p[1]];
    for (const f of faces(a)) {
      b.face([[f.a[0], W0 - 0.2, f.a[1]], [f.b[0], W0 - 0.2, f.b[1]], up(f.b, 0), up(f.a, 0)], [f.n[0], 0, f.n[1]], f.is(e) ? SHEET : GREY);
      b.barrier([f.a, f.b], 24, 36);
    }
    b.face(big.map((p) => up(p, 0.95)), [-0.24, 0.97, 0], surf('membrane', '#8d918f'));
    b.face(big.map((p) => up(p, 0)), [0.24, -0.97, 0], WHITE);
    for (const f of faces(big)) b.face([up(f.a, 0), up(f.b, 0), up(f.b, 0.95), up(f.a, 0.95)], [f.n[0], 0, f.n[1]], f.n[0] > 0.8 ? GREEN : SLAB);

    const s = fa.find((f) => facing(f.n, 181, 10))!,
      n = fa.find((f) => facing(f.n, 1, 10))!;
    for (const [f, k] of [
      [w, 9],
      [s, 4],
      [n, 4],
    ] as const) {
      const step = (f === w ? f.len : 12) / k,
        from = f === s ? f.len - 12 : 0;
      for (let i = 0; i <= k; i++) {
        const u = from + Math.min(from + step * k - 0.3 - from, Math.max(0.3, i * step)),
          p = f.at(u);
        f.bar(b, u - 0.28, u + 0.28, 24, roofY(p) + 0.1, 0, 0.44, GREY, 'far');
        if (i === k) continue;
        const u0 = from + i * step + 0.55,
          u1 = from + (i + 1) * step - 0.35,
          glass = f === w ? i === 0 || i === 1 : i === k - 1;
        const g = ground(f, (u0 + u1) / 2),
          roof = Math.min(roofY(f.at(u0)), roofY(f.at(u1)));
        f.panel(b, u0, u1, g - 0.5, g + 1.2, 0.03, BRICK, 'far');
        if (glass) f.panel(b, u0 + 0.3, u1 - 0.3, g + 1.75, roof - 0.35, 0.03, BLOCK, 'far');
        else f.panel(b, u0, u1, g + 1.3, roof - 0.45, 0.03, BRICK, 'far');
      }
    }
    // Outside concrete stair with green rails, two red hose boxes & overhead red fire pipe (09)
    const wg = ground(w, 9, 1),
      deck = wg + 1.9;
    b.prism(w.rect(12.6, 22, 0.44, 1.85), deck - 0.2, deck, C.concrete, { bottom: C.concrete });
    b.stairs(w.at(8.6, 1.1), w.at(12.6, 1.1), 1.3, ground(w, 8.6, 1.1), deck, C.concrete);
    railing(b, w.sub(12.8, 22, 1.85), 0, 9.2, deck, 'rails', GREEN);
    w.panel(b, 14, 16, deck, deck + 2.1, 0.06, C.offWhite);
    for (const u of [5.3, 12]) w.bar(b, u - 0.35, u + 0.35, wg + 0.6, wg + 1.9, 0.44, 0.68, RED_BOX, 'mid');
    w.bar(b, 1, 20, W0 - 0.5, W0 - 0.42, 0.44, 0.54, RED_BOX, 'near');
    s.panel(b, 0.8, 6.4, ground(s, 3) - 0.3, ground(s, 3) + 4.6, 0.05, C.shutter, 'far');
    for (let u = 0; u < e.len; u += 2.8) e.bar(b, u, u + 0.04, 26, E0, 0, 0.03, C.rail, 'near');
    e.bar(b, 0, e.len, E0 - 1.9, E0, 0.02, 0.09, surf('louvre', '#a9b0b3'), 'mid');
  },
});
