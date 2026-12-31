import { clean, defineBuilding, offset, surf, type Builder, type P2, type Site } from '../../bake/builder.ts';
import { C, faces, galleryBlock, infill, pipes, railing, stairTower, tube } from './kit.ts';

const CREAM_AGED = surf('render', '#b5aea3'),
  AWNING = surf('louvre', '#c6c9cc'),
  GREEN_GLASS = surf('glass', '#4f6a62'),
  RED_DOOR = surf('render', '#8a2d28'),
  E3A_WALL = surf('render', '#b8bdc2'),
  YELLOW_TRUSS = surf('metal', '#d9ad2b');

export default defineBuilding({
  id: 'cde-e3',
  replaces: ['w139971771', 'w139974054'],
  sources: [
    'realism refs e2-e3-e3a/04, 05 (KartaView, 2023): E3 two-storey north wing in aged cream precast 1.2 m panel grid under continuous green-tinted window strip with dark frames, deep white gutter with corbels, clusters of 2-3 round downpipes per column, corrugated white ground awning, red-brown door and brown louvre double doors, low concrete lane wall with steel rail',
    'realism refs e2-e3-e3a/07: E3 south yard with blank grey hall wall and trees',
    'realism refs e2-e3-e3a/06 (2023): E3A wrapped in renovation netting with the yellow space-frame entrance porch, front concrete steps with steel rails and ramp slab',
    'OSM w139971771, w139974054: outlines',
  ],
  guesses: [
    'E3 main block south and west faces: white slab bands after E1 and E2',
    'E3A facade after its 2023 renovation works (was wrapped in temporary netting in March 2023, so kept neutral light grey)',
    'floor heights',
  ],
  build(b: Builder, site: Site) {
    const r = clean(site.def('w139971771').poly),
      cut: P2 = [-540.9, -329.1];

    // ---- E3 north wing: two storeys in aged cream precast panels on a 1.2 m grid (e2-e3-e3a/04, 05)
    const wing: P2[] = [r[0], r[1], r[2], cut],
      BASE = 33.4,
      TOP = 43.8;
    b.prism(wing, 31, TOP - 1.2, CREAM_AGED);
    b.prism(faces(wing)[1].rect(-1.2, faces(wing)[1].len, -20.2, 1.9), TOP - 1.2, TOP, C.white, { top: C.deck, bottom: C.offWhite, collide: false });

    for (const f of [faces(wing)[1], faces(wing)[0], faces(wing)[3]]) {
      const n = Math.max(2, Math.round(f.len / 7.2)),
        w = f.len / n;
      // Continuous 1.2 m precast panel joint grid across the upper storey (04)
      for (let u = 1.2; u < f.len - 0.3; u += 1.2) {
        f.bar(b, u - 0.015, u + 0.015, BASE + 4.1, TOP - 1.2, 0, 0.016, C.midGrey, 'near');
      }
      f.bar(b, 0, f.len, BASE + 4.1, BASE + 4.6, 0, 0.08, surf('render', '#9f9c94'), 'mid');

      for (let i = 0; i < n; i++) {
        const u = i * w;
        // Green-tinted window strip (1.5 m high) in dark frames, with occasional louvred bays (04)
        f.panel(b, u + 0.35, u + w - 0.35, BASE + 5.5, BASE + 7.1, 0.03, GREEN_GLASS, 'far');
        const panes = Math.max(3, Math.round((w - 0.7) / 1.2));
        for (let k = 0; k <= panes; k++) {
          const mu = u + 0.35 + ((w - 0.7) * k) / panes;
          f.bar(b, mu - 0.03, mu + 0.03, BASE + 5.5, BASE + 7.1, 0.03, 0.1, C.dark, 'near');
        }
        for (const y of [5.47, 6.28, 7.08]) f.bar(b, u + 0.35, u + w - 0.35, BASE + y, BASE + y + 0.06, 0.03, 0.1, C.dark, 'near');
        if (i % 2 === 1) f.panel(b, u + 0.35, u + w / 2, BASE + 5.55, BASE + 6.3, 0.07, surf('louvre', '#a5a7a4'), 'mid');
      }
      // Deep white concrete gutter corbels + clusters of 2–3 round downpipes at every column (04, 05)
      for (let i = 0; i <= n; i++) {
        const u = Math.min(f.len - 0.35, Math.max(0.35, i * w)),
          p = f.at(u, 0.5);
        b.column(p[0], p[1], 0.24, 31, TOP - 1.2, C.concrete);
        f.bar(b, u - 0.3, u + 0.3, TOP - 1.85, TOP - 1.2, 0, 1.85, C.white, 'mid');
        if (i > 0 && i < n) {
          pipes(b, f, [u - 0.45, u + 0.45, u + 0.72], 31, TOP - 1.3, 0.06, 0.09, C.offWhite);
        }
      }
    }
    const e = faces(wing)[1];
    // Continuous corrugated white ground awning along the whole north wing (04, 05)
    b.face([e.p(0, BASE + 4.05, 0), e.p(e.len, BASE + 4.05, 0), e.p(e.len, BASE + 3.45, 1.75), e.p(0, BASE + 3.45, 1.75)], [e.n[0] * 0.35, 0.94, e.n[1] * 0.35], AWNING, 'always');
    // Ground floor: recessed red-brown door, brown louvre double doors, red fire box & AC outdoor units (04, 05)
    e.panel(b, 16.5, 17.9, BASE - 0.4, BASE + 2.15, 0.03, RED_DOOR, 'mid');
    e.bar(b, 16.2, 18.2, BASE + 2.15, BASE + 2.35, 0, 0.2, C.offWhite, 'near');
    e.panel(b, 3.2, 5.1, BASE - 0.4, BASE + 2.25, 0.03, surf('louvre', '#7d786f'), 'mid');
    e.bar(b, 14.5, 15.2, BASE + 0.8, BASE + 1.5, 0, 0.28, surf('paint', '#b82a2a'), 'near');
    e.bar(b, 11.2, 12.6, BASE + 2.4, BASE + 3.1, 0, 0.45, C.offWhite, 'near');

    // ---- E3 main part
    const main: P2[] = [cut, ...r.slice(2)],
      Y0 = 40;
    const top = galleryBlock(b, main, {
      y0: Y0,
      floors: 4,
      floorH: 3.9,
      depth: (f) => (f.len > 30 ? 1.6 : 0.15),
      band: C.white,
      bandH: 1.1,
      base: 32,
      parapet: 0.8,
      rail: 'bars',
      railFrom: 1,
      recipe: (_a, _c, len) => (len > 30 ? infill(C.offWhite, C.darkGlass) : { ...infill(C.grey, C.darkGlass), kind: 'blank' }),
      columns: { every: 7.5, size: 0.55, surface: C.white },
    });
    for (const f of faces(main).filter((q) => q.len > 30)) pipes(b, f, [f.len * 0.2, f.len * 0.5, f.len * 0.8], Y0, top, 0.05, 0.13);
    b.prism(faces(main)[4].rect(1, 9, -9, -1), top, top + 3, C.grey, { top: C.deck });

    // ---- E3A: kept neutral light grey (wrapped in temporary nets in 2023) + yellow space-frame entrance porch & steps (06)
    const a = clean(site.def('w139974054').poly),
      fa = faces(a),
      Y = 31,
      H = 4;
    const topA = galleryBlock(b, a, {
      y0: Y,
      floors: 6,
      floorH: H,
      depth: () => 0.35,
      band: C.white,
      bandH: 1.35,
      base: 27,
      parapet: 0.9,
      recipe: (_a, _c, len) => (len > 9.5 ? infill(E3A_WALL, C.darkGlass, { sill: 1.1, head: 2.7 }) : { ...infill(E3A_WALL), kind: 'blank' }),
    });
    const tip = [a[10], a[11], a[12], a[13], a[14]];
    stairTower(b, offset(clean(tip), 0.15), 27, topA + 2, E3A_WALL, { on: (f) => f.len > 8, round: true, from: Y + 5.6, step: H });

    // Drop-off porch with iconic yellow space-frame canopy, white fascia and front concrete steps with rails (e2-e3-e3a/06)
    const s = fa[15];
    b.prism(s.rect(0.2, 17, 0, 5.5), Y + 4.2, Y + 5.5, C.white, { top: C.deck, bottom: C.offWhite, collide: false });
    // Yellow space-frame truss porch projecting at the entrance bay (06)
    const cy0 = Y + 3.2,
      cy1 = Y + 4.2;
    for (let u = 4.5; u <= 13.5; u += 1.5) {
      tube(b, s.p(u, cy0, 0.2), s.p(u, cy0, 5.6), 0.055, YELLOW_TRUSS, 'mid');
      tube(b, s.p(u, cy1, 0.2), s.p(u, cy1, 5.6), 0.055, YELLOW_TRUSS, 'mid');
      if (u < 13.4) {
        tube(b, s.p(u, cy0, 5.6), s.p(u + 0.75, cy1, 5.6), 0.045, YELLOW_TRUSS, 'mid');
        tube(b, s.p(u + 0.75, cy1, 5.6), s.p(u + 1.5, cy0, 5.6), 0.045, YELLOW_TRUSS, 'mid');
        tube(b, s.p(u, cy0, 5.6), s.p(u + 1.5, cy0, 5.6), 0.055, YELLOW_TRUSS, 'mid');
      }
    }
    s.panel(b, 0.5, 13, 29, Y + 4.1, 0.05, surf('render', '#6b6f75'), 'far');
    for (const u of [1.5, 8.5, 16]) {
      const p = s.at(u, 5);
      s.bar(b, u - 0.3, u + 0.3, site.ground(p[0], p[1]) - 0.5, Y + 4.1, 4.4, 5, C.grey, 'far');
    }
    // Forecourt concrete steps with steel rails (06)
    const stepBase = s.at(9, 10.5),
      stepTop = s.at(9, 7.2),
      gLow = site.ground(...stepBase),
      gHi = Math.max(gLow + 0.7, site.ground(...stepTop));
    b.stairs(stepBase, stepTop, 3.6, gLow, gHi, C.concrete);
    railing(b, s.sub(7.1, 10.9, 7.2), 0, 3.8, gHi, 'rails', C.steel);

    for (const f of [fa[15], fa[8]])
      for (let u = 7; u < f.len - 3; u += 11.6) {
        f.bar(b, u, u + 0.9, Y, topA, 0, 0.12, E3A_WALL, 'far');
        for (const d of [0.2, 0.6]) f.bar(b, u + d, u + d + 0.16, Y + 5.6, topA, 0.12, 0.3, surf('metal', '#9fb0c4'), 'near');
      }
  },
});
