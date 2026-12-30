import { clean, defineBuilding, offset, surf, type Builder, type P2 } from '../../bake/builder.ts';
import { fanPalm, facet, louvres, Plane } from '../parts.ts';

/**
 * Centre for English Language Communication: nearly blank warm cream walls with a few slots, a green sheet-metal eave, and at
 * the corner of the service road a tall bay whose front is one full-height grey louvre.
 *
 * Measured on the 2023 street photo from (-585.9, -36.5) looking 114 degrees: louvre bay 8.4 m away, sign wall 15.4 m away,
 * eave 12.5 m above the eye. Our ground at the service doors is 2 m higher than the photo shows, so what stands on it is
 * raised by that much and the walls above keep their measured heights.
 */
const EAVE = 41,
  LEDGE = 31.2;

const S = {
  wall: surf('render', '#E0C79A'),
  low: surf('render', '#D3B988'),
  joint: surf('render', '#C4AA7A'),
  fascia: surf('metal', '#7FA79B'),
  soffit: surf('render', '#C9CDC6'),
  roof: surf('metal', '#8FA8A0'),
  louvre: surf('metal', '#7B8189'),
  back: surf('metal', '#474C53'),
  slot: surf('louvre', '#9AA0A3'),
  glass: surf('glass', '#33454D'),
  frame: surf('metal', '#C4D3DB'),
  door: surf('render', '#A9C3D0'),
  shutter: surf('metal', '#A9987F'),
  canopy: surf('metal', '#A5ABAC'),
  letter: surf('sign', '#EDEEEC'),
  plate: surf('sign', '#27305A'),
  sill: surf('render', '#A98B4E'),
  rail: surf('metal', '#C3C6C7'),
  palm: surf('hedge', '#5E7A3F'),
  bark: surf('timber', '#8E7B68'),
};

const SIGN = new Plane([-566.26, -43.47], [-570.62, -32.56]),
  BAY = new Plane([-578.8, -31.85], [-583.23, -18.99]),
  SIDE = new Plane([-574.65, -30.41], [-578.8, -31.85]);

export default defineBuilding({
  id: 'cde-celc',
  replaces: ['w140084916'],
  sources: [
    'realism refs sde2-celc/03 (KartaView, 9 March 2023, CC BY-SA): cream walls, slots, two-line sign, green eave, canopy, service doors, louvre bay with a window strip at its side, palms',
    'realism refs sde2-celc/06 (KartaView, 2019, CC BY-SA): cream wall at the north-west corner',
    'OSM w140084916: outline, 3 levels',
  ],
  guesses: [
    'east, north and south walls: the same cream render with a few slots',
    'roof pitch behind the eave',
    'the dark blue plate by the corner is too small to read and stands blank',
  ],
  clearTrees: [clean([[-586, -38], [-575, -42], [-567, -37], [-572, -30], [-584, -26]])],
  build(b, site) {
    const ring = clean(site.def('w140084916').poly),
      low = 23.5;
    b.prism(ring, low, EAVE, S.wall);
    roof(b, ring);
    ring.forEach((p, i) => {
      const w = Plane.edge(p, ring[(i + 1) % ring.length]);
      if (w.len < 6 || (w.n[0] < -0.8 && w.l[1] > -50)) return;
      // Unphotographed sides: joints and small slots only.
      for (const y of [31.7, 36.3]) w.rect(b, 0, w.len, y, y + 0.03, 0.015, S.joint, 'near');
      for (let u = 3; u < w.len - 2; u += 6.5) {
        w.rect(b, u, u + 1.6, 38.6, 39, 0.03, S.slot, 'mid');
        if (Math.round(u / 6.5) % 2) w.rect(b, u, u + 0.7, 32.6, 35.4, 0.03, S.glass, 'far');
      }
    });
    signWall(b);
    bay(b);
    planting(b, (x, z) => site.ground(x, z));
  },
});

function roof(b: Builder, ring: P2[]) {
  const out = offset(ring, 0.75),
    top = offset(ring, -1.1);
  b.prism(out, EAVE - 0.05, EAVE + 0.45, S.fascia, { bottom: S.soffit, top: S.roof, collide: false });
  ring.forEach((_, i) => {
    const j = (i + 1) % ring.length;
    facet(b, [[out[i][0], EAVE + 0.45, out[i][1]], [out[j][0], EAVE + 0.45, out[j][1]], [top[j][0], EAVE + 1, top[j][1]], [top[i][0], EAVE + 1, top[i][1]]], S.roof, [0, 1, 0]);
  });
  b.prism(top, EAVE + 0.2, EAVE + 1, S.roof, { top: S.roof, collide: false });
  // Ribs of the sheet at the eave.
  out.forEach((p, i) => {
    const w = Plane.edge(p, out[(i + 1) % out.length]);
    if (w.n[0] > -0.5) return;
    for (let u = 0.2; u < w.len; u += 0.42) w.rect(b, u, u + 0.12, EAVE, EAVE + 0.45, 0.02, S.roof, 'near');
  });
}

