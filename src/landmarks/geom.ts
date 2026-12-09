import * as THREE from 'three';
import type { BuildingDef, ColliderBox, TerrainQuery } from '../types';

export interface BuildingOBB {
  cx: number;
  cz: number;
  length: number; // local X span
  width: number;  // local Z span
  rotY: number;   // Three.js Y rotation
  minY: number;
  maxY: number;
  midY: number;
}

export interface GlowTarget {
  material: THREE.MeshStandardMaterial;
  dayEmissive: number;
  nightEmissive: number;
  pulseSpeed?: number;
  pulsePhase?: number;
  pulseMin?: number;
}

export interface WaterTarget {
  material: THREE.MeshStandardMaterial;
  texture: THREE.CanvasTexture;
  speedX: number;
  speedY: number;
  baseEmissive: number;
  nightEmissive: number;
}

export interface FacadeMount {
  x: number;
  z: number;
  nx: number; // outward unit normal X
  nz: number; // outward unit normal Z
  rotY: number; // Three.js Y rotation where local +Z points along outward normal
  edgeLen: number;
}

export function cleanPoly(poly: [number, number][], minDist = 0.14): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    if (out.length === 0) {
      out.push([p[0], p[1]]);
    } else {
      const prev = out[out.length - 1];
      if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) >= minDist) {
        out.push([p[0], p[1]]);
      }
    }
  }
  while (
    out.length > 3 &&
    Math.hypot(
      out[out.length - 1][0] - out[0][0],
      out[out.length - 1][1] - out[0][1]
    ) < minDist
  ) {
    out.pop();
  }
  return out;
}

/** Signed area in XZ plane: >0 means outward normal for edge (dx,dz) is (+dz, -dx); <0 means (-dz, +dx). */
export function signedAreaXZ(poly: [number, number][]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[(i + 1) % poly.length];
    a += x1 * z2 - x2 * z1;
  }
  return a * 0.5;
}

export function computePolyBounds(poly: [number, number][]): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  cx: number;
  cz: number;
} {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let sx = 0;
  let sz = 0;
  for (const [x, z] of poly) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
    sx += x;
    sz += z;
  }
  const n = Math.max(1, poly.length);
  return { minX, maxX, minZ, maxZ, cx: sx / n, cz: sz / n };
}

export function sampleFootprintElevation(
  poly: [number, number][],
  cx: number,
  cz: number,
  terrain: TerrainQuery
): { minY: number; maxY: number; midY: number } {
  let minY = Infinity;
  let maxY = -Infinity;
  const centerY = terrain.getGroundHeight(cx, cz);
  minY = Math.min(minY, centerY);
  maxY = Math.max(maxY, centerY);

  for (let i = 0; i < poly.length; i++) {
    const [x, z] = poly[i];
    const h = terrain.getGroundHeight(x, z);
    if (h < minY) minY = h;
    if (h > maxY) maxY = h;
    const [nx, nz] = poly[(i + 1) % poly.length];
    const mh = terrain.getGroundHeight((x + nx) * 0.5, (z + nz) * 0.5);
    if (mh < minY) minY = mh;
    if (mh > maxY) maxY = mh;
  }

  return { minY, maxY, midY: (minY + maxY) * 0.5 };
}

export function computePolyOBB(
  poly: [number, number][],
  terrain: TerrainQuery,
  frontTargetX?: number,
  frontTargetZ?: number
): BuildingOBB {
  const pts = cleanPoly(poly);
  const bounds = computePolyBounds(pts);
  let bestLen = 0;
  let bestAng = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % pts.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len > bestLen) {
      bestLen = len;
      bestAng = Math.atan2(dz, dx);
    }
  }

  const ca = Math.cos(bestAng);
  const sa = Math.sin(bestAng);
  let uMin = Infinity;
  let uMax = -Infinity;
  let vMin = Infinity;
  let vMax = -Infinity;
  for (const [x, z] of pts) {
    const dx = x - bounds.cx;
    const dz = z - bounds.cz;
    const u = dx * ca + dz * sa;
    const v = -dx * sa + dz * ca;
    if (u < uMin) uMin = u;
    if (u > uMax) uMax = u;
    if (v < vMin) vMin = v;
    if (v > vMax) vMax = v;
  }

  const uMid = (uMin + uMax) * 0.5;
  const vMid = (vMin + vMax) * 0.5;
  const cx = bounds.cx + uMid * ca - vMid * sa;
  const cz = bounds.cz + uMid * sa + vMid * ca;

  let rotY = -bestAng;
  if (frontTargetX !== undefined && frontTargetZ !== undefined) {
    const toX = frontTargetX - cx;
    const toZ = frontTargetZ - cz;
    const fwdX = Math.sin(rotY);
    const fwdZ = Math.cos(rotY);
    if (toX * fwdX + toZ * fwdZ < 0) {
      rotY += Math.PI;
    }
  }

  const { minY, maxY, midY } = sampleFootprintElevation(pts, cx, cz, terrain);
  return {
    cx,
    cz,
    length: Math.max(4, uMax - uMin),
    width: Math.max(4, vMax - vMin),
    rotY,
    minY,
    maxY,
    midY,
  };
}

