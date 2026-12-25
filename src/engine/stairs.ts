import type { WorldData } from '../types';

/**
 * Real stair flights for OSM highway=steps ways.
 *
 * The steps used to be drawn only as a draped ribbon on the DTM. Here each outdoor steps way
 * whose DTM profile rises at least two risers is split into level treads: tread k covers the
 * stretch of the way where the ground lies between level k-1 and level k, so the tread tops
 * never sit below the ramp (ceil quantisation) and the top tread meets the upper ground.
 * Shallow stretches become long landings. The rise comes from the 96 x 96 DTM (~23 m cells).
 * Where OSM gives step_count (scripts/data/osm_steps.json) and it fits the DTM rise with a
 * plausible riser, the flight gets exactly that many risers; otherwise the count is the DTM rise
 * over a 0.16 m target riser (low confidence). conveying=* ways are escalators: no treads.
 * Handrails: OSM handrail=yes, or untagged flights standing > 0.5 m proud of the slope
 * (inferred, low confidence); handrail=no gets none. OSM indoor=yes and underground (every
 * level < 0) steps are not drawn on the surface at all.
 */

export interface StairTread {
  /** centre */
  cx: number;
  cz: number;
  /** unit direction along the way */
  dx: number;
  dz: number;
  /** half length along the way, half width across it */
  hl: number;
  hw: number;
  /** tread top */
  y: number;
  /** bottom of the plinth (below the lowest ground under the tread) */
  yBot: number;
  /** index along its flight (for alternating shades) */
  k: number;
}

export interface StairFlight {
  id: string;
  treads: StairTread[];
  /** riser count taken from OSM step_count */
  calibrated: boolean;
  /** draw handrails on both sides */
  rails: boolean;
  /** a switchback / dogleg (road_overrides.json switchback): its rails also get parapet colliders */
  switchback: boolean;
}

/** A straight handrail piece (world coords, rail top line). */
export interface StairRail {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  /** the rail tops a solid parapet (switchback / dogleg flights): it also blocks the player */
  wall?: boolean;
}

/** A handrail post from the tread top up to the rail. */
export interface StairPost {
  x: number;
  z: number;
  y0: number;
  y1: number;
}

const TARGET_RISE = 0.16;
const SAMPLE = 0.05;
/** OSM step_count is used when it gives a riser within this range on the DTM rise */
const MIN_COUNTED_RISE = 0.05;
const MAX_COUNTED_RISE = 0.25;
/** handrail top above the tread, inset from the tread edge, post spacing */
const RAIL_H = 0.9;
const RAIL_INSET = 0.12;
const POST_GAP = 1.6;
/** untagged flights get rails when a tread top stands this far above the lowest ground under it */
const PROUD = 0.5;
/** a switchback vertex bending more than this (cos 60 deg) is a turn with a flat landing */
const TURN_COS = 0.5;
/** turns joined by a segment shorter than this share one landing (a dogleg's cross piece) */
const LANDING_JOIN = 3;

/**
 * Arc-length stretches of a switchback polyline that are flat turn landings: half a leg width
 * either side of each sharp vertex, plus the short cross segment between two sharp vertices
 * (a dogleg's far end), merged. A flight's climb is spread over the rest of its length only.
 */
export function turnLandings(pts: [number, number][], halfW: number): [number, number][] {
  const segLen: number[] = [];
  const cum = [0];
  for (let i = 0; i + 1 < pts.length; i++) {
    segLen.push(Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]));
    cum.push(cum[i] + segLen[i]);
  }
  const total = cum[cum.length - 1];
  const sharp: number[] = [];
  for (let i = 1; i + 1 < pts.length; i++) {
    const l0 = segLen[i - 1] || 1;
    const l1 = segLen[i] || 1;
    const dot =
      ((pts[i][0] - pts[i - 1][0]) * (pts[i + 1][0] - pts[i][0]) + (pts[i][1] - pts[i - 1][1]) * (pts[i + 1][1] - pts[i][1])) / (l0 * l1);
    if (dot < TURN_COS) sharp.push(i);
  }
  const iv: [number, number][] = [];
  for (let j = 0; j < sharp.length; j++) {
    const i = sharp[j];
    const a = Math.max(0, cum[i] - halfW);
    let b = Math.min(total, cum[i] + halfW);
    // a short cross segment to the next sharp vertex is all landing
    if (j + 1 < sharp.length && sharp[j + 1] === i + 1 && segLen[i] < LANDING_JOIN) b = Math.min(total, cum[i + 1] + halfW);
    if (iv.length && a <= iv[iv.length - 1][1] + 1e-6) iv[iv.length - 1][1] = Math.max(iv[iv.length - 1][1], b);
    else iv.push([a, b]);
  }
  // never flatten the whole flight
  const flat = iv.reduce((acc, [a, b]) => acc + b - a, 0);
  return flat < total * 0.6 ? iv : [];
}

