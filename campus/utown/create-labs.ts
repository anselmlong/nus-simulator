import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  inside,
  lerp,
  offset,
  surf,
  type Builder,
  type FacadeRecipe,
  type P2,
  type Surface,
} from '../../bake/builder.ts';
import { cell, colonnade, frame, LV, PAL, sign, strut } from './kit.ts';

/** CREATE research wings: three long bars, staggered, joined by lower blocks; their plaza ends float over glazed shops. */
const G = LV.plaza,
  /** Underside of the floating ends, two lifted storeys above the plaza. */
  LIFT = 25,
  F = 4.6,
  PARAPET = 4.2;
const PANEL = surf('louvre', '#878d92'),
  FRAME = surf('metal', '#9aa19f'),
  WHITE = surf('render', '#dfe0dc');
const WALL: FacadeRecipe = {
  kind: 'curtain',
  wall: WHITE,
  glass: surf('glass', '#35534f'),
  spandrel: surf('glass', '#8f9893'),
  bay: 1.5,
  sill: 2.3,
  head: 4.45,
  reveal: 0.06,
  mullion: { width: 0.06, depth: 0.1, surface: FRAME },
  ledge: { depth: 0.3, thick: 0.1, at: 2.25, surface: FRAME },
};
interface Bar {
  name: string;
  /** North-west, south-west, south-east, north-east corners. */
  ring: [P2, P2, P2, P2];
  floors: number;
}
const BARS: Bar[] = [
  {
    name: 'RESEARCH',
    ring: [
      [-298, -854.71],
      [-292.35, -843.08],
      [-214.2, -880.9],
      [-220, -892.6],
    ],
    floors: 5,
  },
  {
    name: 'INNOVATION',
    ring: [
      [-277.9, -832.13],
      [-271.16, -818.26],
      [-201.9, -851.8],
      [-208.6, -865.6],
    ],
    floors: 4,
  },
  {
    name: 'ENTERPRISE',
    ring: [
      [-254.69, -809.1],
      [-252.81, -791.79],
      [-154.2, -802.2],
      [-155.9, -819.4],
    ],
    floors: 3,
  },
];
const LINKS: [P2[], number][] = [
  [
    [
      [-259.7, -855],
      [-252.2, -839.6],
      [-214, -857.5],
      [-222.6, -874.5],
    ],
    21.5,
  ],
  [
    [
      [-240.6, -828.1],
      [-235.1, -813.6],
      [-198.3, -816],
      [-194.8, -824.6],
      [-201, -846],
      [-231, -836],
    ],
    17,
  ],
];

export default defineBuilding({
  id: 'utown-create-labs',
  replaces: ['w420847275'],
  sources: [
    'dossiers/utown-core/create-01.jpg: three bars, storeys, ribbed parapets with names, white end frame, roof plant, lifted west ends',
    'dossiers/utown-core/town-plaza-01.jpg, town-plaza-02.jpg: planted edge over a timber soffit, round columns, glass canopy, corner restaurant',
    'dossiers/utown-core/create-05.jpg: names on the plaza ends, timber soffits',
    'dossiers/utown-res/utown-skyline-02.jpg, utown-towers-01.jpg: solar arrays, stacks',
    'Perkins+Will text: bars of five, six and seven storeys; OSM w420847275 outline',
  ],
  guesses: [
    'which bar has which storey count',
    'north faces and the low blocks between the bars',
    'plant positions',
    'tenants other than the corner restaurant',
  ],
  build(b) {
    for (const [ring, h] of LINKS) {
      const r = clean(ring);
      b.storeys(r, { y0: G, floors: Math.round(h / F), floorH: h / Math.round(h / F), parapet: 1, base: 9 }, WALL);
      b.roof(r, G + h, 1, PAL.deck, WHITE);
      b.roofPlant(r, G + h, surf('louvre', '#b9bcb9'));
    }
    BARS.forEach((bar) => wing(b, bar));
    restaurant(b, BARS[0]);
  },
});

