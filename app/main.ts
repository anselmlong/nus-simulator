import * as THREE from 'three';
import type { Manifest } from '../shared/format.ts';
import { Controls } from './controls.ts';
import { Forest } from './forest.ts';
import { Loader } from './loader.ts';
import * as M from './materials.ts';
import { Shadows } from './shadows.ts';
import { Tiles } from './tiles.ts';
import { Walk } from './walk.ts';

interface Stats {
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  mainCalls: number;
  shadowCalls: number;
  tiles: number;
  tileKB: number;
  decodeMs: number;
  tileGpuMB: number;
  cullMs: number;
}
declare global {
  interface Window {
    __nus: {
      ready: boolean;
      settled(): boolean;
      setCamera(p: [number, number, number], l: [number, number, number]): void;
      stats(): Stats;
      walk?: Walk;
      controls?: Controls;
    };
  }
}

const BASE = `${import.meta.env.BASE_URL}campus/`,
  canvas = document.querySelector('canvas')!,
  phone = matchMedia('(pointer: coarse)').matches;
window.__nus = {
  ready: false,
  settled: () => false,
  setCamera: () => {},
  stats: () => ({
    calls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    programs: 0,
    mainCalls: 0,
    shadowCalls: 0,
    tiles: 0,
    tileKB: 0,
    decodeMs: 0,
    tileGpuMB: 0,
    cullMs: 0,
  }),
};

