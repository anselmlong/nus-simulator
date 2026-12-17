import type { RoadDef, WorldData } from '../types';

/**
 * Deck heights for pedestrian bridges over public roads.
 *
 * Bridge decks used to sit at ground + 0.35 m, so a footbridge over Clementi Road or the AYE lay
 * on the carriageway. LTA's Civil Design Criteria for Road and Rail Transit Systems
 * (E/GD/09/106/A1, cl. 9.4.1(a)): "A minimum headroom clearance of 5.4m shall be maintained
 * across all roads for all structures." So where an OSM footway / covered / cycleway bridge
 * crosses a primary road or expressway, the deck soffit is held 5.4 m over the highest
 * carriageway ground under it (the minimum, so the real decks may be higher: low confidence).
 *
 * Away from the carriageway the deck falls back toward grade at no more than 1:12 (the usual
 * ramp limit; the real approach profiles are unsourced), carried on into bridge ways chained at
 * their ends. A lifted way with an OSM steps way at an end is a stair-tower footbridge: its deck
 * is kept level over its whole length, and planStairFlights extends that steps flight up to the
 * deck (stepTargets).
 *
 * Campus roads: where OSM tags the road under a link bridge with maxheight (the signed height
 * limit, e.g. Kent Ridge Crescent under Engineering Bridge = 7.5 m; scripts/data/road_overrides.json),
 * the soffit is held that far over the road. Such a bridge usually joins two buildings at a floor,
 * so when an end touches a building footprint the deck is kept level too. Service-road crossings
 * with no maxheight stay at grade: see docs/BACKLOG.md.
 *
 * Vehicle bridges: the same LTA clause covers "all structures", so OSM road bridges (Clementi Road
 * and South Buona Vista Road over the AYE) get the same 5.4 m soffit over the carriageways they
 * cross, falling back to grade along their bridge chain at the same 1:12 (real approach gradients
 * and the AYE's cut depth are unsourced: low confidence). A road deck never sits below the unshaped
 * DTM, which holds the South Buona Vista flyover as a hump; the AYE under it is lowered by a 'grade'
 * ground patch (scripts/data/ground_patches.json "aye-sbv-cutting"), unless a polyline 'grade' patch
 * lists the bridge in its "decks" (a ramp bridge draped over a knoll the patch flattens). Pedestrian ways beside a road bridge are
 * its footpaths: they ride the road deck's profile, and where the road bridge is a landmark that
 * builds its own promenade (College Link, src/landmarks/utown.ts) they are hidden (deck.hide).
 */

export const BRIDGE_DECK_THICK = 0.55;
export const ROAD_CLEARANCE = 5.4;
const GRADE = 1 / 12;
const SAMPLE = 2;
const PUBLIC_ROADS = new Set(['primary', 'secondary', 'expressway']);
const DECK_KINDS = new Set(['footway', 'covered', 'cycleway']);
const ROAD_KINDS = new Set(['expressway', 'primary', 'secondary', 'campus', 'service']);
/** a footpath point this close to a road bridge centreline rides / is carried by that bridge */
const SIDE_DIST = 15;
/** OSM puts the College Link walkway ~13 m off the road centreline; the landmark deck carries it */
const LANDMARK_HALF = SIDE_DIST;
const JOIN = 1.0;

export interface BridgeDeck {
  /** densified centreline */
  pts: [number, number][];
  /** deck top per point */
  ys: number[];
  /** per point: a landmark road bridge carries this footpath here, so don't draw it */
  hide?: boolean[];
}

export interface BridgePlan {
  decks: Map<string, BridgeDeck>;
  /** steps way id -> deck top its [start, end] must reach (null = leave on the ground) */
  stepTargets: Map<string, [number | null, number | null]>;
}

type P = [number, number];

