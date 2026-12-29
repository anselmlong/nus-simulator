import { clean, defineBuilding, surf, type Builder, type P2 } from '../../bake/builder.ts';
import { Frame } from '../central/kit.ts';
import { lamps, room } from '../rooms/kit.ts';

import { hall, hallBed, type HallSpec } from '../rooms/halls.ts';

/** LT8, LT9 and LT10, hollow behind the pale windowless walls of the group. */
const DARK = surf('render', '#44464c'),
  TILE = surf('concrete', '#d4d7d8'),
  CAP = surf('metal', '#7e848a');
const LT8: HallSpec = {
  outline: [[-475.2, 265.1], [-481.2, 283.2], [-491.6, 288.1], [-509.9, 280.9], [-504.6, 267.1], [-489, 259.3]],
  back: 4,
  stage: 1,
  doors: [{ at: [-499.55, 264.55], width: 2 }],
  yBack: 35.9,
  yFront: 31.1,
  ceil: 40.2,
  top: 46,
  wall: TILE,
  cap: CAP,
  behind: 2.4,
  apron: 5.5,
  aisles: [-6.5, 1.7, 8],
  look: { seats: ['#454b63'], carpet: '#737d76', wall: '#d8d2c4', walls: ['#2f4a63'], trim: '#bd8147', front: '#bd8147', ceiling: '#d6d4ce', baffles: '#e9e6de', desk: '#c58a4e' },
};
const LT9: HallSpec = {
  outline: [[-475.6, 180.8], [-459.1, 173], [-451.6, 188.5], [-468.1, 196.5]],
  back: 3,
  stage: 1,
  doors: [{ at: [-472.6, 187], width: 1.8 }],
  yBack: 38.6,
  yFront: 36.6,
  ceil: 42.4,
  top: 50,
  wall: TILE,
  cap: CAP,
  // The hill stands against three sides, so the room keeps clear of them.
  thick: [2.6, 2.6, 2.6, 0.5],
  apron: 3.4,
  aisles: [-3.4, 3.4],
  look: { seats: ['#963049', '#963049', '#a59e95'], carpet: '#a8925f', wall: '#8f5069', walls: ['#84405a'], trim: '#c79a55', front: '#c79a55', ceiling: '#d9d6d0', desk: '#b98a4a' },
};
const LT10: HallSpec = {
  outline: [[-500.6, 190.5], [-483.7, 182.7], [-478.6, 195], [-494.6, 202.9]],
  back: 1,
  stage: 3,
  doors: [{ at: [-480.7, 190], width: 1.8 }],
  yBack: 38.6,
  yFront: 35.8,
  ceil: 42.4,
  top: 50,
  wall: TILE,
  cap: CAP,
  apron: 4.2,
  aisles: [-3, 3],
  look: { seats: ['#96343f', '#5d6267'], carpet: '#8f5052', wall: '#c08c4c', walls: ['#d6b8a6'], front: '#a9525e', trim: '#b98246', ceiling: '#d4d0c8', baffles: '#ebe7de', desk: '#c9955a' },
};
/** The link between LT9 and LT10: u south along the wall of LT9, v west to LT10. */
const LINK = new Frame((Math.atan2(15.7, 7.5) * 180) / Math.PI, [-475.6, 180.8]);
const HALLWAY = 38.6;
/** Upper floors over an open corridor with the back doors of both halls on it. */
function link(b: Builder) {
  const ring: P2[] = clean([[-484.1, 172.8], [-480.2, 170.9], [-475.6, 180.8], [-469.8, 193.1], [-474.9, 195.5], [-475.8, 193.6], [-478.6, 195], [-482.8, 185], [-479.1, 183.3]]),
    y1 = HALLWAY + 3;
  b.storeys(ring, { y0: y1, floors: 3, floorH: 3.4, parapet: 0.6 }, { kind: 'ribbon', wall: DARK, glass: surf('glass', '#283138'), bay: 2.6, sill: 1, head: 2.75, reveal: 0.35, ledge: { depth: 0.4, thick: 0.16, at: 0, surface: surf('render', '#e2e4e0') } });
  b.roof(ring, y1 + 10.2, 0.6, surf('membrane', '#9b9d9c'), DARK);
  const paint = { y0: HALLWAY, y1: y1 - 0.02, floor: surf('paver', '#a9a59c'), wall: surf('render', '#d9dad6'), ceiling: surf('render', '#e2e4e0') };
  // Narrow by AS1, wider between the halls; it runs out south to the service road.
  room(b, LINK.rect(-10.7, 0.15, 0.7, 4), { ...paint, gaps: { 1: 'open' } });
  const wide = LINK.ring([[0.7, 0.02], [13.5, 0.02], [13.5, 5.6], [11.5, 5.6], [11.5, 8.3], [0.7, 8.3], [0.7, 4]]);
  room(b, wide, { ...paint, gaps: { 0: [{ from: 5.3, to: 7.1, head: 2.15 }], 1: 'open', 2: 'open', 4: [{ from: 4.5, to: 6.3, head: 2.15 }], 6: 'open' } });
  lamps(b, LINK.ring([[-8, 2], [-3, 2], [3, 2], [3, 6], [8, 2], [8, 6]]), y1 - 0.02, 0.3, 1.2, LINK.yaw);
}

export default defineBuilding({
  id: 'fass-lt8-lt10',
  replaces: ['w142080063', 'w142078782', 'w142078783', 'w142079009'],
  sources: [
    'OSM outlines w142080063, w142078782, w142078783; footway w1284673668 ends inside the north wall of LT8, corridor w1284612805 at the west wall of LT9, footway w1284612804 at the east wall of LT10',
    '.audit/dossiers/fass/lt8-01.jpg (2008), lt9-01.jpg and lt10-01.jpg (2024), Commons CC BY-SA: chairs, wall panels, timber, ceilings, screens; lt9-01 shows the back door open to daylight',
    'survey ground: LT8 and LT10 fall away from the door',
  ],
  guesses: ['the level of the corridor between LT9 and LT10 and the slope up to the service road', 'outside walls: no photo of the outside of LT8, LT9 or LT10; tile and height follow LT13', 'row count and the drop from the back row to the stage', 'LT9 faces away from its mapped door and is cut into the slope', 'the inside width of LT9'],
  grades: [
    hallBed(LT8),
    // No wider than the walls: the hill outside must stay.
    { ...hallBed(LT9), ring: [[-475, 181.2], [-459.6, 173.9], [-452.6, 188.2], [-467.6, 195.6]], falloff: 0.5 },
    hallBed(LT10),
    // The corridor between LT9 and LT10, and the slope up from it to the service road.
    { ring: LINK.rect(-13, -0.2, 19, 8.6), y: (x, z) => 38.45 + 0.7 * Math.max(0, Math.min(1, (LINK.inv([x, z])[0] - 12.5) / 5)), falloff: 1 },
  ],
  build(b, site) {
    for (const h of [LT8, LT9, LT10]) hall(b, site, h);
    link(b);
  },
});
