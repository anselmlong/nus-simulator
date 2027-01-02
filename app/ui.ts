import type { AreaEntry } from '../map/shared/format.ts';
import type { CamMode, Mode, StickState } from './controls.ts';

/** "[E] Pet Oreo": the key goes in a small cap. */
export function keyLabel(b: HTMLElement, label: string) {
  const [, key, words] = /^(?:\[(.+?)\] )?(.*)$/.exec(label)!;
  b.textContent = words;
  if (!key) return;
  const cap = document.createElement('kbd');
  cap.textContent = key;
  b.prepend(cap);
}

export class UI {
  private placesBtn: HTMLButtonElement;
  private placesLabel: HTMLSpanElement;
  private placeList: HTMLUListElement;
  private controlsBar: HTMLDivElement;
  private bikeBtn: HTMLButtonElement;
  private bellBtn: HTMLButtonElement;
  private menuOpen = false;
  private viewBtn: HTMLButtonElement;
  private jumpBtn: HTMLButtonElement;
  private flyPad: HTMLDivElement;
  private flyUpBtn: HTMLButtonElement;
  private flyDownBtn: HTMLButtonElement;
  private walkBtn: HTMLButtonElement;
  private flyBtn: HTMLButtonElement;
  private statusEl: HTMLDivElement;
  private statusText: HTMLParagraphElement;
  private statusRetry: HTMLButtonElement;
  private joystickZone: HTMLDivElement;
  private lookZone: HTMLDivElement;
  private menuBtn: HTMLButtonElement;
  private dock: HTMLDivElement;
  private items = new Map<string, HTMLButtonElement>();
  private open = false;
  private phone: boolean;
  private mode: Mode = 'walk';
  private riding = false;
  private driving = false;
  private retryFn: (() => void) | null = null;
  private flyUpHeld = false;
  private flyDownHeld = false;
  private jumpHeld = false;
  onSelectArea?: (area: AreaEntry) => void;
  onSelectMode?: (mode: Mode) => void;
  onToggleBike?: () => void;
  onRingBell?: () => void;
  onToggleCamMode?: () => void;
  onJump?: () => void;
  onJumpHold?: (held: boolean) => void;
  onFlyVertical?: (dir: -1 | 0 | 1) => void;

