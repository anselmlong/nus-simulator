import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  offset,
  resample,
  type Builder,
  type P2,
  type P3,
  type Ring,
} from '../../bake/builder.ts';
import { PAL, circleRing, groundRange, polyFace, roundStrut, slopedSlab, wallBox, wallText } from './kit.ts';

/**
 * University Cultural Centre (UCC, w54583930), its porte-cochère (w314372011),
 * and the integrated NUS Museum eastern wing.
 *
 * Main foyer datum is 16.25 m (matching the drop-off drive & porte-cochère ground).
 * Eastward along the NUS Museum wall, ground slopes down from ~16 m to ~9.6 m,
 * exposing the multi-course warm brown stone plinth below the horizontal white render band.
 */
const DATUM = 16.25;
const FOYER_ROOF = DATUM + 12.6; // 28.85 m (3 tall storeys)
const FOYER_PARAPET = FOYER_ROOF + 2.15; // 31.0 m (glass parapet with white raking struts)
const MUSEUM_STONE_TOP = 18.85; // horizontal stone-to-render line (museum-01, ucc-11)
const MUSEUM_TOP = 30.6; // Museum white parapet (slightly taller than adjacent glazed bay, ucc-11)
const HALL_TOP = 39.2; // main concert hall concrete flytower/volume above foyer
const THEATRE_TOP = 36.4; // secondary theatre volume behind foyer

