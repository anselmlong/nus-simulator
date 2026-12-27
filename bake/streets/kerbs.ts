import { surf, type Builder } from '../builder.ts';
import { dist2, edgeNormal, lerp, resample, segDist, type P2, type P3 } from '../geom.ts';
import { packSurface, type Mesh } from '../mesh.ts';
import type { Terrain } from '../terrain.ts';
import type { RoadDef } from '../world.ts';
import { simplify3 } from './drape.ts';
import { atGrade, boundCutFaces, Grid, PATHS, type Outline } from './outline.ts';

/** docs/sources/grounds.md section 4: kerb face about 0.15 m by eye, paint in blocks of about 1 m. */
const FACE = 0.15,
  TOP = 0.15,
  PAINT = 1,
  FLUSH = 0.015;
/** Guess: the verge meets the kerb's top and falls back to the surveyed ground over this much. */
const VERGE = 1.2;
/** For decals laid on the kerb top / verge (gutters.ts cover). */
export const KERB = { FACE, TOP, VERGE } as const;

/** Roads whose kerbs a photo shows painted: road-01, -03, -05, busstop-09, -10 / linkway-03, busstop-04 / sign-01 / busstop-01. */
const PAINTED = new Set(['Lower Kent Ridge Road', 'Kent Ridge Crescent', 'Clementi Road', 'Kent Ridge Drive']);
/** Way IDs whose kerbs a photo shows painted (references/temasek-hall/ref_01.jpg: service loop round the entrance island). */
const PAINTED_IDS = new Set(['w142086307', 'w146924051', 'w546178383', 'w142086311']);

const plain = packSurface(surf('concrete', '#a9a69e')),
  white = packSurface(surf('concrete', '#c0bfc5')),
  black = packSurface(surf('concrete', '#1f232d'));

/** A point of a kerb that was laid. */
export interface Stone {
  p: P2;
  /** Away from the asphalt, mitred. */
  n: P2;
}
interface Node extends Stone {
  h: number;
  verge: number;
}

/** Where a path walks off the asphalt, the kerb is flush. */
function dropped(roads: readonly RoadDef[], o: Outline): Grid<[number, number, number]> {
  const g = new Grid<[number, number, number]>(4);
  for (const r of roads) {
    if (!PATHS.has(r.kind) || !atGrade(r)) continue;
    const p = resample(r.pts, 0.5);
    let was = o.dist(p[0][0], p[0][1]) > 0;
    for (let i = 1; i < p.length; i++) {
      const now = o.dist(p[i][0], p[i][1]) > 0;
      if (now !== was) {
        const [x, z] = p[i],
          half = r.width / 2;
        g.add([x, z, x, z], [x, z, half], half + 1.5);
      }
      was = now;
    }
  }
  return g;
}

/**
 * Kerb stones, plus the strip of verge that carries the ground up to their top. The verge goes into `verge`, which the
 * ground tiles draw with their own shader, so grass and paving run right up to the stone. Returns the runs of stone.
 */
export function kerbs(
  b: Builder,
  verge: Mesh,
  t: Terrain,
  o: Outline,
  roads: readonly RoadDef[],
  inBuilding: (x: number, z: number) => boolean,
  near: (x: number, z: number, pad?: number) => boolean,
): Stone[][] {
  const laid: Stone[][] = [],
    gaps = dropped(roads, o),
    open = new Grid<{ a: P2; b: P2; half: number }>(8);
  // Asphalt runs on under a deck, into a tunnel, or off the world border: no kerb across the mouth.
  for (const r of roads)
    if (!PATHS.has(r.kind) && (r.bridge || r.tunnel))
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [a, c] = [r.pts[i], r.pts[i + 1]],
          half = r.width / 2 + 0.3;
        open.add([Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[0], c[0]), Math.max(a[1], c[1])], { a, b: c, half }, half);
      }
  for (const { a, b: c } of boundCutFaces(roads))
    open.add([Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[0], c[0]), Math.max(a[1], c[1])], { a, b: c, half: 0.7 }, 0.7);
  const node = (p: P2, n: P2): Node | null => {
    if (!near(p[0], p[1]) || inBuilding(p[0], p[1])) return null;
    if (open.at(p[0], p[1]).some((s) => segDist(p[0], p[1], s.a, s.b) < s.half)) return null;
    const at = o.owner(p[0] - n[0] * 0.2, p[1] - n[1] * 0.2);
    if (at?.kind === 'expressway') return null;
    let h = FACE;
    for (const [x, z, half] of gaps.at(p[0], p[1])) h = Math.min(h, lerp(FLUSH, FACE, Math.min(1, Math.max(0, dist2(p, [x, z]) - half))));
    // Between two close kerbs there is no room for the verge to fall.
    let v = VERGE;
    while (v > 0.2 && -o.dist(p[0] + n[0] * v, p[1] + n[1] * v) < v * 0.9) v -= 0.25;
    return { p, n, h, verge: Math.max(v, TOP + 0.02) };
  };
  for (const ring of o.rings) {
    if (!ring.some((p) => near(p[0], p[1], 40))) continue;
    const pts: P2[] = [],
      cut = o.cut.has(ring);
    ring.forEach((a, i) => pts.push(...(cut && i === ring.length - 1 ? [a] : resample([a, ring[(i + 1) % ring.length]], 2).slice(0, -1))));
    const k = pts.length,
      nodes = pts.map((p, i) => {
        const u = edgeNormal(pts[(i + k - 1) % k], p),
          v = edgeNormal(p, pts[(i + 1) % k]),
          x = u[0] + v[0],
          z = u[1] + v[1],
          m = Math.min(1.6, 2 / Math.max(0.2, x * x + z * z));
        return cut && (!i || i === k - 1) ? null : node(p, [x * m, z * m]);
      });
    // Start after a gap, if there is one, so no run wraps past the end of the list.
    const first = Math.max(0, nodes.indexOf(null));
    let run: Node[] = [];
    for (let i = 0; i <= k; i++) {
      const q = nodes[(first + i) % k];
      if (q) run.push(q);
      if (!q || i === k) {
        if (run.length > 1) {
          emit(b.lods[0], verge, t, o, run);
          laid.push(run);
        }
        run = [];
      }
    }
  }
  return laid;
}

