import { shelterSpine, type BuildingDef, type BusStopDef, type DtmGrid, type GroundPatchDef, type LanduseDef, type RoadDef, type WorldData } from './world.ts';
import { GROUND_CELL, WORLD } from '../shared/format.ts';
import { area, bbox, clamp, clean, dist2, inside, lerp, resample, ringDist, segDist, smooth, type P2, type Ring } from './geom.ts';

/** Reshapes the ground inside a ring, blending back to the survey over `falloff` metres outside it. */
export interface Grade {
  ring: Ring;
  y: number | ((x: number, z: number) => number);
  falloff: number;
}

export type TerrainWorld = Pick<WorldData, 'groundPatches' | 'roads' | 'landuse' | 'busStops' | 'buildings'>;

const N = WORLD.size / GROUND_CELL + 1;
const DRIVE_PRIO: Partial<Record<RoadDef['kind'], number>> = {
  expressway: 10,
  primary: 7,
  secondary: 6,
  campus: 5,
  service: 2,
};
const DRIVE_BANK: Partial<Record<RoadDef['kind'], number>> = {
  expressway: 7.5,
  primary: 6.5,
  secondary: 6,
  campus: 5,
  service: 3.5,
};
const PATH_KINDS = new Set<RoadDef['kind']>(['footway', 'covered', 'cycleway']);

const fallOff = (t: number) => (t <= 0 ? 1 : t >= 1 ? 0 : 1 - t * t * (3 - 2 * t));
const cellLo = (v: number, m: number) => clamp(Math.floor((v - m) / GROUND_CELL), 0, N - 1);
const cellHi = (v: number, m: number) => clamp(Math.ceil((v - m) / GROUND_CELL), 0, N - 1);

function sampleGrid(h: Float32Array, x: number, z: number): number {
  const u = clamp((x - WORLD.minX) / GROUND_CELL, 0, N - 1.001),
    v = clamp((z - WORLD.minZ) / GROUND_CELL, 0, N - 1.001);
  const i = Math.floor(u),
    j = Math.floor(v),
    s = u - i,
    t = v - j,
    k = j * N + i;
  return s + t <= 1
    ? h[k] + (h[k + 1] - h[k]) * s + (h[k + N] - h[k]) * t
    : h[k + N + 1] + (h[k + N] - h[k + N + 1]) * (1 - s) + (h[k + 1] - h[k + N + 1]) * (1 - t);
}