export default defineBuilding({
  id: 'ucc-sports-ucc',
  replaces: ['w54583930', 'w314372011'],
  sources: [
    'dossiers/ucc-sports/ucc-01..13.jpg: curved glazed foyer, 6 horizontal bronze rails, glass parapet with white raking triangle struts, pink-beige travertine blocks, concrete theatre volumes, barrel-vault porte-cochère, 2023 brown wedge sign, Ng Eng Teng bronze sculptures, interior balconies and stair',
    'dossiers/ucc-sports/museum-01.jpg, ucc-11.jpg, lkcnhm-04.jpg: NUS Museum brown stone lower wall, white render upper wall with (1,3,1) vertical grooves, raised dark NUS MUSEUM signs on south and east walls, adjacent 3-storey glazed bay, heritage trail boards',
    'OSM w54583930 (UCC + NUS Museum) and w314372011 (porte-cochère) surveyed footprints',
  ],
  guesses: [
    'exact heights of the rear concert hall (39.2 m) and theatre (36.4 m) volumes above datum',
    'north back-of-house elevations repeat plain pale concrete with sparse small square windows',
    'exact position and scale of the 2023 wedge sign along the Kent Ridge Crescent drop-off',
    'interior foyer depth behind the porte-cochère doors and simplified curved stair geometry',
  ],
  grades: [
    // Level the drop-off court and foyer forecourt lawn gently around DATUM
    {
      ring: clean([
        [-552, -566],
        [-544, -536],
        [-502, -518],
        [-476, -528],
        [-484, -540],
        [-538, -564],
      ]),
      y: DATUM - 0.08,
      falloff: 7,
    },
  ],
  paving: [
    // Drop-off drive & apron under porte-cochère
    clean([
      [-523, -522],
      [-500, -518],
      [-498, -539],
      [-517, -545],
    ]),
  ],
  clearTrees: [
    // Keep foyer lawn & museum wall views clear so planted palms & camera views match photos
    clean([
      [-575, -572],
      [-568, -510],
      [-370, -502],
      [-372, -542],
      [-538, -572],
    ]),
  ],
  build(b, site) {
    const rawRing = clean(site.def('w54583930').poly);
    // Trim the narrow elevated 1-storey Conservatory Drive overpass arm (v16-v17 at x>-368, z<-545)
    // out of the tall 15 m museum massing; it is built separately below as the real open-underneath
    // white covered bridge connecting UCC/Museum to LKCNHM & YST (yst-05.jpg, lkcnhm-16.jpg).
    const ring = clean(rawRing.filter((p) => !(p[0] > -368 && p[1] < -545)));
    const pcRing = clean(site.def('w314372011').poly);
    const g = groundRange(site, ring);
    const low = g.min - 2.0;

    // 1. Main building massing on surveyed footprint, subdivided by architectural zone per edge
    // Build solid inner roof deck & base foundation across the whole footprint
    b.prism(offset(ring, -0.35), low, FOYER_ROOF - 0.15, PAL.uccConcrete, {
      top: PAL.roofDeck,
      collide: false,
      occlude: true,
    });
    b.barrier(ring, low, FOYER_ROOF, true);
    b.floor(ring, FOYER_ROOF);

    // Walk every edge of the 33-point surveyed ring and dress each elevation authentically
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const a = ring[i];
      const c = ring[(i + 1) % n];
      const len = dist2(a, c);
      if (len < 0.3) continue;
      const mx = (a[0] + c[0]) / 2;
      const mz = (a[1] + c[1]) / 2;
      const en = edgeNormal(a, c);

      // Zone A: South convex glazed foyer (v23..v28, x in -538..-483, facing south)
      if (en[1] > 0.55 && mx > -538 && mx < -482 && mz > -562) {
        buildFoyerEdge(b, a, c, low, mx > -515 && mx < -500);
        continue;
      }

      // Zone B: West pink-beige travertine stone block (v28..v29, x around -543, z around -562)
      if (mx < -536 && mz > -570 && en[1] > 0.5) {
        buildTravertineEdge(b, a, c, low, FOYER_ROOF + 0.6, true);
        continue;
      }

      // Zone C: West corner glazed bay + west white wall with tiny square windows (v29..v32)
      if (mx < -540 && en[0] < -0.5) {
        if (mz > -582) {
          // Glazed bay immediately west of the travertine block (ucc-03 far left, ucc-07)
          buildSecondaryGlazedBay(b, a, c, low, FOYER_ROOF + 0.5);
        } else {
          // West white wall with row of tiny square windows (ucc-07)
          buildWestWhiteWall(b, a, c, low, FOYER_ROOF + 2.2);
        }
        continue;
      }

      // Zone D: East travertine stone block & square 3-storey glazed bay (v21..v23, x in -484..-462)
      if (mx >= -484 && mx <= -461 && en[1] > 0.6) {
        if (mx < -473) {
          buildTravertineEdge(b, a, c, low, FOYER_ROOF + 0.5, false);
        } else {
          buildSecondaryGlazedBay(b, a, c, low, FOYER_ROOF + 0.3);
        }
        continue;
      }

      // Zone E: NUS Museum eastern wing (v15..v21, x > -463, facing south or east)
      if (mx > -463 && (en[1] > 0.6 || en[0] > 0.65)) {
        buildMuseumEdge(b, a, c, low, en[1] > 0.6, len > 45 && en[1] > 0.6, en[0] > 0.7 && len > 12);
        continue;
      }

      // Zone F: North-west recessed courtyard 4-storey glazed link (v4..v5, x around -500, z around -575)
      if (mx > -510 && mx < -490 && mz > -582 && mz < -570 && en[1] < -0.6) {
        buildCourtyardGlazedLink(b, a, c, low, FOYER_ROOF + 0.6);
        continue;
      }

      // Zone G: Rear / courtyard pale concrete walls with sparse small square windows (ucc-08)
      buildConcreteWall(b, a, c, low, FOYER_ROOF + 1.2);
    }

    // 2. Taller angular pale concrete concert hall & theatre volumes rising behind the foyer (ucc-03, ucc-07, ucc-08)
    buildTheatreVolumes(b);

    // 3. Porte-cochère (w314372011): chunky cream columns, beam fascia & curved glass barrel vault (ucc-01)
    buildPorteCochere(b, pcRing);

    // 4. Open foyer entrance lobby & curved stair behind the porte-cochère (ucc-09, ucc-10)
    buildFoyerInterior(b);

    // 5. Elevated 1-storey white covered overpass bridge over Conservatory Drive linking UCC/Museum to LKCNHM & YST (yst-05.jpg, lkcnhm-16.jpg)
    buildConservatoryOverpass(b, site);

    // 6. Forecourt features: 2023 brown wedge sign (ucc-12), 3 Ng Eng Teng gold sculptures (ucc-03..05),
    //    red-brick footpath, Heritage Trail boards (museum-01), and Bismarck / royal palms.
    buildForecourt(b, site);
  },
});

function buildConservatoryOverpass(b: Builder, site: { ground(x: number, z: number): number }) {
  // Elevated white covered linkway deck spanning cleanly above Conservatory Drive (~4.4 m headroom)
  // Connects from YST east walkway / UCC edge (-368, -568) across to LKCNHM entrance canopy (-358, -560)
  const deckY = 11.4;
  const roofY = 13.4;
  const deckRing = clean([
    [-371.0, -568.5],
    [-358.2, -564.8],
    [-361.8, -554.5],
    [-373.5, -559.5],
  ]);
  b.prism(deckRing, deckY - 0.55, deckY + 0.1, PAL.canopyWhite, {
    bottom: PAL.canopyWhite,
    reach: 'always',
    collide: true,
  });
  // Solid white parapet rails along both sides of the elevated bridge (yst-05.jpg center-left)
  b.prism(deckRing, roofY - 0.35, roofY + 0.15, PAL.canopyWhite, {
    bottom: PAL.canopyWhite,
    reach: 'always',
    collide: false,
  });
  // Four chunky grey columns clear of the Conservatory Drive carriageway
  for (const [cx, cz] of [
    [-370.0, -566.5],
    [-371.5, -559.5],
    [-360.5, -563.5],
    [-362.5, -556.0],
  ] as P2[]) {
    const gy = site.ground(cx, cz);
    b.column(cx, cz, 0.36, gy - 0.5, deckY - 0.5, PAL.ribWall, 'mid');
  }
}

