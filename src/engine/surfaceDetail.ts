import * as THREE from 'three';

/**
 * Photographed surface grain (grass, asphalt, plaster, leaf litter, bark) laid over the procedural materials.
 *
 * public/textures/*.webp are greyscale detail tiles cut from Poly Haven scans (CC0): large blotches filtered out,
 * mean 0.5, so a tile only lightens / darkens the colour a surface already has and mips fade it to no change.
 * Each tile starts as a 1x1 mid-grey texture and is swapped in once downloaded, so nothing waits for it.
 */
type Tile = 'grass' | 'asphalt' | 'plaster' | 'leaves' | 'bark';

interface Detail {
  tile: Tile;
  /** Tile size in metres. */
  size: number;
  /** Colour contrast (1 = as photographed). */
  tone: number;
  /** Relief in metres for the close-range normal (0 = none). */
  bump: number;
  /** Rain-streak weathering on vertical faces. */
  streak?: number;
  /** GLSL 0..1 expression: how much of the detail this fragment takes. */
  mask?: string;
}

const uniforms = new Map<Tile, { value: THREE.Texture }>();

function tileUniform(tile: Tile): { value: THREE.Texture } {
  let u = uniforms.get(tile);
  if (u) return u;
  const grey = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  grey.needsUpdate = true;
  u = { value: grey };
  uniforms.set(tile, u);
  const slot = u;
  new THREE.TextureLoader().load(`/textures/${tile}.webp`, (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.format = THREE.RedFormat;
    t.anisotropy = 4;
    slot.value = t;
    grey.dispose();
  });
  return u;
}

const f = (n: number) => n.toFixed(4);

function addDetail(mat: THREE.Material, d: Detail): void {
  const prevCompile = mat.onBeforeCompile;
  const ownKey = Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey');
  const prevKey = ownKey ? mat.customProgramCacheKey : () => prevCompile.toString();
  const key = JSON.stringify(d);
  mat.customProgramCacheKey = () => `${prevKey.call(mat)}|detail:${key}`;
  mat.onBeforeCompile = (shader, renderer) => {
    prevCompile.call(mat, shader, renderer);
    shader.uniforms.uDetail = tileUniform(d.tile);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDetPos;\nvarying vec3 vDetNor;')
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vec4 detP = vec4(transformed, 1.0);
vec3 detN = objectNormal;
#ifdef USE_INSTANCING
detP = instanceMatrix * detP;
detN = mat3(instanceMatrix) * detN;
#endif
vDetPos = (modelMatrix * detP).xyz;
vDetNor = mat3(modelMatrix) * detN;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vDetPos;\nvarying vec3 vDetNor;\nuniform sampler2D uDetail;'
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `// surface grain: project along the dominant axis, two scales at different angles so the tile does not show
float detFine = 0.0;
float detDist = length(vViewPosition);
float detMask = clamp(${d.mask ?? '1.0'}, 0.0, 1.0) * (1.0 - smoothstep(110.0, 160.0, detDist));
vec3 detDx = dFdx(vDetPos), detDy = dFdy(vDetPos), detA = abs(vDetNor);
if (detMask > 0.0) {
bool detFlat = detA.y >= max(detA.x, detA.z);
bool detX = detA.x > detA.z;
vec2 detUv = detFlat ? vDetPos.xz : (detX ? vDetPos.zy : vDetPos.xy);
vec2 detUx = detFlat ? detDx.xz : (detX ? detDx.zy : detDx.xy);
vec2 detUy = detFlat ? detDy.xz : (detX ? detDy.zy : detDy.xy);
const mat2 detR = mat2(0.8, 0.6, -0.6, 0.8) * 0.23;
detFine = textureGrad(uDetail, detUv * ${f(1 / d.size)}, detUx * ${f(1 / d.size)}, detUy * ${f(1 / d.size)}).r - 0.5;
float detWide = textureGrad(uDetail, detR * detUv * ${f(1 / d.size)}, detR * detUx * ${f(1 / d.size)}, detR * detUy * ${f(1 / d.size)}).r - 0.5;
float detTone = (detFine * 1.25 + detWide * 0.75) * ${f(d.tone)};
${
  d.streak
    ? `if (!detFlat) {
  const vec2 detS = vec2(0.31, 0.022);
  detTone += (textureGrad(uDetail, detUv * detS, detUx * detS, detUy * detS).r - 0.5) * ${f(d.streak)};
}`
    : ''
}
diffuseColor.rgb *= max(1.0 + detTone * detMask, 0.25);
}
#include <roughnessmap_fragment>`
      )
      .replace(
        '#include <normal_fragment_maps>',
        d.bump === 0
          ? '#include <normal_fragment_maps>'
          : `#include <normal_fragment_maps>
{
  // fades out at grazing angles, where screen-space slopes blow up into sparkle
  float detNear = (1.0 - smoothstep(6.0, 22.0, detDist)) * detMask * smoothstep(0.12, 0.45, abs(dot(normal, normalize(vViewPosition))));
  if (detNear > 0.0) {
    vec3 detSx = dFdx(-vViewPosition), detSy = dFdy(-vViewPosition);
    float detH = detFine * ${f(d.bump)};
    vec3 detR1 = cross(detSy, normal), detR2 = cross(normal, detSx);
    float detDet = dot(detSx, detR1);
    vec3 detG = sign(detDet) * (dFdx(detH) * detR1 + dFdy(detH) * detR2);
    normal = normalize(mix(normal, normalize(abs(detDet) * normal - detG + normal * 1e-9), detNear));
  }
}`
      );
  };
  mat.needsUpdate = true;
}

