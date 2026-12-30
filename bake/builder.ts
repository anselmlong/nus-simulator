import { readFileSync } from 'node:fs';
import { ExtrudeGeometry } from 'three';
import { FontLoader, type Font } from 'three/examples/jsm/loaders/FontLoader.js';
import { LEVELS } from '../shared/format.ts';
import type { Surface } from '../shared/materials.ts';
import type { BuildingDef } from './world.ts';
import { wallFacade, type FacadeRecipe } from './facade.ts';
import {
  area,
  clean,
  dist2,
  edgeNormal,
  hash,
  inside,
  bbox,
  lerp,
  offset,
  resample,
  segDist,
  triangulate,
  type P2,
  type P3,
  type Ring,
} from './geom.ts';
import { Mesh, packSurface, scaleHex } from './mesh.ts';
import type { Paving } from './ground.ts';
import type { Occluders } from './occluders.ts';
import type { Grade, Terrain } from './terrain.ts';

export type { Surface } from '../shared/materials.ts';
export { surf } from '../shared/materials.ts';
export type { FacadeRecipe } from './facade.ts';
export type { Grade } from './terrain.ts';
export * from './geom.ts';

/** How far away a piece is still drawn: about 160 m, 400 m, 1 km, always. */
export type Reach = 'near' | 'mid' | 'far' | 'always';
const REACH: Record<Reach, number> = { near: 0, mid: 1, far: 2, always: 3 };
/** Ring simplification tolerance per level, metres. */
const TOLERANCE = [0, 0.12, 0.5, 1.5];

export type TreeSpecies = 'raintree' | 'palm' | 'broadleaf' | 'shrub' | 'ornamental' | 'forest' | 'royalpalm' | 'slim';
/** Same order as TREE_SPECIES in shared/flora.ts. */
export const SPECIES: TreeSpecies[] = ['raintree', 'palm', 'broadleaf', 'shrub', 'ornamental', 'forest', 'royalpalm', 'slim'];
/** Height follows from radius: each species keeps its own proportions. */
export interface TreeSpec {
  x: number;
  z: number;
  radius: number;
  species: TreeSpecies;
  y?: number;
}

/** What a building module may read. Everything else reaches it through the Builder. */
export interface Site {
  ground(x: number, z: number): number;
  /** The surveyed footprint and tags of a building id. */
  def(id: string): BuildingDef;
}
export interface BuildingModule {
  id: string;
  /** world.json building ids this module draws instead of the generic builder. */
  replaces: string[];
  /** OSM steps, linkways or bridges this module draws itself. */
  replacesRoads?: string[];
  /** Photos, drawings or data behind the shape. */
  sources: string[];
  /** Everything not backed by a source. */
  guesses: string[];
  /** Ground reshaping, applied before anything is draped. */
  grades?: Grade[];
  /** Areas paved around the building (drawn by the ground shader). */
  paving?: Paving[];
  /** World trees inside these rings are dropped: the module plants its own, or a photo shows none. */
  clearTrees?: Ring[];
  build(b: Builder, site: Site): void;
  /** Runs once every building stands, for passages cut through them with `Builder.bore`. */
  after?(b: Builder, site: Site): void;
}
export const defineBuilding = (m: BuildingModule) => m;

const fonts = new Map<string, Font>();
const fontDir = new URL('../node_modules/three/examples/fonts/', import.meta.url);
function font(name: string): Font {
  let f = fonts.get(name);
  if (!f)
    fonts.set(
      name,
      (f = new FontLoader().parse(JSON.parse(readFileSync(new URL(`${name}.typeface.json`, fontDir), 'utf8')))),
    );
  return f;
}

/** Height of a capital H at size 1: 1.01 in helvetiker, 0.93 in optimer. */
const caps = new Map<Font, number>();
function capHeight(f: Font): number {
  let c = caps.get(f);
  if (!c) caps.set(f, (c = Math.max(...f.generateShapes('H', 1).flatMap((s) => s.getPoints()).map((p) => p.y))));
  return c;
}

