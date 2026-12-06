import * as THREE from 'three';
import type {
  BuildingDef,
  ColliderBox,
  LandmarkBuildResult,
  TerrainQuery,
  WorldData,
} from '../types';

// ---------------------------------------------------------------------------
// Internal geometry, OBB, signage, water, and collider helpers
// ---------------------------------------------------------------------------

interface BuildingOBB {
  cx: number;
  cz: number;
  length: number;
  width: number;
  rotY: number;
  minY: number;
  maxY: number;
  midY: number;
}

interface GlowTarget {
  material: THREE.MeshStandardMaterial;
  dayEmissive: number;
  nightEmissive: number;
  pulseSpeed?: number;
  pulsePhase?: number;
  pulseMin?: number;
}

interface WaterTarget {
  material: THREE.MeshStandardMaterial;
  texture: THREE.CanvasTexture;
  speedX: number;
  speedY: number;
  baseEmissive: number;
  nightEmissive: number;
}

function sampleFootprintElevation(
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

function computeBuildingOBB(
  b: BuildingDef,
  terrain: TerrainQuery,
  frontTargetX?: number,
  frontTargetZ?: number
): BuildingOBB {
  const poly = b.poly;
  let bestLen = 0;
  let bestAng = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[(i + 1) % poly.length];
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
  for (const [x, z] of poly) {
    const dx = x - b.cx;
    const dz = z - b.cz;
    const u = dx * ca + dz * sa;
    const v = -dx * sa + dz * ca;
    if (u < uMin) uMin = u;
    if (u > uMax) uMax = u;
    if (v < vMin) vMin = v;
    if (v > vMax) vMax = v;
  }

  const uMid = (uMin + uMax) * 0.5;
  const vMid = (vMin + vMax) * 0.5;
  const cx = b.cx + uMid * ca - vMid * sa;
  const cz = b.cz + uMid * sa + vMid * ca;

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

  const { minY, maxY, midY } = sampleFootprintElevation(poly, cx, cz, terrain);

  return {
    cx,
    cz,
    length: Math.max(12, uMax - uMin),
    width: Math.max(12, vMax - vMin),
    rotY,
    minY,
    maxY,
    midY,
  };
}

function localToWorldXZ(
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

function makeRotatedBoxCollider(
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
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of corners) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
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

function pointInPoly(x: number, z: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function createSignTexture(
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

  if (opts.accent) {
    ctx.fillStyle = opts.accent;
    if (opts.accentSide === 'left') {
      ctx.fillRect(0, 0, Math.round(w * 0.05), h);
    } else if (opts.accentSide === 'top') {
      ctx.fillRect(0, 0, w, Math.round(h * 0.12));
    } else {
      ctx.fillRect(0, Math.round(h * 0.85), w, Math.round(h * 0.15));
    }
  }

  ctx.fillStyle = opts.fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const tSize = opts.titleSize ?? (subtitle ? Math.round(h * 0.34) : Math.round(h * 0.42));
  ctx.font = `800 ${tSize}px "Inter", "Helvetica Neue", Arial, sans-serif`;
  ctx.fillText(title, w * 0.5, subtitle ? h * 0.4 : h * 0.5, w * 0.88);

  if (subtitle) {
    ctx.globalAlpha = 0.88;
    ctx.font = `600 ${Math.round(h * 0.17)}px "Inter", "Helvetica Neue", Arial, sans-serif`;
    ctx.fillText(subtitle, w * 0.5, h * 0.72, w * 0.86);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createMrtSignTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Authentic Singapore MRT dark slate fascia + Circle Line orange/amber badge
  ctx.fillStyle = '#1b2029';
  ctx.fillRect(0, 0, w, h);

  // Bottom Circle Line orange stripe
  ctx.fillStyle = '#FA9E0D';
  ctx.fillRect(0, h - 22, w, 22);

  // Rounded pill badge for CC24
  const bx = 46;
  const by = 44;
  const bw = 246;
  const bh = 148;
  const br = 28;
  ctx.fillStyle = '#FA9E0D';
  ctx.beginPath();
  ctx.moveTo(bx + br, by);
  ctx.lineTo(bx + bw - br, by);
  ctx.quadraticCurveTo(bx + bw, by, bx + bw, by + br);
  ctx.lineTo(bx + bw, by + bh - br);
  ctx.quadraticCurveTo(bx + bw, by + bh, bx + bw - br, by + bh);
  ctx.lineTo(bx + br, by + bh);
  ctx.quadraticCurveTo(bx, by + bh, bx, by + bh - br);
  ctx.lineTo(bx, by + br);
  ctx.quadraticCurveTo(bx, by, bx + br, by);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#14171c';
  ctx.font = '900 84px "Inter", "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CC24', bx + bw * 0.5, by + bh * 0.52);

  // Station Name
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = '800 86px "Inter", "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('Kent Ridge', 330, 102);

  ctx.fillStyle = '#f8c56b';
  ctx.font = '600 36px "Inter", "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('MRT STATION · CIRCLE LINE · EXIT A', 332, 168);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createUHallEmblemTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#003D7C'; // NUS Blue
  ctx.fillRect(0, 0, w, h);

  // Bold NUS Orange vertical heraldic bands
  ctx.fillStyle = '#EF7C00';
  ctx.fillRect(0, 0, 150, h);
  ctx.fillRect(w - 64, 0, 64, h);

  // Crisp white monogram shield accent inside orange block
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 56px "Inter", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NUS', 75, h * 0.5);

  // Title text
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 76px "Inter", "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('UNIVERSITY HALL', 196, h * 0.42);

  ctx.fillStyle = '#ffd699';
  ctx.font = '600 34px "Inter", "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('NATIONAL UNIVERSITY OF SINGAPORE', 198, h * 0.72);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createWaterRippleTexture(baseHex: string, highlightHex: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = highlightHex;
  ctx.lineWidth = 2.5;
  for (let y = 0; y < size; y += 16) {
    ctx.globalAlpha = 0.25 + (y % 32 === 0 ? 0.14 : 0);
    ctx.beginPath();
    for (let x = 0; x <= size; x += 8) {
      const wy = y + Math.sin((x / size) * Math.PI * 4 + y * 0.14) * 4;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(3, 5);
  return tex;
}

/**
 * Smooth parametric curved wave roof shell for UCC (University Cultural Centre).
 */
function createWaveRoofGeometry(
  length: number,
  width: number,
  thickness: number,
  segsX = 36,
  segsZ = 14
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const waveY = (u: number, v: number): number => {
    // u in [-0.5, 0.5] along building length; v in [-0.5, 0.5] across depth
    // Sweeping iconic UCC twin-crest aluminum wave roof!
    const primaryWave = Math.sin((u + 0.5) * Math.PI * 1.65) * 4.8;
    const secondaryLift = Math.cos(v * Math.PI) * 2.8;
    const frontCantilever = v * 2.6;
    return primaryWave + secondaryLift + frontCantilever + 2.5;
  };

  const stride = segsX + 1;
  // Top surface (layer 0) and bottom surface (layer 1)
  for (let layer = 0; layer < 2; layer++) {
    const dy = layer === 0 ? thickness * 0.5 : -thickness * 0.5;
    for (let iz = 0; iz <= segsZ; iz++) {
      const v = iz / segsZ - 0.5;
      for (let ix = 0; ix <= segsX; ix++) {
        const u = ix / segsX - 0.5;
        positions.push(u * length, waveY(u, v) + dy, v * width);
        uvs.push(ix / segsX, iz / segsZ);
      }
    }
  }

  const layerOffset = (segsX + 1) * (segsZ + 1);
  // Top faces (upward normal)
  for (let iz = 0; iz < segsZ; iz++) {
    for (let ix = 0; ix < segsX; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  // Bottom faces (downward normal)
  for (let iz = 0; iz < segsZ; iz++) {
    for (let ix = 0; ix < segsX; ix++) {
      const a = layerOffset + iz * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  // Edge skirts along front/back/left/right
  for (let ix = 0; ix < segsX; ix++) {
    // Back edge (iz = 0)
    const t0 = ix;
    const t1 = ix + 1;
    const b0 = layerOffset + t0;
    const b1 = layerOffset + t1;
    indices.push(t0, t1, b0, t1, b1, b0);

    // Front edge (iz = segsZ)
    const ft0 = segsZ * stride + ix;
    const ft1 = ft0 + 1;
    const fb0 = layerOffset + ft0;
    const fb1 = layerOffset + ft1;
    indices.push(ft0, fb0, ft1, ft1, fb0, fb1);
  }
  for (let iz = 0; iz < segsZ; iz++) {
    // Left edge (ix = 0)
    const t0 = iz * stride;
    const t1 = (iz + 1) * stride;
    const b0 = layerOffset + t0;
    const b1 = layerOffset + t1;
    indices.push(t0, b0, t1, t1, b0, b1);

    // Right edge (ix = segsX)
    const rt0 = iz * stride + segsX;
    const rt1 = (iz + 1) * stride + segsX;
    const rb0 = layerOffset + rt0;
    const rb1 = layerOffset + rt1;
    indices.push(rt0, rt1, rb0, rt1, rb1, rb0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function addBox(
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

// ---------------------------------------------------------------------------
// Main Central Campus Landmarks Builder
// ---------------------------------------------------------------------------

export function buildCentralLandmarks(
  scene: THREE.Scene,
  world: WorldData,
  terrain: TerrainQuery
): LandmarkBuildResult {
  const root = new THREE.Group();
  root.name = 'nus-landmarks-central';
  scene.add(root);

  const replacedIds = new Set<string>();
  const colliders: ColliderBox[] = [];
  const glowTargets: GlowTarget[] = [];
  const waterTargets: WaterTarget[] = [];

  // Shared materials
  const matWhiteWall = new THREE.MeshStandardMaterial({
    color: 0xf3f2ee,
    roughness: 0.72,
    metalness: 0.05,
  });
  const matConcrete = new THREE.MeshStandardMaterial({
    color: 0xdcd8ce,
    roughness: 0.85,
    metalness: 0.04,
  });
  const matWarmConcrete = new THREE.MeshStandardMaterial({
    color: 0xd9cbb8,
    roughness: 0.84,
    metalness: 0.04,
  });
  const matPlinth = new THREE.MeshStandardMaterial({
    color: 0x99958d,
    roughness: 0.92,
    metalness: 0.04,
  });
  const matDarkSteel = new THREE.MeshStandardMaterial({
    color: 0x242a34,
    roughness: 0.42,
    metalness: 0.72,
  });
  const matSilverMetal = new THREE.MeshStandardMaterial({
    color: 0xd4dce4,
    roughness: 0.28,
    metalness: 0.78,
  });
  const matTimber = new THREE.MeshStandardMaterial({
    color: 0xb17946,
    roughness: 0.72,
    metalness: 0.05,
  });
  const matWarmLouvre = new THREE.MeshStandardMaterial({
    color: 0xc89a64,
    roughness: 0.56,
    metalness: 0.26,
  });
  const matSolarPanel = new THREE.MeshStandardMaterial({
    color: 0x16294a,
    roughness: 0.24,
    metalness: 0.65,
  });
  const matGreenery = new THREE.MeshStandardMaterial({
    color: 0x3b7c49,
    roughness: 0.88,
    metalness: 0.02,
  });
  const matNusBlue = new THREE.MeshStandardMaterial({
    color: 0x003d7c,
    roughness: 0.45,
    metalness: 0.14,
  });
  const matNusOrange = new THREE.MeshStandardMaterial({
    color: 0xef7c00,
    roughness: 0.42,
    metalness: 0.12,
  });
  const matMrtOrange = new THREE.MeshStandardMaterial({
    color: 0xfa9e0d,
    roughness: 0.35,
    metalness: 0.18,
  });
  const matGlassRail = new THREE.MeshStandardMaterial({
    color: 0x9fd0e8,
    roughness: 0.15,
    metalness: 0.22,
    transparent: true,
    opacity: 0.42,
  });
  const matCanopyGlass = new THREE.MeshStandardMaterial({
    color: 0xdaf0ff,
    roughness: 0.16,
    metalness: 0.2,
    transparent: true,
    opacity: 0.55,
  });

  const makeGlowGlass = (
    baseColor: number,
    emissiveColor: number,
    nightIntensity: number,
    phase = 0
  ): THREE.MeshStandardMaterial => {
    const mat = new THREE.MeshStandardMaterial({
      color: baseColor,
      roughness: 0.18,
      metalness: 0.5,
      emissive: new THREE.Color(emissiveColor),
      emissiveIntensity: 0.04,
    });
    glowTargets.push({
      material: mat,
      dayEmissive: 0.03,
      nightEmissive: nightIntensity,
      pulseSpeed: 0.35,
      pulsePhase: phase,
      pulseMin: 0.9,
    });
    return mat;
  };

  const makeLightStrip = (color = 0xffe4b3, nightIntensity = 1.65): THREE.MeshStandardMaterial => {
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.28,
      metalness: 0.08,
      emissive: new THREE.Color(color),
      emissiveIntensity: 0.05,
    });
    glowTargets.push({
      material: mat,
      dayEmissive: 0.04,
      nightEmissive: nightIntensity,
    });
    return mat;
  };

  const matWarmWindow = makeGlowGlass(0x3f5e78, 0xffcf7d, 1.12, 0.4);
  const matCoolWindow = makeGlowGlass(0x315475, 0x94d8ff, 0.96, 1.9);
  const matFoyerGlass = makeGlowGlass(0x496d8a, 0xffe0a3, 1.32, 0.8);
  const matWarmStrip = makeLightStrip(0xffe1a8, 1.85);
  const matFloodLight = makeLightStrip(0xf5f9ff, 2.5);

  const findByLandmark = (tag: string): BuildingDef[] =>
    world.buildings.filter((b) => b.landmark === tag);

  // =========================================================================
  // 1. CENTRAL LIBRARY (CLB) & CENTRAL FORUM — clb
  // =========================================================================
  {
    const clbList = findByLandmark('clb');
    const mainClb = clbList.find((b) => b.id === 'w54583490') ?? clbList[0];
    const annexeClb = clbList.find((b) => b.id !== mainClb?.id);
    for (const cb of clbList) replacedIds.add(cb.id);

    if (mainClb) {
      const obb = computeBuildingOBB(mainClb, terrain, -334, 34); // face Central Forum
      const g = new THREE.Group();
      g.position.set(obb.cx, 0, obb.cz);
      g.rotation.y = obb.rotY;
      root.add(g);

      const L = Math.min(obb.length * 0.86, 112);
      const W = Math.min(obb.width * 0.78, 55);
      const datumY = obb.maxY - 1.2;
      const foundBottom = obb.minY - 6.0;
      const foundH = Math.max(5, datumY - foundBottom);

      // Deep brutalist retaining plinth
      addBox(g, L * 0.92, foundH, W * 0.84, 0, foundBottom + foundH * 0.5, 0, matPlinth, true, true);

      // Recessed ground colonnade level (L1–L2) so upper library cantilevers dramatically!
      const baseH = 7.4;
      addBox(g, L * 0.84, baseH, W * 0.72, 0, datumY + baseH * 0.5, 0, matFoyerGlass, true, false);
      // Brutalist perimeter concrete piers supporting the cantilever
      const pierCount = 10;
      for (let i = 0; i < pierCount; i++) {
        const px = -L * 0.44 + (L * 0.88 * i) / (pierCount - 1);
        addBox(g, 1.35, baseH, 1.35, px, datumY + baseH * 0.5, W * 0.42, matConcrete, true, true);
        addBox(g, 1.35, baseH, 1.35, px, datumY + baseH * 0.5, -W * 0.42, matConcrete, true, true);
      }

      // Cantilevered upper library tower (L3–L6) overhanging the colonnade!
      const upperBaseY = datumY + baseH;
      const upperH = 16.8;
      // Heavy cantilevered floor transfer slab
      addBox(g, L, 1.15, W, 0, upperBaseY + 0.55, 0, matConcrete, true, true);
      // Recessed glowing study floors inside the cantilevered block
      for (let fl = 0; fl < 4; fl++) {
        const fy = upperBaseY + 1.1 + fl * 3.9;
        addBox(g, L - 2.2, 2.75, W - 2.2, 0, fy + 1.5, 0, matWarmWindow, true, false);
        addBox(g, L + 0.4, 0.85, W + 0.4, 0, fy + 3.45, 0, matConcrete, true, true);
      }

      // Iconic crisp vertical precast concrete sun-shading fins wrapping CLB (InstancedMesh)
      const finCountSide = 26;
      const finCountEnd = 10;
      const totalFins = finCountSide * 2 + finCountEnd * 2;
      const finInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.45, upperH - 0.6, 1.65),
        matWhiteWall,
        totalFins
      );
      finInst.castShadow = true;
      finInst.receiveShadow = true;
      const dummy = new THREE.Object3D();
      let idx = 0;
      const finMidY = upperBaseY + upperH * 0.5 + 0.3;
      for (const side of [-1, 1]) {
        for (let i = 0; i < finCountSide; i++) {
          const fx = -L * 0.48 + (L * 0.96 * i) / (finCountSide - 1);
          dummy.position.set(fx, finMidY, side * (W * 0.5 + 0.55));
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          finInst.setMatrixAt(idx++, dummy.matrix);
        }
      }
      for (const side of [-1, 1]) {
        for (let i = 0; i < finCountEnd; i++) {
          const fz = -W * 0.44 + (W * 0.88 * i) / (finCountEnd - 1);
          dummy.position.set(side * (L * 0.5 + 0.55), finMidY, fz);
          dummy.rotation.set(0, Math.PI / 2, 0);
          dummy.updateMatrix();
          finInst.setMatrixAt(idx++, dummy.matrix);
        }
      }
      finInst.instanceMatrix.needsUpdate = true;
      g.add(finInst);

      // Rooftop mechanical crown & warm fascia lighting
      const roofY = upperBaseY + upperH;
      addBox(g, L + 1.2, 1.1, W + 1.2, 0, roofY + 0.55, 0, matWhiteWall, true, true);
      addBox(g, L * 0.56, 3.2, W * 0.45, 0, roofY + 2.6, 0, matConcrete, true, true);
      addBox(g, L * 0.82, 0.16, 0.6, 0, upperBaseY - 0.08, W * 0.46, matWarmStrip, false, false);

      // "NUS CENTRAL LIBRARY" architectural signage facing Forum & road
      const clbSignTex = createSignTexture('NUS CENTRAL LIBRARY', 'LEVELS 1 – 6 · LEARNING COMMONS', {
        bg: '#003d7c',
        fg: '#ffffff',
        accent: '#ef7c00',
        accentSide: 'left',
      });
      const clbSignMat = new THREE.MeshStandardMaterial({
        map: clbSignTex,
        roughness: 0.32,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: clbSignTex,
        emissiveIntensity: 0.14,
      });
      glowTargets.push({ material: clbSignMat, dayEmissive: 0.1, nightEmissive: 0.92 });
      addBox(g, 22, 3.0, 0.42, 0, upperBaseY + 1.6, W * 0.5 + 1.45, clbSignMat, false, false);
      addBox(g, 22, 3.0, 0.42, 0, upperBaseY + 1.6, -(W * 0.5 + 1.45), clbSignMat, false, false);

      colliders.push(
        makeRotatedBoxCollider(
          'clb-main',
          obb.cx,
          obb.cz,
          obb.rotY,
          0,
          0,
          L,
          W,
          foundBottom,
          roofY + 1.1,
          { isRoof: true, isClimbable: true }
        )
      );
    }

    // --- Central Library Annexe (w140087398) ---
    if (annexeClb) {
      const aObb = computeBuildingOBB(annexeClb, terrain, -334, 34);
      const ag = new THREE.Group();
      ag.position.set(aObb.cx, 0, aObb.cz);
      ag.rotation.y = aObb.rotY;
      root.add(ag);

      const aL = Math.min(aObb.length * 0.86, 54);
      const aW = Math.min(aObb.width * 0.84, 30);
      const aDatum = aObb.maxY - 1.0;
      const aBottom = aObb.minY - 6.0;
      const aH = 19.0;

      addBox(ag, aL, aDatum - aBottom, aW, 0, (aDatum + aBottom) * 0.5, 0, matPlinth, true, true);
      addBox(ag, aL, aH, aW, 0, aDatum + aH * 0.5, 0, matConcrete, true, true);
      for (let fl = 0; fl < 4; fl++) {
        addBox(ag, aL + 0.4, 2.2, aW + 0.4, 0, aDatum + 3.2 + fl * 4.2, 0, matWarmWindow, false, false);
      }
      addBox(ag, aL + 1.4, 0.8, aW + 1.4, 0, aDatum + aH + 0.4, 0, matWhiteWall, true, true);

      colliders.push(
        makeRotatedBoxCollider(
          'clb-annexe',
          aObb.cx,
          aObb.cz,
          aObb.rotY,
          0,
          0,
          aL,
          aW,
          aBottom,
          aDatum + aH + 0.8,
          { isRoof: true, isClimbable: true }
        )
      );
    }

    // --- Central Forum Terraced Plaza & Shaded Geometric Canopy Pavilion (-334, 34) ---
    const forumX = -334;
    const forumZ = 34;
    const forumRot = -0.32;
    const forumBaseY = terrain.getGroundHeight(forumX, forumZ);
    const fg = new THREE.Group();
    fg.position.set(forumX, 0, forumZ);
    fg.rotation.y = forumRot;
    root.add(fg);

    const forumBottom = forumBaseY - 6.0;
    // Terraced Forum stone plaza steps (walkable!)
    for (let s = 0; s < 4; s++) {
      const sz = 28 - s * 4.2;
      const topY = forumBaseY + 0.45 + s * 0.52;
      const h = topY - forumBottom;
      addBox(
        fg,
        sz + 8,
        h,
        sz,
        0,
        forumBottom + h * 0.5,
        -s * 1.4,
        s % 2 === 0 ? matWarmConcrete : matConcrete,
        true,
        true
      );
      colliders.push(
        makeRotatedBoxCollider(
          `central-forum-tier-${s}`,
          forumX,
          forumZ,
          forumRot,
          0,
          -s * 1.4,
          sz + 8,
          sz,
          forumBottom,
          topY,
          { isRoof: true }
        )
      );
    }

    // Iconic shaded geometric steel-and-glass Forum canopy pavilion
    const canopyTopY = forumBaseY + 8.6;
    const pillarOffsets: [number, number][] = [
      [-10, -7],
      [10, -7],
      [-10, 7],
      [10, 7],
    ];
    for (const [px, pz] of pillarOffsets) {
      // Sculpted tree-like branched steel column
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 6.6, 8), matDarkSteel);
      trunk.position.set(px, forumBaseY + 4.8, pz);
      trunk.castShadow = true;
      fg.add(trunk);
    }
    // Faceted geometric canopy roof plates + translucent skylight band
    const canopyMain = new THREE.Mesh(new THREE.BoxGeometry(25.5, 0.55, 17.5), matWhiteWall);
    canopyMain.position.set(0, canopyTopY, 0);
    canopyMain.rotation.z = 0.04;
    canopyMain.castShadow = true;
    canopyMain.receiveShadow = true;
    fg.add(canopyMain);

    const canopyWing = new THREE.Mesh(new THREE.BoxGeometry(16, 0.45, 12), matCanopyGlass);
    canopyWing.position.set(4.5, canopyTopY + 1.15, -2.0);
    canopyWing.rotation.z = -0.06;
    fg.add(canopyWing);

    // Warm geometric light strips under Forum canopy
    addBox(fg, 19, 0.14, 0.55, 0, canopyTopY - 0.35, -3.5, matWarmStrip, false, false);
    addBox(fg, 19, 0.14, 0.55, 0, canopyTopY - 0.35, 3.5, matWarmStrip, false, false);

    // Central Forum sign plinth
    const forumTex = createSignTexture('CENTRAL FORUM', 'HEART OF KENT RIDGE CAMPUS', {
      bg: '#1c2430',
      fg: '#ffffff',
      accent: '#ef7c00',
      accentSide: 'bottom',
    });
    const forumSignMat = new THREE.MeshStandardMaterial({
      map: forumTex,
      roughness: 0.35,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: forumTex,
      emissiveIntensity: 0.14,
    });
    glowTargets.push({ material: forumSignMat, dayEmissive: 0.1, nightEmissive: 0.9 });
    addBox(fg, 11.5, 1.75, 0.35, 0, canopyTopY + 0.15, 8.9, forumSignMat, false, false);
  }

  // =========================================================================
  // 2. SCHOOL OF COMPUTING — COM3 & COM1
  // =========================================================================
  {
    // --- COM3 (r15780831_0) ---
    const com3 = findByLandmark('com3')[0];
    if (com3) {
      replacedIds.add(com3.id);
      const obb = computeBuildingOBB(com3, terrain, -131.3, 238.2); // face COM3 bus stop
      const g = new THREE.Group();
      g.position.set(obb.cx, 0, obb.cz);
      g.rotation.y = obb.rotY;
      root.add(g);

      const L = Math.min(obb.length * 0.78, 94);
      const W = Math.min(obb.width * 0.72, 78);
      const datumY = obb.maxY - 1.5;
      const foundBottom = obb.minY - 6.0;
      const foundH = Math.max(5, datumY - foundBottom);

      // Deep foundation plinth
      addBox(g, L * 0.92, foundH, W * 0.86, 0, foundBottom + foundH * 0.5, 0, matPlinth, true, true);

      // Lower dark-framed glazed atrium podium (2 storeys)
      const podH = 8.4;
      addBox(g, L * 0.84, podH, W * 0.72, 0, datumY + podH * 0.5, -W * 0.04, matFoyerGlass, true, false);
      // Dark anodized perimeter framing beams
      addBox(g, L * 0.86, 0.65, W * 0.74, 0, datumY + podH, -W * 0.04, matDarkSteel, true, true);

      // Bold shifted contemporary overhanging upper architectural blocks (3 stacked shifted volumes!)
      // Block A (west/north shifted overhang)
      const blkAH = 10.5;
      const blkAY = datumY + podH + blkAH * 0.5;
      addBox(g, L * 0.62, blkAH, W * 0.66, -L * 0.2, blkAY, -W * 0.1, matWhiteWall, true, true);
      addBox(g, L * 0.63, 2.8, W * 0.67, -L * 0.2, blkAY - 1.8, -W * 0.1, matCoolWindow, false, false);
      addBox(g, L * 0.63, 2.8, W * 0.67, -L * 0.2, blkAY + 2.4, -W * 0.1, matWarmWindow, false, false);

      // Block B (dramatic cantilevered front-right block projecting over the timber deck!)
      const blkBH = 14.5;
      const blkBY = datumY + podH + 1.5 + blkBH * 0.5;
      addBox(g, L * 0.56, blkBH, W * 0.56, L * 0.22, blkBY, W * 0.14, matDarkSteel, true, true);
      addBox(g, L * 0.54, blkBH - 1.6, W * 0.575, L * 0.22, blkBY, W * 0.14, matWarmWindow, false, false);
      // Signature dark cantilevered framing mullions on Block B
      for (let m = -3; m <= 3; m++) {
        addBox(g, 0.55, blkBH, 0.7, L * 0.22 + m * (L * 0.075), blkBY, W * 0.42 + 0.1, matDarkSteel, false, false);
      }

      // Dramatic cantilevered white roof slab tying both blocks together
      const roofY = datumY + podH + 1.5 + blkBH;
      addBox(g, L * 0.96, 1.1, W * 0.84, 0.5, roofY + 0.55, 0.5, matWhiteWall, true, true);
      addBox(g, L * 0.48, 0.16, 0.6, L * 0.22, datumY + podH + 1.4, W * 0.36, matWarmStrip, false, false);

      // Stepped terraced outdoor timber study decks facing the plaza (+Z) — walkable!
      for (let t = 0; t < 3; t++) {
        const deckTopY = datumY + 0.6 + t * 2.6;
        const deckD = 8.5 - t * 1.1;
        const deckZ = W * 0.38 - t * 4.2;
        const deckW = L * (0.64 - t * 0.08);
        const h = deckTopY - foundBottom;
        addBox(g, deckW, h, deckD, -L * 0.06, foundBottom + h * 0.5, deckZ, matTimber, true, true);
        // Glass railing + greenery planter strip
        addBox(g, deckW - 1.5, 1.0, 0.12, -L * 0.06, deckTopY + 0.5, deckZ + deckD * 0.48, matGlassRail, false, false);
        addBox(g, deckW * 0.42, 0.6, 1.2, -L * 0.18, deckTopY + 0.35, deckZ + deckD * 0.32, matGreenery, false, true);

        colliders.push(
          makeRotatedBoxCollider(
            `com3-timber-deck-${t}`,
            obb.cx,
            obb.cz,
            obb.rotY,
            -L * 0.06,
            deckZ,
            deckW,
            deckD,
            foundBottom,
            deckTopY,
            { isRoof: true }
          )
        );
      }

      // Glowing "SoC · COM3" Architectural Signage
      const com3Tex = createSignTexture('SoC · COM3', 'SCHOOL OF COMPUTING · NUS', {
        bg: '#111927',
        fg: '#ffffff',
        accent: '#ef7c00',
        accentSide: 'left',
        titleSize: 96,
      });
      const com3SignMat = new THREE.MeshStandardMaterial({
        map: com3Tex,
        roughness: 0.25,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: com3Tex,
        emissiveIntensity: 0.22,
      });
      glowTargets.push({ material: com3SignMat, dayEmissive: 0.15, nightEmissive: 1.15 });
      addBox(g, 19, 3.4, 0.45, L * 0.22, datumY + podH + 3.4, W * 0.43 + 0.35, com3SignMat, false, false);
      // Freestanding illuminated SoC · COM3 plaza totem at front entrance
      addBox(g, 6.2, 3.2, 0.9, L * 0.28, datumY + 1.6, W * 0.48, matDarkSteel, true, true);
      const totemFace = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 2.2), com3SignMat);
      totemFace.position.set(L * 0.28, datumY + 2.0, W * 0.48 + 0.48);
      g.add(totemFace);

      colliders.push(
        makeRotatedBoxCollider(
          'com3-main',
          obb.cx,
          obb.cz,
          obb.rotY,
          0,
          0,
          L * 0.92,
          W * 0.78,
          foundBottom,
          roofY + 1.1,
          { isRoof: true, isClimbable: true }
        )
      );
    }

    // --- COM1 (w54619721) ---
    const com1 = findByLandmark('com1')[0];
    if (com1) {
      replacedIds.add(com1.id);
      const obb = computeBuildingOBB(com1, terrain, -240, 210);
      const g = new THREE.Group();
      g.position.set(obb.cx, 0, obb.cz);
      g.rotation.y = obb.rotY;
      root.add(g);

      const L = Math.min(obb.length * 0.88, 98);
      const W = Math.min(obb.width * 0.86, 42);
      const datumY = obb.maxY - 2.0;
      const foundBottom = obb.minY - 6.0; // handles steep slope cleanly!
      const foundH = Math.max(6, datumY - foundBottom);
      const h = 15.5;

      // Deep retaining base across hillside
      addBox(g, L, foundH, W, 0, foundBottom + foundH * 0.5, 0, matPlinth, true, true);

      // Classic Computing U-shaped courtyard wings (north/south bars + end links)
      const wingW = W * 0.34;
      addBox(g, L, h, wingW, 0, datumY + h * 0.5, -W * 0.33, matConcrete, true, true);
      addBox(g, L, h, wingW, 0, datumY + h * 0.5, W * 0.33, matConcrete, true, true);
      addBox(g, L * 0.2, h, W * 0.36, -L * 0.4, datumY + h * 0.5, 0, matConcrete, true, true);
      addBox(g, L * 0.2, h, W * 0.36, L * 0.4, datumY + h * 0.5, 0, matConcrete, true, true);

      // Landscaped central Computing courtyard deck (walkable!)
      addBox(g, L * 0.56, 0.5, W * 0.36, 0, datumY + 0.25, 0, matWarmConcrete, false, true);
      addBox(g, L * 0.28, 0.65, W * 0.16, 0, datumY + 0.65, 0, matGreenery, false, true);

      // Continuous ribbon windows on both wings
      for (let fl = 0; fl < 3; fl++) {
        const fy = datumY + 3.0 + fl * 4.2;
        addBox(g, L + 0.3, 2.0, wingW + 0.35, 0, fy, -W * 0.33, matWarmWindow, false, false);
        addBox(g, L + 0.3, 2.0, wingW + 0.35, 0, fy, W * 0.33, matWarmWindow, false, false);
      }

      // Bright cantilevered glass-and-steel entrance canopy facing COM2/COM3 plaza (+Z)
      const canopyY = datumY + 5.6;
      addBox(g, 22, 0.32, 9.5, 0, canopyY, W * 0.5 + 4.2, matCanopyGlass, true, false);
      addBox(g, 22.4, 0.45, 0.55, 0, canopyY, W * 0.5 + 8.8, matSilverMetal, true, false);
      addBox(g, 18, 0.14, 0.45, 0, canopyY - 0.22, W * 0.5 + 4.5, matWarmStrip, false, false);
      for (const sx of [-9.5, 0, 9.5]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 5.6, 8), matSilverMetal);
        col.position.set(sx, datumY + 2.8, W * 0.5 + 7.5);
        g.add(col);
      }

      const com1Tex = createSignTexture('SCHOOL OF COMPUTING · COM1', 'NUS COMPUTING', {
        bg: '#003d7c',
        fg: '#ffffff',
        accent: '#ef7c00',
        accentSide: 'bottom',
      });
      const com1SignMat = new THREE.MeshStandardMaterial({
        map: com1Tex,
        roughness: 0.32,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: com1Tex,
        emissiveIntensity: 0.14,
      });
      glowTargets.push({ material: com1SignMat, dayEmissive: 0.1, nightEmissive: 0.88 });
      addBox(g, 16, 2.2, 0.35, 0, canopyY + 1.25, W * 0.5 + 8.7, com1SignMat, false, false);

      colliders.push(
        makeRotatedBoxCollider(
          'com1-main',
          obb.cx,
          obb.cz,
          obb.rotY,
          0,
          0,
          L,
          W,
          foundBottom,
          datumY + h,
          { isRoof: true, isClimbable: true }
        )
      );
    }
  }

  // =========================================================================
  // 3. SDE4 (SCHOOL OF DESIGN & ENVIRONMENT — NET-ZERO ICON) — sde4
  // =========================================================================
  {
    const sde4 = findByLandmark('sde4')[0];
    if (sde4) {
      replacedIds.add(sde4.id);
      const obb = computeBuildingOBB(sde4, terrain, -634, -89);
      const g = new THREE.Group();
      g.position.set(obb.cx, 0, obb.cz);
      g.rotation.y = obb.rotY;
      root.add(g);

      const L = Math.min(obb.length * 0.9, 72);
      const W = Math.min(obb.width * 0.84, 35);
      const datumY = obb.maxY - 1.5;
      const foundBottom = obb.minY - 6.0;
      const foundH = Math.max(5, datumY - foundBottom);

      // Deep foundation plinth
      addBox(g, L * 0.94, foundH, W * 0.88, 0, foundBottom + foundH * 0.5, 0, matPlinth, true, true);

      // 6 airy open-air breezeway levels: slender exposed floor plates & tropical void spaces!
      const levels = 6;
      const floorH = 3.85;
      const topFloorY = datumY + levels * floorH;

      for (let f = 0; f < levels; f++) {
        const fy = datumY + f * floorH;
        // Exposed raw concrete slab
        addBox(g, L, 0.48, W, 0, fy + 0.24, 0, matConcrete, true, true);

        // Recessed glazed studio boxes leaving airy open-air breezeway platforms on ends/middle!
        const isBreezeway = f === 0 || f === 3;
        if (isBreezeway) {
          addBox(g, L * 0.42, floorH - 0.55, W * 0.68, -L * 0.22, fy + floorH * 0.52, 0, matWarmWindow, true, false);
          addBox(g, L * 0.28, floorH - 0.55, W * 0.68, L * 0.28, fy + floorH * 0.52, 0, matCoolWindow, true, false);
          // Warm under-breezeway lighting strip
          addBox(g, L * 0.86, 0.12, 0.5, 0, fy + floorH - 0.15, W * 0.36, matWarmStrip, false, false);
        } else {
          addBox(g, L * 0.86, floorH - 0.55, W * 0.78, 0, fy + floorH * 0.52, 0, f % 2 === 0 ? matWarmWindow : matCoolWindow, true, false);
        }
      }

      // Slender perimeter structural steel columns rising to support the huge floating roof
      for (let i = 0; i < 8; i++) {
        const cxPos = -L * 0.46 + (L * 0.92 * i) / 7;
        for (const side of [-1, 1]) {
          const col = new THREE.Mesh(
            new THREE.CylinderGeometry(0.28, 0.32, levels * floorH + 2.8, 8),
            matWhiteWall
          );
          col.position.set(cxPos, datumY + (levels * floorH + 2.8) * 0.5, side * (W * 0.46));
          col.castShadow = true;
          g.add(col);
        }
      }

      // Iconic warm vertical timber / perforated aluminium louvre screens (InstancedMesh!)
      const louvreCountSide = 32;
      const louvreGeo = new THREE.BoxGeometry(0.26, (levels - 1) * floorH, 1.05);
      const louvreInst = new THREE.InstancedMesh(louvreGeo, matWarmLouvre, louvreCountSide * 2);
      louvreInst.castShadow = true;
      louvreInst.receiveShadow = true;
      const dummy = new THREE.Object3D();
      let lIdx = 0;
      const louvreMidY = datumY + floorH + ((levels - 1) * floorH) * 0.5;
      for (const side of [-1, 1]) {
        for (let i = 0; i < louvreCountSide; i++) {
          const lx = -L * 0.47 + (L * 0.94 * i) / (louvreCountSide - 1);
          dummy.position.set(lx, louvreMidY, side * (W * 0.5 + 0.45));
          dummy.rotation.set(0, side * 0.25, 0);
          dummy.updateMatrix();
          louvreInst.setMatrixAt(lIdx++, dummy.matrix);
        }
      }
      louvreInst.instanceMatrix.needsUpdate = true;
      g.add(louvreInst);

      // HUGE floating oversized white overhanging solar roof deck (signature SDE4 silhouette!)
      const roofFloatY = topFloorY + 2.6;
      const roofL = L + 16.0; // massive 8m cantilevers on each end!
      const roofW = W + 12.0; // massive 6m overhangs front and back!
      addBox(g, roofL, 1.05, roofW, 0, roofFloatY, 0, matWhiteWall, true, true);
      // Warm architectural soffit illumination under the huge overhanging roof
      addBox(g, roofL - 4, 0.15, 0.8, 0, roofFloatY - 0.58, roofW * 0.38, matWarmStrip, false, false);
      addBox(g, roofL - 4, 0.15, 0.8, 0, roofFloatY - 0.58, -roofW * 0.38, matWarmStrip, false, false);

      // Photovoltaic Solar Panel Array grid covering the oversized net-zero roof (InstancedMesh)
      const pvCols = 10;
      const pvRows = 4;
      const pvInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(6.8, 0.18, 8.2),
        matSolarPanel,
        pvCols * pvRows
      );
      let pvIdx = 0;
      for (let r = 0; r < pvRows; r++) {
        for (let c = 0; c < pvCols; c++) {
          const px = -roofL * 0.43 + (roofL * 0.86 * c) / (pvCols - 1);
          const pz = -roofW * 0.37 + (roofW * 0.74 * r) / (pvRows - 1);
          dummy.position.set(px, roofFloatY + 0.72, pz);
          dummy.rotation.set(0.08, 0, 0);
          dummy.updateMatrix();
          pvInst.setMatrixAt(pvIdx++, dummy.matrix);
        }
      }
      pvInst.instanceMatrix.needsUpdate = true;
      g.add(pvInst);

      // "SDE4 · NET-ZERO" signage
      const sdeTex = createSignTexture('SDE4 · NET-ZERO', 'COLLEGE OF DESIGN & ENGINEERING', {
        bg: '#f4f3ef',
        fg: '#1b2430',
        accent: '#c88c4b',
        accentSide: 'left',
      });
      const sdeSignMat = new THREE.MeshStandardMaterial({
        map: sdeTex,
        roughness: 0.38,
        emissive: new THREE.Color(0xfff4e0),
        emissiveMap: sdeTex,
        emissiveIntensity: 0.12,
      });
      glowTargets.push({ material: sdeSignMat, dayEmissive: 0.08, nightEmissive: 0.78 });
      addBox(g, 18, 2.5, 0.35, 0, roofFloatY, roofW * 0.5 + 0.22, sdeSignMat, false, false);

      colliders.push(
        makeRotatedBoxCollider(
          'sde4-main',
          obb.cx,
          obb.cz,
          obb.rotY,
          0,
          0,
          L,
          W,
          foundBottom,
          topFloorY,
          { isClimbable: true }
        )
      );
      colliders.push(
        makeRotatedBoxCollider(
          'sde4-solar-roof',
          obb.cx,
          obb.cz,
          obb.rotY,
          0,
          0,
          roofL,
          roofW,
          roofFloatY - 0.6,
          roofFloatY + 0.85,
          { isRoof: true }
        )
      );
    }
  }

  // =========================================================================
  // 4. UNIVERSITY CULTURAL CENTRE (UCC) — ucc
  // =========================================================================
  {
    const ucc = findByLandmark('ucc')[0];
    if (ucc) {
      replacedIds.add(ucc.id);
      // Face Kent Ridge Crescent / NUS Museum forecourt (south-east)
      const obb = computeBuildingOBB(ucc, terrain, -410, -490);
      const g = new THREE.Group();
      g.position.set(obb.cx, 0, obb.cz);
      g.rotation.y = obb.rotY;
      root.add(g);

      const L = Math.min(obb.length * 0.86, 178);
      const W = Math.min(obb.width * 0.78, 68);
      const datumY = obb.maxY - 1.2;
      const foundBottom = obb.minY - 6.0;
      const foundH = Math.max(5, datumY - foundBottom);

      // Deep foundation plinth
      addBox(g, L * 0.96, foundH, W * 0.9, 0, foundBottom + foundH * 0.5, 0, matPlinth, true, true);

      // Auditorium & Theatre acoustic concrete drums behind the glass foyer
      const hallH = 14.2;
      addBox(g, L * 0.44, hallH, W * 0.58, -L * 0.22, datumY + hallH * 0.5, -W * 0.12, matWhiteWall, true, true);
      addBox(g, L * 0.36, hallH - 1.5, W * 0.54, L * 0.26, datumY + (hallH - 1.5) * 0.5, -W * 0.14, matConcrete, true, true);

      // Grand double-height glowing glass foyer spanning the entire Kent Ridge Crescent facade (+Z)
      const foyerH = 12.2;
      addBox(g, L * 0.88, foyerH, W * 0.36, 0, datumY + foyerH * 0.5, W * 0.24, matFoyerGlass, true, false);
      // Crisp silver structural mullions along grand glass foyer
      const mullCount = 20;
      for (let i = 0; i <= mullCount; i++) {
        const mx = -L * 0.44 + (L * 0.88 * i) / mullCount;
        addBox(g, 0.35, foyerH + 1.5, 0.55, mx, datumY + (foyerH + 1.5) * 0.5, W * 0.42, matSilverMetal, false, false);
      }

      // Unmistakable sweeping curved WAVE ROOF in brushed silver/white aluminum!
      const waveGeo = createWaveRoofGeometry(L * 1.06, W * 1.12, 1.1, 38, 14);
      const waveRoof = new THREE.Mesh(waveGeo, matSilverMetal);
      waveRoof.position.set(0, datumY + hallH - 0.5, W * 0.04);
      waveRoof.castShadow = true;
      waveRoof.receiveShadow = true;
      g.add(waveRoof);

      // Warm soffit light strips grazing the curved aluminum wave underside
      addBox(g, L * 0.82, 0.16, 0.8, 0, datumY + foyerH + 0.4, W * 0.44, matWarmStrip, false, false);

      // Grand ceremonial NUS Museum & UCC Forecourt Steps (+Z)
      for (let s = 0; s < 4; s++) {
        const stepTop = datumY + (4 - s) * 0.32 - 1.1;
        const stepH = Math.max(1.0, stepTop - foundBottom);
        const sz = W * 0.48 + s * 2.2;
        addBox(g, L * 0.58 + s * 2, stepH, 2.3, 0, foundBottom + stepH * 0.5, sz, matWarmConcrete, true, true);
        colliders.push(
          makeRotatedBoxCollider(
            `ucc-forecourt-step-${s}`,
            obb.cx,
            obb.cz,
            obb.rotY,
            0,
            sz,
            L * 0.58 + s * 2,
            2.3,
            foundBottom,
            stepTop,
            { isRoof: true }
          )
        );
      }

      // Sculptural forecourt reflection strip & UCC sign
      const uccTex = createSignTexture('UNIVERSITY CULTURAL CENTRE', 'NUS CENTRE FOR THE ARTS · MUSEUM', {
        bg: '#16202e',
        fg: '#ffffff',
        accent: '#d4dce4',
        accentSide: 'bottom',
      });
      const uccSignMat = new THREE.MeshStandardMaterial({
        map: uccTex,
        roughness: 0.3,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: uccTex,
        emissiveIntensity: 0.16,
      });
      glowTargets.push({ material: uccSignMat, dayEmissive: 0.12, nightEmissive: 0.95 });
      addBox(g, 26, 3.0, 0.4, 0, datumY + foyerH + 1.4, W * 0.44, uccSignMat, false, false);

      colliders.push(
        makeRotatedBoxCollider(
          'ucc-main',
          obb.cx,
          obb.cz,
          obb.rotY,
          0,
          0,
          L * 0.92,
          W * 0.84,
          foundBottom,
          datumY + hallH + 4.5,
          { isRoof: true, isClimbable: true }
        )
      );
    }
  }

  // =========================================================================
  // 5. UNIVERSITY HALL (Lee Kong Chian Wing & Tan Chin Tuan Wing) — uhall
  // =========================================================================
  {
    const uhallWings = findByLandmark('uhall');
    for (const uw of uhallWings) replacedIds.add(uw.id);

    const emblemTex = createUHallEmblemTexture();
    const emblemMat = new THREE.MeshStandardMaterial({
      map: emblemTex,
      roughness: 0.28,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: emblemTex,
      emissiveIntensity: 0.16,
    });
    glowTargets.push({ material: emblemMat, dayEmissive: 0.12, nightEmissive: 0.95 });

    uhallWings.forEach((wing, wIdx) => {
      // Orient toward the iconic approach / flyover viewpoint (54.7, 17.1)
      const obb = computeBuildingOBB(wing, terrain, 54.7, 17.1);
      const g = new THREE.Group();
      g.position.set(obb.cx, 0, obb.cz);
      g.rotation.y = obb.rotY;
      root.add(g);

      const L = Math.min(obb.length * 0.86, 66);
      const W = Math.min(obb.width * 0.62, 30);
      const datumY = obb.maxY - 1.2;
      const foundBottom = obb.minY - 6.0;
      const foundH = Math.max(5, datumY - foundBottom);

      // Deep hillside granite podium
      addBox(g, L * 0.96, foundH, W * 0.94, 0, foundBottom + foundH * 0.5, 0, matPlinth, true, true);

      // Dramatic modernist PILOTIS / white columns lifting the administration slab!
      const pilotisH = 5.4;
      // Recessed central elevator/lobby glass core
      addBox(g, L * 0.34, pilotisH, W * 0.52, 0, datumY + pilotisH * 0.5, 0, matFoyerGlass, true, false);
      const colCols = 8;
      for (let i = 0; i < colCols; i++) {
        const cxPos = -L * 0.44 + (L * 0.88 * i) / (colCols - 1);
        for (const czPos of [-W * 0.4, W * 0.4]) {
          const piloti = new THREE.Mesh(
            new THREE.CylinderGeometry(0.42, 0.46, pilotisH + 0.4, 10),
            matWhiteWall
          );
          piloti.position.set(cxPos, datumY + pilotisH * 0.5, czPos);
          piloti.castShadow = true;
          piloti.receiveShadow = true;
          g.add(piloti);
        }
      }
      // Warm under-slab plaza lighting
      addBox(g, L * 0.84, 0.14, 0.55, 0, datumY + pilotisH - 0.08, W * 0.32, matWarmStrip, false, false);

      // Iconic crisp white modernist administration slab (4 horizontal ribbon-window floors)
      const slabBaseY = datumY + pilotisH;
      const slabLevels = 4;
      const flH = 3.5;
      const slabTopY = slabBaseY + slabLevels * flH;

      // Transfer soffit slab
      addBox(g, L, 0.75, W, 0, slabBaseY + 0.38, 0, matWhiteWall, true, true);
      for (let f = 0; f < slabLevels; f++) {
        const fy = slabBaseY + 0.75 + f * flH;
        // Long continuous dark-framed horizontal ribbon windows
        addBox(g, L - 1.2, flH - 1.15, W - 1.0, 0, fy + (flH - 1.15) * 0.5, 0, matWarmWindow, true, false);
        // Deep white cantilevered sun-hood horizontal spandrel
        addBox(g, L + 1.0, 1.15, W + 1.4, 0, fy + flH - 0.55, 0, matWhiteWall, true, true);
      }

      // Bold NUS Blue & Orange architectural heraldic accent blade & crest on facade!
      addBox(g, 3.2, slabLevels * flH + 1.2, W + 1.8, -L * 0.42, slabBaseY + (slabLevels * flH) * 0.5, 0, matNusBlue, true, true);
      addBox(g, 1.4, slabLevels * flH + 1.5, W + 2.0, -L * 0.42 + 2.3, slabBaseY + (slabLevels * flH) * 0.5, 0, matNusOrange, true, true);

      // University Hall Emblem Banner facing front (+Z) and road (-Z)
      addBox(g, 20, 4.4, 0.45, 4, slabBaseY + 7.2, W * 0.5 + 0.95, emblemMat, false, false);
      if (wIdx === 0) {
        addBox(g, 20, 4.4, 0.45, 4, slabBaseY + 7.2, -(W * 0.5 + 0.95), emblemMat, false, false);
      }

      // Rooftop mechanical crown & walkable roof collider
      addBox(g, L * 0.55, 2.4, W * 0.46, 0, slabTopY + 1.2, 0, matWhiteWall, true, true);

      colliders.push(
        makeRotatedBoxCollider(
          `uhall-wing-${wIdx}`,
          obb.cx,
          obb.cz,
          obb.rotY,
          0,
          0,
          L,
          W,
          foundBottom,
          slabTopY + 0.4,
          { isRoof: true, isClimbable: true }
        )
      );
    });

    // Connecting glazed skybridge linking Lee Kong Chian Wing & Tan Chin Tuan Wing!
    if (uhallWings.length >= 2) {
      const w0 = uhallWings[0];
      const w1 = uhallWings[1];
      const mx = (w0.cx + w1.cx) * 0.5;
      const mz = (w0.cz + w1.cz) * 0.5;
      const span = Math.hypot(w1.cx - w0.cx, w1.cz - w0.cz);
      const yaw = -Math.atan2(w1.cz - w0.cz, w1.cx - w0.cx);
      const midGround = terrain.getGroundHeight(mx, mz);
      const bridgeY = midGround + 11.5;

      const bg = new THREE.Group();
      bg.position.set(mx, 0, mz);
      bg.rotation.y = yaw;
      root.add(bg);

      addBox(bg, span * 0.72, 4.2, 7.2, 0, bridgeY, 0, matFoyerGlass, true, false);
      addBox(bg, span * 0.74, 0.65, 8.2, 0, bridgeY - 2.2, 0, matWhiteWall, true, true);
      addBox(bg, span * 0.74, 0.65, 8.2, 0, bridgeY + 2.2, 0, matWhiteWall, true, true);
      addBox(bg, span * 0.68, 0.35, 8.3, 0, bridgeY - 2.6, 0, matNusOrange, false, false);
    }
  }

  // =========================================================================
  // 6. YUSOF ISHAK HOUSE (YIH) — yih
  // =========================================================================
  {
    const yih = findByLandmark('yih')[0];
    if (yih) {
      replacedIds.add(yih.id);
      // Face Kent Ridge Crescent / YIH bus stop (-239.8, -267.1)
      const obb = computeBuildingOBB(yih, terrain, -239.8, -267.1);
      const g = new THREE.Group();
      g.position.set(obb.cx, 0, obb.cz);
      g.rotation.y = obb.rotY;
      root.add(g);

      const L = Math.min(obb.length * 0.84, 102);
      const W = Math.min(obb.width * 0.76, 62);
      // Steep 25m hillside: build dramatic stepped terraces so uphill meets hill and downhill never floats!
      const foundBottom = obb.minY - 6.0;
      const upperDatumY = obb.maxY - 2.5;
      const midDatumY = (obb.minY + obb.maxY) * 0.5 + 1.0;

      // Deep stepped retaining podium
      const lowerH = Math.max(6, midDatumY - foundBottom);
      addBox(g, L * 0.92, lowerH, W * 0.88, 0, foundBottom + lowerH * 0.5, 0, matPlinth, true, true);

      // Upper hillside terrace wing (-Z uphill side)
      const upBlockH = 12.5;
      const upBase = Math.max(midDatumY + 3.5, upperDatumY - 4.0);
      addBox(g, L * 0.88, upBase - foundBottom, W * 0.44, 0, (upBase + foundBottom) * 0.5, -W * 0.24, matWarmConcrete, true, true);
      addBox(g, L * 0.86, upBlockH, W * 0.42, 0, upBase + upBlockH * 0.5, -W * 0.24, matWarmConcrete, true, true);
      for (let fl = 0; fl < 3; fl++) {
        addBox(g, L * 0.87, 2.2, W * 0.43, 0, upBase + 2.8 + fl * 3.6, -W * 0.24, matWarmWindow, false, false);
      }
      addBox(g, L * 0.92, 0.85, W * 0.48, 0, upBase + upBlockH + 0.4, -W * 0.24, matWhiteWall, true, true);

      // Warm central glass-and-timber student hub atrium stepping down toward +Z
      const atrH = 11.0;
      addBox(g, L * 0.66, atrH, W * 0.36, 0, midDatumY + atrH * 0.5, W * 0.14, matFoyerGlass, true, false);
      addBox(g, L * 0.72, 0.75, W * 0.42, 0, midDatumY + atrH + 0.35, W * 0.14, matTimber, true, true);
      // Terraced outdoor study deck overlooking Kent Ridge Crescent
      addBox(g, L * 0.76, 0.55, 11, 0, midDatumY + 0.3, W * 0.38, matTimber, true, true);
      addBox(g, L * 0.74, 1.0, 0.14, 0, midDatumY + 1.0, W * 0.38 + 5.2, matGlassRail, false, false);

      // Cantilevered covered bus-side drop-off canopy (+Z)
      const dropY = midDatumY + 4.8;
      addBox(g, 28, 0.42, 10.5, -L * 0.14, dropY, W * 0.46, matWhiteWall, true, true);
      addBox(g, 24, 0.14, 0.5, -L * 0.14, dropY - 0.26, W * 0.46, matWarmStrip, false, false);
      for (const sx of [-11, 0, 11]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 4.8, 8), matDarkSteel);
        col.position.set(-L * 0.14 + sx, midDatumY + 2.4, W * 0.46 + 4.0);
        g.add(col);
      }

      const yihTex = createSignTexture('YUSOF ISHAK HOUSE', 'STUDENT HUB · DINING · COMMONS', {
        bg: '#2b241d',
        fg: '#ffffff',
        accent: '#ef7c00',
        accentSide: 'left',
      });
      const yihSignMat = new THREE.MeshStandardMaterial({
        map: yihTex,
        roughness: 0.35,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: yihTex,
        emissiveIntensity: 0.14,
      });
      glowTargets.push({ material: yihSignMat, dayEmissive: 0.1, nightEmissive: 0.88 });
      addBox(g, 19, 2.4, 0.38, -L * 0.14, dropY + 1.4, W * 0.46 + 5.1, yihSignMat, false, false);

      colliders.push(
        makeRotatedBoxCollider(
          'yih-upper',
          obb.cx,
          obb.cz,
          obb.rotY,
          0,
          -W * 0.24,
          L * 0.88,
          W * 0.44,
          foundBottom,
          upBase + upBlockH + 0.8,
          { isRoof: true, isClimbable: true }
        )
      );
      colliders.push(
        makeRotatedBoxCollider(
          'yih-atrium-deck',
          obb.cx,
          obb.cz,
          obb.rotY,
          0,
          W * 0.2,
          L * 0.72,
          W * 0.48,
          foundBottom,
          midDatumY + atrH + 0.7,
          { isRoof: true }
        )
      );
    }
  }

  // =========================================================================
  // 7. UNIVERSITY SPORTS CENTRE (USC), SRC OLYMPIC POOL & TRACK BLEACHERS
  // =========================================================================
  {
    // --- University Sports Centre (w730956214) ---
    const usc = findByLandmark('usc')[0];
    if (usc) {
      replacedIds.add(usc.id);
      const obb = computeBuildingOBB(usc, terrain, -51.0, -359.3); // face Olympic Pool
      const g = new THREE.Group();
      g.position.set(obb.cx, 0, obb.cz);
      g.rotation.y = obb.rotY;
      root.add(g);

      const L = Math.min(obb.length * 0.88, 96);
      const W = Math.min(obb.width * 0.84, 48);
      const datumY = obb.maxY - 1.2;
      const foundBottom = obb.minY - 6.0;
      const foundH = Math.max(5, datumY - foundBottom);

      addBox(g, L, foundH, W, 0, foundBottom + foundH * 0.5, 0, matPlinth, true, true);

      // Modern sports hall base walls + glazed upper court clerestory
      const wallH = 8.2;
      addBox(g, L * 0.94, wallH * 0.55, W * 0.9, 0, datumY + wallH * 0.275, 0, matWhiteWall, true, true);
      addBox(g, L * 0.92, wallH * 0.48, W * 0.88, 0, datumY + wallH * 0.76, 0, matFoyerGlass, true, false);

      // Iconic curved barrel-arch aluminum sports hall roof!
      const archGeo = new THREE.CylinderGeometry(W * 0.54, W * 0.54, L * 1.02, 24, 1, false, -Math.PI * 0.36, Math.PI * 0.72);
      archGeo.rotateZ(Math.PI / 2);
      archGeo.scale(1, 0.42, 1);
      const archMesh = new THREE.Mesh(archGeo, matSilverMetal);
      archMesh.position.set(0, datumY + wallH - W * 0.14, 0);
      archMesh.castShadow = true;
      archMesh.receiveShadow = true;
      g.add(archMesh);

      // Exposed white structural steel roof ribs
      for (let i = -4; i <= 4; i++) {
        const ribGeo = new THREE.TorusGeometry(W * 0.53, 0.36, 6, 20, Math.PI * 0.72);
        ribGeo.rotateZ(Math.PI * 0.14);
        ribGeo.rotateY(Math.PI / 2);
        ribGeo.scale(1, 0.43, 1);
        const rib = new THREE.Mesh(ribGeo, matWhiteWall);
        rib.position.set(i * (L * 0.11), datumY + wallH - W * 0.13, 0);
        g.add(rib);
      }

      const uscTex = createSignTexture('UNIVERSITY SPORTS CENTRE', 'SPORTS · AQUATICS · FITNESS', {
        bg: '#003d7c',
        fg: '#ffffff',
        accent: '#00c4e8',
        accentSide: 'bottom',
      });
      const uscSignMat = new THREE.MeshStandardMaterial({
        map: uscTex,
        roughness: 0.32,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: uscTex,
        emissiveIntensity: 0.15,
      });
      glowTargets.push({ material: uscSignMat, dayEmissive: 0.1, nightEmissive: 0.92 });
      addBox(g, 22, 2.8, 0.4, 0, datumY + wallH + 1.2, W * 0.48, uscSignMat, false, false);

      colliders.push(
        makeRotatedBoxCollider(
          'usc-hall',
          obb.cx,
          obb.cz,
          obb.rotY,
          0,
          0,
          L * 0.96,
          W * 0.92,
          foundBottom,
          datumY + wallH + 5.8,
          { isRoof: true }
        )
      );
    }

    // --- SRC Outdoor Olympic Swimming Pool (-51.0, -359.3) & Training Pool (-47.9, -322.9) ---
    {
      const poolX = -51.0;
      const poolZ = -359.3;
      const poolRot = 0.06;
      const gY = terrain.getGroundHeight(poolX, poolZ);
      const deckY = gY + 1.1;
      const foundBottom = gY - 6.0;
      const pg = new THREE.Group();
      pg.position.set(poolX, 0, poolZ);
      pg.rotation.y = poolRot;
      root.add(pg);

      const deckW = 36;
      const deckL = 60;
      // Level concrete aquatic deck extending 6m below slope
      addBox(pg, deckW, deckY - foundBottom, deckL, 0, (deckY + foundBottom) * 0.5, 0, matConcrete, true, true);

      // Bright cyan animated Olympic swimming pool water (25m x 50m)
      const olympicTex = createWaterRippleTexture('#00b8e6', '#b8f7ff');
      olympicTex.repeat.set(4, 8);
      const olympicWaterMat = new THREE.MeshStandardMaterial({
        color: 0x1ae3ff,
        map: olympicTex,
        roughness: 0.1,
        metalness: 0.24,
        emissive: new THREE.Color(0x00a8d6),
        emissiveIntensity: 0.16,
      });
      waterTargets.push({
        material: olympicWaterMat,
        texture: olympicTex,
        speedX: 0.05,
        speedY: 0.08,
        baseEmissive: 0.16,
        nightEmissive: 0.96,
      });

      const poolW = 25;
      const poolL = 50;
      const waterPlane = new THREE.Mesh(new THREE.PlaneGeometry(poolW, poolL), olympicWaterMat);
      waterPlane.rotation.x = -Math.PI / 2;
      waterPlane.position.set(0, deckY + 0.06, 0);
      waterPlane.receiveShadow = true;
      pg.add(waterPlane);

      // 8 Crisp Olympic lane divider ropes + white/orange starting blocks on both ends
      const matLaneRope = new THREE.MeshStandardMaterial({ color: 0xf4fcff, roughness: 0.35 });
      const matLaneAccent = new THREE.MeshStandardMaterial({ color: 0xef7c00, roughness: 0.4 });
      for (let l = 1; l <= 7; l++) {
        const lx = -poolW * 0.5 + (poolW * l) / 8;
        addBox(pg, 0.14, 0.06, poolL - 0.6, lx, deckY + 0.09, 0, l === 4 ? matLaneAccent : matLaneRope, false, false);
      }
      for (let b = 0; b < 8; b++) {
        const bx = -poolW * 0.5 + (poolW * (b + 0.5)) / 8;
        addBox(pg, 0.72, 0.62, 0.85, bx, deckY + 0.32, poolL * 0.5 + 0.65, matWhiteWall, false, true);
        addBox(pg, 0.72, 0.62, 0.85, bx, deckY + 0.32, -(poolL * 0.5 + 0.65), matWhiteWall, false, true);
      }

      // Poolside spectator bleachers along west side (-X) overlooking the Olympic pool
      for (let s = 0; s < 4; s++) {
        addBox(
          pg,
          1.2,
          0.65 + s * 0.55,
          36,
          -deckW * 0.5 + 1.4 + (3 - s) * 1.15,
          deckY + (0.65 + s * 0.55) * 0.5,
          0,
          s % 2 === 0 ? matNusBlue : matWhiteWall,
          true,
          true
        );
      }

      // Walkable aquatic deck collider
      colliders.push(
        makeRotatedBoxCollider(
          'src-olympic-pool-deck',
          poolX,
          poolZ,
          poolRot,
          0,
          0,
          deckW,
          deckL,
          foundBottom,
          deckY + 0.05,
          { isRoof: true }
        )
      );

      // Adjacent Training Pool (-47.9, -322.9)
      const tpX = -47.9;
      const tpZ = -322.9;
      const tpY = terrain.getGroundHeight(tpX, tpZ) + 0.8;
      const tpBottom = tpY - 6.0;
      addBox(root, 26, tpY - tpBottom, 13.5, tpX, (tpY + tpBottom) * 0.5, tpZ, matConcrete, true, true);
      const tpWater = new THREE.Mesh(new THREE.PlaneGeometry(22, 10), olympicWaterMat);
      tpWater.rotation.x = -Math.PI / 2;
      tpWater.position.set(tpX, tpY + 0.06, tpZ);
      root.add(tpWater);
    }

    // --- Stadium Bleachers & Floodlights overlooking the Real Track (x=169..263, z=-319..-150) ---
    {
      const standX = 158;
      const standZ = -233;
      const standRot = 0; // faces +X straight onto the running track!
      const gY = terrain.getGroundHeight(standX, standZ);
      const foundBottom = gY - 6.0;
      const sg = new THREE.Group();
      sg.position.set(standX, 0, standZ);
      sg.rotation.y = standRot;
      root.add(sg);

      const standL = 74;
      const tiers = 7;
      // Stepped stadium seating tiers (walkable!)
      for (let t = 0; t < tiers; t++) {
        const tierTopY = gY + 1.0 + (tiers - 1 - t) * 0.85;
        const tierH = tierTopY - foundBottom;
        const tx = -6.0 + t * 1.55;
        addBox(sg, 1.65, tierH, standL, tx, foundBottom + tierH * 0.5, 0, matConcrete, true, true);
        // NUS Blue & Orange seat bench strips
        addBox(
          sg,
          0.75,
          0.18,
          standL - 2,
          tx + 0.15,
          tierTopY + 0.1,
          0,
          t % 3 === 0 ? matNusOrange : matNusBlue,
          false,
          true
        );
      }

      // Dramatic cantilevered curved grandstand roof over the bleachers
      const roofY = gY + 11.8;
      const standRoof = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.55, standL + 4), matWhiteWall);
      standRoof.position.set(-1.5, roofY, 0);
      standRoof.rotation.z = -0.11;
      standRoof.castShadow = true;
      standRoof.receiveShadow = true;
      sg.add(standRoof);

      // Rear steel roof masts + stadium floodlights illuminating the track at night
      for (const sz of [-standL * 0.42, 0, standL * 0.42]) {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 17, 8), matDarkSteel);
        mast.position.set(-7.2, gY + 8.5, sz);
        mast.castShadow = true;
        sg.add(mast);

        // Floodlight bank
        addBox(sg, 1.4, 2.2, 4.2, -6.2, gY + 16.5, sz, matDarkSteel, false, false);
        addBox(sg, 0.25, 1.8, 3.8, -5.4, gY + 16.5, sz, matFloodLight, false, false);
      }

      colliders.push(
        makeRotatedBoxCollider(
          'src-track-bleachers',
          standX,
          standZ,
          standRot,
          -1.5,
          0,
          12.5,
          standL,
          foundBottom,
          gY + 6.5,
          { isRoof: true }
        )
      );
    }
  }

  // =========================================================================
  // 8. KENT RIDGE MRT STATION (CC24) — kr-mrt
  // =========================================================================
  {
    // Replace w1131873883 (Exit A entrance pavilion at 892.2, 260.1 right beside Kent Ridge MRT bus stop)
    const mrtB = world.buildings.find((b) => b.id === 'w1131873883');
    if (mrtB) replacedIds.add(mrtB.id);

    const obb: BuildingOBB = mrtB
      ? computeBuildingOBB(mrtB, terrain, 890.3, 193.7) // face Kent Ridge MRT bus stop & road
      : {
          cx: 892.2,
          cz: 260.1,
          length: 28,
          width: 22,
          rotY: 0.42,
          minY: 26,
          maxY: 28,
          midY: 27,
        };

    const g = new THREE.Group();
    g.position.set(obb.cx, 0, obb.cz);
    g.rotation.y = obb.rotY;
    root.add(g);

    const L = 26;
    const W = 18;
    const datumY = obb.maxY + 0.2;
    const foundBottom = obb.minY - 6.0;
    const foundH = Math.max(5, datumY - foundBottom);

    // Granite station entrance plaza base extending 6m below ground
    addBox(g, L + 4, foundH, W + 4, 0, foundBottom + foundH * 0.5, 0, matPlinth, true, true);
    addBox(g, L + 3.5, 0.28, W + 3.5, 0, datumY + 0.14, 0, matConcrete, false, true);

    // Recessed glowing escalator concourse stairwell box
    addBox(g, 13, 3.8, 10, 0, datumY + 1.9, -1.5, matDarkSteel, true, true);
    // Warm illuminated concourse portal opening facing +Z
    addBox(g, 9.5, 3.2, 0.35, 0, datumY + 1.8, 3.6, matFoyerGlass, false, false);
    // Stainless steel escalator side rails
    addBox(g, 0.35, 1.15, 5.2, -2.8, datumY + 0.75, 4.2, matSilverMetal, false, false);
    addBox(g, 0.35, 1.15, 5.2, 0, datumY + 0.75, 4.2, matSilverMetal, false, false);
    addBox(g, 0.35, 1.15, 5.2, 2.8, datumY + 0.75, 4.2, matSilverMetal, false, false);

    // Iconic Singapore MRT sweeping curved glass-and-steel wing canopy!
    const canopyGeo = new THREE.CylinderGeometry(12.5, 12.5, L + 2, 20, 1, true, -Math.PI * 0.28, Math.PI * 0.56);
    canopyGeo.rotateZ(Math.PI / 2);
    canopyGeo.scale(1, 0.34, 1);
    const canopyMesh = new THREE.Mesh(canopyGeo, matCanopyGlass);
    canopyMesh.position.set(0, datumY + 3.3, 0.5);
    canopyMesh.castShadow = true;
    g.add(canopyMesh);

    // Arched steel roof ribs + V-columns supporting the MRT glass canopy
    for (let i = -3; i <= 3; i++) {
      const ribGeo = new THREE.TorusGeometry(12.4, 0.22, 6, 18, Math.PI * 0.56);
      ribGeo.rotateZ(Math.PI * 0.22);
      ribGeo.rotateY(Math.PI / 2);
      ribGeo.scale(1, 0.34, 1);
      const rib = new THREE.Mesh(ribGeo, matSilverMetal);
      rib.position.set(i * 4.1, datumY + 3.3, 0.5);
      g.add(rib);

      if (Math.abs(i) === 3 || i === 0) {
        for (const sz of [-6.8, 7.6]) {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 5.6, 8), matDarkSteel);
          col.position.set(i * 4.1, datumY + 2.8, sz);
          col.castShadow = true;
          g.add(col);
        }
      }
    }

    // Under-canopy station LED strips
    addBox(g, L - 2, 0.14, 0.45, 0, datumY + 6.9, 0.5, matWarmStrip, false, false);

    // Signature Circle Line Orange/Yellow "CC24 Kent Ridge" MRT Fascia Signboard!
    const mrtTex = createMrtSignTexture();
    const mrtSignMat = new THREE.MeshStandardMaterial({
      map: mrtTex,
      roughness: 0.24,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: mrtTex,
      emissiveIntensity: 0.24,
    });
    glowTargets.push({ material: mrtSignMat, dayEmissive: 0.18, nightEmissive: 1.25 });

    // Overhead entrance fascia sign (readable from both sides)
    addBox(g, 16.5, 3.6, 0.65, 0, datumY + 5.8, 8.2, mrtSignMat, true, false);
    // Signature Circle Line orange portal frame accent
    addBox(g, 17.2, 0.4, 0.78, 0, datumY + 3.85, 8.2, matMrtOrange, false, false);

    // Tall freestanding Singapore MRT roadside totem pylon facing Lower Kent Ridge Rd!
    const pylonX = 890.5;
    const pylonZ = 224.0;
    const pylonY = terrain.getGroundHeight(pylonX, pylonZ);
    const pylonG = new THREE.Group();
    pylonG.position.set(pylonX, 0, pylonZ);
    pylonG.rotation.y = -0.58;
    root.add(pylonG);

    addBox(pylonG, 2.8, 12.5, 0.9, 0, pylonY + 2.25, 0, matDarkSteel, true, true);
    addBox(pylonG, 3.0, 1.4, 0.96, 0, pylonY + 7.6, 0, matMrtOrange, false, false);
    const pylonSign = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.0, 0.45), mrtSignMat);
    pylonSign.position.set(0, pylonY + 6.0, 0);
    pylonG.add(pylonSign);

    colliders.push(
      makeRotatedBoxCollider(
        'kr-mrt-station',
        obb.cx,
        obb.cz,
        obb.rotY,
        0,
        -1.5,
        14,
        11,
        foundBottom,
        datumY + 7.4,
        { isRoof: true }
      )
    );
  }

  // =========================================================================
  // 9. ICONIC CANTEEN PAVILIONS AT ALL 6 WORLD CANTEENS
  // =========================================================================
  {
    // Verified open plaza offsets (6m+ clearance from all buildings) near each canteen waypoint
    const preferredOffsets: Record<string, [number, number]> = {
      'the-deck': [22.5, 13.0],
      'techno-edge': [0, 0],
      frontier: [-17.4, -4.7],
      'fine-food': [-12.0, -20.8],
      flavours: [0, 0],
      'the-terrace': [-13, 12],
    };

    const umbrellaColors = [0xd95d39, 0xef7c00, 0x1b8a8f, 0x003d7c, 0xd49b2b];
    const umbrellaMats = umbrellaColors.map(
      (hex) =>
        new THREE.MeshStandardMaterial({
          color: hex,
          roughness: 0.65,
          metalness: 0.05,
        })
    );
    const cafeGlowMat = makeLightStrip(0xffdf9e, 2.1);

    // Filter non-replaced buildings for safety clearance check
    const activeBuildings = world.buildings.filter((b) => !replacedIds.has(b.id));

    for (let cIdx = 0; cIdx < world.canteens.length; cIdx++) {
      const c = world.canteens[cIdx];
      const pref = preferredOffsets[c.id] ?? [0, 0];
      let px = c.x + pref[0];
      let pz = c.z + pref[1];

      // Safety fallback if offset still lands inside any non-replaced OSM building
      const isBlocked = (tx: number, tz: number) =>
        activeBuildings.some((b) => pointInPoly(tx, tz, b.poly));

      if (isBlocked(px, pz)) {
        const candidates: [number, number][] = [
          [0, 0],
          [14, 0],
          [-14, 0],
          [0, 14],
          [0, -14],
          [14, 14],
          [-14, 14],
          [14, -14],
          [-14, -14],
        ];
        for (const [dx, dz] of candidates) {
          if (!isBlocked(c.x + dx, c.z + dz)) {
            px = c.x + dx;
            pz = c.z + dz;
            break;
          }
        }
      }

      const gY = terrain.getGroundHeight(px, pz);
      const padTopY = gY + 0.35;
      const padBottom = gY - 5.5;
      const cg = new THREE.Group();
      cg.position.set(px, 0, pz);
      cg.rotation.y = (cIdx * 0.55) % (Math.PI * 2);
      root.add(cg);

      // Level stone dining terrace pad extending 5.5m into hillside
      const padW = 14.5;
      const padD = 11.5;
      addBox(cg, padW, padTopY - padBottom, padD, 0, (padTopY + padBottom) * 0.5, 0, matWarmConcrete, true, true);

      // Recognizable Shaded Timber-and-Steel Canteen Pavilion Archway
      const pavH = 4.4;
      for (const sx of [-5.8, 5.8]) {
        for (const sz of [-2.4, 2.4]) {
          addBox(cg, 0.32, pavH, 0.32, sx, padTopY + pavH * 0.5, sz, matDarkSteel, true, false);
        }
      }
      // Slatted tropical timber pergola roof
      addBox(cg, 12.8, 0.28, 5.6, 0, padTopY + pavH + 0.14, 0, matDarkSteel, true, true);
      for (let slat = -5; slat <= 5; slat++) {
        addBox(cg, 0.35, 0.16, 5.8, slat * 1.15, padTopY + pavH + 0.32, 0, matTimber, false, true);
      }

      // Warm glowing café festoon light bulbs under the pergola
      for (let b = -3; b <= 3; b++) {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), cafeGlowMat);
        bulb.position.set(b * 1.7, padTopY + pavH - 0.18, 0);
        cg.add(bulb);
      }

      // Crisp Illuminated Canteen Signboard (readable from both sides!)
      const signTex = createSignTexture(c.name.toUpperCase(), `${c.area.toUpperCase()} · CANTEEN`, {
        bg: '#1c2430',
        fg: '#ffffff',
        accent: '#ef7c00',
        accentSide: 'bottom',
        width: 1024,
        height: 256,
        titleSize: 82,
      });
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex,
        roughness: 0.28,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: signTex,
        emissiveIntensity: 0.18,
      });
      glowTargets.push({ material: signMat, dayEmissive: 0.14, nightEmissive: 1.05 });

      const signBox = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.0, 0.35), signMat);
      signBox.position.set(0, padTopY + pavH + 1.35, 2.65);
      cg.add(signBox);

      // Outdoor Umbrella Seating Cluster (4 colorful umbrella tables + stools)
      const tableCoords: [number, number][] = [
        [-4.2, 3.8],
        [0, 4.1],
        [4.2, 3.8],
        [-2.8, -3.9],
        [2.8, -3.9],
      ];
      tableCoords.forEach(([tx, tz], tIdx) => {
        const uMat = umbrellaMats[(cIdx + tIdx) % umbrellaMats.length];
        // Table pedestal & timber tabletop
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.78, 6), matDarkSteel);
        stem.position.set(tx, padTopY + 0.39, tz);
        cg.add(stem);

        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.1, 10), matTimber);
        top.position.set(tx, padTopY + 0.82, tz);
        top.castShadow = true;
        top.receiveShadow = true;
        cg.add(top);

        // Umbrella pole + bright conical shade canopy
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.55, 6), matSilverMetal);
        pole.position.set(tx, padTopY + 1.65, tz);
        cg.add(pole);

        const cone = new THREE.Mesh(new THREE.ConeGeometry(1.75, 0.65, 8), uMat);
        cone.position.set(tx, padTopY + 2.9, tz);
        cone.castShadow = true;
        cone.receiveShadow = true;
        cg.add(cone);

        // Pair of outdoor benches beside each table
        addBox(cg, 1.3, 0.45, 0.38, tx, padTopY + 0.22, tz + 1.15, matConcrete, false, true);
        addBox(cg, 1.3, 0.45, 0.38, tx, padTopY + 0.22, tz - 1.15, matConcrete, false, true);
      });

      // Walkable canteen pad collider
      colliders.push(
        makeRotatedBoxCollider(
          `canteen-pad-${c.id}`,
          px,
          pz,
          cg.rotation.y,
          0,
          0,
          padW,
          padD,
          padBottom,
          padTopY,
          { isRoof: true }
        )
      );
    }
  }

  // -------------------------------------------------------------------------
  // Animated dusk/night lighting & water shimmer update
  // -------------------------------------------------------------------------
  let elapsed = 0;

  function update(dt: number, nightFactor: number): void {
    elapsed += dt;
    const nf = Math.max(0, Math.min(1, nightFactor));

    for (const gt of glowTargets) {
      let target = gt.dayEmissive + (gt.nightEmissive - gt.dayEmissive) * nf;
      if (gt.pulseSpeed) {
        const wave = 0.5 + 0.5 * Math.sin(elapsed * gt.pulseSpeed + (gt.pulsePhase ?? 0));
        const minF = gt.pulseMin ?? 0.6;
        target *= minF + (1 - minF) * wave;
      }
      gt.material.emissiveIntensity = target;
    }

    for (const wt of waterTargets) {
      wt.texture.offset.x = (wt.texture.offset.x + dt * wt.speedX) % 1;
      wt.texture.offset.y = (wt.texture.offset.y + dt * wt.speedY) % 1;
      const shimmer = 0.9 + 0.1 * Math.sin(elapsed * 2.2);
      wt.material.emissiveIntensity =
        (wt.baseEmissive + (wt.nightEmissive - wt.baseEmissive) * nf) * shimmer;
    }
  }

  return { replacedIds, colliders, update };
}
