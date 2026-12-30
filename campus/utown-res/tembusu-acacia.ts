import { clean, defineBuilding, offset, surf, type Builder, type P2, type Ring, type Site } from '../../bake/builder.ts';
import { Axes, dishLamp, groundRange, PAL, quad3, totem, Wall } from './kit.ts';

/**
 * Tembusu College, and the Cinnamon wing beside it that NUS College and Acacia College share. DP Architects, 2011.
 *
 * Each tower is two white slabs with a core between them. Counts and positions are read off docs/sources/utown-res.md:
 * nineteen storeys of rooms over a tall open base, a third of each long face in single windows, two thirds in wide
 * ones laid like bricks, a white slot between the two.
 */
const STOREY = 3.05,
  ROWS = 19,
  /** Above the forecourt: soffit of the open base, top of the mesh screens, first floor of rooms. */
  SOFFIT = 4.4,
  MESH = 7.5,
  ROOM = 9.3,
  RECESS = surf('render', '#b4b8b9');

interface Tower {
  id: string;
  sw: P2;
  se: P2;
  /** Forecourt level. */
  y: number;
  /** The core fills the gap between the slabs over this run. */
  core: [number, number];
  /** Rows from the top that carry short balconies at the road end instead of full-length ledges, for the faces that have them. */
  balconies: 'S' | 'N';
}
const TEMBUSU: Tower = { id: 'w124230878', sw: [-314.7, -1048.3], se: [-275.1, -1066.7], y: 16.3, core: [10.5, 21], balconies: 'N' };
const CINNAMON: Tower = { id: 'w124542228', sw: [-341.1, -1102.3], se: [-299.5, -1120.5], y: 17.5, core: [14, 21], balconies: 'S' };

/** A room window: teal casements in a white tray that grows out of the wall, a deep head, and one raked cheek on the right. */
function box(f: Wall, b: Builder, x: number, w: number, y: number) {
  const y0 = y + 0.72,
    y1 = y + 2.42;
  f.quad(x, x + w, y0, y1, 0.02, PAL.courtGlass, 'far');
  f.shelf(x - 0.1, x + w + 0.12, y1, y1 + 0.1, 0, 0.62, PAL.whiteShade, 'mid');
  f.shelf(x - 0.1, x + w + 0.05, y0 - 0.12, y0, 0, 0.45, PAL.captWhite, 'mid');
  f.box(x - 0.1, x, y0, y1, 0, 0.5, PAL.captWhite, 'near');
  const p = (u: number, yy: number, o: number) => f.at(u, yy, o);
  quad3(b, [p(x + w - 0.42, y0, 0.03), p(x + w + 0.05, y0, 0.45), p(x + w + 0.12, y1, 0.62), p(x + w, y1, 0.03)], null, PAL.captWhite, 'mid');
  const n = w > 2 ? 4 : 2;
  for (let i = 1; i < n; i++) f.quad(x + (w * i) / n - 0.035, x + (w * i) / n + 0.035, y0, y1, 0.04, PAL.captFrame, 'near');
  f.quad(x, x + w, y0 + 0.5, y0 + 0.56, 0.04, PAL.captFrame, 'near');
}

/** A pair of thin dark ledges that runs round one storey. */
function ledges(f: Wall, x0: number, x1: number, y: number) {
  for (const k of [y - 0.05, y + STOREY - 0.05]) f.box(x0, x1, k, k + 0.22, 0, 0.95, PAL.ledge, 'far');
}

/** Short balconies, by row from the top: the part of the wide-window run they cover, towards the road end (1872624377). */
const BALCONIES: Record<number, readonly [number, number]> = { 3: [0.55, 1], 8: [0.42, 0.98], 13: [0.34, 0.84], 18: [0.6, 1] };

/** One long face, `x` from the viewer's left. `singles` says at which end the third with single windows lies. */
function longFace(f: Wall, b: Builder, y0: number, singles: 'left' | 'right', short: boolean) {
  const L = f.L,
    third = L * 0.315,
    s0 = singles === 'left' ? 0 : L - third,
    w0 = singles === 'left' ? third + 1.9 : 0,
    W = L - third - 1.9;
  for (let r = 1; r <= ROWS; r++) {
    const y = y0 + (ROWS - r) * STOREY;
    for (let i = 0; i < 5; i++) box(f, b, s0 + 0.75 + i * ((third - 1) / 5), 1.62, y);
    if (r === 9) ledges(f, s0, s0 + third, y);
    // Wide windows shift half a bay on every other storey; the bay cut by the slot or the corner becomes a single
    const bay = W / 5.5,
      ledged = !short && (r === 5 || r === 13),
      span = short ? BALCONIES[r] : undefined,
      balcony = !!span,
      // The road end is the far end from the singles
      road = singles === 'left' ? [W * (span?.[0] ?? 0), W * (span?.[1] ?? 0)] : [W * (1 - (span?.[1] ?? 0)), W * (1 - (span?.[0] ?? 0))];
    if (ledged) ledges(f, w0, w0 + W, y);
    for (let i = 0; i < 6; i++) {
      const x = 0.7 + (i - (r % 2 ? 0 : 0.5)) * bay,
        l = Math.max(x, 0.5),
        w = Math.min(x + 3.1, W - 0.3) - l;
      if (w < 1) continue;
      const open = (ledged && (i === 2 || i === 3)) || (balcony && l > road[0] - 1 && l + w < road[1] + 1);
      if (open) {
        // Pale recess behind the ledges
        f.quad(w0 + l - 0.4, w0 + l + w + 0.4, y + 0.3, y + 2.8, 0.03, RECESS, 'far');
        f.window(w0 + l + 0.3, w0 + l + w - 0.3, y + 0.5, y + 2.4, 0.08, PAL.courtGlass, PAL.captFrame, 3);
      }
      else if (ledged) f.window(w0 + l, w0 + l + w, y + 0.7, y + 2.5, 0.03, PAL.courtGlass, PAL.captFrame, 4, 0.3);
      else box(f, b, w0 + l, w, y);
    }
    if (balcony) {
      f.box(w0 + road[0], w0 + road[1], y - 0.1, y + 0.45, 0, 1.5, PAL.captWhite, 'far');
      f.box(w0 + road[0], w0 + road[1], y + STOREY - 0.25, y + STOREY - 0.05, 0, 1.5, PAL.ledge, 'far');
      f.quad(w0 + road[0], w0 + road[1], y + 0.45, y + 1.15, 1.44, PAL.balustrade, 'mid');
      f.box(w0 + road[0], w0 + road[1], y + 1.15, y + 1.2, 1.42, 1.48, PAL.postGrey, 'mid');
      for (let x = road[0]; x < road[1] + 0.1; x += (road[1] - road[0]) / 5) f.box(w0 + x - 0.025, w0 + x + 0.025, y + 0.45, y + 1.15, 1.45, 1.49, PAL.postGrey, 'near');
      for (let x = road[0] + 0.5; x < road[1]; x += 0.9) {
        const q = f.at(w0 + x, y + 0.2, 1);
        b.shrubs.push(q[0], q[1], q[2], 0.5);
      }
    }
  }
}

