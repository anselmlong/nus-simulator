import * as THREE from 'three';
import { BIKE_WHEEL_RADIUS } from './bike.ts';
import { Character, type AvatarForm, type CharacterPalette, type Emote, type WeaponKind } from './character.ts';
import { checkModeration, moderateDisplayName } from './moderation.ts';

export type NetworkMode = 'walk' | 'sprint' | 'air' | 'fly' | 'bus' | 'bike';

export interface LocalPose {
  x: number;
  /** Feet Y in walk mode (or avatar base Y in fly mode). */
  y: number;
  z: number;
  /** Facing / look yaw in radians (0 = -Z, +pi/2 = +X). */
  yaw: number;
  mode: NetworkMode;
  speed: number;
  /** Whether the local character avatar is visible (third-person walk), for showing your own overhead chat bubble. */
  showLocalBubble?: boolean;
  /** Current avatar form ('student' | 'cat' | 'chicken'). */
  form?: AvatarForm;
  /** Currently equipped weapon ('none' | 'smg' | 'rpg'). */
  weapon?: WeaponKind;
  /** Current wanted level (0..5). */
  wanted?: number;
}

export interface RemoteFxEvent {
  id: string;
  kind: 'smg' | 'rpg' | 'boom';
  x: number;
  y: number;
  z: number;
  dx?: number;
  dy?: number;
  dz?: number;
}

export interface ChatEvent {
  id: string;
  name: string;
  text: string;
  isSelf: boolean;
  ts: number;
}

export interface MultiplayerOptions {
  /** Override WebSocket server URL (defaults to wss://ws.nus.anselmlong.com or ?ws=...). */
  url?: string;
  /** Skip network connection completely (also triggered by ?offline=1). */
  offline?: boolean;
  /** Optional ground height lookup so remote characters get accurate contact shadows when jumping/flying. */
  getGroundY?: (x: number, z: number, y: number) => number | null;
  /** Draw a bus round a player in bus mode, called every frame for each one in sight. */
  drawBus?: (x: number, y: number, z: number, yaw: number) => void;
  /** Called whenever a chat message arrives (including your own confirmed messages). */
  onChat?: (msg: ChatEvent) => void;
  /** Called when online player count or connection state changes. */
  onOnlineChange?: (count: number, connected: boolean) => void;
  /** Called when the server rejects an action (e.g. cooldown or moderation). */
  onError?: (message: string, code?: string) => void;
  /** Called when another player triggers a combat or explosion effect. */
  onRemoteFx?: (fx: RemoteFxEvent) => void;
  /** Called when remote activity requires the on-demand renderer to wake up. */
  onActivity?: () => void;
}

/**
 * Emotes travel in the pose the server already relays: a player standing still sends a speed of 0.01 to 0.03, which
 * names the emote and which older clients draw as standing still.
 */
export const emoteSpeed = (e: Emote) => e / 100;
const emoteOf = (speed: number): Emote => (speed > 0.005 && speed < 0.035 ? (Math.round(speed * 100) as Emote) : 0);

interface PlayerAppearance {
  name: string;
  skin: string;
  hair: string;
  hairStyle: number;
  top: string;
  topStyle: 'tee' | 'hoodie' | 'polo';
  pants: string;
  shoes: string;
  backpack: string;
  faculty: string;
}

interface ServerPlayerFull {
  id: string;
  name?: string;
  appearance?: Partial<PlayerAppearance>;
  x?: number;
  y?: number;
  z?: number;
  yaw?: number;
  mode?: string;
  speed?: number;
  form?: string;
  weapon?: string;
  wanted?: number;
}

interface ServerPlayerState {
  id: string;
  x?: number;
  y?: number;
  z?: number;
  yaw?: number;
  mode?: string;
  speed?: number;
  form?: string;
  weapon?: string;
  wanted?: number;
}

interface BubbleSprite {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  texture: THREE.CanvasTexture | null;
  aspect: number;
  expiresAt: number;
  text: string;
}

interface RemotePlayer {
  id: string;
  name: string;
  paletteKey: string;
  character: Character;
  nameSprite: THREE.Sprite;
  nameMat: THREE.SpriteMaterial;
  nameTex: THREE.CanvasTexture;
  nameAspect: number;
  bubble: BubbleSprite;
  curX: number;
  curY: number;
  curZ: number;
  curYaw: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  vx: number;
  vy: number;
  vz: number;
  mode: string;
  netSpeed: number;
  form: AvatarForm;
  weapon: WeaponKind;
  wanted: number;
  hoverPhase: number;
  bikeWheelSpin: number;
  bikeSteer: number;
  bikeLean: number;
  prevHeading: number;
  lastSeenAt: number;
}

const DEFAULT_WS_URL = 'wss://ws.nus.anselmlong.com';
const NAME_STORAGE_KEY = 'nus-mp-name-v1';
const PALETTE_STORAGE_KEY = 'nus-mp-palette-v1';

const POSE_INTERVAL_MOVING_MS = 85; // ~11.8 Hz while moving
const POSE_INTERVAL_IDLE_MS = 1200; // gentle heartbeat while idle
const FX_INTERVAL_MS = 90;
const CHAT_COOLDOWN_MS = 900;
const CHAT_MAX_LEN = 160;
const BUBBLE_DURATION_MS = 6500;
const BUBBLE_FADE_MS = 400;
const RECONNECT_MIN_MS = 1500;
const RECONNECT_MAX_MS = 20000;
const MAX_REMOTE_DIST = 340;
const MAX_FLY_REMOTE_DIST = 180;
const MAX_NAMEPLATE_DIST = 90;
const MAX_BUBBLE_DIST = 115;

const NICK_PREFIXES = [
  'UTown',
  'KentRidge',
  'ComOne',
  'PGP',
  'FASS',
  'Engin',
  'Biz',
  'Deck',
  'Techno',
  'CLB',
  'YIH',
  'Temasek',
  'Eusoff',
  'Raffles',
  'Sheares',
  'Cinnamon',
];

