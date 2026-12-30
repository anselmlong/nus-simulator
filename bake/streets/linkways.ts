import { surf, type Builder, type Surface } from '../builder.ts';
import { clamp, dist2, edgeNormal, inside, lerp, segDist, type P2, type P3, type Ring } from '../geom.ts';
import { packSurface, type Mesh } from '../mesh.ts';
import type { Occluders } from '../occluders.ts';
import type { Terrain } from '../terrain.ts';
import type { RoadDef } from '../world.ts';
import { deckAt, type DeckPlan } from './decks.ts';
import { dropDoubles, planJoins, SHARPEST, splitCovers, type Cover } from './joins.ts';
import type { Outline } from './outline.ts';
import type { Flight } from './stairs.ts';
import type { Passages } from './passages.ts';
import { pole } from './solids.ts';

/**
 * The covered walks photographed on campus (docs/sources/grounds.md section 1). Sizes are by eye from those photos.
 * `section` is the roof from left eave to right eave as [share of the width, height above the eave].
 */
interface Style {
  /** Underside of the eave above the path. LTA asks for 2.4 m at least. */
  clear: number;
  section: P2[];
  /** Depth of the edge beam. */
  fascia: number;
  bay: number;
  roof: Surface;
  under: Surface;
  frame: Surface;
  post: { size: number; round: boolean; sides: (1 | -1)[]; pad?: number; rings?: boolean };
  /** Cross ribs per bay. */
  ribs: number;
  overhang: number;
}
const arc = (rise: number, n: number): P2[] => Array.from({ length: n + 1 }, (_, i) => [i / n - 0.5, rise * (1 - 4 * (i / n - 0.5) ** 2)]);
const steel = surf('metal', '#3d4c57'),
  STYLES = {
    /** Type C: linkway-05 and -06, and references/biz-old/ref_03.jpg. The commonest, so also the default (a guess elsewhere). */
    arch: {
      clear: 2.6, section: arc(0.32, 6), fascia: 0.16, bay: 4.2, ribs: 3, overhang: 0.25,
      roof: surf('render', '#b9beb4'), under: surf('render', '#a0a698'), frame: steel,
      post: { size: 0.15, round: false, sides: [1, -1], pad: 0.4 },
    },
    /** Type A: linkway-01, busstop-09. */
    blue: {
      clear: 2.65, section: [[-0.5, 0], [0.5, 0]], fascia: 0.4, bay: 4.2, ribs: 0, overhang: 0.45,
      roof: surf('render', '#c9cac4'), under: surf('render', '#cfcdbd'), frame: surf('metal', '#1d4a7c'),
      post: { size: 0.36, round: true, sides: [1, -1], rings: true },
    },
    /** Type B: linkway-04. One row of posts under a low-pitched sheet. */
    orange: {
      clear: 2.55, section: [[-0.5, 0.34], [0.5, 0]], fascia: 0.14, bay: 3.5, ribs: 2, overhang: 0.2,
      roof: surf('render', '#a9998a'), under: surf('render', '#c5802f'), frame: surf('metal', '#59687a'),
      post: { size: 0.2, round: true, sides: [-1], pad: 0.45 },
    },
    /** Type E: linkway-03 and -07. */
    vault: {
      clear: 2.5, section: arc(0.55, 6), fascia: 0.1, bay: 4, ribs: 2, overhang: 0.3,
      roof: surf('metal', '#cfd6db'), under: surf('metal', '#8b8f8d'), frame: surf('metal', '#3a3634'),
      post: { size: 0.12, round: false, sides: [1, -1] },
    },
    /** references/utown-colleges/ref_01.jpg: a thin dark-edged slab on slim square posts. */
    slab: {
      clear: 2.8, section: [[-0.5, 0], [0.5, 0]], fascia: 0.2, bay: 4.2, ribs: 0, overhang: 0.3,
      roof: surf('metal', '#8f9391'), under: surf('render', '#d5d6d2'), frame: surf('metal', '#5b5f60'),
      post: { size: 0.14, round: false, sides: [1, -1] },
    },
    /** collegelink-01, linkway-02: flat panels wider than the deck, on one row of columns by the road. */
    link: {
      clear: 2.9, section: [[-0.5, 0], [0.5, 0]], fascia: 0.25, bay: 4.5, ribs: 0, overhang: 0.7,
      roof: surf('metal', '#6e7166'), under: surf('metal', '#a5a299'), frame: surf('metal', '#847872'),
      post: { size: 0.3, round: true, sides: [1] },
    },
    /** Type D: linkway-08, a wide sheet on concrete columns where a walk crosses a road. */
    over: {
      clear: 4.6, section: arc(0.7, 6), fascia: 0.35, bay: 5, ribs: 3, overhang: 0.6,
      roof: surf('render', '#b6a690'), under: surf('render', '#c0ae97'), frame: surf('metal', '#3a3d41'),
      post: { size: 0.5, round: true, sides: [1, -1] },
    },
  } satisfies Record<string, Style>;

