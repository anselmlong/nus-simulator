import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  obb,
  offset,
  surf,
  type Builder,
  type FacadeRecipe,
  type P2,
  type P3,
  type Ring,
} from '../../bake/builder.ts';
import { PAL, clipHalfPlane, framePt, frameRect, groundRange, orientedFace, strut, wallBox, wallText } from './kit.ts';

/**
 * Ridge View Residential College (east precinct):
 *   - Ridge View Annex / RVA (w546382548): 2016 AWP-designed 3-storey red face-brick,
 *     white concrete spandrel band, and charcoal steel wing with dramatic east pavilion
 *     crowned by a huge cantilevered flat steel canopy over an open-air Level 3 deck.
 *   - Ridge View Tower (w427077072): 8-storey twin-wing residential tower with warm
 *     coral-terracotta lower 3 storeys, crisp white upper 5 storeys, paired windows with
 *     white angled awning hoods, terracotta hipped clay-tile roof, and twin-pier entrance.
 */

// RVA main north facade axis: [67.9, -100.0] -> [28.5, -111.1] (East -> West)
const RVA_E: P2 = [67.9, -100.0];
const RVA_W: P2 = [28.5, -111.1];
const RVA_L = dist2(RVA_E, RVA_W);
const RVA_U: P2 = [(RVA_W[0] - RVA_E[0]) / RVA_L, (RVA_W[1] - RVA_E[1]) / RVA_L]; // East -> West
const RVA_OUT: P2 = edgeNormal(RVA_W, RVA_E); // NNE outward normal [0.27, -0.96]
const RVA_IN: P2 = [-RVA_OUT[0], -RVA_OUT[1]]; // SSW inward into hillside

// East Pavilion local axis: [76.0, -128.8] -> [89.3, -125.1] (W->E across front) and into building
const PAV_NW: P2 = [76.0, -128.8];
const PAV_NE: P2 = [89.3, -125.1];
const PAV_SW: P2 = [67.9, -100.0];
const PAV_W = dist2(PAV_NW, PAV_NE); // 13.7 m
const PAV_D = dist2(PAV_NW, PAV_SW); // 29.9 m
const PAV_U: P2 = [(PAV_NE[0] - PAV_NW[0]) / PAV_W, (PAV_NE[1] - PAV_NW[1]) / PAV_W]; // W -> E
const PAV_V: P2 = [(PAV_SW[0] - PAV_NW[0]) / PAV_D, (PAV_SW[1] - PAV_NW[1]) / PAV_D]; // N -> S

const pavPt = (u: number, v: number): P2 => framePt(PAV_NW, PAV_U, PAV_V, u, v);
const pavRect = (u0: number, u1: number, v0: number, v1: number): P2[] => frameRect(PAV_NW, PAV_U, PAV_V, u0, u1, v0, v1);

const RVA_BANNER_COLS = [
  surf('paint', '#244775'), // blue
  surf('paint', '#1e2c4a'), // navy WELCOME
  surf('paint', '#d9be3e'), // yellow
  surf('paint', '#6c9c43'), // green
];

/** Hipped terracotta clay-tile roof over a rectangular wing ring. */
function hipRoofRect(b: Builder, ring: Ring, y: number, rise: number, over = 0.75) {
  const o = obb(ring);
  const hu = o.hu + over;
  const hv = o.hv + over;
  const inset = Math.min(hu * 0.85, hv);
  const P = (u: number, v: number, h: number): P3 => [
    o.c[0] + o.u[0] * u - o.u[1] * v,
    y + h,
    o.c[1] + o.u[1] * u + o.u[0] * v,
  ];
  const N = (nu: number, ny: number, nv: number): P3 => {
    const l = Math.hypot(nu, ny, nv) || 1;
    return [(o.u[0] * nu - o.u[1] * nv) / l, ny / l, (o.u[1] * nu + o.u[0] * nv) / l];
  };
  orientedFace(b, [P(-hu, -hv, 0), P(hu, -hv, 0), P(hu - inset, 0, rise), P(-hu + inset, 0, rise)], N(0, hv, -rise), PAL.rvtRoof);
  orientedFace(b, [P(-hu, hv, 0), P(hu, hv, 0), P(hu - inset, 0, rise), P(-hu + inset, 0, rise)], N(0, hv, rise), PAL.rvtRoof);
  for (const s of [-1, 1]) {
    orientedFace(
      b,
      [P(s * hu, -hv, 0), P(s * hu, hv, 0), P(s * (hu - inset), 0, rise)],
      N(s * rise, inset || 1, 0),
      PAL.rvtRoof,
    );
  }
  b.prism(
    [P(-hu, -hv, 0), P(hu, -hv, 0), P(hu, hv, 0), P(-hu, hv, 0)].map((p): P2 => [p[0], p[2]]),
    y - 0.18,
    y,
    PAL.rvtWhite,
    { top: false, bottom: PAL.rvaBand, collide: false, occlude: false },
  );
}

