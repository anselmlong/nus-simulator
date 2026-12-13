import * as THREE from 'three';
import type { ColliderBox, TerrainQuery } from '../types';
import { Batch, UNIT_BOX, addSurface, boxMatrix, type CanteenCarve } from './canteens';
import { makeRotatedBoxCollider, pointInPoly, signedAreaXZ, type GlowTarget } from './geom';
import { perimeterSlots } from './library';

/**
 * COM1 Level 1 lobby — walk-in interior carved out of COM1 (OSM w54619721, carve key
 * 'com1-l1', see canteens.ts CARVE_DEFS and central.ts).
 *
 * Sourced:
 *  - "Enter COM1 building via the main entrance (large glass doors)", then "walk up the stairs
 *    one level, or take the elevator to Level 2", where Seminar Room 1 is (ALT 2023 venue page,
 *    algorithmiclearningtheory.org/alt2023/venue-information/);
 *  - the address is 13 Computing Drive and the building has a car porch reached by driving in
 *    along Computing Drive (comp.nus.edu.sg/~leonghw/directions-to-SoC.html); the route from
 *    Central Library enters by a side entrance on Level 2 (same page) — consistent with the
 *    DTM, which is ~10 m higher at COM1's north-west end;
 *  - the NUS Computing Gallery (opened May 2024) is in the "COM1 Lobby & Level 2", open
 *    "Tuesdays to Thursdays 11am to 5pm" (comgallery.nus.edu.sg); the lobby display "comprises
 *    three sections: Innovations through the Ages; Computing Milestones in NUS; and Desks of a
 *    Computing Student - Then and Now" (NUS News, 20 May 2024);
 *  - "the first floor of COM1 ... The computer labs are located here" (SUTD student guide).
 * Low confidence: the lobby's position on the Computing Drive (south-west) face, its extent
 * and floor level (from the 23 m DTM), the lift/stair/lab-door positions, panel artwork and
 * exhibit contents (drawn generic: no artefact is claimed), and the floor finish.
 */

type P2 = [number, number];

// Lobby frame: origin at the Computing Drive face vertex (-301.09, 199.57); t runs along the
// face (south-east), s runs inward (north-east). The face is straight from t=0 to t=36.3.
const AX = -301.09;
const AZ = 199.57;
const UX = 0.63;
const UZ = 0.777;
const NX = 0.777;
const NZ = -0.63;
// (keep in sync with the 'com1-l1' cuts in canteens.ts CARVE_DEFS)
const COM1_LOBBY = { t0: 8, t1: 33, depth: 15 };


const W = (t: number, s: number): P2 => [AX + UX * t + NX * s, AZ + UZ * t + NZ * s];
/** rotation.y that maps local +Z onto the outward normal (-N) and local +X onto +U. */
const ROT_OUT = Math.atan2(-NX, -NZ);
const ROT_U = Math.atan2(UX, UZ); // local +Z -> +U (facing south-east)

const FONT = '"Archivo", "Helvetica Neue", Arial, sans-serif';

interface Atlas {
  tex: THREE.CanvasTexture;
  r: Record<string, number[]>;
}