/** Where each photographed type stands, by the camera points in grounds.md: [x0, z0, x1, z1]. */
const ZONES: [keyof typeof STYLES, number, number, number, number][] = [
  ['blue', 470, -125, 610, -40],
  ['vault', 395, -140, 470, -95],
  ['orange', 120, -125, 262, -50],
  ['slab', -480, -1160, -150, -725],
];
const styleAt = (r: RoadDef, p: P2): Style => {
  if (r.name === 'College Link Walkway') return STYLES.link;
  const z = ZONES.find(([, a, b, c, d]) => p[0] > a && p[0] < c && p[1] > b && p[1] < d);
  return STYLES[z?.[0] ?? 'arch'];
};

interface Bay {
  a: P2;
  b: P2;
  ya: number;
  yb: number;
  width: number;
  /** Along-way shift of each end per metre to the left: the mitre. */
  ka: number;
  kb: number;
  style: Style;
  cover: Cover;
  /** Ends of a whole roof get closed. */
  posts: boolean;
  branch: boolean;
  deck: boolean;
}

export interface Shelter {
  roads: readonly RoadDef[];
  /** Bus shelter roofs, which stand in for the walk's own roof where the two meet. */
  shelters: readonly Ring[];
  plan: DeckPlan;
  flights: readonly Flight[];
  outline: Outline;
  inBuilding(x: number, z: number): boolean;
  ways: Passages;
  near(x: number, z: number, pad?: number): boolean;
}

/** The stretches of a line outside a convex ring, leaving out scraps under half a metre. */
function outside(pts: P2[], ring: Ring): P2[][] {
  const out: P2[][] = [];
  let run: P2[] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]],
      ts = [0, 1];
    for (let k = 0; k < ring.length; k++) {
      const [c, d] = [ring[k], ring[(k + 1) % ring.length]],
        r = [b[0] - a[0], b[1] - a[1]],
        s = [d[0] - c[0], d[1] - c[1]],
        den = r[0] * s[1] - r[1] * s[0];
      if (Math.abs(den) < 1e-9) continue;
      const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den,
        u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
      if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t);
    }
    ts.sort((p, q) => p - q);
    for (let k = 0; k + 1 < ts.length; k++) {
      const at = (t: number): P2 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)],
        mid = at((ts[k] + ts[k + 1]) / 2);
      if (inside(ring, mid[0], mid[1])) {
        if (run.length) out.push(run);
        run = [];
      } else run.push(...(run.length ? [] : [at(ts[k])]), at(ts[k + 1]));
    }
  }
  if (run.length) out.push(run);
  return out.filter((q) => q.reduce((L, p, i) => L + (i ? dist2(p, q[i - 1]) : 0), 0) > 0.5);
}