function wing(b: Builder, { name, ring, floors }: Bar) {
  const [nw, sw, se, ne] = ring,
    top = LIFT + floors * F,
    along = (k: number, side: 'n' | 's'): P2 => {
      const [a, c] = side === 'n' ? [nw, ne] : [sw, se],
        L = dist2(a, c);
      return [lerp(a[0], c[0], k / L), lerp(a[1], c[1], k / L)];
    },
    body = clean([nw, sw, se, ne]),
    L = dist2(sw, se),
    END = 27;
  // bar proper
  b.storeys(body, { y0: LIFT, floors, floorH: F }, (p, q) => {
    const east = dist2(p, q) < 25 && edgeNormal(p, q)[0] > 0.5;
    return east ? { ...WALL, kind: 'punched', bay: 5, open: 0.35 } : WALL;
  });
  b.prism(body, LIFT - 0.5, LIFT + 0.02, WHITE, { bottom: PAL.timber });
  b.prism(offset(body, 0.15), top, top + PARAPET, PANEL, { top: PAL.deck, holes: [offset(body, -0.6)] });
  b.prism(offset(body, -0.5), top - 0.1, top + 0.4, PAL.deck, { sides: false });
  b.sweep(
    offset(body, 0.15),
    [
      [0, top + PARAPET],
      [0.35, top + PARAPET + 0.05],
      [0.35, top + PARAPET + 0.35],
      [-0.5, top + PARAPET + 0.4],
    ],
    WHITE,
  );
  // east part stands on the ground, faced in stone below
  const east = clean([along(END, 'n'), along(END, 's'), se, ne]);
  b.storeys(
    east,
    { y0: G, floors: 2, floorH: (LIFT - G) / 2, base: 9 },
    {
      ...WALL,
      wall: PAL.stone,
      spandrel: PAL.stone,
      kind: 'ribbon',
      sill: 1.6,
      head: 4.2,
      bay: 3,
      reveal: 0.25,
      ledge: undefined,
    },
  );
  // west end: glazed shops, planted balcony, set-back glazing under a timber soffit
  const west = clean([nw, sw, along(END, 's'), along(END, 'n')]),
    shop = clean([nw, sw, along(END + 0.2, 's'), along(END + 0.2, 'n')]),
    inner = shopGlass(ring, END + 0.2);
  b.prism(offset(west, 1.4), 9, G - 0.006, PAL.stone, { top: PAL.granite, occlude: false });
  b.glazing(inner, {
    y0: G,
    y1: 19.2,
    bay: 2,
    glass: PAL.shopGlass,
    mullion: { width: 0.07, depth: 0.1, surface: PAL.iron },
    transoms: [G + 3.3],
    closed: true,
  });
  b.prism(offset(inner, -0.3), G, 19.3, surf('interior', '#4a413a'), { collide: false, reach: 'far' });
  const balcony = clean([along(-1.6, 'n'), along(-1.6, 's'), along(END, 's'), along(END, 'n')]),
    lip = offset(balcony, 0.9);
  b.prism(lip, 19.3, 20.7, surf('concrete', '#a8a8a4'), { bottom: PAL.timber, top: PAL.hedge });
  const fringe = lip.filter((p) => !inside(offset(east, 1.6), p[0], p[1]));
  if (fringe.length > 1) b.planting(offset(lip, 0.25), { y: 20.35, size: 1.1, density: 1.1 });
  b.sweep(
    offset(shop, 2.4),
    [
      [0, 20.05],
      [0.28, 20.3],
      [0.24, 20.75],
      [-0.5, 21],
    ],
    surf('hedge', '#5c7f3a'),
    'far',
  );
  b.glazing(offset(west, -3), {
    y0: 20.7,
    y1: LIFT - 0.5,
    bay: 2.2,
    glass: PAL.blackGlass,
    mullion: { width: 0.07, depth: 0.1, surface: PAL.iron },
    closed: true,
  });
  for (const side of ['n', 's'] as const)
    colonnade(
      b,
      [inset(along(0.8, side), body), inset(along(END - 2, side), body)],
      8.2,
      0.55,
      G - 0.5,
      LIFT - 0.5,
      WHITE,
    );

  // names: on the plaza end, on the south face at its west end, on the north face at its east end
  const dark = surf('sign', '#43494e'),
    y = top + 1.1;
  const out = (p: P2, q: P2, nx: number, nz: number): [P2, P2] => {
    const n = edgeNormal(p, q);
    return n[0] * nx + n[1] * nz > 0 ? [p, q] : [q, p];
  };
  const capW = Math.min(1.7, (dist2(nw, sw) - 1.5) / name.length / 0.8);
  sign(b, out(nw, sw, -1, 0), name, {
    y,
    height: capW,
    surface: surf('sign', '#eef1f2'),
    out: 0.35,
    reach: 'far',
    depth: 0.15,
  });
  sign(b, out(along(1, 's'), along(23, 's'), 0, 1), name, {
    y,
    height: 1.75,
    surface: dark,
    out: 0.35,
    reach: 'always',
    depth: 0.15,
  });
  sign(b, out(along(L - 25, 'n'), along(L - 2, 'n'), 0, -1), name, {
    y,
    height: 1.75,
    surface: dark,
    out: 0.35,
    reach: 'far',
    depth: 0.15,
  });

  // white frame round the east end
  const e = frame(...out(se, ne, 1, 0));
  for (const u of [0, e.L - 0.7])
    b.prism(cell(e, u, u + 0.7, -0.2, 0.7), G - 3, top + PARAPET + 0.3, WHITE, { collide: false, reach: 'always' });

  roofscape(b, body, sw, se, top + PARAPET, L);
}
/** Glass line of the ground floor: 3.2 m back from the plaza end, an arcade 4 m deep on the south, nearly flush on the north. */
function shopGlass([nw, sw, se]: Bar['ring'], end: number): P2[] {
  const f = frame(sw, se),
    w = dist2(nw, sw),
    s = f.n[0] * (nw[0] - sw[0]) + f.n[1] * (nw[1] - sw[1]) > 0 ? 1 : -1;
  return clean([f.at(3.2, s * 4), f.at(end, s * 4), f.at(end, s * (w - 1)), f.at(3.2, s * (w - 1))]);
}
function inset(p: P2, ring: P2[]): P2 {
  const e = offset(ring, -1.3);
  let best = p,
    d = Infinity;
  e.forEach((a, i) => {
    const q = e[(i + 1) % e.length],
      l = dist2(a, q),
      t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (q[0] - a[0]) + (p[1] - a[1]) * (q[1] - a[1])) / (l * l))),
      x: P2 = [lerp(a[0], q[0], t), lerp(a[1], q[1], t)];
    if (dist2(x, p) < d) {
      d = dist2(x, p);
      best = x;
    }
  });
  return best;
}
/** Solar arrays on white frames, exhaust stacks, white plant rooms. */
function roofscape(b: Builder, body: P2[], a: P2, c: P2, y: number, L: number) {
  const t: P2 = [(c[0] - a[0]) / L, (c[1] - a[1]) / L],
    n: P2 = [t[1], -t[0]],
    yaw = Math.atan2(t[1], t[0]),
    at = (u: number, v: number): P2 => [a[0] + t[0] * u + n[0] * v, a[1] + t[1] * u + n[1] * v],
    ok = (p: P2, r: number) =>
      [
        [r, 0],
        [-r, 0],
        [0, r],
        [0, -r],
      ].every(([x, z]) => inside(body, p[0] + x, p[1] + z));
  const steel: Surface = surf('metal', '#d6d9d6');
  for (let u = 6; u < L - 4; u += 7.4) {
    const plant = u > L * 0.42 && u < L * 0.62;
    if (plant) {
      const p = at(u, 6.5);
      if (ok(p, 3)) {
        b.box([p[0], y - 3.6, p[1]], [7.4, 5.4, 7], WHITE, { yaw, reach: 'always' });
        for (const k of [-2, 0.4, 2.6])
          b.column(p[0] + t[0] * k, p[1] + t[1] * k, 0.75, y + 1.8, y + 4.2, surf('metal', '#c8cccb'), 'far');
      }
      continue;
    }
    for (const v of [3.6, 8.6, 13.4]) {
      const p = at(u, v);
      if (!ok(p, 2.4)) continue;
      b.box([p[0], y + 0.9, p[1]], [6.9, 0.1, 4.3], surf('solar', '#2a3c57'), { yaw, reach: 'always' });
      b.box([p[0], y + 0.72, p[1]], [7.1, 0.16, 0.3], steel, { yaw, reach: 'far' });
      for (const k of [-3, 3])
        b.box([p[0] + t[0] * k, y - 3.8, p[1] + t[1] * k], [0.14, 4.6, 0.14], steel, { yaw, reach: 'mid' });
    }
  }
}

