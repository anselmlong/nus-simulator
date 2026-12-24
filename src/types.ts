import type * as THREE from 'three';

export type BuildingStyle =
  | 'academic'
  | 'utown'
  | 'glass'
  | 'hall'
  | 'rc'
  | 'canteen'
  | 'sports'
  | 'transit'
  | 'landmark'
  | 'generic';

export interface BuildingDef {
  id: string;
  name?: string;
  poly: [number, number][];
  holes?: [number, number][][];
  height: number;
  levels: number;
  minHeight?: number;
  roof?: 'flat' | 'hip' | 'gable' | 'dome' | 'curved';
  roofColour?: string;
  wallColour?: string;
  roofMaterial?: string;
  /** Ground-truth overrides (enrich_world.py) */
  wall?: string;
  accent?: string;
  facade?: string;
  pilotis?: boolean;
  slopeLevels?: number;
  /** Not drawn: OSM building:part entries in the list cover this outline with the real massing */
  partsOnly?: boolean;
  /** OSM building=roof: a canopy on posts, open underneath */
  openRoof?: boolean;
  style: BuildingStyle;
  area?: string;
  landmark?: string;
  cx: number;
  cz: number;
}

export type RoadKind =
  | 'expressway'
  | 'primary'
  | 'secondary'
  | 'campus'
  | 'service'
  | 'footway'
  | 'steps'
  | 'cycleway'
  | 'covered';

export interface RoadDef {
  id: string;
  name?: string;
  kind: RoadKind;
  pts: [number, number][];
  width: number;
  bridge?: boolean;
  tunnel?: boolean;
  /** Drawn by a hand-built landmark (scripts/data/road_overrides.json): no generic linkway. */
  landmark?: boolean;
  /** OSM lanes on driveable ways (scripts/data/osm_roads.json); width is sized from it */
  lanes?: number;
  /** with lanes: a two-way way (kerb lane each side; even lane count, a single shared lane, or a split from lanesLeft) */
  twoWay?: boolean;
  /** with twoWay: OSM lanes:forward when the split is uneven (forward lanes run on the u = 0 / left side) */
  lanesLeft?: number;
  /** [from, to] metres along pts where the centre line is LTA type F (continuous) instead of the broken type E
   *  (scripts/data/road_overrides.json "centreLine", read off z19 imagery) */
  centreLineRuns?: [number, number][];
  /** [side, from, to]: double yellow kerb line broken over [from, to] metres along pts on side 0 (u = 0, left of
   *  the node order) or 1 (right), at junction mouths (scripts/enrich_world.py apply_yellow_line_gaps) */
  yellowGaps?: [number, number, number][];
  /** [side, from, to]: LTA bus-stop box (SDRE14/11/BUS1, 3.0 m out from the kerb) on side 0 (u = 0) or 1 over
   *  [from, to] metres along pts; may run past the way's ends (continues on the next way), the shader clips
   *  (scripts/enrich_world.py apply_bus_stop_boxes) */
  busBoxes?: [number, number, number][];
  /** highway=motorway mainline: the width includes a left hard shoulder (low confidence 2.5 m) */
  hardShoulder?: boolean;
  /** footway paving (scripts/enrich_world.py apply_kerbside_footpaths): 'brick' = red clay pavers, else concrete slabs */
  surface?: 'brick' | 'concrete';
  /** OSM maxheight (m) on a road under a bridge (scripts/data/road_overrides.json): deck soffit clearance */
  maxheight?: number;
  /** highway=steps only, from OSM (scripts/data/osm_steps.json): direction along pts */
  incline?: 'up' | 'down';
  /** highway=steps only: OSM step_count (risers) */
  stepCount?: number;
  /** highway=steps only: OSM handrail=yes/no */
  handrail?: boolean;
  /** highway=steps only: conveying=* (an escalator, not a stair) */
  conveying?: boolean;
  /** highway=steps only: covered=yes */
  covered?: boolean;
  /** highway=steps only: OSM indoor=yes (inside a structure the base footprints may miss) */
  indoor?: boolean;
  /** highway=steps only: every OSM level < 0 or tunnel=yes (e.g. MRT station flights) */
  underground?: boolean;
  /** OSM traces a switchback / dogleg whose legs sit side by side (scripts/data/road_overrides.json
   *  switchback): width is one leg's width; stairs climb by arc length, not by the DTM */
  switchback?: boolean;
  /** covered switchback: one roof over all its legs (centreline + width) instead of a roof per leg */
  roofPts?: [number, number][];
  roofWidth?: number;
}

