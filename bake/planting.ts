import { PLANTS, TREE_SPECIES, type Plant } from '../shared/flora.ts';
import { TREE_FLOATS, WORLD } from '../shared/format.ts';
import { SPECIES, surf, type Builder, type TreeSpec, type TreeSpecies } from './builder.ts';
import { bbox, clamp, clean, dist2, edgeNormal, hash, inside, lerp, ringDist, segDist, signedDist, type P2, type Ring } from './geom.ts';
import type { Paving } from './ground.ts';
import type { Terrain } from './terrain.ts';
import { shelterSpine, type WorldData } from './world.ts';

/**
 * Everything that grows. Trees outside the woods stand where the world data puts them. The woods are closed up: the
 * data leaves a tree every 70 m2, but the photos show an unbroken canopy with growth down to the ground at the edge
 * (docs/sources/grounds.md section 8, road-07). The exact stem positions there are a guess.
 */
export interface Planting {
  /** TREE_FLOATS per tree. */
  trees: Float32Array;
  /** PLANT_FLOATS per plant. */
  plants: number[];
  /** Soil strips under loose shrubs: [a, b, half width]. */
  strips: [P2, P2, number][];
}

/** Royal palms by photo: ea-04 and ea-05 (EA), ucc-03 (UCC), krmrt and NUH along South Buona Vista Road. */
const ROYAL: [number, number, number][] = [
  [-600, -440, 90],
  [-500, -545, 90],
  [760, 180, 260],
];
/** Maroon and lime hedges by photo: planting-08 (EA forecourt), planting-09 (S15). Hedges elsewhere stay green. */
const COLOURED: [number, number, number][] = [
  [-618, -449, 45],
  [443, -87, 40],
];
/**
 * Single trees that a photo shows and the data lacks: x, z, crown radius, species. Positions are read off one photo each
 * and are good to three metres or so. In order: yih-04 (2), uhc-01, raffles-01 (4), as5-01, uhall-01 (3), hssml-03,
 * com1-01, clb-03 (2), nuhs-tower-01 (7).
 */
const SEEN: [number, number, number, TreeSpecies][] = [
  [-165.4, -262.4, 9.5, 'raintree'],
  [-187.3, -254.9, 9, 'raintree'],
  [24.2, -225.8, 10.5, 'raintree'],
  [-265.1, -369.3, 3.6, 'broadleaf'],
  [-258.3, -380.3, 3.8, 'broadleaf'],
  [-261.9, -384.4, 3.8, 'broadleaf'],
  [-270, -370.7, 3.6, 'broadleaf'],
  [-540.5, 311, 8.5, 'raintree'],
  [189.9, -83, 3.6, 'broadleaf'],
  [181, -84, 2.6, 'ornamental'],
  [187, -98.8, 8, 'raintree'],
  [-263.3, 399, 3.4, 'broadleaf'],
  [-309.3, 216.3, 8, 'raintree'],
  [-421, 3.3, 5.5, 'broadleaf'],
  [-416, 18.3, 4.5, 'broadleaf'],
  // The row along the front of the NUHS Tower.
  ...[-22, -16, -10, -4, 3, 9, 16].map((u, i): [number, number, number, TreeSpecies] => [814.6 + 0.84 * u, 514.5 - 0.55 * u, i % 3 ? 2.6 : 3, i % 3 ? 'slim' : 'broadleaf']),
];
const within = (set: [number, number, number][], x: number, z: number) =>
  set.some(([a, b, r]) => Math.hypot(x - a, z - b) < r);

