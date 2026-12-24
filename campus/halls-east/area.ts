import { surf, type FacadeRecipe } from '../../bake/builder.ts';
import type { GenericSpec } from '../../bake/generic.ts';
import { PAL } from './kit.ts';

/**
 * Halls-East buildings specified via facade recipes rather than hand-modelled:
 *   - King Edward VII Hall (KEVII, Blocks A-H & Communal Hall): no open exterior photo;
 *     OSM tags gabled clay-tile roofs, NUS sources describe late-1980s red/brown face-brick
 *     and concrete hillside blocks with open-air corridors stepping down the steep ridge.
 *     Heights are set so each block clears its steep uphill slope by at least 2 full storeys.
 *   - Nearby institutional blocks (IMS Auditorium, OSHE, OCS, ISEAS, IME): plain neutral
 *     institutional specs (no open photo).
 */
const GLASS_DARK = surf('glass', '#2d373d');
const FRAME = surf('metal', '#7e8488');
const INST_WALL = surf('render', '#dad7ce');
const INST_BAND = surf('concrete', '#c4c2ba');

const keviiHall: GenericSpec = {
  source:
    'docs/sources/halls.md §8 (OSM gabled roof_tiles; late-1980s NUS red-brick + white corridor slabs inferred from Eusoff Hall era; no open photo)',
  recipe: {
    kind: 'punched',
    wall: PAL.keviiBrick,
    spandrel: PAL.keviiBrick,
    glass: GLASS_DARK,
    bay: 3.2,
    open: 0.54,
    sill: 0.95,
    head: 2.35,
    reveal: 0.3,
    mullion: { width: 0.07, depth: 0.04, surface: FRAME },
    ledge: { depth: 0.55, thick: 0.24, at: 0.05, surface: PAL.keviiBand },
  },
  bySide: (len: number, r: FacadeRecipe) => (len < 6.5 ? { ...r, kind: 'blank' } : r),
};

const institutional: GenericSpec = {
  source: 'OSM footprints & heights (no exterior photo; plain neutral academic ribbon-window facade guessed)',
  recipe: {
    kind: 'ribbon',
    wall: INST_WALL,
    spandrel: INST_WALL,
    glass: GLASS_DARK,
    bay: 2.4,
    sill: 0.95,
    head: 2.7,
    reveal: 0.25,
    mullion: { width: 0.07, depth: 0.08, surface: FRAME },
    ledge: { depth: 0.4, thick: 0.14, at: 2.75, surface: INST_BAND },
  },
};

export const specs: Record<string, GenericSpec> = {
  // King Edward VII Hall (KEVII) — hillside heights ensure >= 2 full storeys above uphill ground on the steep ridge
  w238933469: { ...keviiHall, height: 14.5, floors: 4 }, // Block A (g=40.3..47.2)
  r15521866_0: { ...keviiHall, height: 14.5, floors: 4 }, // Block B east (g=35.8..43.2)
  r15521866_1: { ...keviiHall, height: 13.0, floors: 4 }, // Block B west (g=32.6..38.2)
  r15521865_0: { ...keviiHall, height: 13.0, floors: 4 }, // Block C east (g=29.0..34.6)
  r15521865_1: { ...keviiHall, height: 11.0, floors: 3 }, // Block C west (g=28.2..32.0)
  w238933484: { ...keviiHall, height: 10.5, floors: 3 }, // Block D (g=25.4..28.0)
  w238933477: { ...keviiHall, height: 17.5, floors: 5 }, // Block E north (g=47.0..57.0)
  w238933479: { ...keviiHall, height: 15.0, floors: 4 }, // Block E south (g=40.3..47.9)
  w238933473: { ...keviiHall, height: 19.5, floors: 5 }, // Block F north (g=40.0..52.0)
  w238933482: { ...keviiHall, height: 12.5, floors: 4 }, // Block F south (g=36.0..41.1)
  r15521864_0: { ...keviiHall, height: 11.0, floors: 3 }, // Block G south (g=33.0..36.5)
  r15521864_1: { ...keviiHall, height: 18.0, floors: 5 }, // Block G north (g=36.5..47.1)
  w238933488: { ...keviiHall, height: 15.0, floors: 4 }, // Block H (g=34.9..42.3)
  w238933471: { ...keviiHall, height: 16.5, floors: 4 }, // Communal Hall (g=34.3..43.4)

  // Surrounding named institutional buildings in halls-east.json (no exterior photo)
  w351136507: { ...institutional, height: 11.5, floors: 3 }, // IMS Auditorium (g=22.3..26.6)
  w351136506: { ...institutional, height: 10.5, floors: 3 }, // Office of Safety, Health and Environment (g=20.5..23.5)
  w173059405: institutional, // Investigation Division Multi-Purpose Room
  w1136599404: institutional, // OCS Command Centre
  r4548823_0: institutional, // ISEAS-Yusof Ishak Institute
  r4548822_0: institutional, // Institute Of Micro-Electronics
};
