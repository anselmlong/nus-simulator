import type { WorldData } from './world.ts';
import { GROUND_TEX, sdfRange, tileOrigin, tileSize } from '../shared/format.ts';
import { bbox, clamp, clean, segDist, signedDist, type P2, type Ring } from './geom.ts';
import type { Occluders } from './occluders.ts';
import { kerbFills } from './streets/outline.ts';
import type { Terrain } from './terrain.ts';

/**
 * Roads, paths and beds are not geometry. Each tile carries signed distances to their edges, and the ground shader
 * draws crisp kerbs, joints and lawn edges from them. Junctions merge by taking the max, nothing z-fights, and a
 * whole tile of ground is one draw call.
 */
type Channel = 0 | 1 | 2;
interface Shape {
  ch: Channel;
  box: [number, number, number, number];
  dist(x: number, z: number): number;
}
const DRIVE = new Set(['expressway', 'primary', 'secondary', 'campus', 'service']);

export class GroundShapes {
  private shapes: Shape[] = [];
  constructor(world: WorldData, paving: Ring[], beds: Ring[]) {
    for (const r of world.roads) {
      if (r.bridge || r.tunnel || r.underground || r.indoor) continue;
      this.line(DRIVE.has(r.kind) ? 0 : 1, r.pts, r.width / 2);
    }
    for (const s of kerbFills(world)) this.shapes.push({ ch: 0, box: s.box, dist: s.dist });
    for (const l of world.landuse) {
      if (l.kind === 'parking') this.poly(0, l.poly);
      else if (l.kind === 'plaza') this.poly(1, l.poly);
      else if (l.kind === 'forest') this.poly(2, l.poly);
    }
    for (const b of world.buildings) if (!b.openRoof && !b.minHeight) this.poly(1, b.poly, 1.2);
    paving.forEach((p) => this.poly(1, p));
    beds.forEach((p) => this.poly(2, p));
  }
  private line(ch: Channel, pts: P2[], half: number) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i],
        b = pts[i + 1],
        [x0, z0, x1, z1] = bbox([a, b]);
      this.shapes.push({
        ch,
        box: [x0 - half, z0 - half, x1 + half, z1 + half],
        dist: (x, z) => half - segDist(x, z, a, b),
      });
    }
  }
  private poly(ch: Channel, ring: Ring, grow = 0) {
    const r = clean(ring);
    if (r.length < 3) return;
    const [x0, z0, x1, z1] = bbox(r);
    this.shapes.push({
      ch,
      box: [x0 - grow, z0 - grow, x1 + grow, z1 + grow],
      dist: (x, z) => signedDist(r, x, z) + grow,
    });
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
