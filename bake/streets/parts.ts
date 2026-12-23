import { surf } from '../builder.ts';
import type { RailStyle } from './solids.ts';

const steel = surf('metal', '#8f8d86');
/** Railings seen in the photos. Heights are read by eye. */
export const RAIL = {
  /** Handrail 0.9 m above the treads. */
  stair: { height: 0.9, surface: steel, posts: 1.6, rails: [0.45] },
  /** linkway-02, linkway-06: stainless, close upright bars, about 1.1 m. */
  bridge: { height: 1.1, surface: steel, posts: 1.8, bars: 0.14 },
  /** collegelink-02: a two-rail metal top on a concrete parapet. */
  parapet: { height: 0.32, surface: steel, posts: 2.4, rails: [0.12] },
  /** road-04: green painted tube beside a path on a slope. */
  green: { height: 1.1, surface: surf('metal', '#4f8f52'), posts: 2, bars: 0.14 },
} satisfies Record<string, RailStyle>;
