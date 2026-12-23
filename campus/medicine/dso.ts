import {
  clean,
  defineBuilding,
  dist2,
  lerp,
  offset,
  resample,
  surf,
  type FacadeRecipe,
  type P2,
} from '../../bake/builder.ts';
import { circleRing, facing, groundRange, PAL, wallBox } from './kit.ts';

/**
 * DSO @ Kent Ridge (embedded within the Medicine precinct behind MD10 and MD11).
 *
 * Signature high-tech silhouette in md11-01.jpg, medicine-md-02.jpg, and medicine-entrance-e-01.jpg:
 * - Tall silver-clad cylindrical corner drum with a vertical curved blue-green glass band, deep
 *   vertical shadow slit, and blue DSO logo near the top
 * - Rectangular silver-panelled slab punched with a tight grid of dark porthole windows and crowned
 *   by a 2-storey open colonnaded rooftop pergola frame
 * - Recessed open-balcony north wing with projecting white flank fins
 */
const SILVER = surf('metal', '#dde1e4');
const SILVER_DARK = surf('metal', '#9ea6ad');
const DRUM_GLASS = surf('glass', '#3b5d66');
const PERGOLA_DARK = surf('metal', '#545b61');

const PORTHOLE_FACADE: FacadeRecipe = {
  kind: 'punched',
  wall: SILVER,
  glass: PAL.glassDark,
  spandrel: SILVER,
  bay: 2.55,
  open: 0.36,
  sill: 1.4,
  head: 2.45,
  reveal: 0.25,
  endPier: 1.2,
};

const BALCONY_FACADE: FacadeRecipe = {
  kind: 'ribbon',
  wall: SILVER,
  glass: DRUM_GLASS,
  spandrel: SILVER,
  bay: 2.2,
  sill: 1.25,
  head: 3.1,
  reveal: 0.65,
  mullion: { width: 0.08, depth: 0.08, surface: PAL.darkGrey },
  ledge: { depth: 0.45, thick: 0.22, at: 0, surface: SILVER },
  endPier: 1.4,
};