export function computeBuildingOBB(
  b: BuildingDef,
  terrain: TerrainQuery,
  frontTargetX?: number,
  frontTargetZ?: number
): BuildingOBB {
  return computePolyOBB(b.poly, terrain, frontTargetX, frontTargetZ);
}

export function localToWorldXZ(
  cx: number,
  cz: number,
  rotY: number,
  lx: number,
  lz: number
): [number, number] {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  return [cx + lx * c + lz * s, cz - lx * s + lz * c];
}

export function pointInPoly(x: number, z: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    const intersect =
      zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function pointInPolyWithHoles(
  x: number,
  z: number,
  poly: [number, number][],
  holes?: [number, number][][]
): boolean {
  if (!pointInPoly(x, z, poly)) return false;
  if (holes) {
    for (const h of holes) {
      if (pointInPoly(x, z, h)) return false;
    }
  }
  return true;
}

export function distToPolyEdges(x: number, z: number, poly: [number, number][]): number {
  let bestSq = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i];
    const [bx, bz] = poly[(i + 1) % poly.length];
    const dx = bx - ax;
    const dz = bz - az;
    const l2 = dx * dx + dz * dz;
    const t = l2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    const px = ax + t * dx;
    const pz = az + t * dz;
    const d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (d2 < bestSq) bestSq = d2;
  }
  return Math.sqrt(bestSq);
}

/**
 * Miter-clamped outward/inward polygon offset in XZ plane.
 * Positive `offset` expands outward; negative `offset` shrinks inward.
 */
export function offsetPoly(poly: [number, number][], offset: number): [number, number][] {
  const pts = cleanPoly(poly, 0.25);
  const n = pts.length;
  if (n < 3 || Math.abs(offset) < 1e-4) return pts;

  const sign = signedAreaXZ(pts) >= 0 ? 1 : -1;
  const edgeNormals: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % n];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.max(1e-6, Math.hypot(dx, dz));
    edgeNormals.push([(sign * dz) / len, (-sign * dx) / len]);
  }

  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const nPrev = edgeNormals[(i - 1 + n) % n];
    const nCurr = edgeNormals[i];
    let mx = nPrev[0] + nCurr[0];
    let mz = nPrev[1] + nCurr[1];
    const mLen = Math.hypot(mx, mz);
    if (mLen < 1e-4) {
      mx = nCurr[0];
      mz = nCurr[1];
    } else {
      mx /= mLen;
      mz /= mLen;
    }
    const dot = Math.max(0.55, mx * nCurr[0] + mz * nCurr[1]);
    const miter = Math.min(1.65, 1 / dot);
    out.push([pts[i][0] + mx * offset * miter, pts[i][1] + mz * offset * miter]);
  }
  return out;
}

/**
 * Builds a properly wound THREE.Shape in (x, -z) coordinates so rotating by -PI/2 around X
 * maps (sx, sy, sz) -> (x, sz, z) with outward-facing normals.
 */
export function buildPolygonShape(
  poly: [number, number][],
  holes?: [number, number][][]
): THREE.Shape {
  const pts = cleanPoly(poly);
  const vecs = pts.map(([x, z]) => new THREE.Vector2(x, -z));
  // Outer contour must be CCW in 2D shape coordinates
  if (THREE.ShapeUtils.isClockWise(vecs)) {
    vecs.reverse();
  }
  const shape = new THREE.Shape(vecs);

  if (holes && holes.length > 0) {
    for (const h of holes) {
      const hClean = cleanPoly(h);
      if (hClean.length < 3) continue;
      const hVecs = hClean.map(([x, z]) => new THREE.Vector2(x, -z));
      // Holes must be CW in 2D shape coordinates
      if (!THREE.ShapeUtils.isClockWise(hVecs)) {
        hVecs.reverse();
      }
      shape.holes.push(new THREE.Path(hVecs));
    }
  }
  return shape;
}

export function createExtrudedPolygonGeo(
  poly: [number, number][],
  holes: [number, number][][] | undefined,
  yBottom: number,
  yTop: number
): THREE.BufferGeometry {
  const height = Math.max(0.05, yTop - yBottom);
  const shape = buildPolygonShape(poly, holes);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, yBottom, 0);
  geo.computeVertexNormals();
  return geo;
}

export function createFlatPolygonGeo(
  poly: [number, number][],
  holes: [number, number][][] | undefined,
  y: number,
  uvScale = 0.08
): THREE.BufferGeometry {
  const shape = buildPolygonShape(poly, holes);
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, y, 0);

  // Set clean planar world-space UVs so water/turf textures map without distortion
  const pos = geo.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) * uvScale;
    uv[i * 2 + 1] = pos.getZ(i) * uvScale;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

