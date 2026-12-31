import { clean, defineBuilding, surf, type Builder, type P3, type Site } from '../../bake/builder.ts';
import { C, Face, Frame, bladeSign, faces, gable, galleryBlock, infill, stairTower } from './kit.ts';

const WHITE = surf('render', '#e2e5e6'),
  FIN_WHITE = surf('render', '#edf0f0'),
  ROOF_TEAL = surf('metal', '#7fa6ae'),
  BRICK = surf('brick', '#7a4032'),
  GREY_CORNER = surf('render', '#7e868d'),
  E4A_NEUTRAL = surf('render', '#b8bdc0'),
  DUCT = surf('metal', '#c9ced2'),
  SHADE = surf('render', '#dfe2e4');

/**
 * Iconic E4 east end facing Kent Ridge Crescent (e4-e5-lt6/01):
 * ~8 crisp white vertical fins, 5 storeys high, each cut in S-shaped scallops floor by floor,
 * under a curved roof with a pale blue-green metal fascia edge.
 */
function scallopedEastEnd(b: Builder, f: Face, y0: number, floors: number, floorH: number) {
  const top = y0 + floors * floorH;
  const n = 8,
    step = (f.len - 1.2) / (n - 1);
  // Recessed glazed wall behind the scalloped fins
  f.panel(b, 0.2, f.len - 0.2, y0, top, 0.02, C.teal, 'far');
  for (let k = 0; k <= floors; k++) {
    f.bar(b, 0.2, f.len - 0.2, y0 + k * floorH - 0.45, y0 + k * floorH + 0.3, 0, 0.45, WHITE, 'far');
  }
  // 8 vertical fins, 0.38 m thick, projecting 1.5 m with S-scallop profile each storey (01)
  for (let i = 0; i < n; i++) {
    const u = 0.6 + i * step,
      hw = 0.19;
    for (let k = 0; k < floors; k++) {
      const ya = y0 + k * floorH,
        ym1 = ya + floorH * 0.36,
        ym2 = ya + floorH * 0.68,
        yb = ya + floorH;
      // Lower wide lobe (slab level), receding scallop notch, upper sweeping cantilever back out
      const segs: [number, number, number, number][] = [
        [ya, ym1, 1.55, 0.75],
        [ym1, ym2, 0.75, 0.95],
        [ym2, yb, 0.95, 1.55],
      ];
      for (const [za, zb, oa, ob] of segs) {
        const p = (du: number, y: number, o: number): P3 => f.p(u + du, y, o);
        // Front sloped edge of fin
        b.face([p(-hw, za, oa), p(hw, za, oa), p(hw, zb, ob), p(-hw, zb, ob)], [f.n[0], 0, f.n[1]], FIN_WHITE, 'far');
        // Two side cheeks of fin
        b.face([p(-hw, za, 0), p(-hw, za, oa), p(-hw, zb, ob), p(-hw, zb, 0)], [-f.t[0], 0, -f.t[1]], FIN_WHITE, 'mid');
        b.face([p(hw, za, 0), p(hw, zb, 0), p(hw, zb, ob), p(hw, za, oa)], [f.t[0], 0, f.t[1]], FIN_WHITE, 'mid');
      }
    }
    // Top cap of each fin
    f.bar(b, u - hw, u + hw, top - 0.15, top + 0.35, 0, 1.55, FIN_WHITE, 'mid');
  }
  // Curved barrel roof crown with pale blue-green metal fascia edge above the fins (01)
  const segs = 10,
    archH = 2.1;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs,
      t1 = (i + 1) / segs;
    const u0 = f.len * t0,
      u1 = f.len * t1;
    const yA = top + 0.6 + Math.sin(t0 * Math.PI) * archH,
      yB = top + 0.6 + Math.sin(t1 * Math.PI) * archH;
    // Pale blue-green curved fascia strip facing the road
    b.face([f.p(u0, yA - 0.55, 1.15), f.p(u1, yB - 0.55, 1.15), f.p(u1, yB, 1.15), f.p(u0, yA, 1.15)], [f.n[0], 0, f.n[1]], ROOF_TEAL, 'far');
    // Curved metal roof vault reaching back behind the facade
    b.face([f.p(u0, yA, 1.15), f.p(u1, yB, 1.15), f.p(u1, yB, -10), f.p(u0, yA, -10)], [0, 1, 0], surf('metal', '#b6bec2'), 'far');
  }
}

