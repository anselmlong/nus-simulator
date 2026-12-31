import { clean, defineBuilding, dist2, surf, type Builder, type P2 } from '../../bake/builder.ts';
import { Frame } from '../central/kit.ts';
import { lamps, room } from '../rooms/kit.ts';
import { hall, hallBed, type HallSpec } from '../rooms/halls.ts';
import { PAL, wallBox } from './kit.ts';

/**
 * LT8, LT9 and LT10, hollow behind low blind auditorium boxes, plus the repainted
 * white-and-slate-blue link corridor between LT9 and LT10.
 *
 * Updated from 2023–2024 photos:
 * - as5/04.jpg (2023): LT8 south foot has dark grey-brown brick panels (#6D6462) between
 *   bold slate-blue horizontal slab bands (#4C5468), tall narrow windows in twos, grey
 *   double service doors, and a white breeze-block ventilation screen.
 * - fass-lecture-theatres/01.jpg, 02.jpg (2024) & BRIEF.md: LT9 & LT10 are low 6–7 m plain
 *   blind boxes (lowering parapet top from 50 m down to 44.6 m); updated interior palettes
 *   (LT9 wine-red/grey seats, maroon fabric walls, honey timber posts, beige carpet; LT10
 *   wine-red/grey seats, pinkish-tan fabric walls, honey timber lower wall & desk, red-brown carpet).
 */
const WHITE = surf('render', '#e4e6ea');
const SLATE = surf('render', '#4c5468');
const TILE = surf('concrete', '#d8dad6');
const CAP = surf('metal', '#5e646c');
const BRICK_LT8 = surf('brick', '#6d6462');
const DOOR_GREY = surf('metal', '#9aa0a6');
const GLASS_DARK = surf('glass', '#283138');

const LT8: HallSpec = {
  outline: [
    [-475.2, 265.1],
    [-481.2, 283.2],
    [-491.6, 288.1],
    [-509.9, 280.9],
    [-504.6, 267.1],
    [-489, 259.3],
  ],
  back: 4,
  stage: 1,
  doors: [{ at: [-499.55, 264.55], width: 2 }],
  yBack: 35.9,
  yFront: 31.1,
  ceil: 40.2,
  top: 42.6,
  wall: BRICK_LT8,
  cap: SLATE,
  behind: 2.4,
  apron: 5.5,
  aisles: [-6.5, 1.7, 8],
  look: {
    seats: ['#3a3e48'],
    carpet: '#737d76',
    wall: '#d8d2c4',
    walls: ['#2f4a63'],
    trim: '#b27a35',
    front: '#b27a35',
    ceiling: '#d6d4ce',
    baffles: '#e9e6de',
    desk: '#b27a35',
  },
};

const LT9: HallSpec = {
  outline: [
    [-475.6, 180.8],
    [-459.1, 173],
    [-451.6, 188.5],
    [-468.1, 196.5],
  ],
  back: 3,
  stage: 1,
  doors: [{ at: [-472.6, 187], width: 1.8 }],
  yBack: 38.6,
  yFront: 36.6,
  ceil: 42.4,
  top: 44.6,
  wall: TILE,
  cap: CAP,
  // The hill stands against three sides, so the room keeps clear of them.
  thick: [2.6, 2.6, 2.6, 0.5],
  apron: 3.4,
  aisles: [-3.4, 3.4],
  look: {
    seats: ['#7c2333', '#7c2333', '#8b8a86'],
    carpet: '#a08a66',
    wall: '#5e2a3a',
    walls: ['#5e2a3a'],
    trim: '#b27a35',
    front: '#b27a35',
    ceiling: '#dad8d2',
    desk: '#b27a35',
  },
};

