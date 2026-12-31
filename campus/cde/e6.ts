import { clean, defineBuilding, surf, type Builder, type P2, type Site } from '../../bake/builder.ts';
import { C, Face, blades, faces, infill, tube } from './kit.ts';

const PANEL = surf('render', '#cfcdc4'),
  STRIP = surf('render', '#55595f'),
  GLASS = surf('glass', '#2f6c98'),
  CURTAIN = surf('glass', '#3b7fa3'),
  FRAME = surf('metal', '#4e585f'),
  PERGOLA = surf('metal', '#2e3a47'),
  HOOD_GREEN = surf('metal', '#3a5753'),
  SKYLIGHT = surf('glass', '#58788a'),
  RED_PIPE = surf('metal', '#b82e2b');

export default defineBuilding({
  id: 'cde-e6',
  replaces: ['w139959760'],
  sources: [
    'realism refs e6-e8-t-lab/01, 07 (KartaView, 2023): E6 cream-white 1.2 m square panel grid with dark joints, dark grey recessed vertical strips, blue glass windows with dark louvred sun-hoods, raised E6 sign at top corner, blue curtain-wall entrance bay with flat dark blue-grey steel skylight pergola on thick round columns over entrance ramp',
    'realism refs e6-e8-t-lab/02 (KartaView, 2023): north/west corner dark green-grey metal loading bay hood, white horizontal louvre double doors, red fire hydrant risers with yellow-black bollards',
    'realism refs e6-e8-t-lab/08 (2010): long side with five rows of strip windows, roof louvres, curtain-walled section and round glass drum at north-east end',
    'OSM w139959760: outline, 7 levels',
  ],
  guesses: [
    'curtain-walled section and drum placement at the north-east end',
    'current signage beyond E6 corner letters (old DSI sign removed by 2023)',
    'east ground floor and roof plant layout',
    'pergola column positions kept clear of mapped lane',
  ],
  build(b: Builder, site: Site) {
    const ring = clean(site.def('w139959760').poly),
      [north, east, south, west] = faces(ring),
      Y = 27.5,
      H = 4.0,
      top = Y + 7 * H,
      CUT = 15;

    // North-east curtain-walled section (one storey lower) + cylindrical glass corner drum
    const low = east.rect(0, CUT, -16, 0),
      block = clean([west.a, west.b, north.at(north.len - 16), east.at(0, -16), east.at(CUT, -16), east.at(CUT), east.b]);
    b.prism(block, 19, top + 1, PANEL, { top: C.deck });
    b.storeys(low, { y0: Y - 3.5, floors: 7, floorH: H, base: 19 }, { ...infill(FRAME, CURTAIN), kind: 'curtain', bay: 1.5, sill: 0, head: H, reveal: 0.05, endPier: 0, mullion: { width: 0.06, depth: 0.08, surface: C.steel } });
    b.prism(low, Y - 3.6 + 7 * H, Y - 3 + 7 * H, PANEL, { top: C.deck });
    const dc = east.at(1.5, -3),
      drum = Array.from({ length: 20 }, (_, i): P2 => [dc[0] + Math.cos((i / 20) * 2 * Math.PI) * 5, dc[1] + Math.sin((i / 20) * 2 * Math.PI) * 5]);
    b.storeys(drum, { y0: Y - 3.5, floors: 8, floorH: H, base: 19 }, { ...infill(FRAME, CURTAIN), kind: 'curtain', bay: 1.5, sill: 0, head: H, reveal: 0.04, endPier: 0, mullion: { width: 0.06, depth: 0.08, surface: C.steel } });
    b.prism(drum, Y - 3.6 + 8 * H, Y - 2.6 + 8 * H, FRAME, { top: C.deck });

    /** Recessed blue glass window bay with dark louvred sun-hood (01, 02, 07). */
    const bay = (f: Face, u0: number, u1: number, k: number) => {
      const y = Y + k * H + 0.95;
      f.panel(b, u0, u1, y, y + 1.95, 0.02, GLASS, 'far');
      const n = Math.max(2, Math.round((u1 - u0) / 1.15));
      for (let i = 0; i <= n; i++) f.bar(b, u0 + ((u1 - u0) * i) / n - 0.03, u0 + ((u1 - u0) * i) / n + 0.03, y, y + 1.95, 0.02, 0.1, FRAME, 'near');
      f.bar(b, u0, u1, y + 1.38, y + 1.44, 0.02, 0.1, FRAME, 'near');
      // Louvred horizontal sun-hood projecting 0.78 m above each window (02, 07)
      f.bar(b, u0 - 0.12, u1 + 0.12, y + 1.96, y + 2.06, 0, 0.78, FRAME, 'mid');
      f.bar(b, u0 - 0.1, u1 + 0.1, y - 0.12, y, 0, 0.24, PANEL, 'near');
    };

    const side = (f: Face, from: number, to: number, first: number) => {
      const n = Math.round((to - from) / 7.4),
        w = (to - from) / n;
      for (let y = Y + first * H; y < top + 1; y += 2.0) f.panel(b, from, to, y, y + 0.04, 0.025, STRIP, 'near');
      for (let i = 0; i < n; i++) {
        const u = from + i * w;
        for (let k = first; k < 6; k++) bay(f, u + 0.95, u + w - 0.85, k);
        for (let q = 0; q < 4; q++) f.panel(b, u + 0.95 + (q * (w - 1.9)) / 4, u + 0.55 + ((q + 1) * (w - 1.9)) / 4, top - 2.9, top - 1.45, 0.02, C.darkGlass);
        // Dark grey recessed vertical accent strips alternating between bays (07)
        f.bar(b, u - 0.5, u + 0.5, Y + first * H, top + 1, 0, 0.12, i % 2 ? STRIP : PANEL, 'far');
        f.bar(b, u + 0.45, u + w - 0.45, top + 1.6, top + 1.7, -1.8, 0.8, FRAME, 'mid');
        blades(b, f.at(u + 0.45, 0.8), f.at(u + w - 0.45, 0.8), top + 1, top + 1.6, { step: 0.2, depth: 0.15, surface: FRAME });
      }
    };
    side(east, CUT + 1, east.len - 1, 0);
    side(west, 1, 42, 1);

    // West side ground level: recessed open undercroft behind cream columns & concrete planter wall (07)
    west.panel(b, 1, 42, Y - 4, Y + H - 0.6, 0.03, surf('render', '#4d4a45'), 'far');
    for (let u = 2; u < 43; u += 5) west.bar(b, u - 0.25, u + 0.25, 24, Y + H - 0.4, 2.2, 2.7, surf('render', '#c3bfb1'), 'mid');
    b.prism(west.rect(0.5, 42.5, 0, 3), Y + H - 0.7, Y + H - 0.2, surf('render', '#c3bfb1'), { bottom: surf('render', '#c3bfb1'), collide: false });
    for (let i = 0; i < 8; i++) {
      const f = west.sub(1 + i * 5.5, 1 + (i + 1) * 5.5, 5),
        p = f.at(2.7),
        g = site.ground(p[0], p[1]);
      f.bar(b, 0, 5.5, g - 1, Math.max(g + 1.1, Y + 0.9), -0.3, 0, surf('render', '#c9c4b5'), 'far');
      b.barrier([f.at(0), f.at(5.5)], g - 1, Math.max(g + 1.1, Y + 0.9));
      b.planting(f.rect(0.1, 5.4, -1.5, -0.4), { y: Y + 0.6, size: 1 });
      f.bar(b, 0, 5.5, g - 1, Y + 0.6, -1.7, -0.3, C.hedge, 'mid');
    }

    // Blue curtain-wall entrance bay (E0..E1) between panel piers, then taller corner panel tower (07)
    const E0 = 44,
      E1 = 53;
    west.panel(b, E0, E1, Y - 1.5, Y + 3 * H, 0.5, GLASS, 'always');
    for (let i = 0; i <= 6; i++) west.bar(b, E0 + (i * (E1 - E0)) / 6 - 0.05, E0 + (i * (E1 - E0)) / 6 + 0.05, Y - 1.5, Y + 3 * H, 0.5, 0.65, FRAME, 'near');
    for (let k = 0; k < 9; k++) west.bar(b, E0, E1, Y - 1.5 + k * 1.62, Y - 1.42 + k * 1.62, 0.5, 0.62, FRAME, 'near');
    for (const u of [E0 - 0.85, E1]) west.bar(b, u, u + 0.9, 23, top + 1, 0, 0.72, PANEL, 'far');
    west.bar(b, E0, E1, Y + 3 * H, Y + 3 * H + 0.9, 0, 0.62, PANEL, 'far');
    for (let k = 3; k < 7; k++) bay(west, E0 + 0.6, E1 - 0.4, k);

    const tower = west.rect(E1 + 1.5, west.len - 1, -9, 1.2);
    b.prism(tower, 19, top + 3.2, PANEL, { top: C.deck });
    const tf = faces(tower).find((f) => f.n[0] * west.n[0] + f.n[1] * west.n[1] > 0.9)!;
    for (let k = 0; k < 7; k++) bay(tf, 0.8, 2.6, k);
    for (const f of faces(tower)) {
      for (let y = Y; y < top + 3.2; y += 2.0) f.panel(b, 0, f.len, y, y + 0.04, 0.025, STRIP, 'near');
      for (let u = 2.0; u < f.len; u += 2.0) f.panel(b, u, u + 0.04, 24, top + 3.2, 0.025, STRIP, 'near');
    }

    // North & south ends: clean panel joints, hooded windows, E6 corner lettering (01), loading bay hood & white louvre doors (02)
    for (const f of [north, south]) {
      for (let y = Y; y < top + 1; y += 2.0) f.panel(b, 0.05, f === north ? 19 : f.len, y, y + 0.04, 0.025, STRIP, 'near');
      for (let u = 2.0; u < (f === north ? 19 : f.len); u += 2.0) f.panel(b, u, u + 0.04, Y, top + 1, 0.025, STRIP, 'near');
      for (let k = 1; k < 7; k++) bay(f, f === north ? 2.5 : f.len - 6.5, f === north ? 6.5 : f.len - 2.5, k);
    }
    // Raised dark E6 letters high on the north-west corner (01)
    north.text(b, 'E6', 1.8, top - 0.9, 1.35, STRIP, { out: 0.08, reach: 'far' });
    // Loading bay dark green-grey metal portal hood, white louvre double doors & red fire hydrant risers (02)
    const ng = site.ground(...north.at(10, 1.5));
    north.bar(b, 6.2, 12.6, ng + 3.4, ng + 4.9, 0, 3.8, HOOD_GREEN, 'far');
    north.panel(b, 7.0, 11.8, ng - 0.2, ng + 3.4, 0.04, surf('interior', '#2b2d2f'), 'mid');
    for (const u of [13.2, 16.0]) north.panel(b, u, u + 2.3, ng - 0.2, ng + 3.4, 0.04, surf('louvre', '#dcdbd4'), 'mid');
    north.bar(b, 3.6, 5.4, ng + 0.4, ng + 1.8, 0.1, 0.35, RED_PIPE, 'near');

    // Large flat dark blue-grey steel pergola with coffered skylight grid over entrance (e6-e8-t-lab/07)
    const bay6 = west.at(E1 + 8, 4),
      cy = Math.max(Y, site.ground(bay6[0], bay6[1])) + 4.4,
      can = west.rect(E1 + 2.2, west.len + 1.5, 1.2, 7.6);
    b.prism(can, cy, cy + 0.48, PERGOLA, { bottom: PERGOLA, top: PERGOLA, collide: false });
    // Coffered skylight glass panes inset in the pergola roof (07)
    for (let u = E1 + 3.2; u < west.len + 0.2; u += 2.2) {
      b.prism(west.rect(u, u + 1.7, 2.0, 6.8), cy + 0.12, cy + 0.5, SKYLIGHT, { reach: 'mid', collide: false, occlude: false });
    }
    for (const u of [E1 + 4.8, west.len - 0.8]) {
      const p = west.at(u, 2.2);
      b.column(p[0], p[1], 0.42, site.ground(p[0], p[1]) - 0.4, cy, PERGOLA, 'far');
      tube(b, west.p(u, cy - 0.18, 1.2), west.p(u, cy - 0.18, 7.2), 0.14, PERGOLA);
    }
    b.roofPlant(block, top + 1, C.greyLouvre);
  },
});
