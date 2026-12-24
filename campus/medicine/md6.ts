import { clean, defineBuilding, dist2, lerp, offset, surf, type FacadeRecipe, type P2 } from '../../bake/builder.ts';
import { groundRange, horizLouvres, localRect, outwardEdge, PAL, wallBox, wallText } from './kit.ts';

/**
 * MD6 — Centre for Translational Medicine (CeTM), Yong Loo Lin School of Medicine.
 *
 * 15-storey blue-green glazed research slab interlocked with sculptural stepped limestone precast
 * blade walls, terracotta-brown & charcoal-grey horizontal sunshade louvre bays, deep dark-blue
 * recessed atrium notch, twin SE louvre towers with open mechanical crowns, and MD6 Plaza (#NUS).
 */
const LIMESTONE = surf('concrete', '#beb9b2');
const LAB_GLASS = surf('glass', '#7b9c9b');
const ATRIUM_GLASS = surf('glass', '#233b50');
const MECH_WHITE = surf('render', '#e2e4e4');
const SUNSHADE = surf('metal', '#b8c3c4');
const FRAME = surf('metal', '#5d6b70');

const LAB_CURTAIN: FacadeRecipe = {
  kind: 'curtain',
  wall: MECH_WHITE,
  glass: LAB_GLASS,
  spandrel: surf('glass', '#58757a'),
  bay: 1.8,
  sill: 0.45,
  head: 3.65,
  reveal: 0.08,
  mullion: { width: 0.07, depth: 0.1, surface: FRAME },
  ledge: { depth: 0.55, thick: 0.12, at: 3.68, surface: SUNSHADE },
  endPier: 0.45,
};

