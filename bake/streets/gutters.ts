import { surf, type Builder } from '../builder.ts';
import { dist2, lerp, type P2, type P3 } from '../geom.ts';
import { packSurface } from '../mesh.ts';
import type { Terrain } from '../terrain.ts';
import type { RoadDef, WorldData } from '../world.ts';
import { simplify3 } from './drape.ts';
import { atGrade, type Outline } from './outline.ts';
import { Track } from './path.ts';
import { KERB } from './kerbs.ts';
import { flat, sides } from './solids.ts';

const slot = packSurface(surf('paint', '#26282a')),
  bar = packSurface(surf('paint', '#73767a')),
  lip = packSurface(surf('concrete', '#a9a69c')),
  bed = packSurface(surf('concrete', '#5c5a52'));

/** Steel gully grating lying in the gutter (road-05): dark opening, bars across (SDRE14/2/DRA5) or, with `along`,
 *  flats running with the kerb (the AS 5 photo grating). `yaw` is the heading of the kerb. */
export function grating(b: Builder, t: Terrain, x: number, z: number, yaw: number, l: number, w: number, along = false) {
  const u: P2 = [Math.sin(yaw), Math.cos(yaw)],
    v: P2 = [u[1], -u[0]],
    m = b.lods[0],
    P = (a: number, c: number, up: number): P3 => {
      const X = x + u[0] * a + v[0] * c,
        Z = z + u[1] * a + v[1] * c;
      return [X, t.at(X, Z) + up, Z];
    },
    quad = (a0: number, a1: number, c0: number, c1: number, up: number, col: number) =>
      m.quad(P(a0, c0, up), P(a1, c0, up), P(a1, c1, up), P(a0, c1, up), [0, 1, 0], col);
  quad(-l / 2, l / 2, -w / 2, w / 2, 0.012, slot);
  if (along) {
    // flats along the grating at ~25 mm c/c (references/isb-stops/ref_01.jpg, low confidence), 10 mm wide
    const k = Math.max(3, Math.round(w / 0.025));
    for (let i = 0; i < k; i++) {
      const c = lerp(-w / 2, w / 2, (i + 0.5) / k);
      quad(-l / 2 + 0.02, l / 2 - 0.02, c - 0.005, c + 0.005, 0.018, bar);
    }
    return;
  }
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = lerp(-l / 2, l / 2, (i + 0.5) / n);
    quad(a - 0.022, a + 0.022, -w / 2, w / 2, 0.018, bar);
  }
}

const surround = packSurface(surf('concrete', '#9c998f')),
  rim = packSurface(surf('metal', '#4f4b47')),
  plate = packSurface(surf('concrete', '#7d7473'));

/** Inspection-chamber cover set flush in the kerbside footpath (references/isb-stops/ref_01.jpg, low confidence): a narrow
 *  concrete surround, a thin dark steel rim and a speckled grey plate with one joint across it. */
export function cover(b: Builder, t: Terrain, c: { x: number; z: number; yaw: number; l: number; w: number; seam: number; kerb: [number, number] }) {
  // It lies on the paving, which climbs onto the kerb top and falls back to the ground over the verge (kerbs.ts).
  const kx = c.kerb[0],
    kz = c.kerb[1],
    kl = Math.hypot(c.x - kx, c.z - kz) || 1,
    kn: P2 = [(c.x - kx) / kl, (c.z - kz) / kl],
    top = t.at(kx, kz) + KERB.FACE,
    back = (X: number, Z: number) => t.at(X, Z) - 0.03,
    pave = (X: number, Z: number) => {
      const d = (X - kx) * kn[0] + (Z - kz) * kn[1],
        g = t.at(X, Z);
      if (d <= KERB.TOP) return Math.max(g, top);
      if (d >= KERB.VERGE) return g;
      const e = [kx + kn[0] * KERB.VERGE, kz + kn[1] * KERB.VERGE];
      return Math.max(g, lerp(top - 0.005, back(e[0], e[1]), (d - KERB.TOP) / (KERB.VERGE - KERB.TOP)));
    };
  const u: P2 = [Math.sin(c.yaw), Math.cos(c.yaw)],
    v: P2 = [u[1], -u[0]],
    m = b.lods[0],
    // a cover is one flat plate: the plane through the paving at its centre, tilted with the verge across the kerb
    y0 = pave(c.x, c.z),
    dy = (pave(c.x + kn[0] * 0.2, c.z + kn[1] * 0.2) - pave(c.x - kn[0] * 0.2, c.z - kn[1] * 0.2)) / 0.4,
    ga = (t.at(c.x + u[0] * 0.3, c.z + u[1] * 0.3) - t.at(c.x - u[0] * 0.3, c.z - u[1] * 0.3)) / 0.6,
    P = (a: number, k: number, up: number): P3 => {
      const X = c.x + u[0] * a + v[0] * k,
        Z = c.z + u[1] * a + v[1] * k;
      return [X, y0 + dy * ((X - c.x) * kn[0] + (Z - c.z) * kn[1]) + ga * a + up, Z];
    },
    quad = (a0: number, a1: number, k0: number, k1: number, up: number, col: number) =>
      m.quad(P(a0, k0, up), P(a1, k0, up), P(a1, k1, up), P(a0, k1, up), [0, 1, 0], col);
  const L = c.l / 2,
    W = c.w / 2;
  quad(-L - 0.05, L + 0.05, -W - 0.05, W + 0.05, 0.006, surround);
  quad(-L, L, -W, W, 0.009, rim);
  quad(-L + 0.025, L - 0.025, -W + 0.025, W - 0.025, 0.012, plate);
  quad(c.seam - 0.008, c.seam + 0.008, -W + 0.025, W - 0.025, 0.015, rim);
}

