import {
  clean,
  defineBuilding,
  dist2,
  obb,
  offset,
  type Builder,
  type FacadeRecipe,
  type P2,
  type Site,
} from '../../bake/builder.ts';
import { groundRange, localRect, PAL, pitchedRoof, plinth, wallBox, wallQuad } from './kit.ts';

/**
 * College of Alice & Peter Tan (CAPT) and Residential College 4 (RC4).
 *
 * Evidence:
 * - yalenus-cendana-01.jpg (lower-right background): shows RC4/CAPT's long facade clearly: crisp white
 *   concrete outer frame and top parapet with small square vent openings, white structural piers every
 *   ~3 bays, white horizontal floor slabs, and deep warm bronze-brown vertical balcony fins framing dark
 *   recessed openings.
 * - legacy.yale-nus.edu.sg aerial (view-only, docs/sources/utown-res.md): two 18-storey white slab towers
 *   with central recessed dark slot on both short ends, white rooftop plant boxes, and 3-4 storey white
 *   podium/hall blocks with grey metal roofs and planted courts.
 */

const HALL_RECIPE: FacadeRecipe = {
  kind: 'punched',
  wall: PAL.white,
  glass: PAL.greenGlass,
  bay: 3.5,
  open: 0.52,
  sill: 0.7,
  head: 2.8,
  reveal: 0.35,
  endPier: 1.0,
  mullion: { width: 0.07, depth: 0, surface: PAL.bronzeDark },
  ledge: { depth: 0.35, thick: 0.14, at: 2.85, surface: PAL.whiteWarm },
};

/**
 * Long facade of CAPT / RC4 tower (yalenus-cendana-01.jpg lower-right):
 * white frame perimeter, white structural piers every 3 bays, white slab bands,
 * and warm bronze-brown deep vertical balcony fins framing recessed dark glass/balconies.
 */
function captLongFace(b: Builder, a: P2, c: P2, y0: number, floors: number, fh: number, paraH: number) {
  const L = dist2(a, c);
  const y1 = y0 + floors * fh;
  const topY = y1 + paraH;

  // Base white wall
  wallQuad(b, a, c, 0, L, y0, topY, 0, PAL.white, 'always');

  const endFrame = 1.6;
  const usable = L - 2 * endFrame;
  const bay = 2.75;
  const n = Math.max(4, Math.round(usable / bay));
  const bw = usable / n;

  // Crisp white end-frame borders standing proud
  wallBox(b, a, c, 0, endFrame, y0, topY, 0.02, 0.36, PAL.white, 'far');
  wallBox(b, a, c, L - endFrame, L, y0, topY, 0.02, 0.36, PAL.white, 'far');
  // Top white parapet crown band with small square vent openings (visible in yalenus-cendana-01.jpg)
  wallBox(b, a, c, 0, L, y1, topY, 0.02, 0.36, PAL.white, 'far');
  for (let i = 0; i < n; i += 2) {
    const uc = endFrame + (i + 0.5) * bw;
    wallQuad(b, a, c, uc - 0.35, uc + 0.35, y1 + 0.65, y1 + 1.35, 0.38, PAL.darkHood, 'mid');
  }

  // White structural vertical piers every 3 bays
  for (let i = 0; i <= n; i++) {
    const u = endFrame + i * bw;
    if (i > 0 && i < n && i % 3 === 0) {
      wallBox(b, a, c, u - 0.3, u + 0.3, y0, y1, 0.02, 0.42, PAL.white, 'far');
    } else if (i > 0 && i < n) {
      // Deep warm bronze-brown vertical balcony fin dividers (the signature texture in yalenus-cendana-01!)
      wallBox(b, a, c, u - 0.14, u + 0.14, y0, y1, 0.02, 0.56, PAL.bronzeFin, 'far');
    }
  }

  // Per-floor recessed dark balconies/windows + white slab bands + bronze horizontal rail bars
  for (let k = 0; k < floors; k++) {
    const fy = y0 + k * fh;
    // White horizontal floor slab line
    wallBox(b, a, c, endFrame, L - endFrame, fy, fy + 0.32, 0.02, 0.34, PAL.white, 'far');
    // Dark recessed glazing/balcony void across each bay
    for (let i = 0; i < n; i++) {
      const u0 = endFrame + i * bw + 0.16;
      const u1 = endFrame + (i + 1) * bw - 0.16;
      wallQuad(b, a, c, u0, u1, fy + 0.34, fy + fh - 0.08, 0.04, PAL.darkGlass, 'far');
      // Warm bronze balcony screen / balustrade at lower third
      wallBox(b, a, c, u0, u1, fy + 0.34, fy + 1.15, 0.38, 0.48, PAL.bronzeDark, 'mid');
    }
  }
}