/** arc length `s` minus the landing stretches before it */
function climbLength(s: number, landings: [number, number][]): number {
  let out = s;
  for (const [a, b] of landings) if (s > a) out -= Math.min(s, b) - a;
  return out;
}

function pip(px: number, pz: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** Point-in-footprint test over real buildings (>= 2.5 m): steps mapped inside them are indoor stairs. */
export function makeFootprintTest(world: WorldData): (x: number, z: number) => boolean {
  const fps = world.buildings
    .filter((b) => b.height >= 2.5 && !b.openRoof && b.poly.length >= 3)
    .map((b) => {
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const [x, z] of b.poly as [number, number][]) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minZ = Math.min(minZ, z);
        maxZ = Math.max(maxZ, z);
      }
      return { poly: b.poly as [number, number][], minX, maxX, minZ, maxZ };
    });
  return (x, z) => fps.some((f) => x >= f.minX && x <= f.maxX && z >= f.minZ && z <= f.maxZ && pip(x, z, f.poly));
}

/** True when at least 2 of the points at 1/4, 1/2, 3/4 along the polyline are inside a footprint. */
export function mostlyInside(pts: [number, number][], inFootprint: (x: number, z: number) => boolean): boolean {
  const segLen: number[] = [];
  let total = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    segLen.push(l);
    total += l;
  }
  if (total <= 0) return false;
  let inside = 0;
  for (const f of [0.25, 0.5, 0.75]) {
    let s = f * total;
    let i = 0;
    while (i < segLen.length - 1 && s > segLen[i]) s -= segLen[i++];
    const t = segLen[i] > 0 ? s / segLen[i] : 0;
    if (inFootprint(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t)) inside++;
  }
  return inside >= 2;
}