/** Square buckets for "what is near here". */
class Grid<T> {
  private cells = new Map<number, T[]>();
  private size: number;
  constructor(size: number) {
    this.size = size;
  }
  private key(x: number, z: number) {
    return Math.floor(x / this.size) * 4096 + Math.floor(z / this.size);
  }
  add(x: number, z: number, v: T) {
    const k = this.key(x, z),
      l = this.cells.get(k);
    if (l) l.push(v);
    else this.cells.set(k, [v]);
  }
  near(x: number, z: number, r: number): T[] {
    const out: T[] = [];
    for (let a = Math.floor((x - r) / this.size); a <= (x + r) / this.size; a++)
      for (let b = Math.floor((z - r) / this.size); b <= (z + r) / this.size; b++) {
        const l = this.cells.get(a * 4096 + b);
        if (l) out.push(...l);
      }
    return out;
  }
}

/** One byte per square metre: true where nothing can grow. */
class Paved {
  private at = new Uint8Array(WORLD.size * WORLD.size);
  copy(): Paved {
    const p = new Paved();
    p.at.set(this.at);
    return p;
  }
  private each(box: number[], f: (x: number, z: number) => boolean) {
    const n = WORLD.size;
    for (let j = Math.max(0, Math.floor(box[1] - WORLD.minZ)); j <= Math.min(n - 1, box[3] - WORLD.minZ); j++)
      for (let i = Math.max(0, Math.floor(box[0] - WORLD.minX)); i <= Math.min(n - 1, box[2] - WORLD.minX); i++)
        if (!this.at[j * n + i] && f(i + 0.5 + WORLD.minX, j + 0.5 + WORLD.minZ)) this.at[j * n + i] = 1;
  }
  ring(r: Ring) {
    this.each(bbox(r), (x, z) => inside(r, x, z));
  }
  path(pts: Ring, half: number) {
    for (let i = 0; i < pts.length - 1; i++) {
      const b = bbox([pts[i], pts[i + 1]]);
      this.each([b[0] - half, b[1] - half, b[2] + half, b[3] + half], (x, z) => segDist(x, z, pts[i], pts[i + 1]) < half);
    }
  }
  disk(cx: number, cz: number, r: number) {
    this.each([cx - r, cz - r, cx + r, cz + r], (x, z) => (x - cx) ** 2 + (z - cz) ** 2 < r * r);
  }
  has(x: number, z: number) {
    return this.at[Math.floor(z - WORLD.minZ) * WORLD.size + Math.floor(x - WORLD.minX)] === 1;
  }
}