function buildFoyerEdge(b: Builder, a: P2, c: P2, low: number, hasEntrance: boolean) {
  const len = dist2(a, c);
  const t: P2 = [(c[0] - a[0]) / len, (c[1] - a[1]) / len];
  const n = edgeNormal(a, c);
  const pt = (u: number, o: number): P2 => [a[0] + t[0] * u + n[0] * o, a[1] + t[1] * u + n[1] * o];

  // Low granite plinth base strip beneath the glass
  wallBox(b, a, c, 0, len, low, DATUM + 0.15, -0.35, 0.08, PAL.granite, 'always');

  // Main 3-storey clear green-tinted glass curtain wall (leaving open entrance portal under porte-cochère)
  if (hasEntrance && len > 6) {
    const d0 = len * 0.28;
    const d1 = len * 0.72;
    const doorTop = DATUM + 3.4;
    b.glazing([pt(0, -0.05), pt(d0, -0.05)], {
      y0: DATUM + 0.15,
      y1: FOYER_ROOF,
      bay: 1.55,
      glass: PAL.uccGlass,
      mullion: { width: 0.06, depth: 0.09, surface: PAL.uccBronzeRail },
      collide: true,
    });
    b.glazing([pt(d1, -0.05), pt(len, -0.05)], {
      y0: DATUM + 0.15,
      y1: FOYER_ROOF,
      bay: 1.55,
      glass: PAL.uccGlass,
      mullion: { width: 0.06, depth: 0.09, surface: PAL.uccBronzeRail },
      collide: true,
    });
    // Glass above the open entrance doors
    b.glazing([pt(d0, -0.05), pt(d1, -0.05)], {
      y0: doorTop,
      y1: FOYER_ROOF,
      bay: 1.55,
      glass: PAL.uccGlass,
      mullion: { width: 0.06, depth: 0.09, surface: PAL.uccBronzeRail },
      collide: false,
    });
    // Door jamb frames
    wallBox(b, a, c, d0 - 0.12, d0 + 0.06, DATUM, doorTop, -0.15, 0.1, PAL.uccBronzeRail, 'near');
    wallBox(b, a, c, d1 - 0.06, d1 + 0.12, DATUM, doorTop, -0.15, 0.1, PAL.uccBronzeRail, 'near');
  } else {
    b.glazing([pt(0, -0.05), pt(len, -0.05)], {
      y0: DATUM + 0.15,
      y1: FOYER_ROOF,
      bay: 1.55,
      glass: PAL.uccGlass,
      mullion: { width: 0.06, depth: 0.09, surface: PAL.uccBronzeRail },
      collide: true,
    });
  }

  // Translucent pale sky-tinted glass parapet above roof (ucc-03, ucc-06, ucc-12)
  b.glazing([pt(0, -0.05), pt(len, -0.05)], {
    y0: FOYER_ROOF,
    y1: FOYER_PARAPET,
    bay: 1.55,
    glass: PAL.uccParapetGlass,
    mullion: { width: 0.06, depth: 0.08, surface: PAL.uccBronzeRail },
    collide: false,
  });

  // Iconic row of white diagonal raking struts visible against the parapet glass (ucc-03, ucc-06, ucc-12)
  const strutBay = 2.15;
  const nStruts = Math.max(2, Math.round(len / strutBay));
  const step = len / nStruts;
  for (let k = 0; k < nStruts; k++) {
    const u0 = k * step + 0.15;
    const u1 = (k + 0.82) * step;
    const pLow = pt(u0, 0.04);
    const pHigh = pt(u1, 0.04);
    const pVert = pt(u1, 0.04);
    // Diagonal raking bar + vertical post forming the crisp triangular row
    roundStrut(b, [pLow[0], FOYER_ROOF + 0.12, pLow[1]], [pHigh[0], FOYER_PARAPET - 0.12, pHigh[1]], 0.075, PAL.ystWhite, 6, 'mid');
    roundStrut(b, [pVert[0], FOYER_ROOF + 0.12, pVert[1]], [pVert[0], FOYER_PARAPET - 0.12, pVert[1]], 0.06, PAL.ystWhite, 6, 'mid');
  }

  // Six pale-bronze horizontal round rails outside the glass (pairs at L2 & L3, roof soffit, top cap)
  const railYs = [
    DATUM + 3.55,
    DATUM + 4.35,
    DATUM + 7.75,
    DATUM + 8.55,
    FOYER_ROOF,
    FOYER_PARAPET - 0.05,
  ];
  for (const ry of railYs) {
    wallBox(b, a, c, 0, len, ry - 0.07, ry + 0.07, 0.1, 0.24, PAL.uccBronzeRail, 'mid');
  }

  // Subtle exterior rhythm of interior pale-green cylindrical columns visible through foyer glass
  const colStep = 6.2;
  const nCols = Math.max(1, Math.floor(len / colStep));
  for (let k = 1; k <= nCols; k++) {
    const u = (k - 0.5) * (len / nCols);
    const cp = pt(u, 0.02);
    if (hasEntrance && u > len * 0.26 && u < len * 0.74) continue;
    // Slim pale column hint just proud of dark glass reflections so columns read like ucc-03
    wallBox(b, a, c, u - 0.28, u + 0.28, DATUM + 0.15, FOYER_ROOF - 0.1, -0.02, 0.04, PAL.uccCol, 'near');
    // Interior structural column behind glass
    const ic = pt(u, -1.8);
    b.column(ic[0], ic[1], 0.48, DATUM, FOYER_ROOF - 0.2, PAL.uccCol, 'near');
    void cp;
  }
}

