import { clean, defineBuilding, dist2, offset, surf, type FacadeRecipe } from '../../bake/builder.ts';
import { facing, groundRange, horizLouvres, PAL, wallBox, wallText } from './kit.ts';

/**
 * MD1 — Tahir Foundation Building (Yong Loo Lin School of Medicine).
 *
 * Note: md1-01.jpg shows MD1 on the LEFT (tall white vertical-fin tower with TAHIR FOUNDATION BUILDING
 * podium sign); the blue-glass building with thick white wrapping frames on the right is S9 (Science).
 */
const FIN_WHITE = surf('render', '#e6ecef');
const PODIUM_GREY = surf('concrete', '#5b6468');
const TOWER_GLASS = surf('glass', '#184a62');
const FRAME = surf('metal', '#8d9ba3');

const TOWER_CURTAIN: FacadeRecipe = {
  kind: 'curtain',
  wall: FIN_WHITE,
  glass: TOWER_GLASS,
  spandrel: surf('glass', '#224557'),
  bay: 1.6,
  sill: 0.5,
  head: 3.65,
  reveal: 0.14,
  mullion: { width: 0.08, depth: 0.12, surface: FRAME },
  endPier: 0.8,
};

export default defineBuilding({
  id: 'medicine-md1',
  replaces: ['w141912739'],
  sources: [
    'dossiers/medicine/md1-01.jpg: left tower — dense tall vertical white aluminium fins with stepped zones over dark blue-teal glass, projecting white podium band, dark recessed ribbon, ground colonnade, TAHIR FOUNDATION BUILDING & MD1 signage, west louvered annex toward S9',
    'dossiers/medicine/medicine-entrance-e-01.jpg: distant upper-left skyline silhouette confirming tall vertical white-striped slab and solid grey flank core',
    'OSM w141912739 footprint (17 levels / 67.5 m)',
  ],
  guesses: [
    'south and west upper elevations repeat the vertical white fin curtain from the north face',
    'rooftop mechanical enclosure behind the extended fin parapet',
    'uphill south retaining base below the podium datum',
  ],
  build(b, site) {
    const poly = clean(site.def('w141912739').poly);
    const g = groundRange(site, poly);
    // North plaza sits around 20..22 m; south side climbs uphill to ~29.3 m.
    const y0 = 20.4;
    const low = g.min - 1.5;
    const colH = 5.2; // recessed ground colonnade
    const ribH = 2.6; // dark ribbon band below white podium fascia
    const podTop = y0 + 11.4; // top of white podium fascia band
    const floors = 14; // 14 tower storeys above 3-storey podium = 17 storeys total
    const floorH = 4.05;
    const towerTop = podTop + floors * floorH; // ~68.1 m above north plaza

    // --- Ground colonnade (inset dark glazed core behind dark-grey rectangular piers)
    const core = offset(poly, -2.6);
    b.storeys(
      core,
      { y0, floors: 1, floorH: colH, base: low },
      {
        kind: 'curtain',
        wall: PODIUM_GREY,
        glass: PAL.glassDark,
        spandrel: PODIUM_GREY,
        bay: 2.2,
        sill: 0.15,
        head: colH - 0.3,
        reveal: 0.08,
        mullion: { width: 0.08, depth: 0.08, surface: PAL.darkGrey },
      },
    );
    // Colonnade piers along the north front [420.4, 101.3] -> [499.1, 130.3]
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const c = poly[(i + 1) % poly.length];
      const L = dist2(a, c);
      if (facing(a, c, 0.3, -0.95, 0.7) && L > 40) {
        const nPiers = Math.max(4, Math.round(L / 7.5));
        for (let k = 0; k <= nPiers; k++) {
          const u = (L * k) / nPiers;
          wallBox(
            b,
            a,
            c,
            Math.max(0, u - 0.5),
            Math.min(L, u + 0.5),
            low,
            y0 + colH,
            -1.6,
            0.15,
            surf('concrete', '#788085'),
            'far',
            true,
          );
        }
        // Dark recessed ribbon window band above colonnade
        b.glazing([a, c], {
          y0: y0 + colH,
          y1: y0 + colH + ribH,
          bay: 2.0,
          glass: PAL.glassDark,
          mullion: { width: 0.07, depth: 0.08, surface: PAL.darkGrey },
          reach: 'mid',
        });
        // TAHIR FOUNDATION BUILDING sign along the lower edge of the white podium fascia (right-of-centre as in md1-01.jpg)
        wallText(b, a, c, 'TAHIR FOUNDATION BUILDING', {
          fromLeft: L * 0.42,
          y: y0 + colH + ribH + 0.35,
          height: 0.68,
          out: 0.44,
          spacing: 1.04,
          surface: PAL.signDark,
          reach: 'mid',
        });
        // MD1 ground entry column sign
        wallText(b, a, c, 'MD1', {
          fromLeft: L * 0.72,
          y: y0 + 2.8,
          height: 0.55,
          out: -0.1,
          surface: FIN_WHITE,
          reach: 'near',
        });
      }
    }

    // --- Bold horizontal white aluminium-panelled podium band wrapping the footprint
    b.prism(offset(poly, 0.38), y0 + colH + ribH, podTop, FIN_WHITE, {
      bottom: PAL.soffitLight,
      top: PAL.roofDeck,
      reach: 'always',
    });
    // Back/uphill podium wall closure below the white fascia band
    b.prism(offset(poly, -0.2), low, y0 + colH + ribH, PODIUM_GREY, {
      top: false,
      bottom: false,
      reach: 'far',
    });

    // --- Main 14-storey upper tower rising from the podium (inset slightly on the south-west tail)
    const towerPoly = offset(poly, -0.6);
    b.storeys(towerPoly, { y0: podTop, floors, floorH, parapet: 0.9 }, (a, c, len) =>
      len < 12 && !facing(a, c, 0.35, -0.94, 0.5)
        ? { ...TOWER_CURTAIN, kind: 'blank', wall: PODIUM_GREY }
        : TOWER_CURTAIN,
    );
    b.roof(towerPoly, towerTop, 0.9, PAL.roofDeck, FIN_WHITE);
    b.roofPlant(towerPoly, towerTop, PAL.louvreGrey);

    // --- Signature dense vertical white aluminium sunshade fins with stepped depth zones & combed parapet
    for (let i = 0; i < towerPoly.length; i++) {
      const a = towerPoly[i];
      const c = towerPoly[(i + 1) % towerPoly.length];
      const L = dist2(a, c);
      if (L < 12) continue;
      const isMainFace = facing(a, c, 0.34, -0.94, 0.5) || facing(a, c, -0.34, 0.94, 0.5);
      const spacing = isMainFace ? 2.2 : 3.2;
      const count = Math.max(2, Math.round(L / spacing));
      const step = L / count;
      // Full-height vertical white fins extending 1.2 m above the roof parapet (crenellated roofline)
      for (let k = 0; k <= count; k++) {
        const u = k * step;
        // Staggered thicker/deeper vertical fin segments every 3-4 storeys as in md1-01.jpg
        const zoneShift = ((k * 3) % 5) * 0.14;
        wallBox(
          b,
          a,
          c,
          Math.max(0, u - 0.16),
          Math.min(L, u + 0.16),
          podTop,
          towerTop + 2.1,
          0.02,
          0.62 + (k % 2 === 0 ? 0.16 : 0),
          FIN_WHITE,
          'far',
        );
        if (isMainFace && k < count) {
          // Stepped horizontal white accent band bridging across fin clusters
          const bandY = podTop + (3 + ((k + Math.floor(zoneShift * 10)) % 10)) * floorH;
          wallBox(b, a, c, u + 0.16, u + step - 0.16, bandY, bandY + 0.75, 0.02, 0.5, FIN_WHITE, 'mid');
        }
      }
      // Subtle horizontal white transom bands at 3-storey intervals
      for (const fl of [4, 8, 12]) {
        const y = podTop + fl * floorH;
        wallBox(b, a, c, 0, L, y - 0.14, y + 0.14, 0.02, 0.32, FIN_WHITE, 'mid');
      }
    }

    // --- West/NW 3-storey grey-louvered annex wing bridging toward S9 (centre-left of md1-01.jpg)
    const annex = clean([
      [406.5, 106.5],
      [421.2, 111.9],
      [417.0, 123.5],
      [402.3, 118.1],
    ]);
    b.prism(annex, y0 + colH, y0 + 17.5, FIN_WHITE, { bottom: PAL.soffitLight, top: PAL.roofDeck, reach: 'far' });
    // Recessed dark louvered screen on the north face of the annex
    horizLouvres(b, annex[0], annex[1], 1.2, dist2(annex[0], annex[1]) - 1.2, y0 + colH + 1.2, y0 + 16.2, {
      step: 0.7,
      thick: 0.14,
      depth: 0.35,
      surface: PAL.louvreDark,
      reach: 'mid',
    });
  },
});
