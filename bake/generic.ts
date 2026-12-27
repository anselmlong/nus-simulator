import type { BuildingDef } from './world.ts';
import {
  area,
  bbox,
  clamp,
  clean,
  dist2,
  edgeNormal,
  inside,
  obb,
  offset,
  resample,
  ringDist,
  surf,
  triangulate,
  type Builder,
  type FacadeRecipe,
  type P2,
  type P3,
  type Ring,
  type Surface,
} from './builder.ts';
import { mixHex, scaleHex } from './mesh.ts';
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
  hall: '#e4ddd0',
  rc: '#e2e0db',
  sports: '#d4d0c6',
  transit: '#d2d4d5',
  canteen: '#ded9cd',
  glass: '#c5ccd0',
  generic: '#d9d5ca',
  landmark: '#dedbd2',
};

const NAMED_OSM_COLOURS: Record<string, string> = {
  white: '#e6e5e0',
  grey: '#8d9194',
  gray: '#8d9194',
  lightgrey: '#c5c7c4',
  darkgrey: '#585c60',
  black: '#34383d',
  red: '#a65040',
  brown: '#7d5a46',
  beige: '#dcd2be',
  cream: '#e6decb',
  tan: '#c8b698',
  yellow: '#d8c896',
  green: '#5a7456',
  blue: '#587890',
  lightblue: '#92aec2',
  darkblue: '#385064',
};

