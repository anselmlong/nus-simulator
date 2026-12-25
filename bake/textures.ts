/** node bake/textures.ts redraws assets/ (needs ffmpeg, about a minute). Run it after changing a tree, leaf or noise pattern. */
import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { impostorAtlas } from './impostors.ts';
import { ATLAS, leafAtlas } from './leaves.ts';
import { DETAIL_SIZE, detailTexture, noiseTexture } from './noise.ts';
import { png } from './raster.ts';

const ASSETS = new URL('../assets/', import.meta.url),
  path = (f: string) => new URL(f, ASSETS).pathname;
/** Lossy colour with lossless alpha, or all lossless for packed data. */
function webp(name: string, w: number, h: number, d: Uint8Array, ch: 3 | 4, q: string) {
  const tmp = path(`${name}.png`);
  writeFileSync(tmp, png(w, h, d, ch));
  const mode = q === 'lossless' ? ['-lossless', '1'] : ['-quality', q];
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', tmp, '-c:v', 'libwebp', ...mode, path(name)]);
  rmSync(tmp);
}
const atlas = leafAtlas(),
  imp = impostorAtlas(atlas);
webp('leaves.webp', ATLAS, ATLAS, atlas, 4, '82');
webp('impostors.webp', imp.size, imp.size, imp.colour, 4, '86');
webp('normals.webp', imp.size / 2, imp.size / 2, imp.normal, 3, '80');
webp('noise.webp', 256, 256, noiseTexture(), 3, 'lossless');
webp('detail.webp', DETAIL_SIZE, DETAIL_SIZE, detailTexture(), 3, 'lossless');
