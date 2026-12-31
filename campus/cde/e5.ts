import { clean, defineBuilding, surf, type Builder, type P3, type Site } from '../../bake/builder.ts';
import { C, Face, Frame, faces, gable, galleryBlock, globeLamp, infill, inset, pipes, railing, sunscreen, tube } from './kit.ts';

const Y0 = 44.4,
  FH = 3.8;
const YELLOW = surf('render', '#e5b82a'),
  PANEL = surf('render', '#dedfdd'),
  TILE_BANK = surf('brick', '#9a5f50'),
  QUARRY = surf('paver', '#6b2f2a'),
  TIMBER_CEIL = surf('timber', '#8a5c34'),
  TOWER_GREY = surf('render', '#8a929c'),
  DUCT = surf('metal', '#c9ced2'),
  YELLOW_FLOWER = surf('hedge', '#d4b435');

export default defineBuilding({
  id: 'cde-e5',
  replaces: ['w54583929'],
  sources: [
    'realism refs e4-e5-lt6/09, 11 (KartaView, 2023): E5 south elevation with three gallery floors, coffered waffle white soffits, thin grey steel sunshade posts and blades, bold white Y-columns, bright yellow first-level band, steep brick-tile paved bank with yellow-flowered shrubs, and sloping-top grey stair tower with 4 stacked windows between E5 and Techno Edge',
    'realism refs e4-e5-lt6/08: E5 west entrance with dark red-brown quarry tile steps, bright yellow fascia, dark timber-slat ceiling, white square columns with black-ringed globe lamps',
    'realism refs e4-e5-lt6/07, 10: E5 east end above grass bank with ENGINEERING E5 raised dark letters, grey precast panel band, vertical silver exhaust pipes, AC condenser cage, brick plant boxes and clipped kerb hedge',
    'OSM w54583929: outline',
  ],
  guesses: ['north side repeats the south gallery elevation', 'floor heights', 'roof behind gable'],
  build(b: Builder, site: Site) {
    const ring = clean(site.def('w54583929').poly),
      fs = faces(ring),
      long = (f: Face) => f.len > 25,
      south = fs.filter((f) => f.len > 25 && f.n[1] > 0),
      west = fs.filter((f) => f.n[0] < -0.8)[1],
      east = fs.filter((f) => f.n[0] > 0.8).reduce((m, f) => (f.len > m.len ? f : m));

    // Open entrance level: dark red-brown quarry tile deck, glazed core, bright yellow fascia & dark timber-slat ceiling (08, 09)
    b.prism(ring, 38, Y0, QUARRY, { top: QUARRY });
    b.storeys(inset(ring, (f) => (f.n[0] < -0.8 ? 22 : 6)), { y0: Y0, floors: 1, floorH: FH }, infill(PANEL, C.darkGlass));
    b.prism(inset(ring, () => 1.3), Y0 + FH - 1.0, Y0 + FH - 0.25, YELLOW, { bottom: TIMBER_CEIL });
    b.storeys(inset(ring, (f) => (long(f) ? 3 : 1)), { y0: Y0 + FH, floors: 1, floorH: FH }, infill(PANEL, C.darkGlass, { sill: 1.2, head: 3 }));

    const top = galleryBlock(b, ring, {
      y0: Y0 + 2 * FH,
      floors: 2,
      floorH: FH,
      depth: (f) => (long(f) ? 1.6 : 0.2),
      band: C.white,
      bandH: 0.95,
      base: Y0 + 2 * FH - 0.6,
      recipe: (_a, _c, len) => (len > 25 ? infill(C.grey, C.darkGlass) : { ...infill(C.grey, C.darkGlass), kind: 'blank' }),
      soffit: surf('concrete', '#d4d5d2'),
    });

    for (const f of fs.filter(long)) {
      sunscreen(b, f, 0.5, f.len - 0.5, Y0 + 2 * FH, 2, FH, { at: 2.6, h: 0.72, out: 1.05, every: 3.8 });
      // Coffered (waffle) white soffit ribs (transverse + longitudinal grids visible from below, 09, 11)
      for (let u = 1; u < f.len; u += 2.3) f.bar(b, u, u + 0.14, Y0 + 2 * FH - 1.1, Y0 + 2 * FH - 0.84, -2.9, -0.15, C.offWhite, 'near');
      for (const o of [-0.9, -2.1]) f.bar(b, 0.5, f.len - 0.5, Y0 + 2 * FH - 1.1, Y0 + 2 * FH - 0.86, o - 0.06, o + 0.06, C.offWhite, 'near');
      // Bold Y-shaped white columns every ~8 m supporting the deep gallery slab (09)
      for (let u = 1.5; u < f.len - 1; u += 8.2) {
        f.bar(b, u - 0.32, u + 0.32, 39, Y0 + 2 * FH - 1.6, -1.65, -0.95, C.white, 'far');
        // Angled Y-arms flaring up into the waffle soffit
        tube(b, f.p(u, Y0 + 2 * FH - 1.8, -1.3), f.p(u - 0.75, Y0 + 2 * FH - 0.85, -1.3), 0.24, C.white, 'mid', 4);
        tube(b, f.p(u, Y0 + 2 * FH - 1.8, -1.3), f.p(u + 0.75, Y0 + 2 * FH - 0.85, -1.3), 0.24, C.white, 'mid', 4);
      }
      pipes(b, f, [10.4, 38, 65].filter((u) => u < f.len), Y0 + 0.5, top, 0.05);
      railing(b, f, 0.4, f.len - 0.4, Y0, 'rails', C.rail, -0.5);
      railing(b, f, 0.3, f.len - 0.3, top + 0.1, 'rails', C.rail, -0.3);
    }

    // Low metal gable roof behind the parapet (07)
    const o = south.reduce((m, f) => (f.len > m.len ? f : m)),
      fr = new Frame(o.b, o.a);
    gable(b, fr, 5, 103, 1.8, 17, top + 0.1, 2.5, surf('metal', '#a9adae'), C.grey);

    // Steep brick-tile paved bank below E5 south + low brick wall + yellow-flowered shrubs (09, 11)
    for (const f of south) {
      const y1 = Y0 - 0.15,
        steps = Math.max(1, Math.round(f.len / 6));
      for (let i = 0; i < steps; i++) {
        const u0 = (f.len * i) / steps,
          u1 = (f.len * (i + 1)) / steps,
          low = (u: number): P3 => {
            const p = f.at(u, 4.2);
            return [p[0], site.ground(p[0], p[1]) - 0.2, p[1]];
          };
        b.face([f.p(u0, y1, 0.6), f.p(u1, y1, 0.6), low(u1), low(u0)], [f.n[0] * 0.52, 0.85, f.n[1] * 0.52], TILE_BANK, 'far');
      }
      b.barrier([f.at(0, 2.2), f.at(f.len, 2.2)], 40, Y0 - 0.3);
      b.planting(f.rect(1, f.len - 1, -0.5, 0.8), { y: Y0, size: 1.0, density: 1.6 });
      // Yellow-flowered shrub accents along the top of the brick-tile bank (09)
      for (let u = 4; u < f.len - 4; u += 7.5) {
        const p = f.at(u, 0.4);
        b.box([p[0], Y0 + 0.45, p[1]], [1.8, 0.9, 1.1], YELLOW_FLOWER, { yaw: fr.yaw, reach: 'mid', collide: false });
      }
    }

    // Sloping-top grey stair tower with 4 stacked square windows between E5 west and Techno Edge (e4-e5-lt6/11)
    const e = west ?? fs[0];
    const tw = e.rect(e.len + 0.4, e.len + 6.4, -7.2, 0.2);
    b.prism(tw, 38.5, top + 0.6, TOWER_GREY, { top: C.deck });
    // Sloping roof parapet on stair tower (11)
    const twFaces = faces(tw),
      twFront = twFaces.reduce((m, q) => (q.n[1] > m.n[1] ? q : m));
    b.face([twFront.p(0, top + 0.6, 0), twFront.p(twFront.len, top + 0.6, 0), twFront.p(twFront.len, top + 2.4, 0), twFront.p(0, top + 1.1, 0)], [twFront.n[0], 0, twFront.n[1]], TOWER_GREY, 'far');
    for (let k = 0; k < 4; k++) {
      const wy = 41.2 + k * 3.55;
      twFront.panel(b, twFront.len / 2 - 0.85, twFront.len / 2 + 0.85, wy, wy + 1.45, 0.03, C.darkGlass, 'mid');
      twFront.bar(b, twFront.len / 2 - 0.03, twFront.len / 2 + 0.03, wy, wy + 1.45, 0.03, 0.08, C.steel, 'near');
    }

    // West entrance: dark red-brown quarry tile steps, white square columns with black-ringed globe lamps (08)
    const foot = e.at(e.len / 2, 3.4),
      gy = site.ground(foot[0], foot[1]);
    b.stairs(foot, e.at(e.len / 2, 0), Math.min(8.5, e.len - 1), Math.min(gy, Y0 - 0.3), Y0, QUARRY);
    for (const u of [0.4, e.len - 0.4]) {
      e.bar(b, u - 0.38, u + 0.38, 40, Y0 + FH, -0.6, 0.12, C.white, 'far');
      // Black-ringed white globe sconce mounted on the white entrance column (08)
      const gp = e.at(u, 0.38);
      b.column(gp[0], gp[1], 0.2, Y0 + 2.35, Y0 + 2.75, surf('sign', '#f2f0e6'), 'near');
      b.column(gp[0], gp[1], 0.26, Y0 + 2.52, Y0 + 2.57, C.dark, 'near');
    }
    globeLamp(b, site, ...e.at(-1.5, 3));

    // East end (07, 10): ENGINEERING E5 raised letters, grey precast panel band, vertical silver exhaust pipes, AC cage & brick plant enclosures
    east.text(b, 'ENGINEERING E5', 3.6, Y0 + 2 * FH + 1.5, 1.0, surf('sign', '#3b3e41'), { out: 0.12, reach: 'far' });
    east.panel(b, east.len - 7.8, east.len - 4.6, Y0 + 2 * FH + 1.1, Y0 + 2 * FH + 3.1, 0.04, C.darkGlass, 'mid');
    east.bar(b, 1, east.len - 1, Y0 + 0.9, Y0 + FH - 0.2, -0.6, 0.1, surf('concrete', '#8a897f'), 'far');
    // Trio of vertical silver exhaust pipes & hanging AC condenser box (07)
    pipes(b, east, [5.6, 6.1, 6.6], Y0 + 3 * FH - 0.2, top + 0.8, 0.08, 0.14, DUCT);
    east.bar(b, 2.2, 4.6, Y0 + 3 * FH + 1.3, Y0 + 3 * FH + 2.4, 0.1, 0.9, DUCT, 'mid');
    // Brick plant boxes underneath the east end (07, 10)
    for (const u of [3, 9.5]) {
      const p = east.rect(u, u + 4.4, -3.5, 0.6);
      b.prism(p, 38, Y0 + 0.6, C.brick, { top: C.concrete });
    }
  },
});
