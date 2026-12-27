import type { AreaEntry } from '../shared/format.ts';
import type { CamMode, Mode, StickState } from './controls.ts';

const HINT_KEY = 'nus-hint-seen-v1';

export class UI {
  private placesBtn: HTMLButtonElement;
  private placesLabel: HTMLSpanElement;
  private placeList: HTMLUListElement;
  private controlsBar: HTMLDivElement;
  private viewBtn: HTMLButtonElement;
  private jumpBtn: HTMLButtonElement;
  private walkBtn: HTMLButtonElement;
  private flyBtn: HTMLButtonElement;
  private statusEl: HTMLDivElement;
  private statusText: HTMLParagraphElement;
  private statusRetry: HTMLButtonElement;
  private hintEl: HTMLParagraphElement;
  private stickEl: HTMLDivElement;
  private stickKnob: HTMLDivElement;
  private items = new Map<string, HTMLButtonElement>();
  private open = false;
  private hintDismissed = false;
  private phone: boolean;
  private mode: Mode = 'walk';
  private retryFn: (() => void) | null = null;
  onSelectArea?: (area: AreaEntry) => void;
  onSelectMode?: (mode: Mode) => void;
  onToggleCamMode?: () => void;
  onJump?: () => void;

  constructor(phone: boolean) {
    this.phone = phone;
    this.statusEl = document.querySelector<HTMLDivElement>('#status')!;
    this.statusText = document.querySelector<HTMLParagraphElement>('#status-text')!;
    this.statusRetry = document.querySelector<HTMLButtonElement>('#status-retry')!;
    this.placesBtn = document.querySelector<HTMLButtonElement>('#places-btn')!;
    this.placesLabel = document.querySelector<HTMLSpanElement>('#places-label')!;
    this.placeList = document.querySelector<HTMLUListElement>('#place-list')!;
    this.controlsBar = document.querySelector<HTMLDivElement>('#controls-bar')!;
    this.viewBtn = document.querySelector<HTMLButtonElement>('#view-btn')!;
    this.jumpBtn = document.querySelector<HTMLButtonElement>('#jump-btn')!;
    this.walkBtn = document.querySelector<HTMLButtonElement>('#mode-walk')!;
    this.flyBtn = document.querySelector<HTMLButtonElement>('#mode-fly')!;
    this.hintEl = document.querySelector<HTMLParagraphElement>('#hint')!;
    this.stickEl = document.querySelector<HTMLDivElement>('#stick')!;
    this.stickKnob = document.querySelector<HTMLDivElement>('#stick-knob')!;

    this.placesBtn.addEventListener('click', () => this.toggleList());
    this.placesBtn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' && !this.open) {
        e.preventDefault();
        this.setOpen(true);
        this.focusFirst();
      }
    });
    this.placeList.addEventListener('keydown', (e) => this.listKey(e));

    this.walkBtn.addEventListener('click', () => {
      this.onSelectMode?.('walk');
      this.walkBtn.blur();
    });
    this.flyBtn.addEventListener('click', () => {
      this.onSelectMode?.('fly');
      this.flyBtn.blur();
    });
    this.viewBtn.addEventListener('click', () => {
      this.onToggleCamMode?.();
      this.viewBtn.blur();
    });
    this.jumpBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.onJump?.();
    });
    this.jumpBtn.addEventListener('click', (e) => {
      // Keyboard activation fallback; pointer clicks already triggered on pointerdown.
      if (e.detail === 0) this.onJump?.();
      this.jumpBtn.blur();
    });
    this.statusRetry.addEventListener('click', () => {
      this.retryFn?.();
    });

    // Show the brief one-time hint only if the user has not seen it yet.
    let seen = false;
    try {
      seen = localStorage.getItem(HINT_KEY) === '1';
    } catch {
      // storage may be unavailable
    }
    if (seen) {
      this.hintDismissed = true;
      this.hintEl.hidden = true;
    } else {
      this.hintEl.textContent = phone
        ? 'Left moves, right looks'
        : 'Drag to look, WASD to move, Space to jump, V for view';
      window.setTimeout(() => this.dismissHint(), 6500);
    }
  }

  setAreas(areas: AreaEntry[], activeId: string) {
    this.placeList.replaceChildren();
    this.items.clear();
    for (const a of areas) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'place-item';
      btn.dataset.area = a.id;
      btn.textContent = a.name;
      btn.addEventListener('click', () => {
        this.setOpen(false);
        this.onSelectArea?.(a);
        this.placesBtn.blur();
      });
      li.appendChild(btn);
      this.placeList.appendChild(li);
      this.items.set(a.id, btn);
    }
    this.setActiveArea(activeId);
    document.querySelector<HTMLElement>('#places-wrap')!.hidden = false;
    this.controlsBar.hidden = false;
    this.syncWalkControls();
  }

  setActiveArea(id: string) {
    let label = 'Campus';
    for (const [k, btn] of this.items) {
      if (k === id) {
        btn.setAttribute('aria-current', 'location');
        label = btn.textContent ?? label;
      } else {
        btn.removeAttribute('aria-current');
      }
    }
    this.placesLabel.textContent = label;
  }

  setMode(mode: Mode) {
    this.mode = mode;
    this.walkBtn.setAttribute('aria-pressed', String(mode === 'walk'));
    this.flyBtn.setAttribute('aria-pressed', String(mode === 'fly'));
    this.syncWalkControls();
  }

  setCamMode(camMode: CamMode) {
    this.viewBtn.textContent = camMode === 'third' ? '3P' : '1P';
    this.viewBtn.setAttribute(
      'aria-label',
      camMode === 'third' ? 'Third-person view, switch to first-person' : 'First-person view, switch to third-person',
    );
  }

  private syncWalkControls() {
    const walking = this.mode === 'walk' && !this.controlsBar.hidden;
    this.viewBtn.hidden = !walking;
    this.jumpBtn.hidden = !(walking && this.phone);
  }

  setStick(s: StickState) {
    if (!s.active) {
      this.stickEl.classList.remove('active');
      return;
    }
    this.stickEl.classList.add('active');
    this.stickEl.style.transform = `translate3d(${s.ox}px, ${s.oy}px, 0)`;
    this.stickKnob.style.transform = `translate3d(${s.dx}px, ${s.dy}px, 0)`;
  }

  setStatus(text: string | null, opts?: { blocking?: boolean; retry?: () => void }) {
    if (!text) {
      this.statusEl.hidden = true;
      this.statusEl.classList.remove('blocking');
      this.statusRetry.hidden = true;
      this.retryFn = null;
      return;
    }
    this.statusText.textContent = text;
    this.statusEl.hidden = false;
    this.statusEl.classList.toggle('blocking', !!opts?.blocking);
    this.retryFn = opts?.retry ?? null;
    this.statusRetry.hidden = !this.retryFn;
  }

  dismissHint() {
    if (this.hintDismissed) return;
    this.hintDismissed = true;
    this.hintEl.classList.add('gone');
    try {
      localStorage.setItem(HINT_KEY, '1');
    } catch {
      // ignore
    }
    window.setTimeout(() => {
      this.hintEl.hidden = true;
    }, 300);
  }

  closeList() {
    if (this.open) this.setOpen(false);
  }

  private toggleList() {
    this.setOpen(!this.open);
    if (this.open) this.focusFirst();
  }

  private setOpen(next: boolean) {
    this.open = next;
    this.placesBtn.setAttribute('aria-expanded', String(next));
    this.placeList.hidden = !next;
  }

  private focusFirst() {
    const cur = this.placeList.querySelector<HTMLButtonElement>('[aria-current="location"]');
    (cur ?? this.placeList.querySelector<HTMLButtonElement>('button'))?.focus();
  }

  private listKey(e: KeyboardEvent) {
    const btns = [...this.placeList.querySelectorAll<HTMLButtonElement>('button')];
    const i = btns.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      this.setOpen(false);
      this.placesBtn.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      btns[(i + 1) % btns.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      btns[(i - 1 + btns.length) % btns.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      btns[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      btns[btns.length - 1]?.focus();
    }
  }
}