function simplify(r: Ring, tol: number): P2[] {
  if (!tol || r.length < 6) return r.slice();
  const keep = new Uint8Array(r.length),
    far = r.reduce((b, p, i) => (dist2(p, r[0]) > dist2(r[b], r[0]) ? i : b), 0);
  const go = (a: number, b: number) => {
    let m = -1,
      d = tol;
    for (let i = a + 1; i < b; i++) {
      const e = segDist(r[i % r.length][0], r[i % r.length][1], r[a], r[b % r.length]);
      if (e > d) {
        d = e;
        m = i;
      }
    }
    if (m > 0) {
      keep[m] = 1;
      go(a, m);
      go(m, b);
    }
  };
  keep[0] = keep[far] = 1;
  go(0, far);
  go(far, r.length);
  const o = r.filter((_, i) => keep[i]);
  return o.length < 3 ? r.slice() : o;
}

/** Per edge: normals at its two ends, shared across corners gentler than ~40 degrees. */
function smoothNormals(r: Ring, closed: boolean): [P2, P2][] {
  const n = r.length,
    e = closed ? n : n - 1,
    ns: P2[] = [];
  for (let i = 0; i < e; i++) ns.push(edgeNormal(r[i], r[(i + 1) % n]));
  const avg = (a: P2, b: P2 | undefined): P2 => {
    if (!b || a[0] * b[0] + a[1] * b[1] < 0.77) return a;
    const x = a[0] + b[0],
      z = a[1] + b[1],
      l = Math.hypot(x, z);
    return [x / l, z / l];
  };
  return ns.map((c, i) => [
    avg(c, closed || i ? ns[(i + e - 1) % e] : undefined),
    avg(c, closed || i < e - 1 ? ns[(i + 1) % e] : undefined),
  ]);
}

/** Removes the part of every triangle that lies behind all the planes, in place. */
function cut(m: Mesh, planes: [number, number, number, number][], box: number[]) {
  const n = m.idx.n,
    P = () => m.pos.a;
  let w = 0;
  const extra: number[] = [];
  for (let t = 0; t < n; t += 3) {
    const v = [m.idx.a[t], m.idx.a[t + 1], m.idx.a[t + 2]],
      a = P(),
      out = [0, 1, 2].some((k) => v.every((i) => a[i * 3 + k] <= box[k]) || v.every((i) => a[i * 3 + k] >= box[k + 3]));
    // The polygon still inside every plane tried so far; what each plane shaves off is kept.
    let poly = v;
    const kept: number[][] = [];
    if (!out)
      for (const [nx, ny, nz, d] of planes) {
        const side = poly.map((i) => nx * P()[i * 3] + ny * P()[i * 3 + 1] + nz * P()[i * 3 + 2] - d),
          front: number[] = [],
          back: number[] = [];
        poly.forEach((i, k) => {
          const j = (k + 1) % poly.length,
            [s, e] = [side[k], side[j]];
          (s >= 0 ? front : back).push(i);
          if (s >= 0 !== e >= 0) {
            const x = between(m, i, poly[j], s / (s - e));
            front.push(x);
            back.push(x);
          }
        });
        if (front.length > 2) kept.push(front);
        poly = back;
        if (poly.length < 3) break;
      }
    if (out || poly.length < 3) {
      m.idx.a[w++] = v[0];
      m.idx.a[w++] = v[1];
      m.idx.a[w++] = v[2];
    } else for (const f of kept) for (let k = 1; k + 1 < f.length; k++) extra.push(f[0], f[k], f[k + 1]);
  }
  m.idx.n = w;
  for (let i = 0; i < extra.length; i += 3) m.tri(extra[i], extra[i + 1], extra[i + 2]);
}
function between(m: Mesh, i: number, j: number, t: number): number {
  const mix = (a: Float32Array, k: number) => lerp(a[i * 3 + k], a[j * 3 + k], t),
    [p, n] = [m.pos.a, m.nrm.a];
  return m.vert([mix(p, 0), mix(p, 1), mix(p, 2)], [mix(n, 0), mix(n, 1), mix(n, 2)], m.col.a[i]);
}

export interface PrismOpts {
  holes?: Ring[];
  top?: Surface | false;
  bottom?: Surface | false;
  sides?: boolean;
  reach?: Reach;
  collide?: boolean;
  occlude?: boolean;
}
export interface GlazingOpts {
  y0: number;
  y1: number;
  bay: number;
  glass: Surface;
  mullion?: { width: number; depth: number; surface: Surface };
  /** Heights of horizontal bars. */
  transoms?: number[];
  closed?: boolean;
  reach?: Reach;
  collide?: boolean;
}