function emit(m: Mesh, verge: Mesh, t: Terrain, o: Outline, run: Node[]) {
  // Guess: the paint carries on round the corner into a side road, as the kerb itself does.
  const isPainted = (p: P2, n: P2) => o.along(p[0] - n[0] * 0.25, p[1] - n[1] * 0.25).some((r) => PAINTED.has(r.name ?? '') || PAINTED_IDS.has(r.id));
  // Heights follow the creases of the ground only as closely as the eye can tell.
  const dense: (Node & { y: number })[] = [];
  run.forEach((a, i) => {
    const c = run[i + 1];
    dense.push({ ...a, y: t.at(a.p[0], a.p[1]) });
    if (!c) return;
    const L = dist2(a.p, c.p),
      n = Math.ceil(L / 1.2);
    for (let j = 1; j < n; j++) {
      const q = j / n,
        p: P2 = [lerp(a.p[0], c.p[0], q), lerp(a.p[1], c.p[1], q)];
      dense.push({ p, n: [lerp(a.n[0], c.n[0], q), lerp(a.n[1], c.n[1], q)], h: lerp(a.h, c.h, q), verge: lerp(a.verge, c.verge, q), y: t.at(p[0], p[1]) });
    }
  });
  const by = new Map(dense.map((d) => [`${d.p}`, d])),
    kept = simplify3(dense.map((d): P3 => [d.p[0], d.y + d.h, d.p[1]]), 0.025).map((p) => by.get(`${[p[0], p[2]]}`)!);
  const at = (d: (typeof kept)[0], out: number, y: number): P3 => [d.p[0] + d.n[0] * out, y, d.p[1] + d.n[1] * out];
  let s = 0;
  for (let i = 0; i < kept.length - 1; i++) {
    const a = kept[i],
      c = kept[i + 1],
      L = dist2(a.p, c.p),
      paint = isPainted([(a.p[0] + c.p[0]) / 2, (a.p[1] + c.p[1]) / 2], [(a.n[0] + c.n[0]) / 2, (a.n[1] + c.n[1]) / 2]);
    const cuts = [0, 1];
    if (paint) for (let k = Math.ceil(s / PAINT) * PAINT; k < s + L; k += PAINT) cuts.push((k - s) / L);
    cuts.sort((p, q) => p - q);
    const mix = (q: number): (typeof kept)[0] =>
      q === 0
        ? a
        : q === 1
          ? c
          : {
              p: [lerp(a.p[0], c.p[0], q), lerp(a.p[1], c.p[1], q)],
              n: [lerp(a.n[0], c.n[0], q), lerp(a.n[1], c.n[1], q)],
              h: lerp(a.h, c.h, q),
              verge: lerp(a.verge, c.verge, q),
              y: lerp(a.y, c.y, q),
            };
    for (let j = 0; j < cuts.length - 1; j++) {
      if (cuts[j + 1] - cuts[j] < 1e-4) continue;
      const e = mix(cuts[j]),
        f = mix(cuts[j + 1]),
        col = !paint ? plain : Math.floor((s + (L * (cuts[j] + cuts[j + 1])) / 2) / PAINT) % 2 ? black : white,
        N = edgeNormal(a.p, c.p);
      m.quad(at(e, 0, e.y - 0.08), at(f, 0, f.y - 0.08), at(f, 0, f.y + f.h), at(e, 0, e.y + e.h), [-N[0], 0, -N[1]], col);
      m.quad(at(e, 0, e.y + e.h), at(f, 0, f.y + f.h), at(f, TOP, f.y + f.h), at(e, TOP, e.y + e.h), [0, 1, 0], col);
    }
    s += L;
  }
  // The verge ends just under the ground, or level where a second kerb stands close by.
  const row = kept.map((d) => {
    const back = at(d, d.verge, 0),
      tight = d.verge < VERGE - 0.01,
      g = t.at(back[0], back[2]),
      up = ((): P3 => {
        const e = 2.5,
          x = t.at(d.p[0] - e, d.p[1]) - t.at(d.p[0] + e, d.p[1]),
          z = t.at(d.p[0], d.p[1] - e) - t.at(d.p[0], d.p[1] + e),
          l = Math.hypot(x, 2 * e, z);
        return [x / l, (2 * e) / l, z / l];
      })();
    const i = verge.vert(at(d, TOP, d.y + d.h - 0.005), up, 0);
    verge.vert([back[0], g + (tight ? d.h - 0.01 : -0.03), back[2]], up, 0);
    return i;
  });
  for (let i = 0; i < row.length - 1; i++) {
    verge.tri(row[i], row[i + 1], row[i + 1] + 1);
    verge.tri(row[i], row[i + 1] + 1, row[i] + 1);
  }
}
