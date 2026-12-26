/**
 * Finds raised verge (kerb-top grass strip) lying over the asphalt: node tools/audit-verge.ts [x,z,radius]
 * Prints clusters of verge triangles whose centre is more than 0.25 m inside the carriageway outline.
 */
import { assemble } from '../bake/main.ts';
import { carriageway, traceOutline } from '../bake/streets/outline.ts';
import { loadWorld } from '../bake/world.ts';

const arg = process.argv[2]?.split(',').map(Number) as [number, number, number] | undefined;
const c = await assemble(arg),
  o = traceOutline(carriageway(loadWorld()), () => true),
  hits: [number, number, number][] = [];
let tris = 0;
for (const v of c.streets.verge.values())
  for (let i = 0; i < v.idx.length; i += 3) {
    tris++;
    let x = 0,
      z = 0;
    for (let k = 0; k < 3; k++) {
      x += v.pos[v.idx[i + k] * 3] / 3;
      z += v.pos[v.idx[i + k] * 3 + 2] / 3;
    }
    const d = o.dist(x, z);
    if (d > 0.25) hits.push([x, z, d]);
  }
const groups: { x: number; z: number; n: number; d: number }[] = [];
for (const [x, z, d] of hits) {
  const g = groups.find((q) => Math.hypot(q.x - x, q.z - z) < 15);
  if (g) {
    g.n++;
    g.d = Math.max(g.d, d);
  } else groups.push({ x, z, n: 1, d });
}
console.log(`${tris} verge triangles, ${hits.length} over asphalt in ${groups.length} places`);
for (const g of groups.sort((a, b) => b.n - a.n).slice(0, 40)) console.log(`(${g.x.toFixed(1)}, ${g.z.toFixed(1)}) ${g.n} tris, up to ${g.d.toFixed(2)} m in`);
