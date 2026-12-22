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
  addFacadeWalls,
  addRoofSolarGrid,
  cleanPoly,
  clipPolyHalfPlane,
  clipPolyToConvex,
  createFacadeMaterial,
  createLetteringTexture,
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
  rectPoly,
  sampleFootprintElevation,
  type GlowTarget,
  type WaterTarget,
} from './geom';
import { collidersAroundCarve, extrudeAroundCarve, inAnyCarve, onAnyCarveCut, outsideCarves, planCanteenCarve } from './canteens';
import { buildClbForum, buildClbInterior, perimeterSlots } from './library';
import { buildCom1Lobby } from './com1';

type P2 = [number, number];

// ---------------------------------------------------------------------------
// Specialty high-res signage & curved architectural geometries
// ---------------------------------------------------------------------------

function createMrtSignTexture(exit = 'A'): THREE.CanvasTexture {
  // Kent Ridge Exit A overhead sign (references/kr-mrt/ref_02); Exit B reuses the layout
  const w = 1024;
  const h = 144;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2c3d52';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#c8ccd0';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);

  const pill = (x: number, y: number, pw: number, ph: number, r: number, fill: string): void => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + pw - r, y);
    ctx.quadraticCurveTo(x + pw, y, x + pw, y + r);
    ctx.lineTo(x + pw, y + ph - r);
    ctx.quadraticCurveTo(x + pw, y + ph, x + pw - r, y + ph);
    ctx.lineTo(x + r, y + ph);
    ctx.quadraticCurveTo(x, y + ph, x, y + ph - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();
  };

  // MRT logo badge (yellow rounded rectangle with dark mark + "MRT")
  pill(26, 34, 150, 76, 14, '#f2c230');
  ctx.fillStyle = '#2c3d52';
  ctx.font = '900 44px "Inter", "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MRT', 101, 73);

  // Circle Line code pill
  pill(214, 38, 150, 68, 30, '#f5a623');
  ctx.fillStyle = '#1d232b';
  ctx.font = '800 46px "Inter", "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('CC24', 289, 73);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = '700 70px "Inter", "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('Kent Ridge', 392, 76);

  // Exit letter box
  ctx.fillStyle = '#f2c230';
  ctx.fillRect(w - 128, 22, 100, 100);
  ctx.fillStyle = '#1d232b';
  ctx.textAlign = 'center';
  ctx.font = '900 80px "Inter", "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(exit, w - 78, 76);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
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
  // Note: no environment map in the scene, so high metalness renders near-black — keep it low
  const matSilverMetal = new THREE.MeshStandardMaterial({
    color: 0xcdd3d8,
    roughness: 0.4,
    metalness: 0.32,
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

      // The Terrace canteen occupies the south wing toward COM2 (canteens.ts carves it out)
      const terraceCarve = planCanteenCarve(
        'the-terrace',
        poly,
        terrain,
        Array.from({ length: levels }, (_, i) => datumY + (i + 1) * floorH),
        { minFloor: datumY }
      );

      // 6-storey glazed curtain wall extruded strictly from exact COM3 OSM polygon (with holes!)
      extrudeAroundCarve(root, poly, com3.holes, datumY, roofY, matCoolWindow, terraceCarve, true, false);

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
        ...collidersAroundCarve('com3-main', poly, foundBottom, roofY + 0.35, terraceCarve, {
          isRoof: true,
          isClimbable: true,
        })
      );
    }

    // --- COM1 (w54619721) ---
    // NUS SoC moved into COM1 in 2007; described by students as a "white, old-looking
    // building". The only on-site SoC photo of that era (references/soc-com/ref_01, COM2)
    // shows the house style: pale cream walls, recessed strip windows under horizontal
    // aluminium louvre sunshades, square columns and a pale box-frame entrance portal with
    // "COMPUTING COMx" lettering. (ref_02–04 show the old S15–S17 Science/SoC blocks, not COM1.)
    const com1 = findById('w54619721') ?? findByLandmark('com1')[0];
    if (com1) {
      replacedIds.add(com1.id);
      const poly = cleanPoly(com1.poly);
      const elev = sampleFootprintElevation(poly, com1.cx, com1.cz, terrain);
      const datumY = elev.midY + 0.2;
      const foundBottom = elev.minY - 6.0;
      const levels = 4;
      const floorH = 3.95;
      const roofY = datumY + levels * floorH;

      const matCom1 = createFacadeMaterial({
        bayW: 7.2,
        floorH,
        wall: '#ece6d9',
        glass: '#3f4c55',
        frame: '#2c3238',
        mullions: 3,
        winX0: 0.08,
        winX1: 0.92,
        winY0: 0.3,
        winY1: 0.74,
        louvres: 3,
        louvreColor: '#dfe2e3',
        band: '#e1dacb',
        bandFrac: 0.12,
      });
      glowTargets.push({ material: matCom1, dayEmissive: 0.0, nightEmissive: 0.8 });
      const matCom1Solid = new THREE.MeshStandardMaterial({ color: 0xe8e2d5, roughness: 0.82 });

      const wallBase = Math.min(datumY, elev.minY - 0.3);
      // Level 1 lobby on the Computing Drive face (com1.ts), carved out of the block
      const carve = planCanteenCarve(
        'com1-l1',
        poly,
        terrain,
        Array.from({ length: levels }, (_, i) => datumY + (i + 1) * floorH),
        { minFloor: -Infinity }
      );
      addExtrudedPoly(root, poly, com1.holes, foundBottom, wallBase, matPlinth, true, true);
      if (!carve) {
        addFacadeWalls(root, poly, wallBase, roofY, matCom1, 7.2);
      } else {
        const onCut = (mx: number, mz: number): boolean =>
          carve.cuts.some((c) => Math.abs((mx - c.px) * c.nx + (mz - c.pz) * c.nz) < 0.05);
        const inHall = (mx: number, mz: number): boolean =>
          carve.cuts.every((c) => (mx - c.px) * c.nx + (mz - c.pz) * c.nz >= 0);
        const hallBase = carve.inside(poly);
        if (hallBase.length >= 3) addExtrudedPoly(root, hallBase, undefined, wallBase - 0.1, carve.floorY, matPlinth, true, true);
        addFacadeWalls(root, poly, wallBase, carve.floorY, matPlinth, 7.2, true, true, (_nx, _nz, mx, mz) => inHall(mx, mz));
        addFacadeWalls(root, poly, wallBase, carve.floorY, matCom1, 7.2, true, true, (_nx, _nz, mx, mz) => !inHall(mx, mz));
        for (const piece of carve.outside(poly)) {
          addFacadeWalls(root, piece, carve.floorY, carve.slabTop, matCom1, 7.2, true, true, (_nx, _nz, mx, mz) => !onCut(mx, mz));
        }
        addFacadeWalls(root, poly, carve.slabTop, roofY, matCom1, 7.2);
      }
      extrudeAroundCarve(root, offsetPoly(poly, -0.3), com1.holes, carve ? wallBase : datumY, roofY, matCom1Solid, carve, false, false);
      // Square columns between bays + slab-edge ledges
      addPerimeterInstances(
        root,
        poly,
        7.2,
        new THREE.BoxGeometry(0.7, roofY - datumY, 0.5),
        datumY + (roofY - datumY) * 0.5,
        0.2,
        matCom1Solid,
        { minEdgeLen: 5.0 }
      );
      for (let f = 1; f <= levels; f++) {
        const fy = datumY + f * floorH;
        addPerimeterTrim(root, poly, fy - 0.35, fy + 0.1, 0.55, 0.2, matCom1Solid, true, true);
      }
      addExtrudedPoly(root, poly, com1.holes, roofY - 0.08, roofY + 0.22, matConcrete, false, true);
      addPerimeterTrim(root, poly, roofY, roofY + 0.9, 0.6, 0.3, matCom1Solid, true, true);

      // Pale box-frame entrance portal with a curved canopy + "COMPUTING COM1" (COM2 style)
      // (at the lobby's main door when the lobby is built, else on the south-east end as before)
      const lobbyDoor = carve ? buildCom1Lobby(root, carve, terrain, colliders, glowTargets) : null;
      const com1Mount = lobbyDoor ?? findEdgeFacingPoint(poly, -240, 210, 10);
      const portY = lobbyDoor ? carve!.floorY : datumY;
      const canG = new THREE.Group();
      canG.position.set(com1Mount.x, portY, com1Mount.z);
      canG.rotation.y = lobbyDoor ? lobbyDoor.rot : (com1Mount as { rotY: number }).rotY;
      root.add(canG);
      const portW = 11;
      const portD = 4.5;
      const portH = 7.4;
      const portFoot = 3.0; // piers run down to the sloping drive
      addBox(canG, 1.1, portH + portFoot, portD, -portW / 2, (portH - portFoot) / 2, portD / 2, matWhiteWall, true, true);
      addBox(canG, 1.1, portH + portFoot, portD, portW / 2, (portH - portFoot) / 2, portD / 2, matWhiteWall, true, true);
      if (lobbyDoor) {
        for (const sd of [-1, 1]) {
          colliders.push(makeRotatedBoxCollider(`com1-portal-${sd}`, com1Mount.x, com1Mount.z, lobbyDoor.rot, (sd * portW) / 2, portD / 2, 1.1, portD, portY - portFoot, portY + portH));
        }
      }
      addBox(canG, portW + 1.1, 2.2, portD, 0, portH - 1.1, portD / 2, matWhiteWall, true, true);
      const com1Tex = createSignTexture('COMPUTING', 'COM1', {
        bg: '#c4d2dc',
        fg: '#ffffff',
        titleSize: 92,
      });
      const com1SignMat = new THREE.MeshStandardMaterial({ map: com1Tex, roughness: 0.4 });
      addBox(canG, portW - 0.2, 2.0, 0.1, 0, portH - 1.1, portD + 0.02, com1SignMat, false, false);
      const canopyGeo = new THREE.CylinderGeometry(0.5, 0.5, portW - 1.2, 12, 1, false, 0, Math.PI);
      canopyGeo.rotateZ(Math.PI / 2);
      const canopy = new THREE.Mesh(canopyGeo, matWhiteWall);
      canopy.position.set(0, 3.6, portD + 0.4);
      canG.add(canopy);
      addBox(canG, portW - 1.2, 0.15, 2.2, 0, 3.6, portD - 0.7, matWhiteWall, false, true);

      colliders.push(
        ...collidersAroundCarve('com1-main', poly, foundBottom, roofY + 0.3, carve, {
          isRoof: true,
          isClimbable: true,
        })
      );
    }
  }

  // =========================================================================
  // 3. CENTRAL LIBRARY (CLB) & ANNEXE — clb (w54583490 & w140087398) + FORUM
  //    Per references/clb-forum/ref_01: white-painted 1980s concrete — big square
  //    multi-storey columns standing proud of the facade, deep floor-slab edges with steel
  //    railings along open corridors, recessed dark-framed strip glazing, and a heavy flat
  //    roof slab cantilevering well past the columns. (The previous dense precast "fins"
  //    and blue sign board were not supported by the photo.) ref_02–04 are interiors.
  // =========================================================================
  {
    const mainClb = findById('w54583490') ?? findByLandmark('clb')[0];
    const annexeClb = findById('w140087398') ?? findByLandmark('clb').find((b) => b.id !== mainClb?.id);

    const clbFloorH = 4.0;
    const matClbFacade = createFacadeMaterial({
      bayW: 3.6,
      floorH: clbFloorH,
      wall: '#efeee9',
      glass: '#56666e',
      frame: '#30363c',
      mullions: 2,
      winX0: 0.0,
      winX1: 1.0,
      winY0: 0.28,
      winY1: 0.9,
    });
    glowTargets.push({ material: matClbFacade, dayEmissive: 0.0, nightEmissive: 0.8 });
    const matClbWhite = new THREE.MeshStandardMaterial({ color: 0xf0efea, roughness: 0.78 });
    const matRail = new THREE.MeshStandardMaterial({ color: 0x8d949a, roughness: 0.5, metalness: 0.3 });

    const buildClbBlock = (b: BuildingDef, levels: number, id: string, carveKey?: string, level1Y?: number): void => {
      replacedIds.add(b.id);
      const poly0 = cleanPoly(b.poly);
      // The Chinese Library block (w140087374, 6 storeys / 24 m like the main block in OSM) shares
      // its west and south walls with the main block, and the CL map 2024 draws its Level 1 as one
      // floor with the main block's (CALR, NUS Co-op): build both as one host so that floor can run
      // through. The block datum / levels stay the main block's.
      const chinese = carveKey === 'clb-l1' ? findById('w140087374') : undefined;
      const merged = chinese ? stitchSharedEdgeUnion(b.poly as P2[], chinese.poly as P2[]) : null;
      if (chinese && merged) replacedIds.add(chinese.id);
      const poly = merged ? cleanPoly(merged) : poly0;
      const elev = sampleFootprintElevation(poly0, b.cx, b.cz, terrain);
      const datumY = level1Y ?? elev.midY + 0.2;
      const foundBottom = elev.minY - 6.0;
      const roofY = datumY + levels * clbFloorH;
      const inset = 1.6;
      const recessed = offsetPoly(poly, -inset);
      const wallBase = Math.min(datumY, elev.minY - 0.3);
      // Level 1 interior (library.ts): a hall carved out of the block behind the colonnade
      const slabs = Array.from({ length: levels }, (_, i) => datumY + (i + 1) * clbFloorH);
      const carve = carveKey ? planCanteenCarve(carveKey, poly, terrain, slabs, { minFloor: -Infinity, hostInset: inset, floorY: level1Y }) : null;
      // Level 1 north of the east arm, in the Chinese Library part (same floor + slab as the hall)
      const ne =
        carve && merged
          ? planCanteenCarve('clb-l1-ne', poly, terrain, slabs, { minFloor: -Infinity, hostInset: inset, slabTop: carve.slabTop, floorY: carve.floorY })
          : null;
      // The open CL Forum under the block, south of the Level 1 glass wall (same slab above)
      const forum =
        carve && carveKey === 'clb-l1'
          ? planCanteenCarve('clb-forum', poly, terrain, slabs, { minFloor: -Infinity, hostInset: 0, slabTop: carve.slabTop })
          : null;
      // ... and its south part: bleachers, aisle steps and the flight up to the south face
      const south = forum ? planCanteenCarve('clb-forum-s', poly, terrain, slabs, { minFloor: -Infinity, hostInset: 0, slabTop: carve!.slabTop }) : null;
      const south2 = south ? planCanteenCarve('clb-forum-s2', poly, terrain, slabs, { minFloor: -Infinity, hostInset: 0, slabTop: carve!.slabTop }) : null;
      const carves = [carve, ne, forum, south, south2];
      for (const c of carves) if (c) c.framePoly = poly0;

      addExtrudedPoly(root, poly, b.holes, foundBottom, wallBase, matPlinth, true, true);
      // Recessed glazed walls behind the corridor/slab-edge line
      if (!carve) {
        addFacadeWalls(root, recessed, wallBase, roofY, matClbFacade, 3.6);
      } else {
        const onCut = (mx: number, mz: number): boolean => onAnyCarveCut(carves, mx, mz);
        const inHall = (mx: number, mz: number): boolean => inAnyCarve([carve, ne], mx, mz);
        // Solid podium under the hall + colonnade strip, up to the Level 1 floor
        for (const piece of [carve.inside(poly), ...(ne ? [ne.inside(poly)] : [])]) {
          if (piece.length >= 3) addExtrudedPoly(root, piece, undefined, wallBase - 0.1, carve.floorY, matPlinth, true, true);
        }
        // (the forum builds its own deck, steps and retaining walls: no walls on its open sides)
        addFacadeWalls(root, recessed, wallBase, carve.floorY, matPlinth, 3.6, true, true, (_nx, _nz, mx, mz) => inHall(mx, mz));
        for (const piece of outsideCarves([forum, south, south2], recessed)) {
          addFacadeWalls(root, piece, wallBase, carve.floorY, matClbFacade, 3.6, true, true, (_nx, _nz, mx, mz) => !inHall(mx, mz) && !onCut(mx, mz));
        }
        for (const piece of outsideCarves(carves, recessed)) {
          addFacadeWalls(root, piece, carve.floorY, carve.slabTop, matClbFacade, 3.6, true, true, (_nx, _nz, mx, mz) => !onCut(mx, mz));
        }
        addFacadeWalls(root, recessed, carve.slabTop, roofY, matClbFacade, 3.6);
      }
      // (with a carve, start the core at the wall base so the hall's cut faces close the
      // hall from floor to slab even where Level 1 sits below the block's datum)
      extrudeAroundCarve(root, offsetPoly(recessed, -0.3), undefined, carve ? wallBase : datumY, roofY, matClbWhite, carves, false, false);
      // Deep white slab edges + steel corridor railings at every upper floor
      for (let f = 1; f < levels; f++) {
        const fy = datumY + f * clbFloorH;
        addPerimeterTrim(root, poly, fy - 0.55, fy + 0.15, 0.0, 1.7, matClbWhite, true, true);
        addPerimeterTrim(root, poly, fy + 0.95, fy + 1.05, 0.0, 0.06, matRail, false, false);
      }
      // Big square columns standing proud of the facade, full height
      const colBase = level1Y === undefined ? datumY : wallBase;
      addPerimeterInstances(
        root,
        poly,
        7.2,
        new THREE.BoxGeometry(1.05, roofY - colBase, 1.05),
        (roofY + colBase) * 0.5,
        0.2,
        matClbWhite,
        { minEdgeLen: 6.0, castShadow: true }
      );
      // Heavy flat roof slab cantilevering ~2.6 m past the columns
      const roofPoly = offsetPoly(poly, 2.6);
      addExtrudedPoly(root, roofPoly, undefined, roofY - 0.2, roofY + 0.95, matClbWhite, true, true);
      addPerimeterTrim(root, roofPoly, roofY + 0.95, roofY + 2.0, 0.0, 0.08, matRail, false, false);
      colliders.push(
        ...collidersAroundCarve(id, poly, foundBottom, roofY + 0.95, carves, {
          isRoof: true,
          isClimbable: true,
        })
      );
      if (carve) {
        const cols = perimeterSlots(poly, 7.2, 6.0, 0.2);
        // the facade columns standing in the open colonnade strip need colliders now
        cols.forEach(([x, z], i) => {
          if (inAnyCarve([carve, ne], x, z)) colliders.push(makeRotatedBoxCollider(`${id}-col-${i}`, x, z, 0, 0, 0, 1.1, 1.1, carve.floorY, carve.slabTop));
          else if (forum && inAnyCarve([forum, south, south2], x, z)) colliders.push(makeRotatedBoxCollider(`${id}-col-${i}`, x, z, 0, 0, 0, 1.1, 1.1, forum.floorY, forum.slabTop));
        });
        // (forum first: its deck is a ground pad the Level 1 doors read)
        if (forum) buildClbForum(root, forum, carve, terrain, colliders, glowTargets, cols, datumY, south, south2);
        buildClbInterior(root, carve, world, terrain, colliders, glowTargets, cols, forum, ne);
      }
    };

    // Level 1 is the open CL Forum's floor, level with the forecourt on Kent Ridge Crescent's side and the lawn at
    // the lifts on the garden side (360-degree photos, see SPOTS in scripts/build_dtm.py); Level 2 is one 4 m storey
    // up. The hill rises over the north and south ends.
    if (mainClb) buildClbBlock(mainClb, 6, 'clb-main', 'clb-l1', terrain.getGroundHeight(-404, 8) + 0.05);
    if (annexeClb) buildClbBlock(annexeClb, 5, 'clb-annexe');

    // Glazed lift tower on the garden face, outside the forum's two lifts (OSM elevator nodes (-358.7, 37.2) and
    // (-360, 41.5)): ochre sides, dark mullions, a band at every floor, grey plinth with a blank grey wall beside
    // it (user panorama from the garden, Nov 2012; ochre side also in references/clb-forum/ref_01.jpg)
    if (mainClb) {
      const baseY = terrain.getGroundHeight(-404, 8) + 0.05;
      const topY = baseY + 6 * clbFloorH;
      const rot = Math.atan2(-0.3252, 0.9456); // local x = out of the face, local z = along it
      const tower = new THREE.Group();
      tower.name = 'clb-lift-tower';
      tower.position.set(-354.3, 0, 38.9);
      tower.rotation.y = rot;
      const matOchre = new THREE.MeshStandardMaterial({ color: 0xc9995a, roughness: 0.8 });
      const matBand = new THREE.MeshStandardMaterial({ color: 0x5d5a55, roughness: 0.8 });
      const matPlinth = new THREE.MeshStandardMaterial({ color: 0x8b8e90, roughness: 0.85 });
      const matPane = new THREE.MeshStandardMaterial({ color: 0x3c5f80, roughness: 0.15, metalness: 0.5 });
      const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: THREE.Material): void => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), m);
        mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
        mesh.castShadow = mesh.receiveShadow = true;
        tower.add(mesh);
      };
      box(-1.4, 1.3, baseY - 1.5, topY, -2, -1.85, matOchre);
      box(-1.4, 1.3, baseY - 1.5, topY, 1.85, 2, matOchre);
      box(-1.3, 1.2, baseY + 1.2, topY, -1.85, 1.85, matPane);
      box(-1.4, 1.36, baseY - 1.5, baseY + 1.2, -2.05, 2.05, matPlinth);
      box(-1.4, 0.9, baseY - 1.5, baseY + 4, 2, 4.6, matPlinth);
      for (let f = 1; f <= 6; f++) box(-1.3, 1.32, baseY + f * clbFloorH - 0.25, baseY + f * clbFloorH + 0.1, -1.85, 1.85, matBand);
      for (const z of [-0.62, 0.62]) box(1.1, 1.3, baseY + 1.2, topY, z - 0.14, z + 0.14, matBand);
      root.add(tower);
      colliders.push(makeRotatedBoxCollider('clb-lift-tower', -354.3, 38.9, rot, 0, 0, 2.7, 4.1, baseY - 1.5, topY, { isRoof: true }));
      const [wx, wz] = [-354.3 - 0.25 * 0.9456 - 3.3 * 0.3252, 38.9 - 0.25 * 0.3252 + 3.3 * 0.9456];
      colliders.push(makeRotatedBoxCollider('clb-lift-tower-wall', wx, wz, rot, 0, 0, 2.3, 2.6, baseY - 1.5, baseY + 4, { isRoof: true }));
    }

    // (The invented "CENTRAL FORUM" stepped plaza + canopy that stood east of the block at
    // (-332, 26) is gone: the real CL Forum is the open ground floor under the block, built in
    // library.ts buildClbForum.)
  }

  // =========================================================================
  // 4. YUSOF ISHAK HOUSE (YIH) — yih (w54583491), as reopened in 2025 (adaptive reuse)
  //    NUS CDE design notes: original 1970s concrete frame kept; terraced form on the Kent
  //    Ridge slope; new cream fluted precast panels + perforated vertical fins that
  //    reinterpret the original horizontal striations; the six original vaulted arches kept;
  //    a screened clerestory over the naturally ventilated central atrium; rooftop PV.
  //    OSA: four levels incl. a roof terrace. (references/yih/ref_04: stepped/terraced
  //    massing over a row of arches in the reopening graphic.) The old tensile sail canopy
  //    was not supported by any source and has been removed.
  // =========================================================================
  {
    const yih = findById('w54583491') ?? findByLandmark('yih')[0];
    if (yih) {
      replacedIds.add(yih.id);
      const poly = cleanPoly(yih.poly);
      const obb = computeBuildingOBB(yih, terrain, -239.8, -267.1);
      const foundBottom = obb.minY - 6.0;
      const datumY = obb.midY;
      const flH = 4.4;
      const matYihPrecast = createFacadeMaterial({
        bayW: 4.8,
        floorH: flH,
        wall: '#e2d8c5',
        glass: '#6e7f84',
        frame: '#d8ccb6',
        mullions: 7,
        winX0: 0.0,
        winX1: 1.0,
        winY0: 0.3,
        winY1: 0.84,
        flutes: 16,
        band: '#cfc3ad',
        bandFrac: 0.07,
      });
      glowTargets.push({ material: matYihPrecast, dayEmissive: 0.0, nightEmissive: 0.8 });
      const matYihSlab = new THREE.MeshStandardMaterial({ color: 0xe0d6c3, roughness: 0.85 });

      // Terraced massing: L1–L2 on the full footprint, L3 and roof-terrace pavilion stepped back
      const tiers: { inset: number; y0: number; y1: number }[] = [
        { inset: 0, y0: datumY, y1: datumY + flH * 2 },
        { inset: 2.6, y0: datumY + flH * 2, y1: datumY + flH * 3 },
      ];
      addExtrudedPoly(root, poly, yih.holes, foundBottom, Math.min(datumY, obb.minY - 0.3), matPlinth, true, true);
      for (const t of tiers) {
        const tp = t.inset > 0 ? offsetPoly(poly, -t.inset) : poly;
        // On the downhill side the lowest tier continues down the slope as extra storeys
        const wallBase = t.inset > 0 ? t.y0 : obb.minY - 0.3;
        addFacadeWalls(root, tp, wallBase, t.y1, matYihPrecast, 4.8);
        addExtrudedPoly(root, offsetPoly(tp, -0.3), undefined, t.y0, t.y1, matYihSlab, false, false);
        // Deep horizontal slab edge at each terrace (the "striations")
        addPerimeterTrim(root, tp, t.y1 - 0.15, t.y1 + 0.45, 0.6, 0.3, matYihSlab, true, true);
        addPerimeterTrim(root, tp, t.y0 + flH - 0.1, t.y0 + flH + 0.35, 0.45, 0.2, matYihSlab, false, true);
      }
      const roofY = datumY + flH * 3;
      const terracePoly = offsetPoly(poly, -2.6);
      addExtrudedPoly(root, terracePoly, undefined, roofY - 0.1, roofY + 0.3, matYihSlab, false, true);
      // Roof-terrace railing
      addPerimeterTrim(root, terracePoly, roofY + 0.3, roofY + 1.35, 0.02, 0.06, matCanopyGlass, false, false);

      // Screened clerestory over the central atrium (the "thermodynamic lung") + rooftop PV
      const lungG = new THREE.Group();
      lungG.position.set(obb.cx, roofY + 0.3, obb.cz);
      lungG.rotation.y = obb.rotY;
      root.add(lungG);
      const lungL = Math.min(20, obb.length * 0.18);
      const lungW = Math.min(12, obb.width * 0.2);
      addBox(lungG, lungL, 3.6, lungW, 0, 1.8, 0, matCoolWindow, false, true);
      addBox(lungG, lungL + 1.4, 0.4, lungW + 1.4, 0, 3.8, 0, matYihSlab, true, true);
      const screenFins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 3.4, 0.5), matYihSlab, 2 * Math.floor(lungL / 0.8) + 2 * Math.floor(lungW / 0.8));
      {
        const dm = new THREE.Object3D();
        let k = 0;
        for (const side of [-1, 1]) {
          for (let i = 0; i < Math.floor(lungL / 0.8); i++) {
            dm.position.set(-lungL / 2 + 0.4 + i * 0.8, 1.8, side * (lungW / 2 + 0.35));
            dm.rotation.set(0, Math.PI / 2, 0);
            dm.updateMatrix();
            screenFins.setMatrixAt(k++, dm.matrix);
          }
          for (let i = 0; i < Math.floor(lungW / 0.8); i++) {
            dm.position.set(side * (lungL / 2 + 0.35), 1.8, -lungW / 2 + 0.4 + i * 0.8);
            dm.rotation.set(0, 0, 0);
            dm.updateMatrix();
            screenFins.setMatrixAt(k++, dm.matrix);
          }
        }
      }
      lungG.add(screenFins);
      const pvObb = computePolyOBB(terracePoly, terrain);
      addRoofSolarGrid(root, terracePoly, undefined, pvObb, roofY + 0.3, matSolarPanel, {
        panelW: 4.2,
        panelD: 2.1,
        gapX: 0.6,
        gapZ: 1.4,
        margin: 3.5,
        localFilter: (lx, lz) => Math.abs(lx) > lungL * 0.5 + 4 || Math.abs(lz) > lungW * 0.5 + 4,
      });

      // The six original vaulted arches (retained) along the main frontage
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
        const archGeo = new THREE.TorusGeometry(archR, 0.42, 8, 18, Math.PI);
        archGeo.scale(1, 1, 2.2);
        const archMesh = new THREE.Mesh(archGeo, matYihSlab);
        archMesh.position.set(ax, archSpringY, 0.45);
        archMesh.castShadow = true;
        archMesh.receiveShadow = true;
        archG.add(archMesh);
        if (a === 0) {
          addBox(archG, 0.72, archSpringY + 0.4, 1.8, ax - bayW * 0.5, archSpringY * 0.5, 0.45, matYihSlab, true, true);
        }
        addBox(archG, 0.72, archSpringY + 0.4, 1.8, ax + bayW * 0.5, archSpringY * 0.5, 0.45, matYihSlab, true, true);
      }
      addBox(archG, archSpan + 0.8, 0.5, 1.9, 0, archSpringY + archR + 0.45, 0.45, matYihSlab, true, true);

      // Pin-mounted name lettering on the frontage parapet
      const yihTex = createLetteringTexture('YUSOF ISHAK HOUSE', '#4a3f33', { weight: 600, spacing: 0.3 });
      const yihSignMat = new THREE.MeshStandardMaterial({ map: yihTex, transparent: true, alphaTest: 0.4, roughness: 0.6 });
      const yihSign = new THREE.Mesh(new THREE.PlaneGeometry(16, 2.0), yihSignMat);
      yihSign.position.set(archMount.x + archMount.nx * 0.75, datumY + flH * 2 - 1.3, archMount.z + archMount.nz * 0.75);
      yihSign.rotation.y = archMount.rotY;
      root.add(yihSign);

      colliders.push(
        makePolygonCollider('yih-main', poly, foundBottom, datumY + flH * 2 + 0.45, {
          isRoof: true,
          isClimbable: true,
        })
      );
      colliders.push(
        makePolygonCollider('yih-upper', terracePoly, datumY + flH * 2, roofY + 0.3, {
          isRoof: true,
          isClimbable: true,
        })
      );
    }
  }

  // =========================================================================
  // 5. UNIVERSITY CULTURAL CENTRE (UCC) — ucc (w54583930)
  //    Per references/ucc-museum/ref_01–04: NOT a wave roof. A ~3-storey curved glass
  //    foyer curtain wall with horizontal silver rails on the north frontage, pinkish
  //    travertine-clad blocks, taller flat-roofed off-white concrete auditorium volumes
  //    with sparse small square windows behind, and a porte-cochère with a glass barrel
  //    canopy on cream columns at the drop-off.
  // =========================================================================
  {
    const ucc = findById('w54583930') ?? findByLandmark('ucc')[0];
    if (ucc) {
      replacedIds.add(ucc.id);
      const poly = cleanPoly(ucc.poly);
      const obb = computeBuildingOBB(ucc, terrain, -410, -490);
      const datumY = obb.midY + 0.2;
      const foundBottom = obb.minY - 6.0;
      const baseH = 14.2;
      const roofY = datumY + baseH;

      const matStone = createFacadeMaterial({
        bayW: 3.2,
        floorH: 2.4,
        wall: '#d2bcab',
        glass: '#000',
        winX0: 0,
        winX1: 0,
        winY0: 0,
        winY1: 0,
        speckle: 0.12,
        joints: 'rgba(150,120,105,0.55)',
      });
      const matFoyerWall = createFacadeMaterial({
        bayW: 3.0,
        floorH: 4.7,
        wall: '#d7dcdf',
        glass: '#93abb2',
        winX0: 0.02,
        winX1: 0.98,
        winY0: 0.07,
        winY1: 0.97,
        frame: '#c9d0d4',
        band: '#eef0f1',
        bandFrac: 0.07,
        glow: '#ffe2b0',
      });
      glowTargets.push({ material: matFoyerWall, dayEmissive: 0.0, nightEmissive: 0.85 });
      const matHallWall = createFacadeMaterial({
        bayW: 7.5,
        floorH: 5.0,
        wall: '#e6e3dc',
        glass: '#55666e',
        winX0: 0.45,
        winX1: 0.53,
        winY0: 0.42,
        winY1: 0.56,
        speckle: 0.08,
        joints: 'rgba(160,156,148,0.45)',
      });
      const matRoofDeck = new THREE.MeshStandardMaterial({ color: 0xd8d5ce, roughness: 0.9 });

      // North-facing frontage (the curved foyer on Kent Ridge Crescent) is glass; the rest stone
      const isFoyer = (nx: number, nz: number): boolean => nz < -0.5 && Math.abs(nx) < 0.87;
      addExtrudedPoly(root, poly, ucc.holes, foundBottom, Math.min(datumY, obb.minY - 0.3), matPlinth, true, true);
      addFacadeWalls(root, poly, Math.min(datumY, obb.minY - 0.3), roofY, matFoyerWall, 3.0, true, true, (nx, nz) => isFoyer(nx, nz));
      addFacadeWalls(root, poly, Math.min(datumY, obb.minY - 0.3), roofY, matStone, 3.2, true, true, (nx, nz) => !isFoyer(nx, nz));
      addExtrudedPoly(root, offsetPoly(poly, -0.3), ucc.holes, datumY, roofY, matRoofDeck, false, true);
      addPerimeterTrim(root, poly, roofY - 0.2, roofY + 0.7, 0.3, 0.3, matWhiteWall, true, true);

      // Taller flat-roofed auditorium volumes (concert hall + theatre) behind the foyer
      const volumes: [number, number, number, number, number][] = [
        // lx, lz, sizeX, sizeZ, height above datum
        [-obb.length * 0.12, -obb.width * 0.02, obb.length * 0.3, obb.width * 0.5, 25.5],
        [obb.length * 0.2, -obb.width * 0.05, obb.length * 0.2, obb.width * 0.4, 21.5],
      ];
      for (const [lx, lz, sx, sz, h] of volumes) {
        const vp = clipPolyToConvex(poly, rectPoly(obb.cx, obb.cz, obb.rotY, lx, lz, sx, sz));
        if (vp.length < 3) continue;
        addFacadeWalls(root, vp, roofY, datumY + h, matHallWall, 7.5);
        addExtrudedPoly(root, offsetPoly(vp, -0.25), undefined, roofY, datumY + h, matRoofDeck, false, false);
        addExtrudedPoly(root, vp, undefined, datumY + h - 0.1, datumY + h + 0.6, matWhiteWall, true, true);
        colliders.push(makePolygonCollider(`ucc-volume-${lx.toFixed(0)}`, vp, roofY, datumY + h + 0.6, { isRoof: true }));
      }

      // Porte-cochère: cream columns + glass barrel-vault canopy at the drop-off (ref_01)
      const uccMount = findEdgeFacingPoint(poly, -410, -490, 14);
      const pc = new THREE.Group();
      pc.position.set(uccMount.x, datumY, uccMount.z);
      pc.rotation.y = uccMount.rotY;
      root.add(pc);
      const matCream = new THREE.MeshStandardMaterial({ color: 0xe8dcc6, roughness: 0.75 });
      const pcW = 16;
      const pcD = 9;
      addBox(pc, pcW, 0.9, pcD, 0, 5.2, pcD * 0.5 + 0.5, matCream, true, true);
      for (const sx of [-pcW * 0.42, -pcW * 0.14, pcW * 0.14, pcW * 0.42]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 4.8, 12), matCream);
        col.position.set(sx, 2.4, pcD - 0.4);
        col.castShadow = true;
        pc.add(col);
      }
      const vaultGeo = new THREE.CylinderGeometry(pcD * 0.55, pcD * 0.55, pcW - 0.6, 20, 1, true, -Math.PI * 0.35, Math.PI * 0.7);
      vaultGeo.rotateZ(Math.PI / 2);
      vaultGeo.scale(1, 0.28, 1);
      const vault = new THREE.Mesh(vaultGeo, matCanopyGlass);
      vault.position.set(0, 5.65 - pcD * 0.55 * 0.28 * Math.cos(Math.PI * 0.35), pcD * 0.5 + 0.5);
      pc.add(vault);

      colliders.push(
        makeRotatedBoxCollider('ucc-porte-cochere', uccMount.x, uccMount.z, uccMount.rotY, 0, pcD * 0.5 + 0.5, pcW, pcD, datumY + 4.75, datumY + 5.7, {
          isRoof: true,
        })
      );

      colliders.push(
        makePolygonCollider('ucc-main', poly, foundBottom, roofY + 0.7, {
          isRoof: true,
          isClimbable: true,
        })
      );
    }
  }

  // =========================================================================
  // 6. UNIVERSITY HALL — uhall (w140087580 Lee Kong Chian Wing & w140087584 Tan Chin Tuan Wing)
  //    Per references/uhall/ref_01–04: 6-storey light-grey speckled granite-clad block with
  //    recessed grouped strip windows; a 4-storey-high through-portal between the two wings
  //    (dark gridded soffit, glass lobby inside) facing Science Drive 4, crowned by dark
  //    pin-mounted "UNIVERSITY HALL" letters; a rooftop silver drum with a curved louvre
  //    sunshade, and a steel rooftop pergola frame above the portal.
  // =========================================================================
  {
    const uhallWings = [findById('w140087580'), findById('w140087584')].filter(
      (b): b is BuildingDef => Boolean(b)
    );
    if (uhallWings.length === 0) {
      uhallWings.push(...findByLandmark('uhall'));
    }

    const floorH = 4.2;
    const levels = 6;
    const portalLevels = 4;
    const portalHalfW = 12.5;
    const matGranite = createFacadeMaterial({
      bayW: 6.6,
      floorH,
      wall: '#ebe8e1',
      glass: '#93aab0',
      frame: '#9aa3a8',
      mullions: 3,
      winX0: 0.06,
      winX1: 0.94,
      winY0: 0.34,
      winY1: 0.8,
      speckle: 0.22,
      joints: 'rgba(120,120,116,0.35)',
    });
    glowTargets.push({ material: matGranite, dayEmissive: 0.0, nightEmissive: 0.55 });
    const matStorefront = createFacadeMaterial({
      bayW: 4.4,
      floorH,
      wall: '#ebe8e1',
      glass: '#6d8790',
      frame: '#b7bdc0',
      mullions: 1,
      winX0: 0.08,
      winX1: 0.92,
      winY0: 0.02,
      winY1: 0.86,
      speckle: 0.2,
    });
    glowTargets.push({ material: matStorefront, dayEmissive: 0.0, nightEmissive: 0.9 });
    const matSoffit = new THREE.MeshStandardMaterial({ color: 0x3b4045, roughness: 0.8, metalness: 0.2 });
    const matGraniteRoof = new THREE.MeshStandardMaterial({ color: 0xdcdad4, roughness: 0.9 });

    // Shared edge between the two wings (the portal axis) — derived from coincident vertices
    let shared: [[number, number], [number, number]] | null = null;
    if (uhallWings.length >= 2) {
      const a = cleanPoly(uhallWings[0].poly);
      const b = cleanPoly(uhallWings[1].poly);
      const common = a.filter(([x, z]) => b.some(([x2, z2]) => Math.hypot(x - x2, z - z2) < 0.6));
      let best = 0;
      for (const p of common) {
        for (const q of common) {
          const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
          if (d > best) {
            best = d;
            shared = [p, q];
          }
        }
      }
    }
    // Front end of the portal = the shared-edge endpoint nearest Science Drive 4 frontage
    const frontRef: [number, number] = [110, -10];
    let front: [number, number] | null = null;
    let back: [number, number] | null = null;
    if (shared) {
      const d0 = Math.hypot(shared[0][0] - frontRef[0], shared[0][1] - frontRef[1]);
      const d1 = Math.hypot(shared[1][0] - frontRef[0], shared[1][1] - frontRef[1]);
      [front, back] = d0 < d1 ? [shared[0], shared[1]] : [shared[1], shared[0]];
    }
    const axLen = front && back ? Math.hypot(back[0] - front[0], back[1] - front[1]) : 1;
    const ax = front && back ? (back[0] - front[0]) / axLen : 0;
    const az = front && back ? (back[1] - front[1]) / axLen : 1;

    let groundY = 0;
    for (const w of uhallWings) {
      groundY = Math.max(groundY, sampleFootprintElevation(cleanPoly(w.poly), w.cx, w.cz, terrain).midY);
    }
    const datumY = groundY + 0.2;
    const portalTopY = datumY + portalLevels * floorH;
    const roofY = datumY + levels * floorH;

    uhallWings.forEach((wing, wIdx) => {
      replacedIds.add(wing.id);
      const poly = cleanPoly(wing.poly);
      const elev = sampleFootprintElevation(poly, wing.cx, wing.cz, terrain);
      const foundBottom = elev.minY - 6.0;

      // Lower storeys clipped back from the portal axis to open the 25 m through-portal
      let lower = poly;
      if (front) {
        // Normal of the axis pointing into this wing
        let nx = -az;
        let nz = ax;
        if ((wing.cx - front[0]) * nx + (wing.cz - front[1]) * nz < 0) {
          nx = -nx;
          nz = -nz;
        }
        lower = clipPolyHalfPlane(poly, front[0] + nx * portalHalfW, front[1] + nz * portalHalfW, nx, nz);
      }

      addExtrudedPoly(root, lower, undefined, foundBottom, Math.min(datumY, elev.minY - 0.3), matPlinth, true, true);
      addFacadeWalls(root, lower, Math.min(datumY, elev.minY - 0.3), datumY + floorH, matStorefront, 4.4);
      addFacadeWalls(root, lower, datumY + floorH, portalTopY, matGranite, 6.6);
      addExtrudedPoly(root, offsetPoly(lower, -0.4), undefined, datumY, portalTopY, matGraniteRoof, false, false);
      // Upper storeys span the full footprint (bridging over the portal)
      addFacadeWalls(root, poly, portalTopY, roofY, matGranite, 6.6);
      addExtrudedPoly(root, offsetPoly(poly, -0.45), undefined, portalTopY - 0.6, portalTopY, matSoffit, false, true);
      addExtrudedPoly(root, offsetPoly(poly, -0.3), undefined, portalTopY, roofY, matGraniteRoof, false, false);
      // Flat roof with a slim granite parapet
      addExtrudedPoly(root, poly, undefined, roofY - 0.1, roofY + 0.2, matGraniteRoof, false, true);
      addPerimeterTrim(root, poly, roofY, roofY + 1.0, 0.05, 0.35, matGraniteRoof, true, true);

      colliders.push(
        makePolygonCollider(`uhall-wing-${wIdx}-base`, lower, foundBottom, portalTopY, {
          isClimbable: true,
        })
      );
      colliders.push(
        makePolygonCollider(`uhall-wing-${wIdx}`, poly, portalTopY - 0.6, roofY + 0.3, {
          isRoof: true,
          isClimbable: true,
        })
      );
    });

    if (front && back) {
      // Portal frame: local +Z = into the portal (towards the courtyard), +X across it
      const rotY = Math.atan2(ax, az);
      const pg = new THREE.Group();
      pg.position.set(front[0], 0, front[1]);
      pg.rotation.y = rotY;
      root.add(pg);
      // Glass lobby + atrium box deep inside the portal (ref_03)
      const lobbyZ = axLen * 0.62;
      addBox(pg, portalHalfW * 2 - 0.6, floorH * 2.2, axLen * 0.36, 0, datumY + floorH * 1.1, lobbyZ, matFoyerGlass, false, true);
      addBox(pg, 9, floorH * portalLevels - 0.6, 7, -3, datumY + (floorH * portalLevels - 0.6) * 0.5, lobbyZ - axLen * 0.12, matCoolWindow, false, true);
      // Dark beam grid under the soffit
      for (let k = 1; k < 8; k++) {
        addBox(pg, portalHalfW * 2, 0.5, 0.35, 0, portalTopY - 0.85, (axLen * k) / 8, matSoffit, false, false);
      }

      // "UNIVERSITY HALL" dark pin-mounted letters above the portal (front face)
      const fnx = -ax;
      const fnz = -az;
      const letterTex = createLetteringTexture('UNIVERSITY HALL', '#30353b', { weight: 600, spacing: 0.5 });
      const letterMat = new THREE.MeshStandardMaterial({
        map: letterTex,
        transparent: true,
        alphaTest: 0.4,
        roughness: 0.5,
        metalness: 0.4,
      });
      // The two wings' front edges meet at the portal axis at a slight angle: mount the
      // letters on the chord between points 11 m along each front edge.
      const chordPts: [number, number][] = [];
      for (const w of uhallWings) {
        const wp = cleanPoly(w.poly);
        const vi = wp.findIndex(([x, z]) => Math.hypot(x - front[0], z - front[1]) < 0.6);
        if (vi < 0) continue;
        for (const step of [1, -1]) {
          // Walk along the outline until we are >3 m from the portal corner
          let nb = wp[vi];
          for (let k = 1; k < wp.length; k++) {
            nb = wp[(vi + step * k + wp.length * k) % wp.length];
            if (Math.hypot(nb[0] - front[0], nb[1] - front[1]) > 3) break;
          }
          const dd = Math.hypot(nb[0] - front[0], nb[1] - front[1]);
          const along = (nb[0] - front[0]) * ax + (nb[1] - front[1]) * az;
          if (dd < 3 || along > dd * 0.7) continue; // skip the shared/axis edge
          chordPts.push([front[0] + ((nb[0] - front[0]) / dd) * 11, front[1] + ((nb[1] - front[1]) / dd) * 11]);
          break;
        }
      }
      let lx = front[0];
      let lz = front[1];
      let lnx = fnx;
      let lnz = fnz;
      if (chordPts.length === 2) {
        const [pa, pb] = chordPts;
        lx = (pa[0] + pb[0]) * 0.5;
        lz = (pa[1] + pb[1]) * 0.5;
        const cl = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
        lnx = -(pb[1] - pa[1]) / cl;
        lnz = (pb[0] - pa[0]) / cl;
        if (lnx * fnx + lnz * fnz < 0) {
          lnx = -lnx;
          lnz = -lnz;
        }
        const stick = Math.max(0, (front[0] - lx) * lnx + (front[1] - lz) * lnz);
        lx += lnx * stick;
        lz += lnz * stick;
      }
      const letters = new THREE.Mesh(new THREE.PlaneGeometry(22, 2.75), letterMat);
      letters.position.set(lx + lnx * 0.3, portalTopY + 1.9, lz + lnz * 0.3);
      letters.rotation.y = Math.atan2(lnx, lnz);
      root.add(letters);

      // Rooftop steel pergola frame set back above the portal (ref_04)
      const perG = new THREE.Group();
      perG.position.set(front[0] + ax * 5, roofY + 0.2, front[1] + az * 5);
      perG.rotation.y = rotY;
      root.add(perG);
      const perL = 24;
      const perD = 6;
      const perH = 3.6;
      for (const sx of [-perL / 2, perL / 2]) {
        for (const sz of [-perD / 2, perD / 2]) {
          addBox(perG, 0.18, perH, 0.18, sx, perH / 2, sz, matSilverMetal, true, false);
        }
      }
      addBox(perG, perL, 0.16, 0.16, 0, perH, -perD / 2, matSilverMetal, false, false);
      addBox(perG, perL, 0.16, 0.16, 0, perH, perD / 2, matSilverMetal, false, false);
      const slatGeo = new THREE.BoxGeometry(0.08, 0.08, perD + 0.6);
      const slats = new THREE.InstancedMesh(slatGeo, matSilverMetal, 22);
      const dm = new THREE.Object3D();
      for (let k = 0; k < 22; k++) {
        dm.position.set(-perL / 2 + (perL * (k + 0.5)) / 22, perH + 0.05, 0);
        dm.rotation.set(0.25, 0, 0);
        dm.updateMatrix();
        slats.setMatrixAt(k, dm.matrix);
      }
      perG.add(slats);

      // Rooftop silver drum with glazed band + curved louvre sunshade on the LKC wing (ref_02–04)
      const lkc = uhallWings.find((w) => w.id === 'w140087580') ?? uhallWings[0];
      let sx = -az;
      let sz = ax;
      if ((lkc.cx - front[0]) * sx + (lkc.cz - front[1]) * sz < 0) {
        sx = -sx;
        sz = -sz;
      }
      const drumX = front[0] + sx * 26 + ax * 16;
      const drumZ = front[1] + sz * 26 + az * 16;
      const drumG = new THREE.Group();
      drumG.position.set(drumX, roofY, drumZ);
      drumG.rotation.y = rotY;
      root.add(drumG);
      const drumR = 8.5;
      const glassBand = new THREE.Mesh(new THREE.CylinderGeometry(drumR - 0.4, drumR - 0.4, 3.4, 40), matCoolWindow);
      glassBand.position.y = 1.7;
      drumG.add(glassBand);
      const matDrum = new THREE.MeshStandardMaterial({ color: 0xd0d4d7, roughness: 0.5, metalness: 0.1 });
      const drumTop = new THREE.Mesh(new THREE.CylinderGeometry(drumR, drumR, 3.6, 40), matDrum);
      drumTop.position.y = 3.4 + 1.8;
      drumTop.castShadow = true;
      drumG.add(drumTop);
      const fins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 3.2, 1.1), matSilverMetal, 26);
      for (let k = 0; k < 26; k++) {
        const t = Math.PI * (0.15 + (1.25 * k) / 25);
        dm.position.set(Math.sin(t) * (drumR + 1.4), 1.9, -Math.cos(t) * (drumR + 1.4));
        dm.rotation.set(0, -t, 0);
        dm.updateMatrix();
        fins.setMatrixAt(k, dm.matrix);
      }
      drumG.add(fins);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(drumR + 1.4, 0.1, 4, 40, Math.PI * 1.25), matSilverMetal);
      ring.rotation.x = Math.PI / 2;
      ring.rotation.z = -Math.PI * 0.5 - Math.PI * 0.15;
      ring.position.y = 3.5;
      drumG.add(ring);
      colliders.push(
        makeRotatedBoxCollider('uhall-drum', drumX, drumZ, rotY, 0, 0, drumR * 2, drumR * 2, roofY, roofY + 7.2, {
          isRoof: true,
        })
      );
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
    // The 2017 USC (Forum Architects; NUS News: three storeys, triple-volume atrium, sports
    // hall on level 3 with a mezzanine). It is NOT the red-brick-and-cream-band block in
    // references/usc-src/ref_01 — that photo is the older Multi-Purpose Sports Hall (MPSH
    // 1–6), which campus.ts already renders with the brick_columns facade. Kept the USC as a
    // light, glazed modern hall, but raised it from 11 m to three storeys with a tall L3 hall.
    const usc = findById('w730956214') ?? findByLandmark('usc')[0];
    if (usc) {
      replacedIds.add(usc.id);
      const poly = cleanPoly(usc.poly);
      const obb = computeBuildingOBB(usc, terrain, -51.0, -359.3);
      const datumY = obb.midY + 0.2;
      const foundBottom = obb.minY - 6.0;
      const l1H = 5.0;
      const l2H = 4.6;
      const hallH = l1H + l2H + 8.4; // L3 sports hall volume
      const roofY = datumY + hallH;
      const matUscGlass = createFacadeMaterial({
        bayW: 3.6,
        floorH: l1H,
        wall: '#e9ebec',
        glass: '#6f8a96',
        frame: '#b9c1c6',
        mullions: 1,
        winX0: 0.04,
        winX1: 0.96,
        winY0: 0.02,
        winY1: 0.9,
      });
      glowTargets.push({ material: matUscGlass, dayEmissive: 0.0, nightEmissive: 0.9 });
      const matUscWall = createFacadeMaterial({
        bayW: 6.0,
        floorH: l2H,
        wall: '#eef0f0',
        glass: '#5d7480',
        frame: '#aab3b8',
        mullions: 3,
        winX0: 0.05,
        winX1: 0.95,
        winY0: 0.35,
        winY1: 0.78,
      });
      glowTargets.push({ material: matUscWall, dayEmissive: 0.0, nightEmissive: 0.75 });
      const matUscHall = createFacadeMaterial({
        bayW: 3.0,
        floorH: 8.4,
        wall: '#e4e7e8',
        glass: '#6a8591',
        frame: '#c3cacd',
        mullions: 0,
        winX0: 0.12,
        winX1: 0.88,
        winY0: 0.62,
        winY1: 0.9,
        joints: 'rgba(150,158,163,0.35)',
      });
      glowTargets.push({ material: matUscHall, dayEmissive: 0.0, nightEmissive: 0.7 });
      const matUscSolid = new THREE.MeshStandardMaterial({ color: 0xe6e8e8, roughness: 0.8 });

      addExtrudedPoly(root, poly, usc.holes, foundBottom, Math.min(datumY, obb.minY - 0.3), matPlinth, true, true);
      addFacadeWalls(root, offsetPoly(poly, -1.2), Math.min(datumY, obb.minY - 0.3), datumY + l1H, matUscGlass, 3.6);
      addFacadeWalls(root, poly, datumY + l1H, datumY + l1H + l2H, matUscWall, 6.0);
      addFacadeWalls(root, poly, datumY + l1H + l2H, roofY, matUscHall, 3.0);
      addExtrudedPoly(root, offsetPoly(poly, -1.5), usc.holes, datumY, roofY, matUscSolid, false, false);
      addPerimeterTrim(root, poly, datumY + l1H - 0.5, datumY + l1H + 0.2, 0.3, 1.25, matUscSolid, true, true);
      addPerimeterInstances(
        root,
        poly,
        7.2,
        new THREE.CylinderGeometry(0.35, 0.35, l1H, 10),
        datumY + l1H * 0.5,
        -0.6,
        matUscSolid,
        { minEdgeLen: 6.0 }
      );
      addPerimeterTrim(root, poly, datumY + l1H + l2H - 0.25, datumY + l1H + l2H + 0.35, 0.5, 0.2, matUscSolid, true, true);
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
  //    Per references/kr-mrt/ref_02 (Exit A; ref_01/03/04 are underground interiors):
  //    a thin flat grey-soffit canopy on slim inclined white struts sheltering a short
  //    flight of granite steps up to the concourse passage, grey granite-clad parapet walls,
  //    red cladding panels on the entrance enclosure, and a dark slate-blue overhead sign
  //    "MRT | CC24 | Kent Ridge | A". (Replaces the earlier curved glass barrel canopy and
  //    big amber fascia, which the photo does not show.)
  // =========================================================================
  {
    const mrtB = findById('w1131873883');
    if (mrtB) replacedIds.add(mrtB.id);

    // The OSM outline of NUH "Main Building" (r21426199_0) has an eastern lobe that swallows
    // the exit A footprint entirely, burying the entrance inside a 16 m block. Rebuild NUH
    // here with that lobe (x > 872) trimmed off, in the white square-panel cladding seen
    // behind the exit in ref_02.
    const nuh = findById('r21426199_0');
    if (nuh) {
      replacedIds.add(nuh.id);
      const nuhPoly = clipPolyHalfPlane(cleanPoly(nuh.poly), 872, 0, -1, 0);
      const nElev = sampleFootprintElevation(nuhPoly, nuh.cx, nuh.cz, terrain);
      const nBase = nElev.minY - 0.3;
      const nDatum = nElev.midY + 0.2;
      const nTop = nDatum + Math.max(16, nuh.height);
      const matNuh = createFacadeMaterial({
        bayW: 4.0,
        floorH: 4.0,
        wall: '#eef0f0',
        glass: '#6b8792',
        frame: '#c8ced1',
        mullions: 1,
        winX0: 0.1,
        winX1: 0.9,
        winY0: 0.32,
        winY1: 0.82,
        joints: 'rgba(150,158,162,0.55)',
      });
      glowTargets.push({ material: matNuh, dayEmissive: 0.0, nightEmissive: 0.7 });
      addExtrudedPoly(root, nuhPoly, nuh.holes, nElev.minY - 5, nBase, matPlinth, false, true);
      addFacadeWalls(root, nuhPoly, nBase, nTop, matNuh, 4.0);
      // Solid core (also gives the courtyard holes plain white walls with correct normals)
      addExtrudedPoly(root, offsetPoly(nuhPoly, -0.3), nuh.holes, nBase, nTop, matWhiteWall, false, true);
      addExtrudedPoly(root, nuhPoly, nuh.holes, nTop - 0.3, nTop + 0.5, matWhiteWall, true, true);
      colliders.push(makePolygonCollider('nuh-main', nuhPoly, nElev.minY - 5, nTop + 0.5, { isRoof: true, isClimbable: true }));
    }

    const poly: [number, number][] = mrtB
      ? cleanPoly(mrtB.poly)
      : [
          [905.0, 258.7],
          [896.8, 265.9],
          [880.5, 271.0],
          [874.2, 255.1],
          [899.0, 244.3],
        ];
    // Entrance opens toward the approach from the NUS side (manifest camera direction)
    const obb = computePolyOBB(poly, terrain, 845, 295);
    const datumY = obb.midY + 0.15;
    const foundBottom = obb.minY - 5.5;
    const matGraniteGrey = new THREE.MeshStandardMaterial({ color: 0xa9aaa6, roughness: 0.7 });
    const matPaving = new THREE.MeshStandardMaterial({ color: 0xbdbcb6, roughness: 0.85 });
    const matMrtRed = new THREE.MeshStandardMaterial({ color: 0xc8202e, roughness: 0.45, metalness: 0.1 });
    const matCanopySoffit = new THREE.MeshStandardMaterial({ color: 0x5b6168, roughness: 0.6, metalness: 0.2 });
    const matCanopyEdge = new THREE.MeshStandardMaterial({ color: 0xd9dcdf, roughness: 0.5 });
    const matVoid = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.9 });

    addExtrudedPoly(root, poly, undefined, foundBottom, datumY + 0.12, matPlinth, true, true);
    addFlatPoly(root, poly, undefined, datumY + 0.14, matPaving, 0.1, true);

    const g = new THREE.Group();
    g.position.set(obb.cx, datumY + 0.14, obb.cz);
    g.rotation.y = obb.rotY;
    root.add(g);
    // Local frame: +Z = toward the approach (front), X across
    const L = Math.min(obb.length * 0.85, 24); // across
    const W = Math.min(obb.width * 0.85, 18); // depth

    // Raised landing + six granite steps up from the forecourt
    const stairW = 7.5;
    const landD = W * 0.55;
    const landH = 1.05;
    addBox(g, stairW + 1.0, landH, landD, 0, landH / 2, -W / 2 + landD / 2, matPaving, true, true);
    for (let s = 0; s < 6; s++) {
      const h = (landH * (6 - s)) / 6;
      addBox(g, stairW, h, 0.34, 0, h / 2, -W / 2 + landD + 0.17 + s * 0.34, matGraniteGrey, false, true);
    }
    // Granite parapet walls flanking the stair (sloping on one side as in the photo)
    addBox(g, 0.5, 1.2, W * 0.9, -stairW / 2 - 0.9, 0.6 + landH, -W * 0.05, matGraniteGrey, true, true);
    addBox(g, 0.5, 1.6, W * 0.5, stairW / 2 + 0.9, 0.8, W * 0.1, matGraniteGrey, true, true);
    // Concourse passage mouth (dark) at the back of the landing
    addBox(g, stairW, 3.4, 0.3, 0, landH + 1.7, -W / 2 + 0.3, matVoid, false, false);
    // Entrance enclosure walls: dark grey with red cladding panels
    addBox(g, 0.6, 4.6, landD, -stairW / 2 - 3.2, 2.3, -W / 2 + landD / 2, matCanopySoffit, true, true);
    addBox(g, 0.12, 3.2, landD * 0.8, -stairW / 2 - 2.86, 1.9, -W / 2 + landD / 2, matMrtRed, false, false);
    addBox(g, 3.2, 4.6, 0.6, stairW / 2 + 2.6, 2.3, -W / 2 + 1.2, matMrtRed, true, true);

    // Thin flat cantilevered canopy, slightly tilted, on slim inclined white struts
    const canopyY = 5.6;
    const canopy = new THREE.Group();
    canopy.position.set(0, canopyY, 0);
    canopy.rotation.x = -0.03;
    g.add(canopy);
    addBox(canopy, L, 0.32, W, 0, 0, 0, matCanopySoffit, true, true);
    addBox(canopy, L + 0.2, 0.18, W + 0.2, 0, 0.22, 0, matCanopyEdge, false, true);
    for (const sx of [stairW / 2 + 4.5, -stairW / 2 - 4.5]) {
      for (const lean of [-0.22, 0.22]) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, canopyY / Math.cos(lean), 8), matCanopyEdge);
        strut.position.set(sx + Math.tan(lean) * canopyY * 0.5, canopyY / 2, W * 0.18);
        strut.rotation.z = lean;
        strut.castShadow = true;
        g.add(strut);
      }
    }

    // Dark slate-blue overhead sign "MRT | CC24 | Kent Ridge | A" hung under the canopy edge
    const mrtTex = createMrtSignTexture();
    const mrtSignMat = new THREE.MeshStandardMaterial({
      map: mrtTex,
      roughness: 0.35,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: mrtTex,
      emissiveIntensity: 0.1,
    });
    glowTargets.push({ material: mrtSignMat, dayEmissive: 0.08, nightEmissive: 0.9 });
    addBox(g, 7.2, 1.0, 0.2, 0, canopyY - 1.0, W * 0.2, mrtSignMat, false, false);
    for (const sx of [-2.4, 2.4]) addBox(g, 0.06, 0.8, 0.06, sx, canopyY - 0.3, W * 0.2, matDarkSteel, false, false);

    colliders.push(
      makePolygonCollider('kr-mrt-station', poly, foundBottom, datumY + 0.14, {
        isRoof: true,
      })
    );
    colliders.push(
      makeRotatedBoxCollider('kr-mrt-landing', obb.cx, obb.cz, obb.rotY, 0, -W / 2 + landD / 2, stairW + 1.0, landD, datumY, datumY + 0.14 + landH, {
        isRoof: true,
      })
    );
    colliders.push(
      makeRotatedBoxCollider('kr-mrt-canopy', obb.cx, obb.cz, obb.rotY, 0, 0, L, W, datumY + canopyY - 0.2, datumY + canopyY + 0.6, {
        isRoof: true,
      })
    );

    // ---- Exit B (OSM w167631174, building=train_station layer=1) on South Buona Vista Road ----
    // OSM: the footprint (~34 x 15 m) holds subway_entrance ref=B (n1840733419) and the top of the
    // covered escalator w439837569 (level 0;-1, incline down, 39 m) that runs NE along its long axis
    // down to the B1 tunnel footway w439837572; covered footway w664293452 from the Exit B bus stop
    // (LTA 15139) reaches it on the NW face near the west corner. landtransportguru.net: Exit B
    // "lead[s] to street level" and is not barrier-free (no lift). So it is a single-storey escalator
    // enclosure, not the 16 m generic block the default height gave. Its look (height 4.2 m, grey
    // granite walls like Exit A's, flat roof, opening on the NW face) is a guess: no photo found.
    const exitB = findById('w167631174');
    if (exitB) {
      replacedIds.add(exitB.id);
      const bPoly = cleanPoly(exitB.poly);
      const bEl = sampleFootprintElevation(bPoly, exitB.cx, exitB.cz, terrain);
      // Entrance: the face nearest the covered footway's end (931.3, 457.4)
      const ax = 931.3;
      const az = 457.4;
      let best = 0;
      let bestD = Infinity;
      for (let i = 0; i < bPoly.length; i++) {
        const [x1, z1] = bPoly[i];
        const [x2, z2] = bPoly[(i + 1) % bPoly.length];
        const dx = x2 - x1;
        const dz = z2 - z1;
        const t = Math.max(0, Math.min(1, ((ax - x1) * dx + (az - z1) * dz) / (dx * dx + dz * dz)));
        const d = Math.hypot(x1 + dx * t - ax, z1 + dz * t - az);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      const [e1x, e1z] = bPoly[best];
      const [e2x, e2z] = bPoly[(best + 1) % bPoly.length];
      const eLen = Math.hypot(e2x - e1x, e2z - e1z);
      const ux = (e2x - e1x) / eLen;
      const uz = (e2z - e1z) / eLen;
      // outward normal: away from the footprint centre
      let nx = -uz;
      let nz = ux;
      if ((exitB.cx - e1x) * nx + (exitB.cz - e1z) * nz > 0) {
        nx = -nx;
        nz = -nz;
      }
      const tA = Math.max(3.5, Math.min(eLen - 3.5, (ax - e1x) * ux + (az - e1z) * uz));
      const ox = e1x + ux * tA;
      const oz = e1z + uz * tA;
      const bDatum = terrain.getGroundHeight(ox + nx * 1.5, oz + nz * 1.5) + 0.12;
      const bTop = bDatum + 4.2;
      addExtrudedPoly(root, bPoly, undefined, bEl.minY - 3, bTop, matGraniteGrey, true, true);
      addExtrudedPoly(root, offsetPoly(bPoly, 0.45), undefined, bTop, bTop + 0.35, matCanopyEdge, true, true);
      const gB = new THREE.Group();
      gB.position.set(ox, bDatum, oz);
      gB.rotation.y = Math.atan2(nx, nz); // local +Z = outward, +X along the face
      root.add(gB);
      // Dark escalator mouth, a paved apron and the "MRT | CC24 | Kent Ridge | B" sign over it
      addBox(gB, 5.0, 3.0, 0.3, 0, 1.5, 0.08, matVoid, false, false);
      addBox(gB, 6.4, 0.12, 2.4, 0, 0.0, 1.2, matPaving, false, true);
      const bTex = createMrtSignTexture('B');
      const bSignMat = new THREE.MeshStandardMaterial({
        map: bTex,
        roughness: 0.35,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: bTex,
        emissiveIntensity: 0.1,
      });
      glowTargets.push({ material: bSignMat, dayEmissive: 0.08, nightEmissive: 0.9 });
      addBox(gB, 5.6, 0.78, 0.16, 0, 3.55, 0.12, bSignMat, false, false);
      colliders.push(
        makePolygonCollider('kr-mrt-exit-b', bPoly, bEl.minY - 3, bTop + 0.35, { isRoof: true, isClimbable: true })
      );
    }
  }

  // =========================================================================
  // 9. SUBTLE AUTHENTIC CANTEEN SIGNAGE & NEAT OUTDOOR SEATING (ALL 6 CANTEENS)
  //    The Deck, Techno Edge, Frontier, Fine Food, Flavours @ UTown, The Terrace
  //    Placed cleanly OFF all roads & footpaths (verified >= 7.9m road clearance)!
  // =========================================================================
  {
    const verifiedSpots: Record<string, [number, number, number]> = {
      'the-deck': [-445.6, 247.9, 0.4], // outside the walk-in hall, beside the road (old spot was inside it)
      'techno-edge': [-497.0, -153.8, 1.1], // just outside the open east side of the hall
      frontier: [459.4, 40.8, -0.8],
      // on the covered Town Plaza beside Fine Food's door (OSM entrance n11026965718), back to the
      // Create Tower wall, sign facing the plaza (the plaza roof is open ground here, see below)
      'fine-food': [-300.5, -830.0, 2.57],
      // in the mouth of the SRC's north notch (off College Avenue West) that leads to the Flavours
      // passage, against its west wall, sign facing across the notch (canteen_overrides.json)
      flavours: [-404.6, -830.2, 0.922],
      'the-terrace': [-247.9, 264.6, 2.1],
    };

    const activeBuildings = world.buildings.filter((b) => !replacedIds.has(b.id));

    for (let cIdx = 0; cIdx < world.canteens.length; cIdx++) {
      const c = world.canteens[cIdx];
      const spot = verifiedSpots[c.id];
      let px = spot ? spot[0] : c.x;
      let pz = spot ? spot[1] : c.z;
      const rotY = spot ? spot[2] : (cIdx * 0.7) % (Math.PI * 2);

      // Safety fallback check against any building polygon (Town Plaza's covered west part is open
      // ground under a roof, utown.ts 'town-plaza-open', so its roof outline doesn't count)
      if (activeBuildings.some((b) => b.id !== 'r15314907_0' && pointInPoly(px, pz, b.poly))) {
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
  // VENTUS (w503403831) — MKPL Architects, University Campus Infrastructure office.
  // Sources: NUS alumnus issue 117 ("built around existing Tembusu and rain trees,
  // and has a green roof and walls"); NParks Skyrise Greenery Excellence Award 2017
  // for its "prominent green wall". 3 storeys (OSM). Wall/window detail is generic.
  // -------------------------------------------------------------------------
  {
    const ventus = findById('w503403831');
    if (ventus) {
      replacedIds.add(ventus.id);
      const poly = cleanPoly(ventus.poly);
      const elev = sampleFootprintElevation(poly, ventus.cx, ventus.cz, terrain);
      const datumY = elev.minY;
      const roofY = elev.maxY + 11.6;
      const officeMat = createFacadeMaterial({
        bayW: 3.0, floorH: 3.8, wall: '#e9e6df', glass: '#3e5562',
        winX0: 0.08, winX1: 0.92, winY0: 0.22, winY1: 0.86,
        frame: '#7c8388', mullions: 2, band: '#cfcac0', bandFrac: 0.1, louvres: 3, louvreColor: '#d9d5cc',
        glow: '#ffe0a8',
      });
      glowTargets.push({ material: officeMat, dayEmissive: 0.0, nightEmissive: 0.85 });
      // Dense planted green wall: leafy speckle tile, no openings
      const greenWallMat = createFacadeMaterial({
        bayW: 1.5, floorH: 1.5, wall: '#3f6d33', glass: '#3f6d33',
        winX0: 0.0, winX1: 0.0, winY0: 0.0, winY1: 0.0, speckle: 0.9, joints: '#2f5527',
      });
      // Prominent green wall on the two longest facades; glazed office elsewhere
      const lens = poly.map((p, i) => Math.hypot(poly[(i + 1) % poly.length][0] - p[0], poly[(i + 1) % poly.length][1] - p[1]));
      const sorted = [...lens].sort((a, b) => b - a);
      const greenMin = sorted[Math.min(1, sorted.length - 1)] - 0.01;
      const isGreen = (_nx: number, _nz: number, _mx: number, _mz: number, len: number) => len >= greenMin;
      addFacadeWalls(root, poly, datumY - 4, roofY, greenWallMat, 1.5, true, true, isGreen);
      addFacadeWalls(root, poly, datumY - 4, roofY, officeMat, 3.0, true, true, (a, b, c, d, len) => !isGreen(a, b, c, d, len));
      // Green roof with a white parapet rim
      addExtrudedPoly(root, poly, ventus.holes, roofY - 0.1, roofY + 0.2, matConcrete, false, true);
      const matVentusRoof = new THREE.MeshStandardMaterial({ color: 0x4f7d3a, roughness: 0.95 });
      addFlatPoly(root, offsetPoly(poly, -0.6), undefined, roofY + 0.24, matVentusRoof);
      addPerimeterTrim(root, poly, roofY, roofY + 0.9, 0.25, 0.0, matConcrete, true, true);
      colliders.push(makePolygonCollider('ventus', poly, datumY - 4, roofY + 0.3, { isRoof: true, isClimbable: true }));
    }
  }

  // -------------------------------------------------------------------------
  // LIM SENG TJOE LECTURE THEATRE (LT27, w141907258) — 630 seats, one of the largest
  // on campus (chs.nus.edu.sg). Big raked auditorium: mostly blank off-white walls with
  // panel joints, the roof stepping up toward the back of the rake, and a low glazed
  // foyer band facing Science Drive 2. Exact facade detail unverified.
  // -------------------------------------------------------------------------
  {
    const lt = findById('w141907258');
    if (lt) {
      replacedIds.add(lt.id);
      const poly = cleanPoly(lt.poly);
      const elev = sampleFootprintElevation(poly, lt.cx, lt.cz, terrain);
      const datumY = elev.minY;
      const lowRoof = elev.maxY + 8.5;
      const highRoof = elev.maxY + 12.5;
      const blankMat = createFacadeMaterial({
        bayW: 3.6, floorH: 3.0, wall: '#ecebe5', glass: '#ecebe5',
        winX0: 0, winX1: 0, winY0: 0, winY1: 0, joints: '#c9c7bf', speckle: 0.08,
      });
      const foyerMat = createFacadeMaterial({
        bayW: 2.4, floorH: 3.6, wall: '#dedbd3', glass: '#30454f',
        winX0: 0.04, winX1: 0.96, winY0: 0.08, winY1: 0.92, frame: '#5d646a', mullions: 1, glow: '#ffe2b0',
      });
      glowTargets.push({ material: foyerMat, dayEmissive: 0.0, nightEmissive: 0.9 });
      // Rake direction: from the face nearest the road (front, low) to the back (high)
      // Front = direction from the footprint centre to the nearest campus/secondary road
      let bestD = Infinity;
      let fx = 0;
      let fz = 1;
      for (const r of world.roads) {
        if (r.kind !== 'campus' && r.kind !== 'secondary') continue;
        for (const p of r.pts) {
          const d = Math.hypot(p[0] - lt.cx, p[1] - lt.cz);
          if (d < bestD) {
            bestD = d;
            fx = (p[0] - lt.cx) / Math.max(d, 1e-3);
            fz = (p[1] - lt.cz) / Math.max(d, 1e-3);
          }
        }
      }
      // back half (away from the front) is the taller stepped volume
      const back = clipPolyHalfPlane(poly, lt.cx, lt.cz, -fx, -fz);
      addFacadeWalls(root, poly, datumY - 3, datumY + 3.6, foyerMat, 2.4);
      addFacadeWalls(root, poly, datumY + 3.6, lowRoof, blankMat, 3.6);
      addExtrudedPoly(root, poly, lt.holes, lowRoof - 0.1, lowRoof + 0.25, matConcrete, false, true);
      if (back.length >= 3) {
        addFacadeWalls(root, back, lowRoof, highRoof, blankMat, 3.6);
        addExtrudedPoly(root, back, undefined, highRoof - 0.1, highRoof + 0.25, matConcrete, false, true);
      }
      addPerimeterTrim(root, poly, datumY + 3.6, datumY + 3.95, 1.4, 0.4, matConcrete, true, true);
      colliders.push(makePolygonCollider('lt27', poly, datumY - 3, lowRoof + 0.3, { isRoof: true, isClimbable: true }));
      if (back.length >= 3) colliders.push(makePolygonCollider('lt27-rake', back, lowRoof, highRoof + 0.3, { isRoof: true, isClimbable: true }));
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

/**
 * Union of two footprints that share one contiguous run of vertices (adjoining blocks mapped as
 * separate OSM ways, e.g. the CLB main block and the Chinese Library). Null when they don't.
 */
function stitchSharedEdgeUnion(a: P2[], b: P2[]): P2[] | null {
  const same = (p: P2, q: P2): boolean => Math.abs(p[0] - q[0]) < 0.05 && Math.abs(p[1] - q[1]) < 0.05;
  const idxIn = (p: P2, poly: P2[]): number => poly.findIndex((q) => same(p, q));
  const n = a.length;
  const m = b.length;
  const shared = a.map((p) => idxIn(p, b) >= 0);
  const count = shared.filter(Boolean).length;
  if (count < 2) return null;
  let start = -1;
  for (let i = 0; i < n; i++) if (shared[i] && !shared[(i - 1 + n) % n]) start = i;
  if (start < 0) return null;
  let end = start;
  let run = 1;
  while (shared[(end + 1) % n] && run < n) {
    end = (end + 1) % n;
    run++;
  }
  if (run !== count) return null; // shared vertices not one contiguous run
  const out: P2[] = [];
  for (let i = end; ; i = (i + 1) % n) {
    out.push(a[i]);
    if (i === start) break;
  }
  const jS = idxIn(a[start], b);
  const jE = idxIn(a[end], b);
  const bShared = (j: number): boolean => idxIn(b[j], a) >= 0;
  const d = !bShared((jS + 1) % m) ? 1 : !bShared((jS - 1 + m) % m) ? -1 : 0;
  if (!d) return null;
  for (let j = (jS + d + m) % m, k = 0; j !== jE && k < m; j = (j + d + m) % m, k++) {
    if (bShared(j)) return null;
    out.push(b[j]);
  }
  return out;
}