export function linkways(b: Builder, occ: Occluders, t: Terrain, c: Shelter) {
  const ways: Cover[] = [],
    defs = new Map<string, RoadDef>();
  for (const r of c.roads) {
    if (r.kind !== 'covered' || r.tunnel || r.landmark || r.indoor) continue;
    const line = r.roofPts ?? r.pts,
      pts = line.filter((p, i) => !i || dist2(p, line[i - 1]) >= 0.3);
    if (pts.length < 2 || !pts.some((p) => c.near(p[0], p[1]))) continue;
    const deck = c.plan.decks.get(r.id),
      width = clamp(r.roofWidth ?? r.width, 2.3, 3.8),
      mid = pts[Math.floor(pts.length / 2)],
      outer = width + styleAt(r, mid).overhang * 2;
    defs.set(r.id, r);
    const parts = deck?.lifted ? [pts] : c.shelters.reduce<P2[][]>((runs, s) => runs.flatMap((q) => outside(q, s)), [pts]);
    for (const pts of parts) ways.push({ id: r.id, pts, width, outer, at: (x, z) => (deck ? Math.max(deckAt(deck, x, z), t.at(x, z)) : t.at(x, z)) });
  }
  const { covers: all, halves } = splitCovers(ways),
    covers = dropDoubles(all),
    flightRuns = coveredFlights(c),
    joins = planJoins([...covers, ...flightRuns.map((f) => f.cover)], halves),
    bays: Bay[] = [],
    openings: { w: Cover; p: P2; d: P2; half: number }[] = [];
  for (const w of covers) {
    const r = defs.get(w.id.split('/')[0])!,
      j = joins.get(w),
      pts = trim(w.pts, j?.start?.trim ?? 0, j?.end?.trim ?? 0),
      n = pts.length - 1,
      deck = !!c.plan.decks.get(r.id)?.lifted;
    if (n < 1) continue;
    const dir = (i: number): P2 => {
      const l = dist2(pts[i], pts[i + 1]) || 1;
      return [(pts[i + 1][0] - pts[i][0]) / l, (pts[i + 1][1] - pts[i][1]) / l];
    };
    const into = new Array<number>(n + 1).fill(0),
      from = new Array<number>(n + 1).fill(0);
    for (let i = 1; i < n; i++) {
      const u = dir(i - 1),
        v = dir(i),
        // Sharp hairpin (> 135 deg): bevel both arms flush on the flat nose instead of leaving overlapping square tips.
        m: P2 = u[0] * v[0] + u[1] * v[1] < SHARPEST ? [-(u[1] - v[1]), u[0] - v[0]] : [-(u[1] + v[1]), u[0] + v[0]];
      into[i] = slant(m, u);
      from[i] = slant(m, v);
    }
    if (j?.start) from[0] = slant(j.start.edge, dir(0));
    if (j?.end) into[n] = slant(j.end.edge, dir(n - 1));
    for (const [e, p, d] of [
      [j?.start, pts[0], dir(0)],
      [j?.end, pts[n], dir(n - 1)],
    ] as const)
      if (e?.branch) openings.push({ w, p, d: e === j?.start ? [-d[0], -d[1]] : d, half: w.width / 2 });
    for (let i = 0; i < n; i++) {
      const [p, q] = [pts[i], pts[i + 1]],
        L = dist2(p, q),
        style = styleAt(r, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]),
        h = (w.width + style.overhang * 2) / 2,
        cuts = bayCuts(L, style.bay, (Math.abs(from[i]) * h) / 0.45, (Math.abs(into[i + 1]) * h) / 0.45),
        k = cuts.length - 1;
      for (let m = 0; m < k; m++) {
        const a: P2 = [lerp(p[0], q[0], cuts[m]), lerp(p[1], q[1], cuts[m])],
          e: P2 = [lerp(p[0], q[0], cuts[m + 1]), lerp(p[1], q[1], cuts[m + 1])],
          cap = (0.45 * L * (cuts[m + 1] - cuts[m])) / h,
          x = (a[0] + e[0]) / 2,
          z = (a[1] + e[1]) / 2;
        if (c.inBuilding(x, z) || [a, e, [x, z]].every(([X, Z]) => occ.above(X, Z, w.at(X, Z) + 2, w.at(X, Z) + 9))) continue;
        // Over a carriageway the roof goes up to clear vehicles.
        const over = !deck && [0, 0.5, 1].some((f) => {
          const [X, Z] = [lerp(a[0], e[0], f), lerp(a[1], e[1], f)];
          return c.outline.dist(X, Z) > 0.8 && c.outline.owner(X, Z);
        });
        bays.push({
          a, b: e, ya: w.at(...a), yb: w.at(...e), width: w.width,
          ka: m ? 0 : clamp(from[i], -cap, cap), kb: m < k - 1 ? 0 : clamp(into[i + 1], -cap, cap),
          style: over ? { ...STYLES.over, bay: style.bay } : style, cover: w, posts: true, deck,
          branch: (i === 0 && m === 0 && !!j?.start?.branch) || (i === n - 1 && m === k - 1 && !!j?.end?.branch),
        });
      }
    }
  }
  for (const { cover, bays: run } of flightRuns) {
    const j = joins.get(cover);
    if (j?.start && run.length) {
      const bay = run[0],
        L = dist2(bay.a, bay.b) || 1,
        u: P2 = [(bay.b[0] - bay.a[0]) / L, (bay.b[1] - bay.a[1]) / L],
        cut = clamp(j.start.trim, -Math.min(1.5, L * 0.4), L * 0.45);
      bay.a = [bay.a[0] + u[0] * cut, bay.a[1] + u[1] * cut];
      const nL = dist2(bay.a, bay.b) || 1,
        h = (bay.width + bay.style.overhang * 2) / 2;
      bay.ka = clamp(slant(j.start.edge, u), (-0.45 * nL) / h, (0.45 * nL) / h);
      if (j.start.branch) {
        bay.branch = true;
        openings.push({ w: cover, p: bay.a, d: [-u[0], -u[1]], half: cover.width / 2 });
      }
    }
    if (j?.end && run.length) {
      const bay = run[run.length - 1],
        L = dist2(bay.a, bay.b) || 1,
        u: P2 = [(bay.b[0] - bay.a[0]) / L, (bay.b[1] - bay.a[1]) / L],
        cut = clamp(j.end.trim, -Math.min(1.5, L * 0.4), L * 0.45);
      bay.b = [bay.b[0] - u[0] * cut, bay.b[1] - u[1] * cut];
      const nL = dist2(bay.a, bay.b) || 1,
        h = (bay.width + bay.style.overhang * 2) / 2;
      bay.kb = clamp(slant(j.end.edge, u), (-0.45 * nL) / h, (0.45 * nL) / h);
      if (j.end.branch) {
        bay.branch = true;
        openings.push({ w: cover, p: bay.b, d: u, half: cover.width / 2 });
      }
    }
    bays.push(...run.filter((y) => !c.shelters.some((s) => inside(s, (y.a[0] + y.b[0]) / 2, (y.a[1] + y.b[1]) / 2))));
  }
  // Smooth small height steps where different roofs meet at a joint (e.g. a linkway meeting covered steps or a ramp).
  // Raising the lower end preserves full headroom over steps and slopes.
  for (let i = 0; i < bays.length; i++) {
    const A = bays[i];
    for (let k = i + 1; k < bays.length; k++) {
      const B = bays[k];
      if (A.cover === B.cover || Math.abs(A.style.clear - B.style.clear) > 0.35) continue;
      for (const aEnd of [false, true]) {
        const pa = aEnd ? A.b : A.a;
        for (const bEnd of [false, true]) {
          const pb = bEnd ? B.b : B.a;
          if (dist2(pa, pb) > 0.35) continue;
          const ya = aEnd ? A.yb : A.ya,
            yb = bEnd ? B.yb : B.ya;
          if (Math.abs(ya - yb) < 0.02 || Math.abs(ya - yb) > 0.7) continue;
          const top = Math.max(ya, yb);
          if (aEnd) A.yb = top;
          else A.ya = top;
          if (bEnd) B.yb = top;
          else B.ya = top;
        }
      }
    }
  }

  const allCovers = [...covers, ...flightRuns.map((f) => f.cover)];
  const inOpening = (p: P2, own: Cover) =>
    openings.find((o) => {
      if (o.w === own) return false;
      const x = p[0] - o.p[0],
        z = p[1] - o.p[1],
        along = x * o.d[0] + z * o.d[1];
      return along > -0.4 && along < 1.2 && Math.abs(-x * o.d[1] + z * o.d[0]) < o.half - 0.1;
    });
  const posts: { p: P2; y0: number; y1: number; bay: Bay; flank?: boolean }[] = [];
  const byCover = new Map<Cover, Bay[]>();
  for (const y of bays) byCover.set(y.cover, [...(byCover.get(y.cover) ?? []), y]);
  // A post pushed to the end of a bay (its middle is over a road) can land in the walking line of the next bay round a
  // corner (w1167289508 at (525.7, -534.7) stood 0.2 m off that line, 0.4 m from a wall): keep it out of there.
  const inWalk = (p: P2, y: Bay) => byCover.get(y.cover)!.some((o) => o !== y && segDist(p[0], p[1], o.a, o.b) < 0.6);
  for (const y of bays) {
    roof(b, y);
    const n = edgeNormal(y.a, y.b),
      L = dist2(y.a, y.b) || 1,
      u: P2 = [(y.b[0] - y.a[0]) / L, (y.b[1] - y.a[1]) / L],
      h = y.width / 2;
    occ.add(
      [
        [y.a[0] + n[0] * h, y.a[1] + n[1] * h],
        [y.b[0] + n[0] * h, y.b[1] + n[1] * h],
        [y.b[0] - n[0] * h, y.b[1] - n[1] * h],
        [y.a[0] - n[0] * h, y.a[1] - n[1] * h],
      ],
      Math.min(y.ya, y.yb) + y.style.clear,
      Math.max(y.ya, y.yb) + y.style.clear + 0.3,
    );
    if (!y.posts) continue;
    const wide = y.style === STYLES.link ? h + 0.35 : h - 0.12,
      reach = Math.max(y.style.post.size / 2 + 0.18, (y.style.post.pad ?? 0) * 0.75 + 0.12),
      kerbPad = Math.max(0.25, y.style.post.size / 2 + 0.12);
    for (const s of y.style.post.sides) {
      const at = (f: number): P2 => [lerp(y.a[0], y.b[0], f) + n[0] * wide * s, lerp(y.a[1], y.b[1], f) + n[1] * wide * s],
        offRoad = (p: P2) => y.deck || c.outline.dist(p[0], p[1]) < -kerbPad,
        // A way along a building wall leans on it: check both outward reach and along-wall footing corners.
        hitsWall = (p: P2) =>
          [0, reach * 0.5, reach].some((o) => c.inBuilding(p[0] + n[0] * s * o, p[1] + n[1] * s * o)) ||
          [-reach * 0.65, reach * 0.65].some((o) => c.inBuilding(p[0] + u[0] * o + n[0] * s * 0.12, p[1] + u[1] * o + n[1] * s * 0.12)),
        pushAt = (f: number, flank = false) => {
          const p = at(f);
          if (!offRoad(p) || hitsWall(p)) return;
          const base = y.deck ? lerp(y.ya, y.yb, f) - 0.3 : t.at(p[0], p[1]) - 0.3;
          posts.push({ p, y0: base, y1: lerp(y.ya, y.yb, f) + y.style.clear + 0.02, bay: y, flank });
        };
      // Mid-bay, or wherever along the bay there is no road under it.
      const f = [0.5, 0.05, 0.95, 0.85, 0.15].find((q) => offRoad(at(q)) && !inWalk(at(q), y));
      if (f === undefined) continue;
      const hit = inOpening(at(f), y.cover);
      if (hit) {
        // Shift dropped in-opening column to flanking corner positions outside the branch mouth so the bay doesn't float.
        const e0 = at(0),
          fOpen = ((hit.p[0] - e0[0]) * u[0] + (hit.p[1] - e0[1]) * u[1]) / L,
          span = (hit.half + 0.18) / L;
        for (const side of [-1, 1]) {
          const q = clamp(fOpen + side * span, 0.04, 0.96);
          if (!inOpening(at(q), y.cover)) pushAt(q, true);
        }
      } else pushAt(f);
    }
  }
  // At a T, the through roof carries the branch, and nothing stands in the opening.
  const under = (p: P2, own: Cover) =>
    allCovers.some((w) => w !== own && Math.abs(w.at(p[0], p[1]) - own.at(p[0], p[1])) < 1 && w.pts.some((q, i) => i && segDist(p[0], p[1], w.pts[i - 1], q) < w.width / 2 - 0.02));
  const kept = posts.filter(({ p, bay }) => {
    if ((bay.branch && under(p, bay.cover)) || c.ways.through(bay.cover.id.split('/')[0], [p[0], bay.ya, p[1]])) return false;
    return !inOpening(p, bay.cover);
  });
  const placed: P2[] = [];
  for (const { p, y0, y1, bay, flank } of kept) {
    if (kept.some((o) => o.bay.cover !== bay.cover && bay.branch && dist2(o.p, p) < 0.9)) continue;
    if (flank && placed.some((q) => dist2(q, p) < 0.9)) continue;
    placed.push(p);
    post(b, p, y0, y1, bay.style);
  }
}