const SKIN_CHOICES = ['#e5b997', '#dca984', '#c9916b', '#b27955', '#8d5b3e'];
const HAIR_CHOICES = ['#1d1a1f', '#2c231e', '#3c2b21', '#4a3222', '#231f28'];
const TOP_CHOICES = [
  '#1f3557', // NUS navy
  '#c85a22', // NUS burnt orange
  '#275142', // Kent Ridge pine
  '#6b2737', // burgundy
  '#375a7f', // slate blue
  '#dfd6c5', // warm cream
  '#2d313a', // charcoal
  '#1e5f68', // teal
  '#b88628', // ochre
  '#4c3158', // plum
];
const PANTS_CHOICES = ['#2e343f', '#8b7a62', '#2e425e', '#424a38', '#22262e'];
const SHOE_CHOICES = ['#ede9e0', '#c8c4bc', '#26344a', '#2c2f36'];
const PACK_CHOICES = ['#3f434a', '#454d3b', '#8b3d2b', '#22324d', '#8c6d4f', '#4c5666'];

const FONT_STACK = '500 26px system-ui, -apple-system, "Segoe UI", sans-serif';
const BUBBLE_FONT = '500 24px system-ui, -apple-system, "Segoe UI", sans-serif';

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shortestAngle(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function parseForm(raw: unknown): AvatarForm {
  return raw === 'cat' || raw === 'chicken' ? raw : 'student';
}

function parseWeapon(raw: unknown): WeaponKind {
  return raw === 'smg' || raw === 'rpg' ? raw : 'none';
}

function parseWanted(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(5, Math.round(raw)));
}

