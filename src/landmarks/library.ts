import * as THREE from 'three';
import type { ColliderBox, TerrainQuery, WorldData } from '../types';
import { Batch, UNIT_BOX, addSurface, boxMatrix, type CanteenCarve } from './canteens';
import { addExtrudedPoly, cleanPoly, clipPolyHalfPlane, createExtrudedPolygonGeo, makeRotatedBoxCollider, pointInPoly, signedAreaXZ, type GlowTarget } from './geom';

/**
 * Central Library Level 1 — walk-in interior carved out of the CLB main block (carve key
 * 'clb-l1', see canteens.ts CARVE_DEFS and central.ts buildClbBlock).
 *
 * Sourced (NUS Libraries "Guide to Central Library" map, lib.nus.edu.sg/learning/gen_pub/
 * outreach/cl/CLMap_2024.pdf, Level 1 page, PDF dated Feb 2026; OSM nodes in and around w54583490):
 *  - Level 1 ends at the CL Forum glass wall: the map draws the "Library Main Entrance (facing CL
 *    Forum)" and the "Library Entrance (facing Kent Ridge Crescent)" on one straight wall, and the
 *    OSM entrance nodes (-361, 9) main and (-397, -4) sit on one line along the block's frame
 *    (v = 125); south of it is the open Forum (cut in canteens.ts CARVE_DEFS 'clb-l1').
 *  - near the KRC entrance: Lift Lobby (OSM highway=elevator at (-376, -7)), Staircase 6 (colour
 *    coded yellow), Community Art Space and a Book Drop "Available 24/7"; a Piano on the Forum
 *    wall; Restrooms + Water Dispensers mid-floor; Reserved Books & Readings (RBR) at the far
 *    (north-west) end; gantries + Service Desk between the foyer and the library floor.
 *  - East arm (toward the "facing park" entrance): dug into DTM 1-5 m above the floor (terrain cut
 *    in canteens.ts), with the main gantry line + Service Desk east of Staircase 6 as the map draws
 *    them; the RBR-side gantry stays across the corridor to the north lobe.
 *  - The v = 125 wall is glazed onto the open CL Forum (buildClbForum below) with the "Library
 *    Main Entrance (facing CL Forum)" door at the OSM entrance=main node (-361, 9).
 *  - North of the east arm the floor runs on into the Chinese Library block (w140087374, merged
 *    into the host in central.ts; its part north of v 69 is carve 'clb-l1-ne'), as the map draws
 *    it: open floor, the CALR's two rooms (CLB-01-05A/B, 40 seats + 4 TVs per nus.libcal.com/space/
 *    53051) in the north-west corner beside the RBR, NUS Co-op opening off the floor on the east.
 *  - Anna's x Union (the CL map 2024 L1 page draws it walled off from the library floor at the
 *    block's east end; built below, see CAFE_*).
 *  - "Library Entrance (facing park)": the CL map 2024 L1 page draws it (with an Exit sign) in the
 *    east wall of the footprint's notch west of the cafe, opening east; the notch is dug down to
 *    the cafe's sunken court (CAFE_COURT), so the door opens level onto it (see PARK_DOOR).
 * Look from Commons interior photos (references/clb-forum/ref_02-04, 2024): carpeted open
 * study floor with square white columns banded at desk height, long rectangular ceiling light
 * panels, dark tables with blue and maroon tub chairs; green steel shelving with timber end
 * panels.
 * Low confidence: positions/sizes taken off the schematic map, the floor height (23 m DTM), the
 * ceiling height, lift/stair/restroom/art-space/book-drop looks (generic).
 */

type P2 = [number, number];

/** OSM entrance node "Library Entrance (facing Kent Ridge Crescent)" (entrance=yes, wheelchair). */
const KRC_ENTRANCE: P2 = [-397, -4];
/** OSM highway=elevator node inside the block: the Level 1 lift lobby. */
const LIFT_NODE: P2 = [-376, -7];
/** Frame v of the RBR-side gantry line between the foyer and the north lobe (low confidence). */
const GANTRY_V = 99;
/**
 * Frame u of the foyer's east side: Staircase 6 and the Community Art Space wall stand on it
 * (this was the hall's east end before the east arm was dug in).
 */
const FOYER_EAST_U = -350;
/**
 * Frame u of the main gantry line across the east arm, with the Service Desk at its north end
 * (CL map 2024: ~5 m east of Staircase 6, ~15 m east of the lift lobby; low confidence).
 */
const GANTRY_U = -345;
/** OSM entrance=main node "Library Main Entrance (facing CL Forum)". */
const MAIN_ENTRANCE: P2 = [-361, 9];
const DOOR_W_MAIN = 3.0;
/** CL Forum / L1 amenity nodes (OSM API pull 2026-12-14). */
const OSM_ATM: P2 = [-384.17, 17.18]; // n1534859239 amenity=atm operator=POSB
const OSM_VEND_SNACK: P2 = [-388.87, 15.61]; // n5936531504 vending=drinks;food;books
const OSM_VEND_KIT: P2 = [-375.27, 20.03]; // n9326540667 vending=covid-19_test_kit
const OSM_VEND_SANDWICH: P2 = [-371.09, 21.2]; // n9326540668 vending=sandwich
const OSM_PHOTO_BOOTH: P2 = [-356.9, 5.69]; // n3445966846 amenity=photo_booth (inside the L1 glass wall)
const ATLAS_H = 1984;
/**
 * Anna's x Union (The Soup Spoon), the cafe at the block's east tip. Sourced: OSM node
 * n8415404623 (amenity=cafe, air_conditioning=yes, outdoor_seating=yes; "Maxx Coffee" in v1 2021,
 * renamed Dec 2024) at (-335.05, 4.6) = frame (-315.3, 113.3), inside the tip; OSM entrance node
 * n11145601670 on the tip's south face; OSM way w1202236356 (covered=yes, leisure=outdoor_seating,
 * note "for the cafe") along that face, frame u -323.8..-308.9, v 121.1..124.1; NUS Co-op (n10571950597)
 * and toilets (n11252779752) next to it are tagged level=0 (= Level 1); the CL map 2024 L1 page
 * draws "Anna's x Union" beyond a solid wall at the floor's east end (frame u ~ -325, the
 * footprint's notch line); UCI lists it at "Forum", Mon-Fri 8.30am-6pm, halal certified.
 * Low confidence: the counter / table layout, the look, and the sunken court: the 23 m DTM puts
 * the ground outside ~3.5-5 m above Level 1, so the seating strip and the footway along the east
 * face (OSM w1010906807, layer=-1) are dug down to the floor with steps up north along the face.
 */
const CAFE_WALL_U = -325.2;
const CAFE_DOOR: P2 = [-335.72, 11.73]; // n11145601670 entrance=yes
/** Seating strip (OSM w1202236356) + the strip of footway along the east face, frame coords. */
const CAFE_COURT = { u0: -323.8, u1: -304.6, v0: 121.1, v1: 124.1, faceV: 118.6, stairU: -307.7, stairV: 121.0 };
/**
 * The footprint's notch between the library's east wall (frame u -325.2 in OSM, -326.8 on the
 * inset L1 wall) and the cafe tip (u -317.4 / -315.8 inset), v 117.5 (115.9 inset) southward: open
 * to the court. The CL map 2024 L1 page draws "Library Entrance (facing park)" here, a door in the
 * notch's west wall opening east, near its north end (Exit sign). Dug down with the court, so the
 * door opens level onto it (the court level itself is low confidence, see CAFE_COURT).
 */
const NOTCH = { w: -326.85, n: 115.85, e: -315.8, wallJogV: 120.29 };
/** Frame point the park door is snapped to (map: north part of the notch's west wall). */
const PARK_DOOR_UV: P2 = [-326.8, 117.5];
/**
 * Frame v of the east arm's old north wall (the Chinese Library block's south wall, v 96.3, plus
 * the 1.6 m colonnade inset): the Service Desk stays against this line.
 */
const EAST_ARM_NORTH_V = 97.9;
/** Frame u of the west lobe's old east wall (the Chinese Library block's west wall, inset). */
const RBR_EAST_U = -351.5;
/**
 * North-east part (Chinese Library block), CL map 2024 Level 1 (schematic, low confidence):
 * the CALR fills the north-west corner beside the RBR (two rooms CLB-01-05A/B, 40 seats and
 * 4 TVs per nus.libcal.com/space/53051), NUS Co-op opens off the floor on the east side.
 */
const CALR_V1 = 58.5;
const CALR_SPLIT_U = -339.7;
const CALR_DOORS: [number, number][] = [[-348.4, -347.0], [-338.4, -337.0]];
const COOP_U = -329.5;
const COOP_V0 = 60;
const COOP_V1 = 94;
const COOP_DOOR: [number, number] = [77, 86];

interface Frame {
  ox: number;
  oz: number;
  ux: number;
  uz: number;
}

/** Dominant wall direction of a footprint (length-weighted, modulo 90 degrees). */
function dominantFrame(poly: P2[]): Frame {
  let sx = 0;
  let sz = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 1e-3) continue;
    const ang = Math.atan2(dz, dx) * 4; // fold modulo 90 degrees
    sx += Math.cos(ang) * len;
    sz += Math.sin(ang) * len;
  }
  const a = Math.atan2(sz, sx) / 4;
  let cx = 0;
  let cz = 0;
  for (const [x, z] of poly) {
    cx += x;
    cz += z;
  }
  return { ox: cx / poly.length, oz: cz / poly.length, ux: Math.cos(a), uz: Math.sin(a) };
}

function distToEdges(x: number, z: number, poly: P2[]): number {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i];
    const [bx, bz] = poly[(i + 1) % poly.length];
    const dx = bx - ax;
    const dz = bz - az;
    const l2 = dx * dx + dz * dz || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
}

/** Same placement as geom.addPerimeterInstances (so doors can dodge the facade columns). */
export function perimeterSlots(poly: P2[], spacing: number, minEdgeLen: number, outOffset: number): P2[] {
  const pts = cleanPoly(poly, 0.2);
  const sign = signedAreaXZ(pts) >= 0 ? 1 : -1;
  const out: P2[] = [];
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % pts.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < minEdgeLen) continue;
    const nx = (sign * dz) / len;
    const nz = (-sign * dx) / len;
    const count = Math.max(1, Math.floor(len / spacing));
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count;
      out.push([x1 + dx * t + nx * outOffset, z1 + dz * t + nz * outOffset]);
    }
  }
  return out;
}

// --------------------------------------------------------------------------- textures

