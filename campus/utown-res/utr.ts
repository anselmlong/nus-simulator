import { clean, defineBuilding, surf, type Builder, type P2, type Ring, type Site } from '../../bake/builder.ts';
import { faces, type Side } from './college-walls.ts';
import { strut } from '../halls-east/kit.ts';
import { Axes, groundRange, PAL, quad3, Wall } from './kit.ts';

/**
 * UTown Residence: two white slabs of 25 and 24 storeys lying east to west on terracotta bases, each with a low wing.
 * The aerial shows both roofs as long grey frames; every storey of the long faces is a deep white ledge under teal glass.
 */
const C = {
  white: surf('render', '#eceded'),
  ledge: surf('render', '#f6f6f5'),
  panel: surf('render', '#d9dbdc'),
  rib: surf('render', '#d0d3d5'),
  teal: surf('glass', '#3e8c8a'),
  frame: surf('metal', '#5c6468'),
  void: surf('render', '#8c9298'),
  louvre: surf('louvre', '#6b7075'),
  terracotta: surf('render', '#d9bfb0'),
  joint: surf('render', '#b99682'),
  deep: surf('paint', '#2b2a2b'),
  topBand: surf('render', '#d2b8ab'),
  shutter: surf('louvre', '#6d6468'),
  pier: surf('render', '#c79c88'),
  canopy: surf('paint', '#3a3634'),
  roof: surf('concrete', '#9c9a94'),
  roofEdge: surf('metal', '#86817e'),
  rail: surf('metal', '#4a4e52'),
  clear: surf('paint', '#dbe7e8'),
  notice: surf('sign', '#e8e0cc'),
  tan: surf('render', '#cdb486'),
};
const RES = 3.25,
  /** The drive on the east; the lawn and the court lie up to 4 m lower. */
  DRIVE = 18.7,
  BASE = 6.4;
const N = new Axes([-325.87, -990.06], [-273.22, -1008.94]);
const S = new Axes([-302.25, -934.33], [-252.94, -945.9]);

/** Strips of a tower face from the viewer's left: B blank panel, S ledges and windows, R open recess, L louvres, G sky gardens, F grey frame. */
type Strip = readonly [kind: 'B' | 'S' | 'R' | 'L' | 'G' | 'F', width: number, out?: number];
function towerFace(w: Wall, y0: number, floors: number, strips: readonly Strip[]) {
  const total = strips.reduce((s, [, x]) => s + x, 0),
    top = y0 + floors * RES;
  let x = 0;
  for (const [kind, share, out = 0.62] of strips) {
    const a = x,
      z = x + (share * w.L) / total;
    x = z;
    if (kind === 'B') {
      w.box(a, z, y0, top, 0, out, C.white, 'far');
      for (let k = 1; k < floors; k++) w.quad(a, z, y0 + k * RES - 0.03, y0 + k * RES + 0.03, out + 0.015, C.rib, 'near');
    }
    if (kind === 'F') w.box(a, z, y0, top + 1.4, 0, 0.7, C.roofEdge, 'always');
    if (kind === 'R' || kind === 'L') {
      w.quad(a, z, y0, top, 0.02, kind === 'R' ? C.void : C.louvre, 'far');
      if (kind === 'R')
        for (let k = 0; k < floors; k++) {
          w.shelf(a, z, y0 + k * RES - 0.12, y0 + k * RES + 0.12, 0, 0.12, C.panel, 'mid');
          w.quad(a + 0.3, a + (z - a) * 0.5, y0 + k * RES + 1.1, y0 + k * RES + 2.6, 0.05, C.teal, 'near');
        }
    }
    if (kind === 'G') {
      w.quad(a, z, y0, top, 0.02, C.void, 'far');
      for (let k = 0; k < floors; k++) {
        const big = k % 6 === 0;
        w.shelf(a, z, y0 + k * RES - 0.15, y0 + k * RES + 0.15, 0, big ? 1.1 : 0.3, big ? C.tan : C.panel, big ? 'far' : 'mid');
        w.quad(a, z, y0 + k * RES + 0.15, y0 + k * RES + 1.15, big ? 1.05 : 0.3, C.louvre, 'mid');
      }
    }
    if (kind === 'S') {
      w.box(a, a + 0.32, y0, top, 0, 0.55, C.white, 'far');
      w.box(z - 0.32, z, y0, top, 0, 0.55, C.white, 'far');
      w.quad(a, z, y0, top, 0.02, C.teal, 'far');
      const cols = Math.max(2, Math.round((z - a) / 1.45));
      // White piers part the panes, each pane with one slim mullion
      for (let i = 0; i < cols; i++) {
        const at = a + ((z - a) * i) / cols;
        if (i) w.box(at - 0.08, at + 0.08, y0, top, 0, 0.3, C.white, 'far');
        w.quad(at + (z - a) / cols / 2 - 0.03, at + (z - a) / cols / 2 + 0.03, y0, top, 0.06, C.frame, 'near');
      }
      for (let k = 0; k <= floors; k++) {
        const y = y0 + k * RES;
        // Deep white ledge, 0.9 m high, with a bracket under either end.
        w.shelf(a - 0.05, z + 0.05, y - 0.08, y + 0.82, 0, 0.8, C.white, 'far');
        w.shelf(a - 0.1, z + 0.1, y + 0.82, y + 0.92, 0, 0.9, C.ledge, 'mid');
        for (const e of [a + 0.1, z - 0.35]) w.box(e, e + 0.25, y - 0.4, y - 0.08, 0.02, 0.7, C.ledge, 'near');
        if (k < floors) w.quad(a + 0.32, z - 0.32, y + 2.35, y + 2.42, 0.07, C.frame, 'near');
      }
    }
  }
}

