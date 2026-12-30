/**
 * Finds places where a walker drops: node tools/check-falls.ts [x0 z0 x1 z1] [--edges] [--write]. It floods the box on foot
 * from the area spawns. By default it lists steps down of more than a stair where a slab is drawn and the floor went on.
 * --edges lists every raised floor with an open edge over a drop of 0.9 m or more. --write adds railings along those to
 * data/guards.json, which bake/guards.ts draws; bake again and rerun until it finds none.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { MeshoptDecoder } from 'meshoptimizer';
import { Walk } from '../app/walk.ts';
import { LEAF, posStep, tileOrigin, VERTEX_STRIDE, WORLD, type TileHeader } from '../shared/format.ts';
import { campusWalk } from './campus-walk.ts';

const box = process.argv.slice(2).filter((a) => !a.startsWith('--')).map(Number),
  [X0, Z0, X1, Z1] = box.length === 4 ? box : [-1000, -1420, 1050, 850],
  STEP = 0.5,
  WRITE = process.argv.includes('--write'),
  EDGES = WRITE || process.argv.includes('--edges'),
  dir = new URL('../public/campus/', import.meta.url),
  walk = campusWalk();
await MeshoptDecoder.ready;

/** Heights of the drawn faces that look up, by leaf and 2 m cell. */
const tris = new Map<string, Map<string, number[][]>>();
function leaf(ix: number, iz: number) {
  const key = `${ix}-${iz}`,
    had = tris.get(key);
  if (had) return had;
  const bins = new Map<string, number[][]>(),
    file = new URL(`0-${key}.bin`, dir);
  tris.set(key, bins);
  if (!existsSync(file)) return bins;
  const b = Uint8Array.from(inflateRawSync(readFileSync(file))),
    base = 4 + new DataView(b.buffer).getUint32(0, true),
    h = (JSON.parse(new TextDecoder().decode(b.subarray(4, base))) as TileHeader).solid,
    [ox, oz] = tileOrigin(0, ix, iz);
  if (!h) return bins;
  const v = new Uint8Array(h.vertexCount * VERTEX_STRIDE),
    wide = h.vertexCount >= 65536,
    raw = new Uint8Array(h.indexCount * (wide ? 4 : 2));
  MeshoptDecoder.decodeVertexBuffer(v, h.vertexCount, VERTEX_STRIDE, b.subarray(base + h.vOff, base + h.vOff + h.vLen));
  MeshoptDecoder.decodeIndexBuffer(raw, h.indexCount, wide ? 4 : 2, b.subarray(base + h.iOff, base + h.iOff + h.iLen));
  const s = new Int16Array(v.buffer),
    idx = wide ? new Uint32Array(raw.buffer) : new Uint16Array(raw.buffer),
    k = posStep(0),
    at = (i: number) => [s[i * 8] * k + ox + LEAF / 2, s[i * 8 + 1] * k, s[i * 8 + 2] * k + oz + LEAF / 2];
  for (let i = 0; i < idx.length; i += 3) {
    const p = at(idx[i]),
      q = at(idx[i + 1]),
      r = at(idx[i + 2]),
      ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2],
      vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2],
      ny = uz * vx - ux * vz,
      L = Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx);
    if (!L || ny / L < 0.7) continue;
    const t = [...p, ...q, ...r];
    for (let a = Math.floor(Math.min(p[0], q[0], r[0]) / 2); a <= Math.floor(Math.max(p[0], q[0], r[0]) / 2); a++)
      for (let d = Math.floor(Math.min(p[2], q[2], r[2]) / 2); d <= Math.floor(Math.max(p[2], q[2], r[2]) / 2); d++) {
        const c = `${a},${d}`;
        (bins.get(c) ?? bins.set(c, []).get(c)!).push(t);
      }
  }
  return bins;
}
function drawn(x: number, z: number, y: number): number | null {
  const l = leaf(Math.floor((x - WORLD.minX) / LEAF), Math.floor((z - WORLD.minZ) / LEAF));
  for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of l.get(`${Math.floor(x / 2)},${Math.floor(z / 2)}`) ?? []) {
    const D = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz),
      u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / D,
      v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / D;
    if (!D || u < 0 || v < 0 || u + v > 1) continue;
    const h = u * ay + v * by + (1 - u - v) * cy;
    if (Math.abs(h - y) < 0.3) return h;
  }
  return null;
}

const world = JSON.parse(readFileSync(new URL('../data/world.json', import.meta.url), 'utf8')) as { areas: { teleport: [number, number] }[] },
  seen = new Set<string>(),
  queue: [number, number, number][] = [],
  falls: { x: number; z: number; y: number; to: number }[] = [],
  key = (x: number, z: number, y: number) => `${Math.round(x / STEP)},${Math.round(z / STEP)},${Math.round(y / 1.2)}`;
