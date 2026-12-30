import { surf, triangulate, type Builder, type P2, type P3, type Reach, type Ring, type Surface } from '../../bake/builder.ts';
import { Frame } from './kit.ts';

/**
 * Shared plan and levels of the Central Library.
 *
 * Plan frame: the footprint's own axes, u east-ish along the Forum glass wall, v south-ish.
 * Heights were read twice and agree within 0.7 m: chinese-lib-01 is a panorama at (-408, -43) whose horizon gives angles
 * straight off, and clb-03 resects to (-426, 34.9, 11), bearing 82, up 15, 47 deg tall, against the west columns.
 */
export const LIB = new Frame(18.98);
export const L1 = 33.5,
  L3 = 39.6,
  L4 = 42.5,
  L5 = 45.6,
  L6 = 49;
export const TOP = 52.6;
/** Column lines of the wing over the Forum. */
export const WING = { u0: -376.8, u1: -323.1, v0: 117.5, v1: 178.3 };
export const GRID_U = Array.from({ length: 8 }, (_, i) => WING.u0 + ((WING.u1 - WING.u0) * i) / 7);
export const GRID_V = Array.from({ length: 9 }, (_, i) => WING.v0 + ((WING.v1 - WING.v0) * i) / 8);
/** The Forum glass wall: both mapped Level 1 entrances lie on it. */
export const GLASS_V = 125;
/** Underside of the slab over the Forum and of the ceiling deeper inside. */
export const SOFFIT = 39.3,
  CEIL = L1 + 3.35;

export const WHITE = surf('render', '#d2d0cb'),
  SHADE = surf('render', '#c0bfba'),
  MOSAIC = surf('render', '#c9c5c3'),
  PAINT = surf('render', '#e9e6df'),
  DARK = surf('glass', '#2a2a26'),
  FRAME = surf('metal', '#2f2e2b'),
  STEEL = surf('metal', '#c9ccd0'),
  RAIL = surf('metal', '#d6d8d8'),
  WOOD = surf('timber', '#c8843c'),
  BRONZE = surf('metal', '#6d3721'),
  BLACK = surf('render', '#1d2024'),
  BAFFLE_VOID = surf('render', '#22252a'),
  BAFFLE = surf('render', '#dcdee0'),
  TILE = surf('paver', '#96594a');

/** Lit ceiling. Solids have no lamps, so its normal is turned to the horizon light to keep rooms from going black. */
export function ceiling(b: Builder, ring: Ring, y: number, s: Surface, n: P3 = [0.97, -0.24, 0], reach: Reach = 'near') {
  const { pts, tris } = triangulate(ring);
  for (const t of tris)
    b.face(
      t.map((i): P3 => [pts[i][0], y, pts[i][1]]),
      n,
      s,
      reach,
    );
}
export const E: P2 = [1, 0],
  W: P2 = [-1, 0],
  S: P2 = [0, 1],
  N: P2 = [0, -1];
