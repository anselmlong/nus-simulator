import { clean, defineBuilding, surf, type Builder, type P2, type Site } from '../../bake/builder.ts';
import { C, Face, faces, infill, railing } from './kit.ts';

const CREAM = surf('render', '#dedcd2'),
  TEAL = surf('glass', '#5f9fa3'),
  GREEN = surf('glass', '#2f7f72'),
  LINE = surf('metal', '#8f9c9b');

export default defineBuilding({
  id: 'cde-tlab',
  replaces: ['w139957953'],
  sources: [
    '.audit/dossiers/cde/tlab-02.jpg: north corner, cream bands and teal ribbon glass, full-height curved glass bay beside a cream fin, projecting boxes near the top, T-Lab sign, meter cupboards and steps',
    '.audit/dossiers/cde/tlab-03.jpg: east entrance, curved green glass front between grey portals under a metal canopy',
    '.audit/dossiers/cde/tlab-01.jpg: west service wall, two shutters under a curved ribbed grey canopy',
    '.audit/dossiers/cde/tlab-e3-lt6-01.jpg (2010): blank south end, glazed box at the top of its east corner',
    'OSM w139957953: outline, 10 levels',
  ],
  guesses: ['west side above the canopy', 'roof', 'floor heights'],
  build(b: Builder, site: Site) {
    const ring = clean(site.def('w139957953').poly),
      fs = faces(ring),
      [north, east, south] = fs,
      west = fs[5],
      G = 26,
      Y = G + 5,
      H = 3.85,
      N = 9,
      top = Y + N * H;
    b.prism(ring, 22, Y, CREAM);
    b.storeys(ring, { y0: Y, floors: N, floorH: H, parapet: 1.4 }, (_a, _c, len) =>
      len > 60 || (len > 30 && Math.abs(len - north.len) < 0.6 && _a[1] < -350)
        ? infill(CREAM, TEAL, { sill: 0.35, head: 1.95, reveal: 0.08, bay: 1.5, endPier: 0.05, mullion: { width: 0.05, depth: 0.05, surface: LINE } })
        : { ...infill(CREAM), kind: 'blank' },
    );
    b.roof(ring, top, 1.4, C.deck, CREAM);
    b.prism(east.rect(24, 60, -26, -8), top, top + 4, CREAM, { top: C.deck });

    // curved glass bay on the east side, with the cream fin on its north edge
    const B0 = 23,
      B1 = 42,
      arc = Array.from({ length: 11 }, (_, i): P2 => east.at(B0 + ((B1 - B0) * i) / 10, 0.3 + 4.6 * Math.sin((i / 10) * Math.PI)));
    b.glazing(arc, { y0: Y - 0.4, y1: top + 1.2, bay: 1.5, mullion: { width: 0.07, depth: 0.09, surface: LINE }, glass: TEAL, transoms: Array.from({ length: 17 }, (_, i) => Y - 0.4 + (i + 1) * 1.95) });
    b.prism([...arc, east.at(B1, -0.2), east.at(B0, -0.2)], top + 1.1, top + 1.4, CREAM, { bottom: CREAM });
    east.bar(b, B0 - 1.3, B0, 24, top + 2.6, 0, 3.6, CREAM, 'always');

    /** Box standing out from the wall with glass on its face. */
    const box = (f: Face, u0: number, u1: number, y0: number, y1: number, out: number) => {
      b.prism(f.rect(u0, u1, 0, out), y0, y1, CREAM, { bottom: CREAM, top: C.deck });
      const g = f.sub(u0 + 0.4, u1 - 0.4, out);
      g.panel(b, 0, g.len, y0 + 1, y1 - 0.4, 0.03, TEAL, 'far');
      for (let u = 0; u <= g.len; u += g.len / Math.round(g.len / 1.5)) g.bar(b, u - 0.03, u + 0.03, y0 + 1, y1 - 0.4, 0.03, 0.09, LINE, 'near');
      for (let y = y0 + 1; y < y1; y += 1.9) g.bar(b, 0, g.len, y, y + 0.05, 0.03, 0.08, LINE, 'near');
    };
    box(east, 5, 18, Y + 7 * H - 0.4, top + 1.5, 2);
    box(east, 48, east.len - 0.2, Y + 7 * H - 0.6, top + 2.4, 3.2);
    for (const u of [50, 60, east.len - 2]) east.bar(b, u - 0.4, u + 0.4, 26, Y + 7 * H - 0.5, 0, 1.1, CREAM, 'mid');

    // entrance under a deep curved canopy
    const lip = Array.from({ length: 13 }, (_, i): P2 => east.at(20 + (26 * i) / 12, 2 + 6.4 * Math.sin((i / 12) * Math.PI)));
    b.prism([...lip, east.at(46, -0.1), east.at(20, -0.1)], Y - 0.7, Y - 0.1, C.offWhite, { bottom: surf('metal', '#b8bcba'), top: C.deck });
    const mid = east.at(32, 1),
      door = Math.max(G, site.ground(mid[0], mid[1]) + 0.05);
    const deck = Array.from({ length: 13 }, (_, i): P2 => east.at(21 + (22 * i) / 12, 1.6 + 3.8 * Math.sin((i / 12) * Math.PI)));
    b.prism([...deck, east.at(43, -0.1), east.at(21, -0.1)], 22, door, C.granite, { top: surf('paver', '#c9c7c0') });
    for (const u of [22, 42]) {
      const p = east.at(u, 3);
      b.column(p[0], p[1], 0.3, 22, Y - 0.7, CREAM, 'far');
    }
    east.panel(b, 26, 38, door, door + 3.6, 0.1, GREEN, 'far');
    for (const u of [26, 28.4, 35.6, 38]) east.bar(b, u - 0.15, u + 0.15, door, door + 3.7, 0.05, 0.35, C.steel, 'mid');
    for (const [u0, u1] of [
      [26, 28.4],
      [35.6, 38],
    ])
      east.bar(b, u0, u1, door + 2.3, door + 2.5, 0.05, 0.35, C.steel, 'near');
    for (let u = 6; u < 20; u += 4.6) east.panel(b, u, u + 1.4, G + 0.4, G + 3, 0.03, C.darkGlass);
    for (let u = 47; u < 74; u += 5) east.panel(b, u, u + 3, Y - 2, Y - 0.8, 0.03, C.darkGlass);

    // north end: sign high on the wall, meter cupboards and a short flight below
    const s = { out: 0.05, reach: 'far' as const };
    north.text(b, 'T-Lab', 1.6, Y + H + 2.75, 0.75, C.sign, s);
    north.text(b, '5A Engineering Drive 1', 1.6, Y + H + 2.2, 0.38, C.sign, { out: 0.05 });
    for (const [l, w] of [
      [6, 1.6],
      [9, 1.1],
      [11, 2.2],
    ])
      north.panel(b, north.len - l - w, north.len - l, 25, 27.4, 0.03, surf('metal', '#9da3a4'));

    // west service wall: shutters under a ribbed canopy with a rolled edge
    const ribbed = surf('louvre', '#8b8f91');
    for (const [u, w, h] of [
      [20, 4.4, 3.2],
      [27, 3, 3.6],
    ]) {
      const p = west.at(u + w / 2, 0.5),
        g = site.ground(p[0], p[1]);
      west.panel(b, u, u + w, g, g + h, 0.03, C.shutter);
    }
    const wp = west.at(26, 2),
      wy = site.ground(wp[0], wp[1]) + 5;
    b.face([west.p(14, wy, 4), west.p(38, wy, 4), west.p(38, wy + 0.8, 0), west.p(14, wy + 0.8, 0)], [west.n[0] * 0.2, 0.95, west.n[1] * 0.2], ribbed);
    west.bar(b, 14, 38, wy - 0.15, wy + 0.2, 3.9, 4.25, surf('metal', '#8b8f91'), 'mid');
    for (let k = 1; k < N; k += 1) south.panel(b, 4, 6, Y + k * H + 0.8, Y + k * H + 2, 0.03, TEAL);
    railing(b, east, 21, 25, door, 'rails', C.rail, 1.7);
  },
});
