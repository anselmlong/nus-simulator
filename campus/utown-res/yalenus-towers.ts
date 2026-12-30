import { defineBuilding, surf, type Builder, type P2, type P3 } from '../../bake/builder.ts';
import { crown, faces, NC, NUSC, SAGA, shaft, storeys, type Side } from './college-walls.ts';
import { Axes, quad3, Wall } from './kit.ts';

/**
 * The five residential towers of NUS College (built 2015 as Yale-NUS College): Cendana, Elm and Saga.
 * One grammar throughout: off-white precast, a hooded window to every room, a white band every third floor, ends that are
 * nearly blank but for one slit of small windows, stepped tops behind fluted screens, and stacks of open sky gardens.
 */
const PORTAL = surf('render', '#d6c3b3');
const CEILING = surf('render', '#eeebe6');
const SHADE = surf('render', '#877f72');
const LOW = 3.6,
  RES = 3.1;
type Rect = readonly [number, number, number, number];
const rect = (A: Axes, [a, b, c, d]: Rect) => A.rect(a, b, c, d);

/** Three storeys at the foot, in the same dress as the low blocks beside them. */
function foot(b: Builder, A: Axes, r: Rect | P2[], y0: number, deep: number, rows: Partial<Record<Side, string[]>>, floors = 3, bay = 6.2) {
  const ring = typeof r[0] === 'number' ? rect(A, r as Rect) : A.ring(r as P2[]);
  b.prism(ring, y0 - deep, y0 + floors * LOW, NC.wall, { top: NC.deck, reach: 'always' });
  faces(b, A, ring, (w, side) => {
    storeys(b, w, y0, LOW, bay, rows[side] ?? Array.from({ length: floors }, () => 'p'));
    if (rows[side]?.[0] === 't') w.quad(0, w.L, y0 - deep, y0 - 1.4, 0.26, NC.brown, 'mid');
  });
}

/** Open terraces stacked in a slot: a slab, a rail and a planter each, the odd ones half a floor higher when `zigzag`. */
function skyGardens(b: Builder, A: Axes, r: Rect, front: Side, y0: number, floors: number, every: number, zigzag = false) {
  const U = front === 'N' || front === 'S',
    mid = U ? (r[0] + r[1]) / 2 : (r[2] + r[3]) / 2,
    parts: Rect[] = !zigzag ? [r] : U ? [[r[0], mid, r[2], r[3]], [mid, r[1], r[2], r[3]]] : [[r[0], r[1], r[2], mid], [r[0], r[1], mid, r[3]]];
  parts.forEach((q, i) => {
    for (let k = 0; k * every + i / 2 < floors; k++) {
      const y = y0 + (k * every + i / 2) * RES;
      b.prism(rect(A, q), y - 0.32, y, NC.band, { bottom: NC.band, reach: 'far', collide: false });
      faces(b, A, rect(A, q), (w, side) => {
        const outer = side === front || (!zigzag && every > 1 && side !== 'N' && side !== 'E');
        if (!outer) return;
        w.quad(0.1, w.L - 0.1, y + 0.05, y + 1, -0.1, NC.railMesh, 'mid');
        w.box(0, w.L, y + 0.98, y + 1.08, -0.14, -0.04, NC.rail, 'mid');
        if ((k * 7 + i * 3) % 3) w.box(w.L * 0.2, w.L * 0.7, y + 0.3, y + 1.35, -0.7, -0.15, NC.plant, 'mid');
      });
    }
    // The raking underside of the stair that joins one terrace to the next.
    if (zigzag)
      for (let k = 0; k < floors - 1; k++) {
        const y = y0 + k * RES,
          v0 = r[2] + 0.4,
          v1 = r[2] + 1.6,
          at = (u: number, v: number, h: number): P3 => {
            const p = U ? A.at(u, v) : A.at(r[0] + (v - r[2]), r[2] + (u - r[0]));
            return [p[0], h, p[1]];
          };
        if (i || !U) continue;
        quad3(b, [at(r[0] + 1, v0, y), at(r[1] - 1, v0, y + RES / 2), at(r[1] - 1, v1, y + RES / 2), at(r[0] + 1, v1, y)], null, NC.wall, 'mid');
      }
  });
}

