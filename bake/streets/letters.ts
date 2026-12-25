import { readFileSync } from 'node:fs';
import { ShapeUtils, type Shape } from 'three';
import { FontLoader, type Font } from 'three/examples/jsm/loaders/FontLoader.js';
import type { Surface } from '../builder.ts';
import type { P3 } from '../geom.ts';
import { packSurface, type Mesh } from '../mesh.ts';

/** Flat printed lettering. A plain bold sans, as on the signs in grounds.md section 3; the real typeface is not known. */
const file = new URL('../../node_modules/three/examples/fonts/helvetiker_bold.typeface.json', import.meta.url);
let font: Font | undefined;
const face = () => (font ??= new FontLoader().parse(JSON.parse(readFileSync(file, 'utf8'))));

interface Glyph {
  advance: number;
  pts: [number, number][];
  tris: number[];
}
const cache = new Map<string, Glyph>();
/** One em-square letter: height 1 is a capital's height. */
function glyph(ch: string): Glyph {
  let g = cache.get(ch);
  if (g) return g;
  const f = face(),
    data = f.data as unknown as { glyphs: Record<string, { ha: number }>; resolution: number },
    size = 1.38,
    known = data.glyphs[ch];
  g = { advance: ((known ?? data.glyphs['n']).ha * size) / data.resolution, pts: [], tris: [] };
  if (known && ch !== ' ')
    for (const s of f.generateShapes(ch, size) as Shape[]) {
      const { shape, holes } = s.extractPoints(2),
        ring = ShapeUtils.isClockWise(shape) ? shape.reverse() : shape,
        inner = holes.map((h) => (ShapeUtils.isClockWise(h) ? h : h.reverse())),
        base = g.pts.length;
      for (const p of [ring, ...inner].flat()) g.pts.push([p.x, p.y]);
      for (const t of ShapeUtils.triangulateShape(ring, inner)) g.tris.push(...t.map((i) => base + i));
    }
  cache.set(ch, g);
  return g;
}
export const textWidth = (s: string, height: number) => [...s].reduce((w, c) => w + glyph(c).advance, 0) * height;

/** Letters centred on `at` (middle of the baseline), read along `right`. Shrinks to fit `max`. */
export function letters(m: Mesh, text: string, at: P3, right: P3, height: number, s: Surface, max = Infinity, align: 'centre' | 'left' = 'centre') {
  const h = Math.min(height, (max / textWidth(text, 1)) || height),
    c = packSurface(s),
    n: P3 = [-right[2], 0, right[0]];
  let u = align === 'left' ? 0 : -textWidth(text, h) / 2;
  for (const ch of text) {
    const g = glyph(ch),
      ids = g.pts.map(([x, y]) => m.vert([at[0] + right[0] * (u + x * h), at[1] + y * h, at[2] + right[2] * (u + x * h)], n, c));
    for (let i = 0; i < g.tris.length; i += 3) m.tri(ids[g.tris[i]], ids[g.tris[i + 1]], ids[g.tris[i + 2]]);
    u += g.advance * h;
  }
  return h;
}

/** Break words over lines that fit `max` at this height. */
export function wrap(text: string, height: number, max: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const w of text.split(/\s+/)) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && textWidth(next, height) > max) {
      out.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}
