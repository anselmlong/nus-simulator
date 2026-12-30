import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  hash,
  lerp,
  offset,
  surf,
  type Builder,
  type FacadeRecipe,
  type P2,
} from '../../bake/builder.ts';
import { clipHalfPlane, groundRange, PAL, wallBox } from './kit.ts';

/**
 * COM4 — Sea Connect (w1084196072, 3A Research Link, opened August 2023).
 *
 * Rebuilt from March 2023 KartaView reference photos (.audit/realism/refs/com4/01-04.jpg):
 * - Strong two-face architectural contrast:
 *   1. Road-facing north-west & south-west sides (edges [0]->[1], [1]->[2], [2]->[3]):
 *      Recessed ground floor with light-grey/white concrete wall behind dark columns, topped by
 *      4 crisp storeys of near-black blue mirror curtain glass (#1B242C, 1.2 x 1.5 m panes, two
 *      high per floor with mid-floor transom), thin dark projecting horizontal slab bands (#35383C,
 *      0.55 m), slim warm cream-tan vertical piers (#C9AE92, 0.9 m wide) spaced every 8.5-9 m,
 *      and a continuous warm tan roof parapet band (#C9AE92) along the roofline (01.jpg, 02.jpg).
 *   2. Back east & south-east sides (edges [3]->[4], [4]->[5]):
 *      Solid warm cream rendered walls (#DCCBA2) scored by crisp 0.25 m dark slab lines at each
 *      floor, punched with upright 1.4 x 2.4 m openings mixing sky-blue glass and grey louvre
 *      panels (#8C9093) in varied bays, a projecting white lower service wing with rooftop rail
 *      at the SE corner, and a stepped cream stair/plant core rising above the top floor (03.jpg, 04.jpg).
 * - Multi-stem raintree (14 m) on the Research Link corner opposite the SW face and clipped bushes
 *   on the roadside bank (01.jpg, 02.jpg).
 */

const ID = 'w1084196072';

// Palette sampled from refs/com4/01-04.jpg
const GLASS_MIRROR = surf('glass', '#1b242c');
const GLASS_SKY = surf('glass', '#4f7394');
const SLAB_DARK = surf('metal', '#35383c');
const PIER_TAN = surf('render', '#c9ae92');
const WALL_CREAM = surf('render', '#dccba2');
const LOUVRE_GREY = surf('louvre', '#8c9093');
const GROUND_WHITE = surf('render', '#dcddd8');
const BOX_WHITE = surf('render', '#eaece8');

