import { surf, type FacadeRecipe } from '../../bake/builder.ts';
import type { GenericSpec } from '../../bake/generic.ts';

/**
 * FASS buildings specified by facade recipe rather than dedicated modules:
 * - FASS Lecture Theatres without exterior photos (LT 8, LT 9, LT 10, LT 11, LT 12, LT 14, LT 15)
 * - Unnamed 1970s FASS connector / stair-link blocks between AS1–AS5 & the lecture theatres
 * - Small 1-storey utility shed between AS2 and LT 12 (w1152422140)
 */

const WHITE = surf('render', '#e2e4e0');
const TILE = surf('concrete', '#d4d7d8');
const CHARCOAL = surf('render', '#44464c');
const CONCRETE = surf('concrete', '#b8bab6');
const GLASS_DARK = surf('glass', '#283138');
const LOUVRE = surf('louvre', '#4a4e4a');
const FRAME = surf('metal', '#7e848a');

const lectureTheatre: GenericSpec = {
  // FASS lecture theatre boxes (no exterior photos; tile/white windowless auditorium form inferred from LT 13 & FASS typology)
  source:
    'docs/sources/fass.md (LT 8-12, LT 14-15 OSM footprints; windowless off-white auditorium box + high louver band inferred from LT 13)',
  height: 13.0,
  floors: 3,
  recipe: {
    kind: 'ribbon',
    wall: TILE,
    glass: LOUVRE,
    spandrel: TILE,
    bay: 3.0,
    sill: 2.6,
    head: 3.6,
    reveal: 0.25,
    ledge: { depth: 0.4, thick: 0.18, at: 3.7, surface: CONCRETE },
  },
  bySide: (len: number, r: FacadeRecipe) => (len < 14 ? { ...r, kind: 'blank' } : r),
  crown: { height: 0.7, out: 0.35, surface: FRAME },
};

const connectorWhite: GenericSpec = {
  // 1970s FASS courtyard connector / stair-link wings between AS3, AS4, AS7, and LTs (fass-02.jpg, fass-03.jpg typology)
  source:
    'docs/sources/fass.md & dossiers/fass/fass-03.jpg (FASS white concrete link/corridor connector typology; no individual photos)',
  recipe: {
    kind: 'ribbon',
    wall: WHITE,
    glass: GLASS_DARK,
    spandrel: WHITE,
    bay: 2.6,
    sill: 1.0,
    head: 2.75,
    reveal: 0.35,
    ledge: { depth: 0.45, thick: 0.16, at: 0.0, surface: WHITE },
    mullion: { width: 0.06, depth: 0.08, surface: FRAME },
  },
};

const connectorCharcoal: GenericSpec = {
  // Connectors tucked between repainted charcoal AS1/AS2 and AS3/LT 9-12 (matching 2019-2023 AS1/AS2 repaint)
  source:
    'docs/sources/fass.md & dossiers/fass/as1-as2-kv-02.jpg (charcoal-and-white repainted FASS connector typology; no individual photos)',
  recipe: {
    kind: 'ribbon',
    wall: CHARCOAL,
    glass: GLASS_DARK,
    spandrel: CHARCOAL,
    bay: 2.6,
    sill: 1.0,
    head: 2.75,
    reveal: 0.35,
    ledge: { depth: 0.4, thick: 0.16, at: 0.0, surface: WHITE },
    mullion: { width: 0.06, depth: 0.08, surface: FRAME },
  },
};

const smallUtility: GenericSpec = {
  // Small 1-storey utility/kiosk enclosure between AS2 and LT 12 (w1152422140, 33 m2)
  source: 'docs/sources/fass.md (OSM w1152422140 1 lv / 3.5 m; plain concrete utility box guessed)',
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
  // Named FASS lecture theatres without exterior photos
  w142080063: { ...lectureTheatre, height: 14.5 }, // LT 8 (sits on 6.6 m slope beside AS5)
  w142078782: lectureTheatre, // LT 9
  w142078783: lectureTheatre, // LT 10
  w142076923: lectureTheatre, // LT 11
  w142077784: lectureTheatre, // LT 12
  w142079319: lectureTheatre, // LT 14
  w142079318: lectureTheatre, // LT 15

  // Unnamed FASS connector / stair-link blocks
  w142078204: connectorCharcoal, // between AS2, LT 12, AS3
  w142078205: connectorCharcoal, // between AS2, LT 13, LT 12, AS3
  w142078390: connectorCharcoal, // between AS1/AS2 and AS3
  w142079009: connectorCharcoal, // between AS1, LT 9, LT 10
  w142079010: connectorCharcoal, // between AS1 and LT 9
  w142079836: connectorWhite, // between AS3, AS7, AS4
  w142079840: connectorWhite, // between AS3 and AS4
  w142079842: connectorWhite, // between AS1, LT 10, AS4
  w1152422140: smallUtility, // 1-storey shed between AS2 and LT 12
};
