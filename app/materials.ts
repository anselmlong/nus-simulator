import * as THREE from 'three';
import * as S from './shaders.ts';

export const SUN_DIR = new THREE.Vector3(-0.5, 0.72, 0.52).normalize();
const v3 = (r: number, g: number, b: number) => new THREE.Vector3(r, g, b);

/** Uniform objects are shared by reference, so a value changes once for every program. */
export const shared = {
  uSun: { value: SUN_DIR },
  uNoise: { value: null as THREE.Texture | null },
  uShadow0: { value: null as THREE.Texture | null },
  uShadow1: { value: null as THREE.Texture | null },
  uShadowM0: { value: new THREE.Matrix4() },
  uShadowM1: { value: new THREE.Matrix4() },
  uShadowTexel: { value: new THREE.Vector2() },
  uLeaves: { value: null as THREE.Texture | null },
  uImpostors: { value: null as THREE.Texture | null },
  uLeafCol: {
    value: [
      v3(0.105, 0.155, 0.04),
      v3(0.11, 0.16, 0.056),
      v3(0.062, 0.108, 0.032),
      v3(0.084, 0.132, 0.04),
      v3(0.14, 0.19, 0.056),
      v3(0.062, 0.112, 0.032),
    ],
  },
  uBarkCol: {
    value: [
      v3(0.09, 0.07, 0.052),
      v3(0.24, 0.21, 0.17),
      v3(0.13, 0.105, 0.08),
      v3(0.14, 0.11, 0.09),
      v3(0.19, 0.16, 0.13),
      v3(0.1, 0.1, 0.1),
    ],
  },
  uSpecies: { value: [] as THREE.Vector4[] },
};
const make = (
  vertexShader: string,
  fragmentShader: string,
  o: THREE.ShaderMaterialParameters = {},
  uniforms: Record<string, THREE.IUniform> = {},
) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader,
    fragmentShader,
    uniforms: { ...shared, ...uniforms },
    ...o,
  });

export const solid = make(S.solidVert, S.solidFrag);
export const ground = (map: THREE.Texture, x: number, z: number, size: number, range: number) =>
  make(
    S.groundVert,
    S.groundFrag,
    { side: THREE.DoubleSide },
    { uMap: { value: map }, uTile: { value: v3(x, z, size) }, uRange: { value: range } },
  );
export const tree = make(S.treeVert, S.treeFrag, { side: THREE.DoubleSide, alphaToCoverage: true });
const eye = { value: new THREE.Vector3() };
export const impostor = make(
  S.impostorVert,
  S.impostorFrag,
  { side: THREE.DoubleSide, alphaToCoverage: true },
  { uEye: eye, uOrtho: { value: 0 } },
);
export const impostorEye = eye;
export const sky = make(S.skyVert, S.skyFrag, { depthWrite: false, depthTest: true });
export const solidDepth = make(S.depthVert, S.depthFrag, { side: THREE.DoubleSide });
export const treeDepth = make(S.treeVert, S.treeDepthFrag, { side: THREE.DoubleSide });
export const impostorDepth = make(
  S.impostorVert,
  S.impostorDepthFrag,
  { side: THREE.DoubleSide },
  { uEye: { value: SUN_DIR }, uOrtho: { value: 1 } },
);
