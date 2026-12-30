import { TREE_STEP, VERTEX_STRIDE, type MeshHeader } from '../shared/format.ts';
import { TREE_SPECIES, type Plant, type Species } from '../shared/flora.ts';
import { clamp, hash, lerp, type P3 } from './geom.ts';
import { CELL } from './leaves.ts';
import { finishMesh, type Blob } from './tiles.ts';

/**
 * A tree is a set of leaf clumps (flattened ellipsoids) joined by a skeleton that forks until every clump has a twig.
 * Leaf cards sit on the clumps, take their normals from clump and crown, and are darkened by the clumps above and
 * outside them, so a crown reads as separate lit masses with shade between.
 */
export const BARK = 255;
/** A plain leaf blade: solid, coloured as a leaf and not cut out of the atlas. */
const BLADE = 254;

const norm = (v: P3): P3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
export const cross = (a: P3, b: P3): P3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mix = (a: P3, b: P3, t: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Vertex colour bytes mean: u, v, sky seen through the crown, atlas cell or BARK. */
export class TreeMesh {
  pos: number[] = [];
  nrm: number[] = [];
  uv: number[] = [];
  idx: number[] = [];
  private v(p: P3, n: P3, u: number, v: number, shade: number, cell: number) {
    this.pos.push(...p);
    this.nrm.push(...norm(n));
    this.uv.push(u, v, clamp(shade, 0, 1), cell);
    return this.pos.length / 3 - 1;
  }
  /** A tapered tube through points; `shade` darkens it along its length. */
  limb(pts: P3[], radii: number[], sides: number, shade: [number, number] = [0.8, 0.45]) {
    const rings = pts.map((p, i) => {
      const d = norm(add(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)], -1)),
        s = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])),
        t = cross(d, s),
        base = this.pos.length / 3,
        w = lerp(shade[0], shade[1], i / (pts.length - 1));
      for (let k = 0; k <= sides; k++) {
        const q = (k / sides) * Math.PI * 2,
          n = add([s[0] * Math.cos(q), s[1] * Math.cos(q), s[2] * Math.cos(q)], t, Math.sin(q));
        this.v(add(p, n, radii[i]), n, k / sides, i / pts.length, w, BARK);
      }
      return base;
    });
    for (let i = 0; i < rings.length - 1; i++)
      for (let k = 0; k < sides; k++) {
        const a = rings[i] + k,
          b = rings[i + 1] + k;
        this.idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
  }
  card(c: P3, right: P3, up: P3, w: number, h: number, n: P3, shade: number, cell: number) {
    const q = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([a, b]) =>
      this.v(add(add(c, right, (a * w) / 2), up, (b * h) / 2), n, (a + 1) / 2, (b + 1) / 2, shade, cell),
    );
    this.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  }
  /** Two corners across a blade; returns the first. */
  strip(p: P3, side: P3, half: number, n: P3, shade: number, v: number, cell: number) {
    const i = this.v(add(p, side, -half), n, 0, v, shade, cell);
    this.v(add(p, side, half), n, 1, v, shade, cell);
    return i;
  }
  /** A frond: a strip whose two halves fold up from the rib like a shallow V. */
  frond(pts: P3[], side: P3, width: number, fold: number, shade: number) {
    const ids = pts.map((p, i) => {
      const v = i / (pts.length - 1),
        lift: P3 = [0, width * 0.5 * fold, 0],
        n: P3 = [p[0] * 0.05, 1, p[2] * 0.05];
      return [-1, 0, 1].map((s) =>
        this.v(
          add(add(p, side, (s * width) / 2), lift, Math.abs(s)),
          add(n, side, -s * fold),
          (s + 1) / 2,
          v,
          shade * lerp(0.75, 1, v),
          CELL.frond,
        ),
      );
    });
    for (let i = 0; i < ids.length - 1; i++)
      for (const k of [0, 1])
        this.idx.push(ids[i][k], ids[i][k + 1], ids[i + 1][k + 1], ids[i][k], ids[i + 1][k + 1], ids[i + 1][k]);
  }
}