/** Shift along `u` per metre to the left so an end lies on a line with direction `m`. */
function slant(m: P2, u: P2) {
  const den = m[0] * u[1] - m[1] * u[0];
  return Math.abs(den) < 0.2 ? 0 : (m[0] * u[0] + m[1] * u[1]) / den;
}

/**
 * Mitre the meeting ends of consecutive bays of one roof where the line bends. A stepped bay keeps its own level,
 * so each end is slanted at that bay's height and the two meet in plan along the bisector.
 */
function mitreRun(run: Bay[]) {
  for (let j = 1; j < run.length; j++) {
    const p = run[j - 1],
      q = run[j];
    if (dist2(p.b, q.a) > 0.3) continue;
    const lp = dist2(p.a, p.b),
      lq = dist2(q.a, q.b),
      u: P2 = [(p.b[0] - p.a[0]) / lp, (p.b[1] - p.a[1]) / lp],
      v: P2 = [(q.b[0] - q.a[0]) / lq, (q.b[1] - q.a[1]) / lq],
      m: P2 = u[0] * v[0] + u[1] * v[1] < SHARPEST ? [-(u[1] - v[1]), u[0] - v[0]] : [-(u[1] + v[1]), u[0] + v[0]],
      h = (p.width + p.style.overhang * 2) / 2;
    p.kb = clamp(slant(m, u), (-0.45 * lp) / h, (0.45 * lp) / h);
    q.ka = clamp(slant(m, v), (-0.45 * lq) / h, (0.45 * lq) / h);
  }
}