function tower(b: Builder, A: Axes, r: readonly [number, number, number, number], y0: number, floors: number, look: Record<Side, readonly Strip[]>) {
  const ring = A.rect(...r),
    top = y0 + floors * RES,
    [u0, u1, v0, v1] = r;
  b.prism(ring, y0 - 0.2, top, C.white, { top: C.roof, reach: 'always' });
  faces(b, A, ring, (w, side) => towerFace(w, y0, floors, look[side]));
  // The roof: a wide flat frame held clear of the walls, plant and pipework in the well.
  const hole = [A.rect(u0 + 3.2, u1 - 3.2, v0 + 3.2, v1 - 3.2)];
  b.prism(A.rect(u0 + 0.5, u1 - 0.5, v0 + 0.5, v1 - 0.5), top, top + 1.4, C.void, { holes: hole, reach: 'far', collide: false });
  b.prism(A.rect(u0 - 1.4, u1 + 1.4, v0 - 1.4, v1 + 1.4), top + 1.4, top + 4.6, C.roofEdge, { holes: hole, top: C.roof, bottom: C.frame, reach: 'always' });
  b.prism(A.rect(u0 + 18, u0 + 31, v0 + 5, v1 - 5), top, top + 5.4, C.panel, { top: C.roof, reach: 'always' });
  for (const [a, z, c, e, h] of [[6, 10, 5, 12, 2.4], [11, 15, 6, 9, 3], [34, 37, 5, 11, 2.6], [39, 46, 12, 17, 3.2], [33, 38, 13, 17, 2]] as const)
    b.prism(A.rect(u0 + a, u0 + z, v0 + c, v0 + e), top, top + h, a === 6 || a === 34 ? PAL.plantRed : C.panel, { reach: 'mid', collide: false });
  return top;
}

