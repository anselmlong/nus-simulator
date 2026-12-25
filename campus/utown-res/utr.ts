import {
  clean,
  defineBuilding,
  dist2,
  obb,
  offset,
  type Builder,
  type FacadeRecipe,
  type P2,
} from '../../bake/builder.ts';
import { facing, groundRange, PAL, plinth, wallBox, wallQuad, wallText } from './kit.ts';

/**
 * UTown Residence (North Tower r7765113_0 & South Tower r7765114_0), AWP 2011.
 *
 * Replaces campus/utown/residences.ts. Both towers share a 2-storey courtyard podium and an ~8-storey
 * connecting/south-west wing (with the terracotta-ochre end panel visible in utown-towers-02).
 * Heights use Skyscraper Center's ~86 m estimate (verified against CREATE Tower in utown-towers-02
 * and utown-skyline-01) rather than OSM's 96-98.7 m.
 */

const POD_WALL: FacadeRecipe = {
  kind: 'punched',
  wall: PAL.utrBuff,
  glass: PAL.utrGlass,
  bay: 3.4,
  open: 0.68,
  sill: 0.85,
  head: 2.65,
  reveal: 0.35,
  endPier: 1.0,
  mullion: { width: 0.07, depth: 0, surface: PAL.white },
  ledge: { depth: 0.3, thick: 0.14, at: 0.0, surface: PAL.utrBuffLight },
};

const BANDED_WALL: FacadeRecipe = {
  kind: 'ribbon',
  wall: PAL.utrBuff,
  glass: PAL.utrGlass,
  bay: 2.6,
  sill: 0.65,
  head: 2.55,
  reveal: 0.36,
  endPier: 0.9,
  spandrel: PAL.whiteWarm,
  mullion: { width: 0.08, depth: 0.08, surface: PAL.utrFrameDark },
  ledge: { depth: 0.32, thick: 0.14, at: 0.0, surface: PAL.white },
};

/**
 * Draw the South Tower west facade as photographed in utown-towers-02.jpg:
 * left ~32%: 3 stacks of recessed dark bays with projecting white horizontal balcony slabs;
 * middle ~30%: full-height blank buff/beige wall;
 * right ~38%: recessed 4-5 window-column grid with crisp white horizontal floor bands.
 */
function southTowerWestFace(b: Builder, a: P2, c: P2, y0: number, floors: number, fh: number) {
  const L = dist2(a, c);
  const y1 = y0 + floors * fh;
  // Base buff wall
  wallQuad(b, a, c, 0, L, y0, y1, 0, PAL.utrBuff, 'always');

  // Standing outside facing west (n ~ (-0.97, 0.23)), edge runs south-to-north (a is south, c is north)
  // Check orientation: a -> c has edgeNormal pointing west, so c is on the viewer's LEFT (north), a is on the viewer's RIGHT (south).
  // Thus u near 0 is SOUTH (right in photo, recessed strip inside dark frame), u near L is NORTH (left in photo, balcony stacks).
  const uFrameEnd = 2.6; // dark grey frame leg occupies u = 0..2.6
  const uStripEnd = L * 0.42; // recessed teal-glass window strip: u = 2.6 .. 0.42*L
  const uBlankEnd = L * 0.68; // full-height blank buff shear wall: u = 0.42*L .. 0.68*L
  const uBalcEnd = L - 0.6; // 3 stacks of projecting white balcony ledges: u = 0.68*L .. L-0.6

  // Right-side (south) recessed window strip: 4 columns of teal-dark glass + white floor bands
  const stripCols = 4;
  const sw = (uStripEnd - uFrameEnd) / stripCols;
  for (let k = 0; k < floors; k++) {
    const fy = y0 + k * fh;
    // Continuous white horizontal floor slab band
    wallBox(b, a, c, uFrameEnd, uStripEnd, fy, fy + 0.36, 0.02, 0.3, PAL.white, 'far');
    for (let i = 0; i < stripCols; i++) {
      const cu0 = uFrameEnd + i * sw + 0.14;
      const cu1 = uFrameEnd + (i + 1) * sw - 0.14;
      wallQuad(b, a, c, cu0, cu1, fy + 0.38, fy + fh - 0.12, 0.03, PAL.utrGlass, 'far');
    }
    // Vertical dividers
    for (let i = 1; i < stripCols; i++) {
      const pu = uFrameEnd + i * sw;
      wallBox(b, a, c, pu - 0.12, pu + 0.12, fy, fy + fh, 0.02, 0.22, PAL.utrBuffLight, 'mid');
    }
  }

  // Left-side (north) 3 vertical stacks of projecting white balconies/ledges
  const balcCols = 3;
  const bw = (uBalcEnd - uBlankEnd) / balcCols;
  for (let i = 0; i < balcCols; i++) {
    const bu0 = uBlankEnd + i * bw + 0.2;
    const bu1 = uBlankEnd + (i + 1) * bw - 0.2;
    // Vertical buff fin between stacks
    wallBox(b, a, c, bu1, bu1 + 0.36, y0, y1, 0.02, 0.45, PAL.utrBuffLight, 'far');
    for (let k = 0; k < floors; k++) {
      const fy = y0 + k * fh;
      // Dark recessed opening
      wallQuad(b, a, c, bu0, bu1, fy + 0.2, fy + fh - 0.15, 0.03, PAL.utrGlass, 'far');
      // Crisp projecting white balcony slab/ledge
      wallBox(b, a, c, bu0 - 0.08, bu1 + 0.08, fy, fy + 0.32, 0.02, 0.72, PAL.white, 'far');
      // Light balustrade rail on balcony
      wallBox(b, a, c, bu0, bu1, fy + 0.32, fy + 0.95, 0.56, 0.66, PAL.utrFrameDark, 'near');
    }
  }
}

