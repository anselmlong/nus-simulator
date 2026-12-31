import {
  clean,
  defineBuilding,
  dist2,
  edgeNormal,
  hash,
  offset,
  surf,
  type Builder,
  type FacadeRecipe,
  type P2,
  type P3,
  type Site,
} from '../../bake/builder.ts';
import { circleRing, clipHalfPlane, groundRange, PAL, strut, wallBox, wallText } from './kit.ts';

/**
 * i3 building, NUSX (w54619687, 21 Heng Mui Keng Terrace)
 * + innovation 4.0 / i4.0 (w54619703, 3 Research Link)
 * + i4.0 NW 2-storey white service annex (w1317064106).
 *
 * Rebuilt from .audit/realism/refs/i3-building/01..06.jpg & innovation40/01..03.jpg (2010–2023):
 * - i3 01.jpg, 05.jpg, 06.jpg: flush dark smoky mirror glass curtain wall (#2e3942..#8d9aaf) with subtle
 *   per-pane patchwork reflection tilts & flush dark mullions (#1d2126), contrasting with the tall
 *   windowless white end core on two 2-storey white square corner pilotis + lightning rod, and row of
 *   clipped cone trees on the south slope bank.
 * - i3 02.jpg, 03.jpg: NW blank white panel wall rising left of the dark glass cube; north service road
 *   elevation is a row of stepping blank white concrete service blocks (#e2e5e6 / weathered #c9cbcb)
 *   with wide horizontal dark louvre slots (4 x 1.2 m) one per floor, dark vertical shadow gaps, and a
 *   lower 1-storey white utility wing with grey doors & breeze-block grilles (far east end stays glass).
 * - i4.0 01.jpg: stepped crisp white research block (#e9e8e4) with paired wide + narrow staggered blue
 *   windows (#7e97a8), canted SW sky-blue ribbon glass bays over an open ground floor on square columns,
 *   setback top railing terrace with trailing green creepers & pink bougainvillea, and 2-storey white NW
 *   annex with 3 pale-grey double doors & roof railing.
 * - i4.0 02.jpg: south entrance front with 2-storey convex dark glass drum (~20 m wide) behind a curved
 *   flat steel-and-glass canopy suspended by white diagonal zigzag tension rods, recessed dark lobby glass
 *   below, white cylindrical stair tower with curved ribbon windows rising behind the drum, `innovation4.0`
 *   signage (orange `i` & `4.0`, grey `nnovation`) on the right wing parapet, and oval box hedge island.
 */

const I3_ID = 'w54619687';
const I4_ID = 'w54619703';
const I4_ANNEX_ID = 'w1317064106';

const I3_GLASS_DEEP = surf('glass', '#2e3942');
const I3_GLASS_MID = surf('glass', '#455563');
const I3_GLASS_SKY = surf('glass', '#6c7e91');
const I3_GLASS_CLOUD = surf('glass', '#8d9aaf');
const I3_MULLION = surf('metal', '#1d2126');
const I3_WHITE = surf('render', '#e2e5e6');
const I3_WHITE_STREAK = surf('render', '#c9cbcb');
const I3_LOUVRE = surf('louvre', '#2a2523');

const I4_WHITE = surf('render', '#e9e8e4');
const I4_WEATHER = surf('render', '#b9b4aa');
const I4_GLASS_SKY = surf('glass', '#7e97a8');
const I4_GLASS_LOW = surf('glass', '#1f2b36');
const I4_GLASS_DRUM = surf('glass', '#243442');
const I4_CANOPY = surf('metal', '#8e9498');
const I4_DOOR = surf('metal', '#a9acb6');
const I4_SIGN_GREY = surf('sign', '#4b5055');
const I4_SIGN_ORANGE = surf('sign', '#e07a2c');
const CREEPERS = surf('hedge', '#496b2c');
const BOUGAIN = surf('paint', '#c64b7a');

