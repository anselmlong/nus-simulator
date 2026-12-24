import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  obb,
  surf,
  type FacadeRecipe,
  type P2,
  type P3,
} from '../../bake/builder.ts';
import { groundRange, horizLouvres, outwardEdge, PAL, wallBox, wallText } from './kit.ts';

/**
 * MD10 — Department of Anatomy.
 *
 * Per medicine-md-02.jpg: pale mint-grey painted render block combining:
 * - A projecting east/SE stair-and-balcony end wing with a distinctive sloped mono-pitch parapet,
 *   stacked recessed open-air balconies screened by dark bronze-brown horizontal metal louvres,
 *   teal-green pipe railings, and dark-grey 3D MEDICINE MD 10 lettering
 * - A main laboratory wing topped by a shallow curved grey metal barrel-vault roof with perimeter
 *   safety rail, open-air balcony corridors, and vertical stacks of brown metal sunshade louvres.
 */
const MINT = PAL.paleMint;
const BARREL_GREY = surf('metal', '#a8a3a6');
const LOUVRE_BRONZE = surf('louvre', '#2f2926');

const MD10_FACADE: FacadeRecipe = {
  kind: 'ribbon',
  wall: MINT,
  glass: PAL.glassDark,
  spandrel: surf('render', '#d8dcd9'),
  bay: 2.0,
  sill: 1.15,
  head: 2.9,
  reveal: 0.55,
  mullion: { width: 0.08, depth: 0.08, surface: PAL.darkGrey },
  ledge: { depth: 0.5, thick: 0.25, at: 0, surface: PAL.lightGrey },
  endPier: 1.4,
};