interface Clump {
  at: P3;
  /** Horizontal and vertical radius. */
  r: number;
  h: number;
}
interface Habit {
  /** Height of the first fork and trunk radius at the ground, metres. */
  fork: number;
  girth: number;
  clumps: Clump[];
  cell: number;
  /** Leaf cards at full detail per square metre of clump, and their size in metres. */
  density: number;
  size: number;
  /** 0: cards lie on the clump's surface. 1: cards lie level, in tiers. */
  level: number;
  /** How far limbs sag below the straight line to their clump: upright (0) to arching (1). */
  arch: number;
}

/** How much light reaches p through the clumps, looking up, outward and between. */
function open(p: P3, clumps: Clump[], out: P3): number {
  const inside = (q: P3) =>
    clumps.some(
      (c) => ((q[0] - c.at[0]) / c.r) ** 2 + ((q[1] - c.at[1]) / c.h) ** 2 + ((q[2] - c.at[2]) / c.r) ** 2 < 0.72,
    );
  let sum = 0;
  for (const d of [[0, 1, 0], norm([out[0], 1, out[2]]), norm([out[0], 0.25, out[2]])] as P3[]) {
    let depth = 0;
    for (let s = 0.35; s < 4.5; s += 0.45) if (inside(add(p, d, s))) depth += 0.45;
    sum += Math.exp(-0.62 * depth);
  }
  return 0.2 + (0.8 * sum) / 3;
}

function grow(m: TreeMesh, h: Habit, seed: number, sides: number, finest: number) {
  /** Fork toward the clumps, splitting them across their widest spread until each has its own limb. */
  const branch = (from: P3, dir: P3, set: Clump[], r: number, depth: number) => {
    if (r < finest) return;
    const mean = set.reduce<P3>((s, c) => add(s, c.at, 1 / set.length), [0, 0, 0]),
      last = set.length === 1,
      to = last ? add(mean, [0, -set[0].h * 0.35, 0]) : mix(from, mean, depth ? 0.42 : 0.3),
      len = Math.hypot(...add(to, from, -1)),
      n = r > 0.05 ? 3 : 1,
      pts: P3[] = [from];
    for (let i = 1; i <= n; i++) {
      const t = i / n,
        straight = mix(from, to, t),
        lead = add(from, dir, len * t),
        wander = (hash(seed, depth, i, set.length) - 0.5) * 0.14 * len * (1 - t);
      const q = mix(lead, straight, 0.35 + 0.65 * t);
      pts.push([q[0] + wander, q[1] - h.arch * len * 0.16 * Math.sin(Math.PI * t), q[2] - wander]);
    }
    const end = last ? Math.min(r * 0.35, 0.02) : r * 0.86;
    m.limb(
      pts,
      pts.map((_, i) => lerp(r, end, i / n)),
      Math.max(3, Math.round(sides * clamp(r / h.girth + 0.35, 0.4, 1))),
      [0.72, last ? 0.35 : 0.5],
    );
    if (last) return;
    const tip = pts[n],
      heading = norm(add(pts[n], pts[n - 1], -1)),
      spread = set.map((c) => add(c.at, mean, -1)),
      axis = spread.reduce((a, b) => (Math.hypot(...b) > Math.hypot(...a) ? b : a)),
      side = spread.map((v) => v[0] * axis[0] + v[1] * axis[1] * 0.5 + v[2] * axis[2]),
      order = set.map((c, i) => ({ c, s: side[i] })).sort((a, b) => a.s - b.s),
      cut = clamp(Math.round(set.length * lerp(0.36, 0.64, hash(seed, depth, set.length, 9))), 1, set.length - 1);
    for (const part of [order.slice(0, cut), order.slice(cut)]) {
      const share = part.length / set.length;
      branch(
        tip,
        heading,
        part.map((o) => o.c),
        r * 0.86 * share ** 0.42,
        depth + 1,
      );
    }
  };
  const foot: P3 = [0, -0.7, 0],
    lean: P3 = [0.18 * (hash(seed, 1) - 0.5) * h.fork, h.fork, 0.18 * (hash(seed, 2) - 0.5) * h.fork];
  // Roots flare at the ground, and the bole runs on below it so a slope never shows its underside.
  m.limb(
    [foot, [0, 0.05, 0], mix([0, 0, 0], lean, 0.12), mix([0, 0, 0], lean, 0.5), lean],
    [1.7, 1.45, 1.06, 0.92, 0.66].map((k) => k * h.girth),
    sides,
    [0.75, 0.75],
  );
  // The first fork is three- or four-way: group clumps by bearing.
  const ways = h.clumps.length > 9 ? 4 : 2,
    by = h.clumps.map((c) => ({ c, a: Math.atan2(c.at[2], c.at[0]) })).sort((a, b) => a.a - b.a);
  for (let w = 0; w < ways; w++) {
    const part = by.slice(Math.floor((w * by.length) / ways), Math.floor(((w + 1) * by.length) / ways)).map((o) => o.c);
    if (part.length)
      branch(lean, norm([0, 1, 0]), part, h.girth * 1.12 * (part.length / h.clumps.length) ** 0.42, 1);
  }
}

