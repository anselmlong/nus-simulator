import * as THREE from 'three';

/** Dark steel gully grating with bars across its width (AS 5 photo, references/isb-stops/ref_01.jpg): the canvas
 *  texture shared by the photo-placed bus-stop gratings (buses.ts) and the campus-kerb gratings (campus.ts). */
export function makeGratingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0c0d0e';
  ctx.fillRect(0, 0, 32, 128);
  ctx.fillStyle = '#3a3b3c';
  ctx.fillRect(0, 0, 32, 4);
  ctx.fillRect(0, 124, 32, 4);
  ctx.fillRect(0, 0, 3, 128);
  ctx.fillRect(29, 0, 3, 128);
  for (let y = 8; y < 124; y += 6) ctx.fillRect(3, y, 26, 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Material for a grating texture: metallic, pulled forward over the road ribbon. */
export function makeGratingMaterial(tex: THREE.Texture): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.6,
    metalness: 0.6,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -6,
  });
}
