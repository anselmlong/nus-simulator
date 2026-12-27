import { clean, defineBuilding, dist2, inside, surf, type Builder, type P2, type Site } from '../../bake/builder.ts';
import { C, Face, Frame, blades, faces, railing, rounded, stall, table } from './kit.ts';

/** u runs up the west front from its south end, v stands out from it towards the roundabout. */
const F = new Frame([-567.8, -146.8], [-556.5, -179.6]);
const G = 36.75,
  L2 = 40.6,
  L3 = 44.4,
  CEIL = 47.9,
  TOP = 48.6;
const WHITE = surf('render', '#e9eaea'),
  SOFFIT = surf('metal', '#8b8f91'),
  LOUVRE = surf('metal', '#6f7577'),
  FLOOR = surf('paver', '#a8a39a'),
  BLUE = surf('glass', '#4c8cb6'),
  CLEAR = surf('glass', '#8fb4bd'),
  TIMBER = surf('timber', '#9b7a55'),
  STOOL = surf('paint', '#2f8f83'),
  RED = surf('paint', '#c23b30');
const STALLS: [string, string][] = [
  ['MALAY', '#3d6b4f'],
  ['BAN MIAN', '#8a3b2f'],
  ['CHICKEN RICE', '#b8862c'],
  ['MIXED VEG RICE', '#4b6b8a'],
  ['WESTERN', '#6b3f63'],
  ['YONG TAU FOO', '#3a7a78'],
  ['INDIAN', '#a8572b'],
  ['DRINKS', '#3b5a8c'],
];

