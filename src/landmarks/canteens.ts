import * as THREE from 'three';
import type { ColliderBox, LandmarkBuildResult, TerrainQuery, WorldData } from '../types';
import {
  addExtrudedPoly,
  addFacadeWalls,
  addFlatPoly,
  clipPolyHalfPlane,
  clipPolyToConvex,
  createFacadeMaterial,
  distToPolyEdges,
  localToWorldXZ,
  makeRotatedBoxCollider,
  makePolygonCollider,
  offsetPoly,
  pointInPoly,
  rectPoly,
  signedAreaXZ,
  type GlowTarget,
} from './geom';

/**
 * Walk-in NUS canteen interiors: open-sided, roofed hawker-style halls with a stall row
 * (illuminated signboards + menu boards from one canvas atlas), counters, tray return,
 * instanced table sets, pillars, slowly turning ceiling fans and fluorescent tubes.
 *
 * Kent Ridge is hilly (6–8 m of fall across each footprint), so floors, ceilings and roofs
 * follow the terrain rather than sitting on one flat datum. Stall rows are anchored on the
 * named canteen NPCs in src/game/content.ts (Auntie Mei, Auntie Rosie, Uncle Seng): each NPC
 * stands at row-local (0, 0) behind their counter, facing customers along the NPC's yaw.
 *
 * Draw calls per canteen: floor, roof shell, stalls+fixtures, signs/menus atlas, tables,
 * pillars, fans, light tubes (8) — plus 2 for Frontier's upper storeys and 1 for its canopy.
 */

type P2 = [number, number];

interface StallRowSpec {
  /** Row origin (an NPC position) and yaw (NPC facing; row-local +Z points at customers). */
  ox: number;
  oz: number;
  rotY: number;
  /** Explicit stall names by slot index (slot k is centred at row-local x = k * STALL_W). */
  named: Record<number, string>;
  /** Names used, in order, for the remaining slots. */
  fill: string[];
}

interface CanteenSpec {
  id: string;
  title: string;
  replaceIds: string[];
  /** Open halls: the hall polygon. Indoor halls take theirs from the host carve. */
  footprint?: P2[];
  /** Stall row anchored on a named NPC; indoor halls derive one along their partition wall. */
  row?: StallRowSpec;
  /** Fill names for a derived row. */
  fill?: string[];
  /** Clear height from floor to ceiling (open halls). */
  ceilH: number;
  floorTint: number;
  stoolColor: number;
  /** Point the outside name sign should face. */
  signToward: P2;
  /** Optional solid upper storeys sitting on the hall (Frontier). */
  upper?: { poly: P2[]; height: number };
  /** Optional open canopies on posts (replacing a generic OSM shelter that overlapped the hall). */
  canopies?: { polys: P2[][]; height: number };
  /**
   * Hillside terraces: the footprint is split by lines perpendicular to the uphill direction
   * (ux, uz) at projections `cuts` (ascending). Every band is a level podium deck at the
   * highest DTM point under it (so the slope never pokes through), joined by stairs at
   * `stairsAt` (fractions along each cut) and stepped down to the ground on its open edges.
   * Cuts sit on stall-slot boundaries so no stall straddles a step. The DTM is a 23 m grid,
   * so band floor heights are approximate (low confidence); the real halls are level floors.
   */
  terraces?: { ux: number; uz: number; cuts: number[]; stairsAt: number[] };
  /**
   * The lowest terrace is one level balcony hanging over the slope, under a flat roof shared by all
   * the terraces: `rise` above the ground at `road`, and a stair from `foot` by the road up to `landing`, reached at `top`.
   */
  balcony?: { road: P2; rise: number; landing: P2[]; top: P2; foot: P2 };
  /**
   * Enclosed, air-conditioned hall carved out of a host building (see planCanteenCarve).
   * `doorsAt`: sourced entrance points (e.g. OSM entrance nodes); each becomes a door on the
   * nearest outer wall of the hall instead of the automatic door plan.
   */
  indoor?: {
    carveKey: string;
    doorsAt?: P2[];
    /** No doors in the hall's outer walls (it is entered through another carve, e.g. a passage). */
    noOuterDoors?: boolean;
    /** Name sign over an opening that isn't a planned door: point on the wall + outward normal. */
    signAt?: { x: number; z: number; nx: number; nz: number; len?: number };
  };
  /** Only these row slots get stalls (explicit rows); the last one is the tray return. */
  slots?: number[];
}

// ---------------------------------------------------------------------------
// Host carving: canteens inside other landmarks' ground floors
// ---------------------------------------------------------------------------

export interface HalfPlane {
  px: number;
  pz: number;
  nx: number;
  nz: number;
}

export interface CanteenCarve {
  key: string;
  cuts: HalfPlane[];
  /** The hall polygon (host L1 polygon clipped by every cut). */
  hall: P2[];
  floorY: number;
  ceilY: number;
  /** Underside of the host structure above the hall. */
  slabTop: number;
  /** How far the host's L1 wall line is recessed from its outer polygon (colonnades). */
  hostInset: number;
  /** The host's outer footprint. */
  hostPoly: P2[];
  /**
   * Footprint whose wall frame / centroid the interior builders lay out in (default hostPoly):
   * the CLB host is the main block merged with the Chinese Library, but its Level 1 layout keeps
   * the main block's frame so the column grid etc. stay put.
   */
  framePoly?: P2[];
  inside(poly: P2[]): P2[];
  outside(poly: P2[]): P2[][];
}

/**
 * Cut lines per canteen. Chosen (scripts/notes in the agent report) where the DTM under the
 * host is flat enough for one level floor near the canteen marker with level-ish entries.
 */
const CARVE_DEFS: Record<
  string,
  {
    cuts: HalfPlane[];
    minClear?: number;
    fallbackClear?: number;
    /** Extra cuts limiting where the floor level is sampled (rest of the hall is dug in). */
    floorCuts?: HalfPlane[];
    /** Hide the ground above the floor inside the hall and make the hall a ground pad. */
    cutTerrain?: boolean;
    /**
     * 'min': open the volume down to the lowest ground in the hall (the caller builds its own
     * floors/steps inside), instead of up to the highest ground.
     */
    floorAt?: 'min';
    /** Smallest hall area accepted (default 60 m2). */
    minArea?: number;
  }
> = {
  // Fine Food: OSM food court w1166270741 (amenity=food_court, level 0), which lies wholly
  // inside the Create Tower footprint (w125842215) on its Town Plaza side. Its three inner
  // walls are these lines (NW wall n9876332635-n10847824866, SW wall through entrance
  // n11153264943, NE wall n10847824866-n1396652492, nudged 0.25 m out so the tower's own
  // outline makes the stretch facing the plaza notch an outer wall); the fourth side is the
  // tower's curved outer wall facing the covered Town Plaza.
  'fine-food': {
    cuts: [
      { px: -324.03, pz: -814.54, nx: 0.5655, nz: -0.8249 },
      { px: -309.95, pz: -832.91, nx: 0.7935, nz: 0.6082 },
      { px: -302.494, pz: -799.754, nx: -0.7828, nz: -0.6224 },
    ],
    minClear: 4.0,
  },
  // Not a canteen: the covered Town Plaza (OSM r15314907, building=roof + highway=pedestrian)
  // west of x = -284: its north-west arm, the spine in front of Fine Food and the notch by the
  // Create Tower entrance are an open covered plaza on the ground (utown.ts), not a closed L1.
  'town-plaza-open': { cuts: [{ px: -284, pz: 0, nx: -1, nz: 0 }], floorAt: 'min' },
  // Flavours @UTown: OSM food court w1187504674 (amenity=food_court, level=1; its stall nodes carry
  // level:ref=2, i.e. SRC Level 2) in the Stephen Riady Centre's central bar, above the level-0
  // shops facing Town Green (Super Snacks w438349841, Bookhaven, Hair Destination...). Three inner
  // walls are its edges (NE end A-B, the long inner wall B-C-D-E, straight to 0.35 m, SW end E-F);
  // the fourth side is the SRC's own outer wall facing Town Green. The floor is forced by utown.ts
  // (level 1 is at the grade of College Avenue West / the north notch, not the ground under it).
  flavours: {
    cuts: [
      { px: -356.37, pz: -867.44, nx: -0.8054, nz: -0.5928 },
      { px: -373.46, pz: -844.22, nx: 0.598, nz: -0.8015 },
      { px: -443.62, pz: -896.56, nx: 0.6414, nz: 0.7672 },
    ],
    cutTerrain: true,
  },
  // ... and the passage into it from the tip of the SRC's open north notch (off College Avenue West),
  // where OSM's indoor corridor w438349837 runs from the notch into the food court: 2.3 m wide (the
  // notch's own width at its tip, (-388.11, -847.06)-(-390.03, -848.67); a wider band would take in
  // host strips either side of the concave notch, which the half-plane clipper can't split),
  // square to the hall's inner wall, from that tip line to 0.6 m into the hall.
  'flavours-entry': {
    cuts: [
      { px: -389.99, pz: -848.56, nx: 0.8015, nz: 0.598 },
      { px: -388.15, pz: -847.18, nx: -0.8015, nz: -0.598 },
      { px: -389.07, pz: -847.87, nx: 0.598, nz: -0.8015 },
      { px: -373.1, pz: -844.7, nx: -0.598, nz: 0.8015 },
    ],
    cutTerrain: true,
    minArea: 12,
  },
  // ... and the SRC level-1 space on the far side of the hall's inner wall, where OSM puts both hall
  // entrances on that wall (main n11260211023, door=no, wheelchair=yes, at 33.4 m along it from B; door
  // n11260211022 at 78.3 m) and level-1 rooms beyond (toilets n8071633688 level 1, UTown Auditorium 2
  // n5870572392 = UT25-01-19 per UCI's auditorium list, ATM n1396652467). No floor plan was found, so the
  // lobby is the smallest space that joins both doors to the passage: a 4 m band along the wall (frame
  // u along B->E, n into the hall; 0.3 m of wall kept), u 13.4-80.5 (low confidence). The terrain cut
  // and ground pad are added by utown.ts (one polygon for the band and both openings).
  'flavours-lobby': {
    cuts: [
      { px: -376.03, pz: -840.77, nx: 0.598, nz: -0.8015 },
      { px: -373.64, pz: -843.98, nx: -0.598, nz: 0.8015 },
      { px: -384.2, pz: -852.23, nx: -0.8015, nz: -0.598 },
      { px: -437.98, pz: -892.36, nx: 0.8015, nz: 0.598 },
    ],
  },
  // The two openings through that 0.3 m wall (n -0.5..0.6): the main entrance is an open 2.4 m gap
  // centred 0.1 m short of the node (u 32.1-34.5) so it stays clear of the chicken rice stall's back;
  // the west door is centred on n11260211022 (u 77.1-79.5).
  'flavours-door-main': {
    cuts: [
      { px: -373.76, pz: -843.82, nx: 0.598, nz: -0.8015 },
      { px: -373.1, pz: -844.7, nx: -0.598, nz: 0.8015 },
      { px: -399.19, pz: -863.42, nx: -0.8015, nz: -0.598 },
      { px: -401.11, pz: -864.85, nx: 0.8015, nz: 0.598 },
    ],
    minArea: 1,
  },
  'flavours-door-west': {
    cuts: [
      { px: -373.76, pz: -843.82, nx: 0.598, nz: -0.8015 },
      { px: -373.1, pz: -844.7, nx: -0.598, nz: 0.8015 },
      { px: -435.26, pz: -890.33, nx: -0.8015, nz: -0.598 },
      { px: -437.18, pz: -891.76, nx: 0.8015, nz: 0.598 },
    ],
    minArea: 1,
  },
  // ... and the east access: OSM's two level-1 footways from the east end both end on the SRC's east
  // face (n4369032386 (-345.98, -855.72), bridge w1317516794 from the top of steps w439272336, level
  // 0;1, up from Town Green; n10591242272 (-353.13, -845.85), bridge w1136122284 from Create Tower).
  // That face runs parallel to the hall's NE end A-B, 15.35 m out. No entrance / door node and no
  // indoor ways are mapped there, so the way in is inferred: a 4 m passage square to A-B (frame t
  // along A->B, m out from the hall), t 7.4-11.4 (centred on the face), from 0.6 m into the hall
  // out through the face (low confidence; utown.ts adds the cut, pad, lining and steps).
  'flavours-east': {
    cuts: [
      { px: -360.757, pz: -861.48, nx: -0.5928, nz: 0.8054 },
      { px: -363.128, pz: -858.258, nx: 0.5928, nz: -0.8054 },
      { px: -356.853, pz: -867.796, nx: 0.8054, nz: 0.5928 },
    ],
    minArea: 20,
  },
  // Not a canteen: the outdoor stair round the SRC's east tip (utown.ts). OSM steps w439272336
  // (level 0;1) climb from Town Green at A (-353.26, -870.12) along the south-east face to
  // (-349.57, -857.81), where bridge w1317516794 crosses to the east tip; 2/3 of the flight lies
  // inside the SRC outline. A 2014 Commons photo (references/utown-create-plaza/ref_04.jpg) shows a
  // curved white wall rising round that tip, so the outline takes in an outdoor stair. Frame: s
  // along the steps from A (d = (0.2872, 0.9579)), c across toward the interior (m = (-0.9579,
  // 0.2872)); open for c <= 1.6 (the stair's 2.8 m plus a margin) and s <= 15.2 (past the top
  // landing, short of the Flavours east passage). Opened down to the lowest ground.
  'src-east-stair': {
    cuts: [
      { px: -354.793, pz: -869.66, nx: 0.9579, nz: -0.2872 },
      { px: -348.895, pz: -855.559, nx: -0.2872, nz: -0.9579 },
    ],
    floorAt: 'min',
    minArea: 10,
  },
  // COM3 (r15780831_0), the south wing toward COM2
  'the-terrace': { cuts: [{ px: 0, pz: 245, nx: 0, nz: 1 }] },
  // Techno Edge enclosed block (w730959512, rebuilt here): 10 m strip along the open hall
  'techno-edge-aircon': { cuts: [{ px: -542.95, pz: -167.75, nx: 0.908, nz: -0.418 }], fallbackClear: 4.3 },
  // Not a canteen: Central Library Level 1 (src/landmarks/library.ts), in the main block
  // (w54583490)'s own frame (walls at 18.98 deg; u = along-x axis, v = along-z axis):
  //  - v <= 125: the CL Forum glass wall. Both OSM L1 entrance nodes sit on this line (main
  //    entrance n(-361, 9) "facing CL Forum" and the Kent Ridge Crescent one at (-397, -4)), and
  //    the CL map 2024 draws them on one straight wall; south of it is the open Forum (OSM node
  //    "Central Forum", vending machines, ATM), not library floor.
  //  - v >= 69: the narrow north lobe sits on higher ground.
  // The east arm (u > -350, toward the "facing park" entrance) sits on DTM 1-5 m above the
  // west part's floor, so the floor level is taken from the west part only (floorCuts) and the
  // ground above it is cut away (cutTerrain).
  'clb-l1': {
    cuts: [
      { px: -381.08, pz: 1.12, nx: 0.3252, nz: -0.9456 },
      { px: -362.87, pz: -51.84, nx: -0.3252, nz: 0.9456 },
    ],
    floorCuts: [{ px: -363.49, pz: -19.27, nx: -0.9456, nz: -0.3252 }],
    cutTerrain: true,
  },
  // Not a canteen: the open CL Forum under the same block (library.ts buildClbForum), south of
  // the Level 1 glass wall (v >= 125) to v <= 150. Opened down to the lowest ground (the west
  // side, ~3 m below Level 1); the forum builds its own level deck at the Level 1 floor and steps.
  'clb-forum': {
    cuts: [
      { px: -381.08, pz: 1.12, nx: -0.3252, nz: 0.9456 },
      { px: -379.74, pz: 28.02, nx: 0.3252, nz: -0.9456 },
    ],
    floorAt: 'min',
  },
  // The forum's south part (library.ts buildClbForumSouth), v 150-170.6 west of frame u = 32.2
  // (my u, = the lift lobby's east wall): OSM bleachers w1202236080 (indoor seating area) rising
  // south beside the indoor aisle steps w1201226902 (incline up southward), the top walkway
  // (footways w1201226906 / w1285164874) and the 2 lifts (OSM elevator nodes, level 1;4).
  'clb-forum-s': {
    cuts: [
      { px: -379.74, pz: 28.02, nx: -0.3252, nz: 0.9456 },
      { px: -395.91, pz: 44.24, nx: 0.3252, nz: -0.9456 },
      { px: -362.01, pz: 44.69, nx: -0.9456, nz: -0.3252 },
    ],
    floorAt: 'min',
  },
  // ... and the second indoor flight (w1201226905, up southward) from the top walkway to the
  // south face (v 178.3), where the footway w1201226901 enters the building to the south.
  'clb-forum-s2': {
    cuts: [
      { px: -395.91, pz: 44.24, nx: -0.3252, nz: 0.9456 },
      { px: -369.33, pz: 52.75, nx: 0.9456, nz: 0.3252 },
      { px: -366.68, pz: 53.66, nx: -0.9456, nz: -0.3252 },
    ],
    floorAt: 'min',
    minArea: 12,
  },
  // ... and Level 1 north of the east arm, in the Chinese Library block (w140087374, merged into
  // the CLB host in central.ts): the CL map 2024 draws it as one floor with the hall above, with
  // the CALR in its north-west corner beside the RBR and NUS Co-op on its east side. Here: the part
  // north of the 'clb-l1' line v = 69 (that hall already takes v 69-96 of the block), east of the
  // block's west wall u = -349.9 (the RBR north lobe beyond stays solid). The DTM is 6-8 m above
  // the Level 1 floor there, so the floor is forced to the 'clb-l1' level (central.ts) and the
  // ground above is cut away.
  'clb-l1-ne': {
    cuts: [
      { px: -362.87, pz: -51.84, nx: 0.3252, nz: -0.9456 },
      { px: -350.28, pz: -57.01, nx: 0.9456, nz: 0.3252 },
    ],
    cutTerrain: true,
  },
  // Not a canteen: COM1 Level 1 lobby (src/landmarks/com1.ts). A 25 x 15 m strip behind the
  // Computing Drive (south-west) face, t = 8..33 m along it from vertex (-301.09, 199.57).
  'com1-l1': {
    cuts: [
      { px: -289.44, pz: 190.12, nx: -0.777, nz: 0.63 },
      { px: -296.05, pz: 205.79, nx: 0.63, nz: 0.777 },
      { px: -280.3, pz: 225.21, nx: -0.63, nz: -0.777 },
    ],
  },
};

