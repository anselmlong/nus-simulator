/** All GLSL. Eight small programs draw the whole campus: solids, ground, trees, impostors, sky, and three depth-only ones. */
import { IMPOSTOR, TREE_STEP } from '../shared/format.ts';
import { TREE_SPECIES } from '../shared/flora.ts';
import { MAT } from '../shared/materials.ts';

const f = (n: number) => (Number.isInteger(n) ? `${n}.0` : `${n}`);
const SPECIES = TREE_SPECIES.length;

/** Sun, sky, haze and tone curve shared by every lit program. */
const LIGHT = /* glsl */ `
precision highp float; precision highp sampler2DShadow;
uniform vec3 uSun; uniform float uExposure, uLite, uTime, uPom; uniform sampler2D uNoise;
uniform sampler2DShadow uShadow0, uShadow1; uniform mat4 uShadowM0, uShadowM1; uniform vec2 uShadowTexel, uShadowBias;
const float PI = 3.14159265;
const vec3 SUN = vec3(1.0, 0.93, 0.81) * 1.95, SKY = vec3(0.89, 0.93, 1.0) * 0.96, BOUNCE = vec3(0.40, 0.39, 0.33) * 0.75;
vec3 lin(vec3 c) { return c * c * (c * 0.305 + 0.695); }
float hash1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
/** A humid equatorial sky: milky at the horizon, clear blue overhead. */
vec3 skyBase(vec3 d) {
  float h = max(d.y, 0.0), s = max(dot(d, uSun), 0.0), s2 = s * s, s6 = s2 * s2 * s2;
  vec3 c = mix(vec3(0.70, 0.79, 0.88), vec3(0.13, 0.31, 0.66), 1.0 - exp(-3.6 * h));
  return c + vec3(1.0, 0.88, 0.70) * (0.12 * s6 + 0.30 * pow(s, 40.0));
}
float cloud(vec2 p) { return textureLod(uNoise, p, 0.0).b * 0.60 + textureLod(uNoise, p * 2.9 + 0.31, 0.0).b * 0.26 + textureLod(uNoise, p * 7.7 + 0.17, 0.0).b * 0.14; }
/** Fair-weather cumulus on a flat layer: white where they face the sun, grey underneath. */
vec3 skyColor(vec3 d) {
  vec3 c = skyBase(d); if (d.y < 0.02) return c;
  vec2 p = d.xz / (d.y + 0.16) * 0.16 + vec2(0.37, 0.12); float n = cloud(p), cov = smoothstep(0.635, 0.70, n) * smoothstep(0.02, 0.16, d.y) * 0.92; if (cov <= 0.0) return c;
  float shade = clamp(0.75 * smoothstep(0.60, 0.76, cloud(p + uSun.xz * 0.03)) + 0.35 * smoothstep(0.68, 0.80, n), 0.0, 1.0);
  vec3 w = mix(vec3(1.45, 1.43, 1.40), vec3(0.62, 0.69, 0.78), shade);
  return mix(c, mix(skyBase(vec3(d.x, 0.04, d.z)), w, smoothstep(0.0, 0.30, d.y) * 0.75 + 0.25), cov);
}
/** What glass and water see: sky above, a ragged dark tree line and ground below. */
vec3 envColor(vec3 d, vec3 w) {
  float line = 0.10 + 0.13 * textureLod(uNoise, vec2(atan(d.x, d.z) * 1.1 + w.x * 0.002, w.z * 0.003), 0.0).r;
  vec3 g = mix(vec3(0.06, 0.085, 0.04), vec3(0.15, 0.17, 0.11), smoothstep(-0.02, -0.4, d.y));
#ifdef LITE
  vec3 s = skyBase(d);
#else
  vec3 s; if (uLite > 0.5) s = skyBase(d); else s = skyColor(d);
#endif
  return mix(g, s, smoothstep(line - 0.02, line + 0.02, d.y));
}
/** Cook-Torrance GGX PBR + Karis analytical split-sum IBL (loop/branch safe: no implicit derivatives). */
float D_GGX(float NoH, float a2) {
  float d = (1.0 - NoH * NoH) + NoH * NoH * a2;
  return a2 / max(PI * d * d, 1e-7);
}
float G_Smith(float NoV, float NoL, float rough) {
  float k = rough + 1.0; k = (k * k) * 0.125;
  float gv = NoV / (NoV * (1.0 - k) + k);
  float gl = NoL / (NoL * (1.0 - k) + k);
  return gv * gl;
}
vec3 F_Schlick(float cosT, vec3 F0) {
  float x = clamp(1.0 - cosT, 0.0, 1.0), x2 = x * x;
  return F0 + (1.0 - F0) * (x2 * x2 * x);
}
vec3 envBRDF(vec3 F0, float rough, float NoV) {
  const vec4 c0 = vec4(-1.0, -0.0275, -0.572, 0.022);
  const vec4 c1 = vec4(1.0, 0.0425, 1.04, -0.04);
  vec4 r = rough * c0 + c1;
  float a004 = min(r.x * r.x, exp2(-9.28 * NoV)) * r.x + r.y;
  vec2 AB = vec2(-1.04, 1.04) * a004 + r.zw;
  return clamp(F0 * AB.x + AB.y, 0.0, 1.0);
}
vec3 envIBL(vec3 R, vec3 w, float rough, float ao) {
  vec3 soft = mix(BOUNCE, SKY * 0.90, R.y * 0.5 + 0.5);
  float blur = smoothstep(0.08, 0.78, rough);
  vec3 env = blur < 0.999 ? mix(envColor(R, w), soft, blur) : soft;
  float specAO = clamp(pow(max(ao, 0.001), mix(0.65, 1.35, 1.0 - rough)), 0.0, 1.0);
  return env * mix(0.48, 1.0, specAO);
}
vec3 pbrDirectF0(vec3 alb, vec3 n, vec3 V, vec3 L, float rough, float metal, vec3 F0, vec3 radiance) {
  float NoL = max(dot(n, L), 0.0);
  if (NoL <= 0.0) return vec3(0.0);
  float NoV = max(dot(n, V), 1e-4);
  vec3 H = V + L; float hl = length(H); H = hl > 1e-5 ? H / hl : n;
  float NoH = max(dot(n, H), 0.0), VoH = max(dot(V, H), 0.0);
  float r = clamp(rough, 0.045, 1.0), a = r * r, a2 = a * a;
  float D = D_GGX(NoH, a2);
  float G = G_Smith(NoV, NoL, r);
  vec3 F = F_Schlick(VoH, F0);
  vec3 kD = (1.0 - F) * (1.0 - metal);
  // Radiance (SUN) is calibrated in pi-scaled Lambertian units so diffuse = kD * alb and specular = PI * D * G * F / (4 NoV NoL).
  vec3 spec = min(PI * (D * G) / max(4.0 * NoV * NoL, 1e-4) * F, vec3(24.0));
  return (kD * alb + spec) * radiance * NoL;
}
vec3 pbrDirect(vec3 alb, vec3 n, vec3 V, vec3 L, float rough, float metal, vec3 radiance) {
  return pbrDirectF0(alb, n, V, L, rough, metal, mix(vec3(0.04), alb, metal), radiance);
}
float pcf(sampler2DShadow m, vec3 p) {
#ifdef LITE
  return texture(m, p);
#else
  if (uLite > 0.5) return texture(m, p);
  vec2 t = uShadowTexel * 1.15; return 0.25 * (texture(m, vec3(p.xy + t * vec2(-0.6, -0.9), p.z)) + texture(m, vec3(p.xy + t * vec2(0.9, -0.5), p.z)) + texture(m, vec3(p.xy + t * vec2(0.6, 0.9), p.z)) + texture(m, vec3(p.xy + t * vec2(-0.9, 0.5), p.z)));
#endif
}
float sunlight(vec3 w, vec3 n) {
  vec3 a = (uShadowM0 * vec4(w + n * 0.08, 1.0)).xyz; float e = max(abs(a.x - 0.5), abs(a.y - 0.5));
  float near = e < 0.5 && a.z < 1.0 ? pcf(uShadow0, vec3(a.xy, a.z - uShadowBias.x)) : 1.0; if (e < 0.44) return near;
  vec3 b = (uShadowM1 * vec4(w + n * 0.7, 1.0)).xyz; float g = max(abs(b.x - 0.5), abs(b.y - 0.5));
  float far = g < 0.5 && b.z < 1.0 ? pcf(uShadow1, vec3(b.xy, b.z - uShadowBias.y)) : 1.0;
  return mix(near, mix(far, 1.0, smoothstep(0.44, 0.5, g)), smoothstep(0.44, 0.49, e));
}
vec3 ambient(vec3 n, float ao) { return mix(BOUNCE, SKY, n.y * 0.5 + 0.5) * ao; }
/** Under a roof most light is sun thrown back by the paving outside: warm, and gone again by the open air. */
vec3 bounced(float ao) { float c = 1.0 - ao; return vec3(0.76, 0.64, 0.50) * c * c * (0.45 + 1.2 * ao); }
/** Air light in rgb, already weighted, and its share in a. */
vec4 haze(vec3 w) { vec3 v = w - cameraPosition; float d = length(v), a = 1.0 - exp(-d * 0.00030); return vec4(skyBase(vec3(v.x / d, 0.03, v.z / d)) * 0.90 * a, a); }
vec3 tone(vec3 c) {
  c *= 0.67 * uExposure; c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
vec3 finish(vec3 c, vec3 w) { vec4 h = haze(w); return tone(c * (1.0 - h.a) + h.rgb); }`;
/** Ordered noise for fading one level of detail into the next. */
const GRAIN = /* glsl */ `
float grain() { return fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))); }`;