/** The open base: white piers, dark mesh screens over a covered walk that runs the length of the slab. */
function base(f: Wall, y: number, from: number, to: number) {
  const n = Math.round((to - from) / 4.9),
    p = (to - from) / n;
  for (let i = 0; i <= n; i++) f.box(from + i * p - (i ? 0.55 : 0), from + i * p + (i < n ? 0.55 : 0), y - 3, y + SOFFIT, -0.6, 0, PAL.captWhite, 'always', true);
  for (let i = 0; i < n; i++) {
    f.quad(from + i * p + 0.55, from + (i + 1) * p - 0.55, y + SOFFIT + 0.05, y + MESH - 0.1, 0.02, PAL.mesh, 'far');
    for (const k of [0.29, 0.43, 0.57, 0.71]) f.quad(from + (i + k) * p - 0.04, from + (i + k) * p + 0.04, y + SOFFIT + 0.05, y + MESH - 0.1, 0.04, PAL.lampGrey, 'near');
  }
}

function tower(b: Builder, site: Site, t: Tower) {
  const poly = clean(site.def(t.id).poly),
    a = new Axes(t.sw, t.se),
    L = a.L,
    D = Math.max(...poly.map((p) => a.uv(p)[1])),
    low = groundRange(site, poly).min - 1.5,
    rooms = t.y + ROOM,
    roof = rooms + ROWS * STOREY,
    crown = roof + 3.6,
    // South slab, core, north slab
    cut = [10.9, D - 10.9],
    third = L * 0.315;
  const slot = (v: number, k: number): P2[] => [[third, v], [third, v + 1.6 * k], [third + 1.9, v + 1.6 * k], [third + 1.9, v]];
  b.prism(a.ring([[0, 0], ...slot(0, 1), [L, 0], [L, cut[0]], [0, cut[0]]]), t.y + SOFFIT, roof, PAL.captWhite, { top: PAL.deckRoof, bottom: PAL.captWhite });
  b.prism(a.ring([[0, cut[1]], [L, cut[1]], [L, D], ...slot(D, -1).reverse(), [0, D]]), t.y + SOFFIT, roof, PAL.captWhite, { top: PAL.deckRoof, bottom: PAL.captWhite });
  b.prism(a.rect(...t.core, cut[0], cut[1]), low, roof - 1.6, PAL.captWhite, { top: PAL.deckRoof });
  // Dark louvred crown, set back from the core side
  for (const r of [a.rect(0, L, 0, cut[0] - 1.9), a.rect(0, L, cut[1] + 1.9, D)]) {
    b.prism(r, roof, crown, PAL.crown, { holes: [offset(r, -0.35)], top: PAL.crown, reach: 'always' });
    b.prism(offset(r, -0.35), roof, roof + 0.6, PAL.deckRoof, { reach: 'far', occlude: false });
  }
  for (const [u, v, w, d] of [[0.1, 0.35, 5, 4], [0.45, 0.3, 7, 3], [0.62, 0.45, 5, 4]] as const) b.prism(a.rect(L * u, L * u + w, 10.9 * v, 10.9 * v + d), roof + 0.6, roof + 2.6, PAL.whiteShade, { reach: 'far', occlude: false });
  const red = a.rect(1, 7.5, cut[1] + 2.8, D - 1);
  b.prism(red, roof + 0.6, roof + 1.5, PAL.plantRed, { reach: 'far', occlude: false });

  const S = new Wall(b, a.at(0, 0), a.at(L, 0)),
    N = new Wall(b, a.at(L, D), a.at(0, D)),
    W = new Wall(b, a.at(0, D), a.at(0, 0)),
    E = new Wall(b, a.at(L, 0), a.at(L, D));
  longFace(S, b, rooms, 'left', t.balconies === 'S');
  longFace(N, b, rooms, 'right', t.balconies === 'N');
  base(S, t.y, 0, L);
  base(N, t.y, 0, L);
  // A common room looks out over the court from the last bay (DP Architects photo)
  if (t.balconies === 'S') N.window(L - 8.6, L - 0.7, t.y + SOFFIT + 0.4, t.y + MESH - 0.2, 0.06, PAL.courtGlass, PAL.captFrame, 6, 0.6);

  // Gable ends. Court side: a column of open landings and, towards the core, white wedges with a window in the hidden flank
  const wedge = (f: Wall, x0: number, x1: number, y: number, flank: 'left' | 'right') => {
    const near = flank === 'left' ? x0 : x1,
      far = flank === 'left' ? x1 : x0,
      p = (x: number, o: number): P2 => {
        const q = f.at(x, 0, o);
        return [q[0], q[2]];
      };
    b.prism(clean([p(far, 0), p(near, 0), p(near, 0.95), p(far, 0.3)]), y + 0.6, y + 2.55, PAL.captWhite, { reach: 'far', bottom: PAL.captWhite, collide: false, occlude: false });
    // The underside slopes back to the wall
    quad3(b, [f.at(far, y + 0.6, 0.3), f.at(near, y + 0.6, 0.95), f.at(near, y + 0.05, 0.02), f.at(far, y + 0.05, 0.02)], null, PAL.whiteShade, 'far');
    const o = near + (flank === 'left' ? -0.02 : 0.02);
    quad3(b, [f.at(o, y + 0.75, 0.08), f.at(o, y + 0.75, 0.88), f.at(o, y + 2.4, 0.88), f.at(o, y + 2.4, 0.08)], null, PAL.courtGlass, 'mid');
  };
  for (let k = 0; k < ROWS; k++) {
    const y = rooms + k * STOREY;
    for (const [f, slab, flank] of [[W, 0, 'right'], [W, cut[1], 'left'], [E, 0, 'right'], [E, cut[1], 'left']] as const) {
      const at = (x: number) => (flank === 'right' ? slab + x : slab + 10.9 - x);
      const [w0, w1] = [at(7.1), at(9.4)];
      wedge(f, Math.min(w0, w1), Math.max(w0, w1), y, flank);
      const [c0, c1] = f === W ? [at(5), at(6.7)] : [at(3), at(4.8)],
        x0 = Math.min(c0, c1),
        x1 = Math.max(c0, c1);
      if (f === W) {
        f.quad(x0, x1, y + 0.1, y + 2.6, 0.02, PAL.voidDark, 'far');
        f.box(x0, x1, y + 1.1, y + 1.16, 0.02, 0.06, PAL.lampGrey, 'near');
        f.quad(x0, x0 + 0.35, y + 0.1, y + 2.6, 0.03, PAL.whiteShade, 'near');
      } else {
        f.box(x0 - 0.1, x1 + 0.1, y + 0.7, y + 2.5, 0, 0.12, PAL.captWhite, 'mid');
        f.window(x0, x1, y + 0.8, y + 2.4, 0.14, PAL.courtGlass, PAL.captFrame, 2, 0.3);
      }
      if (k === ROWS - 9) {
        const [l0, l1] = [at(-0.9), at(5.8)];
        ledges(f, Math.min(l0, l1), Math.max(l0, l1), y);
      }
    }
    // Landings between the slabs, open to the sky at both ends
    for (const [u, dir] of [[t.core[0], -1], [t.core[1], 1]] as const) {
      b.prism(a.rect(dir < 0 ? u - 2 : u, dir < 0 ? u : u + 2, cut[0], cut[1]), y - 0.35, y, PAL.captWhite, { bottom: PAL.captWhite, reach: 'far', occlude: false, collide: false });
      const f = dir < 0 ? new Wall(b, a.at(u, cut[1]), a.at(u, cut[0])) : new Wall(b, a.at(u, cut[0]), a.at(u, cut[1]));
      f.quad(0.4, f.L - 0.4, y + 0.2, y + 2.3, 0.02, PAL.voidDark, 'far');
      f.box(0, f.L, y, y + 1.05, 1.9, 2, PAL.captWhite, 'mid');
    }
    // The slabs' inner flanks: a wide window and two slits a storey
    for (const [f, x] of [
      [new Wall(b, a.at(t.core[0], cut[0]), a.at(0, cut[0])), 2.5],
      [new Wall(b, a.at(0, cut[1]), a.at(t.core[0], cut[1])), t.core[0] - 7],
      [new Wall(b, a.at(L, cut[0]), a.at(t.core[1], cut[0])), 9],
      [new Wall(b, a.at(t.core[1], cut[1]), a.at(L, cut[1])), 5],
    ] as const) {
      f.window(x + 1.2, x + 3.2, y + 0.9, y + 2.2, 0.03, PAL.courtGlass, PAL.captFrame, 2, 0.3, 'mid');
      for (const d of [-0.9, 0.1]) f.quad(x + d, x + d + 0.5, y + 1.7, y + 2.2, 0.03, PAL.courtGlass, 'mid');
    }
  }

  // Base: the walk is open along both faces and through both ends; stone-lined walls stand behind it
  // The court end stands on columns over the lower ground
  const hollow = 8;
  for (const [v0, v1] of [[5, cut[0] + (t.balconies === 'N' ? 0 : 2)], [cut[1] - (t.balconies === 'N' ? 0 : 2), D - 5]] as const) {
    b.prism(a.rect(hollow, L - 0.6, v0, v1), low, t.y + SOFFIT, PAL.stoneWall, {});
    b.prism(a.rect(3, hollow, v0, v1), t.y, t.y + SOFFIT, PAL.stoneWall, {});
  }
  for (const w of [new Wall(b, a.at(hollow, 5), a.at(L - 0.9, 5)), new Wall(b, a.at(L - 0.9, D - 5), a.at(hollow, D - 5))]) {
    for (const y of [1.1, 2.2, 3.3]) w.quad(0, w.L, t.y + y, t.y + y + 0.03, 0.02, PAL.stoneJoint, 'near');
    for (let x = 2.4; x < w.L; x += 2.4) w.quad(x, x + 0.03, t.y, t.y + SOFFIT, 0.02, PAL.stoneJoint, 'near');
  }
  for (const [v0, v1] of [[0, 1.4], [5, t.balconies === 'N' ? cut[0] : D - 5], [cut[1], D - 5], [D - 1.4, D]]) b.prism(a.rect(L - 0.9, L, v0, v1), low, t.y + SOFFIT, PAL.captWhite, {});
  for (const v of [0, 5, cut[0] - 1, cut[1], D - 5.8, D - 0.8]) b.prism(a.rect(0, 0.8, v, v + 0.8), low, t.y + SOFFIT, PAL.captWhite, {});
  b.prism(a.rect(hollow, L, 0, D), low, t.y, PAL.concrete, { top: PAL.paver });
  b.prism(a.rect(0, hollow, 0, D), t.y - 0.7, t.y, PAL.captWhite, { top: PAL.paver, bottom: PAL.captWhite });
  if (t.balconies === 'N') for (const x of [1.4, D - 5]) E.quad(x, x + 3.6, t.y + SOFFIT + 0.05, t.y + MESH - 0.1, 0.02, PAL.mesh, 'far');
  else {
    // Cinnamon's road end is closed: a tall window and a service door (1872624601)
    b.prism(a.rect(L - 0.9, L, 0, D), low, t.y + SOFFIT, PAL.captWhite, {});
    slit(E, cut[1] + 1.6, 1.3, t.y + 3.4, t.y + 6.6, 1);
    E.box(cut[1] + 2.2, cut[1] + 3.2, t.y - 0.4, t.y + 1.8, 0.01, 0.05, PAL.whiteShade);
  }
  for (const x of [cut[1] + 2.2, cut[1] + 6.2]) W.quad(x, x + 3.6, t.y + SOFFIT + 0.05, t.y + MESH - 0.7, 0.02, PAL.mesh, 'far');
  // Road end between the slabs: a white block with a planted terrace on top (1872624601)
  b.prism(a.rect(L - 9, L - 1.2, cut[0], cut[1]), low, t.y + ROOM - 0.4, PAL.captWhite, { top: PAL.paver });
  b.planting(a.rect(L - 8.4, L - 1.6, cut[0] + 0.3, cut[1] - 0.3), { size: 1.1, density: 1.4, y: t.y + ROOM - 0.4 });
  b.railing([a.at(L - 1.3, cut[0]), a.at(L - 1.3, cut[1])], t.y + ROOM - 0.4, 1.05, PAL.lampGrey);
  if (t.balconies === 'S') E.window(12.4, 14, t.y + 6, t.y + 6.7, -1.17, PAL.courtGlass, PAL.captFrame, 2, 0.02, 'mid');
  else {
    // Tembusu's service bay: dark opening, roller shutter, a deep band of dark slats over it and a trellis at the left edge (1872624217)
    const [x0, x1] = [cut[0] + 0.1, cut[1] - 0.1];
    E.quad(x0, x1, t.y - 0.5, t.y + 2.5, -1.12, PAL.voidDark, 'far');
    E.quad(x0, x1, t.y + 2.5, t.y + 5.2, -1.1, PAL.greyShutter, 'far');
    E.quad(x0, x1, t.y + 5.2, t.y + 8.5, -1.12, PAL.voidDark, 'far');
    for (let y = t.y + 5.2; y < t.y + 8.5; y += 0.27) E.box(x0, x1, y, y + 0.13, -0.95, -0.85, PAL.ledge, 'mid');
    for (let y = t.y - 0.3; y < t.y + 5.2; y += 0.27) E.box(x0, x0 + 0.7, y, y + 0.08, -0.95, -0.85, PAL.ledge, 'mid');
    for (const x of [x0, x0 + 0.62]) E.box(x, x + 0.08, t.y - 0.5, t.y + 5.2, -0.96, -0.84, PAL.ledge, 'far');
  }
  // Court end: a double-height common room over the walk, and a terrace beside it (nussu.net photo)
  W.window(1.6, 8.6, t.y + SOFFIT + 0.5, t.y + SOFFIT + 3.4, 0.05, PAL.courtGlass, PAL.captFrame, 6, 0.4);
  W.quad(cut[1] + 2.4, cut[1] + 9.6, t.y + MESH - 0.4, t.y + ROOM + 0.4, 0.03, PAL.voidDark, 'far');
  W.box(cut[1] + 2.4, cut[1] + 9.6, t.y + MESH - 0.5, t.y + MESH - 0.4, 0, 0.3, PAL.captWhite);
  for (let i = 0; i < 24; i++) W.box(cut[1] + 2.45 + i * 0.3, cut[1] + 2.49 + i * 0.3, t.y + MESH - 0.4, t.y + MESH + 0.6, 0.1, 0.14, PAL.whiteShade, 'near');
}