function makeAtlas(): Atlas {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const r: Record<string, number[]> = {};
  const rect = (key: string, x: number, y: number, w: number, h: number): void => {
    r[key] = [(x + 1) / S, 1 - (y + h - 1) / S, (x + w - 1) / S, 1 - (y + 1) / S];
  };
  const text = (s: string, x: number, y: number, size: number, weight: number, col: string, align: CanvasTextAlign = 'left'): void => {
    g.fillStyle = col;
    g.font = `${weight} ${size}px ${FONT}`;
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.fillText(s, x, y);
  };
  // Gallery banner (dark plate, NUS orange rule)
  g.fillStyle = '#1d2228';
  g.fillRect(0, 0, S, 160);
  g.fillStyle = '#ef7c00';
  g.fillRect(0, 146, S, 14);
  text('COMPUTING GALLERY', S / 2, 58, 72, 700, '#ffffff', 'center');
  text('COM1 LOBBY & LEVEL 2  ·  TUE–THU 11AM–5PM', S / 2, 116, 30, 500, '#c9cdd1', 'center');
  rect('banner', 0, 0, S, 160);

  // Three lobby display sections (titles per NUS News 2024; artwork is a generic stand-in)
  const panel = (key: string, x: number, y: number, title: string[], kind: number): void => {
    const w = 512;
    const h = 312;
    g.fillStyle = '#f4f2ed';
    g.fillRect(x, y, w, h);
    g.fillStyle = '#003d7c';
    g.fillRect(x, y, w, 10);
    title.forEach((ln, i) => text(ln, x + 26, y + 40 + i * 34, 30, 700, '#1c2530'));
    const top = y + 54 + title.length * 34;
    let seed = 3 + kind * 17;
    const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    if (kind < 2) {
      // timeline rule with dated nodes and caption blocks
      const ly = top + 40;
      g.fillStyle = '#ef7c00';
      g.fillRect(x + 26, ly, w - 52, 4);
      for (let k = 0; k < 5; k++) {
        const nx = x + 46 + k * ((w - 92) / 4);
        g.beginPath();
        g.arc(nx, ly + 2, 8, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#c7ccd2';
        g.fillRect(nx - 40, ly + 22, 80, 46 + rnd() * 20);
        g.fillStyle = '#9aa3ad';
        for (let l = 0; l < 4; l++) g.fillRect(nx - 36, ly + 82 + l * 12 + 10, 60 + rnd() * 12, 5);
        g.fillStyle = '#ef7c00';
      }
    } else {
      // two desk silhouettes: then (CRT) and now (laptop)
      g.fillStyle = '#d8d4ca';
      g.fillRect(x + 40, top + 20, 190, 120);
      g.fillRect(x + 282, top + 20, 190, 120);
      g.fillStyle = '#b6ad99';
      g.fillRect(x + 90, top + 30, 90, 70);
      g.fillStyle = '#3a4048';
      g.fillRect(x + 330, top + 70, 90, 50);
      text('THEN', x + 135, top + 160, 24, 700, '#56606b', 'center');
      text('NOW', x + 377, top + 160, 24, 700, '#56606b', 'center');
    }
    rect(key, x, y, w, h);
  };
  panel('p1', 0, 160, ['INNOVATIONS', 'THROUGH THE AGES'], 0);
  panel('p2', 512, 160, ['COMPUTING MILESTONES', 'IN NUS'], 1);
  panel('p3', 0, 472, ['DESKS OF A COMPUTING', 'STUDENT — THEN AND NOW'], 2);

  // Wayfinding signs (512 x 100 each)
  const way = (key: string, y: number, title: string, sub: string, arrowUp: boolean): void => {
    const x = 512;
    g.fillStyle = '#f3f2ee';
    g.fillRect(x, y, 512, 100);
    g.fillStyle = '#ef7c00';
    g.fillRect(x, y, 14, 100);
    text(title, x + 36, y + 38, 40, 700, '#1f2a36');
    text(sub, x + 38, y + 78, 22, 500, '#5d6670');
    if (arrowUp) {
      g.fillStyle = '#1f2a36';
      g.beginPath();
      g.moveTo(x + 470, y + 22);
      g.lineTo(x + 496, y + 56);
      g.lineTo(x + 480, y + 56);
      g.lineTo(x + 480, y + 82);
      g.lineTo(x + 460, y + 82);
      g.lineTo(x + 460, y + 56);
      g.lineTo(x + 444, y + 56);
      g.closePath();
      g.fill();
    }
    rect(key, x, y, 512, 100);
  };
  way('lifts', 472, 'LIFTS', 'Level 2 · Seminar Room 1', true);
  way('stairs', 572, 'STAIRS TO LEVEL 2', 'Seminar Room 1 · Gallery', true);
  way('lab', 672, 'COMPUTER LAB', 'School of Computing', false);

  // Polished floor tile (600 mm grid) at the bottom-left
  g.fillStyle = '#d9d6cf';
  g.fillRect(0, 800, 224, 224);
  g.strokeStyle = 'rgba(120,115,105,0.35)';
  g.lineWidth = 2;
  g.strokeRect(1, 801, 222, 222);
  rect('tile', 0, 800, 224, 224);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { tex, r };
}

function makeTileTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#d6d3cc';
  g.fillRect(0, 0, 128, 128);
  let seed = 5;
  const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 160; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(160,155,145,0.25)' : 'rgba(240,238,232,0.35)';
    g.fillRect(rnd() * 128, rnd() * 128, 2 + rnd() * 5, 1 + rnd() * 2);
  }
  g.fillStyle = 'rgba(110,105,96,0.45)';
  g.fillRect(0, 0, 128, 2);
  g.fillRect(0, 0, 2, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Quad facing (nx, nz), centred at (cx, cz), bottom at y; text reads left-to-right. */
function facingQuad(b: Batch, cx: number, cz: number, y: number, nx: number, nz: number, w: number, h: number, uv: number[], color = 0xffffff): void {
  const rx = nz;
  const rz = -nx;
  const a = new THREE.Vector3(cx - (rx * w) / 2, y, cz - (rz * w) / 2);
  const bb = new THREE.Vector3(cx + (rx * w) / 2, y, cz + (rz * w) / 2);
  b.addQuad(a, bb, new THREE.Vector3(bb.x, y + h, bb.z), new THREE.Vector3(a.x, y + h, a.z), uv, color);
}

export interface Com1LobbyDoor {
  x: number;
  z: number;
  rot: number;
}

export function buildCom1Lobby(
  root: THREE.Object3D,
  carve: CanteenCarve,
  terrain: TerrainQuery,
  colliders: ColliderBox[],
  glowTargets: GlowTarget[]
): Com1LobbyDoor {
  const hall = carve.hall;
  const fy = carve.floorY;
  const ceilY = Math.min(carve.ceilY, fy + 4.6);
  const gh = (x: number, z: number): number => terrain.getGroundHeight(x, z);
  const { t0, t1, depth } = COM1_LOBBY;
  const group = new THREE.Group();
  group.name = 'com1-l1-lobby';
  root.add(group);

  const atlas = makeAtlas();
  const matSign = new THREE.MeshStandardMaterial({
    map: atlas.tex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: atlas.tex,
    emissiveIntensity: 0.3,
    roughness: 0.45,
  });
  glowTargets.push({ material: matSign, dayEmissive: 0.3, nightEmissive: 0.9 });
  const tileTex = makeTileTexture();
  const matFloor = new THREE.MeshStandardMaterial({
    map: tileTex,
    vertexColors: true,
    roughness: 0.35,
    metalness: 0.05,
    // lit-from-the-ceiling stand-in: emissive follows the tile texture so it stays pale at night
    emissive: new THREE.Color(0xffffff),
    emissiveMap: tileTex,
    emissiveIntensity: 0.1,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -8,
  });
  glowTargets.push({ material: matFloor, dayEmissive: 0.1, nightEmissive: 0.5 });
  const matCeil = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    emissive: new THREE.Color(0xd8d6d0),
    emissiveIntensity: 0.32,
  });
  glowTargets.push({ material: matCeil, dayEmissive: 0.32, nightEmissive: 0.55 });
  const matFix = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    metalness: 0.1,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.12,
  });
  // Stand-in for the ceiling lights (no real lights): emissive tinted by the vertex colour
  matFix.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n#ifdef USE_COLOR\n  totalEmissiveRadiance *= vColor.rgb;\n#endif'
    );
  };
  glowTargets.push({ material: matFix, dayEmissive: 0.12, nightEmissive: 0.45 });
  const matPanel = new THREE.MeshStandardMaterial({
    color: 0xf7f8fb,
    emissive: new THREE.Color(0xf4f6ff),
    emissiveIntensity: 0.6,
    roughness: 0.3,
  });
  glowTargets.push({ material: matPanel, dayEmissive: 0.6, nightEmissive: 1.7 });
  const matGlass = new THREE.MeshStandardMaterial({
    color: 0xa9c4cf,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const floorB = new Batch();
  const ceilB = new Batch();
  const fixB = new Batch();
  const glassB = new Batch();
  const signB = new Batch();
  addSurface(floorB, hall, () => fy + 0.012, true, new THREE.Color(0xffffff), 1 / 0.6);
  addSurface(ceilB, hall, () => ceilY, false, new THREE.Color(0xf2f1ec), 0);
  const box = (t: number, s: number, y: number, rot: number, sx: number, sy: number, sz: number, col: number): void => {
    const [x, z] = W(t, s);
    fixB.addGeo(UNIT_BOX, boxMatrix(x, y, z, rot, sx, sy, sz), col);
  };
  const collide = (id: string, t: number, s: number, rot: number, sx: number, sz: number, y0: number, y1: number): void => {
    const [x, z] = W(t, s);
    colliders.push(makeRotatedBoxCollider(`com1-l1-${id}`, x, z, rot, 0, 0, sx, sz, y0, y1));
  };

  // ---------------- Main door on the Computing Drive face, between facade columns ----------------
  const cols = perimeterSlots(carve.hostPoly, 7.2, 5.0, 0.2).map(([x, z]) => (x - AX) * UX + (z - AZ) * UZ);
  let doorT = 20.5;
  let bestGap = -1;
  for (let t = 18; t <= 23.5; t += 0.25) {
    const gap = Math.min(...cols.map((c) => Math.abs(c - t)), 99);
    if (gap >= 2.1 && Math.abs(t - 20.5) < Math.abs(doorT - 20.5) + 1e-6) {
      doorT = t;
      bestGap = gap;
    }
  }
  if (bestGap < 0) doorT = 20.5;
  const DOOR_W = 3.2;

  // ---------------- Walls: glass on the outer face, painted partitions on the cut lines ----------------
  const sign = signedAreaXZ(hall) >= 0 ? 1 : -1;
  const onCut = (p: P2): boolean => carve.cuts.some((c) => Math.abs((p[0] - c.px) * c.nx + (p[1] - c.pz) * c.nz) < 0.05);
  const glassTop = ceilY;
  hall.forEach((a, i) => {
    const b = hall[(i + 1) % hall.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.3) return;
    const ux = (b[0] - a[0]) / len;
    const uz = (b[1] - a[1]) / len;
    const nx = sign * uz;
    const nz = -sign * ux;
    if (onCut(a) && onCut(b)) {
      const p = [
        new THREE.Vector3(a[0] - nx * 0.03, fy, a[1] - nz * 0.03),
        new THREE.Vector3(b[0] - nx * 0.03, fy, b[1] - nz * 0.03),
        new THREE.Vector3(b[0] - nx * 0.03, ceilY, b[1] - nz * 0.03),
        new THREE.Vector3(a[0] - nx * 0.03, ceilY, a[1] - nz * 0.03),
      ];
      const nrm = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(p[1], p[0]), new THREE.Vector3().subVectors(p[3], p[0]));
      if (nrm.x * nx + nrm.z * nz < 0) fixB.addQuad(p[0], p[1], p[2], p[3], [0, 0, 0, 0], 0xebe7de);
      else fixB.addQuad(p[1], p[0], p[3], p[2], [0, 0, 0, 0], 0xebe7de);
      // skirting
      fixB.addGeo(UNIT_BOX, boxMatrix((a[0] + b[0]) / 2 - nx * 0.05, fy + 0.06, (a[1] + b[1]) / 2 - nz * 0.05, Math.atan2(nx, nz), len, 0.12, 0.04), 0x6b6660);
      return;
    }
    // exterior glazing; the door gap only on the edge that contains doorT
    const ta = (a[0] - AX) * UX + (a[1] - AZ) * UZ;
    const tb = (b[0] - AX) * UX + (b[1] - AZ) * UZ;
    const gaps: [number, number][] = [];
    const lo = Math.min(ta, tb);
    const hi = Math.max(ta, tb);
    if (doorT - DOOR_W / 2 > lo && doorT + DOOR_W / 2 < hi) {
      const d0 = Math.abs(doorT - ta) - DOOR_W / 2;
      gaps.push([d0, d0 + DOOR_W]);
    }
    const spans: [number, number][] = [];
    let cur = 0;
    for (const [g0, g1] of gaps) {
      spans.push([cur, g0]);
      cur = g1;
    }
    spans.push([cur, len]);
    const rot = Math.atan2(nx, nz);
    for (const [s0, s1] of spans) {
      if (s1 - s0 < 0.05) continue;
      const ax = a[0] + ux * s0;
      const az = a[1] + uz * s0;
      const bx = a[0] + ux * s1;
      const bz = a[1] + uz * s1;
      glassB.addQuad(new THREE.Vector3(ax, fy, az), new THREE.Vector3(bx, fy, bz), new THREE.Vector3(bx, glassTop, bz), new THREE.Vector3(ax, glassTop, az), [0, 0, 1, 1]);
      const L = s1 - s0;
      colliders.push(makeRotatedBoxCollider(`com1-l1-glass-${i}-${s0.toFixed(1)}`, (ax + bx) / 2, (az + bz) / 2, rot, 0, 0, L, 0.3, fy, glassTop));
      const nm = Math.max(1, Math.round(L / 1.5));
      for (let k = 0; k <= nm; k++) {
        const t = s0 + (L * k) / nm;
        fixB.addGeo(UNIT_BOX, boxMatrix(a[0] + ux * t, (fy + glassTop) / 2, a[1] + uz * t, rot, 0.08, glassTop - fy, 0.16), 0x8f979e);
      }
      fixB.addGeo(UNIT_BOX, boxMatrix((ax + bx) / 2, fy + 0.05, (az + bz) / 2, rot, L, 0.1, 0.16), 0x8f979e);
      fixB.addGeo(UNIT_BOX, boxMatrix((ax + bx) / 2, fy + 2.75, (az + bz) / 2, rot, L, 0.08, 0.14), 0x8f979e); // transom
    }
    // Opaque band from the ceiling up to the structural slab (faces outward)
    if (carve.slabTop - glassTop > 0.05) {
      const p = [
        new THREE.Vector3(a[0] + nx * 0.02, glassTop, a[1] + nz * 0.02),
        new THREE.Vector3(b[0] + nx * 0.02, glassTop, b[1] + nz * 0.02),
        new THREE.Vector3(b[0] + nx * 0.02, carve.slabTop, b[1] + nz * 0.02),
        new THREE.Vector3(a[0] + nx * 0.02, carve.slabTop, a[1] + nz * 0.02),
      ];
      const nrm = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(p[1], p[0]), new THREE.Vector3().subVectors(p[3], p[0]));
      if (nrm.x * nx + nrm.z * nz > 0) fixB.addQuad(p[0], p[1], p[2], p[3], [0, 0, 0, 0], 0xece6d9);
      else fixB.addQuad(p[1], p[0], p[3], p[2], [0, 0, 0, 0], 0xece6d9);
    }
  });

  // Door frame, glass above the door head, mat and steps down to the drive
  const [dx, dz] = W(doorT, 0);
  {
    const head = fy + 2.75;
    const [l0x, l0z] = W(doorT - DOOR_W / 2, 0);
    const [l1x, l1z] = W(doorT + DOOR_W / 2, 0);
    glassB.addQuad(new THREE.Vector3(l0x, head, l0z), new THREE.Vector3(l1x, head, l1z), new THREE.Vector3(l1x, glassTop, l1z), new THREE.Vector3(l0x, glassTop, l0z), [0, 0, 1, 1]);
    box(doorT, 0, head, ROT_OUT, DOOR_W + 0.2, 0.18, 0.22, 0x5d656c);
    for (const sd of [-1, 1]) box(doorT + (sd * DOOR_W) / 2, 0, (fy + head) / 2, ROT_OUT, 0.14, head - fy, 0.22, 0x5d656c);
    // sliding leaves standing open behind the side glass
    for (const sd of [-1, 1]) {
      const [gx, gz] = W(doorT + sd * (DOOR_W / 2 + 0.75), 0.12);
      glassB.addGeo(UNIT_BOX, boxMatrix(gx, fy + 1.35, gz, ROT_OUT, 1.5, 2.6, 0.03), 0xffffff);
    }
    box(doorT, 1.2, fy + 0.02, ROT_OUT, DOOR_W, 0.02, 1.8, 0x3a3a3c);
    let drop = fy - gh(...W(doorT, -1.6));
    for (let it = 0; it < 4; it++) {
      const ns = Math.max(1, Math.ceil(drop / 0.16));
      drop = fy - gh(...W(doorT, -(0.1 + ns * 0.32 + 0.2)));
    }
    if (drop > 0.2) {
      const nSteps = Math.ceil(drop / 0.16);
      const r = drop / nSteps;
      for (let k = 0; k < nSteps - 1; k++) {
        const s = -(0.1 + (k + 0.5) * 0.32);
        const [sx, sz] = W(doorT, s);
        const yTop = fy - (k + 1) * r;
        const yBot = Math.min(gh(sx, sz), yTop) - 0.4;
        fixB.addGeo(UNIT_BOX, boxMatrix(sx, (yTop + yBot) / 2, sz, ROT_OUT, DOOR_W + 1.6, yTop - yBot, 0.33), k % 2 ? 0xc8c3b8 : 0xd2cdc2);
        colliders.push(makeRotatedBoxCollider(`com1-l1-step-${k}`, sx, sz, ROT_OUT, 0, 0, DOOR_W + 1.6, 0.32, yBot, yTop, { isRoof: true }));
      }
    }
    // landing slab in front of the door (portal floor)
    const [lx, lz] = W(doorT, -0.05);
    fixB.addGeo(UNIT_BOX, boxMatrix(lx, fy - 0.15, lz, ROT_OUT, DOOR_W + 1.6, 0.3, 0.2), 0xd2cdc2);
  }

  // ---------------- Columns (two, flanking the entry axis) ----------------
  const colPos: [number, number][] = [
    [doorT - 4.2, 8.2],
    [doorT + 4.2, 8.2],
  ];
  for (const [t, s] of colPos) {
    box(t, s, fy + (ceilY - fy) / 2, ROT_OUT, 0.8, ceilY - fy, 0.8, 0xf1efe9);
    box(t, s, fy + 0.06, ROT_OUT, 0.84, 0.12, 0.84, 0x6b6660);
    collide(`col-${t.toFixed(1)}`, t, s, ROT_OUT, 0.84, 0.84, fy, ceilY);
  }

  // ---------------- Lifts on the back wall, facing the entrance ----------------
  const backS = depth - 0.05;
  for (const [k, t] of [doorT - 1.3, doorT + 1.3].entries()) {
    box(t, backS, fy + 1.2, ROT_OUT, 1.5, 2.4, 0.1, 0x9aa1a7); // frame
    box(t, backS - 0.04, fy + 1.1, ROT_OUT, 1.1, 2.2, 0.06, 0xc3c9ce); // doors
    box(t, backS - 0.08, fy + 1.1, ROT_OUT, 0.02, 2.2, 0.02, 0x6f777e); // centre seam
    box(t + 0.95 * (k ? 1 : -1), backS - 0.04, fy + 1.1, ROT_OUT, 0.12, 0.25, 0.03, 0x30363c); // call panel
  }
  {
    const [sx, sz] = W(doorT, backS - 0.12);
    facingQuad(signB, sx, sz, fy + 2.6, -NX, -NZ, 2.6, 2.6 * (100 / 512), atlas.r.lifts);
  }

  // ---------------- Stair to Level 2 along the back wall (rises toward +t) ----------------
  {
    const st0 = 25.4;
    const sw0 = depth - 2.2;
    const sw1 = depth - 0.2;
    const rise = ceilY - fy;
    const nSteps = Math.ceil(rise / 0.165);
    const r = rise / nSteps;
    const tread = 0.25;
    for (let k = 0; k < nSteps; k++) {
      const t = st0 + (k + 0.5) * tread;
      if (t > t1 - 0.3) break;
      const yTop = fy + (k + 1) * r;
      box(t, (sw0 + sw1) / 2, (fy + yTop) / 2, ROT_OUT, tread, yTop - fy, sw1 - sw0, k % 2 ? 0xc9c4b9 : 0xd4cfc4);
      box(t, (sw0 + sw1) / 2, yTop + 0.005, ROT_OUT, tread, 0.01, sw1 - sw0, 0x55595e); // nosing strip
    }
    const stEnd = Math.min(t1 - 0.3, st0 + nSteps * tread);
    // glass balustrade + steel handrail on the open side, rising with the flight
    const len = stEnd - st0;
    const ang = Math.atan2(rise, len);
    const [mx, mz] = W((st0 + stEnd) / 2, sw0 - 0.03);
    const hyp = Math.hypot(len, rise);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ROT_OUT, 0)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), ang));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(mx, fy + rise / 2 + 0.5, mz), q, new THREE.Vector3(hyp, 1.0, 0.03));
    glassB.addGeo(UNIT_BOX, m, 0xffffff);
    const m2 = new THREE.Matrix4().compose(new THREE.Vector3(mx, fy + rise / 2 + 1.02, mz), q, new THREE.Vector3(hyp, 0.05, 0.06));
    fixB.addGeo(UNIT_BOX, m2, 0x8f979e);
    // stairwell opening in the ceiling over the upper half of the flight
    const o0 = st0 + len * 0.45;
    const [c0x, c0z] = W(o0, sw0);
    const [c1x, c1z] = W(stEnd, sw0);
    const [c2x, c2z] = W(stEnd, sw1);
    const [c3x, c3z] = W(o0, sw1);
    const yO = ceilY - 0.015;
    fixB.addQuad(new THREE.Vector3(c0x, yO, c0z), new THREE.Vector3(c3x, yO, c3z), new THREE.Vector3(c2x, yO, c2z), new THREE.Vector3(c1x, yO, c1z), [0, 0, 0, 0], 0x1a1c1f);
    // the flight is scenery only (Level 2 is not built): block it from the floor to the ceiling
    collide('stair', (st0 + stEnd) / 2, (sw0 + sw1) / 2, ROT_OUT, len, sw1 - sw0 + 0.1, fy, ceilY);
    const [sx, sz] = W(st0 - 0.6, sw0 - 0.6);
    facingQuad(signB, sx, sz, fy + 2.45, -UX, -UZ, 2.4, 2.4 * (100 / 512), atlas.r.stairs);
    // hanging frame for the stair sign
    box(st0 - 0.6, sw0 - 0.6, (fy + 2.92 + ceilY) / 2, ROT_OUT, 0.02, ceilY - fy - 2.92, 0.02, 0x777b80);
  }

  // ---------------- Computer lab doors on the north-west partition ----------------
  for (const s of [4.2, 11.0]) {
    const t = t0 + 0.06;
    box(t, s, fy + 1.15, ROT_U, 1.9, 2.3, 0.08, 0x8b6a48); // timber double door
    box(t + 0.02, s, fy + 1.15, ROT_U, 0.03, 2.3, 0.1, 0x4a3a2c);
    box(t + 0.04, s - 0.25, fy + 1.05, ROT_U, 0.04, 0.32, 0.08, 0xb9bec3); // pull handles
    box(t + 0.04, s + 0.25, fy + 1.05, ROT_U, 0.04, 0.32, 0.08, 0xb9bec3);
    box(t + 0.02, s + 1.3, fy + 1.25, ROT_U, 0.1, 0.14, 0.04, 0x2b2f33); // card reader
    const [sx, sz] = W(t + 0.08, s);
    facingQuad(signB, sx, sz, fy + 2.5, UX, UZ, 1.8, 1.8 * (100 / 512), atlas.r.lab);
  }

  // ---------------- Computing Gallery lobby display (three sections) ----------------
  {
    // Banner on the back wall above the first two sections
    const [bx, bz] = W(12.6, depth - 0.1);
    facingQuad(signB, bx, bz, fy + 2.95, -NX, -NZ, 6.4, 1.0, atlas.r.banner);
    const panelAt = (key: string, t: number, s: number): void => {
      // freestanding display wall: timber-edged plinth, face toward the entrance
      box(t, s + 0.12, fy + 1.3, ROT_OUT, 3.6, 2.6, 0.22, 0xe6e2da);
      box(t, s + 0.12, fy + 0.06, ROT_OUT, 3.7, 0.12, 0.3, 0x3a3631);
      const [px, pz] = W(t, s);
      facingQuad(signB, px, pz, fy + 0.55, -NX, -NZ, 3.4, 3.4 * (312 / 512), atlas.r[key]);
      collide(`panel-${key}`, t, s + 0.12, ROT_OUT, 3.7, 0.3, fy, fy + 2.6);
    };
    panelAt('p1', 10.8, 10.6);
    panelAt('p2', 14.8, 10.6);
    panelAt('p3', 29.2, 10.2);
    // glass display cases in front of sections 1 and 2 (contents generic)
    for (const [t, col] of [
      [10.8, 0xb8ab8e],
      [14.8, 0x4c5560],
    ] as [number, number][]) {
      box(t, 8.4, fy + 0.45, ROT_OUT, 1.3, 0.9, 0.8, 0xf2f0eb);
      box(t, 8.4, fy + 0.91, ROT_OUT, 1.34, 0.02, 0.84, 0x3a3631);
      box(t - 0.3, 8.4, fy + 1.05, ROT_OUT, 0.4, 0.26, 0.3, col);
      box(t + 0.28, 8.35, fy + 0.97, ROT_OUT, 0.36, 0.1, 0.24, 0x2f3338);
      const [gx, gz] = W(t, 8.4);
      glassB.addGeo(UNIT_BOX, boxMatrix(gx, fy + 1.18, gz, ROT_OUT, 1.3, 0.52, 0.8), 0xffffff);
      collide(`case-${t}`, t, 8.4, ROT_OUT, 1.34, 0.84, fy, fy + 1.44);
    }
    // "Desks of a computing student — then and now": two desks in front of section 3
    const desk = (t: number, now: boolean): void => {
      const s = 6.4;
      box(t, s, fy + 0.74, ROT_OUT, 1.4, 0.04, 0.7, now ? 0xe9e6df : 0x8b6a48);
      for (const lx of [-0.62, 0.62]) for (const lz of [-0.28, 0.28]) box(t + lx, s + lz, fy + 0.36, ROT_OUT, 0.05, 0.72, 0.05, now ? 0x9aa1a7 : 0x5a4330);
      if (!now) {
        box(t - 0.1, s + 0.1, fy + 0.98, ROT_OUT, 0.42, 0.36, 0.42, 0xcfc6b0); // CRT body
        box(t - 0.1, s - 0.11, fy + 0.99, ROT_OUT, 0.32, 0.26, 0.01, 0x2c3a3a); // screen
        box(t - 0.1, s - 0.22, fy + 0.77, ROT_OUT, 0.46, 0.03, 0.16, 0xd6ceb9); // keyboard
        box(t + 0.45, s + 0.05, fy + 0.8, ROT_OUT, 0.2, 0.08, 0.28, 0x2d4f8a); // ring binder
      } else {
        box(t, s - 0.05, fy + 0.77, ROT_OUT, 0.34, 0.02, 0.24, 0x3a4048); // laptop base
        const [lx, lz] = W(t, s + 0.07);
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ROT_OUT, 0)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.3));
        fixB.addGeo(UNIT_BOX, new THREE.Matrix4().compose(new THREE.Vector3(lx, fy + 0.89, lz), q, new THREE.Vector3(0.34, 0.24, 0.015)), 0x3a4048);
        box(t + 0.4, s - 0.1, fy + 0.77, ROT_OUT, 0.08, 0.01, 0.15, 0x111214); // phone
      }
      box(t, s - 0.55, fy + 0.45, ROT_OUT, 0.46, 0.06, 0.44, now ? 0x2b2f33 : 0x6e5a40); // chair seat
      box(t, s - 0.78, fy + 0.72, ROT_OUT, 0.44, 0.5, 0.05, now ? 0x2b2f33 : 0x6e5a40);
      box(t, s - 0.55, fy + 0.21, ROT_OUT, 0.06, 0.42, 0.06, 0x55595e);
      collide(`desk-${now ? 'now' : 'then'}`, t, s - 0.15, ROT_OUT, 1.45, 1.4, fy, fy + 1.0);
    };
    desk(27.8, false);
    desk(30.6, true);
    // low rope stanchions around the desks
    for (const t of [26.6, 29.2, 31.8]) box(t, 4.9, fy + 0.45, ROT_OUT, 0.08, 0.9, 0.08, 0xb9a36a);
    box(29.2, 4.9, fy + 0.82, ROT_OUT, 5.2, 0.04, 0.04, 0x7a1f24);
  }

  // ---------------- Ceiling light panels ----------------
  {
    const pts: P2[] = [];
    for (let t = t0 + 1.8; t < t1 - 1; t += 3.6) {
      for (let s = 1.8; s < depth - 1; s += 3.2) {
        if (t > 26 && s > depth - 2.6) continue; // stairwell
        const [x, z] = W(t, s);
        if (pointInPoly(x, z, hall)) pts.push([x, z]);
      }
    }
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 0.04, 0.6), matPanel, pts.length);
    const m = new THREE.Matrix4();
    pts.forEach(([x, z], i) => im.setMatrixAt(i, m.makeRotationY(ROT_OUT).setPosition(x, ceilY - 0.02, z)));
    group.add(im);
  }

  const add = (b: Batch, mat: THREE.Material, opts: { shadow?: boolean; order?: number } = {}): void => {
    if (b.empty) return;
    const mesh = new THREE.Mesh(b.build(), mat);
    mesh.receiveShadow = true;
    mesh.castShadow = !!opts.shadow;
    if (opts.order) mesh.renderOrder = opts.order;
    group.add(mesh);
  };
  add(floorB, matFloor);
  add(ceilB, matCeil);
  add(fixB, matFix, { shadow: true });
  add(signB, matSign);
  add(glassB, matGlass, { order: 2 });

  return { x: dx, z: dz, rot: ROT_OUT };
}