/** Anti-aliased joint lines every s metres and w metres wide, fading out before they alias. d is the footprint of u. */
const JOINT = /* glsl */ `
float joint(float u, float d, float s, float w) { d /= s; float e = abs(fract(u / s - 0.5) - 0.5), h = w / s; return sqrt(h / (h + 0.6 * d)) * (1.0 - smoothstep(w / s, w / s + d * 1.2, e)) * (1.0 - smoothstep(0.15, 0.5, d)); }`;

export const solidVert = /* glsl */ `
in vec4 aPos; in vec4 aNrm; in vec4 aCol; out vec3 vW; out vec3 vN; out vec4 vC; out vec2 vH; flat out int vM;
void main() { vec4 w = modelMatrix * vec4(aPos.xyz, 1.0); vW = w.xyz; vN = aNrm.xyz;
  // aPos.w holds the ground height in decimetres above 6 bits of sky visibility (app/worker.ts). vH: metres above the ground, metres below the top of this face.
  float k = aPos.w + 32768.0; vC = vec4(aCol.rgb, mod(k, 64.0) / 63.0); vH = vec2(w.y - floor(k / 64.0) * 0.1, 12.6 - aNrm.w * 12.7); vM = int(aCol.a * 255.0 + 0.5); gl_Position = projectionMatrix * viewMatrix * w;
  // Paint lies on the ground: draw it as if 0.2 % nearer, or the two flicker at a distance.
  if (vM == ${MAT.paint}) gl_Position.z += projectionMatrix[3][2] * 0.002 / 0.998; }`;

/** Noise repeats per metre along and up a surface: a broad pattern and a fine one or a run-off streak, by material. */
const SCALE: Record<keyof typeof MAT, [number, number, number, number]> = {
  render: [0.09, 0.05, 0.35, 0.012],
  concrete: [0.09, 0.05, 0.42, 0.014],
  glass: [0.09, 0.05, 0.45, 0.45],
  metal: [0.09, 0.05, 0.45, 0.45],
  brick: [0.09, 0.05, 0.45, 0.45],
  paver: [0.09, 0.05, 0.45, 0.45],
  timber: [0.09, 0.05, 4, 0.2],
  solar: [0.09, 0.05, 0.45, 0.45],
  rooftile: [0.09, 0.05, 0.45, 0.45],
  hedge: [0.83, 0.97, 2.3, 2.1],
  louvre: [0.09, 0.05, 0.45, 0.45],
  water: [0.09, 0.05, 0.45, 0.45],
  sign: [0.09, 0.05, 0.45, 0.45],
  membrane: [0.05, 0.05, 0.45, 0.45],
  interior: [0.09, 0.05, 0.45, 0.45],
  paint: [0.09, 0.05, 0.45, 0.45],
};
const scales = Object.entries(MAT)
  .sort((a, b) => a[1] - b[1])
  .map(([k]) => `vec4(${SCALE[k as keyof typeof MAT].map(f).join(', ')})`);

