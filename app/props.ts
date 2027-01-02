import * as THREE from 'three';
import { mergeParts, type PartSpec } from './cats.ts';
import * as M from '../map/engine/materials.ts';
import type { Walk } from '../map/engine/walk.ts';

type RGB = [number, number, number];
const rgb = (h: number): RGB => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d),
  tube = (r0: number, r1: number, h: number, n = 14) => new THREE.CylinderGeometry(r0, r1, h, n),
  ball = (r: number) => new THREE.SphereGeometry(r, 12, 9);

const WOOD = rgb(0x8a5a36),
  STEEL = rgb(0xb9bdc0),
  CREAM = rgb(0xf4ead6),
  ORANGE = rgb(0xef7c00),
  RED = rgb(0xc62a1c),
  COFFEE = rgb(0x4a2a17),
  JADE = rgb(0x2f7f5f);

/** A two-sided food cart 3 m wide: a giant kopi cup on the left of the roof, a giant mala bowl on the right. */
export function cartGeometry(): THREE.BufferGeometry {
  const p: PartSpec[] = [
    { geo: box(2.9, 0.92, 0.95), col: WOOD, pos: [0, 0.56, 0] },
    { geo: box(3.05, 0.06, 1.15), col: STEEL, pos: [0, 1.05, 0] },
    { geo: box(1.32, 0.6, 0.03), col: ORANGE, pos: [-0.72, 0.6, 0.49] },
    { geo: box(1.32, 0.6, 0.03), col: RED, pos: [0.72, 0.6, 0.49] },
    // kopi side: pots and cups
    { geo: tube(0.13, 0.16, 0.34), col: STEEL, pos: [-1.1, 1.25, -0.15] },
    { geo: tube(0.13, 0.16, 0.34), col: STEEL, pos: [-0.72, 1.25, -0.15] },
    ...[-1.15, -0.9, -0.65, -0.4].map((x): PartSpec => ({ geo: tube(0.055, 0.042, 0.09, 10), col: CREAM, pos: [x, 1.125, 0.32] })),
    // mala side: wok and trays
    { geo: new THREE.SphereGeometry(0.3, 14, 7, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), col: rgb(0x2b2b2e), pos: [0.55, 1.36, 0] },
    { geo: tube(0.27, 0.27, 0.02), col: RED, pos: [0.55, 1.33, 0] },
    { geo: box(0.5, 0.08, 0.6), col: STEEL, pos: [1.12, 1.12, 0.05] },
    { geo: box(0.44, 0.06, 0.24), col: JADE, pos: [1.12, 1.17, 0.18] },
    { geo: box(0.44, 0.06, 0.24), col: RED, pos: [1.12, 1.17, -0.09] },
  ];
  for (const x of [-1.42, 1.42]) for (const z of [-0.5, 0.5]) p.push({ geo: tube(0.025, 0.025, 1.4, 8), col: STEEL, pos: [x, 1.75, z] });
  for (const x of [-1.05, 1.05]) for (const z of [-0.5, 0.5]) p.push({ geo: tube(0.17, 0.17, 0.06), col: rgb(0x26262a), pos: [x, 0.17, z], rot: [Math.PI / 2, 0, 0] });
  // striped awning, a ridge along the middle
  for (let i = 0; i < 10; i++)
    for (const side of [-1, 1])
      p.push({ geo: box(0.32, 0.035, 0.86), col: i % 2 ? CREAM : i < 5 ? ORANGE : RED, pos: [-1.44 + i * 0.32, 2.5, side * 0.38], rot: [side * 0.34, 0, 0] });
  // the giant cup
  p.push(
    { geo: tube(0.62, 0.62, 0.05, 20), col: CREAM, pos: [-0.75, 2.72, 0] },
    { geo: tube(0.44, 0.3, 0.62, 18), col: CREAM, pos: [-0.75, 3.05, 0] },
    { geo: tube(0.445, 0.41, 0.12, 18), col: JADE, pos: [-0.75, 3.18, 0] },
    { geo: tube(0.4, 0.4, 0.02, 18), col: COFFEE, pos: [-0.75, 3.365, 0] },
    { geo: new THREE.TorusGeometry(0.17, 0.045, 8, 14), col: CREAM, pos: [-1.26, 3.08, 0] },
  );
  // the giant bowl, with chillies and chopsticks
  p.push(
    { geo: tube(0.58, 0.3, 0.42, 18), col: rgb(0xe8e2d6), pos: [0.75, 2.92, 0] },
    { geo: tube(0.585, 0.555, 0.08, 18), col: RED, pos: [0.75, 3.05, 0] },
    { geo: tube(0.53, 0.53, 0.02, 18), col: rgb(0xa81d10), pos: [0.75, 3.13, 0] },
    { geo: tube(0.025, 0.02, 1.25, 6), col: WOOD, pos: [1.02, 3.55, 0.05], rot: [0.12, 0, -0.55] },
    { geo: tube(0.025, 0.02, 1.25, 6), col: WOOD, pos: [0.98, 3.55, -0.1], rot: [-0.1, 0, -0.42] },
  );
  for (const [x, z, a] of [[0.55, 0.15, 0.4], [0.7, -0.22, 1.7], [0.9, 0.2, 2.6]])
    p.push(
      { geo: new THREE.ConeGeometry(0.07, 0.36, 8), col: rgb(0xe0301c), pos: [x, 3.2, z], rot: [Math.PI / 2, 0, a] },
      { geo: ball(0.05), col: JADE, pos: [x + Math.sin(a) * 0.18, 3.22, z - Math.cos(a) * 0.05] },
    );
  return mergeParts(p);
}