export type LanduseKind =
  | 'grass'
  | 'forest'
  | 'park'
  | 'pitch'
  | 'tennis'
  | 'basketball'
  | 'track'
  | 'water'
  | 'pool'
  | 'plaza'
  | 'parking';

export interface LanduseDef {
  kind: LanduseKind;
  name?: string;
  poly: [number, number][];
  holes?: [number, number][][];
}

export interface BusStopDef {
  id: string;
  name: string;
  code?: string;
  /** 5-digit LTA bus stop code, only for stops on public roads that have one */
  ltaCode?: string;
  x: number;
  z: number;
  /** Shelter pad centre when it is set back from the stop point to clear the kerb (enrich_world.py) */
  shelterX?: number;
  shelterZ?: number;
  /** Raised planter / low retaining wall behind the shelter pad (photo-sourced, low confidence): height, bed depth (m) */
  planter?: { h: number; d: number };
  /** Open concrete U-drain behind the kerbside footpath (photo-sourced, low confidence): centreline, overall width (m) */
  uDrain?: { pts: [number, number][]; w: number };
  /** Steel gully gratings in the gutter at the kerb (photo-sourced, low confidence): [x, z, yaw]*, length, width (m) */
  gratings?: { at: [number, number, number][]; l: number; w: number };
  routes: string[];
}

export type IsbRouteId = 'A1' | 'A2' | 'D1' | 'D2' | 'K' | 'R1' | 'R2';

export interface BusRouteDef {
  /** Service code (A1, A2, D1, D2, K). Paired one-way services (R1 + R2) share one closed route. */
  id: IsbRouteId;
  name: string;
  color: string;
  pts: [number, number][];
  /** svc = the service the bus runs after departing this stop (differs from id only for R1/R2). */
  stops: { stopId: string; name: string; ptIdx: number; svc?: IsbRouteId }[];
}

export interface CanteenDef {
  id: string;
  name: string;
  area: string;
  tagline: string;
  x: number;
  z: number;
  radius: number;
}

export interface AreaDef {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  radius: number;
  priority: number;
  teleport?: [number, number];
  flyover?: {
    pos: [number, number, number];
    look: [number, number, number];
  };
}

export interface DtmGrid {
  cols: number;
  rows: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Row-major elevations in meters above elevBase (row 0 = minZ, row rows-1 = maxZ) */
  elevs: number[];
}

/**
 * Local ground shaping under an OSM steps flight the coarse DTM smooths away
 * (scripts/data/ground_patches.json via enrich_world.py; applied in src/engine/terrain.ts).
 */