/** White fixed louvres between piers. */
function louvres(f: Wall, x0: number, x1: number, y0: number, y1: number, s = PAL.louvreWhite) {
  f.quad(x0, x1, y0, y1, 0.02, s, 'far');
  for (let y = y0 + 0.1; y < y1; y += 0.28) f.shelf(x0, x1, y, y + 0.05, 0.02, 0.14, PAL.captWhite, 'near');
}
/** A tall teal slot in one, two or three lights. */
const slit = (f: Wall, x: number, w: number, y0: number, y1: number, lights = 3) => {
  f.quad(x, x + w, y0, y1, 0.03, PAL.courtGlass, 'far');
  for (let i = 0; i <= lights; i++) f.quad(x, x + w, y0 + ((y1 - y0) * i) / lights - 0.04, y0 + ((y1 - y0) * i) / lights + 0.04, 0.05, PAL.captFrame, 'near');
  for (const k of w > 1.1 ? [0, 0.62, 1] : [0, 1]) f.quad(x + w * k - 0.035, x + w * k + 0.035, y0, y1, 0.05, PAL.captFrame, 'near');
};

/** Walls of a surveyed ring, each from the viewer's left; `faces[i]` starts at ring corner i of the anticlockwise ring as drawn. */
const wall = (b: Builder, l: P2, r: P2) => new Wall(b, l, r);

