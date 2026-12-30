import {
  clean,
  defineBuilding,
  dist2,
  lerp,
  offset,
  surf,
  type Builder,
  type FacadeRecipe,
  type P2,
  type P3,
} from '../../bake/builder.ts';
import { atrium, STAIR } from './biz1-atrium.ts';
import { clipHalfPlane, groundRange, PAL, slopedRailing, strut, wallBox, wallText } from './kit.ts';

/**
 * BIZ1 — Mochtar Riady Building (w140087160, 15 Kent Ridge Drive), Cox Architecture (2010).
 *
 * Synthesizes:
 * - biz1-01.jpg, biz1-02.jpg: sculptural sweeping curved/faceted 8-storey pale blue-green glass
 *   gateway volume (~85 m wide), opaque sage-green spandrel bands (notably deep double band at mid
 *   levels above the portal), monumental 3-storey open-air central portal/void carved out of the
 *   south front face with dark recessed atrium behind, iconic exoskeleton of branching white V/Y
 *   diagonal columns ("Aesop's reeds") weaving across the full height and right through the open void,
 *   semi-transparent glazed roof parapet with vertical mullions, and tall light silver-white roof
 *   signage `NUS BUSINESS SCHOOL`.
 * - biz1-kv-01.jpg, biz1-kv-02.jpg (2023): sweeping wide dark-granite ceremonial entry stairs climbing
 *   from the Kent Ridge Drive / Hon Sui Sen Drive drop-off corner up to the shaded undercroft lobby,
 *   dark-louvered lower ground vents, white concrete retaining plinth signed `NUS BUSINESS SCHOOL /
 *   MOCHTAR RIADY BUILDING`, dark interlocking block-paved drop-off loop & landscaped beds.
 * - campus/central/sfah.ts: receives the elevated SFAH link bridge (w142086194) at (-266.4, 432.4), y=27.2.
 */

const ID = 'w140087160';