const carveRegistry = new Map<string, CanteenCarve>();

function clipAll(poly: P2[], cuts: HalfPlane[]): P2[] {
  let r = poly;
  for (const c of cuts) {
    if (r.length < 3) break;
    r = clipPolyHalfPlane(r, c.px, c.pz, c.nx, c.nz);
  }
  return r;
}

function polyArea(poly: P2[]): number {
  return Math.abs(signedAreaXZ(poly));
}

/**
 * Plans a canteen hall inside a host building. Hosts call this while building, then use
 * extrudeAroundCarve / collidersAroundCarve so their mass and colliders skip the hall volume.
 * floorY = max(host datum, highest terrain in the hall + 5 cm) so the DTM never pokes
 * through; the ceiling is the first host slab at least `minClear` above the floor.
 */
export function planCanteenCarve(
  key: string,
  hostPoly: P2[],
  terrain: TerrainQuery,
  slabs: number[],
  opts: { minFloor: number; hostInset?: number; slabTop?: number; floorY?: number }
): CanteenCarve | null {
  const def = CARVE_DEFS[key];
  if (!def) return null;
  const cuts = def.cuts;
  const inset = opts.hostInset ?? 0;
  const l1 = inset > 0 ? offsetPoly(hostPoly, -inset) : hostPoly;
  const hall = clipAll(l1, cuts);
  if (hall.length < 3 || polyArea(hall) < (def.minArea ?? 60)) return null;
  let maxT = -Infinity;
  let minT = Infinity;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  const sampleArea = def.floorCuts ? clipAll(hall, def.floorCuts) : hall;
  if (sampleArea.length < 3) return null;
  for (const [x, z] of sampleArea) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
    maxT = Math.max(maxT, terrain.getGroundHeight(x, z));
    minT = Math.min(minT, terrain.getGroundHeight(x, z));
  }
  for (let x = minX; x <= maxX; x += 1.5) {
    for (let z = minZ; z <= maxZ; z += 1.5) {
      if (!pointInPoly(x, z, sampleArea)) continue;
      const t = terrain.getGroundHeight(x, z);
      maxT = Math.max(maxT, t);
      minT = Math.min(minT, t);
    }
  }
  const floorY = opts.floorY ?? (def.floorAt === 'min' ? minT - 0.3 : Math.max(opts.minFloor, maxT + 0.05));
  const minClear = def.minClear ?? 3.4;
  let slabTop = opts.slabTop ?? NaN;
  if (!Number.isFinite(slabTop)) for (const sl of [...slabs].sort((a, b) => a - b)) {
    if (sl >= floorY + minClear) {
      slabTop = sl;
      break;
    }
  }
  if (!Number.isFinite(slabTop)) {
    if (!def.fallbackClear) return null;
    slabTop = floorY + def.fallbackClear + 0.12;
  }
  const carve: CanteenCarve = {
    key,
    cuts,
    hall,
    floorY,
    ceilY: slabTop - 0.12,
    slabTop,
    hostInset: inset,
    hostPoly,
    inside: (poly) => clipAll(poly, cuts),
    outside: (poly) => {
      const out: P2[][] = [];
      for (let i = 0; i < cuts.length; i++) {
        let r = clipAll(poly, cuts.slice(0, i));
        const c = cuts[i];
        if (r.length >= 3) r = clipPolyHalfPlane(r, c.px, c.pz, -c.nx, -c.nz);
        if (r.length >= 3 && polyArea(r) > 0.5) out.push(r);
      }
      return out;
    },
  };
  if (def.cutTerrain) {
    terrain.addTerrainCuts?.([{ poly: hall, y: floorY - 0.04 }]);
    terrain.addGroundPads?.([{ poly: hall, y: floorY }]);
  }
  carveRegistry.set(key, carve);
  return carve;
}

/** One carve, several (applied in turn), or none. */
export type CarveArg = CanteenCarve | null | (CanteenCarve | null)[];

function carveList(c: CarveArg): CanteenCarve[] {
  if (Array.isArray(c)) return c.filter((x): x is CanteenCarve => !!x);
  return c ? [c] : [];
}

/** True when (x, z) lies inside any of the carves' halls (by their cut lines). */
export function inAnyCarve(carve: CarveArg, x: number, z: number): boolean {
  return carveList(carve).some((c) => c.cuts.every((h) => (x - h.px) * h.nx + (z - h.pz) * h.nz >= 0));
}

/** True when (x, z) lies on any of the carves' cut lines. */
export function onAnyCarveCut(carve: CarveArg, x: number, z: number): boolean {
  return carveList(carve).some((c) => c.cuts.some((h) => Math.abs((x - h.px) * h.nx + (z - h.pz) * h.nz) < 0.05));
}

/** Pieces of poly outside every carve's hall. */
export function outsideCarves(carve: CarveArg, poly: P2[]): P2[][] {
  let pieces: P2[][] = [poly];
  for (const c of carveList(carve)) pieces = pieces.flatMap((p) => c.outside(p));
  return pieces;
}

/** addExtrudedPoly that leaves the carves' hall volumes empty. */
export function extrudeAroundCarve(
  parent: THREE.Object3D,
  poly: P2[],
  holes: P2[][] | undefined,
  y0: number,
  y1: number,
  mat: THREE.Material,
  carve: CarveArg,
  castShadow = true,
  receiveShadow = true
): void {
  const [c, ...rest] = carveList(carve);
  if (!c) {
    addExtrudedPoly(parent, poly, holes, y0, y1, mat, castShadow, receiveShadow);
    return;
  }
  if (y1 <= c.floorY || y0 >= c.slabTop) {
    extrudeAroundCarve(parent, poly, holes, y0, y1, mat, rest, castShadow, receiveShadow);
    return;
  }
  if (y0 < c.floorY) extrudeAroundCarve(parent, poly, holes, y0, c.floorY, mat, rest, castShadow, receiveShadow);
  for (const piece of c.outside(poly)) {
    extrudeAroundCarve(parent, piece, undefined, Math.max(y0, c.floorY), Math.min(y1, c.slabTop), mat, rest, castShadow, receiveShadow);
  }
  if (y1 > c.slabTop) extrudeAroundCarve(parent, poly, holes, c.slabTop, y1, mat, rest, castShadow, receiveShadow);
}

/** makePolygonCollider split so the carves' hall volumes are open (below part is walkable floor). */
export function collidersAroundCarve(
  id: string,
  poly: P2[],
  y0: number,
  y1: number,
  carve: CarveArg,
  opts?: { isRoof?: boolean; isClimbable?: boolean }
): ColliderBox[] {
  const [c, ...rest] = carveList(carve);
  if (!c) return [makePolygonCollider(id, poly, y0, y1, opts)];
  if (y1 <= c.floorY || y0 >= c.slabTop) return collidersAroundCarve(id, poly, y0, y1, rest, opts);
  const out: ColliderBox[] = [];
  if (y0 < c.floorY) out.push(...collidersAroundCarve(`${id}-below`, poly, y0, c.floorY, rest, { isRoof: true }));
  c.outside(poly).forEach((piece, i) => {
    out.push(...collidersAroundCarve(`${id}-side${i}`, piece, Math.max(y0, c.floorY), Math.min(y1, c.slabTop), rest, opts));
  });
  if (y1 > c.slabTop) out.push(...collidersAroundCarve(`${id}-above`, poly, c.slabTop, y1, rest, opts));
  return out;
}

const STALL_W = 3.2;
const STALL_BACK = -3.0;
const COUNTER_FRONT = 1.05;
const STALL_TOP = 3.3;

// Footprints were derived from the OSM building polygons (world.json) unioned with a strip
// that contains each NPC's stall row; Techno Edge's open seating hall sits beside the OSM
// building (kept as the enclosed block) around the canteen marker where Auntie Mei stands.
const SPECS: CanteenSpec[] = [
  {
    id: 'techno-edge',
    title: 'TECHNO EDGE',
    replaceIds: [],
    footprint: [
      [-525.07, -151.78],
      [-516.73, -173.21],
      [-495.86, -165.1],
      [-504.19, -143.66],
    ],
    row: {
      ox: -519,
      oz: -158,
      rotY: 1.2,
      named: { 0: 'Chicken Rice', [-1]: 'Mixed Veg Rice', [-2]: 'Western', 1: 'Ban Mian' },
      fill: ['Yong Tau Foo', 'Indian', 'Drinks', 'Malay'],
    },
    // DTM falls ~16% across the hall (4 m); the row runs uphill, so cut every 2 slots
    // (6.4 m) from the slot boundary beside Auntie Mei's stall (p = -102.0).
    terraces: { ux: 0.466, uz: -0.885, cuts: [-106.8, -100.4, -94.0], stairsAt: [0.62] },
    ceilH: 4.6,
    floorTint: 0xd8d2c6,
    stoolColor: 0x2f8f83,
    signToward: [-480, -150],
  },
  {
    id: 'the-deck',
    title: 'THE DECK',
    replaceIds: ['w140087193'],
    footprint: [
      [-409.17, 231.59], [-408.05, 193.36], [-408.99, 191.88], [-415.47, 196.38],
      [-419.65, 191.9], [-428.91, 186.83], [-436.36, 184.74], [-447.11, 188.32],
      [-455.77, 194.29], [-465.32, 197.87], [-459.91, 212.35], [-457.56, 219.37],
      [-466.81, 229.81], [-456.67, 237.87], [-449.5, 242.34], [-439.65, 244.74],
      [-426.51, 242.94], [-417.86, 239.66], [-411.59, 232.2], [-412.26, 231.5],
    ],
    row: {
      ox: -412,
      oz: 212,
      rotY: -1.6,
      named: { 0: 'Drinks', 1: 'Yong Tau Foo', [-1]: 'Western', 2: 'Mala Xiang Guo' },
      fill: ['Chicken Rice', 'Malay', 'Japanese', 'Korean', 'Indian', 'Mixed Veg Rice', 'Vegetarian'],
    },
    ceilH: 5.2,
    // Uphill is ~north (least-squares fit of the DTM over the footprint); the decks step up
    // towards AS1/AS3. Cuts sit on stall-slot boundaries either side of Auntie Rosie's stall
    // (p = -303.3); the top two keep the earlier upper-deck split.
    terraces: { ux: 0.236, uz: -0.972, cuts: [-314.3, -301.7, -291], stairsAt: [0.28, 0.7] },
    // Street View, Computing Drive, Dec 2022 (pano at -414, 258): the front is one balcony about 8 m
    // above the road, with a railed stair up to its south-east corner. Measured from that single
    // view and the OSM outline, so heights are good to about a metre.
    balcony: {
      road: [-414, 258],
      rise: 8,
      landing: [[-409.5, 237], [-410.9, 235.4], [-414.3, 235.4], [-411.59, 232.2], [-408, 234.4]],
      top: [-410.2, 236.2],
      foot: [-421.5, 245.8],
    },
    floorTint: 0xcfc6b6,
    stoolColor: 0xd9682b,
    signToward: [-440, 270],
  },
  {
    id: 'frontier',
    title: 'FRONTIER',
    replaceIds: ['w141910213', 'w874067395'],
    footprint: [
      [432.69, 14.57], [435.58, 18.8], [433.12, 20.02], [443.7, 41.91], [460.86, 32.96],
      [492.65, 33.11], [498.32, 18.03], [510.86, 22.81], [516.38, 7.44], [498.02, 1.01],
      [500.86, -7.94], [482.79, -14.06], [436.97, 7.58], [438.46, 10.63],
    ],
    row: {
      ox: 437.5,
      oz: 15.4,
      rotY: 0.6,
      named: { 0: 'Mala Xiang Guo', 1: 'Chicken Rice', 2: 'Japanese' },
      fill: ['Korean', 'Mixed Veg Rice', 'Indian', 'Western', 'Drinks', 'Yong Tau Foo'],
    },
    ceilH: 5.2,
    floorTint: 0xd6d3cc,
    stoolColor: 0x2b5f9e,
    signToward: [470, 70],
    upper: {
      poly: [
        [433.12, 20.02], [441.1, 36.52], [443.7, 41.91], [460.86, 32.96], [492.65, 33.11],
        [498.32, 18.03], [502.47, 19.61], [510.86, 22.81], [516.38, 7.44], [506.27, 3.9],
        [502.83, 2.69], [499.75, 1.63], [498.02, 1.01], [500.86, -7.94], [494.02, -10.25],
        [484.59, -13.45], [482.79, -14.06], [461.51, -4.06], [459.73, -3.23], [458.4, -2.59],
        [452.99, -0.06], [450.95, 0.95], [436.97, 7.58], [439.72, 13.22], [440.77, 16.23],
      ],
      height: 26.4,
    },
    canopies: {
      polys: [
        [
          [432.85, 20.15], [423.95, 24.55], [418.24, 28.58], [402.19, 23.67], [396.82, 16.46],
          [379.79, 16.43], [374.17, 24.6], [428.21, 44.21], [440.84, 36.68],
        ],
      ],
      height: 3.5,
    },
  },
  {
    id: 'techno-edge-aircon',
    title: 'TECHNO EDGE',
    replaceIds: ['w730959512'],
    indoor: { carveKey: 'techno-edge-aircon' },
    fill: ['Western', 'Korean', 'Japanese', 'Vegetarian', 'Malay'],
    ceilH: 4.2,
    floorTint: 0xe2ddd3,
    stoolColor: 0xc23b30,
    signToward: [-480, -150],
  },
  {
    id: 'fine-food',
    title: 'FINE FOOD',
    replaceIds: [],
    // OSM entrance n11026965718 on the tower's outer wall, facing the covered Town Plaza
    indoor: { carveKey: 'fine-food', doorsAt: [[-292.6, -820.7]] },
    fill: ['Chicken Rice', 'Mala Xiang Guo', 'Korean', 'Japanese', 'Western', 'Indian', 'Malay', 'Mixed Veg Rice', 'Yong Tau Foo', 'Ban Mian', 'Drinks', 'Vegetarian'],
    ceilH: 4.2,
    floorTint: 0xd9d6d0,
    stoolColor: 0x3a3f47,
    signToward: [-330, -860],
  },
  {
    id: 'flavours',
    title: 'FLAVOURS @ UTOWN',
    replaceIds: [],
    // Entered from the north notch through the 'flavours-entry' passage (OSM corridor w438349837);
    // the sign hangs in the top of the passage's mouth at the notch tip, facing out along the notch.
    indoor: { carveKey: 'flavours', noOuterDoors: true, signAt: { x: -389.07, z: -847.87, nx: -0.598, nz: 0.8015, len: 2.8 } },
    // Stalls back onto the long inner wall (frame: +x along it from vertex B (-373.46, -844.22)
    // toward E, +z into the hall), at OSM's stall nodes' positions along it: mixed veg 11.1 m,
    // [passage 13.5-15.8], mala 19.5, noodles 23.6, Korean 29.4, [main entrance n11260211023
    // 33.4, left free], chicken rice 35.3, yong tau foo 34.8, western 34.5 (those three stand
    // 5-10 m off the wall in OSM, an island here put on along the wall: low confidence).
    row: {
      ox: -372.43,
      oz: -847.44,
      rotY: Math.atan2(0.598, -0.8015),
      named: { 3: 'Mixed Veg Rice', 6: 'Mala Xiang Guo', 7: 'Noodles', 8: 'Korean', 11: 'Chicken Rice', 12: 'Yong Tau Foo', 13: 'Western' },
      fill: [],
    },
    slots: [3, 6, 7, 8, 11, 12, 13, 14],
    ceilH: 4.2,
    floorTint: 0xd2cdc4,
    stoolColor: 0x1f8a8a,
    signToward: [-395, -835],
  },
  {
    id: 'the-terrace',
    title: 'THE TERRACE',
    replaceIds: [],
    indoor: { carveKey: 'the-terrace' },
    fill: ['Western', 'Malay', 'Indian', 'Korean', 'Chicken Rice', 'Mixed Veg Rice', 'Drinks', 'Yong Tau Foo'],
    ceilH: 4.2,
    floorTint: 0xd7d2c8,
    stoolColor: 0xe0a21f,
    signToward: [-260, 280],
  },
];

