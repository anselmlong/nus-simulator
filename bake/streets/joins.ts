import { dist2, segDist, type P2 } from '../geom.ts';

/** One stretch of covered way. `at` gives the height people walk at, which keeps lifted and grade roofs apart. */
export interface Cover {
  id: string;
  pts: P2[];
  width: number;
  /** Full roof width including eaves overhang, for exact unequal-width mitres. */
  outer?: number;
  at(x: number, z: number): number;
}
/** How one end meets another roof. */
export interface Join {
  /** Cut this much off the end. */
  trim: number;
  /** Direction of the cut edge. */
  edge: P2;
  /** Butts another roof's eave (T) instead of sharing a mitre (L). */
  branch: boolean;
}
export type Joins = Map<Cover, { start?: Join; end?: Join }>;

const LEVEL = 0.8,
  NODE = 0.3;
/** Roofs turning by more than this (cosine of the turn, 135 deg) keep square ends: their mitre tip would run out past 2.6 half-widths. */
export const SHARPEST = -0.71;
const wayDist = (p: readonly P2[], x: number, z: number) => {
  let d = Infinity;
  for (let i = 1; i < p.length; i++) d = Math.min(d, segDist(x, z, p[i - 1], p[i]));
  return d;
};
const lengthOf = (p: readonly P2[]) => p.reduce((s, q, i) => (i ? s + dist2(p[i - 1], q) : 0), 0);

/** Cut ways where another ends on them, or crosses them at the same level, so every junction is a meeting of ends. */
export function splitCovers(ways: Cover[]): { covers: Cover[]; halves: Set<string> } {
  const cuts = new Map<Cover, { s: number; p: P2 }[]>(),
    cut = (w: Cover, s: number, p: P2) => cuts.set(w, [...(cuts.get(w) ?? []), { s, p }]);
  for (const a of ways)
    for (const e of [a.pts[0], a.pts[a.pts.length - 1]])
      for (const w of ways) {
        const q = w.pts;
        if (w === a || dist2(e, q[0]) < 0.6 || dist2(e, q[q.length - 1]) < 0.6) continue;
        let acc = 0;
        for (let i = 1; i < q.length; i++) {
          const L = dist2(q[i - 1], q[i]);
          if (segDist(e[0], e[1], q[i - 1], q[i]) < NODE) {
            const t = ((e[0] - q[i - 1][0]) * (q[i][0] - q[i - 1][0]) + (e[1] - q[i - 1][1]) * (q[i][1] - q[i - 1][1])) / (L * L);
            cut(w, acc + Math.max(0, Math.min(1, t)) * L, e);
            break;
          }
          acc += L;
        }
      }
  const bend = (q: readonly P2[], i: number, t: number) => {
    const n = t < 0.02 && i > 0 ? i : t > 0.98 && i + 2 < q.length ? i + 1 : -1;
    if (n < 0) return 1;
    const u = [q[n][0] - q[n - 1][0], q[n][1] - q[n - 1][1]],
      v = [q[n + 1][0] - q[n][0], q[n + 1][1] - q[n][1]];
    return (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(u[0], u[1]) * Math.hypot(v[0], v[1]) || 1);
  };
  ways.forEach((A, ia) => {
    for (const B of ways.slice(ia + 1)) {
      const P = A.pts,
        Q = B.pts,
        seen: P2[] = [];
      let sP = 0;
      for (let i = 0; i + 1 < P.length; sP += dist2(P[i], P[i + 1]), i++) {
        let sQ = 0;
        for (let k = 0; k + 1 < Q.length; sQ += dist2(Q[k], Q[k + 1]), k++) {
          const r = [P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]],
            s = [Q[k + 1][0] - Q[k][0], Q[k + 1][1] - Q[k][1]],
            den = r[0] * s[1] - r[1] * s[0],
            o = [Q[k][0] - P[i][0], Q[k][1] - P[i][1]];
          if (Math.abs(den) < 1e-9) continue;
          const t = (o[0] * s[1] - o[1] * s[0]) / den,
            u = (o[0] * r[1] - o[1] * r[0]) / den,
            x: P2 = [P[i][0] + r[0] * t, P[i][1] + r[1] * t];
          if (t < -1e-6 || t > 1 + 1e-6 || u < -1e-6 || u > 1 + 1e-6 || seen.some((q) => dist2(q, x) < NODE)) continue;
          if ([P[0], P[P.length - 1], Q[0], Q[Q.length - 1]].some((e) => dist2(e, x) < 1) || Math.abs(A.at(...x) - B.at(...x)) > LEVEL) continue;
          seen.push(x);
          const a = bend(P, i, t),
            b = bend(Q, k, u);
          // The straighter, longer roof runs through.
          if (a < b - 0.01 || (Math.abs(a - b) <= 0.01 && lengthOf(P) < lengthOf(Q))) cut(A, sP + t * dist2(P[i], P[i + 1]), x);
          else cut(B, sQ + u * dist2(Q[k], Q[k + 1]), x);
        }
      }
    }
  });
  const covers: Cover[] = [],
    halves = new Set<string>();
  for (const w of ways) {
    const list = (cuts.get(w) ?? []).sort((a, b) => a.s - b.s),
      pieces: P2[][] = [];
    let cur: P2[] = [w.pts[0]],
      acc = 0,
      c = 0;
    for (let i = 1; i < w.pts.length; i++) {
      const L = dist2(w.pts[i - 1], w.pts[i]);
      for (; c < list.length && list[c].s <= acc + L + 1e-6; c++) {
        if (dist2(list[c].p, cur[cur.length - 1]) < NODE) continue;
        pieces.push([...cur, list[c].p]);
        cur = [list[c].p];
      }
      if (dist2(w.pts[i], cur[cur.length - 1]) >= NODE) cur.push(w.pts[i]);
      acc += L;
    }
    if (cur.length > 1 || !pieces.length) pieces.push(cur);
    pieces.forEach((pts, i) => {
      covers.push({ ...w, id: i ? `${w.id}/${i}` : w.id, pts });
      if (i) halves.add(`${i > 1 ? `${w.id}/${i - 1}` : w.id}:${w.id}/${i}`);
    });
  }
  return { covers: covers.filter((w) => w.pts.length > 1), halves };
}

