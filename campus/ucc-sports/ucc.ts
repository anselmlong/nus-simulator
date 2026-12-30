import { clean, defineBuilding, dist2, edgeNormal, offset, surf, type Builder, type P2 } from '../../bake/builder.ts';
import { PAL, groundRange, wallBox, wallText } from './kit.ts';
import { Plane } from '../parts.ts';
import { DATUM, FOYER_ROOF, buildFoyer, buildLawn, buildShell, foyerBack } from './ucc-front.ts';

/**
 * University Cultural Centre (UCC, w54583930), its porte-cochère (w314372011),
 * and the integrated NUS Museum eastern wing.
 *
 * Main foyer datum is 16.25 m (matching the drop-off drive & porte-cochère ground).
 * Eastward along the NUS Museum wall, ground slopes down from ~16 m to ~9.6 m,
 * exposing the multi-course warm brown stone plinth below the horizontal white render band.
 */
const MUSEUM_STONE_TOP = 17.9; // stone-to-render line at the west end; it steps up to the east (ucc-museum 12)
const MUSEUM_TOP = 26.6; // 9 m above the drive, read off ucc-museum 02 from 20 m away
const LOW_TOP = 23.2; // the single-storey white wall between the glazed bay and the museum (ucc-museum 02)
const HALL_TOP = 39.2; // main concert hall concrete flytower/volume above foyer
const THEATRE_TOP = 36.4; // secondary theatre volume behind foyer

