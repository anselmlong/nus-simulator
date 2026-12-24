import { fillet, spline, type P2 } from '../../bake/builder.ts';

/**
 * Plan of the Stephen Riady Centre shared by its shell and its food court. The centre is laid out on a grid turned 37 deg:
 * `u` runs along the bar behind Town Green from its east end, `n` towards the green, zero on the bar's street wall.
 */
export const W = (u: number, n: number): P2 => [-373.46 - 0.8015 * u + 0.598 * n, -844.22 - 0.598 * u - 0.8015 * n];
export const rect = (u0: number, u1: number, n0: number, n1: number): P2[] => [
  W(u0, n0),
  W(u1, n0),
  W(u1, n1),
  W(u0, n1),
];
/** A frame along the bar's street wall whose `o` counts towards the green. */
export const BAR = { at: W, t: [-0.8015, -0.598] as P2, n: [0.598, -0.8015] as P2, L: 87.5 };
/** Where the glazed block starts, and the bar's west end. */
export const U_GLASS = 38.6,
  U_END = 87.5;

/** The hollow white wall under the disc, west to east; the disc's short columns stand on it (src-01). */
export const HOLLOW = spline(
  (
    [
      [-419.6, -911.8],
      [-421.6, -907.9],
      [-425.6, -907.1],
      [-431.4, -909.8],
      [-437.5, -913.6],
      [-443.5, -917.6],
      [-447.6, -922.4],
    ] as P2[]
  ).reverse(),
  4,
);
const glassCorner = fillet(
  [W(U_GLASS, 20), [-387.6, -890.6], [-389.4, -895.3], [-417.8, -916.6], [-420.6, -909.6], W(70, 10)],
  [0, 1.2, 2.6, 3.4, 0, 0],
  10,
);
/** Face of the black curtain wall, west to east. */
export const GLASS_LINE = glassCorner
  .slice(
    glassCorner.findIndex((p) => p[1] < -888),
    glassCorner.findIndex((p) => p[0] < -420.5) + 1,
  )
  .reverse();
/** Outline of the glazed bar from its street wall to the green. */
export const GLASS_BAR: P2[] = [
  ...HOLLOW.filter((p) => p[0] > -432.5 && p[1] > -908.5),
  ...GLASS_LINE,
  W(U_GLASS, 0),
  W(U_END, 0),
  W(U_END, 17),
];
/** Front line of the open food court, west to east, up to the stair drum. */
export const COURT_LINE: P2[] = [W(38.2, 29.2), W(33.5, 29.8), W(24.6, 29.2), W(5.9, 28.1), W(1.4, 29.6)];
/** East stair drum: treads wind round this centre. */
export const DRUM = { c: [-360, -857.5] as P2, r0: 9.7, r1: 12.3, a0: -1.66, a1: -0.16 };
export const COURT_ROOF = 22.7;