/** The upper storey of Tembusu's hall and lobe: white piers, louvre panels and teal slots under a thin fascia. `y` is 4 m below it. */
function louvredStorey(f: Wall, y: number, plain: boolean, lower: boolean) {
  const n = Math.round(f.L / 3.7),
    p = f.L / n;
  for (let i = 0; i < n; i++) {
    const x = i * p;
    f.box(x, x + 0.5, y + 4, y + 7.4, 0, 0.55, PAL.captWhite, 'far');
    if (plain) {
      louvres(f, x + p - 0.8, x + p - 0.1, y + 4.1, y + 7.2, PAL.louvreGrey);
      if (i % 3) louvres(f, x + p - 0.8, x + p - 0.1, y + 0.4, y + 3, PAL.louvreGrey);
    } else if (i % 3 === 1) slit(f, x + 1.1, 1.5, y + 4.1, y + 7.2, 1);
    else {
      louvres(f, x + 0.6, x + p - 0.9, y + 4.2, y + 7.2);
      slit(f, x + p - 0.75, 0.6, y + 4.1, y + 7.2, 1);
    }
    if (!lower) continue;
    if (i % 2) f.window(x + 0.9, x + 2.6, y + 0.4, y + 2.6, 0.03, PAL.courtGlass, PAL.captFrame, 2);
    else f.quad(x + 1, x + 2.2, y + 0.9, y + 2.6, 0.03, PAL.voidDark, 'far');
  }
  f.box(f.L - 0.5, f.L, y + 4, y + 7.4, 0, 0.55, PAL.captWhite, 'far');
  f.box(0, f.L, y + 7.4, y + 7.75, 0, 0.55, PAL.captWhite, 'far');
}

