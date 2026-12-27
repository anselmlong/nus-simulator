import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  offset,
  surf,
  type FacadeRecipe,
  type P2,
} from '../../bake/builder.ts';
import { facing, groundRange, localRect, PAL, wallBox, wallText } from './kit.ts';

/**
 * MD11 — Clinical Research Centre (CRC).
 *
 * Crisp matte white composite-panelled 6-storey rectilinear block with an obtuse angled east/NE
 * break, 5 continuous dark square-paned ribbon window bands, blank left corner pier signed
 * MEDICINE MD 11, and a projecting white porte-cochère supported on a chunky round white column.
 */
const PANEL_WHITE = surf('render', '#e5e7e6');
const WIN_DARK = surf('glass', '#283c54');
const JOINT_GREY = surf('metal', '#8e969b');

const MD11_FACADE: FacadeRecipe = {
  kind: 'ribbon',
  wall: PANEL_WHITE,
  glass: WIN_DARK,
  spandrel: PANEL_WHITE,
  bay: 1.15,
  sill: 1.35,
  head: 2.75,
  reveal: 0.16,
  mullion: { width: 0.09, depth: 0.1, surface: JOINT_GREY },
  endPier: 1.4,
};

export default defineBuilding({
  id: 'medicine-md11',
  replaces: ['w141910336', 'w1559926565', 'w1559926564'],
  sources: [
    'dossiers/medicine/md11-01.jpg: E/NE elevation with obtuse angled break, white square composite panels, 5 dark ribbon window bands, blank left pier, rooftop plant pipes (DSO stands behind)',
    'dossiers/medicine/medicine-md-01.jpg: close-up of east entrance porte-cochère on chunky round white column, recessed dark lobby, MEDICINE MD 11 and CLINICAL RESEARCH CENTRE (MD11) signage, 2-storey south link bridge',
    'dossiers/medicine/medicine-entrance-e-01.jpg: NE view confirming MEDICINE MD 11 horizontal-striped white mid-rise block',
    'OSM w141910336 / w1559926565 / w1559926564 footprints',
  ],
  guesses: [
    'west rear facade facing MD7 repeats the white composite panel ribbon windows',
    'exact interior depth of the recessed ground lobby behind the porte-cochère',
  ],
  clearTrees: [
    // Keep Medical Drive drop-off sightline to MD11 & DSO clear (md11-01.jpg)
    [
      [622, 55],
      [668, 55],
      [668, 92],
      [622, 92],
    ],
  ],
  build(b, site) {
    const main = clean(site.def('w1559926565').poly);
    const annex = clean(site.def('w1559926564').poly);
    const g = groundRange(site, main);
    // Medical Drive drop-off sits at ~18.2 m; 6 visible storeys above drop-off = ~25.5 m
    const y0 = 18.2;
    const low = g.min - 1.5;
    const groundH = 4.6;
    const floorH = 4.05;
    const upperFloors = 5;
    const top = y0 + groundH + upperFloors * floorH; // ~43.05 m (24.85 m above drop-off)

    // --- Ground floor: recessed dark lobby behind white perimeter fascia
    b.storeys(
      offset(main, -2.2),
      { y0, floors: 1, floorH: groundH, base: low },
      {
        kind: 'curtain',
        wall: PANEL_WHITE,
        glass: PAL.glassDark,
        spandrel: PANEL_WHITE,
        bay: 2.0,
        sill: 0.1,
        head: groundH - 0.4,
        reveal: 0.1,
        mullion: { width: 0.08, depth: 0.08, surface: PAL.darkGrey },
      },
    );
    // Solid white corner pier enclosure on the left (SE corner of east face)
    for (let i = 0; i < main.length; i++) {
      const a = main[i];
      const c = main[(i + 1) % main.length];
      const L = dist2(a, c);
      // Main east entrance face: [609.4, 98.9] -> [618.4, 74.0] (outward normal ~ +0.94, +0.34)
      if (facing(a, c, 0.94, 0.34, 0.85) && L > 20) {
        const t: P2 = [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
        const n = edgeNormal(a, c);
        // Blank left corner pier (~6.5 m wide, near c which is the left side looking at the east wall) rising full height
        wallBox(b, a, c, L - 6.5, L, low, top + 1.0, -2.2, 0.08, PANEL_WHITE, 'always', true);
        // MEDICINE MD 11 3D lettering at Level 3 on the left corner pier
        wallText(b, a, c, 'MEDICINE MD 11', {
          fromLeft: 0.65,
          y: y0 + groundH + 2 * floorH + 0.5,
          height: 0.42,
          out: 0.16,
          spacing: 1.03,
          surface: PAL.signDark,
          reach: 'mid',
          depth: 0.08,
        });
        // Ground-level fascia sign left of the lobby mouth
        wallText(b, a, c, 'CLINICAL RESEARCH CENTRE', {
          fromLeft: 0.5,
          y: y0 + 3.0,
          height: 0.24,
          out: 0.14,
          spacing: 1.04,
          surface: PAL.signDark,
          reach: 'near',
        });

        // --- Projecting 1-storey white flat-roofed porte-cochère (medicine-md-01.jpg)
        const pcMid: P2 = [lerp(a[0], c[0], 0.56) + n[0] * 4.2, lerp(a[1], c[1], 0.56) + n[1] * 4.2];
        const pcRoof = localRect(pcMid, t, -11.5, 11.5, -4.5, 4.5);
        b.prism(pcRoof, y0 + groundH - 1.25, y0 + groundH + 0.25, PANEL_WHITE, {
          bottom: PAL.soffitLight,
          top: PAL.roofDeck,
          reach: 'always',
        });
        // Single chunky cylindrical white column at the right front corner of the porte-cochère
        const colPos: P2 = [pcMid[0] + t[0] * 8.6 + n[0] * 3.1, pcMid[1] + t[1] * 8.6 + n[1] * 3.1];
        b.column(
          colPos[0],
          colPos[1],
          0.65,
          site.ground(colPos[0], colPos[1]) - 0.5,
          y0 + groundH - 1.2,
          PANEL_WHITE,
          'far',
        );
      }
    }

    // --- Upper 5 storeys with continuous dark square-paned ribbon windows
    b.storeys(main, { y0: y0 + groundH, floors: upperFloors, floorH, parapet: 1.1 }, (a, c, len) => {
      if (facing(a, c, 0.94, 0.34, 0.85) && len > 20) {
        return { ...MD11_FACADE, endPier: 6.5 };
      }
      return MD11_FACADE;
    });
    b.roof(main, top, 1.1, PAL.roofDeck, PANEL_WHITE);
    b.roofPlant(main, top, PAL.louvreGrey);

    // --- Low 2-storey white east/NE annex wing (w1559926564, visible right of main block in medicine-md-01.jpg)
    const gA = groundRange(site, annex);
    const annexTop = y0 + 2 * 4.2;
    b.storeys(
      annex,
      { y0, floors: 2, floorH: 4.2, parapet: 0.9, base: gA.min - 1.5 },
      { ...MD11_FACADE, sill: 1.5, head: 2.7, endPier: 2.2 },
    );
    b.roof(annex, annexTop, 0.9, PAL.roofDeck, PANEL_WHITE);

    // --- 2-storey white enclosed link bridge on south flank toward MD5/MD6 (medicine-md-01.jpg far left)
    const bridgeRing = clean([
      [599.0, 95.2],
      [604.2, 97.1],
      [601.5, 104.5],
      [596.3, 102.6],
    ]);
    b.storeys(bridgeRing, { y0: y0 + groundH, floors: 2, floorH: 3.8, parapet: 0.5 }, { ...MD11_FACADE, endPier: 0.5 });
    b.roof(bridgeRing, y0 + groundH + 7.6, 0.5, PAL.roofDeck, PANEL_WHITE);
  },
});
