import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { checkModeration, moderateDisplayName } from './moderation.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const NOTES_FILE = path.join(DATA_DIR, 'notes.json');
const LEADERBOARD_FILE = path.join(DATA_DIR, 'leaderboard.json');

const PORT = Number(process.env.PORT) || 8787;
const HOST = process.env.HOST || '0.0.0.0';

const ALLOWED_ORIGINS = new Set([
  'https://nus.anselmlong.com',
  'http://localhost:5173',
  'http://localhost:4173',
]);

const MAX_ROOM_SIZE = 60;
const STATE_TICK_MS = 100; // 10Hz
const HEARTBEAT_MS = 25_000;
const MAX_NOTES = 180;
const NOTE_COOLDOWN_MS = 20_000;
const NOTE_MIN_SPACING = 3.0;
const NOTE_MAX_LEN = 120;
const CHAT_MAX_LEN = 160;
const CHAT_COOLDOWN_MS = 900;
const LEADERBOARD_LIMIT = 50;
const LEADERBOARD_MIN_MS = 15_000;
const LEADERBOARD_MAX_MS = 3_600_000;
const TAG_ROUND_MS = 120_000; // 2 minutes
const TAG_RADIUS = 2.8;
const TAG_IMMUNITY_MS = 3_500;
const TAG_INVITE_TTL_MS = 30_000;
const TAG_INVITE_COOLDOWN_MS = 2_500;
const MAX_WS_PAYLOAD = 16 * 1024;
const MAX_HTTP_BODY = 8 * 1024;

const VALID_MODES = new Set([
  'walk',
  'sprint',
  'air',
  'bike',
  'glide',
  'swing',
  'wallrun',
  'climb',
  'fly',
  'bus',
]);

