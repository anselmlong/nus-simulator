import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  surf,
  type Builder,
  type FacadeRecipe,
  type P2,
  type Site,
} from '../../bake/builder.ts';
import { groundRange, localRect, outwardEdge, PAL, wallBox, wallText } from './kit.ts';

/**
 * S16 and Science Auditorium (LT31), plus the S16-Frontier metal lattice skybridge & canopy (w1207742839).
 *
 * Calibrated against .audit/realism/refs/science-auditorium-s16/ (02, 04, 05, 06, 07.jpg):
 * - 02.jpg (2023) & 04.jpg (2006): 9-storey twin white aluminium-panelled wings open to NE, crisp
 *   upright dark panel joints (~1.2 m modules) and a bold 0.35 m blue-grey stripe (#4F6E8C) at
 *   every floor; comb-shaped near-black-blue ribbon windows joined by a full-height 3.5 m vertical
 *   glass strip, leaving the outer ~11-12 m of each wing SOLID WHITE cladding with ONE small
 *   1.0 m square window per floor (some tilted open); full-height near-black-blue glass wedge in
 *   the inner V-angle; 3-storey panelled LT31 podium with wide bowed 6-pane front bay over a dark
 *   recessed entrance, raised dark "S16" and "SCIENCE AUDITORIUM / LT31" signs, small "S16" badge
 *   low on the right wing, white rooftop pergola plant screens.
 * - 05.jpg (2022): SW road entrance with white piers, black louvre doors, dark walk-in passage,
 *   pink-tiled ramp flanked by low pink-tiled cheek walls, wall-mounted AC units on the right.
 * - 07.jpg (2022): east side brick footpath, white planter box with shrubs, ground AC condensers,
 *   and elevated dark-grey metal lattice/perforated skybridge linking S16 across the service road
 *   to Frontier (with 4.5 m height sign).
 */

const S16_PARENT = 'w141906506';
const S16_BODY = 'w1552906210';
const LT31_ID = 'w141906611';
const LINK_CANOPY_ID = 'w1207742839';

const C_PANEL = surf('metal', '#DCDBD9');
const C_PANEL_POD = surf('metal', '#C8CCD0');
const C_JOINT = surf('metal', '#484E58');
const C_BLUE_BAND = surf('paint', '#4F6E8C');
const C_GLASS_DEEP = surf('glass', '#1B2332');
const C_PINK_RAMP = surf('paver', '#B99A9E');
const C_BRIDGE_METAL = surf('metal', '#4B535E');
const C_BRIDGE_LATTICE = surf('louvre', '#646D78');
const C_AC_WHITE = surf('metal', '#D4D6D8');

/** Add upright dark aluminium panel module joints + bold 0.35 m blue-grey floor stripes on a wall segment. */
function panelGridAndBands(
  b: Builder,
  a: P2,
  c: P2,
  u0: number,
  u1: number,
  y0: number,
  floors: number,
  floorH: number,
  yParapet: number,
) {
  if (u1 - u0 < 0.8) return;
  // Bold 0.35 m blue-grey horizontal stripe at every floor slab (02, 05, 07.jpg!)
  for (let f = 1; f <= floors; f++) {
    const fy = y0 + f * floorH - 0.08;
    wallBox(b, a, c, u0, u1, fy, fy + 0.34, 0.01, 0.08, C_BLUE_BAND, 'far', false);
  }
  wallBox(b, a, c, u0, u1, yParapet - 0.42, yParapet - 0.14, 0.01, 0.08, C_BLUE_BAND, 'mid', false);
  // Crisp upright dark vertical panel module joints every ~2.4 m (pairs of 1.2 m modules, lean tris)
  const step = 2.4;
  for (let u = u0 + step; u < u1 - 0.4; u += step) {
    wallBox(b, a, c, u - 0.025, u + 0.025, y0 + 0.1, yParapet - 0.1, 0.01, 0.055, C_JOINT, 'near', false);
  }
}