export default defineBuilding({
  id: 'biz-biz1',
  replaces: [ID],
  sources: [
    'dossiers/biz/biz1-02.jpg: 2016 elevated full south facade, 8 storeys, 3-storey central void, branching white Y/V columns, sage-green mid spandrel band, glazed roof parapet & `NUS BUSINESS SCHOOL` sign',
    'dossiers/biz/biz1-01.jpg: 2011 street-level curved blue-green curtain wall & branching white exoskeleton',
    'dossiers/biz/biz1-kv-01.jpg & biz1-kv-02.jpg: 2023 Kent Ridge Drive approach, wide dark-granite ceremonial entry stairs, recessed dark lobby, plinth sign `NUS BUSINESS SCHOOL / MOCHTAR RIADY BUILDING`',
    'dossiers/central/sfah-02.jpg: NW curve receiving elevated link bridge from Shaw Foundation Alumni House',
    'NUS Business School walking tour (PDF, 2025, copyright NUS, looked at only): MRB Atrium with bannered galleries, donor wall, The Spread, screen, BIZCareers door; entry stairs',
    'OSM covered way w1203478209 from the portal across the hall to steps w1201226101 at its north-east corner',
    'OSM w140087160 footprint (8 levels / 32.0 m)',
  ],
  guesses: [
    'north rear elevation facing Hon Sui Sen Memorial Library repeats the curved blue-green curtain wall & branching white columns',
    'exact branching node geometry of the white diagonal exoskeleton approximates the rhythm and density seen in biz1-02.jpg',
    'the atrium runs straight back from the open portal; its plan (24 x 19 m) and which wall carries what are guessed from three photos, and it stops at the level 4 soffit with light panels where the real one goes on up to the roof',
    'flat roof deck behind the continuous glazed parapet rim',
  ],
  paving: [
    // Dark block-paved drop-off loop at SW entry corner (biz1-kv-02.jpg)
    clean([
      [-292.0, 458.0],
      [-264.0, 482.0],
      [-276.0, 492.0],
      [-300.0, 466.0],
    ]),
  ],
  clearTrees: [
    // Keep front entry stairs & drop-off apron clear of generic trees
    clean([
      [-294.0, 455.0],
      [-245.0, 485.0],
      [-255.0, 496.0],
      [-302.0, 468.0],
    ]),
  ],
  build(b, site) {
    const def = site.def(ID);
    const fp = clean(def.poly);
    const g = groundRange(site, fp);

    // SW drop-off sits at g = 4.7-6.5 m; SE climbs to 12.6 m; SFAH bridge meets NW face at y = 27.2..30.3 m.
    const yBase = g.min - 2.0; // 2.4 m
    const yPodium = 11.2; // Level 1 podium deck atop the ceremonial granite entry stairs
    const floorH = 3.85;
    const yPortalTop = yPodium + 3 * floorH; // 22.75 m (3-storey monumental open central void!)
    const yTop = yPodium + 8 * floorH; // 42.00 m (5 continuous upper floors above the 3-storey void = 8 storeys)
    const yParapet = yTop + 1.55; // 43.55 m (semi-transparent glazed roof parapet)

    // --- 1. Lower Ground Carpark Plinth & Undercroft (yBase .. yPodium) ---
    // Slightly inset dark-granite & louvered lower ground plinth (biz1-kv-01.jpg, biz1-kv-02.jpg)
    // The flight climbs into a notch in the podium, so the podium stands in three parts round it.
    const { top: P, half, s: S, t: T } = STAIR;
    const side = (k: number): P2 => [P[0] + S[0] * half * k, P[1] + S[1] * half * k];
    const front = (ring: P2[]) => clipHalfPlane(ring, P, [-T[0], -T[1]]);
    const podium = (ring: P2[]) =>
      [clipHalfPlane(ring, P, T), clipHalfPlane(front(ring), side(-1), [-S[0], -S[1]]), clipHalfPlane(front(ring), side(1), S)].filter((p) => p.length >= 3);
    for (const part of podium(offset(fp, -1.6))) b.storeys(
      part,
      { y0: yBase, floors: 2, floorH: (yPodium - yBase) / 2, base: yBase - 1.0 },
      {
        kind: 'ribbon',
        wall: PAL.biz1Granite,
        glass: PAL.biz1LobbyDark,
        spandrel: PAL.biz1Granite,
        bay: 2.2,
        sill: 0.4,
        head: 3.1,
        reveal: 0.3,
        mullion: { width: 0.08, depth: 0.08, surface: PAL.metalDark },
      },
    );
    // Walkable podium deck slab & soffit at yPodium
    for (const part of podium(fp)) b.prism(part, yPodium - 0.55, yPodium, PAL.biz1Granite, {
      top: PAL.biz1Granite,
      bottom: PAL.concreteDark,
      reach: 'always',
      collide: true,
    });

    // --- 2. Monumental 3-Storey Open-Air Central Void (Levels 1-3, yPodium .. yPortalTop) ---
    // Carve the iconic ~17 m wide x ~11.5 m tall rectangular portal cleanly out of the south front curve (x = -259..-242, z > 464)!
    const curtainRecipe: FacadeRecipe = {
      kind: 'curtain',
      wall: PAL.biz1SpandrelSage,
      glass: PAL.biz1Glass,
      spandrel: PAL.biz1SpandrelSage,
      bay: 1.6,
      sill: 0.55,
      head: 3.15,
      reveal: 0.08,
      mullion: { width: 0.06, depth: 0.08, surface: PAL.metalLight },
    };
    const voidWest = clipHalfPlane(fp, [-258.5, 475.0], [-1, 0]);
    const voidEast = clipHalfPlane(fp, [-241.5, 475.0], [1, 0]);
    const midStrip = clipHalfPlane(clipHalfPlane(fp, [-258.5, 475.0], [1, 0]), [-241.5, 475.0], [-1, 0]);
    const voidBack = clipHalfPlane(midStrip, [-250.0, 464.5], [0, -1]);

    for (const part of [voidWest, voidEast]) {
      if (part.length >= 3) {
        b.storeys(part, { y0: yPodium, floors: 3, floorH }, curtainRecipe);
      }
    }
    if (voidBack.length >= 3) {
      b.storeys(
        voidBack,
        { y0: yPodium, floors: 3, floorH },
        {
          ...curtainRecipe,
          glass: PAL.biz1LobbyDark,
          spandrel: PAL.metalDark,
        },
      );
    }
    // Dark portal soffit closing the underside of Level 4 over the 3-storey central void
    b.prism(fp, yPortalTop - 0.45, yPortalTop + 0.1, PAL.biz1SpandrelSage, {
      bottom: PAL.concreteDark,
      collide: false,
      reach: 'always',
    });

    atrium(b, yPodium, yPortalTop - 0.45, floorH, (x, z) => site.ground(x, z));
    b.railing([[-261.2, 475.0], [-252.1, 475.1], [-250.4, 474.9], [-247.3, 475.7], [-241.5, 478]], yPodium, 1.05, PAL.metalLight, PAL.glassClear);

    // --- 3. Five Continuous Upper Curtain-Wall Storeys bridging over the portal (Levels 4-8, yPortalTop .. yTop) ---
    // Level 4 carries the prominent tall opaque sage-green spandrel band seen across the whole curve in biz1-02.jpg!
    b.storeys(
      fp,
      { y0: yPortalTop, floors: 1, floorH },
      {
        kind: 'curtain',
        wall: PAL.biz1SpandrelSage,
        glass: PAL.biz1SpandrelSage,
        spandrel: PAL.biz1SpandrelSage,
        bay: 1.6,
        sill: 0.2,
        head: 3.5,
        reveal: 0.04,
        mullion: { width: 0.06, depth: 0.07, surface: PAL.metalLight },
      },
    );
    // Levels 5-8: bright pale blue-green reflective glass curtain wall with slimmer sage-teal spandrels (biz1-02.jpg)
    const upperCurtainRecipe: FacadeRecipe = {
      kind: 'curtain',
      wall: surf('glass', '#7c948c'),
      glass: surf('glass', '#588aa2'),
      spandrel: surf('glass', '#7c948c'),
      bay: 1.6,
      sill: 0.35,
      head: 3.45,
      reveal: 0.08,
      mullion: { width: 0.06, depth: 0.08, surface: PAL.metalLight },
    };
    b.storeys(fp, { y0: yPortalTop + floorH, floors: 4, floorH }, upperCurtainRecipe);
    b.roof(fp, yTop, 0.35, PAL.roofDeck, PAL.metalLight);
    b.roofPlant(fp, yTop, PAL.metalMid);

    // --- 4. Continuous Semi-Transparent Glazed Roof Parapet Rim & `NUS BUSINESS SCHOOL` Signage (biz1-02.jpg) ---
    b.glazing(fp, {
      y0: yTop + 0.1,
      y1: yParapet,
      bay: 1.6,
      glass: PAL.glassClear,
      mullion: { width: 0.06, depth: 0.07, surface: PAL.biz1ColumnWhite },
      transoms: [yParapet - 0.08],
      closed: true,
      collide: false,
      reach: 'far',
    });
    // Tall silver-white uppercase `NUS BUSINESS SCHOOL` slightly left of center above the south roof parapet (biz1-02.jpg)
    const signRight: P2 = [-244.0, 478.0];
    const signLeft: P2 = [-271.0, 473.6];
    wallText(b, signRight, signLeft, 'NUS BUSINESS SCHOOL', {
      fromLeft: 2.0,
      y: yParapet + 0.1,
      height: 1.15,
      out: 0.2,
      surface: PAL.signWhite,
      font: 'helvetiker_bold',
      spacing: 1.04,
      depth: 0.12,
      reach: 'always',
    });

    // --- 5. Iconic Branching White V/Y Exoskeleton Diagonal Columns ("Aesop's Reeds", biz1-01.jpg, biz1-02.jpg) ---
    buildExoskeleton(b, fp, yBase, yPodium, yPortalTop, yTop, yParapet);

    // --- 6. Sweeping Dark-Granite Ceremonial Entry Stairs & Plinth Sign at SW Corner (biz1-kv-02.jpg) ---
    // Wide ceremonial stairs climbing from Kent Ridge Drive / Hon Sui Sen Drive corner (-274.5, 477.5) up to podium (-267, 468.8)
    const stairFoot: P2 = [-274.5, 477.5];
    const stairTop: P2 = [-267.0, 468.8];
    const gFoot = site.ground(stairFoot[0], stairFoot[1]);
    b.stairs(stairFoot, stairTop, 16.5, gFoot, yPodium, PAL.biz1Granite);
    // True sloped stainless steel center & side handrails following the grand granite stairs
    for (const off of [-8.0, 0.0, 8.0]) {
      const dx = stairTop[0] - stairFoot[0];
      const dz = stairTop[1] - stairFoot[1];
      const L = Math.hypot(dx, dz);
      const nx = -dz / L;
      const nz = dx / L;
      slopedRailing(
        b,
        [stairFoot[0] + nx * off, stairFoot[1] + nz * off],
        [stairTop[0] + nx * off, stairTop[1] + nz * off],
        gFoot,
        yPodium,
        1.0,
        PAL.metalLight,
      );
    }

    // White concrete retaining plinth wall beside the grand stairs signed `NUS BUSINESS SCHOOL / MOCHTAR RIADY BUILDING` (biz1-kv-02.jpg)
    const plA: P2 = [-278.4, 469.4];
    const plB: P2 = [-286.2, 461.0];
    const gPl = site.ground(plA[0], plA[1]);
    wallBox(b, plA, plB, 0, dist2(plA, plB), gPl - 1.0, gPl + 3.2, 0.0, 0.7, PAL.biz1ColumnWhite, 'mid', true);
    wallText(b, plA, plB, 'NUS BUSINESS SCHOOL', {
      fromLeft: 4.8,
      y: gPl + 2.28,
      height: 0.25,
      out: 0.76,
      surface: PAL.signDark,
      reach: 'mid',
    });
    wallText(b, plA, plB, 'MOCHTAR RIADY BUILDING', {
      fromLeft: 4.6,
      y: gPl + 1.82,
      height: 0.21,
      out: 0.76,
      surface: PAL.signDark,
      reach: 'mid',
    });

    // Landscaped shrub bed flanking the drop-off kerb (biz1-kv-02.jpg)
    b.planting(
      clean([
        [-265.0, 479.0],
        [-248.0, 483.0],
        [-250.0, 487.5],
        [-268.0, 483.5],
      ]),
      { size: 0.8, density: 1.3 },
    );
  },
});

