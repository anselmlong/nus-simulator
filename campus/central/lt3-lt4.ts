import { clean, defineBuilding, surf, type Builder, type FacadeRecipe, type P2, type Site } from '../../bake/builder.ts';
import { Frame, wall as bays } from './kit.ts';
import { hall, hallBed, type HallSpec } from '../rooms/halls.ts';
import { lamps, partition, room } from '../rooms/kit.ts';

/**
 * LT3 and the covered way between it and LT4. The mapped footway comes from the north into the west edge of LT4, meets
 * the back door of LT3, goes down steps along LT3's east wall and through its south wing to the covered bridge.
 *
 * E runs along the wall LT3 and LT4 share: u south, v west into LT3.
 */
const E = new Frame((Math.atan2(26.5, -8.3) * 180) / Math.PI, [-327.9, -120.7]);
const TOP = 50.2,
  DOWN = 46.2;
const WHITE = surf('render', '#dddcd8'),
  GLASS = surf('glass', '#2d3134'),
  PAVE = surf('paver', '#a9a59c'),
  STEEL = surf('metal', '#8b8f92');
const LT3: HallSpec = {
  outline: clean([E.at(-0.7, 0), E.at(19.2, 0), [-357.3, -110.5], [-350.4, -129]]),
  back: 0,
  stage: 2,
  doors: [{ at: E.at(3.2, 0), width: 1.8 }],
  yBack: TOP,
  yFront: 44.9,
  ceil: 54.4,
  top: 58.4,
  wall: WHITE,
  cap: WHITE,
  behind: 2,
  apron: 5.5,
  aisles: [6.4, -6.4],
  look: { seats: ['#66826e'], carpet: '#45665a', wall: '#dedcd2', walls: ['#2f587f'], trim: '#cb8f50', front: '#e2e0d8', ceiling: '#c2c5ca', baffles: '#d6d9dc', desk: '#c27c40' },
};
/** LT4 stands over the covered way: five metres of its west side. */
const WAY = -5.4,
  NORTH = -12.4,
  SOUTH = 15.4;
const RIDGE = { kind: 'ribbon' as const, wall: WHITE, glass: GLASS, bay: 1.4, sill: 2.4, head: 3.1, reveal: 0.2, ledge: { depth: 0.3, thick: 0.3, at: 0, surface: WHITE }, endPier: 3 };

const PLAIN: FacadeRecipe = { kind: 'blank', wall: WHITE, glass: GLASS, bay: 3, sill: 1, head: 2, reveal: 0 };

export default defineBuilding({
  id: 'central-lt3-lt4',
  replaces: ['w140087835', 'w140087837'],
  replacesRoads: ['w1590592599'],
  sources: [
    'OSM outlines w140087835 and w140087837; footway w766244972 through the west edge of LT4 to the back wall of LT3; steps w1590592599 along their shared wall; footway w1211577606 through the south wing of LT3 to the covered bridge w1211577605',
    'commons.wikimedia.org NUS Lecture Theatre 3 20240315, ZKang123, CC BY-SA 4.0: green chairs and carpet, blue panels in timber frames, door in the back corner, steep rake',
    'survey ground: 50 m at the back door, 45.5 m at the covered bridge',
  ],
  guesses: [
    'outside walls: only seen behind the Chinese Library in chinese-lib-01',
    'width and ceiling of the covered way under LT4',
    'which corner of LT3 has the open door, its row count, and the shut stage doors',
    'LT4 has two photos of the inside but no mapped or pictured way in, so it is shut',
  ],
  grades: [
    hallBed(LT3),
    { ring: E.rect(NORTH - 2.5, -8, 9.5, -0.6), y: TOP - 0.15, falloff: 2 },
    { ring: E.rect(9.5, -8, 21.4, 0.8), y: (x, z) => TOP - 0.4 - ((TOP - DOWN) * Math.max(0, Math.min(1, (E.inv([x, z])[0] - 9.5) / 10.5))), falloff: 1 },
    { ring: E.rect(19.5, -3.5, 25, 12), y: DOWN - 0.12, falloff: 1.5 },
  ],
  build(b: Builder, site: Site) {
    hall(b, site, LT3);
    southWing(b, site);
    lt4(b, site);
    // The steps: under LT4 first, then between the two buildings.
    b.stairs(E.at(20.5, -1.7), E.at(9.8, -1.7), 2.8, DOWN, TOP, PAVE);
    b.floor(E.rect(20.5, -3.4, 24.4, 0.1), DOWN);
    b.prism(E.rect(20.5, -3.4, 24.4, 0.1), DOWN - 0.15, DOWN, PAVE, { reach: 'mid', collide: false });
    b.railing([E.at(15.6, -3.3), E.at(24.4, -3.3)], TOP - 2.3, 1.05, STEEL);
  },
});

