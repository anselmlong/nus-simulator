import * as THREE from 'three';
import type { WorldData } from '../types';
import type { TerrainSystem } from './terrain';

/**
 * NUS campus wayfinding pylons (navy plinth sign, orange cap band, white building code),
 * one per NUS building, placed by scripts/enrich_world.py facing the nearest road.
 * All signs share one canvas atlas and one merged mesh -> a single draw call.
 */

const NAVY = '#003D7C';
const ORANGE = '#EF7C00';
const SLOT_W = 128;
const SLOT_H = 256;
const COLS = 16;

const SIGN_W = 1.15;
const SIGN_H = 2.6;
const SIGN_D = 0.26;

function splitName(name: string): { code: string; sub: string } {
  // "AS7 - Shaw Foundation Building" -> AS7 / Shaw Foundation Building
  let m = name.match(/^([A-Z]{1,4}\s?\d+[A-Z]?)\s*-\s*(.+)$/);
  if (m) return { code: m[1].replace(/\s+/g, ''), sub: m[2] };
  // "Lim Seng Tjoe Lecture Theatre (LT 27)" -> LT27 / Lim Seng Tjoe Lecture Theatre
  m = name.match(/^(.+?)\s*\(([A-Z]{1,4}\s?\d+[A-Z]?)\)$/);
  if (m) return { code: m[2].replace(/\s+/g, ''), sub: m[1] };
  // Short codes: COM1, LT 12, S4A, E1A, MD10, BIZ2
  if (/^[A-Z]{1,4}\s?\d+[A-Z]?$/.test(name)) return { code: name.replace(/\s+/g, ''), sub: '' };
  return { code: '', sub: name };
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawSlot(ctx: CanvasRenderingContext2D, ox: number, oy: number, name: string): void {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, SLOT_W, SLOT_H);
  ctx.fillStyle = ORANGE;
  ctx.fillRect(0, 0, SLOT_W, 22);
  // NUS footer mark
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(10, SLOT_H - 30, SLOT_W - 20, 1.5);
  ctx.font = '600 13px Archivo, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NUS', SLOT_W / 2, SLOT_H - 12);

  const { code, sub } = splitName(name);
  ctx.fillStyle = '#ffffff';
  let y = 40;
  if (code) {
    let size = 46;
    ctx.font = `800 ${size}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
    while (ctx.measureText(code).width > SLOT_W - 14 && size > 22) {
      size -= 2;
      ctx.font = `800 ${size}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
    }
    ctx.textBaseline = 'top';
    ctx.fillText(code, SLOT_W / 2, y);
    y += size + 10;
  }
  if (sub) {
    const size = code ? 14 : 19;
    ctx.font = `${code ? 500 : 700} ${size}px Archivo, Arial, sans-serif`;
    ctx.textBaseline = 'top';
    const lines = wrap(ctx, sub, SLOT_W - 16).slice(0, code ? 6 : 8);
    for (const ln of lines) {
      ctx.fillText(ln, SLOT_W / 2, y);
      y += size + 4;
    }
  }
  ctx.restore();
}

export function buildCampusSigns(world: WorldData, terrain: TerrainSystem, parent: THREE.Object3D): THREE.Mesh | null {
  const signs = world.signs ?? [];
  if (signs.length === 0) return null;
  const slots = signs.length + 1; // slot 0 = plain navy for sides
  const rows = Math.ceil(slots / COLS);
  const atlasH = THREE.MathUtils.ceilPowerOfTwo(rows * SLOT_H);
  const atlasW = COLS * SLOT_W;
  const canvas = document.createElement('canvas');
  canvas.width = atlasW;
  canvas.height = atlasH;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, atlasW, atlasH);
  signs.forEach((s, i) => {
    const slot = i + 1;
    drawSlot(ctx, (slot % COLS) * SLOT_W, Math.floor(slot / COLS) * SLOT_H, s.name);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const pos: number[] = [];
  const nrm: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const slotUV = (slot: number) => {
    const u0 = ((slot % COLS) * SLOT_W) / atlasW;
    const v1 = 1 - (Math.floor(slot / COLS) * SLOT_H) / atlasH;
    return [u0, v1 - SLOT_H / atlasH, u0 + SLOT_W / atlasW, v1];
  };
  const navyUV = [0.2 / COLS, 1 - 0.8 * (SLOT_H / atlasH), 0.8 / COLS, 1 - 0.2 * (SLOT_H / atlasH)];

  const quad = (
    m: THREE.Matrix4,
    nm: THREE.Matrix3,
    corners: number[][],
    normal: number[],
    uv: number[]
  ) => {
    const base = pos.length / 3;
    const uvc = [
      [uv[0], uv[1]],
      [uv[2], uv[1]],
      [uv[2], uv[3]],
      [uv[0], uv[3]],
    ];
    n.set(normal[0], normal[1], normal[2]).applyMatrix3(nm).normalize();
    for (let k = 0; k < 4; k++) {
      v.set(corners[k][0], corners[k][1], corners[k][2]).applyMatrix4(m);
      pos.push(v.x, v.y, v.z);
      nrm.push(n.x, n.y, n.z);
      uvs.push(uvc[k][0], uvc[k][1]);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  const hw = SIGN_W / 2;
  const hd = SIGN_D / 2;
  const m = new THREE.Matrix4();
  const nm = new THREE.Matrix3();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  signs.forEach((s, i) => {
    const gy = terrain.getGroundHeight(s.x, s.z);
    q.setFromAxisAngle(up, s.rot);
    m.compose(new THREE.Vector3(s.x, gy - 0.2, s.z), q, new THREE.Vector3(1, 1, 1));
    nm.getNormalMatrix(m);
    const face = slotUV(i + 1);
    const H = SIGN_H + 0.2;
    // front (+Z, faces road) and back (-Z) both carry the name
    quad(m, nm, [[-hw, 0, hd], [hw, 0, hd], [hw, H, hd], [-hw, H, hd]], [0, 0, 1], face);
    quad(m, nm, [[hw, 0, -hd], [-hw, 0, -hd], [-hw, H, -hd], [hw, H, -hd]], [0, 0, -1], face);
    quad(m, nm, [[hw, 0, hd], [hw, 0, -hd], [hw, H, -hd], [hw, H, hd]], [1, 0, 0], navyUV);
    quad(m, nm, [[-hw, 0, -hd], [-hw, 0, hd], [-hw, H, hd], [-hw, H, -hd]], [-1, 0, 0], navyUV);
    quad(m, nm, [[-hw, H, hd], [hw, H, hd], [hw, H, -hd], [-hw, H, -hd]], [0, 1, 0], navyUV);
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.1 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'nus-wayfinding-signs';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);

  // Re-draw once web fonts are ready so the atlas uses Barlow Condensed / Archivo
  if (document.fonts?.ready) {
    void document.fonts.ready.then(() => {
      ctx.fillStyle = NAVY;
      ctx.fillRect(0, 0, atlasW, atlasH);
      signs.forEach((s, i) => {
        const slot = i + 1;
        drawSlot(ctx, (slot % COLS) * SLOT_W, Math.floor(slot / COLS) * SLOT_H, s.name);
      });
      tex.needsUpdate = true;
    });
  }
  return mesh;
}
