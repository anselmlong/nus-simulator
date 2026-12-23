import type { RoadDef, WorldData } from './world.ts';
import { DRIVE_KIND, GREEN_KIND, GROUND_KIND_TEX, GROUND_TEX, PAVE_KIND, sdfRange, tileOrigin, tileSize } from '../shared/format.ts';
import { bbox, clamp, clean, dist2, edgeNormal, segDist, signedDist, type P2, type Ring } from './geom.ts';
import type { Occluders } from './occluders.ts';
import type { Terrain } from './terrain.ts';

/**
 * Roads, paths and beds are not geometry. Each tile carries signed distances to their edges, and the ground shader
 * draws crisp kerbs, joints and lawn edges from them. Junctions merge by taking the max, nothing z-fights, and a
 * whole tile of ground is one draw call. A second, coarser map says what each surface is made of and which way its
 * joints run.
 */
type Channel = 0 | 1 | 2;
interface Shape {
  ch: Channel;
  /** Index into DRIVE_KIND, PAVE_KIND or GREEN_KIND, by channel. */
  kind: number;
  /** Direction the surface runs, 0 to 255 for 0 to 180 degrees. */
  way: number;
  box: [number, number, number, number];
  dist(x: number, z: number): number;
}
const DRIVE = new Set(['expressway', 'primary', 'secondary', 'campus', 'service']);
const wayOf = (a: P2, b: P2) => {
  const t = Math.atan2(b[1] - a[1], b[0] - a[0]) / Math.PI;
  return Math.round((t - Math.floor(t)) * 255);
};

/** Photos show red-brown brick on the footpaths beside these roads (docs/sources: grounds 5, central, fass, science). */
const BRICK_BESIDE = new Set([
  'Lower Kent Ridge Road',
  'Kent Ridge Crescent',
  'Kent Ridge Drive',
  'Arts Link',
  'Computing Drive',
  'Science Drive 2',
  'Science Drive 3',
  'Engineering Drive 1',
]);
/** Brick path between the kerb and the field, unmapped in OSM (planting-04): road ids and side (-1 is north). */
const KERBSIDE = { roads: ['w652569818', 'w652569819'], north: true, half: 1.1, from: 0.35 };
/** Dull red carriageway: road-03 and s17-03 at LT27, ventus-01 on Kent Ridge Drive. Its full extent is unknown. */
const RED: [name: string, x: number, z: number, r: number][] = [
  ['Lower Kent Ridge Road', 485, -93, 55],
  ['Kent Ridge Drive', -639, 131, 45],
];