/** The authoring surface. Calls describe parts; levels of detail, collision and sky occlusion follow from them. */
export class Builder {
  lods = Array.from({ length: LEVELS }, () => new Mesh());
  walls: number[] = [];
  floors: number[] = [];
  shrubs: number[] = [];
  /** Lettering on buildings, so that nothing is planted in front of it: middle, half width, height, way it faces. */
  lettering: { x: number; z: number; half: number; y: number; n: P2 }[] = [];
  trees: TreeSpec[] = [];
  beds: Ring[] = [];
  private occ: Occluders;
  readonly terrain: Terrain;
  constructor(occ: Occluders, terrain: Terrain) {
    this.occ = occ;
    this.terrain = terrain;
  }

  private each(reach: Reach, fn: (m: Mesh, level: number) => void) {
    for (let l = 0; l <= REACH[reach]; l++) fn(this.lods[l], l);
  }

  /** Block people. Paths are drawn left to right as seen from either side. */
  barrier(path: Ring, y0: number, y1: number, closed = false) {
    for (let i = 0; i < path.length - (closed ? 0 : 1); i++) {
      const a = path[i],
        b = path[(i + 1) % path.length];
      this.walls.push(a[0], a[1], b[0], b[1], y0, y1);
    }
  }
  /** Cut the space over a convex ring between two heights out of everything built so far: faces, walls and shade, not floors. */
  bore(ring0: Ring, y0: number, y1: number) {
    const ring = clean(ring0, 1e-3),
      box = bbox(ring),
      // Kept where n.p >= d for some plane: the inside of the cut lies below every one of them.
      planes: [number, number, number, number][] = ring.map((p, i) => {
        const [nx, nz] = edgeNormal(p, ring[(i + 1) % ring.length]);
        return [nx, 0, nz, nx * p[0] + nz * p[1] + 0.02];
      });
    planes.push([0, 1, 0, y1 + 0.02], [0, -1, 0, -y0 - 1e-3]);
    for (const m of this.lods) cut(m, planes, [box[0], y0, box[1], box[2], y1, box[3]]);
    const kept: number[] = [];
    for (let i = 0; i < this.walls.length; i += 6) {
      const [ax, az, bx, bz, lo, hi] = this.walls.slice(i, i + 6);
      let t0 = 0,
        t1 = 1;
      if (lo < y1 && hi > y0)
        for (const [nx, , nz, d] of planes.slice(0, -2)) {
          const [a, c] = [nx * ax + nz * az - d, nx * bx + nz * bz - d];
          if (a >= 0 && c >= 0) t0 = 1;
          else if (a >= 0) t0 = Math.max(t0, a / (a - c));
          else if (c >= 0) t1 = Math.min(t1, a / (a - c));
        }
      else t0 = 1;
      if (t0 >= t1) {
        kept.push(ax, az, bx, bz, lo, hi);
        continue;
      }
      const at = (t: number): P2 => [ax + (bx - ax) * t, az + (bz - az) * t],
        [p, q] = [at(t0), at(t1)];
      if (t0 > 1e-3) kept.push(ax, az, ...p, lo, hi);
      if (t1 < 1 - 1e-3) kept.push(...q, bx, bz, lo, hi);
      if (lo < y0 - 0.02) kept.push(...p, ...q, lo, y0);
      if (hi > y1 + 0.02) kept.push(...p, ...q, y1, hi);
    }
    this.walls = kept;
    this.occ.remove(ring, y0, y1);
  }

  /** Let people stand on it. */
  floor(ring: Ring, y: number, holes: readonly Ring[] = []) {
    if (ring.length < 3 || !Number.isFinite(y)) return;
    this.occ.lid(ring, y, holes);
    const hs = holes.filter((h) => h.length >= 3);
    // Holes join the outline through a seam walked twice, which an even-odd inside test ignores.
    const r = [...ring, ...hs.flatMap((h) => [ring[0], ...h, h[0]]), ...(hs.length ? [ring[0]] : [])];
    this.floors.push(r.length, y, ...r.flatMap((p) => [p[0], p[1]]));
  }