/** A wing of eight storeys: white fins from base to eaves, teal windows between, a terracotta band and a dark rail on top. */
function wing(b: Builder, site: Site, ring: Ring, y0: number, floors: number, plain: (mid: P2, L: number) => 'blank' | 'half' | 'skip' | 'windows', A: Axes) {
  const g = groundRange(site, ring),
    body = y0 + BASE,
    band = body + (floors - 1) * RES,
    top = band + RES;
  b.prism(ring, Math.min(g.min, y0) - 1, body, C.terracotta, { reach: 'always' });
  b.prism(ring, body, top, C.white, { top: C.roof, reach: 'always' });
  faces(b, A, ring, (w, _side, mid) => {
    const kind = plain(mid, w.L);
    if (kind === 'skip' || w.L < 1) return;
    w.box(0, w.L, band, top + 0.1, 0, 0.2, C.topBand, 'far');
    tile(w, band, top, 0.22);
    w.quad(0, w.L, top + 0.1, top + 1.2, 0.15, C.louvre, 'mid');
    w.box(0, w.L, top + 1.15, top + 1.27, 0.08, 0.2, C.rail, 'far');
    w.box(0, w.L, body - 0.3, body + 0.2, 0, 0.35, C.white, 'far');
    const solid = kind === 'blank' ? w.L : kind === 'half' ? w.L * 0.52 : 0;
    if (solid) for (let k = 1; k < floors * 4; k++) w.quad(0, solid, body + k * (RES / 4), body + k * (RES / 4) + 0.04, 0.02, C.rib, 'near');
    if (kind === 'blank') return;
    const n = Math.max(1, Math.round((w.L - solid) / 3.7)),
      s = (w.L - solid - 0.4) / n;
    for (let i = 0; i <= n; i++) w.box(solid + i * s, solid + i * s + 0.4, body, band, 0, solid ? 0.5 : 1.1, C.ledge, 'far');
    for (let i = 0; i < n; i++)
      for (let k = 0; k < floors - 1; k++) {
        const y = body + k * RES,
          x = solid + i * s;
        w.quad(x + 0.4, x + s, y + 1, y + 2.75, 0.03, C.teal, 'far');
        w.quad(x + 0.4, x + s, y + 1.4, y + 1.47, 0.05, C.frame, 'near');
        w.quad(x + s * 0.6 - 0.03, x + s * 0.6 + 0.03, y + 1, y + 2.75, 0.05, C.frame, 'near');
        w.shelf(x + 0.4, x + s, y + 0.86, y + 1, 0, 0.45, C.ledge, 'mid');
      }
  });
  return top;
}

/** Fine level joints of the terracotta tile. */
function tile(w: Wall, y0: number, y1: number, out: number) {
  for (let y = y0 + 0.3; y < y1 - 0.1; y += 0.3) w.quad(0, w.L, y, y + 0.025, out, C.joint, 'near');
}

/** Ground floor on the drive: terracotta tile, dark roller shutters between square piers. */
function garages(w: Wall, y0: number, bay: number, open = 0) {
  const n = Math.max(1, Math.round(w.L / bay)),
    s = w.L / n;
  for (let i = 0; i < n; i++) {
    w.quad(i * s + 0.45, (i + 1) * s - 0.45, y0 - 0.3, y0 + 4.2, 0.04, i < open ? C.deep : C.shutter, 'far');
    w.box(i * s - 0.4, i * s + 0.4, y0 - 1, y0 + 4.6, 0, 0.5, C.terracotta, 'mid');
  }
  w.box(0, w.L, y0 + 4.5, y0 + 5.6, 0, 0.6, C.topBand, 'far');
  tile(w, y0 + 4.5, y0 + 5.6, 0.62);
  tile(w, y0 + 5.6, y0 + BASE, 0.02);
}
/** Below the slabs on the lawn and court sides: glazing between terracotta piers. */
function undercroft(w: Wall, y0: number, y1: number) {
  const n = Math.max(1, Math.round(w.L / 5)),
    s = w.L / n;
  for (let i = 0; i < n; i++) {
    w.quad(i * s + 0.5, (i + 1) * s - 0.5, y0 + 0.2, y1 - 0.9, 0.04, PAL.darkGlass, 'far');
    for (const t of [0.33, 0.67]) w.quad(i * s + 0.5 + (s - 1) * t - 0.04, i * s + 0.5 + (s - 1) * t + 0.04, y0 + 0.2, y1 - 0.9, 0.06, C.frame, 'near');
    w.quad(i * s + 0.5, (i + 1) * s - 0.5, (y0 + y1) / 2 - 0.1, (y0 + y1) / 2 + 0.1, 0.07, C.frame, 'near');
  }
}

const LONG_S: readonly Strip[] = [['B', 1.2], ['S', 8.6], ['R', 3.6], ['S', 8.8], ['G', 6.6], ['S', 8.2], ['R', 3.6], ['S', 8.8], ['B', 2]];
const LONG_N = [...LONG_S].reverse();
/** The road end steps out and in: blank wall, ledges, a proud pier, the recess, ledges, a narrow stack and the corner pier (1872623417, 1872623801). */
const END_E: readonly Strip[] = [['B', 4.4, 1.7], ['S', 5], ['B', 1.3, 1.5], ['R', 2.2], ['S', 5.4], ['B', 0.7], ['S', 1.9], ['B', 1.3, 1.3]];
/** The west end of the south tower carries the grey upside-down L: a leg down its south corner from the roof frame (Commons, 2020). */
const END_NUS: readonly Strip[] = [['B', 2.6], ['S', 5.6], ['R', 1.8], ['S', 4.6], ['S', 4.6], ['F', 1.8]];
const END_W: readonly Strip[] = [['B', 1.4], ['S', 5.6], ['R', 1.8], ['S', 5], ['S', 5], ['B', 2]];