export default defineBuilding({
  id: 'soc-i3-i4',
  replaces: [I3_ID, I4_ID, I4_ANNEX_ID],
  sources: [
    '.audit/realism/refs/i3-building/01.jpg, 05.jpg & 06.jpg (KartaView/Wikimedia CC BY-SA, 2010–2023): i3 dark mirror patchwork curtain wall, white end box on two 2-storey square pilotis, lightning rod, clipped cone trees on south bank',
    '.audit/realism/refs/i3-building/02.jpg & 03.jpg (KartaView CC BY-SA 4.0, 2022–2023): i3 NW blank white panel wall and north service road stepped white concrete service blocks with 4 x 1.2 m dark horizontal louvre slots, vertical shadow gaps & lower white utility podium',
    '.audit/realism/refs/innovation40/01.jpg (KartaView CC BY-SA 4.0, 2023): i4.0 SW stepped white wings with paired wide/narrow windows, canted glass bays on columns, top terrace railings with creepers/bougainvillea, and 2-storey white annex with 3 grey double doors',
    '.audit/realism/refs/innovation40/02.jpg & 03.jpg (KartaView CC BY-SA 4.0, 2023): i4.0 south entrance convex dark glass drum, curved canopy on white zigzag hanger rods, white cylindrical stair tower, `innovation4.0` parapet sign & oval box hedge island',
    'OSM footprints w54619687 (5 lv / 20 m), w54619703 (5 lv / 20 m), w1317064106',
  ],
  guesses: [
    'i3 main door interior and rooftop plant layout behind the parapet',
    'i4.0 east rear elevation against the hillside repeats the crisp white paired-window wings',
    'i4.0 lobby interior behind the recessed dark entrance glazing',
    'flat roofs with standard rooftop plant enclosures',
  ],
  build(b, site) {
    buildI3(b, site);
    buildI4(b, site);
  },
});

