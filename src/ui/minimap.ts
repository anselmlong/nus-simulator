import type {
  BuildingStyle,
  BusSnapshot,
  CanteenDef,
  LanduseKind,
  RemotePlayer,
  RoadKind,
  WorldData,
} from '../types';

export interface MinimapCallbacks {
  onTeleport: (x: number, z: number) => void;
  canTeleport: () => boolean;
}

type PoiCategory = 'all' | 'area' | 'canteen' | 'bus' | 'building';

interface PoiItem {
  name: string;
  sub: string;
  category: Exclude<PoiCategory, 'all'>;
  x: number;
  z: number;
  priority: number;
}

const BASE_SIZE = 1400;

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function landuseColor(kind: LanduseKind): string {
  switch (kind) {
    case 'forest':
      return '#0f2922';
    case 'grass':
    case 'park':
      return '#133229';
    case 'pitch':
    case 'track':
      return '#183f31';
    case 'water':
    case 'pool':
      return '#103b5e';
    case 'plaza':
      return '#1b2b45';
    case 'parking':
      return '#152136';
    default:
      return '#13243b';
  }
}

function buildingColors(style: BuildingStyle): { fill: string; stroke: string } {
  switch (style) {
    case 'landmark':
      return { fill: '#2c5385', stroke: 'rgba(239, 124, 0, 0.72)' };
    case 'utown':
      return { fill: '#284973', stroke: 'rgba(130, 185, 245, 0.48)' };
    case 'canteen':
      return { fill: '#6e4720', stroke: 'rgba(239, 124, 0, 0.85)' };
    case 'academic':
    case 'glass':
      return { fill: '#223857', stroke: 'rgba(155, 185, 224, 0.3)' };
    case 'hall':
    case 'rc':
      return { fill: '#273652', stroke: 'rgba(170, 190, 220, 0.26)' };
    case 'sports':
      return { fill: '#1e3e52', stroke: 'rgba(120, 200, 230, 0.3)' };
    case 'transit':
      return { fill: '#334866', stroke: 'rgba(239, 124, 0, 0.48)' };
    default:
      return { fill: '#1c2d47', stroke: 'rgba(145, 170, 205, 0.22)' };
  }
}

