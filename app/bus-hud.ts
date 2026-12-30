/** The driver's panel, messages, result card and touch buttons. Every write is skipped when nothing changed. */
import './bus-hud.css';
import { keyLabel } from './ui.ts';

export interface ShiftResult {
  total: number;
  best: number;
  isBest: boolean;
  parking: number;
  ride: number;
  time: number;
}

export interface PanelState {
  /** Radians clockwise from the way the bus faces, or null when there is nowhere to point. */
  turn: number | null;
  title: string;
  far: string;
  kmh: number;
  stop: string;
  points: string;
  /** Comfort 0 to 100, or null outside a shift. */
  ride: number | null;
}

const h = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  id: string,
  parent: HTMLElement,
  text = '',
): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  el.id = id;
  el.textContent = text;
  if (el instanceof HTMLButtonElement) el.type = 'button';
  parent.appendChild(el);
  return el;
};

export class BusHud {
  onOffer?: () => void;
  onShift?: () => void;
  onFree?: () => void;
  onRecover?: () => void;
  onPedal?: (held: boolean) => void;
  onHorn?: (silly: boolean) => void;

  private readonly root = document.createElement('div');
  private readonly offer: HTMLButtonElement;
  private readonly arrow: HTMLElement;
  private readonly title: HTMLElement;
  private readonly far: HTMLElement;
  private readonly kmh: HTMLElement;
  private readonly stop: HTMLElement;
  private readonly points: HTMLElement;
  private readonly toggle: HTMLButtonElement;
  private readonly ride: HTMLElement;
  private readonly gain: HTMLElement;
  private readonly line: HTMLElement;
  private readonly card: HTMLElement;
  private readonly recover: HTMLButtonElement;
  private readonly pedal: HTMLButtonElement;
  private readonly pad: HTMLElement;
  private readonly phone: boolean;
  private readonly shown = new Map<HTMLElement, string>();
  private angle = NaN;
  private lineTimer = 0;
  private gainTimer = 0;

