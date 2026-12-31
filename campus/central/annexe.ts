import { clean, defineBuilding, surf, type FacadeRecipe, type P2, type P3 } from '../../bake/builder.ts';
import { Draft, wall } from './kit.ts';
import { DARK, FRAME, L1, LIB, RAIL } from './library-plan.ts';

/**
 * Central Library Annexe / CDTL (w140087398).
 *
 * Calibrated against realism refs central-library-annexe/01.jpg & 04.jpg (March 2023):
 * - Drops down the Kent Ridge slope from Kent Ridge Road (L7 CDTL entry) to Central Library (L1),
 *   so ONLY one storey + the signature deep curved boat-hull concrete eave (~1.25 m thick,
 *   oversailing ~1.55 m all round) rise above the hill road.
 * - Top road-level storey in off-white render (#D5D3CC) with a recessed strip of dark square-paned
 *   windows and a ~2 m blank end pier at the corner.
 * - Road-level NE entrance (04.jpg): thin crisp white cantilevered canopy (#E3E3DE) with an upturned
 *   curved wing-tip on round grey columns, slate-grey stone landing (#6E7377), 3 low walkable steps
 *   & ramp with steel railings, low kerb planter box, and freestanding orange-topped cream directory
 *   sign (`CGLA L1 - L5` / `CDTL L5 - L7` / `Centre for Development of Teaching and Learning`).
 */
const PLAN: P2[] = [
  [-302.5, 30],
  [-271.3, 30.6],
  [-271.5, 43.9],
  [-268, 43.9],
  [-268.9, 92.3],
  [-303.7, 91.7],
];

// 7 storeys counting down from road level (CDTL L5-L7 + CGLA L1-L5) to L1 = 33.5 m.
const FLOOR = 3.58;
const Y0 = L1;
const FLOORS = 7;
const TOP = Y0 + FLOORS * FLOOR; // 58.56 m (~4.0 m above north road level)

const RENDER = surf('render', '#d5d3cc');
const EAVE_SOFFIT = surf('concrete', '#8c8a84');
const BASE = surf('render', '#b8b6b0');
const DECK = surf('membrane', '#aeb0ac');
const WINDOW = surf('glass', '#2b3036');
const STONE_LANDING = surf('paver', '#6e7377');
const CANOPY_WHITE = surf('render', '#e3e3de');
const COL_GREY = surf('concrete', '#8a8d8f');
const SIGN_ORANGE = surf('paint', '#e57a1f');
const SIGN_CREAM = surf('render', '#e8e2cf');
const SIGN_DARK = surf('sign', '#2a2e33');
const PLANTER_BRICK = surf('brick', '#8c6050');
const FOLIAGE = surf('hedge', '#446838');

const BANDS: FacadeRecipe = {
  kind: 'ribbon',
  wall: RENDER,
  glass: WINDOW,
  bay: 1.95,
  sill: 1.15,
  head: 2.95,
  reveal: 0.48,
  mullion: { width: 0.07, depth: 0.08, surface: FRAME },
  ledge: { depth: 0.42, thick: 0.32, at: 0, surface: RENDER },
  endPier: 2.0, // ~2 m blank end bay at corner (04.jpg)
};

