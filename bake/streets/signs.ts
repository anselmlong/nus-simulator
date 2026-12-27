import { surf, type Builder } from '../builder.ts';
import type { P2, P3 } from '../geom.ts';
import type { Terrain } from '../terrain.ts';
import type { WorldData } from '../world.ts';
import { letters, wrap } from './letters.ts';
import { cuboid, frame, type Frame } from './solids.ts';

/** cde.md colour table for e7-01, nudged to the lit board in e1a-02. */
const cream = surf('render', '#d8d2b8'),
  orange = surf('render', '#d9812f'),
  ink = surf('paint', '#2b2a28'),
  white = surf('paint', '#eeeeea');

/** "AS7 - Shaw Foundation Building" -> AS7 over the full name; "... Theatre (LT 27)" -> LT27. */
export function splitName(name: string): { code: string; sub: string } {
  const code = /[A-Z]{1,4}\s?\d+[A-Z]?/.source;
  let m = name.match(new RegExp(`^(${code})\\s*-\\s*(.+)$`));
  if (m) return { code: m[1].replace(/\s+/g, ''), sub: m[2] };
  m = name.match(new RegExp(`^(.+?)\\s*\\((${code})\\)$`));
  if (m) return { code: m[2].replace(/\s+/g, ''), sub: m[1] };
  return new RegExp(`^${code}$`).test(name) ? { code: name.replace(/\s+/g, ''), sub: '' } : { code: '', sub: name };
}

/** e7-01, e1a-02: a cream board under an orange strip, about 1.2 m wide and 1.45 m high (est. against the car behind it). */
function blade(b: Builder, f: Frame, name: string) {
  const W = 0.6,
    H = 1.45,
    CAP = 0.24,
    D = 0.09;
  cuboid([b.lods[0]], f, [-W + 0.04, W - 0.04], [-0.4, 0.08], [-D + 0.01, D - 0.01], ink);
  cuboid(b.lods.slice(0, 2), f, [-W, W], [0.08, H - CAP], [-D, D], cream, true);
  cuboid(b.lods.slice(0, 2), f, [-W - 0.01, W + 0.01], [H - CAP, H], [-D - 0.01, D + 0.01], orange, true);
  const { code, sub } = splitName(name),
    m = b.lods[0];
  for (const side of [1, -1]) {
    const right: P3 = [f.right[0] * side, 0, f.right[2] * side],
      at = (h: number, out: number) => f.at(0, h, (D + out) * side);
    letters(m, 'NUS', at(H - 0.165, 0.018), right, 0.09, white);
    if (code) letters(m, code, at(0.78, 0.008), right, 0.26, ink, W * 1.8);
    if (!sub) continue;
    const size = code ? 0.055 : 0.11;
    wrap(sub, size, W * 1.8)
      .slice(0, 5)
      .forEach((l, i) => letters(m, l, at((code ? 0.6 : 0.95) - i * size * 1.7, 0.008), right, size, ink, W * 1.8));
  }
}

/** sign-05, read off the photo. Board about 2.2 m high (est.); it stands where the photo was taken. */
function directions(b: Builder, f: Frame) {
  const blue = surf('render', '#1f4a8c'),
    slat = surf('render', '#c9cbc9'),
    m = b.lods[0],
    W = 0.8;
  cuboid(b.lods.slice(0, 2), f, [-W, W], [1.75, 2.2], [-0.06, 0.06], blue);
  cuboid(b.lods.slice(0, 2), f, [-W, W], [1.5, 1.75], [-0.06, 0.06], orange);
  cuboid(b.lods.slice(0, 2), f, [-W, W], [0.35, 1.5], [-0.05, 0.05], slat);
  cuboid([m], f, [-W, -W + 0.08], [-0.3, 0.35], [-0.04, 0.04], slat);
  cuboid([m], f, [W - 0.08, W], [-0.3, 0.35], [-0.04, 0.04], slat);
  letters(m, 'Engineering Drive 2', f.at(-W + 0.08, 1.91, 0.068), f.right, 0.13, white, 1.44, 'left');
  letters(m, 'ENGINEERING', f.at(-W + 0.08, 1.58, 0.068), f.right, 0.09, white, 1.44, 'left');
  ['E1, E1A, E2, EW1', 'LT1, LT2', 'Techno Edge', 'Engineering Drive 1, 3'].forEach((t, i) => {
    letters(m, t, f.at(-W + 0.08, 1.31 - i * 0.28, 0.058), f.right, 0.1, ink, 1.44, 'left');
    cuboid([m], f, [-W, W], [1.22 - i * 0.28, 1.225 - i * 0.28], [0.05, 0.054], ink);
  });
}