export function packetGeometry(): THREE.BufferGeometry {
  return mergeParts([
    { geo: box(0.19, 0.055, 0.115), col: rgb(0x8ec7e8), pos: [0, 0.028, 0] },
    { geo: box(0.17, 0.012, 0.1), col: CREAM, pos: [0, 0.058, 0] },
    { geo: box(0.05, 0.004, 0.118), col: rgb(0xe8607c), pos: [0, 0.066, 0] },
    // a tissue pulled halfway out, so it reads from standing height
    { geo: box(0.085, 0.11, 0.012), col: rgb(0xffffff), pos: [0, 0.11, 0], rot: [0.35, 0.2, 0.15] },
  ]);
}

/** Convocation cap. Its origin is the crown of the head. */
export function capGeometry(): THREE.BufferGeometry {
  const black = rgb(0x1c1b22);
  return mergeParts([
    { geo: tube(0.135, 0.14, 0.09), col: black, pos: [0, 0.02, 0] },
    { geo: box(0.36, 0.022, 0.36), col: black, pos: [0, 0.075, 0], rot: [0, Math.PI / 4, 0] },
    { geo: ball(0.018), col: ORANGE, pos: [0, 0.095, 0] },
    { geo: box(0.012, 0.012, 0.2), col: ORANGE, pos: [0.085, 0.092, 0.055], rot: [0, 0.98, 0] },
    { geo: tube(0.02, 0.028, 0.12, 8), col: ORANGE, pos: [0.17, 0.03, 0.11] },
  ]);
}

function chickenGeometry(): THREE.BufferGeometry {
  const rust = rgb(0xb5531c),
    dark = rgb(0x2d3a34),
    comb = rgb(0xd8261c),
    leg = rgb(0xb08a3a);
  return mergeParts([
    { geo: ball(0.15), col: rust, pos: [0, 0.27, 0.02], scale: [0.82, 0.86, 1.2] },
    { geo: tube(0.05, 0.095, 0.2, 10), col: rgb(0xe0902c), pos: [0, 0.4, -0.13], rot: [-0.35, 0, 0] },
    { geo: ball(0.062), col: rgb(0xe0902c), pos: [0, 0.51, -0.175] },
    { geo: new THREE.ConeGeometry(0.022, 0.06, 6), col: leg, pos: [0, 0.505, -0.255], rot: [-Math.PI / 2, 0, 0] },
    { geo: box(0.016, 0.06, 0.09), col: comb, pos: [0, 0.575, -0.17] },
    { geo: ball(0.024), col: comb, pos: [0, 0.455, -0.225] },
    { geo: ball(0.011), col: dark, pos: [-0.052, 0.525, -0.2] },
    { geo: ball(0.011), col: dark, pos: [0.052, 0.525, -0.2] },
    { geo: ball(0.1), col: dark, pos: [-0.115, 0.28, 0.04], scale: [0.32, 0.7, 1.1] },
    { geo: ball(0.1), col: dark, pos: [0.115, 0.28, 0.04], scale: [0.32, 0.7, 1.1] },
    ...[-0.035, 0, 0.035].map((x, i): PartSpec => ({ geo: box(0.018, 0.27, 0.06), col: i === 1 ? rgb(0x1f5c4c) : dark, pos: [x, 0.42, 0.21 + i * 0.012], rot: [0.55, 0, x * 5] })),
    { geo: tube(0.011, 0.011, 0.16, 6), col: leg, pos: [-0.05, 0.08, 0.01] },
    { geo: tube(0.011, 0.011, 0.16, 6), col: leg, pos: [0.05, 0.08, 0.01] },
    { geo: box(0.05, 0.012, 0.08), col: leg, pos: [-0.05, 0.006, -0.015] },
    { geo: box(0.05, 0.012, 0.08), col: leg, pos: [0.05, 0.006, -0.015] },
  ]);
}

