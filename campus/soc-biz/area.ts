import { surf, type FacadeRecipe } from '../../bake/builder.ts';
import type { GenericSpec } from '../../bake/generic.ts';

/**
 * Named & courtyard buildings in soc-biz specified via facade recipes rather than dedicated modules:
 * - The Ridge (w1429049929, 17 Computing Drive): 8-storey pi-shaped sustainable campus hotel (opened early 2026)
 * - Kent Ridge Guild House Extension (w54619694): 2-storey NUSS Alumni Complex tropical pavilion wing
 * - Older BIZ/COM2 courtyard connector blocks (w142083508, w142083842)
 * - Small 1-storey utility/shelter enclosures around Computing Drive, COM2, BIZ2, and SSLS
 *
 * Note: Unnamed blocks south-west of BIZ1 (w453486703..w1172699745, z=449..556) border Kent Ridge Hall /
 * Pasir Panjang and have no source in the soc or biz dossiers, so they are intentionally left to generic defaults.
 */

const WHITE = surf('render', '#e6e5e0');
const WARM_STONE = surf('render', '#ded9cf');
const CONCRETE = surf('concrete', '#b2b4b0');
const SLATE = surf('louvre', '#484b5d');
const GLASS_DARK = surf('glass', '#2d3740');
const GLASS_BLUE = surf('glass', '#466176');
const METAL_DARK = surf('metal', '#3d4248');
const METAL_LIGHT = surf('metal', '#adb2b6');
const TIMBER = surf('timber', '#7c5d46');

// The Ridge (17 Computing Drive, opened early 2026): 8-storey modern sustainable pi-shaped campus hotel
const theRidgeSpec: GenericSpec = {
  source: 'NUS official 2026 announcement (17 Computing Drive: 8-storey pi-shaped sustainable campus hotel / executive residence)',
  floors: 8,
  height: 30.4,
  recipe: {
    kind: 'punched',
    wall: WARM_STONE,
    glass: GLASS_BLUE,
    bay: 3.2,
    open: 0.62,
    sill: 0.65,
    head: 2.95,
    reveal: 0.35,
    ledge: { depth: 0.5, thick: 0.18, at: 3.05, surface: WHITE },
    fins: { every: 2, depth: 0.3, width: 0.22, surface: TIMBER },
    mullion: { width: 0.06, depth: 0.06, surface: METAL_DARK },
  },
  bySide: (len: number, r: FacadeRecipe) => (len < 10 ? { ...r, open: 0.35, fins: undefined } : r),
  crown: { height: 1.4, out: 0.35, surface: METAL_DARK },
};

// Kent Ridge Guild House Extension (NUSS Alumni Complex): 2-storey tropical resort-style pavilion matching guild-house.ts
const krghExtSpec: GenericSpec = {
  source: 'Architects Vista / NUSS Alumni Complex (2-storey terraced pavilion extension adjoining Kent Ridge Guild House)',
  floors: 2,
  height: 7.4,
  recipe: {
    kind: 'ribbon',
    wall: WHITE,
    glass: GLASS_DARK,
    bay: 2.0,
    sill: 0.55,
    head: 3.05,
    reveal: 0.4,
    mullion: { width: 0.08, depth: 0.07, surface: TIMBER },
    ledge: { depth: 0.6, thick: 0.22, at: 3.15, surface: WHITE },
  },
  crown: { height: 0.55, out: 0.6, surface: METAL_LIGHT },
};

// Older BIZ/COM2 courtyard connector blocks tucked between COM2, LT 18, LT 19, and BIZ2
const bizConnector: GenericSpec = {
  source: 'docs/sources/biz.md & biz-old-blocks-01.jpg (off-white render & dark slate sunshade typology matching COM2 south wing)',
  floors: 3,
  height: 12.2,
  recipe: {
    kind: 'ribbon',
    wall: WHITE,
    glass: GLASS_DARK,
    spandrel: WHITE,
    bay: 2.2,
    sill: 1.0,
    head: 2.8,
    reveal: 0.38,
    ledge: { depth: 0.45, thick: 0.16, at: 2.9, surface: SLATE },
    mullion: { width: 0.06, depth: 0.07, surface: METAL_DARK },
  },
};

// Small 1-storey concrete utility/kiosk/shelter boxes around Computing Drive, COM2, BIZ2, and SSLS
const smallUtility: GenericSpec = {
  source: 'OSM footprints (small 1-storey campus utility/shelter structures)',
  floors: 1,
  height: 3.5,
  recipe: {
    kind: 'blank',
    wall: CONCRETE,
    glass: GLASS_DARK,
    bay: 3.0,
    sill: 1.0,
    head: 2.2,
    reveal: 0.2,
  },
};

export const specs: Record<string, GenericSpec> = {
  w1429049929: theRidgeSpec, // The Ridge (17 Computing Drive)
  w54619694: krghExtSpec, // Kent Ridge Guild House Extension
  w142083508: bizConnector, // Older BIZ courtyard connector
  w142083842: bizConnector, // Older BIZ courtyard connector
  // Small utility sheds / shelters around Computing Drive, COM2, BIZ2, SSLS
  w1150078058: smallUtility,
  w1151101056: smallUtility,
  w1218014079: smallUtility,
  w1218014080: smallUtility,
  w1218014082: smallUtility,
  w1204930619: smallUtility,
  w1204930620: smallUtility,
  w1158481787: smallUtility,
  w162903005: { ...smallUtility, height: 4.5 }, // Small utility block beside BIZ2
  w1204930621: { ...smallUtility, height: 4.0 }, // Small utility block beside SSLS
  w1204930622: { ...smallUtility, height: 4.0 }, // Small utility block north-west of SSLS
};