/** Parse OSM hex or named colour tags (including 'black_(solar)'). */
function parseOsmColour(raw?: string): { hex: string; isSolar: boolean } | null {
  if (!raw) return null;
  const lower = raw.trim().toLowerCase();
  if (!lower) return null;
  const isSolar = lower.includes('solar');
  const cleaned = lower.replace(/_\(.*\)$/, '').replace(/\s+/g, '');
  if (/^#[0-9a-f]{6}$/i.test(cleaned)) return { hex: cleaned, isSolar };
  if (/^#[0-9a-f]{3}$/i.test(cleaned)) {
    const [, r, g, b] = cleaned;
    return { hex: `#${r}${r}${g}${g}${b}${b}`, isSolar };
  }
  const named = NAMED_OSM_COLOURS[cleaned];
  if (named) return { hex: named, isSolar };
  if (isSolar) return { hex: '#2c3642', isSolar: true };
  return null;
}

const colourOr = (c: string | undefined, fallback: string) => parseOsmColour(c)?.hex ?? fallback;

/**
 * Generic Singapore building typologies (used as documented guesses only when no researched override or area spec
 * supplies wall/facade data). Keeps off-campus HDB blocks, condos, landed houses, industrial sheds, hospitals and
 * business-park offices visually distinct with muted neutral palettes and reproducible per-building variation.
 */
type Typology = 'hdb' | 'condo' | 'landed' | 'industrial' | 'hospital' | 'office' | 'campus';

const HDB_WALLS = ['#e6e2d8', '#e1e2dd', '#e8e3d9', '#dcd9d0'];
const HDB_ACCENTS = ['#9c5e4d', '#5c7184', '#a88754', '#647b66', '#7b7e82', '#8f6c58'];
const CONDO_WALLS = ['#dcd7ce', '#d5cfc5', '#cfd3d6', '#e0ddd5'];
const CONDO_ACCENTS = ['#63686d', '#7b6e61', '#5a6872', '#6f7470'];
const LANDED_WALLS = ['#e5ded0', '#ded6c6', '#e3dbd0', '#d8cfc1', '#e8e2d7'];
const LANDED_ROOFS = ['#9b5540', '#874c3b', '#525558', '#6b5046'];
const IND_WALLS = ['#c8ccce', '#c0c5c8', '#cfd1ce', '#c4c6c2'];
const OFFICE_WALLS = ['#ccd2d6', '#d6d8d6', '#c6cdd2', '#d2d5d0'];
const OFFICE_GLASS = ['#364d59', '#3b514e', '#3c4755', '#415560'];

function classifyTypology(d: BuildingDef, ring: Ring, A: number): Typology {
  const n = d.name ?? '';
  if (/(hospital|medical|nuh|nuhs|clinical|kent ridge wing)/i.test(n)) return 'hospital';
  if (d.style === 'academic' || d.style === 'utown' || d.style === 'rc' || d.style === 'canteen' || d.style === 'sports') {
    // Off-campus Science Park / one-north R&D & office blocks often carry style=academic or glass.
    if ((d.cx > 680 || d.cz < -980) && d.levels >= 5 && A > 900 && !d.wall) return 'office';
    return 'campus';
  }
  if (d.style === 'glass') return 'office';
  if (d.style === 'transit') return 'industrial';
  if (/(condo|residence|mansions|parkview|villa|court|suites|loft|heritage view|normanton|estrella)/i.test(n))
    return 'condo';
  if (/\b(blk|block)\s*\d/i.test(n) || (d.levels >= 9 && (d.style === 'generic' || d.style === 'hall') && !n)) {
    // High-rise off-campus blocks north/west of campus: Dover / Ghim Moh / Clementi HDB vs condos.
    const o = obb(ring);
    const aspect = o.hu / Math.max(1, o.hv);
    if (d.levels >= 12 && aspect > 1.6) return 'hdb';
    if (d.cz < -700 && d.cx < 450 && d.levels >= 9) return 'hdb';
    if (d.cz < -1050 && d.levels >= 9) return 'hdb';
    return d.levels >= 9 ? 'condo' : 'campus';
  }
  if (d.style === 'generic') {
    if (d.levels <= 3 && A < 340) return 'landed';
    if (d.levels <= 4 && A >= 500 && (d.roofMaterial === 'metal' || d.cx > 800 || d.cx < -750 || d.cz > 550))
      return 'industrial';
    if (d.levels >= 5 && (d.cx > 650 || d.cz < -900) && A > 700) return 'office';
    if (d.levels >= 6 && A > 500) return 'condo';
  }
  return 'campus';
}

/** Reproducible hash in 0..1 keyed on a building id string. */
function idHash(id: string, salt = 0): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

export function recipeFor(d: BuildingDef, floorH: number, typo: Typology = 'campus'): FacadeRecipe {
  const h0 = idHash(d.id, 1),
    h1 = idHash(d.id, 2),
    h2 = idHash(d.id, 3);
  const jitter = 0.96 + 0.08 * h2; // subtle reproducible ±4% shade variation per building

  let defaultWall = WALL[d.style] ?? WALL.generic;
  let defaultAccent: string | undefined;
  let defaultGlass = '#3d4a50';
  let defaultFacade: string | undefined;

  if (!d.wall && !d.wallColour && !d.facade) {
    switch (typo) {
      case 'hdb':
        defaultWall = HDB_WALLS[Math.floor(h0 * HDB_WALLS.length)];
        defaultAccent = HDB_ACCENTS[Math.floor(h1 * HDB_ACCENTS.length)];
        defaultGlass = '#323d44';
        defaultFacade = 'punched_windows';
        break;
      case 'condo':
        defaultWall = CONDO_WALLS[Math.floor(h0 * CONDO_WALLS.length)];
        defaultAccent = CONDO_ACCENTS[Math.floor(h1 * CONDO_ACCENTS.length)];
        defaultGlass = '#2c3941';
        defaultFacade = 'condo_balcony';
        break;
      case 'landed':
        defaultWall = LANDED_WALLS[Math.floor(h0 * LANDED_WALLS.length)];
        defaultAccent = scaleHex(defaultWall, 0.86);
        defaultGlass = '#354147';
        defaultFacade = 'landed_house';
        break;
      case 'industrial':
        defaultWall = IND_WALLS[Math.floor(h0 * IND_WALLS.length)];
        defaultAccent = '#7c8286';
        defaultGlass = '#39454c';
        defaultFacade = 'industrial_shed';
        break;
      case 'hospital':
        defaultWall = '#e2e5e7';
        defaultAccent = '#c2c8cc';
        defaultGlass = '#466173';
        defaultFacade = 'ribbon_windows';
        break;
      case 'office':
        defaultWall = OFFICE_WALLS[Math.floor(h0 * OFFICE_WALLS.length)];
        defaultAccent = scaleHex(defaultWall, 0.82);
        defaultGlass = OFFICE_GLASS[Math.floor(h1 * OFFICE_GLASS.length)];
        defaultFacade = h0 > 0.45 ? 'curtain_glass' : 'ribbon_windows';
        break;
      default:
        defaultWall = scaleHex(defaultWall, jitter);
        break;
    }
  }

  const rawWall = d.wall ?? colourOr(d.wallColour, defaultWall);
  const wallHex = d.wall ? rawWall : scaleHex(rawWall, jitter);
  const wallMat = d.facade === 'brick_columns' ? 'brick' : typo === 'industrial' ? 'concrete' : 'render';
  const wall = surf(wallMat, wallHex);
  const accent = surf('render', d.accent ?? defaultAccent ?? scaleHex(wall.hex, 0.82));
  const glass = surf('glass', defaultGlass);
  const metal = surf('metal', '#8b9092');
  const sill = clamp(floorH * 0.27, 0.45, 0.95);
  const head = Math.min(floorH - 0.5, Math.max(sill + 0.5, floorH * 0.72));
  const base = { wall, glass, sill, head, reveal: 0.28 };
  const kind = d.facade ?? defaultFacade ?? (d.style === 'glass' ? 'curtain_glass' : 'punched_windows');

  switch (kind) {
    case 'curtain_glass':
      return {
        ...base,
        kind: 'curtain',
        bay: 1.6,
        sill: Math.min(0.5, floorH * 0.16),
        head: Math.max(0.7, floorH - 0.25),
        reveal: 0.06,
        spandrel: surf('glass', scaleHex(d.accent ?? d.wall ?? '#5e7076', 0.82)),
        mullion: { width: 0.07, depth: 0.12, surface: metal },
      };
    case 'ribbon_windows':
      return {
        ...base,
        kind: 'ribbon',
        bay: 1.7,
        mullion: { width: 0.07, depth: 0.1, surface: metal },
        ledge: { depth: 0.35, thick: 0.12, at: Math.min(floorH - 0.15, head + 0.05), surface: accent },
      };
    case 'louvres_sunshades':
      return {
        ...base,
        kind: 'ribbon',
        bay: 1.8,
        mullion: { width: 0.07, depth: 0.1, surface: metal },
        ledge: { depth: 0.85, thick: 0.1, at: Math.min(floorH - 0.15, head + 0.05), surface: accent },
      };
    case 'mesh_screen':
      return {
        ...base,
        kind: 'ribbon',
        bay: 1.5,
        reveal: 0.32,
        fins: { every: 1, depth: 0.26, width: 0.14, surface: surf('louvre', accent.hex) },
        ledge: { depth: 0.3, thick: 0.12, at: 0, surface: accent },
      };
    case 'brick_columns':
      return {
        ...base,
        kind: 'punched',
        bay: 3.6,
        open: 0.68,
        fins: { every: 1, depth: 0.35, width: 0.5, surface: wall },
        ledge: { depth: 0.25, thick: 0.28, at: 0, surface: accent },
      };
    case 'green_terraces':
      return {
        ...base,
        kind: 'ribbon',
        bay: 1.8,
        ledge: { depth: 1.15, thick: 0.35, at: 0, surface: surf('hedge', '#4e6b35') },
      };
    case 'condo_balcony':
      return {
        ...base,
        kind: 'punched',
        bay: 3.4,
        open: 0.68,
        sill: clamp(floorH * 0.2, 0.4, 0.7),
        head: Math.min(floorH - 0.35, Math.max(1.2, floorH * 0.8)),
        reveal: 0.42,
        spandrel: surf('render', mixHex(wall.hex, accent.hex, 0.35)),
        ledge: { depth: 0.55, thick: 0.16, at: 0, surface: wall },
        mullion: { width: 0.06, depth: 0, surface: metal },
      };
    case 'landed_house':
      return {
        ...base,
        kind: 'punched',
        bay: 2.7,
        open: 0.48,
        reveal: 0.22,
        mullion: { width: 0.05, depth: 0, surface: surf('metal', '#5a5e60') },
      };
    case 'industrial_shed':
      return {
        ...base,
        kind: 'ribbon',
        bay: 3.2,
        sill: clamp(floorH * 0.45, 1.1, floorH - 0.9),
        head: Math.min(floorH - 0.35, Math.max(floorH * 0.78, 1.6)),
        reveal: 0.15,
        fins: { every: 2, depth: 0.18, width: 0.22, surface: accent },
      };
    default:
      return {
        ...base,
        kind: 'punched',
        bay: typo === 'hdb' ? 3.0 : 3.0,
        open: typo === 'hdb' ? 0.58 : 0.56,
        spandrel: d.accent ? accent : typo === 'hdb' ? surf('render', mixHex(wall.hex, accent.hex, 0.42)) : undefined,
        mullion: { width: 0.06, depth: 0, surface: metal },
      };
  }
}

export function buildGeneric(b: Builder, d: BuildingDef, terrain: Terrain, spec?: GenericSpec) {
  if (d.partsOnly) return;
  const ring = clean(d.poly),
    A = Math.abs(area(ring));
  if (ring.length < 3 || A < 4) return;
  const g = terrain.range(ring),
    o = obb(ring),
    minW = Math.min(o.hu, o.hv) * 2,
    maxL = Math.max(o.hu, o.hv) * 2,
    isWalkwayCanopy =
      d.levels === 1 && !d.name && !d.holes?.length && !d.minHeight && minW <= 3.6 && maxL / Math.max(0.5, minW) >= 6;
  if (d.openRoof || isWalkwayCanopy) {
    // Open canopy headroom: ~3.2 m small/walkways, ~4.6 m over wide >300 m2 roofs (docs/BACKLOG.md guess until photo-measured).
    const clearH = A > 300 && minW > 6 ? 4.6 : 3.2;
    return canopy(b, ring, g.max + clearH, terrain, parseOsmColour(d.roofColour)?.hex, clearH);
  }

  const typo = classifyTypology(d, ring, A);
  const minH = d.minHeight ?? 0;
  const y0 = g.min + minH + 0.15; // storeys and height are counted from the lowest ground, as surveyed
  const fullHeight = spec?.height ?? d.height;
  const baseFloors = Math.max(1, spec?.floors ?? d.levels);
  const nomFloorH = clamp(fullHeight / baseFloors, 2.6, 4.5);
  const drawnHeight = Math.max(fullHeight - minH, minH ? 2.8 : g.max + Math.min(3.2, nomFloorH) - y0);
  const top = y0 + drawnHeight;
  // Scale storey count to the drawn span when minHeight is set (OSM levels counts from ground, not minHeight).
  let yStoreys = y0;
  let floors =
    spec?.floors ??
    (minH > 0
      ? Math.max(1, Math.round(d.levels * (drawnHeight / Math.max(fullHeight, drawnHeight))))
      : baseFloors);
  let floorH = drawnHeight / floors;
  if (!minH && !spec?.floors && drawnHeight > fullHeight + 0.35 && floorH > 4.6) {
    // Steep hillside: absorb excess below-grade height into a concrete retaining plinth (and lower-slope
    // storeys for multi-storey blocks) so ground-floor windows never stretch across the slope.
    const excess = drawnHeight - fullHeight;
    if (baseFloors === 1) {
      floorH = clamp(fullHeight, 3.0, 4.6);
      floors = 1;
      yStoreys = top - floorH;
    } else {
      const extraFloors = Math.max(0, Math.floor((excess - 1.2) / nomFloorH));
      floors = baseFloors + extraFloors;
      const storeySpan = Math.min(drawnHeight, floors * nomFloorH);
      yStoreys = top - storeySpan;
      floorH = storeySpan / floors;
    }
  }
  if (floorH < 2.2) {
    floors = Math.max(1, Math.floor((top - yStoreys) / 3.0));
    floorH = (top - yStoreys) / floors;
  }

  const base = { ...recipeFor(d, floorH, typo), ...spec?.recipe };
  const parsedRoof = parseOsmColour(d.roofColour);
  const roofMat =
    d.roofMaterial === 'grass'
      ? 'hedge'
      : d.roofMaterial === 'glass'
        ? 'glass'
        : d.roofMaterial === 'metal' || typo === 'industrial'
          ? 'metal'
          : 'membrane';
  const defaultDeckHex =
    roofMat === 'hedge'
      ? '#4f6e38'
      : roofMat === 'glass'
        ? '#587482'
        : roofMat === 'metal'
          ? '#82888c'
          : '#a4a6a2';
  const deck = spec?.roofDeck ?? surf(roofMat, parsedRoof?.hex ?? defaultDeckHex);
  const holes = (d.holes ?? []).map((h) => clean(h)).filter((h) => h.length >= 3);

  // Decide roof form: explicit OSM/override roof tag first; landed houses (generic guess) get tiled pitched roofs.
  const hRoof = idHash(d.id, 11);
  let roofKind: BuildingDef['roof'] = d.roof ?? 'flat';
  if (roofKind === 'flat' && !spec?.crown && !spec?.roofDeck && typo === 'landed' && !holes.length && !minH)
    roofKind = hRoof > 0.35 ? 'hip' : 'gable';
  const isPitched = (roofKind === 'hip' || roofKind === 'gable') && !holes.length;
  const isCurved = roofKind === 'curved' && !holes.length;
  const isDome = roofKind === 'dome' && !holes.length;

  const pick = (_a: P2, _b: P2, len: number) => (spec?.bySide ? spec.bySide(len, base) : base);

  // Slope seating & plinth: extend foundation walls below lowest ground on every side.
  const slopeSpan = g.max - g.min;
  const extraSlopeH = (d.slopeLevels ?? 0) * Math.min(floorH, 3.6);
  const low = minH > 0 ? y0 : g.min - 1.8 - extraSlopeH;

  // Avoid pilotis when the terrain climbs higher than the first floor (otherwise slope pokes through the void).
  const wantOpen = (spec?.pilotis ?? d.pilotis) || (typo === 'hdb' && !minH && floors >= 9 && A > 300);
  const open = wantOpen && !minH && floors > 1 && A > 250 && slopeSpan < floorH * 0.6;
  const hasPlinth = !open && !minH && (yStoreys > y0 + 0.15 || slopeSpan > 1.8 || extraSlopeH > 0);
  if (open) {
    const core = offset(ring, -2.6);
    b.storeys(
      core,
      { y0: yStoreys, floors: 1, floorH, base: low, holes: holes.map((h) => offset(h, 2.6)) },
      {
        ...base,
        kind: typo === 'hdb' ? 'blank' : 'curtain',
        wall: typo === 'hdb' ? surf('concrete', '#a8a7a2') : base.wall,
        sill: 0.1,
        head: floorH - 0.4,
        bay: 2,
        ledge: undefined,
        fins: undefined,
      },
    );
    b.prism(ring, yStoreys + floorH - 0.45, yStoreys + floorH, base.wall, { collide: false, holes, bottom: surf('render', '#c5c4be') });
    for (const p of resample(offset(ring, -0.6), 7, true))
      b.column(p[0], p[1], 0.32, terrain.at(p[0], p[1]) - 0.6, yStoreys + floorH - 0.45, base.wall);
  } else if (hasPlinth) {
    // Grounded concrete plinth below yStoreys so hillside buildings never drop white render into a slope or z-fight.
    b.prism(ring, low, yStoreys, surf('concrete', '#9e9c96'), { top: false, holes });
    if (yStoreys - g.min > 0.6 && !holes.length) {
      const cap = safeEave(ring, 0.05);
      b.prism(cap, yStoreys - 0.14, yStoreys, surf('concrete', '#b2afa8'), {
        top: surf('concrete', '#b2afa8'),
        bottom: surf('concrete', '#8d8b85'),
        reach: 'mid',
        collide: false,
        occlude: false,
      });
    }
  }

  // Close the underside of raised building:parts (minHeight > 0) so skybridges / cantilevers aren't hollow below.
  if (minH > 0)
    b.prism(ring, y0, y0 + 0.35, surf('concrete', '#b4b5b2'), {
      top: false,
      bottom: surf('concrete', '#a8aaa8'),
      sides: false,
      holes,
      collide: false,
      occlude: false,
    });

  const f0 = open ? 1 : 0;
  const parapet = isPitched || isCurved || isDome ? 0 : typo === 'industrial' ? 0.6 : 1.0;
  b.storeys(
    ring,
    { y0: yStoreys + f0 * floorH, floors: floors - f0, floorH, parapet, base: open || minH > 0 || hasPlinth ? undefined : low, holes },
    pick,
  );

  if (isPitched) {
    const defaultTileHex =
      typo === 'landed'
        ? LANDED_ROOFS[Math.floor(idHash(d.id, 13) * LANDED_ROOFS.length)]
        : d.roofMaterial === 'metal'
          ? '#7c8286'
          : '#a65f45';
    const tileMat = d.roofMaterial === 'metal' ? 'metal' : 'rooftile';
    const tileSurf = surf(tileMat, parsedRoof?.hex ?? defaultTileHex);
    if (isBoxy(ring)) pitchedRoofBox(b, ring, top, roofKind === 'gable', tileSurf, base.wall);
    else pitchedRoofPoly(b, ring, top, tileSurf, base.wall);
  } else if (isCurved) {
    curvedRoofPoly(b, ring, top, surf('metal', parsedRoof?.hex ?? '#8c9194'), base.wall);
  } else if (isDome) {
    domeRoof(b, ring, top, surf('metal', parsedRoof?.hex ?? '#8f9498'));
  } else {
    b.roof(ring, top, parapet, deck, base.wall, holes);
    if (spec?.crown) {
      const c = spec.crown;
      b.prism(offset(ring, c.out), top + parapet - 0.4, top + parapet + c.height, c.surface, {
        top: deck,
        bottom: c.surface,
        holes,
      });
    } else if (typo === 'condo' && floors >= 8 && !holes.length) {
      // Subtle overhanging roof crown typical of Singapore condos (generic guess).
      b.prism(offset(ring, 0.55), top + parapet - 0.15, top + parapet + 0.45, base.wall, {
        top: deck,
        bottom: surf('render', '#c8c6c0'),
        collide: false,
        occlude: false,
      });
    } else if (typo === 'hdb' && !holes.length && A > 200) {
      // HDB rooftop lift motor room / water tank enclosure (generic guess).
      hdbRoofBox(b, ring, top, base.wall);
    } else if (!holes.length) {
      const wantSolar =
        !!parsedRoof?.isSolar ||
        (roofMat !== 'hedge' &&
          roofMat !== 'glass' &&
          A >= 240 &&
          (d.style === 'academic' || d.style === 'utown' || d.style === 'rc' || d.style === 'sports' || typo === 'office') &&
          idHash(d.id, 19) < (d.style === 'academic' || d.style === 'sports' ? 0.65 : 0.4));
      if (wantSolar) solarRoofArrays(b, ring, top, d.id);
      else b.roofPlant(ring, top, surf('louvre', '#b4b6b4'));
    }
  }
  b.floor(ring, top, holes);
}

export function canopy(b: Builder, ring: Ring, y: number, terrain: Terrain, roofHex?: string, clearH?: number) {
  const o = obb(ring),
    A = Math.abs(area(ring)),
    g = terrain.range(ring),
    slope = g.max - g.min,
    minW = Math.min(o.hu, o.hv) * 2,
    maxL = Math.max(o.hu, o.hv) * 2,
    head = clearH ?? clamp(y - g.max, 2.8, 4.6),
    roofSurf = surf('metal', roofHex ?? '#a8aeb0'),
    soffitSurf = surf('render', '#d6d6d0'),
    fasciaSurf = surf('metal', '#4e5458'),
    postSurf = surf('metal', '#8e9396'),
    padSurf = surf('concrete', '#b4aea2');

  let roofY = (_x: number, _z: number) => y;
  if (slope > 2.2 && maxL / Math.max(1, minW) > 2.5) {
    // Long canopy on a slope: fit a smooth tilted roof plane along the long axis so the downhill end never floats 10+ m up.
    let su = 0,
      sy = 0,
      suu = 0,
      suy = 0;
    const n = ring.length;
    for (const p of ring) {
      const u = (p[0] - o.c[0]) * o.u[0] + (p[1] - o.c[1]) * o.u[1],
        gy = terrain.at(p[0], p[1]);
      su += u;
      sy += gy;
      suu += u * u;
      suy += u * gy;
    }
    const denom = n * suu - su * su,
      k = Math.abs(denom) > 1e-4 ? (n * suy - su * sy) / denom : 0;
    let base = (sy - k * su) / n + head;
    for (const p of ring) {
      const u = (p[0] - o.c[0]) * o.u[0] + (p[1] - o.c[1]) * o.u[1];
      base = Math.max(base, terrain.at(p[0], p[1]) + head - k * u);
    }
    roofY = (x: number, z: number) => base + k * ((x - o.c[0]) * o.u[0] + (z - o.c[1]) * o.u[1]);
    const thick = 0.24,
      { pts, tris } = triangulate(ring);
    const l = Math.hypot(k, 1),
      topN: P3 = [(-o.u[0] * k) / l, 1 / l, (-o.u[1] * k) / l],
      botN: P3 = [-topN[0], -topN[1], -topN[2]];
    for (const [i0, i1, i2] of tris) {
      const a = pts[i0],
        c = pts[i1],
        d = pts[i2];
      b.face(
        [
          [a[0], roofY(a[0], a[1]) + thick, a[1]],
          [c[0], roofY(c[0], c[1]) + thick, c[1]],
          [d[0], roofY(d[0], d[1]) + thick, d[1]],
        ],
        topN,
        roofSurf,
      );
      b.face(
        [
          [a[0], roofY(a[0], a[1]), a[1]],
          [d[0], roofY(d[0], d[1]), d[1]],
          [c[0], roofY(c[0], c[1]), c[1]],
        ],
        botN,
        soffitSurf,
        'mid',
      );
    }
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        c = ring[(i + 1) % ring.length],
        en = edgeNormal(a, c),
        ya = roofY(a[0], a[1]),
        yc = roofY(c[0], c[1]);
      b.face(
        [
          [a[0], ya - 0.02, a[1]],
          [c[0], yc - 0.02, c[1]],
          [c[0], yc + thick, c[1]],
          [a[0], ya + thick, a[1]],
        ],
        [en[0], 0, en[1]],
        fasciaSurf,
        'far',
      );
    }
  } else {
    b.prism(ring, y, y + 0.24, fasciaSurf, { top: roofSurf, bottom: soffitSurf, collide: false });
    b.floor(ring, y + 0.24);
    const trimRing = safeEave(ring, 0.05);
    if (trimRing.length >= 3)
      b.prism(trimRing, y - 0.04, y + 0.26, fasciaSurf, {
        top: false,
        bottom: fasciaSurf,
        reach: 'mid',
        collide: false,
        occlude: false,
      });
  }

  // Place columns tightly inside the outer eave edge along long sides only, leaving short walkway entry ends open.
  const inset = clamp(minW * 0.08, 0.14, 0.35),
    rawIn = clean(offset(ring, -inset, 1.5), 0.1),
    colRing = rawIn.length >= 3 && Math.abs(area(rawIn)) > A * 0.3 && !isSelfIntersecting(rawIn) ? rawIn : ring;
  const cols: P2[] = [];
  const pushCol = (p: P2) => {
    if (!cols.some((q) => dist2(q, p) < 2.2)) cols.push(p);
  };
  for (let i = 0; i < colRing.length; i++) {
    const a = colRing[i],
      c = colRing[(i + 1) % colRing.length],
      L = dist2(a, c);
    pushCol(a);
    if (L >= 5.5) {
      const segs = Math.max(2, Math.round(L / 6.5));
      for (let k = 1; k < segs; k++) pushCol([a[0] + ((c[0] - a[0]) * k) / segs, a[1] + ((c[1] - a[1]) * k) / segs]);
    }
  }
  const r = A > 300 && minW > 6 ? 0.18 : 0.12,
    padW = (r + 0.08) * 2;
  for (const [px, pz] of cols) {
    const gy = terrain.at(px, pz),
      topY = roofY(px, pz);
    b.column(px, pz, r, gy - 0.5, topY, postSurf, 'far');
    b.box([px, gy - 0.35, pz], [padW, 0.63, padW], padSurf, { reach: 'near', collide: false });
  }
}

