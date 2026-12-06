import * as THREE from 'three';
import type {
  ColliderBox,
  LanduseDef,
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
const TEX_SIZE = 2048;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function hashCellKey(cx: number, cz: number): number {
  return (cx + 2048) * 4096 + (cz + 2048);
}

/** Deterministic 2D hash in [0, 1) for painterly texture variation */
function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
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

export class TerrainSystem implements TerrainQuery {
  readonly world: WorldData;
  readonly mesh: THREE.Mesh;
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

    const groundTexture = this.buildGroundTexture();
    const terrainGeo = this.buildTerrainGeometry(192, 192);
    const terrainMat = new THREE.MeshStandardMaterial({
      map: groundTexture,
      roughness: 0.92,
      metalness: 0.0,
    });

    this.mesh = new THREE.Mesh(terrainGeo, terrainMat);
    this.mesh.name = 'nus-terrain';
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = false;

    this.skirtMesh = this.buildOuterSkirtMesh();
    this.mesh.add(this.skirtMesh);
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

  private buildTerrainGeometry(segX: number, segZ: number): THREE.BufferGeometry {
    const vertsX = segX + 1;
    const vertsZ = segZ + 1;
    const count = vertsX * vertsZ;

    const positions = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);
    const indices = new Uint32Array(segX * segZ * 6);

    const spanX = this.maxX - this.minX;
    const spanZ = this.maxZ - this.minZ;

    let ptrP = 0;
    let ptrU = 0;
    for (let r = 0; r < vertsZ; r++) {
      const v = r / segZ;
      const z = this.minZ + v * spanZ;
      for (let c = 0; c < vertsX; c++) {
        const u = c / segX;
        const x = this.minX + u * spanX;
        const y = this.getGroundHeight(x, z);

        positions[ptrP++] = x;
        positions[ptrP++] = y;
        positions[ptrP++] = z;

        uvs[ptrU++] = u;
        uvs[ptrU++] = v;
      }
    }

    let ptrI = 0;
    for (let r = 0; r < segZ; r++) {
      for (let c = 0; c < segX; c++) {
        const i00 = r * vertsX + c;
        const i10 = i00 + 1;
        const i01 = i00 + vertsX;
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
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    geo.computeVertexNormals();
    return geo;
  }

  /** Wide 4km seamless horizon skirt matching exact terrain border elevations */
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

      // Ring 0: exact border seam
      let vi = i * 3;
      positions[vi] = ix;
      positions[vi + 1] = iy - 0.05;
      positions[vi + 2] = iz;
      tmpColor.copy(cInner).lerp(cHill, clamp(iy / 55, 0, 0.7));
      colors[vi] = tmpColor.r;
      colors[vi + 1] = tmpColor.g;
      colors[vi + 2] = tmpColor.b;

      // Ring 1: gentle coastal/suburban slope out +600m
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

  private buildGroundTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = TEX_SIZE;
    canvas.height = TEX_SIZE;
    const ctx = canvas.getContext('2d')!;

    const spanX = this.maxX - this.minX;
    const spanZ = this.maxZ - this.minZ;
    const sx = TEX_SIZE / spanX;
    const sz = TEX_SIZE / spanZ;
    const mToPx = (sx + sz) * 0.5;

    const toX = (wx: number) => (wx - this.minX) * sx;
    const toY = (wz: number) => (wz - this.minZ) * sz;

    // 1. Painterly base tropical terrain shaded by Kent Ridge elevation & slope
    const baseSize = 256;
    const baseCanvas = document.createElement('canvas');
    baseCanvas.width = baseSize;
    baseCanvas.height = baseSize;
    const bctx = baseCanvas.getContext('2d')!;
    const img = bctx.createImageData(baseSize, baseSize);
    const data = img.data;

    for (let py = 0; py < baseSize; py++) {
      const wz = this.minZ + (py / (baseSize - 1)) * spanZ;
      for (let px = 0; px < baseSize; px++) {
        const wx = this.minX + (px / (baseSize - 1)) * spanX;
        const h = this.getGroundHeight(wx, wz);
        const hx = Math.abs(this.getGroundHeight(wx + 8, wz) - this.getGroundHeight(wx - 8, wz)) / 16;
        const hz = Math.abs(this.getGroundHeight(wx, wz + 8) - this.getGroundHeight(wx, wz - 8)) / 16;
        const slope = clamp(Math.hypot(hx, hz) * 2.2, 0, 1);
        const elevT = clamp(h / 68, 0, 1);

        // Soft organic brush variation
        const n1 = hash2(Math.floor(px * 0.5), Math.floor(py * 0.5));
        const n2 = hash2(px, py);
        const grain = (n1 * 0.65 + n2 * 0.35 - 0.5) * 14;

        // Warm sunlit campus lawn in lowlands -> lush deep Kent Ridge jungle on steep hills
        const jungle = clamp(elevT * 0.55 + slope * 0.72, 0, 1);
        const r = clamp(118 - jungle * 46 + grain, 42, 165);
        const g = clamp(171 - jungle * 44 + grain * 1.05, 80, 205);
        const b = clamp(88 - jungle * 28 + grain * 0.6, 42, 130);

        const idx = (py * baseSize + px) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      }
    }
    bctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(baseCanvas, 0, 0, TEX_SIZE, TEX_SIZE);

    // 2. Landuse polygons in visual layer order
    const landuseOrder: Record<LanduseDef['kind'], number> = {
      forest: 0,
      park: 1,
      grass: 2,
      parking: 3,
      plaza: 4,
      pitch: 5,
      track: 6,
      water: 7,
      pool: 8,
    };
    const sortedLanduse = [...this.world.landuse].sort(
      (a, b) => landuseOrder[a.kind] - landuseOrder[b.kind]
    );

    const tracePoly = (poly: [number, number][]) => {
      ctx.beginPath();
      for (let i = 0; i < poly.length; i++) {
        const px = toX(poly[i][0]);
        const py = toY(poly[i][1]);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };

    for (let i = 0; i < sortedLanduse.length; i++) {
      const lu = sortedLanduse[i];
      if (lu.poly.length < 3) continue;
      tracePoly(lu.poly);

      switch (lu.kind) {
        case 'forest':
          ctx.fillStyle = '#3f763a';
          ctx.fill();
          ctx.strokeStyle = 'rgba(54, 102, 49, 0.55)';
          ctx.lineWidth = 4;
          ctx.stroke();
          break;
        case 'park':
        case 'grass': {
          const isTownGreen =
            lu.name && /town\s*green|utown/i.test(lu.name);
          ctx.fillStyle = isTownGreen ? '#7fc359' : '#74b454';
          ctx.fill();
          ctx.strokeStyle = 'rgba(138, 198, 96, 0.35)';
          ctx.lineWidth = 2;
          ctx.stroke();
          break;
        }
        case 'parking':
          ctx.fillStyle = '#8b9199';
          ctx.fill();
          ctx.strokeStyle = '#6f757d';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          break;
        case 'plaza':
          ctx.fillStyle = '#d4cbbd';
          ctx.fill();
          ctx.strokeStyle = '#bdb3a3';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          break;
        case 'pitch':
          ctx.fillStyle = '#5da949';
          ctx.fill();
          ctx.strokeStyle = 'rgba(244, 248, 240, 0.65)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          this.drawPitchMarkings(ctx, lu.poly, toX, toY);
          break;
        case 'track':
          ctx.fillStyle = '#bd5a43';
          ctx.fill();
          ctx.strokeStyle = 'rgba(248, 236, 224, 0.72)';
          ctx.lineWidth = 1.8;
          ctx.stroke();
          break;
        case 'water':
          ctx.fillStyle = '#3693ab';
          ctx.fill();
          ctx.strokeStyle = '#6eb5c4';
          ctx.lineWidth = 2;
          ctx.stroke();
          break;
        case 'pool':
          ctx.fillStyle = '#39bcd4';
          ctx.fill();
          ctx.strokeStyle = '#e7edf0';
          ctx.lineWidth = 2.2;
          ctx.stroke();
          break;
      }
    }

    // 3. Soft architectural contact AO under every building footprint
    ctx.save();
    ctx.fillStyle = 'rgba(28, 36, 26, 0.24)';
    ctx.strokeStyle = 'rgba(28, 36, 26, 0.16)';
    ctx.lineWidth = 5;
    for (let i = 0; i < this.world.buildings.length; i++) {
      const b = this.world.buildings[i];
      if (b.minHeight && b.minHeight > 0.5) continue;
      if (b.poly.length < 3) continue;
      tracePoly(b.poly);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // 4. Crisp anti-aliased roads, walkways, covered linkways, and steps
    const roadLayerOrder: Record<RoadKind, number> = {
      steps: 0,
      footway: 1,
      cycleway: 2,
      covered: 3,
      service: 4,
      campus: 5,
      secondary: 6,
      primary: 7,
      expressway: 8,
    };

    const surfaceRoads = this.world.roads
      .filter((r) => !r.tunnel && r.pts.length >= 2)
      .sort((a, b) => roadLayerOrder[a.kind] - roadLayerOrder[b.kind]);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const traceRoad = (road: RoadDef) => {
      ctx.beginPath();
      for (let i = 0; i < road.pts.length; i++) {
        const px = toX(road.pts[i][0]);
        const py = toY(road.pts[i][1]);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    };

    for (let i = 0; i < surfaceRoads.length; i++) {
      const road = surfaceRoads[i];
      const wPx = Math.max(1.8, road.width * mToPx);

      // Bridges paint a subtle drop shadow on the ground beneath the 3D deck
      if (road.bridge) {
        traceRoad(road);
        ctx.strokeStyle = 'rgba(24, 30, 26, 0.28)';
        ctx.lineWidth = wPx + 3;
        ctx.stroke();
        continue;
      }

      switch (road.kind) {
        case 'steps': {
          traceRoad(road);
          ctx.strokeStyle = '#b4aa9a';
          ctx.lineWidth = Math.max(2.6, wPx + 1.2);
          ctx.stroke();
          ctx.strokeStyle = '#e2dbd0';
          ctx.lineWidth = Math.max(1.8, wPx);
          ctx.setLineDash([2.2, 2.2]);
          ctx.stroke();
          ctx.setLineDash([]);
          break;
        }
        case 'footway': {
          traceRoad(road);
          ctx.strokeStyle = '#b9b2a4';
          ctx.lineWidth = wPx + 1.1;
          ctx.stroke();
          ctx.strokeStyle = '#ded8cb';
          ctx.lineWidth = wPx;
          ctx.stroke();
          break;
        }
        case 'cycleway': {
          traceRoad(road);
          ctx.strokeStyle = '#9ea69c';
          ctx.lineWidth = wPx + 1.0;
          ctx.stroke();
          ctx.strokeStyle = '#c87d68';
          ctx.lineWidth = wPx;
          ctx.stroke();
          break;
        }
        case 'covered': {
          traceRoad(road);
          ctx.strokeStyle = '#b56347';
          ctx.lineWidth = Math.max(3.2, wPx + 1.8);
          ctx.stroke();
          ctx.strokeStyle = '#dfd1bf';
          ctx.lineWidth = Math.max(2.0, wPx * 0.85);
          ctx.stroke();
          break;
        }
        case 'service': {
          traceRoad(road);
          ctx.strokeStyle = '#aba79e';
          ctx.lineWidth = wPx + 1.4;
          ctx.stroke();
          ctx.strokeStyle = '#757a82';
          ctx.lineWidth = wPx;
          ctx.stroke();
          break;
        }
        case 'campus': {
          traceRoad(road);
          ctx.strokeStyle = '#c9c4b8';
          ctx.lineWidth = wPx + 2.0;
          ctx.stroke();
          ctx.strokeStyle = '#565c66';
          ctx.lineWidth = wPx;
          ctx.stroke();
          // Crisp warm-white dashed center line
          ctx.strokeStyle = 'rgba(244, 240, 224, 0.72)';
          ctx.lineWidth = Math.max(0.9, wPx * 0.11);
          ctx.setLineDash([6, 7]);
          ctx.stroke();
          ctx.setLineDash([]);
          break;
        }
        case 'secondary':
        case 'primary': {
          traceRoad(road);
          ctx.strokeStyle = '#c7c2b6';
          ctx.lineWidth = wPx + 2.4;
          ctx.stroke();
          ctx.strokeStyle = '#484d56';
          ctx.lineWidth = wPx;
          ctx.stroke();
          // Lane markings
          ctx.strokeStyle = 'rgba(248, 245, 232, 0.78)';
          ctx.lineWidth = Math.max(1.0, wPx * 0.09);
          ctx.setLineDash([8, 8]);
          ctx.stroke();
          ctx.setLineDash([]);
          // Crosswalk hints near ends of primary/campus segments
          this.drawCrosswalkHint(ctx, road, toX, toY, wPx);
          break;
        }
        case 'expressway': {
          traceRoad(road);
          ctx.strokeStyle = '#c0bcb0';
          ctx.lineWidth = wPx + 2.8;
          ctx.stroke();
          ctx.strokeStyle = '#3f444d';
          ctx.lineWidth = wPx;
          ctx.stroke();
          // Bright dashed expressway lane divider
          ctx.strokeStyle = 'rgba(252, 248, 236, 0.85)';
          ctx.lineWidth = Math.max(1.2, wPx * 0.08);
          ctx.setLineDash([10, 9]);
          ctx.stroke();
          ctx.setLineDash([]);
          break;
        }
      }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.flipY = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    texture.needsUpdate = true;
    return texture;
  }

  private drawPitchMarkings(
    ctx: CanvasRenderingContext2D,
    poly: [number, number][],
    toX: (x: number) => number,
    toY: (z: number) => number
  ): void {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < poly.length; i++) {
      const px = toX(poly[i][0]);
      const py = toY(poly[i][1]);
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    const w = maxX - minX;
    const h = maxY - minY;
    if (w < 14 || h < 14) return;

    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    ctx.save();
    ctx.strokeStyle = 'rgba(248, 252, 244, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    if (w > h) {
      ctx.moveTo(cx, minY + h * 0.14);
      ctx.lineTo(cx, maxY - h * 0.14);
    } else {
      ctx.moveTo(minX + w * 0.14, cy);
      ctx.lineTo(maxX - w * 0.14, cy);
    }
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, Math.min(w, h) * 0.16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawCrosswalkHint(
    ctx: CanvasRenderingContext2D,
    road: RoadDef,
    toX: (x: number) => number,
    toY: (z: number) => number,
    wPx: number
  ): void {
    if (road.pts.length < 2) return;
    const p0 = road.pts[0];
    const p1 = road.pts[1];
    const x0 = toX(p0[0]);
    const y0 = toY(p0[1]);
    const x1 = toX(p1[0]);
    const y1 = toY(p1[1]);
    const segLen = Math.hypot(x1 - x0, y1 - y0);
    if (segLen < 22) return;

    const dx = (x1 - x0) / segLen;
    const dy = (y1 - y0) / segLen;
    const nx = -dy;
    const ny = dx;
    const cx = x0 + dx * 6;
    const cy = y0 + dy * 6;

    ctx.save();
    ctx.strokeStyle = 'rgba(248, 246, 238, 0.65)';
    ctx.lineWidth = 1.2;
    const half = wPx * 0.38;
    for (let s = -half; s <= half; s += 2.6) {
      ctx.beginPath();
      ctx.moveTo(cx + nx * s - dx * 2.2, cy + ny * s - dy * 2.2);
      ctx.lineTo(cx + nx * s + dx * 2.2, cy + ny * s + dy * 2.2);
      ctx.stroke();
    }
    ctx.restore();
  }
}