function makeCarpetTexture(): THREE.CanvasTexture {
  // Grey-taupe broadloom with darker staggered "brick" flecks (ref_02)
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#8c8377';
  g.fillRect(0, 0, 256, 256);
  let seed = 7;
  const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) {
    const w = 10 + rnd() * 26;
    const x = Math.floor(rnd() * 256);
    const y = Math.floor(rnd() * 64) * 4;
    const t = rnd();
    g.fillStyle = t < 0.45 ? 'rgba(70,64,57,0.55)' : t < 0.8 ? 'rgba(168,160,148,0.5)' : 'rgba(110,103,94,0.6)';
    g.fillRect(x, y, w, 3);
    if (x + w > 256) g.fillRect(x - 256, y, w, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** One atlas: book spines (shelf faces), green steel, timber, and the sign panels. */
interface LibAtlas {
  tex: THREE.CanvasTexture;
  books: number[];
  green: number[];
  wood: number[];
  signs: Record<string, number[]>;
}

const FONT = '"Archivo", "Helvetica Neue", Arial, sans-serif';

function makeAtlas(): LibAtlas {
  const W = 1024;
  const H = ATLAS_H;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const rect = (x: number, y: number, w: number, h: number): number[] => [
    (x + 1) / W,
    1 - (y + h - 1) / H,
    (x + w - 1) / W,
    1 - (y + 1) / H,
  ];
  // Book shelf face: 5 shelves of spines on a green carcass (one shelf unit, 512x512)
  g.fillStyle = '#2f6b3a';
  g.fillRect(0, 0, 512, 512);
  let seed = 11;
  const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const spine = ['#1d3d73', '#7a1f24', '#d9d2c0', '#2c2c2c', '#c98a2a', '#3b6e8f', '#e7e2d3', '#5a7d3a', '#b0412e', '#f0c94a', '#6c4a8a'];
  for (let s = 0; s < 5; s++) {
    const y0 = 8 + s * 100;
    g.fillStyle = '#1e4a28';
    g.fillRect(0, y0 + 86, 512, 14); // shelf lip
    let x = 6;
    while (x < 500) {
      const w = 6 + Math.floor(rnd() * 10);
      const h = 58 + Math.floor(rnd() * 26);
      if (rnd() < 0.06) {
        x += w + 8; // gap
        continue;
      }
      g.fillStyle = spine[Math.floor(rnd() * spine.length)];
      g.fillRect(x, y0 + 86 - h, Math.min(w, 506 - x), h);
      g.fillStyle = 'rgba(255,255,255,0.55)';
      g.fillRect(x + 1, y0 + 86 - h + 8, Math.max(1, w - 3), 2);
      if (rnd() < 0.7) {
        g.fillStyle = '#f5f1e6';
        g.fillRect(x + 1, y0 + 72, Math.max(1, w - 2), 8); // call-number label
      }
      x += w + 1;
    }
  }
  const books = rect(0, 0, 512, 512);
  g.fillStyle = '#2f6b3a';
  g.fillRect(512, 0, 64, 64);
  const green = rect(516, 4, 56, 56);
  // Timber end panel (light oak, vertical grain)
  const wg = g.createLinearGradient(576, 0, 640, 0);
  wg.addColorStop(0, '#c9954f');
  wg.addColorStop(0.5, '#d9a865');
  wg.addColorStop(1, '#c48d48');
  g.fillStyle = wg;
  g.fillRect(576, 0, 64, 256);
  g.strokeStyle = 'rgba(120,80,30,0.25)';
  for (let i = 0; i < 10; i++) {
    g.beginPath();
    g.moveTo(580 + i * 6, 0);
    g.lineTo(582 + i * 6, 256);
    g.stroke();
  }
  const wood = rect(578, 2, 60, 252);

  const signs: Record<string, number[]> = {};
  const sign = (key: string, y: number, h: number, draw: (w: number, h: number) => void): void => {
    g.save();
    g.translate(0, y);
    draw(W, h);
    g.restore();
    signs[key] = rect(0, y, W, h);
  };
  // Entrance lettering: NUS orange rule + white caps on dark grey
  sign('entrance', 520, 160, (w, h) => {
    g.fillStyle = '#2b2f33';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ef7c00';
    g.fillRect(0, h - 14, w, 14);
    g.fillStyle = '#ffffff';
    g.font = `700 74px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('CENTRAL LIBRARY', w / 2, h * 0.38);
    g.fillStyle = '#c9cdd1';
    g.font = `500 34px ${FONT}`;
    g.fillText('NUS LIBRARIES  ·  LEVEL 1', w / 2, h * 0.74);
  });
  const hanging = (key: string, y: number, title: string, sub: string): void =>
    sign(key, y, 100, (w, h) => {
      g.fillStyle = '#f3f2ee';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#003d7c';
      g.fillRect(0, 0, 18, h);
      g.fillStyle = '#1f2a36';
      g.font = `700 50px ${FONT}`;
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(title, 44, h * 0.4);
      g.fillStyle = '#5d6670';
      g.font = `500 26px ${FONT}`;
      g.fillText(sub, 46, h * 0.8);
    });
  hanging('desk', 690, 'SERVICE DESK', 'Loans · Returns · Enquiries');
  hanging('rbr', 800, 'RESERVED BOOKS & READINGS', 'RBR collection');
  hanging('study', 910, 'COLLABORATIVE STUDY AREA', 'Discussion welcome · Level 1');
  hanging('lift', 1020, 'LIFT LOBBY', 'Lifts to upper levels');
  hanging('art', 1240, 'COMMUNITY ART SPACE', 'Level 1');
  hanging('restroom', 1350, 'RESTROOMS', 'Water dispensers');
  // Staircase 6 is colour-coded yellow on the CL map
  sign('stair6', 1130, 100, (w, h) => {
    g.fillStyle = '#f2c200';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#1f2a36';
    g.font = `700 54px ${FONT}`;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText('STAIRCASE 6', 44, h * 0.42);
    g.font = `500 26px ${FONT}`;
    g.fillText('Yellow', 46, h * 0.82);
  });
  sign('bookdrop', 1460, 70, (w, h) => {
    g.fillStyle = '#ef7c00';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff';
    g.font = `700 44px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('BOOK DROP  ·  AVAILABLE 24/7', w / 2, h * 0.52);
  });
  hanging('calr', 1540, 'CALR', 'Collaborative & Active Learning Room  ·  CLB-01-05A / 05B');
  // Shop fascia: plain lettering (no logo)
  sign('coop', 1650, 100, (w, h) => {
    g.fillStyle = '#003d7c';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ef7c00';
    g.fillRect(0, h - 10, w, 10);
    g.fillStyle = '#ffffff';
    g.font = `700 58px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('NUS CO-OP', w / 2, h * 0.46);
  });
  // Cafe fascia + menu board: plain lettering (no logos); name from OSM/UCI, menu sections from
  // the outlet's delivery listing (soups, sandwiches, Anna's loaves, coffee & teas)
  sign('annas', 1760, 100, (w, h) => {
    g.fillStyle = '#1f1d1b';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#f3ead8';
    g.font = `700 54px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText("ANNA'S  x  UNION", w / 2, h * 0.4);
    g.fillStyle = '#c9b28a';
    g.font = `500 24px ${FONT}`;
    g.fillText('THE SOUP SPOON  ·  HALAL CERTIFIED', w / 2, h * 0.8);
  });
  sign('annasmenu', 1870, 100, (w, h) => {
    g.fillStyle = '#2a2724';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#f3ead8';
    g.font = `700 36px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('SOUPS  ·  SANDWICHES  ·  LOAVES  ·  COFFEE & TEA', w / 2, h * 0.4);
    g.fillStyle = '#c9b28a';
    g.font = `500 24px ${FONT}`;
    g.fillText('MON - FRI  8.30AM - 6.00PM', w / 2, h * 0.78);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { tex, books, green, wood, signs };
}

/** Box with per-face UV rects (front/back = ±Z local, sides = ±X, top/bottom = ±Y). */
function addUvBox(
  b: Batch,
  cx: number,
  cy: number,
  cz: number,
  rot: number,
  sx: number,
  sy: number,
  sz: number,
  faces: { front: number[]; back: number[]; side: number[]; top: number[] }
): void {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  // local (x, z) -> world; Three's rotation.y: x' = x cos + z sin, z' = -x sin + z cos
  const P = (lx: number, ly: number, lz: number): THREE.Vector3 =>
    new THREE.Vector3(cx + lx * c + lz * s, cy + ly, cz - lx * s + lz * c);
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;
  // +Z (front)
  b.addQuad(P(-hx, -hy, hz), P(hx, -hy, hz), P(hx, hy, hz), P(-hx, hy, hz), faces.front);
  // -Z (back)
  b.addQuad(P(hx, -hy, -hz), P(-hx, -hy, -hz), P(-hx, hy, -hz), P(hx, hy, -hz), faces.back);
  // +X
  b.addQuad(P(hx, -hy, hz), P(hx, -hy, -hz), P(hx, hy, -hz), P(hx, hy, hz), faces.side);
  // -X
  b.addQuad(P(-hx, -hy, -hz), P(-hx, -hy, hz), P(-hx, hy, hz), P(-hx, hy, -hz), faces.side);
  // top
  b.addQuad(P(-hx, hy, hz), P(hx, hy, hz), P(hx, hy, -hz), P(-hx, hy, -hz), faces.top);
}

// --------------------------------------------------------------------------- geometry kits

function colouredGeo(build: (b: Batch) => void): THREE.BufferGeometry {
  const b = new Batch();
  build(b);
  return b.build();
}

/** Study table (1.6 x 0.9 m, dark top on a pedestal) with four tub chairs, local +Z = long side. */
function makeStudySetGeo(chair: number): THREE.BufferGeometry {
  return colouredGeo((b) => {
    b.addGeo(UNIT_BOX, boxMatrix(0, 0.74, 0, 0, 1.6, 0.04, 0.9), 0x4a3b33);
    b.addGeo(UNIT_BOX, boxMatrix(0, 0.37, 0, 0, 0.12, 0.72, 0.12), 0x2a2a2c);
    b.addGeo(UNIT_BOX, boxMatrix(0, 0.015, 0, 0, 0.62, 0.03, 0.62), 0x2a2a2c);
    for (const sx of [-0.42, 0.42]) {
      for (const sz of [-1, 1]) {
        const z = sz * 0.78;
        b.addGeo(UNIT_BOX, boxMatrix(sx, 0.44, z, 0, 0.5, 0.1, 0.48), chair); // seat
        b.addGeo(UNIT_BOX, boxMatrix(sx, 0.72, z + sz * 0.24, 0, 0.52, 0.56, 0.08), chair); // back
        b.addGeo(UNIT_BOX, boxMatrix(sx, 0.2, z, 0, 0.38, 0.4, 0.34), 0x5b3b2a); // timber legs block
      }
    }
  });
}

/** Square white column with the beige power-socket band at desk height (ref_02). */
function makeColumnGeo(h: number): THREE.BufferGeometry {
  return colouredGeo((b) => {
    b.addGeo(UNIT_BOX, boxMatrix(0, h / 2, 0, 0, 0.9, h, 0.9), 0xf1f0ec);
    b.addGeo(UNIT_BOX, boxMatrix(0, 0.82, 0, 0, 0.94, 0.26, 0.94), 0xcdbfa6);
    b.addGeo(UNIT_BOX, boxMatrix(0, 0.05, 0, 0, 0.93, 0.1, 0.93), 0x6d6a66);
  });
}

// --------------------------------------------------------------------------- builder

export function buildClbInterior(
  root: THREE.Object3D,
  carve: CanteenCarve,
  world: WorldData,
  terrain: TerrainQuery,
  colliders: ColliderBox[],
  glowTargets: GlowTarget[],
  facadeColumns: P2[],
  forum: CanteenCarve | null = null,
  ne: CanteenCarve | null = null
): void {
  const hall = carve.hall;
  const neHall = ne && ne.hall.length >= 3 ? ne.hall : null;
  const fy = carve.floorY;
  const ceilY = Math.min(carve.ceilY, fy + 3.9);
  const gh = (x: number, z: number): number => terrain.getGroundHeight(x, z);
  const group = new THREE.Group();
  group.name = 'clb-l1-interior';
  root.add(group);

  const F = dominantFrame(carve.framePoly ?? carve.hostPoly);
  const vx = -F.uz;
  const vz = F.ux;
  const toL = (x: number, z: number): P2 => [(x - F.ox) * F.ux + (z - F.oz) * F.uz, (x - F.ox) * vx + (z - F.oz) * vz];
  const toW = (u: number, v: number): P2 => [F.ox + F.ux * u + vx * v, F.oz + F.uz * u + vz * v];
  const frameRot = Math.atan2(-F.uz, F.ux); // rotation.y that maps local +X onto (ux, uz)
  // Absolute frame coords (rotation about the world origin): the CL-map anchors below and the
  // carve cuts in canteens.ts are written in these (u = 'east', v = 'south' along the walls).
  const A = (x: number, z: number): P2 => [x * F.ux + z * F.uz, -x * F.uz + z * F.ux];
  const WA = (u: number, v: number): P2 => [u * F.ux - v * F.uz, u * F.uz + v * F.ux];
  // Anna's x Union court (CAFE_COURT): register the dug-down ground first, since the glazing and
  // door code below sample the ground outside the walls.
  const CC = CAFE_COURT;
  const cafeOn = pointInPoly(...WA(-312.5, 112), hall);
  let cafeStairN = 0;
  let cafeStairR = 0;
  let cafeCourtUV: P2[] = [];
  if (cafeOn) {
    const su = (CC.stairU + CC.u1) / 2;
    const riseAt = (n: number): number => gh(...WA(su, CC.stairV - n * 0.3 - 0.8)) - fy;
    let n = 10;
    for (let it = 0; it < 5; it++) n = Math.max(0, Math.min(40, Math.ceil(riseAt(n) / 0.165)));
    if (riseAt(n) > 0.2 && n > 0) {
      cafeStairN = n;
      cafeStairR = riseAt(n) / n;
    }
    const vTop = CC.stairV - cafeStairN * 0.3;
    cafeCourtUV = [
      [CC.u0, CC.v1],
      [CC.u0, CC.v0],
      [NOTCH.w, CC.v0],
      [NOTCH.w, NOTCH.wallJogV],
      [NOTCH.w, NOTCH.n],
      [NOTCH.e, NOTCH.n],
      [NOTCH.e, CC.faceV],
      [CC.stairU, CC.faceV],
      [CC.stairU, vTop],
      [CC.u1, vTop],
      [CC.u1, CC.v1],
    ];
    terrain.addTerrainCuts?.([{ poly: cafeCourtUV.map(([u, v]) => WA(u, v)), y: fy - 0.04 }]);
    // The pad takes in the stair too: its tread colliders carry the player up from the court
    // floor (with the DTM left under it, the player rode the slope ~4 m above the lower treads)
    terrain.addGroundPads?.([{ poly: cafeCourtUV.map(([u, v]) => WA(u, v)), y: fy }]);
  }
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const [x, z] of hall) {
    const [u, v] = toL(x, z);
    minU = Math.min(minU, u);
    maxU = Math.max(maxU, u);
    minV = Math.min(minV, v);
    maxV = Math.max(maxV, v);
  }
  // (hall-only extent: the RBR shelves and the table grid's phase are laid out from it)
  const h1MinV = minV;
  const h1MaxV = maxV;
  for (const [x, z] of neHall ?? []) {
    const [u, v] = toL(x, z);
    minU = Math.min(minU, u);
    maxU = Math.max(maxU, u);
    minV = Math.min(minV, v);
    maxV = Math.max(maxV, v);
  }
  // The seam between this hall and the north-east part (ne cut 0, east of ne cut 1) is open floor:
  // edges along it are no walls. Returns the part of edge a-b that is a real wall (or null).
  const sdc = (c: { px: number; pz: number; nx: number; nz: number }, p: P2): number => (p[0] - c.px) * c.nx + (p[1] - c.pz) * c.nz;
  const wallPart = (a: P2, b: P2, isNe: boolean): [P2, P2] | null => {
    if (!neHall || !ne) return [a, b];
    const [s0, s1] = ne.cuts;
    if (Math.abs(sdc(s0, a)) > 0.05 || Math.abs(sdc(s0, b)) > 0.05) return [a, b];
    if (isNe) return null;
    const da = sdc(s1, a);
    const db = sdc(s1, b);
    if (da >= -0.05 && db >= -0.05) return null;
    if (da <= 0 && db <= 0) return [a, b];
    const t = da / (da - db);
    const m: P2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    return da < 0 ? [a, m] : [m, b];
  };
  const wallSegs: [P2, P2][] = [];
  for (const [h, isNe] of [[hall, false], ...(neHall ? [[neHall, true]] : [])] as [P2[], boolean][]) {
    h.forEach((a, i) => {
      const seg = wallPart(a, h[(i + 1) % h.length], isNe);
      if (seg) wallSegs.push(seg);
    });
  }
  const distToWalls = (x: number, z: number): number => {
    let best = Infinity;
    for (const [[ax, az], [bx, bz]] of wallSegs) {
      const dx = bx - ax;
      const dz = bz - az;
      const l2 = dx * dx + dz * dz || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
    }
    return best;
  };
  const inside = (x: number, z: number, margin: number): boolean =>
    (pointInPoly(x, z, hall) || (!!neHall && pointInPoly(x, z, neHall))) && (margin <= 0 || distToWalls(x, z) >= margin);

  const atlas = makeAtlas();
  const matAtlas = new THREE.MeshStandardMaterial({ map: atlas.tex, roughness: 0.7, metalness: 0.05 });
  const matSign = new THREE.MeshStandardMaterial({
    map: atlas.tex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: atlas.tex,
    emissiveIntensity: 0.3,
    roughness: 0.4,
  });
  glowTargets.push({ material: matSign, dayEmissive: 0.3, nightEmissive: 0.9 });
  const carpet = makeCarpetTexture();
  const matFloor = new THREE.MeshStandardMaterial({
    map: carpet,
    vertexColors: true,
    roughness: 0.95,
    emissive: new THREE.Color(0x3c3832),
    emissiveIntensity: 0.3,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -8,
  });
  // Deep plan: the floor mostly sees the lit ceiling, not the sky
  glowTargets.push({ material: matFloor, dayEmissive: 0.3, nightEmissive: 0.65 });
  const matCeil = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    emissive: new THREE.Color(0xd8d6d0),
    emissiveIntensity: 0.32,
  });
  glowTargets.push({ material: matCeil, dayEmissive: 0.32, nightEmissive: 0.55 });
  const matFix = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.6,
    metalness: 0.08,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.12,
  });
  // Stand-in for the ceiling panels' light (no real lights): emissive tinted by the vertex
  // colour so furniture keeps its colours at night instead of going black.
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
  const atlasB = new Batch();
  const signB = new Batch();
  const keepouts: P2[][] = [];
  const inKeepout = (x: number, z: number): boolean => keepouts.some((k) => pointInPoly(x, z, k));
  const rectW = (u0: number, v0: number, u1: number, v1: number): P2[] => [toW(u0, v0), toW(u1, v0), toW(u1, v1), toW(u0, v1)];

  for (const h of neHall ? [hall, neHall] : [hall]) {
    addSurface(floorB, h, () => fy + 0.012, true, new THREE.Color(0xffffff), 1 / 2.4);
    addSurface(ceilB, h, () => ceilY, false, new THREE.Color(0xf2f1ec), 0);
  }

  // ---------------- Glazed outer walls, doors and steps (Kent Ridge Crescent side) ----------------
  const sign = signedAreaXZ(hall) >= 0 ? 1 : -1;
  const onCut = (p: P2): boolean => carve.cuts.some((c) => Math.abs((p[0] - c.px) * c.nx + (p[1] - c.pz) * c.nz) < 0.05);
  // The cut against the open CL Forum is the glazed Forum wall (with the main entrance)
  const fc = forum?.cuts[0];
  const onForumWall = (p: P2): boolean => !!fc && Math.abs((p[0] - fc.px) * fc.nx + (p[1] - fc.pz) * fc.nz) < 0.05;
  const blockers = world.buildings
    .filter((b) => b.height >= 5 && b.id !== 'w54583490')
    .map((b) => b.poly as P2[])
    .filter((bp) => bp.some(([x, z]) => Math.abs(x - F.ox) < 140 && Math.abs(z - F.oz) < 140));
  interface Edge { a: P2; b: P2; len: number; nx: number; nz: number; ext: boolean; ne?: boolean }
  const edges: Edge[] = hall.map((a, i) => {
    const b = hall[(i + 1) % hall.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = len > 1e-6 ? (sign * (b[1] - a[1])) / len : 0;
    const nz = len > 1e-6 ? (-sign * (b[0] - a[0])) / len : 0;
    return { a, b, len, nx, nz, ext: len > 0.3 && (!(onCut(a) && onCut(b)) || (onForumWall(a) && onForumWall(b))) };
  });
  // North-east part (Chinese Library block): its outer walls are dug into the hill (retaining
  // walls from the same code below); its cut edges are inner partitions except on the seam.
  const neEdges: Edge[] = [];
  if (neHall && ne) {
    const sgnN = signedAreaXZ(neHall) >= 0 ? 1 : -1;
    const onNeCut = (p: P2): boolean => ne.cuts.some((c) => Math.abs(sdc(c, p)) < 0.05);
    neHall.forEach((a, i) => {
      const b = neHall[(i + 1) % neHall.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const nx = len > 1e-6 ? (sgnN * (b[1] - a[1])) / len : 0;
      const nz = len > 1e-6 ? (-sgnN * (b[0] - a[0])) / len : 0;
      neEdges.push({ a, b, len, nx, nz, ext: len > 0.3 && !(onNeCut(a) && onNeCut(b)), ne: true });
    });
  }
  interface Door { e: number; t: number; x: number; z: number; nx: number; nz: number; drop: number; kind?: 'cafe' | 'park' }
  const cands: Door[] = [];
  edges.forEach((ed, i) => {
    if (!ed.ext || ed.len < 4.5) return;
    // (1.9 m end margin: the map draws the KRC door right at the corner with the Forum wall)
    for (let s = 1.9; s <= ed.len - 1.9; s += 0.5) {
      const t = s / ed.len;
      const x = ed.a[0] + (ed.b[0] - ed.a[0]) * t;
      const z = ed.a[1] + (ed.b[1] - ed.a[1]) * t;
      const out = carve.hostInset + 1.6;
      const ox = x + ed.nx * out;
      const oz = z + ed.nz * out;
      const drop = fy - gh(ox, oz);
      if (drop < -0.35 || drop > 3.6) continue;
      if (pointInPoly(ox, oz, carve.hostPoly)) continue;
      // keep clear of the big facade columns standing in the colonnade
      if (facadeColumns.some(([cx, cz]) => Math.hypot(cx - (x + ed.nx * carve.hostInset), cz - (z + ed.nz * carve.hostInset)) < 2.1)) continue;
      if (blockers.some((bp) => pointInPoly(ox, oz, bp) || pointInPoly(x + ed.nx * (out + 4), z + ed.nz * (out + 4), bp))) continue;
      cands.push({ e: i, t, x, z, nx: ed.nx, nz: ed.nz, drop });
    }
  });
  // One door: the "Library Entrance (facing Kent Ridge Crescent)". OSM maps it as node
  // (-397, -4) at the west end of the Forum wall and the CL map draws it on the west face right
  // at that corner (OSM's jagged corner there is squared off in scripts/data/building_overrides
  // .json, polyPatch). Keep the door off the lift shaft (OSM elevator node, see LIFT below).
  const near = (c: Door): number => Math.hypot(c.x - KRC_ENTRANCE[0], c.z - KRC_ENTRANCE[1]);
  // the doorway must open onto real floor (OSM's jagged corner leaves sub-metre slivers)
  const opensOntoFloor = (c: Door): boolean =>
    [[0, 1.2], [-1.3, 0.5], [1.3, 0.5], [0, 2.0]].every(([t, d]) => {
      const x = c.x - c.nz * t - c.nx * d;
      const z = c.z + c.nx * t - c.nz * d;
      return pointInPoly(x, z, hall) && distToEdges(x, z, hall) >= 0.4;
    });
  const doors: Door[] = cands
    .filter((c) => opensOntoFloor(c) && Math.hypot(c.x - LIFT_NODE[0], c.z - LIFT_NODE[1]) > 4.4 && A(c.x, c.z)[1] > GANTRY_V + 2.4)
    .sort((p, q) => near(p) - near(q))
    .slice(0, 1);
  if (!doors.length && cands.length) doors.push(cands.sort((p, q) => near(p) - near(q))[0]);
  // "Library Main Entrance (facing CL Forum)": OSM entrance=main node, projected onto the
  // glazed Forum wall (level with the forum deck, so no steps)
  if (forum) {
    let best: Door | null = null;
    for (let i = 0; i < edges.length; i++) {
      const ed = edges[i];
      if (!ed.ext || !onForumWall(ed.a) || !onForumWall(ed.b) || ed.len < DOOR_W_MAIN + 1) continue;
      const dx = (ed.b[0] - ed.a[0]) / ed.len;
      const dz = (ed.b[1] - ed.a[1]) / ed.len;
      const s0 = (MAIN_ENTRANCE[0] - ed.a[0]) * dx + (MAIN_ENTRANCE[1] - ed.a[1]) * dz;
      const sc = Math.max(DOOR_W_MAIN / 2 + 0.4, Math.min(ed.len - DOOR_W_MAIN / 2 - 0.4, s0));
      const x = ed.a[0] + dx * sc;
      const z = ed.a[1] + dz * sc;
      const dist = Math.hypot(x - MAIN_ENTRANCE[0], z - MAIN_ENTRANCE[1]);
      if (!best || dist < Math.hypot(best.x - MAIN_ENTRANCE[0], best.z - MAIN_ENTRANCE[1])) {
        best = { e: i, t: sc / ed.len, x, z, nx: ed.nx, nz: ed.nz, drop: 0 };
      }
    }
    if (best) doors.push(best);
  }
  // Anna's x Union's own door (OSM n11145601670) in the tip's glazed south face, onto the court
  if (cafeOn) {
    let best: Door | null = null;
    let bd = 3;
    for (let i = 0; i < edges.length; i++) {
      const ed = edges[i];
      if (!ed.ext || ed.len < 3.1) continue;
      const dx = (ed.b[0] - ed.a[0]) / ed.len;
      const dz = (ed.b[1] - ed.a[1]) / ed.len;
      const sc = Math.max(1.55, Math.min(ed.len - 1.55, (CAFE_DOOR[0] - ed.a[0]) * dx + (CAFE_DOOR[1] - ed.a[1]) * dz));
      const x = ed.a[0] + dx * sc;
      const z = ed.a[1] + dz * sc;
      const dist = Math.hypot(x - CAFE_DOOR[0], z - CAFE_DOOR[1]);
      if (dist < bd) {
        bd = dist;
        best = { e: i, t: sc / ed.len, x, z, nx: ed.nx, nz: ed.nz, drop: 0, kind: 'cafe' };
      }
    }
    if (best) doors.push(best);
  }
  // "Library Entrance (facing park)" (CL map 2024 L1): the notch's west wall, opening east onto the
  // dug-down notch / cafe court, so level with the floor (only built when the court is)
  if (cafeOn) {
    const [px, pz] = WA(...PARK_DOOR_UV);
    let best: Door | null = null;
    let bd = 2;
    for (let i = 0; i < edges.length; i++) {
      const ed = edges[i];
      if (!ed.ext || ed.len < 3.05 || ed.nx * F.ux + ed.nz * F.uz < 0.9) continue; // facing +u (east)
      const dx = (ed.b[0] - ed.a[0]) / ed.len;
      const dz = (ed.b[1] - ed.a[1]) / ed.len;
      const sc = Math.max(1.5, Math.min(ed.len - 1.5, (px - ed.a[0]) * dx + (pz - ed.a[1]) * dz));
      const x = ed.a[0] + dx * sc;
      const z = ed.a[1] + dz * sc;
      const dist = Math.hypot(x - px, z - pz);
      if (dist < bd) {
        bd = dist;
        best = { e: i, t: sc / ed.len, x, z, nx: ed.nx, nz: ed.nz, drop: 0, kind: 'park' };
      }
    }
    if (best) doors.push(best);
  }
  const DOOR_W = 3.0;
  const glassTop = ceilY;
  [...edges, ...neEdges].forEach((ed0, i) => {
    if (!ed0.ext) {
      // Inner partition (cut line): a painted wall facing into the hall, lit with the fixtures
      // (none on the open seam with the north-east part)
      const wp = wallPart(ed0.a, ed0.b, !!ed0.ne);
      if (!wp) return;
      const ed = { ...ed0, a: wp[0], b: wp[1], len: Math.hypot(wp[1][0] - wp[0][0], wp[1][1] - wp[0][1]) };
      if (ed.len < 0.3) return;
      const p = [
        new THREE.Vector3(ed.a[0] - ed.nx * 0.03, fy, ed.a[1] - ed.nz * 0.03),
        new THREE.Vector3(ed.b[0] - ed.nx * 0.03, fy, ed.b[1] - ed.nz * 0.03),
        new THREE.Vector3(ed.b[0] - ed.nx * 0.03, ceilY, ed.b[1] - ed.nz * 0.03),
        new THREE.Vector3(ed.a[0] - ed.nx * 0.03, ceilY, ed.a[1] - ed.nz * 0.03),
      ];
      const nrm = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(p[1], p[0]), new THREE.Vector3().subVectors(p[3], p[0]));
      if (nrm.x * ed.nx + nrm.z * ed.nz < 0) fixB.addQuad(p[0], p[1], p[2], p[3], [0, 0, 0, 0], 0xe9e6df);
      else fixB.addQuad(p[1], p[0], p[3], p[2], [0, 0, 0, 0], 0xe9e6df);
      return;
    }
    const ed = ed0;
    const gaps = doors
      .filter((d) => d.e === i)
      .map((d) => [d.t * ed.len - DOOR_W / 2, d.t * ed.len + DOOR_W / 2])
      .sort((p, q) => p[0] - q[0]);
    const spans: [number, number][] = [];
    let cur = 0;
    for (const [g0, g1] of gaps) {
      if (g0 > cur + 0.05) spans.push([cur, g0]);
      cur = g1;
    }
    if (cur < ed.len - 0.05) spans.push([cur, ed.len]);
    const ux = (ed.b[0] - ed.a[0]) / ed.len;
    const uz = (ed.b[1] - ed.a[1]) / ed.len;
    const rot = Math.atan2(ed.nx, ed.nz);
    for (const [s0, s1] of spans) {
      const ax = ed.a[0] + ux * s0;
      const az = ed.a[1] + uz * s0;
      const bx = ed.a[0] + ux * s1;
      const bz = ed.a[1] + uz * s1;
      const L = s1 - s0;
      colliders.push(makeRotatedBoxCollider(`clb-l1-glass-${i}-${s0.toFixed(1)}`, (ax + bx) / 2, (az + bz) / 2, rot, 0, 0, L, 0.3, fy, glassTop));
      const nm = Math.max(1, Math.round(L / 1.8));
      // Glazing per mullion bay; where the ground outside stands above the floor (the dug-in
      // east arm) the bay is a solid retaining wall up to grade with glass above it.
      for (let k = 0; k < nm; k++) {
        const t0 = s0 + (L * k) / nm;
        const t1 = s0 + (L * (k + 1)) / nm;
        const tm = (t0 + t1) / 2;
        const off = carve.hostInset + 0.6;
        const g = Math.max(
          gh(ed.a[0] + ux * tm + ed.nx * off, ed.a[1] + uz * tm + ed.nz * off),
          gh(ed.a[0] + ux * t0 + ed.nx * off, ed.a[1] + uz * t0 + ed.nz * off),
          gh(ed.a[0] + ux * t1 + ed.nx * off, ed.a[1] + uz * t1 + ed.nz * off)
        );
        const wallTop = g > fy + 0.25 ? Math.min(glassTop, g + 0.3) : fy;
        if (wallTop > fy) {
          fixB.addGeo(UNIT_BOX, boxMatrix(ed.a[0] + ux * tm, (fy + wallTop) / 2, ed.a[1] + uz * tm, rot, t1 - t0, wallTop - fy, 0.16), 0xe9e6df);
        }
        if (glassTop - wallTop > 0.05) {
          const p0x = ed.a[0] + ux * t0;
          const p0z = ed.a[1] + uz * t0;
          const p1x = ed.a[0] + ux * t1;
          const p1z = ed.a[1] + uz * t1;
          glassB.addQuad(new THREE.Vector3(p0x, wallTop, p0z), new THREE.Vector3(p1x, wallTop, p1z), new THREE.Vector3(p1x, glassTop, p1z), new THREE.Vector3(p0x, glassTop, p0z), [0, 0, 1, 1]);
        }
      }
      for (let k = 0; k <= nm; k++) {
        const t = s0 + (L * k) / nm;
        fixB.addGeo(UNIT_BOX, boxMatrix(ed.a[0] + ux * t, (fy + glassTop) / 2, ed.a[1] + uz * t, rot, 0.08, glassTop - fy, 0.14), 0x30363c);
      }
      fixB.addGeo(UNIT_BOX, boxMatrix((ax + bx) / 2, fy + 0.05, (az + bz) / 2, rot, L, 0.1, 0.14), 0x30363c);
    }
    // Opaque white band from the suspended ceiling up to the structural slab
    if (carve.slabTop - glassTop > 0.05) {
      const ex = ed.a[0] + ed.nx * 0.02;
      const ez = ed.a[1] + ed.nz * 0.02;
      const fx = ed.b[0] + ed.nx * 0.02;
      const fz = ed.b[1] + ed.nz * 0.02;
      const p = [
        new THREE.Vector3(ex, glassTop, ez),
        new THREE.Vector3(fx, glassTop, fz),
        new THREE.Vector3(fx, carve.slabTop, fz),
        new THREE.Vector3(ex, carve.slabTop, ez),
      ];
      // face outward
      const nrm = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(p[1], p[0]), new THREE.Vector3().subVectors(p[3], p[0]));
      if (nrm.x * ed.nx + nrm.z * ed.nz > 0) fixB.addQuad(p[0], p[1], p[2], p[3], [0, 0, 0, 0], 0xefeee9);
      else fixB.addQuad(p[1], p[0], p[3], p[2], [0, 0, 0, 0], 0xefeee9);
    }
    for (const d of doors.filter((dd) => dd.e === i)) {
      const lintel = fy + 2.7;
      const l0x = d.x - (ux * DOOR_W) / 2;
      const l0z = d.z - (uz * DOOR_W) / 2;
      const l1x = d.x + (ux * DOOR_W) / 2;
      const l1z = d.z + (uz * DOOR_W) / 2;
      glassB.addQuad(new THREE.Vector3(l0x, lintel, l0z), new THREE.Vector3(l1x, lintel, l1z), new THREE.Vector3(l1x, glassTop, l1z), new THREE.Vector3(l0x, glassTop, l0z), [0, 0, 1, 1]);
      fixB.addGeo(UNIT_BOX, boxMatrix(d.x, lintel, d.z, rot, DOOR_W + 0.2, 0.18, 0.22), 0x30363c);
      for (const sd of [-1, 1]) fixB.addGeo(UNIT_BOX, boxMatrix(d.x + (ux * sd * DOOR_W) / 2, (fy + lintel) / 2, d.z + (uz * sd * DOOR_W) / 2, rot, 0.14, lintel - fy, 0.22), 0x30363c);
      // Door mat inside
      fixB.addGeo(UNIT_BOX, boxMatrix(d.x - d.nx * 1.0, fy + 0.02, d.z - d.nz * 1.0, rot, DOOR_W, 0.02, 1.6), 0x3a3a3c);
      // Steps from the colonnade landing down to the ground
      const start = carve.hostInset + 0.1;
      let drop = d.drop;
      for (let it = 0; it < 4; it++) {
        const ns = Math.max(1, Math.ceil(drop / 0.16));
        const dd = start + ns * 0.32 + 0.2;
        drop = fy - gh(d.x + d.nx * dd, d.z + d.nz * dd);
      }
      if (drop > 0.2) {
        const nSteps = Math.ceil(drop / 0.16);
        const r = drop / nSteps;
        for (let k = 0; k < nSteps - 1; k++) {
          const dd = start + (k + 0.5) * 0.32;
          const sx = d.x + d.nx * dd;
          const sz = d.z + d.nz * dd;
          const yTop = fy - (k + 1) * r;
          const yBot = Math.min(gh(sx, sz), yTop) - 0.4;
          fixB.addGeo(UNIT_BOX, boxMatrix(sx, (yTop + yBot) / 2, sz, rot, DOOR_W + 1.2, yTop - yBot, 0.33), k % 2 ? 0xc8c3b8 : 0xd2cdc2);
          colliders.push(makeRotatedBoxCollider(`clb-l1-step-${i}-${d.t.toFixed(2)}-${k}`, sx, sz, rot, 0, 0, DOOR_W + 1.2, 0.32, yBot, yTop, { isRoof: true }));
        }
      }
      keepouts.push([
        [d.x + ux * 3 + d.nx, d.z + uz * 3 + d.nz],
        [d.x - ux * 3 + d.nx, d.z - uz * 3 + d.nz],
        [d.x - ux * 3 - d.nx * 7, d.z - uz * 3 - d.nz * 7],
        [d.x + ux * 3 - d.nx * 7, d.z + uz * 3 - d.nz * 7],
      ]);
    }
  });

  // ---------------- Entrance sign above the main door (outside, on the spandrel band) ----------------
  const main = doors[0];
  for (const main of doors) {
    const ux = -main.nz;
    const uz = main.nx;
    const cafe = main.kind === 'cafe';
    const hw = cafe ? 2.6 : main.kind === 'park' ? 2.0 : 3.2;
    const y0 = glassTop + 0.15;
    const y1 = y0 + hw * 2 * ((cafe ? 100 : 160) / 1024);
    const off = 0.08;
    const a = new THREE.Vector3(main.x - ux * hw + main.nx * off, y0, main.z - uz * hw + main.nz * off);
    const b = new THREE.Vector3(main.x + ux * hw + main.nx * off, y0, main.z + uz * hw + main.nz * off);
    const c = new THREE.Vector3(b.x, y1, b.z);
    const d = new THREE.Vector3(a.x, y1, a.z);
    const nrm = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(b, a), new THREE.Vector3().subVectors(d, a));
    const rect = atlas.signs[cafe ? 'annas' : 'entrance'];
    if (nrm.x * main.nx + nrm.z * main.nz > 0) signB.addQuad(a, b, c, d, rect);
    else signB.addQuad(b, a, d, c, rect);
  }

  // ---------------- Service desk + entry gantries just inside the main door ----------------
  const hang = (key: string, x: number, z: number, rot: number, w: number): void => {
    const h = w * (100 / 1024);
    const y = ceilY - 0.75;
    for (const side of [1, -1]) {
      // double-sided hanging sign: two quads back to back
      const c = Math.cos(rot);
      const s = Math.sin(rot);
      const ox = s * 0.02 * side;
      const oz = c * 0.02 * side;
      const ax = x - c * (w / 2) * side + ox;
      const az = z + s * (w / 2) * side + oz;
      const bx = x + c * (w / 2) * side + ox;
      const bz = z - s * (w / 2) * side + oz;
      signB.addQuad(new THREE.Vector3(ax, y, az), new THREE.Vector3(bx, y, bz), new THREE.Vector3(bx, y + h, bz), new THREE.Vector3(ax, y + h, az), atlas.signs[key]);
    }
    for (const sd of [-0.4, 0.4]) {
      const px = x + Math.cos(rot) * w * sd;
      const pz = z - Math.sin(rot) * w * sd;
      fixB.addGeo(UNIT_BOX, boxMatrix(px, (y + h + ceilY) / 2, pz, rot, 0.02, ceilY - y - h, 0.02), 0x777b80);
    }
  };
  // Frame-aligned box in absolute frame coords (local X = u, local Z = v).
  const boxA = (u0: number, v0: number, u1: number, v1: number, y0: number, y1: number, color: number, colId?: string): void => {
    const [cx, cz] = WA((u0 + u1) / 2, (v0 + v1) / 2);
    fixB.addGeo(UNIT_BOX, boxMatrix(cx, (y0 + y1) / 2, cz, frameRot, u1 - u0, y1 - y0, v1 - v0), color);
    if (colId) colliders.push(makeRotatedBoxCollider(colId, cx, cz, frameRot, 0, 0, u1 - u0, v1 - v0, y0, y1));
  };
  /** Flat sign quad on a frame-aligned wall: faces +u/-u/+v/-v, centred at (u, v), width w. */
  const wallSign = (key: string, u: number, v: number, face: 'u+' | 'u-' | 'v+' | 'v-', w: number, yc: number): void => {
    const rect = atlas.signs[key];
    const aspect = (rect[3] - rect[1]) / (rect[2] - rect[0]); // atlas is 1024 wide
    const h = w * aspect * (ATLAS_H / 1024);
    const sgn = face[1] === '+' ? 1 : -1;
    // tangent chosen so the quad reads left-to-right seen from the facing side
    const t: P2 = face[0] === 'u' ? [0, -sgn] : [sgn, 0];
    const off: P2 = face[0] === 'u' ? [sgn * 0.03, 0] : [0, sgn * 0.03];
    const a = WA(u + off[0] - (t[0] * w) / 2, v + off[1] - (t[1] * w) / 2);
    const b = WA(u + off[0] + (t[0] * w) / 2, v + off[1] + (t[1] * w) / 2);
    signB.addQuad(
      new THREE.Vector3(a[0], yc - h / 2, a[1]),
      new THREE.Vector3(b[0], yc - h / 2, b[1]),
      new THREE.Vector3(b[0], yc + h / 2, b[1]),
      new THREE.Vector3(a[0], yc + h / 2, a[1]),
      rect
    );
  };

  // ---------------- CL map 2024 Level 1 layout (west part of the floor) ----------------
  // Frame anchors: the lift shaft at the OSM elevator node, the rest placed relative to it the
  // way the CL map draws them (schematic: low confidence on exact positions/sizes).
  const [liftU, liftV] = A(LIFT_NODE[0], LIFT_NODE[1]);
  const hallEastU = FOYER_EAST_U;
  const solids: P2[][] = [];
  const solidA = (u0: number, v0: number, u1: number, v1: number): void => {
    solids.push([WA(u0, v0), WA(u1, v0), WA(u1, v1), WA(u0, v1)]);
  };
  // Lift lobby: shaft with two lift doors against the corridor's west wall ("Lift Lobby" on the
  // map; OSM highway=elevator at (-376, -7))
  {
    const u0 = liftU - 1.5;
    const u1 = liftU + 1.1;
    const v0 = liftV - 3.0;
    const v1 = liftV + 2.6;
    boxA(u0, v0, u1, v1, fy, ceilY, 0xdcd9d2, 'clb-l1-lift');
    solidA(u0 - 0.6, v0 - 0.6, u1 + 0.6, v1 + 0.6);
    for (const dv of [-1.35, 1.35]) {
      boxA(u1, liftV - 0.2 + dv - 0.6, u1 + 0.05, liftV - 0.2 + dv + 0.6, fy, fy + 2.2, 0xa9adb1); // brushed steel doors
      boxA(u1, liftV - 0.2 + dv - 0.75, u1 + 0.07, liftV - 0.2 + dv + 0.75, fy + 2.2, fy + 2.35, 0x6b7075);
    }
    wallSign('lift', u1, liftV - 0.2, 'u+', 2.6, fy + 2.85);
  }
  // Staircase 6 (Yellow): enclosed stair core on the east wall across from the lifts
  {
    const u1 = hallEastU;
    const u0 = u1 - 3.6;
    const v0 = liftV - 7.5;
    const v1 = liftV - 1.5;
    boxA(u0, v0, u1, v1, fy, ceilY, 0xe9e6df, 'clb-l1-stair6');
    boxA(u0 - 0.04, v0 + 0.8, u0, v0 + 2.2, fy, fy + 2.2, 0xf2c200); // yellow door
    boxA(u0 - 0.05, v0 + 0.3, u0, v1 - 0.3, fy + 2.5, fy + 2.62, 0xf2c200); // yellow band
    wallSign('stair6', u0, (v0 + v1) / 2 + 0.6, 'u-', 2.6, fy + 3.0);
    solidA(u0 - 0.6, v0 - 0.4, u1, v1 + 0.4);
  }
  // Community Art Space: picture rail with framed works on a partition wall south of the stair
  // (the map draws it as a walled bay off the lift lobby)
  {
    const u1 = hallEastU;
    {
      const v0 = liftV - 1.5;
      let v1 = liftV + 7.5;
      while (v1 > v0 + 2 && !inside(...WA(u1 + 0.1, v1), 1.6)) v1 -= 0.2;
      boxA(u1, v0, u1 + 0.2, v1, fy, ceilY, 0xe9e6df, 'clb-l1-artwall');
      solidA(u1 - 0.6, v0, u1 + 0.8, v1);
    }
    const vs = [liftV + 0.8, liftV + 3.4, liftV + 6.0];
    for (const v of vs) {
      if (!inside(...WA(u1 - 0.3, v), 0.2)) continue;
      boxA(u1 - 0.06, v - 1.0, u1, v + 1.0, fy + 1.0, fy + 2.4, 0x2a2b2e);
      boxA(u1 - 0.08, v - 0.9, u1 - 0.06, v + 0.9, fy + 1.1, fy + 2.3, [0xc65d3b, 0x3f7f9e, 0xd8b44a][vs.indexOf(v)]);
    }
    wallSign('art', u1, liftV + 3.4, 'u-', 3.2, fy + 2.95);
  }
  // Piano along the Forum glass wall (map: tall "Piano" bar on the Forum-side wall)
  {
    const v1 = Math.max(...hall.map(([x, z]) => A(x, z)[1]));
    const u = (liftU + 1.1 + hallEastU - 3.6) / 2 + 0.4;
    const v = v1 - 0.55;
    const [x, z] = WA(u, v);
    const r = frameRot + Math.PI; // keys face -v (into the hall)
    const c = Math.cos(r);
    const s = Math.sin(r);
    const at = (lx: number, lz: number): P2 => [x + lx * c + lz * s, z - lx * s + lz * c];
    const [bx, bz] = at(0, 0);
    fixB.addGeo(UNIT_BOX, boxMatrix(bx, fy + 0.62, bz, r, 1.5, 1.24, 0.6), 0x141416); // upright case
    const [kx, kz] = at(0, 0.42);
    fixB.addGeo(UNIT_BOX, boxMatrix(kx, fy + 0.74, kz, r, 1.42, 0.06, 0.26), 0xf4f2ec); // keys
    const [sx2, sz2] = at(0, 1.05);
    fixB.addGeo(UNIT_BOX, boxMatrix(sx2, fy + 0.25, sz2, r, 0.9, 0.5, 0.36), 0x141416); // bench
    colliders.push(makeRotatedBoxCollider('clb-l1-piano', bx, bz, r, 0, 0, 1.5, 0.6, fy, fy + 1.24));
  }
  // RBR-side gantry: the line between the foyer and the north lobe (RBR / study floor), across
  // the corridor (the map's second gantry, at the RBR entrance; position low confidence).
  {
    let gu0 = Infinity;
    let gu1 = -Infinity;
    for (let u = hallEastU - 0.2; u > hallEastU - 14; u -= 0.2) {
      if (!pointInPoly(...WA(u, GANTRY_V), hall)) break;
      gu0 = Math.min(gu0, u);
      gu1 = Math.max(gu1, u);
    }
    if (gu1 > gu0) {
      const mid = (gu0 + gu1) / 2;
      const lanes = 4;
      const pitch = 0.95;
      const p0 = mid - (lanes * pitch) / 2;
      for (let k = 0; k <= lanes; k++) {
        const u = p0 + k * pitch;
        const [px, pz] = WA(u, GANTRY_V);
        fixB.addGeo(UNIT_BOX, boxMatrix(px, fy + 0.5, pz, frameRot, 0.22, 1.0, 1.3), 0xc9ccd0);
        fixB.addGeo(UNIT_BOX, boxMatrix(px, fy + 1.0, pz, frameRot, 0.24, 0.03, 1.32), 0x2b2f33);
        if (k < lanes) {
          const [gx, gz] = WA(u + pitch / 2, GANTRY_V);
          glassB.addGeo(UNIT_BOX, boxMatrix(gx, fy + 0.65, gz, frameRot, 0.5, 0.7, 0.02), 0xffffff);
        }
      }
      // glass balustrade from the gantry pedestals to the walls (with colliders)
      for (const [a, b] of [
        [gu0, p0 - 0.15],
        [p0 + lanes * pitch + 0.15, gu1],
      ] as [number, number][]) {
        if (b - a < 0.2) continue;
        const [cx, cz] = WA((a + b) / 2, GANTRY_V);
        glassB.addGeo(UNIT_BOX, boxMatrix(cx, fy + 0.55, cz, frameRot, b - a, 1.1, 0.03), 0xffffff);
        fixB.addGeo(UNIT_BOX, boxMatrix(cx, fy + 1.1, cz, frameRot, b - a, 0.05, 0.06), 0x8d949a);
        colliders.push(makeRotatedBoxCollider(`clb-l1-rail-${a.toFixed(1)}`, cx, cz, frameRot, 0, 0, b - a, 0.2, fy, fy + 1.1));
      }
    }
  }
  // Main gantry line across the east arm with the Service Desk at its north end (CL map 2024:
  // the desk and a 3-lane gantry between the lift lobby and the open floor toward the Forum-side
  // main entrance; positions off the schematic map, low confidence).
  {
    let southV = -Infinity;
    let northV = Infinity;
    // (north of EAST_ARM_NORTH_V the floor runs on into the Chinese Library part: the desk still
    // stands where the east arm's north wall was)
    for (let v = 140; v > EAST_ARM_NORTH_V; v -= 0.2) {
      if (!inside(...WA(GANTRY_U, v), 0.05)) {
        if (southV > -Infinity) break;
        continue;
      }
      southV = Math.max(southV, v);
      northV = Math.min(northV, v);
    }
    if (southV - northV > 8) {
      // Service desk on the foyer side, against the north wall
      const du1 = GANTRY_U - 0.6;
      const du0 = du1 - 4.6;
      const dv0 = northV + 2.4;
      const dv1 = dv0 + 0.8;
      boxA(du0, dv0, du1, dv1, fy, fy + 1.1, 0xf2f1ed, 'clb-l1-desk');
      boxA(du0 - 0.1, dv0 - 0.05, du1, dv1 + 0.1, fy + 1.1, fy + 1.15, 0xb98a52);
      boxA(du1 - 0.8, northV + 0.2, du1, dv0, fy, fy + 1.1, 0xf2f1ed, 'clb-l1-desk-return');
      for (const k of [0.25, 0.5, 0.75]) {
        const u = du0 + (du1 - du0) * k;
        boxA(u - 0.28, dv0 + 0.12, u + 0.28, dv0 + 0.16, fy + 1.19, fy + 1.57, 0x1d2024);
      }
      const [hx, hz] = WA((du0 + du1) / 2, dv1 + 0.3);
      hang('desk', hx, hz, frameRot, 3.6);
      solidA(du0 - 1.6, northV, du1 + 0.4, dv1 + 1.8);
      // Gantry: 4 lanes (passage along u) just south of the desk
      const lanes = 4;
      const pitch = 0.95;
      const p0 = dv1 + 1.0;
      for (let k = 0; k <= lanes; k++) {
        const v = p0 + k * pitch;
        boxA(GANTRY_U - 0.65, v - 0.11, GANTRY_U + 0.65, v + 0.11, fy, fy + 1.0, 0xc9ccd0);
        boxA(GANTRY_U - 0.66, v - 0.12, GANTRY_U + 0.66, v + 0.12, fy + 1.0, fy + 1.03, 0x2b2f33);
        if (k < lanes) {
          const [gx, gz] = WA(GANTRY_U, v + pitch / 2);
          glassB.addGeo(UNIT_BOX, boxMatrix(gx, fy + 0.65, gz, frameRot, 0.02, 0.7, 0.5), 0xffffff);
        }
      }
      // glass balustrade from the desk to the gantry and from the gantry to the Forum wall
      for (const [a, b] of [
        [dv1 + 0.1, p0 - 0.15],
        [p0 + lanes * pitch + 0.15, southV],
      ] as [number, number][]) {
        if (b - a < 0.2) continue;
        const [cx, cz] = WA(GANTRY_U, (a + b) / 2);
        glassB.addGeo(UNIT_BOX, boxMatrix(cx, fy + 0.55, cz, frameRot, 0.03, 1.1, b - a), 0xffffff);
        fixB.addGeo(UNIT_BOX, boxMatrix(cx, fy + 1.1, cz, frameRot, 0.06, 0.05, b - a), 0x8d949a);
        colliders.push(makeRotatedBoxCollider(`clb-l1-mainrail-${a.toFixed(1)}`, cx, cz, frameRot, 0, 0, 0.2, b - a, fy, fy + 1.1));
      }
      // keep tables off the gantry approaches
      keepouts.push([WA(GANTRY_U - 3.5, northV), WA(GANTRY_U + 3.5, northV), WA(GANTRY_U + 3.5, southV), WA(GANTRY_U - 3.5, southV)]);
      // open concourse along the Forum wall toward the main entrance (map: no furniture)
      keepouts.push([WA(GANTRY_U, southV - 6), WA(GANTRY_U + 40, southV - 6), WA(GANTRY_U + 40, southV + 1), WA(GANTRY_U, southV + 1)]);
    }
  }
  // Restrooms + water dispensers: a walled block in the west lobe, between RBR and the foyer
  {
    const lobe = hall.map(([x, z]) => A(x, z));
    const u0 = Math.min(...lobe.map((p) => p[0])) + 0.1;
    const u1 = u0 + 6.0;
    const v1 = GANTRY_V - 1.6;
    const v0 = v1 - 7.0;
    if (inside(...WA(u1, v0), 0) && inside(...WA(u1, v1), 0)) {
      boxA(u0, v0, u1, v1, fy, ceilY, 0xe4e1da, 'clb-l1-restrooms');
      boxA(u1, v0 + 1.2, u1 + 0.04, v0 + 2.6, fy, fy + 2.2, 0x6f7f8c); // door
      boxA(u1, v1 - 2.6, u1 + 0.04, v1 - 1.2, fy, fy + 2.2, 0x6f7f8c); // door
      wallSign('restroom', u1, (v0 + v1) / 2, 'u+', 2.4, fy + 2.75);
      // water dispensers on the north end wall (map: "Water Dispensers" at the block's end)
      for (const du of [1.6, 2.6]) {
        boxA(u0 + du - 0.3, v0 - 0.45, u0 + du + 0.3, v0, fy, fy + 1.45, 0xb9bec4, `clb-l1-water-${du}`);
        boxA(u0 + du - 0.22, v0 - 0.47, u0 + du + 0.22, v0 - 0.45, fy + 0.9, fy + 1.3, 0x2b5d8a);
      }
      solidA(u0, v0 - 1.4, u1 + 1.4, v1);
    }
  }
  // ---------------- North-east part: Chinese Library block (CL map 2024, schematic) ----------------
  // Walls are laid out in frame coords and clipped to the floor by scanning (the block's outer
  // walls are dug into the hill: nothing may poke out into the colonnade).
  const scanEnd = (fixed: number, from: number, dir: 1 | -1, alongU: boolean, limit: number): number => {
    let last = from;
    for (let t = from; dir > 0 ? t <= limit : t >= limit; t += 0.1 * dir) {
      const [x, z] = alongU ? WA(t, fixed) : WA(fixed, t);
      if (!inside(x, z, 0)) break;
      last = t;
    }
    return last;
  };
  const neWalls: { u0: number; v0: number; u1: number; v1: number }[] = [];
  let coopEastU = COOP_U;
  if (neHall) {
    const WALL = 0xe9e6df;
    const wall = (u0: number, v0: number, u1: number, v1: number, id: string, y0 = fy, y1 = ceilY, col = true): void => {
      if (u1 - u0 < 0.05 || v1 - v0 < 0.05) return;
      boxA(u0, v0, u1, v1, y0, y1, WALL, col ? id : undefined);
      if (y0 <= fy + 0.01) solidA(u0 - 0.4, v0 - 0.4, u1 + 0.4, v1 + 0.4);
    };
    // RBR lobe partition (the Chinese Library's west wall line, open north of v 84 as the link
    // between the west lobe and the north-east floor; low confidence)
    wall(RBR_EAST_U - 0.1, 69 - 0.3, RBR_EAST_U + 0.1, 84, 'clb-l1-ne-rbrwall');
    // CALR: south front (glazed between solid sill and head) with a door per room
    const calrW = -349.9;
    const spans: [number, number][] = [];
    let cur = calrW;
    for (const [d0, d1] of CALR_DOORS) {
      spans.push([cur, d0]);
      cur = d1;
    }
    spans.push([cur, COOP_U]);
    spans.forEach(([a, b], k) => {
      boxA(a, CALR_V1 - 0.1, b, CALR_V1 + 0.1, fy, ceilY, WALL, `clb-l1-calr-front-${k}`);
      solidA(a, CALR_V1 - 0.5, b, CALR_V1 + 0.5);
    });
    for (const [d0, d1] of CALR_DOORS) {
      boxA(d0, CALR_V1 - 0.1, d1, CALR_V1 + 0.1, fy + 2.2, ceilY, WALL);
      for (const du of [d0 - 0.05, d1 + 0.05]) boxA(du - 0.06, CALR_V1 - 0.13, du + 0.06, CALR_V1 + 0.13, fy, fy + 2.2, 0x30363c);
    }
    // glass vision band over the front (drawn on the sill/head boxes' outer face)
    for (const [a, b] of spans) {
      if (b - a < 0.6) continue;
      const [ax, az] = WA(a + 0.1, CALR_V1 + 0.11);
      const [bx, bz] = WA(b - 0.1, CALR_V1 + 0.11);
      glassB.addQuad(new THREE.Vector3(ax, fy + 0.95, az), new THREE.Vector3(bx, fy + 0.95, bz), new THREE.Vector3(bx, fy + 2.45, bz), new THREE.Vector3(ax, fy + 2.45, az), [0, 0, 1, 1]);
      for (const [y0, y1] of [[fy + 0.9, fy + 0.95], [fy + 2.45, fy + 2.5]]) boxA(a, CALR_V1 + 0.1, b, CALR_V1 + 0.14, y0, y1, 0x30363c);
    }
    neWalls.push({ u0: calrW, v0: 40, u1: COOP_U, v1: CALR_V1 + 0.1 });
    // partition between rooms A and B
    const splitN = scanEnd(CALR_SPLIT_U, CALR_V1, -1, false, 40);
    wall(CALR_SPLIT_U - 0.1, splitN, CALR_SPLIT_U + 0.1, CALR_V1, 'clb-l1-calr-split');
    // NUS Co-op: shop front on the floor's east side with a wide open entrance (map: the logo sits
    // in the gap), its north wall closing off the back of house beyond the CALR.
    const coopN = scanEnd(COOP_U, CALR_V1, -1, false, 40);
    wall(COOP_U - 0.1, coopN, COOP_U + 0.1, COOP_DOOR[0], 'clb-l1-coop-w0');
    wall(COOP_U - 0.1, COOP_DOOR[1], COOP_U + 0.1, COOP_V1 + 0.1, 'clb-l1-coop-w1');
    boxA(COOP_U - 0.1, COOP_DOOR[0], COOP_U + 0.1, COOP_DOOR[1], fy + 2.7, ceilY, WALL);
    for (const dv of [COOP_DOOR[0] + 0.05, COOP_DOOR[1] - 0.05]) boxA(COOP_U - 0.14, dv - 0.06, COOP_U + 0.14, dv + 0.06, fy, fy + 2.7, 0x30363c);
    wallSign('coop', COOP_U - 0.1, (COOP_DOOR[0] + COOP_DOOR[1]) / 2, 'u-', 4.6, fy + 3.25);
    coopEastU = Math.max(scanEnd(COOP_V0, COOP_U, 1, true, -290), scanEnd(COOP_V1, COOP_U, 1, true, -290));
    wall(COOP_U, COOP_V0 - 0.1, scanEnd(COOP_V0, COOP_U, 1, true, -290), COOP_V0 + 0.1, 'clb-l1-coop-n');
    wall(COOP_U, COOP_V1 - 0.1, scanEnd(COOP_V1, COOP_U, 1, true, -290), COOP_V1 + 0.1, 'clb-l1-coop-s');
    neWalls.push({ u0: COOP_U, v0: 40, u1: coopEastU + 1, v1: COOP_V1 + 0.1 });
    // CALR sign hanging in front of the rooms
    const [hx, hz] = WA(CALR_SPLIT_U, CALR_V1 + 1.4);
    hang('calr', hx, hz, frameRot, 4.6);
    // keep the open-floor tables out of the rooms and the shop (and off the shop entrance)
    for (const w of neWalls) keepouts.push([WA(w.u0, w.v0), WA(w.u1, w.v0), WA(w.u1, w.v1), WA(w.u0, w.v1)]);
    keepouts.push([WA(COOP_U - 4, COOP_DOOR[0] - 1), WA(COOP_U, COOP_DOOR[0] - 1), WA(COOP_U, COOP_DOOR[1] + 1), WA(COOP_U - 4, COOP_DOOR[1] + 1)]);
    for (const [d0, d1] of CALR_DOORS) keepouts.push([WA(d0 - 1, CALR_V1), WA(d1 + 1, CALR_V1), WA(d1 + 1, CALR_V1 + 3), WA(d0 - 1, CALR_V1 + 3)]);
  }
  // ---------------- Anna's x Union (CAFE_*): walled off from the library floor at the east tip ----------------
  const cafeV0 = neHall ? COOP_V1 + 0.1 : EAST_ARM_NORTH_V;
  const cafeTables: P2[] = [];
  let cafeSeatV = 0; // tables start south of the counters
  if (cafeOn) {
    const WALL = 0xe9e6df;
    // Partition on the footprint's notch line (CL map: a solid wall, no door into the library)
    const pS = scanEnd(CAFE_WALL_U, 110, 1, false, 126);
    boxA(CAFE_WALL_U - 0.1, cafeV0 - 0.1, CAFE_WALL_U + 0.1, pS, fy, ceilY, WALL, 'clb-cafe-wall');
    solidA(CAFE_WALL_U - 0.5, cafeV0 - 0.5, CAFE_WALL_U + 0.5, pS + 0.4);
    // keep the library's study tables out of the cafe
    keepouts.push([WA(CAFE_WALL_U - 0.4, cafeV0 - 1), WA(-290, cafeV0 - 1), WA(-290, 130), WA(CAFE_WALL_U - 0.4, 130)]);
    // Tiled floor over the carpet (the scan keeps it on the hall floor)
    const cafeEast = (v: number): number => scanEnd(v, CAFE_WALL_U + 0.2, 1, true, -300);
    for (let v = cafeV0; v < pS; v += 1.0) {
      const v1 = Math.min(pS, v + 1.0);
      const e = Math.min(cafeEast(v + 0.05), cafeEast(v1 - 0.05));
      if (e > CAFE_WALL_U + 0.5) boxA(CAFE_WALL_U + 0.1, v, e, v1, fy, fy + 0.07, 0xbdb6aa);
    }
    // Back counter (coffee machines, chiller) on the north wall, front counter with a pastry case
    const bu0 = CAFE_WALL_U + 0.6;
    const bu1 = Math.min(cafeEast(cafeV0 + 0.4), cafeEast(cafeV0 + 1.0)) - 0.4;
    boxA(bu0, cafeV0, bu1, cafeV0 + 0.65, fy, fy + 0.92, 0x6b4a32, 'clb-cafe-backcounter');
    boxA(bu0, cafeV0, bu1, cafeV0 + 0.68, fy + 0.92, fy + 0.96, 0xe9e4da);
    for (const du of [1.0, 2.4]) {
      boxA(bu0 + du, cafeV0 + 0.08, bu0 + du + 0.75, cafeV0 + 0.6, fy + 0.96, fy + 1.45, 0x9aa0a6); // espresso machines
      boxA(bu0 + du + 0.05, cafeV0 + 0.55, bu0 + du + 0.7, cafeV0 + 0.62, fy + 1.15, fy + 1.4, 0x2b2f33);
    }
    boxA(bu1 - 1.4, cafeV0 + 0.05, bu1 - 0.1, cafeV0 + 0.7, fy, fy + 2.0, 0xd8dcdf, 'clb-cafe-chiller'); // drinks chiller
    boxA(bu1 - 1.32, cafeV0 + 0.7, bu1 - 0.18, cafeV0 + 0.72, fy + 0.15, fy + 1.9, 0x8fb4c4);
    wallSign('annasmenu', (bu0 + bu1 - 1.4) / 2, cafeV0, 'v+', Math.min(5.0, bu1 - bu0 - 1.8), fy + 2.45);
    const fv = cafeV0 + 2.4;
    const fu1 = bu1 - 1.6; // staff gap at the east end
    boxA(bu0 + 0.4, fv, fu1, fv + 0.7, fy, fy + 1.0, 0x6b4a32, 'clb-cafe-frontcounter');
    boxA(bu0 + 0.35, fv - 0.03, fu1 + 0.05, fv + 0.73, fy + 1.0, fy + 1.05, 0xe9e4da);
    const pc0 = bu0 + 1.2;
    const pc1 = Math.min(fu1 - 1.4, pc0 + 2.6);
    if (pc1 > pc0 + 0.5) {
      boxA(pc0, fv + 0.05, pc1, fv + 0.65, fy + 1.05, fy + 1.08, 0xc98a4a); // loaves / pastries
      const [gx0, gz0] = WA(pc0, fv + 0.68);
      const [gx1, gz1] = WA(pc1, fv + 0.68);
      glassB.addQuad(new THREE.Vector3(gx0, fy + 1.05, gz0), new THREE.Vector3(gx1, fy + 1.05, gz1), new THREE.Vector3(gx1, fy + 1.5, gz1), new THREE.Vector3(gx0, fy + 1.5, gz0), [0, 0, 1, 1]);
      boxA(pc0, fv + 0.05, pc1, fv + 0.68, fy + 1.5, fy + 1.53, 0x30363c);
    }
    boxA(fu1 - 0.9, fv + 0.15, fu1 - 0.5, fv + 0.5, fy + 1.05, fy + 1.3, 0x1d2024); // till
    const [hx, hz] = WA((bu0 + fu1) / 2, fv + 1.6);
    hang('annas', hx, hz, frameRot, 3.6);
    cafeSeatV = fv + 2.2;

    // ---- Court outside: paving, retaining walls (parapet above grade), steps up along the east face ----
    const nC = cafeCourtUV.length;
    const inCourt = (u: number, v: number): boolean => pointInPoly(u, v, cafeCourtUV);
    boxA(CC.u0, CC.v0, CC.u1, CC.v1, fy - 0.2, fy + 0.02, 0xc9c4b8);
    boxA(NOTCH.e - 0.1, CC.faceV, CC.stairU, CC.v0, fy - 0.2, fy + 0.02, 0xc9c4b8);
    boxA(NOTCH.w, NOTCH.n, NOTCH.e, CC.v0, fy - 0.2, fy + 0.02, 0xc9c4b8); // the notch
    for (let i = 0; i < nC; i++) {
      const [ua, va] = cafeCourtUV[i];
      const [ub, vb] = cafeCourtUV[(i + 1) % nC];
      const alongU = Math.abs(va - vb) < 1e-3;
      const len = alongU ? Math.abs(ub - ua) : Math.abs(vb - va);
      if (len < 0.2) continue;
      // the building-side edge (the glazed shopfront) and the stair head stay open
      if (alongU && Math.abs(va - CC.faceV) < 1e-3) continue;
      if (alongU && cafeStairN > 0 && Math.abs(va - (CC.stairV - cafeStairN * 0.3)) < 1e-3) continue;
      const mu = (ua + ub) / 2;
      const mv = (va + vb) / 2;
      // outward side in frame coords
      let ou = 0;
      let ov = 0;
      if (alongU) ov = inCourt(mu, mv + 0.3) ? -1 : 1;
      else ou = inCourt(mu + 0.3, mv) ? -1 : 1;
      const segs = Math.max(1, Math.round(len / 1.5));
      for (let k = 0; k < segs; k++) {
        const s0 = k / segs;
        const s1 = (k + 1) / segs;
        const a: P2 = [ua + (ub - ua) * s0, va + (vb - va) * s0];
        const b: P2 = [ua + (ub - ua) * s1, va + (vb - va) * s1];
        const m: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        // where the court runs along the building's own L1 wall (the notch's library / cafe walls),
        // that wall stands there already
        if (pointInPoly(...WA(m[0] + ou * 0.3, m[1] + ov * 0.3), hall)) continue;
        const g = Math.max(...[a, m, b].map(([u, v]) => gh(...WA(u + ou * 0.9, v + ov * 0.9))));
        const top = Math.max(g, fy) + 0.95; // retaining wall rising into a parapet
        const t = 0.25;
        const uu0 = Math.min(a[0], b[0]) + (ou > 0 ? 0 : ou < 0 ? -t : 0);
        const uu1 = Math.max(a[0], b[0]) + (ou > 0 ? t : 0);
        const vv0 = Math.min(a[1], b[1]) + (ov < 0 ? -t : 0);
        const vv1 = Math.max(a[1], b[1]) + (ov > 0 ? t : 0);
        boxA(uu0, vv0, uu1, vv1, fy - 0.2, top, 0xd9d4c8, `clb-cafe-court-wall-${i}-${k}`);
        boxA(uu0 - 0.03, vv0 - 0.03, uu1 + 0.03, vv1 + 0.03, top, top + 0.06, 0xb9b4a8);
      }
    }
    for (let k = 0; k < cafeStairN; k++) {
      const v1 = CC.stairV - k * 0.3;
      const v0 = v1 - 0.3;
      const top = fy + (k + 1) * cafeStairR;
      const [cx, cz] = WA((CC.stairU + CC.u1) / 2, (v0 + v1) / 2);
      fixB.addGeo(UNIT_BOX, boxMatrix(cx, (fy - 0.2 + top) / 2, cz, frameRot, CC.u1 - CC.stairU, top - fy + 0.2, 0.3), k % 2 ? 0xc8c3b8 : 0xd2cdc2);
      colliders.push(makeRotatedBoxCollider(`clb-cafe-step-${k}`, cx, cz, frameRot, 0, 0, CC.u1 - CC.stairU, 0.3, fy - 0.2, top, { isRoof: true }));
    }
    // The strip is covered=yes in OSM: a flat dark canopy over it at the shopfront's head height,
    // resting on the court's south wall (look generic)
    {
      const cy = fy + 3.2;
      boxA(CC.u0, CC.faceV, -308.9, CC.v1 + 0.25, cy, cy + 0.18, 0x4a4f55);
      const [ccx, ccz] = WA((CC.u0 - 308.9) / 2, (CC.faceV + CC.v1) / 2);
      colliders.push(makeRotatedBoxCollider('clb-cafe-canopy-top', ccx, ccz, frameRot, 0, 0, -308.9 - CC.u0, CC.v1 + 0.25 - CC.faceV, cy, cy + 0.18, { isRoof: true }));
      for (let u = CC.u0 + 2.0; u < -309.5; u += 3.6) boxA(u - 0.5, CC.v0 - 0.2, u + 0.5, CC.v0 + 0.2, cy - 0.03, cy, 0xf4f2ea); // downlights
    }
    // Outdoor seating along the OSM seating strip (2-seat tables, generic)
    for (let u = CC.u0 + 1.4; u <= -309.9; u += 2.5) cafeTables.push(WA(u, (CC.v0 + CC.v1) / 2 + 0.2));
  }
  // The foyer (door, lifts, stair, art space, piano) stays clear of study tables
  {
    keepouts.push([WA(liftU - 6, GANTRY_V - 0.5), WA(hallEastU + 1, GANTRY_V - 0.5), WA(hallEastU + 1, liftV + 30), WA(liftU - 6, liftV + 30)]);
    for (const sp of solids) keepouts.push(sp);
  }
  // Book Drop (map: by the Kent Ridge Crescent entrance, "Available 24/7"): a returns chute
  // unit outside, beside the door on the colonnade landing
  if (main) {
    const tx = -main.nz;
    const tz = main.nx;
    const rot = Math.atan2(main.nx, main.nz);
    for (const side of [1, -1]) {
      const bx = main.x + tx * side * 2.7 + main.nx * 0.55;
      const bz = main.z + tz * side * 2.7 + main.nz * 0.55;
      if (facadeColumns.some(([cx, cz]) => Math.hypot(cx - bx, cz - bz) < 1.2)) continue;
      fixB.addGeo(UNIT_BOX, boxMatrix(bx, fy + 0.65, bz, rot, 1.0, 1.3, 0.6), 0x55606b);
      fixB.addGeo(UNIT_BOX, boxMatrix(bx + main.nx * 0.31, fy + 1.0, bz + main.nz * 0.31, rot, 0.6, 0.08, 0.02), 0x15181b);
      // sign on its face (outward)
      const rect = atlas.signs.bookdrop;
      const w = 0.9;
      const h = w * ((rect[3] - rect[1]) / (rect[2] - rect[0])) * (ATLAS_H / 1024);
      const ax = bx + main.nx * 0.311 + (tx * w) / 2;
      const az = bz + main.nz * 0.311 + (tz * w) / 2;
      const ex = bx + main.nx * 0.311 - (tx * w) / 2;
      const ez = bz + main.nz * 0.311 - (tz * w) / 2;
      const y0 = fy + 0.62 - h / 2;
      const q = [new THREE.Vector3(ax, y0, az), new THREE.Vector3(ex, y0, ez), new THREE.Vector3(ex, y0 + h, ez), new THREE.Vector3(ax, y0 + h, az)];
      const nrm = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(q[1], q[0]), new THREE.Vector3().subVectors(q[3], q[0]));
      if (nrm.x * main.nx + nrm.z * main.nz > 0) signB.addQuad(q[0], q[1], q[2], q[3], rect);
      else signB.addQuad(q[1], q[0], q[3], q[2], rect);
      colliders.push(makeRotatedBoxCollider('clb-l1-bookdrop', bx, bz, rot, 0, 0, 1.0, 0.6, fy, fy + 1.3));
      break;
    }
  }

  // ---------------- Column grid (7.2 m) ----------------
  const colH = ceilY - fy;
  const colPts: P2[] = [];
  const CG = 7.2;
  for (let u = Math.ceil(minU / CG) * CG; u <= maxU; u += CG) {
    for (let v = Math.ceil(minV / CG) * CG; v <= maxV; v += CG) {
      const [x, z] = toW(u, v);
      if (!inside(x, z, 2.0)) continue;
      if (solids.some((sp) => pointInPoly(x, z, sp))) continue;
      colPts.push([x, z]);
    }
  }
  if (colPts.length) {
    const im = new THREE.InstancedMesh(makeColumnGeo(colH), matFix, colPts.length);
    const m = new THREE.Matrix4();
    colPts.forEach(([x, z], i) => {
      im.setMatrixAt(i, m.makeRotationY(frameRot).setPosition(x, fy, z));
      colliders.push(makeRotatedBoxCollider(`clb-l1-col-${i}`, x, z, frameRot, 0, 0, 0.94, 0.94, fy, ceilY));
    });
    im.castShadow = false;
    im.receiveShadow = true;
    group.add(im);
  }
  const nearCol = (x: number, z: number, r: number): boolean => colPts.some(([cx, cz]) => Math.hypot(cx - x, cz - z) < r);

  // Anna's x Union seating (generic 2-seat cafe tables, low confidence): inside on the tiled floor
  // clear of the counters and the door, outside on the OSM seating strip
  if (cafeOn) {
    const inner: P2[] = [];
    const door = doors.find((d) => d.kind === 'cafe');
    for (let u = CAFE_WALL_U + 1.6; u < -309; u += 2.9) {
      for (let v = cafeSeatV; v < 119; v += 2.7) {
        const [x, z] = WA(u, v);
        if (!inside(x, z, 0.9) || nearCol(x, z, 1.25)) continue;
        if (door && Math.hypot(x - door.x, z - door.z) < 2.6) continue;
        inner.push([x, z]);
      }
    }
    // (keep the walk from the door to the steps clear)
    const doorU = door ? A(door.x, door.z)[0] : 1e9;
    const all = [...inner, ...cafeTables.filter(([x, z]) => Math.abs(A(x, z)[0] - doorU) > 1.9)];
    all.forEach(([x, z], i) => {
      const [u, v] = A(x, z);
      boxA(u - 0.36, v - 0.36, u + 0.36, v + 0.36, fy + 0.72, fy + 0.76, 0x8a6a4a, `clb-cafe-table-${i}`);
      boxA(u - 0.05, v - 0.05, u + 0.05, v + 0.05, fy, fy + 0.72, 0x222426);
      boxA(u - 0.25, v - 0.25, u + 0.25, v + 0.25, fy, fy + 0.03, 0x222426);
      for (const sd of [-1, 1]) {
        const cu = u + sd * 0.62;
        boxA(cu - 0.2, v - 0.21, cu + 0.2, v + 0.21, fy + 0.42, fy + 0.46, i < inner.length ? 0x5a4636 : 0x3a3d40);
        boxA(cu + sd * 0.17, v - 0.21, cu + sd * 0.21, v + 0.21, fy + 0.46, fy + 0.86, i < inner.length ? 0x5a4636 : 0x3a3d40);
        for (const lu of [-0.16, 0.16]) for (const lv of [-0.17, 0.17]) boxA(cu + lu - 0.02, v + lv - 0.02, cu + lu + 0.02, v + lv + 0.02, fy, fy + 0.42, 0x222426);
      }
    });
  }

  // Photo booth (OSM n3445966846 amenity=photo_booth, just inside the Forum glass wall east of
  // the main entrance): a generic enclosed booth, curtain side facing the concourse (west, -u).
  // Size/look/facing low confidence (no photo).
  {
    let [pu, pv] = A(OSM_PHOTO_BOOTH[0], OSM_PHOTO_BOOTH[1]);
    // nudge off a column (along u, away from it)
    for (let tries = 0; tries < 4; tries++) {
      const hit = colPts.find(([x, z]) => {
        const [cu, cv] = A(x, z);
        return Math.abs(cu - pu) < 0.55 + 0.6 && Math.abs(cv - pv) < 0.9 + 0.6;
      });
      if (!hit) break;
      const cu = A(hit[0], hit[1])[0];
      pu = cu + Math.sign(pu - cu || 1) * 1.2;
    }
    const u0 = pu - 0.55;
    const u1 = pu + 0.55;
    const v0 = pv - 0.9;
    const v1 = pv + 0.9;
    if ([WA(u0, v0), WA(u1, v0), WA(u0, v1), WA(u1, v1)].every(([x, z]) => inside(x, z, 0.1))) {
      boxA(u0 + 0.05, v0, u1, v1, fy, fy + 2.1, 0x2a2d33, 'clb-l1-photobooth');
      boxA(u0, v0 + 0.15, u0 + 0.05, v0 + 0.95, fy + 0.35, fy + 1.95, 0x8c1d2c); // curtain
      boxA(u0, v0 + 1.05, u0 + 0.06, v1 - 0.1, fy + 1.1, fy + 1.6, 0xf2f2ee, undefined); // sample-print panel
      boxA(u0 + 0.05, v0 - 0.02, u1, v1 + 0.02, fy + 2.1, fy + 2.3, 0xe9e7e2); // lit header
      keepouts.push([WA(u0 - 1.2, v0 - 0.4), WA(u1 + 0.4, v0 - 0.4), WA(u1 + 0.4, v1 + 0.4), WA(u0 - 1.2, v1 + 0.4)]);
    }
  }
  // ---------------- Reserved Books & Readings: shelf ranges in the hall's southern lobe ----------------
  // Ranges run along v, 1.2 m apart aisles; each range = double-sided units 1.0 m wide.
  const shelfUnits: { x: number; z: number }[] = [];
  {
    // pick the lowest-v third of the hall (the arm toward Kent Ridge Crescent's south bend)
    const vCut = h1MinV + (h1MaxV - h1MinV) * 0.3;
    const unitW = 1.0;
    const depth = 0.6;
    const pitch = 2.0; // range spacing
    let rbrCentre: P2 | null = null;
    let nUnits = 0;
    for (let u = minU + 2.5; u <= maxU - 2.5; u += pitch) {
      for (let v = h1MinV + 2.5; v <= vCut; v += unitW) {
        const [x, z] = toW(u, v);
        // (the RBR stays in the west lobe, behind its old east wall line)
        if (A(x, z)[0] > RBR_EAST_U - 1.4 - depth / 2) continue;
        const corners = [toW(u - depth / 2 - 0.2, v - 0.7), toW(u + depth / 2 + 0.2, v - 0.7), toW(u - depth / 2 - 0.2, v + 0.7), toW(u + depth / 2 + 0.2, v + 0.7)];
        if (!corners.every(([cx, cz]) => inside(cx, cz, 1.4))) continue;
        if (nearCol(x, z, 1.3) || inKeepout(x, z)) continue;
        // range rotation: local +Z (book face) points along +u
        addUvBox(atlasB, x, fy + 1.05, z, frameRot + Math.PI / 2, unitW, 2.1, depth, {
          front: atlas.books,
          back: atlas.books,
          side: atlas.green,
          top: atlas.green,
        });
        shelfUnits.push({ x, z });
        nUnits++;
        if (!rbrCentre) rbrCentre = [x, z];
      }
    }
    // Timber end panels where a range starts/stops (unit with no neighbour along v)
    const has = (x: number, z: number): boolean => shelfUnits.some((s) => Math.hypot(s.x - x, s.z - z) < 0.2);
    for (const s of shelfUnits) {
      const [u, v] = toL(s.x, s.z);
      for (const dv of [-1, 1]) {
        const [nx, nz] = toW(u, v + dv * unitW);
        if (has(nx, nz)) continue;
        const [ex, ez] = toW(u, v + dv * (unitW / 2 + 0.03));
        addUvBox(atlasB, ex, fy + 1.08, ez, frameRot, depth + 0.06, 2.16, 0.06, {
          front: atlas.wood,
          back: atlas.wood,
          side: atlas.wood,
          top: atlas.wood,
        });
      }
    }
    // One collider per contiguous run of units in a range (was one per unit): group by u, merge along v.
    {
      const ranges = new Map<string, number[][]>();
      for (const s of shelfUnits) {
        const [u, v] = toL(s.x, s.z);
        const key = String(Math.round(u * 4));
        const r = ranges.get(key);
        if (r) r.push([u, v]);
        else ranges.set(key, [[u, v]]);
      }
      let nRun = 0;
      for (const units of ranges.values()) {
        units.sort((p, q) => p[1] - q[1]);
        let start = 0;
        for (let k = 1; k <= units.length; k++) {
          if (k < units.length && units[k][1] - units[k - 1][1] < unitW * 1.5) continue;
          const u = units[start][0];
          const v0 = units[start][1] - unitW / 2;
          const v1 = units[k - 1][1] + unitW / 2;
          const [cx, cz] = toW(u, (v0 + v1) / 2);
          colliders.push(makeRotatedBoxCollider(`clb-l1-shelfrun-${nRun++}`, cx, cz, frameRot, 0, 0, depth, v1 - v0, fy, fy + 2.1));
          start = k;
        }
      }
    }
    if (rbrCentre && nUnits > 0) {
      let cu = 0;
      let cv = 0;
      for (const s of shelfUnits) {
        const [u, v] = toL(s.x, s.z);
        cu += u;
        cv += v;
      }
      cu /= shelfUnits.length;
      cv /= shelfUnits.length;
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (const s of shelfUnits) {
        const [u, v] = toL(s.x, s.z);
        u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
      }
      keepouts.push(rectW(u0 - 1.6, v0 - 1.6, u1 + 1.6, v1 + 1.6));
      const [hx, hz] = toW(cu, v1 + 1.4);
      hang('rbr', hx, hz, frameRot, 4.4);
    }
  }

  // ---------------- North-east part furnishings: CALR rooms, NUS Co-op shop ----------------
  const calrSets: { x: number; z: number; maroon: boolean }[] = [];
  if (neHall) {
    // CALR: 40 seats = 10 four-seat tables (5 per room), 4 wall TVs (2 per room); layout generic
    const rooms: [number, number][] = [[-349.9, CALR_SPLIT_U], [CALR_SPLIT_U, COOP_U]];
    rooms.forEach(([ru0, ru1], r) => {
      let n = 0;
      for (let v = CALR_V1 - 2.0; v > 40 && n < 5; v -= 3.0) {
        for (let u = ru0 + 1.9; u <= ru1 - 2.2 && n < 5; u += 2.7) {
          const [x, z] = WA(u, v);
          const corners = [WA(u - 1.1, v - 1.4), WA(u + 1.1, v - 1.4), WA(u - 1.1, v + 1.4), WA(u + 1.1, v + 1.4)];
          if (!corners.every(([cx, cz]) => inside(cx, cz, 0.3))) continue;
          if (nearCol(x, z, 1.9)) continue;
          calrSets.push({ x, z, maroon: r === 1 });
          n++;
        }
      }
      // two wall-mounted TVs on the room's east wall, facing in (-u)
      const tvU = ru1 - 0.1;
      const tvN = scanEnd(tvU - 0.2, CALR_V1, -1, false, 40);
      for (const f of [0.3, 0.7]) {
        const v = tvN + (CALR_V1 - tvN) * f;
        if (!inside(...WA(tvU - 0.3, v), 0.9)) continue;
        boxA(tvU - 0.09, v - 0.78, tvU, v + 0.78, fy + 1.2, fy + 2.1, 0x141619);
        boxA(tvU - 0.1, v - 0.72, tvU - 0.09, v + 0.72, fy + 1.25, fy + 2.05, 0x2a3a4c);
      }
    });
    // NUS Co-op (no interior source: generic shop fit-out, low confidence): wall shelving on the
    // north wall, three gondola runs across the shop and a counter by the entrance.
    const shelfCols = [0xd9d2c0, 0x1d3d73, 0xef7c00, 0x7a1f24, 0x3b6e8f, 0xf0c94a, 0x2c2c2c];
    let gk = 0;
    const gondola = (u0: number, u1: number, vc: number, d: number, h: number, id: string): void => {
      // split into 1.2 m modules that dodge the columns
      for (let u = u0; u + 1.2 <= u1 + 0.01; u += 1.2) {
        const [x, z] = WA(u + 0.6, vc);
        if (nearCol(x, z, 1.15) || !inside(x, z, 0.3)) continue;
        boxA(u + 0.02, vc - d / 2, u + 1.18, vc + d / 2, fy, fy + h, 0xe6e8ea, `${id}-${u.toFixed(1)}`);
        for (let sh = 0; sh < 3; sh++) {
          const y = fy + 0.35 + sh * ((h - 0.5) / 3);
          boxA(u + 0.06, vc - d / 2 - 0.03, u + 1.14, vc + d / 2 + 0.03, y, y + 0.22, shelfCols[gk++ % shelfCols.length]);
        }
      }
    };
    gondola(COOP_U + 0.6, coopEastU - 0.6, COOP_V0 + 0.45, 0.5, 2.1, 'clb-l1-coop-wallshelf');
    for (const vc of [66.5, 71.5, 76.5]) gondola(COOP_U + 3.2, coopEastU - 3.0, vc, 0.9, 1.5, `clb-l1-coop-g${vc}`);
    {
      const u0 = COOP_U + 2.0;
      const u1 = u0 + 0.9;
      const v0 = COOP_DOOR[1] + 0.8;
      const v1 = Math.min(COOP_V1 - 0.6, v0 + 3.6);
      boxA(u0, v0, u1, v1, fy, fy + 1.05, 0xf2f1ed, 'clb-l1-coop-counter');
      boxA(u0 - 0.05, v0 - 0.05, u1 + 0.05, v1 + 0.05, fy + 1.05, fy + 1.1, 0x003d7c);
      boxA(u0 + 0.2, v0 + 0.6, u0 + 0.55, v0 + 1.0, fy + 1.1, fy + 1.4, 0x1d2024); // till
    }
  }

  // ---------------- Collaborative study tables (blue / maroon tub chairs) ----------------
  {
    const sets: { x: number; z: number; maroon: boolean }[] = [...calrSets];
    let k = 0;
    // (grid phase from the hall's own extent, so the north-east part doesn't shift the hall's tables)
    const v0Grid = h1MinV + 2.8 - Math.ceil((h1MinV - minV) / 3.4) * 3.4;
    for (let u = minU + 2.6; u <= maxU - 2.6; u += 3.6) {
      for (let v = v0Grid; v <= maxV - 2.8; v += 3.4) {
        const [x, z] = toW(u, v);
        k++;
        const corners = [toW(u - 1.1, v - 1.4), toW(u + 1.1, v - 1.4), toW(u - 1.1, v + 1.4), toW(u + 1.1, v + 1.4)];
        if (!corners.every(([cx, cz]) => inside(cx, cz, 0.6))) continue;
        if (corners.some(([cx, cz]) => inKeepout(cx, cz)) || inKeepout(x, z)) continue;
        if (nearCol(x, z, 1.9)) continue;
        sets.push({ x, z, maroon: (k * 7) % 5 < 2 });
      }
    }
    for (const maroon of [false, true]) {
      const list = sets.filter((s) => s.maroon === maroon);
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(makeStudySetGeo(maroon ? 0x6e2433 : 0x5363a8), matFix, list.length);
      const m = new THREE.Matrix4();
      list.forEach((s, i) => im.setMatrixAt(i, m.makeRotationY(frameRot + Math.PI / 2).setPosition(s.x, fy, s.z)));
      im.receiveShadow = true;
      group.add(im);
    }
    if (sets.length) {
      const mid = sets[Math.floor(sets.length / 2)];
      hang('study', mid.x, mid.z, frameRot, 4.2);
    }
  }

  // ---------------- Ceiling light panels (long rectangular, ref_02) ----------------
  {
    const pts: P2[] = [];
    for (let u = Math.ceil(minU / 3.6) * 3.6 + 1.8; u <= maxU; u += 3.6) {
      for (let v = Math.ceil(minV / 4.8) * 4.8 + 2.4; v <= maxV; v += 4.8) {
        const [x, z] = toW(u, v);
        if (inside(x, z, 1.2) && !nearCol(x, z, 1.2)) pts.push([x, z]);
      }
    }
    const geo = new THREE.BoxGeometry(0.6, 0.04, 2.4);
    const im = new THREE.InstancedMesh(geo, matPanel, pts.length);
    const m = new THREE.Matrix4();
    pts.forEach(([x, z], i) => im.setMatrixAt(i, m.makeRotationY(frameRot).setPosition(x, ceilY - 0.02, z)));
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
  add(atlasB, matAtlas);
  add(signB, matSign);
  add(glassB, matGlass, { order: 2 });
}

// =========================================================================== CL Forum

function makePavingTexture(): THREE.CanvasTexture {
  // Light grey square floor tiles with thin dark joints (generic: no sourced photo of the floor)
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#b9b5ad';
  g.fillRect(0, 0, 128, 128);
  let seed = 5;
  const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      const t = 0.9 + rnd() * 0.12;
      g.fillStyle = `rgb(${Math.round(186 * t)},${Math.round(182 * t)},${Math.round(174 * t)})`;
      g.fillRect(i * 32 + 1, j * 32 + 1, 30, 30);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * The CL Forum: the open ground floor under the CLB main block south of the Level 1 glass wall
 * (carve 'clb-forum' in canteens.ts). Sourced: OSM node "Central Forum" (-377, 13) and the
 * vending machine / ATM nodes inside the footprint (placed at their nodes); the "Library Main Entrance
 * (facing CL Forum)" (OSM entrance=main) on the glass wall; the footway w611878399 that crosses
 * the forum west-east at v ~143 (so the forum is open on both sides there); open pilotis ground
 * floor under the block (references/clb-forum/ref_01).
 * Low confidence: the deck level (= Level 1 floor, since the main door is level with it), the
 * west steps down to Kent Ridge Crescent's side and east steps up to the footway (the 23 m DTM
 * falls ~3 m west / rises ~2.5 m east of the floor), column grid, vending/ATM facing and looks, lights.
 */
export function buildClbForum(
  root: THREE.Object3D,
  forum: CanteenCarve,
  hallCarve: CanteenCarve,
  terrain: TerrainQuery,
  colliders: ColliderBox[],
  glowTargets: GlowTarget[],
  facadeColumns: P2[],
  datumY: number,
  south: CanteenCarve | null = null,
  south2: CanteenCarve | null = null
): void {
  const region = forum.hall;
  const fy = hallCarve.floorY;
  const low = forum.floorY;
  const slab = forum.slabTop;
  const gh = (x: number, z: number): number => terrain.getGroundHeight(x, z);
  const group = new THREE.Group();
  group.name = 'clb-forum';
  root.add(group);

  const F = dominantFrame(forum.framePoly ?? forum.hostPoly);
  const vx = -F.uz;
  const vz = F.ux;
  const toW = (u: number, v: number): P2 => [F.ox + F.ux * u + vx * v, F.oz + F.uz * u + vz * v];
  const toL = (x: number, z: number): P2 => [(x - F.ox) * F.ux + (z - F.oz) * F.uz, (x - F.ox) * vx + (z - F.oz) * vz];
  const frameRot = Math.atan2(-F.uz, F.ux);
  const A = (x: number, z: number): P2 => [x * F.ux + z * F.uz, -x * F.uz + z * F.ux];
  const WA = (u: number, v: number): P2 => [u * F.ux - v * F.uz, u * F.uz + v * F.ux];
  let u0 = Infinity;
  let u1 = -Infinity;
  let v0 = Infinity;
  let v1 = -Infinity;
  for (const [x, z] of region) {
    const [u, v] = A(x, z);
    u0 = Math.min(u0, u);
    u1 = Math.max(u1, u);
    v0 = Math.min(v0, v);
    v1 = Math.max(v1, v);
  }

  // frame v of the south part's far (south) end, for the facade columns carried down below
  let southV1 = v1;
  for (const c of [south, south2]) if (c) for (const [x, z] of c.hall) southV1 = Math.max(southV1, A(x, z)[1]);

  const matFix = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.7,
    metalness: 0.05,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.05,
  });
  matFix.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n#ifdef USE_COLOR\n  totalEmissiveRadiance *= vColor.rgb;\n#endif'
    );
  };
  glowTargets.push({ material: matFix, dayEmissive: 0.05, nightEmissive: 0.3 });
  const matPave = new THREE.MeshStandardMaterial({
    map: makePavingTexture(),
    vertexColors: true,
    roughness: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -8,
  });
  const matDeck = new THREE.MeshStandardMaterial({ color: 0xcdc8bd, roughness: 0.9 });
  const matPanel = new THREE.MeshStandardMaterial({
    color: 0xf7f8fb,
    emissive: new THREE.Color(0xf4f6ff),
    emissiveIntensity: 0.5,
    roughness: 0.3,
  });
  glowTargets.push({ material: matPanel, dayEmissive: 0.5, nightEmissive: 1.6 });
  const matGlass = new THREE.MeshStandardMaterial({
    color: 0xa9c4cf,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.3,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const matScreen = new THREE.MeshStandardMaterial({
    vertexColors: true,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.35,
    roughness: 0.35,
  });
  matScreen.onBeforeCompile = matFix.onBeforeCompile;
  glowTargets.push({ material: matScreen, dayEmissive: 0.35, nightEmissive: 0.9 });

  // Soffit: the slab underside, lit like the Level 1 ceiling (the sun never reaches it)
  const matSoffit = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    emissive: new THREE.Color(0xd8d6d0),
    emissiveIntensity: 0.28,
  });
  glowTargets.push({ material: matSoffit, dayEmissive: 0.28, nightEmissive: 0.45 });
  const soffitB = new Batch();
  addSurface(soffitB, region, () => slab - 0.01, false, new THREE.Color(0xeeede8), 0);
  const fixB = new Batch();
  const paveB = new Batch();
  const glassB = new Batch();
  const screenB = new Batch();
  const boxA = (a0: number, b0: number, a1: number, b1: number, y0: number, y1: number, color: number, batch = fixB): void => {
    const [cx, cz] = WA((a0 + a1) / 2, (b0 + b1) / 2);
    batch.addGeo(UNIT_BOX, boxMatrix(cx, (y0 + y1) / 2, cz, frameRot, a1 - a0, y1 - y0, b1 - b0), color);
  };
  const colA = (id: string, a0: number, b0: number, a1: number, b1: number, y0: number, y1: number): void => {
    const [cx, cz] = WA((a0 + a1) / 2, (b0 + b1) / 2);
    colliders.push(makeRotatedBoxCollider(id, cx, cz, frameRot, 0, 0, a1 - a0, b1 - b0, y0, y1, { isRoof: true }));
  };

  // ---------------- West steps down to grade (toward Kent Ridge Crescent / the covered walkway) ----------------
  let gFoot = 0;
  let nFoot = 0;
  for (let v = v0 + 1; v <= v1 - 1; v += 2) {
    gFoot += gh(...WA(u0 - 0.8, v));
    nFoot++;
  }
  gFoot /= Math.max(1, nFoot);
  const TREAD = 0.32;
  let uS = u0;
  const westDrop = fy - gFoot;
  if (westDrop > 0.2) {
    const n = Math.ceil(westDrop / 0.16);
    const r = westDrop / n;
    uS = u0 + (n - 1) * TREAD + 0.2;
    for (let k = 0; k < n - 1; k++) {
      const a1 = uS - k * TREAD;
      const a0 = a1 - TREAD;
      const top = fy - (k + 1) * r;
      boxA(a0, v0, a1, v1, low - 0.2, top, k % 2 ? 0xc8c3b8 : 0xd2cdc2);
      colA(`clb-forum-wstep-${k}`, a0, v0, a1, v1, low - 0.2, top);
    }
  }

  // ---------------- The level deck (Level 1 floor), dug into the slope on the east ----------------
  const [px, pz] = WA(uS, v0);
  const deck = clipPolyHalfPlane(region, px, pz, F.ux, F.uz);
  if (deck.length >= 3) {
    addExtrudedPoly(group, deck, undefined, low - 0.2, fy - 0.01, matDeck, false, true);
    addSurface(paveB, deck, () => fy + 0.01, true, new THREE.Color(0xffffff), 1 / 2.4);
    terrain.addTerrainCuts?.([{ poly: deck, y: fy - 0.04 }]);
    terrain.addGroundPads?.([{ poly: deck, y: fy }]);
  }

  // ---------------- East steps up to the footway (OSM w611878399 leaves the forum at v ~143) ----------------
  const vE0 = 139.5;
  const vE1 = 147.5;
  const gTop = gh(...WA(u1 + 0.8, (vE0 + vE1) / 2));
  const eastRise = gTop - fy;
  let uE = u1;
  if (eastRise > 0.2) {
    const n = Math.min(Math.ceil(eastRise / 0.16), Math.floor((u1 - uS - 10) / TREAD));
    const r = eastRise / n;
    uE = u1 - n * TREAD;
    for (let k = 0; k < n; k++) {
      const a0 = uE + k * TREAD;
      const top = fy + (k + 1) * r;
      boxA(a0, vE0, u1, vE1, fy - 0.1, top, k % 2 ? 0xc8c3b8 : 0xd2cdc2);
      colA(`clb-forum-estep-${k}`, a0, vE0, a0 + TREAD, vE1, fy - 0.1, top);
    }
    // stair cheek walls up to the landing
    for (const vv of [vE0 - 0.2, vE1]) boxA(uE, vv, u1, vv + 0.2, fy, gTop + 0.1, 0xd9d4c8);
    colA('clb-forum-echeek-0', uE, vE0 - 0.2, u1, vE0, fy, gTop + 0.1);
    colA('clb-forum-echeek-1', uE, vE1, u1, vE1 + 0.2, fy, gTop + 0.1);
  }

  // ---------------- Retaining walls (ground above the deck) / glass balustrade (ground below) ----------------
  {
    const sign = signedAreaXZ(deck) >= 0 ? 1 : -1;
    const fc = forum.cuts[0];
    const onWall = (p: P2): boolean => Math.abs((p[0] - fc.px) * fc.nx + (p[1] - fc.pz) * fc.nz) < 0.05;
    // (the south edge is open onto the forum's south part at the same level when it is built)
    const sc = forum.cuts[1];
    const onSouth = (p: P2): boolean => !!south && Math.abs((p[0] - sc.px) * sc.nx + (p[1] - sc.pz) * sc.nz) < 0.05;
    for (let i = 0; i < deck.length; i++) {
      const a = deck[i];
      const b = deck[(i + 1) % deck.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.5 || (onWall(a) && onWall(b)) || (onSouth(a) && onSouth(b))) continue;
      const [ua] = A(a[0], a[1]);
      const [ub] = A(b[0], b[1]);
      if (Math.abs(ua - uS) < 0.05 && Math.abs(ub - uS) < 0.05) continue; // west steps
      const tx = (b[0] - a[0]) / len;
      const tz = (b[1] - a[1]) / len;
      const nx = sign * tz;
      const nz = -sign * tx;
      const rot = Math.atan2(nx, nz);
      const segs = Math.max(1, Math.round(len / 1.5));
      type Run = { kind: 'wall' | 'rail'; s0: number; s1: number; top: number };
      const runs: Run[] = [];
      for (let k = 0; k < segs; k++) {
        const s0 = (len * k) / segs;
        const s1 = (len * (k + 1)) / segs;
        const sm = (s0 + s1) / 2;
        const mx = a[0] + tx * sm;
        const mz = a[1] + tz * sm;
        const [, vm] = A(mx, mz);
        const ox = mx + nx * 0.6;
        const oz = mz + nz * 0.6;
        // inside the block's solid mass (the core south of the forum): nothing to build
        if (pointInPoly(ox, oz, forum.hostPoly) && distToEdges(ox, oz, forum.hostPoly) > 2.2) continue;
        if (A(mx, mz)[0] > uE - 0.1 && vm > vE0 - 0.3 && vm < vE1 + 0.3) continue; // east steps
        const g = Math.max(gh(ox, oz), gh(ox + tx * (s1 - sm), oz + tz * (s1 - sm)), gh(ox - tx * (sm - s0), oz - tz * (sm - s0)));
        const kind = g > fy + 0.12 ? 'wall' : g < fy - 0.35 ? 'rail' : null;
        if (!kind) continue;
        const top = kind === 'wall' ? g + 0.08 : fy + 1.1;
        const last = runs[runs.length - 1];
        if (last && last.kind === kind && Math.abs(last.s1 - s0) < 1e-6) {
          last.s1 = s1;
          last.top = Math.max(last.top, top);
        } else runs.push({ kind, s0, s1, top });
      }
      runs.forEach((rn, j) => {
        const sm = (rn.s0 + rn.s1) / 2;
        const L = rn.s1 - rn.s0;
        const cx = a[0] + tx * sm - nx * 0.12;
        const cz = a[1] + tz * sm - nz * 0.12;
        if (rn.kind === 'wall') {
          // per segment heights for the look, one collider per run
          const n = Math.max(1, Math.round(L / 1.5));
          for (let k = 0; k < n; k++) {
            const t0 = rn.s0 + (L * k) / n;
            const t1 = rn.s0 + (L * (k + 1)) / n;
            const tm = (t0 + t1) / 2;
            const ox = a[0] + tx * tm + nx * 0.6;
            const oz = a[1] + tz * tm + nz * 0.6;
            const g = Math.max(gh(ox, oz), gh(ox + tx * (t1 - tm), oz + tz * (t1 - tm)), gh(ox - tx * (tm - t0), oz - tz * (tm - t0)));
            fixB.addGeo(UNIT_BOX, boxMatrix(a[0] + tx * tm - nx * 0.12, (fy + g + 0.08) / 2, a[1] + tz * tm - nz * 0.12, rot, t1 - t0, g + 0.08 - fy, 0.25), 0xd9d4c8);
          }
          colliders.push(makeRotatedBoxCollider(`clb-forum-ret-${i}-${j}`, cx, cz, rot, 0, 0, L, 0.25, fy - 0.1, rn.top, { isRoof: true }));
        } else {
          glassB.addGeo(UNIT_BOX, boxMatrix(cx, fy + 0.55, cz, rot, L, 1.1, 0.03), 0xffffff);
          fixB.addGeo(UNIT_BOX, boxMatrix(cx, fy + 1.1, cz, rot, L, 0.05, 0.07), 0x8d949a);
          for (let k = 0; k <= Math.max(1, Math.round(L / 1.5)); k++) {
            const t = rn.s0 + (L * k) / Math.max(1, Math.round(L / 1.5));
            fixB.addGeo(UNIT_BOX, boxMatrix(a[0] + tx * t - nx * 0.12, fy + 0.55, a[1] + tz * t - nz * 0.12, rot, 0.05, 1.1, 0.05), 0x8d949a);
          }
          colliders.push(makeRotatedBoxCollider(`clb-forum-rail-${i}-${j}`, cx, cz, rot, 0, 0, L, 0.2, fy, fy + 1.1));
        }
      });
    }
  }

  // ---------------- Pilotis: square white columns on the 7.2 m grid (low confidence) ----------------
  const colPts: P2[] = [];
  {
    const CG = 7.2;
    let lu0 = Infinity;
    let lu1 = -Infinity;
    let lv0 = Infinity;
    let lv1 = -Infinity;
    for (const [x, z] of region) {
      const [u, v] = toL(x, z);
      lu0 = Math.min(lu0, u);
      lu1 = Math.max(lu1, u);
      lv0 = Math.min(lv0, v);
      lv1 = Math.max(lv1, v);
    }
    for (let u = Math.ceil(lu0 / CG) * CG; u <= lu1; u += CG) {
      for (let v = Math.ceil(lv0 / CG) * CG; v <= lv1; v += CG) {
        const [x, z] = toW(u, v);
        if (!pointInPoly(x, z, region) || distToEdges(x, z, region) < 2.6) continue;
        const [au, av] = A(x, z);
        if (au > uE - 3.5 && av > vE0 - 1.5 && av < vE1 + 1.5) continue; // keep the east steps' approach clear
        if (Math.hypot(x - MAIN_ENTRANCE[0], z - MAIN_ENTRANCE[1]) < 4) continue;
        colPts.push([x, z]);
      }
    }
    colPts.forEach(([x, z], i) => {
      const base = A(x, z)[0] < uS ? low - 0.2 : fy;
      fixB.addGeo(UNIT_BOX, boxMatrix(x, (base + slab) / 2, z, frameRot, 0.9, slab - base, 0.9), 0xeeede8);
      colliders.push(makeRotatedBoxCollider(`clb-forum-col-${i}`, x, z, frameRot, 0, 0, 0.9, 0.9, base, slab));
    });
    // The block's facade columns start at its datum: carry the ones standing in the forum
    // down to the deck / the west steps' foot
    for (const [x, z] of facadeColumns) {
      const [au, av] = A(x, z);
      if (av < v0 - 0.6 || av > (south ? southV1 : v1) + 0.6 || au < u0 - 1.2 || au > u1 + 1.2) continue;
      const base = au < uS || av > v1 + 0.6 ? Math.min(gh(x, z), fy) - 0.3 : fy - 0.1;
      if (datumY > base + 0.05) fixB.addGeo(UNIT_BOX, boxMatrix(x, (base + datumY + 0.2) / 2, z, 0, 1.05, datumY + 0.2 - base, 1.05), 0xf0efea);
    }
  }

  // ---------------- Vending machines + ATM at their OSM nodes (2026-12-14 API pull) ----------------
  // All four stand in a line at frame v ~141, just north of the footway w611878399 that crosses
  // the forum at v ~143, so they are drawn facing it (south, +v; facing is low confidence).
  // Looks are generic (no photos): body colour / display per the node's vending tags only.
  {
    type Mach = { id: string; node: P2; w: number; body: number; kind: 'atm' | 'snack' | 'kit' | 'sandwich' };
    const machines: Mach[] = [
      // amenity=atm, operator=POSB (operator not drawn: no sourced look)
      { id: 'atm', node: OSM_ATM, w: 0.9, body: 0x5a626b, kind: 'atm' },
      // amenity=vending_machine, vending=drinks;food;books, cash/coins
      { id: 'vend-snack', node: OSM_VEND_SNACK, w: 1.1, body: 0xb3202a, kind: 'snack' },
      // vending=covid-19_test_kit, credit cards (mapped 2021; may be gone since)
      { id: 'vend-kit', node: OSM_VEND_KIT, w: 0.9, body: 0xe8e6e0, kind: 'kit' },
      // vending=sandwich
      { id: 'vend-sandwich', node: OSM_VEND_SANDWICH, w: 1.0, body: 0x2c7a3a, kind: 'sandwich' },
    ];
    const D = 0.8;
    for (const m of machines) {
      let [mu, mv] = A(m.node[0], m.node[1]);
      // keep clear of a pilotis column / the west steps (nudge along the line, never across it)
      for (let tries = 0; tries < 6; tries++) {
        const hit = colPts.find(([x, z]) => {
          const [cu, cv] = A(x, z);
          return Math.abs(cu - mu) < m.w / 2 + 0.55 && Math.abs(cv - mv) < D / 2 + 0.55;
        });
        if (!hit) break;
        const cu = A(hit[0], hit[1])[0];
        mu = cu + Math.sign(mu - cu || 1) * (m.w / 2 + 0.6);
      }
      mu = Math.max(mu, uS + m.w / 2 + 0.2);
      if (mu + m.w / 2 > uE - 0.2 && mv + D / 2 > vE0 - 0.3) mu = uE - 0.2 - m.w / 2;
      const a0 = mu - m.w / 2;
      const a1 = mu + m.w / 2;
      const b0 = mv - D / 2;
      const b1 = mv + D / 2; // front face
      const h = m.kind === 'atm' ? 1.9 : 1.85;
      boxA(a0, b0, a1, b1, fy, fy + h, m.body);
      if (m.kind === 'atm') {
        boxA(a0 + 0.2, b1, a1 - 0.2, b1 + 0.02, fy + 1.15, fy + 1.5, 0x9fd0ff, screenB); // screen
        boxA(a0 + 0.15, b1, a1 - 0.15, b1 + 0.22, fy + 0.95, fy + 1.0, 0x30363c); // keypad shelf
        boxA(a0 + 0.1, b1, a1 - 0.1, b1 + 0.04, fy + 1.62, fy + 1.82, 0x2b2f33); // hood
      } else {
        // glass display window (lit) + payment panel on the right
        const pw = m.kind === 'kit' ? 0.3 : 0.24;
        boxA(a0 + 0.08, b1, a1 - pw - 0.12, b1 + 0.02, fy + 0.7, fy + 1.72, 0xf2f2ee, screenB);
        boxA(a1 - pw - 0.06, b1, a1 - 0.06, b1 + 0.03, fy + 0.95, fy + 1.35, 0x30363c);
        boxA(a0 + 0.08, b1, a1 - pw - 0.12, b1 + 0.08, fy + 0.18, fy + 0.42, 0x23272b); // pickup bay
        if (m.kind === 'kit') boxA(a0, b1, a1, b1 + 0.01, fy + 1.74, fy + 1.82, 0xc8323c); // header band
      }
      colA(`clb-forum-${m.id}`, a0, b0, a1, b1 + 0.1, fy, fy + h);
    }
  }

  // ---------------- South part: bleachers, aisle steps, top walkway, lifts, second flight ----------------
  // OSM (2026 pull of the forum area): bleachers w1202236080 (leisure=bleachers, indoor area)
  // v ~149-167; indoor aisle steps w1201226902 along their east side (v 155 -> 164.4, incline up
  // southward), the indoor footway w1201226906 on top (v 164.4-169.2) where the footway
  // w1285164874 runs across west-east; the second flight w1201226905 (v 169.2 -> 176.3, up
  // southward) and footway w1201226901 out through the south face into the block south of it;
  // two lifts (highway=elevator, level 1;4, "actually 2 lifts") east of the aisle foot, joined
  // to it by footways w1501057100/01. Levels are low confidence: the steps climb south (incline
  // tags) but no ele/step_count is mapped and the 23 m DTM cannot resolve them, so the rises
  // are picked to keep headroom under the Level 2 slab (top walkway +1.8 m, south door +3.0 m).
  const southPts: { poly: P2[]; y: number }[] = [];
  if (south) {
    const sh = south.hall;
    let su0 = Infinity;
    let su1 = -Infinity;
    let sv0 = Infinity;
    let sv1 = -Infinity;
    for (const [x, z] of sh) {
      const [u, v] = A(x, z);
      su0 = Math.min(su0, u);
      su1 = Math.max(su1, u);
      sv0 = Math.min(sv0, v);
      sv1 = Math.max(sv1, v);
    }
    const vX = -F.uz;
    const vZ = F.ux;
    const clipV = (poly: P2[], v: number, keepAbove: boolean): P2[] => {
      const [px, pz] = WA(0, v);
      return poly.length < 3 ? poly : clipPolyHalfPlane(poly, px, pz, keepAbove ? vX : -vX, keepAbove ? vZ : -vZ);
    };
    const clipU = (poly: P2[], u: number, keepAbove: boolean): P2[] => {
      const [px, pz] = WA(u, 0);
      return poly.length < 3 ? poly : clipPolyHalfPlane(poly, px, pz, keepAbove ? F.ux : -F.ux, keepAbove ? F.uz : -F.uz);
    };
    const uRange = (poly: P2[]): [number, number] => {
      let a = Infinity;
      let b = -Infinity;
      for (const [x, z] of poly) {
        const u = A(x, z)[0];
        a = Math.min(a, u);
        b = Math.max(b, u);
      }
      return [a, b];
    };
    const ident = new THREE.Matrix4();
    const extr = (poly: P2[], y0: number, y1: number, color: number): void => {
      if (poly.length >= 3 && y1 > y0 + 0.005) fixB.addGeo(createExtrudedPolygonGeo(poly, undefined, y0, y1), ident, color);
    };
    const aisleA = A(-363.26, 38.96); // steps w1201226902, south-going start (bottom)
    const aisleB = A(-366.18, 47.95); // ... top
    const flight2B = A(-369.81, 59.28); // w1201226905 top (south end)
    const uAis = (aisleA[0] + aisleB[0] + flight2B[0]) / 3;
    const uAisW = uAis - 1.4;
    const uAisE = uAis + 1.4;
    const vF1a = aisleA[1];
    const vF1b = aisleB[1];
    const liftV = [A(-358.7, 37.17)[1], A(-360.04, 41.5)[1]];
    const vLobby = Math.max(...liftV) + 1.2;
    const bleachers: P2[] = [
      [-363.68, 32.15],
      [-368.96, 49.69],
      [-407.33, 36.84],
      [-406.26, 29.58],
      [-395.75, 22.14],
    ];
    const top = Math.min(fy + 1.8, slab - 2.5);
    const exitY = Math.min(top + 1.2, slab - 2.3);
    const cPave = new THREE.Color(0xffffff);

    // base fill up to the forum deck level (front area, lift lobby, strip west of the bleachers)
    extr(sh, south.floorY - 0.2, fy, 0xd9d4c8);
    addSurface(paveB, sh, () => fy + 0.01, true, cPave, 1 / 2.4);
    colA('clb-forum-s-base', su0, sv0, su1, sv1, south.floorY - 0.2, fy);
    southPts.push({ poly: sh, y: fy });
    terrain.addTerrainCuts?.([{ poly: sh, y: fy - 0.04 }]);

    // seating tiers on the bleachers' footprint, between the aisle foot and its top
    const NT = 6;
    const dT = (vF1b - vF1a) / NT;
    const rT = (top - fy) / NT;
    for (let k = 0; k < NT; k++) {
      const b0 = vF1a + k * dT;
      const b1 = b0 + dT;
      const poly = clipU(clipV(clipV(bleachers, b0, true), b1, false), uAisW, false);
      if (poly.length < 3) continue;
      const y = fy + (k + 1) * rT;
      extr(poly, fy, y, k % 2 ? 0xc8c3b8 : 0xd2cdc2);
      const [pu0] = uRange(poly);
      boxA(pu0 + 0.05, b0, uAisW, b0 + 0.06, y - 0.05, y + 0.004, 0xa3a49f); // grey nosing
      // inner u extent (the bleachers' west edge is slanted)
      const west = Math.max(uRange(clipV(bleachers, b0, true))[0], uRange(clipV(bleachers, b1, true))[0]);
      const westIn = Math.max(pu0, west);
      colA(`clb-forum-tier-${k}`, westIn, b0, uAisW, vF1b, fy, y);
    }

    // aisle steps up to the top walkway (OSM w1201226902)
    {
      const n = Math.max(3, Math.ceil((top - fy) / 0.16));
      const r = (top - fy) / n;
      const t = (vF1b - vF1a) / n;
      for (let k = 0; k < n; k++) {
        const y = fy + (k + 1) * r;
        boxA(uAisW, vF1a + k * t, uAisE, vF1a + (k + 1) * t, fy, y, k % 2 ? 0xc8c3b8 : 0xd2cdc2);
        colA(`clb-forum-aisle-${k}`, uAisW, vF1a + k * t, uAisE, vF1a + (k + 1) * t, fy, y);
      }
    }

    // top walkway across the back of the bleachers (OSM w1201226906 / w1285164874)
    const walk = clipU(clipV(sh, vF1b, true), uAisE, false);
    extr(walk, fy, top, 0xd9d4c8);
    addSurface(paveB, walk, () => top + 0.01, true, cPave, 1 / 2.4);
    colA('clb-forum-walk', su0, vF1b, uAisE, sv1, fy, top);
    southPts.push({ poly: walk, y: top });

    // solid east strip beyond the lift lobby + the two lift doors on its wall
    boxA(uAisE, vLobby, su1, sv1, fy, slab, 0xeeede8);
    colA('clb-forum-s-core', uAisE, vLobby, su1 + 0.1, sv1, fy, slab);
    for (const lv of liftV) {
      boxA(su1 - 0.06, lv - 0.75, su1, lv + 0.75, fy, fy + 2.35, 0x3a4047); // frame
      boxA(su1 - 0.09, lv - 0.6, su1 - 0.03, lv + 0.6, fy, fy + 2.15, 0xa7adb3); // brushed steel doors
      boxA(su1 - 0.1, lv - 0.01, su1 - 0.08, lv + 0.01, fy, fy + 2.15, 0x5b6168); // door split
      boxA(su1 - 0.08, lv + 0.95, su1 - 0.02, lv + 1.1, fy + 1.0, fy + 1.25, 0x30363c); // call buttons
    }

    // balustrades: open west face (ground falls to the covered CLB Plaza) and the walkway's
    // drop onto the strip west of the bleachers
    const rail = (id: string, a0: number, b0: number, a1: number, b1: number, y: number): void => {
      const along = a1 - a0 > b1 - b0;
      boxA(a0, b0, a1, b1, y, y + 1.1, 0xffffff, glassB);
      boxA(a0, b0, a1, b1, y + 1.08, y + 1.13, 0x8d949a);
      const L = along ? a1 - a0 : b1 - b0;
      const n = Math.max(1, Math.round(L / 1.5));
      for (let k = 0; k <= n; k++) {
        const c = (along ? a0 : b0) + (L * k) / n;
        if (along) boxA(c - 0.025, b0, c + 0.025, b1, y, y + 1.1, 0x8d949a);
        else boxA(a0, c - 0.025, a1, c + 0.025, y, y + 1.1, 0x8d949a);
      }
      colA(id, a0, b0, a1, b1, y, y + 1.1);
    };
    if (gh(...WA(su0 - 0.8, (sv0 + vF1b) / 2)) < fy - 0.35) rail('clb-forum-s-rail-w0', su0 + 0.05, sv0, su0 + 0.2, vF1b, fy);
    rail('clb-forum-s-rail-w1', su0 + 0.05, vF1b, su0 + 0.2, sv1, top);
    const tierWest = uRange(clipV(clipV(bleachers, vF1b - dT, true), vF1b, false))[0];
    if (tierWest - su0 > 0.6) rail('clb-forum-s-rail-n', su0 + 0.2, vF1b - 0.15, tierWest, vF1b, top);

    // second flight up to the south face (OSM w1201226905) and the door into the block south
    if (south2) {
      let w0 = Infinity;
      let w1 = -Infinity;
      let t1 = -Infinity;
      for (const [x, z] of south2.hall) {
        const [u, v] = A(x, z);
        w0 = Math.min(w0, u);
        w1 = Math.max(w1, u);
        t1 = Math.max(t1, v);
      }
      const vB = Math.min(flight2B[1], t1 - 1.2);
      extr(south2.hall, south2.floorY - 0.2, top, 0xd9d4c8);
      colA('clb-forum-s2-base', w0, sv1, w1, t1, south2.floorY - 0.2, top);
      const n = Math.max(3, Math.ceil((exitY - top) / 0.16));
      const r = (exitY - top) / n;
      const t = (vB - sv1) / n;
      for (let k = 0; k < n; k++) {
        const y = top + (k + 1) * r;
        boxA(w0, sv1 + k * t, w1, sv1 + (k + 1) * t, top, y, k % 2 ? 0xc8c3b8 : 0xd2cdc2);
        colA(`clb-forum-flight2-${k}`, w0, sv1 + k * t, w1, sv1 + (k + 1) * t, top, y);
      }
      boxA(w0, vB, w1, t1, top, exitY, 0xd2cdc2);
      colA('clb-forum-s2-landing', w0, vB, w1, t1, top, exitY);
      // glazed door (closed: the block beyond is not built inside)
      boxA(w0 + 0.2, t1 - 0.08, w1 - 0.2, t1 - 0.02, exitY, exitY + 2.2, 0x30363c);
      boxA(w0 + 0.3, t1 - 0.1, w1 - 0.3, t1 - 0.06, exitY + 0.05, exitY + 2.1, 0xffffff, glassB);
      colA('clb-forum-s2-door', w0, t1 - 0.12, w1, t1, exitY, slab);
      addSurface(soffitB, south2.hall, () => slab - 0.01, false, new THREE.Color(0xeeede8), 0);
    }
    addSurface(soffitB, sh, () => slab - 0.01, false, new THREE.Color(0xeeede8), 0);

    // pilotis on the same 7.2 m grid where they stand on a level floor (not on tiers / aisle)
    const CG = 7.2;
    const F0 = A(F.ox, F.oz);
    let k = 0;
    for (let u = F0[0] + Math.ceil((su0 - F0[0]) / CG) * CG; u <= su1; u += CG) {
      for (let v = F0[1] + Math.ceil((sv0 - F0[1]) / CG) * CG; v <= sv1; v += CG) {
        const [x, z] = WA(u, v);
        if (!pointInPoly(x, z, sh) || distToEdges(x, z, sh) < 2.6) continue;
        if (u > uAisW - 1 && v < vLobby + 1) continue;
        if (v > vF1a - 0.5 && v < vF1b + 0.5 && pointInPoly(x, z, bleachers)) continue;
        const base = v >= vF1b ? top : fy;
        fixB.addGeo(UNIT_BOX, boxMatrix(x, (base + slab) / 2, z, frameRot, 0.9, slab - base, 0.9), 0xeeede8);
        colliders.push(makeRotatedBoxCollider(`clb-forum-s-col-${k++}`, x, z, frameRot, 0, 0, 0.9, 0.9, base, slab));
        colPts.push([x, z]);
      }
    }
    // (first pad wins: the walkway before the base level under it)
    terrain.addGroundPads?.(southPts.reverse());
  }

  // ---------------- Soffit light panels ----------------
  {
    const pts: P2[] = [];
    const lit = [region, ...(south ? [south.hall] : [])];
    for (let u = Math.ceil(u0 / 3.6) * 3.6 + 1.8; u <= u1; u += 3.6) {
      for (let v = Math.ceil(v0 / 4.8) * 4.8 + 2.4; v <= southV1; v += 4.8) {
        const [x, z] = WA(u, v);
        if (!lit.some((r) => pointInPoly(x, z, r) && distToEdges(x, z, r) >= 2.6)) continue;
        if (colPts.some(([cx, cz]) => Math.hypot(cx - x, cz - z) < 1.4)) continue;
        pts.push([x, z]);
      }
    }
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.6, 0.04, 1.2), matPanel, pts.length);
    const m = new THREE.Matrix4();
    pts.forEach(([x, z], i) => im.setMatrixAt(i, m.makeRotationY(frameRot).setPosition(x, slab - 0.02, z)));
    if (pts.length) group.add(im);
  }

  const add = (b: Batch, mat: THREE.Material, opts: { shadow?: boolean; order?: number } = {}): void => {
    if (b.empty) return;
    const mesh = new THREE.Mesh(b.build(), mat);
    mesh.receiveShadow = true;
    mesh.castShadow = !!opts.shadow;
    if (opts.order) mesh.renderOrder = opts.order;
    group.add(mesh);
  };
  add(paveB, matPave);
  add(soffitB, matSoffit);
  add(fixB, matFix, { shadow: true });
  add(screenB, matScreen);
  add(glassB, matGlass, { order: 2 });
}
