import { surf, type FacadeRecipe } from '../../bake/builder.ts';
import type { GenericSpec } from '../../bake/generic.ts';

/**
 * Surrounding named buildings in the halls-west area described through facade specs rather than
 * dedicated hand-modelled modules. RVRC Blocks A-E (w427077073/81/76/83/84) are intentionally
 * omitted here because RVRC belongs to the halls-east dossier and modules.
 */

const WHITE = surf('render', '#e6e7e3');
const WARM_CREAM = surf('render', '#e2d9c6');
const GREEN_MOSQUE = surf('paint', '#5a8c60');
const IND_CONCRETE = surf('concrete', '#b9bcb9');
const GLASS_CLEAR = surf('glass', '#4b6673');
const GLASS_DARK = surf('glass', '#2d373d');
const METAL_SILVER = surf('metal', '#a8aeb0');
const METAL_DARK = surf('metal', '#43484c');
const ROOF_TILE = surf('rooftile', '#b65b44');
const ROOF_GREEN = surf('metal', '#3d6e4c');

// NUS Institute of Systems Science (25 Heng Mui Keng Terrace): modern white/off-white render + full-height clear glazing
const issSpec: GenericSpec = {
  source: 'https://www.iss.nus.edu.sg/ (25 Heng Mui Keng Terrace: white/grey modern facade with full-height clear glass windows)',
  recipe: {
    wall: WHITE,
    glass: GLASS_CLEAR,
    kind: 'ribbon',
    bay: 1.8,
    sill: 0.45,
    head: 3.1,
    reveal: 0.2,
    ledge: { depth: 0.55, thick: 0.2, at: 3.15, surface: WHITE },
    mullion: { width: 0.07, depth: 0.09, surface: METAL_SILVER },
  },
  bySide: (len: number, r: FacadeRecipe) => (len < 12 ? { ...r, kind: 'punched', bay: 3.5, open: 0.4 } : r),
  crown: { height: 1.4, out: 0.25, surface: WHITE },
};

// Supper Stretch (16 Clementi Road / Pasir Panjang Rd shophouses): 2-storey varied commercial shophouses with pitched clay tile roofs
const shophouse = (wallHex: string): GenericSpec => ({
  source: 'https://theridge.sg/ & Singapore 2-storey shophouse typology at 16 Clementi Rd / Pasir Panjang Supper Stretch',
  floors: 2,
  height: 7.6,
  recipe: {
    wall: surf('render', wallHex),
    glass: GLASS_DARK,
    kind: 'punched',
    bay: 2.6,
    open: 0.56,
    sill: 0.75,
    head: 2.7,
    reveal: 0.35,
    ledge: { depth: 0.45, thick: 0.18, at: 0, surface: WHITE },
    mullion: { width: 0.06, depth: 0.05, surface: METAL_DARK },
  },
  roofDeck: ROOF_TILE,
});

// Masjid Hussain Sulaiman (394 Pasir Panjang Rd, "Green Mosque"): green-painted walls & pitched/domed roof
const masjidSpec: GenericSpec = {
  source: 'NLB Infopedia / Wikipedia: Masjid Hussain Sulaiman (394 Pasir Panjang Rd), green exterior walls and pitched roof with central dome',
  floors: 2,
  height: 8.5,
  recipe: {
    wall: GREEN_MOSQUE,
    glass: GLASS_DARK,
    kind: 'punched',
    bay: 3.2,
    open: 0.48,
    sill: 0.9,
    head: 2.8,
    reveal: 0.25,
    ledge: { depth: 0.45, thick: 0.18, at: 2.9, surface: WHITE },
    mullion: { width: 0.07, depth: 0.05, surface: WHITE },
  },
  roofDeck: ROOF_GREEN,
};

// Pasir Panjang Power Station (substation / heritage power hall): industrial concrete shed with high clerestory windows
const powerStationSpec: GenericSpec = {
  source: 'OSM w455248960 (Pasir Panjang Power Station, industrial shed massing)',
  recipe: {
    wall: IND_CONCRETE,
    glass: GLASS_DARK,
    kind: 'ribbon',
    bay: 3.4,
    sill: 1.6,
    head: 3.1,
    reveal: 0.2,
    fins: { every: 2, depth: 0.28, width: 0.3, surface: IND_CONCRETE },
  },
};

// Low-rise residential / community institutional buildings along Pasir Panjang Rd (OSM footprints & levels)
const institutionCream: GenericSpec = {
  source: 'OSM footprints along Pasir Panjang Rd (institutional cream render guess)',
  recipe: {
    wall: WARM_CREAM,
    glass: GLASS_DARK,
    kind: 'punched',
    bay: 3.2,
    open: 0.5,
    sill: 0.9,
    head: 2.5,
    reveal: 0.25,
    ledge: { depth: 0.35, thick: 0.16, at: 2.55, surface: WHITE },
    mullion: { width: 0.06, depth: 0.05, surface: METAL_SILVER },
  },
};

export const specs: Record<string, GenericSpec> = {
  r4548824_0: issSpec,
  w743796829: masjidSpec,
  w455248960: powerStationSpec,
  w455248980: { ...institutionCream, floors: 2, height: 7.0, roofDeck: ROOF_TILE },
  w455248965: institutionCream,
  w325897213: institutionCream,
  w325897205: institutionCream,
  // Supper Stretch shophouse row (varied pastel/warm commercial fronts)
  w455239345: shophouse('#e4d5bc'),
  w1152988247: shophouse('#d9c29e'),
  w1152988248: shophouse('#e7dfd0'),
  w1152988249: shophouse('#d5b29a'),
  w1152988250: shophouse('#dce0d5'),
  w1152988251: shophouse('#e5d2b0'),
  w1152988252: shophouse('#d8cfc2'),
  w1152988253: shophouse('#dfd5c3'),
};