export function plant(
  world: WorldData,
  b: Builder,
  terrain: Terrain,
  o: { cleared: Ring[]; paving: Paving[]; owned: ReadonlyMap<string, unknown> },
  near: (x: number, z: number, pad?: number) => boolean,
): Planting {
  const { cleared } = o,
    paved = new Paved(),
    walls = new Grid<Ring>(40);
  for (const r of [...world.buildings.map((d) => d.poly as Ring), ...cleared].map((r) => clean(r))) {
    if (r.length < 3) continue;
    const [x0, z0, x1, z1] = bbox(r);
    for (let x = x0; x < x1 + 40; x += 40) for (let z = z0; z < z1 + 40; z += 40) walls.add(Math.min(x, x1), Math.min(z, z1), r);
  }
  for (const r of world.roads) {
    if (r.tunnel || r.underground || r.indoor) continue;
    const pad =
      r.kind === 'steps'
        ? (r.switchback ? r.width : Math.max(r.width, 2.2)) / 2 + 0.55
        : r.kind === 'covered' || r.covered
          ? Math.max(r.roofWidth ?? r.width, 2.4) / 2 + 0.5
          : r.kind === 'footway' || r.kind === 'cycleway'
            ? r.width / 2 + 0.45
            : r.width / 2 + 0.3;
    paved.path(r.pts, pad);
  }
  for (const s of world.busStops) {
    const [a, c] = shelterSpine(s);
    if (dist2(a, c) > 0) paved.path([a, c], 4.6);
    else paved.disk(a[0], a[1], 4.6);
  }
  for (const l of world.landuse)
    if (l.kind !== 'forest' && l.kind !== 'grass' && l.kind !== 'park') paved.ring(clean(l.poly));
  for (const d of world.buildings) paved.ring(clean(d.poly));
  /** What the modules build and pave as well. Rings they clear of trees are not in it: a photographed tree or a low bed may stand there. */
  const built = paved.copy();
  for (const p of o.paving) built.ring(clean('ring' in p ? p.ring : p));
  for (let i = 0; i < b.floors.length; ) {
    const n = b.floors[i],
      r: P2[] = [];
    for (let k = 0; k < n; k++) r.push([b.floors[i + 2 + k * 2], b.floors[i + 3 + k * 2]]);
    // Decks well overhead leave the ground free.
    if (r.length > 2 && b.floors[i + 1] - terrain.at(r[0][0], r[0][1]) < 2.2) built.ring(r);
    i += 2 + n * 2;
  }
  for (let i = 0; i < b.walls.length; i += 6) {
    const [x0, z0, x1, z1, y0] = b.walls.slice(i, i + 6);
    if (near(x0, z0, 60) && y0 - terrain.at((x0 + x1) / 2, (z0 + z1) / 2) < 1.2) built.path([[x0, z0], [x1, z1]], 0.55);
  }
  for (const r of cleared) paved.ring(clean(r));

  const woods = world.landuse
    .filter((l) => l.kind === 'forest')
    .map((l) => ({ ring: clean(l.poly), holes: (l.holes ?? []).map((h) => clean(h)), box: bbox(l.poly) }));
  /** Metres inside a wood, negative outside all of them. */
  const deep = (x: number, z: number) => {
    let best = -1;
    for (const w of woods) {
      if (x < w.box[0] || x > w.box[2] || z < w.box[1] || z > w.box[3] || !inside(w.ring, x, z)) continue;
      if (w.holes.some((h) => inside(h, x, z))) continue;
      best = Math.max(best, Math.min(ringDist(w.ring, x, z), ...w.holes.map((h) => ringDist(h, x, z))));
    }
    return best;
  };
  const crowns = new Grid<{ x: number; z: number; r: number }>(12),
    add = (t: TreeSpec) => {
      b.tree(t);
      crowns.add(t.x, t.z, { x: t.x, z: t.z, r: t.radius });
    };
  b.trees.forEach((t) => crowns.add(t.x, t.z, { x: t.x, z: t.z, r: t.radius }));
  /** A crown may brush a wall, not grow through it. */
  const room = (x: number, z: number) =>
    Math.min(99, ...walls.near(x, z, 14).map((r) => -signedDist(r, x, z))) * 1.15 + 0.6;

  for (const [x, z, r, s] of world.trees) {
    if (!near(x, z) || paved.has(x, z)) continue;
    let species: TreeSpecies = SPECIES[s],
      radius = r;
    if (deep(x, z) >= 0) {
      if (species !== 'shrub') species = 'forest';
      radius = species === 'forest' ? clamp(r * 1.1, 4, 7) : r;
    } else {
      if (species === 'palm' && within(ROYAL, x, z)) species = 'royalpalm';
      // The data's radii are generic. Photos of the older rain trees show far broader crowns.
      radius = r * ({ raintree: 1.4, broadleaf: 1.25, shrub: 0.9 }[species as string] ?? 1);
    }
    add({ x, z, radius: Math.max(1.6, Math.min(radius, room(x, z))), species });
  }
  for (const [x, z, radius, species] of SEEN) {
    if (!near(x, z)) continue;
    // Step aside, up to 4.5 m, from what the model paves at that spot.
    const spot = Array.from({ length: 60 }, (_, i): P2 => [x + Math.cos(i * 2.4) * i * 0.075, z + Math.sin(i * 2.4) * i * 0.075]).find(
      ([a, c]) => [-0.7, 0.7].every((d) => !built.has(a + d, c) && !built.has(a, c + d)),
    );
    if (spot) add({ x: spot[0], z: spot[1], radius, species });
  }
  screens(world, near, (x, z) => paved.has(x, z) || built.has(x, z), b, terrain, (x, z, r) => crowns.near(x, z, 14).some((c) => Math.hypot(c.x - x, c.z - z) < (c.r + r) * 0.62), add);

  const plants: number[] = [],
    put = (kind: Plant, x: number, z: number, size: number, yaw: number, tint: number, y = terrain.at(x, z)) =>
      plants.push(x, y, z, size, PLANTS.indexOf(kind), yaw, tint);
  for (const w of woods) {
    const scan = (step: number, seed: number, f: (x: number, z: number, d: number, h: number) => void) => {
      for (let i = Math.floor(w.box[0] / step); i * step < w.box[2]; i++)
        for (let j = Math.floor(w.box[1] / step); j * step < w.box[3]; j++) {
          const x = (i + hash(i, j, seed)) * step,
            z = (j + hash(j, i, seed + 1)) * step;
          if (!near(x, z) || paved.has(x, z) || !inside(w.ring, x, z)) continue;
          const d = deep(x, z);
          if (d >= 0) f(x, z, d, hash(i, j, seed + 2));
        }
    };
    const covered = (x: number, z: number, k: number) =>
      crowns.near(x, z, 8).some((c) => Math.hypot(c.x - x, c.z - z) < c.r * k);
    scan(5, 101, (x, z, _, h) => {
      if (!covered(x, z, 0.72)) add({ x, z, radius: Math.min(lerp(3.4, 5.2, h), room(x, z)), species: 'forest' });
    });
    scan(3.2, 111, (x, z, d, h) => {
      if (
        d < 7 &&
        !paved.has(x + 0.9, z) &&
        !paved.has(x - 0.9, z) &&
        !paved.has(x, z + 0.9) &&
        !paved.has(x, z - 0.9) &&
        !crowns.near(x, z, 3).some((c) => Math.hypot(c.x - x, c.z - z) < 1.4)
      )
        b.tree({ x, z, radius: Math.min(lerp(2.1, 3.7, h), room(x, z)), species: 'shrub' });
    });
    scan(1.9, 121, (x, z, d, h) => {
      if (h > (d < 10 ? 0.85 : 0.35)) return;
      const k = hash(x, z, 5);
      put(k < 0.4 ? 'fern' : k < 0.6 ? 'mound' : k < 0.8 ? 'strap' : 'bush', x, z, lerp(1.1, 2.1, hash(z, x, 6)), h * 40, hash(x, z, 7) * 0.6);
    });
  }

  const low: Put = (kind, x, z, size, yaw, tint) => {
    // In front of a name only ferns are low enough.
    const g = terrain.at(x, z);
    if (!hides(b, x, z, size * 0.5, g + size * 0.9)) return put(kind, x, z, size, yaw, tint);
    const s = [1.05, 0.8, 0.6].find((s) => !hides(b, x, z, s * 0.5, g + s * 0.6));
    return s ? put('fern', x, z, s, yaw, tint) : 0;
  };
  const strips = runs(world.shrubs ?? [], b, terrain, near, built, low);
  foot(world, o.owned, terrain, near, built, low, strips);
  for (let i = 0; i < b.shrubs.length; i += 4) {
    const [x, y, z, s] = b.shrubs.slice(i, i + 4);
    put(hash(x, z, 8) < 0.5 ? 'fern' : 'mound', x, z, s * 1.35, hash(z, x) * 6.283, hash(x, z, 9), y);
  }
  return { trees: instances(b, terrain), plants, strips };
}

