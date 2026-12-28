import {
  clean,
  defineBuilding,
  dist2,
  hash,
  lerp,
  edgeNormal,
  type Builder,
  type P2,
  type P3,
  type Site,
  type Surface,
} from '../../bake/builder.ts';
import { PAL, framePt, frameRect, groundRange, polyFace, polyRing, strut, wallBox, wallText } from './kit.ts';

/**
 * Lee Kong Chian Natural History Museum (LKCNHM, w54619794) and its
 * folded white south-west entrance canopy (w1169280349).
 *
 * Architect: Mok Wei Wei / W Architects (2015). Seven storeys, about 24.5 m above its elevated plaza at y = 12.8 m.
 *
 * The OSM outline is the podium. Satellite imagery (Esri World Imagery z19, read 2026-12-28) shows what stands on it:
 * the white entrance canopy as a strip 9 to 15 m wide down the whole west side, the annexe and planter along the
 * north, and the rock itself only about 52 x 36 m. The height comes from lkcnhm-04 and -05 against that length.
 * Faceted dark charcoal concrete rock with smooth
 * triangular corner facets, sloping plank relief on the short east/west faces,
 * horizontal planks on the long north/south faces, and the signature planted
 * terracotta canyon scoop on the LONG SOUTH FACE ONLY (lkcnhm-08, -12, -16).
 */
const NW: P2 = [-336.1, -585.6];
const NE: P2 = [-265.5, -560.0];
const LU = dist2(NW, NE); // 75.1 m (West -> East)
const U: P2 = [(NE[0] - NW[0]) / LU, (NE[1] - NW[1]) / LU]; // (0.940, 0.341)
const V: P2 = [-U[1], U[0]]; // (-0.341, 0.940) North -> South
const LV = 53.5; // North -> South width

/** The plaza is about 2.3 m over the eye in lkcnhm-16 and 6.4 m over the car park in lkcnhm-04, against a 1.7 m person. */
const PLAZA = 12.8;
/** lkcnhm-16 resected against the canopy corners seen from above: the top edge is level. */
const CANOPY_TOP = 17;
const CARPARK = 6.6;

const pt2 = (u: number, v: number): P2 => framePt(NW, U, V, u, v);
const pt3 = (u: number, v: number, h: number): P3 => {
  const p = pt2(u, v);
  return [p[0], PLAZA + h, p[1]];
};
const dir3 = (du: number, dv: number, dh: number): P3 => [
  U[0] * du + V[0] * dv,
  dh,
  U[1] * du + V[1] * dv,
];
/** Rock corners on the podium, seen from above: NW, NE, SE, SW. The rock is drawn in a 75.1 x 53.5 frame stretched over them. */
const ROCK: readonly P2[] = [
  [11, 12],
  [64, 12],
  [66.4, 51.5],
  [14.3, 43.5],
];
const ROCK_H = 0.74;
const rk2 = (u: number, v: number): P2 => {
  const s = u / 75.1,
    t = v / 53.5,
    at = (i: 0 | 1) => lerp(lerp(ROCK[0][i], ROCK[1][i], s), lerp(ROCK[3][i], ROCK[2][i], s), t);
  return pt2(at(0), at(1));
};
const rk3 = (u: number, v: number, h: number): P3 => {
  const p = rk2(u, v);
  return [p[0], PLAZA + h * ROCK_H, p[1]];
};
const rkRect = (u0: number, u1: number, v0: number, v1: number): P2[] => [rk2(u0, v0), rk2(u1, v0), rk2(u1, v1), rk2(u0, v1)];
const rect = (u0: number, u1: number, v0: number, v1: number): P2[] => frameRect(NW, U, V, u0, u1, v0, v1);

export default defineBuilding({
  id: 'ucc-sports-lkcnhm',
  replaces: ['w54619794', 'w1169280349'],
  sources: [
    'dossiers/ucc-sports/lkcnhm-01..06.jpg: faceted dark rock silhouette, apex near east end, large smooth triangular upper corner facets (NE & NW), lower NE facet, horizontal north window row, 5 east window clusters, white podium slab over open car park, undulating brown board-marked planter wall, grey flat-roofed north annexe',
    'dossiers/ucc-sports/lkcnhm-08.jpg, lkcnhm-12.jpg, lkcnhm-16.jpg, yst-05.jpg: U-shaped planted terracotta canyon scoop on south face only, staggered faceted terracotta planter ledges, folded white SW entrance canopy on two slim columns over broad grey stair, dark ribbed walls, dark slate NUS LKCNHM roadside sign with volcanic rocks',
    'dossiers/ucc-sports/lkcnhm-09.jpg, lkcnhm-11.jpg, lkcnhm-17.jpg: stepped dark concrete plank courses, tall smooth SE base triangle (point up), diagonal south-east window clusters, black vertical-bar plaza railing, hexagonal grey Phylogenetic Garden planters',
    'OSM w54619794 (podium) and w1169280349 (bridge across Conservatory Drive) footprints',
    'Esri World Imagery z19, 2026-12-28: plan of canopy strip, wing wall, rock, scoop, annexe, planters and bridge',
  ],
  guesses: [
    'exact 3D vertex positions of the corner facets and subtle vertical fold along the north face',
    'exact roof deck plan inside the sloping parapet',
    'levels of the bridge across Conservatory Drive (deck taken level with the plaza)',
    'canopy underside north of the fold, and what lies under it beside the stair',
    'rock height and plaza level within about 1.5 m',
  ],
  grades: [
    // Car park deck on north side (around 6.5 m) and smooth approach on south-west (around 7.8 m)
    {
      ring: rect(-6, LU + 10, -24, 4),
      y: CARPARK,
      falloff: 7,
    },
  ],
  paving: [
    rect(-8, LU + 8, -22, 4),
    rect(-1, 17, LV - 12, LV + 5),
  ],
  clearTrees: [
    // Keep north/east/south-west photo sightlines clear; we plant the exact podium & scoop trees below
    rect(-16, LU + 18, -22, LV + 22),
  ],
  build(b, site) {
    const poly = clean(site.def('w54619794').poly);
    const g = groundRange(site, poly);
    const low = Math.min(g.min, CARPARK) - 1.5;

    // 1. Podium, open north car park deck, white fascia, undulating brown planter wall & north annexe
    buildPodiumAndAnnexe(b, low);

    // 2. Iconic 3D faceted dark concrete rock hull (~24.5 m above plaza) + solid interior collision core
    buildRockHull(b);

    // 3. Planted terracotta canyon scoop recessed into the LONG SOUTH FACE ONLY (lkcnhm-08, -12, -16)
    buildSouthPlantedScoop(b);

    // 4. Concrete plank relief bands & exact scattered dark-framed square window clusters on all 4 faces
    buildPlanksAndWindows(b);

    // 5. Folded white SW entrance canopy (w1169280349), broad stair, ribbed walls, railings, hex planters & sign
    buildEntranceAndGrounds(b, site);
  },
});

