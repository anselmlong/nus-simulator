import { hash, lerp } from './geom.ts';

/** Tileable value noise, 256 square. R broad, G fine, B cumulus: rounded billows on a broad base. */
export function noiseTexture(size = 256): Uint8Array {
  const out = new Uint8Array(size * size * 3);
  const vn = (x: number, y: number, p: number, s: number) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      f = x - i,
      g = y - j,
      u = f * f * (3 - 2 * f),
      v = g * g * (3 - 2 * g),
      H = (a: number, b: number) => hash(((a % p) + p) % p, ((b % p) + p) % p, s);
    return lerp(lerp(H(i, j), H(i + 1, j), u), lerp(H(i, j + 1), H(i + 1, j + 1), u), v);
  };
  const fbm = (x: number, y: number, p: number, o: number, s: number) => {
    let a = 0,
      w = 0.5,
      t = 0;
    for (let k = 0; k < o; k++) {
      a += w * vn((x * p) / size, (y * p) / size, p, s + k);
      t += w;
      w *= 0.5;
      p *= 2;
    }
    return a / t;
  };
  /** 1 at scattered cell centres, falling off round them: the cauliflower tops of cumulus. */
  const puffs = (x: number, y: number, p: number, s: number) => {
    const u = (x * p) / size,
      v = (y * p) / size;
    let d = 9;
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const a = Math.floor(u) + i,
          b = Math.floor(v) + j,
          A = ((a % p) + p) % p,
          B = ((b % p) + p) % p;
        d = Math.min(d, Math.hypot(a + hash(A, B, s) - u, b + hash(A, B, s + 1) - v));
      }
    return Math.max(0, 1 - d);
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const o = (y * size + x) * 3;
      out[o] = fbm(x, y, 4, 5, 1) * 255;
      out[o + 1] = fbm(x, y, 32, 3, 20) * 255;
      const puff = puffs(x, y, 9, 60) * 0.5 + puffs(x, y, 21, 70) * 0.3 + puffs(x, y, 47, 80) * 0.2;
      out[o + 2] = Math.min(255, (fbm(x, y, 3, 3, 40) * 0.62 + puff * 0.42) * 255);
    }
  return out;
}


export const DETAIL_SIZE = 512;
/** Tileable ground cover. R grass blades, G fallen leaves (0 where there is none), B grit and small stones. */
export function detailTexture(): Uint8Array {
  const S = DETAIL_SIZE,
    grass = new Float32Array(S * S).fill(0.2),
    litter = new Float32Array(S * S),
    out = new Uint8Array(S * S * 3);
  const dab = (to: Float32Array, x: number, y: number, a: number, l: number, w: number, v: (u: number, q: number) => number) => {
    const ca = Math.cos(a),
      sa = Math.sin(a),
      r = Math.ceil(l);
    for (let j = -r; j <= r; j++)
      for (let i = -r; i <= r; i++) {
        const u = (i * ca + j * sa) / l,
          q = (-i * sa + j * ca) / w;
        if (u * u + q * q > 1) continue;
        const k = ((((Math.round(y) + j) % S) + S) % S) * S + ((((Math.round(x) + i) % S) + S) % S);
        to[k] = v(u, q);
      }
  };
  for (let i = 0; i < 26000; i++) {
    // Later blades lie on top, so they are the brighter ones.
    const h = i / 26000,
      b = lerp(0.22, 0.95, h * 0.75 + 0.25 * hash(i, 5));
    dab(grass, hash(i, 1) * S, hash(i, 2) * S, hash(i, 3) * 6.283, lerp(5, 12, hash(i, 4)), 1.25, (u) => b * (0.85 + 0.2 * u));
  }
  for (let i = 0; i < 620; i++) {
    const b = lerp(0.3, 1, hash(i, 15));
    dab(litter, hash(i, 11) * S, hash(i, 12) * S, hash(i, 13) * 6.283, lerp(6, 13, hash(i, 14)), lerp(2.6, 5.4, hash(i, 16)), (u, q) => b * (1 - 0.35 * Math.exp(-q * q * 30)) * (0.9 + 0.12 * u));
  }
  for (let k = 0; k < S * S; k++) {
    const x = k % S,
      y = (k / S) | 0,
      grit = 0.5 + 0.34 * (hash(x, y, 31) - 0.5) + 0.4 * (hash(x >> 1, y >> 1, 32) - 0.5) + 0.3 * (hash(x >> 2, y >> 2, 33) - 0.5);
    out[k * 3] = Math.min(255, grass[k] * 255);
    out[k * 3 + 1] = Math.min(255, litter[k] * 255);
    out[k * 3 + 2] = Math.min(255, grit * 255);
  }
  return out;
}
