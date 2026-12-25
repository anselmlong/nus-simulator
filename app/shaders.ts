/** All GLSL. Eight small programs draw the whole campus: solids, ground, trees, impostors, sky, and three depth-only ones. */
import { IMPOSTOR, sdfRange, TREE_STEP } from '../shared/format.ts';
import { MAT } from '../shared/materials.ts';

const f = (n: number) => (Number.isInteger(n) ? `${n}.0` : `${n}`);

/** Sun, sky, haze and tone curve shared by every lit program. */
const LIGHT = /* glsl */ `
precision highp float; precision highp sampler2DShadow;
uniform vec3 uSun; uniform sampler2D uNoise;
uniform sampler2DShadow uShadow0, uShadow1; uniform mat4 uShadowM0, uShadowM1; uniform vec2 uShadowTexel;
const vec3 SUN = vec3(1.0, 0.93, 0.82) * 2.15, SKY = vec3(0.66, 0.78, 1.0) * 0.78, BOUNCE = vec3(0.35, 0.35, 0.32) * 0.62;
vec3 lin(vec3 c) { return c * c * (c * 0.305 + 0.695); }
vec3 skyBase(vec3 d) {
  float h = max(d.y, 0.0), s = max(dot(d, uSun), 0.0);
  vec3 c = mix(vec3(0.66, 0.77, 0.88), vec3(0.13, 0.31, 0.66), 1.0 - exp(-3.2 * h));
  return c + vec3(1.0, 0.8, 0.55) * (0.10 * pow(s, 6.0) + 0.25 * pow(s, 60.0));
}
vec3 skyColor(vec3 d) {
  vec3 c = skyBase(d);
  if (d.y > 0.01) {
    vec2 p = d.xz / (d.y + 0.16) * 0.14 + vec2(0.31, 0.12);
    float a = textureLod(uNoise, p, 0.0).b, b = textureLod(uNoise, p * 3.1 + 0.2, 0.0).b, n = a * 0.72 + b * 0.28;
    float cov = smoothstep(0.50, 0.68, n), lit = 1.0 - 0.45 * smoothstep(0.56, 0.86, n);
    c = mix(c, vec3(1.02, 1.0, 0.98) * lit, cov * 0.9 * smoothstep(0.01, 0.16, d.y));
  }
  return c;
}
/** What glass and water see: sky above, a ragged dark tree line and ground below. */
vec3 envColor(vec3 d, vec3 w) {
  float line = 0.10 + 0.13 * texture(uNoise, vec2(atan(d.x, d.z) * 1.1 + w.x * 0.002, w.z * 0.003)).r;
  vec3 g = mix(vec3(0.06, 0.085, 0.04), vec3(0.15, 0.17, 0.11), smoothstep(-0.02, -0.4, d.y));
  return mix(g, skyColor(d), smoothstep(line - 0.02, line + 0.02, d.y));
}
float pcf(sampler2DShadow m, vec3 p, float r) {
  float s = 0.0; vec2 t = uShadowTexel * r;
  s += texture(m, vec3(p.xy + t * vec2(-0.6, -0.9), p.z)); s += texture(m, vec3(p.xy + t * vec2(0.9, -0.5), p.z));
  s += texture(m, vec3(p.xy + t * vec2(0.6, 0.9), p.z)); s += texture(m, vec3(p.xy + t * vec2(-0.9, 0.5), p.z)); return s * 0.25;
}
float sunlight(vec3 w, vec3 n) {
  vec3 q = w + n * 0.12; vec3 a = (uShadowM0 * vec4(q, 1.0)).xyz; float e = max(abs(a.x - 0.5), abs(a.y - 0.5));
  float near = e < 0.5 && a.z < 1.0 ? pcf(uShadow0, vec3(a.xy, a.z - 0.0006), 1.2) : 1.0; if (e < 0.44) return near;
  vec3 b = (uShadowM1 * vec4(w + n * 0.7, 1.0)).xyz; float g = max(abs(b.x - 0.5), abs(b.y - 0.5));
  float far = g < 0.5 && b.z < 1.0 ? pcf(uShadow1, vec3(b.xy, b.z - 0.0012), 1.0) : 1.0;
  return mix(near, mix(far, 1.0, smoothstep(0.44, 0.5, g)), smoothstep(0.44, 0.49, e));
}
vec3 ambient(vec3 n, float ao) { return mix(BOUNCE, SKY, n.y * 0.5 + 0.5) * ao; }
vec3 finish(vec3 c, vec3 w) {
  vec3 v = w - cameraPosition; float d = length(v);
  c = mix(c, skyBase(vec3(v.x / d, 0.03, v.z / d)) * 0.92, 1.0 - exp(-d * 0.00026));
  c *= 0.67; c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}`;