type Put = (kind: Plant, x: number, z: number, size: number, yaw: number, tint: number) => number;
/** What grows together in one bed: the back row, the front row, and the shade of green (above 1: lime or maroon). */
const MIXES: { back: Plant; front: Plant; size: [number, number]; tint: number }[] = [
  { back: 'bush', front: 'mound', size: [1.35, 0.95], tint: 0.35 },
  { back: 'strap', front: 'mound', size: [1.75, 0.8], tint: 0.55 },
  { back: 'bush', front: 'strap', size: [1.5, 0.85], tint: 0.2 },
  { back: 'strap', front: 'fern', size: [1.45, 1.05], tint: 0.75 },
  { back: 'bush', front: 'fern', size: [1.2, 1.15], tint: 0.5 },
  { back: 'mound', front: 'mound', size: [1.45, 1.05], tint: 0.15 },
];
/** One mix to a 34 m patch, so a stretch of path or wall is planted as one job, as groundsmen do. */
const mixAt = (x: number, z: number) => MIXES[Math.floor(hash(Math.floor(x / 34), Math.floor(z / 34), 91) * MIXES.length)];
/** Two staggered rows from p to q, the taller one on the left. A guess in kind and height. False when next to nothing could stand. */
function border(p: P2, q: P2, terrain: Terrain, paved: Paved, put: Put, deep = 0.42): boolean {
  const d = Math.max(0.01, Math.hypot(q[0] - p[0], q[1] - p[1])),
    ux = (q[0] - p[0]) / d,
    uz = (q[1] - p[1]) / d,
    mix = mixAt(p[0], p[1]);
  let n = 0;
  for (let s = 0.25; s < d + 0.2; s += 0.62)
    for (const row of [1, -1]) {
      const j = (k: number) => hash(p[0] + s, p[1], k + row) - 0.5,
        t = s + (row < 0 ? 0.31 : 0) + j(92) * 0.3,
        o = row * deep + j(93) * 0.28,
        x = p[0] + ux * t + uz * o,
        z = p[1] + uz * t - ux * o;
      if (paved.has(x, z) || hash(x, z, 94) < 0.12) continue;
      const kind = row > 0 ? mix.back : mix.front;
      if (put(kind, x, z, mix.size[row > 0 ? 0 : 1] * lerp(0.75, 1.2, hash(x, z, 95)), hash(z, x, 96) * 6.283, clamp(mix.tint + j(97) * 0.5, 0, 0.99))) n++;
    }
  return n > d;
}

