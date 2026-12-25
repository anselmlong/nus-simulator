import {
  clean,
  defineBuilding,
  dist2,
  lerp,
  type Builder,
  type P2,
  type P3,
  type Surface,
} from '../../bake/builder.ts';
import { PAL, framePt, frameRect, groundRange, polyFace, polyRing, slopedSlab, strut, wallBox, wallText } from './kit.ts';

/**
 * Lee Kong Chian Natural History Museum (LKCNHM, w54619794) and its
 * folded white south-west entrance canopy (w1169280349).
 *
 * Architect: Mok Wei Wei / W Architects (2015). Seven storeys (~33.2 m above its
 * elevated plaza at y = 10.6 m). Faceted dark charcoal concrete rock with smooth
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

const PLAZA = 10.6;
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
const rect = (u0: number, u1: number, v0: number, v1: number): P2[] => frameRect(NW, U, V, u0, u1, v0, v1);

export default defineBuilding({
  id: 'ucc-sports-lkcnhm',
  replaces: ['w54619794', 'w1169280349'],
  sources: [
    'dossiers/ucc-sports/lkcnhm-01..06.jpg: faceted dark rock silhouette, 33 m apex near east end, large smooth triangular upper corner facets (NE & NW), lower NE facet, horizontal north window row, 5 east window clusters, white podium slab over open car park, undulating brown board-marked planter wall, grey flat-roofed north annexe',
    'dossiers/ucc-sports/lkcnhm-08.jpg, lkcnhm-12.jpg, lkcnhm-16.jpg, yst-05.jpg: U-shaped planted terracotta canyon scoop on south face only, 5-6 staggered faceted terracotta planter ledges, folded white SW entrance canopy on two slim columns over broad grey stair, dark ribbed walls, dark slate NUS LKCNHM roadside sign with volcanic rocks',
    'dossiers/ucc-sports/lkcnhm-09.jpg, lkcnhm-11.jpg, lkcnhm-17.jpg: stepped dark concrete plank courses, tall smooth SE base triangle (point up), diagonal south-east window clusters, black vertical-bar plaza railing, hexagonal grey Phylogenetic Garden planters',
    'OSM w54619794 and w1169280349 footprints',
  ],
  guesses: [
    'exact 3D vertex positions of the corner facets and subtle vertical fold along the north face',
    'exact roof deck plan inside the sloping parapet',
    'west-base podium edge behind the entrance stair',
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
    rect(-12, LU + 6, LV - 2, LV + 12),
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

    // 2. Iconic 3D faceted dark concrete rock hull (~33.2 m above plaza) + solid interior collision core
    buildRockHull(b);

    // 3. Planted terracotta canyon scoop recessed into the LONG SOUTH FACE ONLY (lkcnhm-08, -12, -16)
    buildSouthPlantedScoop(b);

    // 4. Concrete plank relief bands & exact scattered dark-framed square window clusters on all 4 faces
    buildPlanksAndWindows(b);

    // 5. Folded white SW entrance canopy (w1169280349), broad stair, ribbed walls, railings, hex planters & sign
    buildEntranceAndGrounds(b, site);
  },
});

function buildPodiumAndAnnexe(b: Builder, low: number) {
  // Ground-level car park floor slab under north podium
  b.prism(rect(-5, LU + 7, -18, LV + 4), low, CARPARK + 0.1, PAL.asphalt, {
    reach: 'mid',
    collide: true,
    occlude: false,
  });

  // Dark horizontally-ribbed car park back wall under the overhanging white podium slab (lkcnhm-03, -04, -08)
  b.prism(rect(-3, LU + 4, -7.5, LV + 3.2), CARPARK, PLAZA - 1.55, PAL.ribWall, {
    reach: 'always',
    collide: true,
  });
  // Horizontal rib bands along the south & north dark retaining wall (lkcnhm-08, -16)
  for (let y = CARPARK + 0.4; y < PLAZA - 1.7; y += 0.55) {
    b.prism(rect(-3.15, LU + 4.15, LV + 3.15, LV + 3.35), y, y + 0.18, PAL.annexeGrey, {
      reach: 'near',
      collide: false,
      occlude: false,
    });
  }

  // Crisp overhanging WHITE podium fascia slab wrapping the entire museum plaza (lkcnhm-03, -04, -08)
  const podiumRing = rect(-6.5, LU + 6.5, -14.5, LV + 6.0);
  b.prism(podiumRing, PLAZA - 1.65, PLAZA, PAL.podiumWhite, {
    top: PAL.ystStone,
    bottom: PAL.podiumWhite,
    reach: 'always',
    collide: true,
  });

  // Undulating board-marked warm brown concrete planter wall along north & east podium edge (lkcnhm-03, -04)
  // Step along north edge with gentle architectural wave in height (1.6 m -> 2.3 m -> 1.8 m)
  const waveSegs = 8;
  for (let i = 0; i < waveSegs; i++) {
    const u0 = lerp(-4, LU + 5.8, i / waveSegs);
    const u1 = lerp(-4, LU + 5.8, (i + 1) / waveSegs);
    const hWall = 1.65 + 0.45 * Math.sin((i / waveSegs) * Math.PI * 2.2 + 0.5);
    b.prism(rect(u0, u1 + 0.08, -14.2, -10.8), PLAZA - 0.1, PLAZA + hWall, PAL.planterBrown, {
      top: PAL.foliageDark,
      reach: 'always',
      collide: true,
    });
    b.planting(rect(u0 + 0.4, u1 - 0.3, -13.8, -11.2), { y: PLAZA + hWall - 0.05, size: 1.5, density: 1.2 });
  }
  // East return of brown planter wall
  b.prism(rect(LU + 2.8, LU + 5.8, -14.2, 6.0), PLAZA - 0.1, PLAZA + 1.8, PAL.planterBrown, {
    top: PAL.foliageDark,
    reach: 'mid',
    collide: true,
  });
  b.planting(rect(LU + 3.2, LU + 5.4, -13.6, 5.4), { y: PLAZA + 1.75, size: 1.4, density: 1.1 });

  // Podium trees rising out of the north planter bed (lkcnhm-03, -04)
  for (const [u, v, r] of [
    [16, -12.2, 4.2],
    [34, -12.0, 5.2],
    [46, -12.2, 4.8],
    [59, -12.0, 4.0],
    [LU + 4.2, -5.0, 4.4],
  ] as const) {
    const p = pt2(u, v);
    b.tree({ x: p[0], z: p[1], y: PLAZA + 1.7, radius: r, species: 'broadleaf' });
  }

  // Smooth mid-grey flat-roofed north annexe tucked between the rock and the planter wall (lkcnhm-03, -04, -05)
  const annexeTop = PLAZA + 4.2;
  b.prism(rect(6.0, 56.0, -9.8, 0.8), PLAZA - 0.1, annexeTop, PAL.annexeGrey, {
    top: PAL.roofDeck,
    reach: 'always',
    collide: true,
  });
  // Wide dark strip window on the north annexe
  b.prism(rect(34.0, 52.0, -9.95, -9.75), PLAZA + 1.2, PLAZA + 3.1, PAL.ystGlass, {
    reach: 'mid',
    collide: false,
    occlude: false,
  });
  // White service/stair extension block at the west end of the north annexe (lkcnhm-05 right)
  b.prism(rect(-5.5, 6.0, -10.2, 0.5), PLAZA - 0.1, annexeTop + 0.3, PAL.podiumWhite, {
    top: PAL.roofDeck,
    reach: 'mid',
    collide: true,
  });
  // Vertical narrow slot windows on the white utility extension (lkcnhm-05)
  for (const su of [-2.8, 1.5]) {
    b.prism(rect(su - 0.35, su + 0.35, -10.3, -10.1), PLAZA + 1.1, PLAZA + 3.6, PAL.signSlate, {
      reach: 'mid',
      collide: false,
      occlude: false,
    });
  }

  // Black vertical-bar railing around the south, east and west plaza edges (lkcnhm-08, -11)
  b.railing([pt2(6.5, LV + 5.7), pt2(LU + 6.2, LV + 5.7), pt2(LU + 6.2, 6.0)], PLAZA, 1.1, PAL.railDark, null, false);
}

function buildRockHull(b: Builder) {
  // Smooth recessed dark base strip (0.55 m high) under the rock (lkcnhm-09)
  b.prism(rect(3.5, LU - 2.5, 1.8, LV - 1.8), PLAZA - 0.1, PLAZA + 0.65, PAL.signSlate, {
    reach: 'mid',
    collide: false,
    occlude: false,
  });

  // Solid interior core for collision, occlusion, and backing behind the south scoop (inset well clear of corner facets)
  b.prism(rect(8.0, LU - 11.0, 5.5, LV - 8.5), PLAZA, PLAZA + 23.5, PAL.rockDark, {
    reach: 'always',
    collide: true,
    occlude: true,
  });
  b.barrier(rect(1.0, LU - 1.0, 0.5, LV - 0.5), PLAZA, PLAZA + 33.0, true);

  // Key 3D landmark vertices of the faceted dark concrete rock (in local u, v, h above PLAZA):
  // Roof outline: highest near east-centre (h = 33.2), sloping gently west (h = 29.8), narrowed at ends
  const rNE1 = pt3(53.0, 0.6, 33.2); // North roof ridge high east peak
  const rNM = pt3(35.0, 0.8, 32.1); // North roof slight crease
  const rNW1 = pt3(13.0, 0.9, 29.9); // North roof west shoulder
  const rEN = pt3(70.5, 12.5, 32.6); // East roof north corner
  const rES = pt3(70.5, 41.0, 32.6); // East roof south corner
  const rWN = pt3(3.8, 13.5, 29.3); // West roof north corner
  const rWS = pt3(3.8, 40.5, 29.3); // West roof south corner
  const rSE1 = pt3(53.0, LV - 0.6, 33.0); // South roof east peak
  const rSW1 = pt3(12.0, LV - 0.9, 29.8); // South roof west shoulder

  // Mid-height corner knees (where the leaning east & west faces reach full width before sloping back up)
  const kNE = pt3(LU - 0.4, 0.2, 19.2);
  const kNE_low = pt3(LU - 0.8, 0.5, 9.2);
  const kNW = pt3(0.8, 0.5, 17.5);
  const kNW_low = pt3(1.5, 0.8, 7.5);

  const kSE = pt3(LU - 0.4, LV - 0.2, 19.2);
  const kSE_low = pt3(LU - 0.6, LV - 0.3, 11.4); // Apex of the iconic tall smooth SE base triangle (lkcnhm-11)!
  const kSW = pt3(0.8, LV - 0.5, 17.8);
  const kSW_low = pt3(1.4, LV - 0.6, 7.5);

  // Base footprint vertices on the plaza (h = 0.55)
  const bN_e = pt3(67.0, 0.5, 0.55); // Base west edge of NE lower corner triangle
  const bN_m = pt3(35.0, 0.6, 0.55);
  const bN_w = pt3(5.5, 0.8, 0.55);
  const bE_n = pt3(LU - 1.2, 7.5, 0.55); // Base east edge of NE lower corner triangle
  const bE_s = pt3(LU - 1.0, LV - 10.2, 0.55); // Base east edge of tall SE triangle (lkcnhm-11)
  const bS_e = pt3(63.5, LV - 0.4, 0.55); // Base south edge of tall SE triangle (lkcnhm-11)
  const bS_scoopR = pt3(36.0, LV - 0.5, 0.55); // Bottom right of south scoop rim
  const bS_w = pt3(5.5, LV - 0.7, 0.55);
  const bW_n = pt3(2.8, 8.0, 0.55);
  const bW_s = pt3(2.8, LV - 8.0, 0.55);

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
  const scR0 = pt3(36.0, LV - 0.5, 4.8);
  const scR1 = pt3(42.5, LV - 0.4, 11.5);
  const scR2 = pt3(47.2, LV - 0.4, 21.5);
  const scR3 = pt3(50.5, LV - 0.5, 32.8);
  // Left edge of the south scoop (near west end u=10.5..9.5)
  const scL0 = pt3(10.5, LV - 0.6, 4.8);
  const scL1 = pt3(9.2, LV - 0.7, 17.8);
  const scL2 = pt3(11.5, LV - 0.9, 29.8);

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
  polyFace(b, [rNM, rNE1, rSE1, rSW1], PAL.roofDeck, upOut);
  polyFace(b, [rNW1, rNM, rSW1], PAL.roofDeck, upOut);
  polyFace(b, [rWN, rNW1, rSW1, rWS], PAL.roofDeck, upOut);
}

function buildSouthPlantedScoop(b: Builder) {
  // Recessed canyon wall behind the terracotta planters (v = LV - 7.8)
  const vBack = LV - 7.6;
  const sOut = dir3(0, 1, 0);
  polyFace(
    b,
    [pt3(10.5, vBack, 4.6), pt3(48.0, vBack, 4.6), pt3(50.5, vBack, 32.5), pt3(11.5, vBack, 29.5)],
    PAL.rockDark,
    sOut,
  );
  // Recessed canyon floor at h = 4.6 m
  polyFace(
    b,
    [pt3(10.5, vBack, 4.6), pt3(36.0, LV - 0.5, 4.6), pt3(10.5, LV - 0.6, 4.6)],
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
      [pt3(u0, LV - 0.5, h0), pt3(u0, vBack, h0), pt3(u1, vBack, h1), pt3(u1, LV - 0.5, h1)],
      PAL.rockDark,
      dir3(-1, 0, 0),
    );
  }
  // Left cheek reveal
  polyFace(
    b,
    [pt3(10.5, vBack, 4.8), pt3(10.5, LV - 0.6, 4.8), pt3(11.5, LV - 0.9, 29.8), pt3(11.5, vBack, 29.8)],
    PAL.rockDark,
    dir3(1, 0, 0),
  );

  // FIVE staggered tiers of faceted rust-red terracotta planters overflowing with lush greenery (lkcnhm-08, -12, -16)
  const tiers: { h: number; uMin: number; uMax: number; pods: number }[] = [
    { h: 5.5, uMin: 11.2, uMax: 37.5, pods: 5 },
    { h: 10.6, uMin: 10.8, uMax: 41.8, pods: 6 },
    { h: 15.8, uMin: 10.4, uMax: 45.0, pods: 6 },
    { h: 21.0, uMin: 10.8, uMax: 47.2, pods: 6 },
    { h: 26.2, uMin: 11.5, uMax: 49.0, pods: 5 },
  ];

  for (let ti = 0; ti < tiers.length; ti++) {
    const { h, uMin, uMax, pods } = tiers[ti];
    // Continuous recessed terracotta ledge backing
    b.prism(rect(uMin, uMax, vBack, LV - 4.2), PLAZA + h, PLAZA + h + 1.85, PAL.terracottaDark, {
      top: PAL.foliageDark,
      reach: 'always',
      collide: false,
      occlude: false,
    });

    // Chunky staggered faceted rock-like terracotta planter pods protruding out to the scoop face (lkcnhm-16)
    const span = uMax - uMin;
    const podW = span / pods;
    for (let k = 0; k < pods; k++) {
      const pu0 = uMin + k * podW + 0.35;
      const pu1 = uMin + (k + 1) * podW - 0.35;
      const protrude = (k + ti) % 2 === 0 ? LV - 1.15 : LV - 2.35;
      const podH = 2.05 + ((k * 3 + ti) % 3) * 0.35;
      const surfTone: Surface = (k + ti) % 2 === 0 ? PAL.terracotta : PAL.terracottaDark;
      b.prism(rect(pu0, pu1, LV - 5.2, protrude), PLAZA + h - 0.15, PLAZA + h + podH, surfTone, {
        top: PAL.foliage,
        bottom: PAL.terracottaDark,
        reach: 'always',
        collide: false,
        occlude: false,
      });

      // Lush cascading green foliage cushion crowning & spilling over each terracotta planter (lkcnhm-08, -12, -16)
      const folTop = PLAZA + h + podH + 1.65 + ((k + ti) % 2) * 0.55;
      b.prism(rect(pu0 - 0.25, pu1 + 0.25, LV - 5.4, protrude + 0.55), PLAZA + h + podH - 0.35, folTop, PAL.foliage, {
        top: PAL.foliage,
        bottom: PAL.foliageDark,
        reach: 'always',
        collide: false,
        occlude: false,
      });
      // Cascading vine drapery hanging slightly over front of terracotta box
      if ((k + ti) % 2 === 0) {
        b.prism(rect(pu0 + 0.5, pu1 - 0.4, protrude - 0.2, protrude + 0.65), PLAZA + h + 0.3, PLAZA + h + podH + 0.4, PAL.foliageDark, {
          reach: 'mid',
          collide: false,
          occlude: false,
        });
      }
      // Extra shrub scatter on each ledge for close-up botanical richness
      b.planting(rect(pu0, pu1, LV - 4.8, protrude), { y: PLAZA + h + podH, size: 1.5, density: 0.35 });
    }
  }
}

function buildPlanksAndWindows(b: Builder) {
  // 1. Subtle horizontal concrete plank relief bands on North face (lkcnhm-03, -04, -05)
  for (let h = 4.0; h < 27.5; h += 3.2) {
    const u0 = h > 18 ? 10.5 : 3.2;
    const u1 = h > 19 ? 54.0 : 68.0;
    b.prism(rect(u0, u1, 0.15, 0.6), PLAZA + h, PLAZA + h + 0.22, PAL.rockFacet, {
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
    strut(b, pt3(LU - 0.55, v0, h0), pt3(LU - 0.55, v1, h0 + dh), 0.14, 0.16, PAL.rockFacet, 'near');
    // West face sloping plank line (flush against the middle vertical band u = 1.05)
    strut(b, pt3(1.05, v1, h0), pt3(1.05, v0, h0 + dh), 0.14, 0.16, PAL.rockFacet, 'near');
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
    b.prism(rect(wu - ws / 2, wu + ws / 2, 0.1, 0.85), PLAZA + wh - ws / 2, PLAZA + wh + ws / 2, PAL.signSlate, {
      reach: 'mid',
      collide: false,
      occlude: false,
    });
    b.prism(rect(wu - ws * 0.36, wu + ws * 0.36, 0.05, 0.45), PLAZA + wh - ws * 0.36, PLAZA + wh + ws * 0.36, PAL.ystGlass, {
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
    b.prism(rect(uWall - 0.4, uWall + 0.35, wv - 0.85, wv + 0.85), PLAZA + wh - 0.65, PLAZA + wh + 0.65, PAL.signSlate, {
      reach: 'mid',
      collide: false,
      occlude: false,
    });
    b.prism(rect(uWall + 0.1, uWall + 0.42, wv - 0.55, wv + 0.55), PLAZA + wh - 0.45, PLAZA + wh + 0.45, PAL.ystGlass, {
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
    b.prism(rect(wu - ws / 2, wu + ws / 2, LV - 0.75, LV - 0.15), PLAZA + wh - ws / 2, PLAZA + wh + ws / 2, PAL.signSlate, {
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
    b.prism(rect(uWall - 0.15, uWall + 0.55, wv - 0.65, wv + 0.65), PLAZA + wh - 0.65, PLAZA + wh + 0.65, PAL.signSlate, {
      reach: 'mid',
      collide: false,
      occlude: false,
    });
  }
}

function buildEntranceAndGrounds(b: Builder, site: { ground(x: number, z: number): number }) {
  // 1. Folded white SW entrance canopy (w1169280349, lkcnhm-16.jpg, yst-05.jpg)
  // Footprint sits at west-south corner of the museum along Conservatory Drive:
  // Tilted white roof starts low on the north-west (-361, -554) and rises steeply to a crisp peak
  // at the south-east (-347, -549), then folds straight down into a solid white wing wall with a slanted window slot!
  const cNW: P2 = [-362.0, -555.5]; // low west-north corner
  const cSW: P2 = [-359.0, -564.5]; // low west-south corner (wait: z=-564 is NORTH of z=-554!)
  // Careful with coordinates: z more negative = NORTH!
  // Surveyed w1169280349: v0 (-358.3,-565.0) [N], v1 (-345.5,-558.7) [NE], v2 (-348.4,-550.6) [SE], v3 (-362.0,-554.1) [SW]
  // Looking from lkcnhm-16 camera (-373,-530) looking NE:
  // Left = North-West (-361, -559), Right = South-East (-348, -550)!
  // In lkcnhm-16.jpg: roof starts LOW on the LEFT (NW, y ~ 11.4 m) and rises UP to the PEAK on the RIGHT (SE, y ~ 14.9 m),
  // then folds sharply DOWN on the right side (-348, -550) into a white vertical wing wall down to plaza/ground!
  void cNW;
  void cSW;

  const pNL: P2 = [-359.5, -564.2]; // Left-back (north-west)
  const pFL: P2 = [-362.2, -554.0]; // Left-front (west-south, street edge)
  const pFR: P2 = [-348.2, -549.5]; // Right-front PEAK (south-east, street edge)
  const pNR: P2 = [-345.4, -558.8]; // Right-back PEAK (north-east, towards museum)

  const gStreet = site.ground(-356, -554); // ~7.3 m
  const yLow = gStreet + 4.4; // ~11.7 m (left/west eaves)
  const yPeak = gStreet + 8.1; // ~15.4 m (right/east folded peak)

  // Folded tilted white roof slab
  slopedSlab(
    b,
    [pNL, pFL, pFR, pNR],
    [yLow, yLow + 0.5, yPeak, yPeak - 0.3],
    0.42,
    PAL.canopyWhite,
    PAL.canopyWhite,
    PAL.canopyWhite,
    'always',
  );

  // Folded vertical white wing wall dropping down from the right/SE peak (pFR -> pNR, lkcnhm-16, lkcnhm-08)
  wallBox(b, pFR, pNR, 0, dist2(pFR, pNR), gStreet - 0.4, yPeak - 0.1, -0.45, 0.05, PAL.canopyWhite, 'always', true);
  // Slanted window slot cut through the upper folded wall (represented cleanly with dark sky-glass recess)
  wallBox(b, pFR, pNR, 2.2, 6.2, PLAZA + 1.4, PLAZA + 3.0, -0.5, 0.1, PAL.ystGlass, 'mid');

  // Two slim round white columns supporting the left/west overhang (lkcnhm-16)
  for (const [cx, cz] of [
    [-359.8, -557.2],
    [-356.2, -553.2],
  ] as P2[]) {
    b.column(cx, cz, 0.16, gStreet - 0.4, lerp(yLow, yPeak, 0.35), PAL.canopyWhite, 'mid');
  }

  // Broad grey concrete entrance staircase climbing under the folded canopy from Conservatory Drive up to the plaza (lkcnhm-16, yst-05)
  b.stairs([-354.5, -552.5], [-348.5, -554.5], 6.4, gStreet + 0.05, PLAZA, PAL.ystStone);
  // Central & side slim dark handrails on the stair
  b.railing([[-354.5, -552.5], [-348.5, -554.5]], gStreet + 0.5, 0.95, PAL.railDark);

  // Dark horizontally-ribbed concrete wall flanking the left side of the entrance stair (lkcnhm-16)
  const ribA: P2 = [-361.5, -557.5];
  const ribB: P2 = [-353.5, -562.5];
  wallBox(b, ribA, ribB, 0, dist2(ribA, ribB), gStreet - 0.4, PLAZA + 0.6, -1.8, 0.1, PAL.ribWall, 'mid', true);

  // 2. Roadside dark slate sign: "NUS  LKCNHM | LEE KONG CHIAN NATURAL HISTORY MUSEUM" (lkcnhm-08, -16)
  // Positioned beside Conservatory Drive in front of the south scoop (~(-346, -522)), facing SSW toward camera (-353,-511)
  const sgA: P2 = [-341.2, -523.8]; // Right (east)
  const sgB: P2 = [-349.8, -521.0]; // Left (west) -> edgeNormal(sgA, sgB) points SSW (+z)!
  const sgG = Math.min(site.ground(sgA[0], sgA[1]), site.ground(sgB[0], sgB[1]));
  wallBox(b, sgA, sgB, 0, dist2(sgA, sgB), sgG - 0.3, sgG + 1.55, -0.25, 0.25, PAL.signSlate, 'mid', true);
  wallText(b, sgA, sgB, 'NUS', {
    fromLeft: 0.7,
    y: sgG + 0.85,
    height: 0.32,
    out: 0.27,
    depth: 0.04,
    surface: PAL.signWhite,
    font: 'helvetiker_bold',
    reach: 'mid',
  });
  wallText(b, sgA, sgB, 'LKCNHM', {
    fromLeft: 2.2,
    y: sgG + 0.52,
    height: 0.68,
    out: 0.27,
    depth: 0.04,
    surface: PAL.signWhite,
    font: 'helvetiker_bold',
    reach: 'mid',
  });
  wallText(b, sgA, sgB, 'LEE KONG CHIAN', {
    fromLeft: 6.1,
    y: sgG + 1.0,
    height: 0.17,
    out: 0.27,
    depth: 0.03,
    surface: PAL.signWhite,
    font: 'helvetiker_regular',
    reach: 'near',
  });
  wallText(b, sgA, sgB, 'NATURAL HISTORY', {
    fromLeft: 6.1,
    y: sgG + 0.76,
    height: 0.17,
    out: 0.27,
    depth: 0.03,
    surface: PAL.signWhite,
    font: 'helvetiker_regular',
    reach: 'near',
  });
  wallText(b, sgA, sgB, 'MUSEUM', {
    fromLeft: 6.1,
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
    [LU + 3.0, 12.0],
    [LU + 3.2, 16.5],
    [LU + 3.0, 21.0],
    [LU + 3.2, 25.5],
    [LU + 3.0, 30.0],
    [LU + 3.2, 34.5],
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