const mat = new THREE.Matrix4(),
  quat = new THREE.Quaternion(),
  euler = new THREE.Euler(0, 0, 0, 'YXZ'),
  at = new THREE.Vector3(),
  size = new THREE.Vector3(),
  tint = new THREE.Color();

function instanced(geo: THREE.BufferGeometry, n: number): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, M.character, n);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.count = 0;
  m.visible = false;
  m.frustumCulled = false;
  return m;
}
export function setInstance(m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, s: number) {
  m.setMatrixAt(i, mat.compose(at.set(x, y, z), quat.setFromEuler(euler.set(pitch, yaw, roll)), size.setScalar(s)));
}
export const packetMesh = (n: number) => instanced(packetGeometry(), n);

const PUFFS = 72;

/** Confetti, feathers, flames, dust: small solid flakes in one draw call. */
export class Puffs {
  readonly mesh = instanced(mergeParts([{ geo: new THREE.OctahedronGeometry(0.5), col: [1, 1, 1], ao: 1 }]), PUFFS);
  private p = Array.from({ length: PUFFS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 1, life: 0, size: 0, g: 0 }));
  private next = 0;
  constructor() {
    for (let i = 0; i < PUFFS; i++) this.mesh.setColorAt(i, tint.set(0xffffff));
  }
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, gravity: number, colour: number) {
    const i = this.next;
    this.next = (i + 1) % PUFFS;
    Object.assign(this.p[i], { x, y, z, vx, vy, vz, age: 0, life, size, g: gravity });
    // The shader takes the tint as authored sRGB, like every vertex colour here.
    this.mesh.setColorAt(i, tint.setRGB(((colour >> 16) & 255) / 255, ((colour >> 8) & 255) / 255, (colour & 255) / 255, THREE.LinearSRGBColorSpace));
    this.mesh.instanceColor!.needsUpdate = true;
    this.mesh.visible = true;
  }
  burst(x: number, y: number, z: number, n: number, speed: number, size: number, colours: readonly number[]) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2,
        r = speed * (0.35 + Math.random() * 0.65);
      this.emit(x, y, z, Math.cos(a) * r, speed * (0.7 + Math.random() * 0.8), Math.sin(a) * r, 0.9 + Math.random() * 0.7, size * (0.6 + Math.random() * 0.8), 9, colours[i % colours.length]);
    }
  }
  /** Returns true while any are in the air. */
  update(dt: number): boolean {
    if (!this.mesh.visible) return false;
    let live = 0;
    for (const p of this.p) {
      if (p.age >= p.life) continue;
      p.age += dt;
      p.vy -= p.g * dt;
      const drag = Math.exp(-dt * 1.6);
      p.vx *= drag;
      p.vz *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }
    for (let i = 0; i < PUFFS; i++) {
      const p = this.p[i],
        k = Math.max(0, 1 - p.age / p.life);
      if (p.age < p.life) live++;
      setInstance(this.mesh, i, p.x, p.y, p.z, p.age * 5 + i, p.age * 7, 0, p.age < p.life ? p.size * Math.min(1, k * 2.2) : 0);
    }
    this.mesh.count = PUFFS;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = live > 0;
    return live > 0;
  }
}

const FLOCK = 7;
const FEATHERS = [0xb5531c, 0xe0902c, 0x2d3a34, 0xf4ead6];

interface Bird {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Seconds of running left, and the way it runs. */
  panic: number;
  away: number;
  hop: number;
  up: number;
  wait: number;
  peck: number;
}

/** What the player is doing that chickens care about. */
export interface Scare {
  x: number;
  y: number;
  z: number;
  /** Direction of travel, radians, 0 = -Z. */
  heading: number;
  speed: number;
  dancing: boolean;
  sitting: boolean;
  /** A bell, a landing: anything loud this frame. */
  loud: boolean;
}

/**
 * A flock of the free-roaming junglefowl that wander Singapore. It turns up ahead of the player, pecks about, scatters
 * from anything fast or loud, gathers round anyone sitting and joins in with anyone dancing.
 */