export default defineBuilding({
  id: 'cde-e4',
  replaces: ['w139970613', 'w139960333'],
  sources: [
    'realism refs e4-e5-lt6/01 (KartaView, 2023): E4 east end facing Kent Ridge Crescent with ~8 scalloped white vertical fins, 5 storeys high, curved roof with pale blue-green metal edge, beside plain white tower with stacked dark louvres',
    'realism refs e4-e5-lt6/02: E4 north-west corner grey panelled wall with blue E4 1ST STOREY plate, yellow loading plate, orange NUS totem E4 / 4 Engineering Drive 3, brick balconies and waffle soffit',
    'realism refs e4-e5-lt6/04, 05 (2023): E4 north elevation with white slab bands, red-brown brick infill, dark teal windows and a forest of big vertical/horizontal white-silver air ducts rising past the roof; E4A under blue renovation netting',
    'realism refs e4-e5-lt6/12 (2021): E4 south roof edge with long white metal sunshade bands on stepped brackets and round roof duct',
    'OSM w139970613, w139960333: outlines, 7 levels',
  ],
  guesses: [
    'E4A facade after its 2023 renovation (was wrapped in blue netting in March 2023; kept neutral light grey)',
    'E4 south ground level behind trees',
    'five gallery floors above Engineering Drive 3 ground',
  ],
  build(b: Builder, site: Site) {
    const e4 = clean(site.def('w139970613').poly),
      f4 = faces(e4),
      Y = 41.5,
      H = 3.9;
    const top = galleryBlock(b, e4, {
      y0: Y,
      floors: 5,
      floorH: H,
      depth: (f) => (f.len > 18 && !f.is(f4[21]) ? 1.35 : 0.15),
      band: WHITE,
      bandH: 1.05,
      base: 33,
      parapet: 0.65,
      rail: 'rails',
      railFrom: 0,
      recipe: (_a, _c, len) => (len > 18 ? infill(BRICK, C.teal, { bay: 2.6 }) : { ...infill(GREY_CORNER), kind: 'blank' }),
    });

    // Iconic east end facing Kent Ridge Crescent (f[21]): scalloped fins + curved blue-green roof + louvred tower beside it (01)
    const eastEnd = f4[21];
    if (eastEnd) scallopedEastEnd(b, eastEnd, Y, 5, H);
    // Adjacent plain white tower with stacked dark horizontal louvre openings (f[19], 01)
    const louvreTower = f4[19];
    if (louvreTower) {
      b.prism(louvreTower.rect(0, louvreTower.len, -6.5, 0.3), 34, top + 1.2, WHITE, { top: C.deck });
      for (let k = 0; k < 5; k++) {
        louvreTower.panel(b, 1.5, louvreTower.len - 1.5, Y + k * H + 0.4, Y + k * H + 3.1, 0.33, C.darkLouvre, 'far');
      }
    }

    // Long faces: brick balcony fronts, white round columns, and dense forest of white/silver air ducts on north (04, 05) + stepped sunshades on south (12)
    for (const f of f4.filter((q) => q.len > 18 && !q.is(eastEnd))) {
      const isNorth = f.n[1] < -0.3 || f.n[0] > 0.3;
      const n = Math.max(2, Math.round(f.len / 7.5)),
        w = f.len / n;
      for (let i = 0; i < n; i++) {
        for (let k = 1; k < 5; k++)
          if ((i + k) % 3) f.bar(b, i * w + 0.5, i * w + w - 0.9, Y + k * H + 0.1, Y + k * H + 1.15, -0.2, -0.04, BRICK, 'mid');
        const p = f.at(i * w, 0.35);
        b.column(p[0], p[1], 0.28, 34, top, WHITE, 'far');

        if (isNorth) {
          // Forest of big silver-white vertical risers, elbows, and roof exhaust stubs (e4-e5-lt6/04, 05)
          if (i % 2 === 0) {
            const du = i * w + 1.6;
            const dp = f.at(du, 0.55);
            b.column(dp[0], dp[1], 0.26, Y - 2.0, top + 2.2, DUCT, 'far');
            b.column(f.at(du + 0.65, 0.55)[0], f.at(du + 0.65, 0.55)[1], 0.2, Y + H, top + 1.6, DUCT, 'mid');
            // Horizontal duct manifolds along levels 2 and 3 (04, 05)
            f.bar(b, du, Math.min(f.len - 0.5, du + w * 0.95), Y + 2 * H + 2.4, Y + 2 * H + 2.95, 0.15, 0.72, DUCT, 'mid');
            f.bar(b, du, Math.min(f.len - 0.5, du + w * 0.95), Y + 3 * H + 2.35, Y + 3 * H + 2.85, 0.15, 0.65, DUCT, 'near');
          }
        } else {
          // South face (12): long white metal sunshade fascias on closely spaced stepped brackets
          for (let k = 1; k < 5; k++) {
            const sy = Y + k * H + 2.45;
            f.bar(b, i * w + 0.3, (i + 1) * w - 0.3, sy, sy + 0.65, 0.78, 0.92, SHADE, 'mid');
            for (let bu = i * w + 0.6; bu < (i + 1) * w - 0.4; bu += 3.2) {
              f.bar(b, bu, bu + 0.08, sy + 0.1, sy + 0.45, 0, 0.8, SHADE, 'near');
            }
          }
        }
      }
      // Horizontal round duct along south roof edge (12)
      if (!isNorth && f.len > 40) {
        f.bar(b, 4, f.len - 4, top + 0.85, top + 1.45, -1.6, -0.95, DUCT, 'mid');
      }
    }

    // Stair towers + E4 corner sign plates & NUS totem (02)
    for (const i of [4, 7]) {
      const f = f4[i];
      stairTower(b, f.rect(f.len * 0.15, f.len * 0.85, -4, 0.7), 34, top + 2.6, GREY_CORNER, {
        on: (q) => q.n[0] * f.n[0] + q.n[1] * f.n[1] > 0.9,
        from: Y + 2,
        step: H,
      });
    }
    // Corner wall blue E4 1ST STOREY plate + yellow loading plate + orange totem near LT6 (02)
    const nw = f4[12];
    if (nw) {
      const p = nw.at(nw.len * 0.25, 0.05),
        gy = site.ground(p[0], p[1]);
      nw.bar(b, nw.len * 0.22, nw.len * 0.22 + 0.9, gy + 1.8, gy + 2.4, 0.02, 0.06, surf('sign', '#1b5da3'), 'near');
      nw.bar(b, nw.len * 0.22 + 1.05, nw.len * 0.22 + 2.15, gy + 1.85, gy + 2.35, 0.02, 0.06, surf('sign', '#e0b42c'), 'near');
      bladeSign(b, site, nw.at(nw.len * 0.25, 2.2), nw.at(nw.len * 0.25, 16), 'E4', '4 Engineering Drive 3');
    }

    // Low metal gables behind the parapet
    for (const [i, len, d] of [
      [2, 55, 11],
      [5, 44, 9],
    ]) {
      const f = f4[i],
        fr = new Frame(f.b, f.a);
      gable(b, fr, 1.5, len, 2, d, top + 0.12, 2, surf('metal', '#8f9498'), C.grey);
    }

    // ---- E4A: neutral light grey (wrapped in temporary blue renovation netting in March 2023)
    const a = clean(site.def('w139960333').poly),
      fa = faces(a),
      YA = 33.5,
      HA = 4;
    b.storeys(a, { y0: YA + HA, floors: 6, floorH: HA, parapet: 1, base: 30 }, (_a, _c, len) =>
      len > 30 ? infill(E4A_NEUTRAL, C.teal, { bay: 2.6, sill: 1, head: 2.7, reveal: 0.2, endPier: 6 }) : { ...infill(E4A_NEUTRAL), kind: 'blank' },
    );
    const topA = YA + 7 * HA;
    b.roof(a, topA, 1, C.deck, E4A_NEUTRAL);
    for (const f of fa.filter((q) => q.len > 30)) {
      for (let k = 1; k < 7; k++) {
        const y = YA + k * HA + 2.75;
        f.bar(b, 5.5, f.len - 5.5, y, y + 0.8, 0.95, 1.08, SHADE, 'far');
        for (let u = 5.8; u < f.len - 5.5; u += 3.2) f.bar(b, u, u + 0.1, y + 0.1, y + 0.55, 0, 0.95, SHADE, 'near');
      }
      for (const u of [2.8, f.len - 2.8])
        for (let k = 1; k < 7; k++) {
          f.disc(b, u, YA + k * HA + 1.9, 0.65, 0.02, C.offWhite);
          f.disc(b, u, YA + k * HA + 1.9, 0.52, 0.04, C.teal);
        }
      for (let u = 7; u < f.len - 6; u += 7) {
        f.panel(b, u, u + 5, YA + 0.4, YA + 2.9, 0.03, C.darkGlass);
        for (let k = 0; k <= 4; k++) f.bar(b, u + k * 1.25 - 0.03, u + k * 1.25 + 0.03, YA + 0.4, YA + 2.9, 0.03, 0.09, C.steel, 'near');
      }
    }
    for (const i of [1, 4]) {
      const f = fa[i];
      for (let k = 0; k < 7; k++) f.panel(b, f.len / 2 - 1.5, f.len / 2 + 1.5, YA + k * HA + 1, YA + k * HA + 2.2, 0.03, C.teal);
    }
    b.prism(fa[4].rect(3, 13, -8, -1), topA, topA + 3, E4A_NEUTRAL, { top: C.deck });
  },
});