/** Whether something this wide and high would stand in front of lettering, on a wall or on a sign of its own. */
const hides = (b: Builder, x: number, z: number, wide: number, top: number) =>
  b.lettering.some((o) => {
    const dx = x - o.x,
      dz = z - o.z,
      ahead = dx * o.n[0] + dz * o.n[1];
    return ahead > -1 && ahead < 16 && Math.abs(dx * o.n[1] - dz * o.n[0]) < o.half + wide && top > o.y;
  });

/**
 * Small trees in front of facades. In the photos of all but a few of the 77 places in the survey (as1, as4, com3, e4,
 * it-building, md10, raffles-hall, sheares-hall, university-hall among them) trees of three to eight metres stand between
 * path and wall and hide much of the lower storeys. Which wall, how many and what kind are a guess. They stand in
 * clumps on lawn, clear of paths and never in front of a building's name.
 */
function screens(
  world: WorldData,
  near: (x: number, z: number) => boolean,
  taken: (x: number, z: number) => boolean,
  b: Builder,
  terrain: Terrain,
  crowded: (x: number, z: number, r: number) => boolean,
  add: (t: TreeSpec) => void,
) {
  const KINDS: [TreeSpecies, number, number, number][] = [
    // Species, smallest and largest crown radius, height for each metre of it.
    ['broadleaf', 2.3, 3.5, 2.2],
    ['ornamental', 1.9, 3, 1.9],
    ['shrub', 1.7, 2.5, 1.7],
    ['slim', 1.3, 2.2, 3.3],
    ['slim', 1.3, 2.2, 3.3],
  ];
  // What the modules really built can stand outside the mapped outline.
  const walls = new Grid<[P2, P2]>(8);
  for (let i = 0; i < b.walls.length; i += 6) {
    const [x0, z0, x1, z1, , y1] = b.walls.slice(i, i + 6);
    if (!near(x0, z0) || y1 - terrain.at(x0, z0) < 2) continue;
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 4) || 1;
    for (let k = 0; k < n; k++) {
      const at = (t: number): P2 => [lerp(x0, x1, t / n), lerp(z0, z1, t / n)];
      walls.add(...at(k + 0.5), [at(k), at(k + 1)]);
    }
  }
  for (const d of world.buildings) {
    if (d.openRoof || d.minHeight || d.partsOnly || !near(d.cx, d.cz)) continue;
    const r = clean(d.poly);
    if (r.length < 3) continue;
    r.forEach((a, i) => {
      const c = r[(i + 1) % r.length],
        L = Math.hypot(c[0] - a[0], c[1] - a[1]),
        n = edgeNormal(a, c);
      if (L < 4) return;
      for (let s = 1.5; s < L - 1; s += 3.1) {
        const t = s + (hash(a[0], a[1], s) - 0.5) * 2,
          kind = KINDS[Math.floor(hash(a[1], a[0], s + 1) * KINDS.length)],
          radius = lerp(kind[1], kind[2], hash(a[0], s, 2)),
          out = radius * 1.15 + 0.7 + 2.4 * hash(a[1], s, 3),
          x = a[0] + ((c[0] - a[0]) * t) / L + n[0] * out,
          z = a[1] + ((c[1] - a[1]) * t) / L + n[1] * out,
          top = terrain.at(x, z) + radius * kind[3];
        if (hash(Math.floor(x / 17), Math.floor(z / 17), 99) > 0.75 || crowded(x, z, radius)) continue;
        if ([-1.1, 0, 1.1].some((u) => taken(x + u, z) || taken(x, z + u))) continue;
        if (walls.near(x, z, radius + 3).some(([p, q]) => segDist(x, z, p, q) < radius * 1.15 + 0.4)) continue;
        if (!hides(b, x, z, radius + 1.5, top + 0.6)) add({ x, z, radius, species: kind[0] });
      }
    });
  }
}

