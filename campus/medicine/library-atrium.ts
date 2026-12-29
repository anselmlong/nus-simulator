import { defineBuilding, surf, type Builder, type P2, type P3 } from '../../bake/builder.ts';
import { Frame } from '../central/kit.ts';
import { ceiling, Face, lamps, partition, room } from '../rooms/kit.ts';

/**
 * The atrium of the Medicine+Science Library: a white hall four storeys high, timber bands between rows of windows on
 * both sides, a white spiral stair at the far end. A looks in from the main entrance: u inwards, v to the right.
 */
const A = new Frame((Math.atan2(2.9, 7.4) * 180) / Math.PI, [580.35, -41.6]);
const Y = 13.4,
  TOP = Y + 12.6,
  U0 = 9,
  U1 = 43,
  NAVE = 5.2,
  AISLE = 8.2,
  LOW = Y + 3.6;
const WHITE = surf('render', '#eceae4'),
  FLOOR = surf('paver', '#cbbfae'),
  OAK = surf('timber', '#8f5a3c'),
  FRAME = surf('metal', '#2b2c2e'),
  PANE = surf('glass', '#7e94a0'),
  GLASS = surf('glass', '#a9bcc2'),
  STRIP = surf('sign', '#fff3d8'),
  SEAT = surf('render', '#c9ab84'),
  LEAF = surf('hedge', '#2f5b34'),
  BLACK = surf('render', '#232427');

/** Three timber bands with windows between, drawn on the side of the wall that faces the hall. */
function bands(b: Builder, f: Face, bay: number) {
  const rows: [number, number, 'oak' | 'window' | 'white'][] = [[3.6, 4.1, 'white'], [4.1, 5.9, 'oak'], [5.9, 7.3, 'window'], [7.3, 9.4, 'oak'], [9.4, 11, 'window'], [11, 12.6, 'white']];
  for (const [lo, hi, kind] of rows) {
    if (kind !== 'window') {
      f.panel(0, f.L, Y + lo, Y + hi, kind === 'oak' ? OAK : WHITE, 0.01, 'mid');
      continue;
    }
    f.panel(0, f.L, Y + lo, Y + hi, PANE, -0.12, 'mid');
    f.box(0, f.L, Y + lo, Y + lo + 0.06, -0.12, 0.04, FRAME);
    for (let s = 0.03; s < f.L; s += bay) f.box(s - 0.03, s + 0.03, Y + lo, Y + hi, -0.1, 0.03, FRAME);
  }
}

function spiral(b: Builder, c: P2) {
  const N = 40,
    turns = 2.5,
    r = 2.1,
    rise = TOP - Y - 0.4;
  const p = (i: number, rr: number, dy: number): P3 => {
    const a = (i / N) * turns * 2 * Math.PI + 2;
    return [c[0] + Math.cos(a) * rr, Y + 0.1 + (i / N) * rise + dy, c[1] + Math.sin(a) * rr];
  };
  for (let i = 0; i < N; i++) {
    const m = (((i + 0.5) / N) * turns * 2 * Math.PI) + 2,
      n: P3 = [Math.cos(m), 0, Math.sin(m)];
    // Solid parapets inside and out, and the soffit between them.
    b.face([p(i, r, -0.2), p(i + 1, r, -0.2), p(i + 1, r, 1.1), p(i, r, 1.1)], n, WHITE, 'mid');
    b.face([p(i, r - 0.08, 0), p(i + 1, r - 0.08, 0), p(i + 1, r - 0.08, 1.1), p(i, r - 0.08, 1.1)], [-n[0], 0, -n[2]], WHITE, 'near');
    b.face([p(i, r, 1.1), p(i + 1, r, 1.1), p(i + 1, r - 0.08, 1.1), p(i, r - 0.08, 1.1)], [0, 1, 0], WHITE, 'near');
    b.face([p(i, 0.5, -0.2), p(i + 1, 0.5, -0.2), p(i + 1, r, -0.2), p(i, r, -0.2)], [0.9, -0.4, 0], WHITE, 'near');
    b.face([p(i, 0.5, 0), p(i + 1, 0.5, 0), p(i + 1, r, 0), p(i, r, 0)], [0, 1, 0], FLOOR, 'near');
    b.face([p(i, 0.5, -0.2), p(i + 1, 0.5, -0.2), p(i + 1, 0.5, 1), p(i, 0.5, 1)], [-n[0], 0, -n[2]], WHITE, 'near');
  }
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * 2 * Math.PI;
    b.box([c[0] + Math.cos(a) * 0.42, Y, c[1] + Math.sin(a) * 0.42], [0.07, TOP - Y, 0.07], k % 2 ? STRIP : WHITE, { reach: 'near' });
  }
  const ring = Array.from({ length: 12 }, (_, i): P2 => [c[0] + Math.cos((i * Math.PI) / 6) * r, c[1] + Math.sin((i * Math.PI) / 6) * r]);
  b.barrier(ring, Y, TOP - 0.1, true);
}