/** The slab: the whole outline but the drop-off under the canopy and the well of the entrance stair. */
const STAIR = { u0: 6, u1: 13.6, v0: 44, v1: 51.5 };
const SLAB: readonly P2[] = [
  [0, 0],
  [LU, 0],
  [LU, LV],
  [STAIR.u1, LV],
  [STAIR.u1, STAIR.v0],
  [STAIR.u0, STAIR.v0],
  [STAIR.u0, 28],
  [0, 28],
];

function buildPodiumAndAnnexe(b: Builder, low: number) {
  // Car park floor, running in under the slab's north edge (lkcnhm-04)
  b.prism(rect(-1, LU, -18, 6), low, CARPARK + 0.1, PAL.asphalt, { reach: 'mid', collide: true, occlude: false });

  // Dark ribbed walls set back under the overhanging slab (lkcnhm-04, -08)
  const under: P2[] = [
    [1.2, 5],
    [LU - 1.5, 5],
    [LU - 1.5, LV - 2.2],
    [STAIR.u1 + 0.4, LV - 2.2],
    [STAIR.u1 + 0.4, STAIR.v0 - 0.4],
    [STAIR.u0 + 0.3, STAIR.v0 - 0.4],
    [STAIR.u0 + 0.3, 27],
    [1.2, 27],
  ];
  b.prism(under.map(([u, v]) => pt2(u, v)), low, PLAZA - 1.4, PAL.ribWall, { reach: 'always', collide: true });
  for (let y = CARPARK + 0.4; y < PLAZA - 1.7; y += 0.55) {
    b.prism(rect(STAIR.u1 + 2, LU - 1.4, LV - 2.3, LV - 2.05), y, y + 0.18, PAL.annexeGrey, { reach: 'near', collide: false, occlude: false });
    b.prism(rect(1.5, LU - 1.5, 4.8, 5.05), y, y + 0.18, PAL.annexeGrey, { reach: 'near', collide: false, occlude: false });
  }
  b.prism(SLAB.map(([u, v]) => pt2(u, v)), PLAZA - 1.4, PLAZA, PAL.podiumWhite, {
    top: PAL.ystStone,
    bottom: PAL.podiumWhite,
    reach: 'always',
    collide: true,
  });

  // Undulating board-marked brown planter wall along the north edge and round the east corner (lkcnhm-04)
  const waveSegs = 8;
  for (let i = 0; i < waveSegs; i++) {
    const u0 = lerp(22, LU - 0.3, i / waveSegs);
    const u1 = lerp(22, LU - 0.3, (i + 1) / waveSegs);
    const hWall = 1.35 + 0.45 * Math.sin((i / waveSegs) * Math.PI * 2.2 + 0.5);
    b.prism(rect(u0, u1, 0.2, 2.2), PLAZA - 0.1, PLAZA + hWall, PAL.planterBrown, {
      top: PAL.foliageDark,
      reach: 'always',
      collide: true,
    });
    b.planting(rect(u0 + 0.1, u1 - 0.1, 0.4, 2.0), { y: PLAZA + hWall - 0.05, size: 1.5, density: 1.2 });
  }
  b.prism(rect(LU - 2.8, LU - 0.3, 2.2, 33), PLAZA - 0.1, PLAZA + 1.5, PAL.planterBrown, {
    top: PAL.foliageDark,
    reach: 'mid',
    collide: true,
  });
  b.planting(rect(LU - 2.6, LU - 0.5, 2.4, 32.8), { y: PLAZA + 1.45, size: 1.4, density: 1.1 });

  // Trees in the planter (lkcnhm-04, -05)
  for (const [u, v, r] of [
    [27, 1.2, 3.2],
    [38, 1.2, 3.6],
    [46, 1.2, 3.4],
    [LU - 1.6, 6, 4.2],
  ] as const) {
    const p = pt2(u, v);
    b.tree({ x: p[0], z: p[1], y: PLAZA + 1.4, radius: r, species: 'broadleaf' });
  }

  // Grey flat-roofed annexe between rock and planter (lkcnhm-04, -05)
  const annexeTop = PLAZA + 4.2;
  b.prism(rect(14.8, 62.3, 2.6, 11.9), PLAZA - 0.1, annexeTop, PAL.annexeGrey, {
    top: PAL.roofDeck,
    reach: 'always',
    collide: true,
  });
  b.prism(rect(51.5, 59.5, 2.45, 2.65), PLAZA + 0.9, PLAZA + 2.4, PAL.ystGlass, { reach: 'mid', collide: false, occlude: false });

  // White block closing the north end of the canopy, with two slot windows (lkcnhm-05)
  b.prism(rect(0.2, 9.1, 0.3, 19), PLAZA - 0.1, CANOPY_TOP - 0.1, PAL.podiumWhite, { top: false, reach: 'always', collide: true });
  for (const su of [1.6, 6.6])
    b.prism(rect(su - 0.4, su + 0.4, 0.2, 0.45), PLAZA + 0.8, PLAZA + 3.2, PAL.signSlate, { reach: 'mid', collide: false, occlude: false });

  // Black vertical-bar railing round the south and east plaza edges (lkcnhm-08, -11)
  b.railing([pt2(15.4, LV - 0.3), pt2(LU - 0.3, LV - 0.3), pt2(LU - 0.3, 33.3)], PLAZA, 1.1, PAL.railDark, null, false);
}