export default defineBuilding({
  id: 'utown-residence',
  replaces: ['r7765113_0', 'r7765114_0'],
  sources: [
    'KartaView 1872624185, 1872623417, 1872620793, 1872621145, 1872623801 (drive on the east and north, 2023): white ledges and teal glass, terracotta base and top band, shutters, dark canopy, glass entrance canopy',
    'Esri aerial: both towers are slabs about 53 m by 22 m lying east to west, grey roof frames, order of window stacks, recesses and sky gardens on the south faces, curved low wing',
    'Wikimedia Commons, University Town February 2020 (2): west ends, grey frame leg and the orange NUS on the south tower',
    'OSM r7765113_0, r7765114_0: footprints, court, storeys 25 and 24',
  ],
  guesses: [
    'north faces of both towers repeat the south faces, which the aerial shows',
    'storey height 3.25 m, giving about 86 m to the top of the frame',
    'ground floor on the court and lawn sides: plain glazing between terracotta piers',
    'plant on the roofs simplified; how far the grey frame leg turns the south-west corner of the south tower',
    'spacing of the drive piers; the first two stand further in than the photos show, to keep the mapped footpath open',
    'what lies behind the drive: a dark void, as in the photos',
  ],
  build(b, site) {
    const y1 = DRIVE + BASE;
    // North tower and its base.
    {
      const slab = [1, 55, -44.2, -23] as const,
        ring = N.rect(...slab),
        g = groundRange(site, ring);
      b.prism(ring, g.min - 1, y1, C.terracotta, { reach: 'always' });
      faces(b, N, ring, (w, side) => {
        if (side === 'E') garages(w, DRIVE, 5.5, 9);
        else if (side !== 'N') undercroft(w, g.min + 1, y1);
      });
      tower(b, N, slab, y1, 23, { S: LONG_S, N: LONG_N, E: END_E, W: END_W });
      // Low wing round the north of the court, white and blank towards the drive.
      const low = N.ring([[0, 0], [55.9, 0], [55.9, -23], [45, -23], [45, -12.5], [12, -12.5], [12, -23], [0, -23]]);
      wing(b, site, low, DRIVE, 7, ([u, v]) => (v < -22.5 ? 'skip' : u > 55 ? 'blank' : 'windows'), N);
      faces(b, N, low, (w, side, [u]) => {
        if (side === 'E' && u > 50) garages(w, DRIVE, 5.6, 9);
        if (side === 'N') undercroft(w, DRIVE - 2, y1);
      });
      // One stack of windows turns the corner on to the drive.
      const e = new Wall(b, N.at(55.9, -4.4), N.at(55.9, 0));
      for (let k = 0; k < 6; k++) {
        const y = y1 + k * RES;
        e.quad(0.4, e.L - 0.3, y + 1, y + 2.75, 0.05, C.teal, 'far');
        e.shelf(0.2, e.L, y + 0.8, y + 1, 0, 0.7, C.ledge, 'mid');
      }
      e.box(0, 0.35, y1, y1 + 6 * RES, 0, 0.9, C.ledge, 'far');
      // Long flat canopy over the drive on terracotta piers.
      b.prism(N.rect(55.9, 60.2, -44, 2.5), DRIVE + 4.6, DRIVE + 4.85, C.canopy, { bottom: C.canopy, reach: 'far', collide: false });
      b.prism(N.rect(55.9, 60.3, -44.1, 2.6), DRIVE + 4.85, DRIVE + 5.02, C.topBand, { reach: 'far', collide: false });
      for (let v = -43.4; v < 2.4; v += 1.1) b.prism(N.rect(56, 60, v - 0.06, v + 0.06), DRIVE + 4.36, DRIVE + 4.6, C.deep, { bottom: C.deep, reach: 'mid', collide: false, occlude: false });
      b.prism(N.rect(58, 58.2, -44, 2.5), DRIVE + 4.3, DRIVE + 4.6, C.deep, { bottom: C.deep, reach: 'mid', collide: false, occlude: false });
      // The first two stand back from the kerb, clear of the mapped footpath w850329585
      for (let v = -43, u = 56.5; v <= 1; v += 4.4, u = Math.min(57.9, u + 0.9)) b.prism(N.rect(u, u + 1, v - 0.35, v + 0.35), DRIVE - 1.2, DRIVE + 4.6, C.pier, { reach: 'far' });
      // Entrance block south of the tower.
      const hall = N.ring([[42.2, -48], [42.2, -44.2], [54.6, -44.2], [54.6, -60.4], [38, -60.4], [38, -48]]);
      const h = groundRange(site, hall);
      b.prism(hall, h.min - 1, y1 - 0.6, C.terracotta, { top: C.roof, reach: 'always' });
      faces(b, N, hall, (w, side) => {
        w.box(0, w.L, y1 - 1.4, y1 - 0.4, 0, 0.3, C.white, 'far');
        if (side === 'E') {
          w.quad(w.L * 0.42, w.L * 0.74, DRIVE, DRIVE + 3.1, 0.04, PAL.darkGlass, 'far');
          for (const t of [0.42, 0.58, 0.73]) w.box(w.L * t, w.L * t + 0.12, DRIVE, DRIVE + 3.1, 0, 0.12, C.ledge, 'mid');
          w.quad(w.L * 0.8, w.L * 0.86, DRIVE + 1.1, DRIVE + 2.1, 0.06, C.notice, 'near');
          for (let k = 1; k < 9; k++) w.quad(0, w.L, DRIVE + k * 0.62, DRIVE + k * 0.62 + 0.03, 0.02, C.joint, 'near');
        } else if (side === 'S') tile(w, h.min, y1 - 1.4, 0.02);
        else if (side !== 'N') undercroft(w, h.min + 1.4, y1 - 1);
      });
      // Clear glass canopy, about 8 m along the road by 6 m out: panes with open joints, rising to the road on five white tapered arms.
      const u0 = 54.6,
        u1 = 60.8,
        v0 = -60,
        v1 = -51.6,
        lift = (u: number) => DRIVE + 4.1 + (u - u0) * 0.2,
        on = (u: number, v: number, up: number): [number, number, number] => {
          const p = N.at(u, v);
          return [p[0], lift(u) + up, p[1]];
        };
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++) {
          const [a, c] = [u0 + 0.1 + i * 1.52, v0 + j * 2.1],
            pane = [on(a, c, 0.34), on(a + 1.46, c, 0.34), on(a + 1.46, c + 2.04, 0.34), on(a, c + 2.04, 0.34)];
          b.face(pane, [0, 1, 0], C.clear, 'far');
          b.face([...pane].reverse().map((p): [number, number, number] => [p[0], p[1] - 0.03, p[2]]), [0, -1, 0], C.clear, 'far');
        }
      for (let j = 0; j < 5; j++) {
        const v = v0 + 0.15 + j * 2.03;
        for (const k of [-0.07, 0.07])
          quad3(b, [on(u0, v + k, -0.42), on(u1 - 0.3, v + k, 0.1), on(u1 - 0.3, v + k, 0.24), on(u0, v + k, 0.24)], null, C.ledge, 'far');
        quad3(b, [on(u0, v - 0.07, -0.42), on(u1 - 0.3, v - 0.07, 0.1), on(u1 - 0.3, v + 0.07, 0.1), on(u0, v + 0.07, -0.42)], [0, -1, 0], C.ledge, 'far');
        for (let i = 0; i < 4; i++) strut(b, on(u0 + 0.8 + i * 1.5, v, 0.2), on(u0 + 0.8 + i * 1.5, v, 0.34), 0.05, 0.05, C.frame, 'near');
      }
      for (const u of [u0 + 1.6, u0 + 4.6]) strut(b, on(u, v0 + 0.1, 0.16), on(u, v1 - 0.1, 0.16), 0.07, 0.07, C.frame, 'mid');
      // Light steel walk over the path at the north end, and bicycle hoops beside it (1872624185)
      const walk = new Axes([-262.6, -1017], [-288.4, -1008.5]),
        roofY = Math.max(site.ground(...walk.at(0, 0)), site.ground(...walk.at(walk.L, 0))) + 2.95;
      b.prism(walk.rect(0, walk.L, -1.7, 1.7), roofY, roofY + 0.12, C.roofEdge, { bottom: C.panel, reach: 'far', collide: false });
      for (let u = 0.8; u < walk.L; u += 4)
        for (const v of [-1.55, 1.55]) {
          const p = walk.at(u, v);
          b.column(p[0], p[1], 0.05, site.ground(...p) - 0.2, roofY, C.roofEdge, 'mid');
        }
      for (let i = 0; i < 6; i++) {
        const [p, q] = [walk.at(1 + i * 0.9, 2.4), walk.at(1 + i * 0.9, 3.2)],
          y = site.ground(...p);
        strut(b, [p[0], y - 0.1, p[1]], [p[0], y + 0.8, p[1]], 0.04, 0.04, C.panel, 'near');
        strut(b, [q[0], y - 0.1, q[1]], [q[0], y + 0.8, q[1]], 0.04, 0.04, C.panel, 'near');
        strut(b, [p[0], y + 0.8, p[1]], [q[0], y + 0.8, q[1]], 0.04, 0.04, C.panel, 'near');
      }
      const foot = N.at(55.6, v0 + 1.4),
        head = N.at(57.6, v0 + 1.4);
      strut(b, [foot[0], DRIVE - 0.4, foot[1]], [head[0], lift(57.6), head[1]], 0.6, 0.6, C.ledge, 'far');
    }
    // South tower, its base and the curved wing.
    {
      const slab = [0, 50.6, -22, 0] as const,
        ring = S.rect(...slab),
        g = groundRange(site, ring);
      b.prism(ring, g.min - 1, y1, C.terracotta, { reach: 'always' });
      faces(b, S, ring, (w, side) => {
        if (side === 'E') garages(w, DRIVE, 4.4);
        else undercroft(w, g.min + 1, y1);
      });
      const top = tower(b, S, slab, y1, 22, {
        S: [['F', 1.4], ['B', 7], ['L', 1.4], ['S', 3.4], ['R', 1.6], ['S', 8.8], ['R', 1.8], ['S', 9], ['G', 6.4], ['S', 5], ['B', 1.8]],
        N: LONG_N,
        E: END_E,
        W: END_NUS,
      });
      const west = new Wall(b, S.at(-1.4, 1.4), S.at(-1.4, -23.4));
      west.text('NUS', 2.2, top + 1.95, 2.2, 0.06, PAL.nusOrange, 'always');
      const curve: P2[] = [[-242.6, -903.54], [-253.05, -900.8], [-260.81, -898.76], [-277.23, -897.27], [-291.85, -897.27]];
      // Bow the outline a little finer than the map does.
      const inner: P2[] = [S.at(0.6, -28.6), S.at(12, -30.6), S.at(26, -31.2), S.at(39, -30.2), S.at(50.6, -28.4)];
      const low = clean([...curve, ...inner]);
      const wt = wing(b, site, low, DRIVE - 0.8, 7, ([u]) => (u > 50 ? 'half' : 'windows'), S);
      faces(b, S, low, (w, side) => (side === 'E' ? garages(w, DRIVE - 0.2, 5) : undercroft(w, 16.4, DRIVE - 0.8 + BASE)));
      // Roof garden behind the parapet.
      b.prism(clean([...curve.slice(1, 4).map((p): P2 => [p[0], p[1] - 3.2]), S.at(12, -32.4), S.at(26, -33), S.at(39, -32)]), wt, wt + 0.5, PAL.hedgeLawn, { reach: 'mid', collide: false });
      // Planted deck over the court, and the link walls that close it.
      const deck = clean([S.at(0.4, -21.8), S.at(50.4, -21.8), S.at(50.4, -28.6), ...inner.slice(1, 4).reverse(), S.at(0.8, -28.8)]);
      b.prism(deck, groundRange(site, deck).min - 1, DRIVE + 4.2, C.terracotta, { top: PAL.hedgeLawn, reach: 'always' });
      faces(b, S, deck, (w, side) => side === 'E' && garages(w, DRIVE - 0.1, 3.4));
      // The white box that stands out of the east end half way up.
      b.prism(S.rect(47, 52.4, -8, -2), y1 + 5 * RES, y1 + 6.1 * RES, C.white, { bottom: C.panel, top: C.roof, reach: 'far', collide: false });
    }
  },
});