export default defineBuilding({
  id: 'medicine-library-atrium',
  replaces: [],
  sources: [
    'commons.wikimedia.org File:Atrium of Medicine+Science Library.jpg (2023, NoPhysicist, CC BY-SA 4.0), also .audit/dossiers/medicine/msl-01.jpg: the hall from its near end, bands, columns with light strips, spiral stair, fans, tables, glazed far end',
    'OSM entrance nodes n11153264936 (main) and n11153264933 on the porch of w141913116; levels',
  ],
  guesses: [
    'the hall runs straight in from the main entrance; its length, width and height are read from the perspective of one photo',
    'rooms off the hall, its far doors and the spiral stair are shut or cannot be climbed',
    'floor level 13.4 m, from the ground at the entrance',
  ],
  grades: [{ ring: A.rect(-1.5, -11, U1 + 3, 11), y: Y - 0.12, falloff: 1.5 }],
  build() {},
  after(b) {
    const look = { y0: Y, floor: FLOOR, wall: WHITE, ceiling: WHITE };
    // Through the porch.
    b.bore(A.rect(-0.8, -1.8, 0.8, 1.8), Y - 0.05, Y + 2.7);
    room(b, A.rect(0.35, -3.6, U0 - 0.2, 3.6), { ...look, y1: Y + 3.2, gaps: { 1: 'open', 3: [{ from: 1.8, to: 5.4, head: 2.7 }] } });
    b.floor(A.rect(-0.6, -1.8, 0.4, 1.8), Y);
    b.prism(A.rect(-0.6, -1.8, 0.4, 1.8), Y - 0.2, Y, FLOOR, { reach: 'mid', collide: false, occlude: false });
    lamps(b, A.ring([[2.5, -1.8], [2.5, 1.8], [6, -1.8], [6, 1.8]]), Y + 3.2, 0.3, 0.3, A.yaw);

    // Floor, aisles and the tall nave.
    const all = A.rect(U0, -AISLE, U1, AISLE);
    b.prism(all, Y - 0.12, Y, FLOOR, { reach: 'mid', collide: false, occlude: false, bottom: false });
    b.floor(all, Y);
    const well = A.at(U1 - 5.5, -NAVE + 2.6);
    ceiling(b, A.rect(U0, -NAVE, U1, NAVE), TOP, WHITE);
    for (const s of [-1, 1]) {
      ceiling(b, s < 0 ? A.rect(U0, -AISLE, U1, -NAVE) : A.rect(U0, NAVE, U1, AISLE), LOW, WHITE);
      const [p, q] = [A.at(U0, s * AISLE), A.at(U1, s * AISLE)],
        wall = s < 0 ? new Face(b, p, q) : new Face(b, q, p),
        nave = s < 0 ? new Face(b, A.at(U0, -NAVE), A.at(U1, -NAVE)) : new Face(b, A.at(U1, NAVE), A.at(U0, NAVE)),
        inward = wall.n[0] * A.v[0] * s + wall.n[1] * A.v[1] * s < 0;
      const F = inward ? wall : new Face(b, s < 0 ? q : p, s < 0 ? p : q),
        G = inward ? nave : new Face(b, nave.at(nave.L), nave.at(0));
      partition(b, p, q, Y - 0.2, LOW, WHITE, { shift: s < 0 ? 1 : -1 });
      partition(b, A.at(U0, s * NAVE), A.at(U1, s * NAVE), LOW, TOP, WHITE, { shift: s < 0 ? 1 : -1, thick: 0.4 });
      // Glazed rooms off the aisles, shut.
      for (let u = 1.2; u + 4 < F.L; u += 5.6) {
        F.panel(u, u + 4, Y, Y + 2.7, GLASS, 0.02);
        for (const k of [0, 1, 2, 3, 4]) F.box(u + k - 0.03, u + k + 0.03, Y, Y + 2.7, 0, 0.05, FRAME);
        F.box(u, u + 4, Y + 2.1, Y + 2.16, 0, 0.05, FRAME);
      }
      bands(b, G, 1.55);
      for (let k = 0; k <= 5; k++) {
        const u = U0 + 1.2 + k * 6.3,
          [x, z] = A.at(u, s * (NAVE - 0.1));
        b.box([x, Y, z], [1, TOP - Y, 0.9], WHITE, { yaw: A.yaw, reach: 'mid', collide: true });
        const [lx, lz] = A.at(u - 0.56, s * (NAVE - 0.45));
        b.box([lx, Y + 0.1, lz], [0.06, TOP - Y - 0.4, 0.06], STRIP, { yaw: A.yaw, reach: 'near' });
        if (k < 5 && k !== 0) dine(b, u + 3.1, s * (NAVE + 0.6));
        if (k < 5) plant(b, A.at(u + 1.1, s * (NAVE - 0.3)));
      }
    }
    // Near end over the porch, and the far end: glazed below, bands above.
    partition(b, A.at(U0, -AISLE), A.at(U0, AISLE), Y - 0.2, TOP, WHITE, { shift: 0, gaps: [{ from: AISLE - 3.6, to: AISLE + 3.6, head: 3.4 }] });
    partition(b, A.at(U1, -AISLE), A.at(U1, AISLE), Y - 0.2, TOP, WHITE, { shift: 0, thick: 0.3 });
    const e = new Face(b, A.at(U1 - 0.16, -NAVE), A.at(U1 - 0.16, NAVE)),
      end = e.n[0] * A.u[0] + e.n[1] * A.u[1] < 0 ? e : new Face(b, e.at(e.L), e.at(0));
    bands(b, end, 1.55);
    end.panel(0.2, end.L - 0.2, Y, Y + 2.8, surf('glass', '#3f5f52'), 0.02, 'mid');
    for (let s = 0.2; s < end.L; s += 1.25) end.box(s - 0.03, s + 0.03, Y, Y + 2.8, 0, 0.06, FRAME);

    spiral(b, well);
    b.prism(Array.from({ length: 12 }, (_, i): P2 => [well[0] + Math.cos((i * Math.PI) / 6) * 2.3, well[1] + Math.sin((i * Math.PI) / 6) * 2.3]), TOP - 0.03, TOP - 0.01, surf('sign', '#cfe2ee'), { bottom: surf('sign', '#cfe2ee'), collide: false, occlude: false, reach: 'mid' });
    const lights: P2[] = [];
    for (let u = U0 + 2; u < U1 - 1; u += 3.1) for (const v of [-3.6, 0, 3.6]) lights.push(A.at(u, v));
    lamps(b, lights, TOP, 0.25, 0.25, A.yaw);
    lamps(b, [...Array(9).keys()].flatMap((k) => [A.at(U0 + 2 + k * 3.7, -6.7), A.at(U0 + 2 + k * 3.7, 6.7)]), LOW, 0.25, 0.25, A.yaw);
    for (const u of [18, 30]) {
      const [x, z] = A.at(u, 0);
      b.box([x, TOP - 1.3, z], [0.12, 1.3, 0.12], WHITE, { reach: 'near' });
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * 2 * Math.PI;
        b.box([x + Math.cos(a) * 0.95, TOP - 1.35, z + Math.sin(a) * 0.95], [1.5, 0.04, 0.16], WHITE, { yaw: a, reach: 'near' });
      }
    }
  },
});

