/** What a driver sees on the road: arrows along the route, the next bay, and the people waiting at it. Four draw calls. */
import * as THREE from 'three';
import type { BusGuide } from './bus-guide.ts';
import { BUS } from './bus-physics.ts';
import { mergeParts, type PartSpec } from './buses.ts';
import * as M from '../map/engine/materials.ts';
import type { Walk } from '../map/engine/walk.ts';

const SPACING = 9,
  ARROWS = 15,
  PEOPLE = 6,
  /** Where people stand and where the doors are, in metres left and ahead of the middle of a well parked bus. */
  ROW_LEFT = 3.3,
  DOORS = [4.25, 0.35];

export interface Place {
  x: number;
  y: number;
  z: number;
  /** Direction of travel. */
  dx: number;
  dz: number;
}

/** An arrowhead lying on the road, pointing along +x. */
function arrowGeometry() {
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [1.1, 0, 0, -0.5, 0, -1.25, -1.1, 0, -1.25, 0.35, 0, 0, -1.1, 0, 1.25, -0.5, 0, 1.25],
      3,
    ),
  );
  g.setIndex([0, 1, 3, 1, 2, 3, 0, 3, 5, 5, 3, 4]);
  return g;
}

/** A frame round the bay, 13 by 3.6 m, along +x. */
function bayGeometry() {
  const bar = (x0: number, z0: number, x1: number, z1: number) => [
      x0,
      0,
      z0,
      x0,
      0,
      z1,
      x1,
      0,
      z1,
      x0,
      0,
      z0,
      x1,
      0,
      z1,
      x1,
      0,
      z0,
    ],
    L = 6.5,
    H = 1.8,
    w = 0.22,
    g = new THREE.BufferGeometry();
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [bar(-L, -H, L, -H + w), bar(-L, H - w, L, H), bar(-L, -H, -L + w, H), bar(L - w, -H, L, H)].flat(),
      3,
    ),
  );
  return g;
}

/** A square pointer that hangs over the bay, visible from down the road. */
function pointerGeometry() {
  const tip = new THREE.ConeGeometry(1.5, 1.9, 4),
    stem = new THREE.BoxGeometry(0.8, 1.6, 0.8);
  tip.rotateX(Math.PI);
  stem.translate(0, 1.7, 0);
  return mergeParts([
    { geo: tip, col: [1, 0.42, 0.21], ao: 1 },
    { geo: stem, col: [1, 0.42, 0.21], ao: 1 },
  ]);
}

const SHIRTS: [number, number, number][] = [
  [0.94, 0.49, 0.1],
  [0.16, 0.42, 0.6],
  [0.93, 0.9, 0.82],
  [0.33, 0.55, 0.36],
  [0.78, 0.3, 0.3],
  [0.95, 0.77, 0.3],
];
const SKIN: [number, number, number][] = [
  [0.85, 0.66, 0.5],
  [0.62, 0.43, 0.3],
  [0.93, 0.76, 0.6],
];
function personParts(k: number): PartSpec[] {
  const shirt = SHIRTS[k % SHIRTS.length],
    skin = SKIN[k % SKIN.length],
    s = 0.94 + ((k * 7) % 5) * 0.03,
    box = (w: number, h: number, d: number, y: number, col: [number, number, number], x = 0, z = 0): PartSpec => ({
      geo: new THREE.BoxGeometry(w * s, h * s, d * s),
      col,
      pos: [x * s, y * s, z * s],
    });
  return [
    box(0.32, 0.8, 0.22, 0.4, [0.17, 0.2, 0.28]),
    box(0.44, 0.58, 0.26, 1.09, shirt),
    box(0.1, 0.52, 0.14, 1.08, skin, -0.28),
    box(0.1, 0.52, 0.14, 1.08, skin, 0.28),
    box(0.24, 0.26, 0.24, 1.52, skin),
    box(0.26, 0.1, 0.27, 1.67, [0.09, 0.08, 0.08]),
    // Everyone carries a bag.
    box(0.32, 0.4, 0.16, 1.1, SHIRTS[(k + 3) % SHIRTS.length], 0, 0.2),
  ];
}

