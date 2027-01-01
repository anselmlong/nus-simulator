import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  lerp,
  offset,
  surf,
  type Builder,
  type P2,
  type Ring,
  type Site,
  type Surface,
} from '../../bake/builder.ts';
import { groundRange, outwardEdge, wallBox, wallText } from './kit.ts';

/**
 * Valour House (10 Sports Drive, Singapore 119232) — NUS's first sports-themed student residence,
 * designed by Forum Architects and opened in March 2026.
 *
 * Occupies the butterfly/V-shaped three-part OSM footprint directly north of University Sports Centre:
 *   - w1155144089: South residential wing (~49.2 m x 8.6 m, angled -14.1 deg)
 *   - w1296808423: North residential wing (~50.6 m x 10.0 m, angled +16.4 deg)
 *   - w849990409:  Central lift & sky-lobby core linking both wings at the east vertex
 *
 * 19 storeys total: a 2-storey porous sports/recovery podium (7.4 m) carrying 17 residential storeys
 * (17 x 3.15 m = 53.55 m; parapet ~74.4 m above sea level, ~61 m above courtyard datum).
 */
const S = {
  wall: surf('render', '#EAE8E2'),
  wallShade: surf('render', '#D7D4CC'),
  precast: surf('concrete', '#C8C7C2'),
  plinth: surf('concrete', '#9EA09E'),
  terracotta: surf('paint', '#B64432'),
  terracottaDeep: surf('paint', '#8F3325'),
  timber: surf('timber', '#9E6E44'),
  timberDark: surf('timber', '#7B5332'),
  glass: surf('glass', '#3E606B'),
  glassLobby: surf('glass', '#587E8A'),
  glassBalcony: surf('glass', '#7B9AA2'),
  frame: surf('metal', '#3A3F46'),
  louvre: surf('louvre', '#5B6168'),
  canopy: surf('metal', '#454A52'),
  roof: surf('membrane', '#8E9190'),
  solar: surf('solar', '#263445'),
  courtPave: surf('paver', '#C9C4B8'),
  courtTrim: surf('concrete', '#A9A69E'),
  signBg: surf('metal', '#2A2F36'),
  signGold: surf('sign', '#E5B248'),
  signWhite: surf('sign', '#F2F1EC'),
  planter: surf('concrete', '#848682'),
  foliage: surf('hedge', '#446A37'),
};

const DATUM = 13.4; // Courtyard arrival level between Sports Drive west (~13.3 m) and south (~15.2 m)
const PODIUM_H = 7.4; // 2-storey double-height arrival, sports performance lab & recovery lounge
const PODIUM_TOP = DATUM + PODIUM_H; // 20.8 m
const RES_FLOORS = 17; // Levels 3..19 (19 storeys total)
const FLOOR_H = 3.15;
const TOWER_TOP = PODIUM_TOP + RES_FLOORS * FLOOR_H; // 74.35 m
const PARAPET_TOP = TOWER_TOP + 1.35; // 75.7 m
const CORE_TOP = TOWER_TOP + 4.4; // 78.75 m lift overrun & sky-crown

// Courtyard terrace strictly inside the V between South Wing (z ~ -427..-423) and North Wing (z ~ -452..-443),
// staying well east of Sports Drive West (x ~ -183..-176).
const COURTYARD_RING: Ring = clean([
  [-170.6, -424.2],
  [-142.8, -431.4],
  [-143.2, -441.2],
  [-171.6, -450.2],
]);

// Arrival forecourt paving band (rendered by ground shader, zero collision obstacles)
const ARRIVAL_PAVING: Ring = clean([
  [-175.8, -421.8],
  [-141.5, -430.5],
  [-141.5, -442.5],
  [-176.2, -452.0],
]);

