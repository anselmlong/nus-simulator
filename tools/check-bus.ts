/**
 * Drives the bus on the baked campus with the app's own physics: node tools/check-bus.ts [route]
 * Every route from stop to stop along the guide line with the chase camera behind, then crashes at full speed from all
 * over campus. Other buses are not on the road here.
 */
import { ChaseCamera } from '../app/bus-camera.ts';
import { BUS, BusBody, STEPS_ON_ROAD, type DriveInput } from '../app/bus-physics.ts';
import { BUS_ROUTES } from '../app/bus-routes.ts';
import { BusGuide } from '../app/bus-guide.ts';
import { segDist } from '../map/bake/geom.ts';
import { loadWorld } from '../map/bake/world.ts';
import { campusRoofs } from '../map/tools/campus-roofs.ts';
import { campusWalk } from '../map/tools/campus-walk.ts';

const walk = campusWalk(),
  roads = loadWorld().roads.filter(
    (r) => ['primary', 'secondary', 'campus', 'service'].includes(r.kind) && !r.tunnel && !r.underground,
  ),
  onRoad = (x: number, z: number) =>
    roads.some((r) => r.pts.some((p, i) => i > 0 && segDist(x, z, r.pts[i - 1], p) <= r.width / 2 + 0.3)),
  DT = 1 / 60,
  only = process.argv[2],
  log = process.argv.includes('-v');
let bad = 0;
const check = (name: string, ok: boolean, got: unknown) => {
  console.log(ok ? 'ok  ' : 'FAIL', name, JSON.stringify(got));
  if (!ok) bad++;
};
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Overlap with walls at the present pose, metres. */
const overlap = (b: BusBody) => b.probe();

const near: [number, number][] = [];
for (const route of BUS_ROUTES) {
  const guide = new BusGuide(route),
    p = { x: 0, z: 0, dx: 0, dz: 0 };
  for (let s = 0; s < guide.length; s += 8) near.push([guide.point(s, p).x, p.z]);
}
const roofBetween = await campusRoofs(near);