function buildTravertineEdge(b: Builder, a: P2, c: P2, low: number, top: number, isWestBlock: boolean) {
  const len = dist2(a, c);
  wallBox(b, a, c, 0, len, low, top, -0.35, 0.35, PAL.travertine, 'always', true);
  // Subtle horizontal stone course bands
  for (let y = DATUM + 1.2; y < top - 0.8; y += 2.2) {
    wallBox(b, a, c, 0.1, len - 0.1, y, y + 0.06, 0.32, 0.38, PAL.travertineDark, 'near');
  }
  // Signature full-height narrow recessed vertical groove & inverted-L grooves (ucc-03)
  if (isWestBlock && len > 8) {
    wallBox(b, a, c, len * 0.34, len * 0.34 + 0.18, DATUM + 1.5, top - 2.2, 0.32, 0.4, PAL.travertineDark, 'near');
    wallBox(b, a, c, len * 0.68, len * 0.68 + 0.18, DATUM + 1.5, top - 2.2, 0.32, 0.4, PAL.travertineDark, 'near');
  }
  // Crisp parapet coping
  wallBox(b, a, c, -0.05, len + 0.05, top - 0.15, top + 0.1, -0.4, 0.42, PAL.travertineDark, 'mid');
}

function buildSecondaryGlazedBay(b: Builder, a: P2, c: P2, low: number, top: number) {
  const len = dist2(a, c);
  const t: P2 = [(c[0] - a[0]) / len, (c[1] - a[1]) / len];
  const n = edgeNormal(a, c);
  const pt = (u: number, o: number): P2 => [a[0] + t[0] * u + n[0] * o, a[1] + t[1] * u + n[1] * o];

  wallBox(b, a, c, 0, len, low, DATUM + 0.15, -0.35, 0.12, PAL.granite, 'always');
  b.glazing([pt(0, 0.02), pt(len, 0.02)], {
    y0: DATUM + 0.15,
    y1: top,
    bay: 1.6,
    glass: PAL.uccGlass,
    mullion: { width: 0.07, depth: 0.1, surface: PAL.uccBronzeRail },
    collide: true,
  });
  // Close horizontal bronze rails across the 3-storey bay (ucc-11)
  for (let y = DATUM + 1.8; y < top; y += 1.85) {
    wallBox(b, a, c, 0, len, y - 0.06, y + 0.06, 0.08, 0.2, PAL.uccBronzeRail, 'mid');
  }
  wallBox(b, a, c, 0, len, top - 0.15, top + 0.15, -0.3, 0.22, PAL.uccBronzeRail, 'mid');
}

function buildWestWhiteWall(b: Builder, a: P2, c: P2, low: number, top: number) {
  const len = dist2(a, c);
  wallBox(b, a, c, 0, len, low, top, -0.35, 0.15, PAL.uccWestWall, 'always', true);
  // Row of small square windows along upper half (ucc-07)
  const nWin = Math.max(3, Math.floor(len / 4.2));
  const step = len / (nWin + 1);
  for (let k = 1; k <= nWin; k++) {
    const u = k * step;
    wallBox(b, a, c, u - 0.45, u + 0.45, DATUM + 6.2, DATUM + 7.2, 0.12, 0.22, PAL.mpshWindow, 'mid');
    if (k % 2 === 1) {
      wallBox(b, a, c, u - 0.45, u + 0.45, DATUM + 2.8, DATUM + 3.8, 0.12, 0.22, PAL.mpshWindow, 'mid');
    }
  }
}