export interface GroundPatchDef {
  /** OSM steps way (or a named patch id for 'grade' patches) */
  id: string;
  /**
   * 'grade': instead of a linear height change, lower the ground inside the box to a straight
   * grade from the DTM height at a to the DTM height at b (never raises it): a cutting, e.g. the
   * AYE under the South Buona Vista Road flyover, where the DSM-derived DTM drapes the expressway
   * over the flyover's hump. rise / anchor are ignored.
   */
  mode?: 'grade';
  /**
   * 'grade' along a polyline (e.g. a road ramp's ways joined end to end) instead of the a -> b
   * line: the grade runs by arc length, side / sideFalloff measure from the polyline.
   */
  path?: [number, number][];
  /** 'grade': target heights at the two ends (default: the DTM there) */
  tA?: number;
  tB?: number;
  /** 'grade': also raise the ground up to the grade (an embankment), not only cut */
  fill?: boolean;
  /**
   * polyline 'grade': vehicle bridge ways on the ramp whose deck follows this shaped ground, even
   * below the unshaped DTM (the DTM holds a knoll / canopy there, not the deck: src/engine/bridges.ts)
   */
  decks?: string[];
  /** low and high end of the flight [x, z] */
  a: [number, number];
  b: [number, number];
  /** metres from a up to b */
  rise: number;
  /** which end keeps the DTM height ('mid' splits the change between both) */
  anchor: 'low' | 'high' | 'mid';
  /** metres the end levels hold beyond the flight, then blend back to the DTM */
  plateau: number;
  falloff: number;
  /** flat half-width across the flight, then blend width */
  side: number;
  sideFalloff: number;
  confidence?: string;
}

export interface WorldData {
  /** local ground shaping under steps flights (enrich_world.py) */
  groundPatches?: GroundPatchDef[];
  /** Flat [x, z, size, kind]* planter shrubs & hedges (enrich_world.py) */
  shrubs?: number[];
  /** NUS wayfinding pylons (enrich_world.py) */
  signs?: { name: string; x: number; z: number; rot: number }[];
  v: number;
  origin: { lat: number; lon: number; elevBase: number };
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  dtm: DtmGrid;
  buildings: BuildingDef[];
  roads: RoadDef[];
  landuse: LanduseDef[];
  /** [x, z, radius, speciesIdx] (0=raintree, 1=palm, 2=tropical, 3=shrub, 4=ornamental) */
  trees: [number, number, number, number][];
  busStops: BusStopDef[];
  /** Steel gully gratings in the gutter along campus kerbs (enrich_world.py apply_gutter_gratings, low confidence):
   *  l x w metres, at = flat [x, z, yaw, ...] (yaw = way heading, length along the kerb) */
  gutterGratings?: { l: number; w: number; at: number[] };
  /** Turning kerb returns at campus junction corners (enrich_world.py apply_yellow_line_gaps, kerb_returns.json, low
   *  confidence): flat [Ox, Oz, R, nAx, nAz, nBx, nBz, clsA, clsB] per corner (arc centre, radius, unit vectors from
   *  the centre to the two tangent points, road class of each arm: 0 service, 1 campus, 2 major, 3 expressway) */
  kerbReturns?: number[];
  /** Channelising island tapers (LTA SDRE14/9/TMM2 nosing): flat [returnIndex, slope, PAx, PAz, PBx, PBz] per
   *  slip-lane island nose; the kerbReturns entry returnIndex sits on the set-back faces, which meet the kerb lines at
   *  PA / PB (slope: kerb-to-face set-back per metre of face from P) */
  kerbReturnTapers?: number[];
  busRoutes: BusRouteDef[];
  canteens: CanteenDef[];
  areas: AreaDef[];
}

export interface ColliderBox {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  /** Optional 2D polygon for tighter horizontal collision */
  poly?: [number, number][];
  isRoof?: boolean;
  isClimbable?: boolean;
}

export interface PlayerAppearance {
  name: string;
  skin: string;
  hair: string;
  hairStyle: number; // 0 short, 1 parted, 2 bob, 3 ponytail, 4 buzz
  top: string;
  topStyle: 'tee' | 'hoodie' | 'polo';
  pants: string;
  shoes: string;
  backpack: string;
  faculty: string;
}

export type MoveMode =
  | 'walk'
  | 'sprint'
  | 'air'
  | 'bike'
  | 'glide'
  | 'swing'
  | 'wallrun'
  | 'climb'
  | 'fly'
  | 'bus';

export type WeatherKind = 'clear' | 'partly_cloudy' | 'overcast' | 'drizzle' | 'rain' | 'storm';