/**
 * Draw the North Tower west/south-west face as photographed in utown-towers-02.jpg (left):
 * broad blank buff wall with a pair of narrow dark window columns near the south/right side.
 */
function northTowerWestFace(b: Builder, a: P2, c: P2, y0: number, floors: number, fh: number) {
  const L = dist2(a, c);
  const y1 = y0 + floors * fh;
  wallQuad(b, a, c, 0, L, y0, y1, 0, PAL.utrBuff, 'always');

  // Pair of narrow recessed window columns near the south end (u = 0..0.38*L) + subtle stacks on north
  const cols: [number, number][] = [
    [2.2, 4.4],
    [5.2, 7.4],
    [L * 0.62, L * 0.73],
    [L * 0.77, L * 0.88],
  ];
  for (const [u0, u1] of cols) {
    if (u1 >= L - 0.6) continue;
    for (let k = 0; k < floors; k++) {
      const fy = y0 + k * fh;
      wallQuad(b, a, c, u0, u1, fy + 0.55, fy + fh - 0.35, 0.03, PAL.utrGlass, 'far');
      wallBox(b, a, c, u0 - 0.06, u1 + 0.06, fy, fy + 0.3, 0.02, 0.42, PAL.white, 'mid');
    }
  }
}

export default defineBuilding({
  id: 'utown-residence',
  replaces: ['r7765113_0', 'r7765114_0'],
  sources: [
    'dossiers/utown-res/utown-towers-02.jpg: UTR North & South west elevations, dark grey inverted-L frame with sky gap, balcony stacks, blank buff wall, teal window grid, orange NUS sign on South Tower west face, lower terracotta-panel wing',
    'dossiers/utown-res/utown-skyline-01.jpg: UTR South Tower south facade (dark frame left & top, pale east return, horizontal white bands with dark vertical slots)',
    'dossiers/utown-core/erc-04.jpg: clear sky west of x=-282 and north of z=-997 confirming podium vs tower massing',
    'OSM r7765113_0, r7765114_0: footprints, courtyard holes, storey counts (25F North, 24F South)',
    'Skyscraper Center estimate (~86 m North Tower, corroborated against CREATE Tower in utown-towers-02)',
  ],
  guesses: [
    'exact east and north rear facades repeat the banded horizontal-slab pattern',
    'exact internal courtyard podium layout and roof deck finish',
    'second NUS sign on South Tower south face positioned near top-left of crown band',
  ],
  build(b, site) {
    // ── 1. North Tower (r7765113_0, 25 storeys, ~88 m) ──────────────────────
    {
      const d = site.def('r7765113_0');
      const ring = clean(d.poly);
      const holes = (d.holes ?? []).map((h) => clean(h));
      const g = groundRange(site, ring);
      const y0 = g.min + 0.2;
      const fh = 3.32;
      const podFloors = 2;
      const podTop = y0 + podFloors * fh;

      plinth(b, ring, g.min - 2.0, y0 + 0.1);
      b.storeys(ring, { y0, floors: podFloors, floorH: fh, parapet: 0.9, base: g.min - 1.5, holes }, POD_WALL);
      b.roof(ring, podTop, 0.9, PAL.podiumRoof, PAL.utrBuff, holes);

      // Mid-rise west-side connecting bar (~7 storeys) along north-west wing of courtyard
      const o = obb(ring);
      // North Tower shaft sits on the east wing of r7765113_0, keeping clear of ref_05 sky (z > -997, x > -282)
      const tower = clean([
        [-280.8, -992.8],
        [-266.8, -997.4],
        [-254.2, -951.6],
        [-269.2, -946.4],
      ]);
      const tFloors = 23; // 2 podium + 23 tower = 25 storeys (~83 m + 4.5 m crown = ~87.5 m)
      const tTop = podTop + tFloors * fh;

      // Solid core for collision & occlusion
      b.prism(offset(tower, -0.08), podTop, tTop, PAL.utrBuff, {
        top: PAL.podiumRoof,
        reach: 'always',
        collide: true,
        occlude: true,
      });
      // Apply detailed faces on all 4 sides of North Tower
      for (let i = 0; i < tower.length; i++) {
        const a = tower[i],
          c = tower[(i + 1) % tower.length];
        const L = dist2(a, c);
        if (facing(a, c, -0.85, 0.25, 0.5)) {
          northTowerWestFace(b, a, c, podTop, tFloors, fh);
        } else if (L > 25) {
          // East long facade: horizontal white floor bands + dark glass ribbon
          for (let k = 0; k < tFloors; k++) {
            const fy = podTop + k * fh;
            wallQuad(b, a, c, 1.0, L - 1.0, fy + 0.55, fy + fh - 0.35, 0.04, PAL.utrGlass, 'far');
            wallBox(b, a, c, 0.6, L - 0.6, fy, fy + 0.34, 0.02, 0.3, PAL.white, 'far');
          }
        } else {
          // Short north & south ends: dark banded window grid with pale end-wall returns
          for (let k = 0; k < tFloors; k++) {
            const fy = podTop + k * fh;
            wallQuad(b, a, c, 2.2, L - 2.2, fy + 0.5, fy + fh - 0.35, 0.04, PAL.utrGlass, 'far');
            wallBox(b, a, c, 1.8, L - 1.8, fy, fy + 0.32, 0.02, 0.28, PAL.white, 'mid');
          }
        }
      }

      // North Tower wide dark grey overhanging roof frame (visible on left of utown-towers-02.jpg)
      const capRing = offset(tower, 1.35);
      // Recessed neck just below the oversailing cap
      b.prism(offset(tower, -0.4), tTop, tTop + 1.1, PAL.utrFrameDark, { reach: 'always', occlude: false });
      b.prism(capRing, tTop + 1.1, tTop + 4.4, PAL.utrFrame, {
        bottom: PAL.utrFrameDark,
        top: PAL.podiumRoof,
        reach: 'always',
      });
      b.roofPlant(tower, tTop + 4.4, PAL.utrFrameDark);
      void o;
    }

    // ── 2. South Tower (r7765114_0, 24 storeys, ~84.5 m) ────────────────────
    {
      const d = site.def('r7765114_0');
      const ring = clean(d.poly);
      const holes = (d.holes ?? []).map((h) => clean(h));
      const g = groundRange(site, ring);
      const y0 = g.min + 0.2;
      const fh = 3.3;
      const podFloors = 2;
      const podTop = y0 + podFloors * fh;

      plinth(b, ring, g.min - 2.0, y0 + 0.1);
      b.storeys(ring, { y0, floors: podFloors, floorH: fh, parapet: 0.9, base: g.min - 1.5, holes }, POD_WALL);
      b.roof(ring, podTop, 0.9, PAL.podiumRoof, PAL.utrBuff, holes);

      // Lower ~8-storey south-west wing with orange-ochre vertical wall panel (utown-towers-02.jpg)
      const lowWing = clean([
        [-296.0, -911.5],
        [-274.0, -913.0],
        [-272.5, -898.5],
        [-291.8, -898.0],
      ]);
      const wingFloors = 6; // 2 podium + 6 = 8 storeys (~26.6 m)
      const wingTop = podTop + wingFloors * fh;
      b.storeys(lowWing, { y0: podTop, floors: wingFloors, floorH: fh, parapet: 0.8 }, (a, c) =>
        facing(a, c, -0.9, 0.1, 0.5)
          ? { ...BANDED_WALL, kind: 'blank', wall: PAL.utrOchre }
          : BANDED_WALL,
      );
      b.roof(lowWing, wingTop, 0.8, PAL.podiumRoof, PAL.utrBuff);
      // Crisp pale border framing the terracotta-ochre panel on the west end
      for (let i = 0; i < lowWing.length; i++) {
        const a = lowWing[i],
          c = lowWing[(i + 1) % lowWing.length];
        if (facing(a, c, -0.9, 0.1, 0.5)) {
          const L = dist2(a, c);
          wallBox(b, a, c, 0, 0.7, podTop, wingTop + 0.8, 0.02, 0.25, PAL.white, 'far');
          wallBox(b, a, c, L - 0.7, L, podTop, wingTop + 0.8, 0.02, 0.25, PAL.white, 'far');
          wallBox(b, a, c, 0, L, wingTop + 0.2, wingTop + 0.9, 0.02, 0.25, PAL.white, 'far');
        }
      }

      // Main 24-storey South Tower shaft on the east wing of r7765114_0
      const tower = clean([
        [-273.5, -941.2],
        [-253.8, -945.4],
        [-243.4, -903.4],
        [-264.2, -898.8],
      ]);
      const tFloors = 22; // 2 podium + 22 tower = 24 storeys (~79.2 m + 4.8 m frame = ~84 m)
      const tTop = podTop + tFloors * fh;
      const frameTop = tTop + 4.6;

      // Solid core for collision & occlusion
      b.prism(offset(tower, -0.08), podTop, tTop, PAL.utrBuff, {
        top: PAL.podiumRoof,
        reach: 'always',
        collide: true,
        occlude: true,
      });

      // Edges of South Tower:
      // Find west edge (n ~ (-0.97, 0.23)), south edge (n ~ (0.23, 0.97)), east edge, north edge
      let westEdge: [P2, P2] | null = null;
      let southEdge: [P2, P2] | null = null;
      for (let i = 0; i < tower.length; i++) {
        const a = tower[i],
          c = tower[(i + 1) % tower.length];
        const L = dist2(a, c);
        if (facing(a, c, -0.9, 0.2, 0.6)) {
          westEdge = [a, c];
          southTowerWestFace(b, a, c, podTop, tFloors, fh);
        } else if (facing(a, c, 0.2, 0.95, 0.6)) {
          southEdge = [a, c];
          // South face (utown-skyline-01): dark frame on left (west), pale white end return on right (east), dense horizontal white slab bands inside
          wallQuad(b, a, c, 0, L, podTop, tTop, 0, PAL.utrBuffLight, 'always');
          // East (right) pale return wall: u = 0..2.4 (since a is east, c is west for south-facing edge! Let's verify: edgeNormal(east->west) points SOUTH!)
          // Wait: check edgeNormal([xEast, zS], [xWest, zS]): dx < 0, dz = 0 -> edgeNormal = (dz, -dx) = (0, +1) = SOUTH!
          // So a = east corner (u = 0, viewer's right), c = west corner (u = L, viewer's left)!
          const uEastEnd = 2.4;
          const uWestEnd = L - 2.6;
          for (let k = 0; k < tFloors; k++) {
            const fy = podTop + k * fh;
            wallQuad(b, a, c, uEastEnd, uWestEnd, fy + 0.42, fy + fh - 0.14, 0.04, PAL.utrGlass, 'far');
            wallBox(b, a, c, uEastEnd - 0.1, uWestEnd + 0.1, fy, fy + 0.36, 0.02, 0.34, PAL.white, 'far');
          }
          // Vertical mullions dividing south facade into dark vertical slots
          const sCols = 7;
          for (let j = 1; j < sCols; j++) {
            const pu = uEastEnd + ((uWestEnd - uEastEnd) * j) / sCols;
            wallBox(b, a, c, pu - 0.1, pu + 0.1, podTop, tTop, 0.02, 0.24, PAL.utrFrameDark, 'mid');
          }
        } else if (L > 25) {
          // East long facade (rear): banded horizontal slab pattern
          for (let k = 0; k < tFloors; k++) {
            const fy = podTop + k * fh;
            wallQuad(b, a, c, 1.2, L - 1.2, fy + 0.5, fy + fh - 0.3, 0.04, PAL.utrGlass, 'far');
            wallBox(b, a, c, 0.8, L - 0.8, fy, fy + 0.34, 0.02, 0.28, PAL.white, 'mid');
          }
        } else {
          // North short end: banded window grid with pale returns
          for (let k = 0; k < tFloors; k++) {
            const fy = podTop + k * fh;
            wallQuad(b, a, c, 2.2, L - 2.2, fy + 0.5, fy + fh - 0.3, 0.04, PAL.utrGlass, 'far');
            wallBox(b, a, c, 1.8, L - 1.8, fy, fy + 0.32, 0.02, 0.28, PAL.white, 'mid');
          }
        }
      }

      // ── Signature Dark Grey Inverted-L Frame on South Tower ──
      // 1. Vertical dark grey frame leg running full height along the south-west corner (right edge in utown-towers-02, left edge in utown-skyline-01)
      if (westEdge) {
        const [a, c] = westEdge; // a = SW corner, c = NW corner
        const L = dist2(a, c);
        // Vertical leg at south end (u = -0.7 .. 2.7), standing proud by 0.85 m
        wallBox(b, a, c, -0.75, 2.7, podTop, frameTop, -0.3, 0.85, PAL.utrFrame, 'always');
        // Top horizontal frame bar running across entire west face, cantilevered proud with a narrow sky gap underneath!
        wallBox(b, a, c, -0.75, L + 0.9, tTop + 0.95, frameTop, -0.3, 0.92, PAL.utrFrame, 'always');
        // Recessed dark soffit/connector strip above north end so sky peeks under the overhanging left corner (utown-towers-02.jpg)
        wallBox(b, a, c, 2.7, L * 0.65, tTop, tTop + 0.95, -0.25, 0.2, PAL.utrFrameDark, 'far');

        // Orange raised "NUS" letters near the left (north) end of South Tower's top dark grey band, facing WEST!
        wallText(b, a, c, 'NUS', {
          fromLeft: 2.6,
          y: tTop + 1.65,
          height: 2.25,
          out: 0.98,
          surface: PAL.nusOrange,
          font: 'helvetiker_bold',
          depth: 0.16,
          reach: 'always',
        });
      }

      // 2. South face return of the dark grey frame (top bar + left/west vertical leg, visible in utown-skyline-01.jpg)
      if (southEdge) {
        const [a, c] = southEdge; // a = SE corner, c = SW corner
        const L = dist2(a, c);
        // Left (west) vertical leg at u = L-2.6 .. L+0.8
        wallBox(b, a, c, L - 2.6, L + 0.8, podTop, frameTop, -0.3, 0.85, PAL.utrFrame, 'always');
        // Top horizontal dark grey frame bar spanning the south face
        wallBox(b, a, c, -0.3, L + 0.8, tTop + 0.95, frameTop, -0.3, 0.88, PAL.utrFrame, 'always');
        // Pale east end return rising to meet the top bar (visible at right of South Tower in utown-skyline-01)
        wallBox(b, a, c, -0.2, 2.4, podTop, tTop + 0.95, -0.2, 0.32, PAL.utrBuffLight, 'always');
        // Second orange "NUS" sign on south face top band (distant skyline views)
        wallText(b, a, c, 'NUS', {
          fromLeft: 3.4,
          y: tTop + 1.65,
          height: 2.1,
          out: 0.94,
          surface: PAL.nusOrange,
          font: 'helvetiker_bold',
          depth: 0.14,
          reach: 'always',
        });
      }

      // 3. Top roof parapet & plant boxes behind the frame
      b.prism(offset(tower, -0.3), tTop, tTop + 3.2, PAL.utrFrame, {
        top: PAL.podiumRoof,
        reach: 'always',
        occlude: false,
      });
      b.roofPlant(tower, tTop + 3.2, PAL.utrFrameDark);
    }
  },
});