// ---------------------------------------------------------------------------
// Generic stall content (no real vendor brands)
// ---------------------------------------------------------------------------

interface StallStyle {
  sub: string;
  bg: string;
  fg: string;
  accent: string;
  menu: [string, string][];
}

const STALL_STYLES: Record<string, StallStyle> = {
  'Chicken Rice': {
    sub: 'Roasted · Steamed · Char Siew',
    bg: '#b8261f', fg: '#fff6e0', accent: '#f6c445',
    menu: [['Steamed Chicken Rice', '3.80'], ['Roasted Chicken Rice', '3.80'], ['Char Siew Rice', '4.00'], ['Add Egg', '0.80']],
  },
  'Mixed Veg Rice': {
    sub: '2 Veg 1 Meat · Curry Gravy',
    bg: '#2f7d3a', fg: '#f7fbe9', accent: '#f2d64b',
    menu: [['1 Meat 2 Veg', '3.50'], ['2 Meat 1 Veg', '4.20'], ['Fish / Prawn +', '1.50'], ['Extra Veg', '0.80']],
  },
  Western: {
    sub: 'Chicken Chop · Fish & Chips',
    bg: '#1f3a5f', fg: '#ffffff', accent: '#e94e3c',
    menu: [['Chicken Chop', '6.50'], ['Fish & Chips', '6.80'], ['Aglio Olio', '5.50'], ['Add Fries', '1.50']],
  },
  'Mala Xiang Guo': {
    sub: 'Choose Your Spice Level',
    bg: '#8e1414', fg: '#ffe6a3', accent: '#ff9b2f',
    menu: [['Veg (per 100g)', '2.20'], ['Meat (per 100g)', '3.00'], ['Spice: Mild / Med / Hot', ''], ['Rice', '0.50']],
  },
  'Yong Tau Foo': {
    sub: 'Soup · Dry · Laksa',
    bg: '#f1ece0', fg: '#7a1e12', accent: '#c7362a',
    menu: [['6 Pieces + Noodles', '4.50'], ['Extra Piece', '0.70'], ['Laksa Gravy', '0.80'], ['Dry / Soup', '']],
  },
  Drinks: {
    sub: 'Kopi · Teh · Milo · Juice',
    bg: '#f4b41a', fg: '#3a1f0b', accent: '#7a3e12',
    menu: [['Kopi / Teh', '1.20'], ['Milo Dinosaur', '2.50'], ['Lime Juice', '1.80'], ['Fresh Juice', '2.80']],
  },
  Indian: {
    sub: 'Prata · Briyani · Thosai',
    bg: '#e07a1f', fg: '#ffffff', accent: '#2a7a3a',
    menu: [['Plain Prata', '1.20'], ['Egg Prata', '1.80'], ['Chicken Briyani', '6.00'], ['Masala Thosai', '3.50']],
  },
  Malay: {
    sub: 'Nasi Padang · Mee Rebus',
    bg: '#16734f', fg: '#fff6d8', accent: '#f0c419',
    menu: [['Nasi Padang', '4.50'], ['Mee Rebus', '3.50'], ['Ayam Penyet', '5.50'], ['Teh Tarik', '1.50']],
  },
  Japanese: {
    sub: 'Don · Ramen · Katsu',
    bg: '#20232a', fg: '#ffffff', accent: '#d7263d',
    menu: [['Chicken Katsu Don', '5.80'], ['Shoyu Ramen', '6.00'], ['Teriyaki Set', '6.20'], ['Miso Soup', '1.00']],
  },
  Korean: {
    sub: 'Bibimbap · Kimchi Stew',
    bg: '#2d4f9c', fg: '#ffffff', accent: '#e8423b',
    menu: [['Bibimbap', '5.80'], ['Kimchi Jjigae', '6.00'], ['Spicy Pork Rice', '6.20'], ['Add Cheese', '1.00']],
  },
  Noodles: {
    sub: 'Fishball Noodles · Laksa',
    bg: '#8a2f1c', fg: '#fff3dc', accent: '#f2b33d',
    menu: [['Fishball Noodles', '4.00'], ['Laksa', '4.80'], ['Wanton Mee', '4.50'], ['Add Noodles', '0.50']],
  },
  'Ban Mian': {
    sub: 'Handmade Noodles · Fish Soup',
    bg: '#6b3e1f', fg: '#fff3dc', accent: '#f2b33d',
    menu: [['Ban Mian (Soup)', '4.00'], ['Dry Chilli Ban Mian', '4.50'], ['Sliced Fish Soup', '5.50'], ['Add Egg', '0.80']],
  },
  Vegetarian: {
    sub: 'Meatless Bee Hoon · Veg Rice',
    bg: '#5c8f2c', fg: '#ffffff', accent: '#f5e663',
    menu: [['Veg Bee Hoon', '2.50'], ['Veg Rice 3 Dishes', '3.50'], ['Mock Meat +', '1.00'], ['Soya Milk', '1.30']],
  },
};

// ---------------------------------------------------------------------------
// Small geometry batching helpers
// ---------------------------------------------------------------------------

export class Batch {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  private tmpN = new THREE.Matrix3();
  private v = new THREE.Vector3();

  addGeo(src: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.Color | number): void {
    const c = typeof color === 'number' ? new THREE.Color(color) : color;
    const p = src.getAttribute('position');
    const n = src.getAttribute('normal');
    const u = src.getAttribute('uv');
    const base = this.pos.length / 3;
    this.tmpN.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) {
      this.v.fromBufferAttribute(p, i).applyMatrix4(m);
      this.pos.push(this.v.x, this.v.y, this.v.z);
      this.v.fromBufferAttribute(n, i).applyMatrix3(this.tmpN).normalize();
      this.nor.push(this.v.x, this.v.y, this.v.z);
      if (u) this.uv.push(u.getX(i), u.getY(i));
      else this.uv.push(0, 0);
      this.col.push(c.r, c.g, c.b);
    }
    const index = src.getIndex();
    if (index) for (let i = 0; i < index.count; i++) this.idx.push(base + index.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
  }

  /** Quad from 4 corners (counter-clockwise seen from the front), uv rect [u0,v0,u1,v1]. */
  addQuad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, uvr: number[], color: THREE.Color | number = 0xffffff): void {
    const cc = typeof color === 'number' ? new THREE.Color(color) : color;
    const e1 = new THREE.Vector3().subVectors(b, a);
    const e2 = new THREE.Vector3().subVectors(d, a);
    const nn = new THREE.Vector3().crossVectors(e1, e2).normalize();
    const base = this.pos.length / 3;
    for (const p of [a, b, c, d]) {
      this.pos.push(p.x, p.y, p.z);
      this.nor.push(nn.x, nn.y, nn.z);
      this.col.push(cc.r, cc.g, cc.b);
    }
    this.uv.push(uvr[0], uvr[1], uvr[2], uvr[1], uvr[2], uvr[3], uvr[0], uvr[3]);
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  addTri(a: number[], b: number[], c: number[], color: THREE.Color, uvScale = 0): void {
    const e1 = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const e2 = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const nn = new THREE.Vector3().crossVectors(e1, e2).normalize();
    const base = this.pos.length / 3;
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(nn.x, nn.y, nn.z);
      this.uv.push(p[0] * uvScale, p[2] * uvScale);
      this.col.push(color.r, color.g, color.b);
    }
    this.idx.push(base, base + 1, base + 2);
  }

  get empty(): boolean {
    return this.idx.length === 0;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

export const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export function boxMatrix(x: number, y: number, z: number, rotY: number, sx: number, sy: number, sz: number): THREE.Matrix4 {
  _q.setFromAxisAngle(UP, rotY);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}

/** Triangulates a polygon then splits triangles until every edge is shorter than maxEdge. */
function tessellatePoly(poly: P2[], maxEdge: number): P2[][] {
  const contour = poly.map(([x, z]) => new THREE.Vector2(x, z));
  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  const out: P2[][] = [];
  let stack: P2[][] = tris.map((t) => [poly[t[0]], poly[t[1]], poly[t[2]]]);
  // Half-plane clips of concave footprints can leave zero-width bridges along the cut that
  // earcut drops whole lobes over; fall back to a 1 m grid fill when area goes missing.
  let triArea = 0;
  for (const t of stack) triArea += Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1])) / 2;
  if (triArea < Math.abs(signedAreaXZ(poly)) * 0.97) {
    stack = [];
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of poly) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    }
    const C = 1.0;
    for (let x = minX; x < maxX; x += C) {
      for (let z = minZ; z < maxZ; z += C) {
        const cell = clipPolyToConvex(poly, [[x, z], [x + C, z], [x + C, z + C], [x, z + C]]);
        if (cell.length < 3) continue;
        for (let i = 1; i + 1 < cell.length; i++) stack.push([cell[0], cell[i], cell[i + 1]]);
      }
    }
  }
  const d = (a: P2, b: P2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
  while (stack.length) {
    const t = stack.pop()!;
    const l0 = d(t[0], t[1]);
    const l1 = d(t[1], t[2]);
    const l2 = d(t[2], t[0]);
    const lm = Math.max(l0, l1, l2);
    if (lm <= maxEdge || out.length > 20000) {
      out.push(t);
      continue;
    }
    let a: P2, b: P2, c: P2;
    if (lm === l0) [a, b, c] = [t[0], t[1], t[2]];
    else if (lm === l1) [a, b, c] = [t[1], t[2], t[0]];
    else [a, b, c] = [t[2], t[0], t[1]];
    const m: P2 = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5];
    stack.push([a, m, c], [m, b, c]);
  }
  return out;
}

/** Emits a terrain-following surface; faceUp decides the winding. */
export function addSurface(batch: Batch, poly: P2[], yAt: (x: number, z: number) => number, faceUp: boolean, color: THREE.Color, uvScale: number): void {
  for (const t of tessellatePoly(poly, 2.6)) {
    const a = [t[0][0], yAt(t[0][0], t[0][1]), t[0][1]];
    const b = [t[1][0], yAt(t[1][0], t[1][1]), t[1][1]];
    const c = [t[2][0], yAt(t[2][0], t[2][1]), t[2][1]];
    // Normal of (a,b,c) is (b-a)x(c-a); its Y sign decides orientation
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    if (ny > 0 === faceUp) batch.addTri(a, b, c, color, uvScale);
    else batch.addTri(a, c, b, color, uvScale);
  }
}

/** Outward-facing vertical skirt between two terrain-following height functions along a polygon. */
function addSkirt(
  batch: Batch,
  poly: P2[],
  yLo: (x: number, z: number) => number,
  yHi: (x: number, z: number) => number,
  color: THREE.Color,
  uvBase?: number
): void {
  const sign = signedAreaXZ(poly) >= 0 ? 1 : -1;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[(i + 1) % n];
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.05) continue;
    const nx = (sign * (z2 - z1)) / len;
    const nz = (-sign * (x2 - x1)) / len;
    const segs = Math.max(1, Math.ceil(len / 3));
    let uAcc = 0;
    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;
      const ax = x1 + (x2 - x1) * t0;
      const az = z1 + (z2 - z1) * t0;
      const bx = x1 + (x2 - x1) * t1;
      const bz = z1 + (z2 - z1) * t1;
      const a0 = new THREE.Vector3(ax, yLo(ax, az), az);
      const b0 = new THREE.Vector3(bx, yLo(bx, bz), bz);
      const b1 = new THREE.Vector3(bx, yHi(bx, bz), bz);
      const a1 = new THREE.Vector3(ax, yHi(ax, az), az);
      const segLen = len / segs;
      const uvr = uvBase === undefined ? [0, 0, 0, 0] : [uAcc, 0, uAcc + segLen, 0];
      // Order so the face normal points along (nx, nz)
      const ex = (bx - ax) / segLen;
      const ez = (bz - az) / segLen;
      // (b0-a0) x (a1-a0) = e x up has horizontal normal (-ez, ex); front faces are CCW
      const facesOut = ex * nz - ez * nx > 0;
      if (uvBase !== undefined) {
        // facade UVs: U along edge, V = absolute height above uvBase
        const base = batch.pos.length / 3;
        const pts = facesOut ? [a0, b0, b1, a1] : [b0, a0, a1, b1];
        const us = facesOut ? [uAcc, uAcc + segLen, uAcc + segLen, uAcc] : [uAcc + segLen, uAcc, uAcc, uAcc + segLen];
        for (let k = 0; k < 4; k++) {
          batch.pos.push(pts[k].x, pts[k].y, pts[k].z);
          batch.nor.push(nx, 0, nz);
          batch.uv.push(us[k], pts[k].y - uvBase);
          batch.col.push(color.r, color.g, color.b);
        }
        batch.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      } else if (facesOut) batch.addQuad(a0, b0, b1, a1, uvr, color);
      else batch.addQuad(b0, a0, a1, b1, uvr, color);
      uAcc += segLen;
    }
  }
}