function foliage(m: TreeMesh, h: Habit, seed: number, density: number, size: number) {
  const top = Math.max(...h.clumps.map((c) => c.at[1] + c.h)),
    low = Math.min(...h.clumps.map((c) => c.at[1] - c.h)),
    centre: P3 = [0, lerp(low, top, 0.35), 0];
  h.clumps.forEach((c, ci) => {
    const n = Math.max(3, Math.round(density * 4 * Math.PI * c.r * lerp(c.h, c.r, 0.4)));
    for (let i = 0; i < n; i++) {
      // Fibonacci sphere, thinned underneath, pushed in and out so the surface is ragged.
      const y = 1 - ((i + 0.5) / n) * 1.62,
        a = i * 2.39996 + ci,
        q = Math.sqrt(Math.max(0, 1 - y * y)),
        u: P3 = [Math.cos(a) * q, y, Math.sin(a) * q],
        k = lerp(0.55, 1.0, Math.sqrt(hash(seed, ci, i)));
      const p: P3 = [c.at[0] + u[0] * c.r * k, c.at[1] + u[1] * c.h * k, c.at[2] + u[2] * c.r * k],
        crown = norm(add(p, centre, -1)),
        face = norm([u[0] / c.r, u[1] / c.h, u[2] / c.r]),
        n0 = norm([
          face[0] * 0.75 + crown[0] * 0.55,
          face[1] * 0.75 + crown[1] * 0.55 + 0.12,
          face[2] * 0.75 + crown[2] * 0.55,
        ]);
      const j = (s: number) => hash(seed + s, ci, i) - 0.5,
        tilt = lerp(0.95, 0.5, h.level),
        plane = norm(mix(add(face, [j(1), j(2), j(3)], 2 * tilt * 0.75), [j(4) * 0.9, 1, j(5) * 0.9], h.level)),
        s0 = norm(cross(plane, Math.abs(plane[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])),
        t0 = cross(plane, s0),
        yaw = hash(seed, i, ci, 6) * 6.283,
        right = add([s0[0] * Math.cos(yaw), s0[1] * Math.cos(yaw), s0[2] * Math.cos(yaw)], t0, Math.sin(yaw));
      const w = size * lerp(0.78, 1.22, hash(seed, i, ci, 7));
      m.card(p, right, cross(plane, right), w, w, n0, open(p, h.clumps, crown), h.cell);
    }
  });
}

/** Rain tree: a low fork, long rising limbs, and thin level pads that only cover the top of the umbrella. */
function umbrella(s: Species): Habit {
  const n = 46,
    clumps: Clump[] = [];
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n,
      a = i * 2.39996 + (hash(i, 1) - 0.5) * 0.6,
      r = Math.sqrt(f) * lerp(0.84, 0.98, hash(i, 2)) * (0.93 + 0.07 * Math.sin(a * 3)),
      R = s.radius * lerp(0.16, 0.24, hash(i, 3)),
      y = s.height * (0.93 - 0.33 * r ** 2.4 - 0.07 * hash(i, 4)) - R * 0.32;
    clumps.push({ at: [Math.cos(a) * r * (s.radius - R * 0.8), y, Math.sin(a) * r * (s.radius - R * 0.8)], r: R, h: R * 0.42 });
  }
  return { fork: s.height * 0.2, girth: 0.52, clumps, cell: CELL.feather, density: 1.45, size: 1.35, level: 0.72, arch: 1 };
}
/** Clumps spread over an egg-shaped crown between two heights, with a few inside to close it. `ragged`: how far in from the outline the hollows go, as a share of it. */
function crown(s: Species, base: number, n: number, rel: [number, number], squash: number, broadest: number, ragged: number): Clump[] {
  return Array.from({ length: n }, (_, i) => {
    const f = (i + 0.5) / n,
      y = lerp(0.02, 0.98, f),
      a = i * 2.39996 + (hash(i, 21) - 0.5) * 0.9,
      wide = Math.sin(Math.PI * clamp(y ** (Math.log(0.5) / Math.log(broadest)), 0.05, 0.95)) ** 0.62,
      inner = i % 5 === 2 ? 0.35 : lerp(ragged, 1.06, hash(i, 22)),
      R = s.radius * lerp(rel[0], rel[1], hash(i, 23)),
      r = Math.max(0, s.radius * wide * inner - R * 0.72);
    return {
      at: [Math.cos(a) * r, lerp(s.height * base + R * squash, s.height - R * squash, y), Math.sin(a) * r],
      r: R,
      h: R * squash,
    };
  });
}
function habit(s: Species): Habit {
  switch (s.name) {
    case 'raintree':
      return umbrella(s);
    case 'broadleaf':
      return { fork: s.height * 0.24, girth: 0.3, clumps: crown(s, 0.2, 27, [0.24, 0.44], 0.72, 0.4, 0.62), cell: CELL.broad, density: 1.9, size: 1.15, level: 0.12, arch: 0.3 };
    case 'forest':
      return { fork: s.height * 0.34, girth: 0.24, clumps: crown(s, 0.26, 28, [0.26, 0.46], 0.75, 0.6, 0.68), cell: CELL.broad, density: 1.5, size: 1.3, level: 0.1, arch: 0.15 };
    case 'shrub':
      return { fork: 0.35, girth: 0.09, clumps: crown(s, 0, 17, [0.28, 0.5], 0.82, 0.36, 0.66), cell: CELL.broad, density: 3.6, size: 0.78, level: 0.1, arch: 0.2 };
    case 'slim':
      return { fork: s.height * 0.16, girth: 0.08, clumps: crown(s, 0.1, 26, [0.26, 0.46], 0.95, 0.3, 0.55), cell: CELL.broad, density: 3.2, size: 0.72, level: 0.15, arch: 0.25 };
    default:
      return { fork: s.height * 0.26, girth: 0.12, clumps: crown(s, 0.24, 21, [0.22, 0.42], 0.6, 0.45, 0.6), cell: CELL.fine, density: 3, size: 0.9, level: 0.3, arch: 0.3 };
  }
}

