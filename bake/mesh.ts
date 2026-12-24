import { MAT, type Surface } from '../shared/materials.ts';
import type { P3 } from './geom.ts';

class Grow<T extends Float32Array | Uint32Array> {
  n = 0;
  a: T;
  private make: (n: number) => T;
  constructor(make: (n: number) => T) {
    this.make = make;
    this.a = make(1024);
  }
  push(...v: number[]) {
    if (this.n + v.length > this.a.length) {
      const b = this.make(Math.max(this.a.length * 2, this.n + v.length));
      b.set(this.a as never);
      this.a = b;
    }
    for (const x of v) this.a[this.n++] = x;
  }
}

const cache = new Map<string, number>();
/** rgb in the low 24 bits, material in the high 8. */
export function packSurface(s: Surface): number {
  const key = s.mat + s.hex;
  let v = cache.get(key);
  if (v === undefined) {
    if (!/^#[0-9a-f]{6}$/i.test(s.hex)) throw new Error(`bad colour ${s.hex}`);
    const h = parseInt(s.hex.slice(1), 16);
    v = (((h >> 16) & 255) | (((h >> 8) & 255) << 8) | ((h & 255) << 16) | (MAT[s.mat] << 24)) >>> 0;
    cache.set(key, v);
  }
  return v;
}
export function mixHex(a: string, b: string, t: number): string {
  const k = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0));
  const p = (h: string) => {
    const v = parseInt(h.slice(1), 16);
    return [v >> 16, (v >> 8) & 255, v & 255];
  };
  const x = p(a),
    y = p(b);
  return (
    '#' +
    x
      .map((c, i) =>
        Math.max(0, Math.min(255, Math.round(c + (y[i] - c) * k)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
export function scaleHex(a: string, k: number): string {
  return k <= 1 ? mixHex('#000000', a, k) : mixHex(a, '#ffffff', k - 1);
}

/** Growable indexed triangle soup in world metres, with vertex data in SharedArrayBuffer for zero-copy tile workers. */
export class Mesh {
  pos = new Grow((n) => new Float32Array(new SharedArrayBuffer(n * 4)));
  nrm = new Grow((n) => new Float32Array(new SharedArrayBuffer(n * 4)));
  col = new Grow((n) => new Uint32Array(new SharedArrayBuffer(n * 4)));
  idx = new Grow((n) => new Uint32Array(n));
  get vertexCount() {
    return this.col.n;
  }
  get triCount() {
    return this.idx.n / 3;
  }
  releaseIdx() {
    this.idx.a = new Uint32Array(0);
    this.idx.n = 0;
  }
  release() {
    this.pos.a = new Float32Array(new SharedArrayBuffer(0));
    this.nrm.a = new Float32Array(new SharedArrayBuffer(0));
    this.col.a = new Uint32Array(new SharedArrayBuffer(0));
    this.idx.a = new Uint32Array(0);
    this.pos.n = this.nrm.n = this.col.n = this.idx.n = 0;
  }

  vert(p: P3, n: P3, col: number): number {
    const l = Math.hypot(n[0], n[1], n[2]);
    const nx = l > 1e-8 ? n[0] / l : 0,
      ny = l > 1e-8 ? n[1] / l : 1,
      nz = l > 1e-8 ? n[2] / l : 0;
    this.pos.push(p[0], p[1], p[2]);
    this.nrm.push(nx, ny, nz);
    this.col.push(col);
    return this.col.n - 1;
  }
  /** Winding is fixed up from the normal, so callers only state which way a face looks. */
  tri(a: number, b: number, c: number) {
    const P = this.pos.a,
      N = this.nrm.a,
      A = a * 3,
      B = b * 3,
      C = c * 3;
    const ux = P[B] - P[A],
      uy = P[B + 1] - P[A + 1],
      uz = P[B + 2] - P[A + 2];
    const vx = P[C] - P[A],
      vy = P[C + 1] - P[A + 1],
      vz = P[C + 2] - P[A + 2];
    const x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx;
    if (x * x + y * y + z * z < 1e-16) return;
    const d = x * (N[A] + N[B] + N[C]) + y * (N[A + 1] + N[B + 1] + N[C + 1]) + z * (N[A + 2] + N[B + 2] + N[C + 2]);
    if (d >= 0) this.idx.push(a, b, c);
    else this.idx.push(a, c, b);
  }
  quad(a: P3, b: P3, c: P3, d: P3, n: P3 | [P3, P3, P3, P3], col: number) {
    const ns = (Array.isArray(n[0]) ? n : [n, n, n, n]) as [P3, P3, P3, P3];
    const i = this.vert(a, ns[0], col);
    this.vert(b, ns[1], col);
    this.vert(c, ns[2], col);
    this.vert(d, ns[3], col);
    this.tri(i, i + 1, i + 2);
    this.tri(i, i + 2, i + 3);
  }
}
