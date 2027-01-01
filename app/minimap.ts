import { loadCampusMap, type CampusMapBase } from './cat-map.ts';

export interface MinimapHost {
  me(): { x: number; z: number; yaw: number };
  buses(): readonly { x: number; z: number; routeId: string }[];
  cats(): readonly { x: number; z: number; met: boolean }[];
  people(): readonly { x: number; z: number }[];
  security?: () => readonly { x: number; z: number; buggy?: boolean }[];
  missions?: () => readonly { x: number; z: number; active?: boolean }[];
  onOpenFullMap(): void;
}

interface RadarPing {
  x: number;
  z: number;
  color: string;
  age: number;
  duration: number;
}

const LAND = '#eef0ea';
const GREEN = '#cfe3c0';
const SPORT = '#b5d6a5';
const WATER = '#b4d7ea';
const BUILDING_FILL = '#c5c9d2';
const BUILDING_STROKE = '#aeb5c2';
const INK = '#1d2433';
const ACCENT = '#d4440c';
const BG = '#ffffff';
const BUS_COLOR = '#f97316';
const CAT_COLOR = '#eab308';
const NPC_COLOR = '#2563eb';
const MISSION_START_COLOR = '#eab308';
const MISSION_ACTIVE_COLOR = '#f59e0b';
const SECURITY_RED = '#ef4444';
const SECURITY_BLUE = '#2563eb';
const DEFAULT_PING_COLOR = '#ef4444';

const MIN_REPAINT_INTERVAL = 1 / 18;
const LOW_POWER_REPAINT_INTERVAL = 1 / 8;
const IDLE_ENTITY_REFRESH = 0.22;
const LOW_POWER_IDLE_REFRESH = 0.5;
const PING_DURATION = 1.35;
const FONT = "700 10px system-ui, -apple-system, 'Segoe UI', sans-serif";

function ensureMinimapStyles() {
  if (typeof document === 'undefined' || document.getElementById('minimap-css')) return;
  const style = document.createElement('style');
  style.id = 'minimap-css';
  style.textContent = `
#minimap {
  position: fixed;
  left: var(--left);
  bottom: var(--bottom);
  z-index: 17;
  width: 148px;
  height: 148px;
  padding: 4px;
  border-radius: var(--round);
  background: var(--bg);
  box-shadow: var(--shadow);
  overflow: hidden;
  transition: transform 0.12s ease-out;
}
#minimap:active {
  transform: scale(0.97);
}
#minimap canvas {
  position: static;
  inset: auto;
  display: block;
  width: 100%;
  height: 100%;
  border-radius: calc(var(--round) - 4px);
  opacity: 1;
  pointer-events: none;
  transition: none;
}
#minimap.is-phone {
  left: auto;
  bottom: auto;
  top: calc(var(--top) + 106px);
  right: var(--right);
  width: 96px;
  height: 96px;
}
body:has(#fps) #minimap.is-phone {
  top: calc(var(--top) + 150px);
}
@media (max-height: 440px) {
  #minimap.is-phone {
    top: calc(var(--top) + 60px);
    width: 80px;
    height: 80px;
  }
}
body.capturing #minimap {
  display: none !important;
}
`;
  document.head.append(style);
}

/** Always-visible GTA-style rotating corner radar minimap. */
export class Minimap {
  private host: MinimapHost;
  private phone: boolean;
  private el: HTMLButtonElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private base: CampusMapBase | null = null;
  private pings: RadarPing[] = [];
  private hidden = false;
  private lowPower = false;
  private disposed = false;

  private paintCooldown = 0;
  private idleRefresh = 0;
  private dirty = true;
  private lastX = 1e9;
  private lastZ = 1e9;
  private lastYaw = 1e9;
  private listeners = new AbortController();

  constructor(host: MinimapHost, phone: boolean) {
    ensureMinimapStyles();
    this.host = host;
    this.phone = phone;

    this.el = document.createElement('button');
    this.el.type = 'button';
    this.el.id = 'minimap';
    this.el.dataset.ui = '';
    this.el.setAttribute('aria-label', 'Open campus map');
    this.el.title = 'Open campus map (M)';
    if (phone) this.el.classList.add('is-phone');

    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('aria-hidden', 'true');
    this.ctx = this.canvas.getContext('2d');
    this.el.append(this.canvas);
    document.body.append(this.el);

    const opt = { signal: this.listeners.signal };
    this.el.addEventListener(
      'pointerdown',
      (e) => {
        e.stopPropagation();
      },
      opt,
    );
    this.el.addEventListener(
      'click',
      (e) => {
        e.stopPropagation();
        this.host.onOpenFullMap();
        this.el.blur();
      },
      opt,
    );
    window.addEventListener(
      'resize',
      () => {
        this.dirty = true;
      },
      opt,
    );

    void loadCampusMap().then((base) => {
      if (this.disposed) return;
      this.base = base;
      this.dirty = true;
      if (!this.hidden) this.paint();
    });
  }