export default defineBuilding({
  id: 'yalenus-towers',
  replaces: ['w732229053', 'w732229054', 'w732229048', 'w732229040', 'w732229041'],
  sources: [
    'KartaView 1872626137, 1872626345, 1872626553 (road front of Cendana 2023): wall, piers, bands, gate and its sign',
    'KartaView 1872627577, 1872627737, 1872627817 (foot of the Saga towers and Elm from the east)',
    'private references yalenus-elm-01 and -02 (Elm from the south-west and south), yalenus-cendana-01 (Cendana from the south), yalenus-saga-01, yalenus-courtyard-01, ynarch-14, -16, -22 and am-06 (all five from the air and the north-west)',
    'Esri aerial of the roofs; OSM outlines and storey counts 25, 13, 24, 21 and 18',
  ],
  guesses: [
    'storey heights: 3.6 m for the three lowest floors, 3.1 m above',
    'heights at which the shoulders of Elm, Cendana and Saga step in, counted off oblique photos to within two floors',
    'the west face of the shorter Saga tower: sky gardens seen only at night in one photo',
    'east faces of Cendana: windows repeated from the south view',
  ],
  grades: [{ ring: NUSC.rect(-26, -13, 67.5, 79), y: 13.05, falloff: 2.5 }],
  build(b) {
    // Cendana, 25 storeys.
    {
      const A = NUSC,
        y = 14,
        t = y + 3 * LOW,
        bar: Rect = [23.2, 36, 98, 123.8],
        wing: Rect = [13.8, 23.2, 104, 115.8],
        stub: Rect = [36, 40.1, 116.4, 121.6];
      for (const r of [bar, wing, stub]) foot(b, A, r, y, 3.6, { E: ['w', 's', 's'], S: ['-', 's', 's'], N: ['p', 'p', 'p'], W: ['c', 'p', 'p'] });
      // The north-west corner stands clear of the stair front and has rooms on both sides; south of it the west face is covered.
      const top = shaft(b, A, A.rect(23.2, 36, 115.8, 123.8), t, 22, RES, { bay: 3.6, kind: (s) => (s === 'S' ? 'none' : 'grid') });
      shaft(b, A, A.rect(23.2, 36, 98, 115.8), t, 22, RES, { bay: 3.6, kind: (s) => (s === 'S' ? 'end' : s === 'E' ? 'grid' : 'none') });
      crown(b, A, rect(A, bar), top, 6.4);
      // The stair front beside it: blank but for one slit, as high as the shaft.
      shaft(b, A, rect(A, [17.5, 23.2, 104, 115.8]), t, 22, RES, { crown: 5.6, kind: (s) => (s === 'N' ? 'end' : s === 'S' ? 'grid' : 'blank') });
      shaft(b, A, rect(A, [13.8, 17.5, 104, 109.2]), t, 18, RES, { crown: 3.6, kind: (s) => (s === 'W' ? 'grid' : 'blank') });
      shaft(b, A, rect(A, stub), t, 13, RES, { crown: 2, kind: (s) => (s === 'E' ? 'end' : s === 'W' ? 'none' : 'blank') });
      skyGardens(b, A, [18.6, 23.2, 99.6, 104], 'S', t, 20, 2);
      skyGardens(b, A, [14, 17.5, 109.2, 114.2], 'W', t, 18, 2);
      // The wall behind the terraces lies in shade between white frames.
      const slot = new Wall(b, A.at(17.5, 115.8), A.at(17.5, 109.2));
      slot.quad(0.3, slot.L, t, t + 19 * RES, 0.06, SHADE, 'far');
      for (const [u, v] of [[14.2, 109.6], [14.2, 113.9], [17.2, 113.9]] as const) b.prism(A.rect(u - 0.2, u + 0.2, v - 0.2, v + 0.2), t, t + 18 * RES, NC.band, { reach: 'far', collide: false });
      for (const [u, v] of [[18.9, 99.9], [14.2, 113.9]] as const) {
        const c = A.at(u, v);
        b.column(c[0], c[1], 0.3, y - 2.5, t + 18 * RES, NC.band, 'far');
      }
      // Open steel frame left standing over the gardens.
      for (const v of [110, 114]) {
        const w = new Wall(b, A.at(14, v), A.at(17.5, v));
        w.box(0, w.L, top - 8.6, top - 8.4, -0.08, 0.08, NC.rail, 'mid');
        w.box(0, 0.16, t + 18 * RES, top - 8.4, -0.08, 0.08, NC.rail, 'mid');
      }
    }
    // Cendana, 13 storeys, standing over the college gate.
    {
      const A = NUSC,
        y = 14,
        t = y + 3 * LOW,
        lintel = 17.9;
      foot(b, A, [-20.6, 0.7, 58.5, 67.2], y, 4.6, { W: ['t', 'p', 's'], S: ['t', 's', 's'], N: ['c', 's', 's'], E: ['p', 's', 's'] }, 3, 4.2);
      // Upper floors carried across the two-bay portal.
      const over = A.rect(-24.7, -13, 67.2, 80.1);
      b.prism(over, lintel, t, NC.wall, { bottom: CEILING, top: NC.deck, reach: 'always' });
      faces(b, A, over, (w, side) => {
        if (side === 'S') return;
        w.box(0, w.L, lintel - 0.1, lintel + 0.35, 0, 0.3, NC.band, 'far');
        for (const x of [0, w.L / 2 - 0.35, w.L - 0.7]) w.box(x, x + 0.7, lintel, t, 0, 0.24, NC.band, 'far');
        for (const k of [1, 2]) {
          const f = y + k * LOW + (k === 1 ? 0.3 : 0);
          if (k === 2) w.shelf(0, w.L, f - 0.5, f + 0.14, 0, 0.32, NC.band, 'far');
          for (const c of side === 'W' ? [0.17, 0.36, 0.64, 0.83] : [0.25, 0.75]) hoodedAt(w, w.L * c, f + 0.95);
        }
        w.box(0, w.L, t - 0.35, t + 0.1, 0, 0.34, NC.band, 'far');
      });
      b.prism(A.rect(-24.7, -13, 78.6, 80.1), 11.5, lintel, NC.wall, { reach: 'always' });
      // Deep white frame round both bays: a jamb on the right too, and a thin wall between the bays set well back (1872626345)
      b.prism(A.rect(-24.7, -21.6, 67.2, 68.3), 11.5, lintel, NC.wall, { reach: 'always' });
      for (const [v0, v1] of [[67.1, 68.4], [78.5, 80.1]] as const) b.prism(A.rect(-25, -24.6, v0, v1), 11.5, lintel + 0.35, NC.band, { reach: 'far' });
      b.prism(A.rect(-25, -24.6, 67.1, 80.1), lintel - 0.35, lintel + 0.35, NC.band, { bottom: CEILING, reach: 'far' });
      b.prism(A.rect(-20.4, -13.4, 72.8, 73.1), 11.5, lintel, CEILING, { reach: 'always' });
      b.prism(A.rect(-24.7, -11, 67.2, 78.6), 11.2, 13.12, NC.brown, { reach: 'mid' });
      // The far side of the portal: a plain wall with two square openings on to the court.
      b.prism(A.rect(-13.4, -13, 67.2, 78.6), 16.6, lintel, PORTAL, { reach: 'far' });
      for (const v of [67.2, 72.4, 77.8]) b.prism(A.rect(-13.4, -13, v, v + 0.9), 11.5, 16.6, PORTAL, { reach: 'far' });
      const jamb = new Wall(b, A.at(-24.7, 78.6), A.at(-13, 78.6));
      // A small red mark stands over the name; its words cannot be read in the photo.
      jamb.quad(0.75, 1.75, 15.75, 15.88, 0.03, NC.red, 'near');
      jamb.text('Cendana', 0.7, 15.35, 0.3, 0.03, NC.ink, 'mid');
      jamb.text('College', 0.7, 14.9, 0.3, 0.03, NC.ink, 'mid');
      jamb.box(4.2, 11.6, 13.1, 17.5, 0, 0.06, NC.band, 'mid');
      const front = new Wall(b, A.at(-22.6, 78.6), A.at(-22.6, 67.2));
      // The gate stands open in the left bay; a railed hedge fills the right one.
      front.box(0, 0.12, 13.1, 15.4, 0, 0.12, NC.rail, 'mid', true);
      front.box(4.9, 5.02, 13.1, 15.4, 0, 0.12, NC.rail, 'mid', true);
      front.box(0, 5, 15.35, 15.5, 0, 0.12, NC.rail, 'mid');
      for (let i = 0; i < 9; i++) front.box(3.6 + i * 0.16, 3.64 + i * 0.16, 13.15, 15.3, -0.4, -0.36, NC.rail, 'near');
      for (let i = 0; i < 32; i++) front.box(6 + i * 0.17, 6.04 + i * 0.17, 13.1, 15.1, 0.02, 0.06, NC.rail, 'near');
      front.box(5.9, 11.4, 13.1, 14.5, -1.2, -0.1, NC.plant, 'mid', true);
      // Three shafts step down from the road: the tall one with rooms on the road, the stair core, the lower one on the court.
      shaft(b, A, rect(A, [-24.7, -13, 67.2, 80.1]), t, 9, RES, { crown: 5, bay: 4, kind: (s) => (s === 'S' ? 'none' : s === 'N' ? 'end' : 'grid') });
      shaft(b, A, rect(A, [-20.6, -13, 58.5, 67.2]), t, 10, RES, { crown: 1.4, kind: (s) => (s === 'S' ? 'end' : s === 'N' ? 'none' : 'blank') });
      shaft(b, A, rect(A, [-13, 0.7, 58.5, 69.3]), t, 7, RES, { crown: 3.4, kind: (s) => (s === 'W' ? 'none' : 'grid') });
    }
    // Elm, 24 storeys.
    {
      const A = NUSC,
        y = 8.2,
        t = y + 3 * LOW,
        west: Rect = [27.2, 40.6, -82.5, -72.7],
        west2: Rect = [23.2, 27.2, -82.5, -72.7],
        south: Rect = [40.6, 50.7, -91.8, -74.7],
        nw: Rect = [35.5, 44.6, -74.7, -62.8],
        ne: Rect = [52.6, 57, -74.7, -62.8],
        ne2: Rect = [57, 60, -73.6, -63.8],
        core: Rect = [44.6, 52.6, -74.7, -65.6];
      foot(b, A, [23.2, 40.6, -82.5, -72.7], y, 2, { N: ['p', 'p', 'p'], S: ['w', 's', 's'], W: ['c', 'c', 'c'] });
      foot(b, A, south, y, 2, { W: ['w', 's', 's'], S: ['c', 's', 's'], E: ['w', 's', 's'] });
      foot(b, A, [35.5, 60, -74.7, -62.8], y, 2, { N: ['s', 's', 's'], E: ['c', 's', 's'], S: ['w', 's', 's'] });
      shaft(b, A, rect(A, west), t, 20, RES, { crown: 2.8, kind: (s) => (s === 'E' ? 'none' : s === 'W' ? 'end' : 'grid') });
      shaft(b, A, rect(A, west2), t, 11, RES, { crown: 2.2, kind: (s) => (s === 'E' ? 'none' : s === 'W' ? 'end' : 'grid') });
      shaft(b, A, rect(A, south), t, 21, RES, { crown: 3.2, kind: (s) => (s === 'N' ? 'none' : s === 'S' ? 'end' : 'grid') });
      shaft(b, A, rect(A, nw), t, 21, RES, { crown: 2.6, kind: (s) => (s === 'N' || s === 'W' ? 'grid' : 'none') });
      shaft(b, A, rect(A, ne), t, 20, RES, { crown: 2.6, kind: (s) => (s === 'W' ? 'none' : s === 'E' ? 'end' : 'grid') });
      shaft(b, A, rect(A, ne2), t, 13, RES, { crown: 2.2, kind: (s) => (s === 'W' ? 'none' : s === 'E' ? 'end' : 'blank') });
      b.prism(rect(A, core), t, t + 22.4 * RES, NC.wall, { top: NC.deck, reach: 'always' });
      const back = new Wall(b, A.at(52.6, -65.6), A.at(44.6, -65.6));
      back.quad(0.2, back.L - 0.2, t, t + 21 * RES, 0.03, NC.dark, 'far');
      skyGardens(b, A, [44.6, 52.6, -65.6, -62.2], 'N', t, 21, 1, true);
    }
    // Saga, 21 storeys.
    {
      const A = SAGA,
        y = 10.6,
        t = y + 3 * LOW,
        bar: Rect = [20, 30.4, -179.2, -163.1],
        arm: Rect = [9.6, 23.3, -188.7, -179.2],
        link: Rect = [20, 28.8, -184.9, -179.2];
      foot(b, A, bar, y, 2.6, { E: ['w', 's', 's'], N: ['c', 's', 's'], W: ['w', 's', 's'] });
      foot(b, A, arm, y, 3, { S: ['w', 's', 's'], E: ['v', 'v', 'v'], N: ['c', 's', 's'] });
      foot(b, A, link, y, 2.6, { E: ['q', 'y', 'y'], S: ['v', 'v', 'v'] }, 3, 2.9);
      shaft(b, A, rect(A, bar), t, 19, RES, { crown: 4.2, kind: (s) => (s === 'N' || s === 'S' ? 'end' : 'grid') });
      shaft(b, A, rect(A, arm), t, 16, RES, { crown: 3, kind: (s) => (s === 'E' || s === 'W' ? 'end' : 'grid') });
      shaft(b, A, rect(A, link), t, 16, RES, { kind: (s) => (s === 'E' ? 'end' : s === 'S' ? 'blank' : 'none') });
    }
    // Saga, 18 storeys.
    {
      const A = SAGA,
        y = 6.2,
        t = y + 3 * LOW,
        bar: Rect = [-41.7, -28.7, -185, -164.7],
        arm: Rect = [-36.2, -17.8, -189.6, -179.2];
      foot(b, A, bar, y, 2, { W: ['w', 's', 's'], E: ['w', 's', 's'], N: ['c', 's', 's'], S: ['c', 'c', 'c'] });
      foot(b, A, arm, y, 2, { S: ['w', 's', 's'], N: ['c', 's', 's'], W: ['t', 't', 't'] });
      const top = shaft(b, A, rect(A, bar), t, 13, RES, { crown: 3.8, kind: (s) => (s === 'S' || s === 'N' ? 'end' : 'grid') });
      shaft(b, A, rect(A, arm), t, 12, RES, { crown: 2.8, kind: (s) => (s === 'W' || s === 'E' ? 'end' : 'grid') });
      const w = new Wall(b, A.at(-41.7, -171), A.at(-41.7, -178));
      w.quad(0, w.L, t, top - 1, 0.62, NC.dark, 'far');
      skyGardens(b, A, [-43.6, -42.3, -178, -171], 'W', t, 13, 1);
      // Climbers on cables up the blank link wall behind.
      const c = new Wall(b, A.at(-17.8, -181), A.at(-17.8, -188.5));
      for (let i = 0; i < 6; i++) c.box(i * 1.3 + 0.4, i * 1.3 + 0.43, y, y + 3 * LOW, 0.5, 0.53, NC.rail, 'near');
    }
  },
});
const hoodedAt = (w: Wall, c: number, y: number) => {
  w.quad(c - 0.62, c + 0.62, y, y + 1.65, 0.03, NC.glass, 'far');
  w.quad(c - 0.03, c + 0.03, y, y + 1.65, 0.05, NC.frame, 'near');
  w.shelf(c - 0.75, c + 0.75, y + 1.63, y + 1.72, 0, 0.6, NC.hood, 'mid');
};
