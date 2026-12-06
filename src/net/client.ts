import * as THREE from 'three';
import { API_SERVER_URL, WS_SERVER_URL, defaultAppearance } from '../constants';
import { createCharacterMesh } from '../player/avatar';
import { checkModeration } from './moderation';
import type {
  CharacterRig,
  LeaderboardEntry,
  MoveMode,
  PlayerAppearance,
  RemotePlayer,
  TagState,
  TerrainQuery,
  WorldNote,
} from '../types';

export interface MultiplayerCallbacks {
  getLocalPose: () => {
    x: number;
    y: number;
    z: number;
    yaw: number;
    mode: MoveMode;
    speed: number;
  };
  getAppearance: () => PlayerAppearance;
  onOnlineCount?: (count: number) => void;
  onToast?: (msg: string, accent?: 'info' | 'orange' | 'green') => void;
  onInputFocusChange?: (focused: boolean) => void;
}

type ChatChannel = 'campus' | 'bubble';

interface RemoteEntity {
  data: RemotePlayer;
  group: THREE.Group;
  rig: CharacterRig;
  nameSprite: THREE.Sprite;
  nameMat: THREE.SpriteMaterial;
  bubbleSprite: THREE.Sprite;
  bubbleMat: THREE.SpriteMaterial;
  itSprite: THREE.Sprite;
  itMat: THREE.SpriteMaterial;
  itRing: THREE.Mesh;
  itRingMat: THREE.MeshBasicMaterial;
  curX: number;
  curY: number;
  curZ: number;
  curYaw: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  bubbleText: string;
  bubbleUntil: number;
  lastNameKey: string;
}

interface WorldNoteEntity {
  note: WorldNote;
  isMine: boolean;
  group: THREE.Group;
  pinMesh: THREE.Mesh;
  pinMat: THREE.MeshStandardMaterial;
  dotMesh: THREE.Mesh;
  dotMat: THREE.MeshBasicMaterial;
  cardMesh: THREE.Mesh;
  cardMat: THREE.MeshStandardMaterial;
  sprite: THREE.Sprite;
  spriteMat: THREE.SpriteMaterial;
  baseY: number;
  phase: number;
}

interface ChatLogItem {
  id: string;
  name: string;
  text: string;
  channel: ChatChannel | 'system';
  ts: number;
}

const LEADERBOARD_STORAGE_KEY = 'nus-sim.leaderboard.v1';
const LOCAL_NOTES_STORAGE_KEY = 'nus-sim.local-notes.v1';
const STYLE_ELEMENT_ID = 'nus-mp-styles';
const POS_SEND_INTERVAL = 1 / 12; // ~12Hz
const BUBBLE_DURATION_MS = 6500;
const CHAT_HISTORY_LIMIT = 45;
const TAG_CHALLENGE_RANGE = 25;

// --- Standalone Leaderboard API (with localStorage fallback) ---

function readLocalLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(LEADERBOARD_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (e): e is LeaderboardEntry =>
          Boolean(e) &&
          typeof e.name === 'string' &&
          Number.isFinite(Number(e.ms)) &&
          Number(e.ms) > 0
      )
      .map((e) => ({
        id: typeof e.id === 'string' ? e.id : undefined,
        name: String(e.name).slice(0, 24),
        ms: Math.round(Number(e.ms)),
        funMode: Boolean(e.funMode),
        createdAt: Number.isFinite(Number(e.createdAt)) ? Number(e.createdAt) : Date.now(),
      }))
      .sort((a, b) => a.ms - b.ms || a.createdAt - b.createdAt)
      .slice(0, 50);
  } catch {
    return [];
  }
}

function writeLocalLeaderboard(entries: LeaderboardEntry[]): void {
  try {
    localStorage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(entries.slice(0, 50)));
  } catch {
    // ignore storage errors
  }
}

function normalizeLeaderboardResponse(data: unknown): LeaderboardEntry[] {
  const arr = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { entries?: unknown }).entries)
      ? (data as { entries: unknown[] }).entries
      : [];
  return arr
    .filter(
      (e): e is Record<string, unknown> =>
        Boolean(e) && typeof e === 'object' && typeof (e as Record<string, unknown>).name === 'string'
    )
    .map((e) => ({
      id: typeof e.id === 'string' ? e.id : undefined,
      name: String(e.name).slice(0, 24),
      ms: Math.round(Number(e.ms) || 0),
      funMode: Boolean(e.funMode),
      createdAt: Number.isFinite(Number(e.createdAt)) ? Number(e.createdAt) : Date.now(),
    }))
    .filter((e) => e.ms > 0)
    .sort((a, b) => a.ms - b.ms || a.createdAt - b.createdAt)
    .slice(0, 50);
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${API_SERVER_URL}/api/leaderboard`, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const entries = normalizeLeaderboardResponse(data);
    writeLocalLeaderboard(entries);
    return entries;
  } catch {
    return readLocalLeaderboard();
  } finally {
    window.clearTimeout(timer);
  }
}

export async function submitLeaderboard(
  name: string,
  ms: number,
  funMode: boolean
): Promise<LeaderboardEntry[]> {
  const cleanName = name.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 24) || 'Student';
  const cleanMs = Math.round(ms);

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${API_SERVER_URL}/api/leaderboard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: cleanName, ms: cleanMs, funMode: Boolean(funMode) }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const entries = normalizeLeaderboardResponse(data);
    writeLocalLeaderboard(entries);
    return entries;
  } catch {
    const local = readLocalLeaderboard();
    local.push({
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName,
      ms: cleanMs,
      funMode: Boolean(funMode),
      createdAt: Date.now(),
    });
    local.sort((a, b) => a.ms - b.ms || a.createdAt - b.createdAt);
    const trimmed = local.slice(0, 50);
    writeLocalLeaderboard(trimmed);
    return trimmed;
  } finally {
    window.clearTimeout(timer);
  }
}

// --- Canvas Sprite Helpers ---

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (!current) {
      // Break long single word
      let chunk = word;
      while (chunk.length > 1 && ctx.measureText(chunk + '…').width > maxWidth) {
        chunk = chunk.slice(0, -1);
      }
      lines.push(chunk);
      current = '';
      if (lines.length >= maxLines) break;
    } else {
      lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.length > 0) {
    const last = lines[maxLines - 1];
    if (ctx.measureText(last).width > maxWidth) {
      let trimmed = last;
      while (trimmed.length > 1 && ctx.measureText(trimmed + '…').width > maxWidth) {
        trimmed = trimmed.slice(0, -1);
      }
      lines[maxLines - 1] = `${trimmed}…`;
    }
  }
  return lines.length ? lines : [''];
}

function createNameplateTexture(name: string, faculty?: string): {
  texture: THREE.CanvasTexture;
  aspect: number;
} {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const label = name.slice(0, 24) || 'Student';
  const sub = faculty ? faculty.slice(0, 20) : '';

  ctx.font = '600 26px Inter, system-ui, -apple-system, sans-serif';
  const nameW = ctx.measureText(label).width;
  ctx.font = '500 17px Inter, system-ui, -apple-system, sans-serif';
  const subW = sub ? ctx.measureText(sub).width : 0;

  const padX = 24;
  const w = Math.max(160, Math.ceil(Math.max(nameW, subW) + padX * 2));
  const h = sub ? 78 : 54;
  canvas.width = w;
  canvas.height = h;

  ctx.clearRect(0, 0, w, h);
  drawRoundedRect(ctx, 4, 4, w - 8, h - 8, 16);
  ctx.fillStyle = 'rgba(9, 17, 32, 0.78)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 26px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(label, w / 2, sub ? 27 : h / 2 + 1);

  if (sub) {
    ctx.font = '500 17px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#f6ad55';
    ctx.fillText(sub, w / 2, 54);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, aspect: w / h };
}

function createBubbleTexture(text: string): { texture: THREE.CanvasTexture; aspect: number } {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const maxTextW = 360;
  ctx.font = '500 24px Inter, system-ui, -apple-system, sans-serif';
  const lines = wrapTextLines(ctx, text.slice(0, 160), maxTextW, 4);

  let widest = 96;
  for (const line of lines) {
    widest = Math.max(widest, ctx.measureText(line).width);
  }

  const padX = 24;
  const padY = 16;
  const lineH = 31;
  const tailH = 16;
  const w = Math.ceil(widest + padX * 2 + 8);
  const boxH = Math.ceil(lines.length * lineH + padY * 2);
  const h = boxH + tailH + 6;
  canvas.width = w;
  canvas.height = h;

  ctx.clearRect(0, 0, w, h);
  drawRoundedRect(ctx, 4, 4, w - 8, boxH, 18);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(0, 61, 124, 0.35)';
  ctx.stroke();

  // Speech pointer triangle
  ctx.beginPath();
  ctx.moveTo(w / 2 - 12, boxH + 3);
  ctx.lineTo(w / 2 + 12, boxH + 3);
  ctx.lineTo(w / 2, boxH + tailH + 2);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.fill();

  ctx.font = '500 24px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, idx) => {
    ctx.fillText(line, w / 2, 4 + padY + lineH * (idx + 0.5));
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, aspect: w / h };
}

function createItBadgeTexture(): { texture: THREE.CanvasTexture; aspect: number } {
  const canvas = document.createElement('canvas');
  const w = 156;
  const h = 68;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#ff512f');
  grad.addColorStop(1, '#ef7c00');

  drawRoundedRect(ctx, 6, 6, w - 12, h - 12, 20);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#fff5eb';
  ctx.stroke();

  ctx.font = '800 32px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('IT!', w / 2, h / 2 + 1);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, aspect: w / h };
}

function createStickyNoteTexture(note: WorldNote, isMine: boolean): {
  texture: THREE.CanvasTexture;
  aspect: number;
} {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const w = 360;
  ctx.font = '500 22px Inter, system-ui, -apple-system, sans-serif';
  const lines = wrapTextLines(ctx, note.text, w - 44, 4);
  const lineH = 29;
  const headerH = 40;
  const footerH = isMine ? 24 : 12;
  const h = Math.max(124, headerH + lines.length * lineH + footerH + 18);
  canvas.width = w;
  canvas.height = h;

  // Drop shadow feel via subtle border
  drawRoundedRect(ctx, 6, 6, w - 12, h - 12, 14);
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#fff7bd');
  grad.addColorStop(1, '#ffe680');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = isMine ? '#ef7c00' : 'rgba(180, 130, 20, 0.55)';
  ctx.stroke();

  // Top tape bar
  ctx.fillStyle = 'rgba(0, 61, 124, 0.14)';
  ctx.fillRect(w / 2 - 42, 2, 84, 10);

  // Author header
  ctx.font = '700 18px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#003D7C';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(note.author.slice(0, 24), 22, 30);

  if (isMine) {
    ctx.font = '600 14px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#c05600';
    ctx.textAlign = 'right';
    ctx.fillText('yours · [N] to manage', w - 22, 30);
  }

  // Body text
  ctx.font = '500 22px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#1e293b';
  ctx.textAlign = 'left';
  lines.forEach((line, idx) => {
    ctx.fillText(line, 22, headerH + 16 + idx * lineH);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, aspect: w / h };
}

function formatCountdown(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

// --- Stylesheet Injection ---

function injectStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ELEMENT_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ELEMENT_ID;
  style.textContent = `
