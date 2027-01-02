import type { AreaEntry } from '../map/shared/format.ts';
import { CAT_SPECS, type CatSpec } from './cats.ts';
import type { People, Tracked } from './npcs.ts';

type Shapes = Record<'green' | 'sport' | 'water' | 'buildings' | 'main' | 'local' | 'paths', number[][]>;
export interface CampusMapBase {
  green: Path2D;
  sport: Path2D;
  water: Path2D;
  buildings: Path2D;
  roads: { path: Path2D; width: number; colour: string; from: number }[];
}
interface Host {
  areas: AreaEntry[];
  met(): ReadonlySet<string>;
  people: Pick<People, 'acquaintances'>;
  /** Where you are and the way you face (0 is north, clockwise). */
  me(): { x: number; z: number; yaw: number };
  onOpen(open: boolean): void;
  /** Stand at x, z on the floor at y and look towards the cat. */
  onGo(cat: CatSpec, at: [number, number, number]): void;
  /** Teleport to any map spot (world x, z). */
  onTeleport?: (x: number, z: number) => void;
}

let cachedMapPromise: Promise<CampusMapBase> | null = null;
let cachedBesidePromise: Promise<Record<string, [number, number, number]>> | null = null;

/** Lazy, shared campus vector map loader used by both CatMap and Minimap. */
export function loadCampusMap(): Promise<CampusMapBase> {
  if (!cachedMapPromise) {
    cachedMapPromise = import('./campus-map.json').then(({ default: s }) => {
      const shapes = s as unknown as Shapes;
      const rings = (list: number[][]) => {
        const p = new Path2D();
        for (const r of list) {
          for (let i = 0; i < r.length; i += 2) p[i ? 'lineTo' : 'moveTo'](r[i] / 2, r[i + 1] / 2);
          p.closePath();
        }
        return p;
      };
      const roads = (list: number[][], colour: string, from: number) => {
        const by = new Map<number, Path2D>();
        for (const r of list) {
          const w = Math.max(2, Math.round(r[0] / 6) * 3);
          if (!by.has(w)) by.set(w, new Path2D());
          const p = by.get(w)!;
          for (let i = 1; i < r.length; i += 2) p[i > 1 ? 'lineTo' : 'moveTo'](r[i] / 2, r[i + 1] / 2);
        }
        return [...by].map(([width, path]) => ({ path, width, colour, from }));
      };
      return {
        green: rings(shapes.green),
        sport: rings(shapes.sport),
        water: rings(shapes.water),
        buildings: rings(shapes.buildings),
        roads: [
          ...roads(shapes.paths, '#ffffff', 0.5),
          ...roads(shapes.local, '#ffffff', 0),
          ...roads(shapes.main, '#fbe3a8', 0),
        ],
      };
    });
  }
  return cachedMapPromise;
}

function loadBeside(): Promise<Record<string, [number, number, number]>> {
  if (!cachedBesidePromise) {
    cachedBesidePromise = import('./people-ground.json').then(
      ({ default: g }) => g.beside as unknown as Record<string, [number, number, number]>,
    );
  }
  return cachedBesidePromise;
}

function ensureMapStyles() {
  if (typeof document === 'undefined' || document.getElementById('cat-map-upgrade-css')) return;
  const style = document.createElement('style');
  style.id = 'cat-map-upgrade-css';
  style.textContent = `
body:not(.driving) #where:has(#map-btn) {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
  column-gap: 4px;
  width: 320px;
}
@media (pointer: coarse) {
  body:not(.driving) #where:has(#map-btn) {
    width: min(312px, calc(100vw - 2 * var(--edge) - 64px));
  }
}
#where:has(#map-btn) > #places-wrap {
  min-width: 0;
}
#where:has(#map-btn) > #places-wrap:has([aria-expanded='true']),
#where:has(#map-btn) > #goal,
#where:has(#map-btn) > #track {
  grid-column: 1 / -1;
}
#map-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 44px;
  padding: 0 11px;
  border-radius: var(--inner);
  color: var(--ink);
  font-weight: 600;
  white-space: nowrap;
}
@media (hover: hover) {
  #map-btn:hover {
    background: var(--surface-hover);
  }
}
#map-btn:active {
  background: var(--ink);
  color: var(--bg);
}
#cat-map .map-go-pop {
  position: absolute;
  z-index: 4;
  transform: translate(-50%, calc(-100% - 16px));
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border-radius: var(--round);
  background: var(--bg);
  box-shadow: var(--shadow);
  pointer-events: auto;
}
#cat-map .map-go-pop button.primary {
  min-height: 36px;
  padding: 0 14px;
  font-size: 14px;
  white-space: nowrap;
}
`;
  document.head.append(style);
}

