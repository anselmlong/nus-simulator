import { clean, defineBuilding, dist2, offset, surf, type Builder, type P2, type Ring } from '../../bake/builder.ts';
import { openGlazing, Plane } from '../parts.ts';

/**
 * Medicine+Science Library from outside. The corner of Medical Drive and Lower Kent Ridge Road is a four-storey drum:
 * light slab rings, grey blades with a panel beside each, tall windows between. Every second blade carries a strip of
 * warm light over the full height. The hall inside is library-atrium.ts, which bores its own way in.
 */
const Y = 13.4,
  STOREY = 4.7,
  RINGS = [Y + STOREY, Y + 2 * STOREY, Y + 3 * STOREY],
  TOP = Y + 4 * STOREY + 0.5,
  C: P2 = [612.5, -27.3],
  /** Middle of the doors, degrees from east towards south: on the line of the hall. */
  DOOR = 21.4,
  STEP = 12;

const S = {
  slab: surf('metal', '#B4B8BE'),
  blade: surf('metal', '#9DA2AA'),
  panel: surf('metal', '#A9ADB3'),
  panelLow: surf('metal', '#9A9FA6'),
  joint: surf('metal', '#7E838A'),
  frame: surf('metal', '#25282C'),
  glass: surf('glass', '#27454D'),
  glassLow: surf('glass', '#2F5A5C'),
  strip: surf('sign', '#FFE0BC'),
  soffit: surf('metal', '#8A8F96'),
  deck: surf('membrane', '#90928F'),
  letter: surf('sign', '#F4F5F2'),
  warm: surf('sign', '#E9DDC2'),
  floor: surf('paver', '#C9C3B6'),
  steel: surf('metal', '#A9AEB2'),
  bollard: surf('metal', '#8E9396'),
};

/** The drum bulges a little less towards Lower Kent Ridge Road, where the footpath passes. */
const drum = (deg: number, d = 0): P2 => {
  const a = (deg * Math.PI) / 180,
    r = 22.4 - (deg < 0 ? 2.3 * Math.sin(-2 * a) : 0) + d;
  return [C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r];
};
const FIRST = DOOR + 1.5 * STEP + 4 * STEP, // 87.4: due south
  drumPts = Array.from({ length: 16 }, (_, i) => FIRST - i * STEP).filter((d) => d > -92);
/** Whole outline, left to right as seen from outside. */
const straight: P2[] = [[613.39, -50.18], [598.33, -60.93], [574.74, -74.81], [572.95, -70.03], [569.81, -70.62], [567.28, -63.76], [590.86, -45.7], [589.67, -42.57], [581.75, -45.25], [580.15, -41.13], [578.92, -37.94], [586.38, -35.1], [585.04, -31.82], [556.68, -42.27], [552.65, -31.07], [553.1, -28.09], [555.2, -25.44]];
const fine: P2[] = clean([...Array.from({ length: 45 }, (_, i) => drum(FIRST - (i * (FIRST + 90)) / 44)), ...straight]);

