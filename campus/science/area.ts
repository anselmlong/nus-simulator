import { surf, type FacadeRecipe } from '../../bake/builder.ts';
import type { GenericSpec } from '../../bake/generic.ts';
import { PAL } from './kit.ts';

/**
 * Science buildings without exterior photos in the dossier:
 * S2, S3, S4, S10, S11, LT20, LT21, LT26.
 * Styled to match the documented NUS Faculty of Science precinct (white slabs, dark strip glazing,
 * projecting sunshade ledges; white-tiled lecture theatre boxes for LT20/LT21/LT26).
 */
const scienceSlab: FacadeRecipe = {
  kind: 'ribbon',
  wall: PAL.whiteWall,
  glass: PAL.glassDark,
  spandrel: PAL.whiteWall,
  bay: 2.2,
  sill: 1.05,
  head: 2.75,
  reveal: 0.3,
  mullion: { width: 0.06, depth: 0.08, surface: PAL.steel },
  ledge: { depth: 0.65, thick: 0.14, at: 2.8, surface: PAL.louvreBrown },
};

const ltBox: FacadeRecipe = {
  kind: 'punched',
  wall: PAL.whiteTile,
  glass: PAL.glassDark,
  bay: 4.5,
  open: 0.22,
  sill: 1.1,
  head: 2.6,
  reveal: 0.22,
  mullion: { width: 0.06, depth: 0, surface: PAL.steel },
};

export const specs: Record<string, GenericSpec> = {
  // S2 (map B1, 1-5; no exterior photo)
  w141905796: {
    floors: 5,
    height: 20.7,
    recipe: scienceSlab,
    roofDeck: PAL.roofDeck,
    source: 'docs/sources/science.md (FoS access map: B1, 1-5; white-slab + louvre Science typology guessed)',
  },
  // S3 (map 1-6; no exterior photo)
  w141905799: {
    floors: 6,
    height: 23.4,
    recipe: scienceSlab,
    roofDeck: PAL.roofDeck,
    source: 'docs/sources/science.md (FoS access map: 1-6; white-slab + louvre Science typology guessed)',
  },
  // LT 20 (attached to S3; no exterior photo)
  w141905825: {
    floors: 4,
    height: 16.0,
    recipe: ltBox,
    roofDeck: PAL.roofMetal,
    source: 'docs/sources/science.md (OSM w141905825 4 lv / 16 m; white-tile LT family guessed)',
  },
  // S4 (map 1-5; no exterior photo)
  w141905829: {
    floors: 5,
    height: 21.4,
    recipe: scienceSlab,
    roofDeck: PAL.roofDeck,
    source: 'docs/sources/science.md (FoS access map: 1-5; white-slab + louvre Science typology guessed)',
  },
  // LT 21 (attached to S4; no exterior photo)
  w141906024: {
    floors: 2,
    height: 9.0,
    recipe: ltBox,
    roofDeck: PAL.roofMetal,
    source: 'docs/sources/science.md (OSM w141906024 2 lv / 9 m; white-tile LT family guessed)',
  },
  // S11 (map 1, M, 2-4; no exterior photo, immediately south of S12)
  w141905252: {
    floors: 4,
    height: 15.6,
    recipe: {
      ...scienceSlab,
      ledge: { depth: 0.72, thick: 0.14, at: 2.8, surface: PAL.louvreS12 },
    },
    roofDeck: PAL.roofDeck,
    source: 'docs/sources/science.md (FoS access map: 1, M, 2-4; S12-family white slab + louvre guessed)',
  },
  // S10 (glimpsed in NUS aerial west of S9 with white stair tower & slab balconies; omitted on 2025 FoS map)
  w141906238: {
    floors: 4,
    height: 16.8,
    recipe: {
      ...scienceSlab,
      wall: surf('render', '#E0E1DE'),
      ledge: { depth: 0.7, thick: 0.18, at: 0.0, surface: PAL.whiteWall },
    },
    roofDeck: PAL.roofDeck,
    source: 'docs/sources/science.md (NUS aerial glimpse: white slab balconies west of S9; exact facades guessed)',
  },
  // LT 26 (east of Frontier; no exterior photo)
  w141910214: {
    floors: 3,
    height: 11.9,
    recipe: ltBox,
    roofDeck: PAL.roofMetal,
    source: 'docs/sources/science.md (OSM w141910214 3 lv / 11.9 m; white-tile LT family guessed)',
  },
};
