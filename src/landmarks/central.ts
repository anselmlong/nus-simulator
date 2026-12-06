import * as THREE from 'three';
import type {
  BuildingDef,
  ColliderBox,
  LandmarkBuildResult,
  TerrainQuery,
  WorldData,
} from '../types';
import {
  addBox,
  addExtrudedPoly,
  addFlatPoly,
  addPerimeterInstances,
  addPerimeterTrim,
  addRoofSolarGrid,
  cleanPoly,
  computeBuildingOBB,
  computePolyBounds,
  computePolyOBB,
  createSignTexture,
  createWaterRippleTexture,
  findEdgeFacingPoint,
  makePolygonCollider,
  makeRotatedBoxCollider,
  mountFacadeSign,
  offsetPoly,
  pointInPoly,
  sampleFootprintElevation,
  type GlowTarget,
  type WaterTarget,
} from './geom';

// ---------------------------------------------------------------------------
// Specialty high-res signage & curved architectural geometries
// ---------------------------------------------------------------------------

function createMrtSignTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b2029';
  ctx.fillRect(0, 0, w, h);

  // Circle Line amber stripe
  ctx.fillStyle = '#FA9E0D';
  ctx.fillRect(0, h - 20, w, 20);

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

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = '800 84px "Inter", "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('Kent Ridge', 330, 102);

  ctx.fillStyle = '#f8c56b';
  ctx.font = '600 35px "Inter", "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('MRT STATION · CIRCLE LINE', 332, 168);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

function createUHallEmblemTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#003D7C';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#EF7C00';
  ctx.fillRect(0, 0, 152, h);
  ctx.fillRect(w - 56, 0, 56, h);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 56px "Inter", "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NUS', 76, h * 0.5);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 74px "Inter", "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('UNIVERSITY HALL', 194, h * 0.42);

  ctx.fillStyle = '#ffd699';
  ctx.font = '600 33px "Inter", "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('NATIONAL UNIVERSITY OF SINGAPORE', 196, h * 0.72);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/** Smooth sweeping silver-white curved wave roof shell for UCC. */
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
    const primaryWave = Math.sin((u + 0.5) * Math.PI * 1.6) * 4.0;
    const crownLift = Math.cos(v * Math.PI) * 2.4;
    const frontLift = v * 2.1;
    return primaryWave + crownLift + frontLift + 2.0;
  };

  const stride = segsX + 1;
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
  for (let iz = 0; iz < segsZ; iz++) {
    for (let ix = 0; ix < segsX; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  for (let iz = 0; iz < segsZ; iz++) {
    for (let ix = 0; ix < segsX; ix++) {
      const a = layerOffset + iz * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  for (let ix = 0; ix < segsX; ix++) {
    const t0 = ix;
    const t1 = ix + 1;
    const b0 = layerOffset + t0;
    const b1 = layerOffset + t1;
    indices.push(t0, t1, b0, t1, b1, b0);

    const ft0 = segsZ * stride + ix;
    const ft1 = ft0 + 1;
    const fb0 = layerOffset + ft0;
    const fb1 = layerOffset + ft1;
    indices.push(ft0, fb0, ft1, ft1, fb0, fb1);
  }
  for (let iz = 0; iz < segsZ; iz++) {
    const t0 = iz * stride;
    const t1 = (iz + 1) * stride;
    const b0 = layerOffset + t0;
    const b1 = layerOffset + t1;
    indices.push(t0, b0, t1, t1, b0, b1);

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

/** Sculpted free-form white tensile membrane canopy geometry for Yusof Ishak House courtyard. */
function createTensileCanopyGeometry(
  length: number,
  width: number,
  segsX = 24,
  segsZ = 16
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const stride = segsX + 1;

  for (let iz = 0; iz <= segsZ; iz++) {
    const v = iz / segsZ - 0.5; // -0.5..0.5
    for (let ix = 0; ix <= segsX; ix++) {
      const u = ix / segsX - 0.5;
      // Twin-peak hypar tensile membrane sail
      const peak1 = Math.exp(-((u + 0.24) ** 2 * 12 + v ** 2 * 10)) * 4.4;
      const peak2 = Math.exp(-((u - 0.24) ** 2 * 12 + v ** 2 * 10)) * 4.2;
      const edgeScallop = (Math.cos(u * Math.PI * 2) * 0.45 + Math.cos(v * Math.PI * 2) * 0.35);
      const y = peak1 + peak2 + edgeScallop;
      positions.push(u * length, y, v * width);
    }
  }

  for (let iz = 0; iz < segsZ; iz++) {
    for (let ix = 0; ix < segsX; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// Main Central Campus 1:1 Architectural Landmarks Builder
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

  // Shared smooth architectural PBR material palette
  const matWhiteWall = new THREE.MeshStandardMaterial({
    color: 0xf4f3ef,
    roughness: 0.64,
    metalness: 0.06,
  });
  const matConcrete = new THREE.MeshStandardMaterial({
    color: 0xd9d5cb,
    roughness: 0.85,
    metalness: 0.04,
  });
  const matBrutalist = new THREE.MeshStandardMaterial({
    color: 0xc9c4b8,
    roughness: 0.88,
    metalness: 0.03,
  });
  const matWarmConcrete = new THREE.MeshStandardMaterial({
    color: 0xdacdb9,
    roughness: 0.84,
    metalness: 0.04,
  });
  const matPlinth = new THREE.MeshStandardMaterial({
    color: 0x98948c,
    roughness: 0.92,
    metalness: 0.04,
  });
  const matDarkSteel = new THREE.MeshStandardMaterial({
    color: 0x242a34,
    roughness: 0.4,
    metalness: 0.72,
  });
  const matSilverMetal = new THREE.MeshStandardMaterial({
    color: 0xd2dbe3,
    roughness: 0.28,
    metalness: 0.76,
  });
  const matTimber = new THREE.MeshStandardMaterial({
    color: 0xb07846,
    roughness: 0.7,
    metalness: 0.05,
  });
  const matSdeVeil = new THREE.MeshStandardMaterial({
    color: 0xcab08a,
    roughness: 0.46,
    metalness: 0.34,
  });
  const matSolarPanel = new THREE.MeshStandardMaterial({
    color: 0x162a4b,
    roughness: 0.22,
    metalness: 0.64,
  });
  const matGreenery = new THREE.MeshStandardMaterial({
    color: 0x3b7d45,
    roughness: 0.88,
    metalness: 0.02,
  });
  const matNusBlue = new THREE.MeshStandardMaterial({
    color: 0x003d7c,
    roughness: 0.44,
    metalness: 0.14,
  });
  const matNusOrange = new THREE.MeshStandardMaterial({
    color: 0xef7c00,
    roughness: 0.42,
    metalness: 0.12,
  });
  const matMrtOrange = new THREE.MeshStandardMaterial({
    color: 0xfa9e0d,
    roughness: 0.34,
    metalness: 0.18,
  });
  const matTensileWhite = new THREE.MeshStandardMaterial({
    color: 0xfbfbfa,
    roughness: 0.42,
    metalness: 0.06,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
  });
  const matCanopyGlass = new THREE.MeshStandardMaterial({
    color: 0xdaf0ff,
    roughness: 0.16,
    metalness: 0.2,
    transparent: true,
    opacity: 0.56,
  });
  const matTennisBlue = new THREE.MeshStandardMaterial({
    color: 0x1e5c94,
    roughness: 0.78,
    metalness: 0.03,
  });
  const matTennisOrange = new THREE.MeshStandardMaterial({
    color: 0xd96b38,
    roughness: 0.76,
    metalness: 0.03,
  });
  const matCourtLine = new THREE.MeshStandardMaterial({
    color: 0xf7f9fb,
    roughness: 0.5,
  });
  const matNetMesh = new THREE.MeshStandardMaterial({
    color: 0x20262e,
    roughness: 0.7,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
  });

  const makeGlowGlass = (
    baseColor: number,
    emissiveColor: number,
    nightIntensity: number,
    phase = 0
  ): THREE.MeshStandardMaterial => {
    const mat = new THREE.MeshStandardMaterial({
      color: baseColor,
      roughness: 0.16,
      metalness: 0.52,
      emissive: new THREE.Color(emissiveColor),
      emissiveIntensity: 0.03,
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
      emissiveIntensity: 0.04,
    });
    glowTargets.push({
      material: mat,
      dayEmissive: 0.04,
      nightEmissive: nightIntensity,
    });
    return mat;
  };

  const matWarmWindow = makeGlowGlass(0x3f5e78, 0xffcf7d, 1.1, 0.4);
  const matCoolWindow = makeGlowGlass(0x355777, 0x94d8ff, 0.96, 1.9);
  const matFoyerGlass = makeGlowGlass(0x4b6d88, 0xffdfa0, 1.32, 0.8);
  const matWarmStrip = makeLightStrip(0xffe1a8, 1.8);
  const matFloodLight = makeLightStrip(0xf5f9ff, 2.4);

  const findById = (id: string): BuildingDef | undefined =>
    world.buildings.find((b) => b.id === id);
  const findByLandmark = (tag: string): BuildingDef[] =>
    world.buildings.filter((b) => b.landmark === tag);

  // =========================================================================
  // 1. SDE4 (NET-ZERO ICON) — sde4 (w628774809)
  //    Serie + Multiply Architects: Exact 12-pt OSM polygon, 6 storeys, raw
  //    concrete core + floor-to-ceiling glass + porous anodized/timber curtain
  //    veil on east & west facades + massive thin white floating cantilevered
  //    solar roof extending 4m beyond walls with crisp PV solar panel rows!
  // =========================================================================
  {
    const sde4 = findById('w628774809') ?? findByLandmark('sde4')[0];
    if (sde4) {
      replacedIds.add(sde4.id);
      const poly = cleanPoly(sde4.poly);
      const obb = computeBuildingOBB(sde4, terrain, -634, -89);
      const datumY = obb.midY + 0.3;
      const foundBottom = obb.minY - 6.0;
      const levels = 6;
      const floorH = 3.85;
      const topFloorY = datumY + levels * floorH; // ~23.1m

      // Deep foundation plinth on exact OSM footprint
      addExtrudedPoly(root, poly, sde4.holes, foundBottom, datumY, matPlinth, true, true);

      // Floor-to-ceiling glazed core extruded strictly from exact OSM polygon
      addExtrudedPoly(root, poly, sde4.holes, datumY, topFloorY, matWarmWindow, true, false);

      // Raw architectural concrete slabs & open-air breezeway lighting reveals
      for (let f = 0; f < levels; f++) {
        const fy = datumY + f * floorH;
        addPerimeterTrim(root, poly, fy, fy + 0.46, 0.52, 0.25, matConcrete, true, true);
        if (f === 0 || f === 3) {
          addPerimeterTrim(root, poly, fy + floorH - 0.14, fy + floorH, 0.44, 0.08, matWarmStrip, false, false);
        }
      }

      // Signature porous anodized aluminum / timber vertical curtain veil wrapping east & west facades!
      addPerimeterInstances(
        root,
        poly,
        1.15,
        new THREE.BoxGeometry(0.16, (levels - 1) * floorH, 0.78),
        datumY + floorH + ((levels - 1) * floorH) * 0.5,
        0.55,
        matSdeVeil,
        {
          minEdgeLen: 4.0,
          twistY: 0.24,
          castShadow: true,
          normalFilter: (nx, nz) => Math.abs(nx) >= 0.42 || Math.abs(nz) >= 0.75,
        }
      );

      // Slender perimeter white steel columns supporting the huge floating cantilevered roof
      const roofFloatY = topFloorY + 2.2;
      addPerimeterInstances(
        root,
        poly,
        8.5,
        new THREE.CylinderGeometry(0.24, 0.28, levels * floorH + 2.3, 8),
        datumY + (levels * floorH + 2.3) * 0.5,
        0.38,
        matWhiteWall,
        { minEdgeLen: 6.0, castShadow: true }
      );

      // MASSIVE thin white floating cantilevered solar roof extending 4.0m beyond all walls!
      const roofPoly = offsetPoly(poly, 4.0);
      const roofObb = computePolyOBB(roofPoly, terrain, -634, -89);
      addExtrudedPoly(root, roofPoly, undefined, roofFloatY - 0.42, roofFloatY + 0.36, matWhiteWall, true, true);
      // Warm soffit glow strip under the overhanging solar roof
      addPerimeterTrim(root, poly, roofFloatY - 0.52, roofFloatY - 0.4, 2.8, 0.0, matWarmStrip, false, false);

      // Crisp rows of dark photovoltaic solar panels covering the floating roof (matches sat_clb_z17.jpg!)
      addRoofSolarGrid(root, roofPoly, undefined, roofObb, roofFloatY + 0.36, matSolarPanel, {
        panelW: 5.4,
        panelD: 2.6,
        gapX: 0.65,
        gapZ: 0.95,
        margin: 2.2,
        tiltX: 0.06,
      });

      // Crisp "SDE4 · NET-ZERO" signage mounted flush on the floating roof fascia
      const sdeTex = createSignTexture('SDE4 · NET-ZERO', 'COLLEGE OF DESIGN & ENGINEERING · NUS', {
        bg: '#f4f3ef',
        fg: '#1b2430',
        accent: '#c88c4b',
        accentSide: 'left',
      });
      const sdeSignMat = new THREE.MeshStandardMaterial({
        map: sdeTex,
        roughness: 0.34,
        emissive: new THREE.Color(0xfff4e0),
        emissiveMap: sdeTex,
        emissiveIntensity: 0.12,
      });
      glowTargets.push({ material: sdeSignMat, dayEmissive: 0.08, nightEmissive: 0.8 });
      const sdeMount = findEdgeFacingPoint(roofPoly, -634, -89, 10);
      mountFacadeSign(root, sdeMount, roofFloatY, 16, 2.2, 0.25, sdeSignMat);

      colliders.push(
        makePolygonCollider('sde4-main', poly, foundBottom, topFloorY, {
          isClimbable: true,
        })
      );
      colliders.push(
        makePolygonCollider('sde4-solar-roof', roofPoly, roofFloatY - 0.5, roofFloatY + 0.5, {
          isRoof: true,
        })
      );
    }
  }

  // =========================================================================
  // 2. SCHOOL OF COMPUTING — COM3 (r15780831_0) & COM1 (w54619721)
  //    COM3 (LAUD Architects): Exact 31-pt OSM polygon (respecting holes),
  //    6 storeys, white-and-glass bridge building with porous open-air sky
  //    terraces & lush greenery pockets at every level!
  //    COM1: Exact 33-pt OSM polygon, clean white modernist computing wing
  //    with deep horizontal sun-shading ledges & glass foyer canopy.
  // =========================================================================
  {
    const com3 = findById('r15780831_0') ?? findByLandmark('com3')[0];
    if (com3) {
      replacedIds.add(com3.id);
      const poly = cleanPoly(com3.poly);
      const obb = computeBuildingOBB(com3, terrain, -131.3, 238.2);
      const datumY = obb.midY + 0.2;
      const foundBottom = obb.minY - 6.0;
      const levels = 6;
      const floorH = 4.0;
      const roofY = datumY + levels * floorH; // exact 24m!

      // Deep slope-following foundation plinth
      addExtrudedPoly(root, poly, com3.holes, foundBottom, datumY, matPlinth, true, true);

      // 6-storey glazed curtain wall extruded strictly from exact COM3 OSM polygon (with holes!)
      addExtrudedPoly(root, poly, com3.holes, datumY, roofY, matCoolWindow, true, false);

      // Crisp dark anodized vertical mullions around the exact COM3 perimeter
      addPerimeterInstances(
        root,
        poly,
        3.2,
        new THREE.BoxGeometry(0.2, roofY - datumY - 0.3, 0.38),
        datumY + (roofY - datumY) * 0.5,
        0.18,
        matDarkSteel,
        { minEdgeLen: 2.2 }
      );

      // Sleek white-and-glass bridge floor slabs + porous open-air sky terraces & lush greenery pockets EVERY level!
      for (let f = 0; f < levels; f++) {
        const fy = datumY + f * floorH;
        // Crisp white cantilevered floor slab band
        addPerimeterTrim(root, poly, fy, fy + 0.48, 0.78, 0.28, matWhiteWall, true, true);
        if (f > 0) {
          // Warm timber sky-terrace soffit + lush planted greenery pockets at every level!
          addPerimeterTrim(root, poly, fy - 0.2, fy, 0.68, 0.14, matTimber, false, true);
          addPerimeterInstances(
            root,
            poly,
            7.2,
            new THREE.BoxGeometry(3.8, 0.72, 0.75),
            fy + 0.82,
            0.46,
            matGreenery,
            { minEdgeLen: 5.0 }
          );
        }
      }

      // Clean white roof deck + cantilevered parapet + subtle lush rooftop garden trim
      addExtrudedPoly(root, poly, com3.holes, roofY - 0.08, roofY + 0.18, matConcrete, false, true);
      addPerimeterTrim(root, poly, roofY - 0.12, roofY + 0.92, 1.15, 0.65, matWhiteWall, true, true);
      addPerimeterTrim(root, poly, roofY + 0.18, roofY + 0.68, 0.0, 1.8, matGreenery, false, true);

      // Crisp "COM3 · School of Computing" architectural signage flush on entrance facade
      const com3Tex = createSignTexture('COM3 · School of Computing', 'NATIONAL UNIVERSITY OF SINGAPORE', {
        bg: '#121b2a',
        fg: '#ffffff',
        accent: '#ef7c00',
        accentSide: 'left',
        titleSize: 70,
      });
      const com3SignMat = new THREE.MeshStandardMaterial({
        map: com3Tex,
        roughness: 0.28,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: com3Tex,
        emissiveIntensity: 0.18,
      });
      glowTargets.push({ material: com3SignMat, dayEmissive: 0.12, nightEmissive: 1.0 });
      const com3Mount = findEdgeFacingPoint(poly, -131.3, 238.2, 8);
      mountFacadeSign(root, com3Mount, datumY + floorH * 1.65, 16, 2.4, 0.95, com3SignMat);

      colliders.push(
        makePolygonCollider('com3-main', poly, foundBottom, roofY + 0.35, {
          isRoof: true,
          isClimbable: true,
        })
      );
    }

    // --- COM1 (w54619721) ---
    const com1 = findById('w54619721') ?? findByLandmark('com1')[0];
    if (com1) {
      replacedIds.add(com1.id);
      const poly = cleanPoly(com1.poly);
      const elev = sampleFootprintElevation(poly, com1.cx, com1.cz, terrain);
      const datumY = elev.midY + 0.2;
      const foundBottom = elev.minY - 6.0;
      const levels = 4;
      const floorH = 3.95;
      const roofY = datumY + levels * floorH; // ~15.8m

      addExtrudedPoly(root, poly, com1.holes, foundBottom, datumY, matPlinth, true, true);
      addExtrudedPoly(root, poly, com1.holes, datumY, roofY, matWarmWindow, true, false);

      // White modernist spandrel bands & deep horizontal sun-shading ledges on every level
      for (let f = 0; f <= levels; f++) {
        const fy = datumY + f * floorH;
        addPerimeterTrim(root, poly, fy - 0.15, fy + 0.65, 0.78, 0.25, matWhiteWall, true, true);
      }
      addPerimeterInstances(
        root,
        poly,
        3.4,
        new THREE.BoxGeometry(0.18, roofY - datumY - 0.4, 0.32),
        datumY + (roofY - datumY) * 0.5,
        0.16,
        matSilverMetal,
        { minEdgeLen: 2.2 }
      );
      addExtrudedPoly(root, poly, com1.holes, roofY - 0.08, roofY + 0.22, matConcrete, false, true);

      // Sleek glazed foyer canopy mounted cleanly on the COM1 plaza-facing entrance facade
      const com1Mount = findEdgeFacingPoint(poly, -240, 210, 10);
      const canG = new THREE.Group();
      canG.position.set(com1Mount.x, datumY, com1Mount.z);
      canG.rotation.y = com1Mount.rotY;
      root.add(canG);
      const canW = Math.min(18, com1Mount.edgeLen * 0.72);
      addBox(canG, canW, 0.24, 5.2, 0, 4.6, 2.7, matCanopyGlass, false, false);
      addBox(canG, canW + 0.4, 0.34, 0.36, 0, 4.6, 5.3, matSilverMetal, true, false);
      addBox(canG, canW - 2.0, 0.12, 0.34, 0, 4.4, 2.7, matWarmStrip, false, false);
      for (const sx of [-canW * 0.42, canW * 0.42]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 4.6, 8), matSilverMetal);
        col.position.set(sx, 2.3, 4.7);
        canG.add(col);
      }

      const com1Tex = createSignTexture('COM1 · School of Computing', 'NUS COMPUTING', {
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
      addBox(canG, Math.min(13.5, canW * 0.82), 1.9, 0.28, 0, 5.65, 5.3, com1SignMat, false, false);

      colliders.push(
        makePolygonCollider('com1-main', poly, foundBottom, roofY + 0.3, {
          isRoof: true,
          isClimbable: true,
        })
      );
    }
  }

  // =========================================================================
  // 3. CENTRAL LIBRARY (CLB) & ANNEXE — clb (w54583490 & w140087398) + FORUM
  //    Exact 52-pt & 7-pt OSM polygons, 6 levels, neutral brutalist-modernist
  //    fluted precast concrete vertical fins, recessed shaded ground plaza
  //    colonnade, warm glowing timber BookBridge glow at night, + clean Forum!
  // =========================================================================
  {
    const mainClb = findById('w54583490') ?? findByLandmark('clb')[0];
    const annexeClb = findById('w140087398') ?? findByLandmark('clb').find((b) => b.id !== mainClb?.id);

    if (mainClb) {
      replacedIds.add(mainClb.id);
      const poly = cleanPoly(mainClb.poly);
      const obb = computeBuildingOBB(mainClb, terrain, -332, 26);
      const datumY = obb.midY + 0.2;
      const foundBottom = obb.minY - 6.0;
      const colH = 7.2; // Recessed shaded ground plaza colonnade (L1-L2)
      const upperH = 16.8; // Upper library levels (L3-L6, total 24m)
      const upperBaseY = datumY + colH;
      const roofY = upperBaseY + upperH;

      // Deep brutalist foundation plinth on exact 52-pt OSM polygon
      addExtrudedPoly(root, poly, mainClb.holes, foundBottom, datumY, matPlinth, true, true);

      // Recessed warm glowing BookBridge ground colonnade level (exact polygon, zero self-intersection!)
      addExtrudedPoly(root, poly, mainClb.holes, datumY, upperBaseY, matFoyerGlass, true, false);
      // Warm BookBridge timber soffit glow underneath the cantilevered upper transfer slab!
      addPerimeterTrim(root, poly, upperBaseY - 0.28, upperBaseY, 1.05, 0.3, matTimber, false, true);
      addPerimeterTrim(root, poly, upperBaseY - 0.36, upperBaseY - 0.26, 0.72, 0.0, matWarmStrip, false, false);

      // Brutalist perimeter concrete colonnade piers supporting the overhanging upper library
      addPerimeterInstances(
        root,
        poly,
        6.0,
        new THREE.BoxGeometry(0.95, colH, 0.95),
        datumY + colH * 0.5,
        0.52,
        matBrutalist,
        { minEdgeLen: 4.5, castShadow: true }
      );

      // Cantilevered upper library (L3–L6) extruded strictly from exact 52-pt OSM polygon
      addExtrudedPoly(root, poly, mainClb.holes, upperBaseY, roofY, matWarmWindow, true, false);

      // Deep precast brutalist concrete cantilevered transfer & horizontal floor bands
      addPerimeterTrim(root, poly, upperBaseY, upperBaseY + 1.05, 1.12, 0.4, matBrutalist, true, true);
      for (let f = 1; f <= 4; f++) {
        const fy = upperBaseY + f * 4.2;
        addPerimeterTrim(root, poly, fy - 0.42, fy + 0.36, 0.95, 0.35, matBrutalist, true, true);
      }

      // Authentic fluted precast concrete vertical sun-shading fins densely wrapping exact CLB perimeter!
      addPerimeterInstances(
        root,
        poly,
        1.85,
        new THREE.BoxGeometry(0.32, upperH - 0.4, 1.05),
        upperBaseY + upperH * 0.5,
        0.92,
        matConcrete,
        { minEdgeLen: 2.2, castShadow: true }
      );

      // Clean rooftop slab, white cornice & recessed mechanical crown
      addExtrudedPoly(root, poly, mainClb.holes, roofY - 0.08, roofY + 0.28, matConcrete, false, true);
      addPerimeterTrim(root, poly, roofY, roofY + 1.05, 1.18, 0.6, matWhiteWall, true, true);

      // "NUS CENTRAL LIBRARY" architectural signage flush facing Central Forum
      const clbTex = createSignTexture('NUS CENTRAL LIBRARY', 'LEVELS 1 – 6 · BOOKBRIDGE', {
        bg: '#003d7c',
        fg: '#ffffff',
        accent: '#ef7c00',
        accentSide: 'left',
      });
      const clbSignMat = new THREE.MeshStandardMaterial({
        map: clbTex,
        roughness: 0.3,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: clbTex,
        emissiveIntensity: 0.14,
      });
      glowTargets.push({ material: clbSignMat, dayEmissive: 0.1, nightEmissive: 0.9 });
      const clbMount = findEdgeFacingPoint(poly, -332, 26, 10);
      mountFacadeSign(root, clbMount, upperBaseY + 1.4, 18, 2.4, 1.15, clbSignMat);

      colliders.push(
        makePolygonCollider('clb-main', poly, foundBottom, roofY + 0.35, {
          isRoof: true,
          isClimbable: true,
        })
      );
    }

    // --- Central Library Annexe (w140087398) ---
    if (annexeClb) {
      replacedIds.add(annexeClb.id);
      const poly = cleanPoly(annexeClb.poly);
      const elev = sampleFootprintElevation(poly, annexeClb.cx, annexeClb.cz, terrain);
      const datumY = elev.midY + 0.2;
      const foundBottom = elev.minY - 6.0;
      const aH = 19.5;
      const roofY = datumY + aH;

      addExtrudedPoly(root, poly, annexeClb.holes, foundBottom, datumY, matPlinth, true, true);
      addExtrudedPoly(root, poly, annexeClb.holes, datumY, roofY, matWarmWindow, true, false);
      for (let f = 0; f <= 5; f++) {
        const fy = datumY + f * 3.9;
        addPerimeterTrim(root, poly, fy - 0.18, fy + 0.45, 0.42, 0.28, matBrutalist, true, true);
      }
      addPerimeterInstances(
        root,
        poly,
        2.1,
        new THREE.BoxGeometry(0.28, aH - 0.5, 0.85),
        datumY + aH * 0.5,
        0.38,
        matConcrete,
        { minEdgeLen: 2.5 }
      );
      addExtrudedPoly(root, poly, annexeClb.holes, roofY - 0.08, roofY + 0.22, matConcrete, false, true);
      addPerimeterTrim(root, poly, roofY, roofY + 0.85, 0.58, 0.5, matWhiteWall, true, true);

      colliders.push(
        makePolygonCollider('clb-annexe', poly, foundBottom, roofY + 0.3, {
          isRoof: true,
          isClimbable: true,
        })
      );
    }

    // --- Clean Central Forum Stepped Plaza & White Canopy (-332, 26 — verified clear!) ---
    {
      const forumX = -332;
      const forumZ = 26;
      const forumRot = -0.32;
      const forumBaseY = terrain.getGroundHeight(forumX, forumZ);
      const fg = new THREE.Group();
      fg.position.set(forumX, 0, forumZ);
      fg.rotation.y = forumRot;
      root.add(fg);

      const forumBottom = forumBaseY - 4.5;
      for (let s = 0; s < 3; s++) {
        const w = 18 - s * 3.0;
        const d = 14 - s * 2.4;
        const topY = forumBaseY + 0.28 + s * 0.38;
        const h = topY - forumBottom;
        addBox(fg, w, h, d, 0, forumBottom + h * 0.5, -s * 0.8, s % 2 === 0 ? matWarmConcrete : matConcrete, true, true);
        colliders.push(
          makeRotatedBoxCollider(
            `central-forum-tier-${s}`,
            forumX,
            forumZ,
            forumRot,
            0,
            -s * 0.8,
            w,
            d,
            forumBottom,
            topY,
            { isRoof: true }
          )
        );
      }

      // Sleek crisp white geometric Forum canopy
      const canopyY = forumBaseY + 6.4;
      for (const [px, pz] of [
        [-6.8, -4.6],
        [6.8, -4.6],
        [-6.8, 4.6],
        [6.8, 4.6],
      ] as [number, number][]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 5.4, 8), matDarkSteel);
        col.position.set(px, forumBaseY + 3.6, pz);
        col.castShadow = true;
        fg.add(col);
      }
      const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.38, 12.2), matWhiteWall);
      canopyRoof.position.set(0, canopyY, 0);
      canopyRoof.rotation.z = 0.035;
      canopyRoof.castShadow = true;
      canopyRoof.receiveShadow = true;
      fg.add(canopyRoof);
      addBox(fg, 13.5, 0.12, 0.4, 0, canopyY - 0.24, 0, matWarmStrip, false, false);

      const forumTex = createSignTexture('CENTRAL FORUM', 'KENT RIDGE CAMPUS', {
        bg: '#1c2430',
        fg: '#ffffff',
        accent: '#ef7c00',
        accentSide: 'bottom',
      });
      const forumSignMat = new THREE.MeshStandardMaterial({
        map: forumTex,
        roughness: 0.32,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: forumTex,
        emissiveIntensity: 0.14,
      });
      glowTargets.push({ material: forumSignMat, dayEmissive: 0.1, nightEmissive: 0.88 });
      addBox(fg, 8.8, 1.35, 0.28, 0, canopyY + 0.15, 6.2, forumSignMat, false, false);
    }
  }

  // =========================================================================
  // 4. YUSOF ISHAK HOUSE (YIH) — yih (w54583491)
  //    Exact 39-pt OSM polygon nestled into the Kent Ridge slope, raw brutalist
  //    concrete + signature 6 structural vaulted arches + dramatic white
  //    translucent free-form tensile membrane roof canopy over courtyard plaza!
  // =========================================================================
  {
    const yih = findById('w54583491') ?? findByLandmark('yih')[0];
    if (yih) {
      replacedIds.add(yih.id);
      const poly = cleanPoly(yih.poly);
      const obb = computeBuildingOBB(yih, terrain, -239.8, -267.1);
      const foundBottom = obb.minY - 6.0;
      const datumY = obb.midY;
      const levels = 3;
      const flH = 4.2;
      const roofY = datumY + levels * flH; // ~12.6m

      // Deep hillside retaining foundation + raw brutalist concrete body on exact 39-pt OSM polygon
      addExtrudedPoly(root, poly, yih.holes, foundBottom, datumY, matPlinth, true, true);
      addExtrudedPoly(root, poly, yih.holes, datumY, roofY, matWarmWindow, true, false);
      for (let f = 0; f <= levels; f++) {
        const fy = datumY + f * flH;
        addPerimeterTrim(root, poly, fy - 0.18, fy + 0.65, 0.58, 0.35, matBrutalist, true, true);
      }
      addPerimeterInstances(
        root,
        poly,
        4.2,
        new THREE.BoxGeometry(0.45, roofY - datumY, 0.55),
        datumY + (roofY - datumY) * 0.5,
        0.26,
        matBrutalist,
        { minEdgeLen: 3.0 }
      );
      addExtrudedPoly(root, poly, yih.holes, roofY - 0.08, roofY + 0.22, matConcrete, false, true);

      // SIGNATURE 6 STRUCTURAL VAULTED ARCHES lining the main Kent Ridge Crescent frontage!
      const archMount = findEdgeFacingPoint(poly, -239.8, -267.1, 14);
      const archG = new THREE.Group();
      archG.position.set(archMount.x + archMount.nx * 0.6, datumY, archMount.z + archMount.nz * 0.6);
      archG.rotation.y = archMount.rotY;
      root.add(archG);

      const archSpan = Math.min(44, Math.max(24, archMount.edgeLen * 0.92));
      const bayW = archSpan / 6;
      const archR = bayW * 0.44;
      const archSpringY = 3.2;
      for (let a = 0; a < 6; a++) {
        const ax = -archSpan * 0.5 + (a + 0.5) * bayW;
        // Vaulted semicircular brutalist arch rib
        const archGeo = new THREE.TorusGeometry(archR, 0.42, 8, 18, Math.PI);
        const archMesh = new THREE.Mesh(archGeo, matBrutalist);
        archMesh.position.set(ax, archSpringY, 0.45);
        archMesh.castShadow = true;
        archMesh.receiveShadow = true;
        archG.add(archMesh);
        // Supporting piers between arches
        if (a === 0) {
          addBox(archG, 0.72, archSpringY + 0.4, 0.9, ax - bayW * 0.5, archSpringY * 0.5, 0.45, matBrutalist, true, true);
        }
        addBox(archG, 0.72, archSpringY + 0.4, 0.9, ax + bayW * 0.5, archSpringY * 0.5, 0.45, matBrutalist, true, true);
      }
      addBox(archG, archSpan + 0.8, 0.14, 0.35, 0, archSpringY + archR + 0.35, 0.5, matWarmStrip, false, false);

      // DRAMATIC WHITE TRANSLUCENT FREE-FORM TENSILE MEMBRANE ROOF CANOPY over YIH courtyard plaza!
      const sailG = new THREE.Group();
      sailG.position.set(obb.cx, roofY + 1.8, obb.cz);
      sailG.rotation.y = obb.rotY;
      root.add(sailG);

      const sailL = Math.min(obb.length * 0.58, 46);
      const sailW = Math.min(obb.width * 0.56, 26);
      const sailGeo = createTensileCanopyGeometry(sailL, sailW, 24, 16);
      const sailMesh = new THREE.Mesh(sailGeo, matTensileWhite);
      sailMesh.castShadow = true;
      sailMesh.receiveShadow = true;
      sailG.add(sailMesh);

      // Twin slender white steel tensile masts supporting the twin peaks
      for (const mx of [-sailL * 0.24, sailL * 0.24]) {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 7.2, 8), matWhiteWall);
        mast.position.set(mx, 2.6, 0);
        mast.castShadow = true;
        sailG.add(mast);
      }

      // Crisp YIH Signage flush on frontage
      const yihTex = createSignTexture('YUSOF ISHAK HOUSE', 'STUDENT HUB · DINING · COMMONS', {
        bg: '#2b241d',
        fg: '#ffffff',
        accent: '#ef7c00',
        accentSide: 'left',
      });
      const yihSignMat = new THREE.MeshStandardMaterial({
        map: yihTex,
        roughness: 0.32,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: yihTex,
        emissiveIntensity: 0.14,
      });
      glowTargets.push({ material: yihSignMat, dayEmissive: 0.1, nightEmissive: 0.88 });
      mountFacadeSign(root, archMount, roofY - 1.2, 16, 2.2, 1.0, yihSignMat);

      colliders.push(
        makePolygonCollider('yih-main', poly, foundBottom, roofY + 0.35, {
          isRoof: true,
          isClimbable: true,
        })
      );
    }
  }

  // =========================================================================
  // 5. UNIVERSITY CULTURAL CENTRE (UCC) — ucc (w54583930)
  //    Exact 35-pt OSM polygon, sweeping silver-white curved wave roof +
  //    grand glazed foyer facing Kent Ridge Crescent!
  // =========================================================================
  {
    const ucc = findById('w54583930') ?? findByLandmark('ucc')[0];
    if (ucc) {
      replacedIds.add(ucc.id);
      const poly = cleanPoly(ucc.poly);
      const obb = computeBuildingOBB(ucc, terrain, -410, -490);
      const datumY = obb.midY + 0.2;
      const foundBottom = obb.minY - 6.0;
      const hallH = 13.2;
      const roofY = datumY + hallH;

      // Exact OSM polygon foundation + acoustic hall & grand glazed foyer body
      addExtrudedPoly(root, poly, ucc.holes, foundBottom, datumY, matPlinth, true, true);
      addExtrudedPoly(root, poly, ucc.holes, datumY, roofY, matFoyerGlass, true, false);
      // Lower acoustic concrete plinth wall band + upper white cornice
      addPerimeterTrim(root, poly, datumY, datumY + 2.4, 0.35, 0.2, matWhiteWall, true, true);
      addPerimeterTrim(root, poly, roofY - 0.7, roofY + 0.25, 0.75, 0.3, matSilverMetal, true, true);
      // Crisp silver vertical curtain-wall mullions around the grand glazed foyer
      addPerimeterInstances(
        root,
        poly,
        3.6,
        new THREE.BoxGeometry(0.24, hallH - 0.5, 0.44),
        datumY + hallH * 0.5,
        0.22,
        matSilverMetal,
        { minEdgeLen: 2.5 }
      );
      addExtrudedPoly(root, poly, ucc.holes, roofY - 0.1, roofY + 0.15, matConcrete, false, true);

      // Unmistakable sweeping silver-white CURVED WAVE ROOF fitted tightly to exact UCC footprint!
      const waveG = new THREE.Group();
      waveG.position.set(obb.cx, roofY - 1.2, obb.cz);
      waveG.rotation.y = obb.rotY;
      root.add(waveG);
      const waveL = Math.min(obb.length * 0.94, 178);
      const waveW = Math.min(obb.width * 0.84, 68);
      const waveGeo = createWaveRoofGeometry(waveL, waveW, 0.95, 38, 14);
      const waveRoof = new THREE.Mesh(waveGeo, matSilverMetal);
      waveRoof.castShadow = true;
      waveRoof.receiveShadow = true;
      waveG.add(waveRoof);

      // Warm soffit light grazing the front Kent Ridge Crescent foyer
      const uccMount = findEdgeFacingPoint(poly, -410, -490, 14);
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
      mountFacadeSign(root, uccMount, roofY - 1.0, 22, 2.6, 0.95, uccSignMat);

      colliders.push(
        makePolygonCollider('ucc-main', poly, foundBottom, roofY + 3.2, {
          isRoof: true,
          isClimbable: true,
        })
      );
    }
  }

  // =========================================================================
  // 6. UNIVERSITY HALL — uhall (w140087580 & w140087584)
  //    Exact OSM polygons perched on Kent Ridge crest, crisp white modernist
  //    concrete slabs on clean pilotis columns, continuous horizontal ribbon
  //    windows, glazed connecting skybridge, and bold NUS Blue & Orange crest!
  // =========================================================================
  {
    const uhallWings = [findById('w140087580'), findById('w140087584')].filter(
      (b): b is BuildingDef => Boolean(b)
    );
    if (uhallWings.length === 0) {
      uhallWings.push(...findByLandmark('uhall'));
    }

    const emblemTex = createUHallEmblemTexture();
    const emblemMat = new THREE.MeshStandardMaterial({
      map: emblemTex,
      roughness: 0.28,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: emblemTex,
      emissiveIntensity: 0.15,
    });
    glowTargets.push({ material: emblemMat, dayEmissive: 0.12, nightEmissive: 0.95 });

    uhallWings.forEach((wing, wIdx) => {
      replacedIds.add(wing.id);
      const poly = cleanPoly(wing.poly);
      const elev = sampleFootprintElevation(poly, wing.cx, wing.cz, terrain);
      const datumY = elev.midY + 0.2;
      const foundBottom = elev.minY - 6.0;
      const pilotisH = 4.8;
      const slabLevels = 4;
      const flH = 3.4;
      const slabBaseY = datumY + pilotisH;
      const slabTopY = slabBaseY + slabLevels * flH; // ~18.4m

      // Hillside retaining plinth
      addExtrudedPoly(root, poly, wing.holes, foundBottom, datumY, matPlinth, true, true);

      // Ground modernist PILOTIS: recessed glazed lobby core + clean white perimeter pilotis columns!
      addExtrudedPoly(root, offsetPoly(poly, -2.2), undefined, datumY, slabBaseY, matFoyerGlass, true, false);
      addPerimeterInstances(
        root,
        poly,
        5.8,
        new THREE.CylinderGeometry(0.38, 0.42, pilotisH + 0.2, 10),
        datumY + pilotisH * 0.5,
        -0.4,
        matWhiteWall,
        { minEdgeLen: 4.0, castShadow: true }
      );
      addPerimeterTrim(root, poly, slabBaseY - 0.14, slabBaseY, 0.25, 0.4, matWarmStrip, false, false);

      // Crisp white modernist 4-storey administration slab on exact OSM polygon
      addExtrudedPoly(root, poly, wing.holes, slabBaseY, slabTopY, matWarmWindow, true, false);
      for (let f = 0; f <= slabLevels; f++) {
        const fy = slabBaseY + f * flH;
        // Continuous horizontal white concrete spandrel & sun-hood bands
        addPerimeterTrim(root, poly, fy - 0.22, fy + 0.95, 0.72, 0.35, matWhiteWall, true, true);
      }
      addExtrudedPoly(root, poly, wing.holes, slabTopY - 0.08, slabTopY + 0.28, matWhiteWall, false, true);

      // Bold NUS Blue & Orange architectural heraldic accent blade & University Hall crest banner!
      const uhMount = findEdgeFacingPoint(poly, 54.7, 17.1, 10);
      const crestG = new THREE.Group();
      crestG.position.set(uhMount.x + uhMount.nx * 0.9, slabBaseY + 6.8, uhMount.z + uhMount.nz * 0.9);
      crestG.rotation.y = uhMount.rotY;
      root.add(crestG);
      addBox(crestG, 2.2, slabLevels * flH + 0.6, 0.85, -9.8, 0, -0.1, matNusBlue, true, true);
      addBox(crestG, 0.95, slabLevels * flH + 0.9, 0.95, -8.1, 0, -0.05, matNusOrange, true, true);
      addBox(crestG, 15.5, 3.6, 0.32, 0.8, 0.2, 0.1, emblemMat, false, false);

      colliders.push(
        makePolygonCollider(`uhall-wing-${wIdx}`, poly, foundBottom, slabTopY + 0.35, {
          isRoof: true,
          isClimbable: true,
        })
      );
    });

    // Glazed connecting skybridge spanning cleanly between Lee Kong Chian & Tan Chin Tuan wings
    if (uhallWings.length >= 2) {
      const w0 = uhallWings[0];
      const w1 = uhallWings[1];
      const mx = (w0.cx + w1.cx) * 0.5;
      const mz = (w0.cz + w1.cz) * 0.5;
      const span = Math.hypot(w1.cx - w0.cx, w1.cz - w0.cz);
      const yaw = -Math.atan2(w1.cz - w0.cz, w1.cx - w0.cx);
      const midGround = terrain.getGroundHeight(mx, mz);
      const bridgeY = midGround + 10.5;

      const bg = new THREE.Group();
      bg.position.set(mx, 0, mz);
      bg.rotation.y = yaw;
      root.add(bg);
      addBox(bg, span * 0.62, 3.8, 6.4, 0, bridgeY, 0, matFoyerGlass, true, false);
      addBox(bg, span * 0.64, 0.58, 7.2, 0, bridgeY - 2.0, 0, matWhiteWall, true, true);
      addBox(bg, span * 0.64, 0.58, 7.2, 0, bridgeY + 2.0, 0, matWhiteWall, true, true);
      addBox(bg, span * 0.58, 0.28, 7.3, 0, bridgeY - 2.35, 0, matNusOrange, false, false);
    }
  }

  // =========================================================================
  // 7. USC (w730956214), SRC OLYMPIC POOL, REAL ORANGE/BLUE TENNIS COURTS &
  //    SRC RUNNING TRACK GRANDSTAND
  //    Matches sat_soc_z18.jpg: modern white-and-glass sports hall with solar
  //    roof panels, crisp animated turquoise Olympic pool with 8 lane lines,
  //    realistic bright orange-and-blue outdoor tennis courts & track stand!
  // =========================================================================
  {
    // --- University Sports Centre (w730956214) ---
    const usc = findById('w730956214') ?? findByLandmark('usc')[0];
    if (usc) {
      replacedIds.add(usc.id);
      const poly = cleanPoly(usc.poly);
      const obb = computeBuildingOBB(usc, terrain, -51.0, -359.3);
      const datumY = obb.midY + 0.2;
      const foundBottom = obb.minY - 6.0;
      const hallH = 11.4;
      const roofY = datumY + hallH;

      addExtrudedPoly(root, poly, usc.holes, foundBottom, datumY, matPlinth, true, true);
      // Lower crisp white sports hall wall + upper glazed clerestory band
      addExtrudedPoly(root, poly, usc.holes, datumY, datumY + 6.2, matWhiteWall, true, true);
      addExtrudedPoly(root, poly, usc.holes, datumY + 6.2, roofY, matFoyerGlass, true, false);
      addPerimeterInstances(
        root,
        poly,
        3.6,
        new THREE.BoxGeometry(0.22, 5.2, 0.38),
        datumY + 8.8,
        0.18,
        matSilverMetal,
        { minEdgeLen: 2.5 }
      );
      // Clean white roof slab + overhanging fascia + dark photovoltaic solar panel rows (matches sat_soc_z18.jpg!)
      addExtrudedPoly(root, poly, usc.holes, roofY - 0.1, roofY + 0.24, matWhiteWall, false, true);
      addPerimeterTrim(root, poly, roofY - 0.2, roofY + 0.72, 1.0, 0.55, matWhiteWall, true, true);
      addRoofSolarGrid(root, poly, usc.holes, obb, roofY + 0.26, matSolarPanel, {
        panelW: 5.0,
        panelD: 2.5,
        gapX: 0.7,
        gapZ: 1.0,
        margin: 2.8,
      });

      const uscTex = createSignTexture('UNIVERSITY SPORTS CENTRE', 'SPORTS · AQUATICS · FITNESS', {
        bg: '#003d7c',
        fg: '#ffffff',
        accent: '#00c4e8',
        accentSide: 'bottom',
      });
      const uscSignMat = new THREE.MeshStandardMaterial({
        map: uscTex,
        roughness: 0.3,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: uscTex,
        emissiveIntensity: 0.14,
      });
      glowTargets.push({ material: uscSignMat, dayEmissive: 0.1, nightEmissive: 0.9 });
      const uscMount = findEdgeFacingPoint(poly, -51.0, -359.3, 10);
      mountFacadeSign(root, uscMount, roofY - 0.5, 18, 2.4, 1.12, uscSignMat);

      colliders.push(
        makePolygonCollider('usc-hall', poly, foundBottom, roofY + 0.4, {
          isRoof: true,
          isClimbable: true,
        })
      );
    }

    // --- SRC Outdoor Olympic Swimming Pool & Training Pool (Exact OSM landuse polygons!) ---
    {
      const mainPoolLu = world.landuse.find((lu) => lu.kind === 'pool' && lu.name === 'Main Pool');
      const trainPoolLu = world.landuse.find((lu) => lu.kind === 'pool' && lu.name === 'Training Pool');

      const olympicTex = createWaterRippleTexture('#00b8e6', '#baf8ff');
      olympicTex.repeat.set(1.5, 1.5);
      const olympicWaterMat = new THREE.MeshStandardMaterial({
        color: 0x1ae3ff,
        map: olympicTex,
        roughness: 0.09,
        metalness: 0.24,
        emissive: new THREE.Color(0x00a8d6),
        emissiveIntensity: 0.16,
      });
      waterTargets.push({
        material: olympicWaterMat,
        texture: olympicTex,
        speedX: 0.04,
        speedY: 0.06,
        baseEmissive: 0.16,
        nightEmissive: 0.94,
      });

      const mainPoly: [number, number][] = mainPoolLu
        ? cleanPoly(mainPoolLu.poly)
        : [
            [-65.64, -383.44],
            [-40.32, -385.42],
            [-36.39, -335.14],
            [-61.71, -333.17],
          ];
      const pObb = computePolyOBB(mainPoly, terrain);
      const deckY = pObb.midY + 0.65;
      const foundBottom = pObb.minY - 5.5;
      const deckPoly = offsetPoly(mainPoly, 4.2);

      // Concrete poolside deck + crisp white coping rim
      addExtrudedPoly(root, deckPoly, undefined, foundBottom, deckY, matConcrete, true, true);
      addPerimeterTrim(root, mainPoly, deckY, deckY + 0.16, 0.45, 0.08, matWhiteWall, false, true);
      // Shimmering turquoise Olympic pool water on exact OSM footprint!
      addFlatPoly(root, mainPoly, undefined, deckY + 0.12, olympicWaterMat, 0.055, true);

      // 8 Crisp Olympic lane divider lines + starting blocks oriented exactly to the pool polygon!
      const laneG = new THREE.Group();
      laneG.position.set(pObb.cx, deckY + 0.15, pObb.cz);
      laneG.rotation.y = pObb.rotY;
      root.add(laneG);
      // Determine which axis is 50m vs 25m
      const alongX = pObb.length >= pObb.width;
      const poolLen = Math.max(pObb.length, pObb.width) - 1.2;
      const poolWid = Math.min(pObb.length, pObb.width) - 0.8;
      if (!alongX) laneG.rotation.y += Math.PI * 0.5;

      const matLaneRope = new THREE.MeshStandardMaterial({ color: 0xf4fcff, roughness: 0.35 });
      for (let l = 1; l <= 7; l++) {
        const lz = -poolWid * 0.5 + (poolWid * l) / 8;
        addBox(laneG, poolLen, 0.04, 0.14, 0, 0.02, lz, l === 4 ? matNusOrange : matLaneRope, false, false);
      }
      for (let b = 0; b < 8; b++) {
        const bz = -poolWid * 0.5 + (poolWid * (b + 0.5)) / 8;
        addBox(laneG, 0.72, 0.55, 0.65, poolLen * 0.5 + 0.9, 0.25, bz, matWhiteWall, false, true);
        addBox(laneG, 0.72, 0.55, 0.65, -(poolLen * 0.5 + 0.9), 0.25, bz, matWhiteWall, false, true);
      }

      colliders.push(
        makePolygonCollider('src-olympic-pool-deck', deckPoly, foundBottom, deckY + 0.08, {
          isRoof: true,
        })
      );

      // Adjacent Training Pool on exact OSM polygon
      if (trainPoolLu) {
        const tpPoly = cleanPoly(trainPoolLu.poly);
        const tpBounds = computePolyBounds(tpPoly);
        const tpY = terrain.getGroundHeight(tpBounds.cx, tpBounds.cz) + 0.55;
        const tpDeck = offsetPoly(tpPoly, 2.0);
        addExtrudedPoly(root, tpDeck, undefined, tpY - 5.0, tpY, matConcrete, true, true);
        addFlatPoly(root, tpPoly, undefined, tpY + 0.08, olympicWaterMat, 0.06, true);
      }
    }

    // --- Real Bright Orange-and-Blue Outdoor Tennis Courts (Exact OSM pitch polygons!) ---
    {
      const courtPolys = world.landuse.filter((lu) => {
        if (lu.kind !== 'pitch' || lu.poly.length < 4 || lu.poly.length > 6) return false;
        const b = computePolyBounds(lu.poly);
        const dx = b.maxX - b.minX;
        const dz = b.maxZ - b.minZ;
        return (
          b.cx > 40 &&
          b.cx < 200 &&
          b.cz > -430 &&
          b.cz < -205 &&
          dx > 14 &&
          dx < 26 &&
          dz > 24 &&
          dz < 42
        );
      });

      for (const court of courtPolys) {
        const cPoly = cleanPoly(court.poly);
        const cObb = computePolyOBB(cPoly, terrain);
        const cY = cObb.midY + 0.18;
        const isHandball = (court.name ?? '').toLowerCase().includes('handball');

        // Crisp blue outer court apron extruded cleanly into slope so never floats!
        addExtrudedPoly(root, cPoly, undefined, cObb.minY - 2.0, cY, matTennisBlue, false, true);

        const cg = new THREE.Group();
        cg.position.set(cObb.cx, cY + 0.03, cObb.cz);
        cg.rotation.y = cObb.rotY;
        const alongX = cObb.length >= cObb.width;
        const longSpan = Math.max(cObb.length, cObb.width);
        const shortSpan = Math.min(cObb.length, cObb.width);
        if (!alongX) cg.rotation.y += Math.PI * 0.5;
        root.add(cg);

        // Bright orange inner playing court (real regulation proportions: 23.77m x 10.97m)
        const playL = Math.min(23.8, longSpan * 0.68);
        const playW = Math.min(11.0, shortSpan * 0.64);
        addBox(cg, playL, 0.04, playW, 0, 0.01, 0, matTennisOrange, false, true);

        // Crisp white court perimeter & service line markings
        const lw = 0.14;
        addBox(cg, playL, 0.05, lw, 0, 0.025, playW * 0.5, matCourtLine, false, false);
        addBox(cg, playL, 0.05, lw, 0, 0.025, -playW * 0.5, matCourtLine, false, false);
        addBox(cg, lw, 0.05, playW, playL * 0.5, 0.025, 0, matCourtLine, false, false);
        addBox(cg, lw, 0.05, playW, -playL * 0.5, 0.025, 0, matCourtLine, false, false);

        if (!isHandball) {
          // Singles sidelines, service lines & center service line
          const singlesW = playW * 0.75;
          const servX = playL * 0.27;
          addBox(cg, playL, 0.05, lw, 0, 0.025, singlesW * 0.5, matCourtLine, false, false);
          addBox(cg, playL, 0.05, lw, 0, 0.025, -singlesW * 0.5, matCourtLine, false, false);
          addBox(cg, lw, 0.05, singlesW, servX, 0.025, 0, matCourtLine, false, false);
          addBox(cg, lw, 0.05, singlesW, -servX, 0.025, 0, matCourtLine, false, false);
          addBox(cg, servX * 2, 0.05, lw, 0, 0.025, 0, matCourtLine, false, false);

          // 3D Tennis net posts, taut center net & crisp white top tape
          const netW = playW + 1.4;
          for (const side of [-1, 1]) {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.08, 6), matDarkSteel);
            post.position.set(0, 0.54, side * netW * 0.5);
            cg.add(post);
          }
          addBox(cg, 0.04, 0.92, netW, 0, 0.48, 0, matNetMesh, false, false);
          addBox(cg, 0.07, 0.08, netW, 0, 0.96, 0, matCourtLine, false, false);
        }
      }
    }

    // --- SRC Running Track Grandstand & Floodlights (x=158, z=-233 overlooking track!) ---
    {
      const standX = 158;
      const standZ = -233;
      const gY = terrain.getGroundHeight(standX, standZ);
      const foundBottom = gY - 6.0;
      const sg = new THREE.Group();
      sg.position.set(standX, 0, standZ);
      root.add(sg);

      const standL = 72;
      const tiers = 6;
      for (let t = 0; t < tiers; t++) {
        const tierTopY = gY + 0.8 + (tiers - 1 - t) * 0.82;
        const tierH = tierTopY - foundBottom;
        const tx = -5.5 + t * 1.5;
        addBox(sg, 1.6, tierH, standL, tx, foundBottom + tierH * 0.5, 0, matConcrete, true, true);
        addBox(
          sg,
          0.72,
          0.16,
          standL - 2,
          tx + 0.14,
          tierTopY + 0.09,
          0,
          t % 3 === 0 ? matNusOrange : matNusBlue,
          false,
          true
        );
      }

      const roofY = gY + 10.8;
      const standRoof = new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.48, standL + 3), matWhiteWall);
      standRoof.position.set(-1.5, roofY, 0);
      standRoof.rotation.z = -0.1;
      standRoof.castShadow = true;
      standRoof.receiveShadow = true;
      sg.add(standRoof);

      for (const sz of [-standL * 0.42, 0, standL * 0.42]) {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 16, 8), matDarkSteel);
        mast.position.set(-6.8, gY + 8.0, sz);
        mast.castShadow = true;
        sg.add(mast);
        addBox(sg, 1.2, 2.0, 3.8, -5.9, gY + 15.6, sz, matDarkSteel, false, false);
        addBox(sg, 0.22, 1.6, 3.4, -5.2, gY + 15.6, sz, matFloodLight, false, false);
      }

      colliders.push(
        makeRotatedBoxCollider(
          'src-track-bleachers',
          standX,
          standZ,
          0,
          -1.5,
          0,
          11.8,
          standL,
          foundBottom,
          gY + 5.8,
          { isRoof: true }
        )
      );
    }
  }

  // =========================================================================
  // 8. KENT RIDGE MRT STATION (CC24) — kr-mrt (w1131873883)
  //    Exact 16-pt OSM polygon, sleek silver-and-glass MRT curved entrance
  //    canopy with authentic Circle Line amber CC24 Kent Ridge signage!
  // =========================================================================
  {
    const mrtB = findById('w1131873883');
    if (mrtB) replacedIds.add(mrtB.id);

    const poly: [number, number][] = mrtB
      ? cleanPoly(mrtB.poly)
      : [
          [905.0, 258.7],
          [896.8, 265.9],
          [880.5, 271.0],
          [874.2, 255.1],
          [899.0, 244.3],
        ];
    const obb = computePolyOBB(poly, terrain, 890.3, 193.7);
    const datumY = obb.midY + 0.15;
    const foundBottom = obb.minY - 5.5;

    // Granite station entrance deck extruded strictly from exact OSM polygon
    addExtrudedPoly(root, poly, undefined, foundBottom, datumY + 0.22, matPlinth, true, true);
    addFlatPoly(root, poly, undefined, datumY + 0.24, matConcrete, 0.1, true);

    const g = new THREE.Group();
    g.position.set(obb.cx, datumY + 0.24, obb.cz);
    g.rotation.y = obb.rotY;
    root.add(g);

    const L = Math.min(obb.length * 0.92, 26);
    const W = Math.min(obb.width * 0.88, 17);

    // Recessed glowing escalator concourse stairwell + stainless steel rails
    addBox(g, L * 0.52, 3.6, W * 0.54, 0, 1.8, -W * 0.12, matDarkSteel, true, true);
    addBox(g, L * 0.38, 3.0, 0.32, 0, 1.65, W * 0.16, matFoyerGlass, false, false);
    for (const rx of [-2.4, 0, 2.4]) {
      addBox(g, 0.24, 1.05, 4.4, rx, 0.65, W * 0.24, matSilverMetal, false, false);
    }

    // Sleek silver-and-glass curved MRT wing canopy fitted strictly within footprint
    const canopyR = W * 0.72;
    const canopyGeo = new THREE.CylinderGeometry(
      canopyR,
      canopyR,
      L + 1.0,
      22,
      1,
      true,
      -Math.PI * 0.28,
      Math.PI * 0.56
    );
    canopyGeo.rotateZ(Math.PI / 2);
    canopyGeo.scale(1, 0.34, 1);
    const canopyMesh = new THREE.Mesh(canopyGeo, matCanopyGlass);
    canopyMesh.position.set(0, 3.1, 0);
    canopyMesh.castShadow = true;
    g.add(canopyMesh);

    for (let i = -3; i <= 3; i++) {
      const rx = (i / 3) * (L * 0.45);
      const ribGeo = new THREE.TorusGeometry(canopyR - 0.08, 0.18, 6, 18, Math.PI * 0.56);
      ribGeo.rotateZ(Math.PI * 0.22);
      ribGeo.rotateY(Math.PI / 2);
      ribGeo.scale(1, 0.34, 1);
      const rib = new THREE.Mesh(ribGeo, matSilverMetal);
      rib.position.set(rx, 3.1, 0);
      g.add(rib);

      if (Math.abs(i) === 3 || i === 0) {
        for (const sz of [-W * 0.38, W * 0.38]) {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 5.2, 8), matDarkSteel);
          col.position.set(rx, 2.6, sz);
          col.castShadow = true;
          g.add(col);
        }
      }
    }
    addBox(g, L - 2.0, 0.12, 0.36, 0, 6.2, 0, matWarmStrip, false, false);

    // Authentic Circle Line Amber "CC24 Kent Ridge" MRT Fascia Signage!
    const mrtTex = createMrtSignTexture();
    const mrtSignMat = new THREE.MeshStandardMaterial({
      map: mrtTex,
      roughness: 0.24,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: mrtTex,
      emissiveIntensity: 0.22,
    });
    glowTargets.push({ material: mrtSignMat, dayEmissive: 0.16, nightEmissive: 1.2 });

    addBox(g, Math.min(15.5, L * 0.7), 3.1, 0.52, 0, 5.3, W * 0.44, mrtSignMat, true, false);
    addBox(g, Math.min(16.0, L * 0.72), 0.34, 0.62, 0, 3.65, W * 0.44, matMrtOrange, false, false);

    // Clean freestanding MRT totem placed OFF the service road (verified clear at 884, 244!)
    const pylonX = 884.0;
    const pylonZ = 244.0;
    const pylonY = terrain.getGroundHeight(pylonX, pylonZ);
    const pylonG = new THREE.Group();
    pylonG.position.set(pylonX, 0, pylonZ);
    pylonG.rotation.y = obb.rotY;
    root.add(pylonG);
    addBox(pylonG, 1.8, 6.4, 0.55, 0, pylonY + 2.7, 0, matDarkSteel, true, true);
    addBox(pylonG, 1.9, 0.65, 0.6, 0, pylonY + 5.7, 0, matMrtOrange, false, false);
    addBox(pylonG, 5.6, 1.5, 0.34, 0, pylonY + 4.4, 0, mrtSignMat, false, false);

    colliders.push(
      makePolygonCollider('kr-mrt-station', poly, foundBottom, datumY + 6.6, {
        isRoof: true,
      })
    );
  }

  // =========================================================================
  // 9. SUBTLE AUTHENTIC CANTEEN SIGNAGE & NEAT OUTDOOR SEATING (ALL 6 CANTEENS)
  //    The Deck, Techno Edge, Frontier, Fine Food, Flavours @ UTown, The Terrace
  //    Placed cleanly OFF all roads & footpaths (verified >= 7.9m road clearance)!
  // =========================================================================
  {
    const verifiedSpots: Record<string, [number, number, number]> = {
      'the-deck': [-408.9, 216.0, 0.4],
      'techno-edge': [-520.2, -158.6, 1.1],
      frontier: [459.4, 40.8, -0.8],
      'fine-food': [-309.9, -856.4, -0.6],
      flavours: [-414.5, -932.3, 0.75],
      'the-terrace': [-247.9, 264.6, 2.1],
    };

    const activeBuildings = world.buildings.filter((b) => !replacedIds.has(b.id));

    for (let cIdx = 0; cIdx < world.canteens.length; cIdx++) {
      const c = world.canteens[cIdx];
      const spot = verifiedSpots[c.id];
      let px = spot ? spot[0] : c.x;
      let pz = spot ? spot[1] : c.z;
      const rotY = spot ? spot[2] : (cIdx * 0.7) % (Math.PI * 2);

      // Safety fallback check against any building polygon
      if (activeBuildings.some((b) => pointInPoly(px, pz, b.poly))) {
        px = c.x;
        pz = c.z;
      }

      const gY = terrain.getGroundHeight(px, pz);
      const cg = new THREE.Group();
      cg.position.set(px, 0, pz);
      cg.rotation.y = rotY;
      root.add(cg);

      // Compact, tasteful architectural stone curb & signboard totem (never blocks footpaths!)
      const baseTop = gY + 0.16;
      const baseBot = gY - 2.4;
      addBox(cg, 5.4, baseTop - baseBot, 2.8, 0, (baseTop + baseBot) * 0.5, 0, matWarmConcrete, false, true);

      // Sleek architectural signboard totem with crisp 1024x256 typography (anisotropy = 8)
      const signTex = createSignTexture(c.name.toUpperCase(), `${c.area.toUpperCase()} · DINING`, {
        bg: '#182230',
        fg: '#ffffff',
        accent: '#ef7c00',
        accentSide: 'left',
        width: 1024,
        height: 256,
        titleSize: 76,
      });
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex,
        roughness: 0.28,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: signTex,
        emissiveIntensity: 0.16,
      });
      glowTargets.push({ material: signMat, dayEmissive: 0.12, nightEmissive: 0.96 });

      // Twin slim dark-steel posts + crisp double-sided signboard
      addBox(cg, 0.16, 2.6, 0.16, -2.05, baseTop + 1.3, -0.75, matDarkSteel, true, false);
      addBox(cg, 0.16, 2.6, 0.16, 2.05, baseTop + 1.3, -0.75, matDarkSteel, true, false);
      addBox(cg, 4.4, 1.15, 0.22, 0, baseTop + 2.05, -0.75, signMat, true, false);
      // Warm subtle top light bar
      addBox(cg, 3.8, 0.08, 0.18, 0, baseTop + 2.68, -0.75, matWarmStrip, false, false);

      // Pair of neat timber-and-steel outdoor seating tables beside the signboard
      for (const tx of [-1.45, 1.45]) {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.72, 6), matDarkSteel);
        stem.position.set(tx, baseTop + 0.36, 0.55);
        cg.add(stem);
        addBox(cg, 1.45, 0.08, 0.85, tx, baseTop + 0.74, 0.55, matTimber, true, true);
        addBox(cg, 1.35, 0.36, 0.3, tx, baseTop + 0.2, 1.12, matConcrete, false, true);
        addBox(cg, 1.35, 0.36, 0.3, tx, baseTop + 0.2, -0.02, matConcrete, false, true);
      }

      colliders.push(
        makeRotatedBoxCollider(
          `canteen-sign-${c.id}`,
          px,
          pz,
          rotY,
          0,
          -0.75,
          4.5,
          0.6,
          baseBot,
          baseTop + 2.7
        )
      );
    }
  }

  // -------------------------------------------------------------------------
  // Per-frame dusk/night lighting & aquatic shimmer update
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
      const shimmer = 0.92 + 0.08 * Math.sin(elapsed * 2.1);
      wt.material.emissiveIntensity =
        (wt.baseEmissive + (wt.nightEmissive - wt.baseEmissive) * nf) * shimmer;
    }
  }

  return { replacedIds, colliders, update };
}