function buildMuseumEdge(
  b: Builder,
  a: P2,
  c: P2,
  low: number,
  isSouthWall: boolean,
  hasSouthSign: boolean,
  hasEastSign: boolean,
) {
  const len = dist2(a, c);
  // Lower brown stone slab plinth running down into the sloping lawn (museum-01, ucc-11)
  wallBox(b, a, c, 0, len, low, MUSEUM_STONE_TOP, -0.35, 0.22, PAL.museumStone, 'always', true);
  // Horizontal stone course joints (about 1.05 m per course)
  for (let y = low + 1.2; y < MUSEUM_STONE_TOP - 0.3; y += 1.05) {
    wallBox(b, a, c, 0, len, y, y + 0.06, 0.2, 0.27, PAL.museumStoneDark, 'near');
  }
  // Subtle mixed-tone brown stone blocks along the south wall
  if (isSouthWall && len > 12) {
    for (let u = 2; u < len - 3; u += 6.4) {
      wallBox(b, a, c, u, u + 2.8, MUSEUM_STONE_TOP - 2.1, MUSEUM_STONE_TOP - 1.05, 0.19, 0.26, PAL.museumStoneDark, 'near');
      wallBox(b, a, c, u + 3.2, u + 5.6, MUSEUM_STONE_TOP - 4.2, MUSEUM_STONE_TOP - 3.15, 0.19, 0.26, PAL.museumStoneDark, 'near');
    }
  }

  // Upper crisp off-white rendered museum wall
  wallBox(b, a, c, 0, len, MUSEUM_STONE_TOP, MUSEUM_TOP, -0.35, 0.24, PAL.museumRender, 'always', true);
  // Crisp cornice lip
  wallBox(b, a, c, 0, len, MUSEUM_TOP - 0.18, MUSEUM_TOP + 0.08, -0.35, 0.3, PAL.uccConcrete, 'mid');

  // Characteristic vertical groove groups (1, then 3 close together, then 1) on the white render (ucc-11, museum-01)
  if (len > 14) {
    const groupW = 12.0;
    const nGroups = Math.max(1, Math.floor((len - 4) / groupW));
    const startU = (len - nGroups * groupW) / 2;
    for (let g = 0; g < nGroups; g++) {
      const baseU = startU + g * groupW;
      const slots = [0.8, 4.2, 5.4, 6.6, 10.0];
      for (const du of slots) {
        if (baseU + du + 0.3 < len - 0.5) {
          wallBox(
            b,
            a,
            c,
            baseU + du,
            baseU + du + 0.22,
            MUSEUM_STONE_TOP + 2.6,
            MUSEUM_TOP - 2.0,
            0.22,
            0.32,
            PAL.uccConcrete,
            'mid',
          );
        }
      }
    }
  }

  // Raised dark grey "NUS MUSEUM" lettering on the south bending wall just above the stone (museum-01)
  if (hasSouthSign) {
    wallText(b, a, c, 'NUS MUSEUM', {
      fromLeft: Math.max(4, len - 22.0),
      y: MUSEUM_STONE_TOP + 0.95,
      height: 1.05,
      out: 0.28,
      depth: 0.12,
      surface: PAL.museumSign,
      font: 'helvetiker_bold',
      spacing: 1.06,
      reach: 'far',
    });
  }

  // Second "NUS MUSEUM" sign high on the east wall facing LKCNHM (lkcnhm-04 far right)
  if (hasEastSign) {
    wallText(b, a, c, 'NUS MUSEUM', {
      fromLeft: Math.max(1.5, (len - 9.5) / 2),
      y: MUSEUM_TOP - 2.8,
      height: 0.9,
      out: 0.28,
      depth: 0.12,
      surface: PAL.museumSign,
      font: 'helvetiker_bold',
      spacing: 1.04,
      reach: 'far',
    });
  }
}

function buildCourtyardGlazedLink(b: Builder, a: P2, c: P2, low: number, top: number) {
  const len = dist2(a, c);
  wallBox(b, a, c, 0, len, low, DATUM + 0.1, -0.35, 0.05, PAL.granite, 'mid');
  b.glazing([a, c], {
    y0: DATUM + 0.1,
    y1: top,
    bay: 2.0,
    glass: PAL.uccGlass,
    mullion: { width: 0.07, depth: 0.09, surface: PAL.uccBronzeRail },
    transoms: [DATUM + 3.4, DATUM + 6.6, DATUM + 9.8],
    collide: true,
  });
}