const isBoxy = (r: Ring) => {
  const o = obb(r);
  return Math.abs(area(r)) / (4 * o.hu * o.hv) > 0.86;
};

function pitchedRoofBox(b: Builder, ring: Ring, y: number, gable: boolean, tile: Surface, wall: Surface) {
  const o = obb(ring),
    over = 0.65,
    hu = o.hu + over,
    hv = o.hv + over,
    rise = clamp(o.hv * 0.48, 1.3, 5.2),
    inset = gable ? 0 : Math.min(hu, hv);
  const P = (u: number, v: number, h: number): P3 => [
    o.c[0] + o.u[0] * u - o.u[1] * v,
    y + h,
    o.c[1] + o.u[1] * u + o.u[0] * v,
  ];
  const N = (nu: number, ny: number, nv: number): P3 => {
    const l = Math.hypot(nu, ny, nv) || 1;
    return [(o.u[0] * nu - o.u[1] * nv) / l, ny / l, (o.u[1] * nu + o.u[0] * nv) / l];
  };
  b.face([P(-hu, -hv, 0), P(hu, -hv, 0), P(hu - inset, 0, rise), P(-hu + inset, 0, rise)], N(0, hv, -rise), tile);
  b.face([P(-hu, hv, 0), P(hu, hv, 0), P(hu - inset, 0, rise), P(-hu + inset, 0, rise)], N(0, hv, rise), tile);
  for (const s of [-1, 1])
    b.face(
      [P(s * hu, -hv, 0), P(s * hu, hv, 0), P(s * (hu - inset), 0, rise)],
      gable ? N(s, 0, 0) : N(s * rise, inset || 1, 0),
      gable ? wall : tile,
    );
  b.prism(
    [P(-hu, -hv, 0), P(hu, -hv, 0), P(hu, hv, 0), P(-hu, hv, 0)].map((p): P2 => [p[0], p[2]]),
    y - 0.16,
    y,
    surf('render', '#e4e0d6'),
    { top: false, bottom: surf('render', '#d4d0c5'), collide: false, occlude: false },
  );
}