export default defineBuilding({
  id: 'medicine-md6',
  replaces: ['w141912974'],
  sources: [
    'dossiers/medicine/md6-01.jpg: stepped limestone precast concrete blade walls, terracotta-brown upper & charcoal-grey lower horizontal louvres, glazed wing with projecting frosted horizontal sunshades',
    'dossiers/medicine/md6-02.jpg: MD6 Plaza SW view — glazed wing + 2-storey white ribbed mechanical band, deep dark-blue recessed atrium notch, stepped limestone pier with MD6 sign, timber-baffle covered walkway, orange #NUS lawn sign',
    'dossiers/medicine/md6-03.jpg: SE view from NUH Ambulance bay — glazed slab with Medicine sign, twin tall metallic louvre bays extending above roof as open-grid crowns, red steel fire-escape stairs behind right bay',
    'OSM w141912974 footprint (15 levels / 59.7 m); RMJM / NUS News (15-storey lab + 9-storey academic wing, L5 terrace)',
  ],
  guesses: [
    'north elevation facing MD5/MD11 repeats the glazed lab facade',
    'rooftop chiller bay layout behind the open-grid mechanical crowns',
    'exact interior lobby depth behind the recessed ground glazing',
  ],
  build(b, site) {
    const poly = clean(site.def('w141912974').poly);
    const g = groundRange(site, poly);
    const y0 = 20.6;
    const low = g.min - 1.5;
    const floorH = 3.95;
    const floors = 15;
    const top = y0 + floors * floorH; // ~79.85 m (~59.3 m tall)

    // --- Double-height recessed ground podium & dark-glazed lobby
    b.storeys(
      offset(poly, -2.0),
      { y0, floors: 2, floorH: 3.8, base: low },
      {
        kind: 'curtain',
        wall: LIMESTONE,
        glass: ATRIUM_GLASS,
        spandrel: PAL.darkGrey,
        bay: 2.0,
        sill: 0.15,
        head: 3.55,
        reveal: 0.08,
        mullion: { width: 0.08, depth: 0.1, surface: PAL.darkGrey },
      },
    );

    // --- Main 15-storey glazed lab volume on the surveyed footprint (from Level 3 up)
    const upperY0 = y0 + 2 * 3.8;
    b.storeys(poly, { y0: upperY0, floors: floors - 2, floorH, parapet: 1.0 }, (a, c, len) => {
      // Deep recessed atrium notch faces around [584.6,179.7] -> [588.5,168.8]
      const midX = (a[0] + c[0]) / 2;
      const midZ = (a[1] + c[1]) / 2;
      if (midX > 576 && midX < 596 && midZ > 164 && midZ < 181 && len < 16) {
        return { ...LAB_CURTAIN, glass: ATRIUM_GLASS, spandrel: PAL.glassDark, ledge: undefined };
      }
      return LAB_CURTAIN;
    });
    b.roof(poly, top, 1.0, PAL.roofDeck, MECH_WHITE);

    // --- 2-storey white ribbed mechanical/auditorium band on the SW glazed lab wing (md6-02.jpg)
    const [swGlazedA, swGlazedB] = outwardEdge([561.3, 171.3], [584.6, 179.7], -0.34, 0.94);
    const bandY0 = y0 + 5 * floorH;
    const bandY1 = y0 + 7 * floorH;
    wallBox(b, swGlazedA, swGlazedB, 0, dist2(swGlazedA, swGlazedB), bandY0, bandY1, 0.05, 0.45, MECH_WHITE, 'far');
    // Medicine sign high on the south glazed parapet (md6-03.jpg)
    wallText(b, swGlazedA, swGlazedB, 'Medicine', {
      fromLeft: 2.2,
      y: top - 2.3,
      height: 1.9,
      out: 0.42,
      spacing: 1.05,
      surface: surf('sign', '#c94338'),
      reach: 'far',
      depth: 0.18,
    });

    // --- Sculptural stepped limestone precast blade walls + terracotta/charcoal louvres (SW/S edge facing MD6 Plaza)
    const [sA, sB] = outwardEdge([588.5, 168.8], [615.5, 178.3], -0.34, 0.94);
    const sLen = dist2(sA, sB);
    // Four monumental stepped limestone blade fins stepping out every 3 storeys (Tetris silhouette in md6-01.jpg & md6-02.jpg)
    const blades = [0.0, 0.32, 0.64, 0.94];
    for (let bi = 0; bi < blades.length; bi++) {
      const u = blades[bi] * sLen;
      const bw = bi === 0 || bi === blades.length - 1 ? 1.6 : 1.25;
      // Ground-to-L5 base pier
      wallBox(b, sA, sB, u, u + bw, low, y0 + 5 * floorH, -0.3, 3.0, LIMESTONE, 'always', true);
      // L5-L9 stepped cantilever out further
      wallBox(
        b,
        sA,
        sB,
        u,
        u + bw,
        y0 + 5 * floorH,
        y0 + 9 * floorH,
        -0.3,
        bi % 2 === 0 ? 4.4 : 3.2,
        LIMESTONE,
        'always',
      );
      // L9-L13 stepped
      wallBox(
        b,
        sA,
        sB,
        u,
        u + bw,
        y0 + 9 * floorH,
        y0 + 13 * floorH,
        -0.3,
        bi % 2 === 0 ? 3.0 : 4.5,
        LIMESTONE,
        'always',
      );
      // L13-Crown extending 3.8 m past roof parapet
      wallBox(b, sA, sB, u, u + bw, y0 + 13 * floorH, top + 3.8, -0.3, 3.6, LIMESTONE, 'always');
    }
    // Terracotta-brown (upper) & charcoal-grey (lower) horizontal louvre bays between the limestone blades
    for (let bi = 0; bi < blades.length - 1; bi++) {
      const u0 = blades[bi] * sLen + 1.3;
      const u1 = blades[bi + 1] * sLen - 0.05;
      // Lower tier: dark charcoal louvres (L3..L7)
      horizLouvres(b, sA, sB, u0, u1, y0 + 2.5 * floorH, y0 + 7 * floorH, {
        step: 0.72,
        thick: 0.16,
        depth: 0.75,
        out: 1.9,
        surface: PAL.louvreDark,
        reach: 'mid',
      });
      // Upper tiers: rich terracotta-brown horizontal louvres (L7..L15 + crown)
      horizLouvres(b, sA, sB, u0, u1, y0 + 7 * floorH, top + 2.8, {
        step: 0.72,
        thick: 0.16,
        depth: 0.85,
        out: 2.1,
        surface: PAL.terracotta,
        reach: 'mid',
      });
      // Solid backing behind louvres so bays read deep and warm from afar
      wallBox(b, sA, sB, u0, u1, y0 + 7 * floorH, top + 2.8, 1.5, 1.85, PAL.terracotta, 'far');
      wallBox(b, sA, sB, u0, u1, y0 + 2.5 * floorH, y0 + 7 * floorH, 1.4, 1.7, PAL.louvreDark, 'far');
    }
    // Silver MD6 3D sign centred on the leftmost limestone base pier facing MD6 Plaza (md6-02.jpg)
    wallText(b, sA, sB, 'MD6', {
      fromLeft: 0.14,
      y: y0 + 6.6,
      height: 0.48,
      out: 3.08,
      surface: PAL.signSilver,
      reach: 'mid',
      depth: 0.12,
    });

    // --- East/SE twin tall projecting metallic-louvre towers with open mechanical crowns & red fire stairs (md6-03.jpg)
    const eSegs: [P2, P2, boolean][] = [
      [...outwardEdge([615.5, 178.3], [623.5, 159.2], 0.92, 0.38), false],
      [...outwardEdge([623.5, 159.2], [623.7, 142.2], 1.0, 0.0), true],
    ];
    for (const [pa, pb, hasRedStair] of eSegs) {
      const L = dist2(pa, pb);
      // Framing off-white concrete edge fins rising +4.2 m above roof
      wallBox(b, pa, pb, 0, 1.2, low, top + 4.2, -0.2, 2.8, LIMESTONE, 'always', true);
      wallBox(b, pa, pb, L - 1.2, L, low, top + 4.2, -0.2, 2.8, LIMESTONE, 'always', true);
      // Open-grid top mechanical crown cap beam
      wallBox(b, pa, pb, 0, L, top + 3.7, top + 4.2, 0.0, 2.8, LIMESTONE, 'always');
      // Dense horizontal silver-grey metallic louvres across full height
      horizLouvres(b, pa, pb, 1.2, L - 1.2, y0 + 2 * floorH, top + 3.6, {
        step: 0.78,
        thick: 0.14,
        depth: 0.55,
        out: 2.0,
        surface: PAL.louvreGrey,
        reach: 'mid',
      });
      wallBox(b, pa, pb, 1.2, L - 1.2, y0 + 2 * floorH, top + 3.6, 1.6, 1.85, PAL.louvreGrey, 'far');
      // Exposed red-painted steel fire-escape stair zigzag behind the right louvre bay (md6-03.jpg)
      if (hasRedStair) {
        const stairSurf = surf('paint', '#b5312c');
        for (let fl = 2; fl < floors; fl++) {
          const sy = y0 + fl * floorH;
          wallBox(b, pa, pb, 2.4, L - 2.4, sy + 1.6, sy + 2.35, 1.35, 1.95, stairSurf, 'mid');
        }
      }
    }

    // --- MD6 Plaza foreground: timber-baffle covered walkway & bright orange #NUS sculpture (md6-02.jpg)
    const walkStart: P2 = [585.5, 179.0];
    const walkEnd: P2 = [604.5, 185.8];
    const wLen = dist2(walkStart, walkEnd);
    const wU: P2 = [(walkEnd[0] - walkStart[0]) / wLen, (walkEnd[1] - walkStart[1]) / wLen];
    const wMid: P2 = [lerp(walkStart[0], walkEnd[0], 0.5), lerp(walkStart[1], walkEnd[1], 0.5)];
    const wG = site.ground(wMid[0], wMid[1]);
    const walkRoof = localRect(wMid, wU, -wLen / 2, wLen / 2, -2.0, 2.0);
    b.prism(walkRoof, wG + 3.1, wG + 3.7, PAL.timberLouvre, {
      top: PAL.darkGrey,
      bottom: PAL.timberLouvre,
      reach: 'mid',
      collide: false,
    });
    for (let i = 0; i <= 3; i++) {
      const t = i / 3;
      const px = lerp(walkStart[0], walkEnd[0], t);
      const pz = lerp(walkStart[1], walkEnd[1], t);
      b.column(px, pz, 0.14, site.ground(px, pz) - 0.3, wG + 3.15, PAL.darkGrey, 'near');
    }

    // Freestanding bright orange #NUS sculptural sign on the MD6 Plaza lawn (md6-02.jpg)
    const nusX = 587.2;
    const nusZ = 183.5;
    const nusG = site.ground(nusX, nusZ);
    b.box([nusX + 2.1, nusG, nusZ + 0.7], [5.4, 0.35, 0.7], PAL.granite, {
      yaw: Math.atan2(wU[1], wU[0]),
      reach: 'near',
    });
    b.text('#NUS', {
      at: [nusX, nusG + 0.35, nusZ],
      along: wU,
      height: 1.55,
      spacing: 1.04,
      surface: PAL.nusOrange,
      font: 'helvetiker_bold',
      reach: 'mid',
      depth: 0.36,
    });
  },
});