/** One heightfield for everything: drawing, draping, collision. DTM cells are ~23 m, so it is bicubic, not bilinear. */
export class Terrain {
  readonly h: Float32Array;
  constructor(dtm: DtmGrid | SharedArrayBuffer, grades: Grade[] = [], world?: TerrainWorld) {
    if (dtm instanceof SharedArrayBuffer) {
      this.h = new Float32Array(dtm);
      return;
    }
    this.h = new Float32Array(new SharedArrayBuffer(N * N * 4));
    const { cols, rows, elevs, minX, minZ, maxX, maxZ } = dtm;
    const at = (i: number, j: number) => elevs[clamp(j, 0, rows - 1) * cols + clamp(i, 0, cols - 1)];
    const cr = (a: number, b: number, c: number, d: number, t: number) =>
      0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const u = clamp(((WORLD.minX + i * GROUND_CELL - minX) / (maxX - minX)) * (cols - 1), 0, cols - 1);
        const v = clamp(((WORLD.minZ + j * GROUND_CELL - minZ) / (maxZ - minZ)) * (rows - 1), 0, rows - 1);
        const a = Math.floor(u),
          b = Math.floor(v),
          s = u - a,
          t = v - b;
        const row = (k: number) => cr(at(a - 1, k), at(a, k), at(a + 1, k), at(a + 2, k), s);
        this.h[j * N + i] = cr(row(b - 1), row(b), row(b + 1), row(b + 2), t);
      }
    let roads: Float32Array | undefined;
    if (world) {
      const patches = world.groundPatches ?? [];
      const gradePatches = patches.filter((p) => p.mode === 'grade');
      const stepPatches = patches.filter((p) => p.mode !== 'grade');
      // Grade cuttings/embankments run before road levelling so cut roads inherit the cut profile.
      if (gradePatches.length) this.applyPatches(gradePatches);
      const roadProtect = (roads = this.shapeRoads(world.roads, world.busStops, world.landuse));
      this.shapeFlatLanduse(world.landuse, world.buildings, roadProtect);
      // Steps patches run after path levelling so adjoining footpaths never wash out a sourced flight rise.
      if (stepPatches.length) this.applyPatches(stepPatches);
    }
    const before = this.h.slice(),
      inRing = new Uint8Array(N * N);
    for (const g of grades) this.apply(g, inRing);
    if (roads && grades.length) this.settleRoads(before, roads, inRing);
  }

  /** Port of old src/engine/terrain.ts groundPatches semantics: steps ramps, linear and polyline grade cuttings/fills. */
  private applyPatches(patches: GroundPatchDef[]) {
    const raw = this.h.slice();
    const delta = new Float32Array(N * N);
    for (const p of patches) {
      const isGrade = p.mode === 'grade';
      const fall = Math.max(0.5, p.falloff),
        sideFall = Math.max(0.5, p.sideFalloff);

      if (isGrade && p.path && p.path.length >= 2) {
        const pts = p.path;
        const cum = [0];
        for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist2(pts[i - 1], pts[i]));
        const len = cum[cum.length - 1];
        if (len < 0.5) continue;
        const tA = p.tA ?? sampleGrid(raw, pts[0][0], pts[0][1]);
        const tB = p.tB ?? sampleGrid(raw, pts[pts.length - 1][0], pts[pts.length - 1][1]);
        const reach = Math.max(p.plateau + fall, p.side + sideFall);
        const [x0, z0, x1, z1] = bbox(pts);
        const last = pts.length - 2;
        for (let j = cellLo(z0 - reach, WORLD.minZ); j <= cellHi(z1 + reach, WORLD.minZ); j++) {
          const z = WORLD.minZ + j * GROUND_CELL;
          for (let i = cellLo(x0 - reach, WORLD.minX); i <= cellHi(x1 + reach, WORLD.minX); i++) {
            const x = WORLD.minX + i * GROUND_CELL;
            let s = 0,
              c = Infinity;
            for (let m = 0; m <= last; m++) {
              const [qx, qz] = pts[m];
              const ex = pts[m + 1][0] - qx,
                ez = pts[m + 1][1] - qz;
              const l = cum[m + 1] - cum[m] || 1;
              let t = ((x - qx) * ex + (z - qz) * ez) / (l * l);
              const tc = clamp(t, 0, 1);
              const dd = Math.hypot(x - qx - ex * tc, z - qz - ez * tc);
              if (dd < c) {
                if ((m > 0 || t > 0) && (m < last || t < 1)) t = tc;
                c = (m === 0 && t < 0) || (m === last && t > 1) ? Math.abs(((x - qx) * ez - (z - qz) * ex) / l) : dd;
                s = cum[m] + t * l;
              }
            }
            const w = fallOff((c - p.side) / sideFall);
            if (w === 0) continue;
            const u = clamp(s / len, 0, 1);
            const target = tA + (tB - tA) * u;
            const k = j * N + i;
            const diff = target - raw[k];
            const cut = p.fill ? diff : Math.min(0, diff);
            if (cut === 0) continue;
            const endW =
              s < 0 ? fallOff((-s - p.plateau) / fall) : s > len ? fallOff((s - len - p.plateau) / fall) : 1;
            delta[k] += cut * endW * w;
          }
        }
        continue;
      }

      const [ax, az] = p.a,
        [bx, bz] = p.b;
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.5 || (!isGrade && !(p.rise > 0))) continue;
      const hA = sampleGrid(raw, ax, az),
        hB = sampleGrid(raw, bx, bz);
      const tA = isGrade
        ? (p.tA ?? hA)
        : p.anchor === 'low'
          ? hA
          : p.anchor === 'high'
            ? hB - p.rise
            : (hA + hB) / 2 - p.rise / 2;
      const tB = isGrade ? (p.tB ?? hB) : tA + p.rise;
      const dA = tA - hA,
        dB = tB - hB;
      const ux = (bx - ax) / len,
        uz = (bz - az) / len;
      const reachU = p.plateau + fall,
        reachN = p.side + sideFall;
      const ex = Math.abs(ux) * (len / 2 + reachU) + Math.abs(uz) * reachN;
      const ez = Math.abs(uz) * (len / 2 + reachU) + Math.abs(ux) * reachN;
      const mx = (ax + bx) / 2,
        mz = (az + bz) / 2;

      for (let j = cellLo(mz - ez, WORLD.minZ); j <= cellHi(mz + ez, WORLD.minZ); j++) {
        const z = WORLD.minZ + j * GROUND_CELL;
        for (let i = cellLo(mx - ex, WORLD.minX); i <= cellHi(mx + ex, WORLD.minX); i++) {
          const x = WORLD.minX + i * GROUND_CELL;
          const rx = x - ax,
            rz = z - az;
          const s = rx * ux + rz * uz,
            c = Math.abs(rx * uz - rz * ux);
          const w = fallOff((c - p.side) / sideFall);
          if (w === 0) continue;
          const k = j * N + i;
          if (isGrade) {
            const u = clamp(s / len, 0, 1);
            const target = tA + (tB - tA) * u;
            const diff = target - raw[k];
            const cut = p.fill ? diff : Math.min(0, diff);
            if (cut === 0) continue;
            const endW =
              s < 0 ? fallOff((-s - p.plateau) / fall) : s > len ? fallOff((s - len - p.plateau) / fall) : 1;
            delta[k] += cut * endW * w;
          } else {
            const along =
              s <= 0
                ? dA * fallOff((-s - p.plateau) / fall)
                : s >= len
                  ? dB * fallOff((s - len - p.plateau) / fall)
                  : dA + ((dB - dA) * s) / len;
            delta[k] += along * w;
          }
        }
      }
    }
    for (let k = 0; k < this.h.length; k++) this.h[k] += delta[k];
  }

  /**
   * Level road beds, bus bays and paths across their width with smooth cut-and-fill side banks.
   * Keeps road-bed cells separate from side-bank cells so a hillside road's cut/fill never tilts a neighbouring road.
   */
  private shapeRoads(roads: RoadDef[], busStops: BusStopDef[], landuse: LanduseDef[]): Float32Array {
    const drive = roads.filter(
      (r) => DRIVE_PRIO[r.kind] !== undefined && !r.bridge && !r.tunnel && !r.underground && !r.indoor && r.pts.length >= 2,
    );
    const roadProtect = this.applyCorridorPass(
      drive,
      (r) => ({
        prio: DRIVE_PRIO[r.kind]!,
        // A kerb is drawn on the ground triangle under it, so all three corners of that triangle must be road bed.
        // With less than a cell of margin some corners sit on the bank and the kerb climbs and drops every cell.
        flatHalf: Math.max(1.5, r.width / 2) + GROUND_CELL,
        bankW: DRIVE_BANK[r.kind]!,
        smoothIters: 4,
      }),
      null,
      busStops,
    );
    const paved = this.easePaved(roadProtect, landuse);

    const paths = roads.filter(
      (r) => PATH_KINDS.has(r.kind) && !r.bridge && !r.tunnel && !r.underground && !r.indoor && r.pts.length >= 2,
    );
    this.applyCorridorPass(
      paths,
      (r) => ({
        prio: r.kind === 'covered' ? 2 : 1,
        flatHalf: Math.max(1.2, r.width / 2) + 0.6,
        bankW: 3.5,
        smoothIters: 3,
      }),
      paved,
    );
    return roadProtect;
  }

  private applyCorridorPass(
    roads: RoadDef[],
    params: (r: RoadDef) => { prio: number; flatHalf: number; bankW: number; smoothIters: number },
    protectMask: Float32Array | null,
    busStops?: BusStopDef[],
  ): Float32Array {
    // Separate accumulators: on a road bed only road-bed targets average; outside beds, banks blend to natural terrain.
    const bedW = new Float32Array(N * N);
    const bedY = new Float32Array(N * N);
    const bankW = new Float32Array(N * N);
    const bankY = new Float32Array(N * N);
    const bankMax = new Float32Array(N * N);

    const nodeKey = (p: P2) => `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`;
    const nodeCount = new Map<string, number>();
    for (const r of roads)
      for (const p of r.pts) {
        const k = nodeKey(p);
        nodeCount.set(k, (nodeCount.get(k) ?? 0) + 1);
      }

    for (const r of roads) {
      const { prio, flatHalf, bankW: bw, smoothIters } = params(r);
      // Subdivide long segments to ~7 m while keeping original nodes exact.
      const pts: P2[] = [r.pts[0]];
      const locked: boolean[] = [true];
      for (let i = 0; i < r.pts.length - 1; i++) {
        const a = r.pts[i],
          b = r.pts[i + 1],
          L = dist2(a, b);
        const steps = Math.max(1, Math.round(L / 7));
        for (let s = 1; s <= steps; s++) {
          const p: P2 = s === steps ? b : [lerp(a[0], b[0], s / steps), lerp(a[1], b[1], s / steps)];
          pts.push(p);
          const isEnd = i === r.pts.length - 2 && s === steps;
          locked.push(isEnd || (s === steps && (nodeCount.get(nodeKey(b)) ?? 0) > 1));
        }
      }
      const ys = pts.map((p) => this.at(p[0], p[1]));
      for (let iter = 0; iter < smoothIters; iter++) {
        const next = ys.slice();
        for (let i = 1; i < ys.length - 1; i++)
          if (!locked[i]) next[i] = 0.25 * ys[i - 1] + 0.5 * ys[i] + 0.25 * ys[i + 1];
        for (let i = 1; i < ys.length - 1; i++) ys[i] = next[i];
      }

      const reach = flatHalf + bw;
      for (let s = 0; s < pts.length - 1; s++) {
        const a = pts[s],
          b = pts[s + 1];
        const dx = b[0] - a[0],
          dz = b[1] - a[1],
          len2 = dx * dx + dz * dz;
        if (len2 < 1e-6) continue;
        const ya = ys[s],
          yb = ys[s + 1];
        const x0 = Math.min(a[0], b[0]) - reach,
          x1 = Math.max(a[0], b[0]) + reach;
        const z0 = Math.min(a[1], b[1]) - reach,
          z1 = Math.max(a[1], b[1]) + reach;
        for (let j = cellLo(z0, WORLD.minZ); j <= cellHi(z1, WORLD.minZ); j++) {
          const z = WORLD.minZ + j * GROUND_CELL;
          for (let i = cellLo(x0, WORLD.minX); i <= cellHi(x1, WORLD.minX); i++) {
            const x = WORLD.minX + i * GROUND_CELL;
            const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / len2, 0, 1);
            const d = Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
            if (d >= reach) continue;
            const ty = ya + (yb - ya) * t;
            const k = j * N + i;
            if (d <= flatHalf) {
              // The weight runs out at the edge, so where a side road or a parallel one joins in, the ground has no step.
              const w = prio * (1.02 - d / flatHalf);
              bedW[k] += w;
              bedY[k] += w * ty;
            } else {
              const f = 1 - smooth((d - flatHalf) / bw);
              const w = prio * f * f;
              bankW[k] += w;
              bankY[k] += w * ty;
              if (f > bankMax[k]) bankMax[k] = f;
            }
          }
        }
      }
    }

    // Level bus stop bays / shelter pads to the adjacent carriageway height.
    if (busStops?.length) {
      const flatR = 4.5,
        bankR = 4.5,
        reach = flatR + bankR;
      for (const s of busStops) {
        const [a, c] = shelterSpine(s);
        const ci = clamp(Math.round((s.x - WORLD.minX) / GROUND_CELL), 0, N - 1);
        const cj = clamp(Math.round((s.z - WORLD.minZ) / GROUND_CELL), 0, N - 1);
        const ck = cj * N + ci;
        const targetY = bedW[ck] > 0 ? bedY[ck] / bedW[ck] : this.at(s.x, s.z);
        for (let j = cellLo(Math.min(a[1], c[1]) - reach, WORLD.minZ); j <= cellHi(Math.max(a[1], c[1]) + reach, WORLD.minZ); j++) {
          const z = WORLD.minZ + j * GROUND_CELL;
          for (let i = cellLo(Math.min(a[0], c[0]) - reach, WORLD.minX); i <= cellHi(Math.max(a[0], c[0]) + reach, WORLD.minX); i++) {
            const x = WORLD.minX + i * GROUND_CELL;
            const d = segDist(x, z, a, c);
            if (d >= reach) continue;
            const k = j * N + i;
            if (d <= flatR) {
              bedW[k] += 4;
              bedY[k] += 4 * targetY;
            } else {
              const f = 1 - smooth((d - flatR) / bankR);
              const w = 4 * f * f;
              bankW[k] += w;
              bankY[k] += w * targetY;
              if (f > bankMax[k]) bankMax[k] = f;
            }
          }
        }
      }
    }

    // Protect mask: 1 on the road bed, falling smoothly to 0 across the inner half of its bank.
    const protect = new Float32Array(N * N);
    for (let k = 0; k < this.h.length; k++) {
      const keep = protectMask ? protectMask[k] : 0;
      if (bedW[k] > 0) {
        if (keep < 1) this.h[k] = lerp(bedY[k] / bedW[k], this.h[k], keep);
        protect[k] = 1;
      } else if (bankW[k] > 0) {
        const f = bankMax[k] * (1 - keep);
        if (f > 0) this.h[k] = lerp(this.h[k], bankY[k] / bankW[k], f);
        protect[k] = clamp((bankMax[k] - 0.5) * 2, 0, 1);
      }
    }
    return protect;
  }

  /**
   * Take the bumps out of paved ground: road beds and open car parks. Each vertex moves towards the middle of the
   * paved pairs on either side of it, so an even slope or crossfall stays exactly as it is and no bank bleeds in.
   * Returns the road protect mask with the car parks added, which keeps footpaths from cutting into either.
   */
  private easePaved(protect: Float32Array, landuse: LanduseDef[]): Float32Array {
    const paved = protect.slice();
    for (const l of landuse) {
      if (l.kind !== 'parking') continue;
      const ring = clean(l.poly);
      if (ring.length < 3) continue;
      const [x0, z0, x1, z1] = bbox(ring);
      for (let j = cellLo(z0 - GROUND_CELL, WORLD.minZ); j <= cellHi(z1 + GROUND_CELL, WORLD.minZ); j++)
        for (let i = cellLo(x0 - GROUND_CELL, WORLD.minX); i <= cellHi(x1 + GROUND_CELL, WORLD.minX); i++) {
          const x = WORLD.minX + i * GROUND_CELL,
            z = WORLD.minZ + j * GROUND_CELL;
          if (inside(ring, x, z) || ringDist(ring, x, z) < GROUND_CELL) paved[j * N + i] = 1;
        }
    }
    const cells: number[] = [];
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) if (paved[j * N + i] === 1) cells.push(j * N + i);
    const next = new Float32Array(cells.length);
    for (let pass = 0; pass < 10; pass++) {
      cells.forEach((k, c) => {
        let sum = 0,
          n = 0;
        for (const d of [1, N, N + 1, N - 1])
          if (paved[k - d] === 1 && paved[k + d] === 1) {
            sum += this.h[k - d] + this.h[k + d];
            n += 2;
          }
        next[c] = n ? (this.h[k] + sum / n) / 2 : this.h[k];
      });
      cells.forEach((k, c) => (this.h[k] = next[c]));
    }
    return paved;
  }

  /** Flatten outdoor sports courts, pitches, tracks, pools and small ponds so terrain never pokes through them. */
  private shapeFlatLanduse(landuse: LanduseDef[], buildings: BuildingDef[], roadProtect: Float32Array) {
    const bBoxes = buildings
      .filter((b) => !b.partsOnly && !b.openRoof)
      .map((b) => {
        const r = clean(b.poly);
        return { r, box: bbox(r) };
      })
      .filter((b) => b.r.length >= 3);
    const inBuilding = (x: number, z: number) =>
      bBoxes.some((b) => x >= b.box[0] && x <= b.box[2] && z >= b.box[1] && z <= b.box[3] && inside(b.r, x, z));

    const items: { kind: LanduseDef['kind']; ring: Ring; area: number; bankW: number }[] = [];
    for (const l of landuse) {
      if (
        l.kind !== 'track' &&
        l.kind !== 'pitch' &&
        l.kind !== 'tennis' &&
        l.kind !== 'basketball' &&
        l.kind !== 'pool' &&
        l.kind !== 'water' &&
        !(l.kind === 'plaza' && l.level)
      )
        continue;
      const ring = clean(l.poly);
      if (ring.length < 3) continue;
      const a = Math.abs(area(ring));
      if (a < 8) continue;
      if (l.kind === 'pitch' && a > 20000) continue; // skip multi-terrace sports-complex mega-outlines
      if (l.kind === 'water' && a > 3500) continue; // skip rivers/canals (e.g. Sungei Pandan Kechil)
      let cx = 0,
        cz = 0;
      for (const p of ring) {
        cx += p[0];
        cz += p[1];
      }
      cx /= ring.length;
      cz /= ring.length;
      if (inBuilding(cx, cz)) continue; // skip rooftop/indoor pools and courts
      const bankW = l.kind === 'plaza' ? l.level! : l.kind === 'track' || l.kind === 'pitch' ? 8 : 5;
      items.push({ kind: l.kind, ring, area: a, bankW });
    }
    items.sort((a, b) => b.area - a.area);

    for (const item of items) {
      const rng = this.range(item.ring);
      if (item.kind === 'water' && rng.max - rng.min > 6.5) continue;
      const targetY = rng.mid;
      const [x0, z0, x1, z1] = bbox(item.ring);
      const f = item.bankW;
      // Extend the flat pad one grid cell (2.5 m) past the court edge so triangles crossing the edge stay flat.
      const pad = GROUND_CELL;
      for (let j = cellLo(z0 - f - pad, WORLD.minZ); j <= cellHi(z1 + f + pad, WORLD.minZ); j++) {
        const z = WORLD.minZ + j * GROUND_CELL;
        for (let i = cellLo(x0 - f - pad, WORLD.minX); i <= cellHi(x1 + f + pad, WORLD.minX); i++) {
          const x = WORLD.minX + i * GROUND_CELL;
          const k = j * N + i;
          const inPoly = inside(item.ring, x, z);
          const dist = inPoly ? 0 : ringDist(item.ring, x, z);
          if (dist >= f + pad) continue;
          if (inPoly || dist <= pad) {
            // Depress pool/water basins 0.25 m inside the rim so water surfaces at perimeter height never z-fight terrain.
            const y = inPoly && (item.kind === 'pool' || item.kind === 'water') ? targetY - 0.25 : targetY;
            const w = 1 - roadProtect[k];
            if (w > 0) this.h[k] = lerp(this.h[k], y, w);
          } else {
            const w = (1 - smooth((dist - pad) / f)) * (1 - roadProtect[k]);
            if (w > 0) this.h[k] = lerp(this.h[k], targetY, w);
          }
        }
      }
    }
  }

  /**
   * A building's ground blends out over a few metres, which would dent or tilt a road beside it. A road bed only gives way
   * inside the building's own ring, and from there it ramps back to its own level along the road, at a guessed 1:8.
   */
  private settleRoads(before: Float32Array, roads: Float32Array, inRing: Uint8Array) {
    const RAMP = 0.06,
      shift = new Float32Array(N * N),
      queue: number[] = [];
    for (let k = 0; k < shift.length; k++)
      if (inRing[k] && roads[k] > 0 && this.h[k] !== before[k]) {
        shift[k] = this.h[k] - before[k];
        queue.push(k);
      }
    const around = [1, -1, N, -N, N + 1, N - 1, 1 - N, -N - 1];
    for (const k of queue)
      for (const d of around) {
        const m = k + d;
        if (!(roads[m] > 0) || inRing[m] || roads[m] > roads[k]) continue;
        const left = Math.abs(shift[k]) - RAMP * GROUND_CELL * (Math.abs(d) === 1 || Math.abs(d) === N ? 1 : Math.SQRT2);
        if (left <= Math.abs(shift[m]) + 1e-4) continue;
        shift[m] = Math.sign(shift[k]) * left;
        queue.push(m);
      }
    // Round off the foot and the head of each ramp; never let lower-protect bank cells bleed onto the road bed.
    const cells: number[] = [];
    for (let k = 0; k < shift.length; k++) if (roads[k] > 0 && !inRing[k]) cells.push(k);
    for (let pass = 0; pass < 16; pass++) {
      const next = cells.map((k) => {
        const rk = roads[k];
        const n = around.filter((d) => roads[k + d] >= rk);
        return n.length ? (shift[k] + n.reduce((s, d) => s + shift[k + d], 0) / n.length) / 2 : shift[k];
      });
      cells.forEach((k, i) => (shift[k] = next[i]));
    }
    for (const k of cells) this.h[k] = lerp(this.h[k], before[k] + shift[k], roads[k]);
  }

  private apply(g: Grade, inRing: Uint8Array) {
    const [x0, z0, x1, z1] = bbox(g.ring),
      f = g.falloff;
    const lo = (v: number, m: number) => clamp(Math.floor((v - m) / GROUND_CELL), 0, N - 1);
    for (let j = lo(z0 - f, WORLD.minZ); j <= lo(z1 + f, WORLD.minZ) + 1 && j < N; j++)
      for (let i = lo(x0 - f, WORLD.minX); i <= lo(x1 + f, WORLD.minX) + 1 && i < N; i++) {
        const x = WORLD.minX + i * GROUND_CELL,
          z = WORLD.minZ + j * GROUND_CELL;
        const d = inside(g.ring, x, z) ? 0 : ringDist(g.ring, x, z);
        if (d >= f && d > 0) continue;
        const y = typeof g.y === 'number' ? g.y : g.y(x, z),
          k = j * N + i;
        if (d === 0) inRing[k] = 1;
        this.h[k] = d === 0 ? y : lerp(y, this.h[k], smooth(d / f));
      }
  }
  /** Lowers the ground grid near (x0, z0)-(x1, z1) to at most `cap(x, z)` at each grid point (null leaves it). */
  lower(x0: number, z0: number, x1: number, z1: number, cap: (x: number, z: number) => number | null) {
    for (let j = cellLo(z0, WORLD.minZ); j <= cellHi(z1, WORLD.minZ); j++)
      for (let i = cellLo(x0, WORLD.minX); i <= cellHi(x1, WORLD.minX); i++) {
        const y = cap(WORLD.minX + i * GROUND_CELL, WORLD.minZ + j * GROUND_CELL),
          k = j * N + i;
        if (y !== null && y < this.h[k]) this.h[k] = y;
      }
  }
  /** Same triangle split as the drawn mesh, so feet and decals meet the surface exactly. */
  at(x: number, z: number): number {
    return sampleGrid(this.h, x, z);
  }
  index(i: number, j: number) {
    return this.h[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)];
  }
  range(ring: Ring): { min: number; max: number; mid: number } {
    const s: number[] = [...ring, ...resample(ring, 2.5, true)].map((p) => this.at(p[0], p[1])).sort((a, b) => a - b);
    return { min: s[0], max: s[s.length - 1], mid: s[s.length >> 1] };
  }
}