  constructor(phone: boolean) {
    this.phone = phone;
    const root = this.root;
    root.id = 'bus-ui';
    root.dataset.ui = '';
    this.offer = h('button', 'drive-btn', root);
    const top = h('div', 'bus-top', root),
      panel = h('div', 'bus-panel', top);
    const icon = h('span', 'bus-arrow', panel);
    icon.innerHTML =
      '<svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 23V5M5.5 12L13 4.5 20.5 12"/></svg>';
    this.arrow = icon;
    this.title = h('span', 'bus-title', panel);
    this.far = h('span', 'bus-far', panel);
    this.kmh = h('span', 'bus-speed', panel);
    this.stop = h('span', 'bus-count', panel);
    this.points = h('span', 'bus-points', panel);
    this.toggle = h('button', 'bus-toggle', panel);
    const meter = h('div', 'bus-ride', panel);
    meter.setAttribute('role', 'meter');
    meter.setAttribute('aria-label', 'Passenger comfort');
    meter.title = 'Passenger comfort';
    this.ride = h('div', 'bus-ride-fill', meter);
    this.gain = h('p', 'bus-gain', top);
    this.line = h('p', 'bus-line', top);
    this.line.setAttribute('role', 'status');
    this.card = h('section', 'bus-card', top);
    this.card.setAttribute('aria-label', 'Shift result');
    this.pad = h('div', 'bus-pad', root);
    this.recover = h('button', 'bus-recover', this.pad);
    keyLabel(this.recover, phone ? 'Back on road' : '[R] Back on road');
    const horn = h('button', 'bus-horn', this.pad, 'Horn');
    this.pedal = h('button', 'bus-pedal', this.pad, 'Brake');
    horn.title = 'Hold for the other horn';
    for (const el of [this.offer, top, this.pad, this.gain, this.line, this.card, this.recover]) el.hidden = true;
    horn.hidden = this.pedal.hidden = !phone;

    const click = (b: HTMLButtonElement, f: () => void) =>
      b.addEventListener('click', () => {
        f();
        b.blur();
      });
    click(this.offer, () => this.onOffer?.());
    click(this.toggle, () => (this.toggle.dataset.to === 'shift' ? this.onShift : this.onFree)?.());
    click(this.recover, () => this.onRecover?.());

    const hold = (held: boolean) => {
      this.pedal.classList.toggle('pressed', held);
      this.onPedal?.(held);
    };
    this.pedal.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      hold(true);
      this.pedal.setPointerCapture?.(e.pointerId);
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      this.pedal.addEventListener(t, () => hold(false));
    let hornTimer = 0;
    horn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      hornTimer = window.setTimeout(() => {
        hornTimer = 0;
        this.onHorn?.(true);
      }, 420);
    });
    horn.addEventListener('pointerup', () => {
      if (!hornTimer) return;
      window.clearTimeout(hornTimer);
      hornTimer = 0;
      this.onHorn?.(false);
    });
    horn.addEventListener('pointercancel', () => window.clearTimeout(hornTimer));
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    document.body.appendChild(root);
  }

  private text(el: HTMLElement, v: string) {
    if (this.shown.get(el) === v) return;
    this.shown.set(el, v);
    el.textContent = v;
  }
  private hide(el: HTMLElement, v: boolean) {
    if (el.hidden !== v) el.hidden = v;
  }

  /** The button that offers a nearby bus. */
  setOffer(route: string | null) {
    this.hide(this.offer, route === null);
    const label = this.phone ? `Drive ${route}` : `[F] Drive ${route}`;
    if (route === null || this.shown.get(this.offer) === label) return;
    this.shown.set(this.offer, label);
    keyLabel(this.offer, label);
  }

  setDriving(on: boolean) {
    document.body.classList.toggle('driving', on);
    (this.title.parentElement!.parentElement as HTMLElement).hidden = this.pad.hidden = !on;
    if (on) return;
    window.clearTimeout(this.lineTimer);
    window.clearTimeout(this.gainTimer);
    this.line.hidden = this.gain.hidden = this.recover.hidden = this.card.hidden = true;
    this.pedal.classList.remove('pressed');
  }

  panel(s: PanelState) {
    // In a shift the arrow keeps its place, so that the words beside it do not jump.
    this.hide(this.arrow, s.ride === null);
    this.arrow.classList.toggle('blank', s.turn === null);
    if (s.turn !== null) {
      const deg = Math.round((s.turn * 180) / Math.PI / 4) * 4;
      if (deg !== this.angle) {
        this.angle = deg;
        this.arrow.style.transform = `rotate(${deg}deg)`;
      }
    }
    this.text(this.title, s.title);
    this.text(this.far, s.far);
    this.text(this.kmh, `${s.kmh} km/h`);
    this.text(this.stop, s.stop);
    this.text(this.points, s.points);
    const shift = s.ride !== null,
      fill = this.ride;
    this.hide(fill.parentElement!, !shift);
    if (shift) {
      const v = Math.round(s.ride! / 2) * 2;
      if (this.shown.get(fill) !== `${v}`) {
        this.shown.set(fill, `${v}`);
        fill.style.transform = `scaleX(${v / 100})`;
        fill.classList.toggle('low', v < 50);
        fill.parentElement!.setAttribute('aria-valuenow', `${v}`);
      }
    }
    const to = shift ? 'free' : 'shift';
    if (this.toggle.dataset.to !== to) this.toggle.dataset.to = to;
    this.text(this.toggle, shift ? 'Free drive' : 'Start shift');
  }

  setPedal(doors: boolean) {
    this.text(this.pedal, doors ? 'Doors' : 'Brake');
    if (this.pedal.classList.contains('ready') !== doors) this.pedal.classList.toggle('ready', doors);
  }
  setRecover(on: boolean) {
    this.hide(this.recover, !on);
  }

  say(who: string, text: string, ms = 3600) {
    const name = document.createElement('b');
    name.textContent = who;
    this.line.replaceChildren(name, ` ${text}`);
    this.line.hidden = false;
    window.clearTimeout(this.lineTimer);
    this.lineTimer = window.setTimeout(() => (this.line.hidden = true), ms);
  }
  /** Big feedback for the player: what a stop earned, or what to do now. */
  shout(text: string, ms = 2600) {
    this.gain.textContent = text;
    this.gain.hidden = false;
    window.clearTimeout(this.gainTimer);
    this.gainTimer = window.setTimeout(() => (this.gain.hidden = true), ms);
  }

  get cardOpen() {
    return !this.card.hidden;
  }
  closeCard() {
    this.card.hidden = true;
  }
  showCard(r: ShiftResult) {
    const card = this.card,
      add = <K extends keyof HTMLElementTagNameMap>(tag: K, text: string, parent: HTMLElement = card) => {
        const el = document.createElement(tag);
        el.textContent = text;
        parent.appendChild(el);
        return el;
      };
    card.replaceChildren();
    add('h2', 'Shift done');
    add('p', `${r.total}`).className = 'total';
    add('p', r.isBest ? 'New best score' : `Best score ${r.best}`).className = r.isBest ? 'best new' : 'best';
    const rows = add('dl', '');
    for (const [name, got, of] of [
      ['Parking', r.parking, 200],
      ['Smooth ride', r.ride, 120],
      ['On time', r.time, 80],
    ] as const) {
      add('dt', name, rows);
      add('dd', `${got} of ${of}`, rows);
    }
    const next = add('button', this.phone ? 'Start next shift' : 'Start next shift (N)');
    next.type = 'button';
    next.className = 'primary';
    next.addEventListener('click', () => this.onShift?.());
    const free = add('button', 'Free drive');
    free.type = 'button';
    free.addEventListener('click', () => this.onFree?.());
    this.gain.hidden = this.line.hidden = true;
    card.hidden = false;
  }

  dispose() {
    this.setDriving(false);
    this.root.remove();
  }
}