.nus-mp-root {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 25;
  font-family: 'Inter', system-ui, -apple-system, sans-serif;
  color: #f1f5f9;
}

/* Bottom-left Chat Stack */
.nus-mp-chat-wrap {
  position: fixed;
  left: 16px;
  bottom: 44px;
  width: min(360px, calc(100vw - 32px));
  display: flex;
  flex-direction: column;
  gap: 8px;
  pointer-events: none;
}

.nus-mp-chat-log {
  display: flex;
  flex-direction: column;
  gap: 5px;
  max-height: 176px;
  overflow-y: auto;
  padding: 8px 10px;
  border-radius: 14px;
  background: rgba(8, 16, 32, 0.56);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.1);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
  transition: opacity 0.3s ease, background 0.2s ease;
  opacity: 0;
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.2) transparent;
}

.nus-mp-chat-log.has-messages {
  opacity: 0.78;
}

.nus-mp-chat-log.active {
  opacity: 1;
  background: rgba(8, 16, 32, 0.78);
  pointer-events: auto;
}

.nus-mp-chat-msg {
  font-size: 12.5px;
  line-height: 1.38;
  word-break: break-word;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
}

.nus-mp-chat-tag {
  display: inline-block;
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 1px 5px;
  border-radius: 5px;
  margin-right: 5px;
  vertical-align: 1px;
}

.nus-mp-chat-tag.bubble {
  background: rgba(239, 124, 0, 0.28);
  color: #ffb966;
  border: 1px solid rgba(239, 124, 0, 0.45);
}

.nus-mp-chat-tag.campus {
  background: rgba(56, 130, 246, 0.24);
  color: #93c5fd;
  border: 1px solid rgba(96, 165, 250, 0.32);
}

.nus-mp-chat-author {
  font-weight: 600;
  color: #fff;
  margin-right: 5px;
}

.nus-mp-chat-system {
  color: #94a3b8;
  font-style: italic;
}

.nus-mp-chat-bar {
  display: none;
  align-items: center;
  gap: 6px;
  padding: 6px;
  border-radius: 13px;
  background: rgba(8, 16, 32, 0.88);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.18);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.4);
  pointer-events: auto;
}

.nus-mp-chat-bar.open {
  display: flex;
}

.nus-mp-channel-btn {
  flex-shrink: 0;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(0, 61, 124, 0.55);
  color: #e2e8f0;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  padding: 6px 9px;
  border-radius: 9px;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.nus-mp-channel-btn.bubble {
  background: rgba(239, 124, 0, 0.45);
  border-color: rgba(239, 124, 0, 0.7);
  color: #fff7ed;
}

.nus-mp-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: #f8fafc;
  font-family: inherit;
  font-size: 13px;
  padding: 5px 4px;
}

.nus-mp-input::placeholder {
  color: rgba(148, 163, 184, 0.75);
}

.nus-mp-send-btn {
  flex-shrink: 0;
  border: none;
  background: #EF7C00;
  color: #fff;
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  padding: 6px 11px;
  border-radius: 9px;
  cursor: pointer;
}

.nus-mp-send-btn:hover {
  background: #ff8c1a;
}

/* Sticky Note Composer */
.nus-mp-note-modal {
  position: fixed;
  left: 50%;
  bottom: 84px;
  transform: translateX(-50%);
  width: min(380px, calc(100vw - 32px));
  display: none;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
  border-radius: 16px;
  background: rgba(10, 18, 34, 0.9);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  border: 1px solid rgba(255, 229, 127, 0.35);
  box-shadow: 0 18px 44px rgba(0, 0, 0, 0.5);
  pointer-events: auto;
}

.nus-mp-note-modal.open {
  display: flex;
}

.nus-mp-note-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  font-weight: 600;
  color: #fde68a;
}

.nus-mp-note-count {
  font-size: 11px;
  font-weight: 500;
  color: #94a3b8;
}

.nus-mp-note-textarea {
  width: 100%;
  box-sizing: border-box;
  resize: none;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 247, 189, 0.1);
  color: #fffbeb;
  font-family: inherit;
  font-size: 13px;
  line-height: 1.4;
  padding: 9px 11px;
  outline: none;
}

.nus-mp-note-textarea:focus {
  border-color: rgba(253, 224, 71, 0.65);
}

.nus-mp-note-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.nus-mp-btn-ghost {
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.06);
  color: #cbd5e1;
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  padding: 6px 12px;
  border-radius: 9px;
  cursor: pointer;
}

.nus-mp-btn-ghost:hover {
  background: rgba(255, 255, 255, 0.14);
}

.nus-mp-btn-danger {
  border: 1px solid rgba(248, 113, 113, 0.45);
  background: rgba(220, 38, 38, 0.25);
  color: #fecaca;
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  padding: 6px 11px;
  border-radius: 9px;
  cursor: pointer;
}

.nus-mp-btn-danger:hover {
  background: rgba(220, 38, 38, 0.42);
}

.nus-mp-note-nearby {
  display: none;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 10px;
  background: rgba(239, 68, 68, 0.12);
  border: 1px solid rgba(248, 113, 113, 0.28);
  font-size: 12px;
  color: #fecaca;
}

.nus-mp-note-nearby.visible {
  display: flex;
}

.nus-mp-note-nearby-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}

/* Top-center Tag Banners */
.nus-mp-tag-stack {
  position: fixed;
  top: 66px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  width: min(420px, calc(100vw - 32px));
  pointer-events: none;
}

.nus-mp-banner {
  display: none;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  box-sizing: border-box;
  padding: 10px 14px;
  border-radius: 14px;
  background: rgba(10, 18, 34, 0.86);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.16);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.42);
  pointer-events: auto;
  font-size: 13px;
}

.nus-mp-banner.open {
  display: flex;
}

.nus-mp-banner.is-it {
  border-color: rgba(255, 87, 34, 0.72);
  background: linear-gradient(135deg, rgba(124, 24, 12, 0.9), rgba(24, 16, 30, 0.9));
}

.nus-mp-banner.not-it {
  border-color: rgba(56, 189, 248, 0.55);
  background: linear-gradient(135deg, rgba(8, 38, 72, 0.9), rgba(10, 18, 34, 0.9));
}

.nus-mp-banner-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.nus-mp-banner-title {
  font-weight: 700;
  font-size: 13px;
  display: flex;
  align-items: center;
  gap: 7px;
}

.nus-mp-banner-sub {
  font-size: 11.5px;
  color: #cbd5e1;
}

.nus-mp-banner-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.nus-mp-pulse {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #ff5722;
  box-shadow: 0 0 10px #ff5722;
  animation: nus-mp-pulse-kf 1s infinite ease-in-out;
}

