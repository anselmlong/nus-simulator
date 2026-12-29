import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  offset,
  type Builder,
  type FacadeRecipe,
  type P2,
  type Site,
} from '../../bake/builder.ts';
import { groundRange, localRect, PAL, wallBox, wallText } from './kit.ts';

/**
 * S16 and Science Auditorium (LT31), plus the small S16-Frontier link canopy (w1207742839).
 *
 * Synthesizes:
 * - s16-lt31-01.jpg (2023): two 9-storey angled white aluminium-panelled wings open to the NE,
 *   thin blue-grey floor bands, comb-shaped dark blue-black ribbon windows joined at the outer
 *   end by a full-height vertical glass strip, small single square windows on the far outer bays,
 *   full-height dark glass wedge in the inner V-angle, 3-storey panelled LT31 podium with bowed
 *   front glass bay over a dark recessed entrance, raised dark signs "S16" and "SCIENCE AUDITORIUM / LT31".
 * - s16-lt31-02.jpg (2006): white pergola-like rooftop plant screens, bowed podium geometry.
 * - s16-frontier-03.jpg (2006): SW face with 8 ribbon rows, vertical end glass strips, upper
 *   parapet square openings, projecting end bay with paired small windows.
 * - s16-04.jpg (2022): west ground entrance with white piers, dark horizontal louvres, pink tile path.
 */

const S16_PARENT = 'w141906506';
const S16_BODY = 'w1552906210';
const LT31_ID = 'w141906611';
const LINK_CANOPY_ID = 'w1207742839';

