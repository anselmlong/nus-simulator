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
  const matCreateGlass = makeGlowGlass(0x4e7494, 0x9cd6ff, 0.92, 1.6);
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
  //    W Architects: Exact curved boomerang OSM polygon, 3 storeys (~13.5m),
  //    floor-to-ceiling tinted glass, aluminum mullions, white slab bands,
  //    timber soffits, cantilevered white fascia, iconic lush green roof,
  //    and curved ERC steps hugging ONLY the real SE concave curve!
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
      const levels = 3;
      const floorH = 4.35;
      const roofY = datumY + levels * floorH; // ~13.05m + 0.5m fascia = 13.55m

      // Deep slope-following foundation plinth on exact curved footprint
      addExtrudedPoly(root, poly, erc.holes, foundBottom, datumY, matPlinth, true, true);

      // 3-storey floor-to-ceiling tinted glass curtain wall extruded directly from b.poly
      addExtrudedPoly(root, poly, erc.holes, datumY, roofY, matWarmGlass, true, false);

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
        addExtrudedPoly(root, audPoly, nakAud.holes, foundBottom, datumY, matPlinth, true, true);
        addExtrudedPoly(root, audPoly, nakAud.holes, datumY, audRoofY, matWarmGlass, true, false);
        addPerimeterInstances(
          root,
          audPoly,
          3.2,
          new THREE.BoxGeometry(0.18, audRoofY - datumY - 0.3, 0.34),
          datumY + (audRoofY - datumY) * 0.5,
          0.16,
          matNeutralAlum
        );
        for (let f = 0; f < 3; f++) {
          const sy = datumY + f * 3.85;
          addPerimeterTrim(root, audPoly, sy, sy + 0.42, 0.55, 0.2, matWhiteFascia, true, true);
        }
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

      // Deep retaining concrete foundation on exact SRC OSM polygon
      addExtrudedPoly(root, poly, src.holes, foundBottom, datumY, matPlinth, true, true);

      // 3-storey glazed curtain wall core on exact 71-pt OSM footprint
      addExtrudedPoly(root, poly, src.holes, datumY, roofY, matWarmGlass, true, false);

      // Neutral aluminum mullions hugging SRC's curved perimeter
      addPerimeterInstances(
        root,
        poly,
        3.4,
        new THREE.BoxGeometry(0.18, roofY - datumY - 0.3, 0.35),
        datumY + (roofY - datumY) * 0.5,
        0.16,
        matNeutralAlum,
        { minEdgeLen: 2.2 }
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
        makePolygonCollider('utown-src-main', poly, foundBottom, roofY + 0.28, {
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
  //    Exact 55-pt OSM polygon, 3-4 storeys, crisp white modernist colonnade
  //    & cantilevered curved canopy framing Fine Food on east side of Town Green!
  // =========================================================================
  {
    const plaza = findById('r15314907_0') ?? findByLandmark('utown-plaza')[0];
    if (plaza) {
      replacedIds.add(plaza.id);
      const poly = cleanPoly(plaza.poly);
      const elev = sampleFootprintElevation(poly, plaza.cx, plaza.cz, terrain);
      const datumY = elev.midY + 0.2;
      const foundBottom = elev.minY - 6.0;
      const colH = 4.6; // Ground modernist colonnade height
      const upperFloors = 3;
      const flH = 3.55;
      const roofY = datumY + colH + upperFloors * flH; // ~15.25m

      // Deep foundation plinth
      addExtrudedPoly(root, poly, plaza.holes, foundBottom, datumY, matPlinth, true, true);

      // Recessed warm glowing Fine Food & retail ground level + modernist perimeter colonnade
      addExtrudedPoly(root, poly, plaza.holes, datumY, datumY + colH, matPlazaGlass, true, false);
      addPerimeterInstances(
        root,
        poly,
        5.4,
        new THREE.CylinderGeometry(0.32, 0.36, colH, 10),
        datumY + colH * 0.5,
        0.52,
        matWhiteFascia,
        { minEdgeLen: 4.0, castShadow: true }
      );
      // Warm soffit light tucked under the colonnade overhang
      addPerimeterTrim(root, poly, datumY + colH - 0.14, datumY + colH, 0.72, 0.15, matSoffitLight, false, false);

      // Upper 3 storeys extruded directly from exact OSM polygon
      addExtrudedPoly(root, poly, plaza.holes, datumY + colH, roofY, matPlazaGlass, true, false);
      addPerimeterInstances(
        root,
        poly,
        3.2,
        new THREE.BoxGeometry(0.18, roofY - (datumY + colH), 0.34),
        datumY + colH + (roofY - (datumY + colH)) * 0.5,
        0.16,
        matNeutralAlum,
        { minEdgeLen: 2.0 }
      );
      for (let f = 0; f <= upperFloors; f++) {
        const sy = datumY + colH + f * flH;
        const proj = f === 0 || f === upperFloors ? 1.15 : 0.62;
        addPerimeterTrim(root, poly, sy - 0.18, sy + 0.42, proj, 0.25, matWhiteFascia, true, true);
      }

      // Clean white roof deck & parapet fascia
      addExtrudedPoly(root, poly, plaza.holes, roofY - 0.08, roofY + 0.16, matConcrete, false, true);
      addPerimeterTrim(root, poly, roofY, roofY + 0.85, 1.25, 0.65, matWhiteFascia, true, true);

      // Crisp "TOWN PLAZA · FINE FOOD" sign flush on Town Green-facing facade
      const plazaTex = createSignTexture('TOWN PLAZA', 'FINE FOOD · AUDITORIUM · COMMONS', {
        bg: '#0f2540',
        fg: '#ffffff',
        accent: '#ef7c00',
        accentSide: 'left',
      });
      const plazaSignMat = new THREE.MeshStandardMaterial({
        map: plazaTex,
        roughness: 0.3,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: plazaTex,
        emissiveIntensity: 0.14,
      });
      glowTargets.push({ material: plazaSignMat, dayEmissive: 0.1, nightEmissive: 0.9 });
      const plazaMount = findEdgeFacingPoint(poly, townGreenX, townGreenZ, 8);
      mountFacadeSign(root, plazaMount, datumY + colH + 1.35, 14.5, 2.2, 1.32, plazaSignMat);

      colliders.push(
        makePolygonCollider('utown-town-plaza', poly, foundBottom, roofY + 0.35, {
          isRoof: true,
          isClimbable: true,
        })
      );
    }
  }

  // =========================================================================
  // 4. CREATE TOWER (16 storeys, 64m) & RESEARCH WING — utown-create
  //    DP Architects + Perkins+Will: Exact OSM polygon w125842215 + w420847275,
  //    sleek blue-silver steel & glass curtain wall, triple-storey recessed
  //    vertical sky terraces filled with lush living green walls every 4 floors,
  //    clean rooftop MEP crown & pulsing red aviation beacons!
  // =========================================================================
  {
    const towerB = findById('w125842215') ?? findByLandmark('utown-create').find((b) => b.height >= 40);
    const wingB = findById('w420847275') ?? findByLandmark('utown-create').find((b) => b.id !== towerB?.id);

    if (towerB) {
      replacedIds.add(towerB.id);
      const poly = cleanPoly(towerB.poly);
      const obb = computeBuildingOBB(towerB, terrain, townGreenX, townGreenZ);
      const datumY = obb.midY + 0.3;
      const foundBottom = obb.minY - 6.0;
      const levels = 16;
      const floorH = 4.0;
      const towerTopY = datumY + levels * floorH; // exact 64m!

      // Deep foundation plinth
      addExtrudedPoly(root, poly, towerB.holes, foundBottom, datumY, matPlinth, true, true);

      // Sleek 16-storey blue-silver curtain wall tower extruded directly from exact OSM polygon
      addExtrudedPoly(root, poly, towerB.holes, datumY, towerTopY, matCreateGlass, true, false);

      // Subtle warm glowing lab bands alternating up the tower
      for (let f = 0; f < levels; f++) {
        const fy = datumY + f * floorH;
        // Crisp horizontal silver floor spandrel bands on every floor
        addPerimeterTrim(root, poly, fy - 0.14, fy + 0.42, 0.55, 0.22, matNeutralAlum, false, true);

        // Warm lit lab bands on selected non-terrace levels
        if (f % 4 === 1) {
          addPerimeterTrim(root, poly, fy + 0.48, fy + floorH - 0.22, 0.08, 0.04, matCreateWarmGlass, false, false);
        }
      }

      // Dense vertical brushed-aluminum sun-shading fins hugging exact CREATE Tower perimeter
      addPerimeterInstances(
        root,
        poly,
        2.8,
        new THREE.BoxGeometry(0.18, levels * floorH - 0.5, 0.58),
        datumY + (levels * floorH) * 0.5,
        0.28,
        matNeutralAlum,
        { minEdgeLen: 2.2 }
      );

      // ICONIC TRIPLE-STOREY RECESSED VERTICAL SKY TERRACES WITH LIVING GREEN WALLS (every 4 floors!)
      // Floors 4..6, 8..10, 12..14 — signature CREATE vertical sky-garden cutouts facing Town Green!
      const terraceStarts = [3, 7, 11];
      const sign = signedAreaXZ(poly) >= 0 ? 1 : -1;
      for (const fStart of terraceStarts) {
        const ty0 = datumY + fStart * floorH + 0.35;
        const ty1 = datumY + (fStart + 3) * floorH - 0.2;
        const tH = ty1 - ty0;

        for (let i = 0; i < poly.length; i++) {
          const [x1, z1] = poly[i];
          const [x2, z2] = poly[(i + 1) % poly.length];
          const dx = x2 - x1;
          const dz = z2 - z1;
          const len = Math.hypot(dx, dz);
          if (len < 7.5) continue;

          const nx = (sign * dz) / len;
          const nz = (-sign * dx) / len;
          const mx = (x1 + x2) * 0.5;
          const mz = (z1 + z2) * 0.5;

          // Place triple-storey sky gardens along primary long facades (especially facing Town Green / NW / SE)
          const toTgX = townGreenX - mx;
          const toTgZ = townGreenZ - mz;
          const facing = Math.abs((nx * toTgX + nz * toTgZ) / Math.max(1, Math.hypot(toTgX, toTgZ)));
          if (facing < 0.45) continue;

          const bayW = Math.min(len * 0.52, 14.5);
          const rotY = Math.atan2(nx, nz);
          const tg = new THREE.Group();
          tg.position.set(mx + nx * 0.48, ty0, mz + nz * 0.48);
          tg.rotation.y = rotY;
          root.add(tg);

          // Dark architectural portal frame outlining the triple-height sky terrace void
          addBox(tg, bayW + 0.7, 0.45, 1.35, 0, 0.2, 0.15, matWhiteFascia, false, true);
          addBox(tg, bayW + 0.7, 0.45, 1.35, 0, tH - 0.2, 0.15, matWhiteFascia, false, true);
          addBox(tg, 0.5, tH, 1.25, -bayW * 0.5, tH * 0.5, 0.12, matDarkSteel, false, false);
          addBox(tg, 0.5, tH, 1.25, bayW * 0.5, tH * 0.5, 0.12, matDarkSteel, false, false);

          // Lush living vertical green wall filling the triple-height recess
          addBox(tg, bayW - 0.7, tH - 0.85, 0.55, 0, tH * 0.5, -0.05, matLivingWall, false, true);
          // Terraced planter troughs & warm timber deck soffit inside the sky garden
          addBox(tg, bayW - 0.6, 0.72, 1.1, 0, 0.78, 0.25, matGreenRoof, false, true);
          addBox(tg, bayW - 0.8, 0.14, 0.55, 0, tH - 0.48, 0.35, matSoffitLight, false, false);
        }
      }

      // Clean architectural rooftop crown (matching sat_utown_z18.jpg — crisp white frame + MEP screens!)
      addExtrudedPoly(root, poly, towerB.holes, towerTopY - 0.08, towerTopY + 0.25, matConcrete, false, true);
      addPerimeterTrim(root, poly, towerTopY, towerTopY + 2.4, 0.75, 0.75, matWhiteFascia, true, true);

      // Recessed rooftop MEP screen enclosure centered cleanly inside polygon
      const mepG = new THREE.Group();
      mepG.position.set(obb.cx, towerTopY + 0.25, obb.cz);
      mepG.rotation.y = obb.rotY;
      root.add(mepG);
      const mepL = Math.min(obb.length * 0.45, 22);
      const mepW = Math.min(obb.width * 0.32, 12);
      addBox(mepG, mepL, 3.2, mepW, 0, 1.6, 0, matDarkSteel, true, true);
      addBox(mepG, mepL + 0.5, 0.35, mepW + 0.5, 0, 3.3, 0, matNeutralAlum, false, true);

      // Twin sleek lightning spires + pulsing red aviation beacons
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
        pulseSpeed: 3.0,
        pulsePhase: 0,
        pulseMin: 0.15,
      });
      for (const sx of [-mepL * 0.42, mepL * 0.42]) {
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.26, 7.5, 8), matNeutralAlum);
        spire.position.set(sx, 6.9, 0);
        mepG.add(spire);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.48, 10, 8), beaconMat);
        beacon.position.set(sx, 10.8, 0);
        mepG.add(beacon);
      }

      // Crisp "CREATE · NUS" facade sign high on the Town Green-facing elevation
      const createTex = createSignTexture('CREATE', 'CAMPUS FOR RESEARCH EXCELLENCE · NUS', {
        bg: '#0c2340',
        fg: '#ffffff',
        accent: '#00b4db',
        accentSide: 'bottom',
      });
      const createSignMat = new THREE.MeshStandardMaterial({
        map: createTex,
        roughness: 0.28,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: createTex,
        emissiveIntensity: 0.18,
      });
      glowTargets.push({ material: createSignMat, dayEmissive: 0.12, nightEmissive: 1.0 });
      const createMount = findEdgeFacingPoint(poly, townGreenX, townGreenZ, 10);
      mountFacadeSign(root, createMount, towerTopY - 2.2, 16, 2.8, 0.85, createSignMat);

      colliders.push(
        makePolygonCollider('utown-create-tower', poly, foundBottom, towerTopY + 0.4, {
          isRoof: true,
          isClimbable: true,
        })
      );
    }

    // Adjacent 4-storey CREATE research bar wing (w420847275) with lush green roof garden terraces
    if (wingB) {
      replacedIds.add(wingB.id);
      const poly = cleanPoly(wingB.poly);
      const elev = sampleFootprintElevation(poly, wingB.cx, wingB.cz, terrain);
      const datumY = elev.midY + 0.2;
      const foundBottom = elev.minY - 6.0;
      const levels = 4;
      const flH = 3.9;
      const roofY = datumY + levels * flH; // ~15.6m

      addExtrudedPoly(root, poly, wingB.holes, foundBottom, datumY, matPlinth, true, true);
      addExtrudedPoly(root, poly, wingB.holes, datumY, roofY, matCreateGlass, true, false);
      addPerimeterInstances(
        root,
        poly,
        3.2,
        new THREE.BoxGeometry(0.18, roofY - datumY - 0.3, 0.36),
        datumY + (roofY - datumY) * 0.5,
        0.18,
        matNeutralAlum,
        { minEdgeLen: 2.2 }
      );
      for (let f = 0; f < levels; f++) {
        const sy = datumY + f * flH;
        addPerimeterTrim(root, poly, sy, sy + 0.44, 0.58, 0.22, matWhiteFascia, false, true);
      }

      // Lush green roof garden terraces framed by crisp white parapet
      addExtrudedPoly(root, poly, wingB.holes, roofY - 0.06, roofY + 0.18, matGreenRoof, false, true);
      addPerimeterTrim(root, poly, roofY - 0.15, roofY + 0.72, 0.85, 0.65, matWhiteFascia, true, true);

      colliders.push(
        makePolygonCollider('utown-create-wing', poly, foundBottom, roofY + 0.28, {
          isRoof: true,
          isClimbable: true,
        })
      );
    }
  }

  // =========================================================================
  // 5. UTOWN MONUMENT SIGN (Clean Corner Verge — Town Green 100% Open!)
  //    NO fake reflection pool, NO gray slab blocking walkways!
  //    Sleek low-profile architectural stone-and-navy sign placed cleanly on
  //    the corner verge near College Ave West / Town Green entrance (-418, -982).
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

    const monBottom = monGroundY - 3.5;
    const baseTop = monGroundY + 0.45;
    // Low-profile architectural granite plinth
    addBox(monG, 8.6, baseTop - monBottom, 1.65, 0, (baseTop + monBottom) * 0.5, 0, matPlinth, true, true);
    // Subtle NUS orange vertical accent fin
    addBox(monG, 0.65, 2.35, 0.72, -3.55, baseTop + 1.15, 0, matNusOrange, true, true);
    // Low-profile NUS navy stone monument wall
    addBox(monG, 7.1, 1.95, 0.62, 0.35, baseTop + 0.98, 0, matNusBlue, true, true);

    const monTex = createSignTexture('NUS · UNIVERSITY TOWN', 'LEARN · LIVE · PLAY', {
      bg: '#003d7c',
      fg: '#ffffff',
      accent: '#ef7c00',
      accentSide: 'bottom',
      width: 1024,
      height: 256,
      titleSize: 74,
    });
    const monSignMat = new THREE.MeshStandardMaterial({
      map: monTex,
      roughness: 0.28,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: monTex,
      emissiveIntensity: 0.16,
    });
    glowTargets.push({ material: monSignMat, dayEmissive: 0.1, nightEmissive: 0.95 });

    const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(6.9, 1.78), monSignMat);
    frontFace.position.set(0.35, baseTop + 0.98, 0.33);
    monG.add(frontFace);
    const backFace = new THREE.Mesh(new THREE.PlaneGeometry(6.9, 1.78), monSignMat);
    backFace.position.set(0.35, baseTop + 0.98, -0.33);
    backFace.rotation.y = Math.PI;
    monG.add(backFace);

    // Subtle ground uplight bar
    addBox(monG, 6.4, 0.08, 0.22, 0.35, baseTop + 0.04, 0.62, matSoffitLight, false, false);

    colliders.push(
      makeRotatedBoxCollider(
        'utown-monument-sign',
        monX,
        monZ,
        monRot,
        0,
        0,
        8.6,
        1.65,
        monBottom,
        baseTop + 2.35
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