/** references/utown-erc-green/ref_03: a blue NUS block with an orange foot against a taller off-white stone one. */
function universityTown(b: Builder, f: Frame) {
  const blue = surf('render', '#2a3f8f'),
    stone = surf('concrete', '#e2dfd6'),
    far = b.lods.slice(0, 3),
    m = b.lods[0];
  cuboid(far, f, [-3.7, -0.9], [0.14, 1.15], [-0.3, 0.14], blue);
  cuboid(far, f, [-3.7, -1.35], [-1, 0.14], [-0.29, 0.13], orange);
  cuboid(far, f, [-1.35, 2.55], [-1, 0.95], [-0.25, 0.32], stone);
  letters(m, 'NUS', f.at(-2.75, 0.68, 0.15), f.right, 0.26, white, 1.3, 'left');
  letters(m, 'National University', f.at(-2.75, 0.5, 0.15), f.right, 0.08, white, 1.35, 'left');
  letters(m, 'of Singapore', f.at(-2.75, 0.36, 0.15), f.right, 0.08, white, 1.35, 'left');
  // The crest as a plain shield; its charges are below what this scale can show.
  const shield: P2[] = [[-3.5, 0.9], [-3.02, 0.9], [-3.02, 0.55], [-3.26, 0.3], [-3.5, 0.55]];
  const [p, q, r, s, t] = shield.map(([u, h]) => f.at(u, h, 0.15));
  b.face([p, q, r, t], f.front, orange, 'near');
  b.face([t, r, s], f.front, orange, 'near');
  letters(m, 'University Town', f.at(0.6, 0.4, 0.33), f.right, 0.24, ink, 3.4);
  b.barrier([[f.at(-3.7, 0, 0)[0], f.at(-3.7, 0, 0)[2]], [f.at(2.55, 0, 0)[0], f.at(2.55, 0, 0)[2]]], f.at(0, -1, 0)[1], f.at(0, 1.2, 0)[1]);
}

export function signs(b: Builder, world: WorldData, t: Terrain, free: (x: number, z: number) => boolean, near: (x: number, z: number) => boolean) {
  for (const s of world.signs ?? []) {
    if (!near(s.x, s.z)) continue;
    // The survey point may lie on a path or a kerb: step aside, back from the road first, by up to 4 m, keeping both ends of the blade clear.
    const rx = Math.cos(s.rot),
      rz = -Math.sin(s.rot),
      clearBlade = (p: P2) => free(p[0], p[1]) && free(p[0] + rx * 0.55, p[1] + rz * 0.55) && free(p[0] - rx * 0.55, p[1] - rz * 0.55);
    const spot = [0, 1, 2, 3, 4]
      .flatMap((r) => (r ? [Math.PI, Math.PI / 2, -Math.PI / 2, 0.75 * Math.PI, -0.75 * Math.PI, 0].map((a): P2 => [s.x + Math.sin(s.rot + a) * r, s.z + Math.cos(s.rot + a) * r]) : [[s.x, s.z] as P2]))
      .find(clearBlade);
    if (!spot) continue;
    const f = frame(spot[0], t.at(spot[0], spot[1]), spot[1], s.rot);
    blade(b, f, s.name);
    const [a, e] = [f.at(-0.6, 0, 0), f.at(0.6, 0, 0)];
    b.barrier([[a[0], a[2]], [e[0], e[2]]], a[1] - 0.4, a[1] + 1.45);
  }
  // Facing the camera of sign-05, bearing 276, from about 5 m in front of it.
  if (near(-695, -265.5)) directions(b, frame(-695, t.at(-695, -265.5), -265.5, (84 * Math.PI) / 180));
  // Guess carried over from the old build: the photo names the Dover Road entrance but not the exact spot.
  if (near(-418, -982)) universityTown(b, frame(-418, t.at(-418, -982), -982, 0.68));
}