/**
 * Planting at the foot of walls. Photos of nearly every building show some (uhall-01, lt-fass-01, as7-01, yih-04,
 * com1-01), but no survey says where, so its place along each wall and its kinds are a guess. It keeps 2.4 m off every
 * path end and road, which leaves doors clear.
 */
function foot(
  world: WorldData,
  owned: ReadonlyMap<string, unknown>,
  terrain: Terrain,
  near: (x: number, z: number) => boolean,
  paved: Paved,
  put: Put,
  strips: [P2, P2, number][],
) {
  for (const d of world.buildings) {
    if (d.openRoof || d.minHeight || d.partsOnly || d.pilotis) continue;
    const r = clean(d.poly),
      off = owned.has(d.id) ? 0.95 : 1.95;
    if (r.length < 3) continue;
    r.forEach((a, i) => {
      const c = r[(i + 1) % r.length],
        L = Math.hypot(c[0] - a[0], c[1] - a[1]),
        n = edgeNormal(a, c),
        at = (s: number, o: number): P2 => [a[0] + ((c[0] - a[0]) * s) / L + n[0] * o, a[1] + ((c[1] - a[1]) * s) / L + n[1] * o];
      if (L < 3) return;
      let from: P2 | null = null;
      for (let s = 0.6; s <= L - 0.4; s += 1.25) {
        const p = at(s, off),
          // Beds come in stretches of ten metres or so with gaps between.
          on =
            near(p[0], p[1]) &&
            hash(Math.floor((p[0] + p[1]) / 11), Math.floor((p[0] - p[1]) / 11), 98) < 0.68 &&
            [-1.6, 0, 1.6].every((k) => [off - 0.4, off + 0.6, off + 2.4].every((o) => !paved.has(...at(s + k, o)))) &&
            Math.abs(terrain.at(...at(s, off + 1)) - terrain.at(...at(s, off - 0.5))) < 0.7;
        if (on && from) {
          // Outward is on the left going from a to c, so the way back puts the tall row against the wall.
          if (border(p, from, terrain, paved, put)) strips.push([from, p, 0.95]);
        }
        from = on ? p : null;
      }
    });
  }
}

