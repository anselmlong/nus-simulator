import * as THREE from 'three';
import type {
  ColliderBox,
  RoadDef,
  RoadKind,
  TerrainQuery,
  WorldData,
} from '../types';

interface IndexedCollider {
  box: ColliderBox;
  stamp: number;
}

const HASH_CELL = 40;
const SAT_GRID = 4;
const CHUNK_SEGS = 48; // 4 x 48 = 192 x 192 total smooth Kent Ridge elevation mesh
const ROAD_SUBDIV_M = 6.0;
const WATER_SUBDIV_M = 8.0;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function hashCellKey(cx: number, cz: number): number {
  return (cx + 2048) * 4096 + (cz + 2048);
}

function pointInPoly(px: number, pz: number, poly: [number, number][]): boolean {
  let inside = false;
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    if ((zi > pz) !== (zj > pz)) {
      const xHit = ((xj - xi) * (pz - zi)) / (zj - zi) + xi;
      if (px < xHit) inside = !inside;
    }
  }
  return inside;
}

/** Closest point on a 2D polygon boundary to (px, pz) */
function closestPointOnPolyBoundary(
  px: number,
  pz: number,
  poly: [number, number][]
): { x: number; z: number; distSq: number } {
  let bestX = poly[0][0];
  let bestZ = poly[0][1];
  let bestDistSq = Infinity;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const ax = poly[i][0];
    const az = poly[i][1];
    const bx = poly[(i + 1) % n][0];
    const bz = poly[(i + 1) % n][1];
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    let t = 0;
    if (lenSq > 1e-8) {
      t = clamp(((px - ax) * abx + (pz - az) * abz) / lenSq, 0, 1);
    }
    const cx = ax + abx * t;
    const cz = az + abz * t;
    const dx = px - cx;
    const dz = pz - cz;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestX = cx;
      bestZ = cz;
    }
  }
  return { x: bestX, z: bestZ, distSq: bestDistSq };
}

/** Subdivide a 2D polyline so no segment exceeds maxSegLen meters */
function subdividePolyline(
  pts: [number, number][],
  maxSegLen: number
): [number, number][] {
  const out: [number, number][] = [];
  if (pts.length === 0) return out;
  out.push([pts[0][0], pts[0][1]]);

  for (let i = 1; i < pts.length; i++) {
    const ax = pts[i - 1][0];
    const az = pts[i - 1][1];
    const bx = pts[i][0];
    const bz = pts[i][1];
    const dist = Math.hypot(bx - ax, bz - az);
    if (dist < 0.05) continue;

    const steps = Math.max(1, Math.ceil(dist / maxSegLen));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      out.push([ax + (bx - ax) * t, az + (bz - az) * t]);
    }
  }
  return out;
}

/** Reusable GLSL 2D hash + smooth value noise + 3-octave fBM */
const GLSL_NOISE_HELPERS = /* glsl */ `
float nusHash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float nusVNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = nusHash21(i);
  float b = nusHash21(i + vec2(1.0, 0.0));
  float c = nusHash21(i + vec2(0.0, 1.0));
  float d = nusHash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float nusFbm3(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    v += a * nusVNoise(p);
    p = rot * p * 2.07 + vec2(13.7, 29.3);
    a *= 0.5;
  }
  return v;
}
`;