/** A concrete channel standing just proud of the lawn: lip, wall, wet bed, wall, lip. */
function channel(b: Builder, t: Terrain, path: P2[], width: number) {
  const dense: P3[] = [];
  path.forEach((p, i) => {
    const q = path[i + 1];
    const n = q ? Math.ceil(dist2(p, q) / 1.25) : 1;
    for (let k = 0; k < (q ? n : 1); k++) {
      const x = q ? lerp(p[0], q[0], k / n) : p[0],
        z = q ? lerp(p[1], q[1], k / n) : p[1];
      dense.push([x, t.at(x, z), z]);
    }
  });
  const run = simplify3(dense, 0.03),
    plan = run.map(flat),
    h = width / 2,
    wall = Math.min(0.12, width * 0.2),
    rows = ([
      [-h, -0.1],
      [-h, 0.09],
      [-h + wall, 0.09],
      [-h + wall + 0.03, 0.03],
      [h - wall - 0.03, 0.03],
      [h - wall, 0.09],
      [h, 0.09],
      [h, -0.1],
    ] as const).map(([o, y]) => sides(plan, o).map((p): P3 => [p[0], t.at(p[0], p[1]) + y, p[1]])),
    tone = [lip, lip, bed, bed, bed, lip, lip];
  for (const m of b.lods.slice(0, 1))
    for (let k = 0; k < rows.length - 1; k++)
      for (let i = 0; i < run.length - 1; i++) {
        const out = k === 0 || k === 6,
          e = dist2(plan[i], plan[i + 1]) || 1,
          s = k === 0 ? -1 : 1,
          n: P3 = out ? [((plan[i + 1][1] - plan[i][1]) / e) * s, 0, (-(plan[i + 1][0] - plan[i][0]) / e) * s] : [0, 1, 0];
        m.quad(rows[k][i], rows[k][i + 1], rows[k + 1][i + 1], rows[k + 1][i], n, tone[k]);
      }
}

/**
 * Open drains. AS5's stands in world.busStops. Elsewhere: a guess that a 0.9 m monsoon drain runs behind the verge of
 * the public and campus roads at the foot of a bank, where it would have water to catch and nothing mapped is in its way.
 * The old build had one on both sides of every road.
 */
export function drains(b: Builder, world: WorldData, t: Terrain, o: Outline, roads: readonly RoadDef[], free: (x: number, z: number) => boolean, near: (x: number, z: number) => boolean) {
  for (const s of world.busStops) if (s.uDrain && near(s.x, s.z)) channel(b, t, s.uDrain.pts, s.uDrain.w);
  const W = 0.9,
    BACK = 2;
  for (const r of roads) {
    if ((r.kind !== 'campus' && r.kind !== 'secondary') || !atGrade(r) || !r.pts.some((p) => near(p[0], p[1]))) continue;
    const tr = new Track(r.pts);
    if (tr.length < 24) continue;
    for (const side of [1, -1]) {
      const off = (r.width / 2 + BACK) * side;
      let from = -1;
      for (let s = 3; s <= tr.length - 2; s += 1.5) {
        const p = tr.at(s, off),
          d = o.dist(p[0], p[1]),
          up = tr.at(s, off + 5 * side),
          ok = s < tr.length - 3.5 && d < -(BACK - 0.35) && t.at(up[0], up[1]) - t.at(p[0], p[1]) > 0.5 && free(p[0], p[1]);
        if (ok && from < 0) from = s;
        if (!ok && from >= 0) {
          if (s - 1.5 - from > 9) channel(b, t, tr.run(from, s - 1.5, off), W);
          from = -1;
        }
      }
    }
  }
}