export const solidFrag = `${LIGHT}${JOINT}
in vec3 vW; in vec3 vN; in vec4 vC; in vec2 vH; flat in int vM; out vec4 o;
const vec4 SCALES[${scales.length}] = vec4[${scales.length}](${scales.join(', ')});
/** Physical POM depth scale in metres per material (0 disables POM). */
float solidPomDepth(int m) {
  if (m == ${MAT.brick}) return 0.022;
  if (m == ${MAT.paver}) return 0.020;
  if (m == ${MAT.timber}) return 0.018;
  if (m == ${MAT.rooftile}) return 0.042;
  if (m == ${MAT.louvre}) return 0.055;
  if (m == ${MAT.concrete}) return 0.016;
  if (m == ${MAT.metal}) return 0.012;
  if (m == ${MAT.solar}) return 0.014;
  if (m == ${MAT.hedge}) return 0.045;
  if (m == ${MAT.render} || m == ${MAT.membrane}) return 0.009;
  return 0.0;
}
/** Analytical micro-heightfield in [0, 1] using loop-safe textureLod(..., 0.0) only. */
float solidHeight(int m, vec2 u, vec2 nSeed) {
  if (m == ${MAT.brick}) {
    float row = floor(u.y / 0.075);
    float ux = u.x + mod(row, 2.0) * 0.11;
    vec2 cell = vec2(floor(ux / 0.22), row);
    vec2 f = vec2(fract(ux / 0.22), fract(u.y / 0.075));
    float edge = min(min(f.x, 1.0 - f.x) * 0.22, min(f.y, 1.0 - f.y) * 0.075);
    float brickMask = smoothstep(0.0045, 0.0115, edge);
    float bid = hash1(cell);
    float micro = textureLod(uNoise, u * 3.2 + nSeed, 0.0).r;
    float mortarH = 0.09 + 0.08 * textureLod(uNoise, u * 9.0, 0.0).g;
    float faceH = 0.86 + 0.09 * bid + 0.05 * micro;
    return mix(mortarH, faceH, brickMask);
  }
  if (m == ${MAT.paver}) {
    vec2 cell = floor(u / 0.6);
    vec2 f = fract(u / 0.6);
    float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) * 0.6;
    float slab = smoothstep(0.004, 0.013, edge);
    float gr = textureLod(uNoise, u * 2.4 + nSeed, 0.0).r * 0.6 + textureLod(uNoise, u * 7.5, 0.0).g * 0.4;
    return mix(0.12, 0.88 + 0.05 * hash1(cell) + 0.07 * gr, slab);
  }
  if (m == ${MAT.concrete}) {
    vec2 f = fract(u / vec2(2.4, 1.2));
    float edge = min(min(f.x, 1.0 - f.x) * 2.4, min(f.y, 1.0 - f.y) * 1.2);
    float vGroove = smoothstep(0.005, 0.018, edge);
    vec2 tp = abs(fract(f * 2.0) - 0.5) * vec2(1.2, 0.6);
    float tie = smoothstep(0.012, 0.026, length(tp));
    vec2 cn = textureLod(uNoise, u * 2.2 + nSeed, 0.0).rg;
    float pit = smoothstep(0.16, 0.28, textureLod(uNoise, u * 8.5, 0.0).b);
    float surf = 0.84 + 0.08 * cn.r + 0.05 * cn.g - 0.10 * (1.0 - pit);
    return mix(0.18, mix(0.32, surf, tie), vGroove);
  }
  if (m == ${MAT.timber}) {
    float pid = floor(u.x / 0.14);
    float fx = fract(u.x / 0.14);
    float edge = min(fx, 1.0 - fx) * 0.14;
    float plank = smoothstep(0.0035, 0.009, edge);
    float wg = textureLod(uNoise, vec2(u.x * 6.5 + hash1(vec2(pid, 1.7)) * 3.1, u.y * 0.45), 0.0).g;
    float fg = textureLod(uNoise, vec2(u.x * 16.0, u.y * 1.4), 0.0).r;
    return mix(0.05, 0.82 + 0.08 * hash1(vec2(pid, 4.3)) + 0.07 * wg + 0.03 * fg, plank);
  }
  if (m == ${MAT.rooftile}) {
    float s = sin(u.x * (PI / 0.30));
    float barrel = 0.25 + 0.75 * (s * s);
    float ty = fract(u.y / 0.38);
    float lap = smoothstep(0.0, 0.07, ty) * (1.0 - 0.18 * ty);
    float clay = textureLod(uNoise, u * 3.0 + nSeed, 0.0).r;
    return clamp(barrel * (0.72 + 0.28 * lap) + 0.05 * clay, 0.05, 1.0);
  }
  if (m == ${MAT.louvre}) {
    float fy = fract(u.y / 0.20);
    float blade = smoothstep(0.08, 0.18, fy) * (1.0 - smoothstep(0.76, 0.88, fy));
    float slopeH = mix(0.98, 0.42, smoothstep(0.18, 0.78, fy));
    return mix(0.04, slopeH, blade);
  }
  if (m == ${MAT.metal}) {
    vec2 f = fract(u / vec2(1.2, 2.4));
    float edge = min(min(f.x, 1.0 - f.x) * 1.2, min(f.y, 1.0 - f.y) * 2.4);
    float panel = smoothstep(0.004, 0.012, edge);
    float brush = textureLod(uNoise, vec2(u.x * 8.0, u.y * 1.2) + nSeed, 0.0).r;
    return mix(0.16, 0.90 + 0.06 * brush, panel);
  }
  if (m == ${MAT.solar}) {
    vec2 f = fract(u / vec2(1.0, 1.7));
    float edge = min(min(f.x, 1.0 - f.x) * 1.0, min(f.y, 1.0 - f.y) * 1.7);
    float frame = 1.0 - smoothstep(0.018, 0.028, edge);
    vec2 cf = fract(f * vec2(6.0, 10.0));
    float cellGap = 1.0 - smoothstep(0.02, 0.055, min(min(cf.x, 1.0 - cf.x), min(cf.y, 1.0 - cf.y)));
    return mix(0.46 - 0.08 * cellGap, 0.98, frame);
  }
  if (m == ${MAT.hedge}) {
    vec2 h1 = textureLod(uNoise, u * 2.1 + nSeed, 0.0).rg;
    vec2 h2 = textureLod(uNoise, u * 5.8 - nSeed, 0.0).gb;
    return clamp(0.10 + 0.50 * h1.g + 0.28 * h2.r + 0.14 * h2.g, 0.0, 1.0);
  }
  // MAT.render / MAT.membrane: fine troweled stucco/plaster micro-relief
  float n1 = textureLod(uNoise, u * 1.8 + nSeed, 0.0).r;
  float n2 = textureLod(uNoise, u * 6.5 - nSeed * 0.7, 0.0).g;
  return 0.35 + 0.42 * n1 + 0.23 * n2;
}
/**
 * A room behind each pane, found by following the view ray to a ceiling, floor or back wall: dim, with rows of ceiling
 * lights, and pale blinds let down from the head of some windows. u: metres along the wall, up; r: ray along, up, into.
 */
vec3 room(vec2 u, vec3 r, float drop, float flat1) {
  vec2 cell = floor(u / vec2(4.8, 3.3)), p = u - cell * vec2(4.8, 3.3); float id = hash1(cell), on = step(0.45, hash1(cell + 7.0));
  float up = r.y > 0.0 ? (3.0 - min(p.y, 2.9)) / max(r.y, 1e-3) : p.y / max(-r.y, 1e-3), back = 6.0 / max(r.z, 0.05), t = min(up, back); vec3 h = vec3(p, 0.0) + r * t;
  vec3 wall = mix(vec3(0.50, 0.47, 0.41), vec3(0.36, 0.42, 0.44), id) * 0.34; float deep = exp(-h.z * 0.28);
  vec3 c = t < back ? (r.y > 0.0 ? vec3(0.34, 0.34, 0.32) * (0.35 + 0.65 * deep) + on * 0.6 * step(0.5, fract(h.z / 2.4)) * step(abs(fract(h.x / 2.4) - 0.5), 0.09) : vec3(0.16, 0.14, 0.12) * (0.25 + deep)) : wall * (0.45 + 0.55 * on);
  c = mix(c, vec3(0.20, 0.20, 0.19), flat1);
  float pane = floor(u.x / 1.6), b = hash1(vec2(pane, cell.y)), len = step(0.70, b) * (0.35 + 2.4 * hash1(vec2(cell.y, pane + 3.0)));
  return mix(c, vec3(0.40, 0.39, 0.36), (1.0 - smoothstep(len - 0.04, len + 0.02, drop)) * step(0.70, b) * mix(1.0, 0.5, flat1)); }
void main() {
  // Every derivative and mipmapped read comes before any branch or switch: inside them they are undefined and sparkle on GPUs.
  vec3 n0 = normalize(vN), toCam = cameraPosition - vW; float camDist = length(toCam);
  vec3 V = toCam / max(camDist, 1e-4), alb = lin(vC.rgb), dn = fwidth(vN), dw = fwidth(vW);
  // Exact orthonormal tangent frame: uv.x increases along T, uv.y increases along B.
  bool level = abs(n0.y) > 0.9, curved = dn.x + dn.y + dn.z > 1e-4; float upright = curved ? 0.0 : 1.0;
  vec3 T = level ? normalize(vec3(1.0, 0.0, 0.0) - n0 * n0.x) : normalize(vec3(n0.z, 0.0, -n0.x));
  vec3 B = level ? normalize(vec3(0.0, 0.0, 1.0) - n0 * n0.z) : normalize(cross(n0, T));
  vec2 uv = level ? vW.xz : vec2(curved ? vW.x + vW.z : dot(vW, T), curved ? vW.y : dot(vW, B)), d = fwidth(uv);
  vec4 sc = SCALES[vM]; vec3 nz = texture(uNoise, uv * sc.xy).rgb, nf = texture(uNoise, uv * sc.zw).rgb;

  // Steep Parallax Occlusion Mapping (POM) + linear contact refinement + analytical micro-normal + sun self-shadowing.
  vec3 n = n0;
  float ao = vC.a, pomSh = 1.0, hCenter = 1.0;
  float pomDepth = solidPomDepth(vM);
  float NoV0 = max(dot(V, n0), 0.0);
  float pomFade = pomDepth > 0.0 && !curved && uPom > 0.1 && camDist < 48.0
    ? uPom * (1.0 - smoothstep(20.0, 46.0, camDist)) * smoothstep(0.08, 0.25, abs(dot(V, n0)))
    : 0.0;
  vec2 uvP = uv, nSeed = vec2(0.17, 0.31) * float(vM);
  if (pomFade > 0.005) {
    float effDepth = pomDepth * pomFade;
    int steps = int(uPom > 0.8 ? mix(16.0, 8.0, NoV0) : mix(9.0, 5.0, NoV0));
    float stepH = 1.0 / float(steps);
    vec2 pDir = vec2(dot(V, T), dot(V, B)) / max(NoV0, 0.18) * effDepth;
    vec2 dUv = pDir * stepH;
    float curLayer = 1.0;
    vec2 curUv = uv;
    float curH = solidHeight(vM, curUv, nSeed);
    float prevLayer = curLayer, prevH = curH;
    for (int i = 0; i < 16; i++) {
      if (i >= steps || curH >= curLayer) break;
      prevLayer = curLayer; prevH = curH;
      curUv -= dUv; curLayer -= stepH;
      curH = solidHeight(vM, curUv, nSeed);
    }
    if (curLayer < 0.999) {
      float afterD = max(curH - curLayer, 0.0);
      float beforeD = max(prevLayer - prevH, 0.0);
      float weight = afterD / max(afterD + beforeD, 1e-4);
      uvP = curUv + dUv * weight;
    }
    hCenter = solidHeight(vM, uvP, nSeed);
    // Keep fine surface grain locked to the displaced parallax coordinates.
    nf = mix(nf, textureLod(uNoise, uvP * sc.zw, 0.0).rgb, pomFade);
    // Analytical central-difference micro-normal (band-limited by pixel footprint).
    float eps = clamp(max(d.x, d.y) * 0.45, 0.0018, 0.015);
    float hL = solidHeight(vM, uvP - vec2(eps, 0.0), nSeed);
    float hR = solidHeight(vM, uvP + vec2(eps, 0.0), nSeed);
    float hD = solidHeight(vM, uvP - vec2(0.0, eps), nSeed);
    float hU = solidHeight(vM, uvP + vec2(0.0, eps), nSeed);
    float dHdu = (hR - hL) / (2.0 * eps) * effDepth;
    float dHdv = (hU - hD) / (2.0 * eps) * effDepth;
    float slopeScale = 1.0 / max(1.0, length(vec2(dHdu, dHdv)) * 0.65);
    n = normalize(n0 - T * (dHdu * slopeScale) - B * (dHdv * slopeScale));
    // Cavity micro-AO inside recessed mortar, grooves, louvres and tile troughs.
    ao *= mix(1.0, 0.52 + 0.48 * hCenter, pomFade);
    // POM directional sun self-shadowing (4 samples marching toward uSun in tangent space).
    float nlSun = dot(n0, uSun);
    if (uPom > 0.7 && camDist < 28.0 && nlSun > 0.05 && hCenter < 0.96) {
      vec2 lDir = vec2(dot(uSun, T), dot(uSun, B)) / max(nlSun, 0.16) * effDepth;
      float rem = 1.0 - hCenter, occ = 0.0;
      for (int i = 1; i <= 4; i++) {
        float frac = float(i) * 0.25;
        float rayH = hCenter + rem * frac;
        float shH = solidHeight(vM, uvP + lDir * (rem * frac), nSeed);
        occ = max(occ, (shH - rayH) * (1.15 - frac * 0.55) * 3.4);
      }
      float shFade = 1.0 - smoothstep(16.0, 28.0, camDist);
      pomSh = clamp(1.0 - occ * pomFade * shFade, 0.20, 1.0);
    }
  }

  float rough = 0.85, metal = 0.0, glow = 0.0, wall = level ? 0.0 : 1.0, far1 = smoothstep(0.35, 1.2, max(d.x, d.y));
  vec3 F0 = vec3(0.04), inside = vec3(0.0);
  // Weather: rain carries dirt off every ledge and sill, so streaks hang from the top edge of a face and fade as they run down; splash and algae climb from the ground.
  float out1 = smoothstep(0.22, 0.5, vC.a), worn = smoothstep(0.36, 0.68, nz.r), tall = smoothstep(0.35, 1.1, vH.x + vH.y),
    drip = wall * upright * tall * out1 * smoothstep(0.42, 0.72, nf.g + 0.24 * exp(-vH.y * 1.1)) * (exp(-vH.y * 0.5) + 0.04) * (0.30 + 0.70 * worn),
    damp = wall * tall * out1 * smoothstep(1.1, -0.1, vH.x + (0.5 - nz.g) * 1.4) * (0.25 + 0.75 * worn),
    pond = out1 * step(0.9, n0.y) * smoothstep(0.38, 0.68, nz.r + 0.12 * (nf.r - 0.5));
  switch (vM) {
    case ${MAT.glass}: {
      vec2 pane = floor(uv / vec2(1.6, 3.2)); vec3 j = fract(sin(vec3(dot(pane, vec2(12.9, 78.2)), dot(pane, vec2(39.3, 11.1)), dot(pane, vec2(73.1, 52.2)))) * 43758.5) - 0.5;
      // The pane keeps its own tint; the room shows through it. Each pane sits a hair out of true, so reflections break from one to the next.
      vec3 tint = alb / max(max(alb.r, alb.g), max(alb.b, 0.02));
      if (wall > 0.5) inside = room(uv, vec3(dot(-V, T), -V.y, max(dot(V, n0), 0.02)), vH.y, far1) * mix(vec3(0.85), tint, 0.7) * (0.14 + 0.5 * smoothstep(0.02, 0.28, max(alb.r, max(alb.g, alb.b)))) * (0.35 + 0.65 * ao);
      alb *= 0.56; n = normalize(n0 + j * 0.018); rough = 0.055; F0 = vec3(0.18); break; }
    case ${MAT.water}: {
      // Multi-octave scrolling capillary ripples driven by uTime (loop/branch safe via textureLod).
      vec2 wUv = level ? vW.xz : uv;
      float t1 = uTime * 0.14, t2 = uTime * 0.23, t3 = uTime * 0.37;
      vec2 r1 = textureLod(uNoise, wUv * 0.42 + vec2(t1, t1 * 0.65), 0.0).rg - 0.5;
      vec2 r2 = textureLod(uNoise, wUv * 1.15 + vec2(-t2 * 0.72, t2 * 0.58), 0.0).gb - 0.5;
      vec2 r3 = textureLod(uNoise, wUv * 2.85 + vec2(t3 * 0.45, -t3 * 0.85), 0.0).rb - 0.5;
      float ripFade = 1.0 - smoothstep(25.0, 120.0, camDist);
      vec2 rip = (r1 * 0.55 + r2 * 0.30 + r3 * 0.15) * (0.14 + 0.06 * ripFade);
      n = normalize(n0 + T * rip.x + B * rip.y);
      alb *= 0.82 + 0.26 * (r1.x + r2.y + 0.5);
      rough = 0.048 + 0.028 * (1.0 - ripFade); F0 = vec3(0.04); break; }
    case ${MAT.metal}: {
      alb *= (0.90 + 0.15 * nz.r) * (1.0 - 0.16 * drip - 0.22 * pond);
      alb *= 1.0 - 0.18 * max(upright * joint(uvP.x, d.x, 1.2, 0.010), joint(uvP.y, d.y, 2.4, 0.010));
      metal = 0.68; rough = clamp(0.32 + 0.14 * nz.r + 0.18 * drip, 0.20, 0.72); F0 = mix(vec3(0.04), alb, metal); break; }
    case ${MAT.concrete}: {
      // Fair-faced concrete here is blotched grey with dark run-off below edges (SDE4, CLB, S-block photos).
      alb *= 0.80 + 0.32 * nz.r + 0.10 * (nz.g - 0.5); alb *= 1.0 - vec3(0.34, 0.35, 0.39) * drip - vec3(0.24, 0.21, 0.27) * damp - vec3(0.26, 0.26, 0.28) * pond;
      alb *= 1.0 - 0.16 * max(upright * joint(uvP.x, d.x, 2.4, 0.012), joint(uvP.y, d.y, 1.2, 0.012));
      rough = clamp(0.86 + 0.08 * nz.r - 0.18 * pond, 0.58, 0.96); break; }
    case ${MAT.brick}: {
      alb *= 1.0 - vec3(0.30, 0.30, 0.34) * damp - 0.16 * drip;
      float r = floor(uvP.y / 0.075); vec2 id = vec2(floor((uvP.x + mod(r, 2.0) * 0.11) / 0.22), r); float each = hash1(id);
      alb *= 0.78 + 0.20 * nf.g + 0.18 * nz.r + 0.16 * mix(0.5, each, 1.0 - smoothstep(0.012, 0.04, max(d.x * 0.5, d.y)));
      float mortar = max(joint(uvP.y, d.y, 0.075, 0.006), joint(uvP.x + mod(r, 2.0) * 0.11, d.x, 0.22, 0.006) * (1.0 - smoothstep(0.008, 0.028, max(d.x, d.y))));
      alb = mix(alb, vec3(0.42, 0.38, 0.33), 0.5 * mortar);
      rough = clamp(mix(0.78, 0.94, mortar) + 0.06 * nz.r, 0.68, 0.96); break; }
    case ${MAT.paver}: {
      alb *= 0.84 + 0.26 * nz.r + 0.14 * (nf.g - 0.5);
      float pj = max(joint(uvP.x, d.x, 0.6, 0.006), joint(uvP.y, d.y, 0.6, 0.006));
      alb *= 1.0 - 0.32 * pj;
      rough = clamp(mix(0.72, 0.92, pj) + 0.12 * nz.r - 0.14 * pond, 0.50, 0.94); break; }
    case ${MAT.timber}: {
      alb *= 0.8 + 0.4 * nf.g;
      float tj = joint(uvP.x, d.x, 0.14, 0.008);
      alb *= 1.0 - 0.4 * tj;
      rough = clamp(mix(0.66, 0.90, tj) + 0.16 * nf.g, 0.50, 0.92); break; }
    case ${MAT.solar}: {
      float sj = max(joint(uvP.x, d.x, 1.0, 0.022), joint(uvP.y, d.y, 1.7, 0.022));
      alb = mix(alb, vec3(0.55, 0.57, 0.60), 0.65 * sj);
      metal = 0.78 * sj; rough = mix(0.075, 0.36, sj); F0 = mix(vec3(0.11), vec3(0.72), sj); break; }
    case ${MAT.rooftile}: {
      alb *= 0.74 + 0.34 * nz.r + 0.24 * nf.g;
      alb *= 1.0 - 0.35 * joint(uvP.x, d.x, 0.30, 0.03);
      alb *= 1.0 - 0.16 * joint(uvP.y, d.y, 0.38, 0.018);
      rough = clamp(0.72 + 0.16 * nz.r, 0.54, 0.92); break; }
    case ${MAT.hedge}: {
      alb *= 0.22 + 0.72 * nz.g * (0.5 + nf.g);
      n = normalize(n + vec3(nz.g - 0.5, nf.g - 0.35, nf.r - 0.5) * mix(1.5, 0.75, pomFade));
      rough = 0.82; break; }
    case ${MAT.louvre}: {
      alb *= 0.45 + 0.55 * smoothstep(0.2, 0.5, abs(fract(uvP.y / 0.20) - 0.5) + d.y * 1.5);
      metal = 0.52; rough = 0.42; F0 = mix(vec3(0.04), alb, metal); break; }
    case ${MAT.membrane}: alb *= 0.76 + 0.30 * nz.r + 0.12 * nf.r; rough = clamp(0.64 + 0.14 * nz.r, 0.50, 0.86); break;
    case ${MAT.sign}: glow = 0.12; rough = 0.38; break;
    case ${MAT.paint}: rough = 0.78; break;
    case ${MAT.interior}: rough = 0.88; break;
    default: {
      // Painted render: storeys and bays were repainted at different times, then streaked by rain.
      float bay = hash1(floor(uvP / vec2(6.6, 3.4))) - 0.5; alb *= mix(1.0, 0.90 + 0.13 * nz.r + 0.035 * bay * upright * wall, 0.25 + 0.75 * out1);
      alb *= 1.0 - vec3(0.46, 0.46, 0.52) * drip - vec3(0.20, 0.17, 0.24) * damp - vec3(0.30, 0.30, 0.33) * pond;
      rough = clamp(0.84 + 0.10 * nz.r - 0.14 * pond, 0.62, 0.96); }
  }
  float nl0 = max(dot(n0, uSun), 0.0);
  float sh = (nl0 > 0.0 || (vM == ${MAT.hedge} && dot(n, uSun) > 0.0)) ? sunlight(vW, n0) * pomSh : 0.0;
  ao *= 1.0 - 0.38 * wall * exp(-max(vH.x, 0.0) * 3.5); // the crease where a wall meets the ground
  float NoV = max(dot(n, V), 1e-4);
  vec3 R = reflect(-V, n);
  vec3 kS = envBRDF(F0, rough, NoV);
  vec3 kD = (1.0 - kS) * (1.0 - metal);
  vec3 direct = pbrDirectF0(alb, n, V, uSun, rough, metal, F0, SUN * sh);
  vec3 ibl = kD * alb * (ambient(n, ao) + bounced(ao)) + kS * envIBL(R, vW, rough, ao);
  vec3 c = direct + ibl + alb * glow + inside * (1.0 - kS);
  o = vec4(finish(c, vW), 1.0);
}`;