export function planStairFlights(
  world: WorldData,
  height: (x: number, z: number) => number,
  lowHeight: (x: number, z: number) => number = height,
  /** steps way id -> heights its [start, end] must reach (lifted footbridge decks, bridges.ts) */
  targets: Map<string, [number | null, number | null]> = new Map()
): StairFlight[] {
  const inFootprint = makeFootprintTest(world);
  const flights: StairFlight[] = [];
  for (const r of world.roads) {
    if (r.kind !== 'steps' || r.bridge || r.tunnel || r.landmark || r.conveying || r.pts.length < 2) continue;
    if (r.indoor || r.underground) continue; // OSM says it is inside / below ground
    const pts = r.pts;
    // cumulative arc length
    const segLen: number[] = [];
    let total = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      segLen.push(l);
      total += l;
    }
    if (total < 1) continue;
    if (mostlyInside(pts, inFootprint)) continue;

    // Sample the ground profile
    type S = { x: number; z: number; h: number; seg: number };
    const samples: S[] = [];
    for (let i = 0; i < segLen.length; i++) {
      const n = Math.max(1, Math.ceil(segLen[i] / SAMPLE));
      for (let j = i === 0 ? 0 : 1; j <= n; j++) {
        const t = j / n;
        const x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t;
        const z = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t;
        samples.push({ x, z, h: height(x, z), seg: i });
      }
    }
    // Climb fraction per sample: by arc length; a switchback's turns are flat landings (half a leg
    // width each side of a sharp vertex, and a dogleg's whole cross piece), so the legs carry the rise.
    // switchback legs keep their own (narrow) width so neighbouring legs abut instead of stacking
    const halfW = (r.switchback ? r.width : Math.max(r.width, 2.2)) / 2 + (r.switchback ? 0 : 0.06);
    const landings = r.switchback ? turnLandings(pts, halfW) : [];
    const climbTotal = climbLength(total, landings);
    const frac: number[] = [0];
    {
      let acc = 0;
      for (let k = 1; k < samples.length; k++) {
        acc += Math.hypot(samples[k].x - samples[k - 1].x, samples[k].z - samples[k - 1].z);
        frac.push(climbTotal > 0 ? Math.min(1, climbLength(acc, landings) / climbTotal) : k / (samples.length - 1));
      }
    }
    // A flight landing on a lifted footbridge deck climbs straight from the ground at its other
    // end to the deck (the real stair-tower layout is unsourced: low confidence).
    const tgt = targets.get(r.id);
    if (tgt) {
      const yA = tgt[0] ?? samples[0].h;
      const yB = tgt[1] ?? samples[samples.length - 1].h;
      for (let k = 0; k < samples.length; k++) {
        const y = yA + (yB - yA) * frac[k];
        // a switchback's legs stand over one another's ground: follow the planned climb exactly
        samples[k].h = r.switchback ? y : Math.max(samples[k].h, y);
      }
    }
    // A switchback's legs lie side by side (a metre or two apart) in one DTM cell, so the DTM can't say how
    // far up each leg is: climb at an even grade by arc length between the two end grades instead.
    if (r.switchback && !tgt) {
      const yA = samples[0].h;
      const yB = samples[samples.length - 1].h;
      for (let k = 1; k < samples.length; k++) samples[k].h = yA + (yB - yA) * frac[k];
    }
    const h0 = samples[0].h;
    const h1 = samples[samples.length - 1].h;
    const rise = Math.abs(h1 - h0);
    let nRisers = Math.round(rise / TARGET_RISE);
    let calibrated = false;
    if (!tgt && r.stepCount && r.stepCount >= 2) {
      const rr = rise / r.stepCount;
      if (rr >= MIN_COUNTED_RISE && rr <= MAX_COUNTED_RISE) {
        nRisers = r.stepCount;
        calibrated = true;
      }
    }
    if (nRisers < 2) continue;
    const riser = rise / nRisers;
    // Quantise from the lower end so the level at the low end is the ground itself.
    const base = Math.min(h0, h1);
    const level = (h: number): number => Math.max(0, Math.ceil((h - base) / riser - 1e-4));

    const treads: StairTread[] = [];
    let runStart = 0;
    const flush = (a: number, b: number): void => {
      // samples a..b inclusive share one level and one segment
      const lv = level(samples[a].h);
      if (lv === 0) return; // the landing at the bottom is the ground itself
      const sa = samples[a];
      const sb = samples[b];
      const seg = sa.seg;
      const dx0 = pts[seg + 1][0] - pts[seg][0];
      const dz0 = pts[seg + 1][1] - pts[seg][1];
      const dl = Math.hypot(dx0, dz0) || 1;
      const dx = dx0 / dl;
      const dz = dz0 / dl;
      // extend half a sample each way so treads butt together
      const ax = sa.x - (dx * SAMPLE) / 2;
      const az = sa.z - (dz * SAMPLE) / 2;
      const bx = sb.x + (dx * SAMPLE) / 2;
      const bz = sb.z + (dz * SAMPLE) / 2;
      let minH = Infinity;
      for (let k = a; k <= b; k++) minH = Math.min(minH, lowHeight(samples[k].x, samples[k].z));
      // side edges can sit lower on a cross-slope
      const ccx = (ax + bx) / 2;
      const ccz = (az + bz) / 2;
      minH = Math.min(minH, lowHeight(ccx - dz * halfW, ccz + dx * halfW), lowHeight(ccx + dz * halfW, ccz - dx * halfW));
      treads.push({
        cx: ccx,
        cz: ccz,
        dx,
        dz,
        hl: Math.hypot(bx - ax, bz - az) / 2,
        hw: halfW,
        y: base + lv * riser,
        yBot: minH - 0.35,
        k: lv,
      });
    };
    for (let i = 1; i < samples.length; i++) {
      if (level(samples[i].h) !== level(samples[runStart].h) || samples[i].seg !== samples[runStart].seg) {
        flush(runStart, i - 1);
        runStart = i;
      }
    }
    flush(runStart, samples.length - 1);
    if (!treads.length) continue;
    let proud = 0;
    for (const t of treads) proud = Math.max(proud, t.y - (t.yBot + 0.35));
    const rails = r.handrail ?? proud > PROUD;
    flights.push({ id: r.id, treads, calibrated, rails, switchback: !!r.switchback });
  }
  return flights;
}