export default defineBuilding({
  id: 'ucc-sports-valour-house',
  replaces: ['w849990409', 'w1155144089', 'w1296808423'],
  sources: [
    'NUS News & Forum Architects (Valour House, 10 Sports Drive, opened March 2026): 19-storey sports-themed student residence (~600 beds, ~16,500 sqm GFA) spanning two interconnected wings directly beside the University Sports Centre near the Kent Ridge roundabout',
    'Forum Architects project notes & architectural descriptions: exposed/precast concrete structural grid with bold terracotta-red facade accents, recessed tropical balconies with warm timber-toned soffits, porous ground-level sports performance lab & recovery lounge',
    'OSM footprints w1155144089 (south wing, 49.2 x 8.6 m), w1296808423 (north wing, 50.6 x 10.0 m), and w849990409 (central lift & lobby core)',
  ],
  guesses: [
    'exact storey height (3.15 m residential, 7.4 m 2-storey podium; ~61 m total above courtyard datum)',
    'exact bay rhythm (3.6 m bays), sky-terrace interval (every 4 residential floors), and terracotta accent strip placement',
    'rooftop mechanical crown, solar PV array layout, entrance drop-off canopy shape, and V-courtyard planter geometry',
  ],
  paving: [ARRIVAL_PAVING],
  clearTrees: [
    clean([
      [-175.0, -412.5],
      [-119.5, -425.0],
      [-119.5, -449.5],
      [-175.0, -463.5],
    ]),
  ],
  build(b, site) {
    const southRing = clean(site.def('w1155144089').poly);
    const northRing = clean(site.def('w1296808423').poly);
    const coreRing = clean(site.def('w849990409').poly);

    // 1. Two 19-storey residential wings
    buildWing(b, site, southRing, 'south');
    buildWing(b, site, northRing, 'north');

    // 2. Central lift, stair & sky-lobby hub linking both wings
    buildCentralCore(b, site, coreRing);

    // 3. Open landscaped V-courtyard, arrival canopy & VALOUR HOUSE signage
    buildArrivalCourtyard(b, site);
  },
});

function buildWing(b: Builder, site: Site, ring: Ring, which: 'south' | 'north') {
  const g = groundRange(site, ring);
  const low = Math.min(g.min, DATUM) - 2.0;

  // Grounded precast concrete podium (Levels 1-2: sports performance lab, recovery lounge & communal spaces)
  const podiumRing = offset(ring, -0.06);
  b.prism(podiumRing, low, PODIUM_TOP, S.precast, {
    top: S.roof,
    reach: 'always',
  });

  // Recessed glazed podium perimeter band + structural colonnade piers along long faces
  const shaftRing = offset(ring, -0.18);
  b.prism(shaftRing, PODIUM_TOP, TOWER_TOP, S.wall, {
    top: S.roof,
    reach: 'always',
  });

  // Perimeter parapet wall around roof deck
  const parapetIn = offset(ring, -0.95);
  b.prism(offset(ring, -0.14), TOWER_TOP, PARAPET_TOP, S.wallShade, {
    holes: [parapetIn],
    top: S.precast,
    reach: 'far',
    collide: false,
  });

  // Rooftop mechanical spine + tropical solar PV array
  const roofInner = offset(ring, -1.6);
  if (roofInner.length >= 3) {
    b.prism(roofInner, TOWER_TOP, TOWER_TOP + 0.14, S.roof, { reach: 'far', collide: false });
    const pvRing = offset(ring, -2.2);
    if (pvRing.length >= 3) {
      b.prism(pvRing, TOWER_TOP + 0.14, TOWER_TOP + 0.55, S.solar, {
        top: S.solar,
        reach: 'far',
        collide: false,
      });
    }
  }

  // Detail every exterior face of the wing
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const c = ring[(i + 1) % n];
    const L = dist2(a, c);
    if (L < 3.5) continue;

    // Skip interior seam edges tucked right into the central core (east-inner corner)
    const mx = (a[0] + c[0]) * 0.5;
    const en = edgeNormal(a, c);
    const isCoreSeam =
      mx > -142.0 &&
      mx < -126.0 &&
      ((which === 'south' && en[1] < -0.5) || (which === 'north' && en[1] > 0.5));
    if (isCoreSeam) continue;

    const isEndGable = L < 12.5;
    if (isEndGable) {
      buildWingEndFace(b, a, c, L, mx < -150, which);
    } else {
      const facesCourtyard = (which === 'south' && en[1] < -0.4) || (which === 'north' && en[1] > 0.4);
      buildWingLongFace(b, a, c, L, facesCourtyard);
    }
  }
}

