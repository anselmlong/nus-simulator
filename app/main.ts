import './ui.css';
import './people.css';
import * as THREE from 'three';
import type { AreaEntry, Manifest } from '../shared/format.ts';
import { ArcadeLoop } from './arcade.ts';
import { sfx } from './audio.ts';
import { playBikeBell } from './bike.ts';
import { BusDriver } from './bus-driver.ts';
import { CampusBuses, type NearbyBus } from './buses.ts';
import { CatMap, Tracker } from './cat-map.ts';
import { CampusCats, CAT_SPECS, type NearbyCat } from './cats.ts';
import { Character, type CharacterMotion } from './character.ts';
import { ChatUI } from './chat.ts';
import { Controls, EYE, type CamMode, type Mode } from './controls.ts';
import { DialogueDirector } from './dialogue.ts';
import { Forest } from './forest.ts';
import { Loader } from './loader.ts';
import * as M from './materials.ts';
import { Minimap } from './minimap.ts';
import { CampusMissions } from './missions.ts';
import { Multiplayer, type LocalPose } from './multiplayer.ts';
import { People } from './npcs.ts';
import { GameOnboarding, type StartMode } from './onboarding.ts';
import { CampusSandbox } from './sandbox.ts';
import { CampusSecurity } from './security.ts';
import { readInitialSettings, RenderSettingsUI, type RenderSettings } from './settings.ts';
import { Shadows } from './shadows.ts';
import { Tiles } from './tiles.ts';
import { Toys } from './toys.ts';
import { keyLabel, UI } from './ui.ts';
import { readUrl, writeUrl } from './url.ts';
import { Walk, type CoarseGround } from './walk.ts';
import { Weapons } from './weapons.ts';
import { WorldInteract } from './world-interact.ts';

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
  pixelRatio: number;
  renders: number;
}

interface AppState {
  area: string;
  mode: Mode;
  camMode: CamMode;
  biking: boolean;
  riding: boolean;
  pos: [number, number, number];
  camPos: [number, number, number];
  feet: number;
  grounded: boolean;
  ground: number | null;
  floor: number | null;
  yaw: number;
  pitch: number;
  loaded: boolean;
  renders: number;
}

declare global {
  interface Window {
    __nus: {
      ready: boolean;
      settled(): boolean;
      setCamera(p: [number, number, number], l: [number, number, number]): void;
      stats(): Stats;
      areas: AreaEntry[];
      state(): AppState;
      walk?: Walk;
      controls?: Controls;
      cats?: CampusCats;
      buses?: CampusBuses;
      mp?: Multiplayer;
      chat?: ChatUI;
      toys?: Toys;
      people?: People;
      catMap?: CatMap;
      minimap?: Minimap;
      dialogue?: DialogueDirector;
      weapons?: Weapons;
      security?: CampusSecurity;
      missions?: CampusMissions;
      settings?: RenderSettingsUI;
      onboarding?: GameOnboarding;
      arcade?: ArcadeLoop;
      sandbox?: CampusSandbox;
      worldInteract?: WorldInteract;
    };
  }
}

const BASE = `${import.meta.env.BASE_URL}campus/`,
  canvas = document.querySelector('canvas')!,
  phone = matchMedia('(pointer: coarse)').matches;

const emptyStats = (): Stats => ({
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
  pixelRatio: 1,
  renders: 0,
});

window.__nus = {
  ready: false,
  settled: () => false,
  setCamera: () => {},
  stats: emptyStats,
  areas: [],
  state: () => ({
    area: '',
    mode: 'walk',
    camMode: 'third',
    biking: false,
    riding: false,
    pos: [0, 0, 0],
    camPos: [0, 0, 0],
    feet: 0,
    grounded: true,
    ground: null,
    floor: null,
    yaw: 0,
    pitch: 0,
    loaded: false,
    renders: 0,
  }),
};

function supportsDeflateRaw(): boolean {
  try {
    if (typeof DecompressionStream === 'undefined') return false;
    new DecompressionStream('deflate-raw');
    return true;
  } catch {
    return false;
  }
}

function decodeCoarseGround(g?: Manifest['ground']): CoarseGround | undefined {
  if (!g?.data || !g.size) return undefined;
  const raw = atob(g.data),
    bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return { size: g.size, heights: new Int16Array(bytes.buffer) };
}