export default defineBuilding({
  id: 'medicine-dso',
  replaces: ['w141910272'],
  sources: [
    'dossiers/medicine/medicine-md-02.jpg: silver cylindrical drum with vertical slit, curved green-blue glass, blue DSO logo; rectangular silver porthole slab with open colonnaded rooftop pergola',
    'dossiers/medicine/md11-01.jpg: upper porthole facade (8 columns), dark-topped open colonnaded crown, silver drum rising slightly higher',
    'dossiers/medicine/medicine-entrance-e-01.jpg: full upper silhouette from Entrance E showing porthole slab, silver drum, and recessed-balcony north wing',
    'OSM w141910272 footprint (height ~70 m / 17 levels per Street View measurement)',
  ],
  guesses: [
    'lower storeys behind MD10/MD11 continue the silver porthole and balcony facades',
    'west and south faces repeat the porthole slab and balcony wing articulation',
  ],
  build(b, site) {
    const poly = clean(site.def('w141910272').poly);
    const g = groundRange(site, poly);
    const y0 = g.min + 0.15;
    const low = g.min - 1.5;
    const slabFloors = 15;
    const floorH = 4.05;
    const slabTop = y0 + slabFloors * floorH; // ~60.75 m above base
    const drumTop = y0 + 70.0; // silver cylinder rises above the main slab + pergola

    // --- Main rectangular tower volume (porthole slab on SE/E, balcony wing on NW/N)
    b.storeys(poly, { y0, floors: slabFloors, floorH, parapet: 1.0, base: low }, (a, c) =>
      facing(a, c, 0.35, -0.94, 0.45) ? BALCONY_FACADE : PORTHOLE_FACADE,
    );
    b.roof(poly, slabTop, 1.0, PAL.roofDeck, SILVER);

    // --- 2-storey open colonnaded rooftop pergola frame over the SE porthole slab (md11-01.jpg, medicine-md-02.jpg)
    const pergolaRing = clean([
      [541.5, 51.0],
      [566.5, 60.2],
      [575.5, 36.2],
      [550.5, 27.0],
    ]);
    const pergY0 = slabTop + 0.8;
    const pergY1 = slabTop + 6.8;
    // Recessed dark plant core inside the open colonnade
    b.prism(offset(pergolaRing, -2.4), pergY0, pergY1 - 0.4, PERGOLA_DARK, {
      top: PAL.roofDeck,
      reach: 'far',
    });
    // Thick dark-grey cap canopy slab with projecting white soffit lip
    b.prism(offset(pergolaRing, 0.5), pergY1 - 0.5, pergY1 + 1.1, PERGOLA_DARK, {
      bottom: SILVER,
      top: PAL.roofDeck,
      reach: 'always',
    });
    // Round silver perimeter columns supporting the pergola roof
    for (const p of resample(offset(pergolaRing, -0.45), 4.6, true)) {
      b.column(p[0], p[1], 0.34, pergY0, pergY1 - 0.45, SILVER, 'far');
    }

    // --- Tall projecting silver cylindrical drum on the NE corner (matches curved OSM arc [577,20]..[577,36])
    const drumCx = 574.4;
    const drumCz = 27.9;
    const drumR = 8.4;
    const drum = circleRing(drumCx, drumCz, drumR, 20);
    b.prism(drum, low, drumTop, SILVER, { top: PAL.roofDeck, reach: 'always' });
    // Subtle metallic parapet ring at top of drum
    b.prism(circleRing(drumCx, drumCz, drumR + 0.15, 20), drumTop - 0.45, drumTop + 0.25, SILVER_DARK, {
      top: PAL.roofDeck,
      bottom: SILVER_DARK,
      reach: 'far',
    });

    // Curved vertical blue-green glass bay wrapping the SE quadrant of the drum (medicine-md-02.jpg)
    const glassArc: P2[] = [];
    for (let i = 0; i <= 6; i++) {
      const a = lerp(0.18, 1.38, i / 6); // east-southeast quadrant
      glassArc.push([drumCx + Math.cos(a) * (drumR + 0.08), drumCz + Math.sin(a) * (drumR + 0.08)]);
    }
    b.glazing(glassArc, {
      y0: y0 + 4 * floorH,
      y1: drumTop - 10.5,
      bay: 1.6,
      glass: DRUM_GLASS,
      mullion: { width: 0.08, depth: 0.08, surface: PAL.darkGrey },
      transoms: Array.from({ length: 10 }, (_, k) => y0 + (5 + k) * floorH),
      reach: 'far',
    });

    // Deep vertical dark shadow slit running up the east face of the silver cylinder
    const slitAngle = -0.05;
    const slitX = drumCx + Math.cos(slitAngle) * (drumR + 0.05);
    const slitZ = drumCz + Math.sin(slitAngle) * (drumR + 0.05);
    b.box([slitX, y0 + 5 * floorH, slitZ], [0.85, drumTop - y0 - 5 * floorH - 5.5, 0.9], PAL.glassDark, {
      yaw: slitAngle,
      reach: 'far',
    });

    // Blue DSO logo near top of the silver cylinder facing ENE (visible in medicine-md-02.jpg & entrance-e-01.jpg)
    const logoA = -0.32;
    const lx = drumCx + Math.cos(logoA) * (drumR + 0.18);
    const lz = drumCz + Math.sin(logoA) * (drumR + 0.18);
    // Outward normal of b.text is [-along[1], along[0]], so along = [sin(a), -cos(a)] gives radial outward [cos(a), sin(a)]
    const alongLogo: P2 = [Math.sin(logoA), -Math.cos(logoA)];
    b.text('DSO', {
      at: [lx - alongLogo[0] * 2.1, drumTop - 4.2, lz - alongLogo[1] * 2.1],
      along: alongLogo,
      height: 1.5,
      surface: PAL.nuhBlue,
      font: 'helvetiker_bold',
      reach: 'far',
      depth: 0.14,
    });

    // Projecting vertical white fin-wall on the NW side of the drum (medicine-md-02.jpg right of cylinder)
    const finA: P2 = [564.5, 17.5];
    const finB: P2 = [568.5, 22.0];
    wallBox(b, finA, finB, 0, dist2(finA, finB), slabTop - 4, drumTop - 2.5, -0.5, 0.5, SILVER, 'far');
  },
});
