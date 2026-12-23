import { hash, lerp } from './geom.ts';

/** Leaf atlas, 2 x 2 cells, painted leaflet by leaflet so edges and colour are ours and licence-free. */
export const ATLAS = 1024;
export const CELL = { feather: 0, broad: 1, frond: 2, fine: 3 } as const;
const HALF = ATLAS / 2;

/** x, y and sizes are fractions of the cell. */
type Leaf = (x: number, y: number, ang: number, len: number, wid: number, shade: number, hue: number) => void;

export function leafAtlas(): Uint8Array {
  const px = new Float32Array(ATLAS * ATLAS * 4);
  const painter =
    (cell: number): Leaf =>
    (x, y, ang, len, wid, shade, hue) => {
      const ox = (cell % 2) * HALF,
        oy = (cell >> 1) * HALF,
        cx = x * HALF,
        cy = y * HALF,
        L = (len * HALF) / 2,
        W = (wid * HALF) / 2,
        ca = Math.cos(ang),
        sa = Math.sin(ang),
        r = Math.ceil(Math.max(L, W)) + 1;
      for (let j = Math.floor(cy - r); j <= cy + r; j++)
        for (let i = Math.floor(cx - r); i <= cx + r; i++) {
          if (i < 2 || j < 2 || i >= HALF - 2 || j >= HALF - 2) continue;
          const dx = i + 0.5 - cx,
            dy = j + 0.5 - cy,
            u = (dx * ca + dy * sa) / L,
            v = (-dx * sa + dy * ca) / W,
            taper = 1 - 0.35 * u,
            d = 1 - Math.sqrt(u * u + (v / taper) ** 2),
            a = Math.min(1, Math.max(0, d * Math.min(L, W) + 0.5));
          if (a <= 0) continue;
          const k = ((oy + j) * ATLAS + ox + i) * 4,
            rib = 1 + 0.12 * Math.exp(-v * v * 40),
            fold = v > 0 ? 1.06 : 0.94,
            c = shade * rib * fold * (0.93 + 0.1 * u);
          px[k] = px[k] * (1 - a) + a * c * (1 + hue);
          px[k + 1] = px[k + 1] * (1 - a) + a * c;
          px[k + 2] = px[k + 2] * (1 - a) + a * c * (1 - hue);
          px[k + 3] = Math.max(px[k + 3], a);
        }
    };
  const tone = (k: number, l: number) => 0.7 + 0.46 * hash(k, l, 13),
    hue = (k: number) => (hash(k, 17) - 0.4) * 0.18;

  // Rain tree: twice-pinnate leaves fanned over a ragged spray.
  const feather = painter(CELL.feather);
  for (let t = 0; t < 21; t++) {
    const a0 = t * 2.39996,
      r0 = 0.05 + 0.34 * Math.sqrt(t / 21) * lerp(0.75, 1.1, hash(t, 5)),
      bx = 0.5 + Math.cos(a0) * r0,
      by = 0.5 + Math.sin(a0) * r0,
      a = a0 + (hash(t, 1) - 0.5) * 1.4,
      depth = lerp(0.68, 1.12, t / 21);
    for (let p = -4; p <= 4; p++) {
      const u = p / 4,
        qx = bx + Math.cos(a) * u * 0.12,
        qy = by + Math.sin(a) * u * 0.12;
      for (const s of [-1, 1]) {
        const pa = a + s * 1.05,
          pl = 0.1 * (1 - 0.3 * u * u);
        feather(qx + Math.cos(pa) * pl * 0.5, qy + Math.sin(pa) * pl * 0.5, pa, pl, 0.005, 0.5, 0.1);
        for (let l = 1; l <= 6; l++)
          for (const z of [-1, 1]) {
            const d = (l / 6) * pl;
            feather(
              qx + Math.cos(pa) * d + Math.cos(pa + z * 1.2) * 0.011,
              qy + Math.sin(pa) * d + Math.sin(pa + z * 1.2) * 0.011,
              pa + z,
              0.031,
              0.0155,
              tone(t * 40 + p, l * s * z) * depth,
              hue(t * 9 + p),
            );
          }
      }
    }
  }

  // A branchlet: twigs from the middle outward, leaves alternating along each and one at the tip.
  const sprig = (cell: number, twigs: number, per: number, len: number, wid: number) => {
    const leaf = painter(cell);
    for (let t = 0; t < twigs; t++) {
      const a = ((t + 0.7 * hash(t, cell, 1)) / twigs) * Math.PI * 2,
        reach = lerp(0.26, 0.45, hash(t, cell, 2)),
        bend = (hash(t, cell, 3) - 0.5) * 1.1,
        depth = lerp(0.72, 1.14, hash(t, cell, 4));
      const at = (s: number) => {
        const b = a + bend * s;
        return [0.5 + Math.cos(b) * reach * s, 0.5 + Math.sin(b) * reach * s, b] as const;
      };
      for (let k = 0; k <= 10; k++) {
        const [x, y, b] = at(k / 10);
        leaf(x, y, b, reach / 9, 0.007, 0.42, 0.3);
      }
      for (let k = 0; k < per; k++) {
        const s = 0.12 + 0.88 * (k / (per - 1)),
          [x, y, b] = at(s),
          side = k === per - 1 ? 0 : k % 2 ? 1 : -1,
          o = b + side * lerp(0.7, 1.15, hash(k, t, cell)),
          L = len * lerp(0.7, 1.15, hash(t, k, cell, 6));
        leaf(
          x + Math.cos(o) * L * 0.5,
          y + Math.sin(o) * L * 0.5,
          o,
          L,
          wid * lerp(0.8, 1.15, hash(k, t, 7)),
          tone(k, t + cell * 50) * depth * lerp(0.82, 1.08, s),
          hue(t * 20 + k),
        );
      }
    }
  };
  sprig(CELL.broad, 13, 11, 0.115, 0.046);
  sprig(CELL.fine, 17, 15, 0.066, 0.03);

  // Palm frond: v runs along the rib.
  const frond = painter(CELL.frond);
  frond(0.5, 0.5, Math.PI / 2, 0.98, 0.022, 0.8, 0.15);
  for (let k = 0; k < 44; k++)
    for (const s of [-1, 1]) {
      const v = 0.05 + 0.92 * (k / 44),
        L = 0.46 * Math.sin(Math.PI * Math.min(1, 0.18 + v * 0.8)) ** 0.6,
        a = s > 0 ? 0.42 : Math.PI - 0.42;
      frond(0.5 + Math.cos(a) * L * 0.5, v + Math.sin(a) * L * 0.5 - 0.03, a, L, 0.019, tone(k, s), hue(k));
    }
  return bytes(px);
}

/** Clear texels take their cell's mean colour, so mipmaps do not darken leaf edges. */
function bytes(px: Float32Array): Uint8Array {
  const out = new Uint8Array(ATLAS * ATLAS * 4);
  for (let c = 0; c < 4; c++) {
    const ox = (c % 2) * HALF,
      oy = (c >> 1) * HALF,
      mean = [0, 0, 0];
    let n = 0;
    const each = (f: (k: number) => void) => {
      for (let j = 0; j < HALF; j++) for (let i = 0; i < HALF; i++) f(((oy + j) * ATLAS + ox + i) * 4);
    };
    each((k) => {
      if (px[k + 3] > 0.9) {
        n++;
        for (let q = 0; q < 3; q++) mean[q] += px[k + q];
      }
    });
    each((k) => {
      const a = px[k + 3];
      for (let q = 0; q < 3; q++)
        out[k + q] = Math.min(
          255,
          Math.round(150 * (a > 0.02 ? lerp(mean[q] / n, px[k + q], Math.min(1, a * 1.5)) : mean[q] / n)),
        );
      out[k + 3] = Math.round(a * 255);
    });
  }
  return out;
}