/** Lush tropical green 1x1 sRGB placeholder texture while satellite JPEGs stream in */
function createTropicalPlaceholderTexture(): THREE.DataTexture {
  const data = new Uint8Array([90, 143, 73, 255]); // #5a8f49
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export class TerrainSystem implements TerrainQuery {
  readonly world: WorldData;
  readonly mesh: THREE.Group;
  readonly skirtMesh: THREE.Mesh;

  private readonly dtmCols: number;
  private readonly dtmRows: number;
  private readonly minX: number;
  private readonly maxX: number;
  private readonly minZ: number;
  private readonly maxZ: number;
  private readonly invSpanX: number;
  private readonly invSpanZ: number;
  private readonly elevs: Float32Array;

  private readonly grid = new Map<number, IndexedCollider[]>();
  private readonly allColliders: IndexedCollider[] = [];
  private queryStamp = 0;
  private readonly scratchColliders: IndexedCollider[] = [];

  constructor(world: WorldData) {
    this.world = world;
    const { dtm } = world;
    this.dtmCols = dtm.cols;
    this.dtmRows = dtm.rows;
    this.minX = dtm.minX;
    this.maxX = dtm.maxX;
    this.minZ = dtm.minZ;
    this.maxZ = dtm.maxZ;
    this.invSpanX = 1 / (this.maxX - this.minX);
    this.invSpanZ = 1 / (this.maxZ - this.minZ);
    this.elevs = Float32Array.from(dtm.elevs);

    this.mesh = new THREE.Group();
    this.mesh.name = 'nus-terrain';

    // 1. 4x4 real Esri World Imagery zoom-18 satellite terrain chunks (4096x4096 total)
    const chunksGroup = this.buildSatelliteTerrainChunks();
    this.mesh.add(chunksGroup);

    // 2. Wide 4.2km seamless equatorial horizon skirt
    this.skirtMesh = this.buildOuterSkirtMesh();
    this.mesh.add(this.skirtMesh);

    // 3. Razor-sharp 3D vector pedestrian footpaths, covered linkways, cycleways & steps
    const pathsMesh = this.buildVectorPathsMesh();
    if (pathsMesh) this.mesh.add(pathsMesh);

    // 4. Razor-sharp 3D vector driveable asphalt roads with analytical markings
    const roadsMesh = this.buildVectorRoadsMesh();
    if (roadsMesh) this.mesh.add(roadsMesh);

    // 5. Crisp terrain-draped translucent turquoise water & swimming pools
    const waterMesh = this.buildWaterPoolsMesh();
    if (waterMesh) this.mesh.add(waterMesh);
  }

  getGroundHeight(x: number, z: number): number {
    const u = clamp((x - this.minX) * this.invSpanX, 0, 1);
    const v = clamp((z - this.minZ) * this.invSpanZ, 0, 1);
    const fx = u * (this.dtmCols - 1);
    const fz = v * (this.dtmRows - 1);
    const c0 = Math.floor(fx);
    const r0 = Math.floor(fz);
    const c1 = c0 + 1 < this.dtmCols ? c0 + 1 : c0;
    const r1 = r0 + 1 < this.dtmRows ? r0 + 1 : r0;
    const tx = fx - c0;
    const tz = fz - r0;

    const row0 = r0 * this.dtmCols;
    const row1 = r1 * this.dtmCols;
    const h00 = this.elevs[row0 + c0];
    const h10 = this.elevs[row0 + c1];
    const h01 = this.elevs[row1 + c0];
    const h11 = this.elevs[row1 + c1];

    const hx0 = h00 + (h10 - h00) * tx;
    const hx1 = h01 + (h11 - h01) * tx;
    return hx0 + (hx1 - hx0) * tz;
  }

  getGroundNormal(x: number, z: number, out?: THREE.Vector3): THREE.Vector3 {
    const eps = 1.25;
    const hL = this.getGroundHeight(x - eps, z);
    const hR = this.getGroundHeight(x + eps, z);
    const hD = this.getGroundHeight(x, z - eps);
    const hU = this.getGroundHeight(x, z + eps);
    const target = out ?? new THREE.Vector3();
    target.set(hL - hR, 2 * eps, hD - hU).normalize();
    return target;
  }

  addColliders(boxes: ColliderBox[]): void {
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      const item: IndexedCollider = { box, stamp: 0 };
      this.allColliders.push(item);

      const cMinX = Math.floor(box.minX / HASH_CELL);
      const cMaxX = Math.floor(box.maxX / HASH_CELL);
      const cMinZ = Math.floor(box.minZ / HASH_CELL);
      const cMaxZ = Math.floor(box.maxZ / HASH_CELL);

      for (let cx = cMinX; cx <= cMaxX; cx++) {
        for (let cz = cMinZ; cz <= cMaxZ; cz++) {
          const key = hashCellKey(cx, cz);
          let bucket = this.grid.get(key);
          if (!bucket) {
            bucket = [];
            this.grid.set(key, bucket);
          }
          bucket.push(item);
        }
      }
    }
  }

  private queryNearby(
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    out: IndexedCollider[]
  ): IndexedCollider[] {
    out.length = 0;
    const stamp = ++this.queryStamp;
    const cMinX = Math.floor(minX / HASH_CELL);
    const cMaxX = Math.floor(maxX / HASH_CELL);
    const cMinZ = Math.floor(minZ / HASH_CELL);
    const cMaxZ = Math.floor(maxZ / HASH_CELL);

    for (let cx = cMinX; cx <= cMaxX; cx++) {
      for (let cz = cMinZ; cz <= cMaxZ; cz++) {
        const bucket = this.grid.get(hashCellKey(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i];
          if (item.stamp === stamp) continue;
          item.stamp = stamp;
          out.push(item);
        }
      }
    }
    return out;
  }

  getSurfaceHeight(x: number, z: number, fromY: number): number {
    let best = this.getGroundHeight(x, z);
    const nearby = this.queryNearby(x - 0.5, x + 0.5, z - 0.5, z + 0.5, this.scratchColliders);

    for (let i = 0; i < nearby.length; i++) {
      const box = nearby[i].box;
      if (box.isRoof === false) continue;
      if (box.maxY <= best || box.maxY > fromY + 1.2) continue;
      if (x < box.minX || x > box.maxX || z < box.minZ || z > box.maxZ) continue;
      if (box.poly && box.poly.length >= 3 && !pointInPoly(x, z, box.poly)) continue;
      best = box.maxY;
    }

    return best;
  }

  resolveHorizontal(
    x: number,
    y: number,
    z: number,
    radius: number,
    height: number
  ): {
    x: number;
    z: number;
    hitWall: boolean;
    wallNormalX: number;
    wallNormalZ: number;
    wallTopY: number;
  } {
    let px = x;
    let pz = z;
    let hitWall = false;
    let wallNormalX = 0;
    let wallNormalZ = 0;
    let wallTopY = -Infinity;

    const pad = radius + 1.5;
    const nearby = this.queryNearby(px - pad, px + pad, pz - pad, pz + pad, this.scratchColliders);
    if (nearby.length === 0) {
      return { x: px, z: pz, hitWall: false, wallNormalX: 0, wallNormalZ: 0, wallTopY: 0 };
    }

    const rSq = radius * radius;
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;

      for (let i = 0; i < nearby.length; i++) {
        const box = nearby[i].box;
        // Skip if player is walking on top of the roof/bridge
        if (y >= box.maxY - 0.55) continue;
        // Skip if player is fully below an elevated overhang/skybridge
        if (y + height <= box.minY + 0.1) continue;

        // Broadphase AABB check
        if (
          px + radius <= box.minX ||
          px - radius >= box.maxX ||
          pz + radius <= box.minZ ||
          pz - radius >= box.maxZ
        ) {
          continue;
        }

        if (box.poly && box.poly.length >= 3) {
          const inside = pointInPoly(px, pz, box.poly);
          const closest = closestPointOnPolyBoundary(px, pz, box.poly);

          if (inside) {
            const dist = Math.sqrt(closest.distSq);
            let nx = closest.x - px;
            let nz = closest.z - pz;
            if (dist > 1e-5) {
              nx /= dist;
              nz /= dist;
            } else {
              nx = 1;
              nz = 0;
            }
            const push = dist + radius + 0.002;
            px += nx * push;
            pz += nz * push;
            hitWall = true;
            wallNormalX = nx;
            wallNormalZ = nz;
            if (box.maxY > wallTopY) wallTopY = box.maxY;
            moved = true;
          } else if (closest.distSq < rSq) {
            const dist = Math.sqrt(closest.distSq);
            let nx = px - closest.x;
            let nz = pz - closest.z;
            if (dist > 1e-5) {
              nx /= dist;
              nz /= dist;
            } else {
              nx = 1;
              nz = 0;
            }
            const push = radius - dist + 0.001;
            px += nx * push;
            pz += nz * push;
            hitWall = true;
            wallNormalX = nx;
            wallNormalZ = nz;
            if (box.maxY > wallTopY) wallTopY = box.maxY;
            moved = true;
          }
        } else {
          // AABB cylinder push-out
          const cx = clamp(px, box.minX, box.maxX);
          const cz = clamp(pz, box.minZ, box.maxZ);
          const dx = px - cx;
          const dz = pz - cz;
          const distSq = dx * dx + dz * dz;

          if (distSq < 1e-8) {
            // Center is inside AABB: push out along nearest face
            const dLeft = px - box.minX;
            const dRight = box.maxX - px;
            const dBack = pz - box.minZ;
            const dFront = box.maxZ - pz;
            const minD = Math.min(dLeft, dRight, dBack, dFront);
            let nx = 0;
            let nz = 0;
            if (minD === dLeft) {
              px = box.minX - radius;
              nx = -1;
            } else if (minD === dRight) {
              px = box.maxX + radius;
              nx = 1;
            } else if (minD === dBack) {
              pz = box.minZ - radius;
              nz = -1;
            } else {
              pz = box.maxZ + radius;
              nz = 1;
            }
            hitWall = true;
            wallNormalX = nx;
            wallNormalZ = nz;
            if (box.maxY > wallTopY) wallTopY = box.maxY;
            moved = true;
          } else if (distSq < rSq) {
            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const nz = dz / dist;
            const push = radius - dist + 0.001;
            px += nx * push;
            pz += nz * push;
            hitWall = true;
            wallNormalX = nx;
            wallNormalZ = nz;
            if (box.maxY > wallTopY) wallTopY = box.maxY;
            moved = true;
          }
        }
      }

      if (!moved) break;
    }

    return {
      x: px,
      z: pz,
      hitWall,
      wallNormalX,
      wallNormalZ,
      wallTopY: wallTopY === -Infinity ? 0 : wallTopY,
    };
  }

  raycastSwingAnchor(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number
  ): THREE.Vector3 | null {
    const searchDist = clamp(maxDist, 12, 65);
    const minSwingDist = 8;

    const dx = dir.x;
    const dy = dir.y;
    const dz = dir.z;
    const dirLen = Math.hypot(dx, dy, dz);
    if (dirLen < 1e-5) return null;
    const ux = dx / dirLen;
    const uy = dy / dirLen;
    const uz = dz / dirLen;

    const endX = origin.x + ux * searchDist;
    const endZ = origin.z + uz * searchDist;
    const pad = 28;
    const nearby = this.queryNearby(
      Math.min(origin.x, endX) - pad,
      Math.max(origin.x, endX) + pad,
      Math.min(origin.z, endZ) - pad,
      Math.max(origin.z, endZ) + pad,
      this.scratchColliders
    );

    let bestScore = -Infinity;
    let bestX = 0;
    let bestY = 0;
    let bestZ = 0;

    for (let i = 0; i < nearby.length; i++) {
      const box = nearby[i].box;
      if (box.maxY < origin.y + 3.0) continue;

      // Project box center onto aim ray to pick the facing upper edge
      const bx = (box.minX + box.maxX) * 0.5;
      const bz = (box.minZ + box.maxZ) * 0.5;
      const relX = bx - origin.x;
      const relZ = bz - origin.z;
      const along = clamp(relX * ux + relZ * uz, minSwingDist, searchDist);
      const sampleX = origin.x + ux * along;
      const sampleZ = origin.z + uz * along;

      let ax: number;
      let az: number;
      if (box.poly && box.poly.length >= 3) {
        const edge = closestPointOnPolyBoundary(sampleX, sampleZ, box.poly);
        ax = edge.x;
        az = edge.z;
      } else {
        ax = clamp(sampleX, box.minX, box.maxX);
        az = clamp(sampleZ, box.minZ, box.maxZ);
      }

      const ay = clamp(box.maxY - 0.5, origin.y + 3.5, origin.y + 38);
      const vx = ax - origin.x;
      const vy = ay - origin.y;
      const vz = az - origin.z;
      const dist = Math.hypot(vx, vy, vz);
      if (dist < minSwingDist || dist > searchDist) continue;

      const dot = (vx * ux + vy * uy + vz * uz) / dist;
      if (dot < 0.32) continue;

      const elevRatio = vy / dist;
      if (elevRatio < 0.08) continue;

      // Favor strong alignment, sweet-spot distance (~28m), and good height
      const distScore = 1 - Math.abs(dist - 28) / 42;
      const heightScore = clamp((ay - origin.y) / 20, 0, 1.2);
      const score = dot * 3.0 + distScore * 1.1 + heightScore * 0.7;

      if (score > bestScore) {
        bestScore = score;
        bestX = ax;
        bestY = ay;
        bestZ = az;
      }
    }

    if (bestScore > -Infinity) {
      return new THREE.Vector3(bestX, bestY, bestZ);
    }

    // Secondary pass: tall rain trees / palms along the swing path
    const trees = this.world.trees;
    for (let i = 0; i < trees.length; i++) {
      const [tx, tz, tr, species] = trees[i];
      if (species === 3) continue; // skip low shrubs
      const vx = tx - origin.x;
      const vz = tz - origin.z;
      const horizDistSq = vx * vx + vz * vz;
      if (horizDistSq < minSwingDist * minSwingDist || horizDistSq > searchDist * searchDist) {
        continue;
      }
      const gY = this.getGroundHeight(tx, tz);
      const crownY = gY + (species === 1 ? tr * 2.4 + 6 : tr * 1.7 + 5.5);
      if (crownY < origin.y + 3.0) continue;

      const vy = crownY - origin.y;
      const dist = Math.sqrt(horizDistSq + vy * vy);
      if (dist < minSwingDist || dist > searchDist) continue;

      const dot = (vx * ux + vy * uy + vz * uz) / dist;
      if (dot < 0.45) continue;

      const score = dot * 2.5 + (1 - Math.abs(dist - 26) / 40);
      if (score > bestScore) {
        bestScore = score;
        bestX = tx;
        bestY = crownY;
        bestZ = tz;
      }
    }

    if (bestScore > -Infinity) {
      return new THREE.Vector3(bestX, bestY, bestZ);
    }

    // Open-quad fallback (e.g. swinging across UTown Town Green)
    const hLen = Math.hypot(ux, uz);
    if (hLen > 0.2) {
      const dist = clamp(searchDist * 0.55, 16, 34);
      const fx = origin.x + (ux / hLen) * dist;
      const fz = origin.z + (uz / hLen) * dist;
      const fy = Math.max(origin.y + 15, this.getGroundHeight(fx, fz) + 18);
      return new THREE.Vector3(fx, fy, fz);
    }

    return null;
  }

  /**
   * 4x4 Real Esri World Imagery zoom-18 satellite terrain chunks (16 meshes,
   * 48x48 quads each = 192x192 total Kent Ridge elevation mesh) with close-range
   * world-space procedural micro-detail shader and seamless cross-chunk normals.
   */
  private buildSatelliteTerrainChunks(): THREE.Group {
    const group = new THREE.Group();
    group.name = 'nus-satellite-chunks';

    const { bounds } = this.world;
    const bMinX = bounds.minX;
    const bMaxX = bounds.maxX;
    const bMinZ = bounds.minZ;
    const bMaxZ = bounds.maxZ;
    const spanX = bMaxX - bMinX;
    const spanZ = bMaxZ - bMinZ;

    const loader = new THREE.TextureLoader();
    const placeholderTex = createTropicalPlaceholderTexture();
    const tmpNormal = new THREE.Vector3();

    for (let r = 0; r < SAT_GRID; r++) {
      const z0 = bMinZ + (r / SAT_GRID) * spanZ;
      const z1 = bMinZ + ((r + 1) / SAT_GRID) * spanZ;

      for (let c = 0; c < SAT_GRID; c++) {
        const x0 = bMinX + (c / SAT_GRID) * spanX;
        const x1 = bMinX + ((c + 1) / SAT_GRID) * spanX;

        const geo = this.buildChunkGeometry(x0, x1, z0, z1, CHUNK_SEGS, tmpNormal);
        const mat = this.createSatelliteChunkMaterial(placeholderTex);

        const tileUrl = `/data/sat/tile_${r}_${c}.jpg`;
        loader.load(tileUrl, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 16;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.generateMipmaps = true;
          tex.wrapS = THREE.ClampToEdgeWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          tex.flipY = true;
          tex.needsUpdate = true;
          mat.map = tex;
        });

        const chunkMesh = new THREE.Mesh(geo, mat);
        chunkMesh.name = `nus-sat-chunk-${r}-${c}`;
        chunkMesh.receiveShadow = true;
        chunkMesh.castShadow = false;
        group.add(chunkMesh);
      }
    }

    return group;
  }

  private buildChunkGeometry(
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    segs: number,
    tmpNormal: THREE.Vector3
  ): THREE.BufferGeometry {
    const vertsPerSide = segs + 1;
    const count = vertsPerSide * vertsPerSide;

    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);
    const indices = new Uint32Array(segs * segs * 6);

    const dx = x1 - x0;
    const dz = z1 - z0;

    let ptrP = 0;
    let ptrN = 0;
    let ptrU = 0;

    for (let rz = 0; rz < vertsPerSide; rz++) {
      const tz = rz / segs; // 0 = north (z0), 1 = south (z1)
      const z = z0 + tz * dz;
      // Three.js TextureLoader has flipY = true: image top (north, z0) -> v = 1, bottom (south, z1) -> v = 0
      const v = 1 - tz;

      for (let cx = 0; cx < vertsPerSide; cx++) {
        const tx = cx / segs; // 0 = west (x0), 1 = east (x1)
        const x = x0 + tx * dx;
        const y = this.getGroundHeight(x, z);
        this.getGroundNormal(x, z, tmpNormal);

        positions[ptrP++] = x;
        positions[ptrP++] = y;
        positions[ptrP++] = z;

        normals[ptrN++] = tmpNormal.x;
        normals[ptrN++] = tmpNormal.y;
        normals[ptrN++] = tmpNormal.z;

        uvs[ptrU++] = tx;
        uvs[ptrU++] = v;
      }
    }

    let ptrI = 0;
    for (let rz = 0; rz < segs; rz++) {
      for (let cx = 0; cx < segs; cx++) {
        const i00 = rz * vertsPerSide + cx;
        const i10 = i00 + 1;
        const i01 = i00 + vertsPerSide;
        const i11 = i01 + 1;

        // Upward (+Y) winding
        indices[ptrI++] = i00;
        indices[ptrI++] = i01;
        indices[ptrI++] = i10;

        indices[ptrI++] = i10;
        indices[ptrI++] = i01;
        indices[ptrI++] = i11;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    return geo;
  }

  private createSatelliteChunkMaterial(initialMap: THREE.Texture): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({
      map: initialMap,
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.0,
    });

    mat.customProgramCacheKey = () => 'nus-sat-terrain-v1';
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vTerrainWorldPos;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vTerrainWorldPos;
${GLSL_NOISE_HELPERS}`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
float nusCamDist = length(vViewPosition);
float nusDetailFade = 1.0 - smoothstep(10.0, 42.0, nusCamDist);
float nusGrassMask = 0.0;
float nusMicroVal = 0.5;
if (nusDetailFade > 0.002) {
  vec2 wp = vTerrainWorldPos.xz;
  float nBroad = nusFbm3(wp * 0.24);
  float nMed = nusFbm3(wp * 1.18);
  float nFine = nusVNoise(wp * 5.2);
  nusMicroVal = nBroad * 0.28 + nMed * 0.44 + nFine * 0.28;
  float greenness = diffuseColor.g - max(diffuseColor.r, diffuseColor.b);
  nusGrassMask = smoothstep(0.006, 0.06, greenness);
  float grainAmp = mix(0.09, 0.145, nusGrassMask);
  diffuseColor.rgb *= 1.0 + (nusMicroVal - 0.5) * grainAmp * nusDetailFade;
  vec3 organicTint = mix(vec3(0.965, 1.025, 0.94), vec3(1.035, 1.01, 0.955), nBroad);
  diffuseColor.rgb *= mix(vec3(1.0), organicTint, nusGrassMask * 0.45 * nusDetailFade);
}`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
if (nusDetailFade > 0.002) {
  float targetRough = mix(0.84, 0.96, nusGrassMask) + (nusMicroVal - 0.5) * 0.14;
  roughnessFactor = clamp(mix(roughnessFactor, targetRough, nusDetailFade * 0.85), 0.64, 0.98);
}`
        );
    };

    return mat;
  }

  /**
   * Append a terrain-draped ribbon along a 2D polyline into dynamic vertex/index arrays.
   * For wide ribbons (width >= 7.5m), inserts a center spine vertex so the road hugs
   * Kent Ridge's cross-slopes without floating or clipping.
   */
  private appendRoadRibbon(
    pts: [number, number][],
    width: number,
    yOffset: number,
    metaX: number,
    positions: number[],
    normals: number[],
    uvs: number[],
    metas: number[],
    indices: number[],
    tmpNormal: THREE.Vector3
  ): void {
    const sub = subdividePolyline(pts, ROAD_SUBDIV_M);
    if (sub.length < 2) return;

    const halfW = width * 0.5;
    const useCenter = width >= 7.5;
    const cols = useCenter ? 3 : 2;
    const baseVertex = positions.length / 3;

    let distAlong = 0;

    for (let i = 0; i < sub.length; i++) {
      const [cx, cz] = sub[i];
      if (i > 0) {
        distAlong += Math.hypot(cx - sub[i - 1][0], cz - sub[i - 1][1]);
      }

      // Compute smooth mitered right-hand normal (-tz, tx)
      let prevTx = 0;
      let prevTz = 0;
      let nextTx = 0;
      let nextTz = 0;

      if (i > 0) {
        const dx = cx - sub[i - 1][0];
        const dz = cz - sub[i - 1][1];
        const len = Math.hypot(dx, dz) || 1;
        prevTx = dx / len;
        prevTz = dz / len;
      }
      if (i < sub.length - 1) {
        const dx = sub[i + 1][0] - cx;
        const dz = sub[i + 1][1] - cz;
        const len = Math.hypot(dx, dz) || 1;
        nextTx = dx / len;
        nextTz = dz / len;
      }

      let rx: number;
      let rz: number;
      let miterScale = 1.0;

      if (i === 0) {
        rx = -nextTz;
        rz = nextTx;
      } else if (i === sub.length - 1) {
        rx = -prevTz;
        rz = prevTx;
      } else {
        const n0x = -prevTz;
        const n0z = prevTx;
        const n1x = -nextTz;
        const n1z = nextTx;
        const mx = n0x + n1x;
        const mz = n0z + n1z;
        const mLen = Math.hypot(mx, mz);
        if (mLen < 1e-3) {
          rx = n0x;
          rz = n0z;
        } else {
          rx = mx / mLen;
          rz = mz / mLen;
          const dot = rx * n0x + rz * n0z;
          miterScale = 1 / Math.max(dot, 0.58);
        }
      }

      const effHalfW = halfW * miterScale;
      const lx = cx - rx * effHalfW;
      const lz = cz - rz * effHalfW;
      const px = cx + rx * effHalfW;
      const pz = cz + rz * effHalfW;

      // Left vertex (u = 0)
      const ly = this.getGroundHeight(lx, lz) + yOffset;
      this.getGroundNormal(lx, lz, tmpNormal);
      positions.push(lx, ly, lz);
      normals.push(tmpNormal.x, tmpNormal.y, tmpNormal.z);
      uvs.push(0.0, distAlong);
      metas.push(metaX, width);

      // Optional center vertex (u = 0.5) for wide roads
      if (useCenter) {
        const cy = this.getGroundHeight(cx, cz) + yOffset;
        this.getGroundNormal(cx, cz, tmpNormal);
        positions.push(cx, cy, cz);
        normals.push(tmpNormal.x, tmpNormal.y, tmpNormal.z);
        uvs.push(0.5, distAlong);
        metas.push(metaX, width);
      }

      // Right vertex (u = 1)
      const ry = this.getGroundHeight(px, pz) + yOffset;
      this.getGroundNormal(px, pz, tmpNormal);
      positions.push(px, ry, pz);
      normals.push(tmpNormal.x, tmpNormal.y, tmpNormal.z);
      uvs.push(1.0, distAlong);
      metas.push(metaX, width);
    }

    for (let i = 0; i < sub.length - 1; i++) {
      const r0 = baseVertex + i * cols;
      const r1 = r0 + cols;

      if (useCenter) {
        // Left half quad: (L0, C0, L1), (C0, C1, L1) -> +Y upward
        indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
        // Right half quad: (C0, R0, C1), (R0, R1, C1) -> +Y upward
        indices.push(r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
      } else {
        // Single quad: (L0, R0, L1), (R0, R1, L1) -> +Y upward
        indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
      }
    }
  }

  /**
   * Batched 3D vector driveable roads (expressway, primary, secondary, campus, service)
   * with analytical fwidth-antialiased asphalt grain, edge lines, lane dashes & feathered kerbs.
   */
  private buildVectorRoadsMesh(): THREE.Mesh | null {
    const driveableOrder: Partial<Record<RoadKind, { order: number; cls: number; yOff: number }>> = {
      service: { order: 0, cls: 0.0, yOff: 0.064 },
      campus: { order: 1, cls: 1.0, yOff: 0.072 },
      secondary: { order: 2, cls: 2.0, yOff: 0.078 },
      primary: { order: 3, cls: 2.0, yOff: 0.082 },
      expressway: { order: 4, cls: 3.0, yOff: 0.088 },
    };

    const roads: RoadDef[] = [];
    for (let i = 0; i < this.world.roads.length; i++) {
      const r = this.world.roads[i];
      if (r.tunnel || r.bridge || r.pts.length < 2) continue;
      if (driveableOrder[r.kind]) roads.push(r);
    }
    if (roads.length === 0) return null;

    roads.sort((a, b) => driveableOrder[a.kind]!.order - driveableOrder[b.kind]!.order);

    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const metas: number[] = [];
    const indices: number[] = [];
    const tmpNormal = new THREE.Vector3();

    for (let i = 0; i < roads.length; i++) {
      const road = roads[i];
      const spec = driveableOrder[road.kind]!;
      this.appendRoadRibbon(
        road.pts,
        Math.max(road.width, 3.6),
        spec.yOff,
        spec.cls,
        positions,
        normals,
        uvs,
        metas,
        indices,
        tmpNormal
      );
    }

    if (indices.length === 0) return null;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('aRoadMeta', new THREE.Float32BufferAttribute(metas, 2));
    geo.setIndex(indices);

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.02,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });

    mat.customProgramCacheKey = () => 'nus-vector-road-v1';
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute vec2 aRoadMeta;
varying vec2 vRoadMeta;
varying vec2 vRoadUv;
varying vec3 vRoadWorldPos;`
        )
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
vRoadUv = uv;
vRoadMeta = aRoadMeta;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
vRoadWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec2 vRoadMeta;
varying vec2 vRoadUv;
varying vec3 vRoadWorldPos;
${GLSL_NOISE_HELPERS}`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
float u = vRoadUv.x;
float v = vRoadUv.y;
float roadCls = vRoadMeta.x;
float roadW = max(vRoadMeta.y, 2.0);

float edgeU = min(u, 1.0 - u);
float edgeDistM = edgeU * roadW;
float fwM = max(fwidth(u) * roadW, 0.015);
float fwV = max(fwidth(v), 0.015);

// Smooth feathered outer edge blending cleanly into the satellite kerb
float featherM = clamp(roadW * 0.065, 0.22, 0.55);
float roadAlpha = smoothstep(0.0, featherM + fwM, edgeDistM);

// Base linear-space asphalt tones by road hierarchy
vec3 colService = vec3(0.112, 0.120, 0.136);
vec3 colCampus  = vec3(0.072, 0.080, 0.095);
vec3 colMajor   = vec3(0.056, 0.062, 0.075);
vec3 colExpress = vec3(0.046, 0.052, 0.064);

vec3 baseCol = colService;
if (roadCls > 2.5) baseCol = colExpress;
else if (roadCls > 1.5) baseCol = colMajor;
else if (roadCls > 0.5) baseCol = colCampus;

// Subtle asphalt aggregate micro-grain + tyre-track wear
vec2 rwp = vRoadWorldPos.xz;
float camDistR = length(vViewPosition);
float grainFade = 1.0 - smoothstep(14.0, 58.0, camDistR);
float coarseTex = nusVNoise(rwp * 0.35);
float fineTex = nusVNoise(rwp * 4.5) * 0.6 + nusVNoise(rwp * 13.0) * 0.4;
baseCol *= 0.94 + coarseTex * 0.12;
baseCol *= 1.0 + (fineTex - 0.5) * 0.16 * grainFade;

float wearL = exp(-pow((u - 0.28) / 0.11, 2.0));
float wearR = exp(-pow((u - 0.72) / 0.11, 2.0));
float wearMask = (wearL + wearR) * step(0.5, roadCls);
baseCol *= 1.0 - wearMask * 0.10;

// Subtle concrete kerb shoulder trim right inside the feathered edge
float kerbBand = smoothstep(featherM * 0.7, featherM + 0.16 + fwM, edgeDistM)
               * (1.0 - smoothstep(featherM + 0.30, featherM + 0.46 + fwM, edgeDistM));
baseCol = mix(baseCol, vec3(0.24, 0.23, 0.21), kerbBand * 0.28);

// Analytical fwidth-antialiased road markings (fade softly at extreme distance)
float markFade = 1.0 - smoothstep(0.22, 0.65, fwM);
vec3 whitePaint = vec3(0.84, 0.81, 0.72);
vec3 yellowPaint = vec3(0.85, 0.62, 0.14);
float paintMask = 0.0;
float yellowMask = 0.0;

if (roadCls > 0.5 && markFade > 0.01) {
  // Crisp solid white edge lines
  float edgeInset = roadCls > 2.5 ? 0.95 : (roadCls > 1.5 ? 0.68 : 0.55);
  float edgeHalfW = 0.075;
  float edgeLine = 1.0 - smoothstep(max(edgeHalfW - fwM, 0.0), edgeHalfW + fwM, abs(edgeDistM - edgeInset));
  paintMask = max(paintMask, edgeLine * 0.85);

  if (roadCls < 2.5) {
    // Clean dashed white center lane divider (campus / secondary / primary)
    float centerDistM = abs(u - 0.5) * roadW;
    float lineHalfW = roadCls > 1.5 ? 0.085 : 0.075;
    float lineX = 1.0 - smoothstep(max(lineHalfW - fwM, 0.0), lineHalfW + fwM, centerDistM);

    float period = roadCls > 1.5 ? 8.5 : 7.5;
    float dashLen = roadCls > 1.5 ? 3.5 : 3.0;
    float vp = mod(v, period);
    float dashOn = smoothstep(0.0, fwV, vp) * (1.0 - smoothstep(dashLen - fwV, dashLen + fwV, vp));
    paintMask = max(paintMask, lineX * dashOn * 0.92);
  } else {
    // Expressway: crisp double median divider + twin dashed lane dividers at u=0.25 & u=0.75
    float centerDistM = abs(u - 0.5) * roadW;
    float doubleMed = 1.0 - smoothstep(max(0.07 - fwM, 0.0), 0.07 + fwM, abs(centerDistM - 0.22));
    yellowMask = max(yellowMask, doubleMed * 0.92);

    float laneDistM = min(abs(u - 0.25), abs(u - 0.75)) * roadW;
    float laneX = 1.0 - smoothstep(max(0.085 - fwM, 0.0), 0.085 + fwM, laneDistM);
    float vp = mod(v, 9.5);
    float dashOn = smoothstep(0.0, fwV, vp) * (1.0 - smoothstep(4.0 - fwV, 4.0 + fwV, vp));
    paintMask = max(paintMask, laneX * dashOn * 0.92);
  }
}

vec3 roadCol = mix(baseCol, whitePaint, paintMask * markFade);
roadCol = mix(roadCol, yellowPaint, yellowMask * markFade);

diffuseColor.rgb = roadCol;
diffuseColor.a = roadAlpha;`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
roughnessFactor = clamp(0.89 - wearMask * 0.14 - (paintMask + yellowMask) * 0.12 + (fineTex - 0.5) * 0.08 * grainFade, 0.58, 0.96);`
        );
    };

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'nus-vector-roads';
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.renderOrder = 2;
    return mesh;
  }

  /**
   * Batched 3D vector pedestrian footpaths, NUS covered walkways, cycleways & steps
   * with analytical concrete paving slab joints, stair treads & smooth borders.
   */
  private buildVectorPathsMesh(): THREE.Mesh | null {
    const pathSpec: Partial<Record<RoadKind, { order: number; kind: number; yOff: number }>> = {
      footway: { order: 0, kind: 0.0, yOff: 0.052 },
      cycleway: { order: 1, kind: 2.0, yOff: 0.056 },
      steps: { order: 2, kind: 3.0, yOff: 0.058 },
      covered: { order: 3, kind: 1.0, yOff: 0.060 },
    };

    const paths: RoadDef[] = [];
    for (let i = 0; i < this.world.roads.length; i++) {
      const r = this.world.roads[i];
      if (r.tunnel || r.bridge || r.pts.length < 2) continue;
      if (pathSpec[r.kind]) paths.push(r);
    }
    if (paths.length === 0) return null;

    paths.sort((a, b) => pathSpec[a.kind]!.order - pathSpec[b.kind]!.order);

    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const metas: number[] = [];
    const indices: number[] = [];
    const tmpNormal = new THREE.Vector3();

    for (let i = 0; i < paths.length; i++) {
      const p = paths[i];
      const spec = pathSpec[p.kind]!;
      this.appendRoadRibbon(
        p.pts,
        Math.max(p.width, 2.2),
        spec.yOff,
        spec.kind,
        positions,
        normals,
        uvs,
        metas,
        indices,
        tmpNormal
      );
    }

    if (indices.length === 0) return null;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('aPathMeta', new THREE.Float32BufferAttribute(metas, 2));
    geo.setIndex(indices);

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.0,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    mat.customProgramCacheKey = () => 'nus-vector-path-v1';
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute vec2 aPathMeta;
varying vec2 vPathMeta;
varying vec2 vPathUv;
varying vec3 vPathWorldPos;`
        )
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
vPathUv = uv;
vPathMeta = aPathMeta;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
vPathWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec2 vPathMeta;
varying vec2 vPathUv;
varying vec3 vPathWorldPos;
${GLSL_NOISE_HELPERS}`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
float u = vPathUv.x;
float v = vPathUv.y;
float pathKind = vPathMeta.x;
float pathW = max(vPathMeta.y, 1.8);

float edgeU = min(u, 1.0 - u);
float edgeDistM = edgeU * pathW;
float fwM = max(fwidth(u) * pathW, 0.012);
float fwV = max(fwidth(v), 0.012);

float camDistP = length(vViewPosition);
float detailFade = 1.0 - smoothstep(26.0, 95.0, camDistP);
float pathAlpha = smoothstep(0.0, 0.16 + fwM, edgeDistM);

vec2 pwp = vPathWorldPos.xz;
float microGrain = nusVNoise(pwp * 6.5) * 0.55 + nusVNoise(pwp * 1.9) * 0.45;

vec3 col;
if (pathKind < 0.5) {
  // Footway: warm sunlit Singapore concrete paving slabs with crisp expansion joints
  float slabLen = 1.5;
  float slabId = floor(v / slabLen);
  float slabVar = (nusHash21(vec2(slabId, floor(u * 2.0))) - 0.5) * 0.06;
  col = vec3(0.56, 0.515, 0.445) * (1.0 + slabVar + (microGrain - 0.5) * 0.09 * detailFade);

  // Transverse expansion joint every 1.5m
  float fz = fract(v / slabLen);
  float dJointV = min(fz, 1.0 - fz) * slabLen;
  float jointV = 1.0 - smoothstep(0.014, 0.028 + fwV, dJointV);

  // Subtle center longitudinal slab seam
  float dCenter = abs(u - 0.5) * pathW;
  float jointU = (1.0 - smoothstep(0.012, 0.024 + fwM, dCenter)) * step(2.3, pathW);
  float joint = max(jointV, jointU * 0.7) * detailFade;
  col = mix(col, vec3(0.24, 0.22, 0.19), joint * 0.65);

  // Crisp concrete kerb border
  float border = 1.0 - smoothstep(0.18, 0.28 + fwM, edgeDistM);
  col = mix(col, vec3(0.36, 0.33, 0.285), border * 0.55);
} else if (pathKind < 1.5) {
  // Covered NUS linkway: warm sandstone-concrete modular tiles + terracotta border
  float tileLen = 1.2;
  float tileId = floor(v / tileLen);
  float tileVar = (nusHash21(vec2(tileId, 3.1)) - 0.5) * 0.05;
  col = vec3(0.60, 0.53, 0.44) * (1.0 + tileVar + (microGrain - 0.5) * 0.08 * detailFade);

  float fz = fract(v / tileLen);
  float dJointV = min(fz, 1.0 - fz) * tileLen;
  float jointV = 1.0 - smoothstep(0.014, 0.026 + fwV, dJointV);
  float dSideJoint = abs(abs(u - 0.5) * pathW - pathW * 0.26);
  float jointU = 1.0 - smoothstep(0.012, 0.024 + fwM, dSideJoint);
  col = mix(col, vec3(0.29, 0.24, 0.19), max(jointV, jointU * 0.65) * detailFade * 0.6);

  float border = 1.0 - smoothstep(0.22, 0.34 + fwM, edgeDistM);
  col = mix(col, vec3(0.37, 0.17, 0.11), border * 0.72);
} else if (pathKind < 2.5) {
  // Cycleway: Singapore terracotta-red park connector paving with crisp edge stripes
  col = vec3(0.42, 0.165, 0.115) * (1.0 + (microGrain - 0.5) * 0.11 * detailFade);
  float stripe = 1.0 - smoothstep(max(0.045 - fwM, 0.0), 0.045 + fwM, abs(edgeDistM - 0.28));
  col = mix(col, vec3(0.82, 0.79, 0.72), stripe * 0.85 * detailFade);
  float border = 1.0 - smoothstep(0.14, 0.22 + fwM, edgeDistM);
  col = mix(col, vec3(0.30, 0.29, 0.27), border * 0.5);
} else {
  // Steps: crisp analytical staircase treads with sunlit nosing + riser shadow
  float treadLen = 0.44;
  float ft = fract(v / treadLen);
  float dRiser = min(ft, 1.0 - ft) * treadLen;
  float riserLine = 1.0 - smoothstep(0.022, 0.045 + fwV, dRiser);
  float nosing = smoothstep(0.72, 0.92, ft) * (1.0 - smoothstep(0.94, 1.0, ft));

  col = vec3(0.54, 0.50, 0.435) * (1.0 + (microGrain - 0.5) * 0.08 * detailFade);
  col *= 1.0 + nosing * 0.18 * detailFade;
  col = mix(col, vec3(0.20, 0.185, 0.165), riserLine * 0.72 * detailFade);

  // Side concrete stringers
  float stringer = 1.0 - smoothstep(0.20, 0.30 + fwM, edgeDistM);
  col = mix(col, vec3(0.40, 0.37, 0.32), stringer * 0.8);
}

diffuseColor.rgb = col;
diffuseColor.a = pathAlpha;`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
roughnessFactor = clamp(0.84 + (microGrain - 0.5) * 0.10 * detailFade, 0.68, 0.95);`
        );
    };

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'nus-vector-paths';
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.renderOrder = 1;
    return mesh;
  }

  /**
   * Crisp triangulated & terrain-draped translucent turquoise water & swimming pool
   * meshes with animated view-space normal shimmer over the real satellite pools.
   */
  private buildWaterPoolsMesh(): THREE.Mesh | null {
    const positions: number[] = [];
    const normals: number[] = [];
    const waterKinds: number[] = [];
    const tmpNormal = new THREE.Vector3();

    const pushVertex = (x: number, z: number, kindVal: number, yOff: number) => {
      const y = this.getGroundHeight(x, z) + yOff;
      this.getGroundNormal(x, z, tmpNormal);
      positions.push(x, y, z);
      normals.push(tmpNormal.x, tmpNormal.y, tmpNormal.z);
      waterKinds.push(kindVal);
    };

    const emitSubdividedTri = (
      ax: number,
      az: number,
      bx: number,
      bz: number,
      cx: number,
      cz: number,
      kindVal: number,
      yOff: number,
      depth: number
    ) => {
      const dAB = Math.hypot(bx - ax, bz - az);
      const dBC = Math.hypot(cx - bx, cz - bz);
      const dCA = Math.hypot(ax - cx, az - cz);
      const maxEdge = Math.max(dAB, dBC, dCA);

      if (maxEdge > WATER_SUBDIV_M && depth < 4) {
        if (dAB >= dBC && dAB >= dCA) {
          const mx = (ax + bx) * 0.5;
          const mz = (az + bz) * 0.5;
          emitSubdividedTri(ax, az, mx, mz, cx, cz, kindVal, yOff, depth + 1);
          emitSubdividedTri(mx, mz, bx, bz, cx, cz, kindVal, yOff, depth + 1);
        } else if (dBC >= dCA) {
          const mx = (bx + cx) * 0.5;
          const mz = (bz + cz) * 0.5;
          emitSubdividedTri(ax, az, bx, bz, mx, mz, kindVal, yOff, depth + 1);
          emitSubdividedTri(ax, az, mx, mz, cx, cz, kindVal, yOff, depth + 1);
        } else {
          const mx = (cx + ax) * 0.5;
          const mz = (cz + az) * 0.5;
          emitSubdividedTri(ax, az, bx, bz, mx, mz, kindVal, yOff, depth + 1);
          emitSubdividedTri(mx, mz, bx, bz, cx, cz, kindVal, yOff, depth + 1);
        }
        return;
      }

      // Ensure +Y upward winding in XZ plane: (bz-az)*(cx-ax) - (bx-ax)*(cz-az) > 0
      const crossY = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
      if (crossY >= 0) {
        pushVertex(ax, az, kindVal, yOff);
        pushVertex(bx, bz, kindVal, yOff);
        pushVertex(cx, cz, kindVal, yOff);
      } else {
        pushVertex(ax, az, kindVal, yOff);
        pushVertex(cx, cz, kindVal, yOff);
        pushVertex(bx, bz, kindVal, yOff);
      }
    };

    for (let i = 0; i < this.world.landuse.length; i++) {
      const lu = this.world.landuse[i];
      if (lu.kind !== 'pool' && lu.kind !== 'water') continue;
      if (lu.poly.length < 3) continue;

      const contour: THREE.Vector2[] = [];
      for (let j = 0; j < lu.poly.length; j++) {
        const pt = lu.poly[j];
        if (
          contour.length > 0 &&
          Math.hypot(pt[0] - contour[contour.length - 1].x, pt[1] - contour[contour.length - 1].y) <
            0.05
        ) {
          continue;
        }
        contour.push(new THREE.Vector2(pt[0], pt[1]));
      }
      if (
        contour.length >= 3 &&
        contour[0].distanceTo(contour[contour.length - 1]) < 0.05
      ) {
        contour.pop();
      }
      if (contour.length < 3) continue;

      const faces = THREE.ShapeUtils.triangulateShape(contour, []);
      const kindVal = lu.kind === 'pool' ? 1.0 : 0.0;
      const yOff = lu.kind === 'pool' ? 0.08 : 0.07;

      for (let f = 0; f < faces.length; f++) {
        const [i0, i1, i2] = faces[f];
        const p0 = contour[i0];
        const p1 = contour[i1];
        const p2 = contour[i2];
        emitSubdividedTri(p0.x, p0.y, p1.x, p1.y, p2.x, p2.y, kindVal, yOff, 0);
      }
    }

    if (positions.length === 0) return null;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('aWaterKind', new THREE.Float32BufferAttribute(waterKinds, 1));

    const waterUniforms = {
      uTime: { value: 0 },
    };

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.14,
      metalness: 0.08,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });

    mat.customProgramCacheKey = () => 'nus-vector-water-v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = waterUniforms.uTime;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute float aWaterKind;
varying float vWaterKind;
varying vec3 vWaterWorldPos;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
vWaterKind = aWaterKind;
vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uTime;
varying float vWaterKind;
varying vec3 vWaterWorldPos;`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
vec2 wwp = vWaterWorldPos.xz;
float wt = uTime;
float waveA = sin(wwp.x * 1.45 + wwp.y * 0.92 + wt * 1.75) * cos(wwp.y * 1.32 - wwp.x * 0.74 + wt * 1.30);
float waveB = sin(wwp.x * 3.15 - wwp.y * 2.45 - wt * 2.35) * 0.5;
float caustic = smoothstep(0.28, 0.92, waveA * 0.65 + waveB * 0.35 + 0.36);

