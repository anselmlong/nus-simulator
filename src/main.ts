import * as THREE from 'three';
import './ui/styles.css';

import type { AreaDef, FunModeConfig, PlayerAppearance, WorldData } from './types';
import { loadAppearance, saveAppearance } from './constants';
import { loadWorldData } from './worldLoader';
import { applySurfaceDetail } from './engine/surfaceDetail';
import { TerrainSystem } from './engine/terrain';
import { SkyWeatherSystem } from './engine/sky';
import { buildCampus } from './engine/campus';
import { buildNusLandmarks } from './landmarks';
import { PlayerController } from './player/controller';
import { IsbBusSystem } from './living/buses';
import { NpcAndWildlifeSystem } from './living/npcs';
import { CanteenHopSystem } from './living/canteenHop';
import { TitleAndCustomizerUI } from './ui/title';
import { GameHud } from './ui/hud';
import { MinimapSystem } from './ui/minimap';
import { CampusAudio } from './ui/audio';
import { MultiplayerClient } from './net/client';
import { CampusGame, type PlayerPose } from './game';
import { freezeStatic, mergeStatic } from './engine/batching';

function isTypingTarget(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el as HTMLElement).isContentEditable;
}

async function boot() {
  const canvasHost = document.getElementById('canvas-host') ?? document.body;
  const uiRoot = document.getElementById('ui-root') ?? document.body;

  // Check WebGL2 availability
  const probe = document.createElement('canvas');
  if (!probe.getContext('webgl2')) {
    uiRoot.innerHTML =
      '<div style="position:fixed;inset:0;display:grid;place-items:center;background:#081326;color:#f5f2eb;font-family:Inter,sans-serif;padding:24px;text-align:center"><div><h2>WebGL 2 Required</h2><p>NUS Simulator requires WebGL 2. Please try a modern browser or enable hardware acceleration.</p></div></div>';
    return;
  }

  // Renderer
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.position = 'fixed';
  renderer.domElement.style.inset = '0';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  canvasHost.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.2, 4400);

  // Early boot progress bar update before world JSON finishes loading
  const bootEl = document.getElementById('boot');
  let world: WorldData;
  try {
    world = await loadWorldData((f) => {
      if (bootEl) {
        const fill = bootEl.querySelector<HTMLElement>('.boot-bar-fill, b');
        if (fill) fill.style.transform = `scaleX(${(f * 0.72).toFixed(3)})`;
      }
    });
  } catch (err) {
    console.error('Failed to load NUS world data:', err);
    uiRoot.innerHTML = `<div style="position:fixed;inset:0;display:grid;place-items:center;background:#081326;color:#f5f2eb;font-family:Inter,sans-serif;padding:24px;text-align:center"><div><h2>Could not load NUS Campus</h2><p>${String(err)}</p></div></div>`;
    return;
  }

  // Load saved appearance
  let appearance: PlayerAppearance = loadAppearance();

  // Title UI mounts immediately so loading bar + flyover overlay are ready
  let player!: PlayerController;
  let hud!: GameHud;
  let minimap!: MinimapSystem;
  let net!: MultiplayerClient;
  let canteenHop!: CanteenHopSystem;
  let audio!: CampusAudio;
  let game!: CampusGame;

  // Iconic default spawn: wide-open sunlit center of UTown Town Green (44m clear of all buildings)
  // facing north-west toward ERC's green boomerang roof & SRC's circular forum disc
  const spawnX = -362;
  const spawnZ = -930;

  const titleUI = new TitleAndCustomizerUI(uiRoot, world, appearance, {
    onPlay: () => {
      audio.playUiClick();
      titleUI.setMode('playing');
      hud.setVisible(true);
      player.enabled = true;
      currentAreaId = '';
      checkArea(true);
    },
    onOpenCustomize: () => {
      audio.playUiClick();
      titleUI.setMode('customize');
      hud.setVisible(false);
      player.enabled = false;
      if (document.pointerLockElement) document.exitPointerLock();
      // Snap camera cleanly onto student avatar (framed left of the right-side customizer drawer)
      camera.position.set(player.position.x + 0.85, player.position.y + 1.32, player.position.z + 3.25);
      camera.lookAt(player.position.x + 0.65, player.position.y + 0.98, player.position.z);
    },
    onCloseCustomize: () => {
      audio.playUiClick();
      titleUI.setMode('title');
      hud.setVisible(false);
      player.enabled = false;
    },
    onAppearanceChange: (nextApp: PlayerAppearance) => {
      appearance = nextApp;
      saveAppearance(appearance);
      player.setAppearance(appearance);
      net.sendAppearance(appearance);
    },
    onQuickTeleport: (x: number, z: number) => {
      audio.playUiClick();
      player.teleport(x, z);
      titleUI.setMode('playing');
      hud.setVisible(true);
      player.enabled = true;
      currentAreaId = '';
      checkArea(true);
    },
  });
  titleUI.setLoadProgress(0.75);

  // 1. Core terrain & sky
  const terrain = new TerrainSystem(world);
  scene.add(terrain.mesh);

  const sky = new SkyWeatherSystem(scene);
  // Fetch live Singapore weather; if local SGT is nighttime, showcase golden hour on initial load
  // (users can switch to Live SGT or Night anytime from the top-right weather pill)
  sky.fetchLiveWeather().catch(() => {});
  const sgtHour = (new Date().getUTCHours() + 8 + new Date().getUTCMinutes() / 60) % 24;
  if (sgtHour < 6.8 || sgtHour > 19.2) {
    sky.setPreset('golden');
  }

  titleUI.setLoadProgress(0.84);

  // 2. Iconic NUS hand-crafted landmarks + batched campus buildings, bridges, covered walkways & tropical trees
  const landmarks = buildNusLandmarks(scene, world, terrain);
  const campus = buildCampus(scene, world, terrain, landmarks.replacedIds);
  terrain.addColliders(landmarks.colliders);
  for (const child of scene.children) {
    if (child.name.startsWith('nus-landmarks')) mergeStatic(child, [], 500);
    if (/^nus-(landmarks|canteens|campus|terrain)/.test(child.name)) freezeStatic(child);
  }

  applySurfaceDetail(scene);

  titleUI.setLoadProgress(0.92);

  // 3. Audio, Player, Living Campus (ISB buses, NPCs, cats, boars, Canteen Hop)
  audio = new CampusAudio();

  player = new PlayerController(scene, camera, renderer.domElement, terrain, appearance, {
    onJump: () => audio.playJump(),
    onLand: (impact) => audio.playLand(impact),
    onBikeBell: () => audio.playBikeBell(),
    onBikeToggle: (on) => audio.playBikeToggle(on),
    onWebShoot: () => audio.playWebShoot(),
    onChargeRelease: () => audio.playChargeRelease(),
  });
  player.enabled = false;
  player.teleport(spawnX, spawnZ, Math.PI * 0.88);

  const buses = new IsbBusSystem(scene, world, terrain);
  // Buses block the third-person camera (prevents the camera sitting inside a bus after alighting)
  player.cameraBlocker = (x, y, z) => buses.isPointInsideBus(x, y, z);
  const living = new NpcAndWildlifeSystem(scene, world, terrain);

  canteenHop = new CanteenHopSystem(scene, world, terrain, {
    onStart: () => {
      audio.playUiClick();
      hud.toast('Canteen Hop started! Visit all 6 NUS canteens!', true);
    },
    onVisit: (canteen, count, total) => {
      audio.playCanteenPing(count, total);
      hud.toast(`${canteen.name} (${count}/${total}) — ${canteen.tagline}`, true);
    },
    onFinish: (ms, funMode) => {
      audio.playCanteenWin();
      hud.showCanteenFinish(ms, funMode, appearance.name);
      if (document.pointerLockElement) document.exitPointerLock();
    },
    onCancel: () => {
      hud.toast('Canteen Hop cancelled', false);
    },
  });

  // 4. Multiplayer client (WebSocket + Chat + Sticky Notes + Leaderboard)
  net = new MultiplayerClient(scene, uiRoot, terrain, {
    getLocalPose: () => ({
      x: player.position.x,
      y: player.position.y,
      z: player.position.z,
      yaw: player.yaw,
      mode: player.mode,
      speed: player.getSpeed(),
    }),
    getAppearance: () => appearance,
    onOnlineCount: (count) => {
      titleUI.setOnlineCount(count);
      hud.setOnlineCount(count);
    },
    onToast: (msg, accent) => hud.toast(msg, accent === 'orange' || accent === 'green'),
    onInputFocusChange: () => {
      syncPlayerEnabled();
    },
  });

  // 5. Minimap & Game HUD
  minimap = new MinimapSystem(uiRoot, world, {
    onTeleport: (x, z) => {
      if (canteenHop.isActive()) {
        hud.toast('No teleporting during a Canteen Hop!', true);
        return;
      }
      if (player.ridingBusId) {
        const gy = terrain.getGroundHeight(x, z);
        player.exitBus(x, gy, z);
        hud.setBusHud(null);
      }
      player.teleport(x, z);
      audio.playUiClick();
      minimap.close();
      syncPlayerEnabled();
      currentAreaId = '';
      checkArea(true);
    },
    canTeleport: () => !canteenHop.isActive(),
  });

  hud = new GameHud(uiRoot, world, {
    onToggleMap: () => {
      minimap.toggle();
      syncPlayerEnabled();
    },
    onReturnTitle: () => {
      game.closeAll();
      minimap.close();
      hud.closeModals();
      hud.setVisible(false);
      titleUI.setMode('title');
      player.enabled = false;
      if (document.pointerLockElement) document.exitPointerLock();
    },
    onOpenCustomize: () => {
      game.closeAll();
      minimap.close();
      hud.closeModals();
      hud.setVisible(false);
      titleUI.setMode('customize');
      player.enabled = false;
      if (document.pointerLockElement) document.exitPointerLock();
    },
    onWeatherPreset: (preset) => {
      sky.setPreset(preset);
      hud.setWeatherDisplay(sky.state);
    },
    onHourChange: (hour) => {
      sky.setHour(hour);
      hud.setWeatherDisplay(sky.state);
    },
    onFunModeChange: (cfg: FunModeConfig) => {
      player.funMode = { ...cfg };
    },
    onToggleMute: () => audio.toggleMute(),
    onToggleQuests: () => game.toggleLog(),
    onStartCanteenHop: () => {
      canteenHop.start(player.funMode.enabled);
      hud.setCanteenHopState(canteenHop.state);
    },
    onCancelCanteenHop: () => {
      canteenHop.cancel();
      hud.setCanteenHopState(canteenHop.state);
    },
    onFetchLeaderboard: () => net.fetchLeaderboard(),
    onSubmitLeaderboard: async (name, ms, funMode) => {
      await net.submitLeaderboard(name, ms, funMode);
    },
    onMobileInput: (mx, mz, sprint) => player.setMobileInput(mx, mz, sprint),
    onMobileAction: (action) => {
      if (action === 'interact') {
        handleInteract();
      } else {
        player.triggerMobileAction(action);
      }
    },
  });
  hud.setVisible(false);
  hud.setWeatherDisplay(sky.state);

  // 6. Light RPG layer: named NPCs, dialogue, quests & waypoint
  game = new CampusGame({
    scene,
    camera,
    canvas: renderer.domElement,
    uiRoot,
    world,
    terrain,
    living,
    toast: (msg, accent) => hud.toast(msg, accent),
    getPlayerName: () => appearance.name,
    sfx: {
      click: () => audio.playUiClick(),
      objective: () => audio.playCanteenPing(1, 3),
      complete: () => audio.playCanteenWin(),
    },
    onUiChange: () => {
      if (game.isUiOpen()) player.setMobileInput(0, 0, false);
      syncPlayerEnabled();
    },
  });

  net.connect();

  // Helper: keep PlayerController enabled state synchronized with UI modals/overlays
  function syncPlayerEnabled() {
    const inGame = titleUI.getMode() === 'playing';
    const blocked = minimap.isOpen || hud.isModalOpen() || net.isInputOpen() || (game?.isUiOpen() ?? false);
    player.enabled = inGame && !blocked;
    if (!player.enabled && document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  // Area detection
  let currentAreaId = '';
  let areaTimer = 0;

  function findBestArea(x: number, z: number): AreaDef | null {
    let best: AreaDef | null = null;
    let bestScore = -1e9;
    for (const a of world.areas) {
      const d = Math.hypot(x - a.x, z - a.z);
      if (d <= a.radius) {
        const score = a.priority * 1000 - d;
        if (score > bestScore) {
          bestScore = score;
          best = a;
        }
      }
    }
    return best;
  }

  function checkArea(force = false) {
    const a = findBestArea(player.position.x, player.position.z);
    if (!a) return;
    if (force || a.id !== currentAreaId) {
      currentAreaId = a.id;
      hud.showAreaBanner(a.name, a.subtitle);
    }
  }

  // Context interaction (`E` key: board/exit ISB bus, pet campus cat, talk to NPCs).
  // All candidates are resolved together and the nearest one wins.
  const pettedCats = new Set<string>();

  type InteractKind = 'bus' | 'cat' | 'talk' | null;
  function resolveInteract(): InteractKind {
    const px = player.position.x;
    const py = player.position.y;
    const pz = player.position.z;
    let kind: InteractKind = null;
    let best = Infinity;
    const bus = buses.getNearestBoardableBus(px, py, pz, 12);
    if (bus) {
      // Bus is long: measure to its hull rather than its centre
      best = Math.max(0, Math.hypot(bus.x - px, bus.z - pz) - 4.5);
      kind = 'bus';
    }
    const cat = living.getNearestPettableCat(px, py, pz, 4.2);
    if (cat) {
      const d = Math.hypot(cat.x - px, cat.z - pz);
      if (d < best) {
        best = d;
        kind = 'cat';
      }
    }
    const td = game.findInteractable(px, py, pz);
    if (td >= 0 && td < best) kind = 'talk';
    return kind;
  }

  function handleInteract() {
    if (game.isUiOpen()) return;
    if (player.ridingBusId) {
      const busId = player.ridingBusId;
      const exitPt = buses.getExitPoint(busId);
      const busSnap = buses.getBus(busId);
      if (exitPt) {
        player.exitBus(exitPt.x, exitPt.y, exitPt.z);
      } else {
        player.exitBus(player.position.x + 3, terrain.getGroundHeight(player.position.x + 3, player.position.z), player.position.z);
      }
      hud.setBusHud(null);
      audio.playBusDoor();
      hud.toast(`Alighted from ISB ${busSnap?.routeId ?? ''}`.trim(), false);
      return;
    }

    const kind = resolveInteract();
    if (kind === 'talk') {
      game.interact(player.position.x, player.position.z);
      return;
    }

    const bus = kind === 'bus' ? buses.getNearestBoardableBus(player.position.x, player.position.y, player.position.z, 12) : null;
    if (bus) {
      player.boardBus(bus.id);
      hud.setBusHud(bus);
      audio.playBusDoor();
      hud.toast(`Boarded ISB ${bus.routeId} → ${bus.nextStop}`, true);
      return;
    }

    const cat = kind === 'cat' ? living.getNearestPettableCat(player.position.x, player.position.y, player.position.z, 4.2) : null;
    if (cat) {
      const res = living.petCat(cat.id);
      if (res) {
        pettedCats.add(res.id);
        audio.playCatPurr();
        hud.toast(`Petted ${res.name} the campus cat (${pettedCats.size}/8 cats found)`, true);
      }
      return;
    }
  }

  // Global keyboard shortcuts
  let showFps = false;
  let holdHStart: number | null = null;

  window.addEventListener('keydown', (e) => {
    if (titleUI.getMode() !== 'playing') {
      if (e.code === 'Escape' && titleUI.getMode() === 'customize') {
        titleUI.setMode('title');
      }
      return;
    }

    if (game.handleKey(e, isTypingTarget(document.activeElement) || net.isInputOpen())) {
      syncPlayerEnabled();
      return;
    }

    if (e.code === 'Escape') {
      if (minimap.isOpen) {
        minimap.close();
        syncPlayerEnabled();
        return;
      }
      if (hud.isModalOpen()) {
        hud.closeModals();
        syncPlayerEnabled();
        return;
      }
      return;
    }

    if (isTypingTarget(document.activeElement) || net.isInputOpen()) return;

    if (e.code === 'KeyM' && !e.repeat) {
      e.preventDefault();
      minimap.toggle();
      syncPlayerEnabled();
    } else if (e.code === 'KeyY' && !e.repeat) {
      e.preventDefault();
      minimap.toggleMini();
    } else if (e.code === 'KeyE' && !e.repeat) {
      e.preventDefault();
      handleInteract();
    } else if (e.code === 'KeyH' && !e.repeat) {
      e.preventDefault();
      if (!canteenHop.isActive()) {
        canteenHop.start(player.funMode.enabled);
        hud.setCanteenHopState(canteenHop.state);
      } else {
        holdHStart = performance.now();
      }
    } else if (e.code === 'Slash' && !e.repeat) {
      e.preventDefault();
      net.openChat();
      syncPlayerEnabled();
    } else if (e.code === 'KeyN' && !e.repeat) {
      e.preventDefault();
      net.openNotePrompt();
      syncPlayerEnabled();
    } else if (e.code === 'Backquote' && !e.repeat) {
      e.preventDefault();
      showFps = !showFps;
      hud.setFps(60, showFps);
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyH') {
      holdHStart = null;
    }
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Render 1 frame and reveal title screen smoothly
  titleUI.setLoadProgress(1);
  titleUI.updateFlyoverCamera(camera, 0.016);
  sky.update(0.016, camera.position);
  renderer.render(scene, camera);
  requestAnimationFrame(() => titleUI.markReady());

  // Main animation loop
  let prevTime = performance.now();
  let fpsFrames = 0;
  let fpsAccum = 0;
  let weatherUiTimer = 0;
  let customizeAngle = 0;
  const focusPos = new THREE.Vector3();
  const gamePose: PlayerPose = { x: 0, y: 0, z: 0, yaw: 0, mode: 'walk', speed: 0, ridingRoute: null };

  // Expose debug handle for inspection / testing
  (window as unknown as Record<string, unknown>).__nusSim = {
    world,
    scene,
    renderer,
    terrain,
    sky,
    player,
    buses,
    living,
    game,
    canteenHop,
    net,
    titleUI,
    hud,
    minimap,
    play: () => {
      titleUI.setMode('playing');
      hud.setVisible(true);
      player.enabled = true;
      currentAreaId = '';
      checkArea(true);
    },
    teleport: (areaId: string) => {
      const a = world.areas.find((x) => x.id === areaId);
      if (a) {
        const [tx, tz] = a.teleport ?? [a.x, a.z];
        player.teleport(tx, tz);
        currentAreaId = '';
        checkArea(true);
      }
    },
    stats: () => ({
      mode: titleUI.getMode(),
      pos: [player.position.x, player.position.y, player.position.z],
      moveMode: player.mode,
      buildings: world.buildings.length,
      trees: world.trees.length,
      buses: buses.getSnapshots().length,
      online: net.getOnlineCount(),
      calls: renderer.info.render.calls,
      tris: renderer.info.render.triangles,
    }),
  };

  function tick(now: number) {
    requestAnimationFrame(tick);
    const rawDt = (now - prevTime) / 1000;
    prevTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    const uiMode = titleUI.getMode();
    const isRaining = sky.state.rainIntensity > 0.12;

    // Update living buses first so player riding a bus syncs accurately
    buses.update(dt, sky.state.nightFactor);

    if (uiMode === 'playing') {
      syncPlayerEnabled();

      // Hold H for 1.1s to cancel active Canteen Hop
      if (holdHStart !== null && canteenHop.isActive()) {
        if (now - holdHStart >= 1100) {
          canteenHop.cancel();
          hud.setCanteenHopState(canteenHop.state);
          holdHStart = null;
        }
      }

      if (player.ridingBusId) {
        const bus = buses.getBus(player.ridingBusId);
        if (bus) {
          player.syncBusPose(bus.x, bus.y, bus.z, bus.yaw);
          hud.setBusHud(bus);
        } else {
          player.exitBus(player.position.x, terrain.getGroundHeight(player.position.x, player.position.z), player.position.z);
          hud.setBusHud(null);
        }
      }

      player.update(dt, isRaining);
      focusPos.copy(player.position);

      // Canteen Hop updates
      canteenHop.update(dt, player.position, player.funMode.enabled);
      hud.setCanteenHopState(canteenHop.state);
      hud.setChargeProgress(player.chargeProgress);

      // Context prompts
      if (player.ridingBusId) {
        hud.setPrompt('Press [E] to alight');
      } else if (player.mode === 'fly') {
        hud.setPrompt('Creative Fly · [Space] Up · [C] Down · [Shift] Boost · [X] Land');
      } else if (game.isUiOpen()) {
        hud.setPrompt(null);
      } else {
        const kind = resolveInteract();
        if (kind === 'talk') {
          hud.setPrompt(`Press [E] · ${game.interactLabel()}`);
        } else if (kind === 'bus') {
          const nearBus = buses.getNearestBoardableBus(player.position.x, player.position.y, player.position.z, 12);
          hud.setPrompt(nearBus ? `Press [E] · Board ISB ${nearBus.routeId} → ${nearBus.nextStop}` : null);
        } else if (kind === 'cat') {
          const nearCat = living.getNearestPettableCat(player.position.x, player.position.y, player.position.z, 4.2);
          hud.setPrompt(nearCat ? `Press [E] · Pet ${nearCat.name} the Campus Cat` : null);
        } else {
          hud.setPrompt(null);
        }
      }

      // Area check every 0.45s
      areaTimer += dt;
      if (areaTimer >= 0.45) {
        areaTimer = 0;
        checkArea(false);
      }

      // Minimap update
      minimap.update(
        player.position.x,
        player.position.z,
        player.yaw,
        buses.getSnapshots(),
        net.getRemotePlayers(),
        world.canteens,
        canteenHop.state.visited
      );
    } else if (uiMode === 'customize') {
      // Turntable camera framing the player on UTown Town Green
      customizeAngle += dt * 0.45;
      player.rig.root.position.copy(player.position);
      player.rig.root.rotation.set(0, customizeAngle, 0);
      player.rig.update(dt, {
        speed: 0,
        mode: 'walk',
        grounded: true,
        raining: false,
      });
      const camX = player.position.x + 0.85;
      const camY = player.position.y + 1.32;
      const camZ = player.position.z + 3.25;
      camera.position.lerp(new THREE.Vector3(camX, camY, camZ), Math.min(1, dt * 10));
      camera.lookAt(player.position.x + 0.65, player.position.y + 0.98, player.position.z);
      focusPos.copy(player.position);
    } else {
      // Title flyover camera
      titleUI.updateFlyoverCamera(camera, dt);
      focusPos.copy(camera.position);
    }

    // Debug/photo-mode camera override (headless screenshots)
    const ov = (window as unknown as { __nusCam?: { pos: number[]; look: number[] } }).__nusCam;
    if (ov) {
      camera.position.set(ov.pos[0], ov.pos[1], ov.pos[2]);
      camera.lookAt(ov.look[0], ov.look[1], ov.look[2]);
    }

    // World & environment updates
    sky.update(dt, focusPos);
    campus.update(dt, sky.state.nightFactor, camera.position, sky.state.hour);
    landmarks.update(dt, sky.state.nightFactor);
    living.update(dt, focusPos, isRaining);
    gamePose.x = player.position.x;
    gamePose.y = player.position.y;
    gamePose.z = player.position.z;
    gamePose.yaw = player.yaw;
    gamePose.mode = player.mode;
    gamePose.speed = player.getSpeed();
    gamePose.ridingRoute = player.ridingBusId ? (buses.getBus(player.ridingBusId)?.routeId ?? null) : null;
    game.update(dt, gamePose, isRaining, uiMode === 'playing');
    net.update(dt, isRaining);

    audio.update(dt, {
      weather: sky.state,
      speed: uiMode === 'playing' ? player.getSpeed() : 0,
      grounded: player.mode !== 'air' && player.mode !== 'glide' && player.mode !== 'swing',
      mode: player.mode,
    });

    // Periodic weather pill refresh (every 1s)
    weatherUiTimer += dt;
    if (weatherUiTimer >= 1.0) {
      weatherUiTimer = 0;
      hud.setWeatherDisplay(sky.state);
    }

    // FPS counter
    fpsFrames++;
    fpsAccum += rawDt;
    if (fpsAccum >= 0.5) {
      const fps = Math.round(fpsFrames / fpsAccum);
      if (showFps) hud.setFps(fps, true);
      fpsFrames = 0;
      fpsAccum = 0;
    }

    renderer.render(scene, camera);
  }

  requestAnimationFrame(tick);
}

boot().catch((err) => console.error('NUS Simulator fatal error:', err));