const LT10: HallSpec = {
  outline: [
    [-500.6, 190.5],
    [-483.7, 182.7],
    [-478.6, 195],
    [-494.6, 202.9],
  ],
  back: 1,
  stage: 3,
  doors: [{ at: [-480.7, 190], width: 1.8 }],
  yBack: 38.6,
  yFront: 35.8,
  ceil: 42.4,
  top: 44.6,
  wall: TILE,
  cap: CAP,
  apron: 4.2,
  aisles: [-3, 3],
  look: {
    seats: ['#7c2333', '#8b8a86'],
    carpet: '#7c3e40',
    wall: '#b27a35',
    walls: ['#a98a80'],
    trim: '#b27a35',
    front: '#7c2333',
    ceiling: '#d8d4cc',
    baffles: '#ebe7de',
    desk: '#b27a35',
  },
};

/** The link between LT9 and LT10: u south along the wall of LT9, v west to LT10. */
const LINK = new Frame((Math.atan2(15.7, 7.5) * 180) / Math.PI, [-475.6, 180.8]);
const HALLWAY = 38.6;

/** Upper floors over an open corridor with the back doors of both halls on it. */
function link(b: Builder) {
  const ring: P2[] = clean([
    [-484.1, 172.8],
    [-480.2, 170.9],
    [-475.6, 180.8],
    [-469.8, 193.1],
    [-474.9, 195.5],
    [-475.8, 193.6],
    [-478.6, 195],
    [-482.8, 185],
    [-479.1, 183.3],
  ]);
  const y1 = HALLWAY + 3;
  // Repainted FASS white concrete with slate-blue horizontal slab bands matching AS1/AS4
  b.storeys(
    ring,
    { y0: y1, floors: 3, floorH: 3.4, parapet: 0.6 },
    {
      kind: 'ribbon',
      wall: WHITE,
      glass: GLASS_DARK,
      spandrel: WHITE,
      bay: 2.6,
      sill: 1,
      head: 2.7,
      reveal: 0.35,
      ledge: { depth: 0.4, thick: 0.55, at: 0, surface: SLATE },
      mullion: { width: 0.06, depth: 0.08, surface: PAL.metalDark },
    },
  );
  b.roof(ring, y1 + 10.2, 0.6, surf('membrane', '#9b9d9c'), SLATE);
  const paint = {
    y0: HALLWAY,
    y1: y1 - 0.02,
    floor: surf('paver', '#a9a59c'),
    wall: surf('render', '#d9dad6'),
    ceiling: surf('render', '#e2e4e0'),
  };
  // Narrow by AS1, wider between the halls; it runs out south to the service road.
  room(b, LINK.rect(-10.7, 0.15, 0.7, 4), { ...paint, gaps: { 1: 'open' } });
  const wide = LINK.ring([
    [0.7, 0.02],
    [13.5, 0.02],
    [13.5, 5.6],
    [11.5, 5.6],
    [11.5, 8.3],
    [0.7, 8.3],
    [0.7, 4],
  ]);
  room(b, wide, {
    ...paint,
    gaps: { 0: [{ from: 5.3, to: 7.1, head: 2.15 }], 1: 'open', 2: 'open', 4: [{ from: 4.5, to: 6.3, head: 2.15 }], 6: 'open' },
  });
  lamps(b, LINK.ring([[-8, 2], [-3, 2], [3, 2], [3, 6], [8, 2], [8, 6]]), y1 - 0.02, 0.3, 1.2, LINK.yaw);
}

