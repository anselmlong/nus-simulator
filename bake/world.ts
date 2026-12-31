import { readFileSync } from 'node:fs';

export const REPO = new URL('../', import.meta.url);
export const loadWorld = (): WorldData => JSON.parse(readFileSync(new URL('data/world.json', REPO), 'utf8'));

export type BuildingStyle =
  'academic' | 'utown' | 'glass' | 'hall' | 'rc' | 'canteen' | 'sports' | 'transit' | 'landmark' | 'generic';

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
  'expressway' | 'primary' | 'secondary' | 'campus' | 'service' | 'footway' | 'steps' | 'cycleway' | 'covered';

export interface RoadDef {
  id: string;
  name?: string;
  kind: RoadKind;
  pts: [number, number][];
  width: number;
  bridge?: boolean;
  /** Underground: not drawn. */
  tunnel?: boolean;
  /** Headroom, m, of a road at grade that runs through or under buildings (scripts/data/passages.json): bake/carve.ts
   *  opens them. */
  passage?: number;
  /** Drawn by a hand-built landmark (scripts/data/road_overrides.json): no generic linkway. */
  landmark?: boolean;
  /** OSM lanes on driveable ways (scripts/data/osm_roads.json); width is sized from it. Service ways carry it only where a
   *  photo shows a painted centre line (road_overrides.json serviceLanes), and keep their width. */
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
  /** false: street photos show no double yellow kerb lines on this campus way (road_overrides.json yellowLines) */
  yellowLines?: boolean;
  /** [side, from, to, hatchFrom?, hatchTo?]: LTA bus-stop box (SDRE14/11/BUS1, 3.0 m out from the kerb) on side 0
   *  (u = 0) or 1 over [from, to] metres along pts; side + 2: no outer yellow line; the optional pair is a hatched
   *  stretch (AS 5). May run past the way's ends (continues on the next way), markings.ts clips
   *  (scripts/enrich_world.py apply_bus_stop_boxes) */
  busBoxes?: number[][];
  /** expressway mainline / ramp (OSM motorway / motorway_link): every lane's width (LTA Civil Design Criteria
   *  E/GD/09/106/A1 table 10.15, 3.7 m) and the left (slow-lane) paved shoulder inside `width` (table 10.17:
   *  2.75 m mainline, 2.0 m ramp); the right shoulder is the rest (scripts/enrich_world.py apply_osm_roads) */
  laneWidth?: number;
  shoulderLeft?: number;
  /** footway paving (scripts/enrich_world.py apply_kerbside_footpaths): 'brick' = red clay pavers, else concrete slabs */
  surface?: 'brick' | 'concrete';
  /** OSM maxheight (m) on a road under a bridge (scripts/data/road_overrides.json): deck soffit clearance */
  maxheight?: number;
  /** Least height, m, of a bridge deck over its whole length (road_overrides.json): one that lies on a structure. */
  deckLevel?: number;
  /** An end node that is an OSM highway=elevator (scripts/data/road_overrides.json liftEnd): the deck stays level to it */
  liftEnd?: [number, number];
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
  /** highway=steps only: photos show it in the open beside a building whose OSM footprint takes it in
   *  (scripts/data/road_overrides.json outdoor), so it is drawn although it lies inside that footprint */
  outdoor?: boolean;
  /** highway=steps only: OSM indoor=yes (inside a structure the base footprints may miss) */
  indoor?: boolean;
  /** every OSM level < 0 or tunnel=yes (MRT station flights), or a basement car park aisle (road_overrides.json) */
  underground?: boolean;
  /** OSM traces a switchback / dogleg whose legs sit side by side (scripts/data/road_overrides.json
   *  switchback): width is one leg's width; stairs climb by arc length, not by the DTM */
  switchback?: boolean;
  /** covered switchback: one roof over all its legs (centreline + width) instead of a roof per leg */
  roofPts?: [number, number][];
  roofWidth?: number;
}

export type LanduseKind =
  'grass' | 'forest' | 'park' | 'pitch' | 'tennis' | 'basketball' | 'track' | 'water' | 'pool' | 'plaza' | 'parking';

export interface LanduseDef {
  kind: LanduseKind;
  name?: string;
  poly: [number, number][];
  holes?: [number, number][][];
  /** Plazas only: grade level, banking back over this many metres (scripts/data/plaza_levels.json). */
  level?: number;
}

export interface BusStopDef {
  id: string;
  name: string;
  code?: string;
  /** 5-digit LTA bus stop code, only for stops on public roads that have one */
  ltaCode?: string;
  /** Public bus services boarding here (LTA DataMall via sgbusdata, scripts/fetch_lta_services.py), plain numbers first */
  publicServices?: string[];
  /** LTA's description of the stop (DataMall via sgbusdata), as on its pole */
  ltaName?: string;
  x: number;
  z: number;
  /** Shelter pad centre when it is set back from the stop point to clear the kerb (enrich_world.py) */
  shelterX?: number;
  shelterZ?: number;
  /** The mapped shelter roof (isb_network.json): the way it runs, and its length and width in metres. No size means the
   *  roof is one of the world's open roofs, so the stop only lays its pad and seats under it. */
  shelter?: { dir: [number, number]; l?: number; w?: number };
  /** Raised planter / low retaining wall behind the shelter pad (photo-sourced, low confidence): height, bed depth (m) */
  planter?: { h: number; d: number };
  /** Open concrete U-drain behind the kerbside footpath (photo-sourced, low confidence): centrelines of its runs, overall width (m) */
  uDrain?: { runs: [number, number][][]; w: number };
  /** Steel gully gratings in the gutter at the kerb (photo-sourced, low confidence): [x, z, yaw]*, length, width (m),
   *  bar direction ('along' = flats running with the kerb; default across) */
  gratings?: { at: [number, number, number][]; l: number; w: number; bars?: 'along' | 'across' };
  /** Inspection-chamber cover in the kerbside footpath (photo-sourced, low confidence): centre, kerb heading, length
   *  along the kerb, width (m), joint across it at `seam` m from the centre along the heading, foot of the centre on
   *  the carriageway edge (where the kerb stands) */
  cover?: { x: number; z: number; yaw: number; l: number; w: number; seam: number; kerb: [number, number] };
  routes: string[];
}

/** Length of a stop's pad along the kerb where no shelter roof is mapped. */
export const PAD_LENGTH = 8.2;
/** The line a stop's pad stretches along, past a disc of the usual pad's half length: a point unless the roof is longer. */
export function shelterSpine(s: BusStopDef): [[number, number], [number, number]] {
  const x = s.shelterX ?? s.x,
    z = s.shelterZ ?? s.z,
    [dx, dz] = s.shelter?.dir ?? [1, 0],
    r = Math.max(0, ((s.shelter?.l ?? PAD_LENGTH) - PAD_LENGTH) / 2);
  return [
    [x - dx * r, z - dz * r],
    [x + dx * r, z + dz * r],
  ];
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
 * (scripts/data/ground_patches.json via enrich_world.py; applied in bake/terrain.ts).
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
   * below the unshaped DTM (the DTM holds a knoll / canopy there, not the deck: bake/streets/decks.ts)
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
  areas: AreaDef[];
}
