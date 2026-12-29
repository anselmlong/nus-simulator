import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  offset,
  resample,
  spline,
  type P2,
  type Ring,
} from '../../bake/builder.ts';
import { groundRange, PAL, wallBox } from './kit.ts';

/**
 * AS8 — FASS Administration Building (w54583485, Architects 61, c. 2017).
 *
 * Key visual features from as8-02.jpg, as8-01.jpg, as8-kv-02.jpg:
 * - Broadly curved NW Kent Ridge Crescent facade clad in dark blue-grey reflective curtain glass
 *   wrapped tightly by slim horizontal dark-grey metal sunshade fins (~0.9 m vertical pitch).
 * - Dramatic double-height open-air white sky terrace carved out of L4–L5 on the west-central bays,
 *   with slender white cylindrical columns and glass balustrades.
 * - Drop-off canopy 14.5 m long beside the road, open at its east end, with a pale-green glass box as its fascia.
 * - Stepped dark charcoal-grey concrete retaining plinth with galvanized steel railings and tall
 *   white cylindrical pilotis along the west Arts Link slope (as8-kv-02.jpg).
 */

const ID = 'w54583485';
const L1 = 33.6;
/** Kerb end of the canopy nearest the Arts Link corner, the way it runs along the road, and the way back to the building. */
const KERB: P2 = [-474, 33.4],
  ALONG: P2 = [0.933, -0.36],
  BACK: P2 = [0.36, 0.933];
/** The forecourt rises from the kerb, which itself climbs eastwards, to the foyer floor. */
const forecourt = (x: number, z: number) => {
  const kerb = 30.8 + (x + 478) * 0.07,
    d = (x - KERB[0]) * BACK[0] + (z - KERB[1]) * BACK[1];
  return lerp(kerb, L1 - 0.05, Math.max(0, Math.min(1, d / 8)));
};
const APRON: Ring = [
  [-474.3, 33.1],
  [-460.2, 27.6],
  [-452, 22.8],
  [-444, 27],
  [-444, 43.5],
  [-460.5, 39],
  [-474, 35.7],
];

