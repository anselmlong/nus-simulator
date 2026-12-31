import { clean, defineBuilding, dist2, inside, surf, type Builder, type P2, type Site } from '../../bake/builder.ts';
import { C, Face, Frame, blades, faces, railing, rounded, stall } from './kit.ts';

/** u runs up the west front from its south end, v stands out from it towards the roundabout. */
const F = new Frame([-567.8, -146.8], [-556.5, -179.6]);
const G = 36.75,
  L2 = 40.6,
  L3 = 44.4,
  CEIL = 47.9,
  TOP = 48.6;

const WHITE = surf('render', '#e4e6e8'),
  SOFFIT = surf('metal', '#6e7276'),
  CANOPY_EDGE = surf('metal', '#aeb2b5'),
  LOUVRE = surf('metal', '#7f838a'),
  FLOOR_DARK = surf('paver', '#4a4744'),
  FLOOR_MID = surf('paver', '#8b8377'),
  FLOOR_TAN = surf('paver', '#d9c9a6'),
  BLUE = surf('glass', '#4c7fb0'),
  CLEAR = surf('glass', '#9ec0c9'),
  TIMBER = surf('timber', '#a07c55'),
  DRUM_A = surf('paint', '#c9622e'),
  DRUM_B = surf('paint', '#ad4e2b'),
  DRUM_GLOW = surf('sign', '#f5dfa8'),
  HALL_COL = surf('metal', '#3a3836'),
  CHAIR_W = surf('paint', '#f2f2f0'),
  CHAIR_M = surf('paint', '#a9cdb8'),
  BURGER_ORANGE = surf('sign', '#df6d26');

const STALLS: [string, string][] = [
  ['NASI PADANG', '#3d6b4f'],
  ['MALA HOTPOT', '#8a3b2f'],
  ['TAIWAN ICHIBAN', '#b8862c'],
  ['VEGETARIAN', '#4b6b8a'],
  ['WESTERN', '#6b3f63'],
  ['CHINESE', '#3a7a78'],
  ['INDIAN', '#a8572b'],
  ['DRINKS', '#3b5a8c'],
];

/** Modern timber-plank canteen table with white and pale mint-green slatted shell chairs (techno-edge/01). */
function canteenTable(b: Builder, p: P2, y: number, yaw: number, idx: number) {
  b.box([p[0], y + 0.72, p[1]], [1.6, 0.05, 0.78], TIMBER, { yaw, reach: 'near', collide: true });
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  for (const dx of [-0.62, 0.62]) {
    b.box([p[0] + dx * c, y, p[1] + dx * s], [0.06, 0.72, 0.56], HALL_COL, { yaw, reach: 'near', collide: false });
  }
  const spots: [number, number, number][] = [
    [-0.45, -0.62, 0],
    [0.45, -0.62, 1],
    [-0.45, 0.62, 2],
    [0.45, 0.62, 3],
  ];
  for (const [u, v, k] of spots) {
    const ch = (idx + k) % 2 === 0 ? CHAIR_W : CHAIR_M;
    const cx = p[0] + u * c - v * s,
      cz = p[1] + u * s + v * c;
    b.box([cx, y + 0.43, cz], [0.38, 0.05, 0.38], ch, { yaw, reach: 'near', collide: false });
    const backSign = v > 0 ? 1 : -1;
    b.box([cx - backSign * 0.16 * s, y + 0.48, cz + backSign * 0.16 * c], [0.36, 0.36, 0.05], ch, { yaw, reach: 'near', collide: false });
  }
}

/** Big circular orange-slatted drum lampshade wrapping a dark dining hall column (techno-edge/01). */
function drumShade(b: Builder, p: P2) {
  const n = 16,
    r = 1.85,
    y0 = CEIL - 1.05,
    y1 = CEIL - 0.02;
  // Glowing underside ring
  b.column(p[0], p[1], r - 0.05, y0, y0 + 0.08, DRUM_GLOW, 'mid');
  // Alternating vertical orange / red-orange slatted perimeter panels
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * 2 * Math.PI,
      a1 = ((i + 1) / n) * 2 * Math.PI;
    const q0: P2 = [p[0] + Math.cos(a0) * r, p[1] + Math.sin(a0) * r],
      q1: P2 = [p[0] + Math.cos(a1) * r, p[1] + Math.sin(a1) * r];
    const f = new Face(q0, q1);
    f.panel(b, 0, f.len, y0, y1, 0, i % 2 ? DRUM_A : DRUM_B, 'mid');
  }
}