@keyframes nus-mp-pulse-kf {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.4); opacity: 0.65; }
}

.nus-mp-timer-pill {
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  font-size: 13px;
  padding: 4px 8px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.12);
  color: #fff;
}

.nus-mp-btn-accept {
  border: none;
  background: #16a34a;
  color: #fff;
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  padding: 6px 11px;
  border-radius: 9px;
  cursor: pointer;
}

.nus-mp-btn-accept:hover {
  background: #22c55e;
}

.nus-mp-btn-orange {
  border: none;
  background: #EF7C00;
  color: #fff;
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  padding: 6px 11px;
  border-radius: 9px;
  cursor: pointer;
}

.nus-mp-btn-orange:hover {
  background: #ff8c1a;
}
`;
  document.head.appendChild(style);
}

// --- Main MultiplayerClient Class ---

export class MultiplayerClient {
  private readonly scene: THREE.Scene;
  private readonly uiContainer: HTMLElement;
  private readonly terrain: TerrainQuery;
  private readonly callbacks: MultiplayerCallbacks;

  private ws: WebSocket | null = null;
  private connected = false;
  private hasEverConnected = false;
  private disposed = false;
  private reconnectDelay = 1500;
  private reconnectTimer: number | null = null;

  private localId: string | null = null;
  private onlineCount = 0;

  private readonly remoteGroup = new THREE.Group();
  private readonly notesGroup = new THREE.Group();
  private readonly remotes = new Map<string, RemoteEntity>();
  private readonly notes = new Map<string, WorldNoteEntity>();
  private readonly myNoteIds = new Set<string>();

  // Shared geometries for notes & rings
  private readonly notePinGeo = new THREE.CylinderGeometry(0.024, 0.024, 1.0, 6);
  private readonly noteDotGeo = new THREE.CircleGeometry(0.16, 12);
  private readonly noteCardGeo = new THREE.BoxGeometry(0.4, 0.4, 0.03);
  private readonly itRingGeo = new THREE.RingGeometry(0.55, 0.78, 28);

  // Sync timers
  private elapsed = 0;
  private posSendAccum = 0;
  private lastSentPose = { x: NaN, y: NaN, z: NaN, yaw: NaN, mode: '' as string, speed: -1 };
  private lastSentAt = 0;
  private lastTagUiUpdate = 0;

  // Chat state
  private chatOpen = false;
  private chatChannel: ChatChannel = 'campus';
  private chatLog: ChatLogItem[] = [];

  // Note composer state
  private noteOpen = false;
  private nearbyOwnNoteId: string | null = null;

  // Tag state
  private tagState: TagState = {
    active: false,
    itId: null,
    itName: null,
    players: [],
    endsAt: 0,
    pendingInviteFrom: null,
  };
  private tagImmuneUntil = 0;
  private inviteExpiresAt = 0;
  private challengePromptTarget: RemotePlayer | null = null;
  private challengePromptUntil = 0;

  // DOM elements
  private rootEl!: HTMLDivElement;
  private chatLogEl!: HTMLDivElement;
  private chatBarEl!: HTMLDivElement;
  private channelBtnEl!: HTMLButtonElement;
  private chatInputEl!: HTMLInputElement;
  private noteModalEl!: HTMLDivElement;
  private noteTextareaEl!: HTMLTextAreaElement;
  private noteCountEl!: HTMLSpanElement;
  private noteNearbyEl!: HTMLDivElement;
  private noteNearbyTextEl!: HTMLSpanElement;
  private noteOfflineHintEl!: HTMLSpanElement;

  private challengeBannerEl!: HTMLDivElement;
  private challengeTitleEl!: HTMLDivElement;
  private inviteBannerEl!: HTMLDivElement;
  private inviteTitleEl!: HTMLDivElement;
  private activeTagBannerEl!: HTMLDivElement;
  private activeTagTitleEl!: HTMLDivElement;
  private activeTagSubEl!: HTMLDivElement;
  private activeTagTimerEl!: HTMLSpanElement;

  private lastInputFocused = false;

  constructor(
    scene: THREE.Scene,
    uiContainer: HTMLElement,
    terrain: TerrainQuery,
    callbacks: MultiplayerCallbacks
  ) {
    this.scene = scene;
    this.uiContainer = uiContainer;
    this.terrain = terrain;
    this.callbacks = callbacks;

    this.remoteGroup.name = 'multiplayer-remotes';
    this.notesGroup.name = 'multiplayer-notes';
    this.scene.add(this.remoteGroup);
    this.scene.add(this.notesGroup);

    injectStyles();
    this.buildUI();
    this.loadLocalOfflineNotes();
  }

  // --- Public API ---

  public connect(): void {
    if (this.disposed) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.clearReconnectTimer();

    let ws: WebSocket;
    try {
      ws = new WebSocket(WS_SERVER_URL);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.addEventListener('open', () => {
      if (this.disposed || this.ws !== ws) {
        ws.close();
        return;
      }
      this.connected = true;
      const reconnecting = this.hasEverConnected;
      this.hasEverConnected = true;
      this.reconnectDelay = 1500;

      const pose = this.callbacks.getLocalPose();
      const appearance = this.callbacks.getAppearance();
      this.sendPacket({
        type: 'hello',
        appearance,
        x: pose.x,
        y: pose.y,
        z: pose.z,
        yaw: pose.yaw,
        mode: pose.mode,
      });

      if (reconnecting) {
        this.callbacks.onToast?.('Reconnected to NUS campus server', 'green');
      }
    });

    ws.addEventListener('message', (ev) => {
      if (this.disposed || this.ws !== ws) return;
      if (typeof ev.data !== 'string') return;
      try {
        const msg = JSON.parse(ev.data);
        if (msg && typeof msg === 'object' && typeof msg.type === 'string') {
          this.handleMessage(msg);
        }
      } catch {
        // ignore malformed frames
      }
    });

    ws.addEventListener('close', () => {
      if (this.ws !== ws) return;
      const wasConnected = this.connected;
      this.connected = false;
      this.ws = null;
      this.localId = null;
      this.setOnlineCount(0);
      this.clearAllRemotes();
      this.resetTagState();

      if (wasConnected && !this.disposed) {
        this.callbacks.onToast?.('Disconnected from campus server — retrying…', 'info');
      }
      if (!this.disposed) {
        this.scheduleReconnect();
      }
    });

    ws.addEventListener('error', () => {
      // close event handles reconnect gracefully without spamming errors
    });
  }

  public sendAppearance(app: PlayerAppearance): void {
    if (!this.connected) return;
    this.sendPacket({ type: 'appearance', appearance: app });
  }

  public openChat(): void {
    if (this.disposed) return;
    if (this.noteOpen) this.closeNotePrompt();
    if (this.chatOpen) {
      this.chatInputEl.focus();
      return;
    }
    this.chatOpen = true;
    this.chatBarEl.classList.add('open');
    this.chatLogEl.classList.add('active');
    this.syncInputFocus();
    this.chatInputEl.focus();
    this.chatLogEl.scrollTop = this.chatLogEl.scrollHeight;
  }

  public openNotePrompt(): void {
    if (this.disposed) return;
    if (this.chatOpen) this.closeChat();
    if (this.noteOpen) {
      this.noteTextareaEl.focus();
      return;
    }

    const pose = this.callbacks.getLocalPose();
    const nearbyOwn = this.findNearestOwnNote(pose.x, pose.z, 4.5);
    this.nearbyOwnNoteId = nearbyOwn ? nearbyOwn.note.id : null;
    if (nearbyOwn) {
      this.noteNearbyTextEl.textContent = `Nearby note: "${nearbyOwn.note.text}"`;
      this.noteNearbyEl.classList.add('visible');
    } else {
      this.noteNearbyEl.classList.remove('visible');
    }

    this.noteOfflineHintEl.textContent = this.connected
      ? 'Visible to all students on campus (3m spacing)'
      : 'Offline mode — saved locally on this device';

    this.noteTextareaEl.value = '';
    this.noteCountEl.textContent = '0 / 120';
    this.noteOpen = true;
    this.noteModalEl.classList.add('open');
    this.syncInputFocus();
    this.noteTextareaEl.focus();
  }

  public triggerTag(): void {
    if (this.disposed) return;

    // 1. Accept pending invite immediately if one is waiting
    if (this.tagState.pendingInviteFrom) {
      this.acceptPendingInvite();
      return;
    }

    if (!this.connected) {
      this.callbacks.onToast?.('Campus server offline — connect to play Tag', 'info');
      return;
    }

    // 2. If challenge prompt is already open for a target, pressing T again confirms it!
    if (this.challengePromptTarget && Date.now() < this.challengePromptUntil) {
      const target = this.challengePromptTarget;
      this.closeChallengePrompt();
      this.sendTagChallenge(target);
      return;
    }

    const pose = this.callbacks.getLocalPose();
    const nearest = this.getNearestPlayer(pose.x, pose.z, TAG_CHALLENGE_RANGE);

    if (!nearest) {
      const anyNearest = this.getNearestPlayer(pose.x, pose.z);
      if (anyNearest) {
        const dist = Math.round(Math.hypot(anyNearest.x - pose.x, anyNearest.z - pose.z));
        this.callbacks.onToast?.(
          `Move closer to ${anyNearest.name} (${dist}m away) to challenge to Tag`,
          'info'
        );
      } else {
        this.callbacks.onToast?.('No other students on campus to challenge yet', 'info');
      }
      return;
    }

    // Show non-blocking Tag challenge prompt banner
    this.challengePromptTarget = nearest;
    this.challengePromptUntil = Date.now() + 9000;
    const dist = Math.round(Math.hypot(nearest.x - pose.x, nearest.z - pose.z));
    this.challengeTitleEl.textContent = `Challenge ${nearest.name} (${dist}m) to Campus Tag?`;
    this.challengeBannerEl.classList.add('open');
  }

  public getRemotePlayers(): RemotePlayer[] {
    const out: RemotePlayer[] = [];
    for (const ent of this.remotes.values()) {
      out.push({
        ...ent.data,
        x: ent.curX,
        y: ent.curY,
        z: ent.curZ,
        yaw: ent.curYaw,
        chatText: ent.bubbleUntil > Date.now() ? ent.bubbleText : undefined,
        chatUntil: ent.bubbleUntil > Date.now() ? ent.bubbleUntil : undefined,
      });
    }
    return out;
  }

  public getOnlineCount(): number {
    return this.onlineCount;
  }

  public getNearestPlayer(x: number, z: number, maxDist?: number): RemotePlayer | null {
    let best: RemoteEntity | null = null;
    let bestDistSq = maxDist !== undefined ? maxDist * maxDist : Infinity;

    for (const ent of this.remotes.values()) {
      const dx = ent.curX - x;
      const dz = ent.curZ - z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = ent;
      }
    }

    if (!best) return null;
    return {
      ...best.data,
      x: best.curX,
      y: best.curY,
      z: best.curZ,
      yaw: best.curYaw,
    };
  }

  public isInputOpen(): boolean {
    return this.chatOpen || this.noteOpen;
  }

  public fetchLeaderboard(): Promise<LeaderboardEntry[]> {
    return fetchLeaderboard();
  }

  public submitLeaderboard(name: string, ms: number, funMode: boolean): Promise<LeaderboardEntry[]> {
    return submitLeaderboard(name, ms, funMode);
  }

  public update(dt: number, isRaining: boolean): void {
    if (this.disposed) return;
    const clampedDt = Math.min(Math.max(dt, 0), 0.1);
    this.elapsed += clampedDt;
    const now = Date.now();
    const pose = this.callbacks.getLocalPose();

    // 1. Send local pose at ~12Hz when connected
    if (this.connected) {
      this.posSendAccum += clampedDt;
      if (this.posSendAccum >= POS_SEND_INTERVAL) {
        this.posSendAccum = 0;
        const moved =
          Math.abs(pose.x - this.lastSentPose.x) > 0.02 ||
          Math.abs(pose.y - this.lastSentPose.y) > 0.02 ||
          Math.abs(pose.z - this.lastSentPose.z) > 0.02 ||
          Math.abs(pose.yaw - this.lastSentPose.yaw) > 0.02 ||
          pose.mode !== this.lastSentPose.mode ||
          Math.abs(pose.speed - this.lastSentPose.speed) > 0.15;

        if (moved || now - this.lastSentAt > 2000) {
          this.sendPacket({
            type: 'pos',
            x: Math.round(pose.x * 100) / 100,
            y: Math.round(pose.y * 100) / 100,
            z: Math.round(pose.z * 100) / 100,
            yaw: Math.round(pose.yaw * 100) / 100,
            mode: pose.mode,
            speed: Math.round(pose.speed * 100) / 100,
          });
          this.lastSentPose = { ...pose };
          this.lastSentAt = now;
        }
      }
    }

    // 2. Interpolate and animate remote players
    const alpha = 1 - Math.exp(-12 * clampedDt);
    for (const ent of this.remotes.values()) {
      const dx = ent.targetX - ent.curX;
      const dy = ent.targetY - ent.curY;
      const dz = ent.targetZ - ent.curZ;
      if (dx * dx + dy * dy + dz * dz > 45 * 45) {
        ent.curX = ent.targetX;
        ent.curY = ent.targetY;
        ent.curZ = ent.targetZ;
        ent.curYaw = ent.targetYaw;
      } else {
        ent.curX += dx * alpha;
        ent.curY += dy * alpha;
        ent.curZ += dz * alpha;
        let dyaw = ((ent.targetYaw - ent.curYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (dyaw < -Math.PI) dyaw += Math.PI * 2;
        ent.curYaw += dyaw * alpha;
      }

      ent.group.position.set(ent.curX, ent.curY, ent.curZ);
      ent.rig.root.rotation.y = ent.curYaw;

      const mode = ent.data.mode;
      const grounded = mode !== 'air' && mode !== 'glide' && mode !== 'swing' && mode !== 'climb';
      ent.rig.update(clampedDt, {
        speed: ent.data.speed,
        mode,
        grounded,
        raining: isRaining,
      });

      // Overhead chat bubble fade
      const bubbleRemaining = ent.bubbleUntil - now;
      const bubbleActive = bubbleRemaining > 0 && ent.bubbleText.length > 0;
      ent.bubbleSprite.visible = bubbleActive;
      if (bubbleActive) {
        ent.bubbleMat.opacity = bubbleRemaining < 800 ? Math.max(0, bubbleRemaining / 800) : 1;
      }

      // Glowing IT! badge & pulsing ground ring
      const isIt = Boolean(ent.data.isIt);
      ent.itSprite.visible = isIt;
      ent.itRing.visible = isIt;
      if (isIt) {
        const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 6.5);
        ent.itSprite.position.y = (bubbleActive ? 3.35 : 2.68) + pulse * 0.12;
        const ringScale = 1 + pulse * 0.22;
        ent.itRing.scale.set(ringScale, ringScale, 1);
        ent.itRingMat.opacity = 0.55 + pulse * 0.35;
      }
    }

    // 3. Animate & distance-cull 3D sticky notes
    for (const ent of this.notes.values()) {
      const dx = ent.note.x - pose.x;
      const dz = ent.note.z - pose.z;
      const distSq = dx * dx + dz * dz;

      if (distSq > 85 * 85) {
        ent.group.visible = false;
        continue;
      }
      ent.group.visible = true;

      const bob = Math.sin(this.elapsed * 2.1 + ent.phase) * 0.07;
      ent.cardMesh.position.y = 1.15 + bob;
      ent.cardMesh.rotation.y += clampedDt * 0.6;
      ent.sprite.position.y = 1.72 + bob;

      if (distSq < 22 * 22) {
        ent.sprite.visible = true;
        const dist = Math.sqrt(distSq);
        ent.spriteMat.opacity = dist > 16 ? Math.max(0, 1 - (dist - 16) / 6) : 1;
      } else {
        ent.sprite.visible = false;
      }
    }

    // 4. Tag UI timers (throttled ~4Hz)
    if (now - this.lastTagUiUpdate >= 250) {
      this.lastTagUiUpdate = now;

      if (this.challengePromptTarget && now >= this.challengePromptUntil) {
        this.closeChallengePrompt();
      }
      if (this.tagState.pendingInviteFrom && now >= this.inviteExpiresAt) {
        this.tagState.pendingInviteFrom = null;
        this.inviteBannerEl.classList.remove('open');
      }
      if (this.tagState.active) {
        this.renderActiveTagBanner(now);
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.clearReconnectTimer();

    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }

    if (this.lastInputFocused) {
      this.lastInputFocused = false;
      this.callbacks.onInputFocusChange?.(false);
    }

    this.clearAllRemotes();
    this.clearAllNotes();

    this.scene.remove(this.remoteGroup);
    this.scene.remove(this.notesGroup);

    this.notePinGeo.dispose();
    this.noteDotGeo.dispose();
    this.noteCardGeo.dispose();
    this.itRingGeo.dispose();

    this.rootEl.remove();
  }

  // --- Network Helpers ---

  private sendPacket(payload: Record<string, unknown>): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.reconnectTimer !== null) return;
    const delay = this.reconnectDelay;
    this.reconnectDelay = Math.min(20_000, Math.round(this.reconnectDelay * 1.6));
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private setOnlineCount(count: number): void {
    const next = Math.max(0, Math.floor(count));
    if (next !== this.onlineCount) {
      this.onlineCount = next;
      this.callbacks.onOnlineCount?.(next);
    }
  }

  // --- Incoming Message Handling ---

  private handleMessage(msg: Record<string, unknown>): void {
    switch (msg.type) {
      case 'welcome': {
        this.localId = typeof msg.id === 'string' ? msg.id : null;
        this.setOnlineCount(Number(msg.onlineCount) || 1);

        // Replace remote players
        this.clearAllRemotes();
        if (Array.isArray(msg.players)) {
          for (const raw of msg.players) {
            this.upsertRemotePlayer(raw as Record<string, unknown>, true);
          }
        }

        // Replace notes with server authoritative campus notes
        this.clearAllNotes();
        if (Array.isArray(msg.notes)) {
          for (const raw of msg.notes) {
            this.addWorldNote(raw as WorldNote, false);
          }
        }
        break;
      }

      case 'state': {
        if (typeof msg.online === 'number') {
          this.setOnlineCount(msg.online);
        }
        if (Array.isArray(msg.players)) {
          for (const raw of msg.players) {
            if (!raw || typeof raw !== 'object') continue;
            const p = raw as Record<string, unknown>;
            const id = typeof p.id === 'string' ? p.id : '';
            if (!id || id === this.localId) continue;
            const ent = this.remotes.get(id);
            if (!ent) continue;
            if (Number.isFinite(Number(p.x))) ent.targetX = Number(p.x);
            if (Number.isFinite(Number(p.y))) ent.targetY = Number(p.y);
            if (Number.isFinite(Number(p.z))) ent.targetZ = Number(p.z);
            if (Number.isFinite(Number(p.yaw))) ent.targetYaw = Number(p.yaw);
            if (typeof p.mode === 'string') ent.data.mode = p.mode as MoveMode;
            if (Number.isFinite(Number(p.speed))) ent.data.speed = Number(p.speed);
            if (typeof p.isIt === 'boolean') ent.data.isIt = p.isIt;
          }
        }
        break;
      }

      case 'join': {
        if (typeof msg.onlineCount === 'number') {
          this.setOnlineCount(msg.onlineCount);
        }
        if (msg.player && typeof msg.player === 'object') {
          const isUpdate = Boolean(msg.update);
          this.upsertRemotePlayer(msg.player as Record<string, unknown>, isUpdate);
        }
        break;
      }

      case 'leave': {
        if (typeof msg.onlineCount === 'number') {
          this.setOnlineCount(msg.onlineCount);
        }
        const id = typeof msg.id === 'string' ? msg.id : '';
        if (id) {
          this.removeRemotePlayer(id);
          if (this.challengePromptTarget?.id === id) {
            this.closeChallengePrompt();
          }
        }
        break;
      }

      case 'chat': {
        const id = typeof msg.id === 'string' ? msg.id : '';
        const name = typeof msg.name === 'string' ? msg.name : 'Student';
        const text = typeof msg.text === 'string' ? msg.text : '';
        const channel: ChatChannel = msg.channel === 'bubble' ? 'bubble' : 'campus';
        const ts = typeof msg.ts === 'number' ? msg.ts : Date.now();
        if (!text) break;

        if (channel === 'bubble') {
          if (id && id !== this.localId) {
            const ent = this.remotes.get(id);
            if (ent) this.setRemoteBubble(ent, text);
          }
          // Show nearby bubble messages (or own) in chat log too so nothing is missed
          const pose = this.callbacks.getLocalPose();
          const mx = Number(msg.x);
          const mz = Number(msg.z);
          const isClose =
            id === this.localId ||
            !Number.isFinite(mx) ||
            !Number.isFinite(mz) ||
            Math.hypot(mx - pose.x, mz - pose.z) <= 45;
          if (isClose) {
            this.appendChatLog({ id: `${ts}-${id}`, name, text, channel: 'bubble', ts });
          }
        } else {
          this.appendChatLog({ id: `${ts}-${id}`, name, text, channel: 'campus', ts });
        }
        break;
      }

      case 'note:added': {
        if (msg.note && typeof msg.note === 'object') {
          const note = msg.note as WorldNote;
          const isMine = Boolean(this.localId && msg.authorId === this.localId);
          if (isMine) this.myNoteIds.add(note.id);
          this.addWorldNote(note, isMine);
          if (isMine) {
            this.callbacks.onToast?.('Sticky note placed on campus!', 'green');
          }
        }
        break;
      }

      case 'note:removed': {
        const id = typeof msg.id === 'string' ? msg.id : '';
        if (id) {
          const wasMine = this.myNoteIds.delete(id);
          this.removeWorldNote(id);
          if (wasMine) {
            this.callbacks.onToast?.('Sticky note removed', 'info');
          }
        }
        break;
      }

      case 'tag:invite': {
        const fromId = typeof msg.fromId === 'string' ? msg.fromId : '';
        const fromName = typeof msg.fromName === 'string' ? msg.fromName : 'Student';
        const expiresAt = typeof msg.expiresAt === 'number' ? msg.expiresAt : Date.now() + 30_000;
        if (!fromId) break;

        this.tagState.pendingInviteFrom = { id: fromId, name: fromName };
        this.inviteExpiresAt = expiresAt;
        this.inviteTitleEl.textContent = `${fromName} challenged you to Campus Tag!`;
        this.inviteBannerEl.classList.add('open');
        this.callbacks.onToast?.(`${fromName} challenged you to Tag! Press T to accept`, 'orange');
        break;
      }

      case 'tag:update': {
        const active = Boolean(msg.active);
        const players = Array.isArray(msg.players)
          ? (msg.players as { id: string; name: string }[])
          : [];
        const itId = typeof msg.itId === 'string' ? msg.itId : null;
        const itName = typeof msg.itName === 'string' ? msg.itName : null;
        const endsAt = typeof msg.endsAt === 'number' ? msg.endsAt : 0;
        const immuneUntil = typeof msg.immuneUntil === 'number' ? msg.immuneUntil : 0;
        const event = typeof msg.event === 'string' ? msg.event : '';
        const reason = typeof msg.reason === 'string' ? msg.reason : '';

        this.tagState = {
          active,
          itId,
          itName,
          players,
          endsAt,
          pendingInviteFrom: active ? null : this.tagState.pendingInviteFrom,
        };
        this.tagImmuneUntil = immuneUntil;

        if (active) {
          this.inviteBannerEl.classList.remove('open');
          this.closeChallengePrompt();
          this.renderActiveTagBanner(Date.now());
          this.activeTagBannerEl.classList.add('open');

          if (event === 'started') {
            const amIt = itId === this.localId;
            this.callbacks.onToast?.(
              amIt ? 'Tag started! You are IT — chase them down!' : `Tag started! ${itName} is IT — run!`,
              amIt ? 'orange' : 'green'
            );
          } else if (event === 'tagged') {
            const taggedId = typeof msg.taggedId === 'string' ? msg.taggedId : '';
            const taggedName = typeof msg.taggedName === 'string' ? msg.taggedName : 'Someone';
            if (taggedId === this.localId) {
              this.callbacks.onToast?.('You got tagged! You are IT!', 'orange');
            } else {
              this.callbacks.onToast?.(`${taggedName} was tagged and is now IT!`, 'orange');
            }
          } else if (event === 'joined') {
            const joinedName = typeof msg.joinedName === 'string' ? msg.joinedName : 'A student';
            this.callbacks.onToast?.(`${joinedName} joined Campus Tag!`, 'info');
          }
        } else {
          this.activeTagBannerEl.classList.remove('open');
          if (reason === 'ended') {
            const finalIt = typeof msg.finalItName === 'string' ? msg.finalItName : null;
            this.callbacks.onToast?.(
              finalIt ? `Tag round over! ${finalIt} finished as IT.` : 'Tag round over!',
              'green'
            );
          } else if (reason === 'abandoned') {
            this.callbacks.onToast?.('Tag match ended (not enough players).', 'info');
          } else if (reason === 'left') {
            this.callbacks.onToast?.('Left Campus Tag.', 'info');
          }
        }
        break;
      }

      case 'error': {
        const message = typeof msg.message === 'string' ? msg.message : 'Server error';
        this.callbacks.onToast?.(message, 'orange');
        break;
      }
    }
  }

  // --- Remote Player Entities ---

  private upsertRemotePlayer(raw: Record<string, unknown>, isSilent: boolean): void {
    const id = typeof raw.id === 'string' ? raw.id : '';
    if (!id || id === this.localId) return;

    const appearance: PlayerAppearance = {
      ...defaultAppearance(),
      ...(raw.appearance && typeof raw.appearance === 'object'
        ? (raw.appearance as Partial<PlayerAppearance>)
        : {}),
    };
    const name = typeof raw.name === 'string' && raw.name ? raw.name : appearance.name;
    appearance.name = name;

    const x = Number.isFinite(Number(raw.x)) ? Number(raw.x) : 0;
    const y = Number.isFinite(Number(raw.y)) ? Number(raw.y) : this.terrain.getGroundHeight(x, Number(raw.z) || 0);
    const z = Number.isFinite(Number(raw.z)) ? Number(raw.z) : 0;
    const yaw = Number.isFinite(Number(raw.yaw)) ? Number(raw.yaw) : 0;
    const mode = (typeof raw.mode === 'string' ? raw.mode : 'walk') as MoveMode;
    const speed = Number.isFinite(Number(raw.speed)) ? Number(raw.speed) : 0;
    const isIt = Boolean(raw.isIt);

    const existing = this.remotes.get(id);
    if (existing) {
      existing.data.name = name;
      existing.data.appearance = appearance;
      existing.data.isIt = isIt;
      existing.rig.setAppearance(appearance);
      const nameKey = `${name}|${appearance.faculty}`;
      if (nameKey !== existing.lastNameKey) {
        this.updateNameplate(existing, name, appearance.faculty);
        existing.lastNameKey = nameKey;
      }
      return;
    }

    const group = new THREE.Group();
    group.position.set(x, y, z);

    const rig = createCharacterMesh(appearance);
    rig.root.rotation.y = yaw;
    group.add(rig.root);

    // Nameplate sprite
    const np = createNameplateTexture(name, appearance.faculty);
    const nameMat = new THREE.SpriteMaterial({
      map: np.texture,
      transparent: true,
      depthTest: true,
      depthWrite: false,
    });
    const nameSprite = new THREE.Sprite(nameMat);
    nameSprite.position.set(0, 2.22, 0);
    const npH = 0.38;
    nameSprite.scale.set(npH * np.aspect, npH, 1);
    group.add(nameSprite);

    // Overhead proximity chat bubble sprite
    const bubbleMat = new THREE.SpriteMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
    });
    const bubbleSprite = new THREE.Sprite(bubbleMat);
    bubbleSprite.position.set(0, 2.86, 0);
    bubbleSprite.visible = false;
    group.add(bubbleSprite);

    // Glowing "IT!" Tag indicator sprite & pulsing ring
    const itTex = createItBadgeTexture();
    const itMat = new THREE.SpriteMaterial({
      map: itTex.texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const itSprite = new THREE.Sprite(itMat);
    itSprite.position.set(0, 2.68, 0);
    itSprite.scale.set(0.42 * itTex.aspect, 0.42, 1);
    itSprite.visible = isIt;
    group.add(itSprite);

    const itRingMat = new THREE.MeshBasicMaterial({
      color: 0xff521b,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const itRing = new THREE.Mesh(this.itRingGeo, itRingMat);
    itRing.rotation.x = -Math.PI / 2;
    itRing.position.y = 0.08;
    itRing.visible = isIt;
    group.add(itRing);

    this.remoteGroup.add(group);

    this.remotes.set(id, {
      data: {
        id,
        name,
        appearance,
        x,
        y,
        z,
        yaw,
        mode,
        speed,
        isIt,
      },
      group,
      rig,
      nameSprite,
      nameMat,
      bubbleSprite,
      bubbleMat,
      itSprite,
      itMat,
      itRing,
      itRingMat,
      curX: x,
      curY: y,
      curZ: z,
      curYaw: yaw,
      targetX: x,
      targetY: y,
      targetZ: z,
      targetYaw: yaw,
      bubbleText: '',
      bubbleUntil: 0,
      lastNameKey: `${name}|${appearance.faculty}`,
    });

    if (!isSilent) {
      this.appendChatLog({
        id: `join-${Date.now()}-${id}`,
        name,
        text: `${name} walked onto campus`,
        channel: 'system',
        ts: Date.now(),
      });
    }
  }

  private updateNameplate(ent: RemoteEntity, name: string, faculty?: string): void {
    const np = createNameplateTexture(name, faculty);
    ent.nameMat.map?.dispose();
    ent.nameMat.map = np.texture;
    ent.nameMat.needsUpdate = true;
    const npH = 0.38;
    ent.nameSprite.scale.set(npH * np.aspect, npH, 1);
  }

  private setRemoteBubble(ent: RemoteEntity, text: string): void {
    const b = createBubbleTexture(text);
    ent.bubbleMat.map?.dispose();
    ent.bubbleMat.map = b.texture;
    ent.bubbleMat.opacity = 1;
    ent.bubbleMat.needsUpdate = true;
    const bH = Math.min(1.05, 0.56 + Math.min(3, Math.floor(text.length / 36)) * 0.14);
    ent.bubbleSprite.scale.set(bH * b.aspect, bH, 1);
    ent.bubbleSprite.visible = true;
    ent.bubbleText = text;
    ent.bubbleUntil = Date.now() + BUBBLE_DURATION_MS;
  }

  private removeRemotePlayer(id: string): void {
    const ent = this.remotes.get(id);
    if (!ent) return;
    this.remotes.delete(id);
    this.remoteGroup.remove(ent.group);
    ent.rig.dispose();
    ent.nameMat.map?.dispose();
    ent.nameMat.dispose();
    ent.bubbleMat.map?.dispose();
    ent.bubbleMat.dispose();
    ent.itMat.map?.dispose();
    ent.itMat.dispose();
    ent.itRingMat.dispose();
  }

  private clearAllRemotes(): void {
    for (const id of Array.from(this.remotes.keys())) {
      this.removeRemotePlayer(id);
    }
  }

  // --- 3D World Sticky Notes ---

  private addWorldNote(note: WorldNote, isMine: boolean): void {
    if (!note || typeof note.id !== 'string' || !note.text) return;
    if (this.notes.has(note.id)) {
      this.removeWorldNote(note.id);
    }

    const groundY = this.terrain.getGroundHeight(note.x, note.z);
    const baseY = Number.isFinite(note.y) ? Math.max(note.y, groundY) : groundY;

    const group = new THREE.Group();
    group.position.set(note.x, baseY, note.z);

    const pinMat = new THREE.MeshStandardMaterial({
      color: isMine ? 0xef7c00 : 0xfde047,
      emissive: isMine ? 0xef7c00 : 0xd97706,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });
    const pinMesh = new THREE.Mesh(this.notePinGeo, pinMat);
    pinMesh.position.y = 0.5;
    group.add(pinMesh);

    const dotMat = new THREE.MeshBasicMaterial({
      color: isMine ? 0xef7c00 : 0xfacc15,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const dotMesh = new THREE.Mesh(this.noteDotGeo, dotMat);
    dotMesh.rotation.x = -Math.PI / 2;
    dotMesh.position.y = 0.04;
    group.add(dotMesh);

    const cardMat = new THREE.MeshStandardMaterial({
      color: 0xffe875,
      emissive: 0xca8a04,
      emissiveIntensity: 0.22,
      roughness: 0.55,
    });
    const cardMesh = new THREE.Mesh(this.noteCardGeo, cardMat);
    cardMesh.position.y = 1.15;
    cardMesh.rotation.z = 0.08;
    group.add(cardMesh);

    const texInfo = createStickyNoteTexture(note, isMine);
    const spriteMat = new THREE.SpriteMaterial({
      map: texInfo.texture,
      transparent: true,
      depthTest: true,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(spriteMat);
    const spriteH = 0.85;
    sprite.scale.set(spriteH * texInfo.aspect, spriteH, 1);
    sprite.position.set(0, 1.72, 0);
    sprite.visible = false;
    group.add(sprite);

    this.notesGroup.add(group);
    this.notes.set(note.id, {
      note,
      isMine,
      group,
      pinMesh,
      pinMat,
      dotMesh,
      dotMat,
      cardMesh,
      cardMat,
      sprite,
      spriteMat,
      baseY,
      phase: Math.random() * Math.PI * 2,
    });
  }

  private removeWorldNote(id: string): void {
    const ent = this.notes.get(id);
    if (!ent) return;
    this.notes.delete(id);
    this.notesGroup.remove(ent.group);
    ent.pinMat.dispose();
    ent.dotMat.dispose();
    ent.cardMat.dispose();
    ent.spriteMat.map?.dispose();
    ent.spriteMat.dispose();
  }

  private clearAllNotes(): void {
    for (const id of Array.from(this.notes.keys())) {
      this.removeWorldNote(id);
    }
  }

  private findNearestOwnNote(x: number, z: number, maxDist: number): WorldNoteEntity | null {
    let best: WorldNoteEntity | null = null;
    let bestSq = maxDist * maxDist;
    for (const ent of this.notes.values()) {
      if (!ent.isMine && !this.myNoteIds.has(ent.note.id)) continue;
      const dx = ent.note.x - x;
      const dz = ent.note.z - z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestSq) {
        bestSq = dSq;
        best = ent;
      }
    }
    return best;
  }

  private loadLocalOfflineNotes(): void {
    try {
      const raw = localStorage.getItem(LOCAL_NOTES_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      for (const n of parsed) {
        if (n && typeof n.id === 'string' && typeof n.text === 'string') {
          this.myNoteIds.add(n.id);
          this.addWorldNote(n as WorldNote, true);
        }
      }
    } catch {
      // ignore
    }
  }

  private saveLocalOfflineNotes(): void {
    try {
      const localOnly: WorldNote[] = [];
      for (const ent of this.notes.values()) {
        if (ent.note.id.startsWith('local-')) {
          localOnly.push(ent.note);
        }
      }
      localStorage.setItem(LOCAL_NOTES_STORAGE_KEY, JSON.stringify(localOnly.slice(-30)));
    } catch {
      // ignore
    }
  }

  // --- UI Construction & Interactions ---

  private buildUI(): void {
    this.rootEl = document.createElement('div');
    this.rootEl.className = 'nus-mp-root';

    // 1. Bottom-left chat log & input bar
    const chatWrap = document.createElement('div');
    chatWrap.className = 'nus-mp-chat-wrap';

    this.chatLogEl = document.createElement('div');
    this.chatLogEl.className = 'nus-mp-chat-log';
    chatWrap.appendChild(this.chatLogEl);

    this.chatBarEl = document.createElement('div');
    this.chatBarEl.className = 'nus-mp-chat-bar';

    this.channelBtnEl = document.createElement('button');
    this.channelBtnEl.type = 'button';
    this.channelBtnEl.className = 'nus-mp-channel-btn';
    this.channelBtnEl.textContent = 'Campus';
    this.channelBtnEl.title = 'Click or press Tab to switch between Campus chat & overhead Bubble';
    this.channelBtnEl.addEventListener('click', () => {
      this.toggleChatChannel();
      this.chatInputEl.focus();
    });

    this.chatInputEl = document.createElement('input');
    this.chatInputEl.type = 'text';
    this.chatInputEl.className = 'nus-mp-input';
    this.chatInputEl.maxLength = 160;
    this.chatInputEl.placeholder = 'Message campus… (Tab: Bubble, Esc: close)';
    this.chatInputEl.autocomplete = 'off';

    const chatSendBtn = document.createElement('button');
    chatSendBtn.type = 'button';
    chatSendBtn.className = 'nus-mp-send-btn';
    chatSendBtn.textContent = 'Send';
    chatSendBtn.addEventListener('click', () => this.submitChat());

    this.chatInputEl.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        this.submitChat();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.closeChat();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        this.toggleChatChannel();
      }
    });
    this.chatInputEl.addEventListener('keyup', (e) => e.stopPropagation());
    this.chatInputEl.addEventListener('keypress', (e) => e.stopPropagation());

    this.chatBarEl.append(this.channelBtnEl, this.chatInputEl, chatSendBtn);
    chatWrap.appendChild(this.chatBarEl);
    this.rootEl.appendChild(chatWrap);

    // 2. Sticky note inline composer modal
    this.noteModalEl = document.createElement('div');
    this.noteModalEl.className = 'nus-mp-note-modal';

    const noteHeader = document.createElement('div');
    noteHeader.className = 'nus-mp-note-header';
    const noteTitle = document.createElement('span');
    noteTitle.textContent = 'Leave a Sticky Note Here';
    this.noteCountEl = document.createElement('span');
    this.noteCountEl.className = 'nus-mp-note-count';
    this.noteCountEl.textContent = '0 / 120';
    noteHeader.append(noteTitle, this.noteCountEl);

    this.noteOfflineHintEl = document.createElement('span');
    this.noteOfflineHintEl.className = 'nus-mp-note-count';

    this.noteNearbyEl = document.createElement('div');
    this.noteNearbyEl.className = 'nus-mp-note-nearby';
    this.noteNearbyTextEl = document.createElement('span');
    this.noteNearbyTextEl.className = 'nus-mp-note-nearby-text';
    const removeNoteBtn = document.createElement('button');
    removeNoteBtn.type = 'button';
    removeNoteBtn.className = 'nus-mp-btn-danger';
    removeNoteBtn.textContent = 'Remove';
    removeNoteBtn.addEventListener('click', () => this.deleteNearbyOwnNote());
    this.noteNearbyEl.append(this.noteNearbyTextEl, removeNoteBtn);

    this.noteTextareaEl = document.createElement('textarea');
    this.noteTextareaEl.className = 'nus-mp-note-textarea';
    this.noteTextareaEl.rows = 3;
    this.noteTextareaEl.maxLength = 120;
    this.noteTextareaEl.placeholder = 'Write a note for other students passing by…';
    this.noteTextareaEl.addEventListener('input', () => {
      this.noteCountEl.textContent = `${this.noteTextareaEl.value.length} / 120`;
    });
    this.noteTextareaEl.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        this.closeNotePrompt();
      } else if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.submitNote();
      }
    });
    this.noteTextareaEl.addEventListener('keyup', (e) => e.stopPropagation());
    this.noteTextareaEl.addEventListener('keypress', (e) => e.stopPropagation());

    const noteActions = document.createElement('div');
    noteActions.className = 'nus-mp-note-actions';
    const cancelNoteBtn = document.createElement('button');
    cancelNoteBtn.type = 'button';
    cancelNoteBtn.className = 'nus-mp-btn-ghost';
    cancelNoteBtn.textContent = 'Cancel';
    cancelNoteBtn.addEventListener('click', () => this.closeNotePrompt());

    const postNoteBtn = document.createElement('button');
    postNoteBtn.type = 'button';
    postNoteBtn.className = 'nus-mp-btn-orange';
    postNoteBtn.textContent = 'Stick Note';
    postNoteBtn.addEventListener('click', () => this.submitNote());

    noteActions.append(cancelNoteBtn, postNoteBtn);
    this.noteModalEl.append(
      noteHeader,
      this.noteOfflineHintEl,
      this.noteNearbyEl,
      this.noteTextareaEl,
      noteActions
    );
    this.rootEl.appendChild(this.noteModalEl);

    // 3. Top-center Tag stack (Challenge prompt, Invite accept/decline, Active Tag HUD)
    const tagStack = document.createElement('div');
    tagStack.className = 'nus-mp-tag-stack';

    // 3a. Challenge prompt banner
    this.challengeBannerEl = document.createElement('div');
    this.challengeBannerEl.className = 'nus-mp-banner';
    const chInfo = document.createElement('div');
    chInfo.className = 'nus-mp-banner-info';
    this.challengeTitleEl = document.createElement('div');
    this.challengeTitleEl.className = 'nus-mp-banner-title';
    const chSub = document.createElement('div');
    chSub.className = 'nus-mp-banner-sub';
    chSub.textContent = '2-min campus round · tag within 2.8m · press T again to send';
    chInfo.append(this.challengeTitleEl, chSub);

    const chActions = document.createElement('div');
    chActions.className = 'nus-mp-banner-actions';
    const chSendBtn = document.createElement('button');
    chSendBtn.type = 'button';
    chSendBtn.className = 'nus-mp-btn-orange';
    chSendBtn.textContent = 'Challenge';
    chSendBtn.addEventListener('click', () => {
      if (this.challengePromptTarget) {
        const target = this.challengePromptTarget;
        this.closeChallengePrompt();
        this.sendTagChallenge(target);
      }
    });
    const chCancelBtn = document.createElement('button');
    chCancelBtn.type = 'button';
    chCancelBtn.className = 'nus-mp-btn-ghost';
    chCancelBtn.textContent = 'Cancel';
    chCancelBtn.addEventListener('click', () => this.closeChallengePrompt());
    chActions.append(chSendBtn, chCancelBtn);
    this.challengeBannerEl.append(chInfo, chActions);

    // 3b. Incoming Tag invite banner
    this.inviteBannerEl = document.createElement('div');
    this.inviteBannerEl.className = 'nus-mp-banner';
    const invInfo = document.createElement('div');
    invInfo.className = 'nus-mp-banner-info';
    this.inviteTitleEl = document.createElement('div');
    this.inviteTitleEl.className = 'nus-mp-banner-title';
    const invSub = document.createElement('div');
    invSub.className = 'nus-mp-banner-sub';
    invSub.textContent = '2-minute Campus Tag · 3.5s head start';
    invInfo.append(this.inviteTitleEl, invSub);

    const invActions = document.createElement('div');
    invActions.className = 'nus-mp-banner-actions';
    const invAcceptBtn = document.createElement('button');
    invAcceptBtn.type = 'button';
    invAcceptBtn.className = 'nus-mp-btn-accept';
    invAcceptBtn.textContent = 'Accept [T]';
    invAcceptBtn.addEventListener('click', () => this.acceptPendingInvite());

    const invDeclineBtn = document.createElement('button');
    invDeclineBtn.type = 'button';
    invDeclineBtn.className = 'nus-mp-btn-ghost';
    invDeclineBtn.textContent = 'Decline';
    invDeclineBtn.addEventListener('click', () => {
      this.tagState.pendingInviteFrom = null;
      this.inviteBannerEl.classList.remove('open');
    });
    invActions.append(invAcceptBtn, invDeclineBtn);
    this.inviteBannerEl.append(invInfo, invActions);

    // 3c. Active Tag HUD banner
    this.activeTagBannerEl = document.createElement('div');
    this.activeTagBannerEl.className = 'nus-mp-banner';
    const actInfo = document.createElement('div');
    actInfo.className = 'nus-mp-banner-info';
    this.activeTagTitleEl = document.createElement('div');
    this.activeTagTitleEl.className = 'nus-mp-banner-title';
    this.activeTagSubEl = document.createElement('div');
    this.activeTagSubEl.className = 'nus-mp-banner-sub';
    actInfo.append(this.activeTagTitleEl, this.activeTagSubEl);

    const actActions = document.createElement('div');
    actActions.className = 'nus-mp-banner-actions';
    this.activeTagTimerEl = document.createElement('span');
    this.activeTagTimerEl.className = 'nus-mp-timer-pill';
    this.activeTagTimerEl.textContent = '2:00';
    const leaveTagBtn = document.createElement('button');
    leaveTagBtn.type = 'button';
    leaveTagBtn.className = 'nus-mp-btn-ghost';
    leaveTagBtn.textContent = 'Leave';
    leaveTagBtn.addEventListener('click', () => {
      this.sendPacket({ type: 'tag:leave' });
    });
    actActions.append(this.activeTagTimerEl, leaveTagBtn);
    this.activeTagBannerEl.append(actInfo, actActions);

    tagStack.append(this.challengeBannerEl, this.inviteBannerEl, this.activeTagBannerEl);
    this.rootEl.appendChild(tagStack);

    this.uiContainer.appendChild(this.rootEl);
  }

  private syncInputFocus(): void {
    const focused = this.isInputOpen();
    if (focused !== this.lastInputFocused) {
      this.lastInputFocused = focused;
      this.callbacks.onInputFocusChange?.(focused);
    }
  }

  private toggleChatChannel(): void {
    this.chatChannel = this.chatChannel === 'campus' ? 'bubble' : 'campus';
    if (this.chatChannel === 'bubble') {
      this.channelBtnEl.textContent = 'Bubble';
      this.channelBtnEl.classList.add('bubble');
      this.chatInputEl.placeholder = 'Say overhead (nearby bubble)…';
    } else {
      this.channelBtnEl.textContent = 'Campus';
      this.channelBtnEl.classList.remove('bubble');
      this.chatInputEl.placeholder = 'Message campus… (Tab: Bubble, Esc: close)';
    }
  }

  private submitChat(): void {
    const text = this.chatInputEl.value.trim();
    this.chatInputEl.value = '';
    this.closeChat();
    if (!text) return;

    const mod = checkModeration(text);
    if (!mod.ok) {
      this.callbacks.onToast?.(mod.reason ?? 'Message blocked by campus chat filter.', 'orange');
      return;
    }

    if (this.connected) {
      this.sendPacket({ type: 'chat', channel: this.chatChannel, text });
    } else {
      const app = this.callbacks.getAppearance();
      this.appendChatLog({
        id: `local-${Date.now()}`,
        name: app.name,
        text: `${text} (offline)`,
        channel: this.chatChannel,
        ts: Date.now(),
      });
    }
  }

  private closeChat(): void {
    if (!this.chatOpen) return;
    this.chatOpen = false;
    this.chatBarEl.classList.remove('open');
    this.chatLogEl.classList.remove('active');
    this.chatInputEl.blur();
    this.syncInputFocus();
  }

  private appendChatLog(item: ChatLogItem): void {
    this.chatLog.push(item);
    if (this.chatLog.length > CHAT_HISTORY_LIMIT) {
      this.chatLog.shift();
    }

    const row = document.createElement('div');
    row.className = 'nus-mp-chat-msg';

    if (item.channel === 'system') {
      const span = document.createElement('span');
      span.className = 'nus-mp-chat-system';
      span.textContent = item.text;
      row.appendChild(span);
    } else {
      const tag = document.createElement('span');
      tag.className = `nus-mp-chat-tag ${item.channel}`;
      tag.textContent = item.channel === 'bubble' ? 'Bubble' : 'Campus';

      const author = document.createElement('span');
      author.className = 'nus-mp-chat-author';
      author.textContent = `${item.name}:`;

      const body = document.createElement('span');
      body.textContent = item.text;

      row.append(tag, author, body);
    }

    this.chatLogEl.appendChild(row);
    while (this.chatLogEl.children.length > CHAT_HISTORY_LIMIT) {
      this.chatLogEl.removeChild(this.chatLogEl.firstChild!);
    }
    this.chatLogEl.classList.add('has-messages');
    this.chatLogEl.scrollTop = this.chatLogEl.scrollHeight;
  }

  private submitNote(): void {
    const text = this.noteTextareaEl.value.trim().slice(0, 120);
    this.closeNotePrompt();
    if (!text) return;

    const mod = checkModeration(text);
    if (!mod.ok) {
      this.callbacks.onToast?.(mod.reason ?? 'Note blocked by campus filter.', 'orange');
      return;
    }

    const pose = this.callbacks.getLocalPose();
    const groundY = this.terrain.getGroundHeight(pose.x, pose.z);
    const y = Math.max(pose.y, groundY);

    if (this.connected) {
      this.sendPacket({
        type: 'note:add',
        text,
        x: Math.round(pose.x * 100) / 100,
        y: Math.round(y * 100) / 100,
        z: Math.round(pose.z * 100) / 100,
      });
    } else {
      // Offline local fallback with same 3m spacing rule
      for (const ent of this.notes.values()) {
        const dx = ent.note.x - pose.x;
        const dy = ent.note.y - y;
        const dz = ent.note.z - pose.z;
        if (dx * dx + dy * dy + dz * dz < 9) {
          this.callbacks.onToast?.('Too close to another sticky note (need 3m spacing)', 'orange');
          return;
        }
      }
      const app = this.callbacks.getAppearance();
      const note: WorldNote = {
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        author: app.name,
        text,
        x: Math.round(pose.x * 100) / 100,
        y: Math.round(y * 100) / 100,
        z: Math.round(pose.z * 100) / 100,
        createdAt: Date.now(),
      };
      this.myNoteIds.add(note.id);
      this.addWorldNote(note, true);
      this.saveLocalOfflineNotes();
      this.callbacks.onToast?.('Sticky note saved locally (offline)', 'green');
    }
  }

  private deleteNearbyOwnNote(): void {
    const id = this.nearbyOwnNoteId;
    this.closeNotePrompt();
    if (!id) return;

    if (id.startsWith('local-') || !this.connected) {
      this.myNoteIds.delete(id);
      this.removeWorldNote(id);
      this.saveLocalOfflineNotes();
      this.callbacks.onToast?.('Removed your local sticky note', 'info');
    } else {
      this.sendPacket({ type: 'note:del', id });
    }
  }

  private closeNotePrompt(): void {
    if (!this.noteOpen) return;
    this.noteOpen = false;
    this.nearbyOwnNoteId = null;
    this.noteModalEl.classList.remove('open');
    this.noteTextareaEl.blur();
    this.syncInputFocus();
  }

  // --- Tag Helpers ---

  private sendTagChallenge(target: RemotePlayer): void {
    this.sendPacket({ type: 'tag:challenge', targetId: target.id });
    this.callbacks.onToast?.(`Challenged ${target.name} to Campus Tag!`, 'orange');
  }

  private acceptPendingInvite(): void {
    const pending = this.tagState.pendingInviteFrom;
    if (!pending) return;
    this.tagState.pendingInviteFrom = null;
    this.inviteBannerEl.classList.remove('open');
    this.sendPacket({ type: 'tag:accept', fromId: pending.id });
  }

  private closeChallengePrompt(): void {
    this.challengePromptTarget = null;
    this.challengePromptUntil = 0;
    this.challengeBannerEl.classList.remove('open');
  }

  private resetTagState(): void {
    this.tagState = {
      active: false,
      itId: null,
      itName: null,
      players: [],
      endsAt: 0,
      pendingInviteFrom: null,
    };
    this.tagImmuneUntil = 0;
    this.closeChallengePrompt();
    this.inviteBannerEl.classList.remove('open');
    this.activeTagBannerEl.classList.remove('open');
  }

  private renderActiveTagBanner(now: number): void {
    const amIt = Boolean(this.localId && this.tagState.itId === this.localId);
    this.activeTagBannerEl.classList.toggle('is-it', amIt);
    this.activeTagBannerEl.classList.toggle('not-it', !amIt);

    this.activeTagTitleEl.innerHTML = '';
    const dot = document.createElement('span');
    dot.className = 'nus-mp-pulse';
    if (!amIt) {
      dot.style.background = '#38bdf8';
      dot.style.boxShadow = '0 0 10px #38bdf8';
    }
    const label = document.createElement('span');
    label.textContent = amIt
      ? 'YOU ARE IT! Chase someone (< 2.8m)'
      : `${this.tagState.itName || 'Someone'} IS IT! Run!`;
    this.activeTagTitleEl.append(dot, label);

    const immuneLeftMs = this.tagImmuneUntil - now;
    const count = this.tagState.players.length;
    this.activeTagSubEl.textContent =
      immuneLeftMs > 0
        ? `${count} playing · Tag cooldown ${Math.ceil(immuneLeftMs / 1000)}s`
        : `${count} playing · Campus Tag`;

    this.activeTagTimerEl.textContent = formatCountdown(this.tagState.endsAt - now);
  }
}