/** One bay: blade, panel, window, for three upper floors; column and set-back glass on the ground. */
function bay(b: Builder, w: Plane, lit: boolean, doors: boolean) {
  const L = w.len,
    p0 = 0.17,
    p1 = Math.min(1.55, L * 0.32);
  const heads = [...RINGS, TOP - 0.3];
  for (let k = 0; k < 3; k++) {
    const y0 = heads[k] + 0.2,
      y1 = heads[k + 1] - 0.24;
    w.rect(b, p0, p1, y0, y1, -0.5, S.panel);
    w.quad(b, [[p1, y0, -0.5], [p1, y1, -0.5], [p1, y1, -0.78], [p1, y0, -0.78]], S.panelLow, 'mid', [w.t[0], 0, w.t[1]]);
    w.rect(b, p0, p1, (y0 + y1) / 2, (y0 + y1) / 2 + 0.025, -0.485, S.joint, 'near');
    w.rect(b, p1, L + 0.05, y0, y1, -0.78, S.glass);
    const n = 3,
      a = p1,
      gw = L - a;
    for (let i = 0; i <= n; i++) {
      const u = i === 0 ? a + 0.05 : a + gw * [0, 0.2, 0.6, 1][i] - (i === n ? 0.05 : 0);
      w.bar(b, u - 0.045, u + 0.045, y0, y1, -0.78, -0.68, S.frame, 'mid');
    }
    w.bar(b, a, L, y0, y0 + 0.1, -0.78, -0.68, S.frame, 'near');
    w.bar(b, a, L, y1 - 0.1, y1, -0.78, -0.68, S.frame, 'near');
    w.bar(b, a, L, y0 + 1, y0 + 1.05, -0.78, -0.7, S.frame, 'near');
  }
  // Blade in one piece up the building; it hangs a metre below the first ring.
  const foot = lit && !doors ? Y + 0.3 : RINGS[0] - 1.15;
  w.bar(b, 0, p0, foot, TOP - 0.3, -0.8, 0.4, S.blade, 'far');
  if (lit) w.bar(b, 0, p0, foot, TOP - 0.32, 0.4, 0.47, S.strip, 'always');
  if (doors) return;
  w.bar(b, p0, p1, Y - 3, RINGS[0] - 0.24, -1.2, -0.5, S.panelLow, 'far');
  w.rect(b, -0.1, L + 0.1, Y - 3, RINGS[0] - 0.24, -1.5, S.glassLow);
  for (const f of [0.38, 0.62, 0.86]) w.bar(b, L * f - 0.04, L * f + 0.04, Y - 1, RINGS[0] - 0.24, -1.5, -1.4, S.frame, 'near');
  w.bar(b, 0, L, Y + 2.9, Y + 2.98, -1.5, -1.42, S.frame, 'near');
}

const DOORS = [DOOR - 1.5 * STEP, DOOR + 1.5 * STEP];
const arc = (d: number, a0: number, a1: number, n: number): P2[] => Array.from({ length: n + 1 }, (_, i) => drum(a0 + ((a1 - a0) * i) / n, d));