const VALID_TOP_STYLES = new Set(['tee', 'hoodie', 'polo']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

// --- Atomic JSON Persistence ---

fs.mkdirSync(DATA_DIR, { recursive: true });

const writeQueues = new Map();

function saveJsonAtomic(filePath, data) {
  const prev = writeQueues.get(filePath) || Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(async () => {
      await fsp.mkdir(path.dirname(filePath), { recursive: true });
      const tmp = `${filePath}.tmp.${process.pid}.${crypto.randomBytes(4).toString('hex')}`;
      const payload = JSON.stringify(data, null, 2);
      await fsp.writeFile(tmp, payload, 'utf8');
      await fsp.rename(tmp, filePath);
    })
    .catch((err) => {
      console.error(`[persist] failed to write ${filePath}:`, err.message);
    });
  writeQueues.set(filePath, next);
  return next;
}

function loadJsonSync(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch (err) {
    console.warn(`[persist] could not parse ${filePath}, using fallback:`, err.message);
    return fallback;
  }
}

// --- Sanitization Helpers ---

function stripControl(str) {
  return String(str)
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeName(raw, fallback = 'Student') {
  if (typeof raw !== 'string') return fallback;
  const cleaned = stripControl(raw).slice(0, 24).trim();
  if (!cleaned) return fallback;
  return moderateDisplayName(cleaned, fallback);
}

function sanitizeText(raw, maxLen) {
  if (typeof raw !== 'string') return '';
  return stripControl(raw).slice(0, maxLen).trim();
}

function sanitizeHex(raw, fallback) {
  if (typeof raw === 'string' && HEX_COLOR_RE.test(raw)) return raw;
  return fallback;
}

function clampFinite(val, min, max, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function sanitizeAppearance(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const hairStyleNum = Number(src.hairStyle);
  const hairStyle =
    Number.isInteger(hairStyleNum) && hairStyleNum >= 0 && hairStyleNum <= 4 ? hairStyleNum : 0;
  const topStyle = VALID_TOP_STYLES.has(src.topStyle) ? src.topStyle : 'tee';
  return {
    name: sanitizeName(src.name, 'Student'),
    skin: sanitizeHex(src.skin, '#e8be9e'),
    hair: sanitizeHex(src.hair, '#191614'),
    hairStyle,
    top: sanitizeHex(src.top, '#003D7C'),
    topStyle,
    pants: sanitizeHex(src.pants, '#232833'),
    shoes: sanitizeHex(src.shoes, '#f2f0eb'),
    backpack: sanitizeHex(src.backpack, '#1f2430'),
    faculty: sanitizeText(typeof src.faculty === 'string' ? src.faculty : 'Computing', 28) || 'Computing',
  };
}

// --- Persistent State ---

/**
 * @typedef {{ id: string, author: string, authorId?: string, text: string, x: number, y: number, z: number, createdAt: number }} StoredNote
 * @typedef {{ id: string, name: string, ms: number, funMode: boolean, createdAt: number }} LeaderboardEntry
 */

/** @type {StoredNote[]} */
let notes = [];
{
  const loaded = loadJsonSync(NOTES_FILE, []);
  if (Array.isArray(loaded)) {
    notes = loaded
      .filter(
        (n) =>
          n &&
          typeof n.id === 'string' &&
          typeof n.text === 'string' &&
          Number.isFinite(Number(n.x)) &&
          Number.isFinite(Number(n.z))
      )
      .slice(-MAX_NOTES)
      .map((n) => ({
        id: n.id,
        author: sanitizeName(n.author, 'Student'),
        authorId: typeof n.authorId === 'string' ? n.authorId : undefined,
        text: sanitizeText(n.text, NOTE_MAX_LEN),
        x: round2(clampFinite(n.x, -4000, 4000, 0)),
        y: round2(clampFinite(n.y, -100, 800, 0)),
        z: round2(clampFinite(n.z, -4000, 4000, 0)),
        createdAt: Number.isFinite(Number(n.createdAt)) ? Number(n.createdAt) : Date.now(),
      }))
      .filter((n) => n.text.length > 0);
  }
}

/** @type {LeaderboardEntry[]} */
let leaderboard = [];
{
  const loaded = loadJsonSync(LEADERBOARD_FILE, []);
  if (Array.isArray(loaded)) {
    leaderboard = loaded
      .filter(
        (e) =>
          e &&
          typeof e.name === 'string' &&
          Number.isFinite(Number(e.ms)) &&
          Number(e.ms) >= LEADERBOARD_MIN_MS &&
          Number(e.ms) <= LEADERBOARD_MAX_MS
      )
      .map((e) => ({
        id: typeof e.id === 'string' ? e.id : crypto.randomUUID(),
        name: sanitizeName(e.name, 'Runner'),
        ms: Math.round(Number(e.ms)),
        funMode: Boolean(e.funMode),
        createdAt: Number.isFinite(Number(e.createdAt)) ? Number(e.createdAt) : Date.now(),
      }))
      .sort((a, b) => a.ms - b.ms || a.createdAt - b.createdAt)
      .slice(0, LEADERBOARD_LIMIT);
  }
}

function publicNote(n) {
  return {
    id: n.id,
    author: n.author,
    text: n.text,
    x: n.x,
    y: n.y,
    z: n.z,
    createdAt: n.createdAt,
  };
}

// --- Room & Multiplayer State ---

/**
 * Room structure:
 * {
 *   id: string,
 *   index: number,
 *   players: Map<string, Player>,
 *   tagGames: Map<string, TagGame>,
 *   invites: Map<string, { fromId: string, toId: string, expiresAt: number }> // key `${fromId}->${toId}`
 * }
 */
const rooms = new Map();

function getTotalPlayers() {
  let count = 0;
  for (const room of rooms.values()) {
    count += room.players.size;
  }
  return count;
}

function allocateRoom() {
  let idx = 1;
  while (true) {
    const id = `campus-${idx}`;
    const existing = rooms.get(id);
    if (!existing) {
      const room = {
        id,
        index: idx,
        players: new Map(),
        tagGames: new Map(),
        invites: new Map(),
      };
      rooms.set(id, room);
      return room;
    }
    if (existing.players.size < MAX_ROOM_SIZE) {
      return existing;
    }
    idx++;
  }
}

function cleanupRoomIfEmpty(room) {
  if (!room) return;
  if (room.players.size === 0) {
    rooms.delete(room.id);
  }
}

function serializePlayerFull(p) {
  return {
    id: p.id,
    name: p.appearance.name,
    appearance: p.appearance,
    x: round2(p.x),
    y: round2(p.y),
    z: round2(p.z),
    yaw: round2(p.yaw),
    mode: p.mode,
    speed: round2(p.speed),
    isIt: Boolean(p.isIt),
  };
}

function sendJson(ws, obj) {
  if (ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(obj));
  } catch {
    // ignore broken socket writes; close handler cleans up
  }
}

function broadcastRoom(room, obj, excludeId = null) {
  const payload = JSON.stringify(obj);
  for (const p of room.players.values()) {
    if (excludeId && p.id === excludeId) continue;
    if (p.ws.readyState === WebSocket.OPEN) {
      try {
        p.ws.send(payload);
      } catch {
        // ignore
      }
    }
  }
}

function broadcastAll(obj) {
  const payload = JSON.stringify(obj);
  for (const room of rooms.values()) {
    for (const p of room.players.values()) {
      if (p.ws.readyState === WebSocket.OPEN) {
        try {
          p.ws.send(payload);
        } catch {
          // ignore
        }
      }
    }
  }
}

// --- Tag Game Logic ---

function buildTagPayload(room, game, extra = {}) {
  const participants = [];
  for (const pid of game.players) {
    const p = room.players.get(pid);
    if (p) {
      participants.push({ id: p.id, name: p.appearance.name });
    }
  }
  const itPlayer = game.itId ? room.players.get(game.itId) : null;
  return {
    type: 'tag:update',
    active: true,
    itId: itPlayer ? itPlayer.id : null,
    itName: itPlayer ? itPlayer.appearance.name : null,
    players: participants,
    endsAt: game.endsAt,
    immuneUntil: game.immuneUntil,
    ...extra,
  };
}

function broadcastTagGame(room, game, extra = {}) {
  const payload = buildTagPayload(room, game, extra);
  for (const pid of game.players) {
    const p = room.players.get(pid);
    if (p) sendJson(p.ws, payload);
  }
}

function endTagGame(room, game, reason = 'ended') {
  const itPlayer = game.itId ? room.players.get(game.itId) : null;
  const payload = {
    type: 'tag:update',
    active: false,
    itId: null,
    itName: null,
    players: [],
    endsAt: 0,
    immuneUntil: 0,
    reason,
    finalItId: itPlayer ? itPlayer.id : null,
    finalItName: itPlayer ? itPlayer.appearance.name : null,
  };
  for (const pid of game.players) {
    const p = room.players.get(pid);
    if (p) {
      p.tagGameId = null;
      p.isIt = false;
      sendJson(p.ws, payload);
    }
  }
  room.tagGames.delete(game.id);
}

function removePlayerFromTag(room, player, notifyLeaver = true) {
  if (!player.tagGameId) return;
  const game = room.tagGames.get(player.tagGameId);
  player.tagGameId = null;
  player.isIt = false;

  if (notifyLeaver) {
    sendJson(player.ws, {
      type: 'tag:update',
      active: false,
      itId: null,
      itName: null,
      players: [],
      endsAt: 0,
      immuneUntil: 0,
      reason: 'left',
    });
  }

  if (!game) return;
  game.players.delete(player.id);

  if (game.players.size < 2) {
    endTagGame(room, game, 'abandoned');
    return;
  }

  if (game.itId === player.id) {
    const nextItId = game.players.values().next().value;
    game.itId = nextItId;
    game.immuneUntil = Date.now() + TAG_IMMUNITY_MS;
    const nextIt = room.players.get(nextItId);
    if (nextIt) nextIt.isIt = true;
  }

  broadcastTagGame(room, game, {
    event: 'player_left',
    leftName: player.appearance.name,
  });
}

function tickTagGames(room, now) {
  // Prune expired invites
  for (const [key, inv] of room.invites) {
    if (now >= inv.expiresAt) room.invites.delete(key);
  }

  for (const game of Array.from(room.tagGames.values())) {
    if (now >= game.endsAt || game.players.size < 2) {
      endTagGame(room, game, now >= game.endsAt ? 'ended' : 'abandoned');
      continue;
    }

    const itPlayer = room.players.get(game.itId);
    if (!itPlayer) {
      const nextItId = game.players.values().next().value;
      game.itId = nextItId;
      game.immuneUntil = now + TAG_IMMUNITY_MS;
      const nextIt = room.players.get(nextItId);
      if (nextIt) nextIt.isIt = true;
      broadcastTagGame(room, game, { event: 'reassigned' });
      continue;
    }

    // Ensure isIt flags stay consistent
    for (const pid of game.players) {
      const p = room.players.get(pid);
      if (p) p.isIt = pid === game.itId;
    }

    if (now < game.immuneUntil) continue;

    // Proximity check (< 2.8m)
    const rSq = TAG_RADIUS * TAG_RADIUS;
    for (const pid of game.players) {
      if (pid === game.itId) continue;
      const target = room.players.get(pid);
      if (!target) continue;
      const dx = target.x - itPlayer.x;
      const dy = target.y - itPlayer.y;
      const dz = target.z - itPlayer.z;
      if (dx * dx + dy * dy + dz * dz < rSq) {
        itPlayer.isIt = false;
        target.isIt = true;
        game.itId = target.id;
        game.immuneUntil = now + TAG_IMMUNITY_MS;
        broadcastTagGame(room, game, {
          event: 'tagged',
          taggedId: target.id,
          taggedName: target.appearance.name,
          byId: itPlayer.id,
          byName: itPlayer.appearance.name,
        });
        break;
      }
    }
  }
}

// --- HTTP Rate Limiter (for POST /api/leaderboard) ---

const httpRateMap = new Map(); // ip -> { count, resetAt }

function allowHttpPost(ip) {
  const now = Date.now();
  let rec = httpRateMap.get(ip);
  if (!rec || now >= rec.resetAt) {
    rec = { count: 0, resetAt: now + 60_000 };
    httpRateMap.set(ip, rec);
  }
  rec.count++;
  return rec.count <= 15;
}

setInterval(() => {
  const now = Date.now();
  for (const [ip, rec] of httpRateMap) {
    if (now >= rec.resetAt) httpRateMap.delete(ip);
  }
}, 60_000).unref();

// --- HTTP Server ---

function applyCors(req, res) {
  const origin = req.headers.origin;
  const method = (req.method || 'GET').toUpperCase();

  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else if (method === 'GET' || method === 'HEAD') {
    res.setHeader('Access-Control-Allow-Origin', '*');
  } else if (method === 'OPTIONS' && !origin) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
}

function sendHttpJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req, maxBytes = MAX_HTTP_BODY) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  applyCors(req, res);

  const method = (req.method || 'GET').toUpperCase();
  let pathname = '/';
  try {
    pathname = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`).pathname;
  } catch {
    return sendHttpJson(res, 400, { error: 'Invalid URL' });
  }

  if (method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (method === 'GET' && pathname === '/health') {
    return sendHttpJson(res, 200, {
      ok: true,
      players: getTotalPlayers(),
      rooms: rooms.size,
      notes: notes.length,
    });
  }

  if (method === 'GET' && pathname === '/api/leaderboard') {
    return sendHttpJson(res, 200, leaderboard);
  }

  if (method === 'POST' && pathname === '/api/leaderboard') {
    const origin = req.headers.origin;
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return sendHttpJson(res, 403, { error: 'Origin not allowed' });
    }

    const ip =
      String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
      req.socket.remoteAddress ||
      'unknown';
    if (!allowHttpPost(ip)) {
      return sendHttpJson(res, 429, { error: 'Too many submissions. Please wait a minute.' });
    }

    let raw;
    try {
      raw = await readBody(req);
    } catch (err) {
      if (err && err.message === 'PAYLOAD_TOO_LARGE') {
        return sendHttpJson(res, 413, { error: 'Payload too large' });
      }
      return sendHttpJson(res, 400, { error: 'Could not read body' });
    }

    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return sendHttpJson(res, 400, { error: 'Invalid JSON' });
    }

    if (!body || typeof body !== 'object') {
      return sendHttpJson(res, 400, { error: 'Expected JSON object' });
    }

    const name = typeof body.name === 'string' ? stripControl(body.name).slice(0, 24).trim() : '';
    if (!name) {
      return sendHttpJson(res, 400, { error: 'Valid name is required (max 24 chars)' });
    }

    const ms = Number(body.ms);
    if (!Number.isFinite(ms) || ms < LEADERBOARD_MIN_MS || ms > LEADERBOARD_MAX_MS) {
      return sendHttpJson(res, 400, {
        error: `ms must be between ${LEADERBOARD_MIN_MS} and ${LEADERBOARD_MAX_MS}`,
      });
    }

    const entry = {
      id: crypto.randomUUID(),
      name,
      ms: Math.round(ms),
      funMode: Boolean(body.funMode),
      createdAt: Date.now(),
    };

    leaderboard.push(entry);
    leaderboard.sort((a, b) => a.ms - b.ms || a.createdAt - b.createdAt);
    if (leaderboard.length > LEADERBOARD_LIMIT) {
      leaderboard = leaderboard.slice(0, LEADERBOARD_LIMIT);
    }

    await saveJsonAtomic(LEADERBOARD_FILE, leaderboard);
    return sendHttpJson(res, 200, leaderboard);
  }

  return sendHttpJson(res, 404, { error: 'Not found' });
});

// --- WebSocket Server ---

const wss = new WebSocketServer({
  server,
  maxPayload: MAX_WS_PAYLOAD,
});

wss.on('connection', (ws, req) => {
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  const ip =
    String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket.remoteAddress ||
    'unknown';

  /** @type {any} */
  let player = null;
  /** @type {any} */
  let room = null;

  // Simple sliding-window message rate limiter (max 45 msgs / 1s)
  let msgWindowStart = Date.now();
  let msgWindowCount = 0;

  ws.on('message', (rawBuf) => {
    const now = Date.now();
    if (now - msgWindowStart >= 1000) {
      msgWindowStart = now;
      msgWindowCount = 0;
    }
    msgWindowCount++;
    if (msgWindowCount > 45) {
      if (msgWindowCount === 46) {
        sendJson(ws, { type: 'error', code: 'RATE_LIMIT', message: 'Slow down! Rate limit exceeded.' });
      }
      return;
    }

    let msg;
    try {
      const text = typeof rawBuf === 'string' ? rawBuf : rawBuf.toString('utf8');
      msg = JSON.parse(text);
    } catch {
      sendJson(ws, { type: 'error', code: 'BAD_JSON', message: 'Malformed JSON packet' });
      return;
    }

    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') {
      return;
    }

    // 1) hello
    if (msg.type === 'hello') {
      const appearance = sanitizeAppearance(msg.appearance);
      if (player) {
        player.appearance = appearance;
        if (room) {
          broadcastRoom(
            room,
            { type: 'join', player: serializePlayerFull(player), update: true, onlineCount: getTotalPlayers() },
            player.id
          );
        }
        return;
      }

      const id = crypto.randomBytes(8).toString('hex');
      room = allocateRoom();
      player = {
        id,
        ws,
        ip,
        appearance,
        x: clampFinite(msg.x, -4000, 4000, 0),
        y: clampFinite(msg.y, -100, 800, 10),
        z: clampFinite(msg.z, -4000, 4000, 0),
        yaw: clampFinite(msg.yaw, -Math.PI * 4, Math.PI * 4, 0),
        mode: VALID_MODES.has(msg.mode) ? msg.mode : 'walk',
        speed: 0,
        isIt: false,
        tagGameId: null,
        lastChatAt: 0,
        lastNoteAt: 0,
        lastAppearanceAt: 0,
        lastInviteAt: 0,
        lastPosAt: 0,
      };

      const existingPlayers = [];
      for (const other of room.players.values()) {
        existingPlayers.push(serializePlayerFull(other));
      }

      room.players.set(id, player);
      const totalOnline = getTotalPlayers();

      sendJson(ws, {
        type: 'welcome',
        id,
        roomId: room.id,
        onlineCount: totalOnline,
        players: existingPlayers,
        notes: notes.map(publicNote),
      });

      broadcastRoom(
        room,
        {
          type: 'join',
          player: serializePlayerFull(player),
          onlineCount: totalOnline,
        },
        id
      );
      return;
    }

    if (!player || !room) {
      sendJson(ws, { type: 'error', code: 'NO_HELLO', message: 'Send hello first' });
      return;
    }

    // 2) pos
    if (msg.type === 'pos') {
      if (now - player.lastPosAt < 40) return; // cap at 25Hz
      player.lastPosAt = now;
      player.x = clampFinite(msg.x, -4000, 4000, player.x);
      player.y = clampFinite(msg.y, -100, 800, player.y);
      player.z = clampFinite(msg.z, -4000, 4000, player.z);
      player.yaw = clampFinite(msg.yaw, -Math.PI * 4, Math.PI * 4, player.yaw);
      if (VALID_MODES.has(msg.mode)) player.mode = msg.mode;
      player.speed = clampFinite(msg.speed, 0, 120, 0);
      return;
    }

    // 3) appearance
    if (msg.type === 'appearance') {
      if (now - player.lastAppearanceAt < 500) return;
      player.lastAppearanceAt = now;
      player.appearance = sanitizeAppearance(msg.appearance);
      broadcastRoom(
        room,
        {
          type: 'join',
          player: serializePlayerFull(player),
          update: true,
          onlineCount: getTotalPlayers(),
        },
        player.id
      );
      if (player.tagGameId) {
        const game = room.tagGames.get(player.tagGameId);
        if (game) broadcastTagGame(room, game);
      }
      return;
    }

    // 4) chat
    if (msg.type === 'chat') {
      if (now - player.lastChatAt < CHAT_COOLDOWN_MS) {
        sendJson(ws, { type: 'error', code: 'CHAT_COOLDOWN', message: 'Wait a moment before chatting again.' });
        return;
      }
      const text = sanitizeText(msg.text, CHAT_MAX_LEN);
      if (!text) return;
      const mod = checkModeration(text);
      if (!mod.ok) {
        sendJson(ws, { type: 'error', code: 'MODERATION_BLOCKED', message: mod.reason });
        return;
      }
      const channel = msg.channel === 'bubble' ? 'bubble' : 'campus';
      player.lastChatAt = now;

      broadcastRoom(room, {
        type: 'chat',
        id: player.id,
        name: player.appearance.name,
        channel,
        text,
        x: round2(player.x),
        y: round2(player.y),
        z: round2(player.z),
        ts: now,
      });
      return;
    }

    // 5) note:add
    if (msg.type === 'note:add') {
      const waitMs = NOTE_COOLDOWN_MS - (now - player.lastNoteAt);
      if (waitMs > 0) {
        sendJson(ws, {
          type: 'error',
          code: 'NOTE_COOLDOWN',
          message: `Wait ${Math.ceil(waitMs / 1000)}s before placing another note.`,
        });
        return;
      }

      const text = sanitizeText(msg.text, NOTE_MAX_LEN);
      if (!text) {
        sendJson(ws, { type: 'error', code: 'NOTE_EMPTY', message: 'Sticky note cannot be empty.' });
        return;
      }
      const noteMod = checkModeration(text);
      if (!noteMod.ok) {
        sendJson(ws, { type: 'error', code: 'MODERATION_BLOCKED', message: noteMod.reason });
        return;
      }

      const nx = round2(clampFinite(msg.x ?? player.x, -4000, 4000, player.x));
      const ny = round2(clampFinite(msg.y ?? player.y, -100, 800, player.y));
      const nz = round2(clampFinite(msg.z ?? player.z, -4000, 4000, player.z));

      // Keep placement near player
      const placeDist = Math.hypot(nx - player.x, nz - player.z);
      if (placeDist > 20) {
        sendJson(ws, { type: 'error', code: 'NOTE_RANGE', message: 'Place sticky notes near where you stand.' });
        return;
      }

      // 3m spacing check against existing notes
      const minSq = NOTE_MIN_SPACING * NOTE_MIN_SPACING;
      for (const existing of notes) {
        const dx = existing.x - nx;
        const dy = existing.y - ny;
        const dz = existing.z - nz;
        if (dx * dx + dy * dy + dz * dz < minSq) {
          sendJson(ws, {
            type: 'error',
            code: 'NOTE_SPACING',
            message: 'Too close to another sticky note (need 3m spacing).',
          });
          return;
        }
      }

      player.lastNoteAt = now;

      // Cap at MAX_NOTES (evict oldest)
      while (notes.length >= MAX_NOTES) {
        const evicted = notes.shift();
        if (evicted) {
          broadcastAll({ type: 'note:removed', id: evicted.id });
        }
      }

      const note = {
        id: crypto.randomUUID(),
        author: player.appearance.name,
        authorId: player.id,
        text,
        x: nx,
        y: ny,
        z: nz,
        createdAt: now,
      };
      notes.push(note);
      saveJsonAtomic(NOTES_FILE, notes);

      broadcastAll({
        type: 'note:added',
        note: publicNote(note),
        authorId: player.id,
      });
      return;
    }

    // 6) note:del
    if (msg.type === 'note:del') {
      const noteId = typeof msg.id === 'string' ? msg.id : '';
      const idx = notes.findIndex((n) => n.id === noteId);
      if (idx === -1) {
        sendJson(ws, { type: 'error', code: 'NOTE_NOT_FOUND', message: 'Sticky note not found.' });
        return;
      }
      if (notes[idx].authorId !== player.id) {
        sendJson(ws, { type: 'error', code: 'NOTE_FORBIDDEN', message: 'You can only remove your own notes.' });
        return;
      }
      notes.splice(idx, 1);
      saveJsonAtomic(NOTES_FILE, notes);
      broadcastAll({ type: 'note:removed', id: noteId });
      return;
    }

    // Tag disabled in favor of Creative Fly mode
    if (typeof msg.type === 'string' && msg.type.startsWith('tag:')) {
      return;
    }

    // 7) tag:challenge
    if (msg.type === 'tag:challenge') {
      if (now - player.lastInviteAt < TAG_INVITE_COOLDOWN_MS) {
        sendJson(ws, { type: 'error', code: 'TAG_COOLDOWN', message: 'Wait a moment before challenging again.' });
        return;
      }
      const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
      if (!targetId || targetId === player.id) return;
      const target = room.players.get(targetId);
      if (!target) {
        sendJson(ws, { type: 'error', code: 'TAG_NO_TARGET', message: 'That student is no longer nearby.' });
        return;
      }
      if (player.tagGameId && target.tagGameId === player.tagGameId) {
        sendJson(ws, { type: 'error', code: 'TAG_ALREADY', message: 'Already in the same Tag match.' });
        return;
      }

      player.lastInviteAt = now;
      const invKey = `${player.id}->${target.id}`;
      room.invites.set(invKey, {
        fromId: player.id,
        toId: target.id,
        expiresAt: now + TAG_INVITE_TTL_MS,
      });

      sendJson(target.ws, {
        type: 'tag:invite',
        fromId: player.id,
        fromName: player.appearance.name,
        expiresAt: now + TAG_INVITE_TTL_MS,
      });
      return;
    }

    // 8) tag:accept
    if (msg.type === 'tag:accept') {
      const fromId = typeof msg.fromId === 'string' ? msg.fromId : '';
      const invKey = `${fromId}->${player.id}`;
      const invite = room.invites.get(invKey);
      if (!invite || now >= invite.expiresAt) {
        room.invites.delete(invKey);
        sendJson(ws, { type: 'error', code: 'TAG_EXPIRED', message: 'Tag invite expired.' });
        return;
      }
      room.invites.delete(invKey);

      const challenger = room.players.get(fromId);
      if (!challenger) {
        sendJson(ws, { type: 'error', code: 'TAG_GONE', message: 'Challenger left campus.' });
        return;
      }

      // Join challenger's active game, or player's active game, or start new 2-minute round
      let game = challenger.tagGameId ? room.tagGames.get(challenger.tagGameId) : null;
      if (game) {
        if (player.tagGameId && player.tagGameId !== game.id) {
          removePlayerFromTag(room, player, false);
        }
        game.players.add(player.id);
        player.tagGameId = game.id;
        player.isIt = false;
        broadcastTagGame(room, game, {
          event: 'joined',
          joinedName: player.appearance.name,
        });
      } else if (player.tagGameId && room.tagGames.has(player.tagGameId)) {
        game = room.tagGames.get(player.tagGameId);
        game.players.add(challenger.id);
        challenger.tagGameId = game.id;
        challenger.isIt = false;
        broadcastTagGame(room, game, {
          event: 'joined',
          joinedName: challenger.appearance.name,
        });
      } else {
        const gameId = crypto.randomBytes(6).toString('hex');
        game = {
          id: gameId,
          players: new Set([challenger.id, player.id]),
          itId: challenger.id,
          endsAt: now + TAG_ROUND_MS,
          immuneUntil: now + TAG_IMMUNITY_MS,
        };
        room.tagGames.set(gameId, game);
        challenger.tagGameId = gameId;
        challenger.isIt = true;
        player.tagGameId = gameId;
        player.isIt = false;
        broadcastTagGame(room, game, { event: 'started' });
      }
      return;
    }

    // 9) tag:leave
    if (msg.type === 'tag:leave') {
      removePlayerFromTag(room, player, true);
      return;
    }
  });

  ws.on('close', () => {
    if (!player || !room) return;
    // Remove invites involving this player
    for (const [key, inv] of room.invites) {
      if (inv.fromId === player.id || inv.toId === player.id) {
        room.invites.delete(key);
      }
    }
    removePlayerFromTag(room, player, false);
    room.players.delete(player.id);
    const totalOnline = getTotalPlayers();
    broadcastRoom(room, {
      type: 'leave',
      id: player.id,
      name: player.appearance.name,
      onlineCount: totalOnline,
    });
    cleanupRoomIfEmpty(room);
  });

  ws.on('error', () => {
    // close event follows and handles cleanup
  });
});

// --- 10Hz State Broadcast & Tag Proximity Loop ---

const stateInterval = setInterval(() => {
  const now = Date.now();
  const totalOnline = getTotalPlayers();
  for (const room of rooms.values()) {
    if (room.players.size === 0) continue;
    tickTagGames(room, now);
    const snapshot = [];
    for (const p of room.players.values()) {
      snapshot.push({
        id: p.id,
        x: round2(p.x),
        y: round2(p.y),
        z: round2(p.z),
        yaw: round2(p.yaw),
        mode: p.mode,
        speed: round2(p.speed),
        isIt: Boolean(p.isIt),
      });
    }
    broadcastRoom(room, {
      type: 'state',
      t: now,
      online: totalOnline,
      players: snapshot,
    });
  }
}, STATE_TICK_MS);

// --- 25s Ping/Pong Heartbeat ---

const heartbeatInterval = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    try {
      ws.ping();
    } catch {
      ws.terminate();
    }
  }
}, HEARTBEAT_MS);

// --- Startup & Graceful Shutdown ---

server.listen(PORT, HOST, () => {
  console.log(
    `[nus-simulator-server] listening on http://${HOST}:${PORT} (notes=${notes.length}, leaderboard=${leaderboard.length})`
  );
});

async function shutdown(signal) {
  console.log(`[nus-simulator-server] ${signal} received, shutting down...`);
  clearInterval(stateInterval);
  clearInterval(heartbeatInterval);
  for (const ws of wss.clients) {
    try {
      ws.close(1001, 'Server shutting down');
    } catch {
      // ignore
    }
  }
  await Promise.allSettled(Array.from(writeQueues.values()));
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