export default defineBuilding({
  id: 'ucc-sports-ucc',
  replaces: ['w54583930', 'w314372011'],
  sources: [
    'realism refs ucc-museum/15, 03 (KartaView, 9 March 2023): the white shell over the drive with its brown ribbed fascia, thin dark posts, bollards, brown entrance box and arched wall. It replaced the glazed vault of 2006 (ucc-01)',
    'realism refs ucc-museum/01, 02, 05, 08, 14: foyer seen through its glass, white blades behind the glass parapet, I WAS HERE letters, silver palms, rain trees, the low wall with four slots between the glazed bay and the museum',
    'dossiers/ucc-sports/ucc-02..13.jpg: curved glazed foyer, 6 horizontal bronze rails, pink-beige travertine blocks, concrete theatre volumes, 2023 brown wedge sign, Ng Eng Teng bronze sculptures, interior balconies and stair',
    'dossiers/ucc-sports/museum-01.jpg, ucc-11.jpg, lkcnhm-04.jpg: NUS Museum brown stone lower wall, white render upper wall with (1,3,1) vertical grooves, raised dark NUS MUSEUM signs on south and east walls, adjacent 3-storey glazed bay, heritage trail boards',
    'OSM w54583930 (UCC + NUS Museum) and w314372011 (porte-cochère) surveyed footprints',
  ],
  guesses: [
    'heights of the concert hall (39.2 m) and theatre (36.4 m) volumes',
    'north side repeats plain pale concrete with sparse small square windows',
    'place of the wedge sign, within three metres',
    'the white shell is 21.6 m along the drive and 8.7 m high: solved from one 2023 photo whose own position is only good to a few metres; its east face and south side repeat what the west face shows',
    'foyer: 9 m deep with a dark back wall; stair and balcony places read through the glass',
    'the museum stone line steps up 0.35 m at a time towards the east',
  ],
  grades: [
    // Level the drop-off court and foyer forecourt lawn gently around DATUM
    {
      ring: clean([
        [-552, -566],
        [-544, -536],
        [-502, -518],
        [-476, -528],
        [-484, -546],
        [-507, -554],
        [-531, -570],
        [-538, -566],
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
    const g = groundRange(site, ring);
    const low = g.min - 2.0;

    // 1. Mass: foyer and theatres on the west, the lower museum on the east, and between them a single-storey piece
    //    that lets the sky through behind the glazed bay (ucc-museum 02, 11).
    const from = ring.findIndex((p) => Math.hypot(p[0] + 473.87, p[1] + 536.42) < 1),
      till = ring.findIndex((p) => Math.hypot(p[0] + 456.17, p[1] + 609.99) < 1),
      walk = (i: number, j: number) => {
        const o: P2[] = [];
        for (let k = i; ; k = (k + 1) % ring.length) {
          o.push(ring[k]);
          if (k === j) return o;
        }
      };
    // The foyer is left out of the solid: its front points give way to the back wall of the room.
    const solid = walk(from, till).filter((p) => !(p[1] > -562 && p[0] < -490 && p[0] > -530)),
      first = solid.findIndex((p) => Math.hypot(p[0] + 483.72, p[1] + 534.91) < 1) + 1;
    solid.splice(first, 0, ...foyerBack);
    const west = clean([...solid, [-451, -560], [-463, -560], [-466, -545], BAY_END]),
      east = clean([...walk((till + 1) % ring.length, (from + ring.length - 1) % ring.length), [-455, -550], [-451, -560], ring[till]]),
      notch = clean([BAY_END, [-462.41, -533.46], [-455, -550], [-451, -560], [-463, -560], [-466, -545]]);
    b.prism(offset(west, -0.35), low, DATUM, PAL.uccConcrete, { top: false, collide: false });
    b.prism(offset(west, -0.35), DATUM, FOYER_ROOF - 0.15, PAL.uccConcrete, { top: PAL.roofDeck, collide: false });
    b.prism(offset(east, -0.35), low, MUSEUM_TOP - 0.6, PAL.uccConcrete, { top: PAL.roofDeck, collide: false });
    b.prism(offset(notch, -0.2), low, LOW_TOP - 0.3, PAL.uccConcrete, { top: PAL.roofDeck, collide: false });
    b.floor(west, FOYER_ROOF);
    b.floor(east, MUSEUM_TOP);
    b.floor(notch, LOW_TOP);

    // Walk every edge of the 33-point surveyed ring and dress each elevation authentically
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const a = ring[i];
      const c = ring[(i + 1) % n];
      const len = dist2(a, c);
      if (len < 0.3) continue;
      if (!(mxz(a, c)[1] > -562 && edgeNormal(a, c)[1] > 0.55 && mxz(a, c)[0] > -538 && mxz(a, c)[0] < -482)) b.barrier([a, c], low, FOYER_ROOF);
      const mx = (a[0] + c[0]) / 2;
      const mz = (a[1] + c[1]) / 2;
      const en = edgeNormal(a, c);

      // Zone A: the foyer glass has its own line (ucc-front.ts)
      if (en[1] > 0.55 && mx > -538 && mx < -482 && mz > -562) continue;

      // Zone B: West pink-beige travertine stone block (v28..v29, x around -543, z around -562)
      if (mx < -536 && mz > -570 && en[1] > 0.5) {
        buildTravertineEdge(b, a, c, low, FOYER_ROOF + 1.6, true);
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
        if (mx < -473) buildTravertineEdge(b, a, c, low, FOYER_ROOF + 1.6, false);
        else buildEastBay(b, c, a, low, FOYER_ROOF + 2.4);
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

    // 3. The see-through foyer, and the white shell of 2018 to 2023 over the drive
    buildFoyer(b, low);
    buildShell(b, site);

    // 5. Elevated 1-storey white covered overpass bridge over Conservatory Drive linking UCC/Museum to LKCNHM & YST (yst-05.jpg, lkcnhm-16.jpg)
    buildConservatoryOverpass(b, site);

    // 6. Lawn, sculpture, letters, wedge sign and planting; heritage boards at the museum wall
    buildLawn(b, site);
    for (const [bx, bz] of [
      [-419.5, -515.5],
      [-416.8, -514.5],
    ] as P2[])
      heritageBoard(b, bx, bz, site.ground(bx, bz));
  },
});

const mxz = (a: P2, c: P2): P2 => [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
/** Where the glazed bay east of the foyer turns its corner. */
const BAY_END: P2 = [-468.3, -534.98];

function heritageBoard(b: Builder, x: number, z: number, g: number) {
  const w = new Plane([x - 0.62, z - 0.22], [x + 0.62, z + 0.22]);
  for (const u of [0.14, 1.12]) {
    const p = w.xz(u, 0);
    b.column(p[0], p[1], 0.055, g - 0.2, g + 1.75, PAL.boardPost, 'near');
  }
  w.bar(b, 0, w.len, g + 0.85, g + 1.7, 0.02, 0.1, PAL.signDark, 'near');
  w.rect(b, 0.08, w.len - 0.08, g + 0.93, g + 1.52, 0.115, PAL.museumRender, 'near');
  b.text('KENT RIDGE HERITAGE TRAIL', { at: w.p(0.1, g + 1.58, 0.1), along: w.t, height: 0.055, depth: 0.008, surface: PAL.signWhite, font: 'helvetiker_bold', reach: 'near' });
}

function buildConservatoryOverpass(b: Builder, site: { ground(x: number, z: number): number }) {
  // Elevated white covered linkway spanning cleanly above Conservatory Drive north of YST's loggia (yst-05.jpg center-left)
  const deckY = 11.4;
  const roofY = 13.4;
  const deckRing = clean([
    [-365.5, -596.5],
    [-345.0, -590.5],
    [-347.2, -583.8],
    [-367.5, -589.8],
  ]);
  b.prism(deckRing, deckY - 0.55, deckY + 0.1, PAL.canopyWhite, {
    bottom: PAL.canopyWhite,
    reach: 'always',
    collide: true,
  });
  b.prism(deckRing, roofY - 0.35, roofY + 0.15, PAL.canopyWhite, {
    bottom: PAL.canopyWhite,
    reach: 'always',
    collide: false,
  });
  // Four chunky grey columns clear of the Conservatory Drive carriageway
  for (const [cx, cz] of [
    [-364.5, -594.5],
    [-366.0, -589.5],
    [-346.5, -589.5],
    [-348.0, -585.0],
  ] as P2[]) {
    const gy = site.ground(cx, cz);
    b.column(cx, cz, 0.36, gy - 0.5, deckY - 0.5, PAL.ribWall, 'mid');
  }
}

const TRAVERTINE = ['#C6A797', '#BD9C8C', '#CDB0A0', '#B99684'].map((h) => surf('render', h));
function buildTravertineEdge(b: Builder, a: P2, c: P2, low: number, top: number, isWestBlock: boolean) {
  const len = dist2(a, c);
  wallBox(b, a, c, 0, len, low, top, -0.35, 0.35, PAL.travertine, 'always', true);
  // Streaky slabs in 0.6 m courses, one stepped full-height recess and thin upside-down L grooves (ucc-museum 05)
  const w = Plane.edge(a, c),
    courses: number[] = [];
  for (let y = DATUM - 0.9; y < top - 0.2; y += 0.62) courses.push(y);
  courses.push(top - 0.12);
  w.slabs(b, 0, len, courses, 1.1, 2.3, 0.365, TRAVERTINE, { gap: 0.008 });
  const groove = (u: number, y0: number, y1: number, back: number) => {
    w.rect(b, u, u + 0.07, y0, y1, 0.38, PAL.travertineDark, 'mid');
    if (back) w.rect(b, u - back, u, y1 - 0.07, y1, 0.38, PAL.travertineDark, 'mid');
  };
  if (isWestBlock) {
    w.bar(b, 0, len * 0.24, low, top + 0.4, 0.3, 0.62, PAL.travertine, 'far');
    w.slabs(b, 0, len * 0.24, courses, 1.1, 2.3, 0.63, TRAVERTINE, { gap: 0.008 });
    groove(len * 0.45, DATUM + 4.4, DATUM + 8.4, 0.5);
    groove(len * 0.72, DATUM + 4.2, DATUM + 8, 0.6);
  } else {
    groove(len * 0.3, DATUM + 4.6, DATUM + 9.4, 0.5);
    groove(len * 0.62, DATUM + 4.2, DATUM + 8.8, 0.6);
  }
  w.bar(b, 0, len, top - 0.12, top + 0.06, -0.4, 0.42, PAL.travertineDark, 'mid');
}

/** The glazed corner east of the stone: close rails below, two tall panes above, and the same glass round its side (ucc-museum 02, 11). */
function buildEastBay(b: Builder, left: P2, vertex: P2, low: number, top: number) {
  const front = new Plane(left, BAY_END),
    side = new Plane(front.xz(front.len, 0.4), front.xz(front.len, -7.4));
  for (const w of [new Plane(front.xz(0, 0.4), front.xz(front.len, 0.4)), side]) {
    w.rect(b, 0, w.len, low, DATUM + 0.1, 0, PAL.granite);
    w.rect(b, 0, w.len, DATUM + 0.1, top, 0, PAL.uccBayGlass);
    b.barrier([w.xz(0), w.xz(w.len)], low, top);
    const n = Math.round(w.len / 1.8);
    for (let i = 0; i <= n; i++) w.bar(b, (i * w.len) / n - 0.035, (i * w.len) / n + 0.035, DATUM + 0.1, top, 0, 0.07, PAL.uccMullion, 'mid');
    for (const y of [1.2, 2.6, 4.2, 5.5, 7, 8.3, 9.7, top - DATUM - 0.1]) w.bar(b, 0, w.len, DATUM + y - 0.09, DATUM + y + 0.09, 0.05, 0.24, PAL.uccBronzeRail, 'far');
  }
  b.prism(clean([front.xz(0, 0.3), front.xz(front.len, 0.3), front.xz(front.len, -7.2), front.xz(0, -7.2)]), top - 0.3, top - 0.05, PAL.uccConcrete, { reach: 'far', collide: false, occlude: false });
  // Single-storey white wall with four tall dark slots, up to the museum.
  const low1 = new Plane(BAY_END, vertex),
    y0 = DATUM + 0.9,
    y1 = DATUM + 4.4,
    slots = [0.8, 2.15, 3.5, 4.75].map((u) => ({ u0: u, u1: u + 0.36, y0, y1 }));
  low1.rect(b, 0, low1.len, low, DATUM + 0.75, 0.12, PAL.museumStone);
  low1.pierced(b, 0, low1.len, DATUM + 0.75, LOW_TOP, 0.12, slots, 0.3, PAL.museumRender);
  for (const h of slots) low1.rect(b, h.u0, h.u1, h.y0, h.y1, -0.17, PAL.mpshWindow);
  low1.bar(b, 0, low1.len, LOW_TOP - 0.08, LOW_TOP + 0.06, -0.3, 0.16, PAL.uccConcrete, 'mid');
  // End of the taller museum wall above it.
  facetSide(b, vertex);
}
function facetSide(b: Builder, vertex: P2) {
  const w = new Plane([-455, -550], vertex);
  w.rect(b, 0, w.len, LOW_TOP - 0.4, MUSEUM_TOP, 0, PAL.museumRender);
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

const MUSEUM_SLABS = ['#8F6F58', '#9A7755', '#8C7A68', '#84695A', '#98724F', '#937463', '#8A6F5C'].map((h) => surf('concrete', h));
function buildMuseumEdge(
  b: Builder,
  a: P2,
  c: P2,
  low: number,
  isSouthWall: boolean,
  hasSouthSign: boolean,
  hasEastSign: boolean,
) {
  const len = dist2(a, c),
    w = Plane.edge(a, c),
    // u runs west to east on the south walls. Panels of 10 to 13 m stand a little forward of each other, and the stone line steps up at each.
    panels = Math.max(1, Math.round(len / 11.5)),
    pw = len / panels;
  wallBox(b, a, c, 0, len, low, MUSEUM_TOP, -0.35, 0.05, PAL.museumRender, 'always', true);
  for (let k = 0; k < panels; k++) {
    const u0 = k * pw,
      u1 = u0 + pw,
      o = 0.2 + 0.14 * (k % 2),
      stone = isSouthWall ? MUSEUM_STONE_TOP + Math.min(1.05, 0.35 * (hasSouthSign ? k : a[0] > -400 ? 3 : 4)) : MUSEUM_STONE_TOP + 1.05,
      courses: number[] = [stone - 0.012];
    for (const h of [1.12, 1.12, 0.14, 1.12, 1.12, 1.12, 1.12, 1.12, 1.12, 1.12]) if (courses[0] > low + 0.5) courses.unshift(courses[0] - h);
    w.bar(b, u0, u1, low, stone, 0, o - 0.015, PAL.museumStoneDark, 'always');
    w.rect(b, u0, u1, low, stone, o - 0.012, PAL.museumStone, 'always');
    w.slabs(b, u0, u1, courses, 0.75, 1.7, o, MUSEUM_SLABS, { gap: 0.011 });
    // Render above: narrow slots cut in, one, then three close together, then one (ucc-museum 02, 11, 12).
    const y0 = stone + 1.7,
      y1 = MUSEUM_TOP - 1.9,
      slots = (pw > 8 ? [0.13, 0.42, 0.53, 0.64, 0.9] : []).map((f, i) => ({ u0: u0 + f * pw, u1: u0 + f * pw + 0.36, y0: i === 0 || i === 4 ? y0 - 0.3 : y0, y1 }));
    w.pierced(b, u0, u1, stone, MUSEUM_TOP, o, slots, 0.2, PAL.museumRender);
    for (const h of slots) w.rect(b, h.u0, h.u1, h.y0, h.y1, o - 0.19, PAL.museumShade, 'far');
    for (const [u, n] of [[u0, -1], [u1, 1]] as const)
      b.face([w.p(u, stone, 0), w.p(u, stone, o), w.p(u, MUSEUM_TOP, o), w.p(u, MUSEUM_TOP, 0)], [w.t[0] * n, 0, w.t[1] * n], PAL.museumRender, 'mid');
    // Joints: one above the slots, one through them.
    for (const y of [MUSEUM_TOP - 1.35, stone + 4.6]) {
      let u = u0;
      for (const h of [...slots, { u0: u1, u1 }]) {
        w.rect(b, u, h.u0, y, y + 0.022, o + 0.012, PAL.museumShade, 'near');
        u = h.u1;
        if (y > y1) u = h.u0;
      }
    }
    w.bar(b, u0, u1, MUSEUM_TOP - 0.03, MUSEUM_TOP + 0.05, -0.35, o + 0.03, PAL.uccConcrete, 'mid');
  }

  // Raised dark grey "NUS MUSEUM" lettering on the south bending wall just above the stone (museum-01)
  if (hasSouthSign) {
    wallText(b, a, c, 'NUS MUSEUM', {
      fromLeft: Math.max(4, len - 22.0),
      y: MUSEUM_STONE_TOP + 1.35,
      height: 1.0,
      out: 0.36,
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
      y: MUSEUM_TOP - 1.7,
      height: 0.9,
      out: 0.36,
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
    [-488, -548],
    [-469, -544.5],
    [-466, -560],
    [-458, -594],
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