export const solidVert = /* glsl */ `
in vec4 aPos; in vec3 aNrm; in vec4 aCol; out vec3 vW; out vec3 vN; out vec4 vC; flat out int vM;
void main() { vec4 w = modelMatrix * vec4(aPos.xyz, 1.0); vW = w.xyz; vN = aNrm; vC = vec4(aCol.rgb, aPos.w / 255.0); vM = int(aCol.a * 255.0 + 0.5); gl_Position = projectionMatrix * viewMatrix * w;
  // Paint lies on the ground: draw it as if 0.2 % nearer, or the two flicker at a distance.
  if (vM == ${MAT.paint}) gl_Position.z += projectionMatrix[3][2] * 0.002 / 0.998; }`;
export const solidFrag = `${LIGHT}
in vec3 vW; in vec3 vN; in vec4 vC; flat in int vM; out vec4 o;
/** Anti-aliased joint lines every s metres, fading out before they alias. */
float joint(float u, float s, float w) { float x = u / s, d = fwidth(x), e = abs(fract(x - 0.5) - 0.5); return (1.0 - smoothstep(w / s, w / s + d * 1.2, e)) * (1.0 - smoothstep(0.15, 0.5, d)); }
void main() {
  vec3 n = normalize(vN), V = normalize(cameraPosition - vW), alb = lin(vC.rgb);
  // On a smooth curve the tangent turns, which would shear any pattern a kilometre from the origin: use plain x + z there and skip upright joints.
  vec3 dn = fwidth(vN); bool curved = dn.x + dn.y + dn.z > 1e-4; float upright = curved ? 0.0 : 1.0;
  vec3 t = abs(n.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(n.z, 0.0, -n.x)); vec2 uv = abs(n.y) > 0.9 ? vW.xz : vec2(curved ? vW.x + vW.z : dot(vW, t), vW.y);
  float ao = vC.a, refl = 0.0, gloss = 0.0, glow = 0.0; vec4 nz = texture(uNoise, uv * vec2(0.09, 0.05)), nf = texture(uNoise, uv * 0.45);
  switch (vM) {
    case ${MAT.glass}: {
      vec2 pane = floor(uv / vec2(1.6, 3.2)); vec3 j = fract(sin(vec3(dot(pane, vec2(12.9, 78.2)), dot(pane, vec2(39.3, 11.1)), dot(pane, vec2(73.1, 52.2)))) * 43758.5) - 0.5;
      n = normalize(n + j * 0.018); alb *= 0.55; refl = 0.13; gloss = 1.0; break; }
    case ${MAT.water}: n = normalize(n + vec3(nf.r - 0.5, 0.0, nz.g - 0.5) * 0.08); refl = 0.06; gloss = 1.0; break;
    case ${MAT.metal}: alb *= 0.93 + 0.12 * nz.r; refl = 0.10; break;
    case ${MAT.concrete}: alb *= 0.84 + 0.30 * nz.r + 0.05 * (nf.g - 0.5); alb *= 1.0 - 0.18 * max(upright * joint(uv.x, 2.4, 0.012), joint(uv.y, 1.2, 0.012)); break;
    case ${MAT.brick}: { float r = floor(uv.y / 0.075); alb *= 0.88 + 0.25 * nf.g; alb = mix(alb, vec3(0.42, 0.38, 0.33), 0.55 * max(joint(uv.y, 0.075, 0.006), joint(uv.x + mod(r, 2.0) * 0.11, 0.22, 0.006))); break; }
    case ${MAT.paver}: alb *= 0.86 + 0.25 * nz.r + 0.12 * (nf.g - 0.5); alb *= 1.0 - 0.32 * max(joint(uv.x, 0.6, 0.008), joint(uv.y, 0.6, 0.008)); break;
    case ${MAT.timber}: alb *= 0.8 + 0.4 * texture(uNoise, uv * vec2(4.0, 0.2)).g; alb *= 1.0 - 0.4 * joint(uv.x, 0.14, 0.008); break;
    case ${MAT.solar}: alb *= 1.0 - 0.5 * max(joint(uv.x, 1.0, 0.02), joint(uv.y, 1.7, 0.02)); refl = 0.10; gloss = 1.0; break;
    case ${MAT.rooftile}: alb *= 0.82 + 0.35 * nf.g; alb *= 1.0 - 0.35 * joint(abs(n.x) > abs(n.z) ? vW.z : vW.x, 0.3, 0.03); break;
    case ${MAT.hedge}: { vec3 k = vec3(texture(uNoise, vW.xz * 0.9).g, texture(uNoise, vW.xy * 1.1).g, texture(uNoise, vW.zy * 1.3).g); alb *= 0.34 + 1.5 * k.x * k.y; n = normalize(n + (k - 0.5) * 1.6); break; }
    case ${MAT.louvre}: alb *= 0.45 + 0.55 * smoothstep(0.2, 0.5, abs(fract(uv.y / 0.2) - 0.5) + fwidth(uv.y) * 1.5); break;
    case ${MAT.membrane}: alb *= 0.82 + 0.3 * nz.r; break;
    case ${MAT.sign}: glow = 0.12; break;
    default: { float run = texture(uNoise, vec2(uv.x * 0.35, uv.y * 0.012)).g; alb *= 0.95 + 0.07 * nz.r - 0.09 * run * step(abs(n.y), 0.5); }
  }
  float nl = max(dot(n, uSun), 0.0), sh = nl > 0.0 ? sunlight(vW, normalize(vN)) : 0.0;
  vec3 c = alb * (ambient(n, ao) + SUN * nl * sh) + alb * glow;
  if (refl > 0.0) {
    vec3 r = reflect(-V, n); float fr = refl + (1.0 - refl) * pow(1.0 - max(dot(n, V), 0.0), 5.0);
    vec3 e = gloss > 0.5 ? envColor(r, vW) : skyBase(vec3(r.x, abs(r.y), r.z)) * 0.8;
    c = mix(c, e * mix(0.55, 1.0, ao), fr); c += SUN * sh * gloss * pow(max(dot(r, uSun), 0.0), 700.0) * 4.0;
  }
  o = vec4(finish(c, vW), 1.0);
}`;

