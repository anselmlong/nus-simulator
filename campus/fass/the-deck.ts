import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  inside,
  lerp,
  offset,
  type P2,
  type P3,
} from '../../bake/builder.ts';
import { circleRing, groundRange, PAL, strut, wallBox } from './kit.ts';

/**
 * The Deck — FASS Canteen (w140087193), with full walk-in circular atrium interior.
 *
 * Synthesizes:
 * - the-deck-as4-01.jpg (2023): sweeping curved white west pavilion wing, open-air white colonnade
 *   of cylindrical columns facing AS4, solid white curved service wing with dark-grey top vent louvres.
 * - the-deck-01.jpg, the-deck-02.jpg, the-deck-04.jpg (2008 & 2024): circular double-height central
 *   atrium, concentric curved white ring beams, raised circular clerestory lantern ringed with grey
 *   horizontal louvres & overhead skylight, tall white cylindrical columns with cream lower bumper
 *   sleeves, glazed upper air-con mezzanine with bold dark-navy `THE DECK` sign, diagonal escalator,
 *   stepped beige-tiled floor transitions with stainless handrails, perimeter maroon-header food stalls,
 *   grey laminate tables & dark stools.
 * - the-deck-03.jpg (2006) & old canteens.ts: east/SE rough dark face-brick hillside walls, wide
 *   overhanging eaves with clerestory louvres, SE open balcony ~8 m above Computing Drive with railed
 *   stair down to the road.
 */

const ID = 'w140087193';

const CENTER: P2 = [-435.5, 213.5];

/** Build an arc polyline of points around CENTER from a0 to a1 (radians, 0 = +x east, pi/2 = +z south). */
function arcPts(r: number, a0: number, a1: number, segs: number): P2[] {
  const pts: P2[] = [];
  for (let i = 0; i <= segs; i++) {
    const a = lerp(a0, a1, i / segs);
    pts.push([CENTER[0] + Math.cos(a) * r, CENTER[1] + Math.sin(a) * r]);
  }
  return pts;
}

/** Build an annular sector ring between rIn and rOut from angle a0 to a1. */
function sectorRing(rIn: number, rOut: number, a0: number, a1: number, segs = 14): P2[] {
  return clean([...arcPts(rOut, a0, a1, segs), ...arcPts(rIn, a1, a0, segs)]);
}