export default defineBuilding({
  id: 'central-library-annexe',
  replaces: ['w140087398'],
  replacesRoads: ['w1166292704'],
  sources: [
    'realism refs central-library-annexe/01.jpg, 04.jpg (KartaView March 2023): deep ~1.25 m concrete eave with softly curved boat-hull underside oversailing ~1.55 m all round; single floor above hill road with dark square-paned window strip & 2 m blank end bay; road-level NE entrance with upturned curved white canopy on round grey columns, slate stone landing, low steps & steel rails, kerb planter box, freestanding orange-topped cream sign (`CGLA L1 - L5`, `CDTL L5 - L7`, `Centre for Development of Teaching and Learning`)',
    'dossiers/central/clb-01.jpg: white building with dark window bands dropping down behind Central Library',
    'OSM w140087398 footprint & w1166292704 entrance drive off Kent Ridge Road',
  ],
  guesses: [
    'south, west and library-side lower faces repeat the white render & dark horizontal window band rhythm',
    'exact lower storey count (7 levels inferred from CGLA L1-L5 / CDTL L5-L7 sign)',
    'rooftop plant enclosure layout behind the overhanging concrete eave',
  ],
  build(b, site) {
    const d = new Draft(b, LIB);
    const ring = clean(LIB.ring(PLAN));

    // --- 1. Sloped lower base plinth + 7 storeys dropping from Kent Ridge Road down to L1 ---
    b.prism(ring, 26.5, Y0, BASE);
    ring.forEach((p, i) => wall(b, p, ring[(i + 1) % ring.length]!, Y0, FLOORS, FLOOR, TOP + 0.1, BANDS));

    // --- 2. Signature Deep Concrete Eave (~1.25 m thick) with Curved Boat-Hull Underside (01.jpg, 04.jpg) ---
    // Swept cleanly around the full footprint oversailing +1.55 m (collide: false!)
    b.sweep(
      ring,
      [
        [-0.05, TOP - 0.08],
        [0.52, TOP + 0.04],
        [1.08, TOP + 0.28],
        [1.46, TOP + 0.68],
        [1.58, TOP + 1.08],
        [1.5, TOP + 1.28],
        [-0.05, TOP + 1.28],
      ],
      [EAVE_SOFFIT, EAVE_SOFFIT, EAVE_SOFFIT, RENDER, RENDER, DECK],
      'always',
    );
    b.roof(ring, TOP + 1.25, 0.2, DECK, RENDER);

    // Compact recessed rooftop plant units (not prominent from the hill road)
    d.box(-296, 60, -288, 68, TOP + 1.2, TOP + 3.6, RENDER, { reach: 'far' });
    d.box(-280, 74, -274.5, 81, TOP + 1.2, TOP + 2.8, surf('louvre', '#b7bab8'), { reach: 'far' });

    // --- 3. Road-Level NE Entrance (CDTL / Annexe, 04.jpg) ---
    // Sited along the north road edge u = -290..-273, v = 25.5..30.5 (clear of road w863022706!)
    const entryMidW = LIB.at(-281.5, 27.0);
    const yRoad = Math.min(site.ground(entryMidW[0], entryMidW[1]), TOP - 4.15);
    const yLand = yRoad + 0.45; // raised slate-stone landing (3 low steps above footway kerb)

    // Slate-grey stone entrance landing & foundation plinth down to slope
    d.box(-288.5, 26.2, -274.0, 30.8, yRoad - 3.5, yLand, STONE_LANDING, { reach: 'far', collide: true });
    b.floor(LIB.rect(-288.5, 26.2, -274.0, 30.8), yLand);

    // 3 low walkable slate-stone steps climbing from the footway onto the landing (04.jpg)
    b.stairs(LIB.at(-281.0, 25.1), LIB.at(-281.0, 26.2), 4.6, yRoad - 0.02, yLand, STONE_LANDING);

    // Accessible entrance ramp along the east side of the landing + steel tubular railings
    d.box(-277.8, 25.2, -274.0, 26.2, yRoad - 1.5, yRoad + 0.22, STONE_LANDING, { reach: 'mid', collide: true });
    d.rail(
      [
        [-288.3, 26.3],
        [-283.4, 26.3],
      ],
      yLand,
      0.95,
      RAIL,
    );
    d.rail(
      [
        [-278.5, 26.3],
        [-274.2, 26.3],
      ],
      yLand,
      0.95,
      RAIL,
    );
    // Recessed dark glass entrance doors at the back of the landing
    d.bit(-285.5, 30.15, -277.5, 30.45, yLand, yLand + 2.75, DARK, 'mid');

    // Thin white cantilevered entrance canopy with UPTURNED CURVED WING-TIP (04.jpg, collide: false!)
    // Cross-section runs from wall (v = 30.4) out toward road (v = 24.4), curving smoothly upward at the outer lip!
    const uCan0 = -288.2;
    const uCan1 = -274.6;
    const yCan = yLand + 2.85;
    const prof: [number, number][] = [
      [30.4, yCan],
      [27.2, yCan + 0.04],
      [25.6, yCan + 0.16],
      [24.6, yCan + 0.44],
      [24.1, yCan + 0.72],
    ];
    const thick = 0.16;
    for (let i = 0; i < prof.length - 1; i++) {
      const [v0, py0] = prof[i];
      const [v1, py1] = prof[i + 1];
      const p00 = LIB.p3(uCan0, v0, py0);
      const p10 = LIB.p3(uCan1, v0, py0);
      const p11 = LIB.p3(uCan1, v1, py1);
      const p01 = LIB.p3(uCan0, v1, py1);
      const q00 = LIB.p3(uCan0, v0, py0 - thick);
      const q10 = LIB.p3(uCan1, v0, py0 - thick);
      const q11 = LIB.p3(uCan1, v1, py1 - thick);
      const q01 = LIB.p3(uCan0, v1, py1 - thick);
      const dv = v1 - v0;
      const dy = py1 - py0;
      const L = Math.hypot(dv, dy) || 1;
      // Normal pointing up-and-slightly-back as wing curls upward
      const nUp: P3 = [(LIB.v[0] * dy) / L, -dv / L, (LIB.v[1] * dy) / L];
      const nDn: P3 = [-nUp[0], -nUp[1], -nUp[2]];
      b.face([p00, p10, p11, p01], nUp, CANOPY_WHITE, 'far');
      b.face([q00, q01, q11, q10], nDn, EAVE_SOFFIT, 'far');
      b.face([q00, p00, p01, q01], [-LIB.u[0], 0, -LIB.u[1]], CANOPY_WHITE, 'mid');
      b.face([q10, q11, p11, p10], [LIB.u[0], 0, LIB.u[1]], CANOPY_WHITE, 'mid');
    }
    // Round grey concrete columns supporting the entrance canopy (04.jpg)
    for (const uc of [-286.6, -276.4]) {
      const cp = LIB.at(uc, 26.8);
      b.column(cp[0], cp[1], 0.22, yLand - 0.1, yCan - 0.08, COL_GREY, 'mid');
    }

    // Freestanding directory sign board right beside the entrance steps (04.jpg)
    // Orange top header strip, cream panel, dark mixed-case text (`CGLA L1 - L5` / `CDTL L5 - L7`)
    const su = -278.4;
    const sv = 25.9;
    d.box(su - 0.08, sv - 0.65, su + 0.08, sv + 0.65, yLand, yLand + 1.55, SIGN_CREAM, { reach: 'mid', collide: true });
    d.box(su - 0.09, sv - 0.66, su + 0.09, sv + 0.66, yLand + 1.55, yLand + 1.88, SIGN_ORANGE, {
      reach: 'mid',
      collide: false,
    });
    // Text facing east (+u toward camera 04.jpg at (-252, -70)!)
    d.text('CGLA L1 - L5', su + 0.12, sv - 0.52, yLand + 1.28, [0, 1], 0.13, SIGN_DARK, { reach: 'near' });
    d.text('CDTL L5 - L7', su + 0.12, sv - 0.52, yLand + 0.85, [0, 1], 0.13, SIGN_DARK, { reach: 'near' });
    d.text('Centre for Development', su + 0.12, sv - 0.52, yLand + 0.62, [0, 1], 0.085, SIGN_DARK, { reach: 'near' });
    d.text('of Teaching and Learning', su + 0.12, sv - 0.52, yLand + 0.48, [0, 1], 0.085, SIGN_DARK, { reach: 'near' });

    // Low kerb planter box with bromeliad/shrub planting beside the entrance (04.jpg)
    d.box(-289.2, 24.8, -284.2, 25.8, yRoad - 0.5, yRoad + 0.55, PLANTER_BRICK, { reach: 'near', collide: true });
    d.bit(-289.0, 24.95, -284.4, 25.65, yRoad + 0.55, yRoad + 0.95, FOLIAGE, 'near');

    // Dense dark trees screening the west side of the Annexe along Kent Ridge Road (01.jpg, 04.jpg)
    for (const [tu, tv, r, sp] of [
      [-295.0, 25.5, 4.2, 'forest'],
      [-301.0, 27.0, 4.8, 'forest'],
      [-292.0, 24.2, 3.2, 'broadleaf'],
    ] as const) {
      const tp = LIB.at(tu, tv);
      b.trees.push({ x: tp[0], z: tp[1], radius: r, species: sp });
    }
  },
});