export default defineBuilding({
  id: 'fass-as8',
  replaces: [ID],
  // w876473740 is a closed-loop OSM covered way tracing AS8's drop-off perimeter that cuts across the open road & porte-cochere in as8-02.jpg
  replacesRoads: ['w876473740'],
  sources: [
    'dossiers/fass/as8-02.jpg: NW curved curtain-glass facade, horizontal pinstripe fins, carved L4-L5 white sky terrace, pale-green glass porte-cochere canopy, drop-off apron & bollards',
    'dossiers/fass/as8-01.jpg: Kent Ridge Crescent approach, broad curve & roofline',
    'dossiers/fass/as8-kv-02.jpg: west Arts Link stepped dark charcoal retaining plinth, galvanized railing, white cylindrical pilotis & overhanging soffit',
    'Architects 61 project brief (a61.com.sg/projects/nus-as8): 7 storeys (double-vol L1+mezz + 6 upper floors), 10,359 m2 GFA',
    'OSM w54583485 footprint (79.3 x 56.9 m, 7 levels, 28.5 m)',
  ],
  guesses: [
    'south courtyard elevation facing AS1 and east elevation facing Central Library repeat the dark glass + horizontal fin cladding',
    'exact depth of the L4-L5 sky terrace cutout (~5.5 m) and interior planting',
    'rooftop plant enclosure layout behind the louvred parapet',
  ],
  grades: [{ ring: APRON, y: forecourt, falloff: 2.5 }],
  paving: [APRON],
  build(b, site) {
    const def = site.def(ID);
    const raw = clean(def.poly);
    const g = groundRange(site, raw);

    // Build a smooth curved NW Kent Ridge Crescent facade while anchoring E, S, W edges to the OSM footprint.
    // Raw vertices of w54583485 (verified from world.json):
    // NW corners: (-485.7, 33.9) -> (-465.1, 39.8) -> (-426.5, 52.1) -> (-418.4, 54.9)
    // E edge: (-418.4, 54.9) -> (-423.4, 69.7) -> (-430.7, 90.7)
    // S edge: (-430.7, 90.7) -> (-489.8, 70.1) -> (-497.7, 67.1)
    // W edge: (-497.7, 67.1) -> (-485.7, 33.9)
    const nwArc = spline(
      [
        [-485.7, 33.9],
        [-474.0, 35.8],
        [-460.5, 39.2],
        [-445.0, 44.3],
        [-430.5, 49.8],
        [-418.4, 54.9],
      ],
      3,
    );
    const upperRing = clean([
      ...nwArc,
      [-423.4, 69.7],
      [-430.7, 90.7],
      [-489.8, 70.1],
      [-497.7, 67.1],
    ]);

    // Ground rises from 27.5 m (SW corner) & 30.2 m (NW corner) to 34.5 m (dropoff) & 40.0 m (E/S).
    // Level 1 drop-off lobby sits at y = 33.6 m; west stepped plinth bridges down to y = 27.0 m.
    const yPlinthBase = g.min - 1.5;
    const yL1 = L1; // Main NW Kent Ridge Crescent foyer & drop-off apron level
    const yL2 = 40; // Double-volume L1 foyer + mezzanine (40.0 m — matches uphill E/S ground!)
    const floorH = 3.9; // 6 upper floors (L2..L7): 40.0 -> 63.4 m (+1.5 m parapet = 64.9 m)
    const yL4 = yL2 + 2 * floorH; // 47.8 m: floor of the carved double-height sky terrace (L4-L5)
    const yL6 = yL2 + 4 * floorH; // 55.6 m: soffit above the sky terrace
    const yRoof = yL2 + 6 * floorH; // 63.4 m
    const yParapet = yRoof + 1.4; // 64.8 m

    // --- 1. West stepped dark charcoal retaining plinth & cylindrical pilotis (as8-kv-02.jpg) ---
    // Full solid foundation core seated well below lowest ground everywhere
    const corePodium = offset(upperRing, -4.5);
    b.prism(corePodium, yPlinthBase, yL2, PAL.whiteWall, { top: false });

    // Dark charcoal stepped retaining tiers along the west Arts Link face (-497.7,67.1) -> (-485.7,33.9)
    const wA: P2 = [-497.7, 67.1];
    const wB: P2 = [-485.7, 33.9];
    for (let step = 0; step < 5; step++) {
      const yTop = lerp(29.0, yL1 - 0.1, step / 4);
      const out = 0.3 - step * 0.55; // the drive below runs along the outline (OSM w597137341)
      wallBox(b, wA, wB, 0.0, 35.3, yPlinthBase, yTop, -4.5, out, PAL.plinthDark, 'mid', true);
    }
    // Galvanized vertical-bar railing along top of west charcoal plinth
    const wN = edgeNormal(wA, wB);
    const wRail: P2[] = [
      [wA[0] + wN[0] * 0.4, wA[1] + wN[1] * 0.4],
      [wB[0] + wN[0] * 0.4, wB[1] + wN[1] * 0.4],
    ];
    b.railing(wRail, yL1 - 0.1, 1.15, PAL.steelGalv, null, false);

    // Tall white cylindrical pilotis along the west & NW lower undercroft supporting the L2 overhang
    for (let i = 0; i <= 4; i++) {
      const t = 0.08 + 0.84 * (i / 4);
      const px = lerp(wA[0], wB[0], t) - wN[0] * 1.4;
      const pz = lerp(wA[1], wB[1], t) - wN[1] * 1.4;
      b.column(px, pz, 0.42, yL1 - 0.5, yL2 + 0.1, PAL.piloWhite, 'far');
    }
    // Recessed dark curved glazing tucked under the west overhang
    b.glazing(
      [
        [wA[0] - wN[0] * 3.8, wA[1] - wN[1] * 3.8],
        [wB[0] - wN[0] * 3.8, wB[1] - wN[1] * 3.8],
      ],
      {
        y0: yL1 - 0.2,
        y1: yL2,
        bay: 2.2,
        glass: PAL.glassDark,
        mullion: { width: 0.08, depth: 0.1, surface: PAL.metalDark },
        transoms: [yL1 + 2.8],
        reach: 'mid',
      },
    );

    // --- 2. Level 1 NW foyer, white podium walls, drop-off apron & cantilevered pale-green glass canopy (as8-02.jpg) ---
    // Podium white walls along NW & E/S
    b.prism(offset(upperRing, -1.6), yPlinthBase, yL2, PAL.whiteWall, {
      top: false,
      bottom: false,
      reach: 'always',
    });
    // Crisp dark foyer doors & glazing band on NW L1 face (behind the porte-cochere; east flank stays crisp white render per as8-02.jpg)
    const nwL1 = offset(nwArc, -1.55);
    b.glazing(nwL1.slice(2, 8), {
      y0: yL1 + 0.1,
      y1: yL1 + 3.8,
      bay: 2.0,
      glass: PAL.glassDark,
      mullion: { width: 0.08, depth: 0.1, surface: PAL.metalDark },
      transoms: [yL1 + 2.5],
      reach: 'near',
    });

    // Drop-off canopy (as8-02.jpg): size from a 1.7 m pedestrian at its near leg, 14.5 m long and 5 m to the top.
    // It runs beside the road, its far end tucked under the building, its long glass face to the kerb.
    const at = (u: number, v: number): P2 => [
      KERB[0] + ALONG[0] * u + BACK[0] * v,
      KERB[1] + ALONG[1] * u + BACK[1] * v,
    ];
    const outer = clean([at(0, 0), at(14.5, 0), at(14.5, 5), at(0, 5)]);
    const y0 = yL1 + 3.4,
      y1 = y0 + 2.2;
    b.prism(outer, y0, y0 + 0.25, PAL.whiteWall, { bottom: PAL.soffitLight, reach: 'always', collide: false });
    b.prism(outer, y1 - 0.25, y1, PAL.whiteWall, { top: PAL.roofDeck, bottom: PAL.soffitLight, collide: false });
    // Green glass on the long sides; the east end is an open white frame
    for (const v of [0.05, 4.95])
      b.glazing(v < 1 ? [at(14.3, v), at(0.2, v)] : [at(0.2, v), at(14.3, v)], {
        y0: y0 + 0.25,
        y1: y1 - 0.25,
        bay: 1.5,
        glass: PAL.glassCanopyGreen,
        mullion: { width: 0.07, depth: 0.08, surface: PAL.metalLight },
        reach: 'always',
        collide: false,
      });
    b.prism([at(0, 0), at(0.2, 0), at(0.2, 5), at(0, 5)], y0, y1, PAL.whiteWall, { collide: false });
    for (const [u, v] of [
      [14.2, 0.3],
      [14.2, 4.7],
      [9.6, 0.3],
      [5, 0.3],
      [0.4, 0.3],
    ] as const) {
      const p = at(u, v);
      b.box([p[0], site.ground(p[0], p[1]) - 0.5, p[1]], [0.4, y1 - site.ground(p[0], p[1]) + 0.4, 0.4], PAL.whiteWall, {
        yaw: Math.atan2(ALONG[1], ALONG[0]),
        reach: 'always',
      });
    }
    // Steel bollards with a yellow band on the kerb line, clear of the canopy legs
    for (const u of [11.5, 14.8, 17.4, 20, 22.6]) {
      const [bx, bz] = at(u, -0.5);
      const by = site.ground(bx, bz);
      b.column(bx, bz, 0.1, by - 0.2, by + 0.95, PAL.steelGalv, 'near');
      b.column(bx, bz, 0.105, by + 0.72, by + 0.84, PAL.bollardYellow, 'near');
    }

    // --- 3. Upper 6 floors (L2..L7): sweeping dark blue-grey curtain glass + tight horizontal pinstripe fins ---
    // Overhanging white soffit slab at L2 (yL2)
    b.prism(offset(upperRing, 0.2), yL2 - 0.45, yL2 + 0.05, PAL.whiteWall, {
      bottom: PAL.soffitLight,
      reach: 'always',
    });

    // Identify the carved L4–L5 white open-air sky terrace span on the west-central NW curve (as8-02.jpg)
    // nwArc has 16 points (indices 0..15) going from west (-485.7,33.9) to east (-418.4,54.9).
    // In as8-02 it opens beside the west corner: only a sliver of glass is left between it and the west corner.
    const cutStart = 1;
    const cutEnd = 5;

    // Build upperRing WITH the sky terrace recess for L4–L5, and full upperRing for L2–L3 and L6–L7
    const recessDepth = 5.4;
    const recessedNw: P2[] = nwArc.map((p, i) => {
      if (i < cutStart || i > cutEnd) return p;
      const prev = nwArc[Math.max(0, i - 1)];
      const next = nwArc[Math.min(nwArc.length - 1, i + 1)];
      const n = edgeNormal(prev, next);
      return [p[0] - n[0] * recessDepth, p[1] - n[1] * recessDepth];
    });
    const l45Ring = clean([
      ...nwArc.slice(0, cutStart + 1),
      ...recessedNw.slice(cutStart, cutEnd + 1),
      ...nwArc.slice(cutEnd),
      [-423.4, 69.7],
      [-430.7, 90.7],
      [-489.8, 70.1],
      [-497.7, 67.1],
    ]);

    // Helper: wrap a closed ring in AS8's dark curtain glass + crisp tight horizontal dark metal sunshade fins
    const cladCurtain = (ring: Ring, y0: number, y1: number, skipSegment?: (a: P2, b: P2) => boolean) => {
      // Backing solid shell slightly inset so interiors are dark and watertight
      b.prism(offset(ring, -0.35), y0, y1, PAL.glassAs8, { top: false, bottom: false, reach: 'always' });

      // Glazing per edge (skipping recessed sky-terrace white walls if requested)
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const c = ring[(i + 1) % ring.length];
        if (skipSegment && skipSegment(a, c)) continue;
        b.glazing([a, c], {
          y0,
          y1,
          bay: 1.8,
          glass: PAL.glassAs8,
          mullion: { width: 0.06, depth: 0.08, surface: PAL.metalDark },
          reach: 'always',
        });
      }

      // Tight horizontal metal sunshade fins (~1.3 m spacing, reading as signature horizontal pinstripes in as8-02.jpg)
      const nFins = Math.max(1, Math.round((y1 - y0) / 1.3));
      for (let k = 0; k <= nFins; k++) {
        const fy = lerp(y0 + 0.15, y1 - 0.15, k / nFins);
        const thick = k % 3 === 0 ? 0.24 : 0.12; // Stronger slab-edge band every floor
        const depth = k % 3 === 0 ? 0.42 : 0.28;
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i];
          const c = ring[(i + 1) % ring.length];
          if (skipSegment && skipSegment(a, c)) continue;
          const L = dist2(a, c);
          wallBox(b, a, c, 0, L, fy, fy + thick, 0.04, 0.04 + depth, PAL.metalDark, k % 3 === 0 ? 'far' : 'near');
        }
      }
    };

    // L2–L3 full sweeping curved volume
    cladCurtain(upperRing, yL2, yL4);

    // L4–L5 volume with carved double-height white sky terrace
    const terracePts = recessedNw.slice(cutStart, cutEnd + 1);
    const isTerraceEdge = (a: P2, c: P2) => {
      // Only skip edges belonging to the recessed pocket back wall or its two cheek walls
      const onCut = (p: P2) =>
        terracePts.some((q) => dist2(p, q) < 0.25) ||
        dist2(p, nwArc[cutStart]) < 0.25 ||
        dist2(p, nwArc[cutEnd]) < 0.25;
      // Exclude the outer edges leaving cutStart/cutEnd along the main curved facade
      const bothInCut = onCut(a) && onCut(c);
      if (!bothInCut) return false;
      const isOuterJoin =
        (dist2(a, nwArc[cutStart]) < 0.25 && dist2(c, nwArc[cutStart - 1]) < 0.25) ||
        (dist2(c, nwArc[cutStart]) < 0.25 && dist2(a, nwArc[cutStart - 1]) < 0.25) ||
        (dist2(a, nwArc[cutEnd]) < 0.25 && dist2(c, nwArc[cutEnd + 1]) < 0.25) ||
        (dist2(c, nwArc[cutEnd]) < 0.25 && dist2(a, nwArc[cutEnd + 1]) < 0.25);
      return !isOuterJoin;
    };
    cladCurtain(l45Ring, yL4, yL6, isTerraceEdge);

    // Crisp white back wall, cheek walls, floor deck, and soffit of the carved double-height L4–L5 sky terrace!
    const terraceRing = clean([...nwArc.slice(cutStart, cutEnd + 1), ...terracePts.slice().reverse()]);
    b.prism(terraceRing, yL4, yL4 + 0.05, PAL.whiteWall, {
      top: PAL.paverGrey,
      bottom: PAL.soffitLight,
      reach: 'always',
    });
    b.prism(terraceRing, yL6 - 0.35, yL6, PAL.whiteWall, {
      top: false,
      bottom: PAL.whiteWall,
      reach: 'always',
    });
    // White back & side walls of the sky terrace + recessed inner glazing
    for (let i = 0; i < terracePts.length - 1; i++) {
      const a = terracePts[i];
      const c = terracePts[i + 1];
      wallBox(b, a, c, 0, dist2(a, c), yL4, yL6, -0.4, 0.2, PAL.whiteWall, 'always');
    }
    // Lower glazed office strip inside the sky terrace (visible behind white columns in as8-02.jpg)
    b.glazing(offset(terracePts, 0.35), {
      y0: yL4 + 0.1,
      y1: yL4 + floorH - 0.2,
      bay: 1.8,
      glass: PAL.glassClear,
      mullion: { width: 0.06, depth: 0.08, surface: PAL.metalLight },
      reach: 'mid',
    });
    // Cheek walls closing left and right sides of the cutout in crisp white
    for (const [pOut, pIn] of [
      [nwArc[cutStart], recessedNw[cutStart]],
      [recessedNw[cutEnd], nwArc[cutEnd]],
    ] as const) {
      wallBox(b, pOut, pIn, 0, dist2(pOut, pIn), yL4, yL6, -0.35, 0.35, PAL.whiteWall, 'always');
    }
    // Slender round white columns along the outer lip of the carved sky terrace + glass balustrade
    const terraceEdge = nwArc.slice(cutStart, cutEnd + 1);
    for (const p of resample(terraceEdge, 8, false)) {
      b.column(p[0], p[1], 0.24, yL4, yL6, PAL.piloWhite, 'far');
    }
    b.railing(terraceEdge, yL4 + 0.05, 1.15, PAL.metalLight, PAL.glassBalustrade, false);

    // L6–L7 upper sweeping curved volume bridging over the sky terrace
    cladCurtain(upperRing, yL6, yRoof);

    // --- 4. Roof & dark continuous louvred parapet (as8-02.jpg) ---
    b.roof(upperRing, yRoof, yParapet - yRoof, PAL.roofDeck, PAL.metalDark);
    for (let i = 0; i < upperRing.length; i++) {
      const a = upperRing[i];
      const c = upperRing[(i + 1) % upperRing.length];
      wallBox(b, a, c, 0, dist2(a, c), yRoof, yParapet, 0.02, 0.24, PAL.louvreDark, 'far');
    }
    b.roofPlant(offset(upperRing, -3), yRoof, PAL.louvreGrey);
  },
});
