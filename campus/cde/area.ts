import { surf } from '../../bake/builder.ts';
import type { GenericSpec } from '../../bake/generic.ts';

const WHITE = surf('render', '#dcddd9'),
  GREY = surf('render', '#8f9396'),
  GLASS = surf('glass', '#3a4c52');

/** The other lecture theatres of the group are blank grey halls (LT6 in lt6-01.jpg); no photo of these four was found. */
const theatre: Partial<GenericSpec> = {
  pilotis: false,
  recipe: { kind: 'blank', wall: GREY, spandrel: WHITE },
  crown: { height: 1.2, out: 0.3, surface: WHITE },
};

export const specs: Record<string, GenericSpec> = {
  w139974326: { ...theatre, floors: 2, height: 8, source: 'OSM outline; no photo of LT1, drawn after LT6' },
  w139974364: { ...theatre, floors: 2, height: 8, source: 'OSM outline; no photo of LT2, drawn after LT6' },
  w139972031: { ...theatre, floors: 2, height: 8, source: 'OSM outline; no photo of LT7, drawn after LT6' },
  w140084916: {
    floors: 3,
    height: 12,
    pilotis: false,
    recipe: { kind: 'ribbon', wall: WHITE, glass: GLASS, bay: 1.6, sill: 0.9, head: 2.8, reveal: 0.15 },
    source: 'OSM outline and level count; no photo of CELC, white bands as on its Engineering neighbours',
  },
};