function fallbackNoise(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

const ui = new UI(phone);

async function boot() {
  ui.setStatus('Loading campus');

  if (!supportsDeflateRaw()) {
    ui.setStatus('This browser is too old to load the campus. Update to iOS 16.4 or a newer browser.', {
      blocking: true,
    });
    return;
  }

  const initialSettings = readInitialSettings(phone);
  const useAA = initialSettings.preset !== 'low';

  let gl: THREE.WebGLRenderer;
  try {
    const ctx = canvas.getContext('webgl2', { antialias: useAA, powerPreference: 'high-performance', stencil: false });
    if (!ctx) throw new Error('WebGL2 unavailable');
    gl = new THREE.WebGLRenderer({ canvas, context: ctx, antialias: useAA, powerPreference: 'high-performance', stencil: false });
  } catch (err) {
    console.error(err);
    ui.setStatus('WebGL2 is needed to view the campus. Try a newer browser or turn on hardware acceleration.', {
      blocking: true,
    });
    return;
  }

  let manifest: Manifest;
  try {
    const res = await fetch(`${BASE}manifest.json`, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`manifest.json: ${res.status}`);
    manifest = (await res.json()) as Manifest;
  } catch (err) {
    console.error(err);
    gl.dispose();
    ui.setStatus('Could not load the campus.', { blocking: true, retry: () => void boot() });
    return;
  }

  const rawCtx = gl.getContext(),
    dbg = rawCtx.getExtension('WEBGL_debug_renderer_info'),
    glRenderer = String(rawCtx.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : rawCtx.RENDERER) ?? ''),
    softGpu = /swiftshader|llvmpipe|software/i.test(glRenderer);

  const pomValue = (mode: RenderSettings['pom']) => (mode === 'hyper' ? 1 : mode === 'medium' ? 0.6 : 0);
  if (phone || initialSettings.preset === 'low') M.useLite();
  M.setLite(phone || initialSettings.preset !== 'high');
  M.setPom(pomValue(initialSettings.pom));
  gl.info.autoReset = false;
  gl.shadowMap.enabled = false;
  gl.autoClear = false;

  const loader = new Loader(),
    tl = new THREE.TextureLoader(),
    scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(57, 1, 0.25, initialSettings.drawDistance),
    sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), M.sky);
  sky.frustumCulled = false;
  sky.renderOrder = 10;

  let tiles = new Tiles(manifest, loader, BASE),
    shadows = new Shadows(initialSettings.shadows),
    forest: Forest | null = null,
    forestReady = false,
    textures: THREE.Texture[] = [],
    noiseFallback = fallbackNoise(),
    renderSettings: RenderSettings = initialSettings;
  shadows.prime(gl);

  const applyTileTreeQuality = () => {
    tiles.detail = renderSettings.tileDetail;
    tiles.budgetMB = renderSettings.budgetMB;
    if (forest) forest.detail = renderSettings.treeDetail;
  };
  applyTileTreeQuality();
  M.shared.uNoise.value = M.shared.uDetail.value = noiseFallback;
  scene.add(tiles.scene, sky);

  const walk = new Walk(tiles, decodeCoarseGround(manifest.ground)),
    ctl = new Controls(canvas, walk),
    character = new Character(),
    cats = new CampusCats(scene, walk),
    buses = new CampusBuses(walk),
    chat = new ChatUI({ phone }),
    actionBtn = document.querySelector<HTMLButtonElement>('#action-btn')!,
    toastEl = document.querySelector<HTMLDivElement>('#toast')!,
    areas = manifest.areas ?? [];
  scene.add(character.group, buses.group);
  window.__nus.areas = areas;

  ctl.onTeleport = () => {
    character.snap(ctl.pos.x, ctl.feet, ctl.pos.z, ctl.groundY, ctl.yaw);
  };

  let activeArea = areas.find((a) => a.id === 'utown')?.id ?? areas[0]?.id ?? '',
    captureMode = false,
    nearbyCat: NearbyCat | null = null,
    nearbyBus: NearbyBus | null = null,
    toastTimer = 0,
    toastHideTimer = 0,
    actionKey = '';

  const showToast = (msg: string, ms = 3200) => {
    if (captureMode) return;
    if (toastTimer) window.clearTimeout(toastTimer);
    if (toastHideTimer) window.clearTimeout(toastHideTimer);
    toastEl.textContent = msg;
    toys.sound.toast();
    toastEl.hidden = false;
    toastEl.classList.remove('gone');
    toastTimer = window.setTimeout(() => {
      toastEl.classList.add('gone');
      toastHideTimer = window.setTimeout(() => {
        toastEl.hidden = true;
      }, 280);
    }, ms);
  };

  const toys = new Toys({ scene, cam, walk, ctl, cats, character, areas, phone, toast: showToast, wake: () => ctl.onActivity?.() });

  const arcade = new ArcadeLoop({
    phone,
    onGrantCredits: (amount, reason) => {
      missions.addCredits(amount);
      if (amount >= 40) showToast(`+$${amount} · ${reason}`, 2200);
    },
    onComboSfx: (mult) => sfx.playCombo(mult),
    onRankUpSfx: () => sfx.playRankUp(),
    onChallengeSfx: () => sfx.playMissionPassed(),
  });
  toys.onStunt = (tier, air) => {
    const pts = tier === 'legendary' ? 260 : tier === 'sick' ? 170 : 100;
    arcade.record('stunt', `${tier.toUpperCase()} STUNT (${air.toFixed(1)}s)`, pts);
    onboarding.completeTask('stunt');
  };

  let onboardingRef: GameOnboarding | null = null;
  let securityRef: CampusSecurity | null = null;
  const syncInputLock = () => {
    const blocked =
      chat.isFocused() ||
      catMap.isOpen ||
      (onboardingRef?.isOpen ?? false) ||
      (securityRef?.busted ?? false);
    ctl.paused = blocked;
    weapons.setInputBlocked(blocked);
    if (blocked) {
      weapons.setFireHeld(false);
      ctl.clearInput();
      if (document.pointerLockElement === canvas) {
        try {
          document.exitPointerLock?.();
        } catch {
          // ignore
        }
      }
    }
  };

  const mp = new Multiplayer(scene, {
    getGroundY: (x, z, y) => walk.surfaceBelow(x, z, y + 0.35) ?? walk.approxGround(x, z),
    drawBus: (x, y, z, yaw) => buses.showDriverBus(x, y, z, yaw),
    onChat: (m) => chat.pushMessage(m),
    onOnlineChange: (n, ok) => {
      chat.setOnlineCount(n, ok);
      onboardingRef?.setOnlineCount(n, ok);
    },
    onError: (msg) => chat.showError(msg),
    onRemoteFx: (fx) => {
      if (!captureMode) weapons.showRemoteFx(fx.kind, fx.x, fx.y, fx.z, fx.dx, fx.dy, fx.dz);
    },
    onActivity: () => {
      if (captureMode) return;
      dirty = true;
      wake();
    },
  });
  character.setPalette(mp.localPalette);
  chat.setName(mp.localName);
  chat.onSend = (t) => mp.sendChat(t);
  chat.onNameChange = (n) => {
    const res = mp.trySetName(n);
    if (!res.ok) {
      const reason = res.reason || 'That display name is not allowed.';
      chat.showError(reason);
      showToast(reason, 2600);
      return res;
    }
    chat.setName(res.name);
    showToast(`Name set to ${res.name}`, 2200);
    return res;
  };
  chat.onFocusChange = () => {
    syncInputLock();
  };

  const people = new People(scene, walk, () => cats.met, (id) => CAT_SPECS.find((c) => c.id === id), phone ? 7 : 12),
    tracker = new Tracker(),
    dialogue = new DialogueDirector(phone),
    catDots = CAT_SPECS.map((c) => ({ x: c.x, z: c.z, met: false })),
    catMap = new CatMap(
      {
        areas,
        met: () => cats.met,
        people,
        me: () => ({ x: ctl.pos.x, z: ctl.pos.z, yaw: ctl.yaw }),
        onOpen: () => {
          syncInputLock();
        },
        onGo: (cat, [x, z, y]) => {
          exitBus(true);
          setBiking(false, true);
          ctl.setPose({ x, y: y + EYE, z }, Math.atan2(cat.x - x, z - cat.z), -0.2, 'walk');
        },
        onTeleport: (x, z) => {
          exitBus(true);
          setBiking(false, true);
          const y = walk.surfaceBelow(x, z, 260) ?? walk.approxGround(x, z) ?? 20;
          ctl.setPose({ x, y: y + EYE, z }, ctl.yaw, -0.18, 'walk');
          showToast('Teleported', 1800);
          frames = 0;
          dirty = true;
          syncAddress();
          wake();
        },
      },
      tracker,
    ),
    minimap = new Minimap(
      {
        me: () => ({ x: ctl.pos.x, z: ctl.pos.z, yaw: ctl.yaw }),
        buses: () => buses.getSnapshots(),
        cats: () => {
          const met = cats.met;
          for (let i = 0; i < CAT_SPECS.length; i++) catDots[i].met = met.has(CAT_SPECS[i].id);
          return catDots;
        },
        people: () => people.getPositions(),
        security: () => security.getPositions(),
        missions: () => missions.getBeacons(),
        onOpenFullMap: () => {
          if (!captureMode) catMap.toggle(true);
        },
      },
      phone,
    ),
    fpRight = new THREE.Vector3(),
    fpUp = new THREE.Vector3(0, 1, 0);
  const weapons: Weapons = new Weapons({
      scene,
      cam,
      walk,
      phone,
      getAimOrigin: () => ctl.camPos,
      getAimDir: () => ctl.camDir,
      getMuzzlePos: (out) => {
        if (!captureMode && !buses.isRiding && ctl.showCharacter) {
          return character.getMuzzleWorldPos(out);
        }
        fpRight.crossVectors(ctl.camDir, fpUp);
        if (fpRight.lengthSq() > 1e-6) fpRight.normalize();
        else fpRight.set(1, 0, 0);
        return out
          .copy(ctl.camPos)
          .addScaledVector(ctl.camDir, 0.55)
          .addScaledVector(fpRight, 0.2)
          .addScaledVector(fpUp, -0.16);
      },
      getPlayerPos: () => ctl.pos,
      canUse: () =>
        !captureMode &&
        ctl.mode === 'walk' &&
        !buses.isRiding &&
        !driver.active &&
        !chat.isFocused() &&
        !catMap.isOpen &&
        !(onboardingRef?.isOpen ?? false) &&
        !ctl.swimming,
      onWeaponChange: (w) => {
        if (w !== 'none' && ctl.biking) setBiking(false, true);
        character.setWeapon(w);
        ctl.setArmed(w !== 'none');
        dirty = true;
        wake();
      },
      onFormChange: (f) => {
        if (f !== 'student' && ctl.biking) setBiking(false, true);
        character.setForm(f);
        ctl.setForm(f);
        sfx.playMorph(f);
        dialogue.trigger(f === 'cat' ? 'morph_cat' : f === 'chicken' ? 'morph_chicken' : 'morph_student', { form: f });
        if (f !== 'student') onboarding.completeTask('morph');
        dirty = true;
        wake();
      },
      onRecoil: () => {
        character.triggerRecoil();
        dirty = true;
        wake();
      },
      onImpulse: (vx, vy, vz) => ctl.applyImpulse(vx, vy, vz),
      onShake: (amount) => ctl.addCameraShake(amount),
      onFireSfx: (kind) => sfx.playGunshot(kind),
      onExplodeSfx: (dist) => sfx.playExplosion(dist),
      onHitSfx: () => sfx.playHitmarker(),
      onHitNpc: (names, kind) => {
        dialogue.trigger('hit_npc', { name: names[0] });
        dialogue.addHeat(kind === 'rpg' ? 1.35 : 0.45, names[0]);
        arcade.record(kind === 'rpg' ? 'rpg_hit' : 'smg_hit', kind === 'rpg' ? 'RPG BLAST' : 'SMG TAG', kind === 'rpg' ? 160 : 55);
      },
      onExplosion: (x, _y, z, rocketJump) => {
        minimap.ping(x, z, '#ef4444');
        dialogue.addHeat(1.1);
        dialogue.trigger(rocketJump ? 'rocket_jump' : 'explosion');
        if (rocketJump) {
          arcade.record('rocket_jump', 'ROCKET JUMP', 150);
          onboarding.completeTask('stunt');
        }
      },
      onFireEvent: (kind) => {
        dialogue.trigger(kind === 'rpg' ? 'fire_rpg' : 'fire_smg');
        dialogue.addHeat(kind === 'rpg' ? 0.65 : 0.16);
        onboarding.completeTask('weapon');
      },
      blastNpcs: (x, y, z, radius, power) => people.blast(x, y, z, radius, power),
      blastSecurity: (x, y, z, radius, power) => {
        const res = security.blast(x, y, z, radius, power);
        if (res.hitCount > 0) arcade.record('security_blast', 'SECURITY SCATTER', 180, res.hitCount);
        return res;
      },
      onWorldImpact: (x, y, z, radius, power) => worldInteract.onImpact(x, y, z, radius, power),
      onLocalFx: (kind, x, y, z, dx, dy, dz) => mp.sendFx(kind, x, y, z, dx, dy, dz),
      scareChickens: () => toys.startle(),
      getBusPoses: () => buses.getSnapshots(),
      wake: () => {
        dirty = true;
        wake();
      },
    });
  ctl.onFireStart = () => weapons.setFireHeld(true);
  ctl.onFireEnd = () => weapons.setFireHeld(false);
  ctl.onFlap = () => sfx.playWingFlap();
  const syncCombatHud = () => {
    const hideCombat = captureMode || ctl.mode !== 'walk' || buses.isRiding;
    weapons.setHidden(hideCombat);
    if (hideCombat) weapons.setFireHeld(false);
  };
  const security: CampusSecurity = new CampusSecurity({
    scene,
    walk,
    phone,
    getPlayerPos: () => ctl.pos,
    getPlayerFeet: () => ctl.feet,
    getWanted: () => dialogue.wanted,
    canChase: () => !captureMode && ctl.mode === 'walk' && !chat.isFocused() && !catMap.isOpen,
    isIndoor: () => walk.ceiling(ctl.pos.x, ctl.pos.z, ctl.feet + 0.5, ctl.feet + 12) !== null,
    getForm: () => weapons.form,
    getWeapon: () => weapons.weapon,
    getAreaName: () => areas.find((a) => a.id === activeArea)?.name ?? 'Kent Ridge',
    onBustedChange: () => {
      syncInputLock();
    },
    onBusted: (_reason, fine) => {
      missions.spendCredits(fine);
      missions.failActive('Busted by Campus Security');
      dialogue.clearWanted();
      worldInteract.resetPlayerState();
      ctl.setSwimming(null);
      ctl.clearInput();
      exitBus(true);
      setBiking(false, true);
      weapons.setWeapon('none');
      weapons.setForm('student');
      const yih = areas.find((a) => a.id === 'yih');
      if (yih) {
        activeArea = yih.id;
        ctl.mode = 'walk';
        ctl.set(
          { x: yih.pos[0], y: yih.pos[1], z: yih.pos[2] },
          { x: yih.look[0], y: yih.look[1], z: yih.look[2] },
        );
        ui.setActiveArea(yih.id);
        ui.setMode('walk');
        syncCombatHud();
        syncAddress();
      }
      syncInputLock();
      dialogue.say('Campus Security', 'Back on the street. Keep it quiet out there.', {
        durationMs: 4200,
      });
      frames = 0;
      dirty = true;
      wake();
    },
    onSirenSfx: () => sfx.playSirenChirp(),
    onBustedSfx: () => sfx.playBusted(),
    onBark: (speaker, text, radio) => dialogue.say(speaker, text, { radio }),
    wake: () => {
      dirty = true;
      wake();
    },
  });
  securityRef = security;
  const missions: CampusMissions = new CampusMissions({
    scene,
    walk,
    phone,
    getPlayerPos: () => ctl.pos,
    getPlayerFeet: () => ctl.feet,
    isDrivingBus: () => driver.active,
    isFlying: () => ctl.mode === 'fly',
    isBusted: () => security.busted,
    canStart: () =>
      !captureMode && ctl.mode === 'walk' && !buses.isRiding && !driver.active && !chat.isFocused() && !catMap.isOpen && !security.busted,
    setForm: (f) => weapons.setForm(f),
    setWanted: (stars) => dialogue.setWanted(stars),
    onDialogue: (speaker, text, radio) => dialogue.say(speaker, text, { radio, priority: true, durationMs: 4800 }),
    onStartSfx: () => {
      sfx.playMissionStart();
      onboarding.completeTask('transit');
    },
    onPassSfx: () => {
      sfx.playMissionPassed();
      arcade.record('mission_pass', 'MISSION PASSED', 450);
    },
    onFailSfx: () => sfx.playMissionFailed(),
    onPingMap: (x, z, color) => minimap.ping(x, z, color ?? '#eab308'),
    wake: () => {
      dirty = true;
      wake();
    },
  });

  const sandbox = new CampusSandbox({
    scene,
    walk,
    getPlayerPos: () => ctl.pos,
    getPlayerFeet: () => ctl.feet,
    getPlayerYaw: () => ctl.yaw,
    canTrigger: () =>
      !captureMode &&
      ctl.mode === 'walk' &&
      !buses.isRiding &&
      !driver.active &&
      !(onboardingRef?.isOpen ?? false),
    onImpulse: (vx, vy, vz) => ctl.applyImpulse(vx, vy, vz),
    onSpeedBoost: (seconds, factor) => ctl.setExternalBoost(seconds, factor),
    onPickup: (collected, total, streak, x, _y, z) => {
      sfx.playPickup(streak);
      missions.addCredits(35);
      arcade.record('pickup', `GOLD STAR ${collected}/${total}`, 100);
      onboarding.completeTask('stunt');
      minimap.ping(x, z, '#facc15');
      showToast(`Gold Star ${collected}/${total} · +$35`, 2000);
    },
    onRampLaunch: (name, x, _y, z) => {
      sfx.playRampLaunch();
      arcade.record('ramp', `${name.toUpperCase()} JUMP`, 120);
      onboarding.completeTask('stunt');
      minimap.ping(x, z, '#f59e0b');
    },
    onBoostPad: () => {
      sfx.playBoostPad();
      arcade.record('boost', 'TURBO BOOST', 70);
    },
    wake: () => {
      dirty = true;
      wake();
    },
  });

  const playerVel3 = new THREE.Vector3();
  const worldInteract = new WorldInteract({
    scene,
    walk,
    phone,
    getPlayerPos: () => ctl.pos,
    getPlayerFeet: () => ctl.feet,
    getPlayerYaw: () => ctl.yaw,
    getPlayerVel: () => playerVel3.set(ctl.actualVel.x, ctl.vy, ctl.actualVel.y),
    isWalkMode: () => !captureMode && ctl.mode === 'walk' && !(onboardingRef?.isOpen ?? false),
    isRidingOrDriving: () => buses.isRiding || driver.active,
    setSwimming: (waterY, depth) => ctl.setSwimming(waterY, depth),
    applyImpulse: (vx, vy, vz) => ctl.applyImpulse(vx, vy, vz),
    setSpeedBoost: (seconds, factor) => ctl.setExternalBoost(seconds, factor),
    setSeatedPose: (x, feetY, z, yaw) => {
      exitBus(true);
      setBiking(false, true);
      ctl.setPose({ x, y: feetY + EYE, z }, yaw, -0.08, 'walk');
      character.emote = 3;
    },
    onSitChange: (sitting) => {
      if (!sitting && character.emote === 3) character.emote = 0;
      dirty = true;
      wake();
    },
    spendCredits: (amount) => {
      if (missions.credits < amount) return false;
      missions.spendCredits(amount);
      return true;
    },
    onEvent: (kind, label, points) => {
      if (kind === 'cannonball' || kind === 'lap' || kind === 'goal' || kind === 'geyser' || kind === 'diving_board') {
        arcade.record(kind === 'goal' ? 'stunt' : kind === 'geyser' ? 'ramp' : 'stunt', label, points);
        onboarding.completeTask('stunt');
      } else if (kind === 'drink') {
        arcade.record('boost', label, points);
      }
    },
    onToast: (msg, ms) => showToast(msg, ms),
    wake: () => {
      dirty = true;
      wake();
    },
  });

  const onboarding = new GameOnboarding({
    phone,
    getInitialName: () => mp.localName,
    trySetName: (raw) => {
      const res = mp.trySetName(raw);
      if (res.ok) chat.setName(res.name);
      return res;
    },
    onStart: (mode: StartMode) => {
      sfx.playUiClick();
      if (mode === 'freeroam') {
        weapons.setForm('student');
        weapons.setWeapon('smg');
        dialogue.trigger('spawn');
      } else if (mode === 'missions') {
        weapons.setForm('student');
        weapons.setWeapon('none');
        missions.startById('rogue-d1');
        onboarding.completeTask('transit');
      } else if (mode === 'explorer') {
        weapons.setWeapon('none');
        weapons.setForm('cat');
        showToast('Cat mode active — chase Gold Stars, hit Jump Ramps, or press X for Chicken glide!', 3400);
      }
      dirty = true;
      wake();
    },
    onOpenChange: () => {
      syncInputLock();
      dirty = true;
      wake();
    },
    onTaskReward: (_id, label, credits) => {
      missions.addCredits(credits);
      sfx.playPickup(4);
      showToast(`Starter Goal: ${label} · +$${credits}`, 2500);
    },
    onCompleteAll: (bonus) => {
      missions.addCredits(bonus);
      sfx.playRankUp();
      arcade.record('mission_pass', 'STARTER GRADUATE', 400);
      showToast(`All Starter Goals Complete! +$${bonus} Bonus`, 3600);
    },
    onUiClick: () => sfx.playUiClick(),
    onSelectMission: (id) => {
      if (missions.startById(id)) {
        onboarding.completeTask('transit');
        showToast('Mission active — follow the yellow waypoint!', 2600);
      }
    },
    getMissions: () => missions.listMissions(),
  });
  onboardingRef = onboarding;
  document.querySelector('#toy-bar')?.append(onboarding.createHelpButton());
  syncInputLock();
  people.onTrack = (t) => tracker.set(t);
  people.onVoice = (voice, words, far) => sfx.playVoice(voice, words, far);
  tracker.onOpen = () => toys.togglePassport();
  people.onNews = (text) => showToast(text);

  const setBiking = (next: boolean, silent = false) => {
    if (next && (ctl.mode !== 'walk' || buses.isRiding || captureMode)) return;
    if (next) {
      if (weapons.weapon !== 'none') weapons.setWeapon('none');
      if (weapons.form !== 'student') weapons.setForm('student');
    }
    const changed = ctl.biking !== next;
    ctl.biking = next;
    ui.setBiking(next);
    if (!changed) return;
    if (!silent) {
      showToast(next ? (phone ? 'Mounted bicycle' : 'Mounted bicycle · [G] Bell · [B] Dismount') : 'Dismounted bicycle', 2400);
    }
    dirty = true;
    wake();
  };

  const exitBus = (silent = false) => {
    if (!buses.isRiding) return;
    const prev = buses.getRidePose(),
      out = buses.alight();
    driver.stop();
    toys.setDriving(false);
    ctl.riding = ctl.driving = false;
    ui.setRiding(false);
    syncCombatHud();
    ctl.clearInput();
    if (out) {
      ctl.setPose({ x: out.x, y: out.y + EYE, z: out.z }, out.yaw, -0.1, 'walk');
    }
    if (!silent && prev) showToast(`Alighted from ${prev.routeId}`, 2400);
    dirty = true;
    wake();
  };

  const driver = new BusDriver({
    scene,
    walk,
    buses,
    controls: ctl,
    phone,
    canDrive: () => !captureMode && ctl.mode === 'walk' && !chat.isFocused(),
    onEnter: () => {
      setBiking(false, true);
      weapons.setFireHeld(false);
      ctl.riding = ctl.driving = true;
      ui.setRiding(true, true);
      toys.setDriving(true);
      syncCombatHud();
      people.close();
      ctl.clearInput();
      dialogue.trigger('hijack_bus');
      dialogue.addHeat(1.1);
      arcade.record('bus_hijack', 'BUS HIJACK', 160);
      onboarding.completeTask('transit');
      wake();
    },
    leave: () => exitBus(true),
    onHorn: () => {
      toys.startle();
      people.bell(ctl.pos);
    },
  });

  const triggerInteract = () => {
    if (captureMode || chat.isFocused() || ctl.mode !== 'walk') return;
    if (buses.isRiding) {
      exitBus(false);
      return;
    }
    // Whoever is nearest gets the key. An open conversation keeps it.
    const other = Math.min(nearbyCat?.dist ?? Infinity, nearbyBus?.dist ?? Infinity);
    if ((people.talking || (people.near && people.near.dist < other)) && people.interact()) {
      dirty = true;
      wake();
      return;
    }
    const catRes = cats.petNearest(ctl.pos);
    if (catRes) {
      const msg = catRes.firstTime
        ? `Petted ${catRes.cat.name}! (${catRes.totalPetted}/${catRes.totalCats} campus cats)`
        : `${catRes.cat.name}: ${catRes.reaction}`;
      showToast(msg, 3000);
      dialogue.trigger('pet_cat', { name: catRes.cat.name });
      arcade.record('pet_cat', `PET ${catRes.cat.name.toUpperCase()}`, 120);
      onboarding.completeTask('stunt');
      dirty = true;
      wake();
      return;
    }
    if (missions.prompt && missions.interact()) {
      dirty = true;
      wake();
      return;
    }
    if (worldInteract.prompt && worldInteract.interact()) {
      dirty = true;
      wake();
      return;
    }
    if (toys.interact()) return;
    const busInfo = buses.boardNearest(ctl.pos);
    if (busInfo) {
      setBiking(false, true);
      ctl.riding = true;
      ui.setRiding(true);
      syncCombatHud();
      ctl.clearInput();
      const ride = buses.getRidePose();
      if (ride) {
        ctl.yaw = ride.yaw;
        ctl.pitch = -0.22;
      }
      const dest = busInfo.atStop && busInfo.currentStop ? busInfo.currentStop : busInfo.nextStop;
      showToast(`Boarded ${busInfo.routeId}${dest ? ` · Next: ${dest}` : ''}`, 3000);
      onboarding.completeTask('transit');
      dirty = true;
      wake();
      return;
    }
    if (phone && ctl.biking) setBiking(false);
  };
  ui.onRingBell = () => {
    playBikeBell();
    people.bell(ctl.pos);
    showToast('Ring ring!', 1100);
  };

  actionBtn.addEventListener('click', () => {
    triggerInteract();
    actionBtn.blur();
  });

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || chat.isFocused()) return;
    const t = e.target;
    if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || (t instanceof HTMLElement && t.isContentEditable)) {
      return;
    }
    if (e.code === 'KeyE' && ctl.mode === 'walk') {
      e.preventDefault();
      triggerInteract();
    } else if (e.code === 'KeyB' && ctl.mode === 'walk' && !buses.isRiding) {
      e.preventDefault();
      setBiking(!ctl.biking, false);
    } else if (e.code === 'KeyG' && ctl.mode === 'walk' && ctl.biking && !buses.isRiding) {
      e.preventDefault();
      playBikeBell();
      people.bell(ctl.pos);
      showToast('Ring ring!', 1100);
    }
  });

  const jumpToArea = (a: AreaEntry, syncUrl = true) => {
    worldInteract.resetPlayerState();
    ctl.setSwimming(null);
    exitBus(true);
    setBiking(false, true);
    activeArea = a.id;
    ctl.mode = a.mode;
    ctl.set({ x: a.pos[0], y: a.pos[1], z: a.pos[2] }, { x: a.look[0], y: a.look[1], z: a.look[2] });
    ui.setActiveArea(a.id);
    ui.setMode(ctl.mode);
    syncCombatHud();
    dialogue.trigger('area_enter', { area: a.name });
    frames = 0;
    dirty = true;
    if (syncUrl) syncAddress();
    wake();
  };

  // Apply URL state or default arrival (University Town).
  const initial = readUrl(),
    urlArea = initial.area ? areas.find((a) => a.id === initial.area) : undefined;
  if (initial.pos && initial.yaw !== undefined && initial.pitch !== undefined) {
    if (urlArea) activeArea = urlArea.id;
    ctl.setPose({ x: initial.pos[0], y: initial.pos[1], z: initial.pos[2] }, initial.yaw, initial.pitch, initial.mode ?? 'walk');
  } else if (urlArea) {
    activeArea = urlArea.id;
    ctl.mode = initial.mode ?? urlArea.mode;
    ctl.set(
      { x: urlArea.pos[0], y: urlArea.pos[1], z: urlArea.pos[2] },
      { x: urlArea.look[0], y: urlArea.look[1], z: urlArea.look[2] },
    );
  } else {
    const def = areas.find((a) => a.id === 'utown') ?? areas[0];
    if (def) {
      activeArea = def.id;
      ctl.mode = def.mode;
      ctl.set({ x: def.pos[0], y: def.pos[1], z: def.pos[2] }, { x: def.look[0], y: def.look[1], z: def.look[2] });
    } else {
      ctl.mode = 'walk';
      ctl.set({ x: -413.6, y: 9.5, z: -919.5 }, { x: -375, y: 20, z: -990 });
    }
  }

  ui.setAreas(areas, activeArea);
  ui.setMode(ctl.mode);
  ui.setCamMode(ctl.camMode);
  ui.setBiking(ctl.biking);
  syncCombatHud();
  ui.onSelectArea = (a) => jumpToArea(a, true);
  ui.onSelectMode = (m) => {
    if (m === 'fly') {
      exitBus(true);
      setBiking(false, true);
    }
    ctl.setMode(m);
    syncCombatHud();
    syncAddress();
  };
  ui.onToggleBike = () => setBiking(!ctl.biking, false);
  ui.onToggleCamMode = () => {
    if (!buses.isRiding) ctl.toggleCamMode();
  };
  ui.onJump = () => {
    if (!buses.isRiding) ctl.jump();
  };
  ui.onJumpHold = (held) => ctl.setJumpHeld(held);
  ui.onFlyVertical = (dir) => ctl.setFlyVertical(dir);
  ctl.onModeChange = (m) => {
    if (m === 'fly') {
      exitBus(true);
      setBiking(false, true);
    }
    ui.setMode(m);
    syncCombatHud();
  };
  ctl.onCamModeChange = (m) => ui.setCamMode(m);
  ctl.onStick = (s) => ui.setStick(s);
  ctl.onLookStick = (s) => ui.setLookStick(s);
  const settingsUi = new RenderSettingsUI(initialSettings, phone);
  const meter = fpsMeter();
  meter.setVisible(initialSettings.showFps);

  ctl.onCanvasTap = () => {
    const closedList = ui.closeList();
    const closedChat = chat.closeAll();
    const closedSettings = settingsUi.isOpen;
    if (closedSettings) settingsUi.setOpen(false);
    return closedList || closedChat || closedSettings;
  };

  // Non-oscillating resolution scaler with discrete rungs, phone/desktop thresholds, and cooldown backoff.
  const computeRungs = (scale: number) => {
    const cap = Math.min(devicePixelRatio || 1, phone ? 1.25 : 1.5) * scale;
    return [1, 0.85, 0.72, 0.6].map((k) => Math.max(0.5, cap * k));
  };
  let rungs = computeRungs(initialSettings.renderScale),
    rung = 0,
    ratio = rungs[0],
    emaMs = phone ? 28 : 16,
    slowStreak = 0,
    fastStreak = 0,
    lastScaleAt = 0,
    lastUpAt = -1e9,
    upCooldownMs = 6000,
    skipScale = 3;

  const resize = () => {
    gl.setPixelRatio(ratio);
    gl.setSize(innerWidth, innerHeight, false);
    cam.aspect = innerWidth / Math.max(1, innerHeight);
    cam.updateProjectionMatrix();
    dirty = true;
    wake();
  };
  addEventListener('resize', resize);

  const applyRenderSettings = (next: RenderSettings) => {
    renderSettings = next;
    applyTileTreeQuality();
    cam.far = next.drawDistance;
    shadows.setMode(next.shadows);
    const lowPower = next.preset === 'low' || next.tileDetail <= 0.6 || next.renderScale <= 0.72;
    const liteShader = phone || next.preset === 'low' || next.preset === 'medium' || next.shadows !== 'high';
    M.setLite(liteShader);
    M.setPom(pomValue(next.pom));
    document.body.classList.toggle('low-power', lowPower || next.preset === 'medium');
    buses.setLowPower(lowPower);
    people.setLowPower(lowPower);
    minimap.setLowPower(lowPower);
    meter.setVisible(next.showFps && !captureMode);
    rungs = computeRungs(next.renderScale);
    rung = 0;
    ratio = rungs[0];
    slowStreak = 0;
    fastStreak = 0;
    skipScale = 3;
    frames = 0;
    resize();
  };
  settingsUi.onChange = (next) => applyRenderSettings(next);
  // Apply low-power flags on startup without redundant resize before boot completes.
  {
    const lowPower =
      initialSettings.preset === 'low' || initialSettings.tileDetail <= 0.6 || initialSettings.renderScale <= 0.72;
    document.body.classList.toggle('low-power', lowPower || initialSettings.preset === 'medium');
    buses.setLowPower(lowPower);
    people.setLowPower(lowPower);
    minimap.setLowPower(lowPower);
  }

  // Load noise + forest assets in parallel while coarse tiles already stream and render.
  const loadTex = async (f: string, colour: boolean, wrap: boolean) => {
    const t = await tl.loadAsync(`${BASE}${f}?v=${manifest.version}`);
    t.colorSpace = THREE.NoColorSpace;
    t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.flipY = false;
    t.premultiplyAlpha = colour;
    t.anisotropy = colour ? 4 : 2;
    return t;
  };

  let assetGen = 0;
  const loadAssets = async (gen: number) => {
    try {
      const noiseP = loadTex(manifest.textures.noise, false, true).then((t) => {
        if (gen !== assetGen) {
          t.dispose();
          return t;
        }
        textures.push(t);
        M.shared.uNoise.value = t;
        noiseFallback.dispose();
        dirty = true;
        wake();
        return t;
      });
      const [leaves, impostors, normals, detail, , inst, meshes] = await Promise.all([
        loadTex(manifest.textures.leaves, true, false),
        loadTex(manifest.textures.impostors, true, false),
        loadTex(manifest.textures.normals, false, false),
        loadTex(manifest.textures.detail, false, true),
        noiseP,
        loader.load({ kind: 'floats', url: `${BASE}${manifest.trees.file}?v=${manifest.version}` }),
        loader.load({
          kind: 'meshes',
          url: `${BASE}${manifest.treeMeshes.file}?v=${manifest.version}`,
          headers: manifest.treeMeshes.lods,
        }),
      ]);
      if (gen !== assetGen) {
        for (const t of [leaves, impostors, normals, detail]) t.dispose();
        return;
      }
      textures.push(leaves, impostors, normals, detail);
      M.shared.uLeaves.value = leaves;
      M.shared.uImpostors.value = impostors;
      M.shared.uNormals.value = normals;
      M.shared.uDetail.value = detail;
      detail.anisotropy = 4;
      forest = new Forest(inst.floats!, meshes.meshes!);
      forest.scene.renderOrder = 5;
      applyTileTreeQuality();
      scene.add(forest.scene);
      forestReady = true;
      frames = 0;
      dirty = true;
      wake();
    } catch (err) {
      if (gen !== assetGen) return;
      console.error(err);
      ui.setStatus('Could not load campus scenery.', {
        blocking: !tiles.rootsReady,
        retry: () => {
          ui.setStatus('Retrying...');
          void loadAssets(++assetGen);
        },
      });
    }
  };

  const frustum = new THREE.Frustum(),
    pv = new THREE.Matrix4(),
    stats = emptyStats(),
    daylightFn = (x: number, z: number) => forest?.daylight(x, z) ?? 1,
    prevView = { cx: NaN, cy: 0, cz: 0, px: 0, py: 0, pz: 0, yaw: 0, pitch: 0, camMode: '' as string },
    charMotion: CharacterMotion = {
      x: 0,
      y: 0,
      z: 0,
      groundY: 0,
      vx: 0,
      vz: 0,
      vy: 0,
      grounded: true,
      sprinting: false,
      moveX: 0,
      moveZ: 0,
      biking: false,
      bikeSteer: 0,
      bikeLean: 0,
      wheelSpin: 0,
      gliding: false,
      swimming: false,
    },
    mpPose: LocalPose = {
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      mode: 'walk',
      speed: 0,
      form: 'student',
      weapon: 'none',
      wanted: 0,
      showLocalBubble: true,
    },
    peopleCtx = {
      pos: ctl.pos,
      cam: ctl.camPos,
      dir: ctl.camDir,
      speed: 0,
      biking: false,
      flying: false,
      grounded: true,
    };
  let dirty = true,
    frames = 0,
    last = performance.now(),
    rafId = 0,
    inTick = false,
    breathTimer = 0,
    wasRaf = false,
    prevRendered = false,
    avgFrameMs = 60,
    lost = false,
    urlTimer = 0,
    spawnIntroDone = false,
    airPeakHeight = 0,
    glideTimer = 0,
    moveDistAccum = 0;

  const syncAddress = () => {
    writeUrl({
      area: activeArea,
      mode: ctl.mode,
      pos: [ctl.pos.x, ctl.pos.y, ctl.pos.z],
      yaw: ctl.yaw,
      pitch: ctl.pitch,
    });
  };
  const scheduleUrlSync = () => {
    if (urlTimer) window.clearTimeout(urlTimer);
    urlTimer = window.setTimeout(() => {
      urlTimer = 0;
      syncAddress();
    }, 350);
  };

  const wake = () => {
    if (document.hidden || lost) return;
    if (inTick) {
      dirty = true;
      return;
    }
    if (rafId) return;
    if (breathTimer) {
      window.clearTimeout(breathTimer);
      breathTimer = 0;
    }
    wasRaf = false;
    last = performance.now();
    skipScale = Math.max(skipScale, 2);
    rafId = requestAnimationFrame(tick);
  };

  ctl.onActivity = () => {
    dirty = true;
    wake();
  };
  loader.onDone = () => {
    dirty = true;
    wake();
  };
  loader.onError = () => {
    window.setTimeout(() => {
      dirty = true;
      wake();
    }, 4200);
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (breathTimer) {
        window.clearTimeout(breathTimer);
        breathTimer = 0;
      }
    } else {
      dirty = true;
      wake();
    }
  });

  // WebGL context loss recovery: preserve pose/mode/area, re-stream tiles & re-upload textures/trees.
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    ui.setStatus('Restoring graphics');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    assetGen++;
    for (const t of textures) t.dispose();
    textures = [];
    if (forest) {
      scene.remove(forest.scene);
      forest = null;
    }
    forestReady = false;
    scene.remove(tiles.scene);
    tiles = new Tiles(manifest, loader, BASE);
    applyTileTreeQuality();
    walk.setTiles(tiles);
    scene.add(tiles.scene);
    shadows.dispose();
    shadows = new Shadows(renderSettings.shadows);
    shadows.prime(gl);
    noiseFallback = fallbackNoise();
    M.shared.uNoise.value = M.shared.uDetail.value = noiseFallback;
    frames = 0;
    dirty = true;
    resize();
    void loadAssets(assetGen);
    wake();
  });

  const tick = (now: number) => {
    rafId = 0;
    if (document.hidden || lost) return;
    inTick = true;
    try {
    const rawDt = (now - last) / 1000,
      dt = Math.min(0.1, Math.max(0.001, rawDt));
    last = now;
    M.shared.uTime.value = (now * 0.001) % 3600;
    if (wasRaf && prevRendered && rawDt > 0.001 && rawDt < 2.0) {
      avgFrameMs = avgFrameMs * 0.6 + rawDt * 1000 * 0.4;
    }
    prevRendered = false;
    const moving = ctl.riding ? false : ctl.update(dt);
    if (!captureMode) buses.update(dt, ctl.pos);
    if (!captureMode) driver.update(dt);
    const ride = !captureMode ? buses.getRidePose() : null;
    if (ride && !driver.active) {
      ctl.pos.set(ride.x, ride.y + 1.8, ride.z);
      ctl.feet = ride.y;
      ctl.groundY = ride.y;
      ctl.grounded = true;
      if (!ctl.isLooking() && ride.speed > 0.5) {
        let diff = ride.yaw - ctl.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        ctl.yaw += diff * Math.min(1, dt * 2.2);
      }
      const pivotX = ride.x,
        pivotY = ride.y + 2.45,
        pivotZ = ride.z,
        dist = 11.2,
        cp = Math.cos(ctl.pitch),
        sp = Math.sin(ctl.pitch),
        sy = Math.sin(ctl.yaw),
        cy = Math.cos(ctl.yaw),
        tx = pivotX - sy * cp * dist,
        ty = pivotY - sp * dist + 1.2,
        tz = pivotZ + cy * cp * dist,
        clipped = walk.clipCamera(pivotX, pivotY, pivotZ, tx, ty, tz, 0.55);
      ctl.camPos.set(clipped.x, Math.max(ride.y + 0.9, clipped.y), clipped.z);
      ctl.camLook.set(pivotX, pivotY, pivotZ);
      ctl.camDir.copy(ctl.camLook).sub(ctl.camPos).normalize();
    }

    const showChar = !captureMode && !ride && ctl.showCharacter;
    if ((moving || !!ride || prevRendered) && wasRaf && rawDt < 0.15) meter.sample(rawDt, stats.calls, stats.triangles);
    character.setVisible(showChar);
    if (showChar) {
      character.setAimPitch(ctl.pitch);
      charMotion.x = ctl.pos.x;
      charMotion.y = ctl.feet;
      charMotion.z = ctl.pos.z;
      charMotion.groundY = ctl.groundY;
      charMotion.vx = ctl.actualVel.x;
      charMotion.vz = ctl.actualVel.y;
      charMotion.vy = ctl.vy;
      charMotion.grounded = ctl.grounded;
      charMotion.sprinting = ctl.sprinting;
      charMotion.moveX = ctl.moveDir.x;
      charMotion.moveZ = ctl.moveDir.y;
      charMotion.biking = ctl.biking;
      charMotion.bikeSteer = ctl.bikeSteer;
      charMotion.bikeLean = ctl.bikeLean;
      charMotion.wheelSpin = ctl.wheelSpin;
      charMotion.gliding = ctl.gliding;
      charMotion.swimming = ctl.swimming;
      character.update(dt, charMotion);
    }

    if (!captureMode) {
      if (ctl.mode === 'walk' && !ride) {
        if (!ctl.grounded && !ctl.swimming) {
          const h = ctl.feet - ctl.groundY;
          if (h > airPeakHeight) airPeakHeight = h;
        } else {
          if (airPeakHeight > 4.5) dialogue.trigger('big_air');
          airPeakHeight = 0;
        }
        if (ctl.gliding) {
          glideTimer += dt;
          if (glideTimer >= 2.2) {
            glideTimer = 0;
            arcade.record('glide', 'CHICKEN GLIDE', 120);
            onboarding.completeTask('stunt');
          }
        } else {
          glideTimer = 0;
        }
      } else {
        airPeakHeight = 0;
        glideTimer = 0;
      }
      const catHit = cats.update(dt, ctl.pos, ctl.camPos);
      nearbyCat = ctl.mode === 'walk' && !ride ? catHit : null;
      nearbyBus = ctl.mode === 'walk' && !ride ? buses.getNearest(ctl.pos) : null;
      toys.update(dt, ride, nearbyCat);
      weapons.update(dt);
      security.update(dt);
      missions.update(dt);
      sandbox.update(dt);
      worldInteract.update(dt);
      arcade.update(dt);
      dialogue.update(dt);
      minimap.update(dt);
      const speedLen = ctl.actualVel.length();
      if (onboarding.started && !onboarding.isOpen && speedLen > 0.6) {
        moveDistAccum += speedLen * dt;
        if (moveDistAccum >= 3.5) onboarding.completeTask('move');
      }
      mpPose.x = ride ? ride.x : ctl.pos.x;
      mpPose.y = ride ? ride.y : ctl.mode === 'walk' ? ctl.feet : ctl.pos.y - EYE;
      mpPose.z = ride ? ride.z : ctl.pos.z;
      mpPose.yaw = ride ? ride.yaw : ctl.mode === 'walk' && ctl.camMode === 'third' ? character.facing : ctl.yaw;
      mpPose.mode = ride
        ? 'bus'
        : ctl.mode === 'fly'
          ? 'fly'
          : ctl.biking
            ? 'bike'
            : !ctl.grounded
              ? 'air'
              : ctl.sprinting
                ? 'sprint'
                : 'walk';
      mpPose.speed = ride ? ride.speed : toys.netSpeed(speedLen);
      mpPose.form = weapons.form;
      mpPose.weapon = weapons.weapon;
      mpPose.wanted = dialogue.wanted;
      mpPose.showLocalBubble = showChar;
      mp.update(dt, mpPose, ctl.camPos);

      peopleCtx.speed = speedLen;
      peopleCtx.biking = ctl.biking;
      peopleCtx.flying = ctl.mode === 'fly';
      peopleCtx.grounded = ctl.grounded;
      people.update(dt, peopleCtx);
      tracker.update(ctl.pos.x, ctl.pos.z, ctl.yaw);
      catMap.update();

      let nextLabel = '';
      if (driver.active) nextLabel = phone ? 'Leave bus' : '[F] Leave bus';
      else if (ride) {
        const stop = ride.atStop && ride.currentStop ? `At ${ride.currentStop}` : ride.nextStop ? `Next: ${ride.nextStop}` : 'In transit';
        nextLabel = phone ? `${ride.routeId} · ${stop} · Alight` : `${ride.routeId} · ${stop} · [E] Alight`;
      } else if (people.talking || (people.near && ctl.mode === 'walk' && people.near.dist < Math.min(nearbyCat?.dist ?? Infinity, nearbyBus?.dist ?? Infinity))) {
        nextLabel = phone ? people.prompt : `[E] ${people.prompt}`;
      } else if (nearbyCat) {
        nextLabel = phone ? `Pet ${nearbyCat.name}` : `[E] Pet ${nearbyCat.name}`;
      } else if (missions.prompt) {
        nextLabel = phone ? missions.prompt : `[E] ${missions.prompt}`;
      } else if (worldInteract.prompt) {
        nextLabel = phone ? worldInteract.prompt : `[E] ${worldInteract.prompt}`;
      } else if (toys.prompt) {
        nextLabel = phone ? toys.prompt : `[E] ${toys.prompt}`;
      } else if (nearbyBus) {
        const dest = nearbyBus.atStop && nearbyBus.currentStop ? nearbyBus.currentStop : nearbyBus.nextStop;
        nextLabel = phone
          ? `Board ${nearbyBus.routeId}${dest ? ` to ${dest}` : ''}`
          : `[E] Board ${nearbyBus.routeId}${dest ? ` to ${dest}` : ''}`;
      } else if (phone && ctl.mode === 'walk' && ctl.biking) {
        nextLabel = 'Get off bike';
      }
      if (nextLabel !== actionKey) {
        actionKey = nextLabel;
        actionBtn.hidden = !nextLabel;
        if (nextLabel) keyLabel(actionBtn, nextLabel);
      }
    }
    const didPump = tiles.pump(moving || driver.active ? 2 : 8);
    if (didPump) {
      dirty = true;
      frames = 0;
    }
    const viewChanged =
      Math.abs(ctl.camPos.x - prevView.cx) > 1e-3 ||
      Math.abs(ctl.camPos.y - prevView.cy) > 1e-3 ||
      Math.abs(ctl.camPos.z - prevView.cz) > 1e-3 ||
      Math.abs(ctl.pos.x - prevView.px) > 1e-3 ||
      Math.abs(ctl.pos.y - prevView.py) > 1e-3 ||
      Math.abs(ctl.pos.z - prevView.pz) > 1e-3 ||
      Math.abs(ctl.yaw - prevView.yaw) > 1e-4 ||
      Math.abs(ctl.pitch - prevView.pitch) > 1e-4 ||
      ctl.camMode !== prevView.camMode;
    if (viewChanged) {
      prevView.cx = ctl.camPos.x;
      prevView.cy = ctl.camPos.y;
      prevView.cz = ctl.camPos.z;
      prevView.px = ctl.pos.x;
      prevView.py = ctl.pos.y;
      prevView.pz = ctl.pos.z;
      prevView.yaw = ctl.yaw;
      prevView.pitch = ctl.pitch;
      prevView.camMode = ctl.camMode;
      dirty = true;
      frames = 0;
      scheduleUrlSync();
    }
    const fastGpu = !softGpu && avgFrameMs < 36,
      charBusy = showChar && character.settling,
      liveBus = !captureMode && fastGpu && buses.group.children.some((c) => c.visible),
      worldAnim = !captureMode && (cats.activeAnimation || mp.active || people.active || missions.busy),
      worldBusy = (!captureMode && !!ride) || (fastGpu && (worldAnim || liveBus));
    if (charBusy || worldBusy || toys.busy || weapons.busy || missions.active || security.active || sandbox.busy || worldInteract.busy) dirty = true;

    if (dirty) {
      dirty = false;
      cam.position.copy(ctl.camPos);
      cam.lookAt(ctl.camLook);
      cam.updateMatrixWorld();
      frustum.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      M.impostorEye.value.copy(cam.position);
      const c1 = performance.now();
      tiles.update(cam, frustum);
      if (forest) forest.update(cam, frustum, tiles);
      stats.cullMs = Math.round((performance.now() - c1) * 10) / 10;
      gl.info.reset();
      const groundH = walk.approxGround(ctl.pos.x, ctl.pos.z) ?? ctl.pos.y - 60;
      // Under trees and roofs the exposure opens by up to a stop, as a phone camera's does; from the air and on open decks it stays put.
      const { x, y, z } = cam.position,
        roofed = walk.ceiling(x, z, y, y + 18) !== null,
        deck = !roofed && (walk.surfaceBelow(x, z, y) ?? groundH) > groundH + 1.5,
        low = roofed ? 1 : deck ? 0 : 1 - THREE.MathUtils.smoothstep(y - groundH, 9, 18),
        want = 1 + (roofed ? 1.35 : 0.95) * low * (1 - THREE.MathUtils.smoothstep(tiles.openness(x, z, ctl.camDir, daylightFn), 0.4, 0.9)),
        exposure = M.shared.uExposure;
      exposure.value = captureMode ? want : THREE.MathUtils.lerp(exposure.value, want, 1 - Math.exp(-Math.min(rawDt, 0.1) / 0.45));
      if (Math.abs(want - exposure.value) > 0.01) dirty = true;
      let shadowRedrew = false;
      if (forest) {
        shadowRedrew = shadows.update(
          gl,
          cam.position,
          ctl.camDir,
          Math.max(1.6, cam.position.y - groundH),
          tiles,
          forest,
          !tiles.inflight,
        );
      }
      const c0 = gl.info.render.calls,
        t0 = gl.info.render.triangles;
      gl.clear();
      gl.render(scene, cam);
      prevRendered = true;
      frames++;
      stats.renders++;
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
      stats.pixelRatio = Math.round(ratio * 100) / 100;

      // Update non-oscillating resolution scaler only on clean moving frames (skip post-idle/upload/shadow spikes).
      if (skipScale > 0) {
        skipScale--;
      } else if (moving && !didPump && !shadowRedrew && rawDt < 0.1) {
        const ms = rawDt * 1000;
        emaMs = emaMs * 0.85 + ms * 0.15;
        const downMs = phone ? 38 : 26,
          upMs = phone ? 22 : 14;
        if (emaMs > downMs) {
          slowStreak++;
          fastStreak = 0;
        } else if (emaMs < upMs) {
          fastStreak++;
          slowStreak = 0;
        } else {
          slowStreak = 0;
          fastStreak = 0;
        }
        if (slowStreak >= 20 && rung < rungs.length - 1 && now - lastScaleAt > 3000) {
          rung++;
          ratio = rungs[rung];
          slowStreak = 0;
          lastScaleAt = now;
          if (now - lastUpAt < 8000) upCooldownMs = Math.min(30000, upCooldownMs * 2);
          resize();
        } else if (fastStreak >= 60 && rung > 0 && now - lastScaleAt > upCooldownMs) {
          rung--;
          ratio = rungs[rung];
          fastStreak = 0;
          lastScaleAt = now;
          lastUpAt = now;
          resize();
        }
      }

      // Up close a walker sees the inside of the coarse shapes, so the first view waits for the ground underfoot.
      const underfoot = ctl.mode === 'fly' || walk.loaded(ctl.pos.x, ctl.pos.z) || !tiles.inflight;
      if (tiles.rootsReady && (underfoot || document.body.classList.contains('ready'))) {
        if (!document.body.classList.contains('ready')) {
          document.body.classList.add('ready');
          ui.setStatus(null);
        } else if (forestReady) {
          ui.setStatus(null);
        }
        if (forestReady && !window.__nus.ready) {
          window.__nus.ready = true;
          if (!captureMode && !spawnIntroDone && !onboarding.isOpen) {
            spawnIntroDone = true;
            window.setTimeout(() => {
              if (!captureMode && !onboarding.isOpen) dialogue.trigger('spawn');
            }, 900);
          }
        }
      }
      if ((frames < 3 && tiles.inflight === 0 && forestReady) || tiles.fading || shadows.busy) dirty = true;
    }

    // Stop full-rate rendering when idle; keep live animations smooth on fast GPUs.
    if (
      dirty ||
      didPump ||
      ctl.active() ||
      charBusy ||
      worldBusy ||
      toys.busy ||
      weapons.busy ||
      missions.active ||
      security.active ||
      sandbox.busy ||
      worldInteract.busy
    ) {
      wasRaf = true;
      if (!rafId) rafId = requestAnimationFrame(tick);
    } else {
      wasRaf = false;
      if (!captureMode && !softGpu && avgFrameMs < 36 && !breathTimer) {
        const scheduledAt = performance.now();
        breathTimer = window.setTimeout(() => {
          breathTimer = 0;
          if (performance.now() - scheduledAt > 140) {
            avgFrameMs = 100;
            return;
          }
          if (!document.hidden && !lost && !captureMode && avgFrameMs < 36) {
            dirty = true;
            wake();
          }
        }, 66);
      }
    }
    } finally {
      inTick = false;
    }
  };

  Object.assign(window.__nus, {
    settled: () =>
      forestReady && frames >= 3 && !tiles.inflight && !tiles.fading && !shadows.busy && !ctl.active(),
    stats: () => ({ ...stats }),
    setCamera: (p: [number, number, number], l: [number, number, number]) => {
      captureMode = true;
      exitBus(true);
      setBiking(false, true);
      ctl.mode = 'fly';
      character.setVisible(false);
      mp.setVisible(false);
      cats.setVisible(false);
      people.setVisible(false);
      tracker.setHidden(true);
      buses.setVisible(false);
      chat.setHidden(true);
      minimap.setHidden(true);
      dialogue.setHidden(true);
      weapons.setHidden(true);
      security.setHidden(true);
      missions.setHidden(true);
      onboarding.setHidden(true);
      arcade.setHidden(true);
      sandbox.setHidden(true);
      worldInteract.setHidden(true);
      settingsUi.setHidden(true);
      meter.setVisible(false);
      toys.hide();
      actionBtn.hidden = true;
      toastEl.hidden = true;
      ui.setMode('fly');
      ctl.set({ x: p[0], y: p[1], z: p[2] }, { x: l[0], y: l[1], z: l[2] });
      frames = 0;
      dirty = true;
      wake();
    },
    state: (): AppState => ({
      area: activeArea,
      mode: ctl.mode,
      camMode: ctl.camMode,
      biking: ctl.biking,
      riding: buses.isRiding,
      pos: [ctl.pos.x, ctl.pos.y, ctl.pos.z],
      camPos: [ctl.camPos.x, ctl.camPos.y, ctl.camPos.z],
      feet: ctl.feet,
      grounded: ctl.grounded,
      ground: walk.ground(ctl.pos.x, ctl.pos.z),
      floor: walk.floor(ctl.pos.x, ctl.pos.z, ctl.feet),
      yaw: ctl.yaw,
      pitch: ctl.pitch,
      loaded: walk.loaded(ctl.pos.x, ctl.pos.z),
      renders: stats.renders,
    }),
    walk,
    controls: ctl,
    cats,
    buses,
    driver,
    mp,
    chat,
    toys,
    people,
    catMap,
    minimap,
    dialogue,
    weapons,
    security,
    missions,
    settings: settingsUi,
    onboarding,
    arcade,
    sandbox,
    worldInteract,
  });

  resize();
  void loadAssets(assetGen);
  wake();
}

void boot();

function fpsMeter() {
  const el = document.createElement('div');
  el.id = 'fps';
  el.textContent = 'Move for fps';
  let visible = false,
    frames = 0,
    seconds = 0;
  return {
    setVisible(next: boolean) {
      visible = next;
      if (next && !el.isConnected) {
        document.body.appendChild(el);
      } else if (!next && el.isConnected) {
        el.remove();
      }
      if (!next) {
        frames = 0;
        seconds = 0;
      }
    },
    sample(dt: number, calls: number, triangles: number) {
      if (!visible) return;
      frames++;
      seconds += dt;
      if (seconds < 0.75) return;
      const fps = Math.round(frames / seconds);
      const trisK = Math.round(triangles / 1000);
      el.textContent = `${fps} fps · ${calls} calls · ${trisK}k tris`;
      frames = seconds = 0;
    },
  };
}
