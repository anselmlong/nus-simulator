import type { Builder } from '../builder.ts';
import { bbox, clean, dist2, inside, segDist, type P2 } from '../geom.ts';
import { Mesh } from '../mesh.ts';
import type { Occluders } from '../occluders.ts';
import { Terrain } from '../terrain.ts';
import type { WorldData } from '../world.ts';
import { raiseApproaches } from './approaches.ts';
import { bridges } from './bridges.ts';
import { busStops, shelterRoofs, siteStops } from './busstops.ts';
import { courts } from './courts.ts';
import { planDecks, type DeckPlan } from './decks.ts';
import { barriers, bollards, crossings, lamps, zebraCuts, zebras, type Place } from './furniture.ts';
import { drains, grating } from './gutters.ts';
import { kerbs } from './kerbs.ts';
import { linkways } from './linkways.ts';
import { markings } from './markings.ts';
import { atGrade, carriageway, footprints, Grid, PATHS, traceOutline } from './outline.ts';
import { Passages } from './passages.ts';
import { signs } from './signs.ts';
import { flight, planFlights, seatSwitchbacks, type Flight } from './stairs.ts';
import { cutVerge, type Verge } from './verge.ts';

export interface Streets {
  /** Ground raised to the kerb tops, by leaf tile: part of the ground nearest the camera. */
  verge: Map<number, Verge>;
  plan: DeckPlan;
  flights: Flight[];
}

/**
 * Everything along roads and paths that is not a building or a plant. The ground shader paints asphalt and paving; this
 * adds what has height or is painted on them. `own` lists the ways a building module draws itself.
 */
export function streets(b: Builder, occ: Occluders, mapped: WorldData, t: Terrain, own: ReadonlySet<string>, near: (x: number, z: number, pad?: number) => boolean): Streets {
  const verge = new Mesh(),
    ground = (x: number, z: number) => t.at(x, z),
    survey = new Terrain(mapped.dtm, []),
    decks = (w: WorldData) => planDecks(w, ground, (x, z) => survey.at(x, z), own),
    world = raiseApproaches(mapped, decks(mapped).short, ground),
    inBuilding = footprints(world),
    roads = world.roads.filter((r) => !own.has(r.id)),
    byId = new Map(world.roads.map((r) => [r.id, r])),
    outline = traceOutline(carriageway(world), near),
    plan = decks(world),
    flights = planFlights(world, t, plan.steps, inBuilding, own, outline),
    ways = new Passages(world, t, plan, flights);
  const seated = seatSwitchbacks(t, flights);
  if (seated.length) console.log(`  ${seated.length} switchbacks cut into their banks (guess): ${seated.join(' ')}`);

  // What street furniture has to keep clear of.
  const taken = new Grid<{ a: P2; b: P2; half: number; roof: boolean }>(16);
  for (const r of world.roads)
    if ((PATHS.has(r.kind) || r.bridge) && !r.tunnel && !r.underground && !r.indoor)
      for (let i = 1; i < r.pts.length; i++) {
        const [a, e] = [r.pts[i - 1], r.pts[i]],
          half = (r.kind === 'steps' && !r.switchback ? Math.max(r.width, 2.2) : r.width) / 2;
        taken.add(bbox([a, e]), { a, b: e, half, roof: (r.kind === 'covered' || !!r.covered) && atGrade(r) }, half + 1);
      }
  const hits = (x: number, z: number, pad: number, roof: boolean) => taken.at(x, z).some((s) => (!roof || s.roof) && segDist(x, z, s.a, s.b) < s.half + pad),
    free = (x: number, z: number, pad = 0.3) => !inBuilding(x, z) && !hits(x, z, pad, false),
    canopies = world.buildings.filter((q) => q.openRoof).map((q) => clean(q.poly)),
    roofed = (x: number, z: number) => hits(x, z, 0, true) || canopies.some((r) => inside(r, x, z)),
    place: Place = { terrain: t, outline, roads, byId, free, near };

  const stones = kerbs(b, verge, t, outline, world.roads, inBuilding, near),
    cross = zebras(byId);
  markings(b, world, t, near, zebraCuts(cross), outline, stones);
  crossings(b, place, cross);
  bridges(b, plan, t, outline, world.roads, ways, flights, near);
  for (const f of flights) if (f.road.pts.some((p) => near(p[0], p[1]))) flight(b, t, f, ways);
  const stopContext = { world, terrain: t, outline, plan, inBuilding, roofed, near },
    stops = siteStops(stopContext);
  linkways(b, occ, t, { shelters: shelterRoofs(stops), roads, plan, flights: flights.filter((f) => f.road.pts.some((p) => near(p[0], p[1]))), outline, inBuilding, ways, near });
  busStops(b, stopContext, stops);
  const g = world.gutterGratings;
  if (g)
    for (let i = 0; i + 2 < g.at.length; i += 3) {
      const [x, z, yaw] = g.at.slice(i, i + 3);
      if (near(x, z) && !world.busStops.some((s) => s.gratings?.at.some((q) => dist2([q[0], q[1]], [x, z]) < 1.5))) grating(b, t, x, z, yaw, g.l, g.w);
    }
  drains(b, world, t, outline, roads, (x, z) => free(x, z, 0.8), near);
  lamps(b, place);
  barriers(b, place);
  bollards(b, place);
  signs(b, world, t, (x, z) => free(x, z, 0.75) && outline.dist(x, z) < -0.8, near);
  courts(b, world, t, inBuilding, near);
  return { verge: cutVerge(verge), plan, flights };
}