function buildWingLongFace(b: Builder, a: P2, c: P2, L: number, facesCourtyard: boolean) {
  // --- Podium (Levels 1-2): tall glazed sports & communal frontage with deep precast piers ---
  wallBox(b, a, c, 0.35, L - 0.35, DATUM + 0.4, PODIUM_TOP - 0.65, -0.04, 0.08, S.glassLobby, 'far');
  // Deep podium cornice overhang with warm timber soffit
  wallBox(b, a, c, -0.05, L + 0.05, PODIUM_TOP - 0.62, PODIUM_TOP + 0.12, -0.1, 0.72, S.precast, 'always');
  wallBox(b, a, c, 0.0, L, PODIUM_TOP - 0.68, PODIUM_TOP - 0.56, 0.08, 0.68, S.timber, 'mid');
  // Mid-height podium transom bar
  wallBox(b, a, c, 0.35, L - 0.35, DATUM + 3.65, DATUM + 3.92, 0.04, 0.18, S.frame, 'mid');

  const podiumCols = Math.max(2, Math.round(L / 6.0));
  for (let k = 0; k <= podiumCols; k++) {
    const u = (k / podiumCols) * L;
    wallBox(
      b,
      a,
      c,
      Math.max(0, u - 0.3),
      Math.min(L, u + 0.3),
      DATUM - 1.5,
      PODIUM_TOP - 0.6,
      -0.06,
      0.52,
      S.precast,
      'far',
    );
  }

  // --- Residential Tower Shaft (17 storeys: Levels 3..19) ---
  // Continuous recessed dark glazing plane behind structural grid
  wallBox(b, a, c, 0.55, L - 0.55, PODIUM_TOP + 0.15, TOWER_TOP - 0.25, -0.14, 0.02, S.glass, 'always');

  // Horizontal precast floor slab ledges + dark glass balcony rails at every storey
  for (let fl = 0; fl <= RES_FLOORS; fl++) {
    const y = PODIUM_TOP + fl * FLOOR_H;
    const isSkyBand = fl > 0 && fl < RES_FLOORS && fl % 4 === 0;
    const out = isSkyBand ? 0.62 : 0.44;
    const bandSurf: Surface = isSkyBand ? S.terracotta : fl % 2 === 0 ? S.wall : S.wallShade;
    wallBox(b, a, c, 0.0, L, y - 0.14, y + 0.26, -0.14, out, bandSurf, 'always');

    // Warm timber-toned balcony soffit on sky-terrace bands
    if (isSkyBand) {
      wallBox(b, a, c, 0.4, L - 0.4, y - 0.2, y - 0.12, 0.04, out - 0.04, S.timber, 'mid');
    }

    // Balcony balustrade strip along courtyard face & alternating rooms on outer face
    if (fl < RES_FLOORS) {
      const railY0 = y + 0.26;
      const railY1 = y + 1.15;
      wallBox(
        b,
        a,
        c,
        0.55,
        L - 0.55,
        railY0,
        railY1,
        0.06,
        facesCourtyard ? 0.3 : 0.2,
        facesCourtyard ? S.glassBalcony : S.frame,
        'mid',
      );
      wallBox(b, a, c, 0.5, L - 0.5, railY1 - 0.06, railY1 + 0.03, 0.06, facesCourtyard ? 0.34 : 0.24, S.frame, 'near');
    }
  }

  // Vertical structural fins & signature Forum Architects terracotta accent columns
  const bays = Math.max(3, Math.round(L / 3.6));
  for (let i = 0; i <= bays; i++) {
    const u = (i / bays) * L;
    const isEdge = i === 0 || i === bays;
    const isTerracottaRib = !isEdge && (i % 4 === 2);
    const halfW = isEdge ? 0.42 : isTerracottaRib ? 0.26 : 0.15;
    const depth = isEdge ? 0.54 : isTerracottaRib ? 0.64 : 0.44;
    const surfCol = isTerracottaRib ? S.terracotta : isEdge ? S.wall : S.precast;
    wallBox(
      b,
      a,
      c,
      Math.max(0, u - halfW),
      Math.min(L, u + halfW),
      PODIUM_TOP,
      PARAPET_TOP,
      -0.14,
      depth,
      surfCol,
      isEdge || isTerracottaRib ? 'always' : 'far',
    );
  }

  // Sky-terrace communal double-height framed pockets (cut visually into the rhythm at L6, L10, L14)
  if (L >= 16) {
    const pocketU0 = L * 0.36;
    const pocketU1 = L * 0.64;
    for (const fl of [4, 8, 12]) {
      const y0 = PODIUM_TOP + fl * FLOOR_H + 0.26;
      const y1 = y0 + FLOOR_H * 1.85;
      // Terracotta frame portal around communal sky-lounge pocket
      wallBox(b, a, c, pocketU0 - 0.35, pocketU0, y0, y1, -0.05, 0.68, S.terracottaDeep, 'far');
      wallBox(b, a, c, pocketU1, pocketU1 + 0.35, y0, y1, -0.05, 0.68, S.terracottaDeep, 'far');
      wallBox(b, a, c, pocketU0 - 0.35, pocketU1 + 0.35, y1 - 0.28, y1 + 0.08, -0.05, 0.68, S.terracotta, 'far');
      wallBox(b, a, c, pocketU0, pocketU1, y1 - 0.34, y1 - 0.26, 0.05, 0.62, S.timber, 'mid');
      // Linear sky-terrace planter greenery
      wallBox(b, a, c, pocketU0 + 0.3, pocketU1 - 0.3, y0, y0 + 0.52, 0.16, 0.52, S.planter, 'mid');
      wallBox(b, a, c, pocketU0 + 0.45, pocketU1 - 0.45, y0 + 0.48, y0 + 0.92, 0.2, 0.48, S.foliage, 'mid');
    }
  }
}

