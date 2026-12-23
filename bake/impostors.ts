import { IMPOSTOR } from '../shared/format.ts';
import { TREE_SPECIES, treeExtent } from '../shared/flora.ts';
import { clamp, type P3 } from './geom.ts';
import { ATLAS } from './leaves.ts';
import { rasterise } from './raster.ts';
import { BARK, cross, speciesMesh } from './trees.ts';

const SS = 3;
const srgb = (c: number) => 255 * (c < 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const linear = (c: number) => c * c * (c * 0.305 + 0.695);

export interface Impostors {
  size: number;
  /** Albedo already darkened by the crown's own shade, with coverage in alpha. */
  colour: Uint8Array;
  /** Tree-space normals at half the resolution. */
  normal: Uint8Array;
}
/** Orthographic views of every species, laid out as IMPOSTOR describes. */
export function impostorAtlas(atlas: Uint8Array): Impostors {
  const { az: AZ, el: EL, cell: C, across, down } = IMPOSTOR,
    size = C * AZ * across,
    n = C * SS,
    colour = new Uint8Array(size * size * 4),
    normal = new Uint8Array((size / 2) ** 2 * 3);
  if (TREE_SPECIES.length > across * down) throw new Error('impostor atlas is full');
  for (let i = 0; i < normal.length; i += 3) normal.set([128, 230, 128], i);
  TREE_SPECIES.forEach((s, si) => {
    const m = speciesMesh(si, 0),
      nv = m.pos.length / 3,
      extent = treeExtent(s, EL),
      x0 = (si % across) * AZ * C,
      y0 = Math.floor(si / across) * EL.length * C;
    EL.forEach((deg, ei) => {
      for (let ai = 0; ai < AZ; ai++) {
        const a = (ai / AZ) * Math.PI * 2,
          e = (deg * Math.PI) / 180,
          view: P3 = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)],
          right: P3 = [Math.sin(a), 0, -Math.cos(a)],
          up = cross(view, right),
          screen = new Float32Array(nv * 3);
        for (let i = 0; i < nv; i++) {
          const p: P3 = [m.pos[i * 3], m.pos[i * 3 + 1] - s.height / 2, m.pos[i * 3 + 2]],
            d = (q: P3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
          screen[i * 3] = ((d(right) / extent) * 0.5 + 0.5) * n;
          screen[i * 3 + 1] = (0.5 - (d(up) / extent) * 0.5) * n;
          screen[i * 3 + 2] = 100 - d(view);
        }
        const at = (from: number[], stride: number, t: number, k: number, x: number, y: number, z: number) =>
          from[m.idx[t] * stride + k] * x + from[m.idx[t + 1] * stride + k] * y + from[m.idx[t + 2] * stride + k] * z;
        const texel = (t: number, x: number, y: number, z: number) => {
          const cell = m.uv[m.idx[t] * 4 + 3],
            u = clamp(at(m.uv, 4, t, 0, x, y, z) * 512, 0, 511) | 0,
            v = clamp(at(m.uv, 4, t, 1, x, y, z) * 512, 0, 511) | 0;
          return (((cell >> 1) * 512 + v) * ATLAS + (cell % 2) * 512 + u) * 4;
        };
        const bark = (t: number) => m.uv[m.idx[t] * 4 + 3] === BARK;
        const r = rasterise(n, n, {
          screen,
          idx: m.idx,
          test: (t, x, y, z) => bark(t) || atlas[texel(t, x, y, z) + 3] > 110,
        });
        /** Average a block of samples; `step` output pixels per cell side is n / step. */
        const resolve = (step: number, put: (x: number, y: number, rgb: number[], nrm: number[], cov: number) => void) => {
          for (let y = 0; y < n / step; y++)
            for (let x = 0; x < n / step; x++) {
              const rgb = [0, 0, 0],
                nrm = [0, 0, 0];
              let hits = 0;
              for (let j = 0; j < step; j++)
                for (let i = 0; i < step; i++) {
                  const k = (y * step + j) * n + x * step + i,
                    t = r.id[k];
                  if (t < 0) continue;
                  hits++;
                  const b = r.bary[k * 2],
                    c = r.bary[k * 2 + 1],
                    shade = Math.min(1, at(m.uv, 4, t, 2, 1 - b - c, b, c) * 1.25),
                    tx = bark(t) ? 0 : texel(t, 1 - b - c, b, c);
                  for (let q = 0; q < 3; q++) {
                    rgb[q] += shade * (bark(t) ? s.bark[q] : s.leaf[q] * linear(atlas[tx + q] / 255) * 2.6);
                    nrm[q] += at(m.nrm, 3, t, q, 1 - b - c, b, c);
                  }
                }
              if (hits) put(x, y, rgb.map((v) => v / hits), nrm, hits / step ** 2);
            }
        };
        resolve(SS, (x, y, rgb, _, cov) => {
          const o = ((y0 + ei * C + y) * size + x0 + ai * C + x) * 4;
          for (let q = 0; q < 3; q++) colour[o + q] = Math.round(srgb(Math.min(1, rgb[q])));
          colour[o + 3] = Math.round(255 * cov);
        });
        resolve(SS * 2, (x, y, _, nrm) => {
          const o = (((y0 + ei * C) / 2 + y) * (size / 2) + (x0 + ai * C) / 2 + x) * 3,
            l = Math.hypot(...nrm) || 1;
          for (let q = 0; q < 3; q++) normal[o + q] = Math.round(127.5 + (127.5 * nrm[q]) / l);
        });
      }
    });
  });
  return { size, colour, normal };
}