export default defineBuilding({
  id: 'science-s16-lt31',
  replaces: [S16_PARENT, S16_BODY, LT31_ID, LINK_CANOPY_ID],
  sources: [
    '.audit/dossiers/science/s16-lt31-01.jpg: 2023 NE view of S16 twin wings, inner dark glass wedge, LT31 podium, "S16" and "SCIENCE AUDITORIUM / LT31" signs',
    '.audit/dossiers/science/s16-lt31-02.jpg: 2006 close-up of bowed LT31 podium front and white rooftop plant pergolas',
    '.audit/dossiers/science/s16-frontier-03.jpg: 2006 SW face comb ribbon windows, vertical glass strips, parapet openings, paired end-bay windows',
    '.audit/dossiers/science/s16-04.jpg: 2022 west entrance piers, dark louvres, blue-grey band, pink-tiled path',
    'docs/sources/science.md: S16 levels 1-9 (36 m), LT31 on level 3, colour samples',
    'OSM w141906506, w1552906210, w141906611, w1207742839: footprints',
  ],
  guesses: [
    'SE rear face repeats the documented comb ribbon-window and blue-grey band pattern',
    'exact depth of LT31 podium recessed ground drop-off portico and rear auditorium roof deck',
    'rooftop pergola plant-screen framing dimensions scaled from s16-lt31-02.jpg',
  ],
  paving: [
    // Forecourt car park / drop-off apron in front of LT31
    clean([
      [430, -48],
      [476, -68],
      [486, -34],
      [452, -16],
    ]),
  ],
  clearTrees: [
    // Keep the immediate drop-off apron clear of random generic trees so LT31 stays legible
    clean([
      [435, -52],
      [468, -66],
      [474, -40],
      [444, -26],
    ]),
  ],
  build(b: Builder, site: Site) {
    const s16Poly = clean(site.def(S16_BODY).poly);
    const gS16 = groundRange(site, s16Poly);
    const yBase = gS16.min - 2.0;
    const y0 = gS16.min + 0.1; // ~12.1 m
    const floors = 9;
    const floorH = 3.9; // 35.1 m + 1.2 m parapet = 36.3 m
    const parapet = 1.3;
    const yTop = y0 + floors * floorH; // ~47.2 m
    const yParapet = yTop + parapet;

    // --- 1. S16 9-storey twin-wing main tower ---
    const combRibbon: FacadeRecipe = {
      kind: 'ribbon',
      wall: PAL.panelWhite,
      glass: PAL.glassDark,
      spandrel: PAL.panelWhite,
      bay: 2.0,
      sill: 1.55,
      head: 3.15,
      reveal: 0.12,
      endPier: 0.45,
      mullion: { width: 0.06, depth: 0.04, surface: PAL.steelDark },
    };
    const endSquareWin: FacadeRecipe = {
      kind: 'punched',
      wall: PAL.panelWhite,
      glass: PAL.glassDark,
      bay: 4.6,
      open: 0.34,
      sill: 1.45,
      head: 2.85,
      reveal: 0.18,
      endPier: 1.8,
      mullion: { width: 0.06, depth: 0, surface: PAL.steelDark },
    };
    const glassWedge: FacadeRecipe = {
      kind: 'curtain',
      wall: PAL.glassDark,
      glass: PAL.glassDark,
      spandrel: PAL.glassDark,
      bay: 1.8,
      sill: 0.12,
      head: floorH - 0.12,
      reveal: 0.04,
      endPier: 0.15,
      mullion: { width: 0.07, depth: 0.08, surface: PAL.steelDark },
    };

    // Build the 9-storey shell with per-edge facade recipes matching the photos
    b.storeys(
      s16Poly,
      { y0, floors, floorH, parapet, base: yBase },
      (a, c, len) => {
        const n = edgeNormal(a, c);
        // Inner V-angle corner wedge (edge [6]: (436.5,-20.9)->(445.0,-17.8), n≈(0.35,-0.94))
        if (len > 7 && len < 11 && n[0] > 0.2 && n[1] < -0.8) return glassWedge;
        // Narrow outer ends (east end L=14.1, NW end L=19.5, SW end L=23.4) -> small square windows
        if (len < 24 && !(n[0] > 0.7 && n[1] < -0.2)) return endSquareWin;
        // Main long faces (inner NNW east-wing, inner ENE nw-wing, long SW face, SE face)
        return combRibbon;
      },
    );

    // Add signature S16 details on every edge: thin blue-grey horizontal floor bands + vertical comb glass strips
    for (let i = 0; i < s16Poly.length; i++) {
      const a = s16Poly[i];
      const c = s16Poly[(i + 1) % s16Poly.length];
      const L = dist2(a, c);
      const n = edgeNormal(a, c);
      const isWedge = L > 7 && L < 11 && n[0] > 0.2 && n[1] < -0.8;
      if (isWedge) continue;

      // Crisp thin blue-grey aluminium joint line at every floor slab (s16-lt31-01, 02, s16-04)
      for (let f = 1; f <= floors; f++) {
        const fy = y0 + f * floorH + 0.05;
        wallBox(b, a, c, 0, L, fy, fy + 0.18, 0.01, 0.08, PAL.s16BlueBand, 'mid');
      }
      // Subtle parapet blue-grey line
      wallBox(b, a, c, 0, L, yParapet - 0.35, yParapet - 0.18, 0.01, 0.08, PAL.s16BlueBand, 'mid');

      // Full-height dark blue-black vertical glass strip joining the comb ribbons on major wings!
      // East wing inner face (L≈35.7, n≈(-0.43,-0.90)): vertical strip near the outer NE end (u ≈ L - 6..L - 2.6)
      if (L > 30 && n[0] < -0.2 && n[1] < -0.7) {
        wallBox(b, a, c, L - 6.2, L - 2.8, y0 + 2 * floorH, yTop - 0.3, 0.01, 0.12, PAL.glassDark, 'far');
        // Small single square windows in outer white pier bay (s16-lt31-01 left side)
        for (let f = 2; f < floors; f++) {
          const wy = y0 + f * floorH + 1.5;
          wallBox(b, a, c, L - 2.1, L - 0.9, wy, wy + 1.15, 0.01, 0.12, PAL.glassDark, 'mid');
        }
      }
      // NW wing inner face (edges [4] & [5] facing ENE, n≈(0.90,-0.43)): vertical strip near the outer NW end
      if (n[0] > 0.75 && n[1] < -0.2 && L > 11) {
        if (a[1] < -35) {
          // Outer segment (edge [4], (424.9,-45.2)->(430.1,-34.0))
          wallBox(b, a, c, 2.2, 5.4, y0 + 1.5 * floorH, yTop - 0.3, 0.01, 0.12, PAL.glassDark, 'far');
        }
      }
      // Long SW face (L≈47.5, n≈(-0.91, 0.42), s16-frontier-03.jpg & s16-04.jpg):
      // Vertical dark glass strips at both ends of the comb + ground entrance piers & dark louvres
      if (L > 40 && n[0] < -0.7 && n[1] > 0.2) {
        wallBox(b, a, c, 7.0, 10.2, y0 + 1.0 * floorH, yTop - 0.4, 0.01, 0.12, PAL.glassDark, 'far');
        wallBox(b, a, c, L - 6.8, L - 3.6, y0 + 1.0 * floorH, yTop - 0.4, 0.01, 0.12, PAL.glassDark, 'far');
        // Ground-level dark louvres and recessed west entrance opening (s16-04.jpg)
        wallBox(b, a, c, 12.0, 22.0, y0 + 0.2, y0 + 3.2, 0.01, 0.14, PAL.louvreDark, 'mid');
        wallBox(b, a, c, 28.0, 34.0, y0 + 0.2, y0 + 3.2, 0.01, 0.14, PAL.glassDark, 'mid');
        // Pink-tiled entrance walkway slab outside the west entrance (s16-04.jpg)
        const midX = lerp(a[0], c[0], 0.52);
        const midZ = lerp(a[1], c[1], 0.52);
        const gW = site.ground(midX + n[0] * 3.5, midZ + n[1] * 3.5);
        wallBox(b, a, c, 22.0, 27.5, gW - 0.5, gW + 0.12, 0.0, 5.5, PAL.pinkTile, 'near', false);
      }
    }

    // Flat roof + white pergola-like rooftop plant screens (s16-lt31-02.jpg)
    b.roof(s16Poly, yTop, parapet, PAL.roofDeck, PAL.panelWhite);
    // Two rooftop white lattice/pergola screens on the NW and east wings
    const nwU: P2 = [0.43, 0.90];
    const eastU: P2 = [0.90, -0.43];
    for (const [cPt, uAx, len, wid] of [
      [[422, -26] as P2, nwU, 18, 7],
      [[462, -22] as P2, eastU, 18, 7],
    ] as [P2, P2, number, number][]) {
      const boxRing = localRect(cPt, uAx, -len / 2, len / 2, -wid / 2, wid / 2);
      b.prism(boxRing, yTop, yTop + 2.4, PAL.louvreGrey, { top: PAL.roofDeck, reach: 'far', collide: false });
      // White pergola frame posts & top beam around the plant screen
      const frameRing = localRect(cPt, uAx, -len / 2 - 0.35, len / 2 + 0.35, -wid / 2 - 0.35, wid / 2 + 0.35);
      b.prism(frameRing, yTop + 2.5, yTop + 2.85, PAL.panelWhite, {
        holes: [boxRing],
        reach: 'far',
        collide: false,
        occlude: false,
      });
      for (let k = -len / 2; k <= len / 2 + 0.1; k += 2.2) {
        const vAx: P2 = [-uAx[1], uAx[0]];
        for (const s of [-1, 1]) {
          const px = cPt[0] + uAx[0] * k + vAx[0] * (s * (wid / 2 + 0.25));
          const pz = cPt[1] + uAx[1] * k + vAx[1] * (s * (wid / 2 + 0.25));
          b.box([px, yTop, pz], [0.16, 2.6, 0.16], PAL.panelWhite, { reach: 'mid', collide: false });
        }
      }
    }

    // --- 2. LT31 / Science Auditorium 3-storey panelled podium in the inner V-angle ---
    // Symmetry bisector of the inner V-angle points NNE: fwd = (0.33, -0.94), right (as viewed from NNE) = (-0.94, -0.33).
    const fwd: P2 = [0.33, -0.944]; // outward NNE toward drop-off
    const right: P2 = [-0.944, -0.33]; // pointing WNW (right side in s16-lt31-01.jpg)
    const ltOrigin: P2 = [444.0, -25.5]; // centre of the podium mass inside the V-angle
    const pPt = (r: number, f: number): P2 => [
      ltOrigin[0] + right[0] * r + fwd[0] * f,
      ltOrigin[1] + right[1] * r + fwd[1] * f,
    ];

    const yPod0 = y0; // ~12.1 m
    const yPod1 = yPod0 + 13.8; // ~25.9 m (3.5 storeys matching s16-lt31-01.jpg!)
    const yPodBow = yPod1 + 1.0; // central bowed bay rises ~1 m higher for the "S16" crown!

    // Main rectangular podium body filling the V-angle cleanly up to both S16 wings
    // with its corner cut back along Science Drive 1, which passes it on the north-west (OSM w141907431, w706343460)
    const cut = (r: number): P2 => pPt(r, 18.2 - 1.15 * r);
    const podMain = clean([pPt(-15.5, -5.0), pPt(14.5, -5.0), cut(14.5), cut(6.1), pPt(-15.5, 11.2)]);
    b.prism(podMain, yBase, yPod1, PAL.panelWhite, { top: PAL.roofDeck, reach: 'always' });
    b.roof(podMain, yPod1, 0.85, PAL.roofDeck, PAL.panelWhite);

    // Right podium wing box (facing NNE, carrying "SCIENCE AUDITORIUM / LT31", s16-lt31-01.jpg)
    const rightWing = clean([pPt(4.2, 2), cut(14.1), cut(4.8), pPt(4.2, 12.8)]);
    b.prism(rightWing, yBase, yPod1 + 0.3, PAL.panelWhite, { top: PAL.roofDeck, reach: 'always' });

    // Central slightly bowed front bay (projecting forward, carrying "S16", two dark glass bands, recessed entrance!)
    const bowPts: P2[] = [pPt(-4.8, 10.5), pPt(4.8, 10.5)];
    for (let i = 0; i <= 6; i++) {
      const t = 1 - (2 * i) / 6; // +1 (right) to -1 (left)
      const bow = 1.35 * Math.cos((t * Math.PI) / 2);
      bowPts.push(pPt(t * 4.8, 13.2 + bow));
    }
    const bowRing = clean(bowPts);
    // Solid upper part above the recessed ground entrance (yPod0 + 4.2 .. yPodBow)
    b.prism(bowRing, yPod0 + 4.2, yPodBow, PAL.panelWhite, {
      top: PAL.roofDeck,
      bottom: PAL.concrete,
      reach: 'always',
    });
    // Left and right flanking piers of the recessed ground entrance portico (leaving open walk-in drop-off bay!)
    const leftPier = clean([pPt(-4.8, 10.5), pPt(-2.8, 10.5), pPt(-2.8, 14.1), pPt(-4.8, 13.5)]);
    const rightPier = clean([pPt(2.8, 10.5), pPt(4.8, 10.5), pPt(4.8, 13.5), pPt(2.8, 14.1)]);
    b.prism(leftPier, yBase, yPod0 + 4.3, PAL.panelWhite, { reach: 'always' });
    b.prism(rightPier, yBase, yPod0 + 4.3, PAL.panelWhite, { reach: 'always' });
    // Dark recessed entrance doors back wall
    const entA = pPt(2.8, 11.4);
    const entB = pPt(-2.8, 11.4);
    b.glazing([entA, entB], {
      y0: yPod0,
      y1: yPod0 + 4.2,
      bay: 1.4,
      glass: PAL.glassDark,
      mullion: { width: 0.08, depth: 0.08, surface: PAL.steelDark },
      reach: 'mid',
    });

    // Two tall dark blue-black glass bands on the bowed bay front (s16-lt31-01.jpg, s16-lt31-02.jpg)
    const bowArc: P2[] = [];
    for (let i = 0; i <= 6; i++) {
      const t = 1 - (2 * i) / 6;
      const bow = 1.35 * Math.cos((t * Math.PI) / 2);
      bowArc.push(pPt(t * 4.3, 13.3 + bow));
    }
    for (const [gy0, gy1] of [
      [yPod0 + 5.1, yPod0 + 8.3],
      [yPod0 + 9.9, yPod0 + 13.0],
    ] as [number, number][]) {
      b.glazing(bowArc, {
        y0: gy0,
        y1: gy1,
        bay: 1.45,
        glass: PAL.glassDark,
        mullion: { width: 0.07, depth: 0.06, surface: PAL.steelDark },
        reach: 'far',
        collide: false,
      });
    }

    // Horizontal blue-grey trim bands wrapping the podium front (s16-lt31-01.jpg, s16-lt31-02.jpg)
    const [rwA, rwB] = [cut(13.6), cut(5)]; // faces the drive
    const [lwA, lwB] = [pPt(-4.8, 11.2), pPt(-14.0, 11.2)];
    for (const fy of [yPod0 + 4.3, yPod0 + 8.9, yPod0 + 13.1]) {
      wallBox(b, rwA, rwB, 0, dist2(rwA, rwB), fy, fy + 0.16, 0.01, 0.08, PAL.s16BlueBand, 'mid');
      wallBox(b, lwA, lwB, 0, dist2(lwA, lwB), fy, fy + 0.16, 0.01, 0.08, PAL.s16BlueBand, 'mid');
    }
    // Small dark strip windows on left podium flank (s16-lt31-01.jpg)
    wallBox(b, lwA, lwB, 1.0, 7.5, yPod0 + 4.9, yPod0 + 6.4, 0.01, 0.12, PAL.glassDark, 'mid');
    // Dark louvre bank at base of right podium wing
    wallBox(b, rwA, rwB, 0.6, 3.6, yPod0 + 0.2, yPod0 + 3.8, 0.01, 0.12, PAL.louvreDark, 'mid');

    // Raised dark 2023 signs: "S16" centred on bowed crown + "SCIENCE AUDITORIUM / LT31" on right wing (s16-lt31-01.jpg)
    const [bowA, bowB] = [pPt(3.2, 14.4), pPt(-3.2, 14.4)];
    wallText(b, bowA, bowB, 'S16', {
      fromLeft: 2.35,
      y: yPodBow - 1.15,
      height: 0.72,
      out: 0.28,
      surface: PAL.signDark,
      reach: 'far',
    });
    wallText(b, rwA, rwB, 'SCIENCE AUDITORIUM', {
      fromLeft: 0.65,
      y: yPod1 - 1.2,
      height: 0.35,
      out: 0.14,
      surface: PAL.signDark,
      reach: 'mid',
    });
    wallText(b, rwA, rwB, 'LT31', {
      fromLeft: 2.7,
      y: yPod1 - 1.95,
      height: 0.48,
      out: 0.14,
      surface: PAL.signDark,
      reach: 'mid',
    });

    // Landscaped clipped hedge bed & fan palm in front of the podium, on the side away from the drive (s16-lt31-01.jpg, 02.jpg)
    const hedgeRing = clean([pPt(-13.5, 12.2), pPt(-6.5, 12.2), pPt(-6.5, 14), pPt(-13.5, 14)]);
    b.planting(hedgeRing, { size: 0.85, density: 1.4 });
    const palmPt = pPt(-8.2, 13.6);
    b.tree({ x: palmPt[0], z: palmPt[1], radius: 2.4, species: 'palm' });

    // --- 3. Covered linkway canopy w1207742839 between S16 SE face and Frontier ---
    const linkPoly = clean(site.def(LINK_CANOPY_ID).poly);
    const gLink = groundRange(site, linkPoly);
    const yCan = gLink.max + 3.2;
    b.prism(linkPoly, yCan, yCan + 0.3, PAL.roofMetal, { bottom: PAL.whiteWall, reach: 'mid', collide: false });
    for (const p of offset(linkPoly, -0.45)) {
      b.column(p[0], p[1], 0.12, site.ground(p[0], p[1]) - 0.5, yCan, PAL.steel, 'near');
    }
  },
});
