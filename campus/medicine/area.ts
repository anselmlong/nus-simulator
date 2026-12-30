import { surf, type FacadeRecipe } from '../../bake/builder.ts';
import type { GenericSpec } from '../../bake/generic.ts';

/**
 * Medicine & NUH buildings that are specified by facade recipe rather than hand-modelled:
 * buildings without exterior photos (MD3-MD5, MD7, MD9,
 * Khoo Teck Puat NUC-MI, NUH Service & Utility blocks).
 */
const WHITE = surf('render', '#e2e4e1');
const CONCRETE = surf('concrete', '#d4d6d2');
const GREY_WALL = surf('concrete', '#c4c7c9');
const GLASS_DARK = surf('glass', '#2d3b46');
const LOUVRE = surf('louvre', '#7d858c');
const FRAME = surf('metal', '#8e969b');

const mdAcademic: GenericSpec = {
  // Older NUS Medicine academic blocks (MD3, MD4, MD4A, MD5, MD7, MD9; no open exterior photos)
  source:
    'docs/sources/medicine.md (OSM heights / NUS Medicine; white render + ribbon windows guessed from MD10/MD11 precinct)',
  recipe: {
    kind: 'ribbon',
    wall: WHITE,
    glass: GLASS_DARK,
    spandrel: WHITE,
    bay: 2.4,
    sill: 1.0,
    head: 2.7,
    reveal: 0.35,
    mullion: { width: 0.07, depth: 0.08, surface: FRAME },
    ledge: { depth: 0.45, thick: 0.14, at: 2.75, surface: CONCRETE },
  },
};

const nuhWardBlock: GenericSpec = {
  // Khoo Teck Puat NUC-MI (7 storeys / 28 m, part of NUH hospital complex; no dedicated photo)
  source:
    'docs/sources/medicine.md (OSM w1561302440 7 lv / 28 m; white concrete sunshade facade inferred from NUH Main)',
  recipe: {
    kind: 'ribbon',
    wall: CONCRETE,
    glass: GLASS_DARK,
    spandrel: CONCRETE,
    bay: 2.2,
    sill: 1.05,
    head: 2.75,
    reveal: 0.45,
    ledge: { depth: 0.7, thick: 0.16, at: 2.8, surface: CONCRETE },
    fins: { every: 1, depth: 0.55, width: 0.22, surface: CONCRETE },
  },
};

const serviceUtility: GenericSpec = {
  // NUH Service Block & Utility Block parts (industrial concrete & louvres; no photo)
  source: 'docs/sources/medicine.md (OSM heights; utilitarian concrete & louvre treatment guessed)',
  recipe: {
    kind: 'punched',
    wall: GREY_WALL,
    glass: LOUVRE,
    bay: 3.6,
    open: 0.55,
    sill: 1.0,
    head: 2.8,
    reveal: 0.35,
  },
  bySide: (len: number, r: FacadeRecipe) => (len < 16 ? { ...r, kind: 'blank' } : r),
};

export const specs: Record<string, GenericSpec> = {
  w141912946: mdAcademic, // MD3
  w141910523: mdAcademic, // MD4
  w141910559: mdAcademic, // MD4A
  w141910561: mdAcademic, // MD5
  w141910273: mdAcademic, // MD7
  w141908093: mdAcademic, // MD9
  w1561302440: nuhWardBlock, // Khoo Teck Puat NUC-MI
  w453911871: serviceUtility, // NUH Service Block
  w546374637: serviceUtility, // NUH Utility Block part
  w1560211595: serviceUtility, // NUH Utility Block part
  w1560211597: serviceUtility, // NUH Utility Block part
};
