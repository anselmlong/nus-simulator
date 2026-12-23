import { LEAF, tileOrigin, tilesAcross } from '../../shared/format.ts';
import type { P3 } from '../geom.ts';
import { Mesh } from '../mesh.ts';

type V = readonly [...P3, ...P3];

/** Clip to one side of a tile edge, normals included. */
function clip(p: V[], axis: 0 | 2, sign: 1 | -1, at: number): V[] {
  const out: V[] = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length],
      u = (a[axis] - at) * sign,
      v = (b[axis] - at) * sign;
    if (u >= 0) out.push(a);
    if (u >= 0 !== v >= 0) out.push(a.map((q, k) => q + ((b[k] - q) * u) / (u - v)) as unknown as V);
  });
  return out;
}

/**
 * Raised verges per leaf tile (row * across + column), cut at the tile edges: a ground tile's texture stops there, so a
 * triangle reaching over would smear its last texels.
 */
export function cutVerge(m: Mesh): Map<number, Mesh> {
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
  return out;
}

/** Add a verge to the ground of its tile. */
export function graft(ground: Mesh, verge: Mesh | undefined): Mesh {
  if (!verge) return ground;
  const base = ground.vertexCount;
  ground.pos.push(...verge.pos.a.subarray(0, verge.pos.n));
  ground.nrm.push(...verge.nrm.a.subarray(0, verge.nrm.n));
  ground.col.push(...verge.col.a.subarray(0, verge.col.n));
  ground.idx.push(...Array.from(verge.idx.a.subarray(0, verge.idx.n), (v) => v + base));
  return ground;
}