for (const route of BUS_ROUTES) {
  if (only && only !== route.id && only !== '-v') continue;
  const guide = new BusGuide(route),
    body = new BusBody(walk),
    camera = new ChaseCamera(walk),
    p = { x: 0, z: 0, dx: 0, dz: 0 },
    input: DriveInput = { throttle: 0, steer: 0, floored: false, handbrake: false };
  guide.point(guide.stops[0], p);
  guide.at = guide.stops[0];
  body.place(p.x, walk.surfaceBelow(p.x, p.z, walk.ground(p.x, p.z)! + 1)!, p.z, Math.atan2(p.dx, -p.dz));
  camera.place(body.y);
  let camYaw = body.yaw,
    hidden = 0,
    longestHidden = 0,
    lift = 0,
    time = 0,
    frames = 0,
    off = 0,
    deepest = 0,
    sunk = 0,
    hits = 0,
    reverses = 0,
    stuck = '';
  const stopped: number[] = [];
  for (let k = 1; k <= guide.stops.length && !stuck; k++) {
    const goal = k % guide.stops.length,
      t0 = time;
    let still = 0,
      back = 0,
      steerBack = 0;
    for (;;) {
      guide.follow(body.x, body.z, body.yaw);
      let left = guide.ahead(guide.at, guide.stops[goal]);
      if (left > guide.length / 2) left -= guide.length;
      if (left < 1.2 && Math.abs(body.speed) < 0.3) break;
      // Steer the front axle along the line.
      const fx = body.x + Math.sin(body.yaw) * BUS.halfBase,
        fz = body.z - Math.cos(body.yaw) * BUS.halfBase;
      guide.point(guide.at + BUS.halfBase + 1 + Math.abs(body.speed) * 0.25, p);
      const side = (fx - p.x) * -p.dz + (fz - p.z) * p.dx,
        err = wrap(Math.atan2(p.dx, -p.dz) - body.yaw),
        want = err - Math.atan((1.1 * side) / Math.max(2.5, Math.abs(body.speed)));
      let slow = 12;
      const here = { x: 0, z: 0, dx: 0, dz: 0 };
      for (let s = 4; s < 32; s += 4) {
        guide.point(guide.at + s, p);
        guide.point(guide.at + s + 5, here);
        const bend = Math.abs(wrap(Math.atan2(here.dx, -here.dz) - Math.atan2(p.dx, -p.dz)));
        slow = Math.min(slow, Math.sqrt(Math.max(4, (2.2 * 5) / Math.max(0.05, bend)) + 2 * 2.2 * Math.max(0, s - 8)));
      }
      if (Math.abs(err) > 0.9) slow = Math.min(slow, 3);
      slow = Math.min(slow, Math.sqrt(2 * 2.6 * Math.max(0, left - 0.5)) + 0.1);
      if (back > 0) {
        back -= DT;
        input.throttle = -1;
        input.steer = steerBack;
      } else {
        const gap = slow - body.speed;
        input.throttle = left < 0.4 ? -1 : Math.max(-1, Math.min(1, gap * 2));
        if (body.speed < 0.2 && input.throttle < 0) input.throttle = 0;
        const limit = Math.min(0.88, Math.atan((5.4 * 6.2) / Math.max(1, body.speed ** 2)));
        input.steer = Math.max(-1, Math.min(1, want / limit));
        still = Math.abs(body.speed) < 0.35 && left > 2 ? still + DT : 0;
        if (still > 0.9) {
          still = 0;
          reverses++;
          back = 2.6;
          steerBack = -Math.sign(want || 1);
        }
      }
      body.update(DT, input);
      time += DT;
      frames++;
      if (body.hit > 1) {
        hits++;
        if (log)
          console.log('  hit', body.hit.toFixed(1), body.x.toFixed(0), body.z.toFixed(0), 'at', guide.at.toFixed(0));
      }
      body.hit = 0;
      camYaw = wrap(camYaw + wrap(body.yaw - camYaw) * (1 - Math.exp(-(2.6 + Math.abs(body.speed) * 0.09) * DT)));
      camera.update(DT, body, camYaw, -0.14);
      if (frames % 6 === 0) {
        // A roof between the camera and the bus: the player sees only the roof.
        hidden = roofBetween([camera.x, camera.y, camera.z], [body.x, body.y + 3.3, body.z]) ? hidden + 0.1 : 0;
        if (log && hidden > 0 && hidden < 0.15) console.log('  roof in view', body.x.toFixed(0), body.z.toFixed(0));
        longestHidden = Math.max(longestHidden, hidden);
        if (!onRoad(body.x, body.z)) {
          off++;
          if (log && off % 5 === 1)
            console.log(
              '  off road',
              body.x.toFixed(0),
              body.z.toFixed(0),
              'at',
              guide.at.toFixed(0),
              'away',
              guide.away.toFixed(1),
            );
        }
        deepest = Math.max(deepest, overlap(body));
        guide.point(guide.at, p);
        if (Math.hypot(body.x - STEPS_ON_ROAD.x, body.z - STEPS_ON_ROAD.z) > STEPS_ON_ROAD.r + 6)
          lift = Math.max(lift, Math.abs(guide.height(guide.at) - body.y));
        if (body.grounded && Math.hypot(body.x - STEPS_ON_ROAD.x, body.z - STEPS_ON_ROAD.z) > STEPS_ON_ROAD.r) {
          const under = walk.surfaceBelow(body.x, body.z, body.y + 1.2)! - body.y;
          if (log && under > 0.3 && under > sunk)
            console.log('  sunk', under.toFixed(2), body.x.toFixed(0), body.z.toFixed(0));
          sunk = Math.max(sunk, under);
        }
      }
      if (time - t0 > 400) {
        stuck = `${route.stops[k - 1].id} to ${route.stops[goal].id} at ${body.x.toFixed(0)},${body.z.toFixed(0)}`;
        break;
      }
    }
    stopped.push(Math.round(time - t0));
  }
  const ok = !stuck && !reverses && !hits && deepest < 0.05 && sunk < 0.7 && off * 6 < frames * 0.03;
  check(`${route.id} stop to stop`, ok && longestHidden < 1 && lift < 1.2, {
    stuck,
    legs: stopped,
    minutes: +(time / 60).toFixed(1),
    offRoadPercent: +((off * 600) / frames).toFixed(1),
    wallOverlap: +deepest.toFixed(3),
    heightError: +sunk.toFixed(2),
    routeHeightError: +lift.toFixed(2),
    hits,
    reverses,
    roofHidesBusSeconds: +longestHidden.toFixed(1),
  });
}