/** Tembusu's hall: louvre panels and teal windows between white piers, a tall blank parapet, a thin canopy round the drop-off. */
function tembusuHall(b: Builder, site: Site) {
  const poly = clean(site.def('w124230875').poly),
    [N, E, S, W]: P2[] = [[-284.8, -1058.6], [-264.4, -1041.7], [-282.7, -1020.1], [-302.6, -1036.5]],
    low = groundRange(site, poly).min - 1.5,
    y = 16.3,
    top = y + 10.2;
  b.prism([N, E, S, W], low, top - 0.9, PAL.captWhite);
  b.roof([N, E, S, W], top - 0.9, 0.9, PAL.podiumRoof, PAL.captWhite);
  louvredStorey(wall(b, E, N), y, false, false);
  louvredStorey(wall(b, S, E), y, true, false);
  louvredStorey(wall(b, W, S), y, false, true);
  louvredStorey(wall(b, N, W), y, false, true);
  // Drop-off side: glass doors and stone lining under the canopy, tall louvred slots
  const f = wall(b, E, N);
  f.quad(0.4, f.L - 0.4, y, y + 3.2, 0.02, PAL.whiteShade, 'far');
  f.window(9.4, 16.6, y, y + 3, 0.05, PAL.courtGlass, PAL.captFrame, 5, 0.75);
  for (const x of [2.6, 5.4, 19, 21.4]) slit(f, x, 0.9, y + 0.1, y + 3, 1);
  const u: P2 = [(N[0] - E[0]) / f.L, (N[1] - E[1]) / f.L],
    out: P2 = [-u[1], u[0]],
    k = out[0] * (N[0] - S[0]) + out[1] * (N[1] - S[1]) > 0 ? 1 : -1,
    p = (along: number, o: number): P2 => [E[0] + u[0] * along + out[0] * k * o, E[1] + u[1] * along + out[1] * k * o];
  canopy(b, site, clean([p(-3.6, -14), p(-3.6, 3.6), p(f.L + 3, 3.6), p(f.L + 3, 0), p(0, 0), p(0, -14)]), y + 3.5, [p(-3.1, -13), p(-3.1, -8.5), p(-3.1, -4), p(-3.1, 0), ...[3, 7.4, 11.8, 16.2, 20.6, 25].map((q) => p(q, 3.1))]);
}

/** Thin grey canopy on dark grey posts. */
function canopy(b: Builder, site: Site, ring: Ring, y: number, posts: readonly P2[], r = 0.14) {
  b.prism(ring, y, y + 0.14, PAL.canopyGrey, { top: PAL.podiumRoof, bottom: PAL.canopySoffit, reach: 'always', collide: false });
  for (const [x, z] of posts) b.column(x, z, r, site.ground(x, z) - 0.4, y, PAL.postGrey, 'far');
}

/** The dining hall both colleges eat in: service bays, framed windows and a dark slatted screen towards the road. */
function dining(b: Builder, site: Site) {
  const poly = clean(site.def('w124236990').poly),
    low = groundRange(site, poly).min - 1.5,
    roof = 20.2;
  b.prism(poly, low, roof, PAL.captWhite, { top: PAL.podiumRoof });
  const f = wall(b, [-287.4, -1092.2], [-298.4, -1118.1]),
    g = 16;
  // Slatted screen above the wall
  const slat = (x0: number, x1: number, y0: number, y1: number, out: number) => {
    for (let y = y0; y < y1 - 0.05; y += 0.24) f.box(x0, x1, y, y + 0.13, out, out + 0.06, PAL.slatGrey, 'far');
    for (let x = x0; x <= x1; x += 2.4) f.box(x, x + 0.08, y0, y1, out - 0.1, out, PAL.captFrame, 'mid');
  };
  slat(11.4, f.L - 1.5, roof - 0.1, roof + 2.6, -0.05);
  // Loading bays wrapped in the same slats, with a red riser between them
  slat(0.2, 11.2, roof - 0.4, roof + 2.6, 0.55);
  slat(0.2, 1, g, roof - 0.4, 0.55);
  slat(10.2, 11.2, g, roof - 0.4, 0.55);
  f.quad(1, 6, g, roof - 0.4, 0.03, PAL.greyShutter, 'far');
  f.quad(1.2, 5.8, g, g + 1.9, 0.05, PAL.voidDark);
  f.quad(7.6, 10.1, g, roof - 0.6, 0.03, PAL.voidDark, 'far');
  for (const x of [6.4, 6.8]) f.box(x, x + 0.16, g + 0.8, g + 3.4, 0.05, 0.22, PAL.riserRed);
  for (const x of [12.4, 13.9, 15.4, 16.8, 19.2, 20.4, 21.6]) {
    f.box(x - 0.18, x + 1.08, g + 0.75, g + 2.95, 0, 0.12, PAL.captWhite, 'far');
    f.window(x, x + 0.9, g + 0.95, g + 2.8, 0.14, PAL.courtGlass, PAL.captFrame, 1, 0.68);
  }
  f.box(23.4, 24.4, g + 0.4, g + 2.5, 0.01, 0.05, PAL.whiteShade);
  louvres(f, 24.8, 25.6, g + 0.4, g + 2.5, PAL.louvreGrey);
  slat(26.2, f.L, g, roof - 0.4, 0.3);
  const path = [f.at(11.5, 0, 1.7), f.at(26, 0, 1.7)].map((p): P2 => [p[0], p[2]]);
  b.railing(path, site.ground(...path[0]), 1, PAL.lampGrey);
  // Roof garden seen from the rooms above
  b.planting(clean([[-291, -1095], [-304, -1089.4], [-309.6, -1102], [-297.6, -1107.4]]), { size: 1.1, density: 0.8, y: roof });
  b.prism(clean([[-309, -1088.4], [-322, -1082.6], [-327.4, -1096], [-314.6, -1101.6]]), roof, roof + 0.9, PAL.captFrame, { reach: 'far', occlude: false });
  // Glazed court side under the link canopy
  const w = wall(b, [-333.7, -1102.4], [-326.2, -1078.7]);
  w.window(1, w.L - 1, 16.9, 19.8, 0.04, PAL.courtGlass, PAL.captFrame, 14, 0.72);
}

/** A learning lobe or office block: white walls cut by staggered teal slots, under a lawn roof with a white rim. */
function lobe(b: Builder, site: Site, id: string, top: number, floor: number) {
  const poly = clean(site.def(id).poly),
    low = groundRange(site, poly).min - 1.5;
  b.prism(poly, low, top - 0.8, PAL.captWhite);
  b.roof(poly, top - 0.8, 0.8, PAL.hedgeLawn, PAL.captWhite);
  const area = poly.reduce((s, p, i) => s + p[0] * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * p[1], 0);
  // [position, width, foot, head] of one 10.6 m run, foot and head as shares of the height
  const run = [[0.9, 1.6, 0, 1], [3.6, 0.6, 0, 1], [5.3, 1.1, 0, 1], [7.5, 0.6, 0.12, 1], [9, 1.2, 0, 1]] as const,
    h = top - 1.4 - floor;
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length],
      f = area > 0 ? wall(b, q, p) : wall(b, p, q);
    if (f.L < 8) return;
    const n = Math.round(f.L / 10.6),
      k = f.L / (n * 10.6);
    for (let j = 0; j < n; j++)
      for (const [x, w, a0, a1] of run) {
        const x0 = (j * 10.6 + x) * k;
        slit(f, x0, w, floor + 0.3 + h * a0, floor + h * a1, a0 ? 2 : 4);
      }
  });
}