/** Ways lying wholly under another roof at their level (OSM doubles, stubs past a junction) would draw two roofs in one place. */
export function dropDoubles(ways: readonly Cover[]): Cover[] {
  const SLACK = 0.6,
    gone = new Set<Cover>(),
    roofed = (w: Cover, x: number, z: number) =>
      w.pts.some((b, i) => {
        if (!i) return false;
        const a = w.pts[i - 1],
          l = dist2(a, b) || 1,
          [u, v] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
          along = (x - a[0]) * u + (z - a[1]) * v;
        return along >= -SLACK && along <= l + SLACK && Math.abs((z - a[1]) * u - (x - a[0]) * v) <= w.width / 2 + SLACK;
      });
  for (const w of [...ways].sort((a, b) => lengthOf(a.pts) - lengthOf(b.pts))) {
    const samples = w.pts.slice(1).flatMap((b, i) => {
      const a = w.pts[i],
        l = dist2(a, b),
        n = Math.max(1, Math.floor(l / 0.5)),
        side = [(-(b[1] - a[1]) / l) * (w.width / 2), ((b[0] - a[0]) / l) * (w.width / 2)];
      return Array.from({ length: n + 1 }, (_, k) => [-1, 0, 1].map((s): P2 => [a[0] + ((b[0] - a[0]) * k) / n + side[0] * s, a[1] + ((b[1] - a[1]) * k) / n + side[1] * s])).flat();
    });
    if (ways.some((o) => o !== w && !gone.has(o) && w.pts.every(([x, z]) => Math.abs(w.at(x, z) - o.at(x, z)) < LEVEL) && samples.every(([x, z]) => roofed(o, x, z)))) gone.add(w);
  }
  return ways.filter((w) => !gone.has(w));
}

interface End {
  w: Cover;
  end: boolean;
  p: P2;
  /** Unit direction from the way into the node, and the point before it. */
  o: P2;
  q: P2;
}
interface Seg {
  a: P2;
  b: P2;
  w: number;
  aEnd: boolean;
  bEnd: boolean;
  /** The roof runs on this far past b. */
  more?: number;
}

