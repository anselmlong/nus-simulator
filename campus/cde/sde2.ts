import { clean, defineBuilding, surf, type Builder, type P2, type Site } from '../../bake/builder.ts';
import { C, Face, blades, facing, faces, galleryBlock, infill, pipes, sunscreen } from './kit.ts';

const GREY = surf('render', '#a1a5a7'),
  LOUVRE = surf('metal', '#5b554f'),
  WALL = surf('render', '#b9bcbc');

const WALL_W = 12.5;

export default defineBuilding({
  id: 'cde-sde2',
  replaces: ['w140078560'],
  sources: [
    '.audit/dossiers/cde/sde2-01.jpg: south-east corner, white slab-band balconies with steel rails, strip windows, brown-grey louvre canopies, single-storey panelled annexe with tall gridded windows and a louvre parapet, shutter under a white awning',
    '.audit/dossiers/cde/sde2-02.jpg: yellow wall at the south corner, meter cupboards, louvred gate to the annexe',
    'realism refs sde2-celc/04 (KartaView, 9 March 2023, CC BY-SA): the south wall is flat yellow from the ground to the roof, with a pale green window panel whose lower corner is rounded, and a white downpipe',
    'OSM w140078560: outline, 4 levels',
  ],
  guesses: ['how far the yellow wall runs west (read as 12.5 m); what its green panel is made of', 'north and west sides repeat the south-east', 'floor heights', 'roof'],
  build(b: Builder, site: Site) {
    const r = clean(site.def('w140078560').poly),
      Y = 26.8,
      H = 3.9,
      main: P2[] = [r[0], r[1], r[2], r[5], r[6], r[7], r[8], r[9]],
      annexe: P2[] = [r[2], r[3], r[4], r[5]];
    const top = galleryBlock(b, main, {
      y0: Y,
      floors: 4,
      floorH: H,
      depth: (f) => (f.len > 18 ? 1.8 : f.len < 9 && facing(f.n, 109) ? 1.4 : 0.2),
      band: C.white,
      bandH: 0.75,
      base: 23,
      parapet: 0.6,
      rail: 'rails',
      railFrom: 1,
      recipe: (_a, _c, len) => (len > 17 ? infill(WALL, C.darkGlass) : { ...infill(WALL, C.darkGlass), kind: len > 5 ? 'ribbon' : 'blank' }),
      columns: { every: 6.5, size: 0.5, surface: C.white },
    });
    const fm = faces(main);
    for (const f of fm.filter((q) => q.len > 30)) {
      sunscreen(b, f, 1, f.len - 1, Y + H, 3, H, { at: 2.5, h: 0.7, out: 1.4, every: 6.5 });
      pipes(b, f, [f.len * 0.25, f.len * 0.55, f.len * 0.85], Y, top, 0.05, 0.12, C.steel);
    }

    // south end: shutter with an awning, yellow wall round the corner
    const south = fm.find((f) => facing(f.n, 199, 8) && f.len > 18)!,
      end = fm.find((f) => facing(f.n, 109, 8) && f.len < 9 && f.a[1] > -60)!,
      g = (f: typeof south, u: number) => {
        const p = f.at(u, 0.5);
        return site.ground(p[0], p[1]);
      };
    const ge = g(end, 4);
    end.panel(b, 0.2, end.len - 0.1, 24, Y + H - 0.7, 0.02, GREY, 'far');
    end.panel(b, 2, 6.4, ge - 0.2, ge + 3, 0.05, C.shutter, 'far');
    b.face([end.p(1.2, ge + 3.6, 0), end.p(7.4, ge + 3.6, 0), end.p(7.4, ge + 3.2, 1.3), end.p(1.2, ge + 3.2, 1.3)], [end.n[0] * 0.3, 0.95, end.n[1] * 0.3], surf('louvre', '#e2e4e4'), 'mid');
    const cupboard = surf('metal', '#5b2c20');
    for (const u of [0.15, 1.35]) {
      end.bar(b, u, u + 1.1, ge - 0.2, ge + 2, 0.25, 1.35, cupboard, 'mid');
      end.panel(b, u + 0.12, u + 0.98, ge + 1.35, ge + 1.85, 1.37, surf('timber', '#b98a5c'), 'near');
      end.panel(b, u + 0.54, u + 0.56, ge, ge + 1.95, 1.375, C.sign, 'near');
    }
    south.panel(b, 0.1, south.len - 0.1, 22.5, Y + H - 0.7, 0.02, GREY, 'far');
    yellowWall(b, south, top + 1);
    for (const u of [13.6, 17.5]) south.bar(b, u - 0.14, u + 0.14, Y + H - 1.6, Y + H - 0.65, 0, 0.9, C.white, 'near');
    for (const f of [south, end]) for (let k = 2; k < 4; k++) blades(b, f.at(f === south ? WALL_W + 0.4 : 0.4, 0.9), f.at(f === south ? f.len - 0.4 : f.len * 0.9, 0.9), Y + k * H + 2.55, Y + k * H + 3.1, { step: 0.2, depth: 0.25, surface: LOUVRE });

    // annexe: grey panels, 3 by 3 windows, louvre parapet
    const AT = 33.8;
    b.prism(annexe, 25, AT, GREY, { top: C.deck });
    for (const f of faces(annexe)) {
      if (f.len < 6 || facing(f.n, 289)) continue;
      if (facing(f.n, 199)) {
        // South end of the annexe: one wide shutter under a striped awning (sde2-celc 02).
        const y = g(f, 3);
        f.panel(b, 0.7, f.len - 0.5, y - 0.3, y + 3, 0.04, C.shutter, 'far');
        for (let k = 0; k < 12; k++)
          b.face([f.p(0.4 + k * 0.45, y + 3.9, 0), f.p(0.85 + k * 0.45, y + 3.9, 0), f.p(0.85 + k * 0.45, y + 3.2, 1.7), f.p(0.4 + k * 0.45, y + 3.2, 1.7)], [f.n[0] * 0.35, 0.94, f.n[1] * 0.35], k % 2 ? C.white : C.grey, 'mid');
        blades(b, f.at(0, 0.35), f.at(f.len, 0.35), AT + 0.1, AT + 1.5, { step: 0.18, depth: 0.12, surface: LOUVRE });
        continue;
      }
      const n = Math.max(1, Math.round(f.len / 4.7)),
        w = f.len / n;
      for (let i = 0; i < n; i++) {
        const u = i * w + w / 2,
          y0 = Math.max(g(f, u) + 0.9, 29),
          y1 = Math.min(y0 + 3.1, AT - 0.5);
        f.panel(b, u - 1.2, u + 1.2, y0, y1, 0.03, C.darkGlass, 'far');
        for (let k = 0; k <= 3; k++) {
          f.bar(b, u - 1.23 + k * 0.8, u - 1.17 + k * 0.8, y0, y1, 0.03, 0.1, LOUVRE, 'near');
          f.bar(b, u - 1.2, u + 1.2, y0 + ((y1 - y0) * k) / 3 - 0.03, y0 + ((y1 - y0) * k) / 3 + 0.03, 0.03, 0.1, LOUVRE, 'near');
        }
        f.bar(b, i * w - 0.015, i * w + 0.015, 25, AT, 0, 0.012, C.slate, 'near');
      }
      pipes(b, f, [w * 0.95, f.len - 0.7], 25, AT, 0.03, 0.08, C.rail);
      blades(b, f.at(0, 0.35), f.at(f.len, 0.35), AT + 0.1, AT + 1.5, { step: 0.18, depth: 0.12, surface: LOUVRE });
      f.panel(b, 0, f.len, AT + 0.05, AT + 1.5, 0.3, surf('metal', '#443e3a'), 'near');
      for (let u = 0.2; u < f.len; u += 2.9) f.bar(b, u, u + 0.08, AT - 0.3, AT + 1.6, 0.18, 0.3, LOUVRE, 'near');
    }
  },
});

