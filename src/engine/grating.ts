import * as THREE from 'three';

/** Dark steel gully grating (LTA SDRE14/2/DRA5 drop-inlet chamber: 32 x 4.5 mm flats at 20 mm c/c across the
 *  grating, a 10 mm bar along its middle, angle frame; matches the AS 5 photo, references/isb-stops/ref_01.jpg): the
 *  canvas texture shared by the photo-placed bus-stop gratings (buses.ts) and the campus-kerb gratings (campus.ts).
 *  Canvas x runs across the grating (width), y along it (length). */
export function makeGratingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0c0d0e';
  ctx.fillRect(0, 0, 32, 256);
  ctx.fillStyle = '#3a3b3c';
  ctx.fillRect(0, 0, 32, 5);
  ctx.fillRect(0, 251, 32, 5);
  ctx.fillRect(0, 0, 3, 256);
  ctx.fillRect(29, 0, 3, 256);
  for (let y = 8; y < 249; y += 6) ctx.fillRect(3, y, 26, 2); // ~41 flats over ~0.86 m = ~21 mm c/c
  ctx.fillRect(15, 5, 2, 246); // 10 dia bar along the middle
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
