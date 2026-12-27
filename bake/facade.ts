import type { Surface } from '../shared/materials.ts';
import { surf } from '../shared/materials.ts';
import { dist2, edgeNormal, hash, type P2, type P3 } from './geom.ts';
import { mixHex, packSurface, scaleHex, type Mesh } from './mesh.ts';

/** A repeating storey-and-bay wall. Every number is metres. The same recipe yields all four levels of detail. */
export interface FacadeRecipe {
  kind: 'punched' | 'ribbon' | 'curtain' | 'blank';
  wall: Surface;
  glass: Surface;
  /** Window bay width; the wall is divided into whole bays nearest to this. */
  bay: number;
  /** Punched only: window width as a share of the bay. */
  open?: number;
  sill: number;
  head: number;
  /** Depth the glass sits behind the wall face. */
  reveal: number;
  mullion?: { width: number; depth: number; surface: Surface };
  /** Vertical fins every n bays. */
  fins?: { every: number; depth: number; width: number; surface: Surface };
  /** Projecting slab edge or sunshade at each floor line. */
  ledge?: { depth: number; thick: number; at: number; surface: Surface };
  /** Punched only: a separate shelf over each window, where `ledge` would run the whole wall. */
  hood?: { depth: number; thick: number; surface: Surface };
  /** Colour of the spandrel band; defaults to the wall. */
  spandrel?: Surface;
  /** Solid pier left at each end of a wall. */
  endPier?: number;
}

export interface WallSpan {
  a: P2;
  b: P2;
  y0: number;
  floors: number;
  floorH: number;
  y1: number;
}

/** A frame on one wall: u along it, y up, o out of it. */
class Wall {
  readonly n: P3;
  readonly len: number;
  private a: P2;
  private t: P2;
  constructor(a: P2, b: P2) {
    this.a = a;
    this.len = dist2(a, b);
    this.t = [(b[0] - a[0]) / this.len, (b[1] - a[1]) / this.len];
    const n = edgeNormal(a, b);
    this.n = [n[0], 0, n[1]];
  }
  p(u: number, y: number, o: number): P3 {
    return [this.a[0] + this.t[0] * u + this.n[0] * o, y, this.a[1] + this.t[1] * u + this.n[2] * o];
  }
  along(s: 1 | -1): P3 {
    return [this.t[0] * s, 0, this.t[1] * s];
  }
  rect(m: Mesh, u0: number, u1: number, y0: number, y1: number, o: number, c: number) {
    if (u1 - u0 > 1e-3 && y1 - y0 > 1e-3)
      m.quad(this.p(u0, y0, o), this.p(u1, y0, o), this.p(u1, y1, o), this.p(u0, y1, o), this.n, c);
  }
  /** Box standing out from the wall; its back is never drawn. */
  bar(m: Mesh, u0: number, u1: number, y0: number, y1: number, o0: number, o1: number, c: number) {
    this.rect(m, u0, u1, y0, y1, o1, c);
    m.quad(this.p(u0, y0, o0), this.p(u0, y0, o1), this.p(u0, y1, o1), this.p(u0, y1, o0), this.along(-1), c);
    m.quad(this.p(u1, y0, o0), this.p(u1, y0, o1), this.p(u1, y1, o1), this.p(u1, y1, o0), this.along(1), c);
    m.quad(this.p(u0, y1, o0), this.p(u1, y1, o0), this.p(u1, y1, o1), this.p(u0, y1, o1), [0, 1, 0], c);
    m.quad(this.p(u0, y0, o0), this.p(u1, y0, o0), this.p(u1, y0, o1), this.p(u0, y0, o1), [0, -1, 0], c);
  }
  /** The four faces of a recess, looking inwards. */
  recess(m: Mesh, u0: number, u1: number, y0: number, y1: number, d: number, c: number) {
    m.quad(this.p(u0, y0, 0), this.p(u0, y0, -d), this.p(u0, y1, -d), this.p(u0, y1, 0), this.along(1), c);
    m.quad(this.p(u1, y0, 0), this.p(u1, y0, -d), this.p(u1, y1, -d), this.p(u1, y1, 0), this.along(-1), c);
    m.quad(this.p(u0, y0, 0), this.p(u1, y0, 0), this.p(u1, y0, -d), this.p(u0, y0, -d), [0, 1, 0], c);
    m.quad(this.p(u0, y1, 0), this.p(u1, y1, 0), this.p(u1, y1, -d), this.p(u0, y1, -d), [0, -1, 0], c);
  }
}

/** Panes differ slightly in tint, as real ones do; it breaks up large glazed walls without a texture. */
const paneCol = (s: Surface, ...k: number[]) =>
  packSurface(surf(s.mat, scaleHex(s.hex, 0.86 + (0.26 * Math.round(hash(...k) * 5)) / 5)));

