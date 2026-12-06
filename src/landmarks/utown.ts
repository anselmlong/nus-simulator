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
  length: number; // local X span
  width: number;  // local Z span
  rotY: number;   // Three.js Y rotation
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

  return {
    minY,
    maxY,
    midY: (minY + maxY) * 0.5,
  };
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

  // In Three.js: local +X -> (cos(rotY), -sin(rotY)), local +Z -> (sin(rotY), cos(rotY))
  // With rotY = -bestAng: local +X = (ca, sa), local +Z = (-sa, ca)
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
      ctx.fillRect(0, 0, Math.round(w * 0.045), h);
    } else if (opts.accentSide === 'top') {
      ctx.fillRect(0, 0, w, Math.round(h * 0.12));
    } else {
      ctx.fillRect(0, Math.round(h * 0.86), w, Math.round(h * 0.14));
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
    ctx.globalAlpha = 0.22 + ((y % 32 === 0) ? 0.14 : 0);
    ctx.beginPath();
    for (let x = 0; x <= size; x += 8) {
      const wy = y + Math.sin((x / size) * Math.PI * 4 + y * 0.15) * 4.5;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }

  ctx.globalAlpha = 0.16;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 42; i++) {
    const rx = (i * 53) % size;
    const ry = (i * 97) % size;
    ctx.beginPath();
    ctx.ellipse(rx, ry, 10 + (i % 8), 2.2, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(3, 6);
  return tex;
}

function createHelipadTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#3c424c';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#f5b82e';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.39, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 132px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('H', size / 2, size / 2 + 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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
// Main UTown Builder
// ---------------------------------------------------------------------------

export function buildUtownLandmarks(
  scene: THREE.Scene,
  world: WorldData,
  terrain: TerrainQuery
): LandmarkBuildResult {
  const root = new THREE.Group();
  root.name = 'nus-landmarks-utown';
  scene.add(root);

  const replacedIds = new Set<string>();
  const colliders: ColliderBox[] = [];
  const glowTargets: GlowTarget[] = [];
  const waterTargets: WaterTarget[] = [];

  // Shared architectural material palette
  const matConcrete = new THREE.MeshStandardMaterial({
    color: 0xe6e3dc,
    roughness: 0.82,
    metalness: 0.05,
  });
  const matPlinth = new THREE.MeshStandardMaterial({
    color: 0xa6a39c,
    roughness: 0.9,
    metalness: 0.04,
  });
  const matWhiteRoof = new THREE.MeshStandardMaterial({
    color: 0xf4f5f7,
    roughness: 0.45,
    metalness: 0.18,
  });
  const matSilverMetal = new THREE.MeshStandardMaterial({
    color: 0xc9d2dc,
    roughness: 0.34,
    metalness: 0.68,
  });
  const matDarkSteel = new THREE.MeshStandardMaterial({
    color: 0x262d38,
    roughness: 0.42,
    metalness: 0.72,
  });
  const matTimber = new THREE.MeshStandardMaterial({
    color: 0xa97244,
    roughness: 0.72,
    metalness: 0.04,
  });
  const matGreenery = new THREE.MeshStandardMaterial({
    color: 0x3b7a47,
    roughness: 0.88,
    metalness: 0.02,
  });
  const matNusBlue = new THREE.MeshStandardMaterial({
    color: 0x003d7c,
    roughness: 0.45,
    metalness: 0.15,
  });
  const matNusOrange = new THREE.MeshStandardMaterial({
    color: 0xef7c00,
    roughness: 0.42,
    metalness: 0.12,
  });
  const matRoadDeck = new THREE.MeshStandardMaterial({
    color: 0x3f434a,
    roughness: 0.88,
    metalness: 0.05,
  });
  const matWalkwayDeck = new THREE.MeshStandardMaterial({
    color: 0xd9d4c7,
    roughness: 0.82,
    metalness: 0.04,
  });
  const matGlassRail = new THREE.MeshStandardMaterial({
    color: 0x9ed2ea,
    roughness: 0.14,
    metalness: 0.2,
    transparent: true,
    opacity: 0.42,
  });
  const matCanopyGlass = new THREE.MeshStandardMaterial({
    color: 0xdbeeff,
    roughness: 0.18,
    metalness: 0.18,
    transparent: true,
    opacity: 0.58,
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
      metalness: 0.52,
      emissive: new THREE.Color(emissiveColor),
      emissiveIntensity: 0.04,
    });
    glowTargets.push({
      material: mat,
      dayEmissive: 0.03,
      nightEmissive: nightIntensity,
      pulseSpeed: 0.4,
      pulsePhase: phase,
      pulseMin: 0.88,
    });
    return mat;
  };

  const makeWarmLightStrip = (
    color = 0xffe4b3,
    nightIntensity = 1.6
  ): THREE.MeshStandardMaterial => {
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.3,
      metalness: 0.1,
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

  const matWarmGlass = makeGlowGlass(0x4b7496, 0xffcc7a, 1.05, 0.3);
  const matCoolLabGlass = makeGlowGlass(0x3a648a, 0x8fd2ff, 0.92, 1.8);
  const matWarmLabGlass = makeGlowGlass(0x466d8c, 0xffd796, 1.08, 3.1);
  const matSoffitLight = makeWarmLightStrip(0xffe1a8, 1.7);
  const matBridgeLed = makeWarmLightStrip(0xffdda1, 1.85);

  const townGreenX = -358.8;
  const townGreenZ = -932.4;

  // Helper to lookup landmark buildings
  const findByLandmark = (tag: string): BuildingDef[] =>
    world.buildings.filter((b) => b.landmark === tag);

  // =========================================================================
  // 1. EDUCATION RESOURCE CENTRE (ERC) — utown-erc
  // =========================================================================
  {
    const ercList = findByLandmark('utown-erc');
    const b = ercList[0];
    if (b) replacedIds.add(b.id);

    const obb: BuildingOBB = b
      ? computeBuildingOBB(b, terrain, townGreenX, townGreenZ)
      : {
          cx: -390.1,
          cz: -1039.8,
          length: 112,
          width: 68,
          rotY: -1.16,
          minY: 4,
          maxY: 18,
          midY: 11,
        };

    const g = new THREE.Group();
    g.position.set(obb.cx, 0, obb.cz);
    g.rotation.y = obb.rotY;
    root.add(g);

    const L = Math.min(obb.length * 0.9, 108);
    const W = Math.min(obb.width * 0.84, 58);
    const datumY = obb.maxY - 1.2;
    const foundBottom = obb.minY - 6.0;
    const foundH = Math.max(4, datumY - foundBottom);

    // Deep retaining plinth so ERC never floats on the UTown slope
    addBox(g, L, foundH, W, 0, foundBottom + foundH * 0.5, 0, matPlinth, true, true);

    // Main terraced 4-storey learning block (stepping back from Town Green +Z)
    const floorH = 4.1;
    const levels = 4;
    for (let i = 0; i < levels; i++) {
      const y0 = datumY + i * floorH;
      const tierW = W * (0.74 - i * 0.045);
      const tierZ = -W * 0.13 - i * 2.4;
      const tierL = L * (0.94 - i * 0.015);

      // Floor slab with deep cantilevered terrace balcony facing +Z
      addBox(g, tierL, 0.55, tierW + 4.2, 0, y0 + 0.28, tierZ + 1.8, matConcrete, true, true);

      // Recessed blue-tinted glass study band
      addBox(g, tierL - 2.2, floorH - 0.85, tierW - 1.2, 0, y0 + floorH * 0.52, tierZ, matWarmGlass, true, false);

      // Vertical dark steel mullions along front glass band
      const mullionCount = 12;
      for (let m = 0; m <= mullionCount; m++) {
        const mx = -tierL * 0.47 + (tierL * 0.94 * m) / mullionCount;
        addBox(
          g,
          0.28,
          floorH - 0.65,
          0.45,
          mx,
          y0 + floorH * 0.52,
          tierZ + (tierW - 1.0) * 0.5,
          matDarkSteel,
          false,
          false
        );
      }

      // Lush tropical planter edge along each stepped terrace
      addBox(g, tierL - 4, 0.65, 1.3, 0, y0 + 0.88, tierZ + tierW * 0.5 + 3.1, matGreenery, false, true);

      // Glass balustrade along terrace
      addBox(g, tierL - 2, 1.05, 0.12, 0, y0 + 1.05, tierZ + tierW * 0.5 + 3.8, matGlassRail, false, false);
    }

    // Iconic sweeping cantilevered overhanging roof canopy
    const roofBaseY = datumY + levels * floorH;
    const canopyL = L * 1.02;
    const canopyW = W * 0.86;
    addBox(g, canopyL, 0.85, canopyW, 0, roofBaseY + 0.5, -W * 0.02, matWhiteRoof, true, true);
    // Secondary aerodynamic upper silver cap tilted slightly toward Town Green
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(canopyL * 0.96, 0.55, canopyW * 1.08), matSilverMetal);
    roofCap.position.set(0, roofBaseY + 1.55, 1.8);
    roofCap.rotation.x = -0.045;
    roofCap.castShadow = true;
    roofCap.receiveShadow = true;
    g.add(roofCap);

    // Sculpted V-columns supporting the dramatic front roof overhang
    for (let c = -3; c <= 3; c++) {
      const cxPos = c * (L * 0.135);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, levels * floorH + 0.6, 8), matSilverMetal);
      col.position.set(cxPos, datumY + (levels * floorH) * 0.5, W * 0.34);
      col.rotation.x = 0.08;
      col.castShadow = true;
      g.add(col);
    }

    // Warm recessed under-canopy architectural light strips
    addBox(g, canopyL * 0.86, 0.14, 0.7, 0, roofBaseY + 0.02, W * 0.28, matSoffitLight, false, false);

    // Iconic stepped outdoor study amphitheatre stairs facing Town Green (+Z)
    const stepCount = 7;
    const amphL = L * 0.68;
    const amphStartZ = W * 0.18;
    const amphDepth = W * 0.36;
    const stepD = amphDepth / stepCount;
    for (let s = 0; s < stepCount; s++) {
      const frac = 1 - s / stepCount;
      const stepTopY = datumY + frac * 4.4;
      const stepH = Math.max(1.2, stepTopY - foundBottom);
      const sz = amphStartZ + s * stepD + stepD * 0.5;
      addBox(
        g,
        amphL + s * 1.6,
        stepH,
        stepD + 0.2,
        0,
        foundBottom + stepH * 0.5,
        sz,
        s % 2 === 0 ? matConcrete : matTimber,
        true,
        true
      );
      colliders.push(
        makeRotatedBoxCollider(
          `erc-amph-step-${s}`,
          obb.cx,
          obb.cz,
          obb.rotY,
          0,
          sz,
          amphL + s * 1.6,
          stepD + 0.2,
          foundBottom,
          stepTopY,
          { isRoof: true }
        )
      );
    }

    // ERC Fascia Sign facing Town Green
    const ercSignTex = createSignTexture('EDUCATION RESOURCE CENTRE', 'UNIVERSITY TOWN · NUS', {
      bg: '#13243b',
      fg: '#ffffff',
      accent: '#ef7c00',
      accentSide: 'left',
    });
    const ercSignMat = new THREE.MeshStandardMaterial({
      map: ercSignTex,
      roughness: 0.35,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: ercSignTex,
      emissiveIntensity: 0.15,
    });
    glowTargets.push({ material: ercSignMat, dayEmissive: 0.1, nightEmissive: 0.85 });
    addBox(g, 20, 3.0, 0.45, 0, roofBaseY + 0.65, W * 0.42, ercSignMat, false, false);

    // Main building body + walkable roof collider
    colliders.push(
      makeRotatedBoxCollider(
        'utown-erc-main',
        obb.cx,
        obb.cz,
        obb.rotY,
        0,
        -W * 0.12,
        L * 0.94,
        W * 0.72,
        foundBottom,
        roofBaseY + 1.4,
        { isRoof: true, isClimbable: true }
      )
    );
  }

  // =========================================================================
  // 2. STEPHEN RIADY CENTRE (SRC) — utown-src + Rooftop Infinity Pool
  // =========================================================================
  {
    const srcList = findByLandmark('utown-src');
    const b = srcList[0];
    if (b) replacedIds.add(b.id);

    const obb: BuildingOBB = b
      ? computeBuildingOBB(b, terrain, townGreenX, townGreenZ)
      : {
          cx: -435.7,
          cz: -892.5,
          length: 150,
          width: 96,
          rotY: 0.09,
          minY: 5,
          maxY: 22,
          midY: 14,
        };

    const g = new THREE.Group();
    g.position.set(obb.cx, 0, obb.cz);
    g.rotation.y = obb.rotY;
    root.add(g);

    const L = Math.min(obb.length * 0.76, 118);
    const W = Math.min(obb.width * 0.56, 86);
    const datumY = obb.maxY - 2.5;
    const foundBottom = obb.minY - 6.0;
    const foundH = Math.max(5, datumY - foundBottom);

    // Deep retaining concrete foundation
    addBox(g, L * 0.96, foundH, W * 0.9, 0, foundBottom + foundH * 0.5, 0, matPlinth, true, true);

    // Main 4-storey sports & student hub volume
    const srcH = 15.5;
    addBox(g, L * 0.88, srcH, W * 0.68, -L * 0.04, datumY + srcH * 0.5, -W * 0.08, matConcrete, true, true);

    // Iconic curved glass atrium drum facing Town Green (+Z / +X corner)
    const drumR = Math.min(W * 0.34, 24);
    const drumGeo = new THREE.CylinderGeometry(drumR, drumR * 1.04, srcH + 1.2, 24, 1, false, -Math.PI * 0.6, Math.PI * 1.2);
    const drumMesh = new THREE.Mesh(drumGeo, matWarmGlass);
    drumMesh.position.set(L * 0.24, datumY + (srcH + 1.2) * 0.5, W * 0.16);
    drumMesh.castShadow = true;
    drumMesh.receiveShadow = true;
    g.add(drumMesh);

    // Horizontal brushed aluminum sun-shading rings wrapping the curved atrium
    for (let r = 0; r < 5; r++) {
      const ringGeo = new THREE.CylinderGeometry(
        drumR + 0.9,
        drumR + 0.9,
        0.45,
        24,
        1,
        true,
        -Math.PI * 0.62,
        Math.PI * 1.24
      );
      const ring = new THREE.Mesh(ringGeo, matSilverMetal);
      ring.position.set(L * 0.24, datumY + 2.6 + r * 3.1, W * 0.16);
      g.add(ring);
    }

    // Sweeping cantilevered white roof over the curved atrium
    const capGeo = new THREE.CylinderGeometry(drumR + 4.0, drumR + 2.8, 0.9, 24);
    const capMesh = new THREE.Mesh(capGeo, matWhiteRoof);
    capMesh.position.set(L * 0.24, datumY + srcH + 1.6, W * 0.16);
    capMesh.castShadow = true;
    capMesh.receiveShadow = true;
    g.add(capMesh);

    // Ribbon window bands on main rectangular sports/hub wings
    for (let f = 0; f < 3; f++) {
      const fy = datumY + 3.2 + f * 4.2;
      addBox(g, L * 0.89, 2.2, W * 0.695, -L * 0.04, fy, -W * 0.08, matWarmGlass, false, false);
      addBox(g, L * 0.91, 0.42, W * 0.72, -L * 0.04, fy + 1.35, -W * 0.08, matWhiteRoof, false, true);
    }

    // Flavours food court colonnade terrace facing Town Green
    addBox(g, L * 0.52, 0.5, 14, -L * 0.12, datumY + 0.25, W * 0.34, matWalkwayDeck, true, true);
    addBox(g, L * 0.52, 0.55, 12, -L * 0.12, datumY + 4.8, W * 0.32, matTimber, true, true);
    addBox(g, L * 0.46, 0.14, 0.6, -L * 0.12, datumY + 4.48, W * 0.36, matSoffitLight, false, false);
    for (let i = -3; i <= 3; i++) {
      addBox(g, 0.6, 4.5, 0.6, -L * 0.12 + i * (L * 0.075), datumY + 2.35, W * 0.42, matConcrete, true, true);
    }

    // SRC Sign
    const srcSignTex = createSignTexture('STEPHEN RIADY CENTRE', 'SPORTS · ARTS · FLAVOURS @ UTOWN', {
      bg: '#0d2b4e',
      fg: '#ffffff',
      accent: '#28c7e0',
      accentSide: 'bottom',
    });
    const srcSignMat = new THREE.MeshStandardMaterial({
      map: srcSignTex,
      roughness: 0.35,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: srcSignTex,
      emissiveIntensity: 0.15,
    });
    glowTargets.push({ material: srcSignMat, dayEmissive: 0.1, nightEmissive: 0.85 });
    addBox(g, 20, 2.8, 0.4, L * 0.15, datumY + srcH + 2.6, W * 0.44, srcSignMat, false, false);

    // Main SRC walkable roof & building collider
    colliders.push(
      makeRotatedBoxCollider(
        'utown-src-main',
        obb.cx,
        obb.cz,
        obb.rotY,
        -L * 0.04,
        -W * 0.08,
        L * 0.88,
        W * 0.68,
        foundBottom,
        datumY + srcH,
        { isRoof: true, isClimbable: true }
      )
    );
    colliders.push(
      makeRotatedBoxCollider(
        'utown-src-atrium',
        obb.cx,
        obb.cz,
        obb.rotY,
        L * 0.24,
        W * 0.16,
        drumR * 2,
        drumR * 2,
        foundBottom,
        datumY + srcH + 2.0,
        { isRoof: true }
      )
    );

    // --- Famous SRC Rooftop Infinity Pool Deck (placed at real OSM pool coords -446, -952) ---
    const poolX = -446.0;
    const poolZ = -952.5;
    const poolGround = terrain.getGroundHeight(poolX, poolZ);
    const poolDeckY = Math.max(datumY + srcH + 0.4, poolGround + 10.5);
    const poolGroup = new THREE.Group();
    poolGroup.position.set(poolX, 0, poolZ);
    poolGroup.rotation.y = 0.08;
    root.add(poolGroup);

    const deckW = 24;
    const deckD = 44;
    const pBottom = poolGround - 6.0;
    const pSupportH = poolDeckY - pBottom;

    // Architectural concrete support podium beneath infinity pool deck
    addBox(poolGroup, deckW - 1.2, pSupportH, deckD - 1.2, 0, pBottom + pSupportH * 0.5, 0, matConcrete, true, true);
    // Warm timber sundeck rim overhanging slightly
    addBox(poolGroup, deckW + 2.2, 0.8, deckD + 2.2, 0, poolDeckY - 0.1, 0, matTimber, true, true);

    // Bright cyan shimmering infinity pool basin
    const waterTex = createWaterRippleTexture('#14c4e8', '#aaf6ff');
    const poolWaterMat = new THREE.MeshStandardMaterial({
      color: 0x1ee0ff,
      map: waterTex,
      roughness: 0.12,
      metalness: 0.22,
      emissive: new THREE.Color(0x00b4db),
      emissiveIntensity: 0.16,
    });
    waterTargets.push({
      material: poolWaterMat,
      texture: waterTex,
      speedX: 0.06,
      speedY: 0.09,
      baseEmissive: 0.16,
      nightEmissive: 0.92,
    });

    const waterW = 15.5;
    const waterD = 34.5;
    const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(waterW, waterD), poolWaterMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.set(1.2, poolDeckY + 0.42, 0);
    waterMesh.receiveShadow = true;
    poolGroup.add(waterMesh);

    // Crisp white pool lane lines & infinity glass weir edge overlooking Town Green (+X)
    const matLane = new THREE.MeshStandardMaterial({ color: 0xf4fcff, roughness: 0.4 });
    for (let l = -2; l <= 2; l++) {
      addBox(poolGroup, 0.18, 0.04, waterD - 2.4, 1.2 + l * 2.7, poolDeckY + 0.44, 0, matLane, false, false);
    }
    // Infinity waterfall glass edge on east (+X) side
    addBox(poolGroup, 0.25, 1.15, waterD + 0.6, 1.2 + waterW * 0.5 + 0.2, poolDeckY + 0.3, 0, matGlassRail, false, false);
    // Sun loungers on west timber sundeck
    for (let i = -3; i <= 3; i++) {
      addBox(poolGroup, 2.2, 0.38, 0.85, -8.8, poolDeckY + 0.5, i * 4.5, matWhiteRoof, false, true);
    }

    // Walkable rooftop infinity pool deck collider
    colliders.push(
      makeRotatedBoxCollider(
        'utown-src-infinity-pool',
        poolX,
        poolZ,
        0.08,
        0,
        0,
        deckW + 2.0,
        deckD + 2.0,
        pBottom,
        poolDeckY + 0.32,
        { isRoof: true }
      )
    );
  }

  // =========================================================================
  // 3. CREATE TOWER (16-storey icon) & RESEARCH WING — utown-create
  // =========================================================================
  {
    const createBuildings = findByLandmark('utown-create');
    const towerB = createBuildings.find((b) => b.height >= 40) ?? createBuildings[0];
    const wingB = createBuildings.find((b) => b.id !== towerB?.id);

    for (const cb of createBuildings) replacedIds.add(cb.id);

    // --- CREATE Tower (16 storeys, ~66m tall) ---
    const tObb: BuildingOBB = towerB
      ? computeBuildingOBB(towerB, terrain, townGreenX, townGreenZ)
      : {
          cx: -311.3,
          cz: -806.1,
          length: 56,
          width: 44,
          rotY: -2.18,
          minY: 12,
          maxY: 20,
          midY: 16,
        };

    const tg = new THREE.Group();
    tg.position.set(tObb.cx, 0, tObb.cz);
    tg.rotation.y = tObb.rotY;
    root.add(tg);

    const tL = Math.min(tObb.length * 0.82, 46);
    const tW = Math.min(tObb.width * 0.44, 34);
    const datumY = tObb.maxY - 1.5;
    const foundBottom = tObb.minY - 6.0;
    const foundH = Math.max(5, datumY - foundBottom);

    // Deep granite podium base
    addBox(tg, tL + 6, foundH + 4.5, tW + 6, 0, foundBottom + (foundH + 4.5) * 0.5, 0, matPlinth, true, true);

    const towerFloors = 16;
    const floorH = 3.9;
    const towerTopY = datumY + 4.5 + towerFloors * floorH;

    // Sleek central concrete core & alternating warm/cool glowing lab floors
    for (let f = 0; f < towerFloors; f++) {
      const fy = datumY + 4.5 + f * floorH;
      const isWarm = f % 3 === 0 || f === 14;
      const isRefuge = f === 7; // mid-tower sky garden terrace
      if (isRefuge) {
        addBox(tg, tL * 0.86, floorH, tW * 0.82, 0, fy + floorH * 0.5, 0, matDarkSteel, true, true);
        addBox(tg, tL + 1.2, 0.55, tW + 1.2, 0, fy + 0.3, 0, matConcrete, true, true);
        addBox(tg, tL - 2, 0.9, 1.4, 0, fy + 0.95, tW * 0.48, matGreenery, false, true);
        addBox(tg, tL - 2, 0.9, 1.4, 0, fy + 0.95, -tW * 0.48, matGreenery, false, true);
      } else {
        addBox(
          tg,
          tL,
          floorH - 0.55,
          tW,
          0,
          fy + floorH * 0.5,
          0,
          isWarm ? matWarmLabGlass : matCoolLabGlass,
          true,
          false
        );
        // Horizontal architectural slab band
        addBox(tg, tL + 1.1, 0.55, tW + 1.1, 0, fy + floorH - 0.25, 0, matSilverMetal, false, true);
      }
    }

    // Vertical brise-soleil aluminum sun-shading fins via InstancedMesh
    const finGeo = new THREE.BoxGeometry(0.28, towerFloors * floorH, 1.35);
    const finsPerSide = 14;
    const totalFins = finsPerSide * 2;
    const finInst = new THREE.InstancedMesh(finGeo, matSilverMetal, totalFins);
    finInst.castShadow = false;
    finInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    let idx = 0;
    const finCenterY = datumY + 4.5 + (towerFloors * floorH) * 0.5;
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < finsPerSide; i++) {
        const fx = -tL * 0.46 + (tL * 0.92 * i) / (finsPerSide - 1);
        dummy.position.set(fx, finCenterY, side * (tW * 0.5 + 0.6));
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        finInst.setMatrixAt(idx++, dummy.matrix);
      }
    }
    finInst.instanceMatrix.needsUpdate = true;
    tg.add(finInst);

    // Sculpted rooftop crown, helipad & aviation beacon spires
    addBox(tg, tL + 2.4, 2.2, tW + 2.4, 0, towerTopY + 1.1, 0, matWhiteRoof, true, true);
    const heliTex = createHelipadTexture();
    const heliMat = new THREE.MeshStandardMaterial({ map: heliTex, roughness: 0.72 });
    const heliPad = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.0, 0.45, 24), heliMat);
    heliPad.position.set(0, towerTopY + 2.42, 0);
    heliPad.receiveShadow = true;
    tg.add(heliPad);

    // Twin sleek spires + pulsing aviation beacon lights
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xff3b2f,
      emissive: new THREE.Color(0xff2a1f),
      emissiveIntensity: 0.6,
      roughness: 0.2,
    });
    glowTargets.push({
      material: beaconMat,
      dayEmissive: 0.35,
      nightEmissive: 2.8,
      pulseSpeed: 3.2,
      pulsePhase: 0,
      pulseMin: 0.15,
    });

    for (const sx of [-tL * 0.36, tL * 0.36]) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.42, 11, 8), matSilverMetal);
      spire.position.set(sx, towerTopY + 7.5, -tW * 0.28);
      tg.add(spire);

      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 8), beaconMat);
      beacon.position.set(sx, towerTopY + 13.2, -tW * 0.28);
      tg.add(beacon);
    }

    // CREATE Sign high on tower facade
    const createSignTex = createSignTexture('CREATE', 'CAMPUS FOR RESEARCH EXCELLENCE', {
      bg: '#0c2340',
      fg: '#ffffff',
      accent: '#00b4db',
      accentSide: 'bottom',
    });
    const createSignMat = new THREE.MeshStandardMaterial({
      map: createSignTex,
      roughness: 0.3,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: createSignTex,
      emissiveIntensity: 0.2,
    });
    glowTargets.push({ material: createSignMat, dayEmissive: 0.12, nightEmissive: 1.0 });
    addBox(tg, 18, 3.2, 0.4, 0, towerTopY - 0.2, tW * 0.5 + 1.45, createSignMat, false, false);
    addBox(tg, 18, 3.2, 0.4, 0, towerTopY - 0.2, -(tW * 0.5 + 1.45), createSignMat, false, false);

    colliders.push(
      makeRotatedBoxCollider(
        'utown-create-tower',
        tObb.cx,
        tObb.cz,
        tObb.rotY,
        0,
        0,
        tL + 2.0,
        tW + 2.0,
        foundBottom,
        towerTopY + 2.5,
        { isRoof: true, isClimbable: true }
      )
    );

    // --- CREATE Horizontal Research Wing (w420847275) ---
    if (wingB) {
      const wObb = computeBuildingOBB(wingB, terrain, townGreenX, townGreenZ);
      const wg = new THREE.Group();
      wg.position.set(wObb.cx, 0, wObb.cz);
      wg.rotation.y = wObb.rotY;
      root.add(wg);

      const wL = Math.min(wObb.length * 0.72, 78);
      const wW = Math.min(wObb.width * 0.52, 54);
      const wDatum = wObb.maxY - 1.2;
      const wBottom = wObb.minY - 6.0;
      const wFoundH = Math.max(4, wDatum - wBottom);
      const wingH = 22.0;

      addBox(wg, wL, wFoundH, wW, 0, wBottom + wFoundH * 0.5, 0, matPlinth, true, true);
      // Two parallel research bars linked by glass atrium
      addBox(wg, wL, wingH, wW * 0.36, 0, wDatum + wingH * 0.5, -wW * 0.28, matCoolLabGlass, true, false);
      addBox(wg, wL, wingH - 4, wW * 0.34, 0, wDatum + (wingH - 4) * 0.5, wW * 0.28, matWarmLabGlass, true, false);
      // Central sky-bridge & courtyard link
      addBox(wg, wL * 0.42, 6, wW * 0.3, 0, wDatum + 13, 0, matSilverMetal, true, true);
      // Crisp horizontal brise-soleil overhangs
      for (let fl = 0; fl < 6; fl++) {
        const ly = wDatum + 3.6 + fl * 3.6;
        addBox(wg, wL + 1.4, 0.45, wW * 0.38, 0, ly, -wW * 0.28, matWhiteRoof, false, true);
        if (fl < 5) {
          addBox(wg, wL + 1.4, 0.45, wW * 0.36, 0, ly, wW * 0.28, matWhiteRoof, false, true);
        }
      }
      // Roof garden strip
      addBox(wg, wL * 0.84, 0.6, wW * 0.26, 0, wDatum + wingH + 0.3, -wW * 0.28, matGreenery, false, true);

      colliders.push(
        makeRotatedBoxCollider(
          'utown-create-wing-a',
          wObb.cx,
          wObb.cz,
          wObb.rotY,
          0,
          -wW * 0.28,
          wL,
          wW * 0.36,
          wBottom,
          wDatum + wingH,
          { isRoof: true, isClimbable: true }
        )
      );
      colliders.push(
        makeRotatedBoxCollider(
          'utown-create-wing-b',
          wObb.cx,
          wObb.cz,
          wObb.rotY,
          0,
          wW * 0.28,
          wL,
          wW * 0.34,
          wBottom,
          wDatum + wingH - 4,
          { isRoof: true, isClimbable: true }
        )
      );
    }
  }

  // =========================================================================
  // 4. UTOWN TOWN GREEN PLAZA, REFLECTION POOL & MONUMENT SIGNAGE
  // =========================================================================
  {
    const plazaGroup = new THREE.Group();
    root.add(plazaGroup);

    // --- Crisp stepped concrete seating terraces overlooking Town Green (north-west edge) ---
    const seatX = -384;
    const seatZ = -964;
    const seatRot = 0.56;
    const seatBaseY = terrain.getGroundHeight(seatX, seatZ);
    const seatG = new THREE.Group();
    seatG.position.set(seatX, 0, seatZ);
    seatG.rotation.y = seatRot;
    plazaGroup.add(seatG);

    for (let s = 0; s < 4; s++) {
      const topY = seatBaseY + (4 - s) * 0.65;
      const bottomY = seatBaseY - 5.5;
      const h = topY - bottomY;
      const sz = s * 1.9;
      addBox(seatG, 46 - s * 2, h, 1.95, 0, bottomY + h * 0.5, sz, s % 2 === 0 ? matConcrete : matWalkwayDeck, true, true);
      colliders.push(
        makeRotatedBoxCollider(
          `utown-green-step-${s}`,
          seatX,
          seatZ,
          seatRot,
          0,
          sz,
          46 - s * 2,
          1.95,
          bottomY,
          topY,
          { isRoof: true }
        )
      );
    }

    // --- Shallow Reflection Water Feature at south-east Town Green plaza ---
    const refX = -336;
    const refZ = -868;
    const refRot = 0.62;
    const refGroundY = terrain.getGroundHeight(refX, refZ);
    const refTopY = refGroundY + 0.55;
    const refBottomY = refGroundY - 5.5;
    const refG = new THREE.Group();
    refG.position.set(refX, 0, refZ);
    refG.rotation.y = refRot;
    plazaGroup.add(refG);

    const basinL = 28;
    const basinW = 9.5;
    // Dark granite coping & foundation
    addBox(refG, basinL + 1.6, refTopY - refBottomY, basinW + 1.6, 0, (refTopY + refBottomY) * 0.5, 0, matDarkSteel, true, true);
    // White architectural promenade border
    addBox(refG, basinL + 4.2, 0.35, basinW + 4.2, 0, refTopY - 0.32, 0, matWalkwayDeck, false, true);

    const reflectTex = createWaterRippleTexture('#1c7ca6', '#a8ecff');
    reflectTex.repeat.set(5, 2);
    const reflectMat = new THREE.MeshStandardMaterial({
      color: 0x3ec6e8,
      map: reflectTex,
      roughness: 0.08,
      metalness: 0.45,
      emissive: new THREE.Color(0x168aad),
      emissiveIntensity: 0.12,
    });
    waterTargets.push({
      material: reflectMat,
      texture: reflectTex,
      speedX: 0.04,
      speedY: -0.05,
      baseEmissive: 0.12,
      nightEmissive: 0.78,
    });
    const refPlane = new THREE.Mesh(new THREE.PlaneGeometry(basinL, basinW), reflectMat);
    refPlane.rotation.x = -Math.PI / 2;
    refPlane.position.set(0, refTopY + 0.06, 0);
    refPlane.receiveShadow = true;
    refG.add(refPlane);

    // Stepping stones across the shallow reflection pool!
    for (let i = -2; i <= 2; i++) {
      addBox(refG, 1.7, 0.22, 1.7, i * 4.2, refTopY + 0.08, 0, matConcrete, false, true);
    }

    // --- Iconic "NUS · UNIVERSITY TOWN" Architectural Monument Sign (south-east entry) ---
    const monX = -316;
    const monZ = -855;
    const monRot = 0.72; // faces south-east toward College Link / CREATE approach
    const monGroundY = terrain.getGroundHeight(monX, monZ);
    const monG = new THREE.Group();
    monG.position.set(monX, 0, monZ);
    monG.rotation.y = monRot;
    plazaGroup.add(monG);

    const monBottom = monGroundY - 5.5;
    const monPlinthH = monGroundY + 0.85 - monBottom;
    // Granite pedestal extending 5.5m below ground
    addBox(monG, 15.5, monPlinthH, 3.6, 0, monBottom + monPlinthH * 0.5, 0, matPlinth, true, true);
    // NUS Orange vertical architectural accent blade
    addBox(monG, 1.4, 5.2, 1.35, -6.4, monGroundY + 3.4, 0, matNusOrange, true, true);
    // Main NUS Blue & brushed aluminum monument slab
    addBox(monG, 12.8, 3.6, 1.1, 0.7, monGroundY + 2.65, 0, matNusBlue, true, true);

    const monTex = createSignTexture('NUS · UNIVERSITY TOWN', 'LEARN · LIVE · PLAY', {
      bg: '#003d7c',
      fg: '#ffffff',
      accent: '#ef7c00',
      accentSide: 'bottom',
      width: 1024,
      height: 280,
      titleSize: 78,
    });
    const monSignMat = new THREE.MeshStandardMaterial({
      map: monTex,
      roughness: 0.28,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: monTex,
      emissiveIntensity: 0.18,
    });
    glowTargets.push({ material: monSignMat, dayEmissive: 0.12, nightEmissive: 1.05 });
    // Front & back sign faces so readable entering or leaving Town Green
    const frontSign = new THREE.Mesh(new THREE.PlaneGeometry(12.4, 3.35), monSignMat);
    frontSign.position.set(0.7, monGroundY + 2.65, 0.58);
    monG.add(frontSign);
    const backSign = new THREE.Mesh(new THREE.PlaneGeometry(12.4, 3.35), monSignMat);
    backSign.position.set(0.7, monGroundY + 2.65, -0.58);
    backSign.rotation.y = Math.PI;
    monG.add(backSign);

    // Ground uplight bar
    addBox(monG, 12.0, 0.14, 0.35, 0.7, monGroundY + 0.9, 1.15, matSoffitLight, false, false);

    colliders.push(
      makeRotatedBoxCollider(
        'utown-monument-sign',
        monX,
        monZ,
        monRot,
        0,
        0,
        15.5,
        3.6,
        monBottom,
        monGroundY + 4.8
      )
    );

    // Warm plaza bollard lights ringing the Town Green perimeter
    const bollardMat = makeWarmLightStrip(0xffe7b8, 2.0);
    const bollardPts: [number, number][] = [
      [-328, -860],
      [-348, -876],
      [-372, -888],
      [-392, -914],
      [-396, -944],
      [-370, -962],
      [-340, -948],
      [-324, -906],
    ];
    for (const [bx, bz] of bollardPts) {
      const by = terrain.getGroundHeight(bx, bz);
      addBox(plazaGroup, 0.38, 1.35, 0.38, bx, by + 0.55, bz, matDarkSteel, false, true);
      addBox(plazaGroup, 0.42, 0.36, 0.42, bx, by + 1.25, bz, bollardMat, false, false);
    }
  }

  // =========================================================================
  // 5. COLLEGE LINK BRIDGE OVER THE AYE
  // =========================================================================
  {
    // Follow the real OSM College Link alignment (w174771671) across the AYE
    const rawPts: [number, number][] = [
      [-228.7, -570.0],
      [-244.5, -603.2],
      [-260.3, -636.3],
      [-269.8, -664.5],
      [-272.2, -686.4],
      [-271.9, -699.6],
      [-268.1, -716.0],
      [-261.7, -730.1],
      [-249.7, -745.2],
      [-241.5, -752.0],
    ];

    // Resample smoothly along polyline for clean bridge segments & walkable colliders
    const cumLen: number[] = [0];
    for (let i = 1; i < rawPts.length; i++) {
      cumLen.push(
        cumLen[i - 1] + Math.hypot(rawPts[i][0] - rawPts[i - 1][0], rawPts[i][1] - rawPts[i - 1][1])
      );
    }
    const totalLen = cumLen[cumLen.length - 1];
    const startGroundY = terrain.getGroundHeight(rawPts[0][0], rawPts[0][1]);
    const endGroundY = terrain.getGroundHeight(rawPts[rawPts.length - 1][0], rawPts[rawPts.length - 1][1]);

    const sampleBridgePoint = (s: number): { x: number; y: number; z: number; t: number } => {
      const clamped = Math.max(0, Math.min(totalLen, s));
      let seg = 0;
      while (seg < cumLen.length - 2 && cumLen[seg + 1] < clamped) seg++;
      const segLen = Math.max(0.001, cumLen[seg + 1] - cumLen[seg]);
      const localT = (clamped - cumLen[seg]) / segLen;
      const x = rawPts[seg][0] + (rawPts[seg + 1][0] - rawPts[seg][0]) * localT;
      const z = rawPts[seg][1] + (rawPts[seg + 1][1] - rawPts[seg][1]) * localT;
      const t = clamped / totalLen;

      // Smooth hump profile rising cleanly over AYE trench (around t = 0.45..0.75)
      const linY = startGroundY + (endGroundY - startGroundY) * t;
      const hump = Math.sin(Math.PI * t) ** 1.35 * 6.8;
      const gY = terrain.getGroundHeight(x, z);
      const y = Math.max(linY + hump, gY + (t > 0.08 && t < 0.92 ? 0.55 : 0.08));
      return { x, y, z, t };
    };

    const bridgeGroup = new THREE.Group();
    root.add(bridgeGroup);

    const numSegs = 20;
    const deckTotalW = 14.5; // 9m roadway + 5.5m wide pedestrian & cycle promenade
    const deckThick = 1.15;

    const samples: { x: number; y: number; z: number; t: number }[] = [];
    for (let i = 0; i <= numSegs; i++) {
      samples.push(sampleBridgePoint((totalLen * i) / numSegs));
    }

    for (let i = 0; i < numSegs; i++) {
      const p0 = samples[i];
      const p1 = samples[i + 1];
      const mx = (p0.x + p1.x) * 0.5;
      const my = (p0.y + p1.y) * 0.5;
      const mz = (p0.z + p1.z) * 0.5;
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const dz = p1.z - p0.z;
      const horizLen = Math.hypot(dx, dz);
      const segLen3D = Math.hypot(horizLen, dy);
      const yaw = Math.atan2(dx, dz); // local +Z along segment
      const pitch = -Math.atan2(dy, horizLen);

      const segG = new THREE.Group();
      segG.position.set(mx, my, mz);
      segG.rotation.order = 'YXZ';
      segG.rotation.y = yaw;
      segG.rotation.x = pitch;
      bridgeGroup.add(segG);

      // Structural concrete box girder + road deck + pedestrian promenade
      addBox(segG, deckTotalW, deckThick, segLen3D + 0.5, 0, -deckThick * 0.5, 0, matConcrete, true, true);
      // Roadway asphalt lane (+X side)
      addBox(segG, 8.2, 0.12, segLen3D + 0.35, 2.5, 0.04, 0, matRoadDeck, false, true);
      // Covered pedestrian & cycle promenade (-X side)
      addBox(segG, 4.8, 0.16, segLen3D + 0.35, -4.4, 0.07, 0, matWalkwayDeck, false, true);

      // Sleek dark steel & glass safety balustrades along both edges
      addBox(segG, 0.22, 1.15, segLen3D + 0.25, -deckTotalW * 0.5 + 0.2, 0.62, 0, matGlassRail, false, false);
      addBox(segG, 0.22, 1.15, segLen3D + 0.25, deckTotalW * 0.5 - 0.2, 0.62, 0, matGlassRail, false, false);
      addBox(segG, 0.28, 0.14, segLen3D + 0.25, -deckTotalW * 0.5 + 0.2, 1.22, 0, matDarkSteel, false, false);
      addBox(segG, 0.28, 0.14, segLen3D + 0.25, deckTotalW * 0.5 - 0.2, 1.22, 0, matDarkSteel, false, false);

      // Architectural truss canopy over the pedestrian walkway along the entire crossing
      if (i >= 1 && i <= numSegs - 2) {
        const canopyH = 3.9;
        // Portal truss frame at segment center
        addBox(segG, 0.28, canopyH, 0.32, -6.7, canopyH * 0.5, 0, matDarkSteel, true, false);
        addBox(segG, 0.28, canopyH, 0.32, -2.0, canopyH * 0.5, 0, matDarkSteel, true, false);
        addBox(segG, 5.4, 0.26, 0.35, -4.35, canopyH + 0.1, 0, matSilverMetal, true, false);
        // Translucent curved-feel skylight roof
        addBox(segG, 5.6, 0.14, segLen3D + 0.4, -4.35, canopyH + 0.28, 0, matCanopyGlass, false, false);
        // Under-canopy warm LED strip
        addBox(segG, 0.28, 0.08, segLen3D + 0.15, -4.35, canopyH - 0.08, 0, matBridgeLed, false, false);
      }

      // Twin dramatic overarching parabolic steel arches across the central AYE span (segments 5..15)
      const segT = (i + 0.5) / numSegs;
      if (segT >= 0.25 && segT <= 0.8) {
        const archU = (segT - 0.25) / 0.55; // 0..1 across AYE
        const archRise = Math.sin(archU * Math.PI) * 14.5;
        const archH = Math.max(1.2, archRise);
        // Twin arch ribs on both bridge edges
        for (const sideX of [-deckTotalW * 0.5 + 0.4, deckTotalW * 0.5 - 0.4]) {
          addBox(segG, 0.65, 0.72, segLen3D + 0.7, sideX, archH + 0.8, 0, matWhiteRoof, true, false);
          // Glowing arch accent strip
          addBox(segG, 0.2, 0.18, segLen3D + 0.5, sideX, archH + 0.35, 0, matBridgeLed, false, false);
          // Vertical suspender cables/struts from arch down to deck
          if (archRise > 2.2) {
            const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, archRise, 6), matSilverMetal);
            cable.position.set(sideX, archRise * 0.5 + 0.5, 0);
            segG.add(cable);
          }
        }
        // Overhead wind-bracing cross struts between the twin arches near the crown
        if (archRise > 7.5 && i % 2 === 0) {
          addBox(segG, deckTotalW - 0.8, 0.42, 0.42, 0, archH + 0.8, 0, matSilverMetal, true, false);
        }
      }

      // Bridge concrete piers (placed on approach banks & medians, leaving main AYE lanes open!)
      if (i === 3 || i === 6 || i === 14 || i === 17) {
        const groundY = terrain.getGroundHeight(mx, mz);
        const pierBottom = groundY - 6.0;
        const pierTop = my - deckThick;
        if (pierTop > pierBottom + 1.0) {
          const pierH = pierTop - pierBottom;
          const pierY = pierBottom + pierH * 0.5;
          const pier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, pierH, 10), matPlinth);
          pier1.position.set(mx + Math.cos(yaw) * 4.2, pierY, mz - Math.sin(yaw) * 4.2);
          pier1.castShadow = true;
          pier1.receiveShadow = true;
          bridgeGroup.add(pier1);

          const pier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, pierH, 10), matPlinth);
          pier2.position.set(mx - Math.cos(yaw) * 4.2, pierY, mz + Math.sin(yaw) * 4.2);
          pier2.castShadow = true;
          pier2.receiveShadow = true;
          bridgeGroup.add(pier2);
        }
      }

      // Walkable/bikeable bridge deck collider (isRoof: true so terrain.getSurfaceHeight snaps onto deck!)
      const topY = Math.max(p0.y, p1.y) + 0.08;
      colliders.push(
        makeRotatedBoxCollider(
          `college-link-deck-${i}`,
          mx,
          mz,
          yaw,
          0,
          0,
          deckTotalW,
          horizLen + 1.4,
          Math.min(p0.y, p1.y) - deckThick,
          topY,
          { isRoof: true }
        )
      );
    }

    // "COLLEGE LINK · UTOWN" bridge portal sign at south AYE approach
    const portalSample = samples[5];
    const nextSample = samples[6];
    const portalYaw = Math.atan2(nextSample.x - portalSample.x, nextSample.z - portalSample.z);
    const portalTex = createSignTexture('COLLEGE LINK → UTOWN', 'AYER RAJAH EXPRESSWAY CROSSING', {
      bg: '#003d7c',
      fg: '#ffffff',
      accent: '#ef7c00',
      accentSide: 'bottom',
    });
    const portalMat = new THREE.MeshStandardMaterial({
      map: portalTex,
      roughness: 0.3,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: portalTex,
      emissiveIntensity: 0.16,
    });
    glowTargets.push({ material: portalMat, dayEmissive: 0.12, nightEmissive: 0.95 });
    const portalSign = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.8, 0.32), portalMat);
    portalSign.position.set(portalSample.x, portalSample.y + 6.2, portalSample.z);
    portalSign.rotation.y = portalYaw;
    bridgeGroup.add(portalSign);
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
        const minF = gt.pulseMin ?? 0.5;
        target *= minF + (1 - minF) * wave;
      }
      gt.material.emissiveIntensity = target;
    }

    for (const wt of waterTargets) {
      wt.texture.offset.x = (wt.texture.offset.x + dt * wt.speedX) % 1;
      wt.texture.offset.y = (wt.texture.offset.y + dt * wt.speedY) % 1;
      const shimmer = 0.9 + 0.1 * Math.sin(elapsed * 2.4);
      wt.material.emissiveIntensity =
        (wt.baseEmissive + (wt.nightEmissive - wt.baseEmissive) * nf) * shimmer;
    }
  }

  return { replacedIds, colliders, update };
}