function buildConcreteWall(b: Builder, a: P2, c: P2, low: number, top: number) {
  const len = dist2(a, c);
  wallBox(b, a, c, 0, len, low, top, -0.35, 0.12, PAL.uccConcrete, 'always', true);
  // Sparse small square windows on lower rear/courtyard walls (ucc-08)
  if (len > 10) {
    const nWin = Math.min(6, Math.floor(len / 5.5));
    const step = len / (nWin + 1);
    for (let k = 1; k <= nWin; k++) {
      const u = k * step;
      wallBox(b, a, c, u - 0.35, u + 0.35, DATUM + 2.2, DATUM + 3.0, 0.1, 0.18, PAL.mpshWindow, 'near');
      wallBox(b, a, c, u - 0.35, u + 0.35, DATUM + 5.6, DATUM + 6.4, 0.1, 0.18, PAL.mpshWindow, 'near');
    }
  }
}

function buildTheatreVolumes(b: Builder) {
  // Primary pale concrete UCC Hall volume rising sharply behind the west-central foyer (ucc-03, ucc-07)
  const hallRing = clean([
    [-541, -567],
    [-503, -552],
    [-491, -579],
    [-527, -606],
    [-549, -595],
  ]);
  b.prism(hallRing, FOYER_ROOF - 0.4, HALL_TOP, PAL.uccConcrete, {
    top: PAL.roofDeck,
    reach: 'always',
    collide: true,
  });
  // Slight stepped parapet & dark vertical louvre vent slot visible in ucc-03
  b.prism(offset(hallRing, -0.2), HALL_TOP, HALL_TOP + 0.55, PAL.uccWestWall, {
    top: PAL.roofDeck,
    reach: 'far',
    collide: false,
  });
  // Louvre slot facing south-east toward foyer corner (ucc-03)
  wallBox(b, [-541, -567], [-503, -552], 3.0, 4.4, FOYER_ROOF + 3.2, HALL_TOP - 1.2, 0.05, 0.25, PAL.ribWall, 'mid');

  // Secondary pale concrete Theatre volume behind the eastern foyer / museum junction (ucc-03, ucc-08)
  const theatreRing = clean([
    [-488, -550],
    [-432, -536],
    [-424, -566],
    [-456, -594],
    [-484, -582],
  ]);
  b.prism(theatreRing, FOYER_ROOF - 0.4, THEATRE_TOP, PAL.uccConcrete, {
    top: PAL.roofDeck,
    reach: 'always',
    collide: true,
  });
  b.prism(offset(theatreRing, -0.2), THEATRE_TOP, THEATRE_TOP + 0.45, PAL.uccWestWall, {
    top: PAL.roofDeck,
    reach: 'far',
    collide: false,
  });
}

function buildPorteCochere(b: Builder, pcRing: Ring) {
  // Surveyed footprint w314372011: roughly 15 m wide x 18 m deep projecting south from foyer
  const beamY0 = DATUM + 4.55;
  const beamY1 = DATUM + 5.35;

  // Thick horizontal cream fascia frame around the porte-cochère perimeter (ucc-01)
  const innerHole = offset(pcRing, -1.6);
  b.prism(pcRing, beamY0, beamY1, PAL.uccCream, {
    holes: innerHole.length >= 3 ? [innerHole] : [],
    bottom: PAL.uccCream,
    reach: 'always',
    collide: false,
  });

  // Six stout cream cylindrical columns carrying the fascia (ucc-01)
  const colPts: P2[] = [
    [-518.6, -526.2],
    [-512.8, -524.0],
    [-507.2, -522.0],
    [-514.8, -535.6],
    [-509.5, -533.6],
    [-504.2, -531.6],
  ];
  for (const [cx, cz] of colPts) {
    b.column(cx, cz, 0.42, DATUM - 0.6, beamY0 + 0.05, PAL.uccCream, 'mid');
  }

  // Shallow arched curved glazed barrel vault centered directly over the porte-cochère OBB (-510.3, -531.7) (ucc-01)
  const pcCenter: P2 = [-510.3, -531.7];
  const ux = 0.941; // along drive (WSW -> ENE)
  const uz = 0.338;
  const vx = -uz; // perpendicular (across drive depth)
  const vz = ux;
  const halfLen = 7.0;
  const halfSpan = 6.8;
  const segs = 10;
  const rise = 1.45;
  const arcPt = (u: number, f: number): P3 => {
    const ang = lerp(-0.55, 0.55, f);
    const s = (f - 0.5) * (halfSpan * 2);
    const y = beamY1 + rise * Math.cos(ang * (Math.PI / 1.1));
    return [pcCenter[0] + ux * u + vx * s, y, pcCenter[1] + uz * u + vz * s];
  };
  for (let i = 0; i < segs; i++) {
    const f0 = i / segs;
    const f1 = (i + 1) / segs;
    const p00 = arcPt(-halfLen, f0);
    const p10 = arcPt(halfLen, f0);
    const p11 = arcPt(halfLen, f1);
    const p01 = arcPt(-halfLen, f1);
    polyFace(b, [p00, p10, p11, p01], PAL.uccCanopyGlass, [0, 1, 0], 'mid');
    polyFace(b, [p01, p11, p10, p00], PAL.uccCanopyGlass, [0, -1, 0], 'mid');
  }
  // Curved structural ribs along the barrel vault
  for (let r = 0; r <= 4; r++) {
    const u = lerp(-halfLen + 0.3, halfLen - 0.3, r / 4);
    for (let i = 0; i < segs; i++) {
      roundStrut(b, arcPt(u, i / segs), arcPt(u, (i + 1) / segs), 0.08, PAL.uccCream, 5, 'near');
    }
  }
}