// ---------------------------------------------------------------------------
// Canvas atlas for stall signs, menu boards, canteen name signs and tray-return signage
// ---------------------------------------------------------------------------

interface AtlasRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

class SignAtlas {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  private x = 0;
  private y = 0;
  private rowH = 0;
  private cache = new Map<string, AtlasRect>();
  constructor(readonly W = 2048, readonly H = 2048) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = W;
    this.canvas.height = H;
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.fillStyle = '#222';
    this.ctx.fillRect(0, 0, W, H);
  }
  get(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void): AtlasRect {
    const hit = this.cache.get(key);
    if (hit) return hit;
    if (this.x + w > this.W) {
      this.x = 0;
      this.y += this.rowH;
      this.rowH = 0;
    }
    if (this.y + h > this.H) {
      // Atlas full: reuse the first rect rather than overflow
      console.warn(`[canteens] sign atlas full at ${key}`);
      return this.cache.values().next().value ?? { u0: 0, v0: 0, u1: 1, v1: 1 };
    }
    const c = this.ctx;
    c.save();
    c.translate(this.x, this.y);
    c.beginPath();
    c.rect(0, 0, w, h);
    c.clip();
    draw(c, w, h);
    c.restore();
    const pad = 1.5;
    const r: AtlasRect = {
      u0: (this.x + pad) / this.W,
      u1: (this.x + w - pad) / this.W,
      v1: 1 - (this.y + pad) / this.H,
      v0: 1 - (this.y + h - pad) / this.H,
    };
    this.x += w;
    this.rowH = Math.max(this.rowH, h);
    this.cache.set(key, r);
    return r;
  }
}

const FONT = '"Archivo", "Inter", "Helvetica Neue", Arial, sans-serif';
const COND = '"Barlow Condensed", "Archivo Narrow", "Arial Narrow", Arial, sans-serif';

function fitText(c: CanvasRenderingContext2D, text: string, weight: string, size: number, family: string, maxW: number): void {
  let s = size;
  c.font = `${weight} ${s}px ${family}`;
  while (c.measureText(text).width > maxW && s > 10) {
    s -= 2;
    c.font = `${weight} ${s}px ${family}`;
  }
}

function drawStallSign(c: CanvasRenderingContext2D, w: number, h: number, name: string, num: string): void {
  const st = STALL_STYLES[name];
  c.fillStyle = st.bg;
  c.fillRect(0, 0, w, h);
  // Lightbox sheen
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(255,255,255,0.16)');
  g.addColorStop(0.5, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.14)');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  // Stall number plate
  c.fillStyle = st.accent;
  c.fillRect(10, 12, 74, h - 24);
  c.fillStyle = st.bg;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `800 40px ${COND}`;
  c.fillText(num, 47, h / 2 + 2);
  // Title & sub line
  c.fillStyle = st.fg;
  c.textAlign = 'left';
  fitText(c, name.toUpperCase(), '800', 62, COND, w - 120);
  c.fillText(name.toUpperCase(), 100, h * 0.42);
  c.globalAlpha = 0.9;
  fitText(c, st.sub, '600', 24, FONT, w - 120);
  c.fillText(st.sub, 102, h * 0.8);
  c.globalAlpha = 1;
  c.strokeStyle = 'rgba(0,0,0,0.35)';
  c.lineWidth = 4;
  c.strokeRect(2, 2, w - 4, h - 4);
}

function drawMenu(c: CanvasRenderingContext2D, w: number, h: number, name: string): void {
  const st = STALL_STYLES[name];
  c.fillStyle = '#fbf7ee';
  c.fillRect(0, 0, w, h);
  c.fillStyle = st.bg;
  c.fillRect(0, 0, w, 46);
  c.fillStyle = st.fg;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `800 30px ${COND}`;
  c.fillText('MENU', w / 2, 24);
  // Food photo tiles (abstract plates)
  const tiles = 3;
  const tw = (w - 16 * (tiles + 1)) / tiles;
  for (let i = 0; i < tiles; i++) {
    const x = 16 + i * (tw + 16);
    c.fillStyle = '#3b2e25';
    c.fillRect(x, 58, tw, 74);
    c.fillStyle = '#f2efe8';
    c.beginPath();
    c.ellipse(x + tw / 2, 95, tw * 0.38, 28, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = ['#d9a441', '#c4562f', '#7fa346', '#b88a5a'][(i + name.length) % 4];
    c.beginPath();
    c.ellipse(x + tw / 2 - 4, 92, tw * 0.24, 16, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.textAlign = 'left';
  let y = 158;
  for (const [item, price] of st.menu) {
    c.fillStyle = '#1d1b18';
    fitText(c, item, '600', 22, FONT, w - 110);
    c.fillText(item, 18, y);
    if (price) {
      c.textAlign = 'right';
      c.fillStyle = st.bg === '#f1ece0' ? '#7a1e12' : st.bg;
      c.font = `800 24px ${COND}`;
      c.fillText(`$${price}`, w - 16, y);
      c.textAlign = 'left';
    }
    y += 26;
  }
}

/** Spaced metal letters on the white band (The Deck, Street View Dec 2022). */
function drawBandLetters(c: CanvasRenderingContext2D, title: string): void {
  c.clearRect(0, 0, 1024, 160);
  c.fillStyle = '#7d8689';
  c.font = 'bold 88px Arial, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText([...title].join(' '), 512, 84, 980);
}

function drawNameSign(c: CanvasRenderingContext2D, w: number, h: number, title: string): void {
  c.fillStyle = '#003d7c';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#ef7c00';
  c.fillRect(0, h - 14, w, 14);
  c.fillStyle = '#ffffff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  fitText(c, title, '800', 96, COND, w - 80);
  c.fillText(title, w / 2, h * 0.46);
}

function drawTraySign(c: CanvasRenderingContext2D, w: number, h: number): void {
  c.fillStyle = '#1f7a45';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#ffffff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  fitText(c, 'TRAY RETURN', '800', 64, COND, w - 40);
  c.fillText('TRAY RETURN', w / 2, h * 0.4);
  c.font = `600 24px ${FONT}`;
  c.fillText('Please return your trays · Thank you!', w / 2, h * 0.78);
}

function makeFloorTexture(): THREE.CanvasTexture {
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const c = cv.getContext('2d')!;
  let seed = 91;
  const rnd = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const n = 4;
  const t = S / n;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const v = 228 + Math.floor(rnd() * 16) - 8;
      c.fillStyle = `rgb(${v},${v - 4},${v - 12})`;
      c.fillRect(i * t, j * t, t, t);
      for (let k = 0; k < 40; k++) {
        const s = Math.floor(rnd() * 60) + 150;
        c.fillStyle = `rgba(${s},${s - 6},${s - 14},0.25)`;
        c.fillRect(i * t + rnd() * t, j * t + rnd() * t, 2, 2);
      }
    }
  }
  c.strokeStyle = 'rgba(110,104,94,0.8)';
  c.lineWidth = 3;
  for (let i = 0; i <= n; i++) {
    c.beginPath();
    c.moveTo(i * t, 0);
    c.lineTo(i * t, S);
    c.stroke();
    c.beginPath();
    c.moveTo(0, i * t);
    c.lineTo(S, i * t);
    c.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// ---------------------------------------------------------------------------
// Instanced prop geometries (built once, shared)
// ---------------------------------------------------------------------------

function makeTableSetGeo(stoolColor: number): THREE.BufferGeometry {
  // A fixed 4-seat hawker table: laminate top on a steel pedestal with 4 attached round stools.
  const b = new Batch();
  b.addGeo(UNIT_BOX, boxMatrix(0, 0.74, 0, 0, 1.2, 0.04, 0.75), 0xf2efe6);
  b.addGeo(UNIT_BOX, boxMatrix(0, 0.71, 0, 0, 1.18, 0.03, 0.73), 0x8c8a86);
  b.addGeo(UNIT_BOX, boxMatrix(0, 0.36, 0, 0, 0.1, 0.7, 0.1), 0x6e7178);
  b.addGeo(UNIT_BOX, boxMatrix(0, 0.03, 0, 0, 1.6, 0.04, 0.08), 0x6e7178);
  b.addGeo(UNIT_BOX, boxMatrix(0, 0.03, 0, 0, 0.08, 0.04, 1.5), 0x6e7178);
  const seatGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.05, 12);
  for (const sx of [-0.35, 0.35]) {
    for (const sz of [-0.62, 0.62]) {
      b.addGeo(seatGeo, boxMatrix(sx, 0.45, sz, 0, 1, 1, 1), stoolColor);
      b.addGeo(UNIT_BOX, boxMatrix(sx, 0.22, sz, 0, 0.05, 0.44, 0.05), 0x6e7178);
      b.addGeo(UNIT_BOX, boxMatrix(sx, 0.03, sz * 0.5, 0, 0.04, 0.04, Math.abs(sz)), 0x6e7178);
    }
  }
  seatGeo.dispose();
  return b.build();
}

function makeFanGeo(): THREE.BufferGeometry {
  const b = new Batch();
  b.addGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 6), boxMatrix(0, 0.35, 0, 0, 1, 1, 1), 0xe8e8e4);
  b.addGeo(new THREE.CylinderGeometry(0.14, 0.11, 0.14, 12), boxMatrix(0, 0, 0, 0, 1, 1, 1), 0xf1f1ee);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const m = new THREE.Matrix4().makeRotationY(a).multiply(boxMatrix(0.42, -0.02, 0, 0, 0.62, 0.012, 0.13));
    // slight pitch for readability
    b.addGeo(UNIT_BOX, m, 0xe9e7e1);
  }
  return b.build();
}

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------

interface Zone {
  poly: P2[];
  floor: (x: number, z: number) => number;
  ceil: (x: number, z: number) => number;
  kind: 'terrain' | 'deck' | 'indoor';
  /** Terrace band index (decks only). */
  band?: number;
}

interface RowFrame extends StallRowSpec {}