/**
 * Handrails along both sides of each flight that has them: the rail runs through the tread
 * midpoints RAIL_H above the tread (so it slopes with the flight and crosses landings), from the
 * first tread's outer end to the last tread's far end; a gap between treads breaks it.
 */
/** cut `d0` / `d1` metres (plan length) off the start / end of a rail polyline; [] when nothing is left */
function trimRun<P extends { x: number; z: number; y: number }>(run: P[], d0: number, d1: number): P[] {
  const cut = (pts: P[], d: number): P[] => {
    let left = d;
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      if (l > left) {
        const t = left / l;
        return [{ ...a, x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t }, ...pts.slice(i + 1)];
      }
      left -= l;
    }
    return [];
  };
  let total = 0;
  for (let i = 0; i + 1 < run.length; i++) total += Math.hypot(run[i + 1].x - run[i].x, run[i + 1].z - run[i].z);
  if (total <= d0 + d1 + 0.3) return [];
  return cut(cut(run, d0).reverse(), d1).reverse();
}

export function planStairRails(flights: StairFlight[]): { rails: StairRail[]; posts: StairPost[] } {
  const rails: StairRail[] = [];
  const posts: StairPost[] = [];
  for (const f of flights) {
    if (!f.rails || f.treads.length < 2) continue;
    for (const side of [-1, 1]) {
      type P = { x: number; z: number; y: number };
      let run: P[] = [];
      const flushRun = (): void => {
        if (run.length >= 2) {
          let acc = POST_GAP; // post at the start
          for (let i = 0; i < run.length; i++) {
            const p = run[i];
            if (i > 0) {
              const q = run[i - 1];
              rails.push({ ax: q.x, ay: q.y + RAIL_H, az: q.z, bx: p.x, by: p.y + RAIL_H, bz: p.z, wall: f.switchback || undefined });
              acc += Math.hypot(p.x - q.x, p.z - q.z);
            }
            if (acc >= POST_GAP || i === run.length - 1) {
              posts.push({ x: p.x, z: p.z, y0: p.y, y1: p.y + RAIL_H });
              acc = 0;
            }
          }
        }
        run = [];
      };
      // far end of the previous tread (centre line) and its rail point
      let prevEnd: { x: number; z: number; rail: P } | null = null;
      let prev: StairTread | null = null;
      // an inner-side rail ending at a sharp turn would run on across the turn landing (blocking the
      // way into the next leg) for a tread half-width, and one starting at a sharp turn sits across
      // the previous leg's end: those ends are trimmed off, so a switchback / dogleg turn landing
      // keeps only the stretch facing the gap between its legs (none where the legs abut)
      let runFromTurn = false;
      for (const t of f.treads) {
        const ox = -t.dz * (t.hw - RAIL_INSET) * side;
        const oz = t.dx * (t.hw - RAIL_INSET) * side;
        const sx = t.cx - t.dx * t.hl;
        const sz = t.cz - t.dz * t.hl;
        // a sharp turn (> 60 deg) between treads: the rail on its inner side stops at the turn instead
        // of cutting diagonally across the landing to the next leg (it joined the last tread of one
        // switchback leg to the first of the next); the outer rail carries on round the landing
        const turn = prev !== null && prev.dx * t.dx + prev.dz * t.dz < 0.5;
        const inner = turn && Math.sign(prev!.dx * t.dz - prev!.dz * t.dx) === side;
        if (prevEnd && (inner || Math.hypot(sx - prevEnd.x, sz - prevEnd.z) > 0.5)) {
          run.push(prevEnd.rail);
          if (inner || runFromTurn) run = trimRun(run, runFromTurn ? prev!.hw : 0, inner ? prev!.hw : 0);
          flushRun();
          runFromTurn = inner;
        }
        if (run.length === 0) run.push({ x: sx + ox, z: sz + oz, y: t.y });
        else if (prevEnd && prev && prev.dx * t.dx + prev.dz * t.dz < 0.94) {
          // a bend (> 20 deg) on the outer side: follow the edges round the corner (previous tread's
          // end, this one's start) instead of a chord between the two tread midpoints, which cut
          // diagonally across long switchback legs / landings
          run.push(prevEnd.rail, { x: sx + ox, z: sz + oz, y: t.y });
        }
        prev = t;
        run.push({ x: t.cx + ox, z: t.cz + oz, y: t.y });
        const ex = t.cx + t.dx * t.hl;
        const ez = t.cz + t.dz * t.hl;
        prevEnd = { x: ex, z: ez, rail: { x: ex + ox, z: ez + oz, y: t.y } };
      }
      if (prevEnd) run.push(prevEnd.rail);
      if (runFromTurn && prev) run = trimRun(run, prev.hw, 0);
      flushRun();
    }
  }
  return { rails, posts };
}

