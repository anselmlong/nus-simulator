import * as THREE from 'three';
import type { TimeWeatherState, WeatherKind } from '../types';

export type SkyPreset = 'live' | 'golden' | 'noon' | 'storm' | 'night';

const WEATHER_API_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=1.2966&longitude=103.7764&current=temperature_2m,weather_code,cloud_cover,rain&timezone=Asia%2FSingapore';

const RAIN_COUNT = 1200;
const RAIN_BOX_W = 60;
const RAIN_BOX_H = 34;

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunsetColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunGlow;
  uniform float uCloudCover;
  uniform float uRainIntensity;
  uniform float uNightFactor;
  uniform float uTime;

  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * valueNoise(p);
      p = rot * p * 2.04 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float up = clamp(dir.y, 0.0, 1.0);

    // Base equatorial sky dome gradient
    vec3 sky = mix(uHorizonColor, uMidColor, pow(up, 0.45));
    sky = mix(sky, uTopColor, smoothstep(0.18, 0.88, up));

    // Soft ground-bounce color below horizon so horizon never clips dark
    if (dir.y < 0.0) {
      vec3 belowCol = mix(uHorizonColor, uHorizonColor * 0.52, clamp(-dir.y * 4.5, 0.0, 1.0));
      sky = belowCol;
    }

    // Golden-hour / equatorial twilight band near sun azimuth
    vec3 sunDir = normalize(uSunDir);
    float sunCos = max(dot(dir, sunDir), 0.0);
    float horizonMask = exp(-abs(dir.y) * 5.2);
    vec2 dirH = dir.xz;
    vec2 sunH = sunDir.xz;
    float dirHLen = length(dirH);
    float sunHLen = length(sunH);
    float azimDot = (dirHLen > 1e-4 && sunHLen > 1e-4)
      ? max(dot(dirH / dirHLen, sunH / sunHLen), 0.0)
      : 0.0;
    float sunAzimuth = pow(azimDot, 2.2);
    float goldenMask = uSunGlow * horizonMask * (0.45 + 0.55 * sunAzimuth) * (1.0 - uRainIntensity * 0.65);
    sky = mix(sky, uSunsetColor, clamp(goldenMask * 0.82, 0.0, 0.88));

    // Crisp sun disc + atmospheric Mie halo
    float sunVis = (1.0 - uNightFactor) * (1.0 - uCloudCover * 0.55) * (1.0 - uRainIntensity * 0.75);
    float halo = pow(sunCos, 10.0) * 0.34 + pow(sunCos, 64.0) * 0.45;
    float disc = smoothstep(0.9991, 0.99965, dot(dir, sunDir));
    sky += uSunColor * (halo + disc * 1.9) * sunVis * smoothstep(-0.04, 0.05, dir.y);

    // Subtle moon opposite the sun at night
    vec3 moonDir = normalize(vec3(-sunDir.x, max(abs(sunDir.y) * 0.85, 0.32), -sunDir.z));
    float moonDot = dot(dir, moonDir);
    float moonDisc = smoothstep(0.9993, 0.99965, moonDot);
    float moonHalo = pow(max(moonDot, 0.0), 48.0) * 0.16;
    sky += vec3(0.76, 0.85, 1.0) * (moonDisc * 1.1 + moonHalo) * uNightFactor * (1.0 - uCloudCover * 0.7);

    // Twinkling stars at night
    float starMask = smoothstep(0.30, 0.88, uNightFactor) * smoothstep(0.04, 0.32, dir.y);
    if (starMask > 0.005) {
      vec2 starUv = dir.xz / (dir.y + 0.35) * 92.0;
      vec2 cell = floor(starUv);
      vec2 local = fract(starUv) - 0.5;
      float rnd = hash21(cell);
      if (rnd > 0.968) {
        vec2 offset = vec2(hash21(cell + 19.3) - 0.5, hash21(cell + 73.1) - 0.5) * 0.55;
        float d = length(local - offset);
        float twinkle = 0.65 + 0.35 * sin(uTime * (2.2 + rnd * 4.5) + rnd * 40.0);
        float star = smoothstep(0.16, 0.02, d) * twinkle * starMask * (1.0 - uCloudCover * 0.85);
        sky += vec3(0.92, 0.96, 1.0) * star * 1.35;
      }
    }

    // Procedural drifting equatorial clouds
    if (dir.y > 0.01 && uCloudCover > 0.02) {
      vec2 cloudUv = dir.xz / (dir.y + 0.22) * 1.15;
      vec2 wind = vec2(uTime * 0.012, uTime * 0.005);
      float n1 = fbm(cloudUv + wind);
      float n2 = fbm(cloudUv * 2.15 - wind * 1.4 + vec2(4.2, 9.7));
      float density = n1 * 0.72 + n2 * 0.28;

      float threshold = mix(0.74, 0.26, uCloudCover);
      float cloud = smoothstep(threshold, threshold + 0.24, density);
      cloud *= smoothstep(0.01, 0.19, dir.y);

      // Sun-lit cloud edges & soft tropical storm undersides
      float sunLit = 0.45 + 0.55 * pow(sunCos, 2.0);
      vec3 dayCloudHi = mix(vec3(1.0, 0.99, 0.96), uSunsetColor * 1.15, uSunGlow * 0.75);
      vec3 dayCloudLo = mix(vec3(0.74, 0.80, 0.88), vec3(0.42, 0.46, 0.52), uRainIntensity);
      vec3 cloudCol = mix(dayCloudLo, dayCloudHi, clamp(sunLit * (1.0 - uRainIntensity * 0.65), 0.0, 1.0));

      vec3 nightCloud = mix(vec3(0.08, 0.11, 0.18), vec3(0.16, 0.19, 0.27), uCloudCover);
      cloudCol = mix(cloudCol, nightCloud, uNightFactor);

      float cloudAlpha = cloud * mix(0.72, 0.94, uCloudCover);
      sky = mix(sky, cloudCol, clamp(cloudAlpha, 0.0, 0.94));
    }

    gl_FragColor = vec4(sky, 1.0);
  }