export function addExtrudedPoly(
  parent: THREE.Object3D,
  poly: [number, number][],
  holes: [number, number][][] | undefined,
  yBottom: number,
  yTop: number,
  mat: THREE.Material,
  castShadow = true,
  receiveShadow = true
): THREE.Mesh {
  const geo = createExtrudedPolygonGeo(poly, holes, yBottom, yTop);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

export function addFlatPoly(
  parent: THREE.Object3D,
  poly: [number, number][],
  holes: [number, number][][] | undefined,
  y: number,
  mat: THREE.Material,
  uvScale = 0.08,
  receiveShadow = true
): THREE.Mesh {
  const geo = createFlatPolygonGeo(poly, holes, y, uvScale);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

/**
 * Builds a single merged architectural perimeter rim/ledge/fascia/parapet around every edge
 * of an OSM polygon in 1 draw call. Never self-intersects even on complex concave footprints!
 */
export function addPerimeterTrim(
  parent: THREE.Object3D,
  poly: [number, number][],
  yBottom: number,
  yTop: number,
  outDepth: number,
  inDepth: number,
  mat: THREE.Material,
  castShadow = true,
  receiveShadow = true
): THREE.Mesh | null {
  const pts = cleanPoly(poly, 0.2);
  const n = pts.length;
  if (n < 3 || yTop <= yBottom) return null;

  const sign = signedAreaXZ(pts) >= 0 ? 1 : -1;
  const edgeNormals: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % n];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.max(1e-6, Math.hypot(dx, dz));
    edgeNormals.push([(sign * dz) / len, (-sign * dx) / len]);
  }

  // Compute miter-clamped outer and inner ring vertices
  const outerRing: [number, number][] = [];
  const innerRing: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const nPrev = edgeNormals[(i - 1 + n) % n];
    const nCurr = edgeNormals[i];
    let mx = nPrev[0] + nCurr[0];
    let mz = nPrev[1] + nCurr[1];
    const mLen = Math.hypot(mx, mz);
    if (mLen < 1e-4) {
      mx = nCurr[0];
      mz = nCurr[1];
    } else {
      mx /= mLen;
      mz /= mLen;
    }
    const dot = Math.max(0.55, mx * nCurr[0] + mz * nCurr[1]);
    const miter = Math.min(1.55, 1 / dot);
    outerRing.push([pts[i][0] + mx * outDepth * miter, pts[i][1] + mz * outDepth * miter]);
    innerRing.push([pts[i][0] - mx * inDepth * miter, pts[i][1] - mz * inDepth * miter]);
  }

  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  const pushQuad = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    nx: number,
    ny: number,
    nz: number
  ) => {
    const base = positions.length / 3;
    positions.push(
      p0[0], p0[1], p0[2],
      p1[0], p1[1], p1[2],
      p2[0], p2[1], p2[2],
      p3[0], p3[1], p3[2]
    );
    normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const o0 = outerRing[i];
    const o1 = outerRing[j];
    const i0 = innerRing[i];
    const i1 = innerRing[j];
    const [enx, enz] = edgeNormals[i];

    // Check cross order so front faces point outward (+Y top, -Y bottom, +normal outer)
    // Edge direction is from i -> j. Outward normal is (enx, 0, enz).
    // If sign > 0, (i->j) x (+Y) = (-dz, 0, dx) = -outward, so (o0->o1) goes CW around top.
    if (sign > 0) {
      // Top (+Y)
      pushQuad([i0[0], yTop, i0[1]], [i1[0], yTop, i1[1]], [o1[0], yTop, o1[1]], [o0[0], yTop, o0[1]], 0, 1, 0);
      // Bottom (-Y)
      pushQuad([o0[0], yBottom, o0[1]], [o1[0], yBottom, o1[1]], [i1[0], yBottom, i1[1]], [i0[0], yBottom, i0[1]], 0, -1, 0);
      // Outer vertical face
      pushQuad([o0[0], yBottom, o0[1]], [o0[0], yTop, o0[1]], [o1[0], yTop, o1[1]], [o1[0], yBottom, o1[1]], enx, 0, enz);
      // Inner vertical face
      pushQuad([i1[0], yBottom, i1[1]], [i1[0], yTop, i1[1]], [i0[0], yTop, i0[1]], [i0[0], yBottom, i0[1]], -enx, 0, -enz);
    } else {
      // Top (+Y)
      pushQuad([o0[0], yTop, o0[1]], [o1[0], yTop, o1[1]], [i1[0], yTop, i1[1]], [i0[0], yTop, i0[1]], 0, 1, 0);
      // Bottom (-Y)
      pushQuad([i0[0], yBottom, i0[1]], [i1[0], yBottom, i1[1]], [o1[0], yBottom, o1[1]], [o0[0], yBottom, o0[1]], 0, -1, 0);
      // Outer vertical face
      pushQuad([o1[0], yBottom, o1[1]], [o1[0], yTop, o1[1]], [o0[0], yTop, o0[1]], [o0[0], yBottom, o0[1]], enx, 0, enz);
      // Inner vertical face
      pushQuad([i0[0], yBottom, i0[1]], [i0[0], yTop, i0[1]], [i1[0], yTop, i1[1]], [i1[0], yBottom, i1[1]], -enx, 0, -enz);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

/**
 * Places an InstancedMesh of vertical architectural elements (mullions, brutalist fins,
 * timber/aluminum veil louvres, pilotis columns) cleanly hugging every edge of `poly`.
 */
export function addPerimeterInstances(
  parent: THREE.Object3D,
  poly: [number, number][],
  spacing: number,
  geo: THREE.BufferGeometry,
  yMid: number,
  outOffset: number,
  mat: THREE.Material,
  opts?: {
    minEdgeLen?: number;
    twistY?: number;
    castShadow?: boolean;
    receiveShadow?: boolean;
    normalFilter?: (nx: number, nz: number, mx: number, mz: number) => boolean;
  }
): THREE.InstancedMesh | null {
  const pts = cleanPoly(poly, 0.2);
  const n = pts.length;
  if (n < 3) return null;

  const sign = signedAreaXZ(pts) >= 0 ? 1 : -1;
  const minEdgeLen = opts?.minEdgeLen ?? 1.8;
  const twistY = opts?.twistY ?? 0;

  const transforms: { x: number; z: number; rotY: number }[] = [];
  for (let i = 0; i < n; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % n];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < minEdgeLen) continue;

    const nx = (sign * dz) / len;
    const nz = (-sign * dx) / len;
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    if (opts?.normalFilter && !opts.normalFilter(nx, nz, mx, mz)) continue;

    const rotY = Math.atan2(nx, nz) + twistY;
    const count = Math.max(1, Math.floor(len / spacing));
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count;
      const px = x1 + dx * t + nx * outOffset;
      const pz = z1 + dz * t + nz * outOffset;
      transforms.push({ x: px, z: pz, rotY });
    }
  }

  if (transforms.length === 0) return null;

  const inst = new THREE.InstancedMesh(geo, mat, transforms.length);
  inst.castShadow = opts?.castShadow ?? false;
  inst.receiveShadow = opts?.receiveShadow ?? true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < transforms.length; i++) {
    const tr = transforms[i];
    dummy.position.set(tr.x, yMid, tr.z);
    dummy.rotation.set(0, tr.rotY, 0);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  parent.add(inst);
  return inst;
}