/** Check if a ring has any self-intersecting non-adjacent edges. */
function isSelfIntersecting(r: Ring): boolean {
  const n = r.length;
  const ccw = (a: P2, b: P2, c: P2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let i = 0; i < n; i++) {
    const a = r[i],
      b = r[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = r[j],
        d = r[(j + 1) % n];
      const d1 = ccw(a, b, c),
        d2 = ccw(a, b, d),
        d3 = ccw(c, d, a),
        d4 = ccw(c, d, b);
      if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
    }
  }
  return false;
}

/** Safe outward eave overhang that falls back to smaller overhang if a tight concavity would self-intersect. */
function safeEave(ring: Ring, over = 0.45): P2[] {
  for (const d of [over, over * 0.45, 0]) {
    if (d === 0) return ring.slice();
    const out = clean(offset(ring, d, 1.8), 0.05);
    if (out.length >= 3 && area(out) > area(ring) * 0.9 && !isSelfIntersecting(out)) return out;
  }
  return ring.slice();
}

/**
 * Watertight 2D constrained Delaunay triangulation of a simple polygon + interior Steiner points.
 * Recovers every boundary edge explicitly so concave L/T/U/irregular footprints never have missing edges or holes.
 */
function constrainedTriangulate(boundary: P2[], interior: P2[]): { pts: P2[]; tris: [number, number, number][] } {
  const B = boundary.length;
  const pts: P2[] = [...boundary, ...interior];
  const [x0, z0, x1, z1] = bbox(pts);
  const dx = Math.max(1, x1 - x0),
    dz = Math.max(1, z1 - z0),
    span = Math.max(dx, dz) * 12;
  const cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2;
  const s0 = pts.length,
    s1 = s0 + 1,
    s2 = s0 + 2;
  pts.push([cx - span, cz - span], [cx + span * 2, cz - span], [cx, cz + span * 2]);

  type Tri = [number, number, number];
  let tris: Tri[] = [[s0, s1, s2]];

  const inCircum = (t: Tri, p: P2): boolean => {
    const [ax, ay] = pts[t[0]],
      [bx, by] = pts[t[1]],
      [cx0, cy0] = pts[t[2]];
    const adx = ax - p[0],
      ady = ay - p[1];
    const bdx = bx - p[0],
      bdy = by - p[1];
    const cdx = cx0 - p[0],
      cdy = cy0 - p[1];
    const orient = (bx - ax) * (cy0 - ay) - (by - ay) * (cx0 - ax);
    const det =
      (adx * adx + ady * ady) * (bdx * cdy - cdx * bdy) -
      (bdx * bdx + bdy * bdy) * (adx * cdy - cdx * ady) +
      (cdx * cdx + cdy * cdy) * (adx * bdy - bdx * ady);
    return orient > 0 ? det > 1e-10 : det < -1e-10;
  };

  for (let pi = 0; pi < s0; pi++) {
    const p = pts[pi];
    const bad: Tri[] = [];
    const keep: Tri[] = [];
    for (const t of tris) {
      if (inCircum(t, p)) bad.push(t);
      else keep.push(t);
    }
    if (!bad.length) continue;
    // Boundary edges of the star-shaped cavity appear in exactly one bad triangle.
    const edgeCount = new Map<string, [number, number, number]>();
    for (const t of bad) {
      for (const [u, v] of [
        [t[0], t[1]],
        [t[1], t[2]],
        [t[2], t[0]],
      ] as [number, number][]) {
        const key = u < v ? `${u},${v}` : `${v},${u}`;
        const cur = edgeCount.get(key);
        if (cur) cur[2]++;
        else edgeCount.set(key, [u, v, 1]);
      }
    }
    for (const [u, v, cnt] of edgeCount.values()) if (cnt === 1) keep.push([u, v, pi]);
    tris = keep;
  }
  tris = tris.filter((t) => t[0] < s0 && t[1] < s0 && t[2] < s0);
  pts.length = s0;

  // Recover any boundary edge (a, b) crossed by Delaunay edges by splitting the crossing cavity along (a, b).
  const cross = (a: P2, b: P2, c: P2, d: P2): boolean => {
    const ccw = (p: P2, q: P2, r: P2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const d1 = ccw(a, b, c),
      d2 = ccw(a, b, d),
      d3 = ccw(c, d, a),
      d4 = ccw(c, d, b);
    return ((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9));
  };
  const hasEdge = (a: number, b: number) =>
    tris.some((t) => (t[0] === a || t[1] === a || t[2] === a) && (t[0] === b || t[1] === b || t[2] === b));

  for (let i = 0; i < B; i++) {
    const a = i,
      b = (i + 1) % B;
    if (hasEdge(a, b)) continue;
    const pa = pts[a],
      pb = pts[b];
    const hit: Tri[] = [];
    const rest: Tri[] = [];
    for (const t of tris) {
      const es: [number, number][] = [
        [t[0], t[1]],
        [t[1], t[2]],
        [t[2], t[0]],
      ];
      if (es.some(([u, v]) => u !== a && u !== b && v !== a && v !== b && cross(pa, pb, pts[u], pts[v]))) hit.push(t);
      else rest.push(t);
    }
    if (!hit.length) continue;
    // Collect directed boundary loop of the cavity.
    const nextMap = new Map<number, number[]>();
    const edgeSet = new Map<string, [number, number, number]>();
    for (const t of hit) {
      // Orient CCW
      const ar = (pts[t[1]][0] - pts[t[0]][0]) * (pts[t[2]][1] - pts[t[0]][1]) - (pts[t[1]][1] - pts[t[0]][1]) * (pts[t[2]][0] - pts[t[0]][0]);
      const ord: Tri = ar >= 0 ? t : [t[0], t[2], t[1]];
      for (const [u, v] of [
        [ord[0], ord[1]],
        [ord[1], ord[2]],
        [ord[2], ord[0]],
      ] as [number, number][]) {
        const key = u < v ? `${u},${v}` : `${v},${u}`;
        const cur = edgeSet.get(key);
        if (cur) cur[2]++;
        else edgeSet.set(key, [u, v, 1]);
      }
    }
    for (const [u, v, cnt] of edgeSet.values()) {
      if (cnt !== 1) continue;
      const list = nextMap.get(u);
      if (list) list.push(v);
      else nextMap.set(u, [v]);
    }
    const walk = (start: number, end: number): number[] => {
      const chain = [start];
      let cur = start;
      for (let guard = 0; guard < 200 && cur !== end; guard++) {
        const nx = nextMap.get(cur)?.[0];
        if (nx === undefined) break;
        chain.push(nx);
        cur = nx;
      }
      return chain;
    };
    const left = walk(a, b);
    const right = walk(b, a);
    if (left.length >= 3 && right.length >= 3 && left[left.length - 1] === b && right[right.length - 1] === a) {
      for (const polyIdx of [left, right]) {
        const { tris: sub } = triangulate(polyIdx.map((idx) => pts[idx]));
        for (const st of sub) rest.push([polyIdx[st[0]], polyIdx[st[1]], polyIdx[st[2]]]);
      }
      tris = rest;
    }
  }

  // Keep only triangles strictly inside the boundary polygon.
  const insideTris = tris.filter((t) => {
    const mx = (pts[t[0]][0] + pts[t[1]][0] + pts[t[2]][0]) / 3;
    const mz = (pts[t[0]][1] + pts[t[1]][1] + pts[t[2]][1]) / 3;
    return inside(boundary, mx, mz);
  });
  return { pts, tris: insideTris };
}

/**
 * Watertight hipped roof on any L, T, U or irregular simple polygon using the exact distance-to-eave heightfield
 * (constant-slope medial-axis surface) over a constrained Delaunay triangulation.
 */
function pitchedRoofPoly(b: Builder, ring: Ring, y: number, tile: Surface, _wall: Surface) {
  const eave = safeEave(ring, 0.45);
  const o = obb(eave);
  const step = clamp(Math.min(o.hu, o.hv) * 0.45, 2.2, 4.0);
  // Resample long boundary edges so the triangulation follows every wing cleanly.
  const boundary: P2[] = [];
  for (let i = 0; i < eave.length; i++) {
    const a = eave[i],
      c = eave[(i + 1) % eave.length],
      L = dist2(a, c);
    const segs = Math.max(1, Math.round(L / step));
    for (let k = 0; k < segs; k++) boundary.push([a[0] + ((c[0] - a[0]) * k) / segs, a[1] + ((c[1] - a[1]) * k) / segs]);
  }
  const interior: P2[] = [];
  const ux = o.u[0],
    uz = o.u[1],
    vx = -uz,
    vz = ux;
  const gStep = step;
  for (let u = -o.hu + gStep * 0.5; u < o.hu; u += gStep)
    for (let v = -o.hv + gStep * 0.5; v < o.hv; v += gStep) {
      let x = o.c[0] + ux * u + vx * v,
        z = o.c[1] + uz * u + vz * v;
      if (!inside(eave, x, z)) continue;
      let d = ringDist(eave, x, z);
      if (d < gStep * 0.4) continue;
      // Nudge points near the ridge onto the medial axis so ridge crests are crisp.
      for (let it = 0; it < 2; it++) {
        const eps = 0.25;
        const gx = ringDist(eave, x + eps, z) - ringDist(eave, x - eps, z);
        const gz = ringDist(eave, x, z + eps) - ringDist(eave, x, z - eps);
        const gl = Math.hypot(gx, gz);
        if (gl < 0.12) break; // already on ridge
        const nx = x + (gx / gl) * 0.45,
          nz = z + (gz / gl) * 0.45;
        if (inside(eave, nx, nz) && ringDist(eave, nx, nz) > d) {
          x = nx;
          z = nz;
          d = ringDist(eave, x, z);
        }
      }
      if (!interior.some((q) => dist2(q, [x, z]) < gStep * 0.45)) interior.push([x, z]);
    }

  const { pts, tris } = constrainedTriangulate(boundary, interior);
  if (!tris.length) {
    // Safety fallback: flat roof if polygon is pathological.
    b.roof(ring, y, 0.5, tile, tile);
    return;
  }
  const pitch = 0.42; // ~23 deg typical Singapore clay-tile roof slope
  const maxRise = clamp(o.hv * 0.5, 1.5, 5.2);
  const B = boundary.length;
  const P3s: P3[] = pts.map((p, i) => [p[0], y + (i < B ? 0 : Math.min(maxRise, ringDist(eave, p[0], p[1]) * pitch)), p[1]]);
  for (const [i0, i1, i2] of tris) {
    const a = P3s[i0],
      c = P3s[i1],
      d = P3s[i2];
    const ax = c[0] - a[0],
      ay = c[1] - a[1],
      az = c[2] - a[2];
    const bx = d[0] - a[0],
      by = d[1] - a[1],
      bz = d[2] - a[2];
    let nx = ay * bz - az * by,
      ny = az * bx - ax * bz,
      nz = ax * by - ay * bx;
    if (ny < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    const l = Math.hypot(nx, ny, nz) || 1;
    b.face([a, c, d], [nx / l, ny / l, nz / l], tile);
  }
  b.prism(eave, y - 0.16, y, surf('render', '#e4e0d6'), {
    top: false,
    bottom: surf('render', '#d4d0c5'),
    collide: false,
    occlude: false,
  });
}

/** Shallow barrel-vault curved roof over any footprint, with vertical gable walls closing the curved ends. */
function curvedRoofPoly(b: Builder, ring: Ring, y: number, metal: Surface, wall: Surface) {
  const eave = safeEave(ring, 0.35);
  const o = obb(eave);
  const rise = clamp(o.hv * 0.24, 1.0, 3.6);
  const ux = o.u[0],
    uz = o.u[1],
    vx = -uz,
    vz = ux;
  const heightAt = (p: P2) => {
    const v = (p[0] - o.c[0]) * vx + (p[1] - o.c[1]) * vz;
    const t = clamp(Math.abs(v) / Math.max(1, o.hv), 0, 1);
    return rise * (1 - t * t);
  };
  const step = clamp(Math.min(o.hu, o.hv) * 0.4, 2.5, 5.0);
  const boundary: P2[] = [];
  for (let i = 0; i < eave.length; i++) {
    const a = eave[i],
      c = eave[(i + 1) % eave.length],
      L = dist2(a, c);
    const segs = Math.max(1, Math.round(L / step));
    for (let k = 0; k < segs; k++) boundary.push([a[0] + ((c[0] - a[0]) * k) / segs, a[1] + ((c[1] - a[1]) * k) / segs]);
  }
  const interior: P2[] = [];
  for (let u = -o.hu + step * 0.5; u < o.hu; u += step)
    for (let v = -o.hv + step * 0.5; v < o.hv; v += step) {
      const p: P2 = [o.c[0] + ux * u + vx * v, o.c[1] + uz * u + vz * v];
      if (inside(eave, p[0], p[1]) && ringDist(eave, p[0], p[1]) > step * 0.35) interior.push(p);
    }
  const { pts, tris } = constrainedTriangulate(boundary, interior);
  const P3s: P3[] = pts.map((p) => [p[0], y + heightAt(p), p[1]]);
  for (const [i0, i1, i2] of tris) {
    const a = P3s[i0],
      c = P3s[i1],
      d = P3s[i2];
    const ax = c[0] - a[0],
      ay = c[1] - a[1],
      az = c[2] - a[2];
    const bx = d[0] - a[0],
      by = d[1] - a[1],
      bz = d[2] - a[2];
    let nx = ay * bz - az * by,
      ny = az * bx - ax * bz,
      nz = ax * by - ay * bx;
    if (ny < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    const l = Math.hypot(nx, ny, nz) || 1;
    b.face([a, c, d], [nx / l, ny / l, nz / l], metal);
  }
  // Close vertical gable walls under the vault curve along the eave perimeter.
  for (let i = 0; i < boundary.length; i++) {
    const a = boundary[i],
      c = boundary[(i + 1) % boundary.length];
    const ha = heightAt(a),
      hc = heightAt(c);
    if (ha < 0.05 && hc < 0.05) continue;
    const n = edgeNormal(a, c);
    b.face(
      [
        [a[0], y, a[1]],
        [c[0], y, c[1]],
        [c[0], y + hc, c[1]],
        [a[0], y + ha, a[1]],
      ],
      [n[0], 0, n[1]],
      wall,
    );
  }
  b.prism(eave, y - 0.18, y, surf('render', '#dcd9d0'), {
    top: false,
    bottom: surf('render', '#cfccc3'),
    collide: false,
    occlude: false,
  });
}

function domeRoof(b: Builder, ring: Ring, y: number, s: Surface) {
  const o = obb(ring);
  const r = Math.min(o.hu, o.hv) * 0.85;
  const h = clamp(r * 0.65, 1.5, 6);
  b.roof(ring, y, 0.5, s, s);
  const rings = 4,
    segs = 12;
  for (let k = 0; k < rings; k++) {
    const a0 = (k / rings) * (Math.PI / 2),
      a1 = ((k + 1) / rings) * (Math.PI / 2);
    const r0 = Math.cos(a0) * r,
      y0 = y + Math.sin(a0) * h;
    const r1 = Math.cos(a1) * r,
      y1 = y + Math.sin(a1) * h;
    for (let i = 0; i < segs; i++) {
      const t0 = (i / segs) * Math.PI * 2,
        t1 = ((i + 1) / segs) * Math.PI * 2;
      const p0: P3 = [o.c[0] + Math.cos(t0) * r0, y0, o.c[1] + Math.sin(t0) * r0];
      const p1: P3 = [o.c[0] + Math.cos(t1) * r0, y0, o.c[1] + Math.sin(t1) * r0];
      const p2: P3 = [o.c[0] + Math.cos(t1) * r1, y1, o.c[1] + Math.sin(t1) * r1];
      const p3: P3 = [o.c[0] + Math.cos(t0) * r1, y1, o.c[1] + Math.sin(t0) * r1];
      const tm = (t0 + t1) / 2,
        am = (a0 + a1) / 2;
      b.face(k === rings - 1 ? [p0, p1, p2] : [p0, p1, p2, p3], [Math.cos(tm) * Math.cos(am), Math.sin(am), Math.sin(tm) * Math.cos(am)], s);
    }
  }
}

/** HDB rooftop water-tank & lift motor room box (generic guess for typical Singapore HDB silhouette). */
function hdbRoofBox(b: Builder, ring: Ring, y: number, wall: Surface) {
  const o = obb(ring);
  const yaw = Math.atan2(o.u[1], o.u[0]);
  const w = clamp(o.hu * 0.45, 4.5, 11),
    d = clamp(o.hv * 0.55, 3.5, 7);
  if (inside(ring, o.c[0], o.c[1]) && ringDist(ring, o.c[0], o.c[1]) > Math.min(w, d) * 0.45) {
    b.box([o.c[0], y, o.c[1]], [w, 2.8, d], surf('render', scaleHex(wall.hex, 0.94)), {
      yaw,
      reach: 'far',
      top: surf('membrane', '#9e9f9c'),
    });
  }
}

/** Tilted rooftop solar PV arrays placed strictly inside a flat roof polygon (ported from old campus.ts). */
function solarRoofArrays(b: Builder, ring: Ring, y: number, id: string) {
  const o = obb(ring);
  if (o.hu < 5 || o.hv < 4) return;
  const ux = o.u[0],
    uz = o.u[1],
    vx = -uz,
    vz = ux;
  const bankW = 4.6,
    bankD = 2.0,
    stepU = 5.5,
    stepV = 3.2,
    margin = 1.8;
  const tilt = 0.24,
    l = Math.hypot(bankD, tilt),
    nrm: P3 = [(-vx * tilt) / l, bankD / l, (-vz * tilt) / l];
  const pv = surf('solar', mixHex('#1c2a3c', '#263950', idHash(id, 23)));
  const safe = (x: number, z: number) => inside(ring, x, z) && ringDist(ring, x, z) >= margin;
  let placed = 0;
  for (let u = -o.hu + margin + bankW / 2; u <= o.hu - margin - bankW / 2 && placed < 28; u += stepU) {
    for (let v = -o.hv + margin + bankD / 2; v <= o.hv - margin - bankD / 2 && placed < 28; v += stepV) {
      const cx = o.c[0] + ux * u + vx * v,
        cz = o.c[1] + uz * u + vz * v;
      const hw = bankW / 2,
        hd = bankD / 2;
      const c0: P2 = [cx - ux * hw - vx * hd, cz - uz * hw - vz * hd];
      const c1: P2 = [cx + ux * hw - vx * hd, cz + uz * hw - vz * hd];
      const c2: P2 = [cx + ux * hw + vx * hd, cz + uz * hw + vz * hd];
      const c3: P2 = [cx - ux * hw + vx * hd, cz - uz * hw + vz * hd];
      if (!safe(c0[0], c0[1]) || !safe(c1[0], c1[1]) || !safe(c2[0], c2[1]) || !safe(c3[0], c3[1])) continue;
      b.face(
        [
          [c0[0], y + 0.14, c0[1]],
          [c1[0], y + 0.14, c1[1]],
          [c2[0], y + 0.14 + tilt, c2[1]],
          [c3[0], y + 0.14 + tilt, c3[1]],
        ],
        nrm,
        pv,
        'far',
      );
      placed++;
    }
  }
}