`;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function getSingaporeHour(): number {
  const sgtSeconds = (Date.now() / 1000 + 8 * 3600) % 86400;
  return (sgtSeconds < 0 ? sgtSeconds + 86400 : sgtSeconds) / 3600;
}

function weatherMeta(kind: WeatherKind): {
  label: string;
  cloud: number;
  rain: number;
  defaultTemp: number;
} {
  switch (kind) {
    case 'clear':
      return { label: 'Clear Sky', cloud: 0.14, rain: 0, defaultTemp: 31 };
    case 'partly_cloudy':
      return { label: 'Partly Cloudy', cloud: 0.36, rain: 0, defaultTemp: 30 };
    case 'overcast':
      return { label: 'Overcast', cloud: 0.78, rain: 0, defaultTemp: 28 };
    case 'drizzle':
      return { label: 'Light Drizzle', cloud: 0.76, rain: 0.32, defaultTemp: 27 };
    case 'rain':
      return { label: 'Tropical Shower', cloud: 0.86, rain: 0.68, defaultTemp: 26 };
    case 'storm':
      return { label: 'Thunderstorm', cloud: 0.95, rain: 0.96, defaultTemp: 25 };
  }
}

function mapWmoWeather(code: number, cloudPct: number, rainMm: number): WeatherKind {
  if (code >= 95) return 'storm';
  if (code >= 80 || (code >= 63 && code <= 67) || rainMm >= 2.0) return 'rain';
  if ((code >= 51 && code <= 62) || rainMm >= 0.15) return 'drizzle';
  if (code === 3 || cloudPct >= 75) return 'overcast';
  if (code === 1 || code === 2 || cloudPct >= 28) return 'partly_cloudy';
  return 'clear';
}

export class SkyWeatherSystem {
  readonly state: TimeWeatherState;
  readonly sunLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  readonly ambientLight: THREE.AmbientLight;
  readonly fog: THREE.FogExp2;
  readonly skyDome: THREE.Mesh;

  private readonly scene: THREE.Scene;
  private readonly skyUniforms: {
    uTopColor: { value: THREE.Color };
    uMidColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uSunsetColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uSunGlow: { value: number };
    uCloudCover: { value: number };
    uRainIntensity: { value: number };
    uNightFactor: { value: number };
    uTime: { value: number };
  };

  private targetCloudCover = 0.35;
  private targetRainIntensity = 0;
  private elapsed = 0;
  private lastLiveWeather: {
    weather: WeatherKind;
    weatherLabel: string;
    tempC: number;
    cloudCover: number;
    rainIntensity: number;
  } | null = null;

  // Tropical rain line system
  private readonly rainLines: THREE.LineSegments;
  private readonly rainMat: THREE.LineBasicMaterial;
  private readonly rainPositions: Float32Array;
  private readonly rainOffsets: Float32Array; // [rx, ry, rz, speed]
  private readonly rainCenter = new THREE.Vector3();
  private rainInitialized = false;

  // Reusable color scratchpad to avoid per-frame allocations
  private readonly cDayTop = new THREE.Color('#2774cf');
  private readonly cDayMid = new THREE.Color('#6db4ee');
  private readonly cDayHor = new THREE.Color('#cde5f6');
  private readonly cGoldTop = new THREE.Color('#2c4b86');
  private readonly cGoldMid = new THREE.Color('#d27d58');
  private readonly cGoldHor = new THREE.Color('#f7b576');
  private readonly cNightTop = new THREE.Color('#070d1f');
  private readonly cNightMid = new THREE.Color('#101d3a');
  private readonly cNightHor = new THREE.Color('#1a2b4a');
  private readonly cStormTop = new THREE.Color('#343f4c');
  private readonly cStormMid = new THREE.Color('#536170');
  private readonly cStormHor = new THREE.Color('#778593');

  private readonly cSunDay = new THREE.Color('#fff7e4');
  private readonly cSunGold = new THREE.Color('#ff9d4a');
  private readonly cMoon = new THREE.Color('#88a8df');
  private readonly cGroundDay = new THREE.Color('#5b7c46');
  private readonly cGroundNight = new THREE.Color('#172230');
  private readonly cTmp = new THREE.Color();

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    this.state = {
      hour: 15.5,
      liveMode: false,
      weather: 'partly_cloudy',
      weatherLabel: 'Partly Cloudy',
      tempC: 30,
      rainIntensity: 0,
      cloudCover: 0.35,
      sunDir: new THREE.Vector3(0.45, 0.82, -0.35).normalize(),
      sunElevation: Math.PI * 0.34,
      nightFactor: 0,
    };

    // Crisp sun directional light with 2048x2048 shadow map following the player
    this.sunLight = new THREE.DirectionalLight(0xfff5e0, 2.35);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.left = -130;
    this.sunLight.shadow.camera.right = 130;
    this.sunLight.shadow.camera.top = 130;
    this.sunLight.shadow.camera.bottom = -130;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 520;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.04;
    this.sunLight.position.set(120, 210, -80);
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // Warm tropical sky/foliage hemisphere bounce + gentle ambient fill
    this.hemiLight = new THREE.HemisphereLight(0x8bc6ff, 0x5b7c46, 0.85);
    scene.add(this.hemiLight);

    this.ambientLight = new THREE.AmbientLight(0xdce8f8, 0.32);
    scene.add(this.ambientLight);

    // Dynamic atmospheric fog
    this.fog = new THREE.FogExp2(0xcde5f6, 0.00042);
    scene.fog = this.fog;

    // Procedural WebGL2 equatorial sky dome
    this.skyUniforms = {
      uTopColor: { value: this.cDayTop.clone() },
      uMidColor: { value: this.cDayMid.clone() },
      uHorizonColor: { value: this.cDayHor.clone() },
      uSunsetColor: { value: new THREE.Color('#ff8e47') },
      uSunDir: { value: this.state.sunDir.clone() },
      uSunColor: { value: this.cSunDay.clone() },
      uSunGlow: { value: 0 },
      uCloudCover: { value: this.state.cloudCover },
      uRainIntensity: { value: this.state.rainIntensity },
      uNightFactor: { value: 0 },
      uTime: { value: 0 },
    };

    const skyGeo = new THREE.SphereGeometry(3200, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.skyDome.name = 'nus-sky-dome';
    this.skyDome.frustumCulled = false;
    this.skyDome.renderOrder = -100;
    scene.add(this.skyDome);

    // GPU-friendly tropical rain streaks
    this.rainPositions = new Float32Array(RAIN_COUNT * 2 * 3);
    this.rainOffsets = new Float32Array(RAIN_COUNT * 4);
    for (let i = 0; i < RAIN_COUNT; i++) {
      this.rainOffsets[i * 4 + 0] = (Math.random() - 0.5) * RAIN_BOX_W;
      this.rainOffsets[i * 4 + 1] = Math.random() * RAIN_BOX_H;
      this.rainOffsets[i * 4 + 2] = (Math.random() - 0.5) * RAIN_BOX_W;
      this.rainOffsets[i * 4 + 3] = 24 + Math.random() * 11;
    }

    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.rainPositions, 3)
    );
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xd8eaf8,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.name = 'nus-tropical-rain';
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    scene.add(this.rainLines);

    this.applyAtmosphere(new THREE.Vector3());
  }

  async fetchLiveWeather(): Promise<void> {
    try {
      const resp = await fetch(WEATHER_API_URL);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const cur = data?.current;
      if (!cur) throw new Error('Missing current weather payload');

      const tempC =
        typeof cur.temperature_2m === 'number' ? Math.round(cur.temperature_2m) : 30;
      const code = typeof cur.weather_code === 'number' ? cur.weather_code : 2;
      const cloudPct = typeof cur.cloud_cover === 'number' ? cur.cloud_cover : 35;
      const rainMm = typeof cur.rain === 'number' ? cur.rain : 0;

      const weather = mapWmoWeather(code, cloudPct, rainMm);
      const meta = weatherMeta(weather);
      const cloudCover = clamp(cloudPct / 100, meta.cloud * 0.7, 1);
      const rainIntensity =
        rainMm > 0 ? clamp(0.25 + rainMm * 0.18, meta.rain * 0.8, 1) : meta.rain;

      this.lastLiveWeather = {
        weather,
        weatherLabel: meta.label,
        tempC,
        cloudCover,
        rainIntensity,
      };
    } catch {
      // Graceful offline fallback: classic warm partly-cloudy 30°C Singapore day
      this.lastLiveWeather = {
        weather: 'partly_cloudy',
        weatherLabel: 'Partly Cloudy',
        tempC: 30,
        cloudCover: 0.35,
        rainIntensity: 0,
      };
    }

    if (this.state.liveMode && this.lastLiveWeather) {
      this.state.weather = this.lastLiveWeather.weather;
      this.state.weatherLabel = this.lastLiveWeather.weatherLabel;
      this.state.tempC = this.lastLiveWeather.tempC;
      this.targetCloudCover = this.lastLiveWeather.cloudCover;
      this.targetRainIntensity = this.lastLiveWeather.rainIntensity;
    }
  }

  setPreset(preset: SkyPreset): void {
    switch (preset) {
      case 'live':
        this.state.liveMode = true;
        this.state.hour = getSingaporeHour();
        if (this.lastLiveWeather) {
          this.state.weather = this.lastLiveWeather.weather;
          this.state.weatherLabel = this.lastLiveWeather.weatherLabel;
          this.state.tempC = this.lastLiveWeather.tempC;
          this.targetCloudCover = this.lastLiveWeather.cloudCover;
          this.targetRainIntensity = this.lastLiveWeather.rainIntensity;
        } else {
          void this.fetchLiveWeather();
        }
        break;
      case 'golden':
        this.state.liveMode = false;
        this.state.hour = 17.35;
        this.setWeather('partly_cloudy');
        this.state.tempC = 29;
        this.targetCloudCover = 0.34;
        break;
      case 'noon':
        this.state.liveMode = false;
        this.state.hour = 11.6;
        this.setWeather('partly_cloudy');
        this.state.tempC = 31;
        this.targetCloudCover = 0.26;
        break;
      case 'storm':
        this.state.liveMode = false;
        this.state.hour = 15.2;
        this.setWeather('storm');
        this.state.tempC = 25;
        break;
      case 'night':
        this.state.liveMode = false;
        this.state.hour = 21.25;
        this.setWeather('clear');
        this.state.tempC = 27;
        this.targetCloudCover = 0.16;
        break;
    }
  }

  setHour(hour: number): void {
    this.state.liveMode = false;
    const wrapped = ((hour % 24) + 24) % 24;
    this.state.hour = wrapped;
  }

  setWeather(kind: WeatherKind): void {
    const meta = weatherMeta(kind);
    this.state.weather = kind;
    this.state.weatherLabel = meta.label;
    this.targetCloudCover = meta.cloud;
    this.targetRainIntensity = meta.rain;
    if (!this.state.liveMode) {
      this.state.tempC = meta.defaultTemp;
    }
  }

  update(dt: number, focusPos: THREE.Vector3): void {
    const clampedDt = Math.min(dt, 0.1);
    this.elapsed += clampedDt;

    if (this.state.liveMode) {
      this.state.hour = getSingaporeHour();
    }

    // Smoothly transition weather values
    const lerpT = 1 - Math.exp(-clampedDt * 2.4);
    this.state.cloudCover += (this.targetCloudCover - this.state.cloudCover) * lerpT;
    this.state.rainIntensity += (this.targetRainIntensity - this.state.rainIntensity) * lerpT;

    this.applyAtmosphere(focusPos);
    this.updateRain(clampedDt, focusPos);
  }

  private applyAtmosphere(focusPos: THREE.Vector3): void {
    // Equatorial Singapore sun arc (sunrise ~07:05 SGT east, solar noon ~13:05, sunset ~19:05 west)
    const sunAngle = ((this.state.hour - 7.08) / 12.0) * Math.PI;
    const sinElev = Math.sin(sunAngle);
    const cosAzim = Math.cos(sunAngle);

    // Keep slight north-south tilt so shadows remain sculpted even near midday
    const elev = Math.asin(clamp(sinElev * 0.94, -1, 1));
    const horiz = Math.cos(elev);
    const sx = cosAzim * horiz * 0.94;
    const sy = Math.sin(elev);
    const sz = -0.34 * horiz - 0.18 * Math.max(sinElev, 0);
    this.state.sunDir.set(sx, sy, sz).normalize();
    this.state.sunElevation = elev;

    // Night factor: 0 full day, 1 full night
    const night = 1 - smoothstep(-0.14, 0.18, sinElev);
    this.state.nightFactor = night;

    // Golden-hour glow peaks around sunrise & sunset
    const golden =
      Math.exp(-Math.pow((sinElev - 0.08) / 0.22, 2)) * (1 - night * 0.72);

    const rain = this.state.rainIntensity;
    const cloud = this.state.cloudCover;
    const overcastMix = clamp(cloud * 0.45 + rain * 0.75, 0, 0.92);

    // Sky gradient palette
    const top = this.skyUniforms.uTopColor.value;
    const mid = this.skyUniforms.uMidColor.value;
    const hor = this.skyUniforms.uHorizonColor.value;

    top.copy(this.cDayTop).lerp(this.cGoldTop, golden * 0.85);
    mid.copy(this.cDayMid).lerp(this.cGoldMid, golden * 0.9);
    hor.copy(this.cDayHor).lerp(this.cGoldHor, golden * 0.95);

    top.lerp(this.cStormTop, overcastMix * (1 - night * 0.8));
    mid.lerp(this.cStormMid, overcastMix * (1 - night * 0.8));
    hor.lerp(this.cStormHor, overcastMix * (1 - night * 0.8));

    top.lerp(this.cNightTop, night);
    mid.lerp(this.cNightMid, night);
    hor.lerp(this.cNightHor, night);

    this.skyUniforms.uSunDir.value.copy(this.state.sunDir);
    this.skyUniforms.uSunColor.value
      .copy(this.cSunDay)
      .lerp(this.cSunGold, golden * 0.95);
    this.skyUniforms.uSunGlow.value = golden;
    this.skyUniforms.uCloudCover.value = cloud;
    this.skyUniforms.uRainIntensity.value = rain;
    this.skyUniforms.uNightFactor.value = night;
    this.skyUniforms.uTime.value = this.elapsed;

    // Keep sky dome centered on camera/player focus
    this.skyDome.position.copy(focusPos);

    // Dynamic fog matched smoothly to horizon & rain haze
    this.fog.color.copy(hor);
    const baseFog = 0.00034 + night * 0.00024 + cloud * 0.00018 + rain * 0.00115;
    this.fog.density = baseFog;
    this.scene.background = hor;

    // Directional sun (or soft moonlight at night)
    const daySunIntensity =
      smoothstep(-0.04, 0.22, sinElev) *
      (2.75 - overcastMix * 1.25) *
      (1 - golden * 0.08);
    const moonIntensity = night * (0.55 - rain * 0.2);

    if (night > 0.62) {
      this.sunLight.color.copy(this.cMoon);
      this.sunLight.intensity = moonIntensity;
    } else {
      this.sunLight.color
        .copy(this.cSunDay)
        .lerp(this.cSunGold, golden * 0.82);
      this.sunLight.intensity = Math.max(daySunIntensity, moonIntensity);
    }

    // Snap shadow frustum to texel grid around focusPos to eliminate shadow shimmer
    const lx = night > 0.62 ? 0.35 : this.state.sunDir.x;
    const ly = night > 0.62 ? 0.78 : Math.max(this.state.sunDir.y, 0.22);
    const lz = night > 0.62 ? 0.52 : this.state.sunDir.z;

    const snap = 2.0;
    const fx = Math.round(focusPos.x / snap) * snap;
    const fy = Math.round(focusPos.y / snap) * snap;
    const fz = Math.round(focusPos.z / snap) * snap;
    const sunDist = 230;

    this.sunLight.target.position.set(fx, fy, fz);
    this.sunLight.position.set(fx + lx * sunDist, fy + ly * sunDist, fz + lz * sunDist);
    this.sunLight.target.updateMatrixWorld();

    // Hemisphere & ambient lighting
    this.hemiLight.color.copy(mid).lerp(hor, 0.35);
    this.hemiLight.groundColor.copy(this.cGroundDay).lerp(this.cGroundNight, night);
    this.hemiLight.intensity =
      (0.88 - overcastMix * 0.12) * (1 - night) + 0.32 * night;

    this.ambientLight.color.copy(hor);
    this.ambientLight.intensity = 0.28 * (1 - night) + 0.22 * night;
  }

  private updateRain(dt: number, focusPos: THREE.Vector3): void {
    const intensity = this.state.rainIntensity;
    if (intensity <= 0.05) {
      this.rainLines.visible = false;
      this.rainMat.opacity = 0;
      return;
    }

    this.rainLines.visible = true;
    const visibleFrac = clamp((intensity - 0.05) / 0.95, 0, 1);
    this.rainMat.opacity = clamp(0.16 + visibleFrac * 0.42, 0, 0.62);
    this.rainMat.color
      .setRGB(0.84, 0.91, 0.98)
      .lerp(this.cNightMid, this.state.nightFactor * 0.45);

    if (!this.rainInitialized) {
      this.rainCenter.copy(focusPos);
      this.rainInitialized = true;
    }

    const dxCenter = focusPos.x - this.rainCenter.x;
    const dyCenter = focusPos.y - this.rainCenter.y;
    const dzCenter = focusPos.z - this.rainCenter.z;
    this.rainCenter.copy(focusPos);

    const halfW = RAIN_BOX_W * 0.5;
    const windX = 3.2 + intensity * 4.5;
    const windZ = 1.4 + intensity * 2.0;
    const streakScale = 0.036 + intensity * 0.022;
    const activeCount = Math.floor(RAIN_COUNT * (0.25 + 0.75 * visibleFrac));

    const pos = this.rainPositions;
    const off = this.rainOffsets;

    for (let i = 0; i < RAIN_COUNT; i++) {
      const oi = i * 4;
      const pi = i * 6;
      if (i >= activeCount) {
        pos[pi] = pos[pi + 3] = 0;
        pos[pi + 1] = pos[pi + 4] = -9999;
        pos[pi + 2] = pos[pi + 5] = 0;
        continue;
      }

      const speed = off[oi + 3] * (0.85 + intensity * 0.35);
      let rx = off[oi + 0] - dxCenter + windX * dt;
      let ry = off[oi + 1] - dyCenter - speed * dt;
      let rz = off[oi + 2] - dzCenter + windZ * dt;

      // Wrap seamlessly inside 60m box around focusPos
      if (rx < -halfW) rx += RAIN_BOX_W;
      else if (rx > halfW) rx -= RAIN_BOX_W;
      if (rz < -halfW) rz += RAIN_BOX_W;
      else if (rz > halfW) rz -= RAIN_BOX_W;
      if (ry < -4) ry += RAIN_BOX_H;
      else if (ry > RAIN_BOX_H - 4) ry -= RAIN_BOX_H;

      off[oi + 0] = rx;
      off[oi + 1] = ry;
      off[oi + 2] = rz;

      const wx = focusPos.x + rx;
      const wy = focusPos.y + ry;
      const wz = focusPos.z + rz;

      pos[pi + 0] = wx;
      pos[pi + 1] = wy;
      pos[pi + 2] = wz;
      pos[pi + 3] = wx - windX * streakScale;
      pos[pi + 4] = wy + speed * streakScale;
      pos[pi + 5] = wz - windZ * streakScale;
    }

    const posAttr = this.rainLines.geometry.getAttribute('position') as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
  }
}