/** Build CAPT (w124543527) or RC4 (w124543999) notched-end 18-storey tower. */
function buildNotchedTower(b: Builder, site: Site, id: string) {
  const d = site.def(id);
  const ring = clean(d.poly);
  const g = groundRange(site, ring);
  const y0 = g.min + 0.2;

  const podFloors = 3;
  const podFh = 3.5;
  const podTop = y0 + podFloors * podFh;
  const resFloors = 15; // 3 + 15 = 18 storeys (~60 m + 2.4 m parapet = ~62.4 m, matching OSM 63 m)
  const resFh = 3.3;
  const resTop = podTop + resFloors * resFh;
  const paraH = 2.4;

  // Grounded plinth & 3-storey white podium base
  plinth(b, ring, g.min - 2.2, y0 + 0.1);
  b.storeys(ring, { y0, floors: podFloors, floorH: podFh, base: g.min - 1.5 }, HALL_RECIPE);

  // Main tower shaft on exact OSM 12/13-vertex notched-end footprint
  b.prism(offset(ring, -0.06), podTop, resTop + paraH, PAL.white, {
    top: PAL.podiumRoof,
    reach: 'always',
    collide: true,
    occlude: true,
  });

  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      c = ring[(i + 1) % ring.length];
    const len = dist2(a, c);
    if (len > 30) {
      // Long north/south facades: white frame + bronze-brown vertical fin balcony grid
      captLongFace(b, a, c, podTop, resFloors, resFh, paraH);
    } else if (len >= 5.0) {
      // Short end wings & central recessed slot:
      // Determine whether this edge is inside the end notch (recessed dark balcony slot) or outer end wing
      const o = obb(ring);
      const mid: P2 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
      const uMid = Math.abs((mid[0] - o.c[0]) * o.u[0] + (mid[1] - o.c[1]) * o.u[1]);
      const vMid = Math.abs((mid[0] - o.c[0]) * -o.u[1] + (mid[1] - o.c[1]) * o.u[0]);
      if (uMid < o.hu - 3.5 && vMid < 4.5) {
        // Back wall of central end notch: dark glazed/balcony slot
        for (let k = 0; k < resFloors; k++) {
          const fy = podTop + k * resFh;
          wallQuad(b, a, c, 0.35, len - 0.35, fy + 0.25, fy + resFh - 0.15, 0.04, PAL.darkGlass, 'far');
          wallBox(b, a, c, 0.2, len - 0.2, fy, fy + 0.3, 0.02, 0.4, PAL.white, 'mid');
        }
      } else if (uMid > o.hu - 2.0) {
        // Outer end wing face (~6.5 m wide): white frame + single vertical column of windows
        wallQuad(b, a, c, 0, len, podTop, resTop + paraH, 0, PAL.white, 'always');
        const wHalf = Math.min(1.1, len * 0.2);
        const uc = len * 0.5;
        for (let k = 0; k < resFloors; k++) {
          const fy = podTop + k * resFh;
          wallQuad(b, a, c, uc - wHalf, uc + wHalf, fy + 0.75, fy + resFh - 0.55, 0.04, PAL.darkGlass, 'far');
          wallBox(b, a, c, uc - wHalf - 0.1, uc + wHalf + 0.1, fy + resFh - 0.58, fy + resFh - 0.44, 0.02, 0.35, PAL.whiteWarm, 'mid');
        }
      }
    }
  }

  // Flat roof behind white parapet + crisp white rooftop plant boxes (per dossier aerial)
  b.roof(ring, resTop, paraH, PAL.podiumRoof, PAL.white);
  const o = obb(ring);
  for (const s of [-1, 1] as const) {
    const pbox = localRect(o.c, o.u, s * 10 - 4.5, s * 10 + 4.5, -4.2, 4.2);
    b.prism(pbox, resTop, resTop + 3.4, PAL.whiteWarm, {
      top: PAL.podiumRoof,
      reach: 'far',
      occlude: false,
    });
  }
}

function buildPodiumHall(b: Builder, site: Site, id: string, floors: number, fh: number, hip: boolean) {
  const d = site.def(id);
  const ring = clean(d.poly);
  const g = groundRange(site, ring);
  const y0 = g.min + 0.15;
  const top = y0 + floors * fh;

  plinth(b, ring, g.min - 2.2, y0 + 0.1);
  b.storeys(ring, { y0, floors, floorH: fh, parapet: hip ? 0 : 0.9, base: g.min - 1.5 }, HALL_RECIPE);

  if (hip) {
    const ob = obb(ring);
    pitchedRoof(b, ob.c, ob.u, ob.hu, ob.hv, top, Math.min(3.4, ob.hv * 0.2), {
      overU: 1.0,
      overV: 1.0,
      hip: true,
      roofSurf: PAL.metalRoof,
      soffitSurf: PAL.whiteShade,
      fasciaSurf: PAL.crownGrey,
    });
  } else {
    b.roof(ring, top, 0.9, PAL.metalRoof, PAL.white);
    b.roofPlant(ring, top, PAL.crownGrey);
  }
}

export default defineBuilding({
  id: 'capt-rc4',
  replaces: [
    'w124543527', // CAPT Tower
    'w124543528', // CAPT Multi-Purpose Hall
    'w124543529', // Dining Hall (CAPT / RC4)
    'w124543999', // RC4 Tower
    'w124543998', // RC4 Multi-Purpose Hall
  ],
  sources: [
    'dossiers/utown-res/yalenus-cendana-01.jpg (lower-right background): RC4/CAPT long facade with white outer frame, white parapet with square vent openings, white piers every 3 bays, white slab bands, and deep warm bronze-brown vertical balcony fins',
    'legacy.yale-nus.edu.sg aerial (view-only, docs/sources/utown-res.md): two 18-storey white slab towers with central recessed dark slot on short ends, white rooftop plant boxes, white 3-storey podium halls with grey metal roofs',
    'OSM w124543527, w124543528, w124543529, w124543999, w124543998: notched-end tower footprints, storey counts, hipped roofs on CAPT MPH and Dining Hall',
  ],
  guesses: [
    'eye-level podium entrances, ground-floor glazing and courtyard linkways (no ground photos of CAPT/RC4)',
    'CAPT and RC4 towers share the same bronze-fin long facade and white-framed notched-end grammar',
  ],
  build(b, site) {
    buildNotchedTower(b, site, 'w124543527'); // CAPT Tower
    buildNotchedTower(b, site, 'w124543999'); // RC4 Tower

    buildPodiumHall(b, site, 'w124543528', 3, 3.5, true); // CAPT MPH
    buildPodiumHall(b, site, 'w124543529', 4, 3.5, true); // CAPT / RC4 Dining Hall
    buildPodiumHall(b, site, 'w124543998', 3, 3.5, false); // RC4 MPH
  },
});