export function buildCanteenLandmarks(scene: THREE.Scene, world: WorldData, terrain: TerrainQuery): LandmarkBuildResult {
  const root = new THREE.Group();
  root.name = 'nus-canteens';
  scene.add(root);

  const replacedIds = new Set<string>();
  const colliders: ColliderBox[] = [];
  const glowTargets: GlowTarget[] = [];
  const fans: { mesh: THREE.InstancedMesh; data: { x: number; y: number; z: number; a: number; s: number }[] }[] = [];

  const known = new Set(world.buildings.map((b) => b.id));
  const gh = (x: number, z: number): number => terrain.getGroundHeight(x, z);
  /** Highest of the DTM and the rendered terrain mesh: decks must clear both. */
  const ghTop = (x: number, z: number): number => Math.max(gh(x, z), terrain.getMeshHeight?.(x, z) ?? -Infinity);

  // Shared materials
  const matFloor = new THREE.MeshStandardMaterial({
    map: makeFloorTexture(),
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -8,
    emissive: new THREE.Color(0x3a3632),
    emissiveIntensity: 0.25,
  });
  // Under a deep roof the floor only sees sky bounce; a little emissive stands in for the
  // light reflected off the pale ceiling (and for the fluorescent tubes at night).
  glowTargets.push({ material: matFloor, dayEmissive: 0.25, nightEmissive: 0.7 });
  const matCeiling = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0,
    emissive: new THREE.Color(0xc9c6bf),
    emissiveIntensity: 0.3,
  });
  glowTargets.push({ material: matCeiling, dayEmissive: 0.3, nightEmissive: 0.5 });
  const matShell = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.05 });
  const matFixtures = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15 });
  const atlas = new SignAtlas(2048, 2048);
  const atlasTex = new THREE.CanvasTexture(atlas.canvas);
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.anisotropy = 8;
  const matSigns = new THREE.MeshStandardMaterial({
    map: atlasTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: atlasTex,
    emissiveIntensity: 0.35,
    roughness: 0.4,
    metalness: 0.0,
    alphaTest: 0.4, // letters fixed straight to a wall have a clear background
  });
  glowTargets.push({ material: matSigns, dayEmissive: 0.35, nightEmissive: 0.95 });
  const matTables = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1 });
  const matPillar = new THREE.MeshStandardMaterial({ color: 0xece9e2, roughness: 0.8, metalness: 0.03 });
  const matFan = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1 });
  const matTube = new THREE.MeshStandardMaterial({
    color: 0xf4f7ff,
    emissive: new THREE.Color(0xeef4ff),
    emissiveIntensity: 0.4,
    roughness: 0.3,
  });
  glowTargets.push({ material: matTube, dayEmissive: 0.4, nightEmissive: 1.6 });
  const matGlass = new THREE.MeshStandardMaterial({
    color: 0xa9cbd8,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const facadeSpec = {
    bayW: 3.6,
    floorH: 3.6,
    wall: '#e6e1d6',
    glass: '#506e80',
    winX0: 0.06,
    winX1: 0.94,
    winY0: 0.32,
    winY1: 0.86,
    frame: '#c5c4bf',
    mullions: 2,
    band: '#cfc8ba',
    bandFrac: 0.1,
    louvres: 3,
    louvreColor: '#d9d4c8',
    glow: '#ffe1a6',
  };
  let upperMat: THREE.MeshStandardMaterial | null = null;
  const getUpperMat = (): THREE.MeshStandardMaterial => (upperMat ??= createFacadeMaterial(facadeSpec));

  const fanGeo = makeFanGeo();
  const pillarGeo = new THREE.BoxGeometry(0.5, 1, 0.5);
  pillarGeo.translate(0, 0.5, 0);
  const tubeGeo = new THREE.BoxGeometry(1.25, 0.06, 0.1);

  // ---- Techno Edge enclosed block: rebuilt here so its east strip can be the air-con hall ----
  const teBlock = world.buildings.find((b) => b.id === 'w730959512');
  if (teBlock) {
    const poly = teBlock.poly as P2[];
    let minT = Infinity;
    for (const [x, z] of poly) minT = Math.min(minT, gh(x, z));
    const base = minT - 1.0;
    const top = minT + teBlock.height;
    const carve = planCanteenCarve('techno-edge-aircon', poly, terrain, [], { minFloor: -Infinity });
    const g = new THREE.Group();
    g.name = 'techno-edge-block';
    root.add(g);
    const mat = getUpperMat();
    const walls = (pl: P2[], y0: number, y1: number): void => {
      const m = addFacadeWalls(g, pl, y0, y1, mat, 3.6);
      if (m) {
        // keep storey lines level across the split pieces
        const uv = m.geometry.getAttribute('uv');
        const pos = m.geometry.getAttribute('position');
        for (let i = 0; i < uv.count; i++) uv.setY(i, pos.getY(i) - base);
        uv.needsUpdate = true;
      }
    };
    if (carve) {
      walls(poly, base, carve.floorY);
      for (const piece of carve.outside(poly)) walls(piece, carve.floorY, carve.slabTop);
      walls(poly, carve.slabTop, top);
    } else {
      walls(poly, base, top);
    }
    const matRoof = new THREE.MeshStandardMaterial({ color: 0x8a8f95, roughness: 0.85 });
    addFlatPoly(g, poly, undefined, top, matRoof);
    addExtrudedPoly(g, offsetPoly(poly, -0.25), undefined, base, top - 0.05, matShell, false, false);
    if (carve) {
      // the extruded core above is solid: hide it inside the hall by re-adding only the pieces
      g.remove(g.children[g.children.length - 1]);
      extrudeAroundCarve(g, offsetPoly(poly, -0.25), undefined, base, top - 0.05, matShell, carve, false, false);
    }
    colliders.push(...collidersAroundCarve('canteen-te-block', poly, base, top, carve, { isRoof: true, isClimbable: true }));
  }

  // Resolve each spec into zones
  interface Hall {
    spec: CanteenSpec;
    footprint: P2[];
    zones: Zone[];
    carve: CanteenCarve | null;
  }
  const halls: Hall[] = [];
  for (const spec of SPECS) {
    if (spec.indoor) {
      const carve = carveRegistry.get(spec.indoor.carveKey) ?? null;
      if (!carve) continue;
      const fy = carve.floorY;
      const cy = carve.ceilY;
      halls.push({
        spec,
        footprint: carve.hall,
        carve,
        zones: [{ poly: carve.hall, floor: () => fy, ceil: () => cy, kind: 'indoor' }],
      });
      continue;
    }
    const fp = spec.footprint!;
    const zones: Zone[] = [];
    if (spec.terraces) {
      const T = spec.terraces;
      const bounds = [-Infinity, ...T.cuts, Infinity];
      for (let i = 0; i + 1 < bounds.length; i++) {
        let poly = fp;
        // keep lo <= p < hi, p = x*ux + z*uz
        if (Number.isFinite(bounds[i])) poly = clipPolyHalfPlane(poly, T.ux * bounds[i], T.uz * bounds[i], T.ux, T.uz);
        if (Number.isFinite(bounds[i + 1]) && poly.length >= 3)
          poly = clipPolyHalfPlane(poly, T.ux * bounds[i + 1], T.uz * bounds[i + 1], -T.ux, -T.uz);
        if (poly.length < 3 || polyArea(poly) < 20) continue;
        let maxT = -Infinity;
        const b = computeBounds(poly);
        for (let x = b.minX; x <= b.maxX; x += 0.75)
          for (let z = b.minZ; z <= b.maxZ; z += 0.75) if (pointInPoly(x, z, poly)) maxT = Math.max(maxT, ghTop(x, z));
        for (const [x, z] of poly) maxT = Math.max(maxT, ghTop(x, z));
        const front = spec.balcony && i === 0;
        const fy = front ? gh(...spec.balcony!.road) + spec.balcony!.rise : maxT + 0.12;
        if (front) terrain.addTerrainCuts?.([{ poly, y: fy - 0.04 }]);
        const cy = fy + spec.ceilH;
        zones.push({ poly, floor: () => fy, ceil: () => cy, kind: 'deck', band: i });
      }
      if (spec.balcony) {
        // one flat roof, clear of the stalls on the highest terrace
        const cy = Math.max(...zones.map((zn) => zn.floor(0, 0))) + STALL_TOP + 0.1;
        for (const zn of zones) zn.ceil = () => cy;
      }
    } else {
      zones.push({ poly: fp, floor: gh, ceil: (x, z) => gh(x, z) + spec.ceilH, kind: 'terrain' });
    }
    halls.push({ spec, footprint: fp, zones, carve: null });
  }
  clearVegetation(world, halls.map((h) => (h.carve ? offsetPoly(h.footprint, h.carve.hostInset + 0.5) : h.footprint)));

  for (const hall of halls) {
    const { spec, zones, carve } = hall;
    const fp = hall.footprint;
    const indoor = !!carve;
    for (const id of spec.replaceIds) if (known.has(id)) replacedIds.add(id);

    const group = new THREE.Group();
    group.name = `canteen-${spec.id}`;
    root.add(group);

    const zoneAt = (x: number, z: number): Zone | null => {
      for (const zn of zones) if (pointInPoly(x, z, zn.poly)) return zn;
      return null;
    };
    const floorAt = (x: number, z: number): number => (zoneAt(x, z) ?? zones[0]).floor(x, z);
    const ceilAt = (x: number, z: number): number => (zoneAt(x, z) ?? zones[0]).ceil(x, z);

    // ---------------- Indoor door plan (doors steer where the stall row goes) ----------------
    interface Cand { e: number; t: number; x: number; z: number; nx: number; nz: number; drop: number }
    let doorPlan: { edges: { a: P2; b: P2; len: number; nx: number; nz: number; ext: boolean }[]; chosen: Cand[] } | null = null;
    if (carve) {
      const fy = carve.floorY;
      const sign = signedAreaXZ(fp) >= 0 ? 1 : -1;
      const n = fp.length;
      const cands: Cand[] = [];
      const hb = computeBounds(fp);
      const hcx = (hb.minX + hb.maxX) / 2;
      const hcz = (hb.minZ + hb.maxZ) / 2;
      const blockers = world.buildings
        .filter((b) => {
          if (b.height < 5) return false; // covered linkways / shelters are fine to open onto
          const bb = computeBounds(b.poly as P2[]);
          return bb.maxX > hb.minX - 15 && bb.minX < hb.maxX + 15 && bb.maxZ > hb.minZ - 15 && bb.minZ < hb.maxZ + 15;
        })
        .map((b) => b.poly as P2[])
        .filter((bp) => {
          const bb = computeBounds(bp);
          const hb2 = computeBounds(carve.hostPoly);
          const isHost =
            Math.abs(bb.minX - hb2.minX) < 0.6 && Math.abs(bb.maxX - hb2.maxX) < 0.6 && Math.abs(bb.minZ - hb2.minZ) < 0.6 && Math.abs(bb.maxZ - hb2.maxZ) < 0.6;
          return !isHost && !pointInPoly(hcx, hcz, bp);
        });
      const edges: { a: P2; b: P2; len: number; nx: number; nz: number; ext: boolean }[] = [];
      for (let i = 0; i < n; i++) {
        const a = fp[i];
        const b = fp[(i + 1) % n];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const nx = len > 1e-6 ? (sign * (b[1] - a[1])) / len : 0;
        const nz = len > 1e-6 ? (-sign * (b[0] - a[0])) / len : 0;
        const ext = len > 0.3 && !carve.cuts.some((c) => onCut(a, c) && onCut(b, c));
        edges.push({ a, b, len, nx, nz, ext });
        if (!ext || len < 4.2) continue;
        const cnt = Math.max(1, Math.floor(len / 7));
        for (let s = 0; s < cnt; s++) {
          const t = (s + 0.5) / cnt;
          const x = a[0] + (b[0] - a[0]) * t;
          const z = a[1] + (b[1] - a[1]) * t;
          const out = carve.hostInset + 1.6;
          const ox = x + nx * out;
          const oz = z + nz * out;
          const drop = fy - gh(ox, oz);
          if (drop < -0.35 || drop > 4.6) continue;
          // never open a door into a neighbouring building
          if (pointInPoly(ox, oz, carve.hostPoly)) continue;
          if (blockers.some((bp) => pointInPoly(ox, oz, bp) || pointInPoly(x + nx * (out + 2), z + nz * (out + 2), bp))) continue;
          cands.push({ e: i, t, x, z, nx, nz, drop });
        }
      }
      cands.sort((p, q) => Math.max(0, p.drop) - Math.max(0, q.drop));
      const chosen: Cand[] = [];
      const forced = spec.indoor?.doorsAt ?? [];
      for (const [px, pz] of forced) {
        // nearest point on an outer wall, keeping the 2.6 m door inside the edge
        let best: Cand | null = null;
        let bestD = Infinity;
        for (let i = 0; i < edges.length; i++) {
          const ed = edges[i];
          if (!ed.ext || ed.len < 3.4) continue;
          const ux = (ed.b[0] - ed.a[0]) / ed.len;
          const uz = (ed.b[1] - ed.a[1]) / ed.len;
          const s0 = Math.min(ed.len - 1.5, Math.max(1.5, (px - ed.a[0]) * ux + (pz - ed.a[1]) * uz));
          const x = ed.a[0] + ux * s0;
          const z = ed.a[1] + uz * s0;
          const d = Math.hypot(x - px, z - pz);
          if (d >= bestD) continue;
          bestD = d;
          const out = carve.hostInset + 1.6;
          best = { e: i, t: s0 / ed.len, x, z, nx: ed.nx, nz: ed.nz, drop: fy - gh(x + ed.nx * out, z + ed.nz * out) };
        }
        if (best) chosen.push(best);
      }
      for (const c of forced.length || spec.indoor?.noOuterDoors ? [] : cands) {
        if (chosen.length >= 4) break;
        if (chosen.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 9)) continue;
        chosen.push(c);
      }
      doorPlan = { edges, chosen };
    }

    // ---------------- Stall row frame ----------------
    let R: RowFrame | null = spec.row ?? null;
    if (!R && carve) {
      // Back the stalls onto the longest partition (cut) edge, facing into the hall
      let best = -1;
      for (let i = 0; i < fp.length; i++) {
        const a = fp[i];
        const b = fp[(i + 1) % fp.length];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const cut = carve.cuts.find((c) => onCut(a, c) && onCut(b, c));
        if (!cut || len < 20 || len <= best) continue;
        best = len;
        const mx = (a[0] + b[0]) / 2;
        const mz = (a[1] + b[1]) / 2;
        const off = -STALL_BACK + 0.2;
        R = { ox: mx + cut.nx * off, oz: mz + cut.nz * off, rotY: Math.atan2(cut.nx, cut.nz), named: {}, fill: spec.fill ?? [] };
      }
      if (!R) {
        // No long partition: run the stalls along the hall's long axis (PCA), backed onto
        // the side facing away from the doors.
        let cx = 0;
        let cz = 0;
        const pts: P2[] = [];
        const b = computeBounds(fp);
        for (let x = b.minX; x <= b.maxX; x += 1) for (let z = b.minZ; z <= b.maxZ; z += 1) if (pointInPoly(x, z, fp)) pts.push([x, z]);
        for (const [x, z] of pts) {
          cx += x / pts.length;
          cz += z / pts.length;
        }
        let sxx = 0;
        let szz = 0;
        let sxz = 0;
        for (const [x, z] of pts) {
          sxx += (x - cx) ** 2;
          szz += (z - cz) ** 2;
          sxz += (x - cx) * (z - cz);
        }
        const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz);
        const ax = Math.cos(ang);
        const az = Math.sin(ang);
        let nx = -az;
        let nz = ax;
        let side = 0;
        for (const d of doorPlan?.chosen ?? []) side += (d.x - cx) * nx + (d.z - cz) * nz;
        // stalls face towards the doors
        if (side < 0) {
          nx = -nx;
          nz = -nz;
        }
        let far = 0;
        for (const [x, z] of pts) far = Math.max(far, -((x - cx) * nx + (z - cz) * nz));
        const off = far - (-STALL_BACK + 0.4);
        R = { ox: cx - nx * off, oz: cz - nz * off, rotY: Math.atan2(nx, nz), named: {}, fill: spec.fill ?? [] };
      }
    }
    const RF = R!;
    const rowL = (lx: number, lz: number): P2 => localToWorldXZ(RF.ox, RF.oz, RF.rotY, lx, lz);
    const toRow = (x: number, z: number): P2 => {
      const c = Math.cos(RF.rotY);
      const s = Math.sin(RF.rotY);
      const dx = x - RF.ox;
      const dz = z - RF.oz;
      return [dx * c - dz * s, dx * s + dz * c];
    };

    const floorB = new Batch();
    const ceilB = new Batch();
    const roofB = new Batch();
    const shellB = new Batch();
    const signB = new Batch();
    const glassB = new Batch();
    const ROOF_T = 0.45;
    /** Axis-aligned-in-row-frame keep-out rectangles (world polys) for tables/fans/pillars. */
    const keepouts: P2[][] = [];
    const inKeepout = (x: number, z: number): boolean => keepouts.some((k) => pointInPoly(x, z, k));

    // ---------------- Floors, ceilings, roofs per zone ----------------
    for (const zn of zones) {
      if (zn.kind === 'terrain') {
        addSurface(floorB, zn.poly, (x, z) => gh(x, z) + 0.06, true, new THREE.Color(spec.floorTint), 1 / 1.2);
        addSkirt(floorB, zn.poly, (x, z) => gh(x, z) - 0.2, (x, z) => gh(x, z) + 0.07, new THREE.Color(0x9d978c));
      } else if (zn.kind === 'deck') {
        const fy = zn.floor(0, 0);
        addSurface(floorB, zn.poly, () => fy + 0.02, true, new THREE.Color(spec.floorTint), 1 / 1.2);
        // Retaining walls / podium edge down to the terrain
        if (spec.balcony && zn.band === 0) {
          // Slab edge over a planted bank
          addSkirt(shellB, zn.poly, () => fy - 0.45, () => fy + 0.02, new THREE.Color(0xe4e5e1));
          addSurface(shellB, zn.poly, () => fy - 0.45, false, new THREE.Color(0xc9cac6), 0);
          addSkirt(shellB, offsetPoly(zn.poly, -1.2), (x, z) => Math.min(gh(x, z), fy) - 0.6, () => fy - 0.45, new THREE.Color(0x7f9f62));
        } else addSkirt(shellB, zn.poly, (x, z) => gh(x, z) - 0.4, () => fy + 0.02, new THREE.Color(0xb8b2a6));
        let lo = Infinity;
        for (const [x, z] of zn.poly) lo = Math.min(lo, gh(x, z));
        colliders.push(makePolygonCollider(`canteen-${spec.id}-deck-${zones.indexOf(zn)}`, zn.poly, lo - 1.5, fy, { isRoof: true }));
      } else {
        const fy = zn.floor(0, 0);
        addSurface(floorB, zn.poly, () => fy + 0.015, true, new THREE.Color(spec.floorTint), 1 / 1.2);
      }
      addSurface(ceilB, zn.poly, (x, z) => zn.ceil(x, z) - (indoor ? 0.02 : 0), false, new THREE.Color(0xf2f0eb), 0);
      if (!indoor) {
        if (spec.balcony) {
          // drawn once over the whole hall below
        } else if (!spec.upper) {
          addSurface(roofB, zn.poly, (x, z) => zn.ceil(x, z) + ROOF_T, true, new THREE.Color(0x5d646c), 0);
          addSkirt(roofB, zn.poly, (x, z) => zn.ceil(x, z) - 0.35, (x, z) => zn.ceil(x, z) + ROOF_T + 0.25, new THREE.Color(0xf3f1ec));
        } else {
          addSurface(roofB, zn.poly, (x, z) => zn.ceil(x, z) + ROOF_T, true, new THREE.Color(0x7d8187), 0);
          addSkirt(roofB, zn.poly, (x, z) => zn.ceil(x, z) - 0.35, (x, z) => zn.ceil(x, z) + ROOF_T + 0.1, new THREE.Color(0xf3f1ec));
        }
        addCeilingColliders(`canteen-${spec.id}-roof-${zones.indexOf(zn)}`, zn.poly, zn.ceil, (x, z) => zn.ceil(x, z) + ROOF_T + 0.25, colliders, gh);
      }
    }

    // ---------------- Stairs between terrace decks ----------------
    if (spec.terraces && zones.length > 1) {
      const T = spec.terraces;
      const vx = -T.uz;
      const vz = T.ux;
      for (let ci = 0; ci < T.cuts.length; ci++) {
        const lower = zones.find((zn) => zn.band === ci);
        const upper = zones.find((zn) => zn.band === ci + 1);
        if (!lower || !upper) continue;
        const pc = T.cuts[ci];
        // Extent of the cut line inside the footprint (line through the footprint's centre)
        const fb = computeBounds(fp);
        const c0x = (fb.minX + fb.maxX) / 2;
        const c0z = (fb.minZ + fb.maxZ) / 2;
        const sh = pc - (c0x * T.ux + c0z * T.uz);
        const bx0 = c0x + T.ux * sh;
        const bz0 = c0z + T.uz * sh;
        let tMin = Infinity;
        let tMax = -Infinity;
        for (let t = -120; t <= 120; t += 0.5) {
          const x = bx0 + vx * t;
          const z = bz0 + vz * t;
          if (pointInPoly(x - T.ux * 1.5, z - T.uz * 1.5, fp) && pointInPoly(x + T.ux * 1.5, z + T.uz * 1.5, fp)) {
            tMin = Math.min(tMin, t);
            tMax = Math.max(tMax, t);
          }
        }
        if (!Number.isFinite(tMin)) continue;
        for (const f of T.stairsAt) {
          const t = tMin + 2.2 + (tMax - tMin - 4.4) * f;
          const ex = bx0 + vx * t;
          const ez = bz0 + vz * t;
          const topY = upper.floor(ex + T.ux, ez + T.uz);
          // Steps must be deeper than the player radius and two risers under the 0.55 m
          // step-over limit; measure the foot where the flight actually lands on the slope.
          const depth = 0.42;
          let footY = lower.floor(ex - T.ux * 2, ez - T.uz * 2);
          let n = 1;
          for (let it = 0; it < 4; it++) {
            n = Math.max(1, Math.ceil((topY - footY) / 0.24));
            const d = n * depth + 0.2;
            footY = lower.floor(ex - T.ux * d, ez - T.uz * d);
          }
          const rise = topY - footY;
          if (rise < 0.25) continue;
          n = Math.ceil(rise / 0.24);
          const r = rise / n;
          const W = 3.0;
          const rot = Math.atan2(vx, vz); // local z runs along the deck edge, local x up the slope
          for (let k = 0; k < n; k++) {
            // step k: k=0 is the top step against the deck edge
            const d0 = k * depth;
            const cx = ex - T.ux * (d0 + depth / 2);
            const cz = ez - T.uz * (d0 + depth / 2);
            const yTop = topY - k * r;
            const yBot = lower.floor(cx, cz) - 0.3;
            shellB.addGeo(UNIT_BOX, boxMatrix(cx, (yTop + yBot) / 2, cz, rot, depth + 0.01, yTop - yBot, W), k % 2 ? 0xc9c4b8 : 0xd3cec3);
            colliders.push(makeRotatedBoxCollider(`canteen-${spec.id}-stair-${ci}-${f}-${k}`, cx, cz, rot, 0, 0, depth, W, yBot, yTop, { isRoof: true }));
          }
          // Handrails along both sides
          const run = n * depth;
          for (const side of [-1, 1]) {
            const hx = ex - T.ux * run * 0.5 + vx * side * (W / 2 + 0.05);
            const hz = ez - T.uz * run * 0.5 + vz * side * (W / 2 + 0.05);
            const midY = (topY + footY) / 2 + 0.95;
            const m = new THREE.Matrix4()
              .makeTranslation(hx, midY, hz)
              .multiply(new THREE.Matrix4().makeRotationY(Math.atan2(T.ux, T.uz)))
              .multiply(new THREE.Matrix4().makeRotationX(-Math.atan2(rise, run)))
              .multiply(new THREE.Matrix4().makeScale(0.06, 0.06, Math.hypot(rise, run)));
            shellB.addGeo(UNIT_BOX, m, 0x6e7178);
          }
          keepouts.push(rectPolyAlong(ex, ez, T.ux, T.uz, vx, vz, run, W));
        }
      }
    }

    // ---------------- Balcony front: rails, awnings, glazed band, shared roof, road stair ----------------
    const front = spec.balcony ? zones.find((zn) => zn.band === 0) : undefined;
    if (spec.balcony && front) {
      const B = spec.balcony;
      const fy = front.floor(0, 0);
      const cy = front.ceil(0, 0);
      const box = (x: number, y0: number, z: number, y1: number, rot: number, w: number, l: number, c: number): void =>
        shellB.addGeo(UNIT_BOX, boxMatrix(x, (y0 + y1) / 2, z, rot, w, y1 - y0, l), c);
      let rn = 0;
      /** Railing along a-b with its foot at ya..yb. */
      const rail = (a: P2, b: P2, ya: number, yb: number): void => {
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (L < 0.3) return;
        const rot = Math.atan2(b[0] - a[0], b[1] - a[1]);
        const n = Math.max(1, Math.round(L / 1.5));
        for (let k = 0; k <= n; k++) {
          const t = k / n;
          const y = ya + (yb - ya) * t;
          box(a[0] + (b[0] - a[0]) * t, y - 0.1, a[1] + (b[1] - a[1]) * t, y + 1.05, rot, 0.06, 0.06, 0xb9bdbd);
          if (k === n) break;
          const tm = (k + 0.5) / n;
          const ym = ya + (yb - ya) * tm;
          colliders.push(makeRotatedBoxCollider(`canteen-${spec.id}-rail-${rn++}`, a[0] + (b[0] - a[0]) * tm, a[1] + (b[1] - a[1]) * tm, rot, 0, 0, 0.1, L / n, ym - 0.2, ym + 1.1));
        }
        for (const h of [0.35, 0.7, 1.05]) {
          const m = new THREE.Matrix4()
            .makeTranslation((a[0] + b[0]) / 2, (ya + yb) / 2 + h, (a[1] + b[1]) / 2)
            .multiply(new THREE.Matrix4().makeRotationY(rot))
            .multiply(new THREE.Matrix4().makeRotationX(-Math.atan2(yb - ya, L)))
            .multiply(new THREE.Matrix4().makeScale(0.05, 0.05, Math.hypot(L, yb - ya)));
          shellB.addGeo(UNIT_BOX, m, 0xb9bdbd);
        }
      };

      const P = front.poly;
      const sgn = signedAreaXZ(P) >= 0 ? 1 : -1;
      const BAND0 = fy + 2.9; // white band, then teal glass up to the roof
      const BAND1 = fy + 4.2;
      const awning = new THREE.Color(0x8fbfa4);
      const both = (a: number[], b: number[], c: number[]): void => {
        shellB.addTri(a, b, c, awning, 0);
        shellB.addTri(a, c, b, awning, 0);
      };
      for (let i = 0; i < P.length; i++) {
        const [ax, az] = P[i];
        const [bx, bz] = P[(i + 1) % P.length];
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 0.4) continue;
        const ex = (bx - ax) / len;
        const ez = (bz - az) / len;
        const nx = ez * sgn;
        const nz = -ex * sgn;
        const mx = (ax + bx) / 2;
        const mz = (az + bz) / 2;
        if (pointInPoly(mx + nx * 0.4, mz + nz * 0.4, fp)) continue; // shared with the next terrace
        const rot = Math.atan2(ex, ez);
        box(mx, BAND0, mz, BAND1, rot, 0.24, len + 0.1, 0xe9ebe8);
        box(mx, BAND1, mz, cy, rot, 0.16, len + 0.05, 0x4f8d8b);
        const mull = Math.max(1, Math.round(len / 1.6));
        for (let k = 0; k <= mull; k++) box(ax + ex * len * (k / mull), BAND1, az + ez * len * (k / mull), cy, rot, 0.22, 0.07, 0xd9dfdd);
        const bays = Math.max(1, Math.round(len / 4.2));
        for (let k = 0; k < bays; k++) {
          const at = (t: number, out: number, y: number): number[] => [ax + ex * len * t + nx * out, y, az + ez * len * t + nz * out];
          const t0 = k / bays;
          const t1 = (k + 1) / bays;
          const tm = (t0 + t1) / 2;
          if (fy - gh(ax + ex * len * tm + nx, az + ez * len * tm + nz) < 0.45) continue; // uphill side
          const [w0, w1] = [at(t0, 0.1, BAND0 + 0.05), at(t1, 0.1, BAND0 + 0.05)];
          const [o0, om, o1] = [at(t0, 1.8, BAND0 - 0.6), at(tm, 1.8, BAND0), at(t1, 1.8, BAND0 - 0.6)];
          both(w0, o0, om);
          both(w0, om, w1);
          both(w1, om, o1);
        }
        const chunks = Math.max(1, Math.round(len / 1.5));
        for (let c = 0; c < chunks; c++) {
          const s0 = (len * c) / chunks;
          const s1 = (len * (c + 1)) / chunks;
          const sm = (s0 + s1) / 2;
          const x = ax + ex * sm;
          const z = az + ez * sm;
          const g = gh(x + nx * 0.4, z + nz * 0.4);
          if (Math.abs(fy - g) < 0.45) continue; // level with the path: a way in
          if (pointInPoly(x + nx * 0.5, z + nz * 0.5, B.landing)) continue;
          if (g > fy) {
            // cut into the hill
            box(x, fy - 0.2, z, g + 0.15, rot, 0.25, s1 - s0 + 0.05, 0xb8b2a6);
            colliders.push(makeRotatedBoxCollider(`canteen-${spec.id}-cut-${rn++}`, x, z, rot, 0, 0, 0.25, s1 - s0, fy - 0.2, g + 1.1));
          }
          const y = Math.max(fy, g + 0.1);
          rail([ax + ex * s0 - nx * 0.08, az + ez * s0 - nz * 0.08], [ax + ex * s1 - nx * 0.08, az + ez * s1 - nz * 0.08], y, y);
        }
      }

      const eaves = offsetPoly(fp, 1);
      addSurface(roofB, eaves, () => cy + ROOF_T, true, new THREE.Color(0x8d9294), 0);
      addSurface(roofB, eaves, () => cy - 0.06, false, new THREE.Color(0xe4e5e1), 0);
      addSkirt(roofB, eaves, () => cy - 0.06, () => cy + ROOF_T + 0.15, new THREE.Color(0x8d9294));

      // Stair from the road side: two flights with a landing between, 0.165 m risers
      const slab = (poly: P2[], y: number, id: string): void => {
        addSurface(shellB, poly, () => y, true, new THREE.Color(0xc9c9c4), 0);
        addSurface(shellB, poly, () => y - 0.3, false, new THREE.Color(0xc9c9c4), 0);
        addSkirt(shellB, poly, () => y - 0.3, () => y, new THREE.Color(0xdcddd9));
        colliders.push(makePolygonCollider(id, poly, y - 0.3, y, { isRoof: true }));
      };
      slab(B.landing, fy, `canteen-${spec.id}-landing`);
      const [o, inn, , corner, far] = B.landing;
      rail(corner, far, fy, fy);
      rail(far, o, fy, fy);
      rail(inn, B.landing[2], fy, fy);
      const D = Math.hypot(B.foot[0] - B.top[0], B.foot[1] - B.top[1]);
      const dx = (B.foot[0] - B.top[0]) / D;
      const dz = (B.foot[1] - B.top[1]) / D;
      const TREAD = 0.3;
      const REST = 1.5;
      const W = 2;
      let n = 1;
      for (let it = 0; it < 6; it++) {
        const run = n * TREAD + REST;
        n = Math.max(2, Math.ceil((fy - gh(B.top[0] + dx * run, B.top[1] + dz * run)) / 0.165));
      }
      const run = n * TREAD + REST;
      const r = (fy - gh(B.top[0] + dx * run, B.top[1] + dz * run)) / n;
      const half = Math.floor(n / 2);
      const rot = Math.atan2(dx, dz);
      for (let k = 1; k < n; k++) {
        const y = fy - k * r;
        const rest = k === half;
        const d0 = (k - 1) * TREAD + (k > half ? REST : 0);
        const l = rest ? TREAD + REST : TREAD;
        const cx = B.top[0] + dx * (d0 + l / 2);
        const cz = B.top[1] + dz * (d0 + l / 2);
        box(cx, y - 0.32, cz, y, rot, W, l + 0.01, k % 2 ? 0xc9c9c4 : 0xd3d3ce);
        colliders.push(makeRotatedBoxCollider(`canteen-${spec.id}-road-step-${k}`, cx, cz, rot, 0, 0, W, l, y - 0.32, y, { isRoof: true }));
      }
      for (const side of [-1, 1]) {
        const at = (d: number): P2 => [B.top[0] + dx * d - dz * side * (W / 2), B.top[1] + dz * d + dx * side * (W / 2)];
        const d1 = (half - 1) * TREAD;
        rail(at(0), at(d1), fy, fy - (half - 1) * r);
        rail(at(d1), at(d1 + TREAD + REST), fy - half * r, fy - half * r);
        rail(at(d1 + TREAD + REST), at(run - TREAD), fy - half * r, fy - (n - 1) * r);
      }
    }

    // ---------------- Steps down from the podium decks to the ground ----------------
    // Wherever a deck's open edge stands 0.3-2.6 m above the slope, a flight of 0.2 m risers
    // runs outward along that stretch of edge until it meets the ground (higher drops stay a
    // plain retaining wall). Edges shared with another band are handled by the stairs above.
    if (spec.terraces) {
      const hb = computeBounds(fp);
      const near = world.buildings
        .filter((b) => !spec.replaceIds.includes(b.id) && b.height >= 2)
        .map((b) => b.poly as P2[])
        .filter((bp) => {
          const bb = computeBounds(bp);
          return bb.maxX > hb.minX - 8 && bb.minX < hb.maxX + 8 && bb.maxZ > hb.minZ - 8 && bb.minZ < hb.maxZ + 8;
        });
      const blocked = (x: number, z: number): boolean => near.some((bp) => pointInPoly(x, z, bp));
      const RISE = 0.2;
      const TREAD = 0.36;
      let sn = 0;
      for (const zn of zones) {
        if (zn.kind !== 'deck' || (spec.balcony && zn.band === 0)) continue;
        const fy = zn.floor(0, 0);
        const P = zn.poly;
        const sgn = signedAreaXZ(P) >= 0 ? 1 : -1;
        for (let i = 0; i < P.length; i++) {
          const [ax, az] = P[i];
          const [bx, bz] = P[(i + 1) % P.length];
          const len = Math.hypot(bx - ax, bz - az);
          if (len < 1.2) continue;
          const ex = (bx - ax) / len;
          const ez = (bz - az) / len;
          // outward normal (try one side; flip if it points into the polygon)
          let nx = ez * sgn;
          let nz = -ex * sgn;
          const mx = (ax + bx) / 2;
          const mz = (az + bz) / 2;
          if (pointInPoly(mx + nx * 0.3, mz + nz * 0.3, P)) {
            nx = -nx;
            nz = -nz;
          }
          if (pointInPoly(mx + nx * 0.4, mz + nz * 0.4, fp)) continue; // internal cut edge
          const chunks = Math.max(1, Math.round(len / 2.4));
          const cl = len / chunks;
          const rot = Math.atan2(ex, ez);
          for (let c = 0; c < chunks; c++) {
            const t = (c + 0.5) * cl;
            const px = ax + ex * t;
            const pz = az + ez * t;
            const lip = fy - gh(px + nx * 0.3, pz + nz * 0.3);
            if (lip < 0.3 || lip > 2.6) continue;
            for (let k = 0; k < 14; k++) {
              const top = fy - (k + 1) * RISE;
              const d = (k + 0.5) * TREAD;
              const sx = px + nx * d;
              const sz = pz + nz * d;
              const g = Math.max(gh(sx + nx * TREAD * 0.5, sz + nz * TREAD * 0.5), gh(sx - nx * TREAD * 0.5, sz - nz * TREAD * 0.5));
              if (top <= g + 0.04 || blocked(sx, sz)) break;
              // Inset the chunk ends at the polygon corners so neighbouring flights don't overlap
              const w = cl + 0.02 - (c === 0 ? d : 0) - (c === chunks - 1 ? d : 0);
              if (w < 0.6) break;
              const off = (c === 0 ? d / 2 : 0) - (c === chunks - 1 ? d / 2 : 0);
              const cx = sx + ex * off;
              const cz = sz + ez * off;
              const yBot = Math.min(gh(sx, sz), g) - 0.3;
              shellB.addGeo(UNIT_BOX, boxMatrix(cx, (top + yBot) / 2, cz, rot, TREAD + 0.01, top - yBot, w), k % 2 ? 0xc9c4b8 : 0xd3cec3);
              colliders.push(makeRotatedBoxCollider(`canteen-${spec.id}-edge-step-${sn++}`, cx, cz, rot, 0, 0, TREAD, w, yBot, top, { isRoof: true }));
            }
          }
        }
      }
    }

    // ---------------- Stall row ----------------
    const slotZone = new Map<number, Zone>();
    for (let k = -14; k <= 14; k++) {
      const cx = k * STALL_W;
      const corners: P2[] = [
        rowL(cx - STALL_W / 2, STALL_BACK - 0.1),
        rowL(cx + STALL_W / 2, STALL_BACK - 0.1),
        rowL(cx + STALL_W / 2, COUNTER_FRONT + 0.1),
        rowL(cx - STALL_W / 2, COUNTER_FRONT + 0.1),
      ];
      const zs = corners.map(([x, z]) => zoneAt(x, z));
      if (zs.every((z) => z && z === zs[0]) && !corners.some(([x, z]) => inKeepout(x, z))) slotZone.set(k, zs[0]!);
    }
    let run: number[] = [...slotZone.keys()].sort((a, b) => a - b);
    if (spec.row) {
      // NPC-anchored rows: keep the contiguous run through slot 0 (plus other zones' runs)
      run = run.filter((k) => slotZone.get(k) !== undefined);
      if (spec.slots) run = run.filter((k) => spec.slots!.includes(k));
    } else {
      // Indoor: centre the run on the partition, one slot per named stall + tray return
      const cap = Math.min(12, (RF.fill?.length ?? 6) + 1);
      run.sort((a, b) => Math.abs(a) - Math.abs(b));
      run = run.slice(0, cap).sort((a, b) => a - b);
    }
    const trayK = run.length > 2 ? run[run.length - 1] : null;
    const fill = [...(RF.fill ?? [])];
    let stallNo = 1;
    for (const k of run) {
      const cx = k * STALL_W;
      const zn = slotZone.get(k)!;
      const [px0, pz0] = rowL(cx, 0.5);
      const y0 = zn.kind === 'terrain' ? gh(px0, pz0) : zn.floor(px0, pz0);
      const isTray = k === trayK;
      const name = isTray ? '' : RF.named[k] ?? fill.shift() ?? 'Drinks';
      const box = (lx: number, lz: number, sx: number, sz: number, h: number, tag: string): void => {
        colliders.push(
          makeRotatedBoxCollider(`canteen-${spec.id}-stall-${k}-${tag}`, RF.ox, RF.oz, RF.rotY, cx + lx, lz, sx, sz, y0 - 1, y0 + h)
        );
      };
      if (isTray) {
        box(0, (STALL_BACK + COUNTER_FRONT) * 0.5 - 0.35, STALL_W, COUNTER_FRONT - STALL_BACK - 0.7, 2.0, 'rack');
      } else {
        box(0, STALL_BACK + 0.35, STALL_W, 0.9, STALL_TOP, 'back');
        box(0, COUNTER_FRONT - 0.3, STALL_W, 0.6, 1.5, 'counter');
      }
      box(-STALL_W / 2 + 0.06, (STALL_BACK + COUNTER_FRONT) * 0.5, 0.16, COUNTER_FRONT - STALL_BACK, STALL_TOP, 'l');
      box(STALL_W / 2 - 0.06, (STALL_BACK + COUNTER_FRONT) * 0.5, 0.16, COUNTER_FRONT - STALL_BACK, STALL_TOP, 'r');
      keepouts.push(rectPoly(RF.ox, RF.oz, RF.rotY, cx, (STALL_BACK + COUNTER_FRONT) * 0.5 + 1.2, STALL_W, COUNTER_FRONT - STALL_BACK + 2.4));
      const L = (lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, color: number): void => {
        const [px, pz] = rowL(cx + lx, lz);
        shellB.addGeo(UNIT_BOX, boxMatrix(px, y0 + ly, pz, RF.rotY, sx, sy, sz), color);
      };
      L(0, STALL_TOP / 2 - 0.5, STALL_BACK, STALL_W, STALL_TOP + 1, 0.15, 0xf3f2ee);
      L(-STALL_W / 2 + 0.06, STALL_TOP / 2 - 0.5, (STALL_BACK + COUNTER_FRONT) / 2, 0.12, STALL_TOP + 1, COUNTER_FRONT - STALL_BACK, 0xdedbd3);
      L(STALL_W / 2 - 0.06, STALL_TOP / 2 - 0.5, (STALL_BACK + COUNTER_FRONT) / 2, 0.12, STALL_TOP + 1, COUNTER_FRONT - STALL_BACK, 0xdedbd3);
      L(0, STALL_TOP - 0.45, COUNTER_FRONT - 0.15, STALL_W, 0.9, 0.3, 0x2b2f36);
      if (!isTray) {
        L(0, 0.47, COUNTER_FRONT - 0.3, STALL_W - 0.3, 0.94, 0.55, 0x8f7f6c);
        L(0, 0.96, COUNTER_FRONT - 0.28, STALL_W - 0.2, 0.05, 0.64, 0xc8cdd2);
        L(0, 1.22, COUNTER_FRONT - 0.48, STALL_W - 0.5, 0.4, 0.02, 0xd4e4e8);
        L(0, 0.45, STALL_BACK + 0.4, STALL_W - 0.4, 0.9, 0.65, 0xb9bec4);
        L(0, 2.85, STALL_BACK + 0.4, STALL_W - 0.6, 0.3, 0.7, 0xa8adb3);
        for (let i = 0; i < 3; i++) {
          L(-0.9 + i * 0.9, 1.05, STALL_BACK + 0.4, 0.4, 0.3, 0.4, [0x9aa1a8, 0xc04a2c, 0xe8e2d0][(i + k + 9) % 3]);
        }
      } else {
        L(0, 0.95, -1.0, STALL_W - 0.6, 1.9, 0.7, 0x8d939a);
        for (let s = 0; s < 5; s++) L(0, 0.25 + s * 0.36, -0.7, STALL_W - 0.8, 0.03, 0.55, [0x3f7fbf, 0xe05a3a, 0x2f9a6a][s % 3]);
        L(1.0, 0.45, 0.2, 0.5, 0.9, 0.5, 0x2f6b46);
      }
      const signW = STALL_W - 0.2;
      const signY0 = y0 + STALL_TOP - 0.85;
      const signY1 = y0 + STALL_TOP - 0.05;
      const fz = COUNTER_FRONT + 0.005;
      const rect = isTray
        ? atlas.get('tray', 384, 96, (c, w, h) => (c.scale(w / 512, h / 128), drawTraySign(c, 512, 128)))
        : atlas.get(`sign:${name}:${stallNo}`, 384, 96, (c, w, h) => (c.scale(w / 512, h / 128), drawStallSign(c, 512, 128, name, String(stallNo).padStart(2, '0'))));
      const q = (lx0: number, lx1: number, yA: number, yB: number, lz: number, r: AtlasRect): void => {
        const [ax, az] = rowL(cx + lx0, lz);
        const [bx, bz] = rowL(cx + lx1, lz);
        signB.addQuad(
          new THREE.Vector3(ax, yA, az),
          new THREE.Vector3(bx, yA, bz),
          new THREE.Vector3(bx, yB, bz),
          new THREE.Vector3(ax, yB, az),
          [r.u0, r.v0, r.u1, r.v1]
        );
      };
      q(-signW / 2, signW / 2, signY0, signY1, fz, rect);
      if (!isTray) {
        const mr = atlas.get(`menu:${name}`, 192, 192, (c, w, h) => (c.scale(w / 256, h / 256), drawMenu(c, 256, 256, name)));
        q(-0.6, 0.6, y0 + 1.5, y0 + 2.6, STALL_BACK + 0.08, mr);
        q(-1.25, -0.25, y0 + 0.6, y0 + 0.88, COUNTER_FRONT + 0.006, rect);
        stallNo++;
      }
    }

    // ---------------- Indoor: glazed walls with doors (+ steps down to the street) ----------------
    const doors: { x: number; z: number; nx: number; nz: number }[] = [];
    if (carve && doorPlan) {
      const fy = carve.floorY;
      const cy = carve.ceilY;
      const { edges, chosen } = doorPlan;
      const DOOR_W = 2.6;
      edges.forEach((ed, i) => {
        if (!ed.ext) return;
        // split the edge at its doors
        const gaps = chosen
          .filter((c) => c.e === i)
          .map((c) => [c.t * ed.len - DOOR_W / 2, c.t * ed.len + DOOR_W / 2])
          .sort((p, q) => p[0] - q[0]);
        const spans: [number, number][] = [];
        let cur = 0;
        for (const [g0, g1] of gaps) {
          if (g0 > cur + 0.05) spans.push([cur, g0]);
          cur = g1;
        }
        if (cur < ed.len - 0.05) spans.push([cur, ed.len]);
        const ux = (ed.b[0] - ed.a[0]) / ed.len;
        const uz = (ed.b[1] - ed.a[1]) / ed.len;
        const rot = Math.atan2(ed.nx, ed.nz);
        for (const [s0, s1] of spans) {
          const ax = ed.a[0] + ux * s0;
          const az = ed.a[1] + uz * s0;
          const bx = ed.a[0] + ux * s1;
          const bz = ed.a[1] + uz * s1;
          glassB.addQuad(new THREE.Vector3(ax, fy, az), new THREE.Vector3(bx, fy, bz), new THREE.Vector3(bx, cy, bz), new THREE.Vector3(ax, cy, az), [0, 0, 1, 1]);
          const mx = (ax + bx) / 2;
          const mz = (az + bz) / 2;
          const L2 = s1 - s0;
          colliders.push(makeRotatedBoxCollider(`canteen-${spec.id}-glass-${i}-${s0.toFixed(1)}`, mx, mz, rot, 0, 0, L2, 0.3, fy, cy));
          // mullions + sill
          const nm = Math.max(1, Math.round(L2 / 1.6));
          for (let k = 0; k <= nm; k++) {
            const t = s0 + (L2 * k) / nm;
            shellB.addGeo(UNIT_BOX, boxMatrix(ed.a[0] + ux * t, (fy + cy) / 2, ed.a[1] + uz * t, rot, 0.08, cy - fy, 0.12), 0x5b6168);
          }
          shellB.addGeo(UNIT_BOX, boxMatrix(mx, fy + 0.05, mz, rot, L2, 0.1, 0.12), 0x5b6168);
        }
        // Door frames, lintel glass and outside steps
        for (const c of chosen.filter((d) => d.e === i)) {
          const lintel = fy + 2.6;
          const l0x = c.x - ux * DOOR_W / 2;
          const l0z = c.z - uz * DOOR_W / 2;
          const l1x = c.x + ux * DOOR_W / 2;
          const l1z = c.z + uz * DOOR_W / 2;
          glassB.addQuad(new THREE.Vector3(l0x, lintel, l0z), new THREE.Vector3(l1x, lintel, l1z), new THREE.Vector3(l1x, cy, l1z), new THREE.Vector3(l0x, cy, l0z), [0, 0, 1, 1]);
          shellB.addGeo(UNIT_BOX, boxMatrix(c.x, lintel, c.z, rot, DOOR_W + 0.2, 0.18, 0.2), 0x3d434a);
          for (const sd of [-1, 1]) shellB.addGeo(UNIT_BOX, boxMatrix(c.x + ux * sd * DOOR_W / 2, (fy + lintel) / 2, c.z + uz * sd * DOOR_W / 2, rot, 0.14, lintel - fy, 0.2), 0x3d434a);
          doors.push({ x: c.x, z: c.z, nx: c.nx, nz: c.nz });
          // landing across the host's colonnade strip, then steps down the slope
          if (carve.hostInset > 0) {
            // host floor slab collider already spans the colonnade strip at floor level
          }
          const start = carve.hostInset + 0.05;
          let drop = c.drop;
          for (let it = 0; it < 4; it++) {
            const ns = Math.max(1, Math.ceil(drop / 0.24));
            const dd = start + ns * 0.42 + 0.2;
            drop = fy - gh(c.x + c.nx * dd, c.z + c.nz * dd);
          }
          if (drop > 0.3) {
            const nSteps = Math.ceil(drop / 0.24);
            const r = drop / nSteps;
            for (let k = 0; k < nSteps - 1; k++) {
              const d = start + (k + 0.5) * 0.42;
              const sx = c.x + c.nx * d;
              const sz = c.z + c.nz * d;
              const yTop = fy - (k + 1) * r;
              const yBot = Math.min(gh(sx, sz), yTop) - 0.4;
              shellB.addGeo(UNIT_BOX, boxMatrix(sx, (yTop + yBot) / 2, sz, rot, DOOR_W + 0.6, yTop - yBot, 0.43), k % 2 ? 0xc9c4b8 : 0xd3cec3);
              colliders.push(makeRotatedBoxCollider(`canteen-${spec.id}-step-${i}-${c.t.toFixed(2)}-${k}`, sx, sz, rot, 0, 0, DOOR_W + 0.6, 0.42, yBot, yTop, { isRoof: true }));
            }
            if (carve.hostInset > 0) {
              // nothing: the host's L1 slab is the landing
            }
          }
        }
      });
    }

    // ---------------- Canteen name sign ----------------
    {
      let mount: { x: number; z: number; nx: number; nz: number; len: number; y: number } | null = null;
      if (carve && spec.indoor?.signAt) {
        const sa = spec.indoor.signAt;
        mount = { x: sa.x, z: sa.z, nx: sa.nx, nz: sa.nz, len: sa.len ?? 8, y: carve.floorY + 2.85 };
      } else if (carve && doors.length) {
        let best = -Infinity;
        for (const d of doors) {
          const tx = spec.signToward[0] - d.x;
          const tz = spec.signToward[1] - d.z;
          const score = (d.nx * tx + d.nz * tz) / (Math.hypot(tx, tz) || 1);
          if (score > best) {
            best = score;
            mount = { x: d.x, z: d.z, nx: d.nx, nz: d.nz, len: 8, y: carve.floorY + 2.85 };
          }
        }
      } else if (!carve) {
        const sign = signedAreaXZ(fp) >= 0 ? 1 : -1;
        let best = -Infinity;
        for (let i = 0; i < fp.length; i++) {
          const [x1, z1] = fp[i];
          const [x2, z2] = fp[(i + 1) % fp.length];
          const len = Math.hypot(x2 - x1, z2 - z1);
          if (len < 7) continue;
          const nx = (sign * (z2 - z1)) / len;
          const nz = (-sign * (x2 - x1)) / len;
          const mx = (x1 + x2) / 2;
          const mz = (z1 + z2) / 2;
          const tx = spec.signToward[0] - mx;
          const tz = spec.signToward[1] - mz;
          const score = (nx * tx + nz * tz) / (Math.hypot(tx, tz) || 1) + Math.min(len, 20) * 0.01;
          if (score > best) {
            best = score;
            mount = { x: mx, z: mz, nx, nz, len, y: front ? front.floor(0, 0) + 2.9 : ceilAt(mx - nx * 0.5, mz - nz * 0.5) - 0.3 };
          }
        }
      }
      if (mount) {
        const r = atlas.get(`name:${spec.title}`, 768, 120, (c, w, h) => (c.scale(w / 1024, h / 160), front ? drawBandLetters(c, spec.title) : drawNameSign(c, 1024, 160, spec.title)));
        const halfW = Math.min(carve ? 2.6 : 4.2, mount.len * 0.4);
        const tx = -mount.nz;
        const tz = mount.nx;
        const off = carve ? 0.12 : front ? 0.14 : 0.06;
        const ax = mount.x + tx * halfW + mount.nx * off;
        const az = mount.z + tz * halfW + mount.nz * off;
        const bx = mount.x - tx * halfW + mount.nx * off;
        const bz = mount.z - tz * halfW + mount.nz * off;
        const yb = mount.y;
        const ht = halfW * 2 * (160 / 1024);
        const a = new THREE.Vector3(ax, yb, az);
        const b = new THREE.Vector3(bx, yb, bz);
        const c = new THREE.Vector3(bx, yb + ht, bz);
        const d = new THREE.Vector3(ax, yb + ht, az);
        const nrm = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(b, a), new THREE.Vector3().subVectors(d, a));
        if (nrm.x * mount.nx + nrm.z * mount.nz > 0) signB.addQuad(a, b, c, d, [r.u0, r.v0, r.u1, r.v1]);
        else signB.addQuad(b, a, d, c, [r.u0, r.v0, r.u1, r.v1]);
      }
    }

    const nearStall = (x: number, z: number, pad: number): boolean => {
      const [lx, lz] = toRow(x, z);
      if (run.length === 0) return false;
      const xMin = run[0] * STALL_W - STALL_W / 2 - pad;
      const xMax = run[run.length - 1] * STALL_W + STALL_W / 2 + pad;
      return lx > xMin && lx < xMax && lz > STALL_BACK - pad && lz < COUNTER_FRONT + pad;
    };
    const zoneMargin = (x: number, z: number): number => {
      const zn = zoneAt(x, z);
      return zn ? distToPolyEdges(x, z, zn.poly) : -1;
    };

    // ---------------- Pillars ----------------
    const pillars: P2[] = [];
    {
      if (!indoor) {
        const n = fp.length;
        const sign = signedAreaXZ(fp) >= 0 ? 1 : -1;
        for (let i = 0; i < n; i++) {
          const [x1, z1] = fp[i];
          const [x2, z2] = fp[(i + 1) % n];
          const len = Math.hypot(x2 - x1, z2 - z1);
          if (len < 2.5) continue;
          const nx = (sign * (z2 - z1)) / len;
          const nz = (-sign * (x2 - x1)) / len;
          const cnt = Math.max(1, Math.round(len / 7.5));
          for (let s = 0; s <= cnt; s++) {
            const t = s / cnt;
            const px = x1 + (x2 - x1) * t - nx * 0.45;
            const pz = z1 + (z2 - z1) * t - nz * 0.45;
            const zn = zoneAt(px, pz);
            if (!zn) continue;
            if (zones.some((o) => o !== zn && distToPolyEdges(px, pz, o.poly) < 1.0)) continue;
            if (nearStall(px, pz, 0.6) || inKeepout(px, pz)) continue;
            if (pillars.some(([qx, qz]) => Math.hypot(qx - px, qz - pz) < 3.0)) continue;
            pillars.push([px, pz]);
          }
        }
      }
      for (let lx = -60; lx <= 60; lx += 9.6) {
        for (let lz = 6; lz <= 80; lz += 9) {
          const [px, pz] = rowL(lx + 1.6, lz);
          if (zoneMargin(px, pz) < (indoor ? 2.5 : 3) || inKeepout(px, pz)) continue;
          if (pillars.some(([qx, qz]) => Math.hypot(qx - px, qz - pz) < 4.0)) continue;
          pillars.push([px, pz]);
        }
      }
    }
    if (pillars.length) {
      const im = new THREE.InstancedMesh(pillarGeo, matPillar, pillars.length);
      pillars.forEach(([x, z], i) => {
        const zn = zoneAt(x, z)!;
        const y = zn.kind === 'terrain' ? gh(x, z) - 0.3 : zn.floor(x, z) - 0.05;
        const h = zn.ceil(x, z) - y + 0.05;
        im.setMatrixAt(i, boxMatrix(x, y, z, RF.rotY, 1, h, 1));
        colliders.push(makeRotatedBoxCollider(`canteen-${spec.id}-col-${i}`, x, z, RF.rotY, 0, 0, 0.55, 0.55, y, y + h));
      });
      im.castShadow = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      group.add(im);
    }

    // ---------------- Tables (instanced sets) ----------------
    const tables: { x: number; z: number; y: number }[] = [];
    for (let lz = COUNTER_FRONT + 3.4; lz <= 80; lz += 2.7) {
      for (let lx = -60; lx <= 60; lx += 2.2) {
        const col = Math.round(lx / 2.2);
        if (((col % 5) + 5) % 5 === 0) continue;
        const [x, z] = rowL(lx, lz);
        if (zoneMargin(x, z) < (indoor ? 1.2 : 1.4)) continue;
        if (nearStall(x, z, 2.4) || inKeepout(x, z)) continue;
        if (pillars.some(([px, pz]) => Math.hypot(px - x, pz - z) < 1.1)) continue;
        if (doors.some((d) => Math.hypot(d.x - x, d.z - z) < 3.0)) continue;
        const zn = zoneAt(x, z)!;
        tables.push({ x, z, y: zn.kind === 'terrain' ? gh(x, z) + 0.04 : zn.floor(x, z) + 0.02 });
      }
    }
    if (tables.length) {
      const im = new THREE.InstancedMesh(makeTableSetGeo(spec.stoolColor), matTables, tables.length);
      tables.forEach((t, i) => im.setMatrixAt(i, boxMatrix(t.x, t.y, t.z, RF.rotY, 1, 1, 1)));
      im.castShadow = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      group.add(im);
    }

    // ---------------- Ceiling fans (open halls) + fluorescent tubes ----------------
    const fanPts: { x: number; y: number; z: number; a: number; s: number }[] = [];
    const tubes: THREE.Matrix4[] = [];
    const step = indoor ? 3.6 : 5.4;
    for (let lz = COUNTER_FRONT + 2.6; lz <= 80; lz += step) {
      for (let lx = -60; lx <= 60; lx += step) {
        const [x, z] = rowL(lx, lz);
        if (zoneMargin(x, z) < 1.6) continue;
        if (pillars.some(([px, pz]) => Math.hypot(px - x, pz - z) < 1.2)) continue;
        if (!indoor) fanPts.push({ x, y: ceilAt(x, z) - 0.72, z, a: (lx * 1.7 + lz) % 6.28, s: 2.6 + ((Math.abs(lx + lz) * 0.37) % 0.6) });
        const [tx, tz] = indoor ? [x, z] : rowL(lx + 2.7, lz);
        if (zoneMargin(tx, tz) > 1.2) tubes.push(boxMatrix(tx, ceilAt(tx, tz) - 0.05, tz, RF.rotY + Math.PI / 2, 1, 1, 1));
      }
    }
    for (const k of run) {
      const [x, z] = rowL(k * STALL_W, COUNTER_FRONT + 1.2);
      if (zoneAt(x, z)) tubes.push(boxMatrix(x, ceilAt(x, z) - 0.05, z, RF.rotY, 1, 1, 1));
    }
    if (fanPts.length) {
      const im = new THREE.InstancedMesh(fanGeo, matFan, fanPts.length);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      fanPts.forEach((f, i) => im.setMatrixAt(i, boxMatrix(f.x, f.y, f.z, f.a, 1, 1, 1)));
      im.computeBoundingSphere();
      group.add(im);
      fans.push({ mesh: im, data: fanPts });
    }
    if (tubes.length) {
      const im = new THREE.InstancedMesh(tubeGeo, matTube, tubes.length);
      tubes.forEach((m, i) => im.setMatrixAt(i, m));
      im.computeBoundingSphere();
      group.add(im);
    }

    // ---------------- Frontier: upper storeys on the hall + open canopy ----------------
    if (spec.upper) {
      const up = spec.upper;
      let minG = Infinity;
      for (const [x, z] of up.poly) minG = Math.min(minG, gh(x, z));
      const topY = minG + up.height;
      const soffit = (x: number, z: number): number => ceilAt(x, z) + ROOF_T + 0.05;
      const fb = new Batch();
      addSkirt(fb, up.poly, soffit, () => topY, new THREE.Color(0xffffff), minG);
      const facade = new THREE.Mesh(fb.build(), getUpperMat());
      facade.castShadow = true;
      facade.receiveShadow = true;
      group.add(facade);
      const capB = new Batch();
      addSurface(capB, up.poly, soffit, false, new THREE.Color(0xe4e1da), 0);
      addSurface(capB, up.poly, () => topY, true, new THREE.Color(0x8a8f95), 0);
      addSkirt(capB, up.poly, (x, z) => soffit(x, z) - 0.05, (x, z) => soffit(x, z) + 0.9, new THREE.Color(0xf4f2ed));
      const caps = new THREE.Mesh(capB.build(), matShell);
      caps.castShadow = true;
      caps.receiveShadow = true;
      group.add(caps);
      addCeilingColliders(`canteen-${spec.id}-upper`, up.poly, soffit, () => topY, colliders, gh);
    }
    if (spec.canopies) {
      const cb = new Batch();
      const posts: P2[] = [];
      for (const poly of spec.canopies.polys) {
        const cy = (x: number, z: number): number => gh(x, z) + spec.canopies!.height;
        addSurface(ceilB, poly, cy, false, new THREE.Color(0xe2e0da), 0);
        addSurface(cb, poly, (x, z) => cy(x, z) + 0.25, true, new THREE.Color(0x6f767d), 0);
        addSkirt(cb, poly, (x, z) => cy(x, z) - 0.15, (x, z) => cy(x, z) + 0.35, new THREE.Color(0xf1efe9));
        addCeilingColliders(`canteen-${spec.id}-canopy`, poly, cy, (x, z) => cy(x, z) + 0.35, colliders, gh);
        const sign = signedAreaXZ(poly) >= 0 ? 1 : -1;
        for (let i = 0; i < poly.length; i++) {
          const [x1, z1] = poly[i];
          const [x2, z2] = poly[(i + 1) % poly.length];
          const len = Math.hypot(x2 - x1, z2 - z1);
          if (len < 3) continue;
          const nx = (sign * (z2 - z1)) / len;
          const nz = (-sign * (x2 - x1)) / len;
          const cnt = Math.max(1, Math.round(len / 8));
          for (let s = 0; s < cnt; s++) {
            const t = (s + 0.5) / cnt;
            const px = x1 + (x2 - x1) * t - nx * 0.4;
            const pz = z1 + (z2 - z1) * t - nz * 0.4;
            if (pointInPoly(px, pz, poly) && !pointInPoly(px, pz, fp)) posts.push([px, pz]);
          }
        }
        for (const [px, pz] of posts) {
          const y = gh(px, pz) - 0.2;
          cb.addGeo(new THREE.CylinderGeometry(0.12, 0.12, 1, 8), boxMatrix(px, y + (spec.canopies.height + 0.2) / 2, pz, 0, 1, spec.canopies.height + 0.2, 1), 0x9aa0a6);
          colliders.push(makeRotatedBoxCollider(`canteen-${spec.id}-post-${px.toFixed(1)}-${pz.toFixed(1)}`, px, pz, 0, 0, 0, 0.3, 0.3, y, y + spec.canopies.height));
        }
      }
      const canopy = new THREE.Mesh(cb.build(), matShell);
      canopy.castShadow = true;
      canopy.receiveShadow = true;
      group.add(canopy);
    }

    const floor = new THREE.Mesh(floorB.build(), matFloor);
    floor.receiveShadow = true;
    group.add(floor);
    const ceiling = new THREE.Mesh(ceilB.build(), matCeiling);
    ceiling.receiveShadow = true;
    group.add(ceiling);
    if (!roofB.empty) {
      const roof = new THREE.Mesh(roofB.build(), matShell);
      roof.castShadow = true;
      roof.receiveShadow = true;
      group.add(roof);
    }
    if (!shellB.empty) {
      const shell = new THREE.Mesh(shellB.build(), matFixtures);
      shell.castShadow = true;
      shell.receiveShadow = true;
      group.add(shell);
    }
    if (!signB.empty) group.add(new THREE.Mesh(signB.build(), matSigns));
    if (!glassB.empty) {
      const glass = new THREE.Mesh(glassB.build(), matGlass);
      glass.renderOrder = 2;
      group.add(glass);
    }
  }
  atlasTex.needsUpdate = true;
  if (upperMat) glowTargets.push({ material: upperMat, dayEmissive: 0.0, nightEmissive: 0.55 });

  // ---------------------------------------------------------------------------
  // Per-frame: slow fan rotation + dusk/night sign glow
  // ---------------------------------------------------------------------------
  const tmpM = new THREE.Matrix4();
  function update(dt: number, nightFactor: number): void {
    const nf = Math.max(0, Math.min(1, nightFactor));
    for (const gt of glowTargets) gt.material.emissiveIntensity = gt.dayEmissive + (gt.nightEmissive - gt.dayEmissive) * nf;
    const stepT = Math.min(dt, 0.1);
    for (const f of fans) {
      for (let i = 0; i < f.data.length; i++) {
        const d = f.data[i];
        d.a += d.s * stepT;
        if (d.a > Math.PI * 2) d.a -= Math.PI * 2;
        _q.setFromAxisAngle(UP, d.a);
        tmpM.compose(_p.set(d.x, d.y, d.z), _q, _s.set(1, 1, 1));
        f.mesh.setMatrixAt(i, tmpM);
      }
      f.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // Stand NPCs, markers and spawns on the level decks instead of the slope under them
  const pads: { poly: P2[]; y: number }[] = [];
  for (const h of halls) for (const zn of h.zones) if (zn.kind === 'deck') pads.push({ poly: zn.poly, y: zn.floor(0, 0) + 0.02 });
  terrain.addGroundPads?.(pads);

  return { replacedIds, colliders, update };
}

function onCut(p: P2, c: HalfPlane): boolean {
  return Math.abs((p[0] - c.px) * c.nx + (p[1] - c.pz) * c.nz) < 0.05;
}

function computeBounds(poly: P2[]): { minX: number; maxX: number; minZ: number; maxZ: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of poly) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  return { minX, maxX, minZ, maxZ };
}