/**
 * The world data scatters single shrubs along paths and walls. Neighbours are linked into runs: mostly clipped ones
 * become one continuous hedge, the rest a loose border on a strip of soil.
 */
function runs(
  flat: number[],
  b: Builder,
  terrain: Terrain,
  near: (x: number, z: number) => boolean,
  paved: Paved,
  put: Put,
): [P2, P2, number][] {
  const REACH = 2.5,
    grid = new Grid<number>(REACH),
    s: { x: number; z: number; size: number; box: boolean; links: number[]; run: number }[] = [];
  for (let i = 0; i < flat.length; i += 4) {
    const x = flat[i],
      z = flat[i + 1];
    if (!near(x, z) || paved.has(x, z)) continue;
    grid.add(x, z, s.length);
    s.push({ x, z, size: flat[i + 2], box: flat[i + 3] === 1, links: [], run: -1 });
  }
  const pairs: { a: number; c: number; d: number }[] = [];
  s.forEach((p, a) => {
    for (const c of grid.near(p.x, p.z, REACH)) {
      const q = s[c],
        d = Math.hypot(q.x - p.x, q.z - p.z);
      if (
        c > a &&
        d < REACH &&
        d > 0.4 &&
        !paved.has((p.x + q.x) / 2, (p.z + q.z) / 2) &&
        !paved.has(lerp(p.x, q.x, 0.25), lerp(p.z, q.z, 0.25)) &&
        !paved.has(lerp(p.x, q.x, 0.75), lerp(p.z, q.z, 0.75))
      )
        pairs.push({ a, c, d });
    }
  });
  pairs.sort((p, q) => p.d - q.d || p.a - q.a || p.c - q.c);
  const bends = (from: number, to: number) =>
    s[from].links.some((o) => {
      const ux = s[o].x - s[from].x,
        uz = s[o].z - s[from].z,
        vx = s[to].x - s[from].x,
        vz = s[to].z - s[from].z;
      return (ux * vx + uz * vz) / (Math.hypot(ux, uz) * Math.hypot(vx, vz)) > -0.5;
    });
  for (const { a, c } of pairs) {
    if (s[a].links.length > 1 || s[c].links.length > 1 || bends(a, c) || bends(c, a)) continue;
    s[a].links.push(c);
    s[c].links.push(a);
  }
  const strips: [P2, P2, number][] = [],
    shade = (tint: number, x: number, z: number) =>
      Math.floor(tint) + clamp((tint % 1) + 0.3 * (hash(x, z) - 0.5), 0, 0.99);
  s.forEach((first, i) => {
    if (first.run >= 0) return;
    const run = [i];
    first.run = i;
    for (let k = 0; k < run.length; k++)
      for (const o of s[run[k]].links)
        if (s[o].run < 0) {
          s[o].run = i;
          run.push(o);
        }
    const clipped = run.length > 2 && run.filter((k) => s[k].box).length * 2 >= run.length,
      coloured = within(COLOURED, first.x, first.z),
      tint = coloured ? [0.4, 1.5, 2.5][Math.floor(hash(first.x, first.z, 71) * 3)] : hash(first.x, first.z, 72) * 0.8;
    for (const k of run) {
      const p = s[k];
      // A shrub on its own reads as a ball on a lawn, which no photo shows: half go, the rest grow into a short bed.
      if (!clipped && !p.links.length && !coloured) {
        if (hash(p.x, p.z, 73) < 0.5) continue;
        const a = hash(p.z, p.x, 74) * Math.PI,
          reach = lerp(0.9, 1.7, hash(p.x, p.z, 75)),
          end = (k: number): P2 => [p.x + Math.cos(a) * reach * k, p.z + Math.sin(a) * reach * k];
        if (border(end(-1), end(1), terrain, paved, put, 0.35)) strips.push([end(-0.8), end(0.8), 0.7]);
        continue;
      }
      if (!clipped && coloured) put('mound', p.x, p.z, p.size * 1.7, p.x * 7.1, shade(tint, p.x, p.z));
      for (const o of p.links) {
        if (o < k) continue;
        const q = s[o],
          mx = (p.x + q.x) / 2,
          mz = (p.z + q.z) / 2,
          d = Math.hypot(q.x - p.x, q.z - p.z);
        if (clipped) {
          const size = Math.max(0.85, d / 1.9);
          put('hedge', mx, mz, size, Math.atan2(q.z - p.z, q.x - p.x), tint);
          hedge(b, terrain, p, q, size, tint, [p.links.length < 2, q.links.length < 2]);
        } else {
          const grown = coloured
            ? put('mound', mx, mz, p.size * 1.3, mx * 5.3, shade(tint, mx, mz))
            : border([p.x, p.z], [q.x, q.z], terrain, paved, put);
          if (grown) strips.push([[p.x, p.z], [q.x, q.z], coloured ? 0.65 : 0.85]);
        }
      }
    }
  });
  return strips;
}