export default defineBuilding({
  id: 'medicine-md10',
  replaces: ['w141908489'],
  sources: [
    'dossiers/medicine/medicine-md-02.jpg: pale mint-grey render, sloped mono-pitch parapet with MEDICINE MD 10 sign, stacked dark-brown horizontal louvre bays with teal-green pipe railings, shallow curved grey barrel-vault roof with perimeter safety rail',
    'OSM w141908489 footprint (4 levels / 16.8 m)',
  ],
  guesses: [
    'north, west and south faces repeat the pale mint-grey render and balcony corridor articulation',
    'whether MD10 was repainted after the Nov 2006 photograph',
  ],
  build(b, site) {
    const poly = clean(site.def('w141908489').poly);
    const g = groundRange(site, poly);
    const y0 = g.min + 0.15;
    const low = g.min - 1.5;
    const floors = 4;
    const floorH = 4.1;
    const top = y0 + floors * floorH; // ~16.4 m above low ground

    // --- Main 4-storey pale mint-grey laboratory block
    b.storeys(poly, { y0, floors, floorH, parapet: 0.85, base: low }, MD10_FACADE);
    b.roof(poly, top, 0.85, PAL.roofDeck, MINT);

    // --- Shallow curved grey metal barrel-vault roof spanning the main laboratory wing (medicine-md-02.jpg right)
    const o = obb(poly);
    const u = o.u; // long axis along WNW-ESE
    const v: P2 = [-u[1], u[0]]; // cross axis
    const vaultU0 = -o.hu * 0.72;
    const vaultU1 = o.hu * 0.58;
    const vaultHalfV = o.hv * 0.72;
    const rise = 2.6;
    const segs = 8;
    const pt = (pu: number, pv: number, py: number): P3 => [
      o.c[0] + u[0] * pu + v[0] * pv,
      py,
      o.c[1] + u[1] * pu + v[1] * pv,
    ];
    for (let i = 0; i < segs; i++) {
      const t0 = -1 + (2 * i) / segs;
      const t1 = -1 + (2 * (i + 1)) / segs;
      const yA = top + 0.8 + rise * (1 - t0 * t0);
      const yB = top + 0.8 + rise * (1 - t1 * t1);
      const pv0 = t0 * vaultHalfV;
      const pv1 = t1 * vaultHalfV;
      const tm = (t0 + t1) / 2;
      const slope = -2 * rise * (tm / vaultHalfV);
      const ny = 1 / Math.hypot(1, slope);
      const nv = -slope * ny;
      const nrm: P3 = [v[0] * nv, ny, v[1] * nv];
      b.face(
        [pt(vaultU0, pv0, yA), pt(vaultU1, pv0, yA), pt(vaultU1, pv1, yB), pt(vaultU0, pv1, yB)],
        nrm,
        BARREL_GREY,
        'always',
      );
      // Gable end closures under the barrel vault
      b.face(
        [pt(vaultU1, pv0, top + 0.8), pt(vaultU1, pv1, top + 0.8), pt(vaultU1, pv1, yB), pt(vaultU1, pv0, yA)],
        [u[0], 0, u[1]],
        BARREL_GREY,
        'far',
      );
      b.face(
        [pt(vaultU0, pv1, top + 0.8), pt(vaultU0, pv0, top + 0.8), pt(vaultU0, pv0, yA), pt(vaultU0, pv1, yB)],
        [-u[0], 0, -u[1]],
        BARREL_GREY,
        'far',
      );
    }
    // Perimeter steel safety rail on the curved roof fascia edge
    b.railing(
      [
        [o.c[0] + u[0] * vaultU1 - v[0] * vaultHalfV, o.c[1] + u[1] * vaultU1 - v[1] * vaultHalfV],
        [o.c[0] + u[0] * vaultU1 + v[0] * vaultHalfV, o.c[1] + u[1] * vaultU1 + v[1] * vaultHalfV],
      ],
      top + 0.85,
      1.05,
      PAL.darkGrey,
    );

    // --- Iconic sloped mono-pitch east stair/balcony end wing with MEDICINE MD 10 sign (medicine-md-02.jpg left)
    const [eastA, eastB] = outwardEdge([624.6, 31.2], [632.7, 21.4], 0.9, 0.4);
    const [eastBA, eastBB] = outwardEdge([632.7, 21.4], [627.0, 7.7], 0.92, -0.38);
    const eN = edgeNormal(eastA, eastB);
    // Clean pale mint-green wall plane carrying the sloped parapet & MEDICINE MD 10 sign (clear of stair bay step)
    wallBox(b, eastA, eastB, 0, dist2(eastA, eastB), low, top, -0.2, 2.8, MINT, 'always');
    // Triangular sloped parapet rising 3.6 m higher on the south-left end (eastB) than the north-right end (eastA)
    const pFrontA: P2 = [eastA[0] + eN[0] * 2.8, eastA[1] + eN[1] * 2.8];
    const pFrontB: P2 = [eastB[0] + eN[0] * 2.8, eastB[1] + eN[1] * 2.8];
    const pBackA: P2 = [eastA[0] + eN[0] * 1.8, eastA[1] + eN[1] * 1.8];
    const pBackB: P2 = [eastB[0] + eN[0] * 1.8, eastB[1] + eN[1] * 1.8];
    const yHigh = top + 3.8;
    const yLow = top + 0.9;
    b.face(
      [
        [pFrontA[0], top, pFrontA[1]],
        [pFrontB[0], top, pFrontB[1]],
        [pFrontB[0], yHigh, pFrontB[1]],
        [pFrontA[0], yLow, pFrontA[1]],
      ],
      [eN[0], 0, eN[1]],
      MINT,
      'always',
    );
    b.face(
      [
        [pBackB[0], top, pBackB[1]],
        [pBackA[0], top, pBackA[1]],
        [pBackA[0], yLow, pBackA[1]],
        [pBackB[0], yHigh, pBackB[1]],
      ],
      [-eN[0], 0, -eN[1]],
      MINT,
      'far',
    );
    b.face(
      [
        [pFrontA[0], yLow, pFrontA[1]],
        [pFrontB[0], yHigh, pFrontB[1]],
        [pBackB[0], yHigh, pBackB[1]],
        [pBackA[0], yLow, pBackA[1]],
      ],
      [0, 1, 0],
      MINT,
      'far',
    );
    // Bold dark-grey 3D MEDICINE MD 10 lettering on the mint-green sloped wall
    wallText(b, eastA, eastB, 'MEDICINE MD 10', {
      fromLeft: 3.1,
      y: top - 3.0,
      height: 0.52,
      out: 2.88,
      spacing: 1.03,
      surface: PAL.signDark,
      reach: 'mid',
      depth: 0.12,
    });

    // Stacked dark bronze-brown horizontal sunshade louvre screens + teal-green balcony railings (medicine-md-02.jpg)
    const eLen = dist2(eastA, eastB);
    const rN = edgeNormal(eastBA, eastBB);
    for (let fl = 1; fl < floors; fl++) {
      const fy = y0 + fl * floorH;
      // Left stacked balcony louvre screen (near eastB = left side of sloped wing)
      horizLouvres(b, eastA, eastB, eLen - 3.2, eLen - 0.3, fy + 2.0, fy + 3.6, {
        step: 0.24,
        thick: 0.08,
        depth: 0.45,
        out: 2.8,
        surface: LOUVRE_BRONZE,
        reach: 'near',
      });
      wallBox(b, eastA, eastB, eLen - 3.2, eLen - 0.3, fy + 2.0, fy + 3.6, 2.78, 2.95, LOUVRE_BRONZE, 'mid');
      // Right corner vertical stack of projecting brown sunshade louvres (medicine-md-02.jpg far right)
      horizLouvres(b, eastBA, eastBB, 0.5, 3.8, fy + 1.8, fy + 3.6, {
        step: 0.24,
        thick: 0.08,
        depth: 0.55,
        out: 0.06,
        surface: LOUVRE_BRONZE,
        reach: 'near',
      });
      // Teal-green metal pipe balustrade along the open balcony corridor
      b.railing(
        [
          [lerp(eastBA[0], eastBB[0], 0.15) + rN[0] * 0.35, lerp(eastBA[1], eastBB[1], 0.15) + rN[1] * 0.35],
          [lerp(eastBA[0], eastBB[0], 0.85) + rN[0] * 0.35, lerp(eastBA[1], eastBB[1], 0.85) + rN[1] * 0.35],
        ],
        fy + 0.95,
        0.55,
        PAL.tealPipe,
      );
    }
  },
});
