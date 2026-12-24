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
/** Ground heights are kept on one global lattice; collision and drawing read the same numbers. */
export const GROUND_CELL = 2.5;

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

/** Interleaved vertex, 16 bytes: int16 pos xyz + pad, int8 normal xyz + uint8 AO, uint8 rgb + uint8 material. */
export const VERTEX_STRIDE = 16;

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
  /** Level 0 only. */
  collision?: CollisionHeader;
}
export interface CollisionHeader {
  /** (LEAF / GROUND_CELL + 1)^2 float32 heights. */
  heightOff: number;
  /** Walls: float32 x0 z0 x1 z1 yBottom yTop. */
  wallOff: number;
  wallCount: number;
  /** Walkable decks above the ground: float32 count-prefixed rings, [n, y, x, z, x, z, ...]. */
  floorOff: number;
  floorLen: number;
  /** Planted shrubs drawn close up: float32 x y z size. */
  shrubOff: number;
  shrubCount: number;
}

export interface NodeEntry {
  l: number;
  x: number;
  z: number;
  y0: number;
  y1: number;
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
  /** Instances are TREE_FLOATS float32 each: x y z scale species yaw tint 0. */
  trees: { file: string; count: number; species: { name: string; radius: number; height: number; extent: number }[] };
  treeMeshes: { file: string; lods: { species: number; lod: number; header: MeshHeader }[] };
  textures: { leaves: string; impostors: string; noise: string };
  areas: AreaEntry[];
  /** Coarse ground grid (size x size Int16 decimetres, base64) for shadows and fly mode before leaf tiles load. */
  ground: { size: number; data: string };
}
export const TREE_FLOATS = 8;
/** Tree and shrub meshes are authored in metres at this step. */
export const TREE_STEP = 1 / 1024;
export const IMPOSTOR = { az: 8, el: [2, 18, 35, 55, 80], cell: 128 } as const;