function buildI3(b: Builder, site: Site) {
  const def = site.def(I3_ID);
  const fp = clean(def.poly);
  const g = groundRange(site, fp);

  // Heng Mui Keng Terrace SW side sits at g = 24.9-25.3 m; NW drops to 21.1 m; NE rises to 28.5 m.
  const yBase = g.min - 2.0; // ~19.1 m
  const yL1 = 24.5;
  const floorH = 3.9;
  const floors = 5;
  const yTop = yL1 + floors * floorH; // 44.0 m (~19.5 m above Heng Mui Keng Terrace)
  const parapet = 0.65;

  // Split off the signature SE white piloti end core (eastmost 11.5 m of south edge [32->33])
  const pSouthE = fp[32]!; // (-28.3, 506.3)
  const pSouthW = fp[33]!; // (-91.8, 483.4)
  const sL = dist2(pSouthE, pSouthW);
  const ux = (pSouthW[0] - pSouthE[0]) / sL; // pointing WNW along south face
  const uz = (pSouthW[1] - pSouthE[1]) / sL;

  const splitPt: P2 = [pSouthE[0] + ux * 11.5, pSouthE[1] + uz * 11.5];
  const glassBody = clipHalfPlane(fp, splitPt, [ux, uz]);
  const whiteCore = clipHalfPlane(fp, splitPt, [-ux, -uz]);

  const darkCurtain: FacadeRecipe = {
    kind: 'curtain',
    wall: I3_MULLION,
    glass: I3_GLASS_DEEP,
    spandrel: I3_GLASS_DEEP,
    bay: 1.5,
    sill: 0.14,
    head: 3.72,
    reveal: 0.04,
    mullion: { width: 0.06, depth: 0.06, surface: I3_MULLION },
  };
  const whiteBlank: FacadeRecipe = {
    kind: 'blank',
    wall: I3_WHITE,
    glass: I3_LOUVRE,
    bay: 4.0,
    sill: 1.0,
    head: 2.5,
    reveal: 0.1,
  };

  // --- 1. Main body: dark mirror glass on S/SW/far-E, blank white service blocks on N & NW (02.jpg, 03.jpg!) ---
  if (glassBody.length >= 3) {
    b.storeys(glassBody, { y0: yL1, floors, floorH, parapet, base: yBase }, (a, c) => {
      const n = edgeNormal(a, c);
      const mx = (a[0] + c[0]) / 2;
      const mz = (a[1] + c[1]) / 2;
      // NW end blank white panel wall (02.jpg): west/NW faces north of z=465
      if (mx < -96 && mz < 462 && (n[0] < -0.35 || n[1] < -0.35)) return whiteBlank;
      // North service road stepped white blocks (03.jpg): north-facing edges west of the far east glass corner (x < -38)
      if (n[1] < -0.25 && mx < -38) return whiteBlank;
      // Vertical step returns along the north service road
      if (mz < 474 && mx > -96 && mx < -38 && Math.abs(n[0]) > 0.75) return whiteBlank;
      return darkCurtain;
    });
    b.roof(glassBody, yTop, parapet, PAL.roofDeck, I3_MULLION);
    b.roofPlant(glassBody, yTop, PAL.metalMid);
  }

  // --- 2. South Mirror Glass Patchwork (01.jpg): single-pane 1.5 m grid aligned with mullions + subtle tilts ---
  const patchPanes = [I3_GLASS_DEEP, I3_GLASS_MID, I3_GLASS_SKY, I3_GLASS_CLOUD];
  const glassW = sL - 11.5;
  const cols = Math.floor(glassW / 1.5); // aligns with the 1.5 m curtain-wall mullion bays
  const rows = floors * 2;
  const sn = edgeNormal(pSouthE, pSouthW); // (-0.34, 0.94)
  for (let col = 0; col < cols; col++) {
    const u0 = 11.56 + col * 1.5;
    const u1 = Math.min(sL - 0.1, u0 + 1.38); // leaves 0.12 m dark mullion channel between panes
    for (let row = 0; row < rows; row++) {
      const hVal = hash(col * 1.7, row * 2.3, 11);
      if (hVal < 0.34) continue; // let base deep glass show through
      const y0 = yL1 + (row * floorH) / 2 + 0.08;
      const y1 = y0 + floorH / 2 - 0.14;
      // Tiny ~0.5-degree normal tilt breaks light/sky into architectural mirror patchwork (01.jpg)
      const tiltX = (hash(col, row, 3) - 0.5) * 0.045;
      const tiltY = (hash(col, row, 7) - 0.5) * 0.045;
      const N: P3 = [sn[0] + tiltX, tiltY, sn[1] - tiltX * 0.4];
      const out = 0.085; // >= 0.08 m clear of curtain surface to prevent z-fighting
      const pt = (u: number, y: number): P3 => [
        pSouthE[0] + ux * u + sn[0] * out,
        y,
        pSouthE[1] + uz * u + sn[1] * out,
      ];
      // Upper rows catch more bright cloud/sky tint
      const skyBias = row / rows;
      const surfIdx = Math.min(patchPanes.length - 1, Math.floor((hVal + skyBias * 0.42) * 2.4));
      b.face([pt(u1, y0), pt(u0, y0), pt(u0, y1), pt(u1, y1)], N, patchPanes[surfIdx]!, 'mid');
    }
  }

  // --- 3. North Service Road Architectural Details (03.jpg): horizontal dark louvre slots, shadow gaps & lower utility block ---
  for (let i = 0; i < fp.length; i++) {
    const a = fp[i]!;
    const c = fp[(i + 1) % fp.length]!;
    const L = dist2(a, c);
    const n = edgeNormal(a, c);
    const mx = (a[0] + c[0]) / 2;
    const mz = (a[1] + c[1]) / 2;
    // Stepping north white blocks (03.jpg)
    if (n[1] < -0.25 && mx < -38 && mx > -96 && L >= 5.0) {
      // Weathered streaked lower apron
      wallBox(b, a, c, 0, L, yBase, yL1 + 1.4, -0.02, 0.09, I3_WHITE_STREAK, 'mid');
      // One horizontal dark louvre slot (4.0 x 1.15 m) per floor
      const slotW = Math.min(4.2, L - 1.6);
      const uMid = L / 2;
      for (let fl = 0; fl < floors; fl++) {
        const sy = yL1 + fl * floorH + 1.3;
        wallBox(b, a, c, uMid - slotW / 2, uMid + slotW / 2, sy, sy + 1.15, 0.04, 0.14, I3_LOUVRE, 'mid');
      }
      // Tall 0.55 m dark vertical shadow slot at the block joint (03.jpg)
      wallBox(b, a, c, 0.05, 0.6, yL1, yTop, 0.04, 0.16, I3_MULLION, 'mid');
    }
    // Lower white utility block & grey doors + breeze-block grille at the north foot (edge [16->17], 03.jpg)
    if (i === 16 && L > 12) {
      const gFoot = site.ground(mx, mz);
      wallBox(b, a, c, 1.5, L - 1.5, gFoot - 1.0, gFoot + 3.8, 0.0, 2.2, I3_WHITE, 'mid', true);
      // Row of grey service doors
      for (let k = 0; k < 3; k++) {
        const u0 = 2.6 + k * 2.8;
        wallBox(b, a, c, u0, u0 + 2.1, gFoot, gFoot + 2.8, 2.18, 2.28, I4_DOOR, 'near');
      }
      // Breeze-block ventilation grille above doors
      wallBox(b, a, c, L - 6.0, L - 2.2, gFoot + 4.2, gFoot + 7.2, 0.04, 0.22, I3_LOUVRE, 'mid');
    }
  }

  // --- 4. Contrasting Tall Windowless Crisp White End Core on Two 2-Storey Square Pilotis (06.jpg) ---
  if (whiteCore.length >= 3) {
    const yPilotiTop = yL1 + 2 * floorH; // ~7.8 m clear open garden undercroft
    const coreRecessed = offset(whiteCore, -3.2);
    if (coreRecessed.length >= 3) {
      b.storeys(coreRecessed, { y0: yBase, floors: 3, floorH: (yPilotiTop - yBase) / 3 }, darkCurtain);
    }
    b.prism(whiteCore, yPilotiTop, yTop + parapet, I3_WHITE, {
      top: PAL.roofDeck,
      bottom: I3_WHITE,
      reach: 'always',
      collide: true,
    });
    const seA = fp[31]!;
    const seB = fp[32]!;
    if (dist2(seA, seB) > 4.0) {
      b.glazing([seA, seB], {
        y0: yPilotiTop + 0.3,
        y1: yTop - 0.8,
        bay: 1.5,
        glass: I3_GLASS_DEEP,
        mullion: { width: 0.06, depth: 0.07, surface: I3_MULLION },
        transoms: [yPilotiTop + floorH, yPilotiTop + 2 * floorH],
        collide: false,
      });
    }
    const pilotiPts: P2[] = [
      [pSouthE[0] + ux * 0.7 - uz * 0.7, pSouthE[1] + uz * 0.7 + ux * 0.7],
      [pSouthE[0] + ux * 10.6 - uz * 0.7, pSouthE[1] + uz * 10.6 + ux * 0.7],
      [fp[31]![0] + ux * 0.8 + uz * 0.8, fp[31]![1] + uz * 0.8 - ux * 0.8],
    ];
    for (const [px, pz] of pilotiPts) {
      const gp = site.ground(px, pz);
      const h = Math.max(0.5, yPilotiTop - gp + 1.2);
      b.box([px, gp - 1.0, pz], [0.85, h, 0.85], I3_WHITE, {
        yaw: Math.atan2(uz, ux),
        collide: true,
        reach: 'always',
      });
    }
    // Slender rooftop lightning rod on the crisp white core (06.jpg)
    b.column(
      pSouthE[0] + ux * 5.0 - uz * 4.0,
      pSouthE[1] + uz * 5.0 + ux * 4.0,
      0.05,
      yTop + parapet,
      yTop + parapet + 3.4,
      PAL.metalLight,
      'near',
    );
  }

  // --- 5. South Bank Clipped Cone Trees, Tropical Planter Bed & Screening Raintrees (01.jpg, 05.jpg, 06.jpg) ---
  const bed = clean([
    [pSouthW[0] + ux * -4.0, pSouthW[1] + uz * -4.0],
    [splitPt[0], splitPt[1]],
    [splitPt[0] - uz * 3.8, splitPt[1] + ux * 3.8],
    [pSouthW[0] + ux * -4.0 - uz * 3.8, pSouthW[1] + uz * -4.0 + ux * 3.8],
  ]);
  b.planting(bed, { size: 1.15, density: 1.4 });
  // Row of clipped cone-shaped trees 4-5 m high on the slope bank between car park & south wall (01.jpg)
  for (let k = 0; k < 8; k++) {
    const u = 14.0 + k * 6.8;
    const tx = pSouthE[0] + ux * u + sn[0] * 7.5;
    const tz = pSouthE[1] + uz * u + sn[1] * 7.5;
    b.tree({ x: tx, z: tz, radius: 1.9, species: 'slim' });
  }
  // Raintrees in car park islands framing the south facade (01.jpg, 05.jpg)
  b.tree({ x: -82.0, z: 504.0, radius: 6.2, species: 'raintree' });
  b.tree({ x: -35.0, z: 517.0, radius: 6.5, species: 'raintree' });
}