/**
 * Places crisp dark photovoltaic solar panel rows on a building roof, strictly clipped inside
 * the real OSM polygon `poly` (with `margin` inset from edges) and aligned to the OBB!
 */
export function addRoofSolarGrid(
  parent: THREE.Object3D,
  poly: [number, number][],
  holes: [number, number][][] | undefined,
  obb: BuildingOBB,
  roofY: number,
  matPanel: THREE.Material,
  opts?: {
    panelW?: number;
    panelD?: number;
    gapX?: number;
    gapZ?: number;
    margin?: number;
    tiltX?: number;
    localFilter?: (lx: number, lz: number, wx: number, wz: number) => boolean;
  }
): THREE.InstancedMesh | null {
  const pw = opts?.panelW ?? 4.6;
  const pd = opts?.panelD ?? 2.3;
  const gx = opts?.gapX ?? 0.7;
  const gz = opts?.gapZ ?? 1.1;
  const margin = opts?.margin ?? 2.6;
  const tiltX = opts?.tiltX ?? 0.08;

  const stepX = pw + gx;
  const stepZ = pd + gz;
  const halfL = obb.length * 0.5;
  const halfW = obb.width * 0.5;

  const placements: [number, number][] = [];
  for (let lx = -halfL + margin; lx <= halfL - margin; lx += stepX) {
    for (let lz = -halfW + margin; lz <= halfW - margin; lz += stepZ) {
      const [wx, wz] = localToWorldXZ(obb.cx, obb.cz, obb.rotY, lx, lz);
      if (opts?.localFilter && !opts.localFilter(lx, lz, wx, wz)) continue;
      if (!pointInPolyWithHoles(wx, wz, poly, holes)) continue;
      if (distToPolyEdges(wx, wz, poly) < Math.max(margin * 0.65, Math.max(pw, pd) * 0.45)) continue;
      placements.push([wx, wz]);
    }
  }

  if (placements.length === 0) return null;

  const geo = new THREE.BoxGeometry(pw, 0.14, pd);
  const inst = new THREE.InstancedMesh(geo, matPanel, placements.length);
  inst.castShadow = false;
  inst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  for (let i = 0; i < placements.length; i++) {
    dummy.position.set(placements[i][0], roofY + 0.18, placements[i][1]);
    dummy.rotation.set(tiltX, obb.rotY, 0);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  parent.add(inst);
  return inst;
}

/**
 * Finds the best straight facade edge of `poly` facing `(targetX, targetZ)` so architectural
 * fascia signage mounts FLUSH against the exact real OSM building wall!
 */
export function findEdgeFacingPoint(
  poly: [number, number][],
  targetX: number,
  targetZ: number,
  minEdgeLen = 8
): FacadeMount {
  const pts = cleanPoly(poly, 0.2);
  const n = pts.length;
  const sign = signedAreaXZ(pts) >= 0 ? 1 : -1;

  let bestScore = -Infinity;
  let best: FacadeMount | null = null;

  for (let i = 0; i < n; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % n];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < minEdgeLen) continue;

    const nx = (sign * dz) / len;
    const nz = (-sign * dx) / len;
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;

    const tx = targetX - mx;
    const tz = targetZ - mz;
    const dist = Math.max(1, Math.hypot(tx, tz));
    const facing = (nx * tx + nz * tz) / dist;
    if (facing <= 0.1) continue;

    // Prefer strongly facing, closer, reasonably wide facade walls
    const score = facing * 40 + Math.min(len, 35) * 0.8 - dist * 0.08;
    if (score > bestScore) {
      bestScore = score;
      best = {
        x: mx,
        z: mz,
        nx,
        nz,
        rotY: Math.atan2(nx, nz),
        edgeLen: len,
      };
    }
  }

  if (best) return best;

  // Fallback: pick edge closest to target
  let minD = Infinity;
  let fallback: FacadeMount = { x: pts[0][0], z: pts[0][1], nx: 0, nz: 1, rotY: 0, edgeLen: 12 };
  for (let i = 0; i < n; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % n];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.max(0.1, Math.hypot(dx, dz));
    const nx = (sign * dz) / len;
    const nz = (-sign * dx) / len;
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    const d = Math.hypot(targetX - mx, targetZ - mz);
    if (len >= 5 && d < minD) {
      minD = d;
      fallback = { x: mx, z: mz, nx, nz, rotY: Math.atan2(nx, nz), edgeLen: len };
    }
  }
  return fallback;
}