export const groundVert = /* glsl */ `
in vec4 aPos; in vec3 aNrm; out vec3 vW; out vec3 vN; out vec4 vT; uniform vec3 uTile;
void main() { vec4 w = modelMatrix * vec4(aPos.xyz, 1.0); vW = w.xyz; vN = aNrm; vec2 t = (w.xz - uTile.xy) / uTile.z; vT = vec4((t * 511.0 + 0.5) / 512.0, t); gl_Position = projectionMatrix * viewMatrix * w; }`;
/** Colours are linear albedo read back from the samples in docs/sources/grounds.md through this file's light and tone curve. */
export const groundFrag = `${LIGHT}${JOINT}
in vec3 vW; in vec3 vN; in vec4 vT; out vec4 o; uniform sampler2D uMap, uKinds, uDetail; uniform float uRange; uniform vec3 uTile;
float edge(float d, float w) { return smoothstep(-w, w, d); }
/** Loop-safe analytical heightfields for sidewalks, granite slabs and cobblestones (textureLod only). */
float paveHeight(int pave, vec2 p) {
  if (pave == 1) {
    float r = floor(p.x / 0.1), s = p.y + mod(r, 2.0) * 0.1;
    vec2 cell = vec2(r, floor(s / 0.2));
    vec2 f = vec2(fract(p.x / 0.1), fract(s / 0.2));
    float e = min(min(f.x, 1.0 - f.x) * 0.1, min(f.y, 1.0 - f.y) * 0.2);
    float blk = smoothstep(0.003, 0.0085, e);
    float gr = textureLod(uDetail, p * 0.85, 0.0).b;
    return mix(0.08, 0.86 + 0.07 * hash1(cell) + 0.07 * gr, blk);
  }
  if (pave == 2) {
    vec2 f = fract(p / vec2(0.6, 0.3));
    float e = min(min(f.x, 1.0 - f.x) * 0.6, min(f.y, 1.0 - f.y) * 0.3);
    float slab = smoothstep(0.0035, 0.011, e);
    float gr = textureLod(uDetail, p * 0.55, 0.0).b * 0.6 + textureLod(uNoise, p * 1.4, 0.0).r * 0.4;
    return mix(0.10, 0.88 + 0.12 * gr, slab);
  }
  float sp = pave == 3 ? 2.4 : 1.5;
  float fx = fract(p.x / sp);
  float e = min(fx, 1.0 - fx) * sp;
  float slab = smoothstep(0.004, 0.012, e);
  float gr = textureLod(uDetail, p * 0.72, 0.0).b * 0.65 + textureLod(uNoise, p * 1.8, 0.0).g * 0.35;
  return mix(0.14, 0.84 + 0.16 * gr, slab);
}
float settHeight(vec2 q) {
  float x = fract(q.x / 1.4) - 0.5;
  vec2 s = vec2(q.x, q.y + 1.1 * x * x);
  float r = floor(s.y / 0.1); s.x += mod(r, 2.0) * 0.05;
  vec2 cell = vec2(r, floor(s.x / 0.1));
  vec2 f = fract(s / 0.1);
  vec2 d2 = min(f, 1.0 - f) * 0.1;
  float dome = smoothstep(0.004, 0.022, min(d2.x, d2.y));
  float gr = textureLod(uDetail, q * 0.9, 0.0).b;
  return mix(0.06, 0.78 + 0.14 * hash1(cell) + 0.08 * gr, dome);
}
void main() {
  // All derivatives and mipmapped samples stay unconditionally at top of main().
  vec2 q = vW.xz, qx = dFdx(q), qy = dFdy(q); vec4 m = texture(uMap, vT.xy); vec3 d = (m.rgb * 2.0 - 1.0) * uRange, fd = max(fwidth(d), 0.012), n0 = normalize(vN);
  vec3 toCam = cameraPosition - vW; float camDist = length(toCam); vec3 V = toCam / max(camDist, 1e-4);
  vec3 a = texture(uNoise, q * 0.011).rgb, g = texture(uDetail, q * 0.42).rgb;
#ifdef LITE
  vec3 b = a.grb;
#else
  vec3 b; if (uLite > 0.5) b = a.grb; else b = texture(uNoise, q * 0.13).rgb;
#endif
  // The kind map is coarse and unfiltered; a grainy offset turns its stair steps into a worn edge.
  vec2 k = textureLod(uKinds, vT.zw + (g.rb - 0.5) * 1.1 / uTile.z, 0.0).rg * 255.0 + 0.5; int kinds = int(k.x), drive = kinds & 3, pave = (kinds >> 2) & 3, green = (kinds >> 4) & 3;
  float shade = 1.0 - m.a, slope = 1.0 - n0.y, leaf = step(0.12, g.g);
  float wBed = edge(d.b, fd.b), wPave = edge(d.g, fd.g), wRoad = edge(d.r, fd.r), wKerb = edge(d.r + 0.16, fd.r) * (1.0 - wRoad);
  float vein = b.r + 0.35 * b.g, wide = fwidth(vein);
  vec3 fallen = mix(vec3(0.20, 0.115, 0.050), vec3(0.30, 0.20, 0.085), b.g) * (0.35 + 0.9 * g.g);

  float NoV0 = max(dot(V, n0), 0.0);
  float nFade = uPom > 0.1 && camDist < 34.0 ? uPom * (1.0 - smoothstep(22.0, 34.0, camDist)) : 0.0;
  float pomFade = uPom > 0.1 && camDist < 24.0 ? uPom * (1.0 - smoothstep(14.0, 24.0, camDist)) * smoothstep(0.10, 0.28, NoV0) : 0.0;
  vec3 Tq = normalize(vec3(1.0, 0.0, 0.0) - n0 * n0.x);
  vec3 Bq = normalize(vec3(0.0, 0.0, 1.0) - n0 * n0.z);
  vec2 dq = abs(qx) + abs(qy);

  vec3 lawn = vec3(0.0), bed = vec3(0.0), paving = vec3(0.0), tar = vec3(0.0);
  vec3 nLawn = n0, nPave = n0, nRoad = n0;
  float rLawn = 0.91, rPave = 0.80, rRoad = 0.78, aoPave = 1.0, aoRoad = 1.0;

  bool needLawn = (1.0 - wBed) * (1.0 - wPave) * (1.0 - wRoad) * (1.0 - wKerb) > 0.001;
  bool needBed = wBed > 0.001 && (1.0 - wPave) * (1.0 - wRoad) > 0.001;
  if (needLawn || needBed) {
    float dry = smoothstep(0.32, 0.70, a.r * 0.62 + b.r * 0.38);
    vec3 earth = mix(vec3(0.105, 0.068, 0.040), vec3(0.185, 0.128, 0.078), b.g) * (0.55 + 0.9 * g.b);
    if (needLawn) {
      // Cow grass: mottled, yellower where it wears, thin over red-brown earth in deep shade and on steep banks.
      float tread = smoothstep(0.75, 0.0, min(-d.g, -d.r - 0.16) + 0.5 * (b.g - 0.5)) * (0.4 + 0.6 * b.r);
      lawn = mix(vec3(0.066, 0.092, 0.029), vec3(0.132, 0.142, 0.054), min(1.0, dry + 0.45 * tread)) * (0.45 + 1.0 * g.r) * (0.80 + 0.40 * b.g);
      float bare = smoothstep(0.62, 0.92, b.r * 0.55 + shade * 0.62 + slope * 0.55 + 0.30 * tread + 0.25 * (g.r - 0.5)); lawn = mix(lawn, earth, bare * 0.85);
      lawn = mix(lawn, fallen, leaf * smoothstep(0.22, 0.52, shade * 0.9 + 0.35 * (b.r - 0.4)));
    }
    if (needBed) {
      if (green == 1) { bed = mix(earth * 0.62, fallen * 0.8, leaf); bed = mix(bed, vec3(0.045, 0.072, 0.020) * (0.4 + 1.2 * g.r), smoothstep(0.42, 0.62, b.r + 0.25 * (g.r - 0.5))); }
      else if (green == 2) bed = mix(vec3(0.082, 0.104, 0.034), vec3(0.128, 0.138, 0.052), dry) * (0.62 + 0.72 * g.r);
      else bed = mix(earth * 0.55, vec3(0.055, 0.080, 0.024) * (0.5 + g.r), smoothstep(0.35, 0.6, b.g));
    }
    if (nFade > 0.005) {
      float eps = clamp(max(dq.x, dq.y) * 0.5, 0.008, 0.035);
      float hL = textureLod(uDetail, (q - vec2(eps, 0.0)) * 0.42, 0.0).r;
      float hR = textureLod(uDetail, (q + vec2(eps, 0.0)) * 0.42, 0.0).r;
      float hD = textureLod(uDetail, (q - vec2(0.0, eps)) * 0.42, 0.0).r;
      float hU = textureLod(uDetail, (q + vec2(0.0, eps)) * 0.42, 0.0).r;
      float str = 0.009 * nFade;
      nLawn = normalize(n0 - Tq * ((hR - hL) / (2.0 * eps) * str) - Bq * ((hU - hD) / (2.0 * eps) * str));
    }
  }

  if (wPave > 0.001 && (1.0 - wRoad) > 0.001) {
    // Paving runs along its path.
    float w = k.y * ${f(Math.PI / 255)}, cw = cos(w), sw = sin(w);
    mat2 turn = mat2(cw, -sw, sw, cw);
    vec2 p = turn * q, dp = abs(turn * qx) + abs(turn * qy);
    vec3 Tp = normalize(vec3(cw, 0.0, sw) - n0 * (cw * n0.x + sw * n0.z));
    vec3 Bp = normalize(vec3(-sw, 0.0, cw) - n0 * (-sw * n0.x + cw * n0.z));
    vec2 pP = p;
    float pDepth = pave == 1 ? 0.016 : pave == 2 ? 0.014 : 0.010;
    float pH = 1.0;
    if (pomFade > 0.005) {
      float effD = pDepth * pomFade;
      int steps = int(uPom > 0.8 ? mix(10.0, 6.0, NoV0) : mix(7.0, 5.0, NoV0));
      float stepH = 1.0 / float(steps);
      vec2 pDir = vec2(dot(V, Tp), dot(V, Bp)) / max(NoV0, 0.20) * effD;
      vec2 dUv = pDir * stepH;
      float curLayer = 1.0, curH = paveHeight(pave, pP), prevLayer = curLayer, prevH = curH;
      for (int i = 0; i < 10; i++) {
        if (i >= steps || curH >= curLayer) break;
        prevLayer = curLayer; prevH = curH;
        pP -= dUv; curLayer -= stepH;
        curH = paveHeight(pave, pP);
      }
      if (curLayer < 0.999) {
        float afterD = max(curH - curLayer, 0.0);
        float beforeD = max(prevLayer - prevH, 0.0);
        pP += dUv * (afterD / max(afterD + beforeD, 1e-4));
      }
      pH = paveHeight(pave, pP);
      aoPave = mix(1.0, 0.58 + 0.42 * pH, pomFade);
    }
    if (nFade > 0.005) {
      float eps = clamp(max(dp.x, dp.y) * 0.45, 0.0018, 0.014);
      float hL = paveHeight(pave, pP - vec2(eps, 0.0));
      float hR = paveHeight(pave, pP + vec2(eps, 0.0));
      float hD = paveHeight(pave, pP - vec2(0.0, eps));
      float hU = paveHeight(pave, pP + vec2(0.0, eps));
      float dHdu = (hR - hL) / (2.0 * eps) * (pDepth * nFade);
      float dHdv = (hU - hD) / (2.0 * eps) * (pDepth * nFade);
      float sc = 1.0 / max(1.0, length(vec2(dHdu, dHdv)) * 0.65);
      nPave = normalize(n0 - Tp * (dHdu * sc) - Bp * (dHdv * sc));
    }
    float stain = 0.74 + 0.36 * a.g + 0.20 * (b.r - 0.4);
    float gb = pomFade > 0.005 ? mix(g.b, textureLod(uDetail, pP * 0.42, 0.0).b, pomFade) : g.b;
    if (pave == 1) {
      float r = floor(pP.x / 0.1), s = pP.y + mod(r, 2.0) * 0.1, id = hash1(vec2(r, floor(s / 0.2)));
      paving = mix(vec3(0.190, 0.105, 0.082), vec3(0.262, 0.182, 0.148), mix(0.5, id, 1.0 - smoothstep(0.02, 0.06, max(dp.x, dp.y * 0.5))) * 0.7 + 0.3 * b.g) * stain * (0.8 + 0.4 * gb);
      float j = max(joint(pP.x, dp.x, 0.1, 0.005), joint(s, dp.y, 0.2, 0.005) * (1.0 - smoothstep(0.012, 0.04, dp.x)));
      paving *= 1.0 - 0.45 * j;
      rPave = mix(0.72, 0.90, max(j, 1.0 - pH));
    } else if (pave == 2) {
      float j = max(joint(pP.x, dp.x, 0.6, 0.006), joint(pP.y, dp.y, 0.3, 0.006));
      paving = vec3(0.285, 0.268, 0.242) * stain * (0.9 + 0.2 * gb) * (1.0 - 0.35 * j);
      rPave = mix(0.56 + 0.18 * gb, 0.90, j);
    } else {
      float moss = smoothstep(0.35, 0.02, d.g) * smoothstep(0.35, 0.65, b.g);
      float j = joint(pP.x, dp.x, pave == 3 ? 2.4 : 1.5, 0.008);
      paving = mix(vec3(0.300, 0.282, 0.250), vec3(0.150, 0.150, 0.110), moss * 0.6) * stain * (0.86 + 0.28 * gb) * (1.0 - 0.5 * j);
      rPave = mix(0.76 + 0.12 * gb, 0.92, max(j, moss * 0.6));
    }
  }

  if (wRoad > 0.001) {
    vec2 qP = q;
    float sH = 1.0;
    if (drive == 3 && pomFade > 0.005) {
      float effD = 0.024 * pomFade;
      int steps = int(uPom > 0.8 ? mix(10.0, 6.0, NoV0) : mix(7.0, 5.0, NoV0));
      float stepH = 1.0 / float(steps);
      vec2 pDir = vec2(dot(V, Tq), dot(V, Bq)) / max(NoV0, 0.20) * effD;
      vec2 dUv = pDir * stepH;
      float curLayer = 1.0, curH = settHeight(qP), prevLayer = curLayer, prevH = curH;
      for (int i = 0; i < 10; i++) {
        if (i >= steps || curH >= curLayer) break;
        prevLayer = curLayer; prevH = curH;
        qP -= dUv; curLayer -= stepH;
        curH = settHeight(qP);
      }
      if (curLayer < 0.999) {
        float afterD = max(curH - curLayer, 0.0);
        float beforeD = max(prevLayer - prevH, 0.0);
        qP += dUv * (afterD / max(afterD + beforeD, 1e-4));
      }
      sH = settHeight(qP);
      aoRoad = mix(1.0, 0.54 + 0.46 * sH, pomFade);
    }
    if (nFade > 0.005) {
      if (drive == 3) {
        float eps = clamp(max(dq.x, dq.y) * 0.45, 0.0018, 0.014);
        float hL = settHeight(qP - vec2(eps, 0.0)), hR = settHeight(qP + vec2(eps, 0.0));
        float hD = settHeight(qP - vec2(0.0, eps)), hU = settHeight(qP + vec2(0.0, eps));
        float dHdu = (hR - hL) / (2.0 * eps) * (0.024 * nFade);
        float dHdv = (hU - hD) / (2.0 * eps) * (0.024 * nFade);
        float sc = 1.0 / max(1.0, length(vec2(dHdu, dHdv)) * 0.65);
        nRoad = normalize(n0 - Tq * (dHdu * sc) - Bq * (dHdv * sc));
      } else {
        // Coarse asphalt aggregate micro-bump.
        float eps = clamp(max(dq.x, dq.y) * 0.45, 0.004, 0.020);
        float hL = textureLod(uDetail, (q - vec2(eps, 0.0)) * 0.42, 0.0).b * 0.6 + textureLod(uNoise, (q - vec2(eps, 0.0)) * 3.8, 0.0).r * 0.4;
        float hR = textureLod(uDetail, (q + vec2(eps, 0.0)) * 0.42, 0.0).b * 0.6 + textureLod(uNoise, (q + vec2(eps, 0.0)) * 3.8, 0.0).r * 0.4;
        float hD = textureLod(uDetail, (q - vec2(0.0, eps)) * 0.42, 0.0).b * 0.6 + textureLod(uNoise, (q - vec2(0.0, eps)) * 3.8, 0.0).r * 0.4;
        float hU = textureLod(uDetail, (q + vec2(0.0, eps)) * 0.42, 0.0).b * 0.6 + textureLod(uNoise, (q + vec2(0.0, eps)) * 3.8, 0.0).r * 0.4;
        float str = 0.0055 * nFade;
        nRoad = normalize(n0 - Tq * ((hR - hL) / (2.0 * eps) * str) - Bq * ((hU - hD) / (2.0 * eps) * str));
      }
    }
    float gb = drive == 3 && pomFade > 0.005 ? mix(g.b, textureLod(uDetail, qP * 0.42, 0.0).b, pomFade) : g.b;
    tar = (drive == 3 ? vec3(0.205, 0.198, 0.190) : drive == 2 ? vec3(0.210, 0.080, 0.070) : drive == 1 ? vec3(0.150, 0.149, 0.147) : vec3(0.146, 0.146, 0.146)) * (0.66 + 0.44 * a.g + 0.22 * b.r) * (0.62 + 0.76 * gb);
    // Hairline cracks wander through the older stretches; they are lines of equal noise, so they cost no read of their own.
    if (drive < 3) {
      tar *= 1.0 - 0.20 * smoothstep(0.52, 0.66, a.r) * (1.0 - smoothstep(0.004, 0.004 + wide * 1.5, abs(vein - 0.66))) * (1.0 - smoothstep(0.02, 0.09, wide));
      // Worn tyre paths along the carriageway sit slightly smoother and catch grazing sky sheen.
      float wear = smoothstep(0.3, 1.2, d.r) * (1.0 - smoothstep(2.4, 4.2, d.r)) * smoothstep(0.35, 0.70, a.g);
      rRoad = clamp(0.78 - 0.20 * wear + 0.10 * (gb - 0.5), 0.52, 0.90);
    }
    if (drive == 3) {
      // Setts in segmental fans 1.4 m wide, each course a shallow arc.
      float x = fract(qP.x / 1.4) - 0.5; vec2 s = vec2(qP.x, qP.y + 1.1 * x * x); float r = floor(s.y / 0.1); s.x += mod(r, 2.0) * 0.05;
      tar *= mix(1.0, 0.8 + 0.4 * hash1(vec2(r, floor(s.x / 0.1))), 1.0 - smoothstep(0.02, 0.06, max(dq.x, dq.y)));
      float sj = max(joint(s.y, dq.y, 0.1, 0.007), joint(s.x, dq.x, 0.1, 0.007));
      tar *= 1.0 - 0.45 * sj;
      rRoad = mix(0.62, 0.88, max(sj, 1.0 - sH));
    }
  }

  vec3 c = mix(lawn, bed, wBed); c = mix(c, paving, wPave);
  c = mix(c, vec3(0.36, 0.35, 0.33) * (0.80 + 0.3 * b.g), wKerb); c = mix(c, tar * (1.0 - 0.32 * smoothstep(0.45, 0.0, d.r)), wRoad);
  float leafMask = (wRoad + wPave * (1.0 - wRoad)) * leaf * smoothstep(0.50, 0.85, shade + 0.4 * (b.g - 0.5)) * 0.7;
  c = mix(c, fallen, leafMask);

  vec3 n = normalize(mix(mix(mix(nLawn, nPave, wPave), n0, wKerb), nRoad, wRoad));
  float rough = mix(mix(mix(rLawn, rPave, wPave), 0.80, wKerb), rRoad, wRoad);
  rough = mix(rough, 0.90, leafMask);
  float ao = m.a * mix(mix(1.0, aoPave, wPave * (1.0 - wRoad)), aoRoad, wRoad);

  float nl0 = max(dot(n0, uSun), 0.0);
  float sh = nl0 > 0.0 ? sunlight(vW, n0) : 0.0;
  float NoV = max(dot(n, V), 1e-4);
  vec3 F0 = vec3(0.04);
  vec3 R = reflect(-V, n);
  vec3 kS = envBRDF(F0, rough, NoV);
  vec3 kD = 1.0 - kS;
  vec3 direct = pbrDirect(c, n, V, uSun, rough, 0.0, SUN * sh);
  vec3 ibl = kD * c * (ambient(n, ao) + bounced(ao) * mix(0.3, 1.0, max(wRoad, wPave))) + kS * envIBL(R, vW, rough, ao);
  o = vec4(finish(direct + ibl, vW), 1.0);
}`;

