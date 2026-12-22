/**
 * Named, role-based NPCs: idle in place, turn to face the player, show a
 * floating name tag when near, carry a quest marker, and can follow the
 * player during escort objectives.
 */
import * as THREE from 'three';
import { createCharacterMesh } from '../player/avatar';
import { defaultAppearance } from '../constants';
import type { CharacterRig, MoveMode, TerrainQuery } from '../types';
import type { NamedNpcDef, NpcProp } from './content';
import { mergeStaticRig } from './mergeRig';
import { skipHiddenMatrices } from '../engine/batching';

export type NpcMarker = 'offer' | 'target' | null;

interface NamedNpc {
  def: NamedNpcDef;
  rig: CharacterRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  homeX: number;
  homeZ: number;
  homeYaw: number;
  speed: number;
  tagSprite: THREE.Sprite | null;
  tagMat: THREE.SpriteMaterial | null;
  markerSprite: THREE.Sprite;
  marker: NpcMarker;
  phase: number;
  hiddenForRide: boolean;
}

const CULL_SQ = 120 * 120;
const TAG_DIST = 18;
const FACE_DIST = 7;

// Shared prop resources (one set for all NPCs)
const propGeo = {
  capCrown: new THREE.CylinderGeometry(0.155, 0.16, 0.09, 14),
  capBrim: new THREE.BoxGeometry(0.2, 0.018, 0.13),
  apron: new THREE.BoxGeometry(0.3, 0.46, 0.02),
  apronStrap: new THREE.BoxGeometry(0.03, 0.2, 0.02),
  lens: new THREE.BoxGeometry(0.075, 0.05, 0.012),
  bridge: new THREE.BoxGeometry(0.05, 0.012, 0.012),
  camBody: new THREE.BoxGeometry(0.15, 0.1, 0.07),
  camLens: new THREE.CylinderGeometry(0.035, 0.035, 0.07, 10),
  strap: new THREE.BoxGeometry(0.02, 0.36, 0.02),
  tote: new THREE.BoxGeometry(0.06, 0.32, 0.28),
  lanyardCard: new THREE.BoxGeometry(0.07, 0.095, 0.01),
};
const propMatCache = new Map<string, THREE.MeshStandardMaterial>();
function propMat(color: string, rough = 0.8): THREE.MeshStandardMaterial {
  const key = `${color}|${rough}`;
  let m = propMatCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.04 });
    propMatCache.set(key, m);
  }
  return m;
}