/** Keep-out rectangle in front of a stair: from the deck edge (ex,ez) down-slope by `run`. */
function rectPolyAlong(ex: number, ez: number, ux: number, uz: number, vx: number, vz: number, run: number, w: number): P2[] {
  const a = run + 1.6;
  const hw = w / 2 + 1.0;
  return [
    [ex + vx * hw + ux * 0.6, ez + vz * hw + uz * 0.6],
    [ex - vx * hw + ux * 0.6, ez - vz * hw + uz * 0.6],
    [ex - vx * hw - ux * a, ez - vz * hw - uz * a],
    [ex + vx * hw - ux * a, ez + vz * hw - uz * a],
  ];
}

/**
 * Removes OSM trees / planter shrubs that fall inside a canteen hall (they would grow through
 * the roof and the tables). Runs before buildCampus, which instances world.trees/shrubs.
 */
function clearVegetation(world: WorldData, polys: P2[][]): void {
  const inside = (x: number, z: number): boolean =>
    polys.some((p) => pointInPoly(x, z, p));
  const w = world as unknown as { trees?: number[][]; shrubs?: number[] };
  if (Array.isArray(w.trees)) {
    const kept = w.trees.filter((t) => !inside(t[0], t[1]));
    w.trees.length = 0;
    w.trees.push(...kept);
  }
  if (Array.isArray(w.shrubs) && typeof w.shrubs[0] === 'number') {
    const src = w.shrubs;
    const kept: number[] = [];
    for (let i = 0; i + 3 < src.length; i += 4) {
      if (!inside(src[i], src[i + 1])) kept.push(src[i], src[i + 1], src[i + 2], src[i + 3]);
    }
    src.length = 0;
    for (const v of kept) src.push(v);
  }
}