export interface TimeWeatherState {
  /** Hour of day 0..24 (Singapore time or user override) */
  hour: number;
  /** Whether synced to live Singapore clock & Open-Meteo weather */
  liveMode: boolean;
  weather: WeatherKind;
  weatherLabel: string;
  tempC: number;
  rainIntensity: number; // 0..1
  cloudCover: number; // 0..1
  sunDir: THREE.Vector3;
  sunElevation: number; // radians
  nightFactor: number; // 0 = day, 1 = full night
}

export interface FunModeConfig {
  enabled: boolean;
  creativeFly: boolean;
  webSwing: boolean;
  wallRun: boolean;
  glide: boolean;
  chargeJump: boolean;
  ledgeClimb: boolean;
}

export interface BusSnapshot {
  id: string;
  routeId: IsbRouteId;
  color: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  nextStop: string;
  atStop: boolean;
}

export interface RemotePlayer {
  id: string;
  name: string;
  appearance: PlayerAppearance;
  x: number;
  y: number;
  z: number;
  yaw: number;
  mode: MoveMode;
  speed: number;
  chatText?: string;
  chatUntil?: number;
  isIt?: boolean;
}

export interface WorldNote {
  id: string;
  author: string;
  text: string;
  x: number;
  y: number;
  z: number;
  createdAt: number;
}

export interface LeaderboardEntry {
  id?: string;
  name: string;
  ms: number;
  funMode: boolean;
  createdAt: number;
}

export interface TagState {
  active: boolean;
  itId: string | null;
  itName: string | null;
  players: { id: string; name: string }[];
  endsAt: number;
  pendingInviteFrom?: { id: string; name: string } | null;
}

export interface CanteenHopState {
  active: boolean;
  startedAt: number;
  elapsedMs: number;
  visited: Set<string>;
  remaining: CanteenDef[];
  usedFunMode: boolean;
  lastFinishedMs: number | null;
}

export interface TerrainQuery {
  getGroundHeight(x: number, z: number): number;
  /**
   * Level floors (terraced canteen decks) that override the DTM inside their polygon, so NPCs,
   * markers and spawns stand on the deck instead of the buried slope. Meshes built before the
   * call (terrain, paths) keep the natural slope; the deck geometry covers it.
   */
  /** Height of the rendered terrain mesh (may differ from the bilinear DTM by a few dm). */
  getMeshHeight?(x: number, z: number): number;
  addGroundPads?(pads: { poly: [number, number][]; y: number }[]): void;
  /** Hide the rendered ground layers above y inside each polygon (floors dug into the slope). */
  addTerrainCuts?(cuts: { poly: [number, number][]; y: number }[]): void;
  getSurfaceHeight(x: number, z: number, fromY: number): number;
  getGroundNormal(x: number, z: number, out?: THREE.Vector3): THREE.Vector3;
  resolveHorizontal(x: number, y: number, z: number, radius: number, height: number): {
    x: number;
    z: number;
    hitWall: boolean;
    wallNormalX: number;
    wallNormalZ: number;
    wallTopY: number;
  };
  raycastSwingAnchor(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number
  ): THREE.Vector3 | null;
  addColliders(boxes: ColliderBox[]): void;
}

export interface CharacterAnimState {
  speed: number;
  mode: MoveMode;
  grounded: boolean;
  raining: boolean;
  /** Vertical velocity for jump/fall pose */
  vy?: number;
  /** Charge jump progress 0..1 */
  charge?: number;
  /** Wallrun side: -1 left, +1 right, 0 none */
  wallSide?: number;
}

export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  bikeGroup: THREE.Group;
  gliderGroup: THREE.Group;
  umbrellaGroup: THREE.Group;
  setAppearance(appearance: PlayerAppearance): void;
  update(dt: number, state: CharacterAnimState): void;
  dispose(): void;
}

export interface LandmarkBuildResult {
  replacedIds: Set<string>;
  colliders: ColliderBox[];
  update(dt: number, nightFactor: number): void;
}

