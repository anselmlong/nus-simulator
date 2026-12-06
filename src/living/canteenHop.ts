import * as THREE from 'three';
import type {
  CanteenDef,
  CanteenHopState,
  TerrainQuery,
  WorldData,
} from '../types';

export interface CanteenHopCallbacks {
  onStart?: () => void;
  onVisit?: (canteen: CanteenDef, visitedCount: number, total: number) => void;
  onFinish?: (ms: number, funMode: boolean) => void;
  onCancel?: () => void;
}

interface CanteenBeacon {
  canteen: CanteenDef;
  group: THREE.Group;
  ringInner: THREE.Mesh;
  ringOuter: THREE.Mesh;
  beam: THREE.Mesh;
  beamMat: THREE.MeshBasicMaterial;
  diamond: THREE.Group;
  labelSprite: THREE.Sprite;
  baseY: number;
  phase: number;
}

interface CelebrationParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  drag: number;
  gravity: number;
  age: number;
  life: number;
  swayPhase: number;
  swayAmp: number;
}

const CONFETTI_COLORS = [
  '#EF7C00', // NUS Orange
  '#003D7C', // NUS Blue
  '#facc15', // Gold
  '#f43f5e', // Rose
  '#8b5cf6', // Violet
  '#14b8a6', // Teal
  '#22c55e', // Emerald
  '#ffffff', // Crisp White
];

const VISIT_SPARK_COLORS = ['#fbbf24', '#EF7C00', '#fde047', '#fb923c', '#ffffff'];

function wrapAngle(a: number): number {
  let r = (a + Math.PI) % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r - Math.PI;
}