function buildWingEndFace(
  b: Builder,
  a: P2,
  c: P2,
  L: number,
  isWestRoundaboutEnd: boolean,
  which: 'south' | 'north',
) {
  // Architectural solid end gable facing Kent Ridge roundabout (west) or MPSH (east)
  // Full-height signature terracotta vertical feature band + recessed ventilation louvre slot
  const slotU0 = L * 0.38;
  const slotU1 = L * 0.62;
  wallBox(b, a, c, slotU0, slotU1, PODIUM_TOP + 0.4, TOWER_TOP - 0.4, -0.1, 0.12, S.louvre, 'far');

  // Bold terracotta vertical blade framing the gable
  const accentU0 = isWestRoundaboutEnd ? L * 0.12 : L * 0.72;
  const accentU1 = accentU0 + Math.min(1.8, L * 0.22);
  wallBox(b, a, c, accentU0, accentU1, DATUM + 0.2, PARAPET_TOP + 0.4, -0.12, 0.42, S.terracotta, 'always');

  // Crisp horizontal shadow joints every 2 residential floors
  for (let fl = 0; fl <= RES_FLOORS; fl += 2) {
    const y = PODIUM_TOP + fl * FLOOR_H;
    wallBox(b, a, c, 0.0, L, y - 0.12, y + 0.16, -0.12, 0.36, S.precast, 'far');
  }

  // Prominent high-level "VALOUR" (north wing) / "HOUSE" (south wing) sign on dark slate backing plate,
  // sized strictly inside the gable width with zero edge overhang.
  if (isWestRoundaboutEnd) {
    const [ta, tb] = outwardEdge(a, c, -1, 0);
    wallBox(b, a, c, 0.6, L - 0.6, PODIUM_TOP - 0.6, PODIUM_TOP + 0.15, -0.08, 0.58, S.precast, 'always');
    const pad = Math.max(0.8, L * 0.11);
    const signY0 = TOWER_TOP - 5.2;
    const signY1 = TOWER_TOP - 2.9;
    wallBox(b, a, c, pad, L - pad, signY0, signY1, 0.18, 0.5, S.signBg, 'always');
    const word = which === 'north' ? 'VALOUR' : 'HOUSE';
    const textH = which === 'north' ? 0.96 : 1.02;
    const estWidth = word.length * textH * 0.72;
    const fromLeft = Math.max(pad + 0.35, (L - estWidth) * 0.5);
    wallText(b, ta, tb, word, {
      fromLeft,
      y: signY0 + 0.62,
      height: textH,
      out: 0.54,
      surface: S.signWhite,
      depth: 0.1,
      reach: 'always',
    });
  }
}