/** Tembusu's west lobe: the hall's louvred storey over a plain one, and a lawn on the roof. */
function westLobe(b: Builder, site: Site) {
  const poly = clean(site.def('w124411297').poly),
    [NW, NE, SE, SW]: P2[] = [[-336.2, -1047.7], [-313.9, -1047.8], [-313.7, -1027.5], [-336.1, -1027.4]],
    top = 21.8;
  b.prism([NW, NE, SE, SW], groundRange(site, poly).min - 1.5, top - 0.8, PAL.captWhite);
  b.roof([NW, NE, SE, SW], top - 0.8, 0.8, PAL.hedgeLawn, PAL.captWhite);
  for (const [l, r] of [[SW, SE], [SE, NE], [NE, NW], [NW, SW]] as const) louvredStorey(wall(b, l, r), 13.1, false, true);
}

/** Covered path from the green to the hall: a flat grey roof on pairs of raking posts (Flickr, mark meng). */
function southWalk(b: Builder, site: Site) {
  const path: P2[] = [[-318, -996], [-313.4, -1006], [-309, -1022], [-305.4, -1037], [-302.4, -1050]];
  const side = (k: number): P2[] =>
    path.map((p, i) => {
      const a = path[Math.max(0, i - 1)],
        c = path[Math.min(path.length - 1, i + 1)],
        l = Math.hypot(c[0] - a[0], c[1] - a[1]);
      return [p[0] - ((c[1] - a[1]) / l) * k, p[1] + ((c[0] - a[0]) / l) * k];
    });
  for (let i = 0; i + 1 < path.length; i++) {
    const [l, r] = [side(1.7), side(-1.7)],
      y = Math.max(...[path[i], path[i + 1]].map((p) => site.ground(...p))) + 2.9;
    b.prism(clean([l[i], l[i + 1], r[i + 1], r[i]]), y, y + 0.18, PAL.canopyGrey, { bottom: PAL.canopySoffit, reach: 'far', collide: false });
    for (const k of [0.15, 0.65]) {
      const x = path[i][0] + (path[i + 1][0] - path[i][0]) * k,
        z = path[i][1] + (path[i + 1][1] - path[i][1]) * k;
      for (const s of [side(1.2), side(-1.2)]) {
        const q: P2 = [s[i][0] + (s[i + 1][0] - s[i][0]) * k, s[i][1] + (s[i + 1][1] - s[i][1]) * k];
        b.column(q[0], q[1], 0.1, site.ground(x, z) - 0.4, y, PAL.lampGrey, 'mid');
      }
    }
  }
}

/** Chua Thian Poh Hall: mesh screens over tall doors to the court, dark louvred strips to the road, a flat metal roof. */
function chuaThianPoh(b: Builder, site: Site) {
  const poly = clean(site.def('w124543532').poly),
    low = groundRange(site, poly).min - 1.5,
    [NW, NE, SE, SW]: P2[] = [[-362.3, -1171.6], [-333, -1175.7], [-329.1, -1148.2], [-358.3, -1144]],
    y = 17.8,
    top = y + 10.4;
  b.prism([NW, NE, SE, SW], low, top - 0.7, PAL.captWhite);
  b.roof([NW, NE, SE, SW], top - 0.7, 0.7, PAL.podiumRoof, PAL.captWhite);
  const E = wall(b, SE, NE),
    S = wall(b, SW, SE),
    N = wall(b, NE, NW),
    W = wall(b, NW, SW);
  for (const [x, w] of [[3, 1.3], [5.1, 1.2], [7, 1.2], [10.3, 1.2], [13.7, 1], [17.3, 1.3], [19.8, 0.9], [22, 0.9]]) louvres(E, x, x + w, y + 4.6, y + 8, x < 9 ? PAL.mesh : PAL.louvreDark);
  for (const [x, w, h] of [[9.8, 1.2, 2], [13.3, 1.1, 2], [19, 1.1, 2], [22, 1, 2], [25.2, 1.2, 1]]) E.window(x, x + w, y + h, y + 3.2, 0.03, PAL.voidDark, PAL.captFrame, 1, 0.02);
  // Dark glazed way in under the canopy, red notices beside it (1872624633)
  E.window(3, 5.8, y - 0.6, y + 2.6, 0.04, PAL.voidDark, PAL.captFrame, 3, 0.75);
  for (const x of [2.1, 6.4]) E.quad(x, x + 0.45, y + 0.9, y + 1.6, 0.05, PAL.riserRed, 'mid');
  E.window(17.3, 18.5, y + 0.4, y + 3.2, 0.03, PAL.courtGlass, PAL.captFrame, 2, 0.75);
  // Court side (DP Architects photo): recessed mesh panels between piers, tall teal doors below
  for (let i = 0; i < 8; i++) {
    const x = 0.7 + i * 3.6;
    S.box(x - 0.7, x, y - 1.2, y + 8, 0, 0.5, PAL.captWhite, 'far', true);
    S.quad(x + 0.3, x + 2.4, y + 3.4, y + 7.6, 0.03, PAL.mesh, 'far');
    S.window(x + 0.5, x + 2.1, y - 1.2, y + 2.6, 0.03, i % 2 ? PAL.voidDark : PAL.courtGlass, PAL.captFrame, 2, 0.75);
  }
  S.box(S.L - 0.6, S.L, y - 1.2, y + 8, 0, 0.5, PAL.captWhite, 'far');
  // Side towards CAPT: shallow panels, one tall strip, a row of low windows
  louvres(N, 2.2, 3.1, y + 3, y + 7, PAL.louvreDark);
  for (let i = 0; i < 6; i++) {
    const x = 4.8 + i * 4.1;
    N.box(x, x + 0.08, y - 2, y + 7.6, 0.01, 0.06, PAL.whiteShade, 'near');
    N.window(x + 0.9, x + 2.4, y - 0.4, y + 1.6, 0.03, PAL.courtGlass, PAL.captFrame, 2, 0.5);
  }
  for (let i = 0; i < 5; i++) slit(W, 2.4 + i * 5.2, 1.2, y - 1, y + 7, 4);
  // Drop-off canopy from the tower to the hall doors
  canopy(b, site, clean([[-329.8, -1157.6], [-322, -1156], [-318.4, -1148.4], [-321.4, -1140], [-329.6, -1136.4], [-332.4, -1147.4], [-328.6, -1147.8]]), y + 3.6, [[-322.4, -1155.2], [-319.4, -1148.4], [-321.8, -1141.2], [-331.6, -1146.4]]);
}