function buildRockHull(b: Builder) {
  // Smooth recessed dark base strip (0.55 m high) under the rock (lkcnhm-09)
  b.prism(rkRect(3.5, LU - 2.5, 1.8, LV - 1.8), PLAZA - 0.1, PLAZA + 0.65, PAL.signSlate, {
    reach: 'mid',
    collide: false,
    occlude: false,
  });

  // Solid interior core for collision, occlusion, and backing behind the south scoop (inset well clear of corner facets)
  b.prism(rkRect(8.0, LU - 11.0, 5.5, SCOOP_BACK - 0.8), PLAZA, PLAZA + 23.5 * ROCK_H, PAL.rockDark, {
    reach: 'always',
    collide: true,
    occlude: true,
  });
  b.barrier(rkRect(1.0, LU - 1.0, 0.5, LV - 0.5), PLAZA, PLAZA + 33 * ROCK_H, true);

  // Key 3D landmark vertices of the faceted dark concrete rock (in local u, v, h above PLAZA):
  // Roof outline: highest near east-centre (h = 33.2), sloping gently west (h = 29.8), narrowed at ends
  const rNE1 = rk3(53.0, 0.6, 33.2); // North roof ridge high east peak
  const rNM = rk3(35.0, 0.8, 32.1); // North roof slight crease
  const rNW1 = rk3(13.0, 0.9, 29.9); // North roof west shoulder
  const rEN = rk3(70.5, 12.5, 32.6); // East roof north corner
  const rES = rk3(70.5, 41.0, 32.6); // East roof south corner
  const rWN = rk3(3.8, 13.5, 29.3); // West roof north corner
  const rWS = rk3(3.8, 40.5, 29.3); // West roof south corner
  const rSE1 = rk3(53.0, LV - 0.6, 33.0); // South roof east peak
  const rSW1 = rk3(3.2, LV - 0.9, 29.8); // The west face runs straight up to the scoop's edge (lkcnhm-08, -16)

  // Mid-height corner knees (where the leaning east & west faces reach full width before sloping back up)
  const kNE = rk3(LU - 0.4, 0.2, 19.2);
  const kNE_low = rk3(LU - 0.8, 0.5, 9.2);
  const kNW = rk3(0.8, 0.5, 17.5);
  const kNW_low = rk3(1.5, 0.8, 7.5);

  const kSE = rk3(LU - 0.4, LV - 0.2, 19.2);
  const kSE_low = rk3(LU - 0.6, LV - 0.3, 11.4); // Apex of the iconic tall smooth SE base triangle (lkcnhm-11)!
  const kSW = rk3(0.8, LV - 0.5, 17.8);
  const kSW_low = rk3(1.4, LV - 0.6, 7.5);

  // Base footprint vertices on the plaza (h = 0.55)
  const bN_e = rk3(67.0, 0.5, 0.55); // Base west edge of NE lower corner triangle
  const bN_m = rk3(35.0, 0.6, 0.55);
  const bN_w = rk3(5.5, 0.8, 0.55);
  const bE_n = rk3(LU - 1.2, 7.5, 0.55); // Base east edge of NE lower corner triangle
  const bE_s = rk3(LU - 1.0, LV - 10.2, 0.55); // Base east edge of tall SE triangle (lkcnhm-11)
  const bS_e = rk3(63.5, LV - 0.4, 0.55); // Base south edge of tall SE triangle (lkcnhm-11)
  const bS_scoopR = rk3(36.0, LV - 0.5, 0.55); // Bottom right of south scoop rim
  const bS_w = rk3(5.5, LV - 0.7, 0.55);
  const bW_n = rk3(2.8, 8.0, 0.55);
  const bW_s = rk3(2.8, LV - 8.0, 0.55);

  // --- NORTH LONG FACE (two slightly folded planes + huge smooth NE & NW top corner facets + lower NE triangle) ---
  const nOut = dir3(0, -1, 0);
  // East half of North face (u = 35..74)
  polyFace(b, [bN_m, bN_e, kNE_low, kNE], PAL.rockDark, nOut);
  polyFace(b, [bN_m, kNE, rNE1, rNM], PAL.rockDark, nOut);
  // West half of North face (u = 1..35, slightly angled plane meeting at faint fold u=35, lkcnhm-03..05)
  polyFace(b, [bN_w, bN_m, rNM, rNW1], PAL.rockMid, nOut);
  polyFace(b, [bN_w, rNW1, kNW, kNW_low], PAL.rockMid, nOut);

  // ICONIC SMOOTH TRIANGULAR FACETS ON NORTH CORNERS (lkcnhm-03, -04, -05):
  // Upper NE large smooth triangle (point down at kNE!)
  polyFace(b, [rNE1, kNE, rEN], PAL.rockFacet, dir3(0.6, -0.6, 0.5));
  // Upper NW smooth triangle (point down at kNW!)
  polyFace(b, [rNW1, rWN, kNW], PAL.rockFacet, dir3(-0.6, -0.6, 0.5));
  // Lower NE smooth triangle (point up at kNE_low!)
  polyFace(b, [bN_e, bE_n, kNE_low], PAL.rockFacet, dir3(0.7, -0.7, -0.1));
  // Lower NW small base facet
  polyFace(b, [bN_w, kNW_low, bW_n], PAL.rockFacet, dir3(-0.7, -0.7, -0.1));

  // --- EAST SHORT FACE (irregular octagon leaning outward then sloping back in 2 stages, lkcnhm-03, -11) ---
  const eOut = dir3(1, 0, 0);
  // Lower flaring band (base -> knee)
  polyFace(b, [bE_n, bE_s, kSE_low, kNE_low], PAL.rockDark, eOut);
  // Middle near-vertical band (lower knee -> upper knee)
  polyFace(b, [kNE_low, kSE_low, kSE, kNE], PAL.rockDark, eOut);
  // Upper sloping back band (upper knee -> east roof ridge)
  polyFace(b, [kNE, kSE, rES, rEN], PAL.rockMid, dir3(0.95, 0, 0.3));

  // ICONIC TALL SMOOTH DARK TRIANGLE AT SE BASE (point UP at kSE_low = 11.4 m, lkcnhm-11!)
  polyFace(b, [bS_e, bE_s, kSE_low], PAL.signSlate, dir3(0.65, 0.65, -0.1));
  // Upper SE smooth corner facet (point down at kSE!)
  polyFace(b, [rSE1, rES, kSE], PAL.rockFacet, dir3(0.6, 0.6, 0.5));

  // --- WEST SHORT FACE (leaning faceted octagon, lkcnhm-16) ---
  const wOut = dir3(-1, 0, 0);
  polyFace(b, [bW_s, bW_n, kNW_low, kSW_low], PAL.rockDark, wOut);
  polyFace(b, [kSW_low, kNW_low, kNW, kSW], PAL.rockDark, wOut);
  polyFace(b, [kSW, kNW, rWN, rWS], PAL.rockMid, dir3(-0.95, 0, 0.3));
  // Upper SW & lower SW smooth corner facets
  polyFace(b, [rSW1, kSW, rWS], PAL.rockFacet, dir3(-0.6, 0.6, 0.5));
  polyFace(b, [bS_w, bW_s, kSW_low], PAL.rockFacet, dir3(-0.65, 0.65, -0.1));

  // --- SOUTH LONG FACE (solid rock on east half + lower lip below scoop + sweeping curved right scoop rim!) ---
  const sOut = dir3(0, 1, 0);
  // Sweeping curved right edge of the south scoop (4 control points from bottom u=36 to roof u=51, lkcnhm-08, -12)
  const scR0 = rk3(36.0, LV - 0.5, 4.8);
  const scR1 = rk3(42.5, LV - 0.4, 11.5);
  const scR2 = rk3(47.2, LV - 0.4, 21.5);
  const scR3 = rk3(50.5, LV - 0.5, 32.8);
  // Left edge of the south scoop, at the south-west corner
  const scL0 = rk3(4.4, LV - 0.6, 4.8);
  const scL1 = rk3(1.8, LV - 0.7, 17.8);
  const scL2 = rk3(3.8, LV - 0.9, 29.8);

  // Lower solid rock band running full length under the scoop (h = 0.55..4.8 m, lkcnhm-08, -16)
  polyFace(b, [bS_w, bS_scoopR, scR0, scL0], PAL.rockSouth, sOut);
  polyFace(b, [bS_scoopR, bS_e, kSE_low, scR1], PAL.rockSouth, sOut);
  polyFace(b, [bS_scoopR, scR1, scR0], PAL.rockSouth, sOut);

  // Solid rock east half of south face (between curved scoop rim and SE corner, lkcnhm-08, -11, -12)
  polyFace(b, [scR1, kSE_low, kSE, scR2], PAL.rockSouth, sOut);
  polyFace(b, [scR2, kSE, rSE1, scR3], PAL.rockSouth, sOut);

  // Solid rock west cheek of south face (left of scoop, lkcnhm-08, -16)
  polyFace(b, [bS_w, scL0, kSW_low], PAL.rockSouth, sOut);
  polyFace(b, [kSW_low, scL0, scL1, kSW], PAL.rockSouth, sOut);
  polyFace(b, [kSW, scL1, scL2, rSW1], PAL.rockSouth, sOut);

  // --- ROOF DECK (sloping roof closing the faceted monolith cleanly) ---
  const upOut: P3 = [0, 1, 0];
  polyFace(b, [rNE1, rEN, rES, rSE1], PAL.roofDeck, upOut);
  // The scoop is open to the sky, so the roof stops at its back wall.
  const backL = rk3(4.0, SCOOP_BACK, 29.5),
    backR = rk3(50.5, SCOOP_BACK, 32.6);
  polyFace(b, [rNM, rNE1, backR, backL], PAL.roofDeck, upOut);
  polyFace(b, [rNE1, rSE1, scR3, backR], PAL.roofDeck, upOut);
  polyFace(b, [rNW1, rNM, backL], PAL.roofDeck, upOut);
  polyFace(b, [rWN, rNW1, backL, rWS], PAL.roofDeck, upOut);
}

