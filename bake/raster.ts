import { deflateSync, crc32 } from 'node:zlib';

/** Small software rasteriser: bakes tree impostors, and lets authors look at a building without a browser. */
export interface RasterInput {
  /** Screen x, y in pixels and depth (smaller is nearer), per vertex. */
  screen: Float32Array;
  idx: ArrayLike<number>;
  /** Return false to discard a fragment. */
  test?: (tri: number, a: number, b: number, c: number) => boolean;
}
export function rasterise(w: number, h: number, inp: RasterInput) {
  const z = new Float32Array(w * h).fill(Infinity),
    id = new Int32Array(w * h).fill(-1),
    bary = new Float32Array(w * h * 2),
    S = inp.screen;
  for (let t = 0; t < inp.idx.length; t += 3) {
    const a = inp.idx[t] * 3,
      b = inp.idx[t + 1] * 3,
      c = inp.idx[t + 2] * 3;
    const ax = S[a],
      ay = S[a + 1],
      bx = S[b],
      by = S[b + 1],
      cx = S[c],
      cy = S[c + 1];
    if (!(S[a + 2] > 0 && S[b + 2] > 0 && S[c + 2] > 0)) continue;
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-6) continue;
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)),
      x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
    const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)),
      y1 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5,
          py = y + 0.5,
          v = ((px - ax) * (cy - ay) - (py - ay) * (cx - ax)) / area,
          u = ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / area;
        if (v < 0 || u < 0 || u + v > 1) continue;
        const d = S[a + 2] * (1 - u - v) + S[b + 2] * v + S[c + 2] * u,
          k = y * w + x;
        if (d >= z[k] || (inp.test && !inp.test(t, 1 - u - v, v, u))) continue;
        z[k] = d;
        id[k] = t;
        bary[k * 2] = v;
        bary[k * 2 + 1] = u;
      }
  }
  return { z, id, bary };
}

export function png(w: number, h: number, rgba: Uint8Array, channels: 3 | 4 = 4): Uint8Array {
  const raw = new Uint8Array((w * channels + 1) * h);
  for (let y = 0; y < h; y++) {
    // "up" filter: cheap and good enough
    const o = y * (w * channels + 1);
    raw[o] = y ? 2 : 0;
    for (let x = 0; x < w * channels; x++)
      raw[o + 1 + x] = rgba[y * w * channels + x] - (y ? rgba[(y - 1) * w * channels + x] : 0);
  }
  const chunk = (type: string, d: Uint8Array) => {
    const b = new Uint8Array(12 + d.length),
      v = new DataView(b.buffer);
    v.setUint32(0, d.length);
    b.set(new TextEncoder().encode(type), 4);
    b.set(d, 8);
    v.setUint32(8 + d.length, crc32(b.subarray(4, 8 + d.length)));
    return b;
  };
  const ih = new Uint8Array(13),
    v = new DataView(ih.buffer);
  v.setUint32(0, w);
  v.setUint32(4, h);
  ih[8] = 8;
  ih[9] = channels === 4 ? 6 : 2;
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ih),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array()),
  ];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
