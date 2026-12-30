import { surf } from '../../bake/builder.ts';
import type { GenericSpec } from '../../bake/generic.ts';

const WHITE = surf('render', '#dcddd9'),
  GREY = surf('render', '#8f9396');

/** The other lecture theatres of the group are blank grey halls (LT6 in lt6-01.jpg); no photo of LT1 was found. */
const theatre: Partial<GenericSpec> = {
  pilotis: false,
  recipe: { kind: 'blank', wall: GREY, spandrel: WHITE },
  crown: { height: 1.2, out: 0.3, surface: WHITE },
};

export const specs: Record<string, GenericSpec> = {
  w139974326: { ...theatre, floors: 2, height: 8, source: 'OSM outline; no photo of LT1, drawn after LT6' },
};