  constructor(phone: boolean) {
    this.phone = phone;
    this.statusEl = document.querySelector<HTMLDivElement>('#status')!;
    this.statusText = document.querySelector<HTMLParagraphElement>('#status-text')!;
    this.statusRetry = document.querySelector<HTMLButtonElement>('#status-retry')!;
    this.placesBtn = document.querySelector<HTMLButtonElement>('#places-btn')!;
    this.placesLabel = document.querySelector<HTMLSpanElement>('#places-label')!;
    this.placeList = document.querySelector<HTMLUListElement>('#place-list')!;
    this.controlsBar = document.querySelector<HTMLDivElement>('#controls-bar')!;
    this.bikeBtn = document.querySelector<HTMLButtonElement>('#bike-btn')!;
    this.viewBtn = document.querySelector<HTMLButtonElement>('#view-btn')!;
    this.jumpBtn = document.querySelector<HTMLButtonElement>('#jump-btn')!;
    this.flyPad = document.querySelector<HTMLDivElement>('#fly-pad')!;
    this.flyUpBtn = document.querySelector<HTMLButtonElement>('#fly-up-btn')!;
    this.flyDownBtn = document.querySelector<HTMLButtonElement>('#fly-down-btn')!;
    this.walkBtn = document.querySelector<HTMLButtonElement>('#mode-walk')!;
    this.flyBtn = document.querySelector<HTMLButtonElement>('#mode-fly')!;
    this.joystickZone = document.querySelector<HTMLDivElement>('#joystick-zone')!;
    this.lookZone = document.querySelector<HTMLDivElement>('#look-zone')!;
    this.menuBtn = document.querySelector<HTMLButtonElement>('#menu-btn')!;
    this.dock = document.querySelector<HTMLDivElement>('#dock')!;
    this.bellBtn = document.querySelector<HTMLButtonElement>('#bell-btn')!;

    this.menuBtn.addEventListener('click', () => {
      this.setMenu(!this.menuOpen);
      this.menuBtn.blur();
    });
    this.dock.addEventListener('click', (e) => {
      // Sound and the list of waves stay open for another tap.
      const b = (e.target as Element).closest('button');
      if (b && !b.matches('#menu-btn, #mute-btn, #toy-btn, #bell-btn')) this.setMenu(false);
    });
    window.addEventListener('pointerdown', (e) => {
      if (!this.dock.contains(e.target as Node)) this.setMenu(false);
    });
    this.bellBtn.addEventListener('click', () => this.onRingBell?.());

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
    this.bikeBtn.addEventListener('click', () => {
      this.onToggleBike?.();
      this.bikeBtn.blur();
    });
    this.viewBtn.addEventListener('click', () => {
      this.onToggleCamMode?.();
      this.viewBtn.blur();
    });
    const setJumpHold = (held: boolean) => {
      if (this.jumpHeld === held) return;
      this.jumpHeld = held;
      this.jumpBtn.classList.toggle('pressed', held);
      this.onJumpHold?.(held);
    };
    this.jumpBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        this.jumpBtn.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic events
      }
      setJumpHold(true);
      this.onJump?.();
    });
    const endJump = (e: PointerEvent) => {
      e.stopPropagation();
      setJumpHold(false);
    };
    this.jumpBtn.addEventListener('pointerup', endJump);
    this.jumpBtn.addEventListener('pointercancel', endJump);
    this.jumpBtn.addEventListener('lostpointercapture', () => setJumpHold(false));
    this.jumpBtn.addEventListener('click', (e) => {
      // Keyboard activation fallback; pointer clicks already triggered on pointerdown.
      if (e.detail === 0) this.onJump?.();
      this.jumpBtn.blur();
    });

    this.bindFlyHold(this.flyUpBtn, 1);
    this.bindFlyHold(this.flyDownBtn, -1);
    window.addEventListener('blur', () => {
      this.resetFlyHold();
      setJumpHold(false);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.resetFlyHold();
        setJumpHold(false);
      }
    });

    this.statusRetry.addEventListener('click', () => {
      this.retryFn?.();
    });
  }

  private bindFlyHold(btn: HTMLButtonElement, dir: 1 | -1) {
    const setHeld = (held: boolean) => {
      if (dir === 1) this.flyUpHeld = held;
      else this.flyDownHeld = held;
      btn.classList.toggle('pressed', held);
      this.emitFlyVertical();
    };
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic events
      }
      setHeld(true);
    });
    const end = (e: PointerEvent) => {
      e.stopPropagation();
      setHeld(false);
    };
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointercancel', end);
    btn.addEventListener('lostpointercapture', () => setHeld(false));
    btn.addEventListener('keydown', (e) => {
      if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
        e.preventDefault();
        setHeld(true);
      }
    });
    btn.addEventListener('keyup', (e) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        setHeld(false);
      }
    });
  }

  private emitFlyVertical() {
    const dir: -1 | 0 | 1 = this.flyUpHeld === this.flyDownHeld ? 0 : this.flyUpHeld ? 1 : -1;
    if (this.onFlyVertical) {
      this.onFlyVertical(dir);
    } else {
      window.dispatchEvent(new CustomEvent('nus:fly-vertical', { detail: dir }));
    }
  }

  private resetFlyHold() {
    if (!this.flyUpHeld && !this.flyDownHeld) return;
    this.flyUpHeld = false;
    this.flyDownHeld = false;
    this.flyUpBtn.classList.remove('pressed');
    this.flyDownBtn.classList.remove('pressed');
    this.emitFlyVertical();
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
    document.querySelector<HTMLElement>('#where')!.hidden = false;
    this.controlsBar.hidden = false;
    this.menuBtn.hidden = !this.phone;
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
    if (mode !== 'fly') this.resetFlyHold();
    this.syncWalkControls();
  }

  setCamMode(camMode: CamMode) {
    this.viewBtn.dataset.view = camMode;
    this.viewBtn.dataset.label = camMode === 'third' ? 'First person' : 'Third person';
    this.viewBtn.setAttribute('aria-label', camMode === 'third' ? 'Switch to first-person view' : 'Switch to third-person view');
  }

  setBiking(biking: boolean) {
    this.bikeBtn.setAttribute('aria-pressed', String(biking));
    this.bikeBtn.dataset.label = biking ? 'Get off bike' : 'Bike';
    this.bellBtn.hidden = !(biking && this.phone);
    this.bikeBtn.setAttribute('aria-label', biking ? 'Dismount bicycle' : 'Ride bicycle');
    this.bikeBtn.title = biking ? 'Dismount bicycle (B)' : 'Ride bicycle (B)';
  }

  /** A driver keeps the joystick, a passenger has nothing to steer. */
  setRiding(riding: boolean, driving = false) {
    if (this.riding === riding && this.driving === driving) return;
    this.riding = riding;
    this.driving = driving;
    this.syncWalkControls();
  }

  private syncWalkControls() {
    const ready = !this.controlsBar.hidden;
    const walking = this.mode === 'walk' && ready;
    const flying = this.mode === 'fly' && ready;
    this.bikeBtn.hidden = !(walking && !this.riding);
    this.viewBtn.hidden = !(walking && !this.riding);
    this.jumpBtn.hidden = !(walking && !this.riding && this.phone);
    this.flyPad.hidden = !(flying && this.phone);
    const stick = this.phone && ready && (!this.riding || this.driving);
    this.joystickZone.hidden = !stick;
    // Mobile uses single left stick + fixed auto-follow POV (drag screen to peek).
    this.lookZone.hidden = true;
  }

  setStick(s: StickState) {
    this.showStick(this.joystickZone, s);
  }

  setLookStick(s: StickState) {
    this.showStick(this.lookZone, s);
  }

  private showStick(zone: HTMLElement, s: StickState) {
    const el = zone.querySelector<HTMLElement>('.stick')!;
    el.classList.toggle('active', s.active);
    el.classList.toggle('sprinting', s.active && !!s.sprinting);
    el.querySelector<HTMLElement>('.knob')!.style.transform = `translate3d(${s.dx}px, ${s.dy}px, 0)`;
  }

  /** Phones keep everything but the sticks and Jump behind one button. */
  private setMenu(open: boolean) {
    if (open === this.menuOpen) return;
    this.menuOpen = open;
    this.menuBtn.setAttribute('aria-expanded', String(open));
    this.dock.classList.toggle('open', open);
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

  closeList(): boolean {
    const was = this.open || this.menuOpen;
    this.setMenu(false);
    if (this.open) this.setOpen(false);
    return was;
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