export default defineBuilding({
  id: 'cde-techno-edge',
  replaces: ['w730959512', 'w139979137'],
  sources: [
    'realism refs techno-edge/01 (The Ridge, 2021): renovated dining hall with dark round columns, huge orange/red-orange slatted drum lampshades, white ceiling with black pendant lamps and fans, striped charcoal/grey/tan tile floor, timber tables with white & pale mint-green shell chairs, timber stall fascia with backlit menu boards',
    'realism refs techno-edge/02, 03, 04 (KartaView, 2023): rounded west front with tight silver-grey horizontal louvre band expanding to a long triangular wedge on the north wing, white slab with vertical-bar rail, curved blue-glass Level 3 box, open two-storey terrace on slim white columns with clear glass balustrade and LIHO TEA shopfront, huge fern-covered rain tree in roundabout',
    'realism refs techno-edge/05 (KartaView, 2021): flat wedge entrance canopy with dark faceted soffit and rounded tip on one white column, BISTRO BOX shopfront with orange burger line graphic and yellow-banded bollards',
    'OSM w730959512, w139979137: outlines',
  ],
  guesses: [
    'east and south exterior walls in plain white with high clerestory windows',
    'exact stall order and tenant names (based on 2021 reopening list)',
    'terrace furniture and stair layout inside the hall',
    'depth of the Level 3 air-conditioned glass box',
  ],
  replacesRoads: ['w542379868'],
  paving: [F.rect(-4, 38, 0, 7)],
  build(b: Builder, site: Site) {
    const main = clean(site.def('w730959512').poly),
      wing = clean(site.def('w139979137').poly);
    const westFace = new Face(F.at(0, 2.4), F.at(31, 2.4));

    // Service floor (ground level)
    const R = (u0: number, u1: number, v0: number, v1: number, r: number[]) =>
      rounded([F.at(u0, v0), F.at(u1, v0), F.at(u1, v1), F.at(u0, v1)], r);
    b.prism(main, G - 2, L2 - 0.5, WHITE, { top: false });
    b.prism(R(0, 25.9, 2.4, -1, [2, 0, 0, 0]), G - 2, L2 - 0.5, WHITE, { top: false });
    b.prism(wing, G - 2, L2 - 0.5, WHITE, { top: false });

    // BISTRO BOX shopfront with orange burger graphic & yellow-banded stainless bollards (02, 05)
    const bistro = westFace.sub(0.5, 9.5);
    b.glazing([bistro.at(0, 0.03), bistro.at(9, 0.03)], {
      y0: G + 0.1,
      y1: L2 - 0.8,
      bay: 1.5,
      glass: surf('glass', '#344c52'),
      mullion: { width: 0.08, depth: 0.08, surface: C.steel },
      collide: false,
    });
    bistro.text(b, 'BISTRO BOX', 6.2, G + 2.42, 0.32, surf('sign', '#eceae4'), { out: 0.11, spacing: 1.1, reach: 'near' });
    // Stylized orange burger line-art bars across two panes (02, 05)
    for (const dy of [1.25, 1.55, 1.85, 2.15]) {
      bistro.bar(b, 2.8, 4.4, G + dy, G + dy + 0.08, 0.06, 0.1, BURGER_ORANGE, 'near');
    }
    westFace.panel(b, 11.5, 15.5, G + 0.1, L2 - 0.9, 0.03, surf('render', '#3a3b3a'));
    westFace.panel(b, 16.5, 19.6, G + 0.1, L2 - 0.9, 0.03, C.greyLouvre);
    for (const u of [21, 23]) westFace.panel(b, u, u + 1, G + 0.1, G + 2.3, 0.03, C.dark);

    const wingFaces = faces(wing),
      road = wingFaces.reduce((m, f) => (f.n[0] < m.n[0] ? f : m)),
      front = wingFaces.reduce((m, f) => (f.n[1] > m.n[1] ? f : m));
    for (const u of [2, 5.5, 8.5]) road.panel(b, u, u + 1.4, G + 0.1, G + 2.4, 0.03, u > 8 ? surf('render', '#cfc6ae') : C.dark);
    for (const u of [13, 15]) road.panel(b, u, u + 1.7, G + 0.7, G + 2.3, 0.03, C.greyLouvre);

    // Level 2 floor slab + striped charcoal/grey/tan tile bands in the dining hall (01)
    const edge = R(-1, 31, 3.4, -2, [3, 4, 0, 0]);
    const well = F.rect(26.2, 29, 0, 3.3);
    for (const [r, holes] of [
      [main, []],
      [wing, []],
      [edge, [well]],
    ] as [P2[], P2[][]][])
      b.prism(r, L2 - (r === edge ? 0.3 : 0.55), L2, FLOOR_MID, { bottom: SOFFIT, holes });

    // Striped dining hall floor tiles in broken bands (charcoal, mid-grey, warm tan) (techno-edge/01)
    const stripes = [FLOOR_DARK, FLOOR_MID, FLOOR_TAN];
    for (let u = -18, si = 0; u < 30; u += 2.2, si++) {
      const strip = F.rect(u, u + 1.15, -21, -2.5);
      b.prism(strip, L2, L2 + 0.02, stripes[si % 3], { sides: false, reach: 'near', collide: false, occlude: false });
    }

    // Rounded west front: crisp horizontal louvre band (1.2 m high) + white slab parapet + tall grey vertical-bar balustrade (02, 04)
    const lip = R(-1.2, 32, 3.7, 1, [3, 4, 0, 0]);
    b.prism(lip, L2 - 0.6, L2 - 0.35, CANOPY_EDGE, { bottom: SOFFIT, collide: false, holes: [F.rect(26.2, 29, 1.1, 3.3)] });
    const curve = edge.filter((p) => dist2(p, F.at(31, -2)) > 1 && dist2(p, F.at(-1, -2)) > 1);
    for (let i = 0; i < curve.length - 1; i++) {
      const p = curve[i],
        q = curve[i + 1];
      if (dist2(p, q) > 34) continue;
      const s = new Face(p, q);
      blades(b, p, q, L2 - 0.3, L2 + 0.92, { step: 0.14, depth: 0.09, surface: LOUVRE });
      s.panel(b, 0, s.len, L2 - 0.3, L2 + 0.92, -0.12, C.dark);
      s.bar(b, 0, s.len, L2 + 0.92, L2 + 1.48, -0.2, 0.08, WHITE, 'always');
      b.barrier([p, q], L2 - 0.3, L2 + 1.6);
      railing(b, s, 0.05, s.len - 0.05, L2 + 1.45, 'bars', C.midGrey, -0.06);
    }

    // North wing: white parapet + long triangular silver-grey louvre wedge along stair + clear glass balustrade + open terrace (03, 04)
    road.bar(b, 0, road.len, L2 - 0.6, L2 + 1.3, -0.25, 0.04, WHITE, 'always');
    front.bar(b, 0, front.len, L2 - 0.6, L2 + 1.3, -0.25, 0.04, WHITE, 'always');
    for (const f of [road, front]) {
      f.bar(b, 0, f.len, L2 - 0.75, L2 - 0.5, 0, 0.9, CANOPY_EDGE, 'far');
      f.panel(b, 0.1, f === road ? 11 : f.len - 0.1, L2 + 1.3, L2 + 2.35, -0.1, CLEAR, 'mid');
      f.bar(b, 0.1, f === road ? 11 : f.len - 0.1, L2 + 2.32, L2 + 2.38, -0.13, -0.07, C.steel, 'near');
      b.barrier([f.a, f.b], L2 - 0.6, L2 + 2.35);
    }
    // Stepped horizontal blades forming the long triangular louvre panel on the north wing (03, 04)
    const triSteps = 9;
    for (let k = 0; k < triSteps; k++) {
      const f0 = k / triSteps,
        f1 = (k + 1) / triSteps,
        uStart = 6.5 + (18.6 - 6.5) * f0;
      blades(b, road.at(uStart, 0.06), road.at(18.6, 0.06), L2 - 0.4 + 1.8 * f0, L2 - 0.4 + 1.8 * f1, { step: 0.14, depth: 0.08, surface: LOUVRE });
    }
    road.bar(b, 11.2, road.len, L2 + 1.3, CEIL, -0.25, 0.04, WHITE, 'always');

    // Open terrace shopfront: LIHO TEA + orange-brown slatted accent wall inside (03)
    const shop = new Face(road.at(11.2, -0.2), road.at(11.2, -7));
    const shopIn = new Face(shop.b, shop.a);
    b.glazing([shopIn.a, shopIn.b], { y0: L2, y1: CEIL - 1.2, bay: 1.4, glass: surf('glass', '#38494e'), mullion: { width: 0.07, depth: 0.07, surface: C.dark } });
    shopIn.text(b, 'LIHO TEA', 1.2, L2 + 3.1, 0.72, surf('sign', '#dfe9e6'), { out: 0.15 });
    // Warm orange-brown slatted feature wall visible inside the open terrace (03)
    const terraceWall = new Face(road.at(0.6, -12.5), road.at(10.8, -12.5));
    terraceWall.bar(b, 0, terraceWall.len, L2, CEIL - 0.4, -0.15, 0.05, DRUM_A, 'mid');
    for (const f of wingFaces.filter((q) => q !== road && q !== front && q.len > 5 && q.n[0] < 0.6 && q.n[1] < 0))
      b.prism(f.rect(0, f.len, -0.25, 0), L2, CEIL, WHITE);

    // Dining hall east & south perimeter walls with high clerestory windows
    const mf = faces(main);
    for (const f of mf) {
      if (f.n[0] < -0.5) continue;
      if (f.n[1] < -0.6) continue;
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

    // Food stalls along east wall with warm timber fascia canopy strip, backlit menu boards & queue TVs (01)
    const e = mf.find((f) => f.len > 40)!,
      counter = new Face(e.at(e.len - 0.6, -3.6), e.at(8.4, -3.6)),
      w = counter.len / STALLS.length;
    STALLS.forEach(([name, tint], i) => {
      stall(b, counter, i * w, (i + 1) * w, L2, 3.1, name, tint);
      // Hanging black TV queue screen beside each stall
      counter.bar(b, i * w + w * 0.72, i * w + w * 0.92, L2 + 2.45, L2 + 2.85, 0.25, 0.34, HALL_COL, 'near');
    });
    // Continuous warm timber fascia canopy strip above the stalls (01)
    counter.bar(b, 0, counter.len, L2 + 3.0, L2 + 3.45, -3.3, 0.95, TIMBER, 'mid');

    // Curved Level 3 blue-glass air-conditioned hall (02, 04)
    const box = R(-1, 27.5, 2.6, -11, [4, 5, 0, 0]);
    const upWell = F.rect(8, 17, -8.6, -10.4);
    b.prism(box, L3 - 0.75, L3, WHITE, { bottom: surf('render', '#dadcdc'), top: TIMBER, holes: [upWell] });
    b.sweep(box, [[0, L3 - 0.75], [0.35, L3 - 0.5], [0.35, L3 - 0.08], [0.1, L3 + 0.1]], WHITE);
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
    let idx = 0;
    for (let u = 2; u < 25; u += 3.4)
      for (const v of [-0.6, -3.5, -6.5]) canteenTable(b, F.at(u, v), L3, F.yaw, idx++);

    // Open road-level stair up into Level 2
    b.stairs(F.at(27.6, 5.75), F.at(27.6, -0.42), 2.6, G, L2, C.concrete);

    // Dark hall columns wrapped by huge orange slatted drum lampshades + black pendant lamps (01)
    const inMain = (p: P2) => inside(main, p[0], p[1]);
    for (let u = -18; u < 34; u += 8.0)
      for (const v of [2.2, -5.2, -12.6, -19.5]) {
        const p = F.at(u, v);
        if (v > 0 ? u > 0 && u < 31 : inMain(p) && Math.abs(v + 5.2) > 0.4) {
          b.column(p[0], p[1], 0.3, G, CEIL, v < -6 ? HALL_COL : WHITE);
          // Orange drum lampshade around interior dining-hall columns (techno-edge/01)
          if (v < -10 && v > -21 && u > -14 && u < 26) drumShade(b, p);
        }
      }
    // Black hanging cylinder pendant lamps between drum shades (01)
    for (let u = -12; u < 24; u += 6.5)
      for (const v of [-9, -16]) {
        const p = F.at(u, v);
        if (!inMain(p)) continue;
        b.column(p[0], p[1], 0.02, CEIL - 1.5, CEIL, HALL_COL, 'near');
        b.column(p[0], p[1], 0.14, CEIL - 1.85, CEIL - 1.5, HALL_COL, 'near');
      }

    // Close-packed timber tables + white & mint-green shell chairs in the main dining hall (01)
    for (let u = -20; u < 32; u += 3.2)
      for (let v = -2.2; v > -23; v -= 2.8) {
        const p = F.at(u, v);
        if (!inMain(p) || (u > 25 && u < 30 && v > -10) || (u > 6 && u < 19 && v < -7.5 && v > -11.5)) continue;
        if (e.n[0] * (p[0] - e.a[0]) + e.n[1] * (p[1] - e.a[1]) > -5.8) continue;
        canteenTable(b, p, L2, F.yaw, idx++);
      }

    // Giant white ceiling fans (techno-edge/01, 03)
    for (const c of [road.at(5, -7), F.at(-10, -11), F.at(12, -14), F.at(28, -12)]) {
      b.column(c[0], c[1], 0.06, CEIL - 1.55, CEIL, C.steel);
      for (let k = 0; k < 6; k++)
        b.box(
          [c[0] + Math.cos((k * Math.PI) / 3) * 1.5, CEIL - 1.6, c[1] + Math.sin((k * Math.PI) / 3) * 1.5],
          [2.8, 0.04, 0.2],
          WHITE,
          { yaw: (k * Math.PI) / 3, reach: 'mid', collide: false },
        );
    }
    // Slim white round columns along the open two-storey terrace (03)
    for (const u of [0.6, 5.2, 9.8]) {
      const p = road.at(u, -0.5);
      b.column(p[0], p[1], 0.16, L2, CEIL, WHITE);
    }

    // Thin white roof over hall, box and wing, rounded at NW corner
    const roofs = [
      main,
      R(-3, 33, 5, -8, [4, 6, 0, 0]),
      rounded([road.at(-1, 1.6), road.at(road.len + 1.5, 1.6), road.at(road.len + 1.5, -16.5), road.at(-1, -16.5)], [5, 5, 0, 0]),
    ];
    for (const r of roofs) b.prism(r, CEIL, TOP, WHITE, { bottom: surf('render', '#e6e8e8'), top: C.deck, collide: false });
    b.roofPlant(main, TOP, C.greyLouvre);

    // Flat wedge drop-off canopy: grey metal edge, dark faceted soffit, rounded tip on one tall white column (05)
    const can = rounded(
      [F.at(-1, 2.5), F.at(17, 2.5), F.at(13, 9), F.at(-1, 17.5), F.at(-6.5, 16), F.at(-6.5, 8)],
      [0, 0, 6, 3, 3, 3],
    );
    b.prism(can, L2 + 1.25, L2 + 1.72, CANOPY_EDGE, { bottom: SOFFIT, top: C.deck, collide: false });
    const tip = F.at(-3, 14.3);
    b.column(tip[0], tip[1], 0.28, site.ground(tip[0], tip[1]) - 0.5, L2 + 1.25, WHITE);

    // Huge old rain tree with fern-clad trunk in the roundabout ring bed (techno-edge/03, 04)
    const treeP = F.at(28.5, 18.2),
      treeY = site.ground(treeP[0], treeP[1]);
    b.tree({ x: treeP[0], z: treeP[1], y: treeY, radius: 7.4, species: 'raintree' });
    b.column(treeP[0], treeP[1], 0.68, treeY - 0.4, treeY + 3.2, surf('timber', '#524436'), 'mid');
    // Epiphytic staghorn / bird's-nest fern cluster clinging to the upper trunk + circular shrub bed
    b.box([treeP[0], treeY + 2.3, treeP[1]], [1.85, 1.35, 1.85], surf('hedge', '#4c732e'), { reach: 'mid', collide: false });
    const bed = Array.from({ length: 14 }, (_, i): P2 => [treeP[0] + Math.cos((i / 14) * 2 * Math.PI) * 3.2, treeP[1] + Math.sin((i / 14) * 2 * Math.PI) * 3.2]);
    b.prism(bed, treeY - 0.4, treeY + 0.35, C.concrete, { reach: 'mid', collide: false });
    b.planting(bed, { y: treeY + 0.35, size: 0.9, density: 1.6 });

    // Steps down from E5 to open north side
    const top: P2 = [-505, -166.1],
      foot: P2 = [-531.5, -171.6],
      yt = site.ground(top[0], top[1]);
    b.stairs(foot, top, 2.8, L2, Math.max(yt, L2 + 0.2), C.concrete);
    const land = new Face([-541, -171.6], [-530, -173.6]);
    b.prism(clean([[-541.4, -174.5], [-531, -174.3], [-530.6, -169.6], [-541.6, -169.6]]), 38, L2, FLOOR_MID);
    railing(b, land, 0.5, land.len - 0.2, L2, 'rails', C.steel, 0.9);
    // Yellow-banded stainless bollards in front of Bistro Box (02, 05)
    for (const u of [1.5, 4.2, 6.8, 9.4]) {
      const p = westFace.at(u, 1.5);
      b.column(p[0], p[1], 0.08, G, G + 0.95, C.steel, 'near');
      b.column(p[0], p[1], 0.086, G + 0.72, G + 0.84, surf('paint', '#e8b923'), 'near');
    }
  },
});
