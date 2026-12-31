import {
  clean,
  defineBuilding,
  dist2,
  lerp,
  offset,
  surf,
  type Builder,
  type FacadeRecipe,
  type P2,
  type P3,
} from '../../bake/builder.ts';
import { Plane } from '../parts.ts';
import { circleRing, facing, groundRange, PAL, wallBox } from './kit.ts';

/**
 * DSO @ Kent Ridge (embedded within the Medicine precinct behind MD10 and MD11).
 *
 * Calibrated against realism refs dso/01..04.jpg:
 * - Off-white metal-panelled slab (#E3E7EE) punched with a crisp grid of TRUE ROUND dark portholes
 *   (~0.85 m across, 8 columns per floor on SE face), crowned by a flat dark-grey open rooftop
 *   pergola slab (#6A6E74) on short white round columns.
 * - Sleeker bright metallic silver cylindrical corner drum (#B9C0C8) with vertical panel joints,
 *   deep vertical dark slit, tall dark teal curved window (#2C4A4E), and blue swirl + `DSO` near top.
 * - White saw-tooth slab edge rising behind the cylinder on the right (02.jpg).
 */
const PANEL_WHITE = surf('render', '#e3e7ee');
const PANEL_SEAM = surf('metal', '#bcc3cc');
const CYL_SILVER = surf('metal', '#b9c0c8');
const CYL_DARK = surf('metal', '#8e96a0');
const DRUM_GLASS = surf('glass', '#2c4a4e');
const PERGOLA_DARK = surf('metal', '#6a6e74');

const PLAIN_SLAB: FacadeRecipe = {
  kind: 'blank',
  wall: PANEL_WHITE,
  glass: PAL.glassDark,
  bay: 2.55,
  sill: 1.0,
  head: 2.5,
  reveal: 0.1,
};

const BALCONY_FACADE: FacadeRecipe = {
  kind: 'ribbon',
  wall: PANEL_WHITE,
  glass: DRUM_GLASS,
  spandrel: PANEL_WHITE,
  bay: 2.2,
  sill: 1.25,
  head: 3.1,
  reveal: 0.65,
  mullion: { width: 0.08, depth: 0.08, surface: PAL.darkGrey },
  ledge: { depth: 0.45, thick: 0.22, at: 0, surface: PANEL_WHITE },
  endPier: 1.4,
};

/** Draw a circular dark recessed porthole disc on wall plane `w` (offset +0.08 m to prevent z-fighting). */
function roundPorthole(b: Builder, w: Plane, u: number, y: number, r: number, o: number) {
  const segs = 12;
  const c = w.p(u, y, o);
  const rim = (k: number, rad: number, oo: number): P3 => {
    const a = (k / segs) * Math.PI * 2;
    return w.p(u + Math.cos(a) * rad, y + Math.sin(a) * rad, oo);
  };
  for (let i = 0; i < segs; i += 2) {
    b.face([c, rim(i, r, o), rim(i + 1, r, o), rim(i + 2, r, o)], w.out, PAL.glassDark, 'far');
  }
}

