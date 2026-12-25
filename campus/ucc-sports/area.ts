import { surf } from '../../bake/builder.ts';
import type { GenericSpec } from '../../bake/generic.ts';

/**
 * Buildings in the ucc-sports slice described via specs rather than custom modules.
 */
const WHITE_UTIL = surf('render', '#E4E3DE');
const WORKSHOP_BRICK = surf('brick', '#984B3E');
const WIND_WALL = surf('concrete', '#D4D6D4');
const HALL_WALL = surf('render', '#E3E1DA');
const DARK_GLASS = surf('glass', '#39454C');
const METAL_ROOF = surf('metal', '#B6B9BA');
const FRAME = surf('metal', '#8E9396');

export const specs: Record<string, GenericSpec> = {
  // Red-brick 1-storey Estate Office workshops between LKCNHM and College Link (lkcnhm-02.jpg, lkcnhm-05.jpg)
  w54619797: {
    height: 5.8,
    floors: 1,
    roofDeck: METAL_ROOF,
    recipe: {
      wall: WORKSHOP_BRICK,
      glass: DARK_GLASS,
      kind: 'ribbon',
      bay: 2.6,
      sill: 3.1,
      head: 4.4,
      reveal: 0.16,
      mullion: { width: 0.08, depth: 0.08, surface: WHITE_UTIL },
      ledge: { depth: 0.45, thick: 0.9, at: 4.5, surface: WHITE_UTIL },
    },
    source: 'dossiers/ucc-sports/lkcnhm-02.jpg, lkcnhm-05.jpg: 1-storey red-brick workshop with white fascia and metal roof',
  },

  // White flat-roofed utility/substation block beside LKCNHM car park (lkcnhm-04.jpg, lkcnhm-05.jpg)
  w880452087: {
    height: 5.5,
    floors: 1,
    roofDeck: surf('membrane', '#9C9E9A'),
    recipe: {
      wall: WHITE_UTIL,
      glass: DARK_GLASS,
      kind: 'punched',
      bay: 5.2,
      open: 0.22,
      sill: 1.4,
      head: 4.2,
      reveal: 0.2,
      mullion: { width: 0.06, depth: 0, surface: FRAME },
    },
    source: 'dossiers/ucc-sports/lkcnhm-04.jpg, lkcnhm-05.jpg: 1-storey white utility block with narrow vertical slots',
  },

  // Small utility block east of YST Conservatory along Conservatory Drive (not a 4-storey tower in lkcnhm-03.jpg)
  w121291682: {
    height: 6.0,
    floors: 2,
    roofDeck: surf('membrane', '#9A9C98'),
    recipe: {
      wall: WHITE_UTIL,
      glass: DARK_GLASS,
      kind: 'punched',
      bay: 3.4,
      open: 0.35,
      sill: 1.0,
      head: 2.2,
      reveal: 0.18,
    },
    source: 'dossiers/ucc-sports/lkcnhm-03.jpg: low utility block east of YST (height 6 m is a guess; OSM 16 m absent from view)',
  },

  // Singapore Wind Tunnel Facility (5 Sports Drive): utilitarian institutional aerospace research block
  w643598737: {
    height: 13.5,
    floors: 3,
    roofDeck: METAL_ROOF,
    recipe: {
      wall: WIND_WALL,
      glass: DARK_GLASS,
      kind: 'ribbon',
      bay: 3.4,
      sill: 1.4,
      head: 3.1,
      reveal: 0.18,
      fins: { every: 2, depth: 0.22, width: 0.28, surface: surf('concrete', '#B6B9B8') },
      mullion: { width: 0.07, depth: 0.08, surface: FRAME },
    },
    source: 'NUS SWIFT / STAR at 5 Sports Drive; low-rise utilitarian research facility (exact facade and 13.5 m height are guesses)',
  },

  // Former Staff Club site (OSM tags construction; kept modest neutral 2-storey block)
  w54619777: {
    height: 8.0,
    floors: 2,
    recipe: {
      wall: surf('render', '#DAD7CE'),
      glass: DARK_GLASS,
      kind: 'punched',
      bay: 3.4,
      open: 0.52,
      sill: 0.9,
      head: 2.7,
      reveal: 0.25,
    },
    source: 'OSM w54619777 (tagged construction; no exterior photo; neutral 2-storey guess)',
  },

  // Sports Drive residential hall blocks (Valour House site; pale edge visible at far left of mpsh-01.jpg)
  w849990409: {
    recipe: { wall: HALL_WALL, glass: DARK_GLASS, kind: 'punched', bay: 3.2, open: 0.54 },
    source: 'dossiers/ucc-sports/mpsh-01.jpg far-left edge (pale render; OSM 5-storey hip-roof hall; rest is a guess)',
  },
  w1155144089: {
    recipe: { wall: HALL_WALL, glass: DARK_GLASS, kind: 'punched', bay: 3.2, open: 0.54 },
    source: 'dossiers/ucc-sports/mpsh-01.jpg far-left edge (pale render; OSM 5-storey hip-roof hall; rest is a guess)',
  },
  w1296808423: {
    recipe: { wall: HALL_WALL, glass: DARK_GLASS, kind: 'punched', bay: 3.2, open: 0.54 },
    source: 'dossiers/ucc-sports/mpsh-01.jpg far-left edge (pale render; OSM 5-storey hip-roof hall; rest is a guess)',
  },
};