export function makePolygonCollider(
  id: string,
  poly: [number, number][],
  minY: number,
  maxY: number,
  opts?: { isRoof?: boolean; isClimbable?: boolean }
): ColliderBox {
  const pts = cleanPoly(poly, 0.2);
  const { minX, maxX, minZ, maxZ } = computePolyBounds(pts);
  return {
    id,
    minX,
    maxX,
    minY,
    maxY,
    minZ,
    maxZ,
    poly: pts,
    isRoof: opts?.isRoof,
    isClimbable: opts?.isClimbable,
  };
}

export function makeRotatedBoxCollider(
  id: string,
  cx: number,
  cz: number,
  rotY: number,
  localCx: number,
  localCz: number,
  sizeX: number,
  sizeZ: number,
  minY: number,
  maxY: number,
  opts?: { isRoof?: boolean; isClimbable?: boolean }
): ColliderBox {
  const hx = sizeX * 0.5;
  const hz = sizeZ * 0.5;
  const corners: [number, number][] = [
    localToWorldXZ(cx, cz, rotY, localCx - hx, localCz - hz),
    localToWorldXZ(cx, cz, rotY, localCx + hx, localCz - hz),
    localToWorldXZ(cx, cz, rotY, localCx + hx, localCz + hz),
    localToWorldXZ(cx, cz, rotY, localCx - hx, localCz + hz),
  ];
  const { minX, maxX, minZ, maxZ } = computePolyBounds(corners);
  return {
    id,
    minX,
    maxX,
    minY,
    maxY,
    minZ,
    maxZ,
    poly: corners,
    isRoof: opts?.isRoof,
    isClimbable: opts?.isClimbable,
  };
}

export function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = true,
  receiveShadow = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

/**
 * High-res crisp architectural signboard canvas texture (default 1024x256, anisotropy = 8).
 */