/** The wing the way passes through, open under its upper floors. */
function southWing(b: Builder, site: Site) {
  const ring: P2[] = clean([E.at(19.3, 0), [-336.2, -94.2], [-344.7, -97], E.at(19.3, 8.8)]),
    [u0, u1] = [20.1, 23.9],
    y1 = DOWN + 3;
  const low = Math.min(...ring.map(([x, z]) => site.ground(x, z))) - 1.5;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % 4]!,
      us = [E.inv(p)[0], E.inv(q)[0]],
      along = Math.abs(us[1]! - us[0]!);
    if (along < 5) return bays(b, p, q, low, 1, y1 - low, y1, PLAIN);
    const from = us[0]! < us[1]! ? u0 - us[0]! : us[0]! - u1;
    partition(b, p, q, low, y1, WHITE, { shift: -1, gaps: [{ from, to: from + u1 - u0 }] });
  });
  b.storeys(ring, { y0: y1, floors: 3, floorH: 3.1, parapet: 0.4 }, RIDGE);
  b.roof(ring, y1 + 9.3, 0.4, surf('membrane', '#9b9d9c'), WHITE);
  room(b, E.rect(u0, 0.05, u1, 8.7), { y0: DOWN, y1: y1 - 0.05, floor: PAVE, wall: WHITE, ceiling: WHITE, gaps: { 0: 'open', 2: 'open' } });
  lamps(b, [E.at(22, 2.5), E.at(22, 6)], y1 - 0.05, 0.4, 0.4, E.yaw);
}

function lt4(b: Builder, site: Site) {
  const outline: P2[] = clean([[-328.1, -104.1], [-332.5, -106], [-324.1, -132.3], [-308.1, -126.6], [-310.9, -118.9], [-307.3, -117.6], [-313.6, -99.2], [-315.1, -99.7], [-320.3, -84.3], [-333.4, -88.9]]),
    y1 = TOP + 2.8,
    base = Math.min(...outline.map(([x, z]) => site.ground(x, z))) - 1.5;
  // Everything but the way, solid from the ground; the whole outline from the ceiling of the way up.
  const body = clean([[-328.1, -104.1], E.at(SOUTH, WAY), E.at(NORTH, WAY), ...outline.filter((p) => p[0] > -319 && p[1] < -90), [-320.3, -84.3], [-333.4, -88.9]]);
  body.forEach((p, i) => bays(b, p, body[(i + 1) % body.length]!, base, 1, y1 - base, y1, PLAIN));
  b.storeys(outline, { y0: y1, floors: 3, floorH: 3.1, parapet: 0.6 }, RIDGE);
  b.roof(outline, y1 + 9.3, 0.6, surf('membrane', '#9b9d9c'), WHITE);
  const way = E.rect(NORTH, WAY, SOUTH, -0.05);
  room(b, E.rect(NORTH, WAY, 9.8, -0.05), { y0: TOP, y1, floor: PAVE, wall: WHITE, ceiling: WHITE, gaps: { 0: 'open', 1: 'open', 2: 'open', 3: 'open' } });
  partition(b, way[0]!, way[1]!, TOP - 3, y1, WHITE, { shift: 0, gaps: [] });
  room(b, E.rect(9.8, -3.3, SOUTH, -0.05), { y0: DOWN - 2, y1, floor: PAVE, wall: WHITE, ceiling: WHITE, gaps: { 0: 'open', 1: 'open', 2: 'open', 3: 'open' } });
  partition(b, E.at(9.8, WAY), E.at(9.8, -3.3), TOP - 3, y1, WHITE);
  partition(b, E.at(9.8, -3.3), E.at(SOUTH, -3.3), DOWN - 1, y1, WHITE);
  b.railing([E.at(NORTH, -0.15), E.at(-0.9, -0.15)], TOP, 1.05, STEEL);
  for (const u of [-11.8, -4.5, 2.8]) {
    const [x, z] = E.at(u, WAY + 0.35);
    b.box([x, TOP, z], [0.5, y1 - TOP, 0.5], WHITE, { yaw: E.yaw, reach: 'mid', collide: true });
  }
  lamps(b, [-9, -5, -1, 3, 7].map((u) => E.at(u, -2.7)), y1, 0.4, 0.4, E.yaw);
}