function buildCentralCore(b: Builder, site: Site, ring: Ring) {
  const g = groundRange(site, ring);
  const low = Math.min(g.min, DATUM) - 2.0;

  // Central lift, stair & sky-lobby core rising above the two wings as a clean landmark crown
  b.prism(ring, low, CORE_TOP, S.precast, {
    top: S.roof,
    reach: 'always',
  });

  // Crown terracotta fascia collar & rooftop louvered screen
  b.prism(offset(ring, 0.28), TOWER_TOP + 0.2, TOWER_TOP + 1.65, S.terracotta, {
    top: S.precast,
    reach: 'always',
    collide: false,
  });
  b.prism(offset(ring, -0.55), CORE_TOP, CORE_TOP + 2.2, S.louvre, {
    top: S.roof,
    reach: 'far',
    collide: false,
  });

  // Glazed west-facing sky-lobby curtain wall looking out down the V-courtyard toward Kent Ridge roundabout
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const c = ring[(i + 1) % n];
    const L = dist2(a, c);
    if (L < 2.2) continue;
    const en = edgeNormal(a, c);
    if (en[0] < -0.35) {
      // Curtain wall glass & timber-lined sky-bridge landings every 4 storeys
      wallBox(b, a, c, 0.25, L - 0.25, DATUM + 0.5, TOWER_TOP - 0.3, -0.05, 0.24, S.glassLobby, 'always');
      for (let fl = 0; fl <= RES_FLOORS; fl++) {
        const y = PODIUM_TOP + fl * FLOOR_H;
        const isSky = fl % 4 === 0;
        wallBox(
          b,
          a,
          c,
          0.0,
          L,
          y - 0.14,
          y + (isSky ? 0.3 : 0.14),
          0.0,
          isSky ? 0.55 : 0.34,
          isSky ? S.timber : S.frame,
          'far',
        );
      }
      // Vertical steel mullions
      wallBox(b, a, c, 0.0, 0.24, DATUM, CORE_TOP, -0.05, 0.38, S.frame, 'far');
      wallBox(b, a, c, L - 0.24, L, DATUM, CORE_TOP, -0.05, 0.38, S.frame, 'far');
    }
  }
}