function roadStyle(kind: RoadKind): { color: string; width: number } {
  switch (kind) {
    case 'expressway':
      return { color: '#475e80', width: 5.5 };
    case 'primary':
      return { color: '#374f72', width: 3.8 };
    case 'secondary':
      return { color: '#2e4466', width: 3.0 };
    case 'campus':
      return { color: '#283d5c', width: 2.3 };
    case 'service':
      return { color: '#21334d', width: 1.5 };
    case 'cycleway':
      return { color: '#2b4d5a', width: 1.4 };
    case 'covered':
      return { color: '#2c3d59', width: 1.3 };
    case 'footway':
    case 'steps':
    default:
      return { color: '#1d2d45', width: 1.0 };
  }
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export class MinimapSystem {
  public isOpen = false;
  public miniVisible = true;

  private readonly container: HTMLElement;
  private readonly world: WorldData;
  private readonly callbacks: MinimapCallbacks;

  // World-to-base-canvas projection (square 1:1 meter aspect)
  private readonly mapMinX: number;
  private readonly mapMinZ: number;
  private readonly mapSpan: number;
  private readonly baseCanvas: HTMLCanvasElement;

  // Corner mini-radar DOM
  private miniWrapEl: HTMLDivElement;
  private miniCanvas: HTMLCanvasElement;
  private miniCtx: CanvasRenderingContext2D;

  // Full-screen interactive map DOM
  private modalEl: HTMLDivElement;
  private searchInputEl: HTMLInputElement;
  private poiListEl: HTMLDivElement;
  private filterBtns: HTMLButtonElement[] = [];
  private viewportEl: HTMLDivElement;
  private fullCanvas: HTMLCanvasElement;
  private fullCtx: CanvasRenderingContext2D;
  private hoverTipEl: HTMLDivElement;
  private mapToastEl: HTMLDivElement;
  private mapToastTimer: number | null = null;

  // Full-map camera state (pan in baseCanvas coordinates 0..BASE_SIZE)
  private viewZoom = 1.15;
  private viewCenterX = BASE_SIZE / 2;
  private viewCenterY = BASE_SIZE / 2;
  private isDragging = false;
  private dragMoved = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragOriginCenterX = 0;
  private dragOriginCenterY = 0;

  // POI search & waypoint
  private pois: PoiItem[] = [];
  private activeCategory: PoiCategory = 'all';
  private searchQuery = '';
  private waypoint: { x: number; z: number } | null = null;

  // Latest live state snapshot for interactive redraws
  private playerX = 0;
  private playerZ = 0;
  private playerYaw = 0;
  private lastBuses: BusSnapshot[] = [];
  private lastRemotes: RemotePlayer[] = [];
  private lastCanteens: CanteenDef[] = [];
  private lastVisited: Set<string> = new Set();

  constructor(container: HTMLElement, world: WorldData, callbacks: MinimapCallbacks) {
    this.container = container;
    this.world = world;
    this.callbacks = callbacks;

    // Compute square bounding box with comfortable padding
    const b = world.bounds;
    const pad = 60;
    const spanX = Math.max(100, b.maxX - b.minX + pad * 2);
    const spanZ = Math.max(100, b.maxZ - b.minZ + pad * 2);
    this.mapSpan = Math.max(spanX, spanZ);
    const cx = (b.minX + b.maxX) / 2;
    const cz = (b.minZ + b.maxZ) / 2;
    this.mapMinX = cx - this.mapSpan / 2;
    this.mapMinZ = cz - this.mapSpan / 2;

    this.baseCanvas = document.createElement('canvas');
    this.baseCanvas.width = BASE_SIZE;
    this.baseCanvas.height = BASE_SIZE;
    this.renderStaticBaseMap();

    this.pois = this.buildPoiList();
    this.lastCanteens = world.canteens;

    // Corner mini-radar
    this.miniWrapEl = document.createElement('div');
    this.miniWrapEl.className = 'minimap-corner';
    this.miniWrapEl.title = 'Click to open full campus map (M)';
    this.miniWrapEl.innerHTML = `
      <canvas></canvas>
      <div class="minimap-compass">N</div>
      <div class="minimap-hint">M</div>
    `;
    this.container.appendChild(this.miniWrapEl);
    this.miniCanvas = this.miniWrapEl.querySelector('canvas') as HTMLCanvasElement;
    this.miniCtx = this.miniCanvas.getContext('2d') as CanvasRenderingContext2D;

    this.miniWrapEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.open();
    });

    // Full-screen interactive map modal
    this.modalEl = document.createElement('div');
    this.modalEl.className = 'map-modal hidden';
    this.modalEl.innerHTML = `
      <div class="map-shell" role="dialog" aria-modal="true" aria-label="NUS Campus Map">
        <aside class="map-sidebar">
          <div class="map-sidebar-head">
            <div class="map-title-row">
              <h2 class="map-title">NUS Campus Map</h2>
              <button type="button" class="icon-btn" data-action="close-map" aria-label="Close Map">✕</button>
            </div>
            <input type="search" class="glass-input" placeholder="Search buildings, canteens, stops…" autocomplete="off" />
            <div class="map-filter-row">
              <button type="button" class="map-filter-chip active" data-cat="all">All</button>
              <button type="button" class="map-filter-chip" data-cat="area">Areas</button>
              <button type="button" class="map-filter-chip" data-cat="canteen">Canteens</button>
              <button type="button" class="map-filter-chip" data-cat="bus">Bus Stops</button>
              <button type="button" class="map-filter-chip" data-cat="building">Buildings</button>
            </div>
          </div>
          <div class="map-poi-list"></div>
        </aside>

        <div class="map-viewport">
          <canvas></canvas>
          <div class="map-hover-tip"></div>
          <div class="map-toast"></div>
          <div class="map-toolbar">
            <button type="button" class="map-tool-btn" data-tool="zoom-in" title="Zoom In">+</button>
            <button type="button" class="map-tool-btn" data-tool="zoom-out" title="Zoom Out">−</button>
            <button type="button" class="map-tool-btn" data-tool="center" title="Center on You">◎</button>
            <button type="button" class="map-tool-btn" data-tool="reset" title="Fit Campus">⊞</button>
          </div>
          <div class="map-legend">
            <div class="map-legend-items">
              <span><span class="legend-dot" style="background:#ef7c00;"></span>Canteens</span>
              <span><span class="legend-dot" style="background:#38bdf8;"></span>Players</span>
              ${world.busRoutes
                .map(
                  (r) =>
                    `<span><span class="legend-dot" style="background:${escapeHtml(r.color)};"></span>${escapeHtml(r.id)}</span>`
                )
                .join('')}
            </div>
            <span>Click to teleport · Right-click to pin waypoint</span>
          </div>
        </div>
      </div>
    `;
    this.container.appendChild(this.modalEl);

    this.searchInputEl = this.modalEl.querySelector('input[type="search"]') as HTMLInputElement;
    this.poiListEl = this.modalEl.querySelector('.map-poi-list') as HTMLDivElement;
    this.filterBtns = Array.from(this.modalEl.querySelectorAll<HTMLButtonElement>('[data-cat]'));
    this.viewportEl = this.modalEl.querySelector('.map-viewport') as HTMLDivElement;
    this.fullCanvas = this.viewportEl.querySelector('canvas') as HTMLCanvasElement;
    this.fullCtx = this.fullCanvas.getContext('2d') as CanvasRenderingContext2D;
    this.hoverTipEl = this.viewportEl.querySelector('.map-hover-tip') as HTMLDivElement;
    this.mapToastEl = this.viewportEl.querySelector('.map-toast') as HTMLDivElement;

    this.bindMapEvents();
    this.renderPoiList();
  }

  private worldToBase(x: number, z: number): [number, number] {
    const bx = ((x - this.mapMinX) / this.mapSpan) * BASE_SIZE;
    const by = ((z - this.mapMinZ) / this.mapSpan) * BASE_SIZE;
    return [bx, by];
  }

  private baseToWorld(bx: number, by: number): [number, number] {
    const x = this.mapMinX + (bx / BASE_SIZE) * this.mapSpan;
    const z = this.mapMinZ + (by / BASE_SIZE) * this.mapSpan;
    return [x, z];
  }

  private renderStaticBaseMap(): void {
    const ctx = this.baseCanvas.getContext('2d');
    if (!ctx) return;

    // Midnight cartographic base
    ctx.fillStyle = '#081224';
    ctx.fillRect(0, 0, BASE_SIZE, BASE_SIZE);

    // Subtle coordinate grid
    ctx.strokeStyle = 'rgba(245, 242, 235, 0.035)';
    ctx.lineWidth = 1;
    const gridStep = BASE_SIZE / 14;
    ctx.beginPath();
    for (let i = 1; i < 14; i++) {
      const p = i * gridStep;
      ctx.moveTo(p, 0);
      ctx.lineTo(p, BASE_SIZE);
      ctx.moveTo(0, p);
      ctx.lineTo(BASE_SIZE, p);
    }
    ctx.stroke();

    // 1. Landuse polygons
    const landuseOrder: LanduseKind[] = [
      'forest',
      'grass',
      'park',
      'parking',
      'plaza',
      'pitch',
      'track',
      'water',
      'pool',
    ];
    for (const kind of landuseOrder) {
      ctx.fillStyle = landuseColor(kind);
      for (const lu of this.world.landuse) {
        if (lu.kind !== kind || lu.poly.length < 3) continue;
        ctx.beginPath();
        for (let i = 0; i < lu.poly.length; i++) {
          const [bx, by] = this.worldToBase(lu.poly[i][0], lu.poly[i][1]);
          if (i === 0) ctx.moveTo(bx, by);
          else ctx.lineTo(bx, by);
        }
        ctx.closePath();
        ctx.fill();
        if (kind === 'pitch' || kind === 'track' || kind === 'pool') {
          ctx.strokeStyle = 'rgba(245, 242, 235, 0.14)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }

    // 2. Roads (footways first, expressways on top)
    const roadOrder: RoadKind[] = [
      'footway',
      'steps',
      'covered',
      'cycleway',
      'service',
      'campus',
      'secondary',
      'primary',
      'expressway',
    ];
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const kind of roadOrder) {
      const st = roadStyle(kind);
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.width;
      ctx.beginPath();
      for (const road of this.world.roads) {
        if (road.kind !== kind || road.pts.length < 2) continue;
        for (let i = 0; i < road.pts.length; i++) {
          const [bx, by] = this.worldToBase(road.pts[i][0], road.pts[i][1]);
          if (i === 0) ctx.moveTo(bx, by);
          else ctx.lineTo(bx, by);
        }
      }
      ctx.stroke();
    }

    // 3. ISB Bus Routes
    for (const route of this.world.busRoutes) {
      if (route.pts.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = route.color;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      for (let i = 0; i < route.pts.length; i++) {
        const [bx, by] = this.worldToBase(route.pts[i][0], route.pts[i][1]);
        if (i === 0) ctx.moveTo(bx, by);
        else ctx.lineTo(bx, by);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 4. Buildings
    for (const bld of this.world.buildings) {
      if (bld.poly.length < 3) continue;
      const col = buildingColors(bld.style);
      ctx.beginPath();
      for (let i = 0; i < bld.poly.length; i++) {
        const [bx, by] = this.worldToBase(bld.poly[i][0], bld.poly[i][1]);
        if (i === 0) ctx.moveTo(bx, by);
        else ctx.lineTo(bx, by);
      }
      ctx.closePath();
      ctx.fillStyle = col.fill;
      ctx.fill();
      ctx.strokeStyle = col.stroke;
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    // 5. Bus stops
    for (const stop of this.world.busStops) {
      const [bx, by] = this.worldToBase(stop.x, stop.z);
      ctx.beginPath();
      ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#0c1b36';
      ctx.fill();
      ctx.strokeStyle = '#7ec0ff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // 6. Area Labels
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const sortedAreas = [...this.world.areas].sort((a, b) => b.priority - a.priority);
    const placedLabels: { x: number; y: number }[] = [];

    for (const area of sortedAreas) {
      const [bx, by] = this.worldToBase(area.x, area.z);
      const tooClose = placedLabels.some((p) => Math.hypot(p.x - bx, p.y - by) < 62);
      if (tooClose) continue;
      placedLabels.push({ x: bx, y: by });

      const fontSize = area.priority >= 8 ? 15 : 12.5;
      ctx.font = `500 ${fontSize}px Inter, system-ui, sans-serif`;
      const label = area.name.toUpperCase();
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(6, 12, 26, 0.86)';
      ctx.strokeText(label, bx, by);
      ctx.fillStyle = 'rgba(245, 242, 235, 0.86)';
      ctx.fillText(label, bx, by);
    }
  }

  private buildPoiList(): PoiItem[] {
    const items: PoiItem[] = [];

    for (const a of this.world.areas) {
      const [x, z] = a.teleport ?? [a.x, a.z];
      items.push({
        name: a.name,
        sub: a.subtitle,
        category: 'area',
        x,
        z,
        priority: 100 + a.priority,
      });
    }

    for (const c of this.world.canteens) {
      items.push({
        name: c.name,
        sub: `${c.area} · ${c.tagline}`,
        category: 'canteen',
        x: c.x,
        z: c.z,
        priority: 90,
      });
    }

    for (const s of this.world.busStops) {
      items.push({
        name: s.name,
        sub: `ISB ${s.routes.join(' · ')}`,
        category: 'bus',
        x: s.x,
        z: s.z,
        priority: 70,
      });
    }

    const seenBld = new Set<string>();
    for (const b of this.world.buildings) {
      if (!b.name) continue;
      const key = b.name.toLowerCase();
      if (seenBld.has(key)) continue;
      seenBld.add(key);
      items.push({
        name: b.name,
        sub: b.area ? b.area : b.style,
        category: 'building',
        x: b.cx,
        z: b.cz,
        priority: b.landmark ? 85 : 50,
      });
    }

    items.sort((a, b) => b.priority - a.priority || a.name.localeCompare(b.name));
    return items;
  }

  private renderPoiList(): void {
    const q = this.searchQuery.trim().toLowerCase();
    const matches = this.pois
      .filter((item) => {
        if (this.activeCategory !== 'all' && item.category !== this.activeCategory) return false;
        if (!q) return true;
        return item.name.toLowerCase().includes(q) || item.sub.toLowerCase().includes(q);
      })
      .slice(0, 80);

    if (matches.length === 0) {
      this.poiListEl.innerHTML = `<div class="lb-empty">No matching places found.</div>`;
      return;
    }

    const badgeLabel = (cat: PoiItem['category']) => {
      if (cat === 'canteen') return 'Canteen';
      if (cat === 'bus') return 'ISB';
      if (cat === 'area') return 'Area';
      return 'Bldg';
    };

    this.poiListEl.innerHTML = matches
      .map(
        (item, idx) => `
          <button type="button" class="map-poi-item" data-poi-idx="${idx}">
            <div class="map-poi-main">
              <span class="map-poi-name">${escapeHtml(item.name)}</span>
              <span class="map-poi-sub">${escapeHtml(item.sub)}</span>
            </div>
            <span class="map-poi-badge ${item.category}">${badgeLabel(item.category)}</span>
          </button>
        `
      )
      .join('');

    this.poiListEl.querySelectorAll<HTMLButtonElement>('[data-poi-idx]').forEach((btn) => {
      const idx = Number(btn.dataset.poiIdx);
      const item = matches[idx];
      if (!item) return;
      btn.addEventListener('click', () => {
        const [bx, by] = this.worldToBase(item.x, item.z);
        this.viewCenterX = bx;
        this.viewCenterY = by;
        this.viewZoom = Math.max(this.viewZoom, 2.4);
        this.clampView();
        this.drawFullMap();

        if (this.callbacks.canTeleport()) {
          this.callbacks.onTeleport(item.x, item.z);
          this.close();
        } else {
          this.waypoint = { x: item.x, z: item.z };
          this.showMapToast('Teleport disabled during Canteen Hop — pinned waypoint instead!');
          this.drawFullMap();
        }
      });
    });
  }

  private bindMapEvents(): void {
    this.modalEl.addEventListener('click', (e) => {
      if (e.target === this.modalEl) this.close();
    });

    this.modalEl.querySelector('[data-action="close-map"]')?.addEventListener('click', () => {
      this.close();
    });

    this.searchInputEl.addEventListener('input', () => {
      this.searchQuery = this.searchInputEl.value;
      this.renderPoiList();
    });

    this.filterBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeCategory = btn.dataset.cat as PoiCategory;
        this.filterBtns.forEach((b) => b.classList.toggle('active', b === btn));
        this.renderPoiList();
      });
    });

    this.modalEl.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tool = btn.dataset.tool;
        if (tool === 'zoom-in') {
          this.viewZoom = Math.min(6.0, this.viewZoom * 1.32);
        } else if (tool === 'zoom-out') {
          this.viewZoom = Math.max(0.85, this.viewZoom / 1.32);
        } else if (tool === 'center') {
          const [bx, by] = this.worldToBase(this.playerX, this.playerZ);
          this.viewCenterX = bx;
          this.viewCenterY = by;
          this.viewZoom = Math.max(this.viewZoom, 2.0);
        } else if (tool === 'reset') {
          this.viewCenterX = BASE_SIZE / 2;
          this.viewCenterY = BASE_SIZE / 2;
          this.viewZoom = 1.05;
        }
        this.clampView();
        this.drawFullMap();
      });
    });

    // Pan & click-to-teleport on fullCanvas
    this.fullCanvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      this.isDragging = true;
      this.dragMoved = false;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.dragOriginCenterX = this.viewCenterX;
      this.dragOriginCenterY = this.viewCenterY;
      this.viewportEl.classList.add('dragging');
      this.fullCanvas.setPointerCapture(e.pointerId);
    });

    this.fullCanvas.addEventListener('pointermove', (e) => {
      const rect = this.fullCanvas.getBoundingClientRect();
      if (this.isDragging) {
        const dx = e.clientX - this.dragStartX;
        const dy = e.clientY - this.dragStartY;
        if (Math.hypot(dx, dy) > 4) this.dragMoved = true;
        const scale = this.getFullMapScale(rect.width, rect.height);
        this.viewCenterX = this.dragOriginCenterX - dx / scale;
        this.viewCenterY = this.dragOriginCenterY - dy / scale;
        this.clampView();
        this.drawFullMap();
        return;
      }

      // Hover nearest POI tooltip
      const [wx, wz] = this.screenToWorld(e.clientX, e.clientY);
      const nearest = this.findNearestPoi(wx, wz, 55 / Math.max(1, this.viewZoom * 0.5));
      if (nearest) {
        this.hoverTipEl.textContent = `${nearest.name} · ${nearest.sub}`;
        this.hoverTipEl.classList.add('visible');
      } else {
        this.hoverTipEl.classList.remove('visible');
      }
    });

    this.fullCanvas.addEventListener('pointerup', (e) => {
      if (!this.isDragging) return;
      this.isDragging = false;
      this.viewportEl.classList.remove('dragging');
      if (!this.dragMoved && e.button === 0) {
        const [wx, wz] = this.screenToWorld(e.clientX, e.clientY);
        if (this.callbacks.canTeleport()) {
          this.callbacks.onTeleport(wx, wz);
          this.close();
        } else {
          this.showMapToast('Teleporting is disabled during Canteen Hop!');
        }
      }
    });

    this.fullCanvas.addEventListener('pointercancel', () => {
      this.isDragging = false;
      this.viewportEl.classList.remove('dragging');
    });

    // Wheel zoom toward cursor
    this.fullCanvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const rect = this.fullCanvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const oldScale = this.getFullMapScale(rect.width, rect.height);
        const beforeBx = this.viewCenterX + (mx - rect.width / 2) / oldScale;
        const beforeBy = this.viewCenterY + (my - rect.height / 2) / oldScale;

        const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
        this.viewZoom = Math.max(0.85, Math.min(6.0, this.viewZoom * factor));

        const newScale = this.getFullMapScale(rect.width, rect.height);
        this.viewCenterX = beforeBx - (mx - rect.width / 2) / newScale;
        this.viewCenterY = beforeBy - (my - rect.height / 2) / newScale;
        this.clampView();
        this.drawFullMap();
      },
      { passive: false }
    );

    // Right-click waypoint marker
    this.fullCanvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const [wx, wz] = this.screenToWorld(e.clientX, e.clientY);
      if (this.waypoint && Math.hypot(this.waypoint.x - wx, this.waypoint.z - wz) < 30) {
        this.waypoint = null;
        this.showMapToast('Waypoint cleared');
      } else {
        this.waypoint = { x: wx, z: wz };
        const dist = Math.round(Math.hypot(wx - this.playerX, wz - this.playerZ));
        this.showMapToast(`Waypoint pinned (${dist}m away)`);
      }
      this.drawFullMap();
    });

    window.addEventListener('resize', () => {
      if (this.isOpen) this.drawFullMap();
    });
  }

  private getFullMapScale(viewW: number, viewH: number): number {
    return (Math.min(viewW, viewH) / BASE_SIZE) * this.viewZoom;
  }

  private screenToWorld(clientX: number, clientY: number): [number, number] {
    const rect = this.fullCanvas.getBoundingClientRect();
    const scale = this.getFullMapScale(rect.width, rect.height);
    const bx = this.viewCenterX + (clientX - rect.left - rect.width / 2) / scale;
    const by = this.viewCenterY + (clientY - rect.top - rect.height / 2) / scale;
    return this.baseToWorld(bx, by);
  }

  private clampView(): void {
    this.viewCenterX = Math.max(80, Math.min(BASE_SIZE - 80, this.viewCenterX));
    this.viewCenterY = Math.max(80, Math.min(BASE_SIZE - 80, this.viewCenterY));
  }

  private findNearestPoi(wx: number, wz: number, maxDist: number): PoiItem | null {
    let best: PoiItem | null = null;
    let bestD = maxDist;
    for (const p of this.pois) {
      const d = Math.hypot(p.x - wx, p.z - wz);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  private showMapToast(msg: string): void {
    this.mapToastEl.textContent = msg;
    this.mapToastEl.classList.add('visible');
    if (this.mapToastTimer !== null) {
      window.clearTimeout(this.mapToastTimer);
    }
    this.mapToastTimer = window.setTimeout(() => {
      this.mapToastEl.classList.remove('visible');
      this.mapToastTimer = null;
    }, 2400);
  }

  public open(): void {
    this.isOpen = true;
    this.modalEl.classList.remove('hidden');
    const [bx, by] = this.worldToBase(this.playerX, this.playerZ);
    this.viewZoom = Math.max(this.viewZoom, 1.35);
    this.viewCenterX = Math.max(460, Math.min(BASE_SIZE - 460, bx));
    this.viewCenterY = Math.max(380, Math.min(BASE_SIZE - 380, by));
    requestAnimationFrame(() => this.drawFullMap());
  }

  public close(): void {
    this.isOpen = false;
    this.modalEl.classList.add('hidden');
  }

  public toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  public toggleMini(): void {
    this.miniVisible = !this.miniVisible;
    this.miniWrapEl.classList.toggle('hidden', !this.miniVisible);
  }

  public update(
    playerX: number,
    playerZ: number,
    playerYaw: number,
    buses: BusSnapshot[],
    remotes: RemotePlayer[],
    canteens: CanteenDef[],
    visitedCanteens: Set<string>
  ): void {
    this.playerX = playerX;
    this.playerZ = playerZ;
    this.playerYaw = playerYaw;
    this.lastBuses = buses;
    this.lastRemotes = remotes;
    this.lastCanteens = canteens;
    this.lastVisited = visitedCanteens;

    // Auto-clear waypoint once player arrives within 18m
    if (this.waypoint && Math.hypot(this.waypoint.x - playerX, this.waypoint.z - playerZ) < 18) {
      this.waypoint = null;
    }

    if (this.miniVisible && !this.isOpen) {
      this.drawMiniRadar();
    }
    if (this.isOpen) {
      this.drawFullMap();
    }
  }

  private drawMiniRadar(): void {
    const rect = this.miniWrapEl.getBoundingClientRect();
    const cssSize = Math.max(100, Math.round(rect.width || 186));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetPx = Math.round(cssSize * dpr);

    if (this.miniCanvas.width !== targetPx || this.miniCanvas.height !== targetPx) {
      this.miniCanvas.width = targetPx;
      this.miniCanvas.height = targetPx;
    }

    const ctx = this.miniCtx;
    ctx.save();
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#081224';
    ctx.fillRect(0, 0, cssSize, cssSize);

    // Local 320m window centered on player
    const viewMeters = 320;
    const baseCropSpan = (viewMeters / this.mapSpan) * BASE_SIZE;
    const [pbx, pby] = this.worldToBase(this.playerX, this.playerZ);
    const sx = pbx - baseCropSpan / 2;
    const sy = pby - baseCropSpan / 2;
    const pxPerMeter = cssSize / viewMeters;

    ctx.drawImage(
      this.baseCanvas,
      sx,
      sy,
      baseCropSpan,
      baseCropSpan,
      0,
      0,
      cssSize,
      cssSize
    );

    const toMini = (wx: number, wz: number): [number, number] => [
      cssSize / 2 + (wx - this.playerX) * pxPerMeter,
      cssSize / 2 + (wz - this.playerZ) * pxPerMeter,
    ];

    // Golden canteen stars
    for (const c of this.lastCanteens) {
      const [mx, my] = toMini(c.x, c.z);
      if (mx < -12 || mx > cssSize + 12 || my < -12 || my > cssSize + 12) continue;
      const visited = this.lastVisited.has(c.id);
      drawStar(ctx, mx, my, 6.2, 2.8);
      ctx.fillStyle = visited ? 'rgba(239, 124, 0, 0.38)' : '#ffb238';
      ctx.fill();
      ctx.strokeStyle = visited ? 'rgba(245, 242, 235, 0.45)' : '#fff4d6';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Live ISB buses
    for (const bus of this.lastBuses) {
      const [mx, my] = toMini(bus.x, bus.z);
      if (mx < -10 || mx > cssSize + 10 || my < -10 || my > cssSize + 10) continue;
      ctx.beginPath();
      ctx.arc(mx, my, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = bus.color || '#ef7c00';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Remote online players
    for (const r of this.lastRemotes) {
      const [mx, my] = toMini(r.x, r.z);
      if (mx < -8 || mx > cssSize + 8 || my < -8 || my > cssSize + 8) continue;
      ctx.beginPath();
      ctx.arc(mx, my, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      ctx.strokeStyle = '#081224';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Waypoint marker or edge direction indicator
    if (this.waypoint) {
      const [wx, wy] = toMini(this.waypoint.x, this.waypoint.z);
      const half = cssSize / 2;
      const dx = wx - half;
      const dy = wy - half;
      const dist = Math.hypot(dx, dy);
      if (dist <= half - 12) {
        ctx.beginPath();
        ctx.arc(wx, wy, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#ef7c00';
        ctx.fill();
        ctx.strokeStyle = '#f5f2eb';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else {
        const angle = Math.atan2(dy, dx);
        const edgeR = half - 12;
        const ex = half + Math.cos(angle) * edgeR;
        const ey = half + Math.sin(angle) * edgeR;
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(angle + Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(4.5, 4);
        ctx.lineTo(-4.5, 4);
        ctx.closePath();
        ctx.fillStyle = '#ef7c00';
        ctx.fill();
        ctx.restore();
      }
    }

    // Player chevron in center
    this.drawPlayerMarker(ctx, cssSize / 2, cssSize / 2, this.playerYaw, 7.5);

    ctx.restore();
  }

  private drawFullMap(): void {
    const rect = this.viewportEl.getBoundingClientRect();
    const viewW = Math.max(200, Math.round(rect.width));
    const viewH = Math.max(200, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pxW = Math.round(viewW * dpr);
    const pxH = Math.round(viewH * dpr);

    if (this.fullCanvas.width !== pxW || this.fullCanvas.height !== pxH) {
      this.fullCanvas.width = pxW;
      this.fullCanvas.height = pxH;
    }

    const ctx = this.fullCtx;
    ctx.save();
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#071122';
    ctx.fillRect(0, 0, viewW, viewH);

    const scale = this.getFullMapScale(viewW, viewH);
    const drawX = viewW / 2 - this.viewCenterX * scale;
    const drawY = viewH / 2 - this.viewCenterY * scale;
    const drawSize = BASE_SIZE * scale;

    ctx.drawImage(this.baseCanvas, drawX, drawY, drawSize, drawSize);

    const toScreen = (wx: number, wz: number): [number, number] => {
      const [bx, by] = this.worldToBase(wx, wz);
      return [drawX + bx * scale, drawY + by * scale];
    };

    // Waypoint dashed route line + pin
    if (this.waypoint) {
      const [px, py] = toScreen(this.playerX, this.playerZ);
      const [wx, wy] = toScreen(this.waypoint.x, this.waypoint.z);
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = 'rgba(239, 124, 0, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(wx, wy);
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(wx, wy, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#ef7c00';
      ctx.fill();
      ctx.strokeStyle = '#f5f2eb';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Golden canteen stars
    ctx.font = '500 10.5px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const c of this.lastCanteens) {
      const [sx, sy] = toScreen(c.x, c.z);
      if (sx < -40 || sx > viewW + 40 || sy < -40 || sy > viewH + 40) continue;
      const visited = this.lastVisited.has(c.id);
      drawStar(ctx, sx, sy, 8.5, 3.8);
      ctx.fillStyle = visited ? 'rgba(239, 124, 0, 0.4)' : '#ffb238';
      ctx.fill();
      ctx.strokeStyle = visited ? 'rgba(245, 242, 235, 0.45)' : '#fff7de';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      if (this.viewZoom >= 1.25) {
        const label = visited ? `✓ ${c.name}` : c.name;
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(6, 12, 26, 0.88)';
        ctx.strokeText(label, sx, sy + 11);
        ctx.fillStyle = visited ? 'rgba(245, 242, 235, 0.55)' : '#ffd285';
        ctx.fillText(label, sx, sy + 11);
      }
    }

    // Live ISB buses with route tag pills
    ctx.font = '600 9.5px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const bus of this.lastBuses) {
      const [sx, sy] = toScreen(bus.x, bus.z);
      if (sx < -30 || sx > viewW + 30 || sy < -30 || sy > viewH + 30) continue;
      const w = 24;
      const h = 15;
      ctx.beginPath();
      ctx.roundRect(sx - w / 2, sy - h / 2, w, h, 7);
      ctx.fillStyle = bus.color || '#ef7c00';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(bus.routeId, sx, sy + 0.5);
    }

    // Online remote players
    ctx.font = '400 10px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (const r of this.lastRemotes) {
      const [sx, sy] = toScreen(r.x, r.z);
      if (sx < -30 || sx > viewW + 30 || sy < -30 || sy > viewH + 30) continue;
      ctx.beginPath();
      ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      ctx.strokeStyle = '#f5f2eb';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      if (this.viewZoom >= 1.15) {
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(6, 12, 26, 0.88)';
        ctx.strokeText(r.name, sx, sy - 7);
        ctx.fillStyle = '#bae6fd';
        ctx.fillText(r.name, sx, sy - 7);
      }
    }

    // Local player marker
    const [px, py] = toScreen(this.playerX, this.playerZ);
    ctx.beginPath();
    ctx.arc(px, py, 14, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(239, 124, 0, 0.18)';
    ctx.fill();
    this.drawPlayerMarker(ctx, px, py, this.playerYaw, 9.5);

    ctx.restore();
  }

  private drawPlayerMarker(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    yaw: number,
    size: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-yaw);
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.72, size * 0.72);
    ctx.lineTo(0, size * 0.35);
    ctx.lineTo(-size * 0.72, size * 0.72);
    ctx.closePath();
    ctx.fillStyle = '#f5f2eb';
    ctx.fill();
    ctx.strokeStyle = '#003d7c';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  }
}
