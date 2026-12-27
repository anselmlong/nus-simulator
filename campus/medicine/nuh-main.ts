import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  offset,
  surf,
  type FacadeRecipe,
  type P2,
} from '../../bake/builder.ts';
import { circleRing, groundRange, localRect, nuhCross, outwardEdge, PAL, strut, wallBox, wallText } from './kit.ts';

/**
 * NUH Main Building (National University Hospital).
 *
 * East Lobby F entrance over-clad in crisp white composite panels with two continuous dark
 * bronze-tinted ribbon-window bands, raised NUH logo pediment, red "1 MAIN BUILDING" badge,
 * angular faceted crimson-red porte-cochère with circular roof oculus and V-piers (nuh-main-01..03.jpg),
 * covered link canopy to Kent Ridge MRT Exit A, west Ambulance bay (md6-03.jpg), and 3-storey
 * podium carrying 4-to-7-storey ward bars.
 *
 * Replaces only the NUH Main Building parts listed in medicine.json.
 */
const CLAD_WHITE = surf('render', '#e6eaee');
const OLD_CONC = surf('concrete', '#d4d6d3');
const RIBBON_DARK = surf('glass', '#232c36');
const RED_CANOPY = PAL.nuhRed;

const LOBBY_F_FACADE: FacadeRecipe = {
  kind: 'ribbon',
  wall: CLAD_WHITE,
  glass: RIBBON_DARK,
  spandrel: CLAD_WHITE,
  bay: 4.5,
  sill: 1.5,
  head: 2.85,
  reveal: 0.22,
  mullion: { width: 0.24, depth: 0.14, surface: CLAD_WHITE },
  endPier: 1.8,
};

const WARD_FACADE: FacadeRecipe = {
  kind: 'ribbon',
  wall: OLD_CONC,
  glass: RIBBON_DARK,
  spandrel: OLD_CONC,
  bay: 2.2,
  sill: 1.1,
  head: 2.75,
  reveal: 0.45,
  ledge: { depth: 0.75, thick: 0.16, at: 2.8, surface: OLD_CONC },
  fins: { every: 1, depth: 0.65, width: 0.22, surface: OLD_CONC },
  endPier: 1.2,
};

const WARD_IDS = [
  'w1561302391',
  'w1561302394',
  'w1561302397',
  'w1561302398',
  'w1561302399',
  'w1561302400',
  'w1561302401',
  'w1561302402',
  'w1561302446',
  'w1561302447',
  'w1561302451',
  'w1561302471',
  'w1561302476',
  'w1561302487',
  'w1561302490',
  'w1561302491',
] as const;