function segX(a: P, b: P, c: P, d: P): number | null {
  const cr = (o: P, p: P, q: P): number => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const d1 = cr(c, d, a);
  const d2 = cr(c, d, b);
  const d3 = cr(a, b, c);
  const d4 = cr(a, b, d);
  if (d1 * d2 < 0 && d3 * d4 < 0) return d1 / (d1 - d2);
  return null;
}

function densify(pts: P[]): { pts: P[]; s: number[]; vs: number[] } {
  const out: P[] = [pts[0]];
  const s: number[] = [0];
  const vs: number[] = [0];
  let acc = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const l = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(l / SAMPLE));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      out.push([ax + (bx - ax) * t, az + (bz - az) * t]);
      s.push(acc + l * t);
    }
    acc += l;
    vs.push(acc);
  }
  return { pts: out, s, vs };
}

/**
 * ground: the shaped ground (with world.groundPatches). rawGround: the unshaped DTM surface; a road
 * bridge deck never sits below it, because the SRTM-derived DTM (a surface model) already holds
 * flyover decks as humps (South Buona Vista Road over the AYE): a 'grade' ground patch cuts the
 * road below back down, and the deck keeps the hump height over it.
 */
export function planBridgeDecks(
  world: WorldData,
  ground: (x: number, z: number) => number,
  rawGround: (x: number, z: number) => number = ground
): BridgePlan {
  const roads = world.roads;
  const carriageways = roads.filter((r) => (PUBLIC_ROADS.has(r.kind) || r.maxheight !== undefined) && !r.bridge && !r.tunnel && r.pts.length >= 2);
  const steps = roads.filter((r) => r.kind === 'steps' && !r.bridge && !r.tunnel && !r.conveying && r.pts.length >= 2);
  const near = (p: P, q: P): boolean => Math.hypot(p[0] - q[0], p[1] - q[1]) < JOIN;
  const inBuilding = (p: P): boolean =>
    world.buildings.some((b) => {
      const poly = b.poly;
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, zi] = poly[i];
        const [xj, zj] = poly[j];
        if (zi > p[1] !== zj > p[1] && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi) + xi) inside = !inside;
      }
      if (inside) return true;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [ax, az] = poly[j];
        const [bx, bz] = poly[i];
        const dx = bx - ax;
        const dz = bz - az;
        const t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - az) * dz) / (dx * dx + dz * dz || 1)));
        if (Math.hypot(p[0] - ax - dx * t, p[1] - az - dz * t) < 2) return true;
      }
      return false;
    });

  interface W {
    road: RoadDef;
    pts: P[];
    s: number[];
    g: number[];
    g0: number[];
    ys: number[];
    level: boolean;
    lifted: boolean;
    /** footpath of a vehicle bridge: rides that bridge's deck instead */
    side: boolean;
    /** a road (vehicle) bridge */
    vehicle: boolean;
  }
  // ramp bridges a polyline 'grade' patch lowers (e.g. w22945257 onto the AYE / Clementi SE loop):
  // their deck follows the shaped ground, not max(shaped, unshaped DTM)
  const gradedDecks = new Set((world.groundPatches ?? []).flatMap((p) => p.decks ?? []));
  const ways: W[] = [];
  for (const road of roads) {
    if (!road.bridge || road.tunnel || road.landmark || road.pts.length < 2) continue;
    const vehicle = ROAD_KINDS.has(road.kind);
    if (!vehicle && !DECK_KINDS.has(road.kind)) continue;
    const d = densify(road.pts);
    const keepDtm = vehicle && !gradedDecks.has(road.id);
    const g = d.pts.map(([x, z]) => (keepDtm ? Math.max(ground(x, z), rawGround(x, z)) : ground(x, z)));
    // the shaped ground, for a road chain that stays at grade (it then follows any cutting)
    const g0 = vehicle ? d.pts.map(([x, z]) => ground(x, z)) : g;
    ways.push({ road, pts: d.pts, s: d.s, g, g0, ys: g.map((h) => h + 0.35), level: false, lifted: false, side: false, vehicle });
  }

  // A pedestrian way alongside a vehicle bridge (e.g. the College Link walkway + cycleway beside
  // road bridge w174771671) is that bridge's footpath, not a footbridge of its own: not lifted.
  const roadBridges = roads.filter((r) => r.bridge && !r.tunnel && !DECK_KINDS.has(r.kind) && r.kind !== 'steps' && r.pts.length >= 2);
  const distTo = (x: number, z: number, pts: P[]): number => {
    let best = Infinity;
    for (let j = 0; j + 1 < pts.length; j++) {
      const [ax, az] = pts[j];
      const [bx, bz] = pts[j + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
    return best;
  };
  const besideRoadBridge = (w: W): boolean => {
    let n = 0;
    for (const [x, z] of w.pts) if (roadBridges.some((rb) => distTo(x, z, rb.pts) < SIDE_DIST)) n++;
    return n >= w.pts.length / 2;
  };

  // 1. Carriageway crossings -> required deck top over a span of the way
  for (const w of ways) {
    if (!w.vehicle && (w.side = besideRoadBridge(w))) continue;
    const total = w.s[w.s.length - 1];
    const reqs: { s0: number; s1: number; y: number }[] = [];
    let signed = false;
    const orig = w.road.pts;
    let acc = 0;
    for (let i = 0; i + 1 < orig.length; i++) {
      const a = orig[i];
      const b = orig[i + 1];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (const rd of carriageways) {
        for (let j = 0; j + 1 < rd.pts.length; j++) {
          const t = segX(a, b, rd.pts[j], rd.pts[j + 1]);
          if (t === null) continue;
          const ux = (b[0] - a[0]) / (l || 1);
          const uz = (b[1] - a[1]) / (l || 1);
          const rl = Math.hypot(rd.pts[j + 1][0] - rd.pts[j][0], rd.pts[j + 1][1] - rd.pts[j][1]) || 1;
          const sin = Math.abs(ux * (rd.pts[j + 1][1] - rd.pts[j][1]) - uz * (rd.pts[j + 1][0] - rd.pts[j][0])) / rl;
          const half = Math.min(rd.width / 2 / Math.max(sin, 0.35), 40);
          const sc = acc + l * t;
          let top = -Infinity;
          for (let k = 0; k < w.s.length; k++) if (Math.abs(w.s[k] - sc) <= half) top = Math.max(top, w.g0[k]);
          const cx = a[0] + (b[0] - a[0]) * t;
          const cz = a[1] + (b[1] - a[1]) * t;
          top = Math.max(top, ground(cx, cz));
          if (rd.maxheight !== undefined) signed = true;
          reqs.push({ s0: sc - half, s1: sc + half, y: top + (rd.maxheight ?? ROAD_CLEARANCE) + BRIDGE_DECK_THICK });
        }
      }
      acc += l;
    }
    if (!reqs.length) continue;
    w.lifted = true;
    const a = w.pts[0];
    const b = w.pts[w.pts.length - 1];
    w.level = steps.some((st) => {
      const e0 = st.pts[0];
      const e1 = st.pts[st.pts.length - 1];
      return near(e0, a) || near(e1, a) || near(e0, b) || near(e1, b);
    }) || (signed && (inBuilding(a) || inBuilding(b)));
    if (w.level) {
      const y = Math.max(...reqs.map((r) => r.y));
      reqs.length = 0;
      reqs.push({ s0: 0, s1: total, y });
    }
    for (let k = 0; k < w.s.length; k++) {
      for (const r of reqs) {
        const dist = w.s[k] < r.s0 ? r.s0 - w.s[k] : w.s[k] > r.s1 ? w.s[k] - r.s1 : 0;
        w.ys[k] = Math.max(w.ys[k], r.y - GRADE * dist);
      }
    }
  }

  // 2. Carry the fall-off into bridge ways joined at their ends (a few relaxation passes)
  for (let pass = 0; pass < 6; pass++) {
    let changed = false;
    for (const w of ways) {
      if (!w.lifted) continue;
      const ends: [P, number][] = [
        [w.pts[0], w.ys[0]],
        [w.pts[w.pts.length - 1], w.ys[w.ys.length - 1]],
      ];
      for (const o of ways) {
        if (o === w || o.side || o.vehicle !== w.vehicle) continue;
        for (const [p, y] of ends) {
          const oa = near(o.pts[0], p);
          const ob = near(o.pts[o.pts.length - 1], p);
          if (!oa && !ob) continue;
          const total = o.s[o.s.length - 1];
          for (let k = 0; k < o.s.length; k++) {
            const dist = oa ? o.s[k] : total - o.s[k];
            const want = y - GRADE * dist;
            if (want > o.ys[k] + 0.01) {
              o.ys[k] = want;
              o.lifted = true;
              changed = true;
            }
          }
        }
      }
    }
    if (!changed) break;
  }

  // 2b. A road bridge chain must meet the at-grade road where it ends (the road beyond is draped on
  // the terrain): cap each vehicle deck at grade + 1:12 from the chain's free ends, so a short OSM
  // bridge chain gives less than the 5.4 m clearance rather than a cliff at its abutment.
  const vways = ways.filter((w) => w.vehicle && w.lifted);
  const cap = new Map<W, number[]>(vways.map((w) => [w, w.ys.map(() => Infinity)]));
  for (const w of vways) {
    const c = cap.get(w)!;
    const last = w.pts.length - 1;
    for (const k of [0, last]) {
      const joined = ways.some((o) => o !== w && o.vehicle && (near(o.pts[0], w.pts[k]) || near(o.pts[o.pts.length - 1], w.pts[k])));
      if (!joined) c[k] = w.g[k] + 0.35;
    }
  }
  for (let pass = 0; pass < 8; pass++) {
    let changed = false;
    for (const w of vways) {
      const c = cap.get(w)!;
      for (let k = 1; k < c.length; k++) {
        const v = c[k - 1] + GRADE * (w.s[k] - w.s[k - 1]);
        if (v < c[k] - 0.001) (c[k] = v), (changed = true);
      }
      for (let k = c.length - 2; k >= 0; k--) {
        const v = c[k + 1] + GRADE * (w.s[k + 1] - w.s[k]);
        if (v < c[k] - 0.001) (c[k] = v), (changed = true);
      }
      const last = c.length - 1;
      for (const o of vways) {
        if (o === w) continue;
        const oc = cap.get(o)!;
        const ol = oc.length - 1;
        for (const [k, ok] of [
          [0, 0],
          [0, ol],
          [last, 0],
          [last, ol],
        ] as [number, number][]) {
          if (near(w.pts[k], o.pts[ok]) && c[k] < oc[ok] - 0.001) (oc[ok] = c[k]), (changed = true);
        }
      }
    }
    if (!changed) break;
  }
  // A chain whose deck (held at least at the DTM surface, which may already hold the flyover as a
  // hump) still falls short of the 5.4 m rule keeps the lower deck: less clearance, low confidence.
  // Only a chain that could not even clear the road surface it crosses (a slab across the lanes)
  // stays at grade. South Buona Vista Road over the AYE: the DTM hump + the 'aye-sbv-cutting' ground
  // patch give the main AYE carriageways ~6-8 m; the collector road by the south abutment and the
  // northbound carriageway get less (no approach embankments yet, docs/BACKLOG.md).
  const comp = new Map<W, number>();
  let nComp = 0;
  for (const w of vways) {
    if (comp.has(w)) continue;
    const stack = [w];
    comp.set(w, nComp);
    while (stack.length) {
      const a = stack.pop()!;
      const ae = [a.pts[0], a.pts[a.pts.length - 1]];
      for (const o of vways) {
        if (comp.has(o)) continue;
        const oe = [o.pts[0], o.pts[o.pts.length - 1]];
        if (ae.some((p) => oe.some((q) => near(p, q)))) comp.set(o, nComp), stack.push(o);
      }
    }
    nComp++;
  }
  const short = new Set<number>();
  for (const w of vways) {
    const c = cap.get(w)!;
    let worst = 0;
    for (let k = 0; k < w.ys.length; k++) worst = Math.max(worst, w.ys[k] - Math.max(c[k], w.g[k] + 0.35));
    if (worst > ROAD_CLEARANCE + 0.5) short.add(comp.get(w)!);
  }
  for (const w of vways) {
    const c = cap.get(w)!;
    const flat = short.has(comp.get(w)!);
    for (let k = 0; k < w.ys.length; k++) w.ys[k] = flat ? w.g0[k] + 0.35 : Math.max(w.g[k] + 0.35, Math.min(w.ys[k], c[k]));
    if (flat) w.lifted = false;
  }

  // 3. Footpaths beside a road bridge ride its deck; beside a landmark road bridge they are hidden
  const vehicleDecks = ways.filter((w) => w.vehicle && w.lifted);
  const landmarkBridges = roadBridges.filter((r) => r.landmark);
  const hides = new Map<W, boolean[]>();
  // within LANDMARK_HALF of the landmark's centreline, beside its span (not off either end)
  const onDeck = (x: number, z: number, pts: P[]): boolean => {
    for (let j = 0; j + 1 < pts.length; j++) {
      const [ax, az] = pts[j];
      const [bx, bz] = pts[j + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const l2 = dx * dx + dz * dz || 1;
      const t = ((x - ax) * dx + (z - az) * dz) / l2;
      if ((j === 0 && t < 0) || (j === pts.length - 2 && t > 1)) continue;
      const tc = Math.max(0, Math.min(1, t));
      if (Math.hypot(x - ax - dx * tc, z - az - dz * tc) < LANDMARK_HALF) return true;
    }
    return false;
  };
  for (const w of ways) {
    if (!w.side) continue;
    let hide: boolean[] | null = null;
    for (let k = 0; k < w.pts.length; k++) {
      const [x, z] = w.pts[k];
      if (landmarkBridges.some((rb) => onDeck(x, z, rb.pts))) {
        (hide ??= new Array<boolean>(w.pts.length).fill(false))[k] = true;
        continue;
      }
      let best = SIDE_DIST;
      let y = -Infinity;
      for (const v of vehicleDecks) {
        for (let j = 0; j < v.pts.length; j++) {
          const dd = Math.hypot(v.pts[j][0] - x, v.pts[j][1] - z);
          if (dd < best) {
            best = dd;
            y = v.ys[j];
          }
        }
      }
      if (y > w.ys[k] + 0.01) {
        w.ys[k] = y;
        w.lifted = true;
      }
    }
    if (hide) {
      hides.set(w, hide);
      w.lifted = true;
    }
  }

  const decks = new Map<string, BridgeDeck>();
  for (const w of ways) if (w.lifted) decks.set(w.road.id, { pts: w.pts, ys: w.ys, hide: hides.get(w) });

  // 4. Steps ways that land on a lifted deck end climb to it
  const stepTargets = new Map<string, [number | null, number | null]>();
  for (const st of steps) {
    const e = [st.pts[0], st.pts[st.pts.length - 1]] as P[];
    const tgt: [number | null, number | null] = [null, null];
    for (let i = 0; i < 2; i++) {
      for (const w of ways) {
        if (!w.lifted) continue;
        const last = w.pts.length - 1;
        let y: number | null = null;
        if (near(w.pts[0], e[i])) y = w.ys[0];
        else if (near(w.pts[last], e[i])) y = w.ys[last];
        if (y !== null && y > ground(e[i][0], e[i][1]) + 0.6) tgt[i] = Math.max(tgt[i] ?? -Infinity, y);
      }
    }
    if (tgt[0] !== null || tgt[1] !== null) stepTargets.set(st.id, tgt);
  }
  return { decks, stepTargets };
}
