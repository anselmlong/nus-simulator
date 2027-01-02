/** The camera that follows a driven bus. No rendering here, so tools/check-bus.ts can ride along with it in Node. */
import type { BusBody } from './bus-physics.ts';
import type { Walk } from '../map/engine/walk.ts';

const FAR = 14,
  /** Above the feet of the bus: what the view turns about, just over the roof. */
  PIVOT = 3.7,
  /** How high the camera stays under a building or a bridge. Passages for buses are 4.5 m and up. */
  LOW = 3.95,
  /** Overhead is whatever a bus fits under. */
  HEADROOM = 3.4,
  /** The canopy over the road at Prince George's Park, 5.6 m up, which is drawn but not in the collision. */
  CANOPY = { x: 441, z: 545, r: 9 };

const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export class ChaseCamera {
  x = 0;
  y = 0;
  z = 0;
  /** The height of the bus, smoothed. */
  base = 0;
  /** Metres from the pivot. */
  private far = 9;
  /** Metres down from where the camera would be in the open. */
  private drop = 0;
  private readonly walk: Walk;

  constructor(walk: Walk) {
    this.walk = walk;
  }

  place(y: number) {
    this.base = y;
    this.far = 9;
    this.drop = 0;
  }

  /** Follow the bus, looking along a yaw and pitch of the player's. */
  update(dt: number, body: BusBody, yaw: number, pitch: number) {
    this.base += (body.y - this.base) * ease(7, dt);
    const { walk } = this,
      want = FAR + Math.max(0, body.speed) * 0.16,
      back = Math.cos(pitch) * want,
      tx = body.x - Math.sin(yaw) * back,
      tz = body.z + Math.cos(yaw) * back,
      high = this.base + PIVOT + 0.8 - Math.sin(pitch) * want,
      roof = this.ceiling(body, tx, tz);
    // Down before the bus is under the roof, and up again slowly once the camera is out.
    const drop = roof < Infinity ? Math.max(0, high - Math.min(this.base + LOW, roof)) : 0;
    this.drop += (drop - this.drop) * ease(drop > this.drop ? 6 : 2.5, dt);
    const pivot = this.base + PIVOT,
      c = walk.clipCamera(body.x, pivot, body.z, tx, high - this.drop, tz, 0.5);
    this.far = c.dist < this.far ? c.dist : this.far + (c.dist - this.far) * ease(3, dt);
    const k = c.dist > 0.01 ? this.far / c.dist : 1;
    this.x = body.x + (c.x - body.x) * k;
    this.y = Math.max(body.y + 1, pivot + (c.y - pivot) * k);
    this.z = body.z + (c.z - body.z) * k;
  }

  /**
   * The height to stay under between a little ahead of the bus and the camera, Infinity in the open. The baked collision
   * knows the top of what is overhead but not always its underside, so anything there at all counts as low.
   */
  private ceiling(body: BusBody, tx: number, tz: number): number {
    const { walk } = this,
      ahead = 5 + Math.max(0, body.speed) * 0.8,
      n = 8,
      sees = walk.clipCamera(body.x, body.y + PIVOT, body.z, tx, body.y + LOW, tz, 0.5),
      fx = Math.sin(body.yaw),
      fz = -Math.cos(body.yaw);
    let low = Infinity;
    for (let i = -2; i <= n; i++) {
      const a = (ahead * -i) / 2,
        t = i / n,
        x = i < 0 ? body.x + fx * a : body.x + (sees.x - body.x) * t,
        z = i < 0 ? body.z + fz * a : body.z + (sees.z - body.z) * t,
        ground = walk.surfaceBelow(x, z, body.y + 1.5),
        top = ground === null ? null : walk.ceiling(x, z, ground + HEADROOM, Infinity);
      if (top !== null) low = Math.min(low, ground! + LOW, top - 0.8);
      else if (Math.hypot(x - CANOPY.x, z - CANOPY.z) < CANOPY.r) low = Math.min(low, this.base + LOW);
    }
    return low;
  }
}