const INK = '#1d2433',
  MUTED = '#4c586b',
  BG = '#ffffff',
  ACCENT = '#d4440c',
  LAND = '#eef0ea',
  FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";
const MIN = 0.12,
  MAX = 8;
/** Residents in the order of the campus, north to south, so the list reads like the map. */
const CATS = [...CAT_SPECS].sort((a, b) => a.z - b.z);

const icon = (d: string) =>
  `<svg width="22" height="22" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
function button(label: string, html: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'map-tool';
  b.setAttribute('aria-label', label);
  b.title = label;
  b.innerHTML = html;
  b.addEventListener('click', onClick);
  return b;
}

/** Direction and distance to one thing, under the area picker. Written only when what it says changes. */
export class Tracker {
  private el = document.createElement('div');
  private arrow: HTMLElement;
  private text = document.createElement('button');
  /** The words were tapped. */
  onOpen?: () => void;
  private shown = '';
  private target: Tracked | null = null;
  /** Clears by itself on arrival. Favours stay until they are settled. */
  private once = false;
  constructor() {
    this.el.id = 'track';
    this.el.dataset.ui = '';
    this.el.hidden = true;
    this.el.innerHTML = icon('M9 15V4M4.5 8L9 3.5L13.5 8');
    this.arrow = this.el.firstElementChild as HTMLElement;
    this.text.type = 'button';
    this.text.title = 'Campus passport (P)';
    this.text.addEventListener('click', () => {
      this.onOpen?.();
      this.text.blur();
    });
    this.el.append(
      this.text,
      button('Stop showing the way', icon('M5 5l8 8M13 5l-8 8'), () => this.set(null)),
    );
    document.querySelector('#where')!.append(this.el);
  }
  get label() {
    return this.target?.label ?? null;
  }
  set(t: Tracked | null, once = false) {
    this.target = t;
    this.once = once;
    this.shown = '';
    this.text.textContent = t?.label ?? '';
    this.el.hidden = !t;
  }
  setHidden(h: boolean) {
    this.el.hidden = h || !this.target;
  }
  update(x: number, z: number, yaw: number) {
    const t = this.target;
    if (!t) return;
    const dx = t.x - x,
      dz = t.z - z,
      d = Math.hypot(dx, dz);
    if (this.once && d < t.near) {
      this.set(null);
      return;
    }
    const turn = Math.round(((Math.atan2(dx, -dz) - yaw) * 180) / Math.PI / 15) * 15,
      far = d < 20 ? Math.round(d) : Math.round(d / 10) * 10,
      say = `${t.label}, ${far}\u00a0m`,
      key = `${say}${turn}`;
    if (key === this.shown) return;
    this.shown = key;
    if (this.text.textContent !== say) this.text.textContent = say;
    this.arrow.style.transform = `rotate(${turn}deg)`;
  }
  dispose() {
    this.el.remove();
  }
}

/** The campus from above, with every cat and Puffin on it. */
export class CatMap {
  isOpen = false;
  private host: Host;
  private tracker: Tracker;
  private el = document.createElement('div');
  private canvas = document.createElement('canvas');
  private list = document.createElement('ul');
  private count = document.createElement('span');
  private people = document.createElement('label');
  private openBtn: HTMLButtonElement;
  private goPop = document.createElement('div');
  private goBtn = document.createElement('button');
  private base: CampusMapBase | null = null;
  private beside: Record<string, [number, number, number]> = {};
  private view = { x: -80, z: -190, k: 0 };
  private chosen: string | null = null;
  private dropPin: { x: number; z: number } | null = null;
  private showPeople = false;
  private frame = 0;
  private drawnAt = { x: 1e9, z: 0, yaw: 0 };
  private touches = new Map<number, { x: number; y: number }>();
  private moved = 0;
  private refocus = false;
  private listeners = new AbortController();
  /** Times the canvas was painted, for checking that it rests. */
  paints = 0;

  constructor(host: Host, tracker: Tracker) {
    ensureMapStyles();
    this.host = host;
    this.tracker = tracker;
    this.openBtn = document.createElement('button');
    this.openBtn.type = 'button';
    this.openBtn.id = 'map-btn';
    this.openBtn.dataset.label = 'Map';
    this.openBtn.title = 'Campus map (M)';
    this.openBtn.setAttribute('aria-label', 'Campus map');
    this.openBtn.dataset.ui = '';
    this.openBtn.innerHTML = `${icon('M2.5 4.5l4-2 5 2 4-2v11l-4 2-5-2-4 2zM6.5 2.5v11M11.5 4.5v11')}<span>Map</span>`;
    this.openBtn.addEventListener('click', () => {
      this.toggle(true);
      this.openBtn.blur();
    });
    const placesWrap = document.querySelector('#places-wrap');
    if (placesWrap) placesWrap.after(this.openBtn);
    else document.querySelector('#where')?.append(this.openBtn);

    this.el.id = 'cat-map';
    this.el.dataset.ui = '';
    this.el.hidden = true;
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-modal', 'true');
    this.el.setAttribute('aria-labelledby', 'cat-map-title');
    const view = document.createElement('div'),
      tools = document.createElement('div'),
      side = document.createElement('section'),
      head = document.createElement('header'),
      title = document.createElement('h2'),
      foot = document.createElement('p');
    view.className = 'map-view';
    tools.className = 'map-tools';
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'Map of campus, north at the top. Arrow keys move it, plus and minus zoom.');
    tools.append(
      button('Zoom in', icon('M9 4v10M4 9h10'), () => this.zoom(1.6)),
      button('Zoom out', icon('M4 9h10'), () => this.zoom(1 / 1.6)),
      button('Show where I am', icon('M9 2v3M9 13v3M2 9h3M13 9h3M9 6a3 3 0 1 0 .01 0'), () => this.findMe()),
    );
    this.goPop.className = 'map-go-pop';
    this.goPop.hidden = true;
    this.goBtn.type = 'button';
    this.goBtn.className = 'primary';
    this.goBtn.textContent = 'Go here';
    this.goBtn.addEventListener('click', () => {
      const pin = this.dropPin;
      if (!pin || !this.host.onTeleport) return;
      this.dropPin = null;
      this.goPop.hidden = true;
      this.toggle(false);
      this.host.onTeleport(pin.x, pin.z);
    });
    this.goPop.append(this.goBtn);
    view.append(this.canvas, this.goPop, tools);
    title.id = 'cat-map-title';
    title.textContent = 'Campus map';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.addEventListener('change', () => {
      this.showPeople = box.checked;
      this.redraw();
    });
    this.people.append(box, 'People I’ve met');
    head.append(title, this.count, button('Close map', icon('M4 4l10 10M14 4L4 14'), () => this.toggle(false)));
    foot.textContent = 'Click any spot to go there, or pick a campus cat above.';
    side.append(head, this.list, this.people, foot);
    this.el.append(side, view);
    document.body.append(this.el);

    const opt = { signal: this.listeners.signal };
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.code !== 'KeyC' && e.code !== 'KeyM')) return;
        const t = e.target;
        if (t instanceof HTMLInputElement && t.type !== 'checkbox') return;
        if (t instanceof HTMLTextAreaElement || (t instanceof HTMLElement && t.isContentEditable)) return;
        if (!document.body.classList.contains('ready')) return;
        e.preventDefault();
        this.toggle(!this.isOpen);
      },
      opt,
    );
    this.el.addEventListener('keydown', (e) => this.key(e), opt);
    window.addEventListener('resize', () => this.redraw(), opt);
    this.canvas.addEventListener('blur', () => this.canvas.classList.remove('opened'), opt);
    this.canvas.addEventListener('pointerdown', (e) => this.down(e), opt);
    this.canvas.addEventListener('pointermove', (e) => this.drag(e), opt);
    for (const t of ['pointerup', 'pointercancel'] as const) this.canvas.addEventListener(t, (e) => this.up(e), opt);
    this.canvas.addEventListener('dblclick', (e) => this.dblclick(e), opt);
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom(Math.exp(-e.deltaY * 0.0016), e.offsetX, e.offsetY);
      },
      { ...opt, passive: false },
    );
  }

  toggle(open: boolean) {
    if (open === this.isOpen) return;
    this.isOpen = open;
    this.el.hidden = !open;
    this.touches.clear();
    if (!open) {
      this.dropPin = null;
      this.goPop.hidden = true;
    }
    if (open) {
      this.refocus = document.activeElement === this.openBtn && this.openBtn.matches(':focus-visible');
      this.people.hidden = !this.host.people.acquaintances.length;
      this.fill();
      if (!this.base) void this.load();
      if (!this.view.k) this.fit();
      this.redraw();
      // No ring for focus the player didn't move there themselves.
      this.canvas.classList.add('opened');
      this.canvas.focus({ preventScroll: true });
    } else {
      // A focused button would swallow the walking keys, so focus goes back only to people who came by keyboard.
      (document.activeElement as HTMLElement | null)?.blur();
      if (this.refocus) this.openBtn.focus();
    }
    this.host.onOpen(open);
  }

  /** Call once a frame. Repaints only when you have moved, which can only happen on a bus. */
  update() {
    if (!this.isOpen) return;
    const m = this.host.me(),
      a = this.drawnAt;
    if (Math.hypot(m.x - a.x, m.z - a.z) * this.view.k > 1.5 || Math.abs(m.yaw - a.yaw) > 0.1) this.redraw();
  }

  private async load() {
    const [base, beside] = await Promise.all([loadCampusMap(), loadBeside()]);
    this.base = base;
    this.beside = beside;
    this.redraw();
  }

  // The list

  private fill() {
    const met = this.host.met();
    this.count.textContent = `${CATS.filter((c) => met.has(c.id)).length} of ${CATS.length} met`;
    this.list.replaceChildren(
      ...CATS.map((c) => {
        const li = document.createElement('li'),
          row = document.createElement('button'),
          name = document.createElement('span'),
          spot = document.createElement('span'),
          state = document.createElement('span'),
          on = this.chosen === c.id;
        row.type = 'button';
        row.className = 'cat-row';
        row.dataset.cat = c.id;
        row.setAttribute('aria-expanded', String(on));
        name.textContent = c.species === 'dog' ? `${c.name} the dog` : c.name;
        name.className = 'cat-name';
        spot.textContent = c.spot;
        spot.className = 'cat-spot';
        state.textContent = met.has(c.id) ? 'Met' : 'Not met';
        state.className = met.has(c.id) ? 'cat-met' : 'cat-spot';
        row.append(name, state, spot);
        row.addEventListener('click', () => this.choose(on ? null : c.id, true));
        li.append(row);
        if (on) li.append(this.details(c));
        return li;
      }),
    );
  }
  private details(c: CatSpec): HTMLElement {
    const el = document.createElement('div'),
      acts = document.createElement('div'),
      way = document.createElement('button'),
      go = document.createElement('button'),
      notes = document.createElement('ul');
    el.className = 'cat-more';
    notes.append(
      ...c.reactions.map((r) => {
        const li = document.createElement('li');
        li.textContent = r;
        return li;
      }),
    );
    way.type = go.type = 'button';
    way.className = 'cat-act primary';
    go.className = 'cat-act';
    way.textContent = 'Show the way';
    go.textContent = 'Go there now';
    way.addEventListener('click', () => {
      this.tracker.set({ label: c.name, x: c.x, z: c.z, near: 4 }, true);
      this.toggle(false);
    });
    go.addEventListener('click', () => {
      const at = this.beside[c.id];
      if (!at) return;
      this.toggle(false);
      this.host.onGo(c, at);
    });
    acts.className = 'cat-acts';
    acts.append(way, go);
    el.append(notes, acts);
    return el;
  }
  private choose(id: string | null, fromList: boolean) {
    this.chosen = id;
    if (id !== null) {
      this.dropPin = null;
      this.goPop.hidden = true;
    }
    this.fill();
    const c = CATS.find((x) => x.id === id);
    if (c) {
      const row = this.list.querySelector<HTMLElement>(`[data-cat="${c.id}"]`)!;
      if (fromList) {
        this.view.x = c.x;
        this.view.z = c.z;
        this.view.k = Math.max(this.view.k, 1.1);
        row.focus({ preventScroll: true });
      }
      const li = row.parentElement!,
        top = li.offsetTop - this.list.offsetTop;
      if (top < this.list.scrollTop || top + li.offsetHeight > this.list.scrollTop + this.list.clientHeight) this.list.scrollTop = top;
    } else if (fromList) this.canvas.focus({ preventScroll: true });
    this.redraw();
  }

  // Moving the map

  private key(e: KeyboardEvent) {
    // The game behind must not hear any of this.
    if (e.code !== 'KeyC' && e.code !== 'KeyM') e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      this.toggle(false);
    } else if (e.key === 'Tab') {
      const all = [...this.el.querySelectorAll<HTMLElement>('button, input, canvas')].filter((x) => x.offsetParent),
        i = all.indexOf(document.activeElement as HTMLElement);
      if (i < 0 || (e.shiftKey ? i === 0 : i === all.length - 1)) {
        e.preventDefault();
        all[e.shiftKey ? all.length - 1 : 0].focus();
      }
    } else if (e.target === this.canvas) {
      const s = 70 / this.view.k,
        pan: Record<string, [number, number]> = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] };
      if (pan[e.key]) {
        this.view.x += pan[e.key][0];
        this.view.z += pan[e.key][1];
        this.redraw();
      } else if (e.key === '+' || e.key === '=') this.zoom(1.4);
      else if (e.key === '-') this.zoom(1 / 1.4);
      else return;
      e.preventDefault();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const rows = [...this.list.querySelectorAll<HTMLElement>('.cat-row')],
        i = rows.indexOf(document.activeElement as HTMLElement);
      if (i < 0) return;
      e.preventDefault();
      rows[(i + (e.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length].focus();
    }
  }
  private fit() {
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight,
      xs = CATS.map((c) => c.x),
      zs = CATS.map((c) => c.z),
      x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      z0 = Math.min(...zs),
      z1 = Math.max(...zs);
    this.view = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, k: Math.max(MIN, Math.min(w / (x1 - x0 + 260), h / (z1 - z0 + 260))) };
  }
  private findMe() {
    const m = this.host.me();
    this.view.x = m.x;
    this.view.z = m.z;
    this.view.k = Math.max(this.view.k, 0.9);
    this.redraw();
  }
  private zoom(f: number, px = this.canvas.clientWidth / 2, py = this.canvas.clientHeight / 2) {
    const v = this.view,
      k = Math.max(MIN, Math.min(MAX, v.k * f)),
      ox = px - this.canvas.clientWidth / 2,
      oy = py - this.canvas.clientHeight / 2;
    // The spot under the finger stays under the finger.
    v.x += ox / v.k - ox / k;
    v.z += oy / v.k - oy / k;
    v.k = k;
    this.redraw();
  }
  private down(e: PointerEvent) {
    if (!this.touches.size) this.moved = 0;
    this.touches.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Made-up events in tests have no pointer to hold.
    }
  }
  private drag(e: PointerEvent) {
    const p = this.touches.get(e.pointerId);
    if (!p) return;
    const dx = e.offsetX - p.x,
      dy = e.offsetY - p.y;
    this.moved += Math.hypot(dx, dy);
    const other = [...this.touches].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const before = Math.hypot(p.x - other.x, p.y - other.y),
        after = Math.hypot(e.offsetX - other.x, e.offsetY - other.y);
      this.view.x -= dx / 2 / this.view.k;
      this.view.z -= dy / 2 / this.view.k;
      if (before > 1) this.zoom(after / before, (e.offsetX + other.x) / 2, (e.offsetY + other.y) / 2);
    } else {
      this.view.x -= dx / this.view.k;
      this.view.z -= dy / this.view.k;
    }
    p.x = e.offsetX;
    p.y = e.offsetY;
    this.redraw();
  }
  private nearestCat(ox: number, oy: number): CatSpec | null {
    let best: CatSpec | null = null,
      near = 24;
    for (const c of CATS) {
      const [x, y] = this.to(c.x, c.z),
        d = Math.hypot(x - ox, y - oy);
      if (d < near) {
        near = d;
        best = c;
      }
    }
    return best;
  }
  private up(e: PointerEvent) {
    const had = this.touches.delete(e.pointerId);
    if (!had || this.touches.size || this.moved > 8 || e.type === 'pointercancel') return;
    const best = this.nearestCat(e.offsetX, e.offsetY);
    if (best) {
      this.dropPin = null;
      this.goPop.hidden = true;
      this.choose(best.id, false);
      return;
    }
    if (this.host.onTeleport) {
      const [wx, wz] = this.from(e.offsetX, e.offsetY);
      this.dropPin = {
        x: Math.max(-950, Math.min(1050, wx)),
        z: Math.max(-1400, Math.min(850, wz)),
      };
    } else {
      this.dropPin = null;
    }
    this.choose(null, false);
  }
  private dblclick(e: MouseEvent) {
    if (!this.host.onTeleport) return;
    if (this.nearestCat(e.offsetX, e.offsetY)) return;
    const [wx, wz] = this.from(e.offsetX, e.offsetY),
      x = Math.max(-950, Math.min(1050, wx)),
      z = Math.max(-1400, Math.min(850, wz));
    this.dropPin = null;
    this.goPop.hidden = true;
    this.toggle(false);
    this.host.onTeleport(x, z);
  }

  // Painting

  private to(x: number, z: number): [number, number] {
    return [
      (x - this.view.x) * this.view.k + this.canvas.clientWidth / 2,
      (z - this.view.z) * this.view.k + this.canvas.clientHeight / 2,
    ];
  }
  private from(px: number, py: number): [number, number] {
    return [
      (px - this.canvas.clientWidth / 2) / this.view.k + this.view.x,
      (py - this.canvas.clientHeight / 2) / this.view.k + this.view.z,
    ];
  }
  private redraw() {
    if (!this.isOpen || this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      if (this.isOpen) this.paint();
    });
  }
  private paint() {
    this.paints++;
    const c = this.canvas,
      w = c.clientWidth,
      h = c.clientHeight,
      dpr = Math.min(2, devicePixelRatio || 1),
      g = c.getContext('2d')!,
      v = this.view;
    v.x = Math.max(-950, Math.min(1050, v.x));
    v.z = Math.max(-1400, Math.min(850, v.z));
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = LAND;
    g.fillRect(0, 0, c.width, c.height);
    if (this.base) {
      const b = this.base,
        k = v.k * dpr;
      g.setTransform(k, 0, 0, k, c.width / 2 - v.x * k, c.height / 2 - v.z * k);
      g.fillStyle = '#cfe3c0';
      g.fill(b.green);
      g.fillStyle = '#b5d6a5';
      g.fill(b.sport);
      g.fillStyle = '#b4d7ea';
      g.fill(b.water);
      g.lineCap = g.lineJoin = 'round';
      for (const r of b.roads) {
        if (v.k < r.from) continue;
        g.strokeStyle = r.colour;
        g.lineWidth = Math.max(r.width, 1.1 / v.k);
        g.stroke(r.path);
      }
      g.fillStyle = '#c9ccd4';
      g.fill(b.buildings);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    const taken: [number, number, number, number][] = [],
      write = (text: string, x: number, y: number, size: number, colour: string, must = false, centre = true): boolean => {
        g.font = `500 ${size}px ${FONT}`;
        const tw = g.measureText(text).width,
          x0 = centre ? x - tw / 2 : x,
          r: [number, number, number, number] = [x0 - 3, y - size * 0.65, x0 + tw + 3, y + size * 0.65];
        if (r[2] < 0 || r[0] > w || r[3] < 0 || r[1] > h) return false;
        if (!must && taken.some((t) => r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1])) return false;
        taken.push(r);
        g.strokeStyle = BG;
        g.lineWidth = 4;
        g.strokeText(text, x0, y);
        g.fillStyle = colour;
        g.fillText(text, x0, y);
        return true;
      };
    const met = this.host.met(),
      pins = CATS.map((cat) => ({ cat, at: this.to(cat.x, cat.z), on: cat.id === this.chosen })).sort((a, b) => +a.on - +b.on);
    for (const { at } of pins) taken.push([at[0] - 11, at[1] - 13, at[0] + 11, at[1] + 11]);
    for (const { cat, at, on } of [...pins].reverse())
      if (on || v.k > 0.55) write(cat.name, at[0], at[1] + 22, 13, INK, on);
    if (this.showPeople)
      for (const p of this.host.people.acquaintances) {
        const [x, y] = this.to(p.x, p.z);
        g.fillStyle = INK;
        g.fillRect(x - 4, y - 4, 8, 8);
        write(p.name, x + 9, y, 12, MUTED, false, false);
      }
    for (const a of this.host.areas) if (a.id !== 'kent-ridge-campus') write(a.name, ...this.to(a.look[0], a.look[2]), 12, MUTED);
    for (const { cat, at, on } of pins) this.pin(g, at[0], at[1], met.has(cat.id), on);
    if (this.dropPin && this.host.onTeleport) {
      const [px, py] = this.to(this.dropPin.x, this.dropPin.z);
      g.save();
      g.beginPath();
      g.arc(px, py - 9, 7, Math.PI * 0.85, Math.PI * 2.15);
      g.lineTo(px, py + 1);
      g.closePath();
      g.lineWidth = 4;
      g.strokeStyle = BG;
      g.stroke();
      g.fillStyle = ACCENT;
      g.fill();
      g.beginPath();
      g.arc(px, py - 9, 2.5, 0, Math.PI * 2);
      g.fillStyle = BG;
      g.fill();
      g.restore();
      const visible = px >= 12 && px <= w - 12 && py >= 12 && py <= h - 12;
      this.goPop.hidden = !visible;
      if (visible) {
        const clampedX = Math.max(56, Math.min(w - 56, px));
        const clampedY = Math.max(64, Math.min(h - 16, py));
        this.goPop.style.left = `${clampedX}px`;
        this.goPop.style.top = `${clampedY}px`;
      }
    } else {
      this.goPop.hidden = true;
    }
    const m = this.host.me(),
      [x, y] = this.to(m.x, m.z);
    this.drawnAt = m;
    g.save();
    g.translate(x, y);
    g.rotate(m.yaw);
    g.beginPath();
    g.moveTo(0, -13);
    g.lineTo(9, 9);
    g.lineTo(0, 4);
    g.lineTo(-9, 9);
    g.closePath();
    g.fillStyle = '#1f6feb';
    g.strokeStyle = BG;
    g.lineWidth = 2.5;
    g.stroke();
    g.fill();
    g.restore();
  }
  /** A cat's head: filled in once you have met, an outline until then. */
  private pin(g: CanvasRenderingContext2D, x: number, y: number, met: boolean, on: boolean) {
    const r = on ? 11 : 8;
    g.beginPath();
    g.moveTo(x - r, y - r * 1.45);
    g.lineTo(x - r * 0.25, y - r * 0.85);
    g.lineTo(x + r * 0.25, y - r * 0.85);
    g.lineTo(x + r, y - r * 1.45);
    g.lineTo(x + r, y);
    g.arc(x, y, r, 0, Math.PI);
    g.closePath();
    g.lineWidth = on ? 6 : 5;
    g.strokeStyle = BG;
    g.stroke();
    g.fillStyle = met ? ACCENT : BG;
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = met && !on ? ACCENT : INK;
    g.stroke();
  }

  dispose() {
    this.listeners.abort();
    if (this.frame) cancelAnimationFrame(this.frame);
    this.el.remove();
    this.openBtn.remove();
  }
}