const SCOOP_BACK = LV - 12;
function buildSouthPlantedScoop(b: Builder) {
  // Recessed canyon wall behind the terracotta planters
  const vBack = SCOOP_BACK;
  const sOut = dir3(0, 1, 0);
  polyFace(
    b,
    [rk3(4, vBack, 4.6), rk3(48.0, vBack, 4.6), rk3(50.5, vBack, 32.5), rk3(4, vBack, 29.5)],
    PAL.rockDark,
    sOut,
  );
  // Recessed canyon floor at h = 4.6 m
  polyFace(
    b,
    [rk3(4, vBack, 4.6), rk3(36.0, vBack, 4.6), rk3(36.0, LV - 0.5, 4.6), rk3(4.4, LV - 0.6, 4.6)],
    PAL.rockDark,
    [0, 1, 0],
  );
  // Sweeping cheek reveal on the curved right rim of the scoop (gives deep canyon thickness in lkcnhm-08 & -12!)
  const rimPts: [number, number][] = [
    [36.0, 4.8],
    [42.5, 11.5],
    [47.2, 21.5],
    [50.5, 32.6],
  ];
  for (let i = 0; i < rimPts.length - 1; i++) {
    const [u0, h0] = rimPts[i];
    const [u1, h1] = rimPts[i + 1];
    polyFace(
      b,
      [rk3(u0, LV - 0.5, h0), rk3(u0, vBack, h0), rk3(u1, vBack, h1), rk3(u1, LV - 0.5, h1)],
      PAL.rockDark,
      dir3(-1, 0, 0),
    );
  }
  // Left cheek reveal
  polyFace(
    b,
    [rk3(4.4, vBack, 4.8), rk3(4.4, LV - 0.6, 4.8), rk3(3.8, LV - 0.9, 29.8), rk3(3.8, vBack, 29.8)],
    PAL.rockDark,
    dir3(1, 0, 0),
  );

  // Faceted terracotta boulders of uneven width and reach, wider at the lip than the foot, each heaped with
  // greenery that spills over the front (lkcnhm-08, -12, -16)
  const rim = (h: number) => {
    const i = Math.max(1, rimPts.findIndex(([, y]) => y >= h));
    const [[u0, h0], [u1, h1]] = [rimPts[i - 1], rimPts[i]];
    return lerp(u0, u1, Math.min(1, Math.max(0, (h - h0) / (h1 - h0))));
  };
  const lump = (ring: [number, number][], h0: number, h1: number, foot: number, s: Surface, top: Surface) => {
    const mu = ring.reduce((t, p) => t + p[0], 0) / ring.length;
    const low = ring.map(([u, v]): P3 => rk3(mu + (u - mu) * foot, vBack + (v - vBack) * foot, h0));
    const lip = ring.map(([u, v], i): P3 => rk3(u, v, h1 + 0.3 * hash(u, v, i)));
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      const [du, dv] = [ring[j][1] - ring[i][1], ring[i][0] - ring[j][0]];
      polyFace(b, [low[i], low[j], lip[j], lip[i]], s, dir3(-du, -dv, 0));
    }
    polyFace(b, lip, top, [0, 1, 0]);
    polyFace(b, low, s, [0, -1, 0]);
  };
  // One ledge a storey runs the whole width; faceted planters of uneven size stand out from it (lkcnhm-08, -12, -16).
  const ROWS = 6;
  for (let row = 0; row < ROWS; row++) {
    const base = 5 + (row * 24.6) / ROWS;
    const wide = rim(base + 1.2) - 0.3;
    const ledge = (out: number): [number, number][] => [
      [4.8, vBack],
      [4.8, LV - out],
      [wide - 2.5, LV - out - 0.6],
      [wide, vBack + 2],
      [wide, vBack],
    ];
    lump(ledge(2.6), base, base + 1.7, 0.94, PAL.terracottaDark, PAL.foliageDark);
    b.planting(ledge(2.9).map(([u, v]) => rk2(u, v)), { y: PLAZA + (base + 1.9) * ROCK_H, size: 1.7, density: 0.9 });
    let u = 5 + 5 * hash(row, 3);
    for (let k = 0; ; k++) {
      const r = (n: number) => hash(row * 7.3, k * 3.1, n);
      const w = 4 + 3.6 * r(1);
      const h = base + 0.2 + 0.8 * r(2);
      const end = Math.min(u + w, wide);
      const u0 = u;
      u += w + 2 + 5 * r(8);
      if (end - u0 < 1.8) break;
      const out = LV - 0.7 - 1.2 * r(3);
      const ring: [number, number][] = [
        [u0, LV - 5],
        [u0 + 0.6, lerp(LV - 5, out, 0.8)],
        [lerp(u0, end, 0.25 + 0.4 * r(5)), out],
        [end - 0.4, lerp(LV - 5, out, 0.7)],
        [end, LV - 5],
      ];
      const tall = 2 + 0.8 * r(7);
      lump(ring, h, h + tall, 0.93, PAL.terracotta, PAL.foliage);
      b.planting(ring.map(([a, v]) => rk2(a, v)), { y: PLAZA + (h + tall) * ROCK_H, size: 1.5, density: 1.1 });
    }
  }
}

