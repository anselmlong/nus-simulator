import * as THREE from 'three';
import { TREE_SPECIES } from '../shared/flora.ts';
import * as S from './shaders.ts';

export const SUN_DIR = new THREE.Vector3(-0.5, 0.72, 0.52).normalize();
const v3 = (r: number, g: number, b: number) => new THREE.Vector3(r, g, b);
const texture = () => ({ value: null as THREE.Texture | null });

/** Uniform objects are shared by reference, so a value changes once for every program. */
export const shared = {
  uSun: { value: SUN_DIR },
  /** 1 in the open. In deep shade the eye opens up, as a camera does (Tiles.openness). */
  uExposure: { value: 1 },
  /** Runtime lite toggle (0 full, 1 lite): single-tap shadows, no reflection clouds, single impostor view. */
  uLite: { value: 0 },
  /** Elapsed seconds for live animated water capillary ripples. */
  uTime: { value: 0 },
  /** Parallax Occlusion Mapping level: 0 = off (Low), 0.6 = Medium, 1.0 = Full Hyper POM (High). */
  uPom: { value: 1 },
  uNoise: texture(),
  uDetail: texture(),
  uShadow0: texture(),
  uShadow1: texture(),
  uShadowM0: { value: new THREE.Matrix4() },
  uShadowM1: { value: new THREE.Matrix4() },
  uShadowTexel: { value: new THREE.Vector2() },
  uShadowBias: { value: new THREE.Vector2() },
  uLeaves: texture(),
  uImpostors: texture(),
  uNormals: texture(),
  uLeafCol: { value: TREE_SPECIES.map((s) => v3(...s.leaf)) },
  uBarkCol: { value: TREE_SPECIES.map((s) => v3(...s.bark)) },
  /** Radius, height, half-width of the baked view. */
  uSpecies: { value: TREE_SPECIES.map(() => new THREE.Vector4()) },
  /** Where each tree mesh gives way to the next, and where low plants end, metres (app/forest.ts). */
  uReach: { value: v3(1, 1, 1) },
};
/** Phones take the LITE path: fewer shadow and noise samples, no clouds in reflections. Set before the first frame. */
const defines: Record<string, number> = {};
export const useLite = () => {
  defines.LITE = 1;
  shared.uLite.value = 1;
};
export const setLite = (on: boolean) => {
  shared.uLite.value = on ? 1 : 0;
};
export const setPom = (level: number) => {
  shared.uPom.value = level;
};
const make = (
  vertexShader: string,
  fragmentShader: string,
  o: THREE.ShaderMaterialParameters = {},
  uniforms: Record<string, THREE.IUniform> = {},
) => {
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader,
    fragmentShader,
    uniforms: { ...shared, ...uniforms },
    ...o,
  });
  m.defines = defines;
  return m;
};

export const solid = make(S.solidVert, S.solidFrag);
export const ground = (
  map: THREE.Texture,
  kinds: THREE.Texture,
  x: number,
  z: number,
  size: number,
  range: number,
) =>
  make(
    S.groundVert,
    S.groundFrag,
    { side: THREE.DoubleSide },
    { uMap: { value: map }, uKinds: { value: kinds }, uTile: { value: v3(x, z, size) }, uRange: { value: range } },
  );
/** Foliage alpha only picks samples. It must not reach the canvas, or the page behind it shows through every leaf edge. */
const leafy: THREE.ShaderMaterialParameters = {
  side: THREE.DoubleSide,
  alphaToCoverage: true,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.ZeroFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
};
export const tree = make(S.treeVert, S.treeFrag, leafy);
const eye = { value: new THREE.Vector3() };
export const impostor = make(
  S.impostorVert,
  S.impostorFrag,
  leafy,
  { uEye: eye, uOrtho: { value: 0 } },
);
export const impostorEye = eye;
export const sky = make(S.skyVert, S.skyFrag, { depthWrite: false, depthTest: true });
export const character = make(S.characterVert, S.characterFrag);
export const blobShadow = (alpha: { value: number }) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: S.blobShadowVert,
    fragmentShader: S.blobShadowFrag,
    uniforms: { uAlpha: alpha },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
export const solidDepth = make(S.depthVert, S.depthFrag, { side: THREE.DoubleSide });
export const treeDepth = make(S.treeDepthVert, S.treeDepthFrag, { side: THREE.DoubleSide });
export const impostorDepth = make(
  S.impostorVert,
  S.impostorDepthFrag,
  { side: THREE.DoubleSide },
  { uEye: { value: SUN_DIR }, uOrtho: { value: 1 } },
);
