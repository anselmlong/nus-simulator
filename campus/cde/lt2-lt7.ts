import { defineBuilding, surf } from '../../bake/builder.ts';
import { hall, hallBed, type HallSpec } from '../rooms/halls.ts';

/** LT2 and LT7, hollow behind blank walls like those of LT6 beside them. */
const GREY = surf('render', '#8f9396'),
  WHITE = surf('render', '#dcddd9');
const LT2: HallSpec = {
  outline: [[-550.5, -313.1], [-542.3, -295.8], [-558.3, -288.3], [-566.4, -305.3], [-563.2, -306.8], [-565.9, -312.6], [-556.6, -317], [-554, -311.4]],
  back: 1,
  stage: 5,
  doors: [{ at: [-552.7, -290.9], width: 1.9 }],
  yBack: 46.95,
  yFront: 44.1,
  ceil: 50.6,
  top: 51.8,
  wall: GREY,
  cap: WHITE,
  behind: 2.2,
  apron: 7.4,
  aisles: [-4.6, 4.6],
  look: { seats: ['#d09a2a', '#d09a2a', '#3a3c40'], carpet: '#a8903a', wall: '#3b3a38', walls: ['#dcc04a', '#e9dca0', '#e4d284'], front: '#e8e8e4', ceiling: '#d3cebf', baffles: '#ece7d8', desk: '#d6b03a' },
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
  wall: GREY,
  cap: WHITE,
  behind: 3.2,
  apron: 7,
  aisles: [-5.5, 0, 5.5],
  look: { seats: ['#b0403a', '#6d7a7c'], carpet: '#9a5250', wall: '#d2a19e', walls: ['#c04a42', '#b0403a', '#c85a50'], front: '#ecebe6', ceiling: '#dccbc8', desk: '#8f3f38' },
};
export default defineBuilding({
  id: 'cde-lt2-lt7',
  replaces: ['w139974364', 'w139972031'],
  sources: [
    'OSM outlines w139974364 and w139972031; footway w1284914284 ends inside the south wall of LT2; footway w1284914286 enters LT7 at its south-east corner',
    'commons.wikimedia.org NUS Lecture Theatre 2 20240409 (3 photos) and NUS Lecture Theatre 7 20240319 (4 photos), ZKang123, CC BY-SA 4.0: colours, panels, ceiling, screen, chairs, aisles, doors in the back wall',
    'survey ground: both sites fall from the door to the stage end',
  ],
  guesses: ['outside walls, drawn after LT6: no photo of the outside of LT2 or LT7', 'row count and the drop from the back row to the stage', 'which way LT7 faces, from its outline and the slope', 'the stage doors are left shut'],
  // The doorstep of LT7 lies on a cross slope.
  grades: [hallBed(LT2), { ring: [[-590.2, -372.6], [-584.4, -375.4], [-583, -372.4], [-588.8, -369.6]], y: 40.3, falloff: 4 }, hallBed(LT7)],
  build(b, site) {
    hall(b, site, LT2);
    hall(b, site, LT7);
  },
});