/** The covered walk that ties both towers, the dining hall and the lobes together, bridging the lower court on round columns. */
function link(b: Builder, site: Site) {
  const Y = 16.6,
    head = 20.6;
  // Along the court ends of the towers
  const spine = clean([[-347.6, -1119.4], [-341.4, -1102.2], [-334.2, -1102.6], [-326.6, -1078.6], [-320.2, -1062.4], [-314.8, -1048.2], [-319.4, -1046.2], [-325.4, -1060.4], [-332, -1079], [-339.6, -1098.6], [-346.6, -1099.6], [-352.4, -1117.2]]);
  b.prism(spine, head, head + 0.24, PAL.canopyGrey, { top: PAL.captWhite, bottom: PAL.canopySoffit, reach: 'always', collide: false });
  // Planted bridge to the west lobe
  const deck = clean([[-315.2, -1048.4], [-319.6, -1058.4], [-324.6, -1056.2], [-323.2, -1052.6], [-336, -1051.8], [-336, -1047.8], [-318, -1047.6]]);
  b.prism(deck, Y - 1.1, Y, PAL.captWhite, { top: PAL.paver, bottom: PAL.captWhite, reach: 'far' });
  b.prism(offset(deck, 0.2), head, head + 0.24, PAL.canopyGrey, { top: PAL.captWhite, bottom: PAL.canopySoffit, reach: 'always', collide: false });
  b.planting(clean([[-335.6, -1052.4], [-323.8, -1053.2], [-323.8, -1052.6], [-335.6, -1051.8]]), { size: 0.45, density: 3, y: Y });
  b.railing([[-335.8, -1051.9], [-323.3, -1052.7], [-324.7, -1056.3]], Y, 1.05, PAL.lampGrey);
  for (const [x, z] of [[-334.6, -1050.6], [-329.6, -1050.9], [-324.6, -1051.4], [-323, -1055.4], [-334.6, -1048.6], [-328, -1048.6]] as const) {
    const g = site.ground(x, z);
    b.column(x, z, 0.32, g - 0.5, Y - 1.1, PAL.captWhite, 'far');
    b.column(x, z, 0.12, Y, head, PAL.lampGrey, 'mid');
  }
  for (const [x, z] of [[-351.4, -1116.4], [-347, -1102.6], [-339.2, -1097.6], [-335.6, -1088.4], [-332, -1078.8], [-328.6, -1069]] as const) b.column(x, z, 0.14, site.ground(x, z) - 0.4, head, PAL.captWhite, 'mid');
  // Cinnamon: one broad panelled canopy over the stair between the office and the south lobe (Flickr 9575348950, DP Architects)
  const roof = clean([[-372.4, -1127.4], [-361.4, -1137.8], [-353, -1131], [-346.4, -1118.6], [-350.4, -1113.8], [-355.6, -1124.2], [-368, -1121.2]]);
  b.prism(roof, 22.6, 22.95, PAL.canopyGrey, { top: PAL.captWhite, bottom: PAL.canopySoffit, reach: 'always', collide: false });
  // Glazed front between the two lobes, clear of the stair below (DP Architects dusk photo)
  const front = wall(b, [-372, -1127.6], [-361.6, -1137.4]),
    sill = site.ground(-368.6, -1127.6) + 3.1;
  front.window(0.2, front.L - 0.2, sill, 22.6, -0.3, PAL.courtGlass, PAL.captFrame, 7, 0.5);
  const foot: P2 = [-368.6, -1127.6],
    head2: P2 = [-359.4, -1125.8],
    g = site.ground(...foot);
  b.stairs(foot, head2, 4.2, g, 18.2, PAL.stepStone);
  b.prism(clean([[-359.6, -1123.6], [-352, -1121.8], [-349.8, -1127.6], [-356.4, -1131.8], [-360.4, -1128.2]]), g, 18.2, PAL.captWhite, { top: PAL.paver });
}

/** Pentagonal court of the Cinnamon wing: an oval red deck sunk in tiers of crazy-paved seats (DP Architects photo). */
function courts(b: Builder, site: Site) {
  const oval = (cx: number, cz: number, rx: number, rz: number, turn: number, n = 18): P2[] =>
    clean(
      Array.from({ length: n }, (_, i): P2 => {
        const t = (i / n) * 2 * Math.PI,
          x = rx * Math.cos(t),
          z = rz * Math.sin(t);
        return [cx + x * Math.cos(turn) - z * Math.sin(turn), cz + x * Math.sin(turn) + z * Math.cos(turn)];
      }),
    );
  const c: P2 = [-346, -1137.6],
    g = site.ground(...c);
  for (const [k, h] of [[2.4, 0.36], [1.2, 0.2]] as const) {
    const r = oval(c[0], c[1], 5.6 + k, 3.9 + k, -0.15);
    b.prism(r, g - 0.6, g + h, PAL.stepStone, { holes: [oval(c[0], c[1], 4.6 + k, 2.9 + k, -0.15)], top: PAL.stepStone, reach: 'far' });
  }
  b.prism(oval(c[0], c[1], 5.8, 4.1, -0.15), g - 0.4, g + 0.14, PAL.redDeck, { reach: 'far', collide: false, occlude: false });
  // Dark planting between the deck and the seats
  for (const q of oval(c[0], c[1], 6.35, 4.65, -0.15, 34)) b.shrubs.push(q[0], g, q[1], 0.45);
  for (const [x, z] of [[-353.4, -1141], [-338.4, -1142.6], [-352.6, -1133.4], [-342, -1144.2]] as const) b.tree({ x, z, radius: 1.9, species: 'broadleaf' });
  // Tembusu: timber deck held by a curved crazy-paved bench, steps down to the lower court (nussu.net photo)
  const d: P2 = [-340.6, -1062],
    y = site.ground(...d) + 0.25;
  const deck = clean([[-345.6, -1066.4], [-338.6, -1069.4], [-333.6, -1060.6], [-339.4, -1056.2], [-344.8, -1059.4]]);
  b.prism(deck, y - 1.5, y, PAL.redDeck, { reach: 'far' });
  // Joints between the boards, from edge to edge of the deck
  for (let x = -345.2; x < -333.8; x += 0.42) {
    const ends = deck.flatMap((p, i) => {
      const n = deck[(i + 1) % deck.length];
      return p[0] < x === n[0] < x ? [] : [p[1] + ((n[1] - p[1]) * (x - p[0])) / (n[0] - p[0])];
    });
    const [lo, hi] = [Math.min(...ends), Math.max(...ends)];
    b.face([[x - 0.02, y + 0.05, lo], [x + 0.02, y + 0.05, lo], [x + 0.02, y + 0.05, hi], [x - 0.02, y + 0.05, hi]], [0, 1, 0], PAL.voidDark, 'near');
  }
  b.prism(clean([[-346.6, -1067.4], [-345.6, -1066.4], [-344.8, -1059.4], [-342.6, -1058.1], [-342.4, -1057], [-345.8, -1058.6]]), y - 1.5, y + 0.45, PAL.stepStone, { reach: 'far' });
  // Gaps where the mapped path from the lobe crosses the deck
  b.railing([[-336, -1064.8], [-333.6, -1060.6], [-338.4, -1057]], y, 1, PAL.lampGrey);
  for (const [x, z] of [[-331.6, -1067], [-329, -1062.4], [-333, -1072.6]] as const) b.tree({ x, z, radius: 2.1, species: 'ornamental' });
}