export default defineBuilding({
  id: 'halls-east-rvrc',
  replaces: ['w546382548', 'w427077072'],
  sources: [
    'dossiers/halls/rvrc-rva-01.jpg: RVA N elevation (3-storey red face-brick piers, white horizontal parapet bands, L3 glazing with raking steel columns, overhanging charcoal flat roof, east brick pavilion with huge cantilevered steel canopy & open deck, coloured house banners)',
    'dossiers/halls/rvrc-01.jpg: Ridge View Tower east elevation (8 storeys, coral-terracotta L1-L3, white L4-L8, paired dark casement windows with white angled awning hoods, central recessed corridor slot, terracotta hipped tiled roof)',
    'dossiers/halls/rvrc-02.jpg: Ridge View Tower twin-pier entrance, curved coral canopy on twin columns, RIDGE VIEW RESIDENCES sign, steps & stainless ramp',
    'OSM w546382548 (RVA) and w427077072 (Ridge View Tower) footprints and w1238323701 footpath',
  ],
  guesses: [
    'south hillside rear elevation of RVA repeats the red-brick pier and white spandrel gallery rhythm',
    'north, south and west sides of Ridge View Tower repeat the coral/white two-tone banded window pattern',
    'placement of the rvrc-02 twin-pier entrance on the north central projecting bay meeting footpath w1238323701',
    'exact interior layout of RVA L3 studio behind the glazed curtain wall',
  ],
  clearTrees: [
    // Keep the grassy lawn embankment immediately north of RVA clear of misplaced OSM trees (rvrc-rva-01 shows open lawn with small saplings)
    clean([
      [15, -112],
      [92, -135],
      [88, -148],
      [12, -124],
    ]),
  ],
  build(b, site) {
    // =========================================================================
    // 1. RIDGE VIEW ANNEX (RVA, w546382548)
    // =========================================================================
    const rvaPoly = clean(site.def('w546382548').poly);
    const rvaG = groundRange(site, rvaPoly);

    // Split RVA into:
    //   (a) Main 3-storey linear learning wing (south of [67.9,-100]..[81.2,-96.3] line)
    //   (b) East projecting 2-storey brick pavilion + cantilevered open-deck canopy (north finger)
    const mainWing = clipHalfPlane(rvaPoly, [70.0, -99.5], RVA_IN);
    const rvaDatum = 16.2; // main wing ground datum along north lawn
    const rvaFlH = 3.6;
    const rvaL2Y = rvaDatum + rvaFlH; // 19.8 m
    const rvaL3Y = rvaL2Y + rvaFlH; // 23.4 m
    const rvaRoofY = rvaL3Y + 3.5; // 26.9 m

    if (mainWing.length >= 3) {
      const base = rvaG.min - 2.0;
      const recessedMain = offset(mainWing, -1.6);

      // Recessed dark-glazed inner core for Levels 1 & 2 behind open galleries
      const rvaInner: FacadeRecipe = {
        kind: 'curtain',
        wall: PAL.rvaBrick,
        glass: PAL.glassDark,
        spandrel: PAL.rvaSteel,
        bay: 2.2,
        sill: 0.15,
        head: rvaFlH - 0.45,
        reveal: 0.1,
        mullion: { width: 0.07, depth: 0.1, surface: PAL.rvaSteel },
      };
      b.storeys(recessedMain, { y0: rvaDatum, floors: 2, floorH: rvaFlH, base }, rvaInner);

      // Level 1 & Level 2 crisp white horizontal gallery slabs & parapet bands around mainWing (rvrc-rva-01)
      b.prism(mainWing, base, rvaDatum + 0.1, PAL.concretePlinth, { top: PAL.paver, collide: true });
      for (const yy of [rvaL2Y, rvaL3Y]) {
        b.prism(mainWing, yy - 0.35, yy + 0.05, PAL.rvaBand, {
          top: PAL.paver,
          bottom: PAL.rvaBand,
          collide: true,
        });
        // Solid white parapet band (~0.75 m tall) with dark top metal rail along the north gallery
        const bandOut = offset(mainWing, 0.05);
        const bandIn = offset(mainWing, -0.25);
        b.prism(bandOut, yy, yy + 0.72, PAL.rvaBand, { holes: [bandIn], reach: 'always', collide: false });
        b.railing(offset(mainWing, -0.1), yy + 0.72, 0.35, PAL.rvaSteel, null, true);
      }

      // Rhythmic slender red face-brick vertical piers every ~4.5 m along the north/west/south galleries (rvrc-rva-01)
      const nA = framePt(RVA_E, RVA_U, RVA_IN, 0, 0);
      const nB = framePt(RVA_E, RVA_U, RVA_IN, 52, 0);
      const pierCount = 11;
      for (let i = 0; i <= pierCount; i++) {
        const u = (52 * i) / pierCount;
        wallBox(b, nB, nA, u - 0.32, u + 0.32, rvaDatum - 1.5, rvaL3Y + 0.05, -0.55, 0.12, PAL.rvaBrick, 'far', true);
      }

      // Iconic coloured RVRC house banners hung along Level 2 parapet (rvrc-rva-01)
      for (let i = 0; i < 4; i++) {
        const u0 = 11.5 + i * 7.8;
        wallBox(b, nB, nA, u0, u0 + 1.85, rvaL2Y + 0.15, rvaL2Y + 2.35, 0.1, 0.18, RVA_BANNER_COLS[i], 'mid');
      }

      // Level 3 continuous glazed studio/dining pavilion (recessed ~1.6 m) + angled raking steel columns (rvrc-rva-01)
      b.glazing(recessedMain, {
        y0: rvaL3Y,
        y1: rvaRoofY - 0.3,
        bay: 2.0,
        glass: PAL.glassTeal,
        mullion: { width: 0.07, depth: 0.1, surface: PAL.rvaSteel },
        transoms: [rvaL3Y + 1.15],
        closed: true,
        reach: 'far',
      });
      // Angled raking dark-grey steel columns along north gallery supporting overhanging roof fascia
      for (let i = 0; i <= pierCount; i++) {
        const u = (52 * i) / pierCount;
        const pBot = framePt(RVA_E, RVA_U, RVA_IN, u, 0.3);
        const pTop = framePt(RVA_E, RVA_U, RVA_IN, u, -1.0);
        strut(b, [pBot[0], rvaL3Y, pBot[1]], [pTop[0], rvaRoofY - 0.3, pTop[1]], 0.16, 0.16, PAL.rvaSteel, 'far');
      }

      // Overhanging flat charcoal steel roof canopy over main wing (rvrc-rva-01)
      b.prism(offset(mainWing, 1.35), rvaRoofY - 0.45, rvaRoofY + 0.25, PAL.rvaRoof, {
        top: PAL.rvaRoof,
        bottom: PAL.rvaSteel,
        reach: 'always',
      });
    }

    // 1b. RVA East Projecting Pavilion & Huge Cantilevered Open-Deck Canopy (left side of rvrc-rva-01!)
    const pavDatum = 14.4;
    const pavL2Y = pavDatum + 3.6; // 18.0 m
    const pavDeckY = pavL2Y + 3.6; // 21.6 m (open rooftop deck!)
    const pavCanopyY = pavDeckY + 4.3; // 25.9 m (soars high above open deck)

    // Lower 2-storey stepped red-brick mass: solid red-brick west-front stair/utility volume + glazed east corner
    b.prism(pavRect(0.0, 5.2, 6.0, PAV_D), pavDatum - 2.0, pavDeckY, PAL.rvaBrick, {
      top: PAL.paver,
      reach: 'always',
    });
    // Lower L1 solid red-brick projecting box at the NW front corner (very prominent in rvrc-rva-01!)
    b.prism(pavRect(-0.2, 4.8, 1.0, 7.5), pavDatum - 2.0, pavL2Y + 1.0, PAL.rvaBrick, {
      top: PAL.paver,
      reach: 'always',
    });
    // Glazed L1 & L2 east half of the pavilion (v = 4..PAV_D, u = 5.0..PAV_W)
    b.glazing(pavRect(5.0, PAV_W - 0.3, 4.5, PAV_D - 0.5), {
      y0: pavDatum - 0.5,
      y1: pavDeckY - 0.3,
      bay: 2.1,
      glass: PAL.glassTeal,
      mullion: { width: 0.08, depth: 0.12, surface: PAL.rvaSteel },
      transoms: [pavL2Y],
      closed: true,
      reach: 'far',
    });
    // Open L2 & L3 deck slabs + dark railings
    b.prism(pavRect(0, PAV_W, 1.0, PAV_D), pavL2Y - 0.3, pavL2Y, PAL.rvaBrick, {
      top: PAL.paver,
      bottom: PAL.rvaSteel,
      reach: 'always',
    });
    b.prism(pavRect(0, PAV_W, 1.0, PAV_D), pavDeckY - 0.35, pavDeckY, PAL.rvaBrick, {
      top: PAL.paver,
      bottom: PAL.rvaSteel,
      reach: 'always',
    });
    b.railing(pavRect(0.2, PAV_W - 0.2, 1.2, PAV_D - 0.2), pavDeckY, 1.05, PAL.steel, null, true);

    // Slender dark-grey round steel columns supporting the cantilevered pavilion canopy (rvrc-rva-01)
    for (const [cu, cv] of [
      [0.6, 1.5],
      [PAV_W - 0.6, 1.5],
      [0.6, 14.5],
      [PAV_W - 0.6, 14.5],
      [0.6, 27.5],
      [PAV_W - 0.6, 27.5],
    ] as const) {
      const cp = pavPt(cu, cv);
      b.column(cp[0], cp[1], 0.18, pavDatum - 0.5, pavCanopyY - 0.2, PAL.rvaSteel, 'far');
    }

    // Huge oversailing flat charcoal steel canopy roof over the East Pavilion (~3.5 m overhang!)
    const canOuter = pavRect(-3.6, PAV_W + 3.6, -2.5, PAV_D + 1.5);
    const canHole = pavRect(1.5, PAV_W - 1.5, 0.5, 11.5); // skylight bay over open deck
    b.prism(canOuter, pavCanopyY - 0.55, pavCanopyY + 0.2, PAL.rvaRoof, {
      holes: [canHole],
      top: PAL.rvaRoof,
      bottom: PAL.rvaSteel,
      reach: 'always',
    });
    // Perforated steel skylight louvre slats across the open canopy bay (rvrc-rva-01!)
    for (let k = 0; k <= 10; k++) {
      const vv = 0.8 + (10.4 * k) / 10;
      const p0 = pavPt(1.4, vv);
      const p1 = pavPt(PAV_W - 1.4, vv);
      strut(b, [p0[0], pavCanopyY - 0.15, p0[1]], [p1[0], pavCanopyY - 0.15, p1[1]], 0.1, 0.28, PAL.rvaSteel, 'mid');
    }

    // External open-air steel stair linking main wing L2/L3 to the East Pavilion (rvrc-rva-01 centre-left)
    b.stairs(pavPt(-2.4, 21.0), pavPt(-2.4, 15.0), 1.8, rvaL2Y, pavDeckY, PAL.steel);
    b.railing([pavPt(-3.4, 21.0), pavPt(-3.4, 15.0)], rvaL2Y + 1.0, 1.0, PAL.steel);

    // =========================================================================
    // 2. RIDGE VIEW TOWER (w427077072) — 8 storeys, coral L1-L3, white L4-L8, hip roof
    // =========================================================================
    // The east face is one plane with a 2 m corridor slot (rvrc-01); OSM draws a wide shallow notch there instead.
    const RVT_SE: P2 = [62.1, -125.88],
      RVT_NE: P2 = [70.24, -150.44];
    const eastAt = (u: number, d: number) => framePt(RVT_SE, [0.3146, -0.9492], [-0.9492, -0.3146], u, d);
    const SLOT = [11.2, 13.2];
    const osmTower = site.def('w427077072').poly;
    const k = osmTower.findIndex((p) => dist2(p, RVT_SE) < 0.1);
    if (dist2(osmTower[k + 5], RVT_NE) > 0.1) throw new Error('Ridge View Tower outline changed');
    const rvtPoly = clean([...osmTower.slice(0, k + 1), eastAt(SLOT[0], 0), eastAt(SLOT[0], 2), eastAt(SLOT[1], 2), eastAt(SLOT[1], 0), ...osmTower.slice(k + 5)]);
    const rvtG = groundRange(site, rvtPoly);
    const rvtDatum = rvtG.min + 0.1; // ~15.2 m
    const rvtFlH = 3.0;
    const rvtMidY = rvtDatum + 3 * rvtFlH; // 24.2 m (top of 3 coral storeys)
    const rvtTopY = rvtDatum + 8 * rvtFlH; // 39.2 m (top of 5 white storeys = 24.0 m eaves)

    const coralRecipe: FacadeRecipe = {
      kind: 'punched',
      wall: PAL.rvtCoral,
      spandrel: PAL.rvtCoral,
      glass: PAL.glassDark,
      bay: 2.7,
      open: 0.5,
      sill: 0.85,
      head: 2.15,
      reveal: 0.25,
      endPier: 0.6,
      mullion: { width: 0.08, depth: 0.04, surface: PAL.rvtWhite },
    };
    const whiteRecipe: FacadeRecipe = {
      ...coralRecipe,
      wall: PAL.rvtWhite,
      spandrel: PAL.rvtWhite,
    };

    // Detect the central projecting north entrance face ([40.3,-164.7] -> [52.8,-160.5], L=13.1 m) for twin blank piers (rvrc-02)
    const isEntranceFace = (a: P2, c: P2) => {
      const mx = (a[0] + c[0]) / 2;
      const mz = (a[1] + c[1]) / 2;
      return dist2([mx, mz], [46.5, -162.6]) < 2.0;
    };

    const inSlot = (a: P2, c: P2) => dist2([(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], eastAt(12.2, 1.3)) < 1.3;

    // Lower 3 coral-terracotta storeys (L1..L3)
    b.storeys(rvtPoly, { y0: rvtDatum, floors: 3, floorH: rvtFlH, base: rvtG.min - 2.0 }, (a, c, len) => {
      if (inSlot(a, c)) return { ...whiteRecipe, kind: 'blank' };
      if (isEntranceFace(a, c)) return { ...coralRecipe, kind: 'blank' };
      if (len < 3.6) return { ...coralRecipe, kind: 'blank' };
      return coralRecipe;
    });
    // Projecting coral-terracotta band ledge capping Level 3 (very crisp in rvrc-01 & rvrc-02!)
    b.prism(offset(rvtPoly, 0.22), rvtMidY - 0.25, rvtMidY + 0.12, PAL.rvtCoral, {
      reach: 'far',
      collide: false,
      bottom: PAL.rvtCoral,
      occlude: false,
    });

    // Upper 5 crisp white storeys (L4..L8)
    b.storeys(rvtPoly, { y0: rvtMidY, floors: 5, floorH: rvtFlH }, (a, c, len) => {
      if (isEntranceFace(a, c)) return { ...whiteRecipe, kind: 'blank' };
      if (len < 3.6) return { ...whiteRecipe, kind: 'blank' };
      return whiteRecipe;
    });

    // A white hood over every window, and railed openings up the corridor slot with a breeze-block screen at its foot (rvrc-01)
    rvtPoly.forEach((a, i) => {
      const c = rvtPoly[(i + 1) % rvtPoly.length],
        len = dist2(a, c);
      if (len < 3.6 || isEntranceFace(a, c)) return;
      const n = Math.max(1, Math.round((len - 1.2) / 2.7)),
        w = (len - 1.2) / n;
      for (let f = 0; f < 8; f++)
        for (let j = 0; j < n; j++) {
          const m = 0.6 + (j + 0.5) * w,
            y = rvtDatum + f * rvtFlH + 2.17;
          wallBox(b, a, c, m - w * 0.27, m + w * 0.27, y, y + 0.09, 0, 0.6, PAL.rvtHood, 'near', false);
        }
    });
    const slotA = eastAt(SLOT[1], 1.95),
      slotC = eastAt(SLOT[0], 1.95);
    for (let f = 0; f < 8; f++) {
      const y = rvtDatum + f * rvtFlH;
      wallBox(b, slotA, slotC, 0, 2, y + (f ? 1 : 0.3), y + 2.6, 0, 0.04, f ? PAL.glassDark : PAL.rvaBand, 'mid', false);
      if (!f) continue;
      wallBox(b, slotA, slotC, 0, 2, y - 0.1, y + 0.6, 1.7, 1.95, PAL.rvtWhite, 'far', false);
      b.railing([eastAt(SLOT[0], 0.1), eastAt(SLOT[1], 0.1)], y + 0.6, 0.45, PAL.steel);
    }

    // Hipped terracotta clay-tile roof crowning Ridge View Tower (rvrc-01)
    // Compose main hipped roof over the tower OBB + small cross-hip over the central projecting bay
    const o = obb(rvtPoly);
    const roofHv = Math.max(8.5, o.hv - 4.2);
    const mainRoofRect = clean([
      [o.c[0] - o.u[0] * o.hu - o.u[1] * roofHv, o.c[1] - o.u[1] * o.hu + o.u[0] * roofHv],
      [o.c[0] + o.u[0] * o.hu - o.u[1] * roofHv, o.c[1] + o.u[1] * o.hu + o.u[0] * roofHv],
      [o.c[0] + o.u[0] * o.hu + o.u[1] * roofHv, o.c[1] + o.u[1] * o.hu - o.u[0] * roofHv],
      [o.c[0] - o.u[0] * o.hu + o.u[1] * roofHv, o.c[1] - o.u[1] * o.hu - o.u[0] * roofHv],
    ]);
    hipRoofRect(b, mainRoofRect, rvtTopY, 6.8, 0.7);
    // Central transverse hip roof covering the projecting N/S entrance bays
    const crossRect = clean([
      [38.5, -165.0],
      [53.0, -160.2],
      [44.5, -132.5],
      [30.5, -137.5],
    ]);
    hipRoofRect(b, crossRect, rvtTopY, 6.6, 0.65);
    // Close flat deck underneath roof eaves so no gaps peek from below
    b.prism(rvtPoly, rvtTopY - 0.15, rvtTopY + 0.05, PAL.rvtWhite, {
      top: PAL.rvtRoof,
      bottom: false,
      collide: false,
      occlude: false,
    });

    // Twin-pier entrance detail, vertical slot windows, curved coral canopy & RIDGE VIEW RESIDENCES sign (rvrc-02)
    const eA: P2 = [40.3, -164.7];
    const eB: P2 = [52.8, -160.5]; // edgeNormal(eA, eB) = [0.32, -0.95] (NNE outward!)
    const eL = dist2(eA, eB);
    const eMid = eL / 2;
    // Recessed vertical square corridor openings between the twin piers on L2..L4 (cleanly above canopy!)
    for (const dy of [4.8, 8.1, 11.4]) {
      const yy = rvtDatum + dy;
      wallBox(b, eA, eB, eMid - 0.8, eMid + 0.8, yy, yy + 1.8, -0.1, 0.14, PAL.glassDark, 'mid');
    }
    // Projecting coral concrete entrance canopy on twin round columns (rvrc-02)
    const eG = site.ground((eA[0] + eB[0]) / 2, (eA[1] + eB[1]) / 2);
    wallBox(b, eA, eB, eMid - 2.8, eMid + 2.8, eG + 3.0, eG + 3.7, 0.0, 2.4, PAL.rvtCoral, 'far', false);
    const en = edgeNormal(eA, eB);
    const et: P2 = [(eB[0] - eA[0]) / eL, (eB[1] - eA[1]) / eL];
    for (const du of [-2.1, 2.1]) {
      const cx = eA[0] + et[0] * (eMid + du) + en[0] * 1.9;
      const cz = eA[1] + et[1] * (eMid + du) + en[1] * 1.9;
      b.column(cx, cz, 0.28, eG - 0.5, eG + 3.05, PAL.rvtCoral, 'mid');
    }
    // Glazed entrance doors under canopy
    wallBox(b, eA, eB, eMid - 1.6, eMid + 1.6, eG, eG + 2.9, -0.05, 0.12, PAL.glassDark, 'mid');
    // "RIDGE VIEW / RESIDENCES" dark 3D lettering cleanly centred on the right coral pier (rvrc-02)
    wallText(b, eA, eB, 'RIDGE VIEW', {
      fromLeft: eMid + 1.05,
      y: rvtDatum + 6.5,
      height: 0.36,
      out: 0.12,
      surface: PAL.signDark,
      reach: 'mid',
    });
    wallText(b, eA, eB, 'RESIDENCES', {
      fromLeft: eMid + 1.0,
      y: rvtDatum + 5.85,
      height: 0.36,
      out: 0.12,
      surface: PAL.signDark,
      reach: 'mid',
    });
    // Entrance concrete steps leading up from footpath w1238323701
    const stLow: P2 = [eA[0] + et[0] * eMid + en[0] * 4.8, eA[1] + et[1] * eMid + en[1] * 4.8];
    const stHigh: P2 = [eA[0] + et[0] * eMid + en[0] * 1.6, eA[1] + et[1] * eMid + en[1] * 1.6];
    const stG0 = site.ground(stLow[0], stLow[1]);
    if (eG > stG0 + 0.25) {
      b.stairs(stLow, stHigh, 3.0, stG0, eG + 0.1, PAL.concretePlinth);
    }
  },
});