function buildFoyerInterior(b: Builder) {
  // Walkable double-height foyer lobby directly behind the open porte-cochère doors (ucc-09, ucc-10)
  const lobbyRing = clean([
    [-518, -544],
    [-498, -537],
    [-493, -550],
    [-513, -557],
  ]);
  b.prism(lobbyRing, DATUM - 0.4, DATUM + 0.02, PAL.foyerFloor, { reach: 'near', collide: true, occlude: false });
  // White L2 balcony slab along the back of the lobby
  const balcRing = clean([
    [-515, -551],
    [-496, -544],
    [-493, -550],
    [-513, -557],
  ]);
  b.prism(balcRing, DATUM + 3.9, DATUM + 4.35, PAL.ystWhite, { bottom: PAL.ystWhite, reach: 'near', collide: true, occlude: false });
  b.railing(
    [
      [-515, -551],
      [-496, -544],
    ],
    DATUM + 4.35,
    1.05,
    PAL.uccBronzeRail,
    PAL.uccParapetGlass,
  );
  // Grey-carpeted foyer stair rising to L2 balcony (ucc-09)
  b.stairs([-503.5, -546.5], [-509.5, -549.5], 2.4, DATUM + 0.02, DATUM + 4.35, PAL.foyerCarpet);
}

function buildForecourt(b: Builder, site: { ground(x: number, z: number): number }) {
  // 1. 2023 brown panelled wedge sign "UNIVERSITY / CULTURAL / CENTRE" along the south-west lawn edge (ucc-12)
  // Oriented facing south-southeast toward Kent Ridge Crescent; high left end (west), sloping down right (east)
  const sL: P2 = [-533.0, -523.8];
  const sR: P2 = [-522.8, -519.8];
  const sLen = dist2(sL, sR);
  const st: P2 = [(sR[0] - sL[0]) / sLen, (sR[1] - sL[1]) / sLen];
  const sn: P2 = [-st[1], st[0]]; // ensure normal faces south (+z)
  const outN: P2 = sn[1] > 0 ? sn : [-sn[0], -sn[1]];
  const sBase = Math.min(site.ground(sL[0], sL[1]), site.ground(sR[0], sR[1])) - 1.4;
  const sTopL = site.ground(sL[0], sL[1]) + 3.45;
  const sTopR = site.ground(sR[0], sR[1]) + 1.95;

  const sPt = (f: number, o: number): P2 => [
    lerp(sL[0], sR[0], f) + outN[0] * o,
    lerp(sL[1], sR[1], f) + outN[1] * o,
  ];
  const sTopAt = (f: number) => lerp(sTopL, sTopR, f);

  // Left solid wedge portion (f = 0..0.64) + right beam above cutout (f = 0.64..0.90) + right leg (0.90..1.0)
  const cutY = site.ground(sR[0], sR[1]) + 1.05;
  const drawWedgeSection = (f0: number, f1: number, yBot: number) => {
    const a0 = sPt(f0, -0.18),
      b0 = sPt(f1, -0.18),
      b1 = sPt(f1, 0.18),
      a1 = sPt(f0, 0.18);
    const y0 = sTopAt(f0),
      y1 = sTopAt(f1);
    // Front face
    polyFace(b, [[a1[0], yBot, a1[1]], [b1[0], yBot, b1[1]], [b1[0], y1, b1[1]], [a1[0], y0, a1[1]]], PAL.uccSignBrown, [outN[0], 0, outN[1]], 'mid');
    // Back face
    polyFace(b, [[b0[0], yBot, b0[1]], [a0[0], yBot, a0[1]], [a0[0], y0, a0[1]], [b0[0], y1, b0[1]]], PAL.uccSignBrown, [-outN[0], 0, -outN[1]], 'mid');
    // Sloping top
    polyFace(b, [[a1[0], y0, a1[1]], [b1[0], y1, b1[1]], [b0[0], y1, b0[1]], [a0[0], y0, a0[1]]], PAL.uccSignBrown, [0, 1, 0], 'mid');
    // Ends
    polyFace(b, [[a0[0], yBot, a0[1]], [a1[0], yBot, a1[1]], [a1[0], y0, a1[1]], [a0[0], y0, a0[1]]], PAL.uccSignBrown, [-st[0], 0, -st[1]], 'mid');
    polyFace(b, [[b1[0], yBot, b1[1]], [b0[0], yBot, b0[1]], [b0[0], y1, b0[1]], [b1[0], y1, b1[1]]], PAL.uccSignBrown, [st[0], 0, st[1]], 'mid');
  };
  drawWedgeSection(0, 0.66, sBase);
  drawWedgeSection(0.66, 0.92, cutY);
  drawWedgeSection(0.92, 1.0, sBase);

  // Raised pale metal 3-line text "UNIVERSITY / CULTURAL / CENTRE" on the front face (ucc-12)
  const textStart = sPt(0.08, 0.21);
  const textY0 = site.ground(sL[0], sL[1]) + 0.92;
  const lines = ['CENTRE', 'CULTURAL', 'UNIVERSITY'];
  for (let li = 0; li < lines.length; li++) {
    b.text(lines[li], {
      at: [textStart[0], textY0 + li * 0.52, textStart[1]],
      along: st,
      height: 0.36,
      depth: 0.05,
      surface: PAL.uccSignLetter,
      font: 'helvetiker_bold',
      spacing: 1.05,
      reach: 'mid',
    });
  }

  // 2. Three gold-bronze Ng Eng Teng bird-woman sculptures on 2 m grey granite pedestals on the south lawn (ucc-03..05)
  const sculptures: [number, number, number][] = [
    [-531.5, -547.5, 0.6],
    [-522.0, -540.5, 0.45],
    [-511.5, -536.0, 0.35],
  ];
  for (const [sx, sz, yaw] of sculptures) {
    const gy = site.ground(sx, sz);
    b.column(sx, sz, 0.24, gy - 0.3, gy + 1.95, PAL.granite, 'near');
    // Sculpted stylized gold bird-woman body + raised conical head
    b.box([sx, gy + 1.95, sz], [1.25, 0.62, 0.48], PAL.goldBronze, { yaw, reach: 'near' });
    b.box([sx + Math.cos(yaw) * 0.42, gy + 2.52, sz + Math.sin(yaw) * 0.42], [0.55, 0.55, 0.42], PAL.goldBronze, {
      yaw: yaw + 0.25,
      reach: 'near',
    });
  }

  // 3. Red-brick footpath along the outer road edge of the front lawn (ucc-02, ucc-06)
  const pathPts = resample(
    [
      [-555, -540],
      [-542, -533],
      [-529, -526],
      [-516, -522],
    ],
    4,
  );
  for (let i = 0; i < pathPts.length - 1; i++) {
    const p0 = pathPts[i];
    const p1 = pathPts[i + 1];
    const pn = edgeNormal(p0, p1);
    const w = 1.6;
    const seg = clean([
      p0,
      p1,
      [p1[0] + pn[0] * w, p1[1] + pn[1] * w],
      [p0[0] + pn[0] * w, p0[1] + pn[1] * w],
    ]);
    const y = Math.max(site.ground(p0[0], p0[1]), site.ground(p1[0], p1[1])) + 0.05;
    b.prism(seg, y - 0.4, y, PAL.brickPath, { reach: 'near', collide: false, occlude: false });
  }

  // 4. Two Kent Ridge Heritage Trail boards in front of the NUS Museum brown stone wall (museum-01)
  for (const [bx, bz] of [
    [-419.5, -515.5],
    [-416.8, -514.5],
  ] as P2[]) {
    const gy = site.ground(bx, bz);
    b.column(bx - 0.4, bz, 0.05, gy - 0.2, gy + 1.5, PAL.museumStoneDark, 'near');
    b.column(bx + 0.4, bz, 0.05, gy - 0.2, gy + 1.5, PAL.museumStoneDark, 'near');
    b.box([bx, gy + 0.95, bz], [1.15, 0.9, 0.08], PAL.signDark, { yaw: -0.34, reach: 'near' });
    b.box([bx, gy + 1.0, bz + 0.05], [1.0, 0.72, 0.05], PAL.museumRender, { yaw: -0.34, reach: 'near' });
  }

  // 5. Planting: Bismarck palms at the west travertine block + tall royal palms along the foyer curve (ucc-03, ucc-06)
  b.planting(
    clean([
      [-549, -562],
      [-537, -558],
      [-539, -553],
      [-551, -557],
    ]),
    { size: 1.4, density: 1.3 },
  );
  for (const [px, pz, r] of [
    [-546, -559, 2.2],
    [-541, -557, 2.3],
    [-520, -540, 3.0],
    [-515, -538, 3.2],
    [-503, -534, 3.2],
    [-494, -532, 3.0],
  ] as const) {
    b.tree({ x: px, z: pz, radius: r, species: 'palm' });
  }
  void circleRing;
  void slopedSlab;
}