function signWall(b: Builder) {
  const w = SIGN,
    L = w.len;
  // Upper wall stands a little proud of the service floor.
  w.bar(b, 0, L, LEDGE, EAVE - 0.05, 0, 0.3, S.wall, 'always');
  w.rect(b, 0, L, 24, LEDGE, 0.02, S.low);
  for (const y of [33.4, 38.4]) w.rect(b, 0, L, y, y + 0.03, 0.315, S.joint, 'near');
  for (const [u, y] of [[1.1, 38.3], [1.1, 34.1]]) louvres(b, w, u, u + 1.65, y, y + 0.42, 0.31, 0.04, 0.09, S.slot, S.back, 'near');
  b.text('CENTRE FOR ENGLISH', { at: w.p(2.1, 36.2, 0.36), along: w.t, height: 0.34, depth: 0.05, surface: S.letter, font: 'helvetiker_regular', spacing: 1, reach: 'mid' });
  b.text('LANGUAGE COMMUNICATION', { at: w.p(1.15, 35.68, 0.36), along: w.t, height: 0.34, depth: 0.05, surface: S.letter, font: 'helvetiker_regular', spacing: 1, reach: 'mid' });
  // Pale blue service doors.
  for (const [p, q] of [[0.1, 1.6], [3.4, 5.3], [5.7, 7.5]]) {
    w.rect(b, p, q, 27.6, 30.3, 0.05, S.door, 'far');
    w.rect(b, (p + q) / 2 - 0.015, (p + q) / 2 + 0.015, 27.6, 30.3, 0.06, S.back, 'near');
    for (const f of [0.25, 0.75]) w.rect(b, p + (q - p) * f - 0.2, p + (q - p) * f + 0.2, 29.5, 29.8, 0.06, S.slot, 'near');
  }
  // Recessed entry under a flat canopy hung on two rods.
  w.rect(b, 8.4, 11.5, 27, 30.9, 0.04, S.shutter, 'far');
  w.bar(b, 8.2, 8.4, 27, 31, 0, 0.2, S.wall, 'mid');
  w.bar(b, 7, 11.6, 31.7, 31.95, 0.3, 2.3, S.canopy, 'far');
  for (const u of [7.6, 10.9]) w.quad(b, [[u, 31.95, 2.1], [u + 0.04, 31.95, 2.1], [u + 0.04, 34, 0.32], [u, 34, 0.32]], S.rail, 'near');
  // The wall carries on north in the same plane.
  const n = new Plane([-559.47, -64.93], [-566.26, -43.47]);
  n.bar(b, 0, n.len, LEDGE, EAVE - 0.05, 0, 0.3, S.wall, 'always');
  for (const y of [33.4, 38.4]) n.rect(b, 0, n.len, y, y + 0.03, 0.315, S.joint, 'near');
  for (const u of [3, 9.5, 16]) louvres(b, n, u, u + 1.65, 38.3, 38.72, 0.31, 0.04, 0.09, S.slot, S.back, 'near');
}

function bay(b: Builder) {
  // Front: one tall louvre in a cream frame, sill in ochre.
  BAY.bar(b, 0, 3.4, 23.5, EAVE - 0.05, 0, 0.28, S.wall, 'always');
  louvres(b, BAY, 0.62, 2.95, 28.2, 38.6, 0.3, 0.08, 0.14, S.louvre, S.back, 'near');
  BAY.bar(b, 0.5, 3.05, 28.05, 28.2, 0.28, 0.4, S.sill, 'mid');
  for (const u of [0.56, 2.95]) BAY.bar(b, u, u + 0.06, 28.2, 38.6, 0.28, 0.42, S.wall, 'mid');
  BAY.rect(b, 0.5, 3.1, 33, 33.03, 0.3, S.joint, 'near');
  // Blank wall to the south.
  BAY.rect(b, 3.4, BAY.len, 31.7, 31.73, 0.02, S.joint, 'near');
  BAY.rect(b, 3.4, BAY.len, 36.3, 36.33, 0.02, S.joint, 'near');
  louvres(b, BAY, 3.95, 4.45, 27.6, 28.15, 0.02, 0.03, 0.09, S.slot, S.back, 'near');
  BAY.bar(b, 5, 5.75, 28.75, 29.1, 0, 0.04, S.plate, 'near');
  // Window strip down the north side of the bay.
  SIDE.rect(b, SIDE.len - 1.75, SIDE.len - 0.45, 26.4, EAVE - 0.2, 0.03, S.glass);
  for (const u of [SIDE.len - 1.78, SIDE.len - 1.13, SIDE.len - 0.48]) SIDE.bar(b, u, u + 0.09, 26.4, EAVE - 0.2, 0.03, 0.12, S.frame, 'far');
  for (let y = 26.4; y < EAVE - 0.3; y += 1.45) SIDE.bar(b, SIDE.len - 1.75, SIDE.len - 0.45, y, y + 0.08, 0.03, 0.11, S.frame, 'mid');
}

function planting(b: Builder, g: (x: number, z: number) => number) {
  const at = (u: number, o: number): P2 => BAY.xz(u, o);
  for (const [u, o, h] of [[-0.75, 2.4, 10.4], [-0.1, 3.1, 9.6]] as const) {
    const [x, z] = at(u, o);
    fanPalm(b, x, z, g(x, z), h, 2.3, S.palm, S.bark, 0.14);
  }
  b.tree({ x: -575.6, z: -34.2, radius: 1.9, species: 'slim' });
  b.tree({ x: -576.9, z: -33.4, radius: 1.5, species: 'slim' });
  const bed = clean([at(-0.8, 0.6), at(6.5, 0.6), at(6.5, 3.4), at(1.5, 4.4), at(-0.8, 3.6)]);
  b.planting(bed, { size: 0.9 });
}