interface PalmHabit {
  trunk: number[];
  fronds: number;
  length: number;
  width: number;
  /** Highest and lowest frond angle, radians from level. */
  rise: [number, number];
  droop: number;
  shaft: number;
}
const PALMS: Record<string, PalmHabit> = {
  palm: { trunk: [0.24, 0.15, 0.14], fronds: 20, length: 3.6, width: 1.35, rise: [1.15, -0.45], droop: 0.62, shaft: 0 },
  // Royal type: a stout pale bole, smooth green crownshaft and plume-like fronds (dossier photo ucc-03).
  royalpalm: { trunk: [0.3, 0.24, 0.2], fronds: 17, length: 3.9, width: 1.7, rise: [1.2, -0.25], droop: 0.7, shaft: 1.5 },
};
function palm(s: Species, p: PalmHabit, lod: 0 | 1): TreeMesh {
  const m = new TreeMesh(),
    seg = lod ? 3 : 6,
    sides = lod ? 5 : 9,
    y = s.height - p.length * 0.62,
    bend = p.shaft ? 0 : 0.35,
    line = (t: number): P3 => [bend * Math.sin(t * 1.3), lerp(-0.6, y - p.shaft, t), 0.1 * t];
  const ts = Array.from({ length: seg + 1 }, (_, i) => i / seg);
  m.limb(
    ts.map(line),
    ts.map((t) => (t < 0.5 ? lerp(p.trunk[0], p.trunk[1], t * 2) : lerp(p.trunk[1], p.trunk[2], t * 2 - 1))),
    sides,
    [0.85, 0.7],
  );
  const head = line(1);
  if (p.shaft) {
    const a = head,
      b: P3 = [head[0], y, head[2]];
    m.card(mix(a, b, 0.5), [1, 0, 0], [0, 1, 0], 0.4, p.shaft, [0, 0.3, 1], 0.8, CELL.fine);
    m.card(mix(a, b, 0.5), [0, 0, 1], [0, 1, 0], 0.4, p.shaft, [1, 0.3, 0], 0.8, CELL.fine);
    m.limb([a, b], [p.trunk[2] * 1.05, p.trunk[2] * 0.6], sides, [0.55, 0.5]);
  }
  const count = lod ? Math.round(p.fronds * 0.7) : p.fronds,
    top: P3 = [head[0], y, head[2]],
    bits = lod ? 3 : 6;
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996,
      up = lerp(p.rise[0], p.rise[1], (i + 0.5) / count),
      L = p.length * lerp(0.9, 1.05, hash(i, 41)),
      d: P3 = [Math.cos(a), 0, Math.sin(a)],
      pts = Array.from({ length: bits + 1 }, (_, k): P3 => {
        const t = k / bits;
        return [
          top[0] + d[0] * L * t * Math.cos(up * 0.8),
          top[1] + L * (Math.sin(up) * t - p.droop * t * t),
          top[2] + d[2] * L * t * Math.cos(up * 0.8),
        ];
      });
    m.frond(pts, [-d[2], 0, d[0]], p.width, 0.35, lerp(1, 0.5, i / count));
  }
  return m;
}

