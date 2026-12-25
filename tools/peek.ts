/**
 * Look at baked geometry without a browser: node tools/peek.ts OUT.png px,py,pz lx,ly,lz [vfov] [level] [WxH]
 * Takes about ten seconds, needs no GPU and no capture lock, so several authors can iterate at once.
 */
import { writeFileSync } from 'node:fs';
import { assemble } from '../bake/main.ts';
import { graft } from '../bake/streets/verge.ts';
import { groundMesh } from '../bake/tiles.ts';
import { png, rasterise } from '../bake/raster.ts';
import { LEAF, WORLD } from '../shared/format.ts';
import { MeshoptSimplifier } from 'meshoptimizer';

const [out, ps, ls, fov = '57', lv = '0', size = '1280x960'] = process.argv.slice(2);
const pos = ps.split(',').map(Number),
  look = ls.split(',').map(Number),
  [w, h] = size.split('x').map(Number),
  level = Number(lv);
await MeshoptSimplifier.ready;
const c = await assemble([(pos[0] + look[0]) / 2, (pos[2] + look[2]) / 2, 230]),
  m = c.builder.lods[level];
const flat = m.idx.a.slice(0, m.idx.n),
  idx = Array.from(flat),
  P = Array.from(m.pos.a.subarray(0, m.pos.n)),
  N = Array.from(m.nrm.a.subarray(0, m.nrm.n)),
  C = Array.from(m.col.a.subarray(0, m.col.n));
for (let iz = 0; iz < 16; iz++)
  for (let ix = 0; ix < 16; ix++) {
    const x = WORLD.minX + (ix + 0.5) * LEAF,
      z = WORLD.minZ + (iz + 0.5) * LEAF;
    if (!c.near(x, z, 80)) continue;
    const g = graft(groundMesh(c.terrain, 0, ix, iz), level ? undefined : c.streets.verge.get(iz * 16 + ix)),
      base = P.length / 3;
    for (let i = 0; i < g.pos.n; i++) {
      P.push(g.pos.a[i]);
      N.push(g.nrm.a[i]);
    }
    for (let i = 0; i < g.vertexCount; i++) C.push(0x4a8a5a);
    for (let i = 0; i < g.idx.n; i++) idx.push(g.idx.a[i] + base);
  }
const sub = (a: number[], b: number[]) => a.map((v, i) => v - b[i]),
  nz = (a: number[]) => {
    const l = Math.hypot(...a);
    return a.map((v) => v / l);
  },
  cr = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const f = nz(sub(look, pos)),
  r = nz(cr(f, [0, 1, 0])),
  u = cr(r, f),
  k = h / 2 / Math.tan((Number(fov) * Math.PI) / 360),
  S = new Float32Array(P.length);
for (let i = 0; i < P.length; i += 3) {
  const x = P[i] - pos[0],
    y = P[i + 1] - pos[1],
    z = P[i + 2] - pos[2],
    d = x * f[0] + y * f[1] + z * f[2],
    q = k / Math.max(d, 1e-3);
  S[i] = w / 2 + (x * r[0] + y * r[1] + z * r[2]) * q;
  S[i + 1] = h / 2 - (x * u[0] + y * u[1] + z * u[2]) * q;
  S[i + 2] = d > 0.3 ? 1 - 0.3 / d + 1e-6 : -1;
}
const b = rasterise(w, h, { screen: S, idx }),
  img = new Uint8Array(w * h * 3),
  sun = nz([-0.5, 0.75, 0.45]);
for (let i = 0; i < w * h; i++) {
  const t = b.id[i];
  if (t < 0) {
    img.set([170, 195, 215], i * 3);
    continue;
  }
  const v = idx[t] * 3,
    n = [N[v], N[v + 1], N[v + 2]],
    col = C[idx[t]],
    l = 0.45 + 0.15 * n[1] + 0.5 * Math.max(0, n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2]);
  for (let q = 0; q < 3; q++) img[i * 3 + q] = Math.min(255, ((col >> (8 * q)) & 255) * l);
}
writeFileSync(out, png(w, h, img, 3));
console.log('wrote', out);