export function wallFacade(lods: Mesh[], w: WallSpan, r: FacadeRecipe) {
  if (dist2(w.a, w.b) < 1e-4 || w.y1 - w.y0 < 1e-4) return;
  const f = new Wall(w.a, w.b),
    L = f.len,
    wall = packSurface(r.wall),
    span = packSurface(r.spandrel ?? r.wall);
  const pier = Math.min(r.endPier ?? 0.35, L * 0.2);
  const usable = L - 2 * pier,
    bay = Math.max(0.4, r.bay),
    n = Math.max(1, Math.round(usable / bay)),
    bw = usable / n;
  const open = r.kind === 'punched' ? Math.max(0, Math.min(1, r.open ?? 0.6)) : 1;
  const blank =
    r.kind === 'blank' || usable < Math.min(1.4, bay * 0.6) || r.head <= r.sill + 0.05 || w.floors <= 0 || w.floorH <= 0;
  const top = w.y0 + w.floors * w.floorH,
    share = blank ? 0 : Math.max(0, Math.min(1, ((r.head - r.sill) / w.floorH) * open * (usable / L)));
  const mean = packSurface(
    surf(share > 0.75 ? 'glass' : r.wall.mat, mixHex((r.spandrel ?? r.wall).hex, r.glass.hex, share)),
  );

  f.rect(lods[3], 0, L, w.y0, w.y1, 0, mean);
  if (blank) {
    for (let l = 0; l < 3; l++) f.rect(lods[l], 0, L, w.y0, w.y1, 0, wall);
    return;
  }

  const strip = packSurface(
    surf(open > 0.75 ? 'glass' : r.wall.mat, mixHex(r.wall.hex, r.glass.hex, open * (usable / L))),
  );
  for (let l = 0; l < 3; l++) {
    const m = lods[l];
    if (l === 2 && L < 3) {
      f.rect(m, 0, L, w.y0, w.y1, 0, mean);
      continue;
    }
    let prev = w.y0;
    for (let k = 0; k < w.floors; k++) {
      const s = w.y0 + k * w.floorH + r.sill,
        h = w.y0 + k * w.floorH + r.head,
        first = k === 0;
      f.rect(m, 0, L, prev, s, 0, first ? wall : span);
      prev = h;
      if (l === 2) {
        f.rect(m, 0, L, s, h, 0, strip);
        continue;
      }
      const d = l === 0 ? r.reveal : 0;
      if (r.kind === 'punched') {
        const ww = bw * open,
          gap = (bw - ww) / 2;
        for (let i = 0; i <= n; i++)
          f.rect(m, i ? pier + i * bw - gap : 0, i < n ? pier + i * bw + gap : L, s, h, 0, wall);
        for (let i = 0; i < n; i++) {
          const u0 = pier + i * bw + gap,
            u1 = u0 + ww;
          f.rect(m, u0, u1, s, h, -d, paneCol(r.glass, w.a[0], w.a[1], i, k));
          if (r.hood && l < 2)
            f.bar(m, u0 - 0.1, u1 + 0.1, h, h + r.hood.thick, 0, r.hood.depth, packSurface(r.hood.surface));
          if (l === 0) {
            f.recess(m, u0, u1, s, h, d, wall);
            if (r.mullion)
              f.rect(
                m,
                (u0 + u1 - r.mullion.width) / 2,
                (u0 + u1 + r.mullion.width) / 2,
                s,
                h,
                -d + 0.04,
                packSurface(r.mullion.surface),
              );
          }
        }
      } else {
        f.rect(m, 0, pier, s, h, 0, wall);
        f.rect(m, L - pier, L, s, h, 0, wall);
        if (l === 0) {
          for (let i = 0; i < n; i++)
            f.rect(m, pier + i * bw, pier + (i + 1) * bw, s, h, -d, paneCol(r.glass, w.a[0], w.a[1], i, k));
          if (d > 0.02) f.recess(m, pier, L - pier, s, h, d, span);
        } else f.rect(m, pier, L - pier, s, h, 0, packSurface(r.glass));
      }
      if (r.ledge && l < 2) {
        const y = w.y0 + k * w.floorH + r.ledge.at;
        f.bar(m, 0, L, y, y + r.ledge.thick, 0, r.ledge.depth, packSurface(r.ledge.surface));
      }
      if (l === 0 && r.mullion && r.kind === 'ribbon')
        for (let i = 1; i < n; i++)
          f.bar(
            m,
            pier + i * bw - r.mullion.width / 2,
            pier + i * bw + r.mullion.width / 2,
            s,
            h,
            -d,
            -d + r.mullion.depth,
            packSurface(r.mullion.surface),
          );
    }
    f.rect(m, 0, L, prev, w.y1, 0, span);
    if (l === 0 && r.mullion && r.kind === 'curtain')
      for (let i = 0; i <= n; i++)
        f.bar(
          m,
          pier + i * bw - r.mullion.width / 2,
          pier + i * bw + r.mullion.width / 2,
          w.y0 + r.sill,
          top - w.floorH + r.head,
          -r.reveal,
          r.mullion.depth,
          packSurface(r.mullion.surface),
        );
    if (l < 2 && r.fins)
      for (let i = 0; i <= n; i += r.fins.every)
        f.bar(
          m,
          pier + i * bw - r.fins.width / 2,
          pier + i * bw + r.fins.width / 2,
          w.y0,
          w.y1,
          0,
          r.fins.depth,
          packSurface(r.fins.surface),
        );
  }
}