for (const a of world.areas) {
  if (!a.teleport) continue;
  const [x, z] = a.teleport,
    g = walk.ground(x, z);
  if (g !== null && x > X0 && x < X1 && z > Z0 && z < Z1) queue.push([x, z, walk.floor(x, z, g + 1) ?? g]);
}
while (queue.length) {
  const [x, z, y] = queue.pop()!;
  for (const [dx, dz] of [[STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP]]) {
    // snapped to the grid, so that the flood ends
    const nx = Math.round((x + dx) / STEP) * STEP,
      nz = Math.round((z + dz) / STEP) * STEP;
    if (nx < X0 || nx > X1 || nz < Z0 || nz > Z1) continue;
    const m = walk.move(x, z, nx, nz, y);
    if (m.unloaded || Math.hypot(m.x - nx, m.z - nz) > 0.05) continue;
    const f = walk.floor(m.x, m.z, m.y);
    if (f === null) continue;
    if (EDGES) {
      // from something built, not from a grass bank
      const g = walk.ground(x, z)!;
      if (y - f > 0.9 && m.y - f > 0.9 && y > g + 0.25 && drawn(x, z, y) !== null) {
        let lo = 0,
          hi = 1;
        for (let i = 0; i < 6; i++) {
          const t = (lo + hi) / 2,
            on = walk.floor(x + (nx - x) * t, z + (nz - z) * t, y);
          if (on !== null && y - on < Walk.STEP) lo = t;
          else hi = t;
        }
        falls.push({ x: x + (nx - x) * lo, z: z + (nz - z) * lo, y, to: f });
      }
    } else if (m.y - f > Walk.STEP && drawn(m.x, m.z, m.y) !== null) falls.push({ x: m.x, z: m.z, y: m.y, to: f });
    const k = key(nx, nz, f);
    if (seen.has(k)) continue;
    seen.add(k);
    queue.push([nx, nz, f]);
  }
}
if (process.argv.includes('--raw')) for (const f of falls) console.log(`raw ${f.x.toFixed(1)} ${f.z.toFixed(1)} ${f.y.toFixed(2)} ${f.to.toFixed(2)}`);

type P = [number, number, number];
const near = (a: P, b: P) => Math.hypot(a[0] - b[0], a[2] - b[2]),
  round = (v: number) => Math.round(v * 100) / 100;
/** Join the edge points into lines, then keep only the corners. */
function lines(): P[][] {
  const left: P[] = [];
  for (const f of falls) {
    const p: P = [f.x, f.y, f.z];
    if (!left.some((q) => near(p, q) < 0.2 && Math.abs(p[1] - q[1]) < 0.4)) left.push(p);
  }
  const out: P[][] = [],
    next = (p: P) => {
      let best = -1,
        d = 0.95;
      left.forEach((q, i) => {
        const e = near(p, q);
        if (e < d && Math.abs(p[1] - q[1]) < 0.7) (best = i), (d = e);
      });
      return best < 0 ? null : left.splice(best, 1)[0];
    };
  while (left.length) {
    const run = [left.pop()!];
    for (let q; (q = next(run[run.length - 1])); ) run.push(q);
    for (let q; (q = next(run[0])); ) run.unshift(q);
    out.push(run);
  }
  const thin = (r: P[]): P[] => {
    const [a, b] = [r[0], r[r.length - 1]],
      L = near(a, b) || 1e-6;
    let far = 0,
      at = 0;
    for (let i = 1; i < r.length - 1; i++) {
      const t = Math.max(0, Math.min(1, ((r[i][0] - a[0]) * (b[0] - a[0]) + (r[i][2] - a[2]) * (b[2] - a[2])) / (L * L))),
        e = Math.max(Math.hypot(r[i][0] - a[0] - (b[0] - a[0]) * t, r[i][2] - a[2] - (b[2] - a[2]) * t), Math.abs(r[i][1] - a[1] - (b[1] - a[1]) * t));
      if (e > far) (far = e), (at = i);
    }
    return far > 0.25 ? [...thin(r.slice(0, at + 1)), ...thin(r.slice(at)).slice(1)] : [a, b];
  };
  return out.filter((r) => r.length > 1 && r.reduce((d, p, i) => d + (i ? near(p, r[i - 1]) : 0), 0) > 0.6).map((r) => thin(r).map((p) => p.map(round) as P));
}
/** Falls within 4 m of each other are one gap. */
const gaps: { n: number; x: number; z: number; y: number; to: number }[] = [];
for (const f of falls) {
  const g = gaps.find((g) => Math.hypot(g.x - f.x, g.z - f.z) < 4 && Math.abs(g.y - f.y) < 1.5);
  if (g) (g.n++, (g.to = Math.min(g.to, f.to)));
  else gaps.push({ ...f, n: 1 });
}
gaps.sort((a, b) => b.n * (b.y - b.to) - a.n * (a.y - a.to));
for (const g of gaps) console.log(`${g.x.toFixed(1)},${g.z.toFixed(1)} from ${g.y.toFixed(2)} to ${g.to.toFixed(2)} (${(g.y - g.to).toFixed(1)} m), ${g.n} spots`);
console.log(`${gaps.length} gaps, ${seen.size} places walked`);
if (WRITE) {
  const file = new URL('../data/guards.json', import.meta.url),
    had = JSON.parse(readFileSync(file, 'utf8')) as P[][],
    add = lines(),
    metres = add.reduce((d, r) => d + r.reduce((e, p, i) => e + (i ? near(p, r[i - 1]) : 0), 0), 0);
  writeFileSync(file, `[\n${[...had, ...add].map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
  console.log(`${add.length} railings added, ${Math.round(metres)} m`);
}