/** Covered steps: short level bays that climb with the treads, returned with a Cover so planJoins can mitre their ends to linkways. */
function coveredFlights(c: Shelter): { cover: Cover; bays: Bay[] }[] {
  const out: { cover: Cover; bays: Bay[] }[] = [];
  const finish = (id: string, width: number, run: Bay[]) => {
    if (!run.length) return;
    mitreRun(run);
    const pts: P2[] = [run[0].a, ...run.map((b) => b.b)],
      outer = width + run[0].style.overhang * 2,
      cover: Cover = {
        id,
        pts,
        width,
        outer,
        at: (x, z) => {
          let best = Infinity,
            y = run[0].ya;
          for (const bay of run) {
            const d = segDist(x, z, bay.a, bay.b);
            if (d < best) {
              best = d;
              y = bay.ya;
            }
          }
          return y;
        },
      };
    for (const bay of run) bay.cover = cover;
    out.push({ cover, bays: run });
  };
  for (const f of c.flights) {
    if (!f.road.covered) continue;
    const width = clamp(f.road.roofWidth ?? f.half * 2, 2.3, 3.8),
      run: Bay[] = [];
    if (f.road.roofPts) {
      // One level roof over all the legs of a stair core, clear of its highest tread.
      const y = Math.max(...f.treads.map((q) => q.y)),
        line = f.road.roofPts;
      for (let k = 1; k < line.length; k++) {
        const [a, b] = [line[k - 1], line[k]];
        run.push({
          a, b, ya: y, yb: y, width, ka: 0, kb: 0, posts: true, branch: false, deck: false, style: styleAt(f.road, a),
          cover: { id: f.road.id, pts: [a, b], width, at: () => y },
        });
      }
      finish(f.road.id, width, run);
      continue;
    }
    let i = 0,
      lift = true;
    while (i < f.treads.length) {
      const a = f.treads[i].a;
      let e = i;
      while (e + 1 < f.treads.length && dist2(a, f.treads[e + 1].b) < 2.6 && segDist(...(f.treads[e].b as [number, number]), a, f.treads[e + 1].b) < 0.15) e++;
      const b = f.treads[e].b,
        y = Math.max(...f.treads.slice(i, e + 1).map((q) => q.y)),
        x = (a[0] + b[0]) / 2,
        z = (a[1] + b[1]) / 2;
      if (dist2(a, b) > 0.3 && !c.inBuilding(x, z)) {
        const style = styleAt(f.road, a);
        run.push({
          a, b, ya: y, yb: y, width, ka: 0, kb: 0, posts: lift, branch: false, deck: false, style,
          cover: { id: f.road.id, pts: [a, b], width, at: () => y },
        });
        lift = !lift;
      }
      i = e + 1;
    }
    finish(f.road.id, width, run);
  }
  return out;
}

