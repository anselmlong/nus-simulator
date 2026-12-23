/** Surface ids stored in every vertex. The fragment shader switches on them, so all solid geometry is one program. */
export const MAT = {
  render: 0,
  concrete: 1,
  glass: 2,
  metal: 3,
  brick: 4,
  paver: 5,
  timber: 6,
  solar: 7,
  rooftile: 8,
  hedge: 9,
  louvre: 10,
  water: 11,
  sign: 12,
  membrane: 13,
  interior: 14,
  paint: 15,
} as const;
export type MatName = keyof typeof MAT;

/** A surface: material behaviour plus an sRGB tint. */
export interface Surface {
  mat: MatName;
  hex: string;
}
export const surf = (mat: MatName, hex: string): Surface => ({ mat, hex });
