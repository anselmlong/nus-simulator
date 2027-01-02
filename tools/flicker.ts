/**
 * Lists faces that fight for the same depth: node tools/flicker.ts [x,z,radius] [min square metres] [--fixed]
 * These are the places bake/proud.ts pulls apart; --fixed runs it first and lists what is left. Largest area first.
 */
import { assemble } from '../map/bake/main.ts';
import { clashes, standProud } from '../map/bake/proud.ts';

const arg = process.argv[2]?.split(',').map(Number) as [number, number, number] | undefined,
  least = Number(process.argv[3] ?? 0.05),
  m = (await assemble(arg)).builder.lods[0],
  C = m.col.a,
  I = m.idx.a,
  every = () => true;
if (process.argv.includes('--fixed')) {
  const t = performance.now(),
    n = standProud(m, 0.02, every);
  console.log(`${n} faces moved in ${((performance.now() - t) / 1000).toFixed(1)} s`);
}
const colour = (c: number) =>
    `${c >>> 24}:${[c & 255, (c >> 8) & 255, (c >> 16) & 255].map((v) => v.toString(16).padStart(2, '0')).join('')}`,
  places = new Map<string, { area: number; at: number[]; what: string; n: number }>();
let total = 0;
clashes(m, every, ({ s, t, area, at }) => {
  total += area;
  const what = `${colour(C[I[s * 3]])} under ${colour(C[I[t * 3]])}`,
    k = `${Math.round(at[0] / 20)},${Math.round(at[2] / 20)},${what}`,
    p = places.get(k);
  if (p) {
    p.area += area;
    p.n++;
  } else places.set(k, { area, at, what, n: 1 });
});
const listed = [...places.values()].filter((p) => p.area >= least).sort((a, b) => b.area - a.area);
console.log(`${total.toFixed(1)} m2 in ${listed.length} places`);
for (const p of listed) console.log(`${p.area.toFixed(2).padStart(8)} m2 x${p.n}  (${p.at.map((v) => v.toFixed(2)).join(', ')})  ${p.what}`);