  ping(x: number, z: number, color = DEFAULT_PING_COLOR): void {
    if (this.disposed || !Number.isFinite(x) || !Number.isFinite(z)) return;
    this.pings.push({ x, z, color, age: 0, duration: PING_DURATION });
    if (this.pings.length > 24) this.pings.shift();
    this.dirty = true;
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.el.hidden = hidden;
    if (!hidden) {
      this.dirty = true;
      this.paintCooldown = 0;
    }
  }

  setLowPower(low: boolean): void {
    if (this.lowPower === low) return;
    this.lowPower = low;
    this.dirty = true;
  }

  update(dt: number): void {
    if (this.disposed) return;
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;

    // Advance and expire pings even while hidden so stale rings never linger
    if (this.pings.length > 0) {
      for (let i = this.pings.length - 1; i >= 0; i--) {
        this.pings[i].age += safeDt;
        if (this.pings[i].age >= this.pings[i].duration) {
          this.pings.splice(i, 1);
        }
      }
      this.dirty = true;
    }

    if (this.hidden) return;

    this.paintCooldown -= safeDt;
    this.idleRefresh += safeDt;

    const me = this.host.me();
    const moved =
      Math.hypot(me.x - this.lastX, me.z - this.lastZ) > 0.35 ||
      Math.abs(me.yaw - this.lastYaw) > 0.02;

    const hasSecurity = (this.host.security?.().length ?? 0) > 0;
    const idleRefreshInterval = this.lowPower ? LOW_POWER_IDLE_REFRESH : IDLE_ENTITY_REFRESH;
    const refreshInterval = hasSecurity ? 0.11 : idleRefreshInterval;
    if (moved || this.idleRefresh >= refreshInterval) {
      this.dirty = true;
    }

    if (this.dirty && this.paintCooldown <= 0) {
      this.paint(me);
      this.dirty = false;
      this.idleRefresh = 0;
      this.paintCooldown = this.lowPower ? LOW_POWER_REPAINT_INTERVAL : MIN_REPAINT_INTERVAL;
    }
  }

  private paint(me = this.host.me()): void {
    const g = this.ctx;
    if (!g) return;

    const cssW = this.canvas.clientWidth || (this.phone ? 96 : 140);
    const cssH = this.canvas.clientHeight || (this.phone ? 96 : 140);
    const dpr = Math.min(this.lowPower ? 1 : 2, window.devicePixelRatio || 1);
    const pw = Math.max(1, Math.round(cssW * dpr));
    const ph = Math.max(1, Math.round(cssH * dpr));

    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }

    this.lastX = me.x;
    this.lastZ = me.z;
    this.lastYaw = me.yaw;

    const cx = cssW / 2;
    const cy = cssH / 2;
    const scale = this.phone ? 0.58 : 0.82; // px per world metre (~85m radius visible)
    const cosY = Math.cos(-me.yaw);
    const sinY = Math.sin(-me.yaw);

    // Helper: world (wx, wz) -> rotated screen (sx, sy) with player forward UP
    const toScreen = (wx: number, wz: number): [number, number] => {
      const dx = (wx - me.x) * scale;
      const dz = (wz - me.z) * scale;
      return [cx + dx * cosY - dz * sinY, cy + dx * sinY + dz * cosY];
    };

    // 1. Background
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = LAND;
    g.fillRect(0, 0, cssW, cssH);

    // 2. Campus vector layers (rotated so player forward points UP)
    if (this.base) {
      g.save();
      g.translate(cx, cy);
      g.rotate(-me.yaw);
      g.scale(scale, scale);
      g.translate(-me.x, -me.z);

      g.fillStyle = GREEN;
      g.fill(this.base.green);
      g.fillStyle = SPORT;
      g.fill(this.base.sport);
      g.fillStyle = WATER;
      g.fill(this.base.water);

      g.lineCap = 'round';
      g.lineJoin = 'round';
      for (const r of this.base.roads) {
        g.strokeStyle = r.colour;
        g.lineWidth = Math.max(r.width, 1.4 / scale);
        g.stroke(r.path);
      }

      g.fillStyle = BUILDING_FILL;
      g.fill(this.base.buildings);
      if (!this.lowPower) {
        g.strokeStyle = BUILDING_STROKE;
        g.lineWidth = 0.8 / scale;
        g.stroke(this.base.buildings);
      }
      g.restore();
    }

