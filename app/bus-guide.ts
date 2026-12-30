/** Where a driver is along a route, and which way it goes from there. */
import { BUS_LANES } from './bus-lanes.ts';
import type { BusRouteDef } from './bus-routes.ts';

export interface LanePoint {
  x: number;
  z: number;
  dx: number;
  dz: number;
}

/** Farther than this from the line, the driver has left the route. */
export const OFF_ROUTE = 22;

export class BusGuide {
  readonly route: BusRouteDef;
  readonly length: number;
  /** Metres along the line at each stop. */
  readonly stops: readonly number[];
  /** Metres along the line, and metres away from it. */
  at = 0;
  away = 0;
  private readonly line: readonly number[];
  private readonly high: readonly number[];
  private readonly run: Float64Array;

  constructor(route: BusRouteDef) {
    this.route = route;
    const { line, stops, high } = BUS_LANES[route.id],
      n = line.length / 2;
    this.line = line;
    this.high = high;
    this.run = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.run[i + 1] = this.run[i] + Math.hypot(line[j * 2] - line[i * 2], line[j * 2 + 1] - line[i * 2 + 1]);
    }
    this.length = this.run[n];
    this.stops = stops.map((i) => this.run[i]);
  }

  /** Metres from one place on the loop forward to another. */
  ahead(from: number, to: number): number {
    const d = (to - from) % this.length;
    return d < 0 ? d + this.length : d;
  }

  /** The segment that holds a distance along the loop. */
  private seg(s: number): number {
    let lo = 0,
      hi = this.run.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (this.run[mid] <= s) lo = mid;
      else hi = mid;
    }
    return lo;
  }

  point(at: number, out: LanePoint): LanePoint {
    let s = at % this.length;
    if (s < 0) s += this.length;
    const i = this.seg(s),
      n = this.run.length - 1,
      a = i * 2,
      b = ((i + 1) % n) * 2,
      L = this.run[i + 1] - this.run[i] || 1,
      t = (s - this.run[i]) / L;
    out.dx = (this.line[b] - this.line[a]) / L;
    out.dz = (this.line[b + 1] - this.line[a + 1]) / L;
    out.x = this.line[a] + out.dx * L * t;
    out.z = this.line[a + 1] + out.dz * L * t;
    return out;
  }

  /** Height of the road along the loop, to within half a metre. */
  height(at: number): number {
    const s = this.ahead(0, at),
      i = this.seg(s),
      a = this.high[i],
      b = this.high[(i + 1) % this.high.length];
    return a + ((b - a) * (s - this.run[i])) / (this.run[i + 1] - this.run[i] || 1);
  }

  /** Join the loop at the closest place that goes the driver's way, wherever on it that is. */
  join(x: number, z: number, yaw: number): void {
    this.search(x, z, yaw, 0, this.length);
  }

  /** Start again from the closest place on the loop that goes the driver's way, no farther on than the next stop. */
  find(x: number, z: number, yaw: number, stop: number): void {
    const end = this.stops[stop],
      back = this.ahead(this.stops[(stop + this.stops.length - 1) % this.stops.length], end) || this.length;
    this.search(x, z, yaw, end - back, back + 4);
  }

  /** Follow the driver along. The loop passes the same road twice in places, so only the part nearby counts. */
  follow(x: number, z: number, yaw: number): void {
    this.search(x, z, yaw, this.at - 12, 40);
  }

  private search(x: number, z: number, yaw: number, from: number, span: number) {
    const n = this.run.length - 1,
      fx = Math.sin(yaw),
      fz = -Math.cos(yaw);
    let s = from % this.length;
    if (s < 0) s += this.length;
    let best = Infinity;
    for (let i = this.seg(s), left = span + (s - this.run[i]), k = 0; left > 0 && k <= n; i = (i + 1) % n, k++) {
      const a = i * 2,
        b = ((i + 1) % n) * 2,
        L = this.run[i + 1] - this.run[i];
      left -= L;
      if (L < 1e-6) continue;
      const dx = (this.line[b] - this.line[a]) / L,
        dz = (this.line[b + 1] - this.line[a + 1]) / L,
        t = Math.max(0, Math.min(L, (x - this.line[a]) * dx + (z - this.line[a + 1]) * dz)),
        d = Math.hypot(x - this.line[a] - dx * t, z - this.line[a + 1] - dz * t),
        // The way back runs beside the way out, so facing counts for a few metres.
        score = d + (dx * fx + dz * fz < 0 ? 5 : 0);
      if (score < best) {
        best = score;
        this.away = d;
        this.at = this.run[i] + t;
      }
    }
  }
}