/** Attributes, placement and level-of-detail share of one plant. iA: x y z scale. iB: species, yaw, tint, role. */
const INSTANCE = /* glsl */ `
in vec4 aPos; in vec3 aNrm; in vec4 aCol; in vec4 iA; in vec4 iB; out vec2 vT; flat out int vCell;
vec3 spin(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z); }
vec3 place() {
  vCell = int(aCol.a * 255.0 + 0.5); vT = vCell > 3 ? aCol.xy : (aCol.xy * 0.98 + 0.01 + vec2(float(vCell % 2), float(vCell / 2))) * 0.5;
  return iA.xyz + spin(aPos.xyz * ${f(TREE_STEP)}, iB.y) * iA.w; }`;
/** Each level grows in fully over the one before, which only then dissolves: a swap never pops and never shows through. */
const SHARE = /* glsl */ `
uniform vec4 uSpecies[${SPECIES}]; uniform vec3 uReach;
float gone(float d, float reach, float band) { return smoothstep(reach - band, reach, d); }
float away(vec4 a, int sp) { return distance(cameraPosition, a.xyz + vec3(0.0, uSpecies[sp].y * 0.5 * a.w, 0.0)) - uSpecies[sp].x * 0.6 * a.w; }`;
/** The coarse stand-in for low plants takes over at uReach.z and ends at this many times it. */
export const PLANT_FAR = 2.4;
export const treeVert = `${LIGHT}${INSTANCE}${SHARE}
const float PLANT_FAR = ${f(PLANT_FAR)};
uniform vec3 uLeafCol[${SPECIES}], uBarkCol[${SPECIES}]; out vec3 vLit; out vec4 vHaze; flat out vec2 vShare;
void main() {
  vec3 w = place(), n = normalize(spin(aNrm, iB.y)), V = normalize(cameraPosition - w); int sp = int(iB.x + 0.5), role = int(iB.w + 0.5); float ao = aCol.z, tint = fract(iB.z), nl = dot(n, uSun);
  vec3 alb;
  if (role > 1) {
    float d = distance(cameraPosition, iA.xyz), swap = gone(d, uReach.z, uReach.z * 0.35); vShare = role == 2 ? vec2(swap, 1.0) : vec2(gone(d, uReach.z * PLANT_FAR, uReach.z * 0.5), swap);
    alb = iB.z < 1.0 ? mix(vec3(0.055, 0.092, 0.024), vec3(0.108, 0.140, 0.034), tint) : iB.z < 2.0 ? vec3(0.27, 0.29, 0.040) : vec3(0.125, 0.045, 0.052);
  } else {
    float d = away(iA, sp), half1 = 3.5, half2 = 11.0; vShare = role == 0 ? vec2(gone(d, uReach.x, half1), 1.0) : vec2(gone(d, uReach.y, half2), gone(d, uReach.x - half1, half1));
    alb = uLeafCol[sp] * (0.80 + 0.40 * tint) * mix(vec3(1.0), vec3(1.22, 1.06, 0.80), max(0.0, tint - 0.65) * 1.6);
  }
  // Light is worked out per leaf spray, not per pixel: the crown's own clumps carry the shape, and a phone pays one texture read a pixel.
  if (vCell == 255) vLit = uBarkCol[sp] * (ambient(n, 0.25 + ao * 0.75) * 1.2 + SUN * max(nl, 0.0) * ao * sunlight(w + uSun * 0.4, n));
  else {
    float sh = sunlight(w + uSun * 0.9, vec3(0.0)), back = pow(max(dot(-V, uSun), 0.0), 3.0) * 0.7;
    vLit = alb * 2.6 * (ambient(n, 0.32 + 0.68 * ao) + SUN * sh * min(1.0, ao * 1.5) * (max(0.0, nl * 0.75 + 0.25) + back * vec3(1.1, 1.2, 0.5)));
  }
  vHaze = haze(w); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
export const treeFrag = `${LIGHT}${GRAIN}
in vec2 vT; flat in int vCell; in vec3 vLit; in vec4 vHaze; flat in vec2 vShare; out vec4 o; uniform sampler2D uLeaves;
void main() {
  float q = grain(); if (q < vShare.x || q >= vShare.y) discard;
  vec4 s = texture(uLeaves, vT); float w = fwidth(s.a), a = 1.0; vec2 r = vec2(vT.x * 38.0 + sin(vT.y * 5.0) * 1.6, vT.y * 11.0); vec3 c = vLit * (1.0 + 0.16 * sin(r.x) * sin(r.y + r.x * 0.4) * (1.0 - smoothstep(0.8, 2.5, fwidth(r.x))));
  if (vCell == 254) c = vLit * (0.27 + 0.09 * smoothstep(0.12, 0.0, abs(vT.x - 0.5)) + 0.05 * step(0.5, vT.x));
  else if (vCell < 4) { a = clamp((s.a - 0.42) / max(w, 0.08) + 0.5, 0.0, 1.0); if (a < 0.3) discard; c = vLit * lin(s.rgb / max(s.a, 0.02)); } // sharpen coverage so distant sprays neither vanish nor halo
  o = vec4(tone(c * (1.0 - vHaze.a) + vHaze.rgb), a);
}`;
export const treeDepthVert = `${INSTANCE} void main() { gl_Position = projectionMatrix * viewMatrix * vec4(place(), 1.0); }`;
export const treeDepthFrag = /* glsl */ `precision highp float; in vec2 vT; flat in int vCell; uniform sampler2D uLeaves; out vec4 o; void main() { if (texture(uLeaves, vT).a < 0.4 && vCell < 4) discard; o = vec4(1.0); }`;

const ELS = IMPOSTOR.el.length;
/** One quad per tree, every tree in one unchanging draw: picks the two nearest baked views round the trunk and blends them. */
export const impostorVert = `${LIGHT}${SHARE}
in vec2 aQuad; in vec4 iA; in vec4 iB; uniform vec3 uEye; uniform float uOrtho; out vec2 vQ; flat out vec4 vCells; flat out vec4 vTurn; flat out float vShare; out vec3 vSun; out vec4 vHaze;
const float EL[${ELS}] = float[${ELS}](${IMPOSTOR.el.map(f).join(', ')});
void main() {
  int sp = int(iB.x + 0.5); vShare = 1.0 - uOrtho; float dist = 0.0;
  if (uOrtho < 0.5) { dist = away(iA, sp); vShare = gone(dist, uReach.y - 11.0, 11.0); if (vShare <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } } else vShare = 1.0;
  vec4 S = uSpecies[sp]; vec3 c = iA.xyz + vec3(0.0, S.y * 0.5 * iA.w, 0.0), v = normalize(mix(uEye - c, uEye, uOrtho));
  float el = degrees(asin(clamp(v.y, 0.0, 1.0))); int e = 0; for (int i = 1; i < ${ELS}; i++) if (el > (EL[i - 1] + EL[i]) * 0.5) e = i;
  float az = atan(v.z, v.x); vec3 R = normalize(vec3(sin(az), 0.0, -cos(az))), U = cross(v, R);
  float k = mod((az - iB.y) / 6.2831853 * ${f(IMPOSTOR.az)} + ${f(IMPOSTOR.az * 4)}, ${f(IMPOSTOR.az)}), k0 = floor(k); // yaw spins the tree, so subtract it
  vec2 at = vec2(float(sp % ${IMPOSTOR.across}) * ${f(IMPOSTOR.az)}, float(sp / ${IMPOSTOR.across}) * ${f(ELS)} + float(e));
  vCells = vec4(at + vec2(k0, 0.0), at.x + mod(k0 + 1.0, ${f(IMPOSTOR.az)}), smoothstep(0.25, 0.75, k - k0)); vTurn = vec4(cos(iB.y), sin(iB.y), iB.z, 0.0);
  vec3 w = c + (R * aQuad.x + U * aQuad.y) * S.z * iA.w; vQ = aQuad;
  vSun = vec3(0.0);
  if (uOrtho < 0.5) {
    float shMax = uLite > 0.5 ? 180.0 : 300.0;
    if (dist < shMax) vSun = SUN * sunlight(c + (R * aQuad.x + U * aQuad.y) * S.x * 0.7 * iA.w + v * S.x * 0.5 * iA.w + uSun * 2.0, vec3(0.0));
    else vSun = SUN;
  }
  vHaze = uOrtho < 0.5 ? haze(w) : vec4(0.0); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const CELL = `vec2 cell(vec2 c) { return (c + clamp(vec2(vQ.x, -vQ.y) * 0.5 + 0.5, 0.008, 0.992)) / ${f(IMPOSTOR.az * IMPOSTOR.across)}; }`;
export const impostorFrag = `${LIGHT}${GRAIN}
in vec2 vQ; flat in vec4 vCells; flat in vec4 vTurn; flat in float vShare; in vec3 vSun; in vec4 vHaze; out vec4 o; uniform sampler2D uImpostors, uNormals; ${CELL}
void main() {
  float q = grain(); vec2 near = cell(vCells.xy), next = cell(vCells.zy); vec2 best = vCells.w > 0.5 ? next : near;
  vec4 s; vec3 b;
#ifdef LITE
  s = texture(uImpostors, best); b = texture(uNormals, best).rgb;
#else
  if (uLite > 0.5) { s = texture(uImpostors, best); b = texture(uNormals, best).rgb; }
  else { s = mix(texture(uImpostors, near), texture(uImpostors, next), vCells.w); b = mix(texture(uNormals, near).rgb, texture(uNormals, next).rgb, vCells.w); }
#endif
  if (q >= vShare) discard; s.rgb /= max(s.a, 0.02); // stored premultiplied, so mipmaps carry no fringe
  float a = clamp((s.a - 0.4) / max(fwidth(s.a), 0.15) + 0.5, 0.0, 1.0); if (a < 0.3) discard;
  b = b * 2.0 - 1.0; vec3 n = normalize(vec3(vTurn.x * b.x - vTurn.y * b.z, b.y, vTurn.y * b.x + vTurn.x * b.z));
  vec3 alb = lin(s.rgb) * (0.80 + 0.40 * vTurn.z) * mix(vec3(1.0), vec3(1.22, 1.06, 0.80), max(0.0, vTurn.z - 0.65) * 1.6), c = alb * (ambient(n, 0.93) + vSun * max(0.0, dot(n, uSun) * 0.75 + 0.25));
  o = vec4(tone(c * (1.0 - vHaze.a) + vHaze.rgb), a);
}`;
export const impostorDepthFrag = /* glsl */ `precision highp float; in vec2 vQ; flat in vec4 vCells; uniform sampler2D uImpostors; out vec4 o; ${CELL} void main() { if (texture(uImpostors, cell(vCells.xy)).a < 0.45) discard; o = vec4(1.0); }`;
export const depthFrag = /* glsl */ `precision highp float; out vec4 o; void main() { o = vec4(1.0); }`;
export const depthVert = /* glsl */ `in vec4 aPos; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(aPos.xyz, 1.0); }`;

export const skyVert = /* glsl */ `out vec3 vD; void main() { vec4 p = vec4(position.xy, 1.0, 1.0); vec4 v = inverse(projectionMatrix) * p; vD = transpose(mat3(viewMatrix)) * (v.xyz / v.w); gl_Position = p; }`;
export const skyFrag = `${LIGHT}
in vec3 vD; out vec4 o; void main() { vec3 d = normalize(vD), c = skyColor(d); float s = dot(d, uSun); c += vec3(1.0, 0.9, 0.7) * 6.0 * smoothstep(0.99985, 0.99995, s); if (d.y < 0.0) c = mix(c, skyBase(vec3(d.x, 0.03, d.z)) * 0.9, smoothstep(0.0, -0.03, d.y)); o = vec4(tone(c), 1.0); }`;

export const characterVert = /* glsl */ `
in vec4 aCol; out vec3 vW; out vec3 vN; out vec4 vC;
void main() {
  mat4 place = modelMatrix;
  vC = aCol;
#ifdef USE_INSTANCING
  place = modelMatrix * instanceMatrix;
#endif
#ifdef USE_INSTANCING_COLOR
  vC.rgb *= instanceColor;
#endif
  vec4 w = place * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(place) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const characterFrag = `${LIGHT}
in vec3 vW; in vec3 vN; in vec4 vC; out vec4 o;
void main() {
  vec3 n = normalize(vN), V = normalize(cameraPosition - vW), alb = lin(vC.rgb);
  float ao = vC.a, NoV = max(dot(n, V), 1e-4), nl = max(dot(n, uSun), 0.0);
  float sh = nl > 0.0 ? sunlight(vW, n) : 0.0;
  float rough = 0.62;
  vec3 F0 = vec3(0.04);
  vec3 R = reflect(-V, n);
  vec3 kS = envBRDF(F0, rough, NoV);
  vec3 kD = 1.0 - kS;
  vec3 direct = pbrDirect(alb, n, V, uSun, rough, 0.0, SUN * sh);
  // Subtle wrap fill + fabric/backpack sheen + crisp sky Fresnel rim keeps silhouettes legible in deep shade.
  float wrap = max(dot(n, uSun) * 0.5 + 0.5, 0.0) * 0.06 * sh;
  float fres = 1.0 - NoV;
  float sheen = fres * fres * fres * 0.06 * ao;
  vec3 ibl = kD * alb * (ambient(n, ao) + bounced(ao) * 0.65 + SUN * wrap) + kS * envIBL(R, vW, rough, ao);
  vec3 c = direct + ibl + mix(alb * 0.35, SKY, 0.7) * sheen;
  o = vec4(finish(c, vW), 1.0);
}`;

export const blobShadowVert = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const blobShadowFrag = /* glsl */ `
precision highp float;
in vec2 vUv; uniform float uAlpha; out vec4 o;
void main() {
  float r = length(vUv * 2.0 - 1.0);
  float a = smoothstep(1.0, 0.12, r);
  a = a * a * uAlpha;
  if (a < 0.004) discard;
  o = vec4(0.05, 0.06, 0.08, a);
}`;
