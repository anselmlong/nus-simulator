import { LEAF, tileOrigin, tilesAcross } from '../../shared/format.ts';
import type { P3 } from '../geom.ts';
import { Mesh } from '../mesh.ts';

/** One tile's share, in arrays a worker can be sent. */
export interface Verge {
  pos: Float32Array;
  nrm: Float32Array;
  idx: Uint32Array;
}
type V = readonly [...P3, ...P3];

/** Clip to one side of a tile edge, normals included. */
function clip(p: V[], axis: 0 | 2, sign: 1 | -1, at: number): V[] {
  const out: V[] = [],
    push = (v: V) => {
      const prev = out[out.length - 1];
      if (!prev || Math.hypot(v[0] - prev[0], v[1] - prev[1], v[2] - prev[2]) > 1e-5) out.push(v);
    };
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length],
      u = (a[axis] - at) * sign,
      v = (b[axis] - at) * sign;
    if (u >= 0) push(a);
    if (u >= 0 !== v >= 0 && Math.abs(u - v) > 1e-9) {
      const f = u / (u - v),
        nx = a[3] + (b[3] - a[3]) * f,
        ny = a[4] + (b[4] - a[4]) * f,
        nz = a[5] + (b[5] - a[5]) * f,
        l = Math.hypot(nx, ny, nz) || 1;
      push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, nx / l, ny / l, nz / l]);
    }
  });
  if (out.length > 1) {
    const first = out[0],
      last = out[out.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1], first[2] - last[2]) <= 1e-5) out.pop();
  }
  return out;
}

/**
 * Raised verges per leaf tile (row * across + column), cut at the tile edges: a ground tile's texture stops there, so a
 * triangle reaching over would smear its last texels.
 */
export function cutVerge(m: Mesh): Map<number, Verge> {
  const out = new Map<number, Mesh>(),
    n = tilesAcross(0),
    [ox, oz] = tileOrigin(0, 0, 0),
    P = m.pos.a,
    N = m.nrm.a;
  for (let i = 0; i < m.idx.n; i += 3) {
    const t = [0, 1, 2].map((k): V => {
        const v = m.idx.a[i + k] * 3;
        return [P[v], P[v + 1], P[v + 2], N[v], N[v + 1], N[v + 2]];
      }),
      col = (axis: 0 | 2, o: number) => {
        const v = t.map((q) => Math.floor((q[axis] - o) / LEAF));
        return [Math.max(0, Math.min(...v)), Math.min(n - 1, Math.max(...v))];
      },
      [i0, i1] = col(0, ox),
      [j0, j1] = col(2, oz);
    for (let z = j0; z <= j1; z++)
      for (let x = i0; x <= i1; x++) {
        const [a, b] = [ox + x * LEAF, oz + z * LEAF],
          q = i0 === i1 && j0 === j1 ? t : clip(clip(clip(clip(t, 0, 1, a), 0, -1, a + LEAF), 2, 1, b), 2, -1, b + LEAF);
        if (q.length < 3) continue;
        let piece = out.get(z * n + x);
        if (!piece) out.set(z * n + x, (piece = new Mesh()));
        const id = q.map((v) => piece.vert([v[0], v[1], v[2]], [v[3], v[4], v[5]], 0));
        for (let k = 1; k < id.length - 1; k++) piece.tri(id[0], id[k], id[k + 1]);
      }
  }
  return new Map([...out].map(([k, p]) => [k, { pos: p.pos.a.slice(0, p.pos.n), nrm: p.nrm.a.slice(0, p.nrm.n), idx: p.idx.a.slice(0, p.idx.n) }]));
}

/** Add a verge to the ground of its tile. */
export function graft(ground: Mesh, verge: Verge | undefined): Mesh {
  if (!verge) return ground;
  const { pos, nrm, idx } = verge,
    id = Array.from({ length: pos.length / 3 }, (_, i) => ground.vert([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], [nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]], 0));
  ground.idx.push(...Array.from(idx, (v) => id[v]));
  return ground;
}
