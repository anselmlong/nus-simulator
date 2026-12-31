import { clean, defineBuilding, surf, type Builder, type P2, type Site } from '../../bake/builder.ts';
import { C, Face, bladeSign, faces, infill, railing } from './kit.ts';

const PANEL_SUN = surf('render', '#edebe3'),
  PANEL_SHADE = surf('render', '#d7d3c8'),
  AQUA = surf('glass', '#4fa3a3'),
  AQUA_DEEP = surf('glass', '#2f7f86'),
  AQUA_CURVE = surf('glass', '#6fb9bc'),
  SOFFIT_BEIGE = surf('render', '#c2b79e'),
  DOOR_GREEN = surf('glass', '#266f65'),
  LINE = surf('metal', '#7e9394'),
  EYEBROW = surf('metal', '#b6bac0'),
  SIGN_GREY = surf('sign', '#4b5054');

export default defineBuilding({
  id: 'cde-tlab',
  replaces: ['w139957953'],
  sources: [
    'realism refs e6-e8-t-lab/05, 06, 11 (KartaView, 2023): T-Lab warm white panels with strong vibrant aqua-teal ribbon glass, full-height cylindrical curved aqua glass bay beside tall cream vertical fin, top 3 floors projecting corner glass box with warm beige soffit, car park rain trees and orange totem',
    'realism refs e6-e8-t-lab/04 (2023): south-east base wall facing E8 with plain two-storey wall, sleek curved silver eyebrow canopy over horizontal louvre vents, one long continuous aqua ribbon window above, small dark grey T-Lab / 5A Engineering Drive 1 sign on second storey',
    'realism refs e6-e8-t-lab/12: east entrance curved metal canopy with radial panel joints, angled deep green glass doors in grey stone frames, pale tiled forecourt',
    'realism refs e6-e8-t-lab/13: west service side beige wall, two roller shutters, curved ribbed silver canopy',
    'OSM w139957953: outline, 10 levels',
  ],
  guesses: [
    'south end away from the car park',
    'west side above the loading canopy',
    'roof equipment',
    'floor-to-floor height 3.95 m',
  ],
  build(b: Builder, site: Site) {
    const ring = clean(site.def('w139957953').poly),
      fs = faces(ring),
      [north, east, south] = fs,
      west = fs[5],
      G = 26,
      Y = G + 5.2,
      H = 3.95,
      N = 9,
      top = Y + N * H;

    // Two-storey plain warm-white base + 9 storeys of warm-white bands and vibrant aqua ribbon windows (05, 06, 11)
    b.prism(ring, 22, Y, PANEL_SUN);
    b.storeys(ring, { y0: Y, floors: N, floorH: H, parapet: 1.4 }, (_a, _c, len) =>
      len > 60 || (len > 30 && Math.abs(len - north.len) < 0.6 && _a[1] < -350)
        ? infill(PANEL_SUN, AQUA, { sill: 0.35, head: 1.9, reveal: 0.08, bay: 2.2, endPier: 0.05, mullion: { width: 0.05, depth: 0.05, surface: LINE } })
        : { ...infill(PANEL_SHADE), kind: 'blank' },
    );
    b.roof(ring, top, 1.4, C.deck, PANEL_SUN);
    b.prism(east.rect(24, 60, -26, -8), top, top + 4, PANEL_SUN, { top: C.deck });

    // Full-height true cylindrical curved aqua glass bay on the east face, beside the tall warm-white vertical fin (05, 06, 11)
    const B0 = 23,
      B1 = 42,
      arc = Array.from({ length: 11 }, (_, i): P2 => east.at(B0 + ((B1 - B0) * i) / 10, 0.3 + 5.6 * Math.sin((i / 10) * Math.PI)));
    b.glazing(arc, {
      y0: Y - 0.4,
      y1: top + 1.3,
      bay: 2.1,
      mullion: { width: 0.065, depth: 0.08, surface: LINE },
      glass: AQUA_CURVE,
      transoms: Array.from({ length: 10 }, (_, i) => Y - 0.4 + (i + 1) * 3.6),
    });
    b.prism([...arc, east.at(B1, -0.2), east.at(B0, -0.2)], top + 1.1, top + 1.45, PANEL_SUN, { bottom: SOFFIT_BEIGE, collide: false });
    east.bar(b, B0 - 1.35, B0, 24, top + 2.6, 0, 3.8, PANEL_SUN, 'always');

    /** Projecting 3-floor aqua curtain-wall corner box with warm beige soffit (05, 06, 11). */
    const glassBox = (f: Face, u0: number, u1: number, y0: number, y1: number, out: number) => {
      b.prism(f.rect(u0, u1, 0, out), y0, y1, PANEL_SUN, { bottom: SOFFIT_BEIGE, top: C.deck, collide: false });
      const g = f.sub(u0 + 0.25, u1 - 0.25, out);
      g.panel(b, 0, g.len, y0 + 0.65, y1 - 0.35, 0.03, AQUA_CURVE, 'always');
      const cols = Math.max(4, Math.round(g.len / 2.2));
      for (let i = 0; i <= cols; i++) {
        const u = (g.len * i) / cols;
        g.bar(b, u - 0.03, u + 0.03, y0 + 0.65, y1 - 0.35, 0.03, 0.09, LINE, 'near');
      }
      for (let y = y0 + 0.65; y < y1 - 0.2; y += 1.95) g.bar(b, 0, g.len, y, y + 0.05, 0.03, 0.08, LINE, 'near');
    };
    // North-east projecting 3-floor corner glass box (wraps both east u=0..18 and north corner, 05, 06)
    glassBox(east, 0.2, 18.0, Y + 6 * H - 0.4, top + 1.5, 2.3);
    glassBox(north, north.len - 14.5, north.len - 0.2, Y + 6 * H - 0.4, top + 1.5, 2.3);
    // South-east projecting upper glass box (06)
    glassBox(east, 48, east.len - 0.2, Y + 6 * H - 0.6, top + 2.4, 3.0);
    for (const u of [50, 60, east.len - 2]) east.bar(b, u - 0.4, u + 0.4, 26, Y + 6 * H - 0.5, 0, 1.0, PANEL_SUN, 'mid');

    // East entrance under curved metal canopy with radial joints, deep green glass doors in grey portals (12)
    const lip = Array.from({ length: 13 }, (_, i): P2 => east.at(20 + (26 * i) / 12, 2 + 6.4 * Math.sin((i / 12) * Math.PI)));
    b.prism([...lip, east.at(46, -0.1), east.at(20, -0.1)], Y - 0.7, Y - 0.1, PANEL_SUN, { bottom: surf('metal', '#b8bcba'), top: C.deck, collide: false });
    const mid = east.at(32, 1),
      door = Math.max(G, site.ground(mid[0], mid[1]) + 0.05);
    const deck = Array.from({ length: 13 }, (_, i): P2 => east.at(21 + (22 * i) / 12, 1.4 + 1.4 * Math.sin((i / 12) * Math.PI)));
    b.prism([...deck, east.at(43, -0.1), east.at(21, -0.1)], 22, door, C.granite, { top: surf('paver', '#c9c7c0') });
    for (const u of [22, 42]) {
      const p = east.at(u, 3);
      b.column(p[0], p[1], 0.3, 22, Y - 0.7, PANEL_SUN, 'far');
    }
    east.panel(b, 26, 38, door, door + 3.6, 0.1, DOOR_GREEN, 'far');
    for (const u of [26, 28.4, 35.6, 38]) east.bar(b, u - 0.16, u + 0.16, door, door + 3.7, 0.05, 0.38, C.midGrey, 'mid');
    for (const [u0, u1] of [
      [26, 28.4],
      [35.6, 38],
    ])
      east.bar(b, u0, u1, door + 2.3, door + 2.55, 0.05, 0.38, C.midGrey, 'near');

    // Plain 2-storey base along south-east wing (facing E8, 04, 06): ONE long continuous aqua ribbon window + sleek curved silver eyebrow canopy + louvre vents
    east.panel(b, 47, east.len - 2.5, Y - 0.2, Y + 1.65, 0.04, AQUA_DEEP, 'far');
    east.bar(b, 46.5, east.len - 1.5, Y - 0.75, Y - 0.35, 0, 1.35, EYEBROW, 'mid');
    for (const [u0, u1] of [
      [50, 56],
      [59, 63],
      [66, 70],
    ])
      east.panel(b, u0, u1, G + 1.2, G + 2.6, 0.04, C.greyLouvre, 'mid');

    // Small refined dark-grey T-Lab sign (~0.75 m) on the 2nd-storey wall (east south end in 04/06 AND north corner in 11)
    east.text(b, 'T-Lab', 5.2, Y + 3.05, 0.78, SIGN_GREY, { out: 0.05, reach: 'far' });
    east.text(b, '5A Engineering Drive 1', 5.2, Y + 2.45, 0.34, SIGN_GREY, { out: 0.05, reach: 'mid' });
    north.text(b, 'T-Lab', 2.2, Y + 3.05, 0.78, SIGN_GREY, { out: 0.05, reach: 'far' });
    north.text(b, '5A Engineering Drive 1', 2.2, Y + 2.45, 0.34, SIGN_GREY, { out: 0.05, reach: 'mid' });

    for (const [l, w] of [
      [6, 1.6],
      [9, 1.1],
      [11, 2.2],
    ])
      north.panel(b, north.len - l - w, north.len - l, 25, 27.4, 0.03, surf('metal', '#9da3a4'));

    // West service wall: two roller shutters under curved ribbed silver canopy (13)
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
    for (let k = 1; k < N; k++) south.panel(b, 4, 6, Y + k * H + 0.8, Y + k * H + 2, 0.03, AQUA);
    railing(b, east, 21, 25, door, 'rails', C.rail, 1.7);

    // Car park flat-crowned rain trees & NUS orange totem beside T-Lab north-east corner (05, 06, 11)
    for (const u of [14, 44, 64]) {
      const p = east.at(u, 9.5);
      b.tree({ x: p[0], z: p[1], y: site.ground(p[0], p[1]), radius: 4.5, species: 'raintree' });
    }
    bladeSign(b, site, east.at(6.5, 11.5), east.at(6.5, 22), 'T-Lab', '5A Engineering Drive 1');
  },
});
