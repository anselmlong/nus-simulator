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

/** Same curves as `lin` and `tone` in app/shaders.ts, for one channel. */
const toLinear = (c: number) => c * c * (c * 0.305 + 0.695);
const toDisplay = (l: number) => {
  const x = l * 0.67,
    c = Math.min(1, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14));
  return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
};
/** The input at which a rising function reaches v, between 0 and 1. */
const invert = (f: (x: number) => number, v: number) => {
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) < v) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
};
/** Mostly reflections or leaves, whose colour is not a photo sample of the surface. */
const AS_GIVEN = new Set<MatName>(['glass', 'water', 'solar', 'hedge']);

/**
 * Tints are sampled from photos, so they are colours as seen. The tone curve pushes channels apart, which turned every
 * brick and roof tile a glowing orange. This is the tint that comes back out with the sampled hue and saturation; the
 * brightest channel, and so the exposure, stays as it was.
 */
export function albedo({ mat, hex }: Surface): [number, number, number] {
  const n = parseInt(hex.slice(1), 16),
    seen: [number, number, number] = [(n >> 16) & 255, (n >> 8) & 255, n & 255],
    top = Math.max(...seen);
  if (AS_GIVEN.has(mat) || !top) return seen;
  const show = (c: number) => toDisplay(toLinear(c)),
    k = show(top / 255) / top;
  return seen.map((c) => (c === top ? c : Math.round(255 * invert(show, c * k)))) as [number, number, number];
}