function lerpAngle(a: number, b: number, t: number): number {
  return a + wrapAngle(b - a) * t;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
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

export class CanteenHopSystem {
  private readonly scene: THREE.Scene;
  private readonly world: WorldData;
  private readonly terrain: TerrainQuery;
  private readonly callbacks?: CanteenHopCallbacks;

  private readonly root = new THREE.Group();
  private readonly beaconsGroup = new THREE.Group();
  private readonly particlesGroup = new THREE.Group();

  private readonly beacons: CanteenBeacon[] = [];
  private readonly particles: CelebrationParticle[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];

  private readonly guideArrow: THREE.Group;
  private guideYaw = 0;
  private elapsed = 0;

  private readonly sparkGeo: THREE.OctahedronGeometry;
  private readonly confettiGeo: THREE.PlaneGeometry;

  public state: CanteenHopState;

  constructor(
    scene: THREE.Scene,
    world: WorldData,
    terrain: TerrainQuery,
    callbacks?: CanteenHopCallbacks
  ) {
    this.scene = scene;
    this.world = world;
    this.terrain = terrain;
    this.callbacks = callbacks;

    this.state = {
      active: false,
      startedAt: 0,
      elapsedMs: 0,
      visited: new Set<string>(),
      remaining: [...this.world.canteens],
      usedFunMode: false,
      lastFinishedMs: null,
    };

    this.root.name = 'CanteenHopSystem';
    this.beaconsGroup.name = 'CanteenBeacons';
    this.particlesGroup.name = 'CanteenCelebrationParticles';
    this.root.add(this.beaconsGroup);
    this.root.add(this.particlesGroup);
    this.scene.add(this.root);

    this.sparkGeo = new THREE.OctahedronGeometry(0.18, 0);
    this.confettiGeo = new THREE.PlaneGeometry(0.24, 0.14);

    this.buildBeacons();
    this.guideArrow = this.buildGuideArrow();
    this.guideArrow.visible = false;
    this.root.add(this.guideArrow);
  }

  private createBeamGradientTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    const grad = ctx.createLinearGradient(0, 256, 0, 0);
    grad.addColorStop(0.0, 'rgba(255, 200, 70, 0.85)');
    grad.addColorStop(0.2, 'rgba(239, 124, 0, 0.52)');
    grad.addColorStop(0.65, 'rgba(251, 191, 36, 0.16)');
    grad.addColorStop(1.0, 'rgba(251, 191, 36, 0.0)');

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.ownedTextures.push(tex);
    return tex;
  }

  private createCanteenLabelTexture(canteen: CanteenDef): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext('2d')!;

    // Dark translucent pill with golden-orange border
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    roundRect(ctx, 18, 16, 476, 124, 26);
    ctx.fill();

    const borderGrad = ctx.createLinearGradient(18, 16, 494, 140);
    borderGrad.addColorStop(0, '#fbbf24');
    borderGrad.addColorStop(0.5, '#EF7C00');
    borderGrad.addColorStop(1, '#fde047');
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = 6;
    roundRect(ctx, 18, 16, 476, 124, 26);
    ctx.stroke();

    // Diamond emblem on the left
    ctx.save();
    ctx.translate(64, 78);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-16, -16, 32, 32);
    ctx.strokeStyle = '#fffbeb';
    ctx.lineWidth = 3;
    ctx.strokeRect(-16, -16, 32, 32);
    ctx.restore();

    // Canteen Name
    ctx.fillStyle = '#fffbeb';
    ctx.font = '800 34px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(canteen.name, 108, 60, 364);

    // Area + Tagline
    ctx.fillStyle = '#fdba74';
    ctx.font = '600 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(canteen.area.toUpperCase(), 108, 104, 364);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.ownedTextures.push(tex);
    return tex;
  }

  private buildBeacons(): void {
    const beamTex = this.createBeamGradientTexture();

    const ringInnerGeo = new THREE.TorusGeometry(4.2, 0.24, 10, 40);
    ringInnerGeo.rotateX(Math.PI / 2);

    const ringOuterGeo = new THREE.TorusGeometry(7.8, 0.2, 10, 48);
    ringOuterGeo.rotateX(Math.PI / 2);

    const discGeo = new THREE.CircleGeometry(4.1, 32);
    discGeo.rotateX(-Math.PI / 2);

    const beamGeo = new THREE.CylinderGeometry(1.5, 4.1, 78, 20, 1, true);
    beamGeo.translate(0, 39, 0);

    const diamondGeo = new THREE.OctahedronGeometry(1.55, 0);
    const diamondHaloGeo = new THREE.OctahedronGeometry(1.88, 0);

    const ringMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringOuterMat = new THREE.MeshBasicMaterial({
      color: '#EF7C00',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const discMat = new THREE.MeshBasicMaterial({
      color: '#EF7C00',
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const diamondMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#EF7C00',
      emissiveIntensity: 1.4,
      roughness: 0.18,
      metalness: 0.45,
    });
    const diamondWireMat = new THREE.MeshBasicMaterial({
      color: '#fef08a',
      wireframe: true,
      transparent: true,
      opacity: 0.65,
    });

    this.world.canteens.forEach((canteen, idx) => {
      const baseY = this.terrain.getGroundHeight(canteen.x, canteen.z);
      const group = new THREE.Group();
      group.name = `CanteenBeacon_${canteen.id}`;
      group.position.set(canteen.x, baseY, canteen.z);
      group.visible = false;

      // Ground glowing rings + energy disc
      const ringInner = new THREE.Mesh(ringInnerGeo, ringMat);
      ringInner.position.y = 0.45;
      group.add(ringInner);

      const ringOuter = new THREE.Mesh(ringOuterGeo, ringOuterMat);
      ringOuter.position.y = 0.35;
      group.add(ringOuter);

      const disc = new THREE.Mesh(discGeo, discMat);
      disc.position.y = 0.28;
      group.add(disc);

      // Tall golden-orange sky beacon column
      const beamMat = new THREE.MeshBasicMaterial({
        map: beamTex,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.y = 0.25;
      group.add(beam);

      // Floating rotating diamond crystal
      const diamond = new THREE.Group();
      diamond.position.y = 7.2;
      const core = new THREE.Mesh(diamondGeo, diamondMat);
      diamond.add(core);
      const halo = new THREE.Mesh(diamondHaloGeo, diamondWireMat);
      diamond.add(halo);
      group.add(diamond);

      // Floating canvas label above the diamond
      const labelTex = this.createCanteenLabelTexture(canteen);
      const labelMat = new THREE.SpriteMaterial({
        map: labelTex,
        transparent: true,
        depthWrite: false,
      });
      const labelSprite = new THREE.Sprite(labelMat);
      labelSprite.position.set(0, 11.4, 0);
      labelSprite.scale.set(11.5, 3.6, 1);
      group.add(labelSprite);

      this.beaconsGroup.add(group);
      this.beacons.push({
        canteen,
        group,
        ringInner,
        ringOuter,
        beam,
        beamMat,
        diamond,
        labelSprite,
        baseY,
        phase: idx * 1.05,
      });
    });
  }

  private buildGuideArrow(): THREE.Group {
    const group = new THREE.Group();
    group.name = 'CanteenGuideArrow';

    const arrowMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#EF7C00',
      emissiveIntensity: 1.3,
      roughness: 0.2,
      metalness: 0.4,
    });
    const trimMat = new THREE.MeshBasicMaterial({
      color: '#fef08a',
      transparent: true,
      opacity: 0.85,
    });

    // Sculpted 3D arrow pointing toward local +Z
    const inner = new THREE.Group();

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.76), arrowMat);
    shaft.position.set(0, 0, -0.2);
    inner.add(shaft);

    const head = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.72, 4), arrowMat);
    head.rotation.x = Math.PI / 2;
    head.rotation.y = Math.PI / 4;
    head.scale.set(1, 1, 0.36);
    head.position.set(0, 0, 0.44);
    inner.add(head);

    // Sleek glowing ring around the arrow base
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.032, 8, 24), trimMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, -0.02, 0.05);
    inner.add(ring);

    // Offset slightly forward along +Z so it floats cleanly above & ahead of the player
    inner.position.set(0, 0, 0.35);
    group.add(inner);

    return group;
  }

  private spawnVisitBurst(x: number, y: number, z: number): void {
    const count = 48;
    for (let i = 0; i < count; i++) {
      const color = VISIT_SPARK_COLORS[i % VISIT_SPARK_COLORS.length];
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const horizSpeed = 2.8 + Math.random() * 6.5;
      const upSpeed = 5.5 + Math.random() * 7.5;

      mesh.position.set(
        x + Math.cos(angle) * (0.6 + Math.random() * 1.4),
        y + 1.0 + Math.random() * 1.5,
        z + Math.sin(angle) * (0.6 + Math.random() * 1.4)
      );
      const s = 0.75 + Math.random() * 1.0;
      mesh.scale.setScalar(s);
      this.particlesGroup.add(mesh);

      this.particles.push({
        mesh,
        mat,
        vx: Math.cos(angle) * horizSpeed,
        vy: upSpeed,
        vz: Math.sin(angle) * horizSpeed,
        rx: (Math.random() - 0.5) * 9,
        ry: (Math.random() - 0.5) * 9,
        rz: (Math.random() - 0.5) * 9,
        drag: 1.25,
        gravity: 11.5,
        age: 0,
        life: 1.15 + Math.random() * 0.65,
        swayPhase: Math.random() * Math.PI * 2,
        swayAmp: 0,
      });
    }
  }

  private spawnFinishConfetti(x: number, y: number, z: number): void {
    const count = 180;
    for (let i = 0; i < count; i++) {
      const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 1,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.confettiGeo, mat);
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.0 + Math.random() * 9.5;
      const upSpeed = 8.5 + Math.random() * 11.0;

      mesh.position.set(
        x + (Math.random() - 0.5) * 2.2,
        y + 1.4 + Math.random() * 1.2,
        z + (Math.random() - 0.5) * 2.2
      );
      const s = 0.8 + Math.random() * 1.15;
      mesh.scale.set(s, s, s);
      mesh.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      this.particlesGroup.add(mesh);

      this.particles.push({
        mesh,
        mat,
        vx: Math.cos(angle) * speed,
        vy: upSpeed,
        vz: Math.sin(angle) * speed,
        rx: (Math.random() - 0.5) * 12,
        ry: (Math.random() - 0.5) * 12,
        rz: (Math.random() - 0.5) * 12,
        drag: 1.9,
        gravity: 6.2,
        age: 0,
        life: 2.6 + Math.random() * 1.6,
        swayPhase: Math.random() * Math.PI * 2,
        swayAmp: 1.4 + Math.random() * 1.8,
      });
    }
  }

  private syncBeaconVisibility(): void {
    const active = this.state.active;
    for (let i = 0; i < this.beacons.length; i++) {
      const b = this.beacons[i];
      b.group.visible = active && !this.state.visited.has(b.canteen.id);
    }
    this.guideArrow.visible = active && this.state.remaining.length > 0;
  }

  public isActive(): boolean {
    return this.state.active;
  }

  public start(funModeActive: boolean): void {
    const now = performance.now();
    this.state.active = true;
    this.state.startedAt = now;
    this.state.elapsedMs = 0;
    this.state.visited = new Set<string>();
    this.state.remaining = [...this.world.canteens];
    this.state.usedFunMode = funModeActive;

    this.syncBeaconVisibility();
    this.callbacks?.onStart?.();
  }

  public cancel(): void {
    if (!this.state.active) return;
    this.state.active = false;
    this.state.elapsedMs = 0;
    this.state.visited.clear();
    this.state.remaining = [...this.world.canteens];

    this.syncBeaconVisibility();
    this.callbacks?.onCancel?.();
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.particlesGroup.remove(p.mesh);
        p.mat.dispose();
        this.particles.splice(i, 1);
        continue;
      }

      const dragFactor = Math.exp(-p.drag * dt);
      p.vx *= dragFactor;
      p.vz *= dragFactor;
      p.vy = p.vy * Math.exp(-p.drag * 0.45 * dt) - p.gravity * dt;

      const sway =
        p.swayAmp > 0 ? Math.sin(this.elapsed * 4.5 + p.swayPhase) * p.swayAmp * dt : 0;

      p.mesh.position.x += p.vx * dt + sway;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;

      p.mesh.rotation.x += p.rx * dt;
      p.mesh.rotation.y += p.ry * dt;
      p.mesh.rotation.z += p.rz * dt;

      const frac = p.age / p.life;
      if (frac > 0.7) {
        p.mat.opacity = Math.max(0, (1 - frac) / 0.3);
      }
    }
  }

  public update(
    dt: number,
    playerPos: { x: number; y: number; z: number },
    funModeActive: boolean
  ): void {
    const clampedDt = Math.min(Math.max(dt, 0), 0.1);
    this.elapsed += clampedDt;

    this.updateParticles(clampedDt);

    if (!this.state.active) {
      return;
    }

    if (funModeActive) {
      this.state.usedFunMode = true;
    }
    this.state.elapsedMs = performance.now() - this.state.startedAt;

    const total = this.world.canteens.length;
    let nearestBeacon: CanteenBeacon | null = null;
    let nearestDistSq = Infinity;

    for (let i = 0; i < this.beacons.length; i++) {
      const b = this.beacons[i];
      if (this.state.visited.has(b.canteen.id)) continue;

      // Animate glowing rings, beacon pulse, and floating diamond label
      const t = this.elapsed + b.phase;
      const pulse = 1 + Math.sin(t * 3.1) * 0.1;
      b.ringInner.scale.set(pulse, 1, pulse);
      const outerPulse = 1 + Math.cos(t * 2.4) * 0.12;
      b.ringOuter.scale.set(outerPulse, 1, outerPulse);
      b.beamMat.opacity = 0.56 + Math.sin(t * 2.2) * 0.16;

      b.diamond.rotation.y = t * 1.45;
      b.diamond.position.y = 7.2 + Math.sin(t * 2.6) * 0.65;
      b.labelSprite.position.y = 11.4 + Math.sin(t * 2.6) * 0.45;

      // Check player arrival at this canteen
      const dx = b.canteen.x - playerPos.x;
      const dz = b.canteen.z - playerPos.z;
      const distSq = dx * dx + dz * dz;
      const triggerR = Math.max(b.canteen.radius, 22);

      if (distSq <= triggerR * triggerR) {
        this.state.visited.add(b.canteen.id);
        this.state.remaining = this.world.canteens.filter(
          (c) => !this.state.visited.has(c.id)
        );
        b.group.visible = false;

        // Celebration burst at the canteen and near player
        this.spawnVisitBurst(b.canteen.x, b.baseY, b.canteen.z);
        this.spawnVisitBurst(playerPos.x, playerPos.y, playerPos.z);

        const visitedCount = this.state.visited.size;
        this.callbacks?.onVisit?.(b.canteen, visitedCount, total);

        if (this.state.remaining.length === 0) {
          const finishMs = Math.round(performance.now() - this.state.startedAt);
          const usedFun = this.state.usedFunMode;
          this.state.active = false;
          this.state.elapsedMs = finishMs;
          this.state.lastFinishedMs = finishMs;
          this.syncBeaconVisibility();

          this.spawnFinishConfetti(playerPos.x, playerPos.y, playerPos.z);
          this.callbacks?.onFinish?.(finishMs, usedFun);
          return;
        }
        continue;
      }

      if (distSq < nearestDistSq) {
        nearestDistSq = distSq;
        nearestBeacon = b;
      }
    }

    // Update 3D directional guide arrow near player pointing to nearest unvisited canteen
    if (nearestBeacon) {
      this.guideArrow.visible = true;
      const dx = nearestBeacon.canteen.x - playerPos.x;
      const dz = nearestBeacon.canteen.z - playerPos.z;
      const targetYaw = Math.atan2(dx, dz);
      this.guideYaw = lerpAngle(this.guideYaw, targetYaw, 1 - Math.exp(-clampedDt * 10));

      const bob = Math.sin(this.elapsed * 4.2) * 0.14;
      this.guideArrow.position.set(playerPos.x, playerPos.y + 2.65 + bob, playerPos.z);
      this.guideArrow.rotation.y = this.guideYaw;

      const scalePulse = 1 + Math.sin(this.elapsed * 5.0) * 0.06;
      this.guideArrow.scale.setScalar(scalePulse);
    } else {
      this.guideArrow.visible = false;
    }
  }

  public dispose(): void {
    for (const p of this.particles) {
      p.mat.dispose();
    }
    this.particles.length = 0;
    this.sparkGeo.dispose();
    this.confettiGeo.dispose();
    for (const tex of this.ownedTextures) {
      tex.dispose();
    }
    this.ownedTextures.length = 0;
    this.scene.remove(this.root);
  }
}