export default defineBuilding({
  id: 'medicine-library',
  replaces: ['w141913116'],
  sources: [
    'realism refs medicine-science-library/01 (NUS Libraries page, dusk): four-storey drum, three slab rings and a wider top one, blades with a panel beside each at 12 degrees, light strips on every second blade, MEDICINE+SCIENCE LIBRARY in white capitals on a flat canopy over the doors, all windows and bays',
    'realism refs medicine-science-library/08 (KartaView, 26 July 2022): the drum in daylight during the works; blades hang below the first ring, ground-floor glass stands back between grey piers; colour of the panels',
    'realism refs medicine-science-library/09 (KartaView, 7 July 2022): the straight wing along Lower Kent Ridge Road as high as the drum; it was under netting',
    'OSM w141913116 footprint',
  ],
  guesses: [
    'the doors face the way the hall runs (east-south-east); photo 01 has no position',
    'storeys of 4.7 m, scaled from the drum: 22.4 m radius against its width in photo 01',
    'the drum is drawn out to its full curve on the north-east, past the 2019 footprint, because photo 01 shows both halves alike',
    'the straight wing, the south wall and the west side repeat the drum bay; no photo shows them finished',
    'roof: flat, no plant shown',
  ],
  grades: [
    { ring: clean([[612, -52], [626, -44.5], [634.5, -34], [636.6, -26], [636.4, -14], [630, -7.5], [622, -6.5], [610, -20]]), y: Y - 0.12, falloff: 2.4 },
  ],
  paving: [{ ring: clean([...arc(-1, DOOR + 26, DOOR - 26, 8), [636.8, -31], [637, -9], [631, -5]]), kind: 'brick' }],
  clearTrees: [clean([[634, -41], [641, -41], [641, -33], [634, -33]])],
  build(b) {
    const low = Y - 3,
      core = offset(fine, -1.6),
      lobby = clean([...arc(-1.55, DOORS[0], DOORS[1], 6), ...arc(-7, DOORS[1], DOORS[0], 6)]);
    // Shell behind the bays. The ground floor is notched for the entrance lobby.
    const body = clean(shellWithLobby());
    b.prism(body, low, RINGS[0] - 0.1, S.panelLow, { top: false });
    b.prism(core, RINGS[0] - 0.2, TOP - 0.2, S.panelLow, { top: S.deck });
    const inner = offset(fine, -2.2);
    RINGS.forEach((y) => b.prism(offset(fine, 0.22), y - 0.26, y + 0.2, S.slab, { holes: [inner], bottom: S.soffit, collide: false, occlude: y === RINGS[0] }));
    b.prism(offset(fine, 0.75), TOP - 0.34, TOP + 0.16, S.slab, { holes: [offset(fine, -1.8)], bottom: S.soffit, collide: false });
    b.floor(fine, TOP);

    // Drum bays, south to north, then the straight sides in bays of the same width.
    drumPts.slice(0, -1).forEach((d, i) => {
      const mid = d - STEP / 2;
      bay(b, new Plane(drum(d), drum(d - STEP)), i % 2 === 1, mid > DOORS[0] && mid < DOORS[1]);
    });
    const rest: P2[] = [drum(drumPts[drumPts.length - 1]), ...straight, drum(FIRST)];
    let k = 1;
    for (let i = 0; i + 1 < rest.length; i++) {
      const w = new Plane(rest[i], rest[i + 1]);
      if (w.len < 3.2 || isPorch(rest[i], rest[i + 1])) {
        w.rect(b, 0, w.len, low, TOP - 0.3, -0.02, S.panel);
        for (const y of [Y + 2.4, ...RINGS.map((r) => r + 2.3)]) w.rect(b, 0, w.len, y, y + 0.025, -0.005, S.joint, 'near');
        continue;
      }
      const n = Math.max(1, Math.round(w.len / 4.7));
      for (let j = 0; j < n; j++) bay(b, new Plane(w.xz((j * w.len) / n), w.xz(((j + 1) * w.len) / n)), k++ % 2 === 0, false);
    }

    // The west porch leads into the hall of library-atrium.ts: clear the shell behind it, which stands 1.5 m in.
    const porch: P2 = [580.35, -41.6],
      [ux, uz] = [Math.cos((DOOR * Math.PI) / 180), Math.sin((DOOR * Math.PI) / 180)];
    b.bore([[0.6, -3.6], [8.9, -3.6], [8.9, 3.6], [0.6, 3.6]].map(([u, v]): P2 => [porch[0] + ux * u - uz * v, porch[1] + uz * u + ux * v]), Y - 0.05, Y + 3.2);

    // Entrance lobby: glass you can see through, warm light, open doors in the middle bay.
    b.prism(lobby, low, Y, S.floor);
    b.prism(lobby, RINGS[0] - 0.5, RINGS[0] - 0.3, S.warm, { bottom: S.warm, collide: false });
    const back = arc(-6.95, DOORS[1], DOORS[0], 6);
    for (let i = 0; i + 1 < back.length; i++) {
      const w = new Plane(back[i], back[i + 1]);
      w.rect(b, 0, w.len, Y, RINGS[0] - 0.5, 0, S.warm);
      if (i === 1 || i === 4) {
        w.rect(b, 0.5, w.len - 0.5, Y, Y + 2.6, 0.02, S.glassLow, 'mid');
        w.bar(b, w.len / 2 - 0.04, w.len / 2 + 0.04, Y, Y + 2.6, 0, 0.05, S.frame, 'near');
      }
    }
    for (const d of DOORS) {
      const [p, q] = [drum(d, -1.5), drum(d, -7)],
        w = d === DOORS[0] ? new Plane(q, p) : new Plane(p, q);
      w.rect(b, 0, w.len, Y, RINGS[0] - 0.3, 0, S.warm);
      b.barrier([p, q], Y, RINGS[0]);
    }
    const g = arc(-1.5, DOORS[1], DOORS[0], 15);
    openGlazing(b, g.slice(0, 7), Y, RINGS[0] - 0.3, { fin: S.frame, width: 0.08, inward: 0.12 });
    openGlazing(b, g.slice(9), Y, RINGS[0] - 0.3, { fin: S.frame, width: 0.08, inward: 0.12 });
    for (let i = 0; i + 1 < g.length; i++) {
      const w = new Plane(g[i], g[i + 1]);
      w.bar(b, 0, w.len, Y + 2.7, Y + 2.82, -0.1, 0, S.frame, 'mid');
      w.bar(b, 0, w.len, RINGS[0] - 0.4, RINGS[0] - 0.24, -0.12, 0.02, S.frame, 'mid');
    }
    for (const d of [DOOR + 6, DOOR - 6, DOOR + 18, DOOR - 18]) {
      const w = new Plane(drum(d + 1.7), drum(d - 1.7));
      w.bar(b, 0, w.len, low, RINGS[0] - 0.24, -1.3, -0.5, S.panelLow, 'far');
      b.barrier([w.xz(0, -1.3), w.xz(0, -0.5), w.xz(w.len, -0.5), w.xz(w.len, -1.3)], Y - 1, Y + 4, true);
    }

    // Flat canopy with the name standing on it.
    const t = new Plane(drum(DOOR + 17.5), drum(DOOR - 17.5)),
      c = clean([t.xz(-0.2, -0.6), t.xz(t.len + 0.2, -0.6), t.xz(t.len + 0.2, 2.5), t.xz(-0.2, 2.5)]);
    b.prism(c, Y + 3.72, Y + 3.9, S.slab, { bottom: S.soffit, collide: false });
    // White capitals 0.58 m high fill four fifths of it.
    b.text('MEDICINE+SCIENCE LIBRARY', { at: t.p(1.6, Y + 3.94, 2.3), along: t.t, height: 0.58, surface: S.letter, font: 'helvetiker_bold', depth: 0.1, spacing: 0.98, reach: 'far' });
    for (const u of [2.2, 4.4, 9.4, 11.6]) {
      const p = t.xz(u, 5.6);
      b.column(p[0], p[1], 0.09, Y - 0.4, Y + 0.95, S.bollard, 'near');
    }

    b.tree({ x: 637.4, z: -36.6, radius: 7.6, species: 'raintree' });
    for (const [x, z, r] of [[620.5, -1.6, 2.6], [626.5, -3.4, 2.4]] as const) b.tree({ x, z, radius: r, species: 'broadleaf' });
  },
});

function isPorch(a: P2, c: P2) {
  const m: P2 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
  return dist2(m, [581, -41.5]) < 9.5;
}
function shellWithLobby(): Ring {
  const ring = offset(fine, -1.55),
    a0 = DOORS[0],
    a1 = DOORS[1],
    ang = (p: P2) => (Math.atan2(p[1] - C[1], p[0] - C[0]) * 180) / Math.PI,
    onDrum = (p: P2) => dist2(p, C) > 19 && dist2(p, C) < 23 && p[0] > 618,
    kept = ring.filter((p) => !(onDrum(p) && ang(p) > a0 - 1 && ang(p) < a1 + 1)),
    // `clean` runs with growing angle here, so the notch goes in from the low side to the high side.
    at = kept.findIndex((p, i) => {
      const q = kept[(i + 1) % kept.length];
      return onDrum(p) && onDrum(q) && ang(p) < a0 && ang(q) > a1;
    });
  if (at < 0) throw new Error('library: no place for the lobby');
  return [...kept.slice(0, at + 1), drum(a0, -1.55), ...arc(-7, a0, a1, 6), drum(a1, -1.55), ...kept.slice(at + 1)];
}