export default defineBuilding({
  id: 'soc-com4',
  replaces: [ID],
  sources: [
    'refs/com4/01.jpg (2023): NW & SW dark mirror-glass curtain walls (1.2 x 1.5 m grid), thin dark slab bands, slim tan piers every 8-9 m, tan roof fascia band, recessed light ground floor, ajar top-hung windows',
    'refs/com4/02.jpg (2023): Research Link approach showing full west & north dark-glass elevation, corner raintree, clipped lawn bushes',
    'refs/com4/03.jpg (2023): SE solid cream wall with 0.25 m dark slab lines, upright mixed blue-glass & grey-louvre openings, white projecting corner box, stepped upper core',
    'refs/com4/04.jpg (2023): service yard & stepped top core on SE/E side',
    'OSM w1084196072 footprint (5 storeys above Research Link)',
  ],
  guesses: [
    'ground-floor main entrance doors and roadside landscaping built after the March 2023 hoarding was removed',
    'building name signage (renamed Sea Connect in January 2025) not shown in 2023 photos, so omitted',
    'east side behind the service yard repeats the south-east solid cream wall, dark slab line, and mixed window/louvre rhythm',
  ],
  clearTrees: [
    clean([
      [-150.0, 148.0],
      [-125.0, 148.0],
      [-125.0, 196.0],
      [-150.0, 196.0],
    ]),
  ],
  build(b, site) {
    const def = site.def(ID);
    const fp = clean(def.poly);
    const g = groundRange(site, fp);

    // West Research Link frontage sits at g = 23.4-25.0 m; east hillside rises to 32.2 m.
    // 5 storeys above Research Link: 1 recessed ground floor (4.0 m) + 4 dark mirror-glass floors (4 x 4.3 m).
    const yBase = g.min - 2.0; // ~21.4 m
    const yL1 = 23.5; // Research Link ground datum
    const groundH = 4.0;
    const yL2 = yL1 + groundH; // 27.5 m
    const floorH = 4.3;
    const glassFloors = 4;
    const yTop = yL2 + glassFloors * floorH; // 44.7 m (~21.2 m above Research Link)
    const parapet = 1.15; // Warm tan parapet fascia band along the roof edge (01.jpg, 02.jpg)

    // Helper: identify road-facing dark-glass sides (SW [0]->[1], NW [1]->[2], N [2]->[3], plus short chamfer [5]->[0])
    const isGlassFace = (a: P2, c: P2) => {
      const n = edgeNormal(a, c);
      return n[0] < 0.1 && !(n[0] > 0.3 && n[1] > 0.5);
    };

    // --- 1. Recessed Ground Floor (yBase .. yL2) ---
    // Road sides are recessed ~1.2 m with light-grey/white ground wall & dark perimeter columns (01.jpg)
    const recessedFp = offset(fp, -1.1);
    const groundRecipe: FacadeRecipe = {
      kind: 'punched',
      wall: GROUND_WHITE,
      glass: GLASS_MIRROR,
      bay: 4.5,
      open: 0.42,
      sill: 0.2,
      head: 3.0,
      reveal: 0.25,
      mullion: { width: 0.06, depth: 0.06, surface: SLAB_DARK },
    };
    b.storeys(recessedFp, { y0: yL1, floors: 1, floorH: groundH, base: yBase }, groundRecipe);

    // Solid cream base on back/SE sides flush with upper wall so east/south ground meets the hillside cleanly (03.jpg, 04.jpg)
    for (let i = 0; i < fp.length; i++) {
      const a = fp[i]!;
      const c = fp[(i + 1) % fp.length]!;
      if (isGlassFace(a, c)) {
        // Dark perimeter ground columns supporting the cantilevered L2 slab along road sides
        const L = dist2(a, c);
        const nCols = Math.max(2, Math.round(L / 8.5));
        for (let k = 0; k <= nCols; k++) {
          const px = lerp(a[0], c[0], k / nCols);
          const pz = lerp(a[1], c[1], k / nCols);
          const n = edgeNormal(a, c);
          b.column(px - n[0] * 0.45, pz - n[1] * 0.45, 0.32, yBase, yL2, SLAB_DARK, 'mid');
        }
      } else {
        wallBox(b, a, c, 0, dist2(a, c), yBase, yL2 + 0.05, -1.15, 0.02, WALL_CREAM, 'always', true);
      }
    }

    // --- 2. Four Upper Storeys (yL2 .. yTop): Split Two-Face Facade (Mirror Glass Road Sides vs Solid Cream Back/SE) ---
    const glassRecipe: FacadeRecipe = {
      kind: 'curtain',
      wall: SLAB_DARK,
      glass: GLASS_MIRROR,
      spandrel: SLAB_DARK,
      bay: 1.25, // 1.2 m wide glass panes (BRIEF.md)
      sill: 0.35,
      head: 3.75,
      reveal: 0.06,
      mullion: { width: 0.055, depth: 0.07, surface: SLAB_DARK },
    };

    const creamBackRecipe: FacadeRecipe = {
      kind: 'blank',
      wall: WALL_CREAM,
      glass: GLASS_SKY,
      bay: 4.0,
      sill: 0.8,
      head: 3.2,
      reveal: 0.15,
    };

    b.storeys(fp, { y0: yL2, floors: glassFloors, floorH, parapet }, (a, c) =>
      isGlassFace(a, c) ? glassRecipe : creamBackRecipe,
    );
    b.roof(fp, yTop, parapet, PAL.roofDeck, SLAB_DARK);

    // --- 3. Facade Articulation per Side ---
    for (let i = 0; i < fp.length; i++) {
      const a = fp[i]!;
      const c = fp[(i + 1) % fp.length]!;
      const L = dist2(a, c);
      if (L < 3.0) continue;

      if (isGlassFace(a, c)) {
        // Road-facing dark mirror-glass faces (01.jpg, 02.jpg):
        // (a) Thin dark projecting horizontal slab bands (0.55 m tall, 0.36 m out) at L2..L5 + mid-floor transoms
        for (let fl = 0; fl <= glassFloors; fl++) {
          const ySlab = yL2 + fl * floorH;
          wallBox(b, a, c, -0.05, L + 0.05, ySlab - 0.35, ySlab + 0.2, 0.02, 0.38, SLAB_DARK, 'always');
          if (fl < glassFloors) {
            // Mid-height dark horizontal transom dividing each floor into two 1.5 m high glass panes (01.jpg)
            wallBox(b, a, c, 0, L, ySlab + 1.95, ySlab + 2.04, 0.02, 0.11, SLAB_DARK, 'mid');
          }
        }

        // (b) Warm cream-tan roof parapet fascia band (#C9AE92) along top edge + thin dark coping (01.jpg, 02.jpg)
        wallBox(b, a, c, -0.05, L + 0.05, yTop + 0.2, yTop + parapet - 0.08, 0.02, 0.26, PIER_TAN, 'always');
        wallBox(b, a, c, -0.06, L + 0.06, yTop + parapet - 0.08, yTop + parapet + 0.1, 0.0, 0.3, SLAB_DARK, 'always');

        // (c) Slim warm cream-tan vertical piers (0.9 m wide) spaced every 8.5-9.0 m, set in from glazed corners (01.jpg, 02.jpg)
        const inset = L > 14 ? 3.4 : 2.0;
        const nPiers = Math.max(1, Math.round((L - 2 * inset) / 8.6));
        for (let k = 0; k <= nPiers; k++) {
          const u = nPiers === 0 ? L / 2 : lerp(inset, L - inset, k / nPiers);
          const hw = 0.45; // 0.9 m wide pier
          wallBox(b, a, c, u - hw, u + hw, yL2 + 0.2, yTop + parapet - 0.08, 0.04, 0.24, PIER_TAN, 'always');
        }

        // (d) Occasional top-hung awning window sashes standing slightly ajar on L2 & L5 (01.jpg detail!)
        for (const fl of [0, 3]) {
          const yBot = yL2 + fl * floorH + 2.05;
          const yTopWin = yL2 + fl * floorH + 3.65;
          const nBays = Math.floor(L / 1.25);
          for (let k = 2; k < nBays - 2; k += 5) {
            if (hash(a[0] + k * 3.1, c[1] + fl * 7.3) < 0.45) continue;
            const u0 = k * 1.25 + 0.08;
            const u1 = (k + 1) * 1.25 - 0.08;
            addAjarSash(b, a, c, u0, u1, yBot, yTopWin);
          }
        }
      } else {
        // Back East & South-East solid cream walls (03.jpg, 04.jpg):
        // (a) Crisp 0.25 m dark horizontal slab groove lines at every floor level
        for (let fl = 0; fl <= glassFloors; fl++) {
          const yLine = yL2 + fl * floorH;
          wallBox(b, a, c, 0, L, yLine - 0.14, yLine + 0.11, 0.01, 0.14, SLAB_DARK, 'always');
        }
        // Thin dark top parapet coping
        wallBox(b, a, c, 0, L, yTop + parapet - 0.12, yTop + parapet + 0.08, 0.0, 0.2, SLAB_DARK, 'always');

        // (b) Upright rectangular openings (1.4 m wide x 2.4 m high) mixing sky-blue glass & grey louvre panels (03.jpg)
        const nCols = Math.max(2, Math.floor((L - 4.0) / 5.2));
        for (let fl = 0; fl < glassFloors; fl++) {
          const ySill = yL2 + fl * floorH + 1.05;
          const yHead = ySill + 2.4;
          for (let k = 0; k < nCols; k++) {
            const uMid = lerp(3.4, L - 3.4, nCols > 1 ? k / (nCols - 1) : 0.5);
            const hVal = hash(a[0] + k * 4.7, fl * 11.3 + c[1]);
            if (hVal < 0.18) continue; // Varied rhythm with occasional blank bay (03.jpg)
            const isLouvre = (k + fl) % 3 !== 0; // Mostly grey louvre panels mixed with sky-blue upright windows (03.jpg!)
            // Recessed dark frame surround
            wallBox(b, a, c, uMid - 0.76, uMid + 0.76, ySill - 0.06, yHead + 0.06, 0.0, 0.06, SLAB_DARK, 'mid');
            wallBox(
              b,
              a,
              c,
              uMid - 0.7,
              uMid + 0.7,
              ySill,
              yHead,
              0.04,
              0.1,
              isLouvre ? LOUVRE_GREY : GLASS_SKY,
              'mid',
            );
          }
        }
      }
    }

    // --- 4. Projecting White Lower Service Box at SE Corner & Stepped Upper Stair/Plant Core (03.jpg, 04.jpg) ---
    // White projecting low box on SE face [4]->[5] near vertex [4] (-86.16, 171.76) (03.jpg right, 04.jpg left)
    const seA = fp[4]!;
    const seB = fp[5]!;
    const seL = dist2(seA, seB);
    const gSe = site.ground(seA[0], seA[1]);
    wallBox(b, seA, seB, 0.5, Math.min(13.5, seL * 0.3), gSe - 1.5, yL2 + 5.6, 0.0, 3.8, BOX_WHITE, 'always', true);
    wallBox(b, seA, seB, 0.4, Math.min(13.6, seL * 0.3 + 0.1), yL2 + 5.45, yL2 + 5.72, 0.0, 3.95, SLAB_DARK, 'mid');
    // Grey service roll-up doors along the base of the white SE service box (04.jpg)
    for (let k = 0; k < 4; k++) {
      const du = 1.6 + k * 2.8;
      wallBox(b, seA, seB, du, du + 2.2, gSe - 0.2, gSe + 3.1, 3.75, 3.86, PAL.offWhite, 'near');
      wallBox(b, seA, seB, du - 0.06, du + 2.26, gSe - 0.2, gSe + 3.16, 3.72, 3.79, SLAB_DARK, 'near');
    }

    // Stepped cream stair/plant core rising ~3.8 m above the south-east roof edge (03.jpg, 04.jpg)
    const corePoly = clipHalfPlane(
      clipHalfPlane(offset(fp, -1.5), [-105.0, 165.0], [0.5, 0.86]),
      [-118.0, 176.0],
      [0.85, -0.52],
    );
    if (corePoly.length >= 3) {
      b.prism(corePoly, yTop + parapet - 0.1, yTop + parapet + 3.8, WALL_CREAM, {
        top: PAL.roofDeck,
        reach: 'always',
        collide: false,
      });
    }
    b.roofPlant(fp, yTop, PAL.metalMid);

    // --- 5. Research Link Corner Multi-Stem Raintree & Clipped Lawn Bushes (01.jpg, 02.jpg) ---
    // Large 14 m raintree on the corner opposite COM4's SW face (visible right of 01.jpg & 02.jpg)
    b.tree({ x: -144.5, z: 179.0, radius: 9.8, species: 'raintree' });
    // Clipped shrub bed on the grassy corner island along Research Link (02.jpg)
    b.planting(
      clean([
        [-168.0, 148.0],
        [-156.0, 144.0],
        [-154.0, 150.0],
        [-166.0, 153.0],
      ]),
      { size: 1.0, density: 1.6 },
    );
  },
});

/** Top-hung mirror-glass window sash tilted open ~20 degrees outward at the bottom (com4/01.jpg). */
function addAjarSash(b: Builder, a: P2, c: P2, u0: number, u1: number, yBot: number, yTop: number) {
  const L = dist2(a, c);
  if (L < 1e-3 || u1 - u0 < 0.3) return;
  const t: P2 = [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
  const n = edgeNormal(a, c);
  const outTop = 0.08;
  const outBot = 0.42;
  const pt = (u: number, out: number, y: number): [number, number, number] => [
    a[0] + t[0] * u + n[0] * out,
    y,
    a[1] + t[1] * u + n[1] * out,
  ];
  const p0 = pt(u0, outBot, yBot);
  const p1 = pt(u1, outBot, yBot);
  const p2 = pt(u1, outTop, yTop);
  const p3 = pt(u0, outTop, yTop);
  b.face([p0, p1, p2, p3], [n[0] * 0.94, 0.34, n[1] * 0.94], GLASS_MIRROR, 'near');
  b.face([p3, p2, p1, p0], [-n[0] * 0.94, -0.34, -n[1] * 0.94], SLAB_DARK, 'near');
}