export default defineBuilding({
  id: 'tembusu-acacia',
  replaces: ['w124230878', 'w124542228', 'w124230875', 'w124411297', 'w124236990', 'w124549211', 'w124543531', 'w124543532'],
  sources: [
    'KartaView 1872623849 (2023-03-09, CC BY-SA 4.0): Tembusu south long face, rows, ledges and slot',
    'KartaView 1872624121, 1872624185, 1872624217 (2023-03-09): Tembusu hall, drop-off, canopy, road end with arcade and mesh, totem',
    'KartaView 1872624265, 1872624377, 1872624409 (2023-03-09): dining hall road wall, slatted screen, loading bays',
    'KartaView 1872624601, 1872624633, 1872624761, 1872624809 (2023-03-09): Cinnamon road end, base, totem, Chua Thian Poh Hall',
    'Flickr 9572568123, 9575348950, Office of Housing Services (view only): Cinnamon north-west face; stair and slots by the learning lobe',
    'Flickr album 72157648685099073 (view only): Tembusu from the south, west lobe',
    'dp.com.sg University Town (view only): both towers at dusk from the west; the oval-deck court',
    'nussu.net tembusu-1 (view only): Tembusu court, gable ends, planted bridge',
    'Esri World Imagery (view only): flat roofs, lawn roofs, canopy outlines; OSM footprints',
  ],
  guesses: [
    'Tembusu north face takes the short balconies seen from afar in the dusk photo; its lower rows are hidden there',
    'inner flanks of the slabs: size of the windows, seen only at a distance',
    'court faces of the dining hall and rear faces of the lobes repeat the photographed slots',
    'exact outline of the oval deck and of the Tembusu timber deck',
    'floor level of the walk under both towers, against a DTM that may be a metre out',
    'where the short balconies start and stop along the face, to within half a bay',
  ],
  clearTrees: [clean([[-347, -1068], [-338, -1071], [-332, -1060], [-339, -1055], [-346.4, -1058]]), clean([[-265, -1046], [-262, -1052], [-267, -1062], [-276, -1062], [-284, -1062], [-280, -1055]])],
  grades: [
    { ring: clean([[-276, -1066], [-287.6, -1091.4], [-281.4, -1094], [-268, -1070], [-262, -1055], [-260.4, -1042], [-265, -1041], [-285, -1058.6]]), y: 16.2, falloff: 3 },
    { ring: clean([[-300, -1121], [-311, -1145.6], [-329, -1148.6], [-329, -1158], [-316, -1158], [-303, -1136], [-296.6, -1122.4]]), y: (x) => 17.4 - Math.max(0, Math.min(1, (x + 312) / 12)) * 0.7, falloff: 3 },
    // Both courts are level
    { ring: clean([[-354.6, -1130.8], [-331, -1137.6], [-330.4, -1147], [-356.6, -1143.2]]), y: 17.4, falloff: 2.5 },
    { ring: clean([[-347, -1068], [-338, -1070], [-333, -1060], [-339, -1055], [-346.4, -1058]]), y: 13.4, falloff: 3 },
  ],
  paving: [
    { ring: clean([[-286, -1059.6], [-264, -1041], [-262, -1052], [-274, -1066]]), kind: 'brick' },
    { ring: clean([[-352.6, -1100], [-341, -1102], [-326.6, -1078.6], [-314.8, -1048], [-322, -1046], [-346, -1060], [-346, -1090]]), kind: 'stone' },
    { ring: clean([[-376, -1125.4], [-357, -1100.6], [-347, -1116], [-352, -1126], [-329, -1136], [-329.2, -1148], [-358.4, -1144], [-361, -1139]]), kind: 'stone' },
    { ring: clean([[-310, -1139], [-329.4, -1139], [-329.4, -1158], [-316, -1158]]), kind: 'stone' },
  ],
  build(b, site) {
    tower(b, site, TEMBUSU);
    tower(b, site, CINNAMON);
    tembusuHall(b, site);
    dining(b, site);
    westLobe(b, site);
    lobe(b, site, 'w124549211', 24.4, 16);
    lobe(b, site, 'w124543531', 24.4, 14.5);
    chuaThianPoh(b, site);
    link(b, site);
    southWalk(b, site);
    courts(b, site);
    totem(b, site, [-269.6, -1056.6], [0.1, -1], ['Tembusu College'], '26, 28, 30 COLLEGE AVENUE EAST');
    totem(b, site, [-317.4, -1150.6], [0.1, -1], ['Cinnamon College']);
    for (const p of [[-265.6, -1054.6], [-270, -1060.4], [-318, -1160.4], [-316, -1146.6], [-279.6, -1075]] as const) dishLamp(b, site, p);
    // Lawn board by the south path: blue panel with the crest, white panel with the name (Flickr, mark meng)
    const at: P2 = [-333.5, -1012],
      y = site.ground(...at),
      f = wall(b, [at[0] - 1.9, at[1] + 0.8], [at[0] + 1.9, at[1] - 0.8]);
    f.box(0, 4.1, y - 0.4, y + 1.05, -0.3, 0, PAL.captWhite, 'mid', true);
    f.box(0, 1.5, y + 0.25, y + 1.06, 0, 0.03, PAL.wayBlue);
    f.box(0, 1.5, y - 0.2, y + 0.25, 0, 0.03, PAL.totemOrange);
    f.text('NUS', 0.55, y + 0.55, 0.32, 0.05, PAL.white);
    f.text('Tembusu College', 1.75, y + 0.45, 0.27, 0.02, PAL.totemInk);
  },
});