function buildI4(b: Builder, site: Site) {
  const def = site.def(I4_ID);
  const fp = clean(def.poly);
  const g = groundRange(site, fp);

  // West Research Link frontage sits at g = 21.8-24.5 m; south entrance court at g = 23.0-25.0 m; east hill climbs to 40.5 m.
  const yBase = g.min - 2.0; // ~19.8 m
  const yL1 = 24.0;
  const floorH = 4.0;
  const floors = 5;
  const yTop = yL1 + floors * floorH; // 44.0 m
  const parapet = 1.0;

  const whiteWing: FacadeRecipe = {
    kind: 'punched',
    wall: I4_WHITE,
    glass: I4_GLASS_SKY,
    bay: 3.6,
    open: 0.44,
    sill: 0.85,
    head: 2.75,
    reveal: 0.14,
    mullion: { width: 0.05, depth: 0.05, surface: PAL.metalLight },
  };
  const swGlassBay: FacadeRecipe = {
    kind: 'ribbon',
    wall: I4_WHITE,
    glass: I4_GLASS_SKY,
    spandrel: I4_WHITE,
    bay: 2.0,
    sill: 0.45,
    head: 2.85,
    reveal: 0.14,
    mullion: { width: 0.05, depth: 0.06, surface: PAL.metalLight },
  };
  const swGlassBayLow: FacadeRecipe = {
    ...swGlassBay,
    glass: I4_GLASS_LOW,
  };

  // --- 1. Main 5-Storey Stepped White Research Block with SW Canted Glass Bays (01.jpg, 02.jpg) ---
  // Lower 2 floors (darker reflection glass in SW bays) + Upper 3 floors (bright sky-blue glass)
  b.storeys(fp, { y0: yL1, floors: 2, floorH, base: yBase }, (a, c, len) => {
    const n = edgeNormal(a, c);
    if (len < 12.8 && n[0] < -0.35 && a[1] > 215) return swGlassBayLow;
    return whiteWing;
  });
  b.storeys(fp, { y0: yL1 + 2 * floorH, floors: 3, floorH, parapet }, (a, c, len) => {
    const n = edgeNormal(a, c);
    if (len < 12.8 && n[0] < -0.35 && a[1] > 215) return swGlassBay;
    return whiteWing;
  });
  b.roof(fp, yTop, parapet, PAL.roofDeck, I4_WHITE);
  b.roofPlant(fp, yTop, PAL.metalLight);

  // Subtle weathered parapet strip & rooftop terrace railing + trailing green creepers/bougainvillea on SW bays (01.jpg)
  for (let i = 28; i < 34; i++) {
    const a = fp[i]!;
    const c = fp[(i + 1) % fp.length]!;
    const L = dist2(a, c);
    if (L < 3.0) continue;
    wallBox(b, a, c, 0, L, yTop + parapet - 0.55, yTop + parapet, 0.02, 0.08, I4_WEATHER, 'mid');
    b.railing([a, c], yTop + parapet, 1.05, PAL.metalLight, null, false);
    // Cascading green creepers & pink bougainvillea tips spilling from the SW parapet edge (01.jpg)
    wallBox(b, a, c, L * 0.15, L * 0.45, yTop + parapet - 0.85, yTop + parapet + 0.15, 0.06, 0.32, CREEPERS, 'mid');
    wallBox(b, a, c, L * 0.52, L * 0.68, yTop + parapet - 0.55, yTop + parapet + 0.12, 0.08, 0.3, BOUGAIN, 'near');
  }

  // Paired narrow companion slit windows on the south right wing ([22->23], 02.jpg) for authentic staggered rhythm
  const rwA = fp[22]!; // (-51.8, 270.0)
  const rwB = fp[23]!; // (-65.8, 271.8)
  const rwL = dist2(rwA, rwB);
  for (let fl = 0; fl < 4; fl++) {
    const sy = yL1 + fl * floorH + 0.85;
    const shift = (fl % 2) * 0.55;
    for (const u of [2.4 + shift, 7.6 - shift * 0.6, 11.4 + shift * 0.4]) {
      if (u + 0.65 < rwL) {
        wallBox(b, rwA, rwB, u, u + 0.62, sy, sy + 1.85, 0.04, 0.11, fl === 0 ? I4_GLASS_LOW : I4_GLASS_SKY, 'mid');
      }
    }
  }

  // --- 2. South Entrance Front: 2-Storey Convex Dark Glass Drum, Zigzag-Hung Canopy & Cylindrical Stair Tower (02.jpg!) ---
  const drumCenter: P2 = [-76.2, 261.2];
  const drumR = 10.6;
  const gDrum = site.ground(-76.0, 271.0); // ~24.0 m
  const yDrum0 = Math.min(gDrum, yL1) - 0.6;
  const yCanopy = yL1 + 3.55;
  const yDrumTop = yL1 + 10.6; // 2 full storeys above the drive
  const arcSegs = 10;
  const a0 = 0.16 * Math.PI; // ESE side meeting right wing
  const a1 = 0.86 * Math.PI; // WSW side meeting left wing
  const arcPts = (r: number): P2[] =>
    Array.from({ length: arcSegs + 1 }, (_, i) => {
      const ang = a0 + ((a1 - a0) * i) / arcSegs;
      return [drumCenter[0] + Math.cos(ang) * r, drumCenter[1] + Math.sin(ang) * r];
    });

  // Recessed dark lobby glazing 2.6 m behind the drum outer rim (ground floor)
  const lobbyArc = arcPts(drumR - 2.6);
  const lobbyRing = clean([drumCenter, ...lobbyArc]);
  b.prism(lobbyRing, yDrum0, yCanopy + 0.1, I4_GLASS_LOW, { top: false, reach: 'always', collide: true });
  b.glazing(lobbyArc, {
    y0: yDrum0 + 0.4,
    y1: yCanopy,
    bay: 1.8,
    glass: I4_GLASS_LOW,
    mullion: { width: 0.06, depth: 0.07, surface: PAL.metalDark },
    transoms: [yL1 + 2.4],
    closed: false,
    collide: false,
  });

  // Upper convex dark reflective glass drum (Levels 2–3, oversailing the recessed lobby)
  const drumArc = arcPts(drumR);
  const drumRing = clean([drumCenter, ...drumArc]);
  b.prism(drumRing, yCanopy + 0.1, yDrumTop, I4_GLASS_DRUM, {
    top: PAL.roofDeck,
    bottom: PAL.soffitLight,
    reach: 'always',
    collide: true,
  });
  b.glazing(drumArc, {
    y0: yCanopy + 0.15,
    y1: yDrumTop - 0.1,
    bay: 1.9,
    glass: I4_GLASS_DRUM,
    mullion: { width: 0.06, depth: 0.08, surface: PAL.metalLight },
    transoms: [yCanopy + 3.4, yDrumTop - 0.25],
    closed: false,
    collide: false,
  });
  // Crisp grey steel cornice rim & green terrace edging atop the drum (02.jpg)
  b.prism(clean([drumCenter, ...arcPts(drumR + 0.25)]), yDrumTop - 0.22, yDrumTop + 0.12, I4_CANOPY, {
    top: PAL.roofDeck,
    bottom: I4_CANOPY,
    collide: false,
    reach: 'far',
  });
  b.railing(drumArc, yDrumTop + 0.12, 1.0, PAL.metalLight, null, false);

  // Curved thin flat steel-and-glass entrance canopy projecting 3.2 m in front of the drum (clear of drive z > 277)
  const canInner = arcPts(drumR - 0.4);
  const canOuter = arcPts(drumR + 3.2);
  const canRing = clean([...canOuter, ...[...canInner].reverse()]);
  b.prism(canRing, yCanopy - 0.22, yCanopy + 0.06, I4_CANOPY, {
    top: I4_GLASS_SKY,
    bottom: PAL.soffitLight,
    collide: false,
    reach: 'always',
  });
  // Signature white diagonal zigzag tension hanger rods suspending the curved canopy from the drum rim (02.jpg!)
  for (let i = 0; i < arcSegs; i++) {
    const pOut0 = canOuter[i]!;
    const pOut1 = canOuter[i + 1]!;
    const pInMid: P2 = [(drumArc[i]![0] + drumArc[i + 1]![0]) / 2, (drumArc[i]![1] + drumArc[i + 1]![1]) / 2];
    const pOutMid: P2 = [(pOut0[0] + pOut1[0]) / 2, (pOut0[1] + pOut1[1]) / 2];
    // Zigzag V-rods: up from canopy edge to upper drum node, and back down to next canopy node
    strut(b, [pOut0[0], yCanopy + 0.04, pOut0[1]], [pInMid[0], yCanopy + 2.8, pInMid[1]], 0.1, 0.1, I4_WHITE, 'mid');
    strut(b, [pOut1[0], yCanopy + 0.04, pOut1[1]], [pInMid[0], yCanopy + 2.8, pInMid[1]], 0.1, 0.1, I4_WHITE, 'mid');
    // Slim under-canopy radial steel outrigger ribs
    strut(b, [pInMid[0], yCanopy - 0.22, pInMid[1]], [pOutMid[0], yCanopy - 0.18, pOutMid[1]], 0.12, 0.14, I4_CANOPY, 'near');
  }

  // White cylindrical stair tower rising behind the convex drum with curved blue ribbon windows (02.jpg)
  const cylRing = circleRing(-75.2, 260.2, 5.1, 16);
  const yCylTop = yTop + 3.2; // Slightly taller than the right wing parapet (02.jpg!)
  b.storeys(cylRing, { y0: yDrumTop - 0.2, floors: 3, floorH: (yCylTop - yDrumTop - 0.4) / 3 }, {
    kind: 'ribbon',
    wall: I4_WHITE,
    glass: I4_GLASS_SKY,
    spandrel: I4_WHITE,
    bay: 1.8,
    sill: 0.9,
    head: 2.7,
    reveal: 0.14,
    mullion: { width: 0.05, depth: 0.06, surface: PAL.metalDark },
  });
  b.prism(cylRing, yCylTop - 0.6, yCylTop, I4_WHITE, { top: PAL.roofDeck, reach: 'always', collide: true });

  // --- 3. `innovation4.0` Parapet Signage on Right Wing Facing the Drive (02.jpg) ---
  // Edge [22->23]: (-51.8, 270.0) -> (-65.8, 271.8), L = 14.2 m, facing south
  wallText(b, rwA, rwB, 'i', {
    fromLeft: 2.2,
    y: yTop - 1.15,
    height: 0.85,
    out: 0.14,
    surface: I4_SIGN_ORANGE,
    font: 'helvetiker_bold',
    depth: 0.08,
    reach: 'always',
  });
  wallText(b, rwA, rwB, 'nnovation', {
    fromLeft: 2.7,
    y: yTop - 1.15,
    height: 0.85,
    out: 0.14,
    surface: I4_SIGN_GREY,
    font: 'helvetiker_bold',
    depth: 0.08,
    reach: 'always',
  });
  wallText(b, rwA, rwB, '4.0', {
    fromLeft: 8.95,
    y: yTop - 1.15,
    height: 0.85,
    out: 0.14,
    surface: I4_SIGN_ORANGE,
    font: 'helvetiker_bold',
    depth: 0.08,
    reach: 'always',
  });

  // Oval clipped box-hedge island (9 x 3 m) at the entrance turning head, clear of drive roadway (02.jpg)
  const island = clean(
    Array.from({ length: 12 }, (_, i) => {
      const ang = (i / 12) * Math.PI * 2;
      return [-75.0 + Math.cos(ang) * 4.4, 277.6 + Math.sin(ang) * 1.45] as P2;
    }),
  );
  const gIsl = site.ground(-75.0, 277.6);
  b.prism(island, gIsl - 0.5, gIsl + 0.25, PAL.concrete, { top: PAL.concrete, reach: 'mid', collide: true });
  b.prism(offset(island, -0.25), gIsl + 0.2, gIsl + 1.05, CREEPERS, { top: CREEPERS, reach: 'mid', collide: true });

  // --- 4. w1317064106: 2-Storey White Utility/Substation Annex on NW Corner (01.jpg) ---
  const annex = site.def(I4_ANNEX_ID);
  const afp = clean(annex.poly);
  const ga = groundRange(site, afp);
  const yAnnexTop = ga.min + 7.2;
  b.prism(afp, ga.min - 1.5, yAnnexTop, I4_WHITE, { top: PAL.roofDeck, reach: 'always', collide: true });
  b.prism(offset(afp, 0.12), yAnnexTop - 0.22, yAnnexTop + 0.06, PAL.metalLight, {
    top: PAL.roofDeck,
    collide: false,
    reach: 'mid',
  });
  const dA = afp[2]!;
  const dB = afp[3]!;
  const dL = dist2(dA, dB);
  for (let k = 0; k < 3; k++) {
    const u0 = 0.5 + k * ((dL - 1.0) / 3);
    const u1 = u0 + (dL - 1.0) / 3 - 0.35;
    wallBox(b, dA, dB, u0, u1, ga.min + 0.1, ga.min + 3.4, -0.04, 0.12, I4_DOOR, 'mid');
  }
  b.railing(afp, yAnnexTop, 1.1, PAL.metalLight, null, true);

  // Concrete retaining planter wall with trailing creepers fronting the SW terrace toward Research Link (01.jpg)
  const retA: P2 = [-107.0, 241.0];
  const retB: P2 = [-121.0, 212.0];
  const gRet = Math.min(site.ground(retA[0], retA[1]), site.ground(retB[0], retB[1]));
  wallBox(b, retA, retB, 0, dist2(retA, retB), gRet - 1.2, gRet + 2.4, 0.0, 0.55, PAL.concrete, 'mid', true);
  wallBox(b, retA, retB, 0.4, dist2(retA, retB) - 0.4, gRet + 1.1, gRet + 2.6, 0.5, 0.9, CREEPERS, 'mid');
}