/** Straightest pair at a node runs through, mitred. Everything else is trimmed back to its eave, cut parallel to it. */
export function planJoins(ways: readonly Cover[], halves: ReadonlySet<string>): Joins {
  const out: Joins = new Map(),
    set = (e: End, j: Join) => out.set(e.w, { ...out.get(e.w), [e.end ? 'end' : 'start']: j }),
    level = (a: Cover, b: Cover, p: P2) => Math.abs(a.at(...(p as [number, number])) - b.at(...(p as [number, number]))) < LEVEL;
  const ends: End[] = ways.flatMap((w) =>
    [false, true].map((end) => {
      const p = end ? w.pts[w.pts.length - 1] : w.pts[0],
        q = end ? w.pts[w.pts.length - 2] : w.pts[1],
        l = dist2(p, q) || 1;
      return { w, end, p, q, o: [(p[0] - q[0]) / l, (p[1] - q[1]) / l] as P2 };
    }),
  );
  /**
   * Direction of the join edge where `a` (incoming `a.o`) meets `b` (incoming `b.o`).
   * Uses the exact unequal-width eave intersection when both roofs turn by <= 135 deg,
   * and a flat nose bevel perpendicular to the apex bisector on sharper hairpins (> 135 deg)
   * so square ends never poke past each other.
   */
  const joinEdge = (a: End, b: End): P2 => {
    const u = a.o,
      v: P2 = [-b.o[0], -b.o[1]],
      cos = u[0] * v[0] + u[1] * v[1];
    if (cos < SHARPEST) {
      // Hairpin (> 135 deg): cut both arms flush on the flat nose perpendicular to the apex vector (a.o + b.o).
      const sx = a.o[0] + b.o[0],
        sz = a.o[1] + b.o[1],
        l = Math.hypot(sx, sz) || 1;
      return [-sz / l, sx / l];
    }
    const det = v[0] * u[1] - v[1] * u[0];
    if (Math.abs(det) < 0.12) {
      // Nearly collinear: stay perpendicular to the mean direction (no long diagonal sliver).
      const x = u[0] + v[0],
        z = u[1] + v[1],
        l = Math.hypot(x, z) || 1;
      return [-z / l, x / l];
    }
    const ha = (a.w.outer ?? a.w.width) / 2,
      hb = (b.w.outer ?? b.w.width) / 2,
      mx = ha * v[0] - hb * u[0],
      mz = ha * v[1] - hb * u[1],
      l = Math.hypot(mx, mz) || 1;
    return [mx / l, mz / l];
  };
  /** Ends already joined to an L corner, so their own node is skipped. */
  const cornered = new Set<End>();
  /** Mitre a branch with the free end of the roof it would run past, both cut back or carried on to where their centrelines cross. */
  const corner = (e: End, s: Seg, main: Cover, atEnd: boolean, sigma: number, tau: number): boolean => {
    const f = ends.find((g) => g.w === main && g.end === atEnd);
    if (!f || f === e || out.get(main)?.[atEnd ? 'end' : 'start'] || out.get(e.w)?.[e.end ? 'end' : 'start']) return false;
    // Another way meeting that end makes it a node, not a free end.
    if (ends.some((g) => g !== f && g !== e && dist2(g.p, f.p) < NODE)) return false;
    const l = dist2(s.a, s.b),
      mainTrim = atEnd ? l - sigma : sigma;
    if (mainTrim > l * 0.8 || -tau > lengthOf(e.w.pts) - 1) return false;
    const edge = joinEdge(e, f);
    set(e, { trim: -tau, edge, branch: false });
    set(f, { trim: mainTrim, edge, branch: false });
    cornered.add(f);
    return true;
  };
  const branch = (e: End, segs: Seg[], main: Cover, free = false) => {
    if (!level(e.w, main, e.p)) return;
    let best: Join | null = null,
      past: { s: Seg; atEnd: boolean; sigma: number; tau: number } | null = null;
    for (const s of segs) {
      const l = dist2(s.a, s.b);
      if (l < 0.3) continue;
      const m: P2 = [(s.b[0] - s.a[0]) / l, (s.b[1] - s.a[1]) / l],
        n = [-m[1], m[0]],
        sP = (e.p[0] - s.a[0]) * n[0] + (e.p[1] - s.a[1]) * n[1],
        sQ = (e.q[0] - s.a[0]) * n[0] + (e.q[1] - s.a[1]) * n[1],
        dn = e.o[0] * n[0] + e.o[1] * n[1],
        side = Math.sign(sQ);
      // Inside or along this roof already, or within about 17 degrees of parallel.
      if (Math.abs(sQ) < s.w / 2 || side * dn > -0.3) continue;
      const trim = (sP - (side * s.w) / 2) / dn;
      if (trim < 0.05) continue;
      const along = (e.p[0] - e.o[0] * trim - s.a[0]) * m[0] + (e.p[1] - e.o[1] * trim - s.a[1]) * m[1],
        half = e.w.width / 2 / Math.abs(dn),
        lo = s.aEnd ? half - 0.3 : -s.w,
        hi = s.bEnd ? l - half + 0.3 : s.more !== undefined ? l + s.more - half + 0.3 : l + s.w;
      if (along >= lo && along <= hi && (!best || trim > best.trim)) best = { trim, edge: m, branch: true };
      else if (free && ((s.aEnd && along < lo) || (s.bEnd && along > hi))) {
        // Where the centrelines cross: tau along the branch past its end, sigma along this segment.
        const tau = -sP / dn,
          sigma = (e.p[0] + e.o[0] * tau - s.a[0]) * m[0] + (e.p[1] + e.o[1] * tau - s.a[1]) * m[1],
          atEnd = !(s.aEnd && along < lo),
          off = atEnd ? sigma - l : -sigma;
        // Only an end within a roof width of the crossing is a corner.
        if (off <= e.w.width && off >= -s.w) past = { s, atEnd, sigma, tau };
      }
    }
    if (best && best.trim < lengthOf(e.w.pts) - 1) set(e, best);
    else if (!best && past) corner(e, past.s, main, past.atEnd, past.sigma, past.tau);
  };
  const segsNear = (w: Cover, p: P2): Seg[] =>
    w.pts.slice(1).flatMap((b, i) =>
      segDist(p[0], p[1], w.pts[i], b) <= w.width / 2 + 0.3 ? [{ a: w.pts[i], b, w: w.width, aEnd: i === 0, bEnd: i + 2 === w.pts.length }] : [],
    );
  const mitre = (a: End, b: End) => {
    if (!level(a.w, b.w, a.p)) return;
    const j: Join = { trim: 0, edge: joinEdge(a, b), branch: false };
    set(a, j);
    set(b, j);
  };
  const done = new Set<End>();
  for (const e of ends) {
    if (done.has(e) || cornered.has(e)) continue;
    const here = ends.filter((f) => !done.has(f) && !cornered.has(f) && dist2(f.p, e.p) < NODE);
    here.forEach((f) => done.add(f));
    const own = new Set(here.map((f) => f.w)),
      through = ways.filter((w) => !own.has(w) && wayDist(w.pts, ...(e.p as [number, number])) < NODE)[0];
    if (through) {
      for (const f of here) branch(f, segsNear(through, e.p), through, here.length === 1);
    } else if (here.length === 2 && here[0].w !== here[1].w) mitre(here[0], here[1]);
    else if (here.length > 2) {
      let pair: [End, End] | null = null,
        most = 0.7071;
      for (const a of here)
        for (const b of here) {
          const c = -(a.o[0] * b.o[0] + a.o[1] * b.o[1]);
          if (a.w !== b.w && c > most) {
            most = c;
            pair = [a, b];
          }
        }
      pair ??= here.flatMap((a) => here.filter((b) => a.end && !b.end && halves.has(`${a.w.id}:${b.w.id}`)).map((b): [End, End] => [a, b]))[0] ?? null;
      if (!pair) continue;
      mitre(...pair);
      const segs = [pair, [pair[1], pair[0]]].map(
        ([f, g]): Seg => ({ a: f.q, b: f.p, w: f.w.width, aEnd: f.w.pts.length === 2, bEnd: false, more: g.w.pts.length === 2 ? dist2(g.p, g.q) : undefined }),
      );
      for (const f of here) if (!pair.includes(f)) branch(f, segs, pair[0].w);
    } else if (here.length === 1) {
      // Ends inside another roof without sharing a node.
      const by = ways
        .filter((w) => w !== e.w)
        .map((w) => ({ w, d: wayDist(w.pts, ...(e.p as [number, number])) }))
        .filter(({ w, d }) => d < w.width / 2 + 0.2 && dist2(e.p, w.pts[0]) > d + 0.5 && dist2(e.p, w.pts[w.pts.length - 1]) > d + 0.5)
        .sort((a, b) => a.d - b.d)[0];
      if (by) branch(e, segsNear(by.w, e.p), by.w, true);
    }
  }
  return out;
}