interface Spot {
  x: number;
  z: number;
}
const HEDGE = [surf('hedge', '#5f7a35'), surf('hedge', '#b3b541'), surf('hedge', '#6b3a45')];
/** The solid heart of a hedge, 0.7 m wide and 0.62 m high (EA tiers read as 0.4 to 0.8 m). Shorter lengths have
 * smaller leaves, so the heart shrinks with them and stays covered close up. */
function hedge(b: Builder, terrain: Terrain, p: Spot, q: Spot, size: number, tint: number, ends: boolean[]) {
  const d = Math.hypot(q.x - p.x, q.z - p.z),
    dx = (q.x - p.x) / d,
    dz = (q.z - p.z) / d,
    s = HEDGE[tint >= 2 ? 2 : tint >= 1 ? 1 : 0],
    fit = Math.min(1, size / 1.05),
    W = 0.33 * fit,
    H = 0.6 * fit;
  const at = (o: Spot, side: number, up: number) => {
    const x = o.x - dz * side * W,
      z = o.z + dx * side * W;
    return [x, terrain.at(x, z) + up, z] as const;
  };
  b.face([at(p, -1, H), at(q, -1, H), at(q, 1, H), at(p, 1, H)], [0, 1, 0], s, 'far');
  for (const k of [-1, 1])
    b.face([at(p, k, -0.1), at(q, k, -0.1), at(q, k, H), at(p, k, H)], [-dz * k, 0, dx * k], s, 'mid');
  [p, q].forEach((o, i) => {
    const k = i ? 1 : -1;
    if (ends[i]) b.face([at(o, -1, -0.1), at(o, 1, -0.1), at(o, 1, H), at(o, -1, H)], [dx * k, 0, dz * k], s, 'mid');
  });
}

function instances(b: Builder, terrain: Terrain): Float32Array {
  const out = new Float32Array(b.trees.length * TREE_FLOATS);
  b.trees.forEach((t, i) => {
    const s = SPECIES.indexOf(t.species);
    out.set(
      [
        t.x,
        t.y ?? terrain.at(t.x, t.z),
        t.z,
        (t.radius / TREE_SPECIES[s].radius) * (0.92 + 0.16 * hash(t.x, t.z)),
        s,
        hash(t.z, t.x) * 6.283,
        hash(t.x, t.z, 3),
      ],
      i * TREE_FLOATS,
    );
  });
  return out;
}