function dine(b: Builder, u: number, v: number) {
  const [x, z] = A.at(u, v);
  b.box([x, Y + 0.7, z], [1.5, 0.05, 0.8], WHITE, { yaw: A.yaw, reach: 'near' });
  b.box([x, Y, z], [0.1, 0.7, 0.1], BLACK, { yaw: A.yaw, reach: 'near' });
  b.barrier([A.at(u - 0.75, v - 0.4), A.at(u + 0.75, v - 0.4), A.at(u + 0.75, v + 0.4), A.at(u - 0.75, v + 0.4)], Y, Y + 0.75, true);
  for (const du of [-0.4, 0.4])
    for (const s of [-1, 1]) {
      const [cx, cz] = A.at(u + du, v + s * 0.75),
        [bx, bz] = A.at(u + du, v + s * 0.96);
      b.box([cx, Y + 0.43, cz], [0.44, 0.04, 0.42], SEAT, { yaw: A.yaw, reach: 'near' });
      b.box([bx, Y + 0.47, bz], [0.44, 0.36, 0.03], SEAT, { yaw: A.yaw, reach: 'near' });
      for (const k of [-0.18, 0.18]) {
        const [lx, lz] = A.at(u + du + k, v + s * 0.78);
        b.box([lx, Y, lz], [0.03, 0.43, 0.3], BLACK, { yaw: A.yaw, reach: 'near' });
      }
    }
}
function plant(b: Builder, [x, z]: P2) {
  b.box([x, Y, z], [0.4, 0.45, 0.4], BLACK, { yaw: A.yaw, reach: 'near', collide: true });
  for (let k = 0; k < 4; k++) b.box([x + Math.cos(k * 1.7) * 0.18, Y + 0.6 + k * 0.28, z + Math.sin(k * 1.7) * 0.18], [0.5, 0.3, 0.45], LEAF, { yaw: k * 0.8, reach: 'near' });
}