function sanitizeText(raw: string, maxLen: number): string {
  return raw
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    .replace(/[\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function randomNickname(): string {
  const n = 10 + Math.floor(Math.random() * 90);
  return `${pick(NICK_PREFIXES)}-${n}`;
}

function loadOrCreateName(): string {
  try {
    const saved = localStorage.getItem(NAME_STORAGE_KEY);
    if (saved && saved.trim()) {
      return moderateDisplayName(saved, randomNickname());
    }
  } catch {
    // storage may be unavailable
  }
  const generated = randomNickname();
  try {
    localStorage.setItem(NAME_STORAGE_KEY, generated);
  } catch {
    // ignore
  }
  return generated;
}

function loadOrCreateAppearance(name: string): PlayerAppearance {
  let saved: Partial<PlayerAppearance> | null = null;
  try {
    const raw = localStorage.getItem(PALETTE_STORAGE_KEY);
    if (raw) saved = JSON.parse(raw) as Partial<PlayerAppearance>;
  } catch {
    saved = null;
  }
  const hexOk = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
  const appearance: PlayerAppearance = {
    name,
    skin: hexOk(saved?.skin) ? saved.skin : pick(SKIN_CHOICES),
    hair: hexOk(saved?.hair) ? saved.hair : pick(HAIR_CHOICES),
    hairStyle: 0,
    top: hexOk(saved?.top) ? saved.top : pick(TOP_CHOICES),
    topStyle: 'tee',
    pants: hexOk(saved?.pants) ? saved.pants : pick(PANTS_CHOICES),
    shoes: hexOk(saved?.shoes) ? saved.shoes : pick(SHOE_CHOICES),
    backpack: hexOk(saved?.backpack) ? saved.backpack : pick(PACK_CHOICES),
    faculty: 'Computing',
  };
  try {
    localStorage.setItem(PALETTE_STORAGE_KEY, JSON.stringify(appearance));
  } catch {
    // ignore
  }
  return appearance;
}

function appearanceToPalette(a?: Partial<PlayerAppearance>): CharacterPalette {
  if (!a) return {};
  return {
    skin: a.skin,
    hair: a.hair,
    top: a.top,
    pants: a.pants,
    shoes: a.shoes,
    backpack: a.backpack,
  };
}

function paletteKeyOf(a?: Partial<PlayerAppearance>): string {
  if (!a) return '';
  return `${a.skin ?? ''}|${a.hair ?? ''}|${a.top ?? ''}|${a.pants ?? ''}|${a.shoes ?? ''}|${a.backpack ?? ''}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** Crisp opaque nameplate matching DESIGN.md (white plate, dark text, warm orange wanted stars). */
function createNameplateTexture(name: string, wanted = 0): { texture: THREE.CanvasTexture; aspect: number } {
  const label = (name || 'Student').slice(0, 24);
  const starCount = parseWanted(wanted);
  const stars = starCount > 0 ? '★'.repeat(starCount) : '';
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  ctx.font = FONT_STACK;
  const textW = Math.ceil(ctx.measureText(label).width);
  const starGap = stars ? 8 : 0;
  const starsW = stars ? Math.ceil(ctx.measureText(stars).width) : 0;
  const padX = 20;
  const maxPlateW = stars ? 540 : 440;
  const w = Math.max(84, Math.min(maxPlateW, textW + starGap + starsW + padX * 2));
  const h = 48;
  canvas.width = w;
  canvas.height = h;

  ctx.clearRect(0, 0, w, h);
  drawRoundedRect(ctx, 1.5, 1.5, w - 3, h - 3, 6);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(29, 36, 51, 0.12)';
  ctx.stroke();

  ctx.font = FONT_STACK;
  ctx.textBaseline = 'middle';
  const availW = w - padX * 1.4;
  if (stars) {
    const nameMaxW = Math.max(36, availW - starGap - starsW);
    const drawnNameW = Math.min(textW, nameMaxW);
    const totalW = drawnNameW + starGap + starsW;
    const startX = (w - totalW) / 2;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#1d2433';
    ctx.fillText(label, startX, h / 2 + 1, nameMaxW);
    ctx.fillStyle = '#d4440c';
    ctx.fillText(stars, startX + drawnNameW + starGap, h / 2 + 1);
  } else {
    ctx.fillStyle = '#1d2433';
    ctx.textAlign = 'center';
    ctx.fillText(label, w / 2, h / 2 + 1, availW);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return { texture, aspect: w / h };
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const test = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      cur = test;
      continue;
    }
    if (cur) {
      lines.push(cur);
      cur = word;
    } else {
      // Break an overly long single word cleanly.
      let slice = '';
      for (const ch of word) {
        if (ctx.measureText(slice + ch).width > maxWidth && slice) {
          lines.push(slice);
          slice = ch;
          if (lines.length >= maxLines) break;
        } else {
          slice += ch;
        }
      }
      cur = slice;
    }
    if (lines.length >= maxLines) {
      cur = '';
      break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.length === maxLines) {
    const joined = lines.join(' ');
    if (joined.length < text.length) {
      let last = lines[maxLines - 1];
      while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
        last = last.slice(0, -1);
      }
      lines[maxLines - 1] = `${last}…`;
    }
  }
  return lines.length ? lines : [text.slice(0, 32)];
}

/** Opaque speech bubble texture with subtle tail, matching DESIGN.md tokens. */
function createBubbleTexture(text: string): { texture: THREE.CanvasTexture; aspect: number } {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  ctx.font = BUBBLE_FONT;

  const maxTextW = 420;
  const lines = wrapLines(ctx, text, maxTextW, 3);
  let widest = 0;
  for (const l of lines) widest = Math.max(widest, Math.ceil(ctx.measureText(l).width));

  const padX = 24;
  const padY = 16;
  const lineH = 31;
  const tailH = 12;
  const boxW = Math.max(110, Math.min(maxTextW + padX * 2, widest + padX * 2));
  const boxH = lines.length * lineH + padY * 2;
  const w = boxW;
  const h = boxH + tailH;
  canvas.width = w;
  canvas.height = h;

  ctx.clearRect(0, 0, w, h);

  // Bubble body
  drawRoundedRect(ctx, 1.5, 1.5, boxW - 3, boxH - 3, 7);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(29, 36, 51, 0.12)';
  ctx.stroke();

  // Bottom pointer triangle
  const cx = w / 2;
  ctx.beginPath();
  ctx.moveTo(cx - 10, boxH - 2.5);
  ctx.lineTo(cx, h - 1.5);
  ctx.lineTo(cx + 10, boxH - 2.5);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - 10, boxH - 2);
  ctx.lineTo(cx, h - 1.5);
  ctx.lineTo(cx + 10, boxH - 2);
  ctx.strokeStyle = 'rgba(29, 36, 51, 0.12)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Text lines
  ctx.font = BUBBLE_FONT;
  ctx.fillStyle = '#1d2433';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const startY = padY + lineH * 0.5;
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], w / 2, startY + i * lineH, boxW - padX * 1.4);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return { texture, aspect: w / h };
}

function makeEmptyBubble(renderOrder: number): BubbleSprite {
  const material = new THREE.SpriteMaterial({
    transparent: true,
    depthTest: true,
    depthWrite: false,
    opacity: 1,
  });
  const sprite = new THREE.Sprite(material);
  sprite.visible = false;
  sprite.frustumCulled = false;
  sprite.renderOrder = renderOrder;
  return { sprite, material, texture: null, aspect: 2, expiresAt: 0, text: '' };
}

function setBubbleContent(b: BubbleSprite, text: string, now: number) {
  if (b.text !== text || !b.texture) {
    b.texture?.dispose();
    const { texture, aspect } = createBubbleTexture(text);
    b.texture = texture;
    b.aspect = aspect;
    b.material.map = texture;
    b.material.needsUpdate = true;
    b.text = text;
  }
  b.expiresAt = now + BUBBLE_DURATION_MS;
  b.material.opacity = 1;
}

function disposeBubble(b: BubbleSprite) {
  b.texture?.dispose();
  b.texture = null;
  b.material.dispose();
}

function resolveWsUrl(override?: string): string {
  if (override) return override;
  try {
    const q = new URLSearchParams(location.search).get('ws');
    if (q && (q.startsWith('ws://') || q.startsWith('wss://'))) return q;
  } catch {
    // ignore
  }
  return DEFAULT_WS_URL;
}

function isOfflineRequested(optOffline?: boolean): boolean {
  if (optOffline) return true;
  try {
    const params = new URLSearchParams(location.search);
    if (!params.has('offline')) return false;
    const v = params.get('offline');
    return v === '' || v === '1' || v === 'true';
  } catch {
    return false;
  }
}

/**
 * Real-time multiplayer client for NUS campus:
 * connects to the WebSocket server (hello / pos / appearance / chat),
 * renders smoothly interpolated remote student avatars, nameplates, and overhead speech bubbles.
 */
export class Multiplayer {
  readonly group = new THREE.Group();

  private scene: THREE.Scene;
  private opts: MultiplayerOptions;
  private wsUrl: string;
  private offline: boolean;

  private ws: WebSocket | null = null;
  private connected = false;
  private disposed = false;
  private localId: string | null = null;
  private _onlineCount = 1;
  private reconnectDelay = RECONNECT_MIN_MS;
  private reconnectTimer = 0;

  private appearance: PlayerAppearance;
  private remotes = new Map<string, RemotePlayer>();
  private localBubble: BubbleSprite;

  private lastPoseSentAt = 0;
  private lastSentX = NaN;
  private lastSentY = NaN;
  private lastSentZ = NaN;
  private lastSentYaw = NaN;
  private lastSentMode: NetworkMode = 'walk';
  private lastSentEmote: Emote = 0;
  private lastSentForm: AvatarForm = 'student';
  private lastSentWeapon: WeaponKind = 'none';
  private lastSentWanted = 0;
  private lastFxSentAt = 0;
  private lastLocalPose: LocalPose = { x: 0, y: 0, z: 0, yaw: 0, mode: 'walk', speed: 0 };
  private lastChatSentAt = 0;
  private lastAppearanceSentAt = 0;
  private pendingAppearanceTimer = 0;
  private anyRemoteVisible = false;

  private onVisibilityChange: () => void;

  constructor(scene: THREE.Scene, opts: MultiplayerOptions = {}) {
    this.scene = scene;
    this.opts = opts;
    this.wsUrl = resolveWsUrl(opts.url);
    this.offline = isOfflineRequested(opts.offline);

    const initialName = loadOrCreateName();
    this.appearance = loadOrCreateAppearance(initialName);

    this.localBubble = makeEmptyBubble(13);
    this.group.add(this.localBubble.sprite);
    this.scene.add(this.group);

    this.onVisibilityChange = () => {
      if (!document.hidden && !this.disposed && !this.offline && !this.ws) {
        this.clearReconnectTimer();
        this.connect();
      }
    };
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    if (this.offline) {
      this._onlineCount = 1;
      this.opts.onOnlineChange?.(1, false);
    } else {
      this.connect();
    }
  }

  get onlineCount(): number {
    return this._onlineCount;
  }

  get isConnected(): boolean {
    return this.connected;
  }

  get localName(): string {
    return this.appearance.name;
  }

  get localPalette(): CharacterPalette {
    return appearanceToPalette(this.appearance);
  }

  /** True when visible remote players or overhead chat bubbles need continuous frame updates. */
  get active(): boolean {
    if (!this.group.visible) return false;
    if (this.localBubble.sprite.visible) return true;
    return this.anyRemoteVisible;
  }

  setVisible(visible: boolean) {
    this.group.visible = visible;
  }

  trySetName(rawName: string): { ok: boolean; name: string; reason?: string } {
    const sanitized = sanitizeText(rawName, 24);
    if (!sanitized) {
      return { ok: false, name: this.appearance.name, reason: 'Display name cannot be empty.' };
    }
    const mod = checkModeration(sanitized);
    if (!mod.ok || mod.censored) {
      return {
        ok: false,
        name: this.appearance.name,
        reason: mod.reason || 'That display name is not allowed.',
      };
    }
    const clean = moderateDisplayName(sanitized, this.appearance.name || 'Student');
    if (clean !== this.appearance.name) {
      this.appearance = { ...this.appearance, name: clean };
      try {
        localStorage.setItem(NAME_STORAGE_KEY, clean);
        localStorage.setItem(PALETTE_STORAGE_KEY, JSON.stringify(this.appearance));
      } catch {
        // ignore
      }
      this.sendAppearanceThrottled();
    }
    return { ok: true, name: clean };
  }

  setName(rawName: string): string {
    return this.trySetName(rawName).name;
  }

  sendChat(rawText: string): { ok: boolean; reason?: string } {
    const raw = sanitizeText(rawText, CHAT_MAX_LEN);
    if (!raw) return { ok: false, reason: 'Message cannot be empty.' };

    const mod = checkModeration(raw);
    if (!mod.ok) {
      return { ok: false, reason: mod.reason || 'Message blocked by chat filter.' };
    }
    const text = mod.text ?? raw;

    const now = performance.now();
    if (now - this.lastChatSentAt < CHAT_COOLDOWN_MS) {
      return { ok: false, reason: 'Wait a moment before chatting again.' };
    }

    if (this.offline) {
      this.lastChatSentAt = now;
      setBubbleContent(this.localBubble, text, now);
      this.opts.onChat?.({
        id: this.localId ?? 'local',
        name: this.appearance.name,
        text,
        isSelf: true,
        ts: Date.now(),
      });
      this.opts.onActivity?.();
      return { ok: true };
    }

    if (!this.connected || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return { ok: false, reason: 'Offline — reconnecting to campus…' };
    }

    this.lastChatSentAt = now;
    this.sendJson({ type: 'chat', text, channel: 'campus' });
    this.opts.onActivity?.();
    return { ok: true };
  }

  sendFx(
    kind: 'smg' | 'rpg' | 'boom',
    x: number,
    y: number,
    z: number,
    dx?: number,
    dy?: number,
    dz?: number,
  ): void {
    if (this.offline || !this.connected || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    const now = performance.now();
    if (now - this.lastFxSentAt < FX_INTERVAL_MS) return;
    this.lastFxSentAt = now;

    const payload: Record<string, unknown> = {
      type: 'fx',
      kind,
      x: round2(x),
      y: round2(y),
      z: round2(z),
    };
    if (
      dx !== undefined &&
      dy !== undefined &&
      dz !== undefined &&
      Number.isFinite(dx) &&
      Number.isFinite(dy) &&
      Number.isFinite(dz)
    ) {
      const len = Math.hypot(dx, dy, dz);
      if (len > 1e-4) {
        payload.dx = round3(dx / len);
        payload.dy = round3(dy / len);
        payload.dz = round3(dz / len);
      }
    }
    this.sendJson(payload);
  }

  update(dt: number, local: LocalPose, camPos: THREE.Vector3): void {
    this.lastLocalPose = local;
    const now = performance.now();

    // 1. Send local pose to server (~10-12 Hz when moving/turning, ~0.8 Hz heartbeat when idle, immediate on form/weapon/wanted change).
    if (this.connected && this.ws && this.ws.readyState === WebSocket.OPEN) {
      const form: AvatarForm = local.form ?? 'student';
      const weapon: WeaponKind = local.weapon ?? 'none';
      const wanted = parseWanted(local.wanted ?? 0);
      const gearChanged =
        form !== this.lastSentForm || weapon !== this.lastSentWeapon || wanted !== this.lastSentWanted;
      const moved =
        !Number.isFinite(this.lastSentX) ||
        Math.abs(local.x - this.lastSentX) > 0.03 ||
        Math.abs(local.y - this.lastSentY) > 0.03 ||
        Math.abs(local.z - this.lastSentZ) > 0.03 ||
        Math.abs(shortestAngle(this.lastSentYaw, local.yaw)) > 0.03 ||
        local.mode !== this.lastSentMode ||
        emoteOf(local.speed) !== this.lastSentEmote;
      const interval = moved ? POSE_INTERVAL_MOVING_MS : POSE_INTERVAL_IDLE_MS;
      if (gearChanged || now - this.lastPoseSentAt >= interval) {
        this.lastPoseSentAt = now;
        this.lastSentX = local.x;
        this.lastSentY = local.y;
        this.lastSentZ = local.z;
        this.lastSentYaw = local.yaw;
        this.lastSentMode = local.mode;
        this.lastSentEmote = emoteOf(local.speed);
        this.lastSentForm = form;
        this.lastSentWeapon = weapon;
        this.lastSentWanted = wanted;
        this.sendJson({
          type: 'pos',
          x: round2(local.x),
          y: round2(local.y),
          z: round2(local.z),
          yaw: round2(local.yaw),
          mode: local.mode,
          speed: round2(Math.max(0, local.speed)),
          form,
          weapon,
          wanted,
        });
      }
    }

    // 2. Update local overhead speech bubble (visible in third-person walk when active).
    const showLocal =
      this.group.visible &&
      local.showLocalBubble !== false &&
      local.mode !== 'fly' &&
      now < this.localBubble.expiresAt;
    if (showLocal && this.localBubble.texture) {
      const remaining = this.localBubble.expiresAt - now;
      this.localBubble.material.opacity = remaining < BUBBLE_FADE_MS ? Math.max(0, remaining / BUBBLE_FADE_MS) : 1;
      this.localBubble.sprite.visible = true;
      const headY = local.y + (local.mode === 'bike' ? 2.24 : 2.18);
      this.localBubble.sprite.position.set(local.x, headY, local.z);
      const dist = Math.hypot(camPos.x - local.x, camPos.y - headY, camPos.z - local.z);
      const h = THREE.MathUtils.clamp(0.32 + dist * 0.022, 0.34, 1.3);
      this.localBubble.sprite.scale.set(h * this.localBubble.aspect, h, 1);
    } else {
      this.localBubble.sprite.visible = false;
    }

    // 3. Interpolate and animate remote players.
    const safeDt = Math.min(0.1, Math.max(0.001, dt));
    const posK = 1 - Math.exp(-safeDt * 10);
    const yawK = 1 - Math.exp(-safeDt * 11);
    const velK = 1 - Math.exp(-safeDt * 12);
    let anyVisible = false;

    for (const r of this.remotes.values()) {
      const prevX = r.curX;
      const prevY = r.curY;
      const prevZ = r.curZ;

      const errSq =
        (r.targetX - r.curX) * (r.targetX - r.curX) +
        (r.targetY - r.curY) * (r.targetY - r.curY) +
        (r.targetZ - r.curZ) * (r.targetZ - r.curZ);

      if (errSq > 625) {
        // Teleported > 25m: snap cleanly.
        r.curX = r.targetX;
        r.curY = r.targetY;
        r.curZ = r.targetZ;
        r.curYaw = r.targetYaw;
        r.vx = r.vy = r.vz = 0;
        r.bikeSteer = 0;
        r.bikeLean = 0;
        r.prevHeading = r.curYaw;
        const gSnap = this.resolveRemoteGround(r);
        r.character.snap(r.curX, r.curY, r.curZ, gSnap, r.curYaw);
      } else {
        r.curX += (r.targetX - r.curX) * posK;
        r.curY += (r.targetY - r.curY) * posK;
        r.curZ += (r.targetZ - r.curZ) * posK;
        r.curYaw += shortestAngle(r.curYaw, r.targetYaw) * yawK;

        const instVx = THREE.MathUtils.clamp((r.curX - prevX) / safeDt, -14, 14);
        const instVy = THREE.MathUtils.clamp((r.curY - prevY) / safeDt, -24, 24);
        const instVz = THREE.MathUtils.clamp((r.curZ - prevZ) / safeDt, -14, 14);
        r.vx += (instVx - r.vx) * velK;
        r.vy += (instVy - r.vy) * velK;
        r.vz += (instVz - r.vz) * velK;
        if (r.vx * r.vx + r.vz * r.vz < 0.002) {
          r.vx = 0;
          r.vz = 0;
        }
      }

      const dxCam = camPos.x - r.curX;
      const dyCam = camPos.y - (r.curY + 1.4);
      const dzCam = camPos.z - r.curZ;
      const dist = Math.hypot(dxCam, dyCam, dzCam);

      const isFly = r.mode === 'fly',
        isBus = r.mode === 'bus',
        isBike = r.mode === 'bike';
      const maxDist = isFly ? MAX_FLY_REMOTE_DIST : MAX_REMOTE_DIST;
      const visible = this.group.visible && dist <= maxDist;

      r.character.setVisible(visible && !isBus);
      if (!visible) {
        r.nameSprite.visible = false;
        r.bubble.sprite.visible = false;
        continue;
      }

      anyVisible = true;
      const horizSpeed = Math.hypot(r.vx, r.vz);
      const grounded = !isFly && r.mode !== 'air';
      const sprinting = grounded && !isBike && (r.mode === 'sprint' || r.netSpeed > 4.6 || horizSpeed > 4.6);

      // Gentle float bob for nearby flying players.
      r.hoverPhase += safeDt * 2.4;
      const renderY = isFly ? r.curY + Math.sin(r.hoverPhase) * 0.08 : r.curY;
      const groundY = this.resolveRemoteGround(r);

      // When stationary, turn smoothly toward their network look yaw; when moving, face travel direction.
      if (isBus) {
        this.opts.drawBus?.(r.curX, r.curY, r.curZ, r.curYaw);
      } else {
        if (horizSpeed <= 0.2) {
          r.character.facing += shortestAngle(r.character.facing, r.curYaw) * yawK;
        }

        if (isBike) {
          r.bikeWheelSpin += (horizSpeed * safeDt) / BIKE_WHEEL_RADIUS;
          const heading = horizSpeed > 0.2 ? Math.atan2(r.vx, -r.vz) : r.curYaw;
          const headingDelta = shortestAngle(r.prevHeading, heading);
          r.prevHeading = heading;
          const yawRate = THREE.MathUtils.clamp(headingDelta / safeDt, -3.5, 3.5);
          const speedFactor = THREE.MathUtils.clamp(horizSpeed / 5.0, 0, 1);
          const targetSteer = THREE.MathUtils.clamp(yawRate * 0.22, -0.45, 0.45);
          const targetLean = THREE.MathUtils.clamp(yawRate * 0.14 * speedFactor, -0.28, 0.28);
          const bikeK = 1 - Math.exp(-safeDt * 10);
          r.bikeSteer += (targetSteer - r.bikeSteer) * bikeK;
          r.bikeLean += (targetLean - r.bikeLean) * bikeK;
        } else {
          r.bikeSteer = 0;
          r.bikeLean = 0;
          r.prevHeading = r.curYaw;
        }

        r.character.emote = r.mode === 'walk' && horizSpeed < 0.2 ? emoteOf(r.netSpeed) : 0;
        r.character.update(safeDt, {
          x: r.curX,
          y: renderY,
          z: r.curZ,
          groundY,
          vx: r.vx,
          vz: r.vz,
          vy: isFly ? 0 : r.vy,
          grounded,
          sprinting,
          moveX: horizSpeed > 0.2 ? r.vx : 0,
          moveZ: horizSpeed > 0.2 ? r.vz : 0,
          biking: isBike,
          bikeSteer: isBike ? r.bikeSteer : undefined,
          bikeLean: isBike ? r.bikeLean : undefined,
          wheelSpin: isBike ? r.bikeWheelSpin : undefined,
        });
      }

      // Nameplate above head (or above bus roof while riding; lower for cat/chicken forms).
      const showName = dist <= MAX_NAMEPLATE_DIST;
      r.nameSprite.visible = showName;
      const nameY =
        renderY + (isBus ? 3.55 : r.form === 'cat' || r.form === 'chicken' ? 1.05 : isBike ? 2.08 : 2.02);
      if (showName) {
        r.nameSprite.position.set(r.curX, nameY, r.curZ);
        const nh = THREE.MathUtils.clamp(0.18 + dist * 0.011, 0.2, 0.72);
        r.nameSprite.scale.set(nh * r.nameAspect, nh, 1);
      }

      // Speech bubble stacked cleanly above nameplate.
      const showBubble = dist <= MAX_BUBBLE_DIST && now < r.bubble.expiresAt && r.bubble.texture !== null;
      if (showBubble) {
        const remaining = r.bubble.expiresAt - now;
        r.bubble.material.opacity = remaining < BUBBLE_FADE_MS ? Math.max(0, remaining / BUBBLE_FADE_MS) : 1;
        const bh = THREE.MathUtils.clamp(0.32 + dist * 0.022, 0.34, 1.45);
        const nh = showName ? THREE.MathUtils.clamp(0.18 + dist * 0.011, 0.2, 0.72) : 0;
        const bubbleY = nameY + nh * 0.55 + bh * 0.52 + 0.08;
        r.bubble.sprite.position.set(r.curX, bubbleY, r.curZ);
        r.bubble.sprite.scale.set(bh * r.bubble.aspect, bh, 1);
        r.bubble.sprite.visible = true;
      } else {
        r.bubble.sprite.visible = false;
      }
    }

    this.anyRemoteVisible = anyVisible;
  }

  dispose(): void {
    this.disposed = true;
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.clearReconnectTimer();
    if (this.pendingAppearanceTimer) {
      window.clearTimeout(this.pendingAppearanceTimer);
      this.pendingAppearanceTimer = 0;
    }
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.connected = false;
    for (const id of [...this.remotes.keys()]) {
      this.removeRemote(id);
    }
    disposeBubble(this.localBubble);
    this.scene.remove(this.group);
  }

  private resolveRemoteGround(r: RemotePlayer): number {
    if (this.opts.getGroundY) {
      const g = this.opts.getGroundY(r.curX, r.curZ, r.curY);
      if (g !== null && Number.isFinite(g)) return g;
    }
    if (r.mode === 'fly') return r.curY - 12;
    return r.curY;
  }

  private sendAppearanceThrottled() {
    if (!this.connected || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const now = performance.now();
    const wait = 520 - (now - this.lastAppearanceSentAt);
    if (wait <= 0) {
      this.lastAppearanceSentAt = now;
      this.sendJson({ type: 'appearance', appearance: this.appearance });
    } else if (!this.pendingAppearanceTimer) {
      this.pendingAppearanceTimer = window.setTimeout(() => {
        this.pendingAppearanceTimer = 0;
        this.lastAppearanceSentAt = performance.now();
        this.sendJson({ type: 'appearance', appearance: this.appearance });
      }, wait);
    }
  }

  private sendJson(obj: Record<string, unknown>) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(obj));
    } catch {
      // close handler will trigger reconnect
    }
  }

  private clearReconnectTimer() {
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = 0;
    }
  }

  private scheduleReconnect() {
    if (this.disposed || this.offline || this.reconnectTimer) return;
    const jitter = 0.85 + Math.random() * 0.3;
    const delay = Math.round(this.reconnectDelay * jitter);
    this.reconnectDelay = Math.min(RECONNECT_MAX_MS, Math.round(this.reconnectDelay * 1.8));
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = 0;
      if (!this.disposed && !this.offline && !document.hidden) {
        this.connect();
      }
    }, delay);
  }

  private connect() {
    if (this.disposed || this.offline) return;
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.wsUrl);
    } catch {
      this.setOnlineState(1, false);
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      if (this.disposed || this.ws !== ws) return;
      this.lastPoseSentAt = 0;
      this.lastSentX = NaN;
      const form: AvatarForm = this.lastLocalPose.form ?? 'student';
      const weapon: WeaponKind = this.lastLocalPose.weapon ?? 'none';
      const wanted = parseWanted(this.lastLocalPose.wanted ?? 0);
      this.lastSentForm = form;
      this.lastSentWeapon = weapon;
      this.lastSentWanted = wanted;
      this.sendJson({
        type: 'hello',
        appearance: this.appearance,
        x: round2(this.lastLocalPose.x),
        y: round2(this.lastLocalPose.y),
        z: round2(this.lastLocalPose.z),
        yaw: round2(this.lastLocalPose.yaw),
        mode: this.lastLocalPose.mode,
        form,
        weapon,
        wanted,
      });
    };

    ws.onmessage = (ev) => {
      if (this.disposed || this.ws !== ws) return;
      if (typeof ev.data !== 'string') return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(ev.data) as Record<string, unknown>;
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;
      this.handleMessage(msg);
    };

    ws.onerror = () => {
      // Suppress noisy errors during blocked/offline captures; onclose handles backoff cleanly.
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.connected = false;
      this.localId = null;
      for (const id of [...this.remotes.keys()]) {
        this.removeRemote(id);
      }
      this.setOnlineState(1, false);
      this.opts.onActivity?.();
      this.scheduleReconnect();
    };
  }

  private setOnlineState(count: number, connected: boolean) {
    const safeCount = Math.max(1, Math.round(Number.isFinite(count) ? count : 1));
    if (safeCount !== this._onlineCount || connected !== this.connected) {
      this._onlineCount = safeCount;
      this.connected = connected;
      this.opts.onOnlineChange?.(this._onlineCount, this.connected);
    }
  }

  private handleMessage(msg: Record<string, unknown>) {
    switch (msg.type) {
      case 'welcome': {
        this.reconnectDelay = RECONNECT_MIN_MS;
        this.localId = typeof msg.id === 'string' ? msg.id : null;
        const count = typeof msg.onlineCount === 'number' ? msg.onlineCount : 1;
        this.setOnlineState(count, true);

        const activeIds = new Set<string>();
        if (Array.isArray(msg.players)) {
          for (const p of msg.players as ServerPlayerFull[]) {
            if (!p || typeof p.id !== 'string' || p.id === this.localId) continue;
            activeIds.add(p.id);
            this.upsertRemote(p);
          }
        }
        for (const id of [...this.remotes.keys()]) {
          if (!activeIds.has(id)) this.removeRemote(id);
        }
        this.opts.onActivity?.();
        break;
      }

      case 'join': {
        const p = msg.player as ServerPlayerFull | undefined;
        if (typeof msg.onlineCount === 'number') {
          this.setOnlineState(msg.onlineCount, this.connected);
        }
        if (p && typeof p.id === 'string' && p.id !== this.localId) {
          this.upsertRemote(p);
          this.opts.onActivity?.();
        }
        break;
      }

      case 'leave': {
        const id = typeof msg.id === 'string' ? msg.id : '';
        if (typeof msg.onlineCount === 'number') {
          this.setOnlineState(msg.onlineCount, this.connected);
        }
        if (id && this.remotes.has(id)) {
          this.removeRemote(id);
          this.opts.onActivity?.();
        }
        break;
      }

      case 'state': {
        if (typeof msg.online === 'number') {
          this.setOnlineState(msg.online, this.connected);
        }
        if (!Array.isArray(msg.players)) break;
        const now = performance.now();
        let touched = false;
        for (const p of msg.players as ServerPlayerState[]) {
          if (!p || typeof p.id !== 'string' || p.id === this.localId) continue;
          let r = this.remotes.get(p.id);
          if (!r) {
            r = this.upsertRemote(p);
            touched = true;
          }
          const ox = r.targetX,
            oy = r.targetY,
            oz = r.targetZ,
            oyaw = r.targetYaw,
            omode = r.mode;
          if (typeof p.x === 'number' && Number.isFinite(p.x)) r.targetX = p.x;
          if (typeof p.y === 'number' && Number.isFinite(p.y)) r.targetY = p.y;
          if (typeof p.z === 'number' && Number.isFinite(p.z)) r.targetZ = p.z;
          if (typeof p.yaw === 'number' && Number.isFinite(p.yaw)) r.targetYaw = p.yaw;
          if (typeof p.mode === 'string') r.mode = p.mode;
          if (typeof p.speed === 'number' && Number.isFinite(p.speed)) r.netSpeed = p.speed;
          const gearTouched = this.applyRemoteGear(r, p);
          r.lastSeenAt = now;
          if (
            gearTouched ||
            Math.abs(r.targetX - ox) + Math.abs(r.targetY - oy) + Math.abs(r.targetZ - oz) > 0.005 ||
            Math.abs(r.targetYaw - oyaw) > 0.01 ||
            r.mode !== omode
          ) {
            touched = true;
          }
        }
        if (touched) this.opts.onActivity?.();
        break;
      }

      case 'fx': {
        const id = typeof msg.id === 'string' ? msg.id : '';
        if (id && id === this.localId) break;
        const kind = msg.kind;
        if (kind !== 'smg' && kind !== 'rpg' && kind !== 'boom') break;
        if (
          typeof msg.x !== 'number' ||
          !Number.isFinite(msg.x) ||
          typeof msg.y !== 'number' ||
          !Number.isFinite(msg.y) ||
          typeof msg.z !== 'number' ||
          !Number.isFinite(msg.z)
        ) {
          break;
        }
        const fx: RemoteFxEvent = {
          id,
          kind,
          x: msg.x,
          y: msg.y,
          z: msg.z,
        };
        if (
          typeof msg.dx === 'number' &&
          Number.isFinite(msg.dx) &&
          typeof msg.dy === 'number' &&
          Number.isFinite(msg.dy) &&
          typeof msg.dz === 'number' &&
          Number.isFinite(msg.dz)
        ) {
          fx.dx = msg.dx;
          fx.dy = msg.dy;
          fx.dz = msg.dz;
        }
        if (id && (kind === 'smg' || kind === 'rpg')) {
          const r = this.remotes.get(id);
          if (r) r.character.triggerRecoil();
        }
        this.opts.onRemoteFx?.(fx);
        this.opts.onActivity?.();
        break;
      }

      case 'chat': {
        const id = typeof msg.id === 'string' ? msg.id : '';
        const text = typeof msg.text === 'string' ? sanitizeText(msg.text, CHAT_MAX_LEN) : '';
        if (!text) break;
        const isSelf = this.localId !== null && id === this.localId;
        const rawName = typeof msg.name === 'string' ? msg.name : isSelf ? this.appearance.name : 'Student';
        const name = moderateDisplayName(rawName, 'Student');
        const now = performance.now();

        if (isSelf) {
          setBubbleContent(this.localBubble, text, now);
        } else if (id) {
          const r = this.remotes.get(id);
          if (r) setBubbleContent(r.bubble, text, now);
        }

        this.opts.onChat?.({
          id,
          name,
          text,
          isSelf,
          ts: typeof msg.ts === 'number' ? msg.ts : Date.now(),
        });
        this.opts.onActivity?.();
        break;
      }

      case 'error': {
        const message = typeof msg.message === 'string' ? msg.message : '';
        const code = typeof msg.code === 'string' ? msg.code : undefined;
        if (message && code !== 'NO_HELLO') {
          this.opts.onError?.(message, code);
        }
        break;
      }
    }
  }

  private rebuildRemoteNameplate(r: RemotePlayer) {
    r.nameTex.dispose();
    const next = createNameplateTexture(r.name, r.wanted);
    r.nameTex = next.texture;
    r.nameAspect = next.aspect;
    r.nameMat.map = next.texture;
    r.nameMat.needsUpdate = true;
  }

  private applyRemoteGear(
    r: RemotePlayer,
    p: { form?: string; weapon?: string; wanted?: number },
  ): boolean {
    let changed = false;
    if (p.form !== undefined) {
      const nextForm = parseForm(p.form);
      if (nextForm !== r.form) {
        r.form = nextForm;
        r.character.setForm(nextForm);
        changed = true;
      }
    }
    if (p.weapon !== undefined) {
      const nextWeapon = parseWeapon(p.weapon);
      if (nextWeapon !== r.weapon) {
        r.weapon = nextWeapon;
        r.character.setWeapon(nextWeapon);
        changed = true;
      }
    }
    if (p.wanted !== undefined) {
      const nextWanted = parseWanted(p.wanted);
      if (nextWanted !== r.wanted) {
        r.wanted = nextWanted;
        this.rebuildRemoteNameplate(r);
        changed = true;
      }
    }
    return changed;
  }

  private upsertRemote(p: ServerPlayerFull): RemotePlayer {
    const id = p.id;
    const rawName = p.appearance?.name ?? p.name ?? 'Student';
    const name = moderateDisplayName(rawName, 'Student');
    const pKey = paletteKeyOf(p.appearance);
    const existing = this.remotes.get(id);

    if (existing) {
      const nameChanged = existing.name !== name;
      if (nameChanged) {
        existing.name = name;
        if (p.wanted !== undefined) existing.wanted = parseWanted(p.wanted);
        this.rebuildRemoteNameplate(existing);
      }
      if (pKey && pKey !== existing.paletteKey) {
        existing.paletteKey = pKey;
        existing.character.setPalette(appearanceToPalette(p.appearance));
      }
      this.applyRemoteGear(existing, p);
      if (typeof p.x === 'number' && Number.isFinite(p.x)) existing.targetX = p.x;
      if (typeof p.y === 'number' && Number.isFinite(p.y)) existing.targetY = p.y;
      if (typeof p.z === 'number' && Number.isFinite(p.z)) existing.targetZ = p.z;
      if (typeof p.yaw === 'number' && Number.isFinite(p.yaw)) existing.targetYaw = p.yaw;
      if (typeof p.mode === 'string') existing.mode = p.mode;
      if (typeof p.speed === 'number' && Number.isFinite(p.speed)) existing.netSpeed = p.speed;
      existing.lastSeenAt = performance.now();
      return existing;
    }

    const x = typeof p.x === 'number' && Number.isFinite(p.x) ? p.x : 0;
    const y = typeof p.y === 'number' && Number.isFinite(p.y) ? p.y : 0;
    const z = typeof p.z === 'number' && Number.isFinite(p.z) ? p.z : 0;
    const yaw = typeof p.yaw === 'number' && Number.isFinite(p.yaw) ? p.yaw : 0;
    const form = parseForm(p.form);
    const weapon = parseWeapon(p.weapon);
    const wanted = parseWanted(p.wanted);

    const character = new Character(appearanceToPalette(p.appearance));
    if (form !== 'student') character.setForm(form);
    if (weapon !== 'none') character.setWeapon(weapon);
    character.snap(x, y, z, y, yaw);
    this.group.add(character.group);

    const { texture: nameTex, aspect: nameAspect } = createNameplateTexture(name, wanted);
    const nameMat = new THREE.SpriteMaterial({
      map: nameTex,
      transparent: true,
      depthTest: true,
      depthWrite: false,
    });
    const nameSprite = new THREE.Sprite(nameMat);
    nameSprite.frustumCulled = false;
    nameSprite.renderOrder = 12;
    this.group.add(nameSprite);

    const bubble = makeEmptyBubble(13);
    this.group.add(bubble.sprite);

    const remote: RemotePlayer = {
      id,
      name,
      paletteKey: pKey,
      character,
      nameSprite,
      nameMat,
      nameTex,
      nameAspect,
      bubble,
      curX: x,
      curY: y,
      curZ: z,
      curYaw: yaw,
      targetX: x,
      targetY: y,
      targetZ: z,
      targetYaw: yaw,
      vx: 0,
      vy: 0,
      vz: 0,
      mode: typeof p.mode === 'string' ? p.mode : 'walk',
      netSpeed: typeof p.speed === 'number' && Number.isFinite(p.speed) ? p.speed : 0,
      form,
      weapon,
      wanted,
      hoverPhase: Math.random() * Math.PI * 2,
      bikeWheelSpin: 0,
      bikeSteer: 0,
      bikeLean: 0,
      prevHeading: yaw,
      lastSeenAt: performance.now(),
    };
    this.remotes.set(id, remote);
    return remote;
  }

  private removeRemote(id: string) {
    const r = this.remotes.get(id);
    if (!r) return;
    this.remotes.delete(id);
    this.group.remove(r.character.group);
    this.group.remove(r.nameSprite);
    this.group.remove(r.bubble.sprite);
    r.character.dispose();
    r.nameTex.dispose();
    r.nameMat.dispose();
    disposeBubble(r.bubble);
  }
}
