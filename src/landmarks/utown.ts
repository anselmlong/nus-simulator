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
  addFacadeWalls,
  addFlatPoly,
  addPerimeterInstances,
  addPerimeterTrim,
  addRoofSolarGrid,
  cleanPoly,
  clipPolyHalfPlane,
  computeBuildingOBB,
  computePolyBounds,
  createFacadeMaterial,
  createLetteringTexture,
  createSignTexture,
  createWaterRippleTexture,
  findEdgeFacingPoint,
  makePolygonCollider,
  makeRotatedBoxCollider,
  mountFacadeSign,
  offsetPoly,
  sampleFootprintElevation,
  signedAreaXZ,
  type GlowTarget,
  type WaterTarget,
} from './geom';
import { addSurface, Batch, boxMatrix, collidersAroundCarve, extrudeAroundCarve, inAnyCarve, onAnyCarveCut, planCanteenCarve, UNIT_BOX } from './canteens';

// ---------------------------------------------------------------------------
// Main UTown 1:1 Architectural Landmarks Builder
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

  // Shared realistic architectural material palette (clean smooth shaded PBR)
  const matWhiteFascia = new THREE.MeshStandardMaterial({
    color: 0xf4f4f1,
    roughness: 0.56,
    metalness: 0.08,
  });
  const matConcrete = new THREE.MeshStandardMaterial({
    color: 0xe3e0d8,
    roughness: 0.84,
    metalness: 0.04,
  });
  const matPlinth = new THREE.MeshStandardMaterial({
    color: 0x9c9991,
    roughness: 0.9,
    metalness: 0.04,
  });
  const matNeutralAlum = new THREE.MeshStandardMaterial({
    color: 0xc2cbd4,
    roughness: 0.34,
    metalness: 0.68,
  });
  const matDarkSteel = new THREE.MeshStandardMaterial({
    color: 0x262d37,
    roughness: 0.4,
    metalness: 0.72,
  });
  const matDiscRoof = new THREE.MeshStandardMaterial({
    color: 0x232933,
    roughness: 0.36,
    metalness: 0.62,
  });
  const matTimber = new THREE.MeshStandardMaterial({
    color: 0xad7747,
    roughness: 0.7,
    metalness: 0.04,
  });
  const matGreenRoof = new THREE.MeshStandardMaterial({
    color: 0x457d3b,
    roughness: 0.92,
    metalness: 0.01,
  });
  const matLivingWall = new THREE.MeshStandardMaterial({
    color: 0x2f6e38,
    roughness: 0.88,
    metalness: 0.02,
  });
  const matSolarPanel = new THREE.MeshStandardMaterial({
    color: 0x1a2c48,
    roughness: 0.24,
    metalness: 0.62,
  });
  const matRoadDeck = new THREE.MeshStandardMaterial({
    color: 0x43474f,
    roughness: 0.88,
    metalness: 0.05,
  });
  const matWalkwayDeck = new THREE.MeshStandardMaterial({
    color: 0xd8d2c5,
    roughness: 0.82,
    metalness: 0.04,
  });
  const matGlassRail = new THREE.MeshStandardMaterial({
    color: 0xa2d4ec,
    roughness: 0.12,
    metalness: 0.22,
    transparent: true,
    opacity: 0.42,
  });
  const matCanopyGlass = new THREE.MeshStandardMaterial({
    color: 0xd9eefc,
    roughness: 0.16,
    metalness: 0.2,
    transparent: true,
    opacity: 0.56,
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
      metalness: 0.54,
      emissive: new THREE.Color(emissiveColor),
      emissiveIntensity: 0.03,
    });
    glowTargets.push({
      material: mat,
      dayEmissive: 0.03,
      nightEmissive: nightIntensity,
      pulseSpeed: 0.35,
      pulsePhase: phase,
      pulseMin: 0.88,
    });
    return mat;
  };

  const makeWarmLight = (
    color = 0xffe4b3,
    nightIntensity = 1.65
  ): THREE.MeshStandardMaterial => {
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

  const matWarmGlass = makeGlowGlass(0x466b88, 0xffd084, 1.02, 0.3);
  const matPassageFloor = new THREE.MeshStandardMaterial({ color: 0xc9c4ba, roughness: 0.85 });
  const matLobbyLight = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xfff6e6, emissiveIntensity: 0.9 });
  // Indoor soffit: lit like the canteen ceilings (the sky light alone leaves a downward face dark)
  const matLobbySoffit = new THREE.MeshStandardMaterial({ color: 0xeeebe4, roughness: 0.9, emissive: 0xc9c6bf, emissiveIntensity: 0.3 });
  const matCreateWarmGlass = makeGlowGlass(0x52738f, 0xffd796, 1.05, 2.9);
  const matPlazaGlass = makeGlowGlass(0x4a6c82, 0xffd699, 1.15, 0.9);
  const matSoffitLight = makeWarmLight(0xffe1a8, 1.7);
  const matBridgeLed = makeWarmLight(0xffe0a8, 1.8);

  const townGreenX = -358.8;
  const townGreenZ = -932.4;

  const findById = (id: string): BuildingDef | undefined =>
    world.buildings.find((b) => b.id === id);
  const findByLandmark = (tag: string): BuildingDef[] =>
    world.buildings.filter((b) => b.landmark === tag);

  // =========================================================================
  // 1. EDUCATION RESOURCE CENTRE (ERC) — utown-erc (w124549217 + w124550688)
  //    W Architects: 4 storeys of curved, facetted double-glazed FRITTED glass with
  //    horizontal sunshades (archify.com/sg/project/education-resource-centre-nus),
  //    white slab bands, green roof, ERC steps on the SE concave curve; the lecture
  //    theatre wing shows a 10.5 m red-ochre concrete wall behind slender mullions.
  // =========================================================================
  {
    const erc = findById('w124549217') ?? findByLandmark('utown-erc')[0];
    const nakAud = findById('w124550688'); // Attached SE wing (Ngee Ann Kongsi Auditorium)

    if (erc) {
      replacedIds.add(erc.id);
      const poly = cleanPoly(erc.poly);
      const elev = sampleFootprintElevation(poly, erc.cx, erc.cz, terrain);
      const datumY = elev.midY + 0.2;
      const foundBottom = elev.minY - 6.0;
      const levels = 4;
      const floorH = 3.9;
      const roofY = datumY + levels * floorH; // ~15.6m (OSM: 4 levels / 16 m)
      // Pale fritted (dot-printed) double glazing reads lighter & more opaque than clear glass
      const matFritGlass = makeGlowGlass(0x8fa6b2, 0xffd9a0, 0.9, 0.22);

      // Below-datum storey on the downhill side reads as more glazing, not a grey plinth
      addExtrudedPoly(root, poly, erc.holes, foundBottom, datumY, matFritGlass, true, true);

      // 4-storey facetted fritted-glass facade extruded directly from b.poly
      addExtrudedPoly(root, poly, erc.holes, datumY, roofY, matFritGlass, true, false);

      // Crisp neutral aluminum curtain-wall vertical mullions hugging the curved perimeter
      addPerimeterInstances(
        root,
        poly,
        3.1,
        new THREE.BoxGeometry(0.18, roofY - datumY - 0.3, 0.36),
        datumY + (roofY - datumY) * 0.5,
        0.16,
        matNeutralAlum,
        { minEdgeLen: 2.0 }
      );

      // Recessed white slab bands + natural warm timber soffits & light shelves at every floor
      for (let f = 0; f < levels; f++) {
        const slabY = datumY + f * floorH;
        // White concrete floor slab lip
        addPerimeterTrim(root, poly, slabY, slabY + 0.44, 0.58, 0.25, matWhiteFascia, true, true);
        if (f > 0) {
          // Warm timber soffit & light shelf tucked underneath each cantilevered floor slab
          addPerimeterTrim(root, poly, slabY - 0.22, slabY, 0.52, 0.15, matTimber, false, true);
        }
        // Horizontal aluminium sunshade blade at ~2/3 height of every floor (Green Mark Platinum shading)
        addPerimeterTrim(root, poly, slabY + 2.78, slabY + 2.88, 0.95, 0.9, matNeutralAlum, true, true);
      }

      // Cantilevered crisp white roof fascia rim framing the iconic green roof
      addPerimeterTrim(root, poly, roofY - 0.25, roofY + 0.62, 1.15, 0.85, matWhiteFascia, true, true);
      // Warm timber soffit under the cantilevered roof overhang
      addPerimeterTrim(root, poly, roofY - 0.48, roofY - 0.25, 1.05, 0.15, matTimber, false, true);

      // Iconic lush green landscaped roof matching sat_utown_z17.jpg!
      addExtrudedPoly(root, poly, erc.holes, roofY - 0.05, roofY + 0.18, matGreenRoof, false, true);

      // Subtle architectural rooftop skylight court in the central ERC green lawn
      const courtX = -393.5;
      const courtZ = -1042.0;
      const courtG = new THREE.Group();
      courtG.position.set(courtX, roofY + 0.2, courtZ);
      courtG.rotation.y = 0.26;
      root.add(courtG);
      // Warm timber court deck border & low glazed skylight pavilion
      addBox(courtG, 18.0, 0.32, 12.0, 0, 0.16, 0, matTimber, false, true);
      addBox(courtG, 14.5, 0.85, 8.8, 0, 0.55, 0, matWhiteFascia, true, true);
      addBox(courtG, 13.4, 0.22, 7.6, 0, 1.02, 0, matCanopyGlass, false, false);
      // Central lush courtyard planter cluster
      addBox(courtG, 5.4, 0.65, 4.2, 0, 0.42, 0, matLivingWall, false, true);

      // Broad curved concrete amphitheatre steps ("ERC steps") hugging ONLY the real SE
      // concave curve of ERC facing Town Green (never blocking the Town Green footpath!)
      const sign = signedAreaXZ(poly) >= 0 ? 1 : -1;
      const stepCount = 5;
      const totalStepDepth = 4.8;
      const stepDepth = totalStepDepth / stepCount;
      for (let i = 0; i < poly.length; i++) {
        const [x1, z1] = poly[i];
        const [x2, z2] = poly[(i + 1) % poly.length];
        const mx = (x1 + x2) * 0.5;
        const mz = (z1 + z2) * 0.5;
        const dx = x2 - x1;
        const dz = z2 - z1;
        const len = Math.hypot(dx, dz);
        if (len < 3.0) continue;
        // Outward normal
        const nx = (sign * dz) / len;
        const nz = (-sign * dx) / len;
        // Select ONLY the real SE concave curve edges facing Town Green (+Z / +X, z > -1018)
        if (mz < -1018 || mz > -981) continue;
        const toTgX = townGreenX - mx;
        const toTgZ = townGreenZ - mz;
        const toTgLen = Math.max(1, Math.hypot(toTgX, toTgZ));
        const facingTg = (nx * toTgX + nz * toTgZ) / toTgLen;
        if (facingTg < 0.42) continue;

        const rotY = Math.atan2(nx, nz);
        const edgeGndY = terrain.getGroundHeight(mx + nx * 3.0, mz + nz * 3.0);
        const stepStartTop = Math.min(datumY + 1.85, edgeGndY + 2.4);

        for (let s = 0; s < stepCount; s++) {
          const frac = 1 - s / stepCount;
          const topY = edgeGndY + (stepStartTop - edgeGndY) * frac + 0.12;
          const botY = edgeGndY - 3.0;
          const h = Math.max(0.5, topY - botY);
          const distOut = 0.25 + (s + 0.5) * stepDepth;
          const sx = mx + nx * distOut;
          const sz = mz + nz * distOut;

          const stepMesh = new THREE.Mesh(
            new THREE.BoxGeometry(len + 0.4, h, stepDepth + 0.14),
            s % 2 === 0 ? matConcrete : matTimber
          );
          stepMesh.position.set(sx, botY + h * 0.5, sz);
          stepMesh.rotation.y = rotY;
          stepMesh.castShadow = true;
          stepMesh.receiveShadow = true;
          root.add(stepMesh);

          colliders.push(
            makeRotatedBoxCollider(
              `erc-step-${i}-${s}`,
              sx,
              sz,
              rotY,
              0,
              0,
              len + 0.3,
              stepDepth + 0.12,
              botY,
              topY,
              { isRoof: true }
            )
          );
        }
      }

      // Crisp ERC Fascia Sign flush on the real Town Green-facing facade
      const ercSignTex = createSignTexture('EDUCATION RESOURCE CENTRE', 'UNIVERSITY TOWN · NUS', {
        bg: '#13243b',
        fg: '#ffffff',
        accent: '#ef7c00',
        accentSide: 'left',
      });
      const ercSignMat = new THREE.MeshStandardMaterial({
        map: ercSignTex,
        roughness: 0.32,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: ercSignTex,
        emissiveIntensity: 0.14,
      });
      glowTargets.push({ material: ercSignMat, dayEmissive: 0.1, nightEmissive: 0.88 });
      const ercMount = findEdgeFacingPoint(poly, townGreenX, townGreenZ, 10);
      mountFacadeSign(root, ercMount, roofY + 0.18, 16, 2.2, 1.32, ercSignMat);

      // Exact OSM polygon walkable roof collider
      colliders.push(
        makePolygonCollider('utown-erc-main', poly, foundBottom, roofY + 0.25, {
          isRoof: true,
          isClimbable: true,
        })
      );

      // Attached SE wing: Ngee Ann Kongsi Auditorium (w124550688) — matches sat_utown_z18.jpg!
      if (nakAud) {
        replacedIds.add(nakAud.id);
        const audPoly = cleanPoly(nakAud.poly);
        const audObb = computeBuildingOBB(nakAud, terrain, townGreenX, townGreenZ);
        const audRoofY = datumY + 11.8;
        // Red-ochre board-formed concrete lecture-theatre wall seen through a 10.5 m glass frame
        const matOchre = new THREE.MeshStandardMaterial({ color: 0xa4512f, roughness: 0.86, metalness: 0.0 });
        addExtrudedPoly(root, audPoly, nakAud.holes, foundBottom, datumY, matOchre, true, true);
        addExtrudedPoly(root, audPoly, nakAud.holes, datumY, audRoofY, matOchre, true, false);
        addPerimeterInstances(
          root,
          audPoly,
          3.2,
          new THREE.BoxGeometry(0.18, audRoofY - datumY - 0.3, 0.34),
          datumY + (audRoofY - datumY) * 0.5,
          0.16,
          matNeutralAlum
        );
        // Single base sill only: the glazed frame is one uninterrupted 10.5 m height
        addPerimeterTrim(root, audPoly, datumY, datumY + 0.42, 0.55, 0.2, matWhiteFascia, true, true);
        // Crisp white cantilevered fascia + dark PV solar panels (clearly visible in sat_utown_z18.jpg!)
        addExtrudedPoly(root, audPoly, nakAud.holes, audRoofY - 0.1, audRoofY + 0.15, matConcrete, false, true);
        addPerimeterTrim(root, audPoly, audRoofY - 0.2, audRoofY + 0.65, 1.1, 0.8, matWhiteFascia, true, true);
        addRoofSolarGrid(root, audPoly, undefined, audObb, audRoofY + 0.16, matSolarPanel, {
          panelW: 4.2,
          panelD: 2.2,
          gapX: 0.6,
          gapZ: 0.9,
          margin: 2.4,
        });
        colliders.push(
          makePolygonCollider('utown-erc-auditorium', audPoly, foundBottom, audRoofY + 0.3, {
            isRoof: true,
            isClimbable: true,
          })
        );
      }
    }
  }

  // =========================================================================
  // 2. STEPHEN RIADY CENTRE (SRC) — utown-src (w125774787 + w438349842)
  //    DP Architects: Exact 71-pt OSM polygon, 3 storeys (~14.5m), terraced
  //    green roofs, UNMISTAKABLE 36m dark metallic circular forum disc canopy,
  //    and curved kidney-shaped turquoise infinity pool on Level 3 deck!
  // =========================================================================
  {
    const src = findById('w125774787') ?? findByLandmark('utown-src')[0];
    const discOsm = findById('w438349842'); // Exact OSM polygon of SRC circular forum canopy
    if (discOsm) replacedIds.add(discOsm.id);

    if (src) {
      replacedIds.add(src.id);
      const poly = cleanPoly(src.poly);
      const obb = computeBuildingOBB(src, terrain, townGreenX, townGreenZ);
      const datumY = obb.midY + 0.5;
      const foundBottom = obb.minY - 6.0;
      const levels = 3;
      const floorH = 4.6;
      const roofY = datumY + levels * floorH; // ~13.8m + 0.7m roof fascia = 14.5m

      // Flavours @ UTown (canteens.ts 'flavours'): OSM level 1 (level:ref 2) of the central bar, over
      // the level-0 shops facing Town Green. Its floor is the grade at the tip of the open north notch
      // off College Avenue West (OSM corridor w438349837 runs from there into the food court, DTM
      // 11.0-11.9 along it), ~4-6 m above Town Green (DTM 5.5-7.5) where the level-0 shops open.
      // One 4.6 m storey high (the SRC's storey height here; low confidence).
      const flavoursFloor = terrain.getGroundHeight(-388.7, -848.2) + 0.15;
      const flavoursOpts = { minFloor: flavoursFloor, floorY: flavoursFloor, slabTop: flavoursFloor + floorH };
      const flavoursCarve = planCanteenCarve('flavours', poly, terrain, [], flavoursOpts);
      const flavoursEntry = planCanteenCarve('flavours-entry', poly, terrain, [], flavoursOpts);
      // The level-1 lobby behind the hall's inner wall and the two openings into the hall (canteens.ts)
      const flavoursLobby = planCanteenCarve('flavours-lobby', poly, terrain, [], flavoursOpts);
      const flavoursDoors = [
        planCanteenCarve('flavours-door-main', poly, terrain, [], flavoursOpts),
        planCanteenCarve('flavours-door-west', poly, terrain, [], flavoursOpts),
      ];
      if (flavoursLobby) {
        // One terrain cut + ground pad for the band and both openings (frame u along the wall from
        // B (-373.46, -844.22) toward E, n into the hall): u 13.4-80.5, n -4.3..0.6
        const W = (u: number, n: number): [number, number] => [-373.46 - 0.8015 * u + 0.598 * n, -844.22 - 0.598 * u - 0.8015 * n];
        const band = [W(13.4, -4.3), W(80.5, -4.3), W(80.5, 0.6), W(13.4, 0.6)];
        terrain.addTerrainCuts?.([{ poly: band, y: flavoursFloor - 0.04 }]);
        terrain.addGroundPads?.([{ poly: band, y: flavoursFloor }]);
      }
      // The east access passage (canteens.ts 'flavours-east'): frame t along the hall's NE end from A
      // (-356.37, -867.44) toward B, m out from the hall toward the SRC's east face (m 15.35)
      const flavoursEast = planCanteenCarve('flavours-east', poly, terrain, [], flavoursOpts);
      const EF = (t: number, m: number): [number, number] => [-356.37 - 0.5928 * t + 0.8054 * m, -867.44 + 0.8054 * t + 0.5928 * m];
      const EAST_FACE = 15.35;
      if (flavoursEast) {
        const band = [EF(7.4, -0.6), EF(7.4, EAST_FACE), EF(11.4, EAST_FACE), EF(11.4, -0.6)];
        terrain.addTerrainCuts?.([{ poly: band, y: flavoursFloor - 0.04 }]);
        terrain.addGroundPads?.([{ poly: band, y: flavoursFloor }]);
      }
      // The outdoor stair round the east tip (canteens.ts 'src-east-stair'): the plinth is opened
      // from the lowest ground up to the datum, so the storeys above overhang it (3.2 m clear over
      // the top landing; whether it is covered is unknown, low confidence)
      const eastStair = planCanteenCarve('src-east-stair', poly, terrain, [], { minFloor: -Infinity, slabTop: datumY });
      const srcCarves = [flavoursCarve, flavoursEntry, flavoursLobby, ...flavoursDoors, flavoursEast, eastStair];

      // Deep retaining concrete foundation on exact SRC OSM polygon
      extrudeAroundCarve(root, poly, src.holes, foundBottom, datumY, matPlinth, srcCarves, true, true);

      // 3-storey glazed curtain wall core on exact 71-pt OSM footprint
      extrudeAroundCarve(root, poly, src.holes, datumY, roofY, matWarmGlass, srcCarves, true, false);

      // The passage from the notch: paved floor, plain soffit (the hall builds its own)
      if (flavoursEntry) {
        const fy = flavoursEntry.floorY;
        addExtrudedPoly(root, flavoursEntry.hall, undefined, fy - 0.3, fy + 0.02, matPassageFloor, false, true);
        addExtrudedPoly(root, flavoursEntry.hall, undefined, flavoursEntry.ceilY, flavoursEntry.slabTop, matLobbySoffit, false, true);
      }
      // The lobby and the openings: same paving and plain soffit, a row of ceiling light panels
      for (const c of [flavoursLobby, ...flavoursDoors, flavoursEast]) {
        if (!c) continue;
        addExtrudedPoly(root, c.hall, undefined, c.floorY - 0.3, c.floorY + 0.02, matPassageFloor, false, true);
        addExtrudedPoly(root, c.hall, undefined, c.ceilY, c.slabTop, matLobbySoffit, false, true);
      }
      if (flavoursLobby) {
        // Plaster lining on the lobby walls (the host mass behind it is the SRC's glass shell) and
        // a row of ceiling light panels; frame u along the wall from B toward E, n into the hall
        const fy = flavoursLobby.floorY;
        const cy = flavoursLobby.ceilY;
        const rot = Math.atan2(-0.8015, -0.598);
        const at = (u: number, n: number): [number, number] => [-373.46 - 0.8015 * u + 0.598 * n, -844.22 - 0.598 * u - 0.8015 * n];
        const wallB = new Batch();
        const lightB = new Batch();
        const run = (n: number, spans: [number, number][]): void => {
          for (const [u0, u1] of spans) {
            const [x, z] = at((u0 + u1) / 2, n);
            wallB.addGeo(UNIT_BOX, boxMatrix(x, (fy + cy) / 2, z, rot, 0.06, cy - fy, u1 - u0), 0xe4dfd6);
            wallB.addGeo(UNIT_BOX, boxMatrix(x, fy + 0.07, z, rot, 0.1, 0.14, u1 - u0), 0x6f6a62);
          }
        };
        run(-4.27, [[15.94, 80.5]]); // far wall (the passage continues north at u 13.4-15.9)
        run(-0.33, [[15.94, 32.1], [34.5, 77.1], [79.5, 80.5]]); // hall's back wall, both openings left open
        {
          const [x, z] = at(80.47, -2.3);
          wallB.addGeo(UNIT_BOX, boxMatrix(x, (fy + cy) / 2, z, rot, 3.94, cy - fy, 0.06), 0xe4dfd6);
        }
        {
          // The west opening is a door (OSM door=yes/manual): dark frame and a wall panel over a
          // 2.6 m head; the main entrance (door=no) stays a full-height opening
          const [x, z] = at(78.3, -0.15);
          wallB.addGeo(UNIT_BOX, boxMatrix(x, (fy + 2.6 + cy) / 2, z, rot, 0.36, cy - fy - 2.6, 2.4), 0xe4dfd6);
          wallB.addGeo(UNIT_BOX, boxMatrix(x, fy + 2.6, z, rot, 0.42, 0.16, 2.5), 0x3d434a);
          for (const du of [-1.17, 1.17]) {
            const [jx, jz] = at(78.3 + du, -0.15);
            wallB.addGeo(UNIT_BOX, boxMatrix(jx, fy + 1.3, jz, rot, 0.42, 2.6, 0.1), 0x3d434a);
          }
        }
        for (let k = 0; k < 12; k++) {
          const [x, z] = at(17.5 + k * 5.6, -2.3);
          lightB.addGeo(UNIT_BOX, boxMatrix(x, cy - 0.03, z, rot, 0.6, 0.05, 2.4), 0xffffff);
        }
        if (flavoursEast) {
          // East passage: the same plaster lining down both sides, light panels, and two risers just
          // inside the face up to the outside grade (DTM 11.5-11.7 along the face vs the 11.0 floor)
          const rotM = Math.atan2(0.8054, 0.5928);
          for (const t of [7.43, 11.37]) {
            const [x, z] = EF(t, EAST_FACE / 2);
            wallB.addGeo(UNIT_BOX, boxMatrix(x, (fy + cy) / 2, z, rotM, 0.06, cy - fy, EAST_FACE), 0xe4dfd6);
            wallB.addGeo(UNIT_BOX, boxMatrix(x, fy + 0.07, z, rotM, 0.1, 0.14, EAST_FACE), 0x6f6a62);
          }
          for (let k = 0; k < 3; k++) {
            const [x, z] = EF(9.4, 2.5 + k * 4.6);
            lightB.addGeo(UNIT_BOX, boxMatrix(x, cy - 0.03, z, rotM, 2.4, 0.05, 0.6), 0xffffff);
          }
          const treads: [number, number, number][] = [[13.7, 14.5, 0.2], [14.5, EAST_FACE, 0.4]];
          for (const [m0, m1, h] of treads) {
            const [x, z] = EF(9.4, (m0 + m1) / 2);
            wallB.addGeo(UNIT_BOX, boxMatrix(x, fy + h / 2 - 0.15, z, rotM, 4.0, h + 0.3, m1 - m0), h > 0.3 ? 0xc9c4b8 : 0xd3cec3);
            colliders.push(makeRotatedBoxCollider(`flavours-east-step-${h}`, x, z, rotM, 0, 0, 4.0, m1 - m0, fy - 0.3, fy + h, { isRoof: true }));
          }
          {
            // Dark frame round the opening in the face (no door is mapped: left open)
            const [x, z] = EF(9.4, EAST_FACE - 0.1);
            wallB.addGeo(UNIT_BOX, boxMatrix(x, cy - 0.1, z, rotM, 4.2, 0.2, 0.3), 0x3d434a);
            for (const dt of [-2.05, 2.05]) {
              const [jx, jz] = EF(9.4 + dt, EAST_FACE - 0.1);
              wallB.addGeo(UNIT_BOX, boxMatrix(jx, (fy + cy) / 2, jz, rotM, 0.12, cy - fy, 0.3), 0x3d434a);
            }
          }
        }
        const walls = new THREE.Mesh(wallB.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
        walls.receiveShadow = true;
        root.add(walls, new THREE.Mesh(lightB.build(), matLobbyLight));
      }
      // The open north notch itself (SRC outline between (-402.93, -823.76) and (-408.8, -827.68)) is
      // the walkway down to that passage: paved, draped on the ground (shrubs cleared in
      // road_overrides.json shrubClear)
      {
        const notch: [number, number][] = [
          [-402.93, -823.76], [-388.11, -847.06], [-387.92, -848.98], [-390.03, -848.67], [-400.08, -837.22], [-408.8, -827.68],
        ];
        const paveB = new Batch();
        const top = (x: number, z: number): number =>
          Math.max(terrain.getGroundHeight(x, z), terrain.getMeshHeight?.(x, z) ?? -Infinity) + 0.05;
        addSurface(paveB, notch, top, true, new THREE.Color(0xc9c4ba), 0.25);
        const pave = new THREE.Mesh(
          paveB.build(),
          new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
        );
        pave.receiveShadow = true;
        root.add(pave);
      }

      if (eastStair) {
        // OSM steps w439272336 from Town Green at A up to n4369032387, then bridge w1317516794 east to
        // the tip (n4369032386): one straight flight (frame s along the steps, c toward the interior)
        // and a level landing over the rest of the recess. Riser count from the two end grades (DTM,
        // low confidence: OSM has no step_count); the curved white wall in the 2014 photo becomes a
        // white parapet on the outer side.
        const SD: [number, number] = [0.2872, 0.9579];
        const SM: [number, number] = [-0.9579, 0.2872];
        const S = (s: number, c: number): [number, number] => [-353.26 + SD[0] * s + SM[0] * c, -870.12 + SD[1] * s + SM[1] * c];
        const rotS = Math.atan2(SD[0], SD[1]);
        const L = 12.85;
        const C0 = -1.4; // outer edge (OSM width 2.8 about the way)
        const C1 = 1.6; // inner wall of the recess
        const grade = (x: number, z: number): number => Math.max(terrain.getGroundHeight(x, z), terrain.getMeshHeight?.(x, z) ?? -Infinity) + 0.05;
        const yBot = grade(...S(0, 0));
        const yTop = grade(-345.98, -855.72);
        const n = Math.max(2, Math.round((yTop - yBot) / 0.16));
        const riser = (yTop - yBot) / n;
        const run = L / n;
        const base = eastStair.floorY;
        const stairB = new Batch();
        const pads: { poly: [number, number][]; y: number }[] = [];
        const treadY = (s: number): number => yBot + Math.min(n, Math.floor(s / run) + 1) * riser;
        for (let k = 1; k <= n; k++) {
          const s0 = (k - 1) * run;
          const s1 = k * run;
          const y = yBot + k * riser;
          const [x, z] = S((s0 + s1) / 2, (C0 + C1) / 2);
          stairB.addGeo(UNIT_BOX, boxMatrix(x, (y + base) / 2, z, rotS, C1 - C0, y - base, run + 0.01), k % 2 ? 0xb9b6ae : 0xc4c1b9);
          pads.push({ poly: [S(s0, C0), S(s1, C0), S(s1, C1), S(s0, C1)], y });
        }
        // Landing: the recess beyond the top step and beside the flight's upper part
        const beyond = clipPolyHalfPlane(eastStair.hall, ...S(L, 0), SD[0], SD[1]);
        const beside = clipPolyHalfPlane(clipPolyHalfPlane(eastStair.hall, ...S(0, C0), -SM[0], -SM[1]), ...S(L, 0), -SD[0], -SD[1]);
        for (const land of [beyond, beside]) {
          if (land.length < 3) continue;
          addExtrudedPoly(root, land, undefined, base, yTop, matPassageFloor, false, true);
          pads.push({ poly: land, y: yTop });
        }
        terrain.addGroundPads?.(pads);
        // White parapet on the outer side up to where the flight opens onto the landing: one wall
        // whose top follows the flight's pitch line 1 m up (a sheared box; its sloping underside
        // stays buried), plus plaster lining on the inner wall
        const P_END = 10.4;
        {
          const P0 = 0.4;
          const k = (riser / run) as number;
          const len = P_END - P0;
          const topMid = yBot + ((P0 + P_END) / 2) * k + riser / 2 + 1.0;
          const h = topMid - (base - 3.0);
          const [x, z] = S((P0 + P_END) / 2, C0 - 0.1);
          const m = boxMatrix(x, topMid - h / 2, z, rotS, 1, 1, 1)
            .multiply(new THREE.Matrix4().makeShear(0, 0, 0, 0, 0, k))
            .multiply(new THREE.Matrix4().makeScale(0.2, h, len));
          stairB.addGeo(UNIT_BOX, m, 0xf2f1ec);
        }
        {
          const [x, z] = S((2.0 + 15.2) / 2, C1 - 0.03);
          stairB.addGeo(UNIT_BOX, boxMatrix(x, (base + eastStair.ceilY) / 2, z, rotS, 0.06, eastStair.ceilY - base, 13.2), 0xe4dfd6);
        }
        const stairMesh = new THREE.Mesh(stairB.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
        stairMesh.castShadow = true;
        stairMesh.receiveShadow = true;
        root.add(stairMesh);
        // Parapet colliders in three runs (top = the run's highest tread + 1 m)
        for (const [s0, s1] of [[0.4, 3.7], [3.7, 7.0], [7.0, P_END]] as [number, number][]) {
          const [x, z] = S((s0 + s1) / 2, C0 - 0.1);
          colliders.push(makeRotatedBoxCollider(`src-east-stair-parapet-${s0}`, x, z, rotS, 0, 0, 0.2, s1 - s0, base, treadY(s1 - 0.01) + 1.0));
        }
      }

      // Neutral aluminum mullions hugging SRC's curved perimeter (none across the east-tip stair)
      addPerimeterInstances(
        root,
        poly,
        3.4,
        new THREE.BoxGeometry(0.18, roofY - datumY - 0.3, 0.35),
        datumY + (roofY - datumY) * 0.5,
        0.16,
        matNeutralAlum,
        { minEdgeLen: 2.2, normalFilter: (_nx, _nz, mx, mz) => !inAnyCarve(eastStair, mx, mz) }
      );

      // Crisp white cantilevered floor slab bands & warm timber soffits
      for (let f = 0; f < levels; f++) {
        const sy = datumY + f * floorH;
        addPerimeterTrim(root, poly, sy, sy + 0.48, 0.62, 0.25, matWhiteFascia, true, true);
        if (f > 0) {
          addPerimeterTrim(root, poly, sy - 0.22, sy, 0.54, 0.14, matTimber, false, true);
        }
      }

      // Lush green terraced roof deck across exact SRC footprint framed by crisp white fascia!
      addExtrudedPoly(root, poly, src.holes, roofY - 0.06, roofY + 0.18, matGreenRoof, false, true);
      addPerimeterTrim(root, poly, roofY - 0.22, roofY + 0.72, 1.05, 0.75, matWhiteFascia, true, true);

      // Subtle PV solar arrays on west sports-hall roof wings (x < -462, matches sat_utown_z17.jpg)
      addRoofSolarGrid(root, poly, src.holes, obb, roofY + 0.2, matSolarPanel, {
        panelW: 4.5,
        panelD: 2.3,
        gapX: 0.7,
        gapZ: 1.0,
        margin: 3.0,
        localFilter: (_lx, _lz, wx) => wx < -462,
      });

      // Crisp SRC Signage mounted flush facing Town Green
      const srcSignTex = createSignTexture('STEPHEN RIADY CENTRE', 'SPORTS · ARTS · FLAVOURS @ UTOWN', {
        bg: '#0d2b4e',
        fg: '#ffffff',
        accent: '#28c7e0',
        accentSide: 'bottom',
      });
      const srcSignMat = new THREE.MeshStandardMaterial({
        map: srcSignTex,
        roughness: 0.3,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: srcSignTex,
        emissiveIntensity: 0.14,
      });
      glowTargets.push({ material: srcSignMat, dayEmissive: 0.1, nightEmissive: 0.88 });
      const srcMount = findEdgeFacingPoint(poly, townGreenX, townGreenZ, 12);
      mountFacadeSign(root, srcMount, roofY + 0.28, 17, 2.3, 1.22, srcSignMat);

      colliders.push(
        ...collidersAroundCarve('utown-src-main', poly, foundBottom, roofY + 0.28, srcCarves, {
          isRoof: true,
          isClimbable: true,
        })
      );

      // --- UNMISTAKABLE 36m-DIAMETER DARK METALLIC CIRCULAR FORUM DISC CANOPY ---
      // Exact satellite location from OSM w438349842 (-435.5, -923.0) on SW edge of Town Green!
      const discCenter = discOsm
        ? computePolyBounds(discOsm.poly)
        : { cx: -435.5, cz: -923.0, minX: -453, maxX: -418, minZ: -941, maxZ: -905 };
      const discX = discCenter.cx;
      const discZ = discCenter.cz;
      const discGndY = terrain.getGroundHeight(discX, discZ);
      const discY = Math.max(datumY + 11.4, discGndY + 9.2);
      const discRadius = 18.0; // Exact 36m diameter!

      const discG = new THREE.Group();
      discG.position.set(discX, 0, discZ);
      root.add(discG);

      // Main sleek dark charcoal metallic circular disc canopy (subtle aerodynamic dome profile)
      const discBody = new THREE.Mesh(
        new THREE.CylinderGeometry(discRadius - 0.5, discRadius, 0.72, 48),
        matDiscRoof
      );
      discBody.position.y = discY;
      discBody.castShadow = true;
      discBody.receiveShadow = true;
      discG.add(discBody);

      // Subtle low upper cap so top silhouette matches sat_utown_z17.jpg dark oval/disc
      const discCap = new THREE.Mesh(
        new THREE.CylinderGeometry(discRadius - 3.2, discRadius - 0.6, 0.34, 48),
        matDiscRoof
      );
      discCap.position.y = discY + 0.48;
      discCap.receiveShadow = true;
      discG.add(discCap);

      // Crisp thin white circular outer fascia ring (distinctive white rim seen from satellite!)
      const rimRing = new THREE.Mesh(
        new THREE.TorusGeometry(discRadius + 0.05, 0.42, 10, 48),
        matWhiteFascia
      );
      rimRing.rotation.x = Math.PI / 2;
      rimRing.position.y = discY + 0.04;
      rimRing.castShadow = true;
      discG.add(rimRing);

      // Warm radial under-canopy architectural light ring
      const lightRing = new THREE.Mesh(
        new THREE.TorusGeometry(discRadius * 0.68, 0.16, 8, 40),
        matSoffitLight
      );
      lightRing.rotation.x = Math.PI / 2;
      lightRing.position.y = discY - 0.38;
      discG.add(lightRing);

      // 8 sleek structural dark-steel columns supporting the 36m forum disc above open forum
      const colH = Math.max(4, discY - (discGndY - 2.5));
      const colCount = 8;
      for (let i = 0; i < colCount; i++) {
        const ang = (i / colCount) * Math.PI * 2 + Math.PI / 8;
        const rCol = discRadius * 0.66;
        const col = new THREE.Mesh(
          new THREE.CylinderGeometry(0.3, 0.38, colH, 10),
          matDarkSteel
        );
        col.position.set(Math.cos(ang) * rCol, discY - colH * 0.5 - 0.25, Math.sin(ang) * rCol);
        col.castShadow = true;
        col.receiveShadow = true;
        discG.add(col);
      }

      // Walkable top-of-disc roof collider (thin minY so player walks freely under open forum!)
      const discOctagon: [number, number][] = [];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        discOctagon.push([discX + Math.cos(a) * discRadius, discZ + Math.sin(a) * discRadius]);
      }
      colliders.push(
        makePolygonCollider('utown-src-forum-disc', discOctagon, discY - 0.65, discY + 0.68, {
          isRoof: true,
        })
      );

      // --- CURVED KIDNEY-SHAPED TURQUOISE INFINITY POOL ON LEVEL 3 DECK ---
      // Uses exact real 20-pt OSM 'UTown Pool' polygon directly beside the circular disc!
      const poolLu =
        world.landuse.find((lu) => lu.kind === 'pool' && lu.name === 'UTown Pool') ??
        world.landuse.find((lu) => lu.kind === 'pool' && lu.name === 'SRC Swimming Pool');

      const poolPoly: [number, number][] = poolLu
        ? cleanPoly(poolLu.poly)
        : [
            [-452.4, -953.0],
            [-453.3, -946.2],
            [-448.9, -940.5],
            [-442.8, -938.5],
            [-438.4, -942.5],
            [-438.6, -952.0],
            [-441.5, -964.5],
            [-445.0, -972.2],
            [-451.8, -969.5],
            [-453.2, -960.5],
          ];
      const poolBounds = computePolyBounds(poolPoly);
      const poolGround = terrain.getGroundHeight(poolBounds.cx, poolBounds.cz);
      const poolDeckY = Math.max(roofY - 0.15, poolGround + 9.5);
      const poolDeckPoly = offsetPoly(poolPoly, 3.0);

      // Concrete structural podium supporting the Level 3 infinity pool deck
      addExtrudedPoly(
        root,
        offsetPoly(poolPoly, 2.2),
        undefined,
        poolGround - 6.0,
        poolDeckY - 0.32,
        matConcrete,
        true,
        true
      );
      // Warm teak timber Level 3 pool sundeck
      addExtrudedPoly(root, poolDeckPoly, undefined, poolDeckY - 0.32, poolDeckY + 0.08, matTimber, true, true);
      // Crisp white infinity pool coping rim hugging the exact curved kidney shape
      addPerimeterTrim(root, poolPoly, poolDeckY + 0.02, poolDeckY + 0.26, 0.55, 0.12, matWhiteFascia, false, true);

      // Clear glass balustrade wrapping the pool deck overlooking Town Green
      addPerimeterTrim(root, poolDeckPoly, poolDeckY + 0.08, poolDeckY + 1.18, 0.08, 0.08, matGlassRail, false, false);
      addPerimeterTrim(root, poolDeckPoly, poolDeckY + 1.14, poolDeckY + 1.24, 0.12, 0.12, matNeutralAlum, false, false);

      // Animated shimmering turquoise infinity pool water on exact kidney OSM polygon!
      const waterTex = createWaterRippleTexture('#10c8e8', '#b8fbff');
      waterTex.repeat.set(1.2, 1.2);
      const poolWaterMat = new THREE.MeshStandardMaterial({
        color: 0x1ee0ff,
        map: waterTex,
        roughness: 0.1,
        metalness: 0.24,
        emissive: new THREE.Color(0x00b4d8),
        emissiveIntensity: 0.16,
      });
      waterTargets.push({
        material: poolWaterMat,
        texture: waterTex,
        speedX: 0.045,
        speedY: 0.065,
        baseEmissive: 0.16,
        nightEmissive: 0.94,
      });
      addFlatPoly(root, poolPoly, undefined, poolDeckY + 0.22, poolWaterMat, 0.075, true);

      // Walkable Level 3 infinity pool deck collider
      colliders.push(
        makePolygonCollider('utown-src-infinity-pool', poolDeckPoly, poolGround - 6.0, poolDeckY + 0.18, {
          isRoof: true,
        })
      );
    }
  }

  // =========================================================================
  // 3. TOWN PLAZA — utown-plaza (r15314907_0)
  //    Per references/utown-create-plaza/ref_04 (seen across Town Green with CREATE Tower
  //    behind): white curved block — L1 recessed glazing behind slim round white columns,
  //    an L2 white band with windows, then a tall near-black glass curtain wall under a thin
  //    white roof fascia, planted roof edges, and a white spiral ramp at the west tip.
  // =========================================================================
  {
    const plaza = findById('r15314907_0') ?? findByLandmark('utown-plaza')[0];
    if (plaza) {
      replacedIds.add(plaza.id);
      const poly = cleanPoly(plaza.poly);
      const elev = sampleFootprintElevation(poly, plaza.cx, plaza.cz, terrain);
      const datumY = elev.midY + 0.2;
      const foundBottom = elev.minY - 6.0;
      // open covered plaza on the DTM, which rises ~3 m across it: columns tall enough to keep
      // >= 2.5 m headroom under the L2 slab (height unsourced)
      const colH = 5.4;
      const l2H = 4.0;
      const darkH = 7.6;
      const l2Y = datumY + colH;
      const darkY = l2Y + l2H;
      const roofY = darkY + darkH;

      const matPlazaL2 = createFacadeMaterial({
        bayW: 5.4,
        floorH: l2H,
        wall: '#f3f3f0',
        glass: '#2e3a42',
        frame: '#e8e8e5',
        mullions: 2,
        winX0: 0.06,
        winX1: 0.94,
        winY0: 0.22,
        winY1: 0.78,
      });
      glowTargets.push({ material: matPlazaL2, dayEmissive: 0.0, nightEmissive: 0.85 });
      const matPlazaDark = createFacadeMaterial({
        bayW: 1.6,
        floorH: darkH,
        wall: '#3b4247',
        glass: '#14191d',
        winX0: 0.04,
        winX1: 0.96,
        winY0: 0.0,
        winY1: 1.0,
        glow: '#ffd9a0',
      });
      glowTargets.push({ material: matPlazaDark, dayEmissive: 0.0, nightEmissive: 0.55 });

      addExtrudedPoly(root, poly, plaza.holes, foundBottom, Math.min(datumY, elev.minY - 0.3), matPlinth, true, true);
      // L1: recessed glazing behind a colonnade of slim round white columns. West of x = -284
      // (the arm, the spine in front of Fine Food and the notch) the ground level is left open:
      // OSM maps Town Plaza as a covered pedestrian plaza (building=roof), and Fine Food's door
      // (n11026965718) opens onto it from the Create Tower (canteens.ts 'town-plaza-open').
      const plazaOpen = planCanteenCarve('town-plaza-open', poly, terrain, [l2Y, darkY, roofY], {
        minFloor: datumY,
        hostInset: 1.8,
      });
      extrudeAroundCarve(root, offsetPoly(poly, -1.8), undefined, Math.min(datumY, elev.minY - 0.3), l2Y, matPlazaGlass, plazaOpen, true, false);
      if (plazaOpen) {
        // paved ground under the open part (OSM highway=pedestrian), draped on the terrain
        const paveB = new Batch();
        const top = (x: number, z: number): number =>
          Math.max(terrain.getGroundHeight(x, z), terrain.getMeshHeight?.(x, z) ?? -Infinity) + 0.05;
        for (const piece of [plazaOpen.inside(poly)]) if (piece.length >= 3) addSurface(paveB, piece, top, true, new THREE.Color(0xc9c6bf), 0.25);
        const pave = new THREE.Mesh(
          paveB.build(),
          new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
        );
        pave.receiveShadow = true;
        root.add(pave);
      }
      addPerimeterInstances(
        root,
        poly,
        6.0,
        new THREE.CylinderGeometry(0.3, 0.3, colH, 12),
        datumY + colH * 0.5,
        -0.5,
        matWhiteFascia,
        { minEdgeLen: 4.0, castShadow: true }
      );
      addPerimeterTrim(root, poly, l2Y - 0.14, l2Y, 0.3, 1.6, matSoffitLight, false, false);
      // L2 white band + slab edge with planters
      addFacadeWalls(root, poly, l2Y, darkY, matPlazaL2, 5.4);
      addPerimeterTrim(root, poly, l2Y - 0.45, l2Y + 0.15, 0.5, 0.2, matWhiteFascia, true, true);
      addPerimeterTrim(root, poly, darkY - 0.25, darkY + 0.3, 0.7, 0.2, matWhiteFascia, true, true);
      addPerimeterTrim(root, poly, darkY + 0.3, darkY + 0.85, 0.65, 0.0, matGreenRoof, false, true);
      // Upper near-black glass curtain wall + thin white fascia + green roof
      addFacadeWalls(root, poly, darkY, roofY, matPlazaDark, 1.6);
      extrudeAroundCarve(root, offsetPoly(poly, -0.3), undefined, l2Y, roofY, matConcrete, plazaOpen, false, false);
      addPerimeterTrim(root, poly, roofY - 0.2, roofY + 0.9, 0.6, 0.4, matWhiteFascia, true, true);
      addExtrudedPoly(root, poly, plaza.holes, roofY - 0.08, roofY + 0.2, matGreenRoof, false, true);

      // White spiral ramp at the west tip (ref_04)
      let tip = poly[0];
      for (const p of poly) if (p[0] < tip[0]) tip = p;
      const rampR = 5.2;
      const rampW = 2.2;
      const turns = 1.25;
      const rampH = darkY - datumY;
      const rcx = tip[0] - 4.5;
      const rcz = tip[1] + 2.5;
      const segs = 72;
      const pos: number[] = [];
      const idx: number[] = [];
      const ring = (a: number, r: number, y: number): void => {
        pos.push(rcx + Math.cos(a) * r, y, rcz + Math.sin(a) * r);
      };
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const a = t * turns * Math.PI * 2;
        const y = datumY + t * rampH;
        ring(a, rampR, y + 1.2); // parapet top (outer)
        ring(a, rampR, y - 0.35); // outer bottom
        ring(a, rampR - rampW, y - 0.35); // inner bottom
        ring(a, rampR - rampW, y); // inner deck
        if (i < segs) {
          const b = i * 4;
          const n = b + 4;
          // outer parapet wall, soffit, deck
          idx.push(b, n, b + 1, n, n + 1, b + 1);
          idx.push(b + 1, n + 1, b + 2, n + 1, n + 2, b + 2);
          idx.push(b + 2, n + 2, b + 3, n + 2, n + 3, b + 3);
        }
      }
      const rampGeo = new THREE.BufferGeometry();
      rampGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      rampGeo.setIndex(idx);
      rampGeo.computeVertexNormals();
      const matRamp = new THREE.MeshStandardMaterial({ color: 0xf4f4f1, roughness: 0.6, side: THREE.DoubleSide });
      const ramp = new THREE.Mesh(rampGeo, matRamp);
      ramp.castShadow = true;
      ramp.receiveShadow = true;
      root.add(ramp);

      colliders.push(
        ...collidersAroundCarve('utown-town-plaza', poly, foundBottom, roofY + 0.35, plazaOpen, {
          isRoof: true,
          isClimbable: true,
        })
      );
    }
  }

  // =========================================================================
  // 4. CREATE TOWER & RESEARCH WINGS — utown-create (w125842215 + w420847275)
  //    Sources: World-Architects review — the tower is 16 storeys, "three sliding bars side
  //    by side", bars ~15 m wide; the wet-lab bar wings are 5/6/7 storeys.
  //    references/utown-create-plaza/ref_01–04 + utown-erc-green/ref_01–02: green-grey glass
  //    curtain walls with strong horizontal grey spandrel bands, white solid bar ends, a
  //    lower front bar with red "CREATE" letters on top, a glazed steel-framed rooftop crown
  //    on the tallest bar, an exposed white frame with planted ledges (sky garden) on one
  //    side; wings with grey bands, rooftop PV arrays and big "RESEARCH / INNOVATION /
  //    ENTERPRISE" parapet lettering. Which bar sits where in plan is inferred, not surveyed.
  // =========================================================================
  {
    const towerB = findById('w125842215') ?? findByLandmark('utown-create').find((b) => b.height >= 40);
    const wingB = findById('w420847275') ?? findByLandmark('utown-create').find((b) => b.id !== towerB?.id);

    const createFloorH = 4.0;
    const matCreateCurtain = createFacadeMaterial({
      bayW: 1.6,
      floorH: createFloorH,
      wall: '#8f9a9e',
      glass: '#6e8d93',
      frame: '#a9b4b8',
      mullions: 0,
      winX0: 0.03,
      winX1: 0.97,
      winY0: 0.26,
      winY1: 0.98,
      glow: '#fff0cc',
    });
    glowTargets.push({ material: matCreateCurtain, dayEmissive: 0.0, nightEmissive: 0.75 });
    const matCreateEnd = createFacadeMaterial({
      bayW: 4.0,
      floorH: createFloorH,
      wall: '#f1f1ee',
      glass: '#5a7379',
      winX0: 0.4,
      winX1: 0.6,
      winY0: 0.26,
      winY1: 0.9,
    });

    if (towerB) {
      replacedIds.add(towerB.id);
      const poly = cleanPoly(towerB.poly);
      const elev = sampleFootprintElevation(poly, towerB.cx, towerB.cz, terrain);
      const datumY = elev.midY + 0.3;
      const foundBottom = elev.minY - 6.0;
      const podiumTop = datumY + 3 * createFloorH;

      // Podium (lobby + labs) on the full OSM outline. Fine Food (OSM food court w1166270741)
      // is carved out of its ground floor on the Town Plaza side (canteens.ts 'fine-food');
      // candidate ceiling levels every 0.5 m so the hall gets a ~4 m ceiling over its floor.
      const ffSlabs: number[] = [];
      for (let y = datumY + 3; y < podiumTop - 1; y += 0.5) ffSlabs.push(y);
      const ffCarve = planCanteenCarve('fine-food', poly, terrain, ffSlabs, { minFloor: datumY });
      const l1Top = ffCarve ? ffCarve.slabTop : datumY;
      addExtrudedPoly(root, poly, towerB.holes, foundBottom, Math.min(datumY, elev.minY - 0.3), matPlinth, true, true);
      // outer curtain wall: below the hall's ceiling only on the pieces outside the hall (and
      // not on the hall's inner partition lines, which would face into it)
      for (const piece of ffCarve ? ffCarve.outside(poly) : [poly]) {
        addFacadeWalls(root, piece, Math.min(datumY, elev.minY - 0.3), l1Top, matCreateCurtain, 1.6, true, true, (_nx, _nz, mx, mz) => !onAnyCarveCut(ffCarve, mx, mz));
      }
      if (l1Top < podiumTop) addFacadeWalls(root, poly, l1Top, podiumTop, matCreateCurtain, 1.6);
      extrudeAroundCarve(root, offsetPoly(poly, -0.3), undefined, datumY, podiumTop, matConcrete, ffCarve, false, false);
      addExtrudedPoly(root, poly, undefined, podiumTop - 0.1, podiumTop + 0.3, matWhiteFascia, true, true);
      addPerimeterTrim(root, poly, podiumTop + 0.3, podiumTop + 0.8, 0.0, 1.0, matGreenRoof, false, true);
      colliders.push(...collidersAroundCarve('utown-create-podium', poly, foundBottom, podiumTop + 0.3, ffCarve, { isRoof: true, isClimbable: true }));

      // Three ~15 m-wide bars stacked across u and "sliding" along their long axis v; the
      // stepped NW edge of the OSM outline gives the bar boundaries (u = x*ux + z*uz).
      const ux = 0.402;
      const uz = 0.916;
      const vx = 0.916;
      const vz = -0.402;
      const bars: { u0: number; u1: number; v0: number; v1: number; levels: number; kind: 'main' | 'sign' | 'rear' }[] = [
        { u0: -891, u1: -871.4, v0: -5, v1: 34, levels: 16, kind: 'main' },
        { u0: -871.4, u1: -853.1, v0: 10, v1: 46, levels: 13, kind: 'sign' },
        { u0: -853.1, u1: -837.9, v0: 21.7, v1: 56, levels: 15, kind: 'rear' },
      ];
      for (const bar of bars) {
        let bp = poly;
        bp = clipPolyHalfPlane(bp, vx * bar.v0, vz * bar.v0, vx, vz);
        bp = clipPolyHalfPlane(bp, vx * bar.v1, vz * bar.v1, -vx, -vz);
        bp = clipPolyHalfPlane(bp, ux * bar.u0, uz * bar.u0, ux, uz);
        bp = clipPolyHalfPlane(bp, ux * bar.u1, uz * bar.u1, -ux, -uz);
        if (bp.length < 3) continue;
        const topY = datumY + bar.levels * createFloorH;
        // Long faces (normals along u): curtain wall; bar ends: white solid with a glazed slot
        const isLong = (nx: number, nz: number): boolean => Math.abs(nx * ux + nz * uz) > 0.7;
        addFacadeWalls(root, bp, podiumTop, topY, matCreateCurtain, 1.6, true, true, (nx, nz) => isLong(nx, nz));
        addFacadeWalls(root, bp, podiumTop, topY, matCreateEnd, 4.0, true, true, (nx, nz) => !isLong(nx, nz));
        addExtrudedPoly(root, offsetPoly(bp, -0.3), undefined, podiumTop, topY, matConcrete, false, false);
        addExtrudedPoly(root, bp, undefined, topY - 0.1, topY + 0.4, matWhiteFascia, true, true);
        colliders.push(makePolygonCollider(`utown-create-bar-${bar.kind}`, bp, podiumTop, topY + 0.4, { isRoof: true, isClimbable: true }));

        if (bar.kind === 'main') {
          // Glazed, steel-framed rooftop pavilion (lit glass box at night in ref_02)
          const crownP = offsetPoly(bp, -0.6);
          addExtrudedPoly(root, crownP, undefined, topY + 0.4, topY + 4.6, matCreateWarmGlass, false, false);
          addPerimeterTrim(root, bp, topY + 4.6, topY + 5.1, 0.2, 0.3, matWhiteFascia, true, true);
          addPerimeterInstances(root, bp, 3.0, new THREE.BoxGeometry(0.2, 4.6, 0.2), topY + 2.6, 0.1, matWhiteFascia, { minEdgeLen: 2 });
          // Sky garden: exposed white frame with planted ledges over the bar's east end
          let gp = clipPolyHalfPlane(bp, vx * (bar.v1 - 14), vz * (bar.v1 - 14), vx, vz);
          gp = offsetPoly(gp, 1.2);
          for (let f = 4; f < bar.levels; f += 2) {
            const fy = datumY + f * createFloorH;
            addPerimeterTrim(root, gp, fy - 0.2, fy + 0.25, 0.4, 0.8, matWhiteFascia, false, true);
            addPerimeterTrim(root, gp, fy + 0.25, fy + 1.1, 0.3, 0.6, matLivingWall, false, true);
          }
          addPerimeterInstances(root, gp, 6.5, new THREE.BoxGeometry(0.45, topY - podiumTop, 0.45), (topY + podiumTop) / 2, 0.3, matWhiteFascia, { minEdgeLen: 5 });
        } else if (bar.kind === 'sign') {
          // Red "CREATE" letters across the top of the bar's east end (ref_01, ref_02)
          const m = findEdgeFacingPoint(bp, (bp[0][0] + bp[1][0]) * 0.5 + vx * 300, (bp[0][1] + bp[1][1]) * 0.5 + vz * 300, 6);
          const redTex = createLetteringTexture('CREATE', '#e4352b', { width: 512, height: 128, weight: 800, spacing: 0.12 });
          const redMat = new THREE.MeshStandardMaterial({
            map: redTex,
            transparent: true,
            alphaTest: 0.35,
            roughness: 0.4,
            emissive: new THREE.Color(0xff3b2b),
            emissiveMap: redTex,
            emissiveIntensity: 0.15,
          });
          glowTargets.push({ material: redMat, dayEmissive: 0.15, nightEmissive: 1.6 });
          const red = new THREE.Mesh(new THREE.PlaneGeometry(11, 2.75), redMat);
          red.position.set(m.x + m.nx * 0.3, topY - 1.6, m.z + m.nz * 0.3);
          red.rotation.y = m.rotY;
          root.add(red);
        }
      }
    }

    // CREATE research wings (w420847275): 6 storeys of grey bands + glass, rooftop PV
    if (wingB) {
      replacedIds.add(wingB.id);
      const poly = cleanPoly(wingB.poly);
      const elev = sampleFootprintElevation(poly, wingB.cx, wingB.cz, terrain);
      const datumY = elev.midY + 0.2;
      const foundBottom = elev.minY - 6.0;
      const levels = 6;
      const flH = 4.2;
      const roofY = datumY + levels * flH;
      const matWing = createFacadeMaterial({
        bayW: 1.8,
        floorH: flH,
        wall: '#a6a8a4',
        glass: '#5c7177',
        frame: '#b3b7b5',
        winX0: 0.03,
        winX1: 0.97,
        winY0: 0.3,
        winY1: 0.86,
      });
      glowTargets.push({ material: matWing, dayEmissive: 0.0, nightEmissive: 0.85 });

      addExtrudedPoly(root, poly, wingB.holes, foundBottom, Math.min(datumY, elev.minY - 0.3), matPlinth, true, true);
      addFacadeWalls(root, poly, Math.min(datumY, elev.minY - 0.3), roofY, matWing, 1.8);
      addExtrudedPoly(root, offsetPoly(poly, -0.3), undefined, datumY, roofY, matConcrete, false, false);
      addExtrudedPoly(root, poly, wingB.holes, roofY - 0.1, roofY + 0.2, matConcrete, false, true);
      addPerimeterTrim(root, poly, roofY - 0.2, roofY + 2.6, 0.15, 0.35, matConcrete, true, true);
      const wObb = computeBuildingOBB(wingB, terrain, townGreenX, townGreenZ);
      addRoofSolarGrid(root, poly, wingB.holes, wObb, roofY + 0.2, matSolarPanel, {
        panelW: 4.0,
        panelD: 2.0,
        gapX: 0.4,
        gapZ: 0.8,
        margin: 2.5,
        tiltX: 0.12,
      });

      // "RESEARCH / INNOVATION / ENTERPRISE" on the parapets of the three bars facing the
      // tower (ref: utown-erc-green/ref_02 taken from inside CREATE Tower)
      const towerX = towerB ? towerB.cx : -311;
      const towerZ = towerB ? towerB.cz : -806;
      const sgn = signedAreaXZ(poly) >= 0 ? 1 : -1;
      const cands: { x: number; z: number; nx: number; nz: number; len: number; d: number }[] = [];
      for (let i = 0; i < poly.length; i++) {
        const [x1, z1] = poly[i];
        const [x2, z2] = poly[(i + 1) % poly.length];
        const len = Math.hypot(x2 - x1, z2 - z1);
        if (len < 14) continue;
        const nx = (sgn * (z2 - z1)) / len;
        const nz = (-sgn * (x2 - x1)) / len;
        const mx = (x1 + x2) / 2;
        const mz = (z1 + z2) / 2;
        const tx = towerX - mx;
        const tz = towerZ - mz;
        const d = Math.hypot(tx, tz);
        if ((nx * tx + nz * tz) / d < 0.75) continue;
        cands.push({ x: mx, z: mz, nx, nz, len, d });
      }
      cands.sort((a, b) => a.d - b.d);
      const words = ['RESEARCH', 'INNOVATION', 'ENTERPRISE'];
      cands.slice(0, 3).forEach((c, i) => {
        const word = words[i];
        const dayTex = createLetteringTexture(word, '#2e3236', { weight: 600, spacing: 0.18 });
        const nightTex = createLetteringTexture(word, '#ffffff', { weight: 600, spacing: 0.18 });
        const mat = new THREE.MeshStandardMaterial({
          map: dayTex,
          transparent: true,
          alphaTest: 0.35,
          roughness: 0.5,
          emissive: new THREE.Color(0xffffff),
          emissiveMap: nightTex,
          emissiveIntensity: 0.0,
        });
        glowTargets.push({ material: mat, dayEmissive: 0.0, nightEmissive: 1.3 });
        const w = Math.min(c.len * 0.9, 24);
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 8), mat);
        mesh.position.set(c.x + c.nx * 0.5, roofY + 1.2, c.z + c.nz * 0.5);
        mesh.rotation.y = Math.atan2(c.nx, c.nz);
        root.add(mesh);
      });

      colliders.push(
        makePolygonCollider('utown-create-wing', poly, foundBottom, roofY + 0.28, {
          isRoof: true,
          isClimbable: true,
        })
      );
    }
  }

  // =========================================================================
  // 5. UTOWN ENTRANCE SIGN — per references/utown-erc-green/ref_03 ("UTown entrance,
  //    Dover Road"): a low two-piece sign on a grassy verge — a navy NUS panel (crest,
  //    "NUS / National University of Singapore", orange base stripe) abutting a larger
  //    off-white stone block with black "University Town" letters. Placed on the corner
  //    verge near College Ave West (-418, -982); the exact entrance spot is unverified.
  // =========================================================================
  {
    const monX = -418.0;
    const monZ = -982.0;
    const monRot = 0.68; // faces SE toward Town Green & walkways
    const monGroundY = terrain.getGroundHeight(monX, monZ);
    const monG = new THREE.Group();
    monG.position.set(monX, 0, monZ);
    monG.rotation.y = monRot;
    root.add(monG);

    const monBottom = monGroundY - 2.5;
    const baseTop = monGroundY + 0.05;

    const nusCanvas = document.createElement('canvas');
    nusCanvas.width = 512;
    nusCanvas.height = 256;
    {
      const c = nusCanvas.getContext('2d')!;
      c.fillStyle = '#1e4fa3';
      c.fillRect(0, 0, 512, 256);
      c.fillStyle = '#ef7c00';
      c.fillRect(0, 220, 512, 36);
      // Simplified crest shield
      c.fillStyle = '#ef7c00';
      c.beginPath();
      c.moveTo(40, 70);
      c.lineTo(120, 70);
      c.lineTo(120, 130);
      c.quadraticCurveTo(80, 175, 80, 175);
      c.quadraticCurveTo(40, 150, 40, 130);
      c.closePath();
      c.fill();
      c.fillStyle = '#ffffff';
      c.font = '800 78px "Inter", "Helvetica Neue", Arial, sans-serif';
      c.textBaseline = 'middle';
      c.fillText('NUS', 140, 105);
      c.font = '500 24px "Inter", "Helvetica Neue", Arial, sans-serif';
      c.fillText('National University', 142, 158);
      c.fillText('of Singapore', 142, 186);
    }
    const nusTex = new THREE.CanvasTexture(nusCanvas);
    nusTex.colorSpace = THREE.SRGBColorSpace;
    nusTex.anisotropy = 8;
    const stoneCanvas = document.createElement('canvas');
    stoneCanvas.width = 1024;
    stoneCanvas.height = 256;
    {
      const c = stoneCanvas.getContext('2d')!;
      c.fillStyle = '#e7e4dc';
      c.fillRect(0, 0, 1024, 256);
      c.fillStyle = 'rgba(120,110,100,0.12)';
      for (let i = 0; i < 900; i++) c.fillRect((i * 389) % 1024, (i * 151) % 256, 3, 2);
      c.fillStyle = '#1f2226';
      c.font = '600 92px "Inter", "Helvetica Neue", Arial, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('University Town', 512, 132);
    }
    const stoneTex = new THREE.CanvasTexture(stoneCanvas);
    stoneTex.colorSpace = THREE.SRGBColorSpace;
    stoneTex.anisotropy = 8;
    const matNusPanel = new THREE.MeshStandardMaterial({ color: 0x1e4fa3, roughness: 0.5 });
    const matStoneBlock = new THREE.MeshStandardMaterial({ color: 0xe7e4dc, roughness: 0.85 });
    const matNusFace = new THREE.MeshStandardMaterial({ map: nusTex, roughness: 0.5 });
    const matStoneFace = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.85 });

    // Navy NUS panel (left, slightly lower) + off-white stone block (right)
    const nusH = 1.05;
    const stoneH = 1.3;
    addBox(monG, 2.3, nusH + (baseTop - monBottom), 0.45, -2.55, (monBottom + baseTop + nusH) * 0.5, -0.05, matNusPanel, true, true);
    const nusFace = new THREE.Mesh(new THREE.PlaneGeometry(2.3, nusH), matNusFace);
    nusFace.position.set(-2.55, baseTop + nusH * 0.5, 0.18);
    monG.add(nusFace);
    addBox(monG, 3.9, stoneH + (baseTop - monBottom), 0.6, 0.6, (monBottom + baseTop + stoneH) * 0.5, 0, matStoneBlock, true, true);
    const stoneFace = new THREE.Mesh(new THREE.PlaneGeometry(3.9, stoneH), matStoneFace);
    stoneFace.position.set(0.6, baseTop + stoneH * 0.5, 0.305);
    monG.add(stoneFace);

    colliders.push(
      makeRotatedBoxCollider(
        'utown-monument-sign',
        monX,
        monZ,
        monRot,
        -0.4,
        0,
        6.4,
        0.7,
        monBottom,
        baseTop + stoneH
      )
    );
  }

  // =========================================================================
  // 6. COLLEGE LINK BRIDGE OVER THE AYE — Exact OSM w174771671 alignment
  //    Clean modern concrete viaduct deck + sheltered pedestrian walkway
  //    canopy crossing smoothly over the AYE with walkable isRoof colliders!
  // =========================================================================
  {
    const osmRoad = world.roads.find((r) => r.id === 'w174771671');
    const rawPts: [number, number][] =
      osmRoad && osmRoad.pts.length >= 2
        ? osmRoad.pts
        : [
            [-228.67, -569.98],
            [-260.26, -636.33],
            [-269.75, -664.45],
            [-272.2, -686.44],
            [-271.91, -699.61],
            [-268.15, -715.97],
            [-261.66, -730.07],
            [-256.12, -737.87],
            [-249.72, -745.21],
            [-241.47, -752.0],
          ];

    const cumLen: number[] = [0];
    for (let i = 1; i < rawPts.length; i++) {
      cumLen.push(
        cumLen[i - 1] +
          Math.hypot(rawPts[i][0] - rawPts[i - 1][0], rawPts[i][1] - rawPts[i - 1][1])
      );
    }
    const totalLen = cumLen[cumLen.length - 1];
    const startGroundY = terrain.getGroundHeight(rawPts[0][0], rawPts[0][1]);
    const endGroundY = terrain.getGroundHeight(
      rawPts[rawPts.length - 1][0],
      rawPts[rawPts.length - 1][1]
    );

    const sampleBridgePoint = (s: number): { x: number; y: number; z: number; t: number } => {
      const clamped = Math.max(0, Math.min(totalLen, s));
      let seg = 0;
      while (seg < cumLen.length - 2 && cumLen[seg + 1] < clamped) seg++;
      const segLen = Math.max(0.001, cumLen[seg + 1] - cumLen[seg]);
      const localT = (clamped - cumLen[seg]) / segLen;
      const x = rawPts[seg][0] + (rawPts[seg + 1][0] - rawPts[seg][0]) * localT;
      const z = rawPts[seg][1] + (rawPts[seg + 1][1] - rawPts[seg][1]) * localT;
      const t = clamped / totalLen;

      const linY = startGroundY + (endGroundY - startGroundY) * t;
      const hump = Math.sin(Math.PI * t) ** 1.3 * 6.4;
      const gY = terrain.getGroundHeight(x, z);
      const y = Math.max(linY + hump, gY + (t > 0.08 && t < 0.92 ? 0.5 : 0.08));
      return { x, y, z, t };
    };

    const bridgeGroup = new THREE.Group();
    root.add(bridgeGroup);

    const numSegs = 22;
    const deckTotalW = 14.2; // 8.6m roadway + 5.0m sheltered pedestrian/cycle promenade
    const deckThick = 1.1;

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
      const yaw = Math.atan2(dx, dz);
      const pitch = -Math.atan2(dy, horizLen);

      const segG = new THREE.Group();
      segG.position.set(mx, my, mz);
      segG.rotation.order = 'YXZ';
      segG.rotation.y = yaw;
      segG.rotation.x = pitch;
      bridgeGroup.add(segG);

      // Clean concrete viaduct box girder + smooth roadway + raised pedestrian walkway
      addBox(segG, deckTotalW, deckThick, segLen3D + 0.5, 0, -deckThick * 0.5, 0, matConcrete, true, true);
      addBox(segG, 8.2, 0.12, segLen3D + 0.35, 2.4, 0.04, 0, matRoadDeck, false, true);
      addBox(segG, 4.6, 0.16, segLen3D + 0.35, -4.3, 0.07, 0, matWalkwayDeck, false, true);

      // Clean glass & dark-steel safety parapets on both edges
      addBox(segG, 0.2, 1.1, segLen3D + 0.25, -deckTotalW * 0.5 + 0.2, 0.6, 0, matGlassRail, false, false);
      addBox(segG, 0.2, 1.1, segLen3D + 0.25, deckTotalW * 0.5 - 0.2, 0.6, 0, matGlassRail, false, false);
      addBox(segG, 0.26, 0.14, segLen3D + 0.25, -deckTotalW * 0.5 + 0.2, 1.18, 0, matDarkSteel, false, false);
      addBox(segG, 0.26, 0.14, segLen3D + 0.25, deckTotalW * 0.5 - 0.2, 1.18, 0, matDarkSteel, false, false);

      // Sleek modern cantilevered sheltered walkway canopy (matches real NUS College Link!)
      if (i >= 1 && i <= numSegs - 2) {
        const canopyH = 3.55;
        addBox(segG, 0.24, canopyH, 0.28, -6.5, canopyH * 0.5, 0, matDarkSteel, true, false);
        addBox(segG, 0.24, canopyH, 0.28, -2.1, canopyH * 0.5, 0, matDarkSteel, true, false);
        addBox(segG, 5.1, 0.2, 0.3, -4.3, canopyH + 0.08, 0, matNeutralAlum, true, false);
        addBox(segG, 5.3, 0.12, segLen3D + 0.4, -4.3, canopyH + 0.22, 0, matCanopyGlass, false, false);
        addBox(segG, 0.22, 0.07, segLen3D + 0.15, -4.3, canopyH - 0.06, 0, matBridgeLed, false, false);
      }

      // Clean concrete viaduct piers placed on approach banks & AYE median (leaving lanes open!)
      if (i === 3 || i === 7 || i === 15 || i === 19) {
        const groundY = terrain.getGroundHeight(mx, mz);
        const pierBottom = groundY - 6.0;
        const pierTop = my - deckThick;
        if (pierTop > pierBottom + 1.0) {
          const pierH = pierTop - pierBottom;
          const pierY = pierBottom + pierH * 0.5;
          for (const side of [-1, 1]) {
            const pier = new THREE.Mesh(
              new THREE.CylinderGeometry(0.85, 1.0, pierH, 10),
              matPlinth
            );
            pier.position.set(
              mx + Math.cos(yaw) * 4.0 * side,
              pierY,
              mz - Math.sin(yaw) * 4.0 * side
            );
            pier.castShadow = true;
            pier.receiveShadow = true;
            bridgeGroup.add(pier);
          }
        }
      }

      // Smooth walkable bridge deck collider (isRoof: true)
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
        const minF = gt.pulseMin ?? 0.5;
        target *= minF + (1 - minF) * wave;
      }
      gt.material.emissiveIntensity = target;
    }

    for (const wt of waterTargets) {
      wt.texture.offset.x = (wt.texture.offset.x + dt * wt.speedX) % 1;
      wt.texture.offset.y = (wt.texture.offset.y + dt * wt.speedY) % 1;
      const shimmer = 0.92 + 0.08 * Math.sin(elapsed * 2.2);
      wt.material.emissiveIntensity =
        (wt.baseEmissive + (wt.nightEmissive - wt.baseEmissive) * nf) * shimmer;
    }
  }

  return { replacedIds, colliders, update };
}
