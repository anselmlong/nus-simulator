import { clean, defineBuilding, surf, type Builder, type P2, type Site } from '../../bake/builder.ts';
import { C, blades, facing, faces, galleryBlock, infill, pipes, sunscreen } from './kit.ts';

const GREY = surf('render', '#a1a5a7'),
  LOUVRE = surf('metal', '#5b554f'),
  WALL = surf('render', '#b9bcbc');

export default defineBuilding({
  id: 'cde-sde2',
  replaces: ['w140078560'],
  sources: [
    '.audit/dossiers/cde/sde2-01.jpg: south-east corner, white slab-band balconies with steel rails, strip windows, brown-grey louvre canopies, single-storey panelled annexe with tall gridded windows and a louvre parapet, shutter under a white awning',
    '.audit/dossiers/cde/sde2-02.jpg: yellow wall at the south-west corner, meter cupboards, louvred gate to the annexe',
    'OSM w140078560: outline, 4 levels',
  ],
  guesses: ['north and west sides repeat the south-east', 'floor heights', 'roof'],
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
      depth: (f) => (f.len > 18 ? 1.8 : f.len < 9 && facing(f.n, 109) ? 0.5 : 0.2),
      band: C.white,
      bandH: 0.75,
      base: 23,
      parapet: 0.6,
      rail: 'rails',
      railFrom: 1,
      recipe: (_a, _c, len) => (len > 17 ? infill(WALL, C.darkGlass) : { ...infill(WALL, C.darkGlass), kind: len > 7 ? 'ribbon' : 'blank' }),
      columns: { every: 6.5, size: 0.5, surface: C.white },
    });
    const fm = faces(main);
    for (const f of fm.filter((q) => q.len > 30)) {
      sunscreen(b, f, 1, f.len - 1, Y + H, 3, H, { at: 2.5, h: 0.7, out: 1.4, every: 6.5 });
      pipes(b, f, [f.len * 0.25, f.len * 0.55, f.len * 0.85], Y, top, 0.05, 0.12, C.steel);
    }

    // south end: shutter with an awning, yellow wall on the far corner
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
    end.bar(b, 0.4, 1.7, ge - 0.2, ge + 2, 0.05, 0.9, surf('metal', '#5e3227'), 'mid');
    south.panel(b, 0.1, south.len - 0.1, 22.5, Y + H - 0.7, 0.02, GREY, 'far');
    south.bar(b, south.len - 4.6, south.len, 22.5, top + 1, 0, 0.35, C.yellow, 'always');
    for (const u of [4, 9.5]) south.bar(b, u - 0.14, u + 0.14, Y + H - 1.6, Y + H - 0.65, 0, 0.9, C.white, 'near');
    for (const f of [south, end]) for (let k = 2; k < 4; k++) blades(b, f.at(0.4, 0.9), f.at(f.len * 0.55, 0.9), Y + k * H + 2.55, Y + k * H + 3.1, { step: 0.2, depth: 0.25, surface: LOUVRE });

    // annexe: grey panels, 3 by 3 windows, louvre parapet
    const AT = 34.6;
    b.prism(annexe, 25, AT, GREY, { top: C.deck });
    for (const f of faces(annexe)) {
      if (f.len < 6 || facing(f.n, 289)) continue;
      const n = Math.max(1, Math.round(f.len / 5.8)),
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
      for (let u = 0.2; u < f.len; u += 2.9) f.bar(b, u, u + 0.08, AT - 0.3, AT + 1.6, 0.18, 0.3, LOUVRE, 'near');
    }
  },
});