// Linear-space pool turquoise vs natural pond teal
vec3 poolCol = vec3(0.022, 0.48, 0.64) + vec3(0.09, 0.16, 0.18) * caustic;
vec3 pondCol = vec3(0.018, 0.17, 0.25) + vec3(0.03, 0.06, 0.07) * caustic;
diffuseColor.rgb = mix(pondCol, poolCol, vWaterKind);
diffuseColor.a = mix(0.76, 0.70 + caustic * 0.08, vWaterKind);`
        )
        .replace(
          '#include <normal_fragment_begin>',
          `#include <normal_fragment_begin>
float wNx = cos(wwp.x * 1.45 + wwp.y * 0.92 + wt * 1.75) * 0.075
          + cos(wwp.x * 3.15 - wwp.y * 2.45 - wt * 2.35) * 0.045;
float wNz = -sin(wwp.y * 1.32 - wwp.x * 0.74 + wt * 1.30) * 0.075
          - sin(wwp.x * 3.15 - wwp.y * 2.45 - wt * 2.35) * 0.045;
normal = normalize(normal + (viewMatrix * vec4(wNx, 0.0, wNz, 0.0)).xyz);`
        );
    };

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'nus-vector-water';
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.renderOrder = 3;
    mesh.onBeforeRender = () => {
      waterUniforms.uTime.value = performance.now() * 0.001;
    };
    return mesh;
  }

  /** Wide 4.2km seamless horizon skirt matching exact terrain border elevations */
  private buildOuterSkirtMesh(): THREE.Mesh {
    const cx = (this.minX + this.maxX) * 0.5;
    const cz = (this.minZ + this.maxZ) * 0.5;
    const perEdge = 48;
    const outerRadius = 4200;

    // Collect perimeter points clockwise around the terrain rectangle
    const innerPts: [number, number][] = [];
    const spanX = this.maxX - this.minX;
    const spanZ = this.maxZ - this.minZ;

    // North edge (minZ, left -> right)
    for (let i = 0; i < perEdge; i++) {
      innerPts.push([this.minX + (i / perEdge) * spanX, this.minZ]);
    }
    // East edge (maxX, top -> bottom)
    for (let i = 0; i < perEdge; i++) {
      innerPts.push([this.maxX, this.minZ + (i / perEdge) * spanZ]);
    }
    // South edge (maxZ, right -> left)
    for (let i = 0; i < perEdge; i++) {
      innerPts.push([this.maxX - (i / perEdge) * spanX, this.maxZ]);
    }
    // West edge (minX, bottom -> top)
    for (let i = 0; i < perEdge; i++) {
      innerPts.push([this.minX, this.maxZ - (i / perEdge) * spanZ]);
    }

    const ringCount = innerPts.length;
    const rings = 3; // inner seam, mid rolling skirt, far horizon
    const vertCount = ringCount * rings;
    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const indices: number[] = [];

    const cInner = new THREE.Color('#5a9246');
    const cHill = new THREE.Color('#477c43');
    const cFarLand = new THREE.Color('#58856c');
    const cSea = new THREE.Color('#3b7f99');
    const tmpColor = new THREE.Color();

    for (let i = 0; i < ringCount; i++) {
      const [ix, iz] = innerPts[i];
      const iy = this.getGroundHeight(ix, iz);
      const dx = ix - cx;
      const dz = iz - cz;
      const len = Math.hypot(dx, dz) || 1;
      const dirX = dx / len;
      const dirZ = dz / len;

      // South side (+Z) hints at Singapore Strait sea beyond West Coast Park
      const southBlend = clamp((dirZ - 0.25) / 0.65, 0, 1);

      // Ring 0: exact border seam tucked cleanly under satellite edge
      let vi = i * 3;
      positions[vi] = ix;
      positions[vi + 1] = iy - 0.08;
      positions[vi + 2] = iz;
      tmpColor.copy(cInner).lerp(cHill, clamp(iy / 55, 0, 0.7));
      colors[vi] = tmpColor.r;
      colors[vi + 1] = tmpColor.g;
      colors[vi + 2] = tmpColor.b;

      // Ring 1: gentle coastal/suburban slope out +650m
      const midDist = len + 650;
      const mx = cx + dirX * midDist;
      const mz = cz + dirZ * midDist;
      const my = southBlend > 0.4 ? Math.max(-1.5, iy * 0.2 - 1.2) : iy * 0.45 + 2.0;
      vi = (ringCount + i) * 3;
      positions[vi] = mx;
      positions[vi + 1] = my;
      positions[vi + 2] = mz;
      tmpColor.copy(cHill).lerp(cSea, southBlend * 0.65);
      colors[vi] = tmpColor.r;
      colors[vi + 1] = tmpColor.g;
      colors[vi + 2] = tmpColor.b;

      // Ring 2: 4.2km distant horizon
      const ox = cx + dirX * outerRadius;
      const oz = cz + dirZ * outerRadius;
      const oy = southBlend > 0.25 ? -3.0 : 1.5;
      vi = (ringCount * 2 + i) * 3;
      positions[vi] = ox;
      positions[vi + 1] = oy;
      positions[vi + 2] = oz;
      tmpColor.copy(cFarLand).lerp(cSea, southBlend);
      colors[vi] = tmpColor.r;
      colors[vi + 1] = tmpColor.g;
      colors[vi + 2] = tmpColor.b;
    }

    for (let r = 0; r < rings - 1; r++) {
      const base0 = r * ringCount;
      const base1 = (r + 1) * ringCount;
      for (let i = 0; i < ringCount; i++) {
        const next = (i + 1) % ringCount;
        const a = base0 + i;
        const b = base0 + next;
        const c = base1 + i;
        const d = base1 + next;
        // Clockwise perimeter + outward expansion -> (a, b, c) faces +Y
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.0,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'nus-terrain-skirt';
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    return mesh;
  }
}