function wrapAngle(a: number): number {
  let r = (a + Math.PI) % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r - Math.PI;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function makeTagTexture(name: string, role: string): { tex: THREE.CanvasTexture; aspect: number } {
  const W = 640;
  const H = 150;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.font = 'italic 800 56px "Barlow Condensed", "Arial Narrow", sans-serif';
  const nameText = name.toUpperCase();
  const nameW = ctx.measureText(nameText).width;
  ctx.font = '500 25px Archivo, "Segoe UI", sans-serif';
  const roleW = ctx.measureText(role).width;
  const boxW = Math.min(W - 8, Math.max(nameW, roleW) + 48);
  const bx = (W - boxW) / 2;
  const by = 6;
  const bh = 122;

  // Opaque humid-night plate, 1px sand hairline, coral base rule
  ctx.fillStyle = 'rgba(11, 10, 16, 0.92)';
  roundRect(ctx, bx, by, boxW, bh, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(247, 235, 217, 0.28)';
  ctx.lineWidth = 2;
  roundRect(ctx, bx + 1, by + 1, boxW - 2, bh - 2, 4);
  ctx.stroke();
  ctx.fillStyle = '#FF6B35';
  ctx.fillRect(bx, by + bh - 6, boxW, 6);

  // Pointer notch
  ctx.fillStyle = '#FF6B35';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 12, by + bh);
  ctx.lineTo(W / 2 + 12, by + bh);
  ctx.lineTo(W / 2, by + bh + 14);
  ctx.closePath();
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#F7EBD9';
  ctx.font = 'italic 800 56px "Barlow Condensed", "Arial Narrow", sans-serif';
  ctx.fillText(nameText, W / 2, by + 60, boxW - 32);
  ctx.fillStyle = '#C4B8AA';
  ctx.font = '500 25px Archivo, "Segoe UI", sans-serif';
  ctx.fillText(role, W / 2, by + 98, boxW - 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { tex, aspect: W / H };
}

function makeMarkerTexture(glyph: string, fill: string): THREE.CanvasTexture {
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.translate(S / 2, S / 2);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#0B0A10';
  ctx.fillRect(-40, -40, 80, 80);
  ctx.fillStyle = fill;
  ctx.fillRect(-34, -34, 68, 68);
  ctx.restore();
  ctx.fillStyle = '#0B0A10';
  ctx.font = '800 62px "Barlow Condensed", "Arial Narrow", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(glyph, S / 2, S / 2 + 3);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class NamedNpcSystem {
  private readonly root = new THREE.Group();
  private readonly terrain: TerrainQuery;
  private readonly npcs: NamedNpc[] = [];
  private readonly byId = new Map<string, NamedNpc>();
  private readonly offerMat: THREE.SpriteMaterial;
  private readonly targetMat: THREE.SpriteMaterial;
  private elapsed = 0;

  public followerId: string | null = null;
  public talkingId: string | null = null;

  constructor(scene: THREE.Scene, terrain: TerrainQuery, defs: NamedNpcDef[]) {
    this.terrain = terrain;
    this.root.name = 'NamedNpcs';
    scene.add(this.root);

    this.offerMat = new THREE.SpriteMaterial({
      map: makeMarkerTexture('!', '#FF6B35'),
      transparent: true,
      depthWrite: false,
    });
    this.targetMat = new THREE.SpriteMaterial({
      map: makeMarkerTexture('?', '#2DD4BF'),
      transparent: true,
      depthWrite: false,
    });

    for (let i = 0; i < defs.length; i++) this.spawn(defs[i], i);
  }

  private safeSpot(x: number, z: number): { x: number; y: number; z: number } {
    let cx = x;
    let cz = z;
    let cy = this.terrain.getGroundHeight(cx, cz);
    for (let iter = 0; iter < 4; iter++) {
      const r = this.terrain.resolveHorizontal(cx, cy, cz, 0.45, 1.7);
      cx = r.x;
      cz = r.z;
      cy = this.terrain.getGroundHeight(cx, cz);
      if (!r.hitWall) break;
    }
    return { x: cx, y: cy, z: cz };
  }

  private spawn(def: NamedNpcDef, idx: number): void {
    const app = { ...defaultAppearance(), ...def.look, name: def.name };
    const rig = createCharacterMesh(app);
    rig.root.name = `NamedNpc_${def.id}`;

    if (def.noBackpack) {
      // Backpack is the body child group sitting behind the torso
      for (const c of rig.body.children) {
        if (c instanceof THREE.Group && c.position.z < -0.15 && c.position.y > 0.2) c.visible = false;
      }
    }
    if (def.props) for (const p of def.props) this.addProp(rig, p.kind, p.color);
    mergeStaticRig(rig);
    skipHiddenMatrices(rig.root);

    const markerSprite = new THREE.Sprite(this.offerMat);
    markerSprite.scale.set(0.5, 0.5, 1);
    markerSprite.position.set(0, 2.62, 0);
    markerSprite.visible = false;
    rig.root.add(markerSprite);

    const pos = this.safeSpot(def.x, def.z);
    rig.root.position.set(pos.x, pos.y, pos.z);
    rig.root.rotation.y = def.yaw;
    this.root.add(rig.root);

    const npc: NamedNpc = {
      def,
      rig,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      yaw: def.yaw,
      homeX: pos.x,
      homeZ: pos.z,
      homeYaw: def.yaw,
      speed: 0,
      tagSprite: null,
      tagMat: null,
      markerSprite,
      marker: null,
      phase: idx * 1.31,
      hiddenForRide: false,
    };
    this.npcs.push(npc);
    this.byId.set(def.id, npc);
  }

  private addProp(rig: CharacterRig, kind: NpcProp, color = '#1f2430'): void {
    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    switch (kind) {
      case 'cap': {
        const mat = propMat(color, 0.7);
        add(rig.head, propGeo.capCrown, mat, 0, 0.32, 0);
        add(rig.head, propGeo.capBrim, mat, 0, 0.29, 0.15);
        break;
      }
      case 'apron': {
        const mat = propMat(color, 0.9);
        add(rig.body, propGeo.apron, mat, 0, 0.2, 0.128);
        add(rig.body, propGeo.apronStrap, mat, 0.1, 0.5, 0.105);
        add(rig.body, propGeo.apronStrap, mat, -0.1, 0.5, 0.105);
        break;
      }
      case 'glasses': {
        const mat = propMat('#111318', 0.3);
        add(rig.head, propGeo.lens, mat, 0.05, 0.23, 0.142);
        add(rig.head, propGeo.lens, mat, -0.05, 0.23, 0.142);
        add(rig.head, propGeo.bridge, mat, 0, 0.235, 0.145);
        break;
      }
      case 'camera': {
        const body = propMat('#15161a', 0.4);
        add(rig.body, propGeo.camBody, body, 0, 0.28, 0.16);
        const lens = add(rig.body, propGeo.camLens, propMat('#2a2c33', 0.25), 0, 0.28, 0.21);
        lens.rotation.x = Math.PI / 2;
        const s = add(rig.body, propGeo.strap, body, 0.08, 0.44, 0.12);
        s.rotation.z = 0.5;
        break;
      }
      case 'lanyard': {
        add(rig.body, propGeo.lanyardCard, propMat('#faf8f2', 0.4), 0, 0.22, 0.135);
        break;
      }
      case 'tote': {
        add(rig.body, propGeo.tote, propMat(color, 0.85), 0.23, 0.08, 0.02);
        break;
      }
    }
  }

  public setMarker(id: string, marker: NpcMarker): void {
    const n = this.byId.get(id);
    if (!n || n.marker === marker) return;
    n.marker = marker;
    n.markerSprite.visible = marker !== null;
    if (marker) n.markerSprite.material = marker === 'offer' ? this.offerMat : this.targetMat;
  }

  public clearMarkers(): void {
    for (const n of this.npcs) this.setMarker(n.def.id, null);
  }

  public relocate(id: string, x: number, z: number, yaw: number): void {
    const n = this.byId.get(id);
    if (!n) return;
    const p = this.safeSpot(x, z);
    n.x = n.homeX = p.x;
    n.z = n.homeZ = p.z;
    n.y = p.y;
    n.yaw = n.homeYaw = yaw;
    n.rig.root.position.set(n.x, n.y, n.z);
  }

  /** Make the follower settle where it currently stands. */
  public settleHere(id: string): void {
    const n = this.byId.get(id);
    if (!n) return;
    n.homeX = n.x;
    n.homeZ = n.z;
    n.homeYaw = n.yaw;
  }

  public getPos(id: string): { x: number; y: number; z: number } | null {
    const n = this.byId.get(id);
    return n ? n.rig.root.position : null;
  }

  public getDef(id: string): NamedNpcDef | undefined {
    return this.byId.get(id)?.def;
  }

  /** Nearest named NPC within maxDist (xz metres); writes distance to out.d. */
  public nearest(x: number, y: number, z: number, maxDist: number, out: { d: number }): string | null {
    let best: NamedNpc | null = null;
    let bestSq = maxDist * maxDist;
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (!n.rig.root.visible) continue;
      const dx = n.x - x;
      const dz = n.z - z;
      const dy = n.y - y;
      if (Math.abs(dy) > 3) continue;
      const dSq = dx * dx + dz * dz;
      if (dSq <= bestSq) {
        bestSq = dSq;
        best = n;
      }
    }
    out.d = Math.sqrt(bestSq);
    return best ? best.def.id : null;
  }

  public update(
    dt: number,
    player: { x: number; y: number; z: number; yaw: number; mode: MoveMode; speed: number },
    raining: boolean
  ): void {
    this.elapsed += dt;
    const k = 1 - Math.exp(-dt * 6);

    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      const isFollower = this.followerId === n.def.id;

      if (isFollower) {
        this.updateFollower(n, dt, player);
      } else if (n.speed > 0 || n.x !== n.homeX || n.z !== n.homeZ) {
        n.speed = 0;
      }

      const dx = player.x - n.x;
      const dz = player.z - n.z;
      const distSq = dx * dx + dz * dz;

      if (distSq > CULL_SQ || n.hiddenForRide) {
        if (n.rig.root.visible) n.rig.root.visible = false;
        continue;
      }
      if (!n.rig.root.visible) n.rig.root.visible = true;

      // Face the player when near or talking; otherwise ease back to idle yaw
      if (!isFollower) {
        let targetYaw = n.homeYaw + Math.sin(this.elapsed * 0.35 + n.phase) * 0.25;
        if (distSq < FACE_DIST * FACE_DIST || this.talkingId === n.def.id) targetYaw = Math.atan2(dx, dz);
        n.yaw += wrapAngle(targetYaw - n.yaw) * k;
      }

      n.rig.root.position.set(n.x, n.y, n.z);
      n.rig.root.rotation.y = n.yaw;
      n.rig.update(dt, { speed: n.speed, mode: 'walk', grounded: true, raining });

      // Quest marker bob
      if (n.markerSprite.visible) {
        n.markerSprite.position.y = (raining ? 2.92 : 2.62) + Math.sin(this.elapsed * 2.6 + n.phase) * 0.06;
      }

      // Name tag (lazily built so web fonts are loaded by then)
      const showTag = distSq < TAG_DIST * TAG_DIST;
      if (showTag && !n.tagSprite) this.buildTag(n);
      if (n.tagSprite && n.tagMat) {
        n.tagSprite.visible = showTag;
        if (showTag) {
          const d = Math.sqrt(distSq);
          n.tagMat.opacity = Math.min(1, (TAG_DIST - d) / 4);
          n.tagSprite.position.y = raining ? 2.5 : 2.2;
        }
      }
    }
  }

  private buildTag(n: NamedNpc): void {
    const { tex, aspect } = makeTagTexture(n.def.name, n.def.role);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 });
    const s = new THREE.Sprite(mat);
    const w = 2.1;
    s.scale.set(w, w / aspect, 1);
    s.position.set(0, 2.2, 0);
    s.renderOrder = 5;
    n.rig.root.add(s);
    n.tagSprite = s;
    n.tagMat = mat;
    // Marker sits above the tag
    n.markerSprite.position.y = 2.62;
  }

  private updateFollower(
    n: NamedNpc,
    dt: number,
    p: { x: number; y: number; z: number; yaw: number; mode: MoveMode; speed: number }
  ): void {
    const inVehicle = p.mode === 'bus' || p.mode === 'fly';
    if (inVehicle) {
      n.hiddenForRide = true;
      n.speed = 0;
      return;
    }
    // Target: beside and slightly behind the player, out of the camera's line of sight
    const tx = p.x - Math.sin(p.yaw) * 0.9 + Math.cos(p.yaw) * 1.8;
    const tz = p.z - Math.cos(p.yaw) * 0.9 - Math.sin(p.yaw) * 1.8;
    let dx = tx - n.x;
    let dz = tz - n.z;
    let dist = Math.hypot(dx, dz);

    if (n.hiddenForRide || dist > 38) {
      // Catch up after a bus ride / long sprint: appear right behind the player
      const s = this.safeSpot(tx, tz);
      n.x = s.x;
      n.z = s.z;
      n.y = s.y;
      n.hiddenForRide = false;
      dx = tx - n.x;
      dz = tz - n.z;
      dist = Math.hypot(dx, dz);
    }

    if (dist > 0.6) {
      const want = Math.min(8.5, Math.max(1.4, dist * 1.6, p.speed));
      const step = Math.min(dist, want * dt);
      const nx = n.x + (dx / dist) * step;
      const nz = n.z + (dz / dist) * step;
      const r = this.terrain.resolveHorizontal(nx, n.y, nz, 0.36, 1.65);
      n.x = r.x;
      n.z = r.z;
      n.y = this.terrain.getGroundHeight(n.x, n.z);
      n.speed = want;
      n.yaw += wrapAngle(Math.atan2(dx, dz) - n.yaw) * (1 - Math.exp(-dt * 9));
    } else {
      n.speed = 0;
      const fx = p.x - n.x;
      const fz = p.z - n.z;
      n.yaw += wrapAngle(Math.atan2(fx, fz) - n.yaw) * (1 - Math.exp(-dt * 5));
    }
  }

  /** Stop following and walk-free; returns npc to home if `goHome`. */
  public setFollower(id: string | null): void {
    if (this.followerId === id) return;
    const prev = this.followerId ? this.byId.get(this.followerId) : null;
    if (prev) {
      prev.hiddenForRide = false;
      prev.speed = 0;
    }
    this.followerId = id;
  }
}
