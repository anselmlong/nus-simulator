import type * as THREE from 'three';
import type { ColliderBox, LandmarkBuildResult, TerrainQuery, WorldData } from '../types';
import { buildCentralLandmarks } from './central';
import { buildUtownLandmarks } from './utown';
import { buildCanteenLandmarks } from './canteens';

/**
 * Builds all iconic hand-crafted 3D architectural landmarks across UTown and Kent Ridge
 * campus. Returns replaced OSM building IDs (so generic campus extrusion skips them),
 * walkable/wall colliders (to be registered once by main.ts), and a per-frame update
 * callback for dusk/night illumination, aviation beacons, and animated water shimmer.
 */
export function buildNusLandmarks(
  scene: THREE.Scene,
  world: WorldData,
  terrain: TerrainQuery
): LandmarkBuildResult {
  const utown = buildUtownLandmarks(scene, world, terrain);
  const central = buildCentralLandmarks(scene, world, terrain);
  const canteens = buildCanteenLandmarks(scene, world, terrain);

  const replacedIds = new Set<string>();
  for (const id of utown.replacedIds) replacedIds.add(id);
  for (const id of central.replacedIds) replacedIds.add(id);
  for (const id of canteens.replacedIds) replacedIds.add(id);

  const colliders: ColliderBox[] = [...utown.colliders, ...central.colliders, ...canteens.colliders];

  function update(dt: number, nightFactor: number): void {
    utown.update(dt, nightFactor);
    central.update(dt, nightFactor);
    canteens.update(dt, nightFactor);
  }

  return {
    replacedIds,
    colliders,
    update,
  };
}