/** Bay ends along a run of length L, as shares of it: even bays, except that an end bay with a mitre stretches to `needA` / `needB` so the slant fits in it. */
function bayCuts(L: number, bay: number, needA: number, needB: number): number[] {
  const k = Math.max(1, Math.round(L / bay)),
    base = L / k;
  if (k === 1 || (needA <= base && needB <= base)) return Array.from({ length: k + 1 }, (_, m) => m / k);
  let la = Math.max(base, needA),
    lb = Math.max(base, needB);
  if (la + lb >= L) return [0, 1];
  const mid = L - la - lb,
    km = Math.round(mid / bay);
  if (!km) {
    la += (mid * la) / (la + lb);
    return [0, la / L, 1];
  }
  return [0, ...Array.from({ length: km + 1 }, (_, m) => (la + (mid * m) / km) / L), 1];
}

function trim(p: P2[], start: number, end: number): P2[] {
  const cut = (q: P2[], d: number): P2[] => {
    let i = 0;
    while (i < q.length - 2 && dist2(q[i], q[i + 1]) <= d + 0.3) d = Math.max(0, d - dist2(q[i], q[++i]));
    const L = dist2(q[i], q[i + 1]),
      t = Math.min(d, L * 0.8) / L;
    return [[lerp(q[i][0], q[i + 1][0], t), lerp(q[i][1], q[i + 1][1], t)], ...q.slice(i + 1)];
  };
  const a = start ? cut(p, start) : p;
  return end ? cut(a.slice().reverse(), end).reverse() : a;
}