/** Full detail to about 40 m, the light mesh to about 130 m. Both come from one habit, so the swap keeps its outline. */
export function speciesMesh(i: number, lod: 0 | 1): TreeMesh {
  const s = TREE_SPECIES[i];
  if (PALMS[s.name]) return palm(s, PALMS[s.name], lod);
  const m = new TreeMesh(),
    h = habit(s);
  if (lod) {
    grow(m, h, i * 7 + 3, 5, h.girth * 0.16);
    foliage(m, h, i * 7 + 3, h.density * 0.24, h.size * 1.85);
  } else {
    grow(m, h, i * 7 + 3, 9, 0.004);
    foliage(m, h, i * 7 + 3, h.density, h.size);
  }
  return m;
}

/** Low planting at unit size: sizes in bake/planting.ts scale it. `far` is the coarse stand-in for every kind. */
export function plantMesh(kind: Plant | 'far'): TreeMesh {
  const m = new TreeMesh();
  if (kind === 'strap') {
    // Long blades from one root, the inner ones upright and the outer ones bent over.
    for (let i = 0; i < 15; i++) {
      const a = i * 2.39996,
        out = lerp(0.12, 0.95, i / 14),
        L = lerp(0.95, 0.7, i / 14) * lerp(0.85, 1.15, hash(i, 71)),
        w = lerp(0.055, 0.085, hash(i, 72)),
        d: P3 = [Math.cos(a), 0, Math.sin(a)],
        side: P3 = [-d[2], 0, d[0]],
        ring = [0, 0.4, 0.75, 1].map((t) => {
          const r = L * (0.05 + out * (0.45 * t + 0.45 * t * t)),
            y = L * (t * 1.05 - out * 0.62 * t * t) - 0.03,
            k = w * [0.7, 1, 0.75, 0.08][Math.round(t * 3)],
            n: P3 = [-d[0] * 0.5 * (1 - out), 0.8, -d[2] * 0.5 * (1 - out)],
            light = lerp(0.35, 1, t) * lerp(0.75, 1, 1 - i / 28);
          return m.strip([d[0] * r, y, d[2] * r], side, k, n, light, t, BLADE);
        });
      for (let k = 0; k < 3; k++) m.idx.push(ring[k], ring[k] + 1, ring[k + 1] + 1, ring[k], ring[k + 1] + 1, ring[k + 1]);
    }
    return m;
  }
  if (kind === 'bush' || kind === 'far') {
    // A few leafy heads at different heights, not one ball.
    const heads = kind === 'far' ? 3 : 6,
      per = kind === 'far' ? 3 : 7;
    for (let h = 0; h < heads; h++) {
      const a = h * 2.39996,
        r = h ? 0.27 : 0,
        c: P3 = [Math.cos(a) * r, lerp(1.0, 0.3, h / heads), Math.sin(a) * r];
      for (let i = 0; i < per; i++) {
        const y = 1 - ((i + 0.5) / per) * 1.35,
          b = i * 2.39996 + h,
          q = Math.sqrt(Math.max(0, 1 - y * y)),
          u: P3 = [Math.cos(b) * q, y, Math.sin(b) * q],
          j = (s: number) => hash(h, i, s, 81) - 0.5,
          plane = norm(add(u, [j(1), j(2), j(3)], 1.2)),
          s0 = norm(cross(plane, Math.abs(plane[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])),
          w = (kind === 'far' ? 0.85 : 0.5) * lerp(0.85, 1.2, hash(h, i, 82));
        m.card(add(c, u, 0.24), s0, cross(plane, s0), w, w, add(u, [c[0], 0.35, c[2]]), clamp(0.35 + 0.35 * c[1] + 0.35 * y, 0.22, 1), CELL.broad);
      }
    }
    return m;
  }
  if (kind === 'fern') {
    // Arching fronds from one root: the fern beds at the ERC and the ground layer of the ridge woods.
    for (let i = 0; i < 11; i++) {
      const a = i * 2.39996,
        up = lerp(1.15, 0.35, i / 10),
        L = lerp(0.62, 0.85, hash(i, 51)),
        d: P3 = [Math.cos(a), 0, Math.sin(a)];
      m.frond(
        [0, 0.5, 1].map((t): P3 => [
          d[0] * L * t * Math.cos(up * 0.7),
          L * (Math.sin(up) * t - 0.42 * t * t) - 0.03,
          d[2] * L * t * Math.cos(up * 0.7),
        ]),
        [-d[2], 0, d[0]],
        0.36,
        0.3,
        lerp(1, 0.6, i / 10),
      );
    }
    return m;
  }
  // A clipped hedge length runs along x and closes with its neighbours; a mound is round and looser.
  const hedge = kind === 'hedge',
    n = hedge ? 60 : 30;
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 1.12,
      a = i * 2.39996,
      q = Math.sqrt(Math.max(0, 1 - y * y)),
      u: P3 = [Math.cos(a) * q, y, Math.sin(a) * q];
    const box = (v: number, k: number) => Math.sign(v) * Math.abs(v) ** k,
      p: P3 = hedge
        ? [box(u[0], 0.7) * 1.0, 0.36 + box(u[1], 0.45) * 0.3, box(u[2], 0.5) * 0.36]
        : [u[0] * 0.46, 0.26 + u[1] * 0.36, u[2] * 0.46];
    const j = (s: number) => hash(i, s, 61) - 0.5,
      plane = norm(add(u, [j(1), j(2), j(3)], hedge ? 0.7 : 1.1)),
      s0 = norm(cross(plane, Math.abs(plane[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])),
      t0 = cross(plane, s0),
      w = (hedge ? 0.48 : 0.5) * lerp(0.85, 1.2, hash(i, 62));
    m.card(p, s0, t0, w, w, add(u, [0, 0.35, 0]), clamp(0.55 + 0.45 * y, 0.3, 1), hedge ? CELL.fine : CELL.broad);
  }
  return m;
}

export function encodeTree(blob: Blob, m: TreeMesh): MeshHeader {
  const n = m.pos.length / 3,
    dv = new DataView(new ArrayBuffer(n * VERTEX_STRIDE));
  for (let i = 0; i < n; i++) {
    const o = i * VERTEX_STRIDE;
    for (let k = 0; k < 3; k++) {
      dv.setInt16(o + k * 2, Math.round(m.pos[i * 3 + k] / TREE_STEP), true);
      dv.setInt8(o + 8 + k, Math.round(m.nrm[i * 3 + k] * 127));
    }
    dv.setUint8(o + 11, 255);
    dv.setUint8(o + 12, Math.round(m.uv[i * 4] * 255));
    dv.setUint8(o + 13, Math.round(m.uv[i * 4 + 1] * 255));
    dv.setUint8(o + 14, Math.round(m.uv[i * 4 + 2] * 255));
    dv.setUint8(o + 15, m.uv[i * 4 + 3]);
  }
  return finishMesh(blob, new Uint8Array(dv.buffer), new Uint32Array(m.idx));
}