/**
 * Covers a polygon with thin "ceiling" colliders (4 m cells clipped to the polygon) so the
 * third-person camera pulls in under the roof instead of popping above it, and the player can
 * still walk on the roof top. The player is unaffected below the soffit.
 */
function addCeilingColliders(
  idBase: string,
  poly: P2[],
  bottom: (x: number, z: number) => number,
  top: (x: number, z: number) => number,
  out: ColliderBox[],
  _gh: (x: number, z: number) => number
): void {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of poly) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  const CELL = 4;
  let n = 0;
  for (let x = minX; x < maxX; x += CELL) {
    for (let z = minZ; z < maxZ; z += CELL) {
      const sq: P2[] = [
        [x, z],
        [x + CELL, z],
        [x + CELL, z + CELL],
        [x, z + CELL],
      ];
      const clip = clipPolyToConvex(poly, sq);
      if (clip.length < 3) continue;
      let lo = Infinity;
      let hi = -Infinity;
      for (const [px, pz] of [...clip, [x + CELL / 2, z + CELL / 2] as P2]) {
        lo = Math.min(lo, bottom(px, pz));
        hi = Math.max(hi, top(px, pz));
      }
      out.push(makePolygonCollider(`${idBase}-${n++}`, clip, lo - 0.02, hi, { isRoof: true }));
    }
  }
}