/**
 * Weave branching white Y/V-shaped diagonal structural columns smoothly around BIZ1's curved facade
 * (matching the rhythm in biz1-02.jpg: ~18 upper column heads across the south curve, splitting into
 * V and Y forks, with diagonal branches passing straight through the 3-storey open central portal).
 */
function buildExoskeleton(
  b: Builder,
  fp: P2[],
  yFoot: number,
  yPodium: number,
  yPortal: number,
  yTop: number,
  yParapet: number,
) {
  // Sample points at uniform ~1.0 m intervals around the outer perimeter (slightly proud of the curtain glass)
  const outer = offset(fp, 0.38);
  const cum: number[] = [0];
  for (let i = 0; i < outer.length; i++) {
    cum.push(cum[i] + dist2(outer[i], outer[(i + 1) % outer.length]));
  }
  const perim = cum[outer.length];
  const atS = (sRaw: number, y: number): P3 => {
    const s = ((sRaw % perim) + perim) % perim;
    let idx = 0;
    while (idx < outer.length - 1 && cum[idx + 1] < s) idx++;
    const segL = Math.max(1e-4, cum[idx + 1] - cum[idx]);
    const t = (s - cum[idx]) / segL;
    const a = outer[idx];
    const c = outer[(idx + 1) % outer.length];
    return [lerp(a[0], c[0], t), y, lerp(a[1], c[1], t)];
  };

  // Place 17 branching reed clusters around the ~235 m perimeter (~13.8 m pitch per V-cluster,
  // giving 2-3 white diagonal ribs every ~5-6 m — exact visual density of biz1-02.jpg!)
  const clusters = 17;
  const pitch = perim / clusters;
  for (let k = 0; k < clusters; k++) {
    const s0 = k * pitch + 2.0;
    // Lower trunk rises from base/podium with slight diagonal lean, then forks at ySplit into a bold V + secondary Y-twig!
    const ySplit = k % 2 === 0 ? yPodium + 5.5 : yPortal - 1.2;
    const yUpperFork = yPortal + 7.5 + (k % 3) * 1.8;

    // Base V-trunk meeting at s0 at yFoot/yPodium
    const pBase = atS(s0, yFoot);
    const pNode = atS(s0 + (k % 2 === 0 ? 1.1 : -1.1), ySplit);
    strut(b, pBase, pNode, 0.62, 0.45, PAL.biz1ColumnWhite, 'always');

    // Left main branch sweeping up to roof parapet
    const pLeftMid = atS(s0 - pitch * 0.24, yUpperFork);
    const pLeftTop = atS(s0 - pitch * 0.34, yParapet - 0.15);
    strut(b, pNode, pLeftMid, 0.56, 0.42, PAL.biz1ColumnWhite, 'always');
    strut(b, pLeftMid, pLeftTop, 0.52, 0.38, PAL.biz1ColumnWhite, 'always');

    // Right main branch sweeping up to roof parapet
    const pRightMid = atS(s0 + pitch * 0.26, yUpperFork + 1.5);
    const pRightTop = atS(s0 + pitch * 0.38, yParapet - 0.15);
    strut(b, pNode, pRightMid, 0.56, 0.42, PAL.biz1ColumnWhite, 'always');
    strut(b, pRightMid, pRightTop, 0.52, 0.38, PAL.biz1ColumnWhite, 'always');

    // Secondary Y-fork twig branching off the upper left/right rib (signature Cox Architecture detail in biz1-02.jpg!)
    const pTwigTop = atS(s0 + (k % 2 === 0 ? 0.4 : -0.6), yParapet - 0.15);
    strut(b, k % 2 === 0 ? pLeftMid : pRightMid, pTwigTop, 0.44, 0.34, PAL.biz1ColumnWhite, 'far');
  }

  // Horizontal white structural ring beam wrapping the roof edge right below the glazed parapet
  for (let i = 0; i < outer.length; i++) {
    const a = outer[i];
    const c = outer[(i + 1) % outer.length];
    strut(b, [a[0], yTop + 0.15, a[1]], [c[0], yTop + 0.15, c[1]], 0.32, 0.32, PAL.biz1ColumnWhite, 'far');
  }
}