  /** A vertical extrusion: podiums, slabs, plinths, roofs. */
  prism(ring0: Ring, y0: number, y1: number, s: Surface, o: PrismOpts = {}) {
    if (!Number.isFinite(y0) || !Number.isFinite(y1) || y1 <= y0)
      throw new Error(`prism: invalid y range [${y0}, ${y1}]`);
    if (ring0.some((p) => !Number.isFinite(p[0]) || !Number.isFinite(p[1])))
      throw new Error(`prism: non-finite vertex coordinate`);
    const ring = clean(ring0, 1e-3);
    if (ring.length < 3) throw new Error(`prism: degenerate ring (${ring0.length} points)`);
    const holes = (o.holes ?? []).map((h) => clean(h, 1e-3)).filter((h) => h.length >= 3),
      top = o.top ?? s,
      bot = o.bottom ?? false;
    this.each(o.reach ?? 'always', (m, l) => {
      const r = simplify(ring, TOLERANCE[l]),
        hs = l === 3 ? [] : holes.map((h) => simplify(h, TOLERANCE[l]));
      const side = (q: Ring, sign: number) => {
        const ns = smoothNormals(q, true),
          c = packSurface(s);
        q.forEach((a, i) => {
          const b = q[(i + 1) % q.length],
            [n0, n1] = ns[i],
            u: P3 = [n0[0] * sign, 0, n0[1] * sign],
            v: P3 = [n1[0] * sign, 0, n1[1] * sign];
          m.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [u, v, v, u], c);
        });
      };
      if (o.sides !== false) {
        side(r, 1);
        hs.forEach((h) => side(h, -1));
      }
      const { pts, tris } = triangulate(r, hs);
      for (const [y, n, sf] of [
        [y1, 1, top],
        [y0, -1, bot],
      ] as const) {
        if (!sf) continue;
        const c = packSurface(sf),
          base = m.vertexCount;
        for (const p of pts) m.vert([p[0], y, p[1]], [0, n, 0], c);
        for (const t of tris) m.tri(base + t[0], base + t[1], base + t[2]);
      }
    });
    if (o.collide !== false) {
      if (y1 - y0 > 0.3) this.barrier(ring, y0, y1, true);
      this.floor(ring, y1, holes);
      holes.forEach((h) => this.barrier(h, y0, y1, true));
    }
    if (o.occlude !== false && y1 - y0 > 0.25) this.occ.add(ring, y0, y1, holes);
  }

  /** One flat polygon in space (3 or 4 points). */
  face(p: readonly P3[], n: P3, s: Surface, reach: Reach = 'always') {
    this.each(reach, (m) => {
      const i = p.map((q) => m.vert(q, n, packSurface(s)));
      m.tri(i[0], i[1], i[2]);
      if (i[3] !== undefined) m.tri(i[0], i[2], i[3]);
    });
  }

  /** Sweep a [outward, height] profile round a ring, bottom to top: curved fascias, eaves, bowls. */
  sweep(ring0: Ring, profile: readonly P2[], s: Surface | Surface[], reach: Reach = 'always') {
    if (profile.length < 2) throw new Error(`sweep: profile needs at least 2 points (got ${profile.length})`);
    if (ring0.some((p) => !Number.isFinite(p[0]) || !Number.isFinite(p[1])))
      throw new Error(`sweep: non-finite vertex coordinate`);
    const ring = clean(ring0, 1e-3);
    if (ring.length < 3) throw new Error(`sweep: degenerate ring (${ring0.length} points)`);
    this.each(reach, (m, l) => {
      const r = simplify(ring, TOLERANCE[l]);
      const origIdx =
        l < 2 || profile.length <= 3
          ? profile.map((_, i) => i)
          : [0, profile.length >> 1, profile.length - 1];
      const prof = origIdx.map((i) => profile[i]);
      const rows = prof.map((p) => offset(r, p[0])),
        ns = smoothNormals(r, true);
      const pn = (i: number): P2 => {
        const a = prof[Math.max(0, i)],
          b = prof[Math.min(prof.length - 1, i + 1)],
          L = dist2(a, b) || 1;
        return [(b[1] - a[1]) / L, -(b[0] - a[0]) / L];
      };
      const at = (i: number): P2 => {
        // smooth along the profile too, unless it turns sharply
        const a = pn(i - 1),
          b = pn(i);
        if (a[0] * b[0] + a[1] * b[1] < 0.6) return b;
        const x = a[0] + b[0],
          y = a[1] + b[1],
          len = Math.hypot(x, y) || 1;
        return [x / len, y / len];
      };
      for (let k = 0; k < prof.length - 1; k++) {
        const f = pn(k),
          p0 = k ? at(k) : f,
          nx = pn(k + 1),
          p1 = k < prof.length - 2 && f[0] * nx[0] + f[1] * nx[1] >= 0.6 ? at(k + 1) : f;
        const c = packSurface(Array.isArray(s) ? s[Math.min(origIdx[k], s.length - 1)] : s),
          A = rows[k],
          B = rows[k + 1];
        r.forEach((_, i) => {
          const j = (i + 1) % r.length,
            [n0, n1] = ns[i],
            N = (n: P2, p: P2): P3 => {
              const nx0 = n[0] * p[0],
                ny0 = p[1],
                nz0 = n[1] * p[0],
                L = Math.hypot(nx0, ny0, nz0) || 1;
              return [nx0 / L, ny0 / L, nz0 / L];
            };
          m.quad(
            [A[i][0], prof[k][1], A[i][1]],
            [A[j][0], prof[k][1], A[j][1]],
            [B[j][0], prof[k + 1][1], B[j][1]],
            [B[i][0], prof[k + 1][1], B[i][1]],
            [N(n0, p0), N(n1, p0), N(n1, p1), N(n0, p1)],
            c,
          );
        });
      }
    });
  }

  /** Storeys of repeating bays round a ring, and round its courtyards facing inwards. Pass a function to vary the recipe per side. */
  storeys(
    ring0: Ring,
    v: { y0: number; floors: number; floorH: number; parapet?: number; base?: number; holes?: Ring[] },
    recipe: FacadeRecipe | ((a: P2, b: P2, len: number) => FacadeRecipe),
  ) {
    const ring = clean(ring0),
      holes = (v.holes ?? []).map((h) => clean(h)),
      top = v.y0 + v.floors * v.floorH + (v.parapet ?? 0);
    for (const loop of [ring, ...holes.map((h) => h.slice().reverse())])
      loop.forEach((a, i) => {
        const b = loop[(i + 1) % loop.length],
          r = typeof recipe === 'function' ? recipe(a, b, dist2(a, b)) : recipe;
        wallFacade(this.lods, { a, b, y0: v.y0, floors: v.floors, floorH: v.floorH, y1: top }, r);
        if (v.base !== undefined && v.base < v.y0) {
          const n = edgeNormal(a, b);
          this.each('always', (m) =>
            m.quad(
              [a[0], v.base!, a[1]],
              [b[0], v.base!, b[1]],
              [b[0], v.y0, b[1]],
              [a[0], v.y0, a[1]],
              [n[0], 0, n[1]],
              packSurface(r.wall),
            ),
          );
        }
      });
    for (const loop of [ring, ...holes]) this.barrier(loop, v.base ?? v.y0, top, true);
    this.occ.add(ring, v.base ?? v.y0, top, holes);
  }

  /** Flat roof behind a parapet. */
  roof(ring0: Ring, y: number, parapet: number, deck: Surface, coping: Surface, holes: Ring[] = []) {
    const ring = clean(ring0),
      inner = offset(ring, -0.3);
    this.prism(ring, y - 0.02, y, deck, { sides: false, holes, occlude: false });
    if (parapet <= 0) return;
    this.each('mid', (m) => {
      const c = packSurface(coping),
        ns = smoothNormals(ring, true);
      ring.forEach((a, i) => {
        const j = (i + 1) % ring.length,
          b = ring[j],
          A = inner[i],
          B = inner[j],
          t = y + parapet,
          [p, q] = ns[i];
        m.quad([a[0], t, a[1]], [b[0], t, b[1]], [B[0], t, B[1]], [A[0], t, A[1]], [0, 1, 0], c);
        m.quad(
          [A[0], y, A[1]],
          [B[0], y, B[1]],
          [B[0], t, B[1]],
          [A[0], t, A[1]],
          [
            [-p[0], 0, -p[1]],
            [-q[0], 0, -q[1]],
            [-q[0], 0, -q[1]],
            [-p[0], 0, -p[1]],
          ],
          c,
        );
      });
    });
  }

  /** A glass wall along any path, one flat pane per bay, so curves come out faceted like the real thing. */
  glazing(path0: Ring, o: GlazingOpts) {
    if (!Number.isFinite(o.y0) || !Number.isFinite(o.y1) || o.y1 <= o.y0)
      throw new Error(`glazing: invalid y range [${o.y0}, ${o.y1}]`);
    if (!Number.isFinite(o.bay) || o.bay <= 0) throw new Error(`glazing: invalid bay ${o.bay}`);
    const reach = REACH[o.reach ?? 'always'],
      closed = o.closed ?? false;
    const path: P2[] = closed
      ? clean(path0)
      : path0.filter((p, i) => i === 0 || dist2(p, path0[i - 1]) > 1e-4);
    if (path.length < (closed ? 3 : 2))
      throw new Error(`glazing: degenerate ${closed ? 'closed ring' : 'path'} (${path0.length} points)`);
    for (let l = 0; l <= reach; l++) {
      const m = this.lods[l],
        p =
          l === 0
            ? resample(path, o.bay, closed)
            : l === 1
              ? resample(path, o.bay * 2, closed)
              : simplify(path, TOLERANCE[l]);
      const e = closed ? p.length : p.length - 1;
      for (let i = 0; i < e; i++) {
        const a = p[i],
          b = p[(i + 1) % p.length],
          n = edgeNormal(a, b),
          N: P3 = [n[0], 0, n[1]];
        const s =
          l === 0
            ? {
                mat: o.glass.mat,
                hex: scaleHex(o.glass.hex, 0.85 + (0.3 * Math.round(hash(a[0], a[1], o.y0) * 6)) / 6),
              }
            : o.glass;
        m.quad([a[0], o.y0, a[1]], [b[0], o.y0, b[1]], [b[0], o.y1, b[1]], [a[0], o.y1, a[1]], N, packSurface(s));
        if (l === 0 && o.mullion) {
          this.post(a, n, o.y0, o.y1, o.mullion.width, o.mullion.depth, o.mullion.surface);
          for (const y of o.transoms ?? []) this.bar(a, b, y, 0.07, o.mullion.depth * 0.6, o.mullion.surface);
        }
      }
    }
    if (o.collide !== false) this.barrier(path, o.y0, o.y1, closed);
  }
  private post(p: P2, n: P2, y0: number, y1: number, w: number, d: number, s: Surface) {
    const t: P2 = [-n[1], n[0]],
      c = packSurface(s),
      m = this.lods[0],
      h = w / 2,
      q = (u: number, o: number, y: number): P3 => [p[0] + t[0] * u + n[0] * o, y, p[1] + t[1] * u + n[1] * o];
    m.quad(q(-h, d, y0), q(h, d, y0), q(h, d, y1), q(-h, d, y1), [n[0], 0, n[1]], c);
    m.quad(q(-h, 0, y0), q(-h, d, y0), q(-h, d, y1), q(-h, 0, y1), [-t[0], 0, -t[1]], c);
    m.quad(q(h, 0, y0), q(h, d, y0), q(h, d, y1), q(h, 0, y1), [t[0], 0, t[1]], c);
  }
  private bar(a: P2, b: P2, y: number, h: number, d: number, s: Surface) {
    const n = edgeNormal(a, b),
      c = packSurface(s),
      m = this.lods[0],
      A: P2 = [a[0] + n[0] * d, a[1] + n[1] * d],
      B: P2 = [b[0] + n[0] * d, b[1] + n[1] * d];
    m.quad([A[0], y, A[1]], [B[0], y, B[1]], [B[0], y + h, B[1]], [A[0], y + h, A[1]], [n[0], 0, n[1]], c);
    m.quad([a[0], y + h, a[1]], [b[0], y + h, b[1]], [B[0], y + h, B[1]], [A[0], y + h, A[1]], [0, 1, 0], c);
    m.quad([a[0], y, a[1]], [b[0], y, b[1]], [B[0], y, B[1]], [A[0], y, A[1]], [0, -1, 0], c);
  }

  /** Axis `yaw` turns the box about y; `at` is the centre of its base. */
  box(
    at: P3,
    size: P3,
    s: Surface,
    o: { yaw?: number; reach?: Reach; collide?: boolean; top?: Surface; occlude?: boolean } = {},
  ) {
    const c = Math.cos(o.yaw ?? 0),
      n = Math.sin(o.yaw ?? 0),
      h = [size[0] / 2, size[2] / 2];
    const r = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([u, v]): P2 => [at[0] + u * h[0] * c - v * h[1] * n, at[2] + u * h[0] * n + v * h[1] * c]);
    this.prism(r, at[1], at[1] + size[1], s, {
      reach: o.reach ?? 'mid',
      collide: o.collide ?? false,
      top: o.top,
      bottom: s,
      occlude: o.occlude ?? false,
    });
  }
  column(x: number, z: number, radius: number, y0: number, y1: number, s: Surface, reach: Reach = 'mid') {
    this.each(reach, (m, l) => {
      const n = l === 0 ? 12 : 5,
        c = packSurface(s);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 2 * Math.PI,
          b = ((i + 1) / n) * 2 * Math.PI,
          A: P3 = [Math.cos(a), 0, Math.sin(a)],
          B: P3 = [Math.cos(b), 0, Math.sin(b)];
        m.quad(
          [x + A[0] * radius, y0, z + A[2] * radius],
          [x + B[0] * radius, y0, z + B[2] * radius],
          [x + B[0] * radius, y1, z + B[2] * radius],
          [x + A[0] * radius, y1, z + A[2] * radius],
          [A, B, B, A],
          c,
        );
      }
    });
    const r = radius;
    this.barrier(
      [
        [x - r, z - r],
        [x + r, z - r],
        [x + r, z + r],
        [x - r, z + r],
      ],
      y0,
      y1,
      true,
    );
  }
  /** Posts, top rail and either bars or a glass infill. */
  railing(path: Ring, y: number, h: number, s: Surface, infill: Surface | null = null, closed = false) {
    const p = resample(path, 1.5, closed),
      e = closed ? p.length : p.length - 1;
    for (let i = 0; i < e; i++) {
      const a = p[i],
        b = p[(i + 1) % p.length],
        n = edgeNormal(a, b);
      this.post(a, n, y, y + h, 0.05, 0.05, s);
      this.bar(a, b, y + h, 0.05, 0.06, s);
      if (infill)
        for (const k of [1, -1])
          this.lods[0].quad(
            [a[0], y + 0.05, a[1]],
            [b[0], y + 0.05, b[1]],
            [b[0], y + h, b[1]],
            [a[0], y + h, a[1]],
            [n[0] * k, 0, n[1] * k],
            packSurface(infill),
          );
      else for (const k of [0.3, 0.6]) this.bar(a, b, y + h * k, 0.03, 0.03, s);
    }
    this.barrier(path, y, y + h, closed);
  }
  /** Straight flight from the low edge midpoint `a` to the high edge midpoint `b`. */
  stairs(a: P2, b: P2, width: number, y0: number, y1: number, s: Surface) {
    const L = dist2(a, b);
    if (L < 1e-4) throw new Error(`stairs: zero-length flight`);
    if (!Number.isFinite(width) || width <= 0) throw new Error(`stairs: invalid width ${width}`);
    if (!Number.isFinite(y0) || !Number.isFinite(y1) || y1 <= y0)
      throw new Error(`stairs: invalid y range [${y0}, ${y1}]`);
    const n = Math.max(1, Math.round((y1 - y0) / 0.15)),
      riser = (y1 - y0) / n,
      t: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L],
      w: P2 = [(-t[1] * width) / 2, (t[0] * width) / 2];
    const quadAt = (u0: number, u1: number): P2[] => [
      [a[0] + t[0] * u0 + w[0], a[1] + t[1] * u0 + w[1]],
      [a[0] + t[0] * u0 - w[0], a[1] + t[1] * u0 - w[1]],
      [a[0] + t[0] * u1 - w[0], a[1] + t[1] * u1 - w[1]],
      [a[0] + t[0] * u1 + w[0], a[1] + t[1] * u1 + w[1]],
    ];
    for (let i = 0; i < n; i++) {
      const u0 = (L * i) / n,
        u1 = (L * (i + 1)) / n,
        y = lerp(y0, y1, (i + 1) / n),
        bot = i === 0 ? y0 - 0.6 : Math.max(y0 - 0.6, y - riser - 0.35);
      this.prism(quadAt(u0, u1), bot, y, s, { reach: 'near', collide: false, occlude: false });
      this.floor(quadAt(u0, Math.min(L, u1 + (i < n - 1 ? 0.02 : 0))), y);
    }
  }
  /** Raised letters, real geometry. `height` is that of the capitals, as measured on a photo. `at` is the left end of the baseline as read, `along` the reading direction. */
  text(
    str: string,
    o: {
      at: P3;
      along: P2;
      height: number;
      surface: Surface;
      font?: string;
      spacing?: number;
      depth?: number;
      reach?: Reach;
    },
  ): number {
    const L = Math.hypot(o.along[0], o.along[1]);
    if (L < 1e-6) throw new Error(`text: zero along vector`);
    if (!Number.isFinite(o.height) || o.height <= 0) throw new Error(`text: invalid height ${o.height}`);
    const f = font(o.font ?? 'optimer_bold'),
      t: P2 = [o.along[0] / L, o.along[1] / L],
      n: P2 = [-t[1], t[0]];
    const size = o.height / capHeight(f),
      c = packSurface(o.surface);
    let u = 0;
    for (const ch of str) {
      const g = f.data as unknown as { glyphs: Record<string, { ha: number }>; resolution: number },
        ha = ((g.glyphs[ch] ?? g.glyphs['?']).ha * size) / g.resolution;
      if (ch !== ' ') {
        const geo = new ExtrudeGeometry(f.generateShapes(ch, size), {
          depth: o.depth ?? 0.06,
          bevelEnabled: false,
          curveSegments: 3,
        });
        const P = geo.getAttribute('position'),
          N = geo.getAttribute('normal');
        this.each(o.reach ?? 'mid', (m, l) => {
          for (let i = 0; i < P.count; i += 3) {
            if (l > 0 && N.getZ(i) < 0.9) continue;
            if (N.getZ(i) < -0.9) continue;
            const v = [0, 1, 2].map((k) =>
              m.vert(
                [
                  o.at[0] + t[0] * (u + P.getX(i + k)) + n[0] * P.getZ(i + k),
                  o.at[1] + P.getY(i + k),
                  o.at[2] + t[1] * (u + P.getX(i + k)) + n[1] * P.getZ(i + k),
                ],
                [
                  t[0] * N.getX(i + k) + n[0] * N.getZ(i + k),
                  N.getY(i + k),
                  t[1] * N.getX(i + k) + n[1] * N.getZ(i + k),
                ],
                c,
              ),
            );
            m.tri(v[0], v[1], v[2]);
          }
        });
      }
      u += ha * (o.spacing ?? 1);
    }
    this.lettering.push({ x: o.at[0] + (t[0] * u) / 2, z: o.at[2] + (t[1] * u) / 2, half: u / 2, y: o.at[1], n });
    return u;
  }
  /** A planted bed: soil on the ground plus shrubs that appear close up. */
  planting(ring: Ring, o: { size?: number; density?: number; y?: number } = {}) {
    if (ring.length < 3) throw new Error(`planting: degenerate ring (${ring.length} points)`);
    const density = o.density ?? 1.2;
    if (!Number.isFinite(density) || density <= 0) throw new Error(`planting: invalid density ${density}`);
    const [x0, z0, x1, z1] = bbox(ring),
      step = 1 / Math.sqrt(density);
    if (o.y === undefined) this.beds.push(ring);
    for (let z = z0; z < z1; z += step)
      for (let x = x0; x < x1; x += step) {
        const px = x + hash(x, z) * step,
          pz = z + hash(z, x, 1) * step;
        if (inside(ring, px, pz))
          this.shrubs.push(px, o.y ?? this.terrain.at(px, pz), pz, (o.size ?? 0.9) * (0.7 + 0.6 * hash(px, pz, 2)));
      }
  }
  tree(t: TreeSpec) {
    this.trees.push(t);
  }
  /** Rooftop machines on a sound footing: louvred boxes scaled to the roof. A guess unless a photo shows them. */
  roofPlant(ring: Ring, y: number, s: Surface) {
    const [x0, z0, x1, z1] = bbox(ring),
      A = Math.abs(area(ring));
    if (A < 120) return;
    let left = Math.min(6, Math.floor(A / 250) + 1);
    for (let k = 0; k < 40 && left; k++) {
      const x = lerp(x0, x1, 0.15 + 0.7 * hash(x0, z0, k)),
        z = lerp(z0, z1, 0.15 + 0.7 * hash(z1, x1, k));
      const w = 2.5 + 4 * hash(k, x),
        d = 2 + 2.5 * hash(k, z),
        r = Math.hypot(w, d) / 2 + 1;
      if (
        ![
          [r, 0],
          [-r, 0],
          [0, r],
          [0, -r],
        ].every(([a, b]) => inside(ring, x + a, z + b))
      )
        continue;
      this.box([x, y, z], [w, 1.4 + 1.4 * hash(z, k), d], s, {
        reach: 'far',
        yaw: Math.atan2(ring[1][1] - ring[0][1], ring[1][0] - ring[0][0]),
      });
      left--;
    }
  }
}