/** Add a small 1.0 x 1.0 m square window (optionally tilted open at bottom) on S16's outer white pier (02.jpg). */
function s16SmallWindow(b: Builder, a: P2, c: P2, uCenter: number, yBase: number, tiltedOpen: boolean) {
  wallBox(b, a, c, uCenter - 0.54, uCenter + 0.54, yBase, yBase + 1.08, 0.01, 0.12, C_GLASS_DEEP, 'mid', false);
  wallBox(b, a, c, uCenter - 0.56, uCenter + 0.56, yBase - 0.04, yBase + 0.04, 0.02, 0.16, PAL.steelDark, 'near', false);
  if (tiltedOpen) {
    // Awning casement tilted outward slightly near the bottom (02.jpg left wing!)
    wallBox(b, a, c, uCenter - 0.5, uCenter + 0.5, yBase - 0.05, yBase + 0.55, 0.12, 0.36, C_GLASS_DEEP, 'near', false);
  }
}

export default defineBuilding({
  id: 'science-s16-lt31',
  replaces: [S16_PARENT, S16_BODY, LT31_ID, LINK_CANOPY_ID],
  sources: [
    '.audit/realism/refs/science-auditorium-s16/02.jpg: 2023 NE view of S16 twin wings, upright metal panel cladding with 0.35 m blue-grey floor stripes, comb dark ribbons stopping at vertical glass strip with solid white outer 12 m pier & single square windows, near-black-blue inner wedge, wide bowed LT31 podium with S16 & SCIENCE AUDITORIUM / LT31 signs',
    '.audit/realism/refs/science-auditorium-s16/04.jpg: 2006 close-up of bowed 6-pane LT31 podium front, white rooftop plant pergolas, comb ribbon cutoff, small S16 wing badge',
    '.audit/realism/refs/science-auditorium-s16/05.jpg: 2022 SW road entrance with white piers, black louvre doors, dark passage, pink-tiled ramp with low walls, AC units on right',
    '.audit/realism/refs/science-auditorium-s16/06.jpg: 2006 SW comb ribbon windows, vertical end glass strips, paired end-bay windows',
    '.audit/realism/refs/science-auditorium-s16/07.jpg: 2022 east service corner, brick path, planter box, AC units, dark-grey metal lattice skybridge to Frontier',
    'OSM w141906506, w1552906210, w141906611, w1207742839: footprints',
  ],
  guesses: [
    'SE rear face repeats the documented comb ribbon-window and blue-grey stripe pattern',
    'LT31 auditorium interior and rooftop plant room layout behind the white pergola screens',
    'exact dimensions of the S16-Frontier metal lattice skybridge scaled from 07.jpg',
  ],
  paving: [
    clean([
      [430, -48],
      [476, -68],
      [486, -34],
      [452, -16],
    ]),
  ],
  clearTrees: [
    clean([
      [435, -52],
      [468, -66],
      [474, -40],
      [444, -26],
    ]),
  ],
  build(b: Builder, site: Site) {
    const s16Poly = clean(site.def(S16_BODY).poly);
    const gS16 = groundRange(site, s16Poly);
    const yBase = gS16.min - 2.0;
    const y0 = gS16.min + 0.1;
    const floors = 9;
    const floorH = 3.95; // ~35.55 m + 1.3 m parapet = ~36.85 m
    const parapet = 1.3;
    const yTop = y0 + floors * floorH;
    const yParapet = yTop + parapet;

    // --- 1. S16 9-Storey Twin-Wing Main Tower (Blank Cladding Shell + True Comb Windows!) ---
    const blankPanel: FacadeRecipe = {
      kind: 'blank',
      wall: C_PANEL,
      glass: C_GLASS_DEEP,
      bay: 2.4,
      sill: 1.5,
      head: 3.1,
      reveal: 0.1,
    };
    const glassWedge: FacadeRecipe = {
      kind: 'curtain',
      wall: C_GLASS_DEEP,
      glass: C_GLASS_DEEP,
      spandrel: C_GLASS_DEEP,
      bay: 1.8,
      sill: 0.1,
      head: floorH - 0.1,
      reveal: 0.04,
      endPier: 0.12,
      mullion: { width: 0.07, depth: 0.08, surface: PAL.steelDark },
    };

    // Build solid white-metal shell so comb ribbons NEVER bleed into the outer solid white pier bays (02.jpg!)
    b.storeys(
      s16Poly,
      { y0, floors, floorH, parapet, base: yBase },
      (a, c, len) => {
        const n = edgeNormal(a, c);
        // Inner V-angle corner wedge (edge [6]: (436.5,-20.9)->(445.0,-17.8), L=9.1, n=(0.35,-0.94))
        if (len > 7 && len < 11 && n[0] > 0.2 && n[1] < -0.8) return glassWedge;
        return blankPanel;
      },
    );

    // Layer exact comb ribbons, vertical glass strips, solid outer white bays with single square windows,
    // upright panel joints & bold 0.35 m blue-grey floor bands onto every S16 wing face!
    for (let i = 0; i < s16Poly.length; i++) {
      const a = s16Poly[i];
      const c = s16Poly[(i + 1) % s16Poly.length];
      const L = dist2(a, c);
      const n = edgeNormal(a, c);
      const isWedge = L > 7 && L < 11 && n[0] > 0.2 && n[1] < -0.8;
      if (isWedge) continue;

      // (A) East wing inner NNW face (edge [7]: (445.0,-17.8)->(477.4,-33.0), L=35.7, n=(-0.43,-0.90), 02.jpg left!)
      // u = 0 is inner corner wedge, u = 35.7 is outer NE corner.
      // Comb runs u = 0..20.5; full-height vertical strip u = 20.5..24.2; SOLID WHITE outer pier u = 24.2..35.7!
      if (L > 30 && n[0] < -0.2 && n[1] < -0.7) {
        panelGridAndBands(b, a, c, 0, 20.5, y0, floors, floorH, yParapet);
        panelGridAndBands(b, a, c, 24.2, L, y0, floors, floorH, yParapet);
        // Horizontal comb ribbons (floors 1..8) joining the inner wedge to the vertical strip
        for (let f = 1; f < floors; f++) {
          const wy = y0 + f * floorH + 1.5;
          wallBox(b, a, c, 0.0, 20.6, wy, wy + 1.55, 0.01, 0.13, C_GLASS_DEEP, 'far', false);
        }
        // Full-height dark blue-black vertical glass strip (comb spine, 3.7 m wide)
        wallBox(b, a, c, 20.5, 24.2, y0 + 1.0 * floorH, yTop - 0.1, 0.01, 0.14, C_GLASS_DEEP, 'always', false);
        // Single small square windows (1.0 x 1.0 m) down the outer solid white cladding pier (02.jpg!)
        for (let f = 2; f < floors; f++) {
          s16SmallWindow(b, a, c, 29.8, y0 + f * floorH + 1.65, f === 3 || f === 6 || f === 8);
        }
        continue;
      }

      // (B) NW wing inner ENE face outer segment (edge [4]: (424.9,-45.2)->(430.1,-34.0), L=12.3, n=(0.91,-0.43), 02.jpg right!)
      // u = 0 is outer NW corner -> SOLID WHITE pier u = 0..7.8, vertical glass spine u = 7.8..11.4, comb u = 11.4..12.3!
      if (n[0] > 0.75 && n[1] < -0.2 && L > 10 && L < 13.5 && a[1] < -35) {
        panelGridAndBands(b, a, c, 0, 7.8, y0, floors, floorH, yParapet);
        panelGridAndBands(b, a, c, 11.4, L, y0, floors, floorH, yParapet);
        wallBox(b, a, c, 7.8, 11.4, y0 + 1.0 * floorH, yTop - 0.1, 0.01, 0.14, C_GLASS_DEEP, 'always', false);
        for (let f = 1; f < floors; f++) {
          const wy = y0 + f * floorH + 1.5;
          wallBox(b, a, c, 11.3, L, wy, wy + 1.55, 0.01, 0.13, C_GLASS_DEEP, 'far', false);
        }
        for (let f = 2; f < floors; f++) {
          s16SmallWindow(b, a, c, 3.8, y0 + f * floorH + 1.65, f === 4 || f === 7);
        }
        // Small dark "S16" badge low on the right outer white pier (02.jpg & 04.jpg bottom right)
        wallText(b, a, c, 'S16', {
          fromLeft: L - 3.6,
          y: y0 + 3.1,
          height: 0.42,
          out: 0.12,
          surface: PAL.signDark,
          reach: 'mid',
        });
        continue;
      }

      // (C) NW wing inner ENE face inner segment (edge [5]: (430.1,-34.0)->(436.5,-20.9), L=14.5, n=(0.90,-0.44))
      if (n[0] > 0.75 && n[1] < -0.2 && L >= 13.5 && L < 16) {
        panelGridAndBands(b, a, c, 0, L, y0, floors, floorH, yParapet);
        for (let f = 1; f < floors; f++) {
          const wy = y0 + f * floorH + 1.5;
          wallBox(b, a, c, 0.0, L, wy, wy + 1.55, 0.01, 0.13, C_GLASS_DEEP, 'far', false);
        }
        continue;
      }

      // (D) Long SW face (edge [2]: (427.4,6.1)->(407.2,-36.9), L=47.5, n=(-0.91,0.42), 05.jpg & 06.jpg!)
      if (L > 40 && n[0] < -0.7 && n[1] > 0.2) {
        panelGridAndBands(b, a, c, 0, 7.2, y0, floors, floorH, yParapet);
        panelGridAndBands(b, a, c, 10.6, L - 10.4, y0, floors, floorH, yParapet);
        panelGridAndBands(b, a, c, L - 7.0, L, y0, floors, floorH, yParapet);
        // Twin vertical comb spines + ribbons between them (06.jpg)
        wallBox(b, a, c, 7.2, 10.6, y0 + 1.0 * floorH, yTop - 0.1, 0.01, 0.14, C_GLASS_DEEP, 'always', false);
        wallBox(b, a, c, L - 10.4, L - 7.0, y0 + 1.0 * floorH, yTop - 0.1, 0.01, 0.14, C_GLASS_DEEP, 'always', false);
        for (let f = 1; f < floors; f++) {
          const wy = y0 + f * floorH + 1.5;
          wallBox(b, a, c, 10.5, L - 10.3, wy, wy + 1.55, 0.01, 0.13, C_GLASS_DEEP, 'far', false);
        }
        // Small outer pier windows
        for (let f = 2; f < floors; f++) {
          s16SmallWindow(b, a, c, 3.6, y0 + f * floorH + 1.65, false);
          s16SmallWindow(b, a, c, L - 3.5, y0 + f * floorH + 1.65, false);
        }

        // West/SW road entrance with white piers, black louvre doors, dark walk-in passage, pink-tiled ramp & AC units (05.jpg!)
        const midX = lerp(a[0], c[0], 0.52);
        const midZ = lerp(a[1], c[1], 0.52);
        const gW = site.ground(midX + n[0] * 3.5, midZ + n[1] * 3.5);
        // Black horizontal louvre doors on left of passage
        wallBox(b, a, c, 14.5, 17.8, y0 + 0.1, y0 + 3.15, 0.01, 0.14, PAL.louvreDark, 'mid', false);
        wallBox(b, a, c, 19.0, 22.8, y0 + 0.1, y0 + 3.15, 0.01, 0.14, PAL.louvreDark, 'mid', false);
        // Dark walk-in passage opening flanked by white piers
        wallBox(b, a, c, 23.6, 27.6, y0 + 0.1, y0 + 3.35, 0.01, 0.16, C_GLASS_DEEP, 'mid', false);
        // Pink-tiled ramp + low pink-tiled cheek walls (05.jpg!)
        wallBox(b, a, c, 23.2, 28.0, gW - 0.5, gW + 0.12, 0.0, 6.0, C_PINK_RAMP, 'mid', false);
        wallBox(b, a, c, 22.9, 23.25, gW + 0.05, gW + 0.72, 0.2, 5.8, C_PINK_RAMP, 'near', false);
        wallBox(b, a, c, 27.95, 28.3, gW + 0.05, gW + 0.72, 0.2, 5.8, C_PINK_RAMP, 'near', false);
        // Wall-mounted AC condenser units to the right of the ramp (05.jpg right)
        for (const [au, ay] of [
          [32.2, y0 + 0.85],
          [33.4, y0 + 0.85],
          [32.2, y0 + 2.05],
          [33.4, y0 + 2.05],
        ] as const) {
          wallBox(b, a, c, au, au + 0.95, ay, ay + 0.78, 0.04, 0.55, C_AC_WHITE, 'near', false);
        }
        continue;
      }

      // (E) SE rear long face (edge [9]: L=36.2, n=(0.42,0.91)) -> matching comb + vertical strip
      if (L > 30 && n[1] > 0.7) {
        panelGridAndBands(b, a, c, 0, L - 11.5, y0, floors, floorH, yParapet);
        panelGridAndBands(b, a, c, L - 8.0, L, y0, floors, floorH, yParapet);
        wallBox(b, a, c, L - 11.5, L - 8.0, y0 + 1.0 * floorH, yTop - 0.1, 0.01, 0.14, C_GLASS_DEEP, 'far', false);
        for (let f = 1; f < floors; f++) {
          const wy = y0 + f * floorH + 1.5;
          wallBox(b, a, c, 1.5, L - 11.4, wy, wy + 1.55, 0.01, 0.13, C_GLASS_DEEP, 'far', false);
        }
        continue;
      }

      // (F) Short end walls (east service end edge [8], NW end edge [3], SW end edge [1]): upright cladding + sparse square windows
      panelGridAndBands(b, a, c, 0, L, y0, floors, floorH, yParapet);
      if (L > 10) {
        for (let f = 2; f < floors; f++) {
          s16SmallWindow(b, a, c, L * 0.32, y0 + f * floorH + 1.65, false);
          if (L > 16) s16SmallWindow(b, a, c, L * 0.68, y0 + f * floorH + 1.65, f % 3 === 0);
        }
      }
      // East service corner details: planter box with shrubs & ground AC units (07.jpg!)
      if (n[0] > 0.75 && L > 12 && L < 16 && a[0] > 470) {
        const gE = site.ground(481.5, -26.5);
        wallBox(b, a, c, 2.0, 7.2, gE - 0.3, gE + 0.62, 0.2, 1.55, C_PANEL_POD, 'mid', true);
        wallBox(b, a, c, 2.2, 7.0, gE + 0.62, gE + 1.45, 0.3, 1.45, PAL.hedgeGreen, 'mid', false);
        for (const au of [8.2, 9.6, 11.0]) {
          wallBox(b, a, c, au, au + 1.1, gE, gE + 1.35, 0.25, 1.15, C_AC_WHITE, 'near', false);
        }
      }
    }

    // Flat roof + crisp white rooftop plant pergolas (04.jpg)
    b.roof(s16Poly, yTop, parapet, PAL.roofDeck, C_PANEL);
    const nwU: P2 = [0.43, 0.9];
    const eastU: P2 = [0.9, -0.43];
    for (const [cPt, uAx, len, wid] of [
      [[422, -26] as P2, nwU, 18, 7],
      [[462, -22] as P2, eastU, 18, 7],
    ] as [P2, P2, number, number][]) {
      const boxRing = localRect(cPt, uAx, -len / 2, len / 2, -wid / 2, wid / 2);
      b.prism(boxRing, yTop, yTop + 2.4, PAL.louvreGrey, { top: PAL.roofDeck, reach: 'far', collide: false });
      const frameRing = localRect(cPt, uAx, -len / 2 - 0.35, len / 2 + 0.35, -wid / 2 - 0.35, wid / 2 + 0.35);
      b.prism(frameRing, yTop + 2.5, yTop + 2.85, C_PANEL, {
        holes: [boxRing],
        reach: 'far',
        collide: false,
        occlude: false,
      });
      for (let k = -len / 2; k <= len / 2 + 0.1; k += 2.2) {
        const vAx: P2 = [-uAx[1], uAx[0]];
        for (const s of [-1, 1]) {
          const px = cPt[0] + uAx[0] * k + vAx[0] * (s * (wid / 2 + 0.25));
          const pz = cPt[1] + uAx[1] * k + vAx[1] * (s * (wid / 2 + 0.25));
          b.box([px, yTop, pz], [0.16, 2.6, 0.16], C_PANEL, { reach: 'mid', collide: false });
        }
      }
    }

    // --- 2. LT31 / Science Auditorium 3-Storey Panelled Podium in the Inner V-Angle (02.jpg, 04.jpg) ---
    const fwd: P2 = [0.33, -0.944];
    const right: P2 = [-0.944, -0.33];
    const ltOrigin: P2 = [444.0, -25.5];
    const pPt = (r: number, f: number): P2 => [
      ltOrigin[0] + right[0] * r + fwd[0] * f,
      ltOrigin[1] + right[1] * r + fwd[1] * f,
    ];

    const yPod0 = y0;
    const yPod1 = yPod0 + 13.8;
    const yPodBow = yPod1 + 1.05;

    const cut = (r: number): P2 => pPt(r, 18.2 - 1.15 * r);
    const podMain = clean([pPt(-15.5, -5.0), pPt(14.5, -5.0), cut(14.5), cut(6.1), pPt(-15.5, 11.2)]);
    b.prism(podMain, yBase, yPod1, C_PANEL_POD, { top: PAL.roofDeck, reach: 'always' });
    b.roof(podMain, yPod1, 0.85, PAL.roofDeck, C_PANEL_POD);

    // Right podium wing box: crisp front face facing NNE cleanly beside the bowed bay for "SCIENCE AUDITORIUM / LT31" (02.jpg!)
    const rightWing = clean([pPt(4.8, 2.0), pPt(12.2, 2.0), pPt(12.2, 11.8), pPt(4.8, 12.6)]);
    b.prism(rightWing, yBase, yPod1 + 0.35, C_PANEL_POD, { top: PAL.roofDeck, reach: 'always' });

    // Wide bowed central front bay (6 panes wide, ~10.4 m, 02.jpg & 04.jpg!)
    const bowHalf = 5.2;
    const bowPts: P2[] = [pPt(-bowHalf, 10.5), pPt(bowHalf, 10.5)];
    for (let i = 0; i <= 6; i++) {
      const t = 1 - (2 * i) / 6;
      const bow = 1.45 * Math.cos((t * Math.PI) / 2);
      bowPts.push(pPt(t * bowHalf, 13.2 + bow));
    }
    const bowRing = clean(bowPts);
    b.prism(bowRing, yPod0 + 4.3, yPodBow, C_PANEL_POD, {
      top: PAL.roofDeck,
      bottom: PAL.concrete,
      reach: 'always',
    });
    // Left and right piers flanking the recessed dark entrance drop-off bay
    const leftPier = clean([pPt(-bowHalf, 10.5), pPt(-2.9, 10.5), pPt(-2.9, 14.15), pPt(-bowHalf, 13.5)]);
    const rightPier = clean([pPt(2.9, 10.5), pPt(bowHalf, 10.5), pPt(bowHalf, 13.5), pPt(2.9, 14.15)]);
    b.prism(leftPier, yBase, yPod0 + 4.35, C_PANEL_POD, { reach: 'always' });
    b.prism(rightPier, yBase, yPod0 + 4.35, C_PANEL_POD, { reach: 'always' });
    // Dark recessed entrance doors back wall
    const entA = pPt(2.9, 11.2);
    const entB = pPt(-2.9, 11.2);
    b.glazing([entA, entB], {
      y0: yPod0,
      y1: yPod0 + 4.3,
      bay: 1.45,
      glass: C_GLASS_DEEP,
      mullion: { width: 0.08, depth: 0.08, surface: PAL.steelDark },
      reach: 'mid',
    });

    // Two wide 6-pane dark blue-black glass bands + vertical panel joints on the bowed bay front (02, 04.jpg!)
    const bowArc: P2[] = [];
    for (let i = 0; i <= 6; i++) {
      const t = 1 - (2 * i) / 6;
      const bow = 1.45 * Math.cos((t * Math.PI) / 2);
      bowArc.push(pPt(t * 4.7, 13.3 + bow));
    }
    for (const [gy0, gy1] of [
      [yPod0 + 5.1, yPod0 + 8.35],
      [yPod0 + 9.9, yPod0 + 13.15],
    ] as [number, number][]) {
      b.glazing(bowArc, {
        y0: gy0,
        y1: gy1,
        bay: 1.55,
        glass: C_GLASS_DEEP,
        mullion: { width: 0.07, depth: 0.06, surface: PAL.steelDark },
        reach: 'far',
        collide: false,
      });
    }
    // Crisp upright dark panel joints across the bowed bay panels
    for (let i = 1; i < 6; i++) {
      const t = 1 - (2 * i) / 6;
      const bow = 1.45 * Math.cos((t * Math.PI) / 2);
      const jp = pPt(t * 4.85, 13.28 + bow);
      b.box([jp[0], yPod0 + 4.35, jp[1]], [0.05, yPodBow - yPod0 - 4.45, 0.08], C_JOINT, {
        yaw: Math.atan2(right[1], right[0]),
        reach: 'near',
        collide: false,
      });
    }

    // Bold blue-grey trim bands & upright joints wrapping the podium wings (02, 04.jpg)
    const [rwA, rwB] = [pPt(12.2, 11.8), pPt(4.8, 12.6)];
    const [lwA, lwB] = [pPt(-bowHalf, 11.2), pPt(-14.2, 11.2)];
    const rwL = dist2(rwA, rwB);
    const lwL = dist2(lwA, lwB);
    for (const fy of [yPod0 + 4.3, yPod0 + 8.95, yPod0 + 13.1]) {
      wallBox(b, rwA, rwB, 0, rwL, fy, fy + 0.3, 0.01, 0.08, C_BLUE_BAND, 'mid', false);
      wallBox(b, lwA, lwB, 0, lwL, fy, fy + 0.3, 0.01, 0.08, C_BLUE_BAND, 'mid', false);
    }
    for (let u = 1.8; u < rwL - 0.5; u += 1.8) {
      wallBox(b, rwA, rwB, u - 0.025, u + 0.025, yPod0 + 0.2, yPod1 + 0.25, 0.01, 0.05, C_JOINT, 'near', false);
    }
    for (let u = 1.8; u < lwL - 0.5; u += 1.8) {
      wallBox(b, lwA, lwB, u - 0.025, u + 0.025, yPod0 + 0.2, yPod1 - 0.1, 0.01, 0.05, C_JOINT, 'near', false);
    }
    // Small dark strip windows on left podium flank + dark louvre bank on right podium base
    wallBox(b, lwA, lwB, 1.0, 7.6, yPod0 + 4.9, yPod0 + 6.45, 0.01, 0.12, C_GLASS_DEEP, 'mid');
    wallBox(b, rwA, rwB, 0.6, 3.6, yPod0 + 0.2, yPod0 + 3.8, 0.01, 0.12, PAL.louvreDark, 'mid');

    // Raised dark 2023 signs: "S16" centred on bowed crown + "SCIENCE AUDITORIUM / LT31" on right wing (02.jpg)
    const [bowA, bowB] = [pPt(3.4, 14.55), pPt(-3.4, 14.55)];
    wallText(b, bowA, bowB, 'S16', {
      fromLeft: 2.55,
      y: yPodBow - 1.15,
      height: 0.72,
      out: 0.28,
      surface: PAL.signDark,
      reach: 'far',
    });
    wallText(b, rwA, rwB, 'SCIENCE AUDITORIUM', {
      fromLeft: 0.55,
      y: yPod1 - 1.15,
      height: 0.35,
      out: 0.14,
      surface: PAL.signDark,
      reach: 'mid',
    });
    wallText(b, rwA, rwB, 'LT31', {
      fromLeft: 2.6,
      y: yPod1 - 1.9,
      height: 0.48,
      out: 0.14,
      surface: PAL.signDark,
      reach: 'mid',
    });

    // Landscaped clipped hedge bed, fan palm & small ornamental tree in front of the podium (02, 04.jpg)
    const hedgeRing = clean([pPt(-13.5, 12.2), pPt(-6.5, 12.2), pPt(-6.5, 14), pPt(-13.5, 14)]);
    b.planting(hedgeRing, { size: 0.85, density: 1.4 });
    const palmPt = pPt(-8.2, 13.6);
    b.tree({ x: palmPt[0], z: palmPt[1], radius: 2.4, species: 'palm' });

    // --- 3. Elevated Dark-Grey Metal Lattice Skybridge Linking S16 SE to Frontier (w1207742839, 07.jpg!) ---
    // Spans cleanly over the service drive between S16 SE wall (~441,0) and Frontier's curved dark-shingle wing (~438,13)
    const linkPoly = clean(site.def(LINK_CANOPY_ID).poly);
    const gLink = groundRange(site, linkPoly);
    const yBrDeck = gLink.max + 4.9; // >= 4.5 m clear headroom over service lane (07.jpg!)
    const yBrTop = yBrDeck + 3.25;
    // Lower deck girder + perforated/lattice metal side screens + solid upper cornice
    b.prism(linkPoly, yBrDeck - 0.38, yBrDeck, C_BRIDGE_METAL, {
      top: PAL.concrete,
      bottom: C_BRIDGE_METAL,
      reach: 'always',
      collide: false,
    });
    b.prism(linkPoly, yBrDeck, yBrDeck + 0.95, C_BRIDGE_METAL, { reach: 'mid', collide: false });
    b.prism(linkPoly, yBrDeck + 0.95, yBrTop - 0.45, C_BRIDGE_LATTICE, { reach: 'mid', collide: false });
    b.prism(linkPoly, yBrTop - 0.45, yBrTop + 0.12, C_BRIDGE_METAL, {
      top: PAL.roofDarkMetal,
      bottom: C_BRIDGE_METAL,
      reach: 'always',
      collide: false,
    });
    // Small 4.5m height plate hanging under the metal skybridge (07.jpg)
    const [lkA, lkB] = outwardEdge(linkPoly[0], linkPoly[1], -0.9, 0.4);
    const lkMid = dist2(lkA, lkB) / 2;
    wallBox(b, lkA, lkB, lkMid - 0.32, lkMid + 0.32, yBrDeck - 0.82, yBrDeck - 0.36, 0.02, 0.08, PAL.signWhite, 'near', false);
  },
});