/** The yellow wall stands forward of the galleries from the east corner; the green window panel hangs on its upper half. */
function yellowWall(b: Builder, f: Face, top: number) {
  const yellow = surf('render', '#F2D21A'),
    green = surf('metal', '#B9DDD2'),
    line = surf('metal', '#7FA9A2'),
    glass = surf('glass', '#5F8C8C'),
    [u0, u1, y0, y1, o] = [0.9, 8.1, 32.8, top - 0.7, 0.75],
    r = 1.3;
  f.bar(b, -0.05, WALL_W, 22.5, top, 0, 0.4, yellow, 'always');
  for (const y of [31, 35, 39]) f.panel(b, 0, WALL_W, y, y + 0.03, 0.41, surf('render', '#C9AC1C'), 'near');
  // Panel outline with rounded lower corners, as a fan.
  const arc = (cu: number, s: number): [number, number][] => Array.from({ length: 6 }, (_, i) => [cu + s * r * Math.cos((i / 5) * (Math.PI / 2)), y0 + r - r * Math.sin((i / 5) * (Math.PI / 2))]);
  const edge: [number, number][] = [[u0, y1], ...arc(u0 + r, -1), ...arc(u1 - r, 1).reverse(), [u1, y1]];
  for (let i = 0; i + 1 < edge.length; i++) {
    const [p, q] = [edge[i], edge[i + 1]];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-3) continue;
    b.face([f.p((u0 + u1) / 2, y1, o), f.p(p[0], p[1], o), f.p(q[0], q[1], o)], [f.n[0], 0, f.n[1]], green, 'always');
    const [du, dy] = [q[0] - p[0], q[1] - p[1]],
      s = Math.sign((p[0] - (u0 + u1) / 2) * dy - (p[1] - (y0 + y1) / 2) * du) || 1;
    b.face([f.p(p[0], p[1], 0.4), f.p(q[0], q[1], 0.4), f.p(q[0], q[1], o), f.p(p[0], p[1], o)], [(f.t[0] * dy) * s, -du * s, (f.t[1] * dy) * s], green, 'far');
  }
  for (let y = y0 + 1.1; y < y1; y += 1.1) f.bar(b, u0, u1, y, y + 0.05, o, o + 0.05, line, 'mid');
  for (const y of [y0 + 1.35, y0 + 4.65]) for (let i = 0; i < 4; i++) f.panel(b, u0 + 0.5 + i * 1.6, u0 + 1.85 + i * 1.6, y, y + 1.6, o + 0.02, glass, 'far');
  f.bar(b, WALL_W + 0.02, WALL_W + 0.16, 25.5, top, 0.2, 0.36, C.white, 'mid');
}
