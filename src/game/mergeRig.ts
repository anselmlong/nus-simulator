/**
 * Draw-call reduction for NPC character rigs.
 *
 * createCharacterMesh() builds ~130 small meshes per character. For NPCs whose
 * appearance never changes we can bake every visible static mesh into one
 * mesh per (parent group, material): animated pivots (body, head, arms, legs)
 * keep working because the groups themselves are untouched.
 *
 * Skips the umbrella subtree (its canopy mesh is scaled at runtime) and drops
 * the bike / glider rigs entirely (NPCs never ride or glide).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CharacterRig } from '../types';

export function mergeStaticRig(rig: CharacterRig): void {
  // NPCs never bike or glide: drop those subtrees outright
  rig.bikeGroup.clear();
  rig.gliderGroup.clear();

  const skip = new Set<THREE.Object3D>([rig.umbrellaGroup, rig.bikeGroup, rig.gliderGroup]);
  const parents: THREE.Object3D[] = [];
  const collect = (o: THREE.Object3D) => {
    if (skip.has(o)) return;
    parents.push(o);
    for (const c of o.children) collect(c);
  };
  collect(rig.root);

  for (const parent of parents) {
    const buckets = new Map<THREE.Material, THREE.Mesh[]>();
    for (const c of parent.children) {
      if (!(c instanceof THREE.Mesh) || c.children.length > 0 || Array.isArray(c.material)) continue;
      buckets.set(c.material, [...(buckets.get(c.material) ?? []), c]);
    }
    for (const [mat, meshes] of buckets) {
      const visible = meshes.filter((m) => m.visible);
      // Invisible variants (unused hair styles / sleeves) are simply removed
      for (const m of meshes) if (!m.visible) parent.remove(m);
      if (visible.length < 2) continue;
      const geos: THREE.BufferGeometry[] = [];
      let castShadow = false;
      for (const m of visible) {
        m.updateMatrix();
        let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        g.applyMatrix4(m.matrix);
        // Keep a common attribute set
        for (const name of Object.keys(g.attributes)) {
          if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
        }
        if (!g.attributes.uv) {
          g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        }
        if (!g.attributes.normal) g.computeVertexNormals();
        g.morphAttributes = {};
        geos.push(g);
        castShadow ||= m.castShadow;
        parent.remove(m);
      }
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = false;
      parent.add(mesh);
    }
  }
}
