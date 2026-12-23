import { surf, type FacadeRecipe } from '../../bake/builder.ts';
import type { GenericSpec } from '../../bake/generic.ts';

/** University Town buildings that are described, not modelled: a recipe on the surveyed footprint. */
const WHITE = surf('render', '#e6e5e1'),
  STONE = surf('render', '#d8d5cc'),
  GREY = surf('render', '#6f7073'),
  DARK = surf('glass', '#2b3236'),
  IRON = surf('metal', '#5b5f61');

const slabTower: GenericSpec = {
  // white slab blocks right of the hall in ref_05: dark windows with projecting hoods, blank ends, grey crown
  source: 'references/utown-erc-green/ref_05.jpg',
  recipe: {
    wall: WHITE,
    glass: DARK,
    kind: 'punched',
    bay: 3.3,
    open: 0.62,
    sill: 0.8,
    head: 2.5,
    reveal: 0.45,
    ledge: { depth: 0.55, thick: 0.18, at: 2.55, surface: WHITE },
    mullion: { width: 0.07, depth: 0, surface: IRON },
  },
  bySide: (len: number, r: FacadeRecipe) => (len < 11 ? { ...r, bay: 5, open: 0.3, ledge: undefined } : r),
  crown: { height: 4, out: 0.15, surface: GREY },
};
const cinnamon: GenericSpec = {
  // left tower in ref_05: pale panels, narrow stacked windows, light metal crown
  source: 'references/utown-erc-green/ref_05.jpg',
  recipe: {
    wall: STONE,
    glass: DARK,
    kind: 'punched',
    bay: 2.7,
    open: 0.6,
    sill: 0.9,
    head: 2.6,
    reveal: 0.35,
    ledge: { depth: 0.4, thick: 0.14, at: 2.7, surface: surf('render', '#dedbd2') },
    fins: { every: 3, depth: 0.45, width: 0.35, surface: surf('render', '#dedbd2') },
  },
  crown: { height: 4.5, out: 0.1, surface: surf('louvre', '#c4c6c3') },
};
export const specs: Record<string, GenericSpec> = {
  w124230878: slabTower,
  w124542228: slabTower,
  w732229048: { ...cinnamon, height: 78 }, // its top sits 33.5 deg above the ref_05 camera, not the 39 deg that OSM's 96 m gives
  w732229040: cinnamon,
  w732229041: cinnamon,
};
