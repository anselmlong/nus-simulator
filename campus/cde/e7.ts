import { clean, defineBuilding, fillet, surf, type Builder, type P2, type Site } from '../../bake/builder.ts';
import { C, bladeSign, faces, fins, infill, inset, railing } from './kit.ts';

const FIN = surf('metal', '#775c63'),
  WALL = surf('metal', '#56383d'),
  PALE = surf('render', '#b9bfc1'),
  BAND = surf('louvre', '#4a4849'),
  SOFFIT = surf('render', '#9c958a');

export default defineBuilding({
  id: 'cde-e7',
  replaces: ['w1060426986'],
  sources: [
    '.audit/dossiers/cde/e7-01.jpg: west corner, terracotta-coloured fins, curved pale planter with climbers, dark louvre band, open undercroft on round columns, bike racks, block sign',
    'OSM w1060426986: outline, 8 levels',
  ],
  guesses: ['the other three sides repeat the fins of the west corner', 'the taller block at the north-east', 'roof', 'floor heights'],
  grades: [{ ring: [[-377.2, -233], [-352, -245.3], [-331, -199.5], [-353.5, -186.5]], y: 28.7, falloff: 4 }],
  build(b: Builder, site: Site) {
    const ring = clean(site.def('w1060426986').poly),
      body = fillet(ring, [2.5, 1.5, 1.5, 1.5]),
      [north, east, south, west] = faces(ring),
      Y = 28.9,
      L1 = Y + 5.6,
      H = 3.6,
      top = L1 + 7 * H;

    // open undercroft: paved deck on a plinth, a solid core set well back
    b.prism(ring, 20, Y, C.concrete, { top: surf('paver', '#c4c5c3') });
    const core = inset(ring, (f) => (f.is(north) ? 14 : f.is(west) ? 17 : f.is(east) ? 8 : 0.4));
    b.prism(core, 22, L1, surf('render', '#6f6660'));
    b.prism(body, L1 - 1.9, L1 - 0.5, BAND, { bottom: SOFFIT });
    b.prism(body, L1 - 0.5, L1 - 0.25, C.steel);
    for (const [f, d] of [
      [north, 1.3],
      [west, 1.3],
      [east, 1.3],
    ] as const) {
      const n = Math.round(f.len / 9);
      for (let i = 0; i <= n; i++) {
        const p = f.at(1.4 + ((f.len - 2.8) * i) / n, -d);
        b.column(p[0], p[1], 0.55, Y - 0.1, L1 - 1.8, C.offWhite, 'far');
      }
    }
    // the deck stands above the falling road on the north and east
    railing(b, north, 16, north.len - 0.2, Y, 'rails', C.rail);
    railing(b, east, 0.2, east.len - 14, Y, 'rails', C.rail);

    // set-back wall, then fin-clad panels that stop short of the west corner
    const wall = inset(ring, () => 0.7);
    b.storeys(wall, { y0: L1, floors: 7, floorH: H, parapet: 0.6 }, { ...infill(surf('render', '#7b8083'), C.darkGlass, { sill: 0.6, head: 3, bay: 2.2 }) });
    b.roof(wall, top + 0.2, 0.4, C.deck, C.steel);
    for (const [f, u0, u1] of [
      [north, 9, north.len - 0.6],
      [east, 0.6, east.len - 0.6],
      [south, 0.6, south.len - 0.6],
      [west, 0.6, west.len - 9],
    ] as const) {
      const n = Math.max(1, Math.round((u1 - u0) / 12)),
        w = (u1 - u0) / n;
      for (let i = 0; i < n; i++) {
        const a = u0 + i * w,
          z = a + w - 0.7;
        f.bar(b, a, z, L1 + 0.2, top + 1.1, -0.55, -0.05, WALL, 'far');
        fins(b, f, a, z, L1 + 0.2, top + 1.1, 0.5, 0.09, -0.05, 0.28, FIN, surf('louvre', FIN.hex));
        // pale open louvres where the panels meet the floors above
        for (const k of [2.6, 5.4]) f.bar(b, a, z, L1 + k * H, L1 + k * H + 0.55, 0.05, 0.33, C.steel, 'mid');
      }
    }

    // curved planter tray and climbers round the west corner
    const at: P2[] = [north.at(9, -0.1), north.at(9, -1.6), west.at(west.len - 9, -1.6), west.at(west.len - 9, -0.1), west.at(west.len, 0)],
      tray = fillet(clean(at), clean(at).map((p) => (Math.hypot(p[0] - ring[0][0], p[1] - ring[0][1]) < 0.3 ? 2.5 : 0)));
    b.prism(tray, L1 - 0.25, L1 + 1.3, PALE, { top: C.hedge, bottom: PALE });
    b.planting(tray, { y: L1 + 1.2, size: 1.2, density: 1.6 });
    for (const [f, from] of [
      [north, 2.2],
      [west, west.len - 8.8],
    ] as const)
      for (let i = 0; i < 15; i++) {
        const u = from + i * 0.45,
          r = Math.abs(Math.sin(i * 12.99 + from)),
          w = 0.12 + 0.2 * Math.abs(Math.sin(i * 7.3 + from));
        f.bar(b, u - w, u + w, L1 + 1.3, L1 + 2.2 + r * 5.5, -0.62 + 0.15 * r, -0.4 + 0.2 * r, surf('hedge', i % 3 ? '#5c7340' : '#48602f'), 'mid');
        if (i % 3 === 0) f.bar(b, u - 0.04, u + 0.04, L1 + 1.3, top, -0.6, -0.52, C.steel, 'near');
      }
    for (let k = 2; k < 7; k += 2) b.prism(tray, L1 + k * H - 0.15, L1 + k * H + 0.35, PALE, { bottom: PALE });

    // taller solid block at the north-east
    b.prism(north.rect(north.len - 11, north.len - 0.5, -12, -0.4), top, top + 4, WALL, { top: C.deck });
    b.roofPlant(inset(ring, () => 8), top + 0.2, C.greyLouvre);

    // bike racks and the block sign beside the west corner
    const wide = west.sub(west.len - 12, west.len - 4, -5);
    for (let i = 0; i < 8; i++) {
      wide.bar(b, i, i + 0.06, Y, Y + 1.3, -0.03, 0.03, C.steel, 'near');
      wide.bar(b, i, i + 0.06, Y + 1.25, Y + 1.31, -0.9, 0.9, C.steel, 'near');
    }
    bladeSign(b, site, [-380.2, -234.6], [-396, -239], 'E7', '15 Kent Ridge Crescent');
  },
});