    const pad = 10;
    const rimPad = 11;
    const rx = Math.max(8, cx - rimPad);
    const ry = Math.max(8, cy - rimPad);
    const cornerR = 10;

    // Helper: project a unit direction (dirX, dirY) from center onto the rounded inner radar rim
    const clampToRim = (dirX: number, dirY: number): [number, number] => {
      const tx = Math.abs(dirX) > 1e-4 ? rx / Math.abs(dirX) : 1e6;
      const ty = Math.abs(dirY) > 1e-4 ? ry / Math.abs(dirY) : 1e6;
      const t = Math.min(tx, ty);
      let bx = cx + dirX * t;
      let by = cy + dirY * t;
      const dxCorner = Math.max(0, Math.abs(bx - cx) - (rx - cornerR));
      const dyCorner = Math.max(0, Math.abs(by - cy) - (ry - cornerR));
      const cornerDist = Math.hypot(dxCorner, dyCorner);
      if (cornerDist > cornerR) {
        const pull = (cornerDist - cornerR) / cornerDist;
        bx -= Math.sign(bx - cx) * dxCorner * pull;
        by -= Math.sign(by - cy) * dyCorner * pull;
      }
      return [bx, by];
    };

    // 3. NPCs (blue dots)
    const people = this.host.people();
    if (people.length > 0) {
      g.fillStyle = NPC_COLOR;
      g.strokeStyle = BG;
      g.lineWidth = 1.25;
      for (let i = 0; i < people.length; i++) {
        const p = people[i];
        const [sx, sy] = toScreen(p.x, p.z);
        if (sx < -pad || sx > cssW + pad || sy < -pad || sy > cssH + pad) continue;
        g.beginPath();
        g.arc(sx, sy, 2.5, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
    }

    // 4. Unpetted cats (gold dots)
    const cats = this.host.cats();
    if (cats.length > 0) {
      g.fillStyle = CAT_COLOR;
      g.strokeStyle = '#713f12';
      g.lineWidth = 1.2;
      for (let i = 0; i < cats.length; i++) {
        const c = cats[i];
        if (c.met) continue;
        const [sx, sy] = toScreen(c.x, c.z);
        if (sx < -pad || sx > cssW + pad || sy < -pad || sy > cssH + pad) continue;
        g.beginPath();
        g.arc(sx, sy, 3.2, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
    }

    // 5. Live ISB buses (orange dots)
    const buses = this.host.buses();
    if (buses.length > 0) {
      g.fillStyle = BUS_COLOR;
      g.strokeStyle = BG;
      g.lineWidth = 1.5;
      for (let i = 0; i < buses.length; i++) {
        const b = buses[i];
        const [sx, sy] = toScreen(b.x, b.z);
        if (sx < -pad || sx > cssW + pad || sy < -pad || sy > cssH + pad) continue;
        g.beginPath();
        g.arc(sx, sy, 4.0, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
    }

    // 5b. Mission start beacons (gold diamonds) & active objective waypoints (gold ring + dot or rim chevron)
    const offRimChevrons: { bx: number; by: number; angle: number }[] = [];
    const missions = this.host.missions?.();
    if (missions && missions.length > 0) {
      for (let i = 0; i < missions.length; i++) {
        const m = missions[i];
        const [sx, sy] = toScreen(m.x, m.z);
        if (m.active) {
          const dx = sx - cx;
          const dy = sy - cy;
          const dist = Math.hypot(dx, dy);
          if (dist > 1e-3) {
            const ux = dx / dist;
            const uy = dy / dist;
            const [bx, by] = clampToRim(ux, uy);
            const rimDist = Math.hypot(bx - cx, by - cy);
            if (dist > rimDist) {
              offRimChevrons.push({ bx, by, angle: Math.atan2(ux, -uy) });
              continue;
            }
          }
          g.save();
          g.beginPath();
          g.arc(sx, sy, 8.2, 0, Math.PI * 2);
          g.strokeStyle = MISSION_ACTIVE_COLOR;
          g.lineWidth = 2;
          g.stroke();

          g.beginPath();
          g.arc(sx, sy, 4.2, 0, Math.PI * 2);
          g.fillStyle = MISSION_ACTIVE_COLOR;
          g.fill();
          g.strokeStyle = INK;
          g.lineWidth = 1.4;
          g.stroke();
          g.restore();
        } else {
          if (sx < -pad || sx > cssW + pad || sy < -pad || sy > cssH + pad) continue;
          const r = 4.6;
          g.save();
          g.beginPath();
          g.moveTo(sx, sy - r);
          g.lineTo(sx + r, sy);
          g.lineTo(sx, sy + r);
          g.lineTo(sx - r, sy);
          g.closePath();
          g.fillStyle = MISSION_START_COLOR;
          g.fill();
          g.strokeStyle = INK;
          g.lineWidth = 1.5;
          g.stroke();
          g.restore();
        }
      }
    }

    // 5c. Campus Security units (alternating red/blue flashing dots with crisp white outline)
    const security = this.host.security?.();
    if (security && security.length > 0) {
      const flashRed = Math.floor(performance.now() / 220) % 2 === 0;
      g.fillStyle = flashRed ? SECURITY_RED : SECURITY_BLUE;
      g.strokeStyle = BG;
      g.lineWidth = 1.6;
      for (let i = 0; i < security.length; i++) {
        const s = security[i];
        const [sx, sy] = toScreen(s.x, s.z);
        if (sx < -pad || sx > cssW + pad || sy < -pad || sy > cssH + pad) continue;
        g.beginPath();
        g.arc(sx, sy, s.buggy ? 4.5 : 3.5, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
    }

    // 6. Active fading ping rings (explosions / gunfire)
    for (let i = 0; i < this.pings.length; i++) {
      const p = this.pings[i];
      const t = Math.min(1, p.age / p.duration);
      const alpha = (1 - t) * (1 - t);
      if (alpha <= 0.01) continue;
      const [sx, sy] = toScreen(p.x, p.z);
      if (sx < -28 || sx > cssW + 28 || sy < -28 || sy > cssH + 28) continue;

      g.save();
      g.globalAlpha = alpha;
      g.strokeStyle = p.color;
      g.lineWidth = 2.2;
      g.beginPath();
      g.arc(sx, sy, 4 + t * 20, 0, Math.PI * 2);
      g.stroke();

      g.fillStyle = p.color;
      g.beginPath();
      g.arc(sx, sy, Math.max(1.5, 3.5 * (1 - t)), 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    // 7. Center directional player arrow (always pointing strictly UP)
    g.save();
    g.translate(cx, cy);
    g.beginPath();
    g.moveTo(0, -8);
    g.lineTo(5.8, 6.2);
    g.lineTo(0, 3.1);
    g.lineTo(-5.8, 6.2);
    g.closePath();
    g.strokeStyle = BG;
    g.lineWidth = 2.6;
    g.lineJoin = 'round';
    g.stroke();
    g.fillStyle = ACCENT;
    g.fill();
    g.restore();

    // 7b. Directional golden chevrons on the radar rim for off-radar active mission waypoints
    if (offRimChevrons.length > 0) {
      for (let i = 0; i < offRimChevrons.length; i++) {
        const c = offRimChevrons[i];
        g.save();
        g.translate(c.bx, c.by);
        g.rotate(c.angle);
        g.beginPath();
        g.moveTo(0, -6.2);
        g.lineTo(5.0, 4.2);
        g.lineTo(0, 1.6);
        g.lineTo(-5.0, 4.2);
        g.closePath();
        g.fillStyle = MISSION_ACTIVE_COLOR;
        g.fill();
        g.strokeStyle = INK;
        g.lineWidth = 1.5;
        g.lineJoin = 'round';
        g.stroke();
        g.restore();
      }
    }

    // 8. North ('N') compass badge along the inner rim
    const [bx, by] = clampToRim(-Math.sin(me.yaw), -Math.cos(me.yaw));

    g.save();
    g.beginPath();
    g.arc(bx, by, 7.5, 0, Math.PI * 2);
    g.fillStyle = INK;
    g.fill();
    g.strokeStyle = BG;
    g.lineWidth = 1.5;
    g.stroke();
    g.fillStyle = BG;
    g.font = FONT;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('N', bx, by + 0.5);
    g.restore();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.listeners.abort();
    this.el.remove();
  }
}