function roof(b: Builder, y: Bay) {
  const { style: s } = y,
    n = edgeNormal(y.a, y.b),
    L = dist2(y.a, y.b),
    u: P2 = [(y.b[0] - y.a[0]) / L, (y.b[1] - y.a[1]) / L],
    W = y.width + s.overhang * 2;
  /** A point of the roof: end 0 or 1, share of the width to the left, height above the eave. */
  const at = (f: number, o: number, h: number): P3 => {
    const off = o * W,
      // The mitre fades out along the bay, so ribs between the ends sit square.
      d = f * L + off * (f < 0.5 ? y.ka * (1 - 2 * f) : y.kb * (2 * f - 1));
    return [y.a[0] + u[0] * d + n[0] * off, lerp(y.ya, y.yb, f) + s.clear + h, y.a[1] + u[1] * d + n[1] * off];
  };
  const quad = (m: Mesh, p: P3, q: P3, r: P3, e: P3, N: P3, f: Surface) => m.quad(p, q, r, e, N, packSurface(f));
  const top = s.fascia;
  b.lods.forEach((m, l) => {
    const sec = l === 0 || s.section.length < 3 ? s.section : l === 1 ? s.section.filter((_, i) => i % 3 === 0) : l === 2 ? [s.section[0], s.section[3], s.section[6]] : [s.section[0], s.section[s.section.length - 1]];
    for (let i = 0; i < sec.length - 1; i++) {
      const [o0, h0] = sec[i],
        [o1, h1] = sec[i + 1],
        run = (o1 - o0) * W,
        len = Math.hypot(run, h1 - h0),
        N: P3 = [(-n[0] * (h1 - h0)) / len, run / len, (-n[1] * (h1 - h0)) / len];
      quad(m, at(0, o0, h0 + top), at(1, o0, h0 + top), at(1, o1, h1 + top), at(0, o1, h1 + top), N, s.roof);
      if (l < 2) quad(m, at(0, o0, h0 + top - 0.05), at(1, o0, h0 + top - 0.05), at(1, o1, h1 + top - 0.05), at(0, o1, h1 + top - 0.05), [-N[0], -N[1], -N[2]], s.under);
    }
    if (l > 2) return;
    // Edge beams, seen from outside, from below and from the path.
    for (const [i, sign] of [
      [0, -1],
      [s.section.length - 1, 1],
    ] as const) {
      const [o, h] = s.section[i],
        inn = o - (sign * 0.08) / W,
        e = [n[0] * sign, 0, n[1] * sign] as P3;
      quad(m, at(0, o, h), at(1, o, h), at(1, o, h + top), at(0, o, h + top), e, s.frame);
      if (l > 1) continue;
      quad(m, at(0, inn, h), at(1, inn, h), at(1, o, h), at(0, o, h), [0, -1, 0], s.frame);
      quad(m, at(0, inn, h), at(1, inn, h), at(1, inn, h + top), at(0, inn, h + top), [-e[0], 0, -e[2]], s.frame);
    }
    if (l) return;
    // Ribs hang just under the sheet; one at every bay end closes the joint.
    for (let k = 0; k <= s.ribs; k++) {
      const f = s.ribs ? k / s.ribs : 0,
        half = 0.035 / L;
      if (!s.ribs) break;
      for (let i = 0; i < s.section.length - 1; i++) {
        const [o0, h0] = s.section[i],
          [o1, h1] = s.section[i + 1],
          P = (q: number, o: number, h: number) => at(clamp(q, 0, 1), o, h);
        for (const [q, sign] of [
          [f - half, -1],
          [f + half, 1],
        ])
          quad(m, P(q, o0, h0 + top - 0.13), P(q, o1, h1 + top - 0.13), P(q, o1, h1 + top - 0.05), P(q, o0, h0 + top - 0.05), [u[0] * sign, 0, u[1] * sign], s.frame);
        quad(m, P(f - half, o0, h0 + top - 0.13), P(f + half, o0, h0 + top - 0.13), P(f + half, o1, h1 + top - 0.13), P(f - half, o1, h1 + top - 0.13), [0, -1, 0], s.frame);
      }
    }
    // The tie that sits on each pair of posts.
    if (s.section.length > 2) {
      const half = 0.05 / L,
        o = 0.5 - s.overhang / W;
      for (const [q, sign] of [
        [0.5 - half, -1],
        [0.5 + half, 1],
      ])
        quad(m, at(q, -o, 0), at(q, o, 0), at(q, o, 0.1), at(q, -o, 0.1), [u[0] * sign, 0, u[1] * sign], s.frame);
      quad(m, at(0.5 - half, -o, 0), at(0.5 + half, -o, 0), at(0.5 + half, o, 0), at(0.5 - half, o, 0), [0, -1, 0], s.frame);
    }
  });
}

const footing = surf('concrete', '#b4aea2'),
  ring = surf('render', '#d8dade');
function post(b: Builder, p: P2, y0: number, y1: number, s: Style) {
  const { size, round, pad, rings } = s.post,
    r = size / 2,
    colour = s === STYLES.over || size === 0.5 ? surf('render', '#d3cbbb') : s.frame;
  pole([b.lods[0]], p[0], p[1], round ? r : r * 1.2, round ? r : r * 1.2, y0, y1, colour, round ? 10 : 4);
  pole([b.lods[1]], p[0], p[1], r, r, y0, y1, colour, 4);
  if (size > 0.3) pole([b.lods[2]], p[0], p[1], r, r, y0, y1, colour, 3);
  if (pad) pole([b.lods[0]], p[0], p[1], pad * 0.7, pad * 0.7, y0 - 0.1, y0 + 0.42, footing, 4, true);
  if (rings) for (const h of [0.35, 1.15, 1.95]) pole([b.lods[0]], p[0], p[1], r + 0.012, r + 0.012, y0 + 0.3 + h, y0 + 0.33 + h, ring, 10);
  b.barrier([[p[0] - r, p[1]], [p[0] + r, p[1]]], y0, y1);
}
