import * as THREE from 'three';
import { planBridgeDecks, type BridgePlan } from './bridges';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  ESC_HALF_W,
  ESC_LANDING,
  planEscalators,
  planStairFlights,
  planStairRails,
  type Escalator,
  type StairFlight,
  type StairTread,
} from './stairs';
import type {
  ColliderBox,
  LanduseDef,
  LanduseKind,
  RoadDef,
  RoadKind,
  TerrainQuery,
  WorldData,
} from '../types';
import { splitInstanced, splitMesh } from './batching';

interface IndexedCollider {
  box: ColliderBox;
  stamp: number;
}

const HASH_CELL = 40;
const TERRAIN_SEGS = 192; // 192 x 192 smooth Kent Ridge elevation mesh
const LANDUSE_SUBDIV_M = 10.0;
const LANDUSE_MAX_SUBDIV_DEPTH = 14;
const ROAD_SUBDIV_M = 6.0;
/** draped layers and the base mesh are refined to this inside ground patches */
const PATCH_SUBDIV_M = 1.2;
/** sub-grid step under 'grade' ground patches (cuttings: smooth, wide) */
const PATCH_GRADE_SUBDIV_M = 2.0;
const PATCH_MAX_SUBDIV_DEPTH = 26;

// ------------------------------------------------------------------ terrain cuts
// Level floors dug into the slope (e.g. Central Library Level 1) hide the draped ground layers
// above their floor inside their polygon: the base mesh (~11.6 m cells) can't follow a cut.
const MAX_CUTS = 11;
const MAX_CUT_VERTS = 112;
const cutUniforms = {
  uNusCutVerts: { value: Array.from({ length: MAX_CUT_VERTS }, () => new THREE.Vector2()) },
  uNusCutInfo: { value: Array.from({ length: MAX_CUTS }, () => new THREE.Vector4()) },
  uNusCutBox: { value: Array.from({ length: MAX_CUTS }, () => new THREE.Vector4(1, 1, -1, -1)) },
  uNusCutCount: { value: 0 },
};
let cutVertsUsed = 0;

const GLSL_TERRAIN_CUT = `
#define NUS_MAX_CUTS ${MAX_CUTS}
#define NUS_MAX_CUT_VERTS ${MAX_CUT_VERTS}
uniform vec2 uNusCutVerts[NUS_MAX_CUT_VERTS];
uniform vec4 uNusCutInfo[NUS_MAX_CUTS];
uniform vec4 uNusCutBox[NUS_MAX_CUTS];
uniform int uNusCutCount;
bool nusTerrainCut(vec3 wp) {
  for (int c = 0; c < NUS_MAX_CUTS; c++) {
    if (c >= uNusCutCount) break;
    vec4 bx = uNusCutBox[c];
    if (wp.x < bx.x || wp.x > bx.z || wp.z < bx.y || wp.z > bx.w) continue;
    vec4 inf = uNusCutInfo[c];
    if (wp.y < inf.z) continue;
    int s = int(inf.x);
    int n = int(inf.y);
    bool inside = false;
    for (int k = 0; k < NUS_MAX_CUT_VERTS; k++) {
      if (k >= n) break;
      vec2 a = uNusCutVerts[s + k];
      vec2 b = uNusCutVerts[s + (k + 1 < n ? k + 1 : 0)];
      if ((a.y > wp.z) != (b.y > wp.z) && wp.x < (b.x - a.x) * (wp.z - a.y) / (b.y - a.y) + a.x) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}
`;

/** Adds the terrain-cut discard to a draped layer's shader (call last in onBeforeCompile). */
function applyTerrainCut(shader: THREE.WebGLProgramParametersWithUniforms, worldPosVarying: string): void {
  Object.assign(shader.uniforms, cutUniforms);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${GLSL_TERRAIN_CUT}`)
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (nusTerrainCut(${worldPosVarying})) discard;`);
}

const STAIR_CELL = 8;
const PATCH_CELL = 32;

/** A ground patch resolved for height lookups (see GroundPatchDef). */
interface GroundPatch {
  ax: number;
  az: number;
  /** unit direction low -> high end */
  ux: number;
  uz: number;
  len: number;
  /** height change at the low / high end */
  dA: number;
  dB: number;
  plateau: number;
  falloff: number;
  side: number;
  sideFalloff: number;
  /** 'grade' patch: target heights at a / b; lowers the ground to that straight grade */
  grade?: { tA: number; tB: number };
  /** 'grade' patch along a polyline (a road ramp): the grade runs by arc length, c = distance to it */
  path?: { pts: [number, number][]; cum: number[] };
  /** 'grade' patch also raises the ground up to the grade (an embankment) */
  fill?: boolean;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** 1 inside, smooth 0 at t >= 1 (zero slope at both ends) */
function fallOff(t: number): number {
  if (t <= 0) return 1;
  if (t >= 1) return 0;
  return 1 - t * t * (3 - 2 * t);
}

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

/**
 * Insert a vertex 0.08 m either side of each distance along the polyline, so a per-vertex 0/1 flag that changes
 * there switches within 0.16 m instead of fading across a whole 6 m ribbon segment.
 */
function insertFlagBreaks(pts: [number, number][], ds: number[]): [number, number][] {
  if (ds.length === 0 || pts.length < 2) return pts;
  const want: number[] = [];
  for (const d of ds) want.push(d - 0.08, d + 0.08);
  want.sort((a, b) => a - b);
  const out: [number, number][] = [pts[0]];
  let acc = 0;
  let k = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1];
    const [bx, bz] = pts[i];
    const len = Math.hypot(bx - ax, bz - az);
    while (k < want.length && want[k] < acc + len) {
      const t = (want[k] - acc) / len;
      // skip points too close to a vertex (subdividePolyline drops segments < 0.05 m)
      if (want[k] - acc > 0.06 && acc + len - want[k] > 0.06) out.push([ax + (bx - ax) * t, az + (bz - az) * t]);
      k++;
    }
    out.push(pts[i]);
    acc += len;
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

/** Deduplicate consecutive ring vertices and remove closing duplicate */
function cleanPolygonRing(ring: [number, number][]): THREE.Vector2[] {
  const out: THREE.Vector2[] = [];
  for (let i = 0; i < ring.length; i++) {
    const pt = ring[i];
    if (
      out.length > 0 &&
      Math.hypot(pt[0] - out[out.length - 1].x, pt[1] - out[out.length - 1].y) < 0.05
    ) {
      continue;
    }
    out.push(new THREE.Vector2(pt[0], pt[1]));
  }
  if (out.length >= 3 && out[0].distanceTo(out[out.length - 1]) < 0.05) {
    out.pop();
  }
  return out;
}

function polygonAreaAbs(pts: [number, number][]): number {
  let area = 0;
  const n = pts.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    area += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  }
  return Math.abs(area) * 0.5;
}

interface PolyOBB {
  axisX: number;
  axisZ: number;
  perpX: number;
  perpZ: number;
  minU: number;
  minV: number;
  spanU: number;
  spanV: number;
}

/**
 * Compute an oriented bounding box aligned with the polygon's longest edge
 * so courts, pitches, and parking bays inherit crisp local meter coordinates.
 */
function computePolyOBB(contour: THREE.Vector2[]): PolyOBB {
  let bestLenSq = 0;
  let axisX = 1;
  let axisZ = 0;
  const n = contour.length;

  for (let i = 0; i < n; i++) {
    const a = contour[i];
    const b = contour[(i + 1) % n];
    const dx = b.x - a.x;
    const dz = b.y - a.y;
    const lenSq = dx * dx + dz * dz;
    if (lenSq > bestLenSq) {
      bestLenSq = lenSq;
      const len = Math.sqrt(lenSq);
      axisX = dx / len;
      axisZ = dz / len;
    }
  }

  const perpX = -axisZ;
  const perpZ = axisX;

  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;

  for (let i = 0; i < n; i++) {
    const px = contour[i].x;
    const pz = contour[i].y;
    const u = px * axisX + pz * axisZ;
    const v = px * perpX + pz * perpZ;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }

  return {
    axisX,
    axisZ,
    perpX,
    perpZ,
    minU,
    minV,
    spanU: Math.max(maxU - minU, 0.5),
    spanV: Math.max(maxV - minV, 0.5),
  };
}

type OpaqueLanduseLayerId =
  | 'forest'
  | 'grass'
  | 'plaza'
  | 'parking'
  | 'pitch'
  | 'track'
  | 'tennis'
  | 'basketball';

interface LanduseLayerSpec {
  id: OpaqueLanduseLayerId;
  kinds: LanduseKind[];
  yOff: number;
  renderOrder: number;
  polygonOffsetFactor: number;
  polygonOffsetUnits: number;
  roughness: number;
  metalness: number;
  autoPunchInnerPitches?: boolean;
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
  private readonly pads: { poly: [number, number][]; y: number; minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
  private readonly scratchColliders: IndexedCollider[] = [];
  /** OSM steps built as tread flights (src/engine/stairs.ts), indexed for ground lookups */
  readonly stairFlights: StairFlight[];
  readonly bridgePlan: BridgePlan;
  private readonly stairIds = new Set<string>();
  /**
   * Set while the footpath ribbons are draped: they follow the ground under stair flights instead of
   * climbing onto the treads (a path that runs past or under a flight lifted to a footbridge deck
   * would otherwise spike up to the deck height; the tread mesh covers the ribbon where they meet).
   */
  private drapeUnderStairs = false;
  /** outdoor OSM escalators (conveying steps), drawn as a model; their steps are ground too */
  readonly escalators: Escalator[];
  private readonly stairGrid = new Map<number, StairTread[]>();
  /** local ground shaping under steps flights (world.groundPatches) */
  private readonly patches: GroundPatch[] = [];
  /** patches by PATCH_CELL map cell: patchDelta runs hundreds of thousands of times while the campus is built */
  private readonly patchGrid = new Map<number, GroundPatch[]>();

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
    this.initGroundPatches();
    for (const p of this.patches) {
      for (let cx = Math.floor(p.minX / PATCH_CELL); cx <= Math.floor(p.maxX / PATCH_CELL); cx++) {
        for (let cz = Math.floor(p.minZ / PATCH_CELL); cz <= Math.floor(p.maxZ / PATCH_CELL); cz++) {
          const key = hashCellKey(cx, cz);
          const list = this.patchGrid.get(key);
          if (list) list.push(p);
          else this.patchGrid.set(key, [p]);
        }
      }
    }

    this.mesh = new THREE.Group();
    this.mesh.name = 'nus-terrain';

    // 1. 192x192 smooth Kent Ridge DTM base mesh with analytical tropical hillside GLSL shader
    const baseTerrainMesh = this.buildBaseTerrainMesh();
    this.mesh.add(splitMesh(baseTerrainMesh, 320));

    // 2. Wide 4.2km seamless equatorial horizon skirt
    this.skirtMesh = this.buildOuterSkirtMesh();
    this.mesh.add(this.skirtMesh);

    // 3. Crisp 3D vector OpenStreetMap landuse polygons (orders 1..5, respecting holes!)
    const landuseGroup = this.buildVectorLanduseGroup();
    this.mesh.add(landuseGroup);

    // 4. Translucent turquoise/teal shimmering water & swimming pools (order 6)
    const waterMesh = this.buildWaterPoolsMesh();
    if (waterMesh) this.mesh.add(waterMesh);

    // 4b. OSM steps with a real rise on the DTM become tread flights (drawn instead of a ribbon)
    // The 192-seg terrain mesh can sit a few dm above the bilinear DTM: plan on the higher one.
    // Footbridges over public roads are lifted to LTA's 5.4 m headroom (bridges.ts); steps
    // landing on a lifted deck climb to it.
    this.bridgePlan = planBridgeDecks(
      world,
      (x, z) => Math.max(this.getNaturalHeight(x, z), this.getMeshHeight(x, z)),
      (x, z) => Math.max(this.getDtmHeight(x, z), this.getRawMeshHeight(x, z))
    );
    this.stairFlights = planStairFlights(
      world,
      (x, z) => Math.max(this.getNaturalHeight(x, z), this.getMeshHeight(x, z)) + 0.05,
      (x, z) => Math.min(this.getNaturalHeight(x, z), this.getMeshHeight(x, z)),
      this.bridgePlan.stepTargets
    );
    this.escalators = planEscalators(world, (x, z) => Math.max(this.getNaturalHeight(x, z), this.getMeshHeight(x, z)) + 0.05);
    this.indexStairs();
    const escMesh = this.buildEscalatorMesh();
    if (escMesh) this.mesh.add(escMesh);
    const stairMesh = this.buildStairMesh();
    if (stairMesh) this.mesh.add(splitInstanced(stairMesh, 320));
    const railMesh = this.buildStairRailMesh();
    if (railMesh) this.mesh.add(railMesh);
    this.addColliders(this.stairParapetColliders());

    // 5. Razor-sharp 3D vector pedestrian footpaths, covered linkways, cycleways & steps (order 7)
    const pathsMesh = this.buildVectorPathsMesh();
    if (pathsMesh) this.mesh.add(pathsMesh);

    // 6. Razor-sharp 3D vector driveable asphalt roads with analytical markings (order 8)
    const roadsMesh = this.buildVectorRoadsMesh();
    if (roadsMesh) this.mesh.add(roadsMesh);
    const returnsMesh = this.buildKerbReturnsMesh();
    if (returnsMesh) this.mesh.add(returnsMesh);
  }