function buildPlanksAndWindows(b: Builder) {
  // 1. Subtle horizontal concrete plank relief bands on North face (lkcnhm-03, -04, -05)
  for (let h = 4.0; h < 27.5; h += 3.2) {
    const u0 = h > 18 ? 10.5 : 3.2;
    const u1 = h > 19 ? 54.0 : 68.0;
    b.prism(rkRect(u0, u1, 0.15, 0.6), PLAZA + h * ROCK_H, PLAZA + h * ROCK_H + 0.18, PAL.rockFacet, {
      reach: 'near',
      collide: false,
      occlude: false,
    });
  }

  // 2. Sloping concrete plank relief bands on East & West faces (constrained cleanly inside the octagonal faces)
  for (let k = 0; k < 5; k++) {
    const h0 = 5.0 + k * 3.1;
    const v0 = 14.0;
    const v1 = 38.0;
    const dh = 6.2;
    if (h0 + dh > 22.0) continue;
    // East face sloping plank line (flush against the middle vertical band u = LU - 0.55)
    strut(b, rk3(LU - 0.55, v0, h0), rk3(LU - 0.55, v1, h0 + dh), 0.14, 0.16, PAL.rockFacet, 'near');
    // West face sloping plank line (flush against the middle vertical band u = 1.05)
    strut(b, rk3(1.05, v1, h0), rk3(1.05, v0, h0 + dh), 0.14, 0.16, PAL.rockFacet, 'near');
  }

  // 3. NORTH FACE WINDOW ROW: ~14 small dark square windows scattered horizontally at 2/3 height on west 2/3 (lkcnhm-03, -04, -05)
  const northWins: [number, number, number][] = [
    [12.5, 20.8, 0.9],
    [14.8, 20.4, 0.65],
    [17.2, 21.1, 1.05],
    [19.8, 20.6, 0.75],
    [22.4, 21.0, 0.95],
    [24.5, 20.2, 0.6],
    [26.8, 21.2, 1.1],
    [29.6, 20.7, 0.85],
    [32.2, 21.0, 0.75],
    [34.5, 20.3, 0.65],
    [37.2, 21.3, 1.05],
    [39.8, 20.8, 0.8],
    [42.5, 21.1, 0.95],
    [45.0, 20.6, 0.7],
  ];
  for (const [wu, wh, ws] of northWins) {
    b.prism(rkRect(wu - ws / 2, wu + ws / 2, 0.1, 0.85), PLAZA + wh * ROCK_H - ws / 2, PLAZA + wh * ROCK_H + ws / 2, PAL.signSlate, {
      reach: 'mid',
      collide: false,
      occlude: false,
    });
    b.prism(rkRect(wu - ws * 0.36, wu + ws * 0.36, 0.05, 0.45), PLAZA + wh * ROCK_H - ws * 0.36, PLAZA + wh * ROCK_H + ws * 0.36, PAL.ystGlass, {
      reach: 'near',
      collide: false,
      occlude: false,
    });
  }

  // 4. EAST FACE WINDOWS: 5 clusters in a vertical line, tilted to follow courses (lkcnhm-03, -11)
  for (let floor = 0; floor < 5; floor++) {
    const wh = 6.2 + floor * 4.4;
    const wv = 27.5 + (floor % 2) * 0.8;
    const uWall = wh > 19 ? lerp(LU - 0.4, 71.2, (wh - 19) / 14) : LU - 0.5;
    b.prism(rkRect(uWall - 0.4, uWall + 0.35, wv - 0.85, wv + 0.85), PLAZA + wh * ROCK_H - 0.65, PLAZA + wh * ROCK_H + 0.65, PAL.signSlate, {
      reach: 'mid',
      collide: false,
      occlude: false,
    });
    b.prism(rkRect(uWall + 0.1, uWall + 0.42, wv - 0.55, wv + 0.55), PLAZA + wh * ROCK_H - 0.45, PLAZA + wh * ROCK_H + 0.45, PAL.ystGlass, {
      reach: 'near',
      collide: false,
      occlude: false,
    });
  }

  // 5. SOUTH-EAST FACE WINDOWS: ~16 small squares in diagonal clusters on east half (lkcnhm-11)
  const seWins: [number, number, number][] = [
    [54.0, 9.0, 0.7],
    [56.5, 10.2, 1.15],
    [59.0, 11.4, 0.85],
    [55.5, 14.5, 0.75],
    [58.2, 15.8, 1.3],
    [61.0, 17.0, 0.9],
    [52.5, 18.2, 0.7],
    [55.8, 19.6, 1.05],
    [59.2, 21.2, 1.25],
    [62.5, 22.6, 0.85],
    [53.0, 24.5, 0.8],
    [56.5, 25.8, 1.1],
    [60.0, 27.2, 0.9],
    [63.8, 28.4, 0.75],
  ];
  for (const [wu, wh, ws] of seWins) {
    b.prism(rkRect(wu - ws / 2, wu + ws / 2, LV - 0.75, LV - 0.15), PLAZA + wh * ROCK_H - ws / 2, PLAZA + wh * ROCK_H + ws / 2, PAL.signSlate, {
      reach: 'mid',
      collide: false,
      occlude: false,
    });
  }

  // 6. WEST FACE WINDOWS: diagonal string of 5 small dark square windows seated flush in the leaning west face (lkcnhm-16)
  for (let k = 0; k < 5; k++) {
    const wv = 20.5 + k * 4.4;
    const wh = 11.5 + k * 3.2;
    // Track the exact leaning west face profile (u=1.1 at h=17.8, sloping back to u=3.8 at h=29.3)
    const uWall = wh <= 17.8 ? lerp(2.0, 0.9, (wh - 7.5) / 10.3) : lerp(0.9, 3.8, (wh - 17.8) / 11.5);
    b.prism(rkRect(uWall - 0.15, uWall + 0.55, wv - 0.65, wv + 0.65), PLAZA + wh * ROCK_H - 0.65, PLAZA + wh * ROCK_H + 0.65, PAL.signSlate, {
      reach: 'mid',
      collide: false,
      occlude: false,
    });
  }
}