export default defineBuilding({
  id: 'fass-the-deck',
  replaces: [ID],
  sources: [
    'dossiers/fass/the-deck-as4-01.jpg: 2023 curved white west service wing with dark louvered vent strip, open-air white colonnade facing AS4, ornamental palms',
    'dossiers/fass/the-deck-01.jpg: 2024 circular double-height clerestory atrium, concentric white ring beams, tall columns with cream sleeves, `THE DECK` glazed mezzanine, maroon-header stalls, stainless step handrails, beige floor tiles',
    'dossiers/fass/the-deck-02.jpg: 2024 dining hall seating & stall row',
    'dossiers/fass/the-deck-04.jpg: 2008 diagonal escalator ascending to glazed air-con mezzanine & skylight rings',
    'dossiers/fass/the-deck-03.jpg: 2006 east/SE hillside rough face-brick walls, wide overhanging fascia & slatted clerestory louvres',
    'old-src/src/landmarks/canteens.ts: hillside terraced deck levels, SE Computing Drive balcony (~8 m above road) & two-flight railed road stair',
    'OSM w140087193 footprint (63.9 x 60.0 m)',
  ],
  guesses: [
    'east hillside retaining wall retains rough dark face-brick from 2006 photo',
    'exact interior stall layout (9 stalls arranged radially along east/NE perimeter) and table grid',
    'flat metal membrane outer roof deck outside the circular clerestory lantern',
  ],
  grades: [
    // Level the main central dining hall floor so the hillside never pokes through the circular atrium
    {
      ring: circleRing(CENTER[0], CENTER[1], 21.5, 20),
      y: 39.65,
      falloff: 5.5,
    },
  ],
  clearTrees: [
    // Keep the canteen interior & curved west service-road frontage clear of generic trees
    [
      [-470, 184],
      [-401, 184],
      [-401, 248],
      [-470, 248],
    ],
  ],
  build(b, site) {
    const def = site.def(ID);
    const fp = clean(def.poly);
    const g = groundRange(site, fp);

    // Key floor & roof elevations:
    // West/NW service road sits at ~39.6..40.2 m; north edge ~41.0 m; SE road (-414, 258) at 29.5 m.
    const yBase = g.min - 2.0;
    const yMain = 39.8; // Main circular atrium & west colonnade walk-in floor
    const yUpper = 41.0; // North upper terrace (stepped down 1.2 m to yMain with stainless handrails!)
    const yBalc = 37.8; // South-east balcony terrace overlooking Computing Drive (~8.3 m above road)
    const yMezz = 43.3; // Upper glazed air-con mezzanine floor (3.5 m above yMain)
    const yCeil = 44.8; // Outer pavilion ceiling soffit (5.0 m above yMain)
    const yRoof = 45.4; // Outer pavilion roof top
    const yDrumBot = 45.2; // Raised circular clerestory lantern drum base
    const yDrumTop = 48.2; // Top of circular clerestory lantern drum (~8.4 m above yMain)

    // --- 1. Terraced walkable floors & retaining plinths ---
    // Main footprint floor slab at yMain (seated down below ground on all sides)
    b.prism(fp, yBase, yMain, PAL.concrete, { top: PAL.tileBeige, reach: 'always' });

    // North upper terrace band (z < 199.5 inside fp) stepping up 1.2 m toward AS1/LT 9
    const upperBand = clean([
      [-463.0, 198.5],
      [-455.8, 194.3],
      [-447.1, 188.3],
      [-436.4, 184.7],
      [-428.9, 186.8],
      [-419.6, 191.9],
      [-415.5, 196.4],
      [-409.0, 191.9],
      [-404.0, 199.5],
      [-459.0, 199.5],
    ]);
    b.prism(upperBand, yMain - 0.1, yUpper, PAL.concrete, { top: PAL.tileBeige, reach: 'mid' });
    // Two wide walkable stairs with stainless tubular handrails connecting north upper terrace down to yMain (the-deck-01.jpg)
    for (const sx of [-446.5, -425.0]) {
      b.stairs([sx, 202.2], [sx, 199.5], 3.4, yMain, yUpper, PAL.tileBeige);
      for (const side of [-1.8, 1.8]) {
        b.railing(
          [
            [sx + side, 202.2],
            [sx + side, 199.5],
          ],
          yMain + 0.55,
          0.95,
          PAL.steelGalv,
          null,
          false,
        );
      }
    }
    // Stainless safety handrails along the stepped terrace drop between the stairs (the-deck-01.jpg bottom-left)
    b.railing(
      [
        [-456.0, 199.6],
        [-448.5, 199.6],
      ],
      yUpper,
      1.0,
      PAL.steelGalv,
      null,
      false,
    );
    b.railing(
      [
        [-444.5, 199.6],
        [-427.0, 199.6],
      ],
      yUpper,
      1.0,
      PAL.steelGalv,
      null,
      false,
    );
    b.railing(
      [
        [-423.0, 199.6],
        [-410.0, 199.6],
      ],
      yUpper,
      1.0,
      PAL.steelGalv,
      null,
      false,
    );

    // South-east open balcony terrace overlooking Computing Drive (canteens.ts)
    const balcPoly = clean([
      [-454.0, 234.0],
      [-412.5, 231.5],
      [-417.9, 239.7],
      [-426.5, 242.9],
      [-439.6, 244.7],
      [-449.5, 242.3],
    ]);
    b.prism(balcPoly, yBase, yBalc, PAL.brickDark, { top: PAL.tileBeige, reach: 'always' });
    // Walkable stair from main hall down to SE balcony
    b.stairs([-432.0, 236.2], [-432.0, 232.2], 3.6, yBalc, yMain, PAL.tileBeige);
    // Railing along the south balcony rim
    b.railing(
      [
        [-449.5, 242.0],
        [-439.6, 244.4],
        [-426.5, 242.6],
        [-417.9, 239.4],
        [-413.0, 233.5],
      ],
      yBalc,
      1.08,
      PAL.steelGalv,
      null,
      false,
    );
    // SE road landing & two-flight railed stair down to Computing Drive (from canteens.ts)
    const landing = clean([
      [-409.5, 237.0],
      [-410.9, 235.4],
      [-414.3, 235.4],
      [-411.6, 232.2],
      [-408.0, 234.4],
    ]);
    b.prism(landing, yBalc - 0.35, yBalc, PAL.concrete, { bottom: PAL.soffitLight, reach: 'mid' });
    const gFoot = site.ground(-421.5, 245.8);
    const yMidStair = lerp(gFoot, yBalc, 0.5);
    b.stairs([-415.8, 241.0], [-410.5, 236.5], 2.2, yMidStair, yBalc, PAL.concrete);
    b.stairs([-421.5, 245.8], [-416.8, 241.8], 2.2, gFoot, yMidStair, PAL.concrete);

    // --- 2. Outer pavilion roof with huge circular central atrium hole & overhanging eaves ---
    const atriumHole = circleRing(CENTER[0], CENTER[1], 12.2, 24);
    const roofOuter = offset(fp, 0.9);
    // Keeps the camera of someone walking inside below the ceiling.
    b.floor(fp, yCeil, [atriumHole]);
    b.prism(roofOuter, yCeil, yRoof, PAL.whiteWall, {
      holes: [atriumHole],
      top: PAL.roofDeck,
      bottom: PAL.whiteWall,
      reach: 'always',
      collide: false,
    });
    // Warm tan-grey outer fascia trim along east/south overhanging eaves (the-deck-03.jpg)
    for (let i = 7; i <= 17; i++) {
      const a = roofOuter[i % roofOuter.length];
      const c = roofOuter[(i + 1) % roofOuter.length];
      wallBox(b, a, c, 0, dist2(a, c), yCeil - 0.15, yRoof + 0.15, 0.01, 0.25, PAL.roofTan, 'mid');
    }

    // --- 3. Iconic circular double-height central atrium, clerestory lantern & skylight (the-deck-01.jpg, 04.jpg) ---
    // Concentric white concrete atrium fascia ring framing the circular ceiling opening
    const outerAtriumRing = circleRing(CENTER[0], CENTER[1], 13.0, 24);
    b.prism(outerAtriumRing, yCeil - 0.55, yRoof + 0.15, PAL.whiteWall, {
      holes: [atriumHole],
      top: PAL.whiteWall,
      bottom: PAL.whiteWall,
      reach: 'always',
      collide: false,
    });

    // Raised circular clerestory lantern drum with horizontal grey ventilation louvres all around (the-deck-01.jpg)
    const drumOut = circleRing(CENTER[0], CENTER[1], 12.6, 24);
    const drumIn = circleRing(CENTER[0], CENTER[1], 11.7, 24);
    // Horizontal grey ventilation louvre blades wrapping the circular lantern drum (y = 45.4..47.4 m)
    for (let k = 0; k < 5; k++) {
      const ly = yDrumBot + 0.35 + k * 0.38;
      b.prism(drumOut, ly, ly + 0.12, PAL.louvreGrey, {
        holes: [drumIn],
        top: PAL.louvreGrey,
        bottom: PAL.louvreGrey,
        reach: 'mid',
        collide: false,
        occlude: false,
      });
    }
    // Crisp white top curved fascia beam crowning the circular lantern drum (y = 47.3..48.2 m)
    b.prism(circleRing(CENTER[0], CENTER[1], 12.9, 24), yDrumTop - 0.85, yDrumTop, PAL.whiteWall, {
      holes: [circleRing(CENTER[0], CENTER[1], 11.6, 24)],
      top: PAL.roofDeck,
      bottom: PAL.whiteWall,
      reach: 'always',
      collide: false,
    });

    // Concentric inner suspended white circular skylight ring & luminous glazed skylight roof (the-deck-01.jpg, 04.jpg)
    const skyMidOut = circleRing(CENTER[0], CENTER[1], 12.8, 24);
    const skyMidIn = circleRing(CENTER[0], CENTER[1], 8.2, 24);
    b.prism(skyMidOut, yDrumTop - 0.25, yDrumTop + 0.18, PAL.whiteWall, {
      holes: [skyMidIn],
      top: PAL.roofDeck,
      bottom: PAL.whiteWall,
      reach: 'always',
      collide: false,
    });
    // Inner decorative white concrete suspended ring beam (R = 6.2..7.6 m, clearly visible in the-deck-01.jpg)
    b.prism(circleRing(CENTER[0], CENTER[1], 7.6, 20), yDrumTop - 0.85, yDrumTop - 0.15, PAL.whiteWall, {
      holes: [circleRing(CENTER[0], CENTER[1], 6.4, 20)],
      top: PAL.whiteWall,
      bottom: PAL.whiteWall,
      reach: 'mid',
      collide: false,
      occlude: false,
    });
    // Translucent bright skylight cap over the center (R = 8.4 m) + radial white ceiling beams
    const skyGlass = { mat: 'glass' as const, hex: '#bfd6e4' };
    const skyGlow = { mat: 'render' as const, hex: '#e6eff4' };
    b.prism(circleRing(CENTER[0], CENTER[1], 8.4, 20), yDrumTop + 0.12, yDrumTop + 0.28, skyGlass, {
      top: skyGlass,
      bottom: skyGlow,
      reach: 'mid',
      collide: false,
      occlude: false,
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const p0: P3 = [CENTER[0] + Math.cos(a) * 6.8, yDrumTop - 0.35, CENTER[1] + Math.sin(a) * 6.8];
      const p1: P3 = [CENTER[0] + Math.cos(a) * 12.0, yDrumTop - 0.35, CENTER[1] + Math.sin(a) * 12.0];
      strut(b, p0, p1, 0.28, 0.52, PAL.whiteWall, 'mid');
    }

    // Tall white cylindrical columns ringing the circular atrium, with warm cream lower bumper sleeves (the-deck-01.jpg)
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.18;
      const cx = CENTER[0] + Math.cos(a) * 11.5;
      const cz = CENTER[1] + Math.sin(a) * 11.5;
      const colBase = cz < 199.5 ? yUpper : yMain;
      b.column(cx, cz, 0.36, colBase, yDrumTop - 0.1, PAL.piloWhite, 'always');
      b.column(cx, cz, 0.385, colBase, colBase + 2.1, PAL.columnCream, 'near');
    }
    // Outer ring of cylindrical columns supporting the wide pavilion roof
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.1;
      const cx = CENTER[0] + Math.cos(a) * 18.6;
      const cz = CENTER[1] + Math.sin(a) * 18.6;
      if (!inside(fp, cx, cz)) continue;
      const colBase = cz < 199.5 ? yUpper : cz > 233 ? yBalc : yMain;
      b.column(cx, cz, 0.28, colBase, yCeil + 0.1, PAL.piloWhite, 'mid');
    }

    // --- 4. West / NW sweeping curved white pavilion wing & open-air colonnade (the-deck-as4-01.jpg) ---
    // SW curved solid white service wing right along the AS4-Deck service lane: e18..e19 (-456.7,237.9)->(-466.8,229.8)->(-457.6,219.4)
    const swWallPts: P2[] = [
      [-456.7, 237.9],
      [-466.8, 229.8],
      [-457.6, 219.4],
    ];
    for (let i = 0; i < swWallPts.length - 1; i++) {
      const a = swWallPts[i];
      const c = swWallPts[i + 1];
      const L = dist2(a, c);
      // Crisp white rendered curved service wall (the-deck-as4-01.jpg right)
      wallBox(b, a, c, 0, L, yBase, yCeil - 1.25, -0.5, 0.35, PAL.whiteWall, 'always', true);
      // Continuous dark-grey horizontal louvered vent strip crowning the white wall (recessed cleanly behind fascia lip)
      wallBox(b, a, c, 0, L, yCeil - 1.25, yCeil - 0.05, -0.35, 0.24, PAL.louvreDark, 'far', false);
      // White top parapet fascia
      wallBox(b, a, c, 0, L, yCeil - 0.05, yRoof + 0.3, -0.45, 0.45, PAL.whiteWall, 'always', false);
    }
    // Ornamental slender palms planted cleanly in the grass verge along the curved white SW service wall (the-deck-as4-01.jpg), clear of the asphalt service lane
    for (const [px, pz, r] of [
      [-463.8, 233.4, 2.2],
      [-460.8, 235.8, 2.3],
      [-458.0, 237.6, 2.1],
    ] as const) {
      b.tree({ x: px, z: pz, radius: r, species: 'palm' });
    }

    // NW sweeping open-air white colonnade facing AS4's circular canopy (e20..e22: open walk-in entrance!)
    const nwColonnadePts: P2[] = [
      [-457.6, 219.4],
      [-459.9, 212.3],
      [-462.4, 205.9],
      [-465.3, 197.9],
    ];
    for (let i = 0; i < nwColonnadePts.length - 1; i++) {
      const a = nwColonnadePts[i];
      const c = nwColonnadePts[i + 1];
      const L = dist2(a, c);
      // Crisp white curved fascia beam over the open colonnade (the-deck-as4-01.jpg center-right)
      wallBox(b, a, c, 0, L, yCeil - 0.65, yRoof + 0.35, -0.45, 0.55, PAL.whiteWall, 'always', false);
      // Slender white cylindrical colonnade columns (~4.0 m pitch, completely open between them to walk in!)
      const nCols = Math.max(2, Math.round(L / 4.0));
      for (let k = 0; k <= nCols; k++) {
        const px = lerp(a[0], c[0], k / nCols);
        const pz = lerp(a[1], c[1], k / nCols);
        b.column(px, pz, 0.24, yBase, yCeil - 0.5, PAL.piloWhite, 'far');
      }
    }

    // --- 5. Glazed upper air-con mezzanine + bold `THE DECK` sign + diagonal escalator (the-deck-01.jpg, 04.jpg) ---
    // Mezzanine deck wraps the north-west quadrant of the atrium (angles 205..272 deg, R = 11.8..20.8 m)
    const mezzA0 = (205 * Math.PI) / 180;
    const mezzA1 = (272 * Math.PI) / 180;
    const mezzDeck = sectorRing(11.8, 20.8, mezzA0, mezzA1, 10);
    b.prism(mezzDeck, yMezz - 0.95, yMezz + 0.05, PAL.whiteWall, {
      top: PAL.tileBeige,
      bottom: PAL.whiteWall,
      reach: 'always',
      collide: false,
    });
    // Glazed air-con mezzanine front curtain wall & railing overlooking the central circular atrium
    const mezzArc = arcPts(11.95, mezzA0, mezzA1, 10);
    b.glazing(mezzArc, {
      y0: yMezz + 0.05,
      y1: yDrumBot + 1.2,
      bay: 1.8,
      glass: PAL.glassClear,
      mullion: { width: 0.06, depth: 0.08, surface: PAL.metalLight },
      transoms: [yMezz + 1.15],
      reach: 'mid',
      collide: false,
    });
    // Bold dark-navy raised uppercase `THE DECK` lettering on the crisp white mezzanine fascia beam (the-deck-01.jpg)
    const signMidA = (242 * Math.PI) / 180;
    const signCenter: P2 = [
      CENTER[0] + Math.cos(signMidA) * 11.4,
      CENTER[1] + Math.sin(signMidA) * 11.4,
    ];
    const signAlong: P2 = [-Math.sin(signMidA), Math.cos(signMidA)];
    b.text('THE DECK', {
      at: [signCenter[0] - signAlong[0] * 2.3, yMezz - 0.72, signCenter[1] - signAlong[1] * 2.3],
      along: signAlong,
      height: 0.54,
      surface: PAL.signNavy,
      depth: 0.08,
      spacing: 1.06,
      reach: 'mid',
    });

    // Diagonal escalator ascending from main dining hall floor up to the glazed mezzanine (the-deck-04.jpg)
    const escBot: P2 = [CENTER[0] - 7.8, CENTER[1] + 2.2];
    const escTop: P2 = [CENTER[0] - 12.2, CENTER[1] - 4.0];
    const escLen = dist2(escBot, escTop);
    const escDir: P2 = [(escTop[0] - escBot[0]) / escLen, (escTop[1] - escBot[1]) / escLen];
    const escPerp: P2 = [-escDir[1], escDir[0]];
    b.stairs(escBot, escTop, 1.35, yMain, yMezz, PAL.metalDark);
    for (const side of [-0.75, 0.75]) {
      const p0: P3 = [escBot[0] + escPerp[0] * side, yMain + 0.55, escBot[1] + escPerp[1] * side];
      const p1: P3 = [escTop[0] + escPerp[0] * side, yMezz + 0.55, escTop[1] + escPerp[1] * side];
      strut(b, p0, p1, 0.14, 1.05, PAL.steelGalv, 'near');
      const h0: P3 = [p0[0], p0[1] + 0.55, p0[2]];
      const h1: P3 = [p1[0], p1[1] + 0.55, p1[2]];
      strut(b, h0, h1, 0.09, 0.08, PAL.metalDark, 'near');
    }

    // --- 6. Perimeter food stalls with dark maroon headers & signage (the-deck-01.jpg, 02.jpg) ---
    // Arranged along the east/north-east perimeter arc facing west/SW into the circular dining atrium
    const stallNames = [
      'WESTERN',
      'JAPANESE',
      'COOKED FOOD',
      'CHICKEN RICE',
      'YONG TAU FOO',
      'MALA',
      'KOREAN',
      'MALAY',
      'DRINKS',
    ];
    for (let i = 0; i < stallNames.length; i++) {
      const a = lerp((-56 * Math.PI) / 180, (24 * Math.PI) / 180, i / (stallNames.length - 1));
      const rStall = 16.8;
      const sx = CENTER[0] + Math.cos(a) * rStall;
      const sz = CENTER[1] + Math.sin(a) * rStall;
      if (!inside(fp, sx, sz)) continue;
      // Tangent along arc (left-to-right when facing the stall from CENTER): u = (-sin(a), cos(a)) -> wait:
      // Outward from stall toward CENTER is inN = (-cos(a), -sin(a)).
      // Standing at CENTER looking at the stall, left-to-right is (-sin(a), cos(a)) rotated 180 -> (sin(a), -cos(a))?
      // Check: at a = 0 (east, +x), looking east (+x), left is north (-z) and right is south (+z), so reading dir is (0, +1) = (sin(0), cos(0))!
      // Let's verify: cross((0, 0, 1), (0, 1, 0)) -> Wait: in b.text, n = [-t[1], t[0]].
      // If along t = [-sin(a), cos(a)], then n = [-cos(a), -sin(a)] which points INWARD toward CENTER! YES!
      const along: P2 = [-Math.sin(a), Math.cos(a)];
      const inN: P2 = [-Math.cos(a), -Math.sin(a)];
      const yaw = Math.atan2(along[1], along[0]);
      const floorY = sz < 199.5 ? yUpper : yMain;

      // Counter base (3.4 m wide x 1.0 m deep x 1.02 m high)
      b.box([sx, floorY, sz], [3.35, 1.02, 0.95], PAL.stallCounter, { yaw, reach: 'near', collide: true });
      // Back wall of stall kiosk (inset 2.2 m behind counter)
      const bx = sx - inN[0] * 2.1;
      const bz = sz - inN[1] * 2.1;
      b.box([bx, floorY, bz], [3.55, 3.6, 0.25], PAL.offWhite, { yaw, reach: 'near', collide: true });
      // Side partition dividers between stalls
      for (const s of [-1.68, 1.68]) {
        const px = sx + along[0] * s - inN[0] * 1.05;
        const pz = sz + along[1] * s - inN[1] * 1.05;
        b.box([px, floorY, pz], [0.14, 3.6, 2.2], PAL.brickDark, { yaw, reach: 'near' });
      }
      // Signature dark maroon/red-brown stall fascia header (the-deck-01.jpg)
      b.box([sx + inN[0] * 0.2, floorY + 2.45, sz + inN[1] * 0.2], [3.5, 0.85, 0.45], PAL.stallMaroon, {
        yaw,
        reach: 'mid',
      });
      // Crisp white stall signage centered on the maroon fascia
      const halfLabel = Math.min(1.42, stallNames[i].length * 0.088);
      b.text(stallNames[i], {
        at: [
          sx + inN[0] * 0.44 - along[0] * halfLabel,
          floorY + 2.76,
          sz + inN[1] * 0.44 - along[1] * halfLabel,
        ],
        along,
        height: 0.19,
        surface: PAL.signWhite,
        depth: 0.04,
        reach: 'near',
      });
    }

    // --- 7. Dining tables & stools inside the circular atrium (the-deck-01.jpg, 02.jpg, 04.jpg) ---
    const placeTable = (tx: number, tz: number, yaw = 0) => {
      if (!inside(fp, tx, tz)) return;
      const fy = tz < 199.5 ? yUpper : tz > 233 ? yBalc : yMain;
      // Grey laminate table top + stainless steel pedestal leg
      b.box([tx, fy + 0.72, tz], [1.4, 0.05, 0.8], PAL.tableTop, { yaw, reach: 'near' });
      b.box([tx, fy, tz], [0.1, 0.72, 0.1], PAL.steelGalv, { yaw, reach: 'near' });
      // 4 dark round stools tucked along the table sides
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      for (const [lu, lv] of [
        [-0.42, -0.58],
        [0.42, -0.58],
        [-0.42, 0.58],
        [0.42, 0.58],
      ] as const) {
        const sx = tx + lu * c - lv * s;
        const sz = tz + lu * s + lv * c;
        b.prism(circleRing(sx, sz, 0.16, 8), fy + 0.44, fy + 0.5, PAL.stoolDark, {
          reach: 'near',
          collide: false,
          bottom: PAL.stoolDark,
          occlude: false,
        });
        b.column(sx, sz, 0.035, fy, fy + 0.44, PAL.steelGalv, 'near');
      }
    };
    // Radial dining clusters inside the circular atrium (leaving clear central & colonnade walkways!)
    for (const [dx, dz, yaw] of [
      [-1.5, 2.5, 0.15],
      [2.8, 2.0, 0.15],
      [7.0, 1.5, 0.15],
      [-1.0, 6.2, 0.15],
      [3.5, 5.8, 0.15],
      [7.8, 5.2, 0.15],
      [11.8, 3.8, -0.2],
      [12.2, -1.0, -0.2],
      [8.0, -4.5, -0.1],
      [3.2, -5.0, -0.1],
      [-0.5, -8.5, 0.0],
      [4.5, -9.0, 0.0],
      [-6.8, 6.5, 0.3],
      [-6.0, 10.5, 0.3],
      [1.0, 10.2, 0.1],
      [5.5, 9.8, 0.1],
      [-3.5, 16.5, 0.2],
      [2.0, 16.5, 0.2],
      [7.5, 15.8, 0.2],
    ] as const) {
      placeTable(CENTER[0] + dx, CENTER[1] + dz, yaw);
    }

    // --- 8. East / SE hillside rough face-brick enclosure piers & louvered clerestory (the-deck-03.jpg) ---
    // Pier walls along east hillside edges e7..e12 with wide open-air dining apertures between them
    const eastBrickEdges: [P2, P2][] = [
      [
        [-409.0, 191.9],
        [-402.9, 201.5],
      ],
      [
        [-402.9, 201.5],
        [-412.8, 207.7],
      ],
      [
        [-414.0, 212.5],
        [-415.2, 218.8],
      ],
      [
        [-415.2, 218.8],
        [-419.6, 223.8],
      ],
    ];
    for (const [a, c] of eastBrickEdges) {
      const L = dist2(a, c);
      // Solid rough dark red-brown face-brick corner piers framing open-air dining openings
      wallBox(b, a, c, 0, Math.min(3.2, L * 0.42), yBase, yCeil, -0.45, 0.15, PAL.brickDark, 'far', true);
      wallBox(b, a, c, Math.max(L - 2.4, L * 0.65), L, yBase, yCeil, -0.45, 0.15, PAL.brickDark, 'far', true);
      // Low brick sill wall under the open dining bay
      wallBox(b, a, c, 2.0, L - 1.5, yBase, yMain + 0.95, -0.35, 0.1, PAL.brickDark, 'mid', true);
      // Recessed dark-grey slatted clerestory louver band above the eave (the-deck-03.jpg)
      wallBox(b, a, c, 0, L, yRoof + 0.1, yRoof + 1.45, -1.6, -1.1, PAL.louvreDark, 'mid', false);
      wallBox(b, a, c, 0, L, yRoof + 1.45, yRoof + 1.75, -1.8, -0.9, PAL.roofTan, 'mid', false);
    }

    // South balcony teal awnings & glazed transom band along Computing Drive frontage (canteens.ts)
    const balcFront: P2[] = [
      [-417.9, 239.7],
      [-426.5, 242.9],
      [-439.6, 244.7],
      [-449.5, 242.3],
    ];
    for (let i = 0; i < balcFront.length - 1; i++) {
      const a = balcFront[i];
      const c = balcFront[i + 1];
      const L = dist2(a, c);
      const n = edgeNormal(a, c);
      // White fascia band + teal glazed clerestory band up to roof
      wallBox(b, a, c, 0, L, yBalc + 2.9, yBalc + 4.1, -0.15, 0.15, PAL.whiteWall, 'mid');
      b.glazing([a, c], {
        y0: yBalc + 4.1,
        y1: yCeil,
        bay: 1.8,
        glass: PAL.glassTeal,
        mullion: { width: 0.06, depth: 0.08, surface: PAL.metalLight },
        reach: 'mid',
        collide: false,
      });
      // Projecting teal shade awning along the balcony
      const p0: P3 = [a[0], yBalc + 3.1, a[1]];
      const p1: P3 = [c[0], yBalc + 3.1, c[1]];
      const p2: P3 = [c[0] + n[0] * 1.6, yBalc + 2.55, c[1] + n[1] * 1.6];
      const p3: P3 = [a[0] + n[0] * 1.6, yBalc + 2.55, a[1] + n[1] * 1.6];
      b.face([p0, p1, p2, p3], [n[0] * 0.35, 0.94, n[1] * 0.35], PAL.awningTeal, 'mid');
      b.face([p3, p2, p1, p0], [-n[0] * 0.35, -0.94, -n[1] * 0.35], PAL.awningTeal, 'near');
    }
  },
});