export class GroundShapes {
  private shapes: Shape[] = [];
  constructor(
    world: WorldData,
    o: { paving: Ring[]; beds: Ring[]; strips: [P2, P2, number][]; owned: ReadonlyMap<string, unknown> },
  ) {
    const { asphalt, carpark, red } = DRIVE_KIND,
      { concrete, brick, stone, apron } = PAVE_KIND,
      { forest, bed, turf } = GREEN_KIND;
    const lined = world.roads.filter((r) => r.name && BRICK_BESIDE.has(r.name));
    const byBrick = (r: RoadDef) => {
      const m = r.pts[r.pts.length >> 1],
        q: P2 = r.pts.length > 2 ? m : [(r.pts[0][0] + m[0]) / 2, (r.pts[0][1] + m[1]) / 2];
      return lined.some((l) => l.pts.some((p, i) => i > 0 && segDist(q[0], q[1], l.pts[i - 1], p) < l.width / 2 + 7));
    };
    for (const r of world.roads) {
      if (r.bridge || r.tunnel || r.underground || r.indoor) continue;
      if (DRIVE.has(r.kind)) {
        const isRed = (a: P2) => RED.some(([n, x, z, d]) => n === r.name && dist2(a, [x, z]) < d);
        this.line(0, (a) => (isRed(a) ? red : asphalt), r.pts, r.width / 2);
      } else {
        const k = r.surface === 'brick' || (!r.surface && r.kind !== 'steps' && byBrick(r)) ? brick : concrete;
        this.line(1, () => k, r.pts, r.width / 2);
      }
      if (KERBSIDE.roads.includes(r.id)) {
        const off = r.width / 2 + KERBSIDE.from + KERBSIDE.half;
        const pts = r.pts.map((p, i): P2 => {
          const n = edgeNormal(r.pts[Math.max(0, i - 1)], r.pts[Math.max(1, i)]),
            s = n[1] < 0 === KERBSIDE.north ? 1 : -1;
          return [p[0] + n[0] * off * s, p[1] + n[1] * off * s];
        });
        this.line(1, () => brick, pts, KERBSIDE.half);
      }
    }
    for (const l of world.landuse) {
      if (l.kind === 'parking') this.poly(0, carpark, l.poly);
      else if (l.kind === 'plaza') this.poly(1, stone, l.poly);
      else if (l.kind === 'forest') this.poly(2, forest, l.poly, 0, l.holes);
      else if (l.kind === 'pitch') this.poly(2, turf, l.poly, 0, l.holes);
    }
    for (const b of world.buildings)
      if (!b.openRoof && !b.minHeight && !b.partsOnly) this.poly(1, apron, b.poly, o.owned.has(b.id) ? 0 : 1.2);
    o.paving.forEach((p) => this.poly(1, stone, p));
    o.beds.forEach((p) => this.poly(2, bed, p));
    o.strips.forEach(([a, b, half]) => this.line(2, () => bed, [a, b], half));
  }
  private line(ch: Channel, kind: (at: P2) => number, pts: Ring, half: number) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i],
        b = pts[i + 1],
        [x0, z0, x1, z1] = bbox([a, b]);
      this.shapes.push({
        ch,
        kind: kind(a),
        way: wayOf(a, b),
        box: [x0 - half, z0 - half, x1 + half, z1 + half],
        dist: (x, z) => half - segDist(x, z, a, b),
      });
    }
  }
  private poly(ch: Channel, kind: number, ring: Ring, grow = 0, holes: readonly Ring[] = []) {
    const r = clean(ring),
      hs = holes.map((h) => clean(h)).filter((h) => h.length > 2);
    if (r.length < 3) return;
    const [x0, z0, x1, z1] = bbox(r);
    let long = 0;
    for (let i = 1; i < r.length; i++) if (dist2(r[i], r[(i + 1) % r.length]) > dist2(r[long], r[(long + 1) % r.length])) long = i;
    this.shapes.push({
      ch,
      kind,
      way: wayOf(r[long], r[(long + 1) % r.length]),
      box: [x0 - grow, z0 - grow, x1 + grow, z1 + grow],
      dist: (x, z) => hs.reduce((d, h) => Math.min(d, -signedDist(h, x, z)), signedDist(r, x, z) + grow),
    });
  }
  /**
   * R: drive, pave and green kinds, two bits each. G: which way the paving runs. Read without filtering, so each value
   * is carried a little past its shape's edge.
   */
  kinds(level: number, ix: number, iz: number): Uint8Array {
    const n = GROUND_KIND_TEX,
      [ox, oz] = tileOrigin(level, ix, iz),
      step = tileSize(level) / n,
      pad = step * 1.5 + 0.5,
      best = new Float32Array(n * n * 3).fill(-pad),
      out = new Uint8Array(n * n * 2);
    for (const s of this.shapes) {
      const i0 = Math.max(0, Math.floor((s.box[0] - pad - ox) / step)),
        i1 = Math.min(n - 1, Math.ceil((s.box[2] + pad - ox) / step)),
        j0 = Math.max(0, Math.floor((s.box[1] - pad - oz) / step)),
        j1 = Math.min(n - 1, Math.ceil((s.box[3] + pad - oz) / step));
      // One distance per 8 x 8 block settles most texels: far outside is untouched, far inside one value will do.
      const B = 8,
        half = (B / 2) * step * 1.5;
      for (let bj = j0 & ~7; bj <= j1; bj += B)
        for (let bi = i0 & ~7; bi <= i1; bi += B) {
          const c = s.dist(ox + (bi + B / 2) * step, oz + (bj + B / 2) * step);
          if (c < -pad - half) continue;
          for (let j = bj; j < bj + B; j++)
            for (let i = bi; i < bi + B; i++) {
              const k = j * n + i,
                b = k * 3 + s.ch,
                d = c > half ? c : s.dist(ox + (i + 0.5) * step, oz + (j + 0.5) * step);
              if (d <= best[b]) continue;
              best[b] = d;
              out[k * 2] = (out[k * 2] & ~(3 << (s.ch * 2))) | (s.kind << (s.ch * 2));
              if (s.ch === 1) out[k * 2 + 1] = s.way;
            }
        }
    }
    return out;
  }
  /** Row-delta filtered planes, ready to deflate. */
  texture(level: number, ix: number, iz: number, terrain: Terrain, occ: Occluders): Uint8Array {
    const n = GROUND_TEX,
      [ox, oz] = tileOrigin(level, ix, iz),
      size = tileSize(level),
      step = size / (n - 1),
      R = sdfRange(level);
    const out = new Uint8Array(n * n * 4);
    for (const s of this.shapes) {
      const i0 = Math.ceil((s.box[0] - R - ox) / step),
        i1 = Math.floor((s.box[2] + R - ox) / step),
        j0 = Math.ceil((s.box[1] - R - oz) / step),
        j1 = Math.floor((s.box[3] + R - oz) / step);
      if (i1 < 0 || j1 < 0 || i0 >= n || j0 >= n) continue;
      // One distance per 8 x 8 block settles most texels: far inside is solid, far outside is untouched.
      const B = 8,
        reach = R + (B / 2) * step * 1.5,
        base = s.ch * n * n;
      for (let bj = Math.max(0, j0) & ~7; bj <= Math.min(n - 1, j1); bj += B)
        for (let bi = Math.max(0, i0) & ~7; bi <= Math.min(n - 1, i1); bi += B) {
          const c = s.dist(ox + (bi + B / 2) * step, oz + (bj + B / 2) * step);
          if (c < -reach) continue;
          for (let j = bj; j < bj + B; j++)
            for (let i = bi; i < bi + B; i++) {
              const k = base + j * n + i;
              if (out[k] === 255) continue;
              const v =
                c > reach ? 255 : Math.round(clamp(127.5 + (s.dist(ox + i * step, oz + j * step) / R) * 127.5, 0, 255));
              if (v > out[k]) out[k] = v;
            }
        }
    }
    // Sky visibility varies slowly: evaluate at a quarter of the resolution and interpolate.
    const q = 4,
      m = Math.ceil(n / q) + 1,
      ao = new Float32Array(m * m);
    for (let j = 0; j < m; j++)
      for (let i = 0; i < m; i++) {
        const x = ox + i * q * step,
          z = oz + j * q * step;
        ao[j * m + i] = occ.visibility([x, terrain.at(x, z), z], [0, 1, 0], true);
      }
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const u = i / q,
          v = j / q,
          a = u | 0,
          b = v | 0,
          s = u - a,
          t = v - b,
          k = b * m + a;
        out[3 * n * n + j * n + i] = Math.round(
          255 * ((ao[k] * (1 - s) + ao[k + 1] * s) * (1 - t) + (ao[k + m] * (1 - s) + ao[k + m + 1] * s) * t),
        );
      }
    for (let c = 0; c < 4; c++)
      for (let j = 0; j < n; j++) {
        let p = 0;
        for (let i = 0; i < n; i++) {
          const k = c * n * n + j * n + i,
            v = out[k];
          out[k] = v - p;
          p = v;
        }
      }
    return out;
  }
}