export const groundVert = /* glsl */ `
in vec4 aPos; in vec3 aNrm; out vec3 vW; out vec3 vN; out vec2 vT; uniform vec3 uTile;
void main() { vec4 w = modelMatrix * vec4(aPos.xyz, 1.0); vW = w.xyz; vN = aNrm; vT = ((w.xz - uTile.xy) / uTile.z * 511.0 + 0.5) / 512.0; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const groundFrag = `${LIGHT}
in vec3 vW; in vec3 vN; in vec2 vT; out vec4 o; uniform sampler2D uMap; uniform float uRange;
float edge(float d) { float w = max(fwidth(d), 0.012); return smoothstep(-w, w, d); }
float joint(float u, float s, float w) { float x = u / s, d = fwidth(x), e = abs(fract(x - 0.5) - 0.5); return (1.0 - smoothstep(w / s, w / s + d * 1.2, e)) * (1.0 - smoothstep(0.15, 0.5, d)); }
void main() {
  vec4 m = texture(uMap, vT); vec3 d = (m.rgb * 2.0 - 1.0) * uRange, n = normalize(vN); float dist = length(cameraPosition - vW);
  vec4 a = texture(uNoise, vW.xz * 0.011), b = texture(uNoise, vW.xz * 0.13), g = texture(uNoise, vW.xz * 1.7); float close = 1.0 - smoothstep(6.0, 45.0, dist);
  // Cow grass: mottled, a little yellow where it wears, brighter tips up close.
  vec3 lawn = mix(vec3(0.074, 0.122, 0.024), vec3(0.142, 0.172, 0.046), smoothstep(0.35, 0.68, a.r * 0.6 + b.r * 0.4)); lawn *= 0.80 + 0.42 * b.g; lawn *= mix(1.0, 0.55 + 0.95 * g.g, close);
  vec3 bed = mix(vec3(0.050, 0.062, 0.022), vec3(0.095, 0.080, 0.045), b.g) * mix(1.0, 0.6 + 0.8 * g.g, close);
  vec3 pave = vec3(0.25, 0.235, 0.21) * (0.80 + 0.26 * b.r + 0.12 * a.g) * (1.0 - 0.35 * max(joint(vW.x, 0.6, 0.008), joint(vW.z, 0.3, 0.008)));
  vec3 tar = vec3(0.088, 0.090, 0.094) * (0.80 + 0.35 * b.r) * mix(1.0, 0.75 + 0.5 * g.g, close);
  vec3 c = mix(lawn, bed, edge(d.b)); c = mix(c, pave, edge(d.g)); float road = edge(d.r), kerb = edge(d.r + 0.16) * (1.0 - road);
  c = mix(c, vec3(0.36, 0.35, 0.33) * (0.85 + 0.2 * b.g), kerb); c = mix(c, tar * (1.0 - 0.3 * smoothstep(0.35, 0.0, d.r)), road);
  float nl = max(dot(n, uSun), 0.0); c *= ambient(n, m.a) + SUN * nl * sunlight(vW, n);
  o = vec4(finish(c, vW), 1.0);
}`;

const INSTANCE = /* glsl */ `
in vec4 aPos; in vec3 aNrm; in vec4 aCol; in vec4 iA; in vec4 iB; out vec3 vW; out vec3 vN; out vec2 vT; flat out int vCell; out vec2 vS; flat out int vSp;
vec3 spin(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z); }
void main() {
  vec3 w = iA.xyz + spin(aPos.xyz * ${f(TREE_STEP)}, iB.y) * iA.w; vW = w; vN = spin(aNrm, iB.y); vCell = int(aCol.a * 255.0 + 0.5); vSp = int(iB.x + 0.5);
  vT = vCell > 3 ? aCol.xy : (aCol.xy * 0.98 + 0.01 + vec2(float(vCell % 2), float(vCell / 2))) * 0.5; vS = vec2(aCol.z, iB.z); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`;
export const treeVert = INSTANCE;
export const treeFrag = `${LIGHT}
in vec3 vW; in vec3 vN; in vec2 vT; flat in int vCell; in vec2 vS; flat in int vSp; out vec4 o; uniform sampler2D uLeaves; uniform vec3 uLeafCol[6], uBarkCol[6];
void main() {
  vec3 n = normalize(vN), V = normalize(cameraPosition - vW), alb; float a = 1.0, thin = 0.0;
  if (vCell > 3) { alb = uBarkCol[vSp] * (0.6 + 0.7 * texture(uNoise, vec2(vT.x * 0.5, vW.y * 0.12)).g); }
  else {
    vec4 s = texture(uLeaves, vT); a = s.a; s.rgb /= max(a, 0.02); float w = fwidth(a); // sharpen coverage so distant sprays neither vanish nor halo
    a = clamp((a - 0.42) / max(w, 0.08) + 0.5, 0.0, 1.0); if (a < 0.3) discard;
    alb = uLeafCol[vSp] * (lin(s.rgb) * 2.6) * (0.78 + 0.44 * vS.y) * mix(vec3(1.0), vec3(1.2, 1.05, 0.75), max(0.0, vS.y - 0.7)); thin = 1.0;
  }
  float ao = vCell > 3 ? 0.55 : vS.x, nl = dot(n, uSun), sh = sunlight(vW, uSun * 0.5);
  float lit = thin > 0.0 ? max(0.0, nl * 0.6 + 0.4) * mix(0.55, 1.0, ao) : max(nl, 0.0), back = thin * pow(max(dot(-V, uSun), 0.0), 3.0) * 0.7;
  vec3 c = alb * (ambient(n, ao) + SUN * sh * (lit + back * vec3(1.1, 1.2, 0.5)));
  o = vec4(finish(c, vW), a);
}`;
export const treeDepthFrag = /* glsl */ `precision highp float; in vec2 vT; flat in int vCell; uniform sampler2D uLeaves; out vec4 o; void main() { if (vCell < 4 && texture(uLeaves, vT).a < 0.4) discard; o = vec4(1.0); }`;

/** One quad per distant tree, all species in one draw: picks the two nearest baked views round the trunk and blends them. */
export const impostorVert = /* glsl */ `
in vec2 aQuad; in vec4 iA; in vec4 iB; uniform vec4 uSpecies[5]; uniform vec3 uEye; uniform float uOrtho; out vec3 vW; out vec2 vQ; out vec4 vCells; out vec2 vBlend; out vec3 vR, vU, vF; flat out int vSp;
const float EL[5] = float[5](${IMPOSTOR.el.map(f).join(', ')});
void main() {
  int sp = int(iB.x + 0.5); vec4 S = uSpecies[sp]; vec3 c = iA.xyz + vec3(0.0, S.y * 0.5 * iA.w, 0.0), v = normalize(mix(uEye - c, uEye, uOrtho));
  float el = degrees(asin(clamp(v.y, 0.0, 1.0))); int e = 0; for (int i = 1; i < 5; i++) if (el > (EL[i - 1] + EL[i]) * 0.5) e = i;
  float az = atan(v.z, v.x); vF = v; vR = normalize(vec3(sin(az), 0.0, -cos(az))); vU = cross(v, vR);
  float k = mod((az - iB.y) / 6.2831853 * ${f(IMPOSTOR.az)} + ${f(IMPOSTOR.az * 4)}, ${f(IMPOSTOR.az)}), k0 = floor(k); float row = float(sp * 5 + e); // yaw spins the tree, so subtract it
  vCells = vec4(k0, row, mod(k0 + 1.0, ${f(IMPOSTOR.az)}), row); vBlend = vec2(smoothstep(0.25, 0.75, k - k0), iB.z);
  vec3 w = c + (vR * aQuad.x + vU * aQuad.y) * S.z * iA.w; vQ = aQuad; vW = w; vSp = sp; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const CELL = `vec2 cell(vec2 c) { return (c + clamp(vec2(vQ.x, -vQ.y) * 0.5 + 0.5, 0.006, 0.994)) / vec2(${f(IMPOSTOR.az)}, ${f(IMPOSTOR.el.length * 5)}); }`;
export const impostorFrag = `${LIGHT}
in vec3 vW; in vec2 vQ; in vec4 vCells; in vec2 vBlend; in vec3 vR, vU, vF; flat in int vSp; out vec4 o; uniform sampler2D uImpostors; ${CELL}
void main() {
  vec4 s = mix(texture(uImpostors, cell(vCells.xy)), texture(uImpostors, cell(vCells.zw)), vBlend.x); s.rgb /= max(s.a, 0.02); // stored premultiplied, so mipmaps carry no fringe
  float a = clamp((s.a - 0.4) / max(fwidth(s.a), 0.15) + 0.5, 0.0, 1.0); if (a < 0.3) discard;
  vec3 n = normalize(vR * vQ.x * 0.8 + vU * vQ.y * 0.6 + vF * 0.35 + vec3(0.0, 0.55, 0.0)), alb = lin(s.rgb) * (0.75 + 0.5 * vBlend.y) * mix(vec3(1.0), vec3(1.25, 1.05, 0.7), max(0.0, vBlend.y - 0.7));
  float ao = clamp(dot(s.rgb, vec3(0.8, 1.3, 0.6)) * 1.1, 0.25, 1.0), sh = sunlight(vW + vF * 2.0, vec3(0.0));
  vec3 c = alb * 0.9 * (ambient(n, ao) + SUN * mix(0.35, 1.0, sh) * max(0.0, dot(n, uSun) * 0.6 + 0.4)); o = vec4(finish(c, vW), a);
}`;
export const impostorDepthFrag = /* glsl */ `precision highp float; in vec2 vQ; in vec4 vCells; uniform sampler2D uImpostors; out vec4 o; ${CELL} void main() { if (texture(uImpostors, cell(vCells.xy)).a < 0.45) discard; o = vec4(1.0); }`;
export const depthFrag = /* glsl */ `precision highp float; out vec4 o; void main() { o = vec4(1.0); }`;
export const depthVert = /* glsl */ `in vec4 aPos; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(aPos.xyz, 1.0); }`;

export const skyVert = /* glsl */ `out vec3 vD; void main() { vec4 p = vec4(position.xy, 1.0, 1.0); vec4 v = inverse(projectionMatrix) * p; vD = transpose(mat3(viewMatrix)) * (v.xyz / v.w); gl_Position = p; }`;
export const skyFrag = `${LIGHT}
in vec3 vD; out vec4 o; void main() { vec3 d = normalize(vD), c = skyColor(d); float s = dot(d, uSun); c += vec3(1.0, 0.9, 0.7) * 6.0 * smoothstep(0.99985, 0.99995, s); if (d.y < 0.0) c = mix(c, skyBase(vec3(d.x, 0.03, d.z)) * 0.9, smoothstep(0.0, -0.03, d.y)); o = vec4(finish(c, cameraPosition + d * 0.001), 1.0); }`;
export { sdfRange };