const GRASS: Detail = { tile: 'grass', size: 1.6, tone: 1.1, bump: 0.008 };
const LEAVES: Detail = { tile: 'leaves', size: 1.8, tone: 1.2, bump: 0.008 };
const ASPHALT: Detail = { tile: 'asphalt', size: 1.4, tone: 0.75, bump: 0.004 };
const CONCRETE: Detail = { tile: 'plaster', size: 1.5, tone: 0.6, bump: 0.006, streak: 0.4 };
const PAVING: Detail = { tile: 'asphalt', size: 1.1, tone: 0.4, bump: 0.003 };
const ROOF: Detail = { tile: 'asphalt', size: 2.4, tone: 0.5, bump: 0.004 };
const BARK: Detail = { tile: 'bark', size: 0.9, tone: 1.3, bump: 0.006 };
const FOLIAGE: Detail = { tile: 'leaves', size: 2.6, tone: 1.7, bump: 0 };

/** First match on the mesh name wins; null leaves the material alone. */
const BY_NAME: [RegExp, Detail | null][] = [
  [/^nus-(base-terrain|terrain-skirt|landuse-(grass|pitch))/, GRASS],
  [/^nus-landuse-forest/, LEAVES],
  [/^nus-landuse-parking|^nus-vector-roads|^nus-kerb-returns/, ASPHALT],
  [/^nus-landuse-plaza|^nus-vector-paths|^nus-osm-stairs/, PAVING],
  [/^nus-buildings-/, { ...CONCRETE, mask: '(facadeRough - 0.45) * 5.0 * (1.0 - glassMask)' }],
  [/^nus-building-roofs/, { ...ROOF, mask: 'step(vRoofUv.x, 0.0)' }],
  [/^nus-(bridges|monsoon-drains)$/, CONCRETE],
  [/^nus-trees-trunk/, BARK],
  [/^nus-trees-foliage|^nus-shrubs/, FOLIAGE],
  [/^nus-/, null],
];

/** Hand-built landmarks and canteens: matt, opaque, unmapped paint reads as plaster, greens as planting. */
function landmarkDetail(m: THREE.MeshStandardMaterial): Detail | null {
  if (m.map || m.transparent || m.roughness < 0.55 || m.metalness > 0.1 || m.emissive.getHex() !== 0) return null;
  const { r, g, b } = m.color;
  return g > r * 1.3 && g > b * 1.3 ? GRASS : CONCRETE;
}

export function applySurfaceDetail(scene: THREE.Scene): void {
  const done = new Set<THREE.Material>();
  for (const root of scene.children) {
    if (!/^nus-(landmarks|canteens|campus|terrain)/.test(root.name)) continue;
    const handBuilt = /^nus-(landmarks|canteens)/.test(root.name);
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!(m instanceof THREE.MeshStandardMaterial) || done.has(m)) continue;
        const d = handBuilt ? landmarkDetail(m) : (BY_NAME.find(([re]) => re.test(o.name))?.[1] ?? null);
        if (!d) continue;
        done.add(m);
        addDetail(m, d);
      }
    });
  }
}