function buildEntranceAndGrounds(b: Builder, site: Site) {
  // 1. White entrance canopy (lkcnhm-16, yst-05; plan from above). Its top is level. Underneath, the soffit folds:
  // thin at the south edge, two metres deep from the line of the second column northwards.
  const gStreet = site.ground(...pt2(3, 48));
  const west = (v: number, y: number) => pt3(0.3, v, y - PLAZA),
    east = (v: number, y: number) => {
      const u = v < 20.5 ? lerp(9.3, 11.3, v / 20.5) : v < 33.6 ? lerp(11.3, 11.8, (v - 20.5) / 13.1) : lerp(11.8, 15, (v - 33.6) / 20.6);
      return pt3(u, Math.min(v, 54.2), y - PLAZA);
    };
  const lines: [v: number, under: number][] = [
    [0, CANOPY_TOP - 2],
    [20.5, CANOPY_TOP - 2],
    [33.6, CANOPY_TOP - 2],
    [46, CANOPY_TOP - 1.9],
    [55.8, CANOPY_TOP - 0.3],
  ];
  for (let i = 1; i < lines.length; i++) {
    const [v0, y0] = lines[i - 1],
      [v1, y1] = lines[i];
    polyFace(b, [west(v0, CANOPY_TOP), west(v1, CANOPY_TOP), east(v1, CANOPY_TOP), east(v0, CANOPY_TOP)], PAL.annexeGrey, [0, 1, 0]);
    polyFace(b, [west(v0, y0), west(v1, y1), east(v1, y1), east(v0, y0)], PAL.canopyWhite, [0, -1, 0]);
    polyFace(b, [west(v0, y0), west(v1, y1), west(v1, CANOPY_TOP), west(v0, CANOPY_TOP)], PAL.canopyWhite, dir3(-1, 0, 0));
    polyFace(b, [east(v0, y0), east(v1, y1), east(v1, CANOPY_TOP), east(v0, CANOPY_TOP)], PAL.canopyWhite, dir3(1, 0, 0));
  }
  const [endV, endY] = lines[lines.length - 1];
  polyFace(b, [west(endV, endY), east(endV, endY), east(endV, CANOPY_TOP), west(endV, CANOPY_TOP)], PAL.canopyWhite, dir3(0, 1, 0));
  polyFace(b, [west(0, lines[0][1]), east(0, lines[0][1]), east(0, CANOPY_TOP), west(0, CANOPY_TOP)], PAL.canopyWhite, dir3(0, -1, 0));

  // White wing wall down the east edge, with the slanted window slot near its north end
  const wS = pt2(14.9, 54),
    wN = pt2(11.7, 33.6),
    wL = dist2(wS, wN);
  wallBox(b, wS, wN, 0, wL, gStreet - 0.6, CANOPY_TOP - 1.9, -0.4, 0, PAL.canopyWhite, 'always', true);
  for (const o of [-0.4, 0]) {
    const n = edgeNormal(wS, wN),
      at = (q: P2, y: number): P3 => [q[0] + n[0] * o, y, q[1] + n[1] * o];
    const mid: P2 = [lerp(wS[0], wN[0], 8.2 / wL), lerp(wS[1], wN[1], 8.2 / wL)];
    polyFace(b, [at(wS, CANOPY_TOP - 1.9), at(mid, CANOPY_TOP - 1.9), at(wS, CANOPY_TOP - 0.3)], PAL.canopyWhite, [n[0] * (o ? -1 : 1), 0, n[1] * (o ? -1 : 1)]);
  }
  wallBox(b, wS, wN, wL - 9, wL - 3.5, PLAZA + 1.2, PLAZA + 2.5, -0.46, 0.06, PAL.ystGlass, 'mid');

  // Two slim round white columns by the drive (lkcnhm-16)
  for (const v of [34, 46]) {
    const p = pt2(1.8, v);
    b.column(p[0], p[1], 0.2, site.ground(p[0], p[1]) - 0.4, CANOPY_TOP - 1.9, PAL.canopyWhite, 'mid');
  }

  // Broad stair up to the plaza between the ribbed wall and the wing wall (yst-05)
  const sm = (STAIR.u0 + STAIR.u1) / 2,
    foot = pt2(sm, STAIR.v1),
    gFoot = site.ground(foot[0], foot[1]);
  b.stairs(foot, pt2(sm, STAIR.v0), STAIR.u1 - STAIR.u0, gFoot + 0.02, PLAZA, PAL.ystStone);
  for (const u of [STAIR.u0 + 2.6, STAIR.u1 - 0.5])
    for (const h of [0.5, 0.95]) strut(b, pt3(u, STAIR.v1, gFoot + h - PLAZA), pt3(u, STAIR.v0, h), 0.05, 0.05, PAL.railDark, 'near');
  // Grey ribbed wall along the drop-off, left of the stair (lkcnhm-16)
  b.prism(rect(STAIR.u0 - 0.4, STAIR.u0, 28, STAIR.v1 + 0.6), gStreet - 0.6, PLAZA + 1, PAL.annexeGrey, { reach: 'always', collide: true });
  for (let y = gStreet + 0.3; y < PLAZA + 0.9; y += 0.45)
    b.prism(rect(STAIR.u0 - 0.5, STAIR.u0 - 0.38, 28, STAIR.v1 + 0.6), y, y + 0.16, PAL.ribWall, { reach: 'near', collide: false, occlude: false });

  // Bridge from the conservatory across the drive (w1169280349): white parapets, grey deck (yst-05, seen from above)
  const bridge = clean(site.def('w1169280349').poly);
  b.prism(bridge, PLAZA - 0.9, PLAZA, PAL.podiumWhite, { top: PAL.annexeGrey, reach: 'always', collide: true, bottom: PAL.podiumWhite });
  bridge.forEach((p, i) => {
    const q = bridge[(i + 1) % bridge.length],
      len = dist2(p, q);
    if (len > 11) wallBox(b, p, q, 0, len, PLAZA, PLAZA + 1, -0.25, 0, PAL.podiumWhite, 'always', true);
  });

  // 2. Roadside dark slate sign: "NUS  LKCNHM | LEE KONG CHIAN NATURAL HISTORY MUSEUM" (lkcnhm-08, -16)
  // Oriented facing south-west along Conservatory Drive so it reads cleanly in both lkcnhm-08 and lkcnhm-16
  const sgA: P2 = [-340.6, -520.8]; // South-East end (right)
  const sgB: P2 = [-350.6, -526.2]; // North-West end (left) -> edgeNormal(sgA, sgB) points SW!
  const sgG = Math.min(site.ground(sgA[0], sgA[1]), site.ground(sgB[0], sgB[1]));
  wallBox(b, sgA, sgB, 0, dist2(sgA, sgB), sgG - 0.3, sgG + 1.55, -0.25, 0.25, PAL.signSlate, 'mid', true);
  wallText(b, sgA, sgB, 'NUS', {
    fromLeft: 0.6,
    y: sgG + 0.85,
    height: 0.32,
    out: 0.27,
    depth: 0.04,
    surface: PAL.signWhite,
    font: 'helvetiker_bold',
    reach: 'mid',
  });
  wallText(b, sgA, sgB, 'LKCNHM', {
    fromLeft: 2.1,
    y: sgG + 0.56,
    height: 0.56,
    out: 0.27,
    depth: 0.04,
    surface: PAL.signWhite,
    font: 'helvetiker_bold',
    reach: 'mid',
  });
  wallText(b, sgA, sgB, 'LEE KONG CHIAN', {
    fromLeft: 7.4,
    y: sgG + 1.0,
    height: 0.17,
    out: 0.27,
    depth: 0.03,
    surface: PAL.signWhite,
    font: 'helvetiker_regular',
    reach: 'near',
  });
  wallText(b, sgA, sgB, 'NATURAL HISTORY', {
    fromLeft: 7.4,
    y: sgG + 0.76,
    height: 0.17,
    out: 0.27,
    depth: 0.03,
    surface: PAL.signWhite,
    font: 'helvetiker_regular',
    reach: 'near',
  });
  wallText(b, sgA, sgB, 'MUSEUM', {
    fromLeft: 7.4,
    y: sgG + 0.52,
    height: 0.17,
    out: 0.27,
    depth: 0.03,
    surface: PAL.signWhite,
    font: 'helvetiker_regular',
    reach: 'near',
  });

  // Red-brown volcanic rocks edging the sign bed (lkcnhm-08)
  for (let r = 0; r < 8; r++) {
    const rx = lerp(sgB[0], sgA[0], r / 7) - 0.5;
    const rz = lerp(sgB[1], sgA[1], r / 7) + 0.65;
    b.box([rx, sgG - 0.05, rz], [0.55, 0.32 + (r % 2) * 0.12, 0.45], PAL.lavaRock, { yaw: r * 0.6, reach: 'near' });
  }

  // 3. Phylogenetic Garden hexagonal grey planters on the east & south plaza (lkcnhm-17)
  const hexCoords: [number, number][] = [
    [LU - 6.2, 12.0],
    [LU - 6.0, 16.5],
    [LU - 6.2, 21.0],
    [LU - 6.0, 25.5],
    [LU - 6.2, 30.0],
    [LU - 6.0, 34.5],
  ];
  for (const [hu, hv] of hexCoords) {
    const hp = pt2(hu, hv);
    const hr = polyRing(hp[0], hp[1], 1.15, 6, 0.3);
    b.prism(hr, PLAZA - 0.05, PLAZA + 0.95, PAL.hexPlanter, { top: PAL.foliage, reach: 'near', occlude: false });
    b.planting(hr, { y: PLAZA + 0.92, size: 1.1, density: 1.2 });
  }

  // 4. Signature large rain tree in front of the south-east side of the scoop (lkcnhm-08, yst-05)
  const rtPos = pt2(47.0, LV + 11.5);
  b.tree({ x: rtPos[0], z: rtPos[1], radius: 9.5, species: 'raintree' });
}