if (!only || only === 'crash') {
  // Full speed at whatever is there, in every direction, from points on the routes.
  let seed = 7;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647,
    body = new BusBody(walk);
  let runs = 0,
    crashes = 0,
    through = 0,
    overlaps = 0,
    under = 0,
    broken = 0,
    hardest = 0;
  for (const route of BUS_ROUTES) {
    const guide = new BusGuide(route),
      p = { x: 0, z: 0, dx: 0, dz: 0 };
    for (let k = 0; k < 100; k++) {
      guide.point(rnd() * guide.length, p);
      const y = walk.surfaceBelow(p.x, p.z, walk.ground(p.x, p.z)! + 8)!;
      body.place(p.x, y, p.z, rnd() * Math.PI * 2);
      if (overlap(body) > 0.02) continue;
      body.speed = 19;
      runs++;
      const input = { throttle: 1, steer: (rnd() - 0.5) * 1.2, floored: true, handbrake: rnd() < 0.2 };
      let hit = 0;
      for (let f = 0; f < 480; f++) {
        const { x, z } = body;
        body.update(rnd() < 0.1 ? 0.1 : DT, input);
        // The middle of the bus never crosses a wall that stands in its way.
        walk.eachWallNear(body.x, body.z, 2, (W, i) => {
          if (W[i + 5] < body.y + 1 || W[i + 4] > body.y + 2) return;
          const side = (px: number, pz: number, a: number, b: number, c: number, d: number) =>
            (c - a) * (pz - b) - (d - b) * (px - a);
          if (
            side(x, z, W[i], W[i + 1], W[i + 2], W[i + 3]) * side(body.x, body.z, W[i], W[i + 1], W[i + 2], W[i + 3]) <
              0 &&
            side(W[i], W[i + 1], x, z, body.x, body.z) * side(W[i + 2], W[i + 3], x, z, body.x, body.z) < 0
          )
            through++;
        });
        hit = Math.max(hit, body.hit);
        if (![body.x, body.y, body.z, body.yaw, body.speed, body.pitch, body.roll].every(Number.isFinite)) broken++;
        if (f % 20 === 0) {
          if (overlap(body) > 0.05) {
            overlaps++;
            if (log)
              console.log(
                '  overlap',
                overlap(body).toFixed(2),
                body.x.toFixed(1),
                body.y.toFixed(1),
                body.z.toFixed(1),
                'speed',
                body.speed.toFixed(1),
                'frame',
                f,
              );
          }
          if (body.y < walk.ground(body.x, body.z)! - 0.8) {
            under++;
            if (log)
              console.log(
                '  under',
                (walk.ground(body.x, body.z)! - body.y).toFixed(2),
                body.x.toFixed(1),
                body.z.toFixed(1),
                'pitch',
                body.pitch.toFixed(2),
                'speed',
                body.speed.toFixed(1),
                'frame',
                f,
                body.grounded,
              );
          }
        }
      }
      hardest = Math.max(hardest, hit);
      if (hit > 3) crashes++;
    }
  }
  check('full-speed crashes', !broken && !under && !overlaps && !through, {
    runs,
    crashes,
    hardest: +hardest.toFixed(1),
    through,
    overlaps,
    under,
    broken,
  });
}
process.exitCode = bad ? 1 : 0;
