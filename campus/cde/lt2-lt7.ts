import { clean, defineBuilding, offset, surf } from '../../bake/builder.ts';
import { hall, hallBed, type HallSpec } from '../rooms/halls.ts';
import { faces } from './kit.ts';

/** LT2 and LT7: plain grey stained base with overhanging ribbed white upper crown after LT6 (no outside photo exists); exact 2024 interiors. */
const BASE_GREY = surf('render', '#6e6f70'),
  WHITE_RIB = surf('render', '#e9ebee'),
  RIB = surf('metal', '#5c6064');

const LT2: HallSpec = {
  outline: [[-550.5, -313.1], [-542.3, -295.8], [-558.3, -288.3], [-566.4, -305.3], [-563.2, -306.8], [-565.9, -312.6], [-556.6, -317], [-554, -311.4]],
  back: 1,
  stage: 5,
  doors: [{ at: [-552.7, -290.9], width: 1.9 }],
  yBack: 46.95,
  yFront: 44.1,
  ceil: 50.6,
  top: 51.8,
  wall: BASE_GREY,
  cap: WHITE_RIB,
  behind: 2.2,
  apron: 7.4,
  aisles: [-4.6, 4.6],
  // 2024 LT2 interior (engineering-lecture-theatres/03, 04): mustard & charcoal alternating seats, folded mustard walls, black slat stage flanks, white wave ceiling
  look: {
    seats: ['#c79a1e', '#c79a1e', '#35363b'],
    carpet: '#b39030',
    wall: '#2f3033',
    walls: ['#c79a1e', '#dfb844', '#b88d1c'],
    front: '#ecebe6',
    ceiling: '#e6e4de',
    baffles: '#f2f0ea',
    desk: '#c79a1e',
  },
};

const LT7: HallSpec = {
  outline: [[-606.6, -393.4], [-604.9, -398], [-594.8, -403.4], [-585.3, -399.7], [-577.1, -396.5], [-585.2, -374.3], [-589.5, -372.2], [-611, -380.4]],
  back: 5,
  stage: 1,
  doors: [{ at: [-587.3, -373.3], width: 2.2 }],
  yBack: 40.35,
  yFront: 37.75,
  ceil: 44.4,
  top: 45.8,
  wall: BASE_GREY,
  cap: WHITE_RIB,
  behind: 3.2,
  apron: 7,
  aisles: [-5.5, 0, 5.5],
  // 2024 LT7 interior (engineering-lecture-theatres/08–11): two-tone red/coral side walls, red & grey-green alternating seats, pink-white ceiling, red patchwork carpet
  look: {
    seats: ['#b4312f', '#6b7b75'],
    carpet: '#9a4644',
    wall: '#a5262b',
    walls: ['#a5262b', '#b4312f', '#d9604f'],
    front: '#efeeea',
    ceiling: '#e3d3d0',
    desk: '#c79c68',
  },
};

export default defineBuilding({
  id: 'cde-lt2-lt7',
  replaces: ['w139974364', 'w139972031'],
  sources: [
    'OSM outlines w139974364 and w139972031; footway w1284914284 enters LT2; footway w1284914286 enters LT7',
    'realism refs engineering-lecture-theatres/03, 04 (Wikimedia Commons, ZKang123, CC BY-SA 4.0, April 2024): LT2 mustard yellow folded wall panels, alternating mustard/charcoal seats, black slat stage flanks, stepped white ceiling',
    'realism refs engineering-lecture-theatres/08–11 (Wikimedia Commons, ZKang123, CC BY-SA 4.0, March 2024): LT7 two-tone red/coral walls, red & grey-green seats, pink-white domed ceiling, red/beige patchwork carpet',
    'realism refs e4-e5-lt6/03: LT6 exterior used as safe template (dark grey stained base + white ribbed overhanging crown)',
  ],
  guesses: [
    'outside facades of LT2 and LT7 (no exterior photo exists; drawn plainly after LT6 with dark grey base and white ribbed overhanging crown)',
    'exact row count and drop from back row to stage',
    'LT7 orientation inferred from its outline and ground slope',
    'stage exit doors left shut',
  ],
  grades: [hallBed(LT2), { ring: [[-590.2, -372.6], [-584.4, -375.4], [-583, -372.4], [-588.8, -369.6]], y: 40.3, falloff: 4 }, hallBed(LT7)],
  build(b, site) {
    for (const spec of [LT2, LT7]) {
      hall(b, site, spec);
      // Add subtle LT6-style vertical metal ribs around the overhanging white crown
      const capRing = offset(clean(spec.outline), 0.32);
      for (const f of faces(capRing)) {
        for (let u = 0.6; u < f.len - 0.3; u += 1.4) {
          f.bar(b, u - 0.04, u + 0.04, spec.top, spec.top + 0.9, 0, 0.08, RIB, 'mid');
        }
      }
    }
  },
});
