/**
 * Quest waypoint: a 3D light beam + ground ring at the target, and a
 * screen-space marker that sits on the target when visible or clamps to the
 * screen edge (with an arrow) when it is off-screen or behind the camera.
 */
import * as THREE from 'three';
import type { TerrainQuery } from '../types';

const BEAM_H = 160;

export class QuestWaypoint {
  private readonly group = new THREE.Group();
  private readonly beamOuter: THREE.Mesh;
  private readonly beamInner: THREE.Mesh;
  private readonly ring: THREE.Mesh;
  private readonly pulse: THREE.Mesh;
  private readonly outerMat: THREE.MeshBasicMaterial;
  private readonly innerMat: THREE.MeshBasicMaterial;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly pulseMat: THREE.MeshBasicMaterial;
  private readonly terrain: TerrainQuery;

  private readonly el: HTMLDivElement;
  private readonly arrowEl: HTMLDivElement;
  private readonly distEl: HTMLSpanElement;
  private readonly labelEl: HTMLSpanElement;

  private readonly tmp = new THREE.Vector3();
  private readonly camFwd = new THREE.Vector3();
  private lastDistTxt = '';
  private lastLabel = '';
  private t = 0;
  private active = false;
  private targetX = 0;
  private targetZ = 0;
  private groundY = 0;

  constructor(scene: THREE.Scene, uiRoot: HTMLElement, terrain: TerrainQuery) {
    this.terrain = terrain;
    this.group.name = 'QuestWaypoint';
    this.group.visible = false;
    scene.add(this.group);

    const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true);
    beamGeo.translate(0, 0.5, 0);
    this.outerMat = new THREE.MeshBasicMaterial({
      color: 0xff6b35,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    this.innerMat = new THREE.MeshBasicMaterial({
      color: 0xffb38a,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    this.beamOuter = new THREE.Mesh(beamGeo, this.outerMat);
    this.beamOuter.scale.set(1.3, BEAM_H, 1.3);
    this.beamInner = new THREE.Mesh(beamGeo, this.innerMat);
    this.beamInner.scale.set(0.32, BEAM_H, 0.32);
    this.beamOuter.renderOrder = 3;
    this.beamInner.renderOrder = 3;
    this.beamOuter.frustumCulled = false;
    this.beamInner.frustumCulled = false;

    const ringGeo = new THREE.RingGeometry(0.92, 1, 64);
    ringGeo.rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0xff6b35,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.pulseMat = this.ringMat.clone();
    this.ring = new THREE.Mesh(ringGeo, this.ringMat);
    this.pulse = new THREE.Mesh(ringGeo, this.pulseMat);
    this.ring.renderOrder = 3;
    this.pulse.renderOrder = 3;

    this.group.add(this.beamOuter, this.beamInner, this.ring, this.pulse);

    // Screen marker
    this.el = document.createElement('div');
    this.el.className = 'wp hidden';
    this.el.innerHTML = `
      <div class="wp-arrow"></div>
      <div class="wp-diamond"></div>
      <div class="wp-text"><span class="wp-label"></span><span class="wp-dist"></span></div>
    `;
    uiRoot.appendChild(this.el);
    this.arrowEl = this.el.querySelector('.wp-arrow') as HTMLDivElement;
    this.distEl = this.el.querySelector('.wp-dist') as HTMLSpanElement;
    this.labelEl = this.el.querySelector('.wp-label') as HTMLSpanElement;
  }

  public set(x: number, z: number, radius: number, label: string): void {
    if (!this.active || x !== this.targetX || z !== this.targetZ) {
      this.targetX = x;
      this.targetZ = z;
      this.groundY = this.terrain.getGroundHeight(x, z);
      this.group.position.set(x, this.groundY, z);
    }
    const r = Math.min(Math.max(radius, 2.5), 30);
    this.ring.scale.set(r, 1, r);
    if (label !== this.lastLabel) {
      this.lastLabel = label;
      this.labelEl.textContent = label;
    }
    if (!this.active) {
      this.active = true;
      this.group.visible = true;
      this.el.classList.remove('hidden');
    }
  }

  public hide(): void {
    if (!this.active) return;
    this.active = false;
    this.group.visible = false;
    this.el.classList.add('hidden');
  }

  /** Returns horizontal distance to target (or -1 if inactive). */
  public update(dt: number, camera: THREE.PerspectiveCamera, px: number, pz: number, suppressScreen: boolean): number {
    if (!this.active) return -1;
    this.t += dt;
    const dist = Math.hypot(this.targetX - px, this.targetZ - pz);

    // Beam fades as you approach so it doesn't white-out the view
    const near = Math.min(1, Math.max(0, (dist - 6) / 40));
    this.outerMat.opacity = 0.05 + 0.13 * near;
    this.innerMat.opacity = 0.14 + 0.4 * near;
    this.ring.position.y = 0.18;
    const pu = (this.t * 0.6) % 1;
    const rs = this.ring.scale.x * (0.25 + pu * 0.75);
    this.pulse.scale.set(rs, 1, rs);
    this.pulse.position.y = 0.2;
    this.pulseMat.opacity = 0.7 * (1 - pu);

    if (suppressScreen) {
      this.el.style.opacity = '0';
      return dist;
    }
    this.el.style.opacity = '';

    // Screen-space marker
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.tmp.set(this.targetX, this.groundY + 2.2, this.targetZ);
    camera.getWorldDirection(this.camFwd);
    const toX = this.tmp.x - camera.position.x;
    const toY = this.tmp.y - camera.position.y;
    const toZ = this.tmp.z - camera.position.z;
    const behind = toX * this.camFwd.x + toY * this.camFwd.y + toZ * this.camFwd.z < 0;
    this.tmp.project(camera);
    let sx = (this.tmp.x * 0.5 + 0.5) * w;
    let sy = (-this.tmp.y * 0.5 + 0.5) * h;
    // Keep clear of HUD plates: top telemetry, bottom keybind strip / minimap
    const mx = 72;
    const mTop = 84;
    const mBot = 120;
    const onScreen = !behind && sx >= mx && sx <= w - mx && sy >= mTop && sy <= h - mBot;

    if (!onScreen) {
      // Direction from screen centre; flip when behind the camera
      let dx = sx - w / 2;
      let dy = sy - h / 2;
      if (behind) {
        dx = -dx;
        dy = -dy;
        if (Math.abs(dy) < 1 && Math.abs(dx) < 1) dy = h;
      }
      const cy = (mTop + h - mBot) / 2;
      const sxScale = (w / 2 - mx) / Math.max(1e-3, Math.abs(dx));
      const syScale = (dy < 0 ? cy - mTop : h - mBot - cy) / Math.max(1e-3, Math.abs(dy));
      const s = Math.min(sxScale, syScale);
      sx = w / 2 + dx * s;
      sy = cy + dy * s;
      const ang = Math.atan2(dy, dx);
      this.arrowEl.style.transform = `rotate(${ang.toFixed(3)}rad) translateX(26px)`;
      this.el.classList.add('edge');
    } else {
      this.el.classList.remove('edge');
    }
    this.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;

    const txt = dist >= 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`;
    if (txt !== this.lastDistTxt) {
      this.lastDistTxt = txt;
      this.distEl.textContent = txt;
    }
    return dist;
  }
}