interface Person {
  /** Metres left and ahead of the middle of the bay, and the target of the walk. */
  left: number;
  along: number;
  toLeft: number;
  toAlong: number;
  here: boolean;
  /** Vanishes through the door on arrival. */
  boarding: boolean;
  y: number;
}

export class BusMarks {
  readonly group = new THREE.Group();
  private readonly walk: Walk;
  private readonly arrows: THREE.InstancedMesh;
  private readonly bay: THREE.Mesh;
  private readonly pointer: THREE.Mesh;
  private readonly crowd: THREE.Mesh;
  private readonly rest: Float32Array;
  private readonly people: Person[] = Array.from({ length: PEOPLE }, () => ({
    left: 0,
    along: 0,
    toLeft: 0,
    toAlong: 0,
    here: false,
    boarding: false,
    y: 0,
  }));
  private readonly paint = new THREE.MeshBasicMaterial({
    color: 0xff6b35,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -8,
  });
  private readonly at: Place = { x: 0, y: 0, z: 0, dx: 1, dz: 0 };
  private first = NaN;
  /** False while the campus round the bay has yet to load and its height is a guess. */
  private laid = false;
  private clock = 0;
  private rowLeft = ROW_LEFT;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly v = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1);
  private readonly p = { x: 0, z: 0, dx: 0, dz: 0 };

  constructor(walk: Walk) {
    this.walk = walk;
    this.arrows = new THREE.InstancedMesh(arrowGeometry(), this.paint, ARROWS);
    this.arrows.frustumCulled = false;
    this.bay = new THREE.Mesh(bayGeometry(), this.paint);
    this.pointer = new THREE.Mesh(pointerGeometry(), M.character);
    this.crowd = new THREE.Mesh(
      mergeParts(Array.from({ length: PEOPLE }, (_, k) => personParts(k)).flat()),
      M.character,
    );
    this.crowd.geometry.rotateY(-Math.PI / 2); // people face the road
    this.crowd.frustumCulled = false;
    this.rest = (this.crowd.geometry.getAttribute('position').array as Float32Array).slice();
    (this.crowd.geometry.getAttribute('position') as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.group.name = 'BusMarks';
    this.group.add(this.arrows, this.bay, this.pointer, this.crowd);
    this.group.visible = false;
  }

  /** Lay the bay for a stop and put people beside it. */
  setStop(guide: BusGuide, stop: number, waiting: number, refY: number) {
    const p = guide.point(guide.stops[stop], this.p),
      a = this.at;
    a.x = p.x;
    a.z = p.z;
    a.dx = p.dx;
    a.dz = p.dz;
    this.lay(refY);
    this.rowLeft = ROW_LEFT;
    this.people.forEach((q, k) => {
      q.here = k < waiting;
      q.boarding = false;
      q.toLeft = q.left = ROW_LEFT + (k % 2) * 0.7;
      q.toAlong = q.along = 5.2 - k * 1.25;
    });
    this.first = NaN;
  }

  private lay(refY: number) {
    const a = this.at;
    this.laid = this.walk.loaded(a.x, a.z);
    a.y = this.height(a.x, a.z, refY);
    const slope = Math.atan2(
      this.height(a.x + a.dx * 4, a.z + a.dz * 4, a.y) - this.height(a.x - a.dx * 4, a.z - a.dz * 4, a.y),
      8,
    );
    this.bay.position.set(a.x, a.y + 0.12, a.z);
    this.bay.rotation.set(0, Math.atan2(-a.dz, a.dx), slope, 'YXZ');
    this.pointer.position.set(a.x, a.y + 7, a.z);
    // The group stands at the bay, its -z along the road and its -x to the kerb.
    this.crowd.position.set(a.x, a.y, a.z);
    this.crowd.rotation.y = -Math.atan2(a.dx, -a.dz);
  }

  get place(): Readonly<Place> {
    return this.at;
  }

  private height(x: number, z: number, refY: number) {
    const g = this.walk.ground(x, z) ?? this.walk.approxGround(x, z) ?? refY,
      s = this.walk.surfaceBelow(x, z, Math.max(g, refY) + 1.5) ?? g;
    return Math.max(g, s);
  }

  /** Send the waiting people to the doors, or let one out. Returns true when somebody went. */
  board(along: number, left: number): boolean {
    const p = this.people.find((q) => q.here && !q.boarding);
    if (!p) return false;
    p.boarding = true;
    // The doors of the bus as it stands, not as it should stand.
    const door = Math.abs(p.along - DOORS[0] - along) < Math.abs(p.along - DOORS[1] - along) ? DOORS[0] : DOORS[1];
    p.toLeft = left + 1.1;
    p.toAlong = along + door;
    return true;
  }
  alightOne(along: number, left: number) {
    const p = this.people.find((q) => !q.here);
    if (!p) return;
    p.here = true;
    p.boarding = false;
    p.left = left + 1.2;
    p.along = along + DOORS[1];
    p.toLeft = 5.2;
    p.toAlong = along - 7;
  }
  get boarding(): boolean {
    return this.people.some((q) => q.here && q.boarding);
  }

  /** Metres the side of the bus is past the row of people, when it comes over the kerb at them. */
  update(dt: number, guide: BusGuide, y: number, along: number, left: number): number {
    this.clock += dt;
    if (!this.laid && this.walk.loaded(this.at.x, this.at.z)) this.lay(this.at.y);
    // Up close the painted bay is enough, and the pointer would hang in front of the view.
    this.pointer.visible = Math.hypot(along, left) > 13;
    this.pointer.position.y = this.at.y + 7 + Math.sin(this.clock * 2.6) * 0.35;

    // Arrows stand still on the road and are only laid again when one falls behind.
    const from = Math.ceil((guide.at + BUS.halfLen + 3) / SPACING);
    if (from !== this.first) {
      this.first = from;
      let h = y;
      for (let k = 0; k < ARROWS; k++) {
        const p = guide.point((from + k) * SPACING, this.p),
          a = this.height(p.x - p.dx, p.z - p.dz, h),
          b = this.height(p.x + p.dx, p.z + p.dz, a);
        h = b;
        this.e.set(0, Math.atan2(-p.dz, p.dx), Math.atan2(b - a, 2));
        this.arrows.setMatrixAt(
          k,
          this.m.compose(this.v.set(p.x, (a + b) / 2 + 0.12, p.z), this.q.setFromEuler(this.e), this.one),
        );
      }
      this.arrows.instanceMatrix.needsUpdate = true;
    }

    // People step back from a bus that comes too close.
    const near = Math.abs(along) < 11 ? left + BUS.halfWid + 0.55 : 0,
      squeeze = near - ROW_LEFT;
    this.rowLeft += (Math.min(6.5, Math.max(ROW_LEFT, near)) - this.rowLeft) * (1 - Math.exp(-9 * dt));
    const pos = this.crowd.geometry.getAttribute('position') as THREE.BufferAttribute,
      out = pos.array as Float32Array,
      each = out.length / PEOPLE,
      a = this.at;
    this.people.forEach((q, k) => {
      let bob = 0;
      if (q.here) {
        const dl = q.toLeft - q.left,
          da = q.toAlong - q.along,
          d = Math.hypot(dl, da),
          go = Math.min(d, 2.3 * dt);
        if (d > 0.02) {
          q.left += (dl / d) * go;
          q.along += (da / d) * go;
          bob = Math.abs(Math.sin(this.clock * 9 + k)) * 0.06;
        } else if (q.boarding) {
          q.here = false;
        } else bob = Math.max(0, Math.sin(this.clock * 1.7 + k * 2.1)) * 0.015;
      }
      const l = q.boarding ? q.left : Math.max(q.left, this.rowLeft + (k % 2) * 0.7),
        x = a.x + a.dx * q.along + a.dz * l,
        z = a.z + a.dz * q.along - a.dx * l;
      if (q.here) q.y = this.height(x, z, a.y) - a.y;
      const dy = q.here ? q.y + bob : -60;
      for (let i = k * each; i < (k + 1) * each; i += 3) {
        out[i] = this.rest[i] - l;
        out[i + 1] = this.rest[i + 1] + dy;
        out[i + 2] = this.rest[i + 2] - q.along;
      }
    });
    pos.needsUpdate = true;
    return squeeze;
  }

  dispose() {
    this.group.removeFromParent();
    this.arrows.geometry.dispose();
    this.arrows.dispose();
    this.bay.geometry.dispose();
    this.pointer.geometry.dispose();
    this.crowd.geometry.dispose();
    this.paint.dispose();
  }
}