export default defineBuilding({
  id: 'medicine-nuh-main',
  replaces: [
    'r21426199_0',
    'r21426200_0',
    'w1561302452',
    'w1561302453',
    'w1561302454',
    'w1561302459',
    'w1561302460',
    'w439134475',
    ...WARD_IDS,
  ],
  sources: [
    'dossiers/medicine/nuh-main-01.jpg, nuh-main-02.jpg, nuh-main-03.jpg: Lobby F white composite panel cladding, two dark horizontal ribbon-window bands, raised NUH pediment + cross logo, red 1 MAIN BUILDING badge, angular crimson-red porte-cochère with circular skylight oculus & V-piers',
    'dossiers/medicine/nuh-main-04.jpg: 1986 exposed concrete sunshade box-hood fin articulation on older ward blocks',
    'dossiers/medicine/md6-03.jpg: NW Ambulance bay 1-storey white concrete porte-cochère on square columns with bold red 3D AMBULANCE sign and 3-storey white-panelled wall block above',
    'dossiers/medicine/krmrt-03.jpg: circular roof skylight oculus in red Lobby F canopy & glazed retail underpass',
    'OSM r21426199_0 / r21426200_0 and medicine.json building:part footprints (podium green roof #5e6e51)',
  ],
  guesses: [
    'interior rear ward blocks retain the 1986 concrete fin articulation from nuh-main-04.jpg',
    'exact skylight oculus diameter (9 m) and Lobby F interior depth behind the glazed shopfront',
  ],
  build(b, site) {
    // =========================================================================
    // 1. 3-STOREY CLINICAL PODIUM BASE (r21426200_0) WITH PLANTED ROOF SECTIONS
    // =========================================================================
    const podDef = site.def('r21426200_0');
    // Ward blocks stand on the podium's own outline, so its walls keep just inside theirs
    const pod = offset(clean(podDef.poly), -0.12);
    const podHoles = (podDef.holes ?? []).map((h) => offset(clean(h), 0.12));
    const gPod = groundRange(site, pod);
    const podY0 = 20.0;
    const podTop = podY0 + 12.6;
    b.storeys(
      pod,
      { y0: podY0, floors: 3, floorH: 4.2, parapet: 0.9, base: gPod.min - 1.5, holes: podHoles },
      { ...LOBBY_F_FACADE, wall: OLD_CONC, spandrel: OLD_CONC },
    );
    b.roof(pod, podTop, 0.9, PAL.roofGreen, OLD_CONC, podHoles);

    // =========================================================================
    // 2. UPPER WARD BARS & LINK BLOCKS IN medicine.json
    // =========================================================================
    for (const id of WARD_IDS) {
      const d = site.def(id);
      const r = clean(d.poly);
      const g = groundRange(site, r);
      const lv = Math.max(1, d.levels);
      const yBase = Math.max(g.min + 0.15, 20.0);
      const fh = Math.max(3.6, d.height / lv);
      const top = yBase + lv * fh;
      b.storeys(
        r,
        { y0: yBase, floors: lv, floorH: fh, parapet: 0.9, base: g.min - 1.5 },
        lv >= 4 ? WARD_FACADE : { ...LOBBY_F_FACADE, wall: CLAD_WHITE, spandrel: CLAD_WHITE },
      );
      b.roof(r, top, 0.9, PAL.roofDeck, lv >= 4 ? OLD_CONC : CLAD_WHITE);
      if (lv >= 4) b.roofPlant(r, top, PAL.louvreGrey);
    }

    // =========================================================================
    // 3. EAST LOBBY F ENTRANCE BLOCK (w1561302452, w1561302453, w1561302454)
    //    Faces east along x = 851.3 (z = 207.7..281.6) directly across from KR MRT Exit A
    // =========================================================================
    const y0 = 20.3;
    const lowE = 18.5;
    const fH = 4.05;
    const mainTop = y0 + 4 * fH; // ~36.5 m (+16.2 m above Lobby F driveway)

    for (const id of ['w1561302452', 'w1561302453', 'w1561302454'] as const) {
      const r = clean(site.def(id).poly);
      // Ground floor recessed glazed Lobby F & retail strip (Coffee Bean & Tea Leaf)
      b.storeys(
        offset(r, -1.6),
        { y0, floors: 1, floorH: fH + 0.6, base: lowE },
        {
          kind: 'curtain',
          wall: CLAD_WHITE,
          glass: PAL.glassDark,
          spandrel: CLAD_WHITE,
          bay: 2.0,
          sill: 0.1,
          head: fH + 0.2,
          reveal: 0.08,
          mullion: { width: 0.08, depth: 0.08, surface: PAL.darkGrey },
        },
      );
      // Levels 2-4 crisp matte white composite panels with two continuous recessed dark ribbon bands
      b.storeys(r, { y0: y0 + fH + 0.6, floors: 3, floorH: fH - 0.2, parapet: 1.6 }, (a, c) =>
        // Top level (Level 4) is mostly solid white composite panels above the two ribbon bands
        dist2(a, c) > 10 ? LOBBY_F_FACADE : { ...LOBBY_F_FACADE, kind: 'blank' },
      );
      b.roof(r, mainTop, 1.6, PAL.roofDeck, CLAD_WHITE);
    }

    // Blank crisp white upper composite-panel fascia band across Level 4 on the east Lobby F face (nuh-main-01..03.jpg)
    const [eastA, eastB] = outwardEdge([851.2, 207.7], [851.3, 281.6], 1, 0);
    const eLen = dist2(eastA, eastB);
    // Standing east looking west at Lobby F: eastB (south, z=281.6) is LEFT, eastA (north, z=207.7) is RIGHT!
    const eAlong: P2 = [(eastA[0] - eastB[0]) / eLen, (eastA[1] - eastB[1]) / eLen];
    const eN = edgeNormal(eastA, eastB); // pointing east (+1, 0)
    // Solid white composite top band hiding Level 4 ribbon so ONLY two crisp horizontal dark ribbon bands read (Levels 2 & 3)
    wallBox(b, eastA, eastB, 0, eLen, y0 + 12.3, mainTop + 1.6, -0.05, 0.16, CLAD_WHITE, 'always');
    // Subtle dark horizontal composite-panel score lines across the white Lobby F east face
    for (const dy of [5.1, 8.8, 12.4, 14.3, 16.0]) {
      wallBox(b, eastA, eastB, 0, eLen, y0 + dy, y0 + dy + 0.06, 0.16, 0.19, PAL.midGrey, 'near');
    }

    // Raised rectangular white parapet pediment carrying NUH cross + NUH / National University Hospital (nuh-main-01..03.jpg)
    wallBox(b, eastA, eastB, eLen - 50.0, eLen - 25.0, mainTop + 1.5, mainTop + 4.6, -0.5, 0.18, CLAD_WHITE, 'always');
    nuhCross(
      b,
      [eastB[0] + eAlong[0] * 31.8 + eN[0] * 0.22, mainTop + 2.2, eastB[1] + eAlong[1] * 31.8 + eN[1] * 0.22],
      eAlong,
      3.1,
      'far',
    );
    wallText(b, eastA, eastB, 'NUH', {
      fromLeft: 34.8,
      y: mainTop + 2.15,
      height: 1.95,
      out: 0.24,
      spacing: 1.05,
      surface: PAL.nuhBlue,
      reach: 'far',
      depth: 0.14,
    });
    wallText(b, eastA, eastB, 'National University Hospital', {
      fromLeft: 34.9,
      y: mainTop + 1.05,
      height: 0.56,
      out: 0.24,
      surface: PAL.nuhBlue,
      reach: 'mid',
    });

    // Upper-right red square "1" + dark blue "MAIN BUILDING" badge (nuh-main-03.jpg)
    wallBox(b, eastA, eastB, eLen - 64.0, eLen - 61.5, mainTop - 1.3, mainTop + 1.2, 0.16, 0.28, RED_CANOPY, 'far');
    wallText(b, eastA, eastB, '1', {
      fromLeft: 62.2,
      y: mainTop - 0.75,
      height: 1.5,
      out: 0.3,
      surface: PAL.signWhite,
      reach: 'mid',
    });
    wallText(b, eastA, eastB, 'MAIN', {
      fromLeft: 64.5,
      y: mainTop + 0.15,
      height: 0.85,
      out: 0.24,
      surface: PAL.nuhBlue,
      reach: 'mid',
    });
    wallText(b, eastA, eastB, 'BUILDING', {
      fromLeft: 64.5,
      y: mainTop - 0.95,
      height: 0.85,
      out: 0.24,
      surface: PAL.nuhBlue,
      reach: 'mid',
    });

    // =========================================================================
    // 4. ANGULAR FACETED CRIMSON-RED LOBBY F PORTE-COCHÈRE (w1561302459)
    //    Deep chamfered crimson fascia, circular skylight oculus, angled piers
    // =========================================================================
    const canopyPoly = clean(site.def('w1561302459').poly);
    const canY0 = y0 + 4.4;
    const canY1 = y0 + 6.7;
    const oculus = circleRing(861.5, 232.0, 4.6, 16);
    // Main faceted crimson-red canopy body with circular oculus cutout
    b.prism(canopyPoly, canY0, canY1, RED_CANOPY, {
      top: PAL.darkGrey,
      bottom: PAL.soffitLight,
      holes: [oculus],
      reach: 'always',
      collide: false,
    });
    // Tapered overhanging crimson upper lip (gives the signature sharp faceted chamfer in nuh-main-01..03.jpg)
    b.sweep(
      canopyPoly,
      [
        [0, canY0],
        [0.95, canY1 - 0.25],
        [0.95, canY1],
        [0, canY1],
      ],
      RED_CANOPY,
      'always',
    );
    // Circular glass skylight dome ring over the oculus (nuh-main-03.jpg & krmrt-03.jpg)
    b.prism(oculus, canY1 - 0.25, canY1 + 0.15, PAL.glassClear, {
      top: PAL.glassClear,
      bottom: PAL.glassClear,
      reach: 'mid',
      collide: false,
    });
    // Iconic angled red/white structural V-piers supporting the forward corners of the red porte-cochère
    const pierPts: [P2, P2][] = [
      [
        [872.0, 244.0],
        [876.5, 246.5],
      ],
      [
        [872.0, 244.0],
        [868.5, 238.5],
      ],
      [
        [859.0, 214.0],
        [862.5, 219.5],
      ],
      [
        [859.0, 214.0],
        [856.0, 208.5],
      ],
    ];
    for (const [bot, topP] of pierPts) {
      strut(
        b,
        [bot[0], site.ground(bot[0], bot[1]) - 0.3, bot[1]],
        [topP[0], canY0 + 0.3, topP[1]],
        0.85,
        0.85,
        RED_CANOPY,
        'far',
      );
    }

    // Covered link canopy connecting Lobby F to Kent Ridge MRT Exit A (w1561302460), trimmed west of Exit A's front V-columns
    const linkCan = clean(site.def('w1561302460').poly.map(([x, z]) => [Math.min(x, 875.5), z] as const));
    b.prism(linkCan, y0 + 3.9, y0 + 4.35, PAL.silver, {
      bottom: PAL.soffitLight,
      top: PAL.roofDeck,
      reach: 'mid',
      collide: false,
    });
    // Mr. Bean kiosk tucked cleanly under the link canopy (w439134475)
    const kiosk = clean(site.def('w439134475').poly);
    b.prism(kiosk, y0 - 0.4, y0 + 3.4, PAL.warmStone, {
      top: PAL.roofDeck,
      reach: 'near',
    });

    // =========================================================================
    // 5. NW AMBULANCE / EMERGENCY BAY PORTE-COCHÈRE (md6-03.jpg)
    //    Faces Medical Drive emergency lane around x = 648, z = 185..222
    // =========================================================================
    const ambG = site.ground(648, 200);
    const ambRoof = localRect([646.5, 203.0], [0, 1], -17.0, 17.0, -4.8, 4.8);
    b.prism(ambRoof, ambG + 4.4, ambG + 5.65, CLAD_WHITE, {
      bottom: PAL.soffitLight,
      top: PAL.roofDeck,
      reach: 'always',
      collide: false,
    });
    // Square white concrete columns along the ambulance bay kerb (spaced ~6 m as in md6-03.jpg)
    for (const az of [188, 194, 200, 206, 212, 218]) {
      b.box([650.4, site.ground(650.4, az) - 0.3, az], [0.75, 4.8, 0.75], CLAD_WHITE, { reach: 'mid', collide: true });
    }
    // Bold red 3D AMBULANCE sign on the south-facing entrance fascia of the ambulance bay (md6-03.jpg looks NNW at it!)
    b.text('AMBULANCE', {
      at: [643.2, ambG + 4.7, 220.0],
      along: [1, 0],
      height: 0.72,
      spacing: 1.05,
      surface: PAL.mrtRed,
      font: 'helvetiker_bold',
      reach: 'mid',
      depth: 0.14,
    });
  },
});
