import { clean, defineBuilding, surf, type Builder, type P2, type Site } from '../../bake/builder.ts';
import { C, Face, blades, faces, infill, tube } from './kit.ts';

const PANEL = surf('render', '#cbcac3'),
  STRIP = surf('render', '#5c6065'),
  GLASS = surf('glass', '#3f7484'),
  CURTAIN = surf('glass', '#4e8f97'),
  FRAME = surf('metal', '#56676b'),
  STEEL = surf('metal', '#3b4653');

export default defineBuilding({
  id: 'cde-e6',
  replaces: ['w139959760'],
  sources: [
    '.audit/dossiers/cde/e6-04.jpg (2023): west entrance, blue curtain-wall bay, panel tower, dark steel canopy on round columns, louvred hoods, dark grey strips, open level behind a planter wall, ramp rails',
    '.audit/dossiers/cde/e6-01.jpg (2010): long side with five rows of teal strip windows, small openings above, roof louvres, blue-green curtain section stepping down and a round glass drum at one end',
    '.audit/dossiers/cde/e6-02.jpg, e6-03.jpg (2010): blank panel end with one column of hooded windows, recessed bays with dark louvred hoods',
    'OSM w139959760: outline, 7 levels',
  ],
  guesses: ['the curtain section and drum are at the north end', 'floor heights', 'east side ground floor', 'canopy height and column places, set clear of the mapped lane'],
  build(b: Builder, site: Site) {
    const ring = clean(site.def('w139959760').poly),
      [north, east, south, west] = faces(ring),
      Y = 27.5,
      H = 3.9,
      top = Y + 7 * H,
      CUT = 15;
    // the curtain-walled north-east section is one storey lower than the panelled block
    const low = east.rect(0, CUT, -16, 0),
      block = clean([west.a, west.b, north.at(north.len - 16), east.at(0, -16), east.at(CUT, -16), east.at(CUT), east.b]);
    b.prism(block, 19, top + 1, PANEL, { top: C.deck });
    b.storeys(low, { y0: Y - 3.5, floors: 7, floorH: H, base: 19 }, { ...infill(FRAME, CURTAIN), kind: 'curtain', bay: 1.6, sill: 0, head: H, reveal: 0.05, endPier: 0, mullion: { width: 0.06, depth: 0.08, surface: C.steel } });
    b.prism(low, Y - 3.6 + 7 * H, Y - 3 + 7 * H, PANEL, { top: C.deck });
    const dc = east.at(1.5, -3),
      drum = Array.from({ length: 20 }, (_, i): P2 => [dc[0] + Math.cos((i / 20) * 2 * Math.PI) * 5, dc[1] + Math.sin((i / 20) * 2 * Math.PI) * 5]);
    b.storeys(drum, { y0: Y - 3.5, floors: 8, floorH: H, base: 19 }, { ...infill(FRAME, CURTAIN), kind: 'curtain', bay: 1.6, sill: 0, head: H, reveal: 0.04, endPier: 0, mullion: { width: 0.06, depth: 0.08, surface: C.steel } });
    b.prism(drum, Y - 3.6 + 8 * H, Y - 2.6 + 8 * H, FRAME, { top: C.deck });

    /** One recessed window bay with its louvred hood. */
    const bay = (f: Face, u0: number, u1: number, k: number) => {
      const y = Y + k * H + 0.95;
      f.panel(b, u0, u1, y, y + 1.9, 0.02, GLASS, 'far');
      const n = Math.max(2, Math.round((u1 - u0) / 1.1));
      for (let i = 0; i <= n; i++) f.bar(b, u0 + ((u1 - u0) * i) / n - 0.03, u0 + ((u1 - u0) * i) / n + 0.03, y, y + 1.9, 0.02, 0.1, FRAME, 'near');
      f.bar(b, u0, u1, y + 1.35, y + 1.4, 0.02, 0.1, FRAME, 'near');
      f.bar(b, u0 - 0.1, u1 + 0.1, y + 1.92, y + 1.98, 0, 0.75, FRAME, 'mid');
      f.bar(b, u0 - 0.1, u1 + 0.1, y - 0.12, y, 0, 0.25, PANEL, 'near');
    };
    const side = (f: Face, from: number, to: number, first: number) => {
      const n = Math.round((to - from) / 7.6),
        w = (to - from) / n;
      for (let i = 0; i < n; i++) {
        const u = from + i * w;
        for (let k = first; k < 6; k++) bay(f, u + 1, u + w - 0.9, k);
        // the top storey is a row of small openings
        for (let q = 0; q < 4; q++) f.panel(b, u + 1 + (q * (w - 2)) / 4, u + 0.5 + ((q + 1) * (w - 2)) / 4, top - 2.9, top - 1.5, 0.02, C.darkGlass);
        f.bar(b, u - 0.55, u + 0.55, Y + first * H, top + 1, 0, 0.12, i % 2 ? STRIP : PANEL, 'far');
        f.bar(b, u + 0.5, u + w - 0.5, top + 1.6, top + 1.7, -1.8, 0.8, FRAME, 'mid');
        blades(b, f.at(u + 0.5, 0.8), f.at(u + w - 0.5, 0.8), top + 1, top + 1.6, { step: 0.2, depth: 0.15, surface: FRAME });
      }
    };
    side(east, CUT + 1, east.len - 1, 0);
    side(west, 1, 42, 1);
    // west: the open level under the block, behind a planter wall
    west.panel(b, 1, 42, Y - 4, Y + H - 0.6, 0.03, surf('render', '#4d4a45'), 'far');
    for (let u = 2; u < 43; u += 5) west.bar(b, u - 0.25, u + 0.25, 24, Y + H - 0.4, 2.2, 2.7, surf('render', '#c3bfb1'), 'mid');
    b.prism(west.rect(0.5, 42.5, 0, 3), Y + H - 0.7, Y + H - 0.2, surf('render', '#c3bfb1'), { bottom: surf('render', '#c3bfb1') });
    for (let i = 0; i < 8; i++) {
      const f = west.sub(1 + i * 5.5, 1 + (i + 1) * 5.5, 5),
        p = f.at(2.7),
        g = site.ground(p[0], p[1]);
      f.bar(b, 0, 5.5, g - 1, Math.max(g + 1.1, Y + 0.9), -0.3, 0, surf('render', '#c9c4b5'), 'far');
      b.barrier([f.at(0), f.at(5.5)], g - 1, Math.max(g + 1.1, Y + 0.9));
      b.planting(f.rect(0.1, 5.4, -1.5, -0.4), { y: Y + 0.6, size: 1 });
      f.bar(b, 0, 5.5, g - 1, Y + 0.6, -1.7, -0.3, C.hedge, 'mid');
    }
    // blue curtain-wall entrance bay between two panel piers, then the taller blank tower
    const E0 = 44,
      E1 = 53;
    west.panel(b, E0, E1, Y - 1.5, Y + 3 * H, 0.5, C.blueGlass, 'always');
    for (let i = 0; i <= 6; i++) west.bar(b, E0 + (i * (E1 - E0)) / 6 - 0.05, E0 + (i * (E1 - E0)) / 6 + 0.05, Y - 1.5, Y + 3 * H, 0.5, 0.65, FRAME, 'near');
    for (let k = 0; k < 9; k++) west.bar(b, E0, E1, Y - 1.5 + k * 1.62, Y - 1.42 + k * 1.62, 0.5, 0.62, FRAME, 'near');
    for (const u of [E0 - 0.8, E1]) west.bar(b, u, u + 0.9, 23, top + 1, 0, 0.7, PANEL, 'far');
    west.bar(b, E0, E1, Y + 3 * H, Y + 3 * H + 0.9, 0, 0.6, PANEL, 'far');
    for (let k = 3; k < 7; k++) bay(west, E0 + 0.6, E1 - 0.4, k);
    const tower = west.rect(E1 + 1.5, west.len - 1, -9, 1.2);
    b.prism(tower, 19, top + 3.2, PANEL, { top: C.deck });
    const tf = faces(tower).find((f) => f.n[0] * west.n[0] + f.n[1] * west.n[1] > 0.9)!;
    for (let k = 0; k < 7; k++) bay(tf, 0.8, 2.6, k);
    for (const f of faces(tower)) {
      for (let y = Y; y < top + 3; y += H / 2) f.bar(b, 0, f.len, y, y + 0.03, 0, 0.012, STRIP, 'near');
      for (let u = 2; u < f.len; u += 2) f.bar(b, u, u + 0.03, 24, top + 3.2, 0, 0.012, STRIP, 'near');
    }
    for (const f of [north, south]) {
      for (let y = Y; y < top + 1; y += H / 2) f.bar(b, 0.05, f === north ? 19 : f.len, y, y + 0.03, 0, 0.012, STRIP, 'near');
      for (let k = 1; k < 7; k++) bay(f, f === north ? 3 : f.len - 6, f === north ? 6 : f.len - 3, k);
    }

    // steel canopy over the drop-off: a tapering slab on two round columns
    const bay6 = west.at(E1 + 8, 4),
      cy = Math.max(Y, site.ground(bay6[0], bay6[1])) + 4.4,
      can = west.rect(E1 + 3, west.len + 1.5, 1.2, 7);
    b.prism(can, cy, cy + 0.45, STEEL, { bottom: surf('louvre', '#3b4a50'), top: STEEL });
    for (const u of [E1 + 5, west.len - 1]) {
      const p = west.at(u, 1.9);
      b.column(p[0], p[1], 0.38, site.ground(p[0], p[1]) - 0.4, cy, STEEL, 'far');
      tube(b, west.p(u, cy - 0.2, 1.2), west.p(u, cy - 0.2, 6.6), 0.14, STEEL);
    }
    b.roofPlant(block, top + 1, C.greyLouvre);
  },
});
