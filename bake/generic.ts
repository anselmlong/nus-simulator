import type { BuildingDef } from './world.ts';
import {
  area,
  clean,
  obb,
  offset,
  resample,
  surf,
  type Builder,
  type FacadeRecipe,
  type P2,
  type Ring,
  type Surface,
} from './builder.ts';
import { scaleHex } from './mesh.ts';
import type { Terrain } from './terrain.ts';

/** What an area file may say about a building it does not model by hand. */
export interface GenericSpec {
  floors?: number;
  height?: number;
  recipe?: Partial<FacadeRecipe>;
  /** Vary the recipe per wall, given its length. */
  bySide?: (len: number, base: FacadeRecipe) => FacadeRecipe;
  /** Solid band closing the top of a tower. */
  crown?: { height: number; out: number; surface: Surface };
  roofDeck?: Surface;
  pilotis?: boolean;
  source: string;
}

const WALL: Record<string, string> = {
  academic: '#dcd8cd',
  utown: '#e2e0da',
  hall: '#e6e0d2',
  rc: '#e4e3df',
  sports: '#d6d2c8',
  transit: '#d9dadb',
  canteen: '#dedacf',
  glass: '#c9ced0',
  generic: '#d9d5ca',
  landmark: '#dedbd2',
};

export function recipeFor(d: BuildingDef, floorH: number): FacadeRecipe {
  const wall = surf(
    d.facade === 'brick_columns' ? 'brick' : 'render',
    d.wall ?? hexOr(d.wallColour, WALL[d.style] ?? WALL.generic),
  );
  const accent = surf('render', d.accent ?? scaleHex(wall.hex, 0.8)),
    glass = surf('glass', '#3d4a50'),
    metal = surf('metal', '#8b9092');
  const base = { wall, glass, sill: 0.95, head: Math.min(floorH - 0.6, 2.6), reveal: 0.28 };
  switch (d.facade ?? (d.style === 'glass' ? 'curtain_glass' : 'punched_windows')) {
    case 'curtain_glass':
      return {
        ...base,
        kind: 'curtain',
        bay: 1.5,
        sill: 0.5,
        head: floorH - 0.25,
        reveal: 0.06,
        spandrel: surf('glass', scaleHex(d.wall ?? '#6d7c80', 0.8)),
        mullion: { width: 0.07, depth: 0.12, surface: metal },
      };
    case 'ribbon_windows':
      return {
        ...base,
        kind: 'ribbon',
        bay: 1.6,
        mullion: { width: 0.07, depth: 0.1, surface: metal },
        ledge: { depth: 0.35, thick: 0.12, at: base.head + 0.05, surface: accent },
      };
    case 'louvres_sunshades':
      return {
        ...base,
        kind: 'ribbon',
        bay: 1.8,
        mullion: { width: 0.07, depth: 0.1, surface: metal },
        ledge: { depth: 0.9, thick: 0.1, at: base.head + 0.05, surface: accent },
      };
    case 'brick_columns':
      return {
        ...base,
        kind: 'punched',
        bay: 3.6,
        open: 0.68,
        fins: { every: 1, depth: 0.35, width: 0.5, surface: wall },
        ledge: { depth: 0.25, thick: 0.3, at: 0, surface: accent },
      };
    case 'green_terraces':
      return {
        ...base,
        kind: 'ribbon',
        bay: 1.8,
        ledge: { depth: 1.2, thick: 0.35, at: 0, surface: surf('hedge', '#4e6b35') },
      };
    default:
      return { ...base, kind: 'punched', bay: 3, open: 0.56, mullion: { width: 0.06, depth: 0, surface: metal } };
  }
}
const hexOr = (c: string | undefined, d: string) => (c && /^#[0-9a-f]{6}$/i.test(c) ? c : d);

export function buildGeneric(b: Builder, d: BuildingDef, terrain: Terrain, spec?: GenericSpec) {
  if (d.partsOnly) return;
  const ring = clean(d.poly),
    A = Math.abs(area(ring));
  if (ring.length < 3 || A < 4) return;
  const g = terrain.range(ring),
    y0 = g.min + (d.minHeight ?? 0) + 0.15; // storeys and height are counted from the lowest ground, as surveyed
  if (d.openRoof) return canopy(b, ring, g.max + 3.2, terrain);
  const floors = Math.max(1, spec?.floors ?? d.levels),
    height = Math.max((spec?.height ?? d.height) - (d.minHeight ?? 0), d.minHeight ? 2.8 : g.max + 3.2 - y0),
    floorH = height / floors;
  const base = { ...recipeFor(d, floorH), ...spec?.recipe },
    deck = spec?.roofDeck ?? surf('membrane', hexOr(d.roofColour, '#a9aaa6'));
  const holes = (d.holes ?? []).map((h) => clean(h)),
    top = y0 + height,
    pitched = (d.roof === 'hip' || d.roof === 'gable') && isBoxy(ring);
  const pick = (_a: P2, _b: P2, len: number) => (spec?.bySide ? spec.bySide(len, base) : base);
  const low = d.minHeight ? y0 : g.min - 1;
  const open = (spec?.pilotis ?? d.pilotis) && floors > 1 && A > 250;
  if (open) {
    const core = offset(ring, -3);
    b.storeys(
      core,
      { y0, floors: 1, floorH, base: low, holes: holes.map((h) => offset(h, 3)) },
      { ...base, kind: 'curtain', sill: 0.1, head: floorH - 0.4, bay: 2, ledge: undefined, fins: undefined },
    );
    b.prism(ring, y0 + floorH - 0.45, y0 + floorH, base.wall, { collide: false, holes });
    for (const p of resample(offset(ring, -0.6), 7, true))
      b.column(p[0], p[1], 0.35, terrain.at(p[0], p[1]) - 0.5, y0 + floorH - 0.45, base.wall);
  }
  const f0 = open ? 1 : 0,
    parapet = pitched ? 0 : 1;
  b.storeys(
    ring,
    { y0: y0 + f0 * floorH, floors: floors - f0, floorH, parapet, base: open ? undefined : low, holes },
    pick,
  );
  if (pitched)
    pitchedRoof(b, ring, top, d.roof === 'gable', surf('rooftile', hexOr(d.roofColour, '#a65f45')), base.wall);
  else {
    b.roof(ring, top, parapet, deck, base.wall, holes);
    if (spec?.crown) {
      const c = spec.crown;
      b.prism(offset(ring, c.out), top + parapet - 0.4, top + parapet + c.height, c.surface, {
        top: deck,
        bottom: c.surface,
        holes,
      });
    } else if (!holes.length) b.roofPlant(ring, top, surf('louvre', '#b4b6b4'));
  }
  b.floor(ring, top, holes);
}

export function canopy(b: Builder, ring: Ring, y: number, terrain: Terrain) {
  b.prism(ring, y, y + 0.35, surf('metal', '#c9ccca'), { bottom: surf('render', '#d8d8d4') });
  for (const p of resample(offset(ring, -0.5), 6, true))
    b.column(p[0], p[1], 0.14, terrain.at(p[0], p[1]) - 0.3, y, surf('metal', '#b8bbb9'));
}

const isBoxy = (r: Ring) => {
  const o = obb(r);
  return Math.abs(area(r)) / (4 * o.hu * o.hv) > 0.86;
};

function pitchedRoof(b: Builder, ring: Ring, y: number, gable: boolean, tile: Surface, wall: Surface) {
  const o = obb(ring),
    over = 0.7,
    hu = o.hu + over,
    hv = o.hv + over,
    rise = o.hv * 0.55,
    inset = gable ? 0 : Math.min(hu, hv);
  const P = (u: number, v: number, h: number) =>
    [o.c[0] + o.u[0] * u - o.u[1] * v, y + h, o.c[1] + o.u[1] * u + o.u[0] * v] as const;
  const c = surf(tile.mat, tile.hex),
    N = (nu: number, ny: number, nv: number) => {
      const l = Math.hypot(nu, ny, nv);
      return [(o.u[0] * nu - o.u[1] * nv) / l, ny / l, (o.u[1] * nu + o.u[0] * nv) / l] as const;
    };
  b.face([P(-hu, -hv, 0), P(hu, -hv, 0), P(hu - inset, 0, rise), P(-hu + inset, 0, rise)], N(0, hv, -rise), c);
  b.face([P(-hu, hv, 0), P(hu, hv, 0), P(hu - inset, 0, rise), P(-hu + inset, 0, rise)], N(0, hv, rise), c);
  for (const s of [-1, 1])
    b.face(
      [P(s * hu, -hv, 0), P(s * hu, hv, 0), P(s * (hu - inset), 0, rise)],
      gable ? N(s, 0, 0) : N(s * rise, inset, 0),
      gable ? wall : c,
    );
  b.prism(
    [P(-hu, -hv, 0), P(hu, -hv, 0), P(hu, hv, 0), P(-hu, hv, 0)].map((p): P2 => [p[0], p[2]]),
    y - 0.15,
    y,
    surf('render', '#e6e3da'),
    { top: false, bottom: surf('render', '#d9d5ca'), collide: false },
  );
}