export function createSignTexture(
  title: string,
  subtitle: string | undefined,
  opts: {
    bg: string;
    fg: string;
    accent?: string;
    accentSide?: 'left' | 'bottom' | 'top';
    width?: number;
    height?: number;
    titleSize?: number;
  }
): THREE.CanvasTexture {
  const w = opts.width ?? 1024;
  const h = opts.height ?? 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = opts.bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle top sheen gradient for architectural brushed finish
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(255,255,255,0.06)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.08)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  if (opts.accent) {
    ctx.fillStyle = opts.accent;
    if (opts.accentSide === 'left') {
      ctx.fillRect(0, 0, Math.round(w * 0.04), h);
    } else if (opts.accentSide === 'top') {
      ctx.fillRect(0, 0, w, Math.round(h * 0.1));
    } else {
      ctx.fillRect(0, Math.round(h * 0.88), w, Math.round(h * 0.12));
    }
  }

  // Crisp hairline architectural border
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = Math.max(2, Math.round(h * 0.014));
  ctx.strokeRect(4, 4, w - 8, h - 8);

  ctx.fillStyle = opts.fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const tSize = opts.titleSize ?? (subtitle ? Math.round(h * 0.34) : Math.round(h * 0.42));
  ctx.font = `800 ${tSize}px "Inter", "Helvetica Neue", Arial, sans-serif`;
  ctx.fillText(title, w * 0.5, subtitle ? h * 0.4 : h * 0.5, w * 0.86);

  if (subtitle) {
    ctx.globalAlpha = 0.86;
    ctx.font = `600 ${Math.round(h * 0.16)}px "Inter", "Helvetica Neue", Arial, sans-serif`;
    ctx.fillText(subtitle, w * 0.5, h * 0.72, w * 0.84);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/**
 * Smooth high-res 512x512 aquatic caustic shimmer texture (anisotropy = 8, zero jagged pixel lines).
 */
export function createWaterRippleTexture(
  baseHex: string,
  highlightHex: string
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Soft tileable radial caustic glow spots (wrapped across tile boundaries!)
  for (let i = 0; i < 64; i++) {
    const cx = ((i * 89 + 37) % size);
    const cy = ((i * 151 + 19) % size);
    const r = 28 + (i % 5) * 12;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const px = cx + ox;
        const py = cy + oy;
        if (px < -r || px > size + r || py < -r || py > size + r) continue;
        const grad = ctx.createRadialGradient(px, py, 2, px, py, r);
        grad.addColorStop(0, `${highlightHex}2e`);
        grad.addColorStop(0.55, `${highlightHex}14`);
        grad.addColorStop(1, `${highlightHex}00`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Subtle smooth water ripples
  ctx.strokeStyle = highlightHex;
  ctx.lineWidth = 1.6;
  for (let y = 0; y < size; y += 32) {
    ctx.globalAlpha = 0.12;
    ctx.beginPath();
    for (let x = 0; x <= size; x += 8) {
      const wy = y + Math.sin((x / size) * Math.PI * 4 + (y / size) * Math.PI * 2) * 6;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/**
 * Mounts a crisp architectural signboard flush on a real OSM facade edge.
 */
export function mountFacadeSign(
  parent: THREE.Object3D,
  mount: FacadeMount,
  yCenter: number,
  width: number,
  height: number,
  outOffset: number,
  mat: THREE.Material
): THREE.Mesh {
  const actualW = Math.min(width, Math.max(5.5, mount.edgeLen * 0.78));
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(actualW, height, 0.28), mat);
  mesh.position.set(
    mount.x + mount.nx * outOffset,
    yCenter,
    mount.z + mount.nz * outOffset
  );
  mesh.rotation.y = mount.rotY;
  parent.add(mesh);
  return mesh;
}

/**
 * Keeps the part of `poly` on the side of the line through (px, pz) where
 * (p - p0) · (nx, nz) >= 0 (Sutherland–Hodgman against a single half-plane).
 */
export function clipPolyHalfPlane(
  poly: [number, number][],
  px: number,
  pz: number,
  nx: number,
  nz: number
): [number, number][] {
  const out: [number, number][] = [];
  const n = poly.length;
  const side = (p: [number, number]): number => (p[0] - px) * nx + (p[1] - pz) * nz;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const sa = side(a);
    const sb = side(b);
    if (sa >= 0) out.push(a);
    if ((sa >= 0) !== (sb >= 0)) {
      const t = sa / (sa - sb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

export interface FacadeSpec {
  /** Bay width (m) and floor height (m) represented by one texture tile. */
  bayW: number;
  floorH: number;
  wall: string;
  glass: string;
  /** Window opening as fractions of the tile, measured from the bottom-left. */
  winX0: number;
  winX1: number;
  winY0: number;
  winY1: number;
  /** Mullion colour & count of vertical glazing divisions inside the opening. */
  frame?: string;
  mullions?: number;
  /** Optional thin horizontal band (e.g. slab edge line) at the bottom of each tile. */
  band?: string;
  bandFrac?: number;
  /** Speckle strength for stone/granite cladding (0 = smooth paint). */
  speckle?: number;
  /** Panel joint lines on the wall (e.g. stone or metal cladding grid), per tile. */
  joints?: string;
  /** Night window glow colour. */
  glow?: string;
  /** Number of vertical flutes (shaded ribs) drawn across the wall per tile. */
  flutes?: number;
  /** Horizontal sun-shading louvre blades drawn across the upper part of the opening. */
  louvres?: number;
  louvreColor?: string;
}

/**
 * Builds a tiling facade material (wall + punched/strip windows) for walls built with
 * addFacadeWalls (UVs in metres: U along the wall, V = height above the wall base).
 * One texture tile = one structural bay x one storey. Roughness/metalness/emissive masks
 * make only the glass reflect and glow at night (drive emissiveIntensity via a GlowTarget).
 */
export function createFacadeMaterial(spec: FacadeSpec): THREE.MeshStandardMaterial {
  const S = 256;
  const mk = (): [HTMLCanvasElement, CanvasRenderingContext2D] => {
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    return [c, c.getContext('2d')!];
  };
  const [cCol, col] = mk();
  const [cPbr, pbr] = mk();
  const [cEm, em] = mk();

  // Canvas y grows downward; tile v=0 (bottom of storey) is the canvas bottom row.
  const wx0 = Math.round(spec.winX0 * S);
  const wx1 = Math.round(spec.winX1 * S);
  const wy0 = Math.round((1 - spec.winY1) * S);
  const wy1 = Math.round((1 - spec.winY0) * S);

  col.fillStyle = spec.wall;
  col.fillRect(0, 0, S, S);
  if (spec.speckle && spec.speckle > 0) {
    let seed = 1337;
    const rnd = (): number => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 2600; i++) {
      const v = rnd() < 0.5 ? 0 : 255;
      col.fillStyle = `rgba(${v},${v},${v},${spec.speckle * rnd()})`;
      col.fillRect(Math.floor(rnd() * S), Math.floor(rnd() * S), 2, 2);
    }
  }
  if (spec.flutes && spec.flutes > 0) {
    const fw = S / spec.flutes;
    for (let k = 0; k < spec.flutes; k++) {
      const gx = col.createLinearGradient(k * fw, 0, (k + 1) * fw, 0);
      gx.addColorStop(0, 'rgba(0,0,0,0.13)');
      gx.addColorStop(0.45, 'rgba(255,255,255,0.10)');
      gx.addColorStop(1, 'rgba(0,0,0,0.13)');
      col.fillStyle = gx;
      col.fillRect(k * fw, 0, fw, S);
    }
  }
  if (spec.joints) {
    col.strokeStyle = spec.joints;
    col.lineWidth = 2;
    col.strokeRect(1, 1, S - 2, S - 2);
    col.beginPath();
    col.moveTo(0, S * 0.5);
    col.lineTo(S, S * 0.5);
    col.stroke();
  }
  if (spec.band) {
    const bh = Math.max(2, Math.round((spec.bandFrac ?? 0.06) * S));
    col.fillStyle = spec.band;
    col.fillRect(0, S - bh, S, bh);
  }
  const hasWin = wx1 > wx0 && wy1 > wy0;
  if (hasWin) {
    // Shadowed reveal around the opening, then the glass
    col.fillStyle = 'rgba(0,0,0,0.28)';
    col.fillRect(wx0 - 3, wy0 - 4, wx1 - wx0 + 6, wy1 - wy0 + 6);
    col.fillStyle = spec.glass;
    col.fillRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
    // Subtle sky reflection gradient on glass
    const g = col.createLinearGradient(0, wy0, 0, wy1);
    g.addColorStop(0, 'rgba(255,255,255,0.16)');
    g.addColorStop(1, 'rgba(255,255,255,0.0)');
    col.fillStyle = g;
    col.fillRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
    const m = spec.mullions ?? 0;
    if (spec.frame) {
      col.fillStyle = spec.frame;
      col.fillRect(wx0, wy0, wx1 - wx0, 3);
      col.fillRect(wx0, wy1 - 3, wx1 - wx0, 3);
      for (let k = 0; k <= m + 1; k++) {
        const x = wx0 + ((wx1 - wx0) * k) / (m + 1);
        col.fillRect(Math.round(x) - 1, wy0, 3, wy1 - wy0);
      }
    }
    if (spec.louvres && spec.louvres > 0) {
      col.fillStyle = spec.louvreColor ?? '#d8dcdf';
      const lh = (wy1 - wy0) * 0.45;
      for (let k = 0; k < spec.louvres; k++) {
        const y = wy0 - 6 + (lh * k) / spec.louvres;
        col.fillRect(wx0 - 6, Math.round(y), wx1 - wx0 + 12, 5);
        col.fillStyle = 'rgba(0,0,0,0.25)';
        col.fillRect(wx0 - 6, Math.round(y) + 5, wx1 - wx0 + 12, 2);
        col.fillStyle = spec.louvreColor ?? '#d8dcdf';
      }
    }
  }

  // PBR mask: G = roughness, B = metalness
  pbr.fillStyle = 'rgb(0,220,8)';
  pbr.fillRect(0, 0, S, S);
  pbr.fillStyle = 'rgb(0,70,45)';
  if (hasWin) pbr.fillRect(wx0, wy0, wx1 - wx0, wy1 - wy0);

  // Emissive mask: windows only
  em.fillStyle = '#000';
  em.fillRect(0, 0, S, S);
  em.fillStyle = spec.glow ?? '#ffd590';
  if (hasWin) em.fillRect(wx0 + 2, wy0 + 2, wx1 - wx0 - 4, wy1 - wy0 - 4);

  const mkTex = (c: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / spec.bayW, 1 / spec.floorH);
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const mapTex = mkTex(cCol, true);
  const pbrTex = mkTex(cPbr, false);
  const emTex = mkTex(cEm, true);
  return new THREE.MeshStandardMaterial({
    map: mapTex,
    roughnessMap: pbrTex,
    metalnessMap: pbrTex,
    roughness: 1,
    metalness: 1,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: emTex,
    emissiveIntensity: 0.0,
  });
}

/**
 * Vertical perimeter walls only (no caps) for an OSM polygon, with UVs in metres:
 * U runs along each edge (snapped so every edge holds a whole number of `bayW` bays) and
 * V = height above yBottom. Pair with createFacadeMaterial + a roof slab. One draw call.
 */
export function addFacadeWalls(
  parent: THREE.Object3D,
  poly: [number, number][],
  yBottom: number,
  yTop: number,
  mat: THREE.Material,
  bayW: number,
  castShadow = true,
  receiveShadow = true,
  edgeFilter?: (nx: number, nz: number, mx: number, mz: number, len: number) => boolean
): THREE.Mesh | null {
  const pts = cleanPoly(poly, 0.2);
  const n = pts.length;
  if (n < 3 || yTop <= yBottom) return null;
  const sign = signedAreaXZ(pts) >= 0 ? 1 : -1;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const h = yTop - yBottom;
  for (let i = 0; i < n; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % n];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 1e-3) continue;
    const nx = (sign * dz) / len;
    const nz = (-sign * dx) / len;
    if (edgeFilter && !edgeFilter(nx, nz, (x1 + x2) * 0.5, (z1 + z2) * 0.5, len)) continue;
    const bays = Math.max(1, Math.round(len / bayW));
    const u1 = bays * bayW;
    const base = pos.length / 3;
    pos.push(x1, yBottom, z1, x2, yBottom, z2, x2, yTop, z2, x1, yTop, z1);
    for (let k = 0; k < 4; k++) nor.push(nx, 0, nz);
    uv.push(0, 0, u1, 0, u1, h, 0, h);
    // Winding so the face points along the outward normal
    const ex = dx / len;
    const ez = dz / len;
    // Triangle (p0, p1, p2) has normal ∝ (-ez, 0, ex); keep that order if it faces outward
    if (-ez * nx + ex * nz > 0) {
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    } else {
      idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

/**
 * Transparent canvas texture with spaced-out building lettering (e.g. "UNIVERSITY HALL"
 * pin-mounted letters). Use on a plane with `transparent: true` / `alphaTest`.
 */
export function createLetteringTexture(
  text: string,
  color: string,
  opts?: { width?: number; height?: number; weight?: number; spacing?: number; font?: string }
): THREE.CanvasTexture {
  const w = opts?.width ?? 1024;
  const h = opts?.height ?? 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  const size = Math.round(h * 0.78);
  ctx.font = `${opts?.weight ?? 700} ${size}px ${opts?.font ?? '"Inter", "Helvetica Neue", Arial, sans-serif'}`;
  const spacing = (opts?.spacing ?? 0.25) * size;
  const chars = [...text];
  const widths = chars.map((c) => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
  const scale = Math.min(1, (w * 0.98) / total);
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.scale(scale, 1);
  let x = -total * 0.5;
  chars.forEach((c, i) => {
    ctx.fillText(c, x + widths[i] * 0.5, 0);
    x += widths[i] + spacing;
  });
  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** World-space rectangle polygon from an OBB-local centre/size (local X = along rotY frame). */
export function rectPoly(
  cx: number,
  cz: number,
  rotY: number,
  lx: number,
  lz: number,
  sizeX: number,
  sizeZ: number
): [number, number][] {
  const hx = sizeX * 0.5;
  const hz = sizeZ * 0.5;
  return [
    localToWorldXZ(cx, cz, rotY, lx - hx, lz - hz),
    localToWorldXZ(cx, cz, rotY, lx + hx, lz - hz),
    localToWorldXZ(cx, cz, rotY, lx + hx, lz + hz),
    localToWorldXZ(cx, cz, rotY, lx - hx, lz + hz),
  ];
}

/** Clips a (possibly concave) polygon to a convex polygon (e.g. a rectangle from rectPoly). */
export function clipPolyToConvex(
  poly: [number, number][],
  convex: [number, number][]
): [number, number][] {
  const sign = signedAreaXZ(convex) >= 0 ? 1 : -1;
  let out = poly;
  for (let i = 0; i < convex.length && out.length >= 3; i++) {
    const [x1, z1] = convex[i];
    const [x2, z2] = convex[(i + 1) % convex.length];
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 1e-6) continue;
    // Inward normal = -outward
    const nx = (-sign * (z2 - z1)) / len;
    const nz = (sign * (x2 - x1)) / len;
    out = clipPolyHalfPlane(out, x1, z1, nx, nz);
  }
  return out;
}