function buildArrivalCourtyard(b: Builder, site: Site) {
  // Subtle flush arrival terrace slab inside the V-courtyard (strictly inside COURTYARD_RING)
  const g = groundRange(site, COURTYARD_RING);
  const terraceY = Math.max(g.mid + 0.15, DATUM - 0.35);
  b.prism(COURTYARD_RING, g.min - 1.5, terraceY, S.courtTrim, {
    top: S.courtPave,
    reach: 'far',
  });

  // Welcoming arrival canopy projecting west from the central lobby hub into the V-courtyard
  const canopyRing = clean([
    [-152.2, -433.6],
    [-141.6, -433.2],
    [-141.8, -441.2],
    [-152.2, -441.0],
  ]);
  const canopyY0 = terraceY + 4.2;
  const canopyY1 = canopyY0 + 0.65;
  b.prism(canopyRing, canopyY0, canopyY1, S.canopy, {
    bottom: S.timber,
    top: S.roof,
    reach: 'always',
    collide: false,
  });
  // Terracotta accent edge trim along the front (west) fascia of the arrival canopy
  const fasciaRing = clean([
    [-152.45, -433.55],
    [-151.95, -433.55],
    [-151.95, -441.05],
    [-152.45, -441.05],
  ]);
  b.prism(fasciaRing, canopyY0 - 0.04, canopyY1 + 0.06, S.terracotta, {
    reach: 'always',
    collide: false,
  });

  // Four slim dark steel columns supporting the arrival canopy (wide clear walk path between them)
  for (const [cx, cz] of [
    [-151.2, -434.4],
    [-151.2, -440.2],
    [-144.8, -434.2],
    [-144.8, -440.2],
  ] as const) {
    const colRing = clean([
      [cx - 0.22, cz - 0.22],
      [cx + 0.22, cz - 0.22],
      [cx + 0.22, cz + 0.22],
      [cx - 0.22, cz + 0.22],
    ]);
    b.prism(colRing, terraceY - 0.5, canopyY0 + 0.05, S.frame, { reach: 'far' });
  }

  // Bold "VALOUR HOUSE" sign mounted directly on the west canopy fascia
  const [fa, fb] = outwardEdge([-152.45, -433.55], [-152.45, -441.05], -1, 0);
  wallText(b, fa, fb, 'VALOUR HOUSE', {
    fromLeft: 0.72,
    y: canopyY0 + 0.14,
    height: 0.44,
    out: 0.06,
    surface: S.signWhite,
    depth: 0.06,
    reach: 'far',
  });

  // Freestanding dark-slate + gold/white entrance totem sign facing Sports Drive (kept well east of road kerb)
  const totemBaseY = site.ground(-168.8, -436.6);
  const totemRing = clean([
    [-169.1, -434.6],
    [-168.5, -434.6],
    [-168.5, -438.6],
    [-169.1, -438.6],
  ]);
  b.prism(totemRing, totemBaseY - 0.6, totemBaseY + 2.35, S.signBg, {
    top: S.terracotta,
    reach: 'far',
  });
  // Terracotta top cap bar on the entrance sign
  b.prism(offset(totemRing, 0.04), totemBaseY + 2.35, totemBaseY + 2.58, S.terracotta, {
    reach: 'far',
    collide: false,
  });
  const [sa, sb] = outwardEdge([-169.1, -434.6], [-169.1, -438.6], -1, 0);
  wallText(b, sa, sb, 'VALOUR HOUSE', {
    fromLeft: 0.36,
    y: totemBaseY + 1.48,
    height: 0.34,
    out: 0.04,
    surface: S.signWhite,
    depth: 0.04,
    reach: 'far',
  });
  wallText(b, sa, sb, '10 SPORTS DRIVE', {
    fromLeft: 0.56,
    y: totemBaseY + 0.96,
    height: 0.2,
    out: 0.04,
    surface: S.signGold,
    depth: 0.03,
    reach: 'mid',
  });

  // Flanking landscaped planter islands + slender courtyard palms (keeping a wide 7 m central walk aisle)
  for (const [px, pz] of [
    [-163.5, -430.2],
    [-163.5, -444.0],
    [-156.5, -432.0],
    [-156.5, -443.4],
  ] as const) {
    const planter = clean([
      [px - 2.2, pz - 1.0],
      [px + 2.2, pz - 1.0],
      [px + 2.2, pz + 1.0],
      [px - 2.2, pz + 1.0],
    ]);
    b.prism(planter, terraceY - 0.3, terraceY + 0.55, S.planter, {
      top: S.foliage,
      reach: 'mid',
    });
    b.tree({ x: px, z: pz, radius: 1.9, species: 'palm', y: terraceY + 0.5 });
  }

  // Two framing ornamentals near the west wing noses (clear of Sports Drive)
  const noseN = site.ground(-171.2, -456.8);
  const noseS = site.ground(-170.5, -418.2);
  b.tree({ x: -165.0, z: -427.8, radius: 2.3, species: 'slim', y: lerp(noseS, terraceY, 0.5) });
  b.tree({ x: -165.0, z: -446.8, radius: 2.3, species: 'slim', y: lerp(noseN, terraceY, 0.5) });
}