async function start() {
  const loader = new Loader(),
    manifest = (await (await fetch(`${BASE}manifest.json`, { cache: 'no-cache' })).json()) as Manifest,
    tl = new THREE.TextureLoader();
  const tex = async (f: string, colour: boolean, wrap: boolean) => {
    const t = await tl.loadAsync(`${BASE}${f}?v=${manifest.version}`);
    t.colorSpace = THREE.NoColorSpace;
    t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.flipY = false;
    t.premultiplyAlpha = colour;
    t.anisotropy = colour ? 4 : 2;
    return t;
  };
  const [leaves, impostors, normals, noise, detail, inst, meshes] = await Promise.all([
    tex(manifest.textures.leaves, true, false),
    tex(manifest.textures.impostors, true, false),
    tex(manifest.textures.normals, false, false),
    tex(manifest.textures.noise, false, true),
    tex(manifest.textures.detail, false, true),
    loader.load({ kind: 'floats', url: `${BASE}${manifest.trees.file}?v=${manifest.version}` }),
    loader.load({
      kind: 'meshes',
      url: `${BASE}${manifest.treeMeshes.file}?v=${manifest.version}`,
      headers: manifest.treeMeshes.lods,
    }),
  ]);
  M.shared.uLeaves.value = leaves;
  M.shared.uImpostors.value = impostors;
  M.shared.uNormals.value = normals;
  M.shared.uNoise.value = noise;
  M.shared.uDetail.value = detail;
  detail.anisotropy = 4;
  if (phone) M.useLite();

  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
  gl.info.autoReset = false;
  gl.shadowMap.enabled = false;
  gl.autoClear = false;
  const scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(57, 1, 0.25, 4200),
    tiles = new Tiles(manifest, loader, BASE),
    forest = new Forest(inst.floats!, meshes.meshes!),
    shadows = new Shadows(phone),
    walk = new Walk(tiles),
    ctl = new Controls(canvas, walk);
  if (phone) {
    tiles.detail = 0.75;
    tiles.budgetMB = 130;
    forest.detail = 0.65;
  }
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), M.sky);
  sky.frustumCulled = false;
  sky.renderOrder = 10;
  forest.scene.renderOrder = 5;
  scene.add(tiles.scene, forest.scene, sky);
  let ratio = Math.min(devicePixelRatio, phone ? 1.5 : 2),
    dirty = true,
    frames = 0,
    last = performance.now(),
    slow = 0;
  const top = ratio;
  const resize = () => {
    gl.setPixelRatio(ratio);
    gl.setSize(innerWidth, innerHeight, false);
    cam.aspect = innerWidth / innerHeight;
    cam.updateProjectionMatrix();
    dirty = true;
  };
  addEventListener('resize', resize);
  resize();
  ctl.set({ x: -408, y: 10.6, z: -932 }, { x: -387.5, y: 22, z: -988.4 });

  const frustum = new THREE.Frustum(),
    pv = new THREE.Matrix4(),
    stats: Stats = {
      calls: 0,
      triangles: 0,
      geometries: 0,
      textures: 0,
      programs: 0,
      mainCalls: 0,
      shadowCalls: 0,
      tiles: 0,
      tileKB: 0,
      decodeMs: 0,
      tileGpuMB: 0,
      cullMs: 0,
    };
  let view = '';
  const tick = (now: number) => {
    requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const moving = ctl.update(dt),
      at = `${ctl.pos.x.toFixed(3)},${ctl.pos.y.toFixed(3)},${ctl.pos.z.toFixed(3)},${ctl.yaw.toFixed(4)},${ctl.pitch.toFixed(4)}`;
    if (tiles.pump()) dirty = true;
    if (at !== view) {
      view = at;
      dirty = true;
      frames = 0;
    }
    if (!dirty) return;
    dirty = false;
    // Drop resolution before dropping frames, and win it back when there is room.
    if (moving) {
      slow = slow * 0.9 + (dt > 0.024 ? 0.1 : 0);
      if (slow > 0.7 && ratio > top * 0.55) {
        ratio *= 0.85;
        slow = 0.3;
        resize();
      } else if (slow < 0.02 && ratio < top) {
        ratio = Math.min(top, ratio * 1.05);
        resize();
      }
    }
    cam.position.copy(ctl.pos);
    cam.lookAt(ctl.forward().add(ctl.pos));
    cam.updateMatrixWorld();
    frustum.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    M.impostorEye.value.copy(cam.position);
    const c1 = performance.now();
    tiles.update(cam, frustum);
    forest.update(cam, frustum, tiles);
    stats.cullMs = Math.round((performance.now() - c1) * 10) / 10;
    gl.info.reset();
    shadows.update(
      gl,
      cam.position,
      ctl.forward(),
      Math.max(1.6, ctl.pos.y - (walk.ground(ctl.pos.x, ctl.pos.z) ?? ctl.pos.y - 60)),
      tiles,
      forest,
      !tiles.inflight,
    );
    const c0 = gl.info.render.calls,
      t0 = gl.info.render.triangles;
    gl.clear();
    gl.render(scene, cam);
    frames++;
    // Report the worst case: this view plus a full redraw of both shadow cascades, even when they were cached.
    stats.mainCalls = gl.info.render.calls - c0;
    stats.shadowCalls = shadows.last.calls;
    stats.calls = stats.mainCalls + stats.shadowCalls;
    stats.triangles = gl.info.render.triangles - t0 + shadows.last.triangles;
    stats.tiles = tiles.cost.tiles;
    stats.tileKB = Math.round(tiles.cost.kb);
    stats.decodeMs = Math.round(tiles.cost.decodeMs);
    stats.tileGpuMB = Math.round(tiles.cost.gpuMB);
    stats.geometries = gl.info.memory.geometries;
    stats.textures = gl.info.memory.textures;
    stats.programs = gl.info.programs?.length ?? 0;
    if (frames < 3 || tiles.inflight || tiles.fading || shadows.busy) dirty = true;
    if (tiles.rootsReady && !window.__nus.ready) {
      window.__nus.ready = true;
      document.body.classList.add('ready');
    }
  };
  requestAnimationFrame(tick);
  Object.assign(window.__nus, {
    settled: () => frames >= 3 && !tiles.inflight && !tiles.fading && !shadows.busy,
    stats: () => ({ ...stats }),
    setCamera: (p: number[], l: number[]) => {
      ctl.mode = 'fly';
      ctl.set({ x: p[0], y: p[1], z: p[2] }, { x: l[0], y: l[1], z: l[2] });
      frames = 0;
      dirty = true;
    },
    walk,
    controls: ctl,
  });
  const b = document.querySelector<HTMLButtonElement>('#mode')!;
  b.onclick = () => {
    ctl.setMode(ctl.mode === 'fly' ? 'walk' : 'fly');
    b.textContent = ctl.mode === 'fly' ? 'Walk' : 'Fly';
    b.blur();
  };
}
start().catch((e) => {
  console.error(e);
  document.querySelector('#msg')!.textContent = 'The campus could not load. Reload to try again.';
});