export class Chickens {
  readonly mesh = instanced(chickenGeometry(), FLOCK);
  onCluck?: (alarm: boolean) => void;
  private birds: Bird[] = [];
  private walk: Walk;
  private puffs: Puffs;
  private time = 0;
  private retry = 0;
  private quiet = 0;
  private settled = false;
  constructor(walk: Walk, puffs: Puffs) {
    this.walk = walk;
    this.puffs = puffs;
  }
  get flock(): readonly { x: number; z: number; panic: number }[] {
    return this.birds;
  }
  /** Returns true while the birds are doing something worth drawing frames for. */
  update(dt: number, p: Scare): boolean {
    this.time += dt;
    this.quiet -= dt;
    this.retry -= dt;
    const lead = this.birds[0],
      far = lead ? Math.hypot(lead.x - p.x, lead.z - p.z) : Infinity;
    if (far > 95 && this.retry <= 0) {
      this.retry = 1.5;
      this.arrive(p);
    }
    if (!this.birds.length || far > 130) {
      this.mesh.visible = false;
      return false;
    }
    let busy = false;
    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i],
        dx = b.x - p.x,
        dz = b.z - p.z,
        d = Math.hypot(dx, dz),
        near = Math.abs(b.y - p.y) < 3;
      if (near && b.panic <= 0.2 && ((d < 2.2 + p.speed * 0.45 && p.speed > 2.4) || (p.loud && d < 16))) {
        b.away = Math.atan2(dx, -dz) + (Math.random() - 0.5) * 1.3;
        b.panic = 1.1 + Math.random() * 0.9;
        if (d < 1.4 && p.speed > 4) {
          b.up = 4.5;
          this.puffs.burst(b.x, b.y + 0.4, b.z, 6, 1.7, 0.08, FEATHERS);
        }
        if (this.quiet <= 0) {
          this.quiet = 1.2;
          this.onCluck?.(true);
        }
      }
      let speed = 0,
        pitch = 0;
      if (b.panic > 0) {
        b.panic -= dt;
        b.yaw = b.away;
        speed = 5.2 * Math.min(1, b.panic * 2);
        if (b.hop <= 0) b.up = Math.max(b.up, 1.5);
      } else if (p.dancing && near && d < 14) {
        b.yaw = Math.atan2(-dx, dz) + Math.sin(this.time * 6.3) * 0.7;
        if (b.hop <= 0) b.up = 1.75;
      } else if (p.sitting && near && d < 18 && d > 1.3 + (i % 3) * 0.35) {
        b.yaw = Math.atan2(-dx, dz);
        speed = 1.1;
        busy = true;
      } else if ((b.wait -= dt) <= 0) {
        // Peck a few times, then stroll a little.
        b.wait = 1.5 + Math.random() * 3;
        b.peck = Math.random() < 0.7 ? 1.4 : 0;
        if (!b.peck) b.yaw += (Math.random() - 0.5) * 2.2;
        if (d < 14 && this.quiet <= 0 && Math.random() < 0.25) {
          this.quiet = 7 + Math.random() * 8;
          this.onCluck?.(false);
        }
      } else if (b.peck > 0) {
        b.peck -= dt;
        pitch = -Math.max(0, Math.sin(b.peck * 13)) * 0.75;
      } else if (b.wait < 1) speed = 0.45;
      if (speed) {
        const r = this.walk.move(b.x, b.z, b.x + Math.sin(b.yaw) * speed * dt, b.z - Math.cos(b.yaw) * speed * dt, b.y);
        if (r.blocked) b.away = b.yaw += 1.9;
        b.x = r.x;
        b.z = r.z;
        b.y = this.walk.floor(r.x, r.z, r.y) ?? b.y;
        pitch = Math.sin(this.time * 24 + i) * 0.12;
      }
      if (b.up || b.hop > 0) {
        b.hop = Math.max(0, b.hop + b.up * dt);
        b.up = b.hop > 0 ? b.up - 14 * dt : 0;
        busy = true;
      }
      if (b.panic > 0) busy = true;
      setInstance(this.mesh, i, b.x, b.y + b.hop, b.z, -b.yaw, pitch, b.hop > 0.02 ? Math.sin(this.time * 45 + i) * 0.35 : 0, 0.92 + (i % 3) * 0.13);
    }
    this.mesh.count = this.birds.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    // The first frame after they arrive has to be drawn for them to be seen at all.
    if (!this.mesh.visible || !this.settled) busy = true;
    this.settled = true;
    this.mesh.visible = true;
    return busy && far < 70;
  }
  /** Walk out from the player to a spot a chicken could reach, so the flock never lands inside a building. */
  private arrive(p: Scare) {
    for (const off of [0, 0.6, -0.6, 1.3, -1.3, 2.4, -2.4]) {
      const a = p.heading + off,
        r = this.walk.move(p.x, p.z, p.x + Math.sin(a) * 30, p.z - Math.cos(a) * 30, p.y);
      if (Math.hypot(r.x - p.x, r.z - p.z) < 18) continue;
      this.birds = Array.from({ length: FLOCK }, (_, i) => {
        const t = i * 2.4,
          s = this.walk.move(r.x, r.z, r.x + Math.cos(t) * (0.8 + i * 0.35), r.z + Math.sin(t) * (0.8 + i * 0.35), r.y);
        return { x: s.x, y: this.walk.floor(s.x, s.z, s.y) ?? s.y, z: s.z, yaw: t * 3, panic: 0, away: 0, hop: 0, up: 0, wait: Math.random() * 3, peck: 0 };
      });
      this.settled = false;
      return;
    }
  }
}