/** An outdoor escalator (OSM highway=steps + conveying), one straight inclined unit per way. */
export interface Escalator {
  id: string;
  /** polyline ends (x, z) and deck heights there */
  ax: number;
  az: number;
  ay: number;
  bx: number;
  bz: number;
  by: number;
  covered: boolean;
  /** step treads along the deck (for ground lookups and the step mesh) */
  treads: StairTread[];
}

/** step depth along the deck, half the step-band width, flat landing plate at each end */
export const ESC_STEP = 0.4;
export const ESC_HALF_W = 0.5;
export const ESC_LANDING = 1.2;

/**
 * Outdoor escalators: conveying steps ways that are not indoor / underground / bridges / tunnels and
 * not mostly inside a footprint. OSM gives only the line, level and incline, so each is one
 * straight unit from end to end with the deck on the ground at both ends (the DTM rise; low
 * confidence: the real unit may be steeper with longer landings, or a twin unit).
 * As of the 2026-12-15 OSM pull none of the 10 conveying ways qualifies (all are tunnel / level < 0 /
 * indoor=yes or inside a footprint: KR MRT station under the Medical Centre, the station entrance
 * w167631174, ...), so this returns [] and costs no draw calls until OSM maps an outdoor one.
 */
export function planEscalators(world: WorldData, height: (x: number, z: number) => number): Escalator[] {
  const fps = world.buildings.filter((b) => b.height >= 2.5 && !b.openRoof && b.poly.length >= 3).map((b) => b.poly as [number, number][]);
  const out: Escalator[] = [];
  for (const r of world.roads) {
    if (r.kind !== 'steps' || !r.conveying || r.bridge || r.tunnel || r.landmark || r.indoor || r.underground) continue;
    if (r.pts.length < 2) continue;
    const [ax, az] = r.pts[0];
    const [bx, bz] = r.pts[r.pts.length - 1];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < ESC_LANDING * 2 + 1) continue;
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    if (fps.some((p) => pip(mx, mz, p))) continue;
    const ay = height(ax, az);
    const by = height(bx, bz);
    const dx = (bx - ax) / len;
    const dz = (bz - az) / len;
    const treads: StairTread[] = [];
    // landings at both ends, steps between on the straight incline
    const run = len - ESC_LANDING * 2;
    const n = Math.max(1, Math.round(run / ESC_STEP));
    const step = run / n;
    const lo = Math.min(ay, by);
    const pushT = (s0: number, s1: number, y: number, k: number): void => {
      const c = (s0 + s1) / 2;
      treads.push({ cx: ax + dx * c, cz: az + dz * c, dx, dz, hl: (s1 - s0) / 2, hw: ESC_HALF_W + 0.1, y, yBot: lo - 0.6, k });
    };
    pushT(0, ESC_LANDING, ay, 0);
    for (let i = 0; i < n; i++) {
      const s0 = ESC_LANDING + i * step;
      // each step sits at the incline height of its upper edge so it never dips under the line
      const t0 = (s0 - ESC_LANDING) / run;
      const t1 = (s0 + step - ESC_LANDING) / run;
      const y = ay + (by - ay) * (ay > by ? t0 : t1);
      pushT(s0, s0 + step, y, i + 1);
    }
    pushT(len - ESC_LANDING, len, by, n + 1);
    out.push({ id: r.id, ax, az, ay, bx, bz, by, covered: !!r.covered, treads });
  }
  return out;
}
