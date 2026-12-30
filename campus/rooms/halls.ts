import { clean, edgeNormal, offset, surf, type Builder, type FacadeRecipe, type Grade, type P2, type Ring, type Site, type Surface } from '../../bake/builder.ts';
import { wall as bays } from '../central/kit.ts';
import { bed, inset, shell, theatre, type Door, type Theatre, type TheatreLook } from './theatre.ts';

/** A lecture theatre that is a building of its own, entered from the back. */
export interface HallSpec {
  outline: P2[];
  /** The edge of `outline` behind the last row and the edge behind the stage. */
  back: number;
  stage: number;
  doors: Door[];
  yBack: number;
  yFront: number;
  ceil: number;
  /** Top of the outside walls. */
  top: number;
  wall: Surface;
  cap: Surface;
  look: TheatreLook;
  /** Wall thickness, by edge or one for all. */
  thick?: number | number[];
  facade?: { recipe: FacadeRecipe; floors: number; y0: number };
  behind?: number;
  apron?: number;
  row?: number;
  screens?: number;
  aisles?: number[];
}

const mid = (r: Ring, i: number): P2 => {
  const [a, c] = [r[i]!, r[(i + 1) % r.length]!];
  return [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
};
function plan(h: HallSpec): Theatre {
  const ring = inset(h.outline, h.thick ?? 0.5),
    back = mid(ring, h.back),
    n = edgeNormal(ring[h.back]!, ring[(h.back + 1) % ring.length]!),
    far = mid(ring, h.stage),
    sill = typeof h.thick === 'object' ? h.thick[h.back]! : (h.thick ?? 0.5);
  return {
    ...h,
    ring,
    back,
    sill,
    facing: (Math.atan2(-n[1], -n[0]) * 180) / Math.PI,
    depth: -((far[0] - back[0]) * n[0] + (far[1] - back[1]) * n[1]),
  };
}
export const hallBed = (h: HallSpec): Grade => bed(h.outline, plan(h));

export function hall(b: Builder, site: Site, h: HallSpec) {
  const low = Math.min(h.yFront, ...h.outline.map(([x, z]) => site.ground(x, z))) - 1.5,
    out = clean(h.outline),
    f = h.facade;
  shell(b, out, {
    y0: low,
    y1: h.top,
    wall: h.wall,
    doors: h.doors.map((d) => ({ ...d, y: h.yBack })),
    facade:
      f &&
      ((p, q) => {
        b.prism([p, q, [q[0] + 0.01, q[1] + 0.01]], low, f.y0, h.wall, { reach: 'always' });
        bays(b, p, q, f.y0, f.floors, (h.top - f.y0) / f.floors, h.top, f.recipe);
      }),
  });
  b.prism(offset(out, 0.3), h.top, h.top + 0.9, h.cap, { top: surf('membrane', '#9b9d9c'), bottom: h.cap, reach: 'always' });
  theatre(b, plan(h));
}