/** The corner restaurant under the north bar and the fritted glass canopy along its south side (town-plaza-01). */
function restaurant(b: Builder, { ring }: Bar) {
  const [nw, sw, se] = ring,
    inner = shopGlass(ring, 27.2),
    f = frame(sw, nw),
    g = f.n[0] < 0 ? f : frame(nw, sw);
  const face: P2 = [(nw[0] + sw[0]) / 2, (nw[1] + sw[1]) / 2],
    [e0, e1] = inner.slice().sort((p, q) => dist2(p, face) - dist2(q, face)),
    n0 = edgeNormal(e0, e1),
    wallEnd: [P2, P2] = n0[0] < 0 ? [e0, e1] : [e1, e0];
  b.prism(cell(frame(...wallEnd), 0, dist2(...wallEnd), 0.02, 0.2), 18, 19.2, PAL.darkMetal, {
    collide: false,
    reach: 'far',
  });
  sign(b, wallEnd, 'Jollibee', { y: 18.2, height: 0.62, surface: PAL.signWhite, out: 0.25, reach: 'mid' });
  const lit = surf('sign', '#a8261f');
  b.prism(cell(frame(...wallEnd), 0.3, dist2(...wallEnd) - 0.3, 0.01, 0.04), G + 2.4, 17.95, lit, {
    collide: false,
    reach: 'mid',
  });
  // chairs and tables between the glass and the pool
  for (let i = 0; i < 6; i++) {
    const c = g.at(2 + (i % 3) * 3.6, 1.2 + Math.floor(i / 3) * 2.6);
    b.box([c[0], G + 0.7, c[1]], [0.75, 0.04, 0.75], PAL.offWhite, { yaw: 0.45, reach: 'near' });
    b.box([c[0], G, c[1]], [0.07, 0.7, 0.07], PAL.iron, { reach: 'near' });
    for (const [x, z] of [
      [0.75, 0.2],
      [-0.75, -0.2],
      [0.2, -0.75],
    ]) {
      b.box([c[0] + x, G + 0.42, c[1] + z], [0.45, 0.05, 0.45], surf('interior', '#b7ab93'), {
        yaw: 0.45,
        reach: 'near',
      });
      b.box([c[0] + x * 1.28, G + 0.42, c[1] + z * 1.28], [0.42, 0.42, 0.05], surf('interior', '#b7ab93'), {
        yaw: Math.atan2(z, x) + Math.PI / 2,
        reach: 'near',
      });
    }
  }
  const L = dist2(sw, se),
    t: P2 = [(se[0] - sw[0]) / L, (se[1] - sw[1]) / L],
    n: P2 = [-t[1], t[0]],
    at = (u: number, v: number): P2 => [sw[0] + t[0] * u + n[0] * v, sw[1] + t[1] * u + n[1] * v],
    glass = surf('glass', '#b9c8c6');
  for (let u = -1; u < 26; u += 2.7) {
    const q = [at(u, -0.4), at(u + 2.62, -0.4), at(u + 2.62, 5.6), at(u, 5.6)];
    b.prism(q, 18.85, 18.92, glass, { bottom: glass, collide: false, reach: 'far', occlude: false });
    const a = at(u, -0.4),
      c = at(u, 5.7);
    strut(b, [a[0], 18.75, a[1]], [c[0], 18.75, c[1]], 0.16, WHITE, 'mid');
  }
}