  addGroundPads(pads: { poly: [number, number][]; y: number }[]): void {
    for (const p of pads) {
      if (p.poly.length < 3) continue;
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const [x, z] of p.poly) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
      this.pads.push({ poly: p.poly, y: p.y, minX, maxX, minZ, maxZ });
    }
  }

  /**
   * Hide the terrain mesh and draped ground layers (landuse, paths, roads) above y inside
   * each polygon: for level floors cut into the slope. The caller covers the hole (floor slab,
   * walls) and should also register the floor as a ground pad.
   */
  addTerrainCuts(cuts: { poly: [number, number][]; y: number }[]): void {
    for (const c of cuts) {
      const n = c.poly.length;
      const ci = cutUniforms.uNusCutCount.value;
      if (n < 3 || ci >= MAX_CUTS || cutVertsUsed + n > MAX_CUT_VERTS) {
        console.warn('[terrain] terrain cut skipped (limit reached)');
        continue;
      }
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      c.poly.forEach(([x, z], k) => {
        cutUniforms.uNusCutVerts.value[cutVertsUsed + k].set(x, z);
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minZ = Math.min(minZ, z);
        maxZ = Math.max(maxZ, z);
      });
      cutUniforms.uNusCutInfo.value[ci].set(cutVertsUsed, n, c.y, 0);
      cutUniforms.uNusCutBox.value[ci].set(minX, minZ, maxX, maxZ);
      cutVertsUsed += n;
      cutUniforms.uNusCutCount.value = ci + 1;
    }
  }

  getGroundHeight(x: number, z: number): number {
    const pads = this.pads;
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ) continue;
      if (pointInPoly(x, z, p.poly)) return p.y;
    }
    if (this.stairGrid.size && !this.drapeUnderStairs) {
      const bucket = this.stairGrid.get(hashCellKey(Math.floor(x / STAIR_CELL), Math.floor(z / STAIR_CELL)));
      if (bucket) {
        for (let i = 0; i < bucket.length; i++) {
          const t = bucket[i];
          const rx = x - t.cx;
          const rz = z - t.cz;
          const a = rx * t.dx + rz * t.dz;
          if (a < -t.hl || a > t.hl) continue;
          const c = rx * t.dz - rz * t.dx;
          if (c < -t.hw || c > t.hw) continue;
          return t.y;
        }
      }
    }
    return this.getNaturalHeight(x, z);
  }

  private indexStairs(): void {
    for (const f of [...this.stairFlights, ...this.escalators]) {
      this.stairIds.add(f.id);
      for (const t of f.treads) {
        const ex = Math.abs(t.dx) * t.hl + Math.abs(t.dz) * t.hw;
        const ez = Math.abs(t.dz) * t.hl + Math.abs(t.dx) * t.hw;
        for (let cx = Math.floor((t.cx - ex) / STAIR_CELL); cx <= Math.floor((t.cx + ex) / STAIR_CELL); cx++) {
          for (let cz = Math.floor((t.cz - ez) / STAIR_CELL); cz <= Math.floor((t.cz + ez) / STAIR_CELL); cz++) {
            const key = hashCellKey(cx, cz);
            let b = this.stairGrid.get(key);
            if (!b) this.stairGrid.set(key, (b = []));
            b.push(t);
          }
        }
      }
    }
  }

  /** All stair treads as one instanced box mesh (granite-grey treads, alternating shade). */
  private buildStairMesh(): THREE.InstancedMesh | null {
    let n = 0;
    for (const f of this.stairFlights) n += f.treads.length;
    if (n === 0) return null;
    // Pulled forward past the draped ground layers (landuse/paths use offsets down to -8/-13),
    // whose 10 m subdivided triangles can sit a few cm above the treads' low ends.
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -9,
      polygonOffsetUnits: -16,
    });
    mat.customProgramCacheKey = () => 'nus-osm-stairs-v1';
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vStairWorld;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvStairWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vStairWorld;');
      applyTerrainCut(shader, 'vStairWorld');
    };
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, n);
    mesh.name = 'nus-osm-stairs';
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    const colA = new THREE.Color(0xc9c4b8);
    const colB = new THREE.Color(0xd6d1c6);
    let i = 0;
    for (const f of this.stairFlights) {
      for (const t of f.treads) {
        // local x runs along the way
        q.setFromAxisAngle(up, Math.atan2(-t.dz, t.dx));
        pos.set(t.cx, (t.y + t.yBot) / 2, t.cz);
        scl.set(t.hl * 2 + 0.01, t.y - t.yBot, t.hw * 2);
        m.compose(pos, q, scl);
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, t.k % 2 ? colA : colB);
        i++;
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    return mesh;
  }

  /**
   * Outdoor escalators as one opaque merged mesh (dark steps with yellow nosings, stainless
   * skirts and landing plates, grey cladding, black handrails) plus one glass balustrade mesh.
   * Generic NUS/LTA-style unit; geometry low confidence (OSM gives only the line).
   */
  private buildEscalatorMesh(): THREE.Group | null {
    if (!this.escalators.length) return null;
    const opaque: THREE.BufferGeometry[] = [];
    const glass: THREE.BufferGeometry[] = [];
    const col = new THREE.Color();
    const box = (
      list: THREE.BufferGeometry[],
      hex: number,
      cx: number,
      cy: number,
      cz: number,
      lu: number,
      h: number,
      wv: number,
      yaw: number,
      pitch: number
    ): void => {
      const g = new THREE.BoxGeometry(lu, h, wv);
      g.rotateZ(pitch);
      g.rotateY(yaw);
      g.translate(cx, cy, cz);
      col.setHex(hex);
      const n = g.attributes.position.count;
      const c = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        c[i * 3] = col.r;
        c[i * 3 + 1] = col.g;
        c[i * 3 + 2] = col.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      g.deleteAttribute('uv');
      list.push(g);
    };
    const STEEL = 0xb9bec3;
    const CLAD = 0x8b9096;
    const RUBBER = 0x17181a;
    for (const e of this.escalators) {
      this.stairIds.add(e.id);
      const len = Math.hypot(e.bx - e.ax, e.bz - e.az);
      const dx = (e.bx - e.ax) / len;
      const dz = (e.bz - e.az) / len;
      const yaw = Math.atan2(-dz, dx);
      const at = (s: number, v: number): [number, number] => [e.ax + dx * s - dz * v, e.az + dz * s + dx * v];
      // steps and landing plates
      const last = e.treads.length - 1;
      e.treads.forEach((t, i) => {
        const land = i === 0 || i === last;
        box(opaque, land ? STEEL : 0x3b3e43, t.cx, t.y - 0.15, t.cz, t.hl * 2 + 0.005, 0.3, ESC_HALF_W * 2, yaw, 0);
        if (!land) {
          // yellow demarcation along the step nosing (the edge facing down the incline)
          const s = (t.cx - e.ax) * dx + (t.cz - e.az) * dz + (e.ay > e.by ? t.hl : -t.hl) - (e.ay > e.by ? 0.03 : -0.03);
          const [nx, nz] = at(s, 0);
          box(opaque, 0xe8c21c, nx, t.y + 0.003, nz, 0.06, 0.012, ESC_HALF_W * 2 - 0.02, yaw, 0);
        }
      });
      // three straight segments: landing, incline, landing
      const run = len - ESC_LANDING * 2;
      const segs: [number, number, number, number][] = [
        [0, ESC_LANDING, e.ay, e.ay],
        [ESC_LANDING, len - ESC_LANDING, e.ay, e.by],
        [len - ESC_LANDING, len, e.by, e.by],
      ];
      const yBase = Math.min(e.ay, e.by) - 0.6;
      for (const [s0, s1, y0, y1] of segs) {
        const l = s1 - s0;
        const pitch = Math.atan2(y1 - y0, l);
        const sl = Math.hypot(l, y1 - y0) + (s1 - s0 === run ? 0.02 : 0);
        const ym = (y0 + y1) / 2;
        for (const side of [-1, 1]) {
          const v = side * ESC_HALF_W;
          let [x, z] = at((s0 + s1) / 2, v + side * 0.06);
          box(opaque, STEEL, x, ym + 0.06, z, sl, 0.24, 0.12, yaw, pitch); // skirt
          [x, z] = at((s0 + s1) / 2, v + side * 0.17);
          // cladding down into the ground (deck - 0.9 at the low end)
          box(opaque, CLAD, x, ym - 0.35, z, sl, 1.1, 0.1, yaw, pitch);
          [x, z] = at((s0 + s1) / 2, v + side * 0.16);
          box(glass, 0xffffff, x, ym + 0.58, z, sl, 0.8, 0.02, yaw, pitch); // balustrade glass
          box(opaque, RUBBER, x, ym + 1.0, z, sl, 0.06, 0.09, yaw, pitch); // handrail
          box(opaque, STEEL, x, ym + 0.96, z, sl, 0.03, 0.05, yaw, pitch); // handrail guide
        }
      }
      // newel ends: the handrail turns down at each end into a stainless end cap
      for (const [s, y, o] of [
        [0, e.ay, -1],
        [len, e.by, 1],
      ] as [number, number, number][]) {
        for (const side of [-1, 1]) {
          const [x, z] = at(s + o * 0.05, side * (ESC_HALF_W + 0.16));
          box(opaque, RUBBER, x, y + 0.55, z, 0.1, 0.95, 0.09, yaw, 0);
        }
        // comb plate / floor plate continuing onto the ground
        const [x, z] = at(s + o * 0.4, 0);
        box(opaque, STEEL, x, y - 0.02, z, 0.8, 0.06, ESC_HALF_W * 2 + 0.4, yaw, 0);
      }
      // plinth under the landings so nothing floats where the ground falls away across the unit
      const [px, pz] = at(len / 2, 0);
      box(opaque, CLAD, px, yBase + 0.2, pz, len, 0.4, ESC_HALF_W * 2 + 0.44, yaw, 0);
    }
    const group = new THREE.Group();
    group.name = 'nus-osm-escalators';
    const om = new THREE.Mesh(
      mergeGeometries(opaque, false),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.45 })
    );
    om.castShadow = true;
    om.receiveShadow = true;
    const gm = new THREE.Mesh(
      mergeGeometries(glass, false),
      new THREE.MeshStandardMaterial({ color: 0xcfe6e8, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false })
    );
    gm.renderOrder = 9;
    group.add(om, gm);
    for (const g of [...opaque, ...glass]) g.dispose();
    return group;
  }

  /**
   * Thin colliders under the handrails of switchback / dogleg flights (a stair core's legs and turn
   * landing stand metres above the ground with nothing else to stop a walk off the side). One strip
   * per rail piece, from just below its lower tread to the rail top.
   */
  private stairParapetColliders(): ColliderBox[] {
    const out: ColliderBox[] = [];
    const T = 0.04;
    for (const r of planStairRails(this.stairFlights).rails) {
      if (!r.wall) continue;
      const dx = r.bx - r.ax;
      const dz = r.bz - r.az;
      const l = Math.hypot(dx, dz);
      if (l < 0.05) continue;
      const nx = (-dz / l) * T;
      const nz = (dx / l) * T;
      const ex = (dx / l) * T;
      const ez = (dz / l) * T;
      const poly: [number, number][] = [
        [r.ax - ex + nx, r.az - ez + nz],
        [r.bx + ex + nx, r.bz + ez + nz],
        [r.bx + ex - nx, r.bz + ez - nz],
        [r.ax - ex - nx, r.az - ez - nz],
      ];
      out.push({
        id: 'stair-parapet',
        minX: Math.min(...poly.map((p) => p[0])),
        maxX: Math.max(...poly.map((p) => p[0])),
        minY: Math.min(r.ay, r.by) - 1.2,
        maxY: Math.max(r.ay, r.by),
        minZ: Math.min(...poly.map((p) => p[1])),
        maxZ: Math.max(...poly.map((p) => p[1])),
        poly,
      });
    }
    return out;
  }

  /** Handrails (rails + posts) of the stair flights: two instanced meshes, galvanised grey. */
  private buildStairRailMesh(): THREE.Group | null {
    const { rails, posts } = planStairRails(this.stairFlights);
    if (rails.length === 0) return null;
    const mat = new THREE.MeshStandardMaterial({ color: 0x9da3a8, roughness: 0.45, metalness: 0.6 });
    mat.customProgramCacheKey = () => 'nus-osm-stair-rails-v1';
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vStairWorld;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvStairWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vStairWorld;');
      applyTerrainCut(shader, 'vStairWorld');
    };
    const group = new THREE.Group();
    group.name = 'nus-osm-stair-rails';
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const xAxis = new THREE.Vector3(1, 0, 0);
    const railMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 6).rotateZ(Math.PI / 2), mat, rails.length);
    rails.forEach((r, i) => {
      dir.set(r.bx - r.ax, r.by - r.ay, r.bz - r.az);
      const len = dir.length();
      q.setFromUnitVectors(xAxis, dir.normalize());
      pos.set((r.ax + r.bx) / 2, (r.ay + r.by) / 2, (r.az + r.bz) / 2);
      scl.set(len + 0.02, 1, 1);
      m.compose(pos, q, scl);
      railMesh.setMatrixAt(i, m);
    });
    const postMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 6), mat, posts.length);
    q.identity();
    posts.forEach((p, i) => {
      pos.set(p.x, (p.y0 + p.y1) / 2, p.z);
      scl.set(1, p.y1 - p.y0, 1);
      m.compose(pos, q, scl);
      postMesh.setMatrixAt(i, m);
    });
    for (const im of [railMesh, postMesh]) {
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = true;
      group.add(splitInstanced(im));
    }
    return group;
  }

  /**
   * Height of the rendered base-terrain mesh (the 192x192 grid linearly interpolates DTM
   * samples, so on curved slopes it can sit a few dm above the bilinear DTM). Ignores pads.
   */
  getMeshHeight(x: number, z: number): number {
    const raw = this.getRawMeshHeight(x, z);
    return raw + this.patchDelta(x, z, raw);
  }

  /** the base mesh linear interpolation of the unshaped DTM */
  private getRawMeshHeight(x: number, z: number): number {
    const { bounds } = this.world;
    const segs = TERRAIN_SEGS;
    const fx = clamp((x - bounds.minX) / (bounds.maxX - bounds.minX), 0, 1) * segs;
    const fz = clamp((z - bounds.minZ) / (bounds.maxZ - bounds.minZ), 0, 1) * segs;
    const c0 = Math.min(Math.floor(fx), segs - 1);
    const r0 = Math.min(Math.floor(fz), segs - 1);
    const tx = fx - c0;
    const tz = fz - r0;
    const vx = (c: number): number => bounds.minX + (c / segs) * (bounds.maxX - bounds.minX);
    const vz = (r: number): number => bounds.minZ + (r / segs) * (bounds.maxZ - bounds.minZ);
    const h01 = this.getDtmHeight(vx(c0), vz(r0 + 1));
    const h10 = this.getDtmHeight(vx(c0 + 1), vz(r0));
    // Triangles (i00, i01, i10) and (i10, i01, i11), split along the i10-i01 diagonal
    if (tx + tz <= 1) {
      const h00 = this.getDtmHeight(vx(c0), vz(r0));
      return h00 + (h10 - h00) * tx + (h01 - h00) * tz;
    }
    const h11 = this.getDtmHeight(vx(c0 + 1), vz(r0 + 1));
    return h11 + (h01 - h11) * (1 - tx) + (h10 - h11) * (1 - tz);
  }

  private getNaturalHeight(x: number, z: number): number {
    return this.getDtmHeight(x, z) + this.patchDelta(x, z);
  }

  private initGroundPatches(): void {
    for (const p of this.world.groundPatches ?? []) {
      const [ax, az] = p.a;
      const [bx, bz] = p.b;
      const isGrade = p.mode === 'grade';
      if (isGrade && p.path && p.path.length >= 2) {
        // polyline grade (a road ramp): straight grade by arc length between the DTM at its ends
        const pts = p.path;
        const cum = [0];
        for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
        const reach = Math.max(p.plateau + p.falloff, p.side + p.sideFalloff);
        const xs = pts.map((q) => q[0]);
        const zs = pts.map((q) => q[1]);
        const h0 = this.getDtmHeight(pts[0][0], pts[0][1]);
        const h1 = this.getDtmHeight(pts[pts.length - 1][0], pts[pts.length - 1][1]);
        this.patches.push({
          ax: pts[0][0],
          az: pts[0][1],
          ux: 1,
          uz: 0,
          len: cum[cum.length - 1],
          dA: 0,
          dB: 0,
          plateau: p.plateau,
          falloff: Math.max(0.5, p.falloff),
          side: p.side,
          sideFalloff: Math.max(0.5, p.sideFalloff),
          grade: { tA: p.tA ?? h0, tB: p.tB ?? h1 },
          path: { pts, cum },
          fill: !!p.fill,
          minX: Math.min(...xs) - reach,
          maxX: Math.max(...xs) + reach,
          minZ: Math.min(...zs) - reach,
          maxZ: Math.max(...zs) + reach,
        });
        continue;
      }
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.5 || (!isGrade && !(p.rise > 0))) continue;
      const hA = this.getDtmHeight(ax, az);
      const hB = this.getDtmHeight(bx, bz);
      let tA: number;
      if (isGrade) tA = hA;
      else if (p.anchor === 'low') tA = hA;
      else if (p.anchor === 'high') tA = hB - p.rise;
      else tA = (hA + hB) / 2 - p.rise / 2;
      const reachU = p.plateau + p.falloff;
      const reachN = p.side + p.sideFalloff;
      const ux = (bx - ax) / len;
      const uz = (bz - az) / len;
      // AABB of the oriented box [-reachU, len + reachU] x [-reachN, reachN]
      const ex = Math.abs(ux) * (len / 2 + reachU) + Math.abs(uz) * reachN;
      const ez = Math.abs(uz) * (len / 2 + reachU) + Math.abs(ux) * reachN;
      const mx = (ax + bx) / 2;
      const mz = (az + bz) / 2;
      this.patches.push({
        ax,
        az,
        ux,
        uz,
        len,
        dA: tA - hA,
        dB: tA + p.rise - hB,
        plateau: p.plateau,
        falloff: Math.max(0.5, p.falloff),
        side: p.side,
        sideFalloff: Math.max(0.5, p.sideFalloff),
        grade: isGrade ? { tA: hA, tB: hB } : undefined,
        minX: mx - ex,
        maxX: mx + ex,
        minZ: mz - ez,
        maxZ: mz + ez,
      });
    }
  }

  /** Height change from the ground patches at (x, z) (0 outside them). */
  /**
   * Height change from ground patches at (x, z). base = the unshaped surface the delta is added to
   * (the bilinear DTM by default, the base-mesh height for the fine mesh); only 'grade' patches use it.
   */
  private patchDelta(x: number, z: number, base?: number): number {
    const ps = this.patchGrid.get(hashCellKey(Math.floor(x / PATCH_CELL), Math.floor(z / PATCH_CELL)));
    if (!ps) return 0;
    let d = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ) continue;
      let s: number;
      let c: number;
      if (p.path) {
        // nearest point on the polyline; past either end s runs on along the end segment
        const { pts, cum } = p.path;
        const last = pts.length - 2;
        s = 0;
        c = Infinity;
        for (let j = 0; j <= last; j++) {
          const [qx, qz] = pts[j];
          const ex = pts[j + 1][0] - qx;
          const ez = pts[j + 1][1] - qz;
          const l = cum[j + 1] - cum[j] || 1;
          let t = ((x - qx) * ex + (z - qz) * ez) / (l * l);
          const tc = t < 0 ? 0 : t > 1 ? 1 : t;
          const dd = Math.hypot(x - qx - ex * tc, z - qz - ez * tc);
          if (dd < c) {
            if ((j > 0 || t > 0) && (j < last || t < 1)) t = tc;
            c = (j === 0 && t < 0) || (j === last && t > 1) ? Math.abs(((x - qx) * ez - (z - qz) * ex) / l) : dd;
            s = cum[j] + t * l;
          }
        }
      } else {
        const rx = x - p.ax;
        const rz = z - p.az;
        s = rx * p.ux + rz * p.uz;
        c = Math.abs(rx * p.uz - rz * p.ux);
      }
      const w = fallOff((c - p.side) / p.sideFalloff);
      if (w === 0) continue;
      if (p.grade) {
        // cutting: lower to the straight grade a -> b (fill: raise to it too), blending out past the ends
        const t = s <= 0 ? 0 : s >= p.len ? 1 : s / p.len;
        const target = p.grade.tA + (p.grade.tB - p.grade.tA) * t;
        const diff = target - (base ?? this.getDtmHeight(x, z));
        const cut = p.fill ? diff : Math.min(0, diff);
        if (cut === 0) continue;
        const endW = s < 0 ? fallOff((-s - p.plateau) / p.falloff) : s > p.len ? fallOff((s - p.len - p.plateau) / p.falloff) : 1;
        d += cut * endW * w;
        continue;
      }
      let along: number;
      if (s <= 0) along = p.dA * fallOff((-s - p.plateau) / p.falloff);
      else if (s >= p.len) along = p.dB * fallOff((s - p.len - p.plateau) / p.falloff);
      else along = p.dA + ((p.dB - p.dA) * s) / p.len;
      d += along * w;
    }
    return d;
  }

  /**
   * Refinement step for draped layers over the box: PATCH_SUBDIV_M where it overlaps a steps
   * patch, PATCH_GRADE_SUBDIV_M over a cutting only, Infinity elsewhere.
   */
  private patchStep(minX: number, minZ: number, maxX: number, maxZ: number): number {
    const ps = this.patches;
    let step = Infinity;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (maxX >= p.minX && minX <= p.maxX && maxZ >= p.minZ && minZ <= p.maxZ) {
        if (!p.grade) return PATCH_SUBDIV_M;
        step = PATCH_GRADE_SUBDIV_M;
      }
    }
    return step;
  }

  /** Split polyline segments that cross a ground patch to its refinement step. */
  private refineInPatches(pts: [number, number][]): [number, number][] {
    if (!this.patches.length || pts.length < 2) return pts;
    const out: [number, number][] = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1];
      const [bx, bz] = pts[i];
      const step = this.patchStep(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz));
      if (step < Infinity) {
        const n = Math.ceil(Math.hypot(bx - ax, bz - az) / step);
        for (let k = 1; k < n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
      }
      out.push(pts[i]);
    }
    return out;
  }

  /** Bilinear 96 x 96 DTM, without the ground patches. */
  private getDtmHeight(x: number, z: number): number {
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
   * Single 192x192 smooth Kent Ridge DTM base terrain mesh with analytical
   * world-space GLSL tropical hillside shader (zero raster textures, zero pixelation).
   */
  private buildBaseTerrainMesh(): THREE.Mesh {
    const { bounds } = this.world;
    const x0 = bounds.minX;
    const x1 = bounds.maxX;
    const z0 = bounds.minZ;
    const z1 = bounds.maxZ;
    const dx = x1 - x0;
    const dz = z1 - z0;

    const segs = TERRAIN_SEGS;
    const vertsPerSide = segs + 1;
    const count = vertsPerSide * vertsPerSide;

    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const indices = new Uint32Array(segs * segs * 6);
    const tmpNormal = new THREE.Vector3();

    let ptrP = 0;
    let ptrN = 0;

    for (let rz = 0; rz < vertsPerSide; rz++) {
      const z = z0 + (rz / segs) * dz;
      for (let cx = 0; cx < vertsPerSide; cx++) {
        const x = x0 + (cx / segs) * dx;
        const y = this.getGroundHeight(x, z);
        this.getGroundNormal(x, z, tmpNormal);

        positions[ptrP++] = x;
        positions[ptrP++] = y;
        positions[ptrP++] = z;

        normals[ptrN++] = tmpNormal.x;
        normals[ptrN++] = tmpNormal.y;
        normals[ptrN++] = tmpNormal.z;
      }
    }

    // Cells under a ground patch are left out and redrawn as a fine sub-grid below.
    const skip = new Uint8Array(segs * segs);
    let nSkip = 0;
    // skip = 1: fine sub-grid (steps patches, PATCH_SUBDIV_M); 2: coarse (only 'grade' cuttings,
    // smooth and wide, PATCH_GRADE_SUBDIV_M)
    for (const p of this.patches) {
      const c0 = clamp(Math.floor(((p.minX - x0) / dx) * segs), 0, segs - 1);
      const c1 = clamp(Math.floor(((p.maxX - x0) / dx) * segs), 0, segs - 1);
      const r0 = clamp(Math.floor(((p.minZ - z0) / dz) * segs), 0, segs - 1);
      const r1 = clamp(Math.floor(((p.maxZ - z0) / dz) * segs), 0, segs - 1);
      const kind = p.grade ? 2 : 1;
      for (let r = r0; r <= r1; r++)
        for (let c = c0; c <= c1; c++) {
          const cur = skip[r * segs + c];
          if (!cur) nSkip++;
          if (!cur || kind < cur) skip[r * segs + c] = kind;
        }
    }

    let ptrI = 0;
    for (let rz = 0; rz < segs; rz++) {
      for (let cx = 0; cx < segs; cx++) {
        if (skip[rz * segs + cx]) continue;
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

    let allPos: Float32Array = positions;
    let allNrm: Float32Array = normals;
    let allIdx: Uint32Array = indices.subarray(0, ptrI);
    if (nSkip > 0) {
      // Fine sub-grid per skipped cell: the unshaped mesh surface (linear in each triangle) plus
      // the patch delta, which is 0 with zero slope at the patch edge, so it meets the coarse cells.
      const kFine = Math.max(2, Math.ceil(Math.max(dx, dz) / segs / PATCH_SUBDIV_M));
      const kCoarse = Math.max(2, Math.ceil(Math.max(dx, dz) / segs / PATCH_GRADE_SUBDIV_M));
      let nV = 0;
      let nI = 0;
      for (let i = 0; i < skip.length; i++) {
        if (!skip[i]) continue;
        const kk = skip[i] === 1 ? kFine : kCoarse;
        nV += (kk + 1) * (kk + 1);
        nI += kk * kk * 6;
      }
      const fPos = new Float32Array(nV * 3);
      const fNrm = new Float32Array(nV * 3);
      const fIdx = new Uint32Array(nI);
      let vp = 0;
      let ip = 0;
      let vBase = count;
      for (let rz = 0; rz < segs; rz++) {
        for (let cx = 0; cx < segs; cx++) {
          if (!skip[rz * segs + cx]) continue;
          const k = skip[rz * segs + cx] === 1 ? kFine : kCoarse;
          const vPer = (k + 1) * (k + 1);
          for (let j = 0; j <= k; j++) {
            const z = z0 + ((rz + j / k) / segs) * dz;
            for (let i = 0; i <= k; i++) {
              const x = x0 + ((cx + i / k) / segs) * dx;
              this.getGroundNormal(x, z, tmpNormal);
              fPos[vp] = x;
              const raw = this.getRawMeshHeight(x, z);
              fPos[vp + 1] = raw + this.patchDelta(x, z, raw);
              fPos[vp + 2] = z;
              fNrm[vp] = tmpNormal.x;
              fNrm[vp + 1] = tmpNormal.y;
              fNrm[vp + 2] = tmpNormal.z;
              vp += 3;
            }
          }
          for (let j = 0; j < k; j++) {
            for (let i = 0; i < k; i++) {
              const i00 = vBase + j * (k + 1) + i;
              const i10 = i00 + 1;
              const i01 = i00 + k + 1;
              const i11 = i01 + 1;
              fIdx[ip++] = i00;
              fIdx[ip++] = i01;
              fIdx[ip++] = i10;
              fIdx[ip++] = i10;
              fIdx[ip++] = i01;
              fIdx[ip++] = i11;
            }
          }
          vBase += vPer;
        }
      }
      allPos = new Float32Array(positions.length + fPos.length);
      allPos.set(positions);
      allPos.set(fPos, positions.length);
      allNrm = new Float32Array(normals.length + fNrm.length);
      allNrm.set(normals);
      allNrm.set(fNrm, normals.length);
      const idx = new Uint32Array(ptrI + fIdx.length);
      idx.set(indices.subarray(0, ptrI));
      idx.set(fIdx, ptrI);
      allIdx = idx;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(allPos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(allNrm, 3));
    geo.setIndex(new THREE.BufferAttribute(allIdx, 1));

    const mat = this.createBaseTerrainMaterial();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'nus-base-terrain';
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.renderOrder = 0;
    return mesh;
  }

  private createBaseTerrainMaterial(): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
    });

    mat.customProgramCacheKey = () => 'nus-vector-base-terrain-v1';
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vTerrainWorldPos;
varying vec3 vTerrainWorldNormal;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vTerrainWorldNormal = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz);`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vTerrainWorldPos;
varying vec3 vTerrainWorldNormal;
${GLSL_NOISE_HELPERS}`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
vec2 btWp = vTerrainWorldPos.xz;
float btElev = vTerrainWorldPos.y;
float btCamDist = length(vViewPosition);

// Multi-scale analytical world-space terrain noise (infinitely crisp at 0.3m, zero tiling)
float btMacro = nusFbm3(btWp * 0.016);
float btBroad = nusFbm3(btWp * 0.075);
float btMed   = nusFbm3(btWp * 0.38);
float btFineFade  = 1.0 - smoothstep(16.0, 64.0, btCamDist);
float btBladeFade = 1.0 - smoothstep(4.0, 18.0, btCamDist);
float btFine  = (nusVNoise(btWp * 2.4) * 0.55 + nusVNoise(btWp * 7.8) * 0.45);
float btBlade = nusVNoise(btWp * 21.0);

// Linear-space lush Singapore hillside grass (#588542 -> #6c9b4f)
vec3 grassShade = vec3(0.082, 0.170, 0.046);
vec3 grassSun   = vec3(0.158, 0.268, 0.078);
vec3 hillsideCol = mix(grassShade, grassSun, clamp(btMacro * 0.62 + btBroad * 0.38, 0.0, 1.0));

// Subtle warm equatorial sunlight modulation on ridges & open meadows
float btRidgeWarm = smoothstep(8.0, 56.0, btElev) * 0.08 + (btMacro - 0.5) * 0.12;
hillsideCol *= vec3(1.0 + btRidgeWarm * 0.55, 1.0 + btRidgeWarm * 0.35, 1.0 - btRidgeWarm * 0.20);

// Steep Kent Ridge rainforest slopes (normal.y < 0.94 -> #2d5429 / #376130)
vec3 jungleDeep = vec3(0.026, 0.089, 0.022);
vec3 jungleMid  = vec3(0.038, 0.120, 0.029);
vec3 jungleCol  = mix(jungleDeep, jungleMid, clamp(btBroad * 0.55 + btMed * 0.45, 0.0, 1.0));

float slopeNy = clamp(vTerrainWorldNormal.y, 0.0, 1.0) + (btBroad - 0.5) * 0.035;
float btSlopeMask = 1.0 - smoothstep(0.84, 0.942, slopeNy);
vec3 btCol = mix(hillsideCol, jungleCol, btSlopeMask);

// Subtle warm tropical soil/humus flecks on steepest embankments
float btSoilMask = (1.0 - smoothstep(0.68, 0.84, vTerrainWorldNormal.y)) * smoothstep(0.45, 0.78, btMed);
btCol = mix(btCol, vec3(0.072, 0.056, 0.032), btSoilMask * 0.42);

// Sun-bleached straw patches on open ground
float btDry = smoothstep(0.62, 0.86, nusFbm3(btWp * 0.045 + 13.7)) * (1.0 - btSlopeMask);
btCol = mix(btCol, vec3(0.215, 0.235, 0.098), btDry * 0.45);

// Multi-scale organic grass/soil micro-detail
btCol *= 1.0 + (btMed - 0.5) * 0.14;
btCol *= 1.0 + (btFine - 0.5) * 0.15 * btFineFade;
btCol *= 1.0 + (btBlade - 0.5) * 0.12 * btBladeFade;

diffuseColor.rgb = btCol;`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
roughnessFactor = clamp(mix(0.88, 0.96, btSlopeMask) + (btMed - 0.5) * 0.08 + (btFine - 0.5) * 0.06 * btFineFade, 0.78, 0.98);`
        );
      applyTerrainCut(shader, 'vTerrainWorldPos');
    };

    return mat;
  }

  /**
   * Batched 3D vector OpenStreetMap landuse polygon layers (respecting holes and
   * subdivided <= 10m so every polygon hugs Kent Ridge's 74.7m hill slopes seamlessly).
   */
  private buildVectorLanduseGroup(): THREE.Group {
    const group = new THREE.Group();
    group.name = 'nus-vector-landuse';

    const layers: LanduseLayerSpec[] = [
      {
        id: 'forest',
        kinds: ['forest'],
        yOff: 0.025,
        renderOrder: 1,
        polygonOffsetFactor: -1.0,
        polygonOffsetUnits: -2,
        roughness: 0.95,
        metalness: 0.0,
      },
      {
        id: 'grass',
        kinds: ['grass', 'park'],
        yOff: 0.035,
        renderOrder: 2,
        polygonOffsetFactor: -2.0,
        polygonOffsetUnits: -3,
        roughness: 0.90,
        metalness: 0.0,
      },
      {
        id: 'plaza',
        kinds: ['plaza'],
        yOff: 0.045,
        renderOrder: 3,
        polygonOffsetFactor: -3.0,
        polygonOffsetUnits: -4,
        roughness: 0.80,
        metalness: 0.02,
      },
      {
        id: 'parking',
        kinds: ['parking'],
        yOff: 0.050,
        renderOrder: 3,
        polygonOffsetFactor: -3.5,
        polygonOffsetUnits: -5,
        roughness: 0.87,
        metalness: 0.02,
      },
      {
        id: 'pitch',
        kinds: ['pitch'],
        yOff: 0.055,
        renderOrder: 4,
        polygonOffsetFactor: -4.0,
        polygonOffsetUnits: -6,
        roughness: 0.88,
        metalness: 0.0,
      },
      {
        id: 'track',
        kinds: ['track'],
        yOff: 0.062,
        renderOrder: 5,
        polygonOffsetFactor: -5.0,
        polygonOffsetUnits: -7,
        roughness: 0.86,
        metalness: 0.0,
        autoPunchInnerPitches: true,
      },
      {
        id: 'tennis',
        kinds: ['tennis'],
        yOff: 0.066,
        renderOrder: 5,
        polygonOffsetFactor: -5.5,
        polygonOffsetUnits: -8,
        roughness: 0.82,
        metalness: 0.0,
      },
      {
        id: 'basketball',
        kinds: ['basketball'],
        yOff: 0.066,
        renderOrder: 5,
        polygonOffsetFactor: -5.5,
        polygonOffsetUnits: -8,
        roughness: 0.82,
        metalness: 0.0,
      },
    ];

    const pitchPolys = this.world.landuse.filter(
      (lu) => lu.kind === 'pitch' && lu.poly.length >= 3
    );

    for (let i = 0; i < layers.length; i++) {
      const spec = layers[i];
      const items = this.world.landuse.filter(
        (lu) => spec.kinds.includes(lu.kind) && lu.poly.length >= 3
      );
      if (items.length === 0) continue;

      const geo = this.buildLanduseLayerGeometry(
        items,
        spec.yOff,
        spec.autoPunchInnerPitches ? pitchPolys : undefined
      );
      if (!geo) continue;

      const mat = this.createLanduseLayerMaterial(spec);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = `nus-landuse-${spec.id}`;
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      mesh.renderOrder = spec.renderOrder;
      group.add(mesh);
    }

    return group;
  }

  private buildLanduseLayerGeometry(
    items: LanduseDef[],
    yOff: number,
    innerPitchCandidates?: LanduseDef[]
  ): THREE.BufferGeometry | null {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const polySizes: number[] = [];
    const tmpNormal = new THREE.Vector3();

    let curOBB: PolyOBB = {
      axisX: 1,
      axisZ: 0,
      perpX: 0,
      perpZ: 1,
      minU: 0,
      minV: 0,
      spanU: 1,
      spanV: 1,
    };

    const pushVertex = (x: number, z: number) => {
      const y = this.getGroundHeight(x, z) + yOff;
      this.getGroundNormal(x, z, tmpNormal);
      positions.push(x, y, z);
      normals.push(tmpNormal.x, tmpNormal.y, tmpNormal.z);

      const u = ((x * curOBB.axisX + z * curOBB.axisZ) - curOBB.minU) / curOBB.spanU;
      const v = ((x * curOBB.perpX + z * curOBB.perpZ) - curOBB.minV) / curOBB.spanV;
      uvs.push(u, v);
      polySizes.push(curOBB.spanU, curOBB.spanV);
    };

    const emitSubdividedTri = (
      ax: number,
      az: number,
      bx: number,
      bz: number,
      cx: number,
      cz: number,
      depth: number
    ) => {
      const dAB = Math.hypot(bx - ax, bz - az);
      const dBC = Math.hypot(cx - bx, cz - bz);
      const dCA = Math.hypot(ax - cx, az - cz);
      const maxEdge = Math.max(dAB, dBC, dCA);

      const step =
        this.patches.length > 0
          ? this.patchStep(Math.min(ax, bx, cx), Math.min(az, bz, cz), Math.max(ax, bx, cx), Math.max(az, bz, cz))
          : Infinity;
      if (
        (maxEdge > LANDUSE_SUBDIV_M && depth < LANDUSE_MAX_SUBDIV_DEPTH) ||
        (maxEdge > step && depth < PATCH_MAX_SUBDIV_DEPTH)
      ) {
        if (dAB >= dBC && dAB >= dCA) {
          const mx = (ax + bx) * 0.5;
          const mz = (az + bz) * 0.5;
          emitSubdividedTri(ax, az, mx, mz, cx, cz, depth + 1);
          emitSubdividedTri(mx, mz, bx, bz, cx, cz, depth + 1);
        } else if (dBC >= dCA) {
          const mx = (bx + cx) * 0.5;
          const mz = (bz + cz) * 0.5;
          emitSubdividedTri(ax, az, bx, bz, mx, mz, depth + 1);
          emitSubdividedTri(ax, az, mx, mz, cx, cz, depth + 1);
        } else {
          const mx = (cx + ax) * 0.5;
          const mz = (cz + az) * 0.5;
          emitSubdividedTri(ax, az, bx, bz, mx, mz, depth + 1);
          emitSubdividedTri(mx, mz, bx, bz, cx, cz, depth + 1);
        }
        return;
      }

      // Ensure +Y upward winding in XZ plane: (bz-az)*(cx-ax) - (bx-ax)*(cz-az) >= 0
      const crossY = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
      if (crossY >= 0) {
        pushVertex(ax, az);
        pushVertex(bx, bz);
        pushVertex(cx, cz);
      } else {
        pushVertex(ax, az);
        pushVertex(cx, cz);
        pushVertex(bx, bz);
      }
    };

    for (let i = 0; i < items.length; i++) {
      const lu = items[i];
      const contour = cleanPolygonRing(lu.poly);
      if (contour.length < 3) continue;

      const holes: THREE.Vector2[][] = [];
      if (lu.holes && lu.holes.length > 0) {
        for (let h = 0; h < lu.holes.length; h++) {
          const cleanHole = cleanPolygonRing(lu.holes[h]);
          if (cleanHole.length >= 3) holes.push(cleanHole);
        }
      } else if (innerPitchCandidates && innerPitchCandidates.length > 0) {
        // For solid OSM running track ovals (e.g. NUS SRC Stadium), punch any strictly
        // contained inner pitch polygon as a hole so the green infield shows cleanly.
        const trackArea = polygonAreaAbs(lu.poly);
        for (let p = 0; p < innerPitchCandidates.length; p++) {
          const cand = innerPitchCandidates[p];
          const candArea = polygonAreaAbs(cand.poly);
          if (candArea <= 10 || candArea >= trackArea * 0.92) continue;
          let allInside = true;
          for (let k = 0; k < cand.poly.length; k++) {
            if (!pointInPoly(cand.poly[k][0], cand.poly[k][1], lu.poly)) {
              allInside = false;
              break;
            }
          }
          if (allInside) {
            const cleanHole = cleanPolygonRing(cand.poly);
            if (cleanHole.length >= 3) holes.push(cleanHole);
          }
        }
      }

      curOBB = computePolyOBB(contour);
      const faces = THREE.ShapeUtils.triangulateShape(contour, holes);
      if (faces.length === 0) continue;

      // Build flat vertex list matching ShapeUtils.triangulateShape indices
      const allPts: THREE.Vector2[] = contour.slice();
      for (let h = 0; h < holes.length; h++) {
        const hole = holes[h];
        for (let k = 0; k < hole.length; k++) {
          allPts.push(hole[k]);
        }
      }

      for (let f = 0; f < faces.length; f++) {
        const [i0, i1, i2] = faces[f];
        const p0 = allPts[i0];
        const p1 = allPts[i1];
        const p2 = allPts[i2];
        if (!p0 || !p1 || !p2) continue;
        emitSubdividedTri(p0.x, p0.y, p1.x, p1.y, p2.x, p2.y, 0);
      }
    }

    if (positions.length === 0) return null;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('aPolySize', new THREE.Float32BufferAttribute(polySizes, 2));
    return geo;
  }

  private createLanduseLayerMaterial(spec: LanduseLayerSpec): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: spec.roughness,
      metalness: spec.metalness,
      polygonOffset: true,
      polygonOffsetFactor: spec.polygonOffsetFactor,
      polygonOffsetUnits: spec.polygonOffsetUnits,
    });

    const fragBody = this.getLanduseFragmentGlsl(spec.id);

    mat.customProgramCacheKey = () => `nus-landuse-${spec.id}-v1`;
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute vec2 aPolySize;
varying vec2 vLanduseUv;
varying vec2 vLanduseSize;
varying vec3 vLanduseWorldPos;`
        )
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
vLanduseUv = uv;
vLanduseSize = aPolySize;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
vLanduseWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec2 vLanduseUv;
varying vec2 vLanduseSize;
varying vec3 vLanduseWorldPos;
${GLSL_NOISE_HELPERS}`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
vec2 luWp = vLanduseWorldPos.xz;
vec2 luUv = vLanduseUv;
vec2 luSize = max(vLanduseSize, vec2(1.0));
float luCamDist = length(vViewPosition);
float luFineFade = 1.0 - smoothstep(18.0, 68.0, luCamDist);
float luUltraFade = 1.0 - smoothstep(4.5, 20.0, luCamDist);
float luRoughOut = ${spec.roughness.toFixed(2)};
${fragBody.colorCode}`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
roughnessFactor = clamp(luRoughOut, 0.55, 0.98);`
        );
      applyTerrainCut(shader, 'vLanduseWorldPos');
    };

    return mat;
  }

  private getLanduseFragmentGlsl(id: OpaqueLanduseLayerId): { colorCode: string } {
    switch (id) {
      case 'forest':
        return {
          colorCode: /* glsl */ `
float fBroad = nusFbm3(luWp * 0.045);
float fMed   = nusFbm3(luWp * 0.28);
float fLeaf  = nusVNoise(luWp * 1.9) * 0.55 + nusVNoise(luWp * 6.8) * 0.45;
float fFine  = nusVNoise(luWp * 19.0);

// Deep lush tropical rainforest floor (#2b4f27) with dappled leafy undergrowth
vec3 fDeep  = vec3(0.015, 0.049, 0.012);
vec3 fBase  = vec3(0.024, 0.078, 0.020);
vec3 fDapple = vec3(0.046, 0.132, 0.031);
vec3 fHumus = vec3(0.050, 0.038, 0.020);

vec3 fCol = mix(fDeep, fBase, smoothstep(0.22, 0.72, fBroad));
fCol = mix(fCol, fDapple, smoothstep(0.54, 0.84, fMed * 0.7 + fBroad * 0.3) * 0.65);
fCol = mix(fCol, fHumus, smoothstep(0.68, 0.92, fLeaf) * 0.24 * luFineFade);
fCol *= 1.0 + (fLeaf - 0.5) * 0.20 * luFineFade + (fFine - 0.5) * 0.12 * luUltraFade;

diffuseColor.rgb = fCol;
luRoughOut = 0.95 + (fMed - 0.5) * 0.06;`,
        };

      case 'grass':
        return {
          colorCode: /* glsl */ `
float gMacro = nusFbm3(luWp * 0.028);
float gMed   = nusFbm3(luWp * 0.22);
float gFine  = nusVNoise(luWp * 2.5) * 0.52 + nusVNoise(luWp * 8.4) * 0.48;
float gBlade = nusVNoise(luWp * 24.0);

// Vibrant manicured NUS lawn (#5ea043, UTown Town Green pops!)
vec3 gLush = vec3(0.068, 0.196, 0.040);
vec3 gBase = vec3(0.110, 0.282, 0.060);
vec3 gSun  = vec3(0.172, 0.360, 0.086);

vec3 gCol = mix(gLush, gBase, smoothstep(0.20, 0.65, gMacro));
gCol = mix(gCol, gSun, smoothstep(0.56, 0.88, gMacro * 0.7 + gMed * 0.3) * 0.55);

// Patchy wear & straw-coloured dry spots typical of heavily-used campus lawns
float gDry = smoothstep(0.64, 0.9, nusFbm3(luWp * 0.06 + 7.3));
gCol = mix(gCol, vec3(0.22, 0.25, 0.10), gDry * 0.38);

// Subtle mowed-lawn bands aligned cleanly to each lawn's OBB axis
float gCoordM = luUv.x * luSize.x;
float gFwM = max(fwidth(luUv.x) * luSize.x, 0.02);
float gBandFade = 1.0 - smoothstep(1.2, 4.0, gFwM);
float gStripe = sin(gCoordM * 1.14); // ~5.5m mowed bands
gCol *= 1.0 + gStripe * 0.048 * gBandFade;

// Crisp close-range analytical grass grain
gCol *= 1.0 + (gMed - 0.5) * 0.10;
gCol *= 1.0 + (gFine - 0.5) * 0.14 * luFineFade;
gCol *= 1.0 + (gBlade - 0.5) * 0.11 * luUltraFade;

diffuseColor.rgb = gCol;
luRoughOut = 0.89 + (gFine - 0.5) * 0.08 * luFineFade;`,
        };

      case 'plaza':
        return {
          colorCode: /* glsl */ `
// Warm Singapore granite paving (#cfc9be) with fwidth-antialiased 1.2m x 1.2m stone slab joints
vec2 pTileCoord = luWp / 1.2;
vec2 pTileId = floor(pTileCoord);
vec2 pTileFrac = fract(pTileCoord);
vec2 pFw = max(fwidth(pTileCoord), vec2(0.0035));

float pTileVar = (nusHash21(pTileId) - 0.5) * 0.085;
float pSpeck = nusVNoise(luWp * 5.5) * 0.55 + nusVNoise(luWp * 18.0) * 0.45;
float pBroad = nusFbm3(luWp * 0.09);

vec3 pBase = vec3(0.624, 0.584, 0.515); // #cfc9be linear
vec3 pCol = pBase * (1.0 + pTileVar + (pBroad - 0.5) * 0.055 + (pSpeck - 0.5) * 0.075 * luFineFade);

// Antialiased 1.2m x 1.2m recessed granite joint grid
vec2 pDistEdge = min(pTileFrac, 1.0 - pTileFrac);
float pJointHalf = 0.016; // ~1.9cm joint in 1.2m slab
vec2 pJointAA = 1.0 - smoothstep(max(vec2(pJointHalf) - pFw, vec2(0.0)), vec2(pJointHalf) + pFw * 1.35, pDistEdge);
float pJointFade = 1.0 - smoothstep(0.14, 0.42, max(pFw.x, pFw.y));
float pJoint = max(pJointAA.x, pJointAA.y) * pJointFade;

pCol = mix(pCol, vec3(0.25, 0.232, 0.205), pJoint * 0.68);

diffuseColor.rgb = pCol;
luRoughOut = mix(0.79, 0.94, pJoint) + (pSpeck - 0.5) * 0.06 * luFineFade;`,
        };

      case 'parking':
        return {
          colorCode: /* glsl */ `
// Dark-slate asphalt (#3a3e46) with aggregate grain & faint OBB-aligned stall line accents
float pkCoarse = nusFbm3(luWp * 0.22);
float pkFine   = nusVNoise(luWp * 4.8) * 0.58 + nusVNoise(luWp * 14.5) * 0.42;

vec3 pkCol = vec3(0.042, 0.048, 0.061); // #3a3e46 linear
pkCol *= 0.93 + pkCoarse * 0.14;
pkCol *= 1.0 + (pkFine - 0.5) * 0.18 * luFineFade;

// Subtle OBB-aligned parking bay dividers (2.6m stall width x 5.2m bay depth + aisle)
bool pkSwap = luSize.y > luSize.x;
float pkL = pkSwap ? luSize.y : luSize.x;
float pkW = pkSwap ? luSize.x : luSize.y;
float pkU = (pkSwap ? luUv.y : luUv.x) * pkL;
float pkV = (pkSwap ? luUv.x : luUv.y) * pkW;
float pkFwU = max(fwidth(pkSwap ? luUv.y : luUv.x) * pkL, 0.018);
float pkFwV = max(fwidth(pkSwap ? luUv.x : luUv.y) * pkW, 0.018);
float pkLineFade = (1.0 - smoothstep(0.18, 0.55, max(pkFwU, pkFwV))) * step(9.0, pkL) * step(6.5, pkW);

// Keep stall lines neatly inset from edges
float pkInset = smoothstep(1.2, 2.2, pkU) * smoothstep(1.2, 2.2, pkL - pkU)
              * smoothstep(0.6, 1.4, pkV) * smoothstep(0.6, 1.4, pkW - pkV);

float bayPeriodU = 2.6;
float bayPhaseU = fract(pkU / bayPeriodU);
float bayDistU = min(bayPhaseU, 1.0 - bayPhaseU) * bayPeriodU;
float stallLineU = 1.0 - smoothstep(max(0.055 - pkFwU, 0.0), 0.055 + pkFwU, bayDistU);

// Alternating 5.0m bay rows separated by 6.0m driving aisles (11m repeat)
float rowPeriodV = 11.0;
float rowPhaseV = mod(pkV, rowPeriodV);
float inBayRow = smoothstep(0.0, 0.25, rowPhaseV) * (1.0 - smoothstep(4.8, 5.1, rowPhaseV));
float backLineV = 1.0 - smoothstep(max(0.06 - pkFwV, 0.0), 0.06 + pkFwV, abs(rowPhaseV - 5.0));

float pkPaint = max(stallLineU * inBayRow, backLineV * 0.75) * pkInset * pkLineFade;
pkCol = mix(pkCol, vec3(0.68, 0.67, 0.62), pkPaint * 0.42);

diffuseColor.rgb = pkCol;
luRoughOut = 0.87 - pkPaint * 0.10 + (pkFine - 0.5) * 0.08 * luFineFade;`,
        };

      case 'pitch':
        return {
          colorCode: /* glsl */ `
// Lush manicured emerald sports turf (#44943a) with mowed stripes & subtle touchlines
float ptMacro = nusFbm3(luWp * 0.04);
float ptFine  = nusVNoise(luWp * 3.0) * 0.55 + nusVNoise(luWp * 10.5) * 0.45;
float ptBlade = nusVNoise(luWp * 25.0);

vec3 ptCol = vec3(0.058, 0.296, 0.042); // #44943a linear
ptCol *= 0.94 + ptMacro * 0.13;

// Stadium-style alternating mowed turf stripes (~6.2m wide along OBB long axis)
bool ptSwap = luSize.y > luSize.x;
float ptL = ptSwap ? luSize.y : luSize.x;
float ptW = ptSwap ? luSize.x : luSize.y;
float ptU = (ptSwap ? luUv.y : luUv.x) * ptL;
float ptV = (ptSwap ? luUv.x : luUv.y) * ptW;
float ptFwU = max(fwidth(ptSwap ? luUv.y : luUv.x) * ptL, 0.02);
float ptFwV = max(fwidth(ptSwap ? luUv.x : luUv.y) * ptW, 0.02);

float stripePhase = fract(ptU / 12.4);
float stripeEdge = smoothstep(0.0, 0.035, stripePhase) * (1.0 - smoothstep(0.50, 0.535, stripePhase));
float stripeFade = 1.0 - smoothstep(1.4, 4.5, ptFwU);
vec3 ptStripeTint = mix(vec3(0.91, 0.94, 0.90), vec3(1.10, 1.07, 1.02), stripeEdge);
ptCol *= mix(vec3(1.0), ptStripeTint, stripeFade * 0.85);

// Crisp turf blade micro-grain
ptCol *= 1.0 + (ptFine - 0.5) * 0.13 * luFineFade + (ptBlade - 0.5) * 0.10 * luUltraFade;

// Subtle white pitch boundary & halfway line on full-size rectangular sports pitches
float ptLineFade = (1.0 - smoothstep(0.20, 0.60, max(ptFwU, ptFwV))) * step(28.0, ptL) * step(18.0, ptW);
if (ptLineFade > 0.01) {
  float marginL = clamp(ptL * 0.06, 1.8, 4.0);
  float marginW = clamp(ptW * 0.07, 1.6, 3.6);
  float mx = abs(ptU - ptL * 0.5);
  float mz = abs(ptV - ptW * 0.5);
  float halfL = ptL * 0.5 - marginL;
  float halfW = ptW * 0.5 - marginW;
  float lw = 0.10;

  float endL = (1.0 - smoothstep(max(lw - ptFwU, 0.0), lw + ptFwU, abs(mx - halfL))) * step(mz, halfW + lw);
  float sideW = (1.0 - smoothstep(max(lw - ptFwV, 0.0), lw + ptFwV, abs(mz - halfW))) * step(mx, halfL + lw);
  float midL = (1.0 - smoothstep(max(lw - ptFwU, 0.0), lw + ptFwU, mx)) * step(mz, halfW + lw);
  float rDist = abs(length(vec2(mx, mz)) - min(9.15, halfW * 0.28));
  float centerCircle = 1.0 - smoothstep(max(lw - max(ptFwU, ptFwV), 0.0), lw + max(ptFwU, ptFwV), rDist);
  float ptLine = max(max(endL, sideW), max(midL, centerCircle));
  ptCol = mix(ptCol, vec3(0.86, 0.87, 0.83), ptLine * ptLineFade * 0.58);
}

diffuseColor.rgb = ptCol;
luRoughOut = 0.88 + (ptFine - 0.5) * 0.08 * luFineFade;`,
        };

      case 'track':
        return {
          colorCode: /* glsl */ `
// Crisp terracotta-red synthetic athletic running track (#b94933) with fine EPDM rubber grain
float trBroad = nusFbm3(luWp * 0.08);
float trMed   = nusVNoise(luWp * 2.2) * 0.5 + nusVNoise(luWp * 8.0) * 0.5;
float trGrain = nusVNoise(luWp * 24.0) * 0.6 + nusVNoise(luWp * 46.0) * 0.4;

vec3 trBase = vec3(0.485, 0.067, 0.033); // #b94933 linear
vec3 trCol  = trBase * (0.94 + trBroad * 0.12);
trCol *= 1.0 + (trMed - 0.5) * 0.11 * luFineFade;
trCol *= 1.0 + (trGrain - 0.5) * 0.16 * luUltraFade;

// Subtle athletic lane-ring contrast around the oval OBB center
vec2 trRel = (luUv - 0.5) * luSize;
float trFw = max(max(fwidth(luUv.x) * luSize.x, fwidth(luUv.y) * luSize.y), 0.02);
float trLaneFade = 1.0 - smoothstep(0.18, 0.55, trFw);
float trHalf = min(luSize.x, luSize.y) * 0.5;
float trStadiumD = length(vec2(max(abs(trRel.x) - max(luSize.x * 0.5 - trHalf, 0.0), 0.0),
                               max(abs(trRel.y) - max(luSize.y * 0.5 - trHalf, 0.0), 0.0)));
float trLanePhase = fract(trStadiumD / 1.22);
float trLaneDist = min(trLanePhase, 1.0 - trLanePhase) * 1.22;
float trLaneLine = 1.0 - smoothstep(max(0.032 - trFw, 0.0), 0.032 + trFw, trLaneDist);
trCol = mix(trCol, vec3(0.88, 0.85, 0.80), trLaneLine * trLaneFade * 0.45);

diffuseColor.rgb = trCol;
luRoughOut = 0.86 + (trGrain - 0.5) * 0.09 * luFineFade;`,
        };

      case 'tennis':
        return {
          colorCode: /* glsl */ `
// Crisp NUS hardcourt blue (#275d9c) + terracotta apron (#c05434) + white court lines
float tnGrain = nusVNoise(luWp * 4.5) * 0.52 + nusVNoise(luWp * 16.0) * 0.48;
float tnBroad = nusFbm3(luWp * 0.14);

bool tnSwap = luSize.y > luSize.x;
float tnL = tnSwap ? luSize.y : luSize.x;
float tnW = tnSwap ? luSize.x : luSize.y;
float tnU = tnSwap ? luUv.y : luUv.x;
float tnV = tnSwap ? luUv.x : luUv.y;

// Compute derivatives BEFORE fract() so multi-court tiling has zero seam artifacts
float tnFwL = max(fwidth(tnU) * tnL, 0.015);
float tnFwW = max(fwidth(tnV) * tnW, 0.015);

float tnCellsL = tnL > 44.0 ? max(1.0, floor(tnL / 34.0 + 0.35)) : 1.0;
float tnCellsW = tnW > 22.0 ? max(1.0, floor(tnW / 16.5 + 0.35)) : 1.0;
float tnCellL = tnL / tnCellsL;
float tnCellW = tnW / tnCellsW;

float tnCu = fract(tnU * tnCellsL);
float tnCv = fract(tnV * tnCellsW);
float mx = (tnCu - 0.5) * tnCellL;
float mz = (tnCv - 0.5) * tnCellW;

float halfL = min(11.885, tnCellL * 0.37);
float halfW = min(5.485, tnCellW * 0.37);
float singlesW = halfW * 0.75;
float serviceX = halfL * 0.538;

float inX = 1.0 - smoothstep(halfL - tnFwL, halfL + tnFwL, abs(mx));
float inZ = 1.0 - smoothstep(halfW - tnFwW, halfW + tnFwW, abs(mz));
float inCourt = inX * inZ;

vec3 tnBlue  = vec3(0.020, 0.110, 0.332); // #275d9c linear
vec3 tnTerra = vec3(0.527, 0.089, 0.034); // #c05434 linear
vec3 tnCol   = mix(tnTerra, tnBlue, inCourt);
tnCol *= 0.96 + tnBroad * 0.08 + (tnGrain - 0.5) * 0.11 * luFineFade;

float tnLineFade = (1.0 - smoothstep(0.14, 0.45, max(tnFwL, tnFwW))) * step(9.0, tnCellL) * step(6.0, tnCellW);
if (tnLineFade > 0.01) {
  float lw = 0.065;
  float baseL = (1.0 - smoothstep(max(lw - tnFwL, 0.0), lw + tnFwL, abs(abs(mx) - halfL))) * step(abs(mz), halfW + lw);
  float sideD = (1.0 - smoothstep(max(lw - tnFwW, 0.0), lw + tnFwW, abs(abs(mz) - halfW))) * step(abs(mx), halfL + lw);
  float sideS = (1.0 - smoothstep(max(lw - tnFwW, 0.0), lw + tnFwW, abs(abs(mz) - singlesW))) * step(abs(mx), halfL + lw);
  float servL = (1.0 - smoothstep(max(lw - tnFwL, 0.0), lw + tnFwL, abs(abs(mx) - serviceX))) * step(abs(mz), singlesW + lw);
  float ctrS  = (1.0 - smoothstep(max(lw - tnFwW, 0.0), lw + tnFwW, abs(mz))) * step(abs(mx), serviceX + lw);
  float netL  = (1.0 - smoothstep(max(0.08 - tnFwL, 0.0), 0.08 + tnFwL, abs(mx))) * step(abs(mz), halfW + 0.55);
  float tnLine = max(max(baseL, sideD), max(max(sideS, servL), max(ctrS, netL)));
  tnCol = mix(tnCol, vec3(0.90, 0.91, 0.89), tnLine * tnLineFade * 0.90);
}

diffuseColor.rgb = tnCol;
luRoughOut = 0.81 + (tnGrain - 0.5) * 0.07 * luFineFade;`,
        };

      case 'basketball':
        return {
          colorCode: /* glsl */ `
// Crisp slate-teal basketball court (#366873) with acrylic texture & white court markings
float bbGrain = nusVNoise(luWp * 4.5) * 0.52 + nusVNoise(luWp * 16.0) * 0.48;
float bbBroad = nusFbm3(luWp * 0.14);

bool bbSwap = luSize.y > luSize.x;
float bbL = bbSwap ? luSize.y : luSize.x;
float bbW = bbSwap ? luSize.x : luSize.y;
float bbU = bbSwap ? luUv.y : luUv.x;
float bbV = bbSwap ? luUv.x : luUv.y;

float bbFwL = max(fwidth(bbU) * bbL, 0.015);
float bbFwW = max(fwidth(bbV) * bbW, 0.015);

float bbCellsL = bbL > 42.0 ? max(1.0, floor(bbL / 30.0 + 0.35)) : 1.0;
float bbCellsW = bbW > 22.0 ? max(1.0, floor(bbW / 16.5 + 0.35)) : 1.0;
float bbCellL = bbL / bbCellsL;
float bbCellW = bbW / bbCellsW;

float bbCu = fract(bbU * bbCellsL);
float bbCv = fract(bbV * bbCellsW);
float mx = (bbCu - 0.5) * bbCellL;
float mz = (bbCv - 0.5) * bbCellW;

float halfL = min(14.0, bbCellL * 0.41);
float halfW = min(7.5, bbCellW * 0.41);
float inX = 1.0 - smoothstep(halfL - bbFwL, halfL + bbFwL, abs(mx));
float inZ = 1.0 - smoothstep(halfW - bbFwW, halfW + bbFwW, abs(mz));
float inCourt = inX * inZ;

vec3 bbApron = vec3(0.025, 0.095, 0.122);
vec3 bbBase  = vec3(0.037, 0.138, 0.171); // #366873 linear
vec3 bbKey   = vec3(0.056, 0.168, 0.195);
vec3 bbCol   = mix(bbApron, bbBase, inCourt);

// Subtle painted free-throw key rectangles
float keyLen = min(5.4, halfL * 0.40);
float keyHalfW = min(2.45, halfW * 0.34);
float inKey = (1.0 - smoothstep(keyHalfW - bbFwW, keyHalfW + bbFwW, abs(mz)))
            * smoothstep(halfL - keyLen - bbFwL, halfL - keyLen + bbFwL, abs(mx)) * inX;
bbCol = mix(bbCol, bbKey, inKey * 0.65);
bbCol *= 0.96 + bbBroad * 0.08 + (bbGrain - 0.5) * 0.11 * luFineFade;

float bbLineFade = (1.0 - smoothstep(0.15, 0.48, max(bbFwL, bbFwW))) * step(10.0, bbCellL) * step(7.0, bbCellW);
if (bbLineFade > 0.01) {
  float lw = 0.065;
  float endL  = (1.0 - smoothstep(max(lw - bbFwL, 0.0), lw + bbFwL, abs(abs(mx) - halfL))) * step(abs(mz), halfW + lw);
  float sideL = (1.0 - smoothstep(max(lw - bbFwW, 0.0), lw + bbFwW, abs(abs(mz) - halfW))) * step(abs(mx), halfL + lw);
  float midL  = (1.0 - smoothstep(max(lw - bbFwL, 0.0), lw + bbFwL, abs(mx))) * step(abs(mz), halfW + lw);
  float rCirc = min(1.8, halfW * 0.28);
  float fwMax = max(bbFwL, bbFwW);
  float ctrC  = 1.0 - smoothstep(max(lw - fwMax, 0.0), lw + fwMax, abs(length(vec2(mx, mz)) - rCirc));
  float keyEdgeL = (1.0 - smoothstep(max(lw - bbFwL, 0.0), lw + bbFwL, abs(abs(mx) - (halfL - keyLen)))) * step(abs(mz), keyHalfW + lw);
  float keyEdgeW = (1.0 - smoothstep(max(lw - bbFwW, 0.0), lw + bbFwW, abs(abs(mz) - keyHalfW))) * step(halfL - keyLen - lw, abs(mx)) * step(abs(mx), halfL + lw);
  float bbLine = max(max(endL, sideL), max(max(midL, ctrC), max(keyEdgeL, keyEdgeW)));
  bbCol = mix(bbCol, vec3(0.89, 0.90, 0.88), bbLine * bbLineFade * 0.85);
}

diffuseColor.rgb = bbCol;
luRoughOut = 0.81 + (bbGrain - 0.5) * 0.07 * luFineFade;`,
        };
    }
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
    tmpNormal: THREE.Vector3,
    flags?: number[],
    flagRuns?: ([number, number][] | undefined)[],
    boxVals?: number[],
    boxes?: [[number, number] | undefined, [number, number] | undefined]
  ): void {
    // flags: one 0/1 value per channel per vertex, 1 where distAlong lies inside one of that channel's runs
    const nCh = flagRuns ? flagRuns.length : 0;
    if (flagRuns) {
      const ds: number[] = [];
      for (const runs of flagRuns) if (runs) for (const [a, b] of runs) ds.push(a, b);
      if (boxes) for (const bx of boxes) if (bx) ds.push(bx[0], bx[1]);
      pts = insertFlagBreaks(pts, ds);
    }
    const sub = this.refineInPatches(subdividePolyline(pts, ROAD_SUBDIV_M));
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

      // per-vertex flags (roads: continuous centre-line run, yellow-line break left / right; metres along the way)
      if (flags && flagRuns) {
        for (let c = 0; c < cols; c++) {
          for (let ch = 0; ch < nCh; ch++) {
            let f = 0;
            const runs = flagRuns[ch];
            if (runs) for (const [a, b] of runs) if (distAlong >= a && distAlong <= b) f = 1;
            flags.push(f);
          }
        }
      }
      // bus-stop box per kerb (u = 0, u = 1): metres from the box start (true value within 5 m of the box, else
      // -/+1000 so interpolation never fakes an inside stretch) and the box length (0 = none)
      if (boxVals && boxes) {
        for (let c = 0; c < cols; c++) {
          for (const bx of boxes) {
            if (!bx) {
              boxVals.push(-1000, 0);
              continue;
            }
            const local = distAlong - bx[0];
            const len = bx[1] - bx[0];
            boxVals.push(local < -5 ? -1000 : local > len + 5 ? 1000 : local, len);
          }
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
      service: { order: 0, cls: 0.0, yOff: 0.092 },
      campus: { order: 1, cls: 1.0, yOff: 0.095 },
      secondary: { order: 2, cls: 2.0, yOff: 0.098 },
      primary: { order: 3, cls: 2.0, yOff: 0.100 },
      expressway: { order: 4, cls: 3.0, yOff: 0.104 },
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
    const clFlags: number[] = [];
    const boxVals: number[] = [];
    const indices: number[] = [];
    const tmpNormal = new THREE.Vector3();

    for (let i = 0; i < roads.length; i++) {
      const road = roads[i];
      const spec = driveableOrder[road.kind]!;
      const yellowGapsL: [number, number][] = [];
      const yellowGapsR: [number, number][] = [];
      if (road.yellowGaps) for (const [side, a, b] of road.yellowGaps) (side ? yellowGapsR : yellowGapsL).push([a, b]);
      // LTA bus-stop box (enrich_world.py apply_bus_stop_boxes): at most one per kerb per way
      const boxes: [[number, number] | undefined, [number, number] | undefined] = [undefined, undefined];
      if (road.busBoxes) for (const [side, a, b] of road.busBoxes) boxes[side ? 1 : 0] = [a, b];
      // Ways with OSM lanes (enrich_world.py apply_osm_roads): the fraction of the class carries the lane count
      // (+0.05 when an expressway has a mainline hard shoulder on its left, or a campus / major road is two-way;
      // two-way ways with an uneven OSM lanes:forward / backward split add lanesLeft x 0.01) so the shader paints
      // that way's own lanes instead of the generic kind layout.
      let cls = spec.cls;
      if (road.lanes && spec.cls >= 1) {
        cls = spec.cls + Math.min(road.lanes, 8) * 0.1 + (road.hardShoulder || road.twoWay ? 0.05 : 0);
        if (road.twoWay && road.lanesLeft && road.lanesLeft < road.lanes) cls += Math.min(road.lanesLeft, 4) * 0.01;
      }
      this.appendRoadRibbon(
        road.pts,
        Math.max(road.width, 3.6),
        spec.yOff,
        cls,
        positions,
        normals,
        uvs,
        metas,
        indices,
        tmpNormal,
        clFlags,
        [road.centreLineRuns, yellowGapsL, yellowGapsR],
        boxVals,
        boxes
      );
    }

    if (indices.length === 0) return null;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('aRoadMeta', new THREE.Float32BufferAttribute(metas, 2));
    geo.setAttribute('aRoadCl', new THREE.Float32BufferAttribute(clFlags, 3));
    geo.setAttribute('aRoadBox', new THREE.Float32BufferAttribute(boxVals, 4));
    geo.setIndex(indices);

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.02,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -8,
      polygonOffsetUnits: -13,
    });

    mat.customProgramCacheKey = () => 'nus-vector-road-v5';
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute vec2 aRoadMeta;
attribute vec3 aRoadCl;
attribute vec4 aRoadBox;
varying vec2 vRoadMeta;
varying vec3 vRoadCl;
varying vec4 vRoadBox;
varying vec2 vRoadUv;
varying vec3 vRoadWorldPos;`
        )
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
vRoadUv = uv;
vRoadMeta = aRoadMeta;
vRoadCl = aRoadCl;
vRoadBox = aRoadBox;`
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
varying vec3 vRoadCl;
varying vec4 vRoadBox;
varying vec2 vRoadUv;
varying vec3 vRoadWorldPos;
${GLSL_NOISE_HELPERS}`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
float u = vRoadUv.x;
float v = vRoadUv.y;
// Class = integer part (0 service, 1 campus, 2 secondary / primary, 3 expressway); the fraction carries OSM
// lanes x 0.1 (+0.05 flag: hard shoulder on expressways, two-way on the others; two-way + lanesLeft x 0.01:
// lanes on the u = 0 side when the split is uneven), 0 = no lane data.
float roadCls = floor(vRoadMeta.x + 0.02);
float laneF = (vRoadMeta.x - roadCls) * 10.0 + 0.02;
float laneN = floor(laneF);
bool laneFlag = fract(laneF) > 0.3;
float laneLeft = laneFlag ? floor((fract(laneF) - 0.5) * 10.0 + 0.5) : 0.0;
float roadW = max(vRoadMeta.y, 2.0);

float edgeU = min(u, 1.0 - u);
float edgeDistM = edgeU * roadW;
float fwM = max(fwidth(u) * roadW, 0.015);
float fwV = max(fwidth(v), 0.015);

// Smooth feathered outer edge blending cleanly into the terrain kerb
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
  if (roadCls < 1.5) {
    // NUS campus roads: Singapore double-yellow no-parking kerb lines, LTA SDRE14/8/RMS2 type I (two 100 mm
    // continuous yellow lines, 150 mm apart) set 400 mm off the kerb line (RMS3 "other roads": kerb to the
    // near edge of the first line), i.e. line centres 0.45 / 0.70 m from the ribbon edge (= kerb face).
    // RMS1 note 1 (none on flyovers, underpasses, ramps, slip roads) holds by construction: campus-class ways
    // are residential / unclassified only, and bridge / tunnel ways are skipped from the ribbon.
    float y1 = 1.0 - smoothstep(max(0.05 - fwM, 0.0), 0.05 + fwM, abs(edgeDistM - 0.45));
    float y2 = 1.0 - smoothstep(max(0.05 - fwM, 0.0), 0.05 + fwM, abs(edgeDistM - 0.70));
    // broken across junction mouths (enrich_world.py apply_yellow_line_gaps: the lines follow the kerb into the
    // side road, so none crosses the mouth); vRoadCl.y / .z flag a break on the u = 0 / u = 1 kerb
    float yGap = step(0.5, u < 0.5 ? vRoadCl.y : vRoadCl.z);
    yellowMask = max(yellowMask, max(y1, y2) * 0.9 * (1.0 - yGap));
  } else {
    paintMask = max(paintMask, edgeLine * 0.85);
  }

  if (laneN > 0.5) {
    // OSM-laned way (enrich_world.py apply_osm_roads): LTA 2018 kerb lane 3.5 m, inner lanes 3.2 m.
    // Expressways: u = 0 is the driver's left (kerb side); the margin is the left hard shoulder on mainline
    // carriageways, else split between both edges. Urban roads (LTA typologies): lanes run kerb to kerb, the two
    // edge lanes share what the 3.2 m inner lanes leave (3.5 m each; 3.7 m on 2-lane two-way roads). Two-way
    // ways: lanes split evenly about the centre line.
    bool twoWay = laneFlag && roadCls < 2.5;
    bool shoulder = laneFlag && roadCls > 2.5;
    float laneSpan = roadCls < 2.5 ? roadW : 3.5 + 3.2 * max(laneN - 1.0, 0.0);
    float margin = max(roadW - laneSpan, 0.0);
    float mL = shoulder ? margin : margin * 0.5;
    float mR = mL + laneSpan;
    float edgeLane = roadCls < 2.5 && laneN > 1.5 ? 0.5 * (laneSpan - 3.2 * (laneN - 2.0)) : 3.5;
    float s = u * roadW;
    if (roadCls > 1.5) {
      // solid white edge lines at both carriageway edges (replace the generic inset edge line); campus roads
      // keep only their yellow kerb lines
      // (urban roads: inset past the feathered kerb edge so the line stays visible)
      float eIn = roadCls < 2.5 ? featherM + 0.15 : 0.0;
      float eL = 1.0 - smoothstep(max(0.075 - fwM, 0.0), 0.075 + fwM, abs(s - mL - eIn));
      float eR = 1.0 - smoothstep(max(0.075 - fwM, 0.0), 0.075 + fwM, abs(s - mR + eIn));
      paintMask = max(eL, eR) * 0.85;
    }
    // dashed lane lines: oneway after the kerb (edge) lane, then every 3.2 m; two-way the same from each kerb,
    // meeting at the centre line (u = 0 side carries laneLeft lanes when OSM tags an uneven split: forward
    // lanes, on the left of the way's direction as Singapore drives on the left)
    // LTA SDRE14/8/RMS1-2 (lane markings): lane lines B (other roads) 100 mm wide, 2 m mark / 4 m gap; B1
    // (expressway) 100 mm, 2 m / 10 m; two-way centre line E 150 mm, 2.75 m mark / 2.75 m gap; type F
    // (continuous 150 mm white centre line, no parking both sides) where vRoadCl flags an imagery-read run
    // (road_overrides.json "centreLine").
    float dl = 1e3;
    float nSide = twoWay ? (laneLeft > 0.5 ? laneLeft : floor(laneN * 0.5 + 0.01)) : laneN - 1.0;
    float nSideR = twoWay ? (laneLeft > 0.5 ? laneN - laneLeft : nSide) : 0.0;
    // two-way: the innermost line from each kerb is the shared centre line, drawn separately below
    float nL = twoWay ? nSide - 1.0 : nSide;
    float nR = twoWay ? nSideR - 1.0 : nSideR;
    for (int k = 0; k < 8; k++) {
      if (float(k) < nL - 0.5) dl = min(dl, abs(s - (mL + edgeLane + 3.2 * float(k))));
      if (float(k) < nR - 0.5) dl = min(dl, abs(s - (mR - edgeLane - 3.2 * float(k))));
    }
    float laneX = 1.0 - smoothstep(max(0.05 - fwM, 0.0), 0.05 + fwM, dl);
    float period = roadCls > 2.5 ? 12.0 : 6.0;
    float vp = mod(v, period);
    float dashOn = smoothstep(0.0, fwV, vp) * (1.0 - smoothstep(2.0 - fwV, 2.0 + fwV, vp));
    paintMask = max(paintMask, laneX * dashOn * 0.92);
    if (twoWay && nSide > 0.5 && nSideR > 0.5) {
      float sC = mL + edgeLane + 3.2 * (nSide - 1.0);
      float cX = 1.0 - smoothstep(max(0.075 - fwM, 0.0), 0.075 + fwM, abs(s - sC));
      float vc = mod(v, 5.5);
      float cOn = smoothstep(0.0, fwV, vc) * (1.0 - smoothstep(2.75 - fwV, 2.75 + fwV, vc));
      cOn = max(cOn, step(0.5, vRoadCl.x));
      paintMask = max(paintMask, cX * cOn * 0.92);
    }
  } else if (roadCls < 2.5) {
    // No OSM lane data (campus / secondary / primary): assume two-way and paint the LTA SDRE14/8/RMS2 type E
    // centre line (150 mm, 2.75 m mark / 2.75 m gap; continuous type F inside a flagged run)
    float centerDistM = abs(u - 0.5) * roadW;
    float lineX = 1.0 - smoothstep(max(0.075 - fwM, 0.0), 0.075 + fwM, centerDistM);
    float vp = mod(v, 5.5);
    float dashOn = smoothstep(0.0, fwV, vp) * (1.0 - smoothstep(2.75 - fwV, 2.75 + fwV, vp));
    dashOn = max(dashOn, step(0.5, vRoadCl.x));
    paintMask = max(paintMask, lineX * dashOn * 0.92);
  } else {
    // Expressway: crisp double median divider + twin dashed lane dividers at u=0.25 & u=0.75
    float centerDistM = abs(u - 0.5) * roadW;
    float doubleMed = 1.0 - smoothstep(max(0.07 - fwM, 0.0), 0.07 + fwM, abs(centerDistM - 0.22));
    yellowMask = max(yellowMask, doubleMed * 0.92);

    float laneDistM = min(abs(u - 0.25), abs(u - 0.75)) * roadW;
    float laneX = 1.0 - smoothstep(max(0.05 - fwM, 0.0), 0.05 + fwM, laneDistM);
    float vp = mod(v, 12.0);
    float dashOn = smoothstep(0.0, fwV, vp) * (1.0 - smoothstep(2.0 - fwV, 2.0 + fwV, vp));
    paintMask = max(paintMask, laneX * dashOn * 0.92);
  }
}

// LTA SDRE14/11/BUS1 bus-stop box (bus stop without bus bay): 3.0 m out from the kerb, yellow 600 mm end bars,
// ~100 mm yellow outer line; campus ways add diagonal yellow hatching as at the NUS AS 5 stop (Commons photo
// "NUS Internal Shuttle Bus March 2024"; 200 mm stripes / 1.0 m pitch / 45 deg are a low-confidence read)
if (roadCls > 0.5 && markFade > 0.01) {
  vec2 bx = u < 0.5 ? vRoadBox.xy : vRoadBox.zw;
  float bW = min(3.0, roadW - 0.5);
  if (bx.y > 0.5 && bx.x > -0.05 && bx.x < bx.y + 0.05 && edgeDistM < bW + 0.1) {
    float inL = smoothstep(-fwV, fwV, bx.x) * (1.0 - smoothstep(bx.y - fwV, bx.y + fwV, bx.x));
    float inW = 1.0 - smoothstep(bW - fwM, bW + fwM, edgeDistM);
    float endBar = 1.0 - smoothstep(0.6 - fwV, 0.6 + fwV, min(bx.x, bx.y - bx.x));
    float outer = 1.0 - smoothstep(max(0.05 - fwM, 0.0), 0.05 + fwM, abs(edgeDistM - (bW - 0.05)));
    float box = max(endBar, outer);
    if (roadCls < 1.5) {
      float hp = mod(bx.x + edgeDistM, 1.4142);
      float hw = 0.1414;
      float fh = max(fwV, fwM) * 1.4142;
      box = max(box, smoothstep(0.0, fh, hp) * (1.0 - smoothstep(hw * 2.0 - fh, hw * 2.0 + fh, hp)));
    }
    yellowMask = max(yellowMask, box * inL * inW * 0.9);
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
      applyTerrainCut(shader, 'vRoadWorldPos');
    };

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'nus-vector-roads';
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.renderOrder = 8;
    return mesh;
  }

  /**
   * Turning kerb returns (world.kerbReturns, enrich_world.py apply_yellow_line_gaps + kerb_returns.json): fills the
   * square corner where two road ribbons' kerbs meet with asphalt out to a circular kerb of radius R tangent to both,
   * and carries the LTA type I double yellow kerb lines (0.45 / 0.70 m off the kerb) round the arc between the two
   * tangent points, where the ribbons' own lines stop. One strip per corner: for each angle between the tangent
   * rays, from the arc (r = R) out to the square corner's kerb lines (or at least R + 1 m, for the yellow lines that
   * lie over the ribbons near the tangent points). The fragment paints asphalt only on the pavement side of both
   * ribbon kerbs (plus their feather band); over the opaque ribbons it paints just the yellow lines.
   */
  private buildKerbReturnsMesh(): THREE.Mesh | null {
    const kr = this.world.kerbReturns;
    if (!kr || kr.length < 9) return null;
    const positions: number[] = [];
    const normals: number[] = [];
    const aA: number[] = [];
    const aB: number[] = [];
    const indices: number[] = [];
    const clsB: number[] = []; // class of arm B per vertex (arm A's rides in aKrA.w)
    const tmpN = new THREE.Vector3();
    const yOff = 0.097;
    const SEG = 10;
    for (let k = 0; k + 8 < kr.length; k += 9) {
      const [ox, oz, R, nax, naz, nbx, nbz, ca] = kr.slice(k, k + 9);
      const angA = Math.atan2(naz, nax);
      let dAng = Math.atan2(nbz, nbx) - angA;
      while (dAng > Math.PI) dAng -= 2 * Math.PI;
      while (dAng < -Math.PI) dAng += 2 * Math.PI;
      const base = positions.length / 3;
      const angs: number[] = [];
      for (let s = 0; s <= SEG; s++) angs.push(angA + (dAng * s) / SEG);
      // the bisector (square corner) is a kink in the outer edge: SEG is even, so s = SEG / 2 lands on it
      for (const ang of angs) {
        const ux = Math.cos(ang);
        const uz = Math.sin(ang);
        // ray from the centre to the nearer of the two kerb lines (tangent at A / B): R / cos(angle to the normal)
        const cA = ux * nax + uz * naz;
        const cB = ux * nbx + uz * nbz;
        const rOut = Math.max(R + 1.0, Math.min(R / Math.max(cA, 0.2), R / Math.max(cB, 0.2)) + 1.0);
        for (const r of [R - 0.05, rOut]) {
          const x = ox + ux * r;
          const z = oz + uz * r;
          positions.push(x, this.getGroundHeight(x, z) + yOff, z);
          this.getGroundNormal(x, z, tmpN);
          normals.push(tmpN.x, tmpN.y, tmpN.z);
          aA.push(ox, oz, R, ca);
          aB.push(nax, naz, nbx, nbz);
          clsB.push(kr[k + 8]);
        }
      }
      for (let s = 0; s < SEG; s++) {
        const i0 = base + s * 2;
        const i1 = i0 + 2;
        // wind upward (+Y) whichever way the arc turns
        if (dAng < 0) indices.push(i0, i0 + 1, i1, i0 + 1, i1 + 1, i1);
        else indices.push(i0, i1, i0 + 1, i0 + 1, i1, i1 + 1);
      }
    }
    // Channelising island tapers (world.kerbReturnTapers = [returnIndex, slope, PAx, PAz, PBx, PBz], LTA SDRE14/9/TMM2): the
    // island's nose return sits on faces set back from the carriageway kerbs, each face tapering back onto its kerb
    // at P. A quad strip along each face from the tangent point to P covers the thin asphalt wedge between the face
    // and the old kerb line (set-back = slope x distance from P), plus a 0.15 m overlap onto the ribbon edge so its
    // lane edge line stays visible; the fragment test (outside the arc) trims the island side exactly.
    const tp = this.world.kerbReturnTapers ?? [];
    for (let t = 0; t + 5 < tp.length; t += 6) {
      const k = tp[t] * 9;
      if (k + 8 >= kr.length) continue;
      const [ox, oz, R, nax, naz, nbx, nbz, ca, cb] = kr.slice(k, k + 9);
      const slope = tp[t + 1];
      for (const [nx, nz, px, pz] of [
        [nax, naz, tp[t + 2], tp[t + 3]],
        [nbx, nbz, tp[t + 4], tp[t + 5]],
      ]) {
        const tx = ox + nx * R;
        const tz = oz + nz * R;
        const base = positions.length / 3;
        const TS = 4;
        for (let s = 0; s <= TS; s++) {
          const fx = tx + ((px - tx) * s) / TS;
          const fz = tz + ((pz - tz) * s) / TS;
          const setBack = slope * Math.hypot(px - fx, pz - fz);
          for (const off of [-0.05, setBack + 0.15]) {
            const x = fx + nx * off;
            const z = fz + nz * off;
            positions.push(x, this.getGroundHeight(x, z) + yOff, z);
            this.getGroundNormal(x, z, tmpN);
            normals.push(tmpN.x, tmpN.y, tmpN.z);
            aA.push(ox, oz, R, ca);
            aB.push(nax, naz, nbx, nbz);
            clsB.push(cb);
          }
        }
        // wind upward (+Y): along-face direction x face normal decides the order
        const up = (px - tx) * nz - (pz - tz) * nx > 0;
        for (let s = 0; s < TS; s++) {
          const i0 = base + s * 2;
          const i1 = i0 + 2;
          if (up) indices.push(i0, i0 + 1, i1, i0 + 1, i1 + 1, i1);
          else indices.push(i0, i1, i0 + 1, i0 + 1, i1, i1 + 1);
        }
      }
    }
    if (indices.length === 0) return null;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('aKrA', new THREE.Float32BufferAttribute(aA, 4));
    geo.setAttribute('aKrB', new THREE.Float32BufferAttribute(aB, 4));
    geo.setAttribute('aKrClsB', new THREE.Float32BufferAttribute(clsB, 1));
    geo.setIndex(indices);

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.02,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -8,
      polygonOffsetUnits: -14,
    });
    mat.customProgramCacheKey = () => 'nus-kerb-returns-v2';
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute vec4 aKrA;
attribute vec4 aKrB;
attribute float aKrClsB;
varying vec4 vKrA;
varying vec4 vKrB;
varying float vKrClsB;
varying vec3 vKrWorldPos;`
        )
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
vKrA = aKrA;
vKrB = aKrB;
vKrClsB = aKrClsB;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
vKrWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec4 vKrA;
varying vec4 vKrB;
varying float vKrClsB;
varying vec3 vKrWorldPos;
${GLSL_NOISE_HELPERS}`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
vec2 q = vKrWorldPos.xz - vKrA.xy;
float R = vKrA.z;
float clsA = floor(vKrA.w + 0.5);
float clsB = floor(vKrClsB + 0.5);
vec2 nA = vKrB.xy;
vec2 nB = vKrB.zw;
float r = length(q);
// distance past each ribbon kerb line into that road (> 0 = over the ribbon)
float inA = dot(q, nA) - R;
float inB = dot(q, nB) - R;
float fw = max(fwidth(r), 0.015);
// asphalt: outside the kerb arc, and not over either ribbon's opaque interior (its feather + kerb trim band
// lie within ~1 m of its edge and are covered too)
float over = max(inA, inB);
float asphalt = smoothstep(0.0, 0.3 + fw, r - R) * (1.0 - smoothstep(0.9, 1.0 + fw, over));
// arm colours (same tones as the road ribbons), blended across the bisector
vec3 colS = vec3(0.112, 0.120, 0.136);
vec3 colC = vec3(0.072, 0.080, 0.095);
vec3 colM = vec3(0.056, 0.062, 0.075);
vec3 colE = vec3(0.046, 0.052, 0.064);
vec3 cA = clsA > 2.5 ? colE : (clsA > 1.5 ? colM : (clsA > 0.5 ? colC : colS));
vec3 cB = clsB > 2.5 ? colE : (clsB > 1.5 ? colM : (clsB > 0.5 ? colC : colS));
vec3 baseCol = mix(cA, cB, smoothstep(-1.0, 1.0, inB - inA));
vec2 rwp = vKrWorldPos.xz;
float camDistR = length(vViewPosition);
float grainFade = 1.0 - smoothstep(14.0, 58.0, camDistR);
float coarseTex = nusVNoise(rwp * 0.35);
float fineTex = nusVNoise(rwp * 4.5) * 0.6 + nusVNoise(rwp * 13.0) * 0.4;
baseCol *= 0.94 + coarseTex * 0.12;
baseCol *= 1.0 + (fineTex - 0.5) * 0.16 * grainFade;
// LTA type I double yellow lines round the arc, only between the two tangent rays
float crossAB = nA.x * nB.y - nA.y * nB.x;
float wedge = step(0.0, (nA.x * q.y - nA.y * q.x) * crossAB) * step(0.0, (q.x * nB.y - q.y * nB.x) * crossAB);
float y1 = 1.0 - smoothstep(max(0.05 - fw, 0.0), 0.05 + fw, abs(r - R - 0.45));
float y2 = 1.0 - smoothstep(max(0.05 - fw, 0.0), 0.05 + fw, abs(r - R - 0.70));
float markFade = 1.0 - smoothstep(0.22, 0.65, fw);
// only campus-class arms (class 1) carry the lines; accesses onto public roads (class 2 x service 0) get none
float campusArm = max(1.0 - step(0.5, abs(clsA - 1.0)), 1.0 - step(0.5, abs(clsB - 1.0)));
float yellow = max(y1, y2) * 0.9 * wedge * markFade * campusArm;
vec3 yellowPaint = vec3(0.85, 0.62, 0.14);
diffuseColor.rgb = mix(baseCol, yellowPaint, yellow);
diffuseColor.a = max(asphalt, yellow);`
        );
      applyTerrainCut(shader, 'vKrWorldPos');
    };
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'nus-kerb-returns';
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.renderOrder = 8.5;
    return mesh;
  }

  /**
   * Batched 3D vector pedestrian footpaths, NUS covered walkways, cycleways & steps
   * with analytical concrete paving slab joints, stair treads & smooth borders.
   */
  private buildVectorPathsMesh(): THREE.Mesh | null {
    const pathSpec: Partial<Record<RoadKind, { order: number; kind: number; yOff: number }>> = {
      footway: { order: 0, kind: 0.0, yOff: 0.082 },
      cycleway: { order: 1, kind: 2.0, yOff: 0.085 },
      steps: { order: 2, kind: 3.0, yOff: 0.087 },
      covered: { order: 3, kind: 1.0, yOff: 0.089 },
    };

    const paths: RoadDef[] = [];
    for (let i = 0; i < this.world.roads.length; i++) {
      const r = this.world.roads[i];
      if (r.tunnel || r.bridge || r.pts.length < 2) continue;
      if (r.kind === 'steps' && this.stairIds.has(r.id)) continue; // drawn as tread flights
      if (r.kind === 'steps' && r.landmark) continue; // a landmark builds this flight itself
      if (r.kind === 'steps' && (r.indoor || r.underground)) continue; // OSM: inside / below ground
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

    this.drapeUnderStairs = true;
    for (let i = 0; i < paths.length; i++) {
      const p = paths[i];
      const spec = pathSpec[p.kind]!;
      this.appendRoadRibbon(
        p.pts,
        // switchback legs (road_overrides.json switchback) keep their narrow leg width so side-by-side
        // legs abut instead of overlapping (z-fighting) as stairs.ts does for their treads
        p.switchback ? p.width : Math.max(p.width, 2.2),
        spec.yOff,
        p.kind === 'footway' && p.surface === 'brick' ? 4.0 : spec.kind,
        positions,
        normals,
        uvs,
        metas,
        indices,
        tmpNormal
      );
    }
    this.drapeUnderStairs = false;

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
      polygonOffsetFactor: -7,
      polygonOffsetUnits: -11,
    });

    mat.customProgramCacheKey = () => 'nus-vector-path-v2';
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
} else if (pathKind > 3.5) {
  // Brick-paved kerbside footpath (world.roads surface 'brick', enrich_world.py apply_kerbside_footpaths; the AS 5
  // photo references/isb-stops/ref_01.jpg): red clay pavers in stretcher bond (~200 x 100 mm, size low confidence)
  // between grey concrete edging strips on both sides
  float bx = u * pathW / 0.1;            // course across the path, 100 mm
  float row = floor(bx);
  float by = v / 0.2 + 0.5 * mod(row, 2.0); // 200 mm pavers along the path, half-bond offset per course
  float pid = nusHash21(vec2(row, floor(by)));
  col = vec3(0.47, 0.21, 0.15) * (0.9 + pid * 0.2 + (microGrain - 0.5) * 0.10 * detailFade);
  float fbx = fract(bx), fby = fract(by);
  float jx = min(fbx, 1.0 - fbx) * 0.1, jy = min(fby, 1.0 - fby) * 0.2;
  float jointFade = 1.0 - smoothstep(6.0, 22.0, camDistP);
  float pJoint = (1.0 - smoothstep(0.004, 0.008 + fwM, min(jx, jy))) * jointFade;
  col = mix(col, vec3(0.30, 0.25, 0.21), pJoint * 0.55);
  float edging = 1.0 - smoothstep(0.28, 0.31 + fwM, edgeDistM);
  col = mix(col, vec3(0.50, 0.48, 0.44) * (1.0 + (microGrain - 0.5) * 0.08), edging);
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
      applyTerrainCut(shader, 'vPathWorldPos');
    };

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'nus-vector-paths';
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.renderOrder = 7;
    return mesh;
  }

  /**
   * Crisp triangulated & terrain-draped translucent turquoise water & swimming pool
   * meshes with animated view-space normal shimmer (respecting OSM holes).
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

      const step =
        this.patches.length > 0
          ? this.patchStep(Math.min(ax, bx, cx), Math.min(az, bz, cz), Math.max(ax, bx, cx), Math.max(az, bz, cz))
          : Infinity;
      if (
        (maxEdge > LANDUSE_SUBDIV_M && depth < LANDUSE_MAX_SUBDIV_DEPTH) ||
        (maxEdge > step && depth < PATCH_MAX_SUBDIV_DEPTH)
      ) {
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

      // Ensure +Y upward winding in XZ plane: (bz-az)*(cx-ax) - (bx-ax)*(cz-az) >= 0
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

      const contour = cleanPolygonRing(lu.poly);
      if (contour.length < 3) continue;

      const holes: THREE.Vector2[][] = [];
      if (lu.holes && lu.holes.length > 0) {
        for (let h = 0; h < lu.holes.length; h++) {
          const cleanHole = cleanPolygonRing(lu.holes[h]);
          if (cleanHole.length >= 3) holes.push(cleanHole);
        }
      }

      const faces = THREE.ShapeUtils.triangulateShape(contour, holes);
      if (faces.length === 0) continue;

      const allPts: THREE.Vector2[] = contour.slice();
      for (let h = 0; h < holes.length; h++) {
        const hole = holes[h];
        for (let k = 0; k < hole.length; k++) {
          allPts.push(hole[k]);
        }
      }

      const kindVal = lu.kind === 'pool' ? 1.0 : 0.0;
      const yOff = lu.kind === 'pool' ? 0.073 : 0.071;

      for (let f = 0; f < faces.length; f++) {
        const [i0, i1, i2] = faces[f];
        const p0 = allPts[i0];
        const p1 = allPts[i1];
        const p2 = allPts[i2];
        if (!p0 || !p1 || !p2) continue;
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
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -9,
    });

    mat.customProgramCacheKey = () => 'nus-vector-water-v2';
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
    mesh.renderOrder = 6;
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

    const cInner = new THREE.Color('#588542');
    const cHill = new THREE.Color('#376130');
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

      // Ring 0: exact border seam tucked cleanly under base terrain edge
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