export default defineBuilding({
  id: 'cde-techno-edge',
  replaces: ['w730959512', 'w139979137'],
  sources: [
    '.audit/dossiers/cde/techno-edge-03.jpg: west front, white service floor, grey fascia and louvre band, open level 2, curved blue glass box, terrace with a very large fan',
    '.audit/dossiers/cde/techno-edge-05.jpg: north wing over the old LT5 footprint, sloping louvre panel, tea shop, glass balustrade, rounded roof edge',
    '.audit/dossiers/cde/techno-edge-04.jpg: glazed bistro at road level under a flat canopy with a rounded tip on one round white column',
    'NUS AlumNUS issue 125 and The Ridge, March 2021: three levels, reopened January 2021',
    '.audit/old-src/src/landmarks/canteens.ts: stall list, open hall and an air-conditioned hall',
    'OSM w730959512, w139979137: outlines',
  ],
  guesses: [
    'east and south walls in plain white with a window band',
    'stall order and hall furniture',
    'stairs between the three floors',
    'depth of the glass box',
  ],
  replacesRoads: ['w542379868'],
  paving: [F.rect(-4, 38, 0, 7)],
  build(b: Builder, site: Site) {
    const main = clean(site.def('w730959512').poly),
      wing = clean(site.def('w139979137').poly);
    const westFace = new Face(F.at(0, 2.4), F.at(31, 2.4));

    // service floor: the road runs along it on the west, the hill buries it on the east
    const R = (u0: number, u1: number, v0: number, v1: number, r: number[]) =>
      rounded([F.at(u0, v0), F.at(u1, v0), F.at(u1, v1), F.at(u0, v1)], r);
    b.prism(main, G - 2, L2 - 0.5, WHITE, { top: false });
    b.prism(R(0, 25.9, 2.4, -1, [2, 0, 0, 0]), G - 2, L2 - 0.5, WHITE, { top: false });
    b.prism(wing, G - 2, L2 - 0.5, WHITE, { top: false });
    const bistro = westFace.sub(0.5, 9.5);
    b.glazing([bistro.at(0, 0.03), bistro.at(9, 0.03)], {
      y0: G + 0.1,
      y1: L2 - 0.8,
      bay: 1.5,
      glass: surf('glass', '#3b5a60'),
      mullion: { width: 0.08, depth: 0.08, surface: C.steel },
      collide: false,
    });
    bistro.text(b, 'BISTRO BOX', 4.4, G + 2.7, 0.42, surf('sign', '#e8e6df'), { out: 0.12, reach: 'near' });
    westFace.panel(b, 11.5, 15.5, G + 0.1, L2 - 0.9, 0.03, surf('render', '#3a3b3a'));
    westFace.panel(b, 16.5, 19.6, G + 0.1, L2 - 0.9, 0.03, C.greyLouvre);
    for (const u of [21, 23]) westFace.panel(b, u, u + 1, G + 0.1, G + 2.3, 0.03, C.dark);

    const wingFaces = faces(wing),
      road = wingFaces.reduce((m, f) => (f.n[0] < m.n[0] ? f : m)),
      front = wingFaces.reduce((m, f) => (f.n[1] > m.n[1] ? f : m));
    for (const u of [2, 5.5, 8.5]) road.panel(b, u, u + 1.4, G + 0.1, G + 2.4, 0.03, u > 8 ? surf('render', '#cfc6ae') : C.dark);
    for (const u of [13, 15]) road.panel(b, u, u + 1.7, G + 0.7, G + 2.3, 0.03, C.greyLouvre);

    // level 2 floor runs through hall, balcony and wing; its edge is the grey fascia with a white upstand
    const edge = R(-1, 31, 3.4, -2, [3, 4, 0, 0]);
    // the slab opens over the road stair only as far as headroom needs
    const well = F.rect(26.2, 29, 0, 3.3);
    for (const [r, holes] of [
      [main, []],
      [wing, []],
      [edge, [well]],
    ] as [P2[], P2[][]][])
      b.prism(r, L2 - (r === edge ? 0.3 : 0.55), L2, FLOOR, { bottom: SOFFIT, holes });
    const lip = R(-1.2, 32, 3.7, 1, [3, 4, 0, 0]);
    b.prism(lip, L2 - 0.6, L2 - 0.35, C.steel, { bottom: SOFFIT, collide: false, holes: [F.rect(26.2, 29, 1.1, 3.3)] });
    const curve = edge.filter((p) => dist2(p, F.at(31, -2)) > 1 && dist2(p, F.at(-1, -2)) > 1);
    for (let i = 0; i < curve.length - 1; i++) {
      const p = curve[i],
        q = curve[i + 1];
      if (dist2(p, q) > 34) continue;
      const s = new Face(p, q);
      blades(b, p, q, L2 - 0.3, L2 + 0.95, { step: 0.18, depth: 0.09, surface: LOUVRE });
      s.panel(b, 0, s.len, L2 - 0.3, L2 + 0.95, -0.12, C.dark);
      s.bar(b, 0, s.len, L2 + 0.95, L2 + 1.35, -0.2, 0.08, WHITE, 'always');
      b.barrier([p, q], L2 - 0.3, L2 + 1.6);
    }
    b.railing(curve.slice(1, -1).map((p): P2 => p), L2 + 1.3, 0.5, C.steel);

    // wing: high white wall to the road with the stair louvre slanting across it, glass rail above
    road.bar(b, 0, road.len, L2 - 0.6, L2 + 1.2, -0.25, 0.04, WHITE, 'always');
    front.bar(b, 0, front.len, L2 - 0.6, L2 + 1.2, -0.25, 0.04, WHITE, 'always');
    for (const f of [road, front]) {
      f.bar(b, 0, f.len, L2 - 0.75, L2 - 0.5, 0, 0.9, C.steel, 'far');
      f.panel(b, 0.1, f === road ? 11 : f.len - 0.1, L2 + 1.2, L2 + 1.9, -0.1, CLEAR, 'mid');
      b.barrier([f.a, f.b], L2 - 0.6, L2 + 1.9);
    }
    b.face([road.p(18.4, L2 + 1.1, 0.04), road.p(7, L2 - 0.4, 0.04), road.p(18.4, L2 - 0.4, 0.04)], [road.n[0], 0, road.n[1]], C.darkLouvre, 'mid');
    road.bar(b, 11.2, road.len, L2 + 1.2, CEIL, -0.25, 0.04, WHITE, 'always');
    const shop = new Face(road.at(11.2, -0.2), road.at(11.2, -7));
    const shopIn = new Face(shop.b, shop.a);
    b.glazing([shopIn.a, shopIn.b], { y0: L2, y1: CEIL - 1.2, bay: 1.4, glass: surf('glass', '#38494e'), mullion: { width: 0.07, depth: 0.07, surface: C.dark } });
    shopIn.text(b, 'LIHO TEA', 1.2, L2 + 3.1, 0.77, surf('sign', '#dfe9e6'), { out: 0.15 });
    for (const f of wingFaces.filter((q) => q !== road && q !== front && q.len > 5 && q.n[0] < 0.6 && q.n[1] < 0))
      b.prism(f.rect(0, f.len, -0.25, 0), L2, CEIL, WHITE);

    // hall walls: solid to the east and south with high windows, open to the west and at the north steps
    const mf = faces(main);
    for (const f of mf) {
      if (f.n[0] < -0.5) continue;
      if (f.n[1] < -0.6) continue; // north side, open to the steps and the wing
      const isEast = f.len > 40;
      const gaps: [number, number][] = isEast ? [[3, 7]] : [];
      let u = 0;
      for (const [a, c] of [...gaps, [f.len, f.len] as [number, number]]) {
        f.bar(b, u, a, L2 - 0.6, L2 + 2.9, -0.25, 0.04, WHITE, 'always');
        b.barrier([f.at(u, -0.12), f.at(a, -0.12)], L2 - 0.6, CEIL);
        u = c;
      }
      f.bar(b, 0, f.len, CEIL - 0.9, CEIL, -0.25, 0.04, WHITE, 'always');
      f.panel(b, 0, f.len, L2 + 2.9, CEIL - 0.9, -0.12, surf('glass', '#5f8a96'), 'always');
      for (const [a, c] of gaps) f.bar(b, a, c, L2 + 2.6, L2 + 2.9, -0.25, 0, WHITE);
    }

    // stalls with their backs to the east wall
    const e = mf.find((f) => f.len > 40)!,
      counter = new Face(e.at(e.len - 0.6, -3.6), e.at(8.4, -3.6)),
      w = counter.len / STALLS.length;
    STALLS.forEach(([name, tint], i) => stall(b, counter, i * w, (i + 1) * w, L2, 3.1, name, tint));
    counter.bar(b, 0, counter.len, L2 + 3, L2 + 3.2, -3.3, 0.9, WHITE);

    // the curved glass box: an air-conditioned hall on level 3
    const box = R(-1, 27.5, 2.6, -11, [4, 5, 0, 0]);
    const upWell = F.rect(8, 17, -8.6, -10.4);
    b.prism(box, L3 - 0.8, L3, WHITE, { bottom: surf('render', '#d3d4d2'), top: surf('timber', '#a98a63'), holes: [upWell] });
    b.sweep(box, [[0, L3 - 0.8], [0.35, L3 - 0.55], [0.35, L3 - 0.1], [0.1, L3 + 0.1]], WHITE);
    b.glazing(box, {
      y0: L3 + 0.1,
      y1: CEIL,
      bay: 1.5,
      closed: true,
      glass: BLUE,
      mullion: { width: 0.06, depth: 0.05, surface: surf('metal', '#48606e') },
    });
    b.railing(upWell, L3, 1.05, C.steel, null, false);
    b.stairs(F.at(17, -9.5), F.at(8, -9.5), 1.6, L2, L3, C.concrete);
    for (let u = 2; u < 25; u += 3.2)
      for (const v of [-0.5, -3.4, -6.4]) table(b, F.at(u, v), L3, F.yaw, TIMBER, RED);

    // stair up from the road through the service floor, open at both ends
    b.stairs(F.at(27.6, 5.75), F.at(27.6, -0.42), 2.6, G, L2, C.concrete);

    // hall furniture and columns
    const inMain = (p: P2) => inside(main, p[0], p[1]);
    for (let u = -20; u < 36; u += 7.2)
      for (const v of [2.2, -5, -12, -19]) {
        const p = F.at(u, v);
        if (v > 0 ? u > 0 && u < 31 : inMain(p) && Math.abs(v + 5) > 0.5) b.column(p[0], p[1], 0.22, G, CEIL, WHITE);
      }
    for (let u = -22; u < 33; u += 3)
      for (let v = -2; v > -24; v -= 2.6) {
        const p = F.at(u, v);
        if (!inMain(p) || (u > 25 && u < 30 && v > -10) || (u > 6 && u < 19 && v < -7.5 && v > -11.5)) continue;
        if (e.n[0] * (p[0] - e.a[0]) + e.n[1] * (p[1] - e.a[1]) > -5.6) continue;
        table(b, p, L2, F.yaw, surf('render', '#d8d2c6'), STOOL);
      }
    // the very large ceiling fans (techno-edge-03 and 05)
    for (const c of [road.at(5, -7), F.at(-10, -11), F.at(31, -12)]) {
      b.column(c[0], c[1], 0.06, CEIL - 1.6, CEIL, C.steel);
      for (let k = 0; k < 8; k++) b.box([c[0] + Math.cos((k * Math.PI) / 4) * 1.6, CEIL - 1.65, c[1] + Math.sin((k * Math.PI) / 4) * 1.6], [3, 0.05, 0.2], C.dark, { yaw: (k * Math.PI) / 4, reach: 'mid' });
    }
    for (const u of [0.6, 9.5]) {
      const p = road.at(u, -0.5);
      b.column(p[0], p[1], 0.16, L2, CEIL, WHITE);
    }

    // one thin roof over hall, box and wing, rounded where it sails past the north-west corner
    const roofs = [main, R(-3, 33, 5, -8, [4, 6, 0, 0]), rounded([road.at(-1, 1.6), road.at(road.len + 1.5, 1.6), road.at(road.len + 1.5, -16.5), road.at(-1, -16.5)], [5, 5, 0, 0])];
    for (const r of roofs) b.prism(r, CEIL, TOP, WHITE, { bottom: surf('render', '#c9cbca'), top: C.deck });
    b.roofPlant(main, TOP, C.greyLouvre);

    // flat canopy over the drop-off, grey soffit, rounded tip on a single white column
    const can = rounded(
      [F.at(-1, 2.5), F.at(17, 2.5), F.at(13, 9), F.at(-1, 17.5), F.at(-6.5, 16), F.at(-6.5, 8)],
      [0, 0, 6, 3, 3, 3],
    );
    b.prism(can, L2 + 1.25, L2 + 1.75, C.steel, { bottom: SOFFIT, top: C.deck });
    const tip = F.at(-3, 14.3);
    b.column(tip[0], tip[1], 0.28, site.ground(tip[0], tip[1]) - 0.5, L2 + 1.25, WHITE);

    // steps down from E5 to the open north side
    const top: P2 = [-505, -166.1],
      foot: P2 = [-531.5, -171.6],
      yt = site.ground(top[0], top[1]);
    b.stairs(foot, top, 2.8, L2, Math.max(yt, L2 + 0.2), C.concrete);
    const land = new Face([-541, -171.6], [-530, -173.6]);
    b.prism(clean([[-541.4, -174.5], [-531, -174.3], [-530.6, -169.6], [-541.6, -169.6]]), 38, L2, FLOOR);
    railing(b, land, 0.5, land.len - 0.2, L2, 'rails', C.steel, 0.9);
    for (const u of [2, 6, 10]) {
      const p = westFace.at(u, 1.6);
      b.column(p[0], p[1], 0.09, G, G + 1, C.steel, 'near');
    }
  },
});