/** Add 2023 as5/04.jpg south-foot facade articulation to LT8: slate-blue bands, paired narrow windows, grey double doors & breeze-block screen. */
function lt8SouthDetails(b: Builder, site: { ground(x: number, z: number): number }) {
  const edges: [P2, P2][] = [
    [
      [-481.2, 283.2],
      [-491.6, 288.1],
    ],
    [
      [-491.6, 288.1],
      [-509.9, 280.9],
    ],
  ];
  for (const [a, c] of edges) {
    const L = dist2(a, c);
    const gMid = site.ground((a[0] + c[0]) / 2, (a[1] + c[1]) / 2);
    // Bold slate-blue horizontal slab bands (0.8 m high) at L1 ceiling and upper floor (as5/04.jpg)
    const yBand1 = Math.max(gMid + 3.2, 33.4);
    const yBand2 = yBand1 + 3.8;
    wallBox(b, a, c, 0, L, yBand1, yBand1 + 0.75, 0.02, 0.38, SLATE, 'far', false);
    wallBox(b, a, c, 0, L, yBand2, yBand2 + 0.75, 0.02, 0.38, SLATE, 'far', false);
    // Tall narrow paired dark-framed windows above the lower slate band (as5/04.jpg)
    for (let u = 2.0; u < L - 3.0; u += 5.4) {
      for (const du of [0, 1.15]) {
        wallBox(b, a, c, u + du, u + du + 0.92, yBand1 + 0.85, yBand2 - 0.15, 0.01, 0.08, GLASS_DARK, 'mid', false);
        wallBox(b, a, c, u + du - 0.06, u + du + 0.98, yBand1 + 0.8, yBand2 - 0.1, 0.0, 0.06, PAL.metalDark, 'near', false);
      }
    }
    // Ground-level grey double service doors & white breeze-block ventilation screen (as5/04.jpg)
    if (L > 14) {
      for (const u of [2.5, 6.2]) {
        wallBox(b, a, c, u, u + 2.4, gMid - 0.1, gMid + 2.45, 0.01, 0.12, DOOR_GREY, 'near', false);
      }
      wallBox(b, a, c, 10.2, 13.0, gMid, yBand1, 0.01, 0.12, WHITE, 'near', false);
      for (let ry = gMid + 0.35; ry < yBand1 - 0.2; ry += 0.32) {
        wallBox(b, a, c, 10.35, 12.85, ry, ry + 0.12, 0.08, 0.15, PAL.louvreDark, 'near', false);
      }
    }
  }
}

export default defineBuilding({
  id: 'fass-lt8-lt10',
  replaces: ['w142080063', 'w142078782', 'w142078783', 'w142079009'],
  sources: [
    'OSM outlines w142080063 (LT8), w142078782 (LT9), w142078783 (LT10), w142079009 (link); footway w1284673668 ends inside the north wall of LT8, corridor w1284612805 at the west wall of LT9, footway w1284612804 at the east wall of LT10',
    '.audit/realism/refs/as5/04.jpg (2023): LT8 south foot dark grey-brown brick panels (#6D6462), slate-blue slab bands (#4C5468), paired tall narrow windows, grey double doors, white breeze-block panel',
    '.audit/realism/refs/as5/07.jpg (2008): LT8 interior honey timber front, green-grey carpet, dark seats',
    '.audit/realism/refs/fass-lecture-theatres/01.jpg, 02.jpg (2024): LT9 & LT10 interiors (wine-red & grey seats, maroon/pinkish-tan fabric side panels, honey timber posts & desks, carpet)',
    '.audit/realism/refs/fass-lecture-theatres/BRIEF.md: FASS lecture theatres are low ~6-7 m blind boxes rather than 13 m 3-storey blocks',
  ],
  guesses: [
    'the level of the corridor between LT9 and LT10 and the slope up to the service road',
    'outside walls of LT9 and LT10: no exterior photo found; treated as low ~6 m plain off-white blind boxes matching LT11/LT12',
    'LT9/LT10 link upper facade repainted to the 2023 FASS white + slate-blue band scheme matching AS1/AS4',
    'row count and exact drop from back row to stage; inside width of LT9; LT8 interior today (only 2008 photo)',
  ],
  grades: [
    hallBed(LT8),
    // No wider than the walls: the hill outside must stay.
    { ...hallBed(LT9), ring: [[-475, 181.2], [-459.6, 173.9], [-452.6, 188.2], [-467.6, 195.6]], falloff: 0.5 },
    hallBed(LT10),
    // The corridor between LT9 and LT10, and the slope up from it to the service road.
    {
      ring: LINK.rect(-13, -0.2, 19, 8.6),
      y: (x, z) => 38.45 + 0.7 * Math.max(0, Math.min(1, (LINK.inv([x, z])[0] - 12.5) / 5)),
      falloff: 1,
    },
  ],
  build(b, site) {
    for (const h of [LT8, LT9, LT10]) hall(b, site, h);
    lt8SouthDetails(b, site);
    link(b);
  },
});
