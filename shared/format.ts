/**
 * Baked tile format, shared by the baker (Node) and the app (browser + worker).
 *
 * The world is a square quadtree. Level 0 is the leaf (full detail); each level up doubles the tile size and carries
 * its own coarser geometry, emitted by the same authoring calls, never by post-hoc mesh decimation of buildings.
 */
export const WORLD = { minX: -1120, minZ: -1520, size: 2560 } as const;
export const LEAF = 160;
export const LEVELS = 4;
export const GROUND_TEX = 512;
/** The map of what each ground surface is made of (bake/ground.ts), two bytes a texel. */
export const GROUND_KIND_TEX = 256;
export const DRIVE_KIND = { asphalt: 0, carpark: 1, red: 2, setts: 3 } as const;
export const PAVE_KIND = { concrete: 0, brick: 1, stone: 2, apron: 3 } as const;
export const GREEN_KIND = { bed: 0, forest: 1, turf: 2 } as const;
/** Ground heights are kept on one global lattice; collision and drawing read the same numbers. */
export const GROUND_CELL = 2.5;
/** Metres per cell of the kerb-top raise that walkers stand on. */
export const RAISE_CELL = 0.5;

export const tileSize = (level: number) => LEAF << level;
export const tilesAcross = (level: number) => WORLD.size / tileSize(level);
export const tileOrigin = (level: number, ix: number, iz: number): [number, number] => [
  WORLD.minX + ix * tileSize(level),
  WORLD.minZ + iz * tileSize(level),
];
/** Metres per position unit (int16) at a level. */
export const posStep = (level: number) => 1 / (128 >> level);
/** The signed distances in the ground texture saturate at this many metres. */
export const sdfRange = (level: number) => 1.6 * (1 << level);

/** Interleaved vertex, 16 bytes: int16 pos xyz + uint16 weather, int8 normal xyz + uint8 AO, uint8 rgb + uint8 material. */
export const VERTEX_STRIDE = 16;
/**
 * Where rain and dirt act on a wall, one uint16 a vertex. Low 10 bits: height of the ground below, decimetres. High 6:
 * 63 less the metres down from the top edge of the vertex's own face, in steps of 0.2 (0: not a wall, or far down one). Both run evenly across a
 * face, so the shader can place splash dirt and the streaks under a sill without a texture.
 */
export const WEATHER = { ground: 0.1, drop: 0.2, none: 63 } as const;
export const packWeather = (ground: number, drop: number) =>
  Math.max(0, Math.min(1023, Math.round(ground / WEATHER.ground))) |
  (Math.max(0, WEATHER.none - Math.max(0, Math.round(drop / WEATHER.drop))) << 10);

export interface MeshHeader {
  vertexCount: number;
  indexCount: number;
  vOff: number;
  vLen: number;
  iOff: number;
  iLen: number;
}
export interface TileHeader {
  solid: MeshHeader | null;
  ground: MeshHeader;
  /** Planar RGBA, delta filtered per row: R asphalt, G paving, B planting (signed distances), A sky visibility. */
  tex: { off: number; len: number };
  /** GROUND_KIND_TEX squared, RG. */
  kinds: { off: number; len: number };
  /** Level 0 only. */
  collision?: CollisionHeader;
}
export interface CollisionHeader {
  /** (LEAF / GROUND_CELL + 1)^2 float32 heights. */
  heightOff: number;
  /** (LEAF / RAISE_CELL)^2 uint8 centimetres: how far kerbs and verges stand above the heights. */
  raiseOff: number;
  /** Walls: float32 x0 z0 x1 z1 yBottom yTop. */
  wallOff: number;
  wallCount: number;
  /** Walkable decks above the ground: float32 count-prefixed rings, [n, y, x, z, x, z, ...]. */
  floorOff: number;
  floorLen: number;
  /** Low planting drawn close up: PLANT_FLOATS float32 each (shared/flora.ts). */
  shrubOff: number;
  shrubCount: number;
}

export interface NodeEntry {
  l: number;
  x: number;
  z: number;
  y0: number;
  y1: number;
  /** Real x0 z0 x1 z1 of its triangles: they go to a tile by centroid, so they stick out of its square. */
  b: [number, number, number, number];
  bytes: number;
  tris: number;
  /** Content hash, so an unchanged tile stays in the browser cache across deploys. */
  v: string;
}
export interface AreaEntry {
  id: string;
  name: string;
  mode: 'walk' | 'fly';
  pos: [number, number, number];
  look: [number, number, number];
  fly?: { pos: [number, number, number]; look: [number, number, number] };
}
export interface Manifest {
  version: string;
  nodes: NodeEntry[];
  /** Instances are TREE_FLOATS float32 each: x y z scale species yaw tint. Meshes: two per species, then PLANTS, then their far stand-in. */
  trees: { file: string; count: number };
  treeMeshes: { file: string; lods: MeshHeader[] };
  textures: { leaves: string; impostors: string; normals: string; noise: string; detail: string };
  areas: AreaEntry[];
  /** Coarse ground grid (size x size Int16 decimetres, base64) for shadows and fly mode before leaf tiles load. */
  ground: { size: number; data: string };
}
export const TREE_FLOATS = 7;
/** Tree and shrub meshes are authored in metres at this step. */
export const TREE_STEP = 1 / 1024;
/** Distant views: each species fills a block of `az` x `el` cells, blocks two across, 2048 square in all. */
export const IMPOSTOR = { az: 8, el: [3, 20, 42, 75], cell: 128, across: 2, down: 4 } as const;