export default defineBuilding({
  id: 'medicine-dso',
  replaces: ['w141910272'],
  sources: [
    'realism refs dso/02.jpg, 03.jpg: off-white metal-panelled slab with TRUE ROUND portholes (~0.85 m across, 8 columns), flat dark-grey rooftop pergola on short white round columns, bright silver cylinder with vertical seams, tall dark-teal curved window, blue swirl + DSO logo, and white saw-tooth slab edge behind the right of the cylinder',
    'realism refs dso/01.jpg, 04.jpg (2022): skyline silhouette behind MD10/MD11 confirming porthole grid, pergola crown, and silver cylinder',
    'OSM w141910272 footprint (height ~70 m / 17 levels)',
  ],
  guesses: [
    'everything below about the fifth floor behind MD10/MD11 (secure site kept plain)',
    'west and north lower elevations repeat the plain panel/balcony articulation',
  ],
  build(b, site) {
    const poly = clean(site.def('w141910272').poly);
    const g = groundRange(site, poly);
    const y0 = g.min + 0.15;
    const low = g.min - 1.5;
    const slabFloors = 15;
    const floorH = 4.05;
    const slabTop = y0 + slabFloors * floorH; // ~60.75 m above base
    const drumTop = y0 + 70.0;

    // --- 1. Main rectangular white-panelled tower slab ---
    b.storeys(poly, { y0, floors: slabFloors, floorH, parapet: 1.0, base: low }, (a, c) =>
      facing(a, c, 0.35, -0.94, 0.45) ? BALCONY_FACADE : PLAIN_SLAB,
    );
    b.roof(poly, slabTop, 1.0, PAL.roofDeck, PANEL_WHITE);

    // --- 2. True ROUND dark portholes & panel joint lines on upper SE/E/S visible faces (02.jpg, 03.jpg) ---
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const c = poly[(i + 1) % poly.length];
      const L = dist2(a, c);
      if (L < 14) continue;
      // Skip the balcony north face and short arcs near the cylinder
      if (facing(a, c, 0.35, -0.94, 0.45)) continue;
      const w = Plane.edge(a, c);
      const cols = Math.max(4, Math.min(9, Math.round((L - 3.0) / 3.0)));
      // Upper visible storeys (floors 5..14) carry crisp round portholes
      for (let fl = 5; fl < slabFloors; fl++) {
        const cy = y0 + fl * floorH + 2.05;
        // Subtle horizontal white metal panel joint line
        w.rect(b, 0.4, L - 0.4, y0 + fl * floorH, y0 + fl * floorH + 0.05, 0.04, PANEL_SEAM, 'near');
        for (let col = 0; col < cols; col++) {
          const u = lerp(2.0, L - 2.0, cols === 1 ? 0.5 : col / (cols - 1));
          roundPorthole(b, w, u, cy, 0.44, 0.08);
        }
      }
    }

    // --- 3. Flat dark-grey open rooftop pergola slab on short white round columns (02.jpg, 03.jpg) ---
    const pergolaRing = clean([
      [541.5, 51.0],
      [566.5, 60.2],
      [575.5, 36.2],
      [550.5, 27.0],
    ]);
    const pergY0 = slabTop + 0.8;
    const pergY1 = slabTop + 5.8;
    // Recessed dark plant core inside the open colonnade
    b.prism(offset(pergolaRing, -2.6), pergY0, pergY1 - 0.35, PERGOLA_DARK, {
      top: PAL.roofDeck,
      reach: 'far',
    });
    // Crisp flat dark-grey roof slab overhanging cleanly on short white posts (collide: false)
    b.prism(offset(pergolaRing, 0.45), pergY1 - 0.35, pergY1 + 1.15, PERGOLA_DARK, {
      bottom: PANEL_WHITE,
      top: PAL.roofDeck,
      reach: 'always',
      collide: false,
    });
    // Evenly spaced short white round columns along pergola perimeter (5 across SE edge, 03.jpg)
    for (let i = 0; i < pergolaRing.length; i++) {
      const a = pergolaRing[i];
      const c = pergolaRing[(i + 1) % pergolaRing.length];
      const nCols = Math.max(3, Math.round(dist2(a, c) / 5.4));
      for (let k = 0; k < nCols; k++) {
        const px = lerp(a[0], c[0], k / nCols);
        const pz = lerp(a[1], c[1], k / nCols);
        b.column(px, pz, 0.3, pergY0, pergY1 - 0.3, PANEL_WHITE, 'far');
      }
    }

    // --- 4. Sleeker bright silver cylindrical corner drum (02.jpg, 03.jpg) ---
    const drumCx = 574.6;
    const drumCz = 27.8;
    const drumR = 7.6; // slightly slimmer and brighter metallic silver than before
    const drum = circleRing(drumCx, drumCz, drumR, 24);
    b.prism(drum, low, drumTop, CYL_SILVER, { top: PAL.roofDeck, reach: 'always' });
    // Crisp metallic top parapet coping ring
    b.prism(circleRing(drumCx, drumCz, drumR + 0.14, 24), drumTop - 0.4, drumTop + 0.28, CYL_DARK, {
      top: PAL.roofDeck,
      bottom: CYL_DARK,
      reach: 'far',
      collide: false,
    });
    // Subtle vertical silver cladding panel seams around the visible upper cylinder (02.jpg)
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      if (a > 0.18 && a < 1.38) continue; // skip glass window arc
      const sx = drumCx + Math.cos(a) * (drumR + 0.04);
      const sz = drumCz + Math.sin(a) * (drumR + 0.04);
      b.box([sx, y0 + 5 * floorH, sz], [0.06, drumTop - y0 - 5 * floorH - 0.5, 0.08], CYL_DARK, {
        yaw: a,
        reach: 'near',
        collide: false,
      });
    }

    // Tall dark-teal curved glass bay wrapping the SE quadrant of the drum (02.jpg, 03.jpg)
    const glassArc: P2[] = [];
    for (let i = 0; i <= 7; i++) {
      const a = lerp(0.18, 1.36, i / 7);
      glassArc.push([drumCx + Math.cos(a) * (drumR + 0.09), drumCz + Math.sin(a) * (drumR + 0.09)]);
    }
    b.glazing(glassArc, {
      y0: y0 + 4 * floorH,
      y1: drumTop - 8.2,
      bay: 1.5,
      glass: DRUM_GLASS,
      mullion: { width: 0.07, depth: 0.08, surface: PAL.darkGrey },
      transoms: Array.from({ length: 11 }, (_, k) => y0 + (5 + k) * floorH),
      reach: 'far',
      collide: false,
    });

    // Deep vertical dark shadow slit up the east face of the silver cylinder (02.jpg)
    const slitAngle = -0.05;
    const slitX = drumCx + Math.cos(slitAngle) * (drumR + 0.04);
    const slitZ = drumCz + Math.sin(slitAngle) * (drumR + 0.04);
    b.box([slitX, y0 + 5 * floorH, slitZ], [0.8, drumTop - y0 - 5 * floorH - 4.8, 0.85], PAL.glassDark, {
      yaw: slitAngle,
      reach: 'far',
      collide: false,
    });

    // Blue DSO swirl mark + DSO letters near top of the silver cylinder facing ENE (02.jpg)
    const logoA = -0.32;
    const lx = drumCx + Math.cos(logoA) * (drumR + 0.16);
    const lz = drumCz + Math.sin(logoA) * (drumR + 0.16);
    const alongLogo: P2 = [Math.sin(logoA), -Math.cos(logoA)];
    // Compact blue DSO swirl emblem left of letters
    b.box([lx - alongLogo[0] * 3.1, drumTop - 4.3, lz - alongLogo[1] * 3.1], [1.45, 1.35, 0.16], PAL.nuhBlueLight, {
      yaw: Math.atan2(alongLogo[1], alongLogo[0]),
      reach: 'far',
      collide: false,
    });
    b.box([lx - alongLogo[0] * 2.8, drumTop - 4.1, lz - alongLogo[1] * 2.8], [0.85, 0.75, 0.22], PAL.nuhBlue, {
      yaw: Math.atan2(alongLogo[1], alongLogo[0]),
      reach: 'far',
      collide: false,
    });
    b.text('DSO', {
      at: [lx - alongLogo[0] * 1.9, drumTop - 4.2, lz - alongLogo[1] * 1.9],
      along: alongLogo,
      height: 1.4,
      surface: PAL.nuhBlue,
      font: 'helvetiker_bold',
      reach: 'far',
      depth: 0.14,
    });

    // --- 5. White saw-tooth slab edge showing behind the right (NW) side of the cylinder (02.jpg) ---
    const sawA: P2 = [563.5, 16.5];
    const sawB: P2 = [568.5, 22.0];
    const sawL = dist2(sawA, sawB);
    wallBox(b, sawA, sawB, 0, sawL * 0.52, slabTop - 6.0, drumTop - 1.8, -0.45, 0.45, PANEL_WHITE, 'far', false);
    wallBox(b, sawA, sawB, sawL * 0.48, sawL, slabTop - 6.0, drumTop - 4.4, -0.45, 0.45, PANEL_WHITE, 'far', false);
  },
});
